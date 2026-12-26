/**
 * Resultado da ação com APLICAR (reconstrução de 18/12/2026).
 * A mesa só lia o chat para ver o resultado e aplicar cura ou dano. Este painel mostra o resultado
 * da última ação em cima do grupo, com um botão por alvo que aperta o MESMO botão do FU no chat
 * (a regra continua toda no sistema). O chat pode ficar recolhido no combate.
 *
 * Quem vê: o mestre e quem fez a ação (autor da mensagem). Some sozinho depois de aplicado ou em 40 s.
 */
import { esc, setting, streamOn, visibleAction } from '../../util.mjs';
import * as FU from '../../fu.mjs';
import { fail } from '../../core/log.mjs';
import { Leque, lequeOn } from '../leque/hud.mjs';
import { Mover } from '../leque/mover.mjs';

const TTL = 40000;

export const Results = {
  root: null,
  cur: null, // { msgId, title, total, crit, fumble, rows:[{action, uuid, label, name, result, done}], t }
  _timer: 0,
  _dismissed: new Set(),

  init(parent) {
    const el = document.createElement('div');
    el.className = 'osc-ap';
    el.hidden = true;
    parent.appendChild(el);
    this.root = el;
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest?.('[data-res]');
      if (!b) return;
      ev.preventDefault();
      ev.stopPropagation();
      try {
        this._click(b, ev);
      } catch (err) {
        fail('resultado', err);
      }
    });
    // o FU liga os botões dele quando desenha a mensagem: lemos depois disso
    Hooks.on('renderChatMessageHTML', (msg) => setTimeout(() => this._read(msg), 0));
    Hooks.on('deleteCombat', () => this.close());
  },

  _mine(msg) {
    if (streamOn() || !visibleAction(msg)) return false;
    if (game.user.isGM) return true;
    return msg.author?.id === game.user.id || msg.user?.id === game.user.id;
  },

  _read(msg) {
    if (setting('enabled') === false || setting('resultPanel') === false) return;
    if (!msg?.id || !this._mine(msg)) return;
    if (Date.now() - (msg.timestamp ?? Date.now()) > 15000) return; // mensagens antigas redesenhadas
    if (this._dismissed.has(msg.id)) return;
    if (msg.timestamp && this.cur?.t > msg.timestamp && this.cur.msgId !== msg.id) return;
    const { rows, allMiss } = FU.chatTargetActions(msg.id);
    const check = msg.getFlag?.('projectfu', 'Check');
    if (allMiss || check?.fumble) return this.close();
    if (!rows.length) return;
    const itemUuid = msg.getFlag?.('projectfu', 'Item');
    const item = itemUuid ? fromUuidSync(itemUuid) : null;
    const who = msg.speaker?.alias ?? item?.parent?.name ?? '';
    const prev = this.cur?.msgId === msg.id ? this.cur : null;
    this.cur = {
      msgId: msg.id,
      title: [who, item?.name].filter(Boolean).join(' → ').toUpperCase() || 'RESULTADO',
      action: item?.name ?? '',
      total: Number.isFinite(Number(check?.result)) ? Number(check.result) : null,
      crit: !!check?.critical,
      fumble: !!check?.fumble,
      rows: rows.map((r) => ({ ...r, done: !!prev?.rows.find((p) => p.key === r.key)?.done })),
      t: msg.timestamp ?? Date.now(),
    };
    this.render();
  },

  _click(b, ev) {
    const c = streamOn()?null:this.cur;
    if (!c) return;
    if (b.dataset.res === 'close') return this.close();
    if (b.dataset.res === 'chat') {
      if (lequeOn()) Leque.showBars(true);
      ui.sidebar?.expand?.();
      ui.sidebar?.changeTab?.('chat', 'primary');
      return;
    }
    const i = Number(b.dataset.i);
    const r = c.rows[i];
    if (!r || r.done) return;
    // Uma nova rolagem pode ter alterado o alvo enquanto o painel estava aberto.
    const latest = FU.chatTargetActions(c.msgId);
    if (latest.allMiss || !latest.rows.some(row => row.key === r.key)) return this.close();
    const ok = FU.runChatTargetAction(c.msgId, r.key, ev);
    if (!ok) return ui.notifications?.warn('Otherside: não achei o botão no chat. Abra o chat e aplique por lá.');
    r.done = true;
    if (c.rows.every((x) => x.done)) return this.close();
    this.render();
  },

  close() {
    // O chat pode redesenhar a mesma mensagem ao abrir a barra lateral.
    if (this.cur?.msgId) {
      this._dismissed.add(this.cur.msgId);
      if (this._dismissed.size > 64) this._dismissed.delete(this._dismissed.values().next().value);
    }
    this.cur = null;
    this.render();
  },

  render() {
    const el = this.root;
    if (!el) return;
    clearTimeout(this._timer);
    const c = streamOn()?null:this.cur;
    if (!c) {
      const shown = !el.hidden;
      el.hidden = true;
      el.innerHTML = '';
      if (shown && lequeOn()) Leque._draw(); // a descrição da opção volta ao lugar
      return;
    }
    this._timer = setTimeout(() => this.close(), TTL);
    const head = c.crit ? 'CRÍTICO' : c.fumble ? 'FALHA CRÍTICA' : c.total != null ? `RESULTADO ${c.total}` : 'RESULTADO';
    const costs = [];
    const rows = c.rows
      .map((r, i) => {
        const res = r.result === 'hit' ? '<b class="is-hit">ACERTO</b>' : r.result === 'miss' ? '<b class="is-miss">ERROU</b>' : '';
        const btn = r.done
          ? '<span class="osc-ap-done">✓ ENVIADO</span>'
          : `<button type="button" class="osc-sb is-main" data-res="apply" data-i="${i}" title="${esc(String(r.tip ?? '').replace(/<br\s*\/?\s*>/gi, '\n'))}${r.action === 'applyDamage' ? ' · Shift: ignora resistências' : ''}">${esc(r.label)}</button>`;
        if (r.spend) {
          if (!r.done) costs.push(btn);
          return '';
        }
        return `<div class="osc-ap-row"><span class="osc-ap-name">${esc(r.name.toUpperCase())}</span>${res}${btn}</div>`;
      })
      .join('');
    el.hidden = false;
    if (lequeOn()) {
      // quem agiu já está em cena: aqui só o golpe, o total e o que falta aplicar
      const name = c.action || c.title.split(' → ').pop();
      el.innerHTML = `<div class="osc-ap-head"><b class="osc-ap-title">${esc(name)}</b><b class="osc-ap-total">${c.total ?? ''}</b></div>${c.crit ? '<p class="osc-ap-crit">Crítico</p>' : ''}
        <div class="osc-ap-rows">${rows}</div>
        <div class="osc-ap-foot">${costs.join('')}<button type="button" class="osc-ap-link" data-res="chat">Ver no chat</button><button type="button" class="osc-ap-link" data-res="close">Fechar</button></div>`;
      Mover.apply();
      Leque._draw();
      return;
    }
    el.innerHTML = `<div class="osc-ap-head"><span class="osc-ap-title" title="${esc(c.title)}">${esc(c.title)}</span><span class="osc-ap-tag${c.crit ? ' is-crit' : c.fumble ? ' is-fumble' : ''}">${esc(head)}</span></div>
      <div class="osc-ap-rows">${rows}</div>
      <div class="osc-ap-foot">${costs.join('')}<button type="button" class="osc-sb" data-res="chat">VER NO CHAT</button><button type="button" class="osc-sb" data-res="close">FECHAR</button></div>`;
  },
};
