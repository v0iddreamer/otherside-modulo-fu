# HUD Leque

A HUD do módulo. Criaturas no alto à esquerda, grupo embaixo à esquerda, retrato de quem age à direita com os comandos ao lado.

## Estilos

Em Aparência, o mestre escolhe para toda a mesa e cada jogador pode trocar só na própria tela (veja Visual de cada jogador): Pinceladas (tinta seca, aquarela, giz ou spray), Pixel, Olhar, Colagem, Constelação, Bordado e Terror, com onze paletas prontas e uma própria. Cada estilo tem variações de material:

- Pinceladas, textura: tinta seca, aquarela, giz, spray.
- Pixel, material: névoa, serpente, couro e frascos, ruína com hera.
- Olhar: lâmina, mangá.
- Colagem, papel: creme, caderno, jornal.
- Constelação: noite.
- Terror: sobrenatural, psicológico, slasher, horror corporal, noite branca.

A variação vai em `data-lq-var` e mora em `styles/leque-variacoes.css`; os tons de cada paleta saem de `tones()` em `layout.mjs`. As combinações prontas são a lista `SETS` do mesmo arquivo. Variação nova: opção em `layout.mjs`, bloco no CSS e conferência em `verify-leque.cjs`. PV rosa, PM azul e Crise laranja são iguais em todas as paletas; as ferramentas do mestre seguem a paleta da mesa.

## Visual de cada jogador

O botão da paleta, na borda direita, abre a Aparência do jogador: **Igual à mesa** ou **Meu visual**, com as mesmas opções do mestre. A escolha fica em `visualProprio`, setting de escopo `user`: vai na conta do jogador, não no navegador. `read()` em `layout.mjs` é a única porta: devolve o visual próprio para jogador e sempre o da mesa para o mestre e para a live, mesmo que haja um gravado. Os retratos do OBS saem do computador do mestre, então seguem a mesa. A cor de cada herói continua igual em todas as telas.

## Onde está o código

