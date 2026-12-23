import { clamp, route } from './util.mjs';

export const surfaces = {
  off:'Sem extensão', auto:'Extensão automática', custom:'Textura personalizada',
  metal:'Metal industrial', stone:'Pedra', wood:'Madeira', grass:'Grama e terra',
  sand:'Areia', snow:'Neve', water:'Água'
};
export function floorOptions(raw={}) {
  raw ??= {};
  const limit=(k,d,min,max)=>clamp(Number.isFinite(+raw[k]) ? +raw[k] : d,min,max);
  return {
    mode:Object.hasOwn(surfaces,raw.mode)?raw.mode:'off', tile:String(raw.tile||''),
    height:limit('height',34,15,58), perspective:limit('perspective',55,0,100),
    fade:limit('fade',22,0,60), shade:limit('shade',16,0,70), sample:limit('sample',10,2,30),
    repeat:limit('repeat',4,1,10), tint:raw.tint!==false
  };
}
export function loadStill(src){
  return new Promise((resolve,reject)=>{
    const img=document.createElement('img');
    img.loading='eager';
    const timer=setTimeout(()=>reject(Error('Tempo esgotado. Selecione novamente a imagem do cenário.')),15000);
    img.crossOrigin='anonymous';
    img.onload=()=>{clearTimeout(timer);resolve(img);};
    img.onerror=()=>{clearTimeout(timer);reject(Error('Não foi possível abrir a imagem. Confira o caminho e o acesso pelo Foundry.'));};
    try { img.src=route(src); } catch { img.src=src; }
  });
}

function sheet(w,h){
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}

// Materiais geométricos locais. A mesma semente em todos os clientes.
const tiles=new Map();
function material(mode){
  if(tiles.has(mode)) return tiles.get(mode);
  const tile=sheet(512,512);
  const ctx=tile.getContext('2d');
  let seed=314;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  ctx.fillStyle={metal:'#4e5157',stone:'#817869',wood:'#875b3c',grass:'#60733a',sand:'#d9b582',snow:'#dce8f6',water:'#336981'}[mode];
  ctx.fillRect(0,0,512,512);
  if(['metal','stone','wood'].includes(mode)){
    const h=mode==='wood'?64:mode==='metal'?256:128;
    for(let y=0;y<512;y+=h) for(let x=(y/h%2 && mode!=='metal'?-128:0);x<512;x+=256){
      ctx.fillStyle='rgba(0,0,0,'+random()*.19+')';
      ctx.fillRect(x,y,256,h);
      ctx.strokeStyle='#ffffff42';ctx.strokeRect(x+3,y+3,251,h-5);
      ctx.strokeStyle='#131520be';ctx.lineWidth=3;ctx.strokeRect(x,y,256,h);
      if(mode==='metal') {
        for(const i of [14,242]) for(const j of [14,242]){
          ctx.beginPath();ctx.arc(x+i,y+j,5,0,Math.PI*2);ctx.fillStyle='#242632';ctx.fill();
          ctx.fillStyle='#b5af99';ctx.fillRect(x+i-3,y+j-3,6,2);
        }
        for(let i=32;i<242;i+=24) for(let j=32;j<242;j+=24){
          const dir=(i+j)%48===16?1:-1;
          ctx.beginPath();ctx.moveTo(x+i-5,y+j-dir*6);ctx.lineTo(x+i+5,y+j+dir*6);
          ctx.strokeStyle='#17192988';ctx.stroke();ctx.translate(0,-2);ctx.strokeStyle='#ffffff38';ctx.stroke();ctx.translate(0,2);
        }
      }
    }
  }
  for(let i=0;i<28000;i++){
    const x=random()*512,y=random()*512;
    ctx.fillStyle=random()<.5?'#100e210e':'#fff6ca14';
    const w=mode==='water'||mode==='wood'?1+random()*42:mode==='grass'?4:2;
    const h=mode==='grass'?9:2;
    ctx.fillRect(x,y,w,h);
    if(x+w>512) ctx.fillRect(x-512,y,w,h);
    if(y+h>512) ctx.fillRect(x,y-512,w,h);
  }
  // Relevo periódico em várias escalas para evitar costuras nas repetições.
  const data=ctx.getImageData(0,0,512,512);
  const pixels=data.data;
  const tau=Math.PI*2/512;
  for(let y=0;y<512;y++) for(let x=0;x<512;x++){
    const u=x*tau,v=y*tau;
    const grain=Math.sin(3*u+Math.cos(4*v))*Math.sin(5*v+Math.sin(2*u)) +
      .55*Math.cos(11*u+8*v)*Math.sin(12*v-7*u)+.3*Math.sin(37*u+34*v);
    let light=grain*12+(random()-.5)*14;
    switch(mode){
      case 'wood': light+=8*Math.sin(82*v+3*grain+Math.sin(u));break;
      case 'metal': light+=11*Math.cos(2*u+2*v)+6*Math.sin(204*v);break;
      case 'stone': light+=grain*7+(random()-.5)*22;break;
      case 'grass': light+=Math.sin(176*u+grain*9)*12+grain*10;break;
      case 'water': light+=45*Math.pow(Math.max(0,Math.sin(19*v+2*grain+Math.cos(4*u))),8);break;
      case 'snow': light+=Math.sin(7*v+grain)*8+(random()>.99?33:0);break;
      case 'sand': light+=Math.sin(18*v+2*Math.sin(2*u)+grain)*9;break;
    }
    const i=4*(y*512+x);
    for(let channel=0;channel<3;channel++) pixels[i+channel]+=light;
  }
  ctx.putImageData(data,0,0);
  tiles.set(mode,tile);
  return tile;
}

