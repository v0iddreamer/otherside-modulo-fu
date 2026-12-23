import { MODULE_ID, setting } from '../../util.mjs';
import { isActiveGM, Bus } from '../../core/bus.mjs';
import { occupiedArena, stageScene, enterScene, spawnEnemies, explorationMap } from '../../scenes.mjs';
import { Encounters } from './encounter.mjs';

const save = data => game.settings.set(MODULE_ID,'exploreReturn',data);
const stage = data => game.settings.set(MODULE_ID,'staging',data);
const current = () => setting('exploreReturn') ?? {};
const flag = (d,k) => d?.getFlag?.(MODULE_ID,k) ?? d?.flags?.[MODULE_ID]?.[k];
const findCombat = ret => [...game.combats].find(c => flag(c,'attempt')===ret.attempt && c.scene?.id===ret.arena);
let opening=false, returning=false;

export function requireHost(){
  if(!game.user.isGM || (game.users?.activeGM!==undefined && !isActiveGM())) throw Error('Só o mestre responsável pode alterar o encontro.');
}
function verify(ret){
  requireHost();
  if(!ret.attempt || current().attempt!==ret.attempt)throw Error('O encontro mudou. Reabra a preparação.');
}
export async function opponents(ids){
  requireHost();
  const actors=[];
  for (const id of ids){
    let a=await fromUuid(id);
    if(a?.documentName!=='Actor' || (a.type && a.type!=='npc'))throw Error('Uma criatura não está disponível. Revise a seleção.');
    if(a.pack) a=game.actors.find(x=>x._stats?.compendiumSource===id || x.flags?.core?.sourceId===id)
      ?? await game.actors.importFromCompendium(game.packs.get(a.pack),a.id);
    if(!a)throw Error('Falha na importação da criatura.');
    actors.push(a);
  }
  return actors;
}

// Dados narrativos e sorteios não vão para as configurações públicas do mundo.
async function reserve(explore,origin,ret,context){
  if(!context)return;
  const journal=await explore.journal(origin,true);
  if(!journal)throw Error('Diário do mapa indisponível.');
  ret.journal=journal.id;
  const entry={attempt:ret.attempt, ...context};
  await journal.setFlag(MODULE_ID,'pendingEncounter',entry);
}
function reservation(ret) {
  const journal=ret.journal && game.journal.get(ret.journal);
  const pending=flag(journal,'pendingEncounter');
  return pending?.attempt===ret.attempt ? {journal,pending} : {};
}
export async function confirmEncounter(combat){
  const ret=current();
  if(!ret.attempt || ret.phase==='live' || ret.combat!==combat.id)return;
  verify(ret);
  if(!combat.started)throw Error('O rastreador ainda não iniciou a batalha.');
  const {journal,pending}=reservation(ret);
  if(ret.journal && !pending)throw Error('A reserva do encontro não foi encontrada no diário.');
  if(pending){
    const origin=game.scenes.get(ret.scene);
    if(pending.consume){
      const content=flag(journal,'content')?.[ret.k];
      if(!content || content.name!==pending.event?.ct?.name || content.type!==pending.event?.ct?.type)
        throw Error('O evento de origem mudou. Confira o diário do mapa.');
      if(!content.done)await journal.update({[`flags.${MODULE_ID}.content.${ret.k}.done`]:true});
    }
    const log=flag(origin,'explore')?.log ?? [];
    if(pending.log && !log.some(l=>l.attempt===ret.attempt)){
      await origin.update({[`flags.${MODULE_ID}.explore.log`]:[...log,{...pending.log,attempt:ret.attempt}].slice(-40)});
    }
  }
  await save({...ret,phase:'live'});
  if(journal)await journal.unsetFlag(MODULE_ID,'pendingEncounter');
}

async function removeTokens(ret,created=[]){
  const arena=game.scenes.get(ret.arena);
  if(!arena)return;
  const ids=new Set(created.map(t=>t.id));
  const owned=arena.tokens.filter(t=>ids.has(t.id) || flag(t,'attempt')===ret.attempt);
  if(owned.length)await arena.deleteEmbeddedDocuments('Token',owned.map(t=>t.id));
}

// Também usado depois de reconectar. Um rastreador anterior no mapa é do mestre.
export async function cancelEncounter(explore,ret=current(),created=[],localCombat=null){
  verify(ret);
  if(returning)throw Error('Retorno já em andamento.');
  const combat=localCombat ?? findCombat(ret);
  if(combat?.started || ret.phase==='live')throw Error('Resolva o combate em andamento antes de voltar.');
  const origin=game.scenes.get(ret.scene);
  if(!origin)throw Error('Cena de origem indisponível.');
  returning=true;
  try{
    if(combat){
      await combat.delete();
      if(game.combats.get(combat.id))throw Error('O rastreador ainda está aberto.');
    }
    await removeTokens(ret,created);
    if(canvas.scene?.id!==origin.id || origin.active===false)await enterScene(origin);
    const {journal,pending}=reservation(ret);
    if(pending?.event){
      explore.event={...pending.event,auto:0};
      Bus.emit('xevent',explore._bare());
    }
    if(pending?.dgx)explore.dgx=pending.dgx;
    if(journal)await journal.unsetFlag(MODULE_ID,'pendingEncounter');
    await stage(ret.previousStage ?? {});
    await save(ret.previous ?? {});
    explore.refresh?.(true);
  }finally{returning=false;}
}

