const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(join(__dirname, 'index.html')).href);
    const scale = page.locator('#scale'), role = page.locator('#role'), theme = page.locator('#theme'), mode = page.locator('#mode'), chat = page.locator('#sidebar');
    let n=0;
    for (const [width,height] of [[1920,1080],[2560,1600]]) {
      await page.setViewportSize({width,height});
      for (const l of ['70','100','140']) {
        await scale.selectOption({label:l});
        for (const sidebar of [true,false]) {
          await chat.setChecked(sidebar);
          for (const k of ['battle','travel','rest']) {
            await mode.selectOption(k);
            for (const p of ['player','gm','stream']) {
              await role.selectOption(p);
              const metrics = await page.evaluate(() => {
                const rect = e => e.getBoundingClientRect();
                const panels = [...document.querySelectorAll('.ribbon,.panel:not([hidden])')].map(rect);
                const a = rect(document.querySelector('.stage'));
                const overlaps = (a,b) => a.left < b.right-1 && a.right > b.left+1 && a.top < b.bottom-1 && a.bottom > b.top+1;
                return { page: document.documentElement.scrollWidth > innerWidth, overflow: panels.some(r=>r.left<a.left-1 || r.right>a.right+1), overlap: panels.some((r,i)=>panels.slice(i+1).some(q=>overlaps(r,q))) };
              });
              assert.deepEqual(metrics,{page:false,overflow:false,overlap:false}, JSON.stringify({width,height,l,sidebar,k,p}));
              assert.equal(await page.locator('#gm').isVisible(),p === 'gm');
              assert.equal(await page.locator('#player').isVisible(),p !== 'stream');
              n++;
            }
          }
        }
      }
    }
    await page.setViewportSize({width:390,height:844});
    await mode.selectOption('battle'); await role.selectOption('player'); await chat.check();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
    await page.getByRole('button',{name:'Atacar'}).click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#decision').isVisible(),false);
    await page.getByRole('button',{name:'Atacar'}).click();
    await page.getByRole('button',{name:'Sentinela da Aurora'}).click();
    await page.getByRole('button',{name:'Simular resultado'}).click();
    assert.match(await page.getByRole('status').innerText(),/1 acerto e 1 erro/);
    await mode.selectOption('travel');
    await page.getByRole('button',{name:'Votar na rota'}).click();
    await page.getByRole('button',{name:'Registrar voto de teste'}).click();
    assert.match(await page.getByRole('status').innerText(),/Voto fictício registrado/);
    await mode.selectOption('rest');
    await page.getByRole('button',{name:'Preparar descanso'}).click();
    await page.getByRole('button',{name:'Simular preparação'}).click();
    assert.match(await page.getByRole('status').innerText(),/Nenhum recurso mudou/);
    await role.selectOption('stream');
    assert.equal(await page.locator('.stage button').count(),0);
    await page.setViewportSize({width:1440,height:900});
    await chat.uncheck(); await scale.selectOption({label:'100'}); await mode.selectOption('battle'); await role.selectOption('player');
    await page.getByRole('button',{name:'Atacar'}).click();
    for (const v of ['signal','terminal','paper']) {
      await theme.selectOption(v);
      assert.equal(await page.locator('html').getAttribute('data-theme'),v);
      if (process.env.HUD_SCREENSHOTS_DIR) await page.screenshot({path:join(process.env.HUD_SCREENSHOTS_DIR, 'os-'+v+'.png')});
    }
    assert.deepEqual(errors,[]);
    console.log(n+' combinações desktop; mobile; fluxos combate, exploração e interlúdio; transmissão, temas e ausência de exceções JS: OK');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
