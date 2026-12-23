const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const assert = require('node:assert/strict');
async function run(){
  const root=resolve(__dirname,'../..');
  const server=createServer(async(req,res)=>{
    if(req.url==='/'){
      res.setHeader('Content-Type','text/html');
      return res.end('<meta charset="utf-8"><link rel="stylesheet" href="/styles/otherside.css"><style>body{background:#121125;color:white;font:16px sans-serif}main{width:560px;margin:auto}</style><link rel="stylesheet" href="/styles/horizon.css"><main></main>');
    }
    const file=resolve(root,'.'+req.url);
    try{
      if(!file.startsWith(root+'/')) throw Error();
      res.setHeader('Content-Type',{'.png':'image/png','.mjs':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');
      res.end(await readFile(file));
    }catch{res.statusCode=404;res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let br;
  try{
    br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
    const page=await br.newPage({viewport:{width:1100,height:940}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.evaluate(async()=>{
      const {BattleBg,pickBattleBg}=await import('/scripts/battle-bg.mjs');
      const flags={};
      const scene={id:'a',name:'Campo',width:1920,height:1080,background:{src:'styles/arena.png'},
        getFlag:(_,k)=>flags[k],update:async changes=>{for(const [k,v] of Object.entries(changes))flags[k.split('.').pop()]=v}};
      const mesh={texture:'original',width:640,height:360};
      window.canvas={ready:true,scene,primary:{background:mesh},dimensions:{sceneRect:{x:0,y:0,width:640,height:360}}};
      window.game={user:{isGM:true},combat:{scene,started:true}};
      window.ui={notifications:{info(){},warn:console.warn}};
      window.PIXI={Texture:{from:surface=>({surface,destroy(){this.disposed=true;}})}};
      window.foundry={utils:{getRoute:path=>'/'+path},canvas:{loadTexture:async path=>({path})},applications:{api:{DialogV2:{wait:opts=>{
        const element=document.querySelector('main');
        element.innerHTML=opts.content+'<button data-action="apply">Aplicar</button>';
        element.querySelector('canvas')?.remove();
        opts.render({target:{element}});
        return new Promise(resolve=>{window.finish=apply=>resolve(apply&&opts.buttons[0].callback());});
      }}}}};
      window.FilePicker=class{constructor(o){this.opts=o;}render(){this.opts.callback('/styles/camp.png');}};
      window.openEditor=()=>{window.saved=pickBattleBg(scene);};
      Object.assign(window,{BattleBg,mesh,flags});
      openEditor();
    });
    const ready=()=>page.waitForSelector('[data-action=apply]:enabled',{timeout:3500});
    const mode=async value=>{await page.selectOption('select',value);await ready()};
    await ready();
    const sky=()=>page.evaluate(()=>Array.from(document.querySelector('canvas').getContext('2d').getImageData(10,100,615,1).data));
    const baseline=await sky();
    for(const name of ['grass','wood','water','sand','snow','stone','metal','auto']){
      await mode(name);
      const opaque=await page.evaluate(()=> {
        const data=document.querySelector('canvas').getContext('2d').getImageData(0,0,640,360).data;
        return data.every((v,i)=>i%4!==3||v===255);
      });
      assert.ok(opaque,name);
      assert.deepEqual(await sky(),baseline,name);
      if(process.env.HUD_CAPTURE && ['metal','auto'].includes(name))await page.locator('canvas').screenshot({path:process.env.HUD_CAPTURE+name+'.png'});
    }
    await page.selectOption('select','custom');
    await page.waitForSelector('[data-action=apply]:disabled');
    await page.click('[data-file=tile]');
    await ready();
    for(const name of ['custom','auto','metal']){
      await mode(name);
      assert.equal(await page.evaluate(async()=>{
        finish(true);await saved;await BattleBg.sync();
        const current=mesh.texture;
        const same=current.surface.toDataURL()===document.querySelector('canvas').toDataURL();
        await BattleBg.sync();
        if(mesh.texture!==current)return false;
        game.combat.started=false;await BattleBg.sync();
        game.combat.started=true;
        openEditor();
        return same&&mesh.texture==='original'&&current.disposed;
      }),true,name);
      await ready();
    }
    await mode('off');
    assert.equal(await page.evaluate(async()=>{
      finish(false);await saved;
      const before=flags.battleFloor.mode;
      flags.battleFloor=null;flags.battleBg='/styles/arena.png';
      await BattleBg.sync();
      return before==='metal'&&mesh.texture.path===flags.battleBg;
    }),true);
    await page.evaluate(async()=>{
      const {initStaging}=await import('/scripts/staging.mjs');
      const hooks={},settings={prepareBattle:true,tableLayout:'original'};
      window.Hooks={on:(k,fn)=>hooks[k]=fn,callAll:k=>hooks[k]?.()};
      game.settings={get:(_,k)=>settings[k],set:async(_,k,v)=>{
        settings[k]=v;
        if(k==='staging') Hooks.callAll('otherside-modulo-fu.staging');
      }};
      class Combat{
        async startCombat(){this.starts++;this.started=true;}
      }
      window.CONFIG={Combat:{documentClass:Combat}};
      canvas.grid={size:50};
      canvas.scene.updateEmbeddedDocuments=async(_,updates)=>window.positions=updates;
      const token={width:1,height:1,id:'t',texture:{scaleX:1},name:'Golem'};
      game.combat=Object.assign(new Combat(),{id:'c',starts:0,scene:canvas.scene,combatants:[{token,actor:{type:'npc'}}]});
      game.combats=new Map([['c',game.combat]]);
      initStaging();
      await game.combat.startCombat();
    });
    assert.equal(await page.evaluate(()=>game.combat.starts),0);
    assert.ok(await page.evaluate(()=>positions[0].x<320 && positions[0]['texture.scaleX']===-1));
    await page.evaluate(()=>{game.user.isGM=false;Hooks.callAll('canvasReady')});
    await page.waitForSelector('#osc-prep.waiting');
    await page.evaluate(()=>{game.user.isGM=true;Hooks.callAll('canvasReady')});
    await page.click('[data-do="release"]');
    await page.waitForSelector('#osc-prep',{state:'detached'});
    assert.equal(await page.evaluate(()=>game.combat.starts),1);
    assert.deepEqual(errors,[]);
    console.log('Pisos, prévia, textura do mestre, restauração e compatibilidade OK');
  } finally {await br?.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
