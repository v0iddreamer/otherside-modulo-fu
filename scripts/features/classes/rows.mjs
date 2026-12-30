/**
 * Características de classe no painel de resultado. A mensagem já diz quem usou e quem foi escolhido (base.mjs), então
 * cada efeito do texto vira um botão que cai direto em quem recebe, sem perguntar de novo. Quando a regra manda escolher
 * ("um ou outro"), as opções aparecem juntas e só uma vale.
 * Quem aplica é sempre o mestre responsável: o Bardo cura o grupo e fere a criatura sem ser dono das fichas, e o que já
 * foi aplicado some do painel de todos.
 */
import { MODULE_ID, esc } from '../../util.mjs';
import { chatNodes } from '../../fu.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { amountOf, anchors, applyText, kindOf, linkKey, owner } from '../combat/chat-effects.mjs';
import { COND, DMG, RES } from './base.mjs';
import { resound } from './chanter.mjs';

const own = (msg) => msg?.flags?.[MODULE_ID] ?? {};
/** bare: só leva um custo a mais; os efeitos seguem pelo caminho comum. */
export const featureOf = (msg) => { const f = own(msg).feature; return f && !f.bare ? f : null; };
const actorAt = (uuid) => { const d = uuid ? fromUuidSync(uuid) : null; return d?.actor ?? d; };
const words = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Quem usou, se este usuário manda na ficha: vê o painel mesmo que outro tenha criado a mensagem. */
export const ownsFeature = (msg) => !!actorAt(featureOf(msg)?.actor)?.isOwner;

/* ------------------------------------------------------------------ ler o texto */

/** O texto antes do link na linha dele ("Você recupera:") e, entre um link e o próximo, o que está escrito. */
function lines(node) {
  const out = [];
  const mine = new Set(anchors(node).filter((a) => !owner(a)));
  if (!mine.size) return out;
  let line = null;
  const cut = () => { line = null; };
  const walk = (el) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) {
        if (!n.textContent.trim() && !line) continue;
        line ??= { lead: '', links: [] };
        const last = line.links.at(-1);
        if (last) last.after += n.textContent;
        else line.lead += n.textContent;
      } else if (mine.has(n)) {
        if (!line) line = { lead: '', links: [] };
        if (!line.links.length) out.push(line);
        line.links.push({ a: n, after: '' });
      } else if (n.nodeType === 1) {
        const block = /^(P|LI|DIV|FIELDSET|LEGEND|BR|HR|UL|OL|TABLE|TR|TD|DETAILS|SUMMARY|SECTION|HEADER|BLOCKQUOTE)$/.test(n.tagName);
        if (block) cut();
        walk(n);
        if (block) cut();
      }
    }
  };
  walk(node.querySelector('.message-content') ?? node);
  return out;
}

/** Links ligados por vírgula com um "ou" no meio são uma escolha só. */
function runs(links, together = false) {
  if (together) return links.length ? [links] : [];
  const out = [];
  let cur = [];
  links.forEach((l, i) => {
    cur.push(l);
    const last = i === links.length - 1;
    if (last || !/^[\s,;/]*(or|ou)?[\s,;/]*$/i.test(l.after)) { out.push(cur); cur = []; }
  });
  return out.flatMap((run) => (run.length > 1 && run.slice(0, -1).some((l) => /\b(or|ou)\b/i.test(l.after)) ? [run] : run.map((l) => [l])));
}

const YOU = /^\W*(you|voc[êe])\b/i;
const HURT = /suffer|sofre|attacker|enem|inimig/i;
function receiversOf(f, lead, kind) {
  if (f.only?.[kind]) return f.only[kind]; // cada efeito com o seu alvo
  if (kind === 'clock' || YOU.test(words(lead))) return f.self ?? [f.actor];
  return (HURT.test(lead) ? f.foes : f.allies) ?? f.targets ?? [];
}

