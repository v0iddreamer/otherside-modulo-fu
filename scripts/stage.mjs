import { Janela } from './features/leque/janela.mjs';
import { actorKey } from './state/combat.mjs';
import { canAct, guardOnce } from './features/combat/turns.mjs';
import { candidates, drawPool, drawTargets, resolveSelection } from './features/combat/targets.mjs';
import {mustCharge,powerControls,choosePower,permitted,locked,charged,actionSpent} from './features/forge/powers.mjs';
import { openMigration } from './core/migration.mjs';
import { openForge } from './features/forge/ui.mjs';
import { openRoster } from './features/forge/roster.mjs';
/**
 * O palco: toda a interface de combate, desenhada numa tela de 1280 px de largura (como o mockup)
 * e escalada para caber entre as barras do Foundry. Assim as proporções são sempre as do mockup.
 */
import { attackRate, reduceFx } from './settings.mjs';
import { popFoes } from './foe-idle.mjs';
import { MODULE_ID, esc, num, clamp, setting, visibleAction, warn, streamOn, isStreamUser, streamUserId } from './util.mjs';
import * as FU from './fu.mjs';
import { pickBattleBg } from './battle-bg.mjs';
import { pickArt, CutIn } from './cutin.mjs';
import { azureActive } from './azure-bridge.mjs';
import { applyHeroColor, colorOf, pickHeroColor, syncFoeColors } from './hero-color.mjs';
import { Sync } from './sync.mjs';
import { grayCanvas } from './foe-focus.mjs';
import { GroupCheck } from './group-check.mjs';
import { fitArt, fitAll, frameAttr, installPortraitFallback } from './art-fit.mjs';
import { openFrameEditor } from './frame-editor.mjs';
import { applyHud2Theme } from './features/hud2/presentation.mjs';
import { applyPersonal, pset, openPersonalize } from './personal.mjs';
import { Bus } from './core/bus.mjs';
import { quiet } from './core/log.mjs';
import { Shell } from './features/shell/shell.mjs';
import { Results } from './features/shell/results.mjs';
import { Leque, lequeOn, portraitBox } from './features/leque/hud.mjs';
import { combatView } from './features/leque/combat.mjs';
import { applyLeque } from './features/leque/layout.mjs';
import { adjustEyes, eyesOf } from './features/leque/eyes.mjs';
import { openPortraits } from './features/obs/portraits.mjs';

const DESIGN_W = 1280;
const DESIGN_H = 720;
const BASE_SCALE = 0.7; // 0.21.1: Luan achou tudo grande (era 0.8)
const STREAM_SCALE = 0.76;
const LAYOUT_LABEL = { foes: 'VIDA DOS INIMIGOS', hero: 'RETRATO E MENU DO HERÓI', party: 'CARDS DOS HERÓIS' };
const LAYOUT_GAP = 12; // folga mínima entre blocos (px do palco)
// área mínima de cada bloco, mesmo vazio (o retrato só aparece na vez do herói, mas o lugar dele é reservado)
const LAYOUT_MIN = {
  foes: () => ({ x: 24, y: 104, w: 420, h: 90 }),
  hero: (W, H) => ({ x: 0, y: H - 420, w: 300, h: 420 }),
  party: (W, H) => ({ x: W - 22 - 470, y: H - 22 - 150, w: 470, h: 150 }),
};

const CATS = {
  attack: { label: 'ATACAR', head: 'ATAQUES' },
  skills: { label: 'HABILIDADE', head: 'HABILIDADES' },
  spells: { label: 'MAGIA', head: 'MAGIAS' },
  items: { label: 'ITEM', head: 'ITENS · PI' },
  guard: { label: 'GUARDA' },
  actions: { label: 'AÇÕES', head: 'AÇÕES' },
};

