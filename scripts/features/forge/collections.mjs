import { MODULE_ID, setting } from '../../util.mjs';
import { gallery } from './art.mjs';
import { azurePaths } from './azure-art.mjs';
import { describe } from './visual-profile.mjs';

export const sources={azure:'Azure · Ækashics',lib:'Ækashics Librarium',tyler:'Tyler Warren',custom:'Particulares',cc0:'Pixel art CC0'};
export const defaults={root:'otherside-art',customPath:'',mode:'prefer',azure:true,lib:true,tyler:true,custom:true,cc0:false};
export const preferences=()=>({...defaults,...setting('visualLibrary')});
export const picker=()=>globalThis.foundry?.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
const decode=s=>{try{return decodeURIComponent(s);}catch{return s;}};
const leaf=s=>decode(s).split('/').at(-1);
const stem=s=>leaf(s).replace(/\.[^.]+$/,'');
const image=s=>/\.(png|webp|jpe?g|avif|gif)$/i.test(s);
const paths=azurePaths.map(p=>p.slice('assets/tokens/'.length));
const key=s=>stem(s).toLowerCase();
export function folderPath(value){
  const path=decode(value.trim()).replaceAll('\\','/').replace(/^\/?Data\//i,'').replace(/\/+$/,'');
  if(!path||/[:?#]|^\/|(^|\/)\.{1,2}(\/|$)/.test(path))throw Error('Indique uma pasta dentro de Data, por exemplo otherside-art.');
  return path;
}

// Consultas somente no cliente do mestre. A configuração guarda diretórios, nunca a lista de arquivos.
export async function scan(cfg,active,browse){
  const entries=[],warnings=[],catalog=new Map(),seen=new Set();
  const empty={dirs:[],files:[]};
  async function read(path){
    try{
      const r=await browse(path);
      return {dirs:r.dirs??[],files:(r.files??[]).filter(image)};
    }catch{warnings.push('Não foi possível ler '+path);return empty;}
  }
  const sub=async (r,label)=>{
    const p=r.dirs.find(x=>leaf(x).toLowerCase()===label.toLowerCase());
    return p?read(p):empty;
  };
  function add(source,path,variants={},name=stem(path)){
    if(seen.has(path))return;
    seen.add(path);
    const entry={source,path,title:name,id:'v'+entries.length,...variants,...describe(name,source)};
    entries.push(entry);
    return entry;
  }
  function include(source,path){
    const id=key(path);
    if(!catalog.has(id))catalog.set(id,add(source,path));
  }
  const root=cfg.root;
  const top=cfg.lib||cfg.tyler||cfg.azure?await read(root):empty;
  const known=new Set(paths.map(p=>p.toLowerCase()));
  if(cfg.azure){
    let folder=leaf(root).toLowerCase()==='azure'?top:await sub(top,'Azure');
    if(folder.dirs.some(p=>leaf(p)==='tokens'))folder=await sub(folder,'tokens');
    for(const dir of folder.dirs){
      const group=leaf(dir).toLowerCase();
      if(!paths.some(p=>p.startsWith(group+'/')))continue;
      for(const path of (await read(dir)).files)
        if(known.has(group+'/'+leaf(path).toLowerCase()))include('azure',path);
    }
    if(active)for(const path of azurePaths)include('azure','modules/fu-azure-compendia/'+path);
  }
  if(cfg.lib){
    const folder=top.dirs.some(p=>/^(sideview|frontview) batch battlers$/i.test(leaf(p)))
      ?top:await sub(top,'Aekashics Librarium Static Battlers');
    const sides=await sub(folder,'Sideview Batch Battlers');
    const fronts=await sub(folder,'Frontview Batch Battlers');
    for(const path of sides.files)include('lib',path);
    for(const path of fronts.files){
      include('lib',path);
      catalog.get(key(path)).front=path;
    }
  }
  if(cfg.tyler){
    const folder=top.dirs.some(p=>/^[1-6](st|nd|rd|th) 50$/i.test(leaf(p)))?top:await sub(top,'Tyler Favorites Pack');
    for(const dir of folder.dirs.filter(p=>/^[1-6](st|nd|rd|th) 50$/i.test(leaf(p)))){
      const group=await read(dir);
      const [battle,faces,raw]=await Promise.all([sub(group,'420 MV Large'),sub(group,'Faces').then(x=>sub(x,'Individual')),sub(group,'Raw Full Resolution')]);
      const variants=new Map();
      for(const [type,files] of [['battle',battle.files],['face',faces.files],['raw',raw.files]])
        for(const file of files){
          if(!variants.has(key(file)))variants.set(key(file),{});
          variants.get(key(file))[type]=file;
        }
      for(const v of variants.values())if(v.battle||v.raw)add('tyler',v.battle||v.raw,v);
    }
  }
  if(cfg.custom&&cfg.customPath){
    const queue=[cfg.customPath],visited=new Set();
    while(queue.length&&visited.size<100){
      const p=queue.shift();
      if(visited.has(p))continue;
      visited.add(p);
      const folder=await read(p);
      for(const file of folder.files)add('custom',file);
      queue.push(...folder.dirs);
    }
    if(queue.length)warnings.push('Limite de 100 pastas particulares. Escolha uma pasta menor.');
  }
  if(cfg.cc0)for(const g of gallery)add('cc0',g.path,{pixel:g},g.title);
  entries.sort((a,b)=>a.title.localeCompare(b.title,'pt-BR',{numeric:true}));
  return {entries,warnings,cfg};
}
let cache;
export function library(reload=false){
  if(!game.user.isGM)throw Error('Apenas o mestre pode ler as coleções.');
  const cfg=preferences(),active=!!game.modules?.get('fu-azure-compendia')?.active;
  const signature=JSON.stringify([cfg,active]);
  if(reload||cache?.signature!==signature){
    const data=scan(cfg,active,path=>picker().browse('data',path));
    cache={signature,data};
  }
  return cache.data;
}
export async function configure(cfg){
  cfg.root=folderPath(cfg.root);
  cfg.customPath=cfg.customPath.trim()?folderPath(cfg.customPath):'';
  await game.settings.set(MODULE_ID,'visualLibrary',cfg);
  return library(true);
}
