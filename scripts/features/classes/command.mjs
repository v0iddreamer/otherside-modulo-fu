/**
 * Poderes comuns que são um ataque, um feitiço ou uma ordem a outra pessoa: Carga de Cavalaria, Gambito da Dama, Soldado
 * Arcano, Flecha Dupla, Teia de Aranha, Cochilo Poderoso. Também o que vem junto da Guarda, do plantio, da dispensa de um
 * arcano e do começo do conflito.
 */
import { esc, num } from '../../util.mjs';
import { members, outOfFight } from '../../state/combat.mjs';
import { canAfford, targetRule, turnKey, useItem } from '../../fu.mjs';
import { afflict } from '../forge/powers.mjs';
import { fail } from '../../core/log.mjs';
import { COND, alliesOf, ask, has, have, levelOf, post } from './base.mjs';
import { act, categoryOf, give, tell, weaponsFor } from './extra.mjs';

const NONE = { rule: 'none', max: 0 };
const ONE = { rule: 'single', max: 1 };
const ORDERS = { bishop: ['bishops-edict', "decreto do bispo|bishop's edict"], cavalry: ['charging-cavalry', 'carga de cavalaria|charging cavalry'], king: ['kings-castle', "roque do rei|king's castle"] };

/** Quem ainda não agiu nesta rodada. */
const waiting = (actor) => {
  const left = game.combat?.countTurnsLeft?.();
  return alliesOf(actor).filter((a) => a.type === 'character' && (!left || left[members(game.combat).find((c) => c.actor.uuid === a.uuid)?.id] !== 0));
};

/** Carruagem Devastadora: depois de uma ordem, um aliado pode agir em seguida. Quem começa o turno dele é a mesa. */
async function chariot(actor) {
  const skill = has(actor, 'crushing-chariot', 'carruagem devastadora|crushing chariot');
  const list = skill ? waiting(actor) : [];
  if (!list.length) return;
  const got = await ask({ title: skill.name, ok: 'Escolher', text: 'Quem age logo depois de você?', fields: [{ name: 'a', label: 'Aliado que ainda não agiu', value: list[0].uuid, options: list.map((a) => [a.uuid, a.name]) }] });
  const next = got && fromUuidSync(got.a);
  if (next) tell(`${next.name} age logo depois de ${actor.name}.`);
  if (next) await post({ actor, item: skill, targets: [next], text: `<p>${esc(next.name)} age logo depois de ${esc(actor.name)}.</p>` });
}

async function charge(actor, item, [ally]) {
  if (!ally) return;
  if (ally.uuid === actor.uuid) return void ui.notifications.warn(`${item.name}: escolha um aliado.`);
  if (have(actor, 'mp') < 10) return void ui.notifications.warn(`${item.name}: faltam ${10 - have(actor, 'mp')} PM.`);
  await post({ actor, item, targets: [ally], skill: true, cost: { resource: 'mp', amount: 10 }, text: `<p>${esc(ally.name)} faz um ataque livre agora, com +${levelOf(item)} no teste e sem o Resultado Alto no dano.</p>` });
  await give({ actor: ally.uuid, name: item.name, text: `${actor.name} abriu caminho: ataque livre agora.`, attack: {}, hrZero: true, bonus: levelOf(item) });
  await chariot(actor);
}

async function order(actor, item, targets) {
  await useItem(actor, item, targets);
  await chariot(actor);
}

async function gambit(actor, item) {
  if (!await act({ actor: actor.uuid, name: item.name, attack: {}, hrZero: true })) return;
  const heal = 5 + levelOf(item) * 5;
  const allies = alliesOf(actor);
  const orders = Object.values(ORDERS).map((x) => has(actor, ...x)).filter((s) => s && canAfford(actor, s) && have(actor, 'mp') >= 10);
  const options = [allies.length && ['cura', `Um aliado recupera ${heal} PV`], ...orders.map((s) => [s.id, s.name])].filter(Boolean);
  if (!options.length) return;
  const got = await ask({
    title: item.name, ok: 'Usar', text: 'Depois do ataque, escolha uma opção.',
    fields: [{ name: 'o', label: 'Opção', value: options[0][0], options }, allies.length && { name: 'a', label: 'Quem', value: allies[0].uuid, options: allies.map((a) => [a.uuid, a.name]) }].filter(Boolean),
  });
  if (!got) return;
  const who = got.a ? [fromUuidSync(got.a)] : [];
  if (got.o === 'cura') return post({ actor, item, targets: who, text: `<p>O alvo recupera: @GAIN[${heal} hp]</p>` });
  const pick = actor.items.get(got.o);
  return pick === has(actor, ...ORDERS.cavalry) ? charge(actor, pick, who) : order(actor, pick, targetRule(pick).rule === 'self' ? [actor] : who);
}

