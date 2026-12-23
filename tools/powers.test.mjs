import test from 'node:test';
import assert from 'node:assert/strict';
import {MODULE_ID as ID} from '../scripts/util.mjs';
import {forgeDamage} from '../scripts/features/forge/automation.mjs';
import {resolveBasic,permitted,locked,recordGuard,phase,syncFields,adaptHit,doBossAction,
  actionSpent,initPowers,serial,reactions,choosePower,powerControls} from '../scripts/features/forge/powers.mjs';

async function update(values){
  for(const [path,value] of Object.entries(values)){
    const keys=path.split('.'),key=keys.pop();
    keys.reduce((o,k)=>o[k],this)[key]=value;
  }
}
function battle(boss='',skills=[]){
  const b={started:true,id:'battle',round:1,system:{rounds:{1:[]}},combatants:[],isTurnStarted:true,
    countTurnsLeft:()=>({c:1})};
  const add=(id,hero=false)=>{
    const actor={id,uuid:'Actor.'+id,type:hero?'character':'npc',name:id,flags:{[ID]:{}},
      effects:[],statuses:new Set(),system:{level:{value:10},rank:{value:'soldier'},
        resources:{hp:{max:100,value:100},mp:{max:50,value:50},fp:{value:1}}},
      items:[0,1].map(attackSlot=>({type:'basic',id:'a'+attackSlot,flags:{[ID]:{attackSlot}}})),update,
      async toggleStatusEffect(id,{active}){this.statuses[active?'add':'delete'](id);},
      async createEmbeddedDocuments(_,docs){this.effects.push(...docs.map(d=>({...d,id:'auto'})));},
      async deleteEmbeddedDocuments(_,ids){this.effects=this.effects.filter(e=>!ids.includes(e.id));}};
    const c={id,actor,parent:b,faction:hero?'friendly':'hostile',flags:{[ID]:{}},totalTurns:1,
      async setFlag(ns,k,v){this.flags[ns][k]=v;},update};
    b.combatants.push(c);
    return c;
  };
  const c=b.combatant=add('c'),a=c.actor,h=add('hero',true);
  a.system.rank.value='champion';
  a.flags[ID].forge={draft:{method:'quick',rank:'champion',boss,skills}};
  const user={id:'gm',isGM:true};
  globalThis.game={user,users:{activeGM:user},settings:{get:()=>true},combat:b};
  return {b,c,h,a,add,state:c.flags[ID]};
}
test('Caçador aguarda um turno próprio, mesmo com vários turnos na rodada',async()=>{
  const {b,c,a}=battle('',['huntStrong']);
  await resolveBasic(b,a,a.items[1],{});
  assert.ok(locked(b,c));
  b.system.rounds[1].push('c','hero');
  assert.ok(locked(b,c));
  b.system.rounds[1].push('c');
  assert.ok(permitted(b,c,'a0'));
});
test('Guarda aprimorada vale no próximo turno e modifica somente o ataque correspondente',async()=>{
  const {b,c,a}=battle('',['guard']);
  await recordGuard(b,c);
  b.system.rounds[1].push('c');
  assert.ok(permitted(b,c,'a0'));
  assert.ok(!permitted(b,c,'a1'));
  await resolveBasic(b,a,a.items[0],{id:'free',additionalData:{othersideBait:true}});
  assert.ok(!permitted(b,c,'a1'));
  await resolveBasic(b,a,a.items[0],{id:'enhanced'});
  for(const id of ['free','enhanced']){
    const bonuses=[];
    const ctx={sourceActor:a,item:a.items[0],sourceInfo:{checkId:id},affinity:1,modifiers:new Set(['affinity']),addBonus:(_,n)=>bonuses.push(n)};
    forgeDamage(ctx);
    assert.equal(ctx.affinity,id==='free'?1:0);
    assert.deepEqual(bonuses,id==='free'?[]:[5]);
  }
});
test('Recuperação só remove condições com três ou mais, respeitando a aura',async()=>{
  const {b,c,a}=battle('aura',['recover']);
  const end=()=>phase(b,{type:'FU.EndOfTurn',combatant:c});
  a.statuses=new Set(['slow','weak','guard']);
  await end();assert.equal(a.statuses.size,3);
  a.statuses.add('dazed');
  await end();assert.deepEqual([...a.statuses],['slow','guard']);
});
test('Vida e morte alterna dano e cura, sem empilhar e sem remover efeitos externos',async()=>{
  const {b,a,h}=battle('life');
  const bonuses=[];
  const hit=()=>forgeDamage({sourceActor:h.actor,addBonus:(_,n)=>bonuses.push(n)});
  hit();b.round=2;hit();assert.deepEqual(bonuses,[5]);
  a.effects.push({id:'external'});
  await syncFields(b);const layer=a.effects[1];await syncFields(b);
  assert.equal(a.effects[1],layer);
  assert.equal(layer.system.changes[0].value,'10');
  await phase(b,{type:'FU.EndOfCombat',actors:[a,h.actor]});
  assert.deepEqual(a.effects,[{id:'external'}]);
});
test('Fogo e gelo inverte as afinidades e Adaptação substitui o tipo anterior',async()=>{
  const {b,a,c}=battle('binary');
  const values=()=>a.effects[0].system.changes.map(t=>Number(t.value));
  await syncFields(b);assert.deepEqual(values(),[2,-1]);
  b.round=2;await phase(b,{type:'FU.StartOfRound'});assert.deepEqual(values(),[-1,2]);
  a.flags[ID].forge.draft.boss='adapt';
  await adaptHit(b,c,'fire');assert.deepEqual(values(),[2]);
  a.system.level.value=30;await adaptHit(b,c,'ice');assert.deepEqual(values(),[3]);
  assert.match(a.effects[0].system.changes[0].key,/ice/);
});
test('Alcance da aura respeita percepção, facção e saída do emissor',async()=>{
  const {b,c,h,add,state}=battle('',['auraSlow']);
  const ally=add('ally');
  b.isTurnStarted=false;
  assert.equal(reactions(b)[0].key,'aura');
  state.heard=[ally.id,h.id];await syncFields(b);
  assert.equal(h.actor.effects.length,0);assert.equal(ally.actor.effects.length,1);
  c.defeated=true;await syncFields(b);assert.equal(ally.actor.effects.length,0);
});
test('Catástrofe usa PM efetivos no último turno, sem pagar duas vezes',async()=>{
  const {b,c,h,state,add}=battle('charge');
  const soldier=add('s').actor;soldier.system.resources.mp.value=12;
  state.points=88;b.countTurnsLeft=()=>({c:2});
  await assert.rejects(doBossAction(b,c),/último/);
  b.countTurnsLeft=()=>({c:1});
  assert.ok(!permitted(b,c,'a0'));assert.match(powerControls(b,c),/Usar Catástrofe/);
  await doBossAction(b,c);
  assert.equal(state.points,0);assert.equal(soldier.system.resources.mp.value,0);
  assert.equal(h.actor.system.resources.hp.value,70);assert.ok(h.actor.statuses.has('slow'));
  assert.ok(actionSpent(b,c));await assert.rejects(doBossAction(b,c));
});
test('Colapso avança apenas no erro total, dispara uma vez e considera afinidade',async()=>{
  const {b,a,h}=battle('',['collapse']);
  const clock={type:'rule',name:'Colapso',system:{progress:{current:5,max:6}},update};
  a.items.push(clock);h.actor.system.affinities={ice:{current:2}};
  const use=result=>resolveBasic(b,a,a.items[1],{additionalData:{targets:[{result:'miss'},{result}]}});
  await use('hit');assert.equal(clock.system.progress.current,5);
  await use('miss');await use('miss');assert.equal(clock.system.progress.current,6);
  assert.equal(a.system.resources.hp.value,90);assert.equal(h.actor.system.resources.hp.value,100);
});
test('Reforços reserva espaço, cobra 1 PU e impede repetição',async()=>{
  const {b,c,a,add,state}=battle('summon');
  add('s');await assert.rejects(doBossAction(b,c));
  add('h2',true);await assert.rejects(doBossAction(b,c,2));
  assert.equal(a.system.resources.fp.value,1);
  await doBossAction(b,c);assert.deepEqual(state.reinforcements,['s']);
  assert.equal(a.system.resources.fp.value,0);await assert.rejects(doBossAction(b,c));
});
test('Desgaste exige confirmação e troca Lento por Fraco',async()=>{
  const {b,h}=battle('opposed');b.combatant=h;
  const op=reactions(b)[0];let confirm=false;
  globalThis.foundry={applications:{api:{DialogV2:{confirm:async()=>confirm}}}};
  await choosePower(b,op);assert.equal(h.actor.statuses.size,0);
  confirm=true;await choosePower(b,op);await choosePower(b,op);
  assert.deepEqual([...h.actor.statuses],['slow','weak']);
});
test('Crise ativa uma única vez, inclusive após cura e nova queda',async()=>{
  const {a,h}=battle('crisis');
  const callbacks={};
  globalThis.Hooks={on:(k,fn)=>{callbacks[k]=fn;}};
  initPowers();
  const hp=async value=>{
    a.system.resources.hp.value=value;
    callbacks.updateActor(a,{system:{resources:{hp:{value}}}});
    await serial(()=>{});
  };
  await hp(50);assert.ok(h.actor.statuses.has('slow'));
  h.actor.statuses.clear();await hp(90);await hp(40);
  assert.equal(h.actor.statuses.size,0);
});
