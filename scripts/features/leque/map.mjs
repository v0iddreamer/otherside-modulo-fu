/**
 * Leque · o mapa de viagem: névoa pintada e hexágonos em relevo, no material de cada estilo.
 *
 * A névoa é uma imagem pronta, refeita só quando o território descoberto muda: nada de filtro ao vivo.
 * Ela cobre inteiro todo hexágono escondido; o desenho irregular da borda só avança para dentro do que
 * o grupo já descobriu, então nunca mostra um pedaço do que falta.
 */
import { currentStyle, currentColors, tones } from './layout.mjs';

const TILE = 512;
const SHEET = 2560;
const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
export const toHex = (color) => parseInt(color.slice(1), 16);
const mixHex = (a, b, t) => [16, 8, 0].reduce((out, s) => out | (Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s), 0);

/** Sorteio repetível: a névoa não muda de desenho a cada passo do grupo. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Relevo contínuo de 0 a 1 que emenda nas bordas do ladrilho. */
function clouds(rand, cells = 4, layers = 4) {
  const grids = Array.from({ length: layers }, (_, l) => {
    const n = cells << l;
    return { n, v: Float32Array.from({ length: n * n }, rand) };
  });
  const ease = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    let sum = 0;
    let total = 0;
    grids.forEach(({ n, v }, l) => {
      const fx = (x / TILE) * n;
      const fy = (y / TILE) * n;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const at = (a, b) => v[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
      const u = ease(fx - i);
      const w = ease(fy - j);
      const k = 0.5 ** l;
      sum += k * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w);
      total += k;
    });
    return sum / total;
  };
}

function sheet(w, h = w) {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  return { cv, g: cv.getContext('2d') };
}

/** Repete o desenho nos lados que ele cruzar, para o ladrilho emendar. */
function wrapped(g, x, y, r, draw) {
  for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) {
    if (x + dx + r < 0 || x + dx - r > TILE || y + dy + r < 0 || y + dy - r > TILE) continue;
    g.save();
    g.translate(x + dx, y + dy);
    draw(g);
    g.restore();
  }
}

/* ------------------------------------------------------------------ material de cada estilo */
/** Beirada clara da névoa em cada variação; as que não estão aqui usam a moldura da paleta. */
const RIM = {
  janela: 0xffffff, lamina: 0xffffff, manga: 0xffffff, aco: 0xc6ccdb,
  creme: 0xf3e9d2, caderno: 0xf6f8f6, jornal: 0xf0ede5, kraft: 0xcda673, papelpreto: 0x8a81a6,
};
/** dark e light: os dois tons da névoa; rim: a luz do mapa na beirada. A Tinta de OtherSide tem tons próprios. */
function fogTone({ style, variant, base, support, frame }) {
  const night = (a, b) => ({ dark: mixHex(base, 0x070512, a), light: mixHex(base, 0x17123a, b) });
  const shades = {
    pinceladas: night(0.93, 0.76),
    pixel: frame ? night(0.88, 0.64) : { dark: 0x0b0b2a, light: 0x262659 },
    olhar: frame ? night(0.95, 0.8) : { dark: 0x08060f, light: 0x211b33 },
    colagem: frame ? { dark: mixHex(base, 0x221d2e, 0.86), light: mixHex(base, 0x4a4360, 0.8) } : { dark: 0x2a2438, light: 0x443c58 },
    bordado: { dark: 0x222d50, light: 0x2c3a63 },
    constelacao: frame ? night(0.86, 0.5) : { dark: 0x080d30, light: 0x1c2768 },
  }[style];
  if (variant === 'eclipse') Object.assign(shades, { dark: 0x060509, light: 0x1d1822 });
  if (variant === 'carta') Object.assign(shades, { dark: 0x3a2716, light: 0x614428 });
  if (variant === 'vila') Object.assign(shades, { dark: 0x46606f, light: 0x8fa5b1, plain: true });
  if (variant === 'estacao') Object.assign(shades, { dark: 0x070d10, light: 0x16282d });
  if (variant === 'veu') Object.assign(shades, { dark: 0x0a1630, light: 0x2c4470 });
  const line = ['portatil', 'terminal', 'raio', 'aurora'].includes(variant) ? support : null;
  const rim = style === 'pinceladas' ? 0xaeb8ff : RIM[variant] ?? line ?? frame ?? (style === 'pixel' ? 0xff9c86 : 0xffe0a0);
  return { ...shades, rim };
}

