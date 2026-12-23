import { actorKey, outOfFight } from '../../state/combat.mjs';
import { partyOf, foesOf, provoker } from '../../fu.mjs';

// Dois tokens não vinculados podem ter o mesmo actorId, mas PV e efeitos próprios.
export function candidates(combat) {
  const seen = new Set();
  const list = [];
  for (const hero of [true, false]) {
    for (const c of hero ? partyOf(combat) : foesOf(combat)) {
      const key = actorKey(c.actor);
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ c, a: c.actor, hero });
    }
  }
  return list;
}

// LB 71, 201 e 297. Só o sorteio aplica filtros de lado e cobertura.
// A escolha explícita continua disponível para habilidades e exceções da mesa.
export function drawPool(combat, who, entry) {
  const heroes = partyOf(combat).filter(c => !outOfFight(c) &&
    !(entry.melee && c.actor.statuses?.has('cover')));
  const prov = entry.attackOrSpell ? provoker(who.actor) : null;
  const forced = prov && prov !== true && heroes.find(c => actorKey(c.actor) === actorKey(prov));
  return { heroes, forced, unknown: prov === true };
}

export function drawTargets({ heroes, forced }, max, random = Math.random) {
  const pool = heroes.filter(c => c !== forced);
  const chosen = forced ? [forced] : [];
  while (pool.length && chosen.length < Math.max(1, max || 1)) {
    chosen.push(...pool.splice(Math.floor(random() * pool.length), 1));
  }
  return new Set(chosen.map(c => actorKey(c.actor)));
}

export function resolveSelection(combat, who, pick) {
  if (pick.source && (!who?.actor || actorKey(who.actor) !== pick.source)) return null;
  const { ids, max, draw, entry } = pick;
  const selected = candidates(combat).filter(x => ids.has(actorKey(x.a)));
  if (selected.length !== ids.size || (max && (!ids.size || ids.size > max))) return null;
  if (draw) {
    const { heroes, forced } = drawPool(combat, who, entry);
    if (!ids.size || selected.some(x => !heroes.includes(x.c)) ||
        (forced && !ids.has(actorKey(forced.actor)))) return null;
  }
  // Preserva a ordem dos cliques, inclusive quando os dois grupos estão abertos.
  const byKey = new Map(selected.map(x => [actorKey(x.a), x.a]));
  return Array.from(ids, key => byKey.get(key));
}
