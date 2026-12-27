/**
 * Proteger (LB 203): o Guardião toma o lugar de quem foi ameaçado, depois da rolagem e antes do dano.
 * O teste não é refeito: o mesmo total é comparado com a Defesa (ou a Defesa Mágica) de quem protege. A mensagem do
 * ataque é corrigida no lugar, em vez de o ProjectFU criar outra, para o golpe não contar nem animar duas vezes.
 * Só o mestre responsável grava; o jogador pede pelo canal do módulo.
 */
import { MODULE_ID, warn } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { members, isHero, outOfFight } from '../../state/combat.mjs';
import { skillNamed, targetData } from '../../fu.mjs';
import { checkOf, damageDone } from './hits.mjs';

const own = (doc) => doc?.flags?.[MODULE_ID];
const spent = (actor) => Array.from(actor.effects ?? []).some((e) => own(e)?.protectUsed);
const inCombat = () => (game.combat?.started ? members(game.combat) : []);
export const actorAt = (uuid) => {
  const doc = uuid ? fromUuidSync(uuid) : null;
  return doc?.actor ?? doc;
};
/** Do lado dos heróis? No combate vale a facção; fora dele, o tipo da ficha. */
export const friendly = (actor) => {
  const c = inCombat().find((x) => x.actor.uuid === actor.uuid);
  return c ? isHero(c) : actor.type === 'character';
};

function guardians() {
  const units = inCombat();
  const list = units.length
    ? units.filter((c) => !outOfFight(c)).map((c) => c.actor)
    : Array.from(game.actors ?? []).filter((a) => a.type === 'character' && a.hasPlayerOwner && a.system.resources.hp.value > 0);
  return list.filter((a) => skillNamed(a, 'protect', /^(proteger|protect)$/i) && !(units.length && spent(a)));
}

/** @returns {{ index, uuid, name, result, by: { uuid, name }[] }[]} Alvos deste golpe que alguém deste usuário pode proteger. */
export function protectable(msg, user = game.user) {
  const check = checkOf(msg);
  const targets = check?.additionalData?.targets;
  if (!targets?.length || check.fumble || check.additionalData.oscTrick || !['accuracy', 'magic', 'display'].includes(check.type)) return [];
  const attacker = actorAt(check.actorUuid);
  if (!attacker) return [];
  const side = friendly(attacker);
  // uma criatura só por perigo
  const ready = guardians().filter((a) => friendly(a) !== side && !own(msg)?.protectedBy?.includes(a.uuid)
    && (user.isGM || a.testUserPermission(user, 'OWNER')));
  if (!ready.length) return [];
  const hurt = damageDone(msg.id);
  return targets.flatMap((t, index) => {
    const a = actorAt(t.uuid);
    if (!a || t.result === 'miss' || hurt.has(a.uuid) || friendly(a) === side) return [];
    const by = ready.filter((g) => g.uuid !== a.uuid).map((g) => ({ uuid: g.uuid, name: g.name }));
    return by.length ? [{ index, uuid: t.uuid, name: t.name ?? a.name, result: t.result, by }] : [];
  });
}

/** O mesmo teste contra a defesa de quem entrou no lugar. */
export function judged(check, actor, defense = null) {
  const data = targetData(actor);
  if (defense !== null) for (const k of ['def', 'mdef']) data[k] = data.defenses[k] = Math.max(data.defenses[k], defense);
  const kind = check.additionalData.targetedDefense ?? (check.type === 'accuracy' ? 'def' : null);
  if (check.critical) data.result = 'hit';
  else if (kind && Number.isFinite(check.result)) data.result = check.result >= data.defenses[kind] ? 'hit' : 'miss';
  return { data, kind };
}

/** Troca o alvo na linha dele do cartão do ProjectFU (templates/chat/partials/chat-actions.hbs). null: cartão desconhecido. */
export function rewrite(content, index, from, { data, kind }) {
  const box = document.createElement('template');
  box.innerHTML = content;
  const row = box.content.querySelectorAll('.targets > .flexrow')[index];
  const label = row?.querySelector('.target');
  const buttons = Array.from(row?.querySelectorAll('a[data-id]') ?? []);
  if (!label?.firstElementChild || !buttons.length || buttons.some((a) => a.dataset.id !== from)) return null;
  for (const a of buttons) a.dataset.id = data.uuid;
  label.firstElementChild.textContent = data.name;
  label.classList.remove('hit', 'miss', 'default');
  label.classList.add(data.result === 'none' ? 'default' : data.result);
  const verdict = label.querySelector('.endcap span');
  if (verdict && data.result !== 'none') {
    verdict.className = data.result;
    const say = (key) => game.i18n.localize(key);
    verdict.textContent = `${say(data.result === 'hit' ? 'FU.Hit' : 'FU.Miss')} ${say('FU.Versus')} ${data.defenses[kind] ?? ''}`;
  }
  return box.innerHTML;
}

async function swap({ msg: id, index, uuid, by, user: userId }) {
  const msg = game.messages.get(id);
  const user = game.users.get(userId);
  const spot = msg && user && protectable(msg, user).find((x) => x.index === index && x.uuid === uuid);
  if (!spot?.by.some((g) => g.uuid === by)) return ui.notifications.warn('Proteger: o dano já foi aplicado ou o poder não está disponível.');
  const actor = actorAt(by);
  const check = checkOf(msg);
  const verdict = judged(check, actor);
  const content = rewrite(msg.content, index, uuid, verdict);
  if (!content) return ui.notifications.warn('Proteger: não reconheci o cartão do ataque. Aplique o dano pelo chat.');
  const targets = foundry.utils.deepClone(check.additionalData.targets);
  targets[index] = verdict.data;
  await msg.update({
    content,
    flags: { projectfu: { Check: { additionalData: { targets } } }, [MODULE_ID]: { protectedBy: [...(own(msg)?.protectedBy ?? []), by] } },
  });
  if (inCombat().some((c) => c.actor.uuid === by)) {
    // sai no início do próximo turno dele, por durations.mjs
    await actor.createEmbeddedDocuments('ActiveEffect', [{
      name: 'Proteger já usado', img: 'icons/svg/shield.svg', statuses: ['protect-used'], flags: { [MODULE_ID]: { protectUsed: true } },
      system: { duration: { event: 'startOfTurn', tracking: 'self', interval: 1, remaining: 1 } },
    }]);
  }
  const { result } = verdict.data;
  const say = (a) => foundry.utils.escapeHTML(a);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<strong>${say(actor.name)}</strong> toma o lugar de <strong>${say(spot.name)}</strong>.${result === 'miss' ? ' O ataque erra.' : result === 'hit' ? ' O ataque acerta.' : ''}`,
  });
  Hooks.callAll(`${MODULE_ID}.protect`, { msg, from: uuid, to: by });
}

let work = Promise.resolve();
const queue = (request) => (work = work.then(() => swap(request)).catch((err) => {
  warn('proteger', err);
  ui.notifications.error('Proteger não funcionou (veja o console, F12).');
}));

export function askProtect(msgId, spot, by) {
  const request = { msg: msgId, index: spot.index, uuid: spot.uuid, by, user: game.user.id };
  if (isActiveGM()) return queue(request);
  if (!game.users.activeGM) return ui.notifications.warn('Proteger precisa do mestre conectado.');
  Bus.emit('protect', request);
}

export function initProtect() {
  Bus.on('protect', (m) => {
    if (isActiveGM()) queue(m);
  });
}
