# HUD 2.0: auditoria estática e primeiro protótipo

Base: `dad6982` da branch `design/hud-2.0` na V2. Este marco não muda
manifesto, configurações, CSS em uso, comportamento do Foundry ou publicação.

## Donos dos fluxos que o redesenho precisa preservar

| Fluxo | Onde vive hoje | Limite para a HUD nova |
| --- | --- | --- |
| Entrada, saída e troca de contexto | [main](../scripts/main.mjs), [Shell](../scripts/features/shell/shell.mjs), Stage, Explore e Interlude | O Shell escolhe o modo ativo, mede a UI nativa e administra a fila central. Manter as condições e prioridades atuais: interlúdio 40, combate 30, masmorra 20, exploração 10. |
| Turno, comandos, custos e alvos | [Stage](../scripts/stage.mjs), [ponte ProjectFU](../scripts/fu.mjs) | Encaminhar para as ações existentes. A visão do espectador é somente leitura; comando depende de mestre ou posse. |
| Aplicação do resultado | [Results](../scripts/features/shell/results.mjs), [ponte ProjectFU](../scripts/fu.mjs) | Exibir e acionar o mesmo comando disponível no chat. Preservar a alternativa “Ver no chat”. |
| Exploração, voto e viagem | [Explore](../scripts/explore.mjs), [Travel](../scripts/explore-travel.mjs), [eventos de viagem](../scripts/features/travel-events/travel-events.mjs) | Separar a decisão do jogador e a gestão do mestre. Não reproduzir cálculos de viagem ou gravar flags pela camada visual. |
| Encontros, masmorras, NPCs e assentamentos | [Encontros](../scripts/features/encounters/encounter.mjs), [masmorra](../scripts/features/dungeons/dungeon.mjs), [NPCs](../scripts/features/npcs/npc-gen.mjs), [assentamentos](../scripts/features/settlements/settlement.mjs) | Modernizar a apresentação sem alterar tabelas, consequências, geração ou progresso. |
| Interlúdio e recursos | [Interlude](../scripts/features/interlude/interlude.mjs), ponte ProjectFU | Preservar descanso, laços, progressão e pontos de sessão. O protótipo não altera recursos. |
| Temas, retratos, transições e OBS | [settings](../scripts/settings.mjs), [personal](../scripts/personal.mjs), [broadcast](../scripts/broadcast.mjs), [sync](../scripts/sync.mjs), [cutin](../scripts/cutin.mjs) | Preservar IDs dos dez temas, configurações e efeitos existentes. Tema não define geometria nem concessão de acesso. |

## Pontos de risco e regressões a cobrir

1. **Geometria dividida.** Stage observa e mede a UI nativa para o palco; Shell tem sua própria medição para as zonas. Ambos se atualizam quando a barra lateral muda. Antes de deslocar blocos, definir uma área útil comum e manter a fila central como responsabilidade do Shell. Reproduzir com chat aberto/recolhido e nomes longos.
2. **Rótulo “ERROU” ao lado de uma ação.** O painel separado lê e repassa a ação do chat; seu texto de acerto/erro não define a regra. Registrar o caso no Foundry com acerto, erro, crítico, falha crítica, cura, efeitos e vários alvos. Não esconder nem redefinir uma ação só pela indicação visual.
3. **Mestre, jogador e OBS não são três cópias da mesma tela.** O palco já separa posse, alvo e espelhamento. Testar com dois clientes numa mesma mesa e verificar que botões, PV de inimigo e informação oculta não aparecem num perfil que não deve recebê-los.
4. **A escala de interface é por cliente.** Testar 70%, 100% e 140%, 1920×1080 e 2560×1600; manter espaço para chat e preservar foco ao trocar contexto. Testar também retrato ausente, movimento reduzido e retorno à interface nativa.

## Primeiro recorte

[Laboratório da HUD](../prototype/hud-2/index.html): três direções visuais sobre a mesma geometria, com os mesmos estados fictícios de combate, exploração e interlúdio. Já dá para comparar mestre, jogador e transmissão, simular a faixa do chat, mudar escala e percorrer uma decisão. Está fora do manifesto e do ZIP de release.

- **Sinal partido:** azul noturno e rosa para o que pede atenção. Referência inicial recomendada: estende a identidade atual sem saturar todos os painéis.
- **Terminal âmbar:** controles mais técnicos e monocromáticos; útil para estados de leitura prolongada.
- **Atlas de campo:** superfícies claras e tipografia editorial; dá mais destaque à descoberta e ao descanso.

As direções são estudos, não substituem a lista de dez temas nem aprovam uma mudança em sua identidade.

## Próxima etapa

Depois da decisão visual, extrair tokens semânticos e um contrato de área útil. Integrar primeiro uma fatia reversível de combate, atrás de uma opção experimental, usando os dados e ações atuais do Foundry/ProjectFU. Validar nessa ordem: leitura de estado, escolhas de alvo já existentes, recuperação pelo chat, passagem de turno e retorno ao legado. Só então ampliar para os demais contextos.

A suíte estática do módulo não demonstra compatibilidade em mesa. A comparação e os cliques do laboratório também não demonstram sincronização entre clientes. A integração ainda não foi feita nem validada no Foundry.

## Evidência de teste deste marco

`npm run check` passou (38 scripts e 44 configurações). No Chromium, a suíte do
laboratório passou 108 combinações desktop (2 resoluções × 3 escalas × 2 estados do
chat × 3 contextos × 3 papéis), uma checagem móvel e os fluxos simulados. O
resultado se limita ao protótipo; ainda não houve teste dentro do Foundry.
