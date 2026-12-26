# Inventário de configurações do OtherSide

Gerado com `node tools/settings-inventory.mjs`. A leitura direta mostra onde começar a revisão. Uma referência no código não comprova o efeito durante uma sessão. As opções internas incluem dados salvos no mundo.

## 40 opções visíveis

| Chave | Escopo | Função | Leituras em scripts/ |
|---|---|---|---|
| `tableLayout` | Mesa | Interface · HUD de combate | `cutin.mjs`, `features/leque/hud.mjs`, `features/leque/layout.mjs`, `main.mjs`, `personal.mjs`, `stage.mjs`, `staging.mjs` |
| `cardDouble` | Local | Interface · Duplo clique no cartão | `features/leque/combat.mjs`, `stage.mjs` |
| `prepareBattle` | Mesa | Combate · Preparar antes de iniciar | `features/encounters/session.mjs`, `staging.mjs` |
| `forja` | Mesa | Criaturas · Forja de Criaturas | `util.mjs` |
| `enabled` | Mesa | Interface · Ativar HUD | `azure-bridge.mjs`, `battle-stats.mjs`, `features/conversa/conversa.mjs`, `features/encounters/session.mjs`, `features/forge/automation.mjs`, `features/forge/powers.mjs`, `features/interlude/interlude.mjs`, `features/leque/hud.mjs`, `features/shell/results.mjs`, `features/shell/shell.mjs`, `main.mjs`, `scan.mjs`, `stage.mjs`, `staging.mjs` |
| `theme` | Mesa | Interface · Tema | `main.mjs`, `personal.mjs`, `stage.mjs` |
| `hud2Theme` | Local | Interface · Estilo da HUD | `features/shell/shell.mjs`, `personal.mjs`, `stage.mjs` |
| `uiScale` | Local | Interface · Tamanho da interface | `features/leque/hud.mjs`, `personal.mjs`, `stage.mjs` |
| `bigText` | Local | Interface · Texto ampliado | `personal.mjs`, `stage.mjs` |
| `chatCombat` | Local | Interface · Recolher o chat no combate | `features/shell/shell.mjs` |
| `resultPanel` | Mesa | Combate · Painel de resultados | `features/shell/results.mjs`, `stage.mjs` |
| `scanCard` | Mesa | Combate · Ficha do inimigo ao Estudar | `scan.mjs` |
| `tokenLabels` | Mesa | Combate · Nome e barra embaixo dos tokens | `stage.mjs` |
| `heroColors` | Mesa | Combate · Cor de cada herói na vez dele | `cutin.mjs`, `features/interlude/interlude.mjs`, `features/leque/hud.mjs`, `hero-color.mjs`, `stage.mjs` |
| `autoFrame` | Mesa | Combate · Enquadrar retratos automaticamente | `art-fit.mjs` |
| `foeFocus` | Mesa | Combate · Vez das criaturas em destaque | `stage.mjs` |
| `glowTurn` | Mesa | Combate · Brilho glitch na criatura da vez | `main.mjs`, `stage.mjs` |
| `foeIdle` | Mesa | Combate · Tokens dos inimigos animados | `foe-idle.mjs` |
| `intensity` | Mesa | Apresentação · Intensidade dos efeitos | `cutin.mjs`, `stage.mjs` |
| `cutIns` | Mesa | Apresentação · Cut-ins de turno | `cutin.mjs` |
| `cutInVillain` | Mesa | Apresentação · Cut-in grande do vilão/campeão | `cutin.mjs` |
| `skillBand` | Mesa | Apresentação · Faixa da habilidade usada | `cutin.mjs` |
| `battleScreens` | Mesa | Apresentação · Telas de ENCONTRO e VITÓRIA/DERROTA | `cutin.mjs` |
| `critArt` | Mesa | Apresentação · Arte de crítico e falha crítica | `cutin.mjs` |
| `glitch` | Mesa | Apresentação · Efeito glitch | `stage.mjs` |
| `hideFoundry` | Mesa | Foundry · Esconder barra de macros e lista de jogadores em combate | `stage.mjs` |
| `hideFoundryTarget` | Mesa | Foundry · Esconder marcações do Foundry nos tokens | `main.mjs` |
| `hideFoundryNumbers` | Mesa | Foundry · Esconder números de dano/cura do Foundry | `main.mjs` |
| `sfxVolume` | Local | Preferências · Volume dos sons da interface | `personal.mjs`, `sfx.mjs` |
| `attackSpeed` | Local | Preferências · Velocidade dos ataques (%) | `settings.mjs` |
| `reduceFx` | Local | Preferências · Reduzir efeitos | `features/leque/hud.mjs`, `personal.mjs`, `settings.mjs`, `stage.mjs` |
| `showCutIns` | Local | Preferências · Mostrar cut-ins | `cutin.mjs`, `personal.mjs` |
| `streamMode` | Local | Transmissão · Modo transmissão | `util.mjs` |
| `streamFollowsGm` | Mesa | Transmissão · Usar estilo do mestre | `features/leque/mover.mjs`, `personal.mjs`, `stage.mjs` |
| `debug` | Local | Diagnóstico · Modo depuração | `core/log.mjs` |
| `exploreOn` | Mesa | Exploração · Mapa de região | `explore.mjs` |
| `npcPortraits` | Mesa | Exploração · Retratos de NPCs | `features/npcs/npc-gen.mjs` |
| `streamUser` | Mesa | Transmissão · Usuário do OBS | `features/obs/portraits.mjs`, `util.mjs` |
| `streamView` | Mesa | Transmissão · Câmera | `broadcast.mjs` |
| `streamVolume` | Mesa | Transmissão · Volume | `sfx.mjs` |

