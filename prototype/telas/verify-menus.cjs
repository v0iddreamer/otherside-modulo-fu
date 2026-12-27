// Menus que não se cobrem e que o mestre move. Uso: node prototype/telas/verify-menus.cjs [filtro]
// Abre cada situação da mesa como mestre, em cada estilo e tamanho de tela, e mede peça contra peça.
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');

const STYLES = ['pinceladas', 'pixel', 'olhar', 'colagem', 'constelacao','bordado'];
const LONG = 'O corredor termina num salão redondo coberto de espelhos. Cada um mostra o grupo de um jeito, e um deles não mostra ninguém. O ar pesa, cada passo ecoa duas vezes e a porta some assim que o último entra. Alguém cochicha um nome atrás do vidro, e o chão treme de leve a cada resposta errada.';
const TALK = { npcs: [{ id: 'n1', name: 'Anselmo', figura: 'ferreiro', img: '', dentro: true }, { id: 'n2', name: 'Ilmara', figura: 'sacerdotisa', img: '', dentro: true }], alvo: 'n1', frase: 'O prefeito não quer que vocês saibam o que há na mina velha.' };

const turn = (p, id) => p.evaluate((id) => {
  const c = mesa.combat;
  c.combatant = mesa.cs.get(id);
  c.isTurnStarted = true;
  c.system.currentTurn = id[1] === 'h' ? 'friendly' : 'hostile';
  mesa.Stage.refresh();
}, id);
const tools = async (p) => { await p.waitForTimeout(250); await p.click('[data-lq=mesa]'); };
const magic = async (p) => { await p.waitForTimeout(250); await p.click('.lq-cmd:has-text("MAGIA")'); };
const result = (p) => p.evaluate(() => {
  mesa.Results.cur = { msgId: 'x', title: 'Guardião → Garra', action: 'Garra', total: 14, rows: ['Cain', 'Sorreio', 'Luna'].map((name, i) => ({ key: `k${i}`, name, result: i ? 'hit' : 'miss', label: '14 dano', action: 'applyDamage' })), t: Date.now() };
  mesa.Results.render();
});
const event = async (p, kind) => { await mesa.explore(p); await mesa.event(p, kind); };
const full = async (p) => { await p.waitForTimeout(250); await p.locator('[data-lq=full]').first().click(); };
const editor = (p) => p.evaluate(() => { mesa.Explore.editor = true; mesa.Explore.refresh(); });
const long = (p) => p.evaluate((text) => { document.querySelector('#lq-ctr p').textContent = text; mesa.Leque._center(); }, LONG);

/** Tudo que o mestre vê aberto na mesa. */
const SCENES = {
  combate: async () => {},
  criatura: (p) => turn(p, 'cf0'),
  'criatura e ferramentas': async (p) => { await turn(p, 'cf0'); await tools(p); },
  'magia da criatura': async (p) => { await turn(p, 'cf0'); await magic(p); },
  'mira da criatura': async (p) => { await turn(p, 'cf0'); await magic(p); await p.waitForTimeout(350); await p.click('#lq-ds b'); },
  'golpe da criatura': async (p) => {
    await turn(p, 'cf0');
    await p.waitForTimeout(200);
    await p.evaluate(() => golpe('f0', 'Olhar do abismo', game.actors.filter((a) => a.type === 'character').map((a, i) => [a.id, i % 2 ? 'miss' : 'hit'])));
    await p.waitForTimeout(400);
  },
  'dano a aplicar': async (p) => { await turn(p, 'cf0'); await result(p); },
  'dano a aplicar e magia': async (p) => { await turn(p, 'cf0'); await result(p); await magic(p); },
  'dano a aplicar e ferramentas': async (p) => { await turn(p, 'cf0'); await result(p); await tools(p); },
  'menu do primeiro herói': async (p) => { await turn(p, 'cf0'); await p.locator('#lq-gr .lq-cd').first().click({ button: 'right' }); },
  'menu do último herói': async (p) => { await turn(p, 'cf0'); await p.locator('#lq-gr .lq-cd').last().click({ button: 'right' }); },
  teste: (p) => mesa.check(p),
  'teste e ferramentas': async (p) => { await mesa.check(p); await tools(p); },
  viagem: (p) => mesa.explore(p),
  'viagem e ferramentas': async (p) => { await mesa.explore(p); await tools(p); },
  'editor do mapa': async (p) => { await mesa.explore(p); await editor(p); },
  'editor e perigo': async (p) => { await event(p, 'perigo'); await editor(p); },
  'editor e cidade': async (p) => { await event(p, 'assentamento'); await editor(p); },
  perigo: (p) => event(p, 'perigo'),
  'perigo de texto longo': async (p) => { await event(p, 'perigo'); await p.waitForTimeout(300); await long(p); },
  'perigo e ferramentas': async (p) => { await event(p, 'perigo'); await tools(p); },
  cidade: (p) => event(p, 'assentamento'),
  'cidade completa': async (p) => { await event(p, 'assentamento'); await full(p); },
  masmorra: async (p) => { await mesa.explore(p); await mesa.dungeon(p); },
  'masmorra de texto longo': async (p) => { await mesa.explore(p); await mesa.dungeon(p); await p.waitForTimeout(300); await long(p); },
  'masmorra e ferramentas': async (p) => { await mesa.explore(p); await mesa.dungeon(p); await tools(p); },
  descanso: (p) => mesa.rest(p, { rested: true, picks: { h0: { act: 'Forjar arma', bond: 'Luna' } } }),
  'descanso e ferramentas': async (p) => { await mesa.rest(p, { rested: true, picks: { h0: { act: 'Forjar arma', bond: 'Luna' } } }); await tools(p); },
  conversa: (p) => mesa.talk(p, TALK),
};

