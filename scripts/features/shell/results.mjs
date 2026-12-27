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
import { applyText, groups, owner, receivers, textEffects } from '../combat/chat-effects.mjs';
import { askApply, featureOf, featureRows, optionsHtml, ownsFeature } from '../classes/rows.mjs';
import { awaited, offers, react } from '../classes/reactions.mjs';
import { choiceHtml, costRows, extraCosts, pay, payHtml, payerOf, settleCost } from '../combat/spend.mjs';
import { fail } from '../../core/log.mjs';
import { Leque } from '../leque/hud.mjs';
import { Mover } from '../leque/mover.mjs';

const TTL = 40000;
const TTL_REPLY = 90000; // com uma resposta de classe à espera
const unpaid = (c) => c.rows.some((r) => !r.done && (r.spend || r.feat));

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

/** Respostas de classe, juntas por personagem: uma vai na própria linha; duas ou mais, em botões embaixo do nome. */
function replies(list) {
  const by = new Map();
  list.forEach((r, i) => by.set(r.name, [...(by.get(r.name) ?? []), [r, i]]));
  const button = ([r, i]) => `<button type="button" class="osc-sb" data-res="react" data-i="${i}" title="${esc(r.tip)}">${esc(r.label)}</button>`;
  return [...by].map(([name, own]) => (own.length === 1
    ? `<div class="osc-ap-row osc-ap-reply"><span class="osc-ap-name">${esc(name.toUpperCase())}</span>${button(own[0])}</div>`
    : `<div class="osc-ap-row osc-ap-reply"><span class="osc-ap-name">${esc(name.toUpperCase())} PODE USAR</span></div><div class="osc-ap-pick"><div>${own.map(button).join('')}</div></div>`));
}
/** Aviso do mestre: um jogador ainda pode mudar este golpe. */
const hold = (list) => list.map((w) => `<p class="osc-ap-hold">Antes do dano, ${esc(w.name)} pode usar ${esc(w.labels.join(' ou ').toLowerCase().replace(/(^|\s)(\p{L})(?=\p{L}{3})/gu, (m) => m.toUpperCase()))}.</p>`).join('');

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
      const key = ev.target.dataset?.opp;
      if (key && this.cur?.opp) this.cur.opp.ui.vals[key] = ev.target.value;
    });
    // nome de Laço novo: a lista de emoções e o botão USAR dependem dele
    el.addEventListener('change', (ev) => ev.target.dataset?.opp && this.render());
    // o FU liga os botões dele quando desenha a mensagem: lemos depois disso
    Hooks.on('renderChatMessageHTML', (msg) => setTimeout(() => this._read(msg), 0));
    Hooks.on('createChatMessage', (msg) => {
      const blow = landed(msg)?.msg;
      // um dom que responde a dano sofrido aparece mesmo para quem não estava com o golpe na tela
      if (blow && blow.id !== this.cur?.msgId && offers(blow).length) return this._read(blow, true);
      if (this.cur && settleCost(this.cur.rows, msg)) return this._next();
      const hit = this.cur && landed(msg);
      if (hit && hit.msg.id === this.cur?.msgId) this._read(hit.msg);
    });
    // alguém tomou o lugar do alvo: o painel volta com o alvo novo, mesmo já fechado
    Hooks.on('updateChatMessage', (msg, change) => {
      if ((change.flags?.[MODULE_ID]?.featureDone || change.flags?.[MODULE_ID]?.reacted) && this.cur?.msgId === msg.id) return void setTimeout(() => this._read(msg), 0);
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
    return ownsFeature(msg) || msg.author?.id === game.user.id || msg.user?.id === game.user.id;
  },

  /** Linhas da mensagem: os botões do FU e, depois, os efeitos que ele deixa só no texto. */
  _rows(msg) {
    const { rows: all, allMiss } = FU.chatTargetActions(msg.id);
    const rows = all.filter((r) => !r.spend || fromUuidSync(r.payer ?? '')?.isOwner);
    const main = msg.getFlag?.('projectfu', 'Item') ?? null;
    const item = main ? fromUuidSync(main) : null;
    const crit = !!msg.getFlag?.('projectfu', 'Check')?.critical;
    // gasta com outra coisa, a oportunidade do feitiço não vale mais
    const gone = spentOn(msg) && spentOn(msg) !== OWN;
    // característica de classe: os alvos já foram escolhidos, então o texto dela não pergunta quem recebe
    const own = featureOf(msg);
    const skip = own ? (a) => !owner(a) : undefined;
    const extra = allMiss ? [] : textEffects(FU.chatNodes(msg.id), rows, { main, crit, skip }).filter((r) => !(r.chance && gone));
    const payer = payerOf(msg, item);
    const list = [...rows, ...extraCosts(msg.flags?.[MODULE_ID]?.feature?.costs, payer), ...featureRows(msg, FU.chatNodes(msg.id), () => this._redraw(msg)), ...extra];
    return { rows: costRows(list, payer, own ? null : item, msg.getFlag?.('projectfu', 'Check')?.additionalData?.targets?.length), allMiss };
  },

  /** Uma conta do texto ficou pronta: só troca o que está escrito nos botões. */
  _redraw(msg) {
    clearTimeout(this._late);
    this._late = setTimeout(() => this.cur?.msgId === msg.id && this._read(msg), 30);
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
    const react = offers(msg);
    const none = found.allMiss || check?.fumble;
    // errou, mas o custo foi gasto do mesmo jeito
    const rows = none ? found.rows.filter((r) => r.spend) : found.rows;
    if (none && !opp && !rows.length && !react.length) return open || mine ? this.close() : undefined;
    const protect = protectable(msg);
    if (!rows.length && !protect.length && !opp && !react.length) return open ? this.close() : undefined;
    // aviso de uma regra (Absorver PM, Muralha) não tira da tela o dano que ainda falta aplicar
    if (!check && this.cur && this.cur.msgId !== msg.id && this.cur.rows.some((r) => !r.done && (!r.link || r.feat))) {
      if (!this._wait.includes(msg.id)) this._wait.push(msg.id);
      return;
    }
    const itemUuid = msg.getFlag?.('projectfu', 'Item');
    const item = itemUuid ? fromUuidSync(itemUuid) : null;
    const who = msg.speaker?.alias ?? item?.parent?.name ?? '';
    const prev = this.cur?.msgId === msg.id ? this.cur : null;
    // outro resultado tomou o lugar: oportunidade, custo e efeito ainda por resolver voltam depois dele
    if (this.cur && (this.cur.opp || unpaid(this.cur)) && !prev && !this._wait.includes(this.cur.msgId)) this._wait.push(this.cur.msgId);
    this.cur = {
      msgId: msg.id,
      title: [who, item?.name].filter(Boolean).join(' → ').toUpperCase() || 'RESULTADO',
      action: item?.name ?? '',
      total: Number.isFinite(Number(check?.result)) ? Number(check.result) : null,
      crit: !!check?.critical,
      fumble: !!check?.fumble,
      rows: settle(ordered(rows).map((r) => {
        const old = prev?.rows.find((p) => p.key === r.key);
        return { ...r, done: !!r.done || !!old?.done, open: !!old?.open, sent: old?.sent ?? [] };
      }), msg.id),
      protect,
      react,
      awaited: awaited(msg),
      opp: opp && { ...opp, ui: prev?.opp?.ui ?? { open: false, id: '', vals: {}, sent: false } },
      item,
      actor: item?.actor?.uuid ?? ChatMessage.getSpeakerActor?.(msg.speaker)?.uuid ?? null,
      targets: (check?.additionalData?.targets ?? []).map((t) => t.uuid),
      t: msg.timestamp ?? Date.now(),
    };
    if (!opp && !react.some((r) => !r.soft) && rows.length && this.cur.rows.every((r) => r.done)) return this.close();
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
    const i = Number(b.dataset.i);
    if (b.dataset.res === 'protect') {
      const spot = c.protect.find((p) => p.index === i);
      // um clique só: a resposta redesenha o painel
      c.protect = [];
      this.render();
      if (spot) askProtect(c.msgId, spot, b.dataset.by);
      return;
    }
    if (b.dataset.res === 'react') return this._react(c, i);
    if (b.dataset.res === 'all') return this._all(c, ev);
    const r = c.rows[i];
    if (!r || r.done || waits(c.rows, r)) return;
    if (r.feat) return b.dataset.res === 'feat' && this._feature(c, [[r, Number(b.dataset.n ?? 0)]]);
    if (r.choices) return b.dataset.res === 'pay' && this._pay(c, r, Number(b.dataset.n));
    if (r.pick && !r.clock && b.dataset.res === 'apply') {
      r.open = !r.open;
      return this.render();
    }
    // Uma nova rolagem pode ter alterado o alvo enquanto o painel estava aberto.
    const latest = r.link ? { rows: [r] } : FU.chatTargetActions(c.msgId);
    if ((latest.allMiss && !r.spend) || !latest.rows.some(row => row.key === r.key)) return this.close();
    if (r.clock) {
      applyText(c.msgId, FU.chatNodes(c.msgId), r.key, [fromUuidSync(c.actor)].filter(Boolean)).catch((err) => fail('relógio', err));
      r.done = true;
      return this._next();
    }
    if (r.pick) return this._give(c, r, b.dataset.to.split(' '), ev);
    const ok = FU.runChatTargetAction(c.msgId, r.key, ev);
    if (!ok) return ui.notifications?.warn('Otherside: não achei o botão no chat. Abra o chat e aplique por lá.');
    r.done = true;
    // depois do dano, já não dá para tomar o lugar deste alvo
    if (r.action === 'applyDamage') c.protect = c.protect?.filter((p) => r.uuid && p.uuid !== r.uuid);
    this._next();
  },

  /** Efeitos de uma característica, já nos alvos dela. */
  _feature(c, picks) {
    if (!picks.length || !askApply(c.msgId, picks.map(([r, n]) => [r.key, n]))) return;
    for (const [r] of picks) r.done = true;
    this._next();
  },

  /** Tudo o que não depende de escolha, custo junto. */
  _all(c, ev) {
    for (const r of c.rows.filter((x) => !x.done && x.spend)) {
      if (r.choices?.length === 1) this._pay(c, r, r.choices[0]);
      else if (!r.choices && FU.runChatTargetAction(c.msgId, r.key, ev)) r.done = true;
    }
    this._feature(c, c.rows.filter((r) => r.feat && !r.done && r.options.length === 1).map((r) => [r, 0]));
  },

  /** Dom, infusão ou outra resposta a este golpe. */
  async _react(c, i) {
    const pick = c.react?.[i];
    if (!pick) return;
    c.react = [];
    this.render();
    try {
      const used = await react(pick);
      // a infusão e outras refazem o cartão do ataque: este aqui já não vale
      if (used && pick.remake) {
        this._dismissed.add(c.msgId);
        this._wait = this._wait.filter((id) => id !== c.msgId);
        if (this.cur?.msgId === c.msgId) this.close();
        return;
      }
      const msg = game.messages.get(c.msgId);
      if (!used && msg && this.cur?.msgId === c.msgId) this._read(msg); // voltou atrás: o botão continua ali
    } catch (err) {
      fail(pick.label, err);
    }
  },

  /** Fecha quando não falta nada; senão, redesenha. */
  _next() {
    if (!this.cur) return;
    if (!this.cur.opp && !this.cur.react?.some((r) => !r.soft) && this.cur.rows.every((x) => x.done)) return this.close();
    this.render();
  },

  async _pay(c, r, amount) {
    if (r.paying) return; // um clique só
    r.paying = true;
    let spent = false;
    try {
      spent = await pay(r, amount, c.item);
    } catch (err) {
      fail('gastar recurso', err);
    } finally {
      r.paying = false;
    }
    // o painel pode ter sido relido enquanto o sistema gastava
    const row = this.cur?.msgId === c.msgId && this.cur.rows.find((x) => x.key === r.key);
    if (!spent || !row) return;
    row.done = true;
    this._next();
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
    if (!c.opp && !c.rows.some((r) => r.feat && !r.done)) this._timer = setTimeout(() => this.close(), c.react?.some((r) => !r.soft) ? TTL_REPLY : TTL);
    const verdict = (result) => (result === 'hit' ? '<b class="is-hit">ACERTO</b>' : result === 'miss' ? '<b class="is-miss">ERROU</b>' : '');
    const shields = (p) => p.by.map((g) => `<button type="button" class="osc-sb" data-res="protect" data-i="${p.index}" data-by="${esc(g.uuid)}" title="${esc(`${g.name} toma o lugar de ${p.name}. O ataque passa a valer contra a defesa de ${g.name}.`)}">PROTEGER${game.user.isGM || p.by.length > 1 ? `: ${esc(g.name.toUpperCase())}` : ''}</button>`).join('');
    const shown = new Set();
    // o golpe já entrou e só restam respostas: as linhas prontas saem, e o painel não cobre os comandos
    const settled = !!c.react?.length && c.rows.every((r) => r.done);
    const rows = c.rows
      .map((r, i) => {
        if (settled) return '';
        const spot = r.done ? null : c.protect?.find((p) => p.uuid === r.uuid && !shown.has(p.index));
        if (spot) shown.add(spot.index);
        const btn = r.done
          ? '<span class="osc-ap-done">✓ ENVIADO</span>'
          : waits(c.rows, r)
          ? `<span class="osc-ap-wait" title="O efeito entra depois do dano, em quem o recebeu">${esc(r.label)}: APÓS O DANO</span>`
          : r.feat
          ? r.options.length > 1 ? '' : `<button type="button" class="osc-sb is-main" data-res="feat" data-i="${i}">${esc(r.label)}</button>`
          : r.choices
          ? r.choices.length > 1 ? '' : payHtml(r, i)
          : `<button type="button" class="osc-sb is-main" data-res="apply" data-i="${i}" ${r.pick ? `aria-expanded="${!!r.open}" ` : ''}title="${esc(String(r.tip ?? '').replace(/<br\s*\/?\s*>/gi, '\n'))}${r.action === 'applyDamage' ? ' · Shift: ignora resistências' : ''}">${esc(r.label)}</button>`;
        const name = r.pick && !r.clock && !r.name ? 'QUEM RECEBE?' : r.name.toUpperCase();
        return `<div class="osc-ap-row"><span class="osc-ap-name">${esc(name)}</span>${verdict(r.result)}${btn}</div>${r.pick && r.open ? this._choices(c, r, i) : ''}${r.choices?.length > 1 && !r.done ? choiceHtml(r, i) : ''}${r.feat && r.options.length > 1 && !r.done ? optionsHtml(r, i) : ''}${spot ? `<div class="osc-ap-row"><span class="osc-ap-name">NO LUGAR DE ${esc(spot.name.toUpperCase())}</span>${shields(spot)}</div>` : ''}`;
      })
      .concat((c.protect ?? []).filter((p) => !shown.has(p.index)).map((p) => `<div class="osc-ap-row"><span class="osc-ap-name">${esc(p.name.toUpperCase())}</span>${verdict(p.result)}${shields(p)}</div>`))
      .concat(replies(c.react ?? []))
      .join('');
    const plainRows = c.rows.filter((r) => !r.done && (r.feat ? r.options.length === 1 : r.spend && !(r.choices?.length > 1)));
    const all = plainRows.length > 1 && plainRows.some((r) => r.feat);
    el.hidden = false;
    const typing = el.contains(document.activeElement) ? document.activeElement.dataset.opp : null;
    // quem agiu já está em cena: aqui só o golpe, o total e o que falta aplicar
    const name = c.action || c.title.split(' → ').pop();
    el.innerHTML = `<div class="osc-ap-head"><b class="osc-ap-title">${esc(name)}</b><b class="osc-ap-total">${c.total ?? ''}</b></div>${c.crit || c.fumble ? `<p class="osc-ap-crit">${c.crit ? 'Crítico' : 'Falha crítica'}</p>` : ''}
      <div class="osc-ap-rows">${hold(c.awaited ?? [])}${rows}${c.opp ? panelHtml(c.opp, c.opp.ui) : ''}</div>
      <div class="osc-ap-foot">${all ? '<button type="button" class="osc-sb is-main" data-res="all">APLICAR TUDO</button>' : ''}<button type="button" class="osc-ap-link" data-res="chat">Ver no chat</button><button type="button" class="osc-ap-link" data-res="close">Fechar</button></div>`;
    if (typing) el.querySelector(`[data-opp="${typing}"]`)?.focus();
    Mover.apply();
    Leque._draw();
  },
};
