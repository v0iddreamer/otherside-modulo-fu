import { Janela } from './features/leque/janela.mjs';
import { journey, parse } from './features/travel-events/journey.mjs';
import { openForge } from './features/forge/ui.mjs';
import { startEncounter, cancelEncounter, finishReturn, changingEncounter } from './features/encounters/session.mjs';
import { buffs } from './features/interlude/camp.mjs';
/**
 * 0.23.0 — Modo Exploração: mapa de região com grade hexagonal do Foundry.
 *
 * - Cena marcada como mapa (clique direito na cena → "Otherside: usar como mapa de região").
 * - Terreno, caminho, diário e tempo ficam em flags da cena. O conteúdo de cada hexágono (segredo)
 *   fica num diário só do mestre, que os jogadores não recebem.
 * - Névoa própria: o grupo vê o hexágono onde está, os vizinhos e o que já visitou.
 * - Jogadores votam no vizinho; maioria move o token do grupo em 3 s. O mestre desempata clicando.
 * - A mesa define a escala do mapa. O mestre decide quando testar a Viagem,
 *   com os poderes dos heróis aplicados. Hexágono com conteúdo: a cena só abre por escolha do mestre.
 * Quem escreve em documentos é sempre o cliente do mestre; os outros só pedem pelo socket.
 */
import { Shell } from './features/shell/shell.mjs';
import { Leque, lequeOn } from './features/leque/hud.mjs';
import { mapLook, fogSheet, veilTexture, lightTexture, reliefHex, drawTrail } from './features/leque/map.mjs';
import { explorationView, dungeonView } from './features/leque/exploration.mjs';
import { MODULE_ID, esc, setting, streamOn } from './util.mjs';
import { TERRAINS, DEFAULT_TERRAIN, DICE, THREAT, partyHeroes, travelMods, finalDie, transport, travelIdea, hexPerDay, hexesLeft, travelWait } from './explore-travel.mjs';

import { enterScene } from './scenes.mjs';
import { Bus, isActiveGM } from './core/bus.mjs';
import { Encounters, DUNGEON } from './features/encounters/encounter.mjs';
import { TravelEvents } from './features/travel-events/travel-events.mjs';
import { quiet } from './core/log.mjs';
import { Settlements, levelOf } from './features/settlements/settlement.mjs';
import { NpcGen } from './features/npcs/npc-gen.mjs';
import { Dungeons } from './features/dungeons/dungeon.mjs';
import { partyLevel } from './rules/table.mjs';
import { zenitOf } from './fu.mjs';

const FLAG = 'explore';
const HOUR = 3600;
const PERIODS = ['MANHÃ', 'TARDE', 'NOITE', 'MADRUGADA'];
const TYPES = {
  combate: 'Combate',
  masmorra: 'Masmorra',
  npc: 'NPC',
  assentamento: 'Assentamento',
  ruina: 'Ruína / acampamento',
  local: 'Local / descoberta',
};