- `scripts/features/leque/hud.mjs`: monta as peças na tela a partir de uma descrição da cena; `styles.mjs`: forma do leque em cada estilo; `layout.mjs`: opções da mesa; `eyes.mjs`: recorte do olhar.
- `combat.mjs`, `check.mjs`, `exploration.mjs`, `rest.mjs`: descrevem combate, testes, masmorra, cidade e descanso. A viagem se descreve em `features/viagem/vista.mjs`. Regras e gravações continuam nos módulos de sempre.
- `styles/leque.css`; máscaras e molduras em `styles/leque/`.
- Fontes acrescentadas, todas com licença OFL: Alfa Slab One, Barlow Condensed, Philosopher, Grenze Gotisch, IM Fell English (e SC), Libre Caslon Text, Jersey 20, Protest Revolution, Averia Serif Libre, Londrina Solid, Saira Stencil One, Sedgwick Ave Display, Reggae One, Forum, Cinzel, Kalam, Patrick Hand, Abril Fatface e PT Serif. A `Noite.woff2` junta maiúsculas da Cinzel e minúsculas da Forum.
- Céu Noite da Constelação (atlas de estrelas): `styles/leque-atlas.css`, texturas `styles/leque/atlas-*.webp` e a forma `ATLAS` em `styles.mjs`. As cores são do tema: a paleta da mesa não as muda. Cada categoria de criatura tem a própria barra (classe `lq-rk-*` na linha da lista). As figuras de constelação são de Johan Meuris, do [Stellarium](https://github.com/Stellarium/stellarium), sob a [Licença Arte Livre](https://artlibre.org/licence/lal/pt/); as texturas `atlas-*` que as usam seguem a mesma licença.
- Bordado (ponto-cruz sobre retalhos de tecido): `styles/leque-bordado.css`, texturas `styles/leque/bordado-*.webp` e a forma `bordado` em `styles.mjs`. A letra grande é a Jersey 10 recortando uma imagem de pontos (`background-clip: text`): cada ponto da letra mede 1/18,667 do tamanho da fonte, por isso `background-size` vai em `em`. As cores são do tema. `--lq-ke` é a escala da peça; a folga ao lado do texto divide por ela.
- Pixel: `styles/leque-pixel.css`, texturas `styles/leque/pixel-*.webp` e a forma `pixel` em `styles.mjs`. Tudo mede em pontos de uma grade de 640 por 360 (`--px`). Os comandos ficam numa janela só, posicionada por `_placeList()` em `hud.mjs`, no lugar do leque. Cada variação é um material com moldura, cartões, barras e plaquinhas próprios; as cores são do material e a paleta da mesa não as muda. O contorno em degraus do retrato sai de `contorno.mjs`. Os textos em maiúsculas viram caixa normal (`calm()`), menos as siglas.
- Olhar, variação Lâmina (tinta cortada à goiva): `styles/leque-olhar.css` e a forma `CUT` em `styles.mjs`. Cada peça são duas imagens, o papel com os cortes (`olhar-*.webp`) e a silhueta (`olhar-*-m.webp`, usada como máscara); a tinta é a cor da paleta, então as paletas da mesa valem aqui.
- Olhar, variação Mangá: `styles/leque-manga.css` só troca o material; a montagem é a da Lâmina. `manga.mjs` passa a arte do personagem para retícula no navegador, uma vez por imagem, e guarda as últimas. Arte de outro site, sem permissão de leitura, fica no cinza do CSS.
- Pinceladas: `styles/leque-tinta.css` e `tinta-<textura>-*.webp`. O traço cresce com o nome (`len`, em `styles.mjs`).
- Colagem: `styles/leque-papel.css`. Creme: a vida é uma tira de papel que rasga. Caderno: folha de espiral, letra de caneta, vida em marca-texto. Jornal: comandos são manchetes, a segunda cor é a escura da paleta (`--lq-b`) e o retrato é impresso em pontos (`newsprint`, em `manga.mjs`).
- Terror, variação Noite Branca: fim de `styles/leque-terror.css` e `terror-branca-*.webp` (vidraça gelada; quem usava a antiga do Olhar cai nela).

## Sigilo

Nomes de magia, alvos em escolha, anotações da cidade e salas não reveladas nunca entram no HTML de jogador, nem no socket. Exceção pedida pelo mestre (0.15.0): com a tela da transmissão conectada, o golpe e os alvos em escolha vão no campo `live` da mensagem `focus` e só ela os desenha.

## Retratos para o OBS

O computador do mestre desenha cada imagem (`scripts/features/obs/card.mjs`: HTML com o CSS do Leque, virado PNG) e `portraits.mjs` grava `<nome>.png` em `Data/otherside-avatares`, só quem mudou. O OBS usa uma fonte **Imagem** por herói: ela olha a data do arquivo uma vez por segundo e recarrega. A data é lida em segundos inteiros, por isso o mesmo arquivo nunca é gravado duas vezes em menos de 1,1 s. As imagens levam apenas heróis.

Formatos: **Moldura da webcam** (640 por 560, transparente; a faixa de 560 cobre a borda de baixo da moldura e o avatar passa até 80 para o lado), **Cartão do jogador** (980 por 480, com um furo de 600 por 338 para a câmera, que fica atrás dele no OBS) e **Quadro solto** (520 por 600, ou 520 por 800 com o token inteiro).

A chapa do Cartão do jogador (`.lq-chapa`, em `styles/leque-obs.css`) usa o material do estilo e da variação da mesa. O furo da câmera tem posição e tamanho fixos em todos eles: quem já montou a cena no OBS não precisa ajustar nada. Variação nova precisa de chapa, contorno do furo e fundo da foto.

Não voltar à fonte Navegador: o Foundry não deixa páginas de módulo rodarem (.html vira texto; .svg também não abriu no teste real) e o OBS 33 abre arquivo local como `http://absolute/`, de onde o Chromium bloqueia pedidos a localhost. Com o OBS em outro computador, use Abrir em janela e capture a janela.

## Conferência

`node prototype/telas/verify-leque.cjs` confere encaixe em três tamanhos de tela, sigilo por papel, descanso, prévia e retratos, com o Foundry simulado. Uma palavra depois do comando filtra os testes. Artes de exemplo ficam fora do repositório (`ART=<pasta>`).

## Resumo das rodadas

`scripts/features/combat/recap.mjs` refaz o resumo das três últimas rodadas a partir das mensagens do chat que a pessoa pode ver; `preCreateChatMessage` marca cada uma com o combate e a rodada. Criatura oculta no rastreador vira ??? e sussurro só aparece para quem o recebeu. `Leque._recap` acha o vão entre a lista e o grupo: com criatura da cena no lugar, fica só a aba. A transmissão não mostra o resumo.

## Banners, janelas e foco (0.11.0)

- Banners: `scripts/features/leque/banners.mjs` e `styles/leque-banners.css`. Só `transform` e `opacity` se mexem.
- As texturas são imagens prontas; os geradores ficam em `tools/temas/` (veja o LEIA.md de lá). Não use filtro SVG na hora: trava a mesa ao abrir um comando.
- Janelas (preparar encontro, dano, eventos, menu do herói) e cura nos cartões: `styles/leque-janelas.css`.
- Criatura da vez ou na mira: `popFoes` em `scripts/foe-idle.mjs` aumenta, ergue e contorna o próprio token.

## Desempenho (0.11.1)

Nenhum filtro do PIXI deve ficar ligado a cada quadro só para enfeite. O contorno da criatura em foco (`bakeRing` em `scripts/foe-idle.mjs`) é calculado uma vez, vira textura e acompanha o token. Criatura em vídeo não recebe contorno, só o salto. `scripts/perf.mjs` mede a cena aberta com cada parte ligada e desligada.

## Ficha, retrato e OBS (0.12.0)

A ficha (`Leque._inform`) mostra resumo e texto da opção em foco ou da escolhida, sempre acima do leque; embaixo da lista ficam só os botões. O retrato usa o recorte do olhar (`faceFrame` em `scripts/art-fit.mjs`) para todo rosto ter tamanho e altura parecidos; o ajuste manual do Leque fica na flag `quadroLeque`, separada da `frame` do cut-in. A página do OBS é `.svg` porque o Foundry entrega `.html` como texto puro desde a 14.361; `Abrir em janela` é o plano B, com fundo verde.

## Janelas fora do palco

Todo diálogo do módulo abre por `Janela` (`scripts/features/leque/janela.mjs`) e todo painel próprio passa por `dress()`. As duas portas aplicam a classe `osc-janela`, o estilo, a textura e as cores da mesa; a aparência fica em `styles/leque-dialogos.css`. Janela nova não precisa de CSS de tema.

O painel de preparação fica abaixo das janelas do Foundry e some enquanto o sistema inicia o combate, porque o sistema pode fazer uma pergunta nessa hora.

## Camadas

Tudo do módulo fica abaixo da interface do Foundry: o palco em `--osc-camada` (duas camadas abaixo de `#interface`, medida por `Shell.sink`) e os painéis próprios uma acima do palco. Eles se centralizam no espaço que os menus deixam livre (`--osc-l`, `--osc-r`, `--osc-t`, `--osc-b`). A única exceção é a cortina que esconde a cena dos jogadores enquanto o mestre prepara o combate.

## Mover menus (0.25.0)
`mover.mjs` guarda o deslocamento de cada peça em `lequeMoves` (navegador de cada pessoa), na medida do desenho, e o entrega ao CSS como `--mv-<peça>`. Quem redesenha uma peça não precisa saber que ela foi movida.

- Peça nova no palco entra na lista `PIECES` e ganha a linha dela em `leque-mover.css`. `free` marca as janelas, que podem passar por cima do resto.
- `settle` impede que uma peça movida cubra outra: ela recua em direção ao lugar de origem enquanto as duas estão à vista.
- Painéis próprios usam `movable(el, chave)`, em `janela.mjs`. Os diálogos do Foundry já arrastam pelo cabeçalho.
- A Transmissão lê as posições do mestre em `gmPersonal._moves`. Os jogadores ficam com a tela padrão.
- `prototype/telas/verify-menus.cjs [filtro]` abre cada situação como mestre, nos cinco estilos e em duas telas, e mede peça contra peça. O filtro é uma expressão: `^mover`, `^cobre pixel`, `^movido . olhar`.

## Cena de conversa (0.21.0, redesenhada na 0.23.0)

`scripts/features/conversa`, com `styles/leque-conversa.css`.

- `conversa.mjs`: modo da casca (prioridade 45, some durante o combate), palco de 1920 de largura e reações. Todos em cena ficam em quadrados no alto (NPCs à esquerda, jogadores à direita); só o NPC destacado aparece grande, com a caixa saindo dele. Reações são só dos jogadores. O estado fica na configuração de mundo `conversa`, gravada só pelo mestre; encerrar guarda a preparação.
- O botão MESTRE do rodapé abre as ferramentas da mesa acima da barra (`Leque.tools()`); some ao escolher, ao clicar na cena ou no mesmo botão. A lista da conversa fica em `Shell._tableItems`.
- Fundo: escolhido em Preparar conversa (com prévia já no tema) ou no botão FUNDO do rodapé, no meio da cena. Fica em `conversa.fundo`; vazio usa a imagem da cena aberta. Só imagem: vídeo cai no acampamento.
- Ocultar NPCs: `oculto` em cada NPC de `conversa.npcs`. Os jogadores e a live não recebem o quadrado; o mestre o vê apagado, com o olho no canto (`_eye`). OCULTAR NPCS no rodapé vale para todos. Clicar num oculto o faz aparecer grande, sem quadrado, e clicar de novo o tira. O nome continua na configuração do mundo: só some da tela, não de quem abrir as ferramentas do navegador.
- `medidas.mjs`: travas de tamanho, só contas (`tools/conversa.test.mjs`). O rosto vem do olhar marcado na ficha; sem ele, é medido na imagem. O ajuste do mestre fica na ficha (flag `conversa`) ou, sem ficha, no próprio NPC da cena.
- `figuras.mjs`, `sombras.mjs` e `sombras-terror.mjs`: quem não tem imagem vira sombra. As 28 silhuetas de lado (`styles/sombras`, planos chapados em cinza, sem traços do rosto nem época, origem em ORIGEM.md) são refeitas no navegador com o material do tema, uma vez por pessoa, tema e cores. A altura dos olhos e do topo de cada uma fica em `FIGURAS`. Para juntar uma pessoa: a imagem, uma linha em `FIGURAS` e outra em ORIGEM.md (`tools/sombras` desenha).
- `cenario.mjs`: cada estilo trata a própria imagem de fundo, uma vez, e guarda o resultado parado.
- `falas.mjs`: falas prontas, guardadas num diário com permissão NENHUMA (flag `lista`). O jogador só recebe a fala quando ela é mostrada: `frase`, `efeito` e `vez` em `conversa`. `vez` muda a cada fala, para repetir a mesma com o efeito de novo.
- `imagens.mjs`: cada imagem é baixada uma vez, sem limite de tempo e com novas tentativas; depois de 4 s, um personagem desenhado segura o lugar até ela chegar.
- `movimento.mjs`: entrada e saída do NPC (um gesto por estilo), da barra e dos quadrados, e o gesto de cada efeito. Só deslocamento e opacidade; com movimento reduzido, tudo é imediato.
- `preparo.mjs`: janela de preparo e ajuste de tamanho. `figuras.mjs`: personagens sem token. `reacoes.mjs`: as reações.

- Loja: o saco no quadrado do NPC abre a janela do mestre (`loja-mestre.mjs`). O estoque, com o item completo, fica num diário com permissão NENHUMA (flag `lojas`), pela mesma chave das falas (`ownerOf`). Aberta, a vitrine vai em `conversa.loja` (`publica`, em `loja.mjs`): nome, preço, estoque e o resumo de cada item. Ela só aparece com o vendedor em destaque.
- Quem joga pede por `ljpede`; `Trocas` confere tudo de novo no mestre responsável, uma troca por vez, e responde por `ljfeito`. Desfazer vale para as últimas 12 trocas da sessão, na tela do mestre que as gravou. Contas e textos em `loja-regras.mjs` (`tools/loja.test.mjs`).
- As placas da loja reaproveitam `.cv-lugar` (comum) e `.cv-tit` (escolhida): tema novo na conversa já veste a loja. O resto está em `styles/leque-loja.css`.

Conferência: `node prototype/telas/verify-conversa.cjs [pasta]` e `verify-loja.cjs [pasta]`.

## Constelação (0.22.0)

Painéis são faixas de noite que somem nas pontas, com um fio só em `--lq-or`; etiquetas têm ponta em losango (`--lq-losango`) e as juntas levam estrela de quatro pontas (`--lq-estrela`). Nada de moldura dupla, canto redondo ou círculo cortado pela borda da tela. O único círculo é o do céu Eclipse, e ele cabe inteiro.
