/**
 * Confere a loja de um NPC na mesa simulada: janela do mestre, vitrine, compra, venda, desfazer e o que cada papel vê.
 * Uso: NODE_PATH=$(npm root -g) node prototype/telas/verify-loja.cjs [pasta das capturas]
 */
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const mesa = require('./leque-mesa.cjs');

const out = process.argv[2] ?? '/tmp/loja';
mkdirSync(out, { recursive: true });
const NPCS = [{ id: 'n1', actor: '', name: 'Anselmo', papel: 'Ferreiro', img: '', figura: 'ferreiro' }, { id: 'n2', actor: '', name: 'Tessa', papel: '', img: '', figura: 'menina' }];

/** Fichas que guardam itens e zênites, e um compêndio com o equipamento básico. */
const stock = (page) => page.evaluate(async () => {
  const { Trocas } = await import('/scripts/features/conversa/loja.mjs');
  const { vendaveis } = await import('/scripts/features/conversa/loja-regras.mjs');
  Object.assign(mesa, { Trocas, vendaveis });
  let n = 0;
  foundry.utils.randomID = () => `id${++n}`;
  const v = (value) => ({ value });
  const put = (o, changes) => { for (const [path, x] of Object.entries(changes)) { const keys = path.split('.'); const last = keys.pop(); keys.reduce((at, k) => at[k] ??= {}, o)[last] = x; } };
  const plain = (d) => JSON.parse(JSON.stringify(d));
  const armor = (fuid, name, cost, def, isMartial) => ({ name, type: 'armor', img: '/styles/portrait.svg', system: { fuid, cost: v(cost), isMartial: v(isMartial), def, mdef: { attribute: 'ins', value: 0 }, init: v(0), quality: v('') } });
  const book = [armor('sage-robe', 'Sage Robe', 200, { attribute: 'dex', value: 1 }, false), armor('steel-plate', 'Steel Plate', 300, { attribute: '', value: 12 }, true), { ...armor('nada', 'De graça', 0, { attribute: '', value: 0 }, false) },
    { name: 'Coroa', type: 'treasure', system: { cost: v(500), subtype: v('artifact') } }].map((d, i) => ({ ...d, uuid: `B.${i}`, toObject() { return plain(d); } }));
  const pack = { documentName: 'Item', metadata: { label: 'Básicos' }, getIndex: async () => book, getDocuments: async () => book };
  game.packs = Object.assign([pack], { get: () => pack });
  window.fromUuid = async (u) => book.find((d) => d.uuid === u);
  for (const a of game.actors) {
    const list = [];
    list.get = (id) => list.find((i) => i.id === id);
    a.items = list;
    a.createEmbeddedDocuments = async (_, all) => all.map((d) => {
      const item = { ...plain(d), id: foundry.utils.randomID(), toObject: () => plain({ ...item, id: undefined }), delete: async () => { list.splice(list.indexOf(item), 1); Hooks.callAll('deleteItem', item); }, update: async (c) => { put(item, c); Hooks.callAll('updateItem', item); } };
      list.push(item);
      Hooks.callAll('createItem', item);
      return item;
    });
    a.update = async (c) => { put(a, c); Hooks.callAll('updateActor', a, c); };
    Object.assign(a.system, { attributes: { dex: { current: 8 }, ins: { current: 10 } }, derived: { def: v(8), mdef: v(10) }, equipped: {} });
    a.system.resources.zenit = v(500);
    await a.createEmbeddedDocuments('Item', [{ name: 'Presa', type: 'treasure', img: '', system: { cost: v(120), quantity: v(2), subtype: v('material') } }, { name: 'Guerreiro', type: 'class', system: { benefits: { martials: { armor: v(false) } } } }]);
  }
});

