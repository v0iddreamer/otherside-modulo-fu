/**
 * Leque · descanso. Atividade, Laço, Repertório e Benefícios são comandos do leque; o aliado é escolhido nos
 * cartões do grupo e a escolha em andamento mora aqui (não na página), para que a atualização de outro
 * jogador não a apague. Quem grava continua sendo interlude.mjs.
 */
import { esc, streamOn } from '../../util.mjs';
import { bondsOf, BOND_PAIRS, BOND_MAX, emotionPt } from '../../fu.mjs';
import { heroCard } from './hud.mjs';
import { catalog, choices, eligible, known } from '../interlude/camp.mjs';

const FOR = { self: 'você', ally: 'um aliado', any: 'qualquer um', chef: 'gourmet' };
const SAY_MS = 12000;

/** Escolha em andamento neste computador. */
export const draft = { hero: null, act: null, target: null, option: null, train: new Set(), bond: null };

export function resetDraft(hero = null) {
  Object.assign(draft, { hero, act: null, target: null, option: null, train: new Set(), bond: null });
}

/* ------------------------------------------------------------------ anúncio das escolhas concluídas */
let last = null;
let said = null;

/** Compara as escolhas gravadas com as da última vez: quem escolheu agora entra em destaque na lista. */
export function watchPicks(picks, session, again) {
  const now = JSON.parse(JSON.stringify(picks));
  const before = last && last.session === session ? last.picks : null;
  last = { session, picks: now };
  if (!before) return;
  for (const [id, pick] of Object.entries(now)) {
    const act = pick.act && pick.act !== before[id]?.act;
    const bond = pick.bond && pick.bond !== before[id]?.bond;
    if (!act && !bond) continue;
    said = { id, until: Date.now() + SAY_MS };
    setTimeout(again, SAY_MS + 50);
  }
}

/** Uma linha por herói que já fez algo: nome, atividade e Laço. O mestre vê também quem falta, no fim. */
function feed(S) {
  const now = said && said.until > Date.now() ? said.id : null;
  const rows = S.heroes.map((h) => {
    const p = S.state.picks[h.id] ?? {};
    const act = p.act?.split(' · ')[0].replace(' → ', ' para ') ?? '';
    const bond = !p.bond ? '' : p.bond === 'pulou' ? 'Laços como estão' : `Laço com ${p.bond}`;
    if (act || bond) return { parts: [h.name, act, bond], fresh: h.id === now };
    return S.gm ? { parts: [h.name, '', 'Falta escolher'], wait: true } : null;
  }).filter(Boolean);
  return rows.some((r) => !r.wait) || S.gm ? rows.sort((a, b) => !!a.wait - !!b.wait) : null;
}

/* ------------------------------------------------------------------ mestre */
function masterView(S, view) {
  const { state: s } = S;
  const close = { il: 'close', label: 'ENCERRAR', end: true };
  const exp = { il: 'choose', actor: 'exp', label: 'EXPERIÊNCIA' };
  if (s.rested) {
    view.fan = { key: 'descanso:mestre:feito', gm: true, items: [exp, close] };
    return;
  }
  view.fan = {
    key: 'descanso:mestre', gm: true, startOpen: true, items: [
      { label: 'DESCANSAR', subs: S.rests.map((r) => ({ il: r.il, v: r.v, label: r.name, small: r.cost, text: r.text, button: 'DESCANSAR' })) },
      { label: 'LOCAL', small: s.place === 'assentamento' ? 'cidade' : 'ermos', subs: [['ermos', 'ERMOS', 'Barraca mágica ou local seguro.'], ['assentamento', 'ASSENTAMENTO', 'Estalagem ou hospitalidade.']].map(([v, label, text]) => ({ il: 'place', v, label, on: s.place === v, text, button: 'USAR' })) },
      { il: 'choose', actor: 'members', label: 'GRUPO', small: `${S.heroes.length}` }, exp, close],
  };
}

