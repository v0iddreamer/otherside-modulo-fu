import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULE_ID as ID } from '../scripts/util.mjs';

const messages = {};
globalThis.Hooks = { on: (n, f) => (messages[n] ??= []).push(f), callAll: (n, ...a) => messages[n]?.forEach((f) => f(...a)) };
const { beginInitiative, bondWith, decidedFor, helpFor, initiativeClick, initInitiative, rollsInitiative, stepOf, supported, topFoe, winnerOf } = await import('../scripts/features/combat/initiative.mjs');
const { initOf } = await import('../scripts/features/combat/initiative.mjs');

const settings = {};
const notes = [];
let chat = [];
let dice = []; // resultados dos dois dados, na ordem em que forem rolados
let combat;
let received;

function actor(id, type, init, bonds = []) {
  return {
    id, uuid: `Actor.${id}`, name: id, type, isOwner: true, getFlag: () => null, testUserPermission: (u) => u.id === id,
    system: { bonds, derived: { init: { value: init } }, resources: { hp: { value: 20, max: 20 } }, attributes: { dex: { current: 8 }, ins: { current: 8 } } },
  };
}
/** O caminho de um teste do ProjectFU: prepara, soma e manda ao chat com a marca. */
async function check(type, a, prepare) {
  const c = { type, modifiers: [], additionalData: {}, critThreshold: 6 };
  prepare(c, a);
  const [x, y] = dice.shift();
  const result = x + y + c.modifiers.reduce((n, m) => n + m.value, 0);
  const flag = { ...c, actorUuid: a.uuid, result, fumble: x === 1 && y === 1, critical: x === y && x >= c.critThreshold };
  const msg = { flags: { projectfu: { Check: flag } }, getFlag: (_, k) => msg.flags.projectfu[k] };
  chat.push(msg);
  Hooks.callAll('createChatMessage', msg);
}
const settle = () => new Promise((r) => setTimeout(r, 5));

function mesa(units, { started = false } = {}) {
  const flags = {};
  chat = [];
  notes.length = 0;
  Object.assign(settings, { enabled: true, initiative: true, prepareBattle: true, staging: {}, exploreReturn: {} });
  combat = {
    id: 'b', started, isTurnStarted: false, system: { firstTurn: null, currentTurn: null }, currentRoundTurnsTaken: [], rounds: 0,
    combatants: units.map((a) => ({ id: `c${a.id}`, name: a.name, actor: a, faction: a.type === 'character' ? 'friendly' : 'hostile' })),
    getFlag: (_, k) => flags[k] ?? null, setFlag: async (_, k, v) => { flags[k] = structuredClone(v); }, unsetFlag: async (_, k) => { delete flags[k]; },
    update: async (d) => { Object.assign(combat.system, d.system); }, nextRound: async () => { combat.rounds++; },
    startCombat: async () => {
      assert.ok(decidedFor(combat));
      const side = await foundry.applications.api.DialogV2.prompt({ classes: ['dialog-first-turn'] });
      await combat.update({ system: { firstTurn: side, currentTurn: side } });
      combat.started = true;
    },
  };
  const gm = { id: 'gm', isGM: true, active: true };
  globalThis.canvas = { scene: { id: 'arena' } };
  globalThis.ui = { notifications: { warn: (t) => notes.push(t), info: (t) => notes.push(t), error: (t) => notes.push(t) } };
  const conf = { setDifficulty(n) { this.c.additionalData.difficulty = n; return this; }, setLabel() {} };
  globalThis.game = {
    user: gm, users: { activeGM: gm, get: (id) => ({ id }) }, combat, combats: [combat], actors: { get: (id) => units.find((a) => a.id === id) },
    socket: { on: (_, f) => { received = f; }, emit() {} },
    settings: { get: (_, k) => settings[k], set: async (_, k, v) => { settings[k] = v; } },
    projectfu: { CheckConfiguration: { configure: (c) => ({ ...conf, c }) }, Checks: { supportCheck: (a, f) => check('support', a, f), attributeCheck: (a, _attrs, _item, f) => check('attribute', a, f) } },
  };
}
globalThis.foundry = { utils: { randomID: () => 'teste' }, applications: { api: { DialogV2: { prompt: async () => 'janela' } } } };
mesa([]);
initInitiative();
const state = () => combat.getFlag(ID, 'initiative');

test('dificuldade é a maior Iniciativa de pé e só personagens testam', async () => {
  const dead = actor('morto', 'npc', 15);
  dead.system.resources.hp.value = 0;
  const pet = actor('lobo', 'npc', 0);
  mesa([actor('ana', 'character', 0), actor('orc', 'npc', 8), actor('golem', 'npc', 11), dead, pet]);
  combat.combatants.at(-1).faction = 'friendly';
  assert.deepEqual(topFoe(combat), { name: 'golem', value: 11 });
  assert.ok(rollsInitiative(combat));
  await beginInitiative(combat);
  assert.deepEqual(state().heroes, ['ana']);
  assert.equal(state().lead, 'ana', 'sozinho, lidera sem perguntar');
  assert.equal(stepOf(state()), 'final');
  assert.equal(settings.staging.open, true);
  settings.initiative = false;
  assert.equal(rollsInitiative(combat), false);
});

