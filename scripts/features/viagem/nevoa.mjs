/**
 * Névoa de guerra do mapa de viagem.
 *
 * Regra do Luan: é uma névoa, não um campo texturizado. Escura e calma, com manchas grandes que não se repetem, rala
 * perto do que já foi descoberto. O tema muda só a cor e o jeito como a borda se desfaz.
 *
 * O desenho é sorteado com semente fixa: todos os computadores pintam a mesma névoa. A folha de cor é pintada uma vez;
 * quando o mapa abre, só o recorte e a claridade da beirada são refeitos. Nada de filtro nem de animação do desenho:
 * a troca é uma passagem de opacidade, feita em mapa.mjs.
 */
import { currentStyle, currentColors, tones } from '../leque/layout.mjs';
import { LARGURA } from './regras.mjs';

const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
const toHex = (color) => parseInt(color.slice(1), 16);
const mixHex = (a, b, t) => [16, 8, 0].reduce((out, s) => out | (Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s), 0);
const rgb = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/** Beirada clara da névoa em cada variação; as que não estão aqui usam a moldura da paleta. */
const RIM = {
  janela: 0xffffff, lamina: 0xffffff, manga: 0xffffff, aco: 0xc6ccdb,
  nevoa: 0xc3dfb7, serpente: 0xe0b45a, couro: 0xe7c48c, ruina: 0x8fc05a,
  creme: 0xf3e9d2, caderno: 0xf6f8f6, jornal: 0xf0ede5, kraft: 0xcda673, papelpreto: 0x8a81a6,
};
/** dark e light: os dois tons da névoa; rim: a luz do mapa na beirada. A Tinta de OtherSide tem tons próprios. */
function fogTone({ style, variant, base, support, frame }) {
  const night = (a, b) => ({ dark: mixHex(base, 0x070512, a), light: mixHex(base, 0x17123a, b) });
  const shades = {
    pinceladas: night(0.93, 0.76),
    pixel: { nevoa: { dark: 0x14292e, light: 0x27575c }, serpente: { dark: 0x0f2126, light: 0x1f474c }, couro: { dark: 0x2a1610, light: 0x5a3322 }, ruina: { dark: 0x17190f, light: 0x3c4030 } }[variant],
    olhar: frame ? night(0.95, 0.8) : { dark: 0x08060f, light: 0x211b33 },
    colagem: frame ? { dark: mixHex(base, 0x221d2e, 0.86), light: mixHex(base, 0x4a4360, 0.8) } : { dark: 0x2a2438, light: 0x443c58 },
    terror: { espirito: { dark: 0x1a1006, light: 0x4a3319 }, psi: { dark: 0x17171a, light: 0x4c4b47 }, sla: { dark: 0x0b0a08, light: 0x2c2b25 }, corpo: { dark: 0x071014, light: 0x1d3a43 } }[variant],
    bordado: { dark: 0x222d50, light: 0x2c3a63 },
    constelacao: frame ? night(0.86, 0.5) : { dark: 0x080d30, light: 0x1c2768 },
  }[style];
  if (variant === 'eclipse') Object.assign(shades, { dark: 0x060509, light: 0x1d1822 });
  if (variant === 'carta') Object.assign(shades, { dark: 0x3a2716, light: 0x614428 });
  if (variant === 'vila') Object.assign(shades, { dark: 0x46606f, light: 0x8fa5b1, plain: true });
  if (variant === 'veu') Object.assign(shades, { dark: 0x0a1630, light: 0x2c4470 });
  const line = ['raio', 'aurora'].includes(variant) ? support : null;
  const rim = style === 'pinceladas' ? 0xaeb8ff : RIM[variant] ?? line ?? frame ?? 0xffe0a0;
  return { ...shades, rim };
}

/** Estilo e cores do mapa agora. mark identifica a combinação, para saber quando refazer a névoa. */
export function mapLook() {
  const { style, variant } = currentStyle();
  const [base, accent, support] = currentColors().map(toHex);
  const own = tones()['--lq-moldp'];
  const frame = own ? toHex(own) : null;
  return { style, variant, base, accent, support, frame, mark: [style, variant, base, support, frame].join('|') };
}

