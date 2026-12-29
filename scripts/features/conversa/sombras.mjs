/**
 * As sombras: gente sem imagem na conversa. Cada uma nasce de um retrato pintado de domínio público (The Met, CC0), guardado
 * em cinza e recortado (styles/sombras), e o tema da mesa a refaz no próprio material: tinta, ponto, papel, gravura, linha.
 * Feita uma vez por pessoa, tema e cores (conversa.mjs guarda); depois é imagem parada.
 */
import { TERROR } from './sombras-terror.mjs';
import { mix, rgb, dice, sheet, pacer } from './cenario.mjs';

export const W = 900;
export const H = 1075;
export const TAU = Math.PI * 2;
export const clamp = (v) => Math.min(1, Math.max(0, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const css = (c, a = 1) => `rgba(${c.map((v) => v | 0).join()},${a})`;

/** Rampa de cor: degraus [posição, cor] em ordem. */
export const ramp = (...stops) => {
  const s = stops.map(([at, c]) => [at, typeof c === 'string' ? rgb(c) : c]);
  return (v) => {
    let i = 1;
    while (i < s.length - 1 && v > s[i][0]) i++;
    const t = clamp((v - s[i - 1][0]) / (s[i][0] - s[i - 1][0]));
    return s[i - 1][1].map((c, j) => c + (s[i][1][j] - c) * t);
  };
};

/** Claro, recorte e luz de contorno, em grades de w por h. O corpo afunda no escuro: é a sombra de alguém, não um retrato. */
export function relief(img, w = W, h = H, blur = 0) {
  const read = (filter, dx = 0, dy = 0) => {
    const [, ctx] = sheet(w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.filter = filter;
    ctx.drawImage(img, dx, dy, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const k = w / W;
  const own = read(blur ? `blur(${blur}px)` : 'none');
  const cut = blur ? read('none') : own;
  const left = read(`blur(${9 * k}px)`, 13 * k, 7 * k);
  const right = read(`blur(${7 * k}px)`, -10 * k, 3 * k);
  const n = w * h;
  const [l, a, lit, back] = [0, 1, 2, 3].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    const y = ((i / w) | 0) / h;
    a[i] = cut[i * 4 + 3] / 255;
    l[i] = (own[i * 4] / 255) * (1 - 0.72 * smooth(0.5, 1, y));
    const low = 1 - 0.55 * smooth(0.6, 1, y);
    lit[i] = a[i] * smooth(0.25, 0.95, 1 - left[i * 4 + 3] / 255) * low;
    back[i] = a[i] * smooth(0.3, 1, 1 - right[i * 4 + 3] / 255) * low;
  }
  return { w, h, l, a, lit, back };
}

/** Pinceladas: a pessoa repintada em tinta, com cerdas que passam do contorno. */
async function ink(img, { k, b, p, c }, rest) {
  const r = relief(img, W, H, 1.5);
  const tone = ramp([0, k], [0.2, mix(k, b, 0.22)], [0.48, mix(k, b, 0.72)], [0.72, mix(b, c, 0.32)], [1, mix(b, c, 0.86)]);
  const [pr, cr] = [rgb(p), rgb(c)];
  const want = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const t = tone(r.l[i] ** 1.25 * 1.08);
    const e = smooth(0.35, 0.9, r.lit[i]) * 0.55;
    const f = smooth(0.4, 0.9, r.back[i]) * 0.85;
    for (let j = 0; j < 3; j++) want[i * 3 + j] = (t[j] * (1 - e) + (cr[j] * 0.35 + pr[j] * 0.65) * e) * (1 - f) + pr[j] * f;
    if (i % 90000 === 0) await rest();
  }
  const roll = dice(11);
  const [out, ctx] = sheet(W, H);
  ctx.lineCap = 'butt';
  for (const [size, step, limit] of [[26, 15, -1], [13, 9, 20], [6.5, 5.5, 26], [3.2, 3.4, 30], [1.7, 2.4, 34]]) {
    const have = ctx.getImageData(0, 0, W, H).data;
    const marks = [];
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        const X = Math.min(W - 3, Math.max(2, (x + (roll() - 0.5) * step * 1.5) | 0));
        const Y = Math.min(H - 3, Math.max(2, (y + (roll() - 0.5) * step * 1.5) | 0));
        const i = Y * W + X;
        if (r.a[i] < 0.5) continue;
        // o traço fino fica no rosto; a roupa guarda a pincelada larga
        if (size < 4 && Math.hypot((X - 450) / 190, (Y - 450) / 230) > 1 + (roll() - 0.5) * 0.5) continue;
        const d = Math.abs(want[i * 3] - have[i * 4]) + Math.abs(want[i * 3 + 1] - have[i * 4 + 1]) + Math.abs(want[i * 3 + 2] - have[i * 4 + 2]);
        if (d > limit) marks.push([X, Y, i, roll()]);
      }
      await rest();
    }
    marks.sort((m, n) => m[3] - n[3]);
    const q = Math.max(3, (size * 0.6) | 0);
    // fora do recorte vale 0: perto da borda o traço corre junto do contorno
    const at = (x, y) => {
      const j = Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x));
      return r.a[j] * (0.35 + r.l[j]);
    };
    const solid = (x, y) => r.a[Math.min(H - 1, Math.max(0, y | 0)) * W + Math.min(W - 1, Math.max(0, x | 0))];
    const hairs = size < 5 ? [0] : [-0.9, -0.68, -0.45, -0.22, 0, 0.24, 0.47, 0.7, 0.92];
    ctx.lineWidth = size < 5 ? size * 1.3 : size * 0.27;
    for (let n = 0; n < marks.length; n++) {
      const [X, Y, i] = marks[n];
      const gx = at(X + q, Y) - at(X - q, Y);
      const gy = at(X, Y + q) - at(X, Y - q);
      // perto do contorno, a pincelada larga acompanha a silhueta; algumas escapam para fora, como cerda seca
      const reach = size * 1.3;
      const ox0 = solid(X + reach, Y) - solid(X - reach, Y);
      const oy0 = solid(X, Y + reach) - solid(X, Y - reach);
      const rimmed = size > 5 && Math.abs(ox0) + Math.abs(oy0) > 0.5;
      const turn = rimmed ? Math.atan2(oy0, ox0) + Math.PI / 2 : Math.hypot(gx, gy) > 0.02 ? Math.atan2(gy, gx) + Math.PI / 2 : 1.1 + Math.sin(X / 90 + Y / 140) * 0.5;
      const angle = turn + (roll() - 0.5) * (rimmed ? 0.16 : 0.35);
      const long = size * (1.1 + roll() * 1.5);
      const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
      const tint = (roll() - 0.5) * 14;
      for (const s of hairs) {
        const t = tint + (roll() - 0.5) * 16;
        const [ox, oy] = [X - cy * size * s, Y + cx * size * s];
        const d = (roll() - 0.5) * size * 1.5;
        const out = solid(ox + cx * long, oy + cy * long) < 0.5 || solid(ox - cx * long, oy - cy * long) < 0.5 || solid(ox, oy) < 0.5;
        if (size > 5 && out && roll() > 0.1) continue;
        ctx.strokeStyle = css([0, 1, 2].map((j) => Math.min(255, Math.max(0, want[i * 3 + j] + t))), 0.93);
        ctx.beginPath();
        ctx.moveTo(ox - cx * long + cx * d, oy - cy * long + cy * d);
        ctx.quadraticCurveTo(ox + cy * size * 0.25, oy - cx * size * 0.25, ox + cx * long, oy + cy * long);
        ctx.stroke();
      }
      if (n % 80 === 0) await rest();
    }
  }
  return out;
}

