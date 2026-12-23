import { isActiveGM } from '../../core/bus.mjs';
import { activeCombatant, roundState, turnInfo, turnKey, outOfFight } from '../../state/combat.mjs';
import { warn } from '../../util.mjs';

const advancing = new WeakSet();
const changing = new WeakSet();
const owns = c => game.user.isGM || !!c?.actor?.isOwner;
const host = () => game.user.isGM && (game.users?.activeGM === undefined || isActiveGM());

export async function advanceRound(combat, expected) {
  if (!host() || !combat || combat.round !== expected || advancing.has(combat) || changing.has(combat)
      || !roundState(combat).complete) return;
  advancing.add(combat);
  try { await combat.nextRound(); }
  finally { advancing.delete(combat); }
}

export async function startTurn(combat, c) {
  if (!combat || !c || changing.has(combat) || advancing.has(combat) || !turnInfo(combat, c).canStart) return;
  changing.add(combat);
  try { await combat.startTurn(c); }
  catch (err) {
    warn('startTurn', err);
    ui.notifications.error('Não consegui iniciar o turno (veja o console, F12).');
  } finally { changing.delete(combat); }
}

export async function finishIfOnlyDefeated(combat, round) {
  if (!combat?.isTurnStarted) await advanceRound(combat, round);
}

export async function endTurn(combat, c) {
  if (!combat || !c || !owns(c) || changing.has(combat) || activeCombatant(combat)?.id !== c.id) return;
  const round = combat.round;
  changing.add(combat);
  try { await combat.endTurn(c); }
  catch (err) {
    warn('endTurn', err);
    ui.notifications.error('Não consegui encerrar o turno (veja o console, F12).');
    return;
  } finally { changing.delete(combat); }
  await finishIfOnlyDefeated(combat, round);
}

// Só despachar comandos da HUD referentes ao turno que abriu o menu.
export function canAct(b, c, key) {
  return !!key && turnKey(b) === key && activeCombatant(b)?.id === c?.id && !!c?.actor &&
    owns(c) && !outOfFight(c) && !changing.has(b);
}

// LB 71. O botão nativo do ProjectFU alterna o efeito. Um segundo clique na
// HUD não pode desfazer Guarda nem voltar a concedê-la se o efeito foi removido.
const guards = new WeakMap();
export async function guardOnce(b, c, run) {
  const key = turnKey(b);
  if (!canAct(b, c, key) || guards.get(b) === key || c.actor.statuses?.has('guard')) return false;
  guards.set(b, key);
  try { return await run(c.actor, 'guard'); }
  finally {
    if (guards.get(b) === key && !c.actor.statuses?.has('guard')) guards.delete(b);
  }
}
