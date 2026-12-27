/**
 * Poderes heroicos que mudam uma ação inteira: Ou Vai ou Racha, Corte Triplo, Bimago, Varredura Rápida, Dosagem Precisa.
 * E duas regras que o ProjectFU só escreve: o fim da Anomalia e a semente que sai do jardim (Cloromancia Maior).
 */
import { MODULE_ID, esc, num } from '../../util.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { missing, wrap } from '../../core/patches.mjs';
import { members, turnKey } from '../../state/combat.mjs';
import { costOf, spellsOf, targetRule, useItem } from '../../fu.mjs';
import { isGamble } from '../combat/gamble.mjs';
import { checkOf, landed } from '../combat/hits.mjs';
import { ask, foesOf, has, have, isFeature, load, partyOf, plain, post } from './base.mjs';
import { act, afterHaste, arcaneArmed, categoryOf, rangeOf, tell, withRoll } from './extra.mjs';
import { afterCast } from './free.mjs';

const NONE = { rule: 'none', max: 0 };
const itemOf = (actor, id) => (id ? Array.from(actor.items ?? []).find((i) => i.id === id) ?? null : null);

/* ------------------------------------------------------------------ Ou Vai ou Racha */

const RACHA = 'Ou Vai ou Racha';
const lockOf = (item) => { const l = item?.flags?.[MODULE_ID]?.broken; return l && game.combat?.started && l.combat === game.combat.id ? l : null; };
const breakable = (item) => ['weapon', 'customWeapon'].includes(item?.type) && !/^(unarmed|improvised|twin-shields)/.test(item.system?.fuid ?? '')
  && !/desarmad|improvisad|escudos gêmeos/i.test(item.name);

/** O bônus é o próprio Resultado Alto outra vez. Refeita a rolagem, ele acompanha o dado novo. */
export function redouble(check) {
  const damage = check?.additionalData?.damage;
  if (!check?.additionalData?.oscBreak || !damage?._modifiers) return;
  const high = check.additionalData.hrZero ? 0 : Math.max(num(check.primary?.result), num(check.secondary?.result));
  const old = damage._modifiers.find((m) => m.label === RACHA);
  if (old) Object.assign(old, { amount: high, value: high });
  else damage._modifiers.push({ label: RACHA, amount: high, value: high, multiplier: 1, types: [], enabled: true });
}

/** Uma linha em ATACAR; com mais de uma arma, pergunta qual. */
function breakEntries(actor, attacks) {
  const skill = has(actor, 'make-it-or-break-it', 'ou vai ou racha|make it or break it');
  const list = skill && game.combat?.started ? attacks.filter((x) => breakable(itemOf(actor, x.key))) : [];
  if (!list.length) return [];
  const note = 'Dobra o Resultado Alto no dano. Se o resultado for par, a arma muda de forma ou vai para a mochila até o fim da cena.';
  const swing = (x) => ({ ...x, name: `${skill.name} · ${x.name}`, run: (targets) => withRoll(actor, { label: skill.name, data: { oscBreak: game.combat.id } }, () => x.run(targets)) });
  const base = { ...swing(list[0]), key: `racha:${skill.id}`, tag: '', summary: note };
  if (list.length === 1) return [base];
  return [{
    ...base, name: skill.name,
    ask: async () => {
      const got = await ask({ title: skill.name, text: note, fields: [{ name: 'w', label: 'Arma', value: list[0].key, options: list.map((x) => [x.key, x.name]) }] });
      const pick = list.find((x) => x.key === got?.w);
      return pick ? swing(pick) : null;
    },
  }];
}