test('apoios, modificador, só o Laço mais forte e empate a favor dos heróis', async () => {
  mesa([actor('Ana', 'character', -2), actor('bia', 'character', -2, [{ name: 'ana de Raska', strength: 1 }]), actor('caio', 'character', 0, [{ name: 'Ana', strength: 3 }]), actor('davi', 'character', 0, [{ name: 'Ana', strength: 2 }]), actor('orc', 'npc', 9)]);
  await beginInitiative(combat);
  await initiativeClick('lead', 'Ana');
  await initiativeClick('roll', 'Ana');
  assert.equal(chat.length, 0, 'o líder rola por último');
  dice = [[7, 5], [4, 5], [6, 4]]; // bia 10 com -2; caio 9 falha; davi 10
  await Promise.all(['bia', 'caio', 'davi'].map((id) => initiativeClick('roll', id)));
  await settle();
  const s = state();
  assert.deepEqual(['bia', 'caio', 'davi'].map((id) => supported(s.rolls.find((r) => r.id === id))), [true, false, true]);
  assert.deepEqual(helpFor(s), { count: 2, bond: 2 }, 'o Laço de quem falhou não conta');
  dice = [[4, 3]]; // 7 - 2 + 2 + 2 = 9
  await initiativeClick('roll', 'Ana');
  await settle();
  assert.equal(state().rolls.at(-1).total, 9);
  assert.equal(winnerOf(state()), 'friendly');
  await initiativeClick('start');
  assert.deepEqual([combat.started, combat.system.firstTurn, state(), settings.staging], [true, 'friendly', null, {}]);
  assert.equal(await foundry.applications.api.DialogV2.prompt({ classes: ['dialog-first-turn'] }), 'janela', 'depois, o sistema volta a perguntar');
});

test('falha crítica perde, e rolar de novo troca o resultado até começar', async () => {
  mesa([actor('ana', 'character', 20), actor('orc', 'npc', 9)]);
  await beginInitiative(combat);
  dice = [[1, 1]];
  await initiativeClick('roll', 'ana');
  await settle();
  assert.equal(winnerOf(state()), 'hostile');
  const again = structuredClone(chat[0].flags);
  Object.assign(again.projectfu.Check, { fumble: false, critical: false, result: 26 });
  Hooks.callAll('createChatMessage', { flags: again, getFlag: (_, k) => again.projectfu[k] });
  await settle();
  assert.equal(winnerOf(state()), 'friendly');
  assert.equal(state().rolls.length, 1);
});

test('jogador só lidera com o próprio herói, e o primeiro fica', async () => {
  mesa([actor('ana', 'character', 0), actor('bia', 'character', 0), actor('orc', 'npc', 9)]);
  await beginInitiative(combat);
  received({ t: 'inilead', id: 'teste', actor: 'bia', user: 'ana' });
  await settle();
  assert.equal(state().lead, null);
  received({ t: 'inilead', id: 'teste', actor: 'ana', user: 'ana' });
  await settle();
  received({ t: 'inilead', id: 'teste', actor: 'bia', user: 'bia' });
  await settle();
  assert.equal(state().lead, 'ana');
  await initiativeClick('back');
  assert.deepEqual([state(), settings.staging.open], [null, false]);
});

test('mudança de fase: novo teste encerra a rodada e troca o lado', async () => {
  mesa([actor('ana', 'character', 0), actor('orc', 'npc', 9)], { started: true });
  combat.isTurnStarted = true;
  await beginInitiative(combat);
  assert.equal(state(), null);
  combat.isTurnStarted = false;
  combat.currentRoundTurnsTaken = ['cana'];
  await beginInitiative(combat);
  assert.deepEqual(settings.staging, {}, 'não volta ao preparo');
  await initiativeClick('hostile');
  assert.deepEqual([combat.system.firstTurn, combat.rounds, state()], ['hostile', 1, null]);
});

test('Laço: nome completo vale, nome parecido não', () => {
  const a = actor('ana', 'character', 0, [{ name: 'Cain', strength: 2 }, { name: 'Cainã', strength: 3 }]);
  assert.equal(bondWith(a, { name: 'Cain de Albris' }), 2);
  assert.equal(bondWith(a, { name: 'Luna' }), 0);
});

test('Câmera Lenta soma Esquiva e Tempo Roubado, uma vez só', () => {
  const skill = (fuid, nl) => ({ type: 'skill', name: fuid, system: { fuid, level: { value: nl } } });
  const items = [{ type: 'heroic', name: 'Bullet Time', system: { fuid: 'bullet-time' } }, skill('dodge', 2), skill('stolen-time', 3)];
  const who = (init, list) => ({ items: list, system: { derived: { init } } });
  const computed = () => Object.defineProperty({}, 'value', { get: () => -2, configurable: true });
  assert.equal(initOf(who(computed(), items)), 3);
  assert.equal(initOf(who(computed(), items.slice(1))), -2);
  assert.equal(initOf(who({ value: 3 }, items)), 3, 'se o sistema já somou, não soma de novo');
});

test('tecnosfera Rápida: +2 no que está equipado, sem somar duas vezes', () => {
  const sphere = { system: { fuid: 'quick-hoplosphere' } };
  const who = (worn, bonus) => ({ system: { equipped: { armor: worn }, derived: { init: { value: 1 + bonus, bonus } } }, _source: { system: { derived: { init: { bonus: 0 } } } }, items: [{ id: 'armadura', items: [sphere] }] });
  assert.equal(initOf(who('armadura', 0)), 3);
  assert.equal(initOf(who('armadura', 2)), 3);
  assert.equal(initOf(who(null, 0)), 1);
});
