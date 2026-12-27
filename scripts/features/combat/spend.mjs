/**
 * Gastar recurso pelo painel de resultado. O custo que o ProjectFU já calculou é uma linha (fu.mjs, `spend`);
 * aqui fica o gasto avulso, para o golpe que o sistema não cobra sozinho, e o aviso de que o custo já foi pago.
 * Só gasta de quem fez a ação, e só para quem controla essa ficha.
 */
import { esc } from '../../util.mjs';
import { res } from '../../fu.mjs';

const KINDS = { mp: 'PM', ip: 'PI', hp: 'PV' };
const load = (path) => import(foundry.utils.getRoute(`systems/projectfu/module/${path}.mjs`));

/** Quem paga: o dono da ação, se este usuário controla a ficha dele. */
export function payerOf(msg, item) {
  const uuid = item?.actor?.uuid ?? msg.getFlag?.('projectfu', 'Check')?.actorUuid;
  const actor = uuid ? fromUuidSync(uuid) : null;
  return actor?.isOwner ? actor : null;
}

export function payHtml(actor, pay) {
  const have = res(actor);
  const chips = Object.entries(KINDS).filter(([k]) => have[k].max > 0)
    .map(([k, name]) => `<button type="button" class="osc-sb" data-res="pay-go" data-k="${k}">${name} ${have[k].value}/${have[k].max}</button>`);
  return `<div class="osc-ap-pick osc-pay"><p>Quanto ${esc(actor.name)} gasta, e de quê?</p><div><input type="number" min="1" max="999" step="1" value="${esc(pay.amount)}" data-pay="amount" aria-label="Quantidade">${chips.join('')}</div></div>`;
}

/** Gasta pela rotina do ProjectFU, que também põe no chat o aviso com o desfazer. Devolve o texto do gasto, ou nada. */
export async function pay(actor, kind, value, item) {
  const amount = Math.floor(Number(value));
  if (!KINDS[kind] || !(amount > 0)) return void ui.notifications.warn('Otherside: escreva quanto gastar.');
  if (!actor?.isOwner) return;
  if (res(actor)[kind].value < amount) return void ui.notifications.warn(`Otherside: ${actor.name} não tem ${amount} ${KINDS[kind]}.`);
  const [{ InlineSourceInfo }, { ResourcePipeline, ResourceRequest }] = await Promise.all([load('helpers/inline-helper'), load('pipelines/resource-pipeline')]);
  await ResourcePipeline.processLoss(new ResourceRequest(InlineSourceInfo.fromInstance(actor, item ?? null), [actor], kind, -amount));
  return `${amount} ${KINDS[kind]}`;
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
