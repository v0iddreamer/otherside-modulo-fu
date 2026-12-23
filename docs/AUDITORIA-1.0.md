# OtherSide V2 · revisão antes da 1.0

Base examinada em `f2d911a` (0.9.13). Correções e inventário da 0.9.14. O módulo continua na série 0.9 até a validação conjunta em mesa.

## Decisão de escopo

Manter Original e Horizonte como referências de funcionamento. Congelar o desenvolvimento do editor de criaturas, do Oráculo e das coleções de arte. A instalação continua permitindo abrir o editor, acessar o acervo e usar as fichas. A qualidade das propostas do gerador continua pendente. Preservar os dados e o acesso evita converter um problema de geração em perda de conteúdo da campanha.

## O que foi verificado

- Os 67 scripts são alcançáveis a partir de `scripts/main.mjs`. Os sete arquivos CSS constam do manifesto. A análise de importações também considerou as chamadas dinâmicas da preparação, do interlúdio e dos reforços. Um arquivo importado ainda pode ter funções sem uso.
- Das 53 configurações, 28 são opções de mesa, 11 são opções locais e 14 são registros internos. Todas têm pelo menos uma leitura identificada. Os três menus adicionais do Foundry são Aparência, Coleções e Migração. O [inventário](CONFIGURACOES.md) identifica os consumidores. Uma leitura não garante que todas as combinações funcionem na mesa.
- As 164 imagens PNG da galeria local têm correspondência no catálogo. Os fundos de arena e acampamento representam a maior parcela do tamanho da distribuição. Mantê-los preserva as referências de cenas existentes. Protótipos, ferramentas e testes ficam fora do ZIP do Foundry.
- A documentação herdada misturava instruções de versões anteriores com as atuais, inclusive uma opção removida do Token Action HUD. O [histórico da V1](HISTORICO-V1.md) fica separado. A V2 ainda oculta o Token Action HUD quando a interface está habilitada. Rever essa decisão de convivência antes da 1.0.

## Limpeza e correções

| Área | Decisão e justificativa |
|---|---|
| Fichas e EXP | Removidas as rotinas sem chamadas `npcScales`, `heroLevel`, `setNpcLevel` e `addExp`. Preservados o fluxo de adaptação de fichas e os recibos de EXP do interlúdio. |
| Apresentação | Removidos `ART_FIT_ID`, `isVideo`, `glitchNameHl`, o invólucro `glitchName` e os estilos da letra destacada. Os nomes continuam escapados. |
| Arena | `clearArena` só era chamado por um teste. Substituído por uma verificação do fluxo real que preserva os tokens antigos e evita a arena ocupada. Monitorar o acúmulo de cenas em campanhas longas. |
| Diagnóstico | Removido o auxiliar `safe` sem chamadas. O diagnóstico também alerta sobre `otherside-combat` ativo junto com a V2. |
| Transmissão | Corrigido conflito de nome entre o registro de erros e a ocultação de cursores. A câmera automática cancela movimento pendente ao desmontar a cena e agrupa movimentos consecutivos. A resolução pendente omite comandos do mestre no modo transmissão. |
| Mensagens e painéis | Filtro comum de visibilidade para alvos lembrados, ação recente, câmera, efeitos próprios, anúncios e resultados. Desativar a HUD ou o respectivo painel fecha cartões de Estudo e resultados já abertos. A apresentação por módulos externos exige ensaio separado. |

Estas remoções preservam a API registrada em `game.modules.get('otherside-combat-v2').api`. Macros externas que importem diretamente os arquivos internos devem ser conferidas.

## O que ainda depende de compatibilidade

