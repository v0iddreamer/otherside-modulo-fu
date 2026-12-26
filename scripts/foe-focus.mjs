/**
 * Vez das criaturas: o mapa fica em tons de cinza, menos a criatura da vez e os alvos dela.
 * Um filtro de cor do PIXI é posto no fundo da cena, nos tiles e nos tokens que não estão em foco.
 */
let filter = null;
let paused = false;
let asked = [false];
const touched = new Set(); // objetos do canvas que receberam o filtro

function makeFilter() {
  if (filter) return filter;
  const F = PIXI.ColorMatrixFilter ?? PIXI.filters?.ColorMatrixFilter;
  if (!F) return null;
  filter = new F();
  filter.desaturate();
  filter.brightness(0.72, true);
  filter.__osc = true;
  // O Azure destrói, no fim do combate, todo filtro que acha nos tokens. Este é um só para o mapa inteiro:
  // destruído, o próximo desenho falhava e a arena sumia até recarregar a página.
  filter.destroy = () => {};
  return filter;
}

function add(obj) {
  if (!obj || obj.destroyed) return;
  const f = makeFilter();
  if (!f) return;
  const list = obj.filters ?? [];
  if (list.includes(f)) return;
  obj.filters = [...list, f];
  touched.add(obj);
}

function remove(obj) {
  if (!obj || obj.destroyed) {
    touched.delete(obj);
    return;
  }
  if (obj.filters?.length) {
    const rest = obj.filters.filter((x) => !x.__osc);
    if (rest.length !== obj.filters.length) obj.filters = rest.length ? rest : null;
  }
  touched.delete(obj);
}

/** on: liga/desliga o cinza; keep: ids de tokens que continuam coloridos. */
export function grayCanvas(on, keep = new Set(), fallen = new Set()) {
  asked = [on, keep, fallen];
  if (paused) on = false;
  try {
    if (!canvas?.ready) return;
    const want = new Set();
    for (const t of canvas.tokens?.placeables ?? []) {
      if (fallen.has(t.id) && t.mesh) want.add(t.mesh);
    }
    if (on) {
      for (const o of [canvas.primary?.background, canvas.primary?.foreground]) if (o) want.add(o);
      for (const t of canvas.tiles?.placeables ?? []) if (t.mesh) want.add(t.mesh);
      for (const t of canvas.tokens?.placeables ?? []) {
        if (keep.has(t.id) || keep.has(t.document?.id)) continue;
        if (t.mesh) want.add(t.mesh);
      }
    }
    for (const o of [...touched]) if (!want.has(o)) remove(o);
    for (const o of want) add(o);
  } catch (err) {
    console.warn('otherside-modulo-fu | cinza da vez das criaturas', err);
  }
}

/** Tira do token os filtros que outro módulo já destruiu: um só deles basta para o PIXI parar de desenhar a cena. */
export function dropDeadFilters(mesh) {
  const dead = (f) => f?.uniformGroup === null;
  if (mesh?.filters?.some(dead)) mesh.filters = mesh.filters.filter((f) => !dead(f));
}

/** Quantos objetos do mapa estão em cinza agora. */
export const grayCount = () => touched.size;

/** Medidor de desempenho: tira o cinza por alguns segundos e devolve. */
export function pauseGray(on) {
  paused = on;
  grayCanvas(...asked);
}
