/**
 * Confere a cena de conversa na mesa simulada: mestre, jogador e transmissão.
 * Uso: NODE_PATH=$(npm root -g) node prototype/telas/verify-conversa.cjs [pasta das capturas]
 */
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const mesa = require('./leque-mesa.cjs');

const out = process.argv[2] ?? '/tmp/conversa';
mkdirSync(out, { recursive: true });
const NPCS = ['ferreiro', 'sacerdotisa', 'guarda', 'nobre', 'menina'].map((figura, i) => ({ id: `n${i + 1}`, name: ['Anselmo', 'Ilmara', 'Guarda do portão', 'Conde', 'Tessa'][i], papel: '', img: '', figura }));
const state = (page) => page.evaluate(() => config.conversa);

(async () => {
  const table = await mesa.open();
  const shot = (page, name) => page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88, timeout: 20000 });

  // mestre: do menu da mesa ao fim da conversa
  const gm = await mesa.table(table, { role: 'mestre', sidebar: 0 });
  await mesa.dialogs(gm);
  await mesa.talk(gm);
  await gm.evaluate(() => { let n = 0; foundry.utils.randomID = () => `id${++n}`; });
  await gm.click('[data-lq=mesa]');
  await gm.click('.lq-cmd[data-act=conversa]');
  await gm.waitForSelector('.cv-preparo');
  await gm.evaluate(() => Hooks.callAll('otherside-modulo-fu.conversa'));
  await gm.waitForTimeout(100);
  assert.equal(await gm.locator('.cv-preparo').count(), 1, 'uma janela de preparo por vez');
  await gm.evaluate(() => document.querySelector('[data-lq=mesa]').click()); // menu aberto de novo durante o preparo
  await gm.fill('.cv-preparo [name=lugar]', 'Forja de Raska');
  await gm.fill('.cv-preparo [name=busca]', 'abom');
  await gm.click('.cv-preparo [data-p=ator]');
  await gm.click('.cv-preparo [data-p=novo]');
  await gm.fill('.cv-linha:nth-child(2) [data-k=name]', '<b>Anselmo</b>');
  await gm.click('.cv-linha:nth-child(2) summary');
  await gm.fill('.cv-linha:nth-child(2) [data-k=falas]', 'O selo é falso.\n\nEu forjei essa lâmina.');
  await gm.waitForTimeout(400);
  await shot(gm, 'preparo');
  await gm.click('dialog [data-action=ok]');
  await gm.waitForTimeout(2500);
  let s = await state(gm);
  assert.equal(s.on, true);
  assert.equal(s.lugar, 'Forja de Raska');
  assert.equal(s.npcs.length, 2);
  assert.equal(await gm.evaluate(() => mesa.Shell.current()?.id), 'conversa');
  assert.equal(await gm.locator('#lq-hz').isVisible(), false, 'o menu do mestre não fica por cima da conversa');
  assert.equal(await gm.locator('#osc-conversa b b').count(), 0, 'nome é texto, não código');
  assert.equal(await gm.locator('.cv-q:visible').count(), 6);
  await gm.click(`.cv-q[data-id="h1"]`, { force: true });
  assert.equal((await state(gm)).alvo, '', 'jogador não se destaca');
  assert.equal(await gm.locator('.cv-fala').count(), 0, 'sem ninguém em destaque, o cenário fica livre');
  await gm.click('.cv-npc >> nth=1');
  await gm.waitForTimeout(600);
  s = await state(gm);
  assert.equal(s.alvo, s.npcs[1].id);
  assert.equal(await gm.locator('.cv-fala').count(), 1);
  await gm.click('[data-cv=frase]');
  await gm.keyboard.type('Metade adiantado.');
  await gm.keyboard.press('Enter');
  await gm.waitForTimeout(200);
  assert.equal((await state(gm)).frase, 'Metade adiantado.');
  assert.equal(await gm.locator('.cv-rod [data-r]').count(), 0, 'reações são só dos jogadores');
  assert.equal(await gm.evaluate(() => mesa.Conversa._receive({ id: config.conversa.id, who: 'h0', kind: 'cor', u: 'mestre' })), false);
  // fundo: escolhido no meio da cena, sem abrir a preparação
  await gm.evaluate(() => { foundry.applications.apps = { FilePicker: { implementation: class { constructor(o) { this.o = o; } render() { this.o.callback('/art/campo.jpg'); } } } }; });
  await gm.click('[data-cv=fundo]');
  s = await state(gm);
  assert.equal(s.fundo, '/art/campo.jpg');
  await gm.click('[data-cv=editar]');
  await gm.waitForTimeout(4500);
  await shot(gm, 'fundo');
  assert.ok(await gm.evaluate(() => document.querySelector('.cv-preparo canvas').getContext('2d').getImageData(240, 135, 1, 1).data[3] === 255), 'a prévia do fundo aparece');
  await gm.click('[data-p=cena]');
  await gm.click('dialog [data-action=cancel]');
  assert.equal((await state(gm)).fundo, '/art/campo.jpg', 'cancelar não muda nada');
  // falas prontas: ficam só com o mestre até serem mostradas
  assert.equal((await state(gm)).npcs[1].falas, undefined, 'a fala guardada não vai para os jogadores');
  assert.equal(await gm.evaluate(() => game.journal[0].ownership.default), 0);
  // o menu do mestre abre e fecha pelo mesmo botão, por um clique na cena ou ao escolher; nunca cobre a barra nem os botões
  const menu = () => gm.locator('#lq-hz').isVisible();
  await gm.click('[data-cv=mesa]');
  await gm.waitForTimeout(600);
  assert.equal(await menu(), true);
  assert.equal(await gm.evaluate(() => {
    const boxes = (q) => [...document.querySelectorAll(q)].map((n) => n.getBoundingClientRect());
    return boxes('.lq-cmd').some((m) => boxes('.cv-rod button, .cv-tit b, .cv-frase > *, .cv-q').some((o) => m.left < o.right - 4 && o.left < m.right - 4 && m.top < o.bottom - 4 && o.top < m.bottom - 4));
  }), false, 'menu do mestre por cima de outra peça');
  await shot(gm, 'menu-mestre');
  await gm.click('[data-cv=mesa]');
  await gm.waitForTimeout(150);
  assert.equal(await menu(), false);
  await gm.click('[data-cv=mesa]');
  await gm.waitForTimeout(150);
  await gm.mouse.click(900, 420);
  await gm.waitForTimeout(150);
  assert.equal(await menu(), false, 'um clique na cena guarda o menu');
  await gm.click('[data-cv=mesa]');
  await gm.waitForTimeout(400);
  await gm.click('.lq-cmd[data-act=personal]');
  await gm.waitForTimeout(400);
  assert.equal(await menu(), false, 'escolher guarda o menu');
  assert.equal(await gm.locator('.osc-pz').isVisible(), true, 'Aparência abre por cima da conversa');
  await shot(gm, 'aparencia');
  await gm.evaluate(() => document.querySelector('.osc-pz').remove());
  await gm.click('[data-cv=falas]');
  assert.equal(await gm.locator('.cv-linha-fala').count(), 2);
  await gm.click('.cv-linha-fala >> nth=1 >> [data-f=mudar]');
  await gm.selectOption('.cv-nova [name=efeito]', 'impacto');
  await gm.click('[data-f=guardar]');
  await gm.click('.cv-linha-fala >> nth=1 >> [data-f=dizer]');
  s = await state(gm);
  assert.deepEqual([s.frase, s.efeito, s.alvo], ['Eu forjei essa lâmina.', 'impacto', s.npcs[1].id]);
  await gm.waitForTimeout(1200);
  assert.equal(await gm.locator('.cv-frase .cv-falta').textContent(), '', 'a fala terminou de se escrever');
  await shot(gm, 'falas');
  await gm.fill('.cv-nova textarea', 'A noite cai.');
  await gm.selectOption('.cv-nova [name=de]', { label: 'Narração' });
  await gm.selectOption('.cv-nova [name=efeito]', 'revelacao');
  await gm.click('[data-f=mostrar]');
  await gm.waitForTimeout(900);
  s = await state(gm);
  assert.deepEqual([s.frase, s.efeito, s.alvo], ['A noite cai.', 'revelacao', '']);
  assert.equal(await gm.locator('.cv-fala').count(), 0, 'quem falava saiu de cena');
  await gm.click('.cv-linha-fala >> nth=0 >> [data-f=dizer]');
  await gm.click('.cv-linha-fala >> nth=0 >> [data-f=tirar]');
  assert.equal(await gm.locator('.cv-linha-fala').count(), 1);
  await gm.click('[data-f=fechar]');
  await gm.waitForTimeout(700);
  await gm.click('[data-cv=ajustar]');
  await gm.click(`.cv-q[data-id="h2"]`);
  const size = () => gm.evaluate(() => document.querySelector('.cv-q[data-id=h2] img').offsetHeight);
  const before = await size();
  await gm.fill('.cv-ajuste [name=s]', '130');
  await gm.waitForTimeout(200);
  assert.ok((await size()) > before * 1.2, 'o ajuste aparece na hora');
  await shot(gm, 'ajuste');
  await gm.click('.cv-ajuste [data-a=salvar]');
  assert.equal(await gm.evaluate(() => mesa.flags.h2.conversa.s), 1.3);
  await gm.waitForTimeout(300);
  await gm.click('.cv-npc >> nth=1');
  s = await state(gm);
  assert.equal(s.alvo + s.frase, '', 'clicar de novo tira o destaque e a frase');
  await gm.waitForTimeout(700);
  assert.equal(await gm.locator('.cv-fala').count(), 0, 'sem destaque, o NPC sai');
  // ocultar e mostrar: todos pelo rodapé, um por um pelo olho; chamar um oculto não devolve o quadrado dele
  const hidden = async () => (await state(gm)).npcs.map((n) => !!n.oculto);
  await gm.click('.cv-npc >> nth=1');
  await gm.click('[data-cv=ocultar]');
  await gm.waitForTimeout(700);
  assert.deepEqual([await hidden(), (await state(gm)).alvo], [[true, true], ''], 'ocultar todos também tira quem falava');
  assert.equal(await gm.locator('.cv-oculto').count(), 2, 'o mestre continua vendo quem está oculto');
  assert.equal(await gm.locator('[data-cv=ocultar]').textContent(), 'MOSTRAR NPCS');
  await shot(gm, 'ocultos-mestre');
  await gm.click('.cv-npc >> nth=1');
  await gm.waitForTimeout(600);
  assert.equal(await gm.locator('.cv-fala').count(), 1, 'um clique chama o oculto');
  assert.deepEqual(await hidden(), [true, true]);
  await gm.click('.cv-olho >> nth=0');
  assert.deepEqual(await hidden(), [false, true]);
  await gm.waitForTimeout(200);
  await gm.click('[data-cv=editar]');
  assert.deepEqual(await gm.locator('.cv-preparo [data-k=oculto]').evaluateAll((l) => l.map((n) => n.checked)), [false, true]);
  await gm.waitForTimeout(500);
  await shot(gm, 'ocultar-preparo');
  await gm.click('.cv-preparo [data-k=oculto] >> nth=1');
  await gm.click('dialog [data-action=ok]');
  await gm.waitForTimeout(300);
  assert.deepEqual(await hidden(), [false, false]);
  await gm.click('.cv-npc >> nth=1');
  await gm.waitForTimeout(300);
  await gm.click('[data-cv=fim]');
  await gm.waitForTimeout(600);
  s = await state(gm);
  assert.equal(s.on, false);
  assert.equal(s.npcs.length, 2, 'a preparação fica guardada');
  assert.equal(await gm.locator('#osc-conversa').isVisible(), false);
  assert.deepEqual(gm.errors, []);
  await gm.close();

  // jogador: só as reações do próprio herói, e o combate tem prioridade
  const pl = await mesa.table(table, { role: 'jogador' });
  await mesa.talk(pl, { npcs: NPCS.slice(0, 3), alvo: 'n2' });
  await pl.waitForTimeout(1500);
  assert.equal(await pl.locator('.cv-rod [data-cv]').count(), 0);
  assert.equal(await pl.locator('.cv-rod [data-r]').count(), 8);
  await pl.click('.cv-q[data-id=n1]');
  assert.equal((await state(pl)).alvo, 'n2');
  await pl.evaluate(() => ['duvida', 'susto'].forEach((r) => document.querySelector(`.cv-rod [data-r=${r}]`).click()));
  assert.deepEqual(await pl.evaluate(() => sent.filter((m) => m.t === 'cvreage').map((m) => [m.who, m.kind])), [['h0', 'duvida']], 'cliques seguidos não viram enxurrada');
  await pl.waitForTimeout(300);
  assert.equal(await pl.locator('.cv-heroi[data-id=h0] .cv-bal').count(), 1);
  await pl.waitForTimeout(3600);
  assert.equal(await pl.locator('.cv-bal').count(), 0, 'a reação some sozinha');
  const receive = (who) => pl.evaluate((who) => mesa.Conversa._receive({ id: 'c1', who, kind: 'cor', u: 'jogador' }), who);
  assert.equal(await receive('h1'), false, 'ninguém reage pelo herói do outro');
  assert.equal(await receive('n1'), false, 'jogador não reage pelo NPC');
  await pl.evaluate(() => { game.combat = mesa.combat; mesa.Stage.refresh(); Hooks.callAll('updateCombat'); });
  await pl.waitForTimeout(600);
  assert.equal(await pl.locator('#osc-conversa').isVisible(), false, 'o combate tem a tela dele');
  assert.deepEqual(pl.errors, []);
  await pl.close();

  // ocultos: nem o jogador nem a live recebem sinal de quem está na cena, até o mestre chamar
  for (const role of ['jogador', 'transmissao']) {
    const page = await mesa.table(table, { role });
    const secret = NPCS.slice(0, 3).map((n) => ({ ...n, oculto: true }));
    await mesa.talk(page, { npcs: secret });
    await page.waitForTimeout(1200);
    const text = () => page.evaluate(() => document.querySelector('#osc-conversa').innerHTML);
    assert.equal(await page.locator('.cv-npc, .cv-olho, .cv-fala, .cv-caixa:visible').count(), 0, `${role}: só o cenário`);
    const html = await text();
    assert.ok(NPCS.every((n) => !html.includes(n.name)), `${role}: nenhum nome escapa`);
    await shot(page, `ocultos-${role}`);
    const change = (st) => page.evaluate((st) => { config.conversa = { ...config.conversa, ...st }; mesa.Conversa.refresh(); }, st);
    await change({ alvo: 'n2' });
    await page.waitForSelector('.cv-fala', { timeout: 8000 }).catch(() => assert.fail('chamado, o NPC aparece grande'));
    await page.waitForTimeout(700);
    assert.equal(await page.locator('.cv-npc').count(), 0, 'e continua sem quadrado');
    await shot(page, `chamado-${role}`);
    await change({ alvo: '', npcs: secret.map((n) => ({ ...n, oculto: n.id !== 'n3' })) });
    await page.waitForTimeout(900);
    await change({ npcs: secret.map((n) => ({ ...n, oculto: n.id === 'n2' })) });
    await page.waitForTimeout(500);
    const xs = await page.locator('.cv-npc').evaluateAll((l) => l.map((n) => [n.dataset.id, n.getBoundingClientRect().left]).sort((a, b) => a[1] - b[1]).map((n) => n[0]));
    assert.deepEqual(xs, ['n1', 'n3'], 'quem volta, volta ao próprio lugar');
    assert.deepEqual(page.errors, []);
    await page.close();
  }

  // conexão ruim: o retrato demora, o fundo falha na primeira vez; ninguém recarrega a página e tudo chega
  const slow = await mesa.table(table, { role: 'jogador' });
  let tries = 0;
  let sent = 0;
  await slow.route('**/art/abominacao.png*', async (r) => {
    sent++; await new Promise((ok) => setTimeout(ok, 12000)); await r.continue(); });
  await slow.route('**/art/campo.jpg*', (r) => (tries++ ? r.continue() : r.abort()));
  await mesa.talk(slow, { npcs: [{ ...NPCS[0], img: '/art/abominacao.png' }], alvo: 'n1' });
  const front = () => slow.locator('.cv-fala img').getAttribute('src');
  await slow.waitForTimeout(5000);
  const shadow = () => slow.locator('.cv-fala.cv-sombra').count();
  await slow.waitForSelector('.cv-fala.cv-sombra', { timeout: 6000 }).catch(() => assert.fail('enquanto não chega, a sombra da pessoa'));
  await slow.waitForTimeout(8500);
  assert.match(await front(), /^blob:/);
  assert.equal(await shadow(), 0, 'a imagem entra quando chega');
  assert.equal(sent, 1, 'a imagem é baixada uma vez só');
  assert.ok(tries > 1 && await slow.locator('.cv-fundo .cv-img').count() > 0, 'o fundo é pedido de novo');
  await slow.close();

  // live: espelho limpo
  const live = await mesa.table(table, { role: 'transmissao' });
  await mesa.talk(live, { npcs: NPCS, alvo: 'n4' });
  await live.waitForTimeout(1500);
  assert.equal(await live.locator('#osc-conversa button:visible:not(.cv-q)').count(), 0);
  assert.deepEqual(live.errors, []);
  await live.close();

  // cinco estilos e três tamanhos: nada sai da tela e nenhum texto passa por cima do outro
  const jobs = ['pinceladas', 'pixel', 'olhar', 'colagem', 'constelacao','bordado'].flatMap((style) => [[1920, 1080], [2560, 1600], [1366, 768]].map((size) => [style, '', ...size]));
  jobs.push(['pixel', 'serpente', 1920, 1080], ['pixel', 'couro', 1920, 1080], ['pixel', 'ruina', 1920, 1080], ['olhar', 'manga', 1920, 1080], ['terror', 'branca', 1920, 1080]);
  await Promise.all([0, 1].map(async () => {
    while (jobs.length) {
      const [style, variant, width, height] = jobs.shift();
      const page = await mesa.table(table, { role: 'mestre', heroes: 6, style, variant, width, height });
      await mesa.talk(page, { npcs: NPCS, alvo: 'n3', frase: 'Uma frase mais comprida, daquelas que o mestre escreve quando a cena pede: ninguém passa sem o selo do conde.' });
      await page.waitForTimeout(style === 'pinceladas' ? 5000 : 1800);
      const bad = await page.evaluate(() => {
        const r = (q) => document.querySelector(`#osc-conversa ${q}`).getBoundingClientRect();
        const [say, name, rod] = [r('.cv-frase > span'), r('.cv-tit b'), r('.cv-rod')];
        const list = [];
        if (say.right > name.left && say.top < name.bottom - 14 && say.left < name.right) list.push('frase sobre o nome');
        if (say.bottom > rod.top + 2 && say.right > rod.left) list.push('frase sobre os botões');
        const cards = [...document.querySelectorAll('.cv-q')].map((n) => n.getBoundingClientRect());
        cards.forEach((a, i) => cards.slice(i + 1).forEach((c) => a.right > c.left + 1 && c.right > a.left + 1 && list.push('quadrados se cruzam')));
        const place = r('.cv-lugar');
        if (cards.some((c) => c.right > place.left && c.left < place.right)) list.push('quadrado sobre o lugar');
        for (const q of document.querySelectorAll('#osc-conversa .cv-rod button, #osc-conversa .cv-q b, #osc-conversa .cv-tit b')) {
          const b = q.getBoundingClientRect();
          if (b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) list.push(`fora da tela: ${q.textContent}`);
        }
        return list;
      });
      await shot(page, `${variant || style}-${width}`);
      // título de quem fala: uma linha, embaixo do nome e dentro da barra, com e sem frase
      for (const [i, papel, frase, name] of [[0, 'Líder da Aldeia de Arandu', '', 'Tomé'], [1, 'Rei', '', 'Tomé'], [2, 'Guardiã do último portão da antiga capital, mãe de todos os ventos do norte', '', 'Tomé'], [3, 'Líder da Aldeia de Arandu', 'Sejam bem-vindos.', 'Tomé'], [4, 'Líder da Aldeia de Arandu', '', 'Maximiliano da Névoa Eterna']]) {
        await page.evaluate(([papel, frase, name, vez]) => {
          const c = config.conversa;
          config.conversa = { ...c, frase, vez, npcs: c.npcs.map((n) => (n.id === c.alvo ? { ...n, papel, name } : n)) };
          mesa.Conversa.refresh();
        }, [papel, frase, name, i + 1]);
        await page.waitForTimeout(700);
        bad.push(...await page.evaluate((what) => {
          const r = (q) => document.querySelector(`#osc-conversa ${q}`).getBoundingClientRect();
          const small = document.querySelector('#osc-conversa .cv-frase small');
          const [t, n, box] = [small.getBoundingClientRect(), r('.cv-tit b'), r('.cv-caixa')];
          const px = box.height / document.querySelector('#osc-conversa .cv-caixa').offsetHeight;
          const list = [];
          if (small.offsetHeight > parseFloat(getComputedStyle(small).fontSize) * 1.6) list.push('título em duas linhas');
          if (t.top < n.bottom - 8 * px && t.left < n.right) list.push(`título sob o nome (${((n.bottom - t.top) / px).toFixed(0)} px)`);
          if (t.right > box.right - 40 * px || t.bottom > box.bottom) list.push('título fora da barra');
          return list.map((x) => `${what}: ${x}`);
        }, `${name}, ${papel.slice(0, 12)}${frase && ', com frase'}`));
        if (width === 1920) await shot(page, `titulo-${variant || style}-${i}`);
      }
      if (bad.length) { console.log(style, variant, width, bad); process.exitCode = 1; }
      assert.deepEqual(page.errors, []);
      await page.close();
    }
  }));
  await table.close();
  console.log(process.exitCode ? 'conversa: há problemas acima' : 'conversa: tudo certo');
})().catch((err) => { console.error(err); process.exit(1); });
