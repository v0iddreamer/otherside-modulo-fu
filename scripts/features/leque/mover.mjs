/**
 * Mover menus: o mestre põe cada peça da tela onde quiser, e ela continua lá na próxima vez.
 *
 *   peças     lista, faixa, frase, grupo, leque, janela do meio, abas e as da cena de conversa: movem pelas molduras
 *             do modo MOVER MENUS, que qualquer cena abre
 *   janelas   evento completo, editor do mapa, resultado do golpe, preparação: pelas molduras ou direto, segurando o fundo
 *   painéis   Aparência, Retratos, Falas prontas: direto, pela faixa do título (movable, em janela.mjs)
 *
 * O deslocamento vira variável de CSS na página: quem redesenha uma peça não precisa saber que ela foi movida.
 * Se numa cena a peça movida cobrir outra, ela recua em direção ao lugar de origem só enquanto as duas estão à vista.
 * Fica guardado neste navegador; a tela da Transmissão segue a do mestre.
 */
import { MODULE_ID, setting, isStreamUser, streamOn } from '../../util.mjs';
import { fail } from '../../core/log.mjs';
import { applyLeque } from './layout.mjs';

const SETTING = 'lequeMoves';
/** Encostar de leve não conta: as bordas de tinta passam da caixa. */
const SLACK = 12;
/** Quanto de uma janela solta precisa continuar na tela. */
const KEEP = 90;

/** parts: o que conta como corpo da peça. free: janela, pode passar por cima das outras. last: só recua se nada mais puder. loose: abre e fecha a toda hora, então é ela que procura lugar. */
const PIECES = {
  cri: { name: 'Criaturas e notas', sel: '#lq-cri', parts: ':scope > *' },
  fx: { name: 'Rodada ou dia', sel: '#lq-fx' },
  ac: { name: 'Frase da ação', sel: '#lq-ac', parts: ':scope > *' },
  sl: { name: 'Salas', sel: '#lq-sl', parts: ':scope > *' },
  feitos: { name: 'O que cada um fez', sel: '#lq-feitos' },
  ctr: { name: 'Janela do meio', sel: '#lq-ctr' },
  zn: { name: 'Dinheiro', sel: '#lq-zn' },
  re: { name: 'Resumo das rodadas', sel: '#lq-re', loose: true },
  gr: { name: 'Grupo', sel: '#lq-gr', parts: ':scope > *' },
  df: { name: 'Heróis atingidos', sel: '#lq-df', parts: ':scope > *', last: true },
  ok: { name: 'Botões da jogada', sel: '#lq-ok', parts: ':scope > *' },
  info: { name: 'Descrição da opção', sel: '#lq-info', loose: true },
  hz: { name: 'Leque', sel: '#lq-hz', parts: '.lq-cmd, .lq-rib, #lq-ds > *, #lq-mais > *, .lq-plV, #lq-hero > *, #lq-art .lq-c', last: true },
  aba: { name: 'Aba do mestre', sel: '#lq-aba', parts: ':scope > *' },
  gav: { name: 'Aba do Foundry', sel: '#lq-gav', parts: ':scope > *' },
  'cv-npcs': { name: 'NPCs', sel: '.cv-npcs', cv: true },
  'cv-herois': { name: 'Heróis', sel: '.cv-herois', cv: true },
  'cv-lugar': { name: 'Lugar', sel: '.cv-lugar', cv: true },
  'cv-caixa': { name: 'Caixa da fala', sel: '.cv-caixa', parts: '.cv-frase, .cv-tit', cv: true },
  'cv-rod': { name: 'Botões da conversa', sel: '.cv-rod', cv: true },
  z2: { name: 'Editor do mapa', sel: '#osc-root .osc-z2', free: true },
  z4: { name: 'Janela completa', sel: '#osc-root .osc-z4:not([hidden], [data-queued])', free: true },
  ap: { name: 'Resultado do golpe', sel: '#osc-root .osc-ap', free: true },
  fim: { name: 'Fim do combate', sel: '#osc-resolution', free: true },
  prep: { name: 'Preparar combate', sel: '#osc-prep:not(.waiting)', free: true },
};
const WINDOWS = Object.entries(PIECES).filter(([, p]) => p.free);
/** Onde segurar não arrasta a janela: tudo que se clica, digita ou rola. */
const BUSY = 'button, input, select, textarea, a, summary, label, img, [role=button], [contenteditable], [data-act], [data-x], [data-il]';

