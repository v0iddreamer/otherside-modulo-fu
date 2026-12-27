/**
 * Leque · combate. Recebe o que o palco já sabe (turno, escolha em andamento, último ataque) e devolve o que
 * cada peça mostra. Não lê nem grava documentos por conta própria: os cliques voltam ao palco pelos mesmos
 * data-act do Original e do Horizonte.
 */
import { MODULE_ID, esc, num, setting, streamOn } from '../../util.mjs';
import * as FU from '../../fu.mjs';
import { actorKey } from '../../state/combat.mjs';
import { powerControls, permitted, locked, charged, actionSpent, mustCharge, reactions, unseen } from '../forge/powers.mjs';
import { guardChoices } from '../combat/guard.mjs';
import { recapView } from '../combat/recap.mjs';
import { nextMove } from '../forge/rotina.mjs';
import { Leque, heroCard, hitBand, line, bar, percent } from './hud.mjs';

const CMDS = { attack: 'ATACAR', skills: 'HABILIDADE', spells: 'MAGIA', items: 'ITEM', guard: 'GUARDA', actions: 'AÇÕES' };
const RANKS = { supreme: 'Vilão supremo', major: 'Vilão', minor: 'Vilão menor', champion: 'Campeão', elite: 'Elite', soldier: 'Soldado' };
const CHIEFS = new Set(['supreme', 'major', 'minor', 'champion']);
const EMPTY = { attack: 'Nenhuma arma equipada.', skills: 'Nenhuma habilidade na ficha.', spells: 'Nenhuma magia na ficha.', items: 'Nenhum item na ficha.', actions: 'Nada aqui.' };

const nameOf = (c) => c.token?.name ?? c.actor.name;
const aims = (x) => !['none', 'self'].includes(x.target?.rule ?? 'none');

/* ------------------------------------------------------------------ opções */
/** "Faltam 4 PM", quando o custo é um número simples. */
function missing(actor, x) {
  if (!x.dim) return '';
  const [, n, kind] = String(x.cost).match(/^(\d+).*\b(PV|PM|PI|PF)$/i) ?? [];
  const r = FU.res(actor);
  const have = { PV: r.hp.value, PM: r.mp.value, PI: r.ip.value, PF: r.fp }[kind?.toUpperCase()];
  return n && have !== undefined ? `Faltam ${Number(n) - have} ${kind.toUpperCase()}.` : 'Recurso insuficiente.';
}

/** Resumo, custo e texto completo, para a ficha acima do leque. */
function about(x) {
  const sum = x.summary?.replace('Dano de físico', 'Dano físico') ?? '';
  return { sum, text: x.desc || '', cost: x.cost || '' };
}

/** Uma entrada da ficha como opção do leque. */
function option(actor, x, { act, tag = '' }) {
  return {
    act, cat: x.cat, key: x.key, label: x.name, el: x.el, no: x.dim, why: (x.dim && x.why) || missing(actor, x),
    small: tag || x.cost || (x.tag ? x.tag.toLowerCase() : ''), ...about(x), button: x.gamble ? 'APOSTAR' : x.ask ? 'ESCOLHER' : aims(x) ? 'ESCOLHER ALVO' : 'USAR',
  };
}

const none = (text) => ({ label: 'NADA AQUI', text, off: true, no: true });

