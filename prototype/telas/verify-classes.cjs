// Características de classe: da lista de HABILIDADE até o efeito aplicado. Uso: node prototype/telas/verify-classes.cjs [pasta dos prints] [filtro]
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');

/** O pedaço do ProjectFU que as características usam, de mentira: monta a mensagem e anota o que aplicaria. */
const SYSTEM = `
  const pack = (v) => btoa(unescape(encodeURIComponent(JSON.stringify(v))));
  const T = { hp: 'HP', mp: 'MP', ip: 'IP' };
  export const enrich = (t) => t
    .replace(/@(GAIN|LOSS)\\[(.*?) (hp|mp|ip)\\]/g, (_, k, n, r) => '<a class="inline ' + (k === 'GAIN' ? 'inline-recovery' : 'inline-loss') + '" data-type="' + r + '" data-amount="' + n + '">' + n + ' ' + T[r] + '</a>')
    .replace(/@DMG\\[(.*) (\\w+)\\]/g, (_, n, r) => '<a class="inline inline-damage" data-type="' + r + '" data-amount="' + n + '">' + n + ' ' + r + '</a>')
    .replace(/@EFFECT\\[([\\w-]+)\\]/g, (_, e) => '<a class="inline inline-effect" ' + (e.startsWith('pfu') ? 'data-fuid="' + e + '" data-effect="' + pack({ name: e }) + '"' : 'data-status="' + e + '"') + ' data-config="">' + e + '</a>');
  let n = 0;
  export const say = (actor, item, flags, body) => {
    const id = 'm' + ++n;
    const m = { id, timestamp: Date.now(), author: { id: game.user.id }, visible: true, isContentVisible: true, speaker: { alias: actor.name, actor: actor.id }, flags, getFlag: (_, k) => flags.projectfu[k],
      updateSource: (c) => Object.assign(flags, c.flags),
      update: async (c) => { for (const [k, v] of Object.entries(c.flags ?? {})) flags[k] = { ...flags[k], ...v }; Hooks.callAll('updateChatMessage', m, c); } };
    Hooks.callAll('preCreateChatMessage', m);
    game.messages.push(m);
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:-3000px';
    box.innerHTML = '<li data-message-id="' + id + '"><div class="message-content">' + enrich(body) + '</div></li>';
    document.body.append(box);
    window.said.push(body);
    box.querySelectorAll('a[data-action]').forEach((a) => a.addEventListener('click', () => window.done.push(a.textContent.trim())));
    Hooks.callAll('renderChatMessageHTML', m, box);
    Hooks.callAll('createChatMessage', m);
    return m;
  };
  export const CommonSections = { itemFlavor() {}, description: (s, t) => s.push({ content: t }),
    expense: (d, a, i, t, f, e) => d.sections.push({ content: '<div><a data-action="applyResourceLoss" data-actor="' + a.uuid + '" data-item="' + i.uuid + '" data-resource="' + e.resource + '" data-amount="' + e.amount + '"><span class="fu-tag">Gastar ' + e.amount + ' ' + ({ mp: 'PM', ip: 'PI', hp: 'PV', fp: 'PF' })[e.resource] + '</span></a></div>' }) };
  export const CommonEvents = { calculateExpense() {}, feature() {}, skill() {} };
  export const ResourcePipeline = { calculateExpense: (e) => ({ ...e, traits: [] }),
    processRecovery: (r) => r.t.forEach((a) => window.done.push(a.name + ' +' + r.n + ' ' + r.k)), processLoss: (r) => r.t.forEach((a) => window.done.push(a.name + ' ' + r.n + ' ' + r.k)) };
  export class ResourceRequest { constructor(s, t, k, n) { Object.assign(this, { s, t, k, n }); } }
  export class FUChatBuilder { constructor(a, i) { Object.assign(this, { a, i }); } withFlags(f) { this.f = f; return this; } withData(d) { this.d = d; return this; } withRolls() { return this; }
    async create() { this.d.postRenderActions.forEach((f) => f()); return say(this.a, this.i, this.f, this.d.sections.map((s) => s.content).join('')); } }
  export class InlineSourceInfo { static fromChatMessage() { return { resolveActor: () => game.actors[0] }; } static fromInstance() { return {}; } }
  export const Effects = { getEffectData: async (id) => ({ name: id }), applyEffect: async (a, d) => window.done.push(a.name + ' ' + d.name) };
  export const InlineHelper = {};
  export class ExpressionContext { static fromSourceInfo() { return { withCheck() {} }; } }
  export const Expressions = { evaluateAsync: async (v) => eval(String(v).replace(/&step\\((.*?),.*?\\)/g, '$1').replace(/\\$dex/g, 8).replace(/\\$wlp/g, 10).replace(/floor/g, 'Math.floor').replace(/\\$cl/g, 12)) };
  export const InlineEffects = { onDropActor: async (a, _, d) => { if (d.status) a.statuses.add(d.status); window.done.push(a.name + ' ' + (d.status ?? d.effect.name)); } };
  export const ProgressDataModel = { notifyUpdate() {} };
  export const CheckConfiguration = { configure: () => ({ setDamage(t, n) { this.d = { type: t, n, addModifiers() {} }; }, getDamage() { return this.d; }, addTraits() {} }) };
  export const Checks = { constructDisplayCheck: () => ({}) };
  export class DamageRequest { constructor(s, t, d) { Object.assign(this, { t, d }); } }
  export const DamagePipeline = { process: async (r) => r.t.forEach((a) => window.done.push(a.name + ' -' + r.d.n + ' ' + r.d.type)) };
  export const BonusesDataModel = { collectDamageBonuses: () => [] };
`;

