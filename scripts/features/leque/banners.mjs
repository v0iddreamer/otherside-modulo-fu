/**
 * Leque · banners: encontro, vez do herói, vez da criatura, golpe usado, crítico, falha e resultado.
 * Uma faixa, um título e uma arte. O material da faixa (tinta, blocos, lâmina, papel, céu) vem do CSS de cada estilo.
 * Só posição e transparência se mexem: nada é redesenhado a cada quadro.
 */
import { esc } from '../../util.mjs';
import { colorOf } from '../../hero-color.mjs';
import { fitArt } from '../../art-fit.mjs';
import { STYLES, THEMED, letters } from './styles.mjs';
import { currentStyle, readable } from './layout.mjs';
import { eyes, fitEyes } from './eyes.mjs';

const WIDTH = 1920;
const RESULT = { win: ['O combate acabou', 'VITÓRIA'], lose: ['O grupo caiu', 'DERROTA'], end: ['O combate acabou', 'FIM DO CONFLITO'] };

/** O que cada banner diz: olho (linha de cima), título e linha de baixo. */
function words(kind, d) {
  if (kind === 'hero') return d.mine ? [d.name, 'SUA VEZ', d.identity] : ['Vez do herói', d.name, d.identity];
  if (kind === 'foe') return ['Vez da criatura', d.name, [d.turn, d.ultima ? `${d.ultima} Pontos de Ultima` : ''].filter(Boolean).join(' · ')];
  if (kind === 'short') return [d.hero ? 'Vez do herói' : 'Vez da criatura', d.name, d.turn];
  if (kind === 'skill') return [d.who, d.name, d.kind];
  if (kind === 'crit') return [d.name, 'CRÍTICO!', `Dados iguais: ${d.dice}`];
  if (kind === 'fumble') return [d.name, 'FALHA CRÍTICA', `Dados: ${d.dice}`];
  if (kind === 'result') return [...RESULT[d.outcome], `${d.round} rodada${d.round === 1 ? '' : 's'} · ${d.minutes} min`];
  const more = d.foes.length - 4;
  return ['Combate', 'ENCONTRO', d.foes.length ? d.foes.slice(0, 4).join(' · ') + (more > 0 ? ` · +${more}` : '') : 'Criaturas à frente'];
}

export function bannerHtml(kind, d) {
  const { style } = currentStyle();
  const [kick, title, sub] = words(kind, d);
  const big = kind === 'hero' || kind === 'foe';
  const eye = big && STYLES[style].eye && d.actor;
  const art = !big || !d.art ? '' : eye ? eyes(d.actor, d.art) : `<img class="lq-arte" src="${esc(d.art)}" ${d.frame ?? ''} alt="">`;
  const rows = (d.rows ?? []).map(([label, v]) => `<li><small>${esc(label)}</small><b>${esc(v.name)}</b><u>${esc(v.value)}</u></li>`).join('');
  const tone = kind === 'result' ? `is-${d.outcome}` : kind === 'foe' || d.foe || (kind === 'short' && !d.hero) ? 'is-foe' : '';
  return `<div class="osc-ci lq-bn lq-bn-${kind} ${tone} lq-${style}${THEMED.has(style) ? ' lq-tm' : ''}${big ? ' lq-bn-grande' : ''}">
    ${kind === 'short' || kind === 'skill' ? '' : '<i class="lq-bn-luz"></i>'}
    <div class="lq-bn-faixa"><i class="lq-b1"></i><i class="lq-b2"></i><i class="lq-b3"></i>${eye ? `<div class="lq-bn-olhos">${art}</div>` : ''}</div>
    ${art && !eye ? `<div class="lq-bn-arte"><div>${art}</div></div>` : ''}
    <div class="lq-bn-txt">${d.icon ? `<img class="lq-bn-icone" src="${esc(d.icon)}" alt="">` : ''}<small>${esc(kick)}</small><b>${STYLES[style].paper ? letters(title) : esc(title)}</b>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
    ${rows ? `<ul class="lq-bn-lista">${rows}</ul>` : ''}</div>`;
}

/** O banner ocupa o lugar da HUD, entre as barras do Foundry, e nada passa por cima delas. */
export function placeBanner(layer) {
  const st = document.getElementById('lq-st');
  const r = st && !st.hidden ? st.getBoundingClientRect() : null;
  const box = r?.width > 200 ? r : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  const k = box.width / WIDTH;
  Object.assign(layer.style, { inset: 'auto', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  Object.assign(layer.firstElementChild.style, { left: 0, top: 0, width: `${WIDTH}px`, height: `${box.height / k}px`, transformOrigin: '0 0', transform: `scale(${k})` });
}

export function clearBanner(layer) {
  for (const p of ['inset', 'width', 'height']) layer.style[p] = '';
  for (const p of ['left', 'top', 'width', 'height', 'transformOrigin', 'transform']) layer.firstElementChild.style[p] = '';
}

/** Depois de entrar na página: cor do herói, arte encaixada e título na largura da faixa. */
export async function dressBanner(layer, d) {
  const el = layer.querySelector('.lq-bn');
  if (!el) return;
  if (d.tone && d.actor) el.style.setProperty('--lq-p', readable(colorOf(d.actor), 'p'));
  const title = el.querySelector('.lq-bn-txt b');
  title.style.setProperty('--lq-cabe', Math.min(1, title.parentElement.clientWidth / Math.max(1, title.scrollWidth)).toFixed(3));
  fitEyes(el);
  const art = el.querySelector('.lq-arte');
  if (art) await Promise.race([fitArt(art, { fill: 0.98, maxW: 1.1 }), new Promise((r) => setTimeout(r, 250))]);
}