/* ------------------------------------------------------------------ criaturas e grupo */
function foeLine(S, c, tier, marks) {
  const { hp, mp, fp } = FU.res(c.actor);
  const gm = Leque.gmView();
  const key = actorKey(c.actor);
  const { picking } = S;
  const info = FU.turnInfo(S.combat, c, S.state);
  const big = CHIEFS.has(tier);
  const villain = big && tier !== 'champion';
  const veiled = !info.defeated && unseen(S.combat, c, S.combat?.combatants.get(picking?.combatantId));
  const invisible = !info.defeated && unseen(S.combat, c);
  const pick = picking && !picking.draw && S.mine && (!veiled || gm);
  const ready = gm && !picking && info.canStart;
  const at = marks.indexOf(key);
  const note = info.defeated ? 'CAÍDO' : info.active ? 'AGINDO' : invisible && !ready ? 'INVISÍVEL' : ready ? 'AGIR ▶' : gm ? `${hp.value}/${hp.max}` : villain && fp ? `${fp} PU` : RANKS[tier] ?? '';
  const title = [nameOf(c), invisible ? 'invisível: os inimigos não a veem' : '', RANKS[tier], num(c.totalTurns) > 1 ? `${c.totalTurns} turnos` : '', villain ? `${fp} Pontos de Ultima` : '', gm ? `${hp.value} de ${hp.max} PV` : '', gm && mp.max ? `${mp.value} de ${mp.max} PM` : '', ready ? 'clique para começar o turno' : ''].filter(Boolean).join(' · ');
  return line({
    veil: invisible, big, rank: tier, unit: c.id, name: nameOf(c), note, title, ko: info.defeated, pick,
    on: info.active || (picking ? picking.ids.has(key) : S.focus.has(key)), mark: at >= 0 ? at + 1 : '',
    ...(pick ? { act: 'toggle', key } : ready ? { act: 'start', id: c.id } : {}),
    html: bar(info.defeated ? 0 : percent(hp), `lq-v${big ? ' lq-g' : ''}`, big ? 16 : 10),
  });
}

/** O passo da rotina para este turno e o do turno seguinte da mesma criatura. */
function routine(S, foe) {
  const { combat, state } = S;
  const info = FU.turnInfo(combat, foe, state);
  const next = info.left > 1 ? { round: combat.round, left: info.left - 1 } : { round: num(combat.round) + 1, left: info.total };
  const step = ({ round, left }) => nextMove({ round, combatants: combat.combatants }, foe, { total: info.total, left });
  const say = (move) => (move ? (move.cat === 'guard' ? CMDS.guard : move.name).toLocaleUpperCase('pt-BR') : '');
  const now = say(step({ round: combat.round, left: info.left }));
  const then = say(step(next));
  return now ? `<p class="lq-rotina"><b>${esc(now)}</b>${then ? `<span>DEPOIS: ${esc(then)}</span>` : ''}</p>` : '';
}

/** Linhas só do mestre: poderes da criatura da vez, reações pendentes e a rotina escrita na Forja. */
function gmLines(S, foe) {
  const out = reactions(S.combat).map((it) => line({ ...it, name: it.label, note: 'REAÇÃO ▶' }));
  if (!foe) return out;
  const forged = foe.actor.getFlag?.(MODULE_ID, 'forge');
  const powers = powerControls(S.combat, foe);
  const draw = S.picking?.draw;
  const notes = [forged?.draft?.routine, ...(forged?.notes ?? []), forged?.draft?.manual].filter(Boolean);
  const said = [draw && `${draw.note} ${draw.warn ?? ''}`, ...notes].filter(Boolean).map((x) => `<p>${esc(x)}</p>`).join('');
  const tip = locked(S.combat, foe) || actionSpent(S.combat, foe) ? '' : routine(S, foe);
  if (tip) out.push(`<div class="lq-ln lq-tc lq-texto"><b>SUGESTÃO DA ROTINA</b>${tip}</div>`);
  if (powers || said) out.push(`<div class="lq-ln lq-tc lq-texto"><b>SÓ PARA VOCÊ</b>${powers}${said}</div>`);
  return out;
}

function list(S, foe) {
  const order = Object.keys(RANKS);
  const marks = S.picking ? [...S.picking.ids] : [...S.focus];
  const foes = FU.foesOf(S.combat).map((c, i) => ({ c, i, ko: FU.outOfFight(c), tier: S.tierOf(c.actor) }))
    .sort((a, b) => a.ko - b.ko || order.indexOf(a.tier) - order.indexOf(b.tier) || a.i - b.i);
  return [...foes.map((x) => foeLine(S, x.c, x.tier, marks)), ...(Leque.gmView() ? gmLines(S, foe) : [])];
}

