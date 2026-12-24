import { Janela } from '../leque/janela.mjs';
import { partyLevel, hazardDamage, inCrisis } from '../../rules/table.mjs';
// Estado de conflito no combatente. Os efeitos de ficha abaixo são temporários.
import { MODULE_ID as ID, setting, esc } from '../../util.mjs';
import { HAZARD_STATUS, outOfFight, isHero, applyHazardDamage } from '../../fu.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import { bosses } from './rules.mjs';

import { members as units } from '../../state/combat.mjs';
const present=b=>units(b).filter(c=>!outOfFight(c));
const find=(b,a)=>a && units(b).find(c=>c.actor===a || (a.uuid && c.actor.uuid===a.uuid));
const recipe=c=>c?.actor?.flags?.[ID]?.forge?.draft;
const skilled=(c,k)=>recipe(c)?.skills?.includes(k);
const boss=c=>recipe(c)?.rank==='champion' && recipe(c)?.method==='quick' ? recipe(c).boss : '';
const same=(c,t)=>c.faction && t.faction ? c.faction===t.faction : isHero(c)===isHero(t);
const state=(c,key)=>c?.flags?.[ID]?.[key];
const mark=(c,key,v)=>c.setFlag(ID,key,v);
const active=(b,c)=>b?.isTurnStarted && b.combatant?.id===c.id;
const played=(b,c)=>Object.values(b?.system?.rounds??{}).flat().filter(id=>id===c.id).length;
const turn=(b,c)=>played(b,c)+(active(b,c)?1:0);
const normal=c=>Array.from(c.actor.items??[]).find(i=>i.type==='basic' && (i.flags?.[ID]?.attackSlot??0)===0);
const soldiers=(b,c)=>present(b).filter(t=>same(c,t)&&t!==c&&t.actor.system.rank?.value==='soldier');
const last=(b,c)=>active(b,c)&&b.countTurnsLeft()?.[c.id]===1;
const changed=(key,value)=>({key,value,type:'override',priority:150});
const affinity=(type,value)=>changed('system.affinities.'+type+'.current',value);
const disabled=()=>setting('enabled')===false;
const hasField=(b,k)=>b?.started && present(b).some(c=>boss(c)===k);
export const locked=(b,c)=>!!c&&!disabled()&&Number(state(c,'restUntil'))>played(b,c);
export const charged=(b,c)=>!!c&&!disabled()&&active(b,c)&&state(c,'counterTurn')===turn(b,c);
export const actionSpent=(b,c)=>!!c&&!disabled()&&active(b,c)&&state(c,'bossAction')===turn(b,c);
export const mustCharge=(b,c)=>!!c&&!disabled()&&boss(c)==='charge'&&last(b,c)&&!charged(b,c);
export const permitted=(b,c,key)=>!mustCharge(b,c)&&!locked(b,c)&&!actionSpent(b,c)&&(!charged(b,c)||key===normal(c)?.id);

