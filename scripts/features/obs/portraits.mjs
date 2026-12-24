/**
 * Retratos para o OBS: vida e status de cada herói em uma página solta, de fundo transparente.
 *
 * O computador do mestre ativo grava um JSON na pasta persistente do módulo; a página obs/retratos.svg lê
 * esse arquivo uma vez por segundo, sem login no Foundry. O arquivo só leva o que já aparece na live:
 * heróis, nunca criaturas, anotações ou alvos ainda em escolha.
 *
 * A página é SVG porque, desde a 14.361, o Foundry entrega todo .html como texto puro.
 */
import { MODULE_ID, esc, route, setting, streamOn, warn } from '../../util.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import * as FU from '../../fu.mjs';
import { actorKey } from '../../state/combat.mjs';
import { colorOf } from '../../hero-color.mjs';
import { eyesOf, guessEyes, adjustEyes } from '../leque/eyes.mjs';
import { currentStyle, currentColors, readable, LEQUE_STYLES } from '../leque/layout.mjs';

const EVERY = 1000;
const HOOKS = ['updateActor', 'createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect', 'createCombat', 'updateCombat', 'createCombatant', 'updateCombatant', 'deleteCombatant', 'deleteCombat', `${MODULE_ID}.golpe`];

/** O mestre ativo grava; a tela da transmissão, nunca. */
const allowed = () => game.user.isGM && isActiveGM() && !streamOn();

export function newCode() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  while (out.length < 16) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && out.length < 16) out += abc[b % 62];
  return out;
}

let confirmed = () => new Set();
let timer = 0;
let busy = false;
let last = 0;
let sent = '';
let failed = false;

function heroes() {
  const combat = FU.activeCombat();
  const party = combat ? FU.partyOf(combat) : [];
  if (party.length) return party.map((c) => ({ actor: c.actor, combatant: c }));
  return game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner).map((actor) => ({ actor, combatant: null }));
}

async function eyes(actor, src) {
  const own = eyesOf(actor);
  if (own) return own;
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
    return await guessEyes(img);
  } catch {
    return { x: 0.5, y: 0.18, h: 0.2 };
  }
}

/** Só o que a live pode ver. */
export async function snapshot() {
  const combat = FU.activeCombat();
  const active = combat ? FU.activeCombatant(combat) : null;
  const aimed = confirmed();
  const { style, texture } = currentStyle();
  const list = await Promise.all(heroes().map(async ({ actor, combatant }) => {
    const r = FU.res(actor);
    const art = FU.artOf(actor, combatant);
    const down = r.hp.max > 0 && r.hp.value <= 0;
    const tone = setting('heroColors') !== false && colorOf(actor);
    return {
      id: actor.id, nome: actor.name,
      arte: { olhar: art, token: actor.prototypeToken?.texture?.src || art },
      olhar: await eyes(actor, art),
      pv: [r.hp.value, r.hp.max], pm: [r.mp.value, r.mp.max], pi: r.ip.value, pf: r.fp,
      crise: !down && FU.inCrisis(actor), caido: down,
      situacao: active && combatant?.id === active.id ? 'agindo' : aimed.has(actorKey(actor)) ? 'mira' : '',
      cor: tone ? readable(tone, 'p') : null,
      condicoes: FU.statusIcons(actor).filter((x) => x.id !== 'crisis' && x.id !== 'ko').map((x) => x.label),
    };
  }));
  return { v: 1, tema: { estilo: style, textura: texture, cores: currentColors() }, herois: list };
}

export const fileName = (key) => `obs-retratos-${key}.json`;

async function write(force = false) {
  if (busy) return queue();
  busy = true;
  try {
    const data = await snapshot();
    const body = JSON.stringify(data);
    if (body === sent && !force) return;
    const picker = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    if (!picker?.uploadPersistent) throw Error('Este Foundry não oferece gravação persistente.');
    const name = fileName(setting('obsKey'));
    last = Date.now();
    const file = new File([JSON.stringify({ ...data, t: last })], name, { type: 'application/json' });
    const result = await picker.uploadPersistent(MODULE_ID, '', file, {}, { notify: false });
    if (!result || result.error || result.success === false) throw Error(result?.error || 'O servidor recusou a gravação.');
    sent = body;
    failed = false;
  } finally {
    busy = false;
  }
}