## 31 registros internos

| Chave | Escopo | Função | Leituras em scripts/ |
|---|---|---|---|
| `lequeStyle` | Mesa | Estilo | Rever acesso indireto |
| `lequeTexture` | Mesa | Textura | Rever acesso indireto |
| `lequePixel` | Mesa | Variação | Rever acesso indireto |
| `lequeOlhar` | Mesa | Variação | Rever acesso indireto |
| `lequeColagem` | Mesa | Papel | Rever acesso indireto |
| `lequeConstelacao` | Mesa | Céu | Rever acesso indireto |
| `lequePalette` | Mesa | Paleta | Rever acesso indireto |
| `lequeRing` | Mesa | Borda dos status | Rever acesso indireto |
| `lequeRingFx` | Mesa | Efeito da borda | Rever acesso indireto |
| `lequeRingColor` | Mesa | Interno | `features/leque/layout.mjs` |
| `lequeColors` | Mesa | Interno | `features/leque/layout.mjs` |
| `forjaPalavras` | Mesa | Interno | `features/forge/ui.mjs` |
| `staging` | Mesa | Interno | `battle-bg.mjs`, `explore.mjs`, `features/encounters/session.mjs`, `features/forge/roster.mjs`, `staging.mjs` |
| `personal` | Local | Interno | `personal.mjs` |
| `gmPersonal` | Mesa | Interno | `features/leque/mover.mjs`, `personal.mjs`, `stage.mjs` |
| `lequeMoves` | Local | Interno | `personal.mjs` |
| `layout` | Local | Interno | `personal.mjs`, `stage.mjs` |
| `combatLayout` | Local | Interno | `main.mjs` |
| `layoutMigrated` | Mesa | Interno | `main.mjs` |
| `exploreBattle` | Mesa | Interno | `explore.mjs`, `features/encounters/encounter.mjs` |
| `encounterTheme` | Mesa | Interno | `features/encounters/encounter.mjs` |
| `encounterPools` | Mesa | Interno | `features/encounters/encounter.mjs`, `features/forge/ficha.mjs` |
| `exploreReturn` | Mesa | Interno | `explore.mjs`, `features/encounters/session.mjs`, `staging.mjs` |
| `interlude` | Mesa | Interno | `features/interlude/interlude.mjs`, `features/shell/shell.mjs` |
| `conversa` | Mesa | Interno | `features/conversa/conversa.mjs` |
| `restPending` | Mesa | Interno | `features/interlude/interlude.mjs`, `features/interlude/operations.mjs`, `features/settlements/settlement.mjs` |
| `sessionPoints` | Mesa | Interno | `features/interlude/interlude.mjs`, `features/interlude/operations.mjs` |
| `visualLibrary` | Mesa | Interno | `features/forge/collections.mjs` |
| `obsOn` | Mesa | Interno | `features/obs/portraits.mjs` |
| `obsPath` | Local | Interno | `features/obs/portraits.mjs` |
| `obsLook` | Mesa | Interno | `features/obs/portraits.mjs` |

## Menus adicionais do Foundry

- `appearance` · Aparência da HUD · Todos
- `collections` · Forja · Biblioteca visual · Mestre
- `obsRetratos` · Retratos no OBS · Mestre
- `medir` · Medir desempenho · Todos
- `migration` · Trazer dados da V2 · Todos
