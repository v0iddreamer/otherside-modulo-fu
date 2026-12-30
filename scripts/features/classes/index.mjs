/**
 * As características de classe na lista de HABILIDADE. Cada classe devolve entradas no formato do palco; as que têm
 * `ask` abrem a janela de escolha antes da mira. O poder que só dá acesso à característica (Culinária, Dança…) sai da
 * lista: quem o usa agora é a entrada dela.
 */
import { initFeatureFlags, dataOf, has, plain } from './base.mjs';
import { initFeatureRows } from './rows.mjs';
import { initReactions } from './reactions.mjs';
import { chanter, initChanter } from './chanter.mjs';
import { gourmet, initGourmet } from './gourmet.mjs';
import { esper } from './esper.mjs';
import { initGarden, others, vehicleWeapons } from './others.mjs';
import { freeEntries } from './free.mjs';
import { initThemeSong } from './theme-song.mjs';
import { initBonuses } from './bonuses.mjs';
import { pairEntries } from './two-weapons.mjs';
import { initCommand, twiceEntries } from './command.mjs';
import { initExtra } from './extra.mjs';
import { initMastery, masteryAttacks } from './mastery.mjs';
import { fail } from '../../core/log.mjs';

const CLASSES = [chanter, gourmet, esper, ...others];

/** Poderes que a característica já usa por dentro: [código do sistema, nomes na ficha]. */
const TAKEN = {
  chanter: [['magichant', 'magicanto|magichant'], ['vibrato'], ['theme-song', 'canção tema|canção-tema|música tema|música-tema|theme song'], ['sound-barrier', 'barreira sonora|sound barrier'], ['resonance', 'harmonia|ressonância|resonance']],
  gourmet: [['cooking', 'culinária|cozinhar|cooking'], ['made-with-love', 'feito com amor|made with love'], ['salt-and-pepper', 'sal e pimenta|salt and pepper'], ['knife-and-fork', 'garfo e faca|knife and fork']],
  esper: [['psychic-gifts', 'dons psíquicos|psychic gifts'], ['psychic-field', 'campo psíquico|psychic field'], ['brainwave-discharge', 'descarga de ondas mentais|descarga mental|brainwave discharge']],
  dancer: [['dance', 'dança|dance'], ['follow-my-lead', 'me acompanhe|follow my lead'], ['showstopper', 'espetáculo|showstopper']],
  symbolist: [['symbolism', 'simbolismo|symbolism'], ['ofuda-mastery', 'maestria (?:em|de) ofuda|ofuda mastery']],
  floralist: [['chloromancy', 'cloromancia|chloromancy'], ['graft', 'enxerto|enxertar|graft']],
  invoker: [['invocation', 'invocação|invocation'], ['linked-invocation', 'invocações conectadas|invocação encadeada|linked invocation'], ['wellspring-expansion', 'expandir manancial|wellspring expansion']],
  tinkerer: [['gadgets', 'engenhocas|invenções|gadgets'], ['great-cauldrons-secret', "segredo do grande caldeirão|great cauldron's secret"]],
  pilot: [['personal-vehicle', 'veículo pessoal|personal vehicle'], ['compression-tech', 'compressão tecnológica|tecnologia de compressão|compression tech']],
  arcanist: [['bind-and-summon', 'vincular e (?:invocar|convocar)|bind and summon']],
  mutant: [['theriomorphosis', 'teriomorfose|theriomorphosis'], ['greater-theriomorphosis', 'teriomorfose maior|greater theriomorphosis']],
};

const shape = (actor, x) => ({
  ...x, cat: 'skills', img: x.item?.img, el: x.el ?? '', tag: '', cost: x.cost ?? '', dim: !!x.dim, own: true,
  desc: x.desc || plain(dataOf(x.item).description), target: x.target ?? { rule: 'none', max: 0 },
});

/** @returns {{ list: object[], hidden: Set<string> }} Entradas próprias e os ids dos poderes que elas substituem. */
export function classEntries(actor) {
  const list = [];
  const hidden = new Set();
  if (!actor?.itemTypes?.classFeature?.length) return { list, hidden };
  for (const build of CLASSES) {
    try {
      const mine = build(actor);
      if (!mine.length) continue;
      list.push(...mine.map((x) => shape(actor, x)));
      for (const [fuid, names] of TAKEN[build.name] ?? []) {
        const skill = has(actor, fuid, names);
        if (skill) hidden.add(skill.id);
      }
    } catch (err) {
      fail(`características de ${actor.name}`, err); // uma ficha estranha não derruba a lista inteira
    }
  }
  return { list, hidden };
}

const attackRow = (x) => ({ cat: 'attack', img: x.item?.img, cost: '', dim: false, ...x });
/** ATACAR: o ataque livre, que é para agora, vem antes; as armas seguem na frente dos poderes que mudam o ataque inteiro. */
export const classAttacks = (actor, attacks) => [
  ...freeEntries(actor, attacks), ...vehicleWeapons(actor).map(attackRow), ...attacks, ...[...twiceEntries(actor), ...pairEntries(actor), ...masteryAttacks(actor, attacks)].map(attackRow)];

export function initClasses() {
  initFeatureFlags();
  initFeatureRows();
  initReactions();
  initGourmet();
  initGarden();
  initBonuses();
  initThemeSong();
  initChanter();
  initExtra();
  initCommand();
  initMastery();
}
