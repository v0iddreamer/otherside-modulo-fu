import test from 'node:test';
import assert from 'node:assert/strict';
import { Explore } from '../scripts/explore.mjs';
import { Interlude } from '../scripts/features/interlude/interlude.mjs';
import { formation, stageScene, fillEncounterHP } from '../scripts/scenes.mjs';
import { MODULE_ID } from '../scripts/util.mjs';
import { attackRate } from '../scripts/settings.mjs';

test('Velocidade do ataque e limites', () => {
  assert.equal(attackRate(), .55);
  assert.equal(attackRate(100), 1);
  assert.equal(attackRate(10), .3);
});

test('PV das cópias usam o máximo final, sem editar atores vinculados', async () => {
  const values = [];
  for (const max of [60,70]) {
    const actor = { isToken:true, system:{resources:{hp:{value:max-10,max}}},
      update: async data => values.push(data['system.resources.hp.value']) };
    await fillEncounterHP([{actor}]);
    await assert.rejects(fillEncounterHP([{actor,actorLink:true}]));
  }
  assert.deepEqual(values,[60,70]);
});

test('Mapa → acampamento → mapa → arena, sem criar inimigos na exploração', async () => {
  const settings = {}, hooks = new Set(), scenes = [];
  scenes.get = id => scenes.find(s => s.id === id);
  function scene(data) {
    const s = { ...data, id:String(scenes.length), tokens:[],
      getFlag:(m,k)=>data.flags?.[m]?.[k],
      async activate(opts) {
        assert.equal(opts.pullUsers,true);
        globalThis.canvas.scene = s;
        for (const hook of hooks) hook(globalThis.canvas);
      },
    };
    scenes.push(s);
    return s;
  }
  const map = scene({});
  globalThis.canvas = {scene:map,dimensions:{sceneRect:{x:0,y:0,width:2000,height:1125}},grid:{size:120}};
  globalThis.Hooks = {on:(_,fn)=>{ hooks.add(fn); return fn; },off:(_,fn)=>hooks.delete(fn)};
  globalThis.game = {scenes,combats:[],user:{isGM:true,id:'gm'},users:{activeGM:{id:'gm'}},actors:[],settings:{
    get:(_,k)=>settings[k],set:(_,k,v)=>{settings[k]=v;}
  }};
  globalThis.foundry = {utils:{randomID:()=> 'id',setProperty:()=>{}}};
  globalThis.CONFIG = {Scene:{documentClass:{create:scene}}};
  await Interlude.toggle();
  assert.equal(Interlude.visible(),true);
  assert.equal(globalThis.canvas.scene.levels[0].background.src,'modules/'+MODULE_ID+'/styles/camp.png');
  await Interlude.toggle();
  assert.equal(globalThis.canvas.scene,map);
  assert.equal(Interlude.visible(),false);
  const arena = await stageScene('arena');
  assert.equal(await stageScene('arena'),arena);
  assert.notEqual(arena,map);
  assert.equal(arena.grid.type,0);
  const hp = {value:50,max:60};
  globalThis.fromUuid = async ()=>({documentName:'Actor',getTokenDocument:async pos=>({toObject:()=>({...pos,actorLink:true})})});
  arena.createEmbeddedDocuments = async (_,docs) => docs.map(d=>({
    ...d, actor:{isToken:true,system:{resources:{hp}},update:async data=>{ hp.value=data['system.resources.hp.value']; }}
  }));
  globalThis.Combat = {create:async data=>{
    assert.equal(data.scene,arena.id);
    assert.equal(hp.value,60);
    return {createEmbeddedDocuments:async(_,list)=>assert.equal(list.length,2),startCombat:async()=>{}};
  }};
  await Explore._startCombat.call({heroes:()=>[{id:'hero'}]}, {actors:['npc'],place:'campo',night:false,generated:true},null,'hex');
  assert.equal(globalThis.canvas.scene,arena);
  assert.equal(hooks.size,0);
  arena.tokens.push({id:"old",actorId:"lich"});
  assert.notEqual(await stageScene("arena"),arena);
  assert.equal(arena.tokens.pop().id,"old");
  arena.tokens.push({id:'ours',getFlag:()=>true},{id:'other',getFlag:()=>false});
  arena.deleteEmbeddedDocuments = async()=>assert.fail('Não apagar tokens da arena anterior');
  assert.notEqual(await stageScene('arena'),arena);
  assert.deepEqual(arena.tokens.map(t=>t.id),['ours','other']);
  globalThis.game.combats.push({scene:arena});
  assert.notEqual(await stageScene('arena'),arena);
});

test('formação 2 por 2 acomoda quatro inimigos grandes', () => {
  const points = Array.from({length:4},(_,i)=>formation({x:0,y:0,width:1920,height:1080},i,4,100,{width:2,height:2},200));
  assert.equal(points[0].x, points[2].x);
  assert.equal(points[0].y, points[1].y);
  assert.ok(points[1].x-points[0].x >= 200 && points[2].y-points[0].y >= 200);
});

test('Piso de batalha ancora os pés na área útil, respeitando tamanhos e margens da cena',()=>{
  const r={x:300,y:200,width:2000,height:1125};
  for(const height of [15,34,58]) for(const n of [1,4,8]){
    const feet=Array.from({length:n},(_,i)=>{
      const token={width:2,height:i%2+1};
      const {x,y}=formation(r,i,n,100,token,200,{mode:'auto',height});
      assert.ok(x>=r.x && x+200<=r.x+r.width);
      return y+token.height*100;
    });
    assert.ok(feet.every(y=>y>=r.y+r.height*(1-height/100)&&y<=r.y+r.height));
    if(n>1) assert.equal(feet[0],feet[1]);
  }
  assert.deepEqual(formation(r,0,2,100,{},100,{mode:'off'}),formation(r,0,2,100));
});
