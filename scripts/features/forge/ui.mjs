/**
 * Janela da Forja: o mestre escreve uma frase, recebe três versões prontas e põe uma delas no combate.
 * Os ajustes são opcionais. Leitura em leitura.mjs, regras em montagem.mjs, estado em pedido.mjs, gravação em ficha.mjs.
 */
import { MODULE_ID, esc, route, setting, forgeOn } from '../../util.mjs';
import { partyLevel } from '../../rules/table.mjs';
import { TERRAINS } from '../../explore-travel.mjs';
import { THEMES } from '../encounters/encounter.mjs';
import { Janela, centre } from '../leque/janela.mjs';
import { library } from './collections.mjs';
import { recommend } from './visual-profile.mjs';
import { browseLibrary, applyChoice } from './visual-ui.mjs';
import { suggestions } from './art.mjs';
import { fold, profileOf } from './catalog.mjs';
import { NIVEIS, FUNCAO, ESPECIE, PATENTE, VILAO } from './tabelas.mjs';
import { PECAS, FEITICOS, CHEFES, GRUPOS_CHEFE, DESVANTAGENS, CONDICOES, TIPOS, automatico } from './pecas.mjs';
import { ler } from './leitura.mjs';
import { propostas, feiticosDe, chefeCabe } from './montagem.mjs';
import { FAZ, NOME_FAZ, ARMAS, vazio, daFrase, criatura, cabeJunto, naFicha, semGrupo, desvantagemCabe, muda } from './pedido.mjs';
import { adapt, saveCreature, saveAdapted } from './ficha.mjs';
import { openRoster, addOpponents, openArena } from './roster.mjs';

const RESUMO = { brute: 'Bate forte', hunter: 'Caça um alvo', mage: 'Lança feitiços', saboteur: 'Atrapalha o grupo', sentinel: 'Protege aliados', support: 'Ajuda aliados' };
export const lugares = () => ({
  ...Object.fromEntries(Object.entries(TERRAINS).map(([k, t]) => [k, t.label])), masmorra: 'Masmorra',
  ...Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [`tema-${k}`, `Tema · ${t}`])),
});
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const sinal = (n) => (n < 0 ? String(n) : `+${n}`);
const pares = Object.entries;

/** Nível da tabela para o grupo: do nível dele até cinco acima (LB p. 294), ou o mais perto disso. */
export function nivelPara(grupo) {
  const acima = NIVEIS.find((n) => n >= grupo) ?? 60;
  if (acima <= grupo + 5) return acima;
  return [...NIVEIS].reverse().find((n) => n < grupo) ?? acima;
}

/** O que a biblioteca de arte precisa saber da criatura para sugerir imagens. */
export const pistaDaArte = (e, g, tema = '') => ({
  draft: { species: e.especie, damage: e.el1, rank: e.patente, role: g.funcao },
  profile: profileOf(`${e.frase} ${e.nome}`), theme: tema || '', appearance: e.el1 === 'physical' ? null : e.el1, hints: fold(e.frase),
});

