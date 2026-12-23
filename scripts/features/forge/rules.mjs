// Referências usam páginas impressas. As opções oferecidas são um subconjunto.
export const roles = {
  brute: 'Brutamontes',
  hunter: 'Caçador',
  mage: 'Mago',
  saboteur: 'Sabotador',
  sentinel: 'Sentinela',
  support: 'Suporte',
};
export const species = {
  construct: 'Construto',
  demon: 'Demônio',
  elemental: 'Elemental',
  beast: 'Fera',
  humanoid: 'Humanoide',
  monster: 'Monstro',
  undead: 'Morto-vivo',
  plant: 'Planta',
};
export function statusOptions(role) {
  const common = { slow: 'Lento', weak: 'Fraco', dazed: 'Confuso', shaken: 'Abalado' };
  return role === 'saboteur' ? { ...common, poisoned: 'Envenenado', enraged: 'Furioso' } : common;
}
export const ranks = { soldier: 'Soldado', elite: 'Elite', champion: 'Campeão' };
export const levels = [5, 10, 20, 30, 40, 50, 60];
export const attrs = ['dex', 'ins', 'mig', 'wlp'];
export const types = ['physical', 'air', 'bolt', 'dark', 'earth', 'fire', 'ice', 'light', 'poison'];
// Página, dados, atributo que sobe em 20/40/60, DEF, DEFM, ataque normal.
const profiles = {
  brute: [32, [8, 6, 10, 8], [1, 2, 3], 0, 0, 'dex mig'],
  hunter: [36, [10, 8, 8, 6], [3, 0, 1], 0, 0, 'dex ins'],
  mage: [40, [8, 8, 6, 10], [1, 3, 2], 1, 2, 'ins wlp'],
  saboteur: [44, [8, 8, 8, 8], [3, 1, 0], 2, 1, 'dex ins'],
  sentinel: [48, [8, 8, 8, 8], [2, 3, 0], 2, 1, 'dex mig'],
  support: [52, [8, 8, 6, 10], [1, 2, 1], 0, 0, 'ins wlp'],
};
export const spells = {
  Glacies: 'yiIuMcjHsK0ch1Fh',
  Ignis: 'smvo8sxjGdaHFgtl',
  Terra: 'VtuW7j5FAIWw56gi',
  Fulgur: 'aFLirnrD8OYJOz5O',
  Ventus: 'czRvhEWniKUB6B1K',
  Lux: 'c73bNM930l9ZUJZh',
  Umbra: 'q0iHNjkDnWaQJgZN',
  Curar: 'uQd6aE423mPv12Vc',
  Aura: 'jd9jMsj2PNq99M64',
  Barreira: 'pGDJPfT1bc2vErY9',
  Cleanse: 'YIxwINZ4z4p04H8n',
  Omega: 'XJM910rLM6sj55Uf',
  'Drain Spirit': '300SqWOqTrc7Qb3L',
  Iceberg: 'sB647bIQ23qlvgGg',
  Flare: 'WLzrT6tVslNHrQZA',
  Thunderbolt: 'jZRTJfKbjPzSvKV4',
  Boulder: '7i3Zat2ctLyi1z8l',
  Vortex: 'uw114Kvtwea82d2X',
  Sopro: 'SSfB2SP3DVfwslhv',
  'Sopro Amaldiçoado': 'e5IBMtSXDyfWo0kb',
  'Roubo de Vida': 'MEp2lJPOwnmHvDwk',
  'Roubo de Mana': 'Jr3T9bVRZdWMmAIw',
  Espelho: 'mPwO3kzv6N1P1kiD',
  Adivinhação: 'AAsEhxIBxlig3hRk',
  Despertar: 'NfVMYKMJ8Qp1DHJL',
  Reforçar: 'ZxDpmAqbYQqDULxd',
};
// Bestiário I, pp. 40–41. O repertório inicial e o poder adicional têm listas distintas.
const elemental = ['Glacies','Ignis','Terra','Fulgur','Ventus','Lux','Umbra'];
const support = ['Curar','Aura','Barreira','Cleanse','Espelho','Adivinhação','Despertar','Reforçar'];
export const npcSpells=['Sopro','Sopro Amaldiçoado','Roubo de Vida','Roubo de Mana'];
const advanced = ['Iceberg','Flare','Thunderbolt'];
export function spellList(role, level = 60) {
  const high = level >= 30 ? advanced : [];
  if (role === 'repertoire') return ['Drain Spirit','Omega',...npcSpells.slice(1),...high];
  if (role === 'mage') return [...elemental,'Omega',...npcSpells.slice(0,2),...high,...(level >= 30 ? ['Boulder','Vortex'] : [])];
  return role === 'support' ? support : [...elemental,...support];
}
export const bosses = {
  life: [
    'Campo · Vida e morte',
    55,
    'Rodadas ímpares dão +5 de dano a todos. Nas pares, toda recuperação de PV aumenta em 10.',
  ],
  aura: [
    'Campo · Aura de sofrimento',
    55,
    'Na cena, ninguém pode se livrar de Lento nem manter ou adquirir imunidade a Lento.',
  ],
  crisis: ['Controle · Crise', 56, 'Na primeira entrada em Crise deste conflito, todos os inimigos presentes sofrem Lento.'],
  charge: [
    'Destruição · Catástrofe',
    58,
    'No último turno de cada rodada, gaste uma ação. Cada aliado Soldado perde 30 PM. Some os PM realmente perdidos aos pontos de Catástrofe. A partir de 100, zere os pontos e cause dano forte de gelo a todos os inimigos (30/40/50 pelo nível do grupo 5/20/40). Quem perder PV sofre Lento.',
  ],
  binary: [
    'Elemental · Fogo e gelo',
    60,
    'Começa imune a gelo e vulnerável a fogo. Ao fim de cada rodada, as duas afinidades se invertem automaticamente.',
  ],
  opposed: [
    'Objetivo · Desgaste',
    62,
    'Se falhar em teste oposto no turno de um inimigo, esse inimigo sofre Lento. Se já estava Lento, sofre Fraco no lugar.',
  ],
  summon: [
    'Invocação · Reforços',
    64,
    'Uma ação e 1 PU convocam até dois Soldados. Sorteie o tipo entre os acompanhantes se houver mais de um. Entram no fim da rodada, com PV e PM cheios e sem condições. Não exceda os turnos de uma batalha difícil.',
  ],
  adapt: [
    'Sobrevivência · Adaptação',
    66,
    'Ao perder PV por dano com tipo, ganhe imunidade a esse tipo até o próximo disparo. A partir do nível 30, use absorção.',
  ],
};
export const skills = {
  repertoire: 'Repertório adicional · dois feitiços ou um feitiço e +10 PM.',
  clarity: 'Imunidade a Confuso e Abalado.',
  collapse:
    'Quando o ataque forte errar todos os alvos, preencha uma seção de Colapso. Ao completar, perca o poder e cause dano fraco de gelo a todos na cena (10/20/30 pelo nível do grupo 5/20/40).',
  guard:
    'Após Guarda, use a primeira ação disponível do próximo turno no ataque normal com +5 de dano, ignorando resistências.',
  recover: 'Ao fim de cada turno, se tiver ao menos três condições, remova todas automaticamente.',
  magic: 'Ataque normal contra Defesa Mágica.',
  multi: 'Multi (2) no ataque normal.',
  bypass: 'Ataque normal ignora resistências.',
  restore: 'Após o ataque normal, recupera automaticamente 10 PM (20 a partir do nível 30).',
  resist: 'Resistência a dois tipos de dano não físicos.',
  slow: 'Ataque normal causa Lento ao acertar.',
  hp: 'Mais 10 PV antes da patente.',
  damage: 'Mais 5 de dano no ataque normal.',
  cast: 'Conjurador com um feitiço e +10 PM.',
  immune: 'Imunidade a Lento e Fraco.',
  aim: 'Especializado · Precisão +3.',
  focus: 'Especializado · Magia +3.',
  armor: 'Mais Defesa · DEF +2 e DEFM +1.',
  ward: 'Mais Defesa · DEF +1 e DEFM +2.',
  fast: 'Mais Iniciativa · +4.',
  huntStrong:
    'Ataque forte · Multi (2), RA + 15. Após resolvê-lo, acerte ou erre, não pode realizar ações nem ataques livres até o fim do próximo turno. Bloqueio na HUD e em Isca · p. 37.',
  disruptStrong:
    'Ataque forte · RA + 5. O alvo não pode recuperar PV até o fim do próximo turno dele. Efeito de turno do ProjectFU · p. 45.',
  bait: 'Isca · Após um ataque corpo a corpo contra esta criatura com resultado par no teste de Precisão, acertando ou errando, faça um ataque livre normal contra o atacante com RA zero. Reação automática com mestre conectado · p. 37.',
  auraSlow: 'Aura tranquilizadora · Aliados que possam ver ou ouvir esta criatura ficam imunes a Lento. O mestre indica quem percebe a aura. A imunidade é automática · p. 49.',
  ambush: 'Emboscada automática · Na primeira rodada, trate DES como um dado acima, até d12.',
  equipment: 'Usar equipamento.',
};
export const options = {
  brute: ['collapse', 'guard', 'recover', 'magic'],
  hunter: ['ambush', 'bait', 'huntStrong', 'magic'],
  mage: ['restore', 'resist', 'repertoire', 'clarity'],
  saboteur: ['multi', 'magic', 'disruptStrong'],
  sentinel: ['bypass', 'multi', 'resist', 'auraSlow'],
  support: ['restore', 'slow', 'magic', 'multi'],
  base: ['aim', 'focus', 'armor', 'ward', 'fast', 'hp', 'damage', 'cast', 'immune', 'equipment', 'multi', 'magic', 'slow'],
};
export const patterns = ['8 8 8 8', '10 8 8 6', '10 10 6 6', '12 8 6 6'];
export function forge(d) {
  const { role: r, rank, species: s, level: l } = d,
    quick = d.method === 'quick';
  const errors = [],
    notes = [],
    aff = {},
    immune = [],
    attacks = [],
    magic = [],
    sources = [];
  const check = (ok, msg) => {
    if (!ok) errors.push(msg);
  };
  check(quick || d.method === 'base', 'Método inválido.');
  check(Object.hasOwn(roles, r) && Object.hasOwn(species, s) && Object.hasOwn(ranks, rank), 'Perfil inválido.');
  check(Number.isInteger(l) && l >= 5 && l <= 60 && (!quick || levels.includes(l)), 'Revise o nível do método.');
  const champ = rank === 'champion',
    n = champ ? d.x : rank === 'elite' ? 2 : 1;
  check(Number.isInteger(n) && n >= 1 && n <= 6, 'ProjectFU 5.0.1 permite até seis soldados por campeão.');
  check(['', 'minor', 'major', 'supreme'].includes(d.villain ?? ''), 'Classificação de Vilão inválida.');
  check(types.includes(d.strongDamage ?? 'physical'), 'Tipo de dano forte inválido.');
  if (errors.length) return { errors };
  const [page, start, steps, def, md, hit] = profiles[r];
  const tier = Math.floor(l / 20),
    bonus = Math.floor(l / 10),
    a = quick ? [...start] : [...d.dice];
  if (!quick)
    check(
      patterns.includes([...a].sort((x, y) => y - x).join(' ')) && a.every(Number.isInteger),
      'Distribua um dos quatro conjuntos do Básico, p. 302.',
    );
  for (let i = 0; i < tier; i++) {
    const j = quick ? steps[i] : attrs.indexOf(d.steps[i]);
    check(j >= 0 && a[j] < 12, 'Revise o aumento de atributo no nível ' + 20 * (i + 1) + '.');
    if (j >= 0) a[j] += 2;
  }
  let hp = 0,
    mp = 0,
    acc = bonus,
    mag = bonus,
    df = quick ? def : 0,
    mf = quick ? md : 0;
  let count = quick ? tier : [2, 3, 2, 4, 3, 4, 2, 3][Object.keys(species).indexOf(s)] + bonus;
  count += champ ? n : rank === 'elite' ? 1 : 0;
  const chosen = d.skills ?? [];
  const order = [...new Set([...(d.priority ?? []), ...types])].filter((x) => types.includes(x));
  const give = (key, v) => {
    check(types.includes(key) && !aff[key], 'Afinidade repetida ou inválida.');
    aff[key] = v;
  };
  function pick(v, allowed = types) {
    const key = order.find((k) => allowed.includes(k) && !aff[k]);
    if (key) give(key, v);
    else errors.push('Sem tipo livre para a afinidade. Revise as escolhas.');
  }
  const pair = () => {
    pick(1, types.slice(1));
    pick(1, types.slice(1));
  };
  sources.push(quick ? 'Bestiário I · pp. ' + page + '–' + (page + 1) : 'Livro Básico · pp. 295 e 302–309');
  sources.push(quick ? 'Espécie · Bestiário I, pp. 70–73' : 'Espécie · Básico, pp. 304–305');
  if (['construct', 'elemental', 'undead'].includes(s)) {
    give('poison', 2);
    immune.push('poisoned');
  }
  if (s === 'construct') give('earth', 1);
  if (s === 'undead') {
    give('dark', 2);
    give('light', -1);
    notes.push('Quem gera a cura pode trocar a recuperação de PV pela perda de metade do valor. Básico, p. 305.');
  }
  if (s === 'plant') {
    immune.push('dazed', 'shaken', 'enraged');
    pick(-1, ['air', 'fire', 'bolt', 'ice']);
    if (quick) hp += 10;
  }
  if (s === 'demon') {
    pick(1);
    pick(1);
    if (quick) count++;
  }
  if (s === 'elemental') pick(2);
  if (quick) {
    if (s === 'humanoid') {
      pick(-1, ['dark', 'light', 'physical', 'poison']);
      pair();
      count += 2;
    }
    if (s === 'monster') {
      hp += 10;
      pair();
    }
    if (s === 'beast') {
      hp += 10;
      count++;
    }
    pick(-1);
    if (['brute', 'sentinel'].includes(r)) pick(-1);
    if (r === 'saboteur' && ['poisoned', 'enraged'].includes(d.onHit)) {
      pick(-1);
      notes.push('Vulnerabilidade adicional pela condição escolhida · Bestiário I, p. 44.');
    }
    if (!champ) {
      if (r === 'brute') {
        if (d.temper)
          notes.push(
            'Mau humor · Em Crise, o ataque normal causa +5 de dano. Substitui os 10 PV da personalização. Automático · p. 32.',
          );
        else hp += 10;
      } else if (r === 'mage') pick(2);
      else count++;
    }
    if (r === 'support' || r === 'brute') hp += 10; // diferença do perfil em relação à fórmula do ProjectFU
    if (r === 'brute' && l >= 50) hp += 10;
    if (l >= 10) {
      if (r === 'brute') {
        pick(1);
        pick(1);
      }
      if (['support', 'sentinel'].includes(r)) pair();
      if (['hunter', 'saboteur'].includes(r)) acc += 3;
    }
    if (l >= 30) {
      if (['mage', 'brute'].includes(r)) pick(2);
      if (r === 'sentinel') {
        df += 2;
        mf++;
      }
      if (r === 'support') {
        df++;
        mf += 2;
      }
      if (r === 'hunter') notes.push('Em Crise, o ataque normal ignora resistências.');
      if (r === 'saboteur') notes.push('Fora de Crise, o ataque normal ignora resistências.');
    }
    if (l >= 50) {
      if (r === 'mage') mag += 3;
      if (r === 'hunter') {
        pick(1);
        pick(1);
      }
      if (r === 'saboteur' || r === 'support') pick(2, r === 'support' ? types.slice(1) : types);
      if (r === 'sentinel') immune.push('shaken', 'weak');
    }
    if (d.negative) {
      count++;
      notes.push(
        'Bestiário I, p. 68 · Ao chegar a 0 PV ou ser forçado a sair, cada aliado sofre Lento. Uma habilidade de função adicional.',
      );
    }
    if (champ) {
      const boss = Object.hasOwn(bosses, d.boss) ? bosses[d.boss] : null;
      check(boss, 'Escolha a habilidade de chefe.');
      if (boss) notes.push((['summon','charge','opposed'].includes(d.boss)?'Com confirmação · ':'Automático · ')+'Bestiário I, p. ' + boss[1] + ' · ' + boss[2]);
      if (d.boss === 'summon') check(!!d.villain, 'Reforços exige Pontos Ultima de um Vilão.');
      if (d.boss === 'binary') {
        aff.fire = -1;
        aff.ice = 2;
      }
    }
  } else {
    for (const k of d.vulnerable ?? []) give(k, -1);
    for (const [k, v] of Object.entries(aff)) if (v === -1) count += k === 'physical' ? 2 : 1;
  }
  check(chosen.length <= count, 'Excesso de poderes. Disponíveis · ' + count);
  for (const [i, k] of chosen.entries()) {
    check(options[quick ? r : 'base'].includes(k), 'Habilidade incompatível com o método ou a função.');
    check(chosen.indexOf(k) === i || k === 'hp', 'Esta opção não pode se repetir nesta seleção.');
    if (k === 'collapse') check(rank !== 'soldier', 'Colapso exige Elite ou Campeão.');
    if (k === 'multi' && quick && r === 'sentinel') check(rank !== 'soldier', 'Multi da Sentinela exige Elite ou Campeão.');
    if (k === 'equipment')
      check(!['beast', 'humanoid'].includes(s), 'Feras não usam equipamento. Humanoides já recebem o poder.');
    if (k === 'resist') pair();
    if (k === 'armor') {
      df += 2;
      mf++;
    }
    if (k === 'ward') {
      df++;
      mf += 2;
    }
    if (k === 'aim') acc += 3;
    if (k === 'focus') mag += 3;
    if (k === 'hp') hp += 10;
    if (k === 'clarity') {
      check(!immune.includes('dazed') && !immune.includes('shaken'), 'Imunidades já concedidas pela espécie.');
      immune.push('dazed','shaken');
    }
    if (k === 'immune') immune.push('slow', 'weak');
    notes.push(skills[k]);
  }
  if (quick && ['mage','support'].includes(r)) {
    function learn(source, first, second) {
      const allowed = spellList(source, l);
      for (const key of second ? [first,second] : [first]) {
        check(allowed.includes(key), 'Feitiço incompatível com a lista ou nível da função.');
        check(!magic.includes(key), 'Escolha feitiços diferentes.');
        magic.push(key);
      }
      if (!second) mp += 10;
    }
    learn(r, d.spell, d.spell2);
    if (chosen.includes('repertoire')) learn('repertoire', d.extraSpell ?? 'Drain Spirit', d.extraSpell2);
  } else if (!quick && chosen.includes('cast')) {
    check(spellList(quick ? r : 'base').includes(d.spell), 'Escolha um feitiço compatível.');
    magic.push(d.spell);
    mp += 10;
  }
  if (magic.some(k=>npcSpells.includes(k))) {
    check(types.includes(d.spellDamage ?? d.damage), 'Escolha um tipo de dano para os feitiços de NPC.');
    if (magic.includes('Sopro Amaldiçoado'))
      check(Object.hasOwn(statusOptions('mage'),d.curseStatus ?? 'weak'),'Escolha a condição do Sopro Amaldiçoado.');
    sources.push('Feitiços de NPC · Livro Básico, p. 310.');
  }
  check(types.includes(d.damage), 'Tipo de dano inválido.');
  if (!quick)
    check(attrs.includes(d.primary ?? 'dex') && attrs.includes(d.secondary ?? 'mig'), 'Atributos de ataque inválidos.');
  const normal = {
    name: d.attack || 'Ataque normal',
    hit: quick ? hit : [d.primary ?? 'dex', d.secondary ?? 'mig'].join(' '),
    damage: (quick && r === 'hunter') || chosen.includes('damage') ? 10 : 5,
    defense: chosen.includes('magic') || (quick && r === 'mage' && l >= 10) ? 'mdef' : 'def',
    multi: chosen.includes('multi') || (quick && r === 'brute') ? 2 : 1,
    type: d.damage,
    range: d.ranged ? 'ranged' : 'melee',
  };
  attacks.push(normal);
  if (!quick) {
    for (const [i, extra] of (d.extraAttacks ?? []).entries()) {
      check(
        typeof extra.name === 'string' &&
          !!extra.name.trim() &&
          !/[<>]/.test(extra.name) &&
          attrs.includes(extra.first) &&
          attrs.includes(extra.second) &&
          types.includes(extra.type) &&
          ['melee', 'ranged'].includes(extra.range),
        'Confira nome, dados, alcance e dano do ataque ' + (i + 2) + '.',
      );
      attacks.push({
        name: extra.name.trim(),
        hit: extra.first + ' ' + extra.second,
        damage: 5,
        defense: 'def',
        multi: 1,
        type: extra.type,
        range: extra.range,
      });
    }
  }
  if (quick) {
    const hunt = chosen.includes('huntStrong'),
      disrupt = chosen.includes('disruptStrong');
    if (['brute', 'sentinel'].includes(r) || hunt || disrupt)
      attacks.push({
        name: d.strong || 'Ataque forte',
        hit: hunt || disrupt ? 'dex ins' : r === 'brute' ? 'mig mig' : 'dex mig',
        damage: hunt ? 15 : disrupt ? 5 : 10,
        defense: 'def',
        multi: hunt ? 2 : 1,
        type: d.strongDamage ?? 'physical',
        range: r !== 'brute' && d.strongRanged ? 'ranged' : 'melee',
        reminder: hunt ? skills.huntStrong : disrupt ? skills.disruptStrong : '',
      });
    if (r === 'hunter') notes.push('Caçador · +5 ao aplicar o dano do ataque normal a cada alvo em Crise. Automático.');
    if (['sentinel', 'saboteur'].includes(r)) {
      const options = statusOptions(r),
        id = d.onHit ?? 'slow';
      check(Object.hasOwn(options, id), 'Condição incompatível com a função.');
      notes.push('O ataque normal aplica ' + options[id] + ' automaticamente a cada alvo atingido.');
    }
  }
  if (quick && r === 'support')
    check(!(chosen.includes('restore') && chosen.includes('slow')), 'Escolha Lento ou recuperar PM para o ataque normal.');
  const initBonus = chosen.includes('fast') ? 4 : 0;
  const maxHP = (2 * l + 5 * a[2] + hp) * n,
    maxMP = (l + 5 * a[3] + mp) * (champ ? 2 : 1);
  const sequence = (d.sequence ?? '').toUpperCase().replace(/[ ,→-]/g, '');
  const allowed = 'NG' + (quick && attacks.length > 1 ? 'F' : '') + (magic.length ? 'M' : '');
  check(
    [...(sequence + (d.crisisMove ?? ''))].every((k) => allowed.includes(k)),
    'Use apenas as ações disponíveis na rotina · ' + allowed,
  );
  return {
    errors,
    notes,
    sources,
    a,
    hp,
    mp,
    aff,
    immune: [...new Set(immune)],
    attacks,
    magic,
    count,
    acc,
    mag,
    df,
    mf,
    n,
    maxHP,
    maxMP,
    initBonus,
    crisis: Math.floor(maxHP / 2),
    init: initBonus + (a[0] + a[1]) / 2 + (rank === 'soldier' ? 0 : n),
    damage: tier * 5,
  };
}
