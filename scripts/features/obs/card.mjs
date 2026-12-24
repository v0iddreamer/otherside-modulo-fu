/**
 * O quadro de um herói como imagem pronta (PNG), para o OBS.
 *
 * O quadro é HTML com o CSS do Leque: aqui ele vira um SVG autossuficiente (fontes, tinta e arte embutidas) e
 * o canvas fotografa esse SVG. Só entram as regras que o quadro usa; o resto do CSS ficaria pesado à toa.
 */
import { MODULE_ID, esc, route } from '../../util.mjs';
import { bar, chip, percent } from '../leque/hud.mjs';
import { THEMED } from '../leque/styles.mjs';

/** Lado do quadro. */
export const SIDE = 520;
const SHEETS = ['leque', 'leque-obs'];
const url = (path) => new URL(route(`modules/${MODULE_ID}/styles/${path}`), location.origin).href;

/* ------------------------------------------------------------------ arquivos embutidos */
const files = new Map();
const keep = (key, make) => {
  if (!files.has(key)) files.set(key, make().catch((err) => { files.delete(key); throw err; }));
  return files.get(key);
};
const asData = (href) => keep(href, async () => {
  const answer = await fetch(href);
  if (!answer.ok) throw Error(`${href}: ${answer.status}`);
  const blob = await answer.blob();
  return new Promise((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });
});
const rulesOf = (name) => keep(`css:${name}`, async () => {
  const answer = await fetch(url(`${name}.css`));
  if (!answer.ok) throw Error(`${name}.css: ${answer.status}`);
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(await answer.text());
  return [...sheet.cssRules];
});

