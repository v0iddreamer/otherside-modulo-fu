/**
 * O cenário da conversa. O tema não cola formas por cima: trata a própria imagem de fundo.
 * Feito uma vez, quando a imagem ou o tema muda, e guardado como imagem parada: não pesa durante a cena.
 * Cada tratamento trabalha em fatias curtas, para a mesa não travar enquanto pinta.
 */
const WIDE = 1920;
const TALL = 1080;
const KEEP = 4;
const SLICE = 14;
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a, b, t) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
/** Sorteio com semente: todos os computadores pintam o mesmo quadro. */
export const dice = (seed) => () => {
  seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) | 0;
  return (seed >>> 0) / 4294967296;
};
export const sheet = (w, h) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  return [c, c.getContext('2d', { willReadFrequently: true })];
};
/** A imagem cobrindo o quadro inteiro, sem deformar. */
function copy(img, w, h, filter = 'none') {
  const [c, ctx] = sheet(w, h);
  const [iw, ih] = [img.naturalWidth || img.width, img.naturalHeight || img.height];
  const k = Math.max(w / iw, h / ih) * (filter === 'none' ? 1 : 1.02);
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = filter;
  ctx.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
  ctx.filter = 'none';
  return [c, ctx, ctx.getImageData(0, 0, w, h)];
}
/** Devolve o controle ao navegador quando a fatia passa do tempo. */
export function pacer() {
  let at = performance.now();
  return async () => {
    if (performance.now() - at < SLICE) return;
    await new Promise((done) => setTimeout(done));
    at = performance.now();
  };
}

/** Pinceladas: a cena repintada com traços que seguem as formas, dos largos aos finos. A borda fica por pintar. */
async function paint(img, _colors, rest) {
  const roll = dice(7);
  const [c, ctx] = sheet(WIDE, TALL);
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(0, 0, WIDE, TALL);
  ctx.lineCap = 'round';
  const wave = Array.from({ length: 40 }, roll);
  const ragged = (t) => {
    const i = Math.floor(t);
    return wave[i % 40] * (1 - (t - i)) + wave[(i + 1) % 40] * (t - i);
  };
  const inside = (x, y) => Math.min(x - 10 - 90 * ragged(y / 90), WIDE - x - 10 - 90 * ragged(y / 90 + 17), y - 6 - 70 * ragged(x / 130 + 5));
  for (const [r, step, limit] of [[40, 26, -1], [19, 14, 20], [9, 8, 22], [4.5, 5, 26], [2.6, 4, 40]]) {
    const want = copy(img, WIDE, TALL, `blur(${r * 0.45}px) saturate(1.2) contrast(1.06)`)[2].data;
    await rest();
    const flow = copy(img, WIDE, TALL, `blur(${r * 0.9 + 5}px)`)[2].data;
    const have = ctx.getImageData(0, 0, WIDE, TALL).data;
    const marks = [];
    for (let y = 0; y < TALL + step; y += step) {
      for (let x = 0; x < WIDE + step; x += step) {
        const X = Math.min(WIDE - 3, Math.max(2, (x + (roll() - 0.5) * step * 1.6) | 0));
        const Y = Math.min(TALL - 3, Math.max(2, (y + (roll() - 0.5) * step * 1.6) | 0));
        const i = (Y * WIDE + X) * 4;
        if (inside(X, Y) < r * 0.7) continue;
        if (Math.abs(want[i] - have[i]) + Math.abs(want[i + 1] - have[i + 1]) + Math.abs(want[i + 2] - have[i + 2]) < limit) continue;
        marks.push([X, Y, i, roll()]);
      }
      await rest();
    }
    marks.sort((a, b) => a[3] - b[3]);
    const q = Math.max(5, (r * 0.6) | 0);
    const at = (x, y) => {
      const j = (Math.min(TALL - 1, Math.max(0, y)) * WIDE + Math.min(WIDE - 1, Math.max(0, x))) * 4;
      return lum(flow[j], flow[j + 1], flow[j + 2]);
    };
    const hairs = r < 5 ? [0] : [-0.55, -0.15, 0.25, 0.6];
    ctx.lineWidth = r * (r < 5 ? 1.25 : 0.52);
    for (let n = 0; n < marks.length; n++) {
      const [X, Y, i] = marks[n];
      const gx = at(X + q, Y) - at(X - q, Y);
      const gy = at(X, Y + q) - at(X, Y - q);
      const angle = Math.hypot(gx, gy) > 2.5 ? Math.atan2(gy, gx) + Math.PI / 2 + (roll() - 0.5) * 0.25 : -0.12 + (roll() - 0.5) * 0.3;
      const long = r * (1.4 + roll() * 1.7);
      const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
      const tint = (roll() - 0.5) * 12;
      for (const k of hairs) {
        const t = tint + (roll() - 0.5) * 11;
        const [ox, oy] = [X - cy * r * k, Y + cx * r * k];
        const d = (roll() - 0.5) * r * 0.6;
        ctx.strokeStyle = `rgba(${(want[i] + t) | 0},${(want[i + 1] + t) | 0},${(want[i + 2] + t) | 0},.9)`;
        ctx.beginPath();
        ctx.moveTo(ox - cx * long + cx * d, oy - cy * long + cy * d);
        ctx.quadraticCurveTo(ox + cy * r * 0.25, oy - cx * r * 0.25, ox + cx * long, oy + cy * long);
        ctx.stroke();
      }
      if (n % 60 === 0) await rest();
    }
  }
  return c;
}

