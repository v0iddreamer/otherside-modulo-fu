import test from 'node:test';
import assert from 'node:assert/strict';
import { openRoster, addOpponents, rosterHtml, tidy } from '../scripts/features/forge/roster.mjs';
import { MODULE_ID } from '../scripts/util.mjs';

const list = (...items) =>
  Object.assign(items, {
    get(id) {
      return this.find((i) => i.id === id);
    },
  });
function setup() {
  const hero = { type: 'character', id: 'hero', hasPlayerOwner: true, name: 'Luna' };
  const npc = {
    type: 'npc',
    id: 'wolf',
    uuid: 'Actor.wolf',
    name: 'Lobo',
    documentName: 'Actor',
    system: { level: { value: 10 } },
    getFlag: (_, key) => key === 'forge',
    getTokenDocument: async (pos) => ({
      toObject: () => ({ ...pos, actorId: 'wolf', texture: { scaleX: 1 }, actorLink: true }),
    }),
  };
  const map = {
    id: 'map',
    documentName: 'Scene',
    tokens: [],
    getFlag: (_, key) => (key === 'explore' ? { on: true } : null),
  };
  const settings = { exploreBattle: { campo: 'Scene.map' } };
  const arena = {
    id: 'arena',
    tokens: [],
    documentName: 'Scene',
    getFlag: (_, key) => (key === 'stageKind' ? 'arena' : null),
    async activate() {
      canvas.scene = arena;
    },
    async createEmbeddedDocuments(type, docs) {
      assert.equal(type, 'Token');
      return docs.map((data) => {
        const hp = { max: 70, value: 3 };
        const token = {
          ...data,
          id: 't' + this.tokens.length,
          width: 1,
          height: 1,
          actor: {
            ...npc,
            isToken: true,
            system: { resources: { hp } },
            update: async (values) => {
              hp.value = values['system.resources.hp.value'];
            },
          },
        };
        this.tokens.push(token);
        return token;
      });
    },
    async updateEmbeddedDocuments() {},
    async deleteEmbeddedDocuments(type, ids) {
      this.tokens = this.tokens.filter((t) => !ids.includes(t.id));
    },
  };
  globalThis.canvas = {
    scene: map,
    ready: true,
    grid: { size: 120 },
    dimensions: { sceneRect: { x: 0, y: 0, width: 2000, height: 1125 } },
  };
  globalThis.game = {
    user: { isGM: true },
    users: [],
    actors: list(hero, npc),
    combats: list(),
    scenes: list(map, arena),
    settings: { get: (_, k) => settings[k], set: (_, k, v) => (settings[k] = v) },
  };
  globalThis.Hooks = { on: () => 1, off: () => {} };
  globalThis.fromUuid = async (uuid) => (uuid === npc.uuid ? npc : map);
  globalThis.ui = {
    notifications: {
      info() {},
      error(msg) {
        throw Error(msg);
      },
    },
  };
  globalThis.foundry = {
    applications: {
      api: {
        DialogV2: {
          wait: async (opts) => {
            assert.match(opts.content, /Lobo/);
            return opts.buttons[0].callback(null, {
              form: {
                querySelectorAll: (k) =>
                  k.includes('hero') ? [{ value: hero.id }] : [{ dataset: { id: npc.id }, valueAsNumber: 2 }],
              },
            });
          },
        },
      },
    },
    utils: { setProperty: (o, k, v) => (o[k] = v) },
  };
  globalThis.CONFIG = {
    Combat: {
      documentClass: {
        create: async (data) => {
          assert.equal(data.scene, arena.id);
          assert.equal(data.flags[MODULE_ID].origin, map.id);
          const c = {
            id: 'fight',
            scene: arena,
            combatants: [],
            async createEmbeddedDocuments(type, rows) {
              assert.equal(type, 'Combatant');
              this.combatants.push(
                ...rows.map((row) => ({
                  ...row,
                  actor: game.actors.get(row.actorId),
                  token: arena.tokens.find((t) => t.id === row.tokenId),
                })),
              );
            },
            async startCombat() {
              this.started = true;
            },
          };
          game.combats.push(c);
          game.combat = c;
          return c;
        },
      },
    },
  };
  return { map, arena, settings, npc, hero };
}
test('Mesa abre arena separada mesmo quando o mapa é o cenário configurado. Duas cópias, depois reforços.', async () => {
  const { map, arena, settings, npc } = setup();
  await openRoster();
  assert.equal(settings.exploreReturn.scene, map.id);
  assert.equal(canvas.scene, arena);
  assert.equal(map.tokens.length, 0);
  const c = game.combat;
  assert.equal(c.combatants.length, 3);
  assert.ok(arena.tokens.every((t) => !t.actorLink && t.disposition === -1 && t.actor.system.resources.hp.value === 70));
  arena.tokens[0].actor.system.resources.hp.value = 1;
  assert.equal(arena.tokens[1].actor.system.resources.hp.value, 70);
  c.started = false;
  await addOpponents(c, [npc]);
  c.started = true;
  await openRoster(npc);
  assert.equal(c.combatants.length, 6);
  assert.equal(game.combats.length, 1);
  assert.equal(arena.tokens[0].actor.system.resources.hp.value, 1);
});
test('Preparação anterior no mapa é reaberta com os participantes na arena sem apagar documentos', async () => {
  const { map, arena, settings, npc, hero } = setup();
  const past = { scene: map, id: 'old', combatants: [{ actor: npc }, { actor: hero }] };
  game.combats.push(past);
  game.combat = past;
  settings.staging = { scene: map.id, combat: past.id };
  await openRoster(null, past);
  assert.equal(game.combat.scene, arena);
  assert.deepEqual(settings.staging, {});
  assert.equal(past.combatants.length, 2);
  assert.equal(past.scene, map);
});
test('Bloqueia inserção no mapa e desfaz só os tokens novos se o rastreador falhar', async () => {
  const { map, arena, npc } = setup();
  const c = {
    id: 'fight',
    scene: map,
    combatants: [],
    createEmbeddedDocuments: async () => {
      throw Error('falha');
    },
  };
  game.combats.push(c);
  await assert.rejects(addOpponents(c, [npc]), /arena/);
  canvas.scene = c.scene = arena;
  arena.tokens.push({ id: 'old' });
  await assert.rejects(addOpponents(c, [npc]), /falha/);
  assert.deepEqual(arena.tokens, [{ id: 'old' }]);
  game.user.isGM = false;
  await assert.rejects(addOpponents(c, [npc]));
});
test('Lista de criaturas: a ficha do mundo substitui a do compêndio e cópias iguais somem', () => {
  const npc = (id, name, extra = {}, level = 5) => ({ id, name, type: 'npc', system: { level: { value: level }, resources: { hp: { max: 40 } } }, ...extra });
  const src = { _stats: { compendiumSource: 'C.1' } };
  const list = [npc('a', 'Acolyte', src), npc('b', 'Acolyte', src), npc('c', 'Acolyte', { ...src, system: { level: { value: 5 }, resources: { hp: { max: 90 } } } }),
    npc('C.1', 'Acolyte', { azure: true }), npc('C.2', 'Wolf', { azure: true }), npc('C.3', 'Acolyte', { azure: true }, 10)];
  assert.deepEqual(tidy(list).map((x) => x.id), ['a', 'c', 'C.2', 'C.3']);
  assert.ok(tidy(list, new Set(['b'])).some((x) => x.id === 'b'), 'a já escolhida fica');
});
test('Quantidade pré-selecionada para ficha salva, com nomes escapados', () => {
  const { npc } = setup();
  const html = rosterHtml([], [{ ...npc, name: '<Lobo>' }], new Set(), new Map([['wolf', 1]]), true);
  assert.match(html, /&lt;Lobo&gt;/);
  assert.match(html, /data-id="wolf"[^>]*value="1"/);
});

