import { library } from './collections.mjs';
import { recommend, byEnvironment } from './visual-profile.mjs';
import { manage, browseLibrary, artFields, applyChoice } from './visual-ui.mjs';
import { artButtons } from './art.mjs';
import { profiles } from './catalog.mjs';
import { openRoster } from './roster.mjs';
import { interpret, importDraft, promptFor } from './oracle.mjs';
import { MODULE_ID, esc, route, forgeOn } from '../../util.mjs';
import { DMG_TYPES_PT as damage, HAZARD_STATUS as status } from '../../fu.mjs';
import { TERRAINS } from '../../explore-travel.mjs';
import { THEMES } from '../encounters/encounter.mjs';
import {
  forge,
  statusOptions,
  roles,
  species,
  ranks,
  levels,
  attrs,
  types,
  bosses,
  skills,
  options,
  spellList, npcSpells,
} from './rules.mjs';
import { adapt, saveCreature, spellDetail } from './actor.mjs';

const places = { ...Object.fromEntries(Object.entries(TERRAINS).map(([k, t]) => [k, t.label])), masmorra: 'Masmorra' };
const list = (arr) => Object.fromEntries(arr.map((v) => [v, v]));
const labels = { dex: 'DES', ins: 'AST', mig: 'VIG', wlp: 'VON' };
const shuffle = (arr) => {
  const pool = [...arr];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
};
export function initial(enc = {}) {
  return {
    name: '',
    traits: '',
    img: '', tokenImg:'', cutinArt:'',
    method: 'quick',
    level: levels.find((x) => x >= (enc.group ?? 5)) ?? 60,
    role: 'sentinel',
    species: 'construct',
    rank: 'soldier',
    x: 3,
    damage: 'physical',
    strongDamage: 'physical',
    attack: '',
    extraAttacks: [],
    strong: '',
    skills: [],
    negative: false,
    boss: 'life',
    villain: '',
    spell: 'Glacies',
    ranged: false,
    theme: enc.theme?.id ?? '',
    place: enc.place ?? '',
    publish: false,
    dice: [8, 8, 8, 8],
    steps: ['mig', 'ins', 'dex'],
    priority: ['fire', 'bolt', 'ice', 'air', 'light', 'dark', 'earth', 'poison', 'physical'],
    vulnerable: [],
    routine: '',
    manual: '',
    primary: 'dex',
    secondary: 'mig',
    clock: '',
    segments: 6,
    sequence: '',
    crisisMove: '',
  };
}
const button = (key, label) => `<button type="button" data-forge="${key}">${label}</button>`;
const stats = (values) =>
  `<div class="osf-stats">${Object.entries(values)
    .map(([k, v]) => `<span>${k}<b>${esc(v)}</b></span>`)
    .join('')}</div>`;
