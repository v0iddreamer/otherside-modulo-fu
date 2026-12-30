/**
 * Psiônico: cada dom responde a um acontecimento, custa 5 PM por seção cheia do Relógio Mental (mínimo 5) e avança o
 * relógio uma seção depois de resolvido. O valor é contado antes de o relógio andar.
 * Os dons que mudam o dano causado aparecem na janela de dano do próprio ProjectFU; os outros, aqui e em reactions.mjs.
 */
import { alliesOf, ask, clockOf, dataOf, dropLines, featuresOf, foesOf, has, have, levelOf, load, partyOf, plain, post, raw, step, SPEND_LINE } from './base.mjs';
import { num } from '../../util.mjs';
import { inCrisis } from '../../rules/table.mjs';

const CLOCK = 'brainwave-clock';
export const mind = (actor) => num(clockOf(actor, CLOCK)?.current);
export const giftCost = (actor) => Math.max(5, mind(actor) * 5);
export const giftNamed = (actor, fuid) => featuresOf(actor, 'psychicGift').find((i) => i.system?.fuid === fuid) ?? null;
/** O efeito Foco que este Psiônico pôs em alguém. Sem origem anotada (posto à mão pelo mestre), vale também. */
export const isFocus = (actor, other) => other.uuid !== actor.uuid && Array.from(other.effects ?? []).some((e) => {
  const by = e.flags?.projectfu?.Source?.actorUuid;
  return !e.disabled && e.statuses?.has?.('focus') && (!by || by === actor.uuid);
});
/** Nos níveis 20 e 40, a recuperação e a perda de PM dos dons sobem (Techno Fantasy, p. 152). */
const growth = (actor) => step(actor, 0, 10, 20);
/** Foco Cognitivo: o foco recupera mais NP × 2. */
const focusExtra = (actor, target) => (target && isFocus(actor, target) ? levelOf(has(actor, 'cognitive-focus', 'foco cognitivo|cognitive focus')) * 2 : 0);
const BASE = { 'life-transference': 5, 'psychic-backlash': 5, 'reassuring-presence': 10 };
/** Quanto o dom recupera ou tira agora. */
export const giftAmount = (actor, fuid, target = null) => BASE[fuid] + mind(actor) * 5 + growth(actor) + (fuid === 'psychic-backlash' ? 0 : focusExtra(actor, target));
/** Transferência de Vida: só quem usa ou o aliado que é o foco, e só em Crise. */
export const lifeTargets = (actor) => partyOf(actor).filter((a) => canLive(a, actor));
const canLive = (a, actor) => inCrisis(a) && (a.uuid === actor.uuid || (isFocus(actor, a) && alliesOf(actor).some((x) => x.uuid === a.uuid)));
/** Soma nos números do texto da ficha. */
export const raise = (text, gain, loss) => text.replace(/@(GAIN|LOSS)\[(.+?) (hp|mp)\]/g, (all, kind, n, res) => { const more = kind === 'GAIN' ? gain : loss; return more ? `@${kind}[(${n})+${more} ${res}]` : all; });
/** Defesa e Defesa Mágica do Escudo Psíquico. */
export const shieldOf = (actor) => num(actor.system?.attributes?.wlp?.current) + mind(actor) * 2;

/** Um dom que muda o dano já é oferecido pelo sistema na hora de rolar. */
const inDamage = (item) => Array.from(item.effects ?? []).some((e) => Object.values(e.system?.rules?.elements ?? {}).some((r) => Object.values(r.actions ?? {}).some((a) => a.variant === 'psychicGift')));

const RULES = {
  'life-transference': { target: { rule: 'single', max: 1 }, says: (n, a) => `Você ou o aliado que é seu foco, em Crise, recupera ${giftAmount(a, 'life-transference')} PV.`, fits: canLive, no: 'não pode receber: só você ou o aliado que é seu foco, em Crise' },
  'psychic-backlash': { target: { rule: 'single', max: 1 }, offensive: true, says: (n, a) => `O inimigo perde ${giftAmount(a, 'psychic-backlash')} PM e fica Atordoado ou Abalado.` },
  'psychic-shield': { target: { rule: 'self', max: 0 }, says: (n, a) => `Defesa e Defesa Mágica valem ${shieldOf(a)} contra um teste.` },
  'reassuring-presence': { target: { rule: 'single', max: 1 }, says: (n, a) => `O aliado coberto recupera ${giftAmount(a, 'reassuring-presence')} PM.` },
  clairvoyance: { target: { rule: 'none', max: 0 }, says: () => 'Uma pergunta ao mestre sobre um NPC, que responde com a verdade.' },
};
const ruleOf = (item) => RULES[item.system?.fuid] ?? { target: { rule: 'special', max: 0 }, says: () => plain(dataOf(item).description).slice(0, 220) };

