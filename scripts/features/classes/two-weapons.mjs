/**
 * Ataque com duas armas (Livro Básico, p. 69): com duas armas da mesma categoria nas mãos, uma ação faz dois ataques, um
 * com cada arma, na ordem que a pessoa quiser. Nenhum dos dois é multi, e o dano sai sem o Resultado Alto.
 * Ambidestria (p. 234) libera categorias diferentes.
 */
import { WEAPON_TYPES } from '../../fu.mjs';
import { has } from './base.mjs';
import { act, categoryOf } from './extra.mjs';

/** As duas armas, ou null se a regra não deixa. */
export function pairOf(actor) {
  if (actor?.type !== 'character') return null;
  const { mainHand, offHand } = actor.system?.equipped ?? {};
  if (!mainHand || !offHand || mainHand === offHand) return null;
  const arms = [mainHand, offHand].map((id) => Array.from(actor.items ?? []).find((i) => i.id === id));
  if (!arms.every((i) => WEAPON_TYPES.includes(i?.type))) return null;
  const kin = categoryOf(arms[0]) && categoryOf(arms[0]) === categoryOf(arms[1]);
  return kin || has(actor, 'ambidextrous', 'ambidestria|ambidextrous') ? arms : null;
}

const NAME = 'Duas armas';
async function both(actor, arms) {
  const first = await act({ actor: actor.uuid, name: NAME, text: 'Primeiro ataque: escolha com qual arma começar.', attack: { ids: arms.map((i) => i.id) }, single: true, hrZero: true });
  const rest = first?.item && arms.filter((i) => i.id !== first.item.id);
  if (rest) await act({ actor: actor.uuid, name: NAME, text: `Segundo ataque, com ${rest[0].name}. O alvo pode ser outro.`, attack: { ids: rest.map((i) => i.id) }, single: true, hrZero: true });
}

/** A linha de ATACAR. */
export function pairEntries(actor) {
  const arms = pairOf(actor);
  return arms ? [{
    key: 'duas-armas', item: arms[0], name: NAME, tag: '', target: { rule: 'none', max: 0 }, offensive: true, attackOrSpell: true,
    summary: 'Dois ataques, um com cada arma. Um alvo cada, dano sem o Resultado Alto', desc: `${arms.map((i) => i.name).join(' e ')}: uma ação, dois ataques na ordem que você quiser, no mesmo alvo ou em alvos diferentes.`,
    run: () => both(actor, arms),
  }] : [];
}
