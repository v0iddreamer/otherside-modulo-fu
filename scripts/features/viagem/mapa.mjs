/**
 * O mapa da jornada na tela: a imagem do mestre, a névoa, a estrada, os lugares e o grupo.
 *
 * Fica acima da cena do Foundry e abaixo do Leque. O chão (imagem, névoa e estrada) é uma peça só, movida por
 * transform; as placas ficam fora dela e só trocam de lugar. A névoa é um canvas pronto (nevoa.mjs): quando o mapa
 * abre, entra outro por cima com uma passagem de opacidade.
 *
 * Quem decide o que aparece é viagem.mjs: aqui não há regra nem gravação.
 */
import { esc, route, clamp } from '../../util.mjs';
import { quiet } from '../../core/log.mjs';
import { reduceFx } from '../../settings.mjs';
import { currentStyle, tones } from '../leque/layout.mjs';
import { Leque } from '../leque/hud.mjs';
import { arrive, LATE_MS } from '../conversa/imagens.mjs';
import { treat } from '../conversa/cenario.mjs';
import { nevoa, mapLook, corDoFundo } from './nevoa.mjs';
import { LARGURA, curva } from './regras.mjs';

const TROCA = 900;
const FOLGA = 0.22; // quanto o mapa pode passar da borda da tela, para uma ponta não ficar presa atrás dos cartões
const el = (cls, tag = 'div') => Object.assign(document.createElement(tag), { className: cls });

/* ------------------------------------------------------------------ traço */
const semente = (n) => { let a = n; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };
const dez = (list) => list.map((p) => p.map((z) => z.toFixed(1)).join(' ')).join('L');
/** Fita de largura irregular, como um traço de pincel. */
function fita(linha, w, seed) {
  if (linha.length < 2) return '';
  const r = semente(seed);
  const [a, b] = [[], []];
  let n = 1;
  linha.forEach((p, i) => {
    const m = linha[Math.min(i + 1, linha.length - 1)];
    const o = linha[Math.max(i - 1, 0)];
    const d = Math.hypot(m.x - o.x, m.y - o.y) || 1;
    const [nx, ny] = [-(m.y - o.y) / d, (m.x - o.x) / d];
    n = clamp(n + (r() - 0.5) * 0.35, 0.72, 1.25);
    const u = (w * n * Math.min(1, (i + 2) / 8, (linha.length - i + 1) / 6)) / 2;
    a.push([p.x + nx * (u + r() * 2), p.y + ny * (u + r() * 2)]);
    b.push([p.x - nx * (u + r() * 2), p.y - ny * (u + r() * 2)]);
  });
  return `M${dez([...a, ...b.reverse()])}Z`;
}
/** Mancha redonda irregular. */
function borrao({ x, y }, R, seed) {
  const r = semente(seed);
  return `M${dez(Array.from({ length: 22 }, (_, i) => { const t = (i / 22) * 6.283; const k = R * (0.86 + r() * 0.26); return [x + Math.cos(t) * k, y + Math.sin(t) * k]; }))}Z`;
}
const reta = (linha) => `M${dez(linha.map((p) => [p.x, p.y]))}`;
/** Cada tema desenha a estrada no seu material: tinta, papel, linha de costura, luz ou ponto. */
function traco(estilo, linha, w, cor, seed, fundo = false) {
  if (['pinceladas', 'olhar', 'colagem', 'terror'].includes(estilo)) return `<path d="${fita(linha, w, seed)}" fill="${cor}"/>`;
  const d = reta(estilo === 'pixel' ? linha.map((p) => ({ x: Math.round(p.x / 5) * 5, y: Math.round(p.y / 5) * 5 })) : linha);
  const pontos = !fundo && estilo === 'bordado' ? ' stroke-dasharray="15 8"' : !fundo && estilo === 'constelacao' ? ' stroke-dasharray="2 13"' : '';
  const ponta = estilo === 'pixel' ? 'butt' : 'round';
  return `<path d="${d}" fill="none" stroke="${cor}" stroke-width="${w * 0.86}" stroke-linecap="${ponta}" stroke-linejoin="${estilo === 'pixel' ? 'miter' : 'round'}"${pontos}/>`;
}

