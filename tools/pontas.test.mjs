// Defeitos corrigidos na 0.26.0: quem paga a estalagem no Descanso e o primeiro ponto gasto por uma criatura nova.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupOf, Interlude } from '../scripts/features/interlude/interlude.mjs';
import { Settlements } from '../scripts/features/settlements/settlement.mjs';

const purse = (value) => ({ hp: { value: 10, max: 20 }, mp: { value: 5, max: 10 }, ip: { value: 1, max: 6 }, zenit: { value } });
const sheet = (id, type, value, extra = {}) => ({
  id, uuid: 'Actor.' + id, name: id, type, hasPlayerOwner: type === 'character', rests: 0, system: { resources: purse(value), ...extra },
  getFlag() {}, async rest() { this.rests++; },
  async update(changes) { for (const [path, v] of Object.entries(changes)) this.system.resources[path.split('.')[2]].value = v; },
});

function world() {
  const data = {};
  const heroes = [sheet('Luna', 'character', 3), sheet('Cain', 'character', 3)];
  const group = sheet('Grupo', 'party', 500, { characters: new Set(heroes.map((h) => h.uuid)) });
  const actors = [...heroes, group];
  globalThis.fromUuidSync = (u) => actors.find((a) => a.uuid === u) ?? null;
  globalThis.game = {
    user: { isGM: true, id: 'gm' }, users: Object.assign([], { activeGM: { id: 'gm' } }), actors,
    scenes: new Map([['mapa', { tokens: [{ actor: group }] }], ['vazia', { tokens: [] }]]),
    socket: { on() {}, emit() {} },
    settings: { get: (_, k) => data[k], set: async (_, k, v) => { data[k] = v; } },
  };
  globalThis.canvas = { scene: { id: 'camp', tokens: [] } };
  globalThis.ui = { notifications: { warn() {}, error(m) { throw Error(m); } } };
  globalThis.ChatMessage = { create: async () => {} };
  return { data, heroes, group, actors };
}

test('Descanso · a estalagem sai do dinheiro do Grupo, como na cidade do mapa', async () => {
  const { heroes, group } = world();
  assert.equal(groupOf(heroes, 'mapa'), group);
  await Settlements.action('set-inn', { level: 3, place: 'assentamento' }, groupOf(heroes, 'mapa'), heroes);
  assert.equal(group.system.resources.zenit.value, 480);
  assert.deepEqual(heroes.map((h) => [h.rests, h.system.resources.zenit.value]), [[1, 3], [1, 3]]);
});

test('Descanso · sem ficha no mapa vale o único Grupo do mundo; na dúvida, cada herói paga', () => {
  const { heroes, group, actors } = world();
  assert.equal(groupOf(heroes, 'vazia'), group);
  assert.equal(groupOf(heroes, null), group);
  actors.push(sheet('Reserva', 'party', 0, { characters: new Set([heroes[0].uuid]) }));
  assert.equal(groupOf(heroes, 'vazia'), null);
  actors.splice(2);
  assert.equal(groupOf(heroes, 'vazia'), null);
});

test('LB 226 · conta o primeiro Ultima de um vilão que entrou depois, uma vez só', async () => {
  const { data, actors } = world();
  const hooks = {};
  globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), callAll() {}, call() {} };
  const fire = (n, ...a) => hooks[n]?.forEach((f) => f(...a));
  const el = () => ({ addEventListener() {}, appendChild() {}, classList: { add() {} }, dataset: {}, style: {} });
  globalThis.document = { createElement: el, body: el(), activeElement: null };
  globalThis.window = { addEventListener() {} };
  const ctx = Object.assign(Object.create(Interlude), { _fp: new Map(), refresh() {} });
  ctx.init(el());
  const villain = { ...sheet('Vilão', 'npc', 0, { villain: { value: 'minor' } }), uuid: 'Scene.x.Token.y.Actor.z' };
  villain.system.resources.fp = { value: 5 };
  fire('createToken', { actor: villain });
  villain.system.resources.fp.value = 4;
  const change = { system: { resources: { fp: { value: 4 } } } };
  fire('updateActorDelta', { parent: { actor: villain } }, change);
  fire('updateActor', villain, change);
  await ctx.pointWrites;
  assert.deepEqual(data.sessionPoints, { fabula: 0, ultima: 1 });
  assert.equal(actors.length, 3);
});

test('LB 96 · na nova sessão, quem está sem Pontos de Fabula começa com 1, e só uma vez', async () => {
  const { data, heroes } = world();
  const { Janela } = await import('../scripts/features/leque/janela.mjs');
  const ask = Janela.confirm;
  Janela.confirm = async () => true;
  heroes[0].system.resources.fp = { value: 0 };
  heroes[1].system.resources.fp = { value: 2 };
  data.sessionPoints = { fabula: 1, ultima: 0, receipt: { each: 8, count: 2 } };
  try {
    const ctx = Object.assign(Object.create(Interlude), { pointWrites: null, awarding: false });
    await ctx.newSession();
    await ctx.newSession();
  } finally { Janela.confirm = ask; }
  assert.deepEqual(data.sessionPoints, { fabula: 1, ultima: 0 });
  assert.deepEqual(heroes.map((h) => h.system.resources.fp.value), [1, 2]);
});
