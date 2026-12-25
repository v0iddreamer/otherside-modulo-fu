/**
 * Forma do leque em cada estilo: onde cada comando (pc) e cada opção (pr) fica, e o desenho por trás (art).
 * Medidas em px de um quadro de 1920 × 1080 preso ao canto de baixo à direita; x conta da direita para a esquerda.
 * pc(i, s, o): comando i, com s escolhido e o = lista de opções aberta. pr(i, h): opção i, com h sob o mouse.
 * Cada um devolve [x, y, ângulo, tamanho]. lo e n: primeira posição usada e quantos comandos há.
 */
import { esc } from '../../util.mjs';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const polar = ([x, y], r, a) => {
  const t = (a * Math.PI) / 180;
  return [x + r * Math.cos(t), y + r * Math.sin(t), a];
};
const svg = (body) => `<svg style="position:absolute;left:0;top:0;overflow:visible" width="1920" height="1080">${body}</svg>`;

/** Letras de recorte (Colagem): cada letra é um papelzinho. */
export const letters = (text) => [...text].map((c) => (c === ' ' ? '<i class="lq-sp"></i>' : `<i>${esc(c)}</i>`)).join('');

/* ------------------------------------------------------------------ Pinceladas */
/**
 * Os traços já vêm prontos em styles/leque/<textura>-tracos.webp (tools/pinceladas.cjs): três comuns e o do escolhido.
 * Aqui cada um só ganha lugar, ângulo e cor. Nada de filtro na hora: abrir um comando não pode travar a mesa.
 */
const BRUSH = [-420, 790];
const REACH = [1230, 1300, 1290, 1270, 1290, 1250, 1290];

function brushArt({ s, lo, n }) {
  const strokes = (off, cls, grain = '') => range(7).filter((i) => i >= lo && i < lo + n).map((i) => {
    const big = i === s;
    const x = 240 + (big ? 0 : REACH[i] - 1290);
    const a = -20 + i * 5 + (i < s ? -2.6 : i > s ? 2.2 : 0);
    return `<i class="lq-s${big ? ' lq-s2' : ''} ${cls}" style="--lq-fila:${big ? 3 : i % 3};transform:translate(${BRUSH[0] + off}px,${BRUSH[1] + off}px) rotate(${a}deg) translate(${x}px,-50%)">${grain}</i>`;
  }).join('');
  return strokes(12, 'lq-kk') + strokes(0, '', '<i class="lq-tx"></i>');
}

/* ------------------------------------------------------------------ Pixel */
const TOWER = 'M0 400h120v-40h120v-40h160v40h60v60h40v80h24v160h16v220h-24v120h-40v80H0z';
const MIST = new URL('../../../styles/leque/pixel-nevoa.webp', import.meta.url).href;
const pixelArt = () => svg(`<defs><pattern id="lq-pt" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="8" cy="8" r="4.2" fill="#0a0716"/></pattern><linearGradient id="lq-mg" x1="0" y1="1" x2=".7" y2="0"><stop offset=".1" stop-color="#fff"/><stop offset=".7" stop-color="#000"/></linearGradient><mask id="lq-mk"><rect width="1100" height="1080" fill="url(#lq-mg)"/></mask><clipPath id="lq-cx"><path d="${TOWER}"/></clipPath></defs>
  <path d="${TOWER}" fill="#0a0716" transform="translate(16 12)"/><path d="${TOWER}" fill="none" stroke="var(--lq-mo)" stroke-width="20"/><path d="${TOWER}" fill="none" style="stroke:var(--lq-p)" stroke-width="8"/>
  <g clip-path="url(#lq-cx)"><rect width="1100" height="1080" style="fill:var(--lq-b)"/><image href="${MIST}" width="1100" height="1080" preserveAspectRatio="none" opacity=".4"/><rect width="1100" height="1080" fill="url(#lq-pt)" mask="url(#lq-mk)" opacity=".75"/></g>`);

