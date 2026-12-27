import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULE_ID as ID } from '../scripts/util.mjs';
import { answers, askSpend, chance, fields, initOpportunity, ready } from '../scripts/features/combat/opportunity.mjs';

const hooks = {};
const sent = [];
const receive = {};
const relogios = [{ name: 'Alerta', size: 4, filled: 1 }];
let ligado = false;

function mesa() {
  const messages = [];
  messages.get = (id) => messages.find((m) => m.id === id);
  const avisos = [];
  const chat = [];
  const actor = (id, type, extra = {}) => {
    const a = {
      id, uuid: 'Actor.' + id, name: id, type, hasPlayerOwner: type === 'character', statuses: new Set(), effects: [], flags: {},
      system: { bonds: [], affinities: {}, immunities: {}, traits: { value: '' }, resources: { hp: { value: 30, max: 60 } }, ...extra },
      testUserPermission: (u) => u.isGM || u.id === id,
      async toggleStatusEffect(k) { a.statuses.add(k); },
      async setFlag(_, k, v) { (a.flags[ID] ??= {})[k] = v; },
      async update(c) { if (c['system.bonds']) a.system.bonds = c['system.bonds']; },
      async createEmbeddedDocuments(_, list) { for (const e of list) a.effects.push({ ...e, delete: async () => { a.effects = a.effects.filter((x) => x.name !== e.name); } }); },
    };
    return a;
  };
  const ana = actor('ana', 'character', { bonds: [{ name: 'Bruno', admInf: 'admiration', loyMis: '', affHat: '' }] });
  const bruno = actor('bruno', 'character');
  const orc = actor('orc', 'npc', { affinities: { fire: { current: -1 } }, traits: { value: 'cruel, medroso' }, immunities: { slow: { base: true } } });
  const oculto = actor('oculto', 'npc');
  const all = [ana, bruno, orc, oculto];
  const gm = { id: 'gm', isGM: true };
  const users = [gm, { id: 'ana', character: ana }, { id: 'bruno', character: bruno }];
  users.get = (id) => users.find((u) => u.id === id);
  users.activeGM = gm;
  globalThis.fromUuidSync = (u) => all.find((a) => a.uuid === u) ?? (u === 'raio' ? { system: { opportunity: '<p>Alvos ficam atordoados.</p>' } } : null);
  globalThis.ui = { notifications: { warn: (t) => avisos.push(t), info() {}, error() {} } };
  globalThis.ChatMessage = { create: async (m) => chat.push(m), getSpeaker: () => ({}) };
  globalThis.game = {
    user: gm, users, messages, actors: all, settings: { get: () => true }, socket: { on: (_, f) => { receive.fn = f; }, emit: (_, m) => sent.push(m) },
    combat: { started: true, combatants: all.map((a) => ({ id: a.id, actor: a, faction: a.type === 'character' ? 'friendly' : 'hostile', hidden: a === oculto })) },
  };
  let n = 0;
  const teste = (who, extra) => {
    const m = { id: 'm' + ++n, flags: { projectfu: { Check: { type: 'accuracy', actorUuid: who.uuid, primary: { result: 8 }, secondary: { result: 8 }, critical: false, fumble: false, generateOpportunity: true, ...extra } } } };
    m.update = async (c) => { m.flags[ID] = { ...m.flags[ID], ...c.flags[ID] }; };
    messages.push(m);
    return m;
  };
  return { ana, bruno, orc, users, avisos, chat, teste };
}
function liga() {
  if (ligado) return;
  ligado = true;
  globalThis.Hooks = { on: (k, f) => (hooks[k] = f) };
  initOpportunity({ list: () => relogios, add: async (i, k) => { relogios[i].filled += k; } }, { open() {}, refused() {} });
}
const espera = () => new Promise((r) => setTimeout(r, 5));

test('Oportunidade · no crítico escolhe quem rolou; na falha crítica, o outro lado', () => {
  const { ana, orc, users, teste } = mesa();
  const [gm, uAna, uBruno] = users;
  const quem = (m) => [gm, uAna, uBruno].map((u) => !!chance(m, u));
  assert.deepEqual(quem(teste(ana, { critical: true })), [true, true, false]);
  assert.deepEqual(quem(teste(ana, { fumble: true, type: 'open' })), [true, false, false], 'falha do herói é do mestre');
  assert.deepEqual(quem(teste(orc, { fumble: true })), [true, true, true], 'falha da criatura é do grupo');
  assert.deepEqual(quem(teste(orc, { critical: true, type: 'magic' })), [true, false, false]);
  assert.deepEqual(quem(teste(ana, {})), [false, false, false]);
  assert.deepEqual(quem(teste(ana, { critical: true, generateOpportunity: false })), [false, false, false], 'apoio em teste em grupo não gera');
});

