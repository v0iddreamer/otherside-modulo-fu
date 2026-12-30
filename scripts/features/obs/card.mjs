/**
 * O quadro de um herói como imagem pronta (PNG), para o OBS.
 *
 * O quadro é HTML com o CSS do Leque: aqui ele vira um SVG autossuficiente (fontes, tinta e arte embutidas) e
 * o canvas fotografa esse SVG. Só entram as regras que o quadro usa; o resto do CSS ficaria pesado à toa.
 */
import { MODULE_ID, esc, route } from '../../util.mjs';
import { bar, conditions, percent, points } from '../leque/hud.mjs';
import { THEMED } from '../leque/styles.mjs';

/**
 * Formatos. webcam: transparente, feito para ficar por cima da moldura da câmera do jogador. A faixa tem a largura
 * da moldura e cobre a borda de baixo; o avatar fica em pé atrás dela e só ele passa um pouco para o lado.
 * cartao: a peça inteira do jogador, com um furo de 600 por 338 (16:9) para a câmera, que fica atrás no OBS.
 * quadro: a ficha solta; a altura cresce com o token inteiro.
 */
const SIZES = { webcam: [640, 560], cartao: [980, 480] };
export const size = (look) => SIZES[look.format] ?? [520, look.crop === 'token' ? 800 : 600];
const SHEETS = ['leque', 'leque-obs', 'leque-variacoes', 'leque-tinta', 'leque-atlas', 'leque-bordado', 'leque-olhar', 'leque-manga', 'leque-papel', 'leque-pixel', 'leque-terror'];
const url = (path) => new URL(route(`modules/${MODULE_ID}/styles/${path}`), location.origin).href;

/* ------------------------------------------------------------------ arquivos embutidos */
const files = new Map();
const keep = (key, make, retry = 0) => {
  if (!files.has(key)) files.set(key, make().catch((err) => { setTimeout(() => files.delete(key), retry); throw err; }));
  return files.get(key);
};
/** Uma imagem que o servidor nunca responde não pode prender os outros quadros: passado o prazo, conta como ilegível. */
const LIMIT = 6000;
export const inTime = (work, what) => {
  let clock;
  const late = new Promise((_, fail) => { clock = setTimeout(() => fail(Error(`demorou demais: ${what}`)), LIMIT); });
  return Promise.race([work, late]).finally(() => clearTimeout(clock));
};
/** Arte ilegível não é pedida de novo a cada golpe: só depois de um minuto. */
const RETRY = 60000;
const asData = (href) => keep(href, async () => {
  const answer = await fetch(href, { signal: AbortSignal.timeout(LIMIT) });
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
const source = (src) => keep(`arte:${src}`, () => inTime(readArt(src), src), RETRY);
async function readArt(src) {
  if (/\.(webm|mp4|m4v)(\?|$)/i.test(src)) {
    const v = Object.assign(document.createElement('video'), { crossOrigin: 'anonymous', muted: true, preload: 'auto', src });
    await new Promise((done, fail) => { v.onloadeddata = done; v.onerror = () => fail(Error(`vídeo ilegível: ${src}`)); });
    return { el: v, w: v.videoWidth, h: v.videoHeight };
  }
  const el = Object.assign(new Image(), { crossOrigin: 'anonymous', src });
  await new Promise((done, fail) => { el.onload = done; el.onerror = () => fail(Error(`imagem ilegível: ${src}`)); });
  return { el, w: el.naturalWidth || 512, h: el.naturalHeight || 512 };
}

/**
 * Onde a figura está de verdade. A sobra transparente em volta do token não conta.
 * top: onde a cabeça começa. Chifre, antena e ponta de cabelo são finos: ficam acima dela e não encolhem o corpo.
 * cx: o meio da cabeça. Braço aberto ou objeto na mão sobra para o lado sem empurrar o rosto.
 */
export function figure({ el, w, h }) {
  const k = Math.min(1, 200 / Math.max(w, h));
  const cv = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(el, 0, 0, cv.width, cv.height);
  const { data } = ctx.getImageData(0, 0, cv.width, cv.height);
  let [x0, x1] = [cv.width, -1];
  // de cada linha, o maior trecho cheio sem interrupção
  const rows = [];
  for (let y = 0; y < cv.height; y++) {
    let best = null;
    for (let x = 0, from = -1; x <= cv.width; x++) {
      const full = x < cv.width && data[(y * cv.width + x) * 4 + 3] >= 24;
      if (full) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        if (from < 0) from = x;
      } else if (from >= 0) {
        if (!best || x - from > best.size) best = { size: x - from, mid: (x + from) / 2 };
        from = -1;
      }
    }
    if (best) rows.push({ y, ...best });
  }
  if (!rows.length) return null;
  const y0 = rows[0].y;
  const y1 = rows.at(-1).y + 1;
  const tall = y1 - y0;
  // uma figura fina por inteiro (bastão, espírito) não tem linha larga: vale o alto dela
  const wide = Math.min(tall * 0.24, Math.max(...rows.map((r) => r.size)) * 0.6);
  const top = Math.min(rows.find((r) => r.size >= wide).y, y0 + tall * 0.4);
  const head = rows.filter((r) => r.y >= top && r.y <= top + (y1 - top) * 0.3).map((r) => r.mid).sort((p, q) => p - q);
  return { x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: tall / k, top: top / k, cx: head[head.length >> 1] / k };
}

/** Herói sem token próprio na foto de corpo inteiro: id → true quando valeu a arte da ficha. */
export const borrowed = new Map();
/** A primeira imagem que abre e tem alguma coisa desenhada. */
async function wholeBody(h) {
  for (const src of [...h.arte.token, h.arte.olhar]) {
    try {
      const art = await source(src);
      const box = figure(art);
      if (!box) continue;
      borrowed.set(h.id, !h.arte.token.includes(src));
      return { ...art, box };
    } catch (err) {
      console.warn(`${MODULE_ID} | token do OBS`, err);
    }
  }
  throw Error('nenhuma imagem do token abriu');
}

/**
 * O lugar do avatar em cada formato: x é o centro da cabeça, tall a altura do corpo, igual para todos os heróis.
 * O que passa disso (chifre para cima, braços para os lados) aparece até a borda da imagem.
 */
const STAND = { webcam: { x: 440, tall: 300 }, cartao: { x: 800, tall: 300 } };
const stand = (look, w, high) => {
  const at = STAND[look.format];
  if (!at) return { x: w / 2, tall: high * 0.78 };
  return look.side === 'esquerda' ? { ...at, x: w - at.x } : at;
};

/** Recorta a arte no tamanho exato do espaço da foto. */
async function photo(h, crop, w, high, look) {
  const { el, w: aw, h: ah, box } = await (crop === 'token' ? wholeBody(h) : source(h.arte.olhar));
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: high });
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (crop === 'token') {
    const { x, tall } = stand(look, w, high);
    const own = h.ajuste ?? {};
    // só encolhe se o chifre não couber na imagem; o ajuste do mestre vem por cima
    const k = Math.min(tall / (box.y + box.h - box.top), (high - 10) / box.h) * (own.s ?? 1);
    // encosta para dentro quem ainda cabe na largura, para a mão não sair cortada
    const free = x - (box.cx - box.x) * k;
    const left = box.w * k <= w ? Math.min(w - box.w * k, Math.max(0, free)) : free;
    ctx.drawImage(el, left - box.x * k + (own.x ?? 0) * tall, high - (box.y + box.h) * k + (own.y ?? 0) * tall, aw * k, ah * k);
  } else {
    // o olhar é uma faixa; o rosto abre a mesma faixa para cima e para baixo
    const o = h.olhar;
    const band = Math.max(0.04, o.h) * (crop === 'olhar' ? high / 190 : 2.3);
    const k = high / (band * ah);
    const y = o.y - (band - o.h) * (crop === 'olhar' ? 0.5 : 0.52);
    ctx.drawImage(el, w / 2 - o.x * aw * k, -Math.max(crop === 'olhar' ? -1 : 0, y) * ah * k, aw * k, ah * k);
  }
  return cv.toDataURL('image/webp', 0.95);
}

