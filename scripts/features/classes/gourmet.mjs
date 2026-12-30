/**
 * Gourmet: dois ou três ingredientes viram uma iguaria, e cada par de sabores dá um efeito do livro de receitas.
 * Par que nunca foi combinado é decidido na hora (1d12 e a escolha da regra) e fica escrito na ficha.
 */
import { ATTR, COND, DMG, SYS, alliesOf, ask, curesIn, dataOf, featuresOf, feature, has, have, levelOf, markUsed, plain, said, usedNow, withFeature } from './base.mjs';
import { esc, num } from '../../util.mjs';
import { strike } from './free.mjs';
import { checkOf } from '../combat/hits.mjs';
import { attacksOf, reachOf, targetRule, useItem, weaponTargets, WEAPON_TYPES } from '../../fu.mjs';

const TASTES = { bitter: 'Amargo', salty: 'Salgado', sour: 'Azedo', sweet: 'Doce', umami: 'Umami' };
const ORDER = Object.keys(TASTES);
const sorted = (a, b) => [a, b].sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y));
export const pairKey = (a, b) => sorted(a, b).join('_');
/** Cada par diferente de sabores, na ordem dos ingredientes. */
export function pairs(tastes) {
  const out = new Map();
  tastes.forEach((a, i) => tastes.slice(i + 1).forEach((b) => out.set(pairKey(a, b), sorted(a, b))));
  return [...out.values()];
}

const recipe = (book, [a, b]) => dataOf(book).getCombination?.(a, b) ?? dataOf(book).combinations?.[`${a}_${b}`] ?? dataOf(book).combinations?.[`${b}_${a}`] ?? null;
const effectOf = (book, pair) => (plain(recipe(book, pair)?.effect) ? recipe(book, pair).effect : '');

/* ------------------------------------------------------------------ efeitos novos */

const HARM = ['air', 'bolt', 'earth', 'fire', 'ice', 'poison'];
const up = "+(10*floor($cl/30))";
const TYPES = (fn) => HARM.map((t) => [t, DMG[t], fn(t)]);
/** Os doze efeitos possíveis, com os códigos do sistema. Cada um: o que faz e as escolhas [código, nome, texto da ficha]. */
const EFFECTS = [
  ['Cura uma condição', ['dazed', 'enraged', 'poisoned', 'shaken', 'slow', 'weak'].map((s) => [s, COND[s], `Cada alvo recupera-se de ${COND[s]}.`])],
  ['Causa uma condição', ['dazed', 'enraged', 'poisoned', 'shaken', 'slow', 'weak'].map((s) => [s, COND[s], `Cada alvo sofre: @EFFECT[${s}]`])],
  ['Recupera PV', [['hp', 'PV', `Cada alvo recupera: @GAIN[40${up} hp]`]]],
  ['Recupera PM', [['mp', 'PM', `Cada alvo recupera: @GAIN[40${up} mp]`]]],
  ['Causa dano', TYPES((t) => `Cada alvo sofre: @DMG[20${up} ${t}]`)],
  ['Deixa vulnerável: +5 de dano', TYPES((t) => `Até o fim do seu próximo turno, cada alvo sofre 5 a mais de dano de ${DMG[t]}: @EFFECT[pfu-delicacy-${t}-weaken]`)],
  ['Impede a Guarda', [['guard', 'Guarda', 'No próximo turno, os alvos não podem usar Guarda: @EFFECT[pfu-delicacy-guard-restrict]']]],
  ['Impede feitiços', [['spell', 'Feitiço', 'No próximo turno, os alvos não podem usar Feitiço: @EFFECT[pfu-delicacy-spell-restrict]']]],
  ['Impede habilidades', [['skill', 'Habilidade', 'No próximo turno, os alvos não podem usar Habilidade: @EFFECT[pfu-delicacy-skill-restrict]']]],
  ['Dá Resistência', TYPES((t) => `Até o fim do seu próximo turno, cada alvo resiste a ${DMG[t]}: @EFFECT[pfu-delicacy-${t}-resistance]`)],
  ['Sobe um atributo', Object.entries(ATTR).map(([k, name]) => [k, name, `Até o fim do seu próximo turno, ${name} dos alvos sobe um dado: @EFFECT[pfu-delicacy-${k}-up]`])],
  ['Troca o tipo do dano causado', TYPES((t) => `No próximo turno dos alvos, todo dano deles vira ${DMG[t]}: @EFFECT[pfu-delicacy-${t}-change]`)],
];