/** Resultado par: a arma muda de forma e trava; se não pode, sai das mãos até o fim da cena. */
export async function breakWeapon(check) {
  const item = check?.itemUuid ? fromUuidSync(check.itemUuid) : null;
  const actor = item?.actor;
  if (!actor || !check.additionalData?.oscBreak || check.additionalData.oscBreak !== game.combat?.id || num(check.result) % 2 || lockOf(item)?.check === check.id || lockOf(item)?.bag) return false;
  const flag = (bag) => ({ [`flags.${MODULE_ID}.broken`]: { combat: game.combat?.id, check: check.id, bag } });
  if (item.system?.isTransforming && !lockOf(item)) {
    await item.update({ ...flag(false), 'system.activeForm': item.system.activeForm === 'primaryForm' ? 'secondaryForm' : 'primaryForm' });
    tell(`${RACHA}: ${item.name} mudou de forma e não muda mais nesta cena.`);
    return true;
  }
  await item.update(flag(true));
  const slots = Object.entries(actor.system?.equipped ?? {}).filter(([, id]) => id === item.id).map(([slot]) => [`system.equipped.${slot}`, null]);
  if (slots.length) await actor.update(Object.fromEntries(slots));
  tell(`${RACHA}: ${item.name} vai para a mochila até o fim da cena. ${actor.name} pode usar Equipamento de graça.`);
  return true;
}

/** Errou todo mundo com resultado par: não há dano para esperar, então quem atacou encerra pelo painel. */
export const breaksNow = (check) => !!check.additionalData?.oscBreak && check.additionalData.oscBreak === game.combat?.id && num(check.result) % 2 === 0
  && !(check.additionalData.targets ?? []).some((t) => t.result === 'hit') && lockOf(fromUuidSync(check.itemUuid))?.check !== check.id;

/** Os golpes deste personagem que ainda não tiveram a consequência, no fim do turno: erraram ou ninguém aplicou o dano. */
async function breakLate(actor) {
  for (const msg of Array.from(game.messages?.contents ?? game.messages ?? []).slice(-30)) {
    const check = checkOf(msg);
    if (check?.actorUuid === actor.uuid && check.additionalData?.oscBreak) await breakWeapon(check);
  }
}

/* ------------------------------------------------------------------ Corte Triplo */

const TRIO = ['mainHand', 'offHand', 'phantom'];
/** As três armas na mão, ou o que falta. */
export function trioOf(actor) {
  const equipped = actor.system?.equipped ?? {};
  const arms = TRIO.map((slot) => itemOf(actor, equipped[slot]));
  const fits = (i) => i?.type === 'weapon' && rangeOf(i) === 'melee' && ['dagger', 'sword'].includes(categoryOf(i)) && (i.system?.hands?.value ?? 'one-handed') === 'one-handed';
  if (equipped.armor) return { why: 'O espaço de armadura precisa estar vazio.' };
  if (!arms.every(fits) || new Set(arms).size < 3) return { why: 'Precisa de três adagas ou espadas de uma mão. A terceira entra na ficha com Ctrl e um clique em Equipar.' };
  return { arms };
}
async function tripleSlash(actor, skill, arms) {
  for (const [i, arm] of arms.entries()) {
    const text = `${['Primeiro', 'Segundo', 'Terceiro'][i]} ataque, com ${arm.name}.`;
    if (!await act({ actor: actor.uuid, name: skill.name, text, attack: { ids: [arm.id] }, single: true, hrZero: true })) return;
  }
}
const tripleOf = (actor) => has(actor, 'triple-slash', 'corte triplo|triple slash');
function tripleEntries(actor) {
  const skill = tripleOf(actor);
  const { arms } = skill ? trioOf(actor) : {};
  return arms ? [{ key: `triplo:${skill.id}`, item: skill, name: skill.name, summary: 'Três ataques, um com cada arma, alvo único, dano sem o Resultado Alto', tag: '', target: NONE, offensive: true, attackOrSpell: true, run: () => tripleSlash(actor, skill, arms) }] : [];
}

export const masteryAttacks = (actor, attacks) => [...tripleEntries(actor), ...breakEntries(actor, attacks)];

/* ------------------------------------------------------------------ Bimago */

