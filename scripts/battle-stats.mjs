import { Mover } from './features/leque/mover.mjs';
import { MODULE_ID, setting, esc, streamOn } from './util.mjs';
import { res, activeCombat, activeCombatant } from './fu.mjs';
import { isActiveGM } from './core/bus.mjs';

// O mestre grava totais no combate. A janela curta liga a variação real de PV
// à mensagem do ProjectFU, inclusive se quem aplicou foi outro cliente.
const runs = new Map();
const key = actor => actor.uuid || actor.id;
import { pendingFalls, decideFall } from './features/combat/villains.mjs';
import { members, outOfFight, outcomeOf } from './state/combat.mjs';
export { outcomeOf };

// O endCombat padrão pede confirmação. Preservar o evento de fim do ProjectFU
// após o mesmo delete usado pelo Foundry, incluindo as automações registradas.
async function finishBattle(combat) {
  const event = {
    type:'FU.EndOfCombat', round:combat.round, combatants:combat.combatants,
    actors:members(combat).map(c => c.actor),
  };
  if (!await combat.delete()) return;
  const callbacks = [];
  Hooks.callAll('projectfu.events.combat',event,fn => callbacks.push(fn));
  for (const fn of callbacks) {
    try { await fn(event); } catch (err) { console.warn('OtherSide | Fim do ProjectFU',err); }
  }
}

const titleOf = {win:'Oponentes fora de combate',lose:'Grupo fora de combate',end:'Os dois lados caíram'};
const reviewKey = 'battleResolution';
const current = combat => combat && activeCombat()===combat && setting('enabled')!==false;
function removeReview(){
  globalThis.document?.getElementById('osc-resolution')?.remove();
}

