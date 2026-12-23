import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceRound, finishIfOnlyDefeated, endTurn, turnInfo, roundState } from '../scripts/fu.mjs';

function encounter() {
  globalThis.game = { user: { isGM: true } };
  const unit = (id, faction, value) => ({ id, faction, actor: { system: { resources: { hp: { value, max: 60 } } } } });
  const hero = unit('a', 'friendly', 36);
  const boss = unit('b', 'hostile', 15);
  const harpy = unit('c', 'hostile', 0);
  const left = { a: 0, b: 1, c: 1 };
  const combat = {
    started: true, round: 2, combatants: [hero, boss, harpy], currentRoundTurnsTaken: ['a'],
    getCurrentTurn: () => 'hostile', countTurnsLeft: () => left,
    get currentRoundTurnsLeft() { return this.combatants.filter(c => left[c.id] > 0); },
    async endTurn(c) { this.isTurnStarted = false; left[c.id]--; },
    async nextRound() { await Promise.resolve(); this.round++; },
  };
  return { combat, hero, boss, harpy, left };
}

test('ignora harpia com zero PV e preserva ações do chefe e do herói', async () => {
  const { combat, hero, boss, harpy, left } = encounter();
  assert.equal(turnInfo(combat, harpy).canStart, false);
  assert.equal(turnInfo(combat, boss).canStart, true);
  left.b = 0;
  left.a = 1;
  assert.equal(turnInfo(combat, hero).canStart, true);
  await advanceRound(combat, 2);
  assert.equal(combat.round, 2);
});

test('último turno do chefe avança só quando restam derrotados', async () => {
  const { combat, boss, left } = encounter();
  left.b = boss.totalTurns = 2;
  combat.combatant = boss;
  for (const round of [2, 3]) {
    combat.isTurnStarted = true;
    await endTurn(combat, boss);
    assert.equal(combat.round, round);
  }
});

test('recuperação da rodada exige mestre e protege contra clique duplo e evento atrasado', async () => {
  const { combat, left } = encounter();
  left.b = 0;
  assert.equal(roundState(combat).complete, true);
  game.user.isGM = false;
  await advanceRound(combat, 2);
  assert.equal(combat.round, 2);
  game.user.isGM = true;
  await Promise.all([advanceRound(combat, 2), finishIfOnlyDefeated(combat, 2)]);
  await advanceRound(combat, 2);
  assert.equal(combat.round, 3);
});

test('lista vazia avança uma rodada, mas uma derrota encerra a sequência', async () => {
  const {combat,hero,left} = encounter();
  left.b = left.c = 0;
  await finishIfOnlyDefeated(combat,2);
  assert.equal(combat.round,3);
  hero.actor.system.resources.hp.value = 0;
  left.a = 1;
  assert.equal(turnInfo(combat,hero).canStart,false);
  await finishIfOnlyDefeated(combat,3);
  assert.equal(combat.round,3);
});
