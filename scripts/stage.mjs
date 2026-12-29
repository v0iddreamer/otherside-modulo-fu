import { Janela } from './features/leque/janela.mjs';
import { actorKey } from './state/combat.mjs';
import { canAct, guardOnce } from './features/combat/turns.mjs';
import { isGamble, bet, fixedTargets, cast } from './features/combat/gamble.mjs';
import { classAttacks, classEntries } from './features/classes/index.mjs';
import { afterCast } from './features/classes/free.mjs';
import { choiceOf } from './features/classes/choices.mjs';
import { mayStudy } from './features/combat/study.mjs';
import { announceVillain, openVillains } from './features/combat/villains.mjs';
import { studyChoice } from './features/classes/mastery.mjs';
import { specialOf } from './features/classes/command.mjs';
import { afterHaste } from './features/classes/extra.mjs';
import { useGuard } from './features/combat/guard.mjs';
import { candidates, drawPool, drawTargets, resolveSelection } from './features/combat/targets.mjs';
import { choosePower, permitted, unseen } from './features/forge/powers.mjs';
import { openMigration } from './core/migration.mjs';
import { diagnose } from './core/diagnostics.mjs';
import { openForge } from './features/forge/ui.mjs';
import { openRoster } from './features/forge/roster.mjs';
/**
 * O palco: decide o que o combate mostra e o que cada clique faz, e desenha o que fica preso ao mapa
 * (criatura da vez, alvos, golpes, dano e cura). As peças da tela são de features/leque.
 * Os efeitos usam uma tela de 1280 px de largura, escalada para caber entre as barras do Foundry.
 */
import { attackRate, reduceFx } from './settings.mjs';
import { popFoes } from './foe-idle.mjs';
import { MODULE_ID, esc, num, clamp, setting, visibleAction, warn, streamOn, isStreamUser, streamUserId } from './util.mjs';
import * as FU from './fu.mjs';
import { pickBattleBg } from './battle-bg.mjs';
import { pickArt, CutIn } from './cutin.mjs';
import { azureActive } from './azure-bridge.mjs';
import { applyHeroColor, pickHeroColor } from './hero-color.mjs';
import { Sync } from './sync.mjs';
import { grayCanvas } from './foe-focus.mjs';
import { GroupCheck } from './group-check.mjs';
import { initiativeClick } from './features/combat/initiative.mjs';
import { installPortraitFallback } from './art-fit.mjs';
import { openFrameEditor } from './frame-editor.mjs';
import { applyPersonal, pset, openPersonalize } from './personal.mjs';
import { Bus } from './core/bus.mjs';
import { quiet } from './core/log.mjs';
import { Shell } from './features/shell/shell.mjs';
import { Results } from './features/shell/results.mjs';
import { Leque, portraitBox } from './features/leque/hud.mjs';
import { combatView } from './features/leque/combat.mjs';
import { applyLeque } from './features/leque/layout.mjs';
import { adjustEyes, eyesOf } from './features/leque/eyes.mjs';
import { openPortraits } from './features/obs/portraits.mjs';

const DESIGN_W = 1280;
const DESIGN_H = 720;
const BASE_SCALE = 0.7; // 0.21.1: Luan achou tudo grande (era 0.8)
const STREAM_SCALE = 0.76;
/** Texto puro de uma descrição em HTML, cortado. */
function plain(html, max = 240) {
  if (!html) return '';
  const d = document.createElement('div');
  d.innerHTML = String(html);
  const t = (d.textContent ?? '').replace(/@UUID\[[^\]]+\]\{([^}]+)\}/gi, '$1').replace(/@Embed\[[^\]]*\](\{[^}]*\})?/gi, '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

const ACTIONS = [
  { key: 'study', name: 'Estudar', note: 'Teste aberto, normalmente AST + AST. O mestre define os atributos.', target: { rule: 'single', max: 1 } },
  { key: 'hinder', name: 'Impedimento', note: 'Teste para impor uma condição ou atrapalhar.', target: { rule: 'single', max: 1 } },
  { key: 'objective', name: 'Objetivo', note: 'Teste para avançar um relógio ou objetivo.', target: null },
  { key: 'equipment', name: 'Equipamento', note: 'Guardar ou equipar itens, exceto armadura.', target: null },
];

export class Stage {
  static root = null;
  static els = {};
  static scale = 1;
  static offset = { x: 0, y: 0 };
  static selectedId = null; // combatente herói que este usuário está comandando
  static openCat = null;
  static picking = null; // { source, combatantId, turn, label, entry, max, ids:Set, foesFirst, draw }
  static gm = { combatantId: null, openCat: null };
  static armed = null; // { id, until }: herói com o AGIR? esperando o segundo clique
  static #lastActive = undefined;
  /** 0.21.0: o que o herói da vez acabou de fazer (resumo no lugar do PENSANDO…). */
  static #lastAct = null;
  /** O que o combate mostra no layout Leque. */
  static #lequeView = null;
  static #raf = 0;
  static #worldRaf = 0;

