/**
 * O próximo passo sugerido ao mestre. As fichas novas guardam a rotina pronta (flags.forge.passos, escrita por ficha.mjs);
 * as feitas até a 0.23 guardavam uma sequência de letras no rascunho (N, F, M e G).
 */
import { MODULE_ID } from '../../util.mjs';
import { canAfford, inCrisis, attacksOf, spellsOf, skillsOf } from '../../fu.mjs';
import { members, outOfFight } from '../../state/combat.mjs';

const listas = { attack: attacksOf, spells: spellsOf, skills: skillsOf };

function letras(actor, draft, turno) {
  const seq = draft.sequence?.toUpperCase().replace(/[ ,→-]/g, '') ?? '';
  const passo = (inCrisis(actor) && draft.crisisMove) || seq[turno % seq.length];
  if (passo === 'G') return { cat: 'guard' };
  if (passo === 'M') return { cat: 'spells', name: draft.spell };
  if (passo === 'F') return { cat: 'attack', name: draft.strong || 'Ataque forte' };
  return passo === 'N' ? { cat: 'attack', name: draft.attack || 'Ataque normal' } : null;
}

/** { cat: 'attack' | 'spells' | 'skills' | 'guard', name } ou null. info é o turnInfo do combatente. */
export function nextMove(combat, c, info) {
  const f = c?.actor?.flags?.[MODULE_ID]?.forge;
  if (!f) return null;
  const feitos = Math.min(info.total - 1, Math.max(0, info.total - info.left));
  const turno = (Math.max(1, combat.round) - 1) * info.total + feitos;
  if (!f.passos) return f.draft ? letras(c.actor, f.draft, turno) : null;
  const pode = (p) => {
    if (p.cat === 'guard') return !c.actor.statuses?.has('guard');
    const item = listas[p.cat]?.(c.actor).find((i) => i.name === p.name);
    if (!item || !canAfford(c.actor, item)) return false;
    if (p.se === 'crise') return inCrisis(c.actor);
    if (p.se === 'aliadoCrise') return members(combat).some((x) => x.faction === c.faction && !outOfFight(x) && inCrisis(x.actor));
    return p.se !== 'semPM' || !f.passos.some((x) => x.cat === 'spells' && pode(x));
  };
  const marcado = (feitos === info.total - 1 && f.fim) || (feitos === 0 && combat.round > 1 && f.inicio);
  if (marcado && pode(marcado)) return marcado;
  for (let i = 0; i < f.passos.length; i++) {
    const p = f.passos[(turno + i) % f.passos.length];
    if (pode(p)) return { cat: p.cat, name: p.name };
  }
  return null;
}
