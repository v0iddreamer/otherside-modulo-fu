/** Estado derivado para uma leitura da mesa. Sem cache entre eventos ou cliques. */
import { num } from '../util.mjs';
import { quiet } from '../core/log.mjs';

export const FRIENDLY = 'friendly';
export const HOSTILE = 'hostile';
export const isHero = c => !!c?.actor && (c.actor.type === 'character' || c.faction === FRIENDLY);
export const activeCombatant = combat => combat?.isTurnStarted ? combat.combatant : null;
export const actorKey = actor => actor.isToken && actor.uuid ? actor.uuid : actor.id;
export const members = combat => Array.from(combat?.combatants ?? []).filter(c => c.actor);
export const turnKey = b => b?.started && activeCombatant(b)
  ? [b.id, b.round, b.currentRoundTurnsTaken?.length ?? b.system?.rounds?.[b.round]?.length ?? 0, b.combatant.id].join('/')
  : null;

export function outOfFight(c) {
  const hp = c?.actor?.system?.resources?.hp;
  return !!(c?.isDefeated || c?.defeated || (hp?.max > 0 && hp.value != null && hp.value <= 0));
}

// LB 86–89. Não concluir se uma ficha ainda estiver carregando ou se falta um lado.
function outcome(units) {
  if (units.some(c => !c.actor)) return null;
  const party = units.filter(isHero);
  const foes = units.filter(c => !isHero(c));
  if (!party.length || !foes.length) return null;
  const lost = party.every(outOfFight);
  return foes.every(outOfFight) ? (lost ? 'end' : 'win') : lost ? 'lose' : null;
}
export const outcomeOf = combat => outcome(Array.from(combat?.combatants ?? []));

export function turnsLeftMap(combat) {
  try { return combat?.countTurnsLeft?.() ?? {}; }
  catch (err) { quiet('fu: contar turnos', err); return {}; }
}

// LB 61–63, 295. O ProjectFU é a fonte dos turnos, inclusive bônus e turnos extras.
// A recuperação de rodada nunca consome um turno fictício de quem já caiu.
export function combatState(combat) {
  const active = activeCombatant(combat);
  const side = combat?.getCurrentTurn?.() ?? combat?.system?.currentTurn ?? null;
  const left = turnsLeftMap(combat);
  const state = { active, left, side, complete: false, finished: false };
  if (!combat?.started || combat.isTurnStarted) return state;
  const units = Array.from(combat.combatants ?? []);
  if (units.some(c => !c.actor)) return { ...state, side: null };
  if (outcome(units)) return { ...state, side: null, finished: true };
  const alive = units.filter(c => !outOfFight(c));
  if (!alive.length || alive.some(c => !Number.isFinite(left[c.id]))) return { ...state, side: null };
  const pending = alive.filter(c => left[c.id] > 0);
  if (pending.length) {
    state.side = pending.some(c => c.faction === side) ? side : pending[0].faction;
  } else {
    state.complete = !!combat.currentRoundTurnsTaken?.length;
    state.side = null;
  }
  return state;
}

export function roundState(combat) {
  const { side, complete, finished } = combatState(combat);
  return { side, complete, finished };
}
export const currentSide = combat => combatState(combat).side;

export function turnInfo(combat, c, state = combatState(combat)) {
  const left = num(state.left[c.id]);
  const total = num(c.totalTurns) || 1;
  const active = state.active?.id === c.id;
  const defeated = outOfFight(c);
  const mine = game.user.isGM || !!c.actor?.isOwner;
  const canStart = !!combat?.started && !combat.isTurnStarted && !defeated && left > 0
    && !!state.side && state.side === c.faction && mine;
  return { left, total, active, canStart, defeated, done: left <= 0 && !active, mine };
}
