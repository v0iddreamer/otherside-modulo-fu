/**
 * Vilões e quedas (LB pp. 87–89, 96 e 101–103). Só o mestre responsável vê e grava.
 *   entrada      cada herói recebe 1 Ponto de Fabula por vilão, até três por cena; em cenas seguidas, só na primeira
 *   vilão em 0   foge por 1 Ponto de Ultima, escalona ou se rende
 *   herói em 0   rende-se (2 Pontos de Fabula, volta em Crise depois do conflito) ou se sacrifica
 * O módulo sempre pergunta: identidade falsa, vilões em grupo e cenas do mestre são decisão da mesa.
 */
import { MODULE_ID, esc, setting, streamOn } from '../../util.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import { fail, quiet } from '../../core/log.mjs';
import { res, fpOf, isVillain, activeCombat, activeCombatant, endTurn } from '../../fu.mjs';
import { members } from '../../state/combat.mjs';
import { Janela } from '../leque/janela.mjs';
import { ask } from '../classes/base.mjs';
import { forgetStudy, sheetKey } from './study.mjs';

const POINTS = 'vilaoPontos';
const FALLS = 'quedas';
export const MAX = 3;
const NEXT = { minor: 'major', major: 'supreme' };
const RANK = { minor: 'vilão menor', major: 'vilão maior', supreme: 'vilão supremo' };
const STOCK = { major: 10, supreme: 15 };

let heroes = () => [];
let queue = Promise.resolve();
/** Uma janela por vez, na ordem em que as coisas acontecem. */
const inLine = (what, fn) => (queue = queue.then(fn).catch((err) => { fail(`vilões: ${what}`, err); ui.notifications.error('Não consegui concluir. Confira a ficha e tente de novo.'); }));

/* ------------------------------------------------------------------ Pontos de Fabula pela entrada */

/** Conta da cena: quem está nela, quem já rendeu ponto e quem estava na cena anterior. */
export function sceneCount(saved, key) {
  const s = { cena: '', presentes: [], dados: [], antes: [], ...saved };
  return s.cena === key ? s : { cena: key, presentes: [], dados: [], antes: s.presentes };
}
/** Os vilões que chegam agora: `rende` diz se o livro dá o ponto. */
export function arrivals(count, ids) {
  let left = MAX - count.dados.length;
  return ids.filter((id) => !count.presentes.includes(id)).map((id) => {
    const rende = left > 0 && !count.antes.includes(id) && !count.dados.includes(id);
    if (rende) left--;
    return { id, rende };
  });
}
const count = (key) => sceneCount(setting(POINTS), key);
const store = (c) => game.settings.set(MODULE_ID, POINTS, c);

async function give(list, n, why) {
  for (const h of list) await h.update({ 'system.resources.fp.value': fpOf(h) + n });
  if (list.length) await ChatMessage.create({ speaker: { alias: 'Pontos de Fabula' }, content: `<p>${esc(why)}</p><p>+${n} para ${esc(list.map((h) => h.name).join(', '))}</p>` });
}
const plural = (n) => `${n} Ponto${n > 1 ? 's' : ''} de Fabula`;

