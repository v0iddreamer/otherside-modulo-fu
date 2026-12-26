import test from 'node:test';
import assert from 'node:assert/strict';
import { travelMods, transport, travelStep, travelWait, travelIdea } from '../scripts/explore-travel.mjs';
import { Explore } from '../scripts/explore.mjs';
import { services, Settlements } from '../scripts/features/settlements/settlement.mjs';

test('cozinheiro precisa de Culinária e o veículo exige escolha explícita', () => {
  const hero = {name:'SussuBean',items:[{name:'Cozinheiro Viajante'},{name:'Moto',uuid:'bike',type:'classFeature',system:{data:{distanceMultiplier:2}}}]};
  assert.equal(travelMods([hero]).cook.length,0);
  hero.items.push({name:'Culinária'});
  const mods = travelMods([hero]);
  assert.equal(mods.cook.length,1);
  assert.equal(transport(mods).current.mult,1);
  assert.equal(transport(mods,'bike').current.mult,2);
  assert.equal(transport(mods,'air').current.mult,3);
  assert.equal(transport(mods,'removed').current.mult,1);
});

test('a névoa cobre também os hexágonos parciais nas bordas', () => {
  globalThis.canvas={dimensions:{sceneRect:{x:0,y:0,width:250,height:250}},grid:{getOffset:({x,y})=>({i:Math.floor(y/100),j:Math.floor(x/100)})}};
  const hexes=Explore._allHexes();
  assert.ok(hexes.includes('-1,0') && hexes.includes('2,3'));
});

test('votação descarta usuários inativos e destinos fora da vizinhança', () => {
  const x=Object.assign(Object.create(Explore),{votes:new Map(),_voters:()=>[{id:'a'}],partyHex:()=>'0,0',neighbors:()=>['0,1']});
  x._applyVote('b','0,1');
  x._applyVote('a','0,3');
  assert.equal(x.votes.size,0);
});

test('pincel de assentamento, locais antigos sem porte e preços oficiais', async()=>{
  globalThis.game={user:{isGM:true}};
  const x=Object.assign(Object.create(Explore),{_inside:()=>true,state:()=>({terrain:{}}),tool:'paint',brush:'assentamento',contentDialog:(k,t)=>[k,t],content:()=>null,terrainOf:()=>'assentamento',openEvent:(k,ct)=>ct});
  assert.deepEqual(x._editHex('1,1'),['1,1',true]);
  assert.equal((await x.arrive('1,1')).level,null);
  x.content=()=>({type:'assentamento',level:4});
  assert.equal((await x.arrive('1,1',true)).level,4);
  assert.deepEqual([0,1,2,3,4,5].map(l=>services(l).length),[0,0,3,3,3,0]);
});

test('viagem mostra o resultado antes do chat e resiste à falha de envio',async t=>{
  globalThis.ui={notifications:{warn(){}}};
  t.mock.method(console,'warn',()=>{});
  const x=Object.assign(Object.create(Explore),{state:()=>({})});
  for(const [total,kind] of [[1,'descoberta'],[4,null],[6,'perigo']]){
    const order=[];
    globalThis.Roll=class {async evaluate(){this.total=total;return this} async toMessage(){order.push('chat');throw Error('offline')}};
    const result=await x.travelRoll(8,travelMods([]),[],false,r=>order.push(r.kind));
    assert.equal(result.kind,kind);
    assert.deepEqual(order,[kind,'chat']);
  }
});

test('mercado cobra somente o herói autorizado e exige um porte definido',async()=>{
  const writes=[];
  const hero={isOwner:true,name:'Luna',system:{resources:{ip:{value:1,max:4},zenit:{value:25}}},update:v=>writes.push(v)};
  globalThis.foundry={applications:{api:{DialogV2:{wait:async()=>2}}}};
  globalThis.ChatMessage={create:()=>{},getSpeaker:()=>({})};
  const party=[{isOwner:false},hero];
  await Settlements.visit('market',{level:0},party,'Ruína');
  assert.equal(writes.length,0);
  await Settlements.visit('market',{level:2},party,'Porto');
  assert.deepEqual(writes,[{'system.resources.zenit.value':5,'system.resources.ip.value':3}]);
});

/** Mapa de mentira, com relógio, rolagens marcadas e tudo o que saiu para o grupo. */
function table(dice,st){
  const seen={messages:[],notice:[],broadcast:[],arrived:[]};
  Object.assign(st,{log:[],visited:[],trail:[],routeDie:0,t0:0});
  globalThis.canvas={scene:{id:'map'},grid:{getCenterPoint:({i,j})=>({x:i,y:j})}};
  globalThis.game={user:{isGM:true},time:{worldTime:0,async advance(n){this.worldTime+=n;}},socket:{emit:(_,m)=>seen.broadcast.push(m)}};
  globalThis.ui={notifications:{info:m=>seen.notice.push(m),warn:assert.fail,error:assert.fail}};
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=dice.shift();return this;}async toMessage(){seen.messages.push(this.formula);}};
  const token={w:1,h:1,document:{async update(){}}};
  const x=Object.assign(Object.create(Explore),{
    state:()=>st,save:async patch=>Object.assign(st,patch),heroes:()=>[],partyHex:()=>st.trail.at(-1)??'0,0',
    partyToken:()=>token,votes:new Map(),dieOf:k=>k==='3,0'?12:8,terrainOf:()=> 'campo',
    _emitPan(){},refresh(){},arrive:k=>seen.arrived.push(k)
  });
  return {x,...seen};
}
const when=x=>{const c=x.clock();return `dia ${c.day} ${c.label}`};

