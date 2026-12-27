/**
 * O que cada pessoa escolhe para a própria tela: tamanho, sons, menos movimento e o que esconder no combate.
 * Fica salvo só neste computador (setting client 'personal'). O mestre também escolhe aqui o visual da mesa toda;
 * o jogador pode trocar esse visual só na tela dele (setting 'visualProprio').
 * Painel: AJUSTES, APARÊNCIA, com prévia ao vivo; SALVAR grava, CANCELAR volta como estava.
 */
import { clearSample, lequeForm, lequePick } from './features/leque/layout.mjs';
import { dress, movable } from './features/leque/janela.mjs';
import { MODULE_ID, esc, setting, isStreamUser, streamOn } from './util.mjs';
import { isActiveGM } from './core/bus.mjs';
import { quiet } from './core/log.mjs';

const HIDE = {
  banner: 'Barra do chefe',
  minis: 'Barras das outras criaturas',
  strip: 'Frase do alto (rodada e vez)',
  conds: 'Condições nos cartões',
  resumo: 'Resumo das rodadas',
  pops: 'Números de dano e cura',
  worldnames: 'Nomes embaixo dos tokens',
};

export const DEFAULTS = { hide: {} };

let preview = null; // durante o painel: { p, s: { uiScale } }

/** 0.21.0: o mestre publica a personalização dele (setting do mundo) para a tela da Transmissão. */
export async function shareGmPersonal(p = null) {
  if (!game.user.isGM || !isActiveGM()) return;
  let mine = p;
  try {
    const { hide } = mine ?? game.settings.get(MODULE_ID, 'personal') ?? {};
    mine = { hide: hide ?? {}, _uiScale: Number(setting('uiScale')) || 100, _moves: foundry.utils.deepClone(setting('lequeMoves') ?? {}) };
    const cur = game.settings.get(MODULE_ID, 'gmPersonal') ?? {};
    if (JSON.stringify(cur) === JSON.stringify(mine)) return;
    await game.settings.set(MODULE_ID, 'gmPersonal', foundry.utils.deepClone(mine));
  } catch (err) {
    quiet('personal: sem permissão ou antes do registro', err);
  }
}

export function getPersonal() {
  if (preview) return preview.p;
  let saved = {};
  try {
    saved = game.settings.get(MODULE_ID, 'personal') ?? {};
    // o usuário Transmissão usa a tela do mestre
    if (isStreamUser() && setting('streamFollowsGm') !== false) saved = game.settings.get(MODULE_ID, 'gmPersonal') ?? {};
  } catch (err) {
    quiet('personal: antes do registro', err);
  }
  return { hide: { ...(saved.hide ?? {}) } };
}

/** setting() que respeita a prévia do painel (tamanho). */
export function pset(key) {
  if (preview && key in preview.s) return preview.s[key];
  // a Transmissão usa também o tamanho do mestre (fica idêntica à tela dele)
  if (key === 'uiScale' && isStreamUser() && setting('streamFollowsGm') !== false) {
    const g = setting('gmPersonal') ?? {};
    const v = g['_'+key];
    if (v !== undefined) return v;
  }
  return setting(key);
}

/** Aplica as escolhas pessoais no #osc-root. Chamado a cada desenho. */
export function applyPersonal(root) {
  if (!root) return;
  const { hide } = getPersonal();
  for (const k of Object.keys(HIDE)) root.dataset[`hide${k[0].toUpperCase()}${k.slice(1)}`] = hide[k] ? '1' : '0';
}

/* ------------------------------------------------------------------ */
/* Painel                                                              */
/* ------------------------------------------------------------------ */

export function registerAppearance(refresh) {
  class AppearanceMenu extends foundry.applications.api.ApplicationV2 {
    render() { return openPersonalize(refresh); }
  }
  game.settings.registerMenu(MODULE_ID, 'appearance', {
    name: 'Aparência da HUD', label: 'Personalizar', icon: 'fa-solid fa-palette',
    hint: 'Tamanho, sons e o que esconder nesta tela. O mestre escolhe o estilo e as cores da mesa; cada jogador pode ter os seus, só na tela dele.',
    type: AppearanceMenu, restricted: false
  });
}

