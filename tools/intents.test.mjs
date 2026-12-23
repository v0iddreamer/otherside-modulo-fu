import test from 'node:test';
import assert from 'node:assert/strict';
import {interpret} from '../scripts/features/forge/oracle.mjs';
import {initial} from '../scripts/features/forge/ui.mjs';
import {forge} from '../scripts/features/forge/rules.mjs';
import {actorData} from '../scripts/features/forge/actor.mjs';

const generate=(text,seed=initial())=>interpret(text,seed,initial());
const concept='Vilão maior, nível 40, humanoide mago, entidade cósmica que controla tempo e espaço, passivo, neutro, distante, formado por estrelas e galáxias';
test('Conceito complexo preserva patente, traços, ações, relógio e orçamento',()=>{
  const {draft:d}=generate(concept);
  const m=forge(d),a=actorData(d);
  assert.deepEqual([d.rank,d.villain,d.level,d.species,d.role],['soldier','major',40,'humanoid','mage']);
  assert.deepEqual([m.maxHP,m.maxMP,m.count,d.skills.length],[110,110,4,4]);
  assert.deepEqual(m.magic,['Omega','Lux','Drain Spirit']);
  assert.match(d.traits,/passivo, neutro, distante/);
  assert.match(d.sequence,/^G/);
  assert.ok(a.items.some(i=>i.system.progress?.max===8));
  assert.ok(a.system.immunities.dazed.base);
  assert.match(d.routine,/Impedimento/);
  assert.match(generate(concept,d).notices.join(' '),/Mesmo perfil/);
});
test('Ações selecionam poderes compatíveis em funções diferentes',()=>{
  for(const [prompt,role,skill] of [
    ['Fera que impede a cura dos adversários','saboteur','disruptStrong'],
    ['Humanoide que contra-ataca','hunter','bait'],
    ['Soldado que atinge vários inimigos','saboteur','multi'],
    ['Humanoide que perfura resistências','sentinel','bypass'],
    ['Humanoide com golpe após guarda','brute','guard'],
    ['Suporte que recupera PM','support','restore'],
  ]){
    const {draft:d}=generate(prompt+', nível 20');
    assert.equal(d.role,role,prompt);
    assert.ok(d.skills.includes(skill),prompt);
    assert.deepEqual(forge(d).errors,[]);
  }
});
test('Sujeito, alvo e limites da automação',()=>{
  const {draft:d}=generate('Guardião que protege magos e cura feridos, nível 40');
  assert.equal(d.role,'sentinel');
  assert.doesNotMatch(d.name,/Mago/);
  assert.match(d.manual,/cura de aliados/);
  const {draft:b}=generate('Caçador que persegue magos, teletransporta e copia poderes');
  assert.equal(b.role,'hunter');
  assert.match(b.manual,/teletransporte.*cópia/);
});
test('Listas de feitiços separadas, custo e limites de nível',()=>{
  const {draft:d}=generate('Mago humanoide de fogo nível 40');
  assert.deepEqual(forge(d).magic,['Ignis','Flare','Drain Spirit']);
  const four=forge({...d,extraSpell2:'Omega'});
  assert.equal(four.maxMP,100);
  assert.equal(four.magic.length,4);
  assert.deepEqual(four.errors,[]);
  for(const patch of [{spell2:'Ignis'},{extraSpell:'Lux'},{spell:'Drain Spirit'},{level:20,skills:[]}]){
    assert.ok(forge({...d,...patch}).errors.length);
  }
  assert.deepEqual(forge(generate('Mago de fogo e gelo nível 40').draft).magic,['Ignis','Glacies','Drain Spirit']);
});
