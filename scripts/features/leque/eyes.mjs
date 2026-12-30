/**
 * O olhar do herói: uma faixa da arte, na altura dos olhos. O recorte fica na ficha (flag "olhar"):
 * x = centro do rosto, y = alto da faixa, h = altura da faixa, em frações da imagem.
 * Sem ajuste, parte da altura dos olhos de um personagem em pé, medida na parte visível da arte.
 */
import { currentStyle } from './layout.mjs';
import { print } from './manga.mjs';
import { dress, movable } from './janela.mjs';
import { MODULE_ID, esc } from '../../util.mjs';
import { artOf } from '../../fu.mjs';
import { measureArt } from '../../art-fit.mjs';

export const FLAG_EYES = 'olhar';
const limit = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function eyesOf(actor) {
  const f = actor?.getFlag?.(MODULE_ID, FLAG_EYES);
  const ok = f && [f.x, f.y, f.h].every(Number.isFinite) && f.h > 0;
  return ok ? { x: limit(f.x, 0, 1), y: limit(f.y, 0, 1), h: limit(f.h, 0.04, 1) } : null;
}

/** Imagem do olhar. mirror: a faixa grande do estilo Olhar fica dentro de um desenho espelhado. */
export function eyes(actor, art = artOf(actor), mirror = false) {
  const f = eyesOf(actor);
  return `<img class="lq-olho" src="${esc(art)}"${f ? ` data-olhar="${f.x},${f.y},${f.h}"` : ''}${mirror ? ' data-espelho="1"' : ''} alt="">`;
}

/** Recorte de partida, a partir da parte visível da arte. */
export async function guessEyes(img) {
  const b = await measureArt(img);
  if (!b) return { x: 0.5, y: 0.18, h: 0.2 };
  const tall = b.y1 - b.y0;
  return { x: (b.x0 + b.x1) / 2, y: b.y0 + tall * 0.16, h: tall * 0.2 };
}

/** Tudo em porcentagem do quadro: a faixa pode mudar de tamanho sem medir de novo. */
export function cropEyes(img, { x, y, h }) {
  const flip = img.dataset.espelho === '1';
  Object.assign(img.style, {
    position: 'absolute', maxWidth: 'none', maxHeight: 'none', width: 'auto', margin: '0',
    height: `${(100 / h).toFixed(2)}%`, top: `${((-y / h) * 100).toFixed(2)}%`, left: '50%',
    transform: flip ? `translateX(${(-(1 - x) * 100).toFixed(2)}%) scaleX(-1)` : `translateX(${(-x * 100).toFixed(2)}%)`,
  });
}

async function fit(img) {
  if (!img.complete || !img.naturalWidth) {
    img.addEventListener('load', () => fit(img), { once: true });
    return;
  }
  const [x, y, h] = (img.dataset.olhar ?? '').split(',').map(Number);
  const cut = h > 0 ? { x, y, h } : await guessEyes(img);
  cropEyes(img, cut);
  const { style, variant } = currentStyle();
  if (style === 'olhar' && variant === 'manga') print(img, cut);
}

export function fitEyes(root) {
  for (const img of root.querySelectorAll('.lq-olho')) fit(img);
}

/** Janela para o dono (ou o mestre) enquadrar o olhar, com a faixa ao vivo. */
export async function adjustEyes(actor) {
  if (!actor?.isOwner) return;
  const old = document.querySelector('.lq-ajuste');
  if (old) old.remove();
  const box = document.createElement('div');
  box.className = 'lq-ajuste';
  dress(box);
  const slider = (k, label, min, max) => `<label><span>${label}</span><input type="range" name="${k}" min="${min}" max="${max}" step="0.5"></label>`;
  box.innerHTML = `<header class="j-topo"><h1>Olhar de ${esc(actor.name)}</h1></header><div class="j-corpo"><div class="lq-previa"><img src="${esc(artOf(actor))}" alt=""></div>
    <p>Mova até os olhos ficarem no meio da faixa. Vale para o grupo, o golpe e o OBS.</p>
    ${slider('x', 'Lado', 0, 100)}${slider('y', 'Altura', 0, 100)}${slider('h', 'Distância', 4, 70)}
    </div><footer class="j-pe"><button type="button" data-a="auto">Automático</button><span></span><button type="button" data-a="fechar">Cancelar</button><button type="button" data-a="salvar" class="is-main">Salvar</button></footer>`;
  document.body.append(box);
  movable(box, 'olhar');
  const img = box.querySelector('img');
  const inputs = Object.fromEntries([...box.querySelectorAll('input')].map((el) => [el.name, el]));
  let auto = !eyesOf(actor);
  const show = (v) => {
    for (const k of ['x', 'y', 'h']) inputs[k].value = v[k] * 100;
    cropEyes(img, v);
  };
  const value = () => Object.fromEntries(['x', 'y', 'h'].map((k) => [k, Number(inputs[k].value) / 100]));
  if (!img.complete) await new Promise((done) => {
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  });
  show(eyesOf(actor) ?? await guessEyes(img));
  box.addEventListener('input', () => {
    auto = false;
    cropEyes(img, value());
  });
  box.addEventListener('click', async (ev) => {
    const a = ev.target.closest('button')?.dataset.a;
    if (a === 'fechar') box.remove();
    if (a === 'auto') {
      auto = true;
      show(await guessEyes(img));
    }
    if (a === 'salvar') {
      if (auto) await actor.unsetFlag(MODULE_ID, FLAG_EYES);
      else await actor.setFlag(MODULE_ID, FLAG_EYES, value());
      box.remove();
    }
  });
}
