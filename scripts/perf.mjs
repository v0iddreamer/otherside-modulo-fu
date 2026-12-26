/**
 * Medir desempenho: roda na máquina de quem abriu, com a cena do jeito que está, e compara os quadros por
 * segundo com cada parte do módulo ligada e desligada. Nada é gravado nem enviado; no fim tudo volta como estava.
 */
import { dress, movable } from './features/leque/janela.mjs';
import { MODULE_ID, esc, warn } from './util.mjs';
import { pauseFoeIdle } from './foe-idle.mjs';
import { grayCount, pauseGray } from './foe-focus.mjs';

const SETTLE = 500;
const SAMPLE = 2500;
let running = false;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Intervalos entre quadros → média, pior quadro e quantos passaram de 34 ms. */
export function summarize(stamps) {
  const gaps = stamps.slice(1).map((t, i) => t - stamps[i]);
  const total = gaps.reduce((a, b) => a + b, 0);
  if (!total) return { fps: 0, worst: 0, slow: 0 };
  return { fps: Math.round((gaps.length * 1000) / total), worst: Math.round(Math.max(...gaps)), slow: gaps.filter((g) => g > 34).length };
}

function sample(ms = SAMPLE) {
  return new Promise((done) => {
    const stamps = [];
    const frame = (t) => {
      stamps.push(t);
      if (t - stamps[0] < ms) requestAnimationFrame(frame);
      else done(summarize(stamps));
    };
    requestAnimationFrame(frame);
  });
}

function hideHud(on) {
  document.documentElement.classList.toggle('osc-medindo', on);
}

/** Placa que o navegador está usando de verdade para desenhar o mapa. */
function gpuName() {
  try {
    const gl = canvas.app.renderer.gl;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch {
    return 'não informada';
  }
}

function facts() {
  const mod = game.modules.get(MODULE_ID);
  const view = canvas?.app?.view;
  const core = (key) => {
    try {
      return game.settings.get('core', key);
    } catch {
      return '?';
    }
  };
  return [
    `Módulo ${mod?.version ?? '?'}, Foundry ${game.version ?? '?'}`,
    `Placa em uso: ${gpuName()}`,
    `Tela ${innerWidth}×${innerHeight}, escala ${devicePixelRatio}, mapa desenhado em ${view?.width ?? '?'}×${view?.height ?? '?'}`,
    `Foundry: modo de desempenho ${core('performanceMode')}, limite de quadros ${core('maxFPS')}`,
    `Cena: ${canvas?.tokens?.placeables?.length ?? 0} tokens, ${canvas?.tiles?.placeables?.length ?? 0} tiles, ${canvas?.lighting?.placeables?.length ?? 0} luzes`,
    `Módulos ativos: ${[...game.modules.values()].filter((m) => m.active).length}`,
  ];
}

export async function measure(step = () => {}) {
  const parts = [
    ['Tudo ligado', () => {}],
    ['Sem a HUD', () => hideHud(true)],
    ['Sem os efeitos nos tokens', () => pauseFoeIdle(true)],
    ...(grayCount() ? [['Sem o mapa em cinza', () => pauseGray(true)]] : []),
    ['Sem nada do módulo', () => { hideHud(true); pauseFoeIdle(true); pauseGray(true); }],
  ];
  const restore = () => {
    hideHud(false);
    pauseFoeIdle(false);
    pauseGray(false);
  };
  const rows = [];
  try {
    for (const [i, [name, set]] of parts.entries()) {
      step(name, i + 1, parts.length);
      set();
      await wait(SETTLE);
      rows.push({ name, ...(await sample()) });
      restore();
    }
  } finally {
    restore();
  }
  return rows;
}

export async function openMeter() {
  if (running) return;
  if (!canvas?.ready) return ui.notifications.warn('Abra uma cena antes de medir.');
  running = true;
  const box = document.createElement('div');
  box.className = 'osc-medidor';
  dress(box);
  movable(box, 'medidor');
  box.innerHTML = '<header class="j-topo"><h1>Medindo</h1></header><div class="j-corpo"><output role="status"></output></div>';
  try {
    for (const app of foundry.applications?.instances?.values?.() ?? []) if (app.id === 'settings-config') await app.close();
    document.body.append(box);
    const out = box.querySelector('output');
    const rows = await measure((name, i, n) => (out.textContent = `${i} de ${n}: ${name}. Não mexa no mapa.`));
    const text = ['OtherSide · desempenho', ...facts(), '', ...rows.map((r) => `${r.name}: ${r.fps} quadros por segundo, pior quadro ${r.worst} ms, ${r.slow} lentos`)].join('\n');
    box.innerHTML = `<header class="j-topo"><h1>Desempenho</h1></header><div class="j-corpo"><pre>${esc(text)}</pre></div><footer class="j-pe"><span></span><button type="button" data-a="fechar">Fechar</button><button type="button" data-a="copiar" class="is-main">Copiar</button></footer>`;
    box.addEventListener('click', async (ev) => {
      const a = ev.target.closest('button')?.dataset.a;
      if (a === 'fechar') box.remove();
      if (a !== 'copiar') return;
      try {
        await navigator.clipboard.writeText(text);
        ev.target.textContent = 'Copiado';
      } catch {
        getSelection().selectAllChildren(box.querySelector('pre'));
        ev.target.textContent = 'Use Ctrl+C';
      }
    });
  } catch (err) {
    warn('medir desempenho', err);
    box.remove();
  } finally {
    running = false;
  }
}

export function registerMeter() {
  class MeterMenu extends foundry.applications.api.ApplicationV2 { render() { return openMeter(); } }
  game.settings.registerMenu(MODULE_ID, 'medir', {
    name: 'Medir desempenho', label: 'Medir', icon: 'fa-solid fa-gauge-high', restricted: false, type: MeterMenu,
    hint: 'Leva uns 15 segundos. Compara os quadros por segundo com cada parte do módulo ligada e desligada, na cena aberta, e mostra o resultado para copiar.',
  });
}