function group(S) {
  const { combat, state, picking, armed } = S;
  const pickable = picking && !picking.draw && S.mine;
  return S.party.map((c) => {
    const a = c.actor;
    const info = FU.turnInfo(combat, c, state);
    const key = actorKey(a);
    const aim = picking ? picking.ids.has(key) : S.focus.has(key);
    const can = info.canStart && !streamOn() && !picking;
    const sure = armed?.id === c.id && armed.until > Date.now();
    const sheet = setting('cardDouble') === 'sheet';
    const waiting = !state.active && state.side === FU.FRIENDLY && info.left > 0;
    const tag = aim ? 'NA MIRA' : info.active ? 'AGINDO' : can ? (sure ? 'CONFIRMAR?' : 'AGIR ▶') : FU.hasGuard(a) ? 'GUARDA' : info.done && !waiting ? 'JÁ AGIU' : '';
    return heroCard(a, {
      act: 'card', id: c.id, art: FU.artOf(a, c), on: info.active || can, aim, off: info.done && !info.active && !waiting && !aim, tag, good: can, pick: pickable,
      tagAct: can && sheet ? { act: 'start', id: c.id } : null,
      hint: pickable ? 'clique para mirar' : can && !sheet ? 'clique duas vezes para agir · Shift + clique abre a ficha' : 'Shift + clique abre a ficha · botão direito personaliza',
    });
  });
}

/* ------------------------------------------------------------------ mirar e confirmar */
const targetsText = (S, ids) => S.candidates.filter((x) => ids.has(actorKey(x.a))).map((x) => nameOf(x.c)).join(' + ');

/** Botões da escolha em andamento. */
function choice(S) {
  const { picking: p, preview } = S;
  if (p?.draw) return [{ act: 'confirm', label: 'CONFIRMAR', go: true }, { act: 'redraw', label: 'SORTEAR OUTRO' }, { act: 'manual', label: 'ESCOLHER' }];
  if (p) {
    const n = p.ids.size;
    return [
      { act: 'confirm', label: p.max ? `CONFIRMAR ${n}/${p.max}` : n ? `CONFIRMAR ${n}` : 'USAR SEM ALVO', go: true, off: p.max > 0 && !n },
      p.gm && { act: 'draw', label: 'SORTEAR' },
      { act: 'back', label: 'VOLTAR' },
    ];
  }
  return preview ? [{ act: 'executeAction', label: 'USAR', go: true }, { act: 'dismissAction', label: 'VOLTAR' }] : [];
}

/** Um comando só, com o que foi escolhido, enquanto se mira, confere ou espera o resultado. */
function chosen(S, actor) {
  const { picking: p, preview } = S;
  if (p) {
    const more = p.entry?.extra;
    const paid = more?.by && p.ids.size > more.free ? `${more.by.name}: +${more.cost} PM` : '';
    return { label: p.label, small: paid || p.costTxt || '', ...(p.entry && about(p.entry)), ...(paid && { cost: paid }) };
  }
  if (!preview) return null;
  const x = S.entries(actor, preview.cat).find((y) => y.key === preview.key);
  return x && { label: x.name, small: x.cost || '', ...about(x) };
}

function actionSay(S, name, act) {
  const extra = act.crit ? ' · CRÍTICO!' : act.fumble ? ' · FALHA CRÍTICA' : '';
  return [name, `${act.name || 'AGIU'}${extra}`, targetsText(S, S.focus)];
}

