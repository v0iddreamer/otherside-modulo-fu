/** Leque · teste pedido a todos: aparece por cima de qualquer modo, com um cartão no centro e ROLAR no leque. */
import { esc } from '../../util.mjs';
import { GroupCheck } from '../../group-check.mjs';
import { heroCard } from './hud.mjs';

const ATTR = { dex: 'DES', ins: 'AST', mig: 'VIG', wlp: 'VON' };

/** Quem este computador pode rolar: o dono; o mestre rola por quem não tem jogador na mesa. */
export function mayRoll(actor) {
  if (!game.user.isGM) return actor.isOwner;
  return !game.users.some((u) => u.active && !u.isGM && actor.testUserPermission?.(u, 'OWNER'));
}

export function checkView(view, { gm, stream }) {
  const s = GroupCheck.state;
  if (!s) return view;
  const actors = s.actors.map((id) => game.actors.get(id)).filter(Boolean);
  const what = `${ATTR[s.primary] ?? s.primary} + ${ATTR[s.secondary] ?? s.secondary}`;
  const waiting = stream ? [] : actors.filter((a) => !s.done.includes(a.id) && mayRoll(a));
  const mine = waiting[0];
  const rows = actors.map((a) => {
    const done = s.done.includes(a.id);
    const me = !done && a === mine && !gm;
    return `<div class="${done ? 'lq-ok' : me ? 'lq-vc' : ''}"><b>${esc(a.name)}</b><u>${done ? '✓ ROLOU' : me ? 'SUA VEZ DE ROLAR' : 'AGUARDANDO'}</u></div>`;
  }).join('');
  const items = [
    ...waiting.map((a) => ({ act: 'gcroll', actor: a.id, label: waiting.length > 1 || gm ? `ROLAR · ${a.name}` : 'ROLAR', small: what })),
    ...(gm ? [{ act: 'gccancel', label: 'ENCERRAR PEDIDO', end: true }] : []),
  ];
  return {
    ...view, scene: 'teste', say: null, ok: [], hits: [], rooms: '', more: false,
    top: ['TESTE PARA TODOS', s.difficulty ? `DIF ${s.difficulty}` : ''],
    center: `<h3>${esc(what)}</h3><h2>${esc(s.label || 'Todos rolam')}</h2><div class="lq-tt">${rows}</div>`,
    group: view?.group?.length ? view.group : actors.map((a) => heroCard(a, { act: 'card', tag: s.done.includes(a.id) ? 'ROLOU' : '', good: true })),
    fan: items.length ? { key: `teste:${s.id}`, items, gm, hero: gm ? null : mine ?? null, small: 'Teste de' } : null,
  };
}
