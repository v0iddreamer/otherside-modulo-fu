// Conferência do layout Leque: encaixe das peças, sigilo, papéis e retratos para o OBS.
// Com HUD_CAPTURE (via verify-combat.cjs) grava as telas do Original e do Horizonte, para comparar antes e depois.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const mesa=require('./leque-mesa.cjs');

async function capture(page,dir){
  await fs.mkdir(dir,{recursive:true});
  await page.addStyleTag({content:`
    * , *::before, *::after{animation:none!important;transition:none!important}
    body{background:linear-gradient(135deg,#35394f,#746775)!important}
    #sidebar{background:#141529}#scene-controls{background:#192046}
  `});
  await page.evaluate(()=>{
    window.members=[...game.combat.combatants];
    window.members[1].name=window.members[1].actor.name='Guardião das Estrelas do Norte';
    window.members[2].actor.img='';
    config.bigText=true;
  });
  for(const [width,height] of [[1920,1080],[2560,1600]]){
    await page.setViewportSize({width,height});
    for(const layout of ['original','horizon'])for(const side of [0,320])
    for(const role of ['mestre','jogador','espera','obs'])for(const size of [3,4,6]){
      await page.evaluate(({layout,side,role,size})=>{
        config.tableLayout=layout;config.streamMode=role==='obs';
        game.user.isGM=role==='mestre';
        game.user.character=role==='jogador'?members[0].actor:role==='espera'?members[1].actor:null;
        document.querySelector('#sidebar').style.width=side+'px';
        const group=members.slice(0,Math.min(size,4));
        for(let i=4;i<size;i++){
          const id='p'+i;
          group.push({...members[3],id,name:id,actor:{...members[3].actor,id,uuid:'Actor.'+id,name:'Herói '+(i+1)}});
        }
        for(const c of group)c.actor.isOwner=game.user.isGM||game.user.character===c.actor;
        game.combat.combatants.splice(0,99,...group,...members.slice(4));
        test.Shell.render();test.Stage.refresh();
      },{layout,side,role,size});
      await page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)});
      await page.mouse.move(5,5);
      await page.screenshot({path:path.join(dir,[layout,width,side,role,size].join('-')+'.png'),animations:'disabled'});
    }
  }
  console.log('96 capturas em '+dir);
}
exports.verify=async page=>{
  if(process.env.HUD_CAPTURE)await capture(page,process.env.HUD_CAPTURE);
};

const STYLES=['pinceladas','pixel','olhar','colagem','constelacao'];
const turn=(p,id)=>p.evaluate(id=>{
  const c=mesa.combat;
  c.combatant=mesa.cs.get(id);
  c.isTurnStarted=true;
  c.system.currentTurn=id[1]==='h'?'friendly':'hostile';
  mesa.Stage.refresh();
},id);

/** Blocos visíveis que se cobrem ou saem da janela. */
const clashes=p=>p.evaluate(()=>{
  const pick=['#lq-cri > *','#lq-fx','#lq-ac > *','#lq-gr > *','#lq-ok > *','#lq-aba > *','#lq-ds > *','#lq-ctr','#lq-df .lq-ey','#lq-fan .lq-rib','#lq-pl > *'];
  const box=pick.map(sel=>{
    const r=[...document.querySelectorAll(sel)].filter(e=>e.checkVisibility({visibilityProperty:true})).map(e=>e.getBoundingClientRect()).filter(b=>b.width&&b.height);
    return r.length&&{sel,l:Math.min(...r.map(b=>b.left)),t:Math.min(...r.map(b=>b.top)),r:Math.max(...r.map(b=>b.right)),b:Math.max(...r.map(b=>b.bottom))};
  }).filter(Boolean);
  const out=[];
  box.forEach((a,i)=>{
    if(a.l<-14||a.r>innerWidth+14||a.t<-14||a.b>innerHeight+14)out.push(`${a.sel} sai da tela (${[a.l,a.t,a.r,a.b].map(Math.round)})`);
    box.slice(i+1).forEach(b=>{
      const w=Math.min(a.r,b.r)-Math.max(a.l,b.l), h=Math.min(a.b,b.b)-Math.max(a.t,b.t);
      if(w>10&&h>10)out.push(`${a.sel} x ${b.sel} (${Math.round(w)}x${Math.round(h)})`);
    });
  });
  return out;
});

