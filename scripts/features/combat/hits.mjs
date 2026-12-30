/**
 * De qual golpe do chat veio um dano. Clicar em "aplicar dano" cria uma mensagem nova, que o ProjectFU liga ao ataque
 * só pelo ator e pelo item de origem (o número do teste nem sempre vem). Dano reduzido a zero vira um texto sem marcação.
 */
import { members } from '../../state/combat.mjs';

const fu = (msg) => msg?.flags?.projectfu ?? {};
export const checkOf = (msg) => fu(msg).Check ?? null;
export const dealsDamage = (check) => !!check?.additionalData?.damage;

const recent = (n = 60) => Array.from(game.messages?.contents ?? game.messages ?? []).slice(-n);

function sufferer(msg) {
  const { token, actor } = msg.speaker ?? {};
  const c = members(game.combat).find((x) => (token ? x.tokenId === token : x.actor.id === actor));
  return c?.actor ?? game.actors?.get(actor) ?? null;
}

/** Quem perdeu PV, se esta mensagem é de dano aplicado maior que zero. */
export const suffered = (note) => (!fu(note).Check && Number(fu(note).Damage) > 0 ? sufferer(note) : null);

/** @returns {{ msg, check, actor } | null} O golpe e quem sofreu, se esta mensagem é de dano aplicado (inclusive zero). */
export function landed(note) {
  const { Damage, Source, Check } = fu(note);
  if (Check || (Damage == null) !== !Source) return null;
  const actor = sufferer(note);
  if (!actor) return null;
  const none = (m) => note.content === game.i18n.format('FU.ChatApplyDamageNone', { actor: actor.name, from: fu(m).Source?.name });
  const list = recent();
  const at = list.findIndex((m) => m.id === note.id);
  const blows = (at < 0 ? list : list.slice(0, at)).reverse().filter((m) => {
    const c = checkOf(m);
    if (!dealsDamage(c)) return false;
    if (!Source) return none(m);
    return c.actorUuid === Source.actorUuid && (c.itemUuid ?? null) === (Source.itemUuid ?? null) && (!Source.checkId || Source.checkId === c.id);
  });
  // o mesmo ataque pode ter saído duas vezes: vale o último que acertou esta pessoa
  const msg = blows.find((m) => checkOf(m).additionalData.targets?.some((t) => t.uuid === actor.uuid && t.result === 'hit')) ?? blows[0];
  return msg ? { msg, check: checkOf(msg), actor } : null;
}

/** Quantas vezes o dano deste golpe já chegou a cada um: uuid → vezes. O que foi desfeito no chat não conta. */
export function damageDone(msgId) {
  const out = new Map();
  for (const note of recent()) {
    if (fu(note).RevertedAction?.length) continue;
    const hit = landed(note);
    if (hit?.msg.id === msgId) out.set(hit.actor.uuid, (out.get(hit.actor.uuid) ?? 0) + 1);
  }
  return out;
}
