// Natural Fantasy pp. 130–133. Regras opcionais, sem exigir um compêndio.
import { MODULE_ID, esc } from '../../util.mjs';
import { campActivitiesOf, gainIP } from '../../fu.mjs';

const names = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const items = h => Array.from(h.items ?? []);
const skill = (h, ...keys) => items(h).find(i=>keys.includes(names(i.name)) || keys.includes(names(i.system?.fuid)));
export const cooking = h => Number(skill(h,'culinaria','cooking','cookery')?.system?.level?.value ?? 0);
export const buffs = h => (h.getFlag?.(MODULE_ID,'camp') ?? []).map(m=>{
  const activity=catalog.find(a=>a.id===m.key);
  return activity ? {...m,desc:activity.desc} : m;
});
export const catalog = [
  ['combat','Aulas de Combate','ally','Após um teste de Precisão ou de Magia ofensiva, some 4 ao resultado.'],
  ['magic','Aulas de Magia','ally','Escolha um feitiço que conhece. O aliado pode lançá-lo com a ação Feitiço, pagando os PM e fazendo os testes de Magia necessários.'],
  ['map','Cartografia','self','Refaça um teste de viagem pelo painel do mestre. O segundo resultado é obrigatório.'],
  ['gather','Colheita','chef','1d6 · 1 — conflito fácil do nível do grupo ao fim do descanso. 2 — dois ingredientes aleatórios. 3 a 5 — três aleatórios. 6 — três à escolha do Gourmet.'],
  ['night','Corujão','self','Avance um projeto em 3 pontos.'],
  ['dream','Devaneio','self','Reduza à metade uma perda de PV, qualquer que seja a causa.'],
  ['exercise','Exercícios','self','Ao sofrer condições de uma só fonte, ignore todas as condições dessa aplicação.'],
  ['search','Exploração','any','1d6 · 1 — você recupera metade dos PV e PM previstos. 2 — o alvo recupera 2 PI. 3 a 6 — o alvo recupera 3 PI. Com 6, você também encontra 50 zênites por nível.'],
  ['forge','Forja de Acampamento','self','Repare um item danificado do grupo, crie uma arma, armadura ou escudo básico sem custo, ou destrua um equipamento do grupo por material de mesmo valor.'],
  ['massage','Massagem','ally','Reduza um gasto de PM à metade. Não vale para rituais.'],
  ['motivation','Mensagem Motivacional','ally','Dobre uma recuperação de PM.'],
  ['plan','Planejamento','ally','Some 4 ao resultado de um teste de grupo que liderou ou de um teste para examinar.'],
  ['double','Porção Dupla','ally','Dobre uma recuperação de PV.'],
  ['sleep','Sono Profundo','self','No seu turno em um conflito, faça uma ação extra de Equipamento, Impedimento ou Inventário.'],
  ['multi','Treinamento Marcial','self','Em um ataque, ganhe multi (2) ou aumente seu multi em 1.']
].map(([id,name,target,desc])=>({
  id,name,target,desc:['gather','night','search','forge'].includes(id) ? desc :
    desc+' Uma vez até o próximo descanso'+(id==='multi'?' longo.':'.')
}));

