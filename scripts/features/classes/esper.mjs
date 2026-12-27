/**
 * Psiônico: cada dom responde a um acontecimento, custa 5 PM por seção cheia do Relógio Mental (mínimo 5) e avança o
 * relógio uma seção depois de resolvido. O valor é contado antes de o relógio andar.
 * Os dons que mudam o dano causado aparecem na janela de dano do próprio ProjectFU; os outros, aqui e em reactions.mjs.
 */
import { alliesOf, ask, clockOf, dataOf, dropLines, featuresOf, foesOf, has, have, load, plain, post, raw, SPEND_LINE } from './base.mjs';
import { num } from '../../util.mjs';
import { inCrisis } from '../../rules/table.mjs';

const CLOCK = 'brainwave-clock';
export const mind = (actor) => num(clockOf(actor, CLOCK)?.current);
export const giftCost = (actor) => Math.max(5, mind(actor) * 5);
export const giftNamed = (actor, fuid) => featuresOf(actor, 'psychicGift').find((i) => i.system?.fuid === fuid) ?? null;
/** Defesa e Defesa Mágica do Escudo Psíquico. */
export const shieldOf = (actor) => num(actor.system?.attributes?.wlp?.current) + mind(actor) * 2;

/** Um dom que muda o dano já é oferecido pelo sistema na hora de rolar. */
const inDamage = (item) => Array.from(item.effects ?? []).some((e) => Object.values(e.system?.rules?.elements ?? {}).some((r) => Object.values(r.actions ?? {}).some((a) => a.variant === 'psychicGift')));

const RULES = {
  'life-transference': { target: { rule: 'single', max: 1 }, says: (n) => `Você ou o aliado do seu foco, em Crise, recupera ${5 + n * 5} PV.`, fits: (a) => inCrisis(a), no: 'precisa estar em Crise' },
  'psychic-backlash': { target: { rule: 'single', max: 1 }, offensive: true, says: (n) => `O inimigo perde ${5 + n * 5} PM e fica Atordoado ou Abalado.` },
  'psychic-shield': { target: { rule: 'self', max: 0 }, says: (n, a) => `Defesa e Defesa Mágica valem ${shieldOf(a)} contra um teste.` },
  'reassuring-presence': { target: { rule: 'single', max: 1 }, says: (n) => `O aliado coberto recupera ${10 + n * 5} PM.` },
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
  const good = rule.fits ? targets.filter(rule.fits) : targets;
  if (targets.length && !good.length) {
    ui.notifications.warn(`${targets.map((a) => a.name).join(' e ')} ${rule.no}.`);
    return false;
  }
  if (have(actor, 'mp') < giftCost(actor)) {
    ui.notifications.warn(`${item.name}: faltam ${giftCost(actor) - have(actor, 'mp')} PM.`);
    return false;
  }
  const filled = mind(actor);
  const text = dropLines(raw(dataOf(item).description).replace(new RegExp(`&(?:cs|pg)\\(['"]${CLOCK}['"]\\)`, 'g'), filled), SPEND_LINE);
  const field = item.system?.fuid === 'psychic-shield' && has(actor, 'psychic-field', 'campo psíquico|psychic field');
  await post({
    actor, item, text, targets: good, trait: 'gift', tags: [`Relógio Mental ${filled}`], cost: { resource: 'mp', amount: Math.max(5, filled * 5) }, skill: true,
    data: field ? { self: [actor, ...alliesOf(actor)].map((a) => a.uuid) } : {},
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
