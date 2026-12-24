import { buffs } from './features/interlude/camp.mjs';
/**
 * 0.23.0 — Exploração: regras de Viagem (Livro Básico p.106–109) e poderes dos heróis que mexem nela.
 * Só lê as fichas; quem aplica é explore.mjs, no cliente do mestre.
 */

/** Terrenos do pincel: nome na tela, cor no editor, dado de Viagem (nível de ameaça, LB p.107). */
export const TERRAINS = {
  estrada: { label: 'Estrada', color: 0xf2e6c4, die: 8 },
  campo: { label: 'Campo', color: 0xe8c66a, die: 8 },
  bosque: { label: 'Bosque', color: 0x7fbf5a, die: 10 },
  colina: { label: 'Colina', color: 0xc9a25a, die: 10 },
  rio: { label: 'Rio', color: 0x59a8ff, die: 10 },
  floresta: { label: 'Floresta', color: 0x2f8f5a, die: 12 },
  montanha: { label: 'Montanha', color: 0xc0703a, die: 12 },
  pantano: { label: 'Pântano', color: 0x6f7f3a, die: 12 },
  mar: { label: 'Mar', color: 0x2a6fd6, die: 12 },
  deserto: { label: 'Deserto', color: 0xf0c060, die: 20 },
  gelo: { label: 'Gelo', color: 0xdff4ff, die: 20 },
  assentamento: { label: 'Assentamento', color: 0xff2fb4, die: 6 },
  ruina: { label: 'Ruína', color: 0xb07cff, die: 10 },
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

// Distância escolhida para o trecho. Só o mestre conhece o meio em uso.
export function transport(mods,id) {
  const choices = [{id:'walk',label:'A pé',mult:1},...mods.vehicles,{id:'air',label:'Transporte aéreo',mult:3}];
  return { choices, current:choices.find(v => v.id === id) ?? choices[0] };
}

/** Fim do dia de Viagem: o grupo sai de manhã e para no fim da tarde, a tempo de acampar. */
const DAY = 24 * 3600;
const STOP = 11 * 3600;

/** Hexágonos a pé em um dia de Viagem. O livro conta em dias (LB p.106); aqui cada hexágono vale um dia. */
export const hexPerDay = (st) => (Number(st?.hexPerDay) >= 1 ? Number(st.hexPerDay) : 1);
/** O que falta andar no dia de Viagem aberto, em hexágonos a pé. */
export const travelLeft = (st) => {
  const left = Number(st?.travelLeft) || 0;
  return left < 1e-8 ? hexPerDay(st) : Math.min(left, hexPerDay(st));
};
/** Quantos hexágonos o meio de transporte ainda anda antes de o dia fechar. */
export const hexesLeft = (st, mult) => Math.ceil(travelLeft(st) * mult - 1e-8);

/** Quando vem a próxima rolagem, para o painel do mestre. */
export const travelWait = (paid, hexes) => {
  const many = `${hexes} hexágonos`;
  if (paid) return hexes === 1 ? 'Já feita: vale para o próximo hexágono' : `Já feita: vale pelos próximos ${many}`;
  return hexes === 1 ? 'Ao entrar no próximo hexágono' : `Daqui a ${many}`;
};

/**
 * Um hexágono andado. due: o dia de Viagem fechou, hora do teste. stop: chegou a um destino; o resto do dia
 * conta inteiro (LB p.106). seconds: quanto o relógio anda, repartindo o dia pelos hexágonos que cabem nele.
 */
export function travelStep(st, mult, { now = 0, stop = false } = {}) {
  const steps = hexesLeft(st, mult);
  const due = stop || steps <= 1;
  const until = ((STOP - (now % DAY) + DAY) % DAY) || DAY;
  return { due, travelLeft: due ? 0 : travelLeft(st) - 1 / mult, seconds: Math.round(due ? until : until / steps) };
}

// Índice curto para a consulta do mestre, Guia do Mestre pp. 24–27. Nada é aplicado pelo sorteio.
const ideas={
  perigo:[
    'Distorção mágica na paisagem','Avaria no transporte','Avanço de um plano do vilão',
    'Roubo de um objeto essencial','Ataque de feras ou plantas · lutar ou acalmá-las',
    'Bloqueio da passagem','Aparição na névoa','Infestação nos suprimentos',
    'Perseguição por uma patrulha','Envenenamento de um herói',
    'Confronto com um vilão menor','Montarias assustadas','Pedido de socorro de um fugitivo',
    'Caçadores de recompensas no encalço','Teste da nova arma de um vilão',
    'Mortos-vivos no antigo campo de batalha','Provação imposta por uma entidade local',
    'Povoado sob ataque','Região corrompida ou assombrada','Abusos cometidos por aliados'
  ],
  descoberta:[
    'Mina abandonada com materiais','Águas ligadas ao rio das almas','Mercador itinerante com desconto',
    'Atalho em uma antiga construção','Ajuda de um admirador','Criatura sábia em busca de histórias',
    'Estalagem à beira da estrada','Montaria perdida ou veículo abandonado','Rebeldes iniciantes',
    'Ruína com um tesouro','Aldeia de um ferreiro excepcional','Caravana de artistas ou mercadores',
    'Hospitalidade de uma bruxa','Destroços de aeronave','Fadas que protegem a região',
    'Encontro com uma cartógrafa','Comunidade de constructos','Espírito de um guerreiro ermitão',
    'Reencontro com um conhecido','Viajantes de uma terra voadora'
  ]
};
export function travelIdea(kind,n){
  const title=ideas[kind]?.[n-1];
  if(!title) return '';
  return 'd20 → '+n+' · '+title+' · Guia do Mestre, p. '+((kind==='perigo'?24:26)+(n>10?1:0));
}
