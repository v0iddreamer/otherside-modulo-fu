// Conferência da HUD: encaixe das peças, sigilo, papéis e retratos para o OBS.
// Uso: node prototype/telas/verify-leque.cjs [trecho do nome da conferência]
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const mesa=require('./leque-mesa.cjs');

const STYLES=['pinceladas','pixel','olhar','colagem','constelacao','bordado'];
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
      await mesa.event(p);
      await look('cidade');
      assert.deepEqual(bad,[]);
    });
  }

  // a jornada inteira em cada tema: nada se cobre, e as placas do mapa ficam livres
  const plates=p=>p.evaluate(()=>{
    const vis=sel=>[...document.querySelectorAll(sel)].filter(e=>e.checkVisibility({visibilityProperty:true})).map(e=>({e,r:e.getBoundingClientRect()})).filter(x=>x.r.width);
    const cross=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>14&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>14;
    const pl=vis('.vj-placas .vj-et, .vj-dado .vj-et'), hud=vis('.lq-cmd, #lq-gr .lq-cd, #lq-ac > *, #lq-cri > *');
    return pl.flatMap((a,i)=>[...pl.slice(i+1),...hud].filter(b=>cross(a.r,b.r)).map(b=>`${a.e.textContent} x ${b.e.textContent.trim().slice(0,24)}`));
  });
  for(const style of STYLES)for(const [role,width,height,sidebar] of [['jogador',1920,1080,0],['jogador',1366,768,0],['mestre',1920,1080,0],['mestre',2560,1600,300],['transmissao',1920,1080,0]])
    run(`jornada ${style} ${role} ${width}`,{style,role,width,height,sidebar},async p=>{
      const bad=[];
      await mesa.explore(p);
      for(const k of ['escolha','dia','sorte','cena','relogio','noite','conversa','achado','chegada']){
        await mesa.etapa(p,k);
        await p.waitForTimeout(k==='escolha'?1600:750);
        bad.push(...(await clashes(p)).map(x=>`${k}: ${x}`),...(await plates(p)).map(x=>`${k}: placa ${x}`));
        if(process.env.FOTOS)await p.screenshot({path:`${process.env.FOTOS}/${style}-${role}-${width}-${k}.jpg`,type:'jpeg',quality:80});
        if(role!=='mestre')assert.ok(!/Pedra riscada|Só para você|OUTROS TRÊS/i.test(await p.evaluate(()=>document.querySelector('#osc-root').innerHTML)),`segredo do mestre em ${k}`);
        if(role==='transmissao')assert.equal(await p.locator('.lq-cmd:visible').count(),0,`comandos na live em ${k}`);
      }
      assert.deepEqual(bad,[]);
    });

  for(const role of ['jogador','transmissao'])run(`alvo do mestre em escolha para ${role}`,{role,foes:'grupo'},async p=>{
    await p.evaluate(async()=>{
      const c=mesa.combat;c.combatant=mesa.cs.get('cf0');c.isTurnStarted=true;c.system.currentTurn='hostile';mesa.Stage.refresh();
      await new Promise(r=>setTimeout(r,300));
      const {Sync}=await import('/scripts/sync.mjs'),{actorKey}=await import('/scripts/state/combat.mjs');
      Sync.remote={cid:'cf0',targets:[],picking:true,live:{label:'Garra',targets:[actorKey(mesa.cs[1].actor)]}};mesa.Stage.refresh();
    });
    await p.waitForTimeout(400);
    const seen=await p.evaluate(()=>document.querySelector('#lq-st').textContent);
    assert.equal(/NA MIRA/.test(seen)&&/GARRA/.test(seen),role==='transmissao');
  });
  for(const role of ['jogador','transmissao'])run(`sigilo para ${role}`,{role},async p=>{
    await turn(p,'cf0');
    await p.waitForTimeout(300);
    const html=await p.evaluate(()=>document.querySelector('#osc-root').innerHTML);
    assert.ok(!/212|de 330|data-lq="mesa"|SÓ PARA VOCÊ|Olhar do abismo/i.test(html),'segredo do mestre no HTML');
    if(role==='transmissao')assert.equal(await p.locator('#lq-st [data-act]:not(.lq-cd):visible').count(),0);
    await mesa.explore(p);
    await mesa.event(p);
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
  for(const style of STYLES)run(`Gamble rola antes de mirar ${style}`,{role:'jogador',style,foes:'grupo'},async p=>{
    await mesa.dialogs(p);
    await p.evaluate(()=>{
      const a=mesa.cs[0].actor;
      a.system.attributes={wlp:{current:8}};
      const usos=window.usos=[];
      a.itemTypes.spell=[{id:'g',uuid:'Item.g',name:'Gamble',type:'spell',img:'/styles/portrait.svg',system:{fuid:'gamble',cost:{amount:'10',resource:'mp'},targeting:{rule:'special',max:0},description:'<p>Vórtice.</p>@Embed[Compendium.x inline rollable]'},roll:async()=>usos.push(1)}];
      const faces=[2,8];
      window.Roll=class{constructor(f){this.f=f}async evaluate(){this.dice=[{results:faces.splice(0,Number(this.f[0])).map(result=>({result}))}];return this}async toMessage(){notes.push(this.f)}};
    });
    await turn(p,'ch0');
    await p.click('.lq-cmd[data-cat=spells]');
    await p.waitForTimeout(400);
    assert.ok(!/@Embed/.test(await p.evaluate(()=>document.querySelector('#osc-root').innerHTML)));
    await p.click('#lq-ds b');
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(()=>mesa.Stage.picking),null);
    if(process.env.FOTOS)await p.screenshot({path:`${process.env.FOTOS}/gamble-${style}-1.png`});
    await p.click('dialog [data-action=d2]');
    await p.waitForTimeout(300);
    if(process.env.FOTOS)await p.screenshot({path:`${process.env.FOTOS}/gamble-${style}-2.png`});
    await p.click('dialog [data-action=f1]');
    await p.waitForTimeout(500);
    assert.deepEqual(await p.evaluate(()=>[mesa.Stage.picking.max,mesa.Stage.picking.label,notes.at(-1)]),[3,'Gamble · 8','2d8']);
    await p.click('#lq-gr .lq-cd[data-id=ch1]');
    await p.waitForTimeout(300);
    if(process.env.FOTOS)await p.screenshot({path:`${process.env.FOTOS}/gamble-${style}-3.png`});
    assert.deepEqual(await clashes(p),[]);
    await p.click('#lq-ok [data-act=confirm]');
    await p.waitForTimeout(200);
    assert.equal(await p.evaluate(()=>usos.length),1);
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
  for(const role of ['mestre','transmissao'])for(const style of ['pinceladas','colagem'])run(`descanso: a lista do que fizeram fica no alto ${role} ${style}`,{style,role},async p=>{
    await mesa.rest(p,{rested:true,picks:{h0:{act:'Forjar arma',bond:'Luna'}}});
    await p.waitForTimeout(400);
    await p.evaluate(()=>{config.interlude={...config.interlude,picks:{...config.interlude.picks,h1:{act:'Treinar',bond:'pulou'}}};changed()});
    await p.waitForTimeout(400);
    const text=(await p.locator('#lq-feitos').innerText()).toUpperCase();
    for(const w of ['CAIN','FORJAR ARMA','LUNA','TREINAR'])assert.ok(text.includes(w),`${w} em ${text}`);
    assert.equal(text.includes('FALTA ESCOLHER'),role==='mestre','quem falta é só do mestre');
    assert.equal(await crossing(p,'#lq-feitos','#lq-gr .lq-cd'),false,'lista em cima do grupo');
  });
  run('descanso: a live acompanha a rolagem do mestre',{role:'transmissao'},async p=>{
    const picks=Object.fromEntries(['h0','h1','h2','h3'].map(id=>[id,{act:'Treinar',bond:'pulou'}]));
    await mesa.rest(p,{rested:true,picks});
    await p.waitForTimeout(400);
    const top=await p.evaluate(async()=>{
      const el=document.querySelector('#lq-feitos');
      const box=[el,...el.querySelectorAll('*')].find(x=>/auto|scroll|hidden/.test(getComputedStyle(x).overflowY))??el;
      box.style.maxHeight='90px';
      window.receive({t:'ilscroll',at:1});
      await new Promise(r=>setTimeout(r,700));
      return [box.scrollTop,box.scrollHeight-box.clientHeight];
    });
    assert.ok(top[1]>0&&Math.abs(top[0]-top[1])<3,`rolagem ${top}`);
  });
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao','bordado'])run(`frase do alto no centro e nomes sem corte ${style}`,{style,role:'transmissao'},async p=>{
    await p.waitForTimeout(400);
    const r=await p.evaluate(()=>{
      const b=document.querySelector('#lq-ac').getBoundingClientRect();
      return {off:Math.abs(b.left+b.width/2-innerWidth/2),cut:[...document.querySelectorAll('#lq-st .lq-nome')].filter(x=>getComputedStyle(x).overflowX==='hidden').length};
    });
    assert.ok(r.off<=60,`frase a ${r.off}px do centro`);
    assert.equal(r.cut,0,'nome cortando o contorno');
  });
  for(const texture of ['seca','nanquim','aquarela','giz','spray'])run(`janelas inteiras na textura ${texture}`,{role:'mestre',texture},async p=>{
    await mesa.dialogs(p);
    for(const [file,fn] of [['/scripts/personal.mjs','openPersonalize'],['/scripts/features/obs/portraits.mjs','openPortraits']]){
      await p.evaluate(async([file,fn])=>{await (await import(file))[fn](()=>mesa.Stage.refresh())},[file,fn]);
      await p.waitForTimeout(300);
      const bad=await p.evaluate(()=>{
        const box=[...document.querySelectorAll('.osc-janela')].at(-1),b=box.getBoundingClientRect();
        // o miolo liso começa a 43px da borda: todo texto precisa estar dentro dele
        return [...box.querySelectorAll('h1,h2,h3,h4,p,label,button,output,select,summary')].filter(x=>x.checkVisibility()).filter(x=>{const r=x.getBoundingClientRect();return r.width&&(r.left<b.left+43||r.right>b.right-43||r.top<b.top+43)}).map(x=>x.textContent.trim().slice(0,30));
      });
      assert.deepEqual(bad,[],fn);
      await p.evaluate(()=>[...document.querySelectorAll('.osc-janela')].at(-1).remove());
    }
  });
  for(const palette of ['tinta','vinho','mata','noite'])run(`menu do mestre na paleta ${palette}`,{role:'mestre',palette},async p=>{
    await mesa.explore(p);
    await p.waitForTimeout(300);
    const [crown,name,table]=await p.evaluate(()=>{
      const x=document.createElement('i');document.querySelector('#osc-root').append(x);x.style.color='var(--lq-p)';
      return [getComputedStyle(document.querySelector('.lq-emb')).color,getComputedStyle(document.querySelector('#lq-aba > div')).backgroundColor,getComputedStyle(x).color];
    });
    assert.deepEqual([crown,name],[table,table]);
  });
  run('cancelar a prévia devolve o visual da mesa',{},async p=>{
    await p.evaluate(async()=>{(await import('/scripts/personal.mjs')).openPersonalize(()=>mesa.Stage.refresh())});
    const style=()=>p.locator('#osc-root').getAttribute('data-leque-style');
    await p.click('[data-op=pixel]');
    await p.waitForTimeout(150);
    assert.equal(await style(),'pixel');
    await p.click('.j-pe [data-a=cancel]');
    await p.waitForTimeout(150);
    assert.equal(await style(),'pinceladas');
  });
  /** Texto cortado, campo gigante ou peça para fora da janela. */
  const broken=(p,sel)=>p.evaluate(sel=>{
    const w=document.querySelector(sel),b=w.getBoundingClientRect(),out=[];
    if(b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight)out.push('janela fora da tela');
    for(const el of w.querySelectorAll('button,select,input,h1,h3,h4,.j-op>span')){
      if(!el.checkVisibility()||el.closest('.os-cri'))continue;
      const r=el.getBoundingClientRect(),name=(el.textContent||el.name||el.type).trim().slice(0,24);
      if(r.width&&(r.left<b.left||r.right>b.right+1))out.push('para fora: '+name);
      if(el.scrollWidth>el.clientWidth+2&&el.matches('button,.j-op>span,h1'))out.push('cortado: '+name);
      if(el.matches('select,input:not([type=range])')&&r.height>70)out.push('gigante: '+name);
    }
    return out;
  },sel);
  const npcs=p=>p.evaluate(()=>{
    const npc=(name,level,rank,species)=>({name,type:'npc',img:'/styles/portrait.svg',system:{level:{value:level},rank:{value:rank,replacedSoldiers:4},species:{value:species}}});
    const all=[npc('Acolyte',5,'soldier','humanoid'),npc('Aerial Breaker',20,'champion','construct'),npc('Black Wolf',12,'elite','beast'),npc('Giant Slime',10,'soldier','monster')];
    game.actors.push(...all.slice(0,2).map((a,i)=>({...a,id:'w'+i,uuid:'Actor.w'+i,getFlag:()=>null})));
    game.modules.set('fu-azure-compendia',{active:true});
    game.packs={get:()=>({collection:'x',getIndex:async()=>all.map((a,i)=>({...a,_id:'a'+i}))})};
    game.combat=null;canvas.scene={id:'s',getFlag:()=>null};
  });
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao','bordado'])run(`janelas no tema ${style}`,{style,role:'mestre'},async p=>{
    await mesa.dialogs(p);
    await npcs(p);
    p.evaluate(async()=>{const {Explore}=await import('/scripts/explore.mjs');Explore.heroes=()=>game.actors.filter(a=>a.type==='character');Explore._startCombat=async ct=>{window.started=ct};(await import('/scripts/features/forge/roster.mjs')).openRoster()});
    await p.waitForSelector('.os-cri');
    assert.equal(await p.getAttribute('.osc-janela','data-leque-style'),style);
    assert.deepEqual(await broken(p,'.osc-janela'),[]);
    assert.deepEqual(await p.locator('.os-cri b').allInnerTexts(),['Acolyte','Giant Slime','Black Wolf','Abominação Ancestral','Aerial Breaker'],'uma linha por criatura, por nível');
    await p.click('.os-cri:has-text("Black Wolf") button');
    await p.click('.os-grupo [data-mais]');
    assert.match(await p.innerText('.os-roster output'),/4 soldados para 4 heróis: normal/);
    await p.fill('.os-roster [type=search]','slime');
    await p.press('.os-roster [type=search]','Enter');
    assert.equal(await p.locator('.os-cri:visible').count(),1);
    await p.click('[data-action=ok]');
    assert.equal(await p.evaluate(()=>started.actors.length),2);
    p.evaluate(async()=>{(await import('/scripts/group-check.mjs')).GroupCheck.request(game.actors.filter(a=>a.type==='character'))});
    await p.waitForSelector('.osc-gc-form');
    assert.deepEqual(await broken(p,'.osc-janela'),[]);
    await p.click('[data-dif="13"]');
    await p.click('[data-action=ok]');
    assert.equal(await p.evaluate(()=>sent.find(m=>m.t==='gcheck').state.difficulty),13);
    await p.evaluate(async()=>{(await import('/scripts/personal.mjs')).openPersonalize(()=>mesa.Stage.refresh())});
    await p.waitForTimeout(200);
    assert.deepEqual(await broken(p,'.osc-pz'),[]);
  });
  for(const [i,style] of ['pinceladas','pixel','olhar','colagem','constelacao','bordado'].entries())run(`Forja no tema ${style}`,{style,role:'mestre',texture:['giz','seca'][i]??'seca',...(i%2?{width:2560,height:1600}:{})},async p=>{
    await mesa.dialogs(p);
    await npcs(p);
    await mesa.forja(p);
    const certa=async nome=>{
      const bad=await broken(p,'.os-forja');
      const r=await p.evaluate(()=>{const b=document.querySelector('.osc-janela').getBoundingClientRect();return b.top<0||b.bottom>innerHeight+1?`${b.top} a ${b.bottom}`:''});
      assert.deepEqual([...bad,r],[''],nome);
    };
    // do Preparar combate para a Forja, com a busca virando a frase, e de volta com a criatura marcada
    p.evaluate(()=>{mesa.roster()});
    await p.waitForSelector('.os-cri');
    await p.click('.os-cri:has-text("Black Wolf") button');
    await p.fill('.os-roster [type=search]','sapo que borbulhifica e cospe veneno');
    await p.click('[data-criar]');
    await p.waitForSelector('.os-forja .fj-ficha h3');
    assert.match(await p.innerText('.fj-ficha h3'),/sapo/i);
    await p.waitForTimeout(150);
    await certa('ficha pronta');
    await p.selectOption('[data-palavra]','area');
    assert.equal(await p.evaluate(()=>config.forjaPalavras.borbulhifica),'area');
    await p.locator('.fj-ajustes details').evaluateAll(l=>l.forEach(d=>(d.open=true)));
    await p.waitForTimeout(150);
    await certa('ajustes abertos');
    const ms=await p.evaluate(()=>{const b=document.querySelector('.fj-ajustes [data-k=ideia][data-v=voar]'),t=performance.now();b.click();return performance.now()-t});
    assert.ok(ms<400,`ajuste levou ${Math.round(ms)} ms`);
    assert.equal(await p.getAttribute('.fj-ajustes [data-k=ideia][data-v=voar]','aria-pressed'),'true');
    await p.selectOption('[data-s=patente]','elite');
    await p.fill('[data-nome]','Sapo Rei');
    await p.fill('[data-copias]','2');
    await p.click('[data-action=usar]');
    await p.waitForSelector('.os-cri');
    assert.deepEqual(await p.evaluate(()=>[fichas.length,fichas[0].name,fichas[0].system.rank.value]),[1,'Sapo Rei','elite']);
    assert.match(await p.innerText('.os-grupo'),/Black Wolf[^]*Sapo Rei|Sapo Rei[^]*Black Wolf/);
    await p.click('[data-action=ok]');
    await p.waitForFunction(()=>window.started);
    assert.equal(await p.evaluate(()=>started.actors.length),3);
    // reabrir a ficha mostra o mesmo pedido
    p.evaluate(()=>{mesa.forja({},fichas[0])});
    await p.waitForSelector('[data-action=gravar]');
    assert.equal(await p.innerText('.fj-ficha h3'),'Sapo Rei');
    await p.click('[data-action=fechar]');
    // NPC de fora só muda de nível
    p.evaluate(()=>{mesa.forja({},game.actors.find(a=>a.name==='Acolyte'))});
    await p.waitForSelector('.os-adapta');
    assert.deepEqual(await broken(p,'.os-adapta'),[]);
  });
  const VARIANTS={pixel:['nevoa','serpente','couro','ruina'],olhar:['lamina','manga','aco','raio','veu'],colagem:['creme','caderno','jornal','kraft','papelpreto'],bordado:['linho'],terror:['espirito','psi','sla','corpo'],constelacao:['noite','aurora','eclipse','carta','vila']};
  for(const [style,list] of Object.entries(VARIANTS))for(const [i,variant] of list.entries())run(`variação ${style} ${variant}`,{style,variant,palette:['cerejeira','abismo','osso','nanquim','veneno'][i],role:'jogador',foes:'grupo'},async p=>{
    const bad=[];
    const look=async name=>{await p.waitForTimeout(450);for(const x of await clashes(p))bad.push(`${name}: ${x}`)};
    await turn(p,'ch0');
    await look('vez');
    assert.equal(await p.getAttribute('#osc-root','data-lq-var'),variant);
    await p.click('.lq-cmd[data-cat=spells]');
    await look('magias');
    await mesa.check(p);
    await look('teste');
    await p.evaluate(async()=>{(await import('/scripts/personal.mjs')).openPersonalize(()=>mesa.Stage.refresh())});
    await p.waitForTimeout(250);
    assert.equal(await p.getAttribute('.osc-pz','data-lq-var'),variant);
    assert.deepEqual([...bad,...await broken(p,'.osc-pz')],[]);
  });
  run('combinação pronta troca tudo e cancelar devolve',{role:'mestre'},async p=>{
    await p.evaluate(async()=>{(await import('/scripts/personal.mjs')).openPersonalize(()=>mesa.Stage.refresh())});
    const look=()=>p.evaluate(()=>{const r=document.querySelector('#osc-root');return [r.dataset.lequeStyle,r.dataset.lqVar??'',r.style.getPropertyValue('--lq-p')]});
    const before=await look();
    const all=await p.locator('[data-pronta]').count();
    assert.ok(all>=18);
    const seen=new Set();
    for(let i=0;i<all;i++){await p.locator('[data-pronta]').nth(i).click();await p.waitForTimeout(40);seen.add((await look()).join())}
    assert.ok(seen.size>=all-1,`só ${seen.size} visuais diferentes`);
    await p.click('.j-pe [data-a=cancel]');
    await p.waitForTimeout(150);
    assert.deepEqual(await look(),before);
  });
  run('o jogador escolhe o próprio visual e volta ao da mesa',{role:'jogador'},async p=>{
    const look=async()=>(await p.waitForTimeout(80),p.evaluate(()=>{const r=document.querySelector('#osc-root');return [r.dataset.lequeStyle,r.dataset.lqVar??'',r.style.getPropertyValue('--lq-p')].join()}));
    const open=async()=>{await p.click('.lq-visual');await p.waitForSelector('.osc-pz')};
    const mesaLook=await look();
    await open();
    assert.equal(await p.isChecked('[name=visualDono][value=mesa]'),true);
    await p.locator('[data-pronta]').nth(5).click();
    assert.equal(await p.isChecked('[name=visualDono][value=meu]'),true);
    const mine=await look();
    assert.notEqual(mine,mesaLook);
    assert.deepEqual(await broken(p,'.osc-pz'),[]);
    await p.click('.osc-pz [data-a=save]');
    await p.waitForFunction(()=>config.visualProprio?.lequeStyle==='pixel');
    assert.equal(await look(),mine);
    assert.equal(await p.evaluate(()=>config.lequeStyle),'pinceladas','o jogador mexeu na mesa');
    await p.evaluate(()=>{config.lequeStyle='colagem';mesa.Stage.refresh()});
    assert.equal(await look(),mine,'a troca do mestre passou por cima');
    await open();
    await p.locator('.lq-dono .j-op').first().click();
    assert.match(await look(),/^colagem/);
    await p.locator('.lq-dono .j-op').last().click();
    assert.equal(await look(),mine,'ir à mesa e voltar perdeu a escolha');
    await p.locator('.lq-dono .j-op').first().click();
    await p.click('.osc-pz [data-a=save]');
    await p.waitForFunction(()=>config.visualProprio&&!Object.keys(config.visualProprio).length);
    assert.match(await look(),/^colagem/);
  });
  for(const role of ['mestre','transmissao'])run(`visual do jogador não chega: ${role}`,{role},async p=>{
    const look=async()=>(await p.waitForTimeout(80),p.evaluate(()=>document.querySelector('#osc-root').dataset.lequeStyle));
    await p.evaluate(()=>{config.visualProprio={lequeStyle:'pixel',lequePixel:'serpente',lequePalette:'mata'};mesa.Stage.refresh()});
    assert.equal(await look(),'pinceladas');
    assert.equal(await p.locator('.lq-visual').count(),0);
  });
  run('menus do Foundry por cima do módulo',{role:'mestre',sidebar:348},async p=>{
    await p.evaluate(()=>document.querySelector('[data-lq=bars]').click());
    await p.waitForTimeout(200);
    await mesa.dialogs(p);
    await p.evaluate(async()=>{
      const ui=document.createElement('div');ui.id='interface';ui.style.cssText='position:fixed;inset:0;z-index:60;pointer-events:none';
      document.body.prepend(ui);
      const side=document.querySelector('#sidebar');side.style.pointerEvents='auto';ui.append(side);
      (await import('/scripts/personal.mjs')).openPersonalize(()=>mesa.Stage.refresh());
      (await import('/scripts/features/obs/portraits.mjs')).openPortraits();
      document.querySelectorAll('.osc-janela').forEach(w=>{w.style.width='100vw';w.style.maxWidth='none'});
    });
    await p.waitForTimeout(250);
    const over=await p.evaluate(()=>{
      const b=document.querySelector('#sidebar').getBoundingClientRect(),bad=[];
      for(let y=b.top+20;y<b.bottom;y+=60)for(const x of [b.left+6,(b.left+b.right)/2,b.right-6]){const e=document.elementFromPoint(x,y);if(!e?.closest('#sidebar'))bad.push(`${x},${y} ${e?.className||e?.id}`)}
      return [...bad,...[...document.querySelectorAll('#osc-root,.osc-janela')].filter(e=>!(Number(getComputedStyle(e).zIndex)<60)).map(e=>e.className||e.id)];
    });
    assert.deepEqual(over,[]);
  });
  run('janela do módulo cabe ao lado dos menus',{role:'mestre',width:1366,height:768,sidebar:348},async p=>{
    await p.evaluate(()=>document.querySelector('[data-lq=bars]').click());
    await p.waitForTimeout(200);
    await p.evaluate(async()=>{(await import('/scripts/personal.mjs')).openPersonalize(()=>mesa.Stage.refresh())});
    await p.waitForTimeout(300);
    const [w,s]=await p.evaluate(()=>['.osc-pz','#sidebar'].map(x=>{const b=document.querySelector(x).getBoundingClientRect();return [b.left,b.right]}));
    assert.ok(w[0]>=0&&w[1]<=s[0]+1,`${w} contra ${s}`);
  });
  run('tamanho da criatura no Preparar combate',{role:'mestre',foes:'grupo'},async p=>{
    await p.evaluate(async()=>{
      const st=await import('/scripts/staging.mjs');
      CONFIG.Combat={documentClass:class{startCombat(){}}};
      canvas.grid={size:120};canvas.scene={id:'s',grid:{size:120},getFlag:()=>null};
      mesa.combat.scene=canvas.scene;
      game.combats={get:()=>mesa.combat,[Symbol.iterator]:()=>[mesa.combat][Symbol.iterator]()};
      for(const c of mesa.combat.combatants)if(c.token)Object.assign(c.token,{x:500,y:500,width:1,height:1,texture:{src:c.actor.img},
        update:async function(d){await new Promise(r=>setTimeout(r,30));Object.assign(this,d);Hooks.callAll('updateToken',this,d)}});
      config.staging={scene:'s',combat:'test'};
      st.initStaging();
      st.renderPreparation();
    });
    const card=p.locator('#osc-prep [data-foe]').first();
    for(let i=0;i<4;i++)await card.locator('[data-size="1"]').click();
    await p.waitForFunction(()=>document.querySelector('#osc-prep output').textContent==='3');
    await p.click('[data-do=fold]');
    await card.locator('[data-size="-1"]').click();
    await p.waitForFunction(()=>document.querySelector('#osc-prep output').textContent==='2,5');
    assert.equal(await card.locator('[data-flip]').isVisible(),false);
    const foes=await p.evaluate(()=>mesa.combat.combatants.filter(c=>c.token).map(c=>[c.token.width,c.token.x,c.token.y]));
    assert.deepEqual(foes,[[2.5,410,320],[1,500,500],[1,500,500]],'só a criatura escolhida, com os pés no lugar');
  });
  run('liberar combate com pergunta do sistema na frente',{role:'mestre',foes:'grupo',texture:'giz'},async p=>{
    await mesa.dialogs(p);
    await p.evaluate(async()=>{
      CONFIG.Combat={documentClass:class{async startCombat(){this.started=await foundry.applications.api.DialogV2.confirm({window:{title:'Quem começa?'},content:''})}}};
      const c=Object.setPrototypeOf(game.combat,CONFIG.Combat.documentClass.prototype);
      c.started=false;c.scene=canvas.scene={id:'s',getFlag:()=>null,updateEmbeddedDocuments:async()=>{}};
      canvas.grid={size:50};canvas.dimensions={sceneRect:{x:0,y:0,width:1920,height:1080}};
      for(const x of c.combatants)if(x.token)Object.assign(x.token,{width:1,height:1,texture:{src:x.actor.img}});
      game.combats={get:id=>id===c.id?c:null,[Symbol.iterator]:()=>[c][Symbol.iterator]()};
      window.changed=k=>k==='staging'&&Hooks.callAll('otherside-modulo-fu.staging');
      config.prepareBattle=true;config.initiative=false;
      (await import('/scripts/staging.mjs')).initStaging();
      await c.startCombat();
    });
    await p.waitForSelector('#osc-prep [data-do=release]');
    assert.equal(await p.locator('#osc-prep [data-do=forge]').count(),1,'a Forja abre daqui');
    assert.match(await p.evaluate(()=>getComputedStyle(document.querySelector('#osc-prep')).webkitMaskBoxImageSource),/giz-carta/,'a janela veste a textura da mesa');
    assert.equal(await p.locator('#lq-st').isVisible(),false,'menu do mestre atrás do painel');
    await p.click('[data-do=release]');
    await p.click('[data-action=no]');
    await p.waitForSelector('#osc-prep [data-do=release]');
    await p.click('[data-do=release]');
    await p.click('[data-action=yes]');
    await p.waitForSelector('#osc-prep',{state:'detached'});
    assert.equal(await p.locator('#lq-st').isVisible(),true);
  });
  run('OBS: token inteiro sem token na ficha usa a arte',{role:'mestre'},async p=>{
    await mesa.dialogs(p);
    const r=await p.evaluate(async()=>{
      const o=await import('/scripts/features/obs/portraits.mjs'),{heroImage,borrowed}=await import('/scripts/features/obs/card.mjs');
      o.initPortraits(()=>new Set());
      game.actors[0].prototypeToken={texture:{src:'/nada/token-que-nao-existe.webp'}};
      const s=await o.snapshot(),b=await heroImage(s.herois[0],s.tema,{crop:'token',back:'nada',style:'',mp:true,extra:true,ident:true});
      const im=await createImageBitmap(b),c=new OffscreenCanvas(520,260).getContext('2d');c.drawImage(im,0,0);
      return [c.getImageData(0,0,520,240).data.filter((v,i)=>i%4===3&&v>200).length,borrowed.get('h0')];
    });
    assert.ok(r[0]>5000,'foto vazia');
    assert.equal(r[1],true);
    p.errors=p.errors.filter(e=>!/token do OBS/.test(e));
  });
  run('esconder peças em Personalizar HUD',{foes:'grupo'},async p=>{
    const seen=()=>p.evaluate(()=>['#lq-cri .lq-tc','#lq-cri .lq-ln:not(.lq-tc)','#lq-fx','#lq-gr .lq-conds'].map(s=>document.querySelector(s).checkVisibility()));
    await p.waitForTimeout(300);
    assert.deepEqual(await seen(),[true,true,true,true]);
    await p.evaluate(()=>{config.personal={...config.personal,hide:{banner:true,minis:true,strip:true,conds:true}};mesa.Stage.refresh()});
    await p.waitForTimeout(300);
    assert.deepEqual(await seen(),[false,false,false,false]);
  });
  run('desligar o módulo limpa a tela',{},async p=>{
    await turn(p,'ch0');
    await p.waitForTimeout(200);
    await p.evaluate(()=>{config.enabled=false;mesa.Stage.refresh();mesa.Shell.refresh()});
    await p.waitForTimeout(300);
    assert.equal(await p.locator('#lq-st').isVisible(),false);
    assert.equal(await p.evaluate(()=>document.querySelector('#osc-root').dataset.layout),undefined);
    assert.deepEqual(await p.evaluate(()=>['osc-combat','osc-hide-foundry','osc-hide-tah','osc-leque'].filter(c=>document.body.classList.contains(c))),[]);
  });
  // o resultado com APLICAR cabe em qualquer tela, rola por dentro, fecha e nunca vai para a live
  for(const [width,height,sidebar] of [[1920,1080,0],[1366,768,340],[2560,1600,340],[1024,768,0]])run(`resultado com muitos alvos ${width}`,{width,height,sidebar,foes:'grupo'},async p=>{
    await turn(p,'ch0');
    await p.evaluate(()=>{
      const {Results}=mesa;
      ui.sidebar.expand=()=>{window.chatOpened=true};
      Results.cur={title:'Um nome de habilidade bem comprido para testar mais de uma linha no resultado da ação',total:13,rows:Array.from({length:32},(_,i)=>({name:'Nome de alvo longo para testar a quebra '+i,result:i%2?'hit':'miss',label:'APLICAR',tip:'',action:'applyDamage'}))};
      Results.render();
    });
    await p.waitForTimeout(200);
    assert.deepEqual(await p.evaluate(()=>{
      const el=document.querySelector('.osc-ap'),free=innerWidth-(parseFloat(document.querySelector('#osc-root').style.getPropertyValue('--sh-r'))||0);
      el.scrollTop=1e6;
      const b=el.getBoundingClientRect(),foot=document.querySelector('.osc-ap-foot').getBoundingClientRect();
      return {dentro:b.left>=-1&&b.top>=-1&&b.right<=free+1&&b.bottom<=innerHeight+1,botoes:foot.bottom<=b.bottom+1,rola:el.scrollTop>0};
    }),{dentro:true,botoes:true,rola:true});
    await p.click('[data-res=chat]');
    assert.equal(await p.evaluate(()=>window.chatOpened),true);
    await p.evaluate(()=>{config.streamMode=true;mesa.Stage.refresh();mesa.Results.render()});
    assert.equal(await p.locator('.osc-ap').isVisible(),false,'a live mostrou o painel');
    await p.evaluate(()=>{config.streamMode=false;mesa.Stage.refresh()});
  });
  run('fechar o resultado',{},async p=>{
    await p.evaluate(()=>{mesa.Results.cur={title:'Golpe',total:9,rows:[{name:'Diabrete',result:'hit',label:'APLICAR',action:'applyDamage'}]};mesa.Results.render()});
    await p.click('[data-res=close]');
    assert.equal(await p.locator('.osc-ap').isVisible(),false);
  });
  run('Aparência grava, volta ao padrão e a live acompanha',{role:'mestre'},async p=>{
    const open=()=>p.evaluate(async()=>{(await import('/scripts/personal.mjs')).openPersonalize(()=>mesa.Stage.refresh())});
    const set=(sel,v)=>p.evaluate(([sel,v])=>{const e=document.querySelector('.osc-pz '+sel);if(typeof v==='boolean')e.checked=v;else e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},[sel,v]);
    await p.evaluate(()=>{game.users.activeGM=game.user;Object.assign(config,{uiScale:100,sfxVolume:50,showCutIns:true,reduceFx:false,streamFollowsGm:true})});
    await open();
    await set('[data-hide=strip]',true);await set('[data-s=uiScale]',75);await set('[data-fx=sfxVolume]',25);await set('[data-fx=reduceFx]',true);await set('[data-fx=showCutIns]',false);
    await p.waitForTimeout(200);
    assert.equal(await p.locator('#lq-fx').isVisible(),false,'a prévia não valeu na hora');
    await p.click('.osc-pz [data-a=save]');
    await p.waitForFunction(()=>config.sfxVolume===25);
    assert.deepEqual(await p.evaluate(()=>[config.personal.hide.strip,config.uiScale,config.reduceFx,config.showCutIns,config.gmPersonal._uiScale,config.gmPersonal.hide.strip]),[true,75,true,false,75,true]);
    await open();
    await p.click('.osc-pz [data-a=reset]');
    await p.waitForTimeout(150);
    assert.equal(await p.locator('#lq-fx').isVisible(),true);
    await p.click('.osc-pz [data-a=cancel]');
    await p.waitForTimeout(150);
    assert.equal(await p.locator('#lq-fx').isVisible(),false,'cancelar não devolveu');
    assert.deepEqual(await p.evaluate(async()=>{
      const {pset,getPersonal}=await import('/scripts/personal.mjs');
      config.uiScale=90;config.personal={hide:{}};config.streamUser=game.user.id;game.user.isGM=false;
      const live=[pset('uiScale'),getPersonal().hide.strip];
      config.streamFollowsGm=false;
      return [...live,pset('uiScale'),getPersonal().hide.strip];
    }),[75,true,90,undefined]);
  });
  run('chat recolhe no combate e volta depois',{},async p=>{
    assert.deepEqual(await p.evaluate(()=>{
      const events=[];
      ui.sidebar={expanded:true,collapse(){events.push('fecha')},expand(){events.push('abre')}};
      config.chatCombat=true;mesa.Shell.render();
      config.chatCombat=false;mesa.Shell.render();
      return events;
    }),['fecha','abre']);
  });
  run('fim de combate: o mestre decide, o jogador só espera e não vê quem está escondido',{role:'mestre',foes:'grupo'},async p=>{
    await p.evaluate(async()=>{
      const foes=mesa.cs.filter(c=>c.faction==='hostile');
      foes.forEach(c=>{c.defeated=true;c.actor.system.resources.hp.value=0});
      foes[0].hidden=true;
      game.users.activeGM=game.user;
      mesa.combat.getFlag=(_,k)=>k==='battleResolution'?{pending:true,outcome:'win'}:null;
      window.review=(await import('/scripts/battle-stats.mjs')).renderReview;
      review();
    });
    assert.equal(await p.locator('#osc-resolution button').count(),2);
    await p.evaluate(()=>{game.users.activeGM={id:'outro'};review()});
    assert.equal(await p.locator('#osc-resolution button').count(),0);
    assert.doesNotMatch(await p.locator('#osc-resolution').textContent(),/Guardião de Latão/);
    await p.evaluate(()=>{mesa.cs.forEach(c=>{c.defeated=false;if(c.faction==='hostile')c.actor.system.resources.hp.value=30});review()});
    assert.equal(await p.locator('#osc-resolution').count(),0);
  });
  run('texto da habilidade sem código do Foundry',{role:'mestre',foes:'grupo'},async p=>{
    await p.evaluate(()=>{mesa.cs.get('cf0').actor.itemTypes.basic[0].system.description='Apply @UUID[Compendium.example.Item.42]{Agarrado} to the target.'});
    await turn(p,'cf0');
    await p.waitForTimeout(300);
    await p.click('.lq-cmd:has-text("ATACAR")');
    await p.waitForTimeout(400);
    const text=await p.locator('#lq-st').innerText();
    assert.match(text,/agarrado/i);
    assert.doesNotMatch(text,/@UUID/i);
  });

  /** Pasta de avatares de mentira: um servidor à parte guarda as imagens. */
  const obsTable=async p=>{
    const files=new Map(),log=[];
    const srv=require('http').createServer((q,r)=>{const f=files.get(new URL(q.url,'http://x').pathname);r.writeHead(f?200:404,f?{'content-type':'image/png','access-control-allow-origin':'*'}:{});r.end(f)});
    await new Promise(r=>srv.listen(0,'127.0.0.1',r));srv.unref();
    const base=`http://127.0.0.1:${srv.address().port}/`;
    await p.exposeFunction('gravado',(name,bytes)=>{files.set('/'+name,Buffer.from(bytes));log.push({name,at:Date.now()})});
    await p.evaluate(base=>{
      Object.assign(config,{obsOn:true,obsLook:{format:'quadro'}});
      foundry.utils.getRoute=s=>s.startsWith('otherside-avatares/')?base+s.split('/')[1]:'/'+s.replace('modules/otherside-modulo-fu/','');
      foundry.applications.apps={FilePicker:{implementation:{async browse(){if(!window.pasta)throw Error('não existe')},async createDirectory(where,dir){if(window.pasta)throw Error('já existe');window.pasta=where+':'+dir},async upload(where,dir,file,body,opts){
        if(window.pasta!==where+':'+dir||where!=='data'||dir!=='otherside-avatares'||opts.notify)throw Error('destino');
        await gravado(file.name,[...new Uint8Array(await file.arrayBuffer())]);
        return {path:file.name};
      }}}};
    },base);
    return {files,log,base,close:()=>srv.close()};
  };
  /** Cor média e tamanho de uma imagem gravada. */
  const look=(page,bytes)=>page.evaluate(async b=>{
    const i=await createImageBitmap(new Blob([new Uint8Array(b)]));
    const c=new OffscreenCanvas(i.width,i.height).getContext('2d');c.drawImage(i,0,0);
    const d=c.getImageData(0,0,i.width,i.height).data;let clear=0,own=0;
    for(let k=0;k<d.length;k+=4){if(d[k+3]<250)clear++;if((d[k]>240&&d[k+1]>60&&d[k+1]<100&&d[k+2]>130&&d[k+2]<170)||(d[k]===226&&d[k+1]===82&&d[k+2]===138))own++}
    return {w:i.width,h:i.height,clear:clear/(d.length/4),pv:own};
  },[...bytes]);
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao','bordado'])run(`retratos para o OBS ${style}`,{style},async p=>{
    const srv=await obsTable(p);
    await p.evaluate(async()=>{
      mesa.cs[1].actor.name='<img src=x onerror=alert(1)>';
      window.o=await import('/scripts/features/obs/portraits.mjs');o.initPortraits(()=>mesa.Stage.confirmedHits());
    });
    for(let i=0;i<60&&srv.files.size<4;i++)await p.waitForTimeout(250);
    await p.waitForTimeout(1200);
    assert.deepEqual([...srv.files.keys()].sort(),['cain','img-src-x-onerror-alert-1','luna','sussubean'].map(x=>`/${x}.png`),'uma imagem por herói');
    const full=await look(p,srv.files.get('/cain.png'));
    assert.deepEqual([full.w,full.h],[520,600]);
    assert.equal(full.clear,0,'fundo do quadro com furo');
    assert.ok(full.pv>200,'barra de vida não saiu na imagem');
    const count=srv.log.length;
    await p.evaluate(()=>{for(let i=0;i<20;i++)Hooks.callAll('updateActor',mesa.cs[0].actor)});
    await p.waitForTimeout(1300);
    assert.equal(srv.log.length,count,'sem mudança não grava de novo');

    await p.evaluate(()=>{dano('h0',20);setTimeout(()=>dano('h0',20),500)});
    await p.waitForTimeout(3600);
    const again=srv.log.slice(count);
    assert.ok(again.length&&again.every(x=>x.name==='cain.png'),'só quem mudou é gravado');
    // o OBS compara segundos inteiros: duas gravações no mesmo segundo esconderiam a última
    again.slice(1).forEach((x,k)=>assert.ok(x.at-again[k].at>1000,'gravações coladas'));
    const less=await look(p,srv.files.get('/cain.png'));
    assert.ok(less.pv<full.pv,'a barra não desceu na imagem');
    // moldura da webcam: transparente em cima, faixa sólida embaixo, avatar do lado pedido
    for(const side of ['direita','esquerda']){
      const from=srv.log.length;
      await p.evaluate(side=>{config.obsLook={side};Hooks.callAll('updateActor',mesa.cs[0].actor)},side);
      for(let i=0;i<60&&!srv.log.slice(from).some(x=>x.name==='cain.png');i++)await p.waitForTimeout(200);
      const cam=await p.evaluate(async b=>{const i=await createImageBitmap(new Blob([new Uint8Array(b)]));const c=new OffscreenCanvas(i.width,i.height).getContext('2d',{willReadFrequently:true});c.drawImage(i,0,0);const at=(x,y,w,h)=>{const d=c.getImageData(x,y,w,h).data;let n=0;for(let k=3;k<d.length;k+=4)n+=d[k]>200;return n/(w*h)};return {w:i.width,h:i.height,left:at(0,0,220,380),right:at(420,0,220,380),band:at(100,450,440,90)}},[...srv.files.get('/cain.png')]);
      assert.deepEqual([cam.w,cam.h],[640,560]);
      assert.ok(cam.band>.99,`faixa com furo ${cam.band}`);
      const [with_,free]=side==='direita'?[cam.right,cam.left]:[cam.left,cam.right];
      assert.ok(with_>.1&&free<.05,`avatar do lado errado ${JSON.stringify(cam)}`);
    }
    // cartão do jogador: o furo da câmera fica vazio, o resto fechado
    const from=srv.log.length;
    await p.evaluate(()=>{config.obsLook={format:'cartao'};Hooks.callAll('updateActor',mesa.cs[0].actor)});
    for(let i=0;i<60&&!srv.log.slice(from).some(x=>x.name==='cain.png');i++)await p.waitForTimeout(200);
    const hole=await p.evaluate(async b=>{const i=await createImageBitmap(new Blob([new Uint8Array(b)]));const c=new OffscreenCanvas(i.width,i.height).getContext('2d',{willReadFrequently:true});c.drawImage(i,0,0);const at=(x,y,w,h)=>{const d=c.getImageData(x,y,w,h).data;let n=0;for(let k=3;k<d.length;k+=4)n+=d[k]>0;return n/(w*h)};return [i.width,i.height,at(22,68,540,240),at(20,412,940,56)]},[...srv.files.get('/cain.png')]);
    assert.deepEqual(hole,[980,480,0,1]);
    // chifre fino e braço aberto não mudam o tamanho nem o centro do corpo
    const same=await p.evaluate(async()=>{
      const {figure}=await import('/scripts/features/obs/card.mjs');
      return [[],[[150,0,8,100]],[[0,300,400,30]]].map(extra=>{
        const el=Object.assign(document.createElement('canvas'),{width:400,height:400});const c=el.getContext('2d');
        for(const r of [[130,100,100,120],[80,220,200,180],...extra])c.fillRect(...r);
        const f=figure({el,w:400,h:400});return [f.top,f.cx];
      });
    });
    for(const [top,cx] of same)assert.ok(Math.abs(top-100)<=4&&Math.abs(cx-180)<=4,JSON.stringify(same));
    // todas as condições chegam ao cartão da mesa
    const conds=await p.evaluate(()=>{
      const ids=['slow','dazed','weak','shaken','enraged','poisoned'];
      CONFIG.statusEffects=ids.map(id=>({id,name:id,img:'/styles/portrait.svg'}));
      mesa.cs[0].actor.statuses=new Set(ids);mesa.Stage.refresh();
      return new Promise(r=>setTimeout(()=>r(document.querySelectorAll('#lq-gr .lq-cd')[0].querySelectorAll('.lq-cn img').length),300));
    });
    assert.equal(conds,6,'condição escondida no cartão');
    srv.close();
  });

  // 0.13.0: terceiro teste em mesa
  run('viagem: um clique por passo, do preparo à chegada',{role:'mestre'},async p=>{
    await mesa.explore(p);
    await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="chat-notifications" style="position:fixed;right:20px;bottom:120px;width:300px"><div class="message" id="rolagem" style="height:80px"><div class="osc-exp-chat">DIA CALMO</div></div><div class="message" id="outro" style="height:80px">Outro aviso</div></div>'));
    await p.waitForTimeout(400);
    assert.equal(await p.locator('#rolagem').isVisible(),false,'a rolagem aparece duas vezes');
    const covered=await p.evaluate(()=>{const a=document.querySelector('#outro').getBoundingClientRect();return [...document.querySelectorAll('.lq-cmd')].some(e=>{const b=e.getBoundingClientRect();return a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom})});
    assert.equal(covered,false,'aviso atrás do leque');
    const go=async(label,stage)=>{await p.click(`.lq-cmd:has-text("${label}")`);await p.waitForTimeout(450);if(stage)assert.equal(await p.evaluate(()=>mesa.Explore.state().trip?.stage),stage,label)};
    await go('CHAMAR GRUPO','escolha');
    await go('PELA MATA','dia');
    await p.evaluate(()=>{mesa.dados=[8]});
    await go('ROLAR POR','sorte');
    assert.equal(await p.locator('.vj-cartas .vj-ct').count(),3);
    await p.locator('.vj-cartas .vj-ct').nth(1).click();
    const nome=await p.locator('.vj-cartas .vj-ct.on h4').innerText();
    await go('USAR ESTE','cena');
    assert.equal((await p.innerText('#lq-ctr h2')).toLowerCase(),nome.toLowerCase());
    await go('DEU CERTO','cena');
    await go('SEGUIR VIAGEM','noite');
    await go('INVESTIGAR','achado');
    assert.match(await p.innerText('#lq-ctr'),/Vila de Brisa/i);
    await go('SEGUIR','dia');
    await go('ROLAR POR','chegada');
    assert.equal(await p.locator('.vj-dias > *').count(),3);
    await go('ENCERRAR JORNADA');
    assert.equal(await p.evaluate(()=>mesa.Explore.state().trip),null);
  });
  run('cor do herói e Identidade iguais no combate, na viagem e no descanso',{role:'jogador'},async p=>{
    await p.evaluate(()=>{(mesa.flags.h0??={}).color='#6dffa0';mesa.cs[0].actor.system.resources.identity={name:'Príncipe exilado'}});
    const seen=()=>p.evaluate(()=>[getComputedStyle(document.querySelector('.lq-plV')).getPropertyValue('--lq-p').trim(),getComputedStyle(document.querySelector('.lq-cd')).getPropertyValue('--lq-p').trim(),document.querySelector('.lq-plV i').textContent,document.querySelectorAll('.lq-cd .lq-x').length]);
    const want=['#6dffa0','#6dffa0','Príncipe exilado',4];
    await turn(p,'ch0');await p.waitForTimeout(300);assert.deepEqual(await seen(),want,'combate');
    await mesa.explore(p);await p.waitForTimeout(300);assert.deepEqual(await seen(),want,'viagem');
    await mesa.rest(p,{rested:true});await p.waitForTimeout(300);assert.deepEqual(await seen(),want,'descanso');
    assert.equal(await p.locator('.lq-cd .lq-idt').first().innerText(),'Príncipe exilado');
  });

  // 0.11.0: o que apareceu no primeiro teste em mesa de verdade
  const crossing=(p,a,b)=>p.evaluate(([a,b])=>{
    const boxes=sel=>[...document.querySelectorAll(sel)].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
    return boxes(a).some(x=>boxes(b).some(y=>x.left<y.right-3&&y.left<x.right-3&&x.top<y.bottom-3&&y.top<x.bottom-3));
  },[a,b]);
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao','bordado'])for(const [width,height] of [[1920,1080],[1366,768],[2560,1600]])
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
  run('camera man sem escolha do mestre abre a viagem como transmissão',{role:'transmissao'},async p=>{
    await p.evaluate(()=>{config.streamUser='';game.user.name='Camera Man';if(!game.users.includes(game.user))game.users.push(game.user);document.body.insertAdjacentHTML('beforeend','<div id="hotbar" style="position:fixed;bottom:0;height:80px;width:700px"></div>')});
    await mesa.explore(p);await mesa.etapa(p,'escolha');await p.waitForTimeout(400);
    assert.equal(await p.locator('#hotbar').isVisible(),false,'barra do Foundry na live');
    assert.equal(await p.locator('.lq-cmd:visible').count(),0,'leque de voto na live');
    assert.match(await p.innerText('#osc-root'),/VOTAÇÃO/);
  });
  run('OBS: imagem que nunca responde não prende a janela',{role:'mestre'},async p=>{
    const srv=await obsTable(p);
    await p.route('**/presa.png',()=>{});
    await p.evaluate(async()=>{
      config.obsOn=false;mesa.cs[0].actor.prototypeToken={texture:{src:'/presa.png'}};
      (await import('/scripts/features/obs/portraits.mjs')).openPortraits();
    });
    await p.waitForFunction(()=>/Desligado/.test(document.querySelector('.lq-obs output')?.textContent),null,{timeout:15000});
    assert.ok(await p.locator('.lq-obs .lq-previa img').count(),'sem prévia');
    p.errors=p.errors.filter(e=>!/token do OBS/.test(e));
    srv.close();
  });
  for(const [style,variants] of Object.entries({pinceladas:['seca','nanquim','aquarela','giz','spray'],pixel:['nevoa','serpente','couro','ruina'],olhar:['lamina','manga','aco','raio','veu'],colagem:['creme','papelpreto'],bordado:['linho'],terror:['espirito','psi','sla','corpo'],constelacao:['noite','carta','vila']}))run(`OBS: números inteiros e furo livre ${style}`,{style,role:'mestre'},async p=>{
    await obsTable(p).then(srv=>srv.close());
    for(const variant of variants)for(const side of ['direita','esquerda']){
      const r=await p.evaluate(async({variant,side})=>{
        for(const k of ['lequeTexture','lequePixel','lequeOlhar','lequeColagem','lequeConstelacao','lequeBordado','lequeTerror'])config[k]=variant;
        const {snapshot}=await import('/scripts/features/obs/portraits.mjs'),{heroImage}=await import('/scripts/features/obs/card.mjs');
        const {tema,herois:[h]}=await snapshot();
        Object.assign(h,{pv:[128,140],pm:[100,110],pi:12,situacao:'',condicoes:[]});
        // o quadro montado para medir: o fim da tinta da barra contra o começo do número
        let gap=99;
        const add=document.body.append;
        document.body.append=function(...n){add.apply(this,n);const root=n[0].shadowRoot;if(!root)return;
          for(const row of root.querySelectorAll('.lq-ro:not(.lq-x)')){const bar=row.querySelector('.lq-bx'),num=row.querySelector('u');
            const z=num.currentCSSZoom??1,over=Math.max(0,...['::before','::after'].map(x=>-parseFloat(getComputedStyle(bar,x).right)||0));
            // no Pixel a barra corre por baixo da linha do número, de ponta a ponta
            if(root.querySelector('.lq-pixel')){if(bar.getBoundingClientRect().top<num.getBoundingClientRect().top+num.getBoundingClientRect().height*.6)gap=-1}
            else gap=Math.min(gap,(num.getBoundingClientRect().left-bar.getBoundingClientRect().right)/z-over);
            if(getComputedStyle(num).zIndex!=='2')gap=-99}};
        const blob=await heroImage(h,tema,{format:'cartao',side,mp:true,extra:true,ident:true,style:''});
        delete document.body.append;
        const i=await createImageBitmap(blob),c=new OffscreenCanvas(980,480).getContext('2d');c.drawImage(i,0,0);
        const d=c.getImageData(side==='direita'?24:372,70,584,322).data;let n=0;for(let k=3;k<d.length;k+=4)n+=d[k]>0;
        return {gap,hole:n/(d.length/4)};
      },{variant,side});
      assert.ok(r.gap>=0,`${variant}: barra em cima do número (${r.gap})`);
      // o avatar passa um pouco para dentro da câmera, de propósito; a moldura não
      assert.ok(r.hole<.03,`${variant} ${side}: moldura dentro da câmera (${r.hole})`);
    }
  });
  run('janela dos retratos: prévia, endereço e janela avulsa',{role:'mestre'},async p=>{
    const srv=await obsTable(p);
    await p.evaluate(async()=>{config.obsOn=false;await (await import('/scripts/features/obs/portraits.mjs')).openPortraits()});
    await p.waitForSelector('.lq-obs .lq-previa img');
    assert.equal(srv.files.size,0,'desligado não grava');
    await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async x=>{window.copiado=x}}}));
    await p.click('[data-a=copiar]');
    await p.waitForFunction(()=>/envio ligado/.test(document.querySelector('.lq-obs output').textContent));
    assert.equal(srv.files.size,4);
    assert.equal(await p.evaluate(()=>copiado),'%localappdata%\\FoundryVTT\\Data\\otherside-avatares');
    // Foundry portátil: o caminho colado pelo mestre vale na próxima cópia
    await p.fill('.lq-obs [name=path]','D:\\V14\\Data');
    await p.click('[data-a=copiar]');
    await p.waitForFunction(()=>copiado==='D:\\V14\\Data\\otherside-avatares');
    assert.match(await p.innerText('.lq-obs [name=camera]'),/Automático/);
    const [w]=await Promise.all([p.context().waitForEvent('page'),p.evaluate(()=>{document.querySelector('.lq-passos details').open=true;document.querySelector('[data-a=janela]').click()})]);
    await w.waitForFunction(()=>document.querySelector('img')?.naturalWidth===520);
    await w.close();
    const before=await p.getAttribute('.lq-previa img','src');
    assert.equal(await p.locator('.lq-obs [name=side]').isVisible(),false);
    await p.selectOption('.lq-obs [name=back]','nada');
    await p.waitForFunction(src=>document.querySelector('.lq-previa img')?.src!==src&&/gravada/.test(document.querySelector('.lq-obs output').textContent),before);
    assert.ok((await look(p,srv.files.get('/cain.png'))).clear>=0);
    srv.close();
  });
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao','bordado'])run(`acampamento sem sobreposição ${style}`,{style,role:'mestre'},async p=>{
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
    await mesa.event(p);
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
  for(const style of ['pinceladas','pixel','olhar','colagem','constelacao','bordado'])run(`banners ${style}`,{style,role:'mestre',foes:'grupo',sidebar:348},async p=>{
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
