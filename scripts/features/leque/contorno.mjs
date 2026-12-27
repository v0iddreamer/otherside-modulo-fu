/**
 * Contorno do retrato no Pixel: a silhueta da arte na grade de pontos do tema, com uma linha clara e uma escura por fora.
 * É desenhado uma vez por retrato, num canvas pequeno que o CSS amplia sem borrar; a arte em si não muda.
 */
import { fitArt } from '../../art-fit.mjs';

/** Um ponto da grade na medida do leque (3 px do quadro de 1920, com o leque a 0,7). */
const DOT = 3 / 0.7;
const EDGE = 4;
const LINE = [253, 246, 230];
const DARK = [11, 18, 20];

/** Aumenta a mancha em um ponto para cada lado. */
function grow(mask, w, h) {
  const out = mask.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (mask[i]) continue;
      if ((x && mask[i - 1]) || (x < w - 1 && mask[i + 1]) || (y && mask[i - w]) || (y < h - 1 && mask[i + w])) out[i] = 1;
    }
  }
  return out;
}

export async function outline(img, fit) {
  if (!img.complete || !img.naturalWidth) {
    img.addEventListener('load', () => outline(img, fit), { once: true });
    return;
  }
  await fitArt(img, fit);
  const host = img.parentElement;
  if (!host) return;
  const { offsetWidth: iw, offsetHeight: ih, offsetLeft: left, offsetTop: top } = img;
  const w = Math.ceil(iw / DOT) + EDGE * 2;
  const h = Math.ceil(ih / DOT) + EDGE * 2;
  if (!iw || !ih || w * h > 1e6) return;
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: w, height: h, className: 'lq-contorno' });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, EDGE, EDGE, iw / DOT, ih / DOT);
  let data;
  try {
    data = g.getImageData(0, 0, w, h);
  } catch {
    // imagem de outro site: o navegador não deixa ler, e o contorno liso do CSS assume
    host.classList.add('lq-liso');
    return;
  }
  host.classList.remove('lq-liso');
  const body = new Uint8Array(w * h);
  for (let i = 0; i < body.length; i++) body[i] = data.data[i * 4 + 3] > 100 ? 1 : 0;
  const line = grow(grow(body, w, h), w, h);
  const dark = grow(line, w, h);
  for (let i = 0; i < body.length; i++) {
    const [r, gr, b] = line[i] ? LINE : DARK;
    data.data.set([r, gr, b, dark[i] ? 255 : 0], i * 4);
  }
  g.putImageData(data, 0, 0);
  Object.assign(canvas.style, { left: `${left - EDGE * DOT}px`, top: `${top - EDGE * DOT}px`, width: `${w * DOT}px`, height: `${h * DOT}px` });
  host.querySelector('.lq-contorno')?.remove();
  host.prepend(canvas);
}