/** Traço que só uma variação tem, por cima do material do estilo. */
const EXTRA = {
  terminal(g, tone) {
    g.globalAlpha = 0.16;
    g.fillStyle = css(tone.rim);
    for (let y = 0; y < TILE; y += 8) g.fillRect(0, y, TILE, 2);
  },
  portatil(g) {
    g.globalAlpha = 0.45;
    g.fillStyle = '#000';
    for (let n = 0; n < TILE; n += 8) {
      g.fillRect(n, 0, 1.5, TILE);
      g.fillRect(0, n, TILE, 1.5);
    }
  },
  aco(g) {
    g.globalAlpha = 0.09;
    g.fillStyle = '#fff';
    for (let x = 0; x < TILE; x += 4) g.fillRect(x, 0, (x * 7) % 3 ? 1 : 2, TILE);
  },
  raio(g, tone) {
    g.globalAlpha = 0.2;
    g.strokeStyle = css(tone.rim);
    g.lineWidth = 2;
    for (let x = -TILE; x < TILE; x += 64) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + TILE, TILE);
      g.stroke();
    }
  },
  aurora(g, tone) {
    for (let x = 0; x < TILE; x++) {
      g.globalAlpha = Math.max(0, Math.sin((x / TILE) * Math.PI * 4)) ** 2 * 0.2;
      g.fillStyle = css(tone.rim);
      g.fillRect(x, 0, 1, TILE);
    }
  },
};

const PAINT = {
  pinceladas(g, tone, rand) {
    const relief = clouds(rand);
    g.lineCap = 'round';
    for (let n = 0; n < 1500; n++) {
      const [x, y] = [rand() * TILE, rand() * TILE];
      const v = Math.min(1, Math.max(0, (relief(x, y) - 0.3) * 2.4 + (rand() - 0.5) * 0.35));
      const turn = Math.sin((x / TILE) * Math.PI * 2) * 0.7 + Math.cos((y / TILE) * Math.PI * 2) * 0.6;
      const long = 26 + rand() * 60;
      wrapped(g, x, y, long, (c) => {
        c.rotate(turn);
        c.strokeStyle = css(mixHex(tone.dark, tone.light, v));
        c.globalAlpha = 0.5;
        // cerdas: três riscos finos e um largo fazem a pincelada
        for (const [dy, w] of [[0, 9], [-5, 2.5], [4, 2], [7, 1.2]]) {
          c.lineWidth = w * (0.6 + rand() * 0.8);
          c.beginPath();
          c.moveTo(-long / 2, dy);
          c.quadraticCurveTo(0, dy - 9, long / 2, dy + 3);
          c.stroke();
        }
      });
    }
  },
  pixel(g, tone, rand) {
    const relief = clouds(rand, 4, 3);
    const px = 8;
    for (let y = 0; y < TILE; y += px) for (let x = 0; x < TILE; x += px) {
      const dither = ((x / px + y / px) % 2) * 0.09;
      const step = Math.min(3, Math.max(0, Math.floor((relief(x, y) - 0.3 + dither) * 9)));
      g.fillStyle = css(mixHex(tone.dark, tone.light, step / 3));
      g.fillRect(x, y, px, px);
    }
  },
  olhar(g, tone, rand) {
    const relief = clouds(rand, 3, 2);
    g.fillStyle = css(tone.light);
    const gap = 16;
    for (let y = 0; y < TILE; y += gap / 2) for (let x = (y / (gap / 2)) % 2 ? gap / 2 : 0; x < TILE; x += gap) {
      const r = Math.max(0, relief(x, y) - 0.32) * 17;
      if (r > 0.6) wrapped(g, x, y, r, (c) => { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); });
    }
  },
  colagem(g, tone, rand) {
    // papel amassado: dobras claras de um lado e escuras do outro
    for (let n = 0; n < 70; n++) {
      const [x, y, r, a] = [rand() * TILE, rand() * TILE, 50 + rand() * 120, rand() * 7];
      wrapped(g, x, y, r, (c) => {
        c.rotate(a);
        const fold = c.createLinearGradient(0, -r * 0.4, 0, r * 0.4);
        fold.addColorStop(0, `${css(tone.light)}00`);
        fold.addColorStop(0.49, css(tone.light));
        fold.addColorStop(0.51, css(tone.dark));
        fold.addColorStop(1, `${css(tone.dark)}00`);
        c.globalAlpha = 0.5;
        c.fillStyle = fold;
        c.beginPath();
        c.moveTo(-r, 0);
        c.lineTo(0, -r * 0.4);
        c.lineTo(r, 0);
        c.lineTo(0, r * 0.4);
        c.fill();
      });
    }
  },
  /** Trama do tecido: fio de cima e fio de baixo alternados. */
  bordado(g, tone, rand) {
    for (let y = 0; y < TILE; y += 4) for (let x = 0; x < TILE; x += 4) {
      const over = ((x + y) / 4) % 2;
      g.fillStyle = css(mixHex(tone.dark, tone.light, Math.min(1, (over ? 0.75 : 0.35) + rand() * 0.25)));
      g.fillRect(x, y, 4, 4);
    }
  },
  constelacao(g, tone, rand) {
    const relief = clouds(rand, 3, 4);
    for (let y = 0; y < TILE; y += 4) for (let x = 0; x < TILE; x += 4) {
      g.fillStyle = css(mixHex(tone.dark, tone.light, Math.min(1, Math.max(0, (relief(x, y) - 0.32) * 2.4))));
      g.fillRect(x, y, 4, 4);
    }
    if (tone.plain) return;
    const star = (x, y, r, a) => wrapped(g, x, y, r * 5, (c) => {
      c.globalAlpha = a;
      c.fillStyle = '#fff3d0';
      c.beginPath();
      for (let k = 0; k < 8; k++) c.lineTo(Math.cos((k * Math.PI) / 4) * (k % 2 ? r * 0.4 : r * 2.2), Math.sin((k * Math.PI) / 4) * (k % 2 ? r * 0.4 : r * 2.2));
      c.fill();
    });
    for (let n = 0; n < 150; n++) star(rand() * TILE, rand() * TILE, 0.7 + rand() * 1.1, 0.3 + rand() * 0.5);
    // três constelações inteiras dentro do ladrilho
    g.strokeStyle = '#ffe0a0';
    for (const [cx, cy] of [[130, 130], [370, 210], [190, 390]]) {
      const pts = Array.from({ length: 5 }, (_, k) => [cx + (k - 2) * 34, cy + (rand() - 0.5) * 100]);
      g.globalAlpha = 0.28;
      g.lineWidth = 1.5;
      g.beginPath();
      for (const p of pts) g.lineTo(...p);
      g.stroke();
      for (const p of pts) star(...p, 2.6, 0.85);
    }
  },
};

