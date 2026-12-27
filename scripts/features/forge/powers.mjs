import { Janela } from '../leque/janela.mjs';
import { partyLevel, hazardDamage, inCrisis } from '../../rules/table.mjs';
// Estado de conflito no combatente. Os efeitos de ficha abaixo são temporários.
import { MODULE_ID as ID, setting, esc } from '../../util.mjs';
import { HAZARD_STATUS, outOfFight, isHero, applyHazardDamage } from '../../fu.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import { CHEFES, CONDICOES, TIPOS, danoChefe } from './pecas.mjs';
import { receita, temPeca } from './receita.mjs';

import { members as units } from '../../state/combat.mjs';
const present=b=>units(b).filter(c=>!outOfFight(c));
const find=(b,a)=>a && units(b).find(c=>c.actor===a || (a.uuid && c.actor.uuid===a.uuid));
const recipe=c=>receita(c?.actor);
const inquietas=r=>{const k=CONDICOES[r.cond]?r.cond:'shaken';return [k,k==='slow'?'weak':'slow'];};
const skilled=(c,k)=>temPeca(c?.actor,k);
const boss=c=>recipe(c)?.chefe ?? '';
const same=(c,t)=>c.faction && t.faction ? c.faction===t.faction : isHero(c)===isHero(t);
const state=(c,key)=>c?.flags?.[ID]?.[key];
const mark=(c,key,v)=>c.setFlag(ID,key,v);
const active=(b,c)=>b?.isTurnStarted && b.combatant?.id===c.id;
const played=(b,c)=>Object.values(b?.system?.rounds??{}).flat().filter(id=>id===c.id).length;
const turn=(b,c)=>played(b,c)+(active(b,c)?1:0);
const normal=c=>Array.from(c.actor.items??[]).find(i=>i.type==='basic' && (i.flags?.[ID]?.attackSlot??0)===0);
const soldiers=(b,c)=>present(b).filter(t=>same(c,t)&&t!==c&&t.actor.system.rank?.value==='soldier');
const first=(b,c)=>active(b,c)&&!b.system?.rounds?.[b.round]?.includes(c.id);
const last=(b,c)=>active(b,c)&&b.countTurnsLeft()?.[c.id]===1;
const changed=(key,value)=>({key,value,type:'override',priority:150});
const affinity=(type,value)=>changed('system.affinities.'+type+'.current',value);
const disabled=()=>setting('enabled')===false;
const hasField=(b,k)=>b?.started && present(b).some(c=>boss(c)===k);
export const locked=(b,c)=>!!c&&!disabled()&&Number(state(c,'restUntil'))>played(b,c);
export const charged=(b,c)=>!!c&&!disabled()&&active(b,c)&&state(c,'counterTurn')===turn(b,c);
export const actionSpent=(b,c)=>!!c&&!disabled()&&active(b,c)&&state(c,'bossAction')===turn(b,c);
export const mustCharge=(b,c)=>!!c&&!disabled()&&boss(c)==='catastrofe'&&last(b,c)&&!charged(b,c);
export const permitted=(b,c,key)=>!mustCharge(b,c)&&!locked(b,c)&&!actionSpent(b,c)&&(!charged(b,c)||key===normal(c)?.id);