/** Grade de poucos tons, com as manchas limpas de pontinhos soltos. -1 é fora da pessoa. */
function cells(r, steps) {
  const { w, h } = r;
  let g = new Int8Array(w * h);
  for (let i = 0; i < g.length; i++) {
    if (r.a[i] < 0.5) {
      g[i] = -1;
      continue;
    }
    let n = 0;
    while (n < steps.length && r.l[i] > steps[n]) n++;
    g[i] = n;
  }
  for (let round = 0; round < 2; round++) {
    const next = g.slice();
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (g[i] < 0) continue;
        let same = 0;
        const near = [];
        for (const d of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) {
          if (g[i + d] === g[i]) same++;
          else if (g[i + d] >= 0) near.push(g[i + d]);
        }
        if (same < 2 && near.length) next[i] = near.sort((m, n) => m - n)[near.length >> 1];
      }
    }
    g = next;
  }
  return g;
}

/** Pixel: poucas cores, manchas limpas e contorno escuro, como retrato de cartucho. */
async function sprite(img, { k, b, p, c }, rest) {
  const S = 5;
  const r = relief(img, W / S, Math.round(H / S), 0.5);
  const g = cells(r, [0.13, 0.27, 0.43, 0.6, 0.78]);
  await rest();
  const inks = [mix(k, b, 0.12), mix(k, b, 0.34), mix(k, b, 0.72), mix(mix(b, p, 0.42), c, 0.08), mix(p, c, 0.38), mix(p, c, 0.8)].map(rgb);
  const [line, edge, warm] = [rgb(k), rgb(mix(c, p, 0.45)), rgb(p)];
  const [small, sctx] = sheet(r.w, r.h);
  const px = sctx.createImageData(r.w, r.h);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const i = y * r.w + x;
      const out = (d) => x > 0 && x < r.w - 1 && y > 0 && (g[i + d] ?? 0) < 0;
      let hue;
      if (g[i] < 0) {
        const touch = [x > 0 ? -1 : 0, x < r.w - 1 ? 1 : 0, -r.w, r.w].some((d) => (g[i + d] ?? -1) >= 0);
        if (!touch) continue;
        hue = line;
      } else if (out(-1) || out(-r.w)) hue = r.lit[i] > 0.12 ? edge : inks[Math.min(5, g[i] + 1)];
      else if (out(1)) hue = warm.map((v, j) => v * 0.55 + line[j] * 0.45);
      else hue = inks[g[i]];
      px.data.set([...hue, 255], i * 4);
    }
  }
  sctx.putImageData(px, 0, 0);
  const [out, ctx] = sheet(W, small.height * S);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, W, small.height * S);
  return out;
}

