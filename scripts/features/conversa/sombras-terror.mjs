/** As sombras da família de Terror. Cada variação é um objeto encontrado, com a cor do próprio material. */
import { W, H, TAU, clamp, smooth, css, ramp, relief } from './sombras.mjs';
import { rgb, dice, sheet } from './cenario.mjs';

/** Sobrenatural: chapa de ferro de longa exposição. A pessoa se mexeu, e outra coisa ficou na chapa atrás dela. */
async function plate(img, _colors, rest, { eye }) {
  const r = relief(img, W, H, 1.4);
  const roll = dice(41);
  const tone = ramp([0, '#0c0805'], [0.22, '#2a1c11'], [0.5, '#6d543a'], [0.78, '#b89c72'], [1, '#e6d3ad']);
  const at = (x, y) => {
    const i = Math.min(H - 1, Math.max(0, y | 0)) * W + Math.min(W - 1, Math.max(0, x | 0));
    return r.l[i] * r.a[i];
  };
  const rust = Array.from({ length: 26 }, () => [roll() * W, 300 + roll() * (H - 300), 6 + roll() ** 3 * 46]);
  const [out, ctx] = sheet(W, H);
  const px = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      // o vulto da primeira exposição, deslocado para cima e para o lado
      const [gx, gy] = [Math.min(W - 1, Math.max(0, (x - 62) | 0)), Math.min(H - 1, y + 34)];
      const ghost = r.a[gy * W + gx] * 0.62 * (1 - smooth(0.45, 0.8, y / H));
      if (!r.a[i] && ghost < 0.01) continue;
      // o rosto tremeu durante a pose: borra de lado na altura dos olhos
      const blurred = (at(x - 15, y) + at(x - 8, y + 1) + at(x, y) * 1.3 + at(x + 9, y) + at(x + 17, y - 1)) / 5.3;
      const shake = 0.72 * (1 - smooth(90, 190, Math.hypot(x - 450, (y - eye) * 0.9)));
      let v = r.l[i] * (1 - shake) + blurred * shake;
      v = v * 0.92 + r.lit[i] * 0.2 + ghost * 0.1 + (((x * 73856093) ^ (y * 19349663)) & 15) / 210 - 0.035;
      let hue = tone(v);
      const veil = tone(0.35 + at(gx, gy) * 0.6);
      const own = r.a[i];
      const a = own + ghost * (1 - own);
      hue = hue.map((h, j) => (h * own + veil[j] * ghost * (1 - own)) / a);
      px.data.set([...hue, a * 255], i * 4);
    }
    await rest();
  }
  ctx.putImageData(px, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  for (const [x, y, s] of rust) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, 'rgba(26,14,7,.4)');
    g.addColorStop(0.7, 'rgba(60,32,15,.18)');
    g.addColorStop(1, 'rgba(70,38,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let n = 0; n < 60; n++) {
    const [x, y, long, turn] = [roll() * W, roll() * H, 20 + roll() ** 3 * 260, 1.45 + (roll() - 0.5) * 0.5];
    ctx.strokeStyle = roll() < 0.6 ? `rgba(236,220,186,${0.1 + roll() * 0.3})` : 'rgba(10,6,3,.5)';
    ctx.lineWidth = 0.6 + roll() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
    ctx.stroke();
  }
  return out;
}

/** Psicológico: a pessoa batida à máquina, a mesma frase linha sobre linha, com os olhos cobertos por uma tarja. */
async function typed(img, _colors, rest, { eye }) {
  const r = relief(img, W, H, 1.6);
  const roll = dice(43);
  const strike = (dy) => {
    const [, ctx] = sheet(W, H);
    ctx.font = "700 14px 'Courier New', 'Liberation Mono', monospace";
    ctx.fillStyle = '#000';
    for (let y = dy; y < H + 12; y += 11) ctx.fillText('está tudo bem '.repeat(12), -((y * 37) % 118) - roll() * 3, y + (roll() - 0.5) * 1.6);
    return ctx.getImageData(0, 0, W, H).data;
  };
  const [one, two] = [strike(9), strike(14)];
  await rest();
  const [paper, inkc] = [rgb('#e8e4d8'), rgb('#121010')];
  const [out, ctx] = sheet(W, H);
  const px = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!r.a[i]) continue;
      const deep = 1 - clamp(r.l[i] * 1.2);
      let e = (one[i * 4 + 3] / 255) * smooth(0.12, 0.5, deep) + (two[i * 4 + 3] / 255) * smooth(0.45, 0.8, deep);
      e = clamp(e * 0.95 + deep ** 2 * 0.62 + r.back[i] * 0.5);
      const grain = (((x * 73856093) ^ (y * 19349663)) & 15) - 7;
      for (let j = 0; j < 3; j++) px.data[i * 4 + j] = paper[j] * (1 - e) + inkc[j] * e + grain * 0.6;
      px.data[i * 4 + 3] = r.a[i] * 255;
    }
    await rest();
  }
  ctx.putImageData(px, 0, 0);
  // tarja de tinta, passada duas vezes
  ctx.fillStyle = '#0c0a0a';
  ctx.translate(450, eye + 2);
  ctx.rotate(-0.045);
  for (const [dx, dy, h] of [[0, 0, 58], [-9, 5, 46], [12, -6, 42]]) {
    ctx.beginPath();
    ctx.moveTo(-158 + dx, -h / 2 + dy);
    for (let x = -158; x <= 158; x += 14) ctx.lineTo(x + dx, -h / 2 + dy + (roll() - 0.5) * 3);
    for (let y = -h / 2; y <= h / 2; y += 7) ctx.lineTo(158 + dx + (roll() - 0.5) * 16, y + dy);
    for (let x = 158; x >= -158; x -= 14) ctx.lineTo(x + dx, h / 2 + dy + (roll() - 0.5) * 3);
    for (let y = h / 2; y >= -h / 2; y -= 7) ctx.lineTo(-158 + dx + (roll() - 0.5) * 16, y + dy);
    ctx.fill();
  }
  return out;
}

