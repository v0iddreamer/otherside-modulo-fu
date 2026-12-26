import test from 'node:test';
import assert from 'node:assert/strict';
import {grayCanvas,dropDeadFilters} from '../scripts/foe-focus.mjs';

test('A arena continua desenhada no combate seguinte, mesmo quando o Azure destrói os filtros dos tokens',()=>{
  // no PIXI, destroy() zera uniformGroup e o filtro passa a falhar em todo desenho
  class Filter{
    uniformGroup={};
    desaturate(){}
    brightness(){}
    destroy(){this.uniformGroup=null;}
  }
  globalThis.PIXI={ColorMatrixFilter:Filter};
  const mesh={},background={};
  globalThis.canvas={ready:true,primary:{background},tokens:{placeables:[{id:'e',mesh}]},tiles:{placeables:[]}};
  grayCanvas(false,new Set(),new Set(['e'])); // criatura derrotada fica cinza
  const dead=mesh.filters;
  mesh.filters=[];
  for(const f of dead)f.destroy(); // o que o Azure faz no fim do combate
  grayCanvas(false);
  grayCanvas(true,new Set(['e']));
  assert.equal(background.filters.length,1);
  assert.ok(background.filters[0].uniformGroup);

  const alive=new Filter(),broken=new Filter();
  broken.destroy();
  mesh.filters=[alive,broken];
  dropDeadFilters(mesh);
  assert.deepEqual(mesh.filters,[alive]);
});
