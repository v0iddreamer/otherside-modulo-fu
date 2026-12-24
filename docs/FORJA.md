# Forja de Criaturas · OtherSide V2

> Desligada por padrão desde a 0.14.0. Para religar: Configurações, OtherSide, **Usar a Forja de Criaturas**, e recarregue a mesa. As criaturas já criadas e seus poderes continuam funcionando com ela desligada.

Use uma cópia do mundo com Foundry 14 e ProjectFU 5.0.1. Entre as variantes do OtherSide, ative apenas a V2 estável. O mestre abre **Forja** no editor do mapa ou na proposta de encontro, **Forja de Criaturas** durante a preparação da cena ou **Forja de Criaturas · adaptar** no menu de um NPC. O acesso por macro é `game.modules.get("otherside-combat-v2").api.openForge()`.

O [Oráculo e a galeria de arte](ORACULO.md) ajudam a montar uma proposta e escolher o retrato. Escolha o conjunto ou defina token, retrato e apresentação separadamente.

## Testar uma criatura em combate

1. No menu do mestre, abra **Mesa → Forja de Criaturas**. Use **Criar e adicionar ao combate** para salvar a ficha e abrir o seletor com uma cópia marcada. Se cancelar o seletor, a ficha continua salva.
2. Para usar fichas existentes, abra **Mesa → Iniciar combate** ou **Adicionar criaturas salvas ao combate** na Forja. Escolha os heróis, indique a quantidade de cada criatura e clique em **Abrir arena**. Não é preciso habilitar o sorteio de encontros. O menu de contexto de um NPC no diretório de atores também oferece **Adicionar ao combate · OtherSide**.
3. Com a preparação ativada, ajuste o cenário e use **Adicionar criaturas** para incluir mais oponentes antes de **Liberar combate**. Durante o combate, **Mesa → Adicionar criaturas** insere reforços no encontro atual. As cópias têm PV independentes.
4. Em mapas de exploração o módulo usa a cena de batalha configurada para o terreno e o período, se válida e livre, ou uma arena separada. Quando a preparação de uma versão anterior está sobre o mapa, clique em **Abrir na arena** e confira os participantes. O registro e os tokens antigos ficam preservados. O seletor recria os inimigos a partir das fichas do mundo, sem alterações exclusivas dos tokens antigos.

## Criar para uma viagem

