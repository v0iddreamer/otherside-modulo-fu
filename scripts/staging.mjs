import { applyLeque } from './features/leque/layout.mjs';
import { Mover } from './features/leque/mover.mjs';
import { recoverPreparation, confirmEncounter, cancelEncounter, requireHost, changingEncounter } from './features/encounters/session.mjs';
import { beginInitiative, decidedFor, rollsInitiative } from './features/combat/initiative.mjs';
import { openRoster } from './features/forge/roster.mjs';
import { openForge } from './features/forge/ui.mjs';
import { MODULE_ID, setting, esc, streamOn, forgeOn, route } from './util.mjs';
import { wrap } from './core/patches.mjs';
import { foesOf } from './fu.mjs';
import { formation, explorationMap, resized } from './scenes.mjs';
import { floorOptions } from './battle-floor.mjs';
import { BattleBg, pickBattleBg } from './battle-bg.mjs';

const save = state => game.settings.set(MODULE_ID,'staging',state);
export const preparing = () => setting('enabled') !== false && setting('prepareBattle') === true;
export const curtain = scene => save(scene ? {scene:scene.id} : {});
const tokensOf = c => [...new Set(foesOf(c).map(x=>x.token).filter(Boolean))];

export async function arrange(c, face=true) {
  const scene=c.scene ?? canvas.scene;
  if(scene.id!==canvas.scene.id) throw Error('Abra a cena do encontro.');
  const tokens=tokensOf(c);
  const size=canvas.grid.size;
  const footprint=size*Math.max(1,...tokens.map(t=>Math.max(t.width,t.height)));
  const floor=floorOptions(scene.getFlag(MODULE_ID,'battleFloor'));
  if(floor.mode==='off') Object.assign(floor,{mode:'stage',height:40});
  const updates=tokens.map((t,i)=>({
    _id:t.id,...formation(canvas.dimensions.sceneRect,i,tokens.length,size,t,footprint,floor),
    ...(face ? {rotation:0,lockRotation:true,'texture.scaleY':Math.abs(t.texture.scaleY||1),'texture.scaleX':-Math.abs(t.texture.scaleX||1)} : {})
  }));
  if(updates.length) await scene.updateEmbeddedDocuments('Token',updates,{animate:false});
}

const sizeText=t=>String(Math.max(t.width||1,t.height||1)).replace('.',',');
// cliques seguidos no tamanho entram em fila: cada passo parte do anterior
let sizing=Promise.resolve();
function resize(combat,id,step){
  sizing=sizing.then(async()=>{
    requireHost();
    const t=tokensOf(combat).find(t=>t.id===id);
    const change=t && resized(t,step,(t.parent??canvas.scene).grid?.size??canvas.grid.size);
    if(change) await t.update(change,{animate:false});
  }).catch(err=>ui.notifications.error(err.message));
}

