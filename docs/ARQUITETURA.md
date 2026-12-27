# Arquitetura do OtherSide

## Caminho de uma ação

1. `scripts/main.mjs` conecta os eventos do Foundry. `scripts/settings.mjs` registra as configurações.
2. `scripts/stage.mjs` cuida do combate: lê a partida, guarda a escolha em andamento e trata os cliques. `scripts/state/combat.mjs` deriva o lado, os turnos restantes e quem ainda age a partir do ProjectFU. No clique, o estado é consultado de novo.
3. `features/combat/turns.mjs` valida controle, turno, Guarda e avanço. `targets.mjs` organiza candidatos, sorteio e confirmação. A chave do turno reúne combate, rodada, turnos consumidos e combatente. A de um ator sintético usa o UUID completo. `durations.mjs` retira os efeitos por turno que venceram. `gamble.mjs` faz o Apostar (Gamble) rolar antes de mirar e completa a mensagem do sistema. `hits.mjs` liga cada dano aplicado ao golpe de origem, `protect.mjs` troca o alvo na mensagem do ataque e `guard.mjs` cuida da cobertura; o mestre responsável grava o que o jogador pede. `opportunity.mjs` oferece as oportunidades do crítico e da falha crítica no painel de resultado e grava o que foi gasto na mensagem do teste. `chat-effects.mjs` leva ao painel de resultado os links do texto do chat (recuperar, perder, dano, efeito, arma), com escolha de quem recebe, e aplica pelas rotinas do próprio ProjectFU; também põe os botões que faltam em Purificar, Tela em Branco e Dissipar. `spend.mjs` cuida do custo no painel: o valor exato que o ProjectFU calculou, os valores possíveis quando a regra deixa escolher (Tempo Roubado, Cartas Mágicas e outras, na tabela `VARIABLE`), o alvo a mais da Barragem e da Chuva de Lâminas (`weaponTargets`, em fu.mjs) e a baixa do custo já pago em outro computador. As características de classe ficam em `features/classes`: `base.mjs` acha a característica na ficha, pergunta na janela da mesa e manda a mensagem pelas peças do ProjectFU, com quem usou e quem recebe gravados nela; `rows.mjs` transforma o texto em linhas do painel, e quem aplica é sempre o mestre responsável; `index.mjs` junta as entradas na lista de HABILIDADE e esconde o poder que cada uma substitui. Há um arquivo para o Bardo (`chanter.mjs`, com `theme-song.mjs`), um para a Gourmet, um para o Psiônico (`esper.mjs`) e um para as demais classes (`others.mjs`). `reactions.mjs` oferece no painel o que responde a um golpe (dons, infusões), `free.mjs` guarda os ataques livres, `choices.mjs` pergunta antes da mira e `bonuses.mjs` só deixa valer o bônus que tem o equipamento pedido pelo livro.
4. `bridges/projectfu-actions.mjs` liga ator e item à seleção, inclusive sem token. `fu.mjs` reúne os adaptadores de ficha. `sync.mjs` espelha a seleção só no turno correspondente.
5. O ProjectFU executa o teste e manda na ficha e na rolagem. Os efeitos da Forja ficam em `features/forge/automation.mjs` e `powers.mjs`. O placar em `battle-stats.mjs` usa o mesmo desfecho do combate.

## A tela

Só existe uma HUD, o [Leque](LEQUE.md). `features/shell/shell.mjs` é a casca: sabe qual modo vale (combate, viagem, masmorra, descanso, conversa), mede onde estão os menus do Foundry e guarda a fila da janela central.

