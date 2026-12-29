/**
 * Confere a mesa com telas separadas: mestre, dois jogadores e transmissão, cada um na sua página,
 * ligados por um servidor de mentira que repassa mensagens, opções do mundo, fichas, cena e combate.
 * Quem não tem permissão de gravar recebe erro, como no Foundry.
 * Uso: NODE_PATH=$(npm root -g) node prototype/telas/verify-mesa.cjs [pasta das capturas]
 */
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');

const out = process.argv[2];
const ID = 'otherside-modulo-fu';
const WHO = [['mestre', 'mestre'], ['ana', 'jogador'], ['bia', 'jogador'], ['cam', 'transmissao']];

async function sentar(t, opts) {
  const telas = {};
  const passa = (de, kind, data) => Promise.all(Object.entries(telas).filter(([n]) => n !== de).map(([, p]) => p.evaluate(([k, d]) => window.chega(k, d), [kind, data])));
  for (const [nome, role] of WHO) {
    const p = await mesa.table(t, { role, ...opts });
    await mesa.dialogs(p);
    await p.exposeFunction('envia', (kind, data) => passa(nome, kind, data));
    await p.evaluate(async ({ nome, ID }) => {
      const eu = game.user;
      eu.id = eu.name = nome;
      const heroi = { ana: 'h0', bia: 'h1' };
      eu.character = heroi[nome] ? game.actors.get(heroi[nome]) : null;
      for (const a of game.actors) a.isOwner = eu.isGM || a === eu.character;
      const outro = (id, isGM = false) => ({ id, name: id, isGM, active: true, targets: new Set(), viewedScene: null, character: heroi[id] ? game.actors.get(heroi[id]) : null });
      window.sentados = () => {
        game.users.splice(0, game.users.length, ...['mestre', 'ana', 'bia', 'cam'].map((id) => (id === nome ? eu : outro(id, id === 'mestre'))));
        game.users.activeGM = game.users.find((u) => u.isGM);
      };
      sentados();
      const aplica = (o, upd) => { for (const [path, v] of Object.entries(upd)) { const ks = path.split('.'); const f = ks.pop(); const alvo = ks.reduce((x, k) => (x[k] ??= {}), o); if (f.startsWith('-=')) delete alvo[f.slice(2)]; else alvo[f] = structuredClone(v); } };
      const arvore = (upd) => { const r = {}; aplica(r, upd); return r; };
      const pode = (ok, o) => { if (!ok) throw Error(`${nome} não tem permissão para gravar ${o}`); };
      const muda = {
        ator: ({ id, upd, options }) => { const a = game.actors.get(id); Hooks.callAll('preUpdateActor', a); aplica(a, upd); Hooks.callAll('updateActor', a, arvore(upd), options ?? {}); },
        marca: ({ id, k, v }) => { (mesa.flags[id] ??= {})[k] = v; Hooks.callAll('updateActor', game.actors.get(id), { flags: { [ID]: { [k]: v } } }, {}); },
        opcao: ({ k, v }) => { config[k] = v; window.changed?.(k); },
        combate: ({ upd }) => { const c = mesa.combat; if ('ator' in upd) c.combatant = upd.ator ? mesa.cs.get(upd.ator) : null; if ('vez' in upd) c.isTurnStarted = upd.vez; if (upd.lado) c.system.currentTurn = upd.lado; Object.assign(c.marcas, upd.marcas); Hooks.callAll('updateCombat', c, {}); mesa.Stage.refresh(); },
        lutador: ({ id, upd }) => { const c = mesa.cs.get(id); Object.assign(c, upd); Hooks.callAll('updateCombatant', c, upd); mesa.Stage.refresh(); },
        token: ({ id, upd }) => { Object.assign(mesa.cs.get(id).token, upd); Hooks.callAll('updateToken', mesa.cs.get(id).token, upd); },
        cena: ({ upd }) => window.gravaCena(upd),
        ve: ({ u, s }) => { game.users.get(u).viewedScene = s; },
        socket: (m) => window.receive?.(m),
      };
      window.chega = (k, d) => muda[k](d);
      const grava = async (k, d) => { const copia = structuredClone(d); muda[k](d); await envia(k, copia); };
      game.socket.emit = (_, m) => envia('socket', structuredClone(m));
      game.settings.set = async (_, k, v) => { pode(eu.isGM, `a opção ${k}`); await grava('opcao', { k, v }); };
      for (const a of game.actors) {
        a.update = async (upd, options) => { pode(a.isOwner, a.name); await grava('ator', { id: a.id, upd, options }); };
        a.setFlag = async (_, k, v) => { pode(a.isOwner, a.name); await grava('marca', { id: a.id, k, v }); };
      }
      const c = mesa.combat;
      c.marcas = {};
      c.getFlag = (_, k) => c.marcas[k];
      c.setFlag = async (_, k, v) => { pode(eu.isGM, 'o combate'); await grava('combate', { upd: { marcas: { [k]: v } } }); };
      c.startTurn = async (x) => grava('combate', { upd: { ator: x.id, vez: true } });
      c.endTurn = async () => grava('combate', { upd: { ator: null, vez: false } });
      for (const x of mesa.cs) {
        x.update = async (upd) => { pode(eu.isGM, x.name); await grava('lutador', { id: x.id, upd }); };
        if (x.token) x.token.update = async (upd) => { pode(eu.isGM, x.name); await grava('token', { id: x.id, upd }); };
      }
      window.irPara = async (s) => { canvas.scene = s; await grava('ve', { u: nome, s: s.id }); Hooks.callAll('canvasReady'); };
      window.ligaCena = () => {
        const s = canvas.scene; const local = s.update;
        window.gravaCena = (upd) => local(upd);
        s.update = async (upd) => { pode(eu.isGM, 'a cena'); const copia = structuredClone(upd); await local(upd); await envia('cena', { upd: copia }); return s; };
        window.mapa = s;
      };
    }, { nome, ID });
    telas[nome] = p;
  }
  return telas;
}
const todas = (telas, fn, arg) => Promise.all(Object.values(telas).map((p) => p.evaluate(fn, arg)));
const espera = (p, ms) => p.waitForTimeout(ms);
const janelas = (p) => p.locator('dialog.application').count();
const avisos = (p) => p.evaluate(() => window.notes.splice(0));
const foto = (p, nome) => (out ? p.screenshot({ path: `${out}/${nome}.jpg`, type: 'jpeg', quality: 88 }) : null);

