import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULE_ID as ID } from '../scripts/util.mjs';
import { landed, damageDone } from '../scripts/features/combat/hits.mjs';
import { protectable } from '../scripts/features/combat/protect.mjs';
import { guardChoices, useGuard } from '../scripts/features/combat/guard.mjs';
import { react, moveEffects } from '../scripts/features/forge/automation.mjs';

const skill = (fuid, level = 1, description = '') => ({ type: 'skill', name: fuid, system: { fuid, level: { value: level }, description } });
function mesa() {
  const messages = [];
  messages.get = (id) => messages.find((m) => m.id === id);
  const combat = { id: 'b', started: true, round: 1, isTurnStarted: true, combatants: [], system: { rounds: { 1: [] } } };
  combat.combatants.get = (id) => combat.combatants.find((c) => c.id === id);
  const gm = { id: 'gm', isGM: true };
  const entra = (id, faction, items = []) => {
    const a = {
      id, uuid: 'Actor.' + id, name: id, type: faction === 'friendly' ? 'character' : 'npc', items, effects: [], statuses: new Set(), dono: id,
      system: { bonds: [], immunities: {}, derived: { def: { value: 10 }, mdef: { value: 12 } }, attributes: {}, resources: { hp: { value: 30, max: 60 }, mp: { value: 10, max: 10 } } },
      testUserPermission: (u) => u.id === id, isOwner: true,
      async toggleStatusEffect(k) { a.statuses.add(k); a.effects.push({ id: k + id, statuses: new Set([k]), flags: { projectfu: { Source: { actorUuid: combat.combatant?.actor.uuid } } } }); },
      async deleteEmbeddedDocuments(_, ids) { a.effects = a.effects.filter((e) => !ids.includes(e.id)); a.statuses = new Set(a.effects.flatMap((e) => [...e.statuses])); },
      async update(change) { a.system.resources.hp.value = change['system.resources.hp.value'] ?? a.system.resources.hp.value; },
    };
    const c = { id: 'c' + id, actor: a, faction, parent: combat, flags: {} };
    combat.combatants.push(c);
    return c;
  };
  const all = () => combat.combatants.map((c) => c.actor);
  globalThis.fromUuidSync = (uuid) => all().find((a) => a.uuid === uuid) ?? all().flatMap((a) => a.items).find((i) => i.uuid === uuid) ?? null;
  globalThis.ui = { notifications: { warn() {}, info() {}, error() {} } };
  globalThis.game = {
    user: gm, users: { activeGM: gm }, combat, messages, actors: { get: (id) => all().find((a) => a.id === id) }, settings: { get: () => true },
    i18n: { format: (_, d) => `${d.actor} não recebeu dano algum de ${d.from}.`, localize: (k) => k },
  };
  const orc = entra('orc', 'hostile');
  const ana = entra('ana', 'friendly');
  const bruno = entra('bruno', 'friendly', [skill('protect')]);
  const garra = { type: 'basic', name: 'Garra', uuid: 'garra', actor: orc.actor, flags: { [ID]: { forja: true, feitico: 'ultra' } }, system: { type: { value: 'melee' }, effects: { entries: ['slow'] } } };
  orc.actor.items.push(garra);
  let n = 0;
  const golpe = (targets, extra = {}, damage = { total: 9 }) => {
    const m = {
      id: 'm' + ++n, author: gm,
      flags: { projectfu: { Source: { name: 'Garra' }, Check: { id: 'k' + n, type: 'accuracy', actorUuid: orc.actor.uuid, itemUuid: 'garra', result: 11, additionalData: { damage, targets: targets.map(([c, result]) => ({ uuid: c.actor.uuid, name: c.actor.name, result })) }, ...extra } } },
    };
    messages.push(m);
    return m;
  };
  const dano = (c, amount = 9) => {
    const m = amount
      ? { id: 'm' + ++n, author: gm, speaker: { actor: c.actor.id }, flags: { projectfu: { Damage: amount, Source: { actorUuid: orc.actor.uuid, itemUuid: 'garra' } } } }
      : { id: 'm' + ++n, author: gm, speaker: { actor: c.actor.id }, flags: {}, content: `${c.actor.name} não recebeu dano algum de Garra.` };
    messages.push(m);
    return m;
  };
  return { combat, orc, ana, bruno, garra, golpe, dano };
}

test('O dano é ligado ao golpe, mesmo zerado, e o que foi desfeito não conta', () => {
  const { ana, bruno, golpe, dano } = mesa();
  const m = golpe([[ana, 'hit']]);
  assert.equal(landed(m), null, 'o próprio ataque não é dano aplicado');
  assert.equal(landed(dano(ana)).msg.id, m.id);
  assert.equal(landed(dano(bruno, 0)).actor.id, 'bruno');
  const undone = dano(ana);
  undone.flags.projectfu.RevertedAction = ['x'];
  assert.deepEqual([...damageDone(m.id)], [['Actor.ana', 1], ['Actor.bruno', 1]]);
});

