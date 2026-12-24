import { MODULE_ID, setting, streamOn } from '../../util.mjs';

const palettes = {
  tinta:['#2f3cf2','#ff2f9e','#5ef0ff'],
  vinho:['#7a1238','#ffb52e','#ff9d7a'],
  mata:['#0d6b52','#ff7a3d','#8dffcf'],
  noite:['#43308f','#6fffd2','#b9a5ff']
};
const fields = {
  lequeStyle: ['Estilo',{pinceladas:'Pinceladas',pixel:'Pixel',olhar:'Olhar',colagem:'Colagem',constelacao:'Constelação (em avaliação)'}],
  lequeTexture: ['Textura',{seca:'Seca',nanquim:'Nanquim',aquarela:'Aquarela',giz:'Giz',spray:'Spray'}],
  lequePalette: ['Paleta',{tinta:'Tinta de OtherSide',vinho:'Vinho e ouro',mata:'Mata e brasa',noite:'Noite e menta',propria:'Própria'}]
};
export const LEQUE_STYLES=fields.lequeStyle[1];
export function registerLeque(onChange){
  function choice(key){
    const [name,choices]=fields[key];
    return {name,scope:'world',config:false,type:String,choices,default:Object.keys(choices)[0],onChange};
  }
  game.settings.register(MODULE_ID,'lequeStyle',choice('lequeStyle'));
  game.settings.register(MODULE_ID,'lequeTexture',choice('lequeTexture'));
  game.settings.register(MODULE_ID,'lequePalette',choice('lequePalette'));
  game.settings.register(MODULE_ID,'lequeColors',{scope:'world',config:false,type:Array,default:[...palettes.tinta],onChange});
}
function read(){
  const values={lequeStyle:setting('lequeStyle'),lequeTexture:setting('lequeTexture'),lequePalette:setting('lequePalette')};
  for(const [key,[,opts]] of Object.entries(fields)){
    const v=values[key];
    values[key]=Object.hasOwn(opts,v)?v:Object.keys(opts)[0];
  }
  const colors=setting('lequeColors');
  values.lequeColors=palettes.tinta.map((c,i)=>/^#[0-9a-f]{6}$/i.test(colors?.[i])?colors[i]:c);
  return values;
}
let sample=null;
/** Estilo e textura que valem agora, contando a prévia do mestre. */
export const currentStyle=()=>{
  const v=sample??read();
  return {style:v.lequeStyle,texture:v.lequeTexture};
};

/** Base, destaque e apoio que valem agora, já legíveis. */
export function currentColors(){
  const v=sample??read();
  return (palettes[v.lequePalette]??v.lequeColors).map((c,i)=>readable(c,i?'p':'b'));
}

const INK=[10,7,22], WHITE=[255,255,255];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const light=c=>{
  const [r,g,b]=c.map(v=>{const x=v/255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});
  return .2126*r+.7152*g+.0722*b;
};
const contrast=(a,b)=>{const [x,y]=[light(a),light(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)};
/** O destaque e o apoio levam letra preta por cima; a base, letra branca. A cor anda até a letra ficar legível. */
export function readable(hex,role){
  if(!/^#[0-9a-f]{6}$/i.test(hex))return hex;
  const [ink,goal]=role==='b'?[WHITE,[0,0,0]]:[INK,WHITE];
  let c=rgb(hex);
  for(let i=0;i<20&&contrast(c,ink)<4.5;i++)c=c.map((v,k)=>Math.round(v+(goal[k]-v)*.12));
  return '#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
}
/** Contorno branco some em volta de cor clara: aí ele fica preto. */
export const outlineFor=hex=>contrast(rgb(hex),WHITE)<2.2?'var(--lq-k)':'#fff';
export function clearSample(){sample=null}
const variables=['--lq-b','--lq-p','--lq-nb'];
export function applyLeque(root,enabled=true){
  if(!enabled||setting('tableLayout')!=='leque'){
    if(root.dataset.layout==='leque'){
      delete root.dataset.layout;
      delete root.dataset.lequeStyle;
      delete root.dataset.lequeTx;
      for(const k of variables)root.style.removeProperty(k);
    }
    return false;
  }
  const v=sample??read();
  root.dataset.layout='leque';
  root.dataset.lequeStyle=v.lequeStyle;
  root.dataset.lequeTx=v.lequeTexture;
  const colors=currentColors();
  variables.forEach((k,i)=>root.style.setProperty(k,colors[i]));
  return true;
}

// A amostra fica no painel local até a confirmação do mestre.
export function appearanceLeque(panel,refresh){
  if(setting('tableLayout')!=='leque')return;
  panel.dataset.leque='1';
  for(const section of panel.querySelectorAll('.osc-pz-body > section')){
    if(section.querySelector('[data-hud-style],[data-k=theme],[data-k=accent],[data-k=fTitle],[data-a=copy]'))section.hidden=true;
  }
  for(const control of panel.querySelectorAll('[data-k=corners],[data-k=opacity],[data-k=glitch]'))control.closest('label').hidden=true;
  if(!game.user.isGM||streamOn())return;
  const original=read(), draft=structuredClone(original);
  const section=document.createElement('section');
  section.className='osc-lq-settings';
  section.innerHTML='<h4>Leque · mesa toda</h4><small>A prévia fica nesta tela. Salvar aplica o visual à mesa.</small>';
  for(const [key,[title,choices]] of Object.entries(fields)){
    const label=document.createElement('label');
    label.innerHTML='<span>'+title+'</span><select name="'+key+'"></select>';
    const select=label.querySelector('select');
    for(const [id,name] of Object.entries(choices))select.add(new Option(name,id));
    select.value=draft[key];
    select.onchange=()=>{draft[key]=select.value;preview()};
    section.append(label);
  }
  const row=document.createElement('div');
  row.style.cssText='display:flex;gap:6px;margin:8px 0';
  const inputs=['Base','Destaque','Apoio'].map((name,i)=>{
    const input=document.createElement('input');
    input.type='color';input.title=name;input.setAttribute('aria-label',name);
    input.style.cssText='flex:1;min-width:0;height:32px;opacity:1';
    input.oninput=()=>{draft.lequeColors[i]=input.value;sample=draft;refresh()};
    row.append(input);
    return input;
  });
  function preview(){
    sample=draft;refresh();
    section.querySelector('[name=lequeTexture]').parentElement.style.display=draft.lequeStyle==='pinceladas'?'':'none';
    inputs.forEach((input,i)=>{
      input.disabled=draft.lequePalette!=='propria';
      input.value=(palettes[draft.lequePalette]??draft.lequeColors)[i];
    });
  }
  section.append(row);
  panel.querySelector('.osc-pz-body').prepend(section);
  preview();
  return async()=>{
    if(!game.user.isGM||streamOn()||setting('tableLayout')!=='leque')return;
    for(const k of ['lequeColors','lequeTexture','lequePalette','lequeStyle']){
      if(JSON.stringify(draft[k])!==JSON.stringify(original[k]))await game.settings.set(MODULE_ID,k,draft[k]);
    }
  };
}
