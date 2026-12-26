// A Forja contra os livros: números das tabelas do Bestiário I (forja-livro.json, só números) e limites de cada escolha.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ler, condsDe, EM_GRUPO } from '../scripts/features/forge/leitura.mjs';
import { montar, propostas, chefeCabe, podeEscolher } from '../scripts/features/forge/montagem.mjs';
import { FUNCAO, ESPECIE, NIVEIS } from '../scripts/features/forge/tabelas.mjs';
import { PECAS, FEITICOS, LISTAS, CHEFES, DESVANTAGENS, CONDICOES, TIPOS } from '../scripts/features/forge/pecas.mjs';
import { FAZ, NOME_FAZ, vazio, daFrase, criatura, cabeJunto, muda, pedidoDe } from '../scripts/features/forge/pedido.mjs';

const LIVRO = JSON.parse(readFileSync(new URL('forja-livro.json', import.meta.url)));
// sorteio repetível: uma falha aparece de novo na próxima rodada
let semente = 20261226;
const sorte = () => (semente = (semente * 48271) % 2147483647) / 2147483647;
const um = (lista) => lista[Math.floor(sorte() * lista.length)];
const varios = (n, lista) => [...new Set(Array.from({ length: um(n) }, () => um(lista)))];
const elementos = Object.keys(TIPOS);

function pedido() {
  const ideia = varios([0, 1, 2, 3, 4], Object.keys(NOME_FAZ));
  const funcao = um(Object.keys(FUNCAO));
  const especie = um(Object.keys(ESPECIE));
  const patente = um(['soldier', 'elite', 'champion']);
  return {
    ...ler('criatura'), ent: null, ideia, conds: condsDe(ideia), funcao, especie, patente,
    sozinha: !ideia.some((z) => EM_GRUPO.includes(z)) && !['support', 'sentinel'].includes(funcao),
    villain: patente === 'soldier' ? '' : um(['', 'menor']), chefe: um(['', ...Object.keys(CHEFES)]), neg: um(['', '', ...Object.keys(DESVANTAGENS)]),
    x: um([2, 3, 4, 5, 6]), nivel: um(NIVEIS), elementos: [um(elementos), um(['ice', 'dark'])], armas: [], variacao: um([0, 1, 2]),
    fixas: um([0, 1]) ? varios([1, 2, 3], [...Object.keys(PECAS), ...Object.keys(FEITICOS)]).filter((z) => podeEscolher(z, funcao, especie)) : [],
  };
}

function conferir(g, r) {
  const f = g.funcao;
  const l = g.nivel;
  const tabela = LIVRO[f].L[l];
  const chefe = g.patente === 'champion';
  const erros = [];
  const exige = (certo, nome) => certo || erros.push(nome);
  exige(Object.keys(g.atributos).every((k) => g.atributos[k] === tabela.at[k]), 'atributos');
  exige(g.pv === (tabela.hp + (g.pecas.includes('pv') ? 10 : 0)) * g.x, 'PV');
  const listasPM = (g.pm / (chefe ? 2 : 1) - tabela.mp) / 10;
  exige(Number.isInteger(listasPM) && listasPM >= 0 && listasPM <= 4, 'PM');
  exige(g.ini === (tabela.at.DES + tabela.at.AST) / 2 + (g.patente === 'soldier' ? 0 : g.x), 'iniciativa');
  const def = LIVRO[f].d.map((n, i) => n + (l >= 30 ? { sentinel: [2, 1], support: [1, 2] }[f]?.[i] ?? 0 : 0));
  exige(String(def) === String(g.def), 'defesas');
  exige(g.prec === (tabela.b ?? 0) + (l >= 10 && ['hunter', 'saboteur'].includes(f) ? 3 : 0), 'precisão');
  exige(g.mag === (tabela.b ?? 0) + (l >= 50 && f === 'mage' ? 3 : 0), 'bônus de magia');
  exige(g.ataques[0].dano === (f === 'hunter' ? 10 : 5) + (tabela.ex ?? 0), 'dano normal');

  const troca = ['binario', 'posturaEl'].includes(g.chefe?.id);
  const quais = (v) => Object.keys(g.af).filter((k) => g.af[k] === v);
  const fracas = quais(-1);
  const pede = (['brute', 'sentinel'].includes(f) ? 2 : 1) + (g.pecas.includes('duo') ? 1 : 0) + (f === 'saboteur' && ['poisoned', 'enraged'].includes(g.ataques[0].cond) ? 1 : 0)
    + (['humanoid', 'plant', 'undead'].includes(g.especie) ? 1 : 0);
  exige(fracas.length >= (troca ? 1 : pede), 'Vulnerabilidades');
  if (['construct', 'undead', 'elemental'].includes(g.especie)) exige(g.af.poison >= 2, 'imune a veneno');

  exige(g.vagas.sobra >= 0, 'escolhas demais');
  exige(chefe === !!g.chefe, 'habilidade de chefe só em campeão');
  if (chefe) exige(!g.pecas.some((z) => PECAS[z].c && !PECAS[z].s && !PECAS[z].sp), 'personalização em campeão');
  if (g.patente === 'soldier') exige(!g.pecas.some((z) => PECAS[z].min), 'escolha de elite em soldado');
  if (g.chefe) {
    const regra = CHEFES[g.chefe.id][4];
    exige(!(regra.g && g.sozinha) && !(regra.u && !g.ultima) && !(regra.min > l), 'chefe fora da regra');
    if (r.chefe && f !== 'support' && chefeCabe(r.chefe, { so: g.sozinha, villain: r.villain, l })) exige(g.chefe.id === r.chefe, 'chefe escolhido foi ignorado');
  }
  if (g.desvantagem) exige(!(DESVANTAGENS[g.desvantagem.id][2].s && (g.patente !== 'soldier' || g.sozinha)), 'desvantagem fora da regra');
  else if (r.neg) exige(g.fora.length, 'desvantagem sumiu sem aviso');
  for (const z of r.fixas ?? []) exige(g.pecas.includes(z) || g.magias.some((m) => m.id === z) || g.fora.length, 'escolha sumiu sem aviso');
  for (const m of g.magias) exige((FEITICOS[m.id][6] ?? 0) <= l, 'nível do feitiço');
  const textos = [...g.magias, ...g.acoes, ...g.regras, g.chefe, g.desvantagem].filter(Boolean).map((z) => z.ef);
  if (g.sozinha) {
    exige(!/aliad/i.test(textos.join()), 'fala de aliados lutando sozinha');
    exige(!['support', 'sentinel'].includes(f), 'Suporte ou Sentinela sozinho');
  }
  exige(g.tracos.length === 4, 'quatro traços');
  exige(!/undefined|NaN/.test(JSON.stringify(g)), 'texto quebrado');
  return erros;
}

