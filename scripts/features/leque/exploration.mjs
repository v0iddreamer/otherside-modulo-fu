/**
 * Leque · lugares do mapa, assentamento e masmorra, e as escolhas de perigo e recompensa que a viagem também usa.
 * A jornada em si está em features/viagem/vista.mjs. Os cliques voltam a explore.mjs pelos
 * mesmos data-x. O painel clássico completo continua a um clique (MAIS OPÇÕES), com tudo o que ele já fazia.
 */
import { esc } from '../../util.mjs';
import { rewardGuide, ipRoom, DMG_TYPES_PT, HAZARD_STATUS } from '../../fu.mjs';
import { hazardDamage } from '../../rules/table.mjs';
import { Dungeons } from '../dungeons/dungeon.mjs';
import { ROOM_KINDS } from '../dungeons/dungeon-tables.mjs';
import { LEVELS, IP_PRICE, levelOf } from '../settlements/settlement.mjs';
import { NpcGen } from '../npcs/npc-gen.mjs';
import { heroCard, line, clock } from './hud.mjs';

const FULL = { lq: 'full', label: 'MAIS OPÇÕES' };
const BACK = { key: 'classico', gm: true, sel: 0, items: [{ lq: 'full', label: 'VOLTAR AO LEQUE' }] };

const group = (heroes) => heroes.map((h) => heroCard(h, { act: 'card', identity: true, hint: 'Shift + clique abre a ficha · botão direito personaliza' }));
const note = (name, text, o = {}) => line({ name, html: `<p>${esc(text)}</p>`, ...o });
/** O preço não muda aqui: só o recurso do herói escolhido entra na conta do próprio módulo. */
const card = (h3, h2, text, extra = '') => `<h3>${esc(h3)}</h3><h2${String(h2).length > 22 ? ' class="lq-longo"' : ''}>${esc(h2)}</h2>${text ? `<p>${text}</p>` : ''}${extra}`;

/* ------------------------------------------------------------------ eventos */
/** Teste, dano, condição e recompensa do evento de viagem: grava a escolha e faz, no mesmo clique. */
export function hazardItems(te, heroes) {
  const names = ['FRACO', 'FORTE', 'INTENSO'];
  const type = DMG_TYPES_PT[te.dmgType] ?? te.dmgType;
  const types = Object.keys(DMG_TYPES_PT);
  const next = types[(types.indexOf(te.dmgType) + 1) % types.length];
  const hurt = heroes.length - te.off.length;
  const who = `Para quem sofre (${hurt === heroes.length ? 'todos' : hurt}).`;
  return [
    { label: 'PEDIR TESTE', small: 'em grupo', subs: heroes.map((h) => ({ x: 'te-gc', te: 'leader', v: h.id, label: h.name, small: 'lidera', text: `${h.name} lidera o teste em grupo.`, button: 'PEDIR' })) },
    { label: 'DANO', small: type, subs: [
      ...hazardDamage(te.level).map((n, i) => ({ x: 'te-dmg', v: n, label: names[i], small: `${n}`, el: te.dmgType, text: who, button: 'APLICAR' })),
      { x: 'te-set', te: 'dmgType', v: next, label: 'TROCAR TIPO', small: type, text: `Depois: ${DMG_TYPES_PT[next]}.`, button: 'TROCAR' }] },
    { label: 'CONDIÇÃO', subs: Object.entries(HAZARD_STATUS).map(([k, l]) => ({ x: 'te-status', te: 'status', v: k, label: l, text: who, button: 'APLICAR' })) },
    { label: 'QUEM SOFRE', small: `${hurt}/${heroes.length}`, subs: heroes.map((h) => ({ x: 'te-who', v: h.id, label: h.name, small: te.off.includes(h.id) ? 'a salvo' : 'sofre', no: te.off.includes(h.id), text: '', button: 'TROCAR' })) },
    { label: 'TIRAR PI', subs: [1, 2, 3, 4].map((n) => ({ x: 'te-ip', te: 'ip', v: n, label: `${n} PI`, text: who, button: 'TIRAR' })) },
  ];
}

export function rewardItems(te, heroes, tables) {
  const guide = rewardGuide(te.level, heroes.length);
  const n = heroes.length || 1;
  // valores que dividem certo entre os heróis, até a média da sessão
  const sums = [...new Set([0.25, 0.5, 1].map((k) => Math.max(1, Math.round((guide.avg * k) / n)) * n))];
  const to = te.recipient ? heroes.find((h) => h.id === te.recipient)?.name ?? 'grupo' : 'grupo';
  return [
    { label: 'ENTREGAR ZÊNITES', small: to, subs: sums.map((v) => ({ x: 'te-zenit', te: 'zenit', v, label: `${v} z`, text: te.recipient ? `Tudo para ${to}.` : `${v / n} z para cada herói. Média por sessão: ${guide.avg} z.`, button: 'ENTREGAR' })) },
    { label: 'DESTINO', small: to, subs: [{ x: 'te-set', te: 'recipient', v: '', label: 'GRUPO', small: 'divisão igual' }, ...heroes.map((h) => ({ x: 'te-set', te: 'recipient', v: h.id, label: h.name, small: 'só para ele' }))].map((x) => ({ ...x, small: x.v === (te.recipient ?? '') ? 'escolhido' : '', text: x.v ? 'Recebe tudo.' : 'Divide por igual.', button: 'ESCOLHER' })) },
    ...(tables.length ? [{ label: 'ROLAR TABELA', subs: tables.map((t) => ({ x: 'te-table', te: 'table', v: t.uuid, label: t.name, button: 'ROLAR' })) }] : []),
    { x: 'te-rest', label: 'DESCANSAR AQUI' },
  ];
}

