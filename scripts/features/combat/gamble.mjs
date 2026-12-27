/**
 * Apostar (Gamble), LB p.192: primeiro o gasto e os dados de Vontade, depois o dado escolhido e só então os alvos.
 *
 * O ProjectFU não automatiza o feitiço: mostra o texto e cobra 10 PM. Aqui a rolagem vem antes da mira, e a mensagem
 * de sempre do sistema sai com o custo, o efeito e os alvos certos, para o painel de resultado aplicar.
 */
import { outOfFight } from '../../state/combat.mjs';
import { turnKey } from '../../fu.mjs';
import { esc, num } from '../../util.mjs';
import { Janela } from '../leque/janela.mjs';

const FU = 'projectfu';
/** O tipo do dano sai em 1d6, nesta ordem. */
const TYPES = [['air', 'ar'], ['bolt', 'raio'], ['dark', 'trevas'], ['earth', 'terra'], ['fire', 'fogo'], ['poison', 'veneno']];
const ALL = { rule: 'all' };

export function isGamble(item) {
  return item?.type === 'spell' && (item.system?.fuid === 'gamble' || /^(gamble|apostar)$/i.test(item.name?.trim() ?? ''));
}

/** O que cada número faz. */
export function outcome(face) {
  if (face <= 1) return { kind: 'half', target: { rule: 'self' }, text: 'Você perde metade dos PV e metade dos PM atuais.' };
  if (face <= 3) return { kind: 'status', status: 'poisoned', target: ALL, text: 'Todas as criaturas na cena, incluindo você, ficam envenenadas.' };
  if (face <= 6) return { kind: 'status', status: 'slow', target: ALL, text: 'Todas as criaturas na cena, incluindo você, ficam lentas.' };
  if (face <= 8) return { kind: 'heal', target: { rule: 'multiple', max: 3 }, text: 'Até três criaturas recuperam 50 PV e todas as condições.' };
  return { kind: 'damage', target: { rule: 'special', max: 0 }, text: 'Quantas criaturas você quiser sofrem 30 de dano. O tipo sai em 1d6.' };
}

const mpOf = (actor) => num(actor.system?.resources?.mp?.value);

/** Uma aposta rolada vale até ser lançada: fechar a janela ou voltar da mira não dá outra rolagem no mesmo turno. */
const rolled = new Map();
const slot = (combat, actor, item) => `${combat?.id}|${actor.uuid}|${item.id}`;
function pendingBet(combat, actor, item) {
  const bet = rolled.get(slot(combat, actor, item));
  return bet?.turn === turnKey(combat) ? bet : null;
}

async function askSpend(actor, item) {
  const die = num(actor.system?.attributes?.wlp?.current);
  const mp = mpOf(actor);
  if (mp < 10) {
    ui.notifications.warn(`${item.name} precisa de pelo menos 10 PM.`);
    return 0;
  }
  const button = (n) => ({ action: `d${n}`, label: `${n * 10} PM · ${n}d${die}`, default: n === 1, callback: () => n });
  const res = await Janela.wait({
    window: { title: item.name },
    content: `<p>Quantos PM ${esc(actor.name)} aposta? Cada 10 PM rolam um dado de Vontade (d${die}), e um dos resultados vale.</p>`,
    buttons: [button(1), ...(mp >= 20 ? [button(2)] : []), { action: 'cancel', label: 'Voltar', callback: () => 0 }],
    rejectClose: false,
  });
  return num(res);
}

async function askFace(item, faces) {
  if (new Set(faces).size === 1) return faces[0];
  const res = await Janela.wait({
    window: { title: `${item.name}: escolha um dado` },
    content: `<ul>${faces.map((f) => `<li><b>${f}</b>: ${outcome(f).text}</li>`).join('')}</ul>`,
    buttons: faces.map((f, i) => ({ action: `f${i}`, label: `Usar o ${f}`, default: i === 0, callback: () => f })),
    rejectClose: false,
  });
  return num(res);
}

/**
 * Aposta, rola e escolhe o dado.
 * @returns {Promise<{ faces: number[], face: number, target: object, text: string, kind: string, status?: string } | null>}
 */
export async function bet(combat, actor, item) {
  let current = pendingBet(combat, actor, item);
  if (!current) {
    const turn = turnKey(combat);
    const dice = await askSpend(actor, item);
    if (!dice || turnKey(combat) !== turn) return null;
    const roll = await new Roll(`${dice}d${num(actor.system.attributes.wlp.current)}`).evaluate();
    current = { turn, faces: roll.dice[0].results.map((r) => r.result) };
    rolled.set(slot(combat, actor, item), current);
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: `${esc(item.name)}: ${dice * 10} PM. ${dice > 1 ? 'Vale um dos dados, não a soma.' : ''}`,
    });
  }
  const face = await askFace(item, current.faces);
  return face ? { faces: current.faces, face, ...outcome(face) } : null;
}

