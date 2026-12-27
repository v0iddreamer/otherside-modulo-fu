/**
 * O que cada tela mostra em cada etapa da jornada: os comandos e textos do Leque e as peças em cima do mapa.
 * Peça de Explore. Só lê o estado; os cliques voltam por data-x para viagem.mjs.
 */
import { esc, route, streamOn } from '../../util.mjs';
import { fpOf, HAZARD_STATUS } from '../../fu.mjs';
import { TERRAINS, THREAT, travelMods, finalDie, transport } from '../../explore-travel.mjs';
import { buffs } from '../interlude/camp.mjs';
import { Leque, heroCard, line, clock } from '../leque/hud.mjs';
import { hazardItems, rewardItems } from '../leque/exploration.mjs';
import { Encounters } from '../encounters/encounter.mjs';
import { sceneImage } from '../../battle-bg.mjs';
import { Mapa } from './mapa.mjs';
import { ajuda, nomeDoTeste } from './teste.mjs';
import { MESA, RAIO, RELOGIO, TAMANHOS, apurar, dias, faltam, resumo } from './regras.mjs';

const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
const emDias = (n) => plural(n, 'dia', 'dias');
const terreno = (k) => TERRAINS[k]?.label ?? 'Estrada';
const ameaca = (die) => (THREAT[die] ?? '').toLowerCase().replace(/o$/, 'a');
const nomeDe = (h) => (h ? h.name.split(' ')[0] : 'O guia');
const cartao = (h3, h2, text, extra = '') => `<h3>${esc(h3)}</h3><h2${String(h2).length > 18 ? ' class="lq-longo"' : ''}>${esc(h2)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${extra}`;
const longe = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Força e fuga, atenção, mente, resistência. Mais de quatro não cabem abaixo do cartão da cena. */
const TESTES = ['mig+dex', 'dex+ins', 'ins+wlp', 'mig+wlp'];
/** "ameaça alta" ou "ameaça baixa a alta". */
function ameacas(legs) {
  const ds = legs.map((l) => l.die).sort((a, b) => a - b);
  return ds[0] === ds.at(-1) ? `ameaça ${ameaca(ds[0])}` : `ameaça ${ameaca(ds[0])} a ${ameaca(ds.at(-1))}`;
}