export function recordGuard(b,c){
  if(b?.started && active(b,c)&&skilled(c,'guarda')&&!disabled())return mark(c,'counterTurn',turn(b,c)+1);
}
export function fieldDamage(ctx,b){
  if(find(b,ctx.sourceActor)&&hasField(b,'vidaMorte')&&b.round%2)ctx.addBonus('Vida e morte',5);
}
export function enhanced(ctx,b){
  const c=find(b,ctx.sourceActor);
  const id=ctx.sourceInfo?.checkId;
  return !!c && !!id && state(c,'enhancedCheck')===id;
}
/** Condições que a Aura de sofrimento não deixa ninguém tirar. */
const suffering=b=>b?.started&&!disabled() ? present(b).filter(c=>boss(c)==='sofrimento').map(c=>recipe(c).cond4) : [];
/** A Aura inquietante também segura condições, mas não mexe em imunidade. */
const uneasy=b=>b?.started&&!disabled() ? present(b).filter(c=>skilled(c,'inquieta')).flatMap(c=>inquietas(recipe(c))) : [];
const stuck=(b,a,id)=>!!find(b,a)&&(suffering(b).includes(id)||uneasy(b).includes(id));
/** Invisível agora? Rodadas pares (Camuflagem), Perseguição abaixo da metade ou a fuga ao entrar em Crise. */
export function hidden(b,c){
  if(!b?.started||disabled()||!c?.actor||outOfFight(c))return false;
  if(boss(c)==='camufla'&&b.round%2===0)return true;
  if(boss(c)==='pegue'){
    const p=Array.from(c.actor.items??[]).find(i=>i.flags?.[ID]?.relogio==='pegue')?.system.progress;
    if(p&&p.current<p.max/2)return true;
  }
  const since=state(c,'vanished');
  return since!=null&&turn(b,c)<=since;
}
/** Inimigos de pé de um ator. */
export const foesOf=(b,a)=>{const c=find(b,a);return c?present(b).filter(t=>!same(c,t)).map(t=>t.actor):[];};
/** Fora do alcance de quem está escolhendo alvo? Sem `who`, só diz se está invisível. */
export const unseen=(b,c,who)=>hidden(b,c)&&(!who||!same(c,who));
async function veil(a,on){
  const own=Array.from(a.effects??[]).filter(e=>e.flags?.[ID]?.forgeHidden);
  if(!on&&own.length)await a.deleteEmbeddedDocuments('ActiveEffect',own.map(e=>e.id));
  if(on&&!own.length)await a.createEmbeddedDocuments('ActiveEffect',[{
    name:'Invisível',img:'icons/svg/invisible.svg',statuses:['invisible'],flags:{[ID]:{forgeHidden:true}},
    description:'<p>Os inimigos não a veem e não podem escolhê-la como alvo.</p>',system:{duration:{event:'endOfScene'}}
  }]);
}
const status=(b,c,id)=>affect(c.actor,id);
async function affect(a,id){
  if(a.statuses?.has(id) || a.system.immunities?.[id]?.base)return;
  await a.toggleStatusEffect(id,{active:true});
}
async function recover(b,c){
  const a=c.actor;
  const ids=Object.keys(HAZARD_STATUS).filter(k=>a.statuses?.has(k));
  if(ids.length>=3)for(const id of ids){
    if(stuck(b,a,id))continue;
    await a.toggleStatusEffect(id,{active:false});
  }
}

