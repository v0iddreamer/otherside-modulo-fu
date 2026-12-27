# OtherSide - Módulo FU

Módulo de Fabula Ultima para Foundry VTT 14 com o sistema ProjectFU 5. Nasceu do OtherSide Combat V2 0.9.14 e acrescenta a HUD Leque e os retratos para o OBS.

## Instalar

No Foundry, em **Módulos → Instalar módulo**, cole este endereço no campo **URL do manifesto**:

```
https://raw.githubusercontent.com/v0iddreamer/otherside-modulo-fu/main/instalar/module.json
```

No mundo, deixe ligado só este módulo: desative `otherside-combat` e `otherside-combat-v2`. Com um deles ativo, este não inicia e mostra um aviso.

Para aproveitar mapas, criaturas e ajustes feitos com a V2, faça backup do mundo e abra **Configurações do módulo → Trazer dados da V2**.

## O que há de novo

- [HUD Leque](docs/LEQUE.md): cinco estilos, cinco texturas nas Pinceladas e paletas.
- [Forja de Criaturas](docs/FORJA.md): uma frase vira um monstro pronto para o combate, sem IA.
- Retratos no OBS: vida e status de cada herói em uma página de fundo transparente.

[Regras e limites](docs/REGRAS.md) · [Arquitetura](docs/ARQUITETURA.md) · [Configurações](docs/CONFIGURACOES.md)

Uma nova versão: mude o número no `module.json`, anote abaixo, rode `npm run check` e `python3 tools/empacotar.py`.

## Créditos

