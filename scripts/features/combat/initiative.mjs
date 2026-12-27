/**
 * Iniciativa, LB p.50 e 61: teste em grupo de DES + AST. Os apoios rolam contra 10, e o líder, contra a maior
 * Iniciativa dos adversários. Cada um soma o próprio modificador de Iniciativa; o líder soma +1 por apoio
 * bem-sucedido e o Laço mais forte que um deles tenha com ele. O lado que vence abre todas as rodadas.
 *
 * O estado fica no combate (flag "initiative") e só o mestre responsável grava. As rolagens são os testes do ProjectFU:
 * levam uma marca, e o resultado volta pelo chat, inclusive quando alguém gasta um Ponto de Fabula para rolar de novo.
 * O teste em grupo do próprio sistema não serve aqui: ele abre uma janela por jogador e não define quem começa.
 */
import { MODULE_ID, esc, num, setting } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { wrap } from '../../core/patches.mjs';
import { fail } from '../../core/log.mjs';
import { FRIENDLY, HOSTILE, isHero, members, outOfFight } from '../../state/combat.mjs';
import { checkOutcome, skillNamed } from '../../fu.mjs';
import { Janela } from '../leque/janela.mjs';
import { confirmEncounter, requireHost } from '../encounters/session.mjs';

const FLAG = 'initiative';
const MARK = 'othersideInitiative';
const SUPPORT = 10;

/* ------------------------------------------------------------------ regra */
/** Tecnosfera Rápida encaixada no que está equipado: +2, se o ProjectFU ainda não somou no bônus da ficha. */
function quick(actor, init) {
  const worn = new Set(['mainHand', 'offHand', 'armor', 'phantom'].map((s) => actor?.system?.equipped?.[s]).filter(Boolean));
  const on = Array.from(actor?.items ?? []).some((i) => worn.has(i.id) && Array.from(i.items ?? []).some((s) => s.system?.fuid === 'quick-hoplosphere' || /^(hoplosfera|tecnosfera)?\s*r[áa]pida$|^quick hoplosphere$/i.test(String(s.name).trim())));
  return on && num(init?.bonus) - num(actor._source?.system?.derived?.init?.bonus) < 2 ? 2 : 0;
}

export function initOf(actor) {
  const init = actor?.system?.derived?.init;
  const base = num(init?.value) + quick(actor, init);
  // Câmera Lenta soma antes de o ProjectFU calcular a Iniciativa, e a conta dele apaga a soma: sobra o cálculo (get) puro
  if (!skillNamed(actor, 'bullet-time', /^(bullet time|c[âa]mera lenta)$/i) || !Object.getOwnPropertyDescriptor(init, 'value')?.get) return base;
  const nl = (fuid, name) => num(skillNamed(actor, fuid, name)?.system?.level?.value);
  return base + nl('dodge', /^(dodge|esquiva)$/i) + nl('stolen-time', /^(stolen time|tempo roubado)$/i);
}

/** O adversário de pé com a maior Iniciativa. */
export function topFoe(combat) {
  return members(combat).filter((c) => !isHero(c) && !outOfFight(c))
    .map((c) => ({ name: c.token?.name ?? c.name ?? c.actor.name, value: initOf(c.actor) }))
    .reduce((top, x) => (!top || x.value > top.value ? x : top), null);
}

/** Só personagens dos jogadores fazem o teste: companheiros, familiares e veículos não têm Iniciativa. */
const heroesOf = (combat) => [...new Set(members(combat).filter((c) => c.actor.type === 'character' && !outOfFight(c)).map((c) => c.actor.id))];

const rollOf = (s, id) => s.rolls.find((r) => r.id === id) ?? null;
export const supportersOf = (s) => s.heroes.filter((id) => id !== s.lead);
const passed = (r, difficulty) => !r.fumble && (r.crit || r.total >= difficulty);
export const supported = (r) => !!r && passed(r, SUPPORT);

