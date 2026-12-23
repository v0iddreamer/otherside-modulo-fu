import test from 'node:test';
import assert from 'node:assert/strict';
import * as FU from '../scripts/fu.mjs';
import { actorKey, outcomeOf } from '../scripts/state/combat.mjs';
import { canAct, guardOnce } from '../scripts/features/combat/turns.mjs';
import { candidates, drawPool, drawTargets, resolveSelection } from '../scripts/features/combat/targets.mjs';
import { partyLevel, threatBand, hazardDamage, sessionExp } from '../scripts/rules/table.mjs';
import { awardSession } from '../scripts/features/interlude/operations.mjs';
import { registerSettings, registerSessionSettings, registerBroadcastSettings } from '../scripts/settings.mjs';
import { runDiagnostics } from '../scripts/core/diagnostics.mjs';
import { journey } from '../scripts/features/travel-events/journey.mjs';
import { Sync } from '../scripts/sync.mjs';

function setup() {
  const user = { id: 'gm', isGM: true, targets: new Set() };
  const data = {};
  globalThis.game = { user, users: Object.assign([user], { activeGM: user }), modules: new Map(),
    settings: { get: (_, k) => data[k], set: async (_, k, value) => { data[k] = value; } } };
  globalThis.canvas = { scene: { id: 'arena' }, tokens: { placeables: [] } };
  function unit(id, type = 'character') {
    return { id, faction: type === 'character' ? 'friendly' : 'hostile', totalTurns: 1,
      actor: { id, type, uuid: 'Actor.' + id, documentName: 'Actor', statuses: new Set(),
        system: { resources: { hp: { max: 51, value: 51 }, exp: { value: 0 } } } } };
  }
  const h = unit('h'), ally = unit('ally'), foe = unit('e', 'npc');
  const left = { h: 1, ally: 1, e: 2 };
  foe.totalTurns = 2;
  const b = game.combat = {
    id: 'combat', started: true, round: 1, isTurnStarted: false, combatants: [h, ally, foe],
    currentRoundTurnsTaken: [], reads: 0, getCurrentTurn: () => 'friendly',
    countTurnsLeft() { this.reads++; return { ...left }; },
    async startTurn(c) { this.combatant = c; this.isTurnStarted = true; },
    async endTurn(c) { this.currentRoundTurnsTaken.push(c.id); left[c.id]--; this.isTurnStarted = false; },
    async nextRound() { this.round++; }
  };
  return { b, h, ally, foe, left, data };
}

test('Uma leitura para os cartões e dois turnos distintos da mesma elite', async () => {
  const { b, left, h, foe } = setup();
  const state = FU.combatState(b);
  assert.deepEqual(b.combatants.map(c => FU.turnInfo(b,c,state).canStart), [true,true,false]);
  assert.equal(b.reads, 1);
  left.h = left.ally = 0;
  await FU.startTurn(b, foe);
  const key = FU.turnKey(b);
  assert.ok(canAct(b, foe, key));
  assert.equal(canAct(b, h, key), false);
  await Promise.all([FU.endTurn(b,foe), FU.endTurn(b,foe)]);
  assert.deepEqual(b.currentRoundTurnsTaken, ['e']);
  await FU.startTurn(b, foe);
  assert.equal(canAct(b, foe, key), false);
  game.users.activeGM = { id: 'other' };
  await FU.endTurn(b, foe);
  assert.equal(b.round, 1);
  game.users.activeGM = game.user;
  await Promise.all([FU.advanceRound(b,1), FU.advanceRound(b,1)]);
  assert.equal(b.round, 2);
});

test('Desfecho separa nocaute simultâneo, derrota, vitória e ficha não carregada', async () => {
  const { b, h, ally, foe, left } = setup();
  left.h = left.ally = 0;
  b.currentRoundTurnsTaken.push(h.id, ally.id);
  foe.defeated = true;
  assert.equal(outcomeOf(b), 'win');
  await FU.advanceRound(b,1);
  assert.equal(b.round, 1);
  h.actor.system.resources.hp.value = 0;
  ally.isDefeated = true;
  assert.equal(outcomeOf(b), 'end');
  foe.defeated = false;
  assert.equal(outcomeOf(b), 'lose');
  b.combatants.push({ id: 'pending' });
  assert.equal(outcomeOf(b), null);
  assert.equal(FU.currentSide(b), null);
});

