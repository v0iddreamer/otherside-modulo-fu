/**
 * Bônus que o ProjectFU deixa sempre ligados, mas que o livro só dá em certas condições (arma, escudo, armadura), e os
 * que ele esquece. Nada é gravado na ficha: a mudança do efeito só não entra na conta enquanto a condição falta.
 */
import { wrap } from '../../core/patches.mjs';
import { turnKey } from '../../state/combat.mjs';
import { checkOf, dealsDamage } from '../combat/hits.mjs';
import { COND, clockOf, has } from './base.mjs';
import { num } from '../../util.mjs';
import { fail } from '../../core/log.mjs';

const WEAPONS = ['weapon', 'customWeapon'];
const held = (actor, slot) => Array.from(actor.items ?? []).find((i) => i.id === actor.system?.equipped?.[slot]) ?? null;
const value = (v) => v?.value ?? v;
const isShield = (item) => item?.type === 'shield';

/** Duas armas diferentes nas mãos, de categorias que não se repetem. */
function twoKinds(actor) {
  const a = held(actor, 'mainHand'), b = held(actor, 'offHand');
  return !!a && !!b && a !== b && [a, b].every((i) => WEAPONS.includes(i.type)) && value(a.system.category) !== value(b.system.category);
}

/** Código do poder → a condição do bônus. key: a parte da ficha que ele muda. */
const RULES = {
  ambidextrous: twoKinds,
  'blade-adept': (actor) => ['mainHand', 'offHand'].map((s) => held(actor, s)).some((i) => WEAPONS.includes(i?.type) && value(i.system.category) === 'dagger' && value(i.system.type) === 'melee'),
  hoplite: (actor) => held(actor, 'mainHand')?.type === 'weapon' && isShield(held(actor, 'offHand')),
  // a Iniciativa vale sempre; a redução e o dano, só sem escudo nem armadura marcial
  'bullet-time': (actor, key) => /\.init\b/.test(key) || !(['mainHand', 'offHand'].some((s) => isShield(held(actor, s))) || value(held(actor, 'armor')?.system?.isMartial)),
};

/** Esta mudança vale agora? O que não é destas regras sempre vale. */
export function allowed(actor, change) {
  const item = change?.effect?.parent;
  const rule = item?.type === 'heroic' && change.effect.transfer !== false ? RULES[item.system?.fuid] : null;
  return !rule || !actor?.system?.equipped || rule(actor, String(change.key));
}

/** Antes de as fichas serem montadas. */
export function patchBonuses() {
  wrap('fu.applyChange', CONFIG.ActiveEffect?.documentClass, 'applyChange', (original) => function (target, change, ...rest) {
    return allowed(target, change) ? original.call(this, target, change, ...rest) : {};
  });
}

/** Ataques que o ator já rolou neste turno dele. */
function attacksThisTurn(actor) {
  const combat = game.combat;
  if (!combat?.started || combat.combatant?.actor?.uuid !== actor.uuid) return null;
  return swings.turn === turnKey(combat) ? swings.ids.size : 0;
}
const swings = { turn: null, ids: new Set() };

/** Trocar um dos dados do teste: só quando o novo é maior que o menor dos dois. */
const SWAPS = [
  ['accuracy', 'psychokinesis', 'psicocinese|psychokinesis', 'wlp'], ['accuracy', 'knowledge-is-power', 'conhecimento é poder|knowledge is power', 'ins'],
  ['accuracy', 'strong-grip', 'pulso firme|strong grip', 'mig', (item) => item?.type === 'classFeature'], ['magic', 'fitcast', 'conjuração maromba|fitcast', 'mig'],
];
export function swapDice(check, actor, item) {
  const die = (k) => num(actor.system?.attributes?.[k]?.current);
  const best = SWAPS.filter(([type, fuid, names, , fits]) => type === check.type && (fits?.(item) ?? true) && has(actor, fuid, names)).map(([, , , to]) => to).sort((a, b) => die(b) - die(a))[0];
  if (!best || !check.primary || !check.secondary) return;
  const low = die(check.primary) < die(check.secondary) ? 'primary' : 'secondary';
  if (die(best) > die(check[low])) check[low] = best;
}

/** Pontos ganhos ao atacar: Ímpeto (arremesso) e Bravura (luta), sem armadura marcial nem escudo. */
const POINTS = [['swirling-swarm', 'enxame rodopiante|swirling swarm', 'ranged', 'thrown'], ['rising-tide', 'maré crescente|rising tide', 'melee', 'brawling']];
async function gainPoints(actor, item) {
  if (['mainHand', 'offHand'].some((s) => isShield(held(actor, s))) || value(held(actor, 'armor')?.system?.isMartial)) return;
  for (const [fuid, names, reach, category] of POINTS) {
    if (value(item?.system?.type) !== reach || value(item.system.category) !== category || !has(actor, fuid, names) || !clockOf(actor, fuid)) continue;
    await actor.updateProgress(fuid, 1);
  }
}

const counted = new Set(); // testes que já deram ponto
export function initBonuses() {
  Hooks.on('createChatMessage', (msg) => {
    const check = checkOf(msg);
    if (check?.type !== 'accuracy' || msg.author?.id !== game.user.id || !game.combat?.started || counted.has(check.id)) return;
    counted.add(check.id);
    const actor = fromUuidSync(check.actorUuid);
    if (actor?.isOwner) gainPoints(actor.actor ?? actor, fromUuidSync(check.itemUuid)).catch((err) => fail('pontos do ataque', err));
  });
  Hooks.on('createChatMessage', (msg) => {
    const check = checkOf(msg);
    const turn = turnKey(game.combat);
    if (!turn || check?.type !== 'accuracy' || check.actorUuid !== game.combat.combatant?.actor?.uuid) return;
    if (swings.turn !== turn) Object.assign(swings, { turn, ids: new Set() });
    swings.ids.add(check.id); // refazer a rolagem não é outro ataque
  });
  Hooks.on('projectfu.prepareCheck', (check, actor, item, register) => {
    if (!actor) return;
    swapDice(check, actor, item);
    // o sistema soma Adversidade só na Precisão; o livro pede em todo teste
    if (!['accuracy', 'display'].includes(check.type) && has(actor, 'adversity', 'adversidade|adversity')) {
      const n = Object.keys(COND).filter((s) => actor.statuses?.has?.(s)).length;
      if (n) check.modifiers.push({ label: 'Adversidade', value: n });
    }
    if (check.type === 'accuracy' && !swings.ids.has(check.id) && attacksThisTurn(actor) === 1 && has(actor, 'ambidextrous', 'ambidestria|ambidextrous') && twoKinds(actor)) {
      register?.(() => {
        if (dealsDamage(check)) game.projectfu.CheckConfiguration.configure(check).addDamageBonus('Ambidestria', 5);
      }, 9000);
    }
  });
}
