
import {registerLeque} from './features/leque/layout.mjs';
import { MODULE_ID, setting, isStreamUser } from './util.mjs';
import { HUD2_THEMES } from './features/hud2/presentation.mjs';

export const layouts = Object.freeze({original:'Original · horizontal', horizon:'Horizonte · vertical', leque:'Leque · retrato à direita'});

export const THEMES = {
  otherside: 'Otherside: azul pintado, neon rosa, borda pixel, glitch RGB',
  neonnoir: 'Neon Noir: preto, ciano, magenta e lima, letras condensadas',
  classic: 'Clássico: moldura pixel verde, sem rotação, sem glitch',
  fantasy: 'Alta Fantasia: dourado e pergaminho, serifa',
  synthwave: 'Synthwave: pôr do sol roxo, laranja e rosa, letras largas',
  crystal: 'Cristal: vidro translúcido, azul gelo e lilás',
  terminal: 'Terminal: verde fósforo, tela de computador antigo',
  sakura: 'Sakura: rosa suave e branco, letra pixel arredondada',
  blood: 'Sangue: preto e vermelho, clima de vilão',
  mono: 'Monocromático: preto e branco, alto contraste',
};

export function registerSettings(onChange) {
  const world = (key, name, hint, type, def, extra = {}) =>
    game.settings.register(MODULE_ID, key, { name, hint, scope: 'world', config: true, type, default: def, onChange, ...extra });
  const client = (key, name, hint, type, def, extra = {}) =>
    game.settings.register(MODULE_ID, key, { name, hint, scope: 'client', config: true, type, default: def, onChange, ...extra });

  world('tableLayout', 'Interface · HUD de combate', 'O mestre define a organização para todos. O modo Original preserva as posições personalizadas.', String, 'leque', {
    choices: layouts
  });
  registerLeque(onChange);
  client('cardDouble','Interface · Duplo clique no cartão','Shift + clique abre a ficha. Se escolher Ficha, use AGIR para iniciar o turno.',String,'turn',{choices:{turn:'Iniciar turno',sheet:'Abrir ficha'}});
  world('prepareBattle','Combate · Preparar antes de iniciar','Mantém os jogadores em espera até o mestre liberar a batalha.',Boolean,true);
  // chave nova: até a 0.23 a Forja antiga vinha desligada (useForge), e esse valor não deve esconder a refeita
  world('forja','Criaturas · Forja de Criaturas','Escreva um monstro e receba a ficha pronta para o combate. Desligada, ela sai dos menus, e as criaturas já feitas continuam funcionando. Recarregue a mesa depois de mudar.',Boolean,true,{requiresReload:true});
  game.settings.register(MODULE_ID,'forjaPalavras',{scope:'world',config:false,type:Object,default:{}});
  game.settings.register(MODULE_ID,'staging',{scope:'world',config:false,type:Object,default:{},onChange:()=>Hooks.callAll(MODULE_ID+'.staging')});
  world('enabled', 'Interface · Ativar HUD', 'Desligue para voltar ao Foundry puro sem desinstalar.', Boolean, true);
  world('theme', 'Interface · Tema', 'Define a paleta da mesa. Em Aparência da HUD, selecione Igual ao da mesa para acompanhar as alterações.', String, 'otherside', { choices: THEMES });
  client('hud2Theme', 'Interface · Estilo da HUD', 'Neon e Azul 0.27 usam o leque de comandos e cores por personagem.', String, 'arcade', {
    choices: { legacy: 'HUD clássica', ...HUD2_THEMES },
  });
  client('uiScale', 'Interface · Tamanho da interface', 'Ajuste fino do tamanho, em %.', Number, 100, { range: { min: 70, max: 140, step: 5 } });
  client('bigText', 'Interface · Texto ampliado', 'Menus, descrições, condições e cards dos heróis com letra maior. Desligue para o tamanho compacto.', Boolean, true);
  client('chatCombat', 'Interface · Recolher o chat no combate', 'Quando o combate começa, a barra lateral (chat) recolhe; quando ele acaba, abre de novo. O resultado de cada ação aparece na tela com o botão APLICAR.', Boolean, true);
  world('resultPanel', 'Combate · Painel de resultados', 'Permite ao mestre e a quem agiu aplicar dano, cura ou efeitos por alvo sem abrir o chat.', Boolean, true);
  world('scanCard', 'Combate · Ficha do inimigo ao Estudar', 'Depois de um Estudar, todos veem um cartão com o que o resultado revelou (PV, afinidades, traços, ataques).', Boolean, true);
  world('tokenLabels', 'Combate · Nome e barra embaixo dos tokens', 'Mostra o nome, a patente e (para o mestre) a barra de vida embaixo de cada criatura no mapa. Desligado por padrão para não quebrar a imersão.', Boolean, false);
  world('heroColors', 'Combate · Cor de cada herói na vez dele', 'Cada herói pode ter uma cor (clique direito no card → Cor do personagem). Na vez dele, a interface toda troca para essa cor; fora dela, volta ao tema da mesa.', Boolean, true);
  world('autoFrame', 'Combate · Enquadrar retratos automaticamente', 'Corta a sobra transparente em volta da arte (ex.: arte de token) para o personagem ocupar o quadro do retrato. Desligue para usar a imagem como está.', Boolean, true);
  world('foeFocus', 'Combate · Vez das criaturas em destaque', 'Na vez de uma criatura, o mapa e a interface ficam em cinza, menos a criatura da vez, o painel dela e os alvos.', Boolean, true);
  world('glowTurn', 'Combate · Brilho glitch na criatura da vez', 'Troca o marcador circular de turno do Foundry por um brilho glitch em volta do token.', Boolean, true);
  world('foeIdle', 'Combate · Tokens dos inimigos animados', 'Durante o combate, os tokens das criaturas respiram de leve, avançam um pouco na vez delas e tremem ao levar dano. Só o desenho mexe; a posição no mapa não muda.', Boolean, true);
  world('intensity', 'Apresentação · Intensidade dos efeitos', 'Cinemático exibe todos os efeitos. Mesa reduz as repetições. Mínimo mantém faixas curtas e valores de dano e cura.', String, 'table', {
    choices: { cinematic: 'Cinemático', table: 'Mesa (recomendado)', minimal: 'Mínimo' },
  });
  world('cutIns', 'Apresentação · Cut-ins de turno', 'Aparecem em todas as telas quando um turno começa.', String, 'all', {
    choices: { all: 'Todos (heróis, vilões e campeões; soldados com faixa curta)', big: 'Só heróis, vilões e campeões', heroes: 'Só heróis', off: 'Desligados' },
  });
  world('cutInVillain', 'Apresentação · Cut-in grande do vilão/campeão', 'Com vários turnos por rodada, o grande pode aparecer só no primeiro.', String, 'first', {
    choices: { first: 'Grande no primeiro turno da rodada, faixa curta nos outros', every: 'Grande em todos os turnos' },
  });
  world('skillBand', 'Apresentação · Faixa da habilidade usada', 'Ao usar ataque, habilidade, magia ou item em combate, mostra uma faixa com o ícone e o nome para todos.', Boolean, true);
  world('battleScreens', 'Apresentação · Telas de ENCONTRO e VITÓRIA/DERROTA', 'Abertura com glitch quando o combate começa e tela de resultado com os destaques da luta quando ele termina.', Boolean, true);
  world('critArt', 'Apresentação · Arte de crítico e falha crítica', 'Tela cheia por ~1 s em todas as telas quando um teste do combate sai crítico ou falha crítica.', Boolean, true);
  world('glitch', 'Apresentação · Efeito glitch', 'Tremidas RGB nos títulos e no cut-in.', Boolean, true);

  world('hideFoundry', 'Foundry · Esconder barra de macros e lista de jogadores em combate', 'Deixa o canto de baixo livre para o busto e os cards.', Boolean, true);
  world('hideFoundryTarget', 'Foundry · Esconder marcações do Foundry nos tokens', 'Tira as setas de alvo e a borda laranja de token selecionado; fica só a marcação do Otherside.', Boolean, true);
  world('hideFoundryNumbers', 'Foundry · Esconder números de dano/cura do Foundry', 'Em combate, tira o texto grande que sobe do token (ex.: "15 hp"); ficam só os números do Otherside.', Boolean, true);
  client('sfxVolume', 'Preferências · Volume dos sons da interface', 'Sons de menu, confirmar, cancelar, cut-ins e telas de combate. 0 desliga.', Number, 50, { range: { min: 0, max: 100, step: 5 } });
  client('attackSpeed', 'Preferências · Velocidade dos ataques (%)', 'Quanto menor, mais lento. 100% é o padrão e mantém a duração original dos golpes. Vale para a animação inteira: efeitos, esperas e movimento do token.', Number, 100, { range: { min: 30, max: 100, step: 5 } });
  client('reduceFx', 'Preferências · Reduzir efeitos', 'Cut-ins mais curtos, sem tremidas nem flashes. Também liga sozinho se o sistema pedir menos movimento.', Boolean, false);
  client('showCutIns', 'Preferências · Mostrar cut-ins', 'Desligue se preferir não ver os cut-ins nesta tela.', Boolean, true);
  client('streamMode', 'Transmissão · Modo transmissão', 'Para o computador que vai para o OBS: esconde toda a interface do Foundry e os botões de ferramenta, aumenta o texto pequeno e engrossa as texturas finas. Para sair: clique duplo no canto de cima à esquerda da tela.', Boolean, false);
  world('streamFollowsGm', 'Transmissão · Usar estilo do mestre', 'A tela do usuário Transmissão (OBS) copia o estilo, tema, cores e fontes do mestre ativo.', Boolean, true);
  client('debug', 'Diagnóstico · Modo depuração', 'Mostra no console (F12) os erros pequenos que o módulo tolera sem parar. Ligue só quando for mandar um print para correção.', Boolean, false);
  game.settings.register(MODULE_ID, 'personal', { scope: 'client', config: false, type: Object, default: {}, onChange });
  game.settings.register(MODULE_ID, 'gmPersonal', { scope: 'world', config: false, type: Object, default: {}, onChange });
  game.settings.register(MODULE_ID, 'lequeMoves', { scope: 'client', config: false, type: Object, default: {}, onChange });
  game.settings.register(MODULE_ID, 'layout', { scope: 'client', config: false, type: Object, default: {}, onChange });
  game.settings.register(MODULE_ID, 'combatLayout', {scope:'client',config:false,type:String,default:'original'});
  game.settings.register(MODULE_ID, 'layoutMigrated', {scope:'world',config:false,type:Boolean,default:false});
}

