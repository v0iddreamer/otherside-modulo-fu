import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { createElement: () => { let h = ''; return { set innerHTML(v) { h = v; }, content: { get textContent() { return h.replace(/<[^>]+>/g, ''); } } }; } };
globalThis.Hooks = { on() {} };
globalThis.foundry ??= { utils: {}, applications: { api: {} } };
globalThis.game = { combat: null, user: {} };
const { amount, curesIn, keepLinks, said } = await import('../scripts/features/classes/base.mjs');
const { verseText } = await import('../scripts/features/classes/chanter.mjs');
const { openChoices, pairKey, pairs } = await import('../scripts/features/classes/gourmet.mjs');
const { byLevel, mixTarget, seedPlan } = await import('../scripts/features/classes/others.mjs');
const { allowed, swapDice } = await import('../scripts/features/classes/bonuses.mjs');
const { anomaly, bimagusCost, breakWeapon, capUpdate, patchRequest, redouble, trioOf } = await import('../scripts/features/classes/mastery.mjs');
const { infusionsOf } = await import('../scripts/features/classes/reactions.mjs');

const hero = { uuid: 'h', type: 'character', system: { level: { value: 32 }, attributes: { wlp: { current: 10 } } } };

test('contas do sistema viram número na prévia', () => {
  assert.equal(amount(hero, '40+(10*floor($cl/30))'), 50);
  assert.equal(amount(hero, '($wlp*2)+&amp;step(10,20,30)'), 40);
  assert.equal(amount(hero, '&sl*2'), null);
  assert.equal(said(hero, '<p>Sofre: @DMG[&step(20,30,40) fire]</p>'), 'Sofre: 30 de dano de fogo');
});

test('verso: a chave preenche o tom e deixa só o efeito que combina', () => {
  const tone = { system: { data: { description: '<p>Targets Gain: @EFFECT[pfu-menacing-tone-fire], or @EFFECT[pfu-menacing-tone-ice]</p><p>@DMG[5 @DATA[key.type]]</p>' } } };
  const text = verseText(tone, { system: { data: { damageType: 'ice', attribute: 'dex' } } });
  assert.match(text, /tone-ice/);
  assert.doesNotMatch(text, /tone-fire/);
  assert.match(text, /@DMG\[5 ice\]/);
  assert.equal(keepLinks('@EFFECT[a] or @EFFECT[b]', () => false), '@EFFECT[a] or @EFFECT[b]');
});

test('curas escritas sem link', () => {
  assert.deepEqual(curesIn('recover from <b>dazed</b> and <b>shaken</b>.'), ['dazed', 'shaken']);
  assert.equal(curesIn('ganha @EFFECT[slow]'), null);
});

test('receita: pares sem repetir, e nada que já esteja no livro', () => {
  assert.deepEqual(pairs(['bitter', 'bitter', 'sweet']).map((p) => p.join('_')), ['bitter_bitter', 'bitter_sweet']);
  assert.equal(pairKey('sweet', 'bitter'), 'bitter_sweet');
  assert.equal(openChoices(3, new Set()).length, 1);
  assert.equal(openChoices(3, new Set(['GAIN hp'])).length, 0);
});

test('alquimia: faixas do dado do alvo e dano pelo nível', () => {
  assert.deepEqual([1, 6, 7, 11, 12, 16, 17, 20].map((f) => mixTarget(f)[1]), ['aliado', 'aliado', 'inimigo', 'inimigo', 'grupo', 'grupo', 'inimigos', 'inimigos']);
  assert.match(byLevel(hero, '@DMG[20 fire] or @DMG[30 fire] or @DMG[40 fire]'), /sofre: @DMG\[30 fire\]/);
});

test('semente: quem recebe sai do texto', () => {
  const seed = { system: { data: { effects: [{ start: 1, end: 1, effect: 'choose an enemy @EFFECT[slow]' }, { start: 2, end: 3, effect: 'You and every ally recover from <b>slow</b>.' }] } } };
  assert.equal(seedPlan(hero, seed, 0).text, '');
  assert.equal(seedPlan(hero, seed, 1).pickOne, true);
  assert.deepEqual(seedPlan(hero, seed, 2).cure[0].statuses, ['slow']);
});

test('infusões abrem pelo nível', () => {
  const item = (rank) => ({ system: { data: { rank, basicInfusions: ['a'], advancedInfusions: ['b'], superiorInfusions: ['c'] } } });
  assert.deepEqual(infusionsOf(item('advanced')), ['a', 'b']);
});