/** Pixel: a cena vira cenário de cartucho, 384 por 216, com 40 cores tiradas dela mesma e pontilhado. */
async function cartridge(img, _colors, rest) {
  const [W, H, N] = [384, 216, 40];
  const [c, ctx, image] = copy(img, W, H, 'saturate(1.35) contrast(1.12)');
  const px = image.data;
  const roll = dice(3);
  const some = Array.from({ length: 2400 }, () => {
    const i = ((roll() * W * H) | 0) * 4;
    const e = roll() < 0.4 ? 0.4 : 1;
    return [px[i] * e, px[i + 1] * e, px[i + 2] * e];
  }).sort((a, b) => lum(...a) - lum(...b));
  let ink = Array.from({ length: N }, (_, i) => [...some[(((i + 0.5) * some.length) / N) | 0]]);
  const near = (r, g, b) => {
    let [best, at] = [1e9, 0];
    for (let i = 0; i < N; i++) {
      const p = ink[i];
      const d = 0.3 * (r - p[0]) ** 2 + 0.59 * (g - p[1]) ** 2 + 0.2 * (b - p[2]) ** 2;
      if (d < best) [best, at] = [d, i];
    }
    return at;
  };
  for (let round = 0; round < 7; round++) {
    const sum = ink.map(() => [0, 0, 0, 0]);
    for (const a of some) {
      const s = sum[near(...a)];
      for (let j = 0; j < 3; j++) s[j] += a[j];
      s[3]++;
    }
    ink = ink.map((p, i) => (sum[i][3] ? sum[i].slice(0, 3).map((v) => v / sum[i][3]) : p));
    await rest();
  }
  // o ponto mais claro da imagem sempre entra: lua e fogo não perdem a cor
  let top = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) if (Math.min(px[i], px[i + 1], px[i + 2]) > Math.min(...top)) top = [px[i], px[i + 1], px[i + 2]];
  ink[N - 1] = top;
  ink[N - 2] = top.map((v) => v * 0.8);
  const grid = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const t = grid[(y & 3) * 4 + (x & 3)] / 16 - 0.47;
      const shade = Math.max(0, (y / H - 0.42) / 0.3) + Math.abs(x / W - 0.5) * 0.35;
      const e = 1 - 0.6 * Math.min(1, Math.max(0, shade + t * 0.25));
      const p = ink[near(px[i] * e + t * 20, px[i + 1] * e + t * 20, px[i + 2] * e + t * 20)];
      for (let j = 0; j < 3; j++) px[i + j] = p[j];
    }
    await rest();
  }
  ctx.putImageData(image, 0, 0);
  return c;
}