test('Guarda não alterna em clique duplo e exige controle do combatente', async () => {
  const { b, h } = setup();
  await FU.startTurn(b,h);
  let calls = 0;
  const run = async (a, kind) => { calls++; a.statuses.add(kind); };
  game.user.isGM = false;
  await guardOnce(b,h,run);
  assert.equal(calls,0);
  h.actor.isOwner = true;
  await Promise.all([guardOnce(b,h,run),guardOnce(b,h,run)]);
  h.actor.statuses.clear();
  await guardOnce(b,h,run);
  assert.equal(calls,1);
});

test('Sorteio revalida cobertura, Provocar e PV ao confirmar. Escolha manual mantém a ordem', () => {
  const { b, h, ally, foe } = setup();
  const entry = { melee: true, attackOrSpell: true };
  const pool = () => drawPool(b,foe,entry);
  const pick = { ids: drawTargets(pool(),1,()=>0), max: 1, entry, draw: true };
  assert.deepEqual(resolveSelection(b,foe,pick), [h.actor]);
  h.actor.statuses.add('cover');
  assert.equal(resolveSelection(b,foe,pick), null);
  h.actor.statuses.clear();
  foe.actor.statuses.add('provoked');
  foe.actor.effects = [{ statuses: new Set(['provoked']), origin: ally.actor.uuid }];
  globalThis.fromUuidSync = () => ally.actor;
  assert.equal(resolveSelection(b,foe,pick), null);
  assert.deepEqual([...drawTargets(pool(),4)], [ally.id,h.id]);
  ally.actor.system.resources.hp.value = 0;
  assert.deepEqual(resolveSelection(b,foe,pick), [h.actor]);
  assert.deepEqual(resolveSelection(b,foe,{ ids: new Set([foe.id,h.id]), max: 2 }), [foe.actor,h.actor]);
  b.combatants.splice(0,1);
  assert.equal(resolveSelection(b,foe,pick), null);
});

test('Duas cópias sintéticas da mesma ficha mantêm destinos independentes', () => {
  const { b, h, foe } = setup();
  Object.assign(foe.actor,{ isToken:true, uuid:'Scene.arena.Token.1.Actor.e' });
  const copy = { ...foe, id:'copy', actor:{ ...foe.actor, uuid:'Scene.arena.Token.2.Actor.e' } };
  b.combatants.push(copy);
  assert.equal(candidates(b).length,4);
  const pick = { ids:new Set([actorKey(copy.actor)]), max:1 };
  assert.equal(resolveSelection(b,h,pick)[0],copy.actor);
  game.user.isGM = false;
  copy.hidden = true;
  assert.equal(resolveSelection(b,h,pick),null);
});

test('Estudo sem token injeta alvos uma vez e descarta a escolha ao mudar o turno', async () => {
  const { b, h, ally, foe } = setup();
  class Check {
    constructor(check) { this.check = check; }
    setTargets(targets) { return targets.map(t=>t.uuid); }
    setDefaultTargets() { return []; }
  }
  let close;
  game.projectfu = { CheckConfiguration:{ configure:data=>new Check(data) },
    ActionHandler:class { handleAction() { return new Promise(resolve=>{ close = resolve; }); } } };
  FU.patchTargets();
  await FU.startTurn(b,h);
  const check = (a,itemUuid) => new Check({ actorUuid:a.uuid,itemUuid }).setDefaultTargets();
  const study = FU.basicAction(h.actor,'study',[foe.actor]);
  assert.deepEqual(check(ally.actor),[]);
  assert.deepEqual(check(h.actor,'Item.other'),[]);
  assert.deepEqual(check(h.actor),[foe.actor.uuid]);
  assert.deepEqual(check(h.actor),[]);
  close();
  await study;
  const aborted = FU.basicAction(h.actor,'study',[foe.actor]);
  close();
  await aborted;
  assert.deepEqual(check(h.actor),[]);
  assert.deepEqual(FU.recentTargets(h.actor),[]);
  const hinder = FU.basicAction(h.actor,'hinder',[foe.actor]);
  await FU.endTurn(b,h);
  assert.deepEqual(check(h.actor),[]);
  assert.deepEqual(FU.recentTargets(h.actor),[]);
  close();
  await hinder;
  FU.clearTargets();
});