/** Junta as mudanças do mesmo instante: no máximo uma gravação por segundo, nunca duas ao mesmo tempo. */
function queue() {
  if (timer || setting('obsOn') !== true || !setting('obsKey') || !allowed()) return;
  timer = setTimeout(async () => {
    timer = 0;
    if (setting('obsOn') !== true || !allowed()) return;
    try {
      await write();
    } catch (err) {
      warn('retratos do OBS', err);
      if (!failed) ui.notifications.warn(`Retratos do OBS: ${err.message}`);
      failed = true; // um aviso só, até voltar a funcionar
    }
  }, Math.max(80, EVERY - (Date.now() - last)));
}

export function link({ hero = 'grupo', crop = 'olhar', above = false, mp = true, extra = true, style = '' } = {}) {
  const url = new URL(route(`modules/${MODULE_ID}/obs/retratos.svg`), location.origin);
  const q = { k: setting('obsKey'), heroi: hero, corte: crop };
  if (above) q.vida = 'cima';
  if (!mp) q.pm = '0';
  if (!extra) q.det = '0';
  if (style) q.estilo = style;
  for (const [k, v] of Object.entries(q)) url.searchParams.set(k, v);
  return url.href;
}

/** Plano B: os mesmos retratos numa janela comum, com fundo verde, para a captura de janela do OBS. */
function openWindow(href, width, height) {
  const w = window.open('', 'osc-retratos', `popup,width=${width},height=${height}`);
  if (!w) return false;
  w.oscRetratos = { href };
  const d = w.document;
  d.head.replaceChildren();
  d.title = 'OtherSide · Retratos';
  d.body.innerHTML = '<div id="sai"></div>';
  d.body.style.cssText = 'margin:0;background:#00ff00';
  for (const css of ['leque', 'leque-obs']) d.head.append(Object.assign(d.createElement('link'), { rel: 'stylesheet', href: new URL(`../styles/${css}.css`, href).href }));
  d.body.append(Object.assign(d.createElement('script'), { src: new URL('retratos.js', href).href }));
  return true;
}

