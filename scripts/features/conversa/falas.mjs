/**
 * Falas prontas: o que o mestre escreveu antes, para mostrar na barra do NPC com um clique.
 * Ficam num diário que só o mestre tem permissão de abrir, como o conteúdo dos hexágonos. Os jogadores só recebem
 * uma fala quando ela é mostrada (configuração 'conversa', em conversa.mjs).
 */
import { MODULE_ID, esc, streamOn } from '../../util.mjs';
import { fail } from '../../core/log.mjs';
import { dress, movable } from '../leque/janela.mjs';

export const MAX_FALA = 240;
/** Como a fala aparece. */
export const EFEITOS = { '': 'Normal', impacto: 'Impacto', revelacao: 'Revelação', sussurro: 'Sussurro' };

const journal = () => game.journal?.find((e) => e.getFlag(MODULE_ID, 'falas'));
/** Quem diz: a ficha, quando existe; sem ficha, o nome. Narração não tem dono. */
export const ownerOf = (npc) => (npc ? npc.actor || `nome:${npc.name}` : '');

export const all = () => (game.user.isGM && !streamOn() ? journal()?.getFlag(MODULE_ID, 'lista') ?? [] : []);
async function store(list) {
  if (!game.user.isGM) return;
  const doc = journal() ?? await JournalEntry.create({
    name: 'Otherside · falas prontas',
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
    flags: { [MODULE_ID]: { falas: true, lista: [] } },
  });
  await doc.setFlag(MODULE_ID, 'lista', list);
}

/** As falas de um NPC como texto, uma por linha, para escrever várias de uma vez. */
export const asText = (npc) => all().filter((f) => f.de === ownerOf(npc)).map((f) => f.texto).join('\n');
/** Guarda o texto de volta. Fala que já existia mantém o efeito escolhido. */
export function fromText(list, npc, text) {
  const de = ownerOf(npc);
  const old = list.filter((f) => f.de === de);
  const lines = [...new Set(text.split('\n').map((t) => t.trim().slice(0, MAX_FALA)).filter(Boolean))];
  return [...list.filter((f) => f.de !== de), ...lines.map((texto) => old.find((f) => f.texto === texto) ?? { id: foundry.utils.randomID(), de, texto, efeito: '' })];
}
/** pairs: [npc, texto]. Só grava se algo mudou. */
export async function saveTexts(pairs) {
  const before = all();
  const after = pairs.reduce((list, [npc, text]) => fromText(list, npc, text), before);
  if (JSON.stringify(before) !== JSON.stringify(after)) await store(after);
}

const options = (now) => Object.entries(EFEITOS).map(([id, name]) => `<option value="${id}"${id === now ? ' selected' : ''}>${name}</option>`).join('');

/** O menu, só na tela do mestre. scene(): NPCs em cena, quem fala e a frase à mostra. play(npc, fala): mostra ou recolhe. */
export const Falas = {
  el: null,
  toggle(scene, play) {
    if (this.el) return this.close();
    const box = Object.assign(document.createElement('div'), { className: 'lq-ajuste cv-falas' });
    this.el = box;
    this.scene = scene;
    dress(box);
    box.innerHTML = `<header class="j-topo"><h1>Falas prontas</h1><button type="button" data-f="fechar" aria-label="Fechar">✕</button></header>
      <div class="j-corpo"><div class="cv-roteiro"></div>
        <details class="cv-escrever"><summary>Escrever fala</summary><div class="cv-nova"><textarea rows="2" maxlength="${MAX_FALA}" placeholder="Escreva uma fala" aria-label="Fala"></textarea>
          <select name="de" aria-label="Quem fala"></select><select name="efeito" aria-label="Efeito">${options('')}</select>
          <button type="button" data-f="mostrar">Mostrar</button><button type="button" data-f="guardar" class="is-main">Guardar</button></div></details></div>`;
    document.body.append(box);
    movable(box, box.querySelector('.j-topo'));
    const q = (sel) => box.querySelector(sel);
    const npcOf = (de) => scene().npcs.find((n) => ownerOf(n) === de) ?? null;
    const written = () => ({ texto: q('textarea').value.trim().slice(0, MAX_FALA), de: q('[name=de]').value, efeito: q('[name=efeito]').value });
    const act = async (ev) => {
      const b = ev.target.closest('[data-f]');
      if (!b) return;
      const line = all().find((f) => f.id === b.closest('[data-id]')?.dataset.id);
      const what = b.dataset.f;
      if (what === 'fechar') return this.close();
      if (what === 'dizer' && line) return play(npcOf(line.de), line);
      if (what === 'mostrar' && written().texto) return play(npcOf(written().de), written());
      if (what === 'tirar' && line) await store(all().filter((f) => f !== line));
      if (what === 'mudar' && line) {
        q('textarea').value = line.texto;
        q('[name=de]').value = line.de;
        q('[name=efeito]').value = line.efeito;
        box.dataset.muda = line.id;
        q('details').open = true;
        return q('textarea').focus();
      }
      if (what === 'guardar' && written().texto) {
        const id = box.dataset.muda;
        const next = { id: id || foundry.utils.randomID(), ...written() };
        await store(all().some((f) => f.id === id) ? all().map((f) => (f.id === id ? next : f)) : [...all(), next]);
        q('textarea').value = '';
        delete box.dataset.muda;
      }
      this.refresh();
    };
    box.addEventListener('click', (ev) => act(ev).catch((err) => fail('conversa: falas', err)));
    q('details').open = !all().length;
    this.refresh();
  },
  refresh() {
    if (!this.el) return;
    const { npcs, alvo, frase } = this.scene();
    const list = all();
    const who = [...npcs, null];
    const row = (f) => `<div class="cv-linha-fala${f.texto === frase && f.de === ownerOf(npcs.find((n) => n.id === alvo)) ? ' is-on' : ''}" data-id="${esc(f.id)}">
      <button type="button" data-f="dizer" title="Mostrar para todos"><span>${esc(f.texto)}</span>${f.efeito ? `<em>${EFEITOS[f.efeito] ?? ''}</em>` : ''}</button>
      <button type="button" data-f="mudar" aria-label="Editar" title="Editar">✎</button><button type="button" data-f="tirar" aria-label="Apagar" title="Apagar">✕</button></div>`;
    const group = (n) => {
      const lines = list.filter((f) => f.de === ownerOf(n));
      return lines.length ? `<h3>${esc(n?.name ?? 'Narração')}</h3>${lines.map(row).join('')}` : '';
    };
    this.el.querySelector('.cv-roteiro').innerHTML = who.map(group).join('') || '<p>Nenhuma fala guardada para quem está em cena.</p>';
    const de = this.el.querySelector('[name=de]');
    const now = de.value || ownerOf(npcs.find((n) => n.id === alvo) ?? npcs[0]);
    de.innerHTML = who.map((n) => `<option value="${esc(ownerOf(n))}"${ownerOf(n) === now ? ' selected' : ''}>${esc(n?.name ?? 'Narração')}</option>`).join('');
  },
  close() {
    this.el?.remove();
    this.el = null;
  },
};