/** O que torna um efeito igual a outro: os códigos dele, ou a condição que cura. */
function mark(text) {
  const links = [...String(text).matchAll(/@(EFFECT|DMG|GAIN)\[([^\]]*)\]/g)].map((m) => `${m[1]} ${m[1] === 'DMG' || m[1] === 'GAIN' ? m[2].trim().split(/\s+/).pop() : m[2].trim()}`);
  return links.length ? links.join('|') : `cura ${(curesIn(text) ?? []).join('+')}`;
}

/** As opções do número rolado que ainda não estão no livro: dois pares não podem ter o mesmo efeito. */
export function openChoices(face, used) {
  return EFFECTS[face - 1][1].filter(([, , text]) => !used.has(mark(text)));
}

async function discover(actor, book, pair) {
  const used = new Set(Object.values(dataOf(book).combinations ?? {}).map((c) => c.effect).filter((t) => plain(t)).map(mark));
  if (!EFFECTS.some((_, i) => openChoices(i + 1, used).length)) return false;
  let roll, open;
  do {
    roll = await new Roll('1d12').evaluate();
    open = openChoices(roll.total, used);
  } while (!open.length);
  const name = pair.map((t) => TASTES[t]).join(' + ');
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `Receita nova: ${esc(name)}. ${esc(EFFECTS[roll.total - 1][0])}.` });
  let pick = open[0];
  if (open.length > 1) {
    const got = await ask({
      title: `Receita nova: ${name}`, ok: 'Anotar', text: `Saiu ${roll.total}: ${EFFECTS[roll.total - 1][0].toLowerCase()}. A escolha fica no livro de receitas para sempre.`,
      fields: [{ name: 'v', label: 'Qual?', value: open[0][0], options: open.map(([v, label]) => [v, label]) }],
    });
    // o dado já rolou: fechar a janela fica com a primeira opção livre
    pick = open.find(([v]) => v === got?.v) ?? pick;
  }
  const key = dataOf(book).combinations?.[`${pair[1]}_${pair[0]}`] ? `${pair[1]}_${pair[0]}` : `${pair[0]}_${pair[1]}`;
  await book.update({ [`system.data.combinations.${key}.effect`]: `<p>${pick[2]}</p>` });
  return true;
}

/* ------------------------------------------------------------------ cozinhar */

/** Quantos inimigos o ataque livre alcança. O alvo a mais pago (Barragem) fica de fora. */
const reachesOf = (weapon) => {
  const n = WEAPON_TYPES.includes(weapon.type) ? weaponTargets(weapon).free : targetRule(weapon).max || 1;
  return n > 1 ? { rule: 'multiple', max: n } : { rule: 'single', max: 1 };
};
/** Sal e Pimenta: o primeiro marcado deste ingrediente muda de sabor. null: falta marcar, ou o sabor é o mesmo. */
export function season(used, id, to) {
  const at = used.findIndex((u) => u.item.id === id);
  if (at < 0 || !to || used[at].taste === to) return null;
  return used.map((u, i) => (i === at ? to : u.taste));
}

const tasteName = (actor, taste) => actor.getFlag?.(SYS, `tasteAliases.${taste}`) || TASTES[taste] || taste;

export function gourmet(actor) {
  const book = featuresOf(actor, 'cookbook')[0];
  if (!book) return [];
  const pantry = featuresOf(actor, 'ingredient').filter((i) => num(dataOf(i).quantity) > 0);
  const stock = pantry.reduce((n, i) => n + num(dataOf(i).quantity), 0);
  return [{
    key: book.id, item: book, name: 'Cozinhar', cost: `${stock} ingrediente${stock === 1 ? '' : 's'}`, dim: stock < 2, why: 'Precisa de dois ingredientes.',
    summary: 'Junte 2 ou 3 ingredientes', desc: 'Cada par de sabores dá um efeito do livro de receitas. A iguaria vai para você ou um aliado, ou junto de um ataque livre, que só causa dano com Garfo e Faca.',
    ask: () => cook(actor, book, pantry),
  }];
}

