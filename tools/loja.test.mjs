import test from 'node:test';
import assert from 'node:assert/strict';
import { cabe, compara, oferta, podeEquipar, vendaveis, vitrine } from '../scripts/features/conversa/loja-regras.mjs';

const v = (value) => ({ value });
const armor = (name, def, mdef, o = {}) => ({ name, type: 'armor', system: { cost: v(200), isMartial: v(false), def, mdef, init: v(0), quality: v(''), ...o } });
const sage = armor('Vestes de sábio', { attribute: 'dex', value: 1 }, { attribute: 'ins', value: 2 }, { init: v(-2) });
const plate = armor('Placa de aço', { attribute: '', value: 12 }, { attribute: 'ins', value: 0 }, { isMartial: v(true), cost: v(300), init: v(-4) });
const sword = { name: 'Rapieira', type: 'weapon', system: { cost: v(200), isMartial: v(true), type: v('melee'), hands: v('one-handed'), attributes: { primary: v('dex'), secondary: v('ins') }, accuracy: v(1), damage: v(6), damageType: v('physical') } };
const treasure = (subtype, quantity = 1) => ({ id: subtype, name: subtype, type: 'treasure', system: { cost: v(125), subtype: v(subtype), quantity: v(quantity) } });
const hero = (items, equipped = {}, derived = { def: v(8), mdef: v(10) }) => {
  const list = items.map((i, n) => ({ id: `i${n}`, ...i }));
  list.get = (id) => list.find((i) => i.id === id);
  return { items: list, system: { equipped, derived, attributes: { dex: { current: 8 }, ins: { current: 10 } } } };
};

test('a vitrine descreve o item como o livro', () => {
  assert.deepEqual(vitrine({ id: 'a', data: sage }).fatos, ['Armadura', 'Defesa DES +1', 'Def. Mágica AST +2', 'Iniciativa −2']);
  assert.deepEqual(vitrine({ id: 'a', data: plate }).fatos.slice(0, 3), ['Armadura marcial', 'Defesa 12', 'Def. Mágica AST']);
  assert.deepEqual(vitrine({ id: 'a', data: sword }).fatos, ['Arma marcial corpo a corpo', 'uma mão', 'DES + AST +1', 'RA + 6 físico']);
  const shown = vitrine({ id: 'a', data: { ...sword, system: { ...sword.system, quality: v('<p>Causa &amp; cura @UUID[x]{Lento}</p>') } }, nome: 'Outro nome', preco: 90, qtd: 2 });
  assert.deepEqual([shown.nome, shown.preco, shown.qtd, shown.texto], ['Outro nome', 90, 2, 'Causa & cura Lento']);
});

test('usado vale metade; artefato não se compra nem se vende', () => {
  assert.equal(oferta(sword, 50), 100);
  assert.equal(oferta(treasure('material'), 50), 62);
  assert.equal(oferta(treasure('artifact'), 50), 0);
  assert.equal(cabe(treasure('artifact')), false);
  assert.equal(cabe({ type: 'spell' }), false);
});

test('o que está equipado, sem preço ou acabou não aparece para vender', () => {
  const h = hero([sword, sage, { ...sword, name: 'Sem preço', system: { ...sword.system, cost: v(0) } }, treasure('material', 0)], { mainHand: 'i0', armor: null });
  assert.deepEqual(vendaveis(h, 50).map((i) => [i.nome, i.preco]), [['Vestes de sábio', 100]]);
  assert.deepEqual(vendaveis(h, 0), []);
});

test('a comparação troca a peça em uso pela nova', () => {
  const bare = hero([]);
  assert.deepEqual(compara(bare, vitrine({ id: 'a', data: sage })), [['Defesa', 8, 9], ['Def. Mágica', 10, 12]]);
  assert.deepEqual(compara(bare, vitrine({ id: 'a', data: plate })), [['Defesa', 8, 12], ['Def. Mágica', 10, 10]]);
  const clad = hero([sage], { armor: 'i0' }, { def: v(9), mdef: v(12) });
  assert.deepEqual(compara(clad, vitrine({ id: 'a', data: plate })), [['Defesa', 9, 12], ['Def. Mágica', 12, 10]]);
  assert.deepEqual(compara(hero([]), vitrine({ id: 'a', data: sword })), []);
});

test('item marcial pede a classe certa; ficha sem classe não acusa', () => {
  const shown = vitrine({ id: 'a', data: plate });
  const cls = (armorOk) => ({ type: 'class', system: { benefits: { martials: { armor: v(armorOk) } } } });
  assert.equal(podeEquipar(hero([cls(false)]), shown), false);
  assert.equal(podeEquipar(hero([cls(false), cls(true)]), shown), true);
  assert.equal(podeEquipar(hero([]), shown), true);
});
