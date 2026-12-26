import test from 'node:test';
import assert from 'node:assert/strict';
import { ler } from '../scripts/features/forge/leitura.mjs';
import { montar } from '../scripts/features/forge/montagem.mjs';
import { actorData } from '../scripts/features/forge/ficha.mjs';
import { forgeDamage, syncAmbush, react } from '../scripts/features/forge/automation.mjs';

const pedido = (extra) => montar({ ...ler('criatura'), ent: null, ideia: [], conds: [], fixas: [], sozinha: true, nivel: 10, villain: '', ...extra });
const LOBO = { funcao: 'hunter', especie: 'beast', patente: 'elite', fixas: ['emboscada', 'forteCacador'], ideia: ['mira'] };
const ISCA = { funcao: 'hunter', especie: 'beast', patente: 'soldier', fixas: ['isca'] };
const ROBO = { funcao: 'brute', especie: 'construct', patente: 'soldier' };
const ALQUIMISTA = { funcao: 'saboteur', especie: 'humanoid', patente: 'elite', ideia: ['veneno', 'impedirCura'], conds: ['poisoned'], fixas: ['forteSabota'] };
let serie = 0;
function actor(extra) {
  const g = pedido(extra);
  for (const id of extra.fixas ?? []) assert.ok(g.pecas.includes(id), id);
  const a = actorData(g);
  a.uuid = 'a' + ++serie;
  a.effects = [];
  a.system.resources = { hp: { max: 70, value: 70 }, mp: { max: 50, value: 20 }, ip: { value: 3 } };
  a.items.forEach((item, i) => Object.assign(item, { actor: a, id: String(i), uuid: a.uuid + '.' + i }));
  a.createEmbeddedDocuments = (_, rows) => a.effects.push(...rows.map((e, i) => ({ ...e, id: 'fx' + i })));
  a.deleteEmbeddedDocuments = (_, ids) => {
    a.effects = a.effects.filter((e) => !ids.includes(e.id));
  };
  a.update = async (mudou) => {
    for (const [k, v] of Object.entries(mudou)) k.split('.').reduce((o, p, i, l) => (i === l.length - 1 ? (o[p] = v) : o[p]), a);
  };
  return a;
}
const dano = (alvo, fonte, item, extra = {}) => {
  const bonus = new Map();
  const ctx = { actor: alvo, sourceActor: fonte, item, bonuses: bonus, modifiers: new Map([['affinity', 0]]), addBonus: (k, v) => bonus.set(k, v), ...extra };
  forgeDamage(ctx);
  return ctx;
};
test('Emboscada é única e a remoção preserva outros efeitos', async () => {
  const a = actor(LOBO);
  a.effects.push({ id: 'outro' });
  await syncAmbush(a, true);
  await syncAmbush(a, true);
  assert.equal(a.effects.length, 2);
  assert.equal(a.effects[1].system.changes[0].value, 'upgrade');
  await syncAmbush(a, false);
  assert.deepEqual(a.effects, [{ id: 'outro' }]);
});
test('Crise por alvo antes da afinidade, sem duplicar nem aumentar o ataque forte', () => {
  const a = actor(LOBO),
    t = actor(ROBO);
  const ctx = {
    actor: t,
    sourceActor: a,
    item: a.items[0],
    bonuses: new Map(),
    addBonus(k, v) {
      this.bonuses.set(k, v);
    },
  };
  forgeDamage(ctx);
  assert.equal(ctx.bonuses.size, 0);
  t.system.resources.hp.value = 35;
  forgeDamage(ctx);
  forgeDamage(ctx);
  assert.deepEqual([...ctx.bonuses.values()], [5]);
  ctx.bonuses.clear();
  ctx.item = a.items[1];
  forgeDamage(ctx);
  assert.equal(ctx.bonuses.size, 0);
  ctx.item = a.items[0];
  ctx.affinity = 2;
  ctx.modifiers = new Map([['affinity', 0]]);
  forgeDamage(ctx);
  assert.equal(ctx.modifiers.get('affinity'), 0);
});
test('Sabotador aplica Envenenado no acerto e bloqueia cura com ataque forte', async () => {
  const a = actor(ALQUIMISTA),
    t = actor(LOBO),
    c = { started: true, combatants: [{ actor: a }, { actor: t }] };
  let slow = 0;
  t.toggleStatusEffect = (id) => {
    assert.equal(id, 'poisoned');
    slow++;
  };
  const check = {
    type: 'accuracy',
    actorUuid: a.uuid,
    result: 11,
    itemUuid: a.items[0].uuid,
    additionalData: { targets: [{ uuid: t.uuid, result: 'miss' }] },
  };
  const run = () =>
    react({ flags: { projectfu: { Check: check } }, author: { isGM: true } }, c, (id) => a.items.find((i) => i.uuid === id));
  await run();
  assert.equal(slow, 0);
  check.additionalData.targets[0].result = 'hit';
  await run();
  assert.equal(slow, 1);
  check.itemUuid = a.items[1].uuid;
  await run();
  assert.equal(t.effects[0].system.duration.event, 'endOfTurn');
  assert.equal(t.effects[0].system.changes[0].value, '0');
});
test('Isca · erro par reage imediatamente, acerto espera o dano, RA zero e alvo original', async (t) => {
  const a = actor(ROBO),
    b = actor(ISCA),
    combat = { started: true, id: 'test', round: 1, combatants: [{ actor: a }, { actor: b }] };
  const old = globalThis.game;
  t.after(() => {
    globalThis.game = old;
  });
  const rolls = [];
  globalThis.game = {
    projectfu: {
      Checks: {
        accuracyCheck: (source, item, cb) => {
          const r = { additionalData: {} };
          cb(r);
          rolls.push(r);
        },
      },
      CheckConfiguration: { configure: (r) => ({ setHrZero: (v) => (r.zero = v), setTargets: (v) => (r.targets = v) }) },
    },
  };
  const check = {
    type: 'accuracy',
    actorUuid: a.uuid,
    itemUuid: a.items[0].uuid,
    result: 10,
    additionalData: { targets: [{ uuid: b.uuid, result: 'miss' }] },
  };
  const run = (f) =>
    react({ flags: { projectfu: f }, author: { isGM: true }, speaker: { actor: 'wolf' } }, combat, () => a.items[0]);
  b.id = 'wolf';
  await run({ Check: check });
  assert.equal(rolls[0].zero, true);
  assert.equal(rolls[0].targets[0].uuid, a.uuid);
  check.additionalData.targets[0].result = 'hit';
  await run({ Check: check });
  assert.equal(rolls.length, 1);
  const damage = { Damage: 5, Source: { actorUuid: a.uuid, itemUuid: check.itemUuid } };
  await run(damage);
  await run(damage);
  assert.equal(rolls.length, 2);
});
test('Caçador · o bônus segue o que a ficha promete: Crise, condição ou quem já agiu', () => {
  const alvo = actor(ROBO);
  alvo.statuses = new Set(['slow']);
  const porCondicao = actor({ ...LOBO, ideia: [], conds: ['slow'] });
  assert.equal(dano(alvo, porCondicao, porCondicao.items[0]).bonuses.size, 1);
  alvo.statuses.clear();
  assert.equal(dano(alvo, porCondicao, porCondicao.items[0]).bonuses.size, 0);
  const deTocaia = actor({ ...LOBO, ideia: ['emboscada'] });
  const antes = globalThis.game;
  globalThis.game = { combat: { round: 2, combatants: [{ id: 'alvo', actor: alvo }], system: { rounds: { 2: [] } }, getFlag: () => null }, settings: { get: () => undefined } };
  assert.equal(dano(alvo, deTocaia, deTocaia.items[0]).bonuses.size, 0);
  game.combat.system.rounds[2].push('alvo');
  assert.equal(dano(alvo, deTocaia, deTocaia.items[0]).bonuses.size, 1);
  globalThis.game = antes;
});
test('Armadura especial reduz ataques fora de Crise, e ladrão tira PI no acerto', async () => {
  const blindado = actor({ ...ROBO, fixas: ['armadura'] });
  const lobo = actor(LOBO);
  assert.deepEqual([...dano(blindado, lobo, lobo.items[0]).bonuses], [['Armadura especial', -5]]);
  blindado.system.resources.hp.value = 20;
  assert.ok(!dano(blindado, lobo, lobo.items[0]).bonuses.has('Armadura especial'));
  const ladrao = actor({ ...ALQUIMISTA, ideia: ['roubar'], conds: [], fixas: [] });
  const check = { type: 'accuracy', actorUuid: ladrao.uuid, result: 11, itemUuid: ladrao.items[0].uuid, additionalData: { targets: [{ uuid: lobo.uuid, result: 'hit' }] } };
  await react({ flags: { projectfu: { Check: check } }, author: { isGM: true } }, { started: true, combatants: [{ actor: ladrao }, { actor: lobo }] }, () => ladrao.items[0]);
  assert.equal(lobo.system.resources.ip.value, 2);
});