export function recordGuard(b,c){
  if(b?.started && active(b,c)&&skilled(c,'guard')&&!disabled())return mark(c,'counterTurn',turn(b,c)+1);
}
export function fieldDamage(ctx,b){
  if(find(b,ctx.sourceActor)&&hasField(b,'life')&&b.round%2)ctx.addBonus('Vida e morte',5);
}
export function enhanced(ctx,b){
  const c=find(b,ctx.sourceActor);
  const id=ctx.sourceInfo?.checkId;
  return !!c && !!id && state(c,'enhancedCheck')===id;
}
function slowLocked(b,a){
  return !!find(b,a) && hasField(b,'aura') && !disabled();
}
async function status(b,c,id){
  const a=c.actor;
  if(a.statuses?.has(id) || a.system.immunities?.[id]?.base)return;
  await a.toggleStatusEffect(id,{active:true});
}
async function recover(b,c){
  const a=c.actor;
  const ids=Object.keys(HAZARD_STATUS).filter(k=>a.statuses?.has(k));
  if(ids.length>=3)for(const id of ids){
    if(id==='slow'&&slowLocked(b,a))continue;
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
  const aura=living.some(c=>boss(c)==='aura');
  const healing=living.some(c=>boss(c)==='life') && b.round%2===0;
  for(const c of units(b)){
    const changes=[];
    if(living.includes(c)){
      if(boss(c)==='binary')changes.push(affinity('ice',b.round%2?2:-1),affinity('fire',b.round%2?-1:2));
      if(boss(c)==='adapt' && state(c,'adaptType')){
        const d=recipe(c);
        changes.push(affinity(state(c,'adaptType'),Number(c.actor.flags[ID].forge.adapted ? d.level : c.actor.system.level?.value??d.level)>=30?3:2));
      }
      if(healing)changes.push({key:'system.bonuses.incomingRecovery.hp',type:'add',value:'10',priority:20});
      const covered=living.some(s=>skilled(s,'auraSlow')&&s!==c&&same(c,s)&&state(s,'heard')?.includes(c.id));
      if(aura||covered)changes.push(changed('system.immunities.slow.base',!aura));
    }
    await overlay(c.actor,changes);
  }
  for(const a of removed)if(!find(b,a))await overlay(a,[]);
}
async function crisis(b,c){
  if (boss(c) !== 'crisis' || state(c, 'crisisUsed') || outOfFight(c) || !inCrisis(c.actor)) return;
  await mark(c,'crisisUsed',true);
  for(const t of present(b))if(!same(c,t))await status(b,t,'slow');
}
const damageTypes=['physical','air','bolt','dark','earth','fire','ice','light','poison'];
export async function adaptHit(b,c,type){
  if(boss(c)!=='adapt'||!damageTypes.includes(type)||state(c,'adaptType')===type)return;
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
    return (source,targets,amount,label)=>DamagePipeline.process(new DamageRequest(
      InlineSourceInfo.fromInstance(source,null,label),targets,DamageData.construct('ice',amount)));
  }catch(err){
    console.warn('OtherSide | ProjectFU indisponível',err);
    ui.notifications.warn('Dano de gelo simplificado. Confira modificadores e reações na ficha.');
    return null;
  }
}
async function burst(b,c,heavy){
  const level = partyLevel(units(b).filter(isHero).map(t => t.actor));
  const amount = hazardDamage(level)[heavy ? 1 : 0];
  const targets=present(b).filter(t=>!heavy||!same(c,t));
  if(!targets.length)return;
  const apply=await damageAPI();
  if(apply){
    const hp=targets.map(t=>t.actor.system.resources.hp.value);
    await apply(c.actor,targets.map(t=>t.actor),amount,heavy?'Catástrofe':'Colapso');
    if(heavy)for(const [i,t] of targets.entries())if(t.actor.system.resources.hp.value<hp[i])await status(b,t,'slow');
    return;
  }
  const bonus=b.round%2&&hasField(b,'life')?5:0;
  for(const t of targets){
    const result=await applyHazardDamage(t.actor,amount+bonus,'ice');
    if(result?.loss>0){
      await adaptHit(b,t,'ice');
      if(heavy)await status(b,t,'slow');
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
  if(skilled(c,'huntStrong'))await mark(c,'restUntil',turn(b,c)+1);
  const targets=check.additionalData?.targets??[];
  if(!skilled(c,'collapse')||!targets.length||!targets.every(t=>t.result==='miss'))return;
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
  if(kind==='charge'){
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
  }else if(kind==='summon'){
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
  if(ev.type==='FU.EndOfTurn' && skilled(ev.combatant,'recover'))await recover(b,ev.combatant);
  if(ev.type==='FU.EndOfRound')for(const c of present(b))await reinforce(b,c);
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
    if(e.statuses?.has('slow')&&slowLocked(game.combat,e.parent)){
      ui.notifications.warn('Aura de sofrimento impede remover Lento.');return false;
    }
  });
  Hooks.on('projectfu.events.damage',ev=>{
    if(!ev.renderData||disabled()||boss(find(game.combat,ev.actor))!=='adapt')return;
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
  if(k==='life')return b.round%2?'Vida e morte · dano +5':'Vida e morte · cura +10';
  if(k==='charge')return 'Catástrofe · '+(state(c,'points')??0)+'/100'+(last(b,c)?' · usar agora':'');
  if(k==='summon')return 'Reforços · '+(state(c,'reinforcements')?.length??0)+' a caminho';
  if(k==='binary')return b.round%2?'Imune a gelo · vulnerável a fogo':'Imune a fogo · vulnerável a gelo';
  if(k==='crisis'&&state(c,'crisisUsed'))return 'Crise · já ativada';
  if(k==='adapt'&&state(c,'adaptType'))return 'Adaptação · '+({physical:'físico',air:'ar',bolt:'raio',dark:'trevas',earth:'terra',fire:'fogo',ice:'gelo',light:'luz',poison:'veneno'})[state(c,'adaptType')];
  return bosses[k]?.[0]??'';
}
export function powerControls(b,c){
  const note=powerNote(b,c);
  const button=(text,op,n=0)=>`<button type="button" class="osc-grow osc-forge-op" data-act="power" data-id="${esc(c.id)}" data-key="${op}" data-v="${n}">${esc(text)}</button>`;
  let html=note?`<div class="osc-forge-note">${esc(note)}</div>`:'';
  if(skilled(c,'auraSlow'))html+=button('Alcance da aura','aura');
  if(!permitted(b,c)&&!(mustCharge(b,c)&&!locked(b,c)&&!actionSpent(b,c)))return html;
  if(boss(c)==='charge'&&last(b,c))html+=button('Usar Catástrofe','charge');
  if(boss(c)==='summon')for(let n=1;n<=Math.min(2,room(b,c));n++)html+=button('Convocar ×'+n+' · 1 PU','summon',n);
  return html;
}
export function reactions(b){
  const t=b?.combatant;
  if(!b?.started||disabled())return [];
  return present(b).flatMap(c=>{
    if(t&&active(b,t)&&boss(c)==='opposed'&&!same(c,t))return [{act:'power',key:'opposed',id:c.id,label:'Desgaste · '+c.actor.name}];
    if(skilled(c,'auraSlow')&&(!b.isTurnStarted||c!==t))return [{act:'power',key:'aura',id:c.id,label:'Aura · '+c.actor.name}];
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
    if(key==='aura'&&skilled(c,'auraSlow')){
      const targets=present(b).filter(x=>x!==c&&same(c,x));
      const selected=await Janela.wait({window:{title:'Aura tranquilizadora · '+c.actor.name},rejectClose:false,
        content:'<p>Marque os aliados que veem ou ouvem a sentinela. Atualize quando isso mudar.</p>'+targets.map(x=>
          `<label style="display:block"><input type="checkbox" name="heard" value="${esc(x.id)}" ${state(c,'heard')?.includes(x.id)?'checked':''}> ${esc(x.actor.name)}</label>`).join(''),
        buttons:[{action:'ok',label:'Aplicar aura',callback:(_,btn)=>Array.from(btn.form.querySelectorAll('[name=heard]:checked'),i=>i.value)},{action:'cancel',label:'Cancelar',default:true}]});
      if(valid()&&Array.isArray(selected))await serial(async()=>{await mark(c,'heard',selected);await syncFields(b);});
    }else if(key===boss(c)&&key==='opposed'&&t&&active(b,t)&&!same(c,t)){
      const debuff=t.actor.statuses?.has('slow')?'weak':'slow';
      if(await Janela.confirm({window:{title:'Desgaste'},content:`<p>${esc(c.actor.name)} falhou no teste oposto no turno de ${esc(t.actor.name)}? Aplicar ${HAZARD_STATUS[debuff]}?</p>`,defaultYes:false})&&valid()&&active(b,t))await status(b,t,debuff);
    }else if(key===boss(c)&&['charge','summon'].includes(key)&&active(b,c)){
      const prompt=key==='charge'?'Usar uma ação e retirar até 30 PM de cada soldado aliado?':'Usar uma ação e 1 PU para convocar '+Number(v)+' no fim da rodada?';
      if(await Janela.confirm({window:{title:bosses[key][0]},content:'<p>'+prompt+'</p>',defaultYes:false})&&valid())await serial(()=>doBossAction(b,c,Number(v)));
    }
  }finally{choosing=false;}
}
