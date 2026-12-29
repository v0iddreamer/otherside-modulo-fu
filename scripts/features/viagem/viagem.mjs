/**
 * A jornada: o que acontece em cada dia de viagem. Peça de Explore (explore.mjs), que guarda o estado do mapa.
 *
 * Estado público em flags.explore da cena do mapa (todos leem, só o mestre responsável grava):
 *   mapa   a imagem anexada            open   aberturas da névoa [x, y, raio]
 *   paths  os caminhos desenhados      places e signs: lugares e sinais que os jogadores já veem
 *   pos    onde o grupo está           trip   a jornada em andamento (nova(), abaixo)
 * O que está escondido, os três encontros sorteados e a pilha ficam no diário do mapa, que só o mestre recebe.
 *
 * Todo pedido passa por _pede: vai ao mestre responsável, entra numa fila e uma coisa acontece por vez.
 * Etapas: escolha → dia → (sorte → cena) → noite → … → chegada. Investigar passa por achado ou sugestao.
 */
import { MODULE_ID, esc, streamOn, streamUserId } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { inCrisis, hazardDamage, partyLevel } from '../../rules/table.mjs';
import { rewardGuide, gainIP, fpOf, HAZARD_STATUS } from '../../fu.mjs';
import { enterScene } from '../../scenes.mjs';
import { sceneImage } from '../../battle-bg.mjs';
import { TERRAINS, THREAT, finalDie, travelMods, transport, slug } from '../../explore-travel.mjs';
import { ingredients, buffs } from '../interlude/camp.mjs';
import { TravelEvents } from '../travel-events/travel-events.mjs';
import { Janela } from '../leque/janela.mjs';
import { Mapa } from './mapa.mjs';
import { ENCONTROS, ACHADOS, CONVERSAS } from './encontros.mjs';
import { MESA, RAIO, RELOGIO, LARGURA, saidas, apurar, proximoGuia, sortear, gastar, encher, abrir, cobrir, faixa, trecho, etapa, posicao, faltam, resumo, converter } from './regras.mjs';
import { rolar, lerTeste } from './teste.mjs';
import { caminho, escreverEncontro } from './preparo.mjs';

const HORA = 3600;
const DIA = 24 * HORA;
/** O dia de viagem começa de manhã e para no fim da tarde, a tempo de acampar. */
const PARADA = 11 * HORA;
const PERTO = 70;
const longe = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const id = () => foundry.utils.randomID(8);
const BOTAS = ['botas-de-vagante', 'wayfarer-boots', 'wayfarers-boots', 'wayfarer-s-boots', 'wanderer-boots', 'wanderer-s-boots', 'wanderers-boots'];
const usaBotas = (a) => (a.items ?? []).some((i) => [slug(i.system?.fuid), slug(i.name)].some((s) => BOTAS.includes(s)) && Object.values(a.system?.equipped ?? {}).includes(i.id));

const nova = () => ({
  id: id(), stage: 'escolha', path: '', back: false, leg: 0, legs: [], mult: 1, n: 0, look: 0, guide: '', votes: [],
  roll: { id: '', die: 0, base: 0, total: 0, kind: '', by: '', carto: false, notes: [] },
  scene: { uid: '', id: '', title: '', text: '', tam: 0, tipo: '', attrs: [], nd: 10, cheio: 0, lead: '', rolls: [], ideas: [], res: '', grim: [] },
  found: { k: '', name: '', text: '', tipo: '' }, talk: '', days: [],
});