/** Azul de tinta puro cansa em tela cheia: nestes dois a névoa puxa para o cinza-violeta da noite. */
const noite = (look, c) => (['pinceladas', 'constelacao'].includes(look.style) && !look.frame ? mixHex(c, 0x37335a, 0.42) : c);

/** Do fundo da névoa até a claridade da beirada: [posição, cor]. */
function escala(look) {
  const tone = fogTone(look);
  const { dark, rim } = tone;
  const light = noite(look, tone.light);
  const alto = mixHex(light, rim, look.style === 'olhar' ? 0.12 : 0.34);
  return [[0, mixHex(dark, 0x000000, 0.12)], [0.4, mixHex(dark, light, 0.78)], [0.78, mixHex(light, alto, 0.55)], [1, alto]].map(([t, c]) => [t, rgb(c)]);
}
/** A escala pronta em 256 passos. */
function tabela(stops) {
  const out = new Uint8ClampedArray(768);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const n = Math.max(1, stops.findIndex(([at]) => at >= t));
    const [[a, ca], [b, cb]] = [stops[n - 1], stops[n]];
    for (let k = 0; k < 3; k++) out[i * 3 + k] = ca[k] + ((cb[k] - ca[k]) * (t - a)) / (b - a);
  }
  return out;
}

/* ------------------------------------------------------------------ relevo */
const suave = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Sorteio repetível. */
function semente(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Relevo contínuo de 0 a 1. x e y vão de 0 a 1 (podem passar um pouco); não se repete dentro da folha. */
function relevo(seed, cells, layers, gain, alto = 1) {
  const rand = semente(seed);
  const grids = Array.from({ length: layers }, (_, l) => {
    const n = Math.ceil(cells * 2 ** l * 1.4) + 3;
    const m = Math.ceil(cells * 2 ** l * alto * 1.4) + 3;
    return { n, m, f: cells * 2 ** l, g: cells * 2 ** l * alto, w: gain ** l, v: Float32Array.from({ length: n * m }, rand) };
  });
  const total = grids.reduce((s, g) => s + g.w, 0);
  return (x, y) => {
    let sum = 0;
    for (const { n, m, f, g, w, v } of grids) {
      const fx = Math.max(0, Math.min(n - 1.01, (x + 0.2) * f));
      const fy = Math.max(0, Math.min(m - 1.01, (y + 0.2) * g));
      const i = fx | 0;
      const j = fy | 0;
      let u = fx - i;
      let t = fy - j;
      u = u * u * (3 - 2 * u);
      t = t * t * (3 - 2 * t);
      const o = j * n + i;
      sum += w * ((v[o] * (1 - u) + v[o + 1] * u) * (1 - t) + (v[o + n] * (1 - u) + v[o + n + 1] * u) * t);
    }
    return sum / total;
  };
}

const pausa = () => new Promise((done) => setTimeout(done, 0));
const folha = (w, h) => {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  return { cv, g: cv.getContext('2d', { willReadFrequently: false }) };
};

const GRADE = 480;
const RECORTE = 800;
const campos = new Map();
/** As manchas, uma vez por formato de mapa: tom de 0 a 1, o avanço da beirada e o sentido do vento. */
async function campo(alto) {
  const key = alto.toFixed(3);
  if (campos.has(key)) return campos.get(key);
  const w = GRADE;
  const h = Math.max(8, Math.round(GRADE * alto));
  const n = w * h;
  const [mx, my, vol, farrapo] = [relevo(1, 2.2, 3, 0.45), relevo(2, 2.2, 3, 0.45), relevo(3, 2.6, 5, 0.42, 1.4), relevo(9, 6, 5, 0.5, 1.2)];
  const v = new Float32Array(n);
  const avanco = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    if (y % 60 === 59) await pausa();
    for (let x = 0; x < w; x++) {
      const [a, b] = [x / w, y / w];
      const dx = mx(a, b) - 0.5;
      const dy = my(a, b) - 0.5;
      v[y * w + x] = vol(a + dx * 0.16, b + dy * 0.16);
      avanco[y * w + x] = (farrapo(a + dx * 0.12, b + dy * 0.12) - 0.5) * 1.7;
    }
  }
  const tom = new Float32Array(n);
  const giro = new Float32Array(n);
  const s = 9;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (i, j) => v[Math.max(0, Math.min(h - 1, j)) * w + Math.max(0, Math.min(w - 1, i))];
    const gx = (at(x + s, y) - at(x - s, y)) / (2 * s);
    const gy = (at(x, y + s) - at(x, y - s)) / (2 * s);
    tom[y * w + x] = Math.min(1, Math.max(0, 0.12 + 0.4 * suave(0.32, 0.68, v[y * w + x]) + Math.max(-0.1, Math.min(0.1, gy * 12 + gx * 5))));
    giro[y * w + x] = Math.atan2(-gx, gy + 1e-6);
  }
  const out = { w, h, tom, avanco, giro };
  campos.set(key, out);
  return out;
}