1. `combatLayout` e `layoutMigrated` recuperam a escolha anterior de HUD. Só considerar a retirada após testar um mundo antigo que nunca abriu a V2 atual. `tableLayout` controla a orientação, `hud2Theme` o estilo local e `theme` a paleta da mesa.
2. A migração da prévia, a identidade dos atores e as marcações de ataque das fichas antigas precisam permanecer legíveis. `features/forge/automation.mjs` ainda reconhece ataques antigos sem índice. `powers.mjs` alimenta as reações e `roster.mjs` adiciona criaturas e reforços. Remover a pasta inteira quebraria o combate.
3. `restPending`, `sessionPoints`, `staging` e `exploreReturn` protegem retomadas. Não apagar registros por estarem vazios fora de uma operação. A lista de dados transferíveis fica em `core/migration.mjs`.

## Pendências para decidir a 1.0

| Prioridade | Área | Cenário de aprovação |
|---|---|---|
| Bloqueadora | Combate e animações | No Foundry 14 com ProjectFU 5.0.1, repetir ataque e magia com Azure e Sequencer ligados e desligados. Usar dois tokens da mesma ficha, um espelhado, e um herói sem token. Conferir alvo, orientação, PV e condições uma única vez. |
| Bloqueadora | Sincronização | Mestre, jogador e observador em clientes independentes. Reconectar durante preparação e seleção de alvo. Nenhum alvo residual, comando indevido ou informação privada na transmissão. |
| Bloqueadora | Persistência | Dois mestres, queda de conexão e retomada durante encontro, pagamento, descanso e EXP. Conferir um único débito ou benefício e retorno ao mapa original. |
| Alta | Descanso | Reproduzir os casos de confirmação recusada. Separar cadastro de duas atividades, uso de uma após descanso e exigências de alvo, classe ou item. A interface ainda precisa explicar o motivo de cada bloqueio. |
| Alta | Regras | Verificar Guarda e cobertura em turnos extras, Estudo por ficha e fase, efeitos de Crise por alvo, laços e expiração de benefícios. Conferir as [pendências de regras](PENDENCIAS-REGRAS.md). |
| Alta | Exploração | Percorrer mapa, aldeia, diário privado, masmorra, perigo, combate e volta. Conferir a separação entre conteúdo publicado e segredos em cada troca de cena. |

## Próxima HUD e OBS

Antes do desenho novo, separar a leitura da partida da montagem da tela em `stage.mjs` e `explore.mjs`. Usar os mesmos comandos, permissões e regras das interfaces atuais. A primeira entrega visual deve permitir comparar as três apresentações em um mesmo encontro de teste sem alterar documentos, rolagens ou alvos.

Para o OBS, começar com uma janela de navegador independente, capturada separadamente no OBS. O cliente dedicado fecha aplicações flutuantes do Foundry automaticamente em `broadcast.mjs`. Uma janela externa pode receber dados do cliente conectado pelo mesmo domínio, com canal limitado ao mundo e à sessão. Esse desenho ainda precisa de protótipo. Uma fonte de navegador do OBS pode usar um perfil de navegador separado e exigir conexão própria.

A primeira versão deve mostrar somente os heróis autorizados, com retrato, nome público, PV e PM atuais e máximos. Usar uma lista explícita de personagens, pois a facção aliada também contém NPCs. Excluir chat, dados de ficha completos, alvos privados, controles e segredos. Testar ordem estável, personagens sem token, troca de cena, saída de jogador, reconexão, captura em 1080p e remoção de dados antigos quando a conexão cair.

## Como reproduzir

- `npm run check` conferiu o manifesto, as importações e o código e executou 136 testes sem falha.
- `node tools/settings-inventory.mjs` refaz o inventário. Comparar a saída com `docs/CONFIGURACOES.md`.
- Em Chromium com Playwright e Foundry simulado, foram executados `verify-foundry-shell.cjs`, `verify-floor.cjs` e `verify-combat.cjs` em `prototype/hud-2/`. O último também foi executado com SETTINGS, FIXES, HORIZON e REVIEW, uma variável por vez com valor 1. O teste de ajustes compara 100 combinações de orientação, estilo e paleta. Não é uma inspeção visual de cada tela.
- O [roteiro de instalação e testes](ESTABILIZACAO.md) cobre os ensaios ainda necessários em mesa. Não houve sessão real de Foundry ou captura pelo OBS nesta revisão.
