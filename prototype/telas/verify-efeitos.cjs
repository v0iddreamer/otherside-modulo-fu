// Efeitos do texto do chat no painel, com escolha de quem recebe. Uso: node prototype/telas/verify-efeitos.cjs [pasta dos prints]
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');

const pack = (v) => Buffer.from(JSON.stringify(v)).toString('base64');
const button = (action, data, label) => `<div class="pfu-tags"><a data-action="${action}" ${Object.entries(data).map(([k, v]) => `data-${k}="${v}"`).join(' ')}><span class="fu-tag">${label}</span></a></div>`;
const target = (name, id, hit = true) => `<span class="flexrow"><span class="target total ${hit ? 'hit' : 'miss'} flexrow"><div>${name}</div></span>${button('applyDamage', { id, fields: pack({ d: 1 }) }, 'Aplicar Dano')}</span>`;
const gain = pack({ type: 'hp', amount: 20, sourceInfo: { itemUuid: 'golpe' } });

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
const chips = (p) => p.evaluate(() => [...document.querySelectorAll('.osc-ap-pick button')].map((b) => b.innerText.trim() + (b.disabled ? ' (feito)' : '')));
const clicks = (p) => p.evaluate(() => window.clicks);
const rule = (legend, html) => `<fieldset><legend>${legend}</legend><div class="chat-item-text" data-item-id="regra">${html}</div></fieldset>`;
const TEXT = 'Ao causar dano, um aliado recupera <a class="inline inline-recovery" data-type="mp" data-amount="10">10 MP</a>.';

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
  await run('quem agiu recupera mesmo quando um dos golpes erra', {}, async (p) => {
    await post(p, 'a', target('Guardião', 'Actor.f0', false) + target('Gárgula', 'Actor.f1') + button('updateResource', { 'actor-id': 'Actor.h0', fields: gain }, '20 PV'));
    await p.waitForTimeout(200);
    const rows = await panel(p);
    assert.equal(rows.length, 2);
    assert.match(rows[0], /^GÁRGULA/);
    assert.match(rows[1], /^CAIN/);
    await p.click('.osc-ap-row:nth-child(2) [data-res=apply]');
    assert.deepEqual(await clicks(p), ['updateResource Actor.h0']);
  });
  await run('botão sem alvo pergunta quem recebe e chega a herói sem token', {}, async (p) => {
    await post(p, 'b', button('updateResource', { fields: gain }, '20 PV'), { targets: [] });
    await p.waitForTimeout(200);
    await p.click('[data-res=apply]');
    assert.equal((await chips(p))[0].toUpperCase(), 'CAIN', 'quem agiu vem primeiro');
    await p.click('[data-to="Actor.h2"]');
    assert.deepEqual(await clicks(p), ['updateResource Actor.h2']);
    assert.ok((await chips(p)).some((x) => /luna \(feito\)/i.test(x)));
    assert.equal(await p.evaluate(() => 'actorId' in document.querySelector('[data-message-id=b] a').dataset), false, 'o botão do chat volta ao que era');
  });
  await run('Oportunidade só aparece no crítico', {}, async (p) => {
    const html = target('Gárgula', 'Actor.f1') + '<p>Opportunity: o alvo fica <a class="inline inline-effect" data-status="slow">lento</a>.</p>';
    await post(p, 'c', html);
    await p.waitForTimeout(200);
    assert.equal((await panel(p)).length, 1);
    await post(p, 'd', html, { crit: true });
    await p.waitForTimeout(200);
    assert.match((await panel(p))[1], /^OPORTUNIDADE/);
  });
  await run('aviso de regra espera o dano e aparece depois', {}, async (p) => {
    await post(p, 'e', target('Gárgula', 'Actor.f1'));
    await p.waitForTimeout(100);
    await post(p, 'f', rule('Absorver PM', TEXT), { check: false });
    await p.waitForTimeout(200);
    assert.match((await panel(p))[0], /^GÁRGULA/);
    await p.click('[data-res=apply]');
    await p.waitForTimeout(100);
    assert.match((await panel(p))[0], /^ABSORVER PM Recuperar 10 PM/i);
  });
  await run('jogador só escolhe entre as fichas que controla', { role: 'jogador' }, async (p) => {
    await post(p, 'g', rule('Absorver PM', TEXT));
    await p.waitForTimeout(200);
    await p.click('[data-res=apply]');
    assert.deepEqual((await chips(p)).map((x) => x.toUpperCase()), ['CAIN']);
  });
  for (const style of ['pinceladas', 'pixel', 'olhar', 'colagem', 'constelacao','bordado']) {
    for (const width of [1920, 1050]) {
      await run(`cabe na tela: ${style} ${width}`, { style, width, height: width === 1920 ? 1080 : 800 }, async (p) => {
        await post(p, 'h', target('Gárgula', 'Actor.f1') + rule('Absorver PM', TEXT));
        await p.waitForTimeout(200);
        await p.click('.osc-ap-row:nth-child(2) [data-res=apply]');
        await p.waitForTimeout(500);
        assert.ok(await p.evaluate(() => { const e = document.querySelector('.osc-ap'); return e.scrollHeight <= e.clientHeight + 1; }), 'a lista de nomes está cortada');
        const bad = await p.evaluate(() => {
          const box = document.querySelector('.osc-ap').getBoundingClientRect();
          return [...document.querySelectorAll('.osc-ap button, .osc-ap p')].filter((b) => {
            const r = b.getBoundingClientRect();
            return r.left < box.left - 1 || r.right > box.right + 1 || r.right > innerWidth || r.bottom > innerHeight || r.top < 0 || b.scrollWidth > b.clientWidth + 1;
          }).map((b) => b.innerText);
        });
        if (out) await p.screenshot({ path: `${out}/${style}-${width}.png` });
        assert.deepEqual(bad, []);
      });
    }
  }
  await lab.close();
  process.exit(failed ? 1 : 0);
})();
