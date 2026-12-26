/**
 * Janelas do módulo que abrem fora do palco (diálogos do Foundry e painéis próprios).
 * Todas passam por aqui: no Leque elas vestem o estilo, a textura e as cores da mesa (styles/leque-dialogos.css).
 * Nos layouts Original e Horizonte a janela continua com a cara do Foundry.
 */
import { applyLeque } from './layout.mjs';

const CLASS = 'osc-janela';
const dialogs = () => foundry.applications.api.DialogV2;
/** A mesma escala da HUD, com piso para a letra não sumir em tela pequena. */
const scale = () => Math.max(0.8, Math.min(1.7, innerWidth / 1920, innerHeight / 1000));

/** Veste (ou volta a vestir, depois de uma troca de tema) uma janela. Diz se o Leque está ligado. */
export function dress(el) {
  el.classList.add(CLASS);
  const on = applyLeque(el);
  if (on) {
    el.style.setProperty('--j', scale().toFixed(3));
  } else {
    el.style.removeProperty('--j');
  }
  return on;
}
/** Quando o mestre troca o tema, as janelas abertas acompanham. */
export const dressAll = () => document.querySelectorAll(`.${CLASS}`).forEach(dress);

/** Põe a janela no meio da tela. Serve também quando o conteúdo cresce depois de aberta. */
export function centre(app) {
  const { offsetWidth, offsetHeight } = app.element;
  app.setPosition?.({ left: Math.max(8, Math.round((innerWidth - offsetWidth) / 2)), top: Math.max(8, Math.round((innerHeight - offsetHeight) / 2)) });
}

/** As mesmas opções do DialogV2, com a roupa da mesa. A largura cresce junto com a letra. */
export function themed(options) {
  const { width = 420 } = options.position ?? {};
  return {
    ...options,
    classes: [...(options.classes ?? []), CLASS],
    render: (event, dialog) => {
      const app = dialog ?? event?.target;
      const el = app?.element;
      const on = el?.classList && dress(el);
      options.render?.(event, dialog);
      if (!on || !app.setPosition) return;
      app.setPosition({ width: Math.min(innerWidth - 24, Math.round(width * 1.5 * scale())), height: 'auto' });
      centre(app);
    },
  };
}
export const Janela = {
  wait: (options) => dialogs().wait(themed(options)),
  confirm: (options) => dialogs().confirm(themed(options)),
  prompt: (options) => dialogs().prompt(themed(options)),
};

/** Painel próprio: arrasta pela faixa do título, sem sair da tela. */
export function movable(el, handle) {
  handle.addEventListener('pointerdown', (ev) => {
    if (ev.button || ev.target.closest('button, input, select')) return;
    const box = el.getBoundingClientRect();
    const dx = ev.clientX - box.left;
    const dy = ev.clientY - box.top;
    Object.assign(el.style, { right: 'auto', bottom: 'auto', translate: 'none' });
    const move = (e) => {
      el.style.left = `${Math.max(80 - box.width, Math.min(innerWidth - 80, e.clientX - dx))}px`;
      el.style.top = `${Math.max(0, Math.min(innerHeight - 60, e.clientY - dy))}px`;
    };
    move(ev);
    handle.setPointerCapture(ev.pointerId);
    handle.addEventListener('pointermove', move);
    const stop = () => handle.removeEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop, { once: true });
    handle.addEventListener('pointercancel', stop, { once: true });
  });
}
