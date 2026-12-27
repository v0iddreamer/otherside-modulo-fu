/**
 * Ação a mais, fora da lista do turno: o ataque que o Comandante dá a um aliado, a Aceleração, o Contra-ataque e as
 * outras. A janela abre no computador de quem joga com o personagem (ou no do mestre, se não houver jogador conectado),
 * já com as armas, os feitiços e os alvos que a regra deixa, e a rolagem sai com os bônus dela.
 *
 * Pedido (só texto e números, porque viaja pelo canal do módulo):
 *   actor, name        quem age e por qual poder
 *   kind               outra janela no lugar desta (`others.mjs` registra a da semente em `windows`)
 *   attack             { reach, categories, ids } das armas que servem; {} para todas; ausente, sem ataque
 *   spell              { max, offensive } do feitiço; ausente, sem feitiço
 *   actions            ações do sistema que também servem: 'hinder', 'objective'
 *   foes               uuids: os únicos alvos possíveis
 *   single             um alvo só, mesmo com arma de vários alvos
 *   hrZero, keepHr     Resultado Alto em 0; categoria de arma que não perde o Resultado Alto
 *   bonus              soma no teste
 *   effect             efeito do sistema que vale só durante a ação (o bônus de Alta Velocidade, lido por Caçador Silencioso)
 *   cost               { item, resource, amount }: pago ao confirmar
 *   mark               uuid do efeito que conta os usos (Aceleração)
 */
import { MODULE_ID, esc, num, streamOn, streamUserId } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { attacksOf, basicAction, canAfford, costOf, isOffensive, reachOf, spellsOf, targetRule, useItem, weaponTargets } from '../../fu.mjs';
import { checkOf } from '../combat/hits.mjs';
import { ask, dataOf, foesOf, has, partyOf, post, windows } from './base.mjs';
import { afflict } from '../forge/powers.mjs';
import { strike } from './free.mjs';
import { vehicleWeapons } from './others.mjs';

const actorAt = (uuid) => { const d = uuid ? fromUuidSync(uuid) : null; return d?.actor ?? d; };
const ACTIONS = { hinder: 'Ação de Atrapalhar', objective: 'Ação de Objetivo' };
export const categoryOf = (item) => item?.system?.category?.value ?? item?.system?.category ?? dataOf(item).category ?? '';
/** Corpo a corpo ou à distância, também para o módulo de arma de um veículo. */
export const rangeOf = (item) => reachOf(item) ?? dataOf(item).weaponType ?? '';

/* ------------------------------------------------------------------ ajustes de uma rolagem */

const primed = new Map(); // ator → ajustes enquanto a ação dele rola
/** Tudo o que este personagem rolar dentro de `fn` leva o bônus e o Resultado Alto em 0. data: marcas no teste; free: sem custo. */
export async function withRoll(actor, mods, fn) {
  primed.set(actor.uuid, mods);
  try {
    return await fn();
  } finally {
    if (primed.get(actor.uuid) === mods) primed.delete(actor.uuid);
  }
}

/* ------------------------------------------------------------------ o que serve */

export function weaponsFor(actor, { reach = null, categories = null, ids = null } = {}) {
  const list = [...attacksOf(actor), ...vehicleWeapons(actor).map((x) => x.item)];
  return list.filter((i) => (!reach || rangeOf(i) === reach) && (!categories || categories.includes(categoryOf(i))) && (!ids || ids.includes(i.id)));
}
/** Tem arma arcana nas mãos? Com Conjuração Maromba, a que usa Vigor também conta. */
export function arcaneArmed(actor) {
  const brawn = has(actor, 'fitcast', 'conjuração maromba|fitcast');
  const attrs = (i) => ['primary', 'secondary'].map((k) => i.system?.attributes?.[k]?.value);
  return weaponsFor(actor).some((i) => categoryOf(i) === 'arcane' || (brawn && attrs(i).includes('mig')));
}
const spellCost = (item) => num(costOf(item)?.amount);
export const spellsFor = (actor, { max = Infinity, offensive = false } = {}) => spellsOf(actor)
  .filter((i) => (costOf(i)?.resource ?? 'mp') === 'mp' && spellCost(i) <= max && canAfford(actor, i) && (!offensive || isOffensive(i)));

/** Quantos alvos cabem. O alvo a mais pago (Barragem) fica de fora: a janela só oferece o que a regra dá de graça. */
function limitOf(item, single) {
  if (single) return 1;
  if (['weapon', 'customWeapon'].includes(item.type)) return weaponTargets(item).free;
  const t = targetRule(item);
  return t.rule === 'self' ? 0 : t.max || Infinity;
}

/* ------------------------------------------------------------------ a janela */