/* ------------------------------------------------------------------ quadro */
function markup(h, theme, look) {
  const style = look.style || theme.estilo;
  // um retrato pode ter estilo diferente do da mesa: aí vale a variação padrão dele
  const variant = style === theme.estilo ? `data-lq-var="${esc(theme.variacao)}"` : '';
  const acting = h.situacao === 'agindo';
  const tags = [h.caido ? ['CAÍDO', 'lq-kk'] : acting ? ['AGINDO', 'lq-ac'] : h.situacao === 'mira' ? ['NA MIRA', 'lq-ac'] : null, h.crise && ['CRISE', 'lq-cs']].filter(Boolean);
  const states = `<div class="lq-st">${tags.map(([t, k]) => `<span class="${k}">${esc(t)}</span>`).join('')}${conditions(h.condicoes, 2, theme.anel)}</div>`;
  const row = (label, kind, [value, max], crisis) => `<div class="lq-ro ${kind}"><span>${label}</span>${bar(percent({ value, max }), `${kind}${crisis ? ' lq-cr' : ''}`)}<u>${value}<s>/${max}</s></u></div>`;
  const [w, high] = size(look);
  const colors = { ...theme.tons, ...(h.cor && { '--lq-p': h.cor }) };
  const vars = `${Object.entries(colors).map(([k, v]) => `${k}:${v}`).join(';')};width:${w}px;height:${high}px`;
  const face = [acting && 'lq-acao', h.caido && 'lq-caido'];
  if (look.format === 'cartao') {
    const names = ['lq-ob', 'lq-ct', `lq-${style}`, THEMED.has(style) && 'lq-tm', look.side === 'esquerda' && 'lq-esq', ...face].filter(Boolean).join(' ');
    return `<div class="${names}" data-lq-tx="${esc(theme.textura)}" ${variant} style="${vars}"><div class="lq-chapa"><i></i><i></i></div><div class="lq-fundo"></div><div class="lq-furo"><i></i><i></i><i></i><i></i></div><div class="lq-foto"></div>
      <div class="lq-cab"><b class="lq-nome">${esc(h.nome)}</b>${look.ident && h.identidade ? `<small class="lq-idt">${esc(h.identidade)}</small>` : ''}</div>
      ${states}
      <div class="lq-dados">${row('PV', 'lq-v', h.pv, h.crise)}${look.mp ? row('PM', 'lq-m', h.pm) : ''}${look.extra ? points(h.pi, h.pf) : ''}</div></div>`;
  }
  if (look.format === 'webcam') {
    const names = ['lq-ob', 'lq-wc', `lq-${style}`, THEMED.has(style) && 'lq-tm', look.side === 'esquerda' && 'lq-esq', ...face].filter(Boolean).join(' ');
    return `<div class="${names}" data-lq-tx="${esc(theme.textura)}" ${variant} style="${vars}"><div class="lq-foto"></div>
      ${states}
      <div class="lq-faixa"><i></i><div class="lq-dados">${row('PV', 'lq-v', h.pv, h.crise)}
        <div class="lq-dupla">${look.mp ? row('PM', 'lq-m', h.pm) : ''}${look.extra ? points(h.pi, h.pf) : ''}</div></div></div></div>`;
  }
  const names = ['lq-ob', `lq-${style}`, THEMED.has(style) && 'lq-tm', `lq-c-${look.crop}`, look.back === 'nada' && 'lq-vazado', acting && 'lq-acao', h.caido && 'lq-caido'].filter(Boolean).join(' ');
  return `<div class="${names}" data-lq-tx="${esc(theme.textura)}" ${variant} style="${vars}">
    <div class="lq-foto">${states}</div>
    <div class="lq-dados"><div class="lq-topo"><div><b class="lq-nome">${esc(h.nome)}</b>${look.ident && h.identidade ? `<small class="lq-idt">${esc(h.identidade)}</small>` : ''}</div></div>
    ${row('PV', 'lq-v', h.pv, h.crise)}${look.mp ? row('PM', 'lq-m', h.pm) : ''}${look.extra ? points(h.pi, h.pf) : ''}</div></div>`;
}