/* ------------------------------------------------------------------ a ficha */
const item = (nome, meta, texto) => `<div class="fj-it"><b>${esc(nome)}</b>${meta ? ` <small>${esc(meta)}</small>` : ''}${texto ? `<p>${esc(texto)}</p>` : ''}</div>`;
const quemAplica = (id) => (automatico(id) ? 'automático' : 'o mestre aplica');
const secao = (titulo, itens) => (itens.length ? `<h4>${titulo}</h4>${itens.join('')}` : '');
const numeros = (lista, colunas = lista.length) => `<div class="fj-nums" style="--n:${colunas}">${lista.map(([k, v]) => `<div><b>${esc(v)}</b><span>${k}</span></div>`).join('')}</div>`;
/** O que diferencia uma versão da outra: primeiro o que só ela faz, os golpes por último. */
const destaques = (g) => [g.chefe, ...g.magias, ...g.acoes, ...[...g.ataques].reverse()].filter(Boolean).map((z) => z.nome).slice(0, 4).join(', ');
const naoCoube = (e, g) => {
  const pedidos = e.ideia.filter((z) => !g.atendido.includes(z)).map((z) => NOME_FAZ[z]);
  const escolhas = e.fixas.filter((z) => !naFicha(g, z)).map((z) => PECAS[z]?.n ?? FEITICOS[z][0]);
  if (!pedidos.length && !escolhas.length) return '';
  return `<div class="fj-falta"><b>Não coube na ficha</b><p>${esc([...pedidos, ...escolhas].join(', '))}. ${g.patente === 'champion' ? 'Tire outro pedido ou troque a espécie.' : 'Uma patente maior tem mais espaço.'}</p>${e.funcao && pedidos.length ? '<button type="button" data-k="funcao" data-v="">Usar outra função</button>' : ''}</div>`;
};
export function fichaHtml(g, e) {
  const af = (v) => pares(g.af).filter(([, w]) => w === v).map(([k]) => TIPOS[k]).join(', ');
  const afinidades = [[-1, 'Vulnerável a'], [1, 'Resistente a'], [2, 'Imune a'], [3, 'Absorve']].filter(([v]) => af(v)).map(([v, t]) => `<p><b>${t}</b> ${af(v)}</p>`);
  if (g.imC.length) afinidades.push(`<p><b>Não fica</b> ${g.imC.map((k) => CONDICOES[k]).join(', ')}</p>`);
  const quem = [ESPECIE[g.especie], FUNCAO[g.funcao], PATENTE[g.patente] + (g.patente === 'champion' ? ` que vale por ${g.x}` : ''), `nível ${g.nivel}`, g.sozinha ? 'luta sozinha' : 'luta com aliados'];
  return `<h3>${esc(g.nome)}</h3><small>${quem.join(' · ')}</small><p>${esc(cap(g.tracos.join(', ')))}.</p>
    ${g.ultima ? `<p class="fj-ult">${VILAO[g.villain]}: ${g.ultima} Pontos de Ultima para fugir, rolar de novo ou se recuperar.</p>` : ''}
    ${g.patente === 'champion' && !g.ultima ? '<p>O Livro Básico (p. 300) pede que todo chefe seja pelo menos Vilão menor. <button type="button" data-k="villain" data-v="menor">Tornar Vilão menor</button></p>' : ''}
    ${naoCoube(e, g)}
    ${numeros([['PV', g.pv], ['Crise', Math.floor(g.pv / 2)], ['PM', g.pm], ['Iniciativa', g.ini], ['Defesa', g.atributos.DES + g.def[0]], ['Def. mágica', g.atributos.AST + g.def[1]],
      ...pares(g.atributos).map(([k, v]) => [k, `d${v}`])], 5)}
    ${secao('Ataques', g.ataques.map((a) => item(a.nome, `${a.multi > 1 ? `Multi (${a.multi}), ` : ''}${a.longe ? 'à distância' : 'corpo a corpo'}, ${a.hit}${g.prec ? ` + ${g.prec}` : ''}${a.def === 'DEF M.' ? ', contra Defesa Mágica' : ''}`,
      `RA + ${a.dano} de dano ${a.el === 'physical' ? 'físico' : `de ${TIPOS[a.el]}`}${a.multi > 1 ? `, em até ${a.multi} alvos` : ''}.${a.efeito.length ? ` ${cap(a.efeito.join('; '))}.` : ''}`)))}
    ${secao('Feitiços', g.magias.map((m) => item(m.nome, [m.regra !== m.nome && m.regra, m.ofensivo && g.magiaTeste + (g.mag ? ` + ${g.mag}` : ''), `${m.mp} PM`, m.alvo].filter(Boolean).join(', '), `${cap(m.ef).replace('de físico', 'de dano físico')}.`)))}
    ${secao('Ações especiais', g.acoes.map((a) => item(a.nome, a.mp ? `${a.mp} PM` : 'sem custo', a.ef)))}
    ${g.chefe ? secao('Habilidade de chefe', [item(g.chefe.nome, quemAplica(g.chefe.id), g.chefe.ef)]) : ''}
    ${g.desvantagem ? secao('Desvantagem', [item(g.desvantagem.nome, quemAplica(g.desvantagem.id), g.desvantagem.ef)]) : ''}
    ${secao('Regras especiais', g.regras.map((r) => item(r.nome, quemAplica(r.id), r.ef)))}
    ${secao('Afinidades', afinidades)}
    <h4>Rotina</h4><p>${g.turnos === 1 ? '1 turno' : `${g.turnos} turnos`} por rodada, nesta ordem, e volta ao começo. O combate sugere cada passo.</p>
    <ol>${g.rotina.map((z) => `<li>${esc(z)}</li>`).join('')}</ol>
    ${g.inicioRodada ? `<p>${esc(g.inicioRodada)} usa o primeiro turno da rodada.</p>` : ''}${g.fimRodada ? `<p>${esc(g.fimRodada)} usa o último turno da rodada.</p>` : ''}`;
}