/* ------------------------------------------------------------------ Constelação */
const GOLD = 'var(--lq-or)';
/** Cada comando pende de uma estrela; as estrelas formam uma linha só, em ziguezague leve. */
const LINE = [596, 648, 616, 672, 634, 684, 650];
const starX = (i, s) => LINE[i] + (i === s ? 10 : 0);
const starY = (i, s) => 396 + i * 96 + (i < s ? -8 : i > s ? 8 : 0);
const noise = (k) => {
  const x = Math.sin(k * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
};
const star = (x, y, r, k = 0.16) => `M${x} ${y - r}L${x + r * k} ${y - r * k} ${x + r} ${y} ${x + r * k} ${y + r * k} ${x} ${y + r} ${x - r * k} ${y + r * k} ${x - r} ${y} ${x - r * k} ${y - r * k}Z`;
const f1 = (x) => x.toFixed(1);

/** O pedaço de noite atrás do retrato: some aos poucos na cena, sem borda. Não muda com a escolha, é desenhado uma vez só. */
let night = null;
function nightSky() {
  night ??= range(300).map((i) => {
    const a = noise(i) * Math.PI * 2;
    const d = Math.sqrt(noise(i + 300));
    const [x, y] = [300 + Math.cos(a) * d * 640, 760 + Math.sin(a) * d * 640];
    if (x < 0 || y > 1080) return '';
    const o = (0.35 + noise(i + 50) * 0.65) * (1 - d * d * 0.8);
    return i % 23 ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(0.9 + noise(i + 90) * 1.7)}" fill="var(--lq-est)" opacity="${f1(o)}"/>` : `<path d="${star(x, y, 13)}" fill="${i % 2 ? GOLD : 'var(--lq-est)'}" opacity="${f1(o)}"/>`;
  }).join('');
  return `<rect x="-60" y="0" width="1200" height="1200" fill="url(#lq-noite)"/><rect x="-60" y="0" width="1200" height="1200" fill="url(#lq-nevoa)"/>${night}`;
}

function skyArt({ s, lo, n }) {
  const nodes = range(7).filter((i) => i >= lo && i < lo + n).map((i) => [starX(i, s), starY(i, s), i]);
  const [first, last] = [nodes[0], nodes.at(-1)];
  const stops = [[0, 0.98], [0.42, 0.94], [0.62, 0.7], [0.8, 0.32], [0.92, 0.08], [1, 0]].map(([o, a]) => `<stop offset="${o}" stop-color="var(--lq-nv${o < 0.4 ? 1 : 2})" stop-opacity="${a}"/>`).join('');
  return svg(`<defs><radialGradient id="lq-noite" gradientUnits="userSpaceOnUse" cx="290" cy="830" r="800">${stops}</radialGradient><radialGradient id="lq-nevoa" gradientUnits="userSpaceOnUse" cx="330" cy="560" r="330"><stop offset="0" stop-color="var(--lq-b)" stop-opacity=".55"/><stop offset="1" stop-color="var(--lq-b)" stop-opacity="0"/></radialGradient><radialGradient id="lq-coroa"><stop offset=".66" stop-color="#fff"/><stop offset=".71" stop-color="var(--lq-or)" stop-opacity=".75"/><stop offset="1" stop-color="var(--lq-or)" stop-opacity="0"/></radialGradient></defs>
    <g class="lq-bk">${nightSky()}<g class="lq-eclipse"><circle cx="345" cy="480" r="430" fill="url(#lq-coroa)"/><circle cx="345" cy="480" r="290" fill="var(--lq-nv3)"/></g></g>
    <path d="M${first[0] - 30} ${first[1] - 84}L${nodes.map(([x, y]) => `${x} ${y}`).join('L')}L${last[0] + 26} ${last[1] + 84}" fill="none" stroke="${GOLD}" stroke-width="3"/><path d="${star(first[0] - 30, first[1] - 84, 15)}${star(last[0] + 26, last[1] + 84, 15)}" fill="${GOLD}"/>
    ${nodes.map(([x, y, i]) => (i === s
      ? `<path d="${star(x, y, 58)}" fill="#fff"/><path d="${star(x, y, 30, 0.3)}" style="fill:var(--lq-p)"/>`
      : `<path d="${star(x, y, 30)}" fill="var(--lq-est)" stroke="var(--lq-nv3)" stroke-width="4" paint-order="stroke"/>`)).join('')}`);
}

