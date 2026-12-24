# Arquitetura do OtherSide

## Caminho de uma ação

1. `scripts/main.mjs` conecta os eventos do Foundry. `scripts/settings.mjs` registra as configurações de interface, sessão e transmissão com os escopos existentes. A transmissão aguarda o cadastro dos usuários em `setup`.
2. `scripts/stage.mjs` desenha as duas HUDs. Para cada desenho, `scripts/state/combat.mjs` deriva o lado, os turnos restantes e os combatentes disponíveis a partir do ProjectFU. Os cartões usam a mesma leitura. No clique, o estado é consultado novamente.
3. `scripts/features/combat/turns.mjs` valida controle, turno atual, Guarda e avanço. `targets.mjs` organiza candidatos, sorteio e confirmação. A chave do turno reúne combate, rodada, número de turnos consumidos e combatente. A chave de um ator sintético usa seu UUID completo.
4. `scripts/bridges/projectfu-actions.mjs` liga o ator e o item à seleção, inclusive sem token. `scripts/fu.mjs` mantém a interface de importação anterior e os demais adaptadores de ficha. `scripts/sync.mjs` espelha a seleção apenas no turno correspondente.
5. O ProjectFU executa o teste e conserva a autoridade sobre ficha e rolagem. Os efeitos da Forja ficam em `features/forge/automation.mjs` e `features/forge/powers.mjs`. O placar em `battle-stats.mjs` usa o mesmo desfecho derivado do combate.

## Viagem, arena e retomada

- `scripts/rules/table.mjs` concentra cálculos sem gravação ou dependência do mundo aberto. Crise, nível do grupo, ameaça, dano de perigo e EXP são compartilhados pelos pontos que os consomem.
- `scripts/explore.mjs` conserva a interface e o estado do mapa. `features/travel-events/journey.mjs` reúne voto, movimento, teste e chegada na mesma instância. `explore-travel.mjs` fornece dados de terreno, transporte e modificadores.
- `features/encounters/encounter.mjs` compõe o encontro. `session.mjs` reserva o evento, prepara a arena, confirma ou cancela a tentativa e limpa as cópias no retorno. O conteúdo reservado permanece no diário do mestre.
- `features/interlude/operations.mjs` registra cobranças, descanso e EXP. Uma retomada compara os saldos gravados com a situação atual antes de repetir uma escrita. A interface oferece a revisão dos participantes.
- `scripts/core/bus.mjs` concentra a recepção dos eventos do módulo. Operações compartilhadas como a liberação de encontro e a distribuição de EXP verificam o mestre ativo. Mensagens de seleção só têm efeito visual.

## Manutenção

Registre integrações em `scripts/core/diagnostics.mjs`. Use os auxiliares de `scripts/core/patches.mjs` para verificar compatibilidade com APIs externas. A ponte legada em `azure-bridge.mjs` ainda intercepta `Hooks.callAll` para compatibilidade com Azure e Sequencer. Preserve o caminho original para os demais eventos e execute o teste de impacto ao mexer nessa integração. O ritmo das sequências fica em `scripts/azure-timing.mjs`: mude vídeos, esperas e tokens juntos, nunca só um deles.

O comando `npm run check` valida o módulo. Para mudanças nas HUDs, execute também os [ensaios visuais](AUDITORIA-0.9.3.md#evidência-reproduzível). A publicação automática depende de uma mudança de versão no manifesto da branch `main`. Até a versão 1.0, o projeto publica as atualizações 0.x concluídas no canal estável. Após a publicação, confira a versão no manifesto público e a integridade do pacote de instalação.