test('Oportunidade · invocar um Laço refaz a mensagem e não dá uma segunda', () => {
  const { ana, teste } = mesa();
  const a = teste(ana, { critical: true });
  const b = teste(ana, { critical: true });
  assert.equal(chance(a), null);
  assert.ok(chance(b));
});

test('Aflição · entra uma vez só, e a imunidade devolve a escolha', async () => {
  liga();
  const { ana, orc, avisos, chat, teste } = mesa();
  const m = teste(ana, { critical: true });
  const quem = fields(chance(m), 'aflicao')[0].choices.map((c) => c.label);
  assert.deepEqual(quem, ['orc', 'ana', 'bruno'], 'inimigos primeiro, escondidos fora');
  askSpend(m.id, 'aflicao', { quem: orc.uuid, condicao: 'slow' });
  await espera();
  assert.match(avisos[0], /imune/);
  assert.ok(chance(m), 'continua valendo');
  askSpend(m.id, 'aflicao', { quem: orc.uuid, condicao: 'weak' });
  askSpend(m.id, 'aflicao', { quem: orc.uuid, condicao: 'dazed' });
  await espera();
  assert.deepEqual([...orc.statuses], ['weak']);
  assert.equal(chat.length, 1);
  assert.equal(chance(m), null);
});

test('Avaliar · revela o que ainda não se sabia', async () => {
  liga();
  const { ana, orc, avisos, chat, teste } = mesa();
  const m = teste(ana, { critical: true });
  askSpend(m.id, 'avaliar', { quem: orc.uuid, que: 'vul' });
  await espera();
  assert.match(chat[0].content, /vulnerável a fogo/);
  const n = teste(ana, { critical: true, type: 'open' });
  askSpend(n.id, 'avaliar', { quem: orc.uuid, que: 'vul' });
  await espera();
  assert.match(avisos[0], /já descobriu/);
});

test('Conexão · uma emoção de cada par, e Laço novo pede nome', async () => {
  liga();
  const { ana, users, teste } = mesa();
  const ctx = chance(teste(ana, { critical: true }), users[1]);
  assert.deepEqual(fields(ctx, 'conexao', { laco: '0' }).at(-1).choices.map((c) => c.v), ['loyalty', 'mistrust', 'affection', 'hatred']);
  assert.equal(ready(ctx, 'conexao', answers(ctx, 'conexao', { laco: 'novo', emocao: 'hatred' })), false);
  askSpend(ctx.msgId, 'conexao', { laco: 'novo', nome: 'Orc', emocao: 'hatred' });
  await espera();
  assert.deepEqual(ana.system.bonds.map((b) => [b.name, b.admInf, b.affHat]), [['Bruno', 'admiration', ''], ['Orc', '', 'hatred']]);
});

test('Vantagem · +4 no próximo teste rolado e some', async () => {
  liga();
  const { ana, bruno, teste } = mesa();
  askSpend(teste(ana, { critical: true }).id, 'vantagem', { quem: bruno.uuid });
  await espera();
  const check = { type: 'attribute', modifiers: [] };
  hooks['projectfu.prepareCheck'](check, bruno);
  assert.equal(check.modifiers[0].value, 4);
  assert.equal(bruno.effects.length, 1, 'preparar não gasta');
  hooks['projectfu.processCheck'](check, bruno);
  await espera();
  assert.equal(bruno.effects.length, 0);
  hooks['projectfu.processCheck']({ type: 'display', modifiers: null }, bruno);
});

test('Progresso · mexe no relógio, e o pedido do jogador passa pelo mestre', async () => {
  liga();
  const { ana, orc, users, teste } = mesa();
  const m = teste(orc, { fumble: true });
  game.user = users[1];
  askSpend(m.id, 'progresso', { relogio: '0', secoes: '2' });
  assert.deepEqual([sent.at(-1).t, sent.at(-1).user, relogios[0].filled], ['opp', ana.id, 1]);
  game.user = users[0];
  receive.fn(sent.at(-1));
  await espera();
  assert.equal(relogios[0].filled, 3);
});
