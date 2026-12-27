/** Janelas do mestre para preparar a viagem: ajustar um caminho e escrever um encontro. Só devolvem os dados. */
import { esc } from '../../util.mjs';
import { HAZARD_STATUS } from '../../fu.mjs';
import { TERRAINS, DICE, THREAT } from '../../explore-travel.mjs';
import { Janela } from '../leque/janela.mjs';
import { TAMANHOS } from './regras.mjs';
import { ATRIBUTOS } from './teste.mjs';

const opcao = (v, l, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(l)}</option>`;
const lido = (btn) => new foundry.applications.ux.FormDataExtended(btn.form).object;
const texto = (v, max = 60) => String(v ?? '').trim().slice(0, max);
/** O que pode haver no fim de um caminho novo. */
const DESTINOS = { '': 'Só um ponto no mapa', assentamento: 'Assentamento', masmorra: 'Masmorra', npc: 'NPC', ruina: 'Ruína para acampar', local: 'Local' };

/** Devolve o caminho ajustado (novo: tipo do lugar a criar no destino), 'apagar' ou null. */
export async function caminho(path, lugares, existe) {
  const marcas = path.pts.flatMap((p, i) => (p.d ? [i] : []));
  const linhas = marcas.map((i, n) => {
    const { d } = path.pts[i];
    return `<div class="vj-dia"><b>Dia ${n + 1}</b>
      <select name="t${i}" data-dia="${i}" aria-label="Terreno do dia ${n + 1}">${Object.entries(TERRAINS).filter(([k]) => k !== 'assentamento').map(([k, t]) => opcao(k, t.label, k === d.terrain)).join('')}</select>
      <select name="d${i}" aria-label="Ameaça do dia ${n + 1}">${DICE.map((x) => opcao(x, `${THREAT[x].toLowerCase().replace(/o$/, 'a')} · d${x}`, x === d.die)).join('')}</select>
      <label class="row" title="Perto de cidades e estradas vigiadas o dado não passa de d8"><input type="checkbox" name="c${i}" ${d.cap ? 'checked' : ''}> região próspera</label></div>`;
  }).join('');
  const res = await Janela.wait({
    window: { title: existe ? 'Ajustar caminho' : 'Novo caminho' }, position: { width: 560 }, rejectClose: false,
    content: `<div class="osc-exp-form"><label>Nome do caminho <input name="name" maxlength="40" value="${esc(path.name)}"></label>
      <label>Sai de <input name="from" maxlength="40" list="vj-lugares" value="${esc(path.from)}" placeholder="Raska"></label>
      <label>Chega em <input name="to" maxlength="40" list="vj-lugares" value="${esc(path.to)}" placeholder="Torre de Albris"></label>
      <datalist id="vj-lugares">${lugares.map((l) => `<option value="${esc(l.name)}"></option>`).join('')}</datalist>
      ${path.toK ? '' : `<label>No destino há <select name="novo">${Object.entries(DESTINOS).map(([k, l]) => opcao(k, l, !k)).join('')}</select></label>`}
      <div class="vj-dias-form">${linhas}</div></div>`,
    render: (_e, dlg) => {
      // o terreno sugere a ameaça; o mestre muda se quiser
      for (const s of dlg.element.querySelectorAll('[data-dia]')) s.addEventListener('change', () => { dlg.element.querySelector(`[name="d${s.dataset.dia}"]`).value = TERRAINS[s.value].die; });
    },
    buttons: [
      { action: 'save', label: 'Salvar', default: true, callback: (_e, btn) => lido(btn) },
      ...(existe ? [{ action: 'del', label: 'Apagar caminho', callback: () => 'apagar' }] : []),
      { action: 'cancel', label: 'Cancelar', callback: () => null },
    ],
  });
  if (!res || res === 'apagar') return res || null;
  const lugar = (nome) => lugares.find((l) => l.name === nome)?.k ?? '';
  const [from, to] = [texto(res.from, 40), texto(res.to, 40)];
  return {
    ...path, name: texto(res.name, 40) || path.name, from, to, fromK: lugar(from), toK: lugar(to), novo: res.novo || '',
    pts: path.pts.map((p, i) => (p.d ? { ...p, d: { terrain: res[`t${i}`], die: Number(res[`d${i}`]), cap: !!res[`c${i}`] } } : p)),
  };
}

/** Um encontro do próprio mestre, no mesmo formato de encontros.mjs. */
export async function escreverEncontro() {
  const atr = (nome, on) => `<select name="${nome}">${Object.entries(ATRIBUTOS).map(([k, l]) => opcao(k, l, k === on)).join('')}</select>`;
  const lugares = { estrada: 'Estrada e campo', mata: 'Bosque e floresta', altura: 'Colina e montanha', agua: 'Rio, mar e pântano', ermo: 'Deserto e gelo', ruina: 'Ruína' };
  const r = await Janela.wait({
    window: { title: 'Escrever um encontro' }, position: { width: 560 }, rejectClose: false,
    content: `<div class="osc-exp-form"><label>Nome <input name="nome" maxlength="40" autofocus></label>
      <label>O que os jogadores leem <textarea name="cena" rows="3" maxlength="240"></textarea></label>
      <label>Onde acontece <select name="em">${Object.entries(lugares).map(([k, l]) => opcao(k, l, k === 'estrada')).join('')}</select></label>
      <label>O que é <select name="tam">${[1, 2, 3].map((n) => opcao(n, `Perigo · ${TAMANHOS[n].join(' · ').toLowerCase()}`, n === 1)).join('')}${opcao(0, 'Descoberta')}</select></label>
      <label>Teste ${atr('a', 'dex')} ${atr('b', 'ins')}</label>
      <label>Dano de quem falha <select name="dano">${opcao('', 'nenhum')}${opcao(0, 'fraco', true)}${opcao(1, 'forte')}${opcao(2, 'intenso')}</select></label>
      <label>Condição de quem falha <select name="status">${opcao('', 'nenhuma', true)}${Object.entries(HAZARD_STATUS).map(([k, l]) => opcao(k, l)).join('')}</select></label>
      <label>Nota só do mestre <textarea name="nota" rows="2" maxlength="240"></textarea></label></div>`,
    buttons: [{ action: 'save', label: 'Guardar', default: true, callback: (_e, btn) => lido(btn) }, { action: 'cancel', label: 'Cancelar', callback: () => null }],
  });
  const nome = texto(r?.nome, 40);
  if (!nome) return null;
  const base = { nome, cena: texto(r.cena, 240) || nome, em: [r.em], nota: texto(r.nota, 240) };
  if (!Number(r.tam)) return { ...base, tipo: 'descoberta', tam: 1, premio: {} };
  return { ...base, tipo: 'perigo', tam: Number(r.tam), teste: [r.a, r.b], falha: { ...(r.dano === '' || r.dano === null ? {} : { dano: Number(r.dano) }), ...(r.status ? { status: r.status } : {}) } };
}
