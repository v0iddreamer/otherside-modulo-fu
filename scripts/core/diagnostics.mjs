/**
 * Diagnóstico: confere, na instalação real, tudo que o Otherside usa do Foundry, do Fabula Ultima
 * e dos módulos opcionais (Azure, Sequencer). Não muda nada: só lê e mostra.
 *
 * Uso: AJUSTES, DIAGNÓSTICO (ou game.modules.get('otherside-modulo-fu').api.diagnose())
 * Resultado: tabela no console + janela com a lista (vermelho = algo que o módulo espera e não achou).
 *
 * Regra (revisão de arquitetura, 17/12): todo recurso alheio novo que o módulo passar a usar
 * ganha uma linha aqui. Assim uma atualização do Foundry ou do sistema aparece aqui primeiro,
 * e não no meio da sessão.
 */
import { Janela } from '../features/leque/janela.mjs';
import { MODULE_ID, esc } from '../util.mjs';
import { patched } from './patches.mjs';
import { recent } from './log.mjs';

/** Gravidade: 'erro' quebra uma parte do módulo; 'aviso' só desliga algo opcional. */
const ERR = 'erro';
const WARN = 'aviso';

const fn = (o, k) => typeof o?.[k] === 'function';
const protoOf = (cls) => cls?.prototype ?? null;

/** Procura um getter subindo a cadeia de protótipos. */
function getter(proto, key) {
  for (let p = proto; p; p = Object.getPrototypeOf(p)) {
    const d = Object.getOwnPropertyDescriptor(p, key);
    if (d) return d.get ?? null;
  }
  return null;
}