export function known(h) {
  const native = campActivitiesOf(h).map(i=>catalog.find(a=>names(a.name)===names(i.name))).filter(Boolean);
  const selected = h.getFlag?.(MODULE_ID,'campTraining') ?? [];
  const all = [...native,...catalog.filter(a=>selected.includes(a.id))];
  return [...new Map(all.map(a=>[a.id,a])).values()];
}
export function eligible(a,h,heroes) {
  return heroes.filter(t=>a.target==='self' ? t.id===h.id : a.target==='ally' ? t.id!==h.id :
    a.target==='chef' ? items(t).some(i=>i.type==='class' && [i.name,i.system?.fuid].some(v=>names(v)==='gourmet')) : true);
}
export const choices = (a,h) => {
  if(a.id==='forge') return ['Reparar','Criar','Reciclar'].map(name=>({id:name,name}));
  if(a.id==='night') return items(h).filter(i=>i.type==='project' && i.system.progress?.current < i.system.progress?.max);
  if(a.id==='magic') return items(h).filter(i=>i.type==='spell');
  return null;
};
export const tastes = {bitter:'Amargo',salty:'Salgado',sour:'Azedo',sweet:'Doce',umami:'Umami'};
const ingredient=(taste,quantity)=>({name:tastes[taste],type:'classFeature',system:{data:{type:'projectfu.ingredient',taste,quantity,cost:10}}});
const die = async () => Number((await new (globalThis.foundry?.dice?.Roll ?? globalThis.Roll)('1d6').evaluate()).total);
export async function ingredients(h,n,choose=false) {
  const keys = Object.keys(tastes);
  const stock = items(h).filter(i=>i.system?.data?.type==='projectfu.ingredient');
  const used = stock.reduce((sum,i)=>sum+Number(i.system.data.quantity),0);
  const space = Math.max(0,10+5*cooking(h)-used-Number(h.getFlag(MODULE_ID,'campFlavors')||0));
  const result = [];
  for(let i=0;i<n;i++) result.push(choose ? null : keys[(await die())-1] ?? null);
  const automatic = result.filter(Boolean).slice(0,space);
  const create = [];
  for(const taste of new Set(automatic)){
    const quantity = automatic.filter(x=>x===taste).length;
    create.push(ingredient(taste,quantity));
  }
  if(create.length) await h.createEmbeddedDocuments('Item',create);
  const pending = Math.min(space-automatic.length,result.filter(x=>!x).length);
  if(pending) await h.setFlag(MODULE_ID,'campFlavors',Number(h.getFlag(MODULE_ID,'campFlavors')||0)+pending);
  const lines=automatic.map(x=>tastes[x]);
  if(pending) lines.push(pending+' à escolha do gourmet');
  if(n>space) lines.push((n-space)+' sem espaço • resolver com o mestre');
  return lines.join(', ');
}
export async function chooseFlavor(h,taste) {
  const count=Number(h.getFlag(MODULE_ID,'campFlavors'));
  if(!Object.hasOwn(tastes,taste) || !(count>0)) return;
  const used=items(h).reduce((sum,i)=>sum+(i.system?.data?.type==='projectfu.ingredient'?Number(i.system.data.quantity):0),0);
  if(used>=10+5*cooking(h)) return ui.notifications.warn('Sem espaço para ingredientes.');
  await h.createEmbeddedDocuments('Item',[ingredient(taste,1)]);
  return h.setFlag(MODULE_ID,'campFlavors',count-1);
}
export function snapshot(heroes) {
  return Object.fromEntries(heroes.map(h=>[h.id,Object.fromEntries(['hp','mp'].map(k=>[k,h.system.resources[k].value]))]));
}
export async function resolveActivity(a,h,t,option,before) {
  const detail = option ? ' · '+option.name : '';
  if(a.id==='night'){
    const {current,max}=option.system.progress;
    const value=Math.min(current+3,max);
    await option.update({'system.progress.current':value});
    return option.name+' · '+value+'/'+max;
  }
  if(a.id==='forge') return ({
    Reparar:'Repare um item danificado do grupo.',
    Criar:'Crie uma arma, armadura ou escudo básico sem custo (Livro Básico, pp. 130–133).',
    Reciclar:'Destrua um equipamento do grupo e obtenha material de valor igual ao custo dele (Natural Fantasy, p. 74).'
  })[option.id];
  if(a.id==='search' || a.id==='gather'){
    const d=await die();
    const prefix='1d6 → '+d+' · ';
    if(a.id==='gather') return prefix+(d===1?'Ao encerrar, conflito fácil do nível do grupo. O mestre escolhe a ameaça.':await ingredients(t,d===2?2:3,d===6));
    if(d===1){
      if(!before) return prefix+'Ajuste com o mestre a recuperação de PV e PM à metade.';
      const update={};
      for(const k of ['hp','mp']){
        const r=h.system.resources[k];
        update['system.resources.'+k+'.value']=Math.max(0,r.value-Math.ceil(Math.max(0,r.max-before[k])/2));
      }
      await h.update(update);
      return prefix+'Recuperação de PV e PM reduzida à metade para '+h.name;
    }
    const amount=await gainIP(t,d===2?2:3);
    const z=d===6 ? 50*Number(h.system.level.value) : 0;
    if(z) await h.update({'system.resources.zenit.value':Number(h.system.resources.zenit.value)+z});
    return prefix+'+'+amount+' PI para '+t.name+(z?' · +'+z+' z para '+h.name:'');
  }
  const marker={id:foundry.utils.randomID(),key:a.id,from:h.name,name:a.name+detail,desc:a.desc};
  await t.setFlag(MODULE_ID,'camp',[...buffs(t),marker]);
  return (option?option.name+' · ':'')+a.desc;
}

export function preview(a){
  return `<small>${({self:'Pessoal',ally:'Um aliado',any:'Você ou um aliado',chef:'Gourmet'})[a.target]}</small><strong>${esc(a.name)}</strong><p>${esc(a.desc)}</p>`;
}

export function activityPanel(h,heroes,state) {
  const pick=state.picks[h.id]?.act;
  if(pick) return '<div class="camp-done">✓ '+esc(pick)+'</div>';
  const acts=known(h);
  const options=list=>list.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  const limit=Math.max(0,2-acts.length);
  const available=catalog.filter(a=>!acts.includes(a));
  const setup=limit ? `<details class="camp-setup" ${acts.length?'':'open'}><summary>Repertório <span data-count>${acts.length} / 2</span></summary>
    <div class="camp-library" data-base="${acts.length}">
      <div class="camp-grid">${available.map(a=>`<label><input type="checkbox" value="${a.id}" name="training">${a.name}</label>`).join('')}</div>
      <aside aria-live="polite"><div class="camp-preview">${preview(available[0])}</div>
        <div class="camp-chosen">Escolha ${limit===2?'duas atividades':'mais uma atividade'}.</div>
        <button data-il="train" data-actor="${h.id}" disabled>Confirmar</button>
      </aside>
    </div></details>`:'';
  const cards=acts.map(a=>{
    const targets=eligible(a,h,heroes);
    const opts=choices(a,h);
    return `<details class="camp-choice" data-activity="${esc(a.id)}"><summary>${esc(a.name)} <small>${({self:'Você',ally:'Aliado',any:'Você ou um aliado',chef:'Gourmet'})[a.target]}</small></summary>
      <p>${esc(a.desc)}</p>
      ${a.target==='self'?'':`<select name="target" aria-label="Beneficiário">${options(targets)||'<option>Sem alvo válido</option>'}</select>`}
      ${opts?`<select name="option" aria-label="Escolha da atividade">${options(opts)||'<option>Sem opção na ficha</option>'}</select>`:''}
      <button data-il="act" data-actor="${h.id}" ${!state.rested||!targets.length||opts?.length===0?'disabled':''}>${state.rested?(['search','gather'].includes(a.id)?'Rolar 1d6':'Realizar atividade'):'Aguarde o descanso'}</button></details>`;
  }).join('');
  return `<div class="camp-panel"><strong>Atividades</strong>${cards}${setup}</div>`;
}
