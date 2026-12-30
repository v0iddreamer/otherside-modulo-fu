/**
 * A loja na cena de conversa: a lista ao lado do vendedor e, na barra dele, o item escolhido.
 * Cada jogador folheia e compra na própria tela; o mestre e a live veem a mesma vitrine, sem botões de compra.
 * As placas usam as peças da própria cena (.cv-lugar e .cv-tit), então cada tema já traz o material.
 */
import { esc, num, streamOn } from '../../util.mjs';
import { ipRoom } from '../../fu.mjs';
import { compara, podeEquipar, vendaveis, PI_PRECO } from './loja-regras.mjs';
import { Trocas } from './loja.mjs';
import { move } from './movimento.mjs';
import { sfx } from '../../sfx.mjs';

const ROW = 68;
const LIVE_MS = 9000;
const NOTE_MS = 3500;
const PI = 'pi';
const icon = (item) => (item.img ? `<img src="${esc(item.img)}" alt="" draggable="false">` : '');

export const Loja = {
  el: null,
  aba: 'compra',
  pagina: 0,
  /** Item escolhido (clique) e item sob o mouse. */
  escolhido: '',
  olhado: '',
  /** Este jogador guardou a loja para ver a cena. */
  guardada: false,
  esperando: false,
  _aviso: '',

  init(conversa, host) {
    this.cv = conversa;
    this.el = Object.assign(document.createElement('div'), { className: 'cv-loja', hidden: true });
    host.append(this.el);
    this.el.addEventListener('pointerover', (ev) => this._olha(ev.target.closest('[data-li]')?.dataset.li ?? ''));
    this.el.addEventListener('pointerleave', () => this._olha(''));
    this.el.addEventListener('focusin', (ev) => this._olha(ev.target.closest('[data-li]')?.dataset.li ?? ''));
    this.el.addEventListener('wheel', (ev) => this._vira(Math.sign(ev.deltaY)), { passive: true });
    Trocas.init(conversa, (msg) => this._feito(msg));
  },

  /** A loja aparece com o vendedor em destaque: se outra pessoa fala, ela espera. */
  aberta(s = this.cv.st()) {
    return !!s.loja && s.alvo === s.loja.npc && s.npcs.some((n) => n.id === s.loja.npc);
  },
  visivel(s) {
    return this.aberta(s) && !this.guardada;
  },
  heroi() {
    return this.cv.heroes().find((a) => a.id === this.cv.me()) ?? null;
  },
  _lista(s) {
    const hero = this.heroi();
    if (this.aba === 'venda' && hero) return vendaveis(hero, s.loja.usados);
    const pi = s.loja.pi ? [{ id: PI, nome: 'Recarga de PI', img: '', tipo: PI, preco: PI_PRECO, qtd: null, fatos: ['Recupera 1 PI'], texto: '', cmp: null }] : [];
    return [...s.loja.itens, ...pi];
  },
  _atual(s) {
    const list = this._lista(s);
    return list.find((i) => i.id === this.escolhido) ?? list.find((i) => i.id === this.olhado) ?? null;
  },
  _olha(id) {
    if (id === this.olhado) return;
    this.olhado = id;
    this.cv.refresh();
  },
  _vira(n) {
    const next = Math.max(0, Math.min(this._paginas - 1, this.pagina + n));
    if (next === this.pagina) return;
    this.pagina = next;
    this.escolhido = this.olhado = '';
    this.cv.refresh();
  },

  /** Um clique na loja ou no botão COMPRAR da barra. */
  clique(what, id) {
    if (what === 'aba') Object.assign(this, { aba: id, pagina: 0, escolhido: '', olhado: '', _aviso: '' });
    if (what === 'vira') return this._vira(Number(id));
    if (what === 'item') {
      this.escolhido = this.escolhido === id ? '' : id;
      this._aviso = '';
    }
    if (what === 'guarda') {
      this.guardada = !this.guardada;
      this.escolhido = '';
    }
    if (what === 'fecha') {
      const item = this._atual(this.cv.st());
      if (!item || this.esperando || this._porque(item)) return;
      this.esperando = true;
      clearTimeout(this._limite);
      this._limite = setTimeout(() => {
        this.esperando = false;
        this._aviso = 'O mestre não respondeu. Tente de novo.';
        this.cv.refresh();
      }, 8000);
      Trocas.pede({ who: this.cv.me(), op: item.tipo === PI ? 'pi' : this.aba, item: item.id, preco: item.preco });
    }
    this.cv.refresh();
  },
  /** Por que não dá para fechar a troca agora. Vazio: dá. */
  _porque(item) {
    const hero = this.heroi();
    if (!hero) return 'sem';
    if (this.aba === 'venda') return '';
    if (item.qtd === 0) return 'Esgotado';
    if (item.tipo === PI && ipRoom(hero) < 1) return 'PI cheios';
    return num(hero.system?.resources?.zenit?.value) < item.preco ? 'Faltam zênites' : '';
  },
  /** O mestre respondeu a alguém: quem trocou aparece com o item no quadrado. */
  _feito({ u, who, img, total, erro }) {
    if (u === game.user.id) {
      clearTimeout(this._limite);
      this.esperando = false;
      this._aviso = erro ?? '';
      if (!erro) {
        this.escolhido = '';
        sfx('confirm');
      }
    }
    if (!erro) this.cv.selo(who, `<span class="lj-selo">${img ? `<img src="${esc(img)}" alt="">` : ''}<b>${total > 0 ? '+' : '−'}${Math.abs(total)} z</b></span>`, NOTE_MS);
    this.cv.refresh();
  },

  /** O que vai na barra no lugar da fala. Nada: a fala continua. */
  barra(s) {
    if (!this.visivel(s) || streamOn()) return '';
    const item = this._atual(s);
    const hero = this.heroi();
    if (!item) return this._aviso ? `<p class="lj-fatos">${esc(this._aviso)}</p>` : '';
    const change = hero && this.aba === 'compra' ? compara(hero, item) : [];
    const worn = change.filter(([, a, b]) => a !== b).map(([name, a, b]) => `<span>${name} ${a} <i class="${b > a ? 'lj-sobe' : 'lj-desce'}">${b > a ? '▲' : '▼'} ${b}</i></span>`);
    if (worn.length) worn.unshift(`<span>${esc(hero.name)}:</span>`);
    else if (change.length) worn.push(`<span>Igual ao que ${esc(hero.name)} usa agora</span>`);
    if (hero && !podeEquipar(hero, item)) worn.splice(0, worn.length, `<span><i class="lj-desce">${esc(hero.name)} não pode equipar itens marciais deste tipo</i></span>`);
    const why = this._porque(item);
    const act = !hero ? '' : `<button type="button" data-lj="fecha"${why || this.esperando ? ' disabled' : ''}><span class="lj-p cv-tit"><b>${why || (this.aba === 'venda' ? 'Vender' : 'Comprar')}</b></span></button>`;
    return `<div class="lj-det"><div><p class="lj-fatos">${item.fatos.map(esc).join(' · ')}</p>${item.texto ? `<p class="lj-texto">${esc(item.texto)}</p>` : ''}${this._aviso ? `<p class="lj-muda">${esc(this._aviso)}</p>` : worn.length ? `<p class="lj-muda">${worn.join('')}</p>` : ''}</div>${act}</div>`;
  },
  /** O botão do jogador, ao lado das reações. */
  botao(s) {
    return this.aberta(s) && this.heroi() ? `<button type="button" class="cv-sec" data-lj="guarda">${this.guardada ? 'VER LOJA' : 'GUARDAR LOJA'}</button>` : '';
  },

  desenha(s, height, size) {
    const on = this.visivel(s);
    this.cv.root.classList.toggle('cv-vende', on);
    if (!on) {
      if (!this.aberta(s)) Object.assign(this, { aba: 'compra', pagina: 0, escolhido: '', olhado: '', _aviso: '' });
      if (!s.loja) this.guardada = false;
      this.el.hidden = true;
      clearInterval(this._ronda);
      this._ronda = 0;
      return;
    }
    const live = streamOn();
    const hero = this.heroi();
    const list = this._lista(s);
    const top = 32 + size + 66;
    const rows = Math.max(3, Math.floor((height - top - (live ? 290 : 330) - 72) / ROW));
    this._paginas = Math.max(1, Math.ceil(list.length / rows));
    this.pagina = Math.min(this.pagina, this._paginas - 1);
    if (live && this._paginas > 1 && !this._ronda) this._ronda = setInterval(() => {
      this.pagina = (this.pagina + 1) % this._paginas;
      this.cv.refresh();
    }, LIVE_MS);
    const now = this._atual(s);
    const shown = list.slice(this.pagina * rows, (this.pagina + 1) * rows);
    const tab = (id, name) => `<button type="button" class="lj-aba${this.aba === id ? ' lj-on' : ''}" data-lj="aba" data-v="${id}" aria-pressed="${this.aba === id}"><span class="lj-p ${this.aba === id ? 'cv-tit' : 'cv-lugar'}"><b>${name}</b></span></button>`;
    const pages = this._paginas > 1 ? `<span class="lj-pag">${live ? '' : '<button type="button" data-lj="vira" data-v="-1" aria-label="Página anterior">‹</button>'}<b>${this.pagina + 1}/${this._paginas}</b>${live ? '' : '<button type="button" data-lj="vira" data-v="1" aria-label="Próxima página">›</button>'}</span>` : '';
    const head = `<div class="lj-topo">${hero && s.loja.usados > 0 ? tab('compra', 'Comprar') + tab('venda', 'Vender') : ''}<span class="lj-vao"></span>${pages}${hero ? `<span class="lj-p cv-lugar lj-bolsa"><b>${num(hero.system?.resources?.zenit?.value)} z</b></span>` : ''}</div>`;
    const row = (i) => {
      const poor = hero && this.aba === 'compra' && num(hero.system?.resources?.zenit?.value) < i.preco;
      const many = i.qtd === 0 ? 'esgotado' : i.qtd !== null && (this.aba === 'compra' || i.qtd > 1) ? `×${i.qtd}` : '';
      const body = `<span class="lj-p ${i === now ? 'cv-tit' : 'cv-lugar'}"><b>${icon(i)}<span class="lj-nome">${esc(i.nome)}</span>${many ? `<small>${many}</small>` : ''}<em>${i.preco} z</em></b></span>`;
      const cls = ['lj-item', i === now && 'lj-on', poor && 'lj-caro', i.qtd === 0 && 'lj-fim'].filter(Boolean).join(' ');
      return live ? `<div class="${cls}">${body}</div>` : `<button type="button" class="${cls}" data-lj="item" data-li="${esc(i.id)}" data-v="${esc(i.id)}" aria-pressed="${i.id === this.escolhido}">${body}</button>`;
    };
    const html = `${head}<div class="lj-lista">${shown.map(row).join('') || `<div class="lj-item"><span class="lj-p cv-lugar"><b><span class="lj-nome">${this.aba === 'venda' ? 'Nada para vender aqui' : 'Nada à venda'}</span></b></span></div>`}</div>`;
    this.el.style.top = `${top.toFixed(0)}px`;
    const fresh = this.el.hidden;
    this.el.hidden = false;
    if (this._html !== html) {
      const focus = this.el.contains(document.activeElement) ? document.activeElement.dataset : null;
      const { lj, v } = focus ?? {};
      this.el.innerHTML = html;
      this._html = html;
      if (lj) [...this.el.querySelectorAll('button')].find((b) => b.dataset.lj === lj && b.dataset.v === v)?.focus({ preventScroll: true });
    }
    if (fresh) for (const [i, n] of [...this.el.querySelectorAll('.lj-item')].entries()) move(n, [{ transform: 'translateX(120px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: 45 * i });
  },
};
