/** Janelas do mestre: montar a conversa (lugar, cenário e NPCs) e ajustar o tamanho de uma imagem. */
import { MODULE_ID, esc, route, streamOn } from '../../util.mjs';
import { Janela, dress, movable } from '../leque/janela.mjs';
import { FIGURAS, figura } from './figuras.mjs';
import { asText, saveTexts } from './falas.mjs';

export const MAX_NPCS = 6;
export const VIDEO = /\.(webm|mp4|m4v|ogv|mov)(?:[?#]|$)/i;
const real = (src) => !!src && !src.includes('*') && !VIDEO.test(src) && !/icons\/svg\/(mystery-man|cowled|item-bag)\.svg/.test(src);
/** A imagem do ator que serve para a cena: o token e, sem ele, o retrato. Nada: entra uma sombra. */
export const npcArt = (actor, token = null) => [token?.texture?.src, actor?.prototypeToken?.texture?.src, actor?.img].find(real) ?? '';

/** falas e aberta só existem enquanto a janela está aberta: não vão para o estado que os jogadores recebem. */
const fresh = (data) => ({ id: foundry.utils.randomID(), actor: '', name: '', papel: '', img: '', figura: 'homem', ...data });
const fromActor = (actor, token = null) => fresh({ actor: actor.id, name: token?.name || actor.name, img: npcArt(actor, token), falas: asText({ actor: actor.id }) });
/** Abre os arquivos do Foundry, onde também se envia uma imagem do computador. */
export const pick = (current, done) => {
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  new FP({ type: 'image', current, callback: done }).render(true);
};
/** As sombras em grupos, para o mestre achar pela idade ou por quem é. */
const looks = (now) => {
  const groups = Map.groupBy(Object.entries(FIGURAS), ([, f]) => f[1]);
  return [...groups].map(([name, list]) => `<optgroup label="${name}">${list.map(([id, f]) => `<option value="${id}"${id === now ? ' selected' : ''}>${f[0]}</option>`).join('')}</optgroup>`).join('');
};
const row = (n) => `<div class="cv-linha" data-id="${esc(n.id)}">
  <button type="button" class="cv-foto" data-p="img" title="Trocar a imagem">${n.img ? `<img src="${esc(route(n.img))}" alt="">` : `<img class="cv-vulto" src="${esc(route(`modules/${MODULE_ID}/styles/sombras/${figura(n.figura)}.webp`))}" alt="">`}</button>
  <label><span>Nome</span><input type="text" data-k="name" maxlength="40" value="${esc(n.name)}"></label>
  <label><span>Quem é (opcional)</span><input type="text" data-k="papel" maxlength="50" value="${esc(n.papel)}"></label>
  <label><span>Aparência</span><select data-k="figura">${n.img ? '<option value="">Usar a imagem</option>' : ''}${looks(n.img ? '' : figura(n.figura))}</select></label>
  <button type="button" data-p="sai" aria-label="Tirar ${esc(n.name)}" title="Tirar da cena">✕</button>
  <label class="cv-ocultar"><input type="checkbox" data-k="oculto"${n.oculto ? ' checked' : ''}><span>Oculto dos jogadores</span></label>
  <details${n.aberta ? ' open' : ''}><summary>Falas prontas${n.falas ? ` (${n.falas.split('\n').filter((t) => t.trim()).length})` : ''}</summary>
    <textarea data-k="falas" rows="3" placeholder="Uma fala por linha. Só você vê, até mostrar." aria-label="Falas prontas de ${esc(n.name)}">${esc(n.falas)}</textarea></details></div>`;

/** Devolve { lugar, fundo, npcs } ou nada, se o mestre cancelar. preview(canvas, fundo) desenha o cenário no tema da mesa. */
export async function prepare(state, preview) {
  if (!game.user.isGM || streamOn()) return null;
  const draft = { lugar: state.lugar || canvas?.scene?.navName || canvas?.scene?.name || '', fundo: state.fundo, npcs: structuredClone(state.npcs).map((n) => ({ ...n, falas: asText(n) })) };
  const actors = game.actors.filter((a) => a.type === 'npc').sort((a, b) => a.name.localeCompare(b.name));
  const content = `<section class="cv-preparo">
    <div class="cv-duas"><canvas width="480" height="270" aria-label="Prévia do fundo no tema da mesa"></canvas>
      <div class="cv-cen"><label><span>Lugar</span><input type="text" name="lugar" maxlength="60" value="${esc(draft.lugar)}"></label>
        <span>Fundo: <b data-fundo></b></span><button type="button" data-p="fundo">Escolher fundo</button><button type="button" data-p="cena">Usar a cena</button></div></div>
    <h3>NPCs em cena</h3><div class="cv-lista"></div>
    <div class="cv-mais"><input type="search" name="busca" placeholder="Procurar NPC do mundo" aria-label="Procurar NPC do mundo"><select name="ator" aria-label="NPC do mundo"></select>
      <button type="button" data-p="ator">Adicionar</button><button type="button" data-p="tokens">Tokens selecionados</button><button type="button" data-p="novo">Sem ficha</button></div>
    <small>Os jogadores veem os nomes como estão aqui. Para esconder só o nome, escreva “???”.</small></section>`;
  const ok = await Janela.wait({
    window: { title: state.on ? 'Editar conversa' : 'Preparar conversa' }, position: { width: 660 }, content, rejectClose: false,
    buttons: [{ action: 'ok', label: state.on ? 'Aplicar' : 'Começar', default: true, callback: () => true }, { action: 'cancel', label: 'Cancelar', callback: () => false }],
    render: (event, dialog) => {
      const app = dialog ?? event.target;
      const root = app.element.querySelector('.cv-preparo');
      /** A janela cresce quando a lista cresce: sobe o bastante para os botões não saírem da tela. */
      const inside = () => {
        const box = app.element?.getBoundingClientRect(); // o aviso do navegador pode chegar com a janela já fechada
        if (box?.bottom > innerHeight - 8) app.setPosition?.({ top: Math.max(8, Math.round(innerHeight - 8 - box.height)) });
      };
      const q = (sel) => root.querySelector(sel);
      const list = () => {
        q('.cv-lista').innerHTML = draft.npcs.map(row).join('') || '<p>Ninguém ainda. Adicione abaixo.</p>';
        q('[data-fundo]').textContent = draft.fundo ? decodeURIComponent(draft.fundo.split('/').pop()) : 'o da cena aberta';
        inside();
      };
      const scenery = () => {
        list();
        preview?.(q('canvas'), draft.fundo);
      };
      const search = () => {
        const text = q('[name=busca]').value.trim().toLocaleLowerCase('pt-BR');
        const found = actors.filter((a) => a.name.toLocaleLowerCase('pt-BR').includes(text));
        q('[name=ator]').innerHTML = found.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') || '<option value="">Nenhum NPC</option>';
      };
      const add = (...people) => {
        const room = MAX_NPCS - draft.npcs.length;
        if (people.length > room) ui.notifications.info(`Cabem ${MAX_NPCS} NPCs na cena.`);
        const oculto = state.on && draft.npcs.length > 0 && draft.npcs.every((n) => n.oculto); // com todos ocultos, quem chega no meio da cena não se entrega
        draft.npcs.push(...people.slice(0, Math.max(0, room)).map((n) => ({ ...n, oculto })));
        list();
      };
      const of = (node) => draft.npcs.find((n) => n.id === node.closest('[data-id]')?.dataset.id);
      root.addEventListener('keydown', (ev) => {
        // Enter num campo não começa a cena sem querer
        if (ev.key !== 'Enter' || !ev.target.matches('input')) return;
        ev.preventDefault();
        if (ev.target.name === 'busca') q('[data-p=ator]').click();
      });
      root.addEventListener('input', (ev) => {
        const t = ev.target;
        if (t.name === 'lugar') draft.lugar = t.value.trim();
        if (t.name === 'busca') search();
        const n = of(t);
        if (!n || !t.dataset.k) return;
        if (t.dataset.k === 'oculto') n.oculto = t.checked;
        else if (t.dataset.k === 'falas') n.falas = t.value;
        else if (t.dataset.k !== 'figura') n[t.dataset.k] = t.value.trim();
        else if (t.value) {
          Object.assign(n, { figura: t.value, img: '' });
          list();
        }
      });
      root.addEventListener('toggle', (ev) => {
        const n = of(ev.target);
        if (n) n.aberta = ev.target.open;
        inside();
      }, true);
      root.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-p]');
        if (!b) return;
        ev.preventDefault();
        const n = of(b);
        const act = {
          fundo: () => pick(draft.fundo, (path) => { draft.fundo = path; scenery(); }),
          cena: () => { draft.fundo = ''; scenery(); },
          img: () => pick(n.img, (path) => { n.img = path; list(); }),
          sai: () => { draft.npcs = draft.npcs.filter((x) => x !== n); list(); },
          novo: () => add(fresh({ name: 'Desconhecido', figura: ['homem', 'mulher', 'idoso', 'moca', 'encapuzado', 'menino'][draft.npcs.length % 6] })),
          ator: () => { const a = game.actors.get(q('[name=ator]').value); if (a) add(fromActor(a)); },
          tokens: () => {
            const chosen = (canvas?.tokens?.controlled ?? []).filter((t) => t.actor && t.actor.type !== 'character');
            if (!chosen.length) return ui.notifications.info('Selecione no mapa os tokens dos NPCs.');
            add(...chosen.map((t) => ({ ...fromActor(t.actor, t.document), actor: t.document?.actorId ?? t.actor.id })));
          },
        }[b.dataset.p];
        act?.();
      });
      scenery();
      search();
    },
  });
  if (ok !== true) return null;
  for (const n of draft.npcs) n.name ||= 'Desconhecido';
  await saveTexts(draft.npcs.map((n) => [n, n.falas ?? '']));
  return { ...draft, npcs: draft.npcs.map(({ falas: _falas, aberta: _aberta, ...n }) => n) };
}