/** Cada item: [área, o que é, função que devolve true/false ou um texto (true com detalhe), gravidade]. */
function checks() {
  const fu = game.projectfu;
  const Combat = CONFIG.Combat?.documentClass;
  const Combatant = CONFIG.Combatant?.documentClass;
  const Token = CONFIG.Token?.objectClass;
  const azureOn = !!game.modules.get('fu-azure-compendia')?.active;
  const seqOn = !!game.modules.get('sequencer')?.active;
  const opt = (on) => (on ? ERR : WARN);
  const H = foundry.helpers?.Hooks ?? Hooks;

  let configurer = null;
  try {
    configurer = fu?.CheckConfiguration?.configure ? Object.getPrototypeOf(fu.CheckConfiguration.configure({ additionalData: {}, modifiers: [] })) : null;
  } catch (_e) {
    configurer = null;
  }

  return [
    // Foundry
    ['Foundry', 'versão 14', () => (game.release?.generation === 14 ? `v${game.version}` : false), ERR],
    ['Foundry', 'ApplicationV2 / DialogV2', () => !!foundry.applications?.api?.ApplicationV2 && !!foundry.applications?.api?.DialogV2, WARN],
    ['Foundry', 'CONFIG.queries (pedidos ao mestre)', () => typeof CONFIG.queries === 'object', WARN],
    ['Foundry', 'game.users.activeGM', () => 'activeGM' in (game.users ?? {}), WARN],
    ['Foundry', 'socket do módulo ("socket": true)', () => game.modules.get(MODULE_ID)?.socket === true, ERR],
    ['Foundry', 'Token#_refreshTarget (esconder setas de alvo)', () => fn(protoOf(Token), '_refreshTarget'), WARN],
    ['Foundry', 'canvas.interface.createScrollingText (esconder números)', () => !canvas?.ready || fn(canvas.interface, 'createScrollingText'), WARN],
    ['Foundry', 'canvas.canvasCoordinatesFromClient (cliques no mapa)', () => !canvas?.ready || fn(canvas, 'canvasCoordinatesFromClient'), WARN],
    ['Foundry', 'canvas.animatePan (câmera)', () => !canvas?.ready || fn(canvas, 'animatePan'), ERR],
    ['Foundry', 'grade hexagonal disponível', () => !canvas?.ready || 'isHexagonal' in (canvas.grid ?? {}), WARN],
    // Fabula Ultima
    ['Fabula Ultima', 'sistema projectfu ativo', () => (game.system?.id === 'projectfu' ? `v${game.system.version}` : false), ERR],
    ['Regras', 'Estudo de NPCs · LB p. 319 · 7/10/13', () => game.settings.get('projectfu','useRevisedStudyRule') === true, WARN],
    ['Regras', 'Crise · metade dos PV máximos', () => Number(game.settings.get('projectfu','optionCrisisMultiplier')) === 0.5, WARN],
    ['Fabula Ultima', 'Combat: startTurn / endTurn', () => fn(protoOf(Combat), 'startTurn') && fn(protoOf(Combat), 'endTurn'), ERR],
    ['Fabula Ultima', 'Combat: countTurnsLeft / getCurrentTurn', () => fn(protoOf(Combat), 'countTurnsLeft') && fn(protoOf(Combat), 'getCurrentTurn'), ERR],
    ['Fabula Ultima', 'Combat: isTurnStarted', () => !!getter(protoOf(Combat), 'isTurnStarted') || 'isTurnStarted' in (protoOf(Combat) ?? {}), ERR],
    ['Fabula Ultima', 'Combatant: faction', () => !!getter(protoOf(Combatant), 'faction'), ERR],
    ['Fabula Ultima', 'CheckConfiguration → setDefaultTargets', () => fn(configurer, 'setDefaultTargets') && fn(configurer, 'setTargets'), ERR],
    ['Fabula Ultima', 'ActionHandler (Guarda, Estudar…)', () => fn(fu, 'ActionHandler'), ERR],
    ['Fabula Ultima', 'Checks.attributeCheck (teste para todos)', () => fn(fu?.Checks, 'attributeCheck'), WARN],
    ['Fabula Ultima', 'NPC com função e patente (gerador escala o nível)', () => { const f = CONFIG.Actor?.dataModels?.npc?.schema?.fields; return !f || (!!f.role && !!f.rank && !!f.level); }, WARN],
    ['Fabula Ultima', 'Actor.rest (descanso no assentamento)', () => fn(CONFIG.Actor?.documentClass?.prototype, 'rest'), WARN],
    ['Fabula Ultima', 'ator Grupo com zênites (estalagem, recarga de PI)', () => { const f = CONFIG.Actor?.dataModels?.party?.schema?.fields; return !f || !!f.resources; }, WARN],
    ['Fabula Ultima', 'Laços na ficha (system.bonds)', () => { const f = CONFIG.Actor?.dataModels?.character?.schema?.fields; return !f || !!f.bonds; }, WARN],
    ['Fabula Ultima', 'Atividades de Acampamento (item optionalFeature)', () => !CONFIG.Item?.dataModels || !!CONFIG.Item.dataModels.optionalFeature, WARN],
    // remendos do próprio Otherside: conferem que foram aplicados
    ['Remendos', 'facção: herói sem token é do grupo', () => !!getter(protoOf(Combatant), 'faction')?._osc, ERR],
    ['Remendos', 'alvos sem token (setDefaultTargets)', () => !!configurer?.setDefaultTargets?._osc, ERR],
    ['Remendos', 'números do Foundry escondidos', () => !canvas?.ready || !!Object.getPrototypeOf(canvas.interface)?.createScrollingText?._osc, WARN],
    // opcionais
    ['Azure', 'fu-azure-compendia ativo', () => azureOn, WARN],
    ['Azure', 'pacote de adversários (gerador de encontros)', () => !azureOn || !!game.packs.get('fu-azure-compendia.adversaries'), WARN],
    ['Azure', 'Sequencer ativo', () => seqOn, opt(azureOn)],
    ['Azure', 'Sequencer carregado (Sequence)', () => !seqOn || typeof Sequence !== 'undefined', opt(azureOn)],
    ['Azure', 'ponte instalada no Hooks.callAll', () => !(azureOn && seqOn) || !!H.callAll?.__osc, opt(azureOn && seqOn)],
    ...[...patched].map(([id, r]) => ['Remendos', `aplicado: ${id}`, () => (r.ok ? true : false), WARN]),
    ['Outros', 'otherside-combat (V1) desligado', () => !game.modules.get('otherside-combat')?.active, ERR],
    ['Outros', 'otherside-combat-v2 (V2) desligado', () => !game.modules.get('otherside-combat-v2')?.active, ERR],
    ['Outros', 'fu-jrpg-combat (antigo) desligado', () => !game.modules.get('fu-jrpg-combat')?.active, ERR],
  ];
}

