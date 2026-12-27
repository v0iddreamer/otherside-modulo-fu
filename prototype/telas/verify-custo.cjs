// Gastar recurso no painel de resultado. Uso: node prototype/telas/verify-custo.cjs [pasta dos prints]
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');

const pack = (v) => Buffer.from(JSON.stringify(v)).toString('base64');
const button = (action, data, label) => `<div class="pfu-tags"><a data-action="${action}" ${Object.entries(data).map(([k, v]) => `data-${k}="${v}"`).join(' ')}><span class="fu-tag">${label}</span></a></div>`;
const target = (name, id, hit = true) => `<span class="flexrow"><span class="target total ${hit ? 'hit' : 'miss'} flexrow"><div>${name}</div></span>${button('applyDamage', { id, fields: pack({ d: 1 }) }, 'Aplicar Dano')}</span>`;
const cost = (id = 'Actor.h0') => button('applyResourceLoss', { actor: id, item: 'golpe', resource: 'mp', amount: 10 }, 'Gastar 10 PM');
const HIT = target('Gárgula', 'Actor.f1'), MISS = target('Gárgula', 'Actor.f1', false);

const post = (p, id, body, { check = true, crit = false, targets = ['Actor.f0'] } = {}) => p.evaluate(({ id, body, check, crit, targets }) => {
  const find = (window.findActor ??= window.fromUuidSync);
  window.fromUuidSync = (u) => (u === 'golpe' ? { name: 'Golpe Sombrio', type: 'skill', actor: game.actors.get('h0'), parent: game.actors.get('h0') } : find(u) ?? null);
  window.clicks ??= [];
  const list = Array.isArray(game.messages) ? game.messages : (game.messages = []);
  list.get = (x) => list.find((m) => m.id === x);
  const flags = { Item: 'golpe', ...(check ? { Check: { result: 14, critical: crit, additionalData: { targets: targets.map((uuid) => ({ uuid })) } } } : {}) };
  const m = { id, timestamp: Date.now(), author: { id: game.user.id }, visible: true, isContentVisible: true, speaker: { alias: 'Cain' }, flags: { projectfu: flags }, getFlag: (_, k) => flags[k] };
  list.push(m);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-3000px';
  box.innerHTML = `<li data-message-id="${id}"><div class="message-content">${body}</div></li>`;
  document.body.append(box);
  box.querySelectorAll('a[data-action]').forEach((a) => a.addEventListener('click', () => clicks.push(`${a.dataset.action} ${a.dataset.actorId ?? a.dataset.id ?? '-'}`)));
  Hooks.callAll('renderChatMessageHTML', m, box);
}, { id, body, check, crit, targets });
const panel = (p) => p.evaluate(() => [...document.querySelectorAll('.osc-ap-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
const clicks = (p) => p.evaluate(() => window.clicks);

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
    }
    await p.close();
  };
  // o módulo do sistema não existe aqui: um de mentira anota o que seria gasto
  const system = (p) => p.route('**/systems/projectfu/**', (r) => r.fulfill({ contentType: 'text/javascript', body: `
    export class InlineSourceInfo { static fromInstance(a, i) { return { actor: a.uuid, item: i?.name }; } }
    export class ResourceRequest { constructor(s, t, k, n) { Object.assign(this, { s, t, k, n }); } }
    export const ResourcePipeline = { async processLoss(r) { (window.paid ??= []).push([r.t[0].name, r.k, r.n, r.s.item]); } };` }));
  await run('jogador gasta o custo do próprio feitiço', { role: 'jogador' }, async (p) => {
    await post(p, 'a', HIT + cost());
    await p.waitForTimeout(150);
    assert.match((await panel(p))[1], /^CUSTO GASTAR 10 PM$/i);
    assert.equal(await p.locator('[data-res=pay]').count(), 0, 'o custo já está na tela');
    await p.click('text=/gastar 10 pm/i');
    assert.deepEqual(await clicks(p), ['applyResourceLoss -']);
    assert.match((await panel(p))[1], /ENVIADO/);
  });
  await run('errou ou falhou: o custo continua', { role: 'jogador' }, async (p) => {
    await post(p, 'a', MISS + cost());
    await p.waitForTimeout(150);
    assert.deepEqual((await panel(p)).length, 1);
    await p.click('text=/gastar 10 pm/i');
    assert.deepEqual(await clicks(p), ['applyResourceLoss -']);
    assert.equal(await p.locator('.osc-ap').isVisible(), false);
    await post(p, 'b', MISS);
    await p.waitForTimeout(150);
    assert.equal(await p.locator('.osc-ap').isVisible(), false);
  });
  await run('jogador não vê o custo da ficha de outro', { role: 'jogador' }, async (p) => {
    await post(p, 'a', HIT + cost('Actor.h2'));
    await p.waitForTimeout(150);
    assert.equal((await panel(p)).length, 1);
  });
  await run('pago em outro computador, some aqui', {}, async (p) => {
    await post(p, 'a', MISS + cost());
    await p.waitForTimeout(150);
    const note = (uuid) => p.evaluate((uuid) => Hooks.callAll('createChatMessage', { id: 'n', flags: {}, speaker: {}, getFlag: () => null, content: `<a data-action="revertResourceLoss" data-uuid="${uuid}" data-resource="mp" data-amount="10"></a>` }), uuid);
    await note('Actor.h2');
    assert.equal(await p.locator('.osc-ap').isVisible(), true);
    await note('Actor.h0');
    assert.equal(await p.locator('.osc-ap').isVisible(), false);
  });
  for (const role of ['jogador', 'mestre']) await run(`golpe sem custo: ${role} gasta à mão`, { role }, async (p) => {
    await system(p);
    await p.evaluate(() => { foundry.utils.getRoute = (x) => '/' + x; });
    await post(p, 'a', HIT);
    await p.waitForTimeout(150);
    await p.click('[data-res=pay]');
    await p.fill('[data-pay]', '99');
    await p.click('[data-k=mp]');
    await p.waitForTimeout(100);
    assert.equal(await p.evaluate(() => window.paid), undefined, 'não tem 99 PM');
    assert.match(await p.evaluate(() => notes.join()), /Cain não tem 99 PM/);
    await p.fill('[data-pay]', '20');
    await p.click('[data-k=mp]');
    await p.waitForTimeout(300);
    assert.deepEqual(await p.evaluate(() => window.paid), [['Cain', 'mp', -20, 'Golpe Sombrio']]);
    assert.ok((await panel(p)).some((x) => /^GASTOU 20 PM/.test(x)));
  });
  const jobs = [];
  for (const style of ['pinceladas', 'pixel', 'olhar', 'colagem', 'constelacao']) {
    for (const width of [1920, 1050]) {
      jobs.push(() => run(`cabe na tela: ${style} ${width}`, { role: 'jogador', style, width, height: width === 1920 ? 1080 : 800 }, async (p) => {
        await post(p, 'g', HIT + cost());
        await p.waitForTimeout(150);
        if (out) await p.screenshot({ path: `${out}/${style}-${width}-custo.png` });
        await post(p, 'h', HIT);
        await p.waitForTimeout(150);
        await p.click('[data-res=pay]');
        await p.waitForTimeout(500);
        assert.ok(await p.evaluate(() => { const e = document.querySelector('.osc-ap'); return e.scrollHeight <= e.clientHeight + 1; }), 'o painel está cortado');
        const bad = await p.evaluate(() => {
          const box = document.querySelector('.osc-ap').getBoundingClientRect();
          return [...document.querySelectorAll('.osc-ap button, .osc-ap p, .osc-ap input')].filter((b) => {
            const r = b.getBoundingClientRect();
            return r.left < box.left - 1 || r.right > box.right + 1 || r.right > innerWidth || r.bottom > innerHeight || r.top < 0 || b.scrollWidth > b.clientWidth + 1;
          }).map((b) => b.innerText);
        });
        if (out) await p.screenshot({ path: `${out}/${style}-${width}.png` });
        assert.deepEqual(bad, []);
      }));
    }
  }
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); }));
  await lab.close();
  process.exit(failed ? 1 : 0);
})();