/* ------------------------------------------------------------------ folha de cor */
/** A névoa inteira, sem buraco nenhum. Pintada uma vez por mapa e por tema. */
async function pintar(look, alto) {
  const { w, h, tom, giro } = await campo(alto);
  const cor = tabela(escala(look));
  const H = Math.round(LARGURA * alto);
  const pequena = folha(w, h);
  const img = pequena.g.createImageData(w, h);
  const pixel = look.style === 'pixel';
  const olhar = look.style === 'olhar';
  for (let i = 0; i < w * h; i++) {
    let t = tom[i];
    // Olhar: três tons de nanquim, com a passagem curta entre eles
    if (olhar) t = 0.08 + 0.13 * (suave(0.2, 0.225, t) + suave(0.3, 0.325, t) + suave(0.41, 0.435, t));
    const c = Math.min(255, Math.round(t * 255)) * 3;
    img.data.set([cor[c], cor[c + 1], cor[c + 2], 255], i * 4);
  }
  pequena.g.putImageData(img, 0, 0);
  const { cv, g } = folha(LARGURA, H);
  if (pixel) {
    // degraus de tom em blocos de 5 pontos, com a trama só na passagem de um degrau para outro
    const [pw, ph] = [Math.round(LARGURA / 5), Math.round(H / 5)];
    const bloco = folha(pw, ph);
    const px = bloco.g.createImageData(pw, ph);
    const trama = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const t = tom[Math.min(h - 1, Math.floor((y / ph) * h)) * w + Math.min(w - 1, Math.floor((x / pw) * w))];
      const d = Math.floor(t * 10 + (trama[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.22) / 10;
      const c = Math.max(0, Math.min(255, Math.round(d * 255))) * 3;
      px.data.set([cor[c], cor[c + 1], cor[c + 2], 255], (y * pw + x) * 4);
    }
    bloco.g.putImageData(px, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(bloco.cv, 0, 0, LARGURA, H);
    return cv;
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(pequena.cv, 0, 0, LARGURA, H);
  const rand = semente(5);
  const at = (x, y) => Math.max(0, Math.min(h - 1, Math.floor((y / H) * h))) * w + Math.max(0, Math.min(w - 1, Math.floor((x / LARGURA) * w)));
  if (look.style === 'pinceladas') {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    let feitas = 0;
    for (const [longa, larga, quantas] of [[220, 44, 520], [145, 26, 1050], [78, 12, 640]]) for (let n = 0; n < quantas; n++) {
      if (++feitas % 260 === 0) await pausa();
      let [x, y] = [rand() * LARGURA, rand() * H];
      const c = Math.max(0, Math.min(255, Math.round((tom[at(x, y)] + (rand() - 0.5) * 0.035) * 255))) * 3;
      const tamanho = (longa * (0.6 + rand() * 0.8)) / 7;
      const linha = [];
      for (let k = 0; k < 7; k++) {
        linha.push([x, y]);
        const a = giro[at(x, y)];
        let [dx, dy] = [Math.cos(a), Math.sin(a)];
        if (dx < 0) [dx, dy] = [-dx, -dy];
        dx += 0.9;
        const m = Math.hypot(dx, dy);
        x += (dx / m) * tamanho;
        y += (dy / m) * tamanho;
      }
      // cerdas lado a lado, cada uma começa e acaba num ponto
      for (let b = 0; b < 5; b++) {
        const luz = 1 + (rand() - 0.5) * 0.05;
        g.strokeStyle = `rgb(${cor[c] * luz},${cor[c + 1] * luz},${cor[c + 2] * luz})`;
        g.lineWidth = Math.max(2, larga / 5 + 1.5);
        const off = ((b - 2) * larga) / 5;
        g.beginPath();
        for (const [px, py] of linha.slice(rand() < 0.5 ? 0 : 1, 7 - Math.floor(rand() * 3))) g.lineTo(px, py + off + (rand() - 0.5) * 2);
        g.stroke();
      }
    }
  }
  if (look.style === 'constelacao' && !fogTone(look).plain) {
    g.fillStyle = '#f0e4c2';
    for (let n = 0; n < 130; n++) {
      const [x, y] = [rand() * LARGURA, rand() * H];
      const r = 0.7 + rand() ** 4 * 2;
      g.globalAlpha = 0.35 + rand() * 0.45;
      if (tom[at(x, y)] > 0.36) continue; // só onde a noite é funda
      g.beginPath();
      if (r < 1.6) g.arc(x, y, r, 0, 7);
      else for (let k = 0; k < 8; k++) g.lineTo(x + Math.cos((k * Math.PI) / 4) * r * (k % 2 ? 0.7 : 2), y + Math.sin((k * Math.PI) / 4) * r * (k % 2 ? 0.7 : 2));
      g.fill();
    }
    g.globalAlpha = 1;
  }
  return cv;
}

/* ------------------------------------------------------------------ recorte */
/** Distância até a parte aberta, negativa dentro dela. */
function distancia(open, w, h) {
  const d = new Float32Array(w * h).fill(4000);
  const k = LARGURA / w;
  for (const [cx, cy, r] of open) for (let y = 0, i = 0; y < h; y++) {
    const dy = (y + 0.5) * k - cy;
    for (let x = 0; x < w; x++, i++) {
      const dx = (x + 0.5) * k - cx;
      const far = Math.sqrt(dx * dx + dy * dy) - r;
      if (far < d[i]) d[i] = far;
    }
  }
  return d;
}

const cerdas = new Map();
/** Desenho fino da beirada de cada tema, na resolução do recorte. */
function beirada(style, w, h) {
  const key = `${style}|${h}`;
  if (cerdas.has(key)) return cerdas.get(key);
  const out = new Float32Array(w * h);
  const r = { pinceladas: relevo(41, 5, 4, 0.6, 9), olhar: relevo(33, 34, 4, 0.5, 0.7), colagem: relevo(37, 22, 4, 0.62), bordado: relevo(20, 4, 3, 0.5) }[style];
  if (r) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) out[i] = r(x / w, (y + (style === 'pinceladas' ? x * 0.12 : 0)) / w) - 0.5;
  cerdas.set(key, out);
  return out;
}

/** Quanto cobre (0 a 1) e quanto clareia (0 a 1) em cada tema. u: distância já com os farrapos; b: desenho fino. */
const BORDA = {
  pinceladas: (u, b) => {
    const v = u + b * 135;
    return [0.42 * suave(-34, -14, v) + 0.58 * suave(8, 35, v), 0.2 * (1 - suave(-10, 130, u))];
  },
  constelacao: (u) => [suave(-40, 74, u), 0.24 * (1 - suave(0, 130, u))],
  bordado: (u, b) => {
    // três véus de tecido, cada um acaba num ponto
    const v = u + b * 60;
    let livre = 1;
    let luz = 0;
    for (const [off, op] of [[-22, 0.5], [18, 0.66], [58, 1]]) {
      livre *= 1 - suave(0, 13, v - off) * op;
      luz += Math.exp(-(((v - off - 9) / 11) ** 2)) * 0.2;
    }
    return [1 - livre, luz + 0.12 * (1 - suave(20, 130, u))];
  },
  pixel: (u, _b, p) => {
    const c = suave(-38, 72, u) + (p - 0.5) * 0.1;
    return [c > 0.7 ? 1 : c > 0.42 ? 0.78 : c > 0.17 ? 0.42 : 0, 0.22 * (1 - suave(0, 110, u))];
  },
  olhar: (u, b) => {
    const v = u + b * 90;
    return [0.45 * suave(-22, -16, v) + 0.55 * suave(13, 19, v), 0];
  },
  colagem: (u, b) => {
    // papel fino rasgado: uma tira clara de fibra antes da folha
    const v = u + b * 46;
    return [suave(-2, 1.5, v), v < 11 + b * 16 ? 1.6 : 0.1 * (1 - suave(10, 90, u))];
  },
};

/**
 * Pinta a névoa do mapa. open: aberturas [x, y, raio]; alto: altura do mapa dividida pela largura.
 * Devolve um canvas do tamanho do mapa, já recortado.
 */
export async function nevoa({ open, alto, look }) {
  const cor = await corDe(look, alto);
  const c = await campo(alto);
  const w = look.style === 'pixel' ? LARGURA / 5 : RECORTE;
  const h = Math.round(w * alto);
  const d = distancia(open, c.w, c.h);
  await pausa();
  const fino = beirada(look.style, w, h);
  const regra = BORDA[look.style] ?? BORDA.constelacao;
  const mask = folha(w, h);
  const luz = folha(w, h);
  const [mi, li] = [mask.g.createImageData(w, h), luz.g.createImageData(w, h)];
  const claro = rgb(look.style === 'colagem' ? 0xe9e2d3 : mixHex(fogTone(look).light, fogTone(look).rim, 0.42));
  const [kx, ky] = [(c.w - 1.01) / (w - 1), (c.h - 1.01) / (h - 1)];
  const trama = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0, i = 0; y < h; y++) {
    if (y % 150 === 149) await pausa();
    const fy = y * ky;
    const j = fy | 0;
    const t = fy - j;
    for (let x = 0; x < w; x++, i++) {
      const fx = x * kx;
      const o = j * c.w + (fx | 0);
      const u = fx - (fx | 0);
      const mix = (a) => (a[o] * (1 - u) + a[o + 1] * u) * (1 - t) + (a[o + c.w] * (1 - u) + a[o + c.w + 1] * u) * t;
      const far = mix(d);
      if (far > 420) { mi.data[i * 4 + 3] = 255; continue; }
      // os farrapos só valem na passagem: longe da estrada a névoa é inteira, perto do grupo o mapa é limpo
      const [cobre, brilho] = regra(far + mix(c.avanco) * 128, fino[i], trama[(y % 4) * 4 + (x % 4)] / 16);
      mi.data[i * 4 + 3] = Math.max(0, Math.min(1, far > 190 ? Math.max(cobre, suave(190, 300, far)) : cobre)) * 255;
      li.data[i * 4] = claro[0];
      li.data[i * 4 + 1] = claro[1];
      li.data[i * 4 + 2] = claro[2];
      li.data[i * 4 + 3] = Math.max(0, Math.min(1, brilho)) * 255;
    }
  }
  mask.g.putImageData(mi, 0, 0);
  luz.g.putImageData(li, 0, 0);
  const { cv, g } = folha(cor.width, cor.height);
  g.drawImage(cor, 0, 0);
  g.imageSmoothingEnabled = look.style !== 'pixel';
  g.imageSmoothingQuality = 'high';
  g.drawImage(luz.cv, 0, 0, cv.width, cv.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask.cv, 0, 0, cv.width, cv.height);
  return cv;
}

const cores = new Map();
/** Só a última folha fica na memória: trocar de tema ou de mapa pinta outra. */
function corDe(look, alto) {
  const key = `${look.mark}|${alto.toFixed(3)}`;
  if (!cores.has(key)) {
    cores.clear();
    cores.set(key, pintar(look, alto));
  }
  return cores.get(key);
}
/** Cor chapada de fundo, para o que passa da borda do mapa. */
export const corDoFundo = (look) => css(mixHex(fogTone(look).dark, fogTone(look).light, 0.25));
