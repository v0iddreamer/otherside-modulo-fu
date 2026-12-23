import test from 'node:test';
import assert from 'node:assert/strict';
import { awardSession, resumeRest } from '../scripts/features/interlude/operations.mjs';
import { studyCard } from '../scripts/scan.mjs';

function setup(){
  const data={sessionPoints:{fabula:4,ultima:1}};
  globalThis.game={user:{isGM:true},settings:{get:(_,k)=>data[k],set:async(_,k,v)=>{data[k]=v;}}};
  globalThis.canvas={scene:{id:'camp'}};
  function hero(id){
    return {id,name:id,rests:0,updates:0,system:{resources:{hp:{value:10},mp:{value:20},exp:{value:1},zenit:{value:30}}},
      async update(changes){
        this.updates++;
        for(const [path,value] of Object.entries(changes))this.system.resources[path.split('.')[2]].value=value;
        if(this.failUpdate)throw Error('queda após gravação');
      },
      async rest(){if(this.failRest)throw Error('falha de descanso');this.rests++;}};
  }
  return {data,a:hero('Luna'),b:hero('Cain')};
}
test('EXP reconhece escrita sem confirmação, preserva novos pontos e bloqueia repetição',async()=>{
  const {a,b,data}=setup();
  const heroes=[a,b];
  b.failUpdate=true;
  await assert.rejects(awardSession({heroes,each:8,fab:4,ult:1},heroes),/queda/);
  assert.equal(data.sessionPoints.award.changes[0].done,true);
  data.sessionPoints.fabula++;
  b.failUpdate=false;
  await awardSession(null,heroes);
  assert.deepEqual(heroes.map(h=>[h.updates,h.system.resources.exp.value]),[[1,9],[1,9]]);
  assert.deepEqual(data.sessionPoints,{receipt:{each:8,count:2},fabula:1,ultima:0});
  await assert.rejects(awardSession(null,heroes),/já distribuída/);
});
test('estalagem retoma cobrança interrompida e aplica só o descanso em falta',async()=>{
  const {a,b,data}=setup();
  let finished=0;
  const pay=()=>resumeRest([a,b],null,'inn','Estalagem',()=>finished++,[[a,'zenit',10],[b,'zenit',10]]);
  a.failUpdate=true;
  await assert.rejects(pay(),/queda/);
  a.failUpdate=false;
  b.failRest=true;
  await assert.rejects(pay(),/falha de descanso/);
  assert.equal(finished,0);
  assert.deepEqual(data.restPending.done,[a.id]);
  await assert.rejects(resumeRest([a],null,'inn','Estalagem'),/mesmo grupo/);
  b.failRest=false;
  await pay();
  assert.equal(finished,1);
  assert.deepEqual(data.restPending,{});
  for(const h of [a,b])assert.deepEqual([h.rests,h.updates,h.system.resources.zenit.value],[1,1,20]);
});
test('Estudo respeita faixas do ProjectFU e separa a patente da vilania',()=>{
  const {a,data}=setup();
  Object.assign(a.system,{villain:{value:'minor'},rank:{value:'elite'},species:{value:'beast'},level:{value:17},traits:{value:'Furtivo'},
    resources:{hp:{value:37,max:80},mp:{value:22,max:40}}});
  const hidden=/ELITE|BESTA|VILÃO|NÍVEL|Furtivo|PV MÁX/;
  assert.doesNotMatch(studyCard(a,9),hidden);
  data.useRevisedStudyRule=true;
  assert.doesNotMatch(studyCard(a,6),hidden);
  const first=studyCard(a,7);
  assert.match(first,/BESTA · ELITE/);
  assert.match(first,/>80<.*>40</);
  assert.doesNotMatch(first,/37|22|Furtivo|VILÃO|NÍVEL/);
  assert.match(studyCard(a,10),/Furtivo/);
});

import { Interlude } from '../scripts/features/interlude/interlude.mjs';
test('Fim da sessão funciona fora do acampamento e a falha do chat não reabre o pagamento',async()=>{
  const {a,b,data}=setup();
  game.user.id='gm';
  game.users={activeGM:game.user};
  const ctx=Object.assign(Object.create(Interlude),{heroes:()=>[a,b]});
  const warnings=[];
  globalThis.ui={notifications:{warn:m=>warnings.push(m),error:assert.fail}};
  globalThis.ChatMessage={create:async()=>{throw Error('offline');}};
  globalThis.foundry={applications:{api:{DialogV2:{
    wait:async o=>o.buttons[0].callback?.(null,{form:{querySelector:k=>k.includes('xpMember')?true:{value:k.includes('fab')?4:1}}}),
    confirm:async()=>true
  }}}};
  await ctx.openSession();
  await ctx.openSession();
  assert.equal(warnings.length,1);
  assert.deepEqual(data.sessionPoints.receipt,{each:8,count:2});
  assert.equal(a.updates,1);
  assert.equal(b.updates,1);
});
