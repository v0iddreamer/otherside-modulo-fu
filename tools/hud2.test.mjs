import assert from 'node:assert/strict';
import test from 'node:test';
import { HUD2_THEMES, applyHud2Theme, combatRibbon, explorationRibbon, travelToolbar } from '../scripts/features/hud2/presentation.mjs';
import { Shell } from '../scripts/features/shell/shell.mjs';

test('HUD clássica e IDs desconhecidos não ativam a apresentação nova', () => {
  const root = { dataset: { theme: 'sakura' } };
  for (const id of ['legacy', undefined, 'constructor', 'tema-removido']) {
    applyHud2Theme(root, 'sinal-partido');
    assert.ok(Object.hasOwn(HUD2_THEMES, root.dataset.hud2Theme));
    applyHud2Theme(root, id);
    assert.deepEqual(root.dataset, { theme: 'sakura' });
  }
});

test('Faixa de combate mantém rodada e lado, sem criar comandos', () => {
  const html = combatRibbon({ round: 2, side: 'VEZ DOS HERÓIS' });
  assert.match(html, /RODADA 2/);
  assert.match(html, /VEZ DOS HERÓIS/);
  assert.doesNotMatch(html, /<button|data-act/);
  assert.doesNotMatch(combatRibbon({ round: 0, side: '' }), /osc-h2-side/);
});

test('Faixa real do Shell alterna entre experimental e legado sem perder o estado', () => {
  const keys = new Map([['enabled', true], ['hud2Theme', 'sinal-partido']]);
  const previous = globalThis.game;
  const previousCanvas = globalThis.canvas;
  globalThis.game = { user: { isGM: false }, settings: { get: (_id, k) => keys.get(k) } };
  globalThis.canvas = { scene: null };
  try {
    let active = true;
    const fake = {
      ...Shell,
      host: { dataset: { theme: 'sakura' } },
      els: { strip: {} },
      current: () => active ? { id: 'combat', m: { strip: () => ({ label: 'RODADA 3 · VEZ DOS HERÓIS', round: 3, side: 'VEZ DOS HERÓIS' }) } } : null,
      measure() {},
      syncChat() {},
      _renderGm() {},
      _renderQueue() {},
    };
    fake.render();
    assert.match(fake.els.strip.innerHTML, /osc-h2-turn/);
    assert.equal(fake.els.strip.hidden, false);
    active = false;
    fake.render();
    assert.equal(fake.els.strip.hidden, true);
    active = true;
    fake.render();
    assert.match(fake.els.strip.innerHTML, /RODADA 3/);
    keys.set('hud2Theme', 'legacy');
    fake.render();
    assert.match(fake.els.strip.innerHTML, /osc-z1-label/);
    assert.doesNotMatch(fake.els.strip.innerHTML, /osc-h2-turn/);
    assert.equal(fake.host.dataset.theme, 'sakura');
    keys.set('hud2Theme', 'sinal-partido');
    keys.set('enabled', false);
    fake.render();
    assert.ok(!Object.hasOwn(fake.host.dataset, 'hud2Theme'));
  } finally {
    if (previous === undefined) delete globalThis.game;
    else globalThis.game = previous;
    if (previousCanvas === undefined) delete globalThis.canvas;
    else globalThis.canvas = previousCanvas;
  }
});

test('Exploração agrupa as ações sem trocar seus IDs nem o estado', () => {
  const groups = travelToolbar([{ x:'roll', label:'ROLAR', main:true }, { x:'lock', label:'TRAVAR', on:true }, { x:'next', label:'Ação extra' }]);
  assert.deepEqual(groups.map(g => g.items.map(i => i.x)), [['roll'], ['lock'], ['next']]);
  assert.equal(groups[0].items[0].main, true);
  assert.deepEqual(groups[1].items[0], { x:'lock', label:'Destravar mapa', on:true, toggle:true });
  assert.match(explorationRibbon({ scene:'Mapa & bosque', right:'DIA 2' }), /Mapa &amp; bosque.*DIA 2/);
});
