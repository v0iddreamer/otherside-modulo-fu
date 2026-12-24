import test from 'node:test';
import assert from 'node:assert/strict';
import { compileFunction } from 'node:vm';
import { initAzureBridge } from '../scripts/azure-bridge.mjs';
import { loadHere, retime, returnWithCopy } from '../scripts/azure-timing.mjs';

class Effect {
  file(src) { this.src = src; return this; }
  mirrorX(value) { this.flipX = value; return this; }
  scaleToObject(value, options) { this.scale = value; this.options = options; return this; }
}
class Animation { on() { return this; } }
class Sequence {
  animation() { return new Animation(); }
  effect() { return new Effect(); }
  async play(options) { this.played = options; }
}

globalThis.window = { addEventListener() {} };
globalThis.Hooks = { on() {}, callAll() {} };
globalThis.foundry = { helpers: { Hooks } };
globalThis.Sequence = Sequence;
globalThis.game = {
  combat: { started: true },
  settings: { get: () => true },
  modules: new Map(['fu-azure-compendia', 'sequencer'].map(id => [id, { active: true }])),
};
initAzureBridge();

// A reação do Azure usa uma cópia com posição em cache, sem UUID nem documento.
// O valor passado a scaleToObject vem do eixo X, mesmo para a altura.
const shake = compileFunction(
  'return effect.file(texture.src).scaleToObject(texture.scaleX, options);',
  ['effect', 'texture', 'options'],
  { filename: '/modules/fu-azure-compendia/scripts/sequences.mjs' },
);
const options = Object.freeze({ uniform: false, considerTokenScale: true });

test('Impacto do Azure antes do dano mantém a cópia em pé e virada para o mesmo lado', () => {
  for (const x of [-1, 1, -1.5, -0.75, 1]) {
    const texture = Object.freeze({ src: 'lobo.webp', scaleX: x, scaleY: Math.abs(x) });
    const copy = new Sequence().effect();
    assert.equal(shake(copy, texture, options), copy);
    assert.equal(copy.scale, texture.scaleY, 'altura positiva durante a tremida');
    assert.equal(copy.scale * (copy.flipX ? -1 : 1), texture.scaleX, 'direção horizontal');
    assert.equal(copy.src, texture.src);
    if (x < 0) assert.equal(copy.options.considerTokenScale, false);
    else assert.equal(copy.options, options);
  }
});

test('Escalas de outros módulos e efeitos sem a assinatura da reação permanecem intactas', () => {
  const other = new Sequence().effect().file('lobo.webp').scaleToObject(-1, options);
  assert.equal(other.scale, -1);
  assert.equal(other.flipX, undefined);
  const fx = shake(new Sequence().effect(), { src: 'fogo.webm', scaleX: -2 }, { uniform: true });
  assert.equal(fx.scale, -2);
  assert.equal(fx.flipX, undefined);
});

/* Seções no formato do Sequencer: efeito, mudança no token e espera. */
const fx = (o = {}) => ({ _playbackRate: null, _duration: false, _waitUntilFinishedDelay: [0, 0], playbackRate() {}, run() {}, ...o });
const anim = (o = {}) => ({ _originObject: {}, _duration: false, _moveSpeed: 23, run() {}, ...o });
const pause = (ms) => ({ _waitDuration: ms, run() {} });

test('Velocidade dos ataques muda vídeos, esperas e tokens na mesma proporção', () => {
  const strike = fx({ _waitUntilFinishedDelay: [-1250, -1250] });
  const dash = fx({ _playbackRate: 2 });
  const copy = fx({ _duration: 1250, _fadeOut: { duration: 500, delay: 0 } });
  const token = anim({ _fadeIn: { duration: 50, delay: 10, ease: 'linear' } });
  const rest = pause(250);
  retime([strike, dash, copy, token, rest], 0.5);
  assert.deepEqual(strike._waitUntilFinishedDelay, [-2500, -2500]);
  assert.equal(strike._playbackRate, 0.5);
  assert.equal(dash._playbackRate, 1);
  assert.equal(copy._duration, 1250, 'o Sequencer divide a duração pela velocidade');
  assert.equal(copy._fadeOut.duration, 1000);
  assert.deepEqual(token._fadeIn, { duration: 100, delay: 20, ease: 'linear' });
  assert.equal(token._moveSpeed, 11.5);
  assert.equal(rest._waitDuration, 500);
  const same = fx({ _waitUntilFinishedDelay: [-1250, -1250] });
  retime([same], 1);
  assert.equal(same._playbackRate, null);
});

test('Atacante volta quando a cópia da investida acaba, sem as esperas fixas', async () => {
  let t = 0;
  const copy = fx({ _duration: 1250, _moveTowards: {} });
  const waits = [pause(250), pause(500)];
  returnWithCopy([copy, anim(), fx(), ...waits, anim({ _fadeIn: { duration: 500 } })], () => t);
  copy.run();
  t = 2000;
  const start = performance.now();
  for (const w of waits) await w.run();
  assert.ok(performance.now() - start < 100);
});

test('Golpe não espera o download dos outros jogadores', async () => {
  const asked = [];
  const preloader = { preload: async (f) => asked.push(['aqui', ...f]), preloadForClients: (f) => { asked.push(['mesa', ...f]); return new Promise(() => {}); } };
  await loadHere([{ _file: 'a.webm' }, { _file: 'a.webm' }, { _file: 'b.webp', _playIf: false }, {}], preloader);
  assert.deepEqual(asked, [['mesa', 'a.webm'], ['aqui', 'a.webm']]);
});

test('Só as sequências do Azure são ajustadas', async () => {
  const fromAzure = compileFunction('return s.play({ preload: true });', ['s'], { filename: '/modules/fu-azure-compendia/scripts/events.mjs' });
  const mine = Object.assign(new Sequence(), { sections: [] });
  await fromAzure(mine);
  assert.equal(mine.played.preload, false);
  const other = Object.assign(new Sequence(), { sections: [] });
  await other.play({ preload: true });
  assert.equal(other.played.preload, true);
});
