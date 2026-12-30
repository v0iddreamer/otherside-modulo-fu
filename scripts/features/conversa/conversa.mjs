/**
 * Cena de conversa: a tela das cenas de roleplay com NPCs.
 * Todos em cena ficam em quadrados no alto, NPCs à esquerda e jogadores à direita. Só quem fala aparece grande.
 *
 * O mestre destaca o NPC que está falando; ninguém controla os jogadores, que só têm as reações.
 * Estado: configuração de mundo 'conversa' (só o mestre grava), igual para todos os computadores e para a live.
 * NPC com `oculto` fica sem quadrado para os jogadores e a live; o mestre o vê apagado e pode chamá-lo a qualquer momento.
 * `loja` é a vitrine aberta de um NPC (loja.mjs); sem loja aberta, null.
 * Reações não são gravadas: passam pelo socket ('cvreage') e somem sozinhas.
 */
import { MODULE_ID, esc, setting, streamOn, clamp } from '../../util.mjs';
import { Bus } from '../../core/bus.mjs';
import { fail, quiet } from '../../core/log.mjs';
import { activeCombat, artOf } from '../../fu.mjs';
import { Shell } from '../shell/shell.mjs';
import { Mover } from '../leque/mover.mjs';
import { Leque, toneOf } from '../leque/hud.mjs';
import { currentStyle, currentColors, tones } from '../leque/layout.mjs';
import { letters } from '../leque/styles.mjs';
import { eyesOf } from '../leque/eyes.mjs';
import { FIGURAS, figura, medida } from './figuras.mjs';
import { shade } from './sombras.mjs';
import { measure, faceOf, crop, square, lock } from './medidas.mjs';
import { treat, mix } from './cenario.mjs';
import { REACTIONS, reaction } from './reacoes.mjs';
import { prepare, adjust, npcArt, pick, VIDEO } from './preparo.mjs';
import { arrive, LATE_MS } from './imagens.mjs';
import { Falas, MAX_FALA, EFEITOS } from './falas.mjs';
import { move, enter, leave, openBar, shutBar, popIn, popOut, accent } from './movimento.mjs';
import { Loja } from './loja-tela.mjs';
import { Balcao } from './loja-mestre.mjs';
import { sfx } from '../../sfx.mjs';

const WIDE = 1920;
const LOW = 860;
const SHOW_MS = 3500;
const PAUSE_MS = 250;
/** Escala de quem fala. */
const NEAR = 2;
/** Milésimos por letra: a fala se escreve na frente de todos. */
const PACE = { '': 24, impacto: 12, revelacao: 62, sussurro: 48 };
export const FLAG_FIT = 'conversa';

