// Copia para este módulo os dados que o OtherSide Combat V2 gravou no mesmo mundo. Ler a origem crua permite deixá-lo desativado.
import { Janela } from '../features/leque/janela.mjs';
import { MODULE_ID, esc } from '../util.mjs';
import { isActiveGM } from './bus.mjs';

export const SOURCE = 'otherside-combat-v2';
/** tableLayout fica de fora: este módulo abre no Leque e a V2 não conhece essa opção. */
const transient = new Set(['tableLayout', 'staging', 'interlude', 'exploreReturn', 'restPending', 'layoutMigrated', 'gmPersonal', 'combatLayout']);
const list = collection => Array.from(collection?.values?.() ?? collection ?? []);
const flags = doc => doc?._source?.flags ?? doc?.flags ?? {};
const copy = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const keyOf = obj => JSON.stringify(obj, (_k, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const same = (a,b) => keyOf(a) === keyOf(b);

function stored(scope, namespace, key, type) {
  const storage = game.settings.storage.get(scope);
  if (!storage) throw Error('Armazenamento indisponível · ' + scope);
  const id = namespace + '.' + key;
  let raw;
  if (scope === 'client') raw = storage.getItem?.(id) ?? storage[id] ?? storage.get?.(id);
  else {
    const record = storage.getSetting?.(id) ?? storage.get?.(id) ?? list(storage).find(s => s.key === id);
    raw = record?._source?.value ?? record?.value;
  }
  if (raw == null) return undefined;
  if (typeof raw !== 'string') return raw;
  if (type === String && !raw.startsWith('"')) return raw;
  return JSON.parse(raw);
}

function valid(v, spec) {
  const type = spec.type;
  if(type === Number) return Number.isFinite(v) && (!spec.range || (v>=spec.range.min && v<=spec.range.max));
  if(type === Object) return !!v && typeof v==='object' && !Array.isArray(v);
  if(type === Array) return Array.isArray(v);
  if(type === Boolean) return typeof v==='boolean';
  return type === String && typeof v==='string' &&
    (!spec.choices || typeof spec.choices==='function' || Object.hasOwn(spec.choices,v));
}

function* documents(){
  for (const scene of list(game.scenes)) {
    yield scene;
    yield* list(scene.tokens);
    yield* list(scene.levels);
  }
  for (const actor of list(game.actors)) {
    yield actor;
    yield* list(actor.effects);
    for (const item of list(actor.items)) {
      yield item;
      yield* list(item.effects);
    }
  }
  for(const item of list(game.items)){
    yield item;
    yield* list(item.effects);
  }
  yield* list(game.journal);
}

function assertChannel() {
  if(game.modules.get(SOURCE)?.active)
    throw Error('Desative o OtherSide Combat V2 e recarregue o mundo antes de migrar.');
}

export function inventory() {
  assertChannel();
  const world = game.user.isGM && isActiveGM();
  const rows = [], blocks = [];
  function add(label, value, current, write, read, reason = '') {
    const state = reason ? 'revisar' : current === undefined ? 'copiar' : same(current,value) ? 'igual' : 'preservar';
    rows.push({label, value:copy(value), current:copy(current), state, reason, read, write});
  }
  const specs = game.settings.settings;
  for (const [id,spec] of specs.entries()) {
    if (!id.startsWith(MODULE_ID+'.')) continue;
    const key = id.slice(MODULE_ID.length+1), scope=spec.scope;
    if (scope !== 'client' && !(world && scope==='world')) continue;
    const label=(scope==='client'?'Neste navegador':'Mundo')+' · '+key;
    const read = ns => stored(scope, ns, key, spec.type);
    try {
      const from=read(SOURCE), to=read(MODULE_ID);
      if(world && [from,to].some(v=>key==='staging' && v?.scene || key==='interlude' && v?.on || key==='exploreReturn' && v?.scene || key==='restPending' && v?.kind || key==='sessionPoints' && v?.award))
        blocks.push('Conclua as operações pendentes antes da transferência. Confira '+key+'.');
      if(from===undefined || transient.has(key)) continue;
      add(label, from, to, v => game.settings.set(MODULE_ID,key,v), read,
        valid(from,spec)?'':'Valor incompatível com a configuração atual.');
    } catch(err) { blocks.push(label+' · '+err.message); }
  }
  if(world){
    if(list(game.combats).some(c=>c.started)) blocks.push('Encerre o combate antes de migrar.');
    const journals = list(game.journal);
    for(const doc of documents()){
      const source = flags(doc)[SOURCE] ?? {};
      const label = (doc.name || doc.documentName)+' · '+doc.uuid;
      const conflict = source.mapScene && journals.some(j=>j!==doc &&
        [flags(j)[MODULE_ID]?.mapScene,flags(j)[SOURCE]?.mapScene].includes(source.mapScene));
      for (const [key,value] of Object.entries(source)){
        if(!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(key)) {blocks.push(label+' · chave inválida');continue;}
        const read=ns=>flags(doc)[ns]?.[key];
        const reason = conflict ? 'Há outro diário para o mesmo mapa.' :
          source.mapScene && !game.scenes.get(source.mapScene) ? 'Cena do diário ausente.' :
          source.mapScene && flags(doc)[MODULE_ID]?.mapScene && flags(doc)[MODULE_ID].mapScene!==source.mapScene ?
            'Este diário está vinculado a outro mapa.' : '';
        add(label+' · '+key,value,read(MODULE_ID),v=>doc.setFlag(MODULE_ID,key,v),read,reason);
      }
      // A cena gerada pela V2 aponta para um PNG que deixa de existir ao desinstalar o pacote.
      const src = doc.background?.src;
      for(const kind of ['arena','camp']){
        if(src!=='modules/'+SOURCE+'/styles/'+kind+'.png')continue;
        const dest='modules/'+MODULE_ID+'/styles/'+kind+'.png';
        rows.push({label:label+' · fundo interno', state:'copiar',current:src,value:dest,
          read:ns=>ns===SOURCE?dest:doc.background.src,write:v=>doc.update({'background.src':v})});
      }
    }
  }
  return {world, worldId:game.world.id, user:game.user.id, rows, blocks};
}

let running=false;
export async function transfer(plan){
  if(running) throw Error('Já existe uma migração em andamento.');
  running=true;
  try {
    const fresh=inventory();
    if(fresh.blocks.length)throw Error(fresh.blocks.join(' '));
    if(!same(plan,fresh))throw Error('O inventário mudou. Abra a revisão novamente.');
    let count=0;
    for(const row of fresh.rows){
      if(row.state!=='copiar') continue;
      assertChannel();
      if(fresh.world && !isActiveGM()) throw Error('O mestre responsável mudou.');
      if(!same(row.current,row.read(MODULE_ID)) || !same(row.value,row.read(SOURCE)))
        throw Error('Valor alterado durante a revisão · '+row.label);
      await row.write(copy(row.value));
      if(!same(row.read(MODULE_ID),row.value))throw Error('Gravação não confirmada · '+row.label);
      count++;
    }
    return count;
  } finally { running=false; }
}

function download(plan){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:'application/json'}));
  link.download='OtherSide-inventario-'+plan.worldId+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}

