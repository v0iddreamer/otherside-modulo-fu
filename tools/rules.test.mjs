import test from 'node:test';
import assert from 'node:assert/strict';
import { Encounters } from '../scripts/features/encounters/encounter.mjs';
import { TravelEvents } from '../scripts/features/travel-events/travel-events.mjs';
import { Interlude } from '../scripts/features/interlude/interlude.mjs';
import { hazardDamage, finalDie } from '../scripts/explore-travel.mjs';
import { rewardGuide, targetRule, targetText, weaponTargets, provoker, applyHazardDamage } from '../scripts/fu.mjs';
import { services,levelOf } from '../scripts/features/settlements/settlement.mjs';

test('LB 90 e 125 · três portes e mesmos serviços, preços por pessoa',()=>{
  for(const [level,price] of [[2,5],[3,10],[4,20]]){
    assert.deepEqual(services(level).map(s=>s[0]),['market','inn','host']);
    assert.ok(services(level)[1][1].includes(' '+price+'z'));
  }
  for(const level of [null,0,1,5,9]) assert.equal(levelOf({level}),null);
});

test('LB 293–295 · dificuldade explícita, equivalência de patentes e nível original',async()=>{
  const heroes=[5,8,7,7].map(value=>({system:{level:{value}}}));
  const unit=(soldiers,level)=>({uuid:String(soldiers),prof:{soldiers,level}});
  const gen=Object.assign(Object.create(Encounters),{azurePack:()=>false,candidates:async()=>[unit(1,7),unit(1,14),unit(3,13)]});
  assert.equal((await gen.build({heroes})).diff,null);
  const easy=await gen.build({heroes,diff:'facil'});
  assert.deepEqual([easy.group,easy.budget,easy.turns,easy.entries[0].to],[8,3,3,13]);
  assert.equal((await gen.build({heroes,diff:'normal'})).entries.length,0);
  gen.candidates=async()=>[unit(1,8)];
  assert.equal((await gen.build({heroes,diff:'dificil'})).turns,5);
});

test('LB 92, 108 e 177 · afinidades, limites de dano e de redução do dado',async()=>{
  for(const [level,damage] of [[19,[10,30,40]],[20,[20,40,60]],[40,[30,50,80]]]) assert.deepEqual(hazardDamage(level),damage);
  for(const [current,hp] of [[-1,5],[0,15],[1,20],[2,25],[3,35]]){
    const actor={system:{resources:{hp:{value:25,max:40}},affinities:{fire:{current}}},update:async()=>{}};
    assert.equal((await applyHazardDamage(actor,10,'fire')).hp,hp);
  }
  assert.equal(finalDie(6,{stepDown:true}),6);
  assert.equal(finalDie(20,{stepDown:true}),12);
});

test('LB 264 · média por sessão não define o valor de uma descoberta',()=>{
  assert.deepEqual(rewardGuide(26,5),{avg:2000,maxItem:1500});
  const te=TravelEvents.fresh('descoberta',[]);
  assert.equal(te.zenit,'');
  assert.equal(te.ip,'');
  te.gc={leader:'A',status:'wait'};
  globalThis.game={actors:new Map()};
  TravelEvents.onMessage(te,{getFlag:()=>({type:'group',result:8})});
  assert.equal(te.gc.status,'open');
});

test('sem limite inventado para multi e sem substituir o alvo da arma',()=>{
  assert.deepEqual(targetRule({type:'basic',system:{targeting:{rule:'multiple',max:2}}}),{rule:'multiple',max:2});
  assert.equal(targetRule({system:{targeting:{rule:'multiple'}}}).rule,'special');
  const basic = multi => targetRule({type:'basic',flags:{'otherside-modulo-fu':{multi}}});
  assert.deepEqual([1,2,3].map(n => basic(n).max),[1,2,3]);
  assert.equal(basic(3).rule,'multiple');
});

test('LB 226 · EXP usa só os participantes e preserva gastos simultâneos',async()=>{
  const ctx=Object.assign(Object.create(Interlude),{heroes:()=>[1,2,3,4].map(id=>({id})),_fp:new Map([['a',3],['b',2]])});
  const box={querySelector:q=>q.includes('xpMember')?!q.includes('"4"'):{value:q.includes('fab')?5:2}};
  assert.equal(ctx._shares(box).each,8);
  const state={};
  globalThis.game={user:{id:1},users:{activeGM:{id:1}},settings:{get:(_,k)=>state[k],set:async(_,k,v)=>{await Promise.resolve();state[k]=v;}}};
  await Promise.all(['a','b'].map(uuid=>ctx._countFp({uuid,type:'character'},1)));
  assert.equal(state.sessionPoints.fabula,3);
});

test('LB · Barragem e Chuva de Lâminas dão um alvo a mais, pago, até Multi (3)',()=>{
  const hero=(skills,mp=30)=>({type:'character',items:skills.map(fuid=>({type:'skill',name:fuid,system:{fuid,level:{value:1}}})),system:{resources:{mp:{value:mp,max:50}}}});
  const bow=(actor,quality='',type='ranged')=>({type:'weapon',actor,system:{type:{value:type},quality:{value:quality}}});
  assert.deepEqual(targetRule(bow(hero([]))),{rule:'single',max:1});
  assert.deepEqual(targetRule(bow(hero(['barrage']))),{rule:'multiple',max:2});
  assert.deepEqual(targetRule(bow(hero(['bladestorm']))),{rule:'single',max:1},'a de corpo a corpo não vale para o arco');
  assert.deepEqual(targetRule({type:'customWeapon',actor:hero(['bladestorm']),system:{type:'melee',quality:''}}),{rule:'multiple',max:2});
  assert.deepEqual(targetRule(bow(hero(['barrage'],5))),{rule:'single',max:1},'sem PM não há alvo a mais');
  assert.deepEqual(targetRule(bow(hero([]),'Ataques com esta arma têm multi (2).')),{rule:'multiple',max:2});
  assert.equal(weaponTargets(bow(hero(['barrage']),'multi (2)')).max,3);
  assert.deepEqual(weaponTargets(bow(hero(['barrage']),'multi (3)')),{free:3,max:3,by:null,cost:0});
  assert.equal(targetText(bow(hero(['barrage']))),'alvo único, ou 2 com barrage (+10 PM)');
});

test('Provocar: quem provocou sai da fonte que o ProjectFU anota no efeito',()=>{
  const hero={documentName:'Actor',name:'Sorreio'};
  const before=globalThis.fromUuidSync;
  globalThis.fromUuidSync=u=>u==='Actor.h1'?hero:null;
  const foe=e=>({statuses:new Set(['provoked']),effects:[{statuses:new Set(['provoked']),...e}]});
  assert.equal(provoker(foe({origin:null,flags:{projectfu:{Source:{actorUuid:'Actor.h1'}}}})),hero);
  assert.equal(provoker(foe({origin:null})),true);
  globalThis.fromUuidSync=before;
});
