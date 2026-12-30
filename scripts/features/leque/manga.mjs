/**
 * Arte impressa. No Mangá (variação do Olhar), a arte do personagem vira página impressa, com preto chapado, retícula e papel, e as linhas
 * originais por cima. No Jornal (variação da Colagem), o retrato vira foto de jornal: só pontos. Feito aqui, a partir de qualquer arte, uma vez por imagem e tamanho; devolve a vez à mesa a cada pedaço.
 */
const made = new Map();
const INK = 17;
const PAPER = 251;
const breathe = () => new Promise((done) => { setTimeout(done); });

/** Média da vizinhança (2R+1), numa direção de cada vez. */
async function around(src, w, h, R) {
  const mid = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const size = 2 * R + 1;
  for (let y = 0; y < h; y++) {
    const at = (x) => src[y * w + Math.min(w - 1, Math.max(0, x))];
    let sum = 0;
    for (let x = -R; x <= R; x++) sum += at(x);
    for (let x = 0; x < w; x++) {
      mid[y * w + x] = sum / size;
      sum += at(x + R + 1) - at(x - R);
    }
    if (y % 160 === 159) await breathe();
  }
  const sum = new Float32Array(w);
  const row = (y) => Math.min(h - 1, Math.max(0, y)) * w;
  for (let y = -R; y <= R; y++) for (let x = 0; x < w; x++) sum[x] += mid[row(y) + x];
  for (let y = 0; y < h; y++) {
    const [add, drop] = [row(y + R + 1), row(y - R)];
    for (let x = 0; x < w; x++) {
      out[y * w + x] = sum[x] / size;
      sum[x] += mid[add + x] - mid[drop + x];
    }
    if (y % 160 === 159) await breathe();
  }
  return out;
}

/** el: imagem pronta. tall: altura da página em px. dot: passo da retícula. from e to: a parte que vai aparecer (0 a 1). news: foto de jornal. */
export async function page(el, { tall = 1000, dot = 8, from = 0, to = 1, news = false } = {}) {
  const w = Math.max(1, Math.round((el.naturalWidth || el.width) / (el.naturalHeight || el.height) * tall));
  const y0 = Math.floor(Math.max(0, from) * tall);
  const h = Math.max(1, Math.ceil(Math.min(1, to) * tall) - y0);
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: tall });
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(el, 0, 0, w, tall);
  const image = ctx.getImageData(0, y0, w, h);
  const px = image.data;
  const light = new Float32Array(w * h);
  const seen = [];
  for (let i = 0; i < w * h; i++) {
    light[i] = (px[i * 4] * 0.34 + px[i * 4 + 1] * 0.52 + px[i * 4 + 2] * 0.14) / 255;
    if (i % 97 === 0 && px[i * 4 + 3] > 200) seen.push(light[i]);
  }
  await breathe();
  // cada arte tem o seu claro e o seu escuro: a página usa a escala inteira
  seen.sort((a, b) => a - b);
  const low = seen[(seen.length * 0.06) | 0] ?? 0;
  const span = Math.max(0.05, (seen[(seen.length * 0.86) | 0] ?? 1) - low);
  for (let i = 0; i < w * h; i++) light[i] = 0.08 + (0.74 * (light[i] - low)) / span;
  const soft = await around(light, w, h, Math.round(tall / 150));
  const f = (Math.PI * Math.SQRT2) / dot;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const l = light[i];
      const tone = Math.min(1, Math.max(0, l * 0.6 + soft[i] * 0.4));
      let v = PAPER;
      // bem mais escuro que a vizinhança é linha de desenho, e linha é sempre preto cheio
      if (news) {
        const wave = (Math.cos((x + y + y0) * f) + Math.cos((x - y - y0) * f)) / 2;
        v = Math.max(INK + 8, Math.min(236, 128 + ((l * 0.8 + tone * 0.2) * 2.3 - 0.96 - wave) * 30 * dot));
      } else if (l < 0.15 || soft[i] - l > 0.085) v = INK;
      else if (tone < 0.6) {
        const wave = (Math.cos((x + y + y0) * f) + Math.cos((x - y - y0) * f)) / 2;
        const cut = 1 - 2 * Math.min(0.62, (0.66 - tone) * 1.15);
        v = Math.max(INK, Math.min(PAPER, 134 + (cut - wave) * 42 * dot));
      }
      px[i * 4] = v;
      px[i * 4 + 1] = v;
      px[i * 4 + 2] = v > 100 ? v - (news ? 14 : 5) : v;
    }
    if (y % 100 === 99) await breathe();
  }
  ctx.clearRect(0, 0, w, tall);
  ctx.putImageData(image, 0, y0);
  return cv;
}

/** Troca a arte do olhar pela página. Sem permissão para ler a imagem (outro site), fica o cinza do CSS. */
export async function print(img, { y, h }) {
  if (img.dataset.pagina) return;
  img.dataset.pagina = '1';
  const big = !!img.closest('.lq-band, .lq-bn');
  const [from, to] = [y - h * 0.75, y + h * 1.75].map((v) => Math.round(v * 50) / 50);
  const key = [img.src, big, from, to].join('|');
  if (!made.has(key)) {
    // um personagem de cada vez, e só os últimos ficam guardados
    if (made.size >= 40) made.delete(made.keys().next().value);
    made.set(key, page(img, big ? { tall: 2600, dot: 9.5, from, to } : { from, to })
      .then((cv) => new Promise((done) => { cv.toBlob(done); }))
      .then((blob) => URL.createObjectURL(blob)));
  }
  try {
    img.src = await made.get(key);
    img.dataset.pagina = '2';
  } catch {
    made.delete(key);
  }
}

/** O retrato inteiro do Jornal, impresso em pontos. */
export async function newsprint(img) {
  if (img.dataset.pagina) return;
  img.dataset.pagina = '1';
  const src = img.src;
  try {
    if (!made.has(src)) made.set(src, img.decode().then(() => page(img, { tall: 1400, dot: 8, news: true }))
      .then((cv) => new Promise((done) => { cv.toBlob(done); }))
      .then((blob) => URL.createObjectURL(blob)));
    const url = await made.get(src);
    if (img.src !== src) return;
    img.src = url;
    img.dataset.pagina = '2';
  } catch {
    made.delete(src);
  }
}
