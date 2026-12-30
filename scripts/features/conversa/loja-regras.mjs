/**
 * Regras da loja, sem tocar em tela nem em ficha: o que o item é, quanto vale e o que muda em quem o equipa.
 * Livro Básico, pp. 122 a 133: usado vale metade; artefato não se compra nem se vende; item marcial pede a classe certa.
 */
import { DMG_TYPES_PT } from '../../fu.mjs';

export const PI_PRECO = 10;
export const USADO = 50;
const ATTR = { dex: 'DES', ins: 'AST', mig: 'VIG', wlp: 'VON' };
/** Na ordem em que aparecem na loja. */
export const TIPOS = { weapon: 'Arma', customWeapon: 'Arma', armor: 'Armadura', shield: 'Escudo', accessory: 'Acessório', consumable: 'Consumível', treasure: 'Tesouro' };
/** Os nomes do livro em português para os itens básicos do compêndio do sistema. */
export const NOMES = {
  staff: 'Cajado', tome: 'Tomo', crossbow: 'Besta', shortbow: 'Arco curto', 'iron-knuckle': 'Soqueira de ferro', 'steel-dagger': 'Adaga de aço', pistol: 'Pistola', 'chain-whip': 'Chicote de correntes',
  'iron-hammer': 'Martelo de ferro', broadaxe: 'Machado largo', waraxe: 'Machado de guerra', 'light-spear': 'Lança leve', 'heavy-spear': 'Lança pesada', 'bronze-sword': 'Espada de bronze', greatsword: 'Montante', katana: 'Katana', rapier: 'Rapieira', shuriken: 'Shuriken',
  'silk-shirt': 'Camisa de seda', 'travel-garb': 'Traje de viagem', 'combat-tunic': 'Túnica de combate', 'sage-robe': 'Vestes de sábio', brigandine: 'Brigantina', 'bronze-plate': 'Placa de bronze', 'runic-plate': 'Placa rúnica', 'steel-plate': 'Placa de aço',
  'bronze-shield': 'Escudo de bronze', 'runic-shield': 'Escudo rúnico',
};

const val = (v) => (v && typeof v === 'object' ? v.value : v);
const int = (v) => Math.trunc(Number(val(v)) || 0);
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '');
const plain = (html) => String(html ?? '').replace(/@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, '$1').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** A forma da arma, comum ou personalizada, no mesmo formato. */
function weapon(item) {
  const s = item.system ?? {};
  const f = item.type === 'customWeapon' ? s.primaryForm ?? {} : s;
  return {
    reach: val(f.type) === 'ranged' ? 'ranged' : 'melee', two: item.type === 'customWeapon' || val(s.hands) === 'two-handed',
    a: val(f.attributes?.primary), b: val(f.attributes?.secondary), acc: int(f.accuracy), dmg: int(f.damage), kind: item.type === 'customWeapon' ? f.damage?.type : val(s.damageType),
  };
}
/** Defesa e Defesa Mágica da armadura: um dado (ou nenhum) e um número. */
const guard = (s, k, old) => ({ attr: s?.[k]?.attribute ?? val(s?.attributes?.[old]) ?? '', n: int(s?.[k]) });

export const custo = (item) => Math.max(0, int(item?.system?.cost));
export const artefato = (item) => item?.type === 'treasure' && val(item.system?.subtype) === 'artifact';
export const cabe = (item) => !!item && Object.hasOwn(TIPOS, item.type) && !artefato(item);
/** Quanto a loja paga por um usado. Nada: não compra. */
export const oferta = (item, pct) => (cabe(item) && item.type !== 'consumable' ? Math.floor((custo(item) * Math.max(0, pct)) / 100) : 0);

