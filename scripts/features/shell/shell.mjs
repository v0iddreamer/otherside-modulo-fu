/**
 * Casca da tela: sabe qual modo está valendo (combate, viagem, masmorra, descanso, conversa) e o que o Leque
 * desenha para ele, mede onde a interface do Foundry está (variáveis --sh-l, --sh-r, --sh-t, --sh-b no #osc-root)
 * e guarda a fila da janela central (classe .osc-z4 + Shell.center()): uma por vez, as outras esperam.
 * Cada modo se registra com Shell.register(). Regras em docs/ARQUITETURA.md.
 */
import { MODULE_ID, setting, streamOn, isStreamUser, forgeOn } from '../../util.mjs';
import { quiet, fail } from '../../core/log.mjs';
import { hasVillain } from '../combat/villains.mjs';
import { Leque } from '../leque/hud.mjs';
import { Mover } from '../leque/mover.mjs';
import { applyLeque } from '../leque/layout.mjs';
import { checkView } from '../leque/check.mjs';
import { initiativeView } from '../leque/initiative.mjs';

export const Shell = {
  root: null,
  els: {},
  /** leque(): o que este modo mostra (features/leque/hud.mjs). */
  /** @type {Map<string, {priority:number, active:()=>boolean, leque?:()=>object, onClick?:(ev:Event)=>unknown}>} */
  modes: new Map(),
  queue: [],
  centers: new Map(),
  _raf: 0,
  _bounds: '',
  bounds: { l: 0, r: 0, t: 0, b: 0 },

  init(parent) {
    const root = document.createElement('div');
    root.className = 'osc-shell';
    root.innerHTML = '<div class="osc-qbadge" hidden></div>';
    parent.appendChild(root);
    this.root = root;
    this.host = parent;
    this.els = { badge: root.querySelector('.osc-qbadge') };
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
    applyLeque(this.host, on);
    if (on) Leque.syncBars(this.current()?.id);
    this.measure();
    const cur = on ? this.current() : null;
    this.host.dataset.mode = cur?.id ?? '';
    this.syncChat(cur?.id === 'combat');
    Leque.render();
    this._renderQueue();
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
    const role = { gm, stream: streamOn() };
    return { bounds: this.bounds, mode: cur?.id ?? null, view: checkView(initiativeView(view, role), role), gm };
  },

  /** Ferramentas do mestre, no lugar dos comandos do herói. */
  _tableItems(mode) {
    const fight = mode === 'combat';
    const map = mode === 'explore' || mode === 'dungeon';
    const add = { act: 'addheroes', label: 'HERÓIS', text: 'Adiciona os heróis ausentes.', button: 'ABRIR' };
    const forge = forgeOn() ? [{ act: 'openforge', label: 'FORJA', text: 'Escreva um monstro e receba a ficha pronta.', button: 'ABRIR' }] : [];
    const check = { act: 'gcheck', label: 'PEDIR TESTE' };
    const villain = { act: 'vilao', label: 'VILÃO EM CENA', title: 'Cada herói recebe 1 Ponto de Fabula' };
    const look = { act: 'personal', label: 'APARÊNCIA', text: 'Estilo, textura, cores, tamanho e sons.', button: 'ABRIR' };
    const tune = { label: 'AJUSTES', subs: [
      look,
      { lq: 'mover', label: 'MOVER MENUS', text: 'Arraste cada peça da sua tela para onde quiser. A live acompanha.', button: 'ABRIR' },
      { act: 'retratos', label: 'RETRATOS NO OBS', text: 'Vida e status dos heróis para a live.', button: 'ABRIR' },
      { act: 'migration', label: 'TRAZER DADOS DA V2', text: 'Copia mapas, criaturas e ajustes feitos com o OtherSide Combat V2 neste mundo.', button: 'ABRIR' },
      { act: 'diagnose', label: 'DIAGNÓSTICO', text: 'Confere se o Foundry, o Fabula Ultima e os outros módulos estão como o OtherSide precisa. Só lê, não muda nada.', button: 'ABRIR' },
      { act: 'settings', label: 'CONFIGURAÇÕES', text: 'Todas as opções do módulo.', button: 'ABRIR' }] };
    if (fight) return [{ act: 'battlebg', label: 'CENÁRIO' }, { label: 'ADICIONAR', subs: [{ act: 'roster', label: 'CRIATURAS', text: 'Traz criaturas para esta cena.', button: 'ABRIR' }, add, ...forge] }, check, ...(hasVillain() ? [{ act: 'viloes', label: 'VILÕES', title: 'Fuga e escalonamento' }] : []), { act: 'ini', key: 'begin', label: 'NOVA INICIATIVA', title: 'Um vilão mudou de fase: a rodada acaba e o grupo testa a Iniciativa de novo' }, tune, { act: 'endcombat', label: 'ENCERRAR COMBATE', end: true }];
    // na conversa, só o que aparece por cima dela
    if (mode === 'conversa') return [{ act: look.act, label: look.label }, { act: 'addheroes', label: 'PREPARAR COMBATE' }, check, villain, { ...tune, subs: tune.subs.filter((x) => x !== look) }, { act: 'endsession', label: 'FIM DA SESSÃO', end: true }];
    return [
      { act: 'exploremap', label: map ? 'FECHAR MAPA' : 'ABRIR MAPA' },
      { act: 'addheroes', label: 'PREPARAR COMBATE' },
      ...(mode === 'interlude' ? [] : [{ act: 'interlude', label: 'DESCANSO' }]),
      { act: 'conversa', label: 'CONVERSA', title: 'Cena de roleplay com NPCs' },
      check, villain, ...forge.map(({ act, label }) => ({ act, label })), tune,
      { act: 'endsession', label: 'FIM DA SESSÃO', end: true },
    ];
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
