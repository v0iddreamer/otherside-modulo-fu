/**
 * Guarda (LB 71): sozinho ou dando cobertura, com os poderes que dependem dessa escolha:
 * Resistir (Withstand, LB 201) para quem não cobre ninguém e Guarda-costas (Bodyguard, LB 203) para quem cobre.
 */
import { afterCover } from '../classes/reactions.mjs';
import { afterAlone } from '../classes/command.mjs';
import { MODULE_ID, num, warn } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { members, activeCombatant, outOfFight } from '../../state/combat.mjs';
import { basicAction, hasGuard, skillNamed, topBond } from '../../fu.mjs';
import { afflict, restore } from '../forge/powers.mjs';
import { guardOnce } from './turns.mjs';

const withstand = (a) => skillNamed(a, 'withstand', /^(resistir|withstand)$/i);
const bodyguard = (a) => skillNamed(a, 'bodyguard', /^(guarda-costas|bodyguard)$/i);
const DICE = { mig: 'VIGOR', wlp: 'VONTADE' };
/** Quem está dando cobertura, pelo efeito que está em quem foi coberto. */
const covering = (combat) => new Set(members(combat).flatMap((c) => Array.from(c.actor.effects ?? [])
  .filter((e) => e.statuses?.has('cover')).map((e) => e.flags?.projectfu?.Source?.actorUuid)));

/** A ficha em inglês soma 5; o Livro Básico em português, não. Vale o texto do poder na ficha. */
function healing(actor, skill) {
  const text = String(skill.system.description?.value ?? skill.system.description ?? '');
  return (/5\s*\+/.test(text) ? 5 : 0) + num(skill.system.level?.value) * topBond(actor);
}

const allies = (combat, c) => {
  const busy = covering(combat);
  return members(combat).filter((x) => x !== c && x.faction === c.faction && x.actor.uuid !== c.actor.uuid && !outOfFight(x) && !busy.has(x.actor.uuid));
};

/** @returns {{ key, label, small, text }[]} */
export function guardChoices(combat, c) {
  const a = c.actor;
  const resist = withstand(a);
  const base = 'Resiste a todo dano até o início do seu próximo turno.';
  const alone = resist
    ? Object.entries(DICE).map(([key, label]) => ({
      key, label: `RESISTIR: ${label}`, small: `+${healing(a, resist)} PV`,
      text: `${base} Sem cobrir ninguém: recupera ${healing(a, resist)} PV e ${label === 'VIGOR' ? 'Vigor' : 'Vontade'} fica um dado maior (até d12) até o fim do seu próximo turno.`,
    }))
    : [{ key: 'solo', label: 'SÓ EU', small: '', text: base }];
  const extra = bodyguard(a) ? ' Guarda-costas: essa pessoa também resiste a todo dano.' : '';
  return [...alone, ...allies(combat, c).map((x) => ({
    key: x.id, label: `COBRIR ${x.actor.name}`, small: '',
    text: `${base} ${x.actor.name} não pode ser alvo de ataques corpo a corpo até lá.${extra}`,
  }))];
}

async function cover(combat, from, to) {
  if (!from || !to || activeCombatant(combat)?.id !== from.id || !hasGuard(from.actor) || !allies(combat, from).includes(to)) return;
  if (!to.actor.statuses?.has('cover')) await to.actor.toggleStatusEffect('cover', { active: true });
  const skill = bodyguard(from.actor);
  if (skill) await afflict(to.actor, ['pfu-bodyguard'], from.actor, skill);
}

async function resist(actor, key) {
  const skill = withstand(actor);
  // o dado maior do turno passado ainda pode estar valendo: a escolha nova toma o lugar dele
  const old = Array.from(actor.effects ?? []).filter((e) => /^pfu-withstand-/.test(e.system?.fuid ?? ''));
  for (const e of old) await e.delete();
  await restore(actor, healing(actor, skill));
  await afflict(actor, [`pfu-withstand-${key}`], actor, skill);
}

/** Uma escolha do menu GUARDA. */
export function useGuard(combat, c, key) {
  const pick = guardChoices(combat, c).find((x) => x.key === key);
  if (!pick) return false;
  return guardOnce(combat, c, async (actor, kind) => {
    await basicAction(actor, kind);
    if (!hasGuard(actor)) return;
    if (DICE[key]) await resist(actor, key);
    if (DICE[key] || key === 'solo') return afterAlone(actor);
    // a ficha do aliado é de outro jogador: quem grava é o mestre
    const ally = combat.combatants.get(key);
    if (game.user.isGM) await cover(combat, c, ally);
    else if (!game.users.activeGM) return ui.notifications.warn('A cobertura precisa do mestre conectado.');
    else Bus.emit('cover', { combat: combat.id, from: c.id, to: key });
    await afterCover(actor, ally?.actor);
  });
}

export function initGuard() {
  Bus.on('cover', (m) => {
    const combat = isActiveGM() ? game.combats.get(m.combat) : null;
    if (combat) cover(combat, combat.combatants.get(m.from), combat.combatants.get(m.to)).catch((err) => warn(`${MODULE_ID} cobertura`, err));
  });
}