/** Quem liga o layout é hud.mjs, que importa este arquivo: ele entrega a resposta em Mover.init. */
let lequeOn = () => false;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
const shift = (r, x, y) => ({ l: r.l + x, t: r.t + y, r: r.r + x, b: r.b + y });
const over = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > SLACK && Math.min(a.b, b.b) - Math.max(a.t, b.t) > SLACK;
export const union = (rects) => rects.reduce((u, r) => ({ l: Math.min(u.l, r.l), t: Math.min(u.t, r.t), r: Math.max(u.r, r.r), b: Math.max(u.b, r.b) }));

/** As duas peças se cobrem com estes deslocamentos? O que já se tocava no desenho original não conta. */
export function covers(a, b, pa, pb) {
  return a.rects.some((x) => b.rects.some((y) => !over(x, y) && over(shift(x, pa.x, pa.y), shift(y, pb.x, pb.y))));
}

/** O deslocamento mais perto do pedido que mantém a peça dentro da tela. */
export function inside({ rects, area, free }, { x, y }) {
  const u = union(rects);
  if (free) return { x: clamp(x, area.l + KEEP - u.r, area.r - KEEP - u.l), y: clamp(y, area.t - u.t, area.b - KEEP - u.t) };
  // o que já vazava da tela no desenho continua podendo vazar
  return { x: clamp(x, Math.min(0, area.l - u.l), Math.max(0, area.r - u.r)), y: clamp(y, Math.min(0, area.t - u.t), Math.max(0, area.b - u.b)) };
}

/**
 * Deslocamento final de cada peça: o pedido, a não ser que ela cubra outra. Nesse caso volta aos poucos para o
 * lugar de origem, onde nada se cobre. list: [{ key, rects, area, last, want: {x, y} }], em pixels da tela.
 */
export function settle(list) {
  const at = new Map(list.map((p) => [p.key, { ...inside(p, p.want), t: 10 }]));
  const now = (p) => {
    const { x, y, t } = at.get(p.key);
    return { x: (x * t) / 10, y: (y * t) / 10 };
  };
  for (const p of list.filter((x) => x.loose)) {
    const spot = at.get(p.key);
    const u = union(p.rects);
    const free = (o) => !list.some((b) => b !== p && covers(p, b, o, now(b)));
    if (free(spot)) continue;
    const found = [0, 1, 2, 3, 4, 5].flatMap((row) => Array.from({ length: 40 }, (_, i) => ({ x: spot.x - i * 40, y: spot.y + row * 40 })))
      .find((o) => o.x >= p.area.l - u.l && o.y <= p.area.b - u.b && free(o));
    if (found) Object.assign(spot, found);
  }
  const moved = (p) => {
    const { x, y } = now(p);
    return x !== 0 || y !== 0;
  };
  for (let i = list.length * 10; i > 0; i--) {
    let back = null;
    for (const a of list) {
      const b = list.find((o) => o !== a && covers(a, o, now(a), now(o)));
      if (!b) continue;
      const able = [a, b].filter(moved);
      back = able.find((p) => !p.last) ?? able[0];
      if (back) break;
    }
    if (!back) break;
    at.get(back.key).t--;
  }
  return new Map(list.map((p) => [p.key, now(p)]));
}

const box = (el) => {
  const b = el.getBoundingClientRect();
  return { l: b.left, t: b.top, r: b.right, b: b.bottom };
};
const visible = (el) => el.checkVisibility({ visibilityProperty: true });

/** Escala do que está escrito dentro da peça: o deslocamento é guardado na medida do desenho, não em pixels da tela. */
function scaleOf(el, p) {
  if (el.id === 'osc-prep') return parseFloat(getComputedStyle(el).getPropertyValue('--lq-janela')) || 1;
  const host = p.cv ? el.closest('.cv-palco') : el.id === 'osc-resolution' ? el.closest('#osc-stage') : document.querySelector('#lq-st');
  return host?.offsetWidth ? host.getBoundingClientRect().width / host.offsetWidth : 1;
}

