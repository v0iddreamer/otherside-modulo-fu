// Teste de Iniciativa: líder, apoios, resultado e papéis. Uso: node prototype/telas/verify-iniciativa.cjs [pasta dos prints]
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');

/** Combate ainda não iniciado, com o teste no estado pedido. */
const prepare = (p, st = {}) => p.evaluate(async (st) => {
  const { combat } = mesa;
  Object.assign(combat, { started: false });
  const ini = { h0: -1, h1: 0, h2: 2, h3: 0, f0: 12, f1: 9, f2: 7 };
  const dice = { h0: [8, 10], h1: [10, 8], h2: [10, 6], h3: [6, 8] };
  for (const a of game.actors) {
    a.system.derived = { init: { value: ini[a.id] ?? 0 } };
    const [dex, ins] = dice[a.id] ?? [8, 8];
    a.system.attributes = { dex: { current: dex }, ins: { current: ins } };
  }
  const flags = { initiative: { id: 't', heroes: ['h0', 'h1', 'h2', 'h3'], lead: null, difficulty: 12, rolls: [], skip: false, again: false, ...st } };
  combat.getFlag = (_, k) => flags[k] ?? null;
  combat.setFlag = async (_, k, v) => { flags[k] = v; mesa.Shell.refresh(); };
  combat.unsetFlag = async (_, k) => { delete flags[k]; mesa.Shell.refresh(); };
  mesa.Stage.refresh();
  mesa.Shell.refresh();
}, st);
const HALF = [{ id: 'h1', total: 14, crit: false, fumble: false, bond: 2 }, { id: 'h2', total: 8, crit: false, fumble: false, bond: 0 }];
const ALL = [...HALF, { id: 'h3', total: 11, crit: false, fumble: false, bond: 0 }];
const WIN = [...ALL, { id: 'h0', total: 15, crit: false, fumble: false, bond: 0 }];
const LOSE = [...ALL, { id: 'h0', total: 9, crit: false, fumble: false, bond: 0 }];
const cmds = (p) => p.evaluate(() => [...document.querySelectorAll('.lq-cmd')].map((x) => x.querySelector('b').textContent.trim()));
const center = (p) => p.evaluate(() => document.querySelector('#lq-ctr').innerText.replace(/\s+/g, ' ').trim());
/** Nenhum texto do quadro cortado, e o quadro longe do leque e do grupo. */
const clean = (p) => p.evaluate(() => {
  const bad = [...document.querySelectorAll('.lq-tt u')].filter((u) => u.scrollWidth > u.clientWidth + 1 || u.offsetHeight > 1.7 * parseFloat(getComputedStyle(u).fontSize)).map((u) => u.textContent);
  if (document.querySelector('#lq-ctr').hidden) return bad;
  const box = document.querySelector('#lq-ctr').getBoundingClientRect();
  for (const el of document.querySelectorAll('.lq-cmd, .lq-cd')) {
    const r = el.getBoundingClientRect();
    if (r.width && r.left < box.right - 4 && r.right > box.left + 4 && r.top < box.bottom - 4 && r.bottom > box.top + 4) bad.push(`${el.className} sobre o quadro`);
  }
  for (const u of document.querySelectorAll('.lq-tt u')) if (u.getBoundingClientRect().right > box.right) bad.push(`${u.textContent} sai do quadro`);
  return bad;
});