const doubled = new Map(); // ator → turno em que já usou
/** Quanto gastar: no mínimo 20, e o bastante para os dois feitiços caberem em 20 PM a mais. null: não cabe. */
export function bimagusCost(first, second) {
  const spend = Math.max(20, first + second - 20);
  return spend <= 50 && second <= first / 2 ? spend : null;
}
const priceOf = (item, aimed) => { const c = costOf(item); return num(c?.amount) * (c?.perTarget ? Math.max(1, aimed) : 1); };

function bimagus(actor, item) {
  const all = spellsOf(actor).filter((i) => (costOf(i)?.resource ?? 'mp') === 'mp' && !isGamble(i) && priceOf(i, 1) <= 70);
  const mp = have(actor, 'mp');
  const why = !arcaneArmed(actor) ? 'Precisa de uma arma arcana equipada'
    : doubled.get(actor.uuid) === turnKey(game.combat) ? 'Só uma vez por turno'
    : mp < 20 ? 'Faltam PM' : !all.some((a) => all.some((b) => bimagusCost(priceOf(a, 1), priceOf(b, 1)) !== null)) ? 'Nenhum par de feitiços cabe na regra' : '';
  const units = [...foesOf(actor), ...partyOf(actor)];
  const pick = async (n, list, first) => {
    const read = (v) => {
      const spell = list.find((i) => i.id === v.f);
      const { rule, max } = targetRule(spell);
      const targets = rule === 'self' ? [actor] : units.filter((a) => v.a.includes(a.uuid));
      return { spell, targets, max: rule === 'self' ? 1 : max || Infinity, price: priceOf(spell, targets.length) };
    };
    const got = await ask({
      title: `${item.name}: ${n} feitiço`, ok: first ? 'Conjurar os dois' : 'Continuar', width: 620,
      text: first ? `No máximo metade do custo de ${first.spell.name}, que é ${first.price} PM.` : 'Dois feitiços numa ação. O segundo custa no máximo metade do primeiro.',
      fields: [
        { name: 'f', label: 'Feitiço', value: list[0].id, options: list.map((i) => [i.id, `${i.name} (${priceOf(i, 1)} PM${costOf(i)?.perTarget ? ' por alvo' : ''})`]) },
        { name: 'a', label: 'Alvos', multi: 99, value: [], options: units.map((a) => [a.uuid, a.name]) },
      ],
      preview: (v) => {
        const { spell, targets, max, price } = read(v);
        const spend = first ? bimagusCost(first.price, price) : bimagusCost(price, 0);
        const stop = !targets.length ? 'Marque o alvo.' : targets.length > max ? `No máximo ${max} ${max === 1 ? 'alvo' : 'alvos'}.`
          : first && price > first.price / 2 ? `${spell.name} custa ${price} PM: passa da metade do primeiro.` : spend === null ? 'Os dois juntos passam do limite.' : spend > mp ? 'PM insuficiente.' : '';
        const self = targetRule(spell).rule === 'self' ? '<p>O efeito cai em quem usa.</p>' : '';
        return { html: `${self}<p>${stop ? `<b>${stop}</b>` : first ? `<b>Gasta ${spend} PM</b> pelos dois.` : `${spell.name}: ${price} PM.`}</p>`, ok: !stop };
      },
    });
    return got ? read(got) : null;
  };
  return {
    cost: '20 a 50 PM', dim: !!why, target: NONE, summary: why || 'Dois feitiços na mesma ação, sem pagar os PM deles',
    ask: async () => {
      if (why) return void ui.notifications.warn(`${item.name}: ${why.toLowerCase()}.`);
      const one = await pick('primeiro', all.filter((a) => all.some((b) => bimagusCost(priceOf(a, 1), priceOf(b, 1)) !== null)), null);
      if (!one) return null;
      const rest = all.filter((b) => bimagusCost(one.price, priceOf(b, 1)) !== null);
      if (!rest.length) return void ui.notifications.warn(`${item.name}: nenhum segundo feitiço cabe com ${one.spell.name}.`);
      const two = await pick('segundo', rest, one);
      if (!two) return null;
      const amount = bimagusCost(one.price, two.price);
      const run = async () => {
        doubled.set(actor.uuid, turnKey(game.combat));
        await post({ actor, item, targets: [], skill: true, cost: { resource: 'mp', amount }, text: `<p>${esc(actor.name)} conjura ${esc(one.spell.name)} e ${esc(two.spell.name)}.</p>` });
        for (const { spell, targets } of [one, two]) {
          await withRoll(actor, { label: item.name, free: true }, () => useItem(actor, spell, targets));
          afterCast(actor, spell, targets);
          afterHaste(actor, spell, targets);
        }
      };
      return { target: NONE, cost: `${amount} PM`, run };
    },
  };
}