export function openPersonalize(refresh) {
  if (document.querySelector('.osc-pz')) return;
  const saved = getPersonal();
  const s0 = { uiScale: Number(setting('uiScale')) || 100, reduceFx: setting('reduceFx') === true, showCutIns: setting('showCutIns') !== false, sfxVolume: Number(setting('sfxVolume') ?? 50) };
  preview = { p: structuredClone(saved), s: { uiScale: s0.uiScale } };
  const fx = { ...s0 };
  const p = preview.p;
  const el = document.createElement('div');
  el.className = 'osc-pz osc-pz-leque';
  let saveLeque;
  const table = game.user.isGM && !isStreamUser();
  const slider = (attr, key, label, min, max, value) => `<label><span>${label} <em data-out="${key}">${value}%</em></span><input type="range" min="${min}" max="${max}" step="5" data-${attr}="${key}" value="${value}"></label>`;
  const check = (attr, key, label, on) => `<label class="osc-pz-chk"><input type="checkbox" data-${attr}="${key}"${on ? ' checked' : ''}> ${esc(label)}</label>`;
  /** A live não escolhe visual: ela mostra o da mesa. */
  const html = () => `<header class="j-topo"><h1>Aparência</h1><button type="button" data-a="cancel" aria-label="Fechar">✕</button></header>
    <div class="j-corpo"><div class="j-colunas">
      ${table ? `<section><h3>Mesa toda</h3><small>A prévia aparece só para você. Salvar muda para todos.</small>${lequeForm()}</section>` : streamOn() ? '' : `<section><h3>Meu visual</h3><small>Muda só a sua tela. O mestre, os outros jogadores e a live continuam com o da mesa.</small>${lequeForm()}</section>`}
      <section><h3>Só nesta tela</h3>
        ${slider('s', 'uiScale', 'Tamanho da HUD', 70, 115, Math.min(115, preview.s.uiScale))}
        ${slider('fx', 'sfxVolume', 'Volume dos sons', 0, 100, fx.sfxVolume)}
        ${check('fx', 'showCutIns', 'Mostrar cut-ins', fx.showCutIns)}
        ${check('fx', 'reduceFx', 'Menos movimento, sem tremidas e flashes', fx.reduceFx)}
        <h4>Esconder no combate</h4>
        ${Object.entries(HIDE).map(([key, label]) => check('hide', key, label, p.hide?.[key])).join('')}
      </section></div></div>
    <footer class="j-pe"><button type="button" data-a="reset">Restaurar esta tela</button><span></span><button type="button" data-a="cancel">Cancelar</button><button type="button" data-a="save" class="is-main">Salvar</button></footer>`;
  const show = () => {
    refresh();
    dress(el);
  };
  const draw = () => {
    el.innerHTML = html();
    dress(el);
    saveLeque = lequePick(el, show);
    movable(el, 'aparencia');
  };
  draw();
  document.body.appendChild(el);
  el.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.dataset.s) {
      const k = t.dataset.s;
      preview.s[k] = Number(t.value);
      const out = el.querySelector(`[data-out="${k}"]`);
      if (out) out.textContent = `${t.value}%`;
    } else if (t.dataset.hide) {
      p.hide = { ...p.hide, [t.dataset.hide]: t.checked };
    } else if (t.dataset.fx) {
      const k = t.dataset.fx;
      fx[k] = t.type === 'range' ? Number(t.value) : t.checked;
      const out = el.querySelector(`[data-out="${k}"]`);
      if (out) out.textContent = `${t.value}%`;
      return;
    } else return;
    refresh();
  });

  const close = () => {
    preview = null;
    clearSample();el.remove();
    refresh();
  };
  el.addEventListener('click', async (ev) => {
    const a = ev.target.closest('button')?.dataset.a;
    if (!a) return;
    if (a === 'cancel') return close();
    if (a === 'reset') {
      preview.p = structuredClone(DEFAULTS);
      preview.s = { uiScale: 100 };
      fx.reduceFx = false;
      fx.showCutIns = true;
      fx.sfxVolume = 50;
      Object.assign(p, preview.p);
      preview.p = p;
      draw();
      el.querySelector('[name=visualDono][value=mesa]')?.click();
      return refresh();
    }
    if (a === 'save') {
      if(saveLeque){
        try { await saveLeque(); }
        catch(err){ui.notifications.error(err.message);return;}
      }
      const keep = { hide: { ...p.hide } };
      const s = { ...preview.s };
      preview = null;
      clearSample();el.remove();
      await game.settings.set(MODULE_ID, 'personal', keep);
      if (s.uiScale !== s0.uiScale) await game.settings.set(MODULE_ID, 'uiScale', s.uiScale);
      if (fx.reduceFx !== s0.reduceFx) await game.settings.set(MODULE_ID, 'reduceFx', fx.reduceFx);
      if (game.user.isGM) await shareGmPersonal(keep);
      if (fx.showCutIns !== s0.showCutIns) await game.settings.set(MODULE_ID, 'showCutIns', fx.showCutIns);
      if (fx.sfxVolume !== s0.sfxVolume) await game.settings.set(MODULE_ID, 'sfxVolume', fx.sfxVolume);
      refresh();
      ui.notifications?.info('Visual salvo.');
    }
  });
}