async function main(){
  const t=await mesa.open();
  const failures=[];
  const jobs=[];
  const only=process.argv[2];
  const run=(name,opts,fn)=>(!only||name.includes(only))&&jobs.push(async()=>{
    const p=await mesa.table(t,opts);
    try{
      await fn(p);
      assert.deepEqual([...new Set(p.errors)],[]);
      console.log(`${name} OK`);
    }catch(err){
      failures.push(name);
      console.log(`${name} FALHOU: ${err.message.slice(0,900)}`);
    }
    await p.close();
  });

  for(const style of STYLES)for(const [width,height,sidebar] of [[1920,1080,0],[2560,1600,300],[1366,768,300]]){
    run(`encaixe ${style} ${width}`,{style,width,height,sidebar,role:'jogador',heroes:width===1920?4:6,foes:width===1366?'muitos':'grupo'},async p=>{
      const bad=[];
      const look=async(name,wait=450)=>{await p.waitForTimeout(wait);for(const x of await clashes(p))bad.push(`${name}: ${x}`)};
      await look('espera');
      await p.evaluate(()=>{mesa.cs[0].actor.itemTypes.spell=manySpells});
      await turn(p,'ch0');
      await look('vez');
      await p.click('.lq-cmd[data-cat=spells]');
      await look('magias');
      await p.click('#lq-ds b');
      await look('mira');
      await p.click('#lq-ok [data-act=back]');
      await turn(p,'cf0');
      await p.waitForTimeout(300);
      await p.evaluate(()=>golpe('f0','Olhar do abismo',game.actors.filter(a=>a.type==='character').map((a,i)=>[a.id,i%2?'miss':'hit'])));
      await look('golpe',900);
      assert.deepEqual(bad,[]);
    });
    if(width===1920)run(`encaixe do mestre ${style}`,{style,role:'mestre',foes:'grupo'},async p=>{
      const bad=[];
      const look=async(name,wait=450)=>{await p.waitForTimeout(wait);for(const x of await clashes(p))bad.push(`${name}: ${x}`)};
      await turn(p,'cf0');
      await look('criatura');
      await p.click('.lq-cmd:has-text("MAGIA")');
      await look('magia');
      await p.click('[data-lq=mesa]');
      await look('mesa');
      await p.click('[data-lq=mesa]');
      await mesa.explore(p);
      await look('viagem');
      await mesa.event(p,'perigo');
      await look('perigo');
      await mesa.event(p,'assentamento');
      await look('cidade');
      assert.deepEqual(bad,[]);
    });
  }

  for(const role of ['jogador','transmissao'])run(`sigilo para ${role}`,{role},async p=>{
    await turn(p,'cf0');
    await p.waitForTimeout(300);
    const html=await p.evaluate(()=>document.querySelector('#osc-root').innerHTML);
    assert.ok(!/212|de 330|data-lq="mesa"|SÓ PARA VOCÊ|Olhar do abismo/i.test(html),'segredo do mestre no HTML');
    if(role==='transmissao')assert.equal(await p.locator('#lq-st [data-act]:not(.lq-cd):visible').count(),0);
    await mesa.explore(p);
    await mesa.event(p,'assentamento');
    await p.waitForTimeout(300);
    assert.ok(!/prefeito|Tessa|segredo/i.test(await p.evaluate(()=>document.querySelector('#osc-root').innerHTML)),'nota da cidade no HTML');
    await p.evaluate(()=>{mesa.Explore.event=null});
    await mesa.dungeon(p);
    await p.waitForTimeout(300);
    assert.ok(!/terceiro espelho|Cofre|saudade/i.test(await p.evaluate(()=>document.querySelector('#osc-root').innerHTML)),'sala escondida no HTML');
  });
  run('mestre escolhe alvos sem revelar',{heroes:6},async p=>{
    await turn(p,'cf0');
    await p.click('.lq-cmd:has-text("MAGIA")');
    await p.waitForTimeout(400);
    await p.click('#lq-ds b');
    for(let i=0;i<5;i++)await p.click(`#lq-gr .lq-cd[data-id=ch${i}]`);
    await p.waitForTimeout(400);
    assert.equal(await p.evaluate(()=>mesa.Stage.picking?.ids.size),5);
    const net=await p.evaluate(()=>JSON.stringify(sent));
    assert.ok(!/ch\d|Olhar do abismo/.test(net),`rede: ${net.slice(0,300)}`);
  });
  run('barras do Foundry saem no combate e voltam pela aba',{sidebar:300},async p=>{
    await turn(p,'ch0');
    await p.waitForTimeout(200);
    const seen=()=>p.locator('#sidebar').evaluate(e=>getComputedStyle(e).visibility);
    assert.equal(await seen(),'hidden');
    await p.click('[data-lq=bars]');
    await p.waitForTimeout(200);
    assert.equal(await seen(),'visible');
  });
  run('depois do golpe sobra encerrar ou outra ação',{role:'jogador'},async p=>{
    await turn(p,'ch0');
    await p.waitForTimeout(400);
    await p.evaluate(()=>golpe('h0','Fulgur',[['f0','hit']]));
    await p.waitForTimeout(500);
    assert.equal(await p.locator('.lq-cmd:visible').count(),1);
    await p.click('[data-lq=denovo]');
    await p.waitForTimeout(300);
    assert.equal(await p.locator('.lq-cmd:visible').count(),7);
  });
  run('mestre só assume o herói do jogador quando pede',{},async p=>{
    await p.evaluate(()=>{game.users.push({id:'u1',active:true,isGM:false,character:mesa.cs[0].actor})});
    await turn(p,'ch0');
    await p.waitForTimeout(300);
    assert.equal(await p.locator('.lq-cmd:visible').count(),1);
    await p.click('[data-lq=assumir]');
    await p.waitForTimeout(300);
    assert.equal(await p.locator('.lq-cmd:visible').count(),7);
  });
  run('roda do mouse anda pelas magias',{role:'jogador'},async p=>{
    await p.evaluate(()=>{mesa.cs[0].actor.itemTypes.spell=manySpells});
    await turn(p,'ch0');
    await p.click('.lq-cmd[data-cat=spells]');
    await p.waitForTimeout(500);
    assert.equal(await p.locator('#lq-mais b').innerText(),'1 a 6 de 12');
    await p.hover('.lq-rib.lq-hot');
    await p.mouse.wheel(0,300);
    await p.waitForTimeout(400);
    assert.equal(await p.locator('#lq-mais b').innerText(),'2 a 7 de 12');
  });
  run('descanso: escolha aberta sobrevive a outro jogador',{role:'jogador'},async p=>{
    await mesa.rest(p,{rested:true});
    await p.waitForTimeout(300);
    await p.click('.lq-cmd:has-text("LAÇO")');
    await p.waitForTimeout(400);
    await p.hover('.lq-rib:has-text("TROCAR")');
    await p.click('.lq-rib:has-text("TROCAR")');
    await p.waitForTimeout(300);
    await p.click('[data-v="0|affHat"]');
    const state=()=>p.locator('[data-v="0|affHat"]').getAttribute('aria-pressed');
    assert.equal(await state(),'true');
    await p.evaluate(()=>{config.interlude={...config.interlude,picks:{h2:{act:'x',bond:'y'}}};changed()});
    await p.waitForTimeout(300);
    assert.equal(await state(),'true');
  });
  run('cancelar a prévia devolve o visual da mesa',{},async p=>{
    await p.evaluate(async()=>{(await import('/scripts/personal.mjs')).openPersonalize(()=>mesa.Stage.refresh())});
    const style=()=>p.locator('#osc-root').getAttribute('data-leque-style');
    await p.selectOption('[name=lequeStyle]','pixel');
    await p.waitForTimeout(150);
    assert.equal(await style(),'pixel');
    await p.click('[data-a=cancel]');
    await p.waitForTimeout(150);
    assert.equal(await style(),'pinceladas');
  });
  run('esconder peças em Personalizar HUD',{foes:'grupo'},async p=>{
    const seen=()=>p.evaluate(()=>['#lq-cri .lq-tc','#lq-cri .lq-ln:not(.lq-tc)','#lq-fx','#lq-gr .lq-cd p strong'].map(s=>document.querySelector(s).checkVisibility()));
    await p.waitForTimeout(300);
    assert.deepEqual(await seen(),[true,true,true,true]);
    await p.evaluate(()=>{config.personal={...config.personal,hide:{banner:true,minis:true,strip:true,conds:true}};mesa.Stage.refresh()});
    await p.waitForTimeout(300);
    assert.deepEqual(await seen(),[false,false,false,false]);
  });
  run('trocar de layout limpa o Leque',{},async p=>{
    await turn(p,'ch0');
    await p.waitForTimeout(200);
    await p.evaluate(()=>{config.tableLayout='original';mesa.Stage.refresh();mesa.Shell.refresh()});
    await p.waitForTimeout(300);
    assert.equal(await p.locator('#lq-st').isVisible(),false);
    assert.ok(await p.locator('.osc-cards .osc-card').first().isVisible());
    assert.equal(await p.locator('.osc-fan:visible').count(),1);
  });

  run('retratos para o OBS',{},async p=>{
    await p.evaluate(()=>{
      Object.assign(config,{obsOn:true,obsKey:'Abc123Abc123Abc1'});
      foundry.utils.getRoute=s=>'/'+s;
      window.uploads=[];
      foundry.applications.apps={FilePicker:{implementation:{async uploadPersistent(id,dir,file,body,opts){
        if(dir!==''||opts.notify)throw Error('destino');
        uploads.push({at:Date.now(),name:file.name,data:JSON.parse(await file.text())});
        return {path:file.name};
      }}}};
      mesa.cs[1].actor.name='<img src=x onerror=alert(1)>';
    });
    await p.evaluate(async()=>{const o=await import('/scripts/features/obs/portraits.mjs');o.initPortraits(()=>mesa.Stage.confirmedHits())});
    await turn(p,'cf0');
    await p.waitForTimeout(400);
    await p.evaluate(()=>{for(let i=0;i<20;i++)Hooks.callAll('updateActor',mesa.cs[0].actor)});
    await p.waitForTimeout(1500);
    const first=await p.evaluate(()=>uploads);
    assert.equal(first.length,1,'sem mudança não grava de novo');
    assert.ok(!/Abomina|212/.test(JSON.stringify(first)),'criatura no arquivo');
    await p.evaluate(()=>golpe('f0','Olhar do abismo',[['h0','hit'],['h1','miss']]));
    await p.evaluate(()=>dano('h0',24));
    await p.waitForTimeout(1600);
    const all=await p.evaluate(()=>uploads);
    const now=all.at(-1).data;
    assert.deepEqual(now.herois.map(h=>h.situacao),['mira','mira','','']);
    assert.equal(now.herois[0].pv[0],48);
    for(let i=1;i<all.length;i++)assert.ok(all[i].at-all[i-1].at>=950,'mais de uma gravação por segundo');

    const obs=await t.br.newPage({viewport:{width:520,height:580}});
    const errors=[];
    let data=now, down=false;
    obs.on('pageerror',e=>errors.push(e.message));
    await obs.route('**/storage/**',r=>down?r.abort():r.fulfill({json:data}));
    await obs.goto(`${t.url}/obs/retratos.svg?k=Abc123Abc123Abc1&heroi=h0`);
    await obs.waitForSelector('.lq-ob');
    assert.equal(await obs.evaluate(()=>getComputedStyle(document.documentElement).backgroundColor),'rgba(0, 0, 0, 0)');
    data=structuredClone(now);
    data.herois[0].pv[0]=10;
    await obs.waitForFunction(()=>document.querySelector('.lq-ob u').textContent.startsWith('10'));
    down=true;
    await obs.waitForTimeout(1300);
    assert.equal(await obs.locator('.lq-ob').count(),1,'queda da rede mantém o retrato');
    down=false;
    await obs.goto(`${t.url}/obs/retratos.svg?k=Abc123Abc123Abc1&corte=token`);
    await obs.waitForSelector('.lq-ob');
    assert.equal(await obs.locator('.lq-ob').count(),4);
    assert.equal(await obs.locator('.lq-ob b img').count(),0,'nome virou HTML');
    assert.deepEqual(errors,[]);
    await obs.close();
  });

  // 0.11.0: o que apareceu no primeiro teste em mesa de verdade
  const crossing=(p,a,b)=>p.evaluate(([a,b])=>{
    const boxes=sel=>[...document.querySelectorAll(sel)].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
    return boxes(a).some(x=>boxes(b).some(y=>x.left<y.right-3&&y.left<x.right-3&&x.top<y.bottom-3&&y.top<x.bottom-3));
  },[a,b]);
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao'])for(const [width,height] of [[1920,1080],[1366,768],[2560,1600]])
    run(`menu do Foundry aberto ${style} ${width}`,{style,role:'mestre',foes:'grupo',sidebar:348,width,height},async p=>{
      await turn(p,'cf0');
      await p.evaluate(()=>document.querySelector('[data-lq=bars]').click());
      await p.waitForTimeout(300);
      await p.evaluate(()=>document.querySelector('.lq-cmd[data-cat=attack]').click());
      await p.waitForTimeout(450);
      await p.evaluate(()=>document.querySelector('#lq-ds b').click());
      await p.waitForTimeout(300);
      if(await p.locator('#lq-ok [data-act=draw]').count())await p.evaluate(()=>document.querySelector('#lq-ok [data-act=draw]').click());
      await p.waitForTimeout(300);
      assert.equal(await crossing(p,'#lq-ok > *','#lq-gr .lq-cd'),false,'botões em cima dos cartões');
      const marks=await p.locator('#lq-gr em').allInnerTexts();
      assert.ok(marks.some(x=>/NA MIRA/i.test(x))&&!marks.some(x=>/SORTEADO/i.test(x)),marks.join());
      await turn(p,'ch3');
      await p.waitForTimeout(400);
      assert.equal(await crossing(p,'.lq-plV, .lq-cmd','#sidebar'),false,'comandos em cima do menu do Foundry');
      assert.match(await p.evaluate(()=>getComputedStyle(document.querySelector('#lq-st')).clipPath),/inset/);
      assert.equal(await p.locator('.osc-reticle').count(),0);
    });
  for(const style of ['pinceladas','colagem'])run(`menu do herói inteiro na tela ${style}`,{style,role:'mestre'},async p=>{
    await p.locator('.lq-cd').nth(3).click({button:'right'});
    const out=await p.evaluate(()=>{
      const m=document.querySelector('.osc-ctx'), r=m.getBoundingClientRect();
      const loose=[...m.querySelectorAll('button')].some(b=>{const x=b.getBoundingClientRect();return x.left<r.left||x.right>r.right||x.bottom>r.bottom||b.scrollWidth>b.clientWidth+1});
      return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||loose;
    });
    assert.equal(out,false);
  });
  run('segundo teste: mira acesa, Identidade, ferramentas e cura',{role:'mestre',foes:'grupo'},async p=>{
    await turn(p,'cf0');
    await p.waitForSelector('.lq-fim, .lq-cmd'); // o golpe só vale depois de a vez aparecer na tela
    await p.waitForTimeout(300);
    await p.evaluate(()=>golpe('f0','Mordida',[['h3','hit']]));
    await p.waitForSelector('.lq-cd.lq-mira[data-actor=h3]:not(.lq-off)');
    await p.evaluate(()=>{mesa.cs[0].actor.system.resources.identity={name:'Príncipe exilado'};mesa.flags.h0={olhar:{x:.4,y:.37,h:.13}};mesa.flags.h1={olhar:{x:.55,y:.19,h:.2}}});
    await turn(p,'ch1');await p.waitForTimeout(400);
    const face=()=>p.evaluate(()=>{const i=document.querySelector('#lq-hero img');return i.offsetHeight*Number(i.dataset.rosto.split(',')[2])});
    const big=await face();
    await turn(p,'ch0');await p.waitForTimeout(400);
    const small=await face();
    assert.ok(Math.abs(big/small-1)<.25,`rostos de tamanhos diferentes: ${big} e ${small}`);
    assert.match(await p.locator('.lq-plV i').innerText(),/Príncipe exilado/);
    await p.evaluate(()=>golpe('h0','Heal',[['h1',null]]));
    await p.waitForTimeout(500);
    assert.equal(await p.locator('.lq-cura').count(),0,'cura antes de aplicar');
    await p.evaluate(()=>dano('h1',-9));
    assert.equal(await p.locator('.lq-cura').count(),1,'cura aplicada sem efeito');
    await turn(p,'cf0');await p.waitForTimeout(300);
    if(await p.locator('[data-lq=denovo]').count())await p.click('[data-lq=denovo]');
    await p.click('.lq-cmd[data-cat=attack]');await p.waitForTimeout(400);
    assert.ok((await p.locator('.lq-info').innerText()).length>30);
    assert.equal(await crossing(p,'.lq-info','.lq-rib.lq-hot, #lq-ds b, #lq-aba > div, .lq-cmd'),false,'ficha em cima do leque');
    await p.click('#lq-ds b');await p.waitForTimeout(300);
    await p.click('[data-lq=mesa]');await p.waitForTimeout(300);
    assert.equal(await p.locator('#lq-ok > *:visible').count(),0,'ferramentas em cima de Confirmar');
    await p.click('[data-lq=mesa]');await p.waitForTimeout(300);
    assert.ok(await p.locator('#lq-ok > *:visible').count());
  });
  run('janela dos retratos: prévia e janela avulsa',{role:'mestre'},async p=>{
    await p.route('**/storage/**',r=>r.fulfill({json:p.saved??{}}));
    await p.exposeFunction('gravado',x=>{p.saved=JSON.parse(x)});
    await p.evaluate(async()=>{
      Object.assign(config,{obsOn:false,obsKey:'Abc123Abc123Abc1'});
      foundry.utils.getRoute=s=>'/'+s;
      foundry.applications.apps={FilePicker:{implementation:{async uploadPersistent(id,dir,file){await gravado(await file.text());return {path:file.name};}}}};
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copiado=t}}});
      (await import('/scripts/features/obs/portraits.mjs')).openPortraits();
    });
    await p.click('[data-a=copiar]');
    await p.waitForFunction(()=>/o que o OBS vai mostrar/.test(document.querySelector('.lq-obs output').textContent));
    assert.match(await p.evaluate(()=>copiado),/retratos\.svg\?k=/);
    await p.unroute('**/storage/**'); // com interceptação ligada, o Playwright segura os pedidos da janela nova
    const [w]=await Promise.all([p.context().waitForEvent('page'),p.evaluate(dados=>{
      const open=window.open;
      window.open=(...a)=>{const w=open(...a);w.fetch=async()=>({ok:true,json:async()=>dados});return w};
      document.querySelector('[data-a=janela]').click();
    },p.saved)]);
    await w.waitForSelector('.lq-ob .lq-ey img',{timeout:6000,state:'attached'});
    await w.close();
  });
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao'])run(`acampamento sem sobreposição ${style}`,{style,role:'mestre'},async p=>{
    await mesa.rest(p,{rested:true});
    await p.waitForTimeout(300);
    await p.locator('.lq-cd').nth(3).click();
    await p.waitForTimeout(300);
    await p.evaluate(()=>[...document.querySelectorAll('.lq-cmd')].find(x=>/REPERT/i.test(x.textContent)).click());
    await p.waitForTimeout(600);
    for(let i=0;i<9;i++){
      assert.equal(await crossing(p,'#lq-ds b, .lq-rib.lq-hot','#lq-gr .lq-cd'),false,'opções em cima do grupo');
      assert.equal(await crossing(p,'.lq-info','.lq-rib.lq-hot, #lq-mais b, #lq-ds b, .lq-cmd, #lq-gr .lq-cd'),false,'ficha em cima de algo');
      await p.locator('#lq-mais [data-lq=mais]').click();
      await p.waitForTimeout(220);
    }
  });
  run('evento completo sem cartões por cima',{role:'mestre'},async p=>{
    await mesa.explore(p);
    await mesa.event(p,'assentamento');
    await p.waitForTimeout(400);
    await p.click('[data-lq=full]');
    await p.waitForTimeout(300);
    assert.equal(await p.locator('#lq-gr').isVisible(),false);
    assert.equal(await crossing(p,'.osc-z4','#lq-gr .lq-cd'),false);
  });
  run('cura em cima de quem recebeu',{role:'jogador'},async p=>{
    await turn(p,'ch3');
    await p.waitForTimeout(300);
    await p.evaluate(()=>{golpe('h3','Heal',[['h0',null],['h3',null]]);dano('h0',-5);dano('h3',-4)});
    await p.waitForTimeout(260);
    assert.equal(await p.locator('.lq-cura').count(),2);
    assert.equal(await crossing(p,'.lq-cura','#lq-gr .lq-cd[data-actor=h3]'),true);
    await p.waitForTimeout(1500);
    assert.equal(await p.locator('.lq-cura').count(),0);
    await p.evaluate(()=>golpe('h3','Fulgur',[['f0','hit']]));
    await p.waitForTimeout(500);
    assert.equal(await p.locator('.lq-cura').count(),0,'ataque não é cura');
  });
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao'])run(`banners ${style}`,{style,role:'mestre',foes:'grupo',sidebar:348},async p=>{
    await p.evaluate(()=>document.querySelector('[data-lq=bars]').click());
    await p.waitForTimeout(250);
    for(const kind of ['hero','encounter','crit']){
      await p.evaluate(async kind=>{
        const {CutIn}=await import('/scripts/cutin.mjs');
        if(!CutIn.layer)CutIn.init();
        window.fila=()=>CutIn.idle();
        mesa.cs[0].actor.name='Luna_gacha0612 de Raska';
        if(kind==='hero')CutIn.play('hero',mesa.cs[0]);else if(kind==='crit')CutIn.debug('crit');else CutIn.encounter(mesa.combat);
      },kind);
      await p.waitForSelector(`.lq-bn-${kind}.is-play.lq-${style}`);
      await p.waitForTimeout(700);
      const bad=await p.evaluate(()=>{
        const layer=document.querySelector('#osc-cutin').getBoundingClientRect(), side=document.querySelector('#sidebar').getBoundingClientRect();
        const b=document.querySelector('.lq-bn-txt b');
        return [layer.right>side.left+1&&'passa do menu',b.offsetWidth>b.parentElement.clientWidth+30&&'nome maior que a faixa'].filter(Boolean);
      });
      assert.deepEqual(bad,[],kind);
      await p.evaluate(()=>fila());
    }
  });

  const work=async()=>{while(jobs.length)await jobs.shift()()};
  await Promise.all(Array.from({length:4},work));
  await t.close();
  process.exitCode=failures.length?1:0;
}
if(require.main===module)main();
