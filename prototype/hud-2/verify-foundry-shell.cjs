const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const assert = require('node:assert/strict');
const html='<!doctype html><meta charset="utf-8"><style>button{height:32px;overflow:hidden}body{background:#948e82}</style><link rel="stylesheet" href="/styles/tokens.css"><link rel="stylesheet" href="/styles/otherside.css"><link rel="stylesheet" href="/styles/shell.css"><link rel="stylesheet" href="/styles/hud2.css"><link rel="stylesheet" href="/styles/cartografia.css"><link rel="stylesheet" href="/styles/arcade.css"><div id="osc-root"></div>';
async function run() {
 const root=resolve(__dirname,'../..');
 const srv=createServer(async(req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  try { const path=resolve(root,'.'+req.url); if(!path.startsWith(root+'/'))throw Error();
   res.setHeader('Content-Type',{'.png':'image/png','.svg':'image/svg+xml','.css':'text/css','.mjs':'text/javascript','.woff2':'font/woff2'}[extname(path)]||'application/octet-stream');
   res.end(await readFile(path));
  } catch { res.statusCode=404;res.end(); }
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 let br;
 try {
 br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
 const page=await br.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+srv.address().port);
 await page.evaluate(async()=>{
  const { Shell }=await import('/scripts/features/shell/shell.mjs');
  const { Results }=await import('/scripts/features/shell/results.mjs');
  window.game={socket:{on(){},emit(){}},user:{id:'test-gm',isGM:true},settings:{get:(_id,key)=>window.config[key]}};
  window.config={enabled:true,hud2Theme:'cartografia'};
  window.canvas={scene:null};
  window.Hooks={on(){}};
  window.ui={sidebar:{expand(){window.chatOpened=true},changeTab(){}}};
  const root=document.querySelector('#osc-root');
  Shell.init(root);
  Shell.measure=()=>{};
  Shell.syncChat=()=>{};
  Shell.register('combat',{priority:30,active:()=>!window.travelMode,strip:()=>({label:'RODADA 3 · VEZ DOS HERÓIS',round:3,side:'VEZ DOS HERÓIS'})});
  Shell.register('explore',{priority:10,active:()=>!!window.travelMode,
   strip:()=>({label:'EXPLORAÇÃO · MAPA - OTHERSIDE',scene:'Mapa - OtherSide',right:'☀ DIA 1 · MANHÃ'}),
   gm:()=>({title:'EXPLORAÇÃO',items:[
     {x:'roll', label:'ROLAR VIAGEM', main:true}, {x:'period',label:'AVANÇAR PERÍODO'},
     {x:'rest',label:'DESCANSO → MANHÃ'}, {x:'editor',label:'EDITOR'}, {x:'lock',label:'TRAVAR MAPA'},
     {x:'asplayer',label:'VER COMO JOGADOR'}]}),
   onClick:e=>{window.lastTravelAction=e.target.closest('[data-x]')?.dataset.x;}
  });
  Results.init(root);
  window.draw=(sidebar=0,settings={},gm=true)=>{
   Object.assign(window.config,settings);
   game.user.isGM=gm;
   root.style.setProperty('--sh-r',sidebar+'px');
   Shell.render();
   Results.cur={title:'Um nome de habilidade bem comprido para testar mais de uma linha ao renderizar o resultado da ação',total:13,rows:Array.from({length:32},(_,i)=>({name:'Nome de alvo longo para teste de quebra de linha '+i,result:i%2?'hit':'miss',label:'APLICAR',tip:'',action:'applyDamage'}))};
   if (window.travelMode) Results.close();
   else Results.render();
  };
 });
 let count=0;
 for(const [width,height] of [[1920,1009],[1366,768],[1920,1080],[2560,1600],[1024,768]]) {
  await page.setViewportSize({width,height});
  for(const margin of [0,340]) for(const gm of [true,false]) {
   await page.evaluate(([margin,gm])=>window.draw(margin,{hud2Theme:'cartografia'},gm),[margin,gm]);
   assert.equal(await page.locator('.osc-h2-turn').isVisible(),true);
   assert.equal(await page.locator('.osc-z1-tabs').isVisible(),gm);
   const geometry=await page.evaluate((margin)=>{
    const b=document.querySelector('.osc-ap').getBoundingClientRect(), z=document.querySelector('.osc-z1').getBoundingClientRect();
    const rows=document.querySelector('.osc-ap-rows');
    return {contained:[b,z].every(r=>r.left>=-1&&r.right<=innerWidth-margin+1&&r.bottom<=innerHeight+1),
     apart:z.bottom<=b.top,scrollable:rows.scrollHeight>rows.clientHeight,
     footerVisible:document.querySelector('.osc-ap-foot').getBoundingClientRect().bottom<=b.bottom+1};
   },margin);
   assert.deepEqual(geometry,{contained:true,apart:true,scrollable:width<=1920?true:geometry.scrollable,footerVisible:true},JSON.stringify({width,margin,gm}));
   count++;
  }
 }
 await page.getByRole('button',{name:'VER NO CHAT'}).click();
 assert.equal(await page.evaluate(()=>window.chatOpened),true);
 await page.getByRole('button',{name:'FECHAR'}).click();
 assert.equal(await page.locator('.osc-ap').isVisible(),false);
 await page.evaluate(()=>window.draw(0,{hud2Theme:'legacy'}));
 assert.equal(await page.locator('.osc-h2-turn').count(),0);
 assert.equal(await page.locator('.osc-z1-label').isVisible(),true);
 await page.evaluate(()=>{window.draw(0,{hud2Theme:'cartografia'},false);document.querySelector('#osc-root').dataset.stream='1'});
 assert.equal(await page.locator('.osc-ap').isVisible(),false);
 assert.deepEqual(errors,[]);
 await page.evaluate(()=>{
  window.travelMode=true;
  const root=document.querySelector('#osc-root');
  delete root.dataset.stream;
  root.insertAdjacentHTML('beforeend','<div class="osc-z2"><div class="osc-xpn"><div class="osc-xk">HEXÁGONO ATUAL</div><div class="osc-xterr">CAMPO · BAIXO</div><div class="osc-xk">TESTE DE VIAGEM · NO PRÓXIMO PASSO</div><div class="osc-xdie"><b>d8</b></div><div class="osc-xmods">Nenhum poder de viagem no grupo</div></div><details class="osc-xpn"><summary>Diário</summary></details></div><div class="osc-z5 osc-xvote">CLIQUE NUM HEXÁGONO VIZINHO PARA MOVER · 0/0</div>');
 });
 let travelCount=0;
 for(const [width,height] of [[1920,1009],[1366,768],[1920,1080],[2560,1600],[1024,768]]) {
  await page.setViewportSize({width,height});
  for(const margin of [0,300]){
   await page.evaluate(margin=>window.draw(margin,{hud2Theme:'cartografia'},true),margin);
   assert.equal(await page.locator('.osc-h2-scene').innerText(),'Mapa - OtherSide');
   assert.equal(await page.locator('.osc-h2-group').count(),2);
   const buttons=page.locator('.osc-z3 .osc-sb');
   assert.deepEqual(await buttons.evaluateAll(bs=>bs.map(b=>b.dataset.x||b.dataset.act||b.dataset.sh)),['roll','period','rest','editor','lock','asplayer','openforge','addheroes','endsession','conversa','gcheck','gear']);
   for (const b of await buttons.all()) {
    const metrics=await b.evaluate(el=>{
     const on=document.createRange();on.selectNodeContents(el);
     const textBounds=on.getBoundingClientRect(), box=el.getBoundingClientRect(), css=getComputedStyle(el);
     return {clip:css.clipPath,inside:textBounds.top>=box.top-1&&textBounds.left>=box.left-1&&textBounds.bottom<=box.bottom+1&&textBounds.right<=box.right+1};
    });
    assert.deepEqual(metrics,{clip:'none',inside:true},JSON.stringify({width,margin,label:await b.innerText()}));
   }
   const geom=await page.evaluate((margin)=>{
    const side=document.querySelector('.osc-z3').getBoundingClientRect(), left=document.querySelector('.osc-z2').getBoundingClientRect(), top=document.querySelector('.osc-z1').getBoundingClientRect();
    return {separate:left.right<side.left,within:side.right<=innerWidth-margin+1,below:top.bottom<=side.top+1};
   },margin);
   assert.deepEqual(geom,{separate:true,within:true,below:true});
   await page.getByRole('button',{name:'Avançar período'}).click({timeout:2500});
   assert.equal(await page.evaluate(()=>window.lastTravelAction),'period');
   if(process.env.HUD_CAPTURE && width===1920 && !margin) await page.screenshot({path:process.env.HUD_CAPTURE});
   travelCount++;
  }
 }
 await page.evaluate(()=>window.draw(300,{hud2Theme:'cartografia'},false));
 assert.equal(await page.locator('.osc-z3').isVisible(),false);
 await page.evaluate(()=>window.draw(300,{hud2Theme:'legacy'},true));
 assert.equal(await page.locator('.osc-h2-group').count(),0);
 assert.equal(await page.getByRole('button',{name:'AVANÇAR PERÍODO'}).isVisible(),true);
 await page.setViewportSize({width:1920,height:1009});
 await page.evaluate(async()=>{
  const {installPortraitFallback}=await import('/scripts/art-fit.mjs');
  const {Interlude}=await import('/scripts/features/interlude/interlude.mjs');
  const {Shell}=await import('/scripts/features/shell/shell.mjs');
  const root=document.querySelector('#osc-root');
  installPortraitFallback(root);
  root.querySelectorAll(".osc-z2,.osc-xvote").forEach(el=>el.remove());
  window.draw(350,{hud2Theme:'cartografia',interlude:{on:true},sfxVolume:0},true);
  root.style.setProperty('--sh-t','44px');
  root.style.setProperty('--sh-l','88px');
  root.insertAdjacentHTML('beforeend','<div id="osc-stage">Combate</div>');
  game.actors=['Cain_13','L.K.','Luna_gacha0612','Sorreio','SussuBean'].map((name,i)=>({
   id:String(i),name,type:'character',isOwner:true,hasPlayerOwner:true,getFlag:()=>null,img:'/missing.png',
   system:{resources:{hp:{value:31,max:40},mp:{value:40,max:45},ip:{value:6,max:6}}}
  }));
  game.actors.get=id=>game.actors.find(h=>h.id===id);
  game.settings.set=async(_id,k,v)=>{window.config[k]=v};
  window.Hooks.callAll=()=>{};
  game.socket={on(){}};
  Interlude.init(root);
  Shell.render();
  Interlude.refresh();
  document.body.style.background='url(/styles/camp.png) center/cover fixed';
  window.rest=Interlude;
  game.user.active=true;
  game.users={activeGM:game.user,get:()=>game.user};
  window.foundry={utils:{randomID:()=>"test"}};
  window.ChatMessage={create:async()=>{}};
  for(const a of game.actors){
    a.flags={};
    a.getFlag=(_,k)=>a.flags[k];
    a.setFlag=async(_,k,v)=>{a.flags[k]=v;Interlude.refresh()};
  }
  game.settings.set=async(_,k,v)=>{config[k]=v;Interlude.refresh()};
 });
 await page.waitForFunction(()=>[...document.querySelectorAll('.osc-il-hero img')].every(i=>i.naturalWidth>0),null,{timeout:3000});
 assert.equal(await page.locator('.osc-il-hero').count(),5);
 assert.equal(await page.locator('#osc-stage').isVisible(),false);
 assert.equal(await page.locator('.osc-il-own:visible').count(),0);
 assert.equal(await page.locator('.osc-il-bar.hp span').first().innerText(),'PV 31/40');
 if(process.env.HUD_CAPTURE) await page.screenshot({path:process.env.HUD_CAPTURE+'.rest.png'});
 await page.evaluate(()=>{config.hud2Theme="arcade";document.querySelector("#osc-root").dataset.hud2Theme="arcade";window.rest.refresh()});
 await page.waitForTimeout(350);
 if(process.env.HUD_CAPTURE) await page.screenshot({path:process.env.HUD_CAPTURE+".neon.png"});
 const cards=await page.locator(".osc-il-hero").evaluateAll(els=>els.map(el=>el.getBoundingClientRect().y));
 assert.ok(cards.every(y=>y===cards[0] && y>page.viewportSize().height/2));
 await page.locator('[data-actor="members"]').click({timeout:1800});
 await page.locator('[name="member"][value="4"]').uncheck({timeout:1800});
 await page.locator('[data-il="members"]').click({timeout:1800});
 assert.equal(await page.locator('.osc-il-hero').count(),4);
 await page.locator('.osc-camp-pick[data-actor="2"]').click({timeout:2500});
 await page.evaluate(()=>window.rest.refresh());
 assert.equal(await page.locator('[data-box="2"]').isVisible(),true);
 for(const width of [1366,1920,2560]){
  await page.setViewportSize({width,height:width===1366?768:1009});
  assert.ok(await page.locator('.osc-camp-sheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await page.locator(".osc-camp-sheet").evaluate(el=>el.getBoundingClientRect().right<=document.querySelector(".osc-z3").getBoundingClientRect().left));
 }
 await page.setViewportSize({width:1366,height:768});
 if(process.env.HUD_CAPTURE) await page.screenshot({path:process.env.HUD_CAPTURE+'.camp.png'});
 await page.locator('[name="training"][value="double"]').check({timeout:1800});
 await page.locator('[name="training"][value="map"]').check({timeout:1800});
 assert.match(await page.locator('.camp-preview').textContent(),/Refaça um teste/);
 assert.equal(await page.locator('[data-il="color"]').isVisible(),true);
 await page.locator('[data-il="train"]').click({timeout:1800});
 await page.locator('[data-activity="double"] summary').click({timeout:1800});
 assert.equal(await page.locator('[data-activity="double"] option').count(),3);
 assert.equal(await page.locator('[data-activity="double"] [data-il="act"]').isDisabled(),true);
 await page.locator('[data-il="rested"]').click({timeout:1800});
 await page.locator('[data-activity="double"] summary').click({timeout:1800});
 await page.locator('[data-activity="double"] [data-il="act"]').click({timeout:1800});
 await page.waitForSelector('.camp-done',{timeout:2000});
 assert.equal(await page.evaluate(()=>game.actors[0].flags.camp[0].key),'double');
 assert.equal(await page.evaluate(async()=>{
   const {campSheet}=await import('/scripts/features/interlude/interlude.mjs');
   const el=document.createElement('div');
   el.innerHTML='<header class="sheet-header"><div class="header-fields"></div></header>';
   const app={element:el,actor:game.actors[0]};
   campSheet(app);campSheet(app);
   return el.querySelectorAll('.osc-sheet-camp').length;
 }),1);
 await page.locator('.osc-benefits summary').click({timeout:1800});
 await page.locator('.osc-benefits [data-il="used"]').click({timeout:1800});
 await page.waitForSelector('.osc-benefits',{state:'hidden',timeout:1800});
 await page.getByLabel('Fechar ações').click({timeout:2000});
 await page.locator('[data-actor="exp"]').click({timeout:2000});
 assert.equal(await page.locator('[data-box="exp"]').isVisible(),true);
 await page.locator('[name="fab"]').fill('8',{timeout:1800});
 assert.equal(await page.locator('[data-box="exp"] output').textContent(),'7 EXP cada');
 await page.locator('[name="xpMember"][value="4"]').check({timeout:1800});
 assert.equal(await page.locator('[data-box="exp"] output').textContent(),'6 EXP cada');
 await page.evaluate(async()=>{
  game.user.isGM=false;
  game.actors[0].isOwner=false;
  window.rest.refresh();
  const {openPersonalize}=await import('/scripts/personal.mjs');
  openPersonalize(()=>{});
 });
 assert.equal(await page.locator('.osc-il-gm,[data-box="0"]').count(),0);
 await page.getByLabel('Estilo da HUD').selectOption('legacy',{timeout:2500});
 await page.locator('.osc-pz [data-a="save"]').click({timeout:2500});
 assert.equal(await page.evaluate(()=>window.config.hud2Theme),'legacy');
 console.log('Descanso, retratos de reserva, permissões e seletor da HUD OK');
 await page.setViewportSize({width:1920,height:1009});
 await page.evaluate(async()=>{
  const {TravelEvents}=await import('/scripts/features/travel-events/travel-events.mjs');
  const {CutIn}=await import('/scripts/cutin.mjs');
  window.config.interlude.on=false;
  window.rest.refresh();
  window.draw(350,{hud2Theme:'cartografia'},true);
  const root=document.querySelector('#osc-root');
  const event=document.createElement('section');
  event.className='osc-xev danger osc-z4';
  event.innerHTML='<div class="osc-xev-band">Teste de viagem</div><div class="osc-xev-title">Perigo!</div>'+TravelEvents.html(TravelEvents.fresh('perigo',game.actors),game.actors,[]);
  root.append(event);
  window.testTurn=()=>{
   event.remove();
   window.travelMode=false;
   window.draw(350,{hud2Theme:'cartografia'},true);
   const stage=document.querySelector('#osc-stage');
   stage.style.cssText='width:1450px;height:920px;left:88px;top:44px';
   stage.innerHTML='<div class="osc-def" data-n="3">'+['Luna','Cain','Maya'].map(name=>'<div class="osc-def-p"><div class="osc-def-win"></div><span class="osc-def-tag is-aim">NA MIRA</span><div class="osc-def-plate"><b>'+name+'</b></div></div>').join('')+'</div>';
   CutIn.init();
   CutIn.play('hero',{actor:game.actors[2],id:'hero'});
  };
 });
 assert.equal(await page.locator('.osc-xte-chips button').count(),5);
 assert.ok(await page.locator('.osc-xev').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await page.evaluate(()=>window.testTurn());
 await page.waitForSelector('.osc-ci-hero .osc-ci-art img',{timeout:3000});
 await page.waitForFunction(()=>document.querySelector('.osc-ci-hero .osc-ci-art img')?.naturalWidth>0,null,{timeout:2500});
 assert.ok(await page.locator('.osc-def .osc-def-p').evaluateAll(els=>els.length===3&&els.every((el,i)=>!i||el.getBoundingClientRect().left>=els[i-1].getBoundingClientRect().right)));
 await page.waitForFunction(()=>{const e=document.querySelector(".osc-ci-hero.is-play");return e && +getComputedStyle(e).opacity>.95 && +getComputedStyle(e.querySelector(".osc-ci-b1")).opacity>.95},null,{timeout:2500});
 if(process.env.HUD_CAPTURE) await page.screenshot({path:process.env.HUD_CAPTURE+'.turn.png'});
 console.log('Perigo, defesa e abertura de turno OK');
 assert.deepEqual(errors,[]);
 console.log(travelCount+' configurações de Exploração: rótulos completos, ações preservadas, papel e opt-out OK');
 console.log(count+' configurações do Shell e Results no Chromium com Foundry simulado; chat, fechamento, opt-out e transmissão OK');
 }finally{if(br)await br.close();srv.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