async function cook(actor, book, pantry) {
  const feast = has(actor, 'all-you-can-eat', 'rodízio|coma à vontade|all you can eat');
  const love = has(actor, 'made-with-love', 'feito com amor|made with love');
  const salt = has(actor, 'salt-and-pepper', 'sal e pimenta|salt and pepper');
  const fork = has(actor, 'knife-and-fork', 'garfo e faca|knife and fork');
  const feasted = !!feast && usedNow(actor, 'feast', 'scene');
  const slots = feast && !feasted ? 4 : 3;
  const arms = attacksOf(actor).filter((i) => i.type !== 'basic' || i.system?.fuid);
  // cada unidade é uma ficha: dois iguais podem entrar na mesma receita
  const units = pantry.flatMap((i) => Array.from({ length: Math.min(slots, num(dataOf(i).quantity)) }, (_, n) => ({ id: `${i.id}#${n}`, item: i, taste: dataOf(i).taste })));
  const at = (id) => units.find((u) => u.id === id);
  const plan = (v) => {
    const used = v.itens.map(at).filter(Boolean);
    const swap = !!v.troca && v.troca !== 'nao';
    const tastes = (swap && season(used, v.troca, v.sabor)) || used.map((u) => u.taste);
    const stop = used.length < 2 ? 'Marque pelo menos dois.' : swap && !season(used, v.troca, v.sabor) ? 'Sal e Pimenta: marque também esse ingrediente e escolha um sabor diferente do dele.' : '';
    const cuts = !!v.garfo?.length && used.length === 2 && arms.some((w) => w.id === v.modo);
    return { used, tastes, pairs: pairs(tastes), stop, swap, cuts };
  };
  const maxLove = Math.min(levelOf(love), Math.floor(have(actor, 'mp') / 10), alliesOf(actor).length);
  const got = await ask({
    title: 'Cozinhar', ok: 'Servir', width: 600,
    text: `Escolha de 2 a ${slots} ingredientes${feasted ? '. O Rodízio desta cena já foi usado' : feast ? '. Quatro só uma vez por cena, pelo Rodízio' : ''}.`,
    fields: [
      { name: 'itens', label: 'Ingredientes', multi: slots, options: units.map((u) => [u.id, `${u.item.name} · ${tasteName(actor, u.taste)}`]) },
      salt && have(actor, 'ip') >= 2 && { name: 'troca', label: `${salt.name}: trocar um sabor (2 PI)`, value: 'nao', options: [['nao', 'Não trocar'], ...pantry.map((i) => [i.id, i.name])] },
      salt && have(actor, 'ip') >= 2 && { name: 'sabor', label: `${salt.name}: novo sabor`, value: ORDER[0], options: ORDER.map((t) => [t, tasteName(actor, t)]) },
      { name: 'modo', label: 'Para quem', value: 'aliado', options: [['aliado', 'Você ou um aliado'], ...arms.map((w) => [w.id, `Ataque livre: ${w.name}`])] },
      fork && arms.length > 0 && { name: 'garfo', label: `${fork.name}: ataque livre com 2 ingredientes`, multi: 1, value: ['sim'], options: [['sim', 'Também causa dano, sem o Resultado Alto']] },
      maxLove > 0 && { name: 'amor', label: `${love.name}: aliados a mais`, value: '0', options: Array.from({ length: maxLove + 1 }, (_, n) => [n, n ? `+${n} · ${n * 10} PM` : 'Nenhum']) },
    ].filter(Boolean),
    preview: (v) => {
      const p = plan(v);
      const list = p.pairs.map((pair) => `<li><b>${pair.map((t) => esc(tasteName(actor, t))).join(' + ')}</b>: ${esc(said(actor, effectOf(book, pair))) || 'receita nova, o efeito sai no dado'}</li>`);
      return { html: p.stop ? `<p>${esc(p.stop)}</p>` : `<ul>${list.join('')}</ul>${p.cuts ? '<p>O ataque também causa dano.</p>' : ''}`, ok: !p.stop };
    },
  });
  if (!got) return null;
  const p = plan(got);
  for (const pair of p.pairs) {
    if (!effectOf(book, pair) && !await discover(actor, book, pair)) return null;
  }
  const effects = p.pairs.map((pair) => ({ taste1: taste(actor, pair[0]), taste2: taste(actor, pair[1]), effect: effectOf(book, pair) }));
  const extra = num(got.amor);
  const costs = [
    p.swap && { name: salt.name, resource: 'ip', amount: 2 },
    extra > 0 && { name: love.name, resource: 'mp', amount: extra * 10 },
  ].filter(Boolean);
  const dish = { actor, book, used: p.used, effects, costs };
  const summary = effects.map((e) => said(actor, e.effect)).join(' ');
  const weapon = arms.find((w) => w.id === got.modo);
  if (weapon) {
    return {
      name: `Iguaria · ${weapon.name}`, cost: '', summary, offensive: true, target: reachesOf(weapon), melee: reachOf(weapon) === 'melee',
      run: async (targets) => {
        const hits = await freeHit(actor, weapon, targets, p.cuts);
        await serve(dish, hits);
        if (!hits.length) ui.notifications.info('O ataque errou: a iguaria se perdeu.');
      },
    };
  }
  return { name: 'Iguaria', cost: '', summary, target: extra ? { rule: 'multiple', max: 1 + extra } : { rule: 'single', max: 1 }, run: (targets) => serve(dish, targets) };
}

