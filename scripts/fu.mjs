import { inCrisis } from './rules/table.mjs';
export { inCrisis };
/**
 * Ponte com o sistema Fabula Ultima (projectfu 5.x).
 * Tudo que lê combate, turnos, recursos e itens, e tudo que executa ações, passa por aqui.
 */
import { MODULE_ID, num } from './util.mjs';
import { wrapGetter, missing } from './core/patches.mjs';
import { quiet } from './core/log.mjs';

import { FRIENDLY, isHero, actorKey } from './state/combat.mjs';
export { FRIENDLY, HOSTILE, isHero, activeCombatant, turnsLeftMap, roundState, currentSide, turnInfo, outOfFight, combatState, turnKey } from './state/combat.mjs';
export { advanceRound, finishIfOnlyDefeated, startTurn, endTurn } from './features/combat/turns.mjs';

/* ------------------------------------------------------------------ */
/* Combate e turnos                                                    */
/* ------------------------------------------------------------------ */

/** Combate iniciado na cena aberta (ou null). */
export function activeCombat() {
  const c = game.combat;
  if (!c || !c.started) return null;
  if (c.scene && canvas?.scene && c.scene.id !== canvas.scene.id) return null;
  return c;
}

/** Combate na cena aberta, iniciado ou não (para o mestre preparar). */
export function sceneCombat() {
  const c = game.combat;
  if (!c) return null;
  if (c.scene && canvas?.scene && c.scene.id !== canvas.scene.id) return null;
  return c;
}

/**
 * O FU decide o lado pelo token (disposição). Herói sem token na cena viraria "inimigo".
 * Aqui: personagem (character) sem token é sempre do grupo.
 */
export function patchFaction() {
  const cls = CONFIG.Combatant?.documentClass;
  if (!cls) return missing('fu.faction', 'CONFIG.Combatant.documentClass não existe');
  wrapGetter('fu.faction', cls.prototype, 'faction', (original) => function () {
    if (!this.token && this.actor?.type === 'character') return FRIENDLY;
    return original.call(this);
  });
}

/** Heróis do combate (um por ator), na ordem do combate. */
export function partyOf(combat) {
  const seen = new Set();
  const out = [];
  for (const c of combat?.combatants ?? []) {
    if (!isHero(c) || seen.has(actorKey(c.actor))) continue;
    if (c.hidden && !game.user.isGM) continue;
    seen.add(actorKey(c.actor));
    out.push(c);
  }
  return out;
}

/** Criaturas do combate (cada combatente). */
export function foesOf(combat) {
  return [...(combat?.combatants ?? [])].filter((c) => c.actor && !isHero(c) && (game.user.isGM || !c.hidden));
}

/* ------------------------------------------------------------------ */
/* Atores: recursos e condições                                        */
/* ------------------------------------------------------------------ */

export function res(actor) {
  const r = actor?.system?.resources ?? {};
  const pair = (x) => ({ value: num(x?.value), max: num(x?.max) });
  return { hp: pair(r.hp), mp: pair(r.mp), ip: pair(r.ip), fp: num(r.fp?.value) };
}

const STATUS_PT = {
  shaken: 'ABALADO', dazed: 'ATORDOADO', enraged: 'FURIOSO', poisoned: 'ENVENENADO', slow: 'LENTO', weak: 'FRACO',
  guard: 'GUARDA', provoked: 'PROVOCADO', invisible: 'INVISÍVEL', sleep: 'DORMINDO', flying: 'VOANDO', ko: 'NOCAUTE', 'osc-vantagem': '+4 NO TESTE',
};

/** Condições com ícone (CONFIG.statusEffects do sistema) e nome em português. */
export function statusIcons(actor) {
  const out = [];
  const { hp } = res(actor);
  if (hp.max > 0 && hp.value <= 0) out.push({ id: 'ko', label: 'NOCAUTE', img: '' });
  else if (inCrisis(actor)) out.push({ id: 'crisis', label: 'CRISE', img: '' });
  const list = CONFIG.statusEffects ?? [];
  for (const id of actor?.statuses ?? []) {
    if (id === 'crisis' || id === 'ko') continue;
    const def = list.find((x) => x.id === id);
    let label = STATUS_PT[id];
    if (!label && def?.name) label = String(game.i18n?.localize?.(def.name) ?? def.name).toUpperCase();
    if (!label) continue;
    out.push({ id, label, img: def?.img ?? def?.icon ?? '' });
  }
  return out;
}

