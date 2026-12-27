/**
 * Oportunidades (LB 40 e 41): no crítico, quem rolou escolhe; na falha crítica, escolhe o lado oposto.
 *
 * O ProjectFU só oferece um texto no chat, e só com uma tabela montada pela mesa. Aqui as opções do livro aparecem no
 * painel de resultado. Aflição, Avaliar, Conexão, Progresso e Vantagem mexem na ficha ou no relógio; as outras são
 * narrativas e saem anunciadas. Só o mestre responsável grava; o jogador pede pelo canal do módulo.
 */
import { MODULE_ID, esc, setting, warn } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { members, outOfFight } from '../../state/combat.mjs';
import { BOND_MAX, BOND_PAIRS, DMG_TYPES_PT, applyStatus, bondsOf, emotionPt, writeBonds } from '../../fu.mjs';
import { actorAt, friendly } from './protect.mjs';
import { checkOf } from './hits.mjs';

const BONUS = 4;
const BONUS_LABEL = 'Vantagem (oportunidade)';
const CONDITIONS = { shaken: 'Abalado', dazed: 'Atordoado', weak: 'Fraco', slow: 'Lento' };
const NOTE = { key: 'nota', input: true, label: 'O que acontece? (opcional)' };

/** Na ordem do livro. */
export const OPTIONS = [
  { id: 'aflicao', name: 'Aflição', text: 'Uma criatura fica abalada, atordoada, fraca ou lenta.' },
  { id: 'avaliar', name: 'Avaliar', text: 'Descubra uma Vulnerabilidade ou um Traço de uma criatura que você possa ver.' },
  { id: 'conexao', name: 'Conexão', text: 'Crie um Laço ou acrescente uma emoção a um Laço que já existe.' },
  { id: 'desmascarar', name: 'Desmascarar', text: 'Descubra os objetivos e as motivações de uma criatura.' },
  { id: 'favor', name: 'Favor', text: 'Suas ações garantem o apoio ou a admiração de alguém.' },
  { id: 'informacoes', name: 'Informações', text: 'Você percebe uma pista ou um detalhe útil.' },
  { id: 'item', name: 'Item Perdido', text: 'Um item é destruído, perdido, roubado ou abandonado.' },
  { id: 'mancada', name: 'Mancada', text: 'Quem controla uma criatura da cena interpreta um comentário comprometedor dela.' },
  { id: 'progresso', name: 'Progresso', text: 'Preencha ou apague até duas seções de um relógio.' },
  { id: 'reviravolta', name: 'Reviravolta!', text: 'Alguém ou algo aparece de repente na cena.' },
  { id: 'vantagem', name: 'Vantagem', text: `O próximo teste seu ou de um aliado recebe +${BONUS}.` },
  { id: 'outra', name: 'Outra', text: 'Invente uma reviravolta que combine com a cena. O mestre tem a palavra final.' },
];
/** O efeito de oportunidade escrito no próprio feitiço ou poder. */
export const OWN = 'proprio';

