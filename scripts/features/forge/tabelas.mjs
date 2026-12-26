/** Nomes e números das tabelas do Bestiário I. */
export const FUNCAO = { brute: 'Brutamontes', hunter: 'Caçador', mage: 'Mago', saboteur: 'Sabotador', sentinel: 'Sentinela', support: 'Suporte' };
export const ESPECIE = {
  construct: 'Construto', demon: 'Demônio', elemental: 'Elemental', beast: 'Fera',
  humanoid: 'Humanoide', monster: 'Monstro', undead: 'Morto-vivo', plant: 'Planta',
};
export const PATENTE = { soldier: 'Soldado', elite: 'Elite', champion: 'Campeão' };
export const VILAO = { menor: 'Vilão menor', maior: 'Vilão maior', supremo: 'Vilão supremo' };
/** Pontos de Ultima de cada vilão. */
export const ULTIMA = { menor: 5, maior: 10, supremo: 15 };
export const NIVEIS = [5, 10, 20, 30, 40, 50, 60];

/**
 * Perfis das seis funções (pp. 32 a 53): dados iniciais em DES, AST, VIG e VON; atributo que sobe nos níveis 20, 40 e 60;
 * Defesa e Defesa Mágica; PV e PM por nível; teste dos ataques; quantas Vulnerabilidades a função pede.
 */
export const NUM = {
  brute: { a: [8, 6, 10, 8], up: [1, 2, 3], d: [0, 0], hp: [70, 80, 100, 120, 150, 180, 200], mp: [45, 50, 60, 70, 80, 90, 110], hit: 'DES + VIG', vul: 2 },
  hunter: { a: [10, 8, 8, 6], up: [3, 0, 1], d: [0, 0], hp: [50, 60, 80, 100, 120, 140, 160], mp: [35, 40, 60, 70, 80, 90, 100], hit: 'DES + AST', vul: 1 },
  mage: { a: [8, 8, 6, 10], up: [1, 3, 2], d: [1, 2], hp: [40, 50, 70, 90, 110, 130, 160], mp: [55, 60, 70, 80, 100, 110, 120], hit: 'AST + VON', vul: 1 },
  saboteur: { a: [8, 8, 8, 8], up: [3, 1, 0], d: [2, 1], hp: [50, 60, 80, 100, 120, 140, 160], mp: [45, 50, 70, 80, 90, 100, 110], hit: 'DES + AST', vul: 1 },
  sentinel: { a: [8, 8, 8, 8], up: [2, 3, 0], d: [2, 1], hp: [50, 60, 90, 110, 130, 150, 170], mp: [45, 50, 60, 70, 90, 100, 110], hit: 'DES + VIG', vul: 2 },
  support: { a: [8, 8, 6, 10], up: [1, 2, 1], d: [0, 0], hp: [50, 60, 80, 100, 130, 150, 170], mp: [55, 60, 70, 80, 90, 100, 110], hit: 'AST + VON', vul: 1 },
};