async function shoot(card, css, [w, high]) {
  const xml = new XMLSerializer().serializeToString(card);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${high}"><style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: high });
  cv.getContext('2d').drawImage(img, 0, 0);
  return new Promise((done, fail) => cv.toBlob((b) => (b ? done(b) : fail(Error('a imagem saiu vazia'))), 'image/png'));
}

/** Imagem do quadro de um herói. */
export async function heroImage(h, theme, look) {
  const [wide, high] = size(look);
  const crop = SIZES[look.format] ? 'token' : look.crop;
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-9999px;top:0;width:${wide}px;height:${high}px;visibility:hidden`;
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = markup(h, theme, look);
  const card = shadow.firstElementChild;
  // a letra que entra no lugar de uma arte ilegível também precisa das regras dela
  const initial = Object.assign(document.createElement('strong'), { textContent: h.nome.slice(0, 1) });
  card.querySelector('.lq-foto').prepend(initial, document.createElement('img'));
  const css = await cssFor(card);
  // ícone que não pôde ser lido vira a sigla da condição
  await Promise.all([...card.querySelectorAll('.lq-cn img')].map(async (img) => {
    try {
      img.src = await asData(new URL(route(img.getAttribute('src')), location.origin).href);
      await img.decode();
    } catch {
      img.replaceWith(Object.assign(document.createElement('b'), { textContent: img.alt }));
    }
  }));
  initial.nextSibling.remove();
  initial.remove();
  // montado fora da tela só para medir: nome comprido encolhe, a foto ocupa o que sobrar
  shadow.append(Object.assign(document.createElement('style'), { textContent: css.replaceAll(':root', ':host') }));
  document.body.append(host);
  try {
    const name = card.querySelector('.lq-nome');
    await document.fonts.load(getComputedStyle(card.querySelector('u')).font).catch(() => {});
    if (name) await document.fonts.load(getComputedStyle(name).font).catch(() => {});
    if (name) name.style.overflow = 'hidden'; // só assim a largura inteira do nome é contada
    if (name && name.scrollWidth > name.clientWidth) name.style.fontSize = `${Math.max(0.55, name.clientWidth / name.scrollWidth) * parseFloat(getComputedStyle(name).fontSize)}px`;
    if (name) name.style.overflow = '';
    // nome comprido no cartão: sobrando espaço para uma letra só, a Identidade sai
    const ident = look.format === 'cartao' && card.querySelector('.lq-idt');
    if (ident && ident.scrollWidth > ident.clientWidth && ident.clientWidth < 60) ident.remove();
    const box = card.querySelector('.lq-foto');
    try {
      const img = document.createElement('img');
      img.src = await photo(h, crop, box.clientWidth, box.clientHeight, look);
      box.prepend(img);
    } catch (err) {
      console.warn(`${MODULE_ID} | retrato do OBS sem arte`, err);
      box.prepend(initial);
    }
  } finally {
    host.remove();
  }
  return shoot(card, css, [wide, high]);
}