function townItems(S, ct) {
  const lv = levelOf(ct);
  const town = LEVELS[lv];
  const n = S.heroes.length;
  const size = { label: town ? 'MUDAR PORTE' : 'ESCOLHER PORTE', subs: Object.entries(LEVELS).map(([k, l]) => ({ x: 'set-type', v: k, label: l.label, small: `${l.inn} z`, on: Number(k) === lv, text: `Estalagem a ${l.inn} z por pessoa.`, button: 'USAR' })) };
  if (!town) return [size, ...npcItems(ct)];
  const room = S.heroes.reduce((s, h) => s + ipRoom(h), 0);
  return [
    { label: 'ESTALAGEM', small: `${town.inn * n} z`, subs: [{ x: 'set-inn', label: 'PAGAR A NOITE', small: `${town.inn * n} z`, text: `${town.inn} z por pessoa. O grupo recupera tudo.`, button: 'DESCANSAR' }, { x: 'set-host', label: 'HOSPITALIDADE', small: 'sem custo', text: 'Alguém do lugar recebe o grupo.', button: 'DESCANSAR' }] },
    { x: 'set-ip', label: 'REPOR PI', small: `${IP_PRICE} z cada`, off: !room, dim: !room },
    ...npcItems(ct), size,
  ];
}

function npcItems(ct) {
  const npcs = ct.npcs ?? [];
  return [{ label: 'MORADORES', small: npcs.length ? `${npcs.length}` : '', subs: [
    ...npcs.map((n) => ({ x: 'npc-known', v: n.id, label: n.name, small: n.role, on: n.known, text: n.known ? 'O grupo já conhece.' : 'Mostra nome, função e atitude ao grupo.', button: n.known ? 'ESCONDER' : 'APRESENTAR' })),
    { x: 'npc-add', label: 'NOVO MORADOR', text: 'Sorteia alguém do lugar.', button: 'SORTEAR' }] }];
}

const npcLines = (list) => (list ?? []).map((n) => line({ name: n.name, note: n.role, html: `<p>${esc(NpcGen.attitudeLabel(n.attitude))}${n.trait ? ` · ${esc(n.trait)}` : ''}</p>` }));

/** Um lugar do mapa ou uma proposta de combate. */
export function eventView(S) {
  const e = S.event;
  const view = { top: [`DIA ${S.day}`, S.period, S.scene], group: group(S.heroes) };
  view.scene = 'viagem';
  view.center = card(e.top || 'VIAGEM', e.title ?? '', esc(e.sub ?? ''));
  view.say = null;
  if (!S.gm) {
    const pub = e.pub;
    if (pub?.set) {
      view.scene = 'cidade';
      view.list = npcLines(pub.npcs);
      const level = levelOf(pub.set);
      const labels = { market: ['MERCADO', `${IP_PRICE} z por PI`], inn: ['ESTALAGEM', level ? `${LEVELS[level].inn} z` : ''], host: ['HOSPITALIDADE', ''] };
      if (level && !S.stream) view.fan = { key: 'cidade:jogador', hero: S.me, small: 'Na cidade', items: Object.entries(labels).map(([v, [label, small]]) => ({ x: 'town', v, label, small })) };
    } else if (pub?.npcs?.length) view.list = npcLines(pub.npcs);
    return view;
  }
  const { ct } = e;
  view.more = true;
  const list = [];
  if (ct?.note) list.push(note('Só para você', ct.note, { big: true }));
  list.push(...npcLines(ct?.npcs));
  view.list = list;
  if (S.full || e.enc) {
    view.fan = e.enc ? null : BACK;
    view.classic = true;
    return view;
  }
  const items = [];
  if (e.canOpen) items.push({ x: 'open', label: 'ABRIR CENA' });
  if (e.kind === 'ruina') items.push({ x: 'ruin-camp', label: 'ACAMPAR AQUI' });
  if (ct?.type === 'masmorra') {
    items.push(ct.dg && !Dungeons.cleared(ct.dg) ? { x: 'dg-enter', v: 'cenas', label: 'CONTINUAR' }
      : { label: 'ENTRAR', subs: [{ x: 'dg-enter', v: 'cenas', label: 'POR CENAS', text: 'Sala por sala.', button: 'ENTRAR' }, { x: 'dg-enter', v: 'interludio', label: 'INTERLÚDIO', text: 'Curta, contada pela mesa.', button: 'ENTRAR' }] });
  }
  if (ct?.type === 'assentamento') {
    view.scene = 'cidade';
    view.money = `GRUPO ${S.money} z`;
    items.push(...townItems(S, ct));
  } else if (ct?.type === 'npc') items.push(...npcItems(ct));
  if (e.kind === 'combate' && !e.canOpen) items.push({ x: 'enc-new', label: 'PREPARAR COMBATE' });
  items.push(FULL, { x: 'close', label: 'FECHAR', end: true });
  view.fan = { key: `evento:${e.k}:${e.title}`, gm: true, items };
  return view;
}