export function className(actor) {
  const cls = actor?.itemTypes?.class ?? [];
  if (!cls.length) return '';
  const top = [...cls].sort((a, b) => num(b.system?.level?.value) - num(a.system?.level?.value))[0];
  return top?.name ?? '';
}

export const RANK_PT = { soldier: 'SOLDADO', elite: 'ELITE', champion: 'CAMPEÃO', companion: 'COMPANHEIRO', custom: '' };
export const VILLAIN_PT = { minor: 'VILÃO MENOR', major: 'VILÃO', supreme: 'VILÃO SUPREMO' };

/* ------------------------------------------------------------------ */
/* Ações                                                               */
/* ------------------------------------------------------------------ */

export const WEAPON_TYPES = ['weapon', 'customWeapon'];

/** Armas equipadas (mão principal, secundária, fantasma) ou ataques básicos da criatura. */
export function attacksOf(actor) {
  const s = actor?.system;
  if (!s) return [];
  const pick = (slot) => {
    const id = s.equipped?.[slot];
    const it = id ? actor.items.get(id) : null;
    return it && WEAPON_TYPES.includes(it.type) ? it : null;
  };
  if (actor.type === 'npc' && !s.useEquipment?.value) return [...(actor.itemTypes?.basic ?? [])];
  const list = [...new Set([pick('mainHand'), pick('offHand'), pick('phantom')])].filter(Boolean);
  list.push(...(actor.itemTypes?.basic ?? []));
  if (list.length || actor.type === 'npc') return list;
  // personagem sem arma equipada: Ataque Desarmado (vem com todo personagem) ou qualquer arma da ficha
  const weapons = actor.items.filter((it) => WEAPON_TYPES.includes(it.type));
  const unarmed = weapons.find((it) => it.system?.fuid === 'unarmed-strike' || /desarmad|unarmed/i.test(it.name));
  return unarmed ? [unarmed] : weapons;
}

const sortByName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');

export function spellsOf(actor) {
  return [...(actor?.itemTypes?.spell ?? [])].sort(sortByName);
}

export function skillsOf(actor) {
  const t = actor?.itemTypes ?? {};
  return [...(t.skill ?? []), ...(t.heroic ?? []), ...(t.miscAbility ?? [])].sort(sortByName);
}

/** Um poder que o herói tem (NP 1 ou mais), pelo código do sistema ou pelo nome. */
export function skillNamed(actor, fuid, name) {
  return Array.from(actor?.items ?? []).find((i) => ['skill', 'heroic', 'miscAbility'].includes(i.type)
    && (i.system?.fuid === fuid || name.test(String(i.name).trim())) && (i.type !== 'skill' || num(i.system?.level?.value) > 0)) ?? null;
}

export function consumablesOf(actor) {
  return [...(actor?.itemTypes?.consumable ?? [])].sort(sortByName);
}

/** Custo de PM/PI/PV de um item. */
export function costOf(item) {
  const s = item?.system ?? {};
  if (item?.type === 'consumable') return { amount: num(s.ipCost?.value), resource: 'ip', perTarget: false };
  const amount = String(s.cost?.amount ?? '').trim();
  if (!amount) return null;
  return { amount, resource: s.cost?.resource || 'mp', perTarget: !!s.cost?.perTarget };
}

const RES_PT = { mp: 'PM', ip: 'PI', hp: 'PV', fp: 'PF', zeropower: 'ZP', exp: 'XP' };

export function costText(item) {
  const c = costOf(item);
  if (!c || c.amount === '' || c.amount === 0) return '';
  return `${c.amount}${c.perTarget ? '/alvo' : ''} ${RES_PT[c.resource] ?? String(c.resource).toUpperCase()}`;
}

