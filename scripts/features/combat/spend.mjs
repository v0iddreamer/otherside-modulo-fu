/**
 * Custo da ação no painel de resultado. O valor é o que o ProjectFU calculou para a habilidade ou o feitiço usado
 * (fu.mjs, `spend`). Só há escolha quando o texto da regra deixa quem usa decidir quanto gastar.
 * O Apostar decide o gasto antes da rolagem (gamble.mjs) e chega aqui já com o valor certo.
 */
import { esc, num } from '../../util.mjs';
import { WEAPON_TYPES, res, skillNamed, weaponTargets } from '../../fu.mjs';

const KINDS = { mp: 'PM', ip: 'PI', hp: 'PV', fp: 'PF' };
const have = (actor, kind) => (kind === 'fp' ? num(res(actor).fp) : res(actor)[kind].value);
const load = (path) => import(foundry.utils.getRoute(`systems/projectfu/module/${path}.mjs`));

/** Gasto variável, pelo código do sistema: de quanto em quanto, até onde (nl = nível da habilidade) e o que cada parte compra. */
const VARIABLE = {
  'stolen-time': { step: 5, max: (nl) => nl * 5, each: 'uma opção a cada 5 PM' },
  'quick-assessment': { step: 5, max: (nl) => nl * 5, each: 'uma opção a cada 5 PM' },
  persuasive: { step: 20, max: (nl) => nl * 20, each: 'uma seção do relógio a cada 20 PM' },
  'made-with-love': { step: 10, max: (nl) => nl * 10, each: 'um aliado a mais a cada 10 PM' },
  'linked-invocation': { step: 10, max: (nl) => nl * 10, each: 'uma criatura a mais a cada 10 PM' },
  'magic-cards': { step: 5, min: 10, max: (nl) => 10 + nl * 5, each: 'uma carta a cada 5 PM' },
  'ephemeral-tranquility': { step: 10, max: () => 20, each: 'um inimigo a cada 10 PM' },
  bimagus: { step: 5, min: 20, max: () => 50, each: 'os dois feitiços somam até 20 PM a mais que o gasto' },
};

/** Custo que o sistema não pôs na mensagem. */
const BLANK = { key: 'cost', n: 0, action: 'applyResourceLoss', name: 'Custo', label: '', tip: '', spend: true, resource: 'mp' };

/** Quem paga: o dono da ação, se este usuário controla a ficha dele. */
export function payerOf(msg, item) {
  const uuid = item?.actor?.uuid ?? msg.getFlag?.('projectfu', 'Check')?.actorUuid;
  const actor = uuid ? fromUuidSync(uuid) : null;
  return actor?.isOwner ? actor : null;
}

/** Os valores possíveis de um gasto variável. `base` é o que o sistema cobrou por uma parte: maior, se algo dobrou o custo. */
export function options(rule, nl, base = 0) {
  const times = base > rule.step && base % rule.step === 0 ? base / rule.step : 1;
  const out = [];
  for (let n = rule.min ?? rule.step; n <= rule.max(Math.max(1, nl)); n += rule.step) out.push(n * times);
  return out;
}

/**
 * As linhas de custo com escolha: gasto variável, o alvo a mais da Barragem e da Chuva de Lâminas, ou os PV do Vismago
 * sem PM para o feitiço. As outras ficam como estão. `aimed` é o número de alvos da mensagem.
 */
export function costRows(rows, payer, item, aimed = 0) {
  if (!payer || !item) return rows;
  if (WEAPON_TYPES.includes(item.type)) {
    const { free, by, cost } = weaponTargets(item);
    if (!by || aimed <= free) return rows;
    return [...rows, { ...BLANK, payer: payer.uuid, name: by.name, choices: [cost], note: 'Um alvo a mais neste ataque.' }];
  }
  const rule = VARIABLE[item.system?.fuid];
  const cost = rows.find((r) => r.spend && r.payer === payer.uuid);
  if (rule) {
    const choices = options(rule, num(item.system.level?.value), cost?.amount);
    const row = { ...BLANK, payer: payer.uuid, ...cost, choices, note: `Quanto gastar? É ${rule.each}.` };
    // o "Perder 5 PM" do texto é este mesmo custo
    return [...rows.filter((r) => r !== cost && !(r.link && r.kind === 'loss' && r.resource === row.resource)), row];
  }
  if (cost?.resource === 'mp' && item.type === 'spell' && res(payer).mp.value < cost.amount && skillNamed(payer, 'vismagus', /^vismag(us|o)$/i)) {
    return rows.map((r) => (r === cost ? { ...r, resource: 'hp', choices: [cost.amount + 10], note: 'Vismago: sem PM para o feitiço, o custo sai dos PV.' } : r));
  }
  return rows;
}

/** Custos que quem usou escolheu somar antes de mirar (um aliado a mais, trocar um sabor). */
export const extraCosts = (list, payer) => (payer ? (list ?? []).map((c, i) => ({ ...BLANK, key: `cost:${i}`, payer: payer.uuid, name: c.name, resource: c.resource ?? 'mp', choices: [c.amount], note: c.note ?? c.name })) : []);

/** Um valor só: o mesmo botão dos custos do sistema, na própria linha. */
export function payHtml(row, i) {
  const [n] = row.choices;
  return `<button type="button" class="osc-sb is-main" data-res="pay" data-i="${i}" data-n="${n}" title="${esc(row.note)}">Gastar ${n} ${KINDS[row.resource]}</button>`;
}

export function choiceHtml(row, i) {
  const actor = fromUuidSync(row.payer);
  const own = have(actor, row.resource);
  const chips = row.choices.map((n) => `<button type="button" class="osc-sb" data-res="pay" data-i="${i}" data-n="${n}"${n > own ? ' disabled title="Não tem o bastante"' : ''}>${n} ${KINDS[row.resource]}</button>`);
  return `<div class="osc-ap-pick"><p>${row.note}</p><div>${chips.join('')}</div></div>`;
}

/** Gasta pela rotina do ProjectFU, que também põe no chat o aviso com o desfazer. Devolve se gastou. */
export async function pay(row, amount, item) {
  const actor = fromUuidSync(row.payer);
  if (!row.choices?.includes(amount) || !actor?.isOwner) return false;
  if (have(actor, row.resource) < amount) {
    ui.notifications.warn(`Otherside: ${actor.name} não tem ${amount} ${KINDS[row.resource]}.`);
    return false;
  }
  const [{ InlineSourceInfo }, { ResourcePipeline, ResourceRequest }] = await Promise.all([load('helpers/inline-helper'), load('pipelines/resource-pipeline')]);
  await ResourcePipeline.processLoss(new ResourceRequest(InlineSourceInfo.fromInstance(actor, item ?? null), [actor], row.resource, -amount));
  return true;
}

/** O custo pago pelo chat ou em outro computador some daqui também: ninguém paga duas vezes. Devolve se mudou algo. */
export function settleCost(rows, note) {
  const dom = document.createElement('template');
  dom.innerHTML = String(note?.content ?? '');
  const d = dom.content.querySelector('a[data-action="revertResourceLoss"]')?.dataset;
  const row = d && rows.find((r) => r.spend && !r.done && r.payer === d.uuid && r.resource === d.resource);
  if (row) row.done = true;
  return !!row;
}