const lastCheck = (actor, item) => Array.from(game.messages?.contents ?? game.messages ?? []).slice(-12).reverse().map(checkOf)
  .find((c) => c && c.actorUuid === actor.uuid && c.itemUuid === item.uuid) ?? null;

/** Um recado curto para a mesa toda, menos a transmissão: o chat fica recolhido no combate. */
export function tell(text) {
  ui.notifications.info(text);
  Bus.emit('aviso', { text });
}
const standing = (a) => num(a.system?.resources?.hp?.value) > 0;

let turn = Promise.resolve(); // uma janela por vez, na ordem em que chegaram
const queue = (g) => (turn = turn.then(() => (windows[g.kind] ?? act)(g)).catch((err) => fail(g.name, err)));

/** Abre a janela aqui e faz a ação. Devolve { item, targets, check }, ou null se a pessoa preferiu não usar. */
export async function act(g) {
  const actor = actorAt(g.actor);
  if (!actor) return null;
  const weapons = g.attack ? weaponsFor(actor, g.attack) : [];
  const spells = g.spell ? spellsFor(actor, g.spell) : [];
  const actions = g.actions ?? [];
  const options = [
    ...weapons.map((i) => [`w:${i.id}`, i.name]),
    ...spells.map((i) => [`s:${i.id}`, `${i.name} (${spellCost(i)} PM)`]),
    ...actions.map((k) => [`a:${k}`, ACTIONS[k]]),
  ];
  if (!options.length) return void ui.notifications.info(`${g.name}: ${actor.name} não tem arma equipada nem feitiço que sirva.`) ?? null;
  const find = (v) => { const [kind, id] = [v?.[0], v?.slice(2)]; return kind === 'w' ? weapons.find((i) => i.id === id) : kind === 's' ? spells.find((i) => i.id === id) : null; };
  const foes = g.foes?.map(actorAt).filter(Boolean) ?? foesOf(actor);
  const allies = g.foes || !spells.some((i) => !isOffensive(i)) ? [] : partyOf(actor);
  const units = [...foes, ...allies];
  const lone = g.foes && units.length === 1;
  const aimsAt = (v) => (lone ? units : units.filter((a) => v.alvo?.includes(a.uuid)));
  const notes = [g.bonus && `+${g.bonus} no teste`, g.hrZero && 'dano sem o Resultado Alto', g.cost && `custa ${g.cost.amount} ${g.cost.resource === 'ip' ? 'PI' : 'PM'}`].filter(Boolean).join(', ');
  const got = await ask({
    title: `${g.name}: ${actor.name}`, ok: 'Usar', cancel: 'Não usar', width: 600, text: `${g.text ?? 'Ação livre, agora.'}${notes ? ` (${notes})` : ''}`,
    fields: [
      { name: 'com', label: 'Com o quê', value: options[0][0], options },
      !lone && units.length && { name: 'alvo', label: 'Alvo', multi: 99, value: units.length === 1 ? [units[0].uuid] : [], options: units.map((a) => [a.uuid, a.name]) },
    ].filter(Boolean),
    preview: (v) => {
      const item = find(v.com);
      if (!item) return { html: lone ? '' : '<p>Esta ação não usa os alvos marcados.</p>', ok: true };
      const max = limitOf(item, g.single);
      const n = aimsAt(v).length;
      const stop = max && !n ? 'Marque o alvo.' : n > max && max ? `No máximo ${max} ${max === 1 ? 'alvo' : 'alvos'}.` : '';
      return { html: `<p>${stop ? `<b>${stop}</b>` : lone ? `Alvo: ${esc(units[0].name)}.` : max ? '' : 'O efeito cai em quem usa.'}</p>`, ok: !stop };
    },
  });
  if (!got) return null;
  if (!game.combat?.started) return void ui.notifications.warn(`${g.name}: o conflito já acabou.`) ?? null;
  const item = find(got.com);
  const targets = item ? (limitOf(item, g.single) ? aimsAt(got) : [actor]) : [];
  // alguém pode ter caído enquanto a janela estava aberta
  if (targets.length && !targets.some(standing)) return void ui.notifications.warn(`${g.name}: ${targets.map((a) => a.name).join(' e ')} já caiu.`) ?? null;
  if (g.cost) {
    const skill = fromUuidSync(g.cost.item);
    await post({ actor, item: skill, targets: [], text: `<p>${esc(g.text ?? skill.name)}</p>`, cost: { resource: g.cost.resource ?? 'mp', amount: g.cost.amount }, skill: true });
  }
  const mods = { label: g.name, bonus: num(g.bonus), hrZero: !!g.hrZero && !(g.keepHr && categoryOf(item) === g.keepHr) };
  if (g.effect) await afflict(actor, [g.effect], actor, fromUuidSync(g.cost.item));
  await withRoll(actor, mods, () => {
    if (!item) return basicAction(actor, got.com.slice(2));
    return item.type === 'spell' ? useItem(actor, item, targets) : strike(actor, item, targets);
  });
  if (g.effect) for (const e of Array.from(actor.effects ?? []).filter((x) => x.system?.fuid === g.effect)) await e.delete();
  if (item?.type === 'spell') afterHaste(actor, item, targets);
  if (g.mark) await spend(g.mark);
  return { item, targets, check: item ? lastCheck(actor, item) : null };
}