/** O ator tem recurso para pagar? (só quando o custo é um número simples) */
export function canAfford(actor, item) {
  const c = costOf(item);
  if (!c) return true;
  const n = Number(c.amount);
  if (!Number.isFinite(n)) return true;
  const r = res(actor);
  const have = c.resource === 'fp' ? r.fp : r[c.resource]?.value;
  return have === undefined ? true : have >= n;
}

/** Corpo a corpo ou à distância. A arma personalizada guarda o tipo direto, sem `.value`. */
export const reachOf = (item) => item?.system?.type?.value ?? item?.system?.type;

/** Habilidades que dão um alvo a mais ao ataque com arma (LB: Chuva de Lâminas e Barragem). */
const EXTRA_TARGET = { melee: ['bladestorm', /^(bladestorm|chuva de l[âa]minas)$/i], ranged: ['barrage', /^(barrage|barragem)$/i] };
const EXTRA_COST = 10;

/**
 * Alvos de um ataque com arma: `free` sem pagar nada, `max` pagando a habilidade `by`.
 * O ProjectFU não tem campo para Multi em arma: ele vem escrito na qualidade.
 */
export function weaponTargets(item) {
  const text = String(item.system?.quality?.value ?? item.system?.quality ?? '');
  const free = Math.max(1, num(text.match(/\bmulti\s*\(?\s*(\d)/i)?.[1]));
  const raise = EXTRA_TARGET[reachOf(item)];
  const by = free < 3 && raise && item.actor?.type === 'character' ? skillNamed(item.actor, ...raise) : null;
  return by ? { free, max: free + 1, by, cost: EXTRA_COST } : { free, max: free, by: null, cost: 0 };
}

/**
 * Regra de alvo do item: self | single | multiple | weapon | special, com o máximo.
 * Armas e ataques básicos: um alvo.
 */
export function targetRule(item) {
  if (!item) return { rule: 'single', max: 1 };
  const own = item.type === 'basic' && item.flags?.[MODULE_ID];
  // Defesas temporárias: depois da Crise, o ataque normal acerta um alvo a mais
  const wide = own && own.attackSlot === 0 && item.actor?.flags?.[MODULE_ID]?.forge?.receita?.chefe === 'defesas' && inCrisis(item.actor);
  const multi = own ? num(own.multi) + (wide ? (num(own.multi) ? 1 : 2) : 0) : 0;
  if (multi >= 2) return { rule: 'multiple', max: multi };
  const t = item.system?.targeting;
  if (!t?.rule && WEAPON_TYPES.includes(item.type)) {
    const { free, max, cost } = weaponTargets(item);
    const reach = max > free && res(item.actor).mp.value < cost ? free : max;
    return reach > 1 ? { rule: 'multiple', max: reach } : { rule: 'single', max: 1 };
  }
  if (!t?.rule && item.type === 'basic') return { rule: 'single', max: 1 };
  const rule = t?.rule ?? 'special';
  if (rule === 'self') return { rule, max: 0 };
  if (rule === 'single' || rule === 'weapon') return { rule, max: 1 };
  if (rule === 'multiple' && num(t.max)>0) return { rule, max: num(t.max) };
  return { rule: 'special', max: 0 };
}

export function targetText(item) {
  const { rule, max } = targetRule(item);
  if (WEAPON_TYPES.includes(item?.type)) {
    const w = weaponTargets(item);
    if (w.by && max > w.free) return `${w.free > 1 ? `até ${w.free} alvos` : 'alvo único'}, ou ${max} com ${w.by.name} (+${w.cost} PM)`;
  }
  if (rule === 'self') return 'em si';
  if (rule === 'multiple') return `até ${max} alvos`;
  if (rule === 'special') return 'alvo especial';
  return 'alvo único';
}

const ATTR_PT = { dex: 'DES', ins: 'AST', mig: 'VIG', wlp: 'VON' };
const DMG_PT = {
  physical: 'físico', air: 'ar', bolt: 'raio', dark: 'trevas', earth: 'terra', fire: 'fogo', ice: 'gelo', light: 'luz', poison: 'veneno', untyped: 'sem tipo',
};

/** Linha de resumo do item (rodapé da lista): "Dano de gelo · alvo único · Teste: AST + VON". */
export function isOffensive(item) {
  const s = item?.system ?? {};
  const flag = v => (v?.value ?? v) === true;
  return ['basic', 'weapon', 'customWeapon'].includes(item?.type) || flag(s.isOffensive)
    || flag(s.rollInfo?.damage?.hasDamage) || flag(s.damage?.hasDamage)
    || (item?.type === 'spell' && flag(s.hasRoll) && !flag(s.rollInfo?.resource?.hasResource));
}

/** Tipo de dano do item, ou vazio quando ele não causa dano. */
export function damageTypeOf(item) {
  const s = item?.system ?? {};
  const weaponish = WEAPON_TYPES.includes(item?.type) || item?.type === 'basic';
  const hasDmg = weaponish ? s.hasDamage !== false : !!(s.rollInfo?.damage?.hasDamage?.value ?? s.damage?.hasDamage?.value);
  return hasDmg ? s.damageType?.value ?? s.rollInfo?.damage?.type?.value ?? s.damage?.type?.value ?? '' : '';
}

export function summaryOf(item) {
  const s = item?.system ?? {};
  const parts = [];
  const weaponish = WEAPON_TYPES.includes(item?.type) || item?.type === 'basic';
  const dmg = damageTypeOf(item);
  if (DMG_PT[dmg]) parts.push(`Dano de ${DMG_PT[dmg]}`);
  if (item?.type !== 'consumable') parts.push(targetText(item));
  const a = item?.type === 'spell' ? s.rollInfo?.attributes ?? s.attributes : s.attributes ?? s.rollInfo?.attributes;
  const p = a?.primary?.value;
  const q = a?.secondary?.value;
  const rolls = weaponish || !!s.hasRoll?.value;
  if (rolls && ATTR_PT[p] && ATTR_PT[q]) parts.push(`Teste: ${ATTR_PT[p]} + ${ATTR_PT[q]}`);
  if (s.opportunity) parts.push(`Oportunidade: ${s.opportunity}`);
  return parts.join(' · ');
}

export { basicAction, useItem, targetData, patchTargets, clearTargets, recentTargets } from './bridges/projectfu-actions.mjs';

export const hasGuard = (actor) => !!actor?.statuses?.has?.('guard');

/** Quem provocou a criatura (efeito "provoked"), pela origem ou pela fonte que o ProjectFU anota,, se der para saber. */
export function provoker(actor) {
  if (!actor?.statuses?.has?.('provoked')) return null;
  for (const e of actor.effects ?? []) {
    if (e.disabled || e.isSuppressed || !e.statuses?.has?.('provoked')) continue;
    try {
      const from = e.origin || e.flags?.projectfu?.Source?.actorUuid;
      const o = from ? fromUuidSync(from) : null;
      const a = o?.actor ?? (o?.documentName === 'Actor' ? o : null);
      if (a) return a;
    } catch (err) {
      quiet('fu: origem inválida', err);
    }
  }
  return true; // provocada, mas sem saber por quem
}

export const FLAG_ART = 'cutinArt';
/** Arte do busto e do cut-in: escolhida > imagem do ator > token. */
export function artOf(actor, combatant = null) {
  return (
    actor?.getFlag?.(MODULE_ID, FLAG_ART) ||
    actor?.img ||
    combatant?.token?.texture?.src ||
    'icons/svg/mystery-man.svg'
  );
}

/* ------------------------------------------------------------------ */
/* NPCs para o gerador de encontros                                    */
/* ------------------------------------------------------------------ */

const numOr = (v, d) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);