// Uma única camada por combatente, sem gravar sobre as afinidades de origem.
async function overlay(a,changes){
  const existing=Array.from(a.effects??[]).filter(e=>e.flags?.[ID]?.forgeLayer);
  const signature=JSON.stringify(changes);
  if(existing.length===1 && existing[0].flags[ID].forgeLayer===signature && !existing[0].disabled)return;
  if(existing.length)await a.deleteEmbeddedDocuments('ActiveEffect',existing.map(e=>e.id));
  if(changes.length)await a.createEmbeddedDocuments('ActiveEffect',[{
    name:'Forja · Efeitos do conflito',img:'icons/svg/aura.svg',flags:{[ID]:{forgeLayer:signature}},
    system:{changes,duration:{event:'endOfScene'}}
  }]);
}
export async function syncFields(b,removed=[]){
  const living=b?.started&&!disabled()?present(b):[];
  const aura=suffering(b);
  const healing=living.some(c=>boss(c)==='vidaMorte') && b.round%2===0;
  for(const c of units(b)){
    const changes=[];
    if(living.includes(c)){
      const r=recipe(c),kind=boss(c),odd=b.round%2;
      if(kind==='binario')changes.push(affinity(r.par[0],odd?2:-1),affinity(r.par[1],odd?-1:2));
      if(kind==='posturaEl'){
        const [on,off]=odd?r.post:[...r.post].reverse();
        // a outra postura volta ao normal, menos nos tipos que as duas usam
        for(const type of off)if(!on.includes(type))changes.push(affinity(type,0));
        changes.push(affinity(on[0],2),affinity(on[1],-1));
      }
      if(kind==='criseEl'&&state(c,'crisisUsed'))changes.push(affinity(r.par[1],2),affinity(r.par[0],-1));
      if(kind==='defesas'&&!state(c,'crisisUsed')&&!inCrisis(c.actor))changes.push({key:'system.derived.def.value',type:'upgrade',value:String(r.defesa),priority:150});
      if(kind==='adapta'&&state(c,'adaptType'))changes.push(affinity(state(c,'adaptType'),r.nivel>=30?3:2));
      if(skilled(c,'humor2')&&inCrisis(c.actor))for(const id of Object.keys(CONDICOES))if(id!=='enraged')changes.push(changed('system.immunities.'+id+'.base',true));
      if(healing)changes.push({key:'system.bonuses.incomingRecovery.hp',type:'add',value:'10',priority:20});
      const calm=living.filter(s=>skilled(s,'auraCalma')&&s!==c&&same(c,s)&&state(s,'heard')?.includes(c.id)).map(s=>recipe(s).cond4);
      for(const id of new Set([...aura,...calm]))changes.push(changed('system.immunities.'+id+'.base',!aura.includes(id)));
    }
    await overlay(c.actor,changes);
    await veil(c.actor,living.includes(c)&&hidden(b,c));
  }
  for(const a of removed)if(!find(b,a)){await overlay(a,[]);await veil(a,false);}
}
/** Cura do próprio poder, com os mesmos ajustes que o sistema aplica (Vida e morte, cura bloqueada). */
export async function restore(actor,amount){
  const hp=actor.system.resources.hp;
  const gain=Math.floor((amount+(actor.system.bonuses?.incomingRecovery?.hp??0))*(actor.system.multipliers?.incomingRecovery?.hp??1));
  if(hp.value>0&&gain>0&&hp.value<hp.max)await actor.update({'system.resources.hp.value':Math.min(hp.max,hp.value+gain)});
}
const ON_CRISIS=['crise','criseEl','folego','defesas'];
async function crisis(b,c){
  const kind=boss(c);
  if(skilled(c,'camuflagem')&&state(c,'vanished')==null&&!outOfFight(c)&&inCrisis(c.actor))await mark(c,'vanished',turn(b,c));
  if(!ON_CRISIS.includes(kind)||state(c,'crisisUsed')||outOfFight(c)||!inCrisis(c.actor))return;
  await mark(c,'crisisUsed',true);
  const r=recipe(c),a=c.actor;
  if(kind==='crise')for(const t of present(b))if(!same(c,t))await status(b,t,r.cond4);
  if(kind==='folego'){
    for(const id of Object.keys(HAZARD_STATUS))if(a.statuses?.has(id)&&!stuck(b,a,id))await a.toggleStatusEffect(id,{active:false});
    const mp=a.system.resources.mp;
    await a.update({'system.resources.mp.value':Math.min(mp.max,mp.value+r.massivo)});
  }
}
/** Relógios que andam sozinhos no fim da rodada: Contagem regressiva e Relógio da ruína. */
async function tick(b,c){
  const kind=boss(c);
  if(!['contagem','ruina'].includes(kind))return;
  const clock=Array.from(c.actor.items??[]).find(i=>i.type==='rule'&&i.flags?.[ID]?.relogio===kind);
  const p=clock?.system.progress;
  if(!p||p.current>=p.max)return;
  const next=Math.min(p.max,p.current+(kind==='ruina'&&inCrisis(c.actor)?2:1));
  await clock.update({'system.progress.current':next});
  if(next===p.max)ui.notifications.warn(`${CHEFES[kind][0]} · relógio de ${c.actor.name} cheio. ${kind==='ruina'?'Todos os inimigos dela ficam com 1 PV.':'O conflito acaba e ela consegue o que queria.'}`,{permanent:true});
}
const damageTypes=['physical','air','bolt','dark','earth','fire','ice','light','poison'];
export async function adaptHit(b,c,type){
  if(boss(c)!=='adapta'||!damageTypes.includes(type)||state(c,'adaptType')===type)return;
  await mark(c,'adaptType',type);
  await syncFields(b);
}
// O ProjectFU 5.0.1 usa estes mesmos módulos na ação de dano de um efeito.
// Só recorrer à aplicação simplificada se o carregamento falhar antes de rolar.
async function damageAPI(){
  if(game.system?.id!=='projectfu')return null;
  const load=path=>import(foundry.utils.getRoute('systems/projectfu/module/'+path+'.mjs'));
  try{
    const [{DamageRequest,DamagePipeline},{DamageData},{InlineSourceInfo}]=await Promise.all([
      load('pipelines/damage-pipeline'),load('checks/damage-data'),load('helpers/inline-helper')
    ]);
    if(!DamagePipeline?.process||!DamageRequest||!DamageData?.construct||!InlineSourceInfo?.fromInstance)
      throw Error('Versão incompatível.');
    return (source,targets,type,amount,label)=>DamagePipeline.process(new DamageRequest(
      InlineSourceInfo.fromInstance(source,null,label),targets,DamageData.construct(type,amount)));
  }catch(err){
    console.warn('OtherSide | ProjectFU indisponível',err);
    ui.notifications.warn('Dano aplicado de forma simplificada. Confira modificadores e reações na ficha.');
    return null;
  }
}
/** Dano fixo de um poder, pela rotina do ProjectFU quando ela existe. */
export async function strike(source,targets,type,amount,label){
  const apply=await damageAPI();
  if(apply)return apply(source,targets,type,amount,label);
  for(const t of targets)await applyHazardDamage(t,amount,type);
}
let effectsAPI;
/** Condições e efeitos do feitiço ou do ataque. Imune não pega, e quem já tem não recebe de novo. */
export async function afflict(target,ids,source,item){
  for(const id of ids){
    if(CONDICOES[id]){await affect(target,id);continue;}
    try{
      effectsAPI??=await Promise.all(['pipelines/effects','helpers/inline-helper'].map(p=>import(foundry.utils.getRoute('systems/projectfu/module/'+p+'.mjs'))));
      const [{Effects},{InlineSourceInfo}]=effectsAPI;
      const data=await Effects.getEffectData(id);
      if(!data)throw Error('Efeito '+id+' não encontrado.');
      if(Array.from(target.effects??[]).some(e=>e.name===data.name&&!e.disabled))continue;
      await Effects.applyEffect(target,data,InlineSourceInfo.fromInstance(source,item));
    }catch(err){
      console.warn('OtherSide | Forja, efeito',id,err);
      ui.notifications.warn(`${item.name}: aplique o efeito em ${target.name} pela ficha.`);
    }
  }
}
/** Habilidades de chefe que gastam o último turno e causam dano: valem ao serem usadas. */
export async function finisher(b,a,item){
  const c=find(b,a),kind=boss(c);
  if(!['corrosivo','formacao'].includes(kind)||item.name!==CHEFES[kind][0])return;
  const r=recipe(c),k=CONDICOES[r.cond]?r.cond:r.cond4;
  if(kind==='formacao'&&soldiers(b,c).length<2)return ui.notifications.warn(CHEFES[kind][0]+': precisa de dois soldados aliados em cena.');
  const targets=present(b).filter(t=>kind==='corrosivo'?t!==c&&t.actor.statuses?.has(k):!same(c,t)).map(t=>t.actor);
  if(targets.length)await strike(a,targets,r.el,danoChefe({l:r.nivel,forte:r.forte,fraco:r.fraco}),item.name);
  else ui.notifications.info(`${item.name}: ninguém está ${CONDICOES[k]}.`);
}
async function burst(b,c,heavy){
  const level = partyLevel(units(b).filter(isHero).map(t => t.actor));
  const amount = hazardDamage(level)[heavy ? 1 : 0];
  const {el,cond4}=recipe(c);
  const targets=present(b).filter(t=>!heavy||!same(c,t));
  if(!targets.length)return;
  const apply=await damageAPI();
  if(apply){
    const hp=targets.map(t=>t.actor.system.resources.hp.value);
    await apply(c.actor,targets.map(t=>t.actor),el,amount,heavy?'Catástrofe':'Colapso');
    if(heavy)for(const [i,t] of targets.entries())if(t.actor.system.resources.hp.value<hp[i])await status(b,t,cond4);
    return;
  }
  const bonus=b.round%2&&hasField(b,'vidaMorte')?5:0;
  for(const t of targets){
    const result=await applyHazardDamage(t.actor,amount+bonus,el);
    if(result?.loss>0){
      await adaptHit(b,t,el);
      if(heavy)await status(b,t,cond4);
    }
  }
}
export async function resolveBasic(b,a,item,check){
  const c=find(b,a);
  if(!c || item.type!=='basic' || !recipe(c) || !c.setFlag)return;
  const slot=item.flags?.[ID]?.attackSlot??Array.from(a.items??[]).filter(i=>i.type==='basic').findIndex(i=>i.id===item.id);
  if(slot===0 && charged(b,c) && !check.additionalData?.othersideBait && check.id){
    await mark(c,'enhancedCheck',check.id);
    await mark(c,'counterTurn',0);
  }
  if(slot!==1)return;
  if(skilled(c,'forteCacador'))await mark(c,'restUntil',turn(b,c)+1);
  const targets=check.additionalData?.targets??[];
  if(!skilled(c,'colapso')||!targets.length||!targets.every(t=>t.result==='miss'))return;
  const clock=Array.from(a.items).find(i=>i.type==='rule'&&i.name==='Colapso'&&i.system.progress?.max===6);
  if(!clock || clock.system.progress.current>=6)return;
  const next=clock.system.progress.current+1;
  await clock.update({'system.progress.current':next});
  if(next===6)await burst(b,c,false);
}

