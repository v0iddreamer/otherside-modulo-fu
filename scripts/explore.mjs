/**
 * Modo Exploração: o mapa da região, os lugares, a masmorra e a volta do combate.
 *
 * - Um mapa é uma cena com flags.explore.on. A jornada (caminhos, dias, encontros) está em features/viagem/.
 * - O que é público fica em flags da cena. O conteúdo de cada lugar (segredo) fica num diário só do mestre.
 * - Mapas de hexágonos de versões antigas são trazidos ao abrir (_trazer): nada do que estava guardado é apagado.
 * Quem escreve em documentos é sempre o cliente do mestre; os outros só pedem pelo socket.
 */
import { Janela } from './features/leque/janela.mjs';
import { openForge } from './features/forge/ui.mjs';
import { startEncounter, cancelEncounter, finishReturn, changingEncounter } from './features/encounters/session.mjs';
import { Shell } from './features/shell/shell.mjs';
import { Leque } from './features/leque/hud.mjs';
import { eventView, dungeonView } from './features/leque/exploration.mjs';
import { MODULE_ID, esc, setting, streamOn } from './util.mjs';
import { TERRAINS, DEFAULT_TERRAIN, partyHeroes } from './explore-travel.mjs';
import { jornada } from './features/viagem/viagem.mjs';
import { vista } from './features/viagem/vista.mjs';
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
  pista: 'Pista',
};

