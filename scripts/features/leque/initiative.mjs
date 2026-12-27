/** Leque · teste de Iniciativa: quem lidera, os apoios e o lado que começa, no centro da tela de todos. */
import { esc, num } from '../../util.mjs';
import { FRIENDLY, HOSTILE } from '../../state/combat.mjs';
import { helpFor, initOf, initiativeState, stepOf, supported, winnerOf } from '../combat/initiative.mjs';
import { mayRoll } from './check.mjs';
import { heroCard } from './hud.mjs';

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '');
const dieOf = (a, k) => `d${num(a.system?.attributes?.[k]?.current)}`;
const formula = (a) => [`${dieOf(a, 'dex')} + ${dieOf(a, 'ins')}`, signed(initOf(a))].filter(Boolean).join(' ');

function row(s, a, step, mine) {
  const r = s.rolls.find((x) => x.id === a.id);
  const lead = a.id === s.lead;
  let text;
  let good = false;
  if (r) {
    good = lead ? winnerOf(s) === FRIENDLY : supported(r);
    const how = r.crit ? 'CRÍTICO' : r.fumble ? 'FALHA CRÍTICA' : '';
    text = [r.total, how, lead ? 'LÍDER' : good ? `APOIO +1${r.bond ? ` · LAÇO ${r.bond}` : ''}` : 'NÃO APOIOU'].filter((x) => x !== '').join(' · ');
  } else if (step === 'lead') text = formula(a);
  else if (lead) text = step === 'final' ? 'LÍDER · ROLA AGORA' : 'LÍDER · ROLA POR ÚLTIMO';
  else text = step !== 'support' ? 'SEM APOIO' : mine ? 'SUA VEZ DE ROLAR' : 'AGUARDANDO';
  return `<div class="${good ? 'lq-ok' : mine ? 'lq-vc' : ''}"><b>${esc(a.name)}</b><u>${esc(text)}</u></div>`;
}

const titles = (s, step, leader) => {
  if (step === 'lead') return ['DES + AST', 'Quem lidera?'];
  if (step === 'support') return [`Apoio a ${leader.name}`, 'Rolem contra 10'];
  if (step === 'final') {
    const { count, bond } = helpFor(s);
    return [[count && `Apoios +${count}`, bond && `Laço +${bond}`].filter(Boolean).join(' · ') || 'Sem bônus de apoio', `${leader.name} rola`];
  }
  const { total } = s.rolls.find((r) => r.id === s.lead);
  return [`${leader.name} tirou ${total} contra ${s.difficulty}`, winnerOf(s) === FRIENDLY ? 'Os heróis começam' : 'Os inimigos começam'];
};

export function initiativeView(view, { gm, stream }) {
  const s = initiativeState();
  if (!s) return view;
  const actors = s.heroes.map((id) => game.actors.get(id)).filter(Boolean);
  const leader = game.actors.get(s.lead);
  if (!actors.length || (s.lead && !leader)) return view;
  const step = stepOf(s);
  const turn = (a) => !s.rolls.some((r) => r.id === a.id) && (step === 'support' ? a.id !== s.lead : step === 'final' && a.id === s.lead);
  const mine = stream ? [] : actors.filter((a) => mayRoll(a) && (step === 'lead' || turn(a)));
  const waiting = step === 'lead' ? [] : mine;
  const ini = (what, label, o = {}) => ({ act: 'ini', key: what, label, ...o });
  const items = waiting.map((a) => ini('roll', gm || waiting.length > 1 ? `ROLAR · ${a.name}` : 'ROLAR', { actor: a.id, small: formula(a) }));
  if (gm) {
    if (!s.rolls.length && actors.length > 1) items.push({ label: s.lead ? 'TROCAR LÍDER' : 'ESCOLHER LÍDER', subs: actors.map((a) => ini('lead', a.name, { actor: a.id, small: formula(a), button: 'LIDERA', on: a.id === s.lead })) });
    if (step === 'support') items.push(ini('skip', 'SEGUIR SEM QUEM FALTA'));
    if (step === 'done') items.push(ini('start', 'COMEÇAR'));
    items.push(ini('difficulty', 'DIFICULDADE', { small: String(s.difficulty) }));
    items.push({ label: 'DECIDIR SEM TESTE', subs: [
      ini(FRIENDLY, 'HERÓIS COMEÇAM', { text: 'O lado dos heróis abre todas as rodadas.', button: 'COMEÇAR' }),
      ini(HOSTILE, 'INIMIGOS COMEÇAM', { text: 'O lado dos inimigos abre todas as rodadas.', button: 'COMEÇAR' }),
    ] });
    items.push(ini('back', s.again ? 'CANCELAR TESTE' : 'VOLTAR AO PREPARO', { end: true }));
  } else if (step === 'lead') items.push(...mine.map((a) => ini('lead', mine.length > 1 ? `LIDERAR · ${a.name}` : 'EU LIDERO', { actor: a.id, small: formula(a) })));
  const [small, big] = titles(s, step, leader);
  const isMine = (a) => !gm && waiting.includes(a);
  return {
    ...view, scene: 'teste', say: null, ok: [], hits: [], list: [], rooms: '', more: false,
    top: ['INICIATIVA', `DIFICULDADE ${s.difficulty}`],
    center: `<h3>${esc(small)}</h3><h2>${esc(big)}</h2><div class="lq-tt lq-ini">${actors.map((a) => row(s, a, step, isMine(a))).join('')}</div>`,
    group: actors.map((a) => heroCard(a, { act: 'card', tag: a.id === s.lead ? 'LÍDER' : '', good: true })),
    fan: items.length ? { key: `iniciativa:${s.id}:${step}`, items, gm, hero: gm ? null : mine[0], small: 'Iniciativa de' } : null,
  };
}
