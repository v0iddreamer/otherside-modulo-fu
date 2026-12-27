/**
 * Base das características de classe (versos, culinária, dons, danças e as outras): achar na ficha, perguntar na janela
 * da mesa e mandar ao chat pelas rotinas do ProjectFU, com os alvos escolhidos na HUD. Quem aplica é o painel (rows.mjs).
 */
import { MODULE_ID, esc, num } from '../../util.mjs';
import { isHero, members, outOfFight, turnKey } from '../../state/combat.mjs';
import { DMG_TYPES_PT as DMG, HAZARD_STATUS as COND, res, skillNamed, targetData } from '../../fu.mjs';
import { Janela } from '../leque/janela.mjs';

export const SYS = 'projectfu';
export const load = (path) => import(foundry.utils.getRoute(`systems/${SYS}/module/${path}.mjs`));

export { DMG, COND };
export const ATTR = { dex: 'Destreza', ins: 'Astúcia', mig: 'Vigor', wlp: 'Vontade' };
export const RES = { hp: 'PV', mp: 'PM', ip: 'PI', fp: 'PF' };

/* ------------------------------------------------------------------ ficha */

export const dataOf = (item) => item?.system?.data ?? {};
const typeOf = (item) => String(dataOf(item).type ?? item?.system?.featureType ?? '').split('.').pop();
export const isFeature = (item, type) => item?.type === 'classFeature' && typeOf(item) === type;
export const featuresOf = (actor, type) => Array.from(actor?.itemTypes?.classFeature ?? []).filter((i) => isFeature(i, type));
/** Uma habilidade da ficha pelo código do sistema ou por um dos nomes. */
export const has = (actor, fuid, names = '') => skillNamed(actor, fuid, new RegExp(`^(${names || fuid.replace(/-/g, ' ')})$`, 'i'));
export const levelOf = (skill) => Math.max(0, num(skill?.system?.level?.value));
/** Seções cheias de um relógio da ficha (Relógio Mental, jardim). null: a ficha não tem. */
export const clockOf = (actor, id) => actor?.resolveProgress?.(id) ?? null;
/** Nível 20 e 40 (ou 30, em sementes e receitas) mudam os números. */
export const step = (actor, a, b, c) => { const n = num(actor?.system?.level?.value); return n >= 40 ? c : n >= 20 ? b : a; };
/** Quanto o personagem tem, como a mesa lê. */
export const have = (actor, kind) => { const r = res(actor); return kind === 'fp' ? num(r.fp) : num(r[kind]?.value); };

/** O que só vale uma vez por turno ou por cena fica anotado na ficha: vale em todos os computadores e depois de recarregar. */
const sceneKey = () => (game.combat?.started ? game.combat.id : null);
export const usedNow = (actor, what, per = 'turn') => { const key = per === 'turn' ? turnKey(game.combat) : sceneKey(); return !!key && actor.getFlag?.(MODULE_ID, `once-${what}`) === key; };
export async function markUsed(actor, what, per = 'turn') {
  const key = per === 'turn' ? turnKey(game.combat) : sceneKey();
  if (key) await actor.setFlag(MODULE_ID, `once-${what}`, key);
}

/* ------------------------------------------------------------------ mesa */

const units = () => members(game.combat).filter((c) => !c.hidden && !outOfFight(c));
const sideOf = (actor) => {
  const c = members(game.combat).find((x) => x.actor.uuid === actor.uuid);
  return c ? isHero(c) : actor.type === 'character';
};
export const alliesOf = (actor) => units().filter((c) => c.actor.uuid !== actor.uuid && isHero(c) === sideOf(actor)).map((c) => c.actor);
export const foesOf = (actor) => units().filter((c) => isHero(c) !== sideOf(actor)).map((c) => c.actor);
export const partyOf = (actor) => [actor, ...alliesOf(actor)];

/* ------------------------------------------------------------------ perguntas */

/** Janelas próprias que extra.mjs abre para outra pessoa, pelo nome em `kind`. */
export const windows = {};

const plain = (html) => { const t = document.createElement('template'); t.innerHTML = String(html ?? ''); return t.content.textContent.replace(/\s+/g, ' ').trim(); };
export { plain };

function chips({ name, label, options, value, multi }) {
  const on = new Set([value].flat().filter((v) => v !== undefined && v !== null).map(String));
  const one = ([v, text, off]) => `<label class="j-op"><input type="${multi ? 'checkbox' : 'radio'}" name="${esc(name)}" value="${esc(v)}"${on.has(String(v)) ? ' checked' : ''}${off ? ' disabled' : ''}><span>${esc(text)}</span></label>`;
  return `<fieldset class="osc-cl-campo"><legend>${esc(label)}</legend><div class="j-ops">${options.map(one).join('')}</div></fieldset>`;
}