test('bônus de poder só com o equipamento que o livro pede', () => {
  const gear = { espada: { type: 'weapon', system: { category: { value: 'sword' }, type: { value: 'melee' } } }, adaga: { type: 'weapon', system: { category: { value: 'dagger' }, type: { value: 'melee' } } }, escudo: { type: 'shield', system: {} }, placas: { type: 'armor', system: { isMartial: { value: true } } } };
  const who = (equipped) => ({ system: { equipped }, items: Object.entries(gear).map(([id, i]) => ({ id, ...i })) });
  const change = (fuid, key = 'system.derived.def.bonus') => ({ key, effect: { transfer: true, parent: { type: 'heroic', system: { fuid } } } });
  assert.equal(allowed(who({ mainHand: 'espada', offHand: 'adaga' }), change('ambidextrous')), true);
  assert.equal(allowed(who({ mainHand: 'espada', offHand: 'espada' }), change('ambidextrous')), false);
  assert.equal(allowed(who({ mainHand: 'espada' }), change('blade-adept')), false);
  assert.equal(allowed(who({ mainHand: 'espada', offHand: 'escudo' }), change('hoplite')), true);
  assert.equal(allowed(who({ armor: 'placas' }), change('bullet-time')), false);
  assert.equal(allowed(who({ armor: 'placas' }), change('bullet-time', 'system.derived.init.value')), true);
  assert.equal(allowed(who({}), change('outro')), true);
});

test('troca de dado: só o menor, e só quando o novo é maior', () => {
  const hero2 = { items: [{ type: 'skill', name: 'Psicocinese', system: { fuid: 'psychokinesis', level: { value: 1 } } }], system: { attributes: { dex: { current: 8 }, mig: { current: 6 }, wlp: { current: 10 }, ins: { current: 12 } } } };
  const roll = (type, primary, secondary) => { const c = { type, primary, secondary }; swapDice(c, hero2, { type: 'weapon' }); return `${c.primary}+${c.secondary}`; };
  assert.equal(roll('accuracy', 'dex', 'mig'), 'dex+wlp');
  assert.equal(roll('accuracy', 'ins', 'ins'), 'ins+ins');
  assert.equal(roll('magic', 'dex', 'mig'), 'dex+mig');
});

test('Bimago: gasta o mínimo que cobre os dois feitiços', () => {
  assert.deepEqual([[20, 10], [30, 15], [50, 20], [50, 25], [20, 15]].map(([a, b]) => bimagusCost(a, b)), [20, 25, 50, null, null]);
});

test('Anomalia: imune vira vulnerável uma vez, e o feitiço acaba', () => {
  let gone = 0;
  const actor = { effects: [{ system: { fuid: 'pfu-anomaly' }, delete: async () => { gone++; } }], system: { affinities: { fire: { current: 2 }, ice: { current: 1 } } } };
  const ctx = (damageType, affinity) => ({ actor, damageType, affinity, modifiers: new Map([['affinity', 0]]) });
  const cold = ctx('ice', 1); anomaly(cold);
  assert.deepEqual([cold.affinity, gone], [1, 0]);
  const hot = ctx('fire', 2); anomaly(hot);
  assert.deepEqual([hot.affinity, hot.modifiers.get('affinity'), gone], [-1, 2, 1]);
});

test('Ou Vai ou Racha: o bônus é o Resultado Alto e acompanha o dado refeito', () => {
  const check = { primary: { result: 7 }, secondary: { result: 4 }, additionalData: { oscBreak: 'c', damage: { _modifiers: [] } } };
  redouble(check);
  redouble({ ...check, primary: { result: 9 } });
  assert.deepEqual(check.additionalData.damage._modifiers.map((m) => m.amount), [9]);
});

test('Ou Vai ou Racha: par muda a forma, e na segunda vez vai para a mochila', async () => {
  globalThis.ui = { notifications: { info() {}, warn() {} } };
  const before = globalThis.game;
  globalThis.game = { ...before, combat: { id: 'c', started: true } };
  const set = (o) => async (c) => { for (const [k, v] of Object.entries(c)) { const p = k.split('.'); const last = p.pop(); p.reduce((x, y) => (x[y] ??= {}), o)[last] = v; } };
  const actor = { name: 'Cain', system: { equipped: { mainHand: 'w' } } };
  actor.update = set(actor);
  const item = { id: 'w', name: 'Lâmina', actor, flags: {}, system: { isTransforming: true, activeForm: 'primaryForm' } };
  item.update = set(item);
  globalThis.fromUuidSync = () => item;
  const check = (id, result) => ({ id, result, itemUuid: 'w', additionalData: { oscBreak: 'c' } });
  assert.equal(await breakWeapon(check('a', 11)), false);
  assert.equal(await breakWeapon(check('b', 12)), true);
  assert.equal(await breakWeapon(check('b', 12)), false);
  assert.deepEqual([item.system.activeForm, actor.system.equipped.mainHand], ['secondaryForm', 'w']);
  await breakWeapon(check('d', 14));
  assert.equal(actor.system.equipped.mainHand, null);
  globalThis.game = before;
});