function room(b,c){
  const allies=present(b).filter(t=>same(c,t)).reduce((n,t)=>n+(t.totalTurns||1),0);
  const party=units(b).filter(t=>!same(c,t)).reduce((n,t)=>n+(isHero(t)?1:t.totalTurns||1),0);
  const waiting=present(b).filter(t=>same(c,t)).reduce((n,t)=>n+(state(t,'reinforcements')?.length??0),0);
  return Math.max(0,party+1-allies-waiting);
}
export async function doBossAction(b,c,n=1){
  if(!b.started||!active(b,c)||locked(b,c)||actionSpent(b,c)||charged(b,c)||outOfFight(c))throw Error('Ação indisponível neste turno.');
  const kind=boss(c);
  if(kind==='catastrofe'){
    if(!last(b,c))throw Error('Use Catástrofe no último turno da rodada.');
    let points=Number(state(c,'points')??0);
    await mark(c,'bossAction',turn(b,c));
    for(const t of soldiers(b,c)){
      const before=t.actor.system.resources.mp.value;
      await t.actor.update({'system.resources.mp.value':Math.max(0,before-30)});
      points+=Math.max(0,before-t.actor.system.resources.mp.value);
      await mark(c,'points',points);
    }
    if(points>=100){
      await mark(c,'points',0);
      await burst(b,c,true);
    }
  }else if(kind==='convoca'){
    const fp=c.actor.system.resources.fp?.value;
    const ids=[...new Set(units(b).filter(t=>same(c,t)&&t!==c&&t.actor.system.rank?.value==='soldier').map(t=>t.actor.id))];
    if(!(fp>=1)||!ids.length||![1,2].includes(n)||n>room(b,c))throw Error('Confira PU, acompanhantes e limite de turnos.');
    const list=Array.from({length:n},()=>ids[Math.floor(Math.random()*ids.length)]);
    await c.actor.update({'system.resources.fp.value':fp-1});
    try{
      await c.update({['flags.'+ID+'.reinforcements']:[...(state(c,'reinforcements')??[]),...list],
        ['flags.'+ID+'.bossAction']:turn(b,c)});
    }catch(err){
      if(!actionSpent(b,c)&&c.actor.system.resources.fp.value===fp-1)await c.actor.update({'system.resources.fp.value':fp});
      throw err;
    }
  }
}
async function reinforce(b,c){
  const list=state(c,'reinforcements');
  if(!list?.length)return;
  const n=Math.min(list.length,room(b,c)+list.length);
  const actors=list.slice(0,n).map(id=>game.actors.get(id));
  if(actors.length){
    if(actors.some(a=>!a||a.system.rank.value!=='soldier'))throw Error('Acompanhante original indisponível.');
    const {addOpponents}=await import('./roster.mjs');
    await addOpponents(b,actors,true);
  }
  await mark(c,'reinforcements',[]);
}
export async function phase(b,ev){
  if(ev.type==='FU.EndOfCombat')return syncFields(null,Array.from(ev.actors??[]));
  if(!b?.started||disabled())return;
  if(ev.type==='FU.EndOfTurn' && skilled(ev.combatant,'recupera'))await recover(b,ev.combatant);
  if(ev.type==='FU.EndOfTurn' && skilled(ev.combatant,'auraCura') && !outOfFight(ev.combatant))
    for(const t of present(b))if(t!==ev.combatant&&same(ev.combatant,t))await restore(t.actor,recipe(ev.combatant).fraco);
  if(ev.type==='FU.EndOfRound')for(const c of present(b)){
    await reinforce(b,c);
    if(boss(c)==='regenera'&&inCrisis(c.actor))await restore(c.actor,recipe(c).forte);
    await tick(b,c);
  }
  if(['FU.StartOfCombat','FU.StartOfRound'].includes(ev.type))await syncFields(b);
}

