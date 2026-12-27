/**
 * Regras da jornada: caminho, dias, voto, sorteio e lugares. Só cálculo: nada aqui grava, desenha ou lê o mundo.
 *
 * O mapa tem sempre 1600 de largura; a altura acompanha a imagem. Um ponto é { x, y } nessa medida.
 * Um caminho é { id, name, to, pts }. O primeiro ponto é a partida; ponto com d é uma marca, e cada marca é um dia:
 * d = { die, terrain, cap }. Ponto sem d só faz curva. cap: região próspera, o dado não passa de d8.
 */
export const LARGURA = 1600;
/** Quanto da névoa abre: em volta de um lugar, ao longo da estrada e ao investigar uma região. */
export const RAIO = { lugar: 165, estrada: 92, regiao: 255 };
const PASSOS = 20;

/* ------------------------------------------------------------------ escolhas fáceis de mudar */
/** Decisões da mesa que podem mudar depois do teste. */
export const MESA = {
  /** 'guia': o guia do dia decide sozinho seguir ou investigar. 'todos': qualquer jogador pode apertar. */
  quemDecide: 'guia',
  /** O dia gasto investigando também tem a rolagem de viagem. */
  investigarRola: true,
  /** Sem nada escondido por perto, o módulo sugere três achados pequenos. */
  sempreAcha: true,
  /** Maior tamanho de encontro por dado: 1 rápido, 2 médio, 3 longo. */
  tamanhoPorDado: { 6: 1, 8: 1, 10: 2, 12: 3, 20: 3 },
};

/** Terrenos que dividem a mesma pilha de encontros. */
export const GRUPOS = {
  estrada: ['estrada', 'campo'], mata: ['bosque', 'floresta'], altura: ['colina', 'montanha'],
  agua: ['rio', 'mar', 'pantano'], ermo: ['deserto', 'gelo'], ruina: ['ruina', 'assentamento'],
};
export const grupoDe = (terrain) => Object.keys(GRUPOS).find((k) => GRUPOS[k].includes(terrain)) ?? 'estrada';
export const TAMANHOS = { 1: ['RÁPIDO', 'UM TESTE'], 2: ['MÉDIO', 'RELÓGIO DE 4'], 3: ['LONGO', 'COMBATE'] };
export const RELOGIO = 4;

/* ------------------------------------------------------------------ caminho */
/** Curva que passa por todos os pontos. O ponto i do caminho é a posição i * 20 da curva. */
export function curva(pts) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    const em = (k, t) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
    for (let n = 0; n < PASSOS; n++) out.push({ x: em('x', n / PASSOS), y: em('y', n / PASSOS) });
  }
  if (pts.length) out.push({ x: pts.at(-1).x, y: pts.at(-1).y });
  return out;
}
/** O pedaço da estrada entre dois pontos do caminho, em qualquer sentido. */
export const trecho = (pts, de, ate) => curva(pts).slice(Math.min(de, ate) * PASSOS, Math.max(de, ate) * PASSOS + 1);

/**
 * Dias de viagem do caminho. Montaria ou veículo (mult 2 ou 3) junta marcas: vale a maior ameaça de cada dia.
 * corte: ponto onde o grupo está, para nenhum dia passar por cima dele.
 */
export function dias(path, mult = 1, corte = 0) {
  if (corte) return [...dias({ pts: path.pts.map((p, i) => (i > corte ? {} : p)) }, mult), ...dias({ pts: path.pts.map((p, i) => (i <= corte ? {} : p)) }, mult)];
  const marcas = path.pts.flatMap((p, i) => (p.d ? [{ i, ...p.d }] : []));
  const n = Math.max(1, Math.round(mult));
  const out = [];
  for (let i = 0; i < marcas.length; i += n) {
    const juntas = marcas.slice(i, i + n);
    const pior = juntas.reduce((a, b) => (dado(b) > dado(a) ? b : a));
    out.push({ i: juntas.at(-1).i, die: dado(pior), terrain: pior.terrain });
  }
  return out;
}
const dado = (d) => (d.cap ? Math.min(8, d.die) : d.die);