(async () => {
  const [out, only] = process.argv.slice(2);
  const lab = await mesa.open();
  let failed = 0;
  /** features: { tipo: [[código, nome, dados]] }; skills: [[código, nível]] */
  const run = async (name, { features = {}, skills = [], setup = () => {}, ...opt }, fn) => {
    if (only && !new RegExp(only, 'i').test(name)) return;
    const p = await mesa.table(lab, { foes: 'grupo', style: process.env.STYLE || 'pinceladas', variant: process.env.VARIANT, ...opt });
    await mesa.dialogs(p);
    await p.route('**/systems/projectfu/**', (r) => r.fulfill({ contentType: 'text/javascript', body: r.request().url().endsWith('/tudo.mjs') ? SYSTEM : "export * from '/systems/projectfu/tudo.mjs';" }));
    try {
      await p.evaluate(async ({ features, skills }) => {
        foundry.utils.getRoute = (x) => '/' + x;
        Object.assign(window, { said: [], done: [] });
        if (!game.user.isGM) game.users.activeGM = { id: 'gm' };
        game.messages = Object.assign([], { get: (id) => game.messages.find((m) => m.id === id) });
        game.i18n = { format: (k) => k, localize: (k) => k };
        const mods = await Promise.all(['classes/index.mjs', 'combat/guard.mjs'].map((f) => import('/scripts/features/' + f)));
        game.projectfu = { CheckConfiguration: { configure: () => new (class { updateTargetResults() {} })() } };
        mods[0].initClasses();
        const sys = await import('/systems/projectfu/tudo.mjs');
        for (const { actor } of mesa.cs) {
          actor.system.attributes = Object.fromEntries(['dex', 'ins', 'mig', 'wlp'].map((k) => [k, { current: k === 'wlp' ? 10 : 8 }]));
          actor.system.derived = { def: { value: 10 }, mdef: { value: 10 } };
          actor.update = async (c) => { for (const [k, v] of Object.entries(c)) { const path = k.split('.'); const last = path.pop(); path.reduce((o, x) => (o[x] ??= {}), actor)[last] = v; } };
          actor.toggleStatusEffect = async (s, { active }) => { actor.statuses[active ? 'add' : 'delete'](s); done.push(`${actor.name} ${active ? '+' : 'sem'} ${s}`); };
          actor.createEmbeddedDocuments = async (_, l) => l.forEach((e) => done.push(`${actor.name} ${e.name}`));
          actor.updateEmbeddedDocuments = async (_, l) => l.forEach((u) => done.push(`${u._id} fica com ${u['system.data.quantity']}`));
        }
        const a = game.actors[0];
        const all = new Map();
        const put = (i) => { all.set(i.uuid, i); a.items.push(i); return i; };
        a.items.get = (id) => a.items.find((i) => i.id === id);
        for (const [type, list] of Object.entries(features)) for (const [fuid, name, data] of list) {
          const i = put({ id: fuid, uuid: 'Item.' + fuid, name, type: 'classFeature', actor: a, parent: a, effects: [], img: '', system: { fuid, data: { type: 'projectfu.' + type, ...data } } });
          i.roll = () => sys.say(a, i, { projectfu: { Item: i.uuid } }, data.description ?? '');
          i.update = async (c) => { for (const [k, v] of Object.entries(c)) { const m = k.match(/combinations\.(\w+)\.effect/); (i.system.data.combinations[m[1]] ??= {}).effect = v; } };
          a.itemTypes.classFeature.push(i);
        }
        for (const [fuid, nl, name] of skills) { const i = put({ id: fuid, uuid: 'Item.' + fuid, name: name ?? fuid, type: 'skill', actor: a, parent: a, system: { fuid, level: { value: nl ?? 1 }, description: '' } }); a.itemTypes.skill.push(i); }
        const find = window.fromUuidSync;
        window.fromUuidSync = (u) => find(u) ?? all.get(u) ?? a.items.find((i) => i.uuid === u) ?? null;
        window.fromUuid = async (u) => fromUuidSync(u);
        a.clocks = {};
        a.resolveProgress = (id) => a.clocks[id] ?? null;
        a.updateProgress = async (id, n) => { a.clocks[id].current = Math.max(0, Math.min(a.clocks[id].max, a.clocks[id].current + n)); done.push(`${id} ${a.clocks[id].current}`); };
        a.itemTypes.spell = [];
        a.system.resources.mp.value = 50;
        // mensagens que o sistema monta pelas rotinas de teste
        game.projectfu = { Checks: {
          display: async (actor, item, cb) => { const c = { additionalData: {} }; cb(c); sys.say(actor, item, { projectfu: { Item: item.uuid } }, (c.additionalData.cooking?.effects ?? []).map((e) => e.effect).join('')); },
        }, CheckConfiguration: { initHrZero: (v) => v } };
      }, { features, skills });
      await p.evaluate(setup);
      await p.evaluate(async () => { mesa.Stage.selectedId = 'ch0'; await game.combat.startTurn(mesa.cs[0]); });
      await p.waitForTimeout(200);
      await fn(p);
      assert.deepEqual(p.errors, []);
      console.log('ok', name);
    } catch (err) {
      failed++;
      console.log('FALHOU', name, err.message.slice(0, 400), p.errors, await p.evaluate(() => [window.said, window.notes, window.done].map((x) => JSON.stringify(x))).catch(() => ''));
      if (out) await p.screenshot({ path: `${out}/falha.png` }).catch(() => {});
    }
    await p.close();
  };
  const skill = async (p, label) => {
    await p.click('[data-act="cat"][data-cat="skills"]');
    await p.waitForTimeout(150);
    await p.locator('[data-act="use"]', { hasText: new RegExp(label, 'i') }).first().click();
    await p.waitForTimeout(250);
  };
  const again = async (p) => { await p.click('text=/outra ação/i'); await p.waitForTimeout(150); };
  const mark = (p, name, value) => p.locator(`input[name="${name}"][value="${value}"]`).check({ force: true });
  const go = async (p) => { await p.click('button[data-action="ok"]'); await p.waitForTimeout(250); };
  const aim = async (p, ...ids) => { for (const id of ids) await p.evaluate((id) => document.querySelector(`[data-act="toggle"][data-key="${id}"], [data-act="card"][data-id="c${id}"]`).click(), id); await p.click('[data-act="confirm"]'); await p.waitForTimeout(400); };
  const rows = (p) => p.evaluate(() => [...document.querySelectorAll('.osc-ap-row, .osc-ap-pick')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
  const done = (p) => p.evaluate(() => window.done);
  const all = async (p) => { await p.click('[data-res="all"]'); await p.waitForTimeout(300); };
  const shot = async (p, name) => { if (out) await p.screenshot({ path: `${out}/${name}.png` }); };

  const BARD = {
    skills: [['magichant', 3], ['vibrato', 1, 'Vibrato'], ['power-chord', 1]],
    features: {
      verse: [['verse', 'Magicanto', { config: { low: 10, medium: 20, high: 30 } }]],
      key: [['fogo', 'Escala de Fogo', { damageType: 'fire', status: 'shaken', attribute: 'mig', resource: 'hp' }], ['agua', 'Escala de Água', { damageType: 'ice', status: 'slow', attribute: 'ins', resource: 'mp' }]],
      tone: [
        ['calm-tone', 'Tom Calmo', { description: '<p>Targets Recover: @GAIN[$wlp*2+10 @DATA[key.resource]]</p>' }],
        ['frantic-tone', 'Tom Frenético', { description: '<p>Targets Suffer: @DMG[$wlp*2 @DATA[key.type]]</p>' }],
        ['solemn-tone', 'Tom Solene', { description: '<p>Targets Gain: @EFFECT[pfu-solemn-resist]</p>' }],
      ],
    },
  };
  await run('Bardo: volume alto fere todos os inimigos sem mirar', BARD, async (p) => {
    await skill(p, 'Cantar verso');
    await mark(p, 'volume', 'high'); await mark(p, 'tone', 'frantic-tone');
    await shot(p, 'bardo-escolha');
    await go(p);
    assert.match((await rows(p)).join('\n'), /3 ALVOS 20 de dano de fogo/i);
    await shot(p, 'bardo-painel');
    await all(p);
    assert.deepEqual((await done(p)).sort(), ['Diabrete de Ferro -20 fire', 'Gastar 30 PM', 'Guardião de Latão -20 fire', 'Gárgula -20 fire'].sort());
  });
  await run('Bardo: volume médio cura os aliados, não quem canta, e dá o ataque do Vibrato', BARD, async (p) => {
    await skill(p, 'Cantar verso');
    await mark(p, 'volume', 'medium'); await mark(p, 'tone', 'calm-tone');
    await go(p);
    await all(p);
    const got = await done(p);
    assert.equal(got.filter((x) => /\+30 hp/.test(x)).length, 3);
    assert.ok(!got.some((x) => /^Cain \+/.test(x)));
    await again(p);
    await p.click('[data-act="cat"][data-cat="attack"]');
    await p.waitForTimeout(150);
    assert.match(await p.locator('[data-act="use"]').first().innerText(), /vibrato/i);
  });
  await run('Bardo: tom solene cura a condição da chave num alvo só', BARD, async (p) => {
    await skill(p, 'Cantar verso');
    await mark(p, 'tone', 'solemn-tone');
    await go(p);
    await aim(p, 'h1');
    await all(p);
    assert.ok((await done(p)).includes('Sorreio sem shaken'));
  });
  await run('Bardo: canção-tema dá meia no verso seguinte da mesma escala', { ...BARD, skills: [...BARD.skills, ['theme-song', 1]] }, async (p) => {
    await p.evaluate(() => { game.actors[0].effects.push({ flags: { 'otherside-modulo-fu': { canto: { type: 'fire' } } }, update: async () => {}, delete: async () => done.push('acabou') }); });
    await skill(p, 'Cantar verso');
    await mark(p, 'volume', 'high'); await mark(p, 'tone', 'frantic-tone');
    assert.match(await p.locator('.osc-cl-previa').innerText(), /15 PM/);
    await mark(p, 'key', 'agua');
    assert.match(await p.locator('.osc-cl-previa').innerText(), /30 PM/);
    await go(p);
    assert.ok((await done(p)).includes('acabou'));
  });
  await run('jogador: quem aplica é o mestre', { ...BARD, role: 'jogador' }, async (p) => {
    await skill(p, 'Cantar verso');
    await mark(p, 'volume', 'high'); await mark(p, 'tone', 'frantic-tone');
    await go(p);
    await all(p);
    const sent = await p.evaluate(() => window.sent.filter((m) => m.t === 'feat'));
    assert.equal(sent.length, 1);
    assert.deepEqual(await done(p), ['Gastar 30 PM']);
  });

  const COOK = {
    skills: [['cooking', 3], ['made-with-love', 2, 'Feito com Amor']],
    features: {
      cookbook: [['livro', 'Livro de receitas', { combinations: { bitter_salty: { effect: '<p>Cada alvo recupera: @GAIN[40 hp]</p>' }, bitter_sweet: { effect: '' }, salty_sweet: { effect: '<p>Cada alvo sofre: @EFFECT[slow]</p>' } } }]],
      ingredient: [['raiz', 'Raiz', { taste: 'bitter', quantity: 2 }], ['sal', 'Sal grosso', { taste: 'salty', quantity: 1 }], ['mel', 'Mel', { taste: 'sweet', quantity: 1 }]],
    },
  };
  await run('Gourmet: dois ingredientes, dois aliados e o estoque desce', COOK, async (p) => {
    await skill(p, 'Cozinhar');
    await mark(p, 'itens', 'raiz#0'); await mark(p, 'itens', 'sal#0'); await mark(p, 'amor', '1');
    await shot(p, 'gourmet-escolha');
    await go(p);
    await aim(p, 'h0', 'h2');
    await shot(p, 'gourmet-painel');
    await all(p);
    assert.deepEqual((await done(p)).filter((x) => /\+40|fica/.test(x)).sort(), ['Cain +40 hp', 'Luna +40 hp', 'raiz fica com 1', 'sal fica com 0'].sort());
  });
  await run('Gourmet: receita nova sai no dado e fica escrita', { ...COOK, setup: () => {
    window.Roll = class { async evaluate() { this.total = 4; return this; } async toMessage() {} };
  } }, async (p) => {
    await skill(p, 'Cozinhar');
    await mark(p, 'itens', 'raiz#0'); await mark(p, 'itens', 'mel#0');
    await go(p);
    await p.waitForTimeout(200);
    const wrote = await p.evaluate(() => game.actors[0].items.get('livro').system.data.combinations.bitter_sweet.effect);
    assert.match(wrote, /@GAIN/);
  });

  await run('Gourmet: no ataque livre a iguaria só chega a quem foi atingido, sem dano', { ...COOK, setup: () => {
    const a = game.actors[0];
    const knife = { id: 'faca', uuid: 'Item.faca', name: 'Faca', type: 'weapon', actor: a, parent: a, img: '', effects: [], system: { fuid: 'faca', category: { value: 'dagger' }, type: { value: 'melee' } } };
    for (const id of ['sal', 'mel']) a.items.get(id).system.data.quantity = 2;
    a.items.push(knife); a.itemTypes.weapon.push(knife); a.system.equipped = { mainHand: 'faca' };
    const find = window.fromUuidSync;
    window.fromUuidSync = (u) => (u === knife.uuid ? knife : find(u));
    game.projectfu.Checks.accuracyCheck = async (actor, item) => {
      const check = { id: 'k', type: 'accuracy', result: 12, actorUuid: actor.uuid, itemUuid: item.uuid, additionalData: { damage: { extra: 5 } } };
      const late = [];
      Hooks.callAll('projectfu.prepareCheck', check, actor, item, (fn) => late.push(fn));
      late.forEach((fn) => fn());
      window.damageLeft = check.additionalData.damage ?? null;
      const { recentTargets } = await import('/scripts/fu.mjs');
      check.additionalData.targets = recentTargets(actor, item).map((t) => ({ uuid: t.uuid, name: t.name, result: window.verdict }));
      return (await import('/systems/projectfu/tudo.mjs')).say(actor, item, { projectfu: { Item: item.uuid, Check: check } }, '');
    };
  } }, async (p) => {
    for (const [verdict, slow] of [['hit', true], ['miss', false]]) {
      await p.evaluate((v) => { window.verdict = v; window.done.length = 0; }, verdict);
      await skill(p, 'Cozinhar');
      await mark(p, 'itens', 'sal#0'); await mark(p, 'itens', 'mel#0'); await mark(p, 'modo', 'faca');
      await go(p); await aim(p, 'f0');
      assert.equal(await p.evaluate(() => window.damageLeft), null);
      if (!slow) { assert.ok(!(await done(p)).some((x) => /slow/.test(x))); break; }
      await shot(p, 'gourmet-ataque');
      await p.click('[data-res="feat"]'); await p.waitForTimeout(300);
      assert.ok((await done(p)).includes('Guardião de Latão slow'));
      await again(p);
    }
  });

  const MIND = {
    skills: [['psychic-gifts', 5]],
    setup: () => { game.actors[0].clocks['brainwave-clock'] = { current: 2, max: 4 }; },
    features: { psychicGift: [
      ['psychic-shield', 'Escudo Psíquico', { trigger: '', description: '<p>You Gain: @EFFECT[pfu-psychic-shield]</p>' }],
      ['psychic-backlash', 'Reação Psíquica', { trigger: '', description: "<p>Target Loses: @LOSS[5+(&cs('brainwave-clock')*5) mp]</p><p>Target Suffers: @EFFECT[dazed] or @EFFECT[shaken]</p>" }],
    ] },
  };
  await run('Psiônico: dom pela lista, com o valor contado antes de o relógio andar', MIND, async (p) => {
    await skill(p, 'Dons psíquicos');
    await mark(p, 'dom', 'psychic-backlash');
    await shot(p, 'psionico-escolha');
    await go(p);
    await aim(p, 'f0');
    const list = (await rows(p)).join('\n');
    assert.match(list, /Perder 15 PM/i);
    assert.match(list, /ATORDOADO.*ABALADO/i);
    await shot(p, 'psionico-painel');
    assert.ok((await done(p)).includes('brainwave-clock 3'));
    await p.click('[data-res="feat"] >> text=/atordoado/i');
    await p.waitForTimeout(200);
    assert.ok((await done(p)).includes('Guardião de Latão dazed'));
  });
  const blow = (p, result) => p.evaluate(async (result) => {
    const sys = await import('/systems/projectfu/tudo.mjs');
    const t = game.actors[0];
    const row = `<div class="targets"><span class="flexrow"><span class="target hit"><div>${t.name}</div><span class="endcap"><span class="hit">x</span></span></span><a data-action="applyDamage" data-id="${t.uuid}" data-fields="e30="><span class="fu-tag">Aplicar Dano</span></a></span></div>`;
    const m = sys.say(mesa.cs.find((c) => c.id === 'cf0').actor, { uuid: 'Item.golpe' }, { projectfu: { Item: 'Item.golpe', Check: { id: 'k', type: 'accuracy', result, actorUuid: 'Actor.f0', itemUuid: 'Item.golpe', additionalData: { damage: {}, targets: [{ uuid: t.uuid, name: t.name, result: 'hit' }] } } } }, row);
    m.content = row;
  }, result).then(() => p.waitForTimeout(300));
  const USER = { ...MIND, role: 'jogador' };
  await run('Psiônico: o escudo só aparece quando muda o golpe', USER, async (p) => {
    await blow(p, 14);
    assert.doesNotMatch((await rows(p)).join('\n'), /escudo/i);
    await blow(p, 13);
    assert.match((await rows(p)).join('\n'), /ESCUDO PSÍQUICO · 10 PM/i);
    await shot(p, 'psionico-escudo');
    await p.click('[data-res="react"]');
    await p.waitForTimeout(300);
    const sent = await p.evaluate(() => window.sent.filter((m) => m.t === 'react'));
    assert.equal(sent[0]?.defense, 14);
  });

  const strike = (p) => p.evaluate(async () => {
    const sys = await import('/systems/projectfu/tudo.mjs');
    const [a, foe] = [game.actors[0], mesa.cs.find((c) => c.id === 'cf0').actor];
    const row = `<div class="targets"><span class="flexrow"><span class="target hit"><div>${foe.name}</div><span class="endcap"><span class="hit">x</span></span></span><a data-action="applyDamage" data-id="${foe.uuid}" data-fields="e30="><span class="fu-tag">Aplicar Dano</span></a></span></div>`;
    sys.say(a, { uuid: 'Item.golpe' }, { projectfu: { Item: 'Item.golpe', Check: { id: 'k', type: 'accuracy', result: 14, actorUuid: a.uuid, itemUuid: 'Item.golpe', additionalData: { damage: { type: 'physical' }, targets: [{ uuid: foe.uuid, name: foe.name, result: 'hit' }] } } } }, row);
  }).then(() => p.waitForTimeout(300));
  await run('Inventor: a infusão aparece no golpe que acertou', { role: 'jogador', skills: [['gadgets', 1]], features: { infusions: [['inf', 'Infusões', { rank: 'basic', ipCost: 2, basicInfusions: [{ name: 'Fogo', extraDamage: 5, changedDamageType: 'fire', description: '' }, { name: 'Gelo', extraDamage: 5, changedDamageType: 'ice', description: '' }] }]] } }, async (p) => {
    await p.evaluate(() => { game.projectfu.Checks.modifyCheck = async (id, fn) => {
      const check = game.messages.at(-1).flags.projectfu.Check; const damage = { type: 'physical', plus: 0, addModifier(_, n) { this.plus += n; } };
      game.projectfu.CheckConfiguration.configure = () => ({ modifyDamage: (f) => f(damage) });
      fn(check); window.done.push(`${damage.type} +${damage.plus}`, `custa ${check.additionalData.infusion.ipCost}`);
    }; });
    await strike(p);
    assert.match((await rows(p)).join('\n'), /INFUSÃO · 2 PI/i);
    await p.click('[data-res="react"]'); await p.waitForTimeout(250);
    await mark(p, 'i', '1');
    await go(p);
    assert.deepEqual(await done(p), ['ice +5', 'custa 2']);
  });

  await run('Psiônico: a cura aparece depois de causar dano, com alguém em Crise', { ...USER, features: { psychicGift: [['life-transference', 'Transferência Vital', { trigger: '', description: "<p>Target Recovers: @GAIN[5+(&cs('brainwave-clock')*5) hp]</p>" }]] } }, async (p) => {
    await p.evaluate(() => { const { hp } = game.actors[0].system.resources; hp.value = 5; delete hp.inCrisis; });
    await strike(p);
    assert.doesNotMatch((await rows(p)).join('\n'), /TRANSFERÊNCIA/i);
    await p.evaluate(async () => {
      const foe = mesa.cs.find((c) => c.id === 'cf0').actor;
      (await import('/systems/projectfu/tudo.mjs')).say(foe, null, { projectfu: { Damage: 10, Source: { actorUuid: game.actors[0].uuid, itemUuid: 'Item.golpe' } } }, 'dano');
    });
    await p.waitForTimeout(300);
    assert.match((await rows(p)).join('\n'), /TRANSFERÊNCIA VITAL · 10 PM/i);
  });

  await run('dois cliques no mesmo poder abrem uma janela só', BARD, async (p) => {
    await p.click('[data-act="cat"][data-cat="skills"]'); await p.waitForTimeout(150);
    await p.locator('[data-act="use"]', { hasText: /Cantar verso/i }).first().evaluate((e) => { e.click(); e.click(); });
    await p.waitForTimeout(400);
    assert.equal(await p.locator('dialog').count(), 1);
    await p.click('dialog button[data-action="cancel"]'); await p.waitForTimeout(200);
    if (!await p.locator('[data-act="use"]').count()) await p.click('[data-act="cat"][data-cat="skills"]');
    await p.locator('[data-act="use"]', { hasText: /Cantar verso/i }).first().click(); await p.waitForTimeout(300);
    assert.equal(await p.locator('dialog').count(), 1, 'depois de voltar, a janela abre de novo');
  });
  await run('Dançarino: uma dança por turno', { skills: [['dance', 2]], features: { dance: [['angel-dance', 'Dança do Anjo', { duration: 'instant', description: '<p>You recover: @GAIN[10 hp]</p>' }]] } }, async (p) => {
    await skill(p, 'Dançar'); await go(p); await p.waitForTimeout(300);
    const cantou = await p.evaluate(() => window.said.length);
    assert.equal(cantou, 1);
    await again(p); await skill(p, 'Dançar');
    await shot(p, 'dancar-uma-vez');
    assert.equal(await p.locator('dialog').count(), 0);
    assert.match(await p.evaluate(() => JSON.stringify(window.notes)), /já dançou neste turno/i);
    assert.equal(await p.evaluate(() => window.said.length), 1);
    // no turno seguinte vale de novo
    await p.evaluate(() => { game.combat.round += 1; });
    assert.equal(await p.evaluate(async () => (await import('/scripts/features/classes/base.mjs')).usedNow(game.actors[0], 'dance')), false);
  });
  await run('Alquimia: voltar da janela guarda os dados do turno', { skills: [['gadgets', 1]], setup: () => {
    window.rolls = 0;
    window.Roll = class { async evaluate() { window.rolls += 1; this.dice = [{ results: [{ result: 14 }, { result: 8 }] }]; return this; } async toMessage() {} };
    window.fromUuid = async () => ({ getResultsForRoll: () => [{ description: '<p>Each target recovers: @GAIN[30 hp]</p>' }] });
  }, features: { alchemy: [['alq', 'Alquimia', { rank: 'basic', config: {} }]] } }, async (p) => {
    await skill(p, 'Alquimia'); await go(p);
    for (let i = 0; i < 2; i++) {
      await p.click('dialog button[data-action="cancel"]'); await p.waitForTimeout(200);
      if (!await p.locator('[data-act="use"]').count()) await p.click('[data-act="cat"][data-cat="skills"]');
      if (!i) await shot(p, 'alquimia-guardada-lista');
      await p.locator('[data-act="use"]', { hasText: /Alquimia/i }).first().click(); await p.waitForTimeout(250);
    }
    await shot(p, 'alquimia-guardada');
    assert.match(await p.locator('dialog').innerText(), /14, 8/);
    assert.equal(await p.evaluate(() => window.rolls), 1);
  });
  await run('Gourmet: Rodízio com quatro ingredientes só uma vez por cena', { ...COOK, skills: [...COOK.skills, ['all-you-can-eat', 1, 'Rodízio']] }, async (p) => {
    const max = async () => { if (!await p.locator('[data-act="use"]').count()) await p.click('[data-act="cat"][data-cat="skills"]'); await p.waitForTimeout(150); await p.locator('[data-act="use"]', { hasText: /Cozinhar/i }).first().click(); await p.waitForTimeout(250); for (const v of ['raiz#0', 'raiz#1', 'sal#0', 'mel#0']) await p.locator(`input[name="itens"][value="${v}"]`).check({ force: true, timeout: 500 }).catch(() => {}); return p.locator('input[name="itens"]:checked').count(); };
    assert.equal(await max(), 4);
    await p.click('dialog button[data-action="cancel"]'); await p.waitForTimeout(200);
    await p.evaluate(async () => { await game.actors[0].setFlag('otherside-modulo-fu', 'once-feast', game.combat.id); mesa.Stage.refresh(); });
    assert.equal(await max(), 3);
    await shot(p, 'rodizio-usado');
    assert.match(await p.locator('dialog').innerText(), /já foi usado/i);
  });
  await run('Dançarino: a segunda dança diferente custa 5 e a escolha é uma só', { skills: [['dance', 2]], setup: () => { mesa.flags.h0 = { PreviousDance: 'unicorn-dance' }; }, features: { dance: [['angel-dance', 'Dança do Anjo', { duration: 'nextTurn', description: '<p>You Gain: @EFFECT[pfu-angel-a] or @EFFECT[pfu-angel-b]</p>' }], ['banshee-dance', 'Dança da Banshee', { duration: 'instant', description: '<p>Target Suffers: @EFFECT[shaken]</p>' }]] } }, async (p) => {
    await skill(p, 'Dançar');
    assert.match(await p.locator('.osc-cl-previa').innerText(), /5 PM/);
    await go(p);
    assert.match((await rows(p)).join('\n'), /pfu-angel-a pfu-angel-b/i);
  });
  await run('Simbolista: vários links são uma escolha', { skills: [['symbolism', 1]], features: { symbol: [['elementos', 'Símbolo da Proteção', { description: '<p>You Spend: @LOSS[2 ip]</p><p>Target Gains: @EFFECT[pfu-a], @EFFECT[pfu-b], @EFFECT[pfu-c]</p>' }]] } }, async (p) => {
    await skill(p, 'Criar símbolo'); await go(p); await aim(p, 'h1');
    assert.match((await rows(p)).join('\n'), /pfu-a pfu-b pfu-c/i);
    await p.click('text=pfu-b'); await p.waitForTimeout(200);
    assert.deepEqual(await done(p), ['Sorreio pfu-b']);
  });
  await run('Florista: fim do turno pergunta qual inimigo', { features: { magiseed: [['asfodelo', 'Asfódelo', { effects: [{ start: 1, end: 1, effect: '<p>At the end of your turn, you may choose an enemy you can see.</p><p>Target Suffers: @EFFECT[shaken]</p>' }] }]] }, setup: () => {
    const a = game.actors[0]; const s = a.items.get('asfodelo');
    a.clocks.garden = { current: 0, max: 4 };
    a.system.floralist = { planted: s, garden: {}, togglePlantedMagiseed: async () => {} };
    s.roll = async () => (await import('/systems/projectfu/tudo.mjs')).say(a, s, { projectfu: { Item: s.uuid } }, s.system.data.effects[0].effect);
  } }, async (p) => {
    await p.evaluate(() => Hooks.callAll('projectfu.events.combat', { type: 'FU.EndOfTurn', actor: game.actors[0], actors: [] }, (f) => f()));
    await p.waitForTimeout(300);
    assert.match((await rows(p)).join('\n'), /Guardião de Latão.*Gárgula.*Diabrete/i);
    await p.click('[data-res="feat"] >> text=/gárgula/i'); await p.waitForTimeout(200);
    assert.deepEqual(await done(p), ['garden 1', 'Gárgula shaken']);
  });
  await run('Invocador: escolhe nascente, mira, e a versão fraca some quando há a forte', { skills: [['invocation', 1], ['wellspring-expansion', 1]], setup: () => {
    const a = game.actors[0]; const i = a.items.get('inv');
    a.wellspringManager = { activeWellsprings: { fire: true } };
    a.system.equipped = { mainHand: 'arco' }; a.items.push({ id: 'arco', type: 'weapon', system: { category: { value: 'bow' } } });
    i.system.data.useInvocation = async (e, k) => (await import('/systems/projectfu/tudo.mjs')).say(a, i, { projectfu: { Item: i.uuid } }, i.system.data[e][k].description);
  }, features: { invocations: [['inv', 'Invocações', { level: 'basic', fire: { basic: { name: 'Maldição', description: '<p>Target Suffers: @EFFECT[pfu-fire-hex] @EFFECT[pfu-fire-hex-wellspring-expansion]</p>' } } }]] } }, async (p) => {
    await skill(p, 'Invocar'); await go(p); await aim(p, 'f1');
    const list = (await rows(p)).join('\n');
    assert.match(list, /pfu-fire-hex-wellspring-expansion/i); assert.doesNotMatch(list, /hex( |$)/im);
  });
  await run('Inventor: rola, divide os dados e atinge o grupo', { skills: [['gadgets', 1]], setup: () => {
    window.Roll = class { async evaluate() { this.dice = [{ results: [{ result: 14 }, { result: 8 }] }]; return this; } async toMessage() {} };
    window.fromUuid = async () => ({ getResultsForRoll: () => [{ description: '<p>Each target recovers: @GAIN[30 hp]</p>' }] });
  }, features: { alchemy: [['alq', 'Alquimia', { rank: 'basic', config: {} }]] } }, async (p) => {
    await skill(p, 'Alquimia'); await go(p);
    await p.waitForTimeout(200);
    await shot(p, 'inventor-dados');
    await go(p);
    await all(p);
    assert.equal((await done(p)).filter((x) => /\+30 hp/.test(x)).length, 4);
    assert.ok((await done(p)).includes('Gastar 3 PI'));
  });
  await run('Arcanista: funde, depois dispensa', { skills: [['bind-and-summon', 1]], features: { arcanum: [['forja', 'Arcano da Forja', { merge: '<p>You Gain: @EFFECT[pfu-forja]</p>', dismiss: '<p>Targets Suffer: @DMG[30 fire]</p>' }]] } }, async (p) => {
    await skill(p, 'Invocar arcano'); await go(p);
    assert.match((await rows(p)).join('\n'), /pfu-forja/i); await all(p);
    await again(p); await skill(p, 'Dispensar'); await aim(p, 'f0');
    assert.match((await rows(p)).join('\n'), /30 de dano de fogo/i);
  });
  await run('Tempo Roubado: cada opção com o seu alvo e o custo certo', { skills: [['stolen-time', 3, 'Tempo Roubado']] }, async (p) => {
    await skill(p, 'Tempo Roubado');
    await mark(p, 'lento', 'Actor.f0'); await mark(p, 'dano', 'Actor.f0'); await mark(p, 'turno', 'Actor.h1');
    await shot(p, 'tempo-roubado');
    await go(p); await all(p);
    assert.deepEqual((await done(p)).sort(), ['Gastar 15 PM', 'Guardião de Latão -25 hp', 'Guardião de Latão slow'].sort());
  });
  await run('Mutante: paga um terço dos PV', { features: { therioform: [['lobo', 'Lobo', { description: 'a' }], ['urso', 'Urso', { description: 'b' }]] } }, async (p) => {
    await skill(p, 'terioformas'); await mark(p, 'f', 'lobo'); await mark(p, 'f', 'urso'); await go(p);
    assert.match((await rows(p)).join('\n'), /24 PV|24 hp/i);
    assert.deepEqual(await p.evaluate(() => game.actors[0].system.equipped.therioforms), ['lobo', 'urso']);
  });

  const spell = (fuid, name) => `(() => { const a = game.actors[0]; const i = { id: '${fuid}', uuid: 'Item.${fuid}', name: '${name}', type: 'spell', actor: a, parent: a, img: '', effects: [], system: { fuid: '${fuid}', cost: { resource: 'mp', amount: 10 }, targeting: { rule: 'multiple', max: 5 } } };
    i.roll = async () => { const { recentTargets } = await import('/scripts/fu.mjs'); window.done.push('${name}: ' + recentTargets(a, i).map((t) => t.name).join(', ')); (await import('/systems/projectfu/tudo.mjs')).say(a, i, { projectfu: { Item: i.uuid } }, ''); };
    a.items.push(i); a.itemTypes.spell.push(i); })()`;
  const magic = async (p, label) => { await p.click('[data-act="cat"][data-cat="spells"]'); await p.waitForTimeout(150); await p.locator('[data-act="use"]', { hasText: new RegExp(label, 'i') }).first().click(); await p.waitForTimeout(250); };
  for (const [fuid, name] of [['comet', 'Cometa'], ['volcano', 'Vulcão']]) {
    await run(`${name}: todos os inimigos sem mirar, ou um só com mira`, { setup: spell(fuid, name) }, async (p) => {
      await magic(p, name);
      await shot(p, `${fuid}-escolha`);
      await go(p);
      assert.deepEqual(await done(p), [`${name}: Guardião de Latão, Gárgula, Diabrete de Ferro`]);
      await again(p); await magic(p, name); await mark(p, 'modo', 'um'); await go(p); await aim(p, 'f1');
      assert.equal((await done(p))[1], `${name}: Gárgula`);
    });
  }
  await run('Arma Elemental: encantar a própria arma dá o ataque livre', { setup: `${spell('elemental-weapon', 'Arma Elemental')}; (() => { const a = game.actors[0]; const w = { id: 'faca', uuid: 'Item.faca', name: 'Faca', type: 'weapon', actor: a, parent: a, img: '', effects: [], system: { fuid: 'faca', category: { value: 'dagger' }, type: { value: 'melee' } } }; a.items.push(w); a.itemTypes.weapon.push(w); a.system.equipped = { mainHand: 'faca' }; a.items.find((i) => i.id === 'elemental-weapon').system.targeting = { rule: 'single', max: 1 };
    game.projectfu.Checks.accuracyCheck = async (_, i) => { window.done.push('golpe de ' + i.name); }; })()` }, async (p) => {
    await magic(p, 'Arma Elemental'); await aim(p, 'h0');
    await again(p);
    await p.click('[data-act="cat"][data-cat="attack"]'); await p.waitForTimeout(150);
    const first = p.locator('[data-act="use"]').first();
    assert.match(await first.innerText(), /arma elemental/i);
    await first.click(); await p.waitForTimeout(150); await aim(p, 'f0');
    assert.ok((await done(p)).includes('golpe de Faca'));
  });
  await run('Tecnomagia: só constructo ou elemental com condição, e cura as condições', { skills: [['gadgets', 1]], setup: () => {
    for (const [id, kind] of [['cf0', 'construct'], ['cf1', 'beast']]) { const a = mesa.cs.find((c) => c.id === id).actor; a.system.species = { value: kind }; a.statuses.add('slow'); }
  }, features: { magitech: [['tecno', 'Tecnomagia', { rank: 'basic', basic: '' }]] } }, async (p) => {
    await skill(p, 'Tecnomagia'); await aim(p, 'f1');
    assert.deepEqual(await done(p), []);
    if (await p.locator('text=/outra ação/i').isVisible()) await again(p);
    await skill(p, 'Tecnomagia'); await aim(p, 'f0');
    await shot(p, 'tecnomagia');
    if (await p.locator('[data-res="all"]').isVisible()) await all(p); else await p.click('[data-res="feat"]');
    await p.waitForTimeout(200);
    assert.ok((await done(p)).includes('Guardião de Latão sem slow'));
  });
  await run('Piloto: entra, liga a arma e ela aparece em ATACAR', { skills: [['personal-vehicle', 1]], setup: () => {
    const a = game.actors[0]; const get = (id) => a.items.get(id);
    const v = { vehicle: null, embarked: false, armor: null, weapons: [], supports: [] };
    Object.assign(v, { updateActiveVehicle: (x) => ({ vehicle: x }), updateEmbarked: () => ({ embarked: !v.embarked }), updateActiveWeaponModules: (x) => ({ weapons: v.weapons.includes(x) ? v.weapons.filter((w) => w !== x) : [...v.weapons, x] }), updateActiveArmorModule: (x) => ({ armor: v.armor === x ? null : x }), updateActiveSupportModules: (x) => ({ supports: [...v.supports, x] }) });
    a.system.vehicle = v;
    a.update = async (c) => { Object.assign(v, c['system.vehicle'] ?? {}); };
    game.projectfu.Checks.accuracyCheck = async (_, i) => { window.done.push('golpe de ' + i.name); };
    if (!get('carro')) throw new Error('sem veículo');
  }, features: { vehicle: [['carro', 'Corcel de Aço', { frame: 'steed', moduleSlots: 3, weaponSlots: 2 }]], weaponModule: [['canhao', 'Canhão', { weaponType: 'ranged', damage: { type: 'fire' }, description: '' }]], armorModule: [['placa', 'Blindagem', { description: '' }]] } }, async (p) => {
    await skill(p, 'Entrar no veículo'); await p.click('[data-act="executeAction"]'); await p.waitForTimeout(400); await again(p);
    await skill(p, 'Módulos do veículo'); await mark(p, 'm', 'canhao'); await mark(p, 'm', 'placa');
    await shot(p, 'veiculo-modulos');
    await go(p);
    const v = await p.evaluate(() => { const x = game.actors[0].system.vehicle; return [x.embarked, x.weapons.map((w) => w.name), x.armor?.name]; });
    assert.deepEqual(v, [true, ['Canhão'], 'Blindagem']);
    if (await p.locator('text=/outra ação/i').isVisible()) await again(p);
    await p.click('[data-act="cat"][data-cat="attack"]'); await p.waitForTimeout(150);
    await p.locator('[data-act="use"]', { hasText: /canhão/i }).first().click(); await p.waitForTimeout(150); await aim(p, 'f0');
    assert.ok((await done(p)).includes('golpe de Canhão'));
  });
  await run('Psiônico: Presença Reconfortante pergunta depois de dar cobertura', { ...MIND, features: { psychicGift: [['reassuring-presence', 'Presença Reconfortante', { trigger: '', description: "<p>Target Recovers: @GAIN[10+(&cs('brainwave-clock')*5) mp]</p>" }]] } }, async (p) => {
    await p.evaluate(async () => { const m = await import('/scripts/features/classes/reactions.mjs'); m.afterCover(game.actors[0], game.actors[1]); });
    await p.waitForTimeout(250);
    await shot(p, 'presenca');
    assert.match(await p.locator('button[data-action="ok"]').innerText(), /10 PM/);
    await go(p);
    assert.match((await rows(p)).join('\n'), /20 PM/);
    await p.locator('[data-res="feat"]').first().click(); await p.waitForTimeout(250);
    assert.ok((await done(p)).includes('Sorreio +20 mp'));
  });

  // ataques fora da vez, respostas a golpes e escolhas no acerto
  const ARMS = () => {
    window.arm = (a, id, name, category, type) => {
      const i = { roll: () => game.projectfu.Checks.accuracyCheck(a, i), id, uuid: 'Item.' + id, name, type: 'weapon', actor: a, parent: a, img: '', effects: [], system: { fuid: id, category: { value: category }, type: { value: type } } };
      a.items = Object.assign(Array.from(a.items ?? []).filter((x) => x.type !== 'weapon'), { get: (k) => a.items.find((x) => x.id === k) });
      a.items.push(i); a.itemTypes.weapon = [i]; a.itemTypes.basic = []; a.system.equipped = { mainHand: id };
      const find = window.fromUuidSync; window.fromUuidSync = (u) => (u === i.uuid ? i : find(u));
      return i;
    };
    game.projectfu.CheckConfiguration = { initHrZero: () => () => {}, configure: () => ({ modifyDamage() {} }) };
    game.projectfu.Checks.accuracyCheck = async (actor, item) => {
      const check = { id: 'x' + Math.random(), type: 'accuracy', result: 12, actorUuid: actor.uuid, itemUuid: item.uuid, modifiers: [], primary: 'dex', secondary: 'mig', additionalData: { damage: { type: 'physical' } } };
      const late = []; Hooks.callAll('projectfu.prepareCheck', check, actor, item, (fn) => late.push(fn)); late.forEach((fn) => fn());
      const { recentTargets } = await import('/scripts/fu.mjs');
      check.additionalData.targets = recentTargets(actor, item).map((t) => ({ uuid: t.uuid, name: t.name, result: 'hit' }));
      window.done.push(`${actor.name} ataca ${check.additionalData.targets.map((t) => t.name)} com ${item.name} +${check.modifiers.reduce((n, m) => n + m.value, 0)}${check.additionalData.hrZero ? ' RA0' : ''} ${check.primary}+${check.secondary}`);
      return (await import('/systems/projectfu/tudo.mjs')).say(actor, item, { projectfu: { Item: item.uuid, Check: check } }, '');
    };
    /** Golpe de `from` em `to`, com o resultado e a arma dados. */
    window.blow = async (from, to, item, result, more = {}) => {
      const sys = await import('/systems/projectfu/tudo.mjs');
      const row = `<div class="targets"><span class="flexrow"><span class="target hit"><div>${to.name}</div><span class="endcap"><span class="hit">x</span></span></span><a data-action="applyDamage" data-id="${to.uuid}" data-fields="e30="><span class="fu-tag">Aplicar Dano</span></a></span></div>`;
      const m = sys.say(from, item, { projectfu: { Item: item.uuid, Check: { id: 'k', type: 'accuracy', result, actorUuid: from.uuid, itemUuid: item.uuid, additionalData: { damage: { type: 'fire' }, targets: [{ uuid: to.uuid, name: to.name, result: more.verdict ?? 'hit' }] } } } }, more.verdict === 'miss' ? row.replace('target hit', 'target miss') : row);
      m.content = row;
    };
    window.hurt = async (from, to, item) => (await import('/systems/projectfu/tudo.mjs')).say(to, item, { projectfu: { Damage: 5, Source: { actorUuid: from.uuid, itemUuid: item.uuid, name: item.name } } }, 'dano');
  };
  const react = async (p, label) => { await p.locator('[data-res="react"]', { hasText: new RegExp(label, 'i') }).first().click(); await p.waitForTimeout(350); };
  const hit = (p, body) => p.evaluate(`(async () => { const a = game.actors[0], ally = game.actors[1], foe = mesa.cs.find((c) => c.id === 'cf0').actor; ${body} })()`).then(() => p.waitForTimeout(350));

  await run('Comandante: Carga de Cavalaria dá o ataque ao aliado, com bônus e sem Resultado Alto', { skills: [['charging-cavalry', 3, 'Carga de Cavalaria'], ['crushing-chariot', 1, 'Carruagem Devastadora']], setup: ARMS }, async (p) => {
    await hit(p, "arm(ally, 'lanca', 'Lança', 'spear', 'melee');");
    await skill(p, 'Carga de Cavalaria');
    await aim(p, 'h1');
    assert.match(await p.locator('.osc-cl').first().innerText(), /\+3 no teste, dano sem o Resultado Alto/);
    await shot(p, 'cavalaria');
    await p.locator('input[name="alvo"]').first().check({ force: true });
    await p.locator('button[data-action="ok"]').first().click(); await p.waitForTimeout(300);
    assert.ok((await done(p)).some((x) => /^Sorreio ataca Guardião de Latão com Lança \+3 RA0/.test(x)), JSON.stringify(await done(p)));
  });
  await run('Aceleração: marca o aliado e pergunta no fim do turno dele', { setup: () => {} }, async (p) => {
    await p.evaluate(ARMS);
    await p.evaluate(spell('acceleration', 'Aceleração'));
    await hit(p, "arm(ally, 'lanca', 'Lança', 'spear', 'melee'); ally.effects = []; ally.createEmbeddedDocuments = async (_, l) => l.forEach((e) => { e.uuid = 'Efeito.1'; e.update = async (c) => { e.flags['otherside-modulo-fu'].haste = Object.values(c)[0]; done.push('usos ' + Object.values(c)[0]); }; e.delete = async () => { ally.effects = []; done.push('acabou'); }; ally.effects.push(e); const f = window.fromUuidSync; window.fromUuidSync = (u) => (u === e.uuid ? e : f(u)); });");
    await magic(p, 'Aceleração'); await aim(p, 'h1');
    for (const want of ['usos 1', 'acabou']) {
      await hit(p, "Hooks.callAll('projectfu.events.combat', { type: 'FU.EndOfTurn', actor: ally }, () => {});");
      await p.locator('input[name="alvo"]').first().check({ force: true });
      await go(p);
      assert.ok((await done(p)).includes(want), JSON.stringify(await done(p)));
    }
  });
  const armed = async (p, first, second) => {
    await hit(p, `const kit = [['mainHand', 'd1', ${JSON.stringify(first)}], ['offHand', 'd2', ${JSON.stringify(second)}]].map(([s, id, [n, cat]]) => [s, arm(a, id, n, cat, 'melee')]); a.items = Object.assign([...a.items.filter((i) => i.type !== 'weapon'), ...kit.map(([, i]) => i)], { get: (k) => a.items.find((x) => x.id === k) }); a.itemTypes.weapon = kit.map(([, i]) => i); a.system.equipped = Object.fromEntries(kit.map(([s, i]) => [s, i.id]));`);
    await p.click('[data-act="cat"][data-cat="attack"]'); await p.waitForTimeout(300);
  };
  await run('Duas armas: a mesma categoria dá dois ataques, um com cada arma, sem Resultado Alto', { setup: ARMS }, async (p) => {
    await armed(p, ['Espada', 'sword'], ['Sabre', 'sword']); await shot(p, 'duas-armas-lista');
    await p.locator('[data-act="use"]', { hasText: /duas armas/i }).first().click(); await p.waitForTimeout(200); await p.click('text=/^usar$/i'); await p.waitForTimeout(300);
    await mark(p, 'com', 'w:d2'); await p.locator('input[name="alvo"]').first().check({ force: true }); await shot(p, 'duas-armas'); await go(p); await p.waitForTimeout(150);
    assert.equal(await p.locator('input[name="com"]').count(), 1);
    await p.locator('input[name="alvo"]').nth(1).check({ force: true }); await go(p);
    const got = (await done(p)).filter((x) => /ataca/.test(x));
    assert.ok(got.length === 2 && got.every((x) => /RA0/.test(x)) && /Sabre/.test(got[0]) && /Espada/.test(got[1]), JSON.stringify(got));
  });
  await run('Duas armas: categorias diferentes só com Ambidestria', { setup: ARMS }, async (p) => {
    await armed(p, ['Espada', 'sword'], ['Adaga', 'dagger']);
    assert.equal(await p.locator('[data-act="use"]', { hasText: /duas armas/i }).count(), 0);
  });
  await run('Gourmet: arma multi leva a iguaria a dois, e Garfo e Faca causa dano', { ...COOK, skills: [...COOK.skills, ['knife-and-fork', 1, 'Garfo e Faca']], setup: ARMS }, async (p) => {
    await hit(p, "for (const id of ['sal', 'mel']) a.items.get(id).system.data.quantity = 2; const keep = [...a.items]; const w = arm(a, 'chicote', 'Chicote', 'flail', 'melee'); w.system.quality = { value: 'Multi (2)' }; game.projectfu.CheckConfiguration.initHrZero = (z) => (c) => { c.additionalData.hrZero = z; }; const roll = game.projectfu.Checks.accuracyCheck; game.projectfu.Checks.accuracyCheck = async (x, i, cb) => { const c = { additionalData: {} }; cb?.(c); done.push('RA ' + (c.additionalData.hrZero ? 'zero' : 'normal')); return roll(x, i); };");
    await skill(p, 'Cozinhar');
    await mark(p, 'itens', 'sal#0'); await mark(p, 'itens', 'mel#0'); await mark(p, 'modo', 'chicote');
    assert.match(await p.locator('.osc-cl-previa').innerText(), /também causa dano/);
    await shot(p, 'garfo-e-faca'); await go(p); await aim(p, 'f0', 'f1');
    const [hitting, dish] = await p.evaluate(() => [game.messages.at(-2).flags.projectfu.Check, game.messages.at(-1).flags['otherside-modulo-fu'].feature]);
    assert.ok(hitting.additionalData.damage); assert.equal(dish.targets.length, 2);
    assert.ok((await done(p)).includes('RA zero'));
  });
  await run('Gourmet: Sal e Pimenta troca o ingrediente escolhido', { ...COOK, skills: [...COOK.skills, ['salt-and-pepper', 1, 'Sal e Pimenta']], setup: () => { const r = game.actors[0].system.resources; r.ip = { value: 6, max: 6 }; } }, async (p) => {
    await skill(p, 'Cozinhar');
    await mark(p, 'itens', 'raiz#0'); await mark(p, 'itens', 'mel#0'); await mark(p, 'troca', 'sal');
    assert.match(await p.locator('.osc-cl-previa').innerText(), /marque também/);
    await mark(p, 'troca', 'mel'); await mark(p, 'sabor', 'salty'); await shot(p, 'sal-e-pimenta');
    assert.match(await p.locator('.osc-cl-previa').innerText(), /Amargo \+ Salgado/);
    await mark(p, 'troca', 'raiz');
    assert.match(await p.locator('.osc-cl-previa').innerText(), /Salgado \+ Doce/);
  });
  const FOCUS = "ally.effects = [{ statuses: new Set(['focus']), flags: { projectfu: { Source: { actorUuid: a.uuid } } } }];";
  const LIFE = { ...MIND, skills: [['psychic-gifts', 5], ['cognitive-focus', 3, 'Foco Cognitivo']], features: { psychicGift: [['life-transference', 'Transferência Vital', { trigger: '', description: "<p>Target Recovers: @GAIN[5+(&cs('brainwave-clock')*5) hp]</p>" }], ['reassuring-presence', 'Presença Reconfortante', { trigger: '', description: "<p>Ally Recovers: @GAIN[10+(&cs('brainwave-clock')*5) mp]</p>" }]] } };
  await run('Psiônico: aliado em Crise só recebe a Transferência se for o foco, com a cura maior', LIFE, async (p) => {
    const list = (focus) => p.evaluate(`(async () => { const { lifeTargets, giftAmount } = await import('/scripts/features/classes/esper.mjs'); const a = game.actors[0], ally = game.actors[1]; a.system.level = { value: 20 }; ally.effects = []; for (const x of [a, ally]) { x.system.resources.hp.value = 5; x.system.resources.hp.max = 60; delete x.system.resources.hp.inCrisis; } ${focus ? FOCUS : ''} return lifeTargets(a).map((x) => x.name + ' ' + giftAmount(a, 'life-transference', x)); })()`);
    assert.deepEqual(await list(false), ['Cain 25']);
    assert.deepEqual(await list(true), ['Cain 25', 'Sorreio 31']);
    await skill(p, 'Dons psíquicos'); await go(p); await aim(p, 'h1');
    assert.match((await rows(p)).join('\n'), /Recuperar 31 PV/i);
  });
  await run('Psiônico: Presença Reconfortante no foco recupera mais e cura uma condição', LIFE, async (p) => {
    await hit(p, `${FOCUS} ally.statuses.add('dazed'); ally.statuses.add('slow'); const m = await import('/scripts/features/classes/reactions.mjs'); m.afterCover(a, ally);`);
    await go(p); await shot(p, 'presenca-foco');
    const text = (await rows(p)).join('\n');
    assert.match(text, /26 PM/); assert.match(text, /Curar Atordoado/i); assert.doesNotMatch(text, /Lento/i);
  });
  await run('Bardo: Barreira Sonora entra sozinha e a Harmonia vai aos inimigos', { ...BARD, skills: [...BARD.skills, ['sound-barrier', 4, 'Barreira Sonora'], ['resonance', 2, 'Harmonia'], ['theme-song', 1, 'Música Tema']], setup: ARMS }, async (p) => {
    await hit(p, "const all = [...a.items]; const w = arm(a, 'cajado', 'Cajado', 'arcane', 'melee'); game.actors[0].getFlag = (_, k) => a.marks?.[k]; a.setFlag = async (_, k, v) => { (a.marks ??= {})[k] = v; }; for (const { actor } of mesa.cs) { actor.effects = []; actor.createEmbeddedDocuments = async (_, l) => l.forEach((e) => { actor.effects.push({ ...e, delete: async () => { actor.effects.splice(0); }, update: async () => {} }); done.push(actor.name + ' ' + e.name + ' ' + (e.system.changes ?? []).map((c) => c.key.split('.').pop() + c.value)); }); }");
    await skill(p, 'Cantar verso');
    await mark(p, 'volume', 'high'); await mark(p, 'tone', 'frantic-tone'); await mark(p, 'echo', 'pm'); await mark(p, 'boost', 'theme');
    await shot(p, 'bardo-harmonia'); await go(p);
    assert.ok((await done(p)).includes('Cain Barreira Sonora physical-4'), JSON.stringify(await done(p)));
    await all(p);
    assert.equal((await done(p)).filter((x) => /Harmonia/.test(x)).length, 3);
    const mp = await p.evaluate(async () => { const a = game.actors[0], foe = mesa.cs.find((c) => c.id === 'cf0').actor; a.system.resources.mp.value = 10; a.system.resources.mp.max = 50; const old = window.fromUuidSync; window.fromUuidSync = (u) => (u === a.uuid ? a : old(u)); const m = (await import('/systems/projectfu/tudo.mjs')).say(foe, null, { projectfu: { Damage: 10, Source: {} } }, 'dano'); await new Promise((r) => setTimeout(r, 100)); return a.system.resources.mp.value; });
    assert.equal(mp, 12);
    assert.equal(await p.evaluate(async () => (await import('/scripts/features/classes/base.mjs')).usedNow(game.actors[0], 'theme', 'scene')), true);
    await p.evaluate(() => { game.actors[0].effects = []; });
    await again(p); await skill(p, 'Cantar verso');
    assert.equal(await p.locator('input[name="boost"][value="theme"]').count(), 0);
  });
  await run('Contra-ataque: só com resultado par, contra quem atacou', { skills: [['counterattack', 1, 'Contra-ataque']], setup: ARMS }, async (p) => {
    await hit(p, "arm(a, 'faca', 'Faca', 'dagger', 'melee'); window.claw = arm(foe, 'garra', 'Garra', 'brawling', 'melee'); await blow(foe, a, claw, 11, { verdict: 'miss' });");
    assert.equal(await p.locator('[data-res="react"]').count(), 0);
    await hit(p, "await blow(foe, a, claw, 12, { verdict: 'miss' });");
    await shot(p, 'contra-ataque');
    await react(p, 'contra-ataque'); await go(p);
    assert.ok((await done(p)).some((x) => /^Cain ataca Guardião de Latão com Faca \+0 RA0/.test(x)), JSON.stringify(await done(p)));
  });
  await run('Fogo Cruzado: paga 5 mais o resultado e o golpe erra', { skills: [['crossfire', 1, 'Fogo Cruzado'], ['bullet-break', 1, 'Tiroteio']], setup: ARMS }, async (p) => {
    await hit(p, "arm(a, 'pistola', 'Pistola', 'firearm', 'ranged'); await blow(foe, ally, arm(foe, 'arco', 'Arco', 'bow', 'ranged'), 12);");
    await react(p, 'fogo cruzado · 17 PM'); await shot(p, 'fogo-cruzado');
    assert.equal(await p.evaluate(() => game.messages[0].flags.projectfu.Check.additionalData.targets[0].result), 'miss');
    await go(p);
    assert.ok((await done(p)).some((x) => /com Pistola .*RA0/.test(x)), JSON.stringify(await done(p)));
  });
  await run('Quebra-Ossos: troca o dano por uma condição', { skills: [['bone-crusher', 2, 'Quebra-Ossos']], setup: ARMS }, async (p) => {
    await hit(p, "game.projectfu.Checks.modifyCheck = async (id, fn) => { const c = game.messages.at(-1).flags.projectfu.Check; await fn(c); done.push('dano ' + (c.additionalData.damage ? 'sim' : 'não')); }; await blow(a, foe, arm(a, 'maca', 'Maça', 'heavy', 'melee'), 14);");
    await react(p, 'quebra-ossos'); await mark(p, 'o', 'dazed'); await shot(p, 'quebra-ossos'); await go(p);
    assert.ok((await done(p)).includes('dano não'));
    await p.locator('[data-res="feat"]').first().click(); await p.waitForTimeout(250);
    assert.ok((await done(p)).includes('Guardião de Latão dazed'));
  });
  await run('Imbatível: uma vez por cena, 0 PV vira 1', { skills: [['unbreakable', 1, 'Imbatível'], ['ecdysis', 1, 'Ecdise']], setup: ARMS }, async (p) => {
    await hit(p, "game.combat.id ??= 'b'; window.claw = arm(foe, 'garra', 'Garra', 'brawling', 'melee'); await blow(foe, a, claw, 13); a.system.resources.hp.value = 0; await hurt(foe, a, claw);");
    await shot(p, 'imbativel');
    await react(p, 'imbatível');
    assert.equal(await p.evaluate(() => game.actors[0].system.resources.hp.value), 1);
    await hit(p, "await blow(foe, a, claw, 13); a.system.resources.hp.value = 0; await hurt(foe, a, claw);");
    assert.equal(await p.locator('[data-res="react"]', { hasText: /imbatível/i }).count(), 0);
  });
  await run('Dançarino: Espetáculo faz as danças em ordem, sem PM', { skills: [['showstopper', 1, 'Espetáculo']], features: { dance: [['lion-dance', 'Dança do Leão', { description: '<p>Você recebe: @GAIN[5 hp]</p>', duration: 'instant' }], ['peacock-dance', 'Dança do Pavão', { description: '<p>O alvo sofre: @EFFECT[shaken]</p>', duration: 'instant' }]] }, setup: () => { game.actors[0].system.resources.fp = { value: 2 }; } }, async (p) => {
    await skill(p, 'Espetáculo');
    await mark(p, 'd1', 'peacock-dance'); await shot(p, 'espetaculo'); await go(p);
    await p.locator('input[name="a"]').first().check({ force: true }); await go(p);
    await p.waitForTimeout(300);
    const said = await p.evaluate(() => window.said.join('\n'));
    assert.match(said, /Gastar 1 PF/); assert.match(said, /GAIN\[5 hp\][\s\S]*EFFECT\[shaken\]/); assert.doesNotMatch(said, /PM/);
  });
  await run('Matemágica: todos com aquele dado, pelo dobro', { skills: [['mathemagic', 1, 'Matemágica']] }, async (p) => {
    await p.evaluate(spell('raio', 'Raio').replace("rule: 'multiple', max: 5", "rule: 'single'"));
    await magic(p, 'Raio'); await mark(p, 'modo', 'conta'); await mark(p, 'attr', 'wlp'); await mark(p, 'dado', '10');
    await shot(p, 'matematica'); await go(p);
    assert.match((await done(p)).join('\n'), /Raio: .*Cain/);
    assert.match((await rows(p)).join('\n'), /Matemágica.*10 PM/i);
  });

  // casos cheios: várias respostas no mesmo golpe
  const FULL = { skills: [['bone-crusher', 2, 'Quebra-Ossos'], ['heartbreaker', 1, 'Desalmado'], ['iron-forest', 1, 'Floresta de Ferro'], ['lucky-seven', 1, 'Sete da Sorte'], ['counterattack', 1, 'Contra-ataque'], ['painful-lesson', 2, 'Lição Dolorosa'], ['heart-of-darkness', 1, 'Coração da Escuridão'], ['ecdysis', 1, 'Ecdise'], ['crossfire', 1, 'Fogo Cruzado']], features: { infusions: [['inf', 'Infusões', { rank: 'basic', ipCost: 2, basicInfusions: [{ name: 'Fogo', extraDamage: 5, changedDamageType: 'fire', description: '' }] }]] }, setup: ARMS };
  await run('cheio: acerto próprio com cinco escolhas', FULL, async (p) => {
    await hit(p, "a.system.bonds = [{ name: foe.name, strength: 2 }]; a.system.resources.mp.value = 50; await blow(a, foe, arm(a, 'lanca', 'Lança', 'spear', 'melee'), 14); const m = game.messages.at(-1); Object.assign(m.flags.projectfu.Check, { roll: {}, primary: { result: 5 }, secondary: { result: 6 } }); Hooks.callAll('renderChatMessageHTML', m);");
    await shot(p, 'cheio-acerto');
    assert.equal(await p.locator('[data-res="react"]').count(), 5);
    assert.ok(await p.evaluate(() => { const e = document.querySelector('.osc-ap'); return e.scrollHeight <= e.clientHeight + 2; }), 'o painel cortou alguma coisa');
  });
  await run('cheio: depois de sofrer dano, quatro respostas', FULL, async (p) => {
    await hit(p, "arm(a, 'faca', 'Faca', 'dagger', 'melee'); window.claw = arm(foe, 'garra', 'Garra', 'brawling', 'melee'); await blow(foe, a, claw, 12); a.system.resources.hp.value = 20; await hurt(foe, a, claw);");
    await shot(p, 'cheio-sofrido');
    assert.equal(await p.locator('[data-res="react"]').count(), 4);
    assert.ok(await p.evaluate(() => { const e = document.querySelector('.osc-ap'); return e.scrollHeight <= e.clientHeight + 2; }), 'o painel cortou alguma coisa');
  });
  await run('cheio: o mestre vê que um jogador ainda pode responder', FULL, async (p) => {
    await hit(p, "game.users.push({ id: 'u1', active: true, isGM: false, name: 'Ana' }); a.testUserPermission = (u) => u.id === 'u1' || u.isGM; arm(a, 'arco2', 'Arco', 'bow', 'ranged'); await blow(foe, ally, arm(foe, 'arco', 'Arco', 'bow', 'ranged'), 12);");
    await shot(p, 'cheio-mestre');
    assert.match(await p.locator('.osc-ap-hold').innerText(), /Cain pode usar Fogo Cruzado/i);
    assert.equal(await p.locator('[data-res="react"]').count(), 0);
  });

  await run('Alta Velocidade: pergunta no começo do conflito e cobra os PM', { skills: [['high-speed', 2, 'Alta Velocidade']], setup: ARMS }, async (p) => {
    await hit(p, "arm(a, 'arco', 'Arco', 'bow', 'ranged'); Hooks.callAll('projectfu.events.combat', { type: 'FU.StartOfCombat' }, () => {});");
    await p.waitForTimeout(4100);
    await shot(p, 'alta-velocidade');
    await p.locator('input[name="alvo"]').first().check({ force: true }); await go(p); await p.waitForTimeout(300);
    const got = await done(p);
    assert.ok(got.includes('Cain pfu-high-speed-check-bonus') && got.some((x) => /^Cain ataca .* com Arco/.test(x)), JSON.stringify(got));
    assert.match(await p.evaluate(() => window.said.join()), /Gastar 10 PM/);
  });

  // poderes heroicos que mudam a ação inteira
  const heroic = (p, ...list) => p.evaluate((list) => { const a = game.actors[0]; for (const [fuid, name] of list) { const i = { id: fuid, uuid: 'Item.' + fuid, name, type: 'heroic', actor: a, parent: a, img: '', effects: [], system: { fuid, description: '' } }; a.items.push(i); (a.itemTypes.heroic ??= []).push(i); } }, list);
  const TRIO = "const kit = ['mainHand', 'offHand', 'phantom'].map((s, n) => [s, arm(a, 'l' + n, ['Espada', 'Adaga', 'Sabre'][n], n === 1 ? 'dagger' : 'sword', 'melee')]); a.items = Object.assign([...a.items.filter((i) => i.type !== 'weapon'), ...kit.map(([, i]) => i)], { get: (k) => a.items.find((x) => x.id === k) }); a.system.equipped = Object.fromEntries(kit.map(([s, i]) => [s, i.id]));";
  await run('Corte Triplo e Ou Vai ou Racha: linhas próprias em ATACAR', { setup: ARMS }, async (p) => {
    await hit(p, TRIO); await heroic(p, ['triple-slash', 'Corte Triplo'], ['make-it-or-break-it', 'Ou Vai ou Racha']);
    await p.click('[data-act="cat"][data-cat="attack"]'); await p.waitForTimeout(900); await shot(p, 'atacar-heroicos');
    await p.locator('[data-act="use"]', { hasText: /corte triplo/i }).first().click(); await p.waitForTimeout(200); await p.click('text=/^usar$/i'); await p.waitForTimeout(300);
    for (let i = 0; i < 3; i++) { if (i === 1) await shot(p, 'corte-triplo'); await p.locator('input[name="alvo"]').first().check({ force: true }); await go(p); await p.waitForTimeout(150); }
    const got = (await done(p)).filter((x) => /ataca/.test(x));
    assert.equal(got.length, 3); assert.ok(got.every((x) => /RA0/.test(x)) && /Espada/.test(got[0]) && /Adaga/.test(got[1]) && /Sabre/.test(got[2]), JSON.stringify(got));
  });
  await run('Ou Vai ou Racha: escolhe a arma e marca o teste', { setup: ARMS }, async (p) => {
    await hit(p, TRIO); await heroic(p, ['make-it-or-break-it', 'Ou Vai ou Racha']);
    await p.click('[data-act="cat"][data-cat="attack"]'); await p.waitForTimeout(200);
    await p.locator('[data-act="use"]', { hasText: /ou vai ou racha/i }).first().click(); await p.waitForTimeout(300);
    await mark(p, 'w', 'l1'); await shot(p, 'ou-vai-ou-racha'); await go(p); await aim(p, 'f0');
    assert.ok(await p.evaluate(() => !!game.messages.at(-1).flags.projectfu.Check.additionalData.oscBreak));
    assert.match((await done(p)).join(), /com Adaga/);
  });
  await run('Bimago: dois feitiços, um gasto só', { setup: ARMS }, async (p) => {
    await hit(p, "arm(a, 'cajado', 'Cajado', 'arcane', 'melee');"); await heroic(p, ['bimagus', 'Bimago']);
    await p.evaluate(() => { const a = game.actors[0]; for (const [id, name, n] of [['f1', 'Fulgur', 30], ['f2', 'Ventus', 10]]) { const i = { id, uuid: 'Item.' + id, name, type: 'spell', actor: a, parent: a, img: '', effects: [], system: { fuid: id, description: '', cost: { amount: String(n), resource: 'mp' }, targeting: { rule: 'single', max: 1 } }, roll: async () => done.push('conjura ' + name) }; a.items.push(i); a.itemTypes.spell.push(i); } });
    await skill(p, 'Bimago');
    await mark(p, 'f', 'f1'); await p.locator('input[name="a"]').first().check({ force: true }); await go(p);
    await p.locator('input[name="a"]').first().check({ force: true }); await shot(p, 'bimago'); await go(p); await p.waitForTimeout(300);
    assert.match(await p.evaluate(() => window.said.join()), /Gastar 20 PM/);
    assert.deepEqual((await done(p)).filter((x) => /conjura/.test(x)), ['conjura Fulgur', 'conjura Ventus']);
  });
  await run('Varredura Rápida: um teste para todos os inimigos', {}, async (p) => {
    await heroic(p, ['quick-scan', 'Varredura Rápida']);
    await p.evaluate(async () => { const { recentTargets } = await import('/scripts/fu.mjs'); game.projectfu.ActionHandler = class { constructor(a) { this.a = a; } async handleAction(k) { done.push(`${k} ${recentTargets(this.a).length}`); } }; });
    await p.click('[data-act="cat"][data-cat="actions"]'); await p.waitForTimeout(200);
    await p.locator('[data-act="use"]', { hasText: /estudar/i }).first().click(); await p.waitForTimeout(300);
    await shot(p, 'varredura-rapida'); await go(p); await p.waitForTimeout(300);
    const n = await p.evaluate(() => mesa.cs.filter((c) => c.id.startsWith('cf')).length);
    assert.ok((await done(p)).includes(`study ${n}`), JSON.stringify(await done(p)));
  });
  await run('Golpe Pulverizador: Trespassar com arma pesada ganha dano', { skills: [['breach', 2, 'Trespassar']], setup: ARMS }, async (p) => {
    await heroic(p, ['pulverizing-strike', 'Golpe Pulverizador']);
    await hit(p, `arm(a, 'malho', 'Malho', 'heavy', 'melee'); const s = a.items.find((i) => i.id === 'breach'); const C = { configure: (c) => ({ setDamage(t, n) { c.additionalData.damage = { type: t }; return this; }, modifyDamage(f) { f({ addModifiers() {} }); return this; }, addDamageBonus(l, n) { done.push(l + ' +' + n); return this; } }) };
      game.projectfu.CheckConfiguration = C; game.projectfu.Checks.modifyCheck = async (id, fn) => fn(game.messages.at(-1).flags.projectfu.Check);
      await blow(a, foe, s, 14); const c = game.messages.at(-1).flags.projectfu.Check; delete c.additionalData.damage; c.additionalData.weaponUsedBySkill = 'Item.malho'; Hooks.callAll('renderChatMessageHTML', game.messages.at(-1));`);
    await shot(p, 'golpe-pulverizador'); await react(p, 'golpe pulverizador'); await shot(p, 'golpe-pulverizador-opcao'); await go(p);
    assert.ok((await done(p)).includes('Trespassar +4'), JSON.stringify(await done(p)));
  });
  await run('Cloromancia Maior: a semente que sai repete um efeito', { features: { garden: [['jardim', 'Jardim', {}]], magiseed: [['cravo', 'Cravo', { effects: [{ start: 0, end: 3, effect: '<p>At the end of your turn, choose an enemy. They suffer: @EFFECT[slow]</p>' }] }]] } }, async (p) => {
    await heroic(p, ['greater-chloromancy', 'Cloromancia Maior']);
    await p.evaluate(async () => {
      const a = game.actors[0]; const seed = a.items.find((i) => i.id === 'cravo'); a.clocks.garden = { current: 3, max: 4 };
      a.system.floralist = { planted: seed, garden: {}, togglePlantedMagiseed: async () => { a.system.floralist.planted = null; } };
      Hooks.callAll('projectfu.events.combat', { type: 'FU.EndOfTurn', actor: a }, (fn) => fn());
    });
    await p.waitForTimeout(300); await shot(p, 'cloromancia-maior'); await go(p); await p.waitForTimeout(200);
    assert.match(await p.evaluate(() => window.said.join()), /EFFECT\[slow\][\s\S]*Gastar 20 PM|Gastar 20 PM[\s\S]*EFFECT\[slow\]/);
  });

  await run('Varredura Rápida: com mais de uma criatura, as fichas viram páginas', {}, async (p) => {
    await p.evaluate(async () => {
      const { initScan } = await import('/scripts/scan.mjs'); initScan();
      const foes = mesa.cs.filter((c) => c.id.startsWith('cf')).map((c) => c.actor);
      Hooks.callAll('projectfu.events.study', { actor: game.actors[0], result: 16, targets: [...foes, foes[0]].map((actor) => ({ actor })) });
    });
    await p.waitForTimeout(500); await shot(p, 'varredura-paginas');
    const cards = () => p.locator('.osc-scan-card').count();
    assert.equal(await cards(), 1);
    await p.click('.osc-scan-next');
    assert.match(await p.locator('.osc-scan-card').innerText(), /gárgula/i);
  });

  await lab.close();
  process.exit(failed ? 1 : 0);
})();
