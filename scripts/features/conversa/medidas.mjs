/**
 * Travas de tamanho da cena de conversa: todo mundo com a cabeça da mesma altura e o rosto na mesma linha,
 * qualquer que seja a imagem. Só contas: nada aqui toca a página, exceto measure(), que lê os pixels.
 */
const middle = (list) => list.sort((p, q) => p - q)[list.length >> 1];

/**
 * Onde a figura está, em frações da imagem. rows: de cada linha com desenho, { y, size, mid } do maior trecho cheio.
 * Chifre, antena e ponta de cabelo são finos: ficam acima da cabeça e não encolhem o corpo.
 */
export function readRows(rows, { w, h, x0, x1, full }) {
  if (!rows.length) return null;
  const y0 = rows[0].y;
  const y1 = rows.at(-1).y + 1;
  const tall = y1 - y0;
  const wide = Math.min(tall * 0.16, Math.max(...rows.map((r) => r.size)) * 0.35);
  const top = Math.min(rows.find((r) => r.size >= wide).y, y0 + tall * 0.4);
  const band = rows.filter((r) => r.y >= top && r.y <= top + (y1 - top) * 0.16);
  const head = Math.min(tall * 0.5, Math.max(tall * 0.15, middle(band.map((r) => r.size)) * 1.15));
  return { x0: x0 / w, x1: x1 / w, y0: y0 / h, y1: y1 / h, top: top / h, face: [middle(band.map((r) => r.mid)) / w, (top + head * 0.55) / h, head / h], solid: full / (w * h) > 0.97 };
}

/** Mede uma imagem já carregada. Imagem de outro site, sem permissão de leitura: medidas de um retrato comum. */
export function measure(el) {
  const [W, H] = [el.naturalWidth || 512, el.naturalHeight || 512];
  const k = Math.min(1, 200 / Math.max(W, H));
  const w = Math.max(1, Math.round(W * k));
  const h = Math.max(1, Math.round(H * k));
  const plain = { w: W, h: H, x0: 0, x1: 1, y0: 0, y1: 1, top: 0.08, face: [0.5, 0.3, 0.4], solid: true };
  try {
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(el, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const rows = [];
    let [x0, x1, full] = [w, 0, 0];
    for (let y = 0; y < h; y++) {
      let best = null;
      for (let x = 0, from = -1; x <= w; x++) {
        if (x < w && data[(y * w + x) * 4 + 3] >= 24) {
          full++;
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x + 1);
          if (from < 0) from = x;
        } else if (from >= 0) {
          if (!best || x - from > best.size) best = { size: x - from, mid: (x + from) / 2 };
          from = -1;
        }
      }
      if (best) rows.push({ y, ...best });
    }
    const box = readRows(rows, { w, h, x0, x1, full });
    if (!box) return plain;
    return { ...box, w: W, h: H, pixel: Math.max(W, H) <= 96, ...(box.solid ? { face: plain.face } : {}) };
  } catch {
    return plain;
  }
}

/** Com o olhar já marcado na ficha, o rosto é o dela: a cabeça vai do topo medido até o dobro da distância dos olhos. */
export function faceOf(box, eyes) {
  if (!eyes) return box.face;
  const at = eyes.y + eyes.h / 2;
  const tall = box.y1 - box.y0;
  return [eyes.x, at, Math.min(tall * 0.5, Math.max(tall * 0.15, (at - box.top) * 2))];
}

/**
 * Lugar de cada um: heróis à esquerda, NPCs à direita, com o mesmo espaço entre rostos. Com mais gente, todos diminuem juntos.
 * Com alguém falando, taken é a largura que essa pessoa ocupa à direita: o resto da cena se junta no espaço que sobra.
 */
export function places(width, heroes, npcs, taken = 0) {
  const edge = 46;
  const gap = taken ? 60 : 96;
  const room = width - taken - gap - 2 * edge;
  const step = taken ? Math.min(206, room / Math.max(heroes + npcs, 1)) : Math.min(248, room / 2 / Math.max(heroes, npcs, 1));
  const spare = (n) => (taken ? 0 : (room / 2 - step * n) / 2);
  const row = (n, from) => Array.from({ length: n }, (_, i) => from + step * (i + 0.5));
  const h = row(heroes, edge + spare(heroes));
  const n = row(npcs, width - taken - edge - spare(npcs) - step * npcs);
  return { step, h, n, k: step / 224, middle: h.length && n.length ? (n[0] - h.at(-1)) / 1.07 : 400 };
}

/**
 * As travas. box: medidas da imagem; face: [x, y, altura da cabeça]; adj: ajuste do mestre { s, x, y }; k: escala do grupo.
 * Imagem curta cresce até o corpo chegar à barra; alta demais encolhe um pouco e o resto some no teto.
 */
export function lock(box, face, k, adj = {}) {
  const head = (box.pixel ? 150 : 172) * k;
  const line = 286 * k;
  const roof = 330 * k;
  const [x, y, tall] = [face[0] + (adj.x ?? 0), face[1] + (adj.y ?? 0), face[2]];
  let s = head / (tall * box.h);
  const body = Math.max(1, (box.y1 - y) * box.h);
  if (body * s < line) s = Math.min(line / body, s * 1.35);
  const over = (y - box.y0) * box.h;
  if (over * s > roof) s = Math.max(roof / over, s * 0.78);
  s *= adj.s ?? 1; // depois das travas: o ajuste do mestre sempre vale
  const height = Math.min(line, body * s); // o corpo nunca fica flutuando acima da barra
  return { w: box.w * s, h: box.h * s, x: x * box.w * s, b: height - (1 - y) * box.h * s, face: height, roof: height + roof, head };
}

/** Até onde o corpo pode ir para cada lado: some antes do rosto do vizinho, sobra para o lado livre. */
export function reach(spot, i, n, npc) {
  const near = spot.step - 62 * spot.k;
  const free = 330 * spot.k;
  const inner = Math.min(free, spot.middle - 84 * spot.k);
  return [i ? near : npc ? inner : free, i < n - 1 ? near : npc ? free : inner];
}