/* ------------------------------------------------------------------ estilos */
/** wide: nome mais longo que cabe no tamanho cheio. dx: respiro do comando. gap: do comando até a opção. ds: recuo da descrição. */
export const STYLES = {
  pinceladas: {
    wide: 8, dx: 75, gap: 46, shift: 40, ds: 20, dsGm: -30,
    pc: (i, s, o) => [...polar(BRUSH, [850, 850, 850, 862, 868, 878, 884][i], -20 + i * 5 + (i < s ? -2.6 : i > s ? 2.2 : 0)), i === s ? 1.95 : o ? 0.95 : 1.16],
    pr: (i, h) => [...polar(BRUSH, 1238, -16 + i * 3.8 + (i < h ? -1 : i > h ? 1 : 0)), i === h ? 1.36 : 1.04],
    art: brushArt,
  },
  pixel: {
    wide: 11, dx: 25, gap: 34, shift: 0, ds: 60, dsGm: 60,
    pc: (i, s) => [[392, 440, 470, 480, 480, 494, 508][i] + (i === s ? 16 : 0), 404 + i * 92, 0, i === s ? 1.16 : 1],
    pr: (i, h) => [850 + [0, 22, 30, 24, 14, 4][i % 6], 446 + i * 88, 0, i === h ? 1.12 : 1],
    art: pixelArt,
  },
  olhar: {
    wide: 11, dx: 0, gap: 34, shift: 0, ds: 0, dsGm: 0, eye: true,
    pc: (i, s, o, so) => (so ? [34, 640, -7, 1.15] : [34 + i * 3, 236 + i * 63 + (i < s ? -8 : i > s ? 10 : 0), -10 + i, 1.04]),
    pr: (i, h) => [560 + i * 4, 290 + i * 74 + (i < h ? -6 : i > h ? 8 : 0), -8 + i * 1.2, i === h ? 1.22 : 1.06],
    art: ({ eye }) => `<div class="lq-band"><i class="lq-k"></i><i class="lq-w"></i><i class="lq-c">${eye ?? ''}</i></div>`,
  },
  colagem: {
    wide: 11, dx: 0, gap: 34, shift: 0, ds: 95, dsGm: 0, dsFight: 120, paper: true,
    pc: (i, s) => [[404, 452, 424, 462, 436, 470, 440][i] + (i === s ? 14 : 0), 396 + i * 93 + (i < s ? -9 : i > s ? 9 : 0), [-3, 2, -2, 2.4, -1.6, 1.8, -2.4][i], i === s ? 1.24 : 1],
    pr: (i, h) => [870 + [0, 34, 8, 40, 14, 30][i % 6], 436 + i * 90, [2, -2.4, 1.6, -1.8, 2, -2][i % 6], i === h ? 1.14 : 1],
    art: () => '<div class="lq-bk"><i class="lq-fo lq-f3"></i><i class="lq-fo lq-f2"></i><i class="lq-fo lq-f1"></i></div>',
  },
  constelacao: {
    wide: 11, dx: 0, gap: 34, shift: 0, ds: 130, dsGm: 0, dsFight: 35,
    pc: (i, s) => [starX(i, s) + (i === s ? 40 : 26), starY(i, s), 0, i === s ? 1.2 : 1],
    pr: (i, h) => [1110 + [0, 26, 8, 34, 14, 30][i % 6], 430 + i * 86, 0, i === h ? 1.1 : 1],
    art: skyArt,
  },
};
/** Estilos que usam a base de temas do CSS (.lq-tm). */
export const THEMED = new Set(['colagem', 'constelacao']);