const own = (doc) => doc?.flags?.[MODULE_ID];
export const spentOn = (msg) => own(msg)?.opportunity ?? null;
const plain = (html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const messages = () => Array.from(game.messages?.contents ?? game.messages ?? []);

/** Relógios da masmorra aberta no mapa: main.mjs liga ao Modo Exploração. */
let clocks = { list: () => [], add: async () => {} };

const generates = (check) => !!check && check.generateOpportunity !== false && !!(check.critical || check.fumble);

/** Invocar um Laço ou um Traço cria outra mensagem com os mesmos dados: só a última vale. */
function superseded(msg, check) {
  const list = messages();
  const at = list.findIndex((m) => m.id === msg.id);
  const dice = (c) => [c.actorUuid, c.itemUuid ?? '', c.type, c.primary?.result, c.secondary?.result].join('|');
  const same = (c) => !!c && dice(c) === dice(check);
  return at >= 0 && list.slice(at + 1).some((m) => same(checkOf(m)));
}

const heroOf = (user) => user.character ?? Array.from(game.actors ?? []).find((a) => a.type === 'character' && a.testUserPermission(user, 'OWNER')) ?? null;

/**
 * A oportunidade desta mensagem que este usuário pode gastar.
 * @returns {{ msgId, heroes: boolean, crit: boolean, by: Actor|null, item: string } | null}
 */
export function chance(msg, user = game.user) {
  const check = checkOf(msg);
  if (!generates(check) || spentOn(msg) || superseded(msg, check)) return null;
  const roller = actorAt(check.actorUuid);
  if (!roller) return null;
  const crit = !!check.critical;
  const heroes = crit === friendly(roller);
  const by = crit ? roller : heroes ? heroOf(user) : null;
  if (!user.isGM && !(crit ? roller.testUserPermission(user, 'OWNER') : heroes && by)) return null;
  const item = crit && check.itemUuid ? fromUuidSync(check.itemUuid) : null;
  return { msgId: msg.id, heroes, crit, by, item: plain(item?.system?.opportunity) };
}

/* ------------------------------------------------------------------ o que perguntar */

/** Criaturas em cena, sem as escondidas: as do combate ou, fora dele, os heróis e os tokens à vista. */
function creatures() {
  const units = game.combat?.started ? members(game.combat).filter((c) => !c.hidden && !outOfFight(c)).map((c) => c.actor) : [
    ...Array.from(game.actors ?? []).filter((a) => a.type === 'character' && a.hasPlayerOwner),
    ...Array.from(canvas?.scene?.tokens ?? []).filter((t) => !t.hidden && t.actor && ['npc', 'character'].includes(t.actor.type)).map((t) => t.actor),
  ];
  return [...new Map(units.map((a) => [a.uuid, a])).values()];
}
/** O nome que a mesa vê: o do token, que pode esconder o da ficha. */
const nameOf = (a) => members(game.combat).find((c) => c.actor.uuid === a.uuid)?.token?.name ?? a.token?.name ?? a.name;
const choice = (a, off = false) => ({ v: a.uuid, label: nameOf(a), off });
const boosted = (a) => Array.from(a.effects ?? []).find((e) => own(e)?.advantage);

/** Emoções que ainda cabem num Laço: uma de cada par. */
const emotions = (bond) => Object.entries(BOND_PAIRS).filter(([pair]) => !bond?.[pair]).flatMap(([, list]) => list.map(([v, label]) => ({ v, label })));

/** Perguntas de uma opção, na ordem. Uma lista vazia trava a opção; `input` é texto livre. */
export function fields(ctx, id, vals = {}) {
  const side = (heroes) => creatures().filter((a) => friendly(a) === heroes);
  if (id === 'aflicao') {
    const who = [...side(!ctx.heroes), ...side(ctx.heroes)];
    const target = who.find((a) => a.uuid === vals.quem);
    return [
      { key: 'quem', label: 'Quem?', choices: who.map((a) => choice(a)) },
      { key: 'condicao', label: 'Fica como?', choices: Object.entries(CONDITIONS).map(([v, label]) => ({ v, label, off: !!target?.statuses?.has(v) })) },
    ];
  }
  if (id === 'avaliar' && ctx.heroes) {
    return [
      { key: 'quem', label: 'Quem?', choices: side(false).map((a) => choice(a)) },
      { key: 'que', label: 'O que descobrir?', choices: [{ v: 'vul', label: 'Vulnerabilidade' }, { v: 'traco', label: 'Traço' }] },
    ];
  }
  if (id === 'conexao') {
    const list = ctx.by?.type === 'character' ? [] : side(true);
    const hero = ctx.by?.type === 'character' ? ctx.by : list.find((a) => a.uuid === vals.heroi);
    const bonds = hero ? bondsOf(hero).filter((b) => b.name) : [];
    const picked = vals.laco === 'novo' ? null : bonds[Number(vals.laco)];
    return [
      ...(list.length ? [{ key: 'heroi', label: 'De quem é o Laço?', choices: list.map((a) => choice(a)) }] : []),
      { key: 'laco', label: 'Qual Laço?', choices: [...bonds.map((b, i) => ({ v: String(i), label: b.name, off: !emotions(b).length })), { v: 'novo', label: 'Novo Laço', off: bonds.length >= BOND_MAX }] },
      ...(vals.laco === 'novo' ? [{ key: 'nome', input: true, needed: true, label: 'Com quem ou com o quê?' }] : []),
      { key: 'emocao', label: 'Qual emoção?', choices: emotions(picked) },
    ];
  }
  if (id === 'progresso') {
    const list = clocks.list();
    if (!list.length) return [{ ...NOTE, label: 'Qual relógio? O mestre marca.' }];
    return [
      { key: 'relogio', label: 'Qual relógio?', choices: list.map((c, i) => ({ v: String(i), label: `${c.name} (${c.filled} de ${c.size})` })) },
      { key: 'secoes', label: 'Quantas seções?', choices: [['2', 'Preencher 2'], ['1', 'Preencher 1'], ['-1', 'Apagar 1'], ['-2', 'Apagar 2']].map(([v, label]) => ({ v, label })) },
    ];
  }
  if (id === 'vantagem') return [{ key: 'quem', label: 'Quem recebe?', choices: side(ctx.heroes).map((a) => choice(a, !!boosted(a))) }];
  return id === OWN ? [] : [NOTE];
}

/** Opções que cabem nesta oportunidade. */
export const optionsFor = (ctx) => [
  ...(ctx.item ? [{ id: OWN, name: 'Efeito do golpe', text: ctx.item }] : []),
  ...OPTIONS.filter((o) => o.id !== 'conexao' || ctx.heroes),
];

/** Respostas que ainda valem, sem as que ficaram para trás numa troca de escolha. */
export function answers(ctx, id, vals) {
  const out = {};
  for (;;) {
    const next = fields(ctx, id, out).find((f) => !(f.key in out));
    if (!next) return out;
    const v = vals?.[next.key];
    out[next.key] = next.input ? String(v ?? '').trim().slice(0, 120) : next.choices.some((c) => c.v === v && !c.off) ? v : '';
  }
}
export const ready = (ctx, id, got) => (id === OWN ? ctx.crit : optionsFor(ctx).some((o) => o.id === id)) && fields(ctx, id, got).every((f) => got[f.key] || (f.input && !f.needed));

/* ------------------------------------------------------------------ gastar */

/** Recusa que devolve a escolha: a oportunidade continua valendo. */
class Refused extends Error {}
const list = (names) => names.join(', ');

/** Uma Vulnerabilidade ou um Traço que o grupo ainda não descobriu assim. */
async function reveal(actor, what) {
  const known = own(actor)?.avaliado ?? [];
  const all = what === 'vul'
    ? Object.entries(DMG_TYPES_PT).filter(([k]) => Number(actor.system?.affinities?.[k]?.current) === -1).map(([, name]) => name)
    : String(actor.system?.traits?.value ?? '').split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  const label = what === 'vul' ? 'Vulnerabilidade' : 'Traço';
  if (!all.length) throw new Refused(`${nameOf(actor)} não tem ${label}. Escolha outra coisa.`);
  const fresh = all.filter((x) => !known.includes(x));
  if (!fresh.length) throw new Refused(`O grupo já descobriu: ${list(all)}. Escolha outra coisa.`);
  const found = fresh[Math.floor(Math.random() * fresh.length)];
  await actor.setFlag(MODULE_ID, 'avaliado', [...known, found]);
  return what === 'vul' ? `${nameOf(actor)} é vulnerável a ${found}.` : `Traço de ${nameOf(actor)}: ${found}.`;
}

async function carry(ctx, id, got) {
  const target = got.quem ? fromUuidSync(got.quem) : null;
  if (id === 'aflicao') {
    if (target.system?.immunities?.[got.condicao]?.base) throw new Refused(`${nameOf(target)} é imune a essa condição. Escolha outra coisa.`);
    await applyStatus(target, got.condicao);
    return `${nameOf(target)}: ${CONDITIONS[got.condicao].toLowerCase()}.`;
  }
  if (id === 'avaliar' && target) return reveal(target, got.que);
  if (id === 'conexao') {
    const hero = got.heroi ? fromUuidSync(got.heroi) : ctx.by;
    const bonds = bondsOf(hero).filter((b) => b.name);
    const pair = Object.keys(BOND_PAIRS).find((k) => BOND_PAIRS[k].some(([v]) => v === got.emocao));
    const fresh = got.laco === 'novo';
    const at = fresh ? bonds.push({ name: got.nome, admInf: '', loyMis: '', affHat: '', bonus: null }) - 1 : Number(got.laco);
    bonds[at][pair] = got.emocao;
    await writeBonds(hero, bonds);
    return `${hero.name} ${fresh ? 'cria um Laço' : 'fortalece o Laço'} com ${bonds[at].name}: ${emotionPt(got.emocao)}.`;
  }
  if (id === 'progresso' && got.relogio) {
    const n = Number(got.secoes);
    const { name } = clocks.list()[Number(got.relogio)];
    await clocks.add(Number(got.relogio), n);
    return `${name}: ${n > 0 ? 'preenche' : 'apaga'} ${Math.abs(n)} ${Math.abs(n) > 1 ? 'seções' : 'seção'}.`;
  }
  if (id === 'vantagem') {
    await target.createEmbeddedDocuments('ActiveEffect', [{
      name: `Vantagem: +${BONUS} no próximo teste`, img: 'icons/svg/upgrade.svg', statuses: ['osc-vantagem'], flags: { [MODULE_ID]: { advantage: true } },
    }]);
    return `+${BONUS} no próximo teste de ${nameOf(target)}.`;
  }
  return id === OWN ? ctx.item || 'o efeito escrito nele.' : got.nota || OPTIONS.find((o) => o.id === id).text;
}

async function spend({ msg: msgId, user: userId, id, vals }) {
  const user = game.users.get(userId);
  const msg = game.messages.get(msgId);
  const ctx = msg && user && chance(msg, user);
  if (!ctx) throw new Refused('Esta oportunidade já foi gasta.');
  const got = answers(ctx, id, vals);
  if (!ready(ctx, id, got)) throw new Refused('A cena mudou. Escolha de novo.');
  const text = await carry(ctx, id, got);
  await msg.update({ flags: { [MODULE_ID]: { opportunity: id } } });
  const name = OPTIONS.find((o) => o.id === id)?.name ?? 'Efeito do golpe';
  const who = ctx.by?.name ?? (ctx.heroes ? 'O grupo' : 'A oposição');
  await ChatMessage.create({
    speaker: ctx.by ? ChatMessage.getSpeaker({ actor: ctx.by }) : { alias: who },
    content: `<p><strong>${esc(who)}</strong> gasta uma oportunidade.</p><p><strong>${esc(name)}:</strong> ${esc(text)}</p>`,
    flags: { [MODULE_ID]: { opportunityUsed: { name, who, foe: !ctx.heroes } } },
  });
}

let refused = () => {};
function refuse(msg, text) {
  ui.notifications.warn(text);
  refused(msg);
}
let work = Promise.resolve();
const queue = (request) => (work = work.then(() => spend(request)).catch((err) => {
  const known = err instanceof Refused;
  if (!known) warn('oportunidade', err);
  const text = known ? err.message : 'A oportunidade não funcionou (veja o console do mestre, F12).';
  if (request.user === game.user.id) refuse(request.msg, text);
  else Bus.emit('opp-no', { user: request.user, msg: request.msg, text });
}));

/** @returns {boolean} O pedido saiu? */
export function askSpend(msgId, id, vals = {}) {
  const request = { msg: msgId, user: game.user.id, id, vals };
  if (isActiveGM()) queue(request);
  else if (game.users.activeGM) Bus.emit('opp', request);
  else {
    ui.notifications.warn('A oportunidade precisa do mestre conectado.');
    return false;
  }
  return true;
}

/* ------------------------------------------------------------------ painel */

/** Parte do painel de resultado. ui: { open, id, vals, sent }. */
export function panelHtml(ctx, ui) {
  const btn = (res, label, data, cls = '', off = false) => `<button type="button" class="osc-sb ${cls}" data-res="${res}" ${data}${off ? ' disabled' : ''}>${esc(label)}</button>`;
  const head = `<div class="osc-ap-row osc-op"><span class="osc-ap-name">OPORTUNIDADE</span>${btn('opp', ui.sent ? 'ENVIADO' : ui.open ? 'RECOLHER' : 'ESCOLHER', `aria-expanded="${!!ui.open}"`, ui.open ? '' : 'is-main', !!ui.sent)}</div>`;
  if (!ui.open || ui.sent) return head;
  const all = optionsFor(ctx);
  const cur = all.find((o) => o.id === ui.id);
  // o que já foi escolhido fica sozinho na linha: clicar de novo abre a lista outra vez
  let body = `<div>${(cur ? [cur] : all).map((o) => btn('opp-id', o.name, `data-v="${cur ? '' : o.id}" title="${esc(cur ? 'Trocar' : o.text)}"`, cur ? 'on' : '')).join('')}</div>`;
  if (cur) {
    const got = answers(ctx, cur.id, ui.vals);
    body += `<p class="osc-op-text">${esc(cur.text)}</p>`;
    for (const f of fields(ctx, cur.id, got)) {
      if (f.input) {
        body += `<label class="osc-op-ask">${esc(f.label)}<input type="text" maxlength="120" data-opp="${f.key}" value="${esc(ui.vals[f.key] ?? '')}"></label>`;
        continue;
      }
      // respondida, a pergunta e a resposta cabem numa linha só
      body += `${got[f.key] ? `<div class="osc-op-done"><p>${esc(f.label)}</p>` : `<p>${esc(f.label)}</p><div>`}${f.choices.filter((c) => !got[f.key] || c.v === got[f.key]).map((c) => btn('opp-set', c.label, `data-k="${f.key}" data-v="${esc(got[f.key] ? '' : c.v)}"`, got[f.key] ? 'on' : '', c.off)).join('') || '<p>Ninguém disponível.</p>'}</div>`;
      if (!got[f.key]) break; // uma pergunta por vez
    }
    if (ready(ctx, cur.id, got)) body += `<div>${btn('opp-go', `USAR ${cur.name.toUpperCase()}`, '', 'is-main')}</div>`;
  }
  return `${head}<div class="osc-ap-pick">${body}</div>`;
}

/* ------------------------------------------------------------------ ligações */

/** O teste que gerou o aviso "consegue aplicar uma oportunidade" do ProjectFU. */
function origin(note, actorUuid) {
  const all = messages();
  const at = all.findIndex((m) => m.id === note.id);
  return all.slice(0, at < 0 ? undefined : at).reverse().find((m) => generates(checkOf(m)) && checkOf(m).actorUuid === actorUuid) ?? null;
}

/**
 * @param {{ list: () => { name, size, filled }[], add: (i: number, n: number) => Promise }} dungeon Relógios da masmorra.
 * @param {{ open: (msg) => void, refused: (msgId: string) => void }} panel Painel de resultado.
 */
export function initOpportunity(dungeon, panel) {
  clocks = dungeon;
  refused = panel.refused;
  Bus.on('opp', (m) => {
    if (isActiveGM()) queue(m);
  });
  Bus.on('opp-no', (m) => {
    if (m.user === game.user.id) refuse(m.msg, m.text);
  });

  Hooks.on('projectfu.prepareCheck', (check, actor) => {
    if (check.type === 'display' || !boosted(actor)) return;
    check.modifiers.push({ label: BONUS_LABEL, value: BONUS });
  });
  // só um teste rolado gasta a Vantagem: a ficha também prepara testes para mostrar números
  Hooks.on('projectfu.processCheck', (check, actor) => {
    if (!check.modifiers?.some((m) => m.label === BONUS_LABEL)) return;
    boosted(actor)?.delete().catch((err) => warn('vantagem', err));
  });

  // o botão do sistema no chat abre o mesmo painel
  Hooks.on('renderChatMessageHTML', (note, html) => {
    if (!note.flags?.projectfu?.Opportunity || !html?.addEventListener) return;
    html.addEventListener('click', (ev) => {
      const a = ev.target.closest?.('a[data-action="applyOpportunity"]');
      if (!a || setting('enabled') === false || setting('resultPanel') === false) return;
      const msg = origin(note, a.dataset.actor);
      if (!msg) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (chance(msg)) panel.open(msg);
      else ui.notifications.info(spentOn(msg) ? 'Esta oportunidade já foi gasta.' : 'Quem escolhe esta oportunidade é o outro lado.');
    }, true);
  });
}
