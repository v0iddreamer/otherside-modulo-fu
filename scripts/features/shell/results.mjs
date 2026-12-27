/**
 * Resultado da ação com APLICAR (reconstrução de 18/12/2026).
 * A mesa só lia o chat para ver o resultado e aplicar cura ou dano. Este painel mostra o resultado
 * da última ação em cima do grupo, com um botão por alvo que aperta o MESMO botão do FU no chat
 * (a regra continua toda no sistema). O chat pode ficar recolhido no combate.
 *
 * Quem vê: o mestre e quem fez a ação (autor da mensagem). Some sozinho depois de aplicado ou em 40 s.
 * Quem tem o poder Proteger vê o golpe que ameaça um aliado, só com o botão PROTEGER.
 * No crítico e na falha crítica, quem tem direito escolhe aqui a oportunidade; ela não some até ser gasta ou fechada.
 * O custo da ação é uma linha para quem controla a ficha, e continua aqui quando o golpe erra (spend.mjs).
 * Condição e efeito do golpe esperam o dano: o botão deles só abre depois.
 */
import { MODULE_ID, esc, setting, streamOn, visibleAction } from '../../util.mjs';
import * as FU from '../../fu.mjs';
import { protectable, askProtect } from '../combat/protect.mjs';
import { damageDone, landed } from '../combat/hits.mjs';
import { OWN, answers, askSpend as spendOpportunity, chance, panelHtml, spentOn } from '../combat/opportunity.mjs';
import { applyText, groups, receivers, textEffects } from '../combat/chat-effects.mjs';
import { pay, payHtml, payerOf, settleCost } from '../combat/spend.mjs';
import { fail } from '../../core/log.mjs';
import { Leque } from '../leque/hud.mjs';
import { Mover } from '../leque/mover.mjs';

const TTL = 40000;

/** Dano antes do efeito, alvo por alvo, na ordem do chat. */
function ordered(rows) {
  const spots = [...new Set(rows.map((r) => `${r.uuid ?? ''}#${r.n}`))];
  const place = (r) => spots.indexOf(`${r.uuid ?? ''}#${r.n}`) * 2 + (r.action === 'applyDamage' ? 0 : 1);
  return [...rows].sort((a, b) => place(a) - place(b));
}
/** O dano deste alvo que ainda falta aplicar. */
const waits = (rows, r) => r.action === 'applyEffect' && rows.some((d) => d.action === 'applyDamage' && d.uuid === r.uuid && d.n === r.n && !d.done);
/** Dano aplicado pelo chat ou em outro computador também conta como feito. */
function settle(rows, msgId) {
  for (const [uuid, times] of damageDone(msgId)) {
    const mine = rows.filter((r) => r.action === 'applyDamage' && r.uuid === uuid);
    for (let left = times - mine.filter((r) => r.done).length; left > 0; left--) {
      const next = mine.find((r) => !r.done);
      if (next) next.done = true;
    }
  }
  return rows;
}

