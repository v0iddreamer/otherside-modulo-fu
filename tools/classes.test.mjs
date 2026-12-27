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