/** Etapa do caminho: de onde sai e onde termina o próximo dia. leg: dias já andados. back: o grupo está voltando. */
export function etapa(path, legs, leg, back) {
  const at = leg ? legs[leg - 1].i : 0;
  if (back) return leg ? { de: at, para: leg > 1 ? legs[leg - 2].i : 0, ...soDia(legs[leg - 1]), leg: leg - 1 } : null;
  return leg < legs.length ? { de: at, para: legs[leg].i, ...soDia(legs[leg]), leg: leg + 1 } : null;
}
const soDia = ({ die, terrain }) => ({ die, terrain });
/**
 * Por onde o grupo pode andar neste caminho, a partir de pos: do começo, do fim ou de qualquer marca em que parou.
 * Cada saída é { key, path, back, legs, leg, falta }. Sem pos, o grupo ainda não saiu: vale o começo.
 */
export function saidas(path, pos, perto, mult = 1) {
  const pontos = path.pts.flatMap((p, i) => (!i || p.d ? [{ i, longe: pos ? Math.hypot(p.x - pos.x, p.y - pos.y) : i }] : []));
  const [aqui] = pontos.filter((p) => (pos ? p.longe <= perto : !p.i)).sort((a, b) => a.longe - b.longe);
  if (!aqui) return [];
  const legs = dias(path, mult, aqui.i);
  const leg = legs.filter((l) => l.i <= aqui.i).length;
  return [false, true].map((back) => ({ key: back && leg < legs.length ? `${path.id}:volta` : path.id, path, back, legs, leg, falta: faltam(legs, leg, back) })).filter((r) => r.falta);
}
/** Onde o grupo está. */
export const posicao = (path, legs, leg) => {
  const p = path.pts[leg ? legs[leg - 1].i : 0];
  return { x: p.x, y: p.y };
};
export const faltam = (legs, leg, back) => (back ? leg : legs.length - leg);

/* ------------------------------------------------------------------ voto e guia */
/** Quem venceu a votação: mais da metade dos votantes. empate: todos votaram e ninguém venceu. */
export function apurar(votes, voters) {
  const vale = votes.filter((v) => voters.includes(v.u));
  const conta = {};
  for (const v of vale) conta[v.p] = (conta[v.p] ?? 0) + 1;
  const vence = Object.keys(conta).find((p) => conta[p] > voters.length / 2) ?? null;
  return { conta, vence, votaram: vale.length, empate: !vence && voters.length > 0 && vale.length >= voters.length };
}
/** O próximo guia, em rodízio. livre: quem pode guiar agora (jogador conectado); sem ninguém livre, vale a ordem. */
export function proximoGuia(ids, atual, livre = () => true) {
  if (!ids.length) return null;
  const from = ids.indexOf(atual);
  const ordem = ids.map((_, i) => ids[(from + 1 + i + ids.length) % ids.length]);
  return ordem.find(livre) ?? ordem[0];
}

/* ------------------------------------------------------------------ sorteio */
const misturar = (list, rand) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
/**
 * Três encontros para o mestre escolher.
 * Combinam com o terreno e o tamanho da ameaça, não repetem até a pilha acabar, trazem primeiro os guardados para a
 * jornada e, com herói em crise, deixam o combate por último.
 */
export function sortear({ tipo, terrain, die, usados = [], guardados = [], crise = false, livro, fora = [], rand = Math.random }) {
  const lugar = grupoDe(terrain);
  const maior = MESA.tamanhoPorDado[die] ?? 1;
  const serve = (e) => e.tipo === tipo && (tipo === 'descoberta' || e.tam <= maior);
  const seus = livro.filter((e) => guardados.includes(e.id) && e.tipo === tipo && !usados.includes(e.id) && !fora.includes(e.id));
  const daqui = livro.filter((e) => serve(e) && e.em.includes(lugar));
  const resto = livro.filter((e) => serve(e) && !e.em.includes(lugar));
  const novo = (list) => misturar(list.filter((e) => !usados.includes(e.id) && !fora.includes(e.id)), rand);
  const pilha = novo(daqui);
  // um de cada tamanho, para as três opções serem mesmo diferentes
  const variado = [3, 2, 1].map((t) => pilha.find((e) => e.tam === t)).filter(Boolean);
  const ordem = [...new Set([...seus, ...variado, ...pilha, ...misturar(daqui.filter((e) => !fora.includes(e.id)), rand), ...novo(resto), ...misturar(livro.filter((e) => e.tipo === tipo && serve(e)), rand)])];
  const tres = ordem.slice(0, 3);
  const peso = (e) => (crise && e.tam === 3 ? 10 : 0) + (seus.includes(e) ? -5 : 0) + e.tam;
  return tres.sort((a, b) => peso(a) - peso(b));
}
/** Acrescenta à pilha de usados. Quando o terreno acaba, os dele voltam. */
export function gastar(usados, id, livro) {
  const out = [...new Set([...usados, id])];
  const e = livro.find((x) => x.id === id);
  const irmaos = e ? livro.filter((x) => x.tipo === e.tipo && x.em[0] === e.em[0]) : [];
  return irmaos.length && irmaos.every((x) => out.includes(x.id)) ? out.filter((x) => x === id || !irmaos.some((y) => y.id === x)) : out;
}
/** Partes do relógio que um teste enche: sucesso 1, por 3 pontos acima 2, por 6 pontos acima 3. */
export const encher = (total, nd, ok) => (ok ? 1 + (total >= nd + 3 ? 1 : 0) + (total >= nd + 6 ? 1 : 0) : 0);

