// A HUD: liga e desliga sem deixar rastro, e as frases e comandos de cada modo no Leque.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerSettings } from '../scripts/settings.mjs';
import { autoFrame } from '../scripts/art-fit.mjs';
import { applyLeque, currentStyle, currentColors, lookKey } from '../scripts/features/leque/layout.mjs';
import { explorationView } from '../scripts/features/leque/exploration.mjs';
import { Shell } from '../scripts/features/shell/shell.mjs';

const root = () => {
  const vars = new Map();
  return { dataset: {}, vars, style: { setProperty: (k, v) => vars.set(k, v), removeProperty: (k) => vars.delete(k) } };
};
function world(data = {}) {
  globalThis.game = { user: { isGM: true, id: 'gm' }, modules: new Map(), settings: { get: (_, k) => data[k] } };
  return data;
}

test('Uma HUD só: não sobra opção de layout, tema ou texto grande das antigas', () => {
  const keys = new Map();
  globalThis.game = { settings: { register: (_, key, options) => keys.set(key, options) } };
  registerSettings(() => {});
  for (const k of ['tableLayout', 'combatLayout', 'layout', 'layoutMigrated', 'theme', 'hud2Theme', 'bigText', 'glitch']) assert.equal(keys.has(k), false, k);
  assert.equal(keys.get('lequeStyle').scope, 'world');
  assert.equal(keys.get('visualProprio').scope, 'user');
});

test('O visual próprio vale só para o jogador: mestre e live ficam com o da mesa', () => {
  const data = world({ lequeStyle: 'pinceladas', lequeTexture: 'giz', lequePalette: 'vinho', streamUser: 'cam', visualProprio: { lequeStyle: 'pixel', lequePixel: 'terminal', lequePalette: 'propria', lequeColors: ['#102040', '#ffee00', '#00ffcc'] } });
  const look = () => [currentStyle().style, currentStyle().variant, currentColors()[1]].join();
  const mesa = look();
  assert.match(mesa, /^pinceladas,giz/);
  game.user = { id: 'cam', isGM: false };
  assert.equal(look(), mesa);
  game.user = { id: 'j1', isGM: false };
  assert.equal(look(), 'pixel,terminal,#ffee00');
  // com visual próprio, a troca do mestre não redesenha a tela do jogador
  const key = lookKey();
  data.lequeStyle = 'colagem';
  assert.equal(lookKey(), key);
  data.streamMode = true;
  assert.equal(look().split(',')[0], 'colagem');
  data.streamMode = false;
  for (const bad of [{}, null, { lequeStyle: 'antigo' }]) {
    data.visualProprio = bad;
    assert.equal(look().split(',')[0], 'colagem');
  }
});

test('Desligar o módulo tira do palco tudo o que o Leque pôs', () => {
  world({ lequeStyle: 'pinceladas', lequeTexture: 'seca', lequePalette: 'tinta' });
  const el = root();
  el.dataset.outra = 'fica';
  assert.equal(applyLeque(el, true), true);
  assert.equal(el.dataset.layout, 'leque');
  assert.ok(el.vars.size > 0);
  assert.equal(applyLeque(el, false), false);
  assert.deepEqual(el.dataset, { outra: 'fica' });
  assert.equal(el.vars.size, 0);
});

test('A casca troca de modo e esvazia quando o módulo é desligado', () => {
  const data = world({ enabled: true, lequeStyle: 'pinceladas', lequeTexture: 'seca', lequePalette: 'tinta' });
  let active = true;
  const el = root();
  const fake = { ...Shell, host: el, els: {}, current: () => (active ? { id: 'combat', m: {} } : null), measure() {}, syncChat() {}, _renderQueue() {} };
  // Leque.render e syncBars mexem no documento: aqui só interessa o que a casca marca no palco
  globalThis.document = { body: { classList: { toggle() {}, contains: () => false }, style: { setProperty() {} } }, querySelector: () => null, querySelectorAll: () => [] };
  globalThis.window = { innerWidth: 1920, innerHeight: 1080 };
  globalThis.canvas = { scene: null };
  try {
    fake.render();
    assert.equal(el.dataset.mode, 'combat');
    active = false;
    fake.render();
    assert.equal(el.dataset.mode, '');
    active = true;
    data.enabled = false;
    fake.render();
    assert.equal(el.dataset.mode, '');
    assert.equal(el.dataset.layout, undefined);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.canvas;
  }
});

const trip = (extra) => explorationView({
  gm: true, stream: false, heroes: [], voters: new Set(), votedBy: new Set(), votes: 0, routes: [], dice: [{ die: 8, rolled: 8 }], suggested: 8, die: 8,
  mods: { discover: 1, resourceful: [], cartography: [] }, terrain: 'Bosque', wait: '', mode: { current: { id: 'foot', mult: 1 }, choices: [] }, perDay: 1, day: 2, period: 'MANHÃ', scene: 'Mapa & bosque',
  seconds: null, rolled: null, log: [], maps: [], tables: [], money: 0, ...extra,
});
test('Viagem: o alto diz dia e lugar, travar vira destravar e o mestre mantém os comandos', () => {
  const items = (v) => Object.fromEntries(v.fan.items.filter((i) => i.x).map((i) => [i.x, i]));
  const open = trip({ locked: false });
  assert.deepEqual(open.top, ['DIA 2', 'MANHÃ', 'Mapa & bosque']);
  assert.equal(items(open).lock.label, 'TRAVAR MAPA');
  const shut = trip({ locked: true });
  assert.equal(items(shut).lock.label, 'DESTRAVAR MAPA');
  for (const x of ['period', 'rest', 'editor', 'asplayer']) assert.ok(items(shut)[x], x);
  assert.deepEqual(trip({ locked: false, rolled: { die: 10, total: 7, kind: 'perigo' } }).say, ['VIAGEM D10', 'TIROU 7', 'PERIGO']);
});

test('Retrato usa a mesma altura em arte larga e vertical', () => {
  const box = { x0: 0.01, x1: 0.99, y0: 0.01, y1: 0.99 };
  const f = autoFrame(box, 1.8, 580, 700, { fill: 0.99, maxW: 2.4 });
  assert.ok(Math.abs(f.h * 0.98 - 0.99) < 0.001);
  assert.equal(autoFrame(box, 0.7, 580, 700), null);
});

test('Os estilos não citam mais as HUDs antigas e todo arquivo da lista existe', () => {
  const { styles } = JSON.parse(readFileSync(new URL('../module.json', import.meta.url)));
  for (const path of styles) {
    const css = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    assert.doesNotMatch(css, /data-(theme|hud2-theme|horizon|glitch|bigtext|corners|custom-panel|narrow)\b|\.osc-(h2|z1|z3|def|bust|card)\b/, path);
  }
});