/** Pergunta e entrega. force: o mestre pediu, então pergunta mesmo se o livro não desse o ponto. */
async function enter(key, villains, force = false) {
  const now = count(key);
  const news = arrivals(now, villains.map(sheetKey));
  const who = force ? villains.map((v) => ({ id: sheetKey(v), rende: news.some((x) => x.id === sheetKey(v) && x.rende) })) : news;
  if (!who.length) return;
  const seen = { ...now, presentes: [...new Set([...now.presentes, ...who.map((x) => x.id)])] };
  await store(seen);
  const room = MAX - now.dados.length;
  if (room <= 0 || (!force && !who.some((x) => x.rende))) return;
  const name = (id) => villains.find((v) => sheetKey(v) === id)?.name ?? 'Vilão';
  const note = (id) => (now.dados.includes(id) ? ' · já rendeu nesta cena' : now.antes.includes(id) ? ' · estava na cena anterior' : '');
  const team = heroes();
  const got = await ask({
    title: 'Vilão em cena',
    text: 'Cada herói recebe 1 Ponto de Fabula por vilão que entra, até três por cena. Se o mesmo vilão segue de uma cena para a outra, só a primeira conta.',
    fields: [{ name: 'quem', label: 'Quem entrou', multi: room, value: who.filter((x) => x.rende).map((x) => x.id), options: who.map((x) => [x.id, name(x.id) + note(x.id)]) }],
    preview: ({ quem }) => ({ html: quem.length ? `<p><b>${plural(quem.length)}</b> para ${esc(team.map((h) => h.name).join(', '))}.</p>` : '<p>Marque ao menos um vilão.</p>', ok: quem.length > 0 }),
    ok: 'Dar os pontos', cancel: 'Agora não',
  });
  if (!got?.quem.length) return;
  await store({ ...count(key), dados: [...now.dados, ...got.quem] });
  await give(team, got.quem.length, `${got.quem.map(name).join(' e ')} em cena`);
}

const sceneKey = () => (activeCombat() ? `c:${activeCombat().id}` : setting('conversa')?.on ? `t:${setting('conversa').id}` : `s:${canvas?.scene?.id ?? ''}`);
const shown = (c) => !c.hidden && !c.token?.hidden;

/** Vilões à vista agora: os do conflito ou os da conversa. */
function present() {
  const combat = activeCombat();
  if (combat) return combat.started ? members(combat).filter((c) => shown(c) && isVillain(c.actor)).map((c) => c.actor) : [];
  const talk = setting('conversa');
  return talk?.on ? (talk.npcs ?? []).filter((n) => !n.oculto || n.id === talk.alvo).map((n) => game.actors.get(n.actor)).filter(isVillain) : [];
}

/** Botão do mestre: qualquer vilão do mundo, para cenas do mestre e surpresas. */
export function announceVillain() {
  if (!game.user.isGM || streamOn()) return;
  return inLine('anunciar', async () => {
    const here = present();
    const list = here.length ? here : game.actors.filter(isVillain).sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) return ui.notifications.info('Nenhuma ficha marcada como vilão. Marque o tipo de vilão na ficha da criatura.');
    if (MAX - count(sceneKey()).dados.length <= 0) return ui.notifications.info('O grupo já recebeu os três pontos desta cena.');
    if (here.length) return enter(sceneKey(), here, true);
    const got = await ask({ title: 'Vilão em cena', fields: [{ name: 'quem', label: 'Quem aparece', value: list[0].id, options: list.map((a) => [a.id, a.name]) }] });
    const chosen = list.find((a) => a.id === got?.quem);
    if (chosen) await enter(sceneKey(), [chosen], true);
  });
}

/* ------------------------------------------------------------------ quedas */

const falls = (combat) => combat.getFlag?.(MODULE_ID, FALLS) ?? {};
const mark = (combat, c, what) => combat.setFlag(MODULE_ID, FALLS, { ...falls(combat), [c.id]: what });
const down = (c) => { const { hp } = res(c.actor); return hp.max > 0 && hp.value <= 0; };
const matters = (c) => c.actor.type === 'character' || isVillain(c.actor);
/** Quem caiu e ainda não teve o destino decidido. */
export const pendingFalls = (combat) => members(combat).filter((c) => matters(c) && down(c) && [undefined, null, 'depois'].includes(falls(combat)[c.id]));

/** A criatura da arena é uma cópia solta: a ficha da barra lateral acompanha os Pontos de Ultima. */
async function updateVillain(actor, change) {
  await actor.update(change);
  const base = actor.isToken ? game.actors.get(actor.id) : null;
  if (base) await base.update(change, { oscCopia: true });
}