/** Slasher: alguém parado no escuro. Só aparece onde a luz da persiana corta. */
async function blinds(img, { p }, rest, { eye }) {
  const r = relief(img, W, H, 1.4);
  const [dark, body, light, hot] = ['#060607', '#15161a', '#e9e2cf', p].map(rgb);
  const [out, ctx] = sheet(W, H);
  const px = ctx.createImageData(W, H);
  const gap = 58;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!r.a[i]) continue;
      // a luz entorta com o volume do corpo; uma fresta sempre cai nos olhos
      const at = y - eye + (x - 450) * 0.06 - r.l[i] * 5 + gap / 2 + 5;
      const off = Math.abs(((at % gap) + gap) % gap - gap / 2);
      const slit = 1 - smooth(11, 16, off);
      const far = 1 - 0.8 * smooth(260, 620, Math.hypot(x - 430, y - eye));
      const lit = slit * far * (0.07 + r.l[i] ** 0.85 * 1.3);
      const base = body.map((v, j) => dark[j] + (v - dark[j]) * clamp(r.l[i] * 1.6 + r.lit[i] * 0.8));
      const red = smooth(0.45, 0.95, r.back[i]) * 0.75;
      px.data.set([...base.map((v, j) => {
        const h = v + (light[j] - v) * clamp(lit);
        return h + (hot[j] - h) * red;
      }), r.a[i] * 255], i * 4);
    }
    await rest();
  }
  ctx.putImageData(px, 0, 0);
  return out;
}

/** Horror corporal: a pessoa impressa numa chapa de raio-X. Luz e sombra ficam no lugar; só a cor e a beira acesa são da chapa. */
async function film(img, _colors, rest) {
  const r = relief(img, W, H, 1.2);
  const deep = relief(img, W, H, 10).l;
  const tone = ramp([0, '#061317'], [0.22, '#123139'], [0.5, '#3f7480'], [0.78, '#a5d0d6'], [1, '#eefcfd']);
  const [out, ctx] = sheet(W, H);
  const px = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!r.a[i]) continue;
      // a chapa espalha a luz: o volume largo clareia e o detalhe fica nítido por cima
      const v = 0.07 + deep[i] * 0.42 + r.l[i] * 0.8;
      const skin = Math.max(r.lit[i], r.back[i]) ** 1.7 * 0.4;
      const grain = ((((x * 73856093) ^ (y * 19349663)) & 31) - 15) / 620;
      px.data.set([...tone(clamp(v + skin + grain)), r.a[i] * 246], i * 4);
    }
    await rest();
  }
  ctx.putImageData(px, 0, 0);
  // riscos e a data gravada na borda da chapa
  ctx.globalCompositeOperation = 'source-atop';
  const roll = dice(47);
  for (let n = 0; n < 26; n++) {
    ctx.strokeStyle = css([210, 240, 245], 0.08 + roll() * 0.2);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(roll() * W, roll() * H, 40 + roll() * 500, roll() * TAU, roll() * 0.4 + 6.4);
    ctx.stroke();
  }
  return out;
}

const FROST = new URL('../../../styles/leque/terror-branca-geada.webp', import.meta.url).href;
const picture = (src) => new Promise((done, fail) => {
  const im = new Image();
  im.onload = () => done(im);
  im.onerror = fail;
  im.src = src;
});

/** Noite Branca: a pessoa do outro lado da vidraça. O frio come o detalhe e a geada sobe pela roupa. */
async function pane(img, _colors, rest, { eye }) {
  const r = relief(img, W, H, 2.4);
  const tone = ramp([0, '#0a1420'], [0.3, '#1a2e3e'], [0.6, '#48667a'], [1, '#c4d8e2']);
  const [out, ctx] = sheet(W, H);
  const px = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const fog = smooth(eye + 120, H, y) * 0.24;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!r.a[i]) continue;
      px.data.set([...tone(clamp(0.05 + r.l[i] * 0.62 + r.back[i] * 0.34 + fog)), r.a[i] * 255], i * 4);
    }
    await rest();
  }
  ctx.putImageData(px, 0, 0);
  const frost = await picture(FROST).catch(() => null);
  if (!frost) return out;
  // a geada nasce embaixo e some antes do rosto
  const top = eye + 130;
  const [ice, ictx] = sheet(W, H);
  ictx.translate(0, H);
  ictx.scale(1, -1);
  ictx.drawImage(frost, 0, 0, W, H - top);
  ictx.setTransform(1, 0, 0, 1, 0, 0);
  ictx.globalCompositeOperation = 'destination-in';
  const fade = ictx.createLinearGradient(0, top, 0, top + 330);
  fade.addColorStop(0, '#0000');
  fade.addColorStop(1, '#000');
  ictx.fillStyle = fade;
  ictx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.85;
  ctx.drawImage(ice, 0, 0);
  return out;
}

export const TERROR = { espirito: plate, psi: typed, sla: blinds, corpo: film, branca: pane };