test('Bestiário I, pp. 24 a 73 · 4.000 criaturas sorteadas batem com as tabelas e os limites', () => {
  const chefes = new Set();
  const erros = {};
  for (let i = 0; i < 4000; i++) {
    const r = pedido();
    const g = montar(r);
    if (g.chefe) chefes.add(g.chefe.id);
    for (const nome of conferir(g, r)) erros[nome] = (erros[nome] ?? 0) + 1;
  }
  assert.deepEqual(erros, {});
  assert.equal(chefes.size, Object.keys(CHEFES).length, 'todas as habilidades de chefe aparecem');
});
test('Bestiário I, p. 28 · o exemplo do livro sai com os mesmos números', () => {
  const g = montar({ ...ler('x'), ent: null, ideia: ['blindado', 'carregar'], conds: [], sozinha: true, funcao: 'brute', especie: 'construct', patente: 'elite', villain: '', x: 2, nivel: 30, elementos: ['fire'], armas: [], variacao: 0, fixas: ['pv'] });
  assert.deepEqual([g.atributos.AST, g.pv, g.pm, g.ini, g.prec, g.ataques.map((a) => a.dano)], [8, 260, 70, 10, 3, [10, 15]]);
});
test('Toda lista só cita feitiço que existe, e toda peça tem nome e texto', () => {
  for (const [nome, o] of Object.entries(LISTAS)) for (const id of o.l.split(' ')) assert.ok(FEITICOS[id], `${nome}: ${id}`);
  for (const [id, p] of Object.entries(PECAS)) assert.ok(p.n && typeof p.t === 'function', id);
  assert.equal(Object.keys(CONDICOES).length, 6);
});

