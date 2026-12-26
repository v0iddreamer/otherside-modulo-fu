import { requireHost, opponents } from '../encounters/session.mjs';
import { MODULE_ID, esc, route, setting, forgeOn } from '../../util.mjs';
import { Encounters, THEMES } from '../encounters/encounter.mjs';
import { AZURE_HABITATS } from '../encounters/habitats.mjs';
import { HAZARD_STATUS, foesOf, NPC_INDEX_FIELDS, npcProfile } from '../../fu.mjs';
import { partyLevel, threatBand } from '../../rules/table.mjs';
import { ESPECIE as species } from './tabelas.mjs';
import { openForge } from './ui.mjs';
import { Janela } from '../leque/janela.mjs';
import { explorationMap, spawnEnemies } from '../../scenes.mjs';

const { esquecido: _night, ...PLACES } = THEMES;
let busy = false;
const forged = (a) => a.type === 'npc' && !!a.getFlag?.(MODULE_ID, 'forge');
const party = (c) =>
  Array.from(c?.combatants ?? [])
    .map((x) => x.actor)
    .filter((a) => a?.type === 'character');
function current() {
  const id = setting('staging')?.combat;
  const combat = (id && game.combats.get(id)) || game.combat;
  return combat?.scene?.id === canvas.scene?.id ? combat : null;
}
/** O combate desta cena que já pode receber criaturas: em preparação ou em andamento, fora do mapa de região. */
export function openArena() {
  const combat = current();
  return combat && !explorationMap(combat.scene) ? combat : null;
}
export async function addOpponents(combat, actors, summoned=false) {
  if (!game.user.isGM || !combat?.scene || !actors.length || actors.some((a) => a?.type !== 'npc'))
    throw Error('Selecione criaturas válidas.');
  requireHost();
  const scene = combat.scene;
  const tokens = await spawnEnemies(scene, actors, true, foesOf(combat).length, combat.getFlag?.(MODULE_ID,'attempt'));
  try {
    if (canvas.scene?.id !== scene.id || !game.combats.get(combat.id))
      throw Error('O encontro mudou. Abra a seleção novamente.');
    if(summoned)for(const t of tokens){
      const actor=t.actor;
      await actor.update({'system.resources.mp.value':actor.system.resources.mp.max});
      for(const id of Object.keys(HAZARD_STATUS))if(actor.statuses?.has(id))await actor.toggleStatusEffect(id,{active:false});
    }
    const created=await combat.createEmbeddedDocuments(
      'Combatant',
      tokens.map((t) => ({ tokenId: t.id, actorId: t.actorId, sceneId: scene.id, hidden: false })),
    );
    if(Array.isArray(created) && created.length!==tokens.length){
      if(created.length)await combat.deleteEmbeddedDocuments('Combatant',created.map(c=>c.id));
      throw Error('O rastreador recusou parte dos reforços.');
    }
  } catch (err) {
    await scene.deleteEmbeddedDocuments(
      'Token',
      tokens.map((t) => t.id),
    );
    throw err;
  }
  if (!combat.started) {
    const { arrange } = await import('../../staging.mjs');
    await arrange(combat, false);
  }
}
const option = (value, label, on = false) => `<option value="${esc(value)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
const plain = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const RANKS = { soldier: 'Soldado', elite: 'Elite', champion: 'Campeão', companion: 'Companheiro' };
const sourceOf = (a) => a.getFlag?.(MODULE_ID, 'enc')?.src ?? a._stats?.compendiumSource ?? a.flags?.core?.sourceId ?? null;
/** O sorteio batiza as cópias dele de "Nome · nv 7"; o nível já está no título do grupo. */
const nameOf = (a) => (a.getFlag?.(MODULE_ID, 'enc') ? a.name.replace(/ · nv \d+$/, '') : a.name);
const placesOf = (a) => {
  const id = String(a.azure ? a.uuid : sourceOf(a) ?? '').split('.').pop();
  const made = forged(a) ? a.getFlag(MODULE_ID, 'forge') : null;
  return [...(AZURE_HABITATS[id]?.[0].split(',') ?? []), made?.lugar?.replace(/^tema-/, ''), made?.draft?.theme, made?.draft?.place].filter(Boolean);
};

/**
 * Uma linha por criatura. A ficha do mundo vale mais que a do compêndio (é ela que o mestre pode ter ajustado),
 * e cópias idênticas da mesma origem aparecem uma vez. Fichas em keep nunca somem.
 */
export function tidy(creatures, keep = new Set()) {
  const seen = new Set();
  const world = [];
  const same = (a) => {
    const p = npcProfile(a);
    return `${plain(nameOf(a))}|${p.level}|${p.rank}`;
  };
  const known = new Set();
  for (const a of creatures) {
    if (a.azure) continue;
    const src = sourceOf(a);
    const twin = src && `${src}|${same(a)}|${a.system?.resources?.hp?.max}|${a.items?.size ?? 0}`;
    if (twin && seen.has(twin) && !keep.has(a.id)) continue;
    if (twin) seen.add(twin);
    known.add(same(a));
    world.push(a);
  }
  return [...world, ...creatures.filter((a) => a.azure && (keep.has(a.id) || !known.has(same(a))))];
}

export function rosterHtml(heroes, creatures, selected, counts, adding) {
  const group = partyLevel(heroes.filter((a) => selected.has(a.id)));
  const chips = heroes
    .map((a) => `<label class="j-ficha"><input type="checkbox" name="hero" value="${esc(a.id)}" data-level="${Number(a.system?.level?.value) || 1}" ${selected.has(a.id) ? 'checked' : ''}>${a.img ? `<img src="${esc(route(a.img))}" alt="" loading="lazy">` : ''}<span>${esc(a.name)}</span></label>`)
    .join('');
  const list = creatures
    .map((a) => ({ a, prof: npcProfile(a), name: nameOf(a) }))
    .sort((x, y) => x.prof.level - y.prof.level || x.name.localeCompare(y.name, 'pt-BR'));
  // nome repetido no mesmo nível: a pasta ou a origem diz qual é qual
  const twins = new Map();
  for (const { prof, name } of list) twins.set(`${prof.level}|${name}`, (twins.get(`${prof.level}|${name}`) ?? 0) + 1);
  let level = null;
  const rows = list.map(({ a, prof, name }) => {
    const from = a.azure ? 'Azure' : 'Mundo';
    const about = [prof.villain ? 'Vilão' : RANKS[prof.rank] ?? 'Especial', species[prof.species],
      twins.get(`${prof.level}|${name}`) > 1 ? a.folder?.name ?? from : ''].filter(Boolean).join(' · ');
    const head = prof.level === level ? '' : `<h4 data-nivel="${prof.level}">Nível ${prof.level}</h4>`;
    level = prof.level;
    return `${head}<div class="os-cri" data-origin="${from}" data-rank="${esc(prof.rank)}" data-level="${prof.level}" data-places="${esc(placesOf(a).join(' '))}">
      <button type="button" data-mais="${esc(a.id)}" title="Colocar no encontro">${a.img ? `<img src="${esc(route(a.img))}" alt="" loading="lazy">` : '<i></i>'}<span><b>${esc(name)}</b><small>${esc(about)}</small></span><em></em></button>
      <input type="number" name="copies" data-weight="${prof.soldiers}" data-id="${esc(a.id)}" min="0" step="1" value="${counts.get(a.id) ?? 0}" hidden></div>`;
  }).join('');
  const azure = creatures.some((a) => a.azure);
  return `<div class="os-roster"${adding ? ` data-grupo="${group}"` : ''}>
    <section>
      <div class="os-busca"><input type="search" placeholder="Buscar pelo nome" aria-label="Buscar criaturas">${forgeOn() ? '<button type="button" data-criar title="Abre a Forja com o que você escreveu na busca">Criar monstro</button>' : ''}</div>
      <div class="os-filtros">
        <select name="band" aria-label="Nível">${option('', 'Níveis')}${option('normal', 'Do nível do grupo')}${option('weak', 'Abaixo do grupo')}${option('above', 'Acima do grupo')}</select>
        <select name="rank" aria-label="Patente">${option('', 'Patentes')}${Object.entries(RANKS).slice(0, 3).map(([k, v]) => option(k, v)).join('')}</select>
        <select name="place" aria-label="Ambiente">${option('', 'Ambientes')}${Object.entries(PLACES).map(([k, v]) => option(k, v)).join('')}</select>
        ${azure ? `<select name="source" aria-label="Origem">${option('', 'Origens')}${option('Mundo', 'Só do mundo')}${option('Azure', 'Só da Azure')}</select>` : ''}
      </div>
      <div class="os-lista">${rows || `<p>Nenhuma criatura neste mundo. ${forgeOn() ? 'Use Criar monstro ou' : 'Crie um NPC na barra de atores ou'} ative o compêndio da Azure.</p>`}<p class="os-nada" hidden>Nenhuma criatura com esses filtros.${forgeOn() ? ' Criar monstro faz uma com o que você escreveu.' : ''}</p></div>
    </section>
    <aside>
      ${adding ? '' : `<h3>Heróis</h3><div class="j-fichas">${chips || '<p>Nenhum herói neste mundo.</p>'}</div>`}
      <h3>${adding ? 'Vão entrar' : 'No encontro'}</h3>
      <div class="os-grupo"></div>
      <output aria-live="polite"></output>
      ${adding ? '<small>Cada cópia entra no combate atual com PV próprios.</small>' : ''}
    </aside></div>`;
}

const HARD = [[-2, 'muito fácil'], [-1, 'fácil'], [0, 'normal'], [1, 'difícil'], [Infinity, 'acima do difícil']];
function filters(ev, dlg) {
  const root = (dlg?.element ?? ev?.target?.element)?.querySelector('.os-roster');
  if (!root) return;
  const get = (name) => root.querySelector(`[name=${name}]`)?.value ?? '';
  const rows = [...root.querySelectorAll('.os-cri')].map((el) => ({
    el, input: el.querySelector('[name=copies]'), name: el.querySelector('b').textContent, text: plain(el.querySelector('span').textContent), places: el.dataset.places.split(' '),
  }));
  const byId = new Map(rows.map((r) => [r.input.dataset.id, r]));
  const count = (r) => Math.max(0, Math.floor(r.input.valueAsNumber) || 0);
  const box = root.querySelector('.os-grupo');
  const heroes = () => [...root.querySelectorAll('[name=hero]:checked')];

  const sift = () => {
    const query = plain(root.querySelector('input[type=search]').value);
    const band = get('band');
    const [rank, place, source] = ['rank', 'place', 'source'].map(get);
    const chosen = heroes();
    const party = chosen.length ? chosen : [...root.querySelectorAll('[name=hero]')];
    const group = Math.max(Number(root.dataset.grupo) || 1, ...party.map((h) => Number(h.dataset.level)));
    const levels = new Set();
    for (const r of rows) {
      const d = r.el.dataset;
      const threat = band && threatBand(Number(d.level), group);
      const show = r.text.includes(query) && (!rank || d.rank === rank) && (!place || r.places.includes(place)) && (!source || d.origin === source)
        && (!band || (band === 'above' ? ['high', 'extreme'].includes(threat) : threat === band));
      r.el.hidden = !show;
      if (show) levels.add(d.level);
    }
    for (const h of root.querySelectorAll('[data-nivel]')) h.hidden = !levels.has(h.dataset.nivel);
    root.querySelector('.os-nada').hidden = levels.size > 0 || !rows.length;
  };
  const total = () => {
    let weight = 0;
    let n = 0;
    for (const r of rows) {
      const k = count(r);
      n += k;
      weight += k * Number(r.input.dataset.weight);
      r.el.classList.toggle('on', k > 0);
      r.el.querySelector('em').textContent = k ? `×${k}` : '';
    }
    const pcs = heroes().length;
    const soldiers = `${weight} ${weight === 1 ? 'soldado' : 'soldados'}`;
    root.querySelector('output').textContent = !n ? '' : pcs
      ? `${soldiers} para ${pcs} ${pcs === 1 ? 'herói' : 'heróis'}: ${HARD.find(([d]) => weight - pcs <= d)[1]}` : `Equivale a ${soldiers}`;
  };
  const group = () => {
    const chosen = rows.filter((r) => count(r) > 0);
    box.innerHTML = chosen.map((r) => {
      const id = esc(r.input.dataset.id);
      return `<div><b>${esc(r.name)}</b><button type="button" data-menos="${id}" aria-label="Tirar uma">−</button><input type="number" data-de="${id}" min="0" step="1" value="${count(r)}" aria-label="Quantidade de ${esc(r.name)}"><button type="button" data-mais="${id}" aria-label="Colocar mais uma">+</button></div>`;
    }).join('') || '<p>Clique nas criaturas da lista para colocar aqui.</p>';
    total();
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mais], [data-menos]');
    const r = b && byId.get(b.dataset.mais ?? b.dataset.menos);
    if (!r) return;
    r.input.value = Math.max(0, count(r) + (b.dataset.mais ? 1 : -1));
    group();
  });
  root.addEventListener('input', (e) => {
    const id = e.target.dataset.de;
    if (id) {
      byId.get(id).input.value = Math.max(0, Math.floor(e.target.valueAsNumber) || 0);
      return total();
    }
    if (e.target.name === 'hero') total();
    sift();
  });
  // Enter na busca não abre a arena sem querer
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input')) e.preventDefault();
  });
  sift();
  group();
}
const marked = (form) => ({
  heroes: [...form.querySelectorAll('[name=hero]:checked')].map((i) => i.value),
  copies: [...form.querySelectorAll('[name=copies]')].map((i) => [i.dataset.id, i.valueAsNumber]),
});
async function catalogue(keep) {
  const creatures = game.actors.filter((a) => a.type === 'npc');
  const pack = game.modules?.get && Encounters.azurePack();
  if (pack) {
    try {
      const index = await pack.getIndex({ fields: [...NPC_INDEX_FIELDS, 'img'] });
      for (const e of index) {
        if (e.type !== 'npc') continue;
        const uuid = e.uuid ?? `Compendium.${pack.collection}.Actor.${e._id}`;
        creatures.push({ id: uuid, uuid, name: e.name, img: e.img, system: e.system, azure: true });
      }
    } catch (err) {
      ui.notifications.warn('Índice Azure indisponível · ' + err.message);
    }
  }
  return tidy(creatures, keep);
}
export async function openRoster(preselect = null, source = null, copies = 1) {
  if (!game.user.isGM || busy) return;
  const scene = canvas?.scene;
  if (!scene) return ui.notifications.warn('Abra uma cena antes.');
  busy = true;
  try {
    requireHost();
    const combat = source || current();
    if (combat && combat.scene?.id !== scene.id) throw Error('Abra a cena do encontro.');
    const map = explorationMap(scene);
    if (map && combat?.started) throw Error('Encerre o combate que está em andamento no mapa antes de preparar a arena.');
    const adding = !!combat && !map;
    const { Explore } = await import('../../explore.mjs');
    const selected = new Set((combat ? party(combat) : Explore.heroes()).map((a) => a.id));
    const heroes = game.actors.filter((a) => a.type === 'character');
    if (!selected.size) for (const a of heroes) if (a.hasPlayerOwner) selected.add(a.id);
    const counts = new Map();
    if (map && combat)
      for (const c of foesOf(combat)) {
        const id = c.actor.id;
        counts.set(id, (counts.get(id) || 0) + 1);
      }
    if (preselect) counts.set(preselect.id, Math.max(copies, counts.get(preselect.id) || 0));
    let options;
    let choice;
    let making;
    do {
      making = null;
      const creatures = await catalogue(new Set(counts.keys()));
      options = new Map(creatures.map((a) => [a.id, a]));
      if (canvas.scene?.id !== scene.id) throw Error('A cena mudou. Reabra a seleção.');
      choice = await Janela.wait({
        window: { title: adding ? 'Adicionar criaturas' : 'Preparar combate' },
        position: { width: 780 },
        classes: ['j-larga'],
        render: (ev, dlg) => {
          filters(ev, dlg);
          const app = dlg ?? ev?.target;
          app?.element?.querySelector('[data-criar]')?.addEventListener('click', (e) => {
            making = { ...marked(e.target.form), frase: e.target.form.querySelector('input[type=search]').value };
            app.close();
          });
        },
        rejectClose: false,
        content: rosterHtml(heroes, creatures, selected, counts, adding),
        buttons: [
          { action: 'ok', label: adding ? 'Adicionar ao combate' : 'Abrir arena', default: true, callback: (_, b) => marked(b.form) },
          { action: 'cancel', label: 'Cancelar' },
        ],
      });
      if (!making) break;
      // a Forja abre no lugar desta janela; depois tudo volta como estava, com a criatura nova já marcada
      counts.clear();
      for (const [id, n] of making.copies) if (n > 0) counts.set(id, n);
      if (!adding) {
        selected.clear();
        for (const id of making.heroes) selected.add(id);
      }
      const made = await openForge({ frase: making.frase, escolher: true, herois: heroes.filter((a) => selected.has(a.id)) });
      if (made?.usar) counts.set(made.actor.id, made.copies);
    } while (making);
    if (!choice?.copies) return;
    if (canvas.scene?.id !== scene.id || (!source && current()?.id !== combat?.id))
      throw Error('O encontro mudou. Abra a seleção novamente.');
    const actors = [];
    for (const [id, n] of choice.copies) {
      if (!Number.isSafeInteger(n) || n < 0) throw Error('Use uma quantidade inteira não negativa por ficha.');
      if (!n) continue;
      const picked=options.get(id);
      const a=picked?.azure ? picked : game.actors.get(id);
      if (!picked || (!a?.azure && a?.type !== 'npc')) throw Error('Uma ficha saiu da biblioteca. Abra a seleção novamente.');
      for (let i = 0; i < n; i++) actors.push(a);
    }
    if (adding) {
      if (!actors.length) throw Error('Indique a quantidade de criaturas.');
      const resolved=actors.some(a=>a.azure) ? await opponents(actors.map(a=>a.uuid)) : actors;
      await addOpponents(combat, resolved);
      ui.notifications.info('Criaturas adicionadas · ' + actors.length);
      return true;
    }
    const chosen = heroes.filter((a) => choice.heroes.includes(a.id));
    if (!chosen.length && !actors.length) throw Error('Escolha pelo menos um participante.');
    const state = setting('staging');
    if (state?.scene && state.combat !== combat?.id)
      throw Error('Conclua a preparação em andamento antes de abrir outra arena.');
    const k = map ? Explore.partyHex() : null;
    await Explore._startCombat({
      heroes: chosen, actors: actors.map(a=>a.uuid), generated: !!actors.length,
      place: map ? Explore.terrainOf(k) : 'manual', night: map && Explore.clock().per>=2,
      replaceStage:map ? combat?.id : null,
    },null,k);
    return true;
  } catch (e) {
    ui.notifications.error('Encontro · ' + e.message);
    return false;
  } finally {
    busy = false;
  }
}
