import test from 'node:test';
import assert from 'node:assert/strict';
import {initial} from '../scripts/features/forge/ui.mjs';
import {interpret} from '../scripts/features/forge/oracle.mjs';
import {forge,spells,npcSpells} from '../scripts/features/forge/rules.mjs';
import {saveCreature} from '../scripts/features/forge/actor.mjs';

const generate=text=>interpret(text,initial(),initial());
const prompt='mago, morto vivo, necromante, nível 10, vilão menor, campeão, veneno, escuridão';
test('Forja | necromante de dois elementos conserva os quatro itens ao salvar',async()=>{
  const {draft:d,notices}=generate(prompt);
  assert.match(notices[0],/Necromante.*Veneno.*Trevas/);
  assert.deepEqual([d.villain,d.rank,d.species,d.level],['minor','champion','undead',10]);
  const m=forge(d);
  assert.equal(m.count,d.skills.length);
  assert.deepEqual(m.magic,['Umbra','Sopro Amaldiçoado','Roubo de Vida','Drain Spirit']);
  assert.equal(m.maxMP,120);
  class Actor {
    constructor(data){
      Object.assign(this,structuredClone(data));
      this.system.resources.hp.max=m.maxHP;
      this.system.resources.mp.max=m.maxMP;
      this.system.derived.init.value=m.init;
      this.system.derived.def.value=m.a[0]+m.df;
      this.system.derived.mdef.value=m.a[1]+m.mf;
    }
    static create(data){ return new Actor(data); }
  }
  globalThis.game={user:{isGM:true},folders:[{type:'Actor',name:'OtherSide · Forja',id:'folder'}]};
  globalThis.CONFIG={Actor:{documentClass:Actor}};
  globalThis.foundry={utils:{randomID:()=>crypto.randomUUID()}};
  globalThis.fromUuid=async uuid=>{
    const key=m.magic.find(k=>uuid.endsWith(spells[k]));
    assert.equal(uuid,'Compendium.projectfu.'+(npcSpells.includes(key)?'game-master':'skills')+'.Item.'+spells[key]);
    return {type:'spell',toObject:()=>({type:'spell',system:{isOffensive:{value:true},effects:{entries:[]},rollInfo:{damage:{type:{value:'physical'},value:15}}}})};
  };
  const a=await saveCreature(d,null,false);
  const items=a.items.filter(i=>i.type==='spell');
  assert.deepEqual(items.map(i=>i.name),m.magic);
  assert.equal(items[1].system.rollInfo.damage.type.value,'poison');
  assert.deepEqual(items[1].system.effects.entries,['shaken']);
  assert.equal(items[1].system.rollInfo.attributes.primary.value,'ins');
  globalThis.fromUuid=async()=>null;
  await assert.rejects(saveCreature(d,null,false),/indisponível/);
});
test('Forja | cobertura independe da ordem e distingue dano de condição',()=>{
  for(const text of ['veneno e escuridão','trevas e veneno']){
    const {draft:d,notices}=generate('Mago de '+text);
    assert.ok(forge(d).magic.includes('Umbra'));
    assert.ok(forge(d).magic.includes('Sopro'));
    assert.equal(d.spellDamage,'poison');
    assert.doesNotMatch(notices.join(' '),/sem ataque|indisponível/);
  }
  const d=generate('Mago de fogo, sopro amaldiçoado, causa lento').draft;
  assert.equal(d.curseStatus,'slow');
  assert.ok(forge({...d,curseStatus:'poisoned'}).errors.length);
});
test('Forja | pedidos por nome e limites de nível e repertório',()=>{
  const {draft:d,notices}=generate('Mago nível 10, Umbra, Ignis, Roubo de Mana, Flare');
  assert.ok(notices.some(s=>s.includes('Flare')));
  assert.deepEqual(forge(d).magic,['Ignis','Umbra','Roubo de Mana']);
  const a=generate('Suporte, curar e barreira').draft;
  assert.deepEqual(forge(a).magic,['Curar','Barreira']);
  assert.equal(forge({...a,spell2:''}).maxMP,forge(a).maxMP+10);
});