test('Frase · vira monstro pronto, com vilão, patente, nível e elemento respeitados', () => {
  const q = ler('Medusa, Vilão Menor, que petrifica quem olha, nível 20', { nivel: 5, herois: 4 });
  assert.deepEqual([q.villain, q.nivel, q.sozinha], ['menor', 20, true]);
  const frases = ['cozinheiro louco que joga panelas quentes', 'fada que rouba itens e voa', 'robô enferrujado', 'dragão de gelo', 'líder dos bandidos que comanda o bando', 'asdfgh qwerty', '!!!', "mãe-d'água", 'x'];
  for (const frase of frases)
    for (const pre of ['', 'elite ', 'chefe ', 'Vilão menor, '])
      for (const nivel of [5, 30, 60]) {
        const versoes = propostas(ler(pre + frase, { nivel, herois: 4 }));
        assert.ok(versoes.length, pre + frase);
        for (const { g } of versoes) {
          const quem = `${pre}${frase} ${g.funcao} ${nivel}`;
          assert.deepEqual(conferir(g, {}), [], quem);
          assert.equal(g.nivel, nivel, quem);
          assert.ok(g.ataques.length + g.magias.length + g.acoes.length >= { soldier: 2, elite: 2, champion: 4 }[g.patente], `ações: ${quem}`);
          assert.ok(g.rotina.length > 1, `rotina: ${quem}`);
          if (pre === 'chefe ') assert.equal(g.patente, 'champion', quem);
          if (pre === 'Vilão menor, ') assert.ok(g.ultima === 5 && g.patente !== 'soldier', quem);
        }
      }
});
test('Condições · cada ataque e feitiço da ficha traz uma diferente, com a pedida na frente', () => {
  for (const ideia of [[], ['medo'], ['confundir', 'lentidao'], ['invisivel', 'medo'], ['hipnose']])
    for (const funcao of Object.keys(FUNCAO)) for (const especie of Object.keys(ESPECIE)) for (const patente of ['soldier', 'elite', 'champion']) for (const variacao of [0, 1, 2]) {
      const g = montar({ ...ler('criatura'), ent: null, ideia, conds: condsDe(ideia), funcao, especie, patente, x: 5, villain: '', sozinha: false, variacao, nivel: 10, elementos: ['air'] });
      const postas = [...g.ataques.map((a) => a.cond).filter(Boolean), ...g.magias.flatMap((m) => m.conds)];
      assert.equal(new Set(postas).size, postas.length, `${funcao} ${especie} ${patente} ${ideia}: ${postas}`);
      for (const a of g.ataques) if (a.cond) assert.ok(a.efeito.includes('deixa ' + CONDICOES[a.cond]), 'o texto do golpe diz a condição gravada');
      for (const m of g.magias) for (const k of m.conds) assert.match(m.ef, new RegExp(CONDICOES[k]), m.nome);
      if (ideia.includes('medo') && postas.length) assert.ok(postas.includes('shaken'), `${funcao} ${patente}: medo pedido`);
    }
});
test('Invisível · só conta como atendido quando a ficha fica mesmo invisível; senão, avisa', () => {
  for (const funcao of Object.keys(FUNCAO)) for (const patente of ['soldier', 'elite', 'champion']) {
    const g = montar({ ...ler('serpente que fica invisível'), ent: null, funcao, patente, x: 5, sozinha: false, nivel: 10 });
    const some = g.pecas.includes('camuflagem') || ['camufla', 'pegue'].includes(g.chefe?.id);
    assert.equal(g.atendido.includes('invisivel'), some, `${funcao} ${patente}`);
    if (!some) assert.match(g.fora.join(), /invisível/, `${funcao} ${patente}`);
    if (patente === 'champion') assert.ok(some, funcao);
  }
});
test('Frase · o nome fica sem a patente, e o título fica no nome', () => {
  const nomes = { 'dragão de gelo elite': 'Dragão de gelo', 'orc campeão 4': 'Orc', 'chefe orc': 'Orc', 'chefe dos bandidos': 'Chefe dos bandidos' };
  for (const [frase, nome] of Object.entries(nomes)) assert.equal(ler(frase, {}).nomeDado, nome, frase);
});
test('Frase · palavra desconhecida volta para o mestre, e a ensinada passa a valer', () => {
  const frase = 'zumbi que borbulhifica';
  const [palavra] = ler(frase, {}).perdidas;
  assert.ok(palavra);
  const q = ler(frase, {}, { [palavra]: 'veneno' });
  assert.deepEqual(q.perdidas, []);
  assert.ok(q.ideia.includes('veneno'));
});

test('Ajustes · o estado vai e volta como texto, e trocar algo tira só o que deixou de caber', () => {
  const q = ler('necromante chefe que drena vida, nível 30', { nivel: 5, herois: 4 });
  let e = daFrase('necromante', q, propostas(q)[0].f);
  assert.deepEqual(criatura(JSON.parse(JSON.stringify(e))), criatura(e));
  const chefe = Object.keys(CHEFES).find((k) => chefeCabe(k, { so: e.sozinha, villain: '', l: 30 }));
  e = muda(e, 'chefe', chefe);
  assert.equal(criatura(e).chefe.id, chefe);
  assert.equal(muda(e, 'patente', 'elite').chefe, '');
  e = muda(e, 'villain', 'maior');
  assert.equal(criatura(e).ultima, 10);
  const grupo = muda(e, 'ideia', 'cura');
  assert.equal(grupo.sozinha, false);
  assert.ok(!muda(grupo, 'sozinha', '1').ideia.includes('cura'));
  assert.equal(muda(vazio(), 'villain', 'menor').patente, 'champion');
  assert.equal(pedidoDe({ ...vazio(), nome: '' }).nomeDado, 'Criatura sem nome');
});
test('Ajustes · todos os pedidos têm botão, e o que não cabe fica marcado', () => {
  const e = { ...vazio(5), nome: 'Teste' };
  const g = criatura(e);
  const cabem = Object.values(FAZ).flatMap(Object.keys).filter((z) => cabeJunto(e, g, z));
  assert.ok(cabem.length > 25, String(cabem.length));
  assert.equal(cabeJunto(e, g, 'invocar'), false, 'reforço é habilidade de chefe');
});
