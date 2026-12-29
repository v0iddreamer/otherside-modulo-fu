/**
 * Quem aparece na conversa sem imagem própria: nome para o mestre, grupo da lista, altura dos olhos e topo da cabeça no
 * quadro de 900 por 1075. O rosto está sempre no mesmo lugar. De onde veio cada retrato: styles/sombras/ORIGEM.md.
 */
export const FIGURAS = {
  menino: ['Menino', 'Crianças', 514, 343],
  menina: ['Menina', 'Crianças', 525, 359],
  rapaz: ['Rapaz', 'Jovens', 461, 259],
  moca: ['Moça', 'Jovens', 453, 265],
  homem: ['Homem', 'Adultos', 442, 242],
  mulher: ['Mulher', 'Adultos', 427, 242],
  idoso: ['Idoso', 'Idosos', 465, 280],
  idosa: ['Idosa', 'Idosos', 464, 235],
  guarda: ['Guarda', 'Quem é', 442, 224],
  guardia: ['Guarda (mulher)', 'Quem é', 427, 230],
  nobre: ['Nobre', 'Quem é', 442, 242],
  dama: ['Dama', 'Quem é', 427, 183],
  clerigo: ['Clérigo', 'Quem é', 465, 257],
  cleriga: ['Clériga', 'Quem é', 464, 222],
  curandeira: ['Curandeira', 'Quem é', 427, 239],
  curandeiro: ['Curandeiro', 'Quem é', 442, 234],
  erudito: ['Erudito', 'Quem é', 442, 242],
  erudita: ['Erudita', 'Quem é', 427, 244],
  feiticeira: ['Feiticeira', 'Quem é', 427, 202],
  feiticeiro: ['Feiticeiro', 'Quem é', 442, 193],
  trabalhador: ['Trabalhador', 'Quem é', 442, 211],
  trabalhadora: ['Trabalhadora', 'Quem é', 427, 218],
  musico: ['Músico', 'Quem é', 447, 242],
  musicista: ['Musicista', 'Quem é', 440, 258],
  andarilha: ['Andarilha', 'Quem é', 440, 260],
  andarilho: ['Andarilho', 'Quem é', 442, 242],
  encapuzado: ['Encapuzado', 'Quem é', 442, 198],
  encapuzada: ['Encapuzada', 'Quem é', 427, 207],
};
/** Nomes dos desenhos antigos, que ainda podem estar numa conversa guardada. */
const ANTES = { __proto__: null, ferreiro: 'trabalhador', sacerdotisa: 'curandeira' };
export const figura = (nome) => (Object.hasOwn(FIGURAS, nome) ? nome : ANTES[nome] ?? 'encapuzado');
/** As medidas que as travas de tamanho usam, em frações do quadro. */
export const medida = (nome) => ({ w: 900, h: 1075, x0: 0, x1: 1, y0: FIGURAS[nome][3] / 1075, y1: 1, top: FIGURAS[nome][3] / 1075, face: [0.5, FIGURAS[nome][2] / 1075 + 0.026, 0.284] });