function dadoSvg(n) {
  const ang = (k, R, passo) => [Math.sin(k * passo) * R, -Math.cos(k * passo) * R];
  const O = Array.from({ length: 10 }, (_, i) => ang(i, 100, 0.6283));
  const I = Array.from({ length: 5 }, (_, i) => ang(i, 58, 1.2566));
  const P = (a) => a.map((v) => v.map((z) => z.toFixed(1)).join(' ')).join('L');
  const lados = I.map((v, i) => `<path d="M${P([v, O[(i * 2) % 10], O[(i * 2 + 1) % 10], O[(i * 2 + 2) % 10], I[(i + 1) % 5]])}Z" fill="var(--lq-b)" opacity="${[1, 0.72, 0.45, 0.55, 0.85][i]}"/>`).join('');
  return `<svg viewBox="-120 -120 240 240"><path d="M${P(O.map((v) => [v[0] * 1.15, v[1] * 1.15]))}Z" fill="#fff"/><path d="M${P(O)}Z" fill="var(--lq-k)"/>${lados}<path d="M${P(I)}Z" fill="var(--lq-p)" stroke="#0a0716" stroke-width="5" stroke-linejoin="round"/><text y="${String(n).length > 1 ? 24 : 28}" text-anchor="middle" font-size="${String(n).length > 1 ? 70 : 84}" fill="#0a0716">${esc(n)}</text></svg>`;
}