let original, args=[], busy=false, folded=false;
export function renderPreparation(){
  const state=setting('staging') || {};
  document.getElementById('osc-prep')?.remove();
  // no teste de Iniciativa a arena já aparece para todos
  const waiting=!!state.scene && !state.open;
  document.body.classList.toggle('osc-preparando',waiting);
  if(!waiting) return;
  const panel=document.createElement('section');
  panel.id='osc-prep';
  // a mesma escala da HUD, também numa janela pequena
  if(applyLeque(panel)){
    const k=Math.min(innerWidth/1920,innerHeight/1000);
    const side=document.getElementById('sidebar')?.getBoundingClientRect();
    const free=side?.width && side.left>innerWidth*.4 ? side.left : innerWidth;
    panel.style.setProperty('--lq-janela',k.toFixed(3));
    panel.style.setProperty('--lq-meio',(free/2/k).toFixed(0)+'px');
    panel.style.setProperty('--lq-livre',(free/k-40).toFixed(0)+'px');
  }
  const combat=game.combats.get(state.combat);
  if(!game.user.isGM || streamOn()){
    panel.className='waiting';
    panel.innerHTML='<span>OTHERSIDE</span><strong>Preparando o encontro</strong><i></i><small>Aguarde o mestre liberar a batalha</small>';
  } else {
    const pending=setting('exploreReturn');
    const owned=!!pending?.attempt && state.attempt===pending.attempt;
    const tokens=tokensOf(combat);
    const cards=tokens.map(t=>{
      const name=esc(t.name);
      return `<article data-foe="${esc(t.id)}"><img src="${esc(route(t.texture?.src||t.actor?.img||''))}" alt=""><b title="${name}">${name}</b>
        <div class="lq-prep-tam"><button data-size="-1" title="Diminuir na arena" aria-label="Diminuir ${name}">−</button><span>Tamanho <output>${sizeText(t)}</output></span><button data-size="1" title="Aumentar na arena" aria-label="Aumentar ${name}">+</button></div>
        <button data-flip="${esc(t.id)}" title="Virar para o outro lado">↔ Virar</button></article>`;
    }).join('');
    const leave=`<button data-do="cancel">${owned?"Cancelar e voltar":"Encerrar espera"}</button>`;
    const absent=state.interrupted ? '<small>Preparação interrompida. Volte ao mapa e tente novamente.</small>' : '<small>Carregando a arena…</small>';
    panel.innerHTML=combat&&explorationMap(combat.scene)?`<strong>ENCONTRO NO MAPA</strong><small>Abra uma arena com os participantes selecionados. O registro antigo será preservado.</small><button data-do="roster">Abrir na arena</button><button data-do="cancel">Encerrar espera</button>`
      : combat ? `<header><strong>Preparar combate</strong><button data-do="fold" aria-expanded="${!folded}">${folded?'Abrir':'Recolher'}</button></header>
      <div class="lq-prep"><nav><button data-do="roster">Adicionar criaturas</button><button data-do="arrange">Organizar</button><button data-do="bg">Cenário e chão</button>${forgeOn()?'<button data-do="forge">Criar monstro</button>':''}</nav>
      <div class="lq-prep-lista">${cards||'<small>Nenhuma criatura ainda.</small>'}</div>
      <small>Recolha este painel para ver a arena, arrastar as criaturas e acertar o tamanho.</small></div>
      <footer>${leave}<button data-do="release">Liberar combate</button></footer>`
      : `<strong>Preparar combate</strong>${absent}${leave}`;
    panel.classList.toggle('lq-recolhido',!!combat&&folded);
    panel.onclick=async ev=>{
      const b=ev.target.closest('button');
      if(!b) return;
      if(b.dataset.size) return resize(combat,b.closest('[data-foe]').dataset.foe,Number(b.dataset.size));
      if(busy) return ui.notifications.info('Ainda terminando o passo anterior.');
      if(b.dataset.do==='fold'){folded=!folded;renderPreparation();return;}
      busy=true;
      try{
        requireHost();
        if(changingEncounter())throw Error('A arena ainda está sendo montada. Tente de novo em instantes.');
        if(state.combat!==setting('staging')?.combat || state.attempt!==setting('staging')?.attempt)return renderPreparation();
        const action=b.dataset.do;
        if(action==='roster'||(action==='release'&&explorationMap(combat.scene)))await openRoster(null,combat);
        else if(action==='forge') await openForge();
        else if(action==='cancel'){
          if(owned){
            const {Explore}=await import('./explore.mjs');
            await cancelEncounter(Explore,pending);
          }else await curtain(null);
        }
        else if(action==='release'){
          if(canvas.scene?.id!==state.scene)throw Error('Abra a arena antes de liberar o combate.');
          // o sistema pode perguntar qual lado começa: o painel sai da frente da pergunta
          if(!combat.started && rollsInitiative(combat))return await beginInitiative(combat);
          if(!combat.started){
            panel.hidden=true;
            try{await original.apply(combat,args);}
            finally{panel.hidden=false;}
          }
          if(combat.started)await confirmEncounter(combat);
          if(combat.started) await curtain(null);
          else ui.notifications.warn('O combate não começou. Escolha qual lado começa e confira se há heróis e criaturas.');
        } else if(action==='bg'){
          if(await pickBattleBg(combat.scene ?? canvas.scene)) await arrange(combat,false);
        } else if(action==='arrange') await arrange(combat,false);
        else if(b.dataset.flip){
          const t=tokensOf(combat).find(t=>t.id===b.dataset.flip);
          if(t) await t.update({'texture.scaleX':-(t.texture.scaleX||1)});
        }
      }catch(err){ui.notifications.error(err.message);}
      finally{busy=false;}
    };
  }
  document.body.append(panel);
  Mover.apply();
}

export function initStaging(){
  Hooks.on(MODULE_ID+'.staging',()=>{renderPreparation();BattleBg.sync();});
  Hooks.on('canvasReady',renderPreparation);
  for(const event of ['createCombatant','deleteCombatant','updateCombatant'])
    Hooks.on(event,()=>{if(game.user.isGM && setting('staging')?.combat)renderPreparation();});
  // o tamanho também muda pela janela do token: só o número é trocado, sem redesenhar o painel
  Hooks.on('updateToken',t=>{
    const out=document.querySelector(`#osc-prep [data-foe="${CSS.escape(t.id)}"] output`);
    if(out)out.textContent=sizeText(t);
  });
  Hooks.on('deleteCombat',c=>{
    if(!game.user.isGM || c.id!==setting('staging')?.combat)return;
    if(!setting('staging')?.attempt)curtain(null);
    else if(!changingEncounter())recoverPreparation().catch(err=>ui.notifications.error(err.message));
  });
  wrap('prepareBattle',CONFIG.Combat.documentClass.prototype,'startCombat',start=>{
    original=start;
    return async function(...params){
      if(decidedFor(this)) return start.apply(this,params);
      if(game.user.isGM && !this.started && setting('enabled')!==false && explorationMap(this.scene??canvas.scene)){
        await openRoster(null,this);
        return this;
      }
      if(!game.user.isGM || this.started) return start.apply(this,params);
      if(!preparing()){
        if(!rollsInitiative(this)) return start.apply(this,params);
        await beginInitiative(this);
        return this;
      }
      requireHost();
      const pending=setting('staging')?.combat;
      if(pending){
        if(pending!==this.id) ui.notifications.warn('Encerre a preparação anterior primeiro.');
        return this;
      }
      args=params;
      await save({scene:(this.scene ?? canvas.scene).id,combat:this.id,attempt:this.getFlag?.(MODULE_ID,'attempt')??null});
      await arrange(this);
      return this;
    };
  });
  renderPreparation();
  recoverPreparation().catch(err=>ui.notifications.error('Preparação pendente · '+err.message));
}
