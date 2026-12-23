import { MODULE_ID,esc,route } from '../../util.mjs';
import { configure,library,picker,preferences,sources } from './collections.mjs';
import { matches } from './visual-profile.mjs';
import { profiles } from './catalog.mjs';

const options=(items,current='')=>Object.entries(items).map(([k,v])=>`<option value="${esc(k)}" ${k===current?'selected':''}>${esc(v)}</option>`).join('');
const button=(action,label)=>`<button type="button" data-visual="${action}">${label}</button>`;
const credits='<small>Artes de <a href="https://www.akashics.moe/" target="_blank" rel="noopener">Ækashics</a> · <a href="https://tylerjwarren.itch.io/" target="_blank" rel="noopener">Tyler Warren</a> · CC0 por RL Tiles e colaboradores de Dungeon Crawl Stone Soup</small>';
const modes={prefer:'Preferir o tema',strict:'Restrita ao tema',free:'Livre · ignorar tema'};
export function registerVisual(){
  game.settings.register(MODULE_ID,'visualLibrary',{scope:'world',config:false,type:Object,default:{}});
  class VisualMenu extends foundry.applications.api.ApplicationV2 {
    render(){return manage();}
  }
  game.settings.registerMenu(MODULE_ID,'collections',{name:'Forja · Biblioteca visual',label:'Gerenciar coleções',
    hint:'Pastas de arte, créditos e filtros do Oráculo.',icon:'fa-solid fa-images',type:VisualMenu,restricted:true});
}

export function manage(){
  if(!game.user.isGM)return;
  const cfg=preferences();
  const path=(key,title)=>`<label>${title}</label><div class="osv-row"><input data-path="${key}" aria-label="${title}" value="${esc(cfg[key])}">${button(key,'Escolher')}</div>`;
  let saved=false;
  return foundry.applications.api.DialogV2.wait({
    window:{title:'OtherSide · Coleções da Forja'},position:{width:540},rejectClose:false,
    content:`<div class="osv">
      ${path('root','Pasta dentro de Data')}
      <small>Use a pasta que contém Azure, Aekashics Librarium Static Battlers e Tyler Favorites Pack. O módulo Azure ativo também fornece arte.</small>
      ${path('customPath','Artes particulares · opcional')}
      <div class="osv-choices">${Object.entries(sources).map(([id,name])=>`<label><input type="checkbox" data-source="${id}" ${cfg[id]?'checked':''}>${name}</label>`).join('')}</div>
      <label>Sugestões do Oráculo<select data-mode>${options(modes,cfg.mode)}</select></label>
      <small>O filtro usa os nomes dos arquivos e o ambiente do rascunho. A busca manual permite outras escolhas.</small>
      ${button('read','Salvar e conferir pastas')}<div role="status"></div>${credits}</div>`,
    buttons:[{action:'close',label:'Fechar'}],
    render:(ev,dlg)=>{
      const root=(dlg??ev.target).element.querySelector('.osv');
      const field=k=>root.querySelector('[data-path="'+k+'"]');
      const status=root.querySelector('[role=status]');
      function counts({entries,warnings}){
        const lines=Object.entries(sources).filter(([key])=>root.querySelector('[data-source="'+key+'"]').checked)
          .map(([key,name])=>name+' · '+entries.filter(e=>e.source===key).length);
        status.textContent=[entries.length+' opções na galeria',...lines,...warnings.slice(0,3)].join('\n');
      }
      library().then(data=>{if(!saved)counts(data);}).catch(err=>{status.textContent=err.message;});
      root.onclick=async e=>{
        const action=e.target.dataset.visual;
        if(!action)return;
        try{
          if(action!=='read'){
            const FP=picker();
            return new FP({type:'folder',current:field(action).value,callback:p=>{field(action).value=p;}}).render(true);
          }
          root.inert=true;
          status.textContent='Lendo as coleções…';
          const next={root:field('root').value,customPath:field('customPath').value,mode:root.querySelector('[data-mode]').value};
          for(const box of root.querySelectorAll('[data-source]'))next[box.dataset.source]=box.checked;
          const data=await configure(next);
          saved=true;
          counts(data);
          status.textContent='Configuração salva. '+status.textContent;
        }catch(err){status.textContent=err.message;}
        finally{root.inert=false;}
      };
    }
  });
}

