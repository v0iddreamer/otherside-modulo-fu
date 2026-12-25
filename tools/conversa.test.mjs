import test from 'node:test';
import assert from 'node:assert/strict';
import { readRows, places, lock, reach, faceOf } from '../scripts/features/conversa/medidas.mjs';
import { figura, FIGURAS } from '../scripts/features/conversa/figuras.mjs';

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

test('olhar marcado na ficha manda no centro do rosto', () => {
  const [x, y] = faceOf(box({ face: [0.1, 0.1, 0.1] }), { x: 0.6, y: 0.2, h: 0.1 });
  assert.equal(x, 0.6);
  assert.equal(y, 0.25);
});

test('grupos nunca se cruzam nem saem da tela, de 1 a 8 pessoas', () => {
  for (let h = 0; h <= 8; h++) {
    for (let n = 0; n <= 6; n++) {
      const s = places(1920, h, n);
      for (const x of [...s.h, ...s.n]) assert.ok(x - s.step / 2 >= 45.9 && x + s.step / 2 <= 1874.1);
      if (h && n) assert.ok(s.n[0] - s.h.at(-1) >= s.step);
      for (let i = 0; i < h; i++) for (const r of reach(s, i, h, false)) assert.ok(r > 0);
    }
  }
});

test('todo personagem desenhado existe e recebe as cores da mesa', () => {
  const colors = { k: '#000001', b: '#000002', m: '#000003', p: '#000004', c: '#000005' };
  const all = Object.keys(FIGURAS).map((id) => decodeURIComponent(figura(id, colors)));
  assert.equal(new Set(all).size, 5);
  for (const s of all) assert.doesNotMatch(s, /\{\w\}|undefined/);
});

test('o ajuste do mestre sempre muda o tamanho, mesmo em imagem que a trava já aumentou', () => {
  for (const b of [box({ y1: 0.6 }), box({})]) {
    const face = [0.5, 0.35, 0.3];
    assert.ok(Math.abs(lock(b, face, 1, { s: 1.3 }).h / lock(b, face, 1).h - 1.3) < 1e-9);
  }
});