/** O que os jogadores recebem de um item à venda. */
export function vitrine({ id, data, nome, preco, qtd = null }) {
  const s = data.system ?? {};
  const marcial = !!val(s.isMartial);
  const facts = [data.type === 'treasure' && val(s.subtype) === 'material' ? 'Material' : `${TIPOS[data.type] ?? 'Item'}${marcial ? ' marcial' : ''}`];
  let cmp = null;
  let classe = '';
  const extra = (d, m, i) => {
    if (d) facts.push(`Defesa ${signed(d)}`);
    if (m) facts.push(`Def. Mágica ${signed(m)}`);
    if (i) facts.push(`Iniciativa ${signed(i)}`);
  };
  if (data.type === 'armor') {
    const [d, m] = [guard(s, 'def', 'primary'), guard(s, 'mdef', 'secondary')];
    const text = ({ attr, n }) => (ATTR[attr] ? `${ATTR[attr]} ${signed(n)}`.trim() : `${n}`);
    facts.push(`Defesa ${text(d)}`, `Def. Mágica ${text(m)}`);
    if (int(s.init)) facts.push(`Iniciativa ${signed(int(s.init))}`);
    cmp = { d, m };
    classe = 'armor';
  } else if (data.type === 'shield' || data.type === 'accessory') {
    extra(int(s.def), int(s.mdef), int(s.init));
    cmp = { d: int(s.def), m: int(s.mdef) };
    classe = data.type === 'shield' ? 'shields' : '';
  } else if (data.type === 'weapon' || data.type === 'customWeapon') {
    const w = weapon(data);
    facts[0] = `Arma ${marcial ? 'marcial ' : ''}${w.reach === 'ranged' ? 'à distância' : 'corpo a corpo'}`;
    facts.push(w.two ? 'duas mãos' : 'uma mão', `${ATTR[w.a] ?? '?'} + ${ATTR[w.b] ?? '?'} ${signed(w.acc)}`.trim(), `RA + ${w.dmg} ${DMG_TYPES_PT[w.kind] ?? ''}`.trim());
    cmp = { acc: w.acc, dmg: w.dmg };
    classe = w.reach;
  } else if (data.type === 'consumable') facts.push(`gasta ${int(s.ipCost)} PI ao usar`);
  const text = [plain(val(s.quality)), plain(val(s.summary)), plain(val(s.description))].find((t) => t && !/^(no quality|sem qualidade|none|-)\.?$/i.test(t)) ?? '';
  return { id, nome: nome || data.name, img: data.img ?? '', tipo: data.type, preco: Math.max(0, int(preco ?? custo(data))), qtd, marcial, classe, fatos: facts, texto: text.slice(0, 220), cmp };
}

/** Se a classe do herói deixa equipar. Sem classe na ficha não dá para saber: não acusa. */
export function podeEquipar(actor, item) {
  if (!item.marcial || !item.classe) return true;
  const classes = Array.from(actor?.items ?? []).filter((i) => i.type === 'class');
  return !classes.length || classes.some((c) => val(c.system?.benefits?.martials?.[item.classe]) === true);
}

/** O que muda no herói se trocar o que usa agora: [nome, antes, depois]. */
export function compara(actor, item) {
  const s = actor?.system;
  if (!s || !item.cmp || s.vehicle?.embarked) return [];
  const worn = (slot) => actor.items?.get?.(s.equipped?.[slot]) ?? null;
  const [d, m] = [Number(s.derived?.def?.value), Number(s.derived?.mdef?.value)];
  const both = (dd, dm) => (Number.isFinite(d) && Number.isFinite(m) ? [['Defesa', d, d + dd], ['Def. Mágica', m, m + dm]] : []);
  const die = (k) => int(s.attributes?.[k]?.current);
  if (item.tipo === 'armor') {
    const now = worn('armor');
    const part = (g) => (g.attr ? die(g.attr) : 0) + g.n;
    const had = (k, old, bare) => (now ? part(guard(now.system, k, old)) : die(bare));
    return both(part(item.cmp.d) - had('def', 'primary', 'dex'), part(item.cmp.m) - had('mdef', 'secondary', 'ins'));
  }
  if (item.tipo === 'shield' || item.tipo === 'accessory') {
    const now = worn(item.tipo === 'shield' ? 'offHand' : 'accessory');
    const old = now?.type === item.tipo ? now.system : {};
    return both(item.cmp.d - int(old.def), item.cmp.m - int(old.mdef));
  }
  if (!('dmg' in item.cmp)) return [];
  const now = worn('mainHand');
  if (!now || !['weapon', 'customWeapon'].includes(now.type)) return [];
  const w = weapon(now);
  return [['Dano', w.dmg, item.cmp.dmg], ['Precisão', w.acc, item.cmp.acc]];
}

/** O que o herói pode vender aqui: nada equipado, nada sem preço, nenhum artefato. */
export function vendaveis(actor, pct) {
  if (!(pct > 0)) return [];
  const worn = new Set(Object.values(actor?.system?.equipped ?? {}).flat());
  return Array.from(actor?.items ?? []).filter((i) => !worn.has(i.id) && oferta(i, pct) > 0 && (i.type !== 'treasure' || int(i.system?.quantity ?? 1) > 0))
    .map((i) => vitrine({ id: i.id, data: i, preco: oferta(i, pct), qtd: i.type === 'treasure' ? int(i.system?.quantity ?? 1) : 1 })).sort(ordem);
}
const ORDEM = Object.keys(TIPOS);
export const ordem = (a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo) || a.preco - b.preco || a.nome.localeCompare(b.nome, 'pt-BR');