// A prévia e o palco usam a mesma projeção. Uma faixa por linha, sem trabalho por quadro.
export function paintFloor(out,bg,o,custom){
  const {width:w,height:h}=out;
  const ctx=out.getContext('2d');
  ctx.clearRect(0,0,w,h);
  if(o.mode==='off') return ctx.drawImage(bg,0,0,w,h);
  const auto=o.mode==='auto';
  const depth=Math.round(h*o.height/100), horizon=h-depth;
  const blend=Math.round(depth*o.fade/100);
  const k=o.perspective*.023;
  const src=auto?bg:o.mode==='custom'?custom:material(o.mode);
  const cut=auto?src.height*(1-o.sample/100):0;
  const floor=sheet(w,depth),layer=floor.getContext('2d');
  // O fundo inteiro mantém sua escala e sua posição. Só o piso é projetado.
  ctx.drawImage(bg,0,0,w,h);
  const tileWidth=w/o.repeat;
  const pattern=auto?null:layer.createPattern(src,'repeat');
  if(pattern) layer.fillStyle=pattern;
  for(let y=0;y<depth;y++){
    const t=y/depth;
    // Suavizar o início da extensão para manter linhas contínuas na junção.
    const f=auto && blend ? t*Math.min(1,y/blend) : t;
    const scale=1+k*f;
    if(auto){
      const sy=cut+(src.height-cut)*t*(1+k*.35)/(1+k*.35*t);
      const slice=src.width/scale;
      layer.drawImage(src,(src.width-slice)/2,sy,slice,Math.min(src.height-sy,Math.max(1,(src.height-cut)/depth)),0,y,w,1);
    } else {
      const zoom=tileWidth*scale/src.width;
      const v=y*(1+k)/scale;
      layer.setTransform(zoom,0,0,zoom,w/2,y-v*scale);
      layer.fillRect(-w/(2*zoom),v*scale/zoom,w/zoom,1/zoom);
    }
  }
  layer.resetTransform();
  if(o.tint && !auto){
    const swatch=sheet(1,1),sample=swatch.getContext('2d');
    sample.drawImage(bg,0,bg.height*.8,bg.width,bg.height*.2,0,0,1,1);
    layer.globalAlpha=.32;
    layer.drawImage(swatch,0,0,w,depth);
    layer.globalAlpha=1;
  }
  const shade=layer.createLinearGradient(0,0,0,depth);
  shade.addColorStop(0,'rgba(5,6,15,'+(auto?0:o.shade/200)+')');
  shade.addColorStop(1,'rgba(5,6,15,'+o.shade/100+')');
  layer.fillStyle=shade;layer.fillRect(0,0,w,depth);
  if(blend){
    const mask=layer.createLinearGradient(0,0,0,blend);
    mask.addColorStop(0,'transparent');mask.addColorStop(1,'black');
    layer.globalCompositeOperation='destination-in';
    layer.fillStyle=mask;layer.fillRect(0,0,w,depth);
  }
  ctx.drawImage(floor,0,horizon);
}

export async function composeFloor(src,o,rect){
  const [bg,tile]=await Promise.all([loadStill(src),o.mode==='custom'?loadStill(o.tile):null]);
  const scale=Math.min(1,3072/rect.width,2048/rect.height);
  const out=sheet(Math.round(rect.width*scale),Math.round(rect.height*scale));
  paintFloor(out,bg,o,tile);
  return out;
}
