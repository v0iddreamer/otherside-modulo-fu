/** As outras classes com características próprias: Dançarino, Simbolista, Florista, Invocador, Inventor, Piloto, Arcanista e Mutante. */
import { COND, alliesOf, ask, clockOf, curesIn, dataOf, dropLines, feature, featuresOf, foesOf, has, have, levelOf, markUsed, partyOf, plain, post, raw, said, step, usedNow, windows, withFeature } from './base.mjs';
import { esc, num } from '../../util.mjs';
import { costOf, useItem } from '../../fu.mjs';
import { turnKey } from '../../state/combat.mjs';
import { strike } from './free.mjs';
import { give } from './extra.mjs';
import { afterDismiss, afterPlant, noteSummon } from './command.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { afflict } from '../forge/powers.mjs';

const ONE = { rule: 'single', max: 1 };
const SELF = { rule: 'self', max: 0 };
const ANY = { rule: 'special', max: 0 };
const choose = (label, name, items, value = items[0]?.id) => ({ name, label, value, options: items.map((i) => [i.id, i.name]) });
const about = (actor, item, text) => said(actor, text ?? dataOf(item).description).slice(0, 420);
const card = (actor, item, text) => ({ html: `<p>${esc(about(actor, item, text))}</p>`, ok: true });
/** Rola pela rotina do sistema, com os alvos da HUD e os dados do painel na mensagem. */
const cast = (actor, item, targets, more, roll) => withFeature(item, feature(actor, targets, more), () => useItem(actor, { uuid: item.uuid, name: item.name, roll }, targets));

/* ------------------------------------------------------------------ Dançarino */

/** Danças que mexem com outra criatura. needs: a condição que ela já precisa ter. */
const DANCES = {
  'banshee-dance': { target: ONE, offensive: true, needs: 'slow' }, 'kraken-dance': { target: ONE, offensive: true, needs: 'dazed' },
  'nightmare-dance': { target: ONE, offensive: true, needs: 'shaken' }, 'satyr-dance': { target: ONE, offensive: true, needs: 'weak' },
  'maenad-dance': { target: ONE, offensive: true }, 'peacock-dance': { target: ONE, offensive: true },
  'ouroboros-dance': { target: ONE }, 'unicorn-dance': { target: ONE, withSelf: true },
  'lion-dance': { target: SELF, cure: [{ statuses: Object.keys(COND), one: true }] },
};

/**
 * Espetáculo: no começo do turno, 1 PF por até três danças diferentes, na ordem escolhida e sem PM. Depois, nenhuma
 * dança até o fim do próximo turno (o efeito do sistema marca esse prazo).
 */
function showstopper(actor, dances) {
  const skill = has(actor, 'showstopper', 'espetáculo|showstopper');
  if (!skill || !game.combat?.started) return [];
  const armor = actor.items.get?.(actor.system?.equipped?.armor)?.system?.isMartial;
  const why = (armor?.value ?? armor) === true ? 'Não vale com armadura marcial' : usedNow(actor, 'dance') ? 'Você já dançou neste turno' : have(actor, 'fp') < 1 ? 'Falta 1 Ponto de Fabula' : '';
  const nth = ['Primeira', 'Segunda', 'Terceira'].slice(0, dances.length);
  return [{
    key: skill.id, item: skill, name: skill.name, cost: '1 PF', dim: !!why, summary: why || 'No começo do turno: até três danças de graça', desc: plain(skill.system.description),
    ask: async () => {
      if (why) return void ui.notifications.warn(`${skill.name}: ${why.toLowerCase()}.`);
      const got = await ask({
        title: skill.name, ok: 'Dançar', width: 620, text: 'Danças diferentes, nesta ordem, sem gastar PM.',
        fields: nth.map((label, i) => ({ name: `d${i}`, label, value: dances[i].id, options: [...(i ? [['', 'Nenhuma']] : []), ...dances.map((d) => [d.id, d.name])] })),
        preview: (v) => { const ids = nth.map((_, i) => v[`d${i}`]).filter(Boolean); const twin = new Set(ids).size < ids.length; return { html: twin ? '<p><b>Não repita a mesma dança.</b></p>' : `<p><b>1 PF</b>, ${ids.length} ${ids.length > 1 ? 'danças' : 'dança'}. Depois, sem dançar até o fim do seu próximo turno.</p>`, ok: !twin }; },
      });
      if (!got) return null;
      const steps = [];
      for (const dance of nth.map((_, i) => dances.find((d) => d.id === got[`d${i}`])).filter(Boolean)) {
        const rule = ruleFor(dance);
        let targets = [actor];
        if (rule.target !== SELF) {
          const units = rule.offensive ? foesOf(actor) : [...alliesOf(actor), ...foesOf(actor)];
          if (!units.length) continue;
          const aim = await ask({ title: dance.name, ok: 'Continuar', text: rule.needs ? `Na hora da dança, o alvo precisa estar ${COND[rule.needs]}.` : '', fields: [{ name: 'a', label: 'Alvo', multi: rule.target.max || 99, value: units.length === 1 ? [units[0].uuid] : [], options: units.map((a) => [a.uuid, a.name]) }], preview: (v) => ({ html: '', ok: v.a.length > 0 }) });
          if (!aim) return null;
          targets = units.filter((a) => aim.a.includes(a.uuid));
        }
        steps.push({ dance, rule, targets });
      }
      if (!steps.length) return null;
      const run = async () => {
        await afflict(actor, ['pfu-showstopper'], actor, skill);
        await markUsed(actor, 'dance');
        await post({ actor, item: skill, targets: [actor], skill: true, cost: { resource: 'fp', amount: 1 }, text: `<p>${esc(actor.name)} dança: ${steps.map((s) => esc(s.dance.name)).join(', ')}.</p>` });
        for (const { dance, rule, targets } of steps) await post({ actor, item: dance, targets: rule.withSelf ? [actor, ...targets] : targets, trait: 'dance', text: raw(dataOf(dance).description), data: danceData(dance, rule) });
      };
      return { target: { rule: 'none', max: 0 }, fixed: [actor], run };
    },
  }];
}
/** A regra de alvo de uma dança: a da tabela ou o que o texto dela diz. */
const ruleFor = (dance) => DANCES[dance.system?.fuid] ?? { target: /@/.test(raw(dataOf(dance).description)) && !/(you|você)\s+(gain|recover|recebe|ganha|recupera)/i.test(plain(dataOf(dance).description)) ? ANY : SELF };
/** A Hidra só recupera quando a pessoa sofre dano (reactions.mjs). */
const danceData = (dance, rule) => ({ ...(dance.system?.fuid === 'hydra-dance' ? { drop: ['gain'] } : {}), ...(rule.cure ? { cure: rule.cure } : {}) });
/** Depois do Espetáculo ninguém dança até o fim do próximo turno. */
const resting = (actor) => Array.from(actor.effects ?? []).some((e) => !e.disabled && e.system?.fuid === 'pfu-showstopper');