1. Em **Preparar combate**, escolha o tema e abra **Forja**. Confira a função, espécie, patente e nível. O nível sugerido é o primeiro patamar de criação rápida igual ou superior ao do grupo. Ele pode ficar fora da ameaça apropriada.
2. Defina nome e quatro traços separados por vírgula. Use uma arte disponível no Foundry. Revise a prévia depois de qualquer sorteio.
3. Escolha os poderes. O contador mostra as escolhas livres após as decisões fixas. Consulte os [gatilhos e decisões do mestre](REGRAS.md#forja-de-criaturas-em-combate). Antes de criar, confira se o efeito já entrou nos valores da prévia.
4. Para sugerir ações, escreva por exemplo `N F G` na rotina de uma Sentinela. A sequência considera as rodadas e a posição do turno, sem interpretar o histórico de ações. N usa o ataque normal, F o forte, M a magia e G a guarda. A prioridade em Crise é opcional. O mestre decide se executa a sugestão.
5. Se desejar, marque a inclusão nas listas de lugar e tema. Salve e confira a ficha na pasta **OtherSide · Forja**. Sorteie novamente no encontro. A inclusão torna a criatura candidata, sem garantir a seleção. O filtro **Listas do mestre** inclui adições manuais. Os ajustes de ameaça e de NPCs aliados valem para a proposta atual.
6. A biblioteca abre o rascunho da Forja para criar uma variante. Alterações posteriores na ficha precisam ser revistas. Uma ficha externa arrastada para a janela gera uma cópia de nível adaptado. A adaptação não cadastra automaticamente o resultado nas listas.

## Ataques e sorteios

- **Livro Básico, p. 303** · Use **Adicionar ataque básico** para criar quantos ataques precisar, cada um com nome, dados, alcance e tipo de dano próprios. Os adicionais começam em RA + 5. Neste editor os poderes que modificam um ataque básico se aplicam ao primeiro. Configure outras combinações diretamente na ficha.
- **Bestiário I, pp. 32, 37, 45 e 48** · Brutamontes e Sentinela já têm ataque forte. Caçador e Sabotador podem escolhê-lo em Poderes. A versão do Caçador usa DES + AST e Multi (2). A do Sabotador impede recuperação de PV até o fim do próximo turno do alvo. Os efeitos condicionais exigem controle manual. A quantidade de ataques disponíveis não aumenta os turnos da criatura.
- **Encontros** · Ao escolher lugar ou tema, você pode permitir o sorteio da criatura em cada lista indicada. Deixe desmarcado para criar só a ficha. O aviso de revisão lembra de conferir efeitos manuais antes de salvar.

## Escopo das regras

- **Livro Básico, pp. 293–295 e 302–311.** Distribuição inicial, aumentos, estatísticas, orçamento, espécies, bônus de patente e uma seleção de poderes. O mestre pode completar a ficha no ProjectFU. Equipamentos e escolhas adicionais precisam de conferência manual.
- **Bestiary Vol. I, pp. 24–53 e 70–73.** Seis funções e oito espécies. Esta versão implementa um subconjunto das combinações. Exemplos de escolhas fixas são os PV adicionais do Brutamontes soldado ou elite, Lento no ataque normal da Sentinela e um feitiço com 10 PM adicionais para Mago e Suporte. O método não equipa itens. O ProjectFU pode mostrar espaços para humanoides se o equipamento de NPC estiver habilitado no mundo.
- **Bestiário, pp. 54–73.** Há exemplos de cada família de chefe e uma desvantagem. Desvantagem concede uma escolha de função. Os oito poderes de chefe disponíveis têm efeitos automatizados. Catástrofe, Desgaste e Reforços exigem confirmação. Mostre relógios relevantes aos jogadores. Multi (2) é reconhecido pela HUD do OtherSide.
- **Bestiário, pp. 80–83.** A adaptação altera nível, PV, PM e modificadores de testes e dano em cópia com função personalizada. Confira efeitos de dano fixo, progressão de habilidades, equipamentos e partes. Não converte patentes de fichas externas nem redesenha chefes. O limite de seis soldados por campeão vem do esquema do ProjectFU 5.0.1.
- Temas, ordem de afinidades, preferências de sorteio e sugestões de ação organizam escolhas do mestre. Não concedem bônus. Não há geração de imagens nem inclusão dos PDFs no pacote.

## Conferência em mesa

Teste primeiro o exemplo da p. 28 do Bestiário. Crie um Brutamontes Construto Elite de nível 30. Espere 260 PV, Crise 130, 70 PM, iniciativa 10, Precisão +3 e dano adicional +5. Verifique uma rolagem de ataque normal contra dois alvos e uma de ataque forte contra um. Teste o gasto de PM de Glacies com um Mago. Compare a ficha após recarregar o mundo. Se a validação detectar divergência após gravar o ator, ele fica para conferência sem entrar nas listas.

A verificação automática cobre cálculos, dados de ficha e filtros. O Foundry real, as rolagens e o comportamento em vários clientes ainda precisam de validação. Partes independentes, transições de fase, catálogo completo de habilidades e conversões de patente de perfis externos ficam fora desta prévia.

## Automação de combate

Use a ficha gerada pela Forja com o módulo ativo, o mestre conectado e a automação de duração de efeitos do ProjectFU ligada. A ficha e a HUD passam pelo mesmo cálculo de dano do sistema. Alterar PV manualmente ignora esse cálculo.

- **Emboscada** eleva DES em um passo na primeira rodada, até d12. A Forja remove apenas o efeito que criou ao mudar de rodada ou encerrar o combate. A ficha fora de combate mostra o dado original.
- **Caçador** soma 5 ao aplicar dano normal a cada alvo em Crise antes das afinidades. O valor genérico no cartão de ataque pode não incluir o bônus. A partir do nível 30, o ataque normal ignora resistência quando o Caçador está em Crise. O Sabotador faz isso fora de Crise. A opção de ignorar resistência da Sentinela também entra nesse cálculo.
- **Isca** usa o resultado par de Precisão de um ataque corpo a corpo. No erro, dispara a reação. No acerto, aguarda a mensagem de dano correspondente. O ataque livre usa RA zero. Se o dano não gerar mensagem ou a ação passar por outro fluxo, confira a reação manualmente.
- **Brutamontes** Soldado ou Elite pode trocar os 10 PV de personalização por Mau humor, com 5 de dano adicional no ataque normal em Crise. O Oráculo sugere essa opção para construtos dessa função.
- **Sabotador e Sentinela** aplicam a condição escolhida em acertos normais. O Sabotador com Envenenado ou Furioso ganha uma vulnerabilidade adicional. O ataque forte do Sabotador aplica um efeito que zera o multiplicador de recuperação de PV até o fim do próximo turno do alvo. Acompanhe a expiração se o controle de duração estiver desligado.
- **Recuperação de PM** após ataque normal aplica o valor do poder selecionado.

O bloqueio do ataque forte de Caçador vale na HUD e em Isca. O mestre indica quem vê ou ouve a sentinela, confirma ações de chefe e resolve exceções narrativas. Consulte [os gatilhos por poder](REGRAS.md#forja-de-criaturas-em-combate). Confira as reações se editar ou refizer um teste no chat.