/** Pares de peças que se cobrem, e peças que saem da tela. Compara corpo com corpo, não o contorno do conjunto. */
const clashes = (p) => p.evaluate(() => {
  const pick = ['#lq-cri > *', '#lq-fx', '#lq-ac > *', '#lq-sl > *', '#lq-feitos', '#lq-gr > *', '#lq-ok > *', '#lq-aba > *', '#lq-gav > *', '#lq-ds > *', '#lq-ctr', '#lq-df .lq-ey', '#lq-fan .lq-rib', '#lq-fan .lq-cmd', '#lq-pl > *', '#lq-info', '#lq-zn', '.osc-z2', '.osc-z4', '.osc-ap', '.osc-ctx', '.cv-npcs', '.cv-herois', '.cv-lugar', '.cv-rod', '.cv-tit', '.cv-frase'];
  // título e frase da conversa têm caixa mais larga que o texto: vale o texto
  const body = (e) => { if (!e.matches('.cv-tit, .cv-frase')) return e.getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const all = pick.map((sel) => ({ sel, rects: [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map(body).filter((b) => b.width && b.height) }));
  const fan = (s) => s.startsWith('#lq-fan');
  const out = [];
  all.forEach((a, i) => {
    if (!fan(a.sel) && a.rects.some((b) => b.left < -14 || b.right > innerWidth + 14 || b.top < -14 || b.bottom > innerHeight + 14)) out.push(`${a.sel} sai da tela`);
    for (const b of all.slice(i + 1)) {
      if (fan(a.sel) && fan(b.sel)) continue;
      const hit = a.rects.flatMap((x) => b.rects.map((y) => [Math.min(x.right, y.right) - Math.max(x.left, y.left), Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top)])).find(([w, h]) => w > 12 && h > 12);
      if (hit) out.push(`${a.sel} x ${b.sel} (${hit.map(Math.round).join('x')})`);
    }
  });
  return out;
});

const mode = (p) => p.evaluate(() => mesa.Mover.toggle(true));
const drag = async (p, sel, dx, dy, at) => {
  const b = await p.locator(sel).first().boundingBox();
  const [x, y] = at ? [b.x + at[0], b.y + at[1]] : [b.x + b.width / 2, b.y + b.height / 2];
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 });
  await p.mouse.move(x + dx, y + dy, { steps: 3 });
  await p.mouse.up();
  await p.waitForTimeout(60);
};
const frame = (key) => `.mv-m[data-key="${key}"]`;
const spot = (p, sel) => p.locator(`${sel}:visible`).first().boundingBox().then((b) => [b.x, b.y].map(Math.round));
const saved = (p) => p.evaluate(() => config.lequeMoves ?? {});
const near = (a, b, msg) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= 3), `${msg}: ${a} em vez de ${b}`);

