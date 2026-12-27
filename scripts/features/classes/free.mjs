/**
 * Ataque livre que uma característica dá na mesma vez (Vibrato, Culinária). Fica em ATACAR até ser usado ou o turno
 * passar, com o Resultado Alto em 0 quando a regra manda.
 */
import { turnKey, useItem } from '../../fu.mjs';

const free = new Map(); // ator → { turn, name, hrZero }

export function grantFree(actor, grant) {
  free.set(actor.uuid, { ...grant, turn: turnKey(game.combat) });
  ui.notifications.info(`${grant.name}: ataque livre em ATACAR.`);
}
export function freeAttack(actor) {
  const f = free.get(actor?.uuid);
  return f && f.turn === turnKey(game.combat) ? f : null;
}

const IMBUE = [['elemental-weapon', 'arma elemental'], ['dark-weapon', 'arma das trevas'], ['soul-weapon', 'arma espiritual']];
/** Encantar a própria arma dá um ataque livre com ela na mesma ação. */
export function afterCast(actor, item, targets) {
  const own = item.type === 'spell' && IMBUE.some(([fuid, name]) => item.system?.fuid === fuid || String(item.name).trim().toLowerCase() === name);
  if (own && targets?.some((a) => a.uuid === actor.uuid)) grantFree(actor, { name: item.name, hrZero: false });
}

/** Rola uma arma pela rotina do sistema e só devolve quando a mensagem saiu. */
export function strike(actor, item, targets, { hrZero = false } = {}) {
  const { Checks, CheckConfiguration } = game.projectfu;
  return useItem(actor, { uuid: item.uuid, name: item.name, roll: () => Checks.accuracyCheck(actor, item, CheckConfiguration.initHrZero(hrZero)) }, targets);
}

/** As armas de novo na lista de ATACAR, marcadas como ataque livre. */
export function freeEntries(actor, attacks) {
  const f = freeAttack(actor);
  if (!f) return [];
  return attacks.map((x) => ({
    ...x, key: `livre:${x.key}`, name: `${f.name} · ${x.name}`, tag: 'livre', summary: `Ataque livre${f.hrZero ? ', dano sem o Resultado Alto' : ''}. ${x.summary ?? ''}`,
    run: async (targets) => {
      free.delete(actor.uuid);
      await strike(actor, actor.items.get(x.key), targets, f);
    },
  }));
}
