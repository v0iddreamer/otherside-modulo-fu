import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../scripts/perf.mjs';

test('Medidor: média, pior quadro e quadros lentos', () => {
  assert.deepEqual(summarize([0, 16, 32, 132, 148]), { fps: 27, worst: 100, slow: 1 });
  assert.deepEqual(summarize([5]), { fps: 0, worst: 0, slow: 0 });
});