/* ------------------------------------------------------------------ os ajustes */
const opcao = (v, nome, atual, fora = '') => `<option value="${esc(v)}"${String(atual) === String(v) ? ' selected' : ''}${fora ? ' disabled' : ''}>${esc(nome)}${fora ? ` (${fora})` : ''}</option>`;
const lista = (campo, rotulo, valores, atual) => `<label>${rotulo}<select data-s="${campo}">${valores.map(([v, n]) => opcao(v, n, atual)).join('')}</select></label>`;
const botao = (k, v, nome, on, fraco, dica = '') => `<button type="button" data-k="${k}" data-v="${esc(v)}" aria-pressed="${on}"${fraco ? ' class="fj-nao"' : ''}${dica ? ` title="${esc(dica)}"` : ''}>${esc(nome)}</button>`;

function chefesHtml(e, g) {
  const falta = (o) => (o[4].g && g.sozinha ? 'precisa de aliados' : o[4].u && !e.villain ? 'precisa ser vilão' : `nível ${o[4].min} ou mais`);
  return `<label>Habilidade de chefe<select data-s="chefe">${opcao('', 'Automática, pelo que ela faz', e.chefe)}${pares(GRUPOS_CHEFE).map(([k, nome]) => `<optgroup label="${nome}">${pares(CHEFES).filter(([, o]) => o[3] === k)
    .map(([id, o]) => opcao(id, o[0], e.chefe, chefeCabe(id, { so: g.sozinha, villain: e.villain, l: e.nivel }) ? '' : falta(o))).join('')}</optgroup>`).join('')}</select></label>`;
}
function escolhasHtml(e, g) {
  const { funcao: f, especie: sp } = g;
  const tem = (s, v) => !!s && s.split(' ').includes(v);
  const daFuncao = (o) => tem(o.s, f) || (tem(o.c, f) && g.patente !== 'champion');
  const serve = ([id, o]) => !semGrupo(g, id) && !(id === 'duo' && g.patente !== 'champion') && !(['aconselhar', 'inspirar'].includes(id) && g.patente === 'champion')
    && !(o.min && g.patente === 'soldier') && !(o.max === 'elite' && g.patente === 'champion');
  const pecas = pares(PECAS).filter(serve);
  const b = (id, nome, dica) => botao('fixas', id, nome, e.fixas.includes(id), e.fixas.includes(id) && !naFicha(g, id), dica);
  const grupo = (nome, itens) => (itens.length ? `<h4>${nome}</h4><div class="j-ops">${itens.join('')}</div>` : '');
  const texto = (o) => o.t(g.dados);
  return grupo(FUNCAO[f], pecas.filter(([, o]) => daFuncao(o)).map(([id, o]) => b(id, o.n, texto(o))))
    + grupo(ESPECIE[sp], pecas.filter(([, o]) => tem(o.sp, sp) && !daFuncao(o)).map(([id, o]) => b(id, o.n, texto(o))))
    + grupo('Feitiços', feiticosDe(f, sp).filter((id) => !semGrupo(g, id) && (FEITICOS[id][6] ?? 0) <= g.nivel && !(id === 'devasta' && g.patente === 'soldier')).map((id) => b(id, FEITICOS[id][0], `${FEITICOS[id][1]} PM`)));
}
export function ajustesHtml(e, g, abertas, lugar) {
  const dobra = (id, nome, html) => `<details data-dobra="${id}"${abertas.has(id) ? ' open' : ''}><summary>${nome}</summary>${html()}</details>`;
  const funcoes = pares(FUNCAO).filter(([k]) => !(e.sozinha && ['support', 'sentinel'].includes(k)));
  return dobra('base', 'Quem ela é', () => `<label>Nome<input type="text" data-nome maxlength="60" value="${esc(e.nome)}"></label>
      <div class="fj-campos">${lista('especie', 'Espécie', pares(ESPECIE), e.especie)}${lista('funcao', 'Função', [['', `Automática (${FUNCAO[g.funcao]})`], ...funcoes], e.funcao)}
      ${lista('patente', 'Patente', pares(PATENTE).filter(([k]) => !(e.villain && k === 'soldier')), e.patente)}${lista('villain', 'Vilão', [['', 'Não é vilão'], ...pares(VILAO)], e.villain)}
      ${lista('nivel', 'Nível', NIVEIS.map((n) => [n, n]), e.nivel)}${e.patente === 'champion' ? lista('x', 'Vale por quantos soldados', [2, 3, 4, 5, 6].map((n) => [n, n]), e.x) : ''}
      ${lista('sozinha', 'Como luta', [['1', 'Sozinha'], ['', 'Com aliados']], e.sozinha ? '1' : '')}${lista('arma', 'Arma', [['', 'A da criatura'], ...ARMAS.map((a) => [a.nome, a.nome])], e.arma)}
      ${lista('el1', 'Elemento', pares(TIPOS).map(([k, t]) => [k, cap(t)]), e.el1)}${lista('el2', 'Segundo elemento', [['', 'Nenhum'], ...pares(TIPOS).map(([k, t]) => [k, cap(t)])], e.el2)}</div>`)
    + dobra('faz', `O que ela faz${e.ideia.length ? ` (${e.ideia.length})` : ''}`, () => '<small>Botão tracejado não cabe junto com o resto.</small>' + pares(FAZ).map(([nome, o]) => `<h4>${nome}</h4><div class="j-ops">${pares(o)
      .map(([z, t]) => botao('ideia', z, t, e.ideia.includes(z), abertas.has('faz') && !cabeJunto(e, g, z))).join('')}</div>`).join(''))
    + dobra('mao', `Habilidades à mão${e.fixas.length ? ` (${e.fixas.length})` : ''}`, () => `${e.patente === 'champion' ? chefesHtml(e, g) : ''}
      <label>Desvantagem, que dá mais uma habilidade em troca<select data-s="neg">${opcao('', 'Nenhuma', e.neg)}${pares(DESVANTAGENS).map(([id, o]) => opcao(id, o[0], e.neg, desvantagemCabe(id, e, g.funcao) ? '' : id === 'pouso' ? 'precisa de ataque forte' : 'só soldado com aliados')).join('')}</select></label>
      ${escolhasHtml(e, g)}`)
    + dobra('viagem', 'Sorteio em viagem', () => `<label>Pode aparecer em<select data-lugar>${opcao('', 'Nenhum lugar', lugar)}${pares(lugares()).map(([k, t]) => opcao(k, t, lugar)).join('')}</select></label>`);
}