function dancer(actor) {
  const dances = featuresOf(actor, 'dance');
  if (!dances.length) return [];
  if (resting(actor)) return [{ key: dances[0].id, item: dances[0], name: 'Dançar', cost: '', dim: true, summary: 'Depois do Espetáculo, sem dançar até o fim do seu próximo turno', run: () => ui.notifications.warn('Depois do Espetáculo, sem dançar até o fim do seu próximo turno.') }];
  if (usedNow(actor, 'dance')) return [{ key: dances[0].id, item: dances[0], name: 'Dançar', cost: '', dim: true, why: 'Você já dançou neste turno.', summary: 'Uma vez por turno: você já dançou', ask: async () => null }, ...showstopper(actor, dances)];
  const last = actor.getFlag?.('projectfu', 'PreviousDance') ?? actor.flags?.projectfu?.PreviousDance ?? null;
  const priceOf = (d) => (last && last !== d.system?.fuid ? 5 : 10);
  const cheap = Math.min(...dances.map(priceOf));
  const lead = has(actor, 'follow-my-lead', 'me acompanhe|follow my lead');
  return [{
    key: dances[0].id, item: dances[0], name: 'Dançar', cost: `${cheap} PM`, dim: have(actor, 'mp') < cheap, summary: 'Uma vez por turno, sem gastar a ação', desc: 'Uma dança diferente da do turno passado custa 5 PM; as outras, 10.',
    ask: async () => {
      const pairs = lead && have(actor, 'mp') >= cheap + 10 ? alliesOf(actor) : [];
      const got = await ask({
        title: 'Dançar', ok: 'Dançar',
        fields: [choose('Dança', 'd', dances), pairs.length && { name: 'par', label: `${lead.name}: levar um aliado (10 PM)`, value: '', options: [['', 'Ninguém'], ...pairs.map((a) => [a.uuid, a.name])] }].filter(Boolean),
        preview: (v) => { const d = dances.find((i) => i.id === v.d); const price = priceOf(d); const lasts = dataOf(d).duration === 'nextTurn'; return { html: `<p><b>${price} PM</b>${lasts ? ', até o seu próximo turno' : ''}.</p>${card(actor, d).html}${v.par && !lasts ? '<p><b>Só dança que dura até o próximo turno leva um aliado.</b></p>' : ''}`, ok: have(actor, 'mp') >= price && (!v.par || lasts) }; },
      });
      const dance = dances.find((i) => i.id === got?.d);
      if (!dance) return null;
      const rule = ruleFor(dance);
      const pair = got.par ? fromUuidSync(got.par) : null;
      return {
        name: dance.name, cost: `${priceOf(dance)} PM`, summary: about(actor, dance), target: rule.target, offensive: !!rule.offensive,
        run: async (targets) => {
          const bad = rule.needs && targets.find((a) => !a.statuses?.has?.(rule.needs));
          if (bad) return void ui.notifications.warn(`${dance.name}: ${bad.name} precisa estar ${COND[rule.needs]}.`);
          await cast(actor, dance, rule.withSelf ? [actor, ...targets.filter((a) => a !== actor)] : targets, {
            ...danceData(dance, rule),
            ...(pair ? { self: [actor.uuid, pair.uuid], costs: [{ name: lead.name, resource: 'mp', amount: 10 }] } : {}),
          }, () => dance.roll());
          await markUsed(actor, 'dance');
        },
      };
    },
  }, ...showstopper(actor, dances)];
}

/* ------------------------------------------------------------------ Simbolista */

