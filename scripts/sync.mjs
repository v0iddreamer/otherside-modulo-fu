/**
 * Espectador ao vivo: quem está comandando o turno conta para os outros o que está escolhendo
 * (menu aberto, item sob o mouse, alvos marcados). Os outros desenham isso sem poder clicar.
 * Usa o socket do próprio módulo (module.json: "socket": true). Mensagens pequenas, só quando muda.
 */
import { turnKey } from './state/combat.mjs';
import { Bus } from './core/bus.mjs';

let onRemote = null;
let lastSent = '';
let timer = 0;
let pending = null;
let scope = null;

export const Sync = {
  /** estado recebido do comandante: { cid, cat, label, item, picking, targets[], at } */
  remote: null,

  init(onChange) {
    onRemote = onChange;
    Bus.on('focus', (msg) => {
      if (!msg.turn || msg.turn !== turnKey(game.combat) || msg.cid !== game.combat?.combatant?.id ||
          !Array.isArray(msg.targets)) return;
      // A atualização do documento pode preceder o próximo desenho da HUD.
      Sync.reset(msg.turn);
      Sync.remote = { ...msg, at: Date.now() };
      onRemote?.();
    });
  },

  /** Envia o estado (com intervalo mínimo de 120 ms e só quando muda). */
  send(state) {
    if (!scope) return;
    pending = { ...state, turn: scope };
    if (!timer && JSON.stringify(pending) === lastSent) return;
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      const s = pending;
      pending = null;
      const j = JSON.stringify(s);
      if (j === lastSent) return;
      lastSent = j;
      Bus.emit('focus', s);
    }, 120);
  },

  /** Esquece o estado remoto quando o turno muda. */
  reset(turn) {
    if (turn === scope) return;
    clearTimeout(timer);
    timer = 0;
    pending = null;
    lastSent = '';
    Sync.remote = null;
    scope = turn;
  },
};