/* ------------------------------------------------------------------ a janela */
const deFicha = (a) => {
  try {
    return JSON.parse(a?.flags?.[MODULE_ID]?.forge?.pedido ?? 'null');
  } catch {
    return null;
  }
};

/**
 * Abre a Forja.
 * enc: { group, theme, place } da proposta de encontro; frase e nivel já preenchidos; escolher devolve { actor, copies } a quem chamou
 * em vez de pôr no combate. original: ficha feita aqui volta para os ajustes; qualquer outro NPC vai para a troca de nível.
 */
export async function openForge(enc = {}, original = null) {
  if (!game.user.isGM) return null;
  if (!forgeOn()) {
    ui.notifications.info('A Forja está desligada. Para religar: Configurações do OtherSide, Forja de Criaturas.');
    return null;
  }
  const pedido = deFicha(original);
  if (original && (!pedido || original.flags[MODULE_ID].forge.adapted)) return openAdapt(original);
  const herois = enc.herois?.length ? enc.herois : (await import('../../explore.mjs')).Explore.heroes();
  const grupo = enc.group ?? partyLevel(herois);
  const quantos = Math.min(6, Math.max(2, herois.length || 4));
  const arena = enc.escolher ? null : openArena();

  let e = pedido;
  let versoes = null; // { q, L } da última frase
  let g = null;
  let arte = original ? { img: original.img, tokenImg: original.prototypeToken?.texture?.src, cutinArt: original.getFlag(MODULE_ID, 'cutinArt') ?? '' } : {};
  let sugestoes = [];
  let escolhida = !!original; // a arte foi escolhida à mão: frase nova não troca
  let lugar = original?.flags[MODULE_ID].forge.lugar ?? '';
  let copias = 1;
  let busy = false;
  let result = null;
  const abertas = new Set();
  const frase = enc.frase || e?.frase || '';
  const nivel = e?.nivel ?? nivelPara(grupo);
  const usar = enc.escolher ? 'Usar no combate' : arena ? 'Colocar no combate' : 'Preparar combate com ela';

  await Janela.wait({
    window: { title: original ? 'Forja · ajustar criatura' : 'Forja de Criaturas' },
    position: { width: 860 },
    classes: ['j-larga'],
    rejectClose: false,
    content: `<div class="os-forja" data-vazia>
      <div class="fj-pedido"><input type="text" data-frase maxlength="300" autocomplete="off" aria-label="Escreva o monstro" placeholder="Escreva o monstro. Ex.: cozinheiro louco que joga panelas quentes" value="${esc(frase)}">
        <label>Nível <select data-nivel>${NIVEIS.map((n) => opcao(n, n, nivel)).join('')}</select></label><button type="button" class="is-main" data-do="criar">Criar</button></div>
      <p class="fj-lido" role="status"></p><div class="fj-ensina"></div>
      <div class="fj-versoes" role="group" aria-label="Versões prontas"></div>
      <div class="fj-corpo"><article class="fj-ficha" tabindex="0"></article><section class="fj-lado"><div class="fj-arte"></div><div class="fj-ajustes"></div></section></div>
      <p class="fj-dica">Uma frase basta: o que é, o que faz, e se quiser “vilão menor”, “elite”, “chefe” ou o elemento.</p>
      <button type="button" class="fj-dica" data-do="botoes">Montar pelos botões, sem frase</button>
    </div>`,
    buttons: [
      ...(original ? [{ action: 'gravar', label: 'Atualizar esta ficha', default: true }, { action: 'salvar', label: 'Salvar como nova' }]
        : [{ action: 'usar', label: usar, default: true }, { action: 'salvar', label: 'Só salvar a ficha' }]),
      { action: 'fechar', label: 'Fechar' },
    ],
    render: (ev, dlg) => {
      const app = dlg ?? ev.target;
      const root = app.element.querySelector('.os-forja');
      const $ = (s) => root.querySelector(s);
      const pe = (a) => app.element.querySelector(`[data-action="${a}"]`);
      const campo = $('[data-frase]');

      const pintaArte = () => {
        const face = arte.img || arte.tokenImg;
        $('.fj-arte').innerHTML = `${face ? `<img src="${esc(route(face))}" alt="">` : '<i>Sem arte</i>'}<div>${sugestoes.length > 1 ? `<div class="fj-sug">${sugestoes.slice(0, 6).map((s) => `<button type="button" data-arte="${esc(s.id)}" aria-pressed="${s.path === arte.tokenImg}" title="${esc(s.title)}"><img src="${esc(route(s.path))}" alt="${esc(s.title)}"></button>`).join('')}</div>` : ''}
          <button type="button" data-do="arte">Escolher outra arte</button></div>`;
      };
      const pinta = () => {
        g = e && criatura(e);
        root.toggleAttribute('data-vazia', !g);
        for (const a of ['usar', 'salvar', 'gravar']) if (pe(a)) pe(a).disabled = !g || busy;
        if (!g) return;
        const [ficha, ajustes, lado] = ['.fj-ficha', '.fj-ajustes', '.fj-lado'].map($);
        const y = [ficha.scrollTop, lado.scrollTop];
        const foco = root.contains(document.activeElement) && document.activeElement.dataset;
        ficha.innerHTML = `${fichaHtml(g, e)}<p><button type="button" data-k="v" data-v="1">Outra variação</button></p>`;
        ajustes.innerHTML = `<h3>Ajustar</h3>${ajustesHtml(e, g, abertas, lugar)}${original ? '' : `<label class="fj-qtd">Quantas entram<input type="number" data-copias min="1" max="12" step="1" value="${copias}"></label>`}`;
        [ficha.scrollTop, lado.scrollTop] = y;
        const volta = foco && (foco.k ? `[data-k="${foco.k}"][data-v="${CSS.escape(foco.v)}"]` : foco.s ? `[data-s="${foco.s}"]` : '');
        if (volta) $(volta)?.focus({ preventScroll: true });
        if (versoes) {
          $('.fj-versoes').innerHTML = versoes.L.map(({ f, g: v }) => `<button type="button" data-f="${f}" aria-pressed="${f === g.funcao}"><b>${RESUMO[f]}</b><small>${esc(destaques(v))}</small></button>`).join('');
        }
      };
      const buscaArte = async () => {
        const desta = e;
        const pista = pistaDaArte(e, g, enc.theme?.id || enc.place);
        let achadas = [];
        try {
          achadas = recommend(await library(), pista);
        } catch (err) {
          console.warn(`${MODULE_ID} | biblioteca de arte`, err);
        }
        // sem coleção instalada, o desenho simples que vem com o módulo é melhor que a silhueta do Foundry
        if (!achadas.length) achadas = suggestions(pista);
        if (desta.frase !== e.frase || !root.isConnected) return;
        sugestoes = achadas;
        if (!escolhida) {
          arte = {};
          if (achadas[0]) applyChoice(arte, { slot: 'all', path: achadas[0].path, entry: achadas[0] });
        }
        pintaArte();
      };
      const usa = (funcao) => {
        e = daFrase(campo.value.trim(), versoes.q, funcao);
        pinta();
      };
      const criar = () => {
        const texto = campo.value.trim();
        if (!texto) return campo.focus();
        const q = ler(texto, { nivel: Number($('[data-nivel]').value), herois: quantos }, setting('forjaPalavras') ?? {});
        $('[data-nivel]').value = q.nivel;
        versoes = { q, L: propostas(q) };
        usa(versoes.L[0].f);
        $('.fj-lido').textContent = [q.cena.length && `Só como descrição: ${q.cena.join(', ')}.`, q.perdidas.length ? 'Não conheço estas palavras. Diga o que significam e a Forja lembra da próxima vez:' : 'Usei a frase toda.'].filter(Boolean).join(' ');
        $('.fj-ensina').innerHTML = q.perdidas.map((w) => `<label>${esc(w)}<select data-palavra="${esc(fold(w))}">${opcao('', 'é só enfeite', '')}${pares(FAZ).map(([nome, o]) => `<optgroup label="${nome}">${pares(o).map(([k, t]) => opcao(k, t, '')).join('')}</optgroup>`).join('')}</select></label>`).join('');
        $('.fj-ficha').scrollTop = 0;
        pintaArte();
        centre(app);
        return buscaArte();
      };
      const trocaArte = async () => {
        const dados = await library();
        await browseLibrary(dados, { ...THEMES, campo: 'Campo', masmorra: 'Masmorra' }, enc.theme?.id || enc.place, sugestoes.find((s) => s.path === arte.tokenImg && s.source), (escolha) => {
          applyChoice(arte, escolha);
          escolhida = true;
          if (escolha.concept) {
            campo.value = escolha.concept;
            criar();
          }
          pintaArte();
          return true;
        });
      };
      const salvar = async (acao) => {
        const actor = await saveCreature(g, { ...arte, pedido: e, lugar }, acao === 'gravar' ? original : null);
        if (acao !== 'usar') {
          ui.notifications.info(`${actor.name} salva na pasta OtherSide · Forja.`);
          actor.sheet.render(true);
        }
        result = { actor, copies: copias, usar: acao === 'usar' };
        await app.close();
      };
      const ocupada = async (tarefa) => {
        if (busy) return;
        busy = true;
        root.inert = true;
        try {
          await tarefa();
        } catch (err) {
          ui.notifications.error(`Forja · ${err.message}`);
        } finally {
          busy = false;
          root.inert = false;
          if (root.isConnected) for (const a of ['usar', 'salvar', 'gravar']) if (pe(a)) pe(a).disabled = !g;
        }
      };

      // o DialogV2 fecha ao clicar: aqui a janela só fecha depois de salvar, para um erro não perder a criatura
      for (const acao of ['usar', 'salvar', 'gravar'])
        pe(acao)?.addEventListener('click', (ce) => {
          ce.preventDefault();
          ce.stopPropagation();
          if (g) ocupada(() => salvar(acao));
        });
      root.addEventListener('keydown', (ke) => {
        if (ke.key !== 'Enter' || !ke.target.matches('input')) return;
        ke.preventDefault();
        if (ke.target === campo) criar();
      });
      root.addEventListener('click', (ce) => {
        const b = ce.target.closest('button');
        if (!b || busy) return;
        const { k, v, f, arte: id } = b.dataset;
        if (k) {
          e = muda(e, k, v);
          pinta();
        } else if (f) {
          usa(f);
          $(`[data-f="${f}"]`)?.focus({ preventScroll: true });
        } else if (id) {
          applyChoice(arte, { slot: 'all', path: sugestoes.find((s) => s.id === id).path, entry: sugestoes.find((s) => s.id === id) });
          escolhida = true;
          pintaArte();
        } else if (b.dataset.do === 'criar') criar();
        else if (b.dataset.do === 'arte') ocupada(trocaArte);
        else if (b.dataset.do === 'botoes') {
          e = { ...vazio(Number($('[data-nivel]').value)), nome: 'Criatura', x: quantos };
          abertas.add('base').add('faz');
          pinta();
          pintaArte();
          centre(app);
        }
      });
      root.addEventListener('change', async (ce) => {
        const { s, palavra } = ce.target.dataset;
        if (s) {
          e = muda(e, s, ce.target.value);
          pinta();
        } else if (palavra && ce.target.value) {
          await game.settings.set(MODULE_ID, 'forjaPalavras', { ...setting('forjaPalavras'), [palavra]: ce.target.value });
          criar();
        } else if ('lugar' in ce.target.dataset) lugar = ce.target.value;
        else if ('nivel' in ce.target.dataset && e) {
          e = muda(e, 'nivel', ce.target.value);
          if (versoes) versoes = { q: { ...versoes.q, nivel: e.nivel }, L: propostas({ ...versoes.q, nivel: e.nivel }) };
          pinta();
        }
      });
      root.addEventListener('input', (ie) => {
        if ('nome' in ie.target.dataset) {
          e = { ...e, nome: ie.target.value };
          g = criatura(e);
          $('.fj-ficha h3').textContent = g.nome;
        } else if ('copias' in ie.target.dataset) copias = Math.min(12, Math.max(1, Math.floor(ie.target.valueAsNumber) || 1));
      });
      root.addEventListener('toggle', (te) => {
        const { dobra } = te.target.dataset ?? {};
        if (!dobra || te.target.open === abertas.has(dobra)) return;
        if (te.target.open) abertas.add(dobra);
        else abertas.delete(dobra);
        if (dobra === 'faz' && te.target.open) pinta();
      }, true);
      // imagem que não abre some das sugestões; na principal fica o aviso
      root.addEventListener('error', (ee) => {
        if (ee.target.tagName !== 'IMG') return;
        const sugestao = ee.target.closest('[data-arte]');
        if (sugestao) sugestao.remove();
        else ee.target.replaceWith(Object.assign(document.createElement('i'), { textContent: 'Sem arte' }));
      }, true);

      pinta();
      if (e) pintaArte();
      else if (frase) criar();
      campo.focus();
    },
  });
  if (!result?.usar || enc.escolher) return result;
  try {
    // o combate pode ter acabado enquanto a janela estava aberta
    if (arena && openArena()?.id === arena.id) {
      await addOpponents(arena, Array(result.copies).fill(result.actor));
      ui.notifications.info(`${result.actor.name} entrou no combate.`);
    } else await openRoster(result.actor, null, result.copies);
  } catch (err) {
    ui.notifications.error(`${result.actor.name} foi salva, mas não entrou no combate: ${err.message}`);
  }
  return result;
}