/** Campos do índice de compêndio que o gerador precisa (evita carregar fichas inteiras). */
export const NPC_INDEX_FIELDS = [
  'system.level.value', 'system.rank.value', 'system.rank.replacedSoldiers',
  'system.role.value', 'system.species.value', 'system.villain.value',
];

/**
 * Perfil de um NPC (ficha ou entrada de índice). soldiers = quantos soldados ele vale
 * (LB p.294-295: elite = 2, campeão = quantos substitui), que é também o número de turnos dele por rodada.
 */
export function npcProfile(doc) {
  const s = doc?.system ?? {};
  const rank = s.rank?.value ?? 'soldier';
  const soldiers = rank === 'soldier' ? 1 : rank === 'elite' ? 2 : rank === 'champion' ? Math.max(1, numOr(s.rank?.replacedSoldiers, 1)) : 0;
  return {
    level: numOr(s.level?.value, 5),
    rank,
    soldiers,
    role: s.role?.value ?? 'custom',
    species: s.species?.value ?? '',
    villain: s.villain?.value || '',
  };
}

/* ------------------------------------------------------------------ */
/* Perigos e descobertas da Viagem                                      */
/* ------------------------------------------------------------------ */

export const DMG_TYPES_PT = { physical: 'físico', air: 'ar', bolt: 'raio', dark: 'trevas', earth: 'terra', fire: 'fogo', ice: 'gelo', light: 'luz', poison: 'veneno' };
export const HAZARD_STATUS = { dazed: 'Atordoado', shaken: 'Abalado', slow: 'Lento', weak: 'Fraco', enraged: 'Furioso', poisoned: 'Envenenado' };