/* ------------------------------------------------------------------ a vez de um herói */
function heroTurn(S, hero, view) {
  const a = hero.actor;
  const name = nameOf(hero);
  const act = S.lastAct?.cid === hero.id ? S.lastAct : null;
  const fan = { key: `heroi:${hero.id}`, hero: a, id: hero.id, art: FU.artOf(a, hero), order: S.party.indexOf(hero), small: 'Vez de' };
  view.fan = fan;
  if (!S.mine) {
    // quem espera e a live veem só o comando escolhido
    const rm = S.remote;
    const what = rm?.picking ? rm.label : act ? act.name || 'AGIU' : rm?.item ?? CMDS[rm?.cat] ?? '';
    Object.assign(fan, { so: true, sel: 0, items: [{ label: what || 'ESCOLHENDO', off: true }] });
    if (rm?.picking) view.say = [name, rm.label ?? CMDS[rm.cat] ?? 'AÇÃO', targetsText(S, new Set(rm.targets ?? [])) || 'ESCOLHE OS ALVOS'];
    else view.say = act ? actionSay(S, name, act) : what ? [name, what, 'ESCOLHENDO'] : [name, 'ESCOLHENDO'];
    if (S.canTake) view.ok = [{ lq: 'assumir', label: `ESCOLHER POR ${name}` }];
    return;
  }
  const end = { act: 'end', id: hero.id, label: 'ENCERRAR TURNO', end: true };
  const pick = chosen(S, a);
  if (pick) {
    Object.assign(fan, { so: true, sel: 0, items: [{ ...pick, off: true }] });
    view.say = [name, pick.label, S.picking ? targetsText(S, S.picking.ids) || 'ESCOLHA OS ALVOS' : pick.sum || ''];
    view.ok = choice(S);
    return;
  }
  // já agiu: a mesa olha para o resultado. Os comandos só voltam se pedir outra ação.
  if (act && !S.openCat && Leque.again !== act) {
    Object.assign(fan, { so: true, sel: 0, items: [{ label: act.name || 'AGIU', off: true }] });
    view.say = actionSay(S, name, act);
    view.ok = [{ ...end, go: true, end: false }, { lq: 'denovo', label: 'OUTRA AÇÃO' }];
    return;
  }
  const r = FU.res(a);
  const lists = Object.fromEntries(['attack', 'skills', 'spells', 'items', 'actions'].map((k) => [k, S.entries(a, k)]));
  const guarded = FU.hasGuard(a);
  const cats = Object.keys(CMDS);
  const items = cats.map((cat) => {
    const all = lists[cat];
    const usable = all?.filter((x) => !x.dim).length;
    const small = { items: r.ip.max ? `PI ${r.ip.value}` : '', guard: guarded ? '✓' : '', actions: '' }[cat] ?? (all.length ? (usable < all.length ? `${usable}/${all.length}` : `${all.length}`) : '');
    const item = { act: 'cat', cat, label: CMDS[cat], small, dim: !!all?.length && !usable, title: all?.length && !usable ? 'Sem recurso para usar agora' : '' };
    item.more = cat === 'guard' ? !guarded : !!all.length;
    if (S.openCat !== cat) return item;
    item.options = cat === 'guard'
      ? guarded ? [{ act: 'guard', label: 'GUARDA', small: 'ativa', off: true, text: 'Já está em guarda.' }]
        : guardChoices(S.combat, hero).map((x) => ({ act: 'guard', button: 'USAR', ...x }))
      : all.length ? all.map((x) => option(a, x, { act: 'use' })) : [none(EMPTY[cat])];
    return item;
  });
  items.push(end);
  setOpen(fan, items, cats.indexOf(S.openCat), { act: 'close' });
}

/** O comando aberto vem do palco: abrir e fechar passam por ele. */
function setOpen(fan, items, at, back, rest = 0) {
  fan.items = items.map(({ options, ...x }, i) => (i === at ? { ...x, subs: options ?? [] } : { more: !!options?.length, ...x }));
  fan.sel = at >= 0 ? at : rest;
  fan.open = at >= 0;
  fan.back = back;
}

/* ------------------------------------------------------------------ a vez de uma criatura */
/** O mestre vê a criatura da vez no lugar em que o jogador vê o herói dele. */
// a arte da criatura fica só na arena: aqui, ao lado dos comandos do mestre, vai o nome
const turnOf = (c) => ({ gm: true, name: nameOf(c) });

function foeFan(S, c, info) {
  const { combat } = S;
  const a = c.actor;
  const end = { act: 'end', id: c.id, label: 'ENCERRAR TURNO', end: true };
  const fan = { key: `criatura:${c.id}`, ...turnOf(c) };
  if (FU.outOfFight(c) || locked(combat, c) || actionSpent(combat, c) || mustCharge(combat, c)) return { ...fan, items: [end] };
  const tip = nextMove(combat, c, info);
  const loaded = charged(combat, c);
  const cats = loaded ? ['attack'] : ['attack', 'skills', 'spells', 'guard', 'actions'];
  const items = [];
  const shown = [];
  for (const cat of cats) {
    if (cat === 'guard') {
      const on = FU.hasGuard(a);
      shown.push(cat);
      items.push({ act: 'gmguard', label: 'GUARDA', small: on ? '✓' : tip?.cat === cat ? 'sugestão' : '', off: on, title: 'Resiste a todo dano até o próximo turno' });
      continue;
    }
    let all = S.entries(a, cat);
    if (loaded) all = all.filter((x) => permitted(combat, c, x.key));
    if (cat === 'actions') all = all.filter((x) => x.key !== 'equipment');
    if (!all.length) continue;
    const hint = (x) => (tip?.cat === cat && tip.name === x.name ? 'sugestão' : '');
    shown.push(cat);
    items.push({ act: 'gmcat', cat, label: CMDS[cat], small: tip?.cat === cat ? 'sugestão' : `${all.length}`, options: all.map((x) => option(a, x, { act: 'gmuse', tag: hint(x) })) });
  }
  items.push(end);
  const at = shown.indexOf(S.gm.openCat);
  setOpen(fan, items, at, { act: 'gmcat', cat: S.gm.openCat }, Math.max(0, shown.indexOf(tip?.cat)));
  return fan;
}