export function preview(d, src, enc = {}) {
  if (src) {
    try {
      const a = adapt(src, d.level, d.name);
      return `<h3>Adaptação aproximada</h3>${stats({ PV: a.hp, PM: a.mp, Testes: a.checks, Dano: a.damage })}
   <p>Testes e dano mostram a variação sobre a ficha original. Mantém atributos e patente. Confira os efeitos especiais, danos fixos, partes e habilidades antes de usar. Bestiário I, pp. 80–83.</p>`;
    } catch (e) {
      return esc(e.message);
    }
  }
  const m = forge(d);
  if (m.errors.length) return `<p class="osf-error">${m.errors.map(esc).join('<br>')}</p>`;
  const [dex, ins, mig, wlp] = m.a;
  return `<small>${esc(species[d.species])} · ${ranks[d.rank]} · ${d.method === 'quick' ? roles[d.role] : 'Livro Básico'} · NV ${d.level}${d.villain ? ' · Vilão ' + { minor: 'Menor', major: 'Maior', supreme: 'Supremo' }[d.villain] : ''}</small>
 <h3>${esc(d.name || 'Nova criatura')}</h3>
 <p>${esc(d.traits)}</p>
 ${stats({ PV: m.maxHP, Crise: m.crisis, PM: m.maxMP, INI: m.init })}
 ${stats({ DES: 'd' + dex, AST: 'd' + ins, VIG: 'd' + mig, VON: 'd' + wlp })}
 ${stats({ DEF: dex + m.df, DEFM: ins + m.mf, Precisão: '+' + m.acc, Magia: '+' + m.mag })}
 <p>${m.n} turno(s) · ${m.n} soldado(s) · ${d.skills.length}/${m.count} poderes livres usados</p>
 ${enc.group && (d.level < enc.group || d.level > enc.group + 5) ? '<p class="osf-error">Fora da faixa padrão deste encontro.</p>' : ''}
 ${d.skills.includes('ambush') ? '<p>1ª rodada · Emboscada eleva DES de d' + dex + ' para d' + Math.min(12, dex + 2) + ' (máximo d12).</p>' : ''}
 <h4>Afinidades</h4>
 ${[-1, 1, 2]
   .map((v) =>
     Object.keys(m.aff)
       .filter((k) => m.aff[k] === v)
       .map((k) => `<span class="osf-chip v${v}">${{ '-1': 'VU', 1: 'RS', 2: 'IM' }[v]} · ${damage[k]}</span>`)
       .join(''),
   )
   .join('')}
 ${m.immune.length ? '<p>Imunidades · ' + m.immune.map((k) => status[k]).join(', ') + '</p>' : ''}
 <h4>Ataques · ${m.attacks.length}</h4>
 ${m.attacks
   .map(
     (a) =>
       `<p><b>${esc(a.name)}</b> · ${a.hit
         .split(' ')
         .map((k) => labels[k])
         .join(
           ' + ',
         )} + ${m.acc} vs ${a.defense === 'mdef' ? 'DEFM' : 'DEF'}<br>RA + ${a.damage + m.damage} · ${damage[a.type]} · ${a.range === 'ranged' ? 'À distância' : 'Corpo a corpo'} ${a.multi === 2 ? '· Multi (2)' : ''}</p>`,
   )
   .join('')}
 ${m.magic.length ? '<h4>Feitiços · '+m.magic.length+'</h4>' : ''}
 ${m.magic.map((k) => '<p>' + esc(k) + ' · '+esc(spellDetail(k,d)||'ProjectFU')+'</p>').join('')}
 <h4>Poderes e lembretes</h4>${m.notes.map((t) => '<p>' + esc(t) + '</p>').join('')}
 ${d.clock ? '<p>Relógio manual · '+esc(d.clock)+' · '+esc(String(d.segments))+' seções</p>' : ''}
 <p>${esc(d.routine)}</p><p>${esc(d.manual)}</p>
 <details><summary>Cálculos e fontes</summary>
 PV · (2 × ${d.level} + 5 × ${mig} + ${m.hp}) × ${m.n}<br>
 PM · (${d.level} + 5 × ${wlp} + ${m.mp}) × ${d.rank === 'champion' ? 2 : 1}<br>
 ${m.sources.join('<br>')}</details>`;
}

function visualSummary(d){
  if(!d.img&&!d.tokenImg&&!d.cutinArt)return '';
  return '<div class="osv-summary">'+[['Token',d.tokenImg||d.img],['Retrato',d.img],['Apresentação',d.cutinArt||d.img]].map(([label,path])=>
    `<div>${path?`<img alt="" title="${esc(path)}" src="${esc(route(path))}">`:'—'}<small>${label}</small></div>`).join('')+'</div>';
}