/* ------------------------------------------------------------------ símbolos dos comandos do mestre */
const GLYPHS = {
  attack: 'M20 2l2 2L10 16l3 3-2 2-3-3-4 4-2-2 4-4-3-3 2-2 3 3z',
  skills: 'M12 1l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z',
  spells: 'M14 1 4 14h6l-2 9 11-14h-7z',
  gmguard: 'M12 1l9 3v7c0 6-4 10-9 12-5-2-9-6-9-12V4z',
  actions: 'M2 4h13v4H2zM2 10h20v4H2zM2 16h10v4H2z',
  battlebg: 'M1 21 8 7l4 7 3-5 8 12zM18 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  roster: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z',
  gcheck: 'M12 1l10 6v10l-10 6L2 17V7zM12 6l-5 8h10z',
  tune: 'M10 1h4l1 4 4-2 2 3-3 3 4 1v4l-4 1 3 3-2 3-4-2-1 4h-4l-1-4-4 2-2-3 3-3-4-1v-4l4-1-3-3 2-3 4 2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  exploremap: 'M1 4l7-2 8 3 7-3v18l-7 2-8-3-7 3zM8 5v11l1 .4V5.4zM15 7.600v11l1 .4V8z',
  interlude: 'M12 1c1 5 7 7 7 14a7 7 0 0 1-14 0c0-4 3-5 4-9l3 5c1-3 1-6 0-10z',
  conversa: 'M2 3h20v13H12l-6 6v-6H2zM6 7v2h12V7zm0 4v2h8v-2z',
  addheroes: 'M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM2 23c0-6 4-9 10-9s10 3 10 9z',
  roll: 'M3 3h18v18H3zM7 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  period: 'M12 1a11 11 0 1 1 0 22 11 11 0 0 1 0-22zM11 5v8l6 4 1.500-2.500-4.500-3V5z',
  rest: 'M12 2 1 21h22zM12 10l5 11H7z',
  editor: 'M16 2l6 6L8 22H2v-6z',
  lock: 'M5 10V7a7 7 0 0 1 14 0v3h2v13H3V10zM8 10h8V7a4 4 0 0 0-8 0z',
  asplayer: 'M12 4c6 0 10 5 11 8-1 3-5 8-11 8S2 15 1 12c1-3 5-8 11-8zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  move: 'M13 3l10 9-10 9v-6H1V9h12z',
  end: 'M4 1h16v3H6v16h14v3H4zM14 6l7 6-7 6v-4H9v-4h5z',
};
const mark = (x) => GLYPHS[x.end ? 'end' : { ADICIONAR: 'roster', AJUSTES: 'tune', DESLOCAMENTO: 'move', 'ROLAR VIAGEM': 'roll' }[x.label] ?? x.cat ?? x.x ?? x.act] ?? '';
/** Símbolo pequeno ao lado do comando. */
export const glyph = (x) => (mark(x) ? `<svg class="lq-gl" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${mark(x)}"/></svg>` : '');
/** Símbolo grande no lugar do retrato: as ferramentas da mesa não têm personagem. */
export const emblem = () => `<div class="lq-emb"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 5l5 5 5-8 5 8 5-5-2 13H4zM4 20h16v3H4z"/></svg></div>`;

/* ------------------------------------------------------------------ símbolos dos elementos */
const ICONS = {
  bolt: ['#ffd93b', 'M14 1 4 14h6l-2 9 11-14h-7z'],
  ice: ['#7fe4ff', 'M11 1h2v7l5-4 1 2-5 4 6 1v2l-6 1 5 4-1 2-5-4v7h-2v-7l-5 4-1-2 5-4-6-1v-2l6-1-5-4 1-2 5 4z'],
  fire: ['#ff7a3d', 'M13 1c1 5 7 7 7 14a8 8 0 0 1-16 0c0-4 3-6 4-9l3 5c2-3 3-6 2-10z'],
  dark: ['#b58cff', 'M12 2C6 2 4 7 4 13v9l4-3 4 3 4-3 4 3v-9c0-6-2-11-8-11z'],
  light: ['#fff3a8', 'M11 1h2v5h-2zM11 18h2v5h-2zM1 11h5v2H1zM18 11h5v2h-5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10z'],
  poison: ['#a6e05a', 'M12 1c4 6 7 9 7 14a7 7 0 0 1-14 0c0-5 3-8 7-14z'],
  air: ['#c9f5e6', 'M2 8h12a3 3 0 1 0-3-3H9a5 5 0 1 1 5 5H2zM2 13h16a4 4 0 1 1-4 4h2a2 2 0 1 0 2-2H2z'],
  earth: ['#d9a566', 'M2 21 9 6l4 8 3-5 6 12z'],
  physical: ['#e8e4f5', 'M20 2l2 2L10 16l3 3-2 2-3-3-4 4-2-2 4-4-3-3 2-2 3 3z'],
};
export function element(type) {
  const it = ICONS[type];
  return it ? { color: it[0], html: `<span class="lq-ic" style="--lq-e:${it[0]}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="${it[1]}"/></svg></span>` } : null;
}
