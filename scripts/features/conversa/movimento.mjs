/** Entradas e saídas da cena de conversa. Cada tema tem o seu gesto; só deslocamento e opacidade, que não pesam. */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Anima e avisa quando acaba. Sem Web Animations, ou com movimento reduzido, termina na hora. */
export function move(node, frames, opts) {
  if (!node?.animate || calm()) return Promise.resolve();
  return node.animate(frames, { easing: 'cubic-bezier(.2, .9, .3, 1)', fill: 'backwards', ...opts }).finished.catch(() => {});
}

const STAND = { transform: 'none', opacity: 1 };
/** from: de onde a pessoa vem, e para onde volta; past: passa um pouco do ponto antes de assentar. */
const GESTURE = {
  pinceladas: { ms: 520, from: { transform: 'translate(-420px, 40px) rotate(-7deg)', opacity: 0 }, past: 'translateX(26px) rotate(1deg)' },
  pixel: { ms: 420, from: { transform: 'translateY(720px)', opacity: 1 }, easing: 'steps(7)' },
  olhar: { ms: 340, from: { transform: 'translate(-900px, 160px) skewX(-24deg)', opacity: 1 }, past: 'translateX(34px) skewX(3deg)' },
  colagem: { ms: 560, from: { transform: 'translate(-160px, 820px) rotate(-22deg)', opacity: 1 }, past: 'translateY(-26px) rotate(2deg)' },
  terror: { ms: 560, from: { transform: 'translateY(820px)', opacity: 1 }, past: 'translateY(-18px)' },
  bordado: { ms: 560, from: { transform: 'translateY(820px)', opacity: 1 }, past: 'translateY(-18px)' },
  constelacao: { ms: 950, from: { transform: 'translateY(70px)', opacity: 0 }, easing: 'ease-out' },
};
export function enter(node, style, delay = 0) {
  const g = GESTURE[style] ?? GESTURE.pinceladas;
  return move(node, [g.from, ...(g.past ? [{ transform: g.past, opacity: 1, offset: 0.72 }] : []), STAND], { duration: g.ms, delay, ...(g.easing && { easing: g.easing }) });
}
export function leave(node, style) {
  const g = GESTURE[style] ?? GESTURE.pinceladas;
  return move(node, [STAND, g.from], { duration: g.ms * 0.62, easing: g.easing?.startsWith('steps') ? g.easing : 'cubic-bezier(.6, 0, .9, .4)', fill: 'forwards' });
}

const SHUT = { transform: 'scale(.86, .1)', opacity: 0 };
export const openBar = (node, delay) => move(node, [SHUT, STAND], { duration: 260, delay });
export const shutBar = (node) => move(node, [STAND, SHUT], { duration: 170, easing: 'ease-in', fill: 'forwards' });
const SMALL = { transform: 'scale(.4)', opacity: 0 };
export const popIn = (node, delay) => move(node, [SMALL, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, STAND], { duration: 300, delay });
export const popOut = (node) => move(node, [STAND, SMALL], { duration: 200, easing: 'ease-in', fill: 'forwards' });

/** O gesto de cada fala. figure: quem fala; bar: a barra; flash: o clarão. */
export function accent(kind, { figure, bar, flash }) {
  if (kind === 'impacto') {
    move(flash, [{ opacity: 0.5 }, { opacity: 0 }], { duration: 320 });
    move(figure, [{ transform: 'scale(1.12)' }, { transform: 'scale(.99)', offset: 0.6 }, { transform: 'none' }], { duration: 420 });
    move(bar, [0, -16, 13, -9, 6, -3, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? 7 : -4}px)` })), { duration: 440, easing: 'linear' });
  } else if (kind === 'revelacao') move(figure, [{ transform: 'none' }, { transform: 'scale(1.05)', offset: 0.5 }, { transform: 'none' }], { duration: 7000, easing: 'ease-in-out' });
  else if (kind !== 'sussurro') move(figure, [{ transform: 'none' }, { transform: 'translateY(-14px)', offset: 0.4 }, { transform: 'none' }], { duration: 280 });
}
