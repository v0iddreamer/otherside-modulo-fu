import {reactions} from '../forge/powers.mjs';
/**
 * Casca da tela (reconstrução de 18/12/2026): as cinco zonas fixas que valem para todos os modos.
 * Regras em docs/LAYOUT_SPEC.md e docs/INTERACTION_GUIDELINES.md.
 *
 *   1 faixa de modo      alto, no centro: modo, rodada, dia e período. Abas de modo só para o mestre.
 *   2 painel de contexto alto, à esquerda: o que o modo precisa que se leia (classe .osc-z2).
 *   3 barra do mestre    direita: ações do modo + "mesa". Só o mestre vê (borda violeta tracejada).
 *   4 janela central     uma por vez; as outras esperam na fila (classe .osc-z4 + Shell.center()).
 *   5 aviso              embaixo, no centro: a única coisa que a pessoa precisa fazer agora (.osc-z5).
 *
 * Cada modo (combate, exploração, masmorra, interlúdio) se registra com Shell.register(). A casca decide
 * qual modo está ativo, desenha a faixa e a barra do mestre e mede onde a interface do Foundry está
 * (variáveis --sh-l, --sh-r, --sh-t, --sh-b no #osc-root), para nada ficar por cima dela.
 */
import { MODULE_ID, esc, setting, streamOn, isStreamUser, forgeOn } from '../../util.mjs';
import { pset } from '../../personal.mjs';
import { quiet, fail } from '../../core/log.mjs';
import { Leque, lequeOn } from '../leque/hud.mjs';
import { Mover } from '../leque/mover.mjs';
import { applyLeque } from '../leque/layout.mjs';
import { checkView } from '../leque/check.mjs';
import { applyHud2Theme, combatRibbon, explorationRibbon, travelToolbar } from '../hud2/presentation.mjs';

/** @typedef {{ act?: string, x?: string, il?: string, v?: string, id?: string, label: string, main?: boolean, on?: boolean, end?: boolean, toggle?: boolean, title?: string }} ShellItem */

const MODES = { combat: 'COMBATE', explore: 'EXPLORAÇÃO', dungeon: 'MASMORRA', interlude: 'INTERLÚDIO', conversa: 'CONVERSA' };

