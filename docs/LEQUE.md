# HUD Leque

Terceira opção em Interface · HUD de combate. Criaturas no alto à esquerda, grupo embaixo à esquerda, retrato de quem age à direita com os comandos ao lado. Original e Horizonte não mudam.

## Estilos

Em Personalizar HUD, o mestre escolhe para toda a mesa: Pinceladas (tinta seca, nanquim, aquarela, giz ou spray), Pixel, Olhar, Colagem e Constelação (em avaliação), com quatro paletas prontas e uma própria. PV rosa, PM azul, Crise laranja e ferramentas do mestre em amarelo são iguais em todas as paletas.

## Onde está o código

- `scripts/features/leque/hud.mjs`: monta as peças na tela a partir de uma descrição da cena; `styles.mjs`: forma do leque em cada estilo; `layout.mjs`: opções da mesa; `eyes.mjs`: recorte do olhar.
- `combat.mjs`, `check.mjs`, `exploration.mjs`, `rest.mjs`: descrevem combate, testes, viagem, masmorra, cidade e descanso. Regras e gravações continuam nos módulos de sempre.
- `styles/leque.css`; máscaras e molduras em `styles/leque/`.
- Fontes acrescentadas, todas com licença OFL: Alfa Slab One, Barlow Condensed e Philosopher.

## Sigilo

Nomes de magia, alvos em escolha, anotações da cidade e salas não reveladas nunca entram no HTML de jogador ou transmissão, nem no socket.

## Retratos para o OBS

`scripts/features/obs/portraits.mjs` grava `obs-retratos-<código>.json` na pasta persistente do módulo, no máximo uma vez por segundo e só quando algo muda. `obs/retratos.svg` lê esse arquivo sem login. O arquivo leva apenas heróis. Quem tiver o link vê esses dados; Trocar código invalida o link antigo.

## Conferência

`node prototype/hud-2/verify-leque.cjs` confere encaixe em três tamanhos de tela, sigilo por papel, descanso, prévia e retratos, com o Foundry simulado. Uma palavra depois do comando filtra os testes. Artes de exemplo ficam fora do repositório (`ART=<pasta>`).

## Banners, janelas e foco (0.11.0)

- Banners: `scripts/features/leque/banners.mjs` e `styles/leque-banners.css`. Só `transform` e `opacity` se mexem.
- Traços das Pinceladas e névoa do Pixel são imagens prontas, geradas por `node tools/pinceladas.cjs`. Não use filtro SVG na hora: trava a mesa ao abrir um comando.
- Janelas (preparar encontro, dano, eventos, menu do herói) e cura nos cartões: `styles/leque-janelas.css`.
- Criatura da vez ou na mira: `popFoes` em `scripts/foe-idle.mjs` aumenta, ergue e contorna o próprio token.

## Desempenho (0.11.1)

Nenhum filtro do PIXI deve ficar ligado a cada quadro só para enfeite. O contorno da criatura em foco (`bakeRing` em `scripts/foe-idle.mjs`) é calculado uma vez, vira textura e acompanha o token. Criatura em vídeo não recebe contorno, só o salto. `scripts/perf.mjs` mede a cena aberta com cada parte ligada e desligada.

## Ficha, retrato e OBS (0.12.0)

A ficha (`Leque._inform`) mostra resumo e texto da opção em foco ou da escolhida, sempre acima do leque; embaixo da lista ficam só os botões. O retrato usa o recorte do olhar (`faceFrame` em `scripts/art-fit.mjs`) para todo rosto ter tamanho e altura parecidos; o ajuste manual do Leque fica na flag `quadroLeque`, separada da `frame` do Original. A página do OBS é `.svg` porque o Foundry entrega `.html` como texto puro desde a 14.361; `Abrir em janela` é o plano B, com fundo verde.
