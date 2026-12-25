/**
 * Cena de conversa: a tela das cenas de roleplay com NPCs.
 * Todos em cena ficam em quadrados no alto, NPCs à esquerda e jogadores à direita. Só quem fala aparece grande.
 *
 * O mestre destaca o NPC que está falando; ninguém controla os jogadores, que só têm as reações.
 * Estado: configuração de mundo 'conversa' (só o mestre grava), igual para todos os computadores e para a live.
 * Reações não são gravadas: passam pelo socket ('cvreage') e somem sozinhas.
 */
import { MODULE_ID, esc, setting, streamOn, clamp } from '../../util.mjs';
import { Bus } from '../../core/bus.mjs';
import { fail, quiet } from '../../core/log.mjs';
import { activeCombat, artOf } from '../../fu.mjs';
import { loadStill } from '../../battle-floor.mjs';
import { Shell } from '../shell/shell.mjs';
import { toneOf } from '../leque/hud.mjs';
import { currentStyle, currentColors, tones } from '../leque/layout.mjs';
import { letters } from '../leque/styles.mjs';
import { eyesOf } from '../leque/eyes.mjs';
import { figura, ROSTO_FIGURA } from './figuras.mjs';
import { measure, faceOf, crop, square, lock } from './medidas.mjs';
import { treat, mix } from './cenario.mjs';
import { REACTIONS, reaction } from './reacoes.mjs';
import { prepare, adjust, npcArt } from './preparo.mjs';

const WIDE = 1920;
const LOW = 860;
const SHOW_MS = 3500;
const PAUSE_MS = 250;
/** Escala de quem fala. */
const NEAR = 1.65;
/** A caixa é desenhada grande e reduzida por igual (o mesmo valor está no CSS). */
const BOX = 0.72;
const BOX_WIDE = 1200;
export const FLAG_FIT = 'conversa';

const el = (cls, tag = 'div') => Object.assign(document.createElement(tag), { className: cls });
const set = (node, html) => {
  if (node._h === html) return false;
  node.innerHTML = html;
  node._h = html;
  return true;
};
/** Ajuste do mestre guardado na ficha. */
const fitOf = (actor) => actor?.getFlag?.(MODULE_ID, FLAG_FIT) ?? null;