const amounts = new Map(); // mensagem e link → valor contado
function labelOf(msg, a, kind, redraw) {
  const d = a.dataset;
  if (['gain', 'loss', 'damage'].includes(kind)) {
    const id = `${msg.id}|${linkKey(a)}`;
    let n = /^\d+$/.test(String(d.amount).trim()) ? Number(d.amount) : amounts.get(id);
    if (n === undefined) {
      amounts.set(id, null);
      amountOf(msg.id, a).then((v) => { amounts.set(id, v); redraw(); }).catch((err) => fail('valor do efeito', err));
    }
    n ??= '';
    if (kind === 'damage') return words(`${n} de dano${DMG[d.type] ? ` ${d.type === 'physical' ? 'físico' : `de ${DMG[d.type]}`}` : ''}`);
    return words(`${kind === 'gain' ? 'Recuperar' : 'Perder'} ${n} ${RES[d.type] ?? ''}`);
  }
  return COND[d.status] ?? words(a.textContent);
}

/** Linhas do painel para uma característica. `redraw` é chamado quando uma conta que faltava fica pronta. */
export function featureRows(msg, nodes = chatNodes(msg.id), redraw = () => {}) {
  const f = featureOf(msg);
  if (!f) return [];
  const done = own(msg).featureDone ?? [];
  const seen = new Set();
  const rows = [];
  // o nome inteiro: "maldição" não pode levar junto "maldição-expandida"
  const dropped = (a) => (f.drop ?? []).some((x) => new RegExp(`(^|[^\\w-])${x}($|[^\\w-])`).test(`${linkKey(a)} ${a.outerHTML}`));
  for (const line of nodes.flatMap(lines)) {
    for (const run of runs(line.links, f.together)) {
      const left = run.filter(({ a }) => !dropped(a));
      if (!left.length) continue;
      let options = left.map(({ a }) => ({ key: linkKey(a), kind: kindOf(a), status: a.dataset.status ?? null, label: labelOf(msg, a, kindOf(a), redraw) }));
      const key = options.map((o) => o.key).join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const to = receiversOf(f, line.lead, options[0].kind);
      // a regra manda escolher um só: uma opção por criatura
      if (f.pickOne && to.length > 1) options = options.flatMap((o) => to.map((u) => ({ ...o, to: [u], label: `${options.length > 1 ? `${o.label}: ` : ''}${actorAt(u)?.name ?? '?'}` })));
      rows.push({ key, feat: true, link: true, kind: options[0].kind, options, label: options[0].label, title: f.pickOne && to.length > 1 ? labelOf(msg, left[0].a, kindOf(left[0].a), redraw) : '', to });
    }
  }
  for (const c of f.cure ?? []) {
    const to = (c.to ?? f.targets).filter((u) => c.statuses.some((s) => actorAt(u)?.statuses?.has?.(s)));
    const here = c.statuses.filter((s) => to.some((u) => actorAt(u)?.statuses?.has?.(s)));
    const key = `cure:${c.statuses.join('+')}`;
    if (!here.length && !done.includes(key)) continue;
    const options = c.one ? here.map((s) => ({ key: `cure:${s}`, kind: 'cure', status: s, label: `Curar ${COND[s]}` }))
      : [{ key, kind: 'cure', label: `Curar ${here.length > 2 ? 'condições' : here.map((s) => COND[s]).join(' e ')}` }];
    rows.push({ key, feat: true, kind: 'cure', cure: c, options, label: options[0]?.label ?? 'Curar', to });
  }
  for (const x of f.extra ?? []) rows.push({ key: `extra:${x.id}`, feat: true, kind: 'extra', options: [{ key: `extra:${x.id}`, kind: 'extra', label: x.label }], label: x.label, to: x.to ?? f.targets });
  // a receita só deixa um efeito de dano e um que troca o tipo do dano
  for (const same of f.single ?? []) {
    const many = rows.filter((r) => (same === 'damage' ? r.kind === 'damage' : r.key.includes(same)));
    if (many.length < 2) continue;
    const [first, ...rest] = many;
    first.options = many.flatMap((r) => r.options);
    first.key = first.options.map((o) => o.key).join('|');
    for (const r of rest) rows.splice(rows.indexOf(r), 1);
  }
  const order = { damage: 0, loss: 1 };
  rows.sort((a, b) => (order[a.kind] ?? 2) - (order[b.kind] ?? 2));
  return rows.map((r) => ({ ...r, name: r.title || nameOf(r.to), done: done.includes(r.key), pick: false }));
}

function nameOf(uuids) {
  const names = uuids.map((u) => actorAt(u)?.name).filter(Boolean);
  return names.length > 2 ? `${names.length} alvos` : names.join(' e ') || 'Efeito';
}