const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="cv-risco" d="M4 21 20 3"/></svg>';
const BAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l1.4 13H3.6z"/><path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4"/></svg>';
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
  _shades: new Map(), // sombras prontas, por nome: { mark, url }
  _figs: new Map(),
  _reacting: new Map(),
  _last: new Map(),
  /** Ajuste em andamento nesta tela, ainda não salvo: { id, s, x, y }. */
  trial: null,
  _fitting: false,
  _writing: false,
  _raf: 0,
  _preparing: false,
  /** Quem está à frente agora: { id, node }. */
  _front: null,

  init(host) {
    const root = el('');
    root.id = 'osc-conversa';
    root.hidden = true;
    root.innerHTML = `<div class="cv-fundo"></div><div class="cv-palco"><div class="cv-cor"></div>
      <div class="cv-arte"><div class="cv-la">${'<i></i>'.repeat(5)}</div></div>
      <div class="cv-po">${Array.from({ length: 6 }, (_, i) => `<i style="left:${((i * 337 + 160) % 1900) / 19.2}%;top:${((i * 211 + 190) % 720) / 10.8}%;--t:${8 + i}s;--g:${(i * 47) % 180}deg;--s:${(0.35 + ((i * 0.26) % 0.7)).toFixed(2)};animation-delay:-${(i * 1.7).toFixed(1)}s"></i>`).join('')}</div>
      <div class="cv-veu"></div><div class="cv-gente"></div><div class="cv-pe"></div>
      <div class="cv-caixa"><div class="cv-forma"><i></i><i></i><i></i><i></i></div><div class="cv-frase"></div><div class="cv-tit"></div></div>
      <div class="cv-lado cv-npcs"></div><div class="cv-lugar"></div><div class="cv-lado cv-herois"></div><div class="cv-rod"></div></div><div class="cv-clarao"></div>`;
    host.appendChild(root);
    this.root = root;
    for (const k of ['fundo', 'palco', 'gente', 'caixa', 'frase', 'tit', 'npcs', 'lugar', 'herois', 'rod', 'clarao']) this.els[k] = root.querySelector(`.cv-${k}`);
    Loja.init(this, this.els.palco);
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
    for (const h of ['createItem', 'updateItem', 'deleteItem']) Hooks.on(h, () => this.st().loja && this.refresh());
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
    return { on: false, id: '', lugar: '', fundo: '', npcs: [], alvo: '', frase: '', efeito: '', vez: 0, loja: null, ...(s && typeof s === 'object' ? s : {}) };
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
    if (!this.gm() || this._preparing) return; // uma janela de preparo por vez
    const s = this.st();
    this._preparing = true;
    const next = await prepare(s, (cv, fundo) => this._preview(cv, fundo)).finally(() => { this._preparing = false; });
    if (!next) return;
    const was = s.npcs.find((n) => n.id === s.alvo);
    const keep = s.on && next.npcs.some((n) => n.id === s.alvo && (!n.oculto || was?.oculto)); // ocultar quem fala também o tira de cena
    await this.save({ ...next, on: true, id: s.on ? s.id : foundry.utils.randomID(), alvo: keep ? s.alvo : '', frase: keep ? s.frase : '', efeito: keep ? s.efeito : '' });
  },

  /* ------------------------------------------------------------------ cliques */
  async _click(ev) {
    const b = ev.target.closest('button');
    if (this.gm()) Leque.tools(b?.dataset.cv === 'mesa' && !Leque.toolsOpen); // clicar em qualquer outro lugar da cena guarda o menu do mestre
    if (b?.dataset.cv === 'mesa') return;
    if (!b) return;
    if (b.dataset.r) return this._react(b.dataset.r);
    if (b.dataset.lj) return Loja.clique(b.dataset.lj, b.dataset.v);
    if (b.dataset.cv) return this._do(b.dataset.cv);
    if (b.dataset.olho) return this._hide([b.dataset.olho]);
    if (b.dataset.saco) return Balcao.toggle(this, b.dataset.saco);
    if (!b.dataset.id || !this.gm()) return;
    if (this._fitting) return this._fit(b.dataset.id);
    const s = this.st();
    if (!s.npcs.some((n) => n.id === b.dataset.id)) return; // jogador não se destaca
    this._writing = false;
    return this.save({ alvo: s.alvo === b.dataset.id ? '' : b.dataset.id, frase: '', efeito: '' });
  },

  async _do(what) {
    if (!this.gm()) return;
    if (what === 'mover') return Mover.toggle();
    if (what === 'editar') return this.open();
    if (what === 'fundo') return pick(this.st().fundo, (fundo) => this.save({ fundo }).catch((err) => fail('conversa: fundo', err)));
    if (what === 'ocultar') return this._hide(this.st().npcs.map((n) => n.id));
    if (what === 'frase') return this._write(!this._writing);
    if (what === 'falas') return Falas.toggle(() => this.st(), (npc, line) => this.say(npc, line));
    if (what === 'ajustar') {
      this._fitting = !this._fitting;
      return this.refresh();
    }
    if (what === 'fim') {
      this._fitting = this._writing = false;
      return this.save({ on: false, alvo: '', frase: '', efeito: '', loja: null });
    }
  },

  /** Tira ou devolve os quadrados destes NPCs para os jogadores. Quem sai deixa de falar; quem está oculto ainda pode ser chamado por um clique. */
  _hide(ids) {
    if (!this.gm()) return;
    const s = this.st();
    const oculto = s.npcs.some((n) => ids.includes(n.id) && !n.oculto);
    const npcs = s.npcs.map((n) => (ids.includes(n.id) ? { ...n, oculto } : n));
    if (!oculto || !ids.includes(s.alvo)) return this.save({ npcs });
    this._writing = false;
    return this.save({ npcs, alvo: '', frase: '', efeito: '' });
  },

  _write(open) {
    this._writing = open;
    this.draw();
    if (open) this.els.frase.querySelector('input')?.focus();
  },
  _say(text) {
    this._writing = false;
    return this.save({ frase: text.trim().slice(0, MAX_FALA), efeito: '', vez: Date.now() }).then(() => this.refresh());
  },
  /** Fala pronta: destaca quem diz e mostra. A mesma fala de novo recolhe o texto. Sem NPC, é narração. */
  say(npc, { texto, efeito }) {
    const s = this.st();
    const alvo = npc?.id ?? '';
    if (s.frase === texto && s.alvo === alvo) return this.save({ frase: '', efeito: '' });
    this._writing = false;
    return this.save({ alvo, frase: texto.slice(0, MAX_FALA), efeito: efeito in EFEITOS ? efeito : '', vez: Date.now() });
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
    this.selo(who, reaction(kind), SHOW_MS);
    return true;
  },
  /** Um selo no canto do quadrado de alguém, que some sozinho: uma reação ou o que comprou. */
  selo(who, html, ms) {
    clearTimeout(this._reacting.get(who)?.timer);
    this._reacting.set(who, { html, at: Date.now(), timer: setTimeout(() => {
      this._reacting.delete(who);
      this.refresh();
    }, ms) });
    this.refresh();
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
    Falas.refresh();
    Balcao.recarrega();
    Shell.refresh();
    Hooks.callAll(`${MODULE_ID}.redraw`);
    Hooks.callAll(`${MODULE_ID}.conversaMudou`);
    this.refresh();
  },

  /** Mede uma imagem uma vez; quando ela chega, a cena se redesenha. undefined: a caminho; null: demorou ou falhou, e segue sendo buscada. */
  _box(src) {
    if (this._boxes.has(src)) return this._boxes.get(src);
    this._boxes.set(src, undefined);
    const stand = () => {
      if (this._boxes.get(src)) return;
      this._boxes.set(src, null);
      this.refresh();
    };
    const late = setTimeout(stand, LATE_MS);
    arrive(src, stand).then((img) => {
      this._boxes.set(src, { ...measure(img), url: img.src });
      this.refresh();
    }).catch((err) => {
      quiet('conversa: imagem', err);
      this._boxes.delete(src); // a próxima mudança na cena recomeça as tentativas
    }).finally(() => clearTimeout(late));
    return undefined;
  },

  /** A sombra de quem não tem imagem, feita no tema da mesa. Enquanto a nova não fica pronta, vale a anterior da mesma pessoa. */
  _shade(name) {
    const { style, variant } = currentStyle();
    // Pixel, Bordado e Terror trocam as cores da mesa pelas do próprio material: vale o que está na tela
    const seen = getComputedStyle(this.root);
    const hue = (name, or) => (/^#[\da-f]{6}$/i.test(seen.getPropertyValue(name).trim()) ? seen.getPropertyValue(name).trim() : or);
    const [b, p] = [hue('--lq-b', currentColors()[0]), hue('--lq-p', currentColors()[1])];
    const colors = { b, p, k: hue('--lq-k', '#0a0716'), c: style === 'pixel' ? hue('--tx', '#fdf6e6') : '#ffffff', gold: hue('--lq-moldc', '#ffe0a0') };
    if (style === 'pixel') colors.b = mix(b, hue('--ap', b), 0.5);
    const mark = [style, variant, ...Object.values(colors)].join('|');
    const had = this._shades.get(name);
    if (had?.mark === mark) return had.url;
    const now = { mark, url: had?.url };
    this._shades.set(name, now);
    arrive(`modules/${MODULE_ID}/styles/sombras/${name}.webp`)
      .then((img) => shade(style, variant, img, colors, FIGURAS[name][2]))
      .then((cv) => new Promise((done) => cv.toBlob(done)))
      .then((blob) => {
        if (this._shades.get(name) !== now) return; // o tema mudou de novo no meio do caminho
        now.url = URL.createObjectURL(blob);
        if (had?.url) setTimeout(() => URL.revokeObjectURL(had.url), 5000);
        this.refresh();
      }).catch((err) => {
        quiet('conversa: sombra', err);
        if (this._shades.get(name) === now) this._shades.delete(name);
      });
    return now.url;
  },
  /** Quem é, com a imagem certa. Quem não tem imagem, ou enquanto ela não abre, aparece como sombra. */
  _person(p) {
    const src = p.src && this._box(p.src) !== null ? p.src : '';
    if (!src) {
      const name = figura(p.figura);
      const url = this._shade(name);
      const box = medida(name);
      return { ...p, src: url, box: url && box, face: box.face, sombra: true };
    }
    const box = this._box(src);
    return { ...p, src: box?.url ?? src, box, face: box && faceOf(box, p.eyes) };
  },
  _cast(s) {
    const heroes = this.heroes().map((a) => {
      const token = npcArt(a);
      const src = token || artOf(a);
      // o olhar marcado na ficha vale para a imagem em que foi marcado
      return this._person({ id: a.id, name: a.name, src, eyes: src === artOf(a) ? eyesOf(a) : null, fit: fitOf(a), tone: toneOf(a) });
    });
    const npcs = s.npcs.map((n) => {
      const actor = game.actors.get(n.actor);
      return this._person({ ...n, src: n.img, npc: true, eyes: actor && n.img === artOf(actor) ? eyesOf(actor) : null, fit: fitOf(actor) ?? n.fit });
    });
    return { heroes, npcs };
  },

  /** Acabou de sumir: a próxima conversa começa do zero. */
  _clear() {
    if (!this._closing) return; // reabriu no meio do caminho
    this._closing = false;
    this.root.hidden = true;
    clearInterval(this._typing);
    for (const q of this._figs.values()) {
      q._olho?.remove();
      q._saco?.remove();
      q.remove();
    }
    this._figs.clear();
    this.els.gente.replaceChildren();
    this._front = this._said = null;
    this.els.caixa.hidden = true;
  },

  draw() {
    const { root, els } = this;
    const on = this.visible();
    if (!on) {
      this._fitting = this._writing = false;
      if (!root.hidden && !this._closing) {
        Falas.close();
        Balcao.close();
        this._closing = true;
        move(root, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'none' }).then(() => this._clear());
      }
      return;
    }
    this._closing = false;
    if (root.hidden) {
      root.hidden = false;
      move(root, [{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
    }
    const s = this.st();
    const { style, texture, variant } = currentStyle();
    const vars = tones();
    Object.assign(root.dataset, { lequeStyle: style, lqTx: texture, lqVar: variant ?? '', papel: this.gm() ? 'mestre' : streamOn() ? 'live' : 'jogador', ajuste: this._fitting ? '1' : '0' });
    if (root._v !== JSON.stringify(vars)) {
      root._v = JSON.stringify(vars);
      root.removeAttribute('style');
      for (const [name, v] of Object.entries(vars)) root.style.setProperty(name, v);
    }
    const width = this._stage();
    this._background(s);

    // Só quem fala aparece grande; todos em cena ficam nos quadrados do alto
    const { heroes, npcs } = this._cast(s);
    const target = npcs.find((n) => n.id === s.alvo);
    const near = Math.min(NEAR, this._height / 560);
    const face = 190 * near;
    root.classList.toggle('cv-dialogo', !!target);
    const seated = this.gm() ? npcs : npcs.filter((n) => !n.oculto);
    const size = square(width, heroes.length, seated.length);
    els.palco.style.setProperty('--q', `${size.toFixed(1)}px`);
    const seen = new Set([...seated, ...heroes].map((c, i) => this._square(c, size, c === target, i)));
    for (const [id, q] of this._figs) {
      if (seen.has(id)) continue;
      this._figs.delete(id);
      q._olho?.remove();
      q._saco?.remove();
      popOut(q).then(() => q.remove());
    }
    this._speaker(target, face, near, style);
    Loja.desenha(s, this._height, size);
    const item = this._writing ? '' : Loja.barra(s);

    const place = s.lugar || canvas?.scene?.navName || canvas?.scene?.name || '';
    if (set(els.lugar, place ? `<b>${esc(place)}</b>` : '')) if (place) shrink(els.lugar.firstChild, 400);

    const typing = this._writing && this.gm();
    // conversa falada não tem texto: a barra encolhe até virar a placa de quem fala
    const mute = !typing && !s.frase && !item;
    root.dataset.efeito = mute || typing || item ? '' : s.efeito;
    if (this._bar(!!target || !mute, target?.id ?? '')) this._words(s, target, { typing, mute, item, style, width, from: face + 70 * near });
    this._tools();
  },

  /** Abre e fecha a barra. Trocou quem fala: abre de novo, logo depois que a pessoa entra. */
  _bar(on, who) {
    const { caixa } = this.els;
    if (on) {
      const again = caixa.hidden || caixa._out || caixa._who !== who;
      caixa._out = false;
      caixa._who = who;
      caixa.hidden = false;
      if (again) {
        for (const a of caixa.getAnimations?.() ?? []) a.cancel();
        openBar(caixa, who ? 180 : 0);
      }
    } else if (!caixa.hidden && !caixa._out) {
      caixa._out = true;
      this._said = null;
      clearInterval(this._typing);
      shutBar(caixa).then(() => {
        if (caixa._out) caixa.hidden = true;
      });
    }
    return on;
  },

  /** Nome, frase e tamanho da barra. */
  _words(s, target, { typing, mute, item, style, width, from }) {
    const { caixa, tit, frase } = this.els;
    const wide = target ? width - from - 56 : Math.min(1500, width - 200);
    const role = target?.papel ? `<small>${esc(target.papel)}</small>` : '';
    const said = `${s.vez}|${target?.id ?? ''}|${s.frase}`;
    if (item) this._tapada = this._said = said; // o item cobriu a fala: ela volta inteira, sem se escrever de novo
    const words = typing ? `<input class="cv-in" maxlength="${MAX_FALA}" placeholder="Escreva e aperte Enter" value="${esc(s.frase)}">`
      : item || `${s.frase ? this._tapada === said ? `<span>${esc(s.frase)}</span>` : `<span aria-label="${esc(s.frase)}"><span></span><span class="cv-falta">${esc(s.frase)}</span></span>` : ''}${role}`;
    caixa.className = ['cv-caixa', mute && 'cv-muda', !target && 'cv-narra', !words && 'cv-so'].filter(Boolean).join(' ');
    caixa.style.left = `${(target ? from : (width - wide) / 2).toFixed(0)}px`;
    tit.hidden = !target;
    if (target && set(tit, `<b>${style === 'colagem' ? target.name.split(' ').map((w) => `<span>${letters(w)}</span>`).join(' ') : esc(target.name)}</b>`)) shrink(tit.firstChild, wide * (parseFloat(getComputedStyle(tit).getPropertyValue('--cv-nome')) || 0.7)); // cada visual diz quanto da barra o nome pode ocupar
    const fresh = !typing && !item && !!s.frase && this._said !== said;
    if (fresh) frase._h = null; // a mesma frase, dita de novo, se escreve de novo
    set(frase, words);
    // sem frase, a barra tem a largura do nome ou do título de quem fala, o que for maior; o título fica numa linha só
    let room = wide;
    if (target && mute) {
      const title = frase.querySelector('small');
      if (title) shrink(title, wide - 220);
      room = Math.max(470, tit.firstChild.offsetWidth + 230, title ? title.offsetWidth + 220 : 0);
    }
    caixa.style.width = `${room.toFixed(0)}px`;
    // frase comprida diminui a letra até caber na barra
    const fit = `${words}|${width}|${style}|${s.efeito}|${!!target}`;
    if (item) clearInterval(this._typing);
    if (typing) {
      frase.style.fontSize = '';
      frase._fit = null;
    } else if (words && frase._fit !== fit) {
      frase._fit = fit;
      frase.style.fontSize = '';
      for (let size = parseFloat(getComputedStyle(frase).fontSize); size > 22 && [...frase.children].reduce((sum, n) => sum + n.offsetHeight + 4, 0) > 152; size -= 2) frase.style.fontSize = `${size - 2}px`;
    }
    if (fresh) this._type(s, said);
    else if (mute) this._said = null;
  },

  /** A fala se escreve letra a letra. O texto inteiro já ocupa o lugar, então nada pula de linha no caminho. */
  _type(s, said) {
    this._said = said;
    clearInterval(this._typing);
    const [done, left] = this.els.frase.firstChild.children;
    const text = [...s.frase];
    const late = this._front?.id === s.alvo && performance.now() - this._front.at > 600 ? 0 : 420; // espera a pessoa entrar
    const show = (n) => {
      done.textContent = text.slice(0, n).join('');
      left.textContent = text.slice(n).join('');
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return show(text.length);
    const pace = PACE[s.efeito] ?? PACE[''];
    let start = 0;
    this._typing = setInterval(() => {
      if (!done.isConnected) return clearInterval(this._typing);
      const now = performance.now();
      if (!start) {
        start = now + late;
        return;
      }
      if (now < start) return;
      if (!done._go) {
        done._go = true;
        accent(s.efeito, { figure: this._front?.node.firstChild, bar: this.els.caixa, flash: this.els.clarao });
        if (s.efeito === 'impacto' || s.efeito === 'revelacao') sfx(s.efeito);
      }
      const n = Math.min(text.length, Math.floor((now - start) / pace) + 1);
      show(n);
      if (n === text.length) clearInterval(this._typing);
    }, 24);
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

  /** De onde vem o cenário e como o tema da mesa o pinta. Sem imagem escolhida, vale a da cena aberta; vídeo não serve. */
  _scenery(fundo) {
    const scene = canvas?.scene;
    const src = fundo || scene?.background?.src || scene?.levels?.get?.(scene.initialLevel)?.background?.src || scene?.levels?.contents?.[0]?.background?.src;
    const { style } = currentStyle();
    const vars = tones();
    const colors = { k: vars['--lq-k'] ?? '#0a0716', b: currentColors()[0], gold: vars['--lq-moldc'] ?? '#ffe0a0' };
    return { src: src && !VIDEO.test(src) ? src : `modules/${MODULE_ID}/styles/camp.png`, style, colors };
  },
  /** A prévia da janela de preparo: a imagem na hora e, em seguida, como ela fica no tema da mesa. */
  _preview(cv, fundo) {
    const { src, style, colors } = this._scenery(fundo);
    cv._src = src;
    const put = (img) => {
      if (cv._src !== src || !img) return;
      const [w, h] = [img.naturalWidth || img.width, img.naturalHeight || img.height];
      const k = Math.max(cv.width / w, cv.height / h);
      cv.getContext('2d').drawImage(img, (cv.width - w * k) / 2, (cv.height - h * k) / 2, w * k, h * k);
    };
    return arrive(src).then(async (img) => {
      put(img);
      put(await treat(style, src, img, colors));
    }).catch((err) => quiet('conversa: prévia', err));
  },

  /** A imagem aparece logo; a versão do tema entra por cima quando termina de ser pintada. */
  _background(s) {
    const { src, style, colors } = this._scenery(s.fundo);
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
    arrive(src).then(async (img) => {
      put(img);
      put(await treat(style, src, img, colors));
    }).catch((err) => {
      quiet('conversa: cenário', err);
      if (this._bg === mark) this._bg = '';
    });
  },

  /** O quadrado de uma pessoa. O nó é o mesmo enquanto ela estiver em cena. */
  _square(c, size, on, i) {
    let q = this._figs.get(c.id);
    if (!q) {
      q = el('', 'button');
      q.type = 'button';
      q.dataset.id = c.id;
      q.innerHTML = '<span class="cv-sq"><span class="cv-rosto"><img alt="" draggable="false"></span></span><b></b>';
      this._figs.set(c.id, q);
    }
    const side = c.npc ? this.els.npcs : this.els.herois;
    if (q.parentNode !== side) {
      side.append(q);
      popIn(q, 40 * i);
    }
    q.style.order = i; // quem volta à cena volta ao próprio lugar
    if (c.npc && this.gm()) this._eye(q, c, i);
    const react = this._reacting.get(c.id);
    q.className = ['cv-q', c.npc ? 'cv-npc' : 'cv-heroi', on && 'cv-on', c.oculto && 'cv-oculto', react && 'cv-reagiu'].filter(Boolean).join(' ');
    q.setAttribute('aria-label', c.oculto ? `${c.name}, oculto dos jogadores` : c.name);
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
        q._bal.innerHTML = react.html;
        q.append(q._bal);
      }
      q._at = react?.at;
    }
    return c.id;
  },
  /** Os botões do mestre no canto do quadrado: ocultar ou mostrar só este NPC, e a loja dele. */
  _eye(q, c, i) {
    if (!q._saco) {
      q._saco = Object.assign(el('cv-olho cv-saco', 'button'), { type: 'button', innerHTML: BAG });
      q._saco.dataset.saco = c.id;
      q.after(q._saco);
    }
    const shop = `Loja de ${c.name}`;
    Object.assign(q._saco, { title: shop, ariaLabel: shop });
    q._saco.style.order = i;
    q._saco.classList.toggle('is-aberta', this.st().loja?.npc === c.id);
    if (!q._olho) {
      q._olho = Object.assign(el('cv-olho', 'button'), { type: 'button', innerHTML: EYE });
      q._olho.dataset.olho = c.id;
      q.after(q._olho);
    }
    const label = `${c.oculto ? 'Mostrar' : 'Ocultar'} ${c.name}`;
    Object.assign(q._olho, { title: label, ariaLabel: label });
    q._olho.style.order = i;
    q._olho.classList.toggle('is-oculto', !!c.oculto);
  },
  _adjust(c) {
    return this.trial?.id === c.id ? this.trial : c.fit ?? {};
  },

  /** Quem fala, grande, à esquerda. Quem deixa de falar sai de cena; o próximo entra logo atrás. */
  _speaker(c, x, k, style) {
    const old = this._front;
    if (old && old.id !== c?.id) {
      this._front = null;
      leave(old.node.firstChild, style).then(() => old.node.remove());
    }
    if (!c?.box) return; // ninguém, ou a imagem ainda está sendo medida
    if (!this._front) {
      const node = el('cv-fala');
      node.innerHTML = '<div class="cv-luz"><img alt="" draggable="false"></div>';
      this.els.gente.append(node);
      this._front = { id: c.id, node, at: performance.now() };
      enter(node.firstChild, style, old ? 140 : 0);
    }
    const { node } = this._front;
    const f = lock(c.box, c.face, k, this._adjust(c));
    node.classList.toggle('cv-quadrado', !!c.box.solid);
    node.classList.toggle('cv-sombra', !!c.sombra);
    node.style.cssText = `left:${(x - 1000).toFixed(0)}px;--teto:${f.roof.toFixed(0)}px;--rosto:${f.face.toFixed(0)}px`;
    paint(node.querySelector('img'), c, `width:${f.w.toFixed(1)}px;height:${f.h.toFixed(1)}px;left:${(1000 - f.x).toFixed(1)}px;bottom:${f.b.toFixed(1)}px`);
  },

  _tools() {
    const live = streamOn();
    const b = (what, label, cls = 'cv-sec') => `<button type="button" class="${cls}" data-cv="${what}">${label}</button>`;
    const list = live || !this.me() ? '' : REACTIONS.map((r) => `<button type="button" data-r="${r.id}" title="${r.name}" aria-label="${r.name}">${reaction(r.id)}</button>`).join('');
    const html = this._fitting ? `<span>Clique no quadrado de quem você quer ajustar</span>${b('ajustar', 'CANCELAR')}`
      : this.gm() ? b('falas', 'FALAS PRONTAS') + b('frase', 'FRASE') + b('fundo', 'FUNDO') + (this.st().npcs.length ? b('ocultar', this.st().npcs.some((n) => !n.oculto) ? 'OCULTAR NPCS' : 'MOSTRAR NPCS') : '') + b('ajustar', 'AJUSTAR') + b('mover', 'MOVER') + b('editar', 'EDITAR CENA') + `<button type="button" class="cv-sec" data-cv="mesa" aria-expanded="${Leque.toolsOpen}" title="Aparência, teste, combate e ajustes">MESTRE</button>` + b('fim', 'ENCERRAR', 'cv-pri') : Loja.botao(this.st()) + list;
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
