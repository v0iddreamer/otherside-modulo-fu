import test from 'node:test';
import assert from 'node:assert/strict';
import { expiring, removeAll, removeOwnedBy, fillSource, fixDuration, initDurations } from '../scripts/features/combat/durations.mjs';

function mesa({ systemRemoves = false } = {}) {
  const hooks = {};
  globalThis.Hooks = { on: (k, fn) => (hooks[k] ??= []).push(fn) };
  const user = { id: 'gm', isGM: true };
  const combat = { id: 'b', started: true, combatants: [] };
  globalThis.game = {
    user, users: { activeGM: user }, combat, combats: [combat],
    settings: { get: (scope) => (scope === 'projectfu' ? systemRemoves : undefined) },
  };
  const actor = (id) => {
    const a = { documentName: 'Actor', uuid: id, name: id, effects: new Map(), items: [], system: { resources: { hp: { value: 40, max: 40 } } } };
    Object.defineProperty(a, 'temporaryEffects', { get: () => [...a.effects.values(), ...a.items] });
    combat.combatants.push({ id: 'c' + id, actor: a, parent: combat });
    return a;
  };
  let n = 0;
  const effect = (a, status, duration, extra = {}) => {
    const id = 'e' + ++n;
    const e = {
      id, uuid: a.uuid + '.' + id, name: status, parent: a, statuses: new Set([status]), deleted: 0, flags: {},
      system: { duration: { tracking: 'self', interval: 1, remaining: 1, ...duration } }, ...extra,
      async delete() { e.deleted++; e.parent.effects.delete(id); },
    };
    if (e.parent === a) a.effects.set(id, e);
    else a.items.push(e);
    return e;
  };
  const event = (type, a = null) => ({ type: 'FU.' + type, actor: a, combatant: a && combat.combatants.find((c) => c.actor === a), actors: combat.combatants.map((c) => c.actor) });
  const fire = async (ev) => {
    const run = [];
    for (const fn of hooks['projectfu.events.combat'] ?? []) fn(ev, (cb) => run.push(cb));
    for (const cb of run) await cb(ev);
  };
  return { hooks, combat, actor, effect, event, fire };
}
const guard = { event: 'startOfTurn' };
const cover = (who) => [{ event: 'startOfTurn', tracking: 'source' }, { flags: { projectfu: { Source: { actorUuid: who.uuid } } } }];

test('Guarda atravessa a rodada e sai só no início do próximo turno de quem se guardou (LB 71)', async () => {
  const m = mesa();
  const [ana, bia] = [m.actor('ana'), m.actor('bia')];
  initDurations();
  const g = m.effect(ana, 'guard', guard);
  for (const ev of [m.event('EndOfTurn', ana), m.event('StartOfTurn', bia), m.event('EndOfTurn', bia), m.event('EndOfRound'), m.event('StartOfRound')]) await m.fire(ev);
  assert.equal(ana.effects.size, 1);
  await m.fire(m.event('StartOfTurn', ana));
  assert.equal(ana.effects.size, 0);
  assert.equal(g.deleted, 1);
});

test('cobertura segue o turno de quem protege, não o de quem está coberto', async () => {
  const m = mesa();
  const [ana, bia] = [m.actor('ana'), m.actor('bia')];
  initDurations();
  m.effect(bia, 'cover', ...cover(ana));
  await m.fire(m.event('StartOfTurn', bia));
  assert.equal(bia.effects.size, 1);
  await m.fire(m.event('StartOfTurn', ana));
  assert.equal(bia.effects.size, 0);
});

test('duração maior, efeito de cena, condição e modelo dentro de item ficam', async () => {
  const m = mesa();
  const ana = m.actor('ana');
  m.effect(ana, 'longo', { event: 'startOfTurn', remaining: 2 });
  m.effect(ana, 'barrier', { event: 'endOfScene' });
  m.effect(ana, 'slow', { event: 'rest' });
  m.effect(ana, 'stagger', { event: 'startOfTurn' });
  const item = { effects: new Map() };
  m.effect(ana, 'modelo', guard, { parent: item });
  const applied = m.effect(ana, 'arma', guard, { parent: item, flags: { projectfu: { Temporary: true } } });
  assert.deepEqual(expiring(m.event('StartOfTurn', ana)), [applied]);
});

test('quem cai perde a própria Guarda e a cobertura que dava; os outros ficam como estavam (LB 77)', async () => {
  const m = mesa();
  const [ana, bia] = [m.actor('ana'), m.actor('bia')];
  m.effect(ana, 'guard', guard);
  m.effect(bia, 'cover', ...cover(ana));
  m.effect(bia, 'guard', guard);
  await removeOwnedBy(m.combat, ana);
  assert.equal(ana.effects.size, 0);
  assert.deepEqual([...bia.effects.values()].map((e) => e.name), ['guard']);
});