export const Shell = {
  root: null,
  els: {},
  /** leque(): o que este modo mostra no layout Leque (features/leque/hud.mjs). */
  /** @type {Map<string, {priority:number, active:()=>boolean, leque?:()=>object, strip?:()=>({label:string, right?:string, round?:number, side?:string, scene?:string}|null), gm?:()=>({title:string, items:ShellItem[]}|null), onClick?:(ev:Event)=>unknown}>} */
  modes: new Map(),
  queue: [],
  centers: new Map(),
  gearOpen: false,
  _raf: 0,
  _bounds: '',
  bounds: { l: 0, r: 0, t: 0, b: 0 },

  init(parent) {
    const root = document.createElement('div');
    root.className = 'osc-shell';
    root.innerHTML = `
      <div class="osc-z1" hidden></div>
      <div class="osc-z3" hidden><div class="osc-z3-bar"></div><div class="osc-z3-slot"></div></div>
      <div class="osc-qbadge" hidden></div>`;
    parent.appendChild(root);
    this.root = root;
    this.host = parent;
    this.els = { strip: root.querySelector('.osc-z1'), gm: root.querySelector('.osc-z3'), bar: root.querySelector('.osc-z3-bar'), slot: root.querySelector('.osc-z3-slot'), badge: root.querySelector('.osc-qbadge') };
    // botões com data-x (exploração/masmorra) e data-il (interlúdio) vão para o modo que os desenhou;
    // data-act segue para o palco do combate (ouvinte no #osc-root)
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest?.('[data-x], [data-il], [data-sh]');
      if (!b) return;
      if (b.dataset.sh) return this._own(b.dataset.sh);
      const sec = b.closest('[data-sec]')?.dataset.sec;
      const m = sec ? this.modes.get(sec) : null;
      if (!m?.onClick) return;
      ev.preventDefault();
      try {
        const out = m.onClick(ev);
        if (out?.catch) out.catch((err) => fail(`casca: ${sec}`, err));
      } catch (err) {
        fail(`casca: ${sec}`, err);
      }
    });
    Leque.init(parent, {
      read: () => this._lequeView(),
      table: (mode) => this._tableItems(mode),
      click: (ev) => this.current()?.m.onClick?.(ev),
      redraw: () => {
        this.refresh();
        Hooks.callAll(`${MODULE_ID}.redraw`);
      },
    });
    window.addEventListener('resize', () => this.refresh());
    try {
      const ro = new ResizeObserver(() => this.refresh());
      const watch = () => {
        for (const sel of ['#sidebar', '#scene-controls', '#scene-navigation', '#hotbar']) {
          const el = document.querySelector(sel);
          if (el && !el._oscShellRO) {
            el._oscShellRO = true;
            ro.observe(el);
          }
        }
      };
      watch();
      this.sink();
      Hooks.on('renderSidebar', watch);
      Hooks.on('canvasReady', watch);
    } catch (err) {
      quiet('casca: sem ResizeObserver', err);
    }
    for (const h of ['canvasReady', 'collapseSidebar', 'updateCombat', 'deleteCombat', 'createCombat', 'updateScene']) Hooks.on(h, () => this.refresh());
    this.refresh();
  },

  /** Um modo de cena se apresenta para a casca. Maior prioridade ganha quando dois estão ativos. */
  register(id, def) {
    this.modes.set(id, { priority: 0, active: () => false, ...def });
    this.refresh();
  },

  /** Modo que está valendo agora (ou null). */
  current() {
    let best = null;
    for (const [id, m] of this.modes) {
      let on = false;
      try {
        on = !!m.active();
      } catch (err) {
        quiet(`casca: ativo? ${id}`, err);
      }
      if (on && (!best || m.priority > best.m.priority)) best = { id, m };
    }
    return best;
  },

  refresh() {
    if (this._raf || !this.root) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      try {
        this.render();
      } catch (err) {
        fail('casca', err);
      }
    });
  },

  /* ------------------------------------------------------------------ medidas */
  /** Onde a interface do Foundry está: tudo do Otherside fica dentro destas bordas. */
  measure() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };
    let l = 0;
    const ctl = rect('#scene-controls') ?? rect('#controls');
    if (ctl && ctl.left < vw * 0.3) l = ctl.right;
    let r = 0;
    const side = rect('#sidebar');
    if (side && side.left > vw * 0.4) r = vw - side.left;
    let t = 0;
    const nav = document.querySelector('#scene-navigation') ?? document.querySelector('#navigation');
    if (nav) {
      const parts = [nav, ...nav.children]
        .map((el) => el.getBoundingClientRect())
        .filter((x) => x.width > 0 && x.height > 0 && x.height < vh * 0.15 && x.top < vh * 0.2 && x.left < vw * 0.6);
      if (parts.length) t = Math.min(...parts.map((x) => x.bottom));
    }
    t = Math.min(t, vh * 0.12);
    let b = 0;
    const hot = rect('#hotbar');
    if (hot && hot.top > vh * 0.6) b = vh - hot.top;
    if (isStreamUser() || document.body.classList.contains('osc-stream') || document.body.classList.contains('osc-limpo')) l = r = t = b = 0;
    const key = `${l}|${r}|${t}|${b}`;
    if (key === this._bounds) return;
    this._bounds = key;
    this.bounds = { l, r, t, b };
    const st = this.host.style;
    st.setProperty('--sh-l', `${Math.round(l)}px`);
    st.setProperty('--sh-r', `${Math.round(r)}px`);
    st.setProperty('--sh-t', `${Math.round(t)}px`);
    st.setProperty('--sh-b', `${Math.round(b)}px`);
    // as janelas do módulo ficam fora do palco: centram no mesmo espaço livre
    for (const [k, v] of Object.entries(this.bounds)) document.body.style.setProperty(`--osc-${k}`, `${Math.round(v)}px`);
  },

  /** Tudo do módulo fica duas camadas abaixo dos menus do Foundry, qualquer que seja o número deles. */
  sink() {
    const menus = parseInt(getComputedStyle(document.querySelector('#interface') ?? document.body).zIndex, 10);
    if (menus > 2) document.body.style.setProperty('--osc-camada', String(menus - 2));
  },

  /* ------------------------------------------------------------------ desenho */
  render() {
    const on = setting('enabled') !== false;
    const leque = lequeOn();
    applyLeque(this.host, on);
    if (leque) Leque.syncBars(this.current()?.id);
    this.measure();
    applyHud2Theme(this.host, on && !leque ? pset('hud2Theme') : null);
    const cur = on ? this.current() : null;
    this.host.dataset.mode = cur?.id ?? '';
    this.syncChat(cur?.id === 'combat');
    if (leque) this._clearZones();
    else {
      this._renderStrip(cur);
      this._renderGm(cur, on);
    }
    Leque.render();
    this._renderQueue();
  },

  /** No Leque a faixa e a barra do mestre são peças dele: as antigas saem da página. */
  _clearZones() {
    for (const [zone, box] of [[this.els.strip, this.els.strip], [this.els.gm, this.els.bar]]) {
      zone.hidden = true;
      box.innerHTML = '';
      box._h = '';
    }
  },

  _lequeView() {
    const cur = this.current();
    const gm = Leque.gmView();
    let view = null;
    try {
      view = cur?.m.leque?.() ?? null;
    } catch (err) {
      fail(`leque: ${cur?.id}`, err);
    }
    return { bounds: this.bounds, mode: cur?.id ?? null, view: checkView(view, { gm, stream: streamOn() }), gm };
  },

  /** Ferramentas do mestre no Leque: as mesmas da barra antiga, no lugar dos comandos do herói. */
  _tableItems(mode) {
    const fight = mode === 'combat';
    const map = mode === 'explore' || mode === 'dungeon';
    const add = { act: 'addheroes', label: 'HERÓIS', text: 'Adiciona os heróis ausentes.', button: 'ABRIR' };
    const forge = forgeOn() ? [{ act: 'openforge', label: 'FORJA', text: 'Escreva um monstro e receba a ficha pronta.', button: 'ABRIR' }] : [];
    const check = { act: 'gcheck', label: 'PEDIR TESTE' };
    const tune = { label: 'AJUSTES', subs: [
      { act: 'personal', label: 'APARÊNCIA', text: 'Estilo, textura, cores, tamanho e sons.', button: 'ABRIR' },
      { lq: 'mover', label: 'MOVER MENUS', text: 'Arraste cada peça da sua tela para onde quiser. A live acompanha.', button: 'ABRIR' },
      { act: 'retratos', label: 'RETRATOS NO OBS', text: 'Vida e status dos heróis para a live.', button: 'ABRIR' },
      { act: 'migration', label: 'TRAZER DADOS DA V2', text: 'Copia mapas, criaturas e ajustes feitos com o OtherSide Combat V2 neste mundo.', button: 'ABRIR' },
      { act: 'settings', label: 'CONFIGURAÇÕES', text: 'Todas as opções do módulo.', button: 'ABRIR' }] };
    if (fight) return [{ act: 'battlebg', label: 'CENÁRIO' }, { label: 'ADICIONAR', subs: [{ act: 'roster', label: 'CRIATURAS', text: 'Traz criaturas para esta cena.', button: 'ABRIR' }, add, ...forge] }, check, tune, { act: 'endcombat', label: 'ENCERRAR COMBATE', end: true }];
    return [
      { act: 'exploremap', label: map ? 'FECHAR MAPA' : 'ABRIR MAPA' },
      { act: 'addheroes', label: 'PREPARAR COMBATE' },
      ...(mode === 'interlude' ? [] : [{ act: 'interlude', label: 'DESCANSO' }]),
      { act: 'conversa', label: 'CONVERSA', title: 'Cena de roleplay com NPCs' },
      check, ...forge.map(({ act, label }) => ({ act, label })), tune,
      { act: 'endsession', label: 'FIM DA SESSÃO', end: true },
    ];
  },

  _renderStrip(cur) {
    const el = this.els.strip;
    let info = null;
    try {
      info = cur?.m.strip?.() ?? null;
    } catch (err) {
      fail(`casca: faixa ${cur?.id}`, err);
    }
    const gm = game.user.isGM && !streamOn();
    if (!info && !gm) {
      el.hidden = true;
      el.innerHTML = '';
      el._h = '';
      return;
    }
    // abas só para o mestre: mostram o modo e trocam quando a troca é um botão (mapa, interlúdio)
    const mapOn = !!canvas?.scene?.getFlag?.(MODULE_ID, 'explore')?.on;
    const ilOn = !!setting('interlude')?.on;
    const tabs = gm
      ? `<div class="osc-z1-tabs">
          <button type="button" class="osc-tab${cur?.id === 'explore' || cur?.id === 'dungeon' ? ' is-on' : ''}" data-act="exploremap" title="Liga ou desliga o mapa de região nesta cena">${mapOn ? 'EXPLORAÇÃO' : 'EXPLORAÇÃO ▸'}</button>
          <span class="osc-tab${cur?.id === 'combat' ? ' is-on' : ' is-state'}" title="Inicie o combate pelo menu do mestre ou pelo rastreador">COMBATE</span>
          <button type="button" class="osc-tab${cur?.id === 'interlude' ? ' is-on' : ''}" data-act="interlude" title="Abre ou fecha o Interlúdio">${ilOn ? 'INTERLÚDIO' : 'INTERLÚDIO ▸'}</button>
        </div>`
      : '';
    const label = info?.label ?? (cur ? MODES[cur.id] ?? '' : '');
    const experiment = this.host.dataset.hud2Theme;
    const newCombat = experiment && cur?.id === 'combat' && Number.isFinite(info?.round);
    const newExplore = experiment && cur?.id === 'explore' && typeof info?.scene === 'string';
    const status = newCombat ? combatRibbon(info) : newExplore ? explorationRibbon(info) : `<div class="osc-z1-label">${esc(label)}</div>`;
    const right = info?.right && !newExplore ? `<div class="osc-z1-right">${esc(info.right)}</div>` : '';
    this._battleTabs = this.host.dataset.horizon === '1' ? tabs : '';
    const html = `${this._battleTabs ? '' : tabs}${status}${right}`;
    el.hidden = false;
    if (el._h !== html) {
      el.innerHTML = html;
      el._h = html;
    }
  },

  /** Botão da casca. Os dados vão como data-* (nunca HTML de quem chama). */
  button(it, sec) {
    const data = ['act', 'x', 'il', 'v', 'id', 'cat', 'key']
      .filter((k) => it[k] !== undefined && it[k] !== null)
      .map((k) => ` data-${k}="${esc(String(it[k]))}"`)
      .join('');
    const cls = ['osc-sb', it.main ? 'is-main' : '', it.on ? 'is-on' : '', it.end ? 'is-end' : '', it.gmOnly ? 'is-gm' : ''].filter(Boolean).join(' ');
    void sec;
    const glyph = {
      battlebg: 'M3 4h18v16H3zM3 17l6-7 4 5 3-3 5 5M16 8h1',
      openforge: 'M3 4h18v4l-5 4H8L3 8zM10 12v5l-4 3h12l-4-3v-5',
      roster: 'M12 3v18M3 12h18',
      addheroes: 'M3 20v-2a6 6 0 0112 0v2M9 4a4 4 0 100 8 4 4 0 000-8M19 7v8M15 11h8',
      gcheck: 'M12 2l10 6v9l-10 5-10-5V8zM12 22v-9L2 8M12 13l10-5',
      personal: 'M3 21l2-6L17 3l4 4L9 19zM14 6l4 4',
      layout: 'M3 3h8v8H3zM15 3h6v18h-6zM3 15h8v6H3z',
      settings: 'M2 7h5m4 0h11M2 17h11m4 0h5M7 5h4v4H7zM13 15h4v4h-4z',
      start: 'M6 3l14 9-14 9z',
    }[it.act];
    const icon = glyph && ['azul','arcade'].includes(this.host.dataset.hud2Theme)
      ? `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${glyph}"/></svg>` : '';
    return `<button type="button" class="${cls}"${data}${it.toggle ? ` aria-pressed="${it.on === true}"` : ''}${it.title ? ` title="${esc(it.title)}"` : ''}>${icon}${esc(it.label)}</button>`;
  },

  _renderGm(cur, on) {
    const el = this.els.gm;
    const gm = on && game.user.isGM && !streamOn();
    el.hidden = !gm;
    if (!gm) {this.els.bar.replaceChildren();this.els.bar._h=null;return;}
    let sec = null;
    try {
      sec = cur?.m.gm?.() ?? null;
    } catch (err) {
      fail(`casca: barra ${cur?.id}`, err);
    }
    const horizon = this.host.dataset.horizon === '1';
    const collapsed = horizon ? (this._horizonFold ?? !sec?.items?.length) : !!this._collapsed;
    const items = sec?.items ?? [];
    const explore = this.host.dataset.hud2Theme && cur?.id === 'explore';
    const groups = explore ? travelToolbar(items).map((g) => `<section class="osc-h2-group"><h3>${esc(g.title)}</h3><div class="osc-h2-actions" data-group="${g.id}">${g.items.map((it) => this.button(it, cur.id)).join('')}</div></section>`).join('') : '';
    const modeHtml = sec ? `<div class="osc-z3-sec" data-sec="${esc(cur.id)}">${explore ? groups : items.map((it) => this.button(it, cur.id)).join('')}</div>` : '';
    const inCombat = cur?.id === 'combat';
    const compact = inCombat && ['arcade', 'azul'].includes(this.host.dataset.hud2Theme)
      && game.combat?.isTurnStarted && game.combat.combatant?.actor?.type === 'npc';
    const gear = this.gearOpen
      ? `<div class="osc-z3-sec osc-z3-gear">
          ${this.button({ act: 'personal', label: 'Aparência', title: 'Tema, cores, fontes e tamanho só na sua tela' })}
          ${inCombat && !horizon ? this.button({ act: 'layout', label: 'Posicionar HUD', title: 'Arrastar os blocos do combate (só na sua tela)' }) : ''}
          ${this.button({ act: 'migration', label: 'Trazer dados da V2' })}
          ${this.button({ act: 'settings', label: 'CONFIGURAÇÕES' })}
        </div>`
      : '';
    const html = `<div class="osc-z3-head"><span>${esc(sec?.title ?? 'MESA')}</span><span class="osc-seal">MESTRE</span><button type="button" class="osc-z3-fold" data-sh="fold" title="${collapsed ? 'Abrir' : 'Recolher'} a barra do mestre">${collapsed ? '▸' : '▾'}</button></div>
      ${collapsed ? '' : `${modeHtml}
      ${compact ? '<details class="osc-tools-fold"><summary>MESA</summary>' : '<div class="osc-z3-k">mesa</div>'}
      <div class="osc-z3-sec" data-sec="mesa">
        ${inCombat ? reactions(game.combat).map(it=>this.button(it)).join('') : ''}
        ${inCombat ? this.button({ act: 'battlebg', label: 'Cenário', title: 'Fundo de batalha desta cena' }) : ''}
        ${forgeOn()?this.button({act:'openforge',label:'Forja de Criaturas'}):''}
        ${inCombat?this.button({act:'roster',label:'Adicionar criaturas'}):''}
        ${this.button({ act: 'addheroes', label: inCombat ? 'Adicionar heróis' : 'Preparar encontro', title: inCombat ? 'Adiciona os heróis ausentes' : 'Escolha os heróis e as criaturas para a arena' })}
        ${inCombat ? '' : this.button({act:'endsession',label:'Fim da sessão',title:'Conferir ou retomar EXP sem acampar'})}
        ${inCombat ? '' : this.button({ act: 'conversa', label: 'Conversa com NPCs', title: 'Abre a cena de roleplay' })}
        ${this.button({ act: 'gcheck', label: 'Solicitar teste', title: 'Pedir um teste a todos os heróis' })}
        <button type="button" class="osc-sb${this.gearOpen ? ' is-on' : ''}" data-sh="gear">${this.gearOpen ? '⚙ AJUSTES ▾' : '⚙ AJUSTES ▸'}</button>
      </div>${gear}${horizon ? this._battleTabs : ''}${compact ? '</details>' : ''}`}`;
    const bar = this.els.bar;
    if (bar._h !== html) {
      const expanded = bar.querySelector('.osc-tools-fold')?.open;
      bar.innerHTML = html;
      if (expanded) bar.querySelector('.osc-tools-fold')?.setAttribute('open', '');
      bar._h = html;
    }
    el.dataset.collapsed = collapsed ? '1' : '0';
  },

  _own(what) {
    if (what === 'fold') {
      if (this.host.dataset.horizon === '1') this._horizonFold = this.els.gm.dataset.collapsed !== '1';
      else this._collapsed = !this._collapsed;
    }
    if (what === 'gear') this.gearOpen = !this.gearOpen;
    this.els.bar._h = null;
    this.refresh();
  },

  /**
   * Chat recolhido no combate (setting client chatCombat): recolhe ao entrar, abre de novo ao sair,
   * só se fomos nós que recolhemos. API da barra lateral do Foundry v13/v14 (expand/collapse).
   */
  syncChat(inCombat) {
    const sb = ui?.sidebar;
    if (!sb) return;
    const collapse = inCombat && setting('chatCombat') !== false && !streamOn();
    if (collapse === this._chatCombat) return;
    this._chatCombat = collapse;
    try {
      const expanded = sb.expanded ?? !sb._collapsed;
      if (collapse && expanded) {
        (sb.collapse ?? (() => sb.toggleExpanded?.(false))).call(sb);
        this._weCollapsed = true;
      } else if (!collapse && this._weCollapsed) {
        (sb.expand ?? (() => sb.toggleExpanded?.(true))).call(sb);
        this._weCollapsed = false;
      }
    } catch (err) {
      quiet('casca: chat', err);
    }
  },

  /** Lugar da barra do mestre onde o combate põe o painel da criatura da vez. */
  slot() {
    return this.els.slot;
  },

  /* ------------------------------------------------------------------ janela central com fila */
  /**
   * Uma janela central por vez. Cada parte chama isto ao desenhar a sua: a primeira que pediu fica visível,
   * as outras recebem data-queued="1" (escondidas) e entram na fila, na ordem em que chegaram.
   */
  center(key, el, open) {
    if (el) this.centers.set(key, el);
    else if (open) return;
    const i = this.queue.indexOf(key);
    if (open && i < 0) this.queue.push(key);
    if (!open && i >= 0) this.queue.splice(i, 1);
    this._renderQueue();
  },

  _renderQueue() {
    // Uma janela removida durante a troca de cena não pode bloquear o mapa.
    this.queue=this.queue.filter(key=>this.centers.get(key)?.isConnected);
    const first = this.queue[0];
    for (const [key, el] of this.centers) {
      if (!el.isConnected) continue;
      if (key === first || !this.queue.includes(key)) el.removeAttribute('data-queued');
      else el.dataset.queued = '1';
    }
    Mover.apply();
    const n = this.queue.length - 1;
    const b = this.els.badge;
    if (!b) return;
    b.hidden = n < 1;
    b.textContent = n > 0 ? `+${n} NA FILA` : '';
  },
};