const partes = {
  async 'viagem com o mestre em outra cena'(t) {
    const telas = await sentar(t);
    const { mestre, ana, bia, cam } = telas;
    for (const p of Object.values(telas)) await mesa.explore(p);
    await todas(telas, () => { sentados(); ligaCena(); });
    for (const p of Object.values(telas)) await p.evaluate(() => irPara(canvas.scene));
    const jornada = () => Promise.all(Object.values(telas).map((p) => p.evaluate(() => { const x = mapa.flags['otherside-modulo-fu'].explore.trip; return x && JSON.stringify([x.stage, x.votes, x.path, x.leg, x.guide, x.roll?.total]); })));
    const iguais = async (msg) => { const l = await jornada(); assert.equal(new Set(l).size, 1, `${msg}: ${l.join(' | ')}`); return JSON.parse(l[0]); };
    const pede = (p, op, v) => p.evaluate(([op, v]) => mesa.Explore._pede(op, v), [op, v]);

    await pede(mestre, 'chamar');
    assert.equal((await iguais('chamou'))[0], 'escolha');
    await avisos(ana);
    // o mestre sai do mapa: o voto fica guardado, e só quem pediu recebe o recado
    await mestre.evaluate(() => irPara({ id: 'taverna', name: 'Taverna', flags: {}, getFlag: () => null }));
    await avisos(mestre);
    await pede(ana, 'votar', 'mata');
    await espera(ana, 150);
    assert.match((await avisos(ana)).join(), /ficou guardado/);
    assert.deepEqual(await avisos(bia), []);
    assert.match((await avisos(mestre)).join(), /ana respondeu em Vale de Raska/);
    assert.deepEqual((await iguais('guardado'))[1], []);
    await pede(ana, 'votar', 'vale');
    await pede(ana, 'votar', 'mata'); // mudou de ideia duas vezes: vale o último
    await pede(bia, 'votar', 'mata');
    await espera(ana, 150);
    await mestre.evaluate(() => irPara(mapa));
    await espera(ana, 300);
    const partiu = await iguais('partiu');
    assert.deepEqual([partiu[0], partiu[2]], ['dia', 'mata']);
    // a rolagem do dia, também guardada. O segundo mestre que está no mapa atende na hora
    const guia = partiu[4] === 'h1' ? bia : ana;
    await mestre.evaluate(() => irPara({ id: 'taverna', name: 'Taverna', flags: {}, getFlag: () => null }));
    await pede(guia, 'rolar');
    await espera(guia, 150);
    assert.equal((await iguais('dia parado'))[0], 'dia');
    await mestre.evaluate(() => irPara(mapa));
    await espera(guia, 400);
    assert.notEqual((await iguais('dia andou'))[0], 'dia');
    // segredos do mapa ficam só com o mestre
    for (const p of [ana, bia, cam]) assert.ok(!/irmã do vilão|Pedra riscada/.test(await p.evaluate(() => document.querySelector('#osc-root').innerHTML)), 'segredo na tela errada');
    await foto(ana, 'viagem-jogador');
    return telas;
  },

  async 'combate, vilão e Estudo'(t) {
    const telas = await sentar(t);
    const { mestre, ana, bia, cam } = telas;
    await todas(telas, async () => {
      const { initVillains } = await import('/scripts/features/combat/villains.mjs');
      const { initBattleStats } = await import('/scripts/battle-stats.mjs');
      const { initScan } = await import('/scripts/scan.mjs');
      config.scanCard = true;
      config.vilaoPontos = {};
      const herois = () => game.actors.filter((a) => a.type === 'character');
      initVillains(herois); initBattleStats(); initScan();
    });
    const pontos = async (id) => { const l = await Promise.all(Object.values(telas).map((p) => p.evaluate((id) => game.actors.get(id).system.resources.fp.value, id))); assert.equal(new Set(l).size, 1, `pontos de ${id} diferentes: ${l}`); return l[0]; };
    await espera(mestre, 1900);
    assert.deepEqual([await janelas(mestre), await janelas(ana), await janelas(cam)], [1, 0, 0], 'só o mestre recebe a pergunta');
    await foto(mestre, 'vilao-em-cena');
    await mestre.click('dialog [data-action=ok]');
    await espera(mestre, 1900);
    assert.equal(await pontos('h0'), 4);
    assert.equal(await janelas(mestre), 0, 'não pergunta de novo pelo mesmo vilão');

    // cada jogador começa o próprio turno; o outro vê, sem os comandos
    await ana.evaluate(() => mesa.combat.startTurn(mesa.cs.get('ch0')));
    await espera(ana, 500);
    assert.ok(await ana.locator('.lq-cmd:has-text("MAGIA")').isVisible());
    assert.equal(await bia.locator('.lq-cmd:has-text("MAGIA"):visible').count(), 0);
    // Estudo: o resultado chega a todas as telas, e a segunda vez avisa antes
    const estuda = (n) => mestre.evaluate((n) => Hooks.callAll('projectfu.events.study', { actor: game.actors.get('h0'), targets: [{ actor: game.actors.get('f0') }], result: n }), n);
    await mestre.evaluate(() => { config.useRevisedStudyRule = true; });
    await estuda(11);
    await espera(ana, 500);
    for (const p of Object.values(telas)) assert.equal(await p.locator('.osc-scan').count(), 1, 'ficha estudada em todas as telas');
    await todas(telas, () => document.querySelector('.osc-scan-x').click());
    await espera(ana, 500);
    await ana.click('.lq-cmd:has-text("OUTRAS")').catch(() => null);
    const podia = ana.evaluate(async () => (await import('/scripts/features/combat/study.mjs')).mayStudy(game.actors.get('h0'), [game.actors.get('f0')]));
    await espera(ana, 300);
    assert.equal(await janelas(ana), 1);
    await foto(ana, 'ja-estudada');
    await ana.click('dialog [data-action=other]');
    assert.equal(await podia, true);
    await estuda(16);
    await espera(ana, 400);
    assert.equal(await ana.locator('.osc-scan').count(), 0, 'outra pergunta não reabre a ficha');

    // herói cai e se rende
    await ana.evaluate(() => mesa.combat.endTurn());
    await mestre.evaluate(() => game.actors.get('h1').update({ 'system.resources.hp.value': 0 }));
    await espera(mestre, 2100);
    assert.deepEqual([await janelas(mestre), await janelas(bia)], [1, 0]);
    await foto(mestre, 'heroi-caiu');
    await mestre.click('dialog [data-action=rendeu]');
    await espera(mestre, 300);
    assert.equal(await pontos('h1'), 6);
    // vilão cai: escalona, cai de novo e foge
    await mestre.evaluate(() => game.actors.get('f0').update({ 'system.resources.hp.value': 0 }));
    await espera(mestre, 2100);
    await foto(mestre, 'vilao-caiu');
    assert.ok(!/Escalonar|Resolva quem caiu/i.test(await bia.evaluate(() => document.body.innerHTML)), 'escolha do mestre na tela do jogador');
    await mestre.click('dialog [data-action=escalar]');
    await espera(mestre, 300);
    assert.deepEqual([await pontos('f0'), await pontos('h0')], [15, 5]);
    await mestre.evaluate(() => game.actors.get('f0').update({ 'system.resources.hp.value': 200 }));
    await espera(mestre, 2100);
    await mestre.evaluate(() => game.actors.get('f0').update({ 'system.resources.hp.value': 0 }));
    await espera(mestre, 2100);
    await mestre.click('dialog [data-action=fuga]');
    await espera(mestre, 1500);
    assert.equal(await pontos('f0'), 14);
    assert.deepEqual(await Promise.all(Object.values(telas).map((p) => p.evaluate(() => mesa.cs.get('cf0').token.hidden))), [true, true, true, true]);
    for (const p of [ana, bia]) assert.equal(await p.locator('#osc-resolution [data-decision]').count(), 0, 'decisão do combate só com o mestre');
    await foto(mestre, 'fim-do-conflito');
    await mestre.evaluate(() => Hooks.callAll('deleteCombat', mesa.combat));
    await espera(mestre, 200);
    assert.deepEqual(await Promise.all(Object.values(telas).map((p) => p.evaluate(() => game.actors.get('h1').system.resources.hp.value))), [31, 31, 31, 31], 'volta em Crise');
    return telas;
  },

  async conversa(t) {
    const telas = await sentar(t);
    const { mestre, ana, bia, cam } = telas;
    const npcs = [{ id: 'n1', name: 'Anselmo', papel: '', img: '', figura: 'ferreiro' }, { id: 'n2', name: 'Ilmara', papel: '', img: '', figura: 'sacerdotisa' }];
    for (const p of Object.values(telas)) await mesa.talk(p, { npcs });
    await todas(telas, () => sentados());
    await mestre.evaluate(() => mesa.Conversa.save({ alvo: 'n1', frase: 'O selo é falso.' }));
    await espera(ana, 1500);
    for (const [n, p] of Object.entries(telas)) assert.match(await p.evaluate(() => document.querySelector('#osc-conversa').textContent), /O selo é falso/, `fala em ${n}`);
    await ana.click('.cv-rod [data-r]');
    await espera(ana, 250);
    for (const [n, p] of Object.entries(telas)) assert.equal(await p.locator('.cv-reagiu').count(), 1, `reação em ${n}`);
    assert.equal(await cam.locator('.cv-rod button:visible').count(), 0, 'live sem botões');
    assert.equal(await bia.evaluate(() => { document.querySelector('.cv-npcs [data-id=n2]')?.click(); return config.conversa.alvo; }), 'n1', 'jogador não destaca');
    await foto(bia, 'conversa-jogador');
    return telas;
  },
};

(async () => {
  const t = await mesa.open();
  let falhas = 0;
  for (const [nome, fn] of Object.entries(partes)) {
    try {
      const telas = await fn(t);
      for (const [q, p] of Object.entries(telas)) { assert.deepEqual([...new Set(p.errors)], [], `erros na tela de ${q}`); await p.close(); }
      console.log(`${nome} OK`);
    } catch (err) {
      falhas++;
      console.log(`${nome} FALHOU: ${err.stack.slice(0, 1200)}`);
    }
  }
  await t.close();
  process.exitCode = falhas ? 1 : 0;
})();