(async () => {
  const out = process.argv[2];
  const lab = await mesa.open();
  let failed = 0;
  const run = async (name, opt, st, fn) => {
    const p = await mesa.table(lab, { foes: 'grupo', ...opt });
    try {
      await prepare(p, st);
      await p.waitForTimeout(450);
      if (out) await p.screenshot({ path: `${out}/${name.replace(/[^\wà-ú]+/gi, '-')}.png` });
      await fn(p);
      assert.deepEqual(await clean(p), []);
      assert.deepEqual(p.errors, []);
      console.log('ok', name);
    } catch (err) {
      failed++;
      console.log('FALHOU', name, err.message);
    }
    await p.close();
  };
  const jobs = [
    ['1 mestre escolhe o líder', { role: 'mestre' }, {}, async (p) => {
      assert.match(await center(p), /Quem lidera\?/i);
      assert.deepEqual(await cmds(p), ['ESCOLHER LÍDER', 'DIFICULDADE', 'DECIDIR SEM TESTE', 'VOLTAR AO PREPARO']);
      await p.click('.lq-cmd:has-text("ESCOLHER")');
      await p.waitForTimeout(400);
      await p.click('.lq-rib:has-text("LUNA")');
      await p.waitForTimeout(400);
      assert.match(await center(p), /Apoio a Luna/i);
    }],
    ['2 jogador se oferece', { role: 'jogador' }, {}, async (p) => {
      assert.deepEqual(await cmds(p), ['EU LIDERO']);
      await p.click('.lq-cmd');
      assert.ok(await p.evaluate(() => sent.some((m) => m.t === 'inilead' && m.actor === 'h0' && m.user === 'jogador')));
    }],
    ['3 jogador rola o apoio', { role: 'jogador' }, { lead: 'h2', rolls: [HALF[0]] }, async (p) => assert.deepEqual(await cmds(p), ['ROLAR'])],
    ['4 lider espera os apoios', { role: 'jogador' }, { lead: 'h0', rolls: HALF }, async (p) => assert.deepEqual(await cmds(p), [])],
    ['5 lider rola', { role: 'jogador' }, { lead: 'h0', rolls: ALL }, async (p) => {
      assert.match(await center(p), /Apoios \+2 · Laço \+2/i);
      assert.deepEqual(await cmds(p), ['ROLAR']);
    }],
    ['6 mestre com vitória', { role: 'mestre' }, { lead: 'h0', rolls: WIN }, async (p) => {
      assert.match(await center(p), /Cain tirou 15 contra 12 Os heróis começam/i);
      assert.equal((await cmds(p))[0], 'COMEÇAR');
    }],
    ['7 live com derrota', { role: 'transmissao' }, { lead: 'h0', rolls: LOSE }, async (p) => {
      assert.match(await center(p), /Os inimigos começam/i);
      assert.deepEqual(await cmds(p), []);
    }],
    ...['pixel', 'olhar', 'colagem', 'constelacao','bordado'].map((style) => [`8 ${style}`, { role: 'jogador', style }, { lead: 'h0', rolls: ALL }, async () => {}]),
    ['9 notebook 1920 com 6 heróis', { role: 'mestre', heroes: 6 }, { heroes: ['h0', 'h1', 'h2', 'h3', 'h4', 'h5'], lead: 'h4', rolls: ALL }, async () => {}],
    ['0 do preparo à primeira rodada', { role: 'mestre' }, {}, async (p) => {
      await mesa.dialogs(p);
      await p.evaluate(async () => {
        const c = mesa.combat;
        await c.unsetFlag('', 'initiative');
        CONFIG.Combat = { documentClass: class {
          async startCombat() {
            const side = await foundry.applications.api.DialogV2.prompt({ classes: ['dialog-first-turn'], window: { title: 'Quem começa?' }, content: '', ok: { label: 'Ok', callback: () => 'friendly' } });
            this.system.firstTurn = this.system.currentTurn = side;
            this.started = true;
            mesa.Stage.refresh();
          }
        } };
        Object.setPrototypeOf(c, CONFIG.Combat.documentClass.prototype);
        c.scene = canvas.scene = { id: 's', getFlag: () => null, updateEmbeddedDocuments: async () => {} };
        canvas.grid = { size: 50 };
        canvas.dimensions = { sceneRect: { x: 0, y: 0, width: 1920, height: 1080 } };
        for (const x of c.combatants) if (x.token) Object.assign(x.token, { width: 1, height: 1, texture: { src: x.actor.img } });
        game.combats = { get: (id) => (id === c.id ? c : null), [Symbol.iterator]: () => [c][Symbol.iterator]() };
        window.changed = (k) => k === 'staging' && Hooks.callAll('otherside-modulo-fu.staging');
        config.prepareBattle = true;
        (await import('/scripts/features/combat/initiative.mjs')).initInitiative();
        (await import('/scripts/staging.mjs')).initStaging();
        await c.startCombat();
      });
      await p.click('[data-do=release]');
      await p.waitForSelector('#osc-prep', { state: 'detached' });
      await p.waitForFunction(() => /Quem lidera\?/i.test(document.querySelector('#lq-ctr').innerText), null, { timeout: 1500 });
      await p.click('.lq-cmd:has-text("VOLTAR")');
      await p.waitForSelector('#osc-prep [data-do=release]');
      await p.click('[data-do=release]');
      await p.click('.lq-cmd:has-text("DECIDIR")');
      await p.waitForTimeout(400);
      await p.click('.lq-rib:has-text("INIMIGOS")');
      await p.waitForFunction(() => mesa.combat.started);
      await p.waitForTimeout(300);
      assert.deepEqual(await p.evaluate(() => [mesa.combat.system.firstTurn, config.staging, document.querySelectorAll('dialog').length, document.querySelector('#osc-prep')]), ['hostile', {}, 0, null]);
    }],
    ['9 janela pequena', { role: 'jogador', width: 1100, height: 700 }, { lead: 'h0', rolls: HALF }, async () => {}],
  ];
  for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map((j) => run(...j)));
  await lab.close();
  process.exit(failed ? 1 : 0);
})();
