import test from 'node:test';
import assert from 'node:assert/strict';
import {initBroadcast} from '../scripts/broadcast.mjs';
import {recent} from '../scripts/core/log.mjs';
import {visibleAction} from '../scripts/util.mjs';

test('OBS continua após erro de cursor e descarta ações ocultas e movimentos vencidos',t=>{
  const hooks={},pans=[],timers=new Map();
  let serial=0,now=3000;
  const settings={streamUser:'obs',streamView:'auto'};
  const actor={getActiveTokens:()=>[{document:{parent:{id:'a'}},center:{x:12,y:48}}]};
  const mocks={
    game:{user:{id:'obs',isGM:false,get broadcastActivity(){throw Error('cursor indisponível');}},
      socket:{on(){},emit(){}},settings:{get:(_,key)=>settings[key]}},
    document:{querySelectorAll:()=>[],body:{classList:{add(){}}}},
    Hooks:{on:(k,fn)=>hooks[k]=fn},foundry:{applications:{}},ui:{windows:{}},
    canvas:{scene:{id:'a'},ready:true,animatePan:p=>pans.push(p),get controls(){throw Error('sem controles');}},
    fromUuidSync:()=>actor
  };
  for(const [key,value] of Object.entries(mocks)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'setTimeout',(fn,delay)=>{timers.set(++serial,{fn,at:now+delay});return serial;});
  t.mock.method(globalThis,'clearTimeout',id=>timers.delete(id));
  const tick=ms=>{now+=ms;for(const [id,m] of timers)if(m.at<=now){timers.delete(id);m.fn();}};
  initBroadcast();
  assert.deepEqual(recent.slice(-2).map(e=>e.msg),['cursor indisponível','sem controles']);
  const fire=(data={})=>hooks.createChatMessage({...data,getFlag:()=>({additionalData:{targets:[{uuid:'Actor.a'}]}})});
  fire({visible:false});fire({isContentVisible:false});fire({blind:true});tick(0);
  assert.equal(pans.length,0);
  fire();tick(0);
  assert.deepEqual(pans,[{x:12,y:48,duration:700}]);
  fire();fire();tick(1200);assert.equal(pans.length,2);
  fire();settings.streamView='off';tick(1200);
  settings.streamView='auto';fire();hooks.canvasTearDown();tick(1500);
  fire();canvas.scene.id='b';tick(0);
  assert.equal(pans.length,2);
  game.user={id:'master',isGM:true};
  assert.equal(visibleAction({blind:true}),true);
  settings.streamMode=true;
  assert.equal(visibleAction({blind:true}),false);
});