function measure(key, applied) {
  const p = PIECES[key];
  const el = [...document.querySelectorAll(p.sel)].find(visible);
  if (!el) return null;
  const k = scaleOf(el, p);
  const off = applied[key] ?? { x: 0, y: 0 };
  const area = p.free ? { l: 0, t: 0, r: innerWidth, b: innerHeight } : box(el.closest('.cv-palco, #lq-st'));
  const rects = (p.parts ? [...el.querySelectorAll(p.parts)].filter(visible) : [el])
    .map((x) => shift(box(x), -off.x * k, -off.y * k))
    // da arte e das pinceladas só conta o pedaço à vista
    .map((r) => (p.free ? r : { l: Math.max(r.l, area.l), t: Math.max(r.t, area.t), r: Math.min(r.r, area.r), b: Math.min(r.b, area.b) }))
    .filter((r) => r.r - r.l > 1 && r.b - r.t > 1);
  return rects.length ? { key, k, area, rects, free: p.free, last: p.last, loose: p.loose } : null;
}

export const Mover = {
  /** Molduras à vista, prontas para arrastar. */
  on: false,
  root: null,
  /** Deslocamento em uso na tela, na medida do desenho. */
  _now: {},
  _saved: null,
  _drag: null,
  _redraw: () => {},

  init(on, redraw) {
    lequeOn = on;
    this._redraw = redraw;
    document.addEventListener('pointerdown', (ev) => this._grab(ev));
    window.addEventListener('keydown', (ev) => {
      if (!this.on || ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      this.toggle(false);
    }, true);
  },

  /** O que está guardado. A Transmissão usa o do mestre. */
  saved() {
    if (isStreamUser() && setting('streamFollowsGm') !== false) return setting('gmPersonal')?._moves ?? {};
    this._saved ??= { ...(setting(SETTING) ?? {}) };
    return this._saved;
  },

  /** O mestre tirou esta peça do lugar de origem? */
  moved: (key) => !!Mover._now[key],

  async _save(changes) {
    const next = { ...this.saved(), ...changes };
    for (const [k, v] of Object.entries(next)) if (!v) delete next[k];
    this._saved = next;
    try {
      await game.settings.set(MODULE_ID, SETTING, next);
    } catch (err) {
      fail('mover menus: guardar', err);
    }
  },

  toggle(on = !this.on) {
    this.on = on && lequeOn() && !streamOn();
    if (!this.on) this._close();
    this._redraw();
    this.apply();
  },

  async reset() {
    await this._save(Object.fromEntries(Object.keys(this.saved()).map((k) => [k, null])));
    this.apply();
  },

  _put(key, v) {
    const old = this._now[key];
    const x = Math.round(v?.x ?? 0);
    const y = Math.round(v?.y ?? 0);
    if ((old?.x ?? 0) === x && (old?.y ?? 0) === y) return;
    const css = document.documentElement.style;
    if (!x && !y) {
      delete this._now[key];
      for (const n of ['', '-x', '-y']) css.removeProperty(`--mv-${key}${n}`);
      return;
    }
    this._now[key] = { x, y };
    css.setProperty(`--mv-${key}`, `${x}px ${y}px`);
    css.setProperty(`--mv-${key}-x`, `${x}px`);
    css.setProperty(`--mv-${key}-y`, `${y}px`);
  },

  /** Põe cada peça no lugar guardado. Sem nada movido, não mede nem escreve. */
  apply() {
    if (this._drag) return;
    const on = lequeOn();
    const want = on ? this.saved() : {};
    if (this.on && !on) this._close();
    if (!this.on && !Object.keys(this._now).length && !Object.keys(PIECES).some((k) => want[k])) return;
    const list = [];
    for (const key of Object.keys(PIECES)) {
      const m = this.on || want[key] || !PIECES[key].free ? measure(key, this._now) : null;
      const w = want[key] ?? { x: 0, y: 0 };
      if (!m) this._put(key, w); // quando aparecer, já nasce perto do lugar
      else list.push({ ...m, want: { x: w.x * m.k, y: w.y * m.k } });
    }
    const at = settle(list.filter((p) => !p.free));
    for (const p of list) {
      const v = at.get(p.key) ?? inside(p, p.want);
      this._put(p.key, { x: v.x / p.k, y: v.y / p.k });
    }
    if (this.on) this._frames(list);
  },

  /** Depois que as peças param de deslizar, confere de novo. */
  soon() {
    clearTimeout(this._timer);
    if (this.on || Object.keys(this._now).length) this._timer = setTimeout(() => this.apply(), 380);
  },

  /* ------------------------------------------------------------------ molduras */
  _close() {
    this.on = false;
    this.root?.remove();
    this.root = null;
  },

  _frames(list) {
    if (!this.root) {
      this.root = document.createElement('div');
      this.root.id = 'osc-mover';
      this.root.innerHTML = '<div class="mv-molduras"></div><div class="mv-barra osc-janela" role="dialog" aria-label="Mover menus"><h1>Mover menus</h1><p>Arraste as molduras. Dois cliques devolvem uma ao lugar.</p><div><button type="button" data-mv="reset">Restaurar tudo</button><button type="button" class="is-main" data-mv="fim">Pronto</button></div></div>';
      document.getElementById('osc-root').append(this.root);
      this.root.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const what = ev.target.closest('[data-mv]')?.dataset.mv;
        if (what === 'reset') this.reset();
        if (what === 'fim') this.toggle(false);
      });
      this.root.addEventListener('dblclick', (ev) => {
        const key = ev.target.closest('.mv-m')?.dataset.key;
        if (key) this._save({ [key]: null }).then(() => this.apply());
      });
      this.root.addEventListener('keydown', (ev) => this._nudge(ev));
    }
    applyLeque(this.root.querySelector('.mv-barra'));
    const host = this.root.firstElementChild;
    const size = (r) => (r.r - r.l) * (r.b - r.t);
    this._list = list.map((p) => {
      const n = this._now[p.key] ?? { x: 0, y: 0 };
      return { ...p, frame: shift(union(p.rects), n.x * p.k, n.y * p.k) };
    }).sort((a, b) => size(b.frame) - size(a.frame)); // as pequenas por cima
    // a mesma moldura continua na página: um redesenho no meio do gesto não a tira da mão
    const old = new Map([...host.children].map((el) => [el.dataset.key, el]));
    this._list.forEach((p, i) => {
      let el = old.get(p.key);
      old.delete(p.key);
      if (!el) {
        el = document.createElement('button');
        Object.assign(el, { type: 'button', className: 'mv-m', innerHTML: `<span>${PIECES[p.key].name}</span>` });
        el.dataset.key = p.key;
        host.append(el);
      }
      el.classList.remove('mv-presa');
      el.classList.toggle('mv-movida', !!this._now[p.key]);
      el.style.zIndex = i;
      this._frame(el, p.frame);
    });
    for (const el of old.values()) el.remove();
    if (!this._barAt) this._placeBar();
  },

  _frame(el, r) {
    Object.assign(el.style, { left: `${r.l}px`, top: `${r.t}px`, width: `${r.r - r.l}px`, height: `${r.b - r.t}px` });
  },

  /** A barra do modo fica onde menos cobre as molduras. */
  _placeBar() {
    const bar = this.root.querySelector('.mv-barra');
    const { offsetWidth: w, offsetHeight: h } = bar;
    let best = null;
    for (const fy of [0.5, 0.4, 0.62, 0.3, 0.2, 0.75]) {
      for (const fx of [0.5, 0.42, 0.58, 0.34, 0.66]) {
        const l = innerWidth * fx - w / 2;
        const t = innerHeight * fy - h / 2;
        const lost = this._list.reduce((sum, { frame: f }) => sum + Math.max(0, Math.min(f.r, l + w) - Math.max(f.l, l)) * Math.max(0, Math.min(f.b, t + h) - Math.max(f.t, t)), 0);
        if (!best || lost < best.lost - 1) best = { l, t, lost };
      }
    }
    Object.assign(bar.style, { left: `${best.l}px`, top: `${best.t}px` });
  },

  /* ------------------------------------------------------------------ arrastar */
  _grab(ev) {
    if (ev.button || !lequeOn() || streamOn()) return;
    const bar = ev.target.closest?.('.mv-barra');
    if (bar) return ev.target.closest('button') ? undefined : this._dragBar(ev, bar);
    const frame = ev.target.closest?.('.mv-m');
    if (frame) return this._start(ev, frame.dataset.key, frame);
    for (const [key, p] of WINDOWS) {
      const el = ev.target.closest?.(p.sel);
      if (!el || ev.target.closest(BUSY)) continue;
      const seen = el.getBoundingClientRect();
      const zoom = el.offsetWidth ? seen.width / el.offsetWidth : 1;
      if (ev.clientX > seen.left + (el.clientLeft + el.clientWidth) * zoom) return; // barra de rolagem
      return this._start(ev, key, null);
    }
  },

  _dragBar(ev, bar) {
    const at = bar.getBoundingClientRect();
    this.follow(ev, (dx, dy) => {
      this._barAt = true;
      Object.assign(bar.style, { left: `${clamp(at.left + dx, 0, innerWidth - at.width)}px`, top: `${clamp(at.top + dy, 0, innerHeight - at.height)}px` });
    });
  },

  /** Acompanha o ponteiro até soltar. Um clique parado não conta como arrastar. */
  follow(ev, move, end = () => {}) {
    const { clientX, clientY, pointerId } = ev;
    let going = false;
    const onMove = (e) => {
      if (e.pointerId !== pointerId) return;
      const dx = e.clientX - clientX;
      const dy = e.clientY - clientY;
      if (!going && Math.hypot(dx, dy) < 4) return;
      going = true;
      e.preventDefault();
      move(dx, dy);
    };
    const stop = (e) => {
      if (e.pointerId !== pointerId) return;
      for (const [k, fn] of [['pointermove', onMove], ['pointerup', stop], ['pointercancel', stop]]) window.removeEventListener(k, fn, true);
      end(going);
    };
    for (const [k, fn] of [['pointermove', onMove], ['pointerup', stop], ['pointercancel', stop]]) window.addEventListener(k, fn, true);
  },

  /** As outras peças à vista, no lugar em que estão: a que se move não para em cima delas. */
  _others(key) {
    return Object.keys(PIECES).filter((k) => k !== key && !PIECES[k].free).map((k) => measure(k, this._now)).filter(Boolean)
      .map((p) => ({ ...p, at: { x: (this._now[p.key]?.x ?? 0) * p.k, y: (this._now[p.key]?.y ?? 0) * p.k } }));
  },

  /** Começa a arrastar. frame: a moldura do modo, ou nada quando a janela é segurada pelo fundo. */
  _start(ev, key, frame) {
    const me = measure(key, this._now);
    if (!me) return;
    const from = { x: (this._now[key]?.x ?? 0) * me.k, y: (this._now[key]?.y ?? 0) * me.k };
    const others = me.free ? [] : this._others(key);
    const fits = (at) => !others.some((o) => covers(me, o, at, o.at));
    let at = from;
    if (!frame) document.body.classList.add('osc-arrasta');
    this.follow(ev, (dx, dy) => {
      this._drag = key;
      const want = inside(me, { x: from.x + dx, y: from.y + dy });
      // encostou: desliza por um lado só
      const next = [want, { x: want.x, y: at.y }, { x: at.x, y: want.y }].find(fits);
      // a moldura segue o mouse; a peça fica no último lugar livre
      if (frame) {
        frame.classList.toggle('mv-presa', next !== want);
        this._frame(frame, shift(union(me.rects), want.x, want.y));
      }
      if (!next) return;
      at = next;
      this._put(key, { x: at.x / me.k, y: at.y / me.k });
    }, (moved) => {
      document.body.classList.remove('osc-arrasta');
      this._drag = null;
      if (moved) this._keep(key, at, me.k);
    });
  },

  _keep(key, at, k) {
    const v = { x: Math.round(at.x / k), y: Math.round(at.y / k) };
    this._save({ [key]: v.x || v.y ? v : null });
    this.apply();
  },

  /** Com a moldura em foco, as setas movem de 10 em 10. */
  _nudge(ev) {
    const key = ev.target.closest?.('.mv-m')?.dataset.key;
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[ev.key];
    if (!key || !step) return;
    ev.preventDefault();
    ev.stopPropagation();
    const me = measure(key, this._now);
    const n = this._now[key] ?? { x: 0, y: 0 };
    const at = inside(me, { x: (n.x + step[0]) * me.k, y: (n.y + step[1]) * me.k });
    if (!me.free && this._others(key).some((o) => covers(me, o, at, o.at))) return;
    this._keep(key, at, me.k);
  },

  /* ------------------------------------------------------------------ painéis soltos (movable) */
  /** Lugar guardado de um painel, em fração da tela. */
  panel: (key) => Mover.saved()[`p:${key}`] ?? null,
  keepPanel: (key, left, top) => Mover._save({ [`p:${key}`]: { x: left / innerWidth, y: top / innerHeight } }),
};