const tiles = new Map();
function tile(look) {
  const { style, variant, mark: key } = look;
  if (!tiles.has(key)) {
    const tone = fogTone(look);
    const { cv, g } = sheet(TILE);
    g.fillStyle = css(tone.dark);
    g.fillRect(0, 0, TILE, TILE);
    PAINT[style](g, tone, seeded(7));
    if (EXTRA[variant]) {
      g.globalAlpha = 1;
      EXTRA[variant](g, tone);
    }
    tiles.set(key, { cv, tone });
  }
  return tiles.get(key);
}

/** Véu claro que passa devagar por cima do que está escondido. */
let veil = null;
export function veilTexture() {
  if (veil?.baseTexture) return veil;
  const { cv, g } = sheet(TILE);
  const relief = clouds(seeded(21), 3, 4);
  const img = g.createImageData(TILE, TILE);
  for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i += 4) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.max(0, relief(x, y) - 0.46) * 620;
  }
  g.putImageData(img, 0, 0);
  veil = PIXI.Texture.from(cv);
  return veil;
}

/* ------------------------------------------------------------------ a névoa */
/** Lados do território descoberto que dão para a névoa. polys: hexágonos inteiros, como listas de x e y. */
export function frontier(polys) {
  const sides = new Map();
  for (const p of polys) {
    const n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = [p[i * 2], p[i * 2 + 1]];
      const [bx, by] = [p[((i + 1) % n) * 2], p[((i + 1) % n) * 2 + 1]];
      const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
      const key = `${Math.round(mx / 4)},${Math.round(my / 4)}`;
      if (sides.has(key)) sides.delete(key);
      else {
        let [cx, cy] = [0, 0];
        for (let k = 0; k < n; k++) {
          cx += p[k * 2] / n;
          cy += p[k * 2 + 1] / n;
        }
        const far = Math.hypot(cx - mx, cy - my) || 1;
        sides.set(key, { ax, ay, bx, by, nx: (cx - mx) / far, ny: (cy - my) / far, seed: Math.round(mx) * 7919 + Math.round(my) });
      }
    }
  }
  return [...sides.values()];
}