export async function escape(combat, c) {
  const left = fpOf(c.actor);
  if (left < 1) return;
  await updateVillain(c.actor, { 'system.resources.fp.value': left - 1 });
  await mark(combat, c, 'fuga');
  if (activeCombatant(combat)?.id === c.id) await endTurn(combat, c);
  await c.update({ defeated: true });
  await c.token?.update?.({ hidden: true });
  await ChatMessage.create({ speaker: { alias: 'Fuga' }, content: `<p>${esc(c.name)} escapou e saiu de cena.</p>` });
}

export async function escalate(combat, c) {
  const next = NEXT[c.actor.system.villain?.value];
  if (!next) return;
  await updateVillain(c.actor, { 'system.villain.value': next, 'system.resources.fp.value': STOCK[next] });
  if (down(c)) await mark(combat, c, 'escalonou');
  await forgetStudy(c.actor, game.actors.filter((a) => a.type === 'character'));
  const now = count(sceneKey());
  const id = `${sheetKey(c.actor)}+${next}`;
  if (now.dados.length < MAX) {
    await store({ ...now, dados: [...now.dados, id] });
    await give(heroes(), 1, `${c.name} escalonou: é um novo vilão em cena`);
  }
  ui.notifications.info(`${c.name} agora é ${RANK[next]}, com ${STOCK[next]} Pontos de Ultima. PV e poderes da nova forma são seus: ajuste a ficha.`);
}

async function surrender(combat, c) {
  await mark(combat, c, 'rendeu');
  await c.update({ defeated: true });
  if (c.actor.type === 'character') await give([c.actor], 2, `${c.name} se rendeu`);
  else await ChatMessage.create({ speaker: { alias: 'Rendição' }, content: `<p>${esc(c.name)} se rendeu. O destino está nas mãos do grupo.</p>` });
}

async function decide(combat, c) {
  if (combat !== activeCombat() || !c.actor) return;
  const fallen = down(c);
  if (c.actor.type === 'character') {
    const what = await Janela.wait({
      window: { title: `${c.name} chegou a 0 PV` },
      content: `<p>Quem joga com ${esc(c.name)} escolhe.</p><p><b>Rendição:</b> recebe 2 Pontos de Fabula, sofre uma consequência e volta em Crise na próxima cena.</p><p><b>Sacrifício:</b> um feito impossível em troca da vida do personagem.</p>`,
      buttons: [{ action: 'rendeu', label: 'Rendição' }, { action: 'sacrificio', label: 'Sacrifício' }, { action: 'depois', label: 'Decidir depois', default: true }],
      rejectClose: false,
    });
    if (!down(c)) return;
    if (what === 'rendeu') return surrender(combat, c);
    await mark(combat, c, what === 'sacrificio' ? what : 'depois');
    if (what === 'sacrificio') await c.update({ defeated: true });
    return;
  }
  const { value } = c.actor.system.villain;
  const left = fpOf(c.actor);
  const next = NEXT[value];
  const what = await Janela.wait({
    window: { title: fallen ? `${c.name} chegou a 0 PV` : c.name },
    content: `<p>${esc(RANK[value] ?? 'vilão').replace(/^v/, 'V')}, com <b>${left}</b> Ponto${left === 1 ? '' : 's'} de Ultima.</p>
      <p>${left ? '<b>Fuga:</b> gasta 1 Ponto de Ultima e sai de cena em segurança.' : 'Sem Pontos de Ultima, não pode fugir.'}</p>
      ${next ? `<p><b>Escalonar:</b> vira ${RANK[next]}, com ${STOCK[next]} Pontos de Ultima. Conta como novo vilão: cada herói recebe 1 Ponto de Fabula.</p>` : ''}
      ${fallen ? '<p><b>Rendição:</b> passa a ser um NPC comum, na mão do grupo.</p>' : ''}`,
    buttons: [
      ...(left ? [{ action: 'fuga', label: 'Fuga' }] : []),
      ...(next ? [{ action: 'escalar', label: 'Escalonar' }] : []),
      ...(fallen ? [{ action: 'rendeu', label: 'Rendição' }] : []),
      { action: 'depois', label: fallen ? 'Decidir depois' : 'Fechar', default: true },
    ],
    rejectClose: false,
  });
  if (combat !== activeCombat()) return;
  if (what === 'fuga') return escape(combat, c);
  if (what === 'escalar') return escalate(combat, c);
  if (what === 'rendeu') return surrender(combat, c);
  if (fallen) await mark(combat, c, 'depois');
}