/**
 * Dano de perigo num herói, com Afinidade (LB: vulnerável ×2, resistente ½, imune 0, absorção cura).
 * Devolve { hp, loss } (loss < 0 = cura por absorção).
 */
export async function applyHazardDamage(actor, amount, type) {
  const hp = actor?.system?.resources?.hp;
  if (!hp) return null;
  const aff = numOr(actor.system?.affinities?.[type]?.current, 0);
  let loss = amount;
  if (aff === -1) loss = amount * 2;
  else if (aff === 1) loss = Math.floor(amount / 2);
  else if (aff === 2) loss = 0;
  else if (aff === 3) loss = -amount;
  const max = numOr(hp.max, hp.value);
  const before=numOr(hp.value,0);
  const value = Math.max(0, Math.min(max, before - loss));
  await actor.update({ 'system.resources.hp.value': value });
  return { hp:value, loss:before-value, aff };
}

/** Condição (status do FU) num ator. */
export async function applyStatus(actor, id) {
  if (!actor?.toggleStatusEffect) return false;
  if (actor.statuses?.has?.(id)) return true;
  await actor.toggleStatusEffect(id, { active: true });
  return true;
}

/** Perde Pontos de Inventário (não passa de 0). */
export async function loseIP(actor, n) {
  const ip = actor?.system?.resources?.ip;
  if (!ip) return null;
  const value = Math.max(0, numOr(ip.value, 0) - n);
  await actor.update({ 'system.resources.ip.value': value });
  return value;
}

/** Soma zênites no fundo do grupo (ator party) ou, sem ele, divide entre os heróis. */
export async function addZenit(party, heroes, amount) {
  if (party?.system?.resources?.zenit) {
    await party.update({ 'system.resources.zenit.value': numOr(party.system.resources.zenit.value, 0) + amount });
    return [party.name];
  }
  const each = Math.floor(amount / Math.max(1, heroes.length));
  for (const h of heroes) {
    if (h.system?.resources?.zenit) await h.update({ 'system.resources.zenit.value': numOr(h.system.resources.zenit.value, 0) + each });
  }
  return heroes.map((h) => h.name);
}

/** Abre o teste em grupo do próprio FU (líder + apoios no chat, Laços). */
export function promptGroupCheck(leader) {
  Hooks.callAll('promptGroupCheckCalled', leader);
}

/**
 * Resultado de um teste vindo do chat (flag projectfu.Check). Sucesso: crítico, ou total ≥ dificuldade
 * sem falha crítica (LB). Devolve null se a mensagem não é um teste.
 */
