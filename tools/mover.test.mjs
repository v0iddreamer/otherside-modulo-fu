import test from 'node:test';
import assert from 'node:assert/strict';
import { settle, inside, covers } from '../scripts/features/leque/mover.mjs';

const area = { l: 0, t: 0, r: 1000, b: 600 };
const piece = (key, l, t, w, h, x = 0, y = 0, more = {}) => ({ key, area, rects: [{ l, t, r: l + w, b: t + h }], want: { x, y }, ...more });
const clear = (list, at) => list.every((a) => list.every((b) => a === b || !covers(a, b, at.get(a.key), at.get(b.key))));

test('Mover menus: sem nada no caminho, a peça vai exatamente para onde foi posta', () => {
  const at = settle([piece('gr', 0, 500, 300, 100, 200, -150), piece('hz', 700, 300, 300, 300)]);
  assert.deepEqual(at.get('gr'), { x: 200, y: -150 });
  assert.deepEqual(at.get('hz'), { x: 0, y: 0 });
});
test('Mover menus: nada sai da tela, e o que já vazava no desenho pode continuar', () => {
  assert.deepEqual(inside(piece('a', 100, 100, 200, 100), { x: 5000, y: -5000 }), { x: 700, y: -100 });
  assert.deepEqual(inside(piece('b', 900, 100, 200, 100), { x: 50, y: 0 }), { x: 0, y: 0 });
});
test('Mover menus: peça em cima de outra recua em direção ao lugar de origem', () => {
  const list = [piece('cri', 0, 0, 300, 200, 600, 0), piece('aba', 900, 0, 100, 50)];
  const at = settle(list);
  assert.ok(clear(list, at));
  assert.ok(at.get('cri').x > 400 && at.get('cri').x < 620);
});
test('Mover menus: a descrição da opção procura outro lugar antes de a lista recuar', () => {
  const list = [piece('cri', 0, 0, 300, 200, 650, 0), piece('info', 640, 20, 340, 200, 0, 0, { loose: true })];
  const at = settle(list);
  assert.deepEqual(at.get('cri'), { x: 650, y: 0 });
  assert.ok(at.get('info').x < 0 && clear(list, at));
});
test('Mover menus: duas mil arrumações ao acaso terminam sem uma peça em cima da outra', () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 2000; i++) {
    const go = () => [rnd(1600) - 800, rnd(1000) - 500];
    const list = [piece('cri', 0, 0, 300, 200, ...go()), piece('gr', 0, 480, 450, 120, ...go()), piece('hz', 640, 260, 360, 340, ...go(), { last: true }), piece('fx', 340, 10, 280, 60, ...go()), piece('aba', 880, 10, 120, 40), piece('ctr', 330, 90, 280, 160)];
    assert.ok(clear(list, settle(list)), `arrumação ${i}`);
  }
});