/** Olhar: cenário de anime. Os detalhes viram áreas de cor limpas e a sombra dos cantos é de retícula. */
async function anime(img, _colors, rest) {
  const [w, h, R] = [960, 540, 5];
  const px = copy(img, w, h, 'saturate(1.25) contrast(1.12)')[2].data;
  const q = w + 1;
  const sums = [0, 1, 2, 3].map(() => new Float64Array(q * (h + 1)));
  for (let y = 0; y < h; y++) {
    const line = [0, 0, 0, 0];
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = lum(px[i], px[i + 1], px[i + 2]);
      for (let c = 0; c < 4; c++) {
        line[c] += c < 3 ? px[i + c] : l * l;
        sums[c][(y + 1) * q + x + 1] = sums[c][y * q + x + 1] + line[c];
      }
    }
  }
  await rest();
  const [flat, fctx] = sheet(w, h);
  const out = fctx.createImageData(w, h);
  const corners = [[-R, -R], [0, -R], [-R, 0], [0, 0]];
  const v = [0, 0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let least = Infinity;
      for (const [dx, dy] of corners) {
        const [x0, y0, x1, y1] = [Math.max(0, x + dx), Math.max(0, y + dy), Math.min(w, x + dx + R + 1), Math.min(h, y + dy + R + 1)];
        const n = (x1 - x0) * (y1 - y0);
        for (let c = 0; c < 4; c++) v[c] = (sums[c][y1 * q + x1] - sums[c][y0 * q + x1] - sums[c][y1 * q + x0] + sums[c][y0 * q + x0]) / n;
        const spread = v[3] - lum(v[0], v[1], v[2]) ** 2;
        if (spread >= least) continue;
        least = spread;
        for (let c = 0; c < 3; c++) out.data[i + c] = v[c];
      }
      out.data[i + 3] = 255;
    }
    await rest();
  }
  fctx.putImageData(out, 0, 0);
  const [c, ctx, image] = copy(flat, WIDE, TALL);
  const a = image.data;
  const cell = (n) => (((n * 0.7071) % 11) + 11) % 11 - 5.5;
  for (let y = 0; y < TALL; y++) {
    for (let x = 0; x < WIDE; x++) {
      const i = (y * WIDE + x) * 4;
      const deep = Math.max((700 - x - y * 0.62) / 700, (x - y * 0.62 - 1330) / 700);
      let e = 1.06;
      if (deep > 0) e = cell(x + y) ** 2 + cell(x - y) ** 2 < (1.2 + Math.min(1, deep) * 4.2) ** 2 ? 0.7 : 0.87;
      a[i] *= e;
      a[i + 1] *= e;
      a[i + 2] = a[i + 2] * e + (deep > 0 ? 10 : 0);
    }
    await rest();
  }
  ctx.putImageData(image, 0, 0);
  return c;
}

