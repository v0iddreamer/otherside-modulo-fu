import test from 'node:test';
import assert from 'node:assert/strict';
import { scan,defaults,folderPath } from '../scripts/features/forge/collections.mjs';
import { byEnvironment,matches,recommend } from '../scripts/features/forge/visual-profile.mjs';
import { applyChoice,artFields } from '../scripts/features/forge/visual-ui.mjs';
import { interpret } from '../scripts/features/forge/oracle.mjs';
import { initial } from '../scripts/features/forge/ui.mjs';
import { actorData } from '../scripts/features/forge/actor.mjs';
import { MODULE_ID } from '../scripts/util.mjs';
import { azurePaths } from '../scripts/features/forge/azure-art.mjs';

const root='otherside-art';
const dir=root+'/Aekashics%20Librarium%20Static%20Battlers';
const pack=root+'/Tyler%20Favorites%20Pack';
const side=dir+'/Sideview%20Batch%20Battlers';
const front=dir+'/Frontview%20Batch%20Battlers';
const group=pack+'/3rd%2050';
const index={
  [root]:{dirs:[dir,pack,root+'/Azure']},
  [root+'/Azure']:{dirs:[root+'/Azure/beasts']},
  [root+'/Azure/beasts']:{files:[root+'/Azure/beasts/Mountain%20Winter%20Wolf.png',root+'/Azure/beasts/bee.png']},
  [dir]:{dirs:[side,front]},
  [side]:{files:['Ice Golem','Forest Golem','Mountain Winter Wolf','Ice Lion','Ice Yeti','Mountain Wolf'].map(n=>side+'/'+n+'.png')},
  [front]:{files:[front+'/Ice%20Golem.png']},
  [pack]:{dirs:[group]},
  [group]:{dirs:[group+'/420 MV Large',group+'/Faces',group+'/Raw Full Resolution',group+'/Soft Filtered']},
  [group+'/420 MV Large']:{files:[group+'/420 MV Large/Blue Dragon.png']},
  [group+'/Faces']:{dirs:[group+'/Faces/Individual']},
  [group+'/Faces/Individual']:{files:[group+'/Faces/Individual/Blue Dragon.png']},
  [group+'/Raw Full Resolution']:{files:[group+'/Raw Full Resolution/Blue Dragon.png']},
  'meus':{dirs:['meus/outros'],files:['meus/Guia.txt']},
  'meus/outros':{files:['meus/outros/Alquimista.png','meus/outros/Rato de veneno.webp']},
};
const read=async p=>{if(!index[p])throw Error(p);return index[p];};
const make=(text,d=initial())=>interpret(text,d,initial(),{},new Set());
test('Pastas descompactadas, espaços codificados e cópia parcial do Azure',async()=>{
  const data=await scan(defaults,false,read);
  assert.deepEqual(data.warnings,[]);
  assert.equal(data.entries.length,7);
  assert.equal(data.entries.filter(x=>x.source==='azure').length,1);
  assert.equal(data.entries.find(x=>x.title==='Ice Golem').front,front+'/Ice%20Golem.png');
  assert.equal(data.entries.filter(x=>x.pixel).length,0);
  assert.equal(folderPath('Data/otherside-art/'),root);
  for(const p of ['','../dados','C:/meu','https://exemplo','a/%2E%2E/b'])assert.throws(()=>folderPath(p));
});
test('Azure ativo sem pasta local usa apenas o inventário conferido e não exige Sequencer',async()=>{
  const data=await scan({...defaults,root:'ausente'},true,read);
  assert.equal(data.entries.length,253);
  assert.equal(new Set(azurePaths).size,253);
  assert.ok(data.warnings.length);
  assert.equal(recommend(data,make('Lobo de gelo'))[0].title,'Mountain Winter Wolf');
  assert.ok((await scan({...defaults,azure:false,root:'ausente'},true,read)).entries.length===0);
});
test('Frio restrito, origem particular e ausência de correspondência',async()=>{
  const data=await scan({...defaults,mode:'strict',customPath:'meus'},false,read);
  assert.deepEqual(recommend(data,make('Golem de gelo')).map(x=>x.title),['Ice Golem']);
  assert.deepEqual(recommend(data,make('Dragão de gelo')),[]);
  assert.deepEqual(recommend(data,make('Lobo de lugar frio e esquecido')).map(x=>x.title),['Mountain Winter Wolf']);
  assert.equal(recommend(data,make('Rato de veneno'))[0].source,'custom');
  assert.equal(recommend(data,make('Alquimista'))[0].source,'custom');
  assert.ok(matches(data.entries.find(x=>x.title==='Ice Lion'),'leão de gelo'));
  const first=make(byEnvironment(data,'gelo',null));
  const next=make(byEnvironment(data,'gelo',first.profile.name));
  assert.notEqual(first.profile.name,next.profile.name);
  assert.ok(recommend(data,next).length);
});
test('O conjunto liga token lateral, retrato e apresentação ao NPC e mantém os cálculos',async()=>{
  const data=await scan(defaults,false,read);
  const entry=data.entries.find(x=>x.title==='Ice Golem');
  const d=make(entry.concept).draft;
  const before=actorData(d);
  applyChoice(d,{slot:'all',entry});
  const a=actorData(d);
  assert.equal(a.prototypeToken.texture.src,entry.path);
  assert.equal(a.img,entry.front);
  assert.equal(a.flags[MODULE_ID].cutinArt,entry.front);
  assert.deepEqual(a.system,before.system);
  assert.deepEqual(a.items,before.items);
  assert.deepEqual(artFields(make('Gosma de gelo',d).draft),artFields(d));
  assert.deepEqual(artFields(a.flags[MODULE_ID].forge.draft),artFields(d));
});
test('Tyler usa o arquivo de 420 px e o rosto, original apenas por escolha explícita',async()=>{
  const entry=(await scan(defaults,false,read)).entries.find(x=>x.source==='tyler');
  const d=make('Dragão').draft;
  applyChoice(d,{entry,slot:'all'});
  assert.match(d.img,/Faces/);
  assert.match(d.tokenImg,/420 MV Large/);
  assert.equal(d.tokenImg,d.cutinArt);
  applyChoice(d,{slot:'cutinArt',path:entry.raw});
  assert.match(d.cutinArt,/Raw Full/);
  assert.match(d.tokenImg,/420 MV Large/);
  const old={img:'antiga.png'};
  applyChoice(old,{slot:'img',path:'nova.png'});
  assert.equal(old.tokenImg,'antiga.png');
  assert.equal(old.cutinArt,'antiga.png');
});
test('CC0 é opcional e fotos manuais não dependem das coleções',async()=>{
  const data=await scan({...defaults,lib:false,tyler:false,azure:false,cc0:true},true,read);
  assert.equal(data.entries.length,164);
  assert.ok(recommend(data,make('Dragão de gelo')).some(e=>e.pixel.id==='ice_dragon'));
  const d=make('Mago').draft;
  d.img='worlds/minha/arte.webp';
  assert.equal(actorData(d).prototypeToken.texture.src,d.img);
});