/* ------------------------------------------------------------------ a tela de um herói */
/** Atividade já escolhida: falta a opção dela, o aliado, ou só confirmar. */
function activity(S, h, act, view) {
  const targets = eligible(act, h, S.heroes);
  const options = choices(act, h);
  const back = { il: 'lq-act', v: act.id };
  view.say = [h.name, act.name];
  if (options && !options.some((o) => o.id === draft.option)) {
    view.fan = { ...view.fan, key: `opcao:${act.id}`, sel: 0, open: true, back, items: [{ label: act.name, subs: options.length ? options.map((o) => ({ il: 'lq-option', v: o.id, label: o.name, text: act.desc, button: 'ESCOLHER' })) : [{ label: 'NADA NA FICHA', off: true, no: true, text: 'Esta atividade pede algo que a ficha ainda não tem.' }] }] };
    return;
  }
  const goal = targets.length === 1 ? targets[0] : targets.find((t) => t.id === draft.target);
  view.aim = { ids: new Set(targets.map((t) => t.id)), on: goal?.id };
  const wait = !S.state.rested ? 'AGUARDE O DESCANSO' : !targets.length ? 'SEM ALVO VÁLIDO' : !goal ? 'ESCOLHA O ALIADO' : '';
  view.say.push(goal && goal !== h ? goal.name : wait);
  view.fan = { ...view.fan, so: true, sel: 0, items: [{ label: act.name, off: true }] };
  view.ok = [{ il: 'lq-do', actor: h.id, v: goal?.id, label: wait || 'REALIZAR', go: true, off: !!wait }, { ...back, label: 'VOLTAR' }];
}

function heroView(S, h, view) {
  const pick = S.state.picks[h.id] ?? {};
  const have = known(h);
  const bonds = bondsOf(h);
  view.fan = { key: `descanso:${h.id}`, hero: h, small: 'Descanso de', order: S.heroes.indexOf(h) };
  const act = pick.act ? null : have.find((a) => a.id === draft.act);
  if (act) return activity(S, h, act, view);
  const doing = (label, done, subs, small = '') => (done ? { label, small: '✓', off: true, title: done } : { label, small, subs });
  const room = Math.max(0, 2 - have.length);
  const nothing = (text) => [{ label: 'NADA AQUI', off: true, no: true, text }];
  const bond = (key, label, text, off) => ({ il: 'lq-bond', v: key, label, text, no: off, off, button: 'ABRIR' });
  const full = bonds.length >= BOND_MAX;
  const items = [
    doing('ATIVIDADE', pick.act, have.length ? have.map((a) => ({ il: 'lq-act', v: a.id, label: a.name, small: FOR[a.target], text: a.desc, button: 'ESCOLHER' })) : nothing('Escolha duas atividades no Repertório.')),
    doing('LAÇO', pick.bond, [
      bond('new', 'CRIAR', full ? `O máximo é ${BOND_MAX} Laços. Apague um na ficha para criar outro.` : 'Um novo Laço, com uma emoção.', full),
      bond('add', 'SOMAR EMOÇÃO', bonds.length ? 'Mais uma emoção em um Laço que já existe.' : 'Ainda não há Laços.', !bonds.length),
      bond('swap', 'TROCAR EMOÇÃO', bonds.length ? 'Troca uma emoção por outra.' : 'Ainda não há Laços.', !bonds.length),
      { il: 'bondskip', actor: h.id, label: 'PULAR', text: 'Fica sem ajustar Laço nesta cena.', button: 'PULAR' }], `${bonds.length} de ${BOND_MAX}`),
  ];
  if (room && !pick.act) {
    items.push({ label: 'REPERTÓRIO', small: `${draft.train.size}/${room}`, subs: catalog.filter((a) => !have.includes(a)).map((a) => ({ il: 'lq-train', v: a.id, label: a.name, small: draft.train.has(a.id) ? '✓' : FOR[a.target], on: draft.train.has(a.id), text: a.desc, button: draft.train.has(a.id) ? 'TIRAR' : 'MARCAR' })) });
    if (draft.train.size === room) items.push({ il: 'lq-learn', actor: h.id, label: 'APRENDER', small: `${room}` });
  }
  const buffs = S.buffs(h);
  if (buffs.length) items.push({ label: 'BENEFÍCIOS', small: `${buffs.length}`, subs: buffs.map((b) => ({ ...(b.key === 'map' ? { off: true } : { il: 'used', actor: h.id, v: b.id }), label: b.name, small: `de ${b.from}`, text: b.desc, button: 'JÁ USEI' })) });
  if (S.gm) items.push({ il: 'choose', actor: h.id, label: 'VOLTAR', end: true });
  view.fan.items = items;
  // com a folha do Laço aberta, o leque só lembra o que está sendo feito
  if (draft.bond) Object.assign(view.fan, { key: `laco:${h.id}`, so: true, sel: 0, items: [{ label: 'LAÇO', off: true }] });
}