async function main() {
  const t = await mesa.open();
  const only = process.argv[2];
  const failures = [];
  const jobs = [];
  const run = (name, opts, fn) => (!only || new RegExp(only).test(name)) && jobs.push(async () => {
    const p = await mesa.table(t, { role: 'mestre', foes: 'grupo', ...opts });
    await p.evaluate(async () => {
      mesa.Mover = (await import('/scripts/features/leque/mover.mjs')).Mover;
      mesa.Leque = (await import('/scripts/features/leque/hud.mjs')).Leque;
    });
    try {
      await fn(p);
      assert.deepEqual([...new Set(p.errors)], []);
      console.log(`${name} OK`);
    } catch (err) {
      failures.push(name);
      console.log(`${name} FALHOU: ${err.stack.slice(0, 700)}`);
    }
    await p.close();
  });

  const screens = { 1920: { width: 1920, height: 1080 }, 2560: { width: 2560, height: 1600, sidebar: 320, foes: 'muitos', heroes: 6 } };
  for (const style of STYLES) {
    for (const [size, opts] of Object.entries(screens)) {
      for (const [name, open] of Object.entries(SCENES)) {
        run(`cobre ${style} ${size} ${name}`, { style, ...opts }, async (p) => {
          await open(p);
          await p.waitForTimeout(500);
          assert.deepEqual(await clashes(p), []);
        });
      }
    }
    // com peças espalhadas pelo mestre, nenhuma cena nova pode nascer com uma em cima da outra
    for (const [n, moves] of [{ gr: { x: 420, y: -300 }, cri: { x: 1200, y: 130 } }, { hz: { x: -560, y: -120 }, fx: { x: -600, y: 420 } }, { cri: { x: 60, y: 420 }, aba: { x: -900, y: 300 }, gav: { x: -700, y: 0 } }].entries()) {
      for (const name of ['magia da criatura', 'golpe da criatura', 'teste e ferramentas', 'cidade', 'masmorra e ferramentas', 'descanso']) {
        run(`movido ${n} ${style} ${name}`, { style }, async (p) => {
          await p.evaluate((moves) => { config.lequeMoves = moves; mesa.Mover._saved = null; }, moves);
          await SCENES[name](p);
          await p.waitForTimeout(950);
          assert.deepEqual(await clashes(p), []);
        });
      }
    }
  }

  run('mover: arrasta, guarda, reabre no lugar e restaura', {}, async (p) => {
    await turn(p, 'cf0');
    await p.waitForTimeout(300);
    const home = await spot(p, '#lq-gr');
    await p.click('[data-lq=mesa]');
    await p.click('[data-lq=mover]');
    await p.waitForTimeout(300);
    await drag(p, frame('gr'), 300, -250);
    near(await spot(p, '#lq-gr'), [home[0] + 300, home[1] - 250], 'grupo');
    assert.deepEqual(await saved(p), { gr: { x: 300, y: -250 } });
    await p.click('[data-mv=fim]');
    assert.equal(await p.locator('#osc-mover').count(), 0);
    await p.evaluate(() => { mesa.Mover._saved = null; mesa.Stage.refresh(); });
    await p.waitForTimeout(200);
    near(await spot(p, '#lq-gr'), [home[0] + 300, home[1] - 250], 'grupo depois de reabrir');
    // continua clicável no lugar novo
    await p.locator('#lq-gr .lq-cd').first().click({ button: 'right' });
    assert.equal(await p.locator('.osc-ctx').count(), 1);
    await mode(p);
    await p.waitForTimeout(200);
    await p.click('[data-mv=reset]');
    await p.waitForTimeout(200);
    near(await spot(p, '#lq-gr'), home, 'grupo restaurado');
    assert.deepEqual(await saved(p), {});
  });
  run('mover: peça não para em cima de outra nem sai da tela', {}, async (p) => {
    await turn(p, 'cf0');
    await mode(p);
    await p.waitForTimeout(400);
    await drag(p, frame('fx'), 0, 900);
    await drag(p, frame('gr'), 900, 0);
    await drag(p, frame('cri'), 3000, -900);
    await p.waitForTimeout(200);
    assert.deepEqual(await clashes(p), []);
  });
  run('mover: dois cliques devolvem uma peça, setas movem', {}, async (p) => {
    await turn(p, 'cf0');
    await mode(p);
    await p.waitForTimeout(400);
    await drag(p, frame('fx'), 100, 200);
    await drag(p, frame('cri'), 40, 200);
    await p.dblclick(frame('fx'));
    await p.waitForTimeout(100);
    assert.deepEqual(Object.keys(await saved(p)), ['cri']);
    await p.focus(frame('gr'));
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('ArrowUp');
    assert.deepEqual((await saved(p)).gr, { x: 0, y: -20 });
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('#osc-mover').count(), 0);
  });
  run('mover: toda peça tem moldura em toda cena', { heroes: 4 }, async (p) => {
    const names = async () => { await mode(p); await p.waitForTimeout(300); return p.locator('.mv-m').evaluateAll((l) => l.map((x) => x.dataset.key).sort()); };
    await turn(p, 'cf0');
    await magic(p);
    await p.waitForTimeout(300);
    assert.deepEqual(await names(), ['aba', 'cri', 'fx', 'gav', 'gr', 'hz', 'info']);
    await mesa.explore(p);
    await mesa.dungeon(p);
    await p.waitForTimeout(300);
    assert.deepEqual(await names(), ['aba', 'cri', 'ctr', 'fx', 'gr', 'hz', 'sl']);
  });
  run('mover: janela completa e editor, segurando o fundo', {}, async (p) => {
    await event(p, 'assentamento');
    await full(p);
    await p.waitForTimeout(300);
    const a = await spot(p, '.osc-z4');
    await drag(p, '.osc-z4:visible', -200, 120, [600, 60]);
    near(await spot(p, '.osc-z4'), [a[0] - 200, a[1] + 120], 'janela completa');
    await p.evaluate(() => mesa.Explore.refresh());
    await p.waitForTimeout(200);
    near(await spot(p, '.osc-z4'), [a[0] - 200, a[1] + 120], 'janela completa redesenhada');
    await editor(p);
    await p.waitForTimeout(300);
    const b = await spot(p, '.osc-z2');
    await drag(p, '.osc-z2', 60, 90, [400, 30]);
    near(await spot(p, '.osc-z2'), [b[0] + 60, b[1] + 90], 'editor');
  });
  run('mover: resultado do golpe', {}, async (p) => {
    await turn(p, 'cf0');
    await result(p);
    await p.waitForTimeout(300);
    const a = await spot(p, '.osc-ap');
    await drag(p, '.osc-ap', -500, 200, [120, 40]);
    near(await spot(p, '.osc-ap'), [a[0] - 500, a[1] + 200], 'resultado');
    // fora do caminho, a descrição da opção volta a aparecer
    await magic(p);
    await p.waitForTimeout(400);
    assert.equal(await p.locator('#lq-info').isVisible(), true);
  });
  run('mover: preparar combate', {}, async (p) => {
    await p.evaluate(async () => {
      Object.assign(mesa.combat, { scene: { id: 's1', getFlag: () => null } });
      game.combats.get = () => mesa.combat;
      config.staging = { scene: 's1', combat: 'test' };
      (await import('/scripts/staging.mjs')).renderPreparation();
    });
    const a = await spot(p, '#osc-prep');
    await drag(p, '#osc-prep', 150, 200, [300, 90]);
    near(await spot(p, '#osc-prep'), [a[0] + 150, a[1] + 200], 'preparação');
    await p.click('[data-do=fold]');
    near([(await saved(p)).prep.x, (await saved(p)).prep.y], [150, 200], 'preparação guardada');
  });
  run('mover: painéis reabrem onde ficaram', {}, async (p) => {
    const open = () => p.evaluate(async () => (await import('/scripts/personal.mjs')).openPersonalize(() => {}));
    await open();
    const a = await spot(p, '.osc-pz-leque');
    await drag(p, '.osc-pz-leque .j-topo', 150, 40, [200, 15]);
    await p.evaluate(() => document.querySelector('.osc-pz-leque').remove());
    await open();
    near(await spot(p, '.osc-pz-leque'), [a[0] + 150, a[1] + 40], 'Aparência');
  });
  run('mover: cena de conversa', {}, async (p) => {
    await mesa.talk(p, TALK);
    await p.waitForTimeout(400);
    await p.click('[data-cv=mover]');
    await p.waitForTimeout(300);
    const a = await spot(p, '.cv-herois');
    await drag(p, frame('cv-herois'), 0, 250);
    near(await spot(p, '.cv-herois'), [a[0], a[1] + 250], 'heróis');
    await drag(p, frame('cv-rod'), -300, -40);
    await p.click('[data-mv=fim]');
    assert.deepEqual(Object.keys(await saved(p)), ['cv-herois', 'cv-rod']);
    assert.deepEqual(await clashes(p), []);
  });
  run('mover: jogador não tem o modo', { role: 'jogador' }, async (p) => {
    await turn(p, 'ch0');
    await p.waitForTimeout(300);
    assert.equal(await p.locator('[data-lq=mover]').count(), 0);
  });
  run('mover: a transmissão segue o mestre', { role: 'transmissao' }, async (p) => {
    await turn(p, 'cf0');
    await p.waitForTimeout(300);
    const a = await spot(p, '#lq-gr');
    await p.evaluate(() => { config.streamUser = 'cam'; config.gmPersonal = { _moves: { gr: { x: 200, y: -300 } } }; mesa.Stage.refresh(); });
    await p.waitForTimeout(300);
    near(await spot(p, '#lq-gr'), [a[0] + 200, a[1] - 300], 'grupo na live');
  });

  const work = async () => { while (jobs.length) await jobs.shift()(); };
  await Promise.all(Array.from({ length: 4 }, work));
  await t.close();
  if (failures.length) console.log(`${failures.length} falharam`);
  process.exitCode = failures.length ? 1 : 0;
}
main();