/** Em que ponto o teste está: escolher o líder, apoios, líder ou fim. */
export function stepOf(s) {
  if (!s.lead) return 'lead';
  if (rollOf(s, s.lead)) return 'done';
  return s.skip || supportersOf(s).every((id) => rollOf(s, id)) ? 'final' : 'support';
}

/** O que os apoios dão ao líder: +1 por sucesso e só o Laço mais forte entre quem teve sucesso. */
export function helpFor(s) {
  const good = supportersOf(s).map((id) => rollOf(s, id)).filter(supported);
  return { count: good.length, bond: Math.max(0, ...good.map((r) => num(r.bond))) };
}

/** O lado que começa, depois da rolagem do líder. Empate com a dificuldade é sucesso. */
export function winnerOf(s) {
  const r = s.lead && rollOf(s, s.lead);
  return r ? (passed(r, s.difficulty) ? FRIENDLY : HOSTILE) : null;
}

const plain = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
/** "Cain" e "Cain de Albris" são a mesma pessoa. */
function samePerson(a, b) {
  const [x, y] = [plain(a), plain(b)];
  if (!x || !y) return false;
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
}
const bondsOf = (actor) => Array.from(actor.system?.bonds ?? []).filter((b) => num(b.strength) > 0);
export function bondWith(actor, leader) {
  return Math.max(0, ...bondsOf(actor).filter((b) => samePerson(b.name, leader.name)).map((b) => num(b.strength)));
}

/* ------------------------------------------------------------------ estado */
const read = (combat) => combat?.getFlag?.(MODULE_ID, FLAG) ?? null;
/** O teste em andamento no combate que está na tela. */
export function initiativeState() {
  const combat = game.combat;
  if (setting('enabled') === false || (combat?.scene && canvas?.scene && combat.scene.id !== canvas.scene.id)) return null;
  return read(combat);
}

let queue = Promise.resolve();
/** Uma gravação por vez: dois jogadores podem rolar no mesmo instante. change devolve null para não gravar. */
function edit(combat, id, change) {
  const run = queue.then(async () => {
    const s = read(combat);
    const next = s?.id === id ? change(s) : null;
    if (next) await combat.setFlag(MODULE_ID, FLAG, next);
  });
  queue = run.catch(() => {});
  return run;
}

/** O módulo conduz a iniciativa deste combate? */
export const rollsInitiative = (combat) =>
  setting('enabled') !== false && setting('initiative') !== false && !!topFoe(combat) && heroesOf(combat).length > 0;

/** Mestre: põe o teste na tela de todos. No meio do conflito, vale para um vilão que muda de fase. */
export async function beginInitiative(combat) {
  requireHost();
  if (read(combat)) return ui.notifications.info('O teste de Iniciativa já está na tela.');
  if (combat.isTurnStarted) return ui.notifications.warn('Encerre o turno atual antes do novo teste de Iniciativa.');
  const heroes = heroesOf(combat);
  const top = topFoe(combat);
  if (!heroes.length || !top) return ui.notifications.warn('O teste de Iniciativa precisa de heróis e criaturas de pé.');
  await combat.setFlag(MODULE_ID, FLAG, {
    id: foundry.utils.randomID(), heroes, lead: heroes.length === 1 ? heroes[0] : null, difficulty: top.value, rolls: [], skip: false, again: !!combat.started,
  });
  if (combat.started) return;
  // a espera dos jogadores dá lugar à arena; o preparo continua guardado para o mestre poder voltar
  await game.settings.set(MODULE_ID, 'staging', {
    ...(setting('staging') ?? {}), scene: (combat.scene ?? canvas.scene).id, combat: combat.id, attempt: combat.getFlag(MODULE_ID, 'attempt') ?? null, open: true,
  });
}

/** Mestre: tira o teste da tela. Antes do combate, volta ao preparo. */
async function back(combat) {
  requireHost();
  await combat.unsetFlag(MODULE_ID, FLAG);
  const staging = setting('staging');
  if (!combat.started && staging?.combat === combat.id) await game.settings.set(MODULE_ID, 'staging', { ...staging, open: false });
}