async function arcaneSoldier(actor, item) {
  const hit = await act({ actor: actor.uuid, name: item.name, text: 'Primeiro o ataque, contra um inimigo só.', attack: {}, single: true, hrZero: true });
  const foe = hit?.check?.additionalData?.targets?.find((t) => t.result === 'hit');
  if (foe) await act({ actor: actor.uuid, name: item.name, text: 'O ataque acertou: agora um feitiço ofensivo de até 20 PM, no mesmo inimigo.', spell: { max: 20, offensive: true }, foes: [foe.uuid], hrZero: true });
}

/** Dois ataques com a única arma na mão. */
const TWICE = [['double-arrow', 'flecha dupla|double arrow', 'ranged', 'bow'], ['spiders-web', "teia de aranha|spider's web", 'melee', 'flail']];
function twice(actor, only = null) {
  const { mainHand, offHand } = actor.system?.equipped ?? {};
  const alone = !(mainHand && offHand) || mainHand === offHand;
  for (const [fuid, names, reach, category] of TWICE) {
    const skill = has(actor, fuid, names);
    if (!skill || (only && only !== skill) || !alone) continue;
    if (weaponsFor(actor, { reach, categories: [category] }).length) return { skill, grant: { actor: actor.uuid, name: skill.name, attack: { reach, categories: [category] }, single: true, hrZero: true } };
  }
  return null;
}
async function attackTwice({ grant }) {
  if (await act({ ...grant, text: 'Primeiro ataque.' })) await act({ ...grant, text: 'Segundo ataque, no mesmo alvo ou em outro.' });
}
export function twiceEntries(actor) {
  const pair = twice(actor);
  return pair ? [{ key: `duplo:${pair.skill.id}`, item: pair.skill, name: `${pair.skill.name}: dois ataques`, summary: 'Alvo único em cada um, dano sem o Resultado Alto', tag: '', target: NONE, offensive: true, attackOrSpell: true, run: () => attackTwice(pair) }] : [];
}

async function nap(actor, item) {
  const n = 20 + Math.floor(num(actor.system?.level?.value) / 2);
  await post({ actor, item, targets: [actor], skill: true, text: `<p>Você recupera: @GAIN[${n} hp]</p><p>Você recupera: @GAIN[${n} mp]</p><p>Você sofre: @EFFECT[pfu-power-nap]</p>`, data: { cure: [{ statuses: Object.keys(COND) }] } });
}

/** O que muda na linha de um poder comum da lista. null: ele segue pela rotina do sistema. */
export function specialOf(actor, item) {
  if (!['skill', 'heroic'].includes(item.type) || !game.combat?.started) return null;
  const is = (fuid, names) => item.system?.fuid === fuid || new RegExp(`^(${names})$`, 'i').test(String(item.name).trim());
  if (is(...ORDERS.cavalry)) return { cost: '10 PM', dim: have(actor, 'mp') < 10, target: ONE, offensive: false, run: (targets) => charge(actor, item, targets ?? []) };
  if (is(...ORDERS.bishop) || is(...ORDERS.king)) return { run: (targets) => order(actor, item, targets) };
  if (is('queens-gambit', "gambito da dama|queen's gambit")) return { target: NONE, run: () => gambit(actor, item) };
  if (is('arcane-soldier', 'soldado arcano|arcane soldier')) return { target: NONE, run: () => arcaneSoldier(actor, item) };
  if (is('power-nap', 'cochilo poderoso|power nap')) return { target: NONE, run: () => nap(actor, item) };
  if (TWICE.some(([fuid, names]) => is(fuid, names))) {
    const pair = twice(actor, item);
    return { target: NONE, dim: !pair, run: () => (pair ? attackTwice(pair) : ui.notifications.warn(`${item.name}: precisa da arma certa, sozinha nas mãos.`)) };
  }
  return null;
}

