import { buffs } from './features/interlude/camp.mjs';
/**
 * 0.23.0 — Exploração: regras de Viagem (Livro Básico p.106–109) e poderes dos heróis que mexem nela.
 * Só lê as fichas; quem aplica é explore.mjs, no cliente do mestre.
 */

/** Terrenos: nome na tela, dado de Viagem (nível de ameaça, LB p.107). */
export const TERRAINS = {
  estrada: { label: 'Estrada', die: 8 },
  campo: { label: 'Campo', die: 8 },
  bosque: { label: 'Bosque', die: 10 },
  colina: { label: 'Colina', die: 10 },
  rio: { label: 'Rio', die: 10 },
  floresta: { label: 'Floresta', die: 12 },
  montanha: { label: 'Montanha', die: 12 },
  pantano: { label: 'Pântano', die: 12 },
  mar: { label: 'Mar', die: 12 },
  deserto: { label: 'Deserto', die: 20 },
  gelo: { label: 'Gelo', die: 20 },
  assentamento: { label: 'Assentamento', die: 6 },
  ruina: { label: 'Ruína', die: 10 },
};
export const DEFAULT_TERRAIN = 'campo';
export const DICE = [6, 8, 10, 12, 20];
export const THREAT = { 6: 'MÍNIMO', 8: 'BAIXO', 10: 'MÉDIO', 12: 'ALTO', 20: 'MUITO ALTO' };

export const slug = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Poderes reconhecidos: fuid do projectfu (inglês) ou nome em português/inglês. */
const POWERS = {
  wellTraveled: ['well-traveled', 'well-travelled', 'viajante-experiente'],
  treasureHunter: ['treasure-hunter', 'cacador-de-tesouros'],
  resourceful: ['resourceful', 'pratico'],
  cooking: ['cooking','cookery','culinaria'],
  travelCook: ['traveling-cook', 'travelling-cook', 'wandering-chef', 'traveling-chef', 'cozinheiro-viajante'],
  grimoire: ['mysterious-grimoire', 'grimorio-misterioso'],
};

function findPower(actor, key) {
  const names = POWERS[key];
  for (const it of actor?.items ?? []) {
    const ids = [slug(it.system?.fuid), slug(it.name)];
    if (ids.some((id) => names.includes(id))) {
      const lvl = Number(it.system?.level?.value ?? 1);
      return { item: it, level: Number.isFinite(lvl) && lvl > 0 ? lvl : 1 };
    }
  }
  return null;
}

/** Heróis do grupo: ator Grupo do projectfu (system.characters) ou, sem ele, os personagens dos jogadores. */
export function partyHeroes(partyActor) {
  const out = [];
  const uuids = partyActor?.system?.characters;
  if (uuids && typeof uuids[Symbol.iterator] === 'function') {
    for (const u of uuids) {
      const a = u ? fromUuidSync(u) : null;
      if (a && a.type !== 'npc' && !out.includes(a)) out.push(a);
    }
  }
  if (!out.length) {
    for (const u of game.users) {
      if (!u.isGM && u.character && u.character.type !== 'npc' && !out.includes(u.character)) out.push(u.character);
    }
  }
  return out;
}

/** O que os heróis mudam na Viagem. */
export function travelMods(heroes) {
  const mods = { stepDown: null, discover: 1, discoverBy: null, resourceful: [], cartography: [], cook: [], grimoire: [], vehicles: [] };
  for (const a of heroes) {
    const wt = findPower(a, 'wellTraveled');
    if (wt && !mods.stepDown) mods.stepDown = a.name;
    const th = findPower(a, 'treasureHunter');
    if (th && th.level + 1 > mods.discover) {
      mods.discover = th.level + 1;
      mods.discoverBy = a.name;
    }
    const rs = findPower(a, 'resourceful');
    if (rs) mods.resourceful.push({ actor: a, level: rs.level });
    if (buffs(a).some(b=>b.key==='map')) mods.cartography.push(a.name);
    const ck = findPower(a, 'travelCook');
    if (ck && findPower(a, 'cooking')) mods.cook.push({ actor:a, name: a.name, level: ck.level });
    if (findPower(a, 'grimoire')) mods.grimoire.push(a.name);
    // veículo do Piloto (classFeature com multiplicador de distância)
    for (const it of a.items ?? []) {
      const m = Number(it.system?.data?.distanceMultiplier ?? 0);
      if (it.type === 'classFeature' && Number.isFinite(m) && m > 0) {
        mods.vehicles.push({id:it.uuid || a.id+'-'+it.id, label:it.name+' · '+a.name, mult:m});
      }
    }
  }
  return mods;
}

/** Dado final: maior ameaça do dia, um passo menor com Viajante Experiente (mínimo d6). */
export function finalDie(baseDie, mods) {
  let i = Math.max(0, DICE.indexOf(baseDie));
  if (mods.stepDown) i = Math.max(0, i - 1);
  return DICE[i];
}

export { hazardDamage } from './rules/table.mjs';

/** Meio de transporte: quantas marcas do caminho cabem num dia. */
export function transport(mods,id) {
  const choices = [{id:'walk',label:'A pé',mult:1},...mods.vehicles,{id:'air',label:'Transporte aéreo',mult:3}];
  return { choices, current:choices.find(v => v.id === id) ?? choices[0] };
}
