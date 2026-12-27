/**
 * Bônus que o ProjectFU deixa sempre ligados, mas que o livro só dá em certas condições (arma, escudo, armadura), e os
 * que ele esquece. Nada é gravado na ficha: a mudança do efeito só não entra na conta enquanto a condição falta.
 */
import { wrap } from '../../core/patches.mjs';
import { turnKey } from '../../state/combat.mjs';
import { checkOf, dealsDamage } from '../combat/hits.mjs';
import { COND, has } from './base.mjs';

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

export function initBonuses() {
  Hooks.on('createChatMessage', (msg) => {
    const check = checkOf(msg);
    const turn = turnKey(game.combat);
    if (!turn || check?.type !== 'accuracy' || check.actorUuid !== game.combat.combatant?.actor?.uuid) return;
    if (swings.turn !== turn) Object.assign(swings, { turn, ids: new Set() });
    swings.ids.add(check.id); // refazer a rolagem não é outro ataque
  });
  Hooks.on('projectfu.prepareCheck', (check, actor, item, register) => {
    if (!actor) return;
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