export const reduceFx = () => {
  try {
    if (game.settings.get(MODULE_ID, 'reduceFx')) return true;
  } catch (_e) {
    /* antes do registro */
  }
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
};

export function attackRate(percent = setting('attackSpeed')) {
  return Math.max(30, Math.min(100, Number(percent) || 100)) / 100;
}


// Os recursos recebem só os callbacks necessários. Preservar chaves e escopos
// permite abrir mundos existentes sem regravar preferências ou recibos.
export function registerSessionSettings({ refreshMap, refreshCamp, refreshTalk, resetPortraits }) {
  game.settings.register(MODULE_ID, 'exploreOn', {
    name: 'Exploração · Mapa de região',
    hint: 'Liga a névoa, o voto do caminho, o marcador de dia e período e o teste de Viagem nas cenas marcadas como mapa de região (clique direito na cena).',
    scope: 'world', config: true, type: Boolean, default: true, onChange: () => refreshMap(true),
  });
  game.settings.register(MODULE_ID, 'exploreBattle', { scope: 'world', config: false, type: Object, default: {} });
  // { [terreno ou 'masmorra']: { add: [uuid], off: [uuid] } } — ajuste do mestre por cima do rascunho
  game.settings.register(MODULE_ID,'encounterTheme',{scope:'world',config:false,type:Object,default:{}});
  game.settings.register(MODULE_ID, 'encounterPools', { scope: 'world', config: false, type: Object, default: {} });

  game.settings.register(MODULE_ID, 'npcPortraits', {
    name: 'Exploração · Retratos de NPCs',
    hint: 'O gerador de personagens sorteia uma imagem desta pasta. Vazio: usa o ícone padrão do Foundry.',
    scope: 'world', config: true, type: String, default: '', filePicker: 'folder',
    onChange: resetPortraits,
  });

  game.settings.register(MODULE_ID, 'exploreReturn', { scope: 'world', config: false, type: Object, default: {}, onChange: () => refreshMap() });

  game.settings.register(MODULE_ID, 'interlude', { scope: 'world', config: false, type: Object, default: {}, onChange: refreshCamp });
  game.settings.register(MODULE_ID, 'conversa', { scope: 'world', config: false, type: Object, default: {}, onChange: refreshTalk });
  game.settings.register(MODULE_ID, 'restPending', {scope:'world',config:false,type:Object,default:{}});
  game.settings.register(MODULE_ID, 'sessionPoints', { scope: 'world', config: false, type: Object, default: { fabula: 0, ultima: 0 }, onChange: refreshCamp });

}