function foeTurn(S, foe, view) {
  const gm = Leque.gmView();
  const info = FU.turnInfo(S.combat, foe, S.state);
  const act = S.lastAct?.cid === foe.id ? S.lastAct : null;
  // jogadores: S.focus só traz alvos de ataque já confirmado. A transmissão acompanha a escolha do mestre.
  const aimed = S.party.filter((c) => S.focus.has(actorKey(c.actor)));
  if (act) view.say = actionSay(S, nameOf(foe), act);
  else if (!gm) view.say = [nameOf(foe), (streamOn() && S.remote?.live?.label) || 'AGE', aimed.length ? targetsText(S, S.focus) : ''];
  if (!gm) {
    view.scene = aimed.length ? 'golpe' : 'criatura';
    view.hits = aimed.map((c) => {
      const r = S.defResult?.res?.[actorKey(c.actor)];
      const crit = r === 'hit' && S.defResult.crit;
      return hitBand(c.actor, { id: c.id, art: FU.artOf(c.actor, c), result: r === 'miss' ? 'ESQUIVOU' : crit ? 'CRÍTICO!' : r === 'hit' ? 'ACERTOU' : 'NA MIRA', crit });
    });
    return;
  }
  const pick = chosen(S, foe.actor);
  if (pick) {
    view.fan = { key: `criatura:${foe.id}`, ...turnOf(foe), so: true, sel: 0, items: [{ ...pick, off: true }] };
    view.say = [nameOf(foe), pick.label, S.picking ? targetsText(S, S.picking.ids) || 'QUEM ELA VAI ATINGIR?' : pick.sum || ''];
    view.ok = choice(S);
    return;
  }
  if (act && !S.gm.openCat && Leque.again !== act) {
    view.ok = [{ act: 'end', id: foe.id, label: 'ENCERRAR TURNO', go: true }, { lq: 'denovo', label: 'OUTRA AÇÃO' }];
    return;
  }
  view.fan = foeFan(S, foe, info);
}

/** @returns a tela de combate para quem está olhando. */
export function combatView(S) {
  const { combat, state } = S;
  const { active, side, complete } = state;
  const gm = Leque.gmView();
  Leque.lastAct = S.lastAct;
  // o mestre só assume os comandos de um herói com jogador na mesa se pedir
  S.canTake = gm && S.commands && !S.broadcasting && Leque.takeOver !== active?.id;
  S.mine = S.commands && !S.canTake;
  const foe = active && !FU.isHero(active) ? active : null;
  const view = {
    scene: 'combate', list: list(S, foe), group: group(S), recap: recapView(combat),
    top: [`RODADA ${num(combat.round)}`, complete ? 'FIM DA RODADA' : foe ? 'VEZ DA CRIATURA' : side === FU.FRIENDLY ? 'VEZ DOS HERÓIS' : side ? 'VEZ DAS CRIATURAS' : ''],
  };
  if (foe) foeTurn(S, foe, view);
  else if (active) heroTurn(S, active, view);
  else if (state.finished) return view; // o cartão de fim do combate já pede a decisão
  else if (complete) {
    view.say = ['RODADA ENCERRADA', gm ? 'TODOS JÁ AGIRAM' : 'AGUARDE O MESTRE'];
    if (gm) view.ok = [{ act: 'advanceRound', v: combat.round, label: `INICIAR RODADA ${num(combat.round) + 1}`, go: true }];
  } else if (side === FU.FRIENDLY) view.say = ['VEZ DOS HERÓIS', 'QUEM AGE?'];
  else view.say = gm ? ['ESCOLHA UMA CRIATURA', 'QUEM AGE?'] : ['VEZ DAS CRIATURAS', 'PREPARE-SE'];
  return view;
}
