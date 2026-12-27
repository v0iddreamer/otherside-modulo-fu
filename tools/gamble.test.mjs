import test from 'node:test';
import assert from 'node:assert/strict';
import { isGamble, outcome, bet, fixedTargets, cast, initGamble } from '../scripts/features/combat/gamble.mjs';

let tables = 0;
/** Janela, dado e verificação do sistema simulados. */
function mesa({ mp = 40, hp = 45, dice = [], answers = [] } = {}) {
  const hooks = {};
  const sent = [];
  globalThis.Hooks = { on: (k, fn) => (hooks[k] ??= []).push(fn) };
  globalThis.ui = { notifications: { warn() {} } };
  globalThis.ChatMessage = { getSpeaker: () => ({}) };
  globalThis.Roll = class {
    constructor(f) { this.f = f; }
    async evaluate() {
      const n = Number(this.f.split('d')[0]);
      this.dice = [{ results: dice.splice(0, n).map((result) => ({ result })) }];
      this.total = this.dice[0].results.reduce((s, r) => s + r.result, 0);
      return this;
    }
    async toMessage() { sent.push(this.f); }
  };
  const asked = [];
  globalThis.foundry = { applications: { api: { DialogV2: { wait: async (o) => {
    asked.push(o);
    const pick = answers.shift();
    return o.buttons.find((b) => b.action === pick)?.callback() ?? null;
  } } } } };
  globalThis.game = {
    settings: { get: () => undefined },
    projectfu: { CheckConfiguration: { configure: (check) => {
      const c = {
        getExpense: () => check.expense, setExpense: (type, total) => { check.expense = { type, total }; },
        setResource: (type, amount) => { check.resource = { type, amount }; }, setEffects: (e) => { check.effects = e; },
        setDamage: (type, value) => { check.damage = { type, value }; return c; }, addDamageBonusIfDefined: () => c, addTraits: () => c,
      };
      return c;
    } } },
  };
  const item = { id: 'g', uuid: 'Item.g', type: 'spell', name: 'Gamble', system: { fuid: 'gamble' } };
  const actor = (id) => ({ id, uuid: 'Actor.' + id, name: id, statuses: new Set(), system: { attributes: { wlp: { current: 8 } }, resources: { hp: { value: hp, max: 60 }, mp: { value: mp, max: 60 } } } });
  const combat = { id: 'b' + ++tables, isTurnStarted: true, started: true, round: 1, combatants: [], turns: [] };
  const seat = (a, o = {}) => combat.combatants.push({ id: 'c' + a.id, actor: a, parent: combat, ...o }) && a;
  const use = (targets) => async () => {
    const check = { expense: { type: 'mp', total: 10 }, additionalData: { targets } };
    const data = { sections: [] };
    const flags = {};
    for (const fn of hooks['projectfu.processCheck']) fn(check, me, item, () => {});
    for (const fn of hooks['projectfu.renderCheck']) fn(data, check, me, item, flags);
    out.push({ check, data, flags, html: data.sections.map((s) => s.content).join('') });
  };
  const out = [];
  const me = seat(actor('ana'));
  combat.combatant = combat.combatants[0];
  initGamble();
  return { me, item, combat, actor, seat, use, out, sent, asked };
}

test('reconhece o feitiço em inglês e em português', () => {
  assert.ok(isGamble({ type: 'spell', name: 'Apostar', system: {} }));
  assert.ok(isGamble({ type: 'spell', name: 'X', system: { fuid: 'gamble' } }));
  assert.ok(!isGamble({ type: 'skill', name: 'Gamble', system: {} }));
});

test('a tabela segue o livro (LB 192)', () => {
  assert.deepEqual([1, 2, 3, 4, 6, 7, 8, 9, 12].map((n) => outcome(n).status ?? outcome(n).kind),
    ['half', 'poisoned', 'poisoned', 'slow', 'slow', 'heal', 'heal', 'damage', 'damage']);
  assert.equal(outcome(7).target.max, 3);
});

test('20 PM rolam dois dados e um deles vale; voltar da mira não rola de novo', async () => {
  const m = mesa({ dice: [2, 8, 5, 5], answers: ['d2', 'f1', 'f0'] });
  const plan = await bet(m.combat, m.me, m.item);
  assert.deepEqual([plan.faces, plan.face, plan.kind], [[2, 8], 8, 'heal']);
  assert.deepEqual(m.sent, ['2d8']);
  const again = await bet(m.combat, m.me, m.item);
  assert.deepEqual([again.faces, again.face], [[2, 8], 2]);
  assert.deepEqual(m.sent, ['2d8']);
});

test('sem 20 PM só há um dado, e sem 10 PM não há aposta', async () => {
  const m = mesa({ mp: 15, answers: ['cancel'] });
  assert.equal(await bet(m.combat, m.me, m.item), null);
  assert.deepEqual(m.asked[0].buttons.map((b) => b.action), ['d1', 'cancel']);
  const n = mesa({ mp: 9 });
  assert.equal(await bet(n.combat, n.me, n.item), null);
  assert.equal(n.asked.length, 0);
});

test('1: metade dos PV e metade dos PM que sobram depois do custo', async () => {
  const m = mesa({ hp: 45, mp: 41 });
  const plan = { faces: [1, 1], face: 1, ...outcome(1) };
  assert.deepEqual(fixedTargets(m.combat, m.me, plan), [m.me]);
  await cast(m.combat, m.me, m.item, plan, m.use([]));
  const { check, html, flags } = m.out[0];
  assert.deepEqual(check.expense, { type: 'mp', total: 20 });
  assert.deepEqual(check.resource, { type: 'hp', amount: -22 });
  assert.match(html, /Perder 10 PM/);
  assert.equal(flags.projectfu.ResourceLoss, true);
});

test('4 a 6: todos de pé e à vista, menos quem já está lento', () => {
  const m = mesa();
  const b = m.seat(m.actor('bia'));
  b.statuses.add('slow');
  const foe = m.seat(m.actor('orc'));
  m.seat(m.actor('oculto'), { hidden: true });
  m.seat(m.actor('caido')).system.resources.hp.value = 0;
  assert.deepEqual(fixedTargets(m.combat, m.me, outcome(5)), [m.me, foe]);
});

test('7 e 8: cura 50 PV e dá um botão de condições por alvo', async () => {
  const m = mesa();
  await cast(m.combat, m.me, m.item, { faces: [7], face: 7, ...outcome(7) }, m.use([{ uuid: 'Actor.ana', name: 'Ana <b>' }, { uuid: 'Actor.bia', name: 'Bia' }]));
  const { check, html, flags } = m.out[0];
  assert.deepEqual([check.expense.total, check.resource], [10, { type: 'hp', amount: 50 }]);
  assert.equal(html.match(/data-action="clearEffect"/g).length, 2);
  assert.ok(!html.includes('Ana <b>'));
  assert.equal(flags.projectfu.Effects, true);
});

test('9 ou mais: 30 de dano do tipo do d6, e outra rolagem do mesmo item não herda a aposta', async () => {
  const m = mesa({ dice: [5] });
  const plan = { faces: [9], face: 9, ...outcome(9) };
  assert.equal(fixedTargets(m.combat, m.me, plan), null);
  await cast(m.combat, m.me, m.item, plan, m.use([]));
  assert.deepEqual(m.out[0].check.damage, { type: 'fire', value: 30 });
  await m.use([])();
  assert.equal(m.out[1].check.damage, undefined);
  assert.equal(m.out[1].data.sections.length, 0);
});
