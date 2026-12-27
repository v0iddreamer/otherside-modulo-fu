// Oportunidade do crítico e da falha crítica no painel. Uso: node prototype/telas/verify-oportunidade.cjs [pasta dos prints]
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');

const post = (p, id, check, body = '') => p.evaluate(async ({ id, check, body }) => {
  const list = (game.messages ??= []);
  if (!list.get) {
    list.get = (x) => list.find((m) => m.id === x);
    const find = window.fromUuidSync;
    window.fromUuidSync = (u) => (u === 'golpe' ? { name: 'Espada larga', type: 'weapon', actor: game.actors.get('h0'), parent: game.actors.get('h0') } : find(u) ?? null);
    game.actors.forEach((a) => { a.system.affinities = {}; a.toggleStatusEffect = async (k) => { a.statuses.add(k); }; });
    CONFIG.statusEffects.push({ id: 'slow', name: 'Lento' });
    const { initOpportunity } = await import('/scripts/features/combat/opportunity.mjs');
    initOpportunity({ list: () => [{ name: 'Alerta geral', size: 6, filled: 2 }], add: async () => {} }, mesa.Results.opportunity);
  }
  const flags = { projectfu: { ...(check.type === 'accuracy' && { Item: 'golpe' }), Check: { result: 17, primary: { result: 8 }, secondary: { result: 8 }, additionalData: { targets: [{ uuid: 'Actor.f0' }] }, ...check } } };
  const m = { id, timestamp: Date.now(), author: { id: 'alguem' }, visible: true, isContentVisible: true, speaker: { alias: 'Cain' }, flags, getFlag: (s, k) => flags[s]?.[k] };
  m.update = async (c) => { Object.assign(flags, c.flags); Hooks.callAll('updateChatMessage', m, c); };
  list.push(m);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-3000px';
  box.innerHTML = `<li data-message-id="${id}"><div class="message-content">${body}</div></li>`;
  document.body.append(box);
  Hooks.callAll('renderChatMessageHTML', m, box);
}, { id, check, body });
const DANO = '<span class="flexrow"><span class="target total hit flexrow"><div>Guardião</div></span><div class="pfu-tags"><a data-action="applyDamage" data-id="Actor.f0" data-fields="e30="><span>Aplicar Dano</span></a></div></span>';
const CRIT = { type: 'accuracy', actorUuid: 'Actor.h0', itemUuid: 'golpe', critical: true };
const open = (p) => p.evaluate(() => !document.querySelector('.osc-ap').hidden);
const click = async (p, text) => { await p.locator('.osc-ap button', { hasText: new RegExp(`^${text}$`, 'i') }).first().click(); await p.waitForTimeout(80); };
const cut = (p) => p.evaluate(() => {
  const panel = document.querySelector('.osc-ap');
  const box = panel.getBoundingClientRect();
  return [panel.scrollHeight > panel.clientHeight + 1 && 'altura', ...[...panel.querySelectorAll('button, p, input')].filter((b) => {
    const r = b.getBoundingClientRect();
    return r.left < box.left - 1 || r.right > box.right + 1 || r.right > innerWidth || r.bottom > innerHeight || r.top < 0 || b.scrollWidth > b.clientWidth + 1;
  }).map((b) => b.innerText)].filter(Boolean);
});

(async () => {
  const out = process.argv[2];
  const lab = await mesa.open();
  let failed = 0;
  const run = async (name, opt, fn) => {
    const p = await mesa.table(lab, { foes: 'grupo', ...opt });
    try {
      await fn(p);
      assert.deepEqual(p.errors, []);
      console.log('ok', name);
    } catch (err) {
      failed++;
      console.log('FALHOU', name, err.message);
      if (out) await p.screenshot({ path: `${out}/falha-${failed}.png` });
    }
    await p.close();
  };
  const jobs = [];
  jobs.push(() => run('crítico: aplica o dano, gasta a oportunidade e só então fecha', {}, async (p) => {
    await post(p, 'a', CRIT, DANO);
    await p.waitForTimeout(150);
    await click(p, 'aplicar dano');
    assert.ok(await open(p), 'fechou com a oportunidade pendente');
    await click(p, 'escolher');
    await click(p, 'aflição');
    await click(p, 'gárgula');
    await click(p, 'lento');
    await click(p, 'usar aflição');
    await p.waitForTimeout(150);
    assert.equal(await open(p), false);
    assert.ok(await p.evaluate(() => game.actors.get('f1').statuses.has('slow')));
  }));
  jobs.push(() => run('outro resultado passa na frente e a oportunidade volta', {}, async (p) => {
    await post(p, 'a', CRIT, DANO);
    await p.waitForTimeout(100);
    await post(p, 'b', { ...CRIT, critical: false, primary: { result: 3 } }, DANO);
    await p.waitForTimeout(100);
    assert.equal(await p.locator('.osc-op').count(), 0);
    await click(p, 'aplicar dano');
    assert.equal(await p.locator('.osc-op').count(), 1);
  }));
  jobs.push(() => run('jogador: falha da criatura abre, a do próprio herói não', { role: 'jogador' }, async (p) => {
    await post(p, 'a', { type: 'open', actorUuid: 'Actor.h0', fumble: true });
    await p.waitForTimeout(100);
    assert.equal(await open(p), false);
    await post(p, 'b', { type: 'magic', actorUuid: 'Actor.f0', fumble: true });
    await p.waitForTimeout(100);
    assert.ok(await open(p));
    await click(p, 'escolher');
    await click(p, 'favor');
    await click(p, 'usar favor');
    assert.equal(await p.evaluate(() => sent.at(-1).t), 'opp');
  }));
  jobs.push(() => run('a tela da live não mostra a escolha', { role: 'transmissao' }, async (p) => {
    await post(p, 'a', CRIT, DANO);
    await p.waitForTimeout(100);
    assert.equal(await open(p), false);
  }));
  for (const style of ['pinceladas', 'pixel', 'olhar', 'colagem', 'constelacao','bordado']) {
    for (const width of [1920, 1050]) {
      jobs.push(() => run(`cabe na tela: ${style} ${width}`, { style, width, height: width === 1920 ? 1080 : 800 }, async (p) => {
        await post(p, 'a', CRIT, DANO);
        await p.waitForTimeout(150);
        if (out) await p.screenshot({ path: `${out}/${style}-${width}-0.png` });
        await click(p, 'escolher');
        await p.waitForTimeout(300);
        if (out) await p.screenshot({ path: `${out}/${style}-${width}-lista.png` });
        assert.deepEqual(await cut(p), []);
        await click(p, 'aflição');
        assert.deepEqual(await cut(p), []);
        await click(p, 'gárgula');
        await click(p, 'lento');
        await p.waitForTimeout(300);
        if (out) await p.screenshot({ path: `${out}/${style}-${width}-1.png` });
        assert.deepEqual(await cut(p), []);
        await click(p, 'aflição');
        await click(p, 'conexão');
        await click(p, 'novo laço');
        await p.fill('.osc-ap input', 'O Guardião de Latão');
        await p.locator('.osc-ap input').press('Tab');
        await click(p, 'admiração');
        await p.waitForTimeout(300);
        if (out) await p.screenshot({ path: `${out}/${style}-${width}-2.png` });
        assert.deepEqual(await cut(p), []);
      }));
    }
  }
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); }));
  await lab.close();
  process.exit(failed ? 1 : 0);
})();