/** Linha do Bimago e do Corte Triplo em HABILIDADE. */
export function masteryOf(actor, item) {
  if (item.type !== 'heroic' && item.type !== 'skill') return null;
  if (item === tripleOf(actor)) {
    const { arms, why } = trioOf(actor);
    return { target: NONE, dim: !arms, summary: why ?? 'Um ataque com cada arma', run: () => (arms ? tripleSlash(actor, item, arms) : ui.notifications.warn(`${item.name}: ${why}`)) };
  }
  return item === has(actor, 'bimagus', 'bimago|bimagus') ? bimagus(actor, item) : null;
}

/* ------------------------------------------------------------------ Varredura Rápida */

/** Antes de Estudar: um alvo, ou todos os inimigos com um teste só. */
export function studyChoice(actor) {
  const skill = game.combat?.started && has(actor, 'quick-scan', 'varredura rápida|quick scan');
  const foes = skill ? foesOf(actor) : [];
  if (foes.length < 2) return null;
  return async () => {
    const got = await ask({ title: 'Estudar', fields: [{ name: 'modo', label: 'Quem estudar', value: 'todos', options: [['todos', `${skill.name}: todos os inimigos`], ['um', 'Uma criatura']] }], preview: (v) => ({ html: `<p>${v.modo === 'todos' ? 'Um teste só, com o resultado aplicado a cada inimigo.' : 'O alvo vem na próxima tela.'}</p>`, ok: true }) });
    if (!got) return null;
    return got.modo === 'todos' ? { target: NONE, fixed: foes } : {};
  };
}

/* ------------------------------------------------------------------ Dosagem Precisa */

const caps = new Map(); // ator e recurso → { limit, at } enquanto a cura entra
const dosed = (request) => {
  const item = request.sourceInfo?.itemUuid ? fromUuidSync(request.sourceInfo.itemUuid) : null;
  const made = item?.type === 'spell' || isFeature(item, 'alchemy') || isFeature(item, 'cookbook') || isFeature(item, 'ingredient')
    || (item?.type === 'consumable' && (item.system?.category?.value ?? item.system?.category ?? 'potion') === 'potion');
  return made && !!item.actor && !!has(item.actor, 'skillful-dosage', 'dosagem precisa|skillful dosage');
};
/** Esta cura passa do máximo? Também evita que a cura comum derrube quem já está acima dele. */
export function overflow(request) {
  const kind = request.resourceType;
  if (!['hp', 'mp'].includes(kind) || !(request.amount > 0)) return false;
  const extra = dosed(request);
  let any = extra;
  for (const a of request.targets ?? []) {
    const { value, max } = a.system?.resources?.[kind] ?? {};
    const above = num(value) > num(max);
    any ||= above;
    if (extra || above) caps.set(`${a.uuid} ${kind}`, { limit: Math.max(num(value), extra ? Math.floor(num(max) * 1.5) : num(max)), at: Date.now() });
  }
  return any;
}
export function capUpdate(actor, change) {
  for (const kind of ['hp', 'mp']) {
    const cap = caps.get(`${actor.uuid} ${kind}`);
    const next = change?.system?.resources?.[kind];
    if (!cap || next?.value === undefined) continue;
    caps.delete(`${actor.uuid} ${kind}`);
    if (Date.now() - cap.at < 2000 && next.value > cap.limit) next.value = cap.limit;
  }
}
async function settleOverflow(combat) {
  const all = members(combat).map((c) => c.actor);
  if (!all.some((a) => has(a, 'skillful-dosage', 'dosagem precisa|skillful dosage'))) return;
  for (const a of new Set(all)) {
    const change = {};
    for (const kind of ['hp', 'mp']) { const r = a.system?.resources?.[kind]; if (num(r?.value) > num(r?.max)) change[`system.resources.${kind}.value`] = num(r.max); }
    if (Object.keys(change).length) await a.update(change);
  }
}

