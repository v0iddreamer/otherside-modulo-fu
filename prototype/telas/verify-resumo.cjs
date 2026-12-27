// Resumo das últimas rodadas acima do grupo. Uso: node prototype/telas/verify-resumo.cjs [pasta dos prints] [filtro]
// As mensagens repetem as marcas e o HTML que o ProjectFU 5.0 grava no chat.
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');
const out = process.argv[2];
const STYLES = ['pinceladas', 'pixel', 'olhar', 'colagem', 'constelacao','bordado'];

/** Criaturas no meio e à direita, como na mesa: o canto do resumo fica livre. */
const aside = (p) => p.evaluate(() => {
  const by = innerWidth * 0.3;
  const get = canvas.tokens.get;
  canvas.tokens.get = (id) => { const t = get(id); return t && { ...t, bounds: { ...t.bounds, x: t.bounds.x + by } }; };
  document.querySelectorAll('#cena img:not(:first-child)').forEach((e) => { e.style.translate = `${by}px 0`; });
  mesa.Stage.refresh();
});

/** Duas rodadas no chat. O golpe secreto vai só para o mestre; f2 pode ficar oculto no rastreador. */
const chat = (p, { rounds = 2, veil = false } = {}) => p.evaluate(({ rounds, veil }) => {
  const MOD = 'otherside-modulo-fu';
  const PT = { 'FU.AffinityResistance': 'Resistência', 'FU.AffinityVulnerable': 'Vulnerável', 'FU.AffinityImmune': 'Imune', 'FU.AffinityAbsorption': 'Absorção' };
  game.i18n = { localize: (k) => PT[k] ?? k, format: (k, d) => (k === 'FU.ChatApplyDamageNone' ? `<strong>${d.actor}</strong> não recebeu dano algum de <strong>${d.from}</strong>.` : k) };
  const gm = game.user.isGM;
  const list = [];
  list.get = (id) => list.find((m) => m.id === id);
  game.messages = list;
  const items = {};
  const find = window.fromUuidSync;
  window.fromUuidSync = (id) => items[id] ?? find(id);
  const who = (id) => game.actors.get(id);
  let round = 1;
  const post = (actor, projectfu, o = {}) => {
    const c = mesa.cs.find((x) => x.actor.id === actor);
    const m = { id: 'm' + list.length, content: '', flavor: '', whisper: [], visible: true, isContentVisible: true, speaker: { actor, token: c?.tokenId ?? null, alias: who(actor)?.name }, flags: { projectfu, [MOD]: { combat: 'test', round } }, getFlag: (s, k) => m.flags[s]?.[k], ...o };
    if (m.whisper.length && !gm) m.visible = false;
    list.push(m);
    return m;
  };
  const strong = (...l) => `<section>${l.map((x) => `<strong>${x}</strong>`).join(' ')}</section>`;
  window.chat = {
    post, items,
    round: (n) => { round = n; },
    roll: (from, name, targets, o = {}, msg = {}) => {
      items[from + name] = { name, type: 'spell', parent: who(from) };
      return post(from, { Item: from + name, Check: { id: from + name + round, type: 'magic', actorUuid: 'Actor.' + from, itemUuid: from + name, result: 11, additionalData: { targets: targets.map(([id, result]) => ({ uuid: 'Actor.' + id, name: who(id).name, result })) }, ...o } }, msg);
    },
    hurt: (from, name, to, n, type, aff = '') => post(to, { Damage: n, Source: { name, actorUuid: 'Actor.' + from, itemUuid: from + name } }, { flavor: aff, content: `<main>${strong(who(to).name)}<a class="inline inline-damage">${type} <i></i></a><a data-action="revertDamage" data-uuid="Actor.${to}" data-amount="${n}" data-resource="HP"></a></main>` }),
    res: (id, n, kind, from, gain) => post(id, { ResourceGain: true }, { content: `${strong(who(id).name, `${n} ${kind}`, from)}<a data-action="revertResource${gain ? 'Gain' : 'Loss'}" data-uuid="Actor.${id}" data-resource="${kind}" data-amount="${n}" data-key="resources.${kind}"></a>` }),
    effect: (id, name, from) => post(id, { Effects: true }, { content: `<section><strong>${name}</strong> foi aplicado por <strong>${from}</source>.</section><section><div><a data-action="removeEffect" data-name="${name}" data-actor-id="Actor.${id}"></a></div></section>` }),
    none: (id, from) => post(id, {}, { flags: { [MOD]: { combat: 'test', round } }, content: `<strong>${who(id).name}</strong> não recebeu dano algum de <strong>${from}</strong>.` }),
  };
  const t = window.chat;
  if (rounds > 1) {
    t.roll('h2', 'Ignis', [['f0', 'hit'], ['f1', 'miss']]);
    t.res('h2', 20, 'mp', 'Ignis');
    t.hurt('h2', 'Ignis', 'f0', 24, 'Fogo', 'Vulnerável');
    t.effect('h1', 'Guarda', 'Sorreio');
  }
  t.round(2);
  t.roll('f1', 'Sopro de gelo', [['h0', 'hit'], ['h1', 'miss'], ['h3', 'miss']]);
  t.res('f1', 10, 'mp', 'Sopro de gelo');
  t.hurt('f1', 'Sopro de gelo', 'h0', 10, 'Gelo', 'Resistência');
  t.effect('h0', 'Lento', 'Sopro de gelo');
  t.roll('f0', 'Plano secreto', [['h0', 'hit']], {}, { whisper: ['mestre'] });
  t.roll('f2', 'Emboscada', [['h1', 'hit']]);
  t.hurt('f2', 'Emboscada', 'h1', 12, 'Físico');
  t.roll('h0', 'Cajado', [['f0', 'hit'], ['f2', 'miss']], { critical: true });
  t.hurt('h0', 'Cajado', 'f0', 17, 'Físico');
  if (veil) mesa.cs.find((c) => c.actor.id === 'f2').hidden = true;
  game.combat.started = true;
  mesa.Stage.refresh();
}, { rounds, veil });
const text = async (p) => (await p.waitForTimeout(120), p.evaluate(() => document.querySelector('#lq-re')?.hidden === false ? [...document.querySelectorAll('#lq-re :is(h5, p)')].map((x) => [...x.childNodes].map((n) => n.textContent).join('|').replace(/\s+/g, ' ')) : null));
const turn = (p, id) => p.evaluate((id) => { const c = mesa.combat; c.combatant = mesa.cs.get(id); c.isTurnStarted = true; c.system.currentTurn = id[1] === 'h' ? 'friendly' : 'hostile'; mesa.Stage.refresh(); }, id);
/** O painel cobre alguma peça ou sai da tela? */
const clash = (p) => p.evaluate(() => {
  const el = document.querySelector('#lq-re');
  if (!el || el.hidden) return [];
  const a = el.getBoundingClientRect();
  const bad = [...document.querySelectorAll('#lq-cri > *, #lq-gr > *, #lq-gr .lq-conds > *, #lq-ok > *, #lq-fx, #lq-ac > *, #lq-ctr, #lq-fan .lq-cmd, #lq-fan .lq-rib, #lq-ds > *, .osc-ap, .osc-wtok:not(.is-ko)')]
    .filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).filter((e) => { const b = e.getBoundingClientRect(); return b.width && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4; }).map((e) => e.id || e.className);
  if (a.left < 0 || a.top < 0 || a.bottom > innerHeight) bad.push('fora da tela');
  return bad;
});