function read(root, fields) {
  const out = {};
  for (const f of fields) {
    const list = [...root.querySelectorAll(`input[name="${f.name}"]:checked`)].map((i) => i.value);
    out[f.name] = f.multi ? list : list[0] ?? null;
  }
  return out;
}

/**
 * Uma janela com fichas para marcar. `preview(valores)` devolve { html, ok } e muda a cada clique.
 * Campo: { name, label, options: [[valor, texto, desligado]], value, multi: máximo de marcas }.
 * @returns {Promise<object | null>} null: voltou sem escolher.
 */
export async function ask({ title, text = '', fields, preview = null, ok = 'Continuar', cancel = 'Voltar', width = 520 }) {
  const update = (root) => {
    for (const f of fields.filter((x) => x.multi)) {
      const all = [...root.querySelectorAll(`input[name="${f.name}"]`)];
      const full = all.filter((i) => i.checked).length >= f.multi;
      f.options.forEach(([, , off], i) => { all[i].disabled = !!off || (full && !all[i].checked); });
    }
    const got = preview?.(read(root, fields)) ?? { html: '', ok: true };
    const box = root.querySelector('.osc-cl-previa');
    if (box) box.innerHTML = got.html;
    const go = root.querySelector('button[data-action="ok"]');
    if (go) go.disabled = got.ok === false;
  };
  return Janela.wait({
    window: { title },
    position: { width },
    content: `<div class="osc-cl">${text ? `<p>${esc(text)}</p>` : ''}${fields.map(chips).join('')}${preview ? '<div class="osc-cl-previa" aria-live="polite"></div>' : ''}</div>`,
    render: (event, dialog) => {
      const root = (dialog ?? event?.target)?.element;
      if (!root?.addEventListener) return;
      root.addEventListener('change', () => update(root));
      update(root);
    },
    buttons: [
      { action: 'ok', label: ok, default: true, callback: (event, button, dialog) => read(dialog?.element ?? button.closest('dialog, .application'), fields) },
      { action: 'cancel', label: cancel, callback: () => null },
    ],
    rejectClose: false,
  }).then((v) => (v && typeof v === 'object' ? v : null));
}

/* ------------------------------------------------------------------ texto do sistema */

/** Trocas de `&amp;` não mudam a conta; o texto do sistema às vezes vem escapado. */
export const raw = (html) => String(html ?? '').replace(/&amp;/g, '&');
const LINK = '@[A-Z]+\\[(?:[^\\[\\]]|\\[[^\\]]*\\])*\\](?:\\{[^}]*\\})?';
const LIST = new RegExp(`${LINK}(?:(?:\\s|,|<[^>]+>|\\bor\\b|\\bou\\b)+${LINK})*`, 'g');

/** Numa lista de links ("A, B ou C"), deixa só os que servem. Se nenhum servir, a lista fica como está. */
export function keepLinks(text, keep) {
  return raw(text).replace(LIST, (run) => {
    const all = run.match(new RegExp(LINK, 'g'));
    const good = all.filter(keep);
    return good.length && good.length < all.length ? good.join(' ') : run;
  });
}

/** Tira do texto as linhas que o painel já resolve sozinho: o custo e o relógio. */
export function dropLines(text, lead) {
  return raw(text).split(/(<br\s*\/?>|<\/?p[^>]*>)/i).filter((part) => !lead.test(plain(part))).join('');
}
export const SPEND_LINE = /^(you spend|progress|resource|voc[êe] (gasta|paga)|progresso|recurso)\s*:/i;

/** Condições que o texto diz para curar, sem ter link para isso. */
export function curesIn(text) {
  const words = plain(raw(text).replace(new RegExp(LINK, 'g'), ' '));
  const at = words.match(/(?:recovers? from|heals? from|recupera(?:m)?(?:-se)? d|(?:se )?cura(?:m)? d)([^.]*)/i)?.[1];
  if (!at) return null;
  if (/\ball\b|\btod[ao]s\b/i.test(at)) return Object.keys(COND);
  const pt = { dazed: /dazed|atordoad/i, shaken: /shaken|abalad/i, slow: /slow|lent/i, weak: /weak|frac/i, enraged: /enraged|enfurecid|furios/i, poisoned: /poisoned|envenenad/i };
  const found = Object.keys(pt).filter((k) => pt[k].test(at));
  return found.length ? found : null;
}

