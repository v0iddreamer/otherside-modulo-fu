import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSettings } from '../scripts/settings.mjs';
import { autoFrame } from '../scripts/art-fit.mjs';

test('HUD é a primeira opção do mundo e a escolha antiga fica oculta', () => {
  const keys=new Map();
  globalThis.game={settings:{register:(_,key,options)=>keys.set(key,options)}};
  try {
    registerSettings(()=>{});
    assert.equal([...keys.keys()][0],'tableLayout');
    assert.equal(keys.get('tableLayout').scope,'world');
    assert.equal(keys.get('combatLayout').config,false);
    assert.equal(keys.get('hud2Theme').scope,'client');
  } finally { delete globalThis.game; }
});
test('Apresentação usa a mesma altura em arte larga e vertical',()=>{
  const box={x0:.01,x1:.99,y0:.01,y1:.99};
  const f=autoFrame(box,1.8,580,700,{fill:.99,maxW:2.4});
  assert.ok(Math.abs(f.h*.98-.99)<.001);
  assert.equal(autoFrame(box,.7,580,700),null);
});