export function openForge(enc = {}, original = null) {
  if (!game.user.isGM) return;
  if (!forgeOn()) return ui.notifications.info('A Forja de Criaturas está desligada. Para religar: Configurações do OtherSide, Usar a Forja de Criaturas.');
  let d = initial(enc),
    src = null,
    busy = false;
  const locks = new Set();
  let concept = '',
    response = '',
    message = '',
    opened = false,
    undo = null;
  let suggested=[],previousImg=null,lastResult=null;
  function resetArt(){
    suggested=[];
    previousImg=null;
    lastResult=null;
  }
  const areas={...THEMES,campo:'Campo',masmorra:'Masmorra'};
  const artPanel=()=>`<div class="os-art">
      <div class="os-art-head"><strong>Arte da criatura</strong><small>Biblioteca local</small></div>
      <div class="osf-grid">${button('browse','Explorar coleção')}${button('manage','Gerenciar coleções')}</div>
      ${previousImg?button('restoreArt','Desfazer troca de arte'):''}
      ${suggested.length?'<small>Sugestões · clique para escolher onde aplicar</small><div class="os-art-grid">'+artButtons(suggested,d.img)+'</div>'
        :lastResult?'<small>Sem arte compatível. Confira as coleções ou escolha outro arquivo.</small>':''}
      <details><summary>Caminhos de arte</summary>${input('tokenImg','Token · usa o retrato se vazio')}${input('cutinArt','Apresentação · usa o retrato se vazia')}</details>
      <small>Artes de <a href="https://www.akashics.moe/" target="_blank" rel="noopener">Ækashics</a> e Tyler Warren · conforme coleção</small>
    </div>`;
  const oracle = () => `<details class="os-oracle" ${opened ? 'open' : ''}>
    <summary>✦ Oráculo · descrever criatura</summary>
    <small>${profiles.length} perfis locais por palavras-chave. Só os efeitos presentes na ficha são aplicados. Gere novamente para variar o perfil. Fixe função, espécie ou patente para mantê-las. A proposta preserva retrato, tema e lugar.</small>
    <textarea data-oracle="concept" maxlength="1500" rows="3" aria-label="Conceito" placeholder="Cavaleiro morto-vivo de gelo que protege ruínas. Chefe para quatro heróis de nível 6.">${esc(concept)}</textarea>
    <div class="osf-grid">${button('suggest', 'Gerar proposta')}${button('example', 'Usar exemplo')}</div>
    <div class="osf-grid">${select('theme','Ambiente',{'':'Usar lugar',...THEMES})}${button('environment','Gerar pelo ambiente')}</div>
    <div class="os-oracle-msg" role="status">${esc(message)}</div>

    <details><summary>Usar ChatGPT manualmente</summary>
    <small>Copie o conceito, as opções e o contexto do encontro. Envie por conta própria e cole abaixo a resposta JSON.</small>
    ${button('copy', 'Copiar prompt')}
    <textarea data-oracle="response" rows="3" maxlength="6000" aria-label="Resposta JSON" placeholder="Cole o JSON aqui">${esc(response)}</textarea>
    ${button('import', 'Validar e importar')}</details>
    ${undo ? button('undo', 'Restaurar rascunho anterior') : ''}
  </details>`;
  const load = (a) => {
    resetArt();
    undo = null;
    message = '';
    opened = false;
    const saved=a.getFlag(MODULE_ID,'forge');
    const draft=saved?.adapted ? null : saved?.draft;
    src = draft ? null : a;
    d = draft
      ? { ...structuredClone(draft), publish: false, name: a.name + ' · variante' }
      : { ...initial(enc), name: a.name + ' · cópia', level: a.system.level.value };
  };
  if (original) load(original);
  const select = (key, label, items, value = d[key]) =>
    `<label>${label}<select data-field="${key}">${Object.entries(items)
      .map(([k, v]) => `<option value="${esc(k)}" ${String(value) === k ? 'selected' : ''}>${esc(v)}</option>`)
      .join('')}</select></label>`;
  const input = (key, label, type = 'text') =>
    `<label>${label}<input type="${type}" data-field="${key}" value="${esc(d[key] ?? '')}"></label>`;
  const toggle = (key, label, on = d[key]) =>
    `<label class="osf-check"><input type="checkbox" data-field="${key}" ${on ? 'checked' : ''}>${esc(label)}</label>`;
  function editor() {
    const q = d.method === 'quick',
      r = q ? d.role : 'base',
      m = src ? {} : forge(d);
    const library = Object.fromEntries(
      game.actors.filter((a) => a.type === 'npc' && a.getFlag(MODULE_ID, 'forge')).map((a) => [a.id, a.name]),
    );
    return `${button('roster', 'Adicionar criaturas salvas ao combate')}${src ? '' : oracle()+artPanel()}<div class="osf-grid">${select('library', 'Biblioteca · carregar uma cópia', { '': 'Escolha ou arraste um NPC', ...library })}${button('new', 'Nova criatura')}</div>
  <small>Arraste um NPC para adaptar. A biblioteca recupera o rascunho original, sem edições posteriores da ficha.</small>
  <div class="osf-grid">${input('name', 'Nome')}${src ? input('level', 'Nível da cópia', 'number') : select('method', 'Método', { quick: 'Bestiário · Rápido', base: 'Livro Básico' })}</div>
  ${
    src
      ? '<p>Revise a cópia na ficha antes de adicioná-la às listas de encontros.</p>'
      : `
  <div class="osf-grid">${q ? select('role', 'Função', roles) : ''}${select('species', 'Espécie', species)}${select('rank', 'Patente', ranks)}
  ${d.rank === 'champion' ? select('x', 'Soldados · limite do sistema', list([1, 2, 3, 4, 5, 6])) : ''}
  ${q ? select('level', 'Nível', list(levels)) : input('level', 'Nível · 5 a 60', 'number')}
  ${select('villain', 'Vilão', { '': 'Não', minor: 'Menor', major: 'Maior', supreme: 'Supremo' })}</div>
  ${input('traits', 'Quatro traços, separados por vírgulas')}${input('img', 'Retrato · caminho no Foundry')}
  ${
    q
      ? `<div class="osf-locks">${['role', 'species', 'rank'].map((k, i) => toggle('lock-' + k, ['Fixar função', 'Espécie', 'Patente'][i], locks.has(k))).join('')}</div>${button('roll', 'Sortear perfil e afinidades')}`
      : `
  <h4>Dados iniciais · Básico, p. 302</h4><div class="osf-grid">${attrs.map((k, i) => select('dice-' + i, labels[k], list([6, 8, 10, 12]), d.dice[i])).join('')}
  ${d.steps.map((v, i) => (d.level >= 20 * (i + 1) ? select('steps-' + i, 'Aumento · NV ' + 20 * (i + 1), labels, v) : '')).join('')}</div>
  <details><summary>Vulnerabilidades adicionais</summary>${types.map((k) => toggle('vulnerable-' + k, damage[k], d.vulnerable.includes(k))).join('')}</details>`
  }
  <h4>Ataques e afinidades</h4>
  ${['sentinel', 'saboteur'].includes(r) ? select('onHit', 'Condição ao acertar o ataque normal', statusOptions(r), d.onHit ?? 'slow') + (r === 'saboteur' ? '<small>Envenenado ou Furioso exige uma vulnerabilidade adicional. A prévia já inclui esse custo.</small>' : '') : ''}
  <div class="osf-grid">${!q ? select('primary', 'Primeiro dado', labels) + select('secondary', 'Segundo dado', labels) : ''}${input('attack', 'Ataque normal')}${select('damage', 'Dano', damage)}
  ${q && (['brute', 'sentinel'].includes(r) || d.skills.some((k) => ['huntStrong', 'disruptStrong'].includes(k))) ? input('strong', 'Ataque forte') + select('strongDamage', 'Dano forte', damage) + (r === 'brute' ? '' : toggle('strongRanged', 'Forte à distância')) : ''}
  ${select('priority', 'Primeira afinidade livre', damage, d.priority[0])}${toggle('ranged', 'Normal à distância')}</div>
  ${
    q
      ? '<small>' +
        (['hunter', 'saboteur'].includes(r)
          ? 'Para um segundo ataque, escolha Ataque forte em Poderes.'
          : ['brute', 'sentinel'].includes(r)
            ? 'A função inclui dois ataques.'
            : 'A função inclui um ataque básico e magia.') +
        ' Para montar outros ataques, use Livro Básico.</small>'
      : `<small>Livro Básico, p. 303 · Cada ataque adicional começa com RA + 5. Os poderes de ataque acima da base ficam no ataque normal.</small>
  ${(d.extraAttacks ?? [])
    .map(
      (a, i) => `<fieldset><legend>Ataque ${i + 2}</legend><div class="osf-grid">
  <label>Nome<input type="text" data-field="extra-${i}-name" value="${esc(a.name)}"></label>
  ${select('extra-' + i + '-range', 'Alcance', { melee: 'Corpo a corpo', ranged: 'À distância' }, a.range)}
  ${select('extra-' + i + '-first', 'Primeiro dado', labels, a.first)}${select('extra-' + i + '-second', 'Segundo dado', labels, a.second)}
  ${select('extra-' + i + '-type', 'Dano', damage, a.type)}${button('delAttack-' + i, 'Remover ataque')}</div></fieldset>`,
    )
    .join('')}
  ${button('addAttack', 'Adicionar ataque básico')}`
  }
  ${button('shuffle', 'Variar afinidades livres')}
  ${q && r === 'brute' && d.rank !== 'champion' ? toggle('temper', 'Mau humor · +5 de dano normal em Crise em vez de +10 PV') : ''}
  <h4>Escolhas de poderes · ${d.skills.length} / ${m.count ?? '—'}</h4>
  <small>Seleção parcial. Os valores numéricos já estão incluídos na prévia. Confira quais efeitos exigem controle manual.</small>
  ${q ? toggle('negative', 'Desvantagem · Lento nos aliados ao sair à força ou cair a 0 PV') : ''}
  ${q && d.rank === 'champion' ? select('boss', 'Habilidade de chefe', Object.fromEntries(Object.entries(bosses).map(([k, b]) => [k, b[0]]))) : ''}
  ${options[r]
    .filter((k) => k !== 'hp')
    .map((k) => toggle('skills-' + k, skills[k], d.skills.includes(k)))
    .join('')}
  ${!q ? select('hpTimes', 'Mais PV · aplicações', list(Array.from({ length: Math.max(1, m.count ?? 0) + 1 }, (_, i) => i)), d.skills.filter((k) => k === 'hp').length) : ''}
  ${q ? button('pick', 'Sortear poderes compatíveis') : ''}
  ${['mage', 'support'].includes(r) || d.skills.includes('cast') ? select('spell', q ? 'Feitiço inicial' : 'Feitiço · +10 PM', list(spellList(r, d.level))) : ''}
  ${['mage','support'].includes(r) ? select('spell2','Segundo feitiço',{'':'Manter +10 PM',...list(spellList(r,d.level))},d.spell2||'') : ''}
  ${r==='mage' && d.skills.includes('repertoire') ?
    select('extraSpell','Repertório adicional',list(spellList('repertoire',d.level)),d.extraSpell??'Drain Spirit') +
    select('extraSpell2','Segundo adicional',{'':'Manter +10 PM',...list(spellList('repertoire',d.level))},d.extraSpell2||'') : ''}
  ${m.magic?.some(k=>npcSpells.includes(k)) ? select('spellDamage','Dano dos sopros e roubos',damage,d.spellDamage??d.damage) : ''}
  ${m.magic?.includes('Sopro Amaldiçoado') ? select('curseStatus','Condição do sopro',statusOptions('mage'),d.curseStatus??'weak') : ''}
  <details><summary>Relógio do mestre</summary><div class="osf-grid">${input('clock', 'Nome opcional')}${select('segments', 'Seções', list([4, 5, 6, 7, 8, 9, 10, 11, 12]))}</div><small>Controle manual. Mostre o progresso à mesa. Colapso já recebe relógio próprio.</small></details>
  <h4>Rotina do mestre</h4>
  ${input('sequence', 'Turnos em ciclo · N normal, F forte, M magia, G guarda')}
  ${select('crisisMove', 'Em Crise · sugestão prioritária', { '': 'Seguir ciclo', N: 'Ataque normal', F: 'Ataque forte', M: 'Magia', G: 'Guarda' })}
  ${input('routine', 'Instruções táticas')}${input('manual', 'Anotação do mestre · sem efeito automático')}
  <h4>Encontros</h4><div class="osf-grid">${select('place', 'Lugar', { '': 'Nenhum', ...places })}${select('theme', 'Tema', { '': 'Nenhum', ...THEMES })}</div>
  ${d.place || d.theme ? toggle('publish', 'Permitir sorteio em encontros de ' + [places[d.place], THEMES[d.theme]].filter(Boolean).join(' e ')) + '<small>Opcional. Desmarcado, salva apenas a ficha. Marcado, a criatura poderá aparecer em cada lista selecionada.</small>' : '<small>Apenas a ficha será criada. Escolha um lugar ou tema para habilitar o sorteio em encontros.</small>'}`
  }`;
  }
  return foundry.applications.api.DialogV2.wait({
    window: { title: 'OtherSide · Forja de Criaturas' },
    position: { width: 870 },
    content: '<div class="osf"><section></section><aside></aside></div>',
    buttons: [{ action: 'close', label: 'Fechar', default: true }],
    render: (ev, dialog) => {
      const app = dialog ?? ev.target,
        root = app.element.querySelector('.osf'),
        left = root.querySelector('section'),
        right = root.querySelector('aside');
      function choose(choice){
        try{
          if(choice.concept){
            const result=interpret(choice.concept,d,initial(enc),enc,locks);
            if(choice.entry.profile && choice.entry.profile.species!==result.draft.species)
              result.notices.push('A espécie da ficha difere da sugestão da arte. Confira o conceito e as travas.');
            undo={draft:d,suggested,previousImg,lastResult,concept};
            concept=choice.concept;
            resetArt();
            d=result.draft;
            message=result.notices.join('\n');
            opened=true;
          }
          previousImg=artFields(d);
          applyChoice(d,choice);
          refresh();
          if(choice.concept)left.scrollTop=0;
          return true;
        }catch(err){ui.notifications.warn(err.message);}
      }
      function refresh(full = true) {
        if (full) {
          const y = left.scrollTop;
          left.innerHTML = editor();
          const panel = left.querySelector('.os-oracle');
          if (panel)
            panel.ontoggle = () => {
              if (panel.isConnected) opened = panel.open;
            };

          left.scrollTop = y;
        }
        const y = right.scrollTop;
        const missing = !d.name.trim()
          ? 'Informe o nome.'
          : !src && d.traits.split(',').filter((t) => t.trim()).length !== 4
            ? 'Preencha quatro traços separados por vírgulas.'
            : '';
        right.innerHTML =
          (src?'':visualSummary(d)) + preview(d, src, enc) +
          '<p>' +
          (missing || 'Revise as afinidades e os efeitos manuais antes de criar.') +
          '</p>' +
          button('saveAdd', 'Criar e adicionar ao combate') +
          button('save', src ? 'Criar cópia' : 'Criar ficha');
        right.scrollTop = y;
        for (const b of right.querySelectorAll('button[data-forge]'))
          b.disabled = busy || !!missing || (!src && forge(d).errors.length > 0);
      }
      function reset() {
        d.skills = [];
        d.negative = false;
        d.temper = false;
        d.onHit = 'slow';
        d.boss = 'life';
        delete d.spellDamage; delete d.curseStatus;
        d.spell2 = d.extraSpell2 = '';
        d.extraSpell = 'Drain Spirit';
        d.spell = spellList(d.method === 'quick' ? d.role : 'base')[0];
      }
      root.addEventListener('error',e=>{
        if(e.target.tagName==='IMG')e.target.alt='Arquivo indisponível';
      },true);
      root.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches('input')) e.preventDefault();
      });
      left.oninput = (e) => {
        const t = e.target,
          key = t.dataset.field;
        if (t.dataset.oracle === 'concept') {
          concept = t.value;
          return;
        }
        if (t.dataset.oracle === 'response') {
          response = t.value;
          return;
        }
        if (!key || busy) return;
        const [group, id] = key.split('-');
        if (['img','tokenImg','cutinArt'].includes(key)) previousImg=null;
        if (['species','theme','place','damage','role','rank'].includes(key)){suggested=[];lastResult=null;}
        if (key === 'library') {
          if (t.value) load(game.actors.get(t.value));
          return refresh();
        }
        if (group === 'lock') {
          if (t.checked) locks.add(id);
          else locks.delete(id);
          return;
        }
        if (group === 'extra') {
          d.extraAttacks[id][key.split('-')[2]] = t.value;
          return refresh(false);
        }
        if (key === 'hpTimes') d.skills = [...d.skills.filter((k) => k !== 'hp'), ...Array(Number(t.value)).fill('hp')];
        else if (group === 'skills' || group === 'vulnerable')
          d[group] = t.checked ? [...d[group], id] : d[group].filter((k) => k !== id);
        else if (group === 'steps' || group === 'dice') d[group][id] = group === 'dice' ? Number(t.value) : t.value;
        else if (key === 'priority') d.priority = [t.value, ...d.priority.filter((k) => k !== t.value)];
        else
          d[key] = ['level', 'x', 'segments'].includes(key) ? Number(t.value) : t.type === 'checkbox' ? t.checked : t.value;
        if (['method', 'role'].includes(key)) {
          reset();
          d.sequence = '';
          d.crisisMove = '';
          d.routine = '';
          if (key === 'method') {
            d.level = 10;
            d.vulnerable = [];
            d.dice = [8, 8, 8, 8];
          }
        }
        if (key==='level' && d.method==='quick' && d.role==='mage') {
          if (!spellList('mage',d.level).includes(d.spell)) d.spell='Omega';
          if (!spellList('mage',d.level).includes(d.spell2)) d.spell2='';
          if (!spellList('repertoire',d.level).includes(d.extraSpell)) d.extraSpell='Drain Spirit';
          if (!spellList('repertoire',d.level).includes(d.extraSpell2)) d.extraSpell2='';
        }
        if (!d.place && !d.theme) d.publish = false;
        if (t.type === 'number' && key === 'level') return refresh(false);
        refresh(t.type !== 'text');
      };
      left.onchange = (e) => {
        if (e.target.type === 'number') refresh();
      };
      root.ondragover = (e) => e.preventDefault();
      root.ondrop = async (e) => {
        e.preventDefault();
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(e);
        if (data?.type !== 'Actor' || busy) return;
        const a = await fromUuid(data.uuid);
        if (a?.type === 'npc') {
          load(a);
          refresh();
        }
      };
      root.onclick = async (e) => {
        const key = e.target.closest('[data-forge]')?.dataset.forge;
        if (!key || busy) return;
        if (key==='restoreArt' && previousImg){
          Object.assign(d,previousImg);
          previousImg=null;
          return refresh();
        }
        if (key==='manage'||key==='browse'||key.startsWith('art-')){
          busy=true;
          root.inert=true;
          try{
            if(key==='manage'){
              await manage();
              if(lastResult)suggested=recommend(await library(),lastResult);
            }else{
              const data=await library();
              const entry=suggested.find(x=>x.id===key.slice(4));
              await browseLibrary(data,areas,lastResult?.theme||d.theme||d.place,entry,choose);
            }
          }catch(err){ui.notifications.error('Biblioteca · '+err.message);}
          finally{busy=false;root.inert=false;refresh();}
          return;
        }
        if (['suggest','environment','example','copy','import','undo'].includes(key)) {
          const info = left.querySelector('.os-oracle-msg');
          try {
            if (key === 'example') {
              concept =
                'Um cavaleiro morto-vivo que protege ruínas congeladas. Usa ataques de gelo. Chefe para quatro heróis de nível 6, agressivo em Crise.';
              left.querySelector('[data-oracle=concept]').value = concept;
              return;
            }
            if (key === 'copy') {
              const prompt = promptFor(concept, d, enc, locks);
              try {
                await navigator.clipboard.writeText(prompt);
                info.textContent = 'Prompt copiado. Cole a resposta no campo JSON.';
              } catch {
                const area = document.createElement('textarea');
                area.readOnly = true;
                area.value = prompt;
                info.textContent = 'Copie manualmente com Ctrl+C.';
                info.append(area);
                area.select();
              }
              return;
            }
            if (key === 'undo') {
              d = undo.draft;
              suggested=undo.suggested;
              previousImg=undo.previousImg;
              lastResult=undo.lastResult;
              concept=undo.concept;
              undo = null;
              message = 'Rascunho restaurado.';
            } else {
              let nextConcept=concept;
              if(key==='environment'&&!d.theme&&!d.place)throw Error('Escolha o ambiente primeiro.');
              if(key==='environment'){
                busy=true;
                root.inert=true;
                try{
                  nextConcept=byEnvironment(await library(),d.theme||d.place,lastResult?.profile?.name,locks.has('species')?d.species:null);
                }finally{busy=false;root.inert=false;}
              }
              const result=key==='import'
                ? {draft:importDraft(response,d,initial(enc),locks),notices:['Resposta validada. Confira as escolhas antes de criar.']}
                : interpret(nextConcept,d,initial(enc),enc,locks);
              let choices=[];
              if(key!=='import'){
                busy=true;
                root.inert=true;
                info.textContent='Consultando a biblioteca…';
                try{choices=recommend(await library(),result);}
                catch{result.notices.push('Não foi possível ler as artes. Confira as coleções.');}
                finally{busy=false;root.inert=false;}
              }
              undo={draft:d,suggested,previousImg,lastResult,concept};
              concept=nextConcept;
              resetArt();
              lastResult=key==='import'?null:result;
              suggested=choices;
              d = result.draft;
              message = result.notices.join('\n');
            }
            opened = true;
            refresh();
            left.scrollTop = 0;
            right.scrollTop = 0;
          } catch (err) {
            info.textContent = err.message;
          }
          return;
        }
        if (key === 'roster') {
          if (await openRoster()) await app.close();
          return;
        }
        if (key === 'save' || key === 'saveAdd') {
          busy = true;
          root.inert = true;
          try {
            if (!src && d.traits.split(',').filter((x) => x.trim()).length !== 4)
              throw Error('Preencha quatro traços separados por vírgulas.');
            const actor = await saveCreature(d, src, key === 'save');
            await app.close();
            if (actor && key === 'saveAdd') await openRoster(actor);
          } catch (error) {
            ui.notifications.error('Forja · ' + error.message);
          } finally {
            busy = false;
            root.inert = false;
          }
          return;
        }
        if (key === 'addAttack') {
          (d.extraAttacks ??= []).push({
            name: 'Ataque ' + ((d.extraAttacks?.length ?? 0) + 2),
            first: 'dex',
            second: 'mig',
            range: 'melee',
            type: 'physical',
          });
          refresh();
          const field = left.querySelector('[data-field="extra-' + (d.extraAttacks.length - 1) + '-name"]');
          field.focus();
          field.select();
          return;
        }
        if (key.startsWith('delAttack-')) d.extraAttacks.splice(Number(key.split('-')[1]), 1);
        if (key === 'new') {
          resetArt();
          src = null;
          d = initial(enc);
          locks.clear();
          undo = null;
          message = '';
          concept = '';
          response = '';
          opened = false;
        }
        if (key === 'roll') {
          suggested=[];
          for (const [k, values] of Object.entries({ role: roles, species, rank: ranks }))
            if (!locks.has(k)) d[k] = shuffle(Object.keys(values))[0];
          reset();
        }
        if (key === 'shuffle' || key === 'roll') d.priority = shuffle(types);
        if (key === 'pick' || key === 'roll') {
          d.skills = [];
          for (const k of shuffle(options[d.role]))
            if (!forge({ ...d, skills: [...d.skills, k] }).errors.length) d.skills.push(k);
        }
        refresh();
      };
      refresh();
    },
  });
}
