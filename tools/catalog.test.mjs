import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { profiles, habitats } from '../scripts/features/forge/catalog.mjs';
import { gallery, searchGallery, suggestions } from '../scripts/features/forge/art.mjs';
import { interpret } from '../scripts/features/forge/oracle.mjs';
import { initial } from '../scripts/features/forge/ui.mjs';
import { levels, roles, species, forge } from '../scripts/features/forge/rules.mjs';
import { actorData } from '../scripts/features/forge/actor.mjs';

const read=(text,seed=initial(),locks=new Set())=>interpret(text,seed,initial(),{},locks);
const images=r=>suggestions(r).map(x=>x.id);

test('Catálogo · cada nome leva ao perfil e à espécie corretos em todas as patentes e níveis',()=>{
  assert.equal(new Set(profiles.map(p=>p.name)).size,profiles.length);
  assert.deepEqual(new Set(profiles.map(p=>p.species)),new Set(Object.keys(species)));
  for(const profile of profiles){
    assert.ok(profile.roles.every(role=>Object.hasOwn(roles,role)));
    for (const word of profile.aliases) {
      const result=read(word);
      assert.equal(result.profile,profile,word);
      assert.equal(result.draft.species,profile.species,word);
    }
    for(const level of levels) for (const [rank,label] of [['soldier','soldado'],['elite','elite'],['champion','campeão 3']]){
      const text=profile.name+' '+label+' nível '+level;
      const {draft:d,profile:p}=read(text);
      assert.equal(p,profile,text);
      assert.deepEqual([d.level,d.rank,d.species],[level,rank,profile.species],text);
      assert.equal(d.traits.split(',').length,4,text);
      assert.deepEqual(forge(d).errors,[],text);
      const npc=actorData(d);
      assert.equal(npc.system.species.value,d.species);
      assert.ok(npc.items.some(x=>x.type==='basic' && x.name===d.attack),text);
    }
  }
});

test('Oráculo · ambiente genérico percorre sugestões locais sem mudar as listas do mestre',()=>{
  for (const [theme,names] of Object.entries(habitats)) {
    let seed=initial({theme:{id:theme}});
    const namesSeen=new Set();
    for (const name of names) {
      const result=read('criatura',seed);
      assert.equal(result.profile.name,name,theme);
      assert.ok(images(result).length,name);
      assert.equal(result.draft.theme,theme);
      assert.equal(result.draft.publish,false);
      namesSeen.add(result.profile.name);
      seed=result.draft;
    }
    assert.equal(namesSeen.size,names.length);
  }
  const seed=initial({theme:{id:'esquecido'}});
  assert.deepEqual(images(read('golem',seed)),['crystal_golem']);
  assert.deepEqual(images(read('golem de madeira')),['wood_golem']);
  assert.deepEqual(images(read('criatura de gelo')),['polar_bear']);
  assert.deepEqual(images(read('serpente do mar')),['sea_snake']);
  assert.equal(read('lobo da floresta').draft.role,'hunter');
});

test('Oráculo · distingue fraqueza, aparência, ataque e imunidade obrigatória',()=>{
  const ice=read('Dragão de gelo vulnerável a fogo');
  assert.equal(ice.draft.damage,'ice');
  assert.equal(forge(ice.draft).aff.fire,-1);
  assert.deepEqual(images(ice),['ice_dragon']);
  const dual=read('Dragão de gelo, ataque de fogo');
  assert.deepEqual(forge(dual.draft).attacks.map(a=>a.type),['fire','ice']);
  assert.deepEqual(images(dual),['ice_dragon']);
  const fixed=read('Golem de ferro vulnerável a veneno');
  assert.equal(forge(fixed.draft).aff.poison,2);
  assert.equal(fixed.draft.damage,'physical');
  assert.ok(fixed.notices.some(n=>n.includes('Afinidade não aplicada')));
  assert.deepEqual(images(fixed),['iron_golem']);
});

test('Oráculo · profissão e comportamento modificam a ficha. Um alvo citado não substitui o atacante',()=>{
  for (const [concept,role,status] of [
    ['aranha gigante venenosa','saboteur','poisoned'],['sereia que confunde','saboteur','dazed'],
    ['troll que enfraquece','saboteur','weak'],['harpia que assusta','saboteur','shaken'],
    ['golem sentinela que congela','sentinel','slow'],
  ]) {
    const {draft}=read(concept);
    assert.deepEqual([draft.role,draft.onHit],[role,status],concept);
  }
  const mage=read('mago orc que lança raios');
  assert.deepEqual(images(mage),['orc_wizard']);
  assert.equal(mage.draft.ranged,true);
  assert.deepEqual(forge(mage.draft).magic,['Fulgur']);
  const priest=read('xamã orc que conjura barreira');
  assert.deepEqual(images(priest),['orc_priest']);
  assert.deepEqual(forge(priest.draft).magic,['Barreira']);
  assert.equal(read('necromante que invoca esqueletos').profile.name,'Necromante');
  assert.equal(read('vampiro que caça lobos').profile.name,'Vampiro');
  const first=read('dragão de gelo').draft, second=read('dragão de gelo',first).draft;
  assert.notEqual(first.role,second.role);
  assert.notEqual(first.name,second.name);
});

test('A galeria inclui cada PNG CC0 uma vez e só sugere caminhos locais conhecidos',()=>{
  const path=new URL('../styles/creatures-cc0/',import.meta.url);
  const files=readdirSync(path).filter(f=>f.endsWith('.png'));
  assert.deepEqual(gallery.map(a=>a.id+'.png').sort(),files.sort());
  const credits=readFileSync(new URL('CREDITS.txt',path),'utf8');
  for (const picture of gallery) {
    assert.match(picture.id,/^[a-z0-9_]+$/);
    assert.equal(picture.path,'modules/otherside-modulo-fu/styles/creatures-cc0/'+picture.id+'.png');
    assert.ok(credits.includes(picture.id+'.png  monster/'));
    const data=readFileSync(new URL(picture.id+'.png',path));
    assert.equal(data.toString('hex',0,8),'89504e470d0a1a0a');
    assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[32,32]);
  }
  assert.equal(searchGallery('dragao de gelo')[0].id,'ice_dragon');
  assert.equal(searchGallery('rato de veneno')[0].id,'green_rat');
  assert.deepEqual(searchGallery('<script>'),[]);
});

test('Arte opcional · respeita nome, retrato, travas, token e ausência de correspondência',()=>{
  const seed={...initial(),img:'worlds/campanha/arte.png'};
  const r=read('"Cinza", rato de veneno',seed);
  assert.equal(r.draft.img,seed.img);
  assert.equal(r.draft.name,'Cinza');
  assert.deepEqual(images(r),['green_rat']);
  const path=suggestions(r)[0].path;
  const npc=actorData({...r.draft,img:path});
  assert.equal(npc.img,path);
  assert.equal(npc.prototypeToken.texture.src,path);
  assert.equal(seed.img,'worlds/campanha/arte.png');
  assert.deepEqual(images(read('lobo de gelo',seed,new Set(['species']))),[]);
  assert.deepEqual(images(read('pirata de gelo')),[]);
  assert.deepEqual(images(read('lobo alfa')),['warg']);
  assert.deepEqual(images(read('lobo comum')),['wolf']);
});