Vocabulário da Forja derivado do [OpenWordnet-PT](https://github.com/own-pt/openWordnet-PT) (CC BY 4.0). Pixel art CC0 do Dungeon Crawl Stone Soup. Figuras de constelação de Johan Meuris (Stellarium), Licença Arte Livre. Detalhes em [Forja](docs/FORJA.md#créditos) e [Biblioteca de arte](docs/ORACULO.md).

## Versões

- 0.28.0: pedidos da mesa. Oportunidades (Livro Básico, p. 40) no crítico e na falha crítica, escolhidas no painel de resultado. Gastar recurso no painel também para o jogador, mesmo quando o golpe erra. Teste de Iniciativa na HUD, com líder e apoios, depois de Liberar combate. Resumo das últimas rodadas acima do grupo, que não aparece na live. Tamanho das criaturas no Preparar combate. Cada jogador pode escolher o próprio tema e cores no botão de paleta da borda direita; o mestre, a live e os retratos do OBS continuam com o visual da mesa. Na conversa, botão MESTRE no rodapé, imagens lentas que continuam carregando e rosto certo nos quadrados. Nos cartões do OBS, números inteiros e moldura no material de cada estilo.
- 0.27.3: habilidades. Os efeitos que ficavam só no texto do chat (recuperar, perder, dano, condição) aparecem no painel de resultado, com escolha de quem recebe, mesmo herói sem token. Purificar, Tela em Branco e Dissipar ganham os botões que faltavam, Roubo de Alma devolve os PI ao ladino e a recuperação de quem atacou não some quando um golpe erra. Gamble rola antes de escolher os alvos. PROTEGER no resultado do ataque, para o jogador do Guardião ou o mestre; condições e efeitos do ataque só entram depois do dano; GUARDA pergunta quem cobrir, com Resistir e Guarda-costas.
- 0.27.2: Forja revista. Multi (2) aparece na linha do ataque; cada ataque e feitiço da mesma criatura traz uma condição diferente; as condições e os efeitos dos feitiços entram sozinhos no acerto, também nas fichas já salvas. Quem pede "invisível" recebe um poder que deixa a criatura invisível de verdade (o jogador não consegue mirar nela), ou o aviso de que não coube. Esquivo, Espinhos, Contra-ataque, Condição corrosiva e outros poderes passam a acontecer sozinhos, e a ficha diz o que ainda fica com o mestre. Serpente não voa mais. Conversa: o menu do mestre fecha quando a cena começa, abre uma janela de preparo por vez e o título do NPC fica numa linha só, embaixo do nome.
- 0.27.0: três temas novos em Aparência, Combinações prontas: Arandu na Névoa (vila sob a névoa, com janelas acesas), Estação Proibida (placas de estação que viram letra por letra) e Noite Branca (azul escuro com as bordas dos painéis desfeitas em névoa). Cada um tem variação e paleta próprias, que também servem para outras misturas. Na masmorra, a sala atual volta a aparecer acesa em Portátil e Terminal.
- 0.26.3: a Guarda acaba no início do próximo turno de quem a usou, e a cobertura junto; o mesmo vale para todo efeito contado por turno, que também sai quando o dono cai ou o conflito termina (antes o ProjectFU só avisava no chat). Cobertura posta pelo menu do token não trava mais a contagem das outras durações. Na vez da criatura, a arte dela fica só na arena. Ataques com multi (3) ou mais aceitam todos os alvos na HUD.
- 0.26.2: a arena não some mais na vez da criatura depois de um combate encerrado (o Azure destruía o filtro de cor do mapa).
- 0.26.1: na vez da criatura, o mestre vê a sugestão da rotina dela (o golpe deste turno e o do próximo); os ícones de efeito ficam na frente do contorno da criatura selecionada; títulos, subtítulos e etiquetas dos comandos em maiúsculas.
- 0.26.0: fica só a HUD Leque; Original e Horizonte foram aposentadas. A estalagem do Descanso é paga pelo Grupo e o primeiro Ponto de Ultima gasto por uma criatura nova entra na conta da EXP. Em AJUSTES, o DIAGNÓSTICO confere a instalação. Na nova sessão, herói sem Pontos de Fabula começa com 1; Pedir teste ganhou o teste aberto; a conclusão do combate lembra as opções a 0 PV. A pasta `storage` não vem mais no módulo.
- 0.25.0: o mestre move todos os menus. Aba MESTRE, botão MOVER MENUS (ou AJUSTES): cada peça ganha uma moldura para arrastar; dois cliques devolvem uma ao lugar, "Restaurar tudo" devolve todas. A posição fica guardada no navegador do mestre e a Transmissão acompanha. Janelas (evento completo, editor do mapa, resultado do golpe, Preparar combate, Aparência, Retratos, Falas prontas) arrastam direto e reabrem onde ficaram. Se uma cena nova puser duas peças no mesmo lugar, a movida recua até não cobrir a outra. Corrigidas as sobreposições: dano a aplicar com a descrição da opção, editor do mapa com as notas e com a janela do meio, menu do herói com cartões e comandos, texto longo com o leque.
- 0.24.0: Forja de Criaturas refeita e ligada de novo: escreva uma frase e escolha entre três versões prontas, com ataques, feitiços, habilidades de chefe, rotina e arte, dentro das regras do Bestiário e do Livro Básico; botões para ajustar e palavras que a mesa ensina; Preparar combate, painel da arena e encontros de viagem criam monstros sem perder o que já estava marcado; a HUD segue a rotina da criatura.
- 0.23.0: cena de conversa redesenhada: todos em quadrados no alto (NPCs à esquerda, jogadores à direita) e só o NPC que fala aparece grande, com a barra saindo dele; falas prontas do mestre, com efeitos (Impacto, Revelação, Sussurro); o NPC entra e sai com a animação de cada estilo; reações pequenas e só dos jogadores.
- 0.22.0: Constelação refeita em todas as telas: faixas de noite com um fio dourado, comandos em linha de estrelas, sem discos cortados nem molduras duplas; vale também na cena de conversa.
- 0.21.0: cena de conversa para roleplay com NPCs (menu do mestre, Conversa): heróis de um lado e NPCs do outro, todos com a cabeça do mesmo tamanho; o mestre destaca quem fala e pode escrever uma frase; oito reações para os jogadores; personagens desenhados para quem não tem token; o cenário é pintado no estilo da mesa.
- 0.20.0: variações de material em Pixel, Olhar, Colagem e Constelação (13 novas); sete paletas novas, agora mudando também fundo, moldura, névoa do mapa e céu; 15 combinações prontas em Aparência; menus e janelas do Foundry sempre por cima do módulo.
- 0.19.0: descanso com a lista do que cada um fez no alto da tela (a live acompanha a rolagem do mestre); frase do alto e atividades centralizadas; névoa, hexágonos e trilha do mapa redesenhados no material de cada estilo; contorno das letras sem cortes; janelas inteiras em qualquer textura (giz, spray, aquarela); menu do mestre nas cores da paleta da mesa.
- 0.18.0: a tela da live é reconhecida sozinha pelo nome do login (Camera, Transmissão, OBS) e pode ser escolhida em Retratos no OBS; borda dos status com cor e efeito em Aparência, Mesa toda; pasta dos avatares para o Foundry portátil.
- 0.17.0: avatares do OBS com a mesma altura de corpo e o rosto no mesmo lugar (chifre sobe, braço sobra para os lados), com ajuste fino por herói; todas as condições à vista, no OBS e nos cartões do grupo, por ícones quando são várias.
- 0.16.0: avatar para a moldura da webcam no OBS (transparente, com a faixa de vida na largura da moldura) ou cartão completo do jogador com espaço para a câmera, gravado em uma pasta própria, `Data/otherside-avatares`; PI e PF com símbolo e número, sem barra; letras 10% menores em Colagem, Olhar e Constelação.
- 0.15.0: retratos no OBS agora usam uma fonte Imagem apontada para o arquivo na pasta do Foundry, porque o OBS 33 bloqueia arquivo local que busca algo em localhost; token inteiro bem maior; PI e PF com a letra e a barra de PV e PM; nomes sem fundo branco; a transmissão mostra o golpe e o alvo enquanto o mestre escolhe; menu do mestre em Pinceladas com figura, placa e símbolos.
- 0.14.0: todas as janelas do módulo no tema da mesa (Aparência, Preparar combate, Pedir teste, criaturas do lugar, cenário, cor do herói, fim da sessão e as demais); Preparar combate com lista por nível, sem criatura repetida, filtros e conta de soldados; Forja de Criaturas desligada (religa nas configurações; o que foi criado continua valendo); Liberar combate não trava mais com a pergunta do sistema atrás do painel; retratos do OBS com token inteiro, PI e PF redesenhados e passo a passo.
- 0.13.0: ajustes do terceiro teste em mesa. Retratos no OBS viram imagem pronta de 520 por 520, com fundo liso, retrato, vida, PI, PF e Identidade: o OBS abre um arquivo local baixado pela janela Retratos no OBS (os links antigos deixam de valer). Cor de cada herói, Identidade e selos de PI e PF em todas as telas. Viagem conforme o Livro Básico: um hexágono por dia e uma rolagem por dia; o ritmo muda em Deslocamento, sem painel à parte, e o resultado aparece no alto da tela.
- 0.12.1: golpes no ritmo certo com o Azure. A velocidade dos ataques passa a valer para a animação inteira (antes só os vídeos ficavam lentos, a reação atrasava e o atacante sumia) e o padrão agora é 100%; o golpe não espera mais o download de todos os jogadores; vídeos usados em combate ficam prontos ao abrir a cena.
- 0.12.0: ajustes do segundo teste em mesa. Descrição da opção acima do leque, para herói e criatura; Identidade embaixo do nome; retratos com o rosto do mesmo tamanho a partir do Ajustar olhar; cura só depois de aplicada; herói atacado aceso; ferramentas do mestre sem cobrir Confirmar; acampamento sem sobreposição; retratos do OBS de volta (o Foundry deixou de abrir páginas .html desde a 14.361).
- 0.11.1: o contorno da criatura em foco virou imagem pronta (antes era refeito em todo quadro), a respiração dos tokens trabalha só 20 vezes por segundo, e Configurações do módulo → Medir desempenho mostra quanto cada parte pesa na sua máquina.
- 0.11.0: ajustes do primeiro teste em mesa. Traços e névoa prontos em imagem e banners leves (menos travadas), banners no material de cada estilo, preparação do encontro no centro, janelas de dano, evento e herói com a moldura do tema, criatura em foco salta com contorno, alvo do mestre aparece como NA MIRA, cura em cima dos cartões, e nada passa por cima do menu do Foundry.
- 0.10.0: HUD Leque em combate, viagem, masmorra, cidade e descanso; retratos para o OBS; cópia dos dados da V2.

Antes da 0.10.0 este código era o OtherSide Combat V2; o histórico está no [repositório dele](https://github.com/v0iddreamer/otherside-combat-v2).