test('cada hexágono é um dia de viagem, com uma rolagem, relógio, chat, aviso e chegada após o perigo',async()=>{
  const st={};
  const {x,messages,notice,broadcast,arrived}=table([3,4,6,1],st);
  await Promise.all([x.step('1,0'),x.step('1,0')]);
  assert.deepEqual(messages,['1d8'],'dois cliques no mesmo instante valem um passo');
  assert.equal(when(x),'dia 1 TARDE');
  await x.rest({id:'map'});
  assert.equal(when(x),'dia 2 MANHÃ','acampar leva à manhã seguinte');
  await x.step('2,0');
  assert.equal(when(x),'dia 2 TARDE');
  await x.step('3,0');
  assert.equal(when(x),'dia 3 TARDE','sem acampar o dia também passa');
  assert.deepEqual(messages,['1d8','1d8','1d12'],'vale a maior ameaça do trecho');
  assert.equal(x.event.kind,'perigo');
  assert.deepEqual(arrived,['1,0','2,0'],'o perigo segura a chegada');
  await x._onClick({target:{closest:()=>({dataset:{x:'close'}})}});
  assert.deepEqual(arrived,['1,0','2,0','3,0']);
  assert.deepEqual([x.rolled.die,x.rolled.total,x.rolled.kind],[12,6,'perigo'],'a frase do alto conta a rolagem');
  assert.equal(notice.length,0,'sem aviso repetido do Foundry');
  assert.equal(broadcast.filter(m=>m.t==='xtravel').length,3);
  // rolagem adiantada pelo mestre: vale para o próximo hexágono, sem outra
  await x._testTravel('3,0',8);
  assert.equal(x.event.kind,'descoberta');
  x.closeEvent();
  assert.equal(st.travelPaid,true);
  await x.step('4,0');
  assert.equal(messages.length,4);
  assert.equal(st.travelPaid,false);
});

test('ritmo da mesa: a escolha vale, o padrão antigo de 2 por dia não',()=>{
  const read=flag=>Object.create(Explore).state({getFlag:()=>flag}).hexPerDay;
  assert.equal(read({}),1);
  assert.equal(read({hexPerDay:2,hoursPerHex:6}),1);
  assert.equal(read({hexPerDay:2,pace:true}),2);
  assert.equal(read({hexPerDay:4}),4);
  assert.equal(travelWait(false,1),'Ao entrar no próximo hexágono');
  assert.equal(travelWait(false,3),'Daqui a 3 hexágonos');
});

test('escala da mesa, transporte aéreo e as duas tabelas do Guia',()=>{
  const st={hexPerDay:2};
  const rolls=[];
  let now=0;
  for(let i=1;i<=12;i++){
    const step=travelStep(st,3,{now});
    st.travelLeft=step.travelLeft;
    now+=step.seconds;
    if(step.due) rolls.push([i,now/3600]);
  }
  assert.deepEqual(rolls,[[6,11],[12,35]],'seis hexágonos por dia, parando à tarde');
  assert.deepEqual(travelStep({},1),{seconds:11*3600,due:true,travelLeft:0});
  assert.deepEqual(travelStep({hexPerDay:4},1,{stop:true}),{seconds:11*3600,due:true,travelLeft:0},'chegar antes conta o dia inteiro');
  for(const mult of [2,3]){
    let left=0,n=0,due=false;
    while(!due){({due,travelLeft:left}=travelStep({travelLeft:left},mult));n++;}
    assert.equal(n,mult);
  }
  for(const kind of ['perigo','descoberta']) for(let i=1;i<=20;i++) assert.ok(travelIdea(kind,i));
  assert.match(travelIdea('perigo',11),/vilão menor/);
});

test('Destino antes do fim do dia encerra o trecho uma vez e usa a maior ameaça',async()=>{
  const st={on:true,hexPerDay:4,log:[],visited:[],trail:[],routeDie:0};
  globalThis.canvas={scene:{id:'map'},grid:{getCenterPoint:()=>({x:1,y:1})}};
  globalThis.game={user:{isGM:true},time:{worldTime:0,async advance(n){this.worldTime+=n;}},socket:{emit(){}}};
  globalThis.ui={notifications:{info(){},warn:assert.fail,error:assert.fail}};
  const order=[];
  const x=Object.assign(Object.create(Explore),{
    state:()=>({...st}),save:async patch=>Object.assign(st,patch),heroes:()=>[],partyHex:()=>st.trail.at(-1)??'0,0',
    partyToken:()=>({w:1,h:1,document:{async update(){}}}),votes:new Map(),dieOf:k=>k==='1,0'?12:6,
    terrainOf:()=> 'campo',content:k=>k==='2,0'?{type:'assentamento'}:null,
    _emitPan(){},refresh(){},arrive:k=>order.push(k),
    travelRoll:async (die,_m,_h,_r,rolled)=>{order.push(die);await rolled({die,total:4});}
  });
  await x.step('1,0');
  await x.step('2,0');
  assert.deepEqual(order,['1,0',12,'2,0']);
  assert.equal(st.routeDie,0);
  assert.equal(st.travelLeft,0);
});