const report=e=>{console.error('OtherSide | Poderes',e);ui.notifications.error('Forja · '+e.message+' Confira as fichas antes de repetir.');};
let queue=Promise.resolve();
export function serial(fn){
  queue=queue.then(fn).catch(report);
  return queue;
}
export function initPowers(){
  const gm=()=>isActiveGM()&&!disabled();
  const refresh=()=>{if(gm())serial(()=>syncFields(game.combat));};
  Hooks.on('projectfu.events.combat',(ev,register)=>{
    if(!gm())return;
    const b=ev.combatant?.parent??Array.from(ev.combatants??[])[0]?.parent??game.combat;
    register(()=>serial(()=>phase(b,ev)));
  });
  for(const name of ['canvasReady','updateCombat','createCombatant','updateCombatant','updateUser'])Hooks.on(name,refresh);
  Hooks.on('deleteCombatant',c=>{if(gm()&&c.actor)serial(()=>syncFields(game.combat,[c.actor]));});
  Hooks.on('deleteCombat',b=>{if(gm())serial(()=>syncFields(null,units(b).map(t=>t.actor)));});
  Hooks.on('createActiveEffect',e=>{
    const b=game.combat,c=find(b,e.parent);
    if(gm() && c && e.statuses?.has('guard'))serial(()=>recordGuard(b,c));
  });
  Hooks.on('preDeleteActiveEffect',e=>{
    const id=[...suffering(game.combat),...uneasy(game.combat)].find(k=>e.statuses?.has(k));
    if(id&&find(game.combat,e.parent)){
      ui.notifications.warn(`Uma aura em cena impede remover ${CONDICOES[id]}.`);return false;
    }
  });
  Hooks.on('projectfu.events.damage',ev=>{
    if(!ev.renderData||disabled()||boss(find(game.combat,ev.actor))!=='adapta')return;
    ev.renderData.flags??={};
    ev.renderData.flags[ID]={...ev.renderData.flags[ID],forgeType:ev.damageContext?.damageType??ev.type,forgeTarget:ev.actor?.uuid};
  });
  Hooks.on('projectfu.events.resource',ev=>{
    const tag=ev.renderData?.flags?.[ID];
    if(tag?.forgeType && ev.resource==='hp' && ev.amount<0)tag.lostHP=true;
  });
  Hooks.on('createChatMessage',m=>{
    const tag=m.flags?.[ID],b=game.combat;
    if(!gm()||!b?.started||!tag?.lostHP||!m.flags?.projectfu?.Damage)return;
    const c=units(b).find(t=>t.actor.uuid===tag.forgeTarget);
    if(c && (m.author?.isGM||c.actor.testUserPermission?.(m.author,'OWNER')))serial(()=>adaptHit(b,c,tag.forgeType));
  });
  Hooks.on('updateItem',i=>{if(i.flags?.[ID]?.relogio==='pegue')refresh();});
  const hpChanged=a=>{
    const b=game.combat,c=find(b,a);
    if(!gm()||!b?.started||!c)return;
    serial(async()=>{await crisis(b,c);await syncFields(b);});
  };
  Hooks.on('updateActor',(a,v)=>{if(v.system?.resources?.hp)hpChanged(a);});
  Hooks.on('updateActorDelta',d=>hpChanged(d.parent?.actor));
  refresh();
}

