/**
 * Layout Leque: uma tela só, com as mesmas peças em todos os modos.
 *
 *   lista      alto, à esquerda: criaturas, trecho da viagem, relógios ou notas do mestre
 *   faixa      alto, no centro: rodada e lado, ou dia e lugar
 *   frase      embaixo da faixa: quem, faz o quê, em quem
 *   grupo      embaixo, à esquerda: um cartão por herói, com o olhar dele
 *   leque      à direita: retrato de quem decide, os comandos à esquerda dele e as opções ao lado
 *   resumo     entre a lista e o grupo: o que saiu no chat nas últimas rodadas
 *   ficha      acima do leque: o que faz a opção em foco ou a escolhida
 *   centro     evento, sala ou teste em andamento
 *   atingidos  no lugar do leque, quando uma criatura acerta heróis
 *   mestre     aba amarela que troca o leque pelas ferramentas da mesa
 *
 * Aqui só se desenha. Cada modo descreve a própria tela em Shell.register(id, { leque }), com os mesmos
 * data-act, data-x e data-il de sempre: regras, permissões e sockets continuam onde estavam.
 * O visual é da mesa: mestre, jogadores e transmissão veem o mesmo.
 */
import { pset } from '../../personal.mjs';
import { MODULE_ID, esc, setting, clamp, num, streamOn } from '../../util.mjs';
import { Bus } from '../../core/bus.mjs';
import { res, inCrisis, statusIcons, artOf } from '../../fu.mjs';
import { fitAll, frameAttr, FLAG_FRAME_LEQUE } from '../../art-fit.mjs';
import { colorOf } from '../../hero-color.mjs';
import { STYLES, THEMED, layoutOf, letters, element, glyph, spritesFor, emblem } from './styles.mjs';
import { currentStyle, statusRing, readable, outlineFor, inkOn } from './layout.mjs';
import { eyes, eyesOf, fitEyes } from './eyes.mjs';
import { outline } from './contorno.mjs';
import { Mover } from './mover.mjs';

/** Medidas do desenho: o palco tem 1920 de largura e escala por igual. */
const DESIGN_W = 1920;
const DESIGN_MIN_H = 1000;
const MIN_W = 1800;
const PARTS = ['cri', 'fx', 'ac', 'feitos', 'sl', 'ctr', 'zn', 'gr', 'df', 'ok', 'aba', 'gav', 'info', 're'];
const DATA = ['act', 'x', 'il', 'v', 'id', 'cat', 'key', 'actor', 'te', 'd', 'lq'];
const MAX_ITEMS = 7;
const MIN_NAME = 25;
const MAX_RIBS = 6;
/** Sem o olhar ajustado, a arte larga pode passar das laterais do quadro: encolher deixaria o rosto pequeno. */
const PORTRAIT_FIT = { fill: 0.98, maxW: 1.6 };
/** Largura livre para os cartões do grupo antes de encostar no leque. */
const GROUP_W = 960;
/** Botões da opção em foco: largura comum e altura contada da última opção. */
const DESC_W = 440;
const DESC_H = 140;
/** Painel do editor do mapa (.osc-z2), borda que passa da janela do meio e o menor tamanho dela. */
const EDITOR_W = 562;
const CTR_EDGE = 40;
const CTR_MIN = 0.68;
/** Ficha da opção: menor e maior altura que ela pode ocupar acima do leque. */
const INFO_MIN = 190;
const INFO_MAX = 430;
/** Resumo das rodadas: lado, largura, maior altura, menor altura aberto, altura fechado e folga até os cartões, onde as condições passam da borda. */
const RECAP = { x: 44, w: 540, max: 330, min: 170, tab: 76, gap: 34 };

export const lequeOn = () => setting('enabled') !== false;

const attrs = (o) => DATA.filter((k) => o?.[k] !== undefined && o[k] !== null).map((k) => ` data-${k}="${esc(o[k])}"`).join('');
const press = (o) => `${attrs(o)} role="button" tabindex="0"`;
const cls = (...list) => list.filter(Boolean).join(' ');
/** O Pixel escreve em caixa normal: na letra dele, maiúsculas seguidas viram um bloco. Siglas e o que já veio em caixa normal ficam. */
const ACRONYM = /^(PV|PM|PI|PF|PU|DES|AST|VIG|VON|EXP|NV|HEX|DEF|FU|OBS|[IVX]+|[A-Z]?\d.*)$/;
const calm = (s) => {
  if (/\p{Ll}/u.test(s)) return s;
  const text = s.split(/(\s+)/).map((w) => (ACRONYM.test(w) ? w : w.toLocaleLowerCase('pt-BR'))).join('');
  return text.replace(/^[^\p{L}\p{N}]*\p{L}/u, (c) => c.toLocaleUpperCase('pt-BR'));
};
const isPixel = () => currentStyle().style === 'pixel';
const natural = (s) => (isPixel() ? calm(String(s ?? '')) : String(s ?? ''));
/** Nome de gente e de lugar, que o painel do golpe manda em maiúsculas. */
const SMALL = /^(de|da|do|das|dos|e|com|a|o|em)$/;
const named = (s) => calm(s).replace(/\p{L}+/gu, (w, at) => (at && !SMALL.test(w) ? w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1) : w));
const upper = (s) => (isPixel() ? calm(String(s ?? '')) : String(s ?? '').toLocaleUpperCase('pt-BR'));
/** A Identidade da ficha, a frase que define o personagem; sem ela, Tema e Origem. */
export function identityOf(actor) {
  const r = actor.system?.resources ?? {};
  const own = String(r.identity?.name ?? '').trim();
  return own || [r.theme?.name, r.origin?.name].map((x) => String(x ?? '').trim()).filter(Boolean).join(' · ');
}
/** Cor do herói, já legível, ou nada se a mesa desligou as cores. */
export const toneOf = (actor) => {
  const hex = actor && setting('heroColors') !== false && colorOf(actor);
  return hex ? readable(hex, 'p') : null;
};
export const percent = (r) => (r.max > 0 ? clamp((r.value / r.max) * 100, 0, 100) : 0);

/** Barra de vida, mana ou experiência. O desenho muda com o estilo; os blocos só aparecem no Pixel. */
export function bar(pct, kind = '', blocks = 10) {
  const full = Math.ceil((pct / 100) * blocks);
  const p = pct.toFixed(1);
  return `<span class="${cls('lq-bx', kind, !pct && 'lq-zero')}" style="--lq-w:${p}%;--lq-v:${p}%"><i></i><span>${Array.from({ length: blocks }, (_, i) => `<s${i < full ? ' class="lq-ch"' : ''}></s>`).join('')}</span></span>`;
}

/** Linha da lista da esquerda. rank: a categoria da criatura, para cada uma ter a sua barra. */
export function line(o) {
  const c = cls('lq-ln', o.big && 'lq-tc', o.on && 'lq-al', o.ko && 'lq-ko', o.veil && 'lq-veu', o.pick && 'lq-pick', o.act && 'lq-clica', o.rank && `lq-rk-${o.rank}`);
  return `<div class="${c}"${o.unit ? ` data-unit="${esc(o.unit)}"` : ''}${o.act || o.x || o.il ? press(o) : ''}${o.title ? ` title="${esc(o.title)}"` : ''}>
    <b class="lq-nome">${esc(upper(o.name))}</b>${o.mark ? `<q>${esc(o.mark)}</q>` : o.note ? `<small>${esc(natural(o.note))}</small>` : ''}${o.html ?? ''}</div>`;
}

/** Marcadores de um relógio. */
export const clock = (filled, size) => `<div class="lq-pp">${Array.from({ length: size }, (_, i) => `<i${i < filled ? ' class="lq-ch"' : ''}></i>`).join('')}</div>`;