/** Conta simples de um código do sistema ("40+(10*floor($cl/30))"), só para a prévia. null: depende de mais coisa. */
export function amount(actor, expression) {
  let s = raw(expression).replace(/\$cl\b/g, num(actor?.system?.level?.value))
    .replace(/\$(dex|ins|mig|wlp)\b/g, (_, k) => num(actor?.system?.attributes?.[k]?.current))
    .replace(/&step\(([^,()]+),([^,()]+),([^,()]+)\)/g, (_, a, b, c) => step(actor, a, b, c)).replace(/\s+/g, '');
  const number = '(-?\\d+(?:\\.\\d+)?)';
  const does = { '*': (a, b) => a * b, '/': (a, b) => a / b, '+': (a, b) => a + b, '-': (a, b) => a - b };
  const flat = (text) => {
    let out = text;
    for (const ops of ['*/', '+\\-']) {
      const one = new RegExp(`^(.*?)(?<![\\d.])${number}([${ops}])${number}`);
      for (let m = out.match(one); m; m = out.match(one)) out = m[1] + does[m[3]](Number(m[2]), Number(m[4])) + out.slice(m[0].length);
    }
    return out;
  };
  for (let m = s.match(/(floor)?\(([^()]*)\)/); m; m = s.match(/(floor)?\(([^()]*)\)/)) {
    const v = Number(flat(m[2]));
    if (!Number.isFinite(v)) return null;
    s = s.replace(m[0], m[1] ? Math.floor(v) : v);
  }
  const v = Number(flat(s));
  return s && Number.isFinite(v) ? Math.floor(v) : null;
}

/** O texto da ficha sem códigos, com os números já contados para este personagem. */
export function said(actor, text) {
  return plain(raw(text).replace(new RegExp(LINK, 'g'), (link) => {
    const [, kind, args, label] = link.match(/^@([A-Z]+)\[(.*)\](?:\{([^}]*)\})?$/) ?? [];
    const [, value, type] = args?.trim().match(/^(.*)\s+(\w+)$/) ?? [];
    const n = ['GAIN', 'HEAL', 'LOSS', 'DMG'].includes(kind) ? amount(actor, value) : null;
    if (n !== null) return kind === 'DMG' ? `${n} de dano ${type === 'physical' ? 'físico' : `de ${DMG[type] ?? type}`}` : `${n} ${RES[type] ?? type}`;
    return label ?? COND[args?.trim()] ?? '';
  })).replace(/\s+([.,;])/g, '$1').replace(/[:,\s]+$/, '.');
}

/* ------------------------------------------------------------------ mandar ao chat */

/** Dados que o painel usa: quem recebe, o que curar, custos a mais. Vão na própria mensagem, para todos os computadores. */
let waiting = null;
export async function withFeature(item, feature, fn) {
  const mine = (waiting = { item: item.uuid, feature });
  try {
    return await fn();
  } finally {
    if (waiting === mine) waiting = null;
  }
}

export function initFeatureFlags() {
  Hooks.on('preCreateChatMessage', (msg) => {
    if (!waiting || msg.flags?.[SYS]?.Item !== waiting.item) return;
    msg.updateSource({ flags: { [MODULE_ID]: { feature: waiting.feature } } });
    waiting = null;
  });
}

export const feature = (actor, targets = [], more = {}) => ({ actor: actor.uuid, targets: targets.map((a) => a.uuid), ...more });

/**
 * Mensagem de uma característica montada aqui, com as mesmas peças do ProjectFU: assim custo, bônus e outras
 * habilidades que reagem ao uso continuam valendo.
 * cost: { resource, amount }; trait: palavra do sistema (verse, gift…); tags: textos curtos.
 */
export async function post({ actor, item, text, tags = [], cost = null, trait = null, targets = [], data = {}, flavor = item, rolls = null, skill = false }) {
  const [{ FUChatBuilder }, { CommonSections }, { CommonEvents }, { ResourcePipeline }] = await Promise.all([
    load('helpers/chat-builder'), load('checks/common-sections'), load('checks/common-events'), load('pipelines/resource-pipeline')]);
  const flags = {
    [SYS]: { Item: item.uuid, Source: { name: item.name, actorUuid: actor.uuid, itemUuid: item.uuid } },
    [MODULE_ID]: { feature: feature(actor, targets, data) },
  };
  const aimed = targets.map(targetData);
  const render = { sections: [], postRenderActions: [], tags: tags.filter(Boolean).map((tag) => ({ tag })) };
  CommonSections.itemFlavor(render.sections, flavor);
  CommonSections.description(render.sections, text);
  if (cost?.amount) {
    const expense = await ResourcePipeline.calculateExpense({ perTarget: false, ...cost, amount: String(cost.amount) }, actor, item, aimed);
    if (trait) expense.traits.push(trait);
    await CommonEvents.calculateExpense(actor, item, aimed, expense);
    CommonSections.expense(render, actor, item, aimed, flags, expense);
  }
  if (trait) await CommonEvents.feature(actor, item, [trait], aimed, render);
  if (skill) render.postRenderActions.push(() => CommonEvents.skill(actor, item, aimed));
  const builder = new FUChatBuilder(actor, item).withFlags(flags).withData(render);
  if (rolls) builder.withRolls(rolls);
  await builder.create();
}
