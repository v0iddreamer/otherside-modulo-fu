/**
 * Fim dos efeitos (LB 71 e 77): os que duram até o início ou o fim de um turno, como a Guarda, e os que duram a cena.
 *
 * O ProjectFU conta a duração, mas de fábrica só avisa no chat que o efeito venceu e espera alguém apagar
 * ("Remove Expired Active Effects" vem desligada). Ligar aquela opção não serve: ela também apaga efeitos-modelo
 * que ficam dentro de itens da ficha. Aqui sai só o que foi aplicado em alguém.
 */
import { MODULE_ID, setting, warn } from '../../util.mjs';
import { quiet } from '../../core/log.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import { members, outOfFight } from '../../state/combat.mjs';

const FU = 'projectfu';
/** Duração do efeito → tipo do evento de combate do ProjectFU. */
const EVENTS = { startOfTurn: 'FU.StartOfTurn', endOfTurn: 'FU.EndOfTurn', endOfRound: 'FU.EndOfRound' };
/** O sistema de Pressão do ProjectFU cuida destes. */
const MANAGED = ['pressure', 'stagger'];

const on = () => setting('enabled') !== false;
const flag = (e, key) => e.flags?.[FU]?.[key];

/** O próprio sistema já apaga (opção ligada pela mesa): não apagar duas vezes. */
function systemRemoves() {
  try {
    return !!(game.settings.get(FU, 'optionAutomationManageEffects') && game.settings.get(FU, 'optionAutomationRemoveExpiredEffects'));
  } catch (err) {
    quiet('durações: opção do sistema', err);
    return false;
  }
}

/** Efeitos por turno aplicados no ator (scene: também os de cena). Num item, só os que o sistema marcou como aplicados; o resto é modelo. */
function timed(actor, scene = false) {
  return Array.from(actor?.temporaryEffects ?? []).filter((e) =>
    (EVENTS[e.system?.duration?.event] || (scene && e.system?.duration?.event === 'endOfScene'))
    && !MANAGED.some((id) => e.statuses?.has(id))
    && (e.parent === actor || flag(e, 'Temporary')));
}

/** De quem é o turno que conta. A cobertura vale pelo turno de quem protege, não de quem está coberto. */
function owner(e, actor) {
  const turn = e.flags?.[MODULE_ID]?.turno;
  if (turn) return turn;
  const source = e.system.duration.tracking === 'source' ? flag(e, 'Source')?.actorUuid : null;
  return source || actor.uuid;
}

const actorsOf = (list) => [...new Map(Array.from(list ?? []).filter(Boolean).map((a) => [a.uuid, a])).values()];

/** O que vence neste evento. Lido antes de o sistema descontar a duração. */
export function expiring(event) {
  return actorsOf(event.actors).flatMap((actor) => timed(actor).filter((e) => {
    const { event: when, remaining } = e.system.duration;
    if (EVENTS[when] !== event.type || remaining > 1) return false;
    return !event.actor || owner(e, actor) === event.actor.uuid;
  }));
}

const removing = new Set();
async function remove(effects) {
  for (const e of effects) {
    if (removing.has(e.uuid) || (e.parent?.effects?.has && !e.parent.effects.has(e.id))) continue;
    removing.add(e.uuid);
    try {
      await e.delete();
    } catch (err) {
      warn('fim do efeito', e.name, err);
    } finally {
      removing.delete(e.uuid);
    }
  }
}

/** LB 77: o efeito também acaba se o dono do turno cai ou sai de cena. */
export function removeOwnedBy(combat, gone) {
  const everyone = actorsOf([...members(combat).map((c) => c.actor), gone]);
  return remove(everyone.flatMap((a) => timed(a).filter((e) => owner(e, a) === gone.uuid)));
}

/** LB 77: no fim do conflito acabam os por turno e os de cena, menos os de quem está em outro combate em andamento. */
export function removeAll(combat) {
  const busy = new Set(Array.from(game.combats ?? []).filter((b) => b !== combat && b.started).flatMap((b) => members(b).map((c) => c.actor.uuid)));
  return remove(actorsOf(members(combat).map((c) => c.actor)).filter((a) => !busy.has(a.uuid)).flatMap((a) => timed(a, combat.started)));
}

/**
 * Cobertura posta pelo menu do token chega sem dizer quem protege. O ProjectFU para com erro ao ler um efeito assim,
 * e nenhuma duração da mesa anda mais. Quem está no turno é quem protege.
 */
export function fillSource(effect) {
  if (effect.system?.duration?.tracking !== 'source' || effect.parent?.documentName !== 'Actor' || flag(effect, 'Source')?.actorUuid) return;
  const who = (game.combat?.started && game.combat.combatant?.actor) || effect.parent;
  effect.updateSource({ flags: { [FU]: { Source: { ...flag(effect, 'Source'), name: who.name, actorUuid: who.uuid } } } });
}

/**
 * Efeitos que o compêndio do ProjectFU traz com a duração diferente do texto da própria habilidade:
 *   Tom Energético: até o início do próximo turno de quem canta, e não a cena toda
 *   Tática da Asa Quebrada e Vanguarda de Cartas: até o fim do turno em andamento, seja de quem for
 */
export function fixDuration(effect) {
  if (effect.parent?.documentName !== 'Actor') return;
  const name = String(effect.name ?? '');
  if (/^Energetic Tone\b/i.test(name) && effect.system?.duration?.event === 'endOfScene') effect.updateSource({ system: { duration: { event: 'startOfTurn', tracking: 'source', interval: 1, remaining: 1 } } });
  const turn = game.combat?.started && game.combat.combatant?.actor;
  if (turn && /^(Broken Wing Tactic|Card Vanguard)\b/i.test(name) && effect.system?.duration?.event === 'startOfTurn') {
    effect.updateSource({ system: { duration: { event: 'endOfTurn', interval: 1, remaining: 1 } }, flags: { [MODULE_ID]: { turno: turn.uuid } } });
  }
}

export function initDurations() {
  // Só o computador que passa o turno (sempre um mestre) recebe este evento.
  Hooks.on('projectfu.events.combat', (event, register) => {
    if (!on() || systemRemoves()) return;
    const list = expiring(event);
    if (list.length) register(() => remove(list));
  });
  Hooks.on('preCreateActiveEffect', (effect) => {
    if (!on()) return;
    fixDuration(effect);
    fillSource(effect);
  });
  const fallen = (actor) => {
    const combat = game.combat;
    if (!on() || !isActiveGM() || !combat?.started || !actor) return;
    const units = members(combat).filter((c) => c.actor.uuid === actor.uuid);
    if (units.length && units.every(outOfFight)) removeOwnedBy(combat, actor);
  };
  Hooks.on('updateActor', (a, change) => {
    if (change.system?.resources?.hp) fallen(a);
  });
  Hooks.on('updateActorDelta', (d) => fallen(d.parent?.actor));
  Hooks.on('deleteCombatant', (c) => {
    if (on() && isActiveGM() && c.parent?.started && c.actor && !members(c.parent).some((x) => x.actor.uuid === c.actor.uuid)) removeOwnedBy(c.parent, c.actor);
  });
  Hooks.on('deleteCombat', (combat) => {
    if (on() && isActiveGM() && !systemRemoves()) removeAll(combat);
  });
}