function symbolist(actor) {
  const symbols = featuresOf(actor, 'symbol');
  if (!symbols.length) return [];
  const ofuda = has(actor, 'ofuda-mastery', 'maestria (?:em|de) ofuda|ofuda mastery') && have(actor, 'mp') >= 20;
  const skill = has(actor, 'symbolism', 'simbolismo|symbolism');
  return [{
    key: symbols[0].id, item: symbols[0], skill, name: 'Criar símbolo', cost: '2 PI', dim: have(actor, 'ip') < 2 && !ofuda, summary: 'Coloca um símbolo em uma criatura',
    desc: `Até ${levelOf(skill) + 1} símbolos ativos ao mesmo tempo. Vai em você, em um aliado ou em um inimigo que você acertou.`,
    ask: async () => {
      const got = await ask({
        title: 'Criar símbolo', fields: [choose('Símbolo', 's', symbols), ofuda && { name: 'pago', label: 'Pagar com', value: have(actor, 'ip') < 2 ? 'mp' : 'ip', options: [['ip', '2 PI', have(actor, 'ip') < 2], ['mp', '20 PM']] }].filter(Boolean),
        preview: (v) => card(actor, symbols.find((i) => i.id === v.s)),
      });
      const item = symbols.find((i) => i.id === got?.s);
      if (!item) return null;
      const cost = got.pago === 'mp' ? { resource: 'mp', amount: 20 } : { resource: 'ip', amount: 2 };
      return { name: item.name, target: ONE, summary: about(actor, item), cost: got.pago === 'mp' ? '20 PM' : '2 PI', run: (targets) => post({ actor, item, targets, cost, text: symbolText(item), data: { together: true } }) };
    },
  }];
}
/** Só o que o alvo ganha: o que acontece depois (perder PV ao agir) não é na criação. */
const symbolText = (item) => dropLines(dataOf(item).description, /^(you spend|voc[êe] (?:gasta|paga)|target loses|alvo perde)\s*:?/i);

/* ------------------------------------------------------------------ Florista */

const seedText = (seed, filled) => raw(Array.from(dataOf(seed).effects ?? []).find((e) => num(e.start) <= filled && num(e.end) >= filled)?.effect ?? '');
const planted = (actor) => actor.system?.floralist?.planted ?? null;