/** Tamanho, lado e altura de uma pessoa, com a cena ao vivo atrás. Devolve o ajuste ou nada. */
export function adjust(name, now, show) {
  document.querySelector('.cv-ajuste [data-a=fechar]')?.click();
  const box = Object.assign(document.createElement('div'), { className: 'lq-ajuste cv-ajuste' });
  dress(box);
  const slider = (k, label, min, max) => `<label><span>${label}</span><input type="range" name="${k}" min="${min}" max="${max}" step="1"></label>`;
  box.innerHTML = `<header class="j-topo"><h1>Ajustar ${esc(name)}</h1></header><div class="j-corpo">
    ${slider('s', 'Tamanho', 50, 200)}${slider('x', 'Lado', -40, 40)}${slider('y', 'Altura', -40, 40)}</div>
    <footer class="j-pe"><button type="button" data-a="auto">Automático</button><span></span><button type="button" data-a="fechar">Cancelar</button><button type="button" data-a="salvar" class="is-main">Salvar</button></footer>`;
  document.body.append(box);
  movable(box, 'conversa');
  const input = Object.fromEntries([...box.querySelectorAll('input')].map((node) => [node.name, node]));
  // para a direita e para cima, como a pessoa espera ver a figura andar
  const fill = (v) => { input.s.value = v.s * 100; input.x.value = -v.x * 100; input.y.value = v.y * 100; };
  const read = () => ({ s: input.s.value / 100, x: -input.x.value / 100, y: input.y.value / 100 });
  fill(now);
  return new Promise((done) => {
    box.addEventListener('input', () => show(read()));
    box.addEventListener('click', (ev) => {
      const a = ev.target.closest('button')?.dataset.a;
      if (a === 'auto') {
        fill({ s: 1, x: 0, y: 0 });
        show(read());
      }
      if (a !== 'fechar' && a !== 'salvar') return;
      box.remove();
      done(a === 'salvar' ? read() : null);
    });
  });
}