/** As regras que tocam o quadro, com cada imagem e fonte dentro do próprio texto. */
async function cssFor(card) {
  const all = (await Promise.all(SHEETS.map(rulesOf))).flat();
  const nodes = [card, ...card.querySelectorAll('*')];
  const touches = (selector) => selector.split(/,(?![^(]*\))/).some((one) => {
    const plain = one.replace(/::?(before|after)\b/g, '').trim();
    if (plain === ':root') return true;
    try {
      return nodes.some((n) => n.matches(plain));
    } catch {
      return false;
    }
  });
  const rules = all.filter((r) => r instanceof CSSStyleRule && touches(r.selectorText)).map((r) => r.cssText);
  let css = rules.join('\n');
  const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  css = css.replace(/(--[\w-]+):\s*url\([^)]*\);?/g, (whole, name) => (used.has(name) ? whole : ''));
  const fonts = all.filter((r) => r instanceof CSSFontFaceRule && css.includes(r.style.getPropertyValue('font-family').replace(/["']/g, ''))).map((r) => r.cssText);
  css = `${fonts.join('\n')}\n${css}`;
  const links = [...new Set([...css.matchAll(/url\("?([^")]+)"?\)/g)].map((m) => m[1]))].filter((x) => !/^(data:|#)/.test(x));
  const data = await Promise.all(links.map((x) => asData(new URL(x, url('leque.css')).href)));
  links.forEach((x, i) => { css = css.replaceAll(`url("${x}")`, `url("${data[i]}")`).replaceAll(`url(${x})`, `url("${data[i]}")`); });
  return css;
}

/* ------------------------------------------------------------------ arte */
/** Imagem ou vídeo do herói, pronto para desenhar. Nada: a arte não pôde ser lida (outro site sem permissão). */
const source = (src) => keep(`arte:${src}`, async () => {
  if (/\.(webm|mp4|m4v)(\?|$)/i.test(src)) {
    const v = Object.assign(document.createElement('video'), { crossOrigin: 'anonymous', muted: true, preload: 'auto', src });
    await new Promise((done, fail) => { v.onloadeddata = done; v.onerror = () => fail(Error(`vídeo ilegível: ${src}`)); });
    return { el: v, w: v.videoWidth, h: v.videoHeight };
  }
  const el = Object.assign(new Image(), { crossOrigin: 'anonymous', src });
  await el.decode();
  return { el, w: el.naturalWidth || 512, h: el.naturalHeight || 512 };
});

/** Recorta a arte no tamanho exato do espaço da foto. */
async function photo(h, crop, w, high) {
  const { el, w: aw, h: ah } = await source(crop === 'token' ? h.arte.token : h.arte.olhar);
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: high });
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (crop === 'token') {
    const k = Math.min(w / aw, high / ah);
    ctx.drawImage(el, (w - aw * k) / 2, high - ah * k, aw * k, ah * k);
  } else {
    // o olhar é uma faixa; o rosto abre a mesma faixa para cima e para baixo
    const o = h.olhar;
    const tall = Math.max(0.04, o.h) * (crop === 'olhar' ? high / 190 : 2.3);
    const k = high / (tall * ah);
    const y = o.y - (tall - o.h) * (crop === 'olhar' ? 0.5 : 0.52);
    ctx.drawImage(el, w / 2 - o.x * aw * k, -Math.max(crop === 'olhar' ? -1 : 0, y) * ah * k, aw * k, ah * k);
  }
  return cv.toDataURL('image/webp', 0.95);
}

/* ------------------------------------------------------------------ quadro */
function markup(h, theme, look) {
  const style = look.style || theme.estilo;
  const acting = h.situacao === 'agindo';
  const tags = [h.caido ? ['CAÍDO', 'lq-kk'] : acting ? ['AGINDO', 'lq-ac'] : h.situacao === 'mira' ? ['NA MIRA', 'lq-ac'] : null, h.crise && ['CRISE', 'lq-cs'], ...h.condicoes.slice(0, 4).map((c) => [c.toLocaleUpperCase('pt-BR'), ''])].filter(Boolean);
  const row = (label, kind, [value, max], crisis) => `<div class="lq-ro ${kind}"><span>${label}</span>${bar(percent({ value, max }), `${kind}${crisis ? ' lq-cr' : ''}`)}<u>${value}<s>/${max}</s></u></div>`;
  const [b, p, n] = theme.cores;
  const names = ['lq-ob', `lq-${style}`, THEMED.has(style) && 'lq-tm', `lq-c-${look.crop}`, look.back === 'nada' && 'lq-vazado', acting && 'lq-acao', h.caido && 'lq-caido'].filter(Boolean).join(' ');
  return `<div class="${names}" data-lq-tx="${esc(theme.textura)}" style="--lq-b:${b};--lq-p:${h.cor ?? p};--lq-nb:${n}">
    <div class="lq-foto"><div class="lq-st">${tags.map(([t, k]) => `<span class="${k}">${esc(t)}</span>`).join('')}</div></div>
    <div class="lq-dados"><div class="lq-topo"><b class="lq-nome">${esc(h.nome)}</b>${look.extra ? `${h.pi === null ? '' : chip('lq-pi', 'PI', h.pi)}${chip('lq-pf', 'PF', h.pf)}` : ''}</div>
    ${look.ident && h.identidade ? `<small class="lq-idt">${esc(h.identidade)}</small>` : ''}${row('PV', 'lq-v', h.pv, h.crise)}${look.mp ? row('PM', 'lq-m', h.pm) : ''}</div></div>`;
}

async function shoot(card, css) {
  const xml = new XMLSerializer().serializeToString(card);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}"><style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const cv = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE });
  cv.getContext('2d').drawImage(img, 0, 0);
  return new Promise((done, fail) => cv.toBlob((b) => (b ? done(b) : fail(Error('a imagem saiu vazia'))), 'image/png'));
}

/** Imagem do quadro de um herói. */
export async function heroImage(h, theme, look) {
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-9999px;top:0;width:${SIDE}px;height:${SIDE}px;visibility:hidden`;
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = markup(h, theme, look);
  const card = shadow.firstElementChild;
  const css = await cssFor(card);
  // montado fora da tela só para medir: nome comprido encolhe, a foto ocupa o que sobrar
  shadow.append(Object.assign(document.createElement('style'), { textContent: css.replaceAll(':root', ':host') }));
  document.body.append(host);
  try {
    const name = card.querySelector('.lq-nome');
    await document.fonts.load(getComputedStyle(name).font).catch(() => {});
    if (name.scrollWidth > name.clientWidth) name.style.fontSize = `${Math.max(0.55, name.clientWidth / name.scrollWidth) * parseFloat(getComputedStyle(name).fontSize)}px`;
    const box = card.querySelector('.lq-foto');
    try {
      const img = document.createElement('img');
      img.src = await photo(h, look.crop, box.clientWidth, box.clientHeight);
      box.prepend(img);
    } catch (err) {
      console.warn(`${MODULE_ID} | retrato do OBS sem arte`, err);
      box.prepend(Object.assign(document.createElement('strong'), { textContent: h.nome.slice(0, 1) }));
    }
  } finally {
    host.remove();
  }
  return shoot(card, css);
}