/** A escolha entre opções, embaixo da linha. */
export const optionsHtml = (row, i) => `<div class="osc-ap-pick"><div>${row.options.map((o, n) => `<button type="button" class="osc-sb" data-res="feat" data-i="${i}" data-n="${n}">${esc(o.label)}</button>`).join('')}</div></div>`;

/* ------------------------------------------------------------------ aplicar */

/** Efeitos que o ProjectFU não tem prontos. */
const EXTRA = {
  // Trilha Épica: até o próximo turno do Bardo, dois dados iguais no teste de ataque são crítico
  acorde: (actor, source) => actor.createEmbeddedDocuments('ActiveEffect', [{
    name: 'Trilha Épica', img: 'icons/svg/sound.svg', statuses: ['osc-acorde'], flags: { [MODULE_ID]: { acorde: true }, projectfu: { Source: { name: 'Trilha Épica', actorUuid: source?.uuid } } },
    system: { duration: { event: 'startOfTurn', tracking: 'source', interval: 1, remaining: 1 } },
  }]),
  'harmonia-dano': (actor, source) => resound(actor, source, 'dano'),
  'harmonia-pm': (actor, source) => resound(actor, source, 'pm'),
};

async function run(msg, row, option) {
  const actors = (option.to ?? row.to).map(actorAt).filter(Boolean);
  if (option.kind === 'cure') {
    const list = row.cure.one ? [option.status] : row.cure.statuses;
    for (const a of actors) for (const s of list) if (a.statuses?.has?.(s)) await a.toggleStatusEffect(s, { active: false });
    return;
  }
  if (option.kind === 'extra') {
    const make = EXTRA[option.key.slice(6)];
    for (const a of actors) await make?.(a, actorAt(featureOf(msg).actor));
    return;
  }
  // a condição do sistema liga e desliga: quem já tem fica como está
  const to = option.kind === 'effect' && option.status ? actors.filter((a) => !a.statuses?.has?.(option.status)) : actors;
  if (to.length) await applyText(msg.id, await shown(msg), option.key, to);
}

/** O cartão no chat deste computador; se ele já saiu da lista, é desenhado de novo só para ler os links. */
async function shown(msg) {
  const nodes = chatNodes(msg.id);
  if (nodes.some((n) => anchors(n).length)) return nodes;
  const el = await msg.renderHTML?.();
  return el ? [el] : [];
}

async function apply({ msg: id, user: userId, picks }) {
  const msg = game.messages.get(id);
  const user = game.users.get(userId);
  const source = actorAt(featureOf(msg)?.actor);
  if (!source || !user || !(user.isGM || source.testUserPermission(user, 'OWNER'))) return;
  const nodes = await shown(msg);
  const applied = [];
  for (const [key, n] of picks) {
    const row = featureRows(msg, nodes).find((r) => r.key === key);
    if (!row || row.done || !row.options[n]) continue;
    await run(msg, row, row.options[n]);
    applied.push(key);
  }
  if (applied.length) await msg.update({ flags: { [MODULE_ID]: { featureDone: [...(own(msg).featureDone ?? []), ...applied] } } });
}

let work = Promise.resolve();
const queue = (request) => (work = work.then(() => apply(request)).catch((err) => {
  fail('característica de classe', err);
  ui.notifications.error('O efeito não foi aplicado (veja o console, F12).');
}));

/** picks: [[chave da linha, número da opção]]. Devolve se o pedido saiu. */
export function askApply(msgId, picks) {
  const request = { msg: msgId, user: game.user.id, picks };
  if (isActiveGM()) queue(request);
  else if (game.users.activeGM) Bus.emit('feat', request);
  else {
    ui.notifications.warn('Aplicar este efeito precisa do mestre conectado.');
    return false;
  }
  return true;
}

export function initFeatureRows() {
  Bus.on('feat', (m) => { if (isActiveGM()) queue(m); });
  Hooks.on('projectfu.prepareCheck', (check, actor) => {
    if (check.type === 'accuracy' && Array.from(actor?.effects ?? []).some((e) => !e.disabled && e.flags?.[MODULE_ID]?.acorde)) check.critThreshold = 1;
  });
}