import { startEncounter, cancelEncounter, confirmEncounter, finishReturn } from '../scripts/features/encounters/session.mjs';
function encounterSetup(){
  const base=setup(), {arena,map,hero,npc,settings}=base;
  game.users.activeGM=game.user={id:'gm',isGM:true};
  game.socket={emit(){}};
  map.activate=async()=>{canvas.scene=map;};
  map.update=async fields=>{map.log=Object.values(fields)[0];};
  const fields={content:{'1,0':{type:'combate',name:'Lobo',done:false}}};
  const journal={id:'private',getFlag:(_,k)=>fields[k],setFlag:(_,k,v)=>fields[k]=structuredClone(v),
    unsetFlag:(_,k)=>delete fields[k],update:()=>{fields.content['1,0'].done=true;}};
  game.journal=list(journal);
  foundry.utils.setProperty=(obj,key,value)=>{
    const keys=key.split('.');
    const end=keys.pop();
    for(const part of keys)obj=obj[part]??={};
    obj[end]=value;
  };
  const create=CONFIG.Combat.documentClass.create;
  CONFIG.Combat.documentClass.create=async data=>{
    const c=await create(data);
    c.getFlag=(_,k)=>data.flags[MODULE_ID][k];
    c.delete=async()=>{game.combats.splice(game.combats.indexOf(c),1);game.combat=null;};
    if(settings.prepareBattle)c.startCombat=async()=>{settings.staging={attempt:c.getFlag(MODULE_ID,'attempt'),scene:arena.id,combat:c.id};};
    return c;
  };
  const explore={journal:()=>journal, _bare:()=>({}), refresh(){}};
  const open=()=>startEncounter(explore,{heroes:[hero],actors:[npc.uuid],place:'campo',night:false},arena,'1,0',{
    consume:true,event:{ct:fields.content['1,0'],arrival:'1,0',roll:{total:8}},log:{txt:'Batalha'}
  });
  return {...base,fields,explore,open};
}
test('Interrupção em cada etapa desfaz só a tentativa e retorna ao mapa',async()=>{
  for(const step of ['activate','create','members','start']){
    const {open,map,arena,fields,settings,explore}=encounterSetup();
    const fail=async()=>{throw Error('interrupção');};
    const create=CONFIG.Combat.documentClass.create;
    arena.tokens.push({id:'do-mestre'});
    if(step==='activate')arena.activate=async()=>{canvas.scene=arena;await fail();};
    CONFIG.Combat.documentClass.create=async data=>{
      if(step==='create')return fail();
      const c=await create(data);
      if(step==='members')c.createEmbeddedDocuments=fail;
      if(step==='start')c.startCombat=fail;
      return c;
    };
    await assert.rejects(open(),/interrupção/);
    assert.equal(canvas.scene,map);
    assert.equal(game.combats.length,0);
    assert.deepEqual(arena.tokens,[{id:'do-mestre'}]);
    assert.deepEqual(settings.exploreReturn,{});
    assert.equal(fields.content['1,0'].done,false);
    assert.equal(explore.event.roll.total,8);
  }
});
test('Cancelar após reconexão preserva chegada, encontro e tokens do mestre, inclusive com reforços',async()=>{
  const {open,settings,map,arena,fields,npc}=encounterSetup();
  settings.prepareBattle=true;
  const c=await open();
  assert.equal(fields.content['1,0'].done,false);
  await addOpponents(c,[npc]);
  const restored={_bare:()=>({})};
  await cancelEncounter(restored);
  assert.equal(restored.event.arrival,'1,0');
  assert.equal(canvas.scene,map);
  assert.equal(arena.tokens.length,0);
  assert.equal(game.combats.length,0);
  assert.deepEqual(settings.staging,{});
  assert.equal(fields.content['1,0'].done,false);
});
test('Liberar uma vez confirma o evento e impede cancelamento. Retorno conserva o cenário personalizado',async()=>{
  const {open,settings,map,arena,fields,explore}=encounterSetup();
  settings.prepareBattle=true;
  const c=await open();
  assert.equal(map.log,undefined);
  c.started=true;
  await confirmEncounter(c); await confirmEncounter(c);
  assert.equal(fields.content['1,0'].done,true);
  assert.equal(map.log.length,1);
  await assert.rejects(cancelEncounter(explore),/andamento/);
  arena.tokens.push({id:'persistente'});
  await c.delete();await finishReturn(settings.exploreReturn);
  assert.deepEqual(arena.tokens,[{id:'persistente'}]);
});
test('Duplo clique, segundo mestre e ator ausente não duplicam o encontro',async()=>{
  const {open,map}=encounterSetup();
  const resolver=globalThis.fromUuid;
  globalThis.fromUuid=async()=>null;
  await assert.rejects(open(),/criatura/);
  assert.equal(canvas.scene,map);
  globalThis.fromUuid=resolver;
  game.users.activeGM={id:'other'};
  await assert.rejects(open(),/responsável/);
  game.users.activeGM=game.user;
  const results=await Promise.allSettled([open(),open()]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(game.combats.length,1);
});

import { recoverPreparation } from '../scripts/features/encounters/session.mjs';
test('Reabrir o mundo recupera a espera interrompida sem soltar um combate incompleto',async()=>{
  const {open,settings,explore,fields,map}=encounterSetup();
  settings.prepareBattle=true;
  const c=await open();
  settings.staging={};
  await recoverPreparation();
  assert.equal(settings.staging.interrupted,true);
  assert.equal(settings.staging.combat,undefined);
  assert.equal(fields.content['1,0'].done,false);
  assert.ok(!c.started);
  await cancelEncounter(explore);
  assert.equal(canvas.scene,map);
});
test('Após reconectar, reconhece liberação confirmada pelo rastreador somente uma vez',async()=>{
  const {open,settings,fields,map}=encounterSetup();
  settings.prepareBattle=true;
  const c=await open();
  c.started=true;
  await recoverPreparation();
  await recoverPreparation();
  assert.equal(settings.exploreReturn.phase,'live');
  assert.equal(fields.content['1,0'].done,true);
  assert.equal(map.log.length,1);
  assert.deepEqual(settings.staging,{});
});

import { Explore } from '../scripts/explore.mjs';
import { travelMods } from '../scripts/explore-travel.mjs';
import { ler } from '../scripts/features/forge/leitura.mjs';
import { montar } from '../scripts/features/forge/montagem.mjs';
import { actorData } from '../scripts/features/forge/ficha.mjs';
import { Encounters } from '../scripts/features/encounters/encounter.mjs';
import { resolveSelection } from '../scripts/features/combat/targets.mjs';
import { actorKey, outcomeOf } from '../scripts/state/combat.mjs';
import { applyHazardDamage } from '../scripts/fu.mjs';
import { resumeRest, awardSession } from '../scripts/features/interlude/operations.mjs';

test('Viagem com perigo → Forja → espera → arena → retorno → descanso e EXP', async () => {
  const { hero,npc,arena,map,settings,fields,explore } = encounterSetup();
  const resources = { hp:{value:35,max:45},mp:{value:8,max:15},ip:{value:4,max:5},exp:{value:2} };
  Object.assign(hero, { items:[],system:{level:{value:10},resources},
    async update(values) { for (const [path,n] of Object.entries(values)) foundry.utils.setProperty(this,path,n); } });
  const ctx = Object.assign(Object.create(Explore),explore,{state:()=>({}),partyToken:()=>null});
  let message;
  foundry.dice = { Roll:class {
    async evaluate() { return { total:6,toMessage:async m=>{ message=m; } }; }
  } };
  const mods = travelMods([hero]);
  mods.resourceful.push({actor:hero,level:2});
  const roll = await ctx.travelRoll(8,mods,[hero]);
  assert.equal(roll.kind,'perigo');
  assert.match(message.flavor,/\+1 PI/);
  await ctx.travelRoll(8,mods,[hero],true);
  assert.doesNotMatch(message.flavor,/Prático/);
  const rato = montar(ler('Rato de veneno, nível 10',{nivel:5}));
  Object.assign(npc,actorData(rato));
  npc.system.resources.hp.max = rato.pv;
  assert.match(npc.name,/rato/i);
  assert.equal(rato.dados.el,'poison');
  const original = npc.system.resources.hp.value;
  const ct = fields.content['1,0'];
  ct.name = npc.name;
  settings.prepareBattle = true;
  const b = await ctx._startCombat({heroes:[hero],actors:[npc.uuid],generated:true},arena,'1,0',
    {consume:true,event:{ct,roll},log:{txt:npc.name}});
  assert.equal(canvas.scene,arena);
  assert.equal(ct.done,false);
  assert.equal(settings.staging.combat,b.id);
  b.started = true;
  await confirmEncounter(b);
  assert.equal(ct.done,true);
  const [pc,foe] = b.combatants;
  foe.actor = foe.token.actor;
  const [target] = resolveSelection(b,pc,{ids:new Set([actorKey(foe.actor)]),max:1});
  assert.equal(outcomeOf(b),null);
  await applyHazardDamage(target,target.system.resources.hp.max,'physical');
  assert.equal(outcomeOf(b),'win');
  assert.equal(npc.system.resources.hp.value,original);
  await b.delete();
  await ctx.goBack();
  assert.equal(canvas.scene,map);
  assert.equal(arena.tokens.length,0);
  assert.deepEqual(settings.exploreReturn,{});
  await resumeRest([hero],null,'camp','Descanso');
  assert.equal(resources.hp.value,45);
  assert.equal(resources.mp.value,15);
  settings.sessionPoints = { fabula:2,ultima:1 };
  const pay = ()=>awardSession({heroes:[hero],fab:2,ult:1,each:8},[hero]);
  const payments = await Promise.allSettled([pay(),pay()]);
  assert.deepEqual(payments.map(p=>p.status),['fulfilled','rejected']);
  assert.equal(resources.exp.value,10);
  assert.deepEqual(settings.sessionPoints.receipt,{each:8,count:1});
});

test('Cinco cópias da mesma criatura geram cinco oponentes e cinco tokens distintos',async()=>{
  const {arena,npc,explore,hero}=encounterSetup();
  const c=await startEncounter(explore,{heroes:[hero],actors:Array(5).fill(npc.uuid)},arena,'1,0');
  assert.equal(arena.tokens.length,5);
  assert.equal(new Set(c.combatants.filter(x=>x.tokenId).map(x=>x.tokenId)).size,5);
});

test('Criatura da Forja toma o lugar do sorteio na proposta, e a segunda se junta à primeira',()=>{
  const npc=(id,rank,n)=>({uuid:id,name:id,img:'',system:{level:{value:10},rank:{value:rank,replacedSoldiers:n}}});
  const enc={diff:null,entries:[{uuid:'sorteada',soldiers:2}],nPC:4,group:7};
  const um=Encounters.withForged(enc,npc('chefe','champion',4));
  assert.deepEqual([um.turns,um.budget,um.diff,um.entries.length],[4,4,'normal',1]);
  const dois=Encounters.withForged(um,npc('capanga','soldier'),3);
  assert.deepEqual([dois.turns,dois.entries.length],[7,4]);
  assert.match(Encounters.html({...dois,theme:{},night:false},'Campo'),/capanga ×3/);
});
test('Criar monstro abre a Forja e, ao voltar, o Preparar combate mantém heróis e quantidades', async () => {
  const { settings } = setup();
  settings.forja = true;
  const janelas = [];
  foundry.applications.api.DialogV2.wait = async (o) => {
    janelas.push(o);
    if (janelas.length > 1) return null; // Forja fechada sem criar; depois, Preparar combate cancelado
    const form = {
      querySelector: () => ({ value: 'sapo de fogo' }),
      querySelectorAll: (k) => (k.includes('hero') ? [{ value: 'hero' }] : [{ dataset: { id: 'wolf' }, valueAsNumber: 2 }]),
    };
    let clicar;
    const element = { querySelector: (k) => (k === '[data-criar]' ? { addEventListener: (_, f) => (clicar = f) } : null) };
    o.render(null, { element, close() {} });
    clicar({ target: { form } });
    return null;
  };
  await openRoster();
  assert.deepEqual(janelas.map((o) => o.window.title), ['Preparar combate', 'Forja de Criaturas', 'Preparar combate']);
  assert.match(janelas[1].content, /value="sapo de fogo"/, 'a busca vira a frase');
  assert.match(janelas[2].content, /data-id="wolf"[^>]*value="2"|value="2"[^>]*data-id="wolf"/);
});
test('Básico pp. 293–294 · ameaça e aliados com turno', async () => {
  const gen = Object.assign(Object.create(Encounters), {
    azurePack: () => null,
    candidates: async () => [5, 10, 16, 17].map((level) => ({ uuid: String(level), prof: { level, soldiers: 1 } })),
  });
  for (const [threat, n] of Object.entries({ weak: 5, normal: 10, high: 16, extreme: 17 })) {
    const enc = await gen.build({ heroes: [{ system: { level: { value: 6 } } }], diff: 'normal', threat, allies: 1 });
    assert.equal(enc.turns, 2);
    assert.equal(enc.entries[0].to, n);
  }
});
