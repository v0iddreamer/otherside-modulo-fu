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
  lequePalette: ['Paleta',{tinta:'Tinta de OtherSide',vinho:'Vinho e ouro',mata:'Mata e brasa',noite:'Noite e menta',propria:'Própria'}],
  lequeRing: ['Borda dos status',{heroi:'Cor do herói',mesa:'Cor da mesa',tipo:'Ruim ou bom',ouro:'Dourada',branca:'Branca',propria:'Própria'}],
  lequeRingFx: ['Efeito da borda',{brilho:'Brilho',linha:'Linha',dupla:'Linha dupla',nada:'Sem borda'}]
};
const RING='#ffd93b';
export const LEQUE_STYLES=fields.lequeStyle[1];
export function registerLeque(onChange){
  function choice(key){
    const [name,choices]=fields[key];
    return {name,scope:'world',config:false,type:String,choices,default:Object.keys(choices)[0],onChange};
  }
  game.settings.register(MODULE_ID,'lequeStyle',choice('lequeStyle'));
  game.settings.register(MODULE_ID,'lequeTexture',choice('lequeTexture'));
  game.settings.register(MODULE_ID,'lequePalette',choice('lequePalette'));
  game.settings.register(MODULE_ID,'lequeRing',choice('lequeRing'));
  game.settings.register(MODULE_ID,'lequeRingFx',choice('lequeRingFx'));
  game.settings.register(MODULE_ID,'lequeRingColor',{scope:'world',config:false,type:String,default:RING,onChange});
  game.settings.register(MODULE_ID,'lequeColors',{scope:'world',config:false,type:Array,default:[...palettes.tinta],onChange});
}
function read(){
  const values={lequeStyle:setting('lequeStyle'),lequeTexture:setting('lequeTexture'),lequePalette:setting('lequePalette'),lequeRing:setting('lequeRing'),lequeRingFx:setting('lequeRingFx')};
  for(const [key,[,opts]] of Object.entries(fields)){
    const v=values[key];
    values[key]=Object.hasOwn(opts,v)?v:Object.keys(opts)[0];
  }
  const colors=setting('lequeColors');
  values.lequeColors=palettes.tinta.map((c,i)=>/^#[0-9a-f]{6}$/i.test(colors?.[i])?colors[i]:c);
  const own=setting('lequeRingColor');
  values.lequeRingColor=/^#[0-9a-f]{6}$/i.test(own)?own:RING;
  return values;
}
let sample=null;
/** Estilo e textura que valem agora, contando a prévia do mestre. */
export const currentStyle=()=>{
  const v=sample??read();
  return {style:v.lequeStyle,texture:v.lequeTexture};
};

/** Borda dos ícones de status. A cor do herói é lida no próprio cartão; em "Ruim ou bom" depende da condição. */
export function statusRing(){
  const v=sample??read();
  const flat={heroi:'var(--lq-p)',mesa:currentColors()[1],ouro:RING,branca:'#ffffff',propria:v.lequeRingColor};
  return {fx:v.lequeRingFx,bad:flat[v.lequeRing]??'#ff4f97',good:flat[v.lequeRing]??'#35d6a4'};
}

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
      delete root.dataset.lqTx;
      for(const k of variables)root.style.removeProperty(k);
    }
    return false;
  }
  const v=sample??read();
  root.dataset.layout='leque';
  root.dataset.lequeStyle=v.lequeStyle;
  root.dataset.lequeTx=v.lequeTexture;
  root.dataset.lqTx=v.lequeTexture; // é daqui que o CSS tira as imagens da textura, em todo painel
  const colors=currentColors();
  variables.forEach((k,i)=>root.style.setProperty(k,colors[i]));
  return true;
}

const chip=(key,id,name,extra='')=>`<label class="j-op"><input type="radio" name="${key}" value="${id}"><span data-op="${id}">${extra}${name}</span></label>`;
const swatch=colors=>`<i>${colors.map(c=>`<u style="background:${c}"></u>`).join('')}</i>`;
/** Metade "Mesa toda" da janela Aparência: só o mestre vê, e vale para todos ao salvar. */
export const lequeForm=()=>`<div class="lq-mesa-toda">
  <h4>${fields.lequeStyle[0]}</h4><div class="j-ops lq-estilos">${Object.entries(LEQUE_STYLES).map(([id,name])=>chip('lequeStyle',id,name.replace(/ \(.*/,''))).join('')}</div>
  <div data-se="pinceladas"><h4>${fields.lequeTexture[0]}</h4><div class="j-ops">${Object.entries(fields.lequeTexture[1]).map(([id,name])=>chip('lequeTexture',id,name)).join('')}</div></div>
  <h4>${fields.lequePalette[0]}</h4><div class="j-ops lq-paletas">${Object.entries(fields.lequePalette[1]).map(([id,name])=>chip('lequePalette',id,name,palettes[id]?swatch(palettes[id]):'')).join('')}</div>
  <div class="lq-cores">${['Base','Destaque','Apoio'].map(name=>`<label><span>${name}</span><input type="color" aria-label="${name}"></label>`).join('')}</div>
  <h4>${fields.lequeRing[0]}</h4><div class="j-ops">${Object.entries(fields.lequeRing[1]).map(([id,name])=>chip('lequeRing',id,name)).join('')}</div>
  <div class="lq-anel"><label><span>Cor da borda</span><input type="color" name="lequeRingColor"></label></div>
  <h4>${fields.lequeRingFx[0]}</h4><div class="j-ops">${Object.entries(fields.lequeRingFx[1]).map(([id,name])=>chip('lequeRingFx',id,name)).join('')}</div></div>`;

/** Liga o formulário acima. A amostra fica só nesta tela até o mestre salvar; devolve a função que salva. */
export function lequePick(panel,refresh){
  const form=panel.querySelector('.lq-mesa-toda');
  if(!form||!game.user.isGM||streamOn())return;
  const original=read(), draft=structuredClone(original);
  const inputs=[...form.querySelectorAll('.lq-cores input')];
  const preview=()=>{
    sample=draft;
    for(const key of Object.keys(fields))form.querySelector(`[name=${key}][value=${draft[key]}]`).checked=true;
    form.querySelector('[data-se]').hidden=draft.lequeStyle!=='pinceladas';
    form.querySelector('.lq-cores').hidden=draft.lequePalette!=='propria';
    form.querySelector('.lq-anel').hidden=draft.lequeRing!=='propria';
    form.querySelector('[name=lequeRingColor]').value=draft.lequeRingColor;
    inputs.forEach((input,i)=>{input.value=draft.lequeColors[i];});
    refresh();
  };
  form.addEventListener('input',ev=>{
    const {name,value}=ev.target;
    if(Object.hasOwn(fields,name)){draft[name]=value;return preview();}
    if(name==='lequeRingColor'){draft[name]=value;sample=draft;return refresh();}
    const i=inputs.indexOf(ev.target);
    if(i>=0){draft.lequeColors[i]=value;sample=draft;refresh();}
  });
  preview();
  return async()=>{
    if(!game.user.isGM||streamOn()||setting('tableLayout')!=='leque')return;
    for(const k of ['lequeRingColor','lequeRing','lequeRingFx','lequeColors','lequeTexture','lequePalette','lequeStyle']){
      if(JSON.stringify(draft[k])!==JSON.stringify(original[k]))await game.settings.set(MODULE_ID,k,draft[k]);
    }
  };
}