  /* ---------------------------------------------------------------- */
  static init() {
    Hooks.on(`${MODULE_ID}.cutin`, () => this.refresh());
    Hooks.on(`${MODULE_ID}.redraw`, () => this.refresh());
    GroupCheck.init(() => this.refresh());
    initDamageTypes();
    const root = document.createElement('div');
    root.id = 'osc-root';
    installPortraitFallback(root);
    root.innerHTML = `
      <div id="osc-stage" hidden><div class="osc-world"></div></div>`;
    document.body.appendChild(root);
    this.root = root;
    // 18/12: casca com as cinco zonas (faixa de modo, contexto, barra do mestre, janela central, aviso)
    Shell.init(root);
    Results.init(root);
    // modo transmissão: clique duplo no canto de cima à esquerda desliga (a interface do Foundry fica escondida)
    const exit = document.createElement('div');
    exit.className = 'osc-stream-exit';
    exit.title = 'Clique duplo: sair do modo transmissão';
    exit.addEventListener('dblclick', () => game.settings.set(MODULE_ID, 'streamMode', false));
    document.body.appendChild(exit);
    const q = (s) => root.querySelector(s);
    this.els = { stage: q('#osc-stage'), world: q('.osc-world') };
    Shell.register('combat', {
      priority: 30,
      active: () => !!FU.activeCombat(),
      leque: () => this.#lequeView,
    });
    root.addEventListener('click', (ev) => this.#onClick(ev));
    root.addEventListener('contextmenu', (ev) => this.#onContext(ev));
    // clique duplo no retrato (ou no cartão, se a pessoa escolheu assim): abre a ficha do personagem
    root.addEventListener('dblclick', (ev) => {
      const el = ev.target.closest?.(`.lq-dq[data-cid], .lq-plV[data-id]${setting('cardDouble') === 'sheet' ? ', .lq-cd[data-id]' : ''}`);
      if (!el || this.picking) return;
      const combat = FU.activeCombat();
      const cid = el.dataset.id ?? el.dataset.cid;
      const c = combat?.combatants.get(cid);
      const actor = c?.actor;
      if (!actor) return;
      if (!actor.isOwner && !game.user.isGM && !actor.testUserPermission?.(game.user, 'OBSERVER')) return;
      ev.preventDefault();
      this.armed = null;
      actor.sheet?.render(true);
      this.refresh();
    });
    window.addEventListener('resize', () => this.refresh());
    // a barra lateral abre/fecha sem hook confiável no v14: observar o tamanho dela
    try {
      const ro = new ResizeObserver(() => this.refresh());
      const watch = () => {
        for (const sel of ['#sidebar', '#scene-controls', '#scene-navigation']) {
          const el = document.querySelector(sel);
          if (el && !el._oscRO) {
            el._oscRO = true;
            ro.observe(el);
          }
        }
      };
      watch();
      Hooks.on('renderSidebar', watch);
      Hooks.on('canvasReady', watch);
    } catch (err) {
      quiet('stage: sem ResizeObserver', err);
    }
    // o golpe mira as faixas dos heróis: espera elas serem desenhadas
    Hooks.on('createChatMessage', (msg) => setTimeout(() => this.#attackFx(msg), 80));
    Hooks.on('createChatMessage', (msg) => this.#rememberTargets(msg));
    Hooks.on('createChatMessage', (msg) => this.#recordAction(msg));
    // Proteger troca o alvo na mensagem que já está no chat
    Hooks.on('updateChatMessage', (msg, change) => {
      if (!change.flags?.[MODULE_ID]?.protectedBy) return;
      this.#rememberTargets(msg);
      this.#lastAct = null;
      this.#recordAction(msg);
    });
    Hooks.on('createActiveEffect', (effect) => this.#support(effect));
    Sync.init(() => this.refresh());
    Hooks.on('preUpdateActor', (actor) => this.#remember(actor));
    Hooks.on('updateActor', (actor, changes) => this.#onResource(actor, changes));

    const again = () => this.refresh();
    for (const h of [
      'createCombat', 'updateCombat', 'deleteCombat', 'createCombatant', 'updateCombatant', 'deleteCombatant',
      'updateActor', 'createItem', 'updateItem', 'deleteItem', 'createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect',
      'canvasReady', 'collapseSidebar', 'renderCombatTracker', 'combatStart', 'renderSceneNavigation', 'renderSidebar', 'controlToken',
    ]) Hooks.on(h, again);
    this.root.addEventListener('pointerover', (ev) => {
      const key = ev.target.closest?.('.osc-wtok.is-pickable')?.dataset.key ?? null;
      if (key === this.#aimed) return;
      this.#aimed = key;
      this.#refreshWorld();
    });
    Hooks.on('targetToken', (user, token, on) => {
      if (user?.isGM && token?.actor && streamOn()) {
        this.#gmAims[on ? 'add' : 'delete'](actorKey(token.actor));
        this.refresh();
      }
      this.#refreshWorld();
    });
    Hooks.on('canvasPan', () => this.#refreshWorld());
    Hooks.on('refreshToken', () => this.#refreshWorld());
    Hooks.on('updateToken', () => this.#refreshWorld());
    this.refresh();
  }

  static refresh() {
    if (this.#raf) return;
    this.#raf = requestAnimationFrame(() => {
      this.#raf = 0;
      try {
        this.render();
        Shell.refresh();
      } catch (err) {
        warn('render', err);
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Medidas: onde o palco cabe e com que escala                      */
  /* ---------------------------------------------------------------- */
  static #measure() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };
    let left = 0;
    const ctl = rect('#scene-controls') ?? rect('#controls');
    if (ctl && ctl.left < vw * 0.3) left = Math.max(left, ctl.right + 6);
    let right = vw;
    const side = rect('#sidebar');
    if (side && side.left > vw * 0.4) right = Math.min(right, side.left - 6);
    // A navegação de cenas do v13/v14 é uma coluna que pode ocupar a altura toda da tela
    // (só a primeira linha aparece). Usamos a linha visível, nunca a caixa inteira,
    // e o palco nunca começa abaixo de 12% da altura.
    let top = 0;
    const navEl = document.querySelector('#scene-navigation') ?? document.querySelector('#navigation');
    if (navEl) {
      const parts = [navEl, ...navEl.children]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0 && r.height < vh * 0.15 && r.top < vh * 0.2 && r.left < vw * 0.6);
      if (parts.length) top = Math.min(...parts.map((r) => r.bottom)) + 4;
    }
    top = clamp(top, 0, vh * 0.12);
    if (document.body.classList.contains('osc-limpo')) [left, right, top] = [0, vw, 0];
    const user = clamp(num(pset('uiScale')) || 100, 70, 140) / 100;
    const w = Math.max(320, right - left);
    const h = Math.max(240, vh - top);
    // tela estreita (ex.: console aberto): em vez de encolher tudo, o palco fica mais estreito (até 950)
    // e os cards passam para duas fileiras
    // A largura da janela define a escala. Abrir a lateral desloca o grupo.
    const span = vw - left;
    const base = Math.min(h / DESIGN_H, Math.max(span / DESIGN_W, Math.min((h / DESIGN_H) * 0.75, span / 950))) * user * (streamOn() ? STREAM_SCALE : BASE_SCALE); // 0.21.1: 30% menor que o mockup (Luan: estava tudo grande)
    const s = Math.min(base, w / 1210);
    this.scale = s;
    this.offset = { x: left, y: top };
    const st = this.els.stage.style;
    st.left = left + "px";
    st.top = `${top}px`;
    st.width = `${w / s}px`;
    st.height = `${h / s}px`;
    st.transform = `scale(${s})`;
  }

  /* ---------------------------------------------------------------- */
  /* Desenho                                                          */
  /* ---------------------------------------------------------------- */
  static #set(el, html) {
    if (el._h === html) return;
    el.innerHTML = html;
    el._h = html;
  }

  static render() {
    const e = this.els;
    const enabled = setting('enabled') !== false;
    this.root.dataset.intensity = setting('intensity') ?? 'table';
    this.root.dataset.calm = this.#calm() ? '1' : '0';
    const stream = streamOn();
    document.body.classList.toggle('osc-stream-user', isStreamUser());
    document.body.classList.toggle('osc-stream', stream);
    this.root.dataset.stream = stream ? '1' : '0';
    applyLeque(this.root, enabled);
    applyPersonal(this.root); // o que cada pessoa escolheu esconder na própria tela
    // cut-in de turno tocando: comandos travados até ele terminar (animações não se sobrepõem)
    this.root.dataset.cutin = CutIn.busy ? '1' : '0';

    if (Results.cur && (stream || !enabled || setting('resultPanel') === false)) Results.close();
    const combat = FU.activeCombat();
    const showStage = enabled && (!!combat || game.user.isGM);
    e.stage.hidden = !showStage;
    document.body.classList.toggle('osc-combat', enabled && !!combat);
    document.body.classList.toggle('osc-hide-tah', enabled);
    document.body.classList.toggle('osc-hide-foundry', enabled && !!combat && setting('hideFoundry') !== false);
    if (!showStage || !combat) {
      this.#lequeView = null;
      this.#clearTurnUi();
      this.preview = null;
    }
    if (!showStage) {
      applyHeroColor(this.root, null);
      this.picking = null;
      this.openCat = null;
      this.#lastActive = undefined;
      return;
    }
    this.#measure();

    if (!combat) {
      applyHeroColor(this.root, null);
      this.#set(e.world, '');
      return;
    }

    const party = FU.partyOf(combat);
    const state = FU.combatState(combat);
    const active = state.active;
    const turn = FU.turnKey(combat);
    if (!this.#seen.size) this.#snapshot(combat);

    // quem este usuário comanda
    if (this.#lastActive !== turn) {
      this.#lastActive = turn;
      this.preview = null;
      this.#lastAct = null;
      this.picking = null;
      FU.clearTargets();
      if (active && FU.isHero(active) && (active.actor.isOwner || game.user.isGM)) {
        this.selectedId = active.id;
        this.openCat = null;
        this.picking = null;
      }
      if (active && !FU.isHero(active) && game.user.isGM) this.gm = { combatantId: active.id, openCat: null };
    }
    // retrato e leque só existem durante o turno de um herói; ao encerrar, somem
    const activeHero = active && FU.isHero(active) ? active : null;
    this.selectedId = activeHero?.id ?? null;
    if (!activeHero) this.openCat = null;
    const hero = activeHero;
    applyHeroColor(this.root, activeHero?.actor ?? null);

    const commanding = !stream && !!hero && (hero.actor.isOwner || game.user.isGM);
    // espectador ao vivo: quem comanda conta o que está escolhendo
    Sync.reset(turn);
    if (turn !== this.#focusCid) {
      this.#focusCid = turn;
      this.lastTargets = new Set();
      this.#gmAims.clear();
      this.defResult = null;
      Hooks.callAll(`${MODULE_ID}.golpe`);
    }
    const remote = Sync.remote && Sync.remote.cid === active?.id ? Sync.remote : null;
    this.remote = remote;
    if (commanding && this.#isBroadcaster(hero.actor)) {
      Sync.send({ cid: hero.id, cat: this.openCat, item: null, picking: !!this.picking, label: this.picking?.label ?? null, targets: this.picking ? [...this.picking.ids] : [] });
    } else if (active && !activeHero && game.user.isGM) {
      // o alvo da criatura fica escondido dos jogadores até o ataque ser confirmado
      Sync.send({ cid: active.id, cat: null, item: null, picking: !!this.picking, label: null, targets: [...this.lastTargets],
        // só a tela da transmissão desenha a escolha em andamento; os jogadores esperam o ataque
        ...(this.picking && game.users.get?.(streamUserId())?.active && { live: { label: this.picking.label, targets: [...this.picking.ids] } }) });
    }
    this.#renderLeque(combat, party, state, commanding);
  }

  /** O palco fica só com o mapa e os efeitos; as peças são de features/leque. */
  static #renderLeque(combat, party, state, commanding) {
    const { active } = state;
    const foe = active && !FU.isHero(active) ? active : null;
    if (foe && game.user.isGM && this.gm.combatantId !== active.id) this.gm = { combatantId: active.id, openCat: null };
    this.root.dataset.foeturn = foe && setting('foeFocus') !== false ? '1' : '0';
    this.root.dataset.picking = this.picking ? '1' : '0';
    this.#lequeView = combatView({
      combat, party, state, candidates: candidates(combat),
      commands: commanding || (!!foe && game.user.isGM),
      picking: this.picking, preview: this.preview, openCat: this.openCat, armed: this.armed, gm: this.gm,
      remote: this.remote, focus: this.focusTargets(), defResult: this.defResult, lastAct: this.#lastAct,
      broadcasting: commanding && this.#isBroadcaster(active.actor),
      entries: (actor, cat) => this.#entries(actor, cat), tierOf: (actor) => this.#tierOf(actor),
    });
    Leque.render();
    this.#guardFx(party, active && !foe ? active : null);
    this.#refreshWorld();
  }

  /** Cartão do herói. */
  static #cardOf(cid) {
    return Leque.cardOf(cid);
  }

  /** Retrato grande do herói da vez, se for este: reage ao golpe e é de onde sai o ataque. */
  static #bustOf(cid) {
    return Leque.portraitOf(cid);
  }

  /** Efeitos e números ficam por cima das peças, numa camada própria com a mesma escala do palco. */
  static #fxHost() {
    if (!this.els.fx) {
      this.els.fx = document.createElement('div');
      this.els.fx.className = 'osc-leque-fx';
      this.root.appendChild(this.els.fx);
    }
    const { left, top, width, height, transform } = this.els.stage.style;
    Object.assign(this.els.fx.style, { left, top, width, height, transform });
    return this.els.fx;
  }

  /** Só a defesa contra criaturas usa retratos extras. Apoio entre heróis usa os cards. */
  static #portraitOf(cid) {
    return Leque.targetOf(cid);
  }

  /**
   * 0.17.0: os retratos na mira saem sozinhos. Errou todo mundo: saem logo depois da ESQUIVA.
   * Acertou: esperam o dano cair em cada herói acertado (ou 12 s, se ninguém aplicar o dano).
   */
  static #defTimer = null;
  static #defHits = null;
  static #scheduleDefExit(res) {
    clearTimeout(this.#defTimer);
    const hits = new Set(Object.entries(res).filter(([, r]) => r === 'hit').map(([k]) => k));
    this.#defHits = hits;
    this.#defTimer = setTimeout(() => this.#defLeave(), hits.size ? 12000 : 2600 / attackRate());
  }

  static #defDamaged(actor) {
    const hits = this.#defHits;
    if (!hits?.size) return;
    if (!hits.delete(actorKey(actor)) || hits.size) return;
    clearTimeout(this.#defTimer);
    // deixa o número de dano subir e o card tremer antes de sair
    this.#defTimer = setTimeout(() => this.#defLeave(), 1800 / attackRate());
  }

  static #defLeave() {
    this.#defHits = null;
    this.lastTargets = new Set();
    this.defResult = null;
    Hooks.callAll(`${MODULE_ID}.golpe`);
    this.refresh();
  }

  static #guarded = null;
  /** Guarda: escudo no card e no retrato enquanto valer; ao ativar, um pulso de escudo nos dois. */
  static #guardFx(party, activeHero) {
    const now = new Set(party.filter((c) => FU.hasGuard(c.actor)).map((c) => c.id));
    const fresh = this.#guarded ? [...now].filter((id) => !this.#guarded.has(id)) : [];
    this.#guarded = now;
    if (!fresh.length) return;
    requestAnimationFrame(() => {
      for (const id of fresh) {
        const targets = [this.#cardOf(id)];
        if (activeHero?.id === id) targets.push(this.#bustOf(id));
        for (const el of targets.filter(Boolean)) {
          el.classList.remove('is-guard-on');
          void el.offsetWidth;
          el.classList.add('is-guard-on');
          setTimeout(() => el.classList.remove('is-guard-on'), 1400);
        }
      }
    });
  }

  /** Combate acabou: nada da vez anterior pode ficar na tela (retratos na mira, faixa, leque). */
  static #clearTurnUi() {
    this.lastTargets = new Set();
    this.defResult = null;
    this.#focusCid = null;
    if (this.#lastActive) FU.clearTargets();
    this.#lastActive = undefined;
    this.remote = null;
    this.picking = null;
    Sync.reset(null);
    this.root.dataset.foeturn = '0';
    try {
      grayCanvas(false);
    } catch (err) {
      quiet('stage', err);
    }
  }

  static #calm() {
    try {
      if (game.settings.get(MODULE_ID, 'reduceFx')) return true;
    } catch (err) {
      quiet('stage', err);
    }
    return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  /* Cada patente tem um desenho próprio: soldado < elite < campeão < vilão menor < vilão < vilão supremo */
  static #tierOf(actor) {
    const s = actor?.system ?? {};
    const v = s.villain?.value;
    if (v === 'supreme') return 'supreme';
    if (v === 'major') return 'major';
    if (v === 'minor') return 'minor';
    const r = s.rank?.value;
    if (r === 'champion') return 'champion';
    if (r === 'elite') return 'elite';
    return 'soldier';
  }

  static #focusCid = null;
  static remote = null;
  /** Heróis atingidos por um golpe já rolado: o que a live pode saber dos alvos. */
  static confirmedHits() {
    return new Set(Object.keys(this.defResult?.res ?? {}));
  }

  static lastTargets = new Set();
  static defResult = null; // { stamp, res: {key: 'hit'|'miss'}, crit, fumble }

  /** Só um computador transmite a vez do herói: o do jogador dono (ou o mestre, se o jogador não estiver on). */
  static #isBroadcaster(actor) {
    if (!game.user.isGM) return true;
    return !game.users.some((u) => u.active && !u.isGM && actor.testUserPermission?.(u, 'OWNER'));
  }

  /** Alvos que o mestre marcou pelo próprio Foundry durante este turno. */
  static #gmAims = new Set();

  /** Alvos que contam para o destaque: escolha em andamento (minha ou do comandante) + o último ataque. */
  static focusTargets() {
    const active = FU.activeCombatant(FU.activeCombat());
    // o golpe do herói já aparece no resultado: a mira some junto com a escolha
    const out = new Set(active && FU.isHero(active) ? [] : this.lastTargets);
    if (active && !FU.isHero(active) && (!game.user.isGM || streamOn())) {
      if (streamOn()) for (const k of [...(this.remote?.live?.targets ?? []), ...(this.picking?.ids ?? []), ...this.#gmAims]) out.add(k);
      return out;
    }
    for (const k of this.picking?.ids ?? this.remote?.targets ?? []) out.add(k);
    return out;
  }

  /** Apoio sem cura (proteção, bênção) aparece no cartão quando o efeito entra na ficha, nunca ao lançar. */
  static #support(effect) {
    const actor = effect?.parent;
    const combat = FU.activeCombat();
    if (!combat || actor?.type !== 'character' || effect.disabled || effect.statuses?.size || this.els.stage.hidden) return;
    this.#bless(combat, actor);
  }

  /** Luz sobre o cartão de quem recebeu. O desenho do Azure toca no mapa, que fica por baixo da HUD. */
  static #blessed = new Map();
  static #bless(combat, actor, kind = 'hp') {
    if (reduceFx()) return;
    if (Date.now() - (this.#blessed.get(actor.uuid) ?? 0) < 700) return;
    const c = [...combat.combatants].find((x) => x.actor?.uuid === actor.uuid);
    const card = c && this.#cardOf(c.id);
    if (!card?.offsetWidth) return;
    this.#blessed.set(actor.uuid, Date.now());
    const r = this.#domToStage(card.getBoundingClientRect());
    const el = document.createElement('div');
    el.className = `lq-cura is-${kind}`;
    Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`, fontSize: `${r.w / 10}px` });
    el.innerHTML = `<b></b>${Array.from({ length: 7 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}`;
    this.#fxHost().appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }

  static #rememberTargets(msg) {
    if (!visibleAction(msg)) return;
    try {
      const check = msg.getFlag?.('projectfu', 'Check');
      const list = check?.additionalData?.targets;
      if (!Array.isArray(list)) return;
      const keys = new Set();
      const res = {};
      for (const t of list) {
        const a = t?.uuid ? fromUuidSync(t.uuid) : null;
        const actor = a?.actor ?? a;
        if (!actor) continue;
        const k = actorKey(actor);
        keys.add(k);
        if (t.result === 'hit' || t.result === 'miss') res[k] = t.result;
      }
      this.lastTargets = keys;
      if (Object.keys(res).length) {
        Hooks.callAll(`${MODULE_ID}.golpe`);
        this.defResult = { stamp: Date.now(), res, crit: !!check.critical, fumble: !!check.fumble };
        this.#scheduleDefExit(res);
        // o mesmo efeito no card do herói: acerto treme e pisca, esquiva desvia
        requestAnimationFrame(() => {
          for (const [k, r] of Object.entries(res)) {
            const card = Leque.cardOfActor(k);
            if (!card) continue;
            const cls = r === 'hit' ? (check.critical ? 'is-res-crit' : 'is-res-hit') : 'is-res-miss';
            card.classList.remove('is-res-hit', 'is-res-crit', 'is-res-miss');
            void card.offsetWidth;
            card.classList.add(cls);
            setTimeout(() => card.classList.remove(cls), 1000);
          }
        });
      }
      this.refresh();
    } catch (err) {
      quiet('stage', err);
    }
  }

  /** 0.21.0: guarda a ação do herói da vez (item, teste e resultado em cada alvo) para o resumo. */
  static #recordAction(msg) {
    try {
      const combat = FU.activeCombat();
      const active = combat ? FU.activeCombatant(combat) : null;
      if (!active) return;
      if (!visibleAction(msg)) return;
      const check = msg.getFlag?.('projectfu', 'Check');
      const itemUuid = msg.getFlag?.('projectfu', 'Item');
      if (!check && !itemUuid) return;
      const item = itemUuid ? fromUuidSync(itemUuid) : null;
      const actor = check?.actorUuid ? fromUuidSync(check.actorUuid) : (item?.parent ?? null);
      if (actor && (!active.actor || actorKey(actor) !== actorKey(active.actor))) return;
      const KIND = { weapon: 'ATAQUE', customWeapon: 'ATAQUE', basic: 'ATAQUE', spell: 'MAGIA', consumable: 'ITEM', skill: 'HABILIDADE', heroic: 'HABILIDADE HEROICA', miscAbility: 'HABILIDADE' };
      const prev = this.#lastAct?.cid === active.id && Date.now() - this.#lastAct.t < 4000 ? this.#lastAct : null;
      const act = prev ?? { cid: active.id, t: Date.now(), name: '', kind: '', total: null, crit: false, fumble: false, targets: [] };
      act.t = Date.now();
      if (item?.name) {
        act.name = item.name;
        act.kind = KIND[item.type] ?? act.kind;
      }
      if (check) {
        act.total = Number.isFinite(Number(check.result)) ? Number(check.result) : act.total;
        act.crit = !!check.critical;
        act.fumble = !!check.fumble;
        for (const t of check.additionalData?.targets ?? []) {
          const a = t?.uuid ? fromUuidSync(t.uuid) : null;
          const ta = a?.actor ?? a;
          if (!ta) continue;
          let row = act.targets.find((x) => x.uuid === ta.uuid);
          if (!row) act.targets.push((row = { uuid: ta.uuid, name: ta.name, result: null, hp: 0 }));
          if (t.result === 'hit' || t.result === 'miss') row.result = t.result;
        }
      }
      if (!act.name && !act.targets.length) return;
      this.#lastAct = act;
      this.refresh();
    } catch (err) {
      warn('resumo', err);
    }
  }

  /** Dano ou cura que chegou logo depois da ação entra no resumo. */
  static #actHp(actor, dhp) {
    const act = this.#lastAct;
    if (!act || Date.now() - act.t > 25000) return;
    let row = act.targets.find((x) => x.uuid === actor.uuid);
    if (!row) act.targets.push((row = { uuid: actor.uuid, name: actor.name, result: null, hp: 0 }));
    row.hp += dhp;
    this.refresh();
  }

  /** Entradas de uma categoria: { key, name, tag, cost, dim, summary, run(targets) , target } */
  static #entries(actor, cat) {
    // com Barragem ou Chuva de Lâminas, o selo mostra só o que a arma já dá de graça
    const seal = (it, extra) => {
      const n = extra?.by ? extra.free : FU.targetRule(it).rule === 'multiple' ? FU.targetRule(it).max : 1;
      return n > 1 ? `MULTI ${n}` : '';
    };
    const extraOf = (it) => (cat === 'attack' && FU.WEAPON_TYPES.includes(it.type) ? FU.weaponTargets(it) : null);
    const item = (it) => ({
      key: it.id,
      cat,
      name: it.name,
      img: it.img,
      el: FU.damageTypeOf(it),
      tag: seal(it, extraOf(it)),
      extra: extraOf(it), // um alvo a mais, pago
      cost: FU.costText(it),
      dim: !FU.canAfford(actor, it),
      summary: FU.summaryOf(it),
      desc: plain(it.system?.description?.value ?? it.system?.description ?? it.system?.summary?.value, 2400),
      targetTxt: FU.targetText(it),
      target: FU.targetRule(it),
      melee: FU.reachOf(it) === 'melee',
      attackOrSpell: cat === 'attack' || cat === 'spells',
      offensive: FU.isOffensive(it),
      gamble: isGamble(it) ? it : null, // rola antes de mirar
      ask: choiceOf(actor, it, (targets) => FU.useItem(actor, it, targets)),
      run: async (targets) => {
        await FU.useItem(actor, it, targets);
        afterCast(actor, it, targets);
        afterHaste(actor, it, targets);
      },
      ...(cat === 'skills' ? specialOf(actor, it) : null),
    });
    if (cat === 'attack') {
      const list = FU.attacksOf(actor).map(item);
      return classAttacks(actor, list);
    }
    if (cat === 'skills') {
      const own = classEntries(actor);
      return [...own.list, ...FU.skillsOf(actor).filter((it) => !own.hidden.has(it.id)).map(item)];
    }
    if (cat === 'spells') return FU.spellsOf(actor).map(item);
    if (cat === 'items') return FU.consumablesOf(actor).map(item);
    if (cat === 'actions') {
      return ACTIONS.map((x) => ({
        key: x.key, cat, name: x.name, tag: '', cost: '', dim: false, summary: x.note, target: x.target ?? { rule: 'none', max: 0 }, offensive: x.key === 'study',
        ask: x.key === 'study' ? studyChoice(actor) : null,
        run: async (targets) => (x.key !== 'study' || await mayStudy(actor, targets) ? FU.basicAction(actor, x.key, targets) : null),
      }));
    }
    return [];
  }

  /* ---- camada do mapa: alvos e criaturas ---- */
  static #tokenRect(c) {
    try {
      const tok = c?.token?.object ?? canvas?.tokens?.get?.(c?.tokenId);
      if (!tok?.visible && !game.user.isGM) return null;
      if (!tok) return null;
      const b = tok.bounds ?? { x: tok.x, y: tok.y, width: tok.w, height: tok.h };
      const m = canvas.stage.worldTransform;
      const view = canvas.app?.view?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
      const p1 = m.apply({ x: b.x, y: b.y });
      const p2 = m.apply({ x: b.x + b.width, y: b.y + b.height });
      const s = this.scale;
      return {
        x: (view.left + p1.x - this.offset.x) / s,
        y: (view.top + p1.y - this.offset.y) / s,
        w: (p2.x - p1.x) / s,
        h: (p2.y - p1.y) / s,
      };
    } catch (err) {
      quiet('stage: posição do token', err);
      return null;
    }
  }

  static #refreshWorld() {
    if (this.#worldRaf) return;
    this.#worldRaf = requestAnimationFrame(() => {
      this.#worldRaf = 0;
      try {
        this.#world();
      } catch (err) {
        warn('world', err);
      }
    });
  }

  /** Escolhendo alvos: a criatura sob o mouse já salta. */
  static #aimed = null;

  static #world() {
    const combat = FU.activeCombat();
    if (!combat || this.els.stage.hidden) {
      popFoes(new Map());
      return this.#set(this.els.world, '');
    }
    const p = this.picking;
    const active = FU.activeCombatant(combat);
    const userTargets = new Set([...(game.user.targets ?? [])].map((t) => t.actor && actorKey(t.actor)));
    const focus = this.focusTargets();
    const out = [];
    const fallen = new Set();
    const popped = new Map(); // a própria criatura salta do cenário, sem marca em volta
    const state = game.user.isGM && !p ? FU.combatState(combat) : null;
    for (const c of FU.foesOf(combat)) {
      const ko = FU.outOfFight(c);
      if (ko && c.token?.id) fallen.add(c.token.id);
      const r = this.#tokenRect(c);
      if (!r) continue;
      const key = actorKey(c.actor);
      const on = p ? p.ids.has(key) : focus.has(key);
      const name = (c.token?.name ?? c.actor.name).toUpperCase();
      const s = c.actor.system;
      const rank = s.villain?.value ? FU.VILLAIN_PT[s.villain.value] : FU.RANK_PT[s.rank?.value] ?? '';
      const { hp } = FU.res(c.actor);
      const pct = hp.max > 0 ? clamp((hp.value / hp.max) * 100, 0, 100) : 0;
      const ready = state && FU.turnInfo(combat, c, state).canStart;
      const agir = ready ? `<button type="button" class="osc-wagir" data-act="start" data-id="${c.id}">▶ AGIR</button>` : '';
      // 0.20.2: nome e barra embaixo do token quebram a imersão; só aparecem se o mestre ligar a opção
      const tags = setting('tokenLabels') === true;
      const bars = tags && game.user.isGM ? `<span class="osc-wbar"><i style="width:${pct.toFixed(1)}%"></i></span>` : '';
      const label = !tags ? '' : on ? `<span class="osc-wlabel is-on">ALVO · ${esc(name)}</span>` : `<span class="osc-wlabel">${esc(name)}${rank ? ` · ${esc(rank)}` : ''}</span>`;
      const size = Math.max(r.w, r.h);
      const turn = c.id === active?.id && setting('glowTurn') !== false;
      const pickable=p && !p.draw;
      if (!ko && c.token?.id && (on || turn || (pickable && this.#aimed === key))) popped.set(c.token.id, on ? 'mira' : 'vez');
      out.push(`<div class="osc-wtok${ko ? ' is-ko' : ''}${on ? ' is-on' : ''}${turn ? ' is-turn' : ''}${pickable ? ' is-pickable' : ''}" data-tok="${esc(key)}" style="left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px;width:${r.w.toFixed(1)}px;height:${r.h.toFixed(1)}px;--sz:${size.toFixed(1)}px"
        ${pickable ? `data-act="toggle" data-key="${esc(key)}"` : ''}>
        ${ko ? `<span class="osc-ko-label">✕ DERROTADO</span>` : ''}
        ${turn ? '<span class="osc-glitch" ><i></i><i></i><i></i></span>' : ''}
        <span class="osc-wfoot">${bars}${label}${agir}</span></div>`);
    }
    this.#set(this.els.world, out.join(''));
    Leque._recap(); // as criaturas podem ter chegado ao canto do resumo
    popFoes(popped);
    // vez das criaturas: o mapa fica cinza, menos a criatura da vez e os alvos
    const foeTurn = this.root.dataset.foeturn === '1';
    const keep = new Set();
    if (foeTurn) {
      if (active?.token?.id) keep.add(active.token.id);
      for (const c of combat.combatants) {
        if (c.token?.id && c.actor && (focus.has(actorKey(c.actor)) || userTargets.has(actorKey(c.actor)))) keep.add(c.token.id);
      }
      for (const u of game.users ?? []) if (u.isGM) for (const t of u.targets ?? []) if (t?.id) keep.add(t.id);
    }
    grayCanvas(foeTurn, keep, fallen);
  }

  /* ---------------------------------------------------------------- */
  /* Animação de ataque: do retrato/card até o alvo (todos veem)       */
  /* ---------------------------------------------------------------- */
  static #domToStage(r) {
    const s = this.scale || 1;
    return { x: (r.left - this.offset.x) / s, y: (r.top - this.offset.y) / s, w: r.width / s, h: r.height / s };
  }

  /** Ponto (centro) de um ator no palco: token na cena, retrato do herói da vez ou card do herói. */
  static #anchorOf(combat, actor) {
    if (!actor) return null;
    const c = [...combat.combatants].find((x) => x.actor && actorKey(x.actor) === actorKey(actor));
    if (c) {
      const t = this.#tokenRect(c);
      if (t) return { x: t.x + t.w / 2, y: t.y + t.h / 2, size: Math.max(t.w, t.h) };
    }
    const defP = c ? this.#portraitOf(c.id)?.querySelector('.lq-ey') : null;
    if (defP) {
      const r = this.#domToStage(defP.getBoundingClientRect());
      if (r.w > 0) return { x: r.x + r.w * 0.55, y: r.y + r.h * 0.4, size: 120, bust: true, named: !!defP.closest('.lq-dq') };
    }
    const bust = c && this.#bustOf(c.id);
    if (bust) {
      const r = this.#domToStage(bust.getBoundingClientRect());
      if (r.w > 0) return { x: r.x + r.w * 0.6, y: r.y + r.h * 0.35, size: 120, bust: true };
    }
    const card = c && this.#cardOf(c.id);
    if (card) {
      const r = this.#domToStage(card.getBoundingClientRect());
      return { x: r.x + r.w / 2, y: r.y + r.h / 2, size: Math.max(r.w, r.h) * 0.8 };
    }
    return null;
  }

  static #lastFx = null;
  static #attackFx(msg) {
    if (!visibleAction(msg)) return;
    try {
      const why = (m) => console.debug(`${MODULE_ID} | animação de ataque: ${m}`);
      if (setting('reduceFx') === true) return why('efeitos reduzidos');
      if (this.els.stage.hidden) return why('interface escondida');
      if (azureActive()) return; // o Azure Fabula anima (com a ponte para heróis sem token)
      const check = msg.getFlag?.('projectfu', 'Check');
      if (!check) return;
      if (check.id && this.#lastFx === check.id) return why('cartão refeito do mesmo teste');
      this.#lastFx = check.id;
      const targets = check.additionalData?.targets;
      if (!Array.isArray(targets) || !targets.length) return why('mensagem sem alvos');
      const combat = FU.activeCombat();
      if (!combat) return why('sem combate ativo');
      const src = this.#anchorOf(combat, check.actorUuid ? fromUuidSync(check.actorUuid) : null);
      if (!src) return why('origem não encontrada na tela');
      why(`${targets.length} alvo(s)`);
      const miss = (t) => t.result === 'miss';
      targets.forEach((t, i) => {
        const dst = this.#anchorOf(combat, t.uuid ? fromUuidSync(t.uuid) : null);
        // A faixa do golpe já escreve ESQUIVOU: o ERROU solto só entra onde não há faixa.
        if (dst) setTimeout(() => this.#playFx(src, dst, { miss: miss(t), label: !dst.named, crit: !!check.critical }), i * 220 / attackRate());
      });
    } catch (err) {
      warn('fx', err);
    }
  }

  static #playFx(src, dst, { miss = false, crit = false, label = true } = {}) {
    const layer = document.createElement('div');
    layer.className = `osc-fx${crit ? ' is-crit' : ''}${miss ? ' is-miss' : ''}`;
    const dx = dst.x - src.x;
    const dy = dst.y - src.y;
    const len = Math.hypot(dx, dy);
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    layer.innerHTML = `<span class="osc-fx-beam" style="left:${src.x}px;top:${src.y}px;width:${len}px;rotate:${ang}deg"><i></i><i></i></span>
      <span class="osc-fx-hit" style="left:${dst.x}px;top:${dst.y}px;--sz:${Math.max(60, dst.size)}px"><i></i><i></i><b>${miss && label ? 'ERROU' : ''}</b></span>`;
    this.#fxHost().appendChild(layer);
    const beam = layer.querySelector('.osc-fx-beam');
    const hit = layer.querySelector('.osc-fx-hit');
    const speed = attackRate();
    const trail = beam.animate(
      [
        { clipPath: 'inset(0 100% 0 0)', opacity: 1 },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.45 },
        { clipPath: 'inset(0 0 0 100%)', opacity: 0.2 },
      ],
      { duration: 650 / speed, easing: 'linear', fill: 'forwards' },
    );
    const impact = hit.animate(
      [
        { transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 1, offset: 0.35 },
        { transform: 'translate(-50%,-50%) scale(1.35)', opacity: 0 },
      ],
      { duration: 975 / speed, delay: 320 / speed, easing: 'ease-out', fill: 'both' },
    );
    Promise.allSettled([trail.finished, impact.finished]).then(() => layer.remove());
  }

  /* ---- dano por elemento: o FU avisa o tipo no evento de dano; quem aplicou repassa pelo socket ---- */
  static dmgType = new Map();
  static #elemental(el, actor) {
    const t = this.dmgType.get(actor.uuid);
    if (!t || Date.now() - t.at > 5000) return;
    const E = DMG_ELEM[t.type];
    if (!E) return;
    el.classList.add('is-elem', `el-${t.type}`);
    el.style.setProperty('--ec', E.c);
    const tag = document.createElement('small');
    tag.textContent = E.n;
    el.appendChild(tag);
  }

  /* ---- dano, cura e PM: números subindo do card ou do token ---- */
  static #prev = new Map();

  static #remember(actor) {
    const r = FU.res(actor);
    this.#prev.set(actor.uuid, { hp: r.hp.value, mp: r.mp.value });
  }

  static #onResource(actor, changes) {
    try {
      const touched = foundry.utils.getProperty(changes, 'system.resources');
      if (!touched || this.els.stage.hidden) return;
      const combat = FU.activeCombat();
      if (!combat) return;
      const before = this.#prev.get(actor.uuid);
      // quem não atualizou o ator (outros jogadores) não passa pelo preUpdate: usa o último valor visto
      const now = FU.res(actor);
      const old = before ?? this.#seen.get(actor.uuid);
      this.#seen.set(actor.uuid, { hp: now.hp.value, mp: now.mp.value });
      this.#prev.delete(actor.uuid);
      if (!old) return;
      const dhp = now.hp.value - old.hp;
      const dmp = now.mp.value - old.mp;
      // espera um instante: o tipo do dano (elemento) chega pelo socket de quem aplicou
      if (dhp) setTimeout(() => this.#popNumber(combat, actor, dhp, 'hp'), dhp < 0 ? 160 : 0);
      if (dhp < 0) this.#defDamaged(actor);
      if (dhp > 0 || dmp > 0) this.#bless(combat, actor, dhp > 0 ? 'hp' : 'mp');
      if (dhp) this.#actHp(actor, dhp);
      if (dmp) setTimeout(() => this.#popNumber(combat, actor, dmp, 'mp'), dhp ? 260 : 0);
    } catch (err) {
      warn('números', err);
    }
  }

  static #seen = new Map();

  /** Guarda PV/PM de todos no combate, para os clientes que só recebem a atualização. */
  static #snapshot(combat) {
    for (const c of combat?.combatants ?? []) {
      if (!c.actor) continue;
      const r = FU.res(c.actor);
      this.#seen.set(c.actor.uuid, { hp: r.hp.value, mp: r.mp.value });
    }
  }

  static #popNumber(combat, actor, delta, kind) {
    const c = [...combat.combatants].find((x) => x.actor && x.actor.uuid === actor.uuid);
    if (!c) return;
    let box = null;
    const card = this.#cardOf(c.id);
    const defP = this.#portraitOf(c.id);
    if (defP && kind === 'hp') {
      const r = this.#domToStage(defP.getBoundingClientRect());
      const cls = delta < 0 ? 'is-dmg' : 'is-heal';
      defP.classList.remove('is-dmg', 'is-heal');
      void defP.offsetWidth;
      defP.classList.add(cls);
      setTimeout(() => defP.classList.remove(cls), 900);
      const el = document.createElement('div');
      el.className = `osc-pop is-big ${delta < 0 ? 'is-dmg' : 'is-heal'}`;
      el.textContent = `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`;
      if (delta < 0) this.#elemental(el, actor);
      el.style.left = `${r.x - 40}px`;
      el.style.top = `${r.y + r.h * 0.35}px`;
      this.#fxHost().appendChild(el);
      el.animate(
        [
          { transform: 'translate(-50%, 0) scale(.5)', opacity: 0 },
          { transform: 'translate(-50%, -30px) scale(1.4)', opacity: 1, offset: 0.2 },
          { transform: 'translate(-50%, -50px) scale(1.1)', opacity: 1, offset: 0.7 },
          { transform: 'translate(-50%, -80px) scale(1)', opacity: 0 },
        ],
        { duration: 1900, easing: 'ease-out', fill: 'forwards' },
      );
      setTimeout(() => el.remove(), 1950);
      return;
    }
    if (card) {
      box = this.#domToStage(card.getBoundingClientRect());
      const cls = delta < 0 && kind === 'hp' ? 'is-hit' : delta > 0 && kind === 'hp' ? 'is-heal' : 'is-mp';
      card.classList.remove('is-hit', 'is-heal', 'is-mp');
      void card.offsetWidth;
      card.classList.add(cls);
      setTimeout(() => card.classList.remove(cls), 900);
      const bust = (cls === 'is-hit' || cls === 'is-heal') && this.#bustOf(c.id);
      if (bust) {
        bust.classList.remove('is-hit', 'is-heal');
        void bust.offsetWidth;
        bust.classList.add(cls);
        setTimeout(() => bust.classList.remove(cls), cls === 'is-hit' ? 600 : 1100);
      }
    } else {
      const t = this.#tokenRect(c);
      if (t) box = { x: t.x, y: t.y, w: t.w, h: t.h };
    }
    if (!box) return;
    const el = document.createElement('div');
    const sign = delta > 0 ? '+' : '−';
    const label = kind === 'mp' ? ` PM` : '';
    el.className = `osc-pop ${kind === 'mp' ? 'is-mp' : delta < 0 ? 'is-dmg' : 'is-heal'}`;
    el.textContent = `${sign}${Math.abs(delta)}${label}`;
    if (kind === 'hp' && delta < 0) this.#elemental(el, actor);
    el.style.left = `${box.x + box.w / 2}px`;
    el.style.top = `${box.y + box.h * 0.3}px`;
    this.#fxHost().appendChild(el);
    el.animate(
      [
        { transform: 'translate(-50%, 0) scale(.6)', opacity: 0 },
        { transform: 'translate(-50%, -24px) scale(1.25)', opacity: 1, offset: 0.2 },
        { transform: 'translate(-50%, -40px) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%, -64px) scale(.95)', opacity: 0 },
      ],
      { duration: 1750, easing: 'ease-out', fill: 'forwards' },
    );
    setTimeout(() => el.remove(), 1800);
  }

  /** Ponto na TELA (px) do herói: retrato grande se for o da vez, senão o card. Usado pela ponte do Azure. */
  static screenAnchor(actor, role = 'origem') {
    const combat = FU.activeCombat();
    if (!combat || this.els.stage.hidden) return null;
    const c = [...combat.combatants].find((x) => x.actor && actorKey(x.actor) === actorKey(actor));
    if (!c) return null;
    // 0.18.1: o evento do ataque pode chegar antes do retrato na mira ser desenhado: desenha agora
    if (!this.#portraitOf(c.id) && this.#needsDef(combat, actor)) {
      this.lastTargets = new Set([...this.lastTargets, actorKey(actor)]);
      try {
        this.render();
      } catch (err) {
        quiet('stage', err);
      }
    }
    const defP = this.#portraitOf(c.id);
    if (defP?.offsetWidth) {
      // mede pela posição no layout (sem a animação de entrada, que desloca o retrato)
      const host = defP.offsetParent?.getBoundingClientRect();
      const s = Leque.scale || 1;
      if (host) return { x: host.left + (defP.offsetLeft + defP.offsetWidth * 0.55) * s, y: host.top + (defP.offsetTop + defP.offsetHeight * 0.4) * s };
    }
    // quem recebe é o cartão, mesmo quando é o herói da vez: o retrato é só de quem age
    const bust = role === 'alvo' ? null : this.#bustOf(c.id);
    if (bust) {
      const r = bust.getBoundingClientRect();
      if (r.width > 0) return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.35 };
    }
    const card = this.#cardOf(c.id);
    if (card) {
      const r = card.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return null;
  }

  /** Vez de uma criatura e o alvo é herói: o alvo deve aparecer como retrato na mira. */
  static #needsDef(combat, actor) {
    const active = combat.combatant;
    if (!active || FU.isHero(active)) return false;
    return actor?.type === 'character';
  }

  /** Para testes: dispara o efeito entre dois atores. */
  static testFx(fromActor, toActor) {
    const combat = FU.activeCombat();
    if (!combat) return;
    const a = this.#anchorOf(combat, fromActor);
    const b = this.#anchorOf(combat, toActor);
    if (a && b) this.#playFx(a, b);
  }

  static async #onClick(ev) {
    const b = ev.target.closest('[data-act]');
    if (!b || b.disabled || streamOn()) return;
    ev.preventDefault();
    ev.stopPropagation();
    const combat = FU.activeCombat();
    const act = b.dataset.act;
    try {
      switch (act) {
        case 'openforge':
          return openForge();
        case 'roster':
          return openRoster();
        case 'addheroes':
          return combat ? addHeroes() : openRoster();
        case 'endsession': {
          const {Interlude}=await import('./features/interlude/interlude.mjs');
          return Interlude.openSession();
        }
        case 'viloes': return openVillains();
        case 'vilao': return announceVillain();
        case 'migration': return openMigration();
        case 'diagnose': return diagnose();
        case 'retratos': return openPortraits();
        case 'endcombat':
          return game.user.isGM ? combat?.endCombat() : null;
        case 'settings':
          return openSettings();
        case 'personal':
          return openPersonalize(() => this.refresh());
        case 'gcheck': {
          const fromCombat = combat ? FU.partyOf(combat).map((c) => c.actor).filter(Boolean) : [];
          const list = fromCombat.length ? fromCombat : game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner);
          return GroupCheck.request([...new Map(list.map((a) => [a.id, a])).values()]);
        }
        case 'gcroll':
          return GroupCheck.roll(b.dataset.actor);
        case 'gccancel':
          return GroupCheck.cancel();
        case 'ini':
          return await initiativeClick(b.dataset.key, b.dataset.actor);
        case 'battlebg':
          return pickBattleBg(canvas?.scene);
        case 'interlude':
          return Hooks.call(`${MODULE_ID}.interlude`);
        case 'conversa':
          return Hooks.callAll(`${MODULE_ID}.conversa`);
        case 'exploremap':
          return Hooks.call(`${MODULE_ID}.toggleMap`, canvas?.scene);
        case 'advanceRound':
          return await FU.advanceRound(combat, Number(b.dataset.v));
        case 'reopen':
          this.gm.closedId = null;
          return this.refresh();
        case 'start':
          return FU.startTurn(combat, combat?.combatants.get(b.dataset.id));
        case 'end': {
          this.openCat = null;
          this.picking = null;
          return FU.endTurn(combat, combat?.combatants.get(b.dataset.id));
        }
        case 'cat':
          return this.#openCat(combat, b.dataset.cat);
        case 'close':
          this.preview = null;
          this.openCat = null;
          return this.refresh();
        case 'use':
          return this.#useHero(combat, b.dataset.key);
        case 'card':
          if (ev.shiftKey && !this.picking) {
            const actor=combat?.combatants.get(b.dataset.id)?.actor ?? game.actors?.get(b.dataset.actor);
            this.armed=null;
            if(actor?.isOwner || game.user.isGM || actor?.testUserPermission?.(game.user,'OBSERVER')) actor?.sheet?.render(true);
            return;
          }
          if (ev.detail >= 2 && (this.picking || setting('cardDouble')==='sheet')) return;
          return this.#clickCard(combat, b);
        case 'toggle':
          return this.#toggle(b.dataset.key);
        case 'back':
          this.picking = null;
          return this.refresh();
        case 'confirm':
          return this.#confirm(combat);
        case 'draw':
          return this.#draw(combat, false);
        case 'redraw':
          return this.#draw(combat, true);
        case 'manual':
          this.picking.draw = null;
          return this.refresh();
        case 'gmcat':
          this.preview = null;
          this.picking = null;
          this.gm.openCat = this.gm.openCat === b.dataset.cat ? null : b.dataset.cat;
          return this.refresh();
        case 'power':
          await choosePower(combat,b.dataset);
          return this.refresh();
        case 'guard': {
          const hero = combat?.combatants.get(this.selectedId);
          if (hero) await useGuard(combat, hero, b.dataset.key);
          this.openCat = null;
          return this.refresh();
        }
        case 'gmguard': {
          this.preview = null;
          const c = combat?.combatants.get(this.gm.combatantId);
          if (c && permitted(combat,c)) await guardOnce(combat, c, FU.basicAction);
          return this.refresh();
        }
        case 'dismissAction':
          this.preview = null;
          return this.refresh();
        case 'executeAction': {
          const action = this.preview;
          this.preview = null;
          const who = FU.activeCombatant(combat);
          if (!action || !canAct(combat, who, action.turn) || action.id !== who.id) return;
          const entry = this.#entries(who.actor, action.cat).find(x => x.key === action.key);
          if (entry) return this.#beginUse(combat, who, entry, {gm:action.gm});
          return;
        }
        case 'gmuse':
          return this.#useGm(combat, b.dataset.cat, b.dataset.key);
      }
    } catch (err) {
      warn(act, err);
    }
  }

  static #onContext(ev) {
    const card = ev.target.closest('#lq-st .lq-cd, #lq-st .lq-plV');
    if (!card) return;
    ev.preventDefault();
    const actor = game.actors.get(card.dataset.actor);
    if (!actor?.isOwner) return;
    this.#openCtx(actor, card);
  }

  /** Menu de clique direito do herói: cor e arte. */
  static #openCtx(actor, card) {
    this.root.querySelector('.osc-ctx')?.remove();
    const m = document.createElement('div');
    m.className = 'osc-ctx osc-neon';
    m.innerHTML = `<div class="osc-ctx-head">${esc(actor.name.toUpperCase())}</div>
      <button type="button" data-k="color"><i class="osc-ctx-dot"></i>COR DO PERSONAGEM</button>
      <button type="button" data-k="art">ARTE DO RETRATO</button>
      <button type="button" data-k="frame">AJUSTAR RETRATO</button>
      <button type="button" data-k="eyes">AJUSTAR OLHAR</button>`;
    const dot = m.querySelector('.osc-ctx-dot');
    const hex = actor.getFlag?.(MODULE_ID, 'color');
    if (hex) dot.style.background = hex;
    this.root.appendChild(m);
    // só depois de entrar na página dá para saber o tamanho: o menu inteiro fica dentro da janela
    const at = (v, size, max) => Math.max(8, Math.min(v, max - size - 8));
    const zoom = Number(getComputedStyle(m).zoom) || 1;
    const box = m.getBoundingClientRect();
    // o menu abre em cima do cartão clicado, sem cobrir o grupo nem os comandos
    const from = card.getBoundingClientRect();
    const [x, y] = [from.left, from.top > box.height + 20 ? from.top - box.height - 12 : from.bottom + 12];
    m.style.left = `${at(x, box.width, window.innerWidth) / zoom}px`;
    m.style.top = `${at(y, box.height, window.innerHeight) / zoom}px`;
    const close = () => {
      m.remove();
      document.removeEventListener('pointerdown', away, true);
    };
    const away = (e) => {
      if (!m.contains(e.target)) close();
    };
    setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
    m.addEventListener('click', (e) => {
      const k = e.target.closest('button')?.dataset.k;
      if (!k) return;
      e.stopPropagation();
      close();
      if (k === 'color') pickHeroColor(actor);
      if (k === 'art') pickArt(actor);
      if (k === 'frame') openFrameEditor(actor, { ...portraitBox(), eyes: eyesOf(actor) });
      if (k === 'eyes') adjustEyes(actor);
    });
  }

  static async #openCat(combat, cat) {
    const hero = combat?.combatants.get(this.selectedId);
    if (!hero) return;
    this.picking = null;
    this.preview = null;
    this.openCat = this.openCat === cat ? null : cat;
    this.refresh();
  }

  static async #useHero(combat, key) {
    const hero = combat?.combatants.get(this.selectedId);
    if (!hero) return;
    const x = this.#entries(hero.actor, this.openCat).find((y) => y.key === key);
    if (!x) return;
    if (x.dim) ui.notifications.warn(x.why || 'Recurso insuficiente (o FU ainda vai confirmar).');
    if (this.#aims(x)) return this.#beginUse(combat, hero, x);
    return this.#inspect(hero, this.openCat, x);
  }

  /** A entrada pede alvos? Então a opção clicada já começa a mira. */
  static #aims(x) {
    return !!x.ask || !['none', 'self'].includes(x.target?.rule ?? 'none');
  }

  static #inspect(who, cat, x, gm = false) {
    this.picking = null;
    this.preview = { id: who.id, turn: FU.turnKey(FU.activeCombat()), cat, key:x.key, gm };
    this.refresh();
  }

  /** Começa a usar uma entrada: escolhe alvos (se precisar) e executa. */
  static #beginUse(combat, who, x, { gm = false } = {}) {
    const a = who.actor;
    if (x.ask) return this.#choose(combat, who, x, gm);
    if (x.gamble) return this.#gamble(combat, who, x, gm);
    const rule = x.target?.rule ?? 'none';
    if (rule === 'none') return this.#run(combat, who, x, x.fixed ?? null);
    if (rule === 'self') return this.#run(combat, who, x, [a]);
    // escolha começa vazia: alvos marcados de ações anteriores não contam (0.15.0)
    FU.clearTargets();
    const max = rule === 'special' ? 0 : x.target.max || 1;
    this.picking = {
      source: actorKey(a), combatantId: who.id, label: x.name, entry: x, max, gm,
      ids: new Set(), turn: FU.turnKey(combat),
      foesFirst: x.offensive || x.target.rule === 'weapon',
      costTxt: x.cost, draw: null,
    };
    // A intenção só ordena os grupos. A seleção manual sempre oferece ambos.
    this.preview = null;
    this.refresh();
  }

  static #asking = false;
  /** Uma janela de escolha por vez: o segundo clique no mesmo botão não abre outra. */
  static async #askOnce(open) {
    if (this.#asking) return null;
    this.#asking = true;
    try {
      return await open();
    } finally {
      this.#asking = false;
    }
  }

  /** Característica com escolhas (verso, receita, dança): pergunta antes, e a resposta diz o que mirar. */
  static async #choose(combat, who, x, gm) {
    const turn = FU.turnKey(combat);
    if (!canAct(combat, who, turn)) return;
    const choice = await this.#askOnce(x.ask);
    if (!choice || !canAct(combat, who, turn)) return this.refresh();
    return this.#beginUse(combat, who, { ...x, ask: null, ...choice }, { gm });
  }

  /** Apostar (LB p.192): rola antes de mirar; o dado escolhido diz quem é atingido. */
  static async #gamble(combat, who, x, gm) {
    const item = x.gamble;
    const turn = FU.turnKey(combat);
    const plan = await this.#askOnce(() => bet(combat, who.actor, item));
    if (!plan || !canAct(combat, who, turn)) return this.refresh();
    const entry = {
      ...x, gamble: null, target: plan.target, offensive: plan.kind === 'damage', cost: `${plan.faces.length * 10} PM`,
      name: `${x.name} · ${plan.face}`, summary: plan.text,
      run: (targets) => cast(combat, who.actor, item, plan, () => FU.useItem(who.actor, item, targets)),
    };
    const fixed = fixedTargets(combat, who.actor, plan);
    return fixed ? this.#run(combat, who, entry, fixed) : this.#beginUse(combat, who, entry, { gm });
  }

  static #toggle(key) {
    const p = this.picking;
    if (!p || p.draw) return;
    const target=candidates(FU.activeCombat()).find(x=>actorKey(x.a)===key);
    if (!target) return;
    if (p.ids.has(key)) p.ids.delete(key);
    else {
      const combat = FU.activeCombat();
      if (!game.user.isGM && unseen(combat, target.c, combat.combatants.get(p.combatantId))) {
        ui.notifications.warn(`${target.a.name} está invisível.`);
        return;
      }
      if (p.max === 1) p.ids.clear();
      if (p.max > 1 && p.ids.size >= p.max) {
        ui.notifications.warn(`No máximo ${p.max} alvos.`);
        return;
      }
      p.ids.add(key);
    }
    this.refresh();
  }

  static #clickCard(combat, b) {
    const c = combat?.combatants.get(b.dataset.id);
    if (!c) return;
    if (this.picking && !this.picking.draw) return this.#toggle(actorKey(c.actor));
    if (setting('cardDouble')==='sheet') return;
    // card com mini retrato = pode agir: o clique inicia o turno
    if (!FU.turnInfo(combat, c).canStart) return;
    if (this.armed && this.armed.id === c.id && this.armed.until > Date.now()) {
      this.armed = null;
      return FU.startTurn(combat, c);
    }
    this.armed = { id: c.id, until: Date.now() + 4000 };
    this.refresh();
    setTimeout(() => this.refresh(), 4100); // sem o segundo clique, volta a DISPONÍVEL
  }

  static async #confirm(combat) {
    const p = this.picking;
    if (!p) return;
    const who = combat?.combatants.get(p.combatantId);
    const actors = canAct(combat, who, p.turn) ? resolveSelection(combat, who, p) : null;
    if (!actors) {
      p.ids.clear();
      p.draw = null;
      ui.notifications.warn('O turno ou os alvos mudaram. Confira a seleção.');
      return this.refresh();
    }
    this.picking = null;
    this.refresh();
    await this.#run(combat, who, p.entry, actors);
  }

  static async #run(combat, who, x, targets) {
    if (!canAct(combat, who, this.#lastActive)) return;
    // os alvos escolhidos continuam em destaque até o resultado chegar no chat
    if (targets?.length) this.lastTargets = new Set(targets.filter(Boolean).map((t) => actorKey(t.actor ?? t)));
    if(!FU.isHero(who)&&!permitted(combat,who,x.key))return ui.notifications.warn('Ação indisponível neste turno.');
    this.openCat = null;
    this.gm.openCat = null;
    this.refresh();
    await x.run(targets);
    this.refresh();
  }

  /* ---- mestre ---- */
  static #useGm(combat, cat, key) {
    const c = combat?.combatants.get(this.gm.combatantId);
    if (!c) return;
    const x = this.#entries(c.actor, cat).find((y) => y.key === key);
    if (!x) return;
    if (this.#aims(x)) {
      if (!canAct(combat, c, FU.turnKey(combat)) || !permitted(combat, c, x.key)) return;
      return this.#beginUse(combat, c, x, { gm: true });
    }
    return this.#inspect(c, cat, x, true);
  }

  /** Sorteio do alvo (mestre): entre os heróis de pé; provocada mira quem provocou. */
  static #draw(combat, again) {
    const p = this.picking;
    if (!p) return;
    const who = combat.combatants.get(p.combatantId);
    if (!canAct(combat, who, p.turn)) return this.refresh();
    const pool = drawPool(combat, who, p.entry);
    const { heroes, forced, unknown } = pool;
    if (!heroes.length) return ui.notifications.warn('Nenhum herói elegível para o sorteio. Escolha os alvos manualmente.');
    p.ids = drawTargets(pool, p.max);
    let note = forced ? `Provocada por ${forced.actor.name} · alvo obrigatório.` : `Sorteado entre ${heroes.length} alvo${heroes.length===1?'':'s'}.`;
    const warnTxt = unknown ? 'Confira a origem de Provocar.' : 'Confira cobertura e restrições de alvo antes de usar.';
    if (again) note += ' (novo sorteio)';
    p.draw = { note, warn: warnTxt };
    this.refresh();
  }
}

/* ------------------------------------------------------------------ */
/* Mestre: adicionar heróis sem token ao combate                       */
/* ------------------------------------------------------------------ */
export async function addHeroes() {
  if (!game.user.isGM) return;
  const scene = canvas?.scene;
  if (!scene) return ui.notifications.warn('Abra uma cena antes.');
  const combat = FU.sceneCombat();
  if (!combat) return openRoster();
  const inCombat = new Set([...(combat?.combatants ?? [])].map((c) => c.actor?.id));
  // todos os personagens (type character); os que têm jogador vêm marcados
  const isPlayers = (a) => a.hasPlayerOwner || game.users.some((u) => u.character?.id === a.id);
  const rows = game.actors
    .filter((a) => a.type === 'character' && !inCombat.has(a.id))
    .sort((x, y) => Number(isPlayers(y)) - Number(isPlayers(x)) || x.name.localeCompare(y.name, 'pt-BR'));
  if (!rows.length) return ui.notifications.info('Todos os personagens já estão no combate.');
  const already = game.actors.filter((a) => a.type === 'character' && inCombat.has(a.id));
  const alreadyTxt = already.length ? `<p><small>Já no combate: ${already.map((a) => esc(a.name)).join(', ')}.</small></p>` : '';
  const content = `<p>Os heróis entram no combate sem token na cena. Eles aparecem nos cards e na faixa de rodada.</p>${alreadyTxt}
    <div class="osc-addlist">${rows
      .map((a) => `<label><input type="checkbox" name="h" value="${a.id}" checked> <img src="${esc(a.img)}" width="28" height="28"> ${esc(a.name)}</label>`)
      .join('')}</div>`;
  const ids = await Janela.wait({
    window: { title: 'Adicionar heróis ao combate' },
    content,
    buttons: [
      { action: 'ok', label: 'Adicionar', default: true, callback: (_ev, btn) => [...btn.form.querySelectorAll('input[name=h]:checked')].map((i) => i.value) },
      { action: 'cancel', label: 'Cancelar' },
    ],
    rejectClose: false,
  });
  if (!Array.isArray(ids) || !ids.length) return;
  await combat.createEmbeddedDocuments('Combatant', ids.map((actorId) => ({ actorId, sceneId: scene.id, hidden: false })));
  ui.notifications.info(`${ids.length} herói(s) adicionado(s) ao combate.`);
}

const DMG_ELEM = {
  physical: { c: '#f4f1ea', n: 'FÍSICO' }, fire: { c: '#ff6a2b', n: 'FOGO' }, ice: { c: '#8fe9ff', n: 'GELO' }, bolt: { c: '#ffe14a', n: 'RAIO' },
  air: { c: '#a6ffcf', n: 'AR' }, earth: { c: '#d9a35b', n: 'TERRA' }, dark: { c: '#b77bff', n: 'TREVAS' }, light: { c: '#fff5b8', n: 'LUZ' },
  poison: { c: '#b6ff3d', n: 'VENENO' }, untyped: { c: '#ffffff', n: '' },
};

/** Guarda o tipo do último dano de cada ator (e conta para os outros computadores). */
export function initDamageTypes() {
  const keep = (uuid, type) => uuid && type && Stage.dmgType.set(uuid, { type, at: Date.now() });
  Hooks.on('projectfu.events.damage', (ev) => {
    const uuid = ev?.actor?.uuid ?? ev?.target?.actor?.uuid;
    const raw=ev?.damageContext?.damageType??ev?.type;
    const type=raw?.value??raw;
    keep(uuid,type);
    Bus.emit('dmgtype',{uuid,type});
  });
  Bus.on('dmgtype', (m) => keep(m.uuid, m.type));
}

/** Abre as configurações do Foundry já na aba do Otherside. */
async function openSettings() {
  try {
    const app = game.settings.sheet ?? new (foundry.applications?.settings?.SettingsConfig ?? globalThis.SettingsConfig)();
    await app.render({ force: true });
    try {
      app.changeTab?.(MODULE_ID, 'categories');
    } catch (err) {
      quiet('stage: versão sem abas por módulo', err);
    }
  } catch (err) {
    warn('configurações', err);
  }
}