- **Modo novo:** `Shell.register(id, { priority, active, leque, onClick })`. `leque()` descreve a cena; quem desenha é `features/leque/hud.mjs`.
- **Janela central:** classe `.osc-z4` e `Shell.center(chave, el, aberta)`. Uma por vez; as outras esperam na fila.
- **Nada cobre os menus do Foundry.** As bordas livres ficam em `--sh-l`, `--sh-r`, `--sh-t` e `--sh-b`.
- **Cada papel vê o seu.** Jogador e transmissão nunca recebem no HTML o que é só do mestre (`features/leque/check.mjs` confere).
- **Respostas de classe:** ficam no painel de resultado, nunca em janela própria. Cada jogador vê só as do personagem dele; o mestre responde por quem está sem jogador e recebe o aviso "Antes do dano, Fulano pode usar...". `features/classes/reactions.mjs` decide o que vale: antes do dano, o que muda o golpe; depois, o que depende de ter sofrido. Quem refaz o cartão do teste (`remake`) não repete animação nem tela de crítico.
- **Ação fora do turno:** `features/classes/extra.mjs` abre a janela na tela de quem joga com o personagem, uma por vez, e nunca na da transmissão. `features/classes/command.mjs` diz quais poderes fazem isso.
- **Poderes que mudam a ação inteira:** `features/classes/mastery.mjs` tem Ou Vai ou Racha, Corte Triplo, Bimago, Varredura Rápida, Dosagem Precisa e o fim da Anomalia. Em ATACAR eles vêm depois das armas, para a primeira opção continuar sendo o ataque comum.
- **Lembrete do ProjectFU com botão próprio aqui** entra em `HANDLED` (`features/combat/chat-effects.mjs`), para não aparecer duas vezes.
- **Resultado com APLICAR:** o botão aperta o mesmo botão do FU no chat. A regra continua no sistema.
- **Cor nunca sozinha:** sempre com texto ou forma. Nada pisca parado; movimento reduzido desliga as transições.

Estilos: `styles/otherside.css` tem a base comum (medidas, fontes, palco, janelas de jogo). Os arquivos `leque*.css` carregam depois, com o desenho e as paletas.

## Viagem, arena e retomada

- `rules/table.mjs` concentra as contas, sem gravar nada: Crise, nível do grupo, ameaça, dano de perigo e EXP.
- `explore.mjs` guarda o estado do mapa, os lugares, a masmorra e a proposta de combate. A viagem mora em `features/viagem/`:
  - `regras.mjs`: caminho, dias, voto, guia, sorteio, névoa e conversão de mapas antigos. Só contas, com teste em `tools/viagem.test.mjs`. As decisões da mesa que podem mudar ficam em `MESA`, no alto do arquivo.
  - `viagem.mjs`: a jornada em etapas (escolha, dia, sorte, cena, noite, achado ou sugestão, chegada). Toda tela pede por `vj`; só o mestre responsável grava, uma coisa por vez.
  - `vista.mjs`: o que cada papel vê em cada etapa. `mapa.mjs` e `nevoa.mjs`: o mapa, a estrada, as placas e a névoa de cada tema. `preparo.mjs`: janelas do mestre. `teste.mjs`: testes do sistema. `encontros.mjs`: textos nossos.
  - O que está escondido, os três encontros da vez e a pilha ficam no diário do mapa, só do mestre. A cena do mapa guarda apenas o que os jogadores podem ver.
- `explore-travel.mjs` traz terreno, ameaça, transporte e modificadores dos heróis.
- `features/encounters/encounter.mjs` compõe o encontro. `session.mjs` reserva o evento, prepara a arena, confirma ou cancela e limpa as cópias no retorno. O que está reservado fica no diário do mestre.
- `features/interlude/operations.mjs` registra cobranças, descanso e EXP. Uma retomada compara os saldos gravados com a situação atual antes de repetir uma escrita.
- `core/bus.mjs` recebe os eventos do módulo. Operações compartilhadas conferem o mestre ativo.

## Manutenção

Registre integrações em `core/diagnostics.mjs` (o mestre abre em **Ajustes → Diagnóstico**) e em [INTEGRATION_MAP](INTEGRATION_MAP.md). Use `core/patches.mjs` para mexer em APIs externas. Exceção: `azure-bridge.mjs` intercepta `Hooks.callAll` por causa do Azure com o Sequencer; preserve o caminho original dos demais eventos. O ritmo das sequências fica em `azure-timing.mjs`: mude vídeos, esperas e tokens juntos.

- `npm run check`: manifesto, importações, regras e estilo do código.
- [Conferências de tela](../prototype/telas/README.md): à parte, com o Foundry simulado. Rode ao mexer na HUD.
- `node tools/settings-inventory.mjs > docs/CONFIGURACOES.md`: refaz o inventário das configurações.

**Publicar.** A `main` é o que as mesas instalam: o manifesto e o zip ficam em `instalar/`. Mude a versão no `module.json`, anote no README, rode `npm run check` e `python3 tools/empacotar.py`. Não há publicação automática.
