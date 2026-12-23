/**
 * Usuário da transmissão (0.20.0). O mestre escolhe qual login é o do OBS; quando ele entra:
 * modo transmissão liga sozinho, janelas que abrirem nessa tela fecham, o cursor e os cursores
 * dos outros somem, o volume vem da opção do mestre e (se ligada) a câmera segue a ação.
 */
import { setting, isStreamUser, visibleAction } from './util.mjs';
import * as FU from './fu.mjs';
import { Bus, isActiveGM } from './core/bus.mjs';
import { quiet } from './core/log.mjs';

export function initBroadcast() {
  // 📡 na lista de jogadores (todos veem quem é a transmissão e se está conectada)
  for (const h of ['renderPlayers', 'renderPlayerList']) Hooks.on(h, () => setTimeout(markPlayers, 0));
  Hooks.on('userConnected', () => setTimeout(markPlayers, 50));
  markPlayers();
  if (game.user.isGM) initGmView();
  if (!isStreamUser()) return;
  // o cursor da transmissão não aparece no mapa dos outros
  try {
    const orig = game.user.broadcastActivity?.bind(game.user);
    if (orig) {
      game.user.broadcastActivity = (data = {}, ...rest) => {
        if (data && 'cursor' in data) data = { ...data, cursor: null };
        return orig(data, ...rest);
      };
    }
  } catch (err) {
    quiet('broadcast', err);
  }
  initFollowGm();

  document.body.classList.add('osc-stream-user');
  // janelas abertas nesta tela fecham sozinhas (fichas, diálogos, chat destacado…)
  const shut = (app) => {
    try {
      if (!isStreamUser()) return;
      // só janelas soltas (fichas, diálogos, pop-outs); barra lateral, chat e lista de jogadores ficam
      const windowed = app?.hasFrame === true || (app?.hasFrame === undefined && app?.options?.popOut === true);
      if (!windowed) return;
      setTimeout(() => app?.close?.({ animate: false }), 0);
    } catch (err) {
      quiet('broadcast', err);
    }
  };
  Hooks.on('renderApplicationV2', shut);
  Hooks.on('renderApplication', shut);
  // 0.21.1: o Foundry abre a Configuração do Usuário no login de quem não tem personagem (antes deste módulo
  // ficar pronto). Varre as janelas já abertas agora e mais duas vezes logo depois.
  const sweep = () => {
    try {
      const apps = [...(foundry.applications?.instances?.values?.() ?? []), ...Object.values(ui.windows ?? {})];
      for (const app of apps) if (app?.rendered !== false) shut(app);
    } catch (err) {
      quiet('broadcast', err);
    }
  };
  sweep();
  setTimeout(sweep, 800);
  setTimeout(sweep, 2500);
  // cursores dos outros e réguas somem
  const hidePointers = () => {
    try {
      const c = canvas?.controls;
      if (c?.cursors) c.cursors.visible = false;
      if (c?.rulers) c.rulers.visible = false;
    } catch (err) {
      quiet('broadcast', err);
    }
  };
  Hooks.on('canvasReady', hidePointers);
  hidePointers();
  initCamera();
}

export function markPlayers() {
  const id = setting('streamUser');
  for (const li of document.querySelectorAll('#players [data-user-id]')) {
    li.querySelector('.osc-live')?.remove();
    if (!id || li.dataset.userId !== id) continue;
    const u = game.users.get(id);
    const tag = document.createElement('span');
    tag.className = `osc-live${u?.active ? ' is-on' : ''}`;
    tag.textContent = u?.active ? '📡 AO VIVO' : '📡 desconectada';
    tag.title = 'Usuário da transmissão (Otherside)';
    li.appendChild(tag);
  }
}

/* ---------------- câmera ---------------- */

let lastPan = 0;
let pendingPan;
function cancelPan() {
  clearTimeout(pendingPan);
  lastPan = 0;
}

function pan(points) {
  if (setting('streamView') !== 'auto' || !canvas?.ready || !points.length) return;
  const x = points.reduce((a, p) => a + p.x, 0) / points.length;
  const y = points.reduce((a, p) => a + p.y, 0) / points.length;
  const now = Date.now();
  // não fica pulando: no máximo um movimento a cada 1,2 s
  const wait = Math.max(0, 1200 - (now - lastPan));
  const scene = canvas.scene?.id;
  clearTimeout(pendingPan);
  pendingPan = setTimeout(() => {
    if (!isStreamUser() || !canvas.ready || canvas.scene?.id !== scene || setting('streamView') !== 'auto') return;
    lastPan = Date.now();
    canvas.animatePan?.({ x, y, duration: 700 });
  }, wait);
}