/** Troca de nível de um NPC que não nasceu aqui: sempre uma cópia. */
async function openAdapt(source) {
  const previa = (nivel, nome) => {
    try {
      const m = adapt(source, nivel, nome);
      return `${numeros([['PV', m.hp], ['PM', m.mp], ['Testes', sinal(m.checks)], ['Dano', sinal(m.damage)]])}<p>Testes e dano são a diferença para a ficha original. Atributos, patente e habilidades ficam iguais: confira os efeitos com número fixo.</p>`;
    } catch (err) {
      return `<p>${esc(err.message)}</p>`;
    }
  };
  const nivel = source.system.level.value;
  const pedido = await Janela.wait({
    window: { title: 'Forja · mudar o nível' },
    position: { width: 420 },
    rejectClose: false,
    content: `<div class="os-adapta"><p>Cria uma cópia de ${esc(source.name)} em outro nível. A ficha original não muda.</p>
      <label>Nome<input type="text" name="nome" maxlength="60" value="${esc(source.name)}"></label><label>Nível<input type="number" name="nivel" min="5" max="60" step="1" value="${nivel}"></label><div data-previa>${previa(nivel, source.name)}</div></div>`,
    buttons: [
      { action: 'ok', label: 'Criar cópia', default: true, callback: (_e, b) => ({ nome: b.form.elements.nome.value, nivel: b.form.elements.nivel.valueAsNumber }) },
      { action: 'fechar', label: 'Cancelar', callback: () => null },
    ],
    render: (ev, dlg) => {
      const root = (dlg ?? ev.target).element.querySelector('.os-adapta');
      root.addEventListener('input', () => {
        root.querySelector('[data-previa]').innerHTML = previa(root.querySelector('[name=nivel]').valueAsNumber, source.name);
      });
    },
  });
  if (!pedido?.nivel) return null;
  try {
    const actor = await saveAdapted(source, pedido.nivel, pedido.nome);
    actor.sheet.render(true);
    return { actor, copies: 1, usar: false };
  } catch (err) {
    ui.notifications.error(`Forja · ${err.message}`);
    return null;
  }
}