/** Janela do mestre: escolher, ver a página de verdade e copiar o link. */
export async function openPortraits() {
  if (!allowed()) return ui.notifications.warn('Os retratos do OBS são ligados pelo mestre ativo, fora da transmissão.');
  if (document.querySelector('.lq-obs')) return;
  if (!setting('obsKey')) await game.settings.set(MODULE_ID, 'obsKey', newCode());
  const list = heroes().map((h) => h.actor);
  const box = document.createElement('div');
  box.className = 'lq-obs';
  const select = (name, label, options) => `<label><span>${label}</span><select name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>`;
  const check = (name, label, on = true) => `<label class="lq-caixa"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;
  box.innerHTML = `<header><h3>Retratos no OBS</h3><button type="button" data-a="fechar" aria-label="Fechar">✕</button></header>
    <div class="lq-colunas"><form>
      ${check('on', 'Enviar vida e status para o OBS', setting('obsOn') === true)}
      ${select('hero', 'Herói', [...list.map((a) => [a.id, a.name]), ['grupo', 'Grupo todo']])}
      ${select('crop', 'Imagem', [['olhar', 'Só o olhar'], ['token', 'Token inteiro']])}
      ${select('above', 'Vida', [['', 'Embaixo'], ['1', 'Em cima']])}
      ${select('style', 'Estilo', [['', 'Igual à mesa'], ...Object.entries(LEQUE_STYLES)])}
      ${check('mp', 'Mostrar PM')}${check('extra', 'Mostrar PI e PF')}
      <p>No OBS: Fontes, +, Navegador, cole o link. <b class="lq-medida"></b> Depois, encaixe onde quiser na sua cena.</p>
      <output role="status"></output>
      <button type="button" data-a="copiar" class="lq-forte">Copiar link</button>
      <button type="button" data-a="janela">Abrir em janela (fundo verde)</button>
      <button type="button" data-a="dano">Testar dano</button><button type="button" data-a="olhar">Ajustar olhar</button><button type="button" data-a="codigo">Trocar código</button>
    </form><div class="lq-previa"><iframe title="Prévia do retrato"></iframe></div></div>`;
  document.body.append(box);
  const form = box.querySelector('form');
  const f = form.elements;
  const frame = box.querySelector('iframe');
  const out = box.querySelector('output');
  const current = () => link({ hero: f.hero.value, crop: f.crop.value, above: !!f.above.value, mp: f.mp.checked, extra: f.extra.checked, style: f.style.value });
  const size = () => [f.hero.value === 'grupo' ? 520 * Math.max(1, list.length) : 520, f.crop.value === 'token' ? 1010 : 580];
  const show = () => {
    const tall = f.crop.value === 'token';
    const [wide, high] = size();
    box.querySelector('.lq-medida').textContent = `Largura ${wide}, altura ${high}.`;
    f.above.closest('label').hidden = !tall;
    const k = Math.min(380 / wide, 470 / high);
    Object.assign(frame.style, { width: `${wide}px`, height: `${high}px`, transform: `scale(${k})` });
    Object.assign(frame.parentElement.style, { width: `${wide * k}px`, height: `${high * k}px` });
    if (setting('obsOn') === true && frame.src !== current()) frame.src = current();
  };
  const start = async () => {
    out.textContent = 'Gravando…';
    try {
      await write(true);
      show();
      out.textContent = 'Ligado. Conferindo a prévia…';
      // a prévia é a mesma página do OBS: se ela não desenhar aqui, lá também não vai
      setTimeout(() => {
        const ok = !!frame.contentDocument?.getElementById('sai')?.childElementCount;
        out.textContent = ok ? 'Ligado. A prévia ao lado é o que o OBS vai mostrar.' : 'Este Foundry não abriu a página dos retratos. Use Abrir em janela: no OBS, Captura de janela com filtro Chroma Key verde.';
      }, 2500);
    } catch (err) {
      out.textContent = `Não consegui gravar: ${err.message}`;
    }
  };
  box.addEventListener('change', async (ev) => {
    if (ev.target.name === 'on') {
      await game.settings.set(MODULE_ID, 'obsOn', f.on.checked);
      if (f.on.checked) return start();
      out.textContent = 'Desligado. O OBS mantém o último estado.';
    }
    show();
  });
  box.addEventListener('click', async (ev) => {
    const a = ev.target.closest('button')?.dataset.a;
    if (a === 'fechar') box.remove();
    if ((a === 'copiar' || a === 'janela') && setting('obsOn') !== true) {
      // quem copia o link quer usar: o envio liga junto
      f.on.checked = true;
      game.settings.set(MODULE_ID, 'obsOn', true).then(start);
    }
    if (a === 'janela' && !openWindow(current(), ...size())) out.textContent = 'O navegador bloqueou a janela. Libere pop-ups para este endereço.';
    if (a === 'copiar') {
      try {
        await navigator.clipboard.writeText(current());
        out.textContent = 'Link copiado.';
      } catch {
        out.innerHTML = '<input readonly>';
        out.firstElementChild.value = current();
        out.firstElementChild.select();
      }
    }
    if (a === 'dano') frame.contentWindow?.postMessage({ oscRetratos: 'dano' }, location.origin);
    if (a === 'olhar') adjustEyes(list.find((x) => x.id === f.hero.value) ?? list[0]);
    if (a === 'codigo') {
      await game.settings.set(MODULE_ID, 'obsKey', newCode());
      if (setting('obsOn') === true) await start();
      show();
      out.textContent = 'Código novo. Os links antigos param de atualizar: troque-os no OBS.';
    }
  });
  show();
  if (setting('obsOn') === true) start();
}

export function registerPortraits() {
  game.settings.register(MODULE_ID, 'obsOn', { scope: 'world', config: false, type: Boolean, default: false, onChange: queue });
  game.settings.register(MODULE_ID, 'obsKey', { scope: 'world', config: false, type: String, default: '' });
  class PortraitsMenu extends foundry.applications.api.ApplicationV2 { render() { return openPortraits(); } }
  game.settings.registerMenu(MODULE_ID, 'obsRetratos', {
    name: 'Retratos no OBS', label: 'Abrir', icon: 'fa-solid fa-tower-broadcast', restricted: true, type: PortraitsMenu,
    hint: 'Vida e status de cada herói em uma página solta, de fundo transparente, para a live.',
  });
}

/** targets(): heróis atingidos por um golpe já confirmado. */
export function initPortraits(targets) {
  confirmed = targets;
  for (const h of HOOKS) Hooks.on(h, queue);
  Hooks.on('updateSetting', (s) => s.key?.startsWith(`${MODULE_ID}.leque`) && queue());
  queue();
}