/** Olhar: a pessoa é sombra chapada e só a faixa dos olhos recebe luz. */
async function gaze(img, { k, b, p, c }, rest, { eye }) {
  const r = relief(img, W, H, 2.6);
  const fine = relief(img, W, H, 1.1);
  await rest();
  const dark = [k, mix(k, b, 0.13), mix(k, b, 0.3)].map(rgb);
  const face = [mix(k, b, 0.16), mix(k, b, 0.75), mix(b, c, 0.34), mix(b, c, 0.72), c].map(rgb);
  const [hot, cold] = [rgb(p), rgb(mix(b, c, 0.25))];
  const [out, ctx] = sheet(W, H);
  const px = ctx.createImageData(W, H);
  const step = (v, at, soft) => clamp((v - at) / soft + 0.5);
  const pick = (v, cuts, inks, soft) => {
    let hue = inks[0];
    cuts.forEach((at, n) => {
      const t = step(v, at, soft);
      if (t > 0) hue = hue.map((h, j) => h + (inks[n + 1][j] - h) * t);
    });
    return hue;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!r.a[i]) continue;
      // faixa inclinada, mais estreita na ponta, como a lâmina do tema
      const mid = eye - 8 - (x - 450) * 0.13;
      const half = 52 - (x - 450) * 0.035;
      const band = clamp(half - Math.abs(y - mid) + 0.5);
      let hue = pick(r.l[i], [0.3, 0.58], dark, 0.035);
      const rim = step(r.lit[i], 0.72, 0.12);
      const rear = step(r.back[i], 0.66, 0.12);
      hue = hue.map((h, j) => (h * (1 - rim) + cold[j] * rim) * (1 - rear) + hot[j] * rear);
      if (band) {
        const lit = pick(fine.l[i], [0.15, 0.33, 0.55, 0.78], face, 0.05);
        hue = hue.map((h, j) => h * (1 - band) + lit[j] * band);
      }
      const line = clamp(4 - Math.abs(Math.abs(y - mid) - half - 3));
      if (line) hue = hue.map((h, j) => h * (1 - line) + hot[j] * line);
      px.data.set([...hue, r.a[i] * 255], i * 4);
    }
    await rest();
  }
  ctx.putImageData(px, 0, 0);
  return out;
}

