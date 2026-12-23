import test from 'node:test';
import assert from 'node:assert/strict';
import {initFoeIdle,updateFoeIdle} from '../scripts/foe-idle.mjs';
import {MODULE_ID} from '../scripts/util.mjs';

test('O último impacto não inverte a arte, mesmo em 0 PV, sem respiração ou em malha nova',()=>{
  const vector=(x,y)=>({x,y,set(a,b){this.x=a;this.y=b;}});
  const mesh=()=>({scale:vector(-2,3),position:vector(0,0),skew:vector(0,0),angle:0,texture:{height:100}});
  const doc={id:'e',rotation:180,texture:{scaleX:-1,scaleY:-1},flags:{[MODULE_ID]:{spawned:true}}};
  const t={mesh:mesh(),document:doc};
  const enemy={token:{object:t,id:doc.id},tokenId:doc.id,actor:{type:'npc',system:{resources:{hp:{value:20,max:20}}}}};
  const callbacks=[],hooks={};
  let idle=true;
  globalThis.Hooks={on:(k,fn)=>{hooks[k]=fn;}};
  globalThis.window={};
  globalThis.game={user:{isGM:true},combat:{started:true,combatants:[enemy]},settings:{get:(_,k)=>k==='foeIdle'&&idle}};
  globalThis.canvas={ready:true,app:{ticker:{
    add:fn=>callbacks.push(fn),remove:fn=>{const i=callbacks.indexOf(fn);if(i>=0)callbacks.splice(i,1);}
  }}};
  initFoeIdle();
  for(const hp of [20,10,0,0,10]){
    if(hp===0)t.mesh=mesh();
    enemy.actor.system.resources.hp.value=hp;
    updateFoeIdle();updateFoeIdle();
    assert.equal(callbacks.length,1);
    t.mesh.scale.set(2,-3);t.mesh.angle=180;t.mesh.skew.x=Math.PI;
    callbacks[0]();
    assert.ok(t.mesh.scale.y>0&&t.mesh.scale.x<0);
    assert.equal(t.mesh.angle,0);
    assert.equal(t.mesh.skew.x,0);
    if(!hp||!idle)assert.equal(t.mesh.scale.y,3);
    idle=!idle;
  }
  doc.texture.scaleX=1;
  callbacks[0]();assert.ok(t.mesh.scale.x>0);
  doc.flags={};doc.rotation=90;doc.texture.scaleY=-1;
  callbacks[0]();assert.ok(t.mesh.scale.y<0);assert.equal(t.mesh.angle,90);
  hooks.canvasTearDown();
  assert.equal(callbacks.length,0);
});