export function migrationDialog(plan){
  const {world,blocks,rows}=plan;
  const groups=['copiar','preservar','revisar','igual'].map(k=>rows.filter(r=>r.state===k));
  const labels=['Copiar','Manter o que já está aqui','Revisar manualmente','Já iguais'];
  const info=groups.map((group,i)=>group.length?`<details><summary>${labels[i]} · ${group.length}</summary>${group.map(r=>
    `<div>${esc(r.label)} ${esc(r.reason)}${i===1?`<details><summary>Comparar</summary><strong>Este módulo</strong><pre>${esc(JSON.stringify(r.current,null,2))}</pre><strong>V2</strong><pre>${esc(JSON.stringify(r.value,null,2))}</pre></details>`:''}</div>`).join('')}</details>`:'').join('');
  return {
    window:{title:'OtherSide · Trazer dados da V2'},position:{width:620},rejectClose:false,
    content:`<section style="max-height:54vh;overflow:auto;overflow-wrap:anywhere">
      <h3>${world?'Mundo e navegador atual':'Preferências deste navegador'}</h3>
      <p>Somente dados ausentes serão copiados. Conflitos ficam como estão. O fundo interno das arenas e acampamentos passa a usar este módulo.</p>
      <p>Teste em uma cópia do mundo. O inventário pode conter dados privados e não substitui o backup do Foundry.</p>
      ${blocks.map(b=>'<p><b>'+esc(b)+'</b></p>').join('')}
      ${info||'<p>Nenhum dado da V2 encontrado neste escopo.</p>'}</section>`,
    buttons:[
      ...(groups[0].length && !blocks.length?[{action:'copy',label:'Copiar '+groups[0].length,callback:()=> 'copy'}]:[]),
      {action:'export',label:'Baixar inventário',callback:()=> 'export'},
      {action:'close',label:'Fechar',default:true}
    ]
  };
}

export async function openMigration(){
  try{
    const plan=inventory();
    const result=await Janela.wait(migrationDialog(plan));
    if(result==='export')return download(plan);
    if(result!=='copy')return;
    if(!await Janela.confirm({window:{title:'Confirmar migração'},content:'<p>Confirme que tem um backup do mundo. Os dados da V2 continuam guardados. Recarregue a mesa após a transferência.</p>',defaultYes:false}))return;
    const count=await transfer(plan);
    ui.notifications.info('OtherSide · '+count+' registros copiados e conferidos. Recarregue o mundo.');
  }catch(err){
    ui.notifications.error('Migração interrompida · '+err.message+' Reabra a revisão para conferir o que foi copiado.');
  }
}

export function registerMigration(){
  class MigrationMenu extends foundry.applications.api.ApplicationV2 {
    render(){return openMigration();}
  }
  game.settings.registerMenu(MODULE_ID,'migration',{
    name:'Trazer dados da V2',label:'Revisar e copiar',hint:'O mestre ativo também revisa o mundo. Cada jogador recupera suas preferências no próprio navegador.',
    icon:'fa-solid fa-box-archive',type:MigrationMenu,restricted:false
  });
}