/** Quem o efeito da semente alcança e o que ele cura, pelo que está escrito. */
export const seedPlan = (actor, seed, filled) => planOf(actor, seedText(seed, filled));
function planOf(actor, html) {
  const text = plain(html);
  const wide = /\b(allies|every ally|aliad[oa]s|and<?\/?\w*>? every other|every other player)\b/i.test(text);
  const self = /choose yourself|escolha você/i.test(text);
  const one = /choose (?:an|up to one) enemy|escolha (?:um|até um) inimig/i.test(text);
  let foes = foesOf(actor);
  const sick = text.match(/enem\w+[^.]*suffering from (\w+)/i)?.[1]?.toLowerCase();
  if (COND[sick]) foes = foes.filter((a) => a.statuses?.has?.(sick));
  const allies = wide || self ? partyOf(actor) : [actor];
  const cures = !/@(EFFECT|GAIN|DMG|LOSS)\[/.test(html) && curesIn(html);
  return { text, one, allies, foes, pickOne: one || self, cure: cures ? [{ statuses: cures, to: allies.map((a) => a.uuid) }] : [] };
}

export async function useSeed(actor, seed, targets = null) {
  const plan = seedPlan(actor, seed, num(clockOf(actor, 'garden')?.current));
  if (!plan.text) return;
  const foes = targets ?? plan.foes;
  await cast(actor, seed, foes, { allies: plan.allies.map((a) => a.uuid), foes: foes.map((a) => a.uuid), cure: plan.cure, pickOne: plan.pickOne }, () => seed.roll());
}

function floralist(actor) {
  const seeds = featuresOf(actor, 'magiseed');
  const garden = featuresOf(actor, 'garden')[0];
  if (!seeds.length) return [];
  const now = planted(actor);
  const clock = clockOf(actor, 'garden');
  const filled = num(clock?.current);
  const skill = has(actor, 'chloromancy', 'cloromancia|chloromancy');
  const price = num(costOf(skill)?.amount) || 20;
  const plant = async (seed, cost) => {
    const own = actor.system.floralist;
    if (!own?.garden) {
      if (!garden) return void ui.notifications.warn(`${actor.name} precisa do item Jardim na ficha.`);
      await own.toggleActiveGarden(garden);
    }
    const old = planted(actor);
    if (old) await actor.system.floralist.togglePlantedMagiseed(old);
    await withFeature(seed, feature(actor, [actor], cost ? { costs: [{ name: skill?.name ?? 'Plantar', resource: 'mp', amount: cost }] } : {}), () => actor.system.floralist.togglePlantedMagiseed(seed));
    const text = seedText(seed, num(clockOf(actor, 'garden')?.current));
    if (text && !/end of your turn|fim do seu turno/i.test(plain(text))) await useSeed(actor, seed);
    if (old) await lastBloom(actor, old);
    if (cost) await afterPlant(actor); // o Enxerto não paga e não conta
  };
  const pickSeed = (title, cost, skip) => async () => {
    const list = seeds.filter((s) => s !== skip);
    const got = await ask({ title, ok: 'Plantar', fields: [choose('Magissemente', 's', list)], preview: (v) => { const s = list.find((i) => i.id === v.s); return { html: `<ul>${Array.from(dataOf(s).effects ?? []).map((e) => `<li><b>Relógio ${num(e.start) === num(e.end) ? e.start : `${e.start} a ${e.end}`}</b>: ${esc(about(actor, s, e.effect))}</li>`).join('')}</ul>`, ok: true }; } });
    const seed = list.find((s) => s.id === got?.s);
    return seed ? { name: seed.name, target: { rule: 'none', max: 0 }, fixed: [actor], run: () => plant(seed, cost) } : null;
  };
  if (!now) {
    return [{ key: seeds[0].id, item: seeds[0], skill, name: 'Plantar magissemente', cost: `${price} PM`, dim: have(actor, 'mp') < price, summary: `Jardim vazio, relógio ${filled}/${num(clock?.max) || 4}`, desc: 'A semente fica no jardim e o Relógio de Crescimento avança sozinho no fim do seu turno. Cheio, a semente sai.', ask: pickSeed('Plantar magissemente', price) }];
  }
  const plan = seedPlan(actor, now, filled);
  const out = [{
    key: now.id, item: now, skill, name: now.name, cost: `Relógio ${filled}/${num(clock?.max) || 4}`, dim: !plan.text, summary: about(actor, now, seedText(now, filled)) || 'Sem efeito com o relógio assim', desc: 'Efeito da semente plantada para o relógio de agora. No fim do turno ele também aparece sozinho.',
    target: plan.one ? ONE : { rule: 'none', max: 0 }, offensive: plan.one, run: (targets) => useSeed(actor, now, plan.one ? targets : null),
  }];
  const graft = has(actor, 'graft', 'enxerto|enxertar|graft');
  if (graft && filled > 0 && seeds.length > 1) out.push({ key: graft.id, item: graft, name: `${graft.name}: trocar a semente`, cost: '', summary: 'O relógio continua como está', desc: plain(graft.system.description), ask: pickSeed(graft.name, 0, now) });
  return out;
}

/** Cloromancia Maior: a semente que saiu repete um dos efeitos de fim de turno dela. */
const atEnd = (seed) => Array.from(dataOf(seed).effects ?? []).map((e) => raw(e.effect)).filter((t) => /end of your turn|fim do seu turno/i.test(plain(t)));
const bloomed = new Map(); // ator → turno em que já usou
async function lastBloom(actor, seed) {
  const skill = has(actor, 'greater-chloromancy', 'cloromancia maior|greater chloromancy');
  const turn = turnKey(game.combat);
  if (!skill || !atEnd(seed).length || have(actor, 'mp') < 20 || (turn && bloomed.get(actor.uuid) === turn)) return;
  bloomed.set(actor.uuid, turn);
  await give({ kind: 'bloom', actor: actor.uuid, name: skill.name, item: skill.uuid, seed: seed.uuid });
}
windows.bloom = async (g) => {
  const [actor, seed, skill] = [g.actor, g.seed, g.item].map((u) => fromUuidSync(u));
  const texts = atEnd(seed);
  const got = await ask({
    title: `${skill.name}: ${seed.name}`, ok: 'Usar', cancel: 'Não usar', width: 600, text: 'A semente saiu do jardim. Por 20 PM, um dos efeitos dela acontece mais uma vez.',
    fields: [{ name: 'e', label: 'Efeito', value: '0', options: texts.map((t, i) => [i, `Efeito ${i + 1}`]) }], preview: (v) => ({ html: `<p>${esc(about(actor, seed, texts[Number(v.e)]))}</p>`, ok: have(actor, 'mp') >= 20 }),
  });
  if (!got) return;
  const text = texts[Number(got.e)];
  const plan = planOf(actor, text);
  await post({ actor, item: seed, targets: plan.foes, skill: true, cost: { resource: 'mp', amount: 20 }, text, data: { allies: plan.allies.map((a) => a.uuid), foes: plan.foes.map((a) => a.uuid), cure: plan.cure, pickOne: plan.pickOne } });
};

/** Fim do turno do Florista: o relógio avança; cheio, a semente sai; senão, o efeito do relógio de agora. */
export async function growGarden(actor) {
  const seed = planted(actor);
  const clock = clockOf(actor, 'garden');
  if (!seed || !clock) return;
  const before = seedText(seed, num(clock.current));
  await actor.updateProgress('garden', 1);
  const filled = num(clockOf(actor, 'garden').current);
  if (filled >= num(clock.max)) {
    await actor.system.floralist.togglePlantedMagiseed(seed);
    await actor.updateProgress('garden', -filled);
    return lastBloom(actor, seed);
  }
  const text = seedText(seed, filled);
  // o que vale o tempo todo só entra de novo quando muda; o de "fim do turno" acontece sempre
  if (text !== before) await uproot(actor, seed, filled);
  if (text && (text !== before || /end of your turn|fim do seu turno/i.test(plain(text)))) await useSeed(actor, seed);
}

const effectsIn = (text) => [...raw(text).matchAll(/@EFFECT\[(pfu-[\w-]+)/g)].map((m) => m[1]);
/** Tira do grupo o que vinha de sementes que saíram do jardim ou de outra faixa do relógio. */
export async function uproot(actor, seed = planted(actor), filled = num(clockOf(actor, 'garden')?.current)) {
  const stay = new Set(seed ? effectsIn(seedText(seed, filled)) : []);
  const gone = new Set(featuresOf(actor, 'magiseed').flatMap((s) => Array.from(dataOf(s).effects ?? []).flatMap((e) => effectsIn(e.effect))).filter((f) => !stay.has(f)));
  if (!gone.size) return;
  for (const a of partyOf(actor)) {
    for (const e of Array.from(a.effects ?? []).filter((x) => gone.has(x.system?.fuid))) await e.delete();
  }
}

export function initGarden() {
  Hooks.on('deleteCombat', () => mixed.clear());
  Hooks.on('projectfu.events.combat', (event, register) => {
    // só o computador que passa o turno recebe este evento
    const actor = event.type === 'FU.EndOfTurn' ? event.actor : null;
    if (actor && planted(actor)) register(() => growGarden(actor));
  });
  Hooks.on('updateActor', (actor, change) => {
    if (isActiveGM() && change.system?.floralist && 'planted' in change.system.floralist) uproot(actor).catch((err) => fail('jardim', err));
  });
}

/* ------------------------------------------------------------------ Invocador */

const SPRINGS = { air: 'Ar', earth: 'Terra', fire: 'Fogo', lightning: 'Raio', water: 'Água' };
const POWERS = { basic: ['basic'], advanced: ['basic', 'advanced'], superior: ['basic', 'advanced', 'superior1', 'superior2'] };
const WIDE = ['arcane', 'bow', 'brawling', 'flail', 'sword', 'thrown'];

function invoker(actor) {
  const item = featuresOf(actor, 'invocations')[0];
  if (!item) return [];
  const skill = has(actor, 'invocation', 'invocação|invocation');
  return [{
    key: item.id, item, skill, name: 'Invocar', cost: '5 PM', dim: have(actor, 'mp') < 5, summary: 'Usa um manancial da cena', desc: 'Escolha o manancial e a invocação; o efeito cai em uma criatura que você vê.',
    ask: async () => {
      const active = actor.wellspringManager?.activeWellsprings ?? {};
      const open = Object.keys(SPRINGS).filter((k) => active[k] === true);
      const springs = open.length ? open : Object.keys(SPRINGS);
      const powers = POWERS[dataOf(item).level] ?? POWERS.basic;
      const all = springs.flatMap((s) => powers.map((p) => ({ id: `${s}:${p}`, name: `${SPRINGS[s]} · ${dataOf(item)[s]?.[p]?.name ?? p}`, s, p })));
      const linked = has(actor, 'linked-invocation', 'invocações conectadas|invocação encadeada|linked invocation');
      const max = Math.min(levelOf(linked), Math.floor((have(actor, 'mp') - 5) / 10));
      const got = await ask({
        title: 'Invocar', ok: 'Invocar', width: 600, text: open.length ? '' : 'O mestre não marcou os mananciais desta cena. Escolha um dos que ele disse.',
        fields: [choose('Invocação', 'i', all), max > 0 && { name: 'mais', label: `${linked.name}: criaturas a mais`, value: '0', options: Array.from({ length: max + 1 }, (_, n) => [n, n ? `+${n} · ${n * 10} PM` : 'Nenhuma']) }].filter(Boolean),
        preview: (v) => { const x = all.find((i) => i.id === v.i); return card(actor, item, dataOf(item)[x.s][x.p].description); },
      });
      const pick = all.find((i) => i.id === got?.i);
      if (!pick) return null;
      const more = num(got.mais);
      const text = raw(dataOf(item)[pick.s][pick.p].description);
      const expanded = has(actor, 'wellspring-expansion', 'expandir manancial|wellspring expansion') && [actor.system?.equipped?.mainHand, actor.system?.equipped?.offHand].some((id) => WIDE.includes(actor.items.get?.(id)?.system?.category?.value));
      // a maldição tem uma versão mais forte: vale uma só
      const hexes = [...text.matchAll(/pfu-[\w-]*hex[\w-]*/g)].map((m) => m[0]);
      const drop = hexes.length > 1 ? hexes.filter((h) => h.endsWith('-wellspring-expansion') !== !!expanded) : [];
      return {
        name: pick.name, summary: about(actor, item, text), offensive: !/@GAIN/.test(text), target: more ? { rule: 'multiple', max: 1 + more } : ONE,
        run: (targets) => cast(actor, item, targets, { drop, ...(more ? { costs: [{ name: linked.name, resource: 'mp', amount: more * 10 }] } : {}) }, () => dataOf(item).useInvocation(pick.s, pick.p)),
      };
    },
  }];
}

/* ------------------------------------------------------------------ Inventor */

const RANKS = { basic: 'Básico', advanced: 'Avançado', superior: 'Superior' };
const upTo = (rank) => Object.keys(RANKS).slice(0, Object.keys(RANKS).indexOf(rank) + 1);
/** Quem a mistura atinge, pelo dado posto em "alvo". */
export function mixTarget(face) {
  if (face <= 6) return ['Você ou um aliado', 'aliado'];
  if (face <= 11) return ['Um inimigo', 'inimigo'];
  if (face <= 16) return ['Você e todos os aliados', 'grupo'];
  return ['Todos os inimigos', 'inimigos'];
}
const EFFECT_TABLE = 'Compendium.projectfu.rollable-tables.RollTable.TvH7gOE0xQYeimUF';
const rowText = (table, face) => { const r = table?.getResultsForRoll?.(face)?.[0]; return raw(r?.description || r?.text || r?.getChatText?.() || ''); };
/** O texto da tabela traz os três níveis de dano: fica só o do nível de quem criou. */
export function byLevel(actor, text) {
  const all = [...raw(text).matchAll(/@DMG\[[^\]]*\](?:\{[^}]*\})?/g)].map((m) => m[0]);
  const type = (s) => s.replace(/^@DMG\[|\].*$/g, '').trim().split(/\s+/).pop();
  if (all.length !== 3 || new Set(all.map(type)).size !== 1) return raw(text);
  return `<p>Cada alvo sofre: ${step(actor, ...all)}</p>`;
}