/** Como a névoa avança sobre um lado descoberto. t anda no lado, o tamanho vem do hexágono. */
const SPILL = {
  pinceladas(g, s, rand, size) {
    g.lineCap = 'round';
    for (let n = 0; n < 18; n++) {
      const t = 0.12 + rand() * 0.76;
      const long = size * (0.06 + rand() * 0.1);
      const x = s.ax + (s.bx - s.ax) * t + s.nx * size * rand() * 0.09;
      const y = s.ay + (s.by - s.ay) * t + s.ny * size * rand() * 0.09;
      const a = Math.atan2(s.by - s.ay, s.bx - s.ax) + (rand() - 0.5) * 0.35;
      g.lineWidth = size * (0.02 + rand() * 0.07);
      g.beginPath();
      g.moveTo(x - Math.cos(a) * long, y - Math.sin(a) * long);
      g.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
      g.stroke();
    }
  },
  pixel(g, s, rand, size) {
    const px = size / 14;
    for (let n = 0; n < 34; n++) {
      const t = rand();
      const deep = rand() ** 2 * size * 0.2;
      g.fillRect(Math.floor((s.ax + (s.bx - s.ax) * t + s.nx * deep) / px) * px, Math.floor((s.ay + (s.by - s.ay) * t + s.ny * deep) / px) * px, px, px);
    }
  },
  olhar(g, s, rand, size) {
    for (let n = 0; n < 7; n++) {
      const t = rand();
      const w = 0.05 + rand() * 0.1;
      const deep = size * (0.05 + rand() * 0.16);
      const at = (k, d) => [s.ax + (s.bx - s.ax) * k + s.nx * d, s.ay + (s.by - s.ay) * k + s.ny * d];
      g.beginPath();
      g.moveTo(...at(t - w, -2));
      g.lineTo(...at(t + w, -2));
      g.lineTo(...at(t + w * 1.8, deep));
      g.fill();
    }
  },
  colagem(g, s, rand, size) {
    g.beginPath();
    g.moveTo(s.ax - s.nx * 4, s.ay - s.ny * 4);
    for (let k = 0; k <= 12; k++) {
      const deep = size * (0.03 + rand() * 0.055);
      g.lineTo(s.ax + ((s.bx - s.ax) * k) / 12 + s.nx * deep, s.ay + ((s.by - s.ay) * k) / 12 + s.ny * deep);
    }
    g.lineTo(s.bx - s.nx * 4, s.by - s.ny * 4);
    g.fill();
  },
  /** Beirada cortada à tesoura, com fios soltos. */
  bordado(g, s, rand, size) {
    for (let n = 0; n < 46; n++) {
      const t = rand();
      const w = size * 0.012;
      const deep = size * (0.02 + rand() * 0.06);
      const [x, y] = [s.ax + (s.bx - s.ax) * t, s.ay + (s.by - s.ay) * t];
      g.beginPath();
      g.moveTo(x - s.nx * 4, y - s.ny * 4);
      g.lineTo(x + s.nx * deep, y + s.ny * deep);
      g.lineWidth = w;
      g.stroke();
    }
  },
  constelacao(g, s, rand, size) {
    for (let n = 0; n < 9; n++) {
      const t = rand();
      const r = size * (0.05 + rand() * 0.1);
      g.beginPath();
      g.arc(s.ax + (s.bx - s.ax) * t, s.ay + (s.by - s.ay) * t, r, 0, 7);
      g.fill();
    }
  },
};

