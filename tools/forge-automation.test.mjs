import test from 'node:test';
import assert from 'node:assert/strict';
import { initial } from '../scripts/features/forge/ui.mjs';
import { interpret } from '../scripts/features/forge/oracle.mjs';
import { actorData } from '../scripts/features/forge/actor.mjs';
import { forge } from '../scripts/features/forge/rules.mjs';
import { forgeDamage, syncAmbush, react } from '../scripts/features/forge/automation.mjs';
const seed = initial({ group: 10 });
const parse = (s, prev = seed) => interpret(s, prev, initial()).draft;
const alchemy =
  'Alquimista enlouquecido, sacrificou a vila para conseguir a pedra filosofal, vilão menor, usa de poções e formulas alquimicas para atacar';
function actor(s) {
  const a = actorData(parse(s));
  a.uuid = s;
  a.effects = [];
  a.system.resources = { hp: { max: 70, value: 70 } };
  a.items.forEach((item, i) => Object.assign(item, { actor: a, id: String(i), uuid: s + i }));
  a.createEmbeddedDocuments = (_, rows) => a.effects.push(...rows.map((e, i) => ({ ...e, id: 'fx' + i })));
  a.deleteEmbeddedDocuments = (_, ids) => {
    a.effects = a.effects.filter((e) => !ids.includes(e.id));
  };
  return a;
}
test('Capturas · contexto, profissão, danos distintos e variação', () => {
  const d = parse(alchemy);
  assert.deepEqual([d.species, d.role, d.villain, d.ranged], ['humanoid', 'saboteur', 'minor', true]);
  assert.deepEqual(
    forge(d).attacks.map((a) => a.range),
    ['ranged', 'ranged'],
  );
  assert.notEqual(d.damage, 'earth');
  assert.equal(d.onHit, 'poisoned');
  const weaknesses = (d) => Object.values(forge(d).aff).filter((v) => v === -1).length;
  assert.equal(weaknesses(d), weaknesses({ ...d, onHit: 'slow' }) + 1);
  const knight = parse(
    'Cavaleiro morto vivo com sede de vingança, ataca quem entra no seu cemitério, vê todos como seu carrasco, magia de sombra e de veneno, campeão',
  );
  assert.deepEqual(
    forge(knight).attacks.map((a) => a.type),
    ['dark', 'poison'],
  );
  const robot = parse('robô'),
    other = parse('robô', robot);
  for (const k of ['name', 'attack', 'strong']) assert.notEqual(robot[k], other[k]);
  assert.equal(forge({ ...robot, temper: false }).maxHP - forge(robot).maxHP, 10);
  assert.equal(forge(parse('lobo alfa')).attacks.length, 2);
  const fixed = interpret('lobo alfa', { ...seed, role: 'hunter' }, initial(), {}, new Set(['role'])).draft;
  assert.equal(fixed.rank, 'elite');
  assert.equal(forge(fixed).attacks.length, 2);
});
test('Emboscada é única e a remoção preserva outros efeitos', async () => {
  const a = actor('lobo');
  a.effects.push({ id: 'outro' });
  await syncAmbush(a, true);
  await syncAmbush(a, true);
  assert.equal(a.effects.length, 2);
  assert.equal(a.effects[1].system.changes[0].value, 'upgrade');
  await syncAmbush(a, false);
  assert.deepEqual(a.effects, [{ id: 'outro' }]);
});
test('Crise por alvo antes da afinidade, sem duplicar nem aumentar o ataque forte', () => {
  const a = actor('lobo caçador alfa'),
    t = actor('robô');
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
  const a = actor(alchemy),
    t = actor('lobo'),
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
  const a = actor('robô'),
    b = actor('lobo'),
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