export function esper(actor) {
  const gifts = featuresOf(actor, 'psychicGift');
  if (!gifts.length) return [];
  const clock = clockOf(actor, CLOCK);
  const cost = giftCost(actor);
  const list = gifts.filter((i) => !inDamage(i));
  const discharge = has(actor, 'brainwave-discharge', 'descarga de ondas mentais|descarga mental|brainwave discharge');
  const out = [];
  if (list.length) {
    out.push({
      key: list[0].id, item: list[0], name: 'Dons psíquicos', cost: `${cost} PM`, dim: have(actor, 'mp') < cost, summary: `Relógio Mental ${mind(actor)}/${num(clock?.max) || 4}`,
      desc: 'Cada dom responde a um acontecimento. O custo e a força crescem com o Relógio Mental, que avança uma seção depois do dom. Os dons de elemento aparecem na janela de dano quando você ataca.',
      ask: async () => {
        const got = await ask({
          title: 'Dons psíquicos', ok: 'Usar',
          fields: [{ name: 'dom', label: `Relógio Mental ${mind(actor)}/${num(clock?.max) || 4}`, value: list[0].id, options: list.map((i) => [i.id, i.name]) }],
          preview: (v) => { const i = list.find((x) => x.id === v.dom); return { html: `<p><b>${cost} PM</b>. ${ruleOf(i).says(mind(actor), actor)}</p><p>${plain(dataOf(i).trigger)}</p>`, ok: true }; },
        });
        const item = list.find((i) => i.id === got?.dom);
        if (!item) return null;
        const rule = ruleOf(item);
        return { name: item.name, summary: rule.says(mind(actor), actor), target: rule.target, offensive: !!rule.offensive, run: (targets) => useGift(actor, item, targets ?? []) };
      },
    });
  }
  if (discharge && clock && mind(actor) >= num(clock.max)) {
    out.push({
      key: discharge.id, item: discharge, name: discharge.name, cost: 'Relógio cheio', offensive: true, summary: 'Esvazia o relógio e causa dano físico', desc: plain(discharge.system.description),
      ask: async () => {
        const got = await ask({ title: discharge.name, fields: [{ name: 'modo', label: 'Quem atinge', value: 'todos', options: [['todos', 'Todos os inimigos'], ['um', 'Um inimigo, 10 a mais']] }] });
        if (!got) return null;
        const one = got.modo === 'um';
        const run = async (targets) => {
          await post({ actor, item: discharge, targets, text: `<p>O Relógio Mental se esvazia. Cada alvo sofre: @DMG[&step(${one ? '30,40,50' : '20,30,40'}) physical]</p>`, skill: true });
          await actor.updateProgress(CLOCK, -mind(actor));
        };
        return { offensive: true, run, target: one ? { rule: 'single', max: 1 } : { rule: 'none', max: 0 }, ...(one ? {} : { fixed: foesOf(actor) }) };
      },
    });
  }
  return out;
}

/** Usa um dom: conta com o relógio de agora, manda ao painel e só então avança o relógio. */
export async function useGift(actor, item, targets = []) {
  const rule = ruleOf(item);
  const good = rule.fits ? targets.filter((a) => rule.fits(a, actor)) : targets;
  if (targets.length && !good.length) {
    ui.notifications.warn(`${targets.map((a) => a.name).join(' e ')} ${rule.no}.`);
    return false;
  }
  if (have(actor, 'mp') < giftCost(actor)) {
    ui.notifications.warn(`${item.name}: faltam ${giftCost(actor) - have(actor, 'mp')} PM.`);
    return false;
  }
  const filled = mind(actor);
  const own = dropLines(raw(dataOf(item).description).replace(new RegExp(`&(?:cs|pg)\\(['"]${CLOCK}['"]\\)`, 'g'), filled), SPEND_LINE);
  const text = raise(own, growth(actor) + (good.length === 1 ? focusExtra(actor, good[0]) : 0), growth(actor));
  const calm = item.system?.fuid === 'reassuring-presence' && good.length === 1 && isFocus(actor, good[0]);
  const field = item.system?.fuid === 'psychic-shield' && has(actor, 'psychic-field', 'campo psíquico|psychic field');
  await post({
    actor, item, text, targets: good, trait: 'gift', tags: [`Relógio Mental ${filled}`], cost: { resource: 'mp', amount: Math.max(5, filled * 5) }, skill: true,
    data: field ? { self: [actor, ...alliesOf(actor)].map((a) => a.uuid) } : calm ? { cure: [{ statuses: ['dazed', 'enraged', 'shaken'], one: true }] } : {},
  });
  await advance(actor, item);
  return true;
}

async function advance(actor, item) {
  const clock = clockOf(actor, CLOCK);
  if (!clock) return ui.notifications.warn(`${actor.name} não tem o Relógio Mental na ficha.`);
  if (num(clock.current) >= num(clock.max)) return; // cheio, o dom continua valendo e o relógio não passa daí
  await actor.updateProgress(CLOCK, 1);
  const { ProgressDataModel } = await load('documents/items/common/progress-data-model');
  await ProgressDataModel.notifyUpdate(actor, clockOf(actor, CLOCK), 1, item);
}