/** Colagem: retrato de jornal em retícula, recortado à tesoura, com a roupa em papel colorido. */
async function clipping(img, { k, b, p }, rest) {
  const r = relief(img, W, H, 1);
  const roll = dice(5);
  const [paper, inkc, dye, spot] = ['#efe6d2', mix(k, '#1a1410', 0.5), b, p].map(rgb);
  const [out, ctx] = sheet(W, H);
  // papel que sobra em volta do corte: contorno largo e facetado
  const [mask, mctx] = sheet(W, H);
  mctx.drawImage(img, 0, 0, W, H);
  mctx.globalCompositeOperation = 'source-in';
  mctx.fillStyle = '#fbf6ea';
  mctx.fillRect(0, 0, W, H);
  const wob = Array.from({ length: 28 }, () => 9 + roll() * 7);
  for (let n = 0; n < 28; n++) ctx.drawImage(mask, Math.cos((n / 28) * TAU) * wob[n], Math.sin((n / 28) * TAU) * wob[n]);
  await rest();
  const base = ctx.getImageData(0, 0, W, H);
  const px = base.data;
  const tear = Array.from({ length: 60 }, roll);
  const rag = (t) => {
    const i = Math.floor(t);
    return tear[i % 60] * (1 - t + i) + tear[(i + 1) % 60] * (t - i);
  };
  const C = 7.4;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!r.a[i]) continue;
      const u = (x + y) * 0.7071;
      const v = (x - y) * 0.7071;
      const wave = (Math.cos((u / C) * TAU) + Math.cos((v / C) * TAU)) / 4 + 0.5;
      const light = clamp(r.l[i] * 1.06 + 0.04);
      const dot = clamp((1 - light - wave * 0.92 + 0.02) * 5 + 0.5);
      const cloth = 640 + (x - 450) * 0.16 + rag(x / 34) * 26 + rag(x / 7) * 6;
      let ground = paper;
      if (y > cloth) ground = y < cloth + 9 + rag(x / 11) * 7 ? [251, 246, 234] : dye.map((d, j) => d * 0.86 + spot[j] * 0.14);
      const grain = (((x * 73856093) ^ (y * 19349663)) & 15) - 7;
      const edge = y > cloth && y < cloth + 9 ? 0 : dot;
      for (let j = 0; j < 3; j++) {
        const hue = ground[j] * (1 - edge) + inkc[j] * edge + grain * 0.7;
        px[i * 4 + j] = px[i * 4 + j] * (1 - r.a[i]) + hue * r.a[i];
      }
      px[i * 4 + 3] = Math.max(px[i * 4 + 3], r.a[i] * 255);
    }
    await rest();
  }
  ctx.putImageData(base, 0, 0);
  return out;
}

/** Constelação: figura de atlas celeste, gravada em linhas finas sobre a noite, com um signo aceso no corpo. */
async function engraved(img, { k, b, gold }, rest) {
  const r = relief(img, W, H, 1.2);
  const soft = relief(img, W, H, 7).l;
  const roll = dice(29);
  const night = ramp([0, mix(k, '#050a1c', 0.5)], [0.5, mix(k, mix(b, '#16305e', 0.5), 0.55)], [1, mix(b, '#6f8fc4', 0.6)]);
  const [pale, aura] = [rgb(mix(gold, '#f4ecd6', 0.62)), rgb(gold)];
  const [out, ctx] = sheet(W, H);
  const base = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!r.a[i]) continue;
      const l = r.l[i];
      // as linhas do buril dobram com o volume e engrossam na luz
      const one = Math.abs((((y + x * 0.22 - soft[i] * 20) / 4.7) % 1 + 1) % 1 - 0.5) * 2;
      const two = Math.abs((((y * 0.45 - x + soft[i] * 18) / 5.4) % 1 + 1) % 1 - 0.5) * 2;
      let cut = clamp((one - (1 - (l - 0.1) * 1.05)) * 3.2) * smooth(0.08, 0.24, l);
      cut = Math.max(cut, clamp((two - (1 - (l - 0.52) * 1.2)) * 3) * smooth(0.5, 0.75, l));
      const rim = Math.max(r.lit[i], r.back[i] * 0.55);
      const hue = night(l * 0.95);
      const e = clamp(cut * 0.88 + rim * 0.5);
      for (let j = 0; j < 3; j++) base.data[i * 4 + j] = hue[j] * (1 - e) + (pale[j] * (1 - rim * 0.4) + aura[j] * rim * 0.4) * e;
      base.data[i * 4 + 3] = r.a[i] * 255;
    }
    await rest();
  }
  ctx.putImageData(base, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  for (let n = 0; n < 420; n++) {
    const [x, y] = [roll() * W, 520 + roll() * (H - 520)];
    if (r.l[(y | 0) * W + (x | 0)] > 0.3) continue;
    ctx.fillStyle = css(pale, 0.25 + roll() * 0.6);
    ctx.beginPath();
    ctx.arc(x, y, roll() ** 5 * 2.2 + 0.6, 0, TAU);
    ctx.fill();
  }
  // o signo: poucas estrelas grandes, do ombro ao peito, abaixo do rosto
  const sign = [];
  for (let tries = 0; tries < 400 && sign.length < 6; tries++) {
    const [x, y] = [190 + sign.length * 95 + roll() * 60, 690 + roll() * 230];
    if (r.a[(y | 0) * W + (x | 0)] > 0.9 && sign.every((s) => Math.hypot(s[0] - x, s[1] - y) > 80)) sign.push([x, y]);
  }
  ctx.strokeStyle = css(aura, 0.8);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  sign.forEach((s, i) => (i ? ctx.lineTo(...s) : ctx.moveTo(...s)));
  ctx.stroke();
  for (const [x, y] of sign) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 20);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(0.16, css(pale));
    glow.addColorStop(0.3, css(aura, 0.4));
    glow.addColorStop(1, css(aura, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - 20, y - 20, 40, 40);
  }
  return out;
}

