/**
 * A loja de um NPC na cena de conversa. O estoque completo fica num diário só do mestre; os jogadores recebem a
 * vitrine dentro do estado da conversa ('loja'), só enquanto ela está aberta.
 * Quem joga pede ('ljpede'); o mestre responsável confere, grava uma coisa por vez e responde ('ljfeito').
 */
import { MODULE_ID, esc, num, streamOn } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { ipRoom } from '../../fu.mjs';
import { ownerOf } from './falas.mjs';
import { vitrine, vendaveis, cabe, custo, ordem, NOMES, PI_PRECO, USADO } from './loja-regras.mjs';

const journal = () => game.journal?.find((e) => e.getFlag(MODULE_ID, 'lojas'));
const all = () => (game.user.isGM && !streamOn() ? journal()?.getFlag(MODULE_ID, 'lista') ?? [] : []);
/** A loja guardada de um NPC: { de, itens: [{ id, data, nome, preco, qtd }], usados, pi }. */
export const lojaDe = (npc) => structuredClone(all().find((l) => l.de === ownerOf(npc)) ?? { de: ownerOf(npc), itens: [], usados: USADO, pi: false });
export async function guardar(loja) {
  if (!game.user.isGM) return;
  const doc = journal() ?? await JournalEntry.create({
    name: 'Otherside · lojas', ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE }, flags: { [MODULE_ID]: { lojas: true, lista: [] } },
  });
  await doc.setFlag(MODULE_ID, 'lista', [...all().filter((l) => l.de !== loja.de), loja]);
}
/** O que vai para a tela de todos. */
export const publica = (npc, loja) => ({ npc: npc.id, usados: loja.usados, pi: loja.pi, itens: loja.itens.map(vitrine).sort(ordem) });

/** Item da ficha, do mundo ou de um compêndio, pronto para o estoque. */
export function entrada(item) {
  if (!cabe(item)) return null;
  const data = item.toObject ? item.toObject() : structuredClone(item);
  for (const k of ['_id', 'folder', 'ownership', 'sort', '_stats']) delete data[k];
  return { id: foundry.utils.randomID(), data, nome: NOMES[data.system?.fuid] ?? data.name, preco: custo(data), qtd: null };
}
export async function basicos() {
  const docs = await game.packs?.get('projectfu.basic-equipment')?.getDocuments() ?? [];
  return docs.filter((d) => custo(d) > 0).map(entrada).filter(Boolean);
}