export function checkOutcome(msg) {
  const c = msg?.getFlag?.('projectfu', 'Check');
  if (!c) return null;
  const diff = numOr(c.additionalData?.difficulty, 0);
  const total = numOr(c.result, 0);
  const pass = c.critical ? true : c.fumble ? false : diff ? total >= diff : null;
  return { type: c.type, actorUuid: c.actorUuid, total, diff, pass, critical: !!c.critical, fumble: !!c.fumble };
}

/** Recompensa média por sessão e valor máximo de item (LB p.264). */
export function rewardGuide(level, nPC) {
  const rows = [
    [40, null, [2000, 3000, 4000]],
    [30, 2000, [1600, 2400, 3200]],
    [20, 1500, [1000, 1500, 2000]],
    [10, 1000, [800, 1200, 1800]],
    [0, 500, [500, 750, 1000]],
  ];
  const r = rows.find(([min]) => level >= min) ?? rows[rows.length - 1];
  const avg = r[2][Math.min(2, Math.max(0, nPC - 2))];
  return { avg, maxItem: r[1] };
}

/* ------------------------------------------------------------ 0.25.0: assentamentos e descanso */

/** Zênites disponíveis: fundo do grupo (ator party) ou soma dos heróis. */
export function zenitOf(party, heroes) {
  if (party?.system?.resources?.zenit) return numOr(party.system.resources.zenit.value, 0);
  return heroes.reduce((s, h) => s + numOr(h.system?.resources?.zenit?.value, 0), 0);
}

/**
 * Paga zênites: do fundo do grupo ou, sem ele, cada herói paga a parte dele (perHero[id]).
 * Devolve false (sem cobrar nada) se não houver dinheiro bastante.
 */
export async function spendZenit(party, heroes, total, perHero = null) {
  if (total <= 0) return true;
  if (party?.system?.resources?.zenit) {
    const have = numOr(party.system.resources.zenit.value, 0);
    if (have < total) return false;
    await party.update({ 'system.resources.zenit.value': have - total });
    return true;
  }
  const share = perHero ?? Object.fromEntries(heroes.map((h) => [h.id, Math.ceil(total / Math.max(1, heroes.length))]));
  if (heroes.some((h) => numOr(h.system?.resources?.zenit?.value, 0) < (share[h.id] ?? 0))) return false;
  for (const h of heroes) {
    const n = share[h.id] ?? 0;
    if (n > 0) await h.update({ 'system.resources.zenit.value': numOr(h.system.resources.zenit.value, 0) - n });
  }
  return true;
}

/** Descanso do LB p.90: PV e PM cheios e sem condições. PI não volta (LB p.105). */
export async function restHero(actor) {
  if (!actor) return;
  if (typeof actor.rest === 'function') await actor.rest(false);
  else {
    const r = actor.system?.resources ?? {};
    await actor.update({ 'system.resources.hp.value': r.hp?.max, 'system.resources.mp.value': r.mp?.max });
  }
  for (const id of Object.keys(HAZARD_STATUS)) {
    if (actor.statuses?.has?.(id)) await actor.toggleStatusEffect(id, { active: false });
  }
}

/** Recarga de PI comprada (10z por ponto, LB p.105 e 125). Devolve quantos pontos cabem. */
export function ipRoom(actor) {
  const ip = actor?.system?.resources?.ip;
  return ip ? Math.max(0, numOr(ip.max, 0) - numOr(ip.value, 0)) : 0;
}
export async function gainIP(actor, n) {
  const ip = actor?.system?.resources?.ip;
  if (!ip || n <= 0) return 0;
  const add = Math.min(n, ipRoom(actor));
  await actor.update({ 'system.resources.ip.value': numOr(ip.value, 0) + add });
  return add;
}

/* ------------------------------------------------------------ 0.27.0: Interlúdio */

/** Pares de emoção de um Laço (LB p.56): uma de cada par, no máximo 3. */
export const BOND_PAIRS = {
  admInf: [['admiration', 'Admiração'], ['inferiority', 'Inferioridade']],
  loyMis: [['loyalty', 'Lealdade'], ['mistrust', 'Desconfiança']],
  affHat: [['affection', 'Afeto'], ['hatred', 'Ódio']],
};
export const BOND_MAX = 6;
export const emotionPt = (v) => Object.values(BOND_PAIRS).flat().find(([k]) => k === v)?.[1] ?? v;

