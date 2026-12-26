/**
 * Leitura da frase da Forja, sem IA e sem internet: cada palavra é procurada em listas.
 * Devolve um pedido { nomeDado, especie, patente, villain, nivel, elementos, armas, ideia, sozinha, perdidas, ... }
 * que montagem.mjs transforma em ficha. O que não foi entendido volta em perdidas, para o mestre ensinar.
 */
import { fold, profiles } from './catalog.mjs';
import { NIVEIS, FUNCAO, PATENTE } from './tabelas.mjs';
import { VOC, VEL, GOLPES, SABOR, CENARIO, COLETIVO, CLASSES } from './vocabulario.mjs';

const extra = [
  // nome|sinônimos, espécie, funções, golpe, golpe forte, dano
  ['Medusa', 'medusa|gorgona', 'monster', 'saboteur hunter', 'Mordida das Serpentes', 'Olhar de Pedra', 'earth'],
  ['Fada', 'fada|fadinha|pixie|duende|sprite|gnomo', 'humanoid', 'saboteur support', 'Pó Cintilante', 'Travessura', 'light'],
  ['Tanque', 'tanque|blindado|veiculo de guerra|encouracado|maquina de guerra', 'construct', 'brute sentinel', 'Atropelar', 'Tiro de Canhão', 'physical'],
  ['Drone', 'drone|sonda|satelite', 'construct', 'support saboteur', 'Descarga', 'Feixe', 'bolt'],
  ['Anjo caído', 'anjo caido|serafim caido', 'demon', 'mage hunter', 'Pena Negra', 'Queda do Céu', 'dark'],
  ['Anjo', 'anjo|serafim|querubim|arcanjo', 'elemental', 'support mage', 'Lança de Luz', 'Julgamento', 'light'],
  ['Samurai', 'samurai|ronin|kensei', 'humanoid', 'hunter brute', 'Corte de Katana', 'Corte Final', 'physical'],
  ['Cientista', 'cientista|doutor|doutora|pesquisador|pesquisadora|inventora', 'humanoid', 'saboteur mage', 'Frasco Reagente', 'Experimento Instável', 'poison'],
  [
    'Escudeiro',
    'escudeiro|escudeira|guarda costas|protetor|protetora|guardiao|guardia|guarda|vigia|sentinela',
    'humanoid',
    'sentinel',
    'Golpe de Escudo',
    'Investida',
    'physical',
  ],
  ['Capitão', 'capitao|capita|comandante|general|sargento|oficial|lider', 'humanoid', 'support sentinel', 'Sabre', 'Carga', 'physical'],
  ['Domador', 'treinador|treinadora|domador|domadora|adestrador', 'humanoid', 'support', 'Chicote', 'Atiçar', 'physical'],
  ['Cultista', 'cultista|ocultista|fanatico|profeta', 'humanoid', 'mage saboteur', 'Adaga Ritual', 'Sacrifício', 'dark'],
  ['Palhaço', 'palhaco|bobo da corte|bufao|ilusionista|magico', 'humanoid', 'saboteur', 'Baralho Afiado', 'Grande Truque', 'physical'],
  ['Dançarina', 'dancarina|dancarino|cortesa', 'humanoid', 'support saboteur', 'Leque', 'Passo Cortante', 'air'],
  ['Nobre', 'nobre|duque|duquesa|barao|baronesa|conde|condessa|lorde|princesa|principe|empresario', 'humanoid', 'saboteur support', 'Florete', 'Ordem Cruel', 'physical'],
  ['Pistoleiro', 'pistoleiro|pistoleira|sniper|franco atirador|fuzileiro|mosqueteiro', 'humanoid', 'hunter', 'Disparo', 'Tiro na Cabeça', 'physical'],
  ['Berserker', 'berserker|barbaro|barbara|gladiador|gladiadora|lutador|lutadora|carrasco', 'humanoid', 'brute', 'Machadada', 'Golpe Brutal', 'physical'],
  ['Dinossauro', 'dinossauro|tiranossauro|raptor', 'beast', 'brute hunter', 'Mordida', 'Atropelo', 'physical'],
  ['Tigre-dentes', 'felino|gato|gata|lince', 'beast', 'hunter', 'Garras', 'Salto', 'physical'],
  ['Louva-a-deus', 'louva a deus|inseto|gafanhoto|cigarra', 'beast', 'hunter', 'Foices', 'Bote', 'physical'],
  ['Coelho', 'coelho|lebre|esquilo|cervo|cavalo|touro|bode|carneiro|ovelha', 'beast', 'brute hunter', 'Chifrada', 'Coice', 'physical'],
  ['Navio', 'navio fantasma|navio amaldicoado', 'undead', 'saboteur brute', 'Canhões', 'Abalroar', 'dark'],
  ['Boneco de neve', 'boneco de neve', 'elemental', 'brute support', 'Bola de Neve', 'Avalanche', 'ice'],
  ['Sombra', 'sombra viva|sombra|vulto', 'undead', 'saboteur hunter', 'Garra de Sombra', 'Engolir a Luz', 'dark'],
  ['Deus', 'deus|deusa|divindade|tita|colosso', 'monster', 'brute mage', 'Mão Divina', 'Decreto', 'light'],
  ['Mortalha', 'noiva|viuva', 'humanoid', 'saboteur', 'Véu', 'Lamento', 'dark'],
  ['Planta', 'roseira|rosa|girassol|abobora|cacto|musgo', 'plant', 'saboteur sentinel', 'Chicote de Espinhos', 'Raízes', 'earth'],
  ['Criatura', 'criatura|monstro|besta|aberracao|abominacao|coisa|quimera', 'monster', 'brute hunter saboteur', 'Garra', 'Investida', 'physical'],
  ['Fera', 'fera|animal|bicho', 'beast', 'hunter brute', 'Garra', 'Bote', 'physical'],
];
const NOMES = new Map();
const norm = (s) => fold(s).replace(/[-–]/g, ' ').replace(/\s+/g, ' ').trim();
const reg = (aliases, p) => {
  for (const a of aliases.split('|')) {
    const w = norm(a);
    NOMES.set(w, p);
    if (!w.includes(' ')) {
      NOMES.set(w + (/[rz]$/.test(w) ? 'es' : 's'), p);
      if (/ao$/.test(w)) NOMES.set(w.replace(/ao$/, 'oes'), p);
    }
  }
};
for (const p of profiles) reg(p.aliases.join('|'), { nome: p.name, especie: p.species, funcoes: p.roles, g1: p.attack, g2: p.strong, el: p.damage });
for (const [nome, al, especie, f, g1, g2, el] of extra) reg(al, { nome, especie, funcoes: f.split(' '), g1, g2, el });
const OFICIO =
  /^(Soldado|Arqueiro|Guerreiro|Cavaleiro|Mago|Sacerdote|Caçador|Druida|Assassino|Escudeiro|Capitão|Criatura|Fera|Monge|Pirata|Bandido|Deus|Mortalha|Berserker|Nobre)$/;