/* ------------------------------------------------------------------ começar */
let decided = null; // { combat, side } enquanto o sistema inicia o combate
export const decidedFor = (combat) => decided?.combat === combat.id;

/** Mestre: o lado que venceu abre a rodada. */
async function finish(combat, side) {
  requireHost();
  if (decided || ![FRIENDLY, HOSTILE].includes(side)) return;
  decided = { combat: combat.id, side };
  try {
    if (combat.started) {
      if (combat.isTurnStarted) return ui.notifications.warn('Encerre o turno atual antes de começar a nova rodada.');
      await combat.update({ system: { firstTurn: side, currentTurn: side } });
      // a rodada em que a fase mudou acaba ali
      if (combat.currentRoundTurnsTaken?.length) await combat.nextRound();
      await combat.unsetFlag(MODULE_ID, FLAG);
      return;
    }
    await combat.startCombat();
    if (!combat.started) return ui.notifications.warn('O combate não começou. Confira se há heróis e criaturas.');
    await combat.unsetFlag(MODULE_ID, FLAG);
    await confirmEncounter(combat);
    if (setting('staging')?.combat === combat.id) await game.settings.set(MODULE_ID, 'staging', {});
  } finally {
    decided = null;
  }
}

/* ------------------------------------------------------------------ rolagens */
/** Laço com nome diferente do líder (apelido, por exemplo): pergunta em vez de perder o bônus. */
export async function askBond(actor, leader) {
  const known = bondWith(actor, leader);
  const others = bondsOf(actor);
  if (known || !others.length) return known;
  const res = await Janela.wait({
    window: { title: 'Laço com quem lidera' },
    content: `<p>Nenhum Laço de ${esc(actor.name)} tem o nome de ${esc(leader.name)}. Algum destes é com ${esc(leader.name)}?</p>`,
    buttons: [
      ...others.map((b, i) => ({ action: `b${i}`, label: `${b.name || 'Sem nome'} +${num(b.strength)}`, callback: () => num(b.strength) })),
      { action: 'none', label: 'Nenhum', default: true, callback: () => 0 },
    ],
    rejectClose: false,
  });
  return num(res);
}

const rolling = new Set();
async function roll(combat, s, actor) {
  const { Checks, CheckConfiguration } = game.projectfu ?? {};
  if (!Checks?.supportCheck || !CheckConfiguration?.configure) throw Error('Teste do FU não encontrado.');
  const lead = actor.id === s.lead;
  const step = stepOf(s);
  if (!s.heroes.includes(actor.id) || rollOf(s, actor.id) || step !== (lead ? 'final' : 'support') || rolling.has(actor.id)) return;
  rolling.add(actor.id);
  try {
    const bond = lead ? 0 : await askBond(actor, game.actors.get(s.lead));
    const prepare = (check, label, difficulty) => {
      check.primary = 'dex';
      check.secondary = 'ins';
      if (initOf(actor)) check.modifiers.push({ label: 'FU.InitiativeBonus', value: initOf(actor) });
      check.additionalData[MARK] = { id: s.id, actor: actor.id, bond };
      CheckConfiguration.configure(check).setDifficulty(difficulty).setLabel?.(label);
    };
    if (!lead) {
      await Checks.supportCheck(actor, (check) => {
        prepare(check, 'Iniciativa · Apoio', SUPPORT);
        check.generateOpportunity = false;
        check.additionalData.supportCheck = { groupCheck: s.id, bond: [] };
      });
      return;
    }
    const help = helpFor(s);
    await Checks.attributeCheck(actor, { primary: 'dex', secondary: 'ins' }, null, (check) => {
      prepare(check, 'Iniciativa · Líder', s.difficulty);
      if (help.count) check.modifiers.push({ label: 'Apoios', value: help.count });
      if (help.bond) check.modifiers.push({ label: 'Laço mais forte', value: help.bond });
      const crit = num(actor.getFlag('projectfu', 'critThreshold.initiativeCheck'));
      if (crit) check.critThreshold = Math.min(check.critThreshold, crit);
    });
  } finally {
    rolling.delete(actor.id);
  }
}