export const Explore = {
  ...jornada,
  ...vista,
  root: null,
  event: null, // cartão de lugar aberto { k, title, sub, kind, ... }
  asPlayer: false,

  init(stageRoot) {
    this._registerShell();
    this.root = document.createElement('div');
    this.root.className = 'osc-exp';
    this.root.hidden = true;
    (stageRoot ?? document.body).appendChild(this.root);
    this._iniciarViagem(stageRoot ?? document.body);
    this.root.addEventListener('click', (ev) => this._onClick(ev));
    // 0.24.0: campos do card de perigo/descoberta guardados ao mudar (o card é redesenhado com frequência)
    this.root.addEventListener('change', (ev) => {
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
            label: 'Otherside: usar como mapa de viagem',
            name: 'Otherside: usar como mapa de viagem',
            icon: '<i class="fa-solid fa-map-location-dot"></i>',
            visible: (li) => game.user.isGM && !sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            condition: (li) => game.user.isGM && !sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            callback: (li) => this.enable(sceneOf(li)),
            onClick: (_e, li) => this.enable(sceneOf(li)),
          },
          {
            label: 'Otherside: deixar de ser mapa de viagem',
            name: 'Otherside: deixar de ser mapa de viagem',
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
    Bus.on(['xevent', 'xclose'], (msg) => this._onSocket(msg));
    Hooks.on('userConnected', () => this.isMap() && this.refresh());
    const abriu = () => {
      this.event = null;
      this.modo = null;
      this.cena = null;
      this._trazer().catch((err) => {
        console.error('OtherSide | mapa antigo', err);
        ui.notifications.error('Não consegui trazer o mapa antigo. Nada foi apagado; abra a cena de novo.');
      });
      this.refresh();
    };
    Hooks.on('canvasReady', abriu);
    Hooks.on('updateScene', (scene, ch) => {
      if (scene.id !== canvas?.scene?.id || !ch?.flags?.[MODULE_ID]) return;
      if (ch.flags[MODULE_ID].explore?.on) abriu();
      else this.refresh();
    });
    for (const h of ['updateActor', 'createActiveEffect', 'deleteActiveEffect', 'updateJournalEntry']) Hooks.on(h, () => this.isMap() && this.refresh());
    Hooks.on('updateWorldTime', () => this.refresh());
    for (const h of ['createCombat', 'deleteCombat', 'updateCombat']) Hooks.on(h, () => this.refresh());
    Hooks.on('deleteCombat', (combat) => this._afterCombat(combat));
    if (canvas?.ready) abriu();
  },

  /* ------------------------------------------------------------ estado */
  isMap(scene = canvas?.scene) {
    return setting('exploreOn') !== false && !!scene?.getFlag(MODULE_ID, FLAG)?.on;
  },
  state(scene = canvas?.scene) {
    const s = scene?.getFlag(MODULE_ID, FLAG) ?? {};
    return {
      on: !!s.on,
      t0: Number.isFinite(s.t0) ? s.t0 : 0,
      mapa: s.mapa ?? '',
      open: Array.isArray(s.open) ? s.open : [],
      paths: Array.isArray(s.paths) ? s.paths : [],
      pos: s.pos ?? null,
      places: Array.isArray(s.places) ? s.places : [],
      signs: Array.isArray(s.signs) ? s.signs : [],
      trip: s.trip ?? null,
      transport: s.transport ?? 'walk',
      terrain: s.terrain ?? {}, // só nos mapas antigos, por hexágono
      carto: !!s.carto,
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
  /** O ator Grupo, que guarda os zênites de todos. Sem ele, cada herói paga a sua parte. */
  purse() {
    return canvas?.tokens?.placeables?.find((p) => p.actor?.type === 'party')?.actor ?? game.actors?.find?.((a) => a.type === 'party') ?? null;
  },
  /** Terreno de um lugar do mapa ou, para o que acontece na estrada, o do dia. */
  terrainOf(k) {
    const st = this.state();
    return this.content(k)?.terrain || st.terrain[k] || this._aqui(st)?.terrain || DEFAULT_TERRAIN;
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
    return partyHeroes(this.purse());
  },

  /* ------------------------------------------------------------ ligar */
  async toggle(scene = canvas?.scene) {
    if (!game.user.isGM) return;
    if (!this.isMap(scene)) {
      this.modo = this.modo?.t === 'mapas' ? null : { t: 'mapas' };
      return this.refresh();
    }
    const ok = await Janela.confirm({
      window: { title: 'Fechar o mapa' },
      content: '<p>Fechar o mapa e voltar à cena do Foundry? Caminhos, névoa, lugares e a jornada ficam guardados.</p>', rejectClose: false,
    });
    if (ok) await scene.setFlag(MODULE_ID, FLAG, { on: false });
  },
  async enable(scene) {
    if (!scene || !game.user.isGM) return;
    const cur = scene.getFlag(MODULE_ID, FLAG) ?? {};
    // um mapa antigo, de hexágonos, fica sem v até ser trazido
    const antigo = !cur.v && (cur.visited || cur.trail || cur.terrain);
    await scene.setFlag(MODULE_ID, FLAG, { ...cur, on: true, ...(antigo ? {} : { v: 2 }), t0: Number.isFinite(cur.t0) ? cur.t0 : game.time.worldTime });
    await this.journal(scene, true);
    if (scene.id !== canvas?.scene?.id) ui.notifications.info(`${scene.name} virou mapa de viagem.`);
    this.refresh();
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
    await this._publicar(scene);
    this.refresh();
  },

  /* ------------------------------------------------------------ lugares */
  /** Ajustar ou criar um lugar. novo: { x, y, shown } de um clique no mapa. */
  async contentDialog(k, novo = null) {
    const c = this.content(k) ?? { type: 'local', name: '', ref: '', actors: [], once: true, note: '', shown: false, ...novo };
    const opts = Object.entries(TYPES).map(([v, l]) => `<option value="${v}" ${v === c.type ? 'selected' : ''}>${l}</option>`).join('');
    const terrenos = Object.entries(TERRAINS).map(([v, t]) => `<option value="${v}" ${v === (c.terrain ?? '') ? 'selected' : ''}>${t.label}</option>`).join('');
    const html = `<div class="osc-exp-form">
      <label>O que é <select name="type">${opts}</select></label>
      <label>Nome que os jogadores veem <input name="name" value="${esc(c.name)}" placeholder="Vila de Brisa" autofocus></label>
      <label>O que os jogadores leem ao achar <textarea name="dica" rows="2" maxlength="240">${esc(c.dica ?? '')}</textarea></label>
      <label>Sinal que aparece antes, se quiser <input name="sinal" maxlength="40" value="${esc(c.sinal ?? '')}" placeholder="Fumaça ao sul"></label>
      <label class="row"><input type="checkbox" name="shown" ${c.shown ? 'checked' : ''}> Já aparece no mapa dos jogadores</label>
      <label>Porte do assentamento <select name="level">${Object.entries(Settlements.LEVELS).map(([i,l]) => `<option value="${i}" ${Number(i) === levelOf(c) ? 'selected' : ''}>${l.label}${l.inn ? ` (estalagem ${l.inn}z)` : ''}</option>`).join('')}</select></label>
      <label>Terreno, para combate e masmorra <select name="terrain"><option value="">O do caminho</option>${terrenos}</select></label>
      <label>Cena, diário ou ator ligado <input name="ref" value="${esc(c.ref)}" placeholder="arraste uma Cena, Diário ou Ator"></label>
      <label>Criaturas do combate (uma por linha) <textarea name="actors" rows="3" placeholder="arraste atores aqui">${esc((c.actors ?? []).join('\n'))}</textarea></label>
      <label>Nota só do mestre <textarea name="note" rows="2">${esc(c.note ?? '')}</textarea></label>
      <label class="row"><input type="checkbox" name="once" ${c.once !== false ? 'checked' : ''}> Acontece uma vez só</label>
      ${c.done ? '<label class="row"><input type="checkbox" name="reset"> Já aconteceu: reativar</label>' : ''}
    </div>`;
    const res = await Janela.wait({
      window: { title: novo ? 'Esconder algo no mapa' : 'Lugar do mapa' }, position: { width: 560 }, rejectClose: false,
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
            const usa = { level: ['assentamento'], actors: ['combate', 'npc'], once: ['combate', 'masmorra', 'local'], terrain: ['combate', 'masmorra'], ref: ['combate', 'npc', 'local', 'masmorra'] };
            for (const [name, tipos] of Object.entries(usa)) {
              const row = el.querySelector(`[name="${name}"]`)?.closest('label');
              if (row) row.style.display = tipos.includes(type.value) ? '' : 'none';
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
    if (res === 'del') return this.setContent(k, null);
    const data = {
      ...c,
      type: res.type,
      name: String(res.name ?? '').trim() || TYPES[res.type],
      ref: String(res.ref ?? '').trim(),
      actors: String(res.actors ?? '').split(/\s+/).map((s) => s.trim()).filter(Boolean),
      note: String(res.note ?? ''),
      once: ['assentamento','ruina','npc'].includes(res.type) ? false : !!res.once,
      done: res.reset ? false : !!c.done,
      level: res.type==='assentamento'?Number(res.level ?? 2):null,
      dica: String(res.dica ?? '').trim(),
      sinal: String(res.sinal ?? '').trim(),
      shown: !!res.shown,
      terrain: res.terrain || null,
    };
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
      content: `<div class="osc-exp-form"><p class="hint">O encontro na estrada aparece com a cena do terreno ao fundo, e o combate sem cena própria acontece nela. À noite (noite e madrugada) usa a cena da noite, se houver.</p>${rows}</div>`,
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
  async openEvent(k, ct) {
    const kind = ct.type;
    const title = ct.name;
    const top = ct.type === 'assentamento' ? 'VOCÊS CHEGARAM A' : 'VOCÊS ENCONTRARAM';
    let sub = ct.dica || TYPES[ct.type];
    if (ct.type === 'assentamento' && !ct.dica) sub = Settlements.pub(ct).label;
    // 0.24.0: combate ligado sem fichas e sem cena = encontro gerado pelo terreno (o mestre confere antes)
    if (kind === 'ruina' && !ct.dica) sub = 'Acampamento nos ermos · o mestre avalia se há abrigo sem risco de ataque.';
    const genFight = ct?.type === 'combate' && !ct.actors?.length && !ct.ref;
    const canOpen = !!ct && !genFight && (!!ct.ref || (ct.type === 'combate' && ct.actors?.length));
    // 0.25.0: assentamento e NPC não abrem a cena sozinhos (o card é o lugar)
    const place = ct?.type === 'assentamento' || ct?.type === 'npc';
    if (place && game.user.isGM) {
      try { ct=await this._ensureNpcs(k,ct); }
      catch(err){console.warn('OtherSide | moradores',err);ct={...ct,npcs:ct.npcs??[]};}
    }
    const ev = { t: 'xevent', s: canvas.scene.id, k, kind, title, top, sub, pub: place ? this._pub(ct) : null };
    this.event = { ...ev, ct, canOpen, enc: null };
    Bus.emit(ev.t, ev);
    this._showEvent(ev);
  },

  /* ------------------------------------------------------------ 0.26.0: masmorra por cenas */
  dgx: null, // só no mestre: { room, enc, te } da sala atual
  _te() {
    return (this.state().dg ? this.dgx?.te : null) ?? (this.state().trip?.stage === 'cena' ? this.cena?.te : null) ?? null;
  },
  _dgCt() {
    const p = this.state().dg;
    const ct = p ? this.content(p.k) : null;
    return ct?.dg ? { k: p.k, ct, dg: ct.dg } : null;
  },
  /** Relógios da masmorra aberta, para as oportunidades. */
  clocks: {
    list: () => Explore.state().dg?.clocks ?? [],
    add: (i, n) => Explore._dgAction('dg-clk', { dataset: { v: i, d: n } }),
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
      return this.refresh();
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
    return { ...this.event, ct: undefined, enc: undefined };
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
    const enc = await Encounters.build({ place, night: this.clock().per >= 2, diff, heroes: this.heroes(), previous: prev, theme: opts.theme, allies: opts.allies, threat: opts.threat, origin: opts.origin });
    if (this.event !== e && this.event?.k !== e.k) return;
    this.event = { ...this.event, enc };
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
    this.refresh();
  },
  closeEvent(emit = true) {
    this.event = null;
    if (emit && game.user.isGM) Bus.emit('xclose', { s: canvas?.scene?.id });
    this.refresh();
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
  },
  _now() {
    const c = this.clock();
    return { d: c.day, p: c.per };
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
    // acampar no meio da jornada fecha o dia: o próximo guia já pode rolar
    const t = st.trip;
    const segue = t && ['noite', 'achado'].includes(t.stage); // o descanso termina com a cena do acampamento aberta
    await this.save({ carto: false, log, ...(segue ? { trip: { ...t, stage: 'dia', talk: '', guide: this._guiaSeguinte(t.guide) } } : {}) }, scene);
  },

  /* ------------------------------------------------------------ socket */
  _onSocket(msg) {
    if (msg.s && msg.s !== canvas?.scene?.id) return;
    // a proposta de combate da jornada é só do mestre; os jogadores continuam vendo o encontro
    if (msg.t === 'xevent') return msg.trip ? undefined : this._showEvent(msg);
    if (msg.t === 'xclose') return this.closeEvent(false);
  },

  /* ------------------------------------------------------------ HUD */
  async _onClick(ev) {
    const b = ev.target.closest?.('[data-x]');
    if (!b || streamOn()) return;
    const a = b.dataset.x;
    if (a.startsWith('vj-')) return this._cliqueViagem(a, b.dataset.v);
    const gm = game.user.isGM;
    if (a === 'lq-transport' && gm) return this.save({ transport: b.dataset.v });
    if(a==='town' && !gm && !streamOn() && this.event?.pub?.set){
      return Settlements.visit(b.dataset.v,this.event.pub.set,this.heroes(),this.event.title);
    }
    if (a === 'asplayer' && gm) {
      this.asPlayer = !this.asPlayer;
      return this.refresh();
    }
    if (a === 'battle' && gm) return this.battleDialog();
    if(a==='ruin-camp' && gm && this.event?.kind==='ruina'){
      this.closeEvent();
      return Hooks.callAll(`${MODULE_ID}.interlude`, 'ermos');
    }
    if (a === 'rest' && gm) {
      if(this.event?.kind==='ruina') this.closeEvent();
      return Hooks.callAll(`${MODULE_ID}.interlude`, 'ermos');
    }
    if (a === 'open' && gm) return this.openScene().catch(err=>ui.notifications.error(err.message));
    if (a === 'close') return this.closeEvent(gm);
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
    if (a === 'pools' && gm) return Encounters.poolDialog(this._aqui()?.terrain ?? DEFAULT_TERRAIN, this._places(), this.heroes());
    if(a==='return-map'&&gm&&!game.combat?.started&&!setting('staging')?.scene&&!setting('exploreReturn')?.scene){
      const map=game.scenes.get(b.dataset.v);
      if(map?.getFlag(MODULE_ID,'explore')?.on)return enterScene(map).catch(err=>ui.notifications.error(err.message));
    }
    if (a === 'back' && gm) return this.goBack().catch(err=>ui.notifications.error(err.message));
  },

  refresh() {
    if (!this.root) return;
    Shell.refresh();
    const ret = setting('exploreReturn') ?? {};
    const map = this.isMap();
    const combat = game.combat?.started && game.combat?.scene?.id === canvas?.scene?.id;
    this._desenhaMapa(combat);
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
    let ev = '';
    if (this.event) {
      const e = this.event;
      ev = `<div class="osc-xev ${e.kind === 'combate' ? 'danger' : ''}">
        <div class="osc-xev-band">${esc(e.top ?? '')}</div>
        <div class="osc-xev-title">${esc(e.title ?? '')}</div>
        <div class="osc-xev-sub">${esc(e.sub ?? '')}</div>
        ${gm ? `<div class="osc-xev-btns">
          ${e.kind==='ruina'?'<button class="osc-xb hot" data-x="ruin-camp">Acampar nos ermos</button>':''}
          ${this.event.canOpen ? '<button class="osc-xb hot" data-x="open">ABRIR CENA</button>' : ''}
          <button class="osc-xb" data-x="close">FECHAR</button></div>` : ''}
        ${gm && this.event.ct?.note ? `<div class="osc-xev-note">${esc(this.event.ct.note)}</div>` : ''}
        ${gm && this.event.ct?.type === 'masmorra' ? `<div class="osc-xev-btns">${this.event.ct.dg && !Dungeons.cleared(this.event.ct.dg) ? '<button class="osc-xb hot" data-x="dg-enter" data-v="cenas">CONTINUAR A MASMORRA</button>' : '<button class="osc-xb hot" data-x="dg-enter" data-v="cenas">ENTRAR · POR CENAS</button><button class="osc-xb" data-x="dg-enter" data-v="interludio">ENTRAR · INTERLÚDIO</button>'}</div>` : ''}
        ${gm && this.event.ct?.type === 'assentamento' ? Settlements.gmHtml(this.event.ct, this.purse(), this.heroes()) : ''}
        ${gm && (this.event.ct?.type === 'assentamento' || this.event.ct?.type === 'npc') ? `<details class="osc-town-npcs"><summary>Moradores</summary>${NpcGen.gmHtml(this.event.ct.npcs)}</details>` : ''}
        ${!gm && e.pub ? `${Settlements.pubHtml(e.pub.set,!streamOn())}${NpcGen.pubHtml(e.pub.npcs)}` : ''}
        ${gm && this.event.enc ? Encounters.html(this.event.enc, TERRAINS[this.event.enc.place]?.label ?? 'Masmorra') : ''}
        ${gm && !this.event.enc && e.kind === 'combate' && !this.event.canOpen ? '<div class="osc-xev-btns"><button class="osc-xb" data-x="enc-new">PREPARAR COMBATE</button></div>' : ''}
      </div>`;
    }
    // masmorra em andamento ocupa o lugar do card (quando não há outro card aberto)
    if (!ev && st.dg) {
      const d = gm ? this._dgCt() : null;
      ev = d ? Dungeons.gmHtml(d.dg, d.ct.name, this._dgRoomExtra(d.dg), d.dg.rooms[d.dg.cur]?.kind === 'tesouro' || d.dg.rooms[d.dg.cur]?.kind === 'foco' ? this._dgReward() : '') : Dungeons.pubHtml(st.dg);
      ev = `<div class="osc-xev osc-xev-dg">${ev}</div>`;
    }
    this.root.innerHTML = `${showBack?'<div class="osc-exp-back"><button class="osc-xb hot" data-x="back">Concluir retorno</button></div>':''}
      ${ev.replace('class="osc-xev', 'class="osc-z4 osc-xev')}`;
    // o evento já aparece no centro do Leque; a janela completa só entra na fila quando o mestre abre
    const full = !!ev && gm && (Leque.full || !!this.event?.enc || !!(st.dg && this.dgx?.enc));
    Shell.center('explore', this.root.querySelector('.osc-z4'), full);
  },

  _lequeHeroes() {
    const party = this.heroes();
    return party.length ? party : game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner);
  },

  /** Um lugar aberto, ou a jornada. */
  _lequeView() {
    if (!this.event || this.modo?.t === 'mapas') return this._vistaViagem();
    const clk = this.clock();
    const heroes = this._lequeHeroes();
    return eventView({
      gm: Leque.gmView() && !this.asPlayer, stream: streamOn(), full: Leque.full, event: this.event, heroes, me: this._meu(),
      scene: canvas.scene.navName || canvas.scene.name, day: clk.day, period: clk.label, money: zenitOf(this.purse(), this.heroes()),
    });
  },

  _lequeDungeon() {
    const st = this.state();
    if (this.event) return this._lequeView();
    const gm = Leque.gmView() && !this.asPlayer;
    return dungeonView({ gm, heroes: this._lequeHeroes(), pub: st.dg, own: gm ? this._dgCt()?.dg : null, full: Leque.full || !!this.dgx?.enc });
  },

  /** A viagem e a masmorra na casca. */
  _registerShell() {
    const on = () => setting('exploreOn') !== false && this.isMap() && !(game.combat?.started && game.combat?.scene?.id === canvas?.scene?.id);
    Shell.register('explore', {
      priority: 10,
      active: () => (this.modo?.t === 'mapas' && game.user.isGM && !streamOn()) || (on() && !this.state().dg),
      leque: () => this._lequeView(),
      onClick: (ev) => this._onClick(ev),
    });
    Shell.register('dungeon', {
      priority: 20,
      active: () => on() && !!this.state().dg,
      leque: () => this._lequeDungeon(),
      onClick: (ev) => this._onClick(ev),
    });
  },
};
