/**
 * O estado da janela da Forja: o que a frase entendeu mais o que o mestre ajustou nos botões.
 * É só dado (vai como texto na ficha, para reabrir depois). montar(pedidoDe(e)) devolve a criatura.
 */
import { ler, condsDe, ARMA_NOMES, EM_GRUPO } from './leitura.mjs';
import { montar, melhorFuncao, podeEscolher, chefeCabe, SOCIAIS } from './montagem.mjs';
import { FEITICOS, DESVANTAGENS } from './pecas.mjs';

export const FAZ = {
  Ataca: {
    area: 'Atinge vários de uma vez', dois_ataques: 'Tem um golpe forte', emboscada: 'Embosca', mira: 'Marca e persegue', veloz: 'É veloz', carregar: 'Prepara um golpe',
    destruir: 'Destrói tudo', contra: 'Revida golpes', prender: 'Prende', crise: 'Piora quando ferida', aomorrer: 'Age ao cair',
  },
  Atrapalha: {
    veneno: 'Envenena', medo: 'Causa medo (Abalado)', confundir: 'Confunde (Atordoado)', lentidao: 'Deixa lento', fraqueza: 'Enfraquece', provocar: 'Enfurece', maldicao: 'Amaldiçoa',
    hipnose: 'Controla a mente', ilusao: 'Cria ilusões', roubar: 'Rouba itens', impedirCura: 'Impede cura', dissipar: 'Desfaz magia',
  },
  Resiste: {
    blindado: 'É blindada', regenerar: 'Se cura', imortal: 'Resiste à morte', drenar: 'Drena vida', drenarpm: 'Drena mana', esquiva: 'Esquiva', invisivel: 'Fica invisível',
    voar: 'Voa', espinhos: 'Tem espinhos',
  },
  'Usa magia': { magia: 'Lança feitiços', mudar: 'Muda de elemento', tempo: 'Controla o tempo', prever: 'Prevê o futuro' },
  'Ajuda aliados': { cura: 'Cura aliados', proteger: 'Protege aliados', comandar: 'Comanda', energizar: 'Dá mana', matilha: 'Luta em bando', invocar: 'Chama reforços' },
};
export const NOME_FAZ = Object.assign({}, ...Object.values(FAZ));
export const ARMAS = [...new Map(ARMA_NOMES.map((a) => [a.nome, a])).values()];

export const vazio = (nivel = 5) => ({
  frase: '', nome: '', especie: 'monster', patente: 'soldier', villain: '', x: 4, nivel, sozinha: true, el1: 'physical', el2: '', arma: '', funcao: '',
  ideia: [], v: 0, chefe: '', neg: '', fixas: [], q: null,
});

/** Uma das versões da frase vira o estado editável. */
export const daFrase = (frase, q, funcao) => ({
  ...vazio(q.nivel), frase, nome: q.nomeDado, especie: q.especie, villain: q.villain, x: q.x, sozinha: q.sozinha, el1: q.elementos[0], el2: q.elementos[1] ?? '', funcao,
  patente: q.villain && q.patente === 'soldier' ? (q.sozinha ? 'champion' : 'elite') : q.patente,
  ideia: q.ideia.filter((z) => NOME_FAZ[z]),
  q: { ent: q.ent, armas: q.armas, tempero: q.tempero, afin: q.afin, longe: q.longe, voto: q.voto },
});

/** Estado para o pedido que montagem.mjs entende. */
export function pedidoDe(e) {
  const nome = e.nome.trim() || 'Criatura sem nome';
  const q = {
    ...ler(nome), texto: nome, nomeDado: nome, especie: e.especie, patente: e.patente, villain: e.villain, x: Number(e.x), nivel: Number(e.nivel), sozinha: e.sozinha,
    ideia: e.ideia, conds: condsDe(e.ideia), elementos: [e.el1, e.el2].filter((z, i) => z && (!i || z !== e.el1)),
    armas: e.arma ? ARMAS.filter((a) => a.nome === e.arma) : e.q?.armas ?? [], longe: !!e.q?.longe, afin: e.q?.afin ?? [],
    variacao: e.v, chefe: e.chefe, neg: e.neg, fixas: e.fixas, aviso: [],
  };
  if (e.q) Object.assign(q, { ent: e.q.ent && { ...e.q.ent, especie: e.especie }, tempero: e.q.tempero, voto: e.q.voto });
  q.funcao = e.funcao || melhorFuncao(q);
  return q;
}
export const criatura = (e) => montar(pedidoDe(e));

const cabe = (g, lista) => lista.filter((z) => g.atendido.includes(z)).length;
/** O pedido z cabe junto com os que já estão marcados? */
export function cabeJunto(e, g, z) {
  if (e.ideia.includes(z)) return g.atendido.includes(z);
  const novo = { ...e, ideia: [...e.ideia, z], sozinha: EM_GRUPO.includes(z) ? false : e.sozinha };
  return cabe(criatura(novo), novo.ideia) > cabe(g, e.ideia);
}
export const naFicha = (g, id) => g.pecas.includes(id) || g.magias.some((m) => m.id === id);
export const semGrupo = (g, id) => g.sozinha && SOCIAIS.includes(id);
export const desvantagemCabe = (id, e, funcao) =>
  !(DESVANTAGENS[id][2].s && (e.patente !== 'soldier' || e.sozinha)) && !(id === 'pouso' && ['mage', 'support'].includes(funcao));

/** Um clique nos ajustes: devolve o estado novo, já sem as escolhas que deixaram de caber. */
export function muda(anterior, campo, valor) {
  const e = { ...anterior };
  if (campo === 'ideia') {
    const tinha = e.ideia.includes(valor);
    e.ideia = tinha ? e.ideia.filter((z) => z !== valor) : [...e.ideia, valor];
    if (!tinha && EM_GRUPO.includes(valor)) e.sozinha = false;
  } else if (campo === 'sozinha') {
    e.sozinha = !!valor;
    if (valor) {
      e.ideia = e.ideia.filter((z) => !EM_GRUPO.includes(z));
      if (['support', 'sentinel'].includes(e.funcao)) e.funcao = '';
    }
  } else if (campo === 'v') e.v++;
  else if (campo === 'fixas') {
    if (!e.funcao) e.funcao = criatura(e).funcao;
    e.fixas = e.fixas.includes(valor) ? e.fixas.filter((z) => z !== valor) : [...e.fixas, valor];
  } else e[campo] = ['nivel', 'x'].includes(campo) ? Number(valor) : valor;

  if (campo === 'funcao') {
    if (!valor) e.fixas = [];
    if (['support', 'sentinel'].includes(valor)) e.sozinha = false;
  }
  if (campo === 'villain' && valor && e.patente === 'soldier') e.patente = e.sozinha ? 'champion' : 'elite';
  const g = criatura(e);
  e.fixas = e.fixas.filter((z) => podeEscolher(z, g.funcao, e.especie) && !semGrupo(g, z) && !(FEITICOS[z]?.[6] > e.nivel));
  if (e.chefe && (e.patente !== 'champion' || !chefeCabe(e.chefe, { so: g.sozinha, villain: e.villain, l: e.nivel }))) e.chefe = '';
  if (e.neg && !desvantagemCabe(e.neg, e, g.funcao)) e.neg = '';
  return e;
}
