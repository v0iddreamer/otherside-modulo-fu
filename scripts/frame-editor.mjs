/**
 * Editor do enquadramento do retrato (0.17.0). Clique direito no card ou na placa → AJUSTAR RETRATO.
 * Arrastar move a arte, a roda do mouse (ou − / +) dá zoom. O ajuste fica salvo no ator e vale para
 * o retrato da vez, os retratos na mira e o cut-in. Automático apaga o ajuste manual.
 */
import { dress, movable } from './features/leque/janela.mjs';
import { MODULE_ID, esc, clamp } from './util.mjs';
import * as FU from './fu.mjs';
import { FLAG_FRAME, frameOf, autoFrame, faceFrame, measureArt, applyFrame } from './art-fit.mjs';

const VIEW = 330; // 0.21.1: quadro quadrado, igual ao retrato
const VIEW_TALL = 480;

/** box: quadro de outro layout, { flag, width, height, cut, fit, eyes }. Sem ele, o quadrado do Original. */
export async function openFrameEditor(actor, box = null) {
  if (!actor?.isOwner) return;
  document.querySelector('.osc-fe')?.remove();
  const flag = box?.flag ?? FLAG_FRAME;
  const H = box ? VIEW_TALL : VIEW;
  const W = box ? Math.round((H * box.width) / box.height) : VIEW;
  const art = FU.artOf(actor);
  const el = document.createElement('div');
  el.className = 'osc-fe';
  el.innerHTML = `<div class="osc-fe-box">
      <div class="osc-fe-head">Retrato de ${esc(actor.name)}</div>
      <div class="osc-fe-view">
        <div class="osc-fe-frame" style="width:${W}px;height:${H}px">
          <img class="osc-fe-img" src="${esc(art)}" alt="" draggable="false">
          <div class="osc-fe-mask"></div>
          <div class="osc-fe-plate"${box ? ` style="left:46%;width:46%;bottom:${(box.cut * H + 14).toFixed(0)}px"` : ''}>PLACA DO NOME</div>${box ? `<div class="osc-fe-corte" style="bottom:${(box.cut * H).toFixed(0)}px"></div>` : ''}
        </div>
      </div>
      <div class="osc-fe-hint">Arraste para mover · roda do mouse para zoom · ${box ? 'abaixo da linha fica fora da tela' : 'o que fica fora do quadro não aparece'}</div>
      <div class="osc-fe-bar">
        <button type="button" data-k="out" title="Diminuir">−</button>
        <button type="button" data-k="in" title="Aumentar">+</button>
        <span class="osc-fe-sp"></span>
        <button type="button" data-k="auto">Automático</button>
        <button type="button" data-k="cancel">Cancelar</button>
        <button type="button" data-k="save" class="is-main">Salvar</button>
      </div>
    </div>`;
  dress(el.querySelector('.osc-fe-box'));
  movable(el.querySelector('.osc-fe-box'), 'quadro', '.osc-fe-head');
  document.body.appendChild(el);
  const img = el.querySelector('.osc-fe-img');
  const frame = el.querySelector('.osc-fe-frame');
  await new Promise((r) => {
    if (img.complete) return r();
    img.onload = img.onerror = r;
  });
  if (!img.naturalWidth) {
    ui.notifications?.warn('Não consegui abrir a arte deste personagem.');
    el.remove();
    return;
  }
  const ar = img.naturalWidth / img.naturalHeight;

  // começa do ajuste salvo; sem ele, do automático; sem os dois, do jeito que o Foundry mostraria (contain)
  const contain = () => {
    if (ar > W / H) return { h: W / (ar * H), x: 0.5, b: 0 };
    const iw = H * ar;
    return { h: 1, x: (0.4 * (W - iw) + iw / 2) / W, b: 0 };
  };
  const auto = async () => (box?.eyes ? faceFrame(await measureArt(img), ar, box.eyes, W, H) : autoFrame(await measureArt(img), ar, W, H, box?.fit)) ?? contain();
  let f = frameOf(actor, flag) ?? (await auto());
  const draw = () => applyFrame(img, f, W, H);
  draw();

  const zoom = (k, px = W / 2, py = H / 2) => {
    const ih = f.h * H;
    const iw = ih * ar;
    const L = f.x * W - iw / 2;
    const B = f.b * H;
    const pyb = H - py;
    const u = (px - L) / iw;
    const v = (pyb - B) / ih;
    const nh = clamp(f.h * k, 0.2, 10);
    const ih2 = nh * H;
    const iw2 = ih2 * ar;
    const L2 = px - u * iw2;
    const B2 = pyb - v * ih2;
    f = { h: nh, x: (L2 + iw2 / 2) / W, b: B2 / H };
    draw();
  };

  const view = el.querySelector('.osc-fe-view');
  view.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = frame.getBoundingClientRect();
    zoom(ev.deltaY < 0 ? 1.06 : 1 / 1.06, ev.clientX - r.left, ev.clientY - r.top);
  }, { passive: false });

  let drag = null;
  view.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    drag = { x: ev.clientX, y: ev.clientY, f: { ...f } };
    view.setPointerCapture(ev.pointerId);
    view.classList.add('is-drag');
  });
  view.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    f = { h: drag.f.h, x: drag.f.x + (ev.clientX - drag.x) / W, b: drag.f.b - (ev.clientY - drag.y) / H };
    draw();
  });
  const stop = () => {
    drag = null;
    view.classList.remove('is-drag');
  };
  view.addEventListener('pointerup', stop);
  view.addEventListener('pointercancel', stop);

  el.addEventListener('click', async (ev) => {
    const k = ev.target.closest('button')?.dataset.k;
    if (!k) return;
    if (k === 'in') return zoom(1.12);
    if (k === 'out') return zoom(1 / 1.12);
    if (k === 'cancel') return el.remove();
    if (k === 'auto') {
      el.remove();
      await actor.unsetFlag(MODULE_ID, flag);
      ui.notifications?.info(`Retrato de ${actor.name} de volta ao enquadramento automático.`);
      return;
    }
    if (k === 'save') {
      el.remove();
      const r = (n) => Math.round(n * 10000) / 10000;
      await actor.setFlag(MODULE_ID, flag, { h: r(f.h), x: r(f.x), b: r(f.b) });
      ui.notifications?.info(`Retrato de ${actor.name} ajustado.`);
    }
  });
}