/** Paleta de pintor, no botão que abre a Aparência do jogador. */
const PALETTE = 'M12 2C6 2 1 6.500 1 12s5 10 11 10c2 0 2.500-1.500 2-3-.6-1.800.6-3 2.500-3H19c2.500 0 4-1.700 4-4 0-5.500-5-10-11-10zM6 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z';
/** PI e PF: pontos que se contam e gastam um a um, por isso símbolo e número no lugar da barra. */
const POINTS = {
  pi: 'M8 1h8v3h-1v5l6 10a3 3 0 0 1-3 4H6a3 3 0 0 1-3-4L9 9V4H8zM10 13l-3 5h10l-3-5z',
  pf: 'M12 1l3.200 7.200 7.800.8-5.800 5.300 1.600 7.700-6.800-3.900L5.200 22l1.600-7.700L1 9l7.800-.8z',
};
const point = (kind, value) => `<svg class="lq-${kind}" viewBox="0 0 24 24" fill-rule="evenodd" aria-hidden="true"><path d="${POINTS[kind]}"/></svg><span>${kind.toUpperCase()}</span><u>${value}</u>`;
export const points = (ip, fp) => `<div class="lq-ro lq-x">${ip === null ? '' : point('pi', ip)}${point('pf', fp)}</div>`;

/** Condições de um herói: até `named` com o nome por extenso; mais que isso, só os ícones, para caberem todas. */
const GOOD = /^(guard|cover|osc-vantagem|flying|aura|barrier|regen|reflect|focus|haste|swiftness)$|-up$/;
export const conditions = (list, named = 1, ring = statusRing()) => list.map(({ id, label, img }) => {
  const short = label.slice(0, 3);
  const long = list.length <= named;
  return `<span class="${cls('lq-cn', `lq-an-${ring.fx}`, !long && img && 'lq-so')}" style="--lq-an:${GOOD.test(id) ? ring.good : ring.bad}" title="${esc(label)}">${img ? `<img src="${esc(img)}" alt="${long ? '' : esc(short)}">` : long ? '' : `<b>${esc(short)}</b>`}${long ? esc(natural(label)) : ''}</span>`;
}).join('');

/** Cartão de um herói do grupo. */
export function heroCard(actor, o = {}) {
  const r = res(actor);
  const ko = r.hp.max > 0 && r.hp.value <= 0;
  const crisis = !ko && inCrisis(actor);
  const conds = statusIcons(actor).filter((x) => x.id !== 'crisis' && x.id !== 'ko' && !(x.id === 'guard' && o.tag === 'GUARDA'));
  const tag = ko ? 'CAÍDO' : o.tag || (crisis ? 'CRISE' : '');
  const alarm = tag === 'CRISE' || ko;
  const row = (label, kind, v) => `<div class="lq-ro ${kind}"><span>${label}</span>${bar(percent(v), cls(kind, kind === 'lq-v' && crisis && 'lq-cr'))}<u>${v.value}<s>/${v.max}</s></u></div>`;
  const identity = o.identity ? identityOf(actor) : '';
  const tone = toneOf(actor);
  const title = [actor.name, identity, `PF ${r.fp}`, r.ip.max ? `PI ${r.ip.value}/${r.ip.max}` : '', conds.map((x) => x.label).join(', '), o.hint].filter(Boolean).join(' · ');
  const body = o.xp
    ? `<div class="lq-ro lq-v"><span>EXP</span>${bar(percent({ value: o.xp.value, max: o.xp.max }), 'lq-xp')}<u>${o.xp.value}<s>/${o.xp.max}</s></u></div><p>Nível ${o.xp.level}</p>`
    : `${row('PV', 'lq-v', r.hp)}${row('PM', 'lq-m', r.mp)}${points(r.ip.max ? r.ip.value : null, r.fp)}${conds.length ? `<strong class="lq-conds">${conditions(conds)}</strong>` : ''}`;
  return `<div class="${cls('lq-cd', o.on && 'lq-on', o.aim && 'lq-mira', (o.off || ko) && 'lq-off', crisis && 'lq-cz', ko && 'lq-ko', o.pick && 'lq-pick', identity && 'lq-ci')}"${tone ? ` style="--lq-p:${tone};--lq-borda:${outlineFor(tone)}"` : ''}${attrs(o)} data-id="${esc(o.id ?? actor.id)}" data-actor="${esc(actor.id)}" role="button" tabindex="0" title="${esc(title)}">
    <div class="lq-ey">${eyes(actor, o.art)}</div><b class="lq-nome">${esc(actor.name)}</b>${identity ? `<small class="lq-idt">${esc(identity)}</small>` : ''}${tag ? `<em class="${cls(alarm ? 'lq-cr' : o.good && 'lq-ok', tag.length > 9 && 'lq-longa')}"${o.tagAct ? attrs(o.tagAct) : ''}>${esc(natural(tag))}</em>` : ''}${body}</div>`;
}

/** Faixa grande do herói atingido por uma criatura. */
export function hitBand(actor, { id, art, result = '', big = false, crit = false }) {
  return `<div class="${cls('lq-dq', !big && 'lq-es', crit && 'lq-crit')}" data-cid="${esc(id)}"><div class="lq-ey">${eyes(actor, art)}</div><b>${esc(actor.name)}</b><u>${esc(natural(result))}</u></div>`;
}

/** Lista do Pixel, em pontos da grade: um ponto vale 3 px no quadro de 1920. */
const LIST = { dot: 3, row: 16, head: 20, gap: 4, pad: 8, foot: 31, w: 150, max: 236, right: 134, rightGm: 9, bottom: 8, bottomSo: 36, away: 12 };

/** Mais de sete comandos não cabem no leque: os que sobram viram opções de "MAIS". */
function fold(items) {
  if (items.length <= MAX_ITEMS) return items;
  const end = items.filter((x) => x.end);
  const rest = items.filter((x) => !x.end);
  let room = MAX_ITEMS - 1 - end.length;
  // quem abre uma lista própria fica no leque: só comando direto entra em MAIS
  const deep = rest.filter((x) => x.subs).slice(0, room);
  room -= deep.length;
  const kept = new Set([...deep, ...rest.filter((x) => !x.subs).slice(0, room)]);
  return [...rest.filter((x) => kept.has(x)), { label: 'MAIS', subs: rest.filter((x) => !kept.has(x)).map((x) => ({ button: 'ABRIR', ...x })) }, ...end];
}

/** Primeira posição do leque usada por uma lista de n comandos. */
const firstSlot = (n, style) => (style.eye ? Math.max(0, MAX_ITEMS - n) : n >= 7 ? 0 : n >= 5 ? 1 : n >= 2 ? 2 : 3);

/** Quadro do retrato, para a janela AJUSTAR RETRATO. cut: parte de baixo que fica fora da tela. */
export const portraitBox = () => {
  const paint = Leque.style === STYLES.pinceladas;
  return { flag: FLAG_FRAME_LEQUE, width: 720, height: paint ? 940 : 980, cut: paint ? 110 / 940 : 60 / 980, fit: PORTRAIT_FIT };
};

