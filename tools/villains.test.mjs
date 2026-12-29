// Vilões, quedas e Estudo: pontos por entrada, fuga, escalonamento, rendição e uma tentativa por ficha.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULE_ID } from '../scripts/util.mjs';
import { sceneCount, arrivals, escape, escalate, pendingFalls } from '../scripts/features/combat/villains.mjs';
import { mayStudy, rememberStudy, studied, forgetStudy } from '../scripts/features/combat/study.mjs';

test('um ponto por vilão, até três por cena, e nada na cena seguinte se ele continua', () => {
  let c = sceneCount({}, 'c:1');
  assert.deepEqual(arrivals(c, ['a', 'b', 'c', 'd']).map((x) => x.rende), [true, true, true, false]);
  c = { ...c, presentes: ['a'], dados: ['a'] };
  assert.deepEqual(arrivals(c, ['a']), []);
  assert.deepEqual(arrivals(c, ['a', 'b']), [{ id: 'b', rende: true }]);
  const next = sceneCount(c, 'c:2');
  assert.deepEqual([next.presentes, next.dados, next.antes], [[], [], ['a']]);
  assert.deepEqual(arrivals(next, ['a', 'b']), [{ id: 'a', rende: false }, { id: 'b', rende: true }]);
  const third = sceneCount({ ...next, presentes: ['b'] }, 'c:3');
  assert.equal(arrivals(third, ['a'])[0].rende, true, 'uma cena sem o vilão quebra a sequência');
});

function table() {
  const conf = { enabled: true, vilaoPontos: {} };
  const actor = (id, type, hp, fp, extra = {}) => ({
    id, uuid: `Actor.${id}`, name: id, type, flags: {}, log: [], system: { resources: { hp: { value: hp, max: 50 }, fp: { value: fp } }, ...extra },
    getFlag(_, k) { return this.flags[k]; }, async setFlag(_, k, v) { this.flags[k] = v; },
    async update(u, o) { this.log.push(o); for (const [p, v] of Object.entries(u)) { const ks = p.split('.'); const f = ks.pop(); ks.reduce((x, k) => x[k], this)[f] = v; } },
  });
  const heroes = [actor('Cain', 'character', 40, 1), actor('Luna', 'character', 0, 0)];
  const base = actor('barao', 'npc', 50, 5, { villain: { value: 'minor' } });
  const loose = { ...actor('barao', 'npc', 0, 5, { villain: { value: 'minor' } }), isToken: true, uuid: 'Scene.s.Token.t.Actor.barao' };
  const cb = (a) => ({ id: `c${a.id}`, name: a.name, actor: a, token: { hidden: false, async update(u) { Object.assign(this, u); } }, async update(u) { Object.assign(this, u); } });
  const combatants = [...heroes, loose].map(cb);
  const combat = { id: 'k', started: true, scene: null, combatants, flags: {}, getFlag(_, k) { return this.flags[k]; }, async setFlag(_, k, v) { this.flags[k] = v; } };
  const all = [...heroes, base];
  globalThis.game = { user: { id: 'gm', isGM: true }, users: { activeGM: { id: 'gm' } }, combat, combats: [combat], actors: Object.assign(all, { get: (id) => all.find((a) => a.id === id) }), settings: { get: (_, k) => conf[k], set: async (_, k, v) => { conf[k] = v; } } };
  globalThis.canvas = { scene: null };
  globalThis.ui = { notifications: { info() {} } };
  globalThis.ChatMessage = { create: async () => {} };
  return { conf, combat, heroes, base, loose, villain: combatants[2] };
}

test('fuga gasta 1 Ultima na arena e na ficha, e tira o vilão de cena', async () => {
  const t = table();
  assert.deepEqual(pendingFalls(t.combat).map((c) => c.name), ['Luna', 'barao']);
  await escape(t.combat, t.villain);
  assert.deepEqual([t.loose.system.resources.fp.value, t.base.system.resources.fp.value], [4, 4]);
  assert.equal(t.base.log[0].oscCopia, true, 'a cópia não conta como gasto');
  assert.ok(t.villain.defeated && t.villain.token.hidden);
  assert.deepEqual(pendingFalls(t.combat).map((c) => c.name), ['Luna']);
  t.loose.system.resources.fp.value = 0;
  await escape(t.combat, t.villain);
  assert.equal(t.loose.system.resources.fp.value, 0);
});

test('escalonar sobe um degrau, enche a Ultima e libera o Estudo', async () => {
  const t = table();
  rememberStudy(t.heroes[0], [t.loose], 11);
  await escalate(t.combat, t.villain);
  assert.deepEqual([t.loose.system.villain.value, t.loose.system.resources.fp.value, t.base.system.villain.value], ['major', 10, 'major']);
  assert.equal(studied(t.heroes[0], t.loose), null);
  t.loose.system.villain.value = 'supreme';
  await escalate(t.combat, t.villain);
  assert.equal(t.loose.system.resources.fp.value, 10);
});

test('Estudo: um teste por herói e por ficha, também nas cópias da criatura', async () => {
  const t = table();
  const [cain, luna] = t.heroes;
  let answer = 'back', opened = 0;
  globalThis.foundry = { applications: { api: { DialogV2: { wait: async () => (opened++, answer) } } } };
  assert.equal(await mayStudy(cain, [t.loose]), true);
  assert.equal(opened, 0);
  assert.deepEqual(rememberStudy(cain, [t.loose], 9), [t.loose]);
  assert.deepEqual(rememberStudy(cain, [t.base], 16), [], 'o segundo teste não abre a ficha');
  assert.equal(studied(cain, t.base), 9);
  assert.equal(studied(luna, t.base), null);
  assert.equal(await mayStudy(cain, [t.base]), false);
  answer = 'other';
  assert.equal(await mayStudy(cain, [t.base]), true);
  assert.equal(studied(cain, t.base), 9);
  answer = 'form';
  assert.equal(await mayStudy(cain, [t.base]), true);
  assert.equal(studied(cain, t.base), null);
  await forgetStudy(t.base, t.heroes);
});