/* ------------------------------------------------------------------ junto de outra coisa */

/** Guarda sem dar cobertura: Guarda Mágica entra sozinha, e Olhos de Águia pergunta. */
export async function afterAlone(actor) {
  const magic = has(actor, 'magic-guard', 'guarda mágica|magic guard');
  if (magic) await afflict(actor, ['pfu-magic-guard'], actor, magic);
  const eagle = has(actor, 'hawkeye', 'olhos de águia|hawkeye');
  if (!eagle) return;
  const shoot = weaponsFor(actor, { reach: 'ranged', categories: ['bow', 'firearm'] }).length > 0;
  const got = await ask({
    title: eagle.name, ok: 'Escolher',
    fields: [{ name: 'o', label: 'Opção', value: shoot ? 'ataque' : 'mira', options: [['ataque', 'Ataque livre com arco ou arma de fogo', !shoot], ['mira', `Próximo ataque à distância com +${levelOf(eagle) * 3} de dano`]] }],
  });
  if (got?.o === 'mira') await afflict(actor, ['pfu-hawkeye'], actor, eagle);
  if (got?.o === 'ataque') await act({ actor: actor.uuid, name: eagle.name, attack: { reach: 'ranged', categories: ['bow', 'firearm'] }, hrZero: true });
}

/** Jardinagem Marcial, depois de plantar. */
export async function afterPlant(actor) {
  const skill = has(actor, 'battle-gardening', 'jardinagem marcial|battle gardening');
  if (skill && game.combat?.started) await act({ actor: actor.uuid, name: skill.name, text: 'A semente está no jardim: um ataque livre ou um feitiço.', attack: {}, spell: { max: 5 + levelOf(skill) * 5 }, hrZero: true });
}

const merged = new Map(); // ator → turno em que o arcano chegou
export const noteSummon = (actor) => merged.set(actor.uuid, turnKey(game.combat));
/** Círculo Arcano, depois de dispensar um arcano que não chegou neste mesmo turno. */
export async function afterDismiss(actor) {
  const skill = has(actor, 'arcane-circle', 'círculo arcano|arcane circle');
  const turn = turnKey(game.combat);
  if (!skill || !turn || game.combat.combatant?.actor?.uuid !== actor.uuid || merged.get(actor.uuid) === turn) return;
  // Conjuração Maromba: a arma que usa Vigor também conta como arcana
  const brawn = has(actor, 'fitcast', 'conjuração maromba|fitcast');
  const attrs = (i) => ['primary', 'secondary'].map((k) => i.system?.attributes?.[k]?.value);
  if (!weaponsFor(actor).some((i) => categoryOf(i) === 'arcane' || (brawn && attrs(i).includes('mig')))) return;
  await act({ actor: actor.uuid, name: skill.name, text: 'O arcano foi dispensado: um feitiço de graça na ação, pagando os PM dele.', spell: { max: levelOf(skill) * 5 } });
}

export function initCommand() {
  Hooks.on('projectfu.events.combat', async (event) => {
    if (event.type !== 'FU.StartOfCombat') return;
    await new Promise((done) => { setTimeout(done, 4000); }); // depois da tela de ENCONTRO
    // só o computador que começa o combate recebe este evento
    for (const c of members(game.combat).filter((x) => x.actor.type === 'character' && !outOfFight(x))) {
      try {
        const skill = has(c.actor, 'high-speed', 'alta velocidade|high speed');
        if (skill && have(c.actor, 'mp') >= 10) {
          await give({ actor: c.actor.uuid, name: skill.name, text: `Antes da primeira rodada: um ataque livre, Atrapalhar ou Objetivo, com +${levelOf(skill)} no teste.`, attack: {}, actions: ['hinder', 'objective'], effect: 'pfu-high-speed-check-bonus', cost: { item: skill.uuid, resource: 'mp', amount: 10 } });
        }
      } catch (err) {
        fail(`começo do conflito de ${c.actor.name}`, err);
      }
    }
  });
}
