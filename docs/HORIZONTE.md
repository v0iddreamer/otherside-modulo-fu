# Horizonte · teste de combate

Na Prévia HUD 0.7.13, o mestre escolhe **Configurações do módulo → Interface · HUD de combate → Horizonte · vertical**. A escolha vale para o mundo inteiro. Na primeira entrada, o mestre ativo transfere sua escolha anterior deste navegador. Original continua disponível e conserva as posições personalizadas. Use apenas um OtherSide ativo no mundo.

A rodada fica no alto. Os inimigos ficam à esquerda e os cartões de PV e PM dos aliados ficam à direita. O cartão continua acionando turnos e recebendo a seleção de cura. No canto inferior direito, as listas de itens e magias abrem acima dos comandos, com custo e resumo. Feche com o X ou use Voltar.

A seta do mestre abre as ferramentas de mesa, incluindo Exploração e Interlúdio. O painel do mestre fica sob as barras das criaturas. O grupo se desloca quando a barra lateral abre. As notificações flutuantes do chat ficam ocultas durante o combate. Horizonte usa posições automáticas e limita a ampliação para manter os comandos na tela. O posicionamento manual continua em Original. O mapa e as coordenadas dos tokens não mudam.

## Verificação

Com Chromium instalado e Playwright disponível, execute na raiz do projeto.

```sh
HORIZON=1 CHROMIUM_PATH=/usr/bin/chromium HUD_CAPTURE=/tmp/hz- node prototype/hud-2/verify-combat.cjs
```

O teste usa fichas simuladas e sentinelas ilustrativas. As ilustrações de teste ficam fora do pacote. Confira com a arte do mundo, com o chat aberto e fechado, nas duas funções da mesa.

## Chão de combate

O mestre escolhe **Cenário → Superfície** por cena. Confira a prévia antes de aplicar.

- **Sem extensão** preserva o enquadramento original e aceita vídeo.
- **Extensão automática** projeta a faixa inferior de uma imagem fixa em perspectiva. Use uma faixa com pouca vegetação ou objetos.
- **Textura personalizada** aceita uma imagem própria. Prefira texturas sem emendas. Também há sete materiais desenhados localmente por código, sem IA.

Ajuste a altura e a perspectiva para alinhar o piso aos pés das criaturas. A transição suaviza o início da projeção ou a mistura da textura com o fundo. O piso cobre a base do cenário e preserva o enquadramento do fundo. Ao fim do combate, o fundo original volta.

## Preparar encontro

A opção **Combate · Preparar antes de iniciar** vem ligada. Ao iniciar o encontro, os jogadores veem a tela de espera. O mestre pode ajustar o cenário e o chão, escolher a HUD e editar participantes pelo rastreador. A tela de espera é visual e não altera permissões de acesso.

A preparação move os tokens das criaturas do combate para a esquerda e os espelha, considerando artes que originalmente olham para a esquerda. Clique no nome para inverter uma arte. **Organizar criaturas** ou aplicar um chão na preparação refaz a formação. Ajuste posições individuais depois disso. **Liberar combate** inicia a rodada. **Encerrar espera** mostra a cena sem iniciar a rodada e mantém as alterações nos tokens.

Em **Interface · Duplo clique no cartão**, escolha iniciar o turno ou abrir a ficha. No segundo caso use **Agir** no cartão. Shift + clique abre a ficha nos dois modos.

## Alvos e desfecho nas duas HUDs

Ao escolher alvos, abra **Aliados**, **Inimigos** ou ambos. A classificação acompanha quem age. Cada seção mostra a quantidade selecionada e o total do grupo. Cartões de vida e tokens também permitem marcar. O limite de alvos continua vindo da ficha. Ações pessoais ou sem alvo continuam diretas. Para habilidades de alvo especial, confira o texto antes de confirmar. **Sortear entre heróis** fica disponível para a criatura, com a opção de voltar à escolha manual.

A faixa de ação se centraliza na área de jogo. A resolução pendente aparece na cena para a mesa. Apenas o mestre ativo decide entre continuar ou concluir. Recuperar um participante ou iniciar uma nova fase que altere o desfecho invalida a decisão anterior.
