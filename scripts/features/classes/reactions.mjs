/**
 * Respostas a um golpe que já está na tela: dons psíquicos, infusões e a Dança da Hidra. Cada uma aparece no painel
 * de resultado só para quem pode usá-la, só quando a regra deixa, e some depois de usada.
 */
import { MODULE_ID, esc, num } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { members, outOfFight } from '../../state/combat.mjs';
import { inCrisis } from '../../rules/table.mjs';
import { checkOf, damageDone, dealsDamage } from '../combat/hits.mjs';
import { actorAt, friendly, judged, rewrite } from '../combat/protect.mjs';
import { DMG, ask, dataOf, featuresOf, has, have, partyOf, plain, post } from './base.mjs';
import { giftCost, giftNamed, mind, shieldOf, useGift } from './esper.mjs';

const own = (msg) => msg?.flags?.[MODULE_ID] ?? {};
const used = (msg, key) => (own(msg).reacted ?? []).includes(key);
const targetsOf = (check) => check?.additionalData?.targets ?? [];

/** Heróis em cena que este usuário controla. O mestre só responde por quem está sem jogador conectado. */
function mine() {
  const played = (a) => game.users.some((u) => u.active && !u.isGM && a.testUserPermission(u, 'OWNER'));
  return members(game.combat).filter((c) => !outOfFight(c) && c.actor.type === 'character' && c.actor.isOwner && !(game.user.isGM && played(c.actor))).map((c) => c.actor);
}

/* ------------------------------------------------------------------ o que oferecer */

/** Quem o Escudo Psíquico tira deste golpe. Vazio: não muda nada, então nem aparece. */
export function shielded(check, esper, hurt = new Map()) {
  const kind = check.additionalData?.targetedDefense ?? (check.type === 'accuracy' ? 'def' : 'mdef');
  if (!['accuracy', 'magic'].includes(check.type) || check.critical || check.fumble || !['def', 'mdef'].includes(kind)) return [];
  if (num(check.result) >= shieldOf(esper)) return [];
  const covered = new Set((has(esper, 'psychic-field', 'campo psíquico|psychic field') ? partyOf(esper) : [esper]).map((a) => a.uuid));
  return targetsOf(check).filter((t) => t.result === 'hit' && covered.has(t.uuid) && !hurt.has(t.uuid));
}

export function offers(msg) {
  const check = checkOf(msg);
  if (!check || !game.combat?.started) return [];
  const attacker = actorAt(check.actorUuid);
  if (!attacker) return [];
  const hurt = damageDone(msg.id);
  const out = [];
  const add = (key, actor, label, tip, more = {}) => {
    const id = `${key}:${actor.uuid}`;
    if (!used(msg, id)) out.push({ id, key, msg: msg.id, actor: actor.uuid, name: actor.name, label, tip, ...more });
  };
  for (const a of mine()) {
    const foe = friendly(attacker) !== friendly(a);
    const pays = have(a, 'mp') >= giftCost(a);
    const gift = (fuid) => (pays ? giftNamed(a, fuid) : null);
    const shield = foe && gift('psychic-shield');
    if (shield && shielded(check, a, hurt).length) add('shield', a, `${shield.name.toUpperCase()} · ${giftCost(a)} PM`, `A Defesa vira ${shieldOf(a)} e este golpe erra.`);
    const back = foe && hurt.has(a.uuid) && gift('psychic-backlash');
    if (back) add('backlash', a, `${back.name.toUpperCase()} · ${giftCost(a)} PM`, `${attacker.name} perde ${5 + mind(a) * 5} PM e fica Atordoado ou Abalado.`);
    const life = attacker.uuid === a.uuid && hurt.size && gift('life-transference');
    if (life && partyOf(a).some(inCrisis)) add('life', a, `${life.name.toUpperCase()} · ${giftCost(a)} PM`, `Alguém em Crise recupera ${5 + mind(a) * 5} PV.`);
    if (hurt.has(a.uuid) && Array.from(a.effects ?? []).some((e) => !e.disabled && e.system?.fuid === 'pfu-hydra-dance')) add('hydra', a, 'HIDRA: 5 PV OU PM', 'Depois de sofrer dano, recupera 5 PV ou 5 PM.');
    const vials = attacker.uuid === a.uuid && check.type === 'accuracy' && dealsDamage(check) && !hurt.size && !check.additionalData.infusion && featuresOf(a, 'infusions')[0];
    if (vials && have(a, 'ip') >= costOfVial(vials) && targetsOf(check).some((t) => t.result === 'hit')) add('infusion', a, `INFUSÃO · ${costOfVial(vials)} PI`, 'Junta uma infusão a este ataque, antes do dano.');
  }
  return out;
}

/* ------------------------------------------------------------------ usar */

const costOfVial = (item) => num(dataOf(item).ipCost) || 2;
const LISTS = [['basic', 'basicInfusions'], ['advanced', 'advancedInfusions'], ['superior', 'superiorInfusions']];
/** As infusões que o nível do inventor já abre. */
export function infusionsOf(item) {
  const top = LISTS.findIndex(([r]) => r === (dataOf(item).rank || 'basic'));
  return LISTS.slice(0, top + 1).flatMap(([, list]) => Array.from(dataOf(item)[list] ?? []));
}