/* ------------------------------------------------------------------ névoa */
/** Junta aberturas novas, sem guardar as que já cabem dentro de outra. Cada uma é [x, y, raio]. */
export function abrir(open, novas) {
  const cabe = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) + a[2] <= b[2] + 6;
  let out = [...open];
  for (const n of novas.map((v) => v.map(Math.round))) {
    if (out.some((o) => cabe(n, o))) continue;
    out = [...out.filter((o) => !cabe(o, n)), n];
  }
  return out;
}
/** Aberturas ao longo de um pedaço de estrada. */
export function faixa(linha, raio = RAIO.estrada) {
  const out = [];
  let last = null;
  linha.forEach((p, i) => {
    if (last && i < linha.length - 1 && Math.hypot(p.x - last.x, p.y - last.y) < raio * 0.6) return;
    out.push([p.x, p.y, raio]);
    last = p;
  });
  return out;
}
/** Cobre de novo em volta de um ponto. Uma abertura grande cortada ao meio vira aberturas pequenas em volta do corte. */
export function cobrir(open, [cx, cy, r]) {
  const out = [];
  for (const o of open) {
    const d = Math.hypot(o[0] - cx, o[1] - cy);
    if (d >= o[2] + r) { out.push(o); continue; }
    if (o[2] <= 45) continue;
    const m = Math.max(40, o[2] / 3);
    for (let y = -o[2] + m; y <= o[2] - m + 1; y += m * 0.9) for (let x = -o[2] + m; x <= o[2] - m + 1; x += m * 0.9) {
      const p = [o[0] + x, o[1] + y, m];
      if (Math.hypot(x, y) + m <= o[2] + 8 && Math.hypot(p[0] - cx, p[1] - cy) >= m + r * 0.8) out.push(p.map(Math.round));
    }
  }
  return abrir([], out);
}
export const visivel = (open, p) => open.some(([x, y, r]) => Math.hypot(p.x - x, p.y - y) <= r);

/* ------------------------------------------------------------------ resumo */
const NUM = ['Nenhum dia', 'Um dia', 'Dois dias', 'Três dias', 'Quatro dias', 'Cinco dias', 'Seis dias', 'Sete dias'];
/** "Dois dias pelo caminho e um nos arredores." */
export function resumo(days) {
  const fora = days.filter((d) => d.look).length;
  const n = days.length - fora;
  const base = NUM[n] ?? `${n} dias`;
  if (!fora) return `${base} de estrada.`;
  return `${base} de estrada e ${fora === 1 ? 'um' : (NUM[fora]?.split(' ')[0].toLowerCase() ?? fora)} nos arredores.`;
}

/* ------------------------------------------------------------------ mapas antigos */
/** Traz um mapa de hexágonos (center: centro de uma casa, em pontos da cena): o que o grupo descobriu vira névoa aberta e cada conteúdo ganha um ponto. */
export function converter({ visited = [], trail = [], content = {}, size, rect, center }) {
  const k = LARGURA / rect.width;
  const at = (key) => {
    const c = /^-?\d+,-?\d+$/.test(key) ? center(key) : null;
    return c && { x: Math.round((c.x - rect.x) * k), y: Math.round((c.y - rect.y) * k) };
  };
  const seen = new Set([...visited, ...trail]);
  const open = abrir([], [...seen].map(at).filter(Boolean).map((p) => [p.x, p.y, size * k * 1.15]));
  const points = Object.fromEntries(Object.entries(content).flatMap(([key, ct]) => {
    const p = ct && !Number.isFinite(ct.x) ? at(key) : null;
    return p ? [[key, { ...p, shown: seen.has(key) && ['assentamento', 'ruina', 'npc', 'masmorra', 'local'].includes(ct.type) }]] : [];
  }));
  return { open, points, pos: trail.length ? at(trail.at(-1)) : null };
}