export const jornada = {
  /** Só nesta tela do mestre: ferramenta aberta no mapa. { t: 'rota' | 'esconder' | 'abrir' | 'cobrir' | 'mover' | 'mapas' } */
  modo: null,
  /** Consequências da cena, já preenchidas para o mestre confirmar. */
  cena: null,
  _fila: Promise.resolve(),

  _iniciarViagem(host) {
    Mapa.init(host, { toque: (p, ev) => this._toque(p, ev), clique: (ev) => this._onClick(ev) });
    Mapa.aoMedir = () => this.refresh();
    Bus.on('vj', (msg) => {
      if (this._respondo(msg.s)) this._recebe(msg);
    });
    Bus.on('vj-espera', (msg) => {
      if (msg.u === game.user.id) ui.notifications.info('O mestre está em outra cena. Seu pedido ficou guardado e vale assim que ele voltar ao mapa.');
    });
    Hooks.on('canvasReady', () => this._soltar());
    Hooks.on('createChatMessage', (msg) => {
      const r = game.user.isGM ? lerTeste(msg) : null;
      const s = r && this._cenaDoTeste(r.id);
      if (s && this._respondo(s)) this._recebe({ op: 'teste', u: msg.author?.id ?? game.user.id, v: r, s });
    });
  },

  /* ------------------------------------------------------------------ mestre em outra cena */
  /** O mestre que cuida do mapa s: o responsável, se estiver nele; outro mestre que esteja; ou o responsável, que guarda o pedido. */
  _respondo(s) {
    const nele = (u) => (u.id === game.user.id ? canvas?.scene?.id : u.viewedScene) === s;
    const ativo = game.users.activeGM;
    if (!ativo || nele(ativo)) return isActiveGM();
    const outro = game.users.filter((u) => u.active && u.isGM && nele(u)).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    return (outro ?? ativo).id === game.user.id;
  },
  /** O mapa cuja cena de viagem espera este teste. */
  _cenaDoTeste(uid) {
    const e = (x) => x?.flags?.[MODULE_ID]?.explore?.trip?.scene?.uid === uid;
    return (e(canvas?.scene) ? canvas.scene : game.scenes?.find?.(e))?.id ?? null;
  },
  /** Guarda o pedido até o mestre abrir o mapa. Pedir a mesma coisa de novo troca o anterior; os testes ficam todos. */
  _reter(msg) {
    const lista = (this._espera ??= new Map()).get(msg.s) ?? [];
    const mesma = (m) => msg.op !== 'teste' && m.op === msg.op && m.u === msg.u && (msg.op === 'votar' || JSON.stringify(m.v) === JSON.stringify(msg.v));
    this._espera.set(msg.s, [...lista.filter((m) => !mesma(m)), msg]);
    if (msg.u !== game.user.id) Bus.emit('vj-espera', { u: msg.u });
    const quem = game.users.get(msg.u)?.name ?? 'Um jogador';
    const mapa = game.scenes?.get?.(msg.s)?.name ?? 'mapa da viagem';
    ui.notifications.warn(`Viagem: ${quem} respondeu em ${mapa}. Ficou guardado: volte a essa cena para a jornada seguir.`);
  },
  _soltar() {
    const s = canvas?.scene?.id;
    const lista = this._espera?.get(s);
    if (!lista) return;
    this._espera.delete(s);
    for (const m of lista) this._recebe(m);
  },

  /* ------------------------------------------------------------------ pedidos */
  /** Qualquer tela pede; só o mestre responsável faz. */
  _pede(op, v = null) {
    const msg = { op, v, u: game.user.id, s: canvas.scene.id };
    if (game.user.isGM && this._respondo(msg.s)) return this._recebe(msg);
    if (streamOn()) return Promise.resolve();
    if (!game.users.activeGM) ui.notifications.warn('Nenhum mestre conectado: a viagem espera por um.');
    else Bus.emit('vj', msg);
    return Promise.resolve();
  },
  _recebe(msg) {
    const fora = () => !!msg.s && msg.s !== canvas?.scene?.id;
    if (fora()) return Promise.resolve(this._reter(msg));
    // o pedido de lugar novo espera o mestre responder: não pode segurar a fila
    if (msg.op === 'lugar') return this._lugarNovo(msg).catch((err) => fail('viagem: lugar novo', err));
    // o mestre pode trocar de cena enquanto o pedido espera na fila
    const run = this._fila.then(() => (fora() ? this._reter(msg) : this._faz(msg)));
    this._fila = run.catch((err) => {
      fail(`viagem: ${msg.op}`, err);
      ui.notifications.error(`Viagem · ${err.message}`);
    });
    return this._fila;
  },
  _dono(u, actorId) {
    const user = game.users.get(u);
    const actor = game.actors.get(actorId);
    return !!user && !!actor && (user.isGM || !!actor.testUserPermission?.(user, 'OWNER'));
  },
  _votantes() {
    const sid = streamUserId();
    return game.users.filter((u) => u.active && !u.isGM && u.id !== sid).map((u) => u.id);
  },
  async _faz({ op, v, u }) {
    const { trip: t } = this.state();
    const gm = !!game.users.get(u)?.isGM || u === game.user.id;
    if (op === 'chamar') return gm && !t ? this._chamar() : null;
    if (!t) return;
    const guia = gm || (MESA.quemDecide === 'todos' ? this._votantes().includes(u) : this._dono(u, t.guide));
    const parada = ['noite', 'achado'].includes(t.stage);
    switch (op) {
      case 'votar': return t.stage === 'escolha' && this._votantes().includes(u) ? this._votar(t, u, v) : null;
      case 'partir': return gm && t.stage === 'escolha' ? this._partir(t, v) : null;
      case 'rolar': return guia && t.stage === 'dia' ? this._rolar(t) : null;
      case 'investigar': return guia && t.stage === 'noite' && faltam(t.legs, t.leg, t.back) ? this._rolar({ ...t, look: 1 }) : null;
      case 'seguir': return guia && parada ? this._seguir(t) : null;
      case 'acampar': return guia && parada ? this._acampar() : null;
      case 'conversar': return guia && parada && !t.talk ? this._conversar(t) : null;
      case 'visitar': return guia && t.found.k ? this._visitar(t.found.k) : null;
      case 'carto': return t.roll.carto && ['sorte', 'noite'].includes(t.stage) && this._dono(u, v) ? this._denovo(t, v) : null;
      case 'liderar': return t.stage === 'cena' && this._dono(u, v) && !t.scene.rolls.some((r) => r.papel === 'lider') ? this._naCena(t, { lead: v }) : null;
      case 'ideia': return t.stage === 'cena' && this._dono(u, v) ? this._naCena(t, { ideas: t.scene.ideas.includes(v) ? t.scene.ideas.filter((x) => x !== v) : [...t.scene.ideas, v] }) : null;
      case 'teste': return t.stage === 'cena' && v.id === t.scene.uid ? this._contar(t, v) : null;
      default: return gm ? this._mestre(op, v, t) : null;
    }
  },
  /** Decisões que são só do mestre. */
  async _mestre(op, v, t) {
    const parada = ['dia', 'noite', 'achado'].includes(t.stage);
    switch (op) {
      case 'guia': return this._trip(t, { guide: v });
      case 'voltar': return parada ? this._virar(t) : null;
      case 'parar': return this._encerrar(t);
      case 'outros': return t.stage === 'sorte' ? this._sortear(t, true) : t.stage === 'sugestao' ? this._sugerir(t, true) : null;
      case 'usar': return ['sorte', 'sugestao'].includes(t.stage) ? this._usar(t, v) : null;
      case 'narrar': return ['sorte', 'sugestao'].includes(t.stage) ? this._usar(t, '') : null;
      case 'nd': return t.stage === 'cena' ? this._naCena(t, { nd: Number(v) || 10 }) : null;
      case 'atributos': return t.stage === 'cena' ? this._naCena(t, { attrs: String(v).split('+') }) : null;
      case 'encher': return t.stage === 'cena' ? this._relogio(t, Number(v)) : null;
      case 'resultado': return t.stage === 'cena' ? this._naCena(t, { res: v }) : null;
      case 'concluir': return t.stage === 'cena' ? this._concluir(t, v) : null;
      default:
    }
  },
  _trip(t, patch, resto = {}) {
    return this.save({ trip: { ...t, ...patch }, ...resto });
  },

  /* ------------------------------------------------------------------ partida */
  /** Caminhos que passam por onde o grupo está: seguir em frente ou voltar, mesmo que ele tenha parado no meio. */
  _rotasDaqui(st = this.state(), mult = 1) {
    return st.paths.flatMap((p) => saidas(p, st.pos, PERTO, mult)).map((r) => ({ ...r, name: r.key === r.path.id ? r.path.name : `Voltar a ${r.path.from || 'onde saíram'}` }));
  },
  async _chamar() {
    const st = this.state();
    const rotas = this._rotasDaqui(st);
    if (!rotas.length) return ui.notifications.info('Desenhe um caminho que saia de onde o grupo está.');
    const t = nova();
    const open = abrir(st.open, rotas.flatMap(({ path }) => [path.pts[0], path.pts.at(-1)].map((p) => [p.x, p.y, RAIO.lugar])));
    await this.save({ trip: t, open, pos: st.pos ?? { x: rotas[0].path.pts[0].x, y: rotas[0].path.pts[0].y } });
    if (rotas.length === 1) await this._partir(this.state().trip, rotas[0].key);
  },
  async _votar(t, u, p) {
    const eram = t.votes.find((x) => x.u === u);
    const votes = t.votes.filter((x) => x.u !== u);
    if (eram?.p !== p && this._rotasDaqui().some((r) => r.key === p)) votes.push({ u, p });
    const { vence } = apurar(votes, this._votantes());
    if (vence) return this._partir({ ...t, votes }, vence);
    return this._trip(t, { votes });
  },
  async _partir(t, key) {
    const st = this.state();
    const { mult } = transport(travelMods(this.heroes()), st.transport).current;
    const r = this._rotasDaqui(st, mult).find((x) => x.key === key);
    if (!r) return;
    const rumo = r.back ? r.path.from : r.path.to;
    // quem parte depois de um dia inteiro de estrada sai na manhã seguinte
    if (this.elapsed() % DIA >= PARADA) await this._amanhece();
    await this._trip(t, { stage: 'dia', path: r.path.id, back: r.back, legs: r.legs, mult, leg: r.leg, guide: this._guiaSeguinte('') });
    await this._log(`Partida · ${r.path.name} rumo a ${rumo}`);
  },
  _guiaSeguinte(atual) {
    const heroes = this.heroes().filter((h) => !(h.system?.resources?.hp?.max > 0 && h.system.resources.hp.value <= 0));
    const votantes = this._votantes().map((u) => game.users.get(u));
    return proximoGuia(heroes.map((h) => h.id), atual, (h) => votantes.some((u) => game.actors.get(h)?.testUserPermission?.(u, 'OWNER'))) ?? '';
  },
  _caminho: (st, t) => st.paths.find((p) => p.id === t?.path) ?? null,
  /** O dia que vem: { de, para, die, terrain, leg }. */
  _etapa(st = this.state()) {
    const path = this._caminho(st, st.trip);
    return path && etapa(path, st.trip.legs, st.trip.leg, st.trip.back);
  },
  /** Terreno e ameaça de onde o grupo está: o dia que vem ou, parado, o que acabou. */
  _aqui(st = this.state()) {
    const t = st.trip;
    if (!t?.path) return null;
    const passou = t.legs[Math.max(0, t.leg - 1)] ?? t.legs[0];
    return t.stage === 'dia' ? this._etapa(st) ?? passou : t.back ? t.legs[Math.min(t.leg, t.legs.length - 1)] : passou;
  },
  _posicao(st = this.state()) {
    const path = this._caminho(st, st.trip);
    return path ? posicao(path, st.trip.legs, st.trip.leg) : st.pos;
  },

  /* ------------------------------------------------------------------ o dia */
  async _rolar(t) {
    const st = this.state();
    const path = this._caminho(st, t);
    if (!path) return this._encerrar(t);
    const olhar = t.look === 1;
    const passo = olhar ? { ...this._aqui(st), leg: t.leg } : etapa(path, t.legs, t.leg, t.back);
    if (!passo) return this._chegar(t);
    const heroes = this.heroes();
    const mods = travelMods(heroes);
    if (olhar && !MESA.investigarRola) return this._resultado({ ...t, n: t.n + 1 }, { die: 0, base: 0, total: 0, kind: null, grimoire: [], notes: [] }, passo);
    if (olhar) await this._amanhece();
    const roll = await this.travelRoll(passo.die, mods, heroes, false, null, game.actors.get(t.guide));
    await this._anoitece();
    if (roll.kind === 'descoberta') await this._botas(heroes);
    const daqui = posicao(path, t.legs, t.leg);
    const novas = olhar ? [] : faixa(trecho(path.pts, passo.de, passo.para));
    const chega = posicao(path, t.legs, passo.leg);
    const open = abrir(st.open, [...novas, [daqui.x, daqui.y, RAIO.estrada], [chega.x, chega.y, RAIO.estrada + 18]]);
    await this._resultado({ ...t, n: t.n + 1, leg: passo.leg }, roll, passo, { open });
  },
  /** O dado caiu: dia calmo segue sozinho; perigo e descoberta param no mestre. */
  async _resultado(t, roll, passo, resto = {}) {
    const lugar = TERRAINS[passo.terrain]?.label ?? 'Estrada';
    const registro = { id: roll.die ? id() : '', die: roll.die, base: roll.base, total: roll.total, kind: roll.kind ?? '', by: game.actors.get(t.guide)?.name ?? '', carto: !!roll.cartoOk, notes: roll.notes ?? [] };
    const base = { roll: registro, talk: '', found: nova().found };
    if (roll.die) await this._log(`${lugar} · d${roll.die} deu ${roll.total} · ${roll.kind ?? 'dia calmo'}`);
    if (roll.kind) {
      await this._trip(t, { ...base, stage: 'sorte' }, resto);
      return this._sortear(this.state().trip);
    }
    const days = [...t.days, { n: t.n, look: t.look === 1, kind: 'calmo', title: lugar, text: t.look === 1 ? 'O grupo investigou os arredores.' : 'O grupo seguiu sem parar.' }];
    return this._depois({ ...t, ...base, days }, resto);
  },
  /** O dia acabou: chegada, o que a investigação mostrou, ou a escolha do guia. */
  async _depois(t, resto = {}) {
    if (t.look === 1) {
      await this._trip(t, { stage: 'sorte' }, resto);
      return this._revelar({ ...t, look: 0 });
    }
    const chegou = !faltam(t.legs, t.leg, t.back);
    // o último dia ainda pode ser refeito: a chegada espera quem tem Cartografia
    const espera = chegou && t.roll.carto && this.heroes().some((h) => buffs(h).some((b) => b.key === 'map'));
    await this._trip(t, { stage: chegou && !espera ? 'dia' : 'noite', talk: '' }, resto);
    if (chegou && !espera) return this._chegar(this.state().trip);
  },
  async _seguir(t) {
    if (!faltam(t.legs, t.leg, t.back)) return this._chegar(t);
    await this._amanhece();
    return this._trip(t, { stage: 'dia', talk: '', guide: this._guiaSeguinte(t.guide) });
  },
  async _virar(t) {
    const back = !t.back;
    if (!faltam(t.legs, t.leg, back)) return ui.notifications.info('O grupo ainda está no ponto de partida.');
    await this._log(back ? 'O grupo deu meia-volta' : 'O grupo retomou o caminho');
    if (t.stage !== 'dia') await this._amanhece();
    return this._trip(t, { back, stage: 'dia', talk: '', guide: t.stage === 'dia' ? t.guide : this._guiaSeguinte(t.guide) });
  },
  /** ACAMPAR abre o descanso de sempre; o dia seguinte começa quando ele acaba (rest, em explore.mjs). */
  _acampar() {
    Hooks.callAll(`${MODULE_ID}.interlude`, 'ermos');
  },
  async _conversar(t) {
    const heroes = this.heroes();
    if (heroes.length < 2) return ui.notifications.info('A conversa de estrada precisa de dois heróis.');
    const guia = heroes.find((h) => h.id === t.guide) ?? heroes[0];
    const outros = heroes.filter((h) => h !== guia);
    const outro = outros[Math.floor(Math.random() * outros.length)];
    const nome = (h) => h.name.split(' ')[0];
    const frase = CONVERSAS[(t.n + Math.floor(Math.random() * CONVERSAS.length)) % CONVERSAS.length];
    return this._trip(t, { talk: frase.replace(/\b[AB]\b(?=[ ,.?:]|$)/g, (x) => nome(x === 'A' ? guia : outro)) });
  },
  async _denovo(t, actorId) {
    const heroes = this.heroes();
    const dono = heroes.find((h) => h.id === actorId && buffs(h).some((b) => b.key === 'map'));
    if (!dono) return;
    const roll = await this.travelRoll(t.roll.base, travelMods(heroes), heroes, true, null, dono);
    await dono.setFlag(MODULE_ID, 'camp', buffs(dono).filter((b) => b.key !== 'map'));
    if (roll.kind === 'descoberta') await this._botas(heroes);
    const days = t.stage === 'noite' ? t.days.slice(0, -1) : t.days;
    return this._resultado({ ...t, days }, roll, this._aqui());
  },
  async _botas(heroes) {
    for (const h of heroes.filter(usaBotas)) await h.update({ 'system.resources.fp.value': fpOf(h) + 1 });
  },

  /** Rolagem de viagem (LB p. 106): 6 ou mais, perigo; 1, descoberta. Com os poderes dos heróis. */
  async travelRoll(baseDie, mods, heroes, reroll = false, onResult = null, quem = null) {
    const die = finalDie(baseDie, mods);
    const r = await new (globalThis.foundry?.dice?.Roll ?? globalThis.Roll)(`1d${die}`).evaluate();
    const { total } = r;
    const kind = total >= 6 ? 'perigo' : total <= mods.discover ? 'descoberta' : null;
    const notes = [];
    const result = { die, base: baseDie, total, kind, cartoOk: !reroll && mods.cartography.length > 0, grimoire: mods.grimoire, notes };
    if (onResult) await onResult(result);
    const problema = (label, err) => {
      console.warn('OtherSide | Viagem', err);
      ui.notifications.warn(`Viagem · ${label} falhou. O resultado continua no mapa.`);
    };
    if (mods.stepDown) notes.push(`Viajante Experiente (${esc(mods.stepDown)}): d${baseDie} → d${die}`);
    if (mods.discoverBy) notes.push(`Caçador de Tesouros (${esc(mods.discoverBy)}): descoberta com ${mods.discover} ou menos`);
    if (reroll) notes.push('Cartografia: rolagem refeita, vale a nova');
    if (kind === 'descoberta') for (const h of heroes.filter(usaBotas)) notes.push(`Botas de Vagante (${esc(h.name)}): +1 PF`);
    for (const { actor, level } of reroll ? [] : mods.resourceful) {
      try {
        const v = await gainIP(actor, level);
        if (v) notes.push(`Prático (${esc(actor.name)}): +${v} PI`);
      } catch (err) { problema('Prático', err); }
    }
    for (const ck of reroll ? [] : mods.cook) {
      try { notes.push(`Cozinheiro Viajante (${esc(ck.name)}): ${esc(await ingredients(ck.actor, ck.level * 2))}`); } catch (err) { problema('Ingredientes', err); }
    }
    const head = kind === 'perigo' ? 'PERIGO!' : kind === 'descoberta' ? 'DESCOBERTA!' : 'DIA CALMO';
    try {
      await r.toMessage({
        speaker: { alias: quem ? `${quem.name} · guia do dia` : 'Viagem' },
        flavor: `<div class="osc-exp-chat"><b>${head}</b> · ${THREAT[die] ?? ''} d${die}${notes.length ? `<ul>${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}</div>`,
      });
    } catch (err) { problema('Chat', err); }
    return result;
  },

  /* ------------------------------------------------------------------ encontros */
  _livro() {
    const seus = game.user.isGM ? (game.journal ?? []).filter((j) => j.getFlag(MODULE_ID, 'mapScene')).flatMap((j) => j.getFlag(MODULE_ID, 'viagem')?.proprios ?? []) : [];
    return [...ENCONTROS, ...ACHADOS, ...seus];
  },
  /** Pilha, guardados, encontros do mestre e os três da vez. Só existe na tela do mestre. */
  _cofre() {
    const j = game.user.isGM ? (game.journal ?? []).find((e) => e.getFlag(MODULE_ID, 'mapScene') === canvas?.scene?.id) : null;
    return { usados: [], guardados: [], proprios: [], tres: [], ...(j?.getFlag(MODULE_ID, 'viagem') ?? {}) };
  },
  async _guardar(patch) {
    const j = await this.journal(canvas.scene, true);
    if (!j) throw Error('Diário do mapa indisponível.');
    await j.update(Object.fromEntries(Object.entries(patch).map(([k, v]) => [`flags.${MODULE_ID}.viagem.${k}`, v])));
    this.refresh();
  },
  _crise() {
    return this.heroes().filter((h) => inCrisis(h));
  },
  async _sortear(t, outros = false) {
    const cofre = this._cofre();
    const aqui = this._aqui() ?? { terrain: 'estrada', die: 8 };
    const tres = sortear({
      tipo: t.roll.kind, terrain: aqui.terrain, die: t.roll.die, usados: cofre.usados, guardados: cofre.guardados,
      fora: outros ? cofre.tres : [], crise: this._crise().length > 0, livro: this._livro(),
    });
    this.escolhido = 0;
    return this._guardar({ tres: tres.map((e) => e.id) });
  },
  async _sugerir(t, outros = false) {
    const cofre = this._cofre();
    const tres = sortear({ tipo: 'descoberta', terrain: this._aqui()?.terrain, die: 8, usados: cofre.usados, fora: outros ? cofre.tres : [], livro: ACHADOS });
    this.escolhido = 0;
    await this._guardar({ tres: tres.map((e) => e.id) });
    if (t.stage !== 'sugestao') await this._trip(t, { stage: 'sugestao' });
  },
  /** O mestre escolheu: a cena aparece para todos. Sem encontro, ele narra. */
  async _usar(t, encontro) {
    const e = this._livro().find((x) => x.id === encontro);
    const cofre = this._cofre();
    if (e) await this._guardar({ usados: gastar(cofre.usados, e.id, this._livro()), guardados: cofre.guardados.filter((x) => x !== e.id), tres: [] });
    const tipo = t.stage === 'sugestao' ? 'descoberta' : t.roll.kind;
    const grim = t.roll.kind ? travelMods(this.heroes()).grimoire : [];
    return this._trip(t, { stage: 'cena', scene: {
      ...nova().scene, uid: id(), id: e?.id ?? '', tipo, tam: e?.tam ?? 1, attrs: tipo === 'perigo' ? e?.teste ?? ['dex', 'ins'] : [], grim,
      title: e?.nome ?? (tipo === 'perigo' ? 'Perigo no caminho' : 'Uma descoberta'), text: e?.cena ?? 'O mestre conta o que acontece.',
    } });
  },
  _dano: (e, heroes) => (Number.isInteger(e?.falha?.dano) ? hazardDamage(partyLevel(heroes))[e.falha.dano] : 0),
  /** Parte da média da sessão, em valor que divide certo entre os heróis. */
  _zenites(e, heroes) {
    const n = heroes.length || 1;
    return e?.premio?.z ? Math.max(1, Math.round((rewardGuide(partyLevel(heroes), heroes.length).avg * e.premio.z) / n)) * n : 0;
  },
  _textoDaFalha(e, heroes) {
    const d = this._dano(e, heroes);
    return [d && `${d} de dano a todos`, e.falha?.status && HAZARD_STATUS[e.falha.status], e.falha?.pi && `−${e.falha.pi} PI`].filter(Boolean).join(' e ') || 'Você decide';
  },
  _textoDoPremio(e, heroes) {
    const z = this._zenites(e, heroes);
    return [z && `${z} z`, e.premio?.pi && `+${e.premio.pi} PI por herói`].filter(Boolean).join(' e ') || 'Você decide';
  },
  _naCena(t, patch) {
    return this._trip(t, { scene: { ...t.scene, ...patch } });
  },
  /** Um teste chegou ao chat. */
  _contar(t, r) {
    const antes = t.scene.rolls.find((x) => x.actor === r.actor);
    const feita = { actor: r.actor, papel: r.papel, total: r.total, ok: r.ok, bond: r.bond };
    const rolls = [...t.scene.rolls.filter((x) => x !== antes), feita];
    if (r.papel === 'lider') return this._naCena(t, { rolls, res: r.ok ? 'passou' : 'falhou' });
    if (r.papel !== 'relogio') return this._naCena(t, { rolls });
    // Laço ou rolagem refeita manda outra mensagem: sai o que o mesmo herói tinha enchido e entra o novo
    const sem = Math.max(0, t.scene.cheio - (antes?.partes ?? 0));
    const cheio = Math.min(RELOGIO, sem + encher(r.total, t.scene.nd, r.ok));
    feita.partes = cheio - sem;
    const todos = this.heroes().every((h) => rolls.some((x) => x.actor === h.id));
    return this._naCena(t, { rolls, cheio, res: cheio >= RELOGIO ? 'passou' : todos ? 'falhou' : '' });
  },
  _relogio(t, n) {
    const cheio = Math.max(0, Math.min(RELOGIO, t.scene.cheio + n));
    return this._naCena(t, { cheio, res: cheio >= RELOGIO ? 'passou' : '' });
  },
  /** Dano, condição, PI e prêmio do encontro, prontos para confirmar. Só na tela do mestre. */
  _consequencia(st = this.state()) {
    const t = st.trip;
    if (t?.stage !== 'cena' || !game.user.isGM) return null;
    if (this.cena?.uid !== t.scene.uid) {
      const heroes = this.heroes();
      const e = this._livro().find((x) => x.id === t.scene.id) ?? null;
      const te = TravelEvents.fresh(t.scene.tipo, heroes);
      if (e?.falha?.status) te.status = e.falha.status;
      if (e?.falha?.pi) te.ip = e.falha.pi;
      this.cena = { uid: t.scene.uid, te, e, dano: this._dano(e, heroes), z: this._zenites(e, heroes), pi: e?.premio?.pi ?? 0 };
      if (t.scene.tipo === 'descoberta') TravelEvents.tables().then((x) => { this._teTables = x; this.refresh(); });
    }
    return this.cena;
  },
  /** como: 'cobrar' aplica a falha, 'premiar' entrega o prêmio, '' só encerra a cena. */
  async _concluir(t, como) {
    const c = this._consequencia();
    const heroes = this.heroes();
    if (como === 'cobrar' && c.e?.falha) {
      if (c.dano) await TravelEvents.damage(c.te, heroes, c.dano);
      if (c.e.falha.status) await TravelEvents.status(c.te, heroes);
      if (c.e.falha.pi) await TravelEvents.ip(c.te, heroes);
    }
    if (como === 'premiar') {
      if (c.z) await TravelEvents.zenit({ ...c.te, zenit: c.z }, this.purse(), heroes);
      // uma ficha que falha não pode prender a cena: concluir de novo pagaria os zênites outra vez
      if (c.pi) for (const h of heroes) await gainIP(h, c.pi).catch((err) => { fail('viagem: PI do prêmio', err); ui.notifications.warn(`${h.name} não recebeu os PI. Ajuste na ficha.`); });
    }
    const s = t.scene;
    const text = s.tipo === 'descoberta' ? 'Uma boa surpresa.' : como === 'cobrar' || s.res === 'falhou' ? 'Custou caro, mas passou.' : 'O grupo passou.';
    const days = juntarDia([...t.days, { n: t.n, look: t.look > 0, kind: s.tipo, title: s.title, text }]);
    await this._log(`${s.title} · ${text}`);
    this.cena = null;
    this.ajustando = false;
    // 2: o achado sugerido já é o que a investigação mostrou
    return this._depois({ ...t, days, roll: { ...t.roll, id: '', carto: false }, scene: nova().scene, look: t.look === 2 ? 0 : t.look });
  },

  /* ------------------------------------------------------------------ arredores */
  /** Investigar abre a região e mostra o que o mestre escondeu ali. */
  async _revelar(t) {
    const st = this.state();
    const p = this._posicao(st);
    const perto = Object.entries(this.content()).filter(([, c]) => c && Number.isFinite(c.x) && !c.shown && longe(c, p) <= RAIO.regiao + 60).sort((a, b) => longe(a[1], p) - longe(b[1], p));
    const open = abrir(st.open, [[p.x, p.y, RAIO.regiao], ...perto.map(([, c]) => [c.x, c.y, RAIO.lugar - 30])]);
    if (!perto.length) {
      if (!MESA.sempreAcha) return this._trip(t, { stage: 'noite' }, { open });
      await this._trip({ ...t, look: 2 }, { stage: 'sorte' }, { open });
      return this._sugerir(this.state().trip);
    }
    for (const [k, c] of perto) await this.setContent(k, { ...c, shown: true });
    const [[k, c]] = perto;
    const nomes = perto.map(([, x]) => x.name).join(', ');
    const days = juntarDia([...t.days, { n: t.n, look: true, kind: 'arredores', title: 'Arredores', text: `O grupo encontrou ${nomes}.` }]);
    await this._log(`Arredores · ${nomes}`);
    return this._trip(t, { stage: 'achado', days, found: { k, name: c.name, tipo: c.type, text: c.dica ?? '' } }, { open });
  },
  async _visitar(k) {
    let ct = this.content(k);
    if (!ct) return;
    if (!ct.shown) {
      ct = { ...ct, shown: true };
      await this.setContent(k, ct);
      if (Number.isFinite(ct.x)) await this.save({ open: abrir(this.state().open, [[ct.x, ct.y, RAIO.lugar - 30]]) });
    }
    return this.openEvent(k, ct, null);
  },
  /** O jogador cria um lugar com 1 Ponto de Fabula, com o ok do mestre. */
  async _lugarNovo({ v, u }) {
    const actor = game.actors.get(v?.actor);
    if (!v?.name || !this._dono(u, v.actor) || fpOf(actor) < 1) return;
    const nome = String(v.name).slice(0, 40);
    const ok = await Janela.confirm({ window: { title: 'Lugar novo no mapa' }, content: `<p><b>${esc(actor.name)}</b> quer gastar 1 Ponto de Fabula para criar <b>${esc(nome)}</b> neste ponto do mapa. Aceitar?</p>`, rejectClose: false });
    if (!ok || fpOf(actor) < 1) return;
    await actor.update({ 'system.resources.fp.value': fpOf(actor) - 1 });
    const p = { x: Math.round(Number(v.x)) || 0, y: Math.round(Number(v.y)) || 0 };
    await this.setContent(`p${id()}`, { type: 'local', name: nome, ref: '', actors: [], note: `Criado por ${actor.name}.`, once: false, done: false, ...p, shown: true });
    await this.save({ open: abrir(this.state().open, [[p.x, p.y, RAIO.estrada]]) });
    await this._log(`${actor.name} lembrou de um lugar: ${nome}`);
  },

  /* ------------------------------------------------------------------ chegada */
  async _chegar(t) {
    const st = this.state();
    const path = this._caminho(st, t);
    const fim = t.back ? path.pts[0] : path.pts.at(-1);
    const nome = t.back ? path.from : path.to;
    const k = t.back ? path.fromK : path.toK;
    const ct = k && this.content(k);
    if (ct && !ct.shown) await this.setContent(k, { ...ct, shown: true });
    await this._trip(t, { stage: 'chegada', found: { k: ct ? k : '', name: nome, text: '', tipo: ct?.type ?? '' } }, { pos: { x: fim.x, y: fim.y }, open: abrir(this.state().open, [[fim.x, fim.y, RAIO.lugar]]) });
    await this._log(`Chegada · ${nome}`);
    const linhas = t.days.map((d) => `<li><b>Dia ${d.n}${d.look ? ' · arredores' : ''}</b>: ${esc(d.title)}. ${esc(d.text)}</li>`).join('');
    await ChatMessage.create({ speaker: { alias: 'Diário de viagem' }, content: `<div class="osc-exp-chat"><b>CHEGADA · ${esc(nome)}</b><p>${esc(resumo(t.days))}</p><ul>${linhas}</ul></div>` });
  },
  async _encerrar(t) {
    const pos = this._posicao();
    if (t.stage !== 'chegada' && t.path) await this._log('O grupo interrompeu a jornada');
    this.cena = null;
    return this.save({ trip: null, ...(pos ? { pos: { x: pos.x, y: pos.y } } : {}) });
  },

  /* ------------------------------------------------------------------ relógio do mundo */
  async _anoitece() {
    const hora = this.elapsed() % DIA;
    if (hora < PARADA) await game.time.advance(PARADA - hora);
  },
  async _amanhece() {
    const hora = this.elapsed() % DIA;
    if (hora > 0) await game.time.advance(DIA - hora);
  },

  /* ------------------------------------------------------------------ preparação do mestre */
  _toque(p, ev) {
    const m = this.modo;
    if (!m || streamOn()) return;
    if (m.t === 'lugar') return this._pedirLugar(p);
    if (!game.user.isGM) return;
    if (m.t === 'rota') {
      // o primeiro toque sai de onde o grupo está; perto de um lugar, a marca vai para cima dele
      const lugares = Object.entries(this.content()).filter(([, c]) => Number.isFinite(c?.x)).map(([k, c]) => ({ k, x: c.x, y: c.y }));
      const ima = lugares.find((l) => longe(l, p) < 34);
      const at = ima ? { x: ima.x, y: ima.y } : p;
      const curva = ev?.shiftKey && m.pts.length > 0;
      m.pts.push(m.pts.length && !curva ? { ...at, d: { ...(m.pts.findLast((q) => q.d)?.d ?? { die: 8, terrain: 'campo', cap: false }) } } : at);
      return this.refresh();
    }
    if (m.t === 'esconder') {
      this.modo = null;
      return this.contentDialog(`p${id()}`, { ...p, shown: false });
    }
    if (m.t === 'abrir') return this.save({ open: abrir(this.state().open, [[p.x, p.y, RAIO.estrada]]) });
    if (m.t === 'cobrir') return this.save({ open: cobrir(this.state().open, [p.x, p.y, RAIO.estrada]) });
    if (m.t === 'mover') {
      this.modo = null;
      return this.save({ pos: p, open: abrir(this.state().open, [[p.x, p.y, RAIO.lugar]]) });
    }
  },
  async _pedirLugar(p) {
    const actor = this._meu();
    this.modo = null;
    this.refresh();
    if (!actor || fpOf(actor) < 1) return;
    const name = await Janela.prompt({ window: { title: 'Lugar novo' }, content: '<p>Gasta 1 Ponto de Fabula, se o mestre aceitar.</p><label>Nome do lugar<input name="n" maxlength="40" autofocus></label>', ok: { label: 'Pedir ao mestre', callback: (_e, b) => b.form.elements.n.value.trim() }, rejectClose: false });
    if (!name) return;
    ui.notifications.info('Pedido enviado ao mestre.');
    return this._pede('lugar', { name, actor: actor.id, ...p });
  },
  /** O herói de quem está nesta tela. */
  _meu() {
    if (game.user.isGM || streamOn()) return null;
    const heroes = this.heroes();
    return heroes.find((h) => h.id === game.user.character?.id) ?? heroes.find((h) => h.isOwner) ?? null;
  },
  async _salvarRota(editar = null) {
    const m = this.modo;
    const st = this.state();
    const pts = editar?.pts ?? m.pts;
    if (!pts.some((p) => p.d)) return ui.notifications.info('Clique no mapa para marcar pelo menos um dia.');
    const lugares = Object.entries(this.content()).filter(([, c]) => c?.name && Number.isFinite(c.x)).map(([k, c]) => ({ k, name: c.name, x: c.x, y: c.y }));
    const perto = (p) => lugares.find((l) => longe(l, p) < 34);
    const irmao = st.paths.find((p) => longe(p.pts[0], pts[0]) <= PERTO);
    const fim = st.paths.find((p) => longe(p.pts.at(-1), pts.at(-1)) <= PERTO);
    const path = editar ?? {
      id: id(), pts, name: `Caminho ${st.paths.length + 1}`,
      from: perto(pts[0])?.name ?? irmao?.from ?? '', fromK: perto(pts[0])?.k ?? '', to: perto(pts.at(-1))?.name ?? fim?.to ?? '', toK: perto(pts.at(-1))?.k ?? fim?.toK ?? '',
    };
    const res = await caminho(path, lugares, !!editar);
    if (!res) return;
    if (res === 'apagar') return this.save({ paths: st.paths.filter((p) => p.id !== path.id) });
    this.modo = null;
    const { novo, ...feito } = res;
    if (novo && feito.to) {
      const fim = feito.pts.at(-1);
      feito.toK = `p${id()}`;
      await this.setContent(feito.toK, { type: novo, name: feito.to, ref: '', actors: [], note: '', once: false, done: false, level: null, x: fim.x, y: fim.y, shown: true });
    }
    const agora = this.state().paths;
    await this.save({ paths: editar ? agora.map((p) => (p.id === path.id ? feito : p)) : [...agora, feito], ...(st.pos ? {} : { pos: { x: pts[0].x, y: pts[0].y } }) });
  },
  async _novoEncontro() {
    const e = await escreverEncontro();
    if (!e) return;
    const c = this._cofre();
    await this._guardar({ proprios: [...c.proprios, { ...e, id: `meu-${id()}` }] });
    ui.notifications.info(`${e.nome} entrou no sorteio.`);
  },

  /* ------------------------------------------------------------------ o mapa anexado */
  _imagemDe: (scene) => scene?.getFlag(MODULE_ID, 'explore')?.mapa || sceneImage(scene ?? {}) || '',
  _mapasDaMesa() {
    return game.scenes.filter((s) => s.id !== canvas.scene?.id && s.getFlag?.(MODULE_ID, 'explore')?.on && this._imagemDe(s));
  },
  _escolherImagem(trocar = false) {
    const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    new FP({ type: 'imagevideo', current: this._imagemDe(canvas.scene), callback: (src) => {
      (trocar ? this.save({ mapa: src }) : this._mapaNovo(src)).then(() => { this.modo = null; this.refresh(); }).catch((err) => {
        fail('viagem: mapa novo', err);
        ui.notifications.error(`Não consegui abrir o mapa · ${err.message}`);
      });
    } }).render(true);
  },
  /** Cada mapa é uma cena do Foundry, sem grade: guarda a imagem, a névoa e os lugares. */
  async _mapaNovo(src) {
    const nome = decodeURIComponent(src.split('/').pop()).replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim() || 'Mapa';
    const level = foundry.utils.randomID();
    const scene = await CONFIG.Scene.documentClass.create({
      name: nome.charAt(0).toUpperCase() + nome.slice(1), width: 2000, height: 1125, padding: 0, navigation: true, grid: { type: 0, size: 100 },
      tokenVision: false, fog: { exploration: false }, levels: [{ _id: level, name: 'Mapa', background: { src } }], initialLevel: level,
      flags: { [MODULE_ID]: { explore: { on: true, v: 2, mapa: src, t0: game.time.worldTime, open: [], paths: [], places: [], signs: [], log: [] } } },
    }, { renderSheet: false, keepEmbeddedIds: true });
    if (!scene) throw Error('o Foundry não criou a cena.');
    await this.journal(scene, true);
    await enterScene(scene);
  },
  /** Mapa de hexágonos de antes da viagem nova: o descoberto e os lugares viram névoa e pontos. Nada é apagado. */
  async _trazer() {
    const scene = canvas.scene;
    const f = scene?.getFlag(MODULE_ID, 'explore');
    if (!f?.on || f.v || !isActiveGM() || this._trazendo === scene.id) return;
    this._trazendo = scene.id;
    const hex = canvas.grid?.isHexagonal;
    const content = this.content();
    const novo = hex ? converter({
      visited: f.visited, trail: f.trail, content, size: canvas.grid.size, rect: canvas.dimensions.sceneRect,
      center: (key) => { const [i, j] = key.split(',').map(Number); return canvas.grid.getCenterPoint({ i, j }); },
    }) : { open: [], points: {}, pos: null };
    const j = await this.journal(scene, true);
    const upd = {};
    for (const [k, p] of Object.entries(novo.points)) for (const [c, v] of Object.entries(p)) upd[`flags.${MODULE_ID}.content.${k}.${c}`] = v;
    if (Object.keys(upd).length) await j.update(upd);
    await this.save({ v: 2, open: novo.open, paths: [], ...(novo.pos ? { pos: novo.pos } : {}) }, scene);
    await this._publicar(scene);
    if (novo.open.length) ui.notifications.info('Este mapa veio da viagem antiga: o que o grupo descobriu continua aberto e os lugares viraram pontos.');
  },
  /** Copia para a cena só o que os jogadores podem ver. */
  async _publicar(scene = canvas.scene) {
    const list = Object.entries(this.content() ?? {}).filter(([, c]) => c && Number.isFinite(c.x));
    const places = list.filter(([, c]) => c.shown).map(([k, c]) => ({ k, x: c.x, y: c.y, name: c.name, type: c.type }));
    const signs = list.filter(([, c]) => !c.shown && c.sinal).map(([k, c]) => ({ k, x: c.x, y: c.y, t: c.sinal }));
    await this.save({ places, signs }, scene);
  },
  abrirTudo: () => [[LARGURA / 2, (LARGURA * (Mapa.alto ?? 0.5625)) / 2, LARGURA * 1.2]],

  /* ------------------------------------------------------------------ cliques da viagem */
  async _cliqueViagem(a, v) {
    const gm = game.user.isGM;
    const t = this.state().trip;
    const jogador = { 'vj-voto': 'votar', 'vj-rolar': 'rolar', 'vj-seguir': 'seguir', 'vj-investigar': 'investigar', 'vj-acampar': 'acampar', 'vj-conversar': 'conversar', 'vj-visitar': 'visitar', 'vj-carto': 'carto' }[a];
    if (jogador) return this._pede(jogador, v ?? null);
    const meu = game.actors.get(v) ?? this._meu();
    if (a === 'vj-liderar' || a === 'vj-ideia') return meu && this._pede(a.slice(3), meu.id);
    if (['vj-lider', 'vj-apoiar', 'vj-tentar'].includes(a)) {
      if (!t || t.stage !== 'cena' || !meu || !(meu.isOwner || gm)) return;
      return rolar(t.scene, meu, { 'vj-lider': 'lider', 'vj-apoiar': 'apoio', 'vj-tentar': 'relogio' }[a]);
    }
    if (a === 'vj-modo') {
      this.modo = !v || this.modo?.t === v ? null : { t: v, pts: [] };
      if (v === 'rota' && this.modo && this.state().pos) this.modo.pts.push({ x: this.state().pos.x, y: this.state().pos.y });
      return this.refresh();
    }
    if (!gm) return;
    if (a === 'vj-desfaz') { this.modo?.pts?.pop(); return this.refresh(); }
    if (a === 'vj-rota-ok') return this._salvarRota();
    if (a === 'vj-rota') return this._salvarRota(this.state().paths.find((p) => p.id === v));
    if (a === 'vj-tudo') return this.save({ open: v === 'abrir' ? this.abrirTudo() : [] });
    if (a === 'vj-imagem') return this._escolherImagem(v === 'trocar');
    if (a === 'vj-usar-cena') { this.modo = null; return this.enable(canvas.scene); }
    if (a === 'vj-ir') { this.modo = null; return enterScene(game.scenes.get(v)); }
    if (a === 'vj-carta') { this.escolhido = Number(v); return this.refresh(); }
    if (a === 'vj-usar') return this._pede('usar', this._cofre().tres[this.escolhido ?? 0]);
    if (a === 'vj-lugar') return this.contentDialog(v);
    if (a === 'vj-entrar') return this._visitar(v);
    if (a === 'vj-guardar') {
      const c = this._cofre();
      return this._guardar({ guardados: c.guardados.includes(v) ? c.guardados.filter((x) => x !== v) : [...c.guardados, v] });
    }
    if (a === 'vj-escrever') return this._novoEncontro();
    if (a === 'vj-ajustar') { this.ajustando = !this.ajustando; return this.refresh(); }
    if (a === 'vj-lutar') return this._prepararLuta(t);
    return this._pede(a.slice(3), v ?? null);
  },
  /** O encontro longo abre a proposta de combate de sempre, com o terreno do dia. */
  async _prepararLuta(t) {
    if (t?.stage !== 'cena') return;
    this.event = { k: 'dia', kind: 'combate', title: t.scene.title, top: `DIA ${t.n} · COMBATE`, sub: '', trip: true, auto: 0, enc: null, te: null };
    await this._buildEnc();
  },
};

/** Dois registros do mesmo dia nos arredores viram um só. */
function juntarDia(days) {
  const fim = days.at(-1);
  const antes = days.at(-2);
  if (!antes || antes.n !== fim.n) return days;
  if (antes.kind === 'calmo') return [...days.slice(0, -2), fim];
  return [...days.slice(0, -2), { ...antes, look: true, text: `${antes.text} Depois, ${fim.text.charAt(0).toLowerCase()}${fim.text.slice(1)}` }];
}