/** Mistura já rolada neste turno: fechar a janela ou voltar da mira não dá outra rolagem. Sai quando a poção é criada. */
const mixed = new Map();
const mixSlot = (actor, item) => `${game.combat?.id}|${actor.uuid}|${item.id}`;
function pendingMix(actor, item) {
  const mix = mixed.get(mixSlot(actor, item));
  return mix && mix.turn === turnKey(game.combat) ? mix : null;
}

function tinkerer(actor) {
  const skill = has(actor, 'gadgets', 'engenhocas|invenções|gadgets');
  const alchemy = featuresOf(actor, 'alchemy')[0];
  const magitech = featuresOf(actor, 'magitech')[0];
  const out = [];
  if (alchemy) {
    const ranks = upTo(dataOf(alchemy).rank || 'basic');
    const conf = (r) => dataOf(alchemy).config?.ranks?.[r] ?? {};
    const priceOf = (r) => num(conf(r).cost) || 3 + ranks.indexOf(r);
    const diceOf = (r) => num(conf(r).dice) || 2 + ranks.indexOf(r);
    out.push({
      key: alchemy.id, item: alchemy, name: alchemy.name, cost: `${priceOf('basic')} PI`, dim: have(actor, 'ip') < priceOf('basic'), summary: pendingMix(actor, alchemy) ? `Dados deste turno: ${pendingMix(actor, alchemy).faces.join(', ')}` : 'Rola d20 e divide entre alvo e efeito', desc: 'Role os d20 da mistura, ponha um em alvo e outro em efeito. Só então a poção sai.',
      ask: async () => {
        const kept = pendingMix(actor, alchemy);
        const got = kept ? { r: kept.r } : await ask({ title: alchemy.name, ok: 'Misturar', fields: [{ name: 'r', label: 'Mistura', value: 'basic', options: ranks.map((r) => [r, `${RANKS[r]} · ${diceOf(r)}d20 · ${priceOf(r)} PI`, have(actor, 'ip') < priceOf(r)]) }] });
        if (!got) return null;
        const table = dataOf(alchemy).config?.effectRollTable ?? await fromUuid(EFFECT_TABLE);
        let faces = kept?.faces;
        if (!faces) {
          const slot = mixSlot(actor, alchemy);
          const turn = turnKey(game.combat);
          const roll = await new Roll(`${diceOf(got.r)}d20`).evaluate();
          faces = roll.dice[0].results.map((r) => r.result);
          mixed.set(slot, { turn, r: got.r, faces });
          await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${esc(alchemy.name)}: mistura ${RANKS[got.r].toLowerCase()}. Um dado vai para o alvo e outro para o efeito.` });
        }
        const always = Array.from(dataOf(alchemy).config?.alwaysAvailableEffects ?? []);
        const secret = has(actor, 'great-cauldrons-secret', "segredo do grande caldeirão|great cauldron's secret");
        const say = (f) => said(actor, byLevel(actor, rowText(table, f)));
        const pickDice = {
          title: `${alchemy.name}: ${faces.join(', ')}`, ok: 'Criar', width: 620, text: 'Se você voltar agora, estes dados continuam valendo até o fim do turno.',
          fields: [
            { name: 'alvo', label: 'Dado do alvo', value: '0', options: faces.flatMap((f, i) => [[String(i), `${f} · ${mixTarget(f)[0]}`]]).concat(secret ? [['s13', `13 · ${mixTarget(13)[0]}`], ['s17', `17 · ${mixTarget(17)[0]}`]] : []) },
            { name: 'efeito', label: 'Dado do efeito', value: '1', options: faces.map((f, i) => [String(i), String(f)]).concat(always.map((t, i) => [`a${i}`, plain(t).slice(0, 60)])) },
          ],
          preview: (v) => {
            const same = v.alvo === v.efeito;
            const text = v.efeito?.startsWith('a') ? plain(always[Number(v.efeito.slice(1))]) : say(faces[Number(v.efeito)]);
            return { html: `<p>${esc(text)}</p>${same ? '<p><b>Os dois não podem ser o mesmo dado.</b></p>' : ''}`, ok: !same };
          },
        };
        const dice = await ask(pickDice);
        const pay = { resource: 'ip', amount: priceOf(got.r) };
        if (!dice) return null;
        const aim = mixTarget(dice.alvo.startsWith('s') ? Number(dice.alvo.slice(1)) : faces[Number(dice.alvo)])[1];
        const text = dice.efeito.startsWith('a') ? raw(always[Number(dice.efeito.slice(1))]) : byLevel(actor, rowText(table, faces[Number(dice.efeito)]));
        const cure = !/@/.test(text) && curesIn(text);
        const run = async (targets) => {
          await post({ actor, item: alchemy, targets, cost: pay, text: `<p>${text.replace(/^<p>|<\/p>$/g, '')}</p>`, tags: [`Mistura ${RANKS[got.r].toLowerCase()}`], data: cure ? { cure: [{ statuses: cure }] } : {} });
          mixed.delete(mixSlot(actor, alchemy));
        };
        const fixed = { grupo: partyOf, inimigos: foesOf }[aim]?.(actor);
        return { name: alchemy.name, cost: `${pay.amount} PI`, summary: plain(text), offensive: aim.startsWith('inimigo'), run, target: fixed ? { rule: 'none', max: 0 } : ONE, ...(fixed ? { fixed } : {}) };
      },
    });
  }
  if (magitech) {
    out.push({ key: magitech.id, item: magitech, name: magitech.name, cost: '10 PM', dim: have(actor, 'mp') < 10, offensive: true, summary: 'Assume o controle de um constructo ou elemental', desc: plain(dataOf(magitech).basic) || 'O alvo precisa ter uma condição: ele se cura de todas, o mestre mostra a ficha e você escolhe a ação dele.', target: ONE,
      run: async (targets) => {
        const [t] = targets;
        if (t && !['construct', 'elemental'].includes(t.system?.species?.value)) return void ui.notifications.warn(`${t.name} não é constructo nem elemental.`);
        if (t && !Object.keys(COND).some((s) => t.statuses?.has?.(s))) return void ui.notifications.warn(`${t.name} precisa estar com alguma condição.`);
        await post({ actor, item: magitech, targets, skill: true, cost: { resource: 'mp', amount: 10 }, text: '<p>O alvo se cura de todas as condições. O mestre mostra a ficha dele, e você escolhe uma ação que ele faz agora como aliado do grupo.</p>', data: { cure: [{ statuses: Object.keys(COND) }] } });
      } });
  }
  if (out[0]) out[0].skill = skill;
  return out;
}

/* ------------------------------------------------------------------ Piloto */

function pilot(actor) {
  const vehicles = featuresOf(actor, 'vehicle');
  const own = actor.system?.vehicle;
  if (!vehicles.length || !own) return [];
  const mods = ['weaponModule', 'armorModule', 'supportModule'].flatMap((t) => featuresOf(actor, t).map((item) => ({ item, t })));
  const on = (m) => m === own.armor || own.weapons?.includes(m) || own.supports?.includes(m);
  const update = (data) => actor.update({ 'system.vehicle': data });
  const car = own.vehicle;
  const tech = has(actor, 'compression-tech', 'compressão tecnológica|tecnologia de compressão|compression tech');
  const free = dataOf(car ?? vehicles[0]).frame === 'exoskeleton';
  const enter = async () => {
    if (!actor.system.vehicle.vehicle) await update(actor.system.vehicle.updateActiveVehicle(vehicles[0]));
    await update(actor.system.vehicle.updateEmbarked());
    const inside = actor.system.vehicle.embarked;
    const item = actor.system.vehicle.vehicle ?? vehicles[0];
    await post({ actor, item, targets: [actor], text: `<p>${esc(actor.name)} ${inside ? 'entra em' : 'sai de'} ${esc(item.name)}.</p>`, cost: inside && tech && !free ? { resource: 'ip', amount: 2 } : null });
  };
  const list = [{ key: (car ?? vehicles[0]).id, item: car ?? vehicles[0], skill: has(actor, 'personal-vehicle', 'veículo pessoal|personal vehicle'), name: own.embarked ? 'Sair do veículo' : 'Entrar no veículo', cost: !own.embarked && tech && !free ? '2 PI' : '', summary: (car ?? vehicles[0]).name, desc: 'Dentro do veículo valem os módulos ligados: as armas aparecem em ATACAR.', target: { rule: 'none', max: 0 }, fixed: [actor], run: enter }];
  if (car && mods.length) {
    list.push({
      key: mods[0].item.id, item: mods[0].item, name: 'Módulos do veículo', cost: `${mods.filter((m) => on(m.item)).length} ligados`, summary: 'Liga e desliga módulos', desc: 'Até uma armadura e, conforme o chassi, uma ou duas armas. Apoio não tem limite além dos espaços.',
      ask: async () => {
        const got = await ask({ title: 'Módulos do veículo', ok: 'Aplicar', width: 600, fields: [{ name: 'm', label: car.name, multi: 99, value: mods.filter((m) => on(m.item)).map((m) => m.item.id), options: mods.map((m) => [m.item.id, m.item.name]) }],
          preview: (v) => {
            const chosen = mods.filter((m) => v.m.includes(m.item.id));
            const arms = chosen.filter((m) => m.t === 'weaponModule');
            const slots = chosen.reduce((n, m) => n + (m.t === 'supportModule' && dataOf(m.item).complex ? 2 : 1), 0);
            const stop = chosen.filter((m) => m.t === 'armorModule').length > 1 ? 'Só uma armadura por vez.' : arms.length > (arms.some((m) => dataOf(m.item).complex) ? 1 : num(dataOf(car).weaponSlots) || 2) ? 'Armas demais para este chassi.' : '';
            return { html: `<p>${slots} de ${num(dataOf(car).moduleSlots) || 3} espaços.</p>${stop ? `<p><b>${stop}</b></p>` : ''}`, ok: !stop };
          } });
        if (!got) return null;
        const run = async () => {
          const change = mods.filter((m) => on(m.item) !== got.m.includes(m.item.id)).sort((a, b) => got.m.includes(a.item.id) - got.m.includes(b.item.id));
          for (const { item, t } of change) await update(actor.system.vehicle[{ weaponModule: 'updateActiveWeaponModules', armorModule: 'updateActiveArmorModule', supportModule: 'updateActiveSupportModules' }[t]](item));
        };
        return { target: { rule: 'none', max: 0 }, fixed: [actor], run };
      },
    });
  }
  return list;
}

/** Armas do veículo na lista de ATACAR enquanto o piloto está dentro. */
export function vehicleWeapons(actor) {
  const own = actor?.system?.vehicle;
  if (!own?.embarked) return [];
  return Array.from(own.weapons ?? []).filter((w) => dataOf(w).weaponType !== 'shield').map((w) => ({
    key: w.id, item: w, el: dataOf(w).damage?.type ?? '', name: w.name, summary: `${dataOf(w).weaponType === 'ranged' ? 'À distância' : 'Corpo a corpo'} · alvo único`, desc: plain(dataOf(w).description), tag: 'veículo',
    target: ONE, offensive: true, attackOrSpell: true, melee: dataOf(w).weaponType !== 'ranged', run: (targets) => strike(actor, w, targets),
  }));
}

/* ------------------------------------------------------------------ Arcanista */

function arcanist(actor) {
  const arcana = featuresOf(actor, 'arcanum');
  if (!arcana.length) return [];
  const skill = has(actor, 'bind-and-summon', 'vincular e (?:invocar|convocar)|bind and summon');
  const now = actor.items.get?.(actor.system?.equipped?.arcanum) ?? null;
  const cost = { resource: costOf(skill)?.resource ?? 'mp', amount: num(costOf(skill)?.amount) || 40 };
  if (!now) {
    const crisis = has(actor, 'emergency-arcanum', 'arcano emergencial|emergency arcanum');
    return [{
      key: arcana[0].id, item: arcana[0], skill, name: 'Invocar arcano', cost: `${cost.amount} PM`, dim: !crisis && have(actor, 'mp') < cost.amount, summary: 'Funde você com um arcano', desc: 'Enquanto durar a fusão, valem os benefícios dele. Dispensar o arcano solta o efeito final.',
      ask: async () => {
        const got = await ask({ title: 'Invocar arcano', ok: 'Fundir', width: 600, fields: [choose('Arcano', 'a', arcana)], preview: (v) => { const a = arcana.find((i) => i.id === v.a); return card(actor, a, dataOf(a).merge); } });
        const item = arcana.find((i) => i.id === got?.a);
        if (!item) return null;
        const run = async () => {
          await actor.update({ 'system.equipped.arcanum': item.id });
          // na fusão só vale o que o arcanista recebe na hora; o resto é usado depois
          const text = dropLines(dataOf(item).merge, /^(you spend|voc[êe] (?:gasta|paga)|targets? |enem|cada alvo|alvo)/i);
          await post({ actor, item: skill ?? item, flavor: item, targets: [actor], cost, trait: 'arcanum-summon', text });
          noteSummon(actor);
        };
        return { name: item.name, target: { rule: 'none', max: 0 }, fixed: [actor], run };
      },
    }];
  }
  const use = (text, trait, before, after) => async (targets) => {
    await before?.();
    await post({ actor, item: skill ?? now, flavor: now, targets, trait, text });
    await after?.();
  };
  const links = (t) => /@(DMG|GAIN|LOSS|EFFECT|TYPE)\[/.test(raw(t));
  const out = [{
    key: now.id, item: now, skill, name: `Dispensar ${now.name}`, cost: '', summary: 'Encerra a fusão e solta o efeito final', desc: about(actor, now, dataOf(now).dismiss),
    target: links(dataOf(now).dismiss) ? ANY : { rule: 'none', max: 0 }, offensive: /@DMG/.test(raw(dataOf(now).dismiss)), run: use(dataOf(now).dismiss, 'arcanum-dismiss', () => actor.update({ 'system.equipped.arcanum': null }), () => afterDismiss(actor)),
  }];
  if (dataOf(now).enablePulse && plain(dataOf(now).pulse)) out.push({ key: `${now.id}:pulso`, item: now, name: `Pulso de ${now.name}`, cost: '', summary: 'Sem encerrar a fusão', desc: about(actor, now, dataOf(now).pulse), target: ANY, offensive: /@DMG/.test(raw(dataOf(now).pulse)), run: use(dataOf(now).pulse, 'arcanum-pulse') });
  if (/@(DMG|GAIN)\[/.test(raw(dataOf(now).merge))) out.push({ key: `${now.id}:poder`, item: now, name: `Poder de ${now.name}`, cost: '', summary: 'O que a fusão deixa usar', desc: about(actor, now, dataOf(now).merge), target: ANY, run: use(dropLines(dataOf(now).merge, /^(you gain|voc[êe] (?:recebe|ganha))\s*:/i)) });
  return out;
}

/* ------------------------------------------------------------------ Mutante */

function mutant(actor) {
  const forms = featuresOf(actor, 'therioform');
  const skill = has(actor, 'theriomorphosis', 'teriomorfose|theriomorphosis');
  if (!forms.length) return [];
  const now = Array.from(actor.system?.equipped?.therioforms ?? []);
  const price = Math.floor(have(actor, 'hp') / 3);
  const max = has(actor, 'greater-theriomorphosis', 'teriomorfose maior|greater theriomorphosis') ? 3 : 2;
  return [{
    key: forms[0].id, item: forms[0], skill, name: 'Assumir terioformas', cost: `${price} PV`, summary: now.length ? `Ativas: ${forms.filter((f) => now.includes(f.id)).map((f) => f.name).join(', ')}` : `Até ${max} ao mesmo tempo`, desc: 'Custa um terço dos seus PV de agora. As formas novas tomam o lugar das antigas.',
    ask: async () => {
      const got = await ask({ title: 'Terioformas', ok: 'Transformar', width: 600, text: `Até ${max}. Custa ${price} PV.`, fields: [{ name: 'f', label: 'Formas', multi: max, value: now, options: forms.map((f) => [f.id, f.name]) }],
        preview: (v) => ({ html: forms.filter((f) => v.f.includes(f.id)).map((f) => `<p><b>${esc(f.name)}</b>: ${esc(about(actor, f))}</p>`).join('') || '<p>Nenhuma marcada: volta à forma normal, sem custo.</p>', ok: true }) });
      if (!got) return null;
      const chosen = forms.filter((f) => got.f.includes(f.id));
      const run = async () => {
        await actor.update({ 'system.equipped.therioforms': chosen.map((f) => f.id) });
        await post({ actor, item: skill ?? chosen[0] ?? forms[0], targets: [actor], trait: chosen.length ? 'therioform-manifest' : null, cost: chosen.length ? { resource: 'hp', amount: price } : null, text: `<p>${esc(actor.name)} ${chosen.length ? `assume ${chosen.map((f) => esc(f.name)).join(' e ')}` : 'volta à forma normal'}.</p>` });
      };
      return { target: { rule: 'none', max: 0 }, fixed: [actor], run };
    },
  }];
}

export const others = [dancer, symbolist, floralist, invoker, tinkerer, pilot, arcanist, mutant];
