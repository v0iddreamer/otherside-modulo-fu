/**
 * Encontros de estrada, escritos para o módulo. Nada aqui vem dos livros: o repositório é público.
 *
 * em: lugares onde combina (GRUPOS em regras.mjs). tam: 1 rápido, 2 médio, 3 longo. teste: os dois atributos.
 * dano: 0 fraco, 1 forte, 2 intenso, pela tabela de perigos da mesa. status: condição de quem falha. pi: PI perdidos.
 * premio.z: parte da recompensa média da sessão. premio.pi: PI recuperados por herói.
 * nota: o que só o mestre lê.
 */
const perigo = (id, em, tam, nome, cena, teste, falha, nota = '') => ({ id, tipo: 'perigo', em, tam, nome, cena, teste, falha, nota });
const achado = (id, em, nome, cena, premio, nota = '') => ({ id, tipo: 'descoberta', em, tam: 1, nome, cena, premio, nota });

export const ENCONTROS = [
  /* ---------------------------------------------------------------- estrada e campo */
  perigo('carroca', ['estrada', 'ruina'], 1, 'A carroça tombada', 'Uma carroça virou no meio da estrada e o cavalo, preso nas correias, chuta tudo o que chega perto.', ['mig', 'ins'], { dano: 0 }, 'O dono fugiu para o mato. Ele viu algo que não quer contar.'),
  perigo('poeira', ['estrada', 'ermo'], 1, 'Muralha de poeira', 'O horizonte fica marrom. Em poucos minutos ninguém enxerga a mão na frente do rosto.', ['mig', 'wlp'], { status: 'slow' }, 'Quem se amarrar junto não se perde.'),
  perigo('pedagio', ['estrada', 'altura'], 2, 'O pedágio de ninguém', 'Uma corda atravessa a estrada. Atrás dela, gente magra e armada cobra passagem em nome de um senhor que não existe.', ['ins', 'wlp'], { pi: 2 }, 'São camponeses expulsos de casa. O nome do senhor foi inventado agora há pouco.'),
  perigo('cavaleiros', ['estrada'], 3, 'Cavaleiros sem bandeira', 'Quatro cavaleiros arrancaram o brasão dos escudos. Eles procuram alguém que se parece demais com um de vocês.', ['dex', 'ins'], { dano: 1 }, 'Sem luta: provar que é a pessoa errada, ou apontar outro rumo.'),
  achado('caravana', ['estrada', 'ermo'], 'Caravana ao entardecer', 'Lanternas coloridas balançam na beira da estrada. Alguém serve sopa e chama vocês pelo gesto, sem perguntar o nome.', { pi: 2 }, 'A caravana sabe uma notícia fresca do destino.'),
  achado('marco', ['estrada', 'altura'], 'O marco de pedra', 'Uma pedra antiga marca a distância até um lugar que nenhum mapa mostra. Embaixo dela, uma caixa bem lacrada.', { z: 0.25 }, 'O nome gravado na pedra pode voltar mais tarde.'),
  /* ---------------------------------------------------------------- mata */
  perigo('ponte', ['mata', 'altura', 'agua'], 1, 'A ponte podre', 'As cordas estalam uma a uma. Do outro lado, a trilha continua.', ['dex', 'ins'], { dano: 0 }, 'Há um vau a uma hora dali, se alguém procurar.'),
  perigo('esporos', ['mata', 'agua'], 1, 'Clareira que respira', 'O chão da clareira sobe e desce devagar. Uma poeira doce sai dos cogumelos a cada passo.', ['mig', 'ins'], { status: 'poisoned' }, 'Prender a respiração funciona. Correr piora.'),
  perigo('nomes', ['mata', 'agua'], 2, 'Névoa que chama nomes', 'Vozes conhecidas pedem, com carinho, que vocês saiam da trilha.', ['ins', 'wlp'], { status: 'shaken' }, 'Cada voz é de alguém de quem o herói sente falta. Pergunte ao jogador quem é.'),
  perigo('ninho', ['mata', 'altura'], 3, 'O ninho no caminho', 'A trilha passa por baixo de um ninho habitado. Os filhotes já viram vocês.', ['dex', 'wlp'], { dano: 1 }, 'Sem luta: acalmar a mãe ou dar a volta sem barulho.'),
  achado('arvore', ['mata'], 'A árvore de portas', 'O tronco tem doze portas pequenas. Só uma está aberta, e dentro dela alguém deixou presentes com data de amanhã.', { z: 0.25 }, 'Quem pegar um presente deve deixar outro. Não é armadilha, é costume.'),
  achado('fonte', ['mata', 'agua'], 'Fonte dos vaga-lumes', 'A água brilha por conta própria. Quem bebe se lembra de um dia bom.', { pi: 3 }, 'Peça a um jogador que conte esse dia.'),
  /* ---------------------------------------------------------------- colina e montanha */
  perigo('pedras', ['altura', 'ruina'], 1, 'Pedras soltas', 'Primeiro rola um pedregulho. Depois a encosta inteira decide descer.', ['dex', 'mig'], { dano: 0 }, 'Alguém, lá em cima, começou isso.'),
  perigo('vento', ['altura', 'ermo'], 1, 'O passo do vento', 'O caminho vira uma prateleira de dois palmos. O vento sopra em rajadas, como quem conta até três.', ['dex', 'wlp'], { status: 'shaken' }, 'As rajadas têm ritmo. Quem escutar ganha vantagem na narração.'),
  perigo('eco', ['altura', 'ruina'], 2, 'O eco que responde', 'O eco devolve as frases de vocês com uma palavra trocada. A palavra é sempre a mesma.', ['ins', 'wlp'], { status: 'dazed' }, 'A palavra é uma pista do vilão ou do destino.'),
  perigo('gigante', ['altura'], 3, 'A ponte tem dono', 'O que parecia um arco de pedra abre um olho. Ele pergunta quem vai pagar por ter sido pisado.', ['mig', 'ins'], { dano: 1 }, 'Sem luta: ele aceita uma história que nunca ouviu.'),
  achado('mirante', ['altura', 'estrada'], 'O mirante', 'De cima, o mundo inteiro cabe na mão. Alguém deixou um banco, uma luneta e um saquinho de moedas para o próximo.', { z: 0.25 }, 'Abra um pedaço da névoa do mapa, se quiser.'),
  achado('ermitao', ['altura', 'mata'], 'Chá com o ermitão', 'Uma chaleira apita dentro da rocha. O velho já separou uma xícara para cada um de vocês.', { pi: 2 }, 'Ele responde uma pergunta com sinceridade.'),
  /* ---------------------------------------------------------------- rio, mar e pântano */
  perigo('correnteza', ['agua', 'mata'], 1, 'A correnteza', 'A água estava no joelho. Agora está no peito e continua subindo.', ['mig', 'dex'], { dano: 0 }, 'Dá para salvar todo mundo ou toda a bagagem. Os dois, só com sucesso.'),
  perigo('lodo', ['agua', 'ruina'], 1, 'Lodo faminto', 'O chão prende a bota, depois a perna. Quanto mais força, mais fundo.', ['ins', 'mig'], { pi: 1 }, 'O lodo devolve coisas antigas quando alguém se solta.'),
  perigo('barqueira', ['agua'], 2, 'A barqueira sem barco', 'Ela rema no ar, no meio da água, e garante que falta pouco. Vocês já passaram três vezes pela mesma margem.', ['wlp', 'ins'], { status: 'slow' }, 'Ela só percebe que morreu quando alguém diz com cuidado.'),
  perigo('sinos', ['agua'], 3, 'Sinos embaixo da água', 'Um sino toca no fundo. A cada toque, alguma coisa grande sobe um pouco mais.', ['dex', 'wlp'], { dano: 1 }, 'Sem luta: calar o sino, ou tocar a nota que faltava.'),
  achado('garrafas', ['agua', 'estrada'], 'Mil garrafas', 'A margem brilha de garrafas com cartas. Uma delas tem a letra de alguém que vocês conhecem.', { z: 0.2 }, 'Combine com a mesa de quem é a carta.'),
  achado('ilha', ['agua'], 'A ilha que dorme', 'O bosque no meio da água sobe e desce devagar. É o casco de uma criatura antiga, e ela não se incomoda com visitas.', { pi: 3 }, 'O grupo pode descansar ali em segurança.'),
  /* ---------------------------------------------------------------- deserto e gelo */
  perigo('miragem', ['ermo'], 1, 'Cidade no horizonte', 'As torres estão logo ali. Vocês andam a tarde toda e elas continuam logo ali.', ['ins', 'wlp'], { status: 'weak' }, 'A cidade existiu. O desenho das torres é verdadeiro.'),
  perigo('fenda', ['ermo', 'altura'], 1, 'O chão que canta', 'Um som fino corre embaixo dos pés. Na terceira nota, o chão se abre.', ['dex', 'ins'], { dano: 0 }, 'Há algo antigo no fundo da fenda.'),
  perigo('sede', ['ermo'], 2, 'O poço vigiado', 'Há um único poço em um dia de caminhada. Outro grupo chegou antes, e está com o mesmo medo que vocês.', ['wlp', 'ins'], { pi: 2 }, 'A água dá para todos, se alguém confiar primeiro.'),
  perigo('caravana-fantasma', ['ermo', 'ruina'], 3, 'A caravana de ontem', 'Uma fila de viajantes atravessa a noite sem deixar pegadas. O último da fila veste a roupa de um de vocês.', ['wlp', 'mig'], { dano: 1 }, 'Sem luta: devolver à fila o que ela perdeu.'),
  achado('oasis', ['ermo'], 'Sombra e água', 'Três palmeiras, uma lagoa e um silêncio bom. Alguém gravou nomes na pedra e deixou espaço para os de vocês.', { pi: 3 }, 'O grupo pode descansar ali em segurança.'),
  achado('estrela', ['ermo', 'altura'], 'A estrela caída', 'O que caiu ontem à noite ainda está morno. Parece vidro e pesa como metal.', { z: 0.35 }, 'Um artesão pagaria bem, ou faria algo com isso.'),
  /* ---------------------------------------------------------------- ruína e arredores de povoado */
  perigo('piso', ['ruina', 'altura'], 1, 'O piso de vidro', 'O salão tem um chão tão fino que dá para ver o andar de baixo. E o andar de baixo está olhando para cima.', ['dex', 'ins'], { dano: 0 }, 'As vigas aguentam peso. O vidro, não.'),
  perigo('estatuas', ['ruina', 'estrada'], 1, 'Estátuas de costas', 'Todas as estátuas da praça estão de costas. Quando vocês passam, elas não estão mais.', ['wlp', 'ins'], { status: 'shaken' }, 'Elas protegem o lugar de uma visita antiga.'),
  perigo('multidao', ['ruina', 'estrada'], 2, 'Festa para um herói morto', 'O povoado festeja a volta do seu herói. Todos apontam para um de vocês e ninguém aceita um não.', ['ins', 'wlp'], { status: 'dazed' }, 'A família do herói de verdade está na multidão.'),
  perigo('guardiao', ['ruina'], 3, 'O guardião cansado', 'A armadura vazia se levanta. "De novo?", ela pergunta, e ergue a espada.', ['mig', 'wlp'], { dano: 1 }, 'Sem luta: ele foi mandado guardar uma porta que já caiu. Alguém pode dispensá-lo.'),
  achado('biblioteca', ['ruina'], 'Uma sala intacta', 'Tudo desabou, menos uma sala de leitura com a lareira acesa. O livro aberto fala de vocês até ontem.', { z: 0.25 }, 'A próxima página está em branco.'),
  achado('ferreira', ['ruina', 'estrada'], 'A oficina aberta', 'O martelo bate no mesmo ritmo do coração de quem escuta. A ferreira conserta uma coisa de graça para cada visitante.', { pi: 2 }, 'Ela reconhece uma das armas do grupo.'),
];

