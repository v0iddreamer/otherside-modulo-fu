import test from 'node:test';
import assert from 'node:assert/strict';
import { forge, roles, ranks, species, levels, bosses } from '../scripts/features/forge/rules.mjs';
import { initial, preview } from '../scripts/features/forge/ui.mjs';
import { actorData, adapt } from '../scripts/features/forge/actor.mjs';
import { Encounters } from '../scripts/features/encounters/encounter.mjs';
import { targetRule } from '../scripts/fu.mjs';
const draft = (changes) => ({ ...initial(), name: 'Teste', ...changes });
const make = (x) => forge(draft(x));
test('Bestiário I p. 28 · Juggernaut conta a personalização antes de dobrar', () => {
  const d = draft({
    level: 30,
    role: 'brute',
    rank: 'elite',
    priority: ['bolt', 'ice', 'dark', 'physical', 'air'],
    skills: ['guard', 'recover'],
    damage: 'fire',
    ranged: true,
  });
  const m = forge(d);
  assert.deepEqual(m.errors, []);
  assert.deepEqual([m.maxHP, m.maxMP, m.init, m.acc, m.damage, m.count], [260, 70, 10, 3, 5, 2]);
  assert.deepEqual(m.aff, { earth: 1, poison: 2, bolt: -1, ice: -1, dark: 1, physical: 1, air: 2 });
  const a = actorData(d);
  assert.equal(a.system.resources.hp.bonus, 20);
  assert.equal(a.system.derived.init.bonus, 0);
  assert.equal(a.items[0].system.damage.value, 5);
  assert.equal(targetRule(a.items[0]).max, 2);
});
test('Tabelas pp. 32–53 · seis funções, sete níveis, oito espécies, três patentes', () => {
  // PV e PM antes das personalizações, feitiços, espécies e patentes.
  const tables = {
    brute: [
      [70, 80, 100, 120, 150, 180, 200],
      [45, 50, 60, 70, 80, 90, 110],
    ],
    hunter: [
      [50, 60, 80, 100, 120, 140, 160],
      [35, 40, 60, 70, 80, 90, 100],
    ],
    mage: [
      [40, 50, 70, 90, 110, 130, 160],
      [55, 60, 70, 80, 100, 110, 120],
    ],
    saboteur: [
      [50, 60, 80, 100, 120, 140, 160],
      [45, 50, 70, 80, 90, 100, 110],
    ],
    sentinel: [
      [50, 60, 90, 110, 130, 150, 170],
      [45, 50, 60, 70, 90, 100, 110],
    ],
    support: [
      [50, 60, 80, 100, 130, 150, 170],
      [55, 60, 70, 80, 90, 100, 110],
    ],
  };
  for (const role in roles)
    for (const [i, level] of levels.entries())
      for (const s in species)
        for (const rank in ranks) {
          const m = make({ level, role, rank, species: s, spell: role === 'support' ? 'Curar' : 'Glacies' });
          assert.deepEqual(m.errors, []);
          const factors = { soldier: 1, elite: 2, champion: 3 };
          assert.equal(
            m.maxHP,
            (tables[role][0][i] +
              (role === 'brute' && rank !== 'champion' ? 10 : 0) +
              (['plant', 'monster', 'beast'].includes(s) ? 10 : 0)) *
              factors[rank],
          );
          assert.equal(
            m.maxMP,
            (tables[role][1][i] + (['mage', 'support'].includes(role) ? 10 : 0)) * (rank === 'champion' ? 2 : 1),
          );
          assert.ok(Object.values(m.aff).includes(-1));
        }
});
test('Básico pp. 302–305 · limites, vulnerabilidade física e espécie', () => {
  const method = 'base';
  assert.equal(make({ method, level: 12, vulnerable: ['physical'] }).count, 5);
  assert.equal(make({ method, species: 'humanoid', level: 20 }).count, 5);
  assert.equal(make({ method, species: 'undead' }).count, 3);
  assert.ok(make({ method, species: 'beast', skills: ['equipment'] }).errors.length);
  assert.ok(make({ method, level: 20, dice: [12, 8, 6, 6], steps: ['dex'] }).errors.length);
  assert.ok(make({ level: 12 }).errors.length);
  assert.ok(make({ skills: ['multi'] }).errors.length);
  assert.deepEqual(make({ rank: 'elite', skills: ['multi'] }).errors, []);
  const p = { skills: ['bypass', 'resist'] };
  assert.ok(make(p).errors.length);
  assert.deepEqual(make({ ...p, negative: true }).errors, []);
});
test('Chefes, PU e efeitos manuais', () => {
  for (const boss in bosses) assert.deepEqual(make({ rank: 'champion', villain: 'minor', boss }).errors, []);
  assert.ok(make({ rank: 'champion', boss: 'summon' }).errors.length);
  assert.ok(!preview(draft({ name: '<img>' })).includes('<img>'));
});
test('Adaptação pp. 80–81 · preserva original', () => {
  const orig = actorData(draft({ level: 10, rank: 'elite' }));
  const src = { system: { resources: { hp: { max: 120 }, mp: { max: 50 } } }, toObject: () => structuredClone(orig) };
  const copy = adapt(src, 20, 'Teste');
  assert.deepEqual([copy.hp, copy.mp, copy.checks, copy.damage], [160, 60, 1, 5]);
  assert.equal(orig.system.level.value, 10);
});
test('Básico pp. 293–294 · ameaça e aliados com turno', async () => {
  const gen = Object.assign(Object.create(Encounters), {
    azurePack: () => null,
    candidates: async () => [5, 10, 16, 17].map((level) => ({ uuid: String(level), prof: { level, soldiers: 1 } })),
  });
  for (const [threat, n] of Object.entries({ weak: 5, normal: 10, high: 16, extreme: 17 })) {
    const enc = await gen.build({ heroes: [{ system: { level: { value: 6 } } }], diff: 'normal', threat, allies: 1 });
    assert.equal(enc.turns, 2);
    assert.equal(enc.entries[0].to, n);
  }
});
test('Rotina só oferece ações presentes e Colapso exige elite ou campeão', () => {
  assert.ok(make({ role: 'hunter', sequence: 'N F' }).errors.length);
  assert.ok(make({ role: 'mage', sequence: 'M G N' }).errors.length === 0);
  assert.ok(make({ role: 'brute', level: 20, skills: ['collapse'] }).errors.length);
  const a = actorData(draft({ role: 'brute', rank: 'elite', skills: ['collapse'] }));
  assert.equal(a.items.find((i) => i.name === 'Colapso').system.progress.max, 6);
});
test('Especializado e Mais Iniciativa entram uma vez na ficha', () => {
  const d = draft({ method: 'base', species: 'monster', skills: ['aim', 'fast', 'armor', 'ward'] });
  const s = actorData(d).system;
  assert.deepEqual(
    [s.derived.def.bonus, s.derived.mdef.bonus, s.derived.init.bonus, s.bonuses.accuracy.accuracyCheck],
    [3, 3, 4, 3],
  );
});
test('Salvar exige autoridade e bloqueia divergência antes de persistir', async (t) => {
  const { saveCreature } = await import('../scripts/features/forge/actor.mjs');
  const old = globalThis.game,
    config = globalThis.CONFIG;
  t.after(() => {
    globalThis.game = old;
    globalThis.CONFIG = config;
  });
  const foundryOld=globalThis.foundry;
  t.after(()=>{globalThis.foundry=foundryOld});
  globalThis.foundry={utils:{randomID:()=>crypto.randomUUID()}};
  globalThis.game = { user: { isGM: false } };
  await assert.rejects(saveCreature(draft()), /mestre/);
  game.user.isGM = true;
  globalThis.CONFIG = {
    Actor: {
      documentClass: class {
        constructor(data) {
          this.system = data.system;
        }
      },
    },
  };
  await assert.rejects(saveCreature(draft()), /divergiram/);
});