export function restView(S) {
  const { state: s, heroes, gm } = S;
  const live = streamOn();
  const hero = live ? null : S.mine.find((h) => h.id === S.selection);
  const view = {
    scene: 'descanso', tools: true,
    top: [s.rested ? 'GRUPO DESCANSADO' : s.place === 'assentamento' ? 'NA ESTALAGEM' : 'À LUZ DA FOGUEIRA', 'NOITE'],
  };
  if (hero) heroView(S, hero, view);
  else if (gm) masterView(S, view);
  if (!hero && s.rested && !(gm && S.selection)) view.feed = feed(S);
  if (!hero && !gm && !view.feed) view.say = s.rested ? ['O GRUPO', 'DESCANSA'] : ['O GRUPO', 'MONTA ACAMPAMENTO'];
  else if (hero && !s.rested && !view.say) view.say = ['O MESTRE', 'ESCOLHE O DESCANSO'];
  view.group = heroes.map((h) => {
    const p = s.picks[h.id] ?? {};
    const mine = S.mine.includes(h) && !live;
    const buffs = S.buffs(h);
    const aim = view.aim?.ids.has(h.id) && view.aim.ids.size > 1;
    const done = p.act && p.bond;
    const tag = aim ? (view.aim.on === h.id ? 'ESCOLHIDO' : 'ESCOLHER') : done ? 'PRONTO' : p.act ? 'ATIVIDADE ✓' : p.bond ? 'LAÇO ✓' : s.rested ? 'ESCOLHENDO' : '';
    return heroCard(h, {
      ...(aim ? { il: 'lq-target' } : mine ? { il: 'choose' } : {}), identity: true, on: h === hero, aim: aim && view.aim.on === h.id, pick: aim, tag, good: !!(p.act || p.bond),
      hint: buffs.length ? `Benefícios: ${buffs.map((b) => b.name).join(', ')}` : mine ? 'clique para abrir as escolhas' : '',
    });
  });
  return view;
}

/* ------------------------------------------------------------------ carta central do Laço */
const chip = (field, v, label, on) => `<button type="button" class="lq-chip${on ? ' on' : ''}" data-il="lq-chip" data-key="${field}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;

/** Formulário do Laço: os campos têm os mesmos nomes que interlude.mjs lê ao confirmar. */
export function bondSheet(h) {
  const b = draft.bond;
  if (!b) return '';
  const bonds = bondsOf(h);
  const emotions = Object.entries(BOND_PAIRS).flatMap(([pair, list]) => list.map(([k, label]) => ({ pair, k, label })));
  const chosen = bonds[Number(b.which)];
  // só entram emoções que a regra aceita: um lado de cada par
  const open = emotions.filter((e) => b.mode === 'new' || (b.which !== '' && chosen && (b.mode === 'add' ? !chosen[e.pair] : (!chosen[e.pair] || e.pair === b.remove) && chosen[e.pair] !== e.k)));
  const who = b.mode === 'new'
    ? `<label>Com quem<input name="name" data-draft="name" maxlength="60" placeholder="Pessoa, lugar ou ideia" value="${esc(b.name)}"></label>`
    : b.mode === 'add'
      ? `<p>Qual Laço?</p><div class="lq-chips">${bonds.map((x, i) => chip('which', i, x.name, String(i) === b.which)).join('')}</div>`
      : `<p>O que muda?</p><div class="lq-chips">${bonds.flatMap((x, i) => Object.keys(BOND_PAIRS).filter((p) => x[p]).map((p) => chip('swap', `${i}|${p}`, `${x.name} · ${emotionPt(x[p])}`, `${i}|${p}` === `${b.which}|${b.remove}`))).join('')}</div>`;
  const ready = b.emo && (b.mode === 'new' ? b.name.trim() : b.which !== '');
  const fields = Object.entries({ mode: b.mode, which: b.which, remove: b.remove, emo: b.emo }).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('');
  return `<section class="osc-z4 lq-folha" data-box="${esc(h.id)}">${fields}
    <span class="lq-custo">Laço de ${esc(h.name)}</span><h2>${{ new: 'Criar Laço', add: 'Somar emoção', swap: 'Trocar emoção' }[b.mode]}</h2>${who}
    ${open.length ? `<p>Emoção</p><div class="lq-chips">${open.map((e) => chip('emo', e.k, e.label, b.emo === e.k)).join('')}</div>` : ''}
    <small>Uma escolha por cena de descanso (Livro Básico, p. 91).</small>
    <footer><button type="button" class="go" data-il="bond" data-actor="${esc(h.id)}"${ready ? '' : ' disabled'}>Confirmar Laço</button><button type="button" data-il="lq-bond">Voltar</button></footer></section>`;
}

export const newBond = (mode) => ({ mode, name: '', which: '', remove: '', emo: '' });

export function setChip(field, v) {
  const b = draft.bond;
  if (!b) return;
  if (field === 'swap') [b.which, b.remove] = v.split('|');
  else b[field] = v;
  if (field !== 'emo') b.emo = '';
}
