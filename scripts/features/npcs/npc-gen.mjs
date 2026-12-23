/**
 * 0.25.0 — Gerador de personagens (NPC) para assentamentos e hexágonos.
 *
 * Um personagem é um objeto simples guardado no conteúdo do hexágono (diário só do mestre):
 * { id, name, role, trait, want, attitude, secret, img, actor, known, fixed }
 * - fixed: o mestre fixou; SORTEAR não mexe nele.
 * - actor: uuid de uma ficha arrastada pelo mestre (nome e imagem vêm dela).
 * - known: os jogadores já conhecem; só então aparece para eles (sem segredo).
 */
import { esc, setting } from '../../util.mjs';
import { quiet } from '../../core/log.mjs';
import { FIRST, EPITHET, ROLES, TRAITS, WANTS, ATTITUDES, ATTITUDE_WEIGHT, SECRETS } from './npc-tables.mjs';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const weighted = (items, w) => {
  let r = Math.random() * w.reduce((s, x) => s + x, 0);
  for (let i = 0; i < items.length; i++) if ((r -= w[i]) < 0) return items[i];
  return items[items.length - 1];
};
const uid = () => foundry.utils.randomID(8);
const IMG_EXT = /\.(webp|png|jpe?g|avif|gif)$/i;


export const NpcGen = {
  _portraits: null,

  resetPortraits() { this._portraits = null; },

  async portraits() {
    if (this._portraits) return this._portraits;
    const dir = setting('npcPortraits');
    if (!dir || !game.user.isGM) return (this._portraits = []);
    const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    try {
      const r = await FP.browse('data', dir);
      this._portraits = (r.files ?? []).filter((f) => IMG_EXT.test(f));
    } catch (err) {
      quiet('npc: pasta de retratos', err);
      this._portraits = [];
    }
    return this._portraits;
  },

  /** Sorteia um personagem novo (ou refaz os campos não fixos de um existente). */
  async generate(base = null) {
    const imgs = await this.portraits();
    const n = base ?? { id: uid(), known: false, fixed: false };
    if (n.fixed) return n;
    const out = {
      ...n,
      name: n.actor ? n.name : `${pick(FIRST)} ${Math.random() < 0.5 ? pick(EPITHET) : ''}`.trim(),
      role: pick(Object.values(ROLES).flat()),
      trait: pick(TRAITS),
      want: pick(WANTS),
      attitude: weighted(ATTITUDES, ATTITUDE_WEIGHT).id,
      secret: pick(SECRETS),
    };
    if (!n.actor) out.img = imgs.length ? pick(imgs) : 'icons/svg/mystery-man.svg';
    return out;
  },

  async fromActor(uuid) {
    const a = await fromUuid(uuid).catch(() => null);
    if (a?.documentName !== 'Actor') return null;
    const n = await this.generate({ id: uid(), known: false, fixed: false, actor: uuid, name: a.name });
    return { ...n, name: a.name, img: a.img, fixed: true };
  },

  attitudeLabel(id) {
    return ATTITUDES.find((a) => a.id === id)?.label ?? id;
  },

  /** O que os jogadores podem ver de um personagem (sem segredo; só depois de conhecido). */
  pub(n) {
    return { id: n.id, name: n.name, role: n.role, attitude: n.attitude, img: n.img, trait: n.trait };
  },

  /** Lista do mestre (com segredo e ações) dentro do card. */
  gmHtml(list) {
    const rows = (list ?? []).map((n) => `<div class="osc-xnpc ${n.known ? 'known' : ''}">
        <img src="${esc(n.img || 'icons/svg/mystery-man.svg')}" alt="">
        <div class="osc-xnpc-t">
          <b>${esc(n.name)}</b> · ${esc(n.role)} · <i class="att-${esc(n.attitude)}">${esc(this.attitudeLabel(n.attitude))}</i>
          <div>${esc(n.trait)}; ${esc(n.want)}.</div>
          <div class="osc-xnpc-s">SEGREDO · ${esc(n.secret)}</div>
        </div>
        <div class="osc-xnpc-b">
          <button class="osc-xb sm ${n.known ? 'on' : ''}" data-x="npc-known" data-v="${n.id}" title="Os jogadores passam a ver nome, função e atitude">${n.known ? 'CONHECIDO' : 'APRESENTAR'}</button>
          <button class="osc-xb sm ${n.fixed ? 'on' : ''}" data-x="npc-fix" data-v="${n.id}" title="Fixado: SORTEAR não muda">📌</button>
          <button class="osc-xb sm" data-x="npc-re" data-v="${n.id}" title="Sortear de novo">⟳</button>
          ${n.actor ? `<button class="osc-xb sm" data-x="npc-sheet" data-v="${n.id}" title="Abrir ficha">▤</button>` : ''}
          <button class="osc-xb sm" data-x="npc-del" data-v="${n.id}" title="Tirar daqui">✕</button>
        </div>
      </div>`).join('');
    return `<div class="osc-xnpcs" data-drop="npc">
      <div class="osc-xk">PERSONAGENS · ARRASTE UMA FICHA AQUI</div>
      ${rows || '<div class="dim">ninguém por aqui ainda</div>'}
      <div class="osc-xev-btns"><button class="osc-xb sm" data-x="npc-add">Novo morador</button><button class="osc-xb sm" data-x="npc-all">SORTEAR OS NÃO FIXOS</button></div>
    </div>`;
  },

  /** Lista dos jogadores: só quem o grupo já conhece. */
  pubHtml(list) {
    if (!list?.length) return '';
    return `<div class="osc-xnpcs pub">${list.map((n) => `<div class="osc-xnpc known">
        <img src="${esc(n.img || 'icons/svg/mystery-man.svg')}" alt="">
        <div class="osc-xnpc-t"><b>${esc(n.name)}</b> · ${esc(n.role)} · <i class="att-${esc(n.attitude)}">${esc(this.attitudeLabel(n.attitude))}</i><div>${esc(n.trait)}</div></div>
      </div>`).join('')}</div>`;
  },
};
