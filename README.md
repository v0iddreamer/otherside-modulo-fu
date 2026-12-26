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

Vocabulário da Forja derivado do [OpenWordnet-PT](https://github.com/own-pt/openWordnet-PT) (CC BY 4.0). Pixel art CC0 do Dungeon Crawl Stone Soup. Detalhes em [Forja](docs/FORJA.md#créditos) e [Biblioteca de arte](docs/ORACULO.md).

## Versões

- 0.25.0: o mestre move todos os menus. Aba MESTRE, botão MOVER MENUS (ou AJUSTES): cada peça ganha uma moldura para arrastar; dois cliques devolvem uma ao lugar, "Restaurar tudo" devolve todas. A posição fica guardada no navegador do mestre e a Transmissão acompanha. Janelas (evento completo, editor do mapa, resultado do golpe, Preparar combate, Aparência, Retratos, Falas prontas) arrastam direto e reabrem onde ficaram. Se uma cena nova puser duas peças no mesmo lugar, a movida recua até não cobrir a outra. Corrigidas as sobreposições: dano a aplicar com a descrição da opção, editor do mapa com as notas e com a janela do meio, menu do herói com cartões e comandos, texto longo com o leque.
- 0.24.0: Forja de Criaturas refeita e ligada de novo: escreva uma frase e escolha entre três versões prontas, com ataques, feitiços, habilidades de chefe, rotina e arte, dentro das regras do Bestiário e do Livro Básico; botões para ajustar e palavras que a mesa ensina; Preparar combate, painel da arena e encontros de viagem criam monstros sem perder o que já estava marcado; a HUD segue a rotina da criatura.
- 0.16.0: avatar para a moldura da webcam no OBS (transparente, com a faixa de vida na largura da moldura) ou cartão completo do jogador com espaço para a câmera, gravado em uma pasta própria, `Data/otherside-avatares`; PI e PF com símbolo e número, sem barra; letras 10% menores em Colagem, Olhar e Constelação.
- 0.17.0: avatares do OBS com a mesma altura de corpo e o rosto no mesmo lugar (chifre sobe, braço sobra para os lados), com ajuste fino por herói; todas as condições à vista, no OBS e nos cartões do grupo, por ícones quando são várias.
- 0.18.0: a tela da live é reconhecida sozinha pelo nome do login (Camera, Transmissão, OBS) e pode ser escolhida em Retratos no OBS; borda dos status com cor e efeito em Aparência, Mesa toda; pasta dos avatares para o Foundry portátil.
- 0.19.0: descanso com a lista do que cada um fez no alto da tela (a live acompanha a rolagem do mestre); frase do alto e atividades centralizadas; névoa, hexágonos e trilha do mapa redesenhados no material de cada estilo; contorno das letras sem cortes; janelas inteiras em qualquer textura (giz, spray, aquarela); menu do mestre nas cores da paleta da mesa.
- 0.21.0: cena de conversa para roleplay com NPCs (menu do mestre, Conversa): heróis de um lado e NPCs do outro, todos com a cabeça do mesmo tamanho; o mestre destaca quem fala e pode escrever uma frase; oito reações para os jogadores; personagens desenhados para quem não tem token; o cenário é pintado no estilo da mesa.
- 0.23.0: cena de conversa redesenhada: todos em quadrados no alto (NPCs à esquerda, jogadores à direita) e só o NPC que fala aparece grande, com a barra saindo dele; falas prontas do mestre, com efeitos (Impacto, Revelação, Sussurro); o NPC entra e sai com a animação de cada estilo; reações pequenas e só dos jogadores.
- 0.22.0: Constelação refeita em todas as telas: faixas de noite com um fio dourado, comandos em linha de estrelas, sem discos cortados nem molduras duplas; vale também na cena de conversa.
- 0.20.0: variações de material em Pixel, Olhar, Colagem e Constelação (13 novas); sete paletas novas, agora mudando também fundo, moldura, névoa do mapa e céu; 15 combinações prontas em Aparência; menus e janelas do Foundry sempre por cima do módulo.
- 0.15.0: retratos no OBS agora usam uma fonte Imagem apontada para o arquivo na pasta do Foundry, porque o OBS 33 bloqueia arquivo local que busca algo em localhost; token inteiro bem maior; PI e PF com a letra e a barra de PV e PM; nomes sem fundo branco; a transmissão mostra o golpe e o alvo enquanto o mestre escolhe; menu do mestre em Pinceladas com figura, placa e símbolos.
- 0.14.0: todas as janelas do módulo no tema da mesa (Aparência, Preparar combate, Pedir teste, criaturas do lugar, cenário, cor do herói, fim da sessão e as demais); Preparar combate com lista por nível, sem criatura repetida, filtros e conta de soldados; Forja de Criaturas desligada (religa nas configurações; o que foi criado continua valendo); Liberar combate não trava mais com a pergunta do sistema atrás do painel; retratos do OBS com token inteiro, PI e PF redesenhados e passo a passo.
- 0.13.0: ajustes do terceiro teste em mesa. Retratos no OBS viram imagem pronta de 520 por 520, com fundo liso, retrato, vida, PI, PF e Identidade: o OBS abre um arquivo local baixado pela janela Retratos no OBS (os links antigos deixam de valer). Cor de cada herói, Identidade e selos de PI e PF em todas as telas. Viagem conforme o Livro Básico: um hexágono por dia e uma rolagem por dia; o ritmo muda em Deslocamento, sem painel à parte, e o resultado aparece no alto da tela.
- 0.12.1: golpes no ritmo certo com o Azure. A velocidade dos ataques passa a valer para a animação inteira (antes só os vídeos ficavam lentos, a reação atrasava e o atacante sumia) e o padrão agora é 100%; o golpe não espera mais o download de todos os jogadores; vídeos usados em combate ficam prontos ao abrir a cena.
- 0.12.0: ajustes do segundo teste em mesa. Descrição da opção acima do leque, para herói e criatura; Identidade embaixo do nome; retratos com o rosto do mesmo tamanho a partir do Ajustar olhar; cura só depois de aplicada; herói atacado aceso; ferramentas do mestre sem cobrir Confirmar; acampamento sem sobreposição; retratos do OBS de volta (o Foundry deixou de abrir páginas .html desde a 14.361).
- 0.11.1: o contorno da criatura em foco virou imagem pronta (antes era refeito em todo quadro), a respiração dos tokens trabalha só 20 vezes por segundo, e Configurações do módulo → Medir desempenho mostra quanto cada parte pesa na sua máquina.
- 0.11.0: ajustes do primeiro teste em mesa. Traços e névoa prontos em imagem e banners leves (menos travadas), banners no material de cada estilo, preparação do encontro no centro, janelas de dano, evento e herói com a moldura do tema, criatura em foco salta com contorno, alvo do mestre aparece como NA MIRA, cura em cima dos cartões, e nada passa por cima do menu do Foundry.
- 0.10.0: HUD Leque em combate, viagem, masmorra, cidade e descanso; retratos para o OBS; cópia dos dados da V2.

## Versões da V2

- 0.9.14: Remove rotinas antigas, corrige a câmera da transmissão e impede que ações ocultas acionem a apresentação de combate do OtherSide.
- 0.9.13: Corrige os temas e o menu Ajustes nas HUDs Original e Horizonte, sincroniza o estilo da transmissão e evita reutilizar arenas ocupadas.
- 0.9.7 · A Forja combina feitiços de NPC, reconhece pedidos por nome e verifica o repertório ao criar a ficha.
- 0.9.6 · Oráculo reconhece intenções de combate, alerta sobre propostas semelhantes e amplia as escolhas de feitiços do Mago.
- 0.9.5: Biblioteca visual na Forja. Detecta as coleções locais de Ækashics e Tyler Warren, reaproveita o Azure e separa token, retrato e apresentação. O Oráculo aceita descrição, imagem ou ambiente.
- 0.9.4: O Oráculo reconhece 123 perfis, sugere criaturas por ambiente e separa dano de afinidades. A Forja oferece 164 sprites CC0 para ficha e token, com busca local e seleção opcional.
- 0.9.3: Integra turnos, alvos e Crise nas duas HUDs e na Forja. Corrige a contagem de votos na viagem, protege a distribuição de EXP contra duplicação e avisa sobre diferenças nas regras de Estudo e Crise do ProjectFU.
- 0.9.2: Corrige a inversão da cópia do alvo durante a animação de impacto do Azure com Sequencer. A criatura mantém a direção horizontal durante a tremida, antes da aplicação do dano.
- 0.9.1: Proteção da orientação dos tokens até o último golpe, grupos de alvos recolhidos, faixa de ataque centralizada, desfecho na cena e variações mecânicas no Oráculo.
- 0.9.0: Revisão das HUDs Original e Horizonte, automações de combate da Forja, comandos de chefe e integração da arena, viagens e interlúdios. Faça backup do mundo antes de migrar.
- 0.8.0 — [Guia de estabilização](docs/ESTABILIZACAO.md). Arena com retorno, confirmação de desfecho, EXP e descanso retomáveis, viagem, Estudo e Forja.

- 0.7.9 — Cura e apoio destacam os alvos nos cartões de vida, com a lista recolhida e sem retratos extras.
- 0.7.8: viagem automática, notificações para o grupo, preparação de combate em perigos e acampamento em ruínas.
- 0.7.7: revisão de assentamentos, acampamento, alvos, viagem, encontros, masmorras, recompensas e EXP. Veja [Regras e limites da automação](docs/REGRAS.md).
- 0.7.6: retratos e cores no acampamento, descrição ao lado da atividade, lembretes na ficha, serviços por assentamento e resultado de viagem no mapa.
- 0.7.5: Interlúdio com as 15 atividades de Natural Fantasy, seleção do grupo, benefícios, Cartografia por personagem e ingredientes na ficha.
- 0.7.4: retomada da rodada, ataques mais lentos, formação por tamanho e interlúdio com retratos nos temas Neon e Azul. Em Deslocamento, o mestre escolhe entre caminhada (padrão), veículo do grupo e transporte aéreo. Mapas anteriores mantêm as áreas reveladas e passam a traçar a rota a partir do próximo movimento.
- 0.7.3: viagem conduzida pelo mestre (LB pp. 106–108), faixas e menus unificados, AGIR visível, destaques por autor e encerramento automático.
- 0.7.2: retratos e cartões de alvo no estilo do turno ativo, comandos na cor do herói e nova faixa superior.
- 0.7.1: painel compacto de resultados, sem ping, ações duplicadas ou aplicação em ataques que erraram.
- 0.7.0: PV e PM para heróis e inimigos, seis patentes com Ultima integrada, comandos, retrato e painel do mestre no Neon. Azul 0.27 mantém o leque original.
- 0.6.0: OtherSide Neon e Azul 0.27, turnos sem inimigos derrotados, alvos, ações do chat, detalhes e modo de transmissão. Escolha o estilo em Ajustes → Personalizar → Estilo da HUD.
- 0.5.0: Arena e acampamento em cenas próprias, inimigos gerados com PV completos e velocidade dos ataques configurável (55% por padrão).
- 0.4.0: Cartografia no interlúdio, eventos, combate e transições. Escolha o estilo em Ajustes → Personalizar → Estilo da HUD e salve.
- 0.2.0: Cartografia é o padrão para novos clientes. Em Configurações do módulo → Estilo da HUD, escolha Cartografia, Sinal partido ou HUD clássica. A seleção anterior explícita é preservada. Para instalar use https://github.com/v0iddreamer/otherside-combat-v2/releases/latest/download/module.json em um mundo de teste.

- 0.1.0: Duplicação independente da base original 0.28.0, com manifesto, identidade de módulo e distribuição próprios.

---

[Arquivo histórico da V1](docs/HISTORICO-V1.md)