export function artFields(d){
  return {img:d.img||'',tokenImg:d.tokenImg||'',cutinArt:d.cutinArt||''};
}
export function applyChoice(d,{slot,path,entry}){
  if(slot==='all'){
    d.img=entry.face||entry.front||entry.path;
    d.tokenImg=entry.path;
    d.cutinArt=entry.front||entry.path;
  }else{
    if(slot==='img'&&d.img){
      d.tokenImg ||= d.img;
      d.cutinArt ||= d.img;
    }
    d[slot]=path;
  }
}
export function browseLibrary(data,areas,startTheme,initialEntry,choose){
  const {entries,cfg,warnings}=data;
  const theme=Object.hasOwn(areas,startTheme)?startTheme:'';
  const filters=Object.fromEntries(Object.entries(sources).filter(([key])=>cfg[key]));
  let selected=initialEntry,variant='path',page=0;
  const pageSize=12;
  return foundry.applications.api.DialogV2.wait({
    window:{title:'OtherSide · Biblioteca visual'},position:{width:850},rejectClose:false,
    content:`<div class="osv">
      <div class="osv-row"><input type="search" aria-label="Buscar arte" placeholder="Buscar nome, criatura ou elemento" data-q>
        <select data-src aria-label="Coleção">${options({'':'Todas as coleções',...filters})}</select>
        <select data-area aria-label="Ambiente">${options({'':'Todos os ambientes',...areas},initialEntry||cfg.mode==='free'?'':theme)}</select></div>
      <div class="osv-body"><div><div class="osv-grid"></div><div class="osv-row">${button('prev','Anterior')}<span data-count></span>${button('next','Próxima')}</div></div>
      <div class="osv-detail"></div></div>
      ${warnings.length?'<small>'+esc(warnings[0])+' · Confira as pastas em Coleções.</small>':''}
      ${credits}</div>`,
    buttons:[{action:'close',label:'Cancelar'}],
    render:(ev,dlg)=>{
      const app=dlg??ev.target,root=app.element.querySelector('.osv');
      const get=q=>root.querySelector(q);
      const field=k=>get('[data-'+k+']');
      const detail=get('.osv-detail');
      const showImage=()=>{
        const im=detail.querySelector('img');
        im.onload=()=>{field('size').textContent=im.naturalWidth+' × '+im.naturalHeight+' px';};
        im.onerror=()=>{field('size').textContent='Imagem indisponível. Confira a pasta.';};
        field('size').textContent='Carregando…';
        im.src=route(selected[variant]);
      };
      function inspect(){
        if(!selected){detail.textContent='Selecione uma imagem para definir o token, o retrato ou a apresentação.';return;}
        const e=selected;
        variant='path';
        const variants={path:'Arte principal'};
        if(e.front&&e.front!==e.path)variants.front='Frontal';
        if(e.face)variants.face='Rosto';
        if(e.raw&&e.raw!==e.path)variants.raw='Original · arquivo grande';
        detail.innerHTML=`<strong>${esc(e.title)}</strong><small>${sources[e.source]} · <span data-size></span></small>
          <img alt="Arte selecionada"><select data-variant aria-label="Variante">${options(variants)}</select>
          <label>Aplicar em<select data-slot>${options({all:'Conjunto · token, ficha e apresentação',tokenImg:'Só token',img:'Só retrato da ficha',cutinArt:'Só apresentação'})}</select></label>
          <small data-hint></small>
          <label>Conceito editável · sugestão pelo nome<input data-concept placeholder="Ex. Lobo de gelo" value="${esc(e.concept)}" list="osv-profiles"></label>
          <datalist id="osv-profiles">${profiles.map(p=>'<option value="'+esc(p.name)+'"></option>').join('')}</datalist>
          ${button('apply','Aplicar arte')}${button('generate','Gerar proposta com esta arte')}`;
        function hint(){
          field('hint').textContent=field('slot').value==='all'?'O conjunto usa as variantes disponíveis. Escolha um campo para aplicar a prévia individual.':'Os outros campos são preservados.';
          if(field('slot').value==='all'&&variant!=='path'){
            variant='path';field('variant').value='path';showImage();
          }
          field('variant').disabled=field('slot').value==='all';
        }
        field('slot').onchange=hint;
        field('variant').onchange=()=>{variant=field('variant').value;showImage();};
        hint();showImage();
      }
      function draw(){
        const q=field('q').value,source=field('src').value,area=field('area').value;
        const list=entries.filter(e=>(!source||e.source===source)&&(!area||e.themes.includes(area))&&matches(e,q));
        const total=Math.max(1,Math.ceil(list.length/pageSize));
        page=Math.min(total-1,Math.max(0,page));
        field('count').textContent=list.length+' artes · '+(page+1)+' / '+total;
        get('[data-visual=prev]').disabled=!page;
        get('[data-visual=next]').disabled=page===total-1;
        get('.osv-grid').innerHTML=list.slice(page*pageSize,(page+1)*pageSize).map(e=>
          `<button type="button" data-entry="${e.id}" aria-pressed="${e===selected}"><img alt="" loading="lazy" src="${esc(route(e.path))}"><span>${esc(e.title)}</span></button>`).join('')||'<small>Nenhuma arte. Confira os filtros e as pastas habilitadas.</small>';
      }
      root.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault();};
      root.oninput=e=>{
        if(!e.target.matches('[data-src],[data-area],[data-q]'))return;
        selected=null;page=0;inspect();draw();
      };
      root.onclick=async e=>{
        const b=e.target.closest('button');
        if(!b)return;
        if(b.dataset.entry){
          selected=entries.find(x=>x.id===b.dataset.entry);inspect();draw();return;
        }
        const a=b.dataset.visual;
        if(a==='prev'||a==='next'){page+=a==='next'?1:-1;draw();return;}
        if(a!=='generate'&&a!=='apply')return;
        const concept=field('concept').value.trim();
        if(a==='generate'&&!concept){field('hint').textContent='Informe a criatura antes de gerar.';field('concept').focus();return;}
        if(!choose({slot:field('slot').value,path:selected[variant],entry:selected,concept:a==='generate'?concept:null}))return;
        await app.close();
      };
      inspect();draw();
    }
  });
}