export async function finishReturn(ret){
  verify(ret);
  if(ret.phase!=='live'||findCombat(ret))throw Error('A batalha ainda está aberta.');
  await removeTokens(ret);
  await save(ret.previous ?? {});
}

export async function startEncounter(explore,ct,ref,k,context=null){
  requireHost();
  if(opening || returning)throw Error('Aguarde a mudança de cena.');
  const pending=current();
  if(pending.attempt){
    const busy=findCombat(pending) || [...game.combats].some(c=>c.id===pending.combat || c.scene?.id===pending.arena);
    if(busy)throw Error('Há um encontro na arena. Retome pelo rastreador.');
    if(pending.scene!==canvas.scene?.id && game.scenes.get(pending.scene))
      throw Error('Use Voltar ao mapa para concluir o retorno à cena de origem.');
    if(pending.phase==='live'){
      returning=true;
      try{
        await finishReturn(pending);
        if(setting('staging')?.attempt===pending.attempt)await stage({});
      }finally{returning=false;}
    }else if(pending.scene===canvas.scene?.id && !setting('staging')?.combat){
      await cancelEncounter(explore,pending);
    }else throw Error('Preparação interrompida. Use Cancelar e voltar.');
    if(current().attempt)throw Error('Ainda há um retorno pendente.');
  }
  const origin=canvas.scene;
  const prior=setting('staging');
  if(prior?.scene && !(ct.replaceStage && prior.combat===ct.replaceStage && prior.scene===origin.id))
    throw Error('Já existe um encontro em preparação.');
  opening=true;
  let ret,combat,tokens=[];
  try{
    const heroes=ct.heroes ?? explore.heroes();
    const ids=ct.actors?.length ? ct.actors : ref?.documentName==='Actor' ? [ref.uuid] : [];
    const actors=await opponents(ids);
    if(!actors.length && (ct.generated || !heroes.length))throw Error('Nenhum participante disponível.');
    let scene=ref?.documentName==='Scene'?ref:null;
    if(!scene){
      const uuid=Encounters.battleScene(ct.place ?? explore.terrainOf(k),ct.night ?? explore.clock().per>=2);
      scene=uuid ? await fromUuid(uuid).catch(()=>null) : null;
    }
    if(scene?.documentName!=='Scene' || scene.id===origin.id || scene.pack || explorationMap(scene) ||
      occupiedArena(scene) ||
      [...game.combats].some(c=>c.scene?.id===scene.id))scene=await stageScene('arena',origin.id);
    if(scene.id===origin.id || canvas.scene?.id!==origin.id)throw Error('A cena mudou. Confira a origem e a arena.');
    requireHost();
    const attempt=foundry.utils.randomID?.() ?? crypto.randomUUID();
    ret={attempt,scene:origin.id,arena:scene.id,k,phase:'preparing',arrival:context?.event?.arrival??null,
      previous:current(),previousStage:prior??{}};
    await reserve(explore,origin,ret,context);
    await save(ret);
    if(setting('enabled')!==false && setting('prepareBattle')===true)await stage({scene:scene.id,attempt});
    else if(prior?.scene)await stage({});
    await enterScene(scene);
    verify(ret);
    if(canvas.scene?.id!==scene.id)throw Error('A arena não está ativa.');
    tokens=await spawnEnemies(scene,actors,true,0,attempt);
    combat=await (CONFIG.Combat?.documentClass ?? Combat).create({scene:scene.id,active:true,
      flags:{[MODULE_ID]:{origin:origin.id,attempt}}});
    if(!combat)throw Error('Falha ao criar o rastreador.');
    ret={...ret,combat:combat.id};
    await save(ret);
    const list=[
      ...heroes.map(a=>{
        const tk=scene.tokens.find(t=>t.actorId===a.id);
        return tk?{tokenId:tk.id,sceneId:scene.id,actorId:a.id}:{actorId:a.id};
      }),
      ...tokens.map(t=>({tokenId:t.id,sceneId:scene.id,actorId:t.actorId}))
    ];
    const created=await combat.createEmbeddedDocuments('Combatant',list);
    if(Array.isArray(created) && created.length!==list.length)throw Error('Alguns participantes não entraram no rastreador.');
    verify(ret);
    await combat.startCombat();
    if(combat.started)await confirmEncounter(combat);
    else if(combat.id && setting('staging')?.combat!==combat.id)throw Error('O combate não iniciou.');
    return combat;
  }catch(error){
    if(ret && current().attempt===ret.attempt && !combat?.started){
      try{await cancelEncounter(explore,ret,tokens,combat);}
      catch(undo){throw Error(error.message+' · Retorno pendente · '+undo.message);}
    }
    throw error;
  }finally{opening=false;}
}

// Reabrir a espera não inicia a luta. Um rastreador incompleto só pode ser desfeito.
export async function recoverPreparation(){
  const ret=current();
  if(!ret.attempt || !isActiveGM() || opening || returning)return;
  const state=setting('staging')??{};
  if(state.scene && state.attempt!==ret.attempt)return;
  const combat=findCombat(ret);
  if(ret.phase==='live' || (combat?.started && combat.id===ret.combat)){
    if(ret.phase!=='live')await confirmEncounter(combat);
    if(state.attempt===ret.attempt)await stage({});
    return;
  }
  if(state.combat && combat?.id===state.combat)return;
  await stage({scene:ret.arena,attempt:ret.attempt,interrupted:true});
}
export const changingEncounter=()=>opening || returning;