// ícones simples (traço), herdam a cor do botão
const ICO = (d) => `<svg class="osc-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS = {
  attack: ICO('M4 20 L7 17 M6 15 L9 18 M8 16 L19 5 L20 4 L19 8 L10 17'),
  skills: ICO('M12 3 L14.6 9 L21 9.4 L16 13.6 L17.6 20 L12 16.6 L6.4 20 L8 13.6 L3 9.4 L9.4 9 Z'),
  spells: ICO('M12 2 L13.4 9 L20 10.5 L13.4 12 L12 19 L10.6 12 L4 10.5 L10.6 9 Z M19 17 L19.6 19.4 L22 20 L19.6 20.6 L19 23 L18.4 20.6 L16 20 L18.4 19.4 Z'),
  items: ICO('M9 3 H15 M10 3 V8 L5.5 16 A3.5 3.5 0 0 0 8.6 21 H15.4 A3.5 3.5 0 0 0 18.5 16 L14 8 V3 M7.5 14 H16.5'),
  guard: ICO('M12 2 L20 5 V11 C20 16 16.5 20 12 22 C7.5 20 4 16 4 11 V5 Z'),
  actions: ICO('M5 12 H5.1 M12 12 H12.1 M19 12 H19.1'),
  end: ICO('M12 3 V12 M6.5 6.5 A8 8 0 1 0 17.5 6.5'),
  start: ICO('M7 4 L19 12 L7 20 Z'),
};

/** Texto puro de uma descrição em HTML, cortado. */
function plain(html, max = 240) {
  if (!html) return '';
  const d = document.createElement('div');
  d.innerHTML = String(html);
  const t = (d.textContent ?? '').replace(/@UUID\[[^\]]+\]\{([^}]+)\}/gi, '$1').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

const ACTIONS = [
  { key: 'study', name: 'Estudar', note: 'Teste aberto, normalmente AST + AST. O mestre define os atributos.', target: { rule: 'single', max: 1 } },
  { key: 'hinder', name: 'Impedimento', note: 'Teste para impor uma condição ou atrapalhar.', target: { rule: 'single', max: 1 } },
  { key: 'objective', name: 'Objetivo', note: 'Teste para avançar um relógio ou objetivo.', target: null },
  { key: 'equipment', name: 'Equipamento', note: 'Guardar ou equipar itens, exceto armadura.', target: null },
];

const EMPTY = {
  attack: 'Nenhuma arma na ficha. Equipe uma arma (ou o Ataque Desarmado) na ficha do personagem.',
  skills: 'Nenhuma habilidade na ficha deste personagem.',
  items: 'Nenhum consumível na ficha (Remédio, Tônico, Elixir…). Arraste os itens do compêndio de consumíveis do Fabula Ultima para a ficha.',
};

export class Stage {
  static root = null;
  static els = {};
  static scale = 1;
  static offset = { x: 0, y: 0 };
  static selectedId = null; // combatente herói que este usuário está comandando
  static openCat = null;
  static hoverKey = null;
  static picking = null; // { source, combatantId, turn, label, entry, max, ids:Set, foesFirst, draw }
  static gm = { combatantId: null, openCat: null };
  static armed = null; // { id, until }: herói com o AGIR? esperando o segundo clique
  static #lastActive = undefined;
  /** 0.21.0: o que o herói da vez acabou de fazer (resumo no lugar do PENSANDO…). */
  static #lastAct = null;
  /** O que o combate mostra no layout Leque. */
  static #lequeView = null;
  static layoutMode = false;
  static #layout = null; // { foes:{dx,dy}, hero:{dx,dy}, party:{dx,dy} } em px do palco
  static #drag = null;
  static #applied = {}; // deslocamento realmente aplicado (pode ser o salvo corrigido para caber na tela)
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
      <div id="osc-stage" hidden>
        <div class="osc-world"></div>
        <div class="osc-grp" data-grp="foes"><div class="osc-banner"></div></div>
        <div class="osc-strip"></div>
        <div class="osc-grp" data-grp="party"><div class="osc-cards"></div></div>
        <div class="osc-grp" data-grp="hero">
          <div class="osc-bust" hidden><div class="osc-bust-band"></div><div class="osc-bust-glow"></div><div class="osc-bust-frame"></div><div class="osc-bust-win"><img class="osc-bust-img" alt=""></div><div class="osc-bust-tag">[ ARTE DO ATOR · TORSO ]</div><div class="osc-bust-plate"></div></div>
          <div class="osc-fan"></div>
          <div class="osc-watch" hidden></div>
          <div class="osc-def" hidden></div>
          <div class="osc-sub osc-neon" hidden></div>
          <div class="osc-pick osc-neon" hidden></div>
        </div>
        <div class="osc-gm osc-neon" hidden></div>
      </div>
      <aside class="osc-detail" hidden></aside>
      <div class="osc-gc osc-z4 osc-neon" hidden></div>`;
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
    this.els = {
      stage: q('#osc-stage'), world: q('.osc-world'), banner: q('.osc-banner'), strip: q('.osc-strip'),
      bust: q('.osc-bust'), bustImg: q('.osc-bust-img'), bustPlate: q('.osc-bust-plate'), watch: q('.osc-watch'), def: q('.osc-def'), fan: q('.osc-fan'), sub: q('.osc-sub'),
      detail: q('.osc-detail'), cards: q('.osc-cards'), gm: q('.osc-gm'), pick: q('.osc-pick'), gc: q('.osc-gc'),
      grps: { foes: q('[data-grp="foes"]'), hero: q('[data-grp="hero"]'), party: q('[data-grp="party"]') },
    };
    // o painel da criatura da vez mora na barra do mestre (zona 3), fora do palco escalado
    const draw = document.createElement('div');
    draw.className = 'osc-draw';
    draw.hidden = true;
    this.els.draw = draw;
    Shell.slot().append(this.els.gm, draw);
    Shell.register('combat', {
      priority: 30,
      active: () => !!FU.activeCombat(),
      leque: () => this.#lequeView,
      strip: () => {
        const combat = FU.activeCombat();
        if (!combat) return null;
        const { side, complete } = FU.roundState(combat);
        const sideTxt = complete ? 'FIM DA RODADA' : side ? (side === FU.FRIENDLY ? 'VEZ DOS HERÓIS' : 'VEZ DAS CRIATURAS') : '';
        const round = num(combat.round);
        return { round, side: sideTxt, label: `RODADA ${round}${sideTxt ? ` · ${sideTxt}` : ''}` };
      },
      gm: () => ({ title: 'COMBATE', items: this.layoutMode ? [{ act: 'layout', label: '✓ PRONTO', on: true }, { act: 'layoutreset', label: 'RESTAURAR' }] : this.#roundControls(FU.activeCombat()) }),
    });
    for (const g of Object.values(this.els.grps)) {
      const h = document.createElement('div');
      h.className = 'osc-grp-handle';
      h.dataset.grp = g.dataset.grp;
      h.innerHTML = `<span>⇲ ${LAYOUT_LABEL[g.dataset.grp]}</span>`;
      g.appendChild(h);
      h.addEventListener('pointerdown', (ev) => this.#dragStart(ev, g.dataset.grp));
    }
    root.addEventListener('click', (ev) => this.#onClick(ev));
    root.addEventListener('contextmenu', (ev) => this.#onContext(ev));
    // clique duplo no card (ou no retrato): abre a ficha do personagem
    root.addEventListener('dblclick', (ev) => {
      const el = ev.target.closest?.('.osc-card[data-id], .osc-bust, .osc-def-p[data-cid], .lq-dq[data-cid], .lq-plV[data-id]');
      if (!el || this.picking || (el.matches('.osc-card') && setting('cardDouble')!=='sheet')) return;
      const combat = FU.activeCombat();
      const cid = el.dataset.id ?? el.dataset.cid ?? (el.classList.contains('osc-bust') ? el.dataset.id : null);
      const c = combat?.combatants.get(cid);
      const actor = c?.actor;
      if (!actor) return;
      if (!actor.isOwner && !game.user.isGM && !actor.testUserPermission?.(game.user, 'OBSERVER')) return;
      ev.preventDefault();
      this.armed = null;
      actor.sheet?.render(true);
      this.refresh();
    });
    root.addEventListener('pointerover', (ev) => this.#onHover(ev));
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
    // no Leque, o golpe mira as faixas dos heróis: espera elas serem desenhadas
    Hooks.on('createChatMessage', (msg) => (lequeOn() ? setTimeout(() => this.#attackFx(msg), 80) : this.#attackFx(msg)));
    Hooks.on('createChatMessage', (msg) => this.#rememberTargets(msg));
    Hooks.on('createChatMessage', (msg) => this.#recordAction(msg));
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
      if (!lequeOn() || key === this.#aimed) return;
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
        if (!lequeOn()) this.#unstack();
        Shell.refresh();
      } catch (err) {
        warn('render', err);
      }
    });
  }

  /**
   * 0.18.1: janelas do módulo nunca uma em cima da outra. Na ordem de prioridade, cada janela visível
   * que encosta numa anterior é empurrada para a direita (ou para cima, se não couber).
   */
  static #unstack() {
    const e = this.els;
    // 18/12: o painel da criatura (e.gm) mora na barra do mestre e a janela de teste (e.gc) na janela central
    const list = [e.pick, e.sub, e.watch].filter(Boolean);
    for (const el of list) el.style.translate = '';
    const s = this.scale || 1;
    const stage = e.stage.getBoundingClientRect();
    if(this.root.dataset.horizon==='1'){
      const style=this.root.style;
      const roster=e.banner.getBoundingClientRect();
      style.setProperty('--hz-roster-bottom',Math.max(stage.top+18,roster.bottom+9)+'px');
      style.setProperty('--hz-left',stage.left+16*s+'px');
      const fanTop=e.fan.offsetHeight ? e.fan.getBoundingClientRect().top : stage.bottom;
      style.setProperty('--hz-fan',Math.ceil((stage.bottom-fanTop)/s)+14+'px');
      style.setProperty('--hz-above',Math.ceil(window.innerHeight-fanTop)+10+'px');
      return;
    }
    const placed = [];
    // o que já ocupa espaço fixo: retrato da vez e retratos na mira
    for (const el of [e.bust, e.def]) {
      if (!el || el.hidden) continue;
      for (const img of el.querySelectorAll('.osc-bust-plate, .osc-def-plate')) {
        const r = img.getBoundingClientRect();
        if (r.width) placed.push(r);
      }
    }
    const maxR = Math.min(stage.right, window.innerWidth) - 8;
    const minL = Math.max(stage.left, 0) + 8;
    const minT = Math.max(stage.top, 0) + 8;
    const maxB = Math.min(stage.bottom, window.innerHeight) - 8;
    const hit = (a, b) => a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
    for (const el of list) {
      if (el.hidden || !el.offsetWidth) continue;
      let r = el.getBoundingClientRect();
      let dx = 0;
      let dy = 0;
      for (let guard = 0; guard < 6; guard++) {
        const other = placed.find((p) => hit(r, p));
        if (!other) break;
        const right = other.right + 12 - r.left;
        if (r.right + right <= maxR) dx += right;
        else dy -= r.bottom - other.top + 12;
        el.style.translate = `${(dx / s).toFixed(1)}px ${(dy / s).toFixed(1)}px`;
        r = el.getBoundingClientRect();
      }
      // 0.20.3: nunca sai da tela (nem do palco), mesmo girada/inclinada
      if (r.right > maxR) dx -= r.right - maxR;
      else if (r.left < minL) dx += minL - r.left;
      if (r.top < minT) dy += minT - r.top;
      else if (r.bottom > maxB) dy -= r.bottom - maxB;
      el.style.translate = `${(dx / s).toFixed(1)}px ${(dy / s).toFixed(1)}px`;
      r = el.getBoundingClientRect();
      placed.push(r);
    }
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
    const s = this.root.dataset.horizon === '1' ? Math.min(base, h / 1000, span / 1380) : Math.min(base, w / 1210);
    this.root.style.setProperty('--hz-clearance', Math.max(58,s*75)+'px');
    this.root.style.setProperty('--hz-unit', s+'px');
    this.root.style.setProperty('--hz-right', (vw-right)+'px');
    this.root.style.setProperty('--hz-top', top+'px');
    this.root.dataset.hzCompact = w < 1250 || w / s < 1650 ? '1' : '0';
    this.root.dataset.narrow = w / s < 1180 ? '1' : '0';
    this.scale = s;
    this.offset = { x: left, y: top };
    const st = this.els.stage.style;
    st.setProperty("--stage-height", (h / s) + "px");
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
    const theme = setting('theme') || 'otherside';
    this.root.dataset.theme = theme;
    this.root.dataset.glitch = setting('glitch') === false ? '0' : '1';
    this.root.dataset.intensity = setting('intensity') ?? 'table';
    this.root.dataset.calm = this.#calm() ? '1' : '0';
    const stream = streamOn();
    document.body.classList.toggle('osc-stream-user', isStreamUser());
    document.body.classList.toggle('osc-stream', stream);
    this.root.dataset.stream = stream ? '1' : '0';
    this.root.dataset.bigtext = pset('bigText') === false ? '0' : '1';
    applyHud2Theme(this.root, enabled && !applyLeque(this.root, enabled) ? pset('hud2Theme') : null);
    applyPersonal(this.root); // escolhas de cada pessoa (tema, cores, fontes…) por cima das da mesa
    syncFoeColors(this.root); // barras dos inimigos no tema da mesa (sem a cor do herói)
    // cut-in de turno tocando: comandos travados até ele terminar (animações não se sobrepõem)
    this.root.dataset.cutin = CutIn.busy ? '1' : '0';

    // teste pedido pelo mestre: aparece mesmo fora do combate
    const gc = enabled && !stream && !lequeOn() ? GroupCheck.html() : '';
    e.gc.hidden = !gc;
    this.#set(e.gc, gc);
    Shell.center('gc', e.gc, !!gc);

    if (Results.cur && (stream || !enabled || setting('resultPanel') === false)) Results.close();
    const prepared = FU.sceneCombat();
    const combat = FU.activeCombat();
    this.root.dataset.horizon = combat && enabled && setting('tableLayout') === 'horizon' ? '1' : '0';
    if ((this.root.dataset.horizon === '1' || lequeOn()) && this.layoutMode) {
      this.layoutMode = false;
      this.root.classList.remove('is-layout');
    }
    const showStage = enabled && (!!combat || game.user.isGM);
    e.stage.hidden = !showStage;
    document.body.classList.toggle('osc-combat', enabled && !!combat);
    document.body.classList.toggle('osc-hide-tah', enabled);
    document.body.classList.toggle('osc-hide-foundry', enabled && !!combat && setting('hideFoundry') !== false);
    if (!showStage || !combat) {
      this.#lequeView = null;
      this.#clearTurnUi();
      this.preview = null;
      e.detail.hidden = true;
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
      // combate criado mas não iniciado: só o mestre vê a faixa para preparar
      this.#set(e.banner, '');
      this.#set(e.strip, this.#stripPrep(prepared));
      this.#set(e.fan, '');
      this.#set(e.cards, '');
      e.sub.hidden = e.gm.hidden = e.draw.hidden = e.pick.hidden = e.bust.hidden = true;
      this.#set(e.world, '');
      this.#applyLayout();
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
    const bustOf = activeHero;
    applyHeroColor(this.root, activeHero?.actor ?? null);

    this.#renderRoster(e.banner, combat);
    this.#set(e.strip, this.#strip(combat, party, active));
    this.#bust(bustOf);
    const commanding = !stream && !!hero && (hero.actor.isOwner || game.user.isGM);
    // espectador ao vivo: quem comanda conta o que está escolhendo; os outros veem o leque espelhado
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
      const hov = this.openCat && CATS[this.openCat]?.head ? this.#entries(hero.actor, this.openCat).find((x) => x.key === this.hoverKey) : null;
      Sync.send({ cid: hero.id, cat: this.openCat, item: hov?.name ?? null, picking: !!this.picking, label: this.picking?.label ?? null, targets: this.picking ? [...this.picking.ids] : [] });
    } else if (active && !activeHero && game.user.isGM) {
      // no Leque o alvo da criatura fica escondido dos jogadores até o ataque ser confirmado
      Sync.send({ cid: active.id, cat: null, item: null, picking: !!this.picking, label: null, targets: [...(lequeOn() ? this.lastTargets : this.focusTargets())],
        // só a tela da transmissão desenha a escolha em andamento; os jogadores esperam o ataque
        ...(lequeOn() && this.picking && game.users.get?.(streamUserId())?.active && { live: { label: this.picking.label, targets: [...this.picking.ids] } }) });
    }
    if (lequeOn()) return this.#renderLeque(combat, party, state, commanding);
    this.#lequeView = null;
    if (!commanding) this.#fanHero = null;
    const spectating = !!hero && !commanding;
    this.#set(e.fan, commanding ? this.#fan(combat, hero, state) : spectating ? this.#fan(combat, hero, state, remote ?? {}) : '');
    this.#renderWatch(spectating ? hero : null, remote);
    this.#renderSub(commanding ? hero : null);
    // vez das criaturas: tudo cinza menos a criatura, o menu dela e os alvos
    const foeTurn = !!active && !activeHero && setting('foeFocus') !== false;
    this.root.dataset.foeturn = foeTurn ? '1' : '0';
    this.#renderDef(combat, party, active && !activeHero ? active : null);
    this.#renderCards(e.cards, this.#cards(combat, party, state));
    this.#guardFx(party, activeHero);
    this.#renderGm(combat, state);
    this.#renderPick(combat);
    this.#renderDetail(combat);
    this.root.dataset.picking = this.picking ? '1' : '0';
    this.#refreshWorld();
    this.#applyLayout();
  }

  /** Leque: o palco fica só com o mapa e os efeitos; as peças são de features/leque. */
  static #renderLeque(combat, party, state, commanding) {
    const e = this.els;
    const { active } = state;
    const foe = active && !FU.isHero(active) ? active : null;
    if (foe && game.user.isGM && this.gm.combatantId !== active.id) this.gm = { combatantId: active.id, openCat: null };
    for (const el of [e.banner, e.strip, e.cards, e.fan, e.def, e.sub, e.gm, e.pick, e.draw]) this.#set(el, '');
    for (const el of [e.bust, e.watch, e.def, e.sub, e.gm, e.pick, e.draw, e.detail]) el.hidden = true;
    e.bust.dataset.id = '';
    e.pick._picker = null;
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

  /** Cartão do herói no layout atual. */
  static #cardOf(cid) {
    return lequeOn() ? Leque.cardOf(cid) : this.els.cards.querySelector(`.osc-card[data-id="${cid}"]`);
  }

  /** Retrato grande do herói da vez, se for este: a moldura que reage e a arte de onde sai o golpe. */
  static #bustOf(cid) {
    if (lequeOn()) {
      const win = Leque.portraitOf(cid);
      return win && { box: win, art: win };
    }
    return !this.els.bust.hidden && this.els.bust.dataset.id === cid ? { box: this.els.bust, art: this.els.bustImg } : null;
  }

  /** Efeitos e números ficam por cima das peças: no Leque, numa camada própria com a mesma escala do palco. */
  static #fxHost() {
    if (!lequeOn()) return this.els.stage;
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
    if (lequeOn()) return Leque.targetOf(cid);
    const box = this.els.def;
    return box && !box.hidden ? box.querySelector(`[data-cid="${cid}"]`) : null;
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
    const el = this.els?.def;
    const stamp = this.defResult?.stamp;
    const done = () => {
      if (this.defResult?.stamp !== stamp) return; // chegou outro ataque nesse meio tempo
      this.lastTargets = new Set();
      this.defResult = null;
      Hooks.callAll(`${MODULE_ID}.golpe`);
      this.refresh();
    };
    if (!el || el.hidden) return done();
    el.classList.add('is-leave');
    setTimeout(() => {
      el.classList.remove('is-leave');
      done();
    }, 420);
  }

  static #guarded = null;
  /** Guarda: escudo no card e no retrato enquanto valer; ao ativar, um pulso de escudo nos dois. */
  static #guardFx(party, activeHero) {
    const now = new Set(party.filter((c) => FU.hasGuard(c.actor)).map((c) => c.id));
    const fresh = this.#guarded ? [...now].filter((id) => !this.#guarded.has(id)) : [];
    this.#guarded = now;
    this.els.bust.classList.toggle('is-guard', !!activeHero && now.has(activeHero.id));
    if (!fresh.length) return;
    requestAnimationFrame(() => {
      for (const id of fresh) {
        const targets = [this.#cardOf(id)];
        if (activeHero?.id === id) targets.push(this.#bustOf(id)?.box);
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
    const e = this.els;
    this.lastTargets = new Set();
    this.defResult = null;
    this.#focusCid = null;
    if (this.#lastActive) FU.clearTargets();
    this.#lastActive = undefined;
    this.remote = null;
    this.picking = null;
    Sync.reset(null);
    this.#defLineup = '';
    for (const k of ['def', 'watch']) {
      if (!e[k]) continue;
      e[k].hidden = true;
      this.#set(e[k], '');
    }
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

  /* ---- vida dos inimigos (canto de cima à esquerda) ---- */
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

  // A mesma escala de PV para todas as patentes, incluindo chefes derrotados.
  static #roster(combat) {
    const ranks = {
      soldier: ['Soldado', 'M5 9l7 6 7-6'],
      elite: ['Elite', 'M4 5l8 6 8-6M4 12l8 6 8-6'],
      champion: ['Campeão', 'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z'],
      minor: ['Vilão menor', 'M12 2l8 10-8 10-8-10zM12 9v6'],
      major: ['Vilão maior', 'M2 6l5 6 5-8 5 8 5-6-3 12H5z'],
      supreme: ['Vilão supremo', 'M2 5l5 6 5-9 5 9 5-6-3 12H5zM6 21h12M12 12v1'],
    };
    const order = Object.keys(ranks);
    const active = FU.activeCombatant(combat);
    const enemies = FU.foesOf(combat).map(c => ({ c, tier: this.#tierOf(c.actor) }))
      .sort((a,b) => order.indexOf(b.tier) - order.indexOf(a.tier));
    if (!enemies.length) return '';
    const rows = enemies.map(({c,tier}) => {
      const { hp, mp, fp } = FU.res(c.actor);
      const { level } = c.actor.system;
      const [title, path] = ranks[tier];
      const boss = order.indexOf(tier) >= 2;
      const ko = FU.outOfFight(c);
      const turns = Math.max(1, num(c.totalTurns));
      const percent = hp.max ? clamp(100 * hp.value / hp.max, 0, 100) : 0;
      const name = esc((c.token?.name ?? c.actor.name).toUpperCase());
      const points = ['minor','major','supreme'].includes(tier)
        ? `<span class="osc-ult">ULTIMA <b>◆ ${fp}</b></span>` : '';
      const mana = mp.max > 0 ? clamp(100 * mp.value / mp.max, 0, 100) : 0;
      const gauge = (kind, resource, value, steps = 1) => `<div class="osc-meter ${kind}">
        <span>${kind}</span><div class="osc-gauge" style="--steps:${steps}"><i style="width:${value}%"></i></div>
        ${game.user.isGM ? `<b>${resource.value}/${resource.max}</b>` : ''}
      </div>`;
      return `<div data-unit="${esc(c.id)}" data-pv="${percent}" data-pm="${mana}" class="osc-rank ${tier}${boss ? ' boss' : ''}${ko ? ' down' : c.id === active?.id ? ' acting' : ''}">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${path}"/></svg>
        <div class="osc-rank-meta">${title}${num(level?.value) ? ' · NV ' + num(level.value) : ''}${turns > 1 ? ' · ' + turns + ' TURNOS' : ''}${points}</div>
        <div class="osc-rank-line"><span>${name}</span>${ko ? '<em>DERROTADO</em>' : ''}</div>
        ${ko ? '' : gauge('PV',hp,percent,clamp(turns,1,6))}
        ${!ko && mp.max > 0 ? gauge('PM',mp,mana) : ''}
      </div>`;
    });
    return `<div class="osc-roster${rows.length > 4 ? ' dense' : ''}">${rows.join('')}</div>`;
  }

  static #renderRoster(el, combat) {
    const neon = this.root.dataset.horizon === '1' || ['arcade', 'azul'].includes(this.root.dataset.hud2Theme);
    const html = neon ? this.#roster(combat) : this.#banner(combat);
    if (el._h === html) return;
    const old = new Map([...el.querySelectorAll('.osc-rank')].map(r => [r.dataset.unit, r]));
    const scroll = el.querySelector('.osc-roster')?.scrollTop ?? 0;
    this.#set(el, html);
    const roster = el.querySelector('.osc-roster');
    if (!roster) return;
    roster.scrollTop = scroll;
    const turn = roster.querySelector('.acting');
    if (turn && !old.get(turn.dataset.unit)?.matches('.acting')) {
      const bounds = roster.getBoundingClientRect();
      const row = turn.getBoundingClientRect();
      if (row.top < bounds.top || row.bottom > bounds.bottom) {
        roster.scrollTop += (row.top - bounds.top) / (this.scale || 1);
      }
    }
    if (this.root.dataset.calm === '1') return;
    const fx = this.root.dataset.glitch !== '0';
    for (const row of el.querySelectorAll('.osc-rank')) {
      const prev = old.get(row.dataset.unit);
      if (!prev) continue;
      for (const stat of ['pv','pm']) {
        if (prev.dataset[stat] === row.dataset[stat]) continue;
        row.querySelector('.' + stat.toUpperCase() + ' .osc-gauge i')?.animate(
          [{width:prev.dataset[stat]+'%'},{width:row.dataset[stat]+'%'}], {duration:520,easing:'ease-out'});
        if (fx) row.classList.add('impact');
      }
      if (fx && row.matches('.acting') && !prev.matches('.acting')) row.classList.add('signal');
    }
  }

  static #foeBar(c, active, big) {
    const a = c.actor;
    const s = a.system ?? {};
    const tier = this.#tierOf(a);
    const { hp, fp } = FU.res(a);
    const pct = hp.max > 0 ? clamp(hp.value / hp.max, 0, 1) : 1;
    const ko = FU.outOfFight(c);
    const turns = clamp(num(c.totalTurns) || 1, 1, 6);
    const n = big ? turns : 1; // chefes: um segmento por turno
    let segs = '';
    for (let k = 0; k < n; k++) {
      const f = clamp((pct * n - k) * 100, 0, 100).toFixed(1);
      segs += `<span class="osc-seg"><b style="width:${f}%"></b><i style="width:${f}%"></i></span>`;
    }
    const BADGE = { soldier: '', elite: '◆', champion: `★${turns > 1 ? turns : ''}`, minor: '✦', major: '✦✦', supreme: '♛' };
    const KIND = { soldier: 'SOLDADO', elite: 'ELITE', champion: 'CAMPEÃO', minor: 'VILÃO MENOR', major: 'VILÃO', supreme: 'VILÃO SUPREMO' };
    const name = (c.token?.name ?? a.name).toUpperCase();
    const nums = game.user.isGM ? `<span class="osc-foe-nums">${hp.value}/${hp.max}</span>` : '';
    let ultima = '';
    if (s.villain?.value) {
      const shown = Math.min(fp, 6);
      ultima = `<span class="osc-ultima">ULTIMA ${'<i class="on"></i>'.repeat(shown)}${fp > 6 ? `<b>×${fp}</b>` : ''}${fp === 0 ? '<i></i>' : ''}</span>`;
    }
    const cls = `osc-foe t-${tier}${big ? ' is-big' : ' is-small'}${ko ? ' is-ko' : ''}${c.id === active?.id ? ' is-active' : ''}`;
    const badge = BADGE[tier] ? `<span class="osc-foe-badge">${BADGE[tier]}</span>` : '';
    if (!big) {
      return `<div class="${cls}">
        <span class="osc-foe-plate">${badge}<span class="osc-foe-name">${esc(name)}</span><span class="osc-foe-kind">${KIND[tier]}</span></span>
        <span class="osc-foe-bar">${segs}</span>${nums}</div>`;
    }
    const sub = [KIND[tier], `NÍVEL ${num(s.level?.value)}`, turns > 1 ? `×${turns} TURNOS` : ''].filter(Boolean).join(' · ');
    return `<div class="${cls}">
      <div class="osc-foe-plate">${badge}<div class="osc-foe-txt"><div class="osc-foe-sub">${esc(sub)}</div>
        <div class="osc-foe-name osc-rgb${tier === 'champion' ? '' : ' osc-jit'}">${esc(name)}</div></div></div>
      <div class="osc-foe-row"><span class="osc-foe-bar">${segs}</span>${ultima}${nums}</div>
    </div>`;
  }

  static #banner(combat) {
    const bosses = FU.bossesOf(combat);
    const bossIds = new Set(bosses.map((c) => c.id));
    const active = FU.activeCombatant(combat);
    const seen = new Set();
    const order = { elite: 0, soldier: 1 };
    const smalls = FU.foesOf(combat)
      .filter((c) => !bossIds.has(c.id) && c.actor && !seen.has(c.actor.uuid) && seen.add(c.actor.uuid))
      .sort((x, y) => (order[this.#tierOf(x.actor)] ?? 0) - (order[this.#tierOf(y.actor)] ?? 0))
      .map((c) => this.#foeBar(c, active, false))
      .join('');
    const big = bosses.map((c, i) => this.#foeBar(c, active, true).replace('class="osc-foe ', `class="osc-foe${i ? ' is-second' : ''} `)).join('');
    return big + (smalls ? `<div class="osc-minis">${smalls}</div>` : '');
  }

  /* ---- faixa de rodada (canto de cima à direita) ---- */
  static #stripPrep(_combat) {
    // 18/12: preparo do combate é pela barra do mestre (+ HERÓIS); nada flutua no palco
    return '';
  }

  static #strip(_combat, _party, _active) {
    // 18/12: a rodada vai para a faixa de modo (zona 1) e os botões para a barra do mestre (zona 3).
    // Fabula Ultima não tem ordem de turnos: quem age se escolhe pelos cards (heróis) ou pelo token (criaturas).
    return '';
  }

  /* ---- busto ---- */
  static #nameplate(c, status) {
    // placa: nome e a Identidade da ficha (a frase que define o personagem); sem ela, Tema/Origem
    const a = c.actor;
    const r = a.system?.resources ?? {};
    const identity = String(r.identity?.name ?? '').trim();
    const lvl = num(a.system?.level?.value);
    const line = identity
      ? `“${identity}”`
      : [r.theme?.name, r.origin?.name].map((x) => String(x ?? '').trim()).filter(Boolean).join(' · ') || (lvl ? `NÍVEL ${lvl}` : '');
    const name = c.token?.name ?? a.name;
    const size = name.length > 16 ? ' is-xs' : name.length > 11 ? ' is-sm' : '';
    return `<span class="osc-bp-kick">${esc(status)}</span><span class="osc-bp-name osc-rgb${size}" title="${esc(name)}">${esc(name.toUpperCase())}</span>${line ? `<span class="osc-bp-line">${esc(line)}</span>` : ''}`;
  }

  static #targetPlate(c, status, kind) {
    if (['arcade','azul'].includes(this.root.dataset.hud2Theme)) {
      return `<div class="osc-def-plate is-${kind}">${this.#nameplate(c, status)}</div>`;
    }
    return `<span class="osc-def-tag is-${kind}">${status}</span>
      <div class="osc-def-plate"><b>${esc((c.token?.name ?? c.actor.name).toUpperCase())}</b></div>`;
  }

  static #bust(c) {
    const e = this.els;
    if (!c) {
      e.bust.hidden = true;
      e.bust.dataset.id = '';
      return;
    }
    const art = FU.artOf(c.actor, c);
    e.bust.hidden = false;
    e.bust.classList.toggle('is-ko', FU.outOfFight(c));
    e.bust.classList.toggle('is-crisis', FU.inCrisis(c.actor) && FU.res(c.actor).hp.value > 0);
    const a = c.actor;
    this.#set(e.bustPlate, this.#nameplate(c, 'VEZ DE'));
    const fr = (frameAttr(a).match(/"(.*)"/) ?? [])[1] ?? '';
    if (e.bust.dataset.id === c.id && e.bustImg.dataset.source === art) {
      // só mudou o ajuste manual: reenquadra sem refazer a entrada
      if ((e.bustImg.dataset.frame ?? '') !== fr) {
        if (fr) e.bustImg.dataset.frame = fr;
        else delete e.bustImg.dataset.frame;
        fitArt(e.bustImg);
      }
      return;
    }
    e.bust.dataset.id = c.id;
    if (fr) e.bustImg.dataset.frame = fr;
    else delete e.bustImg.dataset.frame;
    e.bustImg.dataset.source = art;
    e.bustImg.src = art;
    fitArt(e.bustImg);
    e.bust.classList.remove('is-in');
    void e.bust.offsetWidth;
    e.bust.classList.add('is-in');
  }

  /* ---- leque de comandos ---- */
  static #fanHero = null;
  static #focusCid = null;
  static remote = null;
  /** Heróis atingidos por um golpe já rolado: o que a live pode saber dos alvos. */
  static confirmedHits() {
    return new Set(Object.keys(this.defResult?.res ?? {}));
  }

  static lastTargets = new Set();
  static #defLineup = '';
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
    const active = lequeOn() && FU.activeCombatant(FU.activeCombat());
    // no Leque, o golpe do herói já aparece no resultado: a mira some junto com a escolha
    const out = new Set(active && FU.isHero(active) ? [] : this.lastTargets);
    if (active && !FU.isHero(active) && (!game.user.isGM || streamOn())) {
      if (streamOn()) for (const k of [...(this.remote?.live?.targets ?? []), ...(this.picking?.ids ?? []), ...this.#gmAims]) out.add(k);
      return out;
    }
    for (const k of this.picking?.ids ?? this.remote?.targets ?? []) out.add(k);
    return out;
  }

  /** Leque: apoio sem cura (proteção, bênção) aparece no cartão quando o efeito entra na ficha, nunca ao lançar. */
  static #support(effect) {
    const actor = effect?.parent;
    const combat = FU.activeCombat();
    if (!combat || actor?.type !== 'character' || effect.disabled || effect.statuses?.size || this.els.stage.hidden) return;
    this.#bless(combat, actor);
  }

  /** Luz sobre o cartão de quem recebeu. O desenho do Azure toca no mapa, que fica por baixo da HUD. */
  static #blessed = new Map();
  static #bless(combat, actor, kind = 'hp') {
    if (!lequeOn() || reduceFx()) return;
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
            const card = lequeOn() ? Leque.cardOfActor(k) : this.els.cards.querySelector(`.osc-card[data-actor="${CSS.escape(k)}"]`);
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

  /**
   * Vez da criatura: os heróis que ela mira aparecem com o retrato grande, enfileirados.
   * Quando o teste sai, cada retrato reage: ACERTO (treme e pisca), CRÍTICO, ou ESQUIVA (desvia).
   */
  static #renderDef(combat, party, foe) {
    const el = this.els.def;
    const focus = foe ? this.focusTargets() : new Set();
    const heroes = foe ? party.filter((c) => c.actor && focus.has(actorKey(c.actor))).slice(0, 4) : [];
    if (!heroes.length) {
      el.hidden = true;
      this.#defLineup = '';
      this.#set(el, '');
      return;
    }
    const n = heroes.length;
    const R = this.defResult;
    const html = heroes
      .map((c, i) => {
        const a = c.actor;
        const k = actorKey(a);
        const r = R?.res?.[k];
        const { hp } = FU.res(a);
        const color = setting('heroColors') !== false && colorOf(a);
        let tag = this.#targetPlate(c, 'NA MIRA', 'aim');
        let cls = '';
        if (r === 'hit') {
          cls = R.crit ? ' is-hit is-crit' : ' is-hit';
          tag = this.#targetPlate(c, R.crit ? 'CRÍTICO!' : 'ACERTO', 'hit');
        } else if (r === 'miss') {
          cls = ' is-miss';
          tag = this.#targetPlate(c, R.fumble ? 'FALHOU!' : 'ESQUIVA', 'miss');
        }
        if (hp.value <= 0) cls += ' is-ko';
        return `<div class="osc-def-p${cls}" data-key="${esc(k)}" data-cid="${c.id}" style="--i:${i}${color ? `;--pc:${color}` : ''}" data-s="${r ? R.stamp : 0}">
          <div class="osc-def-band"></div>
          <div class="osc-def-win"><img class="osc-def-img" src="${esc(FU.artOf(a, c))}"${frameAttr(a)} alt=""></div>
          <div class="osc-def-flash"></div>
          ${tag}
        </div>`;
      })
      .join('');
    el.hidden = false;
    el.dataset.n = String(n);
    // a entrada deslizando só toca quando a fila muda, não quando chega o resultado
    const lineup = `${foe.id}:${heroes.map((c) => c.id).join(',')}`;
    el.classList.toggle('is-enter', lineup !== this.#defLineup || (el.classList.contains('is-enter') && !R));
    this.#defLineup = lineup;
    this.#set(el, html);
    fitAll(el, '.osc-def-img');
  }

  /** 0.21.0: guarda a ação do herói da vez (item, teste e resultado em cada alvo) para o resumo. */
  static #recordAction(msg) {
    try {
      const combat = FU.activeCombat();
      const active = combat ? FU.activeCombatant(combat) : null;
      if (!active || (!FU.isHero(active) && !lequeOn())) return;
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

  static #actHtml(name, act) {
    const head = act.crit ? 'CRÍTICO!' : act.fumble ? 'FALHA CRÍTICA' : 'AGIU';
    const what = [act.kind, act.name].filter(Boolean).join(' · ') || 'AÇÃO';
    const rows = act.targets.slice(0, 4).map((t) => {
      const res = t.result === 'miss' ? '<b class="is-miss">ESQUIVOU</b>' : t.result === 'hit' ? `<b class="is-hit">${act.crit ? 'CRÍTICO' : 'ACERTO'}</b>` : '';
      const hp = t.hp < 0 ? `<b class="is-dmg">${t.hp} PV</b>` : t.hp > 0 ? `<b class="is-heal">+${t.hp} PV</b>` : '';
      return `<span class="osc-watch-row"><span>${esc(t.name.toUpperCase())}</span>${res}${hp}</span>`;
    });
    if (!rows.length && act.total != null) rows.push(`<span class="osc-watch-row"><span>RESULTADO</span><b>${act.total}</b></span>`);
    const more = act.targets.length > 4 ? `<span class="osc-watch-row"><span>+${act.targets.length - 4} ALVOS</span></span>` : '';
    return `<span class="osc-watch-who">${esc(name)} · ${head}</span><span class="osc-watch-what">${esc(what.toUpperCase())}</span>${rows.length ? `<span class="osc-watch-rows">${rows.join('')}${more}</span>` : ''}`;
  }

  /** Faixa "FULANO ESTÁ ESCOLHENDO…" para quem está assistindo. */
  static #renderWatch(hero, remote) {
    const el = this.els.watch;
    if (!hero) {
      el.hidden = true;
      this.#set(el, '');
      return;
    }
    const name = (hero.token?.name ?? hero.actor.name).toUpperCase();
    const act = this.#lastAct;
    const choosing = !!(remote?.picking || remote?.item || remote?.cat);
    if (act && act.cid === hero.id && !choosing) {
      el.hidden = false;
      el.classList.add('is-done');
      this.#set(el, this.#actHtml(name, act));
      return;
    }
    el.classList.remove('is-done');
    let what = 'PENSANDO…';
    if (remote?.picking) what = `ESCOLHENDO ALVO · ${remote.label ?? ''}`;
    else if (remote?.item) what = `${CATS[remote.cat]?.label ?? ''} · ${remote.item}`;
    else if (remote?.cat) what = CATS[remote.cat]?.label ?? '';
    el.hidden = false;
    this.#set(el, `<span class="osc-watch-who">${esc(name)} ESTÁ ESCOLHENDO</span><span class="osc-watch-what">${esc(what)}</span>`);
  }

  static #fan(combat, hero, state, mirror = null) {
    const a = hero.actor;
    const t = FU.turnInfo(combat, hero, state);
    const r = FU.res(a);
    const lists = {
      attack: FU.attacksOf(a),
      skills: FU.skillsOf(a),
      spells: FU.spellsOf(a),
      items: FU.consumablesOf(a),
    };
    const rows = [];
    let i = 0;
    const btn = (cls, act, extra, icon, label, count = '', title = '') =>
      `<button type="button" class="osc-cmd${cls}" ${mirror ? 'tabindex="-1" data-mirror' : 'data-act'}="${act}"${extra} style="--i:${i++}"${title ? ` title="${esc(title)}"` : ''}><span>${icon}<b class="osc-cmd-label">${esc(label)}</b>${count ? `<em class="osc-cmd-count">${esc(count)}</em>` : ''}</span></button>`;
    for (const key of ['attack', 'skills', 'spells', 'items', 'guard', 'actions']) {
      const list = lists[key];
      if (list && !list.length && !['attack', 'skills', 'items'].includes(key)) continue; // 0.22.1: ITEM sempre aparece (ficha sem consumíveis explica o motivo)
      const on = (mirror ? mirror.cat : this.openCat) === key;
      let label = CATS[key].label;
      if (key === 'guard' && FU.hasGuard(a)) label = 'GUARDA ✓';
      let count = '';
      let dim = false;
      if (key === 'attack' && list.length > 1) count = String(list.length);
      if (key === 'skills' && list.length) count = String(list.length);
      if (key === 'spells') {
        const ok = list.filter((x) => FU.canAfford(a, x)).length;
        count = ok === list.length ? String(list.length) : `${ok}/${list.length}`;
        dim = ok === 0;
      }
      if (key === 'items') {
        count = `PI ${r.ip.value}`;
        dim = !list.some((x) => FU.canAfford(a, x));
      }
      const title = dim ? (key === 'spells' ? 'Sem PM para nenhuma magia' : 'Sem PI para nenhum item') : '';
      rows.push(btn(`${on ? ' is-open' : ''}${dim ? ' is-dim' : ''}`, 'cat', ` data-cat="${key}"`, ICONS[key], label, count, title));
    }
    if (mirror) return `<div class="osc-fan-rows is-mirror" data-n="${rows.length}">${rows.join('')}</div>`;
    if (t.active) rows.push(btn(' is-end', 'end', ` data-id="${hero.id}"`, ICONS.end, 'ENCERRAR TURNO'));
    else if (t.canStart) rows.push(btn(' is-start', 'start', ` data-id="${hero.id}"`, ICONS.start, 'INICIAR TURNO'));
    // a cascada de entrada só toca quando o herói muda, não a cada redesenho
    const enter = this.#fanHero !== hero.id;
    this.#fanHero = hero.id;
    return `<div class="osc-fan-rows${enter ? ' is-enter' : ''}" data-n="${rows.length}">${rows.join('')}</div>`;
  }

  /** Entradas de uma categoria: { key, name, tag, cost, dim, summary, run(targets) , target } */
  static #entries(actor, cat) {
    const item = (it) => ({
      key: it.id,
      cat,
      name: it.name,
      img: it.img,
      el: FU.damageTypeOf(it),
      tag: FU.targetRule(it).rule === 'multiple' ? `MULTI ${FU.targetRule(it).max}` : '',
      cost: FU.costText(it),
      dim: !FU.canAfford(actor, it),
      summary: FU.summaryOf(it),
      desc: plain(it.system?.description?.value ?? it.system?.description ?? it.system?.summary?.value, 2400),
      targetTxt: FU.targetText(it),
      target: FU.targetRule(it),
      melee: it.system?.type?.value==='melee',
      attackOrSpell: cat === 'attack' || cat === 'spells',
      offensive: FU.isOffensive(it),
      run: (targets) => FU.useItem(actor, it, targets),
    });
    if (cat === 'attack') return FU.attacksOf(actor).map(item);
    if (cat === 'skills') return FU.skillsOf(actor).map(item);
    if (cat === 'spells') return FU.spellsOf(actor).map(item);
    if (cat === 'items') return FU.consumablesOf(actor).map(item);
    if (cat === 'actions') {
      return ACTIONS.map((x) => ({
        key: x.key, cat, name: x.name, tag: '', cost: '', dim: false, summary: x.note, target: x.target ?? { rule: 'none', max: 0 }, offensive: x.key === 'study',
        run: (targets) => FU.basicAction(actor, x.key, targets),
      }));
    }
    return [];
  }

  static #descHtml(hover) {
    if (!hover) return '';
    return `<div class="osc-desc-head">${hover.img ? `<img src="${esc(hover.img)}" alt="">` : ''}<span class="osc-desc-name">${esc(hover.name)}</span>${hover.cost ? `<span class="osc-desc-cost${hover.dim ? ' is-short' : ''}">${esc(hover.cost)}</span>` : ''}</div>
          ${hover.summary ? `<div class="osc-desc-sum">${esc(hover.summary)}</div>` : ''}
          ${hover.desc ? `<details class="osc-lore"><summary>Descrição</summary><div class="osc-desc-txt">${esc(hover.desc)}</div></details>` : ''}
          ${hover.dim ? '<div class="osc-desc-warn">RECURSO INSUFICIENTE</div>' : ''}`;
  }

  static #renderSub(hero) {
    const e = this.els;
    if (!hero || !this.openCat || this.picking || !CATS[this.openCat]?.head) {
      e.sub.hidden = true;
      this.#set(e.sub, '');
      return;
    }
    const a = hero.actor;
    const list = this.#entries(a, this.openCat);
    const r = FU.res(a);
    let head = CATS[this.openCat].head;
    if (this.openCat === 'spells') head += ` · PM ${r.mp.value}/${r.mp.max}`;
    if (this.openCat === 'items') head = `ITENS · PI ${r.ip.value}/${r.ip.max}`;
    const hover = list.find((x) => x.key === this.hoverKey) ?? list.find((x) => !x.dim) ?? list[0];
    const rows = list
      .map(
        (x) => `<button type="button" class="osc-row${x === hover ? ' is-hot' : ''}${x.dim ? ' is-dim' : ''}" data-act="use" data-key="${esc(x.key)}">
          <span class="osc-row-name">${x === hover ? '▶ ' : ''}${esc(x.name)}${x.tag ? ` <small>${esc(x.tag)}</small>` : ''}</span>
          <span class="osc-row-cost">${esc(x.cost)}</span></button>`,
      )
      .join('');
    e.sub.hidden = false;
    this.#set(
      e.sub,
      `<div class="osc-band"></div><div class="osc-sub-in">
        <div class="osc-sub-head"><span>${esc(head)}</span><button type="button" class="osc-x" data-act="close" title="Fechar">✕</button></div>
        <div class="osc-rows">${rows || `<p class="osc-empty">${esc(EMPTY[this.openCat] ?? 'Nada aqui.')}</p>`}</div>
        <div class="osc-desc">${this.#descHtml(hover)}</div>
      </div>`,
    );
  }

  /* ---- cards do grupo (canto de baixo à direita) ---- */
  static #renderCards(el, html) {
    if (el._h === html) return;
    const motion = this.root.dataset.calm !== '1' && ['arcade','azul'].includes(this.root.dataset.hud2Theme);
    const old = motion && new Map([...el.children].map(card => [card.dataset.id, card]));
    this.#set(el, html);
    if (!old) return;
    for (const card of el.children) {
      const prev = old.get(card.dataset.id);
      if (!prev) continue;
      if (this.root.dataset.horizon === '1' && card.matches('.is-target') && !prev.matches('.is-target')) card.classList.add('hz-locked');
      if (this.root.dataset.glitch === '1' && card.matches('.is-active') && !prev.matches('.is-active')) card.classList.add('signal');
      for (const bar of ['.osc-bar-hp i', '.osc-bar-mp i']) {
        const before = prev.querySelector(bar)?.style.width;
        const fill = card.querySelector(bar);
        if (!before || !fill || before === fill.style.width) continue;
        fill.animate([{width:before},{width:fill.style.width}], {duration:520,easing:'ease-out'});
        if (this.root.dataset.glitch === '1') card.classList.add('signal');
      }
    }
  }

  static #cards(combat, party, state) {
    const pick = this.picking;
    const focus = this.focusTargets();
    return party
      .map((c) => {
        const a = c.actor;
        const t = FU.turnInfo(combat, c, state);
        const r = FU.res(a);
        const crisis = FU.inCrisis(a);
        const tags = FU.statusTags(a);
        const sel = c.id === this.selectedId && (a.isOwner || game.user.isGM);
        const isTarget = pick ? pick.ids.has(actorKey(a)) : focus.has(actorKey(a));
        const mine = !game.user.isGM && (game.user.character?.id === a.id || a.testUserPermission?.(game.user, 'OWNER'));
        const cls = ['osc-card'];
        if (t.active) cls.push('is-active');
        if (sel) cls.push('is-selected');
        if (t.done) cls.push('is-done');
        if (t.defeated) cls.push('is-ko');
        if (crisis) cls.push('is-crisis');
        if (pick && !pick.draw) cls.push('is-pickable');
        if (isTarget) cls.push(pick?.draw ? 'is-drawn' : 'is-target');
        if (mine) cls.push('is-mine');
        const pct = (v, m) => (m > 0 ? clamp((v / m) * 100, 0, 100) : 0).toFixed(1);
        const body = `<div class="osc-card-nums"><b class="osc-hpn">${r.hp.value}</b><small>/${r.hp.max}</small> <b class="osc-mpn">${r.mp.value}</b><small>/${r.mp.max}</small><span class="osc-pf">PF ${r.fp}</span></div>
             <div class="osc-bar osc-bar-hp"><i style="width:${pct(r.hp.value, r.hp.max)}%"></i></div>
             <div class="osc-bar osc-bar-mp"><i style="width:${pct(r.mp.value, r.mp.max)}%"></i></div>
`;
        void tags;
        const icons = FU.statusIcons(a);
        const conds = icons.length
          ? `<div class="osc-conds">${icons
              .map((x) => `<span class="osc-cond is-${esc(x.id)}" title="${esc(x.label)}">${x.img ? `<img src="${esc(x.img)}" alt="">` : ''}<b>${esc(x.label)}</b></span>`)
              .join('')}</div>`
          : '';
        // três passos: DISPONÍVEL → (clique) AGIR? → (clique) turno começa → ENCERRAR TURNO
        const armed = this.armed && this.armed.id === c.id && this.armed.until > Date.now();
        let glow = '';
        let tab = '';
        let endb = '';
        if (t.canStart && !pick) {
          glow = '<span class="osc-card-orbit"></span>'; // 0.17.0: luz que corre pela borda (sem traços piscando)
          tab = setting('cardDouble')==='sheet' ? `<span class="osc-card-tab" data-act="start" data-id="${c.id}">▶ AGIR</span>` : `<span class="osc-card-tab${armed ? ' is-armed' : ''}">${armed ? 'AGIR?' : 'DISPONÍVEL'}</span>`;
          if (armed) cls.push('is-armed');
        } else if (t.active && t.mine && !pick) {
          endb = `<span class="osc-card-endbtn" data-act="end" data-id="${c.id}">ENCERRAR TURNO</span>`;
        }
        const nm = a.name.toUpperCase();
        const nameSize = nm.length > 14 ? ' is-xs' : nm.length > 10 ? ' is-sm' : '';
        if (t.canStart && !pick) cls.push('is-ready');
        const mark = isTarget ? `<span class="osc-card-mark">${pick?.draw ? '◎ SORTEADO' : '▼ ALVO'}</span>` : '';
        if (FU.hasGuard(a)) cls.push('is-guard');
        // etiquetas empilhadas acima do card, sem se sobrepor (0.15.0): marcações → botão de encerrar → condições
        const flags = [tab, t.done ? '<span class="osc-card-done">JÁ AGIU</span>' : '', mine ? '<span class="osc-card-you">VOCÊ</span>' : '', mark].filter(Boolean).join('');
        const top = `<div class="osc-card-top">${flags ? `<div class="osc-card-flags">${flags}</div>` : ''}${endb ? `<div class="osc-card-endrow">${endb}</div>` : ''}${conds}</div>`;
        const stripe = setting('heroColors') !== false && colorOf(a);
        return `<button type="button" class="${cls.join(' ')}" ${pick ? `aria-pressed="${!!isTarget}"` : ''} ${stripe ? `style="--hero:${stripe}"` : ''} title="Shift + clique para abrir a ficha · Clique direito para personalizar" data-act="card"  data-id="${c.id}" data-actor="${a.id}">
          ${glow}${top}${FU.hasGuard(a) ? '<span class="osc-card-shield" aria-hidden="true"></span>' : ''}<div class="osc-band"></div>
          <div class="osc-card-in">
            <div class="osc-card-head${nameSize}" title="${esc(a.name)}">${esc(nm)}</div>
            ${body}
          </div></button>`;
      })
      .join('');
  }

  /* ---- painel da criatura (só o mestre) ---- */
  static #roundControls(combat) {
    if (!combat || !game.user.isGM) return [];
    const active = FU.activeCombatant(combat);
    if (active) {
      if (FU.outOfFight(active)) return [{ act: 'end', id: active.id, label: 'Encerrar turno de ' + active.name }];
      return this.gm.closedId === active.id ? [{ act: 'reopen', label: 'Reabrir ação da criatura' }] : [];
    }
    const state = FU.combatState(combat);
    if (state.complete) return [{ act: 'advanceRound', v: combat.round, main:true, label: 'Iniciar rodada ' + (combat.round + 1) }];
    return FU.foesOf(combat).filter(c => FU.turnInfo(combat,c,state).canStart)
      .map(c => ({act:'start', id:c.id, label:'Agir · ' + (c.token?.name ?? c.actor.name)}));
  }

  static #renderGm(combat, state) {
    const e = this.els;
    if (!game.user.isGM) {
      e.gm.hidden = true;
      return;
    }
    // 0.21.0 (Luan): o menu só aparece para a criatura que está agindo, depois do INICIAR TURNO (▶ AGIR sob o token).
    // Token selecionado ou fim do turno de um herói não abrem mais o painel de ninguém.
    const active = FU.activeCombatant(combat);
    // fechou no ✕? selecionar o token da criatura que está agindo abre de novo
    const ctl = canvas?.tokens?.controlled?.[0];
    if (ctl && active && active.tokenId === ctl.id && this.gm.closedId === active.id) this.gm.closedId = null;
    if (active && !FU.isHero(active) && this.gm.combatantId !== active.id && this.gm.closedId !== active.id) this.gm = { combatantId: active.id, openCat: null };
    const c = combat.combatants.get(this.gm.combatantId);
    const allowed = !!c && !!active && !FU.isHero(c) && c.id === active.id;
    if (!allowed) {
      e.gm.hidden = true;
      this.#set(e.gm, '');
      return;
    }
    if (this.picking && this.picking.gm && !this.picking.draw) {
      e.gm.hidden = true;
      return;
    }
    const a = c.actor;
    const t = FU.turnInfo(combat, c, state);
    const atk = FU.attacksOf(a);
    const rows = [];
    const forged=a.getFlag?.(MODULE_ID,'forge');
    if(forged){
      const draft=forged.draft;
      const seq=draft?.sequence?.toUpperCase().replace(/[ ,→-]/g,'')??'';
      const turn=(Math.max(1,combat.round)-1)*t.total+Math.min(t.total-1,Math.max(0,t.total-t.left));
      const move=(FU.inCrisis(a)&&draft?.crisisMove)||seq[turn%seq.length];
      if(move==='G')rows.push('<button type="button" class="osc-grow" data-act="gmguard">SUGESTÃO · GUARDA</button>');
      if(['N','F','M'].includes(move)){
        const cat=move==='M'?'spells':'attack';
        const x=this.#entries(a,cat).find(entry=>entry.name===(move==='M'?draft.spell:move==='F'?draft.strong||'Ataque forte':draft.attack||'Ataque normal'));
        if(x)rows.push(`<button type="button" class="osc-grow" data-act="gmuse" data-cat="${cat}" data-key="${x.key}" ${x.dim?'disabled':''}>SUGESTÃO · ${esc(x.name)} ${esc(x.cost)}</button>`);
      }
      const tips=[forged.draft?.routine,...(forged.notes??[]),forged.draft?.manual].filter(Boolean);
      if(tips.length)rows.push(`<details><summary>Rotina e efeitos</summary>${tips.map(x=>'<p>'+esc(x)+'</p>').join('')}</details>`);
    }
    for (const it of atk) {
      rows.push(`<button type="button" class="osc-grow is-attack" data-act="gmuse" data-cat="attack" data-key="${it.id}">▶ ATAQUE · ${esc(it.name)}</button>`);
    }
    const cats = [
      ['skills', 'HABILIDADE', FU.skillsOf(a)],
      ['spells', 'MAGIA', FU.spellsOf(a)],
    ];
    for (const [key, label, list] of cats) {
      if (!list.length) continue;
      const open = this.gm.openCat === key;
      rows.push(`<button type="button" class="osc-grow${open ? ' is-open' : ''}" data-act="gmcat" data-cat="${key}">${label}${open ? ' ▾' : ' ▸'}</button>`);
      if (open) {
        for (const x of this.#entries(a, key)) {
          rows.push(`<button type="button" class="osc-grow is-sub${x.dim ? ' is-dim' : ''}" data-act="gmuse" data-cat="${key}" data-key="${x.key}" title="${esc(x.summary)}">
            <span>${esc(x.name)}</span><small>${esc(x.cost)}</small></button>`);
        }
      }
    }
    rows.push(`<button type="button" class="osc-grow" data-act="gmguard">${FU.hasGuard(a) ? 'GUARDA ✓' : 'GUARDA'}</button>`);
    const openA = this.gm.openCat === 'actions';
    rows.push(`<button type="button" class="osc-grow${openA ? ' is-open' : ''}" data-act="gmcat" data-cat="actions">AÇÕES${openA ? ' ▾' : ' ▸'}</button>`);
    if (openA) {
      for (const x of ACTIONS.filter((y) => y.key !== 'equipment')) {
        rows.push(`<button type="button" class="osc-grow is-sub" data-act="gmuse" data-cat="actions" data-key="${x.key}"><span>${esc(x.name)}</span></button>`);
      }
    }
    if(locked(combat,c)||actionSpent(combat,c)||mustCharge(combat,c))rows.length=0;
    else if(charged(combat,c)){
      const it=atk.find(it=>permitted(combat,c,it.id));
      rows.length=0;
      if(it)rows.push(`<button type="button" class="osc-grow is-attack" data-act="gmuse" data-cat="attack" data-key="${esc(it.id)}">▶ ${esc(it.name)}</button>`);
    }
    rows.unshift(powerControls(combat,c));
    if (t.active) rows.push(`<button type="button" class="osc-grow is-end" data-act="end" data-id="${c.id}">ENCERRAR TURNO</button>`);
    else if (t.canStart) rows.push(`<button type="button" class="osc-grow is-start" data-act="start" data-id="${c.id}">INICIAR TURNO</button>`);
    const turnTxt = t.total > 1 ? ` · TURNO ${Math.min(t.total, t.total - t.left + 1)}/${t.total}` : '';
    e.gm.hidden = false;
    this.#set(
      e.gm,
      `<div class="osc-band"></div><div class="osc-gm-in">
        <div class="osc-sub-head"><span>AÇÃO DA CRIATURA</span><button type="button" class="osc-x" data-act="gmclose" title="Fechar">✕</button></div>
        <div class="osc-gm-name">${esc((c.token?.name ?? a.name).toUpperCase())}${esc(turnTxt)}</div>
        ${rows.join('')}
      </div>`,
    );
    this.#placeGm(c);
  }

  /** Painel da criatura ao lado do token (ou num lugar fixo, se não houver token na tela). */
  static #placeGm(c) {
    // 18/12: o painel está na barra do mestre; a posição vem do CSS da zona 3
    void c;
    this.els.gm.style.left = this.els.gm.style.top = '';
  }

  /* ---- escolha de alvos / sorteio ---- */
  static #renderPick(combat) {
    const e = this.els;
    const p = this.picking;
    const dock = p?.draw && p.gm && ['arcade', 'azul'].includes(this.root.dataset.hud2Theme);
    e.draw.hidden = !dock;
    if (!dock) this.#set(e.draw, '');
    if (!p) {
      e.pick.hidden = true;
      e.pick._picker = null;
      this.#set(e.pick, '');
      return;
    }
    const cands = candidates(combat);
    if (p.draw) {
      const chosen = cands.filter((x) => p.ids.has(actorKey(x.a)));
      const names = chosen.map((x) => x.a.name.toUpperCase()).join(', ') || '—';
      e.pick.hidden = !!dock;
      this.#set(
        dock ? e.draw : e.pick,
        `<div class="osc-band"></div><div class="osc-pick-in">
          <div class="osc-pick-title">ALVO SORTEADO: <span class="osc-cyan">${esc(names)}</span></div>
          <div class="osc-pick-note">${esc(p.draw.note)}</div>
          <div class="osc-pick-btns">
            <button type="button" class="osc-btn is-primary" data-act="confirm">USAR</button>
            <button type="button" class="osc-btn" data-act="redraw">SORTEAR DE NOVO</button>
            <button type="button" class="osc-btn is-ghost" data-act="manual">ESCOLHER</button>
          </div>
          ${p.draw.warn ? `<div class="osc-pick-warn">${esc(p.draw.warn)}</div>` : ''}
        </div>`,
      );
      if (!dock) this.#placePick();
      return;
    }
    const n = p.ids.size;
    const title = p.max === 1 ? 'ALVO' : 'ALVOS';
    const count = p.max > 0 ? `${n}/${p.max}` : `${n}`;
    const hint = `Abra um grupo ou marque no mapa e nos cartões.${p.costTxt ? ` Custo: ${p.costTxt}.` : ''}`;
    const friendly = x => p.gm ? !x.hero : x.hero;
    const row = (x) => {
      const on = p.ids.has(actorKey(x.a));
      const { hp } = FU.res(x.a);
      const ko = FU.outOfFight(x.c);
      const pct = hp.max > 0 ? clamp((hp.value / hp.max) * 100, 0, 100) : 0;
      const img = x.c.token?.texture?.src && !x.hero ? x.c.token.texture.src : x.a.img;
      const nums = x.hero || game.user.isGM ? `<small>${hp.value}/${hp.max}</small>` : '';
      return `<button type="button" class="osc-trow${on ? ' is-on' : ''}${friendly(x) ? ' is-ally' : ''}${ko ? ' is-ko' : ''}" aria-pressed="${on}" data-act="toggle" data-key="${esc(actorKey(x.a))}">
        <span class="osc-trow-mark">${on ? '◉' : '○'}</span>${x.hero ? '' : `<img src="${esc(img)}" alt="">`}
        <span class="osc-trow-name">${esc((x.c.token?.name ?? x.a.name).toUpperCase())}<i style="--p:${pct.toFixed(1)}%"></i></span>${nums}</button>`;
    };
    const listBefore = e.pick.querySelector('.osc-tlist');
    const scroll = listBefore?.scrollTop ?? 0;
    const focused = e.pick.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const section = (ally) => {
      const group = ally ? 'ally' : 'foe';
      const entries = cands.filter(x => friendly(x) === ally);
      const selected = entries.filter(x => p.ids.has(actorKey(x.a))).length;
      const expanded = p === e.pick._picker && listBefore?.querySelector(`[data-group="${group}"]`)?.open;
      return `<details class="osc-target-options" data-group="${group}"${expanded ? ' open' : ''}>
        <summary><span class="osc-tsec-h${ally ? ' is-ally' : ''}">${ally ? 'ALIADOS' : 'INIMIGOS'}</span>
          <span class="osc-target-count">${selected} / ${entries.length}</span></summary>
        <div class="osc-tsec">${entries.map(row).join('') || 'Sem participantes'}</div></details>`;
    };
    const options = section(!p.foesFirst) + section(!!p.foesFirst);
    e.pick._picker = p;
    const ok = p.max === 0 || n > 0 ? '' : ' disabled';
    e.pick.hidden = false;
    this.#set(
      e.pick,
      `<div class="osc-band"></div><div class="osc-pick-in">
        <div class="osc-pick-title">${esc(p.label.toUpperCase())} · ${title} <span class="${p.foesFirst ? 'osc-pink' : 'osc-cyan'}">${count}</span></div>
        <div class="osc-pick-note">${esc(hint)}</div>
        <div class="osc-tlist">${options}</div>
        ${p.gm ? '<button type="button" class="osc-btn osc-roll-target" data-act="draw">SORTEAR ENTRE HERÓIS</button>' : ''}
        <div class="osc-pick-btns">
          <button type="button" class="osc-btn is-primary${p.foesFirst ? '' : ' is-ally'}" data-act="confirm"${ok}>${n || p.max ? 'CONFIRMAR' : 'SEM ALVO'}</button>
          <button type="button" class="osc-btn" data-act="clear">LIMPAR</button>
          <button type="button" class="osc-btn is-ghost" data-act="back">VOLTAR</button>
        </div>
      </div>`,
    );
    const list = e.pick.querySelector('.osc-tlist');
    list.scrollTop = scroll;
    if (focused) list.querySelector('[data-key="' + CSS.escape(focused) + '"]')?.focus({preventScroll:true});
    this.#placePick();
  }

  static #placePick() {
    const e = this.els;
    const p = this.picking;
    if (p?.gm) {
      e.pick.style.left = 'max(12px, 50% - 250px)';
      e.pick.style.top = 'auto';
      e.pick.style.bottom = '200px';
    } else {
      e.pick.style.left = '';
      e.pick.style.top = '';
      e.pick.style.bottom = '';
    }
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

  /** Escolhendo alvos no Leque: a criatura sob o mouse já salta. */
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
    const popped = new Map(); // Leque: a própria criatura salta do cenário, sem marca em volta
    const state = game.user.isGM && !p ? FU.combatState(combat) : null;
    for (const c of FU.foesOf(combat)) {
      const ko = FU.outOfFight(c);
      if (ko && c.token?.id) fallen.add(c.token.id);
      const r = this.#tokenRect(c);
      if (!r) continue;
      const key = actorKey(c.actor);
      const on = p ? p.ids.has(key) : (!lequeOn() && userTargets.has(key)) || focus.has(key);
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
      if (lequeOn() && !ko && c.token?.id && (on || turn || (pickable && this.#aimed === key))) popped.set(c.token.id, on ? 'mira' : 'vez');
      out.push(`<div class="osc-wtok${ko ? ' is-ko' : ''}${on ? ' is-on' : ''}${turn ? ' is-turn' : ''}${pickable ? ' is-pickable' : ''}" data-tok="${esc(key)}" style="left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px;width:${r.w.toFixed(1)}px;height:${r.h.toFixed(1)}px;--sz:${size.toFixed(1)}px"
        ${pickable ? `data-act="toggle" data-key="${esc(key)}"` : ''}>
        ${ko ? `<span class="osc-ko-label">✕ DERROTADO</span>` : ''}
        ${turn ? '<span class="osc-glitch" ><i></i><i></i><i></i></span>' : ''}
        ${on && !lequeOn() ? '<span class="osc-reticle"></span>' : ''}
        <span class="osc-wfoot">${bars}${label}${agir}</span></div>`);
    }
    this.#set(this.els.world, out.join(''));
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
    const defP = c ? this.#portraitOf(c.id)?.querySelector('.osc-def-img, .lq-ey') : null;
    if (defP) {
      const r = this.#domToStage(defP.getBoundingClientRect());
      if (r.w > 0) return { x: r.x + r.w * 0.55, y: r.y + r.h * 0.4, size: 120, bust: true };
    }
    const bust = c && this.#bustOf(c.id);
    if (bust) {
      const r = this.#domToStage(bust.art.getBoundingClientRect());
      if (r.w > 0) return { x: r.x + r.w * 0.6, y: r.y + r.h * 0.35, size: 120, bust: true };
    }
    const card = c && this.#cardOf(c.id);
    if (card) {
      const r = this.#domToStage(card.getBoundingClientRect());
      return { x: r.x + r.w / 2, y: r.y + r.h / 2, size: Math.max(r.w, r.h) * 0.8 };
    }
    return null;
  }

  static #attackFx(msg) {
    if (!visibleAction(msg)) return;
    try {
      const why = (m) => console.debug(`${MODULE_ID} | animação de ataque: ${m}`);
      if (setting('reduceFx') === true) return why('efeitos reduzidos');
      if (this.els.stage.hidden) return why('interface escondida');
      if (azureActive()) return; // o Azure Fabula anima (com a ponte para heróis sem token)
      const check = msg.getFlag?.('projectfu', 'Check');
      if (!check) return;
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
        if (dst) setTimeout(() => this.#playFx(src, dst, { miss: miss(t), crit: !!check.critical }), i * 220 / attackRate());
      });
    } catch (err) {
      warn('fx', err);
    }
  }

  static #playFx(src, dst, { miss = false, crit = false } = {}) {
    const layer = document.createElement('div');
    layer.className = `osc-fx${crit ? ' is-crit' : ''}${miss ? ' is-miss' : ''}`;
    const dx = dst.x - src.x;
    const dy = dst.y - src.y;
    const len = Math.hypot(dx, dy);
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    layer.innerHTML = `<span class="osc-fx-beam" style="left:${src.x}px;top:${src.y}px;width:${len}px;rotate:${ang}deg"><i></i><i></i></span>
      <span class="osc-fx-hit" style="left:${dst.x}px;top:${dst.y}px;--sz:${Math.max(60, dst.size)}px"><i></i><i></i><b>${miss ? 'ERROU' : ''}</b></span>`;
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
      el.style.left = `${lequeOn() ? r.x - 40 : r.x + r.w / 2}px`;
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
      if (lequeOn()) return;
    }
    if (card) {
      box = this.#domToStage(card.getBoundingClientRect());
      const cls = delta < 0 && kind === 'hp' ? 'is-hit' : delta > 0 && kind === 'hp' ? 'is-heal' : 'is-mp';
      card.classList.remove('is-hit', 'is-heal', 'is-mp');
      void card.offsetWidth;
      card.classList.add(cls);
      setTimeout(() => card.classList.remove(cls), 900);
      const bust = (cls === 'is-hit' || cls === 'is-heal') && this.#bustOf(c.id)?.box;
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
  /* ---------------------------------------------------------------- */
  /* Organizar: os três blocos podem ser arrastados, sem encostar     */
  /* ---------------------------------------------------------------- */
  static #saved() {
    // 0.22.0: a Transmissão usa o ORGANIZAR do mestre (blocos no mesmo lugar da tela dele)
    if (isStreamUser() && setting('streamFollowsGm') !== false) {
      const g = setting('gmPersonal')?._layout;
      if (g && typeof g === 'object') return g;
    }
    if (!this.#layout) {
      try {
        this.#layout = foundry.utils.deepClone(game.settings.get(MODULE_ID, 'layout') ?? {});
      } catch (_e) {
        this.#layout = {};
      }
    }
    return this.#layout;
  }

  static #off(key) {
    const o = this.#saved()[key];
    return { dx: num(o?.dx), dy: num(o?.dy) };
  }

  static #stageSize() {
    const st = this.els.stage.style;
    return { W: parseFloat(st.width) || DESIGN_W, H: parseFloat(st.height) || DESIGN_H };
  }

  /** Caixa do bloco (px do palco) SEM o deslocamento: conteúdo visível + área mínima reservada. */
  static #baseBox(key) {
    const g = this.els.grps[key];
    const { W, H } = this.#stageSize();
    const s = this.scale || 1;
    const sr = this.els.stage.getBoundingClientRect();
    const { dx, dy } = this.#applied[key] ?? this.#off(key);
    let box = LAYOUT_MIN[key](W, H);
    const parts = key === 'hero' ? [this.els.bust, this.els.fan] : key === 'foes' ? [this.els.banner] : [this.els.cards];
    for (const el of parts) {
      // 0.20.3: a arte do retrato pode passar da borda (arte larga); ela não conta, senão o bloco todo era empurrado para o meio
      const kids = [...el.children].filter((c) => !c.matches('.osc-bust-img, .osc-bust-band, .osc-bust-glow, .osc-bust-tag'));
      for (const r of [el.getBoundingClientRect(), ...kids.map((c) => c.getBoundingClientRect())]) {
        if (!(r.width > 0 && r.height > 0)) continue;
        const b = { x: (r.left - sr.left) / s - dx, y: (r.top - sr.top) / s - dy, w: r.width / s, h: r.height / s };
        // o que vaza pela esquerda é só sangria visual: nunca empurra o bloco para dentro
        if (b.x < 0) {
          b.w += b.x;
          b.x = 0;
        }
        const x1 = Math.min(box.x, b.x);
        const y1 = Math.min(box.y, b.y);
        const x2 = Math.max(box.x + box.w, b.x + b.w);
        const y2 = Math.max(box.y + box.h, b.y + b.h);
        box = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      }
    }
    void g;
    return box;
  }

  /** O canto de cima à direita (rodada e botões) é fixo e também não pode ser coberto. */
  static #stripBox() {
    const r = this.els.strip.getBoundingClientRect();
    if (!(r.width > 0)) return null;
    const s = this.scale || 1;
    const sr = this.els.stage.getBoundingClientRect();
    return { x: (r.left - sr.left) / s, y: (r.top - sr.top) / s, w: r.width / s, h: r.height / s };
  }

  static #hits(a, b) {
    const g = LAYOUT_GAP;
    return a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;
  }

  /** Corrige um deslocamento para o bloco ficar dentro da tela. */
  static #fit(base, dx, dy) {
    const { W, H } = this.#stageSize();
    const x = clamp(base.x + dx, 0, Math.max(0, W - base.w));
    const y = clamp(base.y + dy, 0, Math.max(0, H - base.h));
    return { dx: x - base.x, dy: y - base.y };
  }

  static #put(key, dx, dy) {
    const g = this.els.grps[key];
    g.style.setProperty('--dx', `${dx}px`);
    g.style.setProperty('--dy', `${dy}px`);
    this.#applied[key] = { dx, dy };
  }

  static #applyLayout() {
    if (!this.els?.grps) return;
    if (this.root.dataset.horizon === '1') {
      for (const key of Object.keys(this.els.grps)) this.#put(key, 0, 0);
      return;
    }
    for (const key of Object.keys(this.els.grps)) {
      const { dx, dy } = this.#off(key);
      this.#put(key, dx, dy);
    }
    // a tela mudou de tamanho: nada pode ficar para fora
    for (const key of Object.keys(this.els.grps)) {
      const base = this.#baseBox(key);
      const { dx, dy } = this.#off(key);
      const f = this.#fit(base, dx, dy);
      if (f.dx !== dx || f.dy !== dy) this.#put(key, f.dx, f.dy);
      const h = this.els.grps[key].querySelector('.osc-grp-handle');
      if (h) Object.assign(h.style, { left: `${base.x}px`, top: `${base.y}px`, width: `${base.w}px`, height: `${base.h}px` });
    }
  }

  static #dragStart(ev, key) {
    if (!this.layoutMode || ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const h = ev.currentTarget;
    h.setPointerCapture?.(ev.pointerId);
    const others = Object.keys(this.els.grps)
      .filter((k) => k !== key)
      .map((k) => {
        const b = this.#baseBox(k);
        const o = this.#applied[k] ?? this.#off(k);
        return { x: b.x + o.dx, y: b.y + o.dy, w: b.w, h: b.h };
      });
    const sb = this.#stripBox();
    if (sb) others.push(sb);
    this.#drag = { key, base: this.#baseBox(key), start: { x: ev.clientX, y: ev.clientY }, from: this.#applied[key] ?? this.#off(key), others, cur: this.#applied[key] ?? this.#off(key) };
    h.classList.add('is-drag');
    const move = (e) => this.#dragMove(e);
    const up = () => {
      h.removeEventListener('pointermove', move);
      h.removeEventListener('pointerup', up);
      h.removeEventListener('pointercancel', up);
      h.classList.remove('is-drag', 'is-blocked');
      this.#dragEnd();
    };
    h.addEventListener('pointermove', move);
    h.addEventListener('pointerup', up);
    h.addEventListener('pointercancel', up);
  }

  static #dragMove(e) {
    const d = this.#drag;
    if (!d) return;
    const s = this.scale || 1;
    const want = this.#fit(d.base, d.from.dx + (e.clientX - d.start.x) / s, d.from.dy + (e.clientY - d.start.y) / s);
    const free = (o) => !d.others.some((b) => this.#hits({ x: d.base.x + o.dx, y: d.base.y + o.dy, w: d.base.w, h: d.base.h }, b));
    // tenta o movimento todo; se encostar, desliza só em um eixo; se nada der, fica onde está
    const tries = [want, { dx: want.dx, dy: d.cur.dy }, { dx: d.cur.dx, dy: want.dy }];
    const ok = tries.find(free);
    const h = this.els.grps[d.key].querySelector('.osc-grp-handle');
    h?.classList.toggle('is-blocked', ok !== want);
    if (!ok) return;
    d.cur = ok;
    this.#put(d.key, ok.dx, ok.dy);
  }

  static async #dragEnd() {
    const d = this.#drag;
    this.#drag = null;
    if (!d) return;
    const layout = this.#saved();
    layout[d.key] = { dx: Math.round(d.cur.dx), dy: Math.round(d.cur.dy) };
    try {
      await game.settings.set(MODULE_ID, 'layout', foundry.utils.deepClone(layout));
    } catch (err) {
      warn('salvar posição', err);
    }
    this.refresh();
  }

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
      const s = (lequeOn() ? Leque.scale : this.scale) || 1;
      if (host) return { x: host.left + (defP.offsetLeft + defP.offsetWidth * 0.55) * s, y: host.top + (defP.offsetTop + defP.offsetHeight * 0.4) * s };
    }
    // no Leque quem recebe é o cartão, mesmo quando é o herói da vez: o retrato é só de quem age
    const bust = lequeOn() && role === 'alvo' ? null : this.#bustOf(c.id);
    if (bust) {
      const r = bust.art.getBoundingClientRect();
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

  /* ---------------------------------------------------------------- */
  /* Cliques                                                          */
  /* ---------------------------------------------------------------- */
  static #onHover(ev) {
    const row = ev.target.closest?.('.osc-sub .osc-row');
    if (!row || row.dataset.key === this.hoverKey) return;
    this.hoverKey = row.dataset.key;
    const combat = FU.activeCombat();
    const hero = combat?.combatants.get(this.selectedId);
    if (!hero) return;
    // só troca o destaque e a caixa de descrição: redesenhar a lista mudava a altura do menu
    // e a linha sob o mouse, num ciclo que impedia o clique (0.15.0)
    const list = this.#entries(hero.actor, this.openCat);
    const hover = list.find((x) => x.key === this.hoverKey);
    if (!hover) return;
    for (const b of this.els.sub.querySelectorAll('.osc-row')) {
      const on = b.dataset.key === this.hoverKey;
      b.classList.toggle('is-hot', on);
      const n = b.querySelector('.osc-row-name');
      if (n?.firstChild?.nodeType === 3) n.firstChild.textContent = n.firstChild.textContent.replace(/^▶ /, '');
      if (on && n?.firstChild?.nodeType === 3) n.firstChild.textContent = '▶ ' + n.firstChild.textContent;
    }
    const d = this.els.sub.querySelector('.osc-desc');
    if (d) d.innerHTML = this.#descHtml(hover);
    this.els.sub._h = null;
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
        case 'layout':
          this.layoutMode = !this.layoutMode;
          this.root.classList.toggle('is-layout', this.layoutMode);
          this.els.strip._h = null;
          return this.refresh();
        case 'layoutreset':
          this.#layout = {};
          await game.settings.set(MODULE_ID, 'layout', {});
          this.els.strip._h = null;
          return this.refresh();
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
        case 'migration': return openMigration();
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
        case 'clear':
          this.picking.ids.clear();
          return this.refresh();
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
          if (lequeOn()) this.picking = null;
          this.gm.openCat = this.gm.openCat === b.dataset.cat ? null : b.dataset.cat;
          return this.refresh();
        case 'gmclose':
          this.preview = null;
          this.gm = { combatantId: null, openCat: null, closedId: this.gm.combatantId };
          this.picking = null;
          canvas?.tokens?.releaseAll?.();
          return this.refresh();
        case 'power':
          await choosePower(combat,b.dataset);
          return this.refresh();
        case 'guard': {
          const hero = combat?.combatants.get(this.selectedId);
          if (hero) await guardOnce(combat, hero, FU.basicAction);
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
          this.els.detail.hidden = true;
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
    const card = ev.target.closest('.osc-card, #lq-st .lq-cd, #lq-st .lq-plV');
    const plate = ev.target.closest('.osc-bust-plate');
    if (!card && !plate) return;
    ev.preventDefault();
    let actor = null;
    if (card) actor = game.actors.get(card.dataset.actor);
    else actor = FU.activeCombat()?.combatants.get(this.els.bust.dataset.id)?.actor ?? null;
    if (!actor?.isOwner) return;
    this.#openCtx(ev.clientX, ev.clientY, actor);
  }

  /** Menu de clique direito do herói: cor e arte. */
  static #openCtx(x, y, actor) {
    this.root.querySelector('.osc-ctx')?.remove();
    const m = document.createElement('div');
    m.className = 'osc-ctx osc-neon';
    m.innerHTML = `<div class="osc-ctx-head">${esc(actor.name.toUpperCase())}</div>
      <button type="button" data-k="color"><i class="osc-ctx-dot"></i>COR DO PERSONAGEM</button>
      <button type="button" data-k="art">ARTE DO RETRATO</button>
      <button type="button" data-k="frame">AJUSTAR RETRATO</button>${lequeOn() ? '<button type="button" data-k="eyes">AJUSTAR OLHAR</button>' : ''}`;
    const dot = m.querySelector('.osc-ctx-dot');
    const hex = actor.getFlag?.(MODULE_ID, 'color');
    if (hex) dot.style.background = hex;
    this.root.appendChild(m);
    // só depois de entrar na página dá para saber o tamanho: o menu inteiro fica dentro da janela
    const at = (v, size, max) => Math.max(8, Math.min(v, max - size - 8));
    const zoom = Number(getComputedStyle(m).zoom) || 1;
    const box = m.getBoundingClientRect();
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
      if (k === 'frame') openFrameEditor(actor, lequeOn() ? { ...portraitBox(), eyes: eyesOf(actor) } : null);
      if (k === 'eyes') adjustEyes(actor);
    });
  }

  static async #openCat(combat, cat) {
    const hero = combat?.combatants.get(this.selectedId);
    if (!hero) return;
    const a = hero.actor;
    this.picking = null;
    this.preview = null;
    if (cat === 'guard' && !lequeOn()) {
      await guardOnce(combat, hero, FU.basicAction);
      this.openCat = null;
      return this.refresh();
    }
    if (cat === 'attack' && !lequeOn()) {
      const atk = FU.attacksOf(a);
      if (atk.length === 1) {
        this.openCat = null;
        const x = this.#entries(a, 'attack')[0];
        return this.#inspect(hero, 'attack', x);
      }
    }
    this.openCat = this.openCat === cat ? null : cat;
    this.hoverKey = null;
    this.refresh();
  }

  static async #useHero(combat, key) {
    const hero = combat?.combatants.get(this.selectedId);
    if (!hero) return;
    const x = this.#entries(hero.actor, this.openCat).find((y) => y.key === key);
    if (!x) return;
    if (x.dim) ui.notifications.warn('Recurso insuficiente (o FU ainda vai confirmar).');
    if (lequeOn() && this.#aims(x)) return this.#beginUse(combat, hero, x);
    return this.#inspect(hero, this.openCat, x);
  }

  /** A entrada pede alvos? No Leque, a opção clicada já começa a mira. */
  static #aims(x) {
    return !['none', 'self'].includes(x.target?.rule ?? 'none');
  }

  static #inspect(who, cat, x, gm = false) {
    this.picking = null;
    this.preview = { id: who.id, turn: FU.turnKey(FU.activeCombat()), cat, key:x.key, gm };
    this.refresh();
  }

  static #renderDetail(combat) {
    const el = this.els.detail;
    const p = this.preview;
    const who = FU.activeCombatant(combat);
    const x = p && who?.id === p.id && this.#entries(who.actor, p.cat).find(v => v.key === p.key);
    el.hidden = !x;
    if (!x) return;
    const theme = ['arcade','azul'].includes(this.root.dataset.hud2Theme);
    const kind = { attack:'Ataque', spells:'Magia', skills:'Habilidade', items:'Item' }[p.cat] ?? 'Ação';
    el.dataset.owner = p.gm ? 'gm' : 'hero';
    const header = theme ? `<div class="osc-info-head">${kind}<span>${esc(who.token?.name ?? who.actor.name)}</span></div>` : '';
    this.#set(el, `${header}<div class="osc-desc">${this.#descHtml(x)}</div>
      <footer><button type="button" data-act="dismissAction">Voltar</button>
      <button type="button" data-act="executeAction">${['none','self'].includes(x.target?.rule ?? 'none') ? 'Usar' : 'Escolher alvos'} ▶</button></footer>`);
    if (this.root.dataset.horizon === '1') {
      el.style.removeProperty('top');
      el.style.removeProperty('left');
      el.style.removeProperty('width');
      return;
    }
    const r = (p.gm ? this.els.gm.closest('.osc-z3') : this.els.fan).getBoundingClientRect();
    const roster = theme && p.gm && this.els.banner.querySelector('.osc-roster');
    const edge = roster && roster.getBoundingClientRect().right + 12;
    const left = edge && r.left - edge > 270 ? edge : this.offset.x + 8;
    const available = r.left - left - 12;
    const stack = available < 205;
    const width = stack ? Math.min(315,window.innerWidth-32) : Math.min(365, available);
    el.style.width = width + 'px';
    el.style.left = Math.max(left, r.left - width - 12) + 'px';
    const top = stack ? r.top - el.offsetHeight - 10 : p.gm ? r.top : r.bottom - el.offsetHeight;
    el.style.top = Math.max(10, Math.min(top, window.innerHeight - el.offsetHeight - 12)) + 'px';
  }

  /** Começa a usar uma entrada: escolhe alvos (se precisar) e executa. */
  static #beginUse(combat, who, x, { gm = false } = {}) {
    const a = who.actor;
    const rule = x.target?.rule ?? 'none';
    if (rule === 'none') return this.#run(combat, who, x, null);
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
    this.openCat = gm || lequeOn() ? this.openCat : null;
    this.refresh();
  }

  static #toggle(key) {
    const p = this.picking;
    if (!p || p.draw) return;
    const target=candidates(FU.activeCombat()).find(x=>actorKey(x.a)===key);
    if (!target) return;
    if (p.ids.has(key)) p.ids.delete(key);
    else {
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
    if (lequeOn()) this.gm.openCat = null;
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
    if (lequeOn() && this.#aims(x)) {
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