export const Mapa = {
  root: null,
  /** Vista desta tela: zoom e deslocamento. zoom 1 cobre a tela inteira. */
  vista: { zoom: 1, x: 0, y: 0 },
  _peças: new Map(),

  /** toque(ponto, evento): clique no mapa, em pontos do mapa. clique(evento): botão numa placa ou num cartão. */
  init(host, { toque, clique }) {
    const root = el('');
    root.id = 'osc-viagem';
    root.hidden = true;
    root.innerHTML = '<div class="vj-chao"><div class="vj-img"></div><div class="vj-nev"></div><svg class="vj-est" aria-hidden="true"></svg></div><div class="vj-cena"></div><div class="vj-escuro"></div><div class="vj-placas"></div><div class="vj-grupo"></div><div class="vj-dado"></div><div class="vj-quadro"></div>';
    host.prepend(root);
    this.root = root;
    this.els = Object.fromEntries(['chao', 'img', 'nev', 'est', 'cena', 'escuro', 'placas', 'grupo', 'dado', 'quadro'].map((k) => [k, root.querySelector(`.vj-${k}`)]));
    let arrasto = null;
    const pointers = root;
    pointers.addEventListener('pointerdown', (ev) => {
      if (ev.button > 1 || ev.target.closest('[data-x], button')) return;
      ev.preventDefault();
      arrasto = { x: ev.clientX, y: ev.clientY, vx: this.vista.x, vy: this.vista.y, andou: false };
      root.setPointerCapture?.(ev.pointerId);
    });
    pointers.addEventListener('pointermove', (ev) => {
      if (!arrasto) return;
      const [dx, dy] = [ev.clientX - arrasto.x, ev.clientY - arrasto.y];
      if (!arrasto.andou && Math.hypot(dx, dy) < 6) return;
      arrasto.andou = true;
      this.vista.x = arrasto.vx + dx;
      this.vista.y = arrasto.vy + dy;
      this.lugar();
    });
    const solta = (ev) => {
      const era = arrasto;
      arrasto = null;
      if (era && !era.andou && ev.type === 'pointerup') toque(this.ponto(ev.clientX, ev.clientY), ev);
    };
    pointers.addEventListener('pointerup', solta);
    pointers.addEventListener('pointercancel', solta);
    pointers.addEventListener('wheel', (ev) => {
      if (ev.target.closest('.vj-rola')) return;
      ev.preventDefault();
      this.zoom(ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY);
    }, { passive: false });
    root.addEventListener('click', (ev) => { if (ev.target.closest('[data-x]')) clique(ev); });
    root.addEventListener('keydown', (ev) => {
      if (['Enter', ' '].includes(ev.key) && ev.target.matches?.('[role=button][data-x]')) { ev.preventDefault(); clique(ev); }
    });
    window.addEventListener('resize', () => this.lugar());
  },

  /* ------------------------------------------------------------------ vista */
  medida() {
    const alto = this.alto ?? 0.5625;
    const base = Math.max(innerWidth / LARGURA, innerHeight / (LARGURA * alto));
    return { base, k: base * this.vista.zoom, alto };
  },
  /** Ponto da tela para ponto do mapa. */
  ponto(px, py) {
    if (this.x === undefined) { this.x = 0; this.y = 0; }
    const { k } = this.medida();
    return { x: Math.round((px - this.x) / k), y: Math.round((py - this.y) / k) };
  },
  zoom(vezes, px, py) {
    const antes = this.ponto(px, py);
    const minimo = Math.min(1, Math.min(innerWidth / LARGURA, innerHeight / (LARGURA * (this.alto ?? 0.5625))) / this.medida().base);
    this.vista.zoom = clamp(this.vista.zoom * vezes, minimo, 5);
    const { k, alto } = this.medida();
    this.vista.x = px - antes.x * k - (innerWidth - LARGURA * k) / 2;
    this.vista.y = py - antes.y * k - (innerHeight - LARGURA * alto * k) / 2;
    this.lugar();
  },
  /** Mapa novo: a vista volta ao começo. */
  centrar() {
    this.vista = { zoom: 1, x: 0, y: 0 };
  },
  /** Traz um ponto para a parte livre da tela, só quando ele saiu dela. */
  mostrar(p) {
    if (!p) return;
    const { k } = this.medida();
    const [x, y] = [this.x + p.x * k, this.y + p.y * k];
    // os cartões do grupo e o leque ocupam o pé da tela; em cima, só as faixas do alto
    const alto = y < innerHeight * 0.5;
    const [l, r, t, b] = [innerWidth * 0.08, innerWidth * (alto ? 0.84 : 0.66), innerHeight * 0.16, innerHeight * 0.64];
    if (x >= l && x <= r && y >= t && y <= b) return;
    this.vista.x += clamp(x, l, r) - x;
    this.vista.y += clamp(y, t, b) - y;
    this.els.chao.classList.add('vj-anda');
    setTimeout(() => this.els.chao.classList.remove('vj-anda'), 700);
    this.lugar();
    this.aoMedir?.();
  },
  /** Põe tudo no lugar. Chamado a cada arrasto: só muda transform. */
  lugar() {
    if (!this.root || this.root.hidden) return;
    const { k, alto } = this.medida();
    for (const [eixo, tela, mapa] of [['x', innerWidth, LARGURA * k], ['y', innerHeight, LARGURA * alto * k]]) {
      const sobra = Math.max(0, (mapa - tela) / 2) + tela * FOLGA;
      this.vista[eixo] = clamp(this.vista[eixo], -sobra, sobra);
      this[eixo] = (tela - mapa) / 2 + this.vista[eixo];
    }
    this.els.chao.style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px) scale(${k.toFixed(4)})`;
    const s = Leque.scale ?? innerWidth / 1920;
    for (const node of [...this.els.placas.children, this.els.grupo, this.els.dado]) {
      if (!node._p) continue;
      node.style.transform = `translate(${(this.x + node._p.x * k).toFixed(1)}px,${(this.y + node._p.y * k).toFixed(1)}px) scale(${s.toFixed(3)})`;
    }
    // o dado fica ao lado do grupo, do lado em que couber
    const d = this.els.dado._p;
    if (d) {
      const [x, y] = [this.x + d.x * k, this.y + d.y * k];
      const alto = y < innerHeight * 0.3 && x > innerWidth * 0.5 && x < innerWidth * 0.84; // à esquerda ficam as faixas do alto
      this.els.dado.classList.toggle('vj-direita', x < innerWidth * 0.2 || alto);
    }
    const q = Leque.root;
    if (q) for (const c of ['left', 'top', 'width', 'height', 'transform']) this.els.quadro.style[c] = q.style[c];
  },

  /* ------------------------------------------------------------------ desenho */
  /** Guarda o mapa quando a viagem sai da tela. */
  esconder() {
    if (this.root) this.root.hidden = true;
  },

  /** v: o que mostrar. Peça que não mudou não é tocada. */
  mostra(v) {
    if (!this.root) return;
    const volta = this.root.hidden;
    this.root.hidden = false;
    const { style, variant } = currentStyle();
    // lequeStyle e lqVar trazem o material da variação (styles/leque-menus.css) para as placas do mapa
    Object.assign(this.root.dataset, { estilo: style, variante: variant, lequeStyle: style, lqVar: variant ?? '' });
    this.root.classList.toggle('vj-mira', !!v.mira);
    this.root.classList.toggle('vj-live', !!v.live);
    this.root.classList.toggle('vj-calmo', reduceFx());
    if (this._id !== v.id) {
      this._id = v.id;
      this.centrar();
    }
    this._imagem(v.img, style).catch((err) => quiet('viagem: imagem do mapa', err));
    this._nevoa(v);
    this._estrada(v, style);
    this._placas(v.placas ?? []);
    this._grupo(v);
    this._dado(v.dado);
    this._set('quadro', v.quadro ?? '');
    this._cena(v.cena);
    this.els.escuro.style.opacity = v.escuro ? v.escuro : 0;
    this.lugar();
    this._arrumar(v);
    if (v.foco && this._foco !== v.focoId) {
      this._foco = v.focoId;
      this.mostrar(v.foco);
    }
    if (volta) this.root.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: reduceFx() ? 0 : 350 });
  },
  _set(key, html) {
    const node = this.els[key];
    if (node._h === html) return false;
    node.innerHTML = html;
    node._h = html;
    return true;
  },

  async _imagem(src, style) {
    const mark = `${src}|${style === 'pixel' ? 'pixel' : ''}`;
    if (!src || this._src === mark) return;
    this._src = mark;
    const troca = this._srcCru !== src;
    if (troca) this.els.img.replaceChildren();
    this._srcCru = src;
    const url = route(src);
    let img;
    if (/\.(webm|mp4|m4v|ogv|mov)(?:[?#]|$)/i.test(src)) {
      img = Object.assign(document.createElement('video'), { src: url, muted: true, loop: true, autoplay: true, playsInline: true });
      await new Promise((done, no) => { img.onloadedmetadata = done; img.onerror = () => no(Error('vídeo do mapa')); });
      this._medir(img.videoWidth, img.videoHeight);
    } else {
      img = await arrive(src, () => quiet('viagem: o mapa está demorando', Error(`${LATE_MS} ms`)));
      this._medir(img.naturalWidth, img.naturalHeight);
    }
    if (this._src !== mark) return;
    this.els.img.replaceChildren(img);
    // só o Pixel redesenha o mapa; nos outros temas a imagem do mestre fica como ela é
    if (style !== 'pixel' || img.tagName === 'VIDEO') return;
    const pontos = pixelar(img);
    if (pontos && this._src === mark) this.els.img.replaceChildren(pontos);
  },
  _medir(w, h) {
    const alto = w && h ? h / w : 0.5625;
    if (this.alto === alto) return;
    this.alto = alto;
    this.els.chao.style.width = `${LARGURA}px`;
    this.els.chao.style.height = `${(LARGURA * alto).toFixed(1)}px`;
    this.els.est.setAttribute('viewBox', `0 0 ${LARGURA} ${(LARGURA * alto).toFixed(1)}`);
    this._nevoaPedida = null;
    this.aoMedir?.(alto);
  },

  /** A névoa certa para o que está aberto. Pedidos seguidos valem o último. */
  _nevoa(v) {
    const look = mapLook();
    this.root.style.background = v.img ? corDoFundo(look) : 'none';
    this.root.style.setProperty('--vj-fundo', corDoFundo(look));
    this.els.chao.hidden = !v.img;
    this.els.nev.style.opacity = v.mestre ? 0.55 : 1;
    this.els.nev.hidden = !!v.semNevoa;
    const mark = `${v.id}|${look.mark}|${this.alto}|${JSON.stringify(v.open)}`;
    if (!this.alto || v.semNevoa || this._nevoaPedida === mark) return;
    const mesmo = this._nevoaTela === `${v.id}|${look.mark}`;
    if (!mesmo) {
      // antes da primeira névoa ficar pronta, o mapa não pode aparecer inteiro para os jogadores
      this.els.nev.replaceChildren(Object.assign(el('vj-tampa'), { style: `background:${corDoFundo(look)}` }));
      this._nevoaTela = `${v.id}|${look.mark}`;
    }
    this._nevoaPedida = mark;
    this._pintando = (this._pintando ?? Promise.resolve()).then(async () => {
      if (this._nevoaPedida !== mark) return;
      const cv = await nevoa({ open: v.open, alto: this.alto, look });
      if (this._nevoaPedida !== mark) return;
      const antes = [...this.els.nev.children];
      this.els.nev.append(cv);
      const dura = reduceFx() || !mesmo ? 0 : TROCA;
      if (!dura) return antes.forEach((n) => n.remove());
      cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dura, easing: 'ease-out' });
      for (const n of antes) n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dura, easing: 'ease-in', fill: 'forwards' }).finished.then(() => n.remove(), () => n.remove());
    }).catch((err) => quiet('viagem: névoa', err));
  },

  /** v.rotas: { pts, on, feito: [de, ate] em pontos do caminho, dias: [{ i, n, estado }] } */
  _estrada(v, style) {
    const claro = '#efe6cf';
    const k = 'var(--lq-k)';
    let h = '';
    (v.rotas ?? []).forEach((r, n) => {
      const seed = 11 + n * 12;
      const linha = curva(r.pts);
      if (linha.length > 1) {
        h += `<g opacity="${r.fraca ? 0.8 : 1}">${traco(style, linha, r.on ? 20 : 17, k, seed, true)}${traco(style, linha, r.on ? 11 : 7, r.on && !r.feito ? 'var(--lq-p)' : claro, seed + 7)}`;
        if (r.feito && r.feito[1] > r.feito[0]) h += traco(style, linha.slice(r.feito[0] * 20, r.feito[1] * 20 + 1), 12, 'var(--lq-p)', seed + 3);
        h += '</g>';
      }
      for (const d of r.dias ?? []) {
        const p = r.pts[d.i];
        const R = r.on ? 20 : 17;
        const cor = d.estado === 'ok' ? 'var(--lq-p)' : d.estado === 'agora' ? '#fff' : claro;
        h += marca(style, p, R, cor, seed + d.i, `${d.n}`);
      }
      if (r.rascunho) for (const p of r.pts) if (!p.d) h += `<circle cx="${p.x}" cy="${p.y}" r="7" fill="${claro}" stroke="${k}" stroke-width="4"/>`;
    });
    this._set('est', h);
  },

  _placas(list) {
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id);
      let node = this._peças.get(p.id);
      if (!node) {
        node = el('vj-pl');
        this._peças.set(p.id, node);
        this.els.placas.append(node);
      }
      const html = `<div class="vj-et ${p.cls ?? ''}"${p.x_ ? ` data-x="${esc(p.x_)}" data-v="${esc(p.v ?? '')}" role="button" tabindex="0"` : ''}${p.dica ? ` title="${esc(p.dica)}"` : ''}><b>${esc(p.t)}</b>${p.s ? `<small>${esc(p.s)}</small>` : ''}</div>`;
      if (node._h !== html) { node.innerHTML = html; node._h = html; }
      node._onde = p.onde ?? [{ x: p.x, y: p.y }];
      node._pino = !!p.pino;
      node._p ??= node._onde[0];
    }
    for (const [id, node] of this._peças) if (!seen.has(id)) { node.remove(); this._peças.delete(id); }
  },

  /**
   * Escolhe o lado (e, nos caminhos, o trecho) de cada placa, com o tamanho que ela tem neste tema: uma não cobre a
   * outra, nem o grupo, os números dos dias e o que o Leque ocupa.
   */
  _arrumar(v) {
    const { k } = this.medida();
    const s = Leque.scale ?? innerWidth / 1920;
    const tela = (p) => [this.x + p.x * k, this.y + p.y * k];
    const area = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const [W, H] = [innerWidth, innerHeight];
    // o Leque não pode ser coberto: pesa mais que a estrada e as outras placas
    const leque = [
      [0, H * 0.77, W * 0.53, H], [W * 0.29, 0, W * 0.68, H * 0.18], ...(v.mestre ? [[W * 0.6, H * 0.55, W, H], [W * 0.67, H * 0.49, W, H], [0, 0, W * 0.29, H * 0.32], [W * 0.88, 0, W, H * 0.1]] : v.live ? [] : [[W * 0.43, H * 0.52, W, H], [W * 0.77, H * 0.3, W * 0.96, H * 0.52]]),
      [-W, -H, 0, 2 * H], [W, -H, 2 * W, 2 * H], [-W, -H, 2 * W, 0],
    ];
    const cheio = [
      ...(v.rotas ?? []).flatMap((r) => (r.dias ?? []).map((d) => { const [x, y] = tela(r.pts[d.i]); return [x - 24 * k, y - 24 * k, x + 24 * k, y + 24 * k]; })),
    ];
    const nodes = [...this.els.placas.children];
    // onde já há o número de um dia, o alfinete cobriria o número
    const marcas = (v.rotas ?? []).flatMap((r) => (r.dias ?? []).map((d) => r.pts[d.i]));
    for (const n of nodes) n._pino &&= !marcas.some((m) => Math.hypot(m.x - n._onde[0].x, m.y - n._onde[0].y) < 34);
    for (const n of nodes) if (n._pino) { const [x, y] = tela(n._onde[0]); cheio.push([x - 16 * s, y - 16 * s, x + 16 * s, y + 16 * s]); }
    if (v.grupo) { const [x, y] = tela(v.grupo); cheio.push([x - 45 * s, y - 95 * s, x + 45 * s, y]); }
    const nota = v.dado && this.els.dado.querySelector('.vj-nota')?.getBoundingClientRect();
    const d10 = v.dado && this.els.dado.querySelector('.vj-d10')?.getBoundingClientRect();
    for (const r of [nota, d10]) if (r) leque.push([r.left, r.top, r.right, r.bottom]);
    const posto = new Map();
    const escolhe = (node) => {
      const et = node.firstElementChild;
      const [w, h] = [et.offsetWidth * s, et.offsetHeight * s];
      const [a, b] = [34 * s, 40 * s];
      const lados = [[-w / 2, a], [-w / 2, -a - h], [b, -h / 2], [-b - w, -h / 2], [-b, a], [b - w, a], [-b, -a - h], [b - w, -a - h]];
      const outras = [...posto].filter(([n]) => n !== node).map(([, m]) => m.c);
      let melhor = null;
      node._onde.forEach((at, i) => {
        const [x, y] = tela(at);
        lados.forEach(([dx, dy], j) => {
          const c = [x + dx, y + dy, x + dx + w, y + dy + h];
          const soma = (list) => list.reduce((n, o) => n + area(c, o), 0);
          const pena = soma(cheio) + 4 * soma(leque) + 3 * soma(outras) + (i * 60 + j * 40) * s * s;
          if (!melhor || pena < melhor.pena) melhor = { pena, c, at, dx: dx / s, dy: dy / s };
        });
      });
      posto.set(node, melhor);
    };
    // a primeira volta põe as placas uma a uma; a segunda corrige quem ficou apertado por quem veio depois
    for (let volta = 0; volta < 3; volta++) nodes.forEach(escolhe);
    for (const [node, m] of posto) {
      node._p = m.at;
      node.className = `vj-pl${node._pino ? ' vj-pino' : ''}`;
      node.firstElementChild.style.transform = `translate(${m.dx.toFixed(1)}px,${m.dy.toFixed(1)}px)`;
    }
    this.lugar();
  },

  _grupo(v) {
    const g = this.els.grupo;
    g.hidden = !v.grupo;
    if (!v.grupo) { g._p = null; return; }
    if (!g._h) {
      g._h = '1';
      g.innerHTML = `<svg viewBox="-60 -60 120 120"><path d="${borrao({ x: 0, y: 0 }, 44, 41)}" fill="#fff"/><path d="${borrao({ x: 0, y: 0 }, 36, 43)}" fill="var(--lq-p)"/><path d="M-16 18V-21l31 11-24 11v17z" fill="#0a0716"/></svg>`;
    }
    const antes = g._p;
    g._p = { x: v.grupo.x, y: v.grupo.y };
    if (antes && (antes.x !== g._p.x || antes.y !== g._p.y) && this._id === v.id && !reduceFx()) {
      g.classList.add('vj-anda');
      clearTimeout(this._andaT);
      this._andaT = setTimeout(() => g.classList.remove('vj-anda'), 1250);
    }
  },

  /** O dado do dia. d: { p, n, id, nota }. Número novo entra girando, igual para todos. */
  _dado(d) {
    const node = this.els.dado;
    node.hidden = !d;
    if (!d) { node._p = null; this._dadoId = null; return; }
    node._p = d.p;
    const html = `<div class="vj-d10">${dadoSvg(d.n)}</div>${d.t ? `<div class="vj-et vj-nota"><b>${esc(d.t)}</b>${d.s ? `<small>${esc(d.s)}</small>` : ''}</div>` : ''}`;
    if (!this._set('dado', html)) return;
    if (d.id && this._dadoId !== d.id && !reduceFx()) {
      node.querySelector('.vj-d10').animate([{ transform: 'rotate(-540deg) scale(.55)' }, { transform: 'rotate(14deg) scale(1.16)', offset: 0.82 }, { transform: 'rotate(-9deg) scale(1)' }], { duration: 850, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
    this._dadoId = d.id ?? null;
  },

  /** O lugar do encontro atrás da cena: a arena do terreno, no material do tema. */
  _cena(src) {
    const node = this.els.cena;
    const mark = src ? `${src}|${currentStyle().style}` : '';
    if (node._m === mark) return;
    node._m = mark;
    if (!src) { node.replaceChildren(); return; }
    arrive(src, () => {}).then(async (img) => {
      if (node._m !== mark) return;
      const feito = await treat(currentStyle().style, src, img, tones());
      if (node._m !== mark) return;
      node.replaceChildren(feito ?? img);
      node.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
    }).catch((err) => quiet('viagem: fundo do encontro', err));
  },
};

/** Marca de um dia: mancha de tinta, estrela, ponto de costura ou bloco, com o número dentro. */
function marca(style, p, R, cor, seed, n) {
  const texto = `<text x="${p.x}" y="${p.y + R * 0.5}" text-anchor="middle" font-size="${R * 1.5}" fill="#0a0716">${n}</text>`;
  if (style === 'pixel') {
    const b = (r, c) => { const [x, y] = [Math.round((p.x - r) / 5) * 5, Math.round((p.y - r) / 5) * 5]; const w = Math.round((r * 2) / 5) * 5; return `<path d="M${x + 5} ${y}h${w - 10}v5h5v${w - 10}h-5v5h-${w - 10}v-5h-5v-${w - 10}h5z" fill="${c}"/>`; };
    return b(R + 6, 'var(--lq-k)') + b(R + 1, cor) + texto;
  }
  if (style === 'constelacao') {
    const raio = (r) => Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * 6.283; const q = i % 4 === 0 ? r * 1.45 : i % 2 ? r * 0.98 : r * 1.04; return [p.x + Math.sin(t) * q, p.y - Math.cos(t) * q]; });
    return `<path d="M${dez(raio(R + 5))}Z" fill="var(--lq-k)"/><path d="M${dez(raio(R))}Z" fill="${cor}"/>${texto}`;
  }
  if (style === 'bordado') return `<circle cx="${p.x}" cy="${p.y}" r="${R + 5}" fill="var(--lq-k)"/><circle cx="${p.x}" cy="${p.y}" r="${R}" fill="${cor}"/><circle cx="${p.x}" cy="${p.y}" r="${R - 4}" fill="none" stroke="#0a0716" stroke-opacity=".5" stroke-width="2.500" stroke-dasharray="6 4"/>${texto}`;
  return `<path d="${borrao(p, R + 6, seed * 3)}" fill="var(--lq-k)"/><path d="${borrao(p, R, seed * 5)}" fill="${cor}"/>${texto}`;
}

/** Mapa em pontos grandes e poucos tons, para o Pixel. */
function pixelar(img) {
  try {
    const w = 640;
    const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) for (let c = 0; c < 3; c++) d.data[i + c] = Math.round(((d.data[i + c] - 128) * 1.35 + 118) / 28) * 28;
    g.putImageData(d, 0, 0);
    cv.className = 'vj-pontos';
    return cv;
  } catch (err) {
    quiet('viagem: mapa em pixel', err); // imagem de outro site que o navegador não deixa ler fica como está
    return null;
  }
}