const purse = (hero) => num(hero.system?.resources?.zenit?.value);
export const Trocas = {
  /** As últimas trocas desta sessão, na tela do mestre responsável, para desfazer. */
  feitas: [],
  _fila: Promise.resolve(),

  /** conversa: { st, save, heroes }; avisa(msg): o que cada tela mostra quando a troca acaba. */
  init(conversa, avisa) {
    this.cv = conversa;
    this.avisa = avisa;
    Bus.on('ljpede', (msg) => this._recebe(msg));
    Bus.on('ljfeito', (msg) => avisa(msg));
  },
  pede(msg) {
    if (!game.users.activeGM) return ui.notifications.warn('O mestre precisa estar conectado para fechar a compra.');
    const full = { ...msg, id: this.cv.st().id, u: game.user.id };
    if (isActiveGM()) return this._recebe(full);
    Bus.emit('ljpede', full);
  },
  _recebe(msg) {
    if (!isActiveGM()) return;
    this._fila = this._fila.then(() => this._faz(msg)).then((done) => {
      const answer = { u: msg.u, who: msg.who, op: msg.op, ...done };
      this.avisa(answer);
      Bus.emit('ljfeito', answer);
    }).catch((err) => {
      fail('loja: troca', err);
      const answer = { u: msg.u, who: msg.who, op: msg.op, erro: 'Não deu certo. Nada foi cobrado.' };
      this.avisa(answer);
      Bus.emit('ljfeito', answer);
    });
    return this._fila;
  },

  async _faz({ id, u, who, op, item, preco }) {
    const s = this.cv.st();
    const npc = s.npcs.find((n) => n.id === s.loja?.npc);
    if (!s.on || id !== s.id || !npc) return { erro: 'A loja fechou.' };
    const user = game.users.get(u);
    const hero = this.cv.heroes().find((a) => a.id === who);
    if (!user || !hero?.testUserPermission?.(user, 'OWNER')) return { erro: 'Esse herói não é seu.' };
    const loja = lojaDe(npc);
    const have = purse(hero);
    const pay = (n) => hero.update({ 'system.resources.zenit.value': purse(hero) + n });

    if (op === 'pi') {
      if (!s.loja.pi) return { erro: 'Esta loja não recarrega PI.' };
      if (ipRoom(hero) < 1) return { erro: 'Os PI já estão cheios.' };
      if (have < PI_PRECO) return { erro: 'Faltam zênites.' };
      const ip = num(hero.system.resources.ip.value);
      await hero.update({ 'system.resources.zenit.value': have - PI_PRECO, 'system.resources.ip.value': ip + 1 });
      return this._registra({ hero, nome: '1 PI', img: '', total: -PI_PRECO, volta: () => hero.update({ 'system.resources.zenit.value': purse(hero) + PI_PRECO, 'system.resources.ip.value': Math.max(0, num(hero.system.resources.ip.value) - 1) }) });
    }

    if (op === 'compra') {
      const row = loja.itens.find((i) => i.id === item);
      if (!row) return { erro: 'Esse item saiu da loja.' };
      if (row.qtd !== null && row.qtd < 1) return { erro: 'Esgotado.' };
      const shown = vitrine(row);
      if (preco !== shown.preco) return { erro: 'O preço mudou. Confira de novo.' };
      if (have < shown.preco) return { erro: 'Faltam zênites.' };
      const [made] = await hero.createEmbeddedDocuments('Item', [{ ...structuredClone(row.data), name: shown.nome }]);
      if (!made) throw new Error('o item não foi criado');
      try {
        await pay(-shown.preco);
      } catch (err) {
        await made.delete();
        throw err;
      }
      if (row.qtd !== null) await this._estoque(npc, row.id, -1);
      return this._registra({ hero, nome: shown.nome, img: shown.img, total: -shown.preco, volta: async () => {
        const mine = hero.items.get(made.id);
        if (!mine) throw new Error('O item não está mais com esse herói.');
        await mine.delete();
        await pay(shown.preco);
        if (row.qtd !== null) await this._estoque(npc, row.id, 1);
      } });
    }

    if (op === 'venda') {
      const shown = vendaveis(hero, s.loja.usados).find((i) => i.id === item);
      const doc = hero.items.get(item);
      if (!shown || !doc) return { erro: 'Esse item não pode ser vendido aqui.' };
      if (preco !== shown.preco) return { erro: 'O preço mudou. Confira de novo.' };
      const data = doc.toObject();
      const many = doc.type === 'treasure' && shown.qtd > 1;
      if (many) await doc.update({ 'system.quantity.value': shown.qtd - 1 });
      else await doc.delete();
      await pay(shown.preco);
      return this._registra({ hero, nome: shown.nome, img: shown.img, total: shown.preco, volta: async () => {
        if (purse(hero) < shown.preco) throw new Error('O herói já gastou esses zênites.');
        const left = hero.items.get(item);
        if (many && left) await left.update({ 'system.quantity.value': num(left.system.quantity.value) + 1 });
        else await hero.createEmbeddedDocuments('Item', [many ? { ...data, system: { ...data.system, quantity: { value: 1 } } } : data], { keepId: true });
        await pay(-shown.preco);
      } });
    }
    return { erro: 'Pedido desconhecido.' };
  },

  /** Tira ou devolve ao estoque e atualiza a vitrine aberta. */
  async _estoque(npc, id, n) {
    const loja = lojaDe(npc);
    const row = loja.itens.find((i) => i.id === id);
    if (!row || row.qtd === null) return;
    row.qtd = Math.max(0, row.qtd + n);
    await guardar(loja);
    if (this.cv.st().loja?.npc === npc.id) await this.cv.save({ loja: publica(npc, loja) });
  },
  async _registra({ hero, nome, img, total, volta }) {
    this.feitas = [{ id: foundry.utils.randomID(), quem: hero.name, nome, total, volta }, ...this.feitas].slice(0, 12);
    const text = `${hero.name} ${total < 0 ? 'comprou' : 'vendeu'} ${nome} por ${Math.abs(total)} z.`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: hero }), content: `<p>${esc(text)}</p>` }).catch((err) => fail('loja: chat', err));
    return { nome, img, total };
  },
  async desfaz(id) {
    const t = this.feitas.find((x) => x.id === id);
    if (!t || t.indo) return;
    t.indo = true;
    try {
      await t.volta();
      this.feitas = this.feitas.filter((x) => x !== t);
    } catch (err) {
      t.indo = false;
      ui.notifications.warn(err.message);
    }
  },
};
