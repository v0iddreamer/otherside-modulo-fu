// Proteger, efeito depois do dano e Guarda com cobertura. Uso: node prototype/telas/verify-protect.cjs [pasta dos prints]
// CARD=arquivo usa um cartão desenhado pelo modelo real do ProjectFU (alvos Actor.h0 Cain e Actor.h2 Luna, Defesa 9).
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const mesa = require('./leque-mesa.cjs');

const button = (action, id, label = '') => `<div class="pfu-tags"><a data-action="${action}"${id ? ` data-id="${id}"` : ''} data-fields="e30="><span class="fu-tag">${label}</span></a></div>`;
const row = (name, id) => `<span class="flexrow"><span class="target total hit flexrow"><div>${name}</div><div class="endcap"><span class="hit">Acerto vs 9</span></div></span>${['targetSingle', 'applyEffect', 'applyDamage'].map((x) => button(x, id)).join('')}</span>`;
const CARD = process.env.CARD ? readFileSync(process.env.CARD, 'utf8')
  : `<div class="message-content"><section class="targets">${row('Cain', 'Actor.h0')}${row('Luna', 'Actor.h2')}</section>${button('applyEffect', '', 'Aplicar lento')}${button('applyDamage', '', 'Aplicar Dano')}</div>`;

/** Um ataque da criatura no chat, com o cartão do sistema. h0 é o Guardião; defesa: a dele. */
const attack = (p, defesa, targets = ['h0', 'h2']) => p.evaluate(({ card, defesa, targets }) => {
  const hero = game.actors.get('h0');
  hero.items = [{ type: 'skill', name: 'Proteger', system: { fuid: 'protect', level: { value: 1 } } }];
  hero.system.derived = { def: { value: defesa }, mdef: { value: 10 } };
  hero.createEmbeddedDocuments = async (_, list) => { hero.effects.push(...list); };
  window.fromUuidSync = (id) => (id === 'garra' ? { name: 'Garra', type: 'basic', parent: game.actors.get('f0') } : game.actors.find((a) => a.uuid === id) ?? null);
  foundry.utils.escapeHTML = (s) => s;
  ChatMessage.getSpeaker = ({ actor }) => ({ actor: actor.id });
  game.i18n = { format: () => '-', localize: (k) => ({ 'FU.Hit': 'Acerto', 'FU.Miss': 'Erro', 'FU.Versus': 'vs' })[k] ?? k };
  window.clicks = [];
  const list = [];
  list.get = (id) => list.find((m) => m.id === id);
  game.messages = list;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-3000px';
  document.body.append(box);
  const draw = (m) => {
    box.innerHTML = `<li data-message-id="${m.id}">${m.content}</li>`;
    box.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => clicks.push([a.dataset.action, a.dataset.id])));
    Hooks.callAll('renderChatMessageHTML', m, box);
  };
  const dom = document.createElement('template');
  dom.innerHTML = card;
  [...dom.content.querySelectorAll('.targets > .flexrow')].forEach((r) => targets.some((t) => r.querySelector(`a[data-id="Actor.${t}"]`)) || r.remove());
  const names = { h0: 'Cain', h2: 'Luna' };
  const m = {
    id: 'golpe', timestamp: Date.now(), author: { id: 'mestre' }, visible: true, isContentVisible: true, speaker: { alias: 'Criatura' }, content: dom.innerHTML,
    flags: { projectfu: { Item: 'garra', Source: { name: 'Garra' }, Check: { id: 'k', type: 'accuracy', actorUuid: 'Actor.f0', itemUuid: 'garra', result: 12, additionalData: { damage: { total: 9 }, targetedDefense: 'def', targets: targets.map((id) => ({ uuid: 'Actor.' + id, name: names[id], result: 'hit' })) } } } },
    getFlag: (scope, key) => m.flags[scope]?.[key],
    async update(change) {
      m.content = change.content;
      m.flags.projectfu.Check.additionalData.targets = change.flags.projectfu.Check.additionalData.targets;
      Object.assign(m.flags, { 'otherside-modulo-fu': change.flags['otherside-modulo-fu'] });
      Hooks.callAll('updateChatMessage', m, change);
      draw(m);
    },
  };
  list.push(m);
  draw(m);
}, { card: CARD, defesa, targets });
const panel = (p) => p.evaluate(() => [...document.querySelectorAll('.osc-ap-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
const init = (p) => p.evaluate(async () => { (await import('/scripts/features/combat/protect.mjs')).initProtect(); game.users.push({ id: 'jogador', isGM: false, character: game.actors.get('h0') }); });
const turn = (p, id) => p.evaluate((id) => { const c = mesa.combat; c.combatant = mesa.cs.get(id); c.isTurnStarted = true; c.system.currentTurn = id[1] === 'h' ? 'friendly' : 'hostile'; mesa.Stage.refresh(); }, id);

(async () => {
  const out = process.argv[2];
  const lab = await mesa.open();
  let failed = 0;
  const run = async (name, opt, fn) => {
    const p = await mesa.table(lab, { foes: 'grupo', ...opt });
    try {
      await fn(p);
      assert.deepEqual(p.errors, []);
      console.log('ok', name);
    } catch (err) {
      failed++;
      console.log('FALHOU', name, err.message);
    }
    await p.close();
  };
  const print = (p, name) => out && p.screenshot({ path: `${out}/${name}.png` });
  await run('jogador do Guardião só vê PROTEGER e o pedido vai ao mestre', { role: 'jogador' }, async (p) => {
    await turn(p, 'cf0');
    await attack(p, 9);
    await p.waitForTimeout(250);
    assert.deepEqual(await panel(p), ['LUNA ACERTO PROTEGER']);
    await print(p, 'jogador');
    await p.click('[data-res=protect]');
    const sent = await p.evaluate(() => window.sent.find((m) => m.t === 'protect'));
    assert.deepEqual([sent.msg, sent.index, sent.uuid, sent.by, sent.user], ['golpe', 1, 'Actor.h2', 'Actor.h0', 'jogador']);
  });
  await run('mestre: Guardião que já era alvo sofre duas vezes, e o efeito espera o dano', {}, async (p) => {
    await init(p);
    await turn(p, 'cf0');
    await attack(p, 9);
    await p.waitForTimeout(250);
    const before = await panel(p);
    assert.equal(before.length, 5);
    assert.match(before[0], /^CAIN ACERTO APLICAR DANO/);
    assert.match(before[1], /^CAIN ACERTO .*APÓS O DANO$/);
    assert.deepEqual(before.slice(2, 4), ['LUNA ACERTO APLICAR DANO', 'NO LUGAR DE LUNA PROTEGER: CAIN']);
    await print(p, 'mestre');
    await p.evaluate(() => window.receive({ t: 'protect', msg: 'golpe', index: 1, uuid: 'Actor.h2', by: 'Actor.h0', user: 'jogador' }));
    await p.waitForTimeout(400);
    const after = await panel(p);
    assert.equal(after.length, 4);
    assert.ok(after.every((x) => x.startsWith('CAIN ACERTO')), after.join());
    assert.equal(await p.locator('[data-res=protect]').count(), 0);
    await print(p, 'mestre-depois');
    for (let i = 0; i < 4; i++) await p.click('[data-res=apply]');
    assert.deepEqual(await p.evaluate(() => clicks.map(([a, id]) => `${a} ${id}`)), ['applyDamage Actor.h0', 'applyEffect Actor.h0', 'applyDamage Actor.h0', 'applyEffect Actor.h0']);
    assert.equal(await p.evaluate(() => game.actors.get('h0').effects.length), 1, 'Proteger fica usado');
  });
  await run('mestre: o ataque erra a Defesa do Guardião e o painel fecha', {}, async (p) => {
    await init(p);
    await turn(p, 'cf0');
    await attack(p, 13, ['h2']);
    await p.waitForTimeout(250);
    await p.click('[data-res=protect]');
    await p.waitForTimeout(400);
    assert.equal(await p.locator('.osc-ap').isVisible(), false);
    assert.match(await p.evaluate(() => game.messages[0].content.replace(/\s+/g, ' ')), /target total flexrow miss.*Cain.*Erro vs 13/);
    assert.match(await p.evaluate(() => window.notes.join()), /Cain.*toma o lugar de.*Luna.*erra/);
  });
  await run('Guarda pergunta quem cobrir', { role: 'jogador' }, async (p) => {
    await p.evaluate(() => {
      const a = game.actors.get('h0');
      a.items = [{ type: 'skill', name: 'Withstand', system: { fuid: 'withstand', level: { value: 2 }, description: '5 + (SL' } }];
      a.system.bonds = [{ strength: 3 }];
    });
    await turn(p, 'ch0');
    await p.waitForTimeout(250);
    await p.click('.lq-cmd:has-text("GUARDA")');
    await p.waitForTimeout(500);
    const ribs = await p.evaluate(() => [...document.querySelectorAll('.lq-rib')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(ribs.slice(0, 3), ['RESISTIR: VIGOR +11 PV', 'RESISTIR: VONTADE +11 PV', 'COBRIR SORREIO']);
    await print(p, 'guarda');
  });
  await lab.close();
  process.exit(failed ? 1 : 0);
})();