test('Espelho descarta foco atrasado e limpa a seleção anterior', async () => {
  const { b,h } = setup();
  let receive;
  game.socket = { on: (_,fn) => { receive = fn; } };
  Sync.init(()=>{});
  await FU.startTurn(b,h);
  const msg = { t:'focus', cid:h.id, turn:FU.turnKey(b), targets:['e'] };
  receive(msg);
  Sync.reset(msg.turn);
  assert.deepEqual(Sync.remote.targets,['e']);
  await FU.endTurn(b,h);
  receive({ ...msg, targets: [] });
  assert.deepEqual(Sync.remote.targets,['e']);
  Sync.reset(null);
  receive(msg);
  assert.equal(Sync.remote,null);
});

test('Crise usa PV ímpares, limiar configurado e estado nativo. Zero PV é desfecho', () => {
  const { h } = setup();
  const hp = h.actor.system.resources.hp;
  for (const [value,expected] of [[26,false],[25,true],[1,true],[0,false]]) {
    hp.value = value;
    assert.equal(FU.inCrisis(h.actor),expected);
  }
  Object.assign(hp,{value:30,crisisScore:30});
  assert.ok(FU.inCrisis(h.actor));
  hp.inCrisis = false;
  assert.equal(FU.inCrisis(h.actor),false);
});

test('Limites de ameaça, maior nível de PJ, perigos e arredondamento de EXP', () => {
  const party = [7,10,35].map((value,i)=>({type:i===2?'npc':'character',system:{level:{value}}}));
  const group = partyLevel(party);
  assert.equal(group,10);
  assert.deepEqual([9,10,15,16,20,21].map(n=>threatBand(n,group)),['weak','normal','normal','high','high','extreme']);
  assert.deepEqual([19,20,39,40].map(hazardDamage),[[10,30,40],[20,40,60],[20,40,60],[30,50,80]]);
  assert.equal(sessionExp(3,5,2),8);
  assert.equal(sessionExp(0,0,0),0);
  assert.equal(sessionExp(3,-1,1),null);
});

test('EXP recusa participante repetido, ausente, NPC e valor incompatível antes de gravar', async () => {
  const { h, ally, foe, data } = setup();
  const all = [h.actor,foe.actor];
  for (const [heroes,each] of [[[h.actor,h.actor],5],[[ally.actor],5],[[foe.actor],5],[[h.actor],6]]) {
    await assert.rejects(awardSession({heroes,each,fab:0,ult:0},all),/Revise/);
    assert.equal(data.sessionPoints,undefined);
  }
});

test('Votos de desconectados, mestre e transmissão saem da contagem', () => {
  const { data } = setup();
  data.streamUser = 'stream';
  game.users.push(...['a','b','stream'].map(id=>({id,active:true})));
  const ctx = Object.assign(Object.create(journey),{votes:new Map(game.users.map(u=>[u.id,'1,0']))});
  assert.equal(ctx._tally().get('1,0').length,2);
  game.users[1].active = false;
  assert.deepEqual(ctx._tally().get('1,0').map(u=>u.id),['b']);
});

test('Registro central preserva escopos e diagnóstico avisa sem mudar as opções', () => {
  const { data } = setup();
  const entries = new Map(), calls = [];
  game.settings.register = (_,k,v) => { assert.ok(!entries.has(k),k); entries.set(k,v); };
  registerSettings(()=>{});
  registerSessionSettings({refreshMap:()=>calls.push('map'),refreshCamp:()=>calls.push('camp'),resetPortraits:()=>calls.push('npc')});
  registerBroadcastSettings(()=>{},()=>{});
  assert.equal(entries.size,56);
  assert.deepEqual(Object.keys(entries.get('tableLayout').choices),['original','horizon','leque']);
  assert.equal(entries.has('hideTah'),false);
  assert.equal(entries.get('combatLayout').scope,'client');
  for (const key of ['exploreOn','sessionPoints','npcPortraits']) {
    assert.equal(entries.get(key).scope,'world');
    entries.get(key).onChange();
  }
  assert.deepEqual(calls,['map','camp','npc']);
  globalThis.CONFIG = {};
  globalThis.foundry = {};
  globalThis.Hooks = {};
  const rules = () => runDiagnostics().filter(x=>x.area==='Regras').map(x=>x.ok);
  Object.assign(data,{useRevisedStudyRule:false,optionCrisisMultiplier:0.3});
  assert.deepEqual(rules(),[false,false]);
  assert.deepEqual(data,{useRevisedStudyRule:false,optionCrisisMultiplier:0.3});
  Object.assign(data,{useRevisedStudyRule:true,optionCrisisMultiplier:0.5});
  assert.deepEqual(rules(),[true,true]);
});
