import test from 'node:test';
import assert from 'node:assert/strict';
import { compileFunction } from 'node:vm';
import { initAzureBridge } from '../scripts/azure-bridge.mjs';

class Effect {
  file(src) { this.src = src; return this; }
  mirrorX(value) { this.flipX = value; return this; }
  scaleToObject(value, options) { this.scale = value; this.options = options; return this; }
}
class Animation { on() { return this; } }
class Sequence {
  animation() { return new Animation(); }
  effect() { return new Effect(); }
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
