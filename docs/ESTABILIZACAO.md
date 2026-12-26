# OtherSide Combat V2 · Canal estável

A versão estável inclui a [Forja de Criaturas](FORJA.md), a [biblioteca de arte](ORACULO.md) e a [revisão de integração](AUDITORIA-0.9.3.md). As [validações em mesa](PENDENCIAS-REGRAS.md) continuam em aberto.

O canal estável usa o identificador `otherside-combat-v2`. O [manifesto](https://github.com/v0iddreamer/otherside-combat-v2/releases/latest/download/module.json) instala a última versão publicada. A escolha de HUD vale para toda a mesa. Na Original, os blocos mantêm as posições personalizadas. Na Horizonte, a equipe fica à direita e os comandos do mestre abaixo dos inimigos. Em ambas, os poderes aparecem na ação da criatura ou em **Mesa**, e a descrição longa fica recolhida.

## Instalação e retorno à versão anterior

1. Faça um backup restaurável do mundo e guarde as pastas atuais dos módulos. Use uma instalação de teste ou outro diretório de dados do Foundry. Substituir uma pasta de módulo afeta todos os mundos que usam aquele identificador.
2. Termine combates, preparações, retornos, pagamentos e interlúdios em andamento. Desative a prévia e a versão original antiga. Preserve os arquivos e os dados das versões anteriores.
3. Com o Foundry de teste fechado, extraia o ZIP de instalação em `Data/modules/`. A estrutura esperada é `Data/modules/otherside-combat-v2/module.json`. Evite mesclar arquivos antigos. O alvo é Foundry 14 com ProjectFU 5.0.1.
4. Abra a cópia do mundo. Ative apenas **OtherSide Combat V2** entre as variantes do módulo. Confira se a versão instalada coincide com o manifesto estável. A HUD Original e a Horizonte continuam disponíveis.
5. Para desfazer o teste, volte à instalação anterior com o respectivo backup do mundo. O inventário JSON serve para conferência e pode conter segredos do mestre. Guarde-o em local privado.

## Se você usava a prévia da V2

O mestre ativo abre **Ajustes → Dados da prévia**. O Foundry também oferece **Configurações do módulo → Dados da prévia → Revisar migração**. Cada jogador confere as preferências do seu próprio navegador. Use o mesmo endereço e perfil do navegador em que elas foram salvas. Em uma instalação de teste com outro endereço, as preferências locais podem não aparecer.

- Abra a revisão e baixe o inventário antes de copiar. Confira mundo e navegador. Se a lista estiver vazia apesar de haver dados conhecidos na prévia, interrompa o teste e preserve o backup.
- **Copiar** transfere chaves ausentes. **Manter a versão principal** indica conflito. Compare os valores e preserve a origem até decidir. **Revisar manualmente** identifica registros incompatíveis ou vínculos ambíguos. Os fundos internos de arena e acampamento passam a apontar para o pacote principal.
- Após confirmar, recarregue e abra a revisão novamente. A segunda passagem deve propor zero cópias dos mesmos registros. Confira em especial a cena de exploração, o diário privado, os retratos, a biblioteca da Forja e os efeitos.
- A origem suportada é `otherside-combat-v2-preview`. A operação não converte o módulo V1, compêndios externos, alterações individuais de atores internos a tokens ou combates em andamento. Dados da prévia continuam na origem. Não desinstale a prévia até concluir a conferência.

## Roteiro de mesa

Use o mestre e uma conta de jogador em dois navegadores. Faça o primeiro teste com **Preparar antes de iniciar** ligado. Faça outro com a opção desligada.

| Passo | Como verificar | Resultado esperado |
|---|---|---|
| 1. Forja | No menu do mestre, abra **Forja de Criaturas**. Gere “lobo normal”, “lobo alfa chefe de matilha” e “sacerdotisa humana de suporte, vilã menor”. | O lobo e o líder diferem em função e ataques. A sacerdotisa é humanoide, de suporte e vilã menor. Antes de salvar, confira patente, custos e poderes manuais. |
| 2. Composição | Abra **Preparar encontro**, escolha dois lobos, pesquise outra ficha e alterne entre Forja, Mundo, Azure e Selecionadas. | As quantidades sobrevivem à troca de filtro. Azure aparece se o compêndio estiver ativo e tiver NPCs. A contagem em soldados auxilia a escolha. Fichas importadas permanecem na biblioteca mesmo ao cancelar. |
| 3. Viagem | Com três hexágonos por dia, atravesse d8, d12 e d8 sem modificadores. Faça outro trecho com uma rolagem antes de partir. | A primeira rolagem automática usa d12. A antecipada já cobre o próximo trecho. Assentamento ou ruína encerra um trecho curto. Para parar em outro lugar antes do fim do dia, use **Rolar viagem** depois de caminhar e antes de descansar. |
| 4. Tema | Em um perigo escolha **Frio e esquecido** e alterne a exigência do terreno. Abra **Como o sorteio filtrou as fichas**. | O resumo identifica em que etapa o conjunto diminuiu. Sem formação adequada, o mestre escolhe se amplia a busca. Confira os dados efetivos do seu Azure. |
| 5. Cancelamento | Prepare um combate de uso único no mapa, adicione um reforço e recarregue a tela do mestre. Use **Cancelar e voltar**. | O jogador fica em espera durante a preparação. O evento continua disponível. O mapa mantém seus tokens originais e as cópias da tentativa saem da arena. Uma preparação interrompida antes de concluir o rastreador pode ser cancelada. |
| 6. Liberação | Repita o encontro e libere a batalha. Faça o mesmo a partir de um perigo e de uma masmorra. | O combate começa em outra cena. O evento de uso único só é consumido após o início confirmado. Na masmorra o mestre ainda decide quando concluir a sala. |
| 7. HUD | Alterne Original e Horizonte. Em cada uma, abra e recolha o chat, cure três aliados e ataque com uma criatura. Repita em 1366 × 768 e 1920 × 1080. | Confira a posição dos comandos, os cartões marcados, o retrato do alvo e a preferência comum de layout, inclusive ao reconectar. Este é um teste visual pendente. |
| 8. Regras | Na rodada 1 confira Emboscada. Na 2 confira a remoção. Compare uma Mordida em alvo saudável e em Crise. Resolva duas reações de Isca. | DES sobe um passo, até d12, na rodada 1. Mordida normal recebe +5 contra alvo em Crise. Cada ataque elegível tem a própria reação. O lobo adaptado preserva seus poderes. |
| 9. Estudo | Confira as faixas impressas pelo cartão. Para a edição brasileira do Básico, pp. 70 e 319, configure a regra revisada do ProjectFU em 7/10/13. Teste 6, 7, 10 e 13. | Abaixo de 7, o cartão não mostra espécie, patente nem valores. A primeira faixa libera espécie, patente e máximos de PV e PM. As próximas acrescentam dados e depois ataques e magias. O módulo respeita a opção da mesa, inclusive 10/13/16. |
| 10. Resolução | Derrube os dois lados. Escolha **Continuar na cena**, resolva efeitos e, quando apropriado, conclua pelo rastreador. | A queda simultânea não declara vitória. A primeira decisão mantém o combate aberto. Ao terminar, confira o retorno ao mapa e eventuais chegadas pendentes. |
| 11. Descanso | Em uma cópia descartável, acompanhe saldos e recuperação de cada ficha. Havendo interrupção, retome com o mesmo grupo, local e forma de pagamento. | O módulo acompanha os débitos e as fichas concluídas. Um saldo alterado por fora interrompe a retomada para conferência. Confira também relógio e ingredientes. |
| 12. EXP | Abra **Mesa → Fim da sessão** no mapa. Marque 4 PJs, 7 Fabula e 2 Ultima. Confira e confirme. Abra depois a EXP do Interlúdio. | Cada participante recebe 8 EXP. O recibo é compartilhado pelos dois caminhos. **Nova sessão** libera a próxima distribuição. Evite pagar também pela ferramenta externa do sistema. |
| 13. Impacto antes do dano | Com Azure, Sequencer e reação ao acerto ativos, acerte duas criaturas, uma espelhada e outra sem espelho. Aguarde antes de clicar em **Aplicar dano**. | Confira no mestre e no jogador se a arte fica em pé e mantém a direção durante a tremida. Repita com uma magia e só depois aplique o dano. |

## Alcance da validação

Execute `npm ci` e `npm run check` para verificar o código e os testes de regras. A revisão visual usa `node prototype/hud-2/verify-combat.cjs` com Playwright e Chromium, primeiro sem variáveis, depois com `HORIZON=1` com `FIXES=1` e por fim com `REVIEW=1`. A última passagem alterna as duas HUDs em duas resoluções, com a lateral aberta e fechada. A auditoria adicional usa serviços simulados. A checagem de 1.008 combinações confirma que há ataque e que os modelos passam no validador local. A checagem de 126 pares compara PV e PM. Nenhuma delas certifica a ficha inteira. O teste em Chromium simula as janelas do Foundry.

Faltam a atualização de um mundo real, a sincronização entre clientes e a conferência com ProjectFU e Azure ativos. Continuam sob controle da mesa a repetição de Estudo por personagem e transformação, as exceções narrativas a 0 PV, as escolhas situacionais descritas em [Regras](REGRAS.md) e os poderes personalizados. As reações em espera dependem da sessão do mestre. Em caso de queda durante efeitos auxiliares do descanso, confira ingredientes e relógio antes de repetir. O Oráculo interpreta palavras-chave localmente e pode omitir pedidos complexos. Nenhuma imagem foi gerada.