/** Mestre responsável: um teste marcado chegou ao chat. Rolar de novo troca o resultado anterior. */
function onMessage(msg) {
  const mark = msg.flags?.projectfu?.Check?.additionalData?.[MARK];
  if (!mark || !isActiveGM()) return;
  const combat = Array.from(game.combats ?? []).find((c) => read(c)?.id === mark.id);
  const o = combat && checkOutcome(msg);
  if (!o) return;
  const entry = { id: mark.actor, total: o.total, crit: o.critical, fumble: o.fumble, bond: num(mark.bond) };
  edit(combat, mark.id, (s) => (s.heroes.includes(entry.id) ? { ...s, rolls: [...s.rolls.filter((r) => r.id !== entry.id), entry] } : null))
    .catch((err) => fail('iniciativa: resultado', err));
}

const lead = (combat, id, actorId) => edit(combat, id, (s) => (s.heroes.includes(actorId) && !s.rolls.length ? { ...s, lead: actorId } : null));

async function askDifficulty(combat, s) {
  const top = topFoe(combat);
  const res = await Janela.prompt({
    window: { title: 'Dificuldade da Iniciativa' },
    content: `<p>${top ? `Maior Iniciativa: ${esc(top.name)}, ${top.value}.` : ''} Mude se algum efeito alterar esse valor.</p><label>Dificuldade<input type="number" name="difficulty" value="${s.difficulty}" min="0" step="1"></label>`,
    ok: { label: 'Usar', callback: (_ev, button) => button.form.elements.difficulty.value },
    rejectClose: false,
  });
  const difficulty = Number(res);
  if (res === null || res === undefined || res === '' || !Number.isInteger(difficulty) || difficulty < 0) return;
  await edit(combat, s.id, (now) => ({ ...now, difficulty }));
}

/** Cliques da HUD. */
export async function initiativeClick(what, actorId) {
  const combat = game.combat;
  if (what === 'begin') return game.user.isGM && combat ? beginInitiative(combat) : null;
  const s = initiativeState();
  if (!s) return;
  const actor = game.actors.get(actorId);
  const gm = game.user.isGM;
  if (what === 'roll') return actor && (actor.isOwner || gm) ? roll(combat, s, actor) : null;
  if (what === 'lead') {
    if (gm) return lead(combat, s.id, actorId);
    if (actor?.isOwner && !s.lead) Bus.emit('inilead', { id: s.id, actor: actorId, user: game.user.id });
    return;
  }
  if (!gm) return;
  if (what === 'skip') return edit(combat, s.id, (now) => ({ ...now, skip: true }));
  if (what === 'difficulty') return askDifficulty(combat, s);
  if (what === 'back') return back(combat);
  if (what === 'start') return finish(combat, winnerOf(s));
  if (what === FRIENDLY || what === HOSTILE) return finish(combat, what);
}

export function initInitiative() {
  Hooks.on('createChatMessage', onMessage);
  Bus.on('inilead', (msg) => {
    if (!isActiveGM()) return;
    const combat = Array.from(game.combats ?? []).find((c) => read(c)?.id === msg.id);
    const user = game.users.get(msg.user);
    const actor = game.actors.get(msg.actor);
    // o primeiro que se oferece lidera; o mestre ainda pode trocar
    if (!combat || !user || !actor?.testUserPermission?.(user, 'OWNER') || read(combat).lead) return;
    lead(combat, msg.id, msg.actor).catch((err) => fail('iniciativa: líder', err));
  });
  // o sistema pergunta qual lado começa: com o teste feito, a resposta já existe
  wrap('firstTurn', foundry.applications.api.DialogV2, 'prompt', (ask) => function (options, ...rest) {
    if (decided && [options?.classes ?? []].flat().includes('dialog-first-turn')) return Promise.resolve(decided.side);
    return ask.call(this, options, ...rest);
  });
}