/** Roda tudo e devolve [{ area, item, ok, detail, level }]. */
export function runDiagnostics() {
  const out = [];
  for (const [area, item, test, level] of checks()) {
    let ok = false;
    let detail = '';
    try {
      const r = test();
      ok = r !== false && r !== null && r !== undefined;
      if (typeof r === 'string') detail = r;
    } catch (err) {
      ok = false;
      detail = `falhou ao conferir: ${err?.message ?? err}`;
    }
    out.push({ area, item, ok, detail, level });
  }
  return out;
}

/** Diagnóstico completo: console + janela. Devolve a lista. */
export async function diagnose({ dialog = true } = {}) {
  const rows = runDiagnostics();
  const mod = game.modules.get(MODULE_ID);
  const bad = rows.filter((r) => !r.ok);
  const errors = bad.filter((r) => r.level === ERR).length;
  console.groupCollapsed(`${MODULE_ID} | diagnóstico v${mod?.version ?? '?'}: ${errors} erro(s), ${bad.length - errors} aviso(s)`);
  console.table(rows.map((r) => ({ área: r.area, item: r.item, ok: r.ok ? '✔' : r.level === ERR ? '✖ ERRO' : '⚠ aviso', detalhe: r.detail })));
  console.groupEnd();

  if (dialog && foundry.applications?.api?.DialogV2) {
    const line = (r) => `<li>${r.ok ? '✔' : r.level === ERR ? '✖' : '⚠'} ${esc(r.area)} · ${esc(r.item)}${r.detail ? ` (${esc(r.detail)})` : ''}</li>`;
    const list = (title, items, open = true) => (items.length ? `<details${open ? ' open' : ''}><summary>${title} (${items.length})</summary><ul>${items.map(line).join('')}</ul></details>` : '');
    const head = `<p>OtherSide v${esc(mod?.version ?? '?')} · Foundry v${esc(game.version)} · ${esc(game.system?.id)} v${esc(game.system?.version)}</p>`;
    const sum = errors ? '<p><b>Algo que o módulo usa não foi encontrado.</b> Mande um print desta janela no projeto.</p>' : bad.length ? '<p><b>O essencial está certo.</b> Os avisos só desligam partes opcionais.</p>' : '<p><b>Tudo certo.</b></p>';
    const errs = recent.slice(-10).reverse().map((e) => `<li>${esc(e.at)} · ${esc(e.part)}: ${esc(e.msg)}</li>`).join('');
    const tail = errs ? `<details><summary>Últimos erros tolerados (${recent.length})</summary><ul>${errs}</ul></details>` : '';
    const table = list('Faltando', bad.filter((r) => r.level === ERR)) + list('Avisos', bad.filter((r) => r.level !== ERR)) + list('Conferidos', rows.filter((r) => r.ok), false);
    await Janela.prompt({ window: { title: 'Diagnóstico' }, position: { width: 620 }, classes: ['osc-diag'], content: head + sum + table + tail, ok: { label: 'Fechar' } }).catch(() => null);
  }
  return rows;
}

/** No ready do mestre: um aviso curto só se algo essencial falhar (nada aparece quando está tudo certo). */
export function quickCheck() {
  if (!game.user?.isGM) return;
  const errors = runDiagnostics().filter((r) => !r.ok && r.level === ERR);
  if (!errors.length) return;
  console.warn(`${MODULE_ID} | diagnóstico: ${errors.length} item(ns) essencial(is) não encontrado(s)`, errors.map((r) => `${r.area}: ${r.item}`));
}