async function infuse(actor, msg) {
  const item = featuresOf(actor, 'infusions')[0];
  const list = infusionsOf(item);
  if (!list.length) return void ui.notifications.warn(`${item.name}: nenhuma infusão escrita na ficha.`);
  const got = await ask({
    title: item.name, ok: 'Infundir', fields: [{ name: 'i', label: 'Infusão', value: '0', options: list.map((x, i) => [i, x.name]) }],
    preview: (v) => { const x = list[Number(v.i)]; return { html: `<p><b>+${num(x.extraDamage)} de dano${x.changedDamageType ? `, tipo ${DMG[x.changedDamageType]}` : ''}.</b> ${esc(plain(x.description))}</p>`, ok: true }; },
  });
  if (!got || damageDone(msg.id).size) return;
  const x = list[Number(got.i)];
  const { Checks, CheckConfiguration } = game.projectfu;
  await Checks.modifyCheck(checkOf(msg).id, (check) => {
    CheckConfiguration.configure(check).modifyDamage((damage) => {
      if (x.changedDamageType) damage.type = x.changedDamageType;
      damage.addModifier(`${item.name}: ${x.name}`, num(x.extraDamage));
      return damage;
    });
    check.additionalData.infusion = { itemName: item.name, itemImg: item.img, itemId: item.id, infusionName: x.name, ipCost: costOfVial(item), description: x.description };
  });
  return true;
}

/** Quem recebe quando a regra deixa escolher um só. Com um candidato, nem pergunta. */
async function pickOne(title, actors) {
  if (actors.length < 2) return actors[0] ?? null;
  const got = await ask({ title, fields: [{ name: 'a', label: 'Quem recebe?', value: actors[0].uuid, options: actors.map((a) => [a.uuid, a.name]) }] });
  return actors.find((a) => a.uuid === got?.a) ?? null;
}

/** Clique no painel. Devolve se a resposta foi usada. */
export async function react(pick) {
  const msg = game.messages.get(pick.msg);
  const actor = actorAt(pick.actor);
  // o dano pode ter entrado enquanto o botão estava na tela
  if (!msg || !actor || !offers(msg).some((o) => o.id === pick.id)) return void ui.notifications.warn('Essa resposta não vale mais para este golpe.');
  let ok = false;
  if (pick.key === 'infusion') ok = await infuse(actor, msg);
  if (pick.key === 'shield') {
    if (!isActiveGM() && !game.users.activeGM) return void ui.notifications.warn('O Escudo Psíquico precisa do mestre conectado.');
    const defense = shieldOf(actor); // antes de o relógio avançar
    ok = await useGift(actor, giftNamed(actor, 'psychic-shield'), [actor]);
    if (ok) send({ msg: msg.id, id: pick.id, shield: actor.uuid, defense });
    return ok;
  }
  if (pick.key === 'backlash') ok = await useGift(actor, giftNamed(actor, 'psychic-backlash'), [actorAt(checkOf(msg).actorUuid)]);
  if (pick.key === 'life') {
    const who = await pickOne('Transferência de vida', partyOf(actor).filter(inCrisis));
    ok = !!who && await useGift(actor, giftNamed(actor, 'life-transference'), [who]);
  }
  if (pick.key === 'hydra') {
    const dance = featuresOf(actor, 'dance').find((i) => i.system?.fuid === 'hydra-dance') ?? featuresOf(actor, 'dance')[0];
    if (dance) await post({ actor, item: dance, targets: [actor], text: '<p>Você recupera: @GAIN[5 hp] ou @GAIN[5 mp]</p>' });
    ok = !!dance;
  }
  if (ok) send({ msg: msg.id, id: pick.id });
  return ok;
}

/* ------------------------------------------------------------------ gravar no golpe */

/** Marca a resposta como usada e, no Escudo, troca o acerto por erro no cartão. Só o mestre responsável. */
async function record({ msg: id, id: key, shield, defense, user: userId }) {
  const msg = game.messages.get(id);
  const actor = actorAt(key?.slice(key.indexOf(':') + 1));
  const user = game.users.get(userId);
  if (!msg || !actor || !(user?.isGM || actor.testUserPermission(user, 'OWNER')) || used(msg, key)) return;
  const change = { flags: { [MODULE_ID]: { reacted: [...(own(msg).reacted ?? []), key] } } };
  if (shield) {
    const check = checkOf(msg);
    const hurt = damageDone(id);
    const covered = new Set((has(actor, 'psychic-field', 'campo psíquico|psychic field') ? partyOf(actor) : [actor]).map((a) => a.uuid));
    const targets = foundry.utils.deepClone(targetsOf(check));
    let { content } = msg;
    targets.forEach((t, i) => {
      if (t.result !== 'hit' || !covered.has(t.uuid) || hurt.has(t.uuid)) return;
      const verdict = judged(check, actorAt(t.uuid), num(defense));
      if (verdict.data.result !== 'miss') return;
      const next = rewrite(content, i, t.uuid, { ...verdict, kind: verdict.kind ?? 'mdef' });
      if (!next) return void ui.notifications.warn('Escudo Psíquico: não reconheci o cartão do ataque. Não aplique o dano.');
      content = next;
      targets[i] = verdict.data;
    });
    change.content = content;
    change.flags.projectfu = { Check: { additionalData: { targets } } };
  }
  await msg.update(change);
}

let work = Promise.resolve();
const queue = (m) => (work = work.then(() => record(m)).catch((err) => fail('resposta ao golpe', err)));
function send(m) {
  const request = { ...m, user: game.user.id };
  if (isActiveGM()) queue(request);
  else Bus.emit('react', request);
}

/** Depois de dar cobertura com a Guarda, o Psiônico pode devolver PM a quem cobriu. */
export async function afterCover(actor, ally) {
  const gift = giftNamed(actor, 'reassuring-presence');
  if (!gift || !ally || have(actor, 'mp') < giftCost(actor)) return;
  const got = await ask({ title: gift.name, ok: `Usar · ${giftCost(actor)} PM`, text: `${ally.name} recupera ${10 + mind(actor) * 5} PM.`, fields: [] });
  if (got) await useGift(actor, gift, [ally]);
}

export function initReactions() {
  Bus.on('react', (m) => { if (isActiveGM()) queue(m); });
}