test('Proteger · só quem tem o poder, do mesmo lado, antes do dano e uma vez até o próximo turno', () => {
  const { orc, ana, bruno, golpe, dano } = mesa();
  const jogador = { id: 'bruno' };
  const m = golpe([[ana, 'hit'], [bruno, 'hit']]);
  assert.deepEqual(protectable(m, jogador).map((x) => [x.index, x.name, x.by[0].name]), [[0, 'ana', 'bruno']], 'não protege a si mesmo');
  assert.deepEqual(protectable(m, { id: 'ana' }), [], 'só o dono do Guardião e o mestre');
  assert.equal(protectable(m).length, 1);
  assert.deepEqual(protectable(golpe([[ana, 'miss']])), []);
  assert.deepEqual(protectable(golpe([[ana, 'miss']], { fumble: true })), []);
  assert.deepEqual(protectable(golpe([[orc, 'hit']], { actorUuid: ana.actor.uuid })), [], 'não protege o inimigo');
  m.flags[ID] = { protectedBy: [bruno.actor.uuid] };
  assert.deepEqual(protectable(m), [], 'uma criatura só por perigo');
  delete m.flags[ID];
  bruno.actor.effects = [{ flags: { [ID]: { protectUsed: true } } }];
  assert.deepEqual(protectable(m), []);
  bruno.actor.effects = [];
  bruno.actor.system.resources.hp.value = 0;
  assert.deepEqual(protectable(m), []);
  bruno.actor.system.resources.hp.value = 5;
  dano(ana);
  assert.deepEqual(protectable(m), [], 'o dano já entrou');
});

test('A condição do golpe entra depois do dano, em quem o recebeu, mesmo com dano zero', async () => {
  const { combat, ana, bruno, garra, golpe, dano } = mesa();
  const run = (m) => react(m, combat, () => garra);
  await run(golpe([[ana, 'hit']]));
  assert.equal(ana.actor.statuses.size, 0);
  await run(dano(bruno));
  assert.deepEqual([[...ana.actor.statuses], [...bruno.actor.statuses]], [[], ['slow']]);
  await run(dano(ana, 0));
  assert.ok(ana.actor.statuses.has('slow'));
});

test('Golpe sem dano: a condição entra na hora e passa para quem protege, sem tirar a que já existia', async () => {
  const { combat, ana, bruno, garra, golpe } = mesa();
  await ana.actor.toggleStatusEffect('weak');
  const m = golpe([[ana, 'hit']], {}, null);
  await react(m, combat, () => garra);
  assert.deepEqual([...ana.actor.statuses], ['weak', 'slow']);
  m.flags.projectfu.Check.additionalData.targets = [{ uuid: bruno.actor.uuid, result: 'hit' }];
  await moveEffects({ msg: m, from: ana.actor.uuid, to: bruno.actor.uuid }, combat, () => garra);
  assert.deepEqual([[...ana.actor.statuses], [...bruno.actor.statuses]], [['weak'], ['slow']]);
});

test('Guarda · pergunta quem cobrir; Resistir só vale sem cobertura e quem já cobre não é coberto', async () => {
  const { combat, ana, bruno } = mesa();
  assert.deepEqual(guardChoices(combat, bruno).map((x) => x.label), ['SÓ EU', 'COBRIR ana']);
  bruno.actor.items.push(skill('withstand', 2, '<p>【5 + (SL, multiplied by the highest strength among your Bonds】</p>'), skill('bodyguard', 0));
  bruno.actor.system.bonds = [{ strength: 1 }, { strength: 3 }];
  const [vigor, vontade, cobrir] = guardChoices(combat, bruno);
  assert.deepEqual([vigor.key, vigor.small, vontade.key, cobrir.key], ['mig', '+11 PV', 'wlp', 'cana']);
  assert.doesNotMatch(cobrir.text, /Guarda-costas/, 'NP 0 não conta');

  combat.combatant = bruno;
  game.projectfu = { ActionHandler: class { constructor(a) { this.a = a; } async handleAction(k) { this.a.statuses.add(k); } } };
  await useGuard(combat, bruno, 'cana');
  assert.ok(bruno.actor.statuses.has('guard') && ana.actor.statuses.has('cover'));
  assert.equal(bruno.actor.system.resources.hp.value, 30, 'com cobertura, não recupera PV');
  assert.deepEqual(guardChoices(combat, ana).map((x) => x.key), ['solo'], 'Bruno já dá cobertura');
});