const centerOf = (tok) => {
  const t = tok?.object ?? tok;
  if (!t?.center) return null;
  return { x: t.center.x, y: t.center.y };
};

function tokenOf(actor, combatant = null) {
  const t = combatant?.token?.object ?? actor?.getActiveTokens?.()[0] ?? null;
  return t && t.document?.parent?.id === canvas?.scene?.id ? t : null;
}

function initCamera() {
  Hooks.on('canvasTearDown', cancelPan);
  Hooks.on('updateCombat', (combat, changes) => {
    const id = foundry.utils.getProperty(changes, 'system.activeCombatant') ?? (changes?.turn !== undefined ? combat.combatant?.id : null);
    if (changes?.round === 1) {
      // começo do combate: enquadra os inimigos
      const pts = FU.foesOf(combat).map((c) => centerOf(tokenOf(c.actor, c))).filter(Boolean);
      return pan(pts);
    }
    if (!id) return;
    const c = combat.combatants.get(id);
    if (!c?.actor || FU.isHero(c)) return; // herói sem token: a ação acontece na HUD
    const p = centerOf(tokenOf(c.actor, c));
    if (p) pan([p]);
  });
  Hooks.on('createChatMessage', (msg) => {
    if (!visibleAction(msg) || setting('streamView') !== 'auto') return;
    try {
      const check = msg.getFlag?.('projectfu', 'Check');
      const list = check?.additionalData?.targets;
      if (!Array.isArray(list) || !list.length) return;
      const pts = [];
      const src = check.actorUuid ? fromUuidSync(check.actorUuid) : null;
      const sp = centerOf(tokenOf(src?.actor ?? src));
      if (sp) pts.push(sp);
      for (const t of list) {
        const a = t?.uuid ? fromUuidSync(t.uuid) : null;
        const p = centerOf(tokenOf(a?.actor ?? a));
        if (p) pts.push(p);
      }
      if (pts.length) pan(pts);
    } catch (err) {
      quiet('broadcast', err);
    }
  });
}

/* ---------------- seguir a visão do mestre (0.20.2) ---------------- */

/** Pedaço do mapa que o mestre vê: centro e largura em coordenadas do mundo (sem a barra lateral). */
function gmView() {
  if (!canvas?.ready) return null;
  const vw = window.innerWidth;
  const side = document.querySelector('#sidebar')?.getBoundingClientRect();
  const ctl = document.querySelector('#scene-controls')?.getBoundingClientRect();
  const left = ctl && ctl.left < vw * 0.3 ? ctl.right : 0;
  const right = side && side.left > vw * 0.4 ? side.left : vw;
  const view = canvas.app.view.getBoundingClientRect();
  const sc = canvas.stage.scale.x || 1;
  const p = canvas.stage.worldTransform.applyInverse({ x: (left + right) / 2 - view.left, y: window.innerHeight / 2 - view.top });
  return { t: 'view', scene: canvas.scene?.id, x: Math.round(p.x), y: Math.round(p.y), w: Math.round((right - left) / sc) };
}

function initGmView() {
  let timer = 0;
  let last = '';
  const send = (force = false) => {
    if (timer && !force) return;
    timer = setTimeout(() => {
      timer = 0;
      const id = setting('streamUser');
      if (!id || !game.users.get(id)?.active || setting('streamView') !== 'gm') return;
      // com dois mestres conectados, só o mestre responsável (activeGM) manda
      if (!isActiveGM()) return;
      const v = gmView();
      if (!v) return;
      const j = JSON.stringify(v);
      if (j === last && !force) return;
      last = j;
      Bus.emit('view', v);
    }, force ? 0 : 180);
  };
  Hooks.on('canvasPan', () => send());
  Hooks.on('canvasReady', () => setTimeout(() => send(true), 300));
  Hooks.on('collapseSidebar', () => send());
  window.addEventListener('resize', () => send());
  Bus.on('view?', () => {
    last = '';
    send(true);
  });
}

function initFollowGm() {
  const apply = (m) => {
    if (setting('streamView') !== 'gm' || !canvas?.ready || m.scene !== canvas.scene?.id || !(m.w > 0)) return;
    const min = CONFIG.Canvas?.minZoom ?? 0.1;
    const max = CONFIG.Canvas?.maxZoom ?? 3;
    const scale = Math.max(min, Math.min(max, window.innerWidth / m.w));
    canvas.animatePan?.({ x: m.x, y: m.y, scale, duration: 300 });
  };
  Bus.on('view', apply);
  const ask = () => Bus.emit('view?');
  Hooks.on('canvasReady', () => setTimeout(ask, 500));
  setTimeout(ask, 800);
}
