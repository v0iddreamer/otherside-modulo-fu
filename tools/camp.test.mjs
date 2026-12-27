import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog,eligible,known,resolveActivity,ingredients,chooseFlavor,snapshot } from '../scripts/features/interlude/camp.mjs';
import { Interlude } from '../scripts/features/interlude/interlude.mjs';
import { travelMods } from '../scripts/explore-travel.mjs';
import { Explore } from '../scripts/explore.mjs';
const activity=id=>catalog.find(a=>a.id===id);
const hero=id=>({
  id,name:id,flags:{},items:[],type:'character',hasPlayerOwner:true,
  system:{level:{value:8},resources:{hp:{value:11,max:30},mp:{value:10,max:20},ip:{value:3,max:5},zenit:{value:20}}},
  getFlag(_,k){return this.flags[k];},async setFlag(_,k,v){this.flags[k]=v;},async unsetFlag(_,k){delete this.flags[k];},
  async createEmbeddedDocuments(_,items){this.items.push(...items);},
  async update(data){for(const [k,v] of Object.entries(data)) this.system.resources[k.split('.')[2]].value=v;},
  testUserPermission(u){return u.id===id;}
});
function dice(...list){globalThis.Roll=class {async evaluate(){return {total:list.shift()};}};}
test('15 atividades e filtros de alvo',()=>{
  const a=hero('A'),b=hero('B'),party=[a,b];
  b.items=[{type:'class',name:'Gourmet'}];
  assert.equal(new Set(catalog.map(x=>x.id)).size,15);
  for(const [id,expected] of [['double',[b]],['map',[a]],['gather',[b]],['search',party]]) assert.deepEqual(eligible(activity(id),a,party),expected);
});
test('Exploração respeita PI máximo, zênites do autor e metade do que foi recuperado',async()=>{
  const a=hero('A'),b=hero('B'),before=snapshot([a]);
  dice(6,1);
  await resolveActivity(activity('search'),a,b);
  assert.equal(b.system.resources.ip.value,5);
  assert.equal(a.system.resources.zenit.value,420);
  a.system.resources.hp.value=30;
  a.system.resources.mp.value=20;
  await resolveActivity(activity('search'),a,b,null,before.A);
  assert.equal(a.system.resources.hp.value,20);
  assert.equal(a.system.resources.mp.value,15);
});
test('Colheita, escolha de sabor e capacidade de Culinária',async()=>{
  const h=hero('A');
  h.items=[{name:'Culinária',system:{level:{value:1}}}];
  dice(6,1,6);
  await resolveActivity(activity('gather'),h,h);
  assert.equal(h.flags.campFlavors,3);
  await chooseFlavor(h,'sweet');
  assert.equal(h.items[1].system.data.taste,'sweet');
  assert.equal(h.flags.campFlavors,2);
  h.items[1].system.data.quantity=12;
  await ingredients(h,2);
  assert.equal(h.items[2].system.data.quantity,1);
  assert.equal(h.flags.campFlavors,2);
});
test('apenas o dono escolhe, sem duplicar a atividade, uso de Cartografia só para o titular',async()=>{
  const a=hero('A'),b=hero('B');
  const state={interlude:{on:true,session:'s',rested:true,picks:{}}};
  globalThis.game={actors:[a,b],user:{isGM:true},users:{get:id=>({id,active:true})},settings:{get:(_,k)=>state[k],set:(_,k,v)=>{state[k]=v;}}};
  globalThis.foundry={utils:{randomID:()=> 'test'}};
  globalThis.ChatMessage={create:async()=>{}};
  const msg={actorId:'A',session:'s',op:'train',ids:['map','double']};
  await Interlude._queue({...msg,u:'B'});
  assert.equal(known(a).length,0);
  await Interlude._queue({...msg,u:'A'});
  assert.equal(known(a).length,2);
  assert.equal(travelMods([a]).cartography.length,0);
  const use={...msg,u:'A',op:'act',itemId:'map',targetId:'A'};
  await Promise.all([Interlude._queue(use),Interlude._queue(use)]);
  assert.equal(a.flags.camp.length,1);
  assert.deepEqual(travelMods([a]).cartography,['A']);
  const dia={stage:'noite',roll:{base:8,carto:true},days:[{n:1}]};
  const refeitas=[];
  const x={heroes:()=>[a,b],_aqui:()=>null,travelRoll:async(base,_m,_h,repeat)=>({base,repeat,kind:null}),_resultado:async(t,r)=>refeitas.push([t.days.length,r.repeat])};
  await Explore._denovo.call(x,dia,'B');
  assert.equal(a.flags.camp.length,1);
  await Explore._denovo.call(x,dia,'A');
  assert.equal(a.flags.camp.length,0);
  assert.deepEqual(refeitas,[[0,true]],'a rolagem refeita troca o registro do dia');
});
test('somente quem descansou perde o benefício anterior',async()=>{
  const a=hero('A'),b=hero('B');
  a.flags.camp=b.flags.camp=[{key:'map'}];
  const state={interlude:{on:true,members:['B']}};
  globalThis.game={actors:[a,b],user:{isGM:true},settings:{get:(_,k)=>state[k],set:(_,k,v)=>{state[k]=v;}}};
  await Interlude._confirmRest();
  assert.equal(a.flags.camp.length,1);
  assert.equal(b.flags.camp,undefined);
});
test('Corujão respeita o limite do projeto e Aulas de Magia registra o feitiço',async()=>{
  const h=hero('A'),t=hero('B');
  const project={name:'Nave',system:{progress:{current:8,max:10}},async update(data){this.system.progress.current=data['system.progress.current'];}};
  await resolveActivity(activity('night'),h,h,project);
  assert.equal(project.system.progress.current,10);
  globalThis.foundry={utils:{randomID:()=> 'spell'}};
  await resolveActivity(activity('magic'),h,t,{name:'Vortex'});
  assert.equal(t.flags.camp[0].name,'Aulas de Magia · Vortex');
});
test('atividades nativas são reconhecidas sem exigir configuração duplicada',()=>{
  const h=hero('A');
  h.items=[{id:'a',type:'optionalFeature',name:'Cartografia',system:{data:{type:'projectfu.campActivity'}}}];
  h.flags.campTraining=['map','night'];
  assert.deepEqual(known(h).map(a=>a.id),['map','night']);
});

