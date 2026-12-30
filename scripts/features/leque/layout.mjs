import { MODULE_ID, setting, streamOn } from '../../util.mjs';

/** Base, destaque, apoio e moldura. O fundo dos painéis nasce da base (tones). */
const palettes = {
  tinta:['#2f3cf2','#ff2f9e','#5ef0ff'],
  vinho:['#7a1238','#ffb52e','#ff9d7a','#ffcf8a'],
  mata:['#0d6b52','#ff7a3d','#8dffcf','#ffd9a0'],
  noite:['#43308f','#6fffd2','#b9a5ff','#d8ccff'],
  abismo:['#0b5b7a','#ffd84a','#8fe9ff','#c9f3ff'],
  cerejeira:['#9c2458','#ffb0cf','#bff2d6','#ffd9e6'],
  deserto:['#8f4312','#3fe3d2','#ffd68a','#ffe1ad'],
  veneno:['#4b1f7d','#b8ff45','#ff9af0','#e3c2ff'],
  coroa:['#1f3f9e','#ffd24a','#ffffff','#ffe08a'],
  osso:['#8a1626','#ffe6c2','#ff9482','#f3d3a8'],
  nanquim:['#3a3a46','#f4f1ea','#b9bccb','#dcdce6'],
  neblina:['#4c6a7d','#ffb54a','#cfe2ea','#f0c98a'],
  ferrugem:['#2f6680','#8fe0a4','#8cc9d8','#5b8f97'],
  geada:['#33507f','#dff1ff','#a9cdf2','#dbe9fa']
};
const fields = {
  lequeStyle: ['Estilo',{pinceladas:'Pinceladas',pixel:'Pixel',olhar:'Olhar',colagem:'Colagem',constelacao:'Constelação',bordado:'Bordado',terror:'Terror'}],
  lequeTexture: ['Textura',{seca:'Seca',aquarela:'Aquarela',giz:'Giz',spray:'Spray'}],
  lequePixel: ['Variação',{nevoa:'Névoa',serpente:'Serpente',couro:'Couro e frascos',ruina:'Ruína com hera'}],
  lequeOlhar: ['Variação',{lamina:'Lâmina',manga:'Mangá'}],
  lequeColagem: ['Papel',{creme:'Creme',caderno:'Caderno',jornal:'Jornal'}],
  lequeConstelacao: ['Céu',{noite:'Noite'}],
  lequeBordado: ['Tecido',{linho:'Linho e linha'}],
  lequeTerror: ['Tipo de terror',{espirito:'Sobrenatural',psi:'Psicológico',sla:'Slasher',corpo:'Horror corporal',branca:'Noite Branca'}],
  lequePalette: ['Paleta',{tinta:'Tinta de OtherSide',vinho:'Vinho e ouro',mata:'Mata e brasa',noite:'Noite e menta',abismo:'Abismo',cerejeira:'Cerejeira',deserto:'Deserto e turquesa',veneno:'Veneno',coroa:'Coroa',osso:'Sangue e osso',nanquim:'Preto e branco',neblina:'Névoa e lampião',ferrugem:'Metal e sinal',geada:'Geada',propria:'Própria'}],
  lequeRing: ['Borda dos status',{heroi:'Cor do herói',mesa:'Cor da mesa',tipo:'Ruim ou bom',ouro:'Dourada',branca:'Branca',propria:'Própria'}],
  lequeRingFx: ['Efeito da borda',{brilho:'Brilho',linha:'Linha',dupla:'Linha dupla',nada:'Sem borda'}]
};
/** A configuração que guarda a variação de cada estilo. */
const VARIANT={pinceladas:'lequeTexture',pixel:'lequePixel',olhar:'lequeOlhar',colagem:'lequeColagem',constelacao:'lequeConstelacao',bordado:'lequeBordado',terror:'lequeTerror'};
/** Combinações prontas: um clique acerta estilo, variação e paleta. */
const SETS=[
  ['OtherSide','pinceladas','seca','tinta'],['Mural','pinceladas','spray','veneno'],['Quadro-negro','pinceladas','giz','abismo'],
  ['Clássico de RPG','pixel','nevoa','coroa'],['Serpente','pixel','serpente','mata'],['Couro e frascos','pixel','couro','deserto'],
  ['Ruína com hera','pixel','ruina','ferrugem'],['Mangá','olhar','manga','nanquim'],['Noite Branca','terror','branca','geada'],
  ['Caderno','colagem','caderno','cerejeira'],['Manchete','colagem','jornal','osso']
];
const RING='#ffd93b';
/** Tudo o que o mestre grava ao salvar a Aparência. O estilo vai por último: a mesa troca de uma vez. */
const KEYS=['lequeRingColor','lequeRing','lequeRingFx','lequeColors',...Object.values(VARIANT),'lequePalette','lequeStyle'];
export const LEQUE_STYLES=fields.lequeStyle[1];
export function registerLeque(onChange){
  function choice(key){
    const [name,choices]=fields[key];
    return {name,scope:'world',config:false,type:String,choices,default:Object.keys(choices)[0],onChange};
  }
  game.settings.register(MODULE_ID,'lequeStyle',choice('lequeStyle'));
  for(const key of Object.values(VARIANT))game.settings.register(MODULE_ID,key,choice(key));
  game.settings.register(MODULE_ID,'lequePalette',choice('lequePalette'));
  game.settings.register(MODULE_ID,'lequeRing',choice('lequeRing'));
  game.settings.register(MODULE_ID,'lequeRingFx',choice('lequeRingFx'));
  game.settings.register(MODULE_ID,'lequeRingColor',{scope:'world',config:false,type:String,default:RING,onChange});
  game.settings.register(MODULE_ID,'lequeColors',{scope:'world',config:false,type:Array,default:[...palettes.tinta],onChange});
  // fica na conta de cada jogador e o acompanha em outro computador. Vazio: igual à mesa
  game.settings.register(MODULE_ID,'visualProprio',{scope:'user',config:false,type:Object,default:{},onChange});
}
/** O mestre e a live mostram sempre o visual da mesa. */
const mayOwn=()=>!!game.user&&!game.user.isGM&&!streamOn();
/** O visual que este jogador escolheu para a própria tela, ou null se ele segue a mesa. */
function ownLook(){
  const own=mayOwn()?setting('visualProprio'):null;
  return own&&Object.hasOwn(fields.lequeStyle[1],own.lequeStyle)?own:null;
}
/** As opções que valem nesta tela; com own=null, as da mesa. */
function read(own=ownLook()){
  const gone=(own?.lequeStyle??setting('lequeStyle'))==='olhar'&&(own?.lequeOlhar??setting('lequeOlhar'))==='veu';
  const pick=key=>{
    const v=own?.[key]??setting(key);
    // o Véu branco saiu do Olhar e virou a Noite Branca do Terror: quem o usava continua nela
    if(gone)return {lequeStyle:'terror',lequeTerror:'branca'}[key]??v;
    return v;
  };
  const values={};
  for(const [key,[,opts]] of Object.entries(fields)){
    const v=pick(key);
    values[key]=Object.hasOwn(opts,v)?v:Object.keys(opts)[0];
  }
  const colors=pick('lequeColors');
  values.lequeColors=palettes.tinta.map((c,i)=>/^#[0-9a-f]{6}$/i.test(colors?.[i])?colors[i]:c);
  const ring=pick('lequeRingColor');
  values.lequeRingColor=/^#[0-9a-f]{6}$/i.test(ring)?ring:RING;
  return values;
}
let sample=null;
/** Muda quando o visual desta tela muda: serve para saber se é preciso redesenhar. */
export const lookKey=()=>JSON.stringify(read());
/** Estilo e textura que valem agora, contando a prévia da janela Aparência. */
export const currentStyle=()=>{
  const v=sample??read();
  return {style:v.lequeStyle,texture:v.lequeTexture,variant:v[VARIANT[v.lequeStyle]]};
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
  return (palettes[v.lequePalette]??v.lequeColors).slice(0,3).map((c,i)=>readable(c,i?'p':'b'));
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
const mix=(a,b,t)=>'#'+rgb(a).map((v,i)=>Math.round(v+(rgb(b)[i]-v)*t).toString(16).padStart(2,'0')).join('');
/** Todas as cores da mesa como variáveis de CSS: as três da paleta e os fundos, molduras e céus que nascem delas. */
export function tones(){
  const v=sample??read();
  const [b,p,n]=currentColors();
  const own={'--lq-b':b,'--lq-p':p,'--lq-nb':n,'--lq-borda':outlineFor(p),'--lq-sobre':inkOn(p)};
  // a Tinta de OtherSide guarda os tons desenhados à mão (padrões em leque.css e leque-variacoes.css)
  if(v.lequePalette==='tinta')return own;
  const frame=palettes[v.lequePalette]?.[3]??mix(n,'#ffffff',.35);
  const k=mix(b,'#04030a',.9);
  return {...own,'--lq-k':k,'--lq-k2':mix(b,k,.74),'--lq-bm':mix(b,k,.8),'--lq-pn':mix(b,k,.88),
    '--lq-moldp':frame,'--lq-moldp2':mix(frame,k,.42),'--lq-moldc':frame,
    '--lq-z0':mix(b,'#ffffff',.1),'--lq-z1':mix(b,k,.45),'--lq-z2':mix(b,k,.7),'--lq-z3':mix(b,k,.86),'--lq-z4':mix(k,'#000000',.4)};
}
/** Letra que se lê sobre a cor de destaque. */
export const inkOn=hex=>contrast(rgb(hex),WHITE)<2.8?'var(--lq-k)':'#fff';
/** Contorno branco some em volta de cor clara: aí ele fica preto. */
export const outlineFor=hex=>contrast(rgb(hex),WHITE)<2.2?'var(--lq-k)':'#fff';
export function clearSample(){sample=null}
const variables=['--lq-b','--lq-p','--lq-nb','--lq-borda','--lq-sobre','--lq-k','--lq-k2','--lq-bm','--lq-pn','--lq-moldp','--lq-moldp2','--lq-moldc','--lq-z0','--lq-z1','--lq-z2','--lq-z3','--lq-z4'];
export function applyLeque(root,enabled=true){
  if(!enabled){
    if(root.dataset.layout==='leque'){
      delete root.dataset.layout;
      delete root.dataset.lequeStyle;
      delete root.dataset.lequeTx;
      delete root.dataset.lqTx;
      delete root.dataset.lqVar;
      for(const k of variables)root.style.removeProperty(k);
    }
    return false;
  }
  const v=sample??read();
  root.dataset.layout='leque';
  root.dataset.lequeStyle=v.lequeStyle;
  root.dataset.lequeTx=v.lequeTexture;
  root.dataset.lqTx=v.lequeTexture; // é daqui que o CSS tira as imagens da textura, em todo painel
  root.dataset.lqVar=v[VARIANT[v.lequeStyle]];
  const colors=tones();
  for(const k of variables)colors[k]?root.style.setProperty(k,colors[k]):root.style.removeProperty(k);
  return true;
}

const chip=(key,id,name,extra='')=>`<label class="j-op"><input type="radio" name="${key}" value="${id}"><span data-op="${id}">${extra}${name}</span></label>`;
const swatch=colors=>`<i>${colors.slice(0,3).map(c=>`<u style="background:${c}"></u>`).join('')}</i>`;
/** Metade do visual na janela Aparência: para o mestre vale na mesa toda; para o jogador, só na tela dele. */
export const lequeForm=()=>`<div class="lq-mesa-toda">
  ${mayOwn()?`<div class="j-ops lq-dono">${chip('visualDono','mesa','Igual à mesa')}${chip('visualDono','meu','Meu visual')}</div>`:''}
  <h4>Combinações prontas</h4><div class="lq-prontas">${SETS.map(([name,,,palette],i)=>`<button type="button" data-pronta="${i}" aria-pressed="false">${swatch(palettes[palette])}${name}</button>`).join('')}</div>
  <h4>${fields.lequeStyle[0]}</h4><div class="j-ops lq-estilos">${Object.entries(LEQUE_STYLES).map(([id,name])=>chip('lequeStyle',id,name.replace(/ \(.*/,''))).join('')}</div>
  ${Object.entries(VARIANT).map(([style,key])=>`<div data-se="${style}"><h4>${fields[key][0]}</h4><div class="j-ops">${Object.entries(fields[key][1]).map(([id,name])=>chip(key,id,name)).join('')}</div></div>`).join('')}
  <h4>${fields.lequePalette[0]}</h4><div class="j-ops lq-paletas">${Object.entries(fields.lequePalette[1]).map(([id,name])=>chip('lequePalette',id,name,palettes[id]?swatch(palettes[id]):'')).join('')}</div>
  <div class="lq-cores">${['Base','Destaque','Apoio'].map(name=>`<label><span>${name}</span><input type="color" aria-label="${name}"></label>`).join('')}</div>
  <h4>${fields.lequeRing[0]}</h4><div class="j-ops">${Object.entries(fields.lequeRing[1]).map(([id,name])=>chip('lequeRing',id,name)).join('')}</div>
  <div class="lq-anel"><label><span>Cor da borda</span><input type="color" name="lequeRingColor"></label></div>
  <h4>${fields.lequeRingFx[0]}</h4><div class="j-ops">${Object.entries(fields.lequeRingFx[1]).map(([id,name])=>chip('lequeRingFx',id,name)).join('')}</div></div>`;

/** Liga o formulário acima. A amostra fica só nesta tela até salvar; devolve a função que salva. */
export function lequePick(panel,refresh){
  const form=panel.querySelector('.lq-mesa-toda');
  if(!form||streamOn())return;
  const personal=mayOwn(), draft=structuredClone(read());
  // compara com o que está gravado, e não com o que se vê: um tema que saiu aparece trocado, e a troca precisa ir junto
  const stored=Object.fromEntries(KEYS.map(k=>[k,structuredClone(setting(k))]));
  let mine=!!ownLook(), kept=null;
  const inputs=[...form.querySelectorAll('.lq-cores input')];
  const preview=()=>{
    sample=draft;
    if(personal)form.querySelector(`[name=visualDono][value=${mine?'meu':'mesa'}]`).checked=true;
    for(const key of Object.keys(fields))form.querySelector(`[name=${key}][value=${draft[key]}]`).checked=true;
    for(const box of form.querySelectorAll('[data-se]'))box.hidden=box.dataset.se!==draft.lequeStyle;
    form.querySelectorAll('[data-pronta]').forEach((button,i)=>{
      const [,style,variant,palette]=SETS[i];
      button.setAttribute('aria-pressed',draft.lequeStyle===style&&draft[VARIANT[style]]===variant&&draft.lequePalette===palette);
    });
    form.querySelector('.lq-cores').hidden=draft.lequePalette!=='propria';
    form.querySelector('.lq-anel').hidden=draft.lequeRing!=='propria';
    form.querySelector('[name=lequeRingColor]').value=draft.lequeRingColor;
    inputs.forEach((input,i)=>{input.value=draft.lequeColors[i];});
    refresh();
  };
  form.addEventListener('input',ev=>{
    const {name,value}=ev.target;
    if(name==='visualDono'){
      if(mine)kept=structuredClone(draft); // ir à mesa e voltar não perde o que estava escolhido
      mine=value==='meu';
      Object.assign(draft,structuredClone(mine?kept??read():read(null)));
      return preview();
    }
    // mexer em qualquer opção já é escolher um visual próprio
    mine=true;
    if(Object.hasOwn(fields,name)){
      // paleta própria ainda intocada: começa da que estava em uso, para ajustar em vez de montar do zero
      if(value==='propria'&&name==='lequePalette'&&String(draft.lequeColors)===String(palettes.tinta))draft.lequeColors=(palettes[draft.lequePalette]??palettes.tinta).slice(0,3);
      draft[name]=value;return preview();
    }
    if(name==='lequeRingColor'){draft[name]=value;return preview();}
    const i=inputs.indexOf(ev.target);
    if(i>=0){draft.lequeColors[i]=value;preview();}
  });
  form.addEventListener('click',ev=>{
    const set=SETS[ev.target.closest('[data-pronta]')?.dataset.pronta];
    if(!set)return;
    const [,style,variant,palette]=set;
    mine=true;
    Object.assign(draft,{lequeStyle:style,[VARIANT[style]]:variant,lequePalette:palette});
    preview();
  });
  preview();
  return async()=>{
    if(streamOn())return;
    if(personal){
      const next=mine?structuredClone(draft):{};
      if(JSON.stringify(next)!==JSON.stringify(ownLook()??{}))await game.settings.set(MODULE_ID,'visualProprio',next);
      return;
    }
    if(!game.user.isGM)return;
    for(const k of KEYS){
      if(JSON.stringify(draft[k])!==JSON.stringify(stored[k]))await game.settings.set(MODULE_ID,k,draft[k]);
    }
  };
}
