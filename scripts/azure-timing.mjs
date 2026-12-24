/**
 * Ritmo das animações do Azure no Sequencer.
 *
 * O Azure encadeia efeitos (vídeos), esperas fixas e mudanças no token. Mudar a velocidade só dos vídeos
 * desencontra o resto: a reação do alvo atrasa e o atacante some antes de voltar. Aqui a sequência inteira
 * muda junto, e o atacante volta assim que a cópia dele termina a investida.
 */
import { quiet } from './core/log.mjs';

const LOCAL_CAP = 3000; // o golpe não espera mais que isso pelos vídeos desta máquina
const STORE = 'otherside-modulo-fu.efeitos-usados';
const KEEP = 30;

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const scale = (o, key, k) => {
  if (Number.isFinite(o?.[key]) && o[key]) o[key] *= k;
};

/** Muda a velocidade de todas as partes, inclusive esperas, transições e movimento do token. */
export function retime(sections, rate) {
  if (!(rate > 0) || rate === 1) return;
  const k = 1 / rate;
  for (const s of sections) {
    if (Array.isArray(s._waitUntilFinishedDelay)) s._waitUntilFinishedDelay = s._waitUntilFinishedDelay.map((ms) => ms * k);
    for (const key of ['_delayMin', '_delayMax', '_repeatDelayMin', '_repeatDelayMax', '_waitDuration']) scale(s, key, k);
    for (const key of ['_fadeIn', '_fadeOut']) {
      if (s[key]) s[key] = { ...s[key], duration: s[key].duration * k, delay: (s[key].delay ?? 0) * k };
    }
    if (typeof s.playbackRate === 'function' && '_playbackRate' in s) {
      // o Sequencer já divide a duração do efeito por este valor
      s._playbackRate = (s._playbackRate || 1) * rate;
    } else if (s._originObject) {
      scale(s, '_duration', k);
      scale(s, '_moveSpeed', rate);
    }
  }
}

/** Investida: as esperas finais do Azure são fixas, e com um golpe longo o atacante ficava invisível. */
export function returnWithCopy(sections, now = () => performance.now()) {
  const last = sections.at(-1);
  if (!last?._originObject || !last._fadeIn) return;
  const copy = sections.findLast((s) => s._moveTowards && s._duration && '_playbackRate' in s);
  if (!copy || copy._playIf === false) return;
  let ends = Infinity;
  const run = copy.run;
  copy.run = function (...args) {
    ends = now() + copy._duration / (copy._playbackRate || 1);
    return run.apply(this, args);
  };
  for (let i = sections.length - 2; i >= 0 && Number.isFinite(sections[i]._waitDuration); i--) {
    const w = sections[i];
    w.run = () => pause(Math.max(0, Math.min(w._waitDuration, ends - now())));
  }
}

/**
 * O Azure pedia os vídeos a todos os jogadores e só começava quando o mais lento terminasse de baixar.
 * O pedido continua, mas quem rolou espera apenas pela própria máquina.
 */
export async function loadHere(sections, preloader) {
  const files = [...new Set(sections.filter((s) => s._playIf !== false).map((s) => s._file).flat().filter((f) => typeof f === 'string' && f))];
  if (!files.length || !preloader) return;
  Promise.resolve(preloader.preloadForClients(files)).catch((err) => quiet('azure-preload', err));
  await Promise.race([Promise.resolve(preloader.preload(files)).catch((err) => quiet('azure-preload', err)), pause(LOCAL_CAP)]);
}

function used() {
  try {
    const list = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Guarda nesta máquina os vídeos que apareceram em combate, do mais recente ao mais antigo. */
export function rememberEffect(path) {
  if (typeof path !== 'string' || !/\.webm($|\?)/i.test(path)) return;
  const list = used();
  if (list[0] === path) return;
  try {
    localStorage.setItem(STORE, JSON.stringify([path, ...list.filter((x) => x !== path)].slice(0, KEEP)));
  } catch (err) {
    quiet('efeitos usados', err);
  }
}

let warmed = false;
/** Deixa prontos, um de cada vez, os vídeos usados nos últimos combates. Uma vez por abertura do Foundry. */
export async function warmUp(preloader) {
  if (warmed || !preloader) return;
  warmed = true;
  for (const path of used()) {
    try {
      await preloader.preload([path]);
    } catch (err) {
      quiet('aquecer efeitos', err);
    }
  }
}