(async () => {
  const table = await mesa.open();
  const shot = (page, name) => page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 });

  // mestre: monta, abre, atende e desfaz
  const gm = await mesa.table(table, { role: 'mestre' });
  await mesa.talk(gm, { npcs: NPCS });
  await stock(gm);
  await gm.evaluate(() => { game.users.activeGM = game.user; game.users.push({ id: 'u0', active: true, isGM: false, character: game.actors[0] }); });
  await gm.waitForTimeout(800);
  await gm.click('[data-saco=n1]');
  await gm.click('[data-b=basicos]');
  await gm.waitForFunction(() => document.querySelectorAll('.bl-linha').length === 2, null, { timeout: 3000 }); // sem preço e artefato ficam de fora
  await gm.fill('[name=busca]', 'coroa');
  await gm.waitForTimeout(200);
  assert.equal(await gm.locator('[data-b=achado]').count(), 0, 'artefato não se vende');
  await gm.fill('.bl-linha >> nth=0 >> [data-k=qtd]', '1');
  await gm.keyboard.press('Tab');
  await gm.waitForTimeout(150);
  await shot(gm, 'mestre');
  assert.equal(await gm.evaluate(() => config.conversa.loja), undefined, 'nada vai para os jogadores antes de abrir');
  assert.equal(await gm.evaluate(() => game.journal[0].ownership.default), 0);
  await gm.click('[data-b=abrir]');
  await gm.waitForTimeout(500);
  const open = await gm.evaluate(() => config.conversa);
  assert.deepEqual([open.alvo, open.loja.npc, open.loja.itens.map((i) => i.nome)], ['n1', 'n1', ['Vestes de sábio', 'Placa de aço']]);
  assert.equal(JSON.stringify(open.loja).includes('"system"'), false, 'a ficha inteira do item fica só com o mestre');
  assert.equal(await gm.locator('.lj-item').count(), 2);
  assert.equal(await gm.locator('.lj-aba').count(), 0, 'o mestre vê a vitrine, sem comprar');
  /** Pede como o jogador u0 e devolve as respostas. */
  const ask = (...list) => gm.evaluate(async (list) => {
    const from = sent.length;
    await Promise.all(list.map((m) => mesa.Trocas._recebe({ id: config.conversa.id, u: 'u0', who: 'h0', ...m })));
    return sent.slice(from).filter((m) => m.t === 'ljfeito').map((m) => m.erro ?? m.total);
  }, list);
  const hero = () => gm.evaluate(() => [game.actors[0].system.resources.zenit.value, game.actors[0].items.map((i) => i.name)]);
  const [robe, plate] = open.loja.itens;
  assert.deepEqual(await ask({ op: 'compra', item: robe.id, preco: 200 }, { op: 'compra', item: robe.id, preco: 200 }), [-200, 'Esgotado.'], 'dois cliques não levam a última peça duas vezes');
  assert.deepEqual(await hero(), [300, ['Presa', 'Guerreiro', 'Vestes de sábio']]);
  assert.deepEqual(await ask({ op: 'compra', item: plate.id, preco: 1 }, { op: 'compra', item: plate.id, preco: 300, who: 'h1' }, { op: 'compra', item: plate.id, preco: 300, id: 'outra' }), ['O preço mudou. Confira de novo.', 'Esse herói não é seu.', 'A loja fechou.']);
  assert.deepEqual(await ask({ op: 'compra', item: plate.id, preco: 300 }, { op: 'compra', item: plate.id, preco: 300 }), [-300, 'Faltam zênites.']);
  const fang = await gm.evaluate(() => mesa.vendaveis(game.actors[0], 50).find((i) => i.nome === 'Presa'));
  assert.deepEqual(await ask({ op: 'venda', item: fang.id, preco: fang.preco }, { op: 'pi' }), [60, 'Esta loja não recarrega PI.']);
  await gm.click('[data-saco=n1]');
  for (let i = 0; i < 3; i++) {
    await gm.click('[data-b=desfaz] >> nth=0');
    await gm.waitForTimeout(120);
  }
  assert.deepEqual(await hero(), [500, ['Presa', 'Guerreiro']], 'desfazer devolve tudo');
  assert.deepEqual(await gm.evaluate(() => [game.actors[0].items[0].system.quantity.value, config.conversa.loja.itens[0].qtd]), [2, 1]);
  await gm.click('[data-saco=n1]');
  await gm.click('.cv-npc >> nth=1');
  await gm.waitForTimeout(300);
  assert.equal(await gm.locator('.cv-loja').isVisible(), false, 'outra pessoa fala: a loja espera');
  await gm.click('[data-cv=fim]');
  assert.equal(await gm.evaluate(() => config.conversa.loja), null);
  assert.deepEqual(gm.errors, []);
  await gm.close();

  // jogador: folheia, compra com dois cliques, vende e guarda a loja
  const pl = await mesa.table(table, { role: 'jogador' });
  await mesa.talk(pl, { npcs: NPCS, alvo: 'n1', frase: 'Pode olhar.', loja: { npc: 'n1', usados: 50, pi: true, itens: open.loja.itens } });
  await stock(pl);
  await pl.evaluate(() => mesa.Conversa.refresh());
  await pl.waitForTimeout(1500);
  assert.equal(await pl.locator('.lj-item').count(), 3);
  await pl.click('.lj-item >> nth=0');
  await pl.mouse.move(700, 500);
  await pl.waitForTimeout(150);
  assert.match(await pl.locator('.lj-muda').textContent(), /Defesa 8 ▲ 9/);
  await shot(pl, 'jogador');
  await pl.click('[data-lj=fecha]');
  await pl.click('[data-lj=fecha]', { force: true, timeout: 800 }).catch(() => {});
  assert.equal(await pl.evaluate(() => sent.filter((m) => m.t === 'ljpede').length), 1, 'um pedido por vez');
  await pl.evaluate(() => receive({ t: 'ljfeito', u: 'jogador', who: 'h0', op: 'compra', nome: 'Vestes de sábio', img: '', total: -200 }));
  await pl.waitForTimeout(150);
  assert.equal(await pl.locator('.cv-heroi[data-id=h0] .lj-selo').count(), 1);
  await pl.waitForFunction(() => document.querySelector('.cv-frase').textContent.startsWith('Pode olhar.'), null, { timeout: 3000 }); // a fala volta inteira
  await pl.click('.lj-item >> nth=1');
  assert.match(await pl.locator('.lj-muda').textContent(), /não pode equipar/);
  await pl.click('[data-lj=aba][data-v=venda]');
  await pl.waitForFunction(() => document.querySelector('[data-lj=aba][data-v=venda]').classList.contains('lj-on')); // a tela redesenha no quadro seguinte
  assert.equal(await pl.locator('.lj-item').count(), 1);
  await pl.click('[data-lj=guarda]');
  await pl.waitForTimeout(150);
  assert.equal(await pl.locator('.cv-loja').isVisible(), false);
  assert.deepEqual(pl.errors, []);
  await pl.close();

  // live: a mesma vitrine, sem nada para clicar
  const live = await mesa.table(table, { role: 'transmissao' });
  await mesa.talk(live, { npcs: NPCS, alvo: 'n1', loja: { npc: 'n1', usados: 50, pi: true, itens: open.loja.itens } });
  await live.waitForTimeout(1200);
  assert.equal(await live.locator('.lj-item').count(), 3);
  assert.equal(await live.locator('.cv-loja button, .lj-bolsa').count(), 0);
  await shot(live, 'live');
  assert.deepEqual(live.errors, []);
  await table.close();
  console.log('Loja: tudo certo');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