export const Results = {
  root: null,
  cur: null, // { msgId, title, total, crit, fumble, rows:[{action, uuid, n, label, name, result, done}], protect:[{index, uuid, name, by}], opp, t }
  _timer: 0,
  _again: '', // mensagem com alvo trocado por Proteger
  _dismissed: new Set(),
  _wait: [], // avisos de regra que chegaram com um resultado ainda por aplicar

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
    el.addEventListener('input', (ev) => {
      if (ev.target.dataset?.pay && this.cur?.pay) this.cur.pay.amount = ev.target.value;
      const key = ev.target.dataset?.opp;
      if (key && this.cur?.opp) this.cur.opp.ui.vals[key] = ev.target.value;
    });
    // nome de Laço novo: a lista de emoções e o botão USAR dependem dele
    el.addEventListener('change', (ev) => ev.target.dataset?.opp && this.render());
    // o FU liga os botões dele quando desenha a mensagem: lemos depois disso
    Hooks.on('renderChatMessageHTML', (msg) => setTimeout(() => this._read(msg), 0));
    Hooks.on('createChatMessage', (msg) => {
      if (this.cur && settleCost(this.cur.rows, msg)) return this._next();
      const hit = this.cur && landed(msg);
      if (hit && hit.msg.id === this.cur?.msgId) this._read(hit.msg);
    });
    // alguém tomou o lugar do alvo: o painel volta com o alvo novo, mesmo já fechado
    Hooks.on('updateChatMessage', (msg, change) => {
      if (change.flags?.[MODULE_ID]?.opportunity && this.cur?.msgId === msg.id) return void setTimeout(() => this._read(msg), 0);
      if (!change.flags?.[MODULE_ID]?.protectedBy) return;
      this._dismissed.delete(msg.id);
      this._again = msg.id;
      setTimeout(() => this._read(msg), 150);
    });
    Hooks.on('deleteCombat', () => {
      this._wait = [];
      this.close();
    });
  },

  /** Usado por opportunity.mjs: abrir pelo botão do chat e devolver a escolha recusada. */
  opportunity: {
    open(msg) {
      Results._dismissed.delete(msg.id);
      Results._read(msg, true);
      if (!Results.cur?.opp) return;
      Results.cur.opp.ui.open = true;
      Results.render();
    },
    refused(msgId) {
      if (Results.cur?.msgId !== msgId || !Results.cur.opp) return;
      Results.cur.opp.ui.sent = false;
      Results.render();
    },
  },

  _mine(msg) {
    if (game.user.isGM) return true;
    return msg.author?.id === game.user.id || msg.user?.id === game.user.id;
  },

  /** Linhas da mensagem: os botões do FU e, depois, os efeitos que ele deixa só no texto. */
  _rows(msg) {
    const { rows: all, allMiss } = FU.chatTargetActions(msg.id);
    const rows = all.filter((r) => !r.spend || fromUuidSync(r.payer ?? '')?.isOwner);
    const main = msg.getFlag?.('projectfu', 'Item') ?? null;
    const crit = !!msg.getFlag?.('projectfu', 'Check')?.critical;
    // gasta com outra coisa, a oportunidade do feitiço não vale mais
    const gone = spentOn(msg) && spentOn(msg) !== OWN;
    const extra = allMiss ? [] : textEffects(FU.chatNodes(msg.id), rows, { main, crit }).filter((r) => !(r.chance && gone));
    return { rows: [...rows, ...extra], allMiss };
  },

  _read(msg, late = false) {
    if (setting('enabled') === false || setting('resultPanel') === false) return;
    if (!msg?.id || streamOn() || !visibleAction(msg)) return;
    const open = late || this.cur?.msgId === msg.id || this._again === msg.id;
    if (!open && Date.now() - (msg.timestamp ?? Date.now()) > 15000) return; // mensagens antigas redesenhadas
    if (this._dismissed.has(msg.id)) return;
    if (!late && msg.timestamp && this.cur?.t > msg.timestamp && this.cur.msgId !== msg.id) return;
    const mine = this._mine(msg);
    const found = mine ? this._rows(msg) : { rows: [], allMiss: false };
    const check = msg.getFlag?.('projectfu', 'Check');
    const opp = chance(msg);
    const none = found.allMiss || check?.fumble;
    // errou, mas o custo foi gasto do mesmo jeito
    const rows = none ? found.rows.filter((r) => r.spend) : found.rows;
    if (none && !opp && !rows.length) return open || mine ? this.close() : undefined;
    const protect = protectable(msg);
    if (!rows.length && !protect.length && !opp) return open ? this.close() : undefined;
    // aviso de uma regra (Absorver PM, Muralha) não tira da tela o dano que ainda falta aplicar
    if (!check && this.cur && this.cur.msgId !== msg.id && this.cur.rows.some((r) => !r.done && !r.link)) {
      if (!this._wait.includes(msg.id)) this._wait.push(msg.id);
      return;
    }
    const itemUuid = msg.getFlag?.('projectfu', 'Item');
    const item = itemUuid ? fromUuidSync(itemUuid) : null;
    const who = msg.speaker?.alias ?? item?.parent?.name ?? '';
    const prev = this.cur?.msgId === msg.id ? this.cur : null;
    // outro resultado tomou o lugar: a oportunidade ainda não gasta volta depois dele
    if (this.cur?.opp && !prev && !this._wait.includes(this.cur.msgId)) this._wait.push(this.cur.msgId);
    this.cur = {
      msgId: msg.id,
      title: [who, item?.name].filter(Boolean).join(' → ').toUpperCase() || 'RESULTADO',
      action: item?.name ?? '',
      total: Number.isFinite(Number(check?.result)) ? Number(check.result) : null,
      crit: !!check?.critical,
      fumble: !!check?.fumble,
      rows: settle(ordered(rows).map((r) => {
        const old = prev?.rows.find((p) => p.key === r.key);
        return { ...r, done: !!old?.done, open: !!old?.open, sent: old?.sent ?? [] };
      }), msg.id),
      protect,
      opp: opp && { ...opp, ui: prev?.opp?.ui ?? { open: false, id: '', vals: {}, sent: false } },
      payer: mine && !rows.some((r) => r.spend) ? payerOf(msg, item) : null,
      pay: prev?.pay ?? { open: false, amount: 10, sent: [] },
      item,
      actor: item?.actor?.uuid ?? ChatMessage.getSpeakerActor?.(msg.speaker)?.uuid ?? null,
      targets: (check?.additionalData?.targets ?? []).map((t) => t.uuid),
      t: msg.timestamp ?? Date.now(),
    };
    if (!opp && rows.length && this.cur.rows.every((r) => r.done)) return this.close();
    this.render();
  },

  _click(b, ev) {
    const c = streamOn()?null:this.cur;
    if (!c) return;
    if (b.dataset.res === 'close') return this.close();
    if (b.dataset.res === 'chat') {
      Leque.showBars(true);
      ui.sidebar?.expand?.();
      ui.sidebar?.changeTab?.('chat', 'primary');
      return;
    }
    if (b.dataset.res.startsWith('opp')) return this._opportunity(c, b);
    if (b.dataset.res === 'pay') {
      c.pay.open = !c.pay.open;
      return this.render();
    }
    if (b.dataset.res === 'pay-go') return this._pay(c, b.dataset.k);
    const i = Number(b.dataset.i);
    if (b.dataset.res === 'protect') {
      const spot = c.protect.find((p) => p.index === i);
      // um clique só: a resposta redesenha o painel
      c.protect = [];
      this.render();
      if (spot) askProtect(c.msgId, spot, b.dataset.by);
      return;
    }
    const r = c.rows[i];
    if (!r || r.done || waits(c.rows, r)) return;
    if (r.pick && b.dataset.res === 'apply') {
      r.open = !r.open;
      return this.render();
    }
    // Uma nova rolagem pode ter alterado o alvo enquanto o painel estava aberto.
    const latest = r.link ? { rows: [r] } : FU.chatTargetActions(c.msgId);
    if ((latest.allMiss && !r.spend) || !latest.rows.some(row => row.key === r.key)) return this.close();
    if (r.pick) return this._give(c, r, b.dataset.to.split(' '), ev);
    const ok = FU.runChatTargetAction(c.msgId, r.key, ev);
    if (!ok) return ui.notifications?.warn('Otherside: não achei o botão no chat. Abra o chat e aplique por lá.');
    r.done = true;
    // depois do dano, já não dá para tomar o lugar deste alvo
    if (r.action === 'applyDamage') c.protect = c.protect?.filter((p) => r.uuid && p.uuid !== r.uuid);
    this._next();
  },

  /** Fecha quando não falta nada; senão, redesenha. */
  _next() {
    if (!this.cur.opp && this.cur.rows.every((x) => x.done)) return this.close();
    this.render();
  },

  async _pay(c, kind) {
    if (c.pay.busy) return; // um clique só
    c.pay.busy = true;
    try {
      const spent = await pay(c.payer, kind, c.pay.amount, c.item);
      if (spent) Object.assign(c.pay, { open: false, sent: [...c.pay.sent, spent] });
    } catch (err) {
      fail('gastar recurso', err);
    } finally {
      c.pay.busy = false;
    }
    if (this.cur?.msgId === c.msgId) this.render();
  },

  _opportunity({ msgId, opp }, { dataset: { res, k, v } }) {
    if (!opp || opp.ui.sent) return;
    const { ui: state } = opp;
    if (res === 'opp') state.open = !state.open;
    if (res === 'opp-id') Object.assign(state, { id: v, vals: {} });
    if (res === 'opp-set') state.vals = { ...answers(opp, state.id, state.vals), [k]: v };
    if (res === 'opp-go') state.sent = spendOpportunity(msgId, state.id, answers(opp, state.id, state.vals));
    this.render();
  },

  _receivers(c, r) {
    return receivers(r, { actor: c.actor ? fromUuidSync(c.actor) : null, targets: c.targets ?? [] });
  },

  /** Aplica em quem foi escolhido. A linha continua aberta: o mesmo efeito pode valer para mais gente. */
  _give(c, r, uuids, ev) {
    // o botão de condição do FU liga e desliga: quem já tem fica como está
    const has = (a) => r.status && a.statuses?.has?.(r.status);
    const actors = uuids.filter((u) => !r.sent.includes(u)).map((u) => fromUuidSync(u)).filter((a) => a && !has(a));
    r.sent = [...new Set([...r.sent, ...uuids])];
    if (r.chance && c.opp && !c.opp.ui.sent) c.opp.ui.sent = spendOpportunity(c.msgId, OWN);
    if (r.link) applyText(c.msgId, FU.chatNodes(c.msgId), r.key, actors, { shift: ev.shiftKey }).catch((err) => fail('efeito do texto', err));
    else for (const a of actors) FU.runChatTargetAction(c.msgId, r.key, ev, a.uuid);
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
    const next = game.messages?.get?.(this._wait.shift());
    if (next) this._read(next, true);
  },

  _choices(c, r, i) {
    const list = this._receivers(c, r);
    const chip = (uuids, label, off) => `<button type="button" class="osc-sb" data-res="give" data-i="${i}" data-to="${esc(uuids.join(' '))}"${off ? ' disabled' : ''}>${off ? '✓ ' : ''}${esc(label)}</button>`;
    const sent = (u) => r.sent.includes(u);
    const names = list.map((t) => chip([t.uuid], t.name, sent(t.uuid)));
    const sets = groups(list).map((g) => chip(g.uuids, g.label, g.uuids.every(sent)));
    return `<div class="osc-ap-pick">${r.note ? `<p>${esc(r.note)}</p>` : ''}<div>${names.join('') || '<p>Nenhuma ficha que você controla. Peça ao mestre.</p>'}</div>${sets.length ? `<div>${sets.join('')}</div>` : ''}</div>`;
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
      if (shown) Leque._draw(); // a descrição da opção volta ao lugar
      return;
    }
    if (!c.opp) this._timer = setTimeout(() => this.close(), TTL);
    const verdict = (result) => (result === 'hit' ? '<b class="is-hit">ACERTO</b>' : result === 'miss' ? '<b class="is-miss">ERROU</b>' : '');
    const shields = (p) => p.by.map((g) => `<button type="button" class="osc-sb" data-res="protect" data-i="${p.index}" data-by="${esc(g.uuid)}" title="${esc(`${g.name} toma o lugar de ${p.name}. O ataque passa a valer contra a defesa de ${g.name}.`)}">PROTEGER${game.user.isGM || p.by.length > 1 ? `: ${esc(g.name.toUpperCase())}` : ''}</button>`).join('');
    const shown = new Set();
    const rows = c.rows
      .map((r, i) => {
        const spot = r.done ? null : c.protect?.find((p) => p.uuid === r.uuid && !shown.has(p.index));
        if (spot) shown.add(spot.index);
        const btn = r.done
          ? '<span class="osc-ap-done">✓ ENVIADO</span>'
          : waits(c.rows, r)
          ? `<span class="osc-ap-wait" title="O efeito entra depois do dano, em quem o recebeu">${esc(r.label)}: APÓS O DANO</span>`
          : `<button type="button" class="osc-sb is-main" data-res="apply" data-i="${i}" ${r.pick ? `aria-expanded="${!!r.open}" ` : ''}title="${esc(String(r.tip ?? '').replace(/<br\s*\/?\s*>/gi, '\n'))}${r.action === 'applyDamage' ? ' · Shift: ignora resistências' : ''}">${esc(r.label)}</button>`;
        const name = r.pick && !r.name ? 'QUEM RECEBE?' : r.name.toUpperCase();
        return `<div class="osc-ap-row"><span class="osc-ap-name">${esc(name)}</span>${verdict(r.result)}${btn}</div>${r.pick && r.open ? this._choices(c, r, i) : ''}${spot ? `<div class="osc-ap-row"><span class="osc-ap-name">NO LUGAR DE ${esc(spot.name.toUpperCase())}</span>${shields(spot)}</div>` : ''}`;
      })
      .concat((c.protect ?? []).filter((p) => !shown.has(p.index)).map((p) => `<div class="osc-ap-row"><span class="osc-ap-name">${esc(p.name.toUpperCase())}</span>${verdict(p.result)}${shields(p)}</div>`))
      .concat((c.pay?.sent ?? []).map((t) => `<div class="osc-ap-row"><span class="osc-ap-name">GASTOU ${t}</span><span class="osc-ap-done">✓ ENVIADO</span></div>`))
      .join('') + (c.payer && c.pay?.open ? payHtml(c.payer, c.pay) : '');
    el.hidden = false;
    const typing = el.contains(document.activeElement) ? document.activeElement.dataset.opp : null;
    // quem agiu já está em cena: aqui só o golpe, o total e o que falta aplicar
    const name = c.action || c.title.split(' → ').pop();
    el.innerHTML = `<div class="osc-ap-head"><b class="osc-ap-title">${esc(name)}</b><b class="osc-ap-total">${c.total ?? ''}</b></div>${c.crit || c.fumble ? `<p class="osc-ap-crit">${c.crit ? 'Crítico' : 'Falha crítica'}</p>` : ''}
      <div class="osc-ap-rows">${rows}${c.opp ? panelHtml(c.opp, c.opp.ui) : ''}</div>
      <div class="osc-ap-foot">${c.payer ? `<button type="button" class="osc-ap-link" data-res="pay" aria-expanded="${c.pay.open}">Gastar recurso</button>` : ''}<button type="button" class="osc-ap-link" data-res="chat">Ver no chat</button><button type="button" class="osc-ap-link" data-res="close">Fechar</button></div>`;
    if (typing) el.querySelector(`[data-opp="${typing}"]`)?.focus();
    Mover.apply();
    Leque._draw();
  },
};
