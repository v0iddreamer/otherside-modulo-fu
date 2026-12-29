import test from 'node:test';
import assert from 'node:assert/strict';
import { readRows, crop, square, lock, faceOf } from '../scripts/features/conversa/medidas.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { figura, medida, FIGURAS } from '../scripts/features/conversa/figuras.mjs';

const box = (o) => ({ w: 1000, h: 1000, x0: 0, x1: 1, y0: 0, y1: 1, top: 0, ...o });

test('cabeças do mesmo tamanho e rostos na mesma linha, qualquer que seja a imagem', () => {
  const sizes = [[400, 400], [1024, 1536], [4000, 4000]].map(([w, h]) => lock(box({ w, h }), [0.5, 0.3, 0.3], 1));
  for (const f of sizes) {
    assert.ok(Math.abs(f.h * 0.3 - 172) < 0.01);
    assert.equal(f.face, 286);
  }
});

test('imagem curta não flutua: a base do corpo encosta na barra', () => {
  const f = lock(box({ y1: 0.6 }), [0.5, 0.35, 0.5], 1);
  assert.ok(f.b + 0.4 * f.h <= 0.01);
});

test('chifre fino não conta como cabeça', () => {
  const rows = Array.from({ length: 100 }, (_, y) => ({ y, size: y < 25 ? 4 : 50, mid: y < 25 ? 10 : 50 }));
  const b = readRows(rows, { w: 100, h: 100, x0: 0, x1: 80, full: 4000 });
  assert.equal(b.top, 0.25);
  assert.equal(b.face[0], 0.5);
  assert.equal(readRows([], { w: 1, h: 1, x0: 0, x1: 0, full: 0 }), null);
});

test('cabelo espetado que alarga aos poucos: a cabeça medida chega ao rosto', () => {
  const rows = Array.from({ length: 90 }, (_, i) => ({ y: i + 10, size: Math.min(46, 6 + i * 1.6), mid: 50 }));
  const [, y, tall] = readRows(rows, { w: 100, h: 100, x0: 16, x1: 95, full: 4000 }).face;
  assert.ok(tall > 0.38 && y > 0.3, `cabeça ${tall}, centro ${y}`);
});

test('olhar marcado na ficha manda no centro do rosto', () => {
  const [x, y] = faceOf(box({ face: [0.1, 0.1, 0.1] }), { x: 0.6, y: 0.2, h: 0.1 });
  assert.equal(x, 0.6);
  assert.equal(y, 0.25);
});

test('quadrados: cabeças iguais, sem vão embaixo, e os dois grupos nunca se encontram', () => {
  for (const [w, h] of [[400, 400], [1024, 1536], [4000, 4000]]) {
    const f = crop(box({ w, h }), [0.5, 0.3, 0.3], 100);
    assert.ok(Math.abs(f.h * 0.3 - 72) < 0.01);
    assert.ok(f.top + f.h >= 99.9);
  }
  const wide = crop(box({ w: 1600, h: 400, solid: true }), [0.02, 0.3, 0.4], 100);
  assert.ok(wide.left <= 0 && wide.left + wide.w >= 99.9 && wide.top <= 0 && wide.top + wide.h >= 99.9);
  for (let h = 1; h <= 8; h++) for (let n = 0; n <= 6; n++) assert.ok(square(1920, h, n) > 60 && 40 + Math.max(h, n) * (square(1920, h, n) + 14) <= 740.01);
});

test('toda sombra tem imagem, origem anotada e medidas; nome antigo ainda abre', () => {
  const dir = new URL('../styles/sombras/', import.meta.url);
  const source = readFileSync(new URL('ORIGEM.md', dir), 'utf8');
  for (const id of Object.keys(FIGURAS)) {
    assert.ok(existsSync(new URL(`${id}.webp`, dir)), id);
    assert.ok(source.includes(`| ${id}.webp |`), `${id} sem origem`);
    const m = medida(id);
    assert.ok(m.top > 0 && m.top < m.face[1]);
  }
  for (const old of ['ferreiro', 'sacerdotisa', 'guarda', 'nobre', 'menina', '', undefined, 'constructor']) assert.ok(FIGURAS[figura(old)]);
});

test('o ajuste do mestre sempre muda o tamanho, mesmo em imagem que a trava já aumentou', () => {
  for (const b of [box({ y1: 0.6 }), box({})]) {
    const face = [0.5, 0.35, 0.3];
    assert.ok(Math.abs(lock(b, face, 1, { s: 1.3 }).h / lock(b, face, 1).h - 1.3) < 1e-9);
  }
});

test('falas prontas: uma por linha, sem repetir, e o efeito escolhido continua', async () => {
  let n = 0;
  globalThis.foundry = { utils: { randomID: () => `f${++n}` } };
  const { fromText } = await import('../scripts/features/conversa/falas.mjs');
  const npc = { actor: 'a1', name: 'Anselmo' };
  const list = [{ id: 'x', de: 'a1', texto: 'Volte.', efeito: 'impacto' }, { id: 'y', de: 'a2', texto: 'Oi.', efeito: '' }];
  const out = fromText(list, npc, ' Volte. \n\nCorra!\nCorra!');
  assert.deepEqual(out.map((f) => [f.de, f.texto, f.efeito]), [['a2', 'Oi.', ''], ['a1', 'Volte.', 'impacto'], ['a1', 'Corra!', '']]);
  assert.deepEqual(fromText(out, npc, '').map((f) => f.de), ['a2']);
});