/* ------------------------------------------------------------------ masmorra */
const ICONS = {
  feita: 'M4 12l5 6L20 5l-2-2-9 10-3-4z', passagem: 'M3 11h3v3H3zM10 11h3v3h-3zM17 11h3v3h-3z', obstaculo: 'M12 3l10 18H2z',
  armadilha: 'M12 1l2 7 7-4-4 7 7 2-7 2 4 7-7-4-2 6-2-6-7 4 4-7-7-2 7-2-4-7 7 4z', tesouro: 'M12 2l8 10-8 10-8-10z',
  foco: 'M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z', combate: 'M20 2l2 2L10 16l3 3-2 2-3-3-4 4-2-2 4-4-3-3 2-2 3 3z',
};
function strip(rooms, cur) {
  // masmorra comprida: mostra as salas em volta da atual
  const from = Math.max(0, Math.min(cur - 3, rooms.length - 7));
  return rooms.slice(from, from + 7).map((r, n) => {
    const i = n + from;
    const hidden = r.hidden && r.kind !== 'foco';
    const icon = r.done && i !== cur ? 'feita' : r.kind;
    return `<div class="lq-sa ${i === cur ? 'lq-cur' : r.hidden ? 'lq-hd' : r.done ? 'lq-dn' : ''}" title="${esc(r.hidden ? '???' : r.title)}">${hidden || !ICONS[icon] ? '?' : `<svg viewBox="0 0 24 24" fill="currentColor"><path d="${ICONS[icon]}"/></svg>`}</div>`;
  }).join('');
}

export function dungeonView(S) {
  const { pub, own, gm } = S;
  const n = pub.rooms.length;
  const cur = pub.cur ?? 0;
  const room = (own ? own.rooms[cur] : pub.rooms[cur]) ?? {};
  const clocks = own?.clocks ?? pub.clocks ?? [];
  const view = {
    scene: 'masmorra', group: group(S.heroes), rooms: strip(pub.rooms, cur),
    top: ['MASMORRA', `SALA ${Math.min(n, cur + 1)} DE ${n}`, 'O dia não passa'],
    list: [note(pub.name || 'Masmorra', pub.theme ?? '', { big: true }), ...clocks.map((c) => line({ name: c.name, note: `${c.filled} de ${c.size}`, on: c.filled >= c.size, html: clock(c.filled, c.size) }))],
    center: card(ROOM_KINDS[room.kind]?.label.toUpperCase() ?? 'SALA', room.title ?? '', esc(room.text ?? '')),
  };
  if (!gm || !own) return view;
  view.more = true;
  if (room.kind === 'foco' && own.focus) view.list.push(note(`Foco · ${own.focus.kind}`, own.focus.text));
  if (room.gm) view.list.push(note('Nota só sua', room.gm));
  if (S.full) {
    view.fan = BACK;
    view.classic = true;
    return view;
  }
  const next = own.rooms[cur + 1];
  const extra = { combate: 'GERAR COMBATE', armadilha: 'RESOLVER PERIGO', obstaculo: 'RESOLVER PERIGO', tesouro: 'RECOMPENSA', foco: 'RESOLVER SALA' }[room.kind];
  view.fan = {
    key: 'masmorra', gm: true, items: [
      ...(next ? [{ x: 'dg-next', label: next.revealed ? 'PRÓXIMA SALA' : 'REVELAR SALA' }] : []),
      ...(extra ? [{ lq: 'full', label: extra }] : []),
      { x: 'dg-done', label: room.done ? 'REABRIR SALA' : 'CONCLUIR SALA' },
      { label: 'RELÓGIOS', small: clocks.length ? `${clocks.length}` : '', subs: [
        ...clocks.flatMap((c, i) => [{ x: 'dg-clk', v: i, d: 1, label: c.name, small: '+1', text: `${c.filled} de ${c.size} partes cheias.`, button: 'AVANÇAR' }, ...(c.filled ? [{ x: 'dg-clk', v: i, d: -1, label: c.name, small: '−1', text: `${c.filled} de ${c.size} partes cheias.`, button: 'VOLTAR UMA' }] : [])]),
        ...[4, 6, 8].map((v) => ({ x: 'dg-addclk', v, label: 'NOVO RELÓGIO', small: `${v} partes`, button: 'CRIAR' }))] },
      { x: 'dg-search', label: 'VASCULHAR', small: 'teste' },
      { x: 'dg-rest', label: 'DESCANSAR AQUI' },
      ...(cur > 0 ? [{ x: 'dg-prev', label: 'VOLTAR SALA' }] : []),
      FULL,
      { x: 'dg-exit', label: 'SAIR DA MASMORRA', end: true }],
  };
  return view;
}
