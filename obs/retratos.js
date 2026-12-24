'use strict';
/*
 * Página dos retratos para o OBS. Lê o arquivo que o mestre grava e redesenha só o que mudou.
 * Nomes e condições entram sempre como texto. Se os dados pararem de chegar, fica o último estado.
 */
// a janela avulsa (portraits.mjs) não tem endereço próprio: ela diz onde está e o que mostrar
const here = globalThis.oscRetratos?.href ?? location.href;
const q = new URL(here).searchParams;
const key = q.get('k') ?? '';
const STYLES = ['pinceladas', 'pixel', 'olhar', 'colagem', 'constelacao'];
const TEXTURES = ['seca', 'nanquim', 'aquarela', 'giz', 'spray'];
const root = new URL('../../../', here);
const out = document.getElementById('sai');
const shown = new Map();
let state = null;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const text = (v) => String(v ?? '').slice(0, 60);
const color = (v, other) => (/^#[0-9a-f]{6}$/i.test(v) ? v : other);
function make(tag, name = '', content = '') {
  const el = document.createElementNS('http://www.w3.org/1999/xhtml', tag); // a página é um SVG
  if (name) el.className = name;
  if (content !== '') el.textContent = content;
  return el;
}
function source(path) {
  try {
    const url = new URL(String(path ?? ''), root);
    return /^https?:$/.test(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}
/** Imagem ou vídeo mudo, conforme o arquivo do herói. */
function picture(path, name) {
  const src = source(path);
  const film = /\.(webm|mp4|m4v)(\?|$)/i.test(src);
  const el = make(film ? 'video' : 'img', name);
  if (film) Object.assign(el, { muted: true, loop: true, autoplay: true, playsInline: true });
  else el.alt = '';
  el.src = src;
  return el;
}

function bar(kind, [value, max], crisis) {
  const p = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const el = make('span', `lq-bx ${kind}${crisis ? ' lq-cr' : ''}`);
  el.append(make('i'));
  const blocks = make('span');
  for (let i = 0; i < 10; i++) blocks.append(make('s'));
  el.append(blocks);
  setBar(el, p);
  return el;
}
function setBar(el, p) {
  el.style.setProperty('--lq-w', `${p}%`);
  el.style.setProperty('--lq-v', `${p}%`);
  el.classList.toggle('lq-zero', p <= 0);
  [...el.lastElementChild.children].forEach((s, i) => s.classList.toggle('lq-ch', i < Math.ceil(p / 10)));
}
function row(label, kind, pair, crisis) {
  const el = make('div', `lq-ro ${kind}`);
  const u = make('u', '', String(num(pair[0])));
  u.append(make('s', '', `/${num(pair[1])}`));
  el.append(make('span', '', label), bar(kind, pair.map(num), crisis), u);
  return el;
}

function build(h, theme, i) {
  const token = q.get('corte') === 'token';
  const style = STYLES.includes(q.get('estilo')) ? q.get('estilo') : STYLES.includes(theme.estilo) ? theme.estilo : STYLES[0];
  const acting = h.situacao === 'agindo';
  const el = make('div', ['lq-ob', `lq-${style}`, /col|con/.test(style) && 'lq-tm', token && 'lq-tk', q.get('vida') === 'cima' && 'lq-cima', acting && 'lq-acao', h.caido && 'lq-caido', q.get('pm') === '0' && 'lq-semPM', q.get('det') === '0' && 'lq-semDet'].filter(Boolean).join(' '));
  el.dataset.lqTx = TEXTURES.includes(theme.textura) ? theme.textura : 'seca';
  el.dataset.signo = String(i % 4);
  const [b, p, n] = theme.cores ?? [];
  el.style.setProperty('--lq-b', color(b, '#2f3cf2'));
  el.style.setProperty('--lq-p', color(acting && h.cor, color(p, '#ff2f9e')));
  el.style.setProperty('--lq-nb', color(n, '#5ef0ff'));

  const tags = make('div', 'lq-st');
  const list = [h.caido ? ['CAÍDO', 'lq-kk'] : acting ? ['AGINDO', 'lq-ac'] : h.situacao === 'mira' ? ['NA MIRA', 'lq-ac'] : null, h.crise && ['CRISE', ''], ...(h.condicoes ?? []).slice(0, 4).map((c) => [text(c).toUpperCase(), ''])].filter(Boolean);
  for (const [label, kind] of list) tags.append(make('span', kind, label));

  const card = make('div', `lq-cd${acting || h.situacao === 'mira' ? ' lq-on' : ''}${h.crise ? ' lq-cz' : ''}`);
  if (!token) {
    const eye = make('div', 'lq-ey');
    const img = picture(h.arte?.olhar, 'lq-olho');
    const o = { x: 0.5, y: 0.18, h: 0.2, ...h.olhar };
    const size = Math.max(0.04, num(o.h));
    Object.assign(img.style, { height: `${100 / size}%`, top: `${(-num(o.y) / size) * 100}%`, transform: `translateX(${-num(o.x) * 100}%)` });
    eye.append(img);
    card.append(eye);
  }
  const foot = make('p');
  foot.append(make('span', '', `PI ${num(h.pi)}`), make('span', '', `PF ${num(h.pf)}`));
  card.append(make('b', 'lq-nome', text(h.nome)), row('PV', 'lq-v', h.pv, h.crise), row('PM', 'lq-m', h.pm), foot);

  const box = make('div', 'lq-cx');
  if (token) {
    const plate = make('div', 'lq-pl2');
    plate.append(card);
    box.append(picture(h.arte?.token, 'lq-fig'), plate);
  } else box.append(card);
  el.append(tags, box);
  return el;
}

/** Nome comprido encolhe até caber. */
function fitName(el) {
  const name = el.querySelector('.lq-nome');
  if (name.scrollWidth > name.clientWidth) name.style.fontSize = `${Math.max(0.6, name.clientWidth / name.scrollWidth) * parseFloat(getComputedStyle(name).fontSize)}px`;
}

function draw(data) {
  const want = q.get('heroi') ?? 'grupo';
  const all = Array.isArray(data.herois) ? data.herois : [];
  const list = want === 'grupo' ? all : all.filter((h) => h.id === want);
  if (!list.length) return; // herói fora do grupo por um instante: mantém o que já estava
  const ids = new Set(list.map((h) => h.id));
  for (const [id, old] of shown) if (!ids.has(id)) { old.el.remove(); shown.delete(id); }
  list.forEach((h) => {
    const mark = JSON.stringify([h, data.tema]);
    const old = shown.get(h.id);
    if (old?.mark === mark) return;
    const el = build(h, data.tema ?? {}, all.indexOf(h));
    if (old) {
      // a barra parte do valor antigo e desce até o novo
      const from = [...old.el.querySelectorAll('.lq-bx')].map((b) => parseFloat(b.style.getPropertyValue('--lq-w')));
      const bars = [...el.querySelectorAll('.lq-bx')];
      const to = bars.map((b) => parseFloat(b.style.getPropertyValue('--lq-w')));
      bars.forEach((b, i) => setBar(b, from[i] ?? to[i]));
      old.el.replaceWith(el);
      void el.offsetWidth;
      bars.forEach((b, i) => setBar(b, to[i]));
      if (num(h.pv?.[0]) < num(old.h.pv?.[0])) el.classList.add('lq-dano');
    } else out.append(el);
    shown.set(h.id, { el, mark, h });
    document.fonts.ready.then(() => fitName(el));
  });
}

async function refresh() {
  try {
    const answer = await fetch(new URL(`../storage/obs-retratos-${key}.json`, here), { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4500) });
    if (answer.ok) {
      const data = await answer.json();
      if (data?.v === 1) {
        state = data;
        draw(data);
      }
    }
  } catch {
    // uma leitura interrompida mantém o último retrato da live
  } finally {
    setTimeout(refresh, 1000);
  }
}

// "Testar dano", na janela do mestre: só nesta prévia, por dois segundos
addEventListener('message', (ev) => {
  if (ev.origin !== location.origin || ev.data?.oscRetratos !== 'dano' || !state) return;
  const hurt = structuredClone(state);
  for (const h of hurt.herois) h.pv[0] = Math.max(0, num(h.pv[0]) - 15);
  draw(hurt);
  setTimeout(() => draw(state), 2000);
});

if (/^[a-zA-Z0-9]{16}$/.test(key)) refresh();
