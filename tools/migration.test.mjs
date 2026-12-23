import test from 'node:test';
import assert from 'node:assert/strict';
import { inventory, transfer, SOURCE, migrationDialog } from '../scripts/core/migration.mjs';
import { MODULE_ID as ID } from '../scripts/util.mjs';

function setup(){
  const user={isGM:true,id:'gm'}, world=new Map(), client={}, settings=new Map(), writes=[];
  const doc=(uuid,data,existing={})=>({uuid,flags:{[SOURCE]:data,[ID]:existing},
    async setFlag(ns,k,v){writes.push([uuid,k]);this.flags[ns][k]=v;}});
  const put=(ns,k,v)=>world.set('db-'+ns+k,{key:ns+'.'+k,_source:{value:JSON.stringify(v)}});
  for(const [key,type,scope='world'] of [['streamView',String],['tableLayout',String],['exploreReturn',Object],['encounterPools',Object],['personal',Object,'client'],['sfxVolume',Number,'client']])
    settings.set(ID+'.'+key,{type,scope});
  put(SOURCE,'streamView','follow');
  put(SOURCE,'tableLayout','original');
  put(SOURCE,'encounterPools',{floresta:{add:['Actor.wolf']}});
  client[SOURCE+'.personal']='{"theme":"other"}';
  client[SOURCE+'.sfxVolume']='0';
  const actor=doc('Actor.wolf',{forge:{draft:{skills:['ambush']}},color:'#000'}, {color:'#fff'});
  actor.items=[doc('Item.bite',{attackSlot:0,multi:2})];
  actor.effects=[doc('Effect.dex',{ambush:true})];
  const scene=doc('Scene.map',{explore:{on:true,party:'party'},battleFloor:{height:34}});
  scene.tokens=[doc('Token.party',{frame:{x:1}})];
  const journal=doc('Journal.secret',{mapScene:'map',content:{'0,1':{note:'segredo'}}});
  globalThis.game={world:{id:'world'}, user,users:{activeGM:user},modules:new Map(),actors:[actor],scenes:new Map([['map',scene]]),
    journal:[journal],combats:[],settings:{settings,storage:new Map([['world',world],['client',client]]),
    async set(ns,k,v){writes.push([ns,k]); if(settings.get(ns+'.'+k).scope==='world')put(ns,k,v);else client[ns+'.'+k]=JSON.stringify(v);}}};
  return {actor,scene,journal,doc,put,writes,client};
}
test('Inventário sem gravação. Copia mapa, diário privado, Forja, itens e efeitos. Repetir preserva conflitos.',async()=>{
  const {actor,journal,scene,writes,client}=setup();
  const before=structuredClone(actor.flags[SOURCE]);
  const plan=inventory();
  assert.equal(writes.length,0);
  assert.equal(plan.rows.filter(r=>r.state==='preservar').length,1);
  assert.ok(await transfer(plan)>0);
  assert.equal(actor.flags[ID].color,'#fff');
  assert.deepEqual(actor.flags[SOURCE],before);
  assert.deepEqual(actor.flags[ID].forge,before.forge);
  assert.equal(actor.items[0].flags[ID].attackSlot,0);
  assert.ok(actor.effects[0].flags[ID].ambush);
  assert.equal(scene.flags[ID].explore.party,'party');
  assert.equal(scene.tokens[0].flags[ID].frame.x,1);
  assert.equal(journal.flags[ID].content['0,1'].note,'segredo');
  assert.equal(client[ID+'.sfxVolume'],'0');
  assert.ok(!writes.some(([,k])=>k==='tableLayout'),'a HUD da V2 não substitui o Leque');
  const count=writes.length;
  assert.equal(await transfer(inventory()),0);
  assert.equal(writes.length,count);
});
test('Jogador só acessa preferências locais. O inventário não expõe o diário.',async()=>{
  const {actor}=setup();game.user={id:'player',isGM:false};
  const plan=inventory();
  assert.equal(JSON.stringify(plan).includes('segredo'),false);
  assert.equal(await transfer(plan),2);assert.equal(actor.flags[ID].forge,undefined);
});
test('Falha parcial pode ser retomada sem repetir gravações. Plano antigo não é aplicado.',async()=>{
  const {actor,writes}=setup();
  const old=actor.setFlag;
  actor.setFlag=async()=>{throw Error('falha');};
  const plan=inventory();
  await assert.rejects(transfer(plan),/falha/);
  actor.setFlag=old;
  await assert.rejects(transfer(plan),/mudou/);
  await transfer(inventory());
  assert.equal(writes.filter(([,k])=>k==='streamView').length,1);
});
test('Canal duplicado, mundo em combate, retorno pendente e diário concorrente',async()=>{
  const {put,doc,journal}=setup();
  game.modules.set(SOURCE,{active:true});
  assert.throws(inventory,/Desative/);game.modules.clear();
  game.combats.push({started:true});
  await assert.rejects(transfer(inventory()),/combate/);
  game.combats=[];
  put(SOURCE,'exploreReturn',{scene:'map'});
  assert.equal(migrationDialog(inventory()).buttons.some(b=>b.action==='copy'),false);
  put(SOURCE,'exploreReturn',{});
  game.journal.push(doc('outro',{}, {mapScene:'map'}));
  await transfer(inventory());
  assert.deepEqual(journal.flags[ID],{});
});
test('Mantém preferências gravadas no principal e corrige só o fundo interno',async()=>{
  const {put,scene,client}=setup();
  put(ID,'streamView','original');
  client[ID+'.personal']='{"theme":"meu"}';
  scene.levels=[{background:{src:'modules/'+SOURCE+'/styles/arena.png'},update(v){this.background.src=v['background.src'];}}];
  await transfer(inventory());
  assert.equal(scene.levels[0].background.src,'modules/'+ID+'/styles/arena.png');
  assert.equal(client[ID+'.personal'],'{"theme":"meu"}');
  assert.equal(inventory().rows.filter(r=>r.state==='preservar').length,3);
  assert.equal(await transfer(inventory()),0);
});

test('Migração aguarda o pagamento ou o descanso pendente no canal principal',async()=>{
  const {put}=setup();
  for(const [k,v] of [['restPending',{kind:'inn'}],['sessionPoints',{award:{each:5}}]]){
    game.settings.settings.set(ID+'.'+k,{scope:'world',type:Object});
    put(ID,k,v);
    assert.equal(inventory().blocks.length,1);
    put(ID,k,{});
  }
});
