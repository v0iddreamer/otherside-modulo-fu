'use strict';

const $ = (id) => document.getElementById(id);
const nodes = ['stage', 'context', 'gm', 'decision', 'player', 'party', 'notice', 'chat'].map($);
const [stage, context, gm, decision, player, party, notice, chat] = nodes;
const scenes = {
  battle: { mode: 'COMBATE', clock: 'RODADA 02', tag: 'ENCONTRO / 02', title: 'Sentinela da Aurora', note: 'Inimigo em destaque', context: 'Turno do grupo', detail: 'A sentinela tem duas ações nesta rodada.' },
  travel: { mode: 'EXPLORAÇÃO', clock: 'DIA 03 / TARDE', tag: 'ROTA / 07', title: 'Planície das antenas', note: 'Travessia em grupo', context: 'Próximo trecho', detail: 'O grupo está decidindo por onde atravessar.' },
  rest: { mode: 'INTERLÚDIO', clock: 'NOITE', tag: 'PAUSA / 01', title: 'Abrigo improvisado', note: 'Tempo para respirar', context: 'Descanso do grupo', detail: 'A recuperação será resolvida quando o grupo estiver pronto.' }
};
const partyMarkup = '<p class="eyebrow">GRUPO</p><div class="member"><strong>Mira Vale</strong><span>PV 31/42</span></div><div class="member"><strong>Ícaro</strong><span>PV 28/32</span></div><div class="member"><strong>Arqueira do nome deliberadamente comprido</strong><span>PV 19/30</span></div>';
const actions = {
  battle: [['attack', 'Atacar'], ['spell', 'Magia'], ['guard', 'Guarda']],
  travel: [['route', 'Votar na rota']],
  rest: [['rest', 'Preparar descanso']]
};
const gmActions = { battle: [['advance', 'Simular fim do turno']], travel: [['event', 'Simular evento de viagem']], rest: [['recover', 'Simular recuperação']] };
const btn = (key, label, primary = false) => '<button type="button" class="' + (primary ? 'primary' : '') + '" data-act="' + key + '">' + label + '</button>';
let pending = '';
let message = '';

function render(focus) {
  const mode = $('mode').value;
  const role = $('role').value;
  const s = scenes[mode];
  const gmView = role === 'gm';
  const playable = role !== 'stream';
  const battle = mode === 'battle';
  stage.style.setProperty('--scale', Number($('scale').value) / 100);
  document.documentElement.dataset.theme = $('theme').value;
  chat.hidden = !$('sidebar').checked;
  $('mode-mark').textContent = s.mode;
  $('clock').textContent = s.clock;
  $('scene-tag').textContent = s.tag;
  $('scene-title').textContent = s.title;
  $('scene-note').textContent = s.note;

  context.hidden = gm.hidden = !gmView;
  context.innerHTML = gmView ? '<p class="eyebrow">CONTEXTO</p><h2>' + s.context + '</h2><p>' + s.detail + '</p>' : '';
  gm.innerHTML = gmView ? '<p class="eyebrow">MESTRE</p><h2>Controles da mesa</h2><div class="actions">' + gmActions[mode].map(([key,label]) => btn(key,label)).join('') + '</div>' : '';
  player.hidden = !playable;
  player.innerHTML = playable ? '<p class="eyebrow">' + (battle ? 'PERSONAGEM ATIVO' : 'DECISÃO DO JOGADOR') + '</p><h2><span class="portrait" aria-hidden="true">MV</span>Mira Vale</h2>' + (battle ? '<p>PV 31/42 · PM 18/24</p>' : '') + '<div class="actions">' + actions[mode].map(([key,label], i) => btn(key,label,i === 0)).join('') + '</div>' : '';
  party.hidden = !battle;
  party.innerHTML = battle ? partyMarkup : '';
  decision.hidden = !playable || !pending;
  const step = {
    attack: ['Escolher alvo', 'Sentinela da Aurora', 'target'],
    spell: ['Magia: Faísca', 'Escolher alvo', 'target'],
    target: ['Confirmar ação', 'Simular resultado', 'confirm'],
    route: ['Rota pelo paredão', 'Registrar voto de teste', 'vote'],
    rest: ['Descanso do grupo', 'Simular preparação', 'rest-ok']
  }[pending];
  decision.innerHTML = !decision.hidden && step ? '<p class="eyebrow">DECISÃO ATUAL</p><h2>' + step[0] + '</h2><div class="actions">' + btn(step[2],step[1],true) + btn('cancel','Voltar') + '</div>' : '';
  notice.textContent = message || (role === 'stream' ? 'Prévia somente leitura' : battle ? 'É a vez de Mira Vale.' : 'Escolha uma ação para simular.');
  if (focus) {
    const target = stage.querySelector('[data-act="' + focus + '"]') ?? decision.querySelector('button') ?? player.querySelector('button');
    target?.focus();
  }
}

const steps = ['attack','spell','target','route','rest'];
const outcomes = { guard:'Guarda simulada.', confirm:'Resultado fictício: 1 acerto e 1 erro. Nada foi aplicado.', vote:'Voto fictício registrado.', 'rest-ok':'Preparação simulada. Nenhum recurso mudou.', advance:'Fim do turno simulado.', event:'Evento fictício: neblina no próximo trecho.', recover:'Recuperação simulada. Nenhum recurso mudou.', cancel:'' };
stage.addEventListener('click', (event) => {
  const key = event.target.closest('button[data-act]')?.dataset.act;
  if (!key) return;
  if (steps.includes(key)) {
    pending = key;
    message = '';
    render('next');
  } else if (Object.hasOwn(outcomes,key)) {
    pending = '';
    message = outcomes[key];
    render(key);
  }
});
stage.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !pending) return;
  pending = '';
  message = '';
  render('back');
});
for (const id of ['theme', 'mode', 'role', 'scale', 'sidebar']) {
  $(id).addEventListener('change', () => {
    if (id === 'mode' || id === 'role') { pending = ''; message = ''; }
    render();
  });
}
render();