/** Laços como objetos simples { name, admInf, loyMis, affHat, bonus }. */
export function bondsOf(actor) {
  return (actor?.system?.bonds ?? []).map((b) => ({ name: b.name ?? '', admInf: b.admInf ?? '', loyMis: b.loyMis ?? '', affHat: b.affHat ?? '', bonus: b.bonus ?? null }));
}
/** A maior força de Laço do herói. */
export const topBond = (actor) => Math.max(0, ...Array.from(actor?.system?.bonds ?? [], (b) => num(b.strength)));
export async function writeBonds(actor, bonds) {
  await actor.update({ 'system.bonds': bonds.slice(0, BOND_MAX) });
}

/** Atividades de Acampamento (regra opcional do Natural Fantasy p.130): itens optionalFeature do tipo campActivity. */
export function campActivitiesOf(actor) {
  return (actor?.items ?? [])
    .filter((i) => i.type === 'optionalFeature' && String(i.system?.data?.type ?? i.system?.optionalType ?? '').includes('campActivity'))
    .map((i) => ({ id: i.id, name: i.name, desc: String(i.system?.data?.description ?? i.system?.description ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
}

/** Pontos de Fabula (heróis) ou de Ultima (vilões): o sistema guarda os dois em resources.fp. */
export const fpOf = (actor) => numOr(actor?.system?.resources?.fp?.value, 0);
export const isVillain = (actor) => actor?.type === 'npc' && !!actor.system?.villain?.value;

/* ------------------------------------------------------------------ ações de alvo do chat (18/12) */
// O FU desenha, em cada mensagem de teste, um botão por alvo (aplicar dano, recurso, efeito). O Otherside
// não refaz essa regra: o painel de resultado só aperta o mesmo botão que está no chat. Fonte conferida:
// projectfu 5.0 templates/chat/partials/chat-actions.hbs (a[data-action][data-id=<uuid do alvo>]) e
// module/pipelines/damage-pipeline.mjs (ouvinte em renderChatMessageHTML).
export const CHAT_TARGET_ACTIONS = { applyDamage: 'APLICAR DANO', updateResource: 'APLICAR', applyEffect: 'APLICAR EFEITO', clearEffect: 'CURAR CONDIÇÕES' };

/** Elementos de chat (log e avisos) já desenhados para esta mensagem. */
export function chatNodes(msgId) {
  return [...document.querySelectorAll(`[data-message-id="${CSS.escape(String(msgId))}"]`)].filter((n) => n.isConnected);
}

/**
 * Ações aplicáveis e indicação de erro em todos os alvos.
 * Lê o HTML do próprio FU (a mensagem pode ainda não estar no log).
 */
function chatButtons(node) {
  return [...node.querySelectorAll('a[data-action]')].filter(a =>
    (Object.hasOwn(CHAT_TARGET_ACTIONS, a.dataset.action) || a.dataset.action === 'applyResourceLoss' ||
      a.matches('.pfu-tags > a[data-fields]')) &&
    !a.closest('[hidden], [aria-hidden="true"], [aria-disabled="true"], .disabled') &&
    getComputedStyle(a).display !== 'none');
}

/** Campos de um botão do FU (StringUtils.toBase64 do sistema). */
export function unpackFields(fields) {
  try {
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(fields), c => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

function buttonKey(a) {
  const d = a.dataset;
  return JSON.stringify([d.action,d.id,d.fields,d.actor,d.item,d.resource,d.amount,d.actorId,d.effectId]);
}

/** [botão, chave, vez]. Quem protege um aliado e já era alvo aparece duas vezes, com dois botões iguais. */
function keyed(node) {
  const times = new Map();
  return chatButtons(node).map((a) => {
    const base = buttonKey(a);
    const n = times.get(base) ?? 0;
    times.set(base, n + 1);
    return [a, n ? `${base}#${n}` : base, n];
  });
}

export function chatTargetActions(msgId) {
  const out = [], seen = new Set();
  let miss = false, other = false;
  for (const node of chatNodes(msgId)) {
    for (const target of node.querySelectorAll('.targets .target, .flexrow > .target')) {
      if (target.classList.contains('miss')) miss = true;
      else other = true;
    }
    for (const [a, key, n] of keyed(node)) {
      const { action, tooltip: tip = '', effectId } = a.dataset;
      // actorId manda no id: é o botão de quem agiu (Agonia, Consumir), que não depende de acertar o alvo
      const own = a.dataset.actorId, uuid = own || a.dataset.id;
      if (action === 'targetSingle') continue; // ping no mapa, sem efeito a aplicar
      // o dom que mudou o dano avança o Relógio Mental uma vez, não uma por alvo
      if (action === 'advanceProgress' && out.some((r) => r.action === action && r.fields === a.dataset.fields)) continue;
      if (seen.has(key)) continue;
      seen.add(key);
      const target = uuid && !own ? a.closest('.flexrow')?.querySelector('.target') : null;
      if (target?.classList.contains('miss')) continue;
      const doc = uuid ? fromUuidSync(uuid) : null;
      const spend = action === 'applyResourceLoss';
      const label = a.textContent.trim().replace(/\s+/g, ' ') || CHAT_TARGET_ACTIONS[action] || tip || action;
      const name = uuid ? (doc?.actor ?? doc)?.name ?? target?.textContent?.trim()?.split('\n')[0] ?? 'Alvo'
        : spend ? 'Custo' : '';
      out.push({ key, n, action, uuid, label, tip, name, spend, payer: a.dataset.actor, resource: a.dataset.resource, amount: num(a.dataset.amount), own: !!own, effectId, fields:a.dataset.fields,
        result: target?.classList.contains('hit') ? 'hit' : null });
    }
  }
  const same = (a, b) => a.action === b.action && a.fields === b.fields && a.effectId === b.effectId;
  const hurts = out.some(r => r.action === 'applyDamage');
  const rows = [];
  for (const r of out) {
    if (r.spend || r.own) { rows.push(r); continue; }
    const gain = r.action === 'updateResource' && num(unpackFields(r.fields)?.amount) > 0;
    // cura junto de um ataque (Gambito da Dama) vai para um aliado escolhido, não para o inimigo mirado
    const elsewhere = hurts && gain && out.some(t => !t.uuid && same(t, r));
    if (r.uuid) { if (!elsewhere) rows.push(r); continue; }
    if (!elsewhere && out.some(t => t.uuid && same(t, r))) continue;
    // sem alvo certo, o painel pergunta quem recebe: o FU só usaria o token selecionado, e herói pode não ter token
    const kind = r.action === 'updateResource' ? (gain ? 'gain' : 'loss') : r.action === 'applyDamage' ? 'damage' : 'effect';
    const status = globalThis.CONFIG?.statusEffects?.some?.(e => e.id === r.effectId) ? r.effectId : null;
    rows.push(CHAT_TARGET_ACTIONS[r.action] || r.action === 'oscEndSpells' ? { ...r, pick: true, kind: r.action === 'clearEffect' ? 'gain' : kind, status } : r);
  }
  return { rows, allMiss: miss && !other };
}

// Encaminha ao mesmo controle autorizado no chat, sem duplicar regras do ProjectFU.
export function runChatTargetAction(msgId, key, ev, toUuid = null) {
  for (const node of chatNodes(msgId)) {
    const a = keyed(node).find(([, k]) => k === key)?.[0];
    if (!a) continue;
    const { shiftKey, ctrlKey, altKey, metaKey } = ev;
    const press = () => a.dispatchEvent(new MouseEvent('click', { bubbles:true, cancelable:true, shiftKey, ctrlKey, altKey, metaKey }));
    if (!toUuid) press();
    else {
      // o ProjectFU lê o alvo do botão no instante do clique; depois o botão volta a ser o que era
      a.dataset.id = a.dataset.actorId = toUuid;
      try { press(); } finally { delete a.dataset.id; delete a.dataset.actorId; }
    }
    return true;
  }
  return false;
}
