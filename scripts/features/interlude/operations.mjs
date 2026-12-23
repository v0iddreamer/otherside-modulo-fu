import { sessionExp } from '../../rules/table.mjs';
import { MODULE_ID, setting } from '../../util.mjs';
import { restHero } from '../../fu.mjs';
import { snapshot } from './camp.mjs';
import { isActiveGM } from '../../core/bus.mjs';

function host(){
  if (!game.user.isGM || (game.users?.activeGM!==undefined && !isActiveGM())) throw Error('Somente o mestre ativo pode confirmar.');
}
const save=(key,value)=>game.settings.set(MODULE_ID,key,structuredClone(value));
const id=a=>a.uuid ?? a.id;
const balance=(a,k)=>Number(a.system.resources[k]?.value);
function movement(actor,key,amount){
  const before=balance(actor,key);
  if(!Number.isFinite(before) || before+amount<0)throw Error('Saldo insuficiente ou ausente · '+actor.name);
  return {id:id(actor),key,before,after:before+amount};
}
// Se o Foundry confirmou a ficha mas a conexão caiu antes do recibo, reconhecer o saldo final.
async function apply(change,actors){
  host();
  const a=actors.find(h=>id(h)===change.id);
  if(!a)throw Error('Participante indisponível · '+change.id);
  if(change.done)return;
  const now=balance(a,change.key);
  if(now!==change.after){
    if(now!==change.before)throw Error('Saldo alterado fora da operação · '+a.name+'. Confira antes de retomar.');
    await a.update({['system.resources.'+change.key+'.value']:change.after});
    if(balance(a,change.key)!==change.after)throw Error('Alteração pendente · '+a.name);
  }
  change.done=true;
}

let awarding = false;
export async function awardSession(selection, all) {
  if (awarding) throw Error('Distribuição de EXP em andamento.');
  awarding = true;
  try { return await distribute(selection, all); }
  finally { awarding = false; }
}

async function distribute(selection,all){
  host();
  const points=()=>setting('sessionPoints') ?? {};
  if(points().receipt)throw Error('EXP já distribuída. Abra outra sessão antes de distribuir novamente.');
  let award=structuredClone(points().award);
  if(!award){
    const { heroes = [], fab, ult } = selection ?? {};
    const each = sessionExp(heroes.length, fab, ult);
    const valid = new Set(all.map(id));
    if (!each || each !== selection.each || new Set(heroes.map(id)).size !== heroes.length ||
        heroes.some(h => !valid.has(id(h)) || h.type === 'npc'))
      throw Error('Revise os participantes e a EXP.');
    award={each,fab,ult,changes:heroes.map(h=>movement(h,'exp',each)),base:[points().fabula??0,points().ultima??0]};
    await save('sessionPoints',{...points(),award});
  }
  for(const change of award.changes){
    if(change.done)continue;
    await apply(change,all);
    await save('sessionPoints',{...points(),award});
  }
  const {each,changes}=award;
  await save('sessionPoints',{
    fabula:Math.max(0,(points().fabula??0)-award.base[0]),ultima:Math.max(0,(points().ultima??0)-award.base[1]),
    receipt:{each,count:changes.length}
  });
  return award;
}

let resting=false;
export async function resumeRest(heroes,party,kind,how,after,payment=[]){
  host();
  if(resting)return;
  resting=true;
  try{
    const scene=globalThis.canvas?.scene?.id ?? null;
    const ids=heroes.map(id).sort();
    const pending=setting('restPending') ?? {};
    if(pending.kind && (pending.kind!==kind || pending.scene!==scene || JSON.stringify(pending.ids)!==JSON.stringify(ids)))
      throw Error('Retome o descanso anterior com o mesmo grupo e local · '+pending.how);
    const op=pending.kind ? structuredClone(pending) :
      {kind,how,scene,ids,before:snapshot(heroes),done:[],payments:payment.map(([a,k,n])=>movement(a,k,-n))};
    const record=()=>save('restPending',op);
    if(!pending.kind)await record();
    for(const change of op.payments){
      if(change.done)continue;
      await apply(change,[...heroes,...(party?[party]:[])]);
      await record();
    }
    for(const h of heroes){
      if(op.done.includes(id(h)))continue;
      host();
      await restHero(h);
      op.done.push(id(h));
      await record();
    }
    await after?.(op.before);
    await save('restPending',{});
    return op.how;
  } finally { resting=false; }
}