/** Quem é atingido sem escolha: só o próprio, ou todos de pé que ainda não têm a condição (o botão do sistema a tiraria). */
export function fixedTargets(combat, actor, plan) {
  if (plan.target.rule === 'self') return [actor];
  if (plan.target !== ALL) return null;
  const all = Array.from(combat.combatants).filter((c) => c.actor && !c.hidden && !outOfFight(c)).map((c) => c.actor);
  return [...new Map(all.map((a) => [a.uuid, a])).values()].filter((a) => !a.statuses?.has(plan.status));
}

let casting = null; // { item, plan } só enquanto o sistema monta a mensagem desta aposta

/** Lança pelo caminho normal do sistema; os ganchos abaixo completam a mensagem. */
export async function cast(combat, actor, item, plan, use) {
  rolled.delete(slot(combat, actor, item));
  if (plan.kind === 'damage') {
    const roll = await new Roll('1d6').evaluate();
    const [type, name] = TYPES[roll.total - 1];
    plan = { ...plan, type, text: `30 de dano de ${name} em cada alvo.` };
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${esc(item.name)}: dano de ${name}` });
  }
  const mine = (casting = { item: item.uuid, plan });
  try {
    await use();
  } finally {
    if (casting === mine) casting = null;
  }
}

const planFor = (item) => (casting && item?.uuid === casting.item ? casting.plan : null);

/** Custo e efeito do dado escolhido, no formato do ProjectFU. */
function configure(check, actor, plan) {
  const config = game.projectfu.CheckConfiguration.configure(check);
  // o sistema já calculou o custo de um dado, com os descontos da ficha
  const spent = num(config.getExpense()?.total) + 10 * (plan.faces.length - 1);
  config.setExpense('mp', spent);
  if (plan.kind === 'half') {
    const hp = Math.floor(num(actor.system.resources.hp.value) / 2);
    if (hp) config.setResource('hp', -hp);
    plan.mpLoss = Math.floor(Math.max(0, mpOf(actor) - spent) / 2);
  }
  if (plan.kind === 'heal') config.setResource('hp', 50);
  if (plan.kind === 'status') config.setEffects({ entries: [plan.status], prompt: false, duration: { event: '', tracking: '' } });
  if (plan.kind === 'damage') {
    check.additionalData.hasDamage = true;
    config.setDamage(plan.type, 30)
      .addDamageBonusIfDefined('FU.DamageBonusTypeSpell', actor.system.bonuses?.damage?.spell)
      .addTraits(plan.type, 'damage');
  }
}

/** Mesmo formato dos campos dos botões do ProjectFU (StringUtils.toBase64). */
const pack = (value) => btoa(String.fromCodePoint(...new TextEncoder().encode(JSON.stringify(value))));
export const button = (action, uuid, fields, label, name = '') =>
  `<div class="pfu-tags flexrow">${name && `<span>${esc(name)}</span>`}<a data-action="${action}" data-id="${esc(uuid)}" data-fields="${pack(fields)}" data-tooltip="${esc(label)}"><span class="fu-tag button flex-group-center">${esc(label)}</span></a></div>`;

/** O dado que valeu e o que o sistema não põe sozinho na mensagem: perder PM e curar condições. */
function describe(data, check, actor, item, flags, plan) {
  const sourceInfo = { name: item.name, actorUuid: actor.uuid, itemUuid: item.uuid };
  const own = (flags[FU] ??= {});
  const extra = [];
  if (plan.mpLoss) {
    own.ResourceLoss = true;
    extra.push(button('updateResource', actor.uuid, { sourceInfo, type: 'mp', amount: -plan.mpLoss }, `Perder ${plan.mpLoss} PM`));
  }
  if (plan.kind === 'heal') {
    own.Effects = true;
    for (const t of check.additionalData.targets ?? []) extra.push(button('clearEffect', t.uuid, { sourceInfo }, 'Curar condições', t.name));
  }
  data.sections.push({ order: -1500, content: `<p><b>Dado escolhido: ${plan.face}.</b> ${esc(plan.text)}</p>` });
  if (extra.length) data.sections.push({ order: 2100, content: extra.join('') });
}

export function initGamble() {
  Hooks.on(`${FU}.processCheck`, (check, actor, item) => {
    const plan = planFor(item);
    if (plan) configure(check, actor, plan);
  });
  Hooks.on(`${FU}.renderCheck`, (data, check, actor, item, flags) => {
    const plan = planFor(item);
    if (plan) describe(data, check, actor, item, flags, plan);
  });
  Hooks.on('deleteCombat', () => rolled.clear());
}