/** Constelação: anoitece na própria cena. As estrelas só nascem onde a imagem parece céu. */
async function night(img, { k, b, gold, neblina }, rest) {
  const roll = dice(21);
  const [c, ctx, image] = copy(img, WIDE, TALL, 'blur(1px)');
  const px = image.data;
  const [dark, mid, pale] = [rgb(k), rgb(mix(b, '#0b1640', 0.45)), [176, 205, 255]];
  const [w, h] = [WIDE / 16, Math.ceil(TALL / 16)];
  const small = copy(img, w, h, 'blur(1px)')[2].data;
  const sky = (x, y) => {
    if (y > TALL * 0.42) return false;
    const i = (Math.min(h - 2, Math.max(1, (y / 16) | 0)) * w + Math.min(w - 2, Math.max(1, (x / 16) | 0))) * 4;
    const l = (j) => lum(small[j], small[j + 1], small[j + 2]);
    const rough = Math.abs(l(i - 4) - l(i + 4)) + Math.abs(l(i - w * 4) - l(i + w * 4));
    return small[i + 2] > small[i] * 1.12 && small[i + 2] >= small[i + 1] * 1.02 && l(i) > 20 && rough < 22;
  };
  for (let i = 0; i < px.length; i += 4) {
    const y = ((i / 4 / WIDE) | 0) / TALL;
    const l = Math.min(1, lum(px[i], px[i + 1], px[i + 2]) / 255);
    // fogo, lampião e lua guardam a cor deles
    const own = px[i] > px[i + 2] * 1.5 ? Math.min(0.85, 0.12 + l * 1.5) : l > 0.8 ? 0.6 : 0.2;
    const dim = 0.8 - 0.3 * Math.max(0, y - 0.5);
    for (let j = 0; j < 3; j++) {
      const cold = l < 0.55 ? dark[j] + ((mid[j] - dark[j]) * l) / 0.55 : mid[j] + (pale[j] - mid[j]) * ((l - 0.55) / 0.45) * 0.62;
      px[i + j] = (cold * (1 - own) + px[i + j] * own * 0.8) * dim;
    }
    if (i % (WIDE * 4) === 0) await rest();
  }
  ctx.putImageData(image, 0, 0);
  if (neblina) return haze(ctx, roll, pale);
  ctx.globalCompositeOperation = 'screen';
  let bright = [];
  for (let n = 0; n < 5200; n++) {
    const [x, y] = [roll() * WIDE, roll() ** 1.3 * TALL * 0.42];
    if (!sky(x, y)) continue;
    ctx.fillStyle = `rgba(${roll() < 0.3 ? '255,226,180' : '215,230,255'},${0.25 + roll() * 0.7})`;
    ctx.beginPath();
    ctx.arc(x, y, roll() ** 7 * 2.6 + 0.5, 0, 7);
    ctx.fill();
    if (roll() < 0.05) bright.push([x, y]);
  }
  const shine = rgb(gold).join();
  for (let n = 0; n < 5 && bright.length > 5; n++) {
    let from = bright[(roll() * bright.length) | 0];
    const sign = [from];
    for (let j = 0; j < 5; j++) {
      const here = from;
      bright = bright.filter((s) => s !== here);
      const next = bright.map((s) => [Math.hypot(s[0] - here[0], s[1] - here[1]), s]).filter(([d]) => d > 55 && d < 190).sort((p, r) => p[0] - r[0])[0];
      if (!next) break;
      from = next[1];
      sign.push(from);
    }
    if (sign.length < 4) continue;
    bright = bright.filter((s) => Math.hypot(s[0] - sign[0][0], s[1] - sign[0][1]) > 230);
    ctx.strokeStyle = `rgba(${shine},.75)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    sign.forEach((s, i) => (i ? ctx.lineTo(...s) : ctx.moveTo(...s)));
    ctx.stroke();
    for (const s of sign) {
      const glow = ctx.createRadialGradient(...s, 0, ...s, 15);
      glow.addColorStop(0, '#fff');
      glow.addColorStop(0.18, `rgba(${shine},.8)`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(s[0] - 15, s[1] - 15, 30, 30);
    }
  }
  return c;
}

/** Vila na névoa: faixas deitadas de névoa no lugar das estrelas, mais fechadas na linha do horizonte. */
function haze(ctx, roll, pale) {
  const tint = pale.map(Math.round).join();
  for (let n = 0; n < 46; n++) {
    const w = 260 + roll() * 620;
    const h = 16 + roll() * 46;
    const y = TALL * (0.16 + 0.62 * (roll() + roll()) * 0.5);
    ctx.save();
    ctx.translate(roll() * WIDE, y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${tint},.17)`);
    g.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  return ctx.canvas;
}

/** Colagem usa a imagem como está: o papel rasgado fica atrás de cada grupo (styles/leque-conversa.css). */
const TREAT = { pinceladas: paint, pixel: cartridge, olhar: anime, constelacao: night };
const made = new Map();

/** A imagem tratada, ou nada quando o tema usa a original. Imagem que o navegador não deixa ler também fica como está. */
export function treat(style, src, img, colors) {
  if (!TREAT[style]) return Promise.resolve(null);
  const key = [style, src, style === 'constelacao' ? Object.values(colors).join() : ''].join('|');
  if (!made.has(key)) {
    made.set(key, TREAT[style](img, colors, pacer()).catch((err) => {
      console.warn('OtherSide | cenário da conversa', err);
      return null;
    }));
    while (made.size > KEEP) made.delete(made.keys().next().value);
  }
  return made.get(key);
}
