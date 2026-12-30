/** A janela do mestre: monta o estoque de um NPC, abre e fecha a loja e desfaz trocas. */
import { esc, streamOn } from '../../util.mjs';
import { fail } from '../../core/log.mjs';
import { dress, movable } from '../leque/janela.mjs';
import { basicos, entrada, guardar, lojaDe, publica, Trocas } from './loja.mjs';
import { cabe, ordem, TIPOS } from './loja-regras.mjs';

const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

/** Tudo o que pode ir à venda: itens do mundo e dos compêndios. O índice é lido uma vez por janela. */
async function catalogo() {
  const world = [...(game.items ?? [])].filter(cabe).map((i) => ({ uuid: i.uuid, name: i.name, from: 'Mundo' }));
  const packs = [...(game.packs ?? [])].filter((p) => p.documentName === 'Item');
  const lists = await Promise.all(packs.map(async (p) => {
    const index = await p.getIndex({ fields: ['type', 'system.subtype.value'] });
    return [...index].filter(cabe).map((i) => ({ uuid: i.uuid, name: i.name, from: p.metadata?.label ?? p.title ?? '' }));
  }));
  return [...world, ...lists.flat()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export const Balcao = {
  el: null,
  /** cv: a cena de conversa. */
  toggle(cv, npc) {
    const same = this.el && this.npc === npc;
    this.close();
    if (same || !game.user.isGM || streamOn() || !cv.st().npcs.some((n) => n.id === npc)) return;
    this.cv = cv;
    this.npc = npc;
    this.loja = lojaDe(this._npc());
    const box = Object.assign(document.createElement('div'), { className: 'lq-ajuste cv-falas cv-balcao' });
    this.el = box;
    dress(box);
    box.innerHTML = `<header class="j-topo"><h1>Loja</h1><button type="button" data-b="fechar" aria-label="Fechar janela">✕</button></header>
      <div class="j-corpo"><div class="bl-itens"></div>
        <div class="bl-mais"><input type="search" name="busca" placeholder="Procurar item do mundo ou dos compêndios" aria-label="Procurar item"><button type="button" data-b="basicos">Itens básicos</button></div>
        <div class="bl-achados"></div>
        <div class="bl-regras"><label><span>Paga pelos usados</span><input type="number" name="usados" min="0" max="100" step="5"><span>%</span></label><label><input type="checkbox" name="pi"><span>Recarga de PI, 10 z</span></label></div>
        <div class="bl-feitas"></div></div>
      <footer class="j-pe"><small>Ou arraste itens para cá.</small><button type="button" data-b="abrir" class="is-main"></button></footer>`;
    document.body.append(box);
    movable(box, 'loja');
    const run = (what) => (ev) => Promise.resolve(what(ev)).catch((err) => fail('loja: janela', err));
    box.addEventListener('click', run((ev) => this._click(ev)));
    box.addEventListener('change', run((ev) => this._change(ev)));
    box.addEventListener('input', run((ev) => ev.target.name === 'busca' && this._search(ev.target.value)));
    box.addEventListener('dragover', (ev) => ev.preventDefault());
    box.addEventListener('drop', run((ev) => this._drop(ev)));
    this.refresh();
  },
  _npc() {
    return this.cv.st().npcs.find((n) => n.id === this.npc);
  },
  _open() {
    return this.cv.st().loja?.npc === this.npc;
  },
  /** Guarda e, com a loja aberta, atualiza a vitrine de todos. */
  async _save() {
    const npc = this._npc();
    if (!npc) return;
    await guardar(structuredClone(this.loja));
    if (this._open()) await this.cv.save({ loja: publica(npc, this.loja) });
    this.refresh();
  },
  async _add(items) {
    const fresh = items.filter((i) => i && !this.loja.itens.some((x) => x.nome === i.nome && x.data.type === i.data.type));
    if (!fresh.length) return ui.notifications.info('Isso já está na loja, ou não pode ser vendido.');
    this.loja.itens.push(...fresh);
    return this._save();
  },

  async _click(ev) {
    const b = ev.target.closest('[data-b]');
    if (!b) return;
    const what = b.dataset.b;
    if (what === 'fechar') return this.close();
    if (what === 'basicos') return this._add(await basicos());
    if (what === 'achado') return this._add([entrada(await fromUuid(b.dataset.uuid))]);
    if (what === 'desfaz') return Trocas.desfaz(b.dataset.id).then(() => this.recarrega());
    if (what === 'tira') {
      this.loja.itens = this.loja.itens.filter((i) => i.id !== b.closest('[data-id]').dataset.id);
      return this._save();
    }
    if (what === 'abrir') {
      const npc = this._npc();
      if (!npc) return;
      if (this._open()) await this.cv.save({ loja: null });
      else {
        if (!this.loja.itens.length && !this.loja.pi && !this.loja.usados) return ui.notifications.info('Coloque algum item na loja antes de abrir.');
        await guardar(structuredClone(this.loja));
        const s = this.cv.st();
        await this.cv.save({ loja: publica(npc, this.loja), alvo: npc.id, ...(s.alvo !== npc.id && { frase: '', efeito: '' }) });
        return this.close(); // a loja aparece onde a janela estava
      }
      this.refresh();
    }
  },
  async _change({ target: t }) {
    if (t.name === 'usados') this.loja.usados = Math.min(100, whole(t.value));
    else if (t.name === 'pi') this.loja.pi = t.checked;
    else {
      const row = this.loja.itens.find((i) => i.id === t.closest('[data-id]')?.dataset.id);
      if (!row) return;
      if (t.dataset.k === 'nome') row.nome = t.value.trim() || row.data.name;
      if (t.dataset.k === 'preco') row.preco = whole(t.value);
      if (t.dataset.k === 'qtd') row.qtd = t.value.trim() === '' ? null : whole(t.value);
    }
    return this._save();
  },
  async _search(text) {
    const out = this.el.querySelector('.bl-achados');
    const want = norm(text.trim());
    if (want.length < 2) return out.replaceChildren();
    this._cat ??= catalogo();
    const list = (await this._cat).filter((i) => norm(i.name).includes(want)).slice(0, 8);
    if (!this.el || norm(this.el.querySelector('[name=busca]').value.trim()) !== want) return; // já escreveu outra coisa
    out.innerHTML = list.map((i) => `<button type="button" data-b="achado" data-uuid="${esc(i.uuid)}"><span>${esc(i.name)}</span><small>${esc(i.from)}</small></button>`).join('') || '<small>Nenhum item com esse nome.</small>';
  },
  async _drop(ev) {
    ev.preventDefault();
    let data = null;
    try {
      data = JSON.parse(ev.dataTransfer.getData('text/plain'));
    } catch (_err) { /* não é do Foundry */ }
    if (data?.type === 'Folder') {
      const folder = await fromUuid(data.uuid);
      const docs = await Promise.all([...(folder?.contents ?? [])].map((i) => (i.toObject ? i : fromUuid(i.uuid))));
      return this._add(docs.map((d) => d && entrada(d)));
    }
    if (data?.type !== 'Item') return;
    const item = await fromUuid(data.uuid);
    return this._add([item && entrada(item)]);
  },

  /** O estoque mudou por uma compra: relê, sem perder o que está sendo escrito. */
  recarrega() {
    if (!this.el || !this._npc()) return;
    if (this.el.querySelector('.bl-itens').contains(document.activeElement)) return;
    this.loja = lojaDe(this._npc());
    this.refresh();
  },
  refresh() {
    if (!this.el) return;
    if (!this._npc()) return this.close();
    const q = (sel) => this.el.querySelector(sel);
    q('h1').textContent = `Loja de ${this._npc().name}`;
    const rows = [...this.loja.itens].sort((a, b) => ordem({ tipo: a.data.type, preco: a.preco, nome: a.nome }, { tipo: b.data.type, preco: b.preco, nome: b.nome }));
    q('.bl-itens').innerHTML = rows.length ? `<div class="bl-cab"><span>Item</span><span>Preço</span><span>Estoque</span></div>${rows.map((i) => `<div class="bl-linha" data-id="${esc(i.id)}">
      <img src="${esc(i.data.img ?? '')}" alt=""><input type="text" data-k="nome" maxlength="50" value="${esc(i.nome)}" aria-label="Nome" title="${TIPOS[i.data.type] ?? ''}">
      <input type="number" data-k="preco" min="0" step="10" value="${i.preco}" aria-label="Preço de ${esc(i.nome)}"><input type="number" data-k="qtd" min="0" placeholder="livre" value="${i.qtd ?? ''}" aria-label="Estoque de ${esc(i.nome)}">
      <button type="button" data-b="tira" aria-label="Tirar ${esc(i.nome)}" title="Tirar da loja">✕</button></div>`).join('')}` : '<p>Nada à venda ainda.</p>';
    q('[name=usados]').value = this.loja.usados;
    q('[name=pi]').checked = this.loja.pi;
    q('.bl-feitas').innerHTML = Trocas.feitas.length ? `<h3>Últimas trocas</h3>${Trocas.feitas.map((t) => `<div><span>${esc(t.quem)} ${t.total < 0 ? 'comprou' : 'vendeu'} ${esc(t.nome)}, ${Math.abs(t.total)} z</span><button type="button" data-b="desfaz" data-id="${t.id}">Desfazer</button></div>`).join('')}` : '';
    q('[data-b=abrir]').textContent = this._open() ? 'Fechar loja' : 'Abrir loja';
  },
  close() {
    this.el?.remove();
    this.el = this._cat = null;
  },
};
