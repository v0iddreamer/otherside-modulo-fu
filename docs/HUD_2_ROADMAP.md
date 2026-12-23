# OtherSide HUD 2.0 — contrato de desenvolvimento

A V2 deriva do OtherSide original 0.28.0. A versão estável 0.2.0 oferece Cartografia, Sinal partido e HUD clássica para Foundry 14 e ProjectFU 5. Veja o [guia de atualização e teste](HUD_2_TESTE.md).

## Inventário inicial
| Área | Implementação a preservar | Verificação |
|---|---|---|
| Combate | stage.mjs, fu.mjs, battle-stats.mjs, scan.mjs | alternância, comandos, alvos, recursos, estudo, resultados |
| Exploração | explore.mjs, explore-travel.mjs, explore-tables.mjs | mapa, períodos, perigo, viagem, diário |
| Encontros | features/encounters, features/travel-events | geração, decisões, consequências |
| Masmorras | features/dungeons | áreas, eventos e progresso |
| NPCs e assentamentos | features/npcs, features/settlements | geração e interação |
| Interlúdio | features/interlude | descanso, laços, experiência |
| Apresentação | cutin, battle-bg, art-fit, foe-focus, foe-idle, sfx, azure-bridge | transições, retratos, efeitos e integração |
| Personalização | settings, personal, hero-color, frame-editor, broadcast | configurações existentes, escala, temas, OBS |
| Infraestrutura | main, core/bus, core/patches, core/diagnostics, sync | eventos, permissões, integração e diagnóstico |
| Shell | features/shell/shell.mjs e results.mjs | zonas, janelas, resultados e chat |

Inventário de arquivos confirmado; cobertura de comportamentos ainda depende de leitura integral e testes.

## Evidências e hipóteses
- Capturas fornecidas: recorte vertical de rótulos, cards fora da tela, sobreposição com chat e comandos, retratos ausentes, barras com números sobrepostos, diálogo nativo destoante.
- results.mjs renderiza botão para toda linha não concluída, inclusive result=miss. Não concluir que aplicar dano incorreto é permitido pelo sistema: verificar fu.mjs e pipeline do ProjectFU antes de mudar regra.
- main.mjs inicializa Stage, Explore e Interlude no mesmo root. Shell e palco precisam de contrato geométrico único.
- settings.mjs registra dez temas: otherside, neonnoir, classic, fantasy, synthwave, crystal, terminal, sakura, blood, mono. Preservar identificadores e preferências; migrar aparência sem alterar geometria por tema.

## Arquitetura proposta (não implementada)
Uma camada de apresentação opt-in, com adaptadores para o estado existente, componentes sem regras de jogo e tokens semânticos. Reutilizar bus, Shell e pontes quando adequados; não duplicar socket nem cálculos. Permissões devem continuar verificadas na execução, não apenas na visibilidade. Separar superfícies GM, jogador e transmissão. Não expor informações ocultas de inimigos ou mapas.

## Etapas e gates
1. Inventário detalhado de eventos, flags, permissões, configurações e ações. Mapear regressões.
2. Três direções artísticas comparáveis; aprovação autoral antes de fixar tema.
3. Protótipo independente com fixtures fictícias, navegação por contexto e perfis. Sem executar ações reais.
4. Componentes compartilhados e integração opt-in, com retorno ao legado.
5. Migração incremental de combate, exploração, interlúdio, masmorras, NPCs e demais fluxos existentes.
6. Migração dos dez temas e validação de configurações pessoais.
7. Testes e revisão antes de merge.

## Critérios de aceite
- Sem overflow ou sobreposição involuntária em 1920x1080 e 2560x1600, sidebar aberta/fechada, escala 70–140%; ampliar matriz conforme telas reais.
- Textos longos em português sem corte; retrato ausente com fallback; recursos rotulados; foco visível e movimento reduzido.
- Mesmas ações, permissões e efeitos mecânicos antes/depois; resultados multi-alvo, acerto, erro, crítico, falha crítica, cura e efeitos verificados no sistema.
- Preservar chat, hotbar, preferências, modo transmissão e retorno ao Foundry nativo.
- npm run check e testes visuais/funcionais no Foundry; registrar evidências, não apenas checklist.
- Sem merge automático.

## Direção de arte e critérios por contexto

Referência de projeto: estudo *Design de interfaces para Fabula Ultima*, seções 6 a 9. As propostas abaixo orientam as próximas revisões. A validação no Foundry real continua pendente.

Use Octopath Traveler II para hierarquia e preservação da cena. Reserve a assimetria e o contraste inspirados em Persona 5 para guiar o olhar até a decisão atual. Na mesa, deixe o mestre controlar o ritmo. Mantenha o chat, o dado e a consequência da ação acessíveis.

| Contexto | Informação prioritária | O que verificar |
|---|---|---|
| Exploração | Terreno, risco, próximo teste e grupo | Centro do mapa livre e comandos de viagem legíveis com o diário aberto |
| Combate | Participante ativo, recursos, condições, ação e alvo | Alvo selecionado identificável sem depender de cor e resultado consultável no chat |
| Interlúdio e narrativa | Personagens, diálogo e escolhas | Controles de gestão recolhíveis e ações do mestre ocultas para jogadores |
| Masmorras e assentamentos | Local, progresso e interação atual | Retorno ao contexto anterior sem perder a seleção |

Antes de criar um controle, identifique a ação existente e sua permissão no [mapa de integração](INTEGRATION_MAP.md). Reutilize os componentes do Shell e os estilos de estado. Verifique foco, seleção, indisponibilidade e retorno à interface clássica. Registre separadamente resultados de simulação e testes em mundo real.