test('dano que não derruba mantém a Guarda; a 0 PV ela sai', async () => {
  const m = mesa();
  const ana = m.actor('ana');
  initDurations();
  m.effect(ana, 'guard', guard);
  const change = { system: { resources: { hp: { value: 1 } } } };
  ana.system.resources.hp.value = 1;
  m.hooks.updateActor[0](ana, change);
  await Promise.resolve();
  assert.equal(ana.effects.size, 1);
  ana.system.resources.hp.value = 0;
  m.hooks.updateActor[0](ana, change);
  await Promise.resolve();
  assert.equal(ana.effects.size, 0);
});

test('fim do conflito limpa os efeitos por turno, menos de quem luta em outro combate', async () => {
  const m = mesa();
  const [ana, bia] = [m.actor('ana'), m.actor('bia')];
  m.effect(ana, 'guard', guard);
  m.effect(bia, 'guard', guard);
  game.combats.push({ id: 'x', started: true, combatants: [{ actor: bia }] });
  await removeAll(m.combat);
  assert.equal(ana.effects.size, 0);
  assert.equal(bia.effects.size, 1);
});

test('fim do conflito tira também os efeitos de cena; condição que dura até descansar e modelo de item ficam (LB 77)', async () => {
  const m = mesa();
  const ana = m.actor('ana');
  initDurations();
  m.effect(ana, 'barrier', { event: 'endOfScene' });
  m.effect(ana, 'slow', { event: 'rest' });
  const modelo = m.effect(ana, 'modelo', { event: 'endOfScene' }, { parent: { effects: new Map() } });
  m.hooks.deleteCombat[0](m.combat);
  await new Promise((r) => setTimeout(r));
  assert.deepEqual([...ana.effects.values()].map((e) => e.name), ['slow']);
  assert.equal(modelo.deleted, 0);
});

test('apagar um combate que não começou não mexe nos efeitos de cena', async () => {
  const m = mesa();
  const ana = m.actor('ana');
  m.combat.started = false;
  m.effect(ana, 'barrier', { event: 'endOfScene' });
  await removeAll(m.combat);
  assert.equal(ana.effects.size, 1);
});

test('cobertura sem origem ganha quem está no turno; a origem já escrita não muda', () => {
  const m = mesa();
  const [ana, bia] = [m.actor('ana'), m.actor('bia')];
  m.combat.combatant = m.combat.combatants[0];
  const make = (extra) => {
    const e = m.effect(bia, 'cover', { event: 'startOfTurn', tracking: 'source' }, extra);
    e.updateSource = (d) => { e.flags = d.flags; };
    fillSource(e);
    return e.flags.projectfu.Source.actorUuid;
  };
  assert.equal(make(), ana.uuid);
  assert.equal(make({ flags: { projectfu: { Source: { actorUuid: 'outro' } } } }), 'outro');
});

test('se a mesa ligou a remoção do ProjectFU, o módulo não apaga de novo', async () => {
  const m = mesa({ systemRemoves: true });
  const ana = m.actor('ana');
  initDurations();
  m.effect(ana, 'guard', guard);
  await m.fire(m.event('StartOfTurn', ana));
  assert.equal(ana.effects.size, 1);
});

test('durações do compêndio seguem o texto da habilidade: fim deste turno e próximo turno de quem canta', async () => {
  const m = mesa();
  const [ana, bia, orc] = [m.actor('ana'), m.actor('bia'), m.actor('orc')];
  initDurations();
  m.combat.combatant = m.combat.combatants[2];
  const cria = (a, nome, duration, extra) => {
    const e = m.effect(a, nome, duration, extra);
    e.updateSource = (u) => { Object.assign(e.system.duration, u.system?.duration); Object.assign(e.flags, u.flags); };
    fixDuration(e);
    return e;
  };
  cria(ana, 'Broken Wing Tactic (Resistance)', guard);
  cria(bia, 'Card Vanguard (Fire)', guard);
  await m.fire(m.event('EndOfTurn', ana));
  assert.deepEqual([ana.effects.size, bia.effects.size], [1, 1]);
  await m.fire(m.event('EndOfTurn', orc));
  assert.deepEqual([ana.effects.size, bia.effects.size], [0, 0]);
  cria(bia, 'Energetic Tone (WLP)', { event: 'endOfScene' }, { flags: { projectfu: { Source: { actorUuid: ana.uuid } } } });
  await m.fire(m.event('StartOfTurn', bia));
  assert.equal(bia.effects.size, 1);
  await m.fire(m.event('StartOfTurn', ana));
  assert.equal(bia.effects.size, 0);
});
