import { requireHost, opponents } from '../encounters/session.mjs';
import { MODULE_ID, esc, setting } from '../../util.mjs';
import { Encounters } from '../encounters/encounter.mjs';
import { AZURE_HABITATS } from '../encounters/habitats.mjs';
import { HAZARD_STATUS, foesOf, NPC_INDEX_FIELDS, npcProfile, RANK_PT } from '../../fu.mjs';
import { explorationMap, spawnEnemies } from '../../scenes.mjs';

let busy = false;
const forged = (a) => a.type === 'npc' && !!a.getFlag?.(MODULE_ID, 'forge');
const party = (c) =>
  Array.from(c?.combatants ?? [])
    .map((x) => x.actor)
    .filter((a) => a?.type === 'character');
function current() {
  const id = setting('staging')?.combat;
  const combat = (id && game.combats.get(id)) || game.combat;
  return combat?.scene?.id === canvas.scene?.id ? combat : null;
}
export async function addOpponents(combat, actors, summoned=false) {
  if (!game.user.isGM || !combat?.scene || !actors.length || actors.some((a) => a?.type !== 'npc'))
    throw Error('Selecione criaturas válidas.');
  requireHost();
  const scene = combat.scene;
  const tokens = await spawnEnemies(scene, actors, true, foesOf(combat).length, combat.getFlag?.(MODULE_ID,'attempt'));
  try {
    if (canvas.scene?.id !== scene.id || !game.combats.get(combat.id))
      throw Error('O encontro mudou. Abra a seleção novamente.');
    if(summoned)for(const t of tokens){
      const actor=t.actor;
      await actor.update({'system.resources.mp.value':actor.system.resources.mp.max});
      for(const id of Object.keys(HAZARD_STATUS))if(actor.statuses?.has(id))await actor.toggleStatusEffect(id,{active:false});
    }
    const created=await combat.createEmbeddedDocuments(
      'Combatant',
      tokens.map((t) => ({ tokenId: t.id, actorId: t.actorId, sceneId: scene.id, hidden: false })),
    );
    if(Array.isArray(created) && created.length!==tokens.length){
      if(created.length)await combat.deleteEmbeddedDocuments('Combatant',created.map(c=>c.id));
      throw Error('O rastreador recusou parte dos reforços.');
    }
  } catch (err) {
    await scene.deleteEmbeddedDocuments(
      'Token',
      tokens.map((t) => t.id),
    );
    throw err;
  }
  if (!combat.started) {
    const { arrange } = await import('../../staging.mjs');
    await arrange(combat, false);
  }
}
export function rosterHtml(heroes, creatures, selected, counts, adding) {
  const heroRows = heroes
    .map(
      (a) =>
        `<label><input type="checkbox" name="hero" value="${esc(a.id)}" ${selected.has(a.id) ? 'checked' : ''}>${esc(a.name)}</label>`,
    )
    .join('');
  const npcRows=creatures.map(a=>{
    const prof=npcProfile(a);
    const recipe=a.getFlag?.(MODULE_ID,'forge')?.draft;
    const origin=a.azure?'Azure':forged(a)?'Forja':'Mundo';
    const tags=[a.tags,recipe?.theme,recipe?.place].filter(Boolean).join(' ');
    return `<label data-origin="${origin}" data-tags="${esc(tags)}"><span>${esc(a.name)}
      <small>${origin} · NV ${prof.level} · ${RANK_PT[prof.rank]??'Especial'}</small></span>
      <input type="number" name="copies" data-weight="${prof.soldiers}" data-id="${esc(a.id)}" min="0" step="1" value="${counts.get(a.id)??0}"></label>`;
  }).join('');
  return `<div class="os-roster">${adding?'':'<h3>Heróis</h3><div>'+heroRows+'</div>'}
    <h3>Criaturas · quantidade</h3>
    <fieldset><input type="search" placeholder="Nome, nível ou ambiente" aria-label="Pesquisar criaturas">
      <select aria-label="Origem" name="source"><option>Todas</option><option>Forja</option><option>Mundo</option>${creatures.some(a=>a.azure)?'<option>Azure</option>':''}<option>Selecionadas</option></select></fieldset>
    <div>${npcRows||'Crie uma ficha na Forja para adicioná-la aqui.'}</div>
    <output aria-live="polite"></output>
    <p>${adding?'Cada cópia entra no encontro atual com PV próprios.':'A arena é separada. A referência para um encontro normal é de um soldado por herói, sem aliados extras.'} ${creatures.some(a=>a.azure)?'As fichas Azure escolhidas serão importadas ao confirmar.':''}</p></div>`;
}
function filters(ev,dlg){
  const root=(dlg?.element??ev?.target?.element)?.querySelector('.os-roster');
  if(!root)return;
  const norm=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const refresh=()=>{
    const query=norm(root.querySelector('input[type=search]').value);
    const source=root.querySelector('[name=source]').value;
    let count=0, visible=0, weight=0;
    for(const row of root.querySelectorAll('[data-origin]')){
      const input=row.querySelector('input');
      const n=Math.max(0,input.valueAsNumber||0);
      const show=source==='Todas'||source===row.dataset.origin||(source==='Selecionadas'&&n>0);
      row.hidden=!show||!norm(row.textContent+' '+row.dataset.tags).includes(query);
      if(!row.hidden)visible++;
      count+=n;
      weight+=n*Number(input.dataset.weight);
    }
    const heroes=root.querySelectorAll('[name=hero]:checked').length;
    root.querySelector('output').textContent='Visíveis '+visible+' · Escolhidas '+count+' · Soldados '+weight+(heroes?' / PJ '+heroes:'');
  };
  root.addEventListener('input',refresh);
  refresh();
}
async function catalogue(){
  const creatures=game.actors.filter(a=>a.type==='npc');
  const pack=game.modules?.get && Encounters.azurePack();
  if(pack){
    try{
      const index=await pack.getIndex({fields:NPC_INDEX_FIELDS});
      for(const e of index){
        if(e.type!=='npc')continue;
        const uuid=e.uuid??`Compendium.${pack.collection}.Actor.${e._id}`;
        creatures.push({id:uuid,uuid,name:e.name,system:e.system,azure:true,tags:AZURE_HABITATS[e._id]?.[0]});
      }
    }catch(err){ui.notifications.warn('Índice Azure indisponível · '+err.message);}
  }
  return creatures.sort((a,b)=>Number(forged(b))-Number(forged(a))||a.name.localeCompare(b.name,'pt-BR'));
}
export async function openRoster(preselect = null, source = null) {
  if (!game.user.isGM || busy) return;
  const scene = canvas?.scene;
  if (!scene) return ui.notifications.warn('Abra uma cena antes.');
  busy = true;
  try {
    requireHost();
    const combat = source || current();
    if (combat && combat.scene?.id !== scene.id) throw Error('Abra a cena do encontro.');
    const map = explorationMap(scene);
    if (map && combat?.started) throw Error('Encerre o combate que está em andamento no mapa antes de preparar a arena.');
    const adding = !!combat && !map;
    const { Explore } = await import('../../explore.mjs');
    const selected = new Set((combat ? party(combat) : Explore.heroes()).map((a) => a.id));
    const heroes = game.actors.filter((a) => a.type === 'character');
    if (!selected.size) for (const a of heroes) if (a.hasPlayerOwner) selected.add(a.id);
    const counts = new Map();
    if (map && combat)
      for (const c of foesOf(combat)) {
        const id = c.actor.id;
        counts.set(id, (counts.get(id) || 0) + 1);
      }
    if (preselect) counts.set(preselect.id, Math.max(1, counts.get(preselect.id) || 0));
    const creatures=await catalogue();
    const options=new Map(creatures.map(a=>[a.id,a]));
    if (canvas.scene?.id!==scene.id)throw Error('A cena mudou. Reabra a seleção.');
    const choice = await foundry.applications.api.DialogV2.wait({
      window: { title: adding ? 'Adicionar criaturas' : 'Preparar combate' },
      position: { width: 540 },
      render: filters,
      rejectClose: false,
      content: rosterHtml(heroes, creatures, selected, counts, adding),
      buttons: [
        {
          action: 'ok',
          label: adding ? 'Adicionar ao combate' : 'Abrir arena',
          default: true,
          callback: (_, b) => ({
            heroes: [...b.form.querySelectorAll('[name=hero]:checked')].map((i) => i.value),
            copies: [...b.form.querySelectorAll('[name=copies]')].map((i) => [i.dataset.id, i.valueAsNumber]),
          }),
        },
        { action: 'cancel', label: 'Cancelar' },
      ],
    });
    if (!choice?.copies) return;
    if (canvas.scene?.id !== scene.id || (!source && current()?.id !== combat?.id))
      throw Error('O encontro mudou. Abra a seleção novamente.');
    const actors = [];
    for (const [id, n] of choice.copies) {
      if (!Number.isSafeInteger(n) || n < 0) throw Error('Use uma quantidade inteira não negativa por ficha.');
      if (!n) continue;
      const picked=options.get(id);
      const a=picked?.azure ? picked : game.actors.get(id);
      if (!picked || (!a?.azure && a?.type !== 'npc')) throw Error('Uma ficha saiu da biblioteca. Abra a seleção novamente.');
      for (let i = 0; i < n; i++) actors.push(a);
    }
    if (adding) {
      if (!actors.length) throw Error('Indique a quantidade de criaturas.');
      const resolved=actors.some(a=>a.azure) ? await opponents(actors.map(a=>a.uuid)) : actors;
      await addOpponents(combat, resolved);
      ui.notifications.info('Criaturas adicionadas · ' + actors.length);
      return true;
    }
    const chosen = heroes.filter((a) => choice.heroes.includes(a.id));
    if (!chosen.length && !actors.length) throw Error('Escolha pelo menos um participante.');
    const state = setting('staging');
    if (state?.scene && state.combat !== combat?.id)
      throw Error('Conclua a preparação em andamento antes de abrir outra arena.');
    const k = map ? Explore.partyHex() : null;
    await Explore._startCombat({
      heroes: chosen, actors: actors.map(a=>a.uuid), generated: !!actors.length,
      place: map ? Explore.terrainOf(k) : 'manual', night: map && Explore.clock().per>=2,
      replaceStage:map ? combat?.id : null,
    },null,k);
    return true;
  } catch (e) {
    ui.notifications.error('Encontro · ' + e.message);
    return false;
  } finally {
    busy = false;
  }
}