/** Bordado: ponto-cruz em meadas de poucas cores, com o contorno em ponto atrás. */
async function stitched(img, { k, b, p, c }, rest) {
  const S = 6;
  const r = relief(img, Math.floor(W / S), Math.floor(H / S), 0.5);
  const g = cells(r, [0.16, 0.3, 0.44, 0.58, 0.74]);
  const roll = dice(17);
  const skeins = [mix(k, b, 0.1), mix(k, b, 0.34), mix(k, b, 0.8), mix(mix(b, p, 0.3), c, 0.3), mix(mix(b, p, 0.2), c, 0.66), mix(c, '#f3e4c4', 0.5)].map(rgb);
  const [edge, cloth, warm] = [rgb(mix(c, '#e9dcc0', 0.6)), rgb(mix(k, b, 0.1)), rgb(p)];
  const [out, ctx] = sheet(W, H);
  ctx.lineCap = 'round';
  const thread = (x0, y0, x1, y1, hue, wide) => {
    const n = (roll() - 0.5) * 18;
    for (const [w, d, o] of [[wide, -34, 0.6], [wide * 0.62, 0, 0], [wide * 0.22, 34, -0.5]]) {
      ctx.strokeStyle = css(hue.map((v) => Math.min(255, Math.max(0, v + d + n))));
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0 + o, y0 + o);
      ctx.lineTo(x1 + o, y1 + o);
      ctx.stroke();
    }
  };
  const inside = (x, y) => x >= 0 && y >= 0 && x < r.w && (y >= r.h || g[y * r.w + x] >= 0);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const i = y * r.w + x;
      if (g[i] < 0) continue;
      const [X, Y] = [x * S, y * S];
      const hue = r.back[i] > 0.45 ? warm.map((v, j) => v * 0.8 + cloth[j] * 0.2) : skeins[Math.min(5, g[i] + (r.lit[i] > 0.5 ? 1 : 0))];
      ctx.fillStyle = css(hue.map((v, j) => v * 0.62 + cloth[j] * 0.2));
      ctx.fillRect(X, Y, S, S);
      const e = 0.9;
      thread(X + S - e, Y + e, X + e, Y + S - e, hue.map((v) => v * 0.88), 2.7);
      thread(X + e, Y + e, X + S - e, Y + S - e, hue, 2.8);
    }
    await rest();
  }
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      if (!inside(x, y)) continue;
      const [X, Y] = [x * S, y * S];
      if (!inside(x - 1, y)) thread(X, Y + 0.8, X, Y + S - 0.8, edge, 2.8);
      if (!inside(x + 1, y)) thread(X + S, Y + 0.8, X + S, Y + S - 0.8, edge, 2.8);
      if (!inside(x, y - 1)) thread(X + 0.8, Y, X + S - 0.8, Y, edge, 2.8);
    }
    await rest();
  }
  return out;
}

const MAKE = { pinceladas: ink, pixel: sprite, olhar: gaze, colagem: clipping, constelacao: engraved, bordado: stitched };
/** A sombra pronta. variant só importa em Terror; eye: altura dos olhos no quadro. */
export const shade = (style, variant, img, colors, eye) => ((style === 'terror' && TERROR[variant]) || MAKE[style] || ink)(img, colors, pacer(), { eye });