const taste = (actor, value) => ({ value, label: tasteName(actor, value) });

/** O ataque livre da Culinária diz quem foi atingido. Só com Garfo e Faca (cuts) ele causa dano, com o Resultado Alto em 0. */
let harmless = null;
async function freeHit(actor, weapon, targets, cuts) {
  harmless = { item: weapon.uuid, msg: null, cuts };
  const mine = harmless;
  const id = Hooks.on('createChatMessage', (msg) => { if (checkOf(msg)?.itemUuid === mine.item) mine.msg ??= msg; });
  try {
    await strike(actor, weapon, targets, { hrZero: cuts });
  } finally {
    Hooks.off?.('createChatMessage', id);
    harmless = null;
  }
  const hit = new Set((checkOf(mine.msg)?.additionalData?.targets ?? []).filter((t) => t.result === 'hit').map((t) => t.uuid));
  return targets.filter((a) => hit.has(a.uuid));
}

export function initGourmet() {
  Hooks.on('projectfu.prepareCheck', (check, actor, item, register) => {
    if (!harmless || harmless.cuts || item?.uuid !== harmless.item) return;
    register(() => { delete check.additionalData.damage; }, 9999);
  });
}

/** A mesma mensagem que a janela do sistema manda, com os alvos da HUD. Os ingredientes saem da ficha. */
async function serve({ actor, book, used, effects, costs }, targets) {
  const cure = effects.filter((e) => !/@(EFFECT|GAIN|DMG|TYPE)\[/.test(e.effect)).map((e) => curesIn(e.effect)).filter(Boolean)
    .map((statuses) => ({ statuses, one: statuses.length > 1 })); // a ficha ainda lista todas: escolhe no painel
  if (used.length > 3) await markUsed(actor, 'feast', 'scene');
  const spent = new Map();
  for (const u of used) spent.set(u.item, (spent.get(u.item) ?? 0) + 1);
  if (targets.length) {
    const cooking = { ingredients: used.map((u) => u.item), effects };
    await withFeature(book, feature(actor, targets, { kind: 'cooking', cure, costs, single: ['damage', '-change'] }), () => useItem(actor, {
      uuid: book.uuid, name: book.name,
      roll: () => game.projectfu.Checks.display(actor, book, (check) => {
        check.additionalData.action = 'cooking';
        check.additionalData.cooking = cooking;
      }),
    }, targets));
  }
  await actor.updateEmbeddedDocuments('Item', [...spent].map(([item, n]) => ({ _id: item.id, 'system.data.quantity': Math.max(0, num(dataOf(item).quantity) - n) })));
}