/** Opções que dependem da lista de usuários: registradas no setup (os usuários já existem). */
export function registerBroadcastSettings(onChange, markPlayers) {
  const users = { '': 'Automático (login com nome de câmera)', none: '— ninguém —' };
  for (const u of game.users ?? []) if (!u.isGM) users[u.id] = u.name;
  game.settings.register(MODULE_ID, 'streamUser', {
    name: 'Transmissão · Usuário do OBS',
    hint: 'O login que vai no OBS. Quando ele entra, a tela dele já abre no modo transmissão, sem janelas, sem cursor e com a câmera seguindo a ação (se ligada). Crie um usuário Jogador sem personagem para isso. No Automático, vale o que se chamar Camera, Transmissão, Stream, OBS ou Live.',
    scope: 'world', config: true, type: String, default: '', choices: users, onChange: (v) => {
      onChange?.(v);
      markPlayers();
      // a tela que virou (ou deixou de ser) a transmissão recarrega para ligar/desligar tudo
      if (isStreamUser() || document.body.classList.contains('osc-stream-user')) setTimeout(() => window.location.reload(), 400);
    },
  });
  game.settings.register(MODULE_ID, 'streamView', {
    name: 'Transmissão · Câmera',
    hint: 'Seguir o mestre: a tela da transmissão mostra o mesmo pedaço do mapa que o mestre está vendo (mesmo centro e mesmo zoom). Automática: centraliza nos inimigos, na criatura da vez e nos alvos de cada ataque. Parada: o mapa não se mexe sozinho.',
    scope: 'world', config: true, type: String, default: 'gm', onChange,
    choices: { gm: 'Seguir a visão do mestre', auto: 'Automática (segue a ação)', off: 'Parada' },
  });
  game.settings.register(MODULE_ID, 'streamVolume', {
    name: 'Transmissão · Volume',
    hint: 'Sons da interface na tela da transmissão. Use 0 se o OBS já captura o som do seu computador (evita som duplicado).',
    scope: 'world', config: true, type: Number, default: 50, range: { min: 0, max: 100, step: 5 }, onChange,
  });
}