/** Abre a decisão de um caído ou de um vilão de pé. */
export function decideFall(combat, id) {
  const c = game.user.isGM && !streamOn() ? members(combat).find((x) => x.id === id) : null;
  return c && inLine('decisão', () => decide(combat, c));
}

/** Botão do mestre no conflito. */
export function openVillains() {
  const combat = activeCombat();
  if (!combat || !game.user.isGM || streamOn()) return;
  return inLine('vilões', async () => {
    const list = members(combat).filter((c) => isVillain(c.actor) && !['fuga', 'rendeu'].includes(falls(combat)[c.id]));
    if (!list.length) return ui.notifications.info('Nenhum vilão neste conflito.');
    const got = list.length > 1 ? await ask({ title: 'Vilões', fields: [{ name: 'quem', label: 'Quem', value: list[0].id, options: list.map((c) => [c.id, `${c.name} · ${fpOf(c.actor)} Ultima`]) }] }) : { quem: list[0].id };
    const c = list.find((x) => x.id === got?.quem);
    if (c) await decide(combat, c);
  });
}
export const hasVillain = () => members(activeCombat()).some((c) => isVillain(c.actor));

/* ------------------------------------------------------------------ observação */

const asked = new Set(); // quedas com janela na fila, nesta tela
async function look() {
  if (!isActiveGM() || streamOn() || setting('enabled') === false) return;
  const here = present();
  if (here.length && arrivals(count(sceneKey()), here.map(sheetKey)).length) {
    const key = sceneKey();
    inLine('entrada', () => enter(key, here));
  }
  const combat = activeCombat();
  if (!combat?.started) return;
  const known = falls(combat);
  for (const c of members(combat).filter(matters)) {
    const id = `${combat.id}/${c.id}`;
    if (down(c)) {
      if (known[c.id] || asked.has(id)) continue;
      asked.add(id);
      inLine('queda', () => (down(c) && !falls(combat)[c.id] ? decide(combat, c) : null));
    } else {
      asked.delete(id);
      if (known[c.id] && !c.defeated) await mark(combat, c, null);
    }
  }
}

/** Fim do conflito: quem se rendeu volta em Crise. */
async function wake(combat) {
  if (!isActiveGM()) return;
  for (const [id, what] of Object.entries(falls(combat))) {
    const a = what === 'rendeu' ? members(combat).find((c) => c.id === id)?.actor : null;
    if (a?.type !== 'character') continue;
    const { hp } = res(a);
    if (hp.value <= 0) await a.update({ 'system.resources.hp.value': Math.max(1, Math.floor(hp.max / 2)) });
  }
}

let timer = null;
export function initVillains(getHeroes) {
  heroes = getHeroes;
  // não recomeça a contagem: num combate cheio de avisos a espera nunca acabaria
  const later = () => { timer ??= setTimeout(() => { timer = null; look().catch((err) => quiet('vilões', err)); }, 1600); };
  for (const h of ['canvasReady', 'updateCombat', 'createCombatant', 'updateCombatant', 'updateToken', 'updateActor', 'updateActorDelta', `${MODULE_ID}.conversaMudou`]) Hooks.on(h, later);
  Hooks.on('deleteCombat', (combat) => wake(combat).catch((err) => fail('rendição: voltar em Crise', err)));
  later();
}