test('Colheita exige a classe Gourmet e não basta ter Culinária',()=>{
  const a=hero('A'),b=hero('B');
  a.items=[{type:'skill',name:'Culinária'}];
  b.items=[{type:'class',name:'Gourmet'}];
  assert.deepEqual(eligible(activity('gather'),a,[a,b]),[b]);
  a.items.push({type:'optionalFeature',name:'Inventada',system:{data:{type:'projectfu.campActivity'}}});
  assert.deepEqual(known(a),[]);
});
test('Treinamento Marcial distingue descanso longo e Forja limita a criação',async()=>{
  const a=hero('A');
  a.flags.camp=[{key:'multi'},{key:'double'}];
  const state={interlude:{on:true,members:['A']}};
  globalThis.game={actors:[a],user:{isGM:true},settings:{get:(_,k)=>state[k],set:(_,k,v)=>{state[k]=v;}}};
  await Interlude._confirmRest();
  assert.deepEqual(a.flags.camp.map(m=>m.key),['multi']);
  assert.match(a.flags.camp[0].desc,/descanso longo/);
  assert.match(await resolveActivity(activity('forge'),a,a,{id:'Criar',name:'Criar'}),/arma, armadura ou escudo/);
});
test('Laços permitem trocar entre pares sem sobrescrever outra emoção',async()=>{
  const h=hero('A');
  h.system.bonds=[{name:'B',admInf:'admiration',loyMis:'loyalty'}];
  h.update=async data=>{h.system.bonds=data['system.bonds'];};
  globalThis.ui={notifications:{warn(){}}};
  globalThis.ChatMessage={create:async()=>{},getSpeaker:()=>({})};
  const values={mode:'swap',which:'0',remove:'admInf',emo:'mistrust'};
  const run=()=>Interlude._bond.call({_req(){}},h,{querySelector:q=>({value:values[q.split('"')[1]]})});
  await run();
  assert.equal(h.system.bonds[0].loyMis,'loyalty');
  values.emo='affection';
  await run();
  assert.equal(h.system.bonds[0].admInf,'');
  assert.equal(h.system.bonds[0].affHat,'affection');
});