/* ------------------------------------------------------------------ Anomalia */

/** Imune ou Absorve vira Vulnerável uma vez, e o feitiço acaba. */
export function anomaly(ctx) {
  const effect = Array.from(ctx.actor?.effects ?? []).find((e) => !e.disabled && e.system?.fuid === 'pfu-anomaly');
  const own = ctx.actor?.system?.affinities?.[ctx.damageType]?.current;
  if (!effect || !(ctx.affinity >= 2 || own >= 2)) return;
  ctx.affinity = -1;
  ctx.affinityMessage = 'FU.ChatApplyDamageVulnerable';
  ctx.modifiers.set('affinity', 2);
  effect.delete().catch((err) => fail('Anomalia', err));
}

/* ------------------------------------------------------------------ ligar */

export function initMastery() {
  Hooks.on('projectfu.pipelines.damage.preCalculate', anomaly);
  Hooks.on('projectfu.processCheck', (check, actor, item, register) => { if (check.additionalData?.oscBreak) register(() => redouble(check), 9500); });
  Hooks.on('projectfu.events.combat', (event, register) => { if (event.type === 'FU.EndOfTurn' && event.actor) register(() => breakLate(event.actor)); });
  Hooks.on('createChatMessage', (msg) => {
    if (!isActiveGM()) return;
    const hit = landed(msg);
    if (hit?.check.additionalData?.oscBreak) breakWeapon(hit.check).catch((err) => fail(RACHA, err));
  });
  Hooks.on('preUpdateItem', (item, change) => {
    if (change.system?.activeForm === undefined || !lockOf(item)) return;
    ui.notifications.warn(`${item.name} não muda de forma até o fim da cena.`);
    return false;
  });
  Hooks.on('preUpdateActor', (actor, change) => {
    capUpdate(actor, change);
    const stuck = Object.values(change.system?.equipped ?? {}).map((id) => itemOf(actor, id)).find((i) => lockOf(i)?.bag);
    if (!stuck) return;
    ui.notifications.warn(`${stuck.name} fica na mochila até o fim da cena.`);
    return false;
  });
  Hooks.on('deleteCombat', (combat) => { if (isActiveGM()) settleOverflow(combat).catch((err) => fail('Dosagem Precisa', err)); });
  const config = game.projectfu?.CheckConfiguration;
  try {
    const proto = Object.getPrototypeOf(config.configure({ additionalData: {}, modifiers: [] }));
    wrap('fu.updateTargetResults', proto, 'updateTargetResults', (original) => function (...args) {
      redouble(this.check);
      return original.apply(this, args);
    });
  } catch (err) {
    missing('fu.updateTargetResults', String(err?.message ?? err));
  }
  load('pipelines/resource-pipeline').then(({ ResourceRequest }) => patchRequest(ResourceRequest)).catch((err) => missing('fu.uncapped', String(err?.message ?? err)));
}

/** `uncapped` é um campo simples do ProjectFU: aqui a resposta também olha de quem é a cura. */
export function patchRequest(cls) {
  if (!cls?.prototype || Object.hasOwn(cls.prototype, 'uncapped')) return;
  Object.defineProperty(cls.prototype, 'uncapped', { configurable: true, get() { return this._oscUncapped === true || overflow(this); }, set(v) { this._oscUncapped = v; } });
}