export const Conversa = {
  root: null,
  /** @type {Record<string, HTMLElement>} */
  els: {},
  /** Medidas prontas: endereço da imagem → caixa, ou null se não abriu. */
  _boxes: new Map(),
  _figs: new Map(),
  _reacting: new Map(),
  _last: new Map(),
  /** Ajuste em andamento nesta tela, ainda não salvo: { id, s, x, y }. */
  trial: null,
  _fitting: false,
  _writing: false,
  _raf: 0,

  init(host) {
    const root = el('');
    root.id = 'osc-conversa';
    root.hidden = true;
    root.innerHTML = `<div class="cv-fundo"></div><div class="cv-palco"><div class="cv-cor"></div>
      <div class="cv-arte"><div class="cv-la">${'<i></i>'.repeat(5)}</div></div>
      <div class="cv-po">${Array.from({ length: 6 }, (_, i) => `<i style="left:${((i * 337 + 160) % 1900) / 19.2}%;top:${((i * 211 + 190) % 720) / 10.8}%;--t:${8 + i}s;--g:${(i * 47) % 180}deg;--s:${(0.35 + ((i * 0.26) % 0.7)).toFixed(2)};animation-delay:-${(i * 1.7).toFixed(1)}s"></i>`).join('')}</div>
      <div class="cv-gente"></div><div class="cv-pe"></div>
      <div class="cv-caixa"><div class="cv-forma"><i></i><i></i><i></i><i></i></div><div class="cv-frase"></div><div class="cv-tit"></div></div>
      <div class="cv-lado cv-npcs"></div><div class="cv-lugar"></div><div class="cv-lado cv-herois"></div><div class="cv-rod"></div></div>`;
    host.appendChild(root);
    this.root = root;
    for (const k of ['fundo', 'palco', 'gente', 'caixa', 'frase', 'tit', 'npcs', 'lugar', 'herois', 'rod']) this.els[k] = root.querySelector(`.cv-${k}`);
    root.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this._click(ev).catch((err) => fail('conversa', err));
    });
    root.addEventListener('keydown', (ev) => {
      if (!ev.target.matches?.('.cv-in')) return;
      ev.stopPropagation();
      if (ev.key === 'Enter') this._say(ev.target.value).catch((err) => fail('conversa: frase', err));
      if (ev.key === 'Escape') this._write(false);
    });
    Shell.register('conversa', {
      priority: 45,
      active: () => this.visible(),
      leque: () => {
        this.refresh();
        return { scene: 'conversa', tools: false };
      },
      strip: () => ({ label: 'CONVERSA' }),
      gm: () => ({ title: 'CONVERSA', items: [{ x: 'editar', label: 'EDITAR CENA' }, { x: 'fim', label: 'ENCERRAR CONVERSA', end: true }] }),
      onClick: (ev) => this._do(ev.target.closest('[data-x]')?.dataset.x),
    });
    Hooks.on(`${MODULE_ID}.conversa`, () => this.open().catch((err) => fail('conversa', err)));
    Bus.on('cvreage', (msg) => this._receive(msg));
    for (const h of ['updateActor', 'createActor', 'deleteActor', 'updateCombat', 'deleteCombat', `${MODULE_ID}.redraw`]) Hooks.on(h, () => this.refresh());
    window.addEventListener('resize', () => this.refresh());
    document.fonts?.addEventListener?.('loadingdone', () => {
      for (const k of ['tit', 'lugar']) this.els[k]._h = null;
      for (const q of this._figs.values()) q._n = null;
      this.els.frase._fit = null;
      this.refresh();
    });
    this.refresh();
  },

  /* ------------------------------------------------------------------ estado */
  st() {
    const s = setting('conversa');
    return { on: false, id: '', lugar: '', fundo: '', npcs: [], alvo: '', frase: '', ...(s && typeof s === 'object' ? s : {}) };
  },
  /** O combate tem a tela dele: a conversa espera acabar. */
  visible() {
    return setting('enabled') !== false && this.st().on === true && !activeCombat();
  },
  save(change) {
    if (!game.user.isGM || streamOn()) return Promise.resolve();
    return game.settings.set(MODULE_ID, 'conversa', { ...this.st(), ...change });
  },
  gm: () => game.user.isGM && !streamOn(),
  heroes: () => game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner),
  /** O herói que reage por esta pessoa. As reações são só dos jogadores. */
  me() {
    if (streamOn() || game.user.isGM) return null;
    const list = this.heroes();
    return (list.find((a) => a.id === game.user.character?.id) ?? list.find((a) => a.isOwner))?.id ?? null;
  },

  /** Prepara uma conversa nova, ou edita a que está aberta. */
  async open() {
    if (!this.gm()) return;
    const s = this.st();
    const next = await prepare(s);
    if (!next) return;
    const keep = s.on && next.npcs.some((n) => n.id === s.alvo);
    await this.save({ ...next, on: true, id: s.on ? s.id : foundry.utils.randomID(), alvo: keep ? s.alvo : '', frase: keep ? s.frase : '' });
  },

  /* ------------------------------------------------------------------ cliques */
  async _click(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.r) return this._react(b.dataset.r);
    if (b.dataset.cv) return this._do(b.dataset.cv);
    if (!b.dataset.id || !this.gm()) return;
    if (this._fitting) return this._fit(b.dataset.id);
    const s = this.st();
    if (!s.npcs.some((n) => n.id === b.dataset.id)) return; // jogador não se destaca
    this._writing = false;
    return this.save({ alvo: s.alvo === b.dataset.id ? '' : b.dataset.id, frase: '' });
  },

  async _do(what) {
    if (!this.gm()) return;
    if (what === 'editar') return this.open();
    if (what === 'frase') return this._write(!this._writing);
    if (what === 'ajustar') {
      this._fitting = !this._fitting;
      return this.refresh();
    }
    if (what === 'fim') {
      this._fitting = this._writing = false;
      return this.save({ on: false, alvo: '', frase: '' });
    }
  },

  _write(open) {
    this._writing = open;
    this.draw();
    if (open) this.els.frase.querySelector('input')?.focus();
  },
  _say(text) {
    this._writing = false;
    return this.save({ frase: text.trim().slice(0, 160) }).then(() => this.refresh());
  },

  async _fit(id) {
    this._fitting = false;
    const hero = this.heroes().find((a) => a.id === id);
    const npc = this.st().npcs.find((n) => n.id === id);
    const actor = hero ?? game.actors.get(npc?.actor);
    if (!hero && !npc) return;
    const now = { s: 1, x: 0, y: 0, ...(fitOf(actor) ?? npc?.fit) };
    const show = (v) => {
      this.trial = { id, ...v };
      this.refresh();
    };
    show(now);
    const result = await adjust(hero?.name ?? npc.name, now, show);
    try {
      if (!result) return;
      // com ficha, o ajuste fica nela e vale para as próximas conversas
      if (actor) await actor.setFlag(MODULE_ID, FLAG_FIT, result);
      else await this.save({ npcs: this.st().npcs.map((n) => (n.id === id ? { ...n, fit: result } : n)) });
    } finally {
      this.trial = null;
      this.refresh();
    }
  },

  /* ------------------------------------------------------------------ reações */
  _react(kind) {
    const who = this.me();
    if (!who) return;
    const msg = { id: this.st().id, who, kind, u: game.user.id };
    if (this._receive(msg)) Bus.emit('cvreage', msg);
  },

  /** Mostra uma reação. Só vale a de um jogador pelo próprio herói. */
  _receive({ id, who, kind, u }) {
    const s = this.st();
    if (!this.visible() || id !== s.id || !REACTIONS.some((r) => r.id === kind)) return false;
    const user = game.users.get(u);
    const hero = this.heroes().find((a) => a.id === who);
    if (!user || user.isGM || !hero?.testUserPermission?.(user, 'OWNER') || Date.now() - (this._last.get(who) ?? 0) < PAUSE_MS) return false;
    this._last.set(who, Date.now());
    clearTimeout(this._reacting.get(who)?.timer);
    this._reacting.set(who, { kind, at: Date.now(), timer: setTimeout(() => {
      this._reacting.delete(who);
      this.refresh();
    }, SHOW_MS) });
    this.refresh();
    return true;
  },

  /* ------------------------------------------------------------------ desenho */
  refresh() {
    if (this._raf || !this.root) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      try {
        this.draw();
      } catch (err) {
        fail('conversa: desenho', err);
      }
    });
  },
  /** O mestre mudou a cena: a casca troca de modo e o palco se redesenha. */
  changed() {
    Shell.refresh();
    Hooks.callAll(`${MODULE_ID}.redraw`);
    this.refresh();
  },

  /** Mede uma imagem uma vez; quando fica pronta, a cena se redesenha. */
  _box(src) {
    if (this._boxes.has(src)) return this._boxes.get(src);
    this._boxes.set(src, undefined);
    loadStill(src).then((img) => measure(img)).catch((err) => {
      quiet('conversa: imagem', err);
      return null;
    }).then((box) => {
      this._boxes.set(src, box);
      this.refresh();
    });
    return undefined;
  },

  /** Quem é, com a imagem certa. Imagem que não abre vira personagem desenhado. */
  _person(p, colors) {
    const src = p.src && this._box(p.src) !== null ? p.src : '';
    if (!src) return { ...p, src: figura(p.figura || 'guarda', colors), box: { w: 640, h: 720, x0: 0, x1: 1, y0: 0, y1: 1, top: 0.17 }, face: ROSTO_FIGURA };
    const box = this._box(src);
    return { ...p, src, box, face: box && faceOf(box, p.eyes) };
  },
  _cast(s, colors) {
    const heroes = this.heroes().map((a) => {
      const token = npcArt(a);
      const src = token || artOf(a);
      // o olhar marcado na ficha vale para a imagem em que foi marcado
      return this._person({ id: a.id, name: a.name, src, eyes: src === artOf(a) ? eyesOf(a) : null, fit: fitOf(a), tone: toneOf(a) }, colors);
    });
    const npcs = s.npcs.map((n) => {
      const actor = game.actors.get(n.actor);
      return this._person({ ...n, src: n.img, npc: true, eyes: actor && n.img === artOf(actor) ? eyesOf(actor) : null, fit: fitOf(actor) ?? n.fit }, colors);
    });
    return { heroes, npcs };
  },

  draw() {
    const { root, els } = this;
    const on = this.visible();
    if (root.hidden === on) root.hidden = !on;
    if (!on) {
      this._fitting = this._writing = false;
      return;
    }
    const s = this.st();
    const { style, texture, variant } = currentStyle();
    const [b, p] = currentColors();
    const vars = tones();
    const k = vars['--lq-k'] ?? '#0a0716';
    const colors = { b, k, p, m: mix(b, k, 0.52), c: '#ffffff' };
    Object.assign(root.dataset, { lequeStyle: style, lqTx: texture, lqVar: variant ?? '', papel: this.gm() ? 'mestre' : streamOn() ? 'live' : 'jogador', ajuste: this._fitting ? '1' : '0' });
    if (root._v !== JSON.stringify(vars)) {
      root._v = JSON.stringify(vars);
      root.removeAttribute('style');
      for (const [name, v] of Object.entries(vars)) root.style.setProperty(name, v);
    }
    const width = this._stage();
    this._background(s, style, { k, b, gold: vars['--lq-moldc'] ?? '#ffe0a0' });

    // Só quem fala aparece grande; todos em cena ficam nos quadrados do alto
    const { heroes, npcs } = this._cast(s, colors);
    const target = npcs.find((n) => n.id === s.alvo);
    const near = Math.min(NEAR, this._height / 610);
    const face = 190 * near;
    root.classList.toggle('cv-dialogo', !!target);
    const size = square(width, heroes.length, npcs.length);
    els.palco.style.setProperty('--q', `${size.toFixed(1)}px`);
    const seen = new Set([...npcs, ...heroes].map((c) => this._square(c, size, c === target)));
    for (const [id, q] of this._figs) {
      if (seen.has(id)) continue;
      q.remove();
      this._figs.delete(id);
    }
    this._speaker(target, face, near);

    const place = s.lugar || canvas?.scene?.navName || canvas?.scene?.name || '';
    if (set(els.lugar, place ? `<b>${esc(place)}</b>` : '')) if (place) shrink(els.lugar.firstChild, 400);

    const typing = this._writing && this.gm();
    const words = typing ? `<input class="cv-in" maxlength="160" placeholder="Escreva e aperte Enter" value="${esc(s.frase)}">`
      : [s.frase && `<span>${esc(s.frase)}</span>`, target?.papel && `<small>${esc(target.papel)}</small>`].filter(Boolean).join('');
    // conversa falada não tem texto: a caixa encolhe até virar a placa de quem fala
    const mute = !typing && !s.frase;
    els.caixa.hidden = !target && mute;
    els.caixa.className = ['cv-caixa', mute && 'cv-muda', !target && 'cv-narra', !words && 'cv-so'].filter(Boolean).join(' ');
    const from = face + 74 * near;
    const wide = Math.min(BOX_WIDE, width - from - 400);
    els.caixa.style.left = `${(target ? from : (width - wide) / 2).toFixed(0)}px`;
    els.tit.hidden = !target;
    if (target && set(els.tit, `<b>${style === 'colagem' ? target.name.split(' ').map((w) => `<span>${letters(w)}</span>`).join(' ') : esc(target.name)}</b>`)) shrink(els.tit.firstChild, (wide / BOX) * 0.66);
    // a caixa muda se ajusta ao nome
    els.caixa.style.width = `${(target && mute ? Math.max(470, els.tit.firstChild.offsetWidth + 230) : wide / BOX).toFixed(0)}px`;
    if (this._turn !== (target?.id ?? '')) {
      this._turn = target?.id ?? '';
      root.dataset.vez = root.dataset.vez === 'a' ? 'b' : 'a'; // a entrada de quem fala recomeça
    }
    set(els.frase, words);
    // frase comprida diminui a letra até caber na caixa
    const fit = `${words}|${width}|${style}|${!!target}`;
    if (words && !typing && els.frase._fit !== fit) {
      els.frase._fit = fit;
      els.frase.style.fontSize = '';
      for (let size = parseFloat(getComputedStyle(els.frase).fontSize); size > 22 && [...els.frase.children].reduce((sum, n) => sum + n.offsetHeight + 4, 0) > 150; size -= 2) els.frase.style.fontSize = `${size - 2}px`;
    }
    if (typing) {
      els.frase.style.fontSize = '';
      els.frase._fit = null;
    }
    this._tools();
  },

  /** O palco tem 1920 de largura e escala por igual, sempre apoiado na base e entre as barras do Foundry. */
  _stage() {
    const { l, r, t, b } = Shell.bounds;
    const w = Math.max(320, innerWidth - l - r);
    const h = Math.max(240, innerHeight - t - b);
    const k = Math.min(w / WIDE, h / LOW);
    Object.assign(this.els.palco.style, { left: `${l}px`, bottom: `${b}px`, width: `${(w / k).toFixed(1)}px`, height: `${(h / k).toFixed(1)}px`, transform: `scale(${k.toFixed(4)})` });
    this._height = h / k;
    return w / k;
  },

  /** A imagem aparece logo; a versão do tema entra por cima quando termina de ser pintada. */
  _background(s, style, colors) {
    const scene = canvas?.scene;
    const src = s.fundo || scene?.background?.src || scene?.levels?.get?.(scene.initialLevel)?.background?.src || scene?.levels?.contents?.[0]?.background?.src || `modules/${MODULE_ID}/styles/camp.png`;
    const mark = [src, style, style === 'constelacao' ? Object.values(colors).join() : ''].join('|');
    if (this._bg === mark) return;
    this._bg = mark;
    const put = (node) => {
      if (this._bg !== mark || !node) return;
      node.classList.add('cv-img');
      this.els.fundo.append(node);
      const old = [...this.els.fundo.children].slice(0, -1);
      setTimeout(() => old.forEach((n) => n !== node && n.remove()), 700);
    };
    const video = /\.(webm|mp4|m4v|ogv|mov)(?:[?#]|$)/i.test(src);
    loadStill(video ? `modules/${MODULE_ID}/styles/camp.png` : src).then(async (img) => {
      put(img);
      put(await treat(style, src, img, colors));
    }).catch((err) => quiet('conversa: cenário', err));
  },

  /** O quadrado de uma pessoa. O nó é o mesmo enquanto ela estiver em cena. */
  _square(c, size, on) {
    let q = this._figs.get(c.id);
    if (!q) {
      q = el('', 'button');
      q.type = 'button';
      q.dataset.id = c.id;
      q.innerHTML = '<span class="cv-sq"><span class="cv-rosto"><img alt="" draggable="false"></span></span><b></b>';
      this._figs.set(c.id, q);
    }
    const side = c.npc ? this.els.npcs : this.els.herois;
    if (q.parentNode !== side) side.append(q);
    const react = this._reacting.get(c.id);
    q.className = ['cv-q', c.npc ? 'cv-npc' : 'cv-heroi', on && 'cv-on', react && 'cv-reagiu'].filter(Boolean).join(' ');
    q.setAttribute('aria-label', c.name);
    q.tabIndex = this.gm() && (c.npc || this._fitting) ? 0 : -1;
    q.style.setProperty('--cv-tom', c.tone ?? 'var(--lq-p)');
    const name = q.querySelector('b');
    if (q._n !== `${c.name}|${size}`) {
      q._n = `${c.name}|${size}`;
      name.textContent = c.name;
      if (shrink(name, size + 8) < 18) {
        name.textContent = c.name.split(' ')[0]; // nome comprido: só o primeiro, para continuar legível
        shrink(name, size + 8);
      }
    }
    const img = q.querySelector('img');
    img.hidden = !c.box; // ainda medindo
    if (c.box) {
      const f = crop(c.box, c.face, size, this._adjust(c));
      paint(img, c, `width:${f.w.toFixed(1)}px;height:${f.h.toFixed(1)}px;left:${f.left.toFixed(1)}px;top:${f.top.toFixed(1)}px`);
    }
    if (q._at !== react?.at) {
      q._bal?.remove();
      q._bal = null;
      if (react) {
        q._bal = el('cv-bal', 'span');
        q._bal.innerHTML = reaction(react.kind);
        q.append(q._bal);
      }
      q._at = react?.at;
    }
    return c.id;
  },
  _adjust(c) {
    return this.trial?.id === c.id ? this.trial : c.fit ?? {};
  },

  /** Quem fala, grande, à esquerda. */
  _speaker(c, x, k) {
    const { gente } = this.els;
    if (!c?.box) {
      if (!c) gente.replaceChildren();
      return;
    }
    if (!gente.firstChild) gente.innerHTML = '<div class="cv-fala"><div class="cv-luz"><img alt="" draggable="false"></div></div>';
    const f = lock(c.box, c.face, k, this._adjust(c));
    const fig = gente.firstChild;
    fig.classList.toggle('cv-quadrado', !!c.box.solid);
    fig.style.cssText = `left:${(x - 1000).toFixed(0)}px;--teto:${f.roof.toFixed(0)}px;--rosto:${f.face.toFixed(0)}px`;
    paint(fig.querySelector('img'), c, `width:${f.w.toFixed(1)}px;height:${f.h.toFixed(1)}px;left:${(1000 - f.x).toFixed(1)}px;bottom:${f.b.toFixed(1)}px`);
  },

  _tools() {
    const live = streamOn();
    const b = (what, label, cls = 'cv-sec') => `<button type="button" class="${cls}" data-cv="${what}">${label}</button>`;
    const list = live || !this.me() ? '' : REACTIONS.map((r) => `<button type="button" data-r="${r.id}" title="${r.name}" aria-label="${r.name}">${reaction(r.id)}</button>`).join('');
    const html = this._fitting ? `<span>Clique no quadrado de quem você quer ajustar</span>${b('ajustar', 'CANCELAR')}`
      : this.gm() ? b('frase', 'FRASE') + b('ajustar', 'AJUSTAR') + b('editar', 'EDITAR CENA') + b('fim', 'ENCERRAR', 'cv-pri') : list;
    set(this.els.rod, html);
  },
};

/** Põe a imagem no lugar, sem recarregar a que já está lá. */
function paint(img, c, css) {
  if (img.getAttribute('src') !== c.src) img.setAttribute('src', c.src);
  img.classList.toggle('cv-px', !!c.box.pixel);
  img.style.cssText = css;
}

/** Nome comprido encolhe até caber. Devolve o tamanho da letra. */
function shrink(node, room) {
  node.style.fontSize = '';
  const size = parseFloat(getComputedStyle(node).fontSize) * clamp(room / Math.max(1, node.offsetWidth), 0.2, 1);
  node.style.fontSize = `${size.toFixed(1)}px`;
  return size;
}