export const Leque = {
  root: null,
  /** @type {Record<string, HTMLElement>} */
  els: {},
  scale: 1,
  _groupScale: 1,
  /** Aba do mestre: ferramentas da mesa no lugar do leque. */
  toolsOpen: false,
  /** Barras do Foundry à vista durante o combate e o descanso. */
  barsOpen: false,
  /** Painel clássico completo do evento, com todas as opções. */
  full: false,
  /** Última ação para a qual o jogador pediu "Outra ação". */
  again: null,
  lastAct: null,
  /** Herói que o mestre assumiu nesta vez, mesmo com o jogador na mesa. */
  takeOver: null,
  _fan: null,
  /** Comando sob o mouse, no Pixel. */
  _lit: null,
  /** Comando aberto em cada leque: chave → { i, open, hot, from }. */
  _state: new Map(),
  _modes: null,

  init(parent, modes) {
    this.host = parent;
    this._modes = modes;
    const root = document.createElement('div');
    root.id = 'lq-st';
    root.hidden = true;
    root.innerHTML = `${PARTS.map((k) => `<div id="lq-${k}" hidden></div>`).join('')}
      <div id="lq-hz" hidden><div id="lq-art"></div><div id="lq-fan"></div><div id="lq-ds"><b role="button" tabindex="0"></b><span role="button" tabindex="0" data-lq="volta">VOLTAR</span></div>
      <div id="lq-hero"></div><div id="lq-pl"></div><div id="lq-mais"></div></div>`;
    parent.appendChild(root);
    this.root = root;
    Mover.init(lequeOn, () => modes.redraw());
    for (const k of [...PARTS, 'hz', 'art', 'fan', 'ds', 'hero', 'pl', 'mais']) this.els[k] = root.querySelector(`#lq-${k}`);
    root.addEventListener('click', (ev) => this._onClick(ev));
    root.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      if (!ev.target.matches?.('[role=button]')) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.target.click();
    });
    const hover = (ev) => {
      const rib = ev.target.closest?.('.lq-rib');
      if (rib) this._hover(Number(rib.dataset.i));
      else if (this.style?.list) this._over(ev.target.closest?.('.lq-cmd')?.dataset.i);
    };
    root.addEventListener('pointerover', hover);
    root.addEventListener('focusin', hover);
    root.addEventListener('pointerleave', () => this._over());
    // lista de opções longa: a roda do mouse anda uma opção por vez
    root.addEventListener('wheel', (ev) => {
      if (!ev.target.closest?.('.lq-rib, #lq-ds, #lq-mais')) return;
      ev.preventDefault();
      this._scroll(Math.sign(ev.deltaY || ev.deltaX));
    }, { passive: false });
    // o mestre rola a lista de feitos e a tela da live acompanha
    this.els.feitos.addEventListener('scroll', () => {
      if (!this._modes.read().gm) return;
      clearTimeout(this._feedTimer);
      this._feedTimer = setTimeout(() => {
        const el = this.els.feitos;
        Bus.emit('ilscroll', { at: el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight) });
      }, 80);
    });
    Bus.on('ilscroll', (msg) => {
      const el = this.els.feitos;
      if (streamOn() && Number.isFinite(msg.at)) el.scrollTo({ top: msg.at * (el.scrollHeight - el.clientHeight), behavior: 'smooth' });
    });
    // as larguras mudam quando as fontes chegam
    document.fonts?.addEventListener?.('loadingdone', () => {
      this._fitNames(this.root);
      if (!this.root.hidden) this._center();
      this._place();
    });
  },

  /* ------------------------------------------------------------------ cliques */
  _onClick(ev) {
    const own = ev.target.closest?.('[data-lq]');
    if (own) {
      ev.stopPropagation();
      return this._own(own.dataset.lq);
    }
    const cmd = ev.target.closest?.('.lq-cmd');
    if (cmd && this._fan && this._fan.sel === undefined) {
      const i = Number(cmd.dataset.i);
      const s = this._cur();
      const subs = this._fan.items[i]?.subs;
      Object.assign(s, { open: subs ? s.i !== i || !s.open : false, i, hot: subs ? this._fan.items[i].hot ?? 0 : 0, from: 0 });
      this._draw();
      if (subs) return ev.stopPropagation();
    }
    const b = ev.target.closest?.('[data-act], [data-x], [data-il]');
    if (!b) return;
    if (this.toolsOpen && b.closest('#lq-hz')) {
      this.toolsOpen = false;
      this._modes.redraw();
    }
    if (b.dataset.act) return; // o palco cuida: o ouvinte dele está no #osc-root
    ev.stopPropagation();
    return this._modes.click(ev);
  },

  /** Abre ou fecha as ferramentas do mestre a partir de outra tela. */
  tools(open = !this.toolsOpen) {
    if (open !== this.toolsOpen) this._own('mesa');
  },

  _own(what) {
    if (what === 'mover') return Mover.toggle();
    if (what === 'resumo') return this._toggleRecap();
    if (what === 'mesa') this.toolsOpen = !this.toolsOpen;
    else if (what === 'full') this.full = !this.full;
    else if (what === 'denovo') this.again = this.lastAct;
    else if (what === 'assumir') this.takeOver = this._fan?.id ?? null;
    else if (what === 'bars') this.barsOpen = !this.barsOpen;
    else if (what === 'volta') {
      this._cur().open = false;
      return this._draw();
    } else if (what === 'menos' || what === 'mais') return this._scroll(what === 'mais' ? 1 : -1);
    this._modes.redraw();
  },

  _cur() {
    const key = this._fan?.key ?? '';
    if (!this._state.has(key)) this._state.set(key, { i: this._fan?.start ?? 0, open: !!this._fan?.startOpen, hot: 0, from: 0 });
    return this._state.get(key);
  },

  /** Mostra ou guarda as barras do Foundry. */
  showBars(open) {
    this.barsOpen = open;
    this._modes.redraw();
  },

  /** No combate e no descanso a tela é só do jogo: as barras do Foundry esperam na aba da borda. */
  syncBars(mode) {
    const clean = lequeOn() && !streamOn() && (mode === 'interlude' || mode === 'conversa' || (mode === 'combat' && !!game.combat?.started));
    document.body.classList.toggle('osc-limpo', clean && !this.barsOpen);
    this.canHide = clean;
  },

  /* ------------------------------------------------------------------ medidas */
  /** Lugar livre entre as barras do Foundry. A escala vem da janela inteira: abrir o chat não encolhe as letras à toa. */
  _measure({ l, r, t, b }) {
    const user = clamp(num(pset('uiScale')) || 100, 70, 115) / 100;
    const w = Math.max(320, window.innerWidth - l - r);
    const h = Math.max(240, window.innerHeight - t - b);
    const s = Math.max(Math.min(window.innerWidth / DESIGN_W, h / DESIGN_MIN_H) * user, 0.25);
    const k = s * Math.min(1, w / s / MIN_W);
    this.scale = k;
    Object.assign(this.root.style, { left: `${l}px`, top: `${t}px`, width: `${(w / k).toFixed(1)}px`, height: `${(h / k).toFixed(1)}px`, transform: `scale(${k})` });
    this.host.style.setProperty('--lq-s', k.toFixed(4));
  },

  _set(key, html) {
    const el = this.els[key];
    if (el.hidden !== !html) el.hidden = !html;
    if (el._h === html) return false;
    el.innerHTML = html;
    el._h = html;
    return true;
  },

  /* ------------------------------------------------------------------ desenho */
  /** Chamado pela casca a cada redesenho. */
  render() {
    if (!this.root) return;
    const on = lequeOn();
    document.body.classList.toggle('osc-leque', on);
    if (!on) document.body.classList.remove('osc-leque-aberto');
    this.root.hidden = !on;
    if (!on) {
      document.body.classList.remove('osc-limpo');
      for (const k of PARTS) this._set(k, '');
      this._setFan(null);
      Mover.apply();
      return;
    }
    const { bounds, mode, view, gm } = this._modes.read();
    this._measure(bounds);
    const v = view ?? {};
    // um menu que ficou aberto cobriria a conversa que está começando
    if (mode === 'conversa' && this._mode !== mode) this.toolsOpen = false;
    this._mode = mode;
    const chosen = currentStyle();
    const { style, texture } = chosen;
    this.style = layoutOf(chosen);
    const fan = this._pickFan(v, mode, gm);
    const boss = !!fan?.gm;
    this.root.dataset.lqTx = texture;
    this.root.dataset.cena = mode ?? '';
    const name = cls('lq-cp lq-esp', `lq-${style}`, THEMED.has(style) && 'lq-tm', `lq-t-${v.scene ?? mode ?? 'mesa'}`, boss && 'lq-m-mestre', fan?.so && 'lq-so', gm && 'lq-gm', setting('reduceFx') === true && 'lq-calmo', this.root.classList.contains('lq-open') && 'lq-open');
    if (this.root.className !== name) this.root.className = name;
    const own = boss ? null : toneOf(fan?.hero);
    for (const [k, v] of [['--lq-p', own], ['--lq-borda', own && outlineFor(own)], ['--lq-sobre', own && inkOn(own)]]) {
      if (v) this.root.style.setProperty(k, v);
      else this.root.style.removeProperty(k);
    }

    // com o editor do mapa aberto, as notas da cena esperam: os dois ocupam o mesmo canto
    const list = this.host.querySelector('.osc-z2') ? [] : v.list ?? [];
    if (this._set('cri', list.join(''))) this._fitNames(this.els.cri);
    this.els.cri.className = cls(list.length > 8 && 'lq-muitas', list.length > 12 && 'lq-rola');
    this._set('fx', v.top ? `<b>${esc(upper(v.top[0]))}</b>${v.top[1] ? `<span>${esc(upper(v.top[1]))}</span>` : ''}${v.clock ? '<i></i>' : ''}${v.top[2] ? `<small>${esc(v.top[2])}</small>` : ''}` : '');
    this._set('ac', v.say ? `<span>${esc(upper(v.say[0]))}</span>${v.say[1] ? `<span class="lq-q">${esc(upper(v.say[1]))}</span>` : ''}${v.say[2] ? `<span class="lq-d">${v.sayHtml ?? esc(upper(v.say[2]))}</span>` : ''}` : '');
    this._feed(v.feed);
    this._set('sl', v.rooms ?? '');
    this._set('ctr', v.classic ? '' : v.center ?? '');
    this._set('zn', v.money ? esc(v.money) : '');
    const group = v.group ?? [];
    if (this._set('gr', group.join(''))) {
      fitEyes(this.els.gr);
      this._fitNames(this.els.gr);
    }
    if (group.length) {
      const end = this.els.gr.lastElementChild;
      const width = end.offsetLeft + end.offsetWidth;
      this._groupScale = Math.min(1, GROUP_W / width);
      this.els.gr.style.transform = `scale(${this._groupScale.toFixed(3)})`;
    }
    const hits = v.hits ?? [];
    if (this._set('df', hits.join(''))) fitEyes(this.els.df);
    this.els.df.className = hits.length > 4 ? 'lq-n6' : hits.length > 2 ? 'lq-n4' : '';
    // com as ferramentas abertas os botões da jogada saem: os dois ocupam o mesmo canto
    this._set('ok', (fan?.tools ? [] : v.ok ?? []).filter(Boolean).map((o) => {
      const tag = o.go ? 'b' : 'span';
      return `<${tag} class="${cls(o.off && 'lq-fora', o.end && 'lq-fim')}"${o.off ? '' : press(o)}${o.title ? ` title="${esc(o.title)}"` : ''}>${esc(upper(o.label))}</${tag}>`;
    }).join(''));
    this.els.ok.className = fan?.so || !fan ? '' : 'lq-alto';
    this._okBesideGroup();
    const tab = gm && v.tools !== false ? `<div data-lq="mesa" role="button" tabindex="0" title="${this.toolsOpen ? 'Guardar as' : 'Abrir as'} ferramentas da mesa">${this.toolsOpen ? 'MESTRE ✕' : 'MESTRE'}</div>${this.toolsOpen && !Mover.on ? '<div class="lq-mover" data-lq="mover" role="button" tabindex="0" title="Arrastar as peças da sua tela">MOVER MENUS</div>' : ''}` : '';
    this._set('aba', tab);
    const look = gm || streamOn() ? '' : `<div class="lq-visual" data-act="personal" role="button" tabindex="0" title="Aparência: estilo e cores da sua tela" aria-label="Aparência"><svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${PALETTE}"/></svg></div>`;
    this._set('gav', look + (this.canHide ? `<div data-lq="bars" role="button" tabindex="0" title="${this.barsOpen ? 'Guardar' : 'Mostrar'} as barras e o chat do Foundry" aria-label="Barras do Foundry">${this.barsOpen ? '›' : '‹'}</div>` : ''));
    this.host.dataset.lqClassico = v.classic ? '1' : '0';
    if (!v.more) this.full = false;
    this._setFan(fan);
    // frase comprida encolhe para caber até a borda, ou até a ficha da opção
    this._center();
    this._recap(v.recap);
    Mover.apply();
  },

  /**
   * O resumo ocupa o vão entre as criaturas da lista e o grupo, sem cobrir criatura da cena. Sem altura para ler, fica
   * só a aba, e quem clicar nela abre por cima do cenário. Chamado também quando a câmera anda.
   */
  _recap(recap = this._recapNow) {
    const el = this.els.re;
    this._recapNow = recap;
    if (!recap) return this._set('re', '');
    const { top, left } = this.root.getBoundingClientRect();
    const h = this.root.offsetHeight;
    const column = (list) => [...list].map((x) => x.getBoundingClientRect())
      .filter((b) => b.width && (b.left - left) / this.scale < RECAP.x + RECAP.w && (b.right - left) / this.scale > RECAP.x)
      .map((b) => [(b.top - top) / this.scale, (b.bottom - top) / this.scale]);
    /** O vão mais baixo com esta altura. */
    const gap = (taken, min) => {
      const gaps = [];
      let from = 46;
      for (const [a, b] of [...taken.sort((p, q) => p[0] - q[0]), [h, h]]) {
        gaps.push({ from, to: a - RECAP.gap });
        from = Math.max(from, b + 16);
      }
      return gaps.findLast((g) => g.to - g.from >= min);
    };
    // onde as peças estão agora, contando o que o mestre moveu
    const pieces = column(this.root.querySelectorAll('#lq-cri > *, #lq-gr > *, #lq-gr .lq-conds > *, #lq-ok > *, #lq-ctr'));
    const all = [...pieces, ...column(this.host.querySelectorAll('.osc-wtok:not(.is-ko)'))];
    const clear = gap(all, RECAP.min);
    const over = clear ? null : gap(pieces, RECAP.min);
    const open = recap.open && !!(clear || (over && this._recapOver));
    const spot = (open && (clear ?? over)) || gap(all, RECAP.tab) || gap(pieces, RECAP.tab);
    if (!spot) return this._set('re', '');
    const old = el.querySelector('.lq-info > div');
    const low = !old || old.scrollTop + old.clientHeight >= old.scrollHeight - 4;
    const fresh = this._set('re', `<div class="lq-info"><h4 data-lq="resumo" role="button" tabindex="0" aria-expanded="${open}"${clear || over ? '' : ' title="Sem espaço para abrir agora"'}>RESUMO <small>${open ? 'RECOLHER ▾' : 'ABRIR ▴'}</small></h4>${open ? `<div>${recap.html}</div>` : ''}</div>`);
    const size = `${Math.min(spot.to - spot.from, RECAP.max).toFixed(0)}px`;
    const grown = el.style.maxHeight !== size;
    el.className = open ? '' : 'lq-fechado';
    el.style.bottom = `${(h - spot.to).toFixed(0)}px`;
    el.style.maxHeight = size;
    if (!open || !(fresh || grown) || !low) return;
    // a ação nova aparece, a não ser que a pessoa esteja lendo uma antiga; começa por uma ação inteira, se couber
    const body = el.querySelector('.lq-info > div');
    body.style.maxHeight = '';
    const cut = body.scrollHeight - body.clientHeight;
    if (cut > 0) {
      const starts = (sel) => [...body.querySelectorAll(sel)].map((x) => x.offsetTop - body.offsetTop).filter((y) => y >= cut);
      const whole = starts('h5, p');
      const lines = whole.length ? whole : starts('p > span');
      if (lines.length) body.style.maxHeight = `${body.scrollHeight - Math.min(...lines)}px`;
    }
    body.scrollTop = body.scrollHeight;
  },

  /** Recolhe ou abre o resumo. Fechado por causa de uma criatura, o clique vale mais que ela até recolher de novo. */
  _toggleRecap() {
    const open = this.els.re.querySelector('h4')?.getAttribute('aria-expanded') !== 'true';
    this._recapOver = open;
    if ((setting('recapOpen') !== false) === open) return this._recap();
    return game.settings.set(MODULE_ID, 'recapOpen', open);
  },

  /**
   * Título, frase, salas, feitos e janela do meio ficam no centro da tela. Só saem dele para não encostar na
   * lista da esquerda, na ficha da opção ou no leque; frase comprida encolhe para caber no que sobrou.
   */
  _center() {
    const { cri, info, aba, fx, ac, sl, feitos, ctr } = this.els;
    const w = this.root.offsetWidth;
    // o editor do mapa abre no lugar da lista
    const left = this.host.querySelector('.osc-z2') ? EDITOR_W : cri.hidden ? 14 : cri.offsetLeft + cri.offsetWidth;
    const lo = left + 26;
    const right = info.hidden ? w - 40 : info.offsetLeft - 30;
    const tab = aba.hidden ? right : Math.min(right, aba.offsetLeft - 30);
    const fan = this._fan ? Math.min(right, w - 610) : right;
    for (const [el, hi] of [[fx, tab], [ac, right], [sl, right], [feitos, fan]]) {
      if (el.hidden) continue;
      const k = Math.min(1, (hi - lo) / el.offsetWidth);
      const wide = el.offsetWidth * k;
      el.style.left = `${Math.max(lo, Math.min(hi - wide, (w - wide) / 2)).toFixed(0)}px`;
      el.style.transform = k < 1 ? `scale(${k.toFixed(3)})` : 'none';
    }
    if (ctr.hidden) return;
    // a borda de tinta passa da janela do meio; a do lado esquerdo não pode cair na lista
    const at = Math.max(left > 14 ? lo + CTR_EDGE : lo, (w - ctr.offsetWidth) / 2);
    ctr.style.left = `${at.toFixed(0)}px`;
    ctr.style.transform = this._besideFan(at);
  },

  /** O painel do golpe vem com tudo em maiúsculas: no Pixel ele acompanha as outras peças. */
  _calmPanel() {
    const panel = isPixel() && this.host?.querySelector('.osc-ap:not([hidden])');
    if (!panel) return;
    const walk = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const { data, parentElement: el } = walk.currentNode;
      if (/\p{Lu}{2}/u.test(data)) walk.currentNode.data = el.matches('.osc-ap-name') && !data.endsWith('?') ? named(data) : calm(data);
    }
  },

  /** Texto comprido na janela do meio chegaria ao leque: ela encolhe até terminar acima dele ou antes dele. */
  _besideFan(left) {
    const { ctr, fan, gr } = this.els;
    if (!this._fan || this._fan.so) return 'none';
    const { top: y0, left: x0 } = this.root.getBoundingClientRect();
    const boxes = [...fan.querySelectorAll('.lq-cmd')].map((el) => el.getBoundingClientRect()).filter((b) => b.width);
    if (!boxes.length) return 'none';
    const top = (Math.min(...boxes.map((b) => b.top)) - y0) / this.scale - CTR_EDGE / 2;
    const side = (Math.min(...boxes.map((b) => b.left)) - x0) / this.scale - CTR_EDGE;
    let k = Math.max((top - ctr.offsetTop) / ctr.offsetHeight, (side - left) / ctr.offsetWidth);
    // no Pixel as peças do meio são mais altas: elas param antes dos cartões do grupo
    if (this.style.list && gr.children.length) k = Math.min(k, (this.root.offsetHeight - gr.offsetHeight * this._groupScale - CTR_EDGE - ctr.offsetTop) / ctr.offsetHeight);
    return k < 1 ? `scale(${Math.max(this.style.list ? CTR_MIN - 0.08 : CTR_MIN, k).toFixed(3)})` : 'none';
  },

  /** O que cada um já fez no descanso, no mesmo formato da frase do alto. Uma linha por herói; a nova entra deslizando. */
  _feed(rows) {
    const el = this.els.feitos;
    const at = el.scrollTop;
    if (!this._set('feitos', (rows ?? []).map((r) => `<p class="${cls(r.fresh && 'lq-nova', r.wait && 'lq-falta')}">${r.parts.map((t, i) => (t ? `<span class="${['', 'lq-q', 'lq-d'][i]}">${esc(upper(t))}</span>` : '')).join('')}</p>`).join(''))) return;
    el.scrollTop = at;
    el.querySelector('.lq-nova')?.scrollIntoView({ block: 'nearest' });
  },

  /** Os botões da jogada ficam entre o grupo e o retrato: sem lugar para todos numa linha, quebram em duas. */
  _okBesideGroup() {
    const { ok, gr } = this.els;
    ok.style.maxWidth = '';
    ok.style.fontSize = '';
    const end = gr.lastElementChild;
    if (ok.hidden || !end) return;
    const edge = gr.offsetLeft + (end.offsetLeft + end.offsetWidth) * this._groupScale + 24;
    const low = ok.offsetTop + ok.offsetHeight > this.root.offsetHeight - 24 - gr.offsetHeight * this._groupScale;
    if (!low || ok.offsetLeft >= edge) return;
    const room = ok.offsetLeft + ok.offsetWidth - edge;
    ok.style.maxWidth = `${room.toFixed(0)}px`;
    const need = Math.max(...[...ok.children].map((b) => b.offsetWidth));
    if (need > room) ok.style.fontSize = `${((parseFloat(getComputedStyle(ok).fontSize) * room) / need).toFixed(1)}px`;
  },

  /** Ferramentas da mesa ou o leque do modo. */
  _pickFan(v, mode, gm) {
    if (gm && this.toolsOpen) return { key: `mesa:${mode ?? ''}`, tools: true, gm: true, items: fold(this._modes.table(mode)) };
    if (!v.fan?.items?.length) return null;
    return { ...v.fan, items: fold(v.fan.items) };
  },

  _setFan(fan) {
    const { hz, hero, pl } = this.els;
    this._fan = fan;
    hz.hidden = !fan;
    // os avisos do chat do Foundry nascem no canto do leque: com ele aberto, saem para o lado
    document.body.classList.toggle('osc-leque-aberto', !!fan);
    if (!fan) {
      for (const el of [this.els.fan, hero, pl, this.els.art]) {
        el.replaceChildren();
        el._h = '';
      }
      this._set('info', '');
      this.root.classList.remove('lq-open');
      return;
    }
    // o retrato e a placa de quem decide
    const a = fan.gm ? null : fan.hero;
    const own = fan.gm && this.style === STYLES.pinceladas; // as Pinceladas dão símbolo e placa também ao menu do mestre
    const art = a ? fan.art ?? artOf(a) : '';
    const face = a && eyesOf(a);
    const img = a && !this.style.eye ? `<img class="lq-arte" src="${esc(art)}"${frameAttr(a, FLAG_FRAME_LEQUE)}${face ? ` data-rosto="${face.x},${face.y},${face.h}"` : ''} alt="">` : '';
    const shown = (img || (own ? emblem() : '')) + (img && this.style.list ? '<!--contorno-->' : '');
    if (hero._h !== shown) {
      hero.innerHTML = shown;
      hero._h = shown;
      if (this.style.list) for (const el of hero.querySelectorAll('.lq-arte')) outline(el, PORTRAIT_FIT);
      else fitAll(hero, '.lq-arte', PORTRAIT_FIT);
    }
    const identity = a ? identityOf(a) : '';
    const plate = a ? `<div class="lq-plV" data-id="${esc(fan.id ?? a.id)}" data-actor="${esc(a.id)}"><small>${esc(fan.small ?? 'Vez de')}</small><b class="lq-nome">${esc(upper(a.name))}</b>${identity ? `<i>${esc(identity)}</i>` : ''}</div>`
      : own ? `<div class="lq-plV"><small>${esc(fan.name ? 'Vez de' : 'Ferramentas do')}</small><b class="lq-nome">${esc(upper(fan.name ?? 'Mestre'))}</b></div>` : '';
    if (pl._h !== plate) {
      pl.innerHTML = plate;
      pl._h = plate;
      this._fitNames(pl);
    }
    this._eye = a && this.style.eye ? eyes(a, art, true) : '';
    this._draw();
  },

  /** Desenha comandos e opções. Passar o mouse não chega aqui: só move o que já existe. */
  _draw() {
    this._calmPanel();
    const fan = this._fan;
    if (!fan) return;
    const s = this._cur();
    if (fan.sel !== undefined) {
      if (s.i !== fan.sel) Object.assign(s, { i: fan.sel, hot: 0, from: 0 });
      s.open = !!fan.open;
    }
    s.i = clamp(s.i, 0, fan.items.length - 1);
    const subs = fan.items[s.i]?.subs ?? [];
    s.hot = clamp(s.hot, 0, Math.max(0, subs.length - 1));
    s.from = clamp(s.from, 0, Math.max(0, subs.length - MAX_RIBS));
    const paper = this.style.paper;
    const ribs = subs.map((x, i) => {
      const el = element(x.el, this.style.list);
      return `<span class="${cls('lq-rib', x.no && 'lq-no', x.on && 'lq-esc', el && 'lq-el')}" data-i="${i}"${x.off ? '' : press(x)}>${el?.html ?? ''}<b>${esc(upper(x.label))}</b>${x.small ? `<small>${esc(upper(x.small))}</small>` : ''}</span>`;
    }).join('');
    const icons = this.style.list ? spritesFor(fan.items) : [];
    const cmds = fan.items.map((x, i) => `<div class="${cls('lq-cmd', x.end && 'lq-end', x.dim && 'lq-fraco')}" data-i="${i}"${x.subs || x.off ? ' role="button" tabindex="0"' : press(x)}${x.title ? ` title="${esc(x.title)}"` : ''}>${fan.gm && this.style === STYLES.pinceladas ? glyph(x) : ''}${icons[i] ?? ''}<b>${paper ? letters(upper(x.label)) : esc(upper(x.label))}</b>${x.small ? `<small>${esc(upper(x.small))}</small>` : ''}${this.style.list && (x.subs || x.more) ? '<i class="lq-seta"></i>' : ''}</div>`).join('');
    const el = this.els.fan;
    const opened = this._shown !== `${fan.key}|${s.i}` || !this.root.classList.contains('lq-open');
    if (el._h !== ribs + cmds) {
      const at = el.contains(document.activeElement) ? [document.activeElement.className.includes('lq-rib') ? '.lq-rib' : '.lq-cmd', document.activeElement.dataset.i] : null;
      el.innerHTML = ribs + cmds;
      el._h = ribs + cmds;
      if (at) el.querySelector(`${at[0]}[data-i="${at[1]}"]`)?.focus({ preventScroll: true });
      // peças novas nascem no lugar; só as opções que acabaram de abrir deslizam
      this._place({ jump: true, closed: opened });
      void el.offsetWidth;
    }
    this._shown = s.open ? `${fan.key}|${s.i}` : '';
    this._drawArt();
    this._place();
    Mover.soon();
  },

  _drawArt() {
    const fan = this._fan;
    const n = fan.items.length;
    const lo = this.style.list ? 0 : firstSlot(n, this.style);
    const { texture, variant } = currentStyle();
    const s = this._cur();
    const html = fan.gm && this.style.eye ? '' : this.style.art({ s: s.i + lo, lo, n, texture, variant, eye: this._eye, order: fan.order ?? 0 });
    const el = this.els.art;
    if (el._h === html) return;
    el.innerHTML = html;
    el._h = html;
    if (this._eye) fitEyes(el);
  },

  _hover(i) {
    const s = this._cur();
    if (s.hot === i) return;
    s.hot = i;
    this._place();
  },

  _scroll(step) {
    const n = this._fan?.items[this._cur().i]?.subs?.length ?? 0;
    if (n <= MAX_RIBS || !step) return;
    const s = this._cur();
    s.from = clamp(s.from + step, 0, n - MAX_RIBS);
    s.hot = clamp(s.hot, s.from, s.from + MAX_RIBS - 1);
    this._place();
  },

  /** Põe cada comando e cada opção no lugar. jump: sem transição; closed: opções ainda recolhidas. */
  _place({ jump = false, closed = false } = {}) {
    const fan = this._fan;
    const st = this.style;
    if (!fan || !st) return;
    if (st.list) return this._placeList(jump, closed);
    const s = this._cur();
    const items = fan.items;
    const subs = items[s.i]?.subs ?? [];
    const open = s.open && subs.length > 0 && !fan.so;
    const lo = firstSlot(items.length, st);
    const paint = st === STYLES.pinceladas;
    this.root.classList.toggle('lq-open', open);
    this.els.fan.classList.toggle('lq-ja', jump);
    // --lq-ke: a escala da peça; o CSS divide por ela para a folga ao lado do texto ficar igual em todas
    const put = (el, [x, y, a, k]) => { el.style.setProperty('--lq-ke', k.toFixed(3)); el.style.transform = `translate(${(-x).toFixed(1)}px,${y.toFixed(1)}px) rotate(${(-a).toFixed(2)}deg) scale(${k.toFixed(3)}) translateY(-50%)`; };
    // papel comprido fica mais reto, senão a ponta cobre o vizinho
    const flatten = (el, q) => { if (st.paper) q[2] *= Math.min(1, 210 / Math.max(1, el.offsetWidth * q[3])); };
    const edges = [];
    const knots = [];
    const solo = open && !!st.solo;
    this.root.classList.toggle('lq-solo', solo);
    this.els.fan.querySelectorAll('.lq-cmd').forEach((el, i) => {
      const on = i === s.i;
      el.classList.toggle('lq-on', on && (open || !fan.quiet));
      el.classList.toggle('lq-sh', open && !on);
      const c = st.pc(i + lo, s.i + lo, open, fan.so);
      c[0] += st.dx;
      if (on) c[3] *= Math.min(1, st.wide / Math.max(1, items[i].label.length));
      else c[3] *= Math.min(1, 16 / Math.max(1, items[i].label.length));
      if (on && fan.quiet && !open) c[3] *= 0.7; // nada escolhido ainda: ninguém se destaca
      flatten(el, c);
      put(el, c);
      el.style.zIndex = on ? 30 : 10 - Math.abs(i - s.i);
      if (solo && !on) return;
      const reach = el.offsetWidth * c[3];
      edges.push([c[1], c[0] + reach]);
      const tilt = (c[2] * Math.PI) / 180;
      knots.push(`${(c[0] + reach * Math.cos(tilt)).toFixed(1)} ${(c[1] + reach * Math.sin(tilt)).toFixed(1)}`);
    });

    if (st.link) for (const el of this.els.art.querySelectorAll('.lq-liga')) el.setAttribute('d', knots.length > 1 ? `M${knots.join('L')}` : '');

    // opções: no máximo seis por vez, todas na altura dos comandos e sem encostar neles
    const ribs = [...this.els.fan.querySelectorAll('.lq-rib')];
    const seen = Math.min(ribs.length, MAX_RIBS);
    const tight = seen > 4 ? 3.7 / (seen - 1) : 1;
    const zero = st.pr(0, 9);
    const span = (seen - 1) * tight * 80;
    let lift = (seen < 4 ? (4 - seen) * 30 : 0) + (st.eye ? lo * 42 : 0);
    if (st.eye) lift = Math.max(-60, Math.min(lift, 485 - zero[1] - span));
    const near = Math.min(...Array.from({ length: Math.max(1, seen) }, (_, i) => st.pr(i, s.hot - s.from)[0]));
    const pushAt = (y) => {
      const wall = Math.max(0, ...edges.filter(([at]) => at > y - 50 && at < y + span + (paint ? 290 : 170)).map(([, x]) => x));
      return Math.max(0, wall + st.gap - near - st.shift);
    };
    const wide = Math.max(DESC_W, ...ribs.map((el) => el.offsetWidth * (tight < 1 ? 0.86 : 1)));
    lift -= this._overGroup(zero[0] + st.shift + pushAt(zero[1] + lift) + wide, zero[1] + lift + span);
    const push = pushAt(zero[1] + lift);
    let last = zero;
    ribs.forEach((el, i) => {
      const at = i - s.from;
      const inside = at >= 0 && at < seen;
      const hot = i === s.hot;
      el.classList.toggle('lq-hot', hot);
      const shown = open && inside && !closed;
      el.style.opacity = shown ? 1 : 0;
      el.style.visibility = shown ? 'visible' : 'hidden';
      let q = st.pr(clamp(at, 0, seen - 1), hot ? at : s.hot - s.from);
      if (tight < 1) q = [q[0], zero[1] + (q[1] - zero[1]) * tight, zero[2] + (q[2] - zero[2]) * tight, q[3] * 0.86];
      q[3] *= Math.min(1, (st.long ?? 21) / Math.max(1, (subs[i]?.label.length ?? 0) + (subs[i]?.small?.length ?? 0) * 0.6));
      q[0] += st.shift + push;
      q[1] += lift;
      if (at === seen - 1) last = [...q];
      if (!shown) q[0] -= 160;
      flatten(el, q);
      put(el, q);
      el.style.zIndex = hot ? 26 : 20 - clamp(at, 0, 9);
      el.style.transitionDelay = shown && !jump ? `${clamp(at, 0, 5) * 0.03}s` : '0s';
    });

    const top = zero[1] + lift;
    this._describe(open ? subs[s.hot] : null, last, subs.length, s, top, edges);
    const pager = subs.length > MAX_RIBS ? (paint ? 185 : 110) : 60;
    const about = open ? subs[s.hot] : fan.so ? items[s.i] : null;
    this._inform(about, Math.min(...edges.map(([y]) => y - 60)), open ? { top: top - pager, right: zero[0] + st.shift + push } : null);
  },

  /** Pontos livres da borda direita até o último cartão do grupo: janela larga anda para cima do retrato, não dos cartões. */
  _listRoom() {
    const end = this.els.gr.lastElementChild;
    if (!end) return LIST.max * 2;
    return (this.root.offsetWidth - this.els.gr.offsetLeft - (end.offsetLeft + end.offsetWidth) * this._groupScale) / LIST.dot - LIST.away;
  },

  /** Comando sob o mouse no Pixel: a linha acende e a serpente olha para ela, sem escolher nada. */
  _over(i) {
    const at = i === undefined ? null : Number(i);
    if (!this.style?.list || this._lit === at) return;
    this._lit = at;
    this._place();
  },

  /**
   * Pixel: comandos em lista reta dentro de uma janela só. Com um comando aberto, as opções tomam o lugar dos outros.
   * Tudo aqui é contado em pontos da grade (--px no CSS), de baixo para cima, para nada cair entre dois pontos.
   */
  _placeList(jump, closed, least = 0) {
    const fan = this._fan;
    const { fan: box, hz } = this.els;
    const s = this._cur();
    const items = fan.items;
    const subs = items[s.i]?.subs ?? [];
    const open = s.open && subs.length > 0 && !fan.so;
    const seen = Math.min(subs.length, MAX_RIBS);
    const pager = open && subs.length > MAX_RIBS;
    const unit = LIST.dot / this._zoom();
    this.root.classList.toggle('lq-open', open);
    this.root.classList.toggle('lq-solo', open);
    box.classList.toggle('lq-ja', jump);
    const cmds = [...box.querySelectorAll('.lq-cmd')];
    const ribs = [...box.querySelectorAll('.lq-rib')];
    // a janela alarga para o nome mais comprido que está à vista; o que ainda não couber encolhe a letra
    const need = (el) => ([...el.children].reduce((sum, c) => sum + c.offsetWidth, 0) + 26 * unit) / unit / (parseFloat(el.style.getPropertyValue('--lq-ke')) || 1);
    const rows = open ? [cmds[s.i], ...ribs] : fan.so ? [cmds[s.i]] : cmds;
    const wide = Math.max(...rows.filter(Boolean).map(need), open ? least - 18 : 0);
    const w = clamp(Math.ceil(wide) + 18, LIST.w, LIST.max);
    const end = !open && !fan.so && items.length > 1 && items.at(-1).end ? LIST.gap : 0;
    const count = open ? seen : fan.so ? 1 : items.length;
    const h = LIST.head + (open ? LIST.row + LIST.gap : 0) + count * LIST.row + end + (open ? LIST.foot : LIST.pad);
    const right = Math.min(fan.gm ? LIST.rightGm : LIST.right, Math.max(LIST.rightGm, this._listRoom() - w));
    // depois da jogada os botões ficam embaixo da janela, às vezes em duas linhas
    const under = fan.so ? Math.max(LIST.bottomSo, this.els.ok.offsetHeight / LIST.dot + LIST.bottom + 9) : LIST.bottom;
    const top = 1080 / unit - under - h;
    const lit = !open && !fan.so && this._lit !== null && items[this._lit] ? this._lit : null;
    const put = (el, y) => {
      el.style.setProperty('--lq-ke', Math.min(1, (w - 18) / need(el)).toFixed(3));
      el.style.transform = `translate(calc(var(--px) * ${-(right + 9)}), calc(var(--px) * ${y.toFixed(2)}))`;
    };
    let mark = null;
    cmds.forEach((el, i) => {
      const on = lit === null ? i === s.i && (open || !fan.quiet) : i === lit;
      el.classList.toggle('lq-on', on);
      el.classList.toggle('lq-sh', open && i !== s.i);
      const y = top + LIST.head + (open || fan.so ? 0 : i * LIST.row + (items[i].end ? end : 0));
      put(el, y);
      if (on) mark = y;
    });
    const first = top + LIST.head + LIST.row + LIST.gap;
    ribs.forEach((el, i) => {
      const at = i - s.from;
      const shown = open && at >= 0 && at < seen && !closed;
      const hot = i === s.hot;
      el.classList.toggle('lq-hot', hot);
      el.style.opacity = shown ? 1 : 0;
      el.style.visibility = shown ? 'visible' : 'hidden';
      const y = first + clamp(at, 0, Math.max(0, seen - 1)) * LIST.row;
      put(el, y);
      if (open && hot) mark = y;
    });
    for (const [k, v] of Object.entries({ x: right, y: top, w, h, l: (open ? 0 : count) * LIST.row, m: mark ?? top + LIST.head })) hz.style.setProperty(`--j${k}`, typeof v === 'number' ? v.toFixed(2) : v);
    this.root.style.setProperty('--jh', (h + LIST.bottom).toFixed(2));
    this.root.style.setProperty('--jr', (right + w).toFixed(2));
    hz.classList.toggle('lq-semvez', mark === null);
    const spot = (x, y) => `translate(calc(var(--px) * ${-x}), calc(var(--px) * ${y.toFixed(2)}))`;
    this._describe(open ? subs[s.hot] : null, null, subs.length, s, 0, [], [spot(right + 10, first + seen * LIST.row + 5), spot(right + 10, top + LIST.head)]);
    // os botões da opção também precisam caber na janela
    const keys = open ? this.els.ds.offsetWidth / unit + 20 : 0;
    if (keys > w && !least) return this._placeList(jump, closed, Math.min(LIST.max, Math.ceil(keys)));
    this._inform(open ? subs[s.hot] : fan.so ? items[s.i] : null, (top - LIST.head) * unit, pager || open ? { top: (top - LIST.head) * unit, right: (right + w) * unit } : null);
  },

  /** Escala do leque (a mesma de #lq-hz no CSS). */
  _zoom() {
    return this._fan.gm ? 0.62 : 0.7;
  },

  /** Quanto subir as opções (borda esquerda x, última em y) para não caírem em cima dos cartões do grupo. */
  _overGroup(x, y) {
    const end = this.els.gr.lastElementChild;
    if (!end) return 0;
    const k = this._zoom();
    const s = this._groupScale;
    const left = this.root.offsetWidth - x * k;
    if (left > this.els.gr.offsetLeft + (end.offsetLeft + end.offsetWidth) * s + 20) return 0;
    const floor = 1080 - DESC_H - (this.els.gr.offsetHeight * s + 40) / k;
    return Math.max(0, y - floor);
  },

  /** Ficha da opção em foco, solta acima do leque. top: até onde ela pode descer, na medida do leque; ribs: a lista ao lado. */
  _inform(x, top, ribs) {
    // o dano a aplicar usa o mesmo lugar e vem primeiro
    if (!Mover.moved('ap') && this.host.querySelector('.osc-ap:not([hidden])')) x = null;
    const said = [x?.no && x.why ? `<p class="lq-falta">${esc(x.why)}</p>` : '', x?.sum && x.sum !== x.text ? `<p class="lq-soma">${esc(upper(x.sum))}</p>` : '', x?.text ? `<p>${esc(x.text)}</p>` : ''].join('');
    const fresh = this._set('info', said ? `<div class="lq-info"><h4>${esc(upper(x.label))}${x.cost || x.small ? `<small>${esc(upper(x.cost || x.small))}</small>` : ''}</h4><div>${said}</div></div>` : '');
    if (!said) return;
    const { info, ctr } = this.els;
    info.classList.toggle('lq-estreita', !ctr.hidden);
    const k = this._zoom();
    if (ribs && this.root.offsetWidth - ribs.right * k > info.offsetLeft) top = Math.min(top, ribs.top);
    const room = this.root.offsetHeight - (1080 - top) * k - info.offsetTop - 12;
    info.firstElementChild.style.maxHeight = `${clamp(room, INFO_MIN, INFO_MAX).toFixed(0)}px`;
    if (fresh) info.firstElementChild.lastElementChild.scrollTop = 0;
  },

  /** O botão da opção em foco, embaixo da última. */
  _describe(x, last, total, s, top, edges, spots = null) {
    const { ds, mais } = this.els;
    ds.style.display = x ? '' : 'none';
    const more = x && total > MAX_RIBS;
    mais.style.display = more ? '' : 'none';
    if (!x) return;
    const st = this.style;
    if (spots) ds.style.transform = spots[0];
    else {
      const inset = this._fan.gm ? st.dsGm : this.root.dataset.cena === 'combat' ? st.dsFight ?? st.ds : st.ds;
      // os botões não encostam nos comandos que estão na mesma altura
      const y = last[1] + 52;
      const wall = Math.max(0, ...edges.filter(([c]) => c > y - 45 && c < y + 95).map(([, w]) => w));
      ds.style.transform = `translate(${(-Math.max(last[0] - inset, wall ? wall + 24 : 0)).toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    const [go, back] = ds.children;
    const point = (el, o) => {
      for (const k of DATA) {
        if (o?.[k] === undefined || o[k] === null) delete el.dataset[k];
        else el.dataset[k] = o[k];
      }
    };
    go.style.display = x.off || !x.button ? 'none' : '';
    go.textContent = upper(x.button);
    point(go, x);
    // quem abriu pelo palco fecha pelo palco; o resto é escolha local desta tela
    point(back, this._fan.back);
    if (this._fan.back) delete back.dataset.lq;
    else back.dataset.lq = 'volta';
    if (more) {
      const html = `<i data-lq="menos" role="button" tabindex="0" aria-label="Opções anteriores">▲</i><b>${s.from + 1} a ${s.from + MAX_RIBS} de ${total}</b><i data-lq="mais" role="button" tabindex="0" aria-label="Próximas opções">▼</i>`;
      if (mais._h !== html) {
        mais.innerHTML = html;
        mais._h = html;
      }
      mais.style.transform = spots?.[1] ?? `translate(${(-last[0]).toFixed(1)}px,${(top - (st === STYLES.pinceladas ? 185 : 110)).toFixed(1)}px)`;
    }
  },

  /** Nome comprido encolhe até o menor tamanho legível e só então ganha reticências. */
  _fitNames(root) {
    for (const el of root.querySelectorAll('.lq-nome')) {
      el.style.fontSize = '';
      el.style.lineHeight = '';
      const st = getComputedStyle(el);
      const pad = parseFloat(st.paddingLeft) + parseFloat(st.paddingRight);
      const room = el.clientWidth - pad;
      el.style.overflow = 'hidden'; // só assim o navegador conta a largura inteira do nome
      const need = el.scrollWidth - pad;
      el.style.overflow = '';
      const size = parseFloat(st.fontSize);
      if (room <= 0 || need <= room) continue;
      el.style.lineHeight = st.lineHeight; // a linha mantém a altura: nada se mexe embaixo
      el.style.fontSize = `${Math.max(Math.min(size, this.style?.paper ? MIN_NAME - 4 : MIN_NAME), size * (room / need) * 0.97)}px`;
    }
  },

  /* ---- onde ficam as peças na tela (golpes, números e a ponte do Azure) ---- */
  cardOf(id) {
    return this.els.gr?.querySelector(`.lq-cd[data-id="${CSS.escape(String(id))}"]`) ?? null;
  },
  cardOfActor(id) {
    return this.els.gr?.querySelector(`.lq-cd[data-actor="${CSS.escape(String(id))}"]`) ?? null;
  },
  targetOf(id) {
    return this.els.df?.querySelector(`.lq-dq[data-cid="${CSS.escape(String(id))}"]`) ?? null;
  },
  portraitOf(id) {
    const plate = this.els.pl?.querySelector('.lq-plV');
    if (!this._fan || plate?.dataset.id !== String(id)) return null;
    return this.style.eye ? this.els.art.querySelector('.lq-c') : this.els.hero;
  },
  /** Só o mestre e nunca a tela da transmissão. */
  gmView: () => game.user.isGM && !streamOn(),
};
