/**
 * Cena de conversa: a tela das cenas de roleplay com NPCs. Heróis à esquerda, NPCs à direita, todos sempre em cena.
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
import { measure, faceOf, places, lock, reach } from './medidas.mjs';
import { treat, mix } from './cenario.mjs';
import { REACTIONS, reaction } from './reacoes.mjs';
import { prepare, adjust, npcArt } from './preparo.mjs';

const WIDE = 1920;
const LOW = 860;
const SHOW_MS = 3500;
const PAUSE_MS = 250;
/** Quanto quem fala é maior que uma pessoa de tamanho cheio. */
const NEAR = 1.8;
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
      <div class="cv-arte"><div class="cv-la cv-e">${'<i></i>'.repeat(5)}</div><div class="cv-la cv-d">${'<i></i>'.repeat(5)}</div></div>
      <div class="cv-po">${Array.from({ length: 12 }, (_, i) => `<i style="left:${((i * 137 + 60) % 1900) / 19.2}%;top:${((i * 211 + 90) % 720) / 10.8}%;--t:${7 + ((i * 1.3) % 6)}s;--g:${(i * 47) % 180}deg;--s:${(0.35 + ((i * 0.26) % 0.7)).toFixed(2)};animation-delay:-${(i * 1.7).toFixed(1)}s"></i>`).join('')}</div>
      <div class="cv-gente"><div class="cv-pe"></div></div><div class="cv-nomes"></div>
      <div class="cv-caixa"><i></i><i></i><i></i><i></i><div class="cv-frase"></div><div class="cv-tit"></div></div>
      <div class="cv-lugar"></div><div class="cv-rod"></div></div>`;
    host.appendChild(root);
    this.root = root;
    for (const k of ['fundo', 'palco', 'gente', 'nomes', 'caixa', 'frase', 'tit', 'lugar', 'rod']) this.els[k] = root.querySelector(`.cv-${k}`);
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
      for (const k of ['nomes', 'tit', 'lugar']) this.els[k]._h = null;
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
  /** O herói que reage por esta pessoa. O mestre reage pelo NPC em destaque. */
  me() {
    if (streamOn()) return null;
    if (game.user.isGM) return this.st().alvo || null;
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
    if (!who) {
      ui.notifications.info(game.user.isGM ? 'Clique num NPC para destacar e depois escolha a reação dele.' : 'Seu usuário não tem herói nesta conversa.');
      return;
    }
    const msg = { id: this.st().id, who, kind, u: game.user.id };
    if (this._receive(msg)) Bus.emit('cvreage', msg);
  },

  /** Mostra uma reação. Só vale a do próprio herói, ou a de um NPC vinda do mestre. */
  _receive({ id, who, kind, u }) {
    const s = this.st();
    if (!this.visible() || id !== s.id || !REACTIONS.some((r) => r.id === kind)) return false;
    const user = game.users.get(u);
    const hero = this.heroes().find((a) => a.id === who);
    const allowed = hero ? hero.testUserPermission?.(user, 'OWNER') : user?.isGM && s.npcs.some((n) => n.id === who);
    if (!user || !allowed || Date.now() - (this._last.get(who) ?? 0) < PAUSE_MS) return false;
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

    // Duas escalas: quem fala vem para a frente, grande; o resto da mesa continua na cena, atrás da caixa
    const { heroes, npcs } = this._cast(s, colors);
    const target = npcs.find((n) => n.id === s.alvo);
    const others = npcs.filter((n) => n !== target);
    const near = Math.min(NEAR, this._height / 590);
    const spot = places(width, heroes.length, others.length, target ? 285 * near : 0);
    root.classList.toggle('cv-dialogo', !!target);
    const seen = new Set();
    heroes.forEach((h, i) => seen.add(this._figure(h, spot.h[i], spot, i, heroes.length, 1 + i)));
    others.forEach((n, i) => seen.add(this._figure(n, spot.n[i], spot, i, others.length, others.length - i)));
    if (target) seen.add(this._figure(target, width - 168 * near, { step: 1e4, k: near, middle: 1e4 }, 0, 1, 12, true));
    for (const [id, fig] of this._figs) {
      if (seen.has(id)) continue;
      fig.remove();
      fig._bal?.remove();
      this._figs.delete(id);
    }

    // os nomes de todos só aparecem quando ninguém está em destaque: na fala, a tela tem um dono
    const name = (c, x) => `<span class="cv-nm" style="left:${(x - spot.step / 2).toFixed(1)}px;width:${spot.step.toFixed(1)}px${c.tone ? `;--cv-tom:${c.tone}` : ''}"><b>${esc(c.name)}</b></span>`;
    if (set(els.nomes, target ? '' : heroes.map((h, i) => name(h, spot.h[i])).join('') + others.map((n, i) => name(n, spot.n[i])).join(''))) {
      for (const t of els.nomes.querySelectorAll('b')) {
        if (shrink(t, spot.step * 0.92) >= 23) continue;
        t.textContent = t.textContent.split(' ')[0]; // cena cheia: só o primeiro nome, para continuar legível
        shrink(t, spot.step * 0.92);
      }
    }
    const place = s.lugar || canvas?.scene?.navName || canvas?.scene?.name || '';
    if (set(els.lugar, place ? `<b>${esc(place)}</b>` : '')) if (place) shrink(els.lugar.firstChild, width * 0.42);

    const typing = this._writing && this.gm();
    const words = typing ? `<input class="cv-in" maxlength="160" placeholder="Escreva e aperte Enter" value="${esc(s.frase)}">`
      : [s.frase && `<span>${esc(s.frase)}</span>`, target?.papel && `<small>${esc(target.papel)}</small>`].filter(Boolean).join('');
    // conversa falada não tem texto: a caixa encolhe até virar a placa de quem fala
    const mute = !typing && !s.frase;
    root.classList.toggle('cv-falada', mute);
    // cena cheia fica menor: o grupo sobe para o nome de quem fala não cobrir os rostos
    if (target && !mute) els.palco.style.setProperty('--cv-topo', `${(232 + Math.max(0, 0.92 - spot.k) * 210).toFixed(0)}px`);
    else els.palco.style.removeProperty('--cv-topo');
    els.caixa.hidden = !target && mute;
    els.caixa.className = ['cv-caixa', mute && 'cv-muda', !target && 'cv-narra', !words && 'cv-so'].filter(Boolean).join(' ');
    const face = width - 168 * near;
    els.caixa.style.right = target ? `${(width - face + 40 * near).toFixed(0)}px` : '';
    els.tit.hidden = !target;
    if (target && set(els.tit, `<b>${style === 'colagem' ? target.name.split(' ').map((w) => `<span>${letters(w)}</span>`).join(' ') : esc(target.name)}</b>`)) shrink(els.tit.firstChild, width * 0.42);
    // a caixa muda se ajusta ao nome
    els.caixa.style.left = target && mute ? `${Math.max(110, face - 40 * near - Math.max(560, els.tit.firstChild.offsetWidth + 190)).toFixed(0)}px` : '';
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
      for (let size = parseFloat(getComputedStyle(els.frase).fontSize); size > 22 && [...els.frase.children].reduce((sum, n) => sum + n.offsetHeight + 4, 0) > 134; size -= 2) els.frase.style.fontSize = `${size - 2}px`;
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

  _figure(c, x, spot, i, n, z, on = false) {
    let fig = this._figs.get(c.id);
    if (!fig) {
      fig = el('', 'button');
      fig.type = 'button';
      fig.dataset.id = c.id;
      fig.innerHTML = '<span class="cv-mas"><span class="cv-luz"><img alt="" draggable="false"></span></span>';
      this._figs.set(c.id, fig);
      this.els.gente.append(fig);
    }
    const react = this._reacting.get(c.id);
    fig.className = ['cv-fig', c.npc ? 'cv-npc' : 'cv-heroi', on && 'cv-fala', react && 'cv-reagiu'].filter(Boolean).join(' ');
    fig.setAttribute('aria-label', c.name);
    fig.tabIndex = this.gm() && (c.npc || this._fitting) ? 0 : -1;
    fig.hidden = !c.box; // ainda medindo
    if (!c.box) return c.id;
    const f = lock(c.box, c.face, spot.k, this.trial?.id === c.id ? this.trial : c.fit ?? {});
    const [le, ld] = reach(spot, i, n, c.npc);
    fig.style.cssText = `left:${x.toFixed(1)}px;z-index:${z};${c.tone ? `--cv-tom:${c.tone};` : ''}--le:${le.toFixed(0)}px;--ld:${ld.toFixed(0)}px;--teto:${f.roof.toFixed(0)}px;--rosto:${f.face.toFixed(0)}px`;
    const [mask, img] = [fig.firstChild, fig.querySelector('img')];
    mask.classList.toggle('cv-quadrado', !!c.box.solid);
    if (img.getAttribute('src') !== c.src) img.setAttribute('src', c.src);
    img.classList.toggle('cv-px', !!c.box.pixel);
    img.style.cssText = `width:${f.w.toFixed(1)}px;height:${f.h.toFixed(1)}px;left:${(1000 - f.x).toFixed(1)}px;bottom:${f.b.toFixed(1)}px`;
    if (fig._at !== react?.at) {
      fig._bal?.remove();
      fig._bal = null;
      if (react) {
        fig._bal = el('cv-bal');
        fig._bal.innerHTML = reaction(react.kind);
        this.els.gente.append(fig._bal);
      }
      fig._at = react?.at;
    }
    if (fig._bal) fig._bal.style.cssText = `left:${(x + 30 * spot.k).toFixed(0)}px;bottom:calc(${on ? '0px' : 'var(--cv-topo)'} + ${(f.face + f.head * 0.6).toFixed(0)}px)`;
    return c.id;
  },

  _tools() {
    const live = streamOn();
    const b = (what, label, cls = 'cv-sec') => `<button type="button" class="${cls}" data-cv="${what}">${label}</button>`;
    const list = live || (!game.user.isGM && !this.me()) ? '' : REACTIONS.map((r) => `<button type="button" data-r="${r.id}" title="${r.name}" aria-label="${r.name}">${reaction(r.id)}</button>`).join('');
    const html = this._fitting ? `<span>Clique em quem você quer ajustar</span>${b('ajustar', 'CANCELAR')}`
      : this.gm() ? b('editar', 'EDITAR CENA') + b('frase', 'FRASE') + b('ajustar', 'AJUSTAR') + list + b('fim', 'ENCERRAR', 'cv-pri') : list;
    set(this.els.rod, html);
  },
};

/** Nome comprido encolhe até caber. Devolve o tamanho da letra. */
function shrink(node, room) {
  node.style.fontSize = '';
  const size = parseFloat(getComputedStyle(node).fontSize) * clamp(room / Math.max(1, node.offsetWidth), 0.2, 1);
  node.style.fontSize = `${size.toFixed(1)}px`;
  return size;
}