const LONGO = 5;

// Adjetivos que mudam a espécie do substantivo principal.
const MUDA = [
  [/\b(fantasma|espectral|mort[oa] viv[oa]|zumbi|esqueleto|esqueletic[oa]|ossos|cadaver(?:ic[oa])?|apodrecid[oa]|reanimad[oa])\b/, 'undead'],
  [/\b(robo|robotic[oa]|mecanic[oa]|mecha|automat[oa]|a vapor|ciborgue|de engrenagens)\b/, 'construct'],
  [/\b(demoniac[oa]|infernal|possuid[oa]|falso anjo|demonio|demonia)\b/, 'demon'],
  [/\b(planta|algas|cogumelo|fungic[oa]|vegetal)\b/, 'plant'],
  [/\b(elemental|feit[oa] de (?:agua|fogo|gelo|lava|vento|raio|luz)|espirito d[aeo]s?)\b/, 'elemental'],
];

// Cada ideia: [expressão, pedido que ela gera, votos de função]
const IDEIAS = [
  ['veneno', /\b(veneno\w*|envenen\w*|toxic\w*|peconh\w*|peste|praga)\b/, 'saboteur:2'],
  ['maldicao', /\b(maldic\w+|enfeitic\w+|amaldico\w+|azar|feitico negro|praga)\b/, 'saboteur:2 mage:1'],
  ['cura', /\b(cura\w*|curar|restaura\w*|medic[oa]\w*|trata feridos|consert\w+|repar\w+|manutencao|reviv\w+|ressuscit\w+|sara\b)/, 'support:4'],
  ['proteger', /\b(proteg\w*|defend\w*|intercept\w*|escuda\w*|escudo\w*|no lugar d\w+|guarda[- ]costas|cobre os aliados|barreira\w*|protec\w+)\b/, 'sentinel:3'],
  ['guardar', /\b(guarda (?!costas)[ao]s? \w+|vigi\w+|territori\w+|patrulh\w+|bloqueia|passagem|portao)\b/, 'sentinel:2'],
  [
    'drenar',
    /\b(dren\w* (?:a |o )?(?:vida|sangue|vitalidade|energia|forca)|sug\w* (?:a |o )?(?:vida|sangue|alma|energia)|roub\w* (?:a )?vida|bebe\w* (?:o )?sangue|vampir\w+|sanguessug\w+)\b/,
    'hunter:2 saboteur:1',
  ],
  ['drenarpm', /\b((?:dren|roub|sug|devor|com|absorv)\w* (?:a |o |os )?(?:mana|magia|pm|energia magica|mente|sonhos))\b/, 'saboteur:3 mage:1'],
  [
    'invocar',
    /\b((?<!quem [oa] )invoc\w+|convoc\w+|cham\w+ (?:os |mais )?(?:reforcos|aliados|ajuda|lacaios|filhotes)|levanta (?:os )?mort\w+|filhotes|lacaios|enxame|ergue\w* (?:os )?mort\w+|reanim\w+ (?:os )?(?:mort|cadaver)\w+|se divide|se multiplica)\b/,
    'support:1 mage:1',
  ],
  ['voar', /\b(vo[ao]\w*|voador\w*|asas|alad\w+|flutu\w+|levit\w+|rasante|paira\w*)\b/, ''],
  ['contra', /\b(contra ?[- ]?atac\w*|revid\w+|retali\w+|devolv\w+|reflet\w+|espelh\w+|vingativ\w+|quem (?:bate|ataca) n\w+)\b/, 'hunter:2 sentinel:1'],
  [
    'crise',
    /\b((?:mais )?(?:forte|perigos\w|feroz|violent\w) quando (?:ferid|machucad|apanh)\w+|quando ferid\w|em crise|furios\w*|furia|enfurec\w* quando|raivos\w+|berserk\w*)\b/,
    'brute:3',
  ],
  ['emboscada', /\b(embosc\w+|sombras|surpresa|espreit\w+|sorrateir\w+|furtiv\w+|escondid\w+|pelas costas|silencios\w+)\b/, 'hunter:3'],
  ['invisivel', /\b(invisi\w+|som(e|em)\b|sum(ir|indo)\b|desaparec\w+|transparente\w*|camufl\w+|se esconde|intangivel|atravessa paredes)\b/, 'hunter:2 saboteur:1'],
  ['esquiva', /\b(esquiv\w+|agil|ageis|dificil de acertar|escorregadi\w+|desvi\w+)\b/, 'hunter:2'],
  ['fuga', /\b(foge\w*|fugi\w*|fuga|fuj\w+|covard\w+|escap\w+)\b/, 'hunter:1'],
  ['comandar', /\b(comand\w+|inspir\w+|lider\w*|orden\w+|coorden\w+|encoraj\w+|estrateg\w+|tatic\w+|marca alvos|tamborileir\w+|motiv\w+|instru\w+)\b/, 'support:3'],
  [
    'aomorrer',
    /\b((?:explod|estour|detona)\w* (?:quando|ao|se) (?:morre\w*|cai\w*|ser destruid\w|derrotad\w)|ao morrer|quando morre\w*|autodestru\w+|kamikaze|suicid\w+)\b/,
    'mage:1 brute:1',
  ],
  ['roubar', /\b((?:roub|furt|afan)\w* (?:os |as )?(?:itens|objetos|dinheiro|pocoes|equipament\w+|inventario|bolsas)|ladr\w+|gatun\w+)\b/, 'saboteur:3'],
  [
    'area',
    /\b(em area|todo o grupo|todos os (?:herois|inimigos|alvos)|varios (?:inimigos|alvos|herois)|grupo (?:todo|inteiro)|multiplos|chuva de|bombard\w+|explosao|explosiv\w+|explode\b|granada\w*|missei?s|misseis|metralhadora|onda|nuvem|esporos|tempestade|terremoto|sopra\w*|rajada\w*|metralh\w+)\b/,
    'mage:2 brute:1',
  ],
  [
    'magia',
    /\b(magi\w+|mago|maga|feitic\w+|conjur\w+|brux\w+|arcan\w+|necroman\w+|ritua\w+|encant\w+|lich|geomant\w*|piromant\w*|criomant\w*|elementalista|taumatur\w*)\b/,
    'mage:3',
  ],
  ['regenerar', /\b(regener\w+|cresce de novo|se cura\b|cicatriz\w+)\b/, 'sentinel:1 brute:1'],
  ['imortal', /\b(nao morre|imorta\w+|volta a vida|resistente a morte|se levanta de novo)\b/, 'brute:1'],
  [
    'prender',
    /\b(prend\w+|agarr\w+|engol\w+|teias?|enred\w+|amarr\w+|captur\w+|raizes|esmag\w+|aprision\w+|acorrent\w+|correntes|constri\w+|envolv\w+|tentacul\w+)\b/,
    'saboteur:1 brute:1',
  ],
  ['hipnose', /\b(hipnot\w+|control\w+ a mente|domin\w+ mentes|manipul\w+|seduz\w*|encantador\w*|marionet\w+|possu\w+ (?:o|os) corpo\w*)\b/, 'saboteur:3'],
  ['ilusao', /\b(ilus\w+|engan\w+|disfarc\w+|trapac\w+|truque\w*|miragem|imita\w*)\b/, 'saboteur:3'],
  ['medo', /\b(apavor\w+|assust\w+|medo|terror|aterroriz\w+|amedront\w+|assombr\w+|horripil\w+|grit\w+|uiv\w+|chor\w+|lament\w+|pesadel\w+|rug\w+)\b/, 'saboteur:2'],
  ['confundir', /\b(confund\w+|confus\w+|atord\w+|ton\w+|canta\w*|cancao|canto|melodia|enlouque\w+ (?:os|quem)|alucina\w+|sono|adormec\w+)\b/, 'saboteur:2'],
  ['lentidao', /\b(lentidao|desaceler\w+|congela (?:os|quem|inimigos)|petrific\w+|transforma\w* em pedra|paralis\w+|grud\w+|gosment\w+|imobiliz\w+)\b/, 'saboteur:2'],
  ['fraqueza', /\b(enfraquec\w+|debilit\w+|derret\w+|corro(?!mp)\w+|acid[oa]|murch\w+|envelhec\w+)\b/, 'saboteur:2'],
  ['provocar', /\b(provoc\w+|desafi\w+|chama a atencao|insult\w+|zomb\w+|irrit\w+)\b/, 'sentinel:2'],
  ['carregar', /\b(carrega (?:um|o|energia)|concentra\w*|prepara (?:um|o) golpe|golpe devastador|acumul\w+)\b/, 'brute:1'],
  ['mira', /\b(mira\b|precis[ao]o?|certeir\w+|persegue|persegu\w+|rastrei\w+|caca\b|cac\w+ (?:em|os|as|sua)|marca (?:sua )?presa)\b/, 'hunter:3'],
  ['matilha', /\b(matilha|alcateia|bando|em grupo|em dupla|cardume|revoada)\b/, 'hunter:1'],
  ['destruir', /\b(destru\w+|apocalip\w+|cataclism\w+|devast\w+|afund\w+|demol\w+|ruina total|fim do mundo)\b/, 'brute:2'],
  [
    'blindado',
    /\b(blindad\w+|casco|couraca|armadura\b(?! d)|carapaca|encouracad\w+|resistente\b(?! a)|durao|dura\b|pele de pedra|escamas de \w+|muralha)\b/,
    'sentinel:2 brute:1',
  ],
  ['forte_bruto', /\b(brut\w+|gigant\w+|enorm\w+|colossal|imens\w+|robust\w+|musculos\w+|forte\b(?! quando)|pesad\w+|burr[oa]|tanque|truculent\w+)\b/, 'brute:2'],
  ['dissipar', /\b(dissip\w+|anula (?:a )?magia|antimagia|desfaz (?:os )?feiticos|quebra feiticos)\b/, 'saboteur:1 sentinel:1'],
  ['mudar', /\b(muda\w* de (?:forma|elemento|cor)|alterna\w*|transforma-se|se transforma|metamorf\w+)\b/, 'mage:1'],
  ['espinhos', /\b(espinh\w+|farpas|porco espinho)\b/, ''],
  ['tempo', /\b(tempo\b|temporal|relogio|cronos|cronomant\w*)\b/, 'mage:1 saboteur:1'],
  ['prever', /\b(ve o futuro|preve\w*|oraculo|vident\w+|adivinh\w+|profec\w+)\b/, 'support:2'],
  ['perfurar', /\b(perfur\w+|atravessa armaduras?|penetrant\w+|ignora resistencias)\b/, 'sentinel:1 hunter:1'],
  ['impedirCura', /\b((?:impede|bloqueia|corta) (?:a )?(?:cura|regeneracao|recuperacao))\b/, 'saboteur:4'],
  ['veloz', /\b(veloz\w*|velocidade|rapid\w+|ligeir\w+|relampag\w+ golpes)\b/, 'hunter:2'],
  ['dois_ataques', /\b((?:dois|duas|2|tres) (?:golpes|ataques|espadas|armas|cabecas|laminas)|ataque forte|combo\w*|sequencia de golpes)\b/, ''],
  ['energizar', /\b(energiz\w+|abastec\w+|recarreg\w+ (?:os )?aliados)\b/, 'support:3'],
];
// Armas viram ataques com nome, alcance e tipo de dano.
const ARMAS = [
  [/\b(facas?|adagas?|punha(?:l|is))\b/, 'Faca', 0],
  [/\b(espadas?|lamina|laminas|sabre)\b/, 'Espada', 0],
  [/\bkatanas?\b/, 'Katana', 0],
  [/\b(machados?|machadinhas?)\b/, 'Machado', 0],
  [/\b(porretes?|clava|maca de|tacape)\b/, 'Porrete', 0],
  [/\b(martelos?|marretas?)\b/, 'Martelo', 0],
  [/\b(lanceir[oa]|(?:com|de|uma?|sua|longa) lancas?|tridentes?|alabardas?)\b/, 'Lança', 0],
  [/\b(foices?|gadanha)\b/, 'Foice', 0],
  [/\bchicotes?\b/, 'Chicote', 0],
  [/\bgarras?\b/, 'Garras', 0],
  [/\b(presas|mordida|morde\w*|dentes|bico)\b/, 'Mordida', 0],
  [/\b(cauda|rabo)\b/, 'Golpe de cauda', 0],
  [/\bchifres?\b/, 'Chifrada', 0],
  [/\b(punhos?|socos?)\b/, 'Soco', 0],
  [/\btentacul\w+\b/, 'Tentáculos', 0],
  [/\b(correntes?)\b/, 'Corrente', 0],
  [/\bescudos?\b/, 'Golpe de escudo', 0],
  [/\b(arcos?|flechas?|arqueir\w+|bestas? de)\b/, 'Flechada', 1],
  [/\b(mosquetes?|rifles?|fuzil|espingardas?)\b/, 'Tiro de mosquete', 1],
  [/\b(pistolas?|revolver\w*)\b/, 'Tiro de pistola', 1],
  [/\bmetralhadoras?\b/, 'Rajada de metralhadora', 1, 'multi'],
  [/\b(missei?s|missil|foguetes?)\b/, 'Mísseis', 1, 'area', 'fire'],
  [/\b(canhao|canhoes)\b/, 'Tiro de canhão', 1, '', 'fire'],
  [/\b(frascos?|pocoes|bombas?|granadas?|ampolas?|dinamite)\b/, 'Frasco explosivo', 1, '', 'fire'],
  [/\b(laser|raio laser|feixe)\b/, 'Laser', 1, '', 'light'],
  [/\bpedras (?:n|em|contra)|arremess\w+ (?:pedras|rochas)\b/, 'Pedrada', 1, '', 'earth'],
  [/\b(cospe|cuspe|cuspindo)\b/, 'Cuspe', 1],
  [/\bolhar\b/, 'Olhar', 1],
  [/\bcant\w+\b|\bvoz\b|\bgrit\w+/, 'Grito', 1],
];
const ELEM = [
  ['ice', /\b(gelo|gelad\w+|geada|frio|fria|congel\w+|neve|invern\w+|glacial|nevasca|gelid\w+|polar|criomant\w*|glacia\w+)\b/],
  [
    'fire',
    /\b(fogo|cham[ao]s?\b(?! (?:refor|a at))|incendi\w+|lava|vulca\w+|labared\w+|ardente|brasas?|piromant\w*|flamejant\w+|igne\w+|queim\w+|magma|cinzas|explosiv\w+)\b/,
  ],
  ['bolt', /\b(raios?|eletric\w+|trovao|trovoes|relampagos?|trovoada|choques?|eletrif\w+)\b/],
  ['poison', /\b(venen\w*|envenen\w*|toxic\w*|peconh\w*|peste|acid\w*|corrosiv\w*|corro(?!mp)\w+|derret\w+|esporos)\b/],
  ['dark', /\b(trevas|sombras?|sombri\w+|escurid\w+|negr[oa]s?|necro\w+|amaldico\w+|maldic\w+|noite|caid[oa]|cosmic\w+|vazio|abismo|profan\w+)\b/],
  ['light', /\b(luz|sagrad\w+|solar|sol\b|radiante|luminos\w+|divin\w+|celestia\w+|estrel\w+|reza\w*|santo|santa|ilus\w+)\b/],
  ['air', /\b(ar\b|vento\w*|furacao|vendaval|tornado|ciclone|tufao|som\b|musica\w*|cant[ao]\w*)\b/],
  ['earth', /\b(terra\b|pedras?|rochas?|rochos\w+|terremoto\w*|cristal\w*|petrific\w+|raizes|floresta|areia|lama|barro|metal|geomant\w*)\b/],
];
const elDe = (w) => ELEM.find(([, r]) => r.test(w))?.[0] ?? (/^fisic/.test(w) ? 'physical' : undefined);
const PARADA = new Set(
  'lento lenta feroz louco louca travessa apanhando esta a o os as um uma uns umas de da do das dos e ou em no na nos nas com por para pra que se seu sua seus suas ao aos quem quando como muito muita mais menos ele ela eles elas lhe esta sao ser foi era ha tem ter usa usam usar pelo pela pelos pelas lanca lanca ataca atacam ataque ataques ataca golpe golpes heroi herois jogadores grupo inimigos inimigo alvos alvo vitimas vitima nivel chefe elite soldado campeao vilao menor maior supremo todo toda todos todas sem nao contra sobre ate dano tipo faz fica ficam ficar deixa deixam causa causam joga jogam atira atiram solta soltam velho velha antigo antiga vive anciao ancia jovem grande pequeno pequena seus lugar qualquer onde seja tudo cada outro outros aliados aliado itens sempre tambem perto longe corpo distancia dela dele nela nele'.split(
    ' ',
  ),
);
const NUMP = { um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };

const C = [
  ['poisoned', 'veneno'],
  ['shaken', 'medo'],
  ['dazed', 'confundir hipnose ilusao'],
  ['slow', 'lentidao prender'],
  ['weak', 'fraqueza maldicao drenar'],
  ['enraged', 'provocar'],
];
export const condsDe = (ideia) => C.filter(([, k]) => k.split(' ').some((z) => ideia.includes(z))).map((c) => c[0]);
export const ARMA_NOMES = ARMAS.map((a) => ({ nome: a[1], longe: !!a[2], tag: a[3], el: a[4] }));
export const EM_GRUPO = ['cura', 'proteger', 'comandar', 'energizar', 'matilha', 'invocar'];
/** Primeira passada: nível, patente, elementos, armas e ideias que aparecem com todas as letras. */
function palavrasChave(texto, padrao = {}) {
  const s0 = norm(texto).replace(/[“”"]/g, '');
  const aviso = [],
    marcas = [];
  let s = s0;
  const consome = (re) => {
    const m = s.match(re);
    if (m) marcas.push(m[0]);
    return m;
  };
  // negações saem da leitura
  s = s.replace(/\b(?:sem (?:um |uma |o |a |os |as |seu |sua )?[a-z-]+|(?:nao (?=usa|tem|voa|cura|ataca|e\b)|nunca)\b(?:(?! (?:e|mas|que|em|com) )[^.,;])*)/g, (m) => {
    aviso.push('Deixei de fora: "' + m.trim() + '".');
    marcas.push(m);
    return ' ';
  });
  // fraquezas e resistências
  const afin = [];
  s = s.replace(
    /\b(vulnerave(?:l|is)|frac[oa]|fraqueza|resist(?:ente|encia)|imune|imunidade|absorve)\s+(?:(?:a|ao|as|contra|de|o|dano|do|da|em)\s+)*([a-z]+)/g,
    (f, k, w) => {
      const e = elDe(w);
      if (!e) return f;
      afin.push([e, /^(vul|fr)/.test(k) ? -1 : /^res/.test(k) ? 1 : /^abs/.test(k) ? 3 : 2]);
      marcas.push(f);
      return ' ';
    },
  );
  // nível, patente e vilão
  let nivel = padrao.nivel ?? 5,
    m;
  if ((m = consome(/\b(?:grupo|herois|jogadores|pjs) (?:de |no |do )?(?:nivel|nv) *(\d+)/))) nivel = +m[1];
  else if ((m = consome(/\b(?:nivel|nv|lv) *(\d+)/))) nivel = +m[1];
  const alvo = NIVEIS.find((n) => n >= nivel) ?? 60;
  if (alvo !== nivel) aviso.push(`Nível ${nivel} sobe para ${alvo}: a criação rápida do Bestiário só usa 5, 10, 20, 30, 40, 50 e 60.`);
  nivel = alvo;
  let patente = 'soldier',
    x = 4,
    sug = '';
  const herois = s.match(/\b(\d|um|dois|tres|quatro|cinco|seis) (?:herois|jogadores|pjs|personagens)\b/);
  const nH = herois ? +herois[1] || NUMP[herois[1]] : (padrao.herois ?? 4);
  if ((m = consome(/\bcampe(?:ao|a)(?: (?:de |x)?(\d))?\b/))) {
    patente = 'champion';
    x = m[1] ? +m[1] : nH;
  } else if ((m = consome(/\belite\b/))) patente = 'elite';
  else if (/(?<!(?:do|o|ao|de|seu) )\b(chefe|boss|chefao)\b/.test(s) && (m = consome(/\b(chefe|boss|chefao)\b/))) {
    patente = 'champion';
    x = nH;
  } else if ((m = consome(/\b(rei|rainha|imperador|imperatriz|(?<!a )deus|deusa|anciao|ancia|lendari[oa]|supremo|suprema)\b/))) {
    patente = 'champion';
    x = nH;
    sug = '"' + m[0] + '" me fez sugerir Campeão.';
  } else if ((m = consome(/\b(lider|alfa|capitao|general|comandante|veteran[oa]|mestre|nobre|lorde)\b/))) {
    patente = 'elite';
    sug = '"' + m[0] + '" me fez sugerir Elite.';
  }
  let villain = '';
  if ((m = consome(/\bvil(?:ao|a) (menor|maior|suprem[oa])/))) {
    villain = m[1].startsWith('sup') ? 'supremo' : m[1];
  } else if (/\bvil(?:ao|a)\b/.test(s)) villain = 'menor';
  // quem ela é: primeiro o que vem antes de "que", "com", "e seus"
  const foco = s.split(/\b(?:que|com|contra|cujo|cuja|enquanto|seus?|suas?|usando|capaz|numa?|em uma?|montad[oa])\b/)[0];
  const achar = (t) => {
    const w = t.split(/[^a-z0-9]+/);
    let of = null;
    for (let i = 0; i < w.length; i++)
      for (let n = Math.min(LONGO, w.length - i); n > 0; n--) {
        const c = w.slice(i, i + n).join(' '),
          p = NOMES.get(c);
        if (!p) continue;
        if (of && c === 'mecanico') continue; // "cavaleiro mecânico" é adjetivo, "mecânico louco" é a pessoa
        if (i && /^(d[aeo]s?|em|n[ao]s?)$/.test(w[i - 1]) && of) {
          i += n - 1;
          break;
        }
        if (OFICIO.test(p.nome)) {
          of ??= { p, c };
          i += n - 1;
          break;
        }
        for (let j = i + n; j < w.length; j++) {
          const q = NOMES.get(w[j]);
          if (q && OFICIO.test(q.nome) && !/^(d[aeo]s?|em|n[ao]s?)$/.test(w[j - 1])) of ??= { p: q, c: w[j], depois: 1 };
        }
        return { p, c, of };
      }
    return of && { p: of.p, c: of.c };
  };
  let a = achar(foco) || (foco.length < s.length ? achar(s) : null);
  const ent = a?.p;
  if (a) {
    marcas.push(a.c);
    if (a.of) {
      marcas.push(a.of.c);
    }
  }
  let especie = ent?.especie ?? 'monster';
  for (const [re, e] of a?.c === 'mecanico' ? [] : MUDA)
    if ((m = foco.match(re)) && !(e === 'elemental' && ent && ent.especie === 'undead')) {
      marcas.push(m[0]);
      especie = e;
    }
  if (!ent && !MUDA.some(([r]) => r.test(foco))) aviso.push('Não reconheci que criatura é. Usei Monstro: troque a espécie se precisar.');
  const oficio = a?.of?.p;
  // ideias
  const ideias = [],
    voto = { brute: 0, hunter: 0, mage: 0, saboteur: 0, sentinel: 0, support: 0 };
  const base = oficio ? [...oficio.funcoes] : ent ? ent.funcoes : ['brute'];
  base.forEach((f, i) => (voto[f] += [2.5, 1.5, 1, 0.5][i] ?? 0));
  if (oficio) ent.funcoes.forEach((f, i) => (voto[f] += [1, 0.5][i] ?? 0));
  for (const [id, re, v] of IDEIAS) {
    const g = new RegExp(re.source, 'g');
    const hits = [...s.matchAll(g)].map((h) => h[0]);
    if (!hits.length) continue;
    marcas.push(...hits);
    ideias.push([id, s.search(re)]);
    for (const z of v.split(' ').filter(Boolean)) {
      const [f, n] = z.split(':');
      voto[f] += +n;
    }
  }
  ideias.sort((p, q) => p[1] - q[1]);
  for (const f in FUNCAO)
    if (
      new RegExp(
        '\\b(' +
          { brute: 'brutamontes', hunter: 'cacador[a]?', mage: 'mag[oa]', saboteur: 'sabotador[a]?', sentinel: 'sentinela|tanque defensivo', support: 'suporte' }[f] +
          ')\\b',
      ).test(foco)
    )
      voto[f] += 6;
  let ideia = ideias.map((i) => i[0]);
  // proteger, curar e comandar só valem para aliados quando a frase fala deles
  const outros =
    /\b(aliad\w+|companheir\w+|soldados|tropas?|lacaios|capangas|subordinad\w+|matilha|alcateia|bando|escolta|feridos|reforcos|no lugar d\w+|guarda costas|intercept\w+|proteg\w* (?:os|as|seus?|suas?|quem|o chefe|a rainha|o rei)|(?:seus|suas) (?!vitimas|inimig|garras|presas|olhos|chifres|asas|dentes|laminas|poderes|espadas|punhos)\w+s)\b/.test(
      s,
    );
  if (!outros) {
    ideia = ideia.map((z) =>
      z === 'proteger' ? (/\b(escud\w*|barreira\w*)\b/.test(s) ? 'blindado' : 'guardar') : z === 'cura' && /\b(se cura|cura se|curar se)\b/.test(s) ? 'regenerar' : z,
    );
    if (!ideia.includes('cura')) voto.support = Math.max(0, voto.support - 3);
    voto.sentinel = Math.max(0, voto.sentinel - 1);
  }
  ideia = [...new Set(ideia)];
  let sozinha = !outros && !ideia.some((z) => EM_GRUPO.includes(z));
  if (
    !ideia.includes('voar') &&
    a &&
    /^(harpia|morcego|drone|sonda|fada|pixie|anjo|serafim|arcanjo|dragao|draco|serpe(?!nt)|wyvern|grifo|hipogrifo|corvo|gralha|aguia|falcao|gaviao|abelha|vespa|mariposa|borboleta|fenix|gargula|orbe|manticora)/.test(
      a.c,
    )
  )
    ideia.push('voar');
  // armas e alcance
  const armas = [];
  for (const [re, nome, longe, tag, el] of ARMAS)
    if ((m = s.match(re))) {
      marcas.push(m[0]);
      armas.push({ nome, longe: !!longe, tag, el, i: m.index });
    }
  armas.sort((p, q) => p.i - q.i);
  const longe = /\b(a distancia|de longe|atira\w*|dispar\w+|jog\w+|arremess\w+|lanca (?:facas|pedras|bombas)|artilh\w+)\b/.exec(s);
  if (longe) marcas.push(longe[0]);
  if (longe) armas.forEach((w) => (w.longe = w.longe || /^(Faca|Machado|Lança)$/.test(w.nome)));
  if (armas.some((w) => w.longe) && !ideia.includes('magia')) voto.hunter += 2;
  // elementos
  const els = [];
  for (const [e, re] of ELEM) {
    const g = [...s.matchAll(new RegExp(re.source, 'g'))];
    if (g.length) {
      marcas.push(...g.map((h) => h[0]));
      els.push([e, g[0].index]);
    }
  }
  els.sort((p, q) => p[1] - q[1]);
  let elementos = els.map((e) => e[0]);
  if (!elementos.length) elementos = [ent?.el ?? 'physical'];
  else if (ent?.el === 'physical' && armas.length && ['light', 'air'].includes(elementos[0]) && /cant|ilus/.test(s)) elementos.push('physical');
  if (ideia.includes('area') && ent?.nome === 'Mago') voto.mage += 1;
  // condições pedidas
  const conds = condsDe(ideia);
  if (sozinha) voto.support = voto.sentinel = -1;
  let funcao = Object.keys(voto).reduce((p, q) => (voto[q] > voto[p] ? q : p), sozinha ? (base.find((f) => !['support', 'sentinel'].includes(f)) ?? 'brute') : base[0]);
  if (villain && patente !== 'champion') {
    patente = sozinha ? 'champion' : 'elite';
    if (sozinha) x = nH;
    sug = `Vilão ${villain} pede Elite ou Campeão no Livro Básico, então usei ${PATENTE[patente]}.`;
  }
  const sujeitoDe = (a) => {
    const orig = texto.normalize('NFC').replace(/[–]/g, '-').replace(/\s+/g, ' ').trim().replace(/[“”"]/g, '');
    const pega = (c) => {
      const i = s0.indexOf(c);
      return orig.length === s0.length ? orig.slice(i, i + c.length).toLowerCase() : c;
    };
    const t = a.of ? (a.of.depois ? [a.c, a.of.c] : [a.of.c, a.c]).map(pega).join(' ') : pega(a.c);
    return t.replace(/ (d[aeo]s?|de)$/, '');
  };
  const r = {
    texto,
    nome: ent?.nome ?? 'Criatura',
    sujeito: a && sujeitoDe(a),
    ent,
    especie,
    funcao,
    voto,
    patente,
    x,
    villain,
    nivel,
    elementos,
    ideia,
    sozinha,
    conds,
    armas,
    afin,
    longe: !!longe,
    aviso,
  };
  if (sug) aviso.push(sug);
  // o que sobrou sem leitura
  const usado = new Set(marcas.join(' ').split(/[^a-z0-9]+/));
  r.perdidas = [...new Set(s0.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !PARADA.has(w) && !usado.has(w)))];
  return r;
}

// o papel vem primeiro (Bestiário p. 26): cada pedido puxa para a função que o livro reserva a ele
export function votosDe(ideia, f) {
  let n = 0;
  for (const [id, , v] of IDEIAS)
    if (ideia.includes(id))
      for (const z of v.split(' ').filter(Boolean)) {
        const [k, q] = z.split(':');
        if (k === f) n += +q;
      }
  return n;
}

// ---------- frase curta vira criatura completa ----------
const idx = (o) => {
  const m = new Map();
  for (const [k, s] of Object.entries(o))
    for (const w of s.split(' ')) {
      if (!m.has(w)) m.set(w, []);
      m.get(w).push(k);
    }
  return m;
};
const mVOC = idx(VOC),
  mVEL = idx(VEL),
  mCLA = new Map();
for (const [k, s] of Object.entries(CLASSES)) for (const w of s.split(' ')) mCLA.set(w, k);
const sSAB = new Set(SABOR),
  sCEN = new Set(CENARIO),
  sCOL = new Set(COLETIVO);
const LIGA = new Set(
  'um uma uns umas o a os as de da do das dos e ou em no na nos nas com por pelo pela para pra que se seu sua seus suas ao aos quem quando como muito muita mais menos ele ela eles elas lhe esta sao ser foi era ha tem ter sobre ate todo toda todos todas sem nao contra este essa esse isso aquele tudo cada outro outros sempre tambem cujo cuja enquanto num numa dele dela qualquer onde seja nivel vilao vila menor maior supremo suprema campeao campea elite soldado dois duas tres quatro vivo viva cheio cheia feito feita ainda ja so bem depois antes onde ali la proprio propria varios varias muitos muitas cinco seis sete oito nove dez verdade secretamente tamanho apanha primeiro'.split(
    ' ',
  ),
);
// formas possíveis de uma palavra: singular, masculino e infinitivo
function formas(w) {
  const S = new Set([w]),
    a = (x) => x.length > 2 && S.add(x);
  if (/oes$|aes$/.test(w)) a(w.slice(0, -3) + 'ao');
  if (/ais$/.test(w)) a(w.slice(0, -2) + 'l');
  if (/eis$/.test(w)) a(w.slice(0, -2) + 'l');
  if (/ns$/.test(w)) a(w.slice(0, -2) + 'm');
  if (/[rz]es$/.test(w)) a(w.slice(0, -2));
  if (/s$/.test(w)) a(w.slice(0, -1));
  for (const x of [...S]) {
    if (/a$/.test(x)) a(x.slice(0, -1) + 'o');
    if (/ora$/.test(x)) a(x.slice(0, -1));
    if (/ona$/.test(x)) {
      a(x.slice(0, -3) + 'ao');
    }
    if (/(inh|zinh)[oa]$/.test(x)) {
      a(x.replace(/z?inh[oa]$/, ''));
      a(x.replace(/inho$/, 'o'));
      a(x.replace(/inha$/, 'a'));
    }
    if (/issim[oa]$/.test(x)) a(x.replace(/issim[oa]$/, 'o'));
  }
  const v = (r, ...t) =>
    t.forEach((f) => {
      a(r + f);
      if (f === 'ar') {
        if (/qu$/.test(r)) a(r.slice(0, -2) + 'car');
        if (/gu$/.test(r)) a(r.slice(0, -1) + 'ar');
      }
      if (/j$/.test(r) && f !== 'ar') a(r.slice(0, -1) + 'g' + f);
    });
  let m;
  for (const [re, t] of [
    [/^(.{2,})(?:a|am|ando|ava|avam|ou|aram)$/, ['ar']],
    [/^(.{2,})(?:e|em)$/, ['er', 'ir', 'ar']],
    [/^(.{2,})(?:endo|eu|eram)$/, ['er']],
    [/^(.{2,})(?:indo|iu|iram)$/, ['ir']],
    [/^(.{2,})ad[oa]s?$/, ['ar']],
    [/^(.{2,})id[oa]s?$/, ['er', 'ir']],
    [/^(.{2,})ador[a]?$/, ['ar']],
  ])
    if ((m = w.match(re))) v(m[1], ...t);
  if (/oi$/.test(w)) a(w.slice(0, -1) + 'er');
  if (/ui$/.test(w)) a(w + 'r');
  if (/az$/.test(w)) a(w + 'er');
  if (/oem$/.test(w)) a(w.replace(/oem$/, 'oer'));
  const irr = {
    some: 'sumir',
    foge: 'fugir',
    cospe: 'cuspir',
    mente: 'mentir',
    persegue: 'perseguir',
    dorme: 'dormir',
    vem: 'vir',
    poe: 'por',
    faz: 'fazer',
    ergue: 'erguer',
    segue: 'seguir',
    fere: 'ferir',
    repete: 'repetir',
    mata: 'matar',
  }[w];
  if (irr) a(irr);
  return [...S];
}
const acha = (M, w) => {
    for (const f of formas(w)) {
      const x = M.get(f);
      if (x) return x;
    }
    return null;
  },
  tem = (S, w) => formas(w).some((f) => S.has(f));
const classe = (w) => {
  for (const f of formas(w)) {
    if (/r$/.test(f) && f !== w && !/^(.*)es$/.test(w)) continue;
    const c = mCLA.get(f);
    if (c) return c;
  }
  return /(eir[oa]|dor|dora|ista|ologo|ologa|ario|aria|nauta)$/.test(w) && w.length > 5 ? 'pessoa' : null;
};
const CLS = {
  pessoa: ['humanoid', 'brute hunter saboteur', 'Golpe', 'Golpe pesado'],
  animal: ['beast', 'brute hunter', 'Mordida', 'Investida'],
  ave: ['beast', 'hunter saboteur', 'Bicada', 'Rasante'],
  inseto: ['beast', 'saboteur hunter', 'Ferroada', 'Enxame'],
  peixe: ['beast', 'hunter brute', 'Mordida', 'Arrancada'],
  cobra: ['beast', 'saboteur hunter', 'Bote', 'Aperto'],
  reptil: ['beast', 'brute hunter', 'Mordida', 'Cauda'],
  aranha: ['beast', 'saboteur hunter', 'Picada', 'Teia'],
  planta: ['plant', 'saboteur brute', 'Chicote de cipó', 'Raízes'],
  objeto: ['construct', 'brute saboteur', 'Pancada', 'Esmagamento'],
  maquina: ['construct', 'brute hunter', 'Pancada', 'Descarga'],
  veiculo: ['construct', 'brute hunter', 'Atropelar', 'Abalroar'],
  arma: ['construct', 'hunter brute', 'Golpe solto', 'Golpe perfeito'],
  instrumento: ['construct', 'saboteur mage', 'Nota cortante', 'Acorde final'],
  natureza: ['elemental', 'mage brute', 'Rajada', 'Erupção'],
  materia: ['elemental', 'brute saboteur', 'Jato', 'Onda'],
  comida: ['monster', 'brute saboteur', 'Respingo', 'Rolo'],
  corpo: ['monster', 'saboteur brute', 'Aperto', 'Esmagada'],
  gosma: ['monster', 'saboteur brute', 'Jato de gosma', 'Engolir'],
  mito: ['monster', 'brute mage', 'Garra', 'Investida'],
};
const FORTES = /\b(multiplic\w+|clon\w+|convoc\w+|invoc\w+|recrut\w+|tropas?|soldados|capangas|seguidores|companheiros|gangue|quadrilha|exercito)\b/;
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export function ler(texto, padrao = {}, ensinadas = {}) {
  const limpo = texto.normalize('NFC').replace(/[“”"]/g, '').replace(/[–]/g, '-').replace(/\s+/g, ' ').trim();
  const r = palavrasChave(limpo, padrao),
    neg = /\b(?:sem (?:um |uma |o |a |os |as |seu |sua )?[a-z-]+|(?:nao (?=usa|tem|voa|cura|ataca|e\b)|nunca)\b(?:(?! (?:e|mas|que|em|com) )[^.,;])*)/g;
  const t0 = fold(limpo),
    t = t0.length === limpo.length ? t0 : fold(limpo),
    s = t.replace(neg, (m) => ' '.repeat(m.length));
  const tk = [...s.matchAll(/[a-z0-9]+(?:-[a-z]+)*/g)].map((m) => ({ w: m[0], i: m.index, o: limpo.slice(m.index, m.index + m[0].length) }));
  const usados = new Set(),
    tempero = [],
    cena = [],
    perdidas = [];
  // 1. quem é: o primeiro substantivo antes de "que", "com" ou vírgula depois do nome
  const patRe = /^(chefe|boss|chefao|elite|campeao|campea|lider|vilao|vila|menor|maior|supremo|suprema|nivel|nv|\d+)$/;
  const corta = /^(que|com|contra|cujo|cuja|enquanto|usando|capaz|montado|montada|quando|feito|feita|virou|e|seu|seus|sua|suas)$/;
  let k = 0,
    col = -1;
  while (k < tk.length && (LIGA.has(tk[k].w) || patRe.test(tk[k].w) || (tem(sCOL, tk[k].w) && /^d[eoa]s?$/.test(tk[k + 1]?.w ?? '')))) {
    if (tem(sCOL, tk[k].w) && !patRe.test(tk[k].w) && !/^(tipo|especie|ser|coisa|criatura|figura|par)$/.test(tk[k].w) && col < 0) col = k;
    k++;
  }
  let fim = k;
  while (
    fim < tk.length &&
    !corta.test(tk[fim].w) &&
    !/^numa?$/.test(tk[fim].w) &&
    !(tk[fim].w === 'em' && /^uma?$/.test(tk[fim + 1]?.w ?? '')) &&
    (fim === k || !/[,.;:]/.test(limpo.slice(tk[fim - 1].i, tk[fim].i)))
  )
    fim++;
  const nucleo = tk.slice(k, fim),
    dica = nucleo.findIndex((x) => classe(x.w) && !tem(sSAB, x.w));
  const conhecida = r.ent && r.sujeito ? fold(r.sujeito).split(' ')[0] : null,
    ondeCon = conhecida ? nucleo.findIndex((x) => x.w === conhecida) : -1;
  let ent = r.ent,
    especie = r.especie,
    sint = false;
  const cl = dica >= 0 ? classe(nucleo[dica].w) : null;
  // a palavra conhecida só vale se for o próprio sujeito, não algo ligado por "de"
  const ligada = ondeCon > 0 && /^d[eoa]s?$/.test(nucleo[ondeCon - 1].w),
    vale = ondeCon >= 0 && !(dica >= 0 && dica < ondeCon && (ligada || cl !== 'pessoa'));
  if (!vale) {
    const c = CLS[cl] ?? null;
    if (c) {
      sint = true;
      especie = c[0];
      ent = { nome: cap(nucleo[dica].o), especie, funcoes: c[1].split(' '), g1: c[2], g2: c[3], el: 'physical' };
      const f = fold(nucleo.map((x) => x.w).join(' '));
      for (const [re, e] of [
        [/\b(fantasma|espectral|mort[oa]|mort[oa][- ]viv[oa]|zumbi|esquelet\w+|apodrecid[oa]|assombrad[oa]|amaldicoad[oa])\b/, 'undead'],
        [/\b(robo|mecanic[oa]|automat[oa]|ciborgue|a vapor)\b/, 'construct'],
        [/\b(demoniac[oa]|infernal|possuid[oa])\b/, 'demon'],
      ])
        if (re.test(f) && !(e === 'undead' && /pessoa/.test(cl) && /assombrad|amaldicoad/.test(f))) especie = e;
    } else if (ondeCon < 0 && nucleo.length) {
      sint = true;
      especie = especie ?? 'monster';
      ent = { nome: cap(nucleo[0].o), especie, funcoes: ['brute', 'hunter', 'saboteur'], g1: 'Garra', g2: 'Investida', el: 'physical' };
    }
  }
  const vira = s.match(/\b(?:virou|se tornou|transformad[oa] em|(?:na verdade|secretamente|no fundo) e) (?:um |uma )?([a-z-]+)/),
    MV =
      vira &&
      [
        [/^demoni/, 'demon'],
        [/^(fantasma|zumbi|vampir|esquelet|morto)/, 'undead'],
        [/^(robo|androide|automato|maquina)/, 'construct'],
        [/^(monstro|aberracao)/, 'monster'],
      ].find(([re]) => re.test(vira[1]));
  if (MV) especie = MV[1];
  else if (vira && CLS[classe(vira[1])] && classe(vira[1]) !== 'pessoa') {
    especie = CLS[classe(vira[1])][0];
  }
  if (/sem cabeca/.test(t)) especie = 'undead';
  // 2. o que faz
  const ideia = r.ideia.filter((z) => !(z === 'matilha' && col >= 0)),
    soDes = (r.sozinha || (col >= 0 && !r.ideia.some((z) => z !== 'matilha' && EM_GRUPO.includes(z)))) && !FORTES.test(s),
    els = [];
  for (const x of tk) {
    if (LIGA.has(x.w) || patRe.test(x.w)) continue;
    let ok = /^(mort[oa]s?|viv[oa]s?)$/.test(x.w);
    const en = ensinadas[x.w];
    if (en) {
      if (!ideia.includes(en)) ideia.push(en);
      ok = true;
    }
    for (let z of acha(mVOC, x.w) ?? []) {
      if (soDes && EM_GRUPO.includes(z)) {
        z = { cura: 'regenerar', proteger: 'blindado', invocar: null, matilha: null, comandar: null, energizar: null }[z];
        if (!z) continue;
      }
      if (!ideia.includes(z)) ideia.push(z);
      ok = true;
    }
    const e = acha(mVEL, x.w);
    if (e) {
      e.forEach((z) => els.includes(z) || els.push(z));
      ok = true;
    }
    if (tem(sSAB, x.w)) {
      if (nucleo.includes(x)) tempero.push(x.o.toLowerCase());
      ok = true;
    }
    if (nucleo.includes(x) && (classe(x.w) || x.w === conhecida)) ok = true;
    if (ok) usados.add(x.w);
  }
  // 3. golpes tirados da própria frase
  const golpes = [];
  const armas = r.armas.map((a) => ({ ...a }));
  for (let i = 0; i < tk.length; i++) {
    const x = tk[i];
    const v = formas(x.w).find((f) => GOLPES[f]);
    if (v && !nucleo.includes(x)) {
      usados.add(x.w);
      golpes.push({ nome: GOLPES[v][0], longe: !!GOLPES[v][1], i: x.i });
    }
    const joga = /^(joga|jogam|atira|atiram|lanca|lancam|arremessa|arremessam|dispara|solta|cospe|jogando|atirando)$/.test(x.w);
    if (joga || (/^(com|usa|usam|usando|empunha|brande|carrega|toca|cujo|cuja)$/.test(x.w) && !nucleo.includes(x))) {
      let j = i + 1;
      while (j < tk.length && LIGA.has(tk[j].w) && !/^(que|e|com)$/.test(tk[j].w)) j++;
      const y = tk[j];
      if (!y) continue;
      const c = classe(y.w);
      const ja = r.armas.some((a) => Math.abs(a.i - y.i) < 14);
      if (ja || !c || ['pessoa', 'animal', 'mito'].includes(c) || tem(sCEN, y.w) || /^(armadura|casco|carapaca|asas?|voz|forma|defeito|magia|cavalo)$/.test(y.w))
        continue;
      if (joga || ['objeto', 'arma', 'instrumento', 'comida', 'maquina', 'materia', 'planta', 'veiculo'].includes(c)) {
        armas.push({ nome: (joga ? 'Arremesso de ' : c === 'instrumento' ? 'Som de ' : 'Golpe de ') + y.o.toLowerCase(), longe: joga || c === 'instrumento', i: y.i });
        usados.add(y.w);
      }
    }
  }
  armas.sort((a, b) => a.i - b.i);
  for (const g of golpes) if (armas.length < 2 && !armas.some((a) => a.nome.split(' ')[0] === g.nome.split(' ')[0])) armas.push(g);
  if (armas.length === 1 && golpes.some((g) => g.nome === armas[0].nome) && !sint && ent) armas.unshift({ nome: ent.g1, longe: false, i: 0 });
  // 4. elementos
  const explic = ELEM.some(([, re]) => re.test(s));
  let elementos = explic ? [...r.elementos, ...els] : els.length ? els : [ent?.el ?? 'physical'];
  elementos = [...new Set(elementos)].slice(0, 2);
  if (!armas.length && explic === false && !els.length) elementos = [ent?.el ?? 'physical'];
  // 5. o que sobrou
  for (const w of r.perdidas) {
    if (LIGA.has(w) || [...usados].some((u) => u === w || u.split('-').includes(w))) continue;
    const o = tk.find((x) => x.w === w || x.w.split('-').includes(w))?.o ?? w;
    if (tem(sCEN, w) || classe(w) || formas(w).some((f) => GOLPES[f])) cena.push(o);
    else perdidas.push(o);
  }
  // "chefe dos bandidos" é o nome; "orc chefe" e "chefe orc" são a patente do orc
  const titulo = /^(chefe|chefao|lider)$/.test(tk[k - 2]?.w ?? '') && /^d[aeo]s?$/.test(tk[k - 1].w) ? k - 2 : k;
  const nome = cap(
    (
      limpo.slice(tk[col < 0 ? titulo : col]?.i ?? 0, (nucleo.at(-1)?.i ?? 0) + (nucleo.at(-1)?.w.length ?? 0)) +
      (limpo.slice((nucleo.at(-1)?.i ?? 0) + (nucleo.at(-1)?.w.length ?? 0)).match(/^ sem [\p{L}-]+/iu)?.[0] ?? '')
    )
      .split(' ')
      .slice(0, 7)
      .join(' ')
      .replace(/ (d[aeo]s?|em|n[ao]s?|um|uma)$/i, '')
      .replace(/(?<=\S) (elite|chefe( final)?|chefão|boss|campe(ão|ã)( (de )?\d+)?)$/i, '')
      .toLowerCase(),
  );
  const sozinha = (r.sozinha || soDes) && !ideia.some((z) => EM_GRUPO.includes(z));
  const q = {
    ...r,
    ent: ent && { ...ent, especie },
    especie,
    ideia,
    conds: condsDe(ideia),
    armas,
    elementos,
    sozinha,
    nomeDado: nome || 'Criatura',
    tempero: [...new Set(tempero)],
    cena: [...new Set(cena)],
    perdidas: [...new Set(perdidas)],
  };
  q.funcao = ent?.funcoes[0] ?? 'brute';
  return q;
}