/** Desenha a névoa inteira numa imagem. hidden e shown: hexágonos; area: { x, y, width, height } da cena. */
export function fogSheet({ hidden, shown, area, size, look }) {
  const { style } = look;
  const k = Math.min(1, SHEET / Math.max(area.width, area.height));
  const { cv, g } = sheet(Math.max(1, Math.round(area.width * k)), Math.max(1, Math.round(area.height * k)));
  const { cv: paint, tone } = tile(look);
  const sides = frontier(shown);
  const world = (c) => c.setTransform(k, 0, 0, k, -area.x * k, -area.y * k);
  // 1. a forma: o que está escondido, com a beirada avançando para dentro do descoberto
  world(g);
  g.fillStyle = g.strokeStyle = '#000';
  for (const p of hidden) {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.fill();
  }
  for (const s of sides) SPILL[style](g, s, seeded(s.seed), size);
  // 2. o material
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-in';
  const fill = g.createPattern(paint, 'repeat');
  fill.setTransform(new DOMMatrix().scale(Math.max(0.35, (size * k) / 110)));
  g.fillStyle = fill;
  g.fillRect(0, 0, cv.width, cv.height);
  // 3. a luz do mapa bate na beirada
  g.globalCompositeOperation = 'source-atop';
  world(g);
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = css(tone.rim);
  const rims = style === 'colagem' ? [[0.23, 0.95]] : style === 'pixel' ? [[0.4, 0.07], [0.16, 0.2]] : Array.from({ length: 16 }, (_, i) => [0.95 - i * 0.056, 0.012 + i * 0.0016]);
  for (const [w, a] of rims) {
    g.globalAlpha = a;
    g.lineWidth = size * w;
    g.beginPath();
    for (const s of sides) {
      const out = style === 'colagem' ? size * 0.05 : 0;
      g.moveTo(s.ax + s.nx * out, s.ay + s.ny * out);
      g.lineTo(s.bx + s.nx * out, s.by + s.ny * out);
    }
    g.stroke();
  }
  // 4. sombra da névoa sobre o mapa: o território fica fundo, como recortado
  const { cv: done, g: d } = sheet(cv.width, cv.height);
  d.shadowColor = 'rgba(6,4,20,.75)';
  d.shadowBlur = size * k * 0.16;
  d.shadowOffsetY = size * k * 0.05;
  d.drawImage(cv, 0, 0);
  d.shadowColor = 'transparent';
  d.drawImage(cv, 0, 0);
  return done;
}

/* ------------------------------------------------------------------ hexágonos */
/** Luz em cima e sombra embaixo de cada casa: ela ganha corpo sem cobrir a arte do mapa. */
export function reliefHex(g, poly, size) {
  const n = poly.length / 2;
  const cy = poly.reduce((s, v, i) => (i % 2 ? s + v / n : s), 0);
  const at = (i) => [poly[(i % n) * 2], poly[(i % n) * 2 + 1]];
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i), at(i + 1)];
    const high = (a[1] + b[1]) / 2 - cy;
    if (Math.abs(high) < size * 0.05) continue; // lado em pé não pega luz nem sombra
    g.lineStyle({ width: size * 0.028, color: high < 0 ? 0xffffff : 0x140a2a, alpha: high < 0 ? 0.42 : 0.4, cap: 'round' });
    g.moveTo(...a).lineTo(...b);
  }
}

/** Trilha tracejada com um ponto em cada parada. runs: trechos seguidos de { x, y }. */
export function drawTrail(g, runs, size, color) {
  const w = size * 0.055;
  for (const pts of runs) {
    // curva que passa por todas as paradas (Catmull-Rom)
    const line = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [p, a, b, c] = [pts[i - 2] ?? pts[i - 1], pts[i - 1], pts[i], pts[i + 1] ?? pts[i]];
      const along = (k, t) => a[k] + 0.5 * t * (b[k] - p[k] + t * (2 * p[k] - 5 * a[k] + 4 * b[k] - c[k] + t * (3 * (a[k] - b[k]) + c[k] - p[k])));
      for (let t = 0.04; t <= 1.0001; t += 0.04) line.push({ x: along('x', t), y: along('y', t) });
    }
    for (const [width, tint, extra] of [[w * 2, 0x0a0716, w * 0.5], [w, color, 0]]) {
      g.lineStyle({ width, color: tint, alpha: 1, cap: 'round', join: 'round' });
      let run = 0;
      let on = false;
      const [dash, gap] = [size * 0.17, size * 0.13];
      for (let i = 1; i < line.length; i++) {
        const draw = run % (dash + gap) < dash;
        if (draw && !on) g.moveTo(line[i - 1].x, line[i - 1].y);
        if (draw) g.lineTo(line[i].x, line[i].y);
        on = draw;
        run += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y);
      }
      g.lineStyle(0);
      for (const p of pts) g.beginFill(tint).drawCircle(p.x, p.y, w * 1.15 + extra).endFill();
    }
  }
}

let light = null;
/** Clarão redondo em volta do grupo, como uma lanterna. */
export function lightTexture() {
  if (light?.baseTexture) return light;
  const { cv, g } = sheet(256);
  const glow = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.45, 'rgba(255,255,255,.45)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 256, 256);
  light = PIXI.Texture.from(cv);
  return light;
}

/** Estilo e cores do mapa agora. mark identifica a combinação, para saber quando refazer a névoa. */
export function mapLook() {
  const { style, variant } = currentStyle();
  const [base, accent, support] = currentColors().map(toHex);
  const own = tones()['--lq-moldp'];
  const frame = own ? toHex(own) : null;
  return { style, variant, base, accent, support, frame, mark: [style, variant, base, support, frame].join('|') };
}
