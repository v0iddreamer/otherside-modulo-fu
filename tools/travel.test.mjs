import test from 'node:test';
import assert from 'node:assert/strict';
import { travelMods, transport } from '../scripts/explore-travel.mjs';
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

test('serviços de cada porte de assentamento', () => {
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