test('Corte Triplo: três lâminas de uma mão e nenhuma armadura', () => {
  const arm = (id, category, hands = 'one-handed') => ({ id, type: 'weapon', system: { category: { value: category }, type: { value: 'melee' }, hands: { value: hands } } });
  const who = (equipped, items = [arm('a', 'sword'), arm('b', 'dagger'), arm('c', 'sword'), arm('d', 'sword', 'two-handed')]) => ({ items, system: { equipped } });
  assert.equal(trioOf(who({ mainHand: 'a', offHand: 'b', phantom: 'c' })).arms.length, 3);
  assert.ok(trioOf(who({ mainHand: 'a', offHand: 'b', phantom: 'd' })).why);
  assert.ok(trioOf(who({ mainHand: 'a', offHand: 'b', phantom: 'c', armor: 'x' })).why);
});

test('Dosagem Precisa: até 150%, e a cura comum não derruba quem já passou', () => {
  class Request { constructor(targets, amount, itemUuid) { Object.assign(this, { targets, amount, resourceType: 'hp', sourceInfo: { itemUuid } }); this.uncapped = false; } }
  patchRequest(Request);
  const healer = { items: [{ type: 'heroic', name: 'Skillful Dosage', system: { fuid: 'skillful-dosage' } }] };
  const items = { cura: { type: 'spell', actor: healer }, outra: { type: 'spell', actor: { items: [] } } };
  globalThis.fromUuidSync = (u) => items[u];
  const target = (value) => ({ uuid: 't', system: { resources: { hp: { value, max: 50 } } } });
  const heal = (a, n, item) => { const r = new Request([a], n, item); if (!r.uncapped) return null; const c = { system: { resources: { hp: { value: a.system.resources.hp.value + n } } } }; capUpdate(a, c); return c.system.resources.hp.value; };
  assert.equal(heal(target(40), 60, 'cura'), 75);
  assert.equal(heal(target(40), 20, 'cura'), 60);
  assert.equal(heal(target(40), 60, 'outra'), null);
  assert.equal(heal(target(70), 20, 'outra'), 70);
});

test('Sal e Pimenta: troca só o ingrediente escolhido, e por outro sabor', async () => {
  const { season } = await import('../scripts/features/classes/gourmet.mjs');
  const used = [{ item: { id: 'a' }, taste: 'bitter' }, { item: { id: 'b' }, taste: 'sweet' }, { item: { id: 'b' }, taste: 'sweet' }];
  assert.deepEqual(season(used, 'a', 'sour'), ['sour', 'sweet', 'sweet']);
  assert.deepEqual(season(used, 'b', 'sour'), ['bitter', 'sour', 'sweet']);
  assert.equal(season(used, 'b', 'sweet'), null);
  assert.equal(season(used, 'c', 'sour'), null);
});

test('receita que causa condição oferece as seis do livro', () => assert.equal(openChoices(2, new Set()).length, 6));

test('dons: a soma dos níveis entra na recuperação e na perda, não em outros códigos', async () => {
  const { raise } = await import('../scripts/features/classes/esper.mjs');
  assert.equal(raise('@GAIN[5+(2*5) hp] @LOSS[5 mp] @EFFECT[slow]', 16, 10), '@GAIN[(5+(2*5))+16 hp] @LOSS[(5)+10 mp] @EFFECT[slow]');
  assert.equal(raise('@GAIN[5 hp]', 0, 0), '@GAIN[5 hp]');
});

test('duas armas: mesma categoria, ou Ambidestria', async () => {
  const { pairOf } = await import('../scripts/features/classes/two-weapons.mjs');
  const w = (id, category) => ({ id, type: 'weapon', system: { category: { value: category } } });
  const who = (items, equipped, heroic = []) => ({ type: 'character', items, itemTypes: { heroic }, system: { equipped } });
  assert.ok(pairOf(who([w('a', 'sword'), w('b', 'sword')], { mainHand: 'a', offHand: 'b' })));
  assert.equal(pairOf(who([w('a', 'sword'), w('b', 'dagger')], { mainHand: 'a', offHand: 'b' })), null);
  assert.equal(pairOf(who([w('a', 'sword')], { mainHand: 'a', offHand: 'a' })), null);
  assert.equal(pairOf(who([w('a', 'sword'), { id: 'b', type: 'shield', system: {} }], { mainHand: 'a', offHand: 'b' })), null);
});
