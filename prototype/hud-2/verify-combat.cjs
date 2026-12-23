const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const assert = require('node:assert/strict');
const html='<!doctype html><meta charset="utf-8"><style>button{height:32px;overflow:hidden}body{background:#948e82}</style><link rel="stylesheet" href="/styles/tokens.css"><link rel="stylesheet" href="/styles/otherside.css"><link rel="stylesheet" href="/styles/shell.css"><link rel="stylesheet" href="/styles/hud2.css"><link rel="stylesheet" href="/styles/cartografia.css"><link rel="stylesheet" href="/styles/arcade.css"><link rel="stylesheet" href="/styles/horizon.css"><link rel="stylesheet" href="/styles/leque.css"><div id="osc-root"></div>';
async function run() {
 const root=resolve(process.env.LEQUE_BASE||resolve(__dirname,'../..'));
 const srv=createServer(async(req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(process.env.LEQUE_TEST&&!process.env.LEQUE_BASE?html.replace('<div id=','<link rel="stylesheet" href="/styles/leque.css"><div id='):html);return;}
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
 page.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(0,300))});
 page.setDefaultTimeout(6000);
 await page.setViewportSize({width:1920,height:1009});
 await page.evaluate(async()=>{
   const {Stage}=await import('/scripts/stage.mjs');
   const {Shell}=await import('/scripts/features/shell/shell.mjs');
   const {Results}=await import('/scripts/features/shell/results.mjs');
   window.config={enabled:true,hud2Theme:'arcade',sfxVolume:0,chatCombat:false,bigText:true};
   window.CONFIG={statusEffects:[]};
   window.canvas={ready:true,tokens:{placeables:[],get:()=>null},scene:null};
   window.Hooks={on(){},callAll(){}};
   window.foundry={utils:{deepClone:structuredClone},applications:{api:{}}};
   window.ui={sidebar:{},notifications:{warn:console.warn,info:msg=>window.notice=msg,error:console.error}};
   document.body.innerHTML='<div id="sidebar" style="position:fixed;right:0;width:330px;height:100%"></div><div id="scene-controls" style="height:300px;width:86px"></div>';
   document.body.style.background='url(/styles/arena.png) center/cover fixed';
   const spell=(name,damage)=>({type:'spell',id:name,name,system:{cost:{amount:10},targeting:{rule:'multiple',max:3},description:'Uma língua de fogo atinge os alvos escolhidos, causando dano de fogo.',rollInfo:{damage:{type:{value:'fire'},hasDamage:{value:damage}}}}});
   const cs=['Luna_gacha0612','Cain_13','SussuBean','Sorreio','Harpy','Orc Hunter','Harpy','Orc Hunter'].map((name,i)=>{
     const id=String(i), hero=i<4;
     const actor={name,id,uuid:'Actor.'+id,type:hero?'character':'npc',isOwner:true,items:[],statuses:new Set(),img:'/styles/portrait.svg',effects:[],
       getFlag:(_,k)=>k==='color'?['#ff3c50','#73ec9e','#ffa34c','#a784ff'][i]:null,
       itemTypes:{spell:[spell('Vortex',true),spell('Cura',false)],basic:[{name:'Garra',id:'attack',type:'basic',system:{description:'Uma garra.'}}]},
       system:{resources:{hp:{value:i===4?0:41,max:60},mp:{value:51,max:61},ip:{value:6,max:6},fp:{value:2}},rank:{value:'soldier'}}};
     return {actor,id,name,totalTurns:1,faction:hero?'friendly':'hostile'};
   });
   cs[5].actor.system.villain={value:'supreme'};cs[5].actor.system.resources.fp.value=15;cs[5].totalTurns=3;
   cs[6].actor.system.resources.mp.max=0;cs[6].actor.system.rank.value='elite';
   cs.forEach(c=>c.actor.system.level={value:10});
   cs.get=id=>cs.find(c=>c.id===id);
   const combat={id:'test',round:2,started:true,combatants:cs,isTurnStarted:true,combatant:cs[0],countTurnsLeft:()=>Object.fromEntries(cs.map(c=>[c.id,1])),system:{currentTurn:'friendly'}};
   window.game={combat,user:{id:'test',isGM:true,targets:new Set()},users:[],socket:{on(){},emit(){}},settings:{get:(_,k)=>config[k]},modules:new Map()};
   window.fromUuidSync=id=>cs.find(c=>c.actor.uuid===id)?.actor;
   window.test={Stage,Shell,Results};
   Stage.init();
   Shell.render();
   Stage.render();
 });
 const click=sel=>page.locator(sel).first().click();
 const shot=async id=>{if(process.env.HUD_CAPTURE)await page.screenshot({path:process.env.HUD_CAPTURE+id+'.png'})};
 if(process.env.LEQUE_TEST){
   await require('./verify-leque.cjs').verify(page,br);
   assert.deepEqual(errors,[]);
   return;
 }
 if(process.env.SETTINGS){
   page.setDefaultTimeout(3500);
   await page.setViewportSize({width:1600,height:900});
   await page.evaluate(async()=>{
     game.users.activeGM=game.user;foundry.utils.deepClone=v=>structuredClone(v);
     game.settings.set=async(_,k,v)=>{config[k]=structuredClone(v);test.Stage.refresh()};
     game.settings.sheet={render:async()=>{},changeTab:(k,g)=>window.category=[k,g]};
     config.heroColors=false;config.tableLayout='original';config.theme='otherside';
     test.Stage.render();test.Shell.render();
   });
   await click('[data-sh=gear]');
   await click('.osc-z3-gear [data-act=settings]');
   assert.deepEqual(await page.evaluate(()=>window.category),['otherside-modulo-fu','categories']);
   await click('.osc-z3-gear [data-act=layout]');
   assert.equal(await page.evaluate(()=>test.Stage.layoutMode),true);
   await click('.osc-z3-gear [data-act=layout]');
   await click('.osc-z3-gear [data-act=personal]');
   const check=await page.evaluate(async()=>{
     const q=s=>document.querySelector(s), root=q('#osc-root');
     const change=(sel,v)=>{
       const el=q('.osc-pz '+sel);
       if(typeof v==='boolean')el.checked=v;else el.value=v;
       el.dispatchEvent(new Event('input',{bubbles:true}));
       test.Stage.render();test.Shell.render();
     };
     const themes=[...q('[data-k=theme]').options].map(o=>o.value).filter(Boolean);
     let cases=0;
     for(const layout of ['original','horizon']){
       config.tableLayout=layout;
       for(const opt of q('[data-hud-style]').options){
         change('[data-hud-style]',opt.value);
         if((root.dataset.hud2Theme||'legacy')!==opt.value)throw Error('estilo '+opt.value);
         const surfaces=new Set();
         for(const theme of themes){
           change('[data-k=theme]',theme);
           const css=getComputedStyle(q('.osc-z3'));
           surfaces.add(css.backgroundColor+css.backgroundImage);
           if(!getComputedStyle(root).getPropertyValue('--life').trim())throw Error(theme);
           cases++;
         }
         if(surfaces.size!==10)throw Error([layout,opt.value,surfaces.size,...surfaces].join(' '));
       }
     }
     if(q('.osc-z3-gear [data-act=layout]'))throw Error('posição vertical');
     config.tableLayout='original';
     change('[data-hud-style]','azul');
     change('[data-k=theme]','terminal');
     for(const [k,prop] of Object.entries({life:'--life',mana:'--mana',accent:'--accent',accent2:'--rgb-b'})){
       change('[data-theme-color='+k+']',false);change('[data-k='+k+']','#134abc');
       if(getComputedStyle(root).getPropertyValue(prop).trim()!=='#134abc')throw Error(k);
     }
     change('[data-hide=strip]',true);
     if(q('.osc-h2-turn').getClientRects().length)throw Error('faixa');
     change('[data-s=uiScale]',75);change('[data-s=bigText]',false);
     change('[data-k=opacity]',60);change('[data-k=corners]','round');
     change('[data-k=fText]','system');change('[data-k=glitch]','off');
     change('[data-fx=sfxVolume]',25);change('[data-fx=reduceFx]',true);change('[data-fx=showCutIns]',false);
     return cases;
   });
   assert.equal(check,100);
   await click('.osc-pz [data-a=save]');
   await page.waitForFunction(()=>config.showCutIns===false);
   assert.deepEqual(await page.evaluate(()=>[config.personal.theme,config.personal.opacity,config.personal.hide.strip,config.hud2Theme,config.uiScale,config.bigText,config.sfxVolume,config.reduceFx,config.gmPersonal._hud2Theme]),['terminal',60,true,'azul',75,false,25,true,'azul']);
   await click('.osc-z3-gear [data-act=personal]');
   await click('.osc-pz [data-a=reset]');
   await page.waitForSelector('#osc-root[data-hud2-theme=arcade][data-theme=otherside]',{state:'attached'});
   await click('.osc-pz [data-a=cancel]');
   await page.waitForSelector('#osc-root[data-hud2-theme=azul][data-theme=terminal]',{state:'attached'});
   assert.deepEqual(await page.evaluate(()=>{
     const events=[];
     ui.sidebar={expanded:true,collapse(){events.push('close')},expand(){events.push('open')}};
     config.chatCombat=true;test.Shell.render();
     config.chatCombat=false;test.Shell.render();
     return events;
   }),['close','open']);
   assert.deepEqual(await page.evaluate(async()=>{
     const {registerAppearance}=await import('/scripts/personal.mjs');
     const {pset,getPersonal}=await import('/scripts/personal.mjs');
     config.hud2Theme='legacy';config.personal={theme:'mono'};
     config.streamUser=game.user.id;game.user.isGM=false;
     const inherited=[pset('hud2Theme'),getPersonal().theme];
     config.streamFollowsGm=false;
     const local=[pset('hud2Theme'),getPersonal().theme];
     config.streamUser='';
     foundry.applications.api.ApplicationV2=class {};
     game.settings.registerMenu=(_,id,m)=>{if(id==='appearance'&&!m.restricted)new m.type().render()};
     registerAppearance(()=>test.Stage.refresh());
     return [...inherited,...local,document.querySelector('.osc-pz [data-k=theme]').value];
   }),['azul','terminal','legacy','mono','mono']);
   assert.deepEqual(errors,[]);
   console.log('Ajustes OK · 100 combinações, cores, comandos, salvar, padrão, cancelar, chat');
   return;
 }
 if(process.env.FIXES){
   page.setDefaultTimeout(6000);
   await page.setViewportSize({width:1366,height:768});
   await page.evaluate(async()=>{
     const b=game.combat;
     b.combatant=b.combatants[5];b.system.currentTurn='hostile';
     b.combatant.actor.name='Griffon';
     b.combatant.actor.itemTypes.skill=[{type:'skill',name:'Swoop',id:'swoop',system:{description:'Apply @UUID[Compendium.example.Item.42]{Grabbed} to the target.'}}];
     game.users.activeGM=game.user;
     window.stats=await import('/scripts/battle-stats.mjs');
     const {CutIn}=await import('/scripts/cutin.mjs');
     window.cut=CutIn;CutIn.init();
   });
   for(const layout of ['original','horizon']){
     await page.evaluate(l=>{config.tableLayout=l;test.Shell.render();test.Stage.refresh()},layout);
     await page.waitForTimeout(500);
     await click('.osc-gm [data-cat=skills]');
     await click('[data-key=swoop]');
     await page.waitForSelector(".osc-detail:not([hidden]) [data-act=executeAction]");
     const lore=await page.locator('.osc-detail').textContent();
     assert.ok(lore.includes('Grabbed')&&!lore.includes('@UUID'));
     await click('[data-act=executeAction]');
     await page.waitForTimeout(300);
     assert.equal(await page.locator('.osc-target-options:not([open])').count(),2);
     await click('[data-group=foe] summary');
     await click('[data-group=foe] .osc-trow[data-key="2"]');
     await click('[data-group=ally] summary');
     await click('[data-group=ally] .osc-trow[data-key="6"]');
     await page.waitForFunction(()=>document.querySelectorAll(".osc-trow.is-on").length===2);
     assert.equal(await page.locator('.osc-trow.is-on').count(),2);
     assert.ok(await page.locator('[data-act=confirm]').isEnabled());
     await shot(layout+'-swoop');
     await click('[data-act=back]');
     await click('.osc-gm [data-key=attack]');
     await click('[data-act=executeAction]');
     await click('[data-act=draw]');
     await click('[data-act=manual]');
     assert.equal(await page.locator('.osc-target-options:not([open])').count(),2);
     await click('[data-act=back]');
     await page.evaluate(()=>cut.debugSkill('CLAW','/styles/portrait.svg'));
     await page.waitForSelector('.osc-ci-skill .osc-ci-strip');
     await page.waitForTimeout(500);
     const strip=await page.locator('.osc-ci-skill .osc-ci-strip').boundingBox();
     const stage=await page.locator('#osc-stage').boundingBox();
     assert.ok(Math.abs(strip.y+strip.height/2-stage.y-stage.height/2)<2);
     await shot(layout+'-faixa');
     await page.waitForSelector('.osc-ci-skill',{state:'hidden'});
     await page.evaluate(()=>{
       const b=game.combat;
       b.combatants.slice(4).forEach(c=>c.defeated=true);
       b.getFlag=(_,k)=>k==='battleResolution'?{pending:true,outcome:'win'}:null;
       stats.renderReview();
     });
     assert.equal(await page.locator('#osc-stage #osc-resolution button').count(),2);
     await shot(layout+'-fim');
     await page.evaluate(()=>{game.users.activeGM={id:'other'};game.combat.combatants[5].hidden=true;stats.renderReview()});
     assert.equal(await page.locator('#osc-resolution button').count(),0);
     assert.ok(!(await page.locator('#osc-resolution').textContent()).includes('Griffon'));
     await page.evaluate(()=>{
       game.users.activeGM=game.user;
       game.combat.combatants.slice(4).forEach(c=>{c.defeated=false;c.hidden=false;});
       stats.renderReview();test.Stage.gm.openCat=null;test.Stage.refresh();
     });
     assert.equal(await page.locator('#osc-resolution').count(),0);
     console.log(layout,'Swoop, sorteio, faixa e desfecho OK');
   }
   assert.deepEqual(errors,[]);
   return;
 }
 if(process.env.REVIEW){
   page.setDefaultTimeout(5000);
   await page.evaluate(()=>{
     const b=game.combat, cs=b.combatants;
     b.combatant=cs[5]; b.system.currentTurn='hostile';
     cs[5].actor.name='Arauto das tempestades do último inverno';
     cs[5].actor.flags={'otherside-modulo-fu':{forge:{draft:{method:'quick',role:'sentinel',boss:'charge',rank:'champion',skills:['auraSlow']}}}};
     document.body.insertAdjacentHTML('afterbegin','<section id="chat-notifications" style="position:fixed;right:54px;top:20px;width:300px;height:400px"></section>');
   });
   for(const layout of ['original','horizon']) for(const [width,height] of [[1366,768],[1920,1080]]) for(const sidebar of [0,310]){
     await page.setViewportSize({width,height});
     await page.evaluate(({sidebar,layout})=>{
       config.tableLayout=layout;
       document.querySelector('#sidebar').style.width=sidebar+'px';
       const cs=game.combat.combatants;
       cs.splice(8);
       if(sidebar) for(let i=8;i<12;i++)cs.push({...cs[7],id:String(i),actor:{...cs[7].actor,id:String(i),uuid:'Actor.'+i}});
       test.Shell.render();test.Stage.refresh();
     },{layout,sidebar});
     await page.waitForTimeout(500);
     const label=layout+width+'-'+sidebar;
     await shot(label);
     const panel=page.locator('.osc-z3');
     const cmd=panel.locator('[data-key="charge"]');
     const end=panel.locator('.osc-grow.is-end');
     assert.equal(await cmd.count(),1,label);
     assert.equal(await panel.locator('[data-act="gmuse"]').count(),0,label);
     assert.ok(await panel.evaluate(p=>p.scrollWidth<=p.clientWidth+1),label+' largura');
     for(const el of [cmd,end]){
       await el.scrollIntoViewIfNeeded();
       await el.click({trial:true});
     }
     const gm=await panel.boundingBox(), party=await page.locator('.osc-cards').boundingBox();
     assert.ok(gm.y>=0&&gm.y+gm.height<=height+1&&party.x+party.width<=width-sidebar+1,JSON.stringify({gm,party,label}));
     assert.ok(gm.y+gm.height<=party.y || gm.x+gm.width<=party.x,label+' sobreposição');
     assert.equal(await page.locator('#chat-notifications').isVisible(),false);
     console.log(label,'OK');
   }
   assert.deepEqual(errors,[]);
   return;
 }
 if(process.env.HORIZON){
   page.setDefaultTimeout(8000);
   await page.evaluate(()=>{
     config.tableLayout='horizon';
     document.body.style.background='url(/styles/arena.png) center/cover fixed';
     document.querySelector('#sidebar').style.width='0px';
     document.querySelector('#scene-controls').style.width='0px';
     document.body.insertAdjacentHTML('afterbegin','<img src="/prototype/hud-2/horizon-scene.svg" style="position:fixed;left:12%;width:56%;top:33%;pointer-events:none">');
     game.combat.combatants.forEach(({actor},i)=>{
       actor.system.resources.hp.value=[41,18,36,47,0,48,39,28][i];
       actor.system.resources.mp.value=[51,29,60,14,0,36,0,45][i];
       if(i>=4) actor.name=i===5?'Guardião do vale':'Sentinela';
     });
     game.user.isGM=false;
     game.user.character=game.combat.combatant.actor;
     test.Stage.refresh();
   });
   const wait=async()=>page.waitForTimeout(410);
   await wait();
   assert.equal(await page.locator('.osc-z3:visible').count(),0);
   await shot('jogador');
   // Compare somente após a entrada do retrato (420 ms). A respiração da imagem é contínua.
   const beforeChat={};
   for(const sel of ['.osc-card','.osc-bust']){
     const el=page.locator(sel).first();
     await el.evaluate(e=>Promise.allSettled(e.getAnimations()
       .filter(a=>Number.isFinite(a.effect.getTiming().iterations)).map(a=>a.finished)));
     beforeChat[sel]=await el.boundingBox();
   }
   await page.evaluate(()=>document.body.insertAdjacentHTML('afterbegin','<section id="chat-notifications" style="position:fixed;right:54px;top:20px;width:300px"><div class="chat-message" style="height:400px">Teste</div></section>'));
   await wait();
   for(const sel of ['.osc-card','.osc-bust']){
     const rect=await page.locator(sel).first().boundingBox();
     assert.ok(rect);assert.equal(await page.locator('#chat-notifications').isVisible(),false);
     assert.deepEqual(rect,beforeChat[sel]);
   }
   await page.evaluate(()=>document.querySelector('#chat-notifications').remove());
   await wait();
   await page.evaluate(()=>{game.user.isGM=true;test.Stage.refresh()});
   await wait();
   await click('.osc-z3-fold');
   await wait();
   await shot('mestre');
   await click('[data-cat="spells"]');
   await wait();
   await shot('spell');
   const spell=await page.locator('.osc-sub').boundingBox();
   assert.ok(spell.y+spell.height<(await page.locator('.osc-fan').boundingBox()).y);
   await click('[data-key="Vortex"]');
   await click('[data-act="executeAction"]');
   await wait();
   assert.equal(await page.locator('.osc-target-options:not([open])').count(),2);
   await page.locator('.osc-card').first().click();
   await wait();
   assert.equal(await page.locator('.osc-card.is-target').count(),1);
   await click('[data-group=foe] summary');
   await click('[data-group=foe] .osc-trow:not(.is-ko)');
   await wait();
     await page.waitForFunction(()=>document.querySelectorAll(".osc-trow.is-on").length===2);
   assert.equal(await page.locator('.osc-trow.is-on').count(),2);
   const box=await page.locator('.osc-pick').boundingBox();
   const confirm=await page.locator('.osc-pick [data-act="confirm"]').boundingBox();
   assert.ok(confirm.y+confirm.height<=box.y+box.height+1);
   await shot('attack');
   await click('.osc-pick [data-act="back"]');
   await click('[data-cat="spells"]');
   await click('[data-key="Cura"]');
   await wait();
   await shot('detail');
   const commands=await page.locator('.osc-fan').boundingBox();
   const panel=await page.locator('.osc-detail').boundingBox();
   assert.ok(commands && panel.y+panel.height<commands.y);
   assert.equal(await page.locator('.osc-desc-txt:visible').count(),0);
   await click('[data-act="executeAction"]');
   for(const i of [1,2,3]) await page.locator('.osc-card').nth(i).click();
   await wait();
   await shot('heal');
   assert.equal(await page.locator('.osc-card.is-target').count(),3);
   await click('.osc-pick [data-act="back"]');
   await wait();
   await click('.osc-z3-fold');
   const closed=await page.locator('.osc-bust').boundingBox();
   await page.evaluate(()=>{document.querySelector('#sidebar').style.width='310px'});
   await wait();
   const opened=await page.locator('.osc-bust').boundingBox();
   assert.ok(opened.x<closed.x-280 && Math.abs(opened.width-closed.width)<1);
   await page.setViewportSize({width:1366,height:768});
   for(const theme of ['arcade','azul','cartografia','legacy']){
     await page.evaluate(t=>{config.hud2Theme=t;test.Shell.render();test.Stage.refresh()},theme);
     await wait();
     await shot(theme);
     const rect=sel=>page.locator(sel).first().boundingBox();
     const [a,b,c,d]=await Promise.all(['.osc-card','.osc-fan','.osc-bust','.osc-z3'].map(rect));
     assert.ok(a.x+a.width<=1056 && b.x+b.width<=c.x && d.x+d.width<=a.x,JSON.stringify({theme,a,b,c,d}));
   }
   await page.evaluate(()=>{config.hud2Theme='arcade';game.combat.system.currentTurn='hostile';game.combat.combatant=game.combat.combatants[5];test.Shell.render();test.Stage.refresh()});
   await wait();
   await shot('inimigo');
   const gm=await page.locator('.osc-z3').boundingBox();
   const roster=await page.locator(".osc-banner").boundingBox();
   assert.ok(gm.x<250 && gm.y>=roster.y+roster.height && gm.y+gm.height<=768,JSON.stringify(gm));
   await click('[data-act="gmuse"]');
   await page.waitForSelector('.osc-detail:not([hidden])');
   await click('[data-act="dismissAction"]');
   for(const ids of [['0'],['0','1','2','3']]){
     await page.evaluate(ids=>{test.Stage.lastTargets=new Set(ids);test.Stage.refresh()},ids);
     await page.waitForTimeout(850);
     const def=await page.locator('.osc-def').boundingBox();
     const party=await page.locator('.osc-cards').boundingBox();
     assert.ok(def && def.x>gm.x+gm.width && def.y>=party.y+party.height && def.x+def.width<=1056,JSON.stringify({gm,def,party}));
     await shot('def'+ids.length);
   }
   await page.evaluate(()=>{config.tableLayout='original';test.Stage.refresh()});
   await wait();
   assert.equal(await page.locator('[data-horizon="1"]').count(),0);
   assert.deepEqual(errors,[]);
   console.log('Horizonte OK');
   return;
 }
 await page.waitForTimeout(450);
 await click('[data-cat="spells"]');
 await page.waitForTimeout(300);
 await shot('menu');
 const look=()=>page.evaluate(()=>{
   const css=selector=>getComputedStyle(document.querySelector(selector));
   return {frame:css('.osc-bust-frame').backgroundImage,plate:css('.osc-bust-plate').backgroundImage,
     tab:css('.osc-z1 .osc-tab.is-on').backgroundImage,cmd:css('.osc-cmd span').backgroundImage,menu:css('.osc-sub-head').backgroundImage};
 });
 const red=await look();
 await page.evaluate(()=>{game.combat.combatants[0].actor.getFlag=(_,key)=>key==='color'?'#73ec9e':null;test.Stage.render()});
 const green=await look();
 for(const key in red)assert.notEqual(red[key],green[key],key);
 await page.evaluate(()=>{game.combat.combatants[0].actor.getFlag=(_,key)=>key==='color'?'#ff3c50':null;test.Stage.render()});
 const menu=await page.locator('.osc-sub').boundingBox();
 const end=await page.locator('.osc-card-endrow').first().boundingBox();
 assert.ok(!end || menu.y+menu.height<end.y || menu.x+menu.width<end.x);
 await click('[data-key="Vortex"]');
 await page.waitForSelector(".osc-detail:not([hidden])");
 const info=await page.locator(".osc-detail").boundingBox();
 const fan=await page.locator(".osc-fan").first().boundingBox();
 assert.ok(info.x>=0 && (info.x+info.width<=fan.x || info.y+info.height<=fan.y),JSON.stringify({info,fan}));
 await click('[data-act="executeAction"]');
 await page.waitForSelector('.osc-tlist');
 assert.equal(await page.locator('.osc-tsec-h').first().innerText(),'INIMIGOS');
 await shot('list');
 await click('[data-group=foe] summary');
 const scroll=await page.locator('.osc-tlist').evaluate(e=>{e.scrollTop=999;return e.scrollTop});
 assert.equal(await page.locator('.osc-target-options:not([open])').count(),1);
 await page.locator('[data-group=foe] .osc-trow').last().click();
 await page.waitForSelector('.osc-trow.is-on');
 assert.equal(await page.locator('.osc-tlist').evaluate(e=>e.scrollTop),scroll);
 await click('[data-act="back"]');
 await click('[data-cat="spells"]');
 await click('[data-key="Cura"]');
 await click('[data-act="executeAction"]');
 await page.waitForSelector('.osc-target-options summary');
 for (const theme of ['azul','cartografia','arcade']) {
   await page.evaluate(theme=>{config.hud2Theme=theme;test.Shell.render();test.Stage.refresh()},theme);
   await page.setViewportSize({width:1366,height:768});
   await page.waitForTimeout(140);
   const btn=await page.locator('.osc-pick [data-act="confirm"]').boundingBox();
   const box=await page.locator('.osc-pick').boundingBox();
   assert.ok(btn.y+btn.height<=box.y+box.height&&box.y+box.height<=768&&box.y>=0);
   for (const index of [1,2,3]) {
     await page.locator('.osc-card').nth(index).click({timeout:3000});
     await page.waitForTimeout(100);
     assert.equal(await page.locator('.osc-card.is-target .osc-card-mark').count(),index);
     assert.equal(await page.locator('.osc-ally-p,.osc-def-p:visible,.osc-trow:visible').count(),0);
     const after=await page.locator('.osc-pick').boundingBox();
     assert.ok(Math.abs(after.x-box.x)<2 && Math.abs(after.y-box.y)<2,JSON.stringify({theme,box,after}));
   }
   await page.locator(".osc-card").nth(2).click();
   await page.waitForFunction(()=>document.querySelectorAll(".osc-card.is-target").length===2);
   await click('.osc-pick [data-act="clear"]');
   await page.waitForSelector(".osc-card.is-target",{state:"detached",timeout:2000});
   assert.equal(await page.locator('.osc-card.is-target').count(),0);
   await click('.osc-target-options summary');
   assert.equal(await page.locator('.osc-tsec-h').first().innerText(),'ALIADOS');
   await click('.osc-target-options summary');
 }
 await click('[data-act="back"]');
 await page.evaluate(()=>{game.combat.combatant=game.combat.combatants[5];test.Stage.refresh()});
 await click('[data-act="gmuse"]');
 await page.waitForSelector('.osc-detail:not([hidden])');
 await shot('gm');
 const detail=await page.locator('.osc-detail').boundingBox();
 const ranks=await page.locator('.osc-roster').boundingBox();
 assert.ok(detail.x>=ranks.x+ranks.width);
 await click('[data-act="dismissAction"]');
 await page.evaluate(()=>{
   game.user.isGM=false;config.streamMode=true;test.Stage.refresh();
 });
 await page.setViewportSize({width:1920,height:1080});
 await page.waitForTimeout(250);
 await shot('obs');
 assert.ok(await page.locator(".osc-card-in").evaluateAll(cards=>cards.length>0 && cards.every(c=>c.querySelector(".osc-card-head").getBoundingClientRect().right<=c.querySelector(".osc-pf").getBoundingClientRect().left)));
 await page.evaluate(()=>{
   test.Stage.lastTargets=new Set(['0']);
   test.Stage.defResult={stamp:1,res:{'0':'hit'}};
   test.Stage.render();
 });
 await page.waitForSelector('.osc-def-plate.is-hit');
 await page.waitForTimeout(700);
 await shot('def');
 const target=await page.evaluate(()=>({
   frame:getComputedStyle(document.querySelector('.osc-def-band')).backgroundImage,
   plate:getComputedStyle(document.querySelector('.osc-def-plate')).backgroundImage,
   mark:document.querySelector('.osc-card.is-target .osc-card-mark')?.textContent,
   status:document.querySelector('.osc-def-plate .osc-bp-kick')?.textContent
 }));
 assert.equal(target.frame,red.frame);
 assert.equal(await page.locator('.osc-card.is-target').first().evaluate(el=>getComputedStyle(el).getPropertyValue('--rim').trim()),'#ff3c50');
 assert.equal(target.plate,red.plate);
 assert.match(target.mark,/ALVO/);
 assert.equal(target.status,'ACERTO');
 await page.evaluate(()=>{
   test.Stage.lastTargets=new Set(['0','1','2','3']);
   test.Stage.defResult={stamp:2,res:{'0':'miss','1':'hit'}};
   test.Stage.render();
 });
 assert.equal(await page.locator('.osc-def-plate').count(),4);
 assert.equal(await page.locator('.osc-def-plate.is-miss .osc-bp-kick').textContent(),'ESQUIVA');
 await page.waitForTimeout(800);
 await shot('multi');
 const portraits=await page.locator('.osc-def').boundingBox();
 const cards=await page.locator('.osc-cards').boundingBox();
 assert.ok(portraits.x+portraits.width<=cards.x,'Retratos sobre os cartões');
 await page.evaluate(()=>{test.Stage.lastTargets=new Set();test.Stage.defResult=null;test.Stage.render()});
 assert.equal(await page.locator('.osc-meter b').count(),0);
 await page.evaluate(()=>{
   const cs=game.combat.combatants;
   for(const [id,name,rank,villain] of [['8','Capitã Vesna','soldier','major'],['9','Alquimista','soldier','minor'],['10','Golem de Latão','champion','']]){
     const c=cs[5];
     cs.push({...c,id,totalTurns:2,actor:{...c.actor,id,name,uuid:'Actor.'+id,system:{...c.actor.system,rank:{value:rank},villain:{value:villain}}}});
   }
   config.streamMode=false;game.user.isGM=true;config.glitch=true;test.Stage.render();
 });
 assert.equal(await page.locator('.osc-meter.PM').count(),5);
 assert.equal(await page.locator('.osc-rank.boss').count(),4);
 assert.equal(await page.locator('.osc-ult').count(),3);
 assert.equal(await page.locator('.osc-rank.down').count(),1);
 assert.ok(await page.locator('.osc-rank').evaluateAll(rows=>rows.every(r=>r.scrollWidth<=r.clientWidth+1)));
 await page.evaluate(()=>{game.combat.combatants[5].actor.system.resources.hp.value=16;test.Stage.render()});
 assert.ok(await page.locator('.supreme.impact .PV .osc-gauge i').evaluate(el=>el.getAnimations().length>0));
 await page.waitForTimeout(600);
 await shot('ranks');
 const widths=await page.locator('.osc-rank:not(.down)').evaluateAll(rows=>rows.map(r=>r.offsetWidth));
 assert.equal(widths.length,6);
 assert.ok(widths.every((w,i)=>!i||widths[i-1]>w));
 await page.evaluate(()=>{config.reduceFx=true;game.combat.combatants[5].actor.system.resources.hp.value=11;test.Stage.render()});
 assert.equal(await page.locator('.osc-roster').evaluate(el=>el.getAnimations({subtree:true}).length),0);
 await page.evaluate(()=>{
   config.streamMode=false;game.user.isGM=true;test.Stage.render();
   const chat=document.createElement('div');
   chat.dataset.messageId='heal';
   chat.innerHTML='<a data-action="updateResource" data-id="Actor.1" data-fields="heal"></a><a data-action="updateResource" data-fields="heal">Ganhar 40 PV</a><a data-action="applyResourceLoss" data-amount="20" data-resource="mp">Gastar 20 PM</a>';
   document.body.append(chat);
   window.fired=[];
   chat.addEventListener('click',e=>fired.push(e.target.dataset.action));
   test.Shell.render();
   test.Results._read({id:'heal',speaker:{alias:'SussuBean'}});
 });
 await click('.osc-ap [data-i="0"]');
 await click('.osc-ap [data-i="1"]');
 assert.deepEqual(await page.evaluate(()=>fired),['updateResource','applyResourceLoss']);
 assert.equal(await page.locator('.osc-ap').isVisible(),false);
 await page.evaluate(()=>{
   window.attack=(id,results,fumble=false)=>{
     const el=document.createElement('div');
     el.dataset.messageId=id;
     el.innerHTML='<section class="targets">'+results.map((result,i)=>
       `<span class="flexrow"><span class="target total ${result} flexrow">Orc Hunter</span>
       <span class="pfu-tags"><a data-action="targetSingle" data-id="Actor.${5+i}" data-fields="" data-tooltip="Ping o Personagem Alvo"></a></span>
       <span class="pfu-tags"><a data-action="applyDamage" data-id="Actor.${5+i}" data-fields="damage"></a></span></span>`).join('')+
       '</section><div class="pfu-tags"><a data-action="applyDamage" data-fields="damage">Aplicar Dano</a><a data-action="applyResourceLoss" data-resource="mp" data-amount="20">Gastar 20 PM</a></div>';
     document.body.append(el);
     el.addEventListener('click',e=>fired.push(e.target.dataset.id||e.target.dataset.action));
     test.Results._read({id,speaker:{alias:'Cain_13 → Vortex'},getFlag:(_,key)=>key==='Check'?{result:4,fumble}:null});
   };
   attack('first',['hit']);
   attack('miss',['miss']);
 });
 assert.equal(await page.locator('.osc-ap').isVisible(),false);
 assert.equal(await page.locator('[data-message-id="miss"] a').count(),4);
 await page.evaluate(()=>attack('mixed',['miss','hit']));
 assert.equal(await page.locator('.osc-ap-row').count(),1);
 assert.equal(await page.locator('.osc-ap [data-res="apply"]').count(),2);
 const result=await page.locator('.osc-ap').boundingBox();
 assert.ok(result.width<=420 && result.height<=150,JSON.stringify(result));
 await shot('result');
 await click('.osc-ap-row [data-res="apply"]');
 await click('.osc-ap-foot [data-res="apply"]');
 assert.deepEqual(await page.evaluate(()=>fired.slice(-2)),['Actor.6','applyResourceLoss']);
 await page.evaluate(()=>test.Results._read({id:'mixed'}));
 assert.equal(await page.locator('.osc-ap').isVisible(),false);
 await page.evaluate(()=>attack('critical',['hit'],true));
 assert.equal(await page.locator('.osc-ap').isVisible(),false);
 await page.evaluate(()=>{
   config.hud2Theme='arcade';game.combat.isTurnStarted=false;game.combat.combatant=null;
   test.Stage.armed={id:'0',until:Date.now()+4000};test.Stage.render();
 });
 const armed=page.locator('.osc-card-tab.is-armed').first();
 assert.equal(await armed.textContent(),'AGIR?');
 assert.ok(await armed.evaluate(el=>getComputedStyle(el).color!==getComputedStyle(el).backgroundColor));
 await shot('agir');
 await page.evaluate(async()=>{
   const {CutIn}=await import('/scripts/cutin.mjs');
   CutIn.init();
   CutIn.play('hero',game.combat.combatants[0]);
 });
 await page.waitForTimeout(940);
 await shot('banner');
 await page.waitForTimeout(1400);
 await page.evaluate(async()=>{
   const {Explore}=await import('/scripts/explore.mjs');
   window.travel=Explore;
   game.combat=null;test.Stage.render();canvas.scene={id:'map',getFlag:()=>null};canvas.grid={getCenterPoint:()=>({x:0,y:0})};
   canvas.animatePan=()=>{};canvas.stage={scale:{x:1}};
   const root=document.createElement('div');root.className='osc-exp';document.querySelector('#osc-root').append(root);
   Object.assign(Explore,{root,isMap:()=>true,heroes:()=>[],partyHex:()=>'1,1',terrainOf:()=>'campo',dieOf:()=>8,
     state:()=>({routeDie:12,log:[]}),clock:()=>({day:2,per:0,label:'Manhã'}),save:async()=>{},_voters:()=>[]});
   root.addEventListener('click',ev=>Explore._onClick(ev));
   window.Roll=class {constructor(formula){window.lastRoll=formula;this.total=formula==='1d20'?11:6}async evaluate(){return this}async toMessage(){}};
   Explore._registerShell();test.Shell.render();
   await Explore._onClick({target:{closest:()=>({dataset:{x:'roll'}})}});
 });
 assert.equal(await page.locator('[data-x="travel-die"]').count(),5);
 await shot('travel');
 await click('[data-x="travel-die"].hot');
 assert.equal(await page.evaluate(()=>window.lastRoll),'1d12');
 assert.equal(await page.locator('.osc-xev-title').textContent(),'PERIGO');
 assert.equal(await page.locator('.osc-xidea,.osc-xte').count(),0);
 assert.match(await page.evaluate(()=>window.notice),/d12 → 6 · Perigo/);
 await click('[data-x="enc-new"]');
 assert.equal(await page.locator('[data-x="enc-diff"]').count(),3);
 await page.waitForTimeout(600);
 await shot('danger');
 await click('[data-x="travel-tools"]');
 assert.equal(await page.locator('.osc-xte').count(),1);
 await click('[data-x="situation"]');
 assert.match(await page.locator('.osc-xev-note').innerText(),/vilão menor/);
 assert.equal(await page.evaluate(()=>travel._bare().idea),undefined);
 await click('[data-x="share-idea"]');
 assert.match(await page.locator('.osc-xev-sub').first().innerText(),/vilão menor/);
 await click('[data-x="close"]');
 assert.equal(await page.locator('.osc-travel-last').count(),1);
 await page.evaluate(async()=>{
   const oldApi=foundry.applications.api.DialogV2;
   let result;
   foundry.applications.api.DialogV2={wait:async cfg=>{
     const element=document.createElement('form');
     element.innerHTML=cfg.content;
     cfg.render({}, {element});
     const type=element.elements.type;
     const level=element.elements.level.closest('label');
     const before=level.hidden;
     type.value='ruina';
     type.dispatchEvent(new Event('change'));
     result=[before,level.hidden,element.elements.once.closest('label').hidden];
     return {type:type.value,name:'Ruína de Vesper',level:'2'};
   }};
   const editor=Object.assign(Object.create(travel),{content:()=>null,saveKeys:async()=>{},setContent:async(k,ct)=>result.push(ct.type,ct.level,ct.once)});
   await editor.contentDialog('9,20',true);
   foundry.applications.api.DialogV2=oldApi;
   window.ruinForm=result;
   travel.content=()=>null;
   travel.terrainOf=()=>'ruina';
   await travel.arrive('1,1');
 });
 assert.deepEqual(await page.evaluate(()=>window.ruinForm),[false,true,true,'ruina',null,false]);
 assert.equal(await page.locator('[data-x="ruin-camp"]').count(),1);
 assert.equal(await page.locator('[data-x="set-inn"]').count(),0);
 await click('[data-x="close"]');
 await page.evaluate(async()=>{
   travel.content=()=>({type:'assentamento',level:4,name:'Porto',npcs:[],note:'segredo'});
   travel.partyToken=()=>null;
   travel._ensureNpcs=async(k,ct)=>ct;
   await travel.arrive('1,1');
   game.user.isGM=false;
   travel._showEvent(travel._bare());
 });
 assert.equal(await page.locator('.osc-town [data-v="host"]').count(),1);
 assert.equal(await page.locator('.osc-town [data-v="guild"]').count(),0);
 assert.doesNotMatch(await page.locator('.osc-exp').innerText(),/segredo/);
 assert.deepEqual(errors,[]);
 console.log('Combate, ordem dos alvos, rolagem, três estilos, custos e chat OK');
 }finally{if(br)await br.close();srv.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
