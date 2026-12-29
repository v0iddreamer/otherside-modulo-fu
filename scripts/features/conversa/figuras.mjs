/**
 * Quem aparece na conversa sem imagem própria: nome para o mestre, grupo da lista, altura dos olhos e topo da cabeça no
 * quadro de 900 por 1075. O rosto está sempre no mesmo lugar. De onde veio cada retrato: styles/sombras/ORIGEM.md.
 */
export const FIGURAS = {
  menino: ['Menino', 'Crianças', 442, 266],
  menina: ['Menina', 'Crianças', 446, 230],
  rapaz: ['Rapaz', 'Jovens', 442, 259],
  moca: ['Moça', 'Jovens', 457, 294],
  homem: ['Homem', 'Adultos', 441, 225],
  mulher: ['Mulher', 'Adultos', 443, 249],
  idoso: ['Idoso', 'Idosos', 476, 280],
  idosa: ['Idosa', 'Idosos', 447, 263],
  guarda: ['Guarda', 'Quem é', 442, 161],
  nobre: ['Nobre', 'Quem é', 441, 179],
  dama: ['Dama da corte', 'Quem é', 443, 130],
  clerigo: ['Clérigo', 'Quem é', 442, 316],
  curandeira: ['Curandeira', 'Quem é', 444, 263],
  erudito: ['Erudito', 'Quem é', 436, 259],
  feiticeira: ['Feiticeira', 'Quem é', 439, 289],
  trabalhador: ['Trabalhador', 'Quem é', 437, 246],
  musico: ['Músico', 'Quem é', 438, 208],
  andarilha: ['Andarilha', 'Quem é', 432, 266],
  encapuzado: ['Encapuzado', 'Quem é', 443, 299],
};
/** Nomes dos desenhos antigos, que ainda podem estar numa conversa guardada. */
const ANTES = { __proto__: null, ferreiro: 'trabalhador', sacerdotisa: 'curandeira' };
export const figura = (nome) => (Object.hasOwn(FIGURAS, nome) ? nome : ANTES[nome] ?? 'encapuzado');
/** As medidas que as travas de tamanho usam, em frações do quadro. */
export const medida = (nome) => ({ w: 900, h: 1075, x0: 0, x1: 1, y0: FIGURAS[nome][3] / 1075, y1: 1, top: FIGURAS[nome][3] / 1075, face: [0.5, 0.437, 0.284] });