export const vista = {
  /** Papel desta tela: mestre, live ou jogador. */
  _papel() {
    const gm = Leque.gmView() && !this.asPlayer;
    return { gm, live: streamOn(), eu: gm ? null : this._meu() };
  },

  /* ------------------------------------------------------------------ Leque */
  _vistaViagem() {
    const st = this.state();
    const t = st.trip;
    const S = { ...this._papel(), st, t, heroes: this._lequeHeroes(), clk: this.clock() };
    S.guia = S.heroes.find((h) => h.id === t?.guide) ?? null;
    S.manda = !S.gm && !S.live && (MESA.quemDecide === 'todos' ? !!S.eu : !!S.guia?.isOwner && !game.user.isGM);
    if (S.manda && S.guia?.isOwner) S.eu = S.guia;
    const view = { scene: 'viagem', group: this._grupoDaViagem(S) };
    if (this.modo && !S.live) Object.assign(view, this._vistaDoModo(S));
    else if (!t) Object.assign(view, S.gm ? this._vistaPreparo(S) : this._vistaParada(S));
    else {
      S.path = this._caminho(st, t);
      S.aqui = this._aqui(st) ?? { die: 8, terrain: 'estrada' };
      S.rumo = S.path ? (t.back ? S.path.from : S.path.to) || 'o destino' : '';
      S.falta = t.legs.length ? faltam(t.legs, t.leg, t.back) : 0;
      Object.assign(view, this[`_etapa_${t.stage}`]?.(S) ?? {});
    }
    if (this.asPlayer && game.user.isGM) view.fan = { key: 'viagem:olhar', gm: true, sel: 0, items: [{ x: 'asplayer', label: 'VOLTAR A MESTRE' }] };
    if (S.live) view.fan = null;
    return view;
  },
  _grupoDaViagem({ heroes, t, eu, gm }) {
    const votaram = new Set((t?.votes ?? []).map((v) => game.users.get(v.u)?.character?.id));
    const votantes = new Set(this._votantes().map((u) => game.users.get(u)?.character?.id));
    return heroes.map((h) => {
      const o = { act: 'card', identity: true, hint: 'Shift + clique abre a ficha · botão direito personaliza', on: !gm && h.id === eu?.id };
      const r = t?.stage === 'cena' ? t.scene.rolls.find((x) => x.actor === h.id) : null;
      if (t?.stage === 'escolha' && votantes.has(h.id)) Object.assign(o, votaram.has(h.id) ? { tag: 'VOTOU', good: true } : { tag: 'PENSANDO' });
      else if (r) Object.assign(o, { tag: r.ok ? 'PASSOU' : 'FALHOU', good: r.ok });
      else if (t?.stage === 'cena' && t.scene.lead === h.id) Object.assign(o, { tag: 'LIDERA', good: true });
      else if (t && ['dia', 'noite', 'achado'].includes(t.stage) && t.guide === h.id) Object.assign(o, { tag: 'GUIA', good: true });
      return heroCard(h, o);
    });
  },
  /** Ferramenta aberta: o próximo clique é no mapa. */
  _vistaDoModo({ gm, eu, st }) {
    const m = this.modo;
    const cancelar = { x: 'vj-modo', v: '', label: 'CANCELAR', end: true };
    if (m.t === 'mapas') {
      const [ultimo] = this._mapasDaMesa();
      return {
        top: ['PREPARAR JORNADA', 'MAPA', 'Só você vê'], group: [],
        fan: { key: 'viagem:mapas', gm: true, items: [
          { x: 'vj-imagem', v: 'novo', label: 'ESCOLHER IMAGEM', small: 'dos seus arquivos' },
          ...(st.on ? [] : [{ x: 'vj-usar-cena', label: 'USAR A CENA ABERTA' }]),
          ...(ultimo ? [{ label: 'USADOS ANTES', subs: this._mapasDaMesa().slice(0, 12).map((s) => ({ x: 'vj-ir', v: s.id, label: s.navName || s.name, text: 'Volta com a névoa, os caminhos e os lugares.', button: 'ABRIR' })) }] : []),
          cancelar] },
      };
    }
    if (!gm) return { say: ['CLIQUE', 'NO MAPA', 'PARA MARCAR'], fan: { key: 'viagem:lugar', hero: eu, small: 'Lugar novo', items: [cancelar] } };
    const dica = {
      rota: ['CADA CLIQUE', 'UM DIA', 'NO MAPA'], esconder: ['CLIQUE', 'NO MAPA', 'PARA ESCONDER'], abrir: ['CLIQUE', 'NO MAPA', 'PARA ABRIR'],
      cobrir: ['CLIQUE', 'NO MAPA', 'PARA COBRIR'], mover: ['CLIQUE', 'NO MAPA', 'PARA MOVER O GRUPO'],
    }[m.t];
    const n = m.pts?.filter((p) => p.d).length ?? 0;
    if (m.t !== 'rota') return { say: dica, fan: { key: `viagem:${m.t}`, gm: true, items: [{ ...cancelar, label: ['abrir', 'cobrir'].includes(m.t) ? 'PRONTO' : 'CANCELAR' }] } };
    return {
      say: m.pts.length ? dica : ['CLIQUE', 'NO MAPA', 'ONDE A ESTRADA COMEÇA'],
      list: [line({ big: true, name: 'NOVO CAMINHO', note: emDias(n), html: '<p>Clique: fim de um dia de viagem.</p><p>Shift + clique: só uma curva.</p>' })],
      fan: { key: 'viagem:rota', gm: true, items: [
        { x: 'vj-rota-ok', label: 'TERMINAR', small: emDias(n), off: !n, dim: !n },
        { x: 'vj-desfaz', label: 'DESFAZER', off: !m.pts.length, dim: !m.pts.length }, cancelar] },
    };
  },
  /** Mestre sem jornada em andamento. */
  _vistaPreparo({ st, clk }) {
    const rotas = this._rotasDaqui(st);
    const content = Object.entries(this.content()).filter(([, c]) => Number.isFinite(c?.x));
    const ocultos = content.filter(([, c]) => !c.shown);
    const list = st.paths.map((p, i) => {
      const ds = dias(p);
      return line({ x: 'vj-rota', v: p.id, big: !i, name: p.name, note: emDias(ds.length), title: 'Clique para ajustar', html: `<p>${esc([p.from, p.to].filter(Boolean).join(' até '))}</p>${resumir(ds).map((x) => `<p>${esc(x)}</p>`).join('')}` });
    });
    if (ocultos.length) list.push(line({ name: 'Arredores', note: plural(ocultos.length, 'escondido', 'escondidos'), html: ocultos.slice(0, 4).map(([, c]) => `<p>${esc(c.name)}${c.sinal ? ` · sinal: ${esc(c.sinal)}` : ''}</p>`).join('') }));
    if (st.log.length) list.push(line({ name: 'Diário', html: st.log.slice(-2).reverse().map((l) => `<p>${esc(l.txt)}</p>`).join('') }));
    const mode = transport(travelMods(this.heroes()), st.transport);
    const cofre = this._cofre();
    const itens = [
      { x: 'vj-chamar', label: 'CHAMAR GRUPO', small: rotas.length > 1 ? plural(rotas.length, 'caminho', 'caminhos') : '', off: !rotas.length, dim: !rotas.length },
      { x: 'vj-modo', v: 'rota', label: 'NOVO CAMINHO' },
      { x: 'vj-modo', v: 'esconder', label: 'ESCONDER ALGO' },
      { label: 'MAPA E NÉVOA', subs: [
        { x: 'vj-modo', v: 'abrir', label: 'ABRIR NÉVOA', small: 'clicando', text: 'Cada clique no mapa abre um pedaço.', button: 'ABRIR' },
        { x: 'vj-modo', v: 'cobrir', label: 'COBRIR NÉVOA', small: 'clicando', text: 'Cada clique no mapa cobre um pedaço.', button: 'COBRIR' },
        { x: 'vj-tudo', v: 'abrir', label: 'ABRIR TUDO', text: 'O mapa inteiro aparece para os jogadores.', button: 'ABRIR' },
        { x: 'vj-tudo', v: 'cobrir', label: 'COBRIR TUDO', text: 'O mapa inteiro fica coberto.', button: 'COBRIR' },
        { x: 'vj-modo', v: 'mover', label: 'MOVER O GRUPO', text: 'O próximo clique põe o grupo ali.', button: 'MOVER' },
        { x: 'vj-imagem', v: 'trocar', label: 'TROCAR A IMAGEM', text: 'Caminhos, lugares e névoa continuam.', button: 'ESCOLHER' },
        { x: 'vj-modo', v: 'mapas', label: 'OUTRO MAPA', text: 'Este fica guardado como está.', button: 'ABRIR' },
        { x: 'asplayer', label: 'VER COMO JOGADOR', button: 'VER' }] },
      ...this._lugaresPerto(st),
      { label: 'ENCONTROS', small: cofre.guardados.length ? `${cofre.guardados.length}` : '', subs: [
        { x: 'vj-escrever', label: 'ESCREVER UM', text: 'Seu encontro entra no sorteio.', button: 'ESCREVER' },
        { x: 'battle', label: 'CENAS DE BATALHA', text: 'O fundo de cada terreno, de dia e de noite.', button: 'ABRIR' },
        { x: 'pools', label: 'CRIATURAS', text: 'Quem aparece em cada terreno.', button: 'ABRIR' },
        { x: 'themes', label: 'TEMAS DE CRIATURAS', button: 'ABRIR' },
        ...this._livro().filter((e) => e.em).sort((a, b) => cofre.guardados.includes(b.id) - cofre.guardados.includes(a.id)).map((e) => {
          const on = cofre.guardados.includes(e.id);
          return { x: 'vj-guardar', v: e.id, label: e.nome, small: on ? 'guardado' : e.tipo === 'descoberta' ? 'descoberta' : TAMANHOS[e.tam][0], on, text: e.cena, button: on ? 'SOLTAR' : 'GUARDAR' };
        })] },
      { label: 'DESLOCAMENTO', small: mode.current.label, subs: mode.choices.map((v) => ({ x: 'lq-transport', v: v.id, label: v.label, small: `×${v.mult}`, on: v.id === mode.current.id, text: v.mult > 1 ? `Anda ${v.mult} marcas por dia.` : 'Uma marca por dia.', button: 'USAR' })) },
    ];
    return { top: [`DIA ${clk.day}`, clk.label, canvas.scene.navName || canvas.scene.name], list, fan: { key: 'viagem:preparo', gm: true, items: itens } };
  },
  /** Lugares que o mestre pode abrir de onde o grupo está. */
  _lugaresPerto(st) {
    const p = this._posicao(st);
    const list = p ? Object.entries(this.content()).filter(([, c]) => Number.isFinite(c?.x) && c.type !== 'pista' && longe(c, p) <= RAIO.regiao) : [];
    return list.length ? [{ label: 'ENTRAR', subs: list.map(([k, c]) => ({ x: 'vj-entrar', v: k, label: c.name, small: c.shown ? '' : 'escondido', text: c.shown ? '' : 'Entrar mostra o lugar aos jogadores.', button: 'ENTRAR' })) }] : [];
  },
  _vistaParada({ clk, eu }) {
    return { top: [`DIA ${clk.day}`, clk.label, canvas.scene.navName || canvas.scene.name], fan: this._leque(eu, 'parada', 'Na estrada', [this._lembrar(eu)]) };
  },
  _leque: (hero, key, small, items) => {
    const list = items.filter(Boolean);
    return hero && list.length ? { key: `viagem:${key}`, hero, small, items: list } : null;
  },
  /** Criar um lugar novo com um Ponto de Fabula. */
  _lembrar: (eu) => (eu && fpOf(eu) > 0 ? { x: 'vj-modo', v: 'lugar', label: 'CRIAR LUGAR', small: '1 PF', title: 'Gasta 1 Ponto de Fabula e cria um lugar no mapa, se o mestre aceitar' } : null),
  _mestreGeral: (S) => [
    { label: 'JORNADA', subs: [
      ...S.heroes.map((h) => ({ x: 'vj-guia', v: h.id, label: h.name, small: h.id === S.t.guide ? 'é o guia' : 'guiar', on: h.id === S.t.guide, text: 'Decide e rola neste dia.', button: 'ESCOLHER' })),
      { x: 'vj-voltar', label: S.t.back ? 'RETOMAR O CAMINHO' : 'MEIA-VOLTA', text: 'O grupo muda de sentido na estrada.', button: 'VIRAR' },
      { x: 'asplayer', label: 'VER COMO JOGADOR', button: 'VER' }] },
    { x: 'vj-parar', label: 'ENCERRAR JORNADA', end: true },
  ],
  _carto({ t, gm }) {
    if (!t.roll.carto) return [];
    const list = this.heroes().filter((h) => (gm || h.isOwner) && buffs(h).some((b) => b.key === 'map'));
    return list.length ? [{ label: 'CARTOGRAFIA', subs: list.map((h) => ({ x: 'vj-carto', v: h.id, label: h.name, text: 'Refaz a rolagem do dia. O segundo resultado vale.', button: 'ROLAR DE NOVO' })) }] : [];
  },

  _etapa_escolha({ gm, live, st, t, eu }) {
    const rotas = this._rotasDaqui(st);
    const { conta, votaram, empate } = apurar(t.votes, this._votantes());
    const meu = t.votes.find((v) => v.u === game.user.id)?.p;
    const total = this._votantes().length;
    const itens = rotas.map(({ key, name, falta }) => ({ x: gm ? 'vj-partir' : 'vj-voto', v: key, label: name, small: conta[key] ? plural(conta[key], 'voto', 'votos') : emDias(falta), title: meu === key ? 'Clique de novo para retirar o voto' : '' }));
    const origem = rotas[0] && (rotas.some((r) => r.key !== r.path.id) ? 'NA ESTRADA' : rotas[0].back ? rotas[0].path.to : rotas[0].path.from);
    const sel = rotas.findIndex((r) => r.key === meu);
    return {
      top: [origem || 'PARTIDA', 'POR ONDE?', 'Uma votação por jornada'],
      say: empate ? ['EMPATE', gm ? 'VOCÊ' : 'O MESTRE', 'DECIDE'] : gm || live || meu ? ['VOTAÇÃO', `${votaram} DE ${total}`, 'JÁ VOTARAM'] : ['PARA ONDE?', 'VOTE'],
      fan: gm ? { key: 'viagem:escolha', gm: true, items: [...itens, { x: 'vj-parar', label: 'CANCELAR', end: true }] }
        : eu ? { key: 'viagem:voto', hero: eu, small: 'Seu voto', items: itens, quiet: sel < 0, ...(sel >= 0 ? { sel } : {}) } : null,
    };
  },
  _etapa_dia(S) {
    const { t, aqui, gm, eu, guia } = S;
    const mods = travelMods(this.heroes());
    const die = finalDie(aqui.die, mods);
    const rolar = { x: 'vj-rolar', label: gm ? `ROLAR POR ${nomeDe(guia)}` : 'ROLAR', small: `d${die}` };
    return {
      top: [`DIA ${t.n + 1}`, terreno(aqui.terrain), `Rumo a ${S.rumo}`],
      say: S.manda ? ['VOCÊ', 'É O GUIA', 'DE HOJE'] : [nomeDe(guia), 'É O GUIA', 'DE HOJE'],
      list: gm ? this._listaDoMestre(S, mods) : [],
      fan: gm ? { key: 'viagem:dia', gm: true, items: [rolar, ...this._mestreGeral(S)] } : S.manda ? this._leque(eu, 'dia', 'Guia do dia', [rolar]) : null,
    };
  },
  _listaDoMestre({ t, aqui }, mods) {
    const out = [line({ big: true, name: terreno(aqui.terrain), note: `ameaça ${ameaca(aqui.die)}`, html: `<p>Dado do dia <em>${finalDie(aqui.die, mods) === aqui.die ? `d${aqui.die}` : `d${aqui.die} → d${finalDie(aqui.die, mods)}`}</em></p>` })];
    const p = this._posicao();
    const perto = Object.values(this.content()).filter((c) => Number.isFinite(c?.x) && !c.shown && longe(c, p) <= RAIO.regiao + 60);
    if (perto.length) out.push(line({ name: 'Perto daqui', note: 'escondido', html: `<p>${esc(perto.map((c) => c.name).join(', '))}</p><p>Aparece se o grupo investigar.</p>` }));
    if (t.days.length) out.push(line({ name: 'Até agora', html: t.days.slice(-3).map((d) => `<p>Dia ${d.n} · ${esc(d.title)}</p>`).join('') }));
    if (mods.stepDown) out.push(line({ name: 'Viajante Experiente', html: `<p>${esc(mods.stepDown)} · o dado cai um passo</p>` }));
    if (mods.discoverBy) out.push(line({ name: 'Caçador de Tesouros', html: `<p>${esc(mods.discoverBy)} · descoberta de 1 a ${mods.discover}</p>` }));
    if (mods.cartography.length) out.push(line({ name: 'Cartografia', html: `<p>${esc(mods.cartography[0])} · pode rolar de novo</p>` }));
    return out;
  },
  _etapa_sorte(S) {
    const { t, gm, aqui, eu } = S;
    const perigo = t.roll.kind === 'perigo';
    const nome = perigo ? 'PERIGO' : t.roll.kind === 'descoberta' ? 'DESCOBERTA' : 'O DIA PASSOU';
    const top = [`DIA ${t.n}`, nome, `${terreno(aqui.terrain)} · d${t.roll.die} deu ${t.roll.total}`];
    if (!gm) return { scene: t.roll.kind || 'viagem', top, say: t.roll.kind ? [perigo ? 'ALGO VEM' : 'ALGO BOM', 'NO CAMINHO'] : null, fan: this._leque(eu, 'sorte', 'Cartografia', this._carto(S)) };
    if (!t.roll.kind) return { top };
    const crise = this._crise();
    return {
      scene: t.roll.kind, top, say: crise.length ? [crise.map(nomeDe).join(' E '), crise.length > 1 ? 'ESTÃO EM CRISE' : 'ESTÁ EM CRISE'] : null,
      fan: { key: 'viagem:sorte', gm: true, items: [
        { x: 'vj-usar', label: 'USAR ESTE', off: !this._cofre().tres.length }, { x: 'vj-outros', label: 'OUTROS TRÊS' }, { x: 'vj-narrar', label: 'EU NARRO' }, ...this._carto(S)] },
    };
  },
  _etapa_sugestao({ t, gm }) {
    const top = [`DIA ${t.n}`, 'ARREDORES', 'A névoa abriu'];
    if (!gm) return { top, say: ['O GRUPO', 'ENCONTROU', 'ALGO'] };
    return { top, fan: { key: 'viagem:sugestao', gm: true, items: [{ x: 'vj-usar', label: 'USAR ESTE' }, { x: 'vj-outros', label: 'OUTROS TRÊS' }, { x: 'vj-narrar', label: 'EU NARRO' }] } };
  },
  _etapa_cena(S) {
    const { t, gm, eu, aqui } = S;
    const s = t.scene;
    const perigo = s.tipo === 'perigo';
    const { count, bond } = ajuda(s);
    const lider = s.rolls.find((r) => r.papel === 'lider');
    const nota = s.res ? `<em>${s.res === 'passou' ? 'O GRUPO PASSOU' : 'O GRUPO FALHOU'}</em>` : '';
    const linha = !perigo ? '' : s.tam === 2
      ? `<div class="lq-rs"><span>Um teste por herói</span><em>${esc(nomeDoTeste(s.attrs))}</em><span>ND ${s.nd}</span></div>${clock(s.cheio, RELOGIO)}${nota ? `<div class="lq-rs">${nota}</div>` : ''}`
      : `<div class="lq-rs"><span>${s.tam === 3 ? 'Luta ou teste em grupo' : 'Teste em grupo'}</span><em>${esc(nomeDoTeste(s.attrs))}</em><span>ND ${s.nd}</span>${nota}</div>`;
    const grim = s.grim.length ? `<p class="vj-grim">Grimório Misterioso: ${esc(s.grim.join(', '))} pode fazer uma pergunta ao mestre.</p>` : '';
    const view = {
      scene: perigo ? 'perigo' : 'descoberta', top: [`DIA ${t.n}`, perigo ? 'PERIGO' : t.look === 2 ? 'ARREDORES' : 'DESCOBERTA', terreno(aqui.terrain)],
      center: cartao(perigo ? 'PERIGO NO CAMINHO' : 'NO CAMINHO', s.title, s.text, linha + grim),
    };
    if (gm) return { ...view, ...this._mestreNaCena(S, count, bond) };
    const rolou = s.rolls.some((r) => r.actor === eu?.id);
    const ideia = { x: 'vj-ideia', label: s.ideas.includes(eu?.id) ? 'IDEIA AVISADA' : 'TENHO OUTRA IDEIA', small: s.ideas.includes(eu?.id) ? 'o mestre viu' : 'avisa o mestre' };
    const itens = [];
    if (perigo && !s.res && s.tam === 2 && !rolou) itens.push({ x: 'vj-tentar', label: 'TENTAR', small: nomeDoTeste(s.attrs) });
    if (perigo && !s.res && s.tam !== 2 && !lider) {
      if (s.lead === eu?.id) itens.push({ x: 'vj-lider', label: 'ROLAR', small: count ? `+${count + bond} dos apoios` : nomeDoTeste(s.attrs) });
      else itens.push(...(s.lead ? [{ x: 'vj-apoiar', label: 'APOIAR', small: rolou ? 'já rolou' : nomeDe(game.actors.get(s.lead)), off: rolou, dim: rolou }] : []), { x: 'vj-liderar', label: 'EU LIDERO', small: nomeDoTeste(s.attrs) });
    }
    if (!s.res) itens.push(ideia);
    view.fan = this._leque(eu, `cena:${s.uid}`, 'O que você faz?', itens);
    return view;
  },
  _mestreNaCena(S, count, bond) {
    const { t, heroes } = S;
    const s = t.scene;
    const perigo = s.tipo === 'perigo';
    const c = this._consequencia();
    const custo = [c.dano && `${c.dano} de dano`, c.e?.falha?.status && HAZARD_STATUS[c.e.falha.status], c.e?.falha?.pi && `−${c.e.falha.pi} PI`].filter(Boolean).join(' e ');
    const ganho = [c.z && `${c.z} z`, c.pi && `+${c.pi} PI`].filter(Boolean).join(' e ');
    const list = [];
    if (c.e?.nota) list.push(line({ big: true, name: 'Só para você', html: `<p>${esc(c.e.nota)}</p>` }));
    if (perigo) list.push(line({ name: 'Se falhar', html: `<p>${esc(custo || 'Você decide a consequência.')}</p>` }));
    else list.push(line({ name: 'Prêmio', html: `<p>${esc(ganho || 'Você decide o que o grupo ganha.')}</p>` }));
    for (const r of s.rolls) list.push(line({ name: heroes.find((h) => h.id === r.actor)?.name ?? '', note: { lider: 'líder', apoio: 'apoio', relogio: 'tentou' }[r.papel], html: `<p>${r.total} · ${r.ok ? 'passou' : 'falhou'}</p>` }));
    if (count && !s.res) list.push(line({ name: 'Apoios', html: `<p>+${count}${bond ? ` e Laço +${bond}` : ''} para o líder</p>` }));
    if (s.ideas.length) list.push(line({ on: true, name: 'Outra ideia', html: `<p>${esc(s.ideas.map((x) => nomeDe(heroes.find((h) => h.id === x))).join(', '))}</p>` }));
    if (this.ajustando) {
      const mais = perigo ? hazardItems(c.te, heroes).filter((x) => x.label !== 'PEDIR TESTE') : rewardItems(c.te, heroes, this._teTables ?? []).filter((x) => x.x !== 'te-rest');
      return { list, fan: { key: `ajuste:${s.uid}`, gm: true, items: [...mais, { x: 'vj-ajustar', label: 'VOLTAR', end: true }] } };
    }
    const itens = [];
    if (!perigo) itens.push({ x: 'vj-concluir', v: 'premiar', label: ganho ? 'ENTREGAR' : 'SEGUIR', small: ganho }, ...(ganho ? [{ x: 'vj-concluir', v: '', label: 'SEGUIR SEM PRÊMIO' }] : []));
    else if (s.res === 'falhou') itens.push(...(custo ? [{ x: 'vj-concluir', v: 'cobrar', label: 'COBRAR', small: custo }] : []), { x: 'vj-concluir', v: '', label: 'SEM CONSEQUÊNCIA' });
    else if (s.res === 'passou') itens.push({ x: 'vj-concluir', v: '', label: 'SEGUIR VIAGEM' }, { x: 'vj-resultado', v: 'falhou', label: 'MUDAR PARA FALHA' });
    else {
      const luta = { x: 'vj-lutar', label: 'PREPARAR COMBATE' };
      if (s.tam === 3) itens.push(luta);
      itens.push({ x: 'vj-resultado', v: 'passou', label: 'DEU CERTO' }, { x: 'vj-resultado', v: 'falhou', label: 'DEU ERRADO' });
      if (s.tam === 2) itens.push({ label: 'RELÓGIO', small: `${s.cheio} de ${RELOGIO}`, subs: [{ x: 'vj-encher', v: 1, label: 'AVANÇAR', button: 'AVANÇAR' }, { x: 'vj-encher', v: -1, label: 'VOLTAR UMA', button: 'VOLTAR' }] });
      const iguais = (a) => a.split('+').sort().join() === [...s.attrs].sort().join();
      itens.push(
        { label: 'DIFICULDADE', small: `ND ${s.nd}`, hot: Math.max(0, [7, 10, 13, 16].indexOf(s.nd)), subs: [7, 10, 13, 16].map((n) => ({ x: 'vj-nd', v: n, label: `ND ${n}`, on: n === s.nd, button: 'USAR' })) },
        { label: 'ATRIBUTOS', small: nomeDoTeste(s.attrs), hot: Math.max(0, TESTES.findIndex(iguais)), subs: TESTES.map((a) => ({ x: 'vj-atributos', v: a, label: nomeDoTeste(a.split('+')), on: iguais(a), button: 'USAR' })) });
      if (s.tam !== 3) itens.push(luta);
    }
    itens.push({ x: 'vj-ajustar', label: perigo ? 'OUTRA CONSEQUÊNCIA' : 'OUTRO PRÊMIO' });
    return { list, fan: { key: `cena:${s.uid}:${s.res}`, gm: true, items: itens } };
  },
  _etapa_noite(S) {
    const { t, gm, aqui, eu, guia, falta } = S;
    // só fica aqui no último dia quem ainda pode refazer a rolagem
    const itens = !falta ? [{ x: 'vj-seguir', label: 'CHEGAR', small: S.rumo }] : [
      { x: 'vj-seguir', label: 'SEGUIR', small: `${falta === 1 ? 'falta' : 'faltam'} ${emDias(falta)}` },
      { x: 'vj-investigar', label: 'INVESTIGAR', small: 'gasta 1 dia', title: 'Abre a névoa em volta e mostra o que há por perto' },
      { x: 'vj-acampar', label: 'ACAMPAR' },
      ...(t.talk ? [] : [{ x: 'vj-conversar', label: 'CONVERSA', title: 'Um herói puxa assunto na estrada' }]),
    ];
    return {
      top: [`DIA ${t.n}`, 'FIM DO DIA', terreno(aqui.terrain)],
      ...(t.talk ? {} : { say: S.manda ? ['VOCÊ', 'É O GUIA', 'E DECIDE'] : [nomeDe(guia), 'É O GUIA', 'E DECIDE'] }),
      ...(t.talk ? { center: cartao('AO REDOR DO FOGO', 'Conversa de estrada', t.talk) } : {}),
      list: gm ? this._listaDoMestre(S, travelMods(this.heroes())) : [],
      fan: gm ? { key: 'viagem:noite', gm: true, items: [...itens, ...this._carto(S), ...this._lugaresPerto(S.st), ...this._mestreGeral(S)] }
        : this._leque(eu, 'noite', S.manda ? 'Guia do dia' : 'Na estrada', [...(S.manda ? itens : []), ...this._carto(S), this._lembrar(eu)]),
    };
  },
  _etapa_achado(S) {
    const { t, gm, eu, falta } = S;
    const pista = t.found.tipo === 'pista';
    const itens = [...(pista ? [] : [{ x: 'vj-visitar', label: 'VISITAR' }]), { x: 'vj-seguir', label: 'SEGUIR', small: `${falta === 1 ? 'falta' : 'faltam'} ${emDias(falta)}` }, { x: 'vj-acampar', label: 'ACAMPAR' }];
    return {
      top: [`DIA ${t.n}`, 'ARREDORES', 'A névoa abriu'],
      center: cartao(pista ? 'UMA PISTA NOS ARREDORES' : 'UM LUGAR NOS ARREDORES', t.found.name, t.found.text || (pista ? '' : 'Um lugar novo no mapa.')),
      fan: gm ? { key: 'viagem:achado', gm: true, items: [...itens, ...this._mestreGeral(S)] } : S.manda ? this._leque(eu, 'achado', 'Guia do dia', itens) : null,
    };
  },
  _etapa_chegada({ t, gm }) {
    return {
      scene: 'chegada', top: [`DIA ${t.n}`, 'CHEGADA', t.found.name], center: cartao('FIM DA JORNADA', t.found.name || 'O destino', resumo(t.days)),
      fan: gm ? { key: 'viagem:chegada', gm: true, items: [
        ...(t.found.k ? [{ x: 'vj-visitar', label: 'ENTRAR' }] : []), { x: 'vj-parar', label: 'ENCERRAR JORNADA' }, { x: 'vj-modo', v: 'esconder', label: 'ESCONDER ALGO' }] } : null,
    };
  },

  /* ------------------------------------------------------------------ mapa */
  /** Mostra ou guarda o mapa desta tela. combate: a luta acontece nesta mesma cena. */
  _desenhaMapa(combate) {
    if (!Mapa.root) return;
    if (this.modo?.t === 'mapas' && game.user.isGM && !streamOn()) {
      return Mapa.mostra({ id: 'mapas', img: '', open: [], semNevoa: true, mestre: true, escuro: 0.72, quadro: this._quadroDosMapas() });
    }
    if (!this.isMap() || combate) return Mapa.esconder();
    const st = this.state();
    const t = st.trip;
    const { gm, live } = this._papel();
    const naCena = t?.stage === 'cena' && !this.event;
    const cartas = gm && t && (t.stage === 'sugestao' || (t.stage === 'sorte' && t.roll.kind)) && !this.event;
    const lugar = TERRAINS[this._aqui(st)?.terrain] ? this._aqui(st).terrain : 'estrada';
    const arena = naCena ? fromUuidSync(Encounters.battleScene(lugar, this.clock().per >= 2) || 'x') : null;
    const grupo = this._posicao(st);
    const chegou = t?.stage === 'chegada';
    Mapa.mostra({
      id: canvas.scene.id, img: this._imagemDe(canvas.scene), open: st.open, mestre: gm, live,
      mira: !!this.modo, rotas: this._rotasNoMapa(st, gm), placas: naCena || cartas || st.dg || this.event || chegou || t?.stage === 'achado' || t?.talk ? [] : this._placasDoMapa(st, gm), grupo,
      dado: cartas ? null : this._dadoDoDia(st, grupo), quadro: cartas ? this._tresCartas() : chegou && !this.event ? this._quadroDaChegada(t) : '',
      cena: arena ? sceneImage(arena) : '', escuro: cartas ? 0.68 : naCena ? (arena ? 0.2 : 0.5) : st.dg ? 0.6 : this.event ? 0.45 : chegou ? 0.3 : 0,
      foco: grupo, focoId: `${canvas.scene.id}|${grupo?.x}|${grupo?.y}`,
    });
  },
  _rotasNoMapa(st, gm) {
    const t = st.trip;
    const marcas = (legs, back, estado = () => '') => legs.map((l, i) => ({ i: l.i, n: back ? legs.length - i : i + 1, estado: estado(i) }));
    const rotas = t?.path
      ? st.paths.filter((p) => p.id === t.path).map((p) => {
        const at = t.leg ? t.legs[t.leg - 1].i : 0;
        const fim = t.legs.at(-1)?.i ?? 0;
        const agora = t.stage === 'dia' ? (t.back ? t.leg - 1 : t.leg) : t.leg - 1;
        return { pts: p.pts, on: true, feito: t.back ? [at, fim] : [0, at], dias: marcas(t.legs, t.back, (i) => (i === agora ? 'agora' : (t.back ? i >= t.leg : i < t.leg) ? 'ok' : '')) };
      })
      : this._saidasNoMapa(st, gm).map(({ key, pts, de, legs, back }) => ({ pts, on: t?.votes.some((v) => v.u === game.user.id && v.p === key), dias: marcas(legs, back).map((d) => ({ ...d, i: d.i - de })) }));
    const m = this.modo;
    if (m?.t === 'rota' && m.pts.length) rotas.push({ pts: m.pts, on: true, rascunho: true, dias: m.pts.flatMap((p, i) => (p.d ? [i] : [])).map((i, n) => ({ i, n: n + 1 })) });
    return rotas;
  },
  /** Antes da partida: cada saída com o pedaço de estrada dela. Sem votação aberta, o mestre vê todos os caminhos inteiros. */
  _saidasNoMapa(st, gm) {
    if (!st.trip) return gm ? st.paths.map((path) => ({ key: path.id, name: path.name, path, pts: path.pts, de: 0, legs: dias(path), back: false })) : [];
    return this._rotasDaqui(st).map((r) => {
      const at = r.leg ? r.legs[r.leg - 1].i : 0;
      return r.back ? { ...r, pts: r.path.pts.slice(0, at + 1), de: 0, legs: r.legs.slice(0, r.leg) } : { ...r, pts: r.path.pts.slice(at), de: at, legs: r.legs.slice(r.leg) };
    });
  },
  _placasDoMapa(st, gm) {
    const t = st.trip;
    const out = [];
    const ja = [];
    const livre = (p) => !ja.some((q) => longe(p, q) < 40);
    if (gm) {
      for (const [k, c] of Object.entries(this.content())) {
        if (!Number.isFinite(c?.x)) continue;
        out.push({ id: k, x: c.x, y: c.y, t: c.name, s: c.shown ? (c.done ? 'concluído' : '') : c.sinal ? `escondido · ${c.sinal}` : 'escondido', cls: c.shown ? 'lu' : 'es', pino: true, x_: 'vj-lugar', v: k, dica: 'Clique para ajustar' });
        ja.push(c);
      }
    } else {
      for (const p of st.places) { out.push({ id: p.k, x: p.x, y: p.y, t: p.name, cls: 'lu', pino: true }); ja.push(p); }
      for (const s of st.signs) out.push({ id: `s-${s.k}`, x: s.x, y: s.y, t: s.t, s: 'algo nos arredores', cls: 'es', pino: true });
    }
    const rotas = t?.path ? st.paths.filter((p) => p.id === t.path).map((path) => ({ path })) : this._saidasNoMapa(st, gm);
    for (const { path: p, key, name, pts, legs: ds } of rotas) {
      for (const [nome, q] of [[p.from, p.pts[0]], [p.to, p.pts.at(-1)]]) {
        if (!nome || !livre(q)) continue;
        out.push({ id: `${p.id}-${nome}`, x: q.x, y: q.y, t: nome, cls: 'lu' });
        ja.push(q);
      }
      if (t?.path) continue;
      const meu = t?.votes.some((v) => v.u === game.user.id && v.p === key);
      // um lugar por trecho possível: o mapa escolhe o que menos cobre as outras placas
      const onde = pts.slice(1).map((q, i) => ({ x: (q.x + pts[i].x) / 2, y: (q.y + pts[i].y) / 2 }));
      out.push({ id: `rota-${key}`, onde: onde.sort((a, b) => longe(a, meioDe(pts)) - longe(b, meioDe(pts))), t: name, s: `${emDias(ds.length)} · ${ameacas(ds)}`, cls: meu ? 'on' : '', x_: t ? (gm ? 'vj-partir' : 'vj-voto') : 'vj-rota', v: key });
    }
    return out;
  },
  _dadoDoDia(st, p) {
    const t = st.trip;
    if (!p || !t || this.event) return null;
    if (t.stage === 'dia') return { p, n: '?', id: '', t: '6 OU MAIS: PERIGO', s: travelMods(this.heroes()).discover > 1 ? `1 a ${travelMods(this.heroes()).discover}: descoberta` : '1: descoberta' };
    if (!t.roll.id || !['sorte', 'noite'].includes(t.stage) || t.talk) return null;
    return { p, n: t.roll.total, id: t.roll.id, t: { perigo: 'PERIGO', descoberta: 'DESCOBERTA' }[t.roll.kind] ?? 'DIA CALMO', s: `d${t.roll.die} · ${t.roll.by}` };
  },
  _tresCartas() {
    const livro = this._livro();
    const te = this.heroes();
    const crise = this._crise();
    const list = this._cofre().tres.map((k) => livro.find((e) => e.id === k)).filter(Boolean);
    return `<div class="vj-cartas">${list.map((e, i) => {
      const perigo = e.tipo === 'perigo';
      const saida = !perigo ? '' : e.tam === 2 ? `Relógio de ${RELOGIO}, ${nomeDoTeste(e.teste)}` : `${e.tam === 3 ? 'Lutar, ou teste' : 'Teste em grupo'} ${nomeDoTeste(e.teste)}`;
      const dl = perigo ? [['SAÍDA', saida], ['FALHA', this._textoDaFalha(e, te)], ...(e.tam === 3 && crise.length ? [['AVISO', `${crise.map(nomeDe).join(' e ')} em crise`]] : [])] : [['PRÊMIO', this._textoDoPremio(e, te)]];
      return `<div class="vj-ct${i === (this.escolhido ?? 0) ? ' on' : ''}" data-x="vj-carta" data-v="${i}" role="button" tabindex="0"><small>${perigo ? TAMANHOS[e.tam].join(' · ') : 'DESCOBERTA'}</small><h4>${esc(e.nome)}</h4><p>${esc(e.cena)}</p><dl>${dl.filter(([, v]) => v).map(([a, v]) => `<dt>${a}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>`;
    }).join('')}</div>`;
  },
  _quadroDaChegada(t) {
    return `<div class="vj-dias">${t.days.slice(-4).map((d) => `<div class="${d.kind === 'perigo' ? 'pe' : d.kind === 'calmo' ? '' : 'de'}"><b>DIA ${d.n}${d.look ? ' · ARREDORES' : d.kind === 'perigo' ? ' · PERIGO' : d.kind === 'descoberta' ? ' · DESCOBERTA' : ''}</b><span>${esc(d.title)}. ${esc(d.text)}</span></div>`).join('')}</div>`;
  },
  _quadroDosMapas() {
    const cena = canvas.scene;
    const daCena = cena && !this.isMap() ? sceneImage(cena) : '';
    const antes = this._mapasDaMesa();
    const [ultimo, ...resto] = antes;
    const foto = (src) => (src && !/\.(webm|mp4|m4v|ogv|mov)$/i.test(src) ? ` style="background-image:url('${esc(encodeURI(decodeURI(route(src))))}')"` : '');
    const mais = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/></svg>';
    const peça = (cls, x, v, src, nome, texto) => `<figure class="vj-ct ${cls}" data-x="${x}" data-v="${esc(v)}" role="button" tabindex="0"><i${foto(src)}>${src ? '' : mais}</i><h4>${esc(nome)}</h4>${texto ? `<p>${esc(texto)}</p>` : ''}</figure>`;
    const novo = peça(ultimo ? '' : 'on', 'vj-imagem', 'novo', '', 'Imagem nova', ultimo ? '' : 'Escolha um mapa dos seus arquivos.');
    const grande = ultimo ? peça('on', 'vj-ir', ultimo.id, this._imagemDe(ultimo), ultimo.navName || ultimo.name, 'Volta com a névoa, os caminhos e os lugares.') : novo;
    const lado = [ultimo && novo, daCena && peça('', 'vj-usar-cena', '', daCena, 'Usar a cena aberta', ''), ...resto.map((s) => peça('', 'vj-ir', s.id, this._imagemDe(s), s.navName || s.name, ''))].filter(Boolean);
    return `<div class="vj-mapas"><div class="g">${grande}</div><div class="l">${lado.slice(0, 2).join('')}</div></div>`;
  },
};

const meioDe = (pts) => ({ x: (pts[0].x + pts.at(-1).x) / 2, y: (pts[0].y + pts.at(-1).y) / 2 });
/** "Dias 1 e 2 · Bosque · média · d10", juntando os dias iguais. */
function resumir(ds) {
  const out = [];
  ds.forEach((d, i) => {
    const last = out.at(-1);
    if (last && last.die === d.die && last.terrain === d.terrain) last.ate = i + 1;
    else out.push({ ...d, de: i + 1, ate: i + 1 });
  });
  return out.slice(0, 4).map((d) => `${d.de === d.ate ? `Dia ${d.de}` : `Dias ${d.de} ${d.ate === d.de + 1 ? 'e' : 'a'} ${d.ate}`} · ${terreno(d.terrain)} · d${d.die}`);
}