/** Manda a janela para quem joga com o personagem. Se for aqui mesmo, espera a resposta: uma janela por vez. */
export async function give(g) {
  const actor = actorAt(g.actor);
  if (!actor) return;
  const players = game.users.filter((u) => u.active && !u.isGM && u.id !== streamUserId() && actor.testUserPermission(u, 'OWNER'));
  const to = players.find((u) => u.character?.uuid === actor.uuid) ?? players[0] ?? game.users.activeGM ?? game.user;
  if (to.id === game.user.id) return void await queue(g);
  Bus.emit('extra', { to: to.id, grant: g });
  ui.notifications.info(`${g.name}: a escolha abriu para ${to.name}.`);
}

/* ------------------------------------------------------------------ Aceleração */

const haste = (actor) => Array.from(actor?.effects ?? []).find((e) => !e.disabled && e.flags?.[MODULE_ID]?.haste) ?? null;
const HASTE = /^(aceleração|acceleration)$/i;

async function spend(uuid) {
  const effect = fromUuidSync(uuid);
  const left = num(effect?.flags?.[MODULE_ID]?.haste) - 1;
  if (!effect) return;
  if (left > 0) await effect.update({ [`flags.${MODULE_ID}.haste`]: left });
  else await effect.delete();
}

async function hurry({ targets, by }) {
  for (const a of targets.map(actorAt).filter(Boolean)) {
    await haste(a)?.delete();
    await a.createEmbeddedDocuments('ActiveEffect', [{
      name: 'Aceleração', img: 'icons/svg/wing.svg', flags: { [MODULE_ID]: { haste: 2 }, projectfu: { Source: { name: 'Aceleração', actorUuid: by } } },
      system: { duration: { event: 'endOfScene', tracking: 'self', interval: 1, remaining: 1 } },
    }]);
  }
}

/** Depois de conjurar: quem recebeu Aceleração fica marcado para as duas ações do feitiço. */
export function afterHaste(actor, item, targets) {
  if (item.type !== 'spell' || !(item.system?.fuid === 'acceleration' || HASTE.test(String(item.name).trim())) || !targets?.length) return;
  const m = { targets: targets.map((a) => a.uuid), by: actor.uuid };
  if (isActiveGM()) hurry(m).catch((err) => fail('Aceleração', err));
  else if (game.users.activeGM) Bus.emit('haste', m);
  else ui.notifications.warn('A marca da Aceleração precisa do mestre conectado.');
}

export function initExtra() {
  Bus.on('extra', (m) => {
    if (m.to === game.user.id) queue(m.grant);
    else if (isActiveGM()) ui.notifications.info(`${actorAt(m.grant?.actor)?.name ?? 'Alguém'} está escolhendo: ${m.grant?.name}.`);
  });
  Bus.on('aviso', (m) => { if (!streamOn()) ui.notifications.info(String(m.text ?? '')); });
  Bus.on('haste', (m) => { if (isActiveGM()) hurry(m).catch((err) => fail('Aceleração', err)); });
  Hooks.on('projectfu.prepareCheck', (check, actor) => {
    const mods = primed.get(actor?.uuid);
    if (!mods) return;
    if (mods.bonus) check.modifiers.push({ label: mods.label, value: mods.bonus });
    if (mods.hrZero) check.additionalData.hrZero = true;
    if (mods.data) Object.assign(check.additionalData, mods.data);
  });
  Hooks.on('projectfu.events.calculateExpense', (event) => {
    if (primed.get(event.source?.actor?.uuid)?.free) event.expense.amount = 0;
  });
  Hooks.on('projectfu.events.combat', (event) => {
    // o turno não espera a resposta: a janela fica aberta para quem recebeu o feitiço
    const effect = event.type === 'FU.EndOfTurn' ? haste(event.actor) : null;
    if (effect) void give({ actor: event.actor.uuid, name: 'Aceleração', text: `Fim do seu turno: um ataque livre ou um feitiço de até 10 PM. Usos que restam: ${num(effect.flags[MODULE_ID].haste)}.`, attack: {}, spell: { max: 10 }, mark: effect.uuid });
  });
}