/** Achados pequenos: entram quando o grupo investiga e não havia nada escondido, ou completam as três opções. */
export const ACHADOS = [
  achado('fogueira', ['mata', 'estrada', 'altura'], 'Brasas ainda quentes', 'Alguém acampou aqui ontem e saiu com pressa. Ficou uma mochila boa e um desenho a carvão.', { pi: 1 }, 'O desenho mostra o próximo perigo da estrada.'),
  achado('ervas', ['mata', 'agua', 'altura'], 'Um canteiro escondido', 'Entre as pedras crescem ervas que alguém plantou em fileira. Não há casa por perto.', { pi: 2 }),
  achado('placa', ['estrada', 'ruina', 'ermo'], 'A placa virada', 'A placa apontava para o lado errado. Quem a virou deixou marcas de anel na madeira.', {}, 'Dê uma pista: quem não queria visitas aqui?'),
  achado('sino', ['altura', 'ruina', 'ermo'], 'O sino do viajante', 'Um sino pendurado no nada. Quem toca escuta outro responder, longe, na direção certa.', {}, 'Diga ao grupo a ameaça do próximo dia.'),
  achado('moedas', ['estrada', 'ruina', 'agua'], 'Moedas de outro reino', 'Um punhado de moedas com um rosto riscado, enterradas em um pote limpo.', { z: 0.15 }),
  achado('bicho', ['mata', 'altura', 'ermo'], 'Companhia', 'Um bicho pequeno segue vocês desde cedo. Ele já escolheu de quem gosta mais.', {}, 'Ele avisa uma vez, antes de um perigo. Depois segue o caminho dele.'),
  achado('barco', ['agua'], 'O barco amarrado', 'Um barco pequeno, seco e bem cuidado, com um bilhete: "devolva quando puder".', { pi: 1 }),
  achado('concha', ['agua', 'ermo'], 'A concha que guarda uma voz', 'Encostada no ouvido, ela repete uma conversa que aconteceu aqui há muitos anos.', {}, 'Dê uma pista sobre o lugar para onde o grupo vai.'),
  achado('sombra', ['ermo', 'altura'], 'Uma sombra sem dono', 'No chão há a sombra de uma torre. Não há torre nenhuma. Onde a porta estaria, a areia cede.', { z: 0.2 }),
  achado('mural', ['ruina', 'altura'], 'O mural limpo', 'Alguém vem aqui tirar a poeira de um único mural. Ele mostra a região antes da guerra.', {}, 'Marque no mapa um lugar que ninguém lembrava.'),
];

/** Conversa de estrada: uma pergunta curta entre dois heróis. A e B viram os nomes. */
export const CONVERSAS = [
  'A pergunta a B: o que você faria hoje se não estivesse aqui?',
  'A quer saber de B: qual foi a primeira vez que você sentiu medo de verdade?',
  'B anda calado. A percebe. O que A diz?',
  'A carrega um objeto velho demais. B pergunta de onde veio.',
  'B cantarola uma música. A conhece a letra, mas outra letra.',
  'A pergunta a B: em quem deste grupo você confiaria um segredo?',
  'B salvou A uma vez e nunca falou disso. Hoje A fala.',
  'A e B dividem a última fruta. Do que eles discordam enquanto isso?',
  'A pergunta a B: se a viagem acabasse hoje, você ficaria satisfeito com ela?',
  'B imita alguém do grupo. A ri ou não ri?',
  'A pergunta a B: que lugar você ainda chama de casa?',
  'B teve um sonho com A na noite passada. Ele conta tudo ou só uma parte?',
];