export function powerNote(b,c){
  if(locked(b,c))return 'Recuperação · sem ações nem ataques livres até o fim do próximo turno';
  if(actionSpent(b,c))return 'Ação de chefe usada';
  if(charged(b,c))return 'Guarda aprimorada · ataque normal +5, ignora resistência';
  const k=boss(c);
  if(k!=='camufla'&&hidden(b,c))return (k?CHEFES[k][0]+' · i':'I')+'nvisível, os heróis não podem escolhê-la como alvo';
  if(!k)return '';
  const name=CHEFES[k][0],r=recipe(c),odd=b.round%2;
  const say=text=>name+' · '+text;
  const swap=(imune,fraca)=>say(`imune a ${TIPOS[imune]}, vulnerável a ${TIPOS[fraca]}`);
  switch(k){
    case 'vidaMorte':return say(odd?'dano +5 nesta rodada':'cura +10 nesta rodada');
    case 'pertoLonge':return say(odd?'ninguém é alvo de corpo a corpo':'ninguém é alvo de ataque à distância');
    case 'postura':return say(odd?'metade do dano de ataques':'metade do dano que não vem de ataques');
    case 'camufla':return say(odd?'visível nesta rodada':'invisível nesta rodada');
    case 'catastrofe':return say((state(c,'points')??0)+'/100'+(last(b,c)?', usar agora':''));
    case 'convoca':return say((state(c,'reinforcements')?.length??0)+' a caminho');
    case 'binario':return odd?swap(...r.par):swap(...[...r.par].reverse());
    case 'posturaEl':return swap(...r.post[odd?0:1]);
    case 'criseEl':if(state(c,'crisisUsed'))return swap(r.par[1],r.par[0]);break;
    case 'crise':case 'folego':if(state(c,'crisisUsed'))return say('já ativada');break;
    case 'defesas':if(state(c,'crisisUsed'))return say('ataque normal acerta um alvo a mais');break;
    case 'adapta':if(state(c,'adaptType'))return say(TIPOS[state(c,'adaptType')]);break;
  }
  const use=CHEFES[k][4].uso;
  // Aposta infernal e Nihilo só valem nas rodadas pares; Observar e punir começa na segunda
  const now=(use==='ini'&&first(b,c)&&!(k==='punir'&&b.round<2))||(use==='fim'&&last(b,c)&&!(odd&&['aposta','nihilo'].includes(k)));
  return now?say('usar agora'):name;
}
export function powerControls(b,c){
  const note=powerNote(b,c);
  const button=(text,op,n=0)=>`<button type="button" class="lq-botao" data-act="power" data-id="${esc(c.id)}" data-key="${op}" data-v="${n}">${esc(text)}</button>`;
  let html=note?`<div class="lq-nota">${esc(note)}</div>`:'';
  if(skilled(c,'auraCalma'))html+=button('Alcance da aura','aura');
  if(!permitted(b,c)&&!(mustCharge(b,c)&&!locked(b,c)&&!actionSpent(b,c)))return html;
  if(boss(c)==='catastrofe'&&last(b,c))html+=button('Usar Catástrofe','catastrofe');
  if(boss(c)==='convoca')for(let n=1;n<=Math.min(2,room(b,c));n++)html+=button('Convocar ×'+n+' · 1 PU','convoca',n);
  return html;
}
export function reactions(b){
  const t=b?.combatant;
  if(!b?.started||disabled())return [];
  return present(b).flatMap(c=>{
    if(t&&active(b,t)&&boss(c)==='desgaste'&&!same(c,t))return [{act:'power',key:'desgaste',id:c.id,label:'Desgaste · '+c.actor.name}];
    if(skilled(c,'auraCalma')&&(!b.isTurnStarted||c!==t))return [{act:'power',key:'aura',id:c.id,label:'Aura · '+c.actor.name}];
    return [];
  });
}
let choosing=false;
export async function choosePower(b,{id,key,v}){
  if(choosing||!isActiveGM()||!b?.started||disabled())return;
  const c=present(b).find(t=>t.id===id),t=b.combatant;
  if(!c)return;
  const valid=()=>isActiveGM()&&game.combat===b&&b.started&&b.combatant?.id===t?.id&&present(b).includes(c);
  choosing=true;
  try{
    if(key==='aura'&&skilled(c,'auraCalma')){
      const targets=present(b).filter(x=>x!==c&&same(c,x));
      const selected=await Janela.wait({window:{title:'Aura tranquilizadora · '+c.actor.name},rejectClose:false,
        content:'<p>Marque os aliados que veem ou ouvem a sentinela. Atualize quando isso mudar.</p>'+targets.map(x=>
          `<label style="display:block"><input type="checkbox" name="heard" value="${esc(x.id)}" ${state(c,'heard')?.includes(x.id)?'checked':''}> ${esc(x.actor.name)}</label>`).join(''),
        buttons:[{action:'ok',label:'Aplicar aura',callback:(_,btn)=>Array.from(btn.form.querySelectorAll('[name=heard]:checked'),i=>i.value)},{action:'cancel',label:'Cancelar',default:true}]});
      if(valid()&&Array.isArray(selected))await serial(async()=>{await mark(c,'heard',selected);await syncFields(b);});
    }else if(key===boss(c)&&key==='desgaste'&&t&&active(b,t)&&!same(c,t)){
      const {cond4,cond5}=recipe(c),debuff=t.actor.statuses?.has(cond4)?cond5:cond4;
      if(await Janela.confirm({window:{title:'Desgaste'},content:`<p>${esc(c.actor.name)} falhou no teste oposto no turno de ${esc(t.actor.name)}? Aplicar ${HAZARD_STATUS[debuff]}?</p>`,defaultYes:false})&&valid()&&active(b,t))await status(b,t,debuff);
    }else if(key===boss(c)&&['catastrofe','convoca'].includes(key)&&active(b,c)){
      const prompt=key==='catastrofe'?'Usar uma ação e retirar até 30 PM de cada soldado aliado?':'Usar uma ação e 1 PU para convocar '+Number(v)+' no fim da rodada?';
      if(await Janela.confirm({window:{title:CHEFES[key][0]},content:'<p>'+prompt+'</p>',defaultYes:false})&&valid())await serial(()=>doBossAction(b,c,Number(v)));
    }
  }finally{choosing=false;}
}