// Todos veem a faixa na cena. Ações e nomes de combatentes ocultos ficam com o mestre.
export function renderReview(){
  const combat=activeCombat();
  const review=combat?.getFlag?.(MODULE_ID,reviewKey);
  if(!current(combat)||!review?.pending||review.outcome!==outcomeOf(combat))return removeReview();
  const stage=globalThis.document?.getElementById('osc-stage');
  if(!stage)return;
  const gm=isActiveGM() && !streamOn();
  const falls=gm?pendingFalls(combat):[];
  const title=titleOf[review.outcome];
  const names=members(combat).filter(c=>outOfFight(c)&&(!c.hidden||gm)).map(c=>esc(c.name??c.actor.name)).join(' · ');
  const html=`<small>RESOLUÇÃO PENDENTE</small><strong>${title}</strong>
    ${names?`<div class="osc-fallen">${names}</div>`:''}
    ${gm?'<p>Resolva quem caiu e confira os objetivos e as novas fases antes de concluir.</p>':''}
    ${gm&&falls.length?`<p>Falta decidir:</p><div class="osc-resolution-actions osc-quedas">${falls.map(c=>`<button type="button" data-queda="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>`:''}
    ${gm?'<div class="osc-resolution-actions"><button type="button" data-decision="keep">Continuar na cena</button><button type="button" data-decision="end">Concluir combate</button></div>':'<small>AGUARDANDO O MESTRE</small>'}`;
  let el=stage.querySelector('#osc-resolution');
  if(el?.dataset.combat!==combat.id){
    removeReview();
    el=document.createElement('section');
    el.id='osc-resolution';
    el.dataset.combat=combat.id;
    el.setAttribute('aria-live','polite');
    stage.append(el);
  }
  if(el._view===html)return;
  el._view=html;
  el.innerHTML=html;
  Mover.apply();
  el.onclick=async ev=>{
    const fall=ev.target.closest('[data-queda]')?.dataset.queda;
    if(fall&&gm)return decideFall(combat,fall);
    const decision=ev.target.closest('[data-decision]')?.dataset.decision;
    if(!decision||!gm||streamOn())return;
    await resolveReview(combat,review.outcome,decision);
  };
}

export async function resolveReview(combat,outcome,decision){
  const run=runs.get(combat.id);
  const valid=()=>{
    const r=combat.getFlag(MODULE_ID,reviewKey);
    return current(combat)&&isActiveGM()&&r?.pending&&r.outcome===outcome&&outcomeOf(combat)===outcome;
  };
  if(!run||run.busy||!valid()||!['keep','end'].includes(decision))return;
  run.busy=true;
  try{
    if(decision==='keep'){
      await combat.setFlag(MODULE_ID,reviewKey,{outcome,pending:false});
      renderReview();
      return;
    }
    for(const change of [...run.pending])settle(combat,run,change);
    await run.writes;
    if(valid())await finishBattle(combat);
  }catch(err){
    console.error('OtherSide | Resolução pendente',err);
    ui.notifications.error('O combate continua aberto. Confira o rastreador.');
  }finally{run.busy=false;}
}

function observe() {
  renderReview();
  const combat = activeCombat();
  if (!combat || !isActiveGM() || setting('enabled') === false) return;
  let run = runs.get(combat.id);
  if (!run) {
    const saved = combat.getFlag(MODULE_ID,'battleStats');
    run = { totals: structuredClone(saved ?? { start:Date.now(), heroes:{} }), hp:new Map(), pending:[], writes:Promise.resolve() };
    runs.set(combat.id,run);
  }
  const seen = new Set();
  for (const c of members(combat)) {
    const id = key(c.actor);
    const hp = res(c.actor).hp;
    if (seen.has(id) || hp.max <= 0) continue;
    seen.add(id);
    const before = run.hp.get(id);
    const value = Math.max(0,hp.value);
    run.hp.set(id,value);
    if (before == null || value === before) continue;
    const change = { target:c.actor, delta:value-before, fallback:activeCombatant(combat)?.actor };
    run.pending.push(change);
    change.timer = setTimeout(() => settle(combat,run,change),1500);
  }
  const outcome=outcomeOf(combat);
  const review=combat.getFlag(MODULE_ID,reviewKey);
  if(run.outcome!==outcome){
    clearTimeout(run.end);
    run.end=null;
    run.outcome=outcome;
  }
  if(run.end||run.writing||(!outcome&&!review?.outcome)||review?.outcome===outcome)return;
  run.end=setTimeout(async()=>{
    run.end=null;
    if(!current(combat)||!isActiveGM()||outcomeOf(combat)!==outcome)return;
    run.writing=true;
    try{
      await combat.setFlag(MODULE_ID,reviewKey,{outcome,pending:!!outcome});
      renderReview();
    }catch(err){
      console.error('OtherSide | Aviso de resolução',err);
      ui.notifications.error('Falha ao mostrar o desfecho. O combate continua aberto.');
    }finally{
      run.writing=false;
      if(current(combat)&&outcomeOf(combat)!==outcome)observe();
    }
  },outcome?600:0);
}

function settle(combat,run,change,source) {
  clearTimeout(change.timer);
  run.pending.splice(run.pending.indexOf(change),1);
  const {target,delta,fallback} = change;
  const credit = (actor,field) => {
    if (actor?.type !== 'character') return;
    const row = run.totals.heroes[actor.id] ??= { dealt:0, healed:0, taken:0 };
    row.name = actor.name;
    row[field] += Math.abs(delta);
  };
  if (delta < 0) {
    credit(target,'taken');
    const attacker = source ?? fallback;
    if (attacker && key(attacker) !== key(target)) credit(attacker,'dealt');
  } else credit(source,'healed');
  const snapshot = structuredClone(run.totals);
  run.writes = run.writes.then(() => {
    if (isActiveGM() && runs.has(combat.id)) return combat.setFlag(MODULE_ID,'battleStats',snapshot);
  }).catch(err => console.error('OtherSide | Salvar destaques',err));
}

export function initBattleStats() {
  Hooks.on('canvasTearDown',removeReview);
  Hooks.on('deleteCombat',c=>{if(globalThis.document?.getElementById('osc-resolution')?.dataset.combat===c.id)removeReview();});
  for (const event of ['canvasReady','updateUser','updateCombat','createCombatant','deleteCombatant','updateCombatant','updateActor','updateToken','updateActorDelta']) Hooks.on(event,observe);
  Hooks.on('projectfu.events.resource',({resource,source,amount,renderData}) => {
    if (resource !== 'hp' || !source?.actor || !renderData || !activeCombat()) return;
    renderData.flags ??= {};
    renderData.flags[MODULE_ID] = { ...renderData.flags[MODULE_ID], hpSource:key(source.actor), sign:Math.sign(amount) };
  });
  Hooks.on('createChatMessage',msg => {
    const combat = activeCombat();
    if (!combat || !isActiveGM()) return;
    const data = msg.flags?.[MODULE_ID];
    const src = data?.hpSource ?? msg.flags?.projectfu?.Source?.actorUuid;
    if (!src || (!data && !msg.flags?.projectfu?.Damage)) return;
    observe();
    const run = runs.get(combat.id);
    const source = members(combat).find(c => key(c.actor) === src)?.actor;
    const speaker = msg.speaker;
    const change = run?.pending.find(p => Math.sign(p.delta) === (data?.sign ?? -1) &&
      (speaker?.token && p.target.token ? speaker.token === p.target.token.id : speaker?.actor === p.target.id));
    if (source && change) settle(combat,run,change,source);
  });
  observe();
}

export function highlights(combat) {
  const run = runs.get(combat.id);
  if (run) for (const change of [...run.pending]) settle(combat,run,change);
  const totals = run?.totals ?? combat.getFlag?.(MODULE_ID,'battleStats');
  const scores = Object.values(totals?.heroes ?? {});
  const rows = [];
  for (const [label,field] of [['DANO TOTAL','dealt'],['CURA REALIZADA','healed'],['LINHA DE FRENTE','taken']]) {
    const best = scores.sort((a,b) => b[field]-a[field])[0];
    if (best?.[field]) rows.push([label,{name:best.name,value:best[field]}]);
  }
  return { rows, minutes:totals ? Math.max(1,Math.round((Date.now()-totals.start)/60000)) : 0 };
}

export function forget(combat) {
  const run = runs.get(combat?.id);
  clearTimeout(run?.end);
  for (const change of run?.pending ?? []) clearTimeout(change.timer);
  runs.delete(combat?.id);
}