(async () => {
  const lab = await mesa.open();
  let failed = 0;
  const only = process.argv[3];
  const jobs = [];
  const run = (name, { corner, ...opt }, fn) => (!only || new RegExp(only).test(name)) && jobs.push(async () => {
    const p = await mesa.table(lab, { role: 'jogador', foes: 'grupo', ...opt });
    try {
      if (!corner) await aside(p);
      await fn(p);
      assert.deepEqual(p.errors, []);
      console.log('ok', name);
    } catch (err) {
      failed++;
      console.log('FALHOU', name, err.message);
    }
    await p.close();
  });
  const print = (p, name) => out && p.screenshot({ path: `${out}/${name}.png` });

  run('jogador lê as rodadas, sem o golpe secreto', {}, async (p) => {
    await chat(p);
    assert.deepEqual(await text(p), [
      'Rodada 1', 'LUNA| IGNIS |−20 PM|GUARDIÃO DE LATÃO −24 PV FOGO · VULNERÁVEL|GÁRGULA ESQUIVOU', 'SORREIO| GUARDA',
      'Rodada 2', 'GÁRGULA| SOPRO DE GELO |−10 PM|CAIN −10 PV GELO · RESISTIU · LENTO|SORREIO + SUSSUBEAN ESQUIVARAM',
      'DIABRETE DE FERRO| EMBOSCADA|SORREIO −12 PV FÍSICO', 'CAIN| CAJADO · CRÍTICO!|GUARDIÃO DE LATÃO −17 PV FÍSICO|DIABRETE DE FERRO ESQUIVOU',
    ]);
  });
  run('criatura oculta não aparece para o jogador, nem no HTML', {}, async (p) => {
    await chat(p, { veil: true });
    await p.waitForTimeout(120);
    const html = await p.innerHTML('#lq-re');
    assert.doesNotMatch(html, /diabrete|emboscada|plano secreto/i);
    assert.match(html, /\?\?\?/);
    assert.match(html, /−12 PV/);
  });
  run('mestre vê tudo; transmissão não mostra o resumo', { role: 'mestre' }, async (p) => {
    await chat(p, { veil: true });
    assert.match((await text(p)).join(), /PLANO SECRETO.*DIABRETE/);
    await p.evaluate(() => { config.streamMode = true; mesa.Stage.refresh(); });
    assert.equal(await text(p), null);
  });
  run('desfazer, nova rolagem, dano zero, cura e rodada antiga', {}, async (p) => {
    await chat(p);
    await p.evaluate(() => {
      game.messages.find((m) => m.flags.projectfu.Damage === 17).flags.projectfu.RevertedAction = ['revertDamage'];
      chat.roll('h0', 'Cajado', [['f0', 'hit']]);
      chat.none('f0', 'Cajado');
      chat.roll('h2', 'Cura', [['h1', 'none']]);
      chat.res('h1', 30, 'hp', 'Cura', true);
      chat.post('h3', { Check: { id: 'z', type: 'open', actorUuid: 'Actor.h3', result: 13, additionalData: {} } });
      Hooks.callAll('createChatMessage', game.messages.at(-1));
      mesa.Stage.refresh();
    });
    const now = await text(p);
    assert.deepEqual(now.slice(-3), ['CAIN| CAJADO|GUARDIÃO DE LATÃO SEM DANO', 'LUNA| CURA|SORREIO +30 PV', 'SUSSUBEAN| TESTE |13']);
    assert.equal(now.filter((x) => /CAJADO/.test(x)).length, 1);
    await p.evaluate(() => { mesa.combat.round = 4; mesa.Stage.refresh(); });
    assert.ok(!(await text(p)).includes('Rodada 1'));
  });
  run('guarda e abre num clique; a marca da rodada entra na mensagem', {}, async (p) => {
    await chat(p);
    await p.evaluate(() => { window.changed = () => mesa.Stage.refresh(); });
    await p.click('#lq-re h4');
    assert.deepEqual(await text(p), []);
    assert.match(await p.innerText('#lq-re'), /ABRIR/);
    await print(p, 'guardado');
    await p.click('#lq-re h4');
    assert.ok((await text(p)).length);
    const mark = await p.evaluate(async () => {
      (await import('/scripts/features/combat/recap.mjs')).initRecap(() => {});
      let got;
      Hooks.callAll('preCreateChatMessage', { updateSource: (x) => { got = x; } });
      return got.flags['otherside-modulo-fu'];
    });
    assert.deepEqual(mark, { combat: 'test', round: 2 });
  });
  run('criatura no canto recolhe o resumo; o clique abre por cima', { corner: true }, async (p) => {
    await p.evaluate(() => { window.changed = () => mesa.Stage.refresh(); const get = canvas.tokens.get; canvas.tokens.get = (id) => { const t = get(id); return t && id === 'tf1' ? { ...t, bounds: { x: 100, y: 420, width: 400, height: 380 } } : t; }; });
    await chat(p);
    assert.deepEqual(await text(p), []);
    await p.click('#lq-re h4');
    assert.ok((await text(p)).length);
    await p.click('#lq-re h4');
    assert.deepEqual(await text(p), []);
  });
  for (const [n, moves] of [{ gr: { x: 420, y: -300 } }, { cri: { x: 0, y: 420 } }, { re: { x: 700, y: -200 } }].entries()) {
    run(`peças movidas pelo mestre ${n}`, { role: 'mestre' }, async (p) => {
      await p.evaluate((moves) => { config.lequeMoves = moves; }, moves);
      await chat(p);
      await turn(p, 'cf0');
      await p.waitForTimeout(700);
      assert.deepEqual(await clash(p), []);
      assert.ok(await p.isVisible('#lq-re h4'), 'sumiu');
    });
  }
  run('menu do herói e golpe na tela', { role: 'mestre' }, async (p) => {
    await chat(p);
    await turn(p, 'cf0');
    await p.evaluate(() => golpe('f0', 'Garra', [['h0', 'hit'], ['h1', 'miss']]));
    await p.waitForTimeout(400);
    assert.deepEqual(await clash(p), []);
    await p.locator('#lq-gr .lq-cd').first().click({ button: 'right' });
    assert.equal(await p.isVisible('#lq-re'), false);
  });
  for (const style of STYLES) {
    for (const [size, o] of Object.entries({ 1920: { width: 1920, height: 1080 }, chat: { width: 1920, height: 1080, sidebar: 320 }, 2560: { width: 2560, height: 1600 }, muitos: { width: 1920, height: 1080, foes: 'muitos', heroes: 6 }, chefe: { width: 1366, height: 768, foes: 'chefe' } })) {
      for (const role of ['jogador', 'mestre']) {
        run(`não cobre nada: ${style} ${size} ${role}`, { style, role, ...o }, async (p) => {
          if (o.foes) await p.evaluate(() => { for (const id of ['f1', 'f2']) if (!game.actors.get(id)) game.actors.push({ ...game.actors.get('f0'), id }); });
          await chat(p);
          await turn(p, size === 'chat' ? 'cf0' : 'ch0');
          await p.waitForTimeout(450);
          assert.deepEqual(await clash(p), []);
          assert.ok(await p.isVisible('#lq-re h4'), 'sumiu');
          if (size === '1920' || role === 'jogador') await print(p, `${style}-${size}-${role}`);
        });
      }
    }
  }
  // quatro páginas por vez
  await Promise.all(Array.from({ length: 4 }, async () => { for (let job; (job = jobs.shift());) await job(); }));
  await lab.close();
  process.exit(failed ? 1 : 0);
})();
