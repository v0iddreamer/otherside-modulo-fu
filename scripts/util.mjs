export const MODULE_ID = 'otherside-modulo-fu';

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const setting = (key) => {
  try {
    return game.settings.get(MODULE_ID, key);
  } catch (_err) {
    return undefined;
  }
};
/** A Forja de Criaturas fica fora dos menus até o mestre religar nas configurações. */
export const forgeOn = () => setting('useForge') === true;
export const log = (...a) => console.log(`${MODULE_ID} |`, ...a);
export const warn = (...a) => console.warn(`${MODULE_ID} |`, ...a);

/** Caminho de arquivo -> URL (respeita prefixo de rota do servidor). */
export function route(path) {
  if (!path) return '';
  if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(path)) return path;
  return foundry.utils.getRoute(path);
}

// Respeitar a visibilidade do conteúdo antes de exibir ações ou mover a câmera.
export const visibleAction = msg => !!msg && msg.visible !== false && msg.isContentVisible !== false &&
  (!msg.blind || (game.user.isGM && !streamOn()));

const CAMERA = /c[âa]mera|transmiss|stream|\bobs\b|\blive\b/i;
/**
 * O login que vai para o OBS. Sem escolha do mestre, vale o jogador sem personagem com nome de câmera
 * ("Camera Man", "Transmissão", "OBS"): sem isso a tela dele abria como a de um jogador comum. 'none': ninguém.
 */
export function streamUserId() {
  const id = setting('streamUser');
  if (id === 'none') return '';
  if (id && (!game.users?.get || game.users.get(id))) return id;
  return game.users?.find?.((u) => !u.isGM && !u.character && CAMERA.test(u.name ?? ''))?.id ?? '';
}
/** 0.20.0: este login é o "Usuário da transmissão"? */
export const isStreamUser = () => {
  const id = streamUserId();
  return !!id && game.user?.id === id;
};
/** Modo transmissão valendo nesta tela: ligado à mão ou por ser o usuário da transmissão. */
export const streamOn = () => setting('streamMode') === true || isStreamUser();