const keyOf = (o) => `${o.i},${o.j}`;
export const Explore = {
  ...journey,
  root: null,
  layer: null,
  votes: new Map(), // userId -> hex
  countdown: null, // { k, at }
  event: null, // card aberto { k, title, sub, kind, auto, at, ... }
  tool: 'off', // editor: off | paint | threat | content | reveal | party
  brush: DEFAULT_TERRAIN,
  asPlayer: false,
  editor: false,
  pending: null, // resultado de viagem guardado para o card
  _voteTimer: 0,
  _autoTimer: 0,
  _painting: false,

  init(stageRoot) {
    this._registerShell();
    this.root = document.createElement('div');
    this.root.className = 'osc-exp';
    this.root.hidden = true;
    (stageRoot ?? document.body).appendChild(this.root);
    this.root.addEventListener('click', (ev) => this._onClick(ev));
    // 0.24.0: campos do card de perigo/descoberta guardados ao mudar (o card é redesenhado com frequência)
    this.root.addEventListener('change', (ev) => {
      if(ev.target?.matches('[data-day-hex]') && game.user.isGM && ev.target.validity.valid) this.setPace(ev.target.value);
      if (ev.target?.matches('[data-transport]') && game.user.isGM) this.save({transport:ev.target.value});
      if (ev.target?.dataset?.te && this._te()) TravelEvents.read(this.root, this._te());
      if (ev.target?.dataset?.dg === 'gm') this._dgNote(ev.target.value);
    });
    // 0.25.0: ficha arrastada para a lista de personagens do card
    this.root.addEventListener('dragover', (ev) => {
      if (ev.target.closest?.('[data-drop="npc"]')) ev.preventDefault();
    });
    this.root.addEventListener('drop', (ev) => {
      if (!ev.target.closest?.('[data-drop="npc"]') || !game.user.isGM) return;
      ev.preventDefault();
      const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
      const d = TE.getDragEventData(ev);
      if (d?.uuid && d.type === 'Actor') this._dropNpc(d.uuid);
    });
    // resultado do teste em grupo do FU, para o card do perigo
    Hooks.on('createChatMessage', (msg) => {
      if (game.user.isGM && this._te() && TravelEvents.onMessage(this._te(), msg)) this.refresh();
    });

    for (const hook of ['getSceneContextOptions', 'getSceneDirectoryEntryContext', 'getSceneNavigationContext']) {
      Hooks.on(hook, (_app, options) => {
        if (!Array.isArray(options)) return;
        const sceneOf = (li) => {
          const el = li?.[0] ?? li;
          const id = el?.dataset?.entryId ?? el?.dataset?.documentId ?? el?.dataset?.sceneId;
          return id ? game.scenes.get(id) : null;
        };
        options.push(
          {
            label: 'Otherside: usar como mapa de região',
            name: 'Otherside: usar como mapa de região',
            icon: '<i class="fa-solid fa-map-location-dot"></i>',
            visible: (li) => game.user.isGM && !sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            condition: (li) => game.user.isGM && !sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            callback: (li) => this.enable(sceneOf(li)),
            onClick: (_e, li) => this.enable(sceneOf(li)),
          },
          {
            label: 'Otherside: deixar de ser mapa de região',
            name: 'Otherside: deixar de ser mapa de região',
            icon: '<i class="fa-solid fa-map"></i>',
            visible: (li) => game.user.isGM && !!sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            condition: (li) => game.user.isGM && !!sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            callback: (li) => sceneOf(li)?.setFlag(MODULE_ID, FLAG, { on: false }),
            onClick: (_e, li) => sceneOf(li)?.setFlag(MODULE_ID, FLAG, { on: false }),
          },
        );
      });
    }

    Hooks.on(`${MODULE_ID}.toggleMap`, (scene) => this.toggle(scene));
    // Um período de repouso no mapa de origem (LB p.90).
    Hooks.on(`${MODULE_ID}.interludeRest`, (id) => {
      const origin = id ? game.scenes.get(id) : canvas.scene;
      if (game.user.isGM && origin?.getFlag(MODULE_ID, FLAG)?.on) this.rest(origin);
    });
    Bus.on(['xvote', 'xcount', 'xclear', 'xevent', 'xtravel', 'xclose', 'xpan'], (msg) => this._onSocket(msg));
    Hooks.on('userConnected', () => {
      if (!this.isMap()) return;
      const active = new Set(this._voters().map(u=>u.id));
      for (const uid of this.votes.keys()) if (!active.has(uid)) this.votes.delete(uid);
      if (isActiveGM()) this._checkMajority();
      this.refresh(true);
    });
    Hooks.on('canvasReady', () => {
      clearTimeout(this._voteTimer);
      this.planning = false;
      this.event = null;
      this.lastTravel=null;
      this._tokenHex=this.isMap()?this.partyHex():null;
      this.votes.clear();
      this.countdown = null;
      this._drawLayer();
      this.refresh(true);
    });
    Hooks.on('updateScene', (scene, ch) => {
      if (scene.id !== canvas?.scene?.id) return;
      if (ch?.flags?.[MODULE_ID] || 'grid' in (ch ?? {})) this.refresh(true);
    });
    Hooks.on('updateToken', (doc,change,options) => {
      if (!this.isMap() || doc.parent?.id!==canvas.scene.id || (change.x===undefined && change.y===undefined)) return;
      const token=this.partyToken();
      if(doc.id!==token?.id) return;
      const from=this._tokenHex ?? this.state().trail.at(-1) ?? this.partyHex();
      const k=keyOf(canvas.grid.getOffset({x:doc.x+token.w/2,y:doc.y+token.h/2}));
      this._tokenHex=k;
      setTimeout(()=>this.refresh(true),60);
      if(options?.oscTravel || this._stepping || !isActiveGM() || this.editor || !from || k===from) return;
      if(this.neighbors(from).includes(k)) this.step(k,from);
      else if(!this.event && !this.rolling && !this.planning && !this.state().dg) this.arrive(k,true).catch(err=>console.error('OtherSide | chegada',err));
    });
    Hooks.on('updateWorldTime', () => this.refresh());
    for (const h of ['createCombat', 'deleteCombat', 'updateCombat']) Hooks.on(h, () => this.refresh());
    Hooks.on('deleteCombat', (combat) => this._afterCombat(combat));
    canvas?.app?.ticker?.add?.((dt) => this._tick(dt));
    this._bindCanvas();
    if (canvas?.ready) {
      this._drawLayer();
      this.refresh(true);
    }
  },

  /* ------------------------------------------------------------ estado */
  isMap(scene = canvas?.scene) {
    return setting('exploreOn') !== false && !!scene?.getFlag(MODULE_ID, FLAG)?.on && !!canvas?.grid?.isHexagonal;
  },
  state(scene = canvas?.scene) {
    const s = scene?.getFlag(MODULE_ID, FLAG) ?? {};
    return {
      on: !!s.on,
      terrain: s.terrain ?? {},
      threat: s.threat ?? {},
      trail: Array.isArray(s.trail) ? s.trail : [],
      visited: Array.isArray(s.visited) ? s.visited : [],
      party: s.party ?? null,
      t0: Number.isFinite(s.t0) ? s.t0 : 0,
      lastDay: s.lastDay ?? 0,
      // até a 0.12 o padrão era 2 por dia: um mapa antigo só guarda outro número se o mestre escolheu (pace)
      hexPerDay: s.pace || Number(s.hexPerDay)!==2 ? hexPerDay(s) : 1,
      travelLeft: Number(s.travelLeft)||0,
      travelPaid: s.travelPaid ?? (Number(s.travelLeft)>0),
      transport: s.transport ?? 'walk',
      lastTravel:s.lastTravel,
      routeDie: Number(s.routeDie) || 0,
      carto: !!s.carto,
      locked: !!s.locked,
      log: Array.isArray(s.log) ? s.log : [],
      dg: s.dg ?? null, // 0.26.0: masmorra em andamento (parte pública)
    };
  },
  // 0.23.4: gravação em fila e por chave. Antes a flag inteira era apagada e regravada; um traço de pincel
  // que começava nesse meio-tempo lia o terreno vazio e, ao salvar, apagava o resto da pintura.
  _queue: Promise.resolve(),
  _enqueue(fn) {
    this._queue = this._queue.then(fn).catch((err) => console.error(`${MODULE_ID} | mapa`, err));
    return this._queue;
  },
  /** Campos simples ou listas (visited, log, party, carto...): troca o valor do campo. */
  save(patch, scene = canvas?.scene) {
    if (!game.user.isGM || !scene) return Promise.resolve();
    return this._enqueue(() => {
      const base = `flags.${MODULE_ID}.${FLAG}`;
      const upd = {};
      for (const [k, v] of Object.entries(patch)) upd[`${base}.${k}`] = v;
      return scene.update(upd);
    });
  },
  /** Mapas por hexágono (terrain, threat): grava só as chaves mudadas; null apaga a chave. */
  saveKeys(field, map, scene = canvas?.scene) {
    if (!game.user.isGM || !scene || !Object.keys(map).length) return Promise.resolve();
    return this._enqueue(() => {
      const base = `flags.${MODULE_ID}.${FLAG}.${field}`;
      const upd = {};
      for (const [k, v] of Object.entries(map)) {
        if (v === null) upd[`${base}.-=${k}`] = null;
        else upd[`${base}.${k}`] = v;
      }
      return scene.update(upd);
    });
  },
  partyToken() {
    const st = this.state();
    const t = st.party ? canvas.tokens?.get(st.party) : null;
    return t ?? canvas.tokens?.placeables?.find((p) => p.actor?.type === 'party') ?? null;
  },
  /** O ator Grupo, que guarda os zênites de todos. Se quem anda no mapa é a ficha de um herói, cada um paga a sua parte. */
  purse() {
    const a = this.partyToken()?.actor;
    return a?.type === 'party' ? a : null;
  },
  partyHex() {
    const t = this.partyToken();
    return t ? keyOf(canvas.grid.getOffset(t.center)) : null;
  },
  terrainOf(k) {
    return this.state().terrain[k] ?? DEFAULT_TERRAIN;
  },
  dieOf(k) {
    const st = this.state();
    return Number(st.threat[k]) || TERRAINS[this.terrainOf(k)]?.die || 8;
  },
  neighbors(k) {
    try {
      return canvas.grid.getAdjacentOffsets(parse(k)).map(keyOf).filter((n) => this._inside(n));
    } catch (err) {
      quiet('explore: vizinhos do hexágono', err);
      return [];
    }
  },
  revealed() {
    const st = this.state();
    const set = new Set(st.visited);
    const here = this.partyHex();
    if (here) set.add(here);
    for (const v of [...set]) for (const n of this.neighbors(v)) set.add(n);
    return set;
  },
  /** Segundos desde a manhã do primeiro dia deste mapa. */
  elapsed(scene = canvas?.scene) {
    return Math.max(0, (game.time?.worldTime ?? 0) - (this.state(scene).t0 || 0));
  },
  clock() {
    const dt = this.elapsed();
    const day = Math.floor(dt / (24 * HOUR)) + 1;
    const per = Math.floor((dt % (24 * HOUR)) / (6 * HOUR));
    return { day, per, label: PERIODS[per] ?? '' };
  },
  heroes() {
    return partyHeroes(this.partyToken()?.actor);
  },

  /* ------------------------------------------------------------ ligar */
  async toggle(scene = canvas?.scene) {
    if (!scene || !game.user.isGM) return;
    if (!scene.getFlag(MODULE_ID, FLAG)?.on) return this.enable(scene);
    const ok = await Janela.confirm({
      window: { title: 'Mapa de região' },
      content: '<p>Desligar o Modo Exploração nesta cena? Terreno, caminho e conteúdo ficam guardados para quando ligar de novo.</p>',
    });
    if (ok) await scene.setFlag(MODULE_ID, FLAG, { on: false });
  },
  async enable(scene) {
    if (!scene || !game.user.isGM) return;
    const G = CONST.GRID_TYPES;
    const hex = [G.HEXODDR, G.HEXEVENR, G.HEXODDQ, G.HEXEVENQ].includes(scene.grid?.type);
    if (!hex) {
      const ok = await Janela.confirm({
        window: { title: 'Mapa de região' },
        content: '<p>Esta cena não tem grade hexagonal. Trocar para <b>hexagonal (linhas ímpares)</b>? Depois você ajusta o tamanho do hexágono na configuração da cena.</p>',
      });
      if (!ok) return;
      await scene.update({ 'grid.type': G.HEXODDR });
    }
    await scene.update({ tokenVision: false, 'fog.exploration': false });
    const cur = scene.getFlag(MODULE_ID, FLAG) ?? {};
    await scene.setFlag(MODULE_ID, FLAG, { ...cur, on: true, t0: Number.isFinite(cur.t0) ? cur.t0 : game.time.worldTime });
    await this.journal(scene, true);
    ui.notifications.info('Mapa de região ligado. Abra o editor no painel do mapa (botão ✎ EDITOR) para pintar o terreno.');
    if (scene.id === canvas?.scene?.id) this.refresh(true);
  },

  /** Diário só do mestre com o conteúdo secreto dos hexágonos. */
  async journal(scene = canvas?.scene, create = false) {
    let j = game.journal.find((e) => e.getFlag(MODULE_ID, 'mapScene') === scene?.id);
    if (!j && create && game.user.isGM) {
      j = await JournalEntry.create({
        name: `Otherside · conteúdo · ${scene.name}`,
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        flags: { [MODULE_ID]: { mapScene: scene.id, content: {} } },
      });
    }
    return j;
  },
  content(k) {
    const j = game.user.isGM ? game.journal.find((e) => e.getFlag(MODULE_ID, 'mapScene') === canvas?.scene?.id) : null;
    const all = j?.getFlag(MODULE_ID, 'content') ?? {};
    return k ? all[k] ?? null : all;
  },
  async setContent(k, data, scene = canvas.scene) {
    const j = await this.journal(scene, true);
    if (!j) return;
    // 0.25.0: grava só a chave do hexágono (regra 3 da arquitetura: nunca apagar e regravar a flag inteira)
    await j.update({ [`flags.${MODULE_ID}.content.-=${k}`]: null });
    if (data) await j.update({ [`flags.${MODULE_ID}.content.${k}`]: data });
    this.refresh(true);
  },

  /* ------------------------------------------------------------ canvas */
  _inside(k) {
    const r = canvas?.dimensions?.sceneRect;
    if (!r) return false;
    const c = canvas.grid.getCenterPoint(parse(k));
    return c.x >= r.x - 2 && c.y >= r.y - 2 && c.x <= r.x + r.width + 2 && c.y <= r.y + r.height + 2;
  },
  _allHexes() {
    const r = canvas.dimensions.sceneRect;
    const a = canvas.grid.getOffset({ x: r.x, y: r.y });
    const b = canvas.grid.getOffset({ x: r.x + r.width, y: r.y + r.height });
    const out = [];
    for (let i = a.i - 1; i <= b.i + 1; i++) for (let j = a.j - 1; j <= b.j + 1; j++) {
      const k = `${i},${j}`;
      out.push(k); // inclui a borda parcial, recortada pela máscara da cena
    }
    return out;
  },
  _poly(k, shrink = 0) {
    const o = parse(k);
    const v = canvas.grid.getVertices(o);
    if (!shrink) return v.flatMap((p) => [p.x, p.y]);
    const c = canvas.grid.getCenterPoint(o);
    return v.flatMap((p) => [c.x + (p.x - c.x) * (1 - shrink), c.y + (p.y - c.y) * (1 - shrink)]);
  },
  _cloudTexture() {
    if (this._cloudTex) return this._cloudTex;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const g = cv.getContext('2d');
    for (let n = 0; n < 140; n++) {
      const x = Math.random() * 512, y = Math.random() * 512, r = 30 + Math.random() * 90;
      for (const [dx, dy] of [-512, 0, 512].flatMap(i => [-512, 0, 512].map(j => [i, j]))) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, 'rgba(214,230,255,0.22)');
        gr.addColorStop(1, 'rgba(214,230,255,0)');
        g.fillStyle = gr;
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
    this._cloudTex = PIXI.Texture.from(cv);
    return this._cloudTex;
  },
  _drawLayer() {
    try {
      this._dropFog();
      this.layer?.destroy({ children: true });
    } catch (err) {
      quiet('explore', err);
    }
    this.layer = null;
    if (!canvas?.ready) return;
    if (!this.isMap()) return;
    const host = canvas.interface ?? canvas.stage;
    const L = new PIXI.Container();
    L.eventMode = 'none';
    L.zIndex = 50;
    L.sortableChildren = false;
    const g = (name) => {
      const x = new PIXI.Graphics();
      x.name = name;
      L.addChild(x);
      return x;
    };
    L.terrainPaint = g('tint');
    // Leque: o relevo das casas e a luz do grupo ficam embaixo da névoa pintada
    L.relief = g('relief');
    L.light = new PIXI.Sprite(lightTexture());
    L.light.anchor.set(0.5);
    L.light.blendMode = PIXI.BLEND_MODES.ADD;
    L.light.visible = false;
    L.addChild(L.light);
    L.sheet = new PIXI.Sprite(PIXI.Texture.EMPTY);
    L.addChild(L.sheet);
    L.fog = g('fog');
    // Recorta o conjunto inteiro. O desfoque por célula deixava o mapa vazar
    // pelos cantos e mostrava o contorno hexagonal fora da imagem.
    const r = canvas.dimensions.sceneRect;
    L.mask = g('bounds').beginFill(0xffffff).drawRect(r.x,r.y,r.width,r.height).endFill();
    L.clouds = new PIXI.TilingSprite(this._cloudTexture(), r.width, r.height);
    L.clouds.position.set(r.x, r.y);
    L.cloudMask = new PIXI.Graphics();
    L.addChild(L.clouds, L.cloudMask);
    L.clouds.mask = L.cloudMask;
    L.grid = g('grid');
    L.path = g('path');
    L.marks = g('marks');
    L.labels = new PIXI.Container();
    L.addChild(L.labels);
    host.addChild(L);
    this.layer = L;
  },
  /** Solta a imagem da névoa: ela ocupa memória de vídeo e é refeita a cada descoberta. */
  _dropFog() {
    const sheet = this.layer?.sheet;
    if (sheet && !sheet.destroyed && sheet.texture !== PIXI.Texture.EMPTY) {
      const old = sheet.texture;
      sheet.texture = PIXI.Texture.EMPTY;
      old.destroy(true);
    }
    if (this.layer) this.layer.fogMark = '';
  },
  /** Leque: névoa pintada, casas em relevo e a trilha do grupo. */
  _paintMap(L, { all, rev, trail, here, gm }) {
    const look = mapLook();
    const { size } = canvas.grid;
    const hidden = all.filter((k) => !rev.has(k));
    const mark = `${look.mark}|${size}|${[...rev].sort().join(' ')}`;
    if (L.fogMark !== mark) {
      this._dropFog();
      const area = canvas.dimensions.sceneRect;
      const image = fogSheet({ hidden: hidden.map((k) => this._poly(k, -0.04)), shown: [...rev].map((k) => this._poly(k)), area, size, look });
      L.sheet.texture = PIXI.Texture.from(image);
      L.sheet.position.set(area.x, area.y);
      L.sheet.width = area.width;
      L.sheet.height = area.height;
      L.fogMark = mark;
    }
    L.sheet.alpha = gm ? 0.5 : 1;
    for (const k of hidden) L.cloudMask.beginFill(0xffffff, 1).drawPolygon(this._poly(k)).endFill();
    L.clouds.texture = veilTexture();
    L.clouds.alpha = gm ? 0.05 : 0.1;
    const walked = new Set(trail.map((p) => p.k));
    for (const k of rev) {
      if (walked.has(k)) L.relief.lineStyle(0).beginFill(look.accent, 0.07).drawPolygon(this._poly(k)).endFill();
      reliefHex(L.relief, this._poly(k, 0.045), size);
      L.relief.lineStyle({ width: size * 0.018, color: 0x140a2a, alpha: 0.55 }).drawPolygon(this._poly(k));
    }
    const p = here && canvas.grid.getCenterPoint(parse(here));
    L.light.visible = !!p;
    if (p) {
      L.light.position.set(p.x, p.y);
      L.light.width = L.light.height = size * 4.4;
      L.light.alpha = 0.12;
      L.light.tint = 0xffd9a0;
      L.marks.lineStyle({ width: size * 0.075, color: 0x0a0716, alpha: 0.85, join: 'round' }).drawPolygon(this._poly(here, 0.09));
      L.marks.lineStyle({ width: size * 0.04, color: look.accent, alpha: 1, join: 'round' }).beginFill(look.accent, 0.1).drawPolygon(this._poly(here, 0.09)).endFill();
    }
    const runs = [];
    for (const { p: at } of trail) {
      if (!at) runs.push([]);
      else (runs.at(-1) ?? runs[runs.push([]) - 1]).push(at);
    }
    drawTrail(L.path, runs.filter((r) => r.length > 1), size, look.accent);
  },
  _redrawLayer() {
    if ((!this.layer || this.layer.destroyed) && canvas?.ready && this.isMap()) this._drawLayer();
    const L = this.layer;
    if (!L || L.destroyed) return;
    for (const k of ['terrainPaint', 'relief', 'fog', 'cloudMask', 'grid', 'path', 'marks']) L[k].clear();
    L.labels.removeChildren().forEach((c) => c.destroy());
    const map = this.isMap();
    L.visible = map;
    if (!map) return;
    const st = this.state();
    const gm = game.user.isGM && !streamOn();
    const all = this._allHexes();
    const rev = this.revealed();
    L.fog.alpha = gm && !this.asPlayer ? 0.42 : 1;
    const content = gm ? this.content() : {};

    // terreno pintado (só no editor do mestre)
    if (gm && !this.asPlayer && this.editor) {
      for (const k of all) {
        const t = TERRAINS[this.terrainOf(k)];
        L.terrainPaint.beginFill(t?.color ?? 0xffffff, st.terrain[k] ? 0.32 : 0.08).drawPolygon(this._poly(k, 0.04)).endFill();
      }
    }
    const painted = lequeOn();
    if (!painted) {
      this._dropFog();
      L.light.visible = false;
      L.clouds.texture = this._cloudTexture();
    }
    // névoa
    if (!painted) for (const k of all) {
      if (rev.has(k)) continue;
      const p = this._poly(k, -0.04);
      L.fog.beginFill(0x14172e, 1).drawPolygon(p).endFill();
      L.cloudMask.beginFill(0xffffff, 1).drawPolygon(p).endFill();
    }
    if (!painted) L.clouds.alpha = gm && !this.asPlayer ? 0.38 : 0.7;
    // grade fina nos revelados
    L.grid.lineStyle({ width: 1.5, color: 0x0a1433, alpha: 0.4 });
    if (!painted) for (const k of rev) L.grid.drawPolygon(this._poly(k));
    if (gm && !this.asPlayer && this.editor) {
      L.grid.lineStyle({ width: 1, color: 0x0a1433, alpha: 0.35 });
      for (const k of all) if (!rev.has(k)) L.grid.drawPolygon(this._poly(k));
    }
    // caminho
    const pts = st.trail.map(k => rev.has(k) ? canvas.grid.getCenterPoint(parse(k)) : null);
    if (painted) this._paintMap(L, { all, rev, trail: st.trail.map((k, i) => ({ k, p: pts[i] })), here: this.partyHex(), gm: gm && !this.asPlayer });
    else if (pts.length > 1) {
      L.path.lineStyle({ width: 5, color: 0xff2fb4, alpha: 0.9 });
      for (const [i,p] of pts.entries()) {
        if (!p) continue;
        if (!pts[i-1]) L.path.moveTo(p.x,p.y);
        else L.path.lineTo(p.x,p.y);
      }
    }
    // vizinhos e votos
    const here = this.partyHex();
    if (here && !st.locked && !(gm && !this.asPlayer && this.editor)) {
      for (const n of this.neighbors(here)) {
        if (painted) {
          const { size } = canvas.grid;
          L.marks.lineStyle({ width: size * 0.06, color: 0x0a0716, alpha: 0.55, join: 'round' }).drawPolygon(this._poly(n, 0.12));
          L.marks.lineStyle({ width: size * 0.03, color: 0xffffff, alpha: 1, join: 'round' }).beginFill(0xffffff, 0.14).drawPolygon(this._poly(n, 0.12)).endFill();
        } else L.marks.lineStyle({ width: 3, color: 0xffffff, alpha: 0.85 }).drawPolygon(this._poly(n, 0.1));
      }
      const tally = this._tally();
      for (const [k, users] of tally) {
        const c = canvas.grid.getCenterPoint(parse(k));
        const win = this.countdown?.k === k;
        L.marks.lineStyle({ width: 5, color: win ? 0xc6ff3d : 0xff2fb4, alpha: 1 });
        L.marks.beginFill(win ? 0xc6ff3d : 0xff2fb4, 0.18).drawPolygon(this._poly(k, 0.06)).endFill();
        const size = canvas.grid.size;
        users.forEach((u, idx) => {
          const box = new PIXI.Graphics();
          const w = Math.min(size * .26, size * .84 / users.length - 3);
          const x = c.x - (users.length * (w + 3)) / 2 + idx * (w + 3);
          box.beginFill(Number(u.color ?? 0xff2fb4), 1).lineStyle({ width: 2, color: 0xffffff }).drawRect(x, c.y - w / 2, w, w).endFill();
          const t = new PIXI.Text((u.character?.name ?? u.name ?? '?').slice(0, 1).toUpperCase(), {
            fontFamily: 'VT323, monospace', fontSize: Math.round(w * 0.9), fill: 0xffffff, stroke: 0x0a1433, strokeThickness: 3,
          });
          t.anchor.set(0.5);
          t.position.set(x + w / 2, c.y);
          L.labels.addChild(box, t);
        });
      }
    }
    // conteúdo (só o mestre vê)
    if (gm && !this.asPlayer) {
      const col = { combate: 0xff2fb4, masmorra: 0xb07cff, npc: 0x59d8ff, assentamento: 0xffb38a, ruina: 0xb07cff, local: 0xc6ff3d };
      for (const [k, c] of Object.entries(content)) {
        if (!this._inside(k)) continue;
        const p = canvas.grid.getCenterPoint(parse(k));
        const rr = canvas.grid.size * 0.16;
        L.marks.lineStyle({ width: 3, color: 0x0a1433 }).beginFill(col[c.type] ?? 0xffffff, c.done ? 0.35 : 1).drawCircle(p.x, p.y - canvas.grid.size * 0.22, rr).endFill();
        const t = new PIXI.Text(c.done ? '✓' : (TYPES[c.type] ?? '?').slice(0, 1), { fontFamily: 'VT323, monospace', fontSize: Math.round(rr * 1.5), fill: 0x0a1433 });
        t.anchor.set(0.5);
        t.position.set(p.x, p.y - canvas.grid.size * 0.22);
        L.labels.addChild(t);
      }
      if (this.editor) {
        for (const [k, d] of Object.entries(st.threat)) {
          const p = canvas.grid.getCenterPoint(parse(k));
          const t = new PIXI.Text(`d${d}`, { fontFamily: 'VT323, monospace', fontSize: Math.round(canvas.grid.size * 0.28), fill: 0xffffff, stroke: 0x0a1433, strokeThickness: 4 });
          t.anchor.set(0.5);
          t.position.set(p.x, p.y + canvas.grid.size * 0.2);
          L.labels.addChild(t);
        }
      }
    }
  },
  _tick(dt) {
    const L = this.layer;
    if (!L || L.destroyed || !L.visible) return;
    dt = Number(dt?.deltaTime ?? dt) || 1;
    L.clouds.tilePosition.x += 0.12 * dt;
    L.clouds.tilePosition.y += 0.05 * dt;
  },
  _bindCanvas() {
    // 0.23.3: escuta o clique no elemento <canvas> do Foundry (fase de captura), não nos eventos PIXI do palco,
    // que no v14 não chegavam. Com uma ferramenta do editor ativa, o clique não passa para o Foundry
    // (sem retângulo de seleção nem arrastar token enquanto pinta).
    if (this._bound) return;
    this._bound = true;
    const board = () => canvas?.app?.view ?? document.getElementById('board');
    const world = (ev) => {
      try {
        if (typeof canvas.canvasCoordinatesFromClient === 'function') return canvas.canvasCoordinatesFromClient({ x: ev.clientX, y: ev.clientY });
        const r = board().getBoundingClientRect();
        return canvas.stage.toLocal(new PIXI.Point(ev.clientX - r.left, ev.clientY - r.top));
      } catch (err) {
        quiet('explore: ponto do clique', err);
        return null;
      }
    };
    const onBoard = (ev) => !streamOn() && !!canvas?.ready && ev.target === board();
    const editing = () => !streamOn() && !this.asPlayer && game.user.isGM && this.editor && this.tool !== 'off';
    document.addEventListener('pointerdown', (ev) => {
      if (this.asPlayer || ev.button !== 0 || !onBoard(ev) || !this.isMap()) return;
      const p = world(ev);
      if (!p) return;
      const k = keyOf(canvas.grid.getOffset(p));
      if (!this._inside(k)) return;
      if (editing()) {
        ev.stopPropagation();
        ev.preventDefault();
        this._painting = this.tool === 'paint' || this.tool === 'reveal';
        this._editHex(k);
        return;
      }
      this._clickHex(k);
    }, true);
    document.addEventListener('pointermove', (ev) => {
      if (!this._painting) return;
      if (!(ev.buttons & 1)) {
        this._painting = false;
        this._flushPaint();
        return;
      }
      ev.stopPropagation();
      const p = world(ev);
      if (p) this._editHex(keyOf(canvas.grid.getOffset(p)), true);
    }, true);
    document.addEventListener('pointerup', (ev) => {
      if (!this._painting) return;
      ev.stopPropagation();
      this._painting = false;
      this._flushPaint();
    }, true);
  },

  /* ------------------------------------------------------------ editor */
  _paintBuf: null,
  _editHex(k, drag = false) {
    if (!this._inside(k)) return;
    const st = this.state();
    if (this.tool === 'paint') {
      if(this.brush==='assentamento' || this.brush==='ruina'){
        this._painting=false;
        if(!drag) return this.contentDialog(k,true,this.brush==='ruina');
        return;
      }
      this._paintBuf ??= {};
      if ((this._paintBuf[k] ?? st.terrain[k]) === this.brush) return;
      this._paintBuf[k] = this.brush;
      const L = this.layer;
      const t = TERRAINS[this.brush];
      L?.terrainPaint.beginFill(t.color, 0.45).drawPolygon(this._poly(k, 0.04)).endFill();
      if (!drag) this._flushPaint();
      return;
    }
    if (this.tool === 'reveal') {
      this._revealBuf ??= new Map(); // hexágono → true (revelar) / false (esconder)
      const on = this._revealBuf.has(k) ? this._revealBuf.get(k) : st.visited.includes(k);
      if (drag && on) return;
      this._revealBuf.set(k, drag ? true : !on);
      if (!drag) this._flushPaint();
      return;
    }
    if (this.tool === 'threat') {
      const cur = Number(st.threat[k]) || 0;
      const idx = cur ? DICE.indexOf(cur) + 1 : 0;
      this.saveKeys('threat', { [k]: idx >= DICE.length ? null : DICE[idx] });
      return;
    }
    if (this.tool === 'content') return this.contentDialog(k);
    if (this.tool === 'party') return this.placeParty(k);
  },
  _flushPaint() {
    const paint = this._paintBuf;
    const reveal = this._revealBuf;
    this._paintBuf = null;
    this._revealBuf = null;
    if (paint && Object.keys(paint).length) this.saveKeys('terrain', paint);
    if (reveal?.size) {
      this._enqueue(() => {
        const vis = new Set(this.state().visited);
        for (const [k, on] of reveal) on ? vis.add(k) : vis.delete(k);
        return canvas.scene.update({ [`flags.${MODULE_ID}.${FLAG}.visited`]: [...vis] });
      });
    }
  },
  async placeParty(k) {
    let t = this.partyToken();
    if (!t) {
      const ctl = canvas.tokens.controlled[0];
      if (!ctl) return ui.notifications.warn('Coloque o token do Grupo na cena (ou selecione o token que representa o grupo) e clique de novo.');
      t = ctl;
    }
    const c = canvas.grid.getCenterPoint(parse(k));
    await t.document.update({ x: c.x - t.w / 2, y: c.y - t.h / 2 }, { animate: false });
    const st = this.state();
    await this.save({ party: t.id, travelPaid:false,travelLeft:0,routeDie:0,trail:[k], visited: st.visited.includes(k) ? st.visited : [...st.visited, k] });
  },
  async contentDialog(k,town=false,ruinBrush=false) {
    const c = this.content(k) ?? { type: 'combate', name: '', ref: '', actors: [], once: true, note: '' };
    const isTown=town || (!this.content(k) && this.terrainOf(k)==='assentamento');
    if(town && this.content(k) && !['ruina','assentamento'].includes(c.type)){
      ui.notifications.warn('Este hexágono já tem um evento. Altere o tipo no editor de conteúdo para substituí-lo.');
      return;
    }
    const ruin=town?ruinBrush:c.type==='ruina'||(!this.content(k) && this.terrainOf(k)==='ruina');
    const opts = Object.entries(TYPES).map(([v, l]) => `<option value="${v}" ${v === (ruin?'ruina':isTown?'assentamento':c.type) ? 'selected' : ''}>${l}</option>`).join('');
    const html = `<div class="osc-exp-form">
      <p class="hint">Hexágono ${esc(k)} · ${esc(TERRAINS[this.terrainOf(k)]?.label)}. Arraste da barra lateral para os campos.</p>
      <label>Tipo <select name="type">${opts}</select></label>
      <label>Nome que os jogadores veem <input name="name" value="${esc(c.name)}" placeholder="Ruína de Vesper"></label>
      <label>Porte do assentamento <select name="level">${Object.entries(Settlements.LEVELS).map(([i,l]) => `<option value="${i}" ${Number(i) === levelOf(c) ? 'selected' : ''}>${l.label}${l.inn ? ` (estalagem ${l.inn}z)` : ''}</option>`).join('')}</select></label>
      <label>Cena, diário ou ator ligado <input name="ref" value="${esc(c.ref)}" placeholder="arraste uma Cena, Diário ou Ator"></label>
      <label>Criaturas do combate (uma por linha) <textarea name="actors" rows="3" placeholder="arraste atores aqui">${esc((c.actors ?? []).join('\n'))}</textarea></label>
      <label>Nota só do mestre <textarea name="note" rows="2">${esc(c.note ?? '')}</textarea></label>
      <label class="row"><input type="checkbox" name="once" ${c.once !== false ? 'checked' : ''}> Acontece uma vez só</label>
      ${c.done ? '<label class="row"><input type="checkbox" name="reset"> Já aconteceu: reativar</label>' : ''}
    </div>`;
    const res = await Janela.wait({
      window: { title: isTown?'Configurar local':'Conteúdo do hexágono' },
      content: html,
      buttons: [
        { action: 'save', label: 'Salvar', default: true, callback: (_e, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object },
        { action: 'del', label: 'Remover', callback: () => 'del' },
        { action: 'cancel', label: 'Cancelar', callback: () => null },
      ],
      render: (_ev, dlg) => {
        const el = dlg?.element ?? _ev?.target?.element;
        const type=el?.querySelector('select[name="type"]');
        if(type){
          const show=()=>{
            for(const name of ['actors','once','level']){
              const row=el.querySelector('[name="'+name+'"]')?.closest('label');
              if(row){
                row.hidden=name==='level'?type.value!=='assentamento':['assentamento','ruina'].includes(type.value);
                row.style.display=row.hidden?'none':'';
              }
            }
          };
          type.addEventListener('change',show);
          show();
        }
        const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
        el?.querySelectorAll('input[name="ref"], textarea[name="actors"]').forEach((f) => {
          f.addEventListener('dragover', (e) => e.preventDefault());
          f.addEventListener('drop', (e) => {
            e.preventDefault();
            const d = TE.getDragEventData(e);
            if (!d?.uuid) return;
            if (f.tagName === 'TEXTAREA') f.value = `${f.value.trim()}\n${d.uuid}`.trim();
            else f.value = d.uuid;
          });
        });
      },
    });
    if (!res) return;
    if(res==='del'){
      if(['assentamento','ruina'].includes(this.terrainOf(k))) await this.saveKeys('terrain',{[k]:DEFAULT_TERRAIN});
      return this.setContent(k,null);
    }
    const data = {
      type: res.type,
      name: String(res.name ?? '').trim() || TYPES[res.type],
      ref: String(res.ref ?? '').trim(),
      actors: String(res.actors ?? '').split(/\s+/).map((s) => s.trim()).filter(Boolean),
      note: String(res.note ?? ''),
      once: ['assentamento','ruina','npc'].includes(res.type) ? false : !!res.once,
      done: res.reset ? false : !!c.done,
      level: res.type==='assentamento'?Number(res.level ?? 2):null,
      npcs: c.npcs,
    };
    if(['assentamento','ruina'].includes(data.type)) await this.saveKeys('terrain',{[k]:data.type});
    else if(['assentamento','ruina'].includes(this.terrainOf(k))) await this.saveKeys('terrain',{[k]:DEFAULT_TERRAIN});
    await this.setContent(k, data);
  },
  async battleDialog() {
    const map = { ...(setting('exploreBattle') ?? {}) };
    const scenes = game.scenes.filter((s) => !s.getFlag(MODULE_ID, FLAG)?.on);
    // 0.24.0: uma cena de dia e outra de noite por terreno (e para masmorra); formato antigo = mesma nas duas
    const cur = (k, when) => (typeof map[k] === 'string' ? map[k] : map[k]?.[when] ?? '');
    const sel = (k, when) => {
      const o = scenes.map((s) => `<option value="${s.uuid}" ${cur(k, when) === s.uuid ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
      return `<select name="${k}.${when}"><option value="">${when === 'day' ? '(a própria cena do mapa)' : '(a mesma do dia)'}</option>${o}</select>`;
    };
    const rows = Object.entries(this._places()).map(([k, l]) => `<div class="osc-xbattle-row"><b>${esc(l)}</b><label>Dia ${sel(k, 'day')}</label><label>Noite ${sel(k, 'night')}</label></div>`).join('');
    const res = await Janela.wait({
      window: { title: 'Cena de batalha por terreno' },
      position: { width: 640 },
      content: `<div class="osc-exp-form"><p class="hint">Combate num hexágono sem cena própria abre a cena do terreno. À noite (noite e madrugada) usa a cena da noite, se houver.</p>${rows}</div>`,
      buttons: [{ action: 'save', label: 'Salvar', default: true, callback: (_e, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object }, { action: 'cancel', label: 'Cancelar', callback: () => null }],
    });
    if (!res) return;
    const out = {};
    for (const k of Object.keys(this._places())) {
      const day = String(res[`${k}.day`] ?? '');
      const night = String(res[`${k}.night`] ?? '');
      if (day || night) out[k] = { day, night };
    }
    await game.settings.set(MODULE_ID, 'exploreBattle', out);
  },

  /* ------------------------------------------------------------ evento e cena */
  async openEvent(k, ct, roll) {
    const kind = ct ? ct.type : roll?.kind;
    const title = ct ? ct.name : kind === 'perigo' ? 'PERIGO' : kind === 'descoberta' ? 'DESCOBERTA' : 'SEM INCIDENTES';
    const top = ct ? (ct.type === 'assentamento' ? 'VOCÊS CHEGARAM A' : 'VOCÊS ENCONTRARAM') : `VIAGEM · d${roll.die} → ${roll.total}`;
    let sub = ct ? TYPES[ct.type] : kind === 'perigo' ? 'Como o grupo pode evitar o perigo?' : kind === 'descoberta' ? 'O que o grupo encontrou pelo caminho?' : 'O grupo pode seguir viagem.';
    if (ct?.type === 'assentamento') sub = Settlements.pub(ct).label;
    // 0.24.0: combate ligado sem fichas e sem cena = encontro gerado pelo terreno (o mestre confere antes)
    if(kind==='ruina') sub='Acampamento nos ermos · o mestre avalia se há abrigo sem risco de ataque.';
    const genFight = ct?.type === 'combate' && !ct.actors?.length && !ct.ref;
    const canOpen = !!ct && !genFight && (!!ct.ref || (ct.type === 'combate' && ct.actors?.length));
    // 0.25.0: assentamento e NPC não abrem a cena sozinhos (o card é o lugar)
    const place = ct?.type === 'assentamento' || ct?.type === 'npc';
    if (place && game.user.isGM) {
      try { ct=await this._ensureNpcs(k,ct); }
      catch(err){console.warn('OtherSide | moradores',err);ct={...ct,npcs:ct.npcs??[]};}
    }
    const ev = { t: 'xevent', s: canvas.scene.id, k, kind, title, top, sub, auto: 0, grimoire: roll?.kind ? roll.grimoire : [], pub: place ? this._pub(ct) : null };
    this.planning = false;
    this.event = { ...ev, ct, roll, canOpen, enc:null, te:null };
    Bus.emit(ev.t, ev);
    this._showEvent(ev);

    clearTimeout(this._autoTimer);

  },

  /* ------------------------------------------------------------ 0.26.0: masmorra por cenas */
  dgx: null, // só no mestre: { room, enc, te } da sala atual
  _te() {
    return this.event?.te ?? (this.state().dg ? this.dgx?.te : null) ?? null;
  },
  _dgCt() {
    const p = this.state().dg;
    const ct = p ? this.content(p.k) : null;
    return ct?.dg ? { k: p.k, ct, dg: ct.dg } : null;
  },
  async _dgSave(k, ct, dg) {
    const out = { ...ct, dg };
    await this.setContent(k, out);
    await this.save({ dg: Dungeons.pub(dg, k, ct.name) });
    this.refresh();
  },
  async enterDungeon(style) {
    const e = this.event;
    if (!game.user.isGM || !e?.ct) return;
    const { k, ct } = e;
    const dg = ct.dg && !Dungeons.cleared(ct.dg) ? ct.dg : Dungeons.generate(Dungeons.themeFor(this.terrainOf(k)), style);
    this.closeEvent();
    this.dgx = null;
    await this._log(`Entrou na masmorra: ${ct.name}`);
    await this._dgSave(k, { ...ct, once: false }, dg);
  },
  _dgRoomExtra(dg) {
    const r = dg.rooms[dg.cur];
    if (!r) return '';
    const heroes = this.heroes();
    if (this.dgx?.room !== r.id) {
      const kind = r.kind === 'armadilha' || r.kind === 'obstaculo' ? 'perigo' : r.kind === 'tesouro' ? 'descoberta' : null;
      this.dgx = { room: r.id, enc: null, te: kind ? TravelEvents.fresh(kind, heroes) : null };
      if (kind === 'descoberta') TravelEvents.tables().then((t) => (this._teTables = t));
    }
    let out = '';
    if (this.dgx.te) out += TravelEvents.html(this.dgx.te, heroes, this._teTables ?? []);
    if (r.kind === 'combate' || (r.kind === 'foco' && dg.focus.kind === 'antagonista')) {
      out += this.dgx.enc ? Encounters.html(this.dgx.enc, TERRAINS[this.dgx.enc.place]?.label ?? 'Masmorra') : '<div class="osc-xev-btns"><button class="osc-xb" data-x="enc-new">GERAR COMBATE DA MASMORRA</button></div>';
    }
    return out;
  },
  async _dgEnc(opts = {}) {
    const prev = this.dgx.enc;
    const diff = opts.diff ?? prev?.diff;
    const enc = await Encounters.build({ place: opts.place ?? prev?.place ?? DUNGEON, night: this.clock().per >= 2, diff, heroes: this.heroes(), previous: prev, theme: opts.theme, allies: opts.allies, threat: opts.threat, origin: opts.origin });
    this.dgx = { ...this.dgx, enc };
    this.refresh();
  },
  async _dgFight() {
    const d = this._dgCt();
    const enc = this.dgx.enc;
    const actors = await Encounters.materialize(enc);
    if (!actors.length) return ui.notifications.warn('Otherside: não consegui criar as criaturas do encontro.');
    // O mestre marca a conclusão da sala após resolver a cena.
    const result=await this._startCombat({type:'combate',name:'Masmorra',actors,generated:true,place:enc.place,night:enc.night},null,d.k,{
      dgx:this.dgx,log:{...this._now(),txt:'Combate na masmorra: '+[...new Set(enc.entries.map(x=>x.name))].join(', ')}
    });
    this.dgx=null;
    return result;
  },
  async _dgNote(v) {
    const d = this._dgCt();
    if (!d || !game.user.isGM) return;
    const rooms = d.dg.rooms.map((x, i) => (i === d.dg.cur ? { ...x, gm: String(v) } : x));
    await this.setContent(d.k, { ...d.ct, dg: { ...d.dg, rooms } });
  },
  async _dgAction(a, b = null) {
    const d = this._dgCt();
    if (!d) return;
    const { k, ct } = d;
    let dg = foundry.utils.deepClone(d.dg);
    const v = Number(b?.dataset?.v);
    const full = dg.clocks.filter((c) => c.filled >= c.size).map((c) => c.id);
    if (a === 'dg-next' && dg.rooms[dg.cur + 1]) {
      dg.cur += 1;
      dg.rooms[dg.cur].revealed = true;
      if (dg.rooms[dg.cur].kind === 'foco') dg.focus.revealed = true;
      await this._log(`Masmorra: ${dg.rooms[dg.cur].title}`);
    } else if (a === 'dg-prev' && dg.cur > 0) dg.cur -= 1;
    else if (a === 'dg-done') dg.rooms[dg.cur].done = !dg.rooms[dg.cur].done;
    else if (a === 'dg-clk' && dg.clocks[v]) {
      const c = dg.clocks[v];
      c.filled = Math.max(0, Math.min(c.size, c.filled + Number(b.dataset.d)));
    } else if (a === 'dg-addclk') {
      const name = await Janela.prompt({
        window: { title: `Novo relógio de perigo (${v} seções)` },
        content: '<input name="n" placeholder="ex.: monstros errantes" autofocus>',
        ok: { callback: (_e, btn) => btn.form.elements.n.value },
        rejectClose: false,
      });
      if (!name) return;
      dg.clocks.push({ id: foundry.utils.randomID(8), name: String(name), size: v || 6, filled: 0 });
    } else if (a === 'dg-search') {
      const heroes = this.heroes();
      TravelEvents.groupCheck(this.dgx?.te ?? TravelEvents.fresh('perigo', heroes), heroes[0]);
      ui.notifications.info('Otherside: vasculhar gasta tempo e faz barulho. O mestre decide se algum relógio avança.');
      return;
    } else if (a === 'dg-rest') {
      ui.notifications.info('O mestre decide quais relógios avançam durante o descanso (LB p.111).');
    } else if (a === 'dg-regen') {
      const ok = await Janela.confirm({ window: { title: 'Outra masmorra' }, content: '<p>Sortear outra masmorra do mesmo tema? O progresso desta se perde.</p>', rejectClose: false });
      if (!ok) return;
      dg = Dungeons.generate(dg.theme, dg.style);
      this.dgx = null;
    } else if (a === 'dg-exit') {
      const cleared = Dungeons.cleared(dg);
      await this.setContent(k, { ...ct, dg: cleared ? null : dg, done: cleared });
      await this.save({ dg: null });
      this.dgx = null;
      await this._log(cleared ? `Masmorra concluída: ${ct.name}` : `Saiu da masmorra: ${ct.name}`);
      const t = this.partyToken();
      if (t) this._emitPan(t.center, 1);
      return this.refresh(true);
    }
    const nowFull = dg.clocks.filter((c) => c.filled >= c.size && !full.includes(c.id));
    for (const c of nowFull) {
      await ChatMessage.create({ speaker: { alias: 'Masmorra' }, content: `<div class="osc-exp-chat"><b>RELÓGIO CHEIO: ${esc(c.name)}</b><p>A ameaça acontece por completo agora.</p></div>` });
    }
    await this._dgSave(k, ct, dg);
    if (a === 'dg-rest') Hooks.callAll(`${MODULE_ID}.interlude`, 'ermos');
  },
  _dgReward() {
    const heroes = this.heroes();
    const level = partyLevel(heroes);
    return `<div class="osc-xte-k">Recompensas (LB p.264, nível ${level}, ${heroes.length} PJ): use a tabela do tesouro; o coração costuma guardar o maior prêmio.</div>`;
  },

  /* ------------------------------------------------------------ 0.25.0: lugar e personagens */
  _pub(ct) {
    return {
      set: ct.type === 'assentamento' ? Settlements.pub(ct) : null,
      npcs: (ct.npcs ?? []).filter((n) => n.known).map((n) => NpcGen.pub(n)),
    };
  },
  async _ensureNpcs(k, ct) {
    if (Array.isArray(ct.npcs)) return ct;
    const npcs = [];
    for (const u of ct.actors ?? []) {
      const n = await NpcGen.fromActor(u);
      if (n) npcs.push(n);
    }
    if(ct.type==='npc' && !npcs.length) npcs.push(await NpcGen.generate());
    const out = { ...ct, npcs };
    await this.setContent(k, out);
    return out;
  },
  async _saveCt(ct) {
    const e = this.event;
    if (!e) return;
    await this.setContent(e.k, ct);
    const sub = ct.type === 'assentamento' ? Settlements.pub(ct).label : this.event.sub;
    this.event = { ...this.event, ct, sub, pub: this._pub(ct) };
    Bus.emit('xevent', { ...this._bare(), pub: this.event.pub });
    this.refresh();
  },
  _bare() {
    return { ...this.event, ct: undefined, roll: undefined, enc: undefined, te: undefined, idea:undefined };
  },
  async _placeAction(a, b) {
    const e = this.event;
    const ct = e?.ct;
    if (!ct) return;
    const heroes = this.heroes();
    const party = this.purse();
    const npcs = [...(ct.npcs ?? [])];
    const i = npcs.findIndex((n) => n.id === b.dataset.v);
    if(a==='set-type' && ct.type==='assentamento' && levelOf({level:b.dataset.v})) return this._saveCt({...ct,level:Number(b.dataset.v)});
    if (a.startsWith('set-')) {
      return Settlements.action(a, ct, party, heroes, async before => {
        await this.rest();
        this.closeEvent();
        Hooks.call(`${MODULE_ID}.interlude`, 'assentamento', { rested: true, before });
      });
    }
    if (a === 'npc-add') return this._saveCt({ ...ct, npcs: [...npcs, await NpcGen.generate()] });
    if (a === 'npc-all') {
      const out = [];
      for (const n of npcs) out.push(await NpcGen.generate(n));
      return this._saveCt({ ...ct, npcs: out });
    }
    if (i < 0) return;
    const n = npcs[i];
    if (a === 'npc-known') npcs[i] = { ...n, known: !n.known };
    else if (a === 'npc-fix') npcs[i] = { ...n, fixed: !n.fixed };
    else if (a === 'npc-re') npcs[i] = await NpcGen.generate({ ...n, fixed: false }).then((x) => ({ ...x, fixed: n.fixed && !!n.actor }));
    else if (a === 'npc-del') npcs.splice(i, 1);
    else if (a === 'npc-sheet') return (await fromUuid(n.actor).catch(() => null))?.sheet?.render(true);
    if (a === 'npc-known' && !n.known) await this._log(`Conheceram ${n.name} (${n.role})`);
    return this._saveCt({ ...ct, npcs });
  },
  async _dropNpc(uuid) {
    const ct = this.event?.ct;
    if (!ct || !game.user.isGM) return;
    const n = await NpcGen.fromActor(uuid);
    if (!n) return ui.notifications.warn('Otherside: arraste uma ficha de ator.');
    return this._saveCt({ ...ct, npcs: [...(ct.npcs ?? []), n] });
  },
  async _log(txt) {
    await this.save({ log: [...this.state().log, { ...this._now(), txt }].slice(-40) });
  },
  async _teAction(a, b) {
    // no Leque a escolha vem no próprio botão; os campos só existem com o painel clássico aberto
    const te = this._te();
    const field = b.dataset.te;
    if (field) te[field] = field === 'ip' || field === 'zenit' ? Number(b.dataset.v) || 0 : b.dataset.v;
    else TravelEvents.read(this.root, te);
    if (a === 'te-set') return this.refresh();
    const heroes = this.heroes();
    if (a === 'te-who') {
      te.off = te.off.includes(b.dataset.v) ? te.off.filter((x) => x !== b.dataset.v) : [...te.off, b.dataset.v];
      return this.refresh();
    }
    if (a === 'te-gc') {
      await TravelEvents.groupCheck(te, heroes.find((h) => h.id === te.leader) ?? heroes[0]);
      return this.refresh();
    }
    if (a === 'te-dmg') await TravelEvents.damage(te, heroes, Number(b.dataset.v) || 0);
    else if (a === 'te-status') await TravelEvents.status(te, heroes);
    else if (a === 'te-ip') await TravelEvents.ip(te, heroes);
    else if (a === 'te-zenit') await TravelEvents.zenit(te, this.purse(), heroes);
    else if (a === 'te-table') await TravelEvents.table(te);
    else if (a === 'te-rest' && this.state().dg) return this._dgAction('dg-rest');
    else if (a === 'te-rest') {
      await Settlements.action('set-safe',{place:'ermos'},null,heroes,async before=>{
        await this.rest();
        this.closeEvent();
        Hooks.call(`${MODULE_ID}.interlude`, 'ermos', {rested:true,before});
      });
    }
    return this.refresh();
  },
  _places() {
    return { ...Object.fromEntries(Object.entries(TERRAINS).map(([k, t]) => [k, t.label])), [DUNGEON]: 'Masmorra' };
  },
  async _buildEnc(opts = {}) {
    if (!this.event && this.state().dg && this.dgx) return this._dgEnc(opts);
    const e = this.event;
    if (!e || !game.user.isGM) return;
    const prev = e.enc;
    const place = opts.place ?? prev?.place ?? (e.ct?.type === 'masmorra' ? DUNGEON : this.terrainOf(e.k));
    const diff = opts.diff ?? prev?.diff;
    clearTimeout(this._autoTimer);
    const enc = await Encounters.build({ place, night: this.clock().per >= 2, diff, heroes: this.heroes(), previous: prev, theme: opts.theme, allies: opts.allies, threat: opts.threat, origin: opts.origin });
    if (this.event !== e && this.event?.k !== e.k) return;
    this.event = { ...this.event, enc, auto: 0 };
    this.refresh();
  },
  /** Criar monstro: numa proposta de encontro ele entra nela; fora disso, segue para o Preparar combate. */
  async _forge() {
    const holder = this.event?.enc ? this.event : this.dgx?.enc ? this.dgx : null;
    const enc = holder?.enc;
    if (!enc) return openForge();
    const made = await openForge({ ...enc, herois: this.heroes(), escolher: true });
    if (!made?.usar) return;
    const novo = Encounters.withForged(enc, made.actor, made.copies);
    if (this.event?.enc === enc) this.event = { ...this.event, enc: novo };
    else if (this.dgx?.enc === enc) this.dgx = { ...this.dgx, enc: novo };
    else return ui.notifications.info(`O encontro mudou. ${made.actor.name} ficou salva na pasta OtherSide · Forja.`);
    this.refresh();
  },
  async _fightEnc() {
    if (!this.event && this.state().dg && this.dgx?.enc) return this._dgFight();
    const e = this.event;
    const enc = e?.enc;
    if (!enc?.entries?.length || !game.user.isGM) return;
    const actors = await Encounters.materialize(enc);
    if (!actors.length) return ui.notifications.warn('Otherside: não consegui criar as criaturas do encontro.');
    if(this.event!==e)throw Error('O evento mudou. Confira a seleção.');
    return this._startCombat({type:'combate',name:'Encontro',actors,generated:true,place:enc.place,night:enc.night},null,e.k,{
      event:e, consume:!!e.ct && e.ct.once!==false,
      log:{...this._now(),txt:'Combate: '+[...new Set(enc.entries.map(x=>x.name))].join(', ')}
    });
  },
  _showEvent(ev) {
    this.event = game.user.isGM ? {...(this.event ?? {}),...ev} : {...ev};
    if(ev.top?.startsWith('VIAGEM ·')) this.lastTravel=ev.top+' · '+ev.title;
    this.refresh();
    if(ev.pub || ev.kind==='combate'){
      const c=canvas.grid.getCenterPoint(parse(ev.k));
      canvas.animatePan({x:c.x,y:c.y,duration:500});
    }
  },
  closeEvent(emit = true) {
    clearTimeout(this._autoTimer);
    this.event = null;
    this._evKey = null;
    if (emit && game.user.isGM) Bus.emit('xclose', { s: canvas?.scene?.id });
    this.refresh();
  },
  async rerollCarto(actorId) {
    const e = this.event;
    if (!e?.roll || !game.user.isGM) return;
    clearTimeout(this._autoTimer);
    const heroes = this.heroes();
    const owner=heroes.find(h=>h.id===actorId && buffs(h).some(b=>b.key==='map'));
    if(!owner) return;
    await this.travelRoll(e.roll.base,travelMods(heroes),heroes,true,async roll=>{
      await owner.setFlag(MODULE_ID,'camp',buffs(owner).filter(b=>b.key!=='map'));
      await this.openEvent(e.k,null,roll);
      if(this.event) this.event.arrival=e.arrival;
      await this._logRoll(roll,true);
    });
  },
  async openScene() {
    const e = this.event;
    if (!game.user.isGM || !e?.ct) return this.closeEvent();
    const { ct, k } = e;
    if (ct.type==='combate'){
      const ref=ct.ref ? await fromUuid(ct.ref) : null;
      if(ct.ref && !ref)throw Error('Referência do encontro indisponível.');
      if(this.event!==e)throw Error('O evento mudou.');
      return this._startCombat(ct,ref,k,{event:e,consume:ct.once!==false,log:{...this._now(),txt:'Combate: '+ct.name}});
    }
    this.closeEvent();
    const mapScene = canvas.scene;
    await game.settings.set(MODULE_ID, 'exploreReturn', { scene: mapScene.id, k });
    if (ct.once !== false) await this.setContent(k, { ...ct, done: true });
    const log = [...this.state().log, { ...this._now(), txt: `${TYPES[ct.type]}: ${ct.name}` }].slice(-40);
    await this.save({ log });
    const ref = ct.ref ? await fromUuid(ct.ref).catch(() => null) : null;
    if (ref?.documentName === 'Scene') return ref.activate();
    if (ref?.documentName === 'JournalEntry' || ref?.documentName === 'JournalEntryPage') {
      ref.sheet?.render(true);
      const J = foundry.documents?.collections?.Journal ?? globalThis.Journal;
      try {
        await J?.show?.(ref.parent ?? ref, { force: true });
      } catch (err) {
        quiet('explore: o mestre mostra pelo diário', err);
      }
      return;
    }
    if (ref?.documentName === 'Actor') return ref.sheet?.render(true);
  },
  async _startCombat(ct,ref,k,context) {
    return startEncounter(this,ct,ref,k,context);
  },
  async _afterCombat(combat) {
    if (!isActiveGM() || !combat.started && !(combat.round>0)) return;
    const origin = combat.getFlag(MODULE_ID, 'origin');
    const arena = combat.scene?.id;
    if (!origin || !arena) return;
    setTimeout(() => {
      if (canvas.scene?.id === arena && setting('exploreReturn')?.scene === origin && !game.combat?.started &&
          (!setting('exploreReturn')?.attempt || setting('exploreReturn').combat===combat.id))
        this.goBack().catch(err=>ui.notifications.error(err.message));
    }, 8000);
  },
  async goBack() {
    const ret = setting('exploreReturn') ?? {};
    const scene = game.scenes.get(ret.scene);
    if (!scene || !game.user.isGM) return;
    if(changingEncounter() || this._returning)return;
    if(ret.attempt && ret.phase!=='live') return cancelEncounter(this,ret);
    if(ret.attempt && game.combats.get(ret.combat)) throw Error('Encerre o combate antes de voltar.');
    this._returning=true;
    try{
      await enterScene(scene);
      if(ret.attempt)await finishReturn(ret);
      else await game.settings.set(MODULE_ID,'exploreReturn',{});
    }finally{this._returning=false;}
    const t = this.partyToken();
    if (t) this._emitPan(t.center, 1);
    if(ret.arrival && ret.arrival===this.partyHex()) await this.arrive(ret.arrival);
  },
  _now() {
    const c = this.clock();
    return { d: c.day, p: c.per };
  },
  _emitPan(c, scale) {
    canvas.animatePan({ x: c.x, y: c.y, scale, duration: 800 });
    Bus.emit('xpan', { s: canvas.scene.id, x: c.x, y: c.y, scale });
  },
  /** Escala da mesa: quantos hexágonos o grupo anda a pé em um dia de Viagem. */
  setPace(n) {
    return this.save({ hexPerDay: hexPerDay({ hexPerDay: n }), pace: true, travelPaid: false, travelLeft: 0, routeDie: 0 });
  },
  async advance(hours) {
    if (!game.user.isGM) return;
    await game.time.advance(hours * HOUR);
  },
  async rest(scene = canvas.scene) {
    if (!game.user.isGM) return;
    const st = this.state(scene);
    const dt = this.elapsed(scene);
    // o descanso fecha o dia: o grupo acorda na manhã seguinte. Quem para ainda de manhã perde só um período
    const now = dt % (24 * HOUR);
    const next = now < 6 * HOUR ? dt + 6 * HOUR : dt - now + 24 * HOUR;
    await game.time.advance(next - dt);
    const log = [...st.log, { d: Math.floor(next / (24 * HOUR)) + 1, p: Math.floor((next % (24 * HOUR)) / (6 * HOUR)), txt: 'O grupo descansou' }].slice(-40);
    await this.save({ carto: false, log, routeDie: 0, travelPaid:false,travelLeft:0 }, scene);
  },

  /* ------------------------------------------------------------ socket */
  _onSocket(msg) {
    if (!msg?.t?.startsWith?.('x')) return;
    if (msg.s && msg.s !== canvas?.scene?.id) return;
    switch (msg.t) {
      case 'xvote':
        return this._applyVote(msg.u, msg.k);
      case 'xcount':
        this.countdown = msg.c;
        return this.refresh(true);
      case 'xclear':
        this.votes.clear();
        this.countdown = null;
        return this.refresh(true);
      case 'xtravel':
        return this._notifyRoll(msg);
      case 'xevent':
        return this._showEvent(msg);
      case 'xclose':
        return this.closeEvent(false);
      case 'xpan':
        return canvas.animatePan({ x: msg.x, y: msg.y, scale: msg.scale, duration: 800 });
      default:
    }
  },

  /* ------------------------------------------------------------ HUD */
  async _onClick(ev) {
    const b = ev.target.closest?.('[data-x]');
    if (!b || streamOn()) return;
    const a = b.dataset.x;
    if (a === 'lq-route' && lequeOn()) return this._clickHex(b.dataset.v);
    const gm = game.user.isGM;
    if (a === 'lq-transport' && gm) return this.save({ transport: b.dataset.v });
    if (a === 'lq-pace' && gm) return this.setPace(b.dataset.v);
    if(a==='town' && !gm && !streamOn() && this.event?.pub?.set){
      return Settlements.visit(b.dataset.v,this.event.pub.set,this.heroes(),this.event.title);
    }
    if (a === 'editor' && gm) {
      this.editor = !this.editor;
      if (!this.editor) this.tool = 'off';
      return this.refresh(true);
    }
    if (a === 'tool' && gm) {
      this.tool = this.tool === b.dataset.v ? 'off' : b.dataset.v;
      return this.refresh(true);
    }
    if (a === 'brush' && gm) {
      this.brush = b.dataset.v;
      this.tool = 'paint';
      return this.refresh(true);
    }
    if (a === 'asplayer' && gm) {
      this.asPlayer = !this.asPlayer;
      return this.refresh(true);
    }
    if (a === 'battle' && gm) return this.battleDialog();
    if (a === 'lock' && gm) return this.save({ locked: !this.state().locked });
    if (a === 'period' && gm) return this.advance(6);
    if(a==='ruin-camp' && gm && this.event?.kind==='ruina'){
      this.closeEvent();
      return Hooks.callAll(`${MODULE_ID}.interlude`, 'ermos');
    }
    if (a === 'rest' && gm) {
      if(this.event?.kind==='ruina') this.closeEvent();
      if(this.event?.roll) return ui.notifications.info('Conclua o teste de viagem antes de acampar.');
      const k=this.partyHex();
      if(k && (this.content(k)?.type==='assentamento'||this.terrainOf(k)==='assentamento')) return this.arrive(k,true);
      return Hooks.callAll(`${MODULE_ID}.interlude`, 'ermos');
    }
    if (a === 'interlude' && gm) return Hooks.call(`${MODULE_ID}.interlude`, this.partyHex() && this.terrainOf(this.partyHex()) === 'assentamento' ? 'assentamento' : 'ermos');
    if (a === "roll" && gm) {
      if(this.event || this.rolling) return ui.notifications.info("Conclua o evento atual antes de rolar outra viagem.");
      if (!this.partyHex()) return ui.notifications.warn('Defina o grupo no mapa antes de viajar.');
      this.planning = !this.planning;
      return this.refresh();
    }
    if (a === 'travel-die' && gm && (this.planning || lequeOn()) && !this.event && !this.rolling) {
      const die = Number(b.dataset.v);
      const here = this.partyHex();
      if (!here || !DICE.includes(die)) return;
      if(this.state().travelPaid)return ui.notifications.info('Este trecho já teve teste de viagem.');
      return this._testTravel(here,die);
    }
    if(a==='situation' && gm && this.event?.roll?.kind){
      const event=this.event;
      const die=await new (globalThis.foundry?.dice?.Roll ?? globalThis.Roll)('1d20').evaluate();
      if(this.event!==event) return;
      event.idea=travelIdea(event.kind,die.total);
      return this.refresh();
    }
    if(a==='share-idea' && gm && this.event?.idea){
      this.event.sub=this.event.idea;
      delete this.event.idea;
      Bus.emit('xevent',this._bare());
      return this.refresh();
    }
    if (a === 'travel-tools' && gm && this.event?.roll?.kind) {
      const event = this.event;
      if (event.kind === 'descoberta') this._teTables = await TravelEvents.tables();
      event.te ??= TravelEvents.fresh(event.kind,this.heroes());
      event.expanded = !event.expanded;
      return this.refresh();
    }
    if (a === 'cancel-plan' && gm) { this.planning = false; return this.refresh(); }
    if (a === 'open' && gm) return this.openScene().catch(err=>ui.notifications.error(err.message));
    if (a === 'hold' && gm) {
      clearTimeout(this._autoTimer);
      this.event = { ...this.event, auto: 0 };
      Bus.emit('xevent', this._bare());
      return this.refresh();
    }
    if(a==='close'){
      const arrival=this.event?.arrival;
      this.closeEvent(gm);
      if(gm && arrival) return this.arrive(arrival);
      return;
    }
    if (a === 'carto' && gm && !this.rolling && this.event?.roll?.cartoOk) {
      this.rolling = true;
      try { await this.rerollCarto(b.dataset.v); } finally { this.rolling = false; }
      return;
    }
    if ((a === 'enc-new' || a === 'enc-re') && gm) return this._buildEnc();
    if (a === 'enc-diff' && gm) return this._buildEnc({ diff: b.dataset.v });
    if(a==='forge'&&gm)return this._forge();
    if(a==='enc-settings'&&gm){
      const enc=this.event?.enc??this.dgx?.enc;
      if(!enc)return;
      const opts=await Encounters.configure(enc);
      if(opts&&enc===(this.event?.enc??this.dgx?.enc))return this._buildEnc(opts);
      return;
    }
    if (a === 'themes' && gm) return Encounters.chooseTheme(undefined,true);
    if (a === 'enc-theme' && gm) {
      const enc=this.event?.enc ?? this.dgx?.enc;
      if(!enc) return;
      const theme=await Encounters.chooseTheme(enc.theme);
      if(theme && enc===(this.event?.enc ?? this.dgx?.enc)) return this._buildEnc({theme});
      return;
    }
    if ((a === 'enc-pool' || a === 'enc-theme-list') && gm) {
      const enc=this.event?.enc ?? this.dgx?.enc;
      if(!enc) return;
      const key=enc.theme?.id?'tema-'+enc.theme.id:null;
      const saved=await Encounters.poolDialog(a==='enc-theme-list' && key?key:enc.place,this._places(),this.heroes(),enc.threat);
      if(saved && (saved===key || saved===enc.place) &&
          enc===(this.event?.enc ?? this.dgx?.enc)) return this._buildEnc();
      return;
    }
    if (a === 'enc-place' && gm) {
      const enc=this.event?.enc ?? this.dgx?.enc;
      const key=this.event?.k ?? this._dgCt()?.k;
      return this._buildEnc({place:enc?.place===DUNGEON ? this.terrainOf(key) : DUNGEON});
    }
    if (a === 'enc-go' && gm && !this._launching) {
      this._launching = true;
      try { await this._fightEnc(); }
      catch (err) { ui.notifications.error('OtherSide · ' + err.message); }
      finally { this._launching = false; }
      return;
    }
    if (a.startsWith('te-') && gm && this._te()) return this._teAction(a, b);
    if (a === 'dg-enter' && gm) return this.enterDungeon(b.dataset.v);
    if (a.startsWith('dg-') && gm) return this._dgAction(a, b);
    if ((a.startsWith('set-') || a.startsWith('npc-')) && gm && this.event?.ct) return this._placeAction(a, b);
    if (a === 'pools' && gm) return Encounters.poolDialog(this.brush in TERRAINS ? this.brush : DEFAULT_TERRAIN, this._places(), this.heroes());
    if(a==='return-map'&&gm&&!game.combat?.started&&!setting('staging')?.scene&&!setting('exploreReturn')?.scene){
      const map=game.scenes.get(b.dataset.v);
      if(map?.getFlag(MODULE_ID,'explore')?.on)return enterScene(map).catch(err=>ui.notifications.error(err.message));
    }
    if (a === 'back' && gm) return this.goBack().catch(err=>ui.notifications.error(err.message));
  },

  refresh(redraw = false) {
    if (!this.root) return;
    Shell.refresh();
    if (redraw) this._redrawLayer();
    const ret = setting('exploreReturn') ?? {};
    const map = this.isMap();
    const combat = game.combat?.started && game.combat?.scene?.id === canvas?.scene?.id;
    const arena=canvas.scene?.getFlag(MODULE_ID,'stageKind')==='arena';
    const maps=arena&&!ret.scene&&game.user.isGM&&!streamOn()&&!game.combat?.started&&!setting('staging')?.scene?
      game.scenes.filter(s=>s.id!==canvas.scene.id&&s.getFlag?.(MODULE_ID,'explore')?.on):[];
    const showBack = canvas.scene?.getFlag(MODULE_ID, "stageKind") !== "camp" && !streamOn() && game.user.isGM && (!map || (ret.attempt && ret.phase==='live' && !game.combats.get(ret.combat))) && ret.scene && !combat && !setting('staging')?.scene;
    if (!map && !showBack && !maps.length) {
      this.root.replaceChildren();
      this.root.hidden = true;
      Shell.center('explore', null, false);
      return;
    }
    this.root.hidden = false;
    const sb = document.querySelector('#sidebar')?.getBoundingClientRect();
    const sc = document.querySelector('#scene-controls')?.getBoundingClientRect();
    this.root.style.setProperty('--xr', `${sb ? Math.max(12, window.innerWidth - sb.left + 12) : 12}px`);
    this.root.style.setProperty('--xl', `${sc ? sc.right + 12 : 80}px`);
    if(maps.length){
      this.root.innerHTML='<div class="osc-exp-back">'+maps.map(s=>'<button class="osc-xb hot" data-x="return-map" data-v="'+esc(s.id)+'">↶ Voltar ao mapa'+(maps.length>1?' · '+esc(s.name):'')+'</button>').join('')+'</div>';
      Shell.center('explore',null,false);
      return;
    }
    if (showBack && !map) {
      this.root.innerHTML = `<div class="osc-exp-back"><button class="osc-xb hot" data-x="back">⟲ VOLTAR AO MAPA</button></div>`;
      Shell.center('explore', null, false);
      return;
    }
    if (combat) {
      this.root.replaceChildren();
      this.root.hidden = true;
      Shell.center('explore', null, false);
      return;
    }
    const st = this.state();
    const gm = game.user.isGM && !streamOn() && !this.asPlayer;
    const clk = this.clock();
    const here = this.partyHex();
    const terr = here ? TERRAINS[this.terrainOf(here)] : null;
    const heroes = this.heroes();
    const mods = travelMods(heroes);
    const base = here ? this.dieOf(here) : 8;
    const fin = finalDie(Math.max(st.routeDie,base), mods);
    const pips = PERIODS.map((p, i) => `<span class="osc-xpip ${i === clk.per ? 'on' : i < clk.per ? 'past' : ''}"><i></i>${p.slice(0, 7)}</span>`).join('');
    const sun = clk.per <= 1 ? '☀' : '☾';
    const suggested = Math.max(st.routeDie,base);
    const mode = transport(mods,st.transport);
    const leque = lequeOn();
    const modsHtml = [
      mods.stepDown ? `<div><b class="c1">Viajante Experiente</b> · ${esc(mods.stepDown)} · dado −1</div>` : '',
      mods.discoverBy ? `<div><b class="c2">Caçador de Tesouros</b> · ${esc(mods.discoverBy)} · descoberta 1–${mods.discover}</div>` : '',
      mods.resourceful.length ? `<div><b class="c1">Prático</b> · ${mods.resourceful.map((r) => esc(r.actor.name)).join(', ')} · +PI</div>` : '',
      mods.cartography.length ? `<div><b class="c3">Cartografia</b> · ${esc(mods.cartography[0])} · pode rolar de novo</div>` : '',
      `<label class="osc-transport">Hexágonos por dia a pé<input data-day-hex type="number" min="1" step="1" value="${st.hexPerDay}"></label>
       <div>${travelWait(st.travelPaid, hexesLeft(st, mode.current.mult))}</div>`,
      `<label class="osc-transport">Deslocamento<select data-transport>${mode.choices.map(v=>`<option value="${esc(v.id)}" ${v.id===mode.current.id?'selected':''}>${esc(v.label)} · ×${v.mult}</option>`).join('')}</select></label>`,
    ].join('');
    const log = st.log.slice(-4).reverse().map((l) => `<div><span>D${l.d} ${PERIODS[l.p]?.slice(0, 5) ?? ''}</span> ${esc(l.txt)}</div>`).join('') || '<div class="dim">nada ainda</div>';
    const voters = this._voters().length;
    const lead = Math.max(0,...[...this._tally().values()].map(group => group.length));
    const prompt = gm ? 'Escolha um caminho' : streamOn() ? 'Votação de rota' : this.votes.has(game.user.id) ? 'Voto registrado · clique para retirar' : 'Vote em um hexágono vizinho';
    const status = voters ? `${this.votes.size}/${voters} votos · ${lead}/${Math.floor(voters/2)+1} para maioria` : 'Sem jogadores conectados';
    const cd = this.countdown ? Math.max(0, Math.ceil((this.countdown.at - Date.now()) / 1000)) : 0;
    const voteLine = st.dg
      ? '<div class="osc-xvote lock">DENTRO DA MASMORRA · A VIAGEM ESPERA</div>'
      : st.locked
      ? '<div class="osc-xvote lock">MAPA TRAVADO PELO MESTRE</div>'
      : this.countdown
        ? `<div class="osc-xvote go">MAIORIA · ANDA EM <span data-cd="vote">${cd}</span> s</div>`
        : `<div class="osc-xvote"><b>${prompt}</b> <span>${status}</span></div>`;

    let ev = '';
    if (this.event) {
      const e = this.event;
      const left = e.auto ? Math.max(0, Math.ceil((e.auto - Date.now()) / 1000)) : 0;
      const danger = e.kind === 'perigo' || e.kind === 'combate';
      const fresh = this._evKey !== `${e.k}|${e.title}`;
      this._evKey = `${e.k}|${e.title}`;
      ev = `<div class="osc-xev ${danger ? 'danger' : ''} ${fresh ? 'fresh' : ''}">
        <div class="osc-xev-band">${esc(e.top ?? '')}</div>
        <div class="osc-xev-title">${esc(e.title ?? '')}</div>
        <div class="osc-xev-sub">${esc(e.sub ?? '')}${e.auto ? ` · abrindo em <span data-cd="ev">${left}</span> s` : ''}</div>
        ${e.grimoire?.length ? `<div class="osc-xev-sub">Grimório Misterioso (${esc(e.grimoire.join(', '))}): pode fazer uma pergunta ao mestre</div>` : ''}
        ${gm ? `<div class="osc-xev-btns">
          ${e.kind==='ruina'?'<button class="osc-xb hot" data-x="ruin-camp">Acampar nos ermos</button>':''}
          ${this.event.canOpen ? '<button class="osc-xb hot" data-x="open">ABRIR CENA</button>' : ''}
          ${e.auto ? '<button class="osc-xb" data-x="hold">SEGURAR</button>' : ''}
          ${this.event.roll?.cartoOk ? heroes.filter(h=>buffs(h).some(b=>b.key==='map')).map(h=>`<button class="osc-xb" data-x="carto" data-v="${h.id}">CARTOGRAFIA · ${esc(h.name)} · ROLAR DE NOVO</button>`).join('') : ''}
          <button class="osc-xb" data-x="close">FECHAR</button></div>` : ''}
        ${gm && this.event.ct?.note ? `<div class="osc-xev-note">${esc(this.event.ct.note)}</div>` : ''}
        ${gm && this.event.ct?.type === 'masmorra' ? `<div class="osc-xev-btns">${this.event.ct.dg && !Dungeons.cleared(this.event.ct.dg) ? '<button class="osc-xb hot" data-x="dg-enter" data-v="cenas">CONTINUAR A MASMORRA</button>' : '<button class="osc-xb hot" data-x="dg-enter" data-v="cenas">ENTRAR · POR CENAS</button><button class="osc-xb" data-x="dg-enter" data-v="interludio">ENTRAR · INTERLÚDIO</button>'}</div>` : ''}
        ${gm && this.event.ct?.type === 'assentamento' ? Settlements.gmHtml(this.event.ct, this.purse(), this.heroes()) : ''}
        ${gm && (this.event.ct?.type === 'assentamento' || this.event.ct?.type === 'npc') ? `<details class="osc-town-npcs"><summary>Moradores</summary>${NpcGen.gmHtml(this.event.ct.npcs)}</details>` : ''}
        ${!gm && e.pub ? `${Settlements.pubHtml(e.pub.set,!streamOn())}${NpcGen.pubHtml(e.pub.npcs)}` : ''}
        ${gm && e.roll?.kind ? `<div class="osc-xev-btns"><button class="osc-xb" data-x="situation">Sortear situação · d20</button><button class="osc-xb" data-x="travel-tools">${e.expanded ? 'RECOLHER' : e.kind === 'perigo' ? 'TESTE E CONSEQUÊNCIAS' : 'RECOMPENSAS'}</button></div>` : ''}
        ${gm && e.idea ? `<div class="osc-xev-note"><b>Só para o mestre</b> · ${esc(e.idea)} <button class="osc-xb" data-x="share-idea">Revelar</button></div>` : ''}
        ${gm && e.expanded && this.event.te ? TravelEvents.html(this.event.te, this.heroes(), this._teTables ?? []) : ''}
        ${gm && this.event.enc ? Encounters.html(this.event.enc, TERRAINS[this.event.enc.place]?.label ?? 'Masmorra') : ''}
        ${gm && !this.event.enc && ['combate','perigo'].includes(e.kind) && !this.event.canOpen ? '<div class="osc-xev-btns"><button class="osc-xb" data-x="enc-new">PREPARAR COMBATE</button></div>' : ''}
      </div>`;
    }
    // 0.26.0: masmorra em andamento ocupa o lugar do card (quando não há outro card aberto)
    if (!ev && gm && this.planning && !st.dg && !leque) {
      ev = `<div class="osc-xev"><div class="osc-xev-band">VIAGEM · AMEAÇA DO DIA</div>
        <div class="osc-xev-sub">Escolha a ameaça para rolar. Maior ameaça do trecho percorrido · d${suggested}</div>
        <div class="osc-xev-btns">${DICE.map(d => `<button class="osc-xb ${d === suggested ? 'hot' : ''}" data-x="travel-die" data-v="${d}">${THREAT[d]} · d${d}${d !== finalDie(d,mods) ? ' → d'+finalDie(d,mods) : ''}</button>`).join('')}</div>
        <div class="osc-xev-sub">Até ${mods.discover} · descoberta　 6+ · perigo</div>
        <div class="osc-xev-btns"><button class="osc-xb" data-x="cancel-plan">VOLTAR</button></div></div>`;
    }
    if (!ev && st.dg) {
      const d = gm ? this._dgCt() : null;
      ev = d ? Dungeons.gmHtml(d.dg, d.ct.name, this._dgRoomExtra(d.dg), d.dg.rooms[d.dg.cur]?.kind === 'tesouro' || d.dg.rooms[d.dg.cur]?.kind === 'foco' ? this._dgReward() : '') : Dungeons.pubHtml(st.dg);
      ev = `<div class="osc-xev osc-xev-dg">${ev}</div>`;
    }
    if ((this.event?.auto || this.countdown) && !this._ticking) {
      this._ticking = true;
      const tick = () => {
        const set = (sel, at) => {
          const el = this.root.parentElement.querySelector(sel);
          if (el && at) el.textContent = String(Math.max(0, Math.ceil((at - Date.now()) / 1000)));
        };
        set('[data-cd="ev"]', this.event?.auto);
        set('[data-cd="vote"]', this.countdown?.at);
        if (this.event?.auto || this.countdown) setTimeout(tick, 250);
        else this._ticking = false;
      };
      setTimeout(tick, 250);
    }

    const editor = gm && this.editor
      ? `<div class="osc-xpn osc-xed">
          <div class="osc-xk">EDITOR DO MAPA</div>
          <div class="osc-xtools">
            ${[['paint', 'PINCEL'], ['threat', 'AMEAÇA'], ['content', 'CONTEÚDO'], ['reveal', 'REVELAR'], ['party', 'GRUPO']].map(([v, l]) => `<button class="osc-xb sm ${this.tool === v ? 'on' : ''}" data-x="tool" data-v="${v}">${l}</button>`).join('')}
          </div>
          <div class="osc-xpal">${Object.entries(TERRAINS).map(([k, t]) => `<button class="osc-xsw ${this.brush === k && this.tool === 'paint' ? 'on' : ''}" data-x="brush" data-v="${k}"><i style="background:#${t.color.toString(16).padStart(6, '0')}"></i>${esc(t.label)}<em>d${t.die}</em></button>`).join('')}</div>
          <div class="osc-xhint">${{ paint: 'Clique e arraste para pintar.', threat: 'Clique: sobe o dado do hexágono (d6 → d20 → automático).', content: 'Clique num hexágono para ligar combate, masmorra, NPC, assentamento ou local.', reveal: 'Clique: marca ou desmarca como visitado (revela).', party: 'Clique: põe o grupo ali (selecione o token antes, se ainda não foi definido).', off: 'Escolha uma ferramenta.' }[this.tool]}</div>
          <div class="osc-xrow"><button class="osc-xb sm" data-x="battle">CENAS DE BATALHA</button><button class="osc-xb sm" data-x="pools">CRIATURAS</button><button class="osc-xb sm" data-x="themes">TEMAS</button><button class="osc-xb sm" data-x="forge">FORJA</button><button class="osc-xb sm ${this.asPlayer ? 'on' : ''}" data-x="asplayer">VER COMO JOGADOR</button></div>
        </div>`
      : '';

    // 18/12 (reconstrução): dia e período na faixa de modo (zona 1), botões do mestre na barra (zona 3),
    // região + teste de Viagem + diário num painel só (zona 2, só o mestre), voto no aviso (zona 5),
    // card de evento na janela central (zona 4, com fila). Jogador vê o mapa, o voto e a janela.
    void pips;
    void sun;
    void clk;
    const ctx = gm && !this.asPlayer && !(leque && !editor)
      ? `<div class="osc-z2">
          ${leque ? '' : `<div class="osc-xpn">
            <div class="osc-xk">HEXÁGONO ATUAL</div>
            <div class="osc-xterr">${terr ? `${esc(terr.label).toUpperCase()} · ${THREAT[base] ?? ''}` : 'SEM GRUPO NO MAPA'}</div>
            <div class="osc-xk">AMEAÇA DO TRECHO</div>
            <div class="osc-xdie">${fin !== suggested ? `<s>d${suggested}</s> → ` : ''}<b>d${fin}</b></div>
            <div class="osc-xmods">${modsHtml || '<div class="dim">nenhum poder de viagem no grupo</div>'}</div>
          </div>`}
          ${editor || (leque ? '' : `<details class="osc-xpn osc-xlogbox"${this._logOpen ? ' open' : ''}>
            <summary class="osc-xk">DIÁRIO</summary>
            <div class="osc-xlog">${log}</div>
          </details>`)}
        </div>`
      : '';
    this.root.innerHTML = `${ctx}
      ${showBack?'<div class="osc-exp-back"><button class="osc-xb hot" data-x="back">Concluir retorno</button></div>':''}
      ${!editor && !ev && (this.lastTravel||st.lastTravel) && !leque ? `<div class="osc-travel-last">${esc(this.lastTravel||st.lastTravel)}</div>` : ''}
      ${editor || leque ? '' : voteLine.replace('class="osc-xvote', 'class="osc-z5 osc-xvote')}
      ${ev.replace('class="osc-xev', 'class="osc-z4 osc-xev')}`;
    const box = this.root.querySelector('.osc-xlogbox');
    box?.addEventListener('toggle', () => (this._logOpen = box.open));
    // no Leque o evento é o centro dele; o painel clássico só entra na fila quando o mestre abre
    const classic = !!ev && (!leque || (gm && (Leque.full || !!this.event?.enc || !!(st.dg && this.dgx?.enc))));
    Shell.center('explore', this.root.querySelector('.osc-z4'), classic);
  },

  _lequeHeroes() {
    const party = this.heroes();
    return party.length ? party : game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner);
  },

  /** Os caminhos possíveis, no sentido horário a partir do norte. */
  _routes(here) {
    const from = canvas.grid.getCenterPoint(parse(here));
    const tally = this._tally();
    const sides = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
    return this.neighbors(here).map((k) => {
      const c = canvas.grid.getCenterPoint(parse(k));
      const turn = (Math.atan2(c.x - from.x, from.y - c.y) / (2 * Math.PI) + 1) % 1;
      return { k, turn, name: TERRAINS[this.terrainOf(k)]?.label ?? 'Caminho', side: sides[Math.round(turn * 8) % 8], votes: tally.get(k)?.length ?? 0, mine: this.votes.get(game.user.id) === k };
    }).sort((a, b) => a.turn - b.turn);
  },

  /** O que a exploração mostra no layout Leque. */
  _lequeView() {
    const st = this.state();
    const here = this.partyHex();
    const clk = this.clock();
    const heroes = this._lequeHeroes();
    const mods = travelMods(this.heroes());
    const suggested = Math.max(st.routeDie, here ? this.dieOf(here) : 8);
    const gm = Leque.gmView() && !this.asPlayer;
    const event = this.event;
    if (gm && event?.roll?.kind && !event.te) {
      event.te = TravelEvents.fresh(event.kind, this.heroes());
      if (event.kind === 'descoberta') TravelEvents.tables().then((t) => { this._teTables = t; Shell.refresh(); });
    }
    const users = this._voters();
    const lead = this.countdown?.k;
    const mine = this.votes.get(game.user.id);
    const nameOf = (k) => (k ? TERRAINS[this.terrainOf(k)]?.label ?? '' : '');
    return explorationView({
      gm, stream: streamOn(), full: Leque.full, event, heroes, mods, suggested, die: finalDie(suggested, mods),
      me: heroes.find((h) => h.id === game.user.character?.id) ?? heroes.find((h) => h.isOwner && !game.user.isGM) ?? null,
      scene: canvas.scene.navName || canvas.scene.name || 'Região', terrain: nameOf(here), day: clk.day, period: clk.label,
      locked: st.locked, editor: gm && this.editor, asPlayer: this.asPlayer && Leque.gmView(),
      dice: DICE.map((die) => ({ die, rolled: finalDie(die, mods) })), mode: transport(mods, st.transport),
      paid: st.travelPaid, perDay: st.hexPerDay, wait: travelWait(st.travelPaid, hexesLeft(st, transport(mods, st.transport).current.mult)),
      rolled: this.rolled?.until > Date.now() ? this.rolled : null,
      log: st.log.slice(-2).reverse().map((l) => `D${l.d} ${(PERIODS[l.p] ?? '').toLowerCase()} · ${l.txt}`),
      routes: here && !st.locked && !event ? this._routes(here) : [],
      votes: this.votes.size, voted: !!mine, votedName: nameOf(mine), leading: nameOf(lead),
      voters: new Set(users.map((u) => u.character?.id)), votedBy: new Set([...this.votes.keys()].map((id) => game.users.get(id)?.character?.id)),
      seconds: this.countdown ? Math.max(0, Math.ceil((this.countdown.at - Date.now()) / 1000)) : null,
      maps: event?.roll?.cartoOk ? this.heroes().filter((h) => buffs(h).some((x) => x.key === 'map')) : [],
      tables: this._teTables ?? [], money: zenitOf(this.purse(), this.heroes()),
    });
  },

  _lequeDungeon() {
    const st = this.state();
    if (this.event) return this._lequeView();
    const gm = Leque.gmView() && !this.asPlayer;
    return dungeonView({ gm, heroes: this._lequeHeroes(), pub: st.dg, own: gm ? this._dgCt()?.dg : null, locked: st.locked, full: Leque.full || !!this.dgx?.enc });
  },

  /** 18/12: a exploração e a masmorra na casca (faixa de modo e barra do mestre). */
  _registerShell() {
    const on = () => setting('exploreOn') !== false && this.isMap() && !(game.combat?.started && game.combat?.scene?.id === canvas?.scene?.id);
    Shell.register('explore', {
      priority: 10,
      active: () => on() && !this.state().dg,
      leque: () => this._lequeView(),
      strip: () => {
        const clk = this.clock();
        const scene = canvas.scene.navName || canvas.scene.name || '';
        return { scene, label: `EXPLORAÇÃO · ${scene.toUpperCase()}`, right: `${clk.per <= 1 ? '☀' : '☾'} DIA ${clk.day} · ${clk.label}` };
      },
      gm: () => {
        const st = this.state();
        return {
          title: 'EXPLORAÇÃO',
          items: [
            { x: 'roll', label: 'ROLAR VIAGEM', main: true },
            { x: 'period', label: 'AVANÇAR PERÍODO' },
            { x: 'rest', label: 'ACAMPAR' },
            { x: 'editor', label: this.editor ? '✎ EDITOR ✓' : '✎ EDITOR', on: this.editor },
            { x: 'lock', label: st.locked ? 'DESTRAVAR MAPA' : 'TRAVAR MAPA', on: st.locked },
            { x: 'asplayer', label: this.asPlayer ? 'VER COMO MESTRE' : 'VER COMO JOGADOR', on: this.asPlayer },
          ],
        };
      },
      onClick: (ev) => this._onClick(ev),
    });
    Shell.register('dungeon', {
      priority: 20,
      active: () => on() && !!this.state().dg,
      leque: () => this._lequeDungeon(),
      strip: () => {
        const dg = this.state().dg;
        const n = dg?.rooms?.length ?? 0;
        return { label: `MASMORRA · ${(dg?.name ?? '').toUpperCase()}${n ? ` · SALA ${Math.min(n, (dg.cur ?? 0) + 1)} DE ${n}` : ''}`, right: 'O DIA NÃO PASSA' };
      },
      gm: () => ({ title: 'MASMORRA', items: [{ x: 'lock', label: this.state().locked ? 'DESTRAVAR MAPA' : 'TRAVAR MAPA', on: this.state().locked }] }),
      onClick: (ev) => this._onClick(ev),
    });
  },
};
