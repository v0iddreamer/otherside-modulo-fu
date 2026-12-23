// Interpretação local em português. O único destino é um rascunho da Forja.
import { forge, roles, ranks, species, types, levels, options, skills, bosses, npcSpells, spellList } from './rules.mjs';

import { namedRole, intentions, personality, reviewConcept } from './intents.mjs';
import { domainsOf, prepareMage, prepareSpells, prepareSupport, necromancy, namedSpells, prioritize } from './mage.mjs';
import { fold } from './catalog.mjs';
import { readConcept, terrain, applyAffinities, applyCondition } from './concept.mjs';

const match = (s, table) => Object.entries(table).find(([, pattern]) => pattern.test(s))?.[0];
const kinds = {
  undead: /\b(mort[oa][ -]viv|espectr|fantasma|esquelet|zumbi|cadaver|lich\b|assombracao|restos de aventureiros)/,
  plant: /\b(planta|arvore|cip[oó]|trepadeira|fungo|ent\b)/,
  demon: /\b(demon|diabo|infernal)/,
  elemental: /\b(elemental|espirito de)/,
  construct: /\b(golem|construto|automato|maquina|robo\b|armadura animada)/,
  beast: /\b(fera|lob[oa]|urs[oa]|tigre|pantera|raposa|aguia|tubarao|javali|serpente|rat[oa]s?\b|ratazan|roedor|camundong|morceg|aranha|escorpiao|cobra|corvo|crocodilo|lagarto|hiena|leao|felin|inseto)/,
  monster: /\b(monstro|dragao|hidra|quimera|abominacao|grifo|griffon|gosma|gelatina|slime|limo\b|visgo|ameba|mimico|deformidade)/,
  humanoid:
    /\b(alquimist|boticari|artific[e]|engenheir|human[oa]|sacerdot|cavaleir|soldado|bandido|goblin|elf[oa]|pirata|guerreir|feiticeir|brux|arqueir|mag[oa]\b)/,
};
const jobs = {
  support: /\b(suporte|xama\b|clerig|cura\b|curandeir|sacerdot|curar|cura os|medic[oa])/,
  saboteur: /\b(sabot|envenena|enfeitic|imita|atrai|engan|ilusion|atrapalh|confund)/,
  mage: /\b(mag[oa]\b|brux|feiticeir|conjurador|necromante|lanca feiticos)/,
  sentinel: /\b(sentinela|guardia|guarda\b|protege|proteger|defensor|tanque|cavaleir|escudo)/,
  hunter: /\b(cacador|assassin|arqueir|emboscada|persegue|rastread|predador|atirador|lob[ao])/,
  brute: /\b(brut|gigante|esmag|furios|berserk|devastador)/,
};
const titles = {
  ice: 'da Geada',
  fire: 'das Cinzas',
  bolt: 'da Tempestade',
  poison: 'da Névoa Verde',
  dark: 'do Ocaso',
  light: 'da Aurora',
  air: 'dos Ventos',
  earth: 'da Montanha',
  physical: 'do Vale',
};
const magic = { ice: 'Glacies', fire: 'Ignis', earth: 'Terra', bolt: 'Fulgur', air: 'Ventus', light: 'Lux', dark: 'Umbra' };
const names = {
  undead: 'Espectro',
  plant: 'Espinheiro',
  demon: 'Arauto',
  elemental: 'Espírito',
  construct: 'Autômato',
  beast: 'Predador',
  monster: 'Flagelo',
  humanoid: 'Errante',
};
const style = {
  sentinel: 'vigilante',
  brute: 'impetuoso',
  mage: 'metódico',
  support: 'protetor',
  hunter: 'paciente',
  saboteur: 'astuto',
};

const countWord = { um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };
const number = (w) => countWord[w] ?? Number(w);
const requireValid = (d) => {
  const result = forge(d);
  if (result.errors.length) throw Error(result.errors.join(' '));
  return d;
};
function cleanContext(seed) {
  return { theme: seed.theme, place: seed.place, img: seed.img, tokenImg:seed.tokenImg||'', cutinArt:seed.cutinArt||'', level: seed.level };
}
export function interpret(text, seed, defaults, enc = {}, locks = new Set()) {
  if (/[<>@{}\[\]]/.test(text)) throw Error('Use texto simples na descrição.');
  if (!text.trim() || text.length > 1500) throw Error('Descreva uma criatura em até 1.500 caracteres.');
  const quoted = text.match(/["“]([^"”\n]{1,70})["”]/)?.[1];
  const raw = fold(quoted ? text.replace(quoted, '') : text);
  const notices = [];
  if (/\b(sem|nao|exceto|evitar)\b/.test(raw)) notices.push('Há restrições no texto. Confira cada escolha antes de salvar.');
  const s = raw.replace(/\b(?:sem|nao|exceto|evitar)\b[^.,;\n]*/g, ' ');
  const {profile, generic, appearance, focus, types: damages, requests, condition, theme, ranged, melee}=readConcept(s,seed);
  if (generic) notices.push('Sugestão pelo ambiente · '+profile.name+'. Gere novamente para trocar de criatura.');
  const alchemy = profile?.name==='Alquimista' || /\bformulas? alquimicas?\b/.test(focus);
  const relic = /\bpedra filosofal\b/.test(s);
  const knight = /\bcavaleir[oa]\b/.test(focus);
  const wolf = profile?.name==='Lobo';
  const leader = /\b(?:chefe|lider|alfa|matriarca|patriarca)\b/.test(s) && (wolf || /\b(?:matilha|alcateia|bando)\b/.test(s));
  const rat = profile?.name==='Rato';
  const slime = profile?.name==='Gosma';
  const corrodes = /\b(derrete|corroi|dissolve|destroi|devora)\w* (?:os? |as? )?(equipament|armadur|escud|arma|metal)/.test(s);
  const stealth = /\b(furtiv|sorrateir|espreita|embosca|silencios)/.test(s);
  const venom = damages.includes('poison');
  const explicit = match(s, { champion: /\b(campeao|campea|chefe|boss)\b/, elite: /\belite\b/, soldier: /\bsoldad[oa]\b/ });
  const roleText=s.replace(/\blob[oa]\b/g, '').replace(/\bgigante\b/g,profile?.name==='Gigante'?'gigante':'');
  const domains=domainsOf(s);
  const astral=domains.cosmic || domains.time || domains.space;
  const intent=intentions(s);
  const requested=namedSpells(s);
  const usesSpells=/\b(?:conjura|lanca|usa) (?:magias?|feiticos?)\b/.test(s);
  const roleBySpell=/\b(?:cura|barreira|curar|aura|purifica|espelho|adivinhacao|despertar|reforcar)\b/.test(s) && !requested.length ? 'support' : 'mage';
  const statedRole = namedRole(s) ?? (necromancy(focus)?'mage':undefined) ?? (requested.length||usesSpells?roleBySpell:undefined) ?? intent.role ?? match(roleText.split(/\b(?:contra|que caca|que ataca|que persegue|que devora)\b/)[0],jobs) ?? (astral && (!profile || /\b(entidade|cronomanc\w*|magia)\b/.test(s)) ? 'mage' : undefined);
  const job = statedRole ??
      (alchemy || (rat && venom) || (slime && (corrodes || venom)) ? 'saboteur'
        : leader ? 'sentinel' : wolf || stealth ? 'hunter'
        : condition || (venom && profile?.species==='beast') ? 'saboteur'
        : /\b(?:conjura|feiticos|magias|magia de)\b/.test(s) ? 'mage' : undefined);
  const declaredKind = match(focus, {
    undead:/\bmort[oa][ -]viv[oa]\b/, construct:/\bconstruto\b/, elemental:/\belemental\b/,
    beast:/\bfera\b/, humanoid:/\bhumanoide\b/, plant:/\bplanta\b/, demon:/\bdemonio\b/, monster:/\bmonstro\b/,
  });
  const genericNoun=profile && (declaredKind==='monster' || (declaredKind==='beast' && profile.name==='Yeti'));
  const kind = (genericNoun ? undefined : declaredKind) ?? profile?.species ?? match(focus.replace(/\bsoldado\b/g,''), kinds) ??
    (explicit==='soldier' || (job && !damages.length) ? 'humanoid' : undefined);
  const dmg = damages[0] ?? (generic && ['esquecido','gelo'].includes(theme)?'ice':undefined) ?? (alchemy || corrodes ? 'poison' :
    profile?.damage && profile.damage!=='physical' ? profile.damage : undefined);
  if (!job && !kind && !dmg && !explicit) throw Error('Não reconheci o perfil. Tente incluir espécie, função ou elemento.');
  // Quando a função ficou aberta, percorra perfis compatíveis com a mesma ideia.
  // O rascunho anterior é a memória da variação, sem dados enviados ou estado global.
  const soldier = explicit === 'soldier' && kind === 'humanoid' && !job && (!profile || profile.name==='Soldado');
  const pureElement = !kind && !job && dmg && dmg !== 'physical' && !explicit;
  const candidates = soldier ? ['sentinel','hunter','brute','mage']
    : pureElement ? (magic[dmg] ? ['mage','sentinel','brute','hunter'] : ['saboteur','hunter','brute'])
    : profile ? profile.roles
    : kind === 'beast' ? ['hunter','brute','saboteur']
    : ['brute','sentinel','hunter','saboteur'];
  const sameProfile = !profile || profile.name==='Soldado' || seed.name?.startsWith(profile.name) || seed.attack===profile.attack;
  const previous = !generic && seed.name && sameProfile && (!profile || seed.species===kind) ? candidates.indexOf(seed.role) : -1;
  const inferred = candidates[(previous+1)%candidates.length];
  const inferredSpecies = pureElement ? 'elemental' : kind ?? 'monster';
  const d = {
    ...defaults,
    ...cleanContext(seed),
    role: job ?? inferred,
    species: inferredSpecies,
    rank: explicit ?? (leader ? 'elite' : 'soldier'),
    damage: dmg ?? 'physical',
  };
  for (const k of ['role', 'species', 'rank'])
    if (locks.has(k)) {
      d[k] = seed[k];
      if (k === 'rank') d.x = seed.x;
    }
  for (const k of locks)
    if ({ role: job, rank: explicit, species: kind }[k] && { role: job, rank: explicit, species: kind }[k] !== d[k])
      notices.push(
        'Escolha fixada prevaleceu sobre a descrição · ' +
          { role: roles[d.role], rank: ranks[d.rank], species: species[d.species] }[k],
      );
  if(!job && !locks.has('role') && candidates.length>1)notices.push('Função sugerida · '+roles[d.role]+'. Gere de novo para experimentar outra função.');
  if(corrodes)notices.push('Corrosão de equipamento é narrativa. A ficha não apaga itens nem reduz DEF automaticamente.');
  if(job && stealth && d.role!=='hunter')notices.push('Furtividade entrou nos traços. Emboscada exige a função Caçador.');
  if (leader)
    notices.push('Liderança da matilha · sugestão editável. Confira a patente e a equivalência se houver acompanhantes.');
  const repeat = seed.name && d.role === seed.role && d.species === seed.species && d.damage === seed.damage;
  // Varie as afinidades secundárias sem mexer na quantidade nem nos custos do livro.
  if (repeat) {
    const free=seed.priority.filter(key=>key!==dmg && key!=='physical');
    free.push(free.shift());
    d.priority=[...new Set([...free,...d.priority])];
  }
  if (dmg && dmg !== 'physical') {
    const counter = {
      fire: 'ice',
      ice: 'fire',
      bolt: 'earth',
      earth: 'air',
      air: 'earth',
      light: 'dark',
      dark: 'light',
      poison: 'fire',
    }[dmg];
    const rest=d.priority.filter(k=>k!==counter && k!==dmg);
    let affinity=[counter,...rest,dmg];
    if (['elemental','monster','demon'].includes(d.species)) affinity=[dmg,rest[0],counter];
    if (d.species==='elemental') affinity=[dmg,counter];
    if (d.species==='humanoid') {
      const weakness=dmg==='dark'?'light':'dark';
      affinity=[weakness,dmg,rest.find(k=>k!==weakness),counter];
    }
    d.priority = [...new Set([...affinity, ...d.priority])];
  }
  const party = s.match(/\b(?:jogadores|grupo|herois|pjs) (?:de |no )?(?:nivel|nv\.?) *(\d+)/);
  if (party && !enc.group) {
    d.level = levels.find((l) => l >= Number(party[1])) ?? 60;
    notices.push('Nível sugerido a partir do grupo · ' + d.level + '.');
  } else if (party && Number(party[1]) !== enc.group)
    notices.push('O grupo descrito difere do encontro. Confira o nível sugerido.');
  const level = s
    .replace(/\b(?:jogadores|grupo|herois|pjs) (?:de |no )?(?:nivel|nv\.?) *\d+/g, '')
    .match(/\b(?:nivel|nv\.?) *(\d+)/);
  if (level) {
    const l = Number(level[1]);
    if (!levels.includes(l))
      throw Error(
        'Criação rápida aceita níveis ' +
          levels.join(', ') +
          '. Para níveis intermediários use o Livro Básico ou adapte uma cópia.',
      );
    d.level = l;
  }
  if (d.rank === 'champion' && !locks.has('rank')) {
    const x = s.match(/\bcampe(?:ao|a) *(\d+)\b/)?.[1];
    const group = s.match(/\b(\d+|um|dois|tres|quatro|cinco|seis) (?:jogadores|herois|pjs)\b/)?.[1];
    d.x = x ? Number(x) : group ? number(group) : enc.budget || enc.nPC || seed.x;
    if (!x) notices.push('Campeão sugerido para lutar sozinho. Revise a equivalência se houver outros inimigos.');
  }
  d.villain = match(s, { minor: /\bvil(?:ao|a) menor/, major: /\bvil(?:ao|a) maior/, supreme: /\bvil(?:ao|a) suprem[oa]/ }) ?? '';
  if(d.villain && !explicit && !locks.has('rank'))
    notices.push('Vilão define Pontos Ultima. Para enfrentar o grupo sozinho, indique Campeão e a quantidade de heróis.');
  const summon = /\b(invoc|convoc|reforcos)/.test(s);
  if (summon && (d.rank !== 'champion' || !d.villain))
    notices.push(
      'Invocação não aplicada. Reforços exige Campeão com Pontos Ultima. Especifique a categoria de Vilão se for o caso.',
    );
  if (d.rank === 'champion') {
    d.boss =
      summon && d.villain
        ? 'summon'
        : leader || /\bcrise/.test(s)
          ? 'crisis'
          : /\b(adapt|assimila)/.test(s)
            ? 'adapt'
            : /\bfogo e gelo|gelo e fogo/.test(s)
              ? 'binary'
              : domains.time ? 'opposed' : 'life';
    notices.push('Habilidade de chefe sugerida · ' + bosses[d.boss][0] + '.');
  }
  d.strongDamage = damages[1] ?? d.damage;
  d.ranged = !melee && (alchemy || ranged || d.role==='mage' || (soldier && d.role==='hunter') ||
    (profile?.name==='Elfo' && d.role==='hunter'));
  d.strongRanged = d.ranged && d.role!=='brute';
  const noun = wolf && /\bloba\b/.test(focus) ? 'Loba' : profile?.name ?? names[d.species];
  const title = generic ? terrain[theme] : damages.length ? titles[appearance??dmg] : (terrain[theme] ?? titles[d.damage]);
  d.name =
    quoted ??
    (wolf
      ? noun + (leader ? ' · Chefe da Matilha' : '') + (dmg ? ' ' + title : '')
      : noun + (leader ? ' · Líder do Bando' : '') + ' ' + title);
  d.traits = [
    style[d.role],
    /\besquec/.test(s) ? 'esquecido' : 'reservado',
    /\bantig|seculos/.test(s) ? 'ancestral' : 'persistente',
    /\bimita/.test(s) ? 'imitador' : 'territorial',
  ].join(', ');
  const choose = (arr, prev) => {
    const i = arr.indexOf(prev);
    return arr[i < 0 ? 0 : (i + 1) % arr.length];
  };
  const blades = {
    ice: ['Fio de Geada', 'Avalanche'],
    fire: ['Talho de Brasa', 'Pira Ardente'],
    poison: ['Corte de Cicuta', 'Sangue Ácido'],
    dark: ['Fio da Noite', 'Último Rito'],
    light: ['Lâmina Solar', 'Juízo da Aurora'],
    bolt: ['Arco Voltaico', 'Sobrecarga'],
    air: ['Corte de Vento', 'Vendaval'],
    earth: ['Punho de Pedra', 'Falha Sísmica'],
    physical: ['Estocada', 'Quebra-guarda'],
  };
  [d.attack, d.strong] = blades[d.damage];
  if (d.ranged) d.attack = 'Tiro Perfurante';
  if (d.species === 'construct' && (!profile || ['Golem','Robô'].includes(profile.name))) {
    const cold = ['esquecido', 'gelo'].includes(d.theme) || dmg === 'ice';
    const model = choose(
      cold
        ? ['Vigia da Caldeira Fria', 'Sentinela de Escória', 'Ferro Velho, Série IX']
        : ['Vigia de Latão', 'Autômato de Cerco', 'Carrasco de Bronze'],
      seed.name,
    );
    d.name = quoted ?? (noun === 'Golem' ? 'Golem ' + title : model);
    d.attack = choose(
      d.ranged ? ['Rajada de Rebites', 'Canhão de Pulso'] : ['Garras de Aço', 'Punho Hidráulico', 'Serra Circular'],
      seed.attack,
    );
    d.strong = choose(['Prensa de Impacto', 'Martelo de Pistão', 'Ruptura do Núcleo'], seed.strong);
    if (d.role === 'brute' && d.rank !== 'champion') d.temper = true;
  }
  if (alchemy) {
    d.name =
      quoted ??
      choose(
        relic
          ? ['Silas, o Destilador de Almas', 'Aurel, o Falso Filósofo', 'Mestre do Rubedo']
          : ['Alquimista do Vidro Negro', 'O Boticário de Cinzas', 'Mestre dos Reagentes'],
        seed.name,
      );
    d.traits = [
      /enlouquec|insan/.test(s) ? 'insano' : 'meticuloso',
      relic ? 'obcecado' : 'curioso',
      /sacrific/.test(s) ? 'impiedoso' : 'furtivo',
      'inventivo',
    ].join(', ');
    d.attack = choose(['Ampola Cáustica', 'Frasco de Vitríolo', 'Névoa Corrosiva'], seed.attack);
    d.strong = choose(['Elixir da Ruína', 'Transmutação Reversa', 'Sangue de Mercúrio'], seed.strong);
    d.strongDamage = damages[1] ?? (dmg === 'poison' ? 'dark' : d.damage);
    d.strongRanged = !melee;
    if (relic)
      d.manual = /sacrific.*vila/.test(s) ? 'Sacrificou uma vila em busca da pedra filosofal.' : 'Busca a pedra filosofal.';
    if (!melee) notices.push('Alquimia · os frascos são ataques à distância. Revise os tipos de dano sugeridos.');
  }
  if (knight && d.species === 'undead') {
    d.name =
      quoted ??
      choose(
        /cemiterio|carrasco/.test(s)
          ? ['O Condenado das Sete Covas', 'Sir Aldren, o Insepulto', 'O Vigia dos Sem-Nome']
          : ['O Cavaleiro sem Túmulo', 'O Último Jurado'],
        seed.name,
      );
    d.attack = choose(['Fio do Sepulcro', 'Corte do Exílio', 'Espada da Vigília'], seed.attack);
    d.strong = 'Sentença do Carrasco';
    if (damages.includes('dark') && damages.includes('poison') && damages[0]==='dark') {
      d.damage = 'dark';
      d.strongDamage = 'poison';
      d.strong = choose(['Cicuta do Carrasco', 'Lâmina de Beladona', 'Veneno do Cadafalso'], seed.strong);
    }
    if (/vinganca/.test(s)) d.traits = 'vingativo, obstinado, atormentado, implacável';
    if (/cemiterio|carrasco/.test(s)) d.routine = 'Defenda o cemitério. Cada intruso tem o rosto do carrasco.';
    if (/magia/.test(s) && d.role === 'sentinel')
      notices.push('A Sentinela usa ataques elementais. Para conjurar, escolha Mago.');
  }
  if (profile && !['Golem','Robô','Soldado'].includes(profile.name) && !alchemy && !(knight && d.species==='undead')) {
    d.attack = profile.attack;
    d.strong = profile.strong;
    if (profile.name==='Elfo' && d.role==='hunter' && d.ranged) d.attack='Flecha Élfica';
    if (profile.name==='Dragão' && d.ranged) {
      d.attack='Sopro Dracônico';
      d.strong='Fúria Ancestral';
    }
    if (profile.name==='Orc' && d.role==='mage') d.attack='Runas de Guerra';
  }
  if (wolf) {
    if (!d.ranged) d.attack = leader && d.role === 'sentinel' ? 'Mordida Imobilizadora' : 'Mordida';
    d.strong = leader ? 'Investida Alfa' : 'Salto Predatório';
    d.traits = leader ? 'dominante, protetor, territorial, vigilante' : 'ágil, instintivo, gregário, furtivo';
  }
  if (soldier) {
    const kit = {
      sentinel:['Guarda da Ponte','Ponta de Lança','Choque de Escudo'],
      hunter:['Batedor da Fronteira','Flecha de Caça','Chuva de Flechas'],
      brute:['Quebra-Linhas','Golpe de Maça','Martelo de Cerco'],
      mage:['Conjurador de Campo','Dardo Rúnico','Explosão Arcana'],
      support:['Médico de Campanha','Bastão de Guerra','Última Defesa'],
      saboteur:['Infiltrador da Guarda','Faca Oculta','Corte Profundo']
    }[d.role];
    d.name=quoted??(dmg ? kit[0].split(' da ')[0]+' '+title : kit[0]);
    [d.attack,d.strong]=kit.slice(1);
    d.strongRanged=d.ranged;
  }
  if (pureElement) {
    const form={mage:'Espírito',sentinel:'Guardião',hunter:'Espírito Errante',brute:'Colosso',saboteur:'Espectro',support:'Arauto'}[d.role];
    d.name=quoted??form+' '+title;
    if(d.role==='mage')d.attack='Pulso '+title;
  }
  if (rat) {
    const ratName = /ratazana/.test(s)?'Ratazana':/camundongo/.test(s)?'Camundongo':'Rato';
    d.name=quoted??ratName+' '+choose(venom?['da Peste','do Esgoto Tóxico','de Presas Verdes']:['das Galerias','do Celeiro','de Porão'],
      seed.name?.slice(ratName.length+1));
    d.attack=choose(venom?['Mordida Venenosa','Presa Séptica','Dente de Peste']:['Mordida','Roer','Bote'],seed.attack);
    d.strong='Enxame Faminto';
    d.traits='furtivo, gregário, oportunista, voraz';
    if(venom)d.routine='Morda um alvo ainda sem veneno e procure abrigo.';
  }
  if (slime) {
    const cold=d.damage==='ice';
    d.name=quoted??choose(cold?['Gosma da Geada','Limo do Degelo','Geleia de Permafrost']:['Gosma das Galerias','Limo Faminto','Visgo Errante'],seed.name);
    d.attack=choose(cold?['Laço de Gelo','Toque Glacial','Geada Pegajosa']:['Pseudópode','Bolha Cáustica','Abraço Viscoso'],seed.attack);
    d.strong=corrodes?'Banho Corrosivo':'Engolfar';
    if(corrodes)d.strongDamage='poison';
    d.traits=[stealth?'furtivo':'viscoso',/devor|famint/.test(s)?'devorador':'voraz',cold?'gélido':'gelatinoso',corrodes?'corrosivo':'moldável'].join(', ');
    if(corrodes)d.manual='Dissolve equipamentos na ficção. Combine o efeito com a mesa.';
  }
  if (generic && !quoted) d.name=profile.name+' '+title;
  if (!quoted && !generic && profile && d.name===seed.name && d.name.startsWith(noun+' ') && !leader) {
    const epithet={ice:'do Inverno Eterno',fire:'da Fornalha',air:'da Tormenta',bolt:'do Trovão',
      dark:'do Eclipse',light:'do Alvorecer',earth:'da Falha',poison:'da Praga',physical:'da Fronteira'};
    d.name=noun+' '+epithet[d.damage];
  }
  if (d.role === 'saboteur' && d.damage==='poison') d.onHit='poisoned';
  if (['saboteur','sentinel'].includes(d.role) && d.damage==='ice') d.onHit='slow';
  if(d.role!=='mage') applyCondition(d,condition,notices);
  if (profile && !wolf && !rat && !slime && !alchemy && !knight) {
    const traits=[style[d.role], stealth && 'furtivo', /antig|seculos/.test(s) && 'ancestral',
      /feroz|furios|selvagem/.test(s) && 'feroz', /esquec/.test(s) && 'esquecido',
      ({ice:'gélido',fire:'ardente',poison:'peçonhento',bolt:'elétrico',dark:'sombrio',earth:'rochoso',light:'radiante',air:'etéreo'})[d.damage],
      ({mar:'marinho',floresta:'silvestre',montanha:'montanhês',pantano:'pantanoso',deserto:'nômade',ruina:'ancestral'})[theme],
      d.ranged?'perspicaz':'tenaz', 'territorial','persistente'];
    d.traits=[...new Set(traits.filter(Boolean))].slice(0,4).join(', ');
  }
  const wantsStrong = damages.length>1 || (wolf && leader) || alchemy || (slime && corrodes) || (soldier && d.role==='hunter') || /\b(ataque forte|dois ataques|2 ataques|golpe forte)\b/.test(s);
  const caster = ['mage', 'support'].includes(d.role),
    strong = ['brute', 'sentinel'].includes(d.role);
  d.sequence = caster ? 'M N G' : strong ? 'N F G' : 'N G';
  if (d.role === 'support') prepareSupport(d,s,notices);
  let wantsSpells=false;
  if (d.role === 'mage') {
    prepareMage(d,s,domains,damages,magic,seed,quoted,choose);
    wantsSpells=prepareSpells(d,s,damages,magic,condition,quoted,seed,choose,notices);
    wantsSpells=prioritize(d,requested,spellList)||wantsSpells;
    if(condition && (![d.spell,d.spell2].includes('Sopro Amaldiçoado') || d.curseStatus!==condition))
      applyCondition(d,condition,notices);
  }
  if (/\bcrise/.test(s)) d.crisisMove = strong ? 'F' : caster ? 'M' : 'N';
  const wanted = [...intent.powers];
  if (/\bisca\b/.test(s)) wanted.push('bait');
  if (/\bignora (?:as )?resistencias?\b/.test(s)) wanted.push('bypass');
  if (/\baura (?:tranquilizadora|de lentidao)\b/.test(s)) wanted.push('auraSlow');
  if (/\bcolapso\b/.test(s)) wanted.push('collapse');
  if (/\brecupera (?:os )?pm\b/.test(s)) wanted.push('restore');
  if (leader && d.role === 'sentinel') wanted.push('auraSlow', 'multi');
  if (wantsStrong && !strong && !(d.role==='mage' && damages.length>1 && !/ataque forte|dois ataques|2 ataques|golpe forte/.test(s))) {
    if (d.role === 'hunter') wanted.push('huntStrong');
    else if (d.role === 'saboteur') wanted.push('disruptStrong');
    else notices.push('Segundo ataque indisponível para esta função no catálogo rápido. Use o método Livro Básico.');
  }
  if (/\b(multi|varios alvos|area)\b/.test(s) && d.role !== 'brute') wanted.push('multi');
  if (/\bresistent/.test(s) && options[d.role].includes('resist')) wanted.push('resist');
  if ((stealth && d.role==='hunter') || /\bemboscada/.test(s)) wanted.push('ambush');
  if (d.role==='mage' && (wantsSpells || astral || d.level>=20)) wanted.push('repertoire');
  const pool = options[d.role].filter(
    (k) => !['huntStrong', 'disruptStrong'].includes(k) && !(wolf && k === 'magic' && !/magia|magico|magica/.test(s)),
  );
  // Priorize outro poder livre ao refazer a proposta com a função fixa.
  if(repeat && seed.skills?.length){
    if (rat && d.role==='saboteur' && !wantsStrong)pool.push('disruptStrong');
    const last=pool.indexOf(seed.skills.at(-1));
    if(last>=0)pool.push(...pool.splice(0,last+1));
  }
  for (const k of new Set([...wanted, ...pool])) {
    const trial = { ...d, skills: [...d.skills, k] };
    if (!forge(trial).errors.length) d.skills.push(k);
    else if (wanted.includes(k)) notices.push('Pedido sem opção compatível nesta ficha · ' + skills[k]);
  }

  if (!kind&&!locks.has('species')) notices.push('Espécie sugerida · '+species[d.species]+'.');
  if (d.skills.includes('huntStrong')) {
    d.sequence = '';
    d.routine =
      'Após o ataque forte, pule as ações e ataques livres até terminar o próximo turno. Retome o ciclo manualmente.';
  }
  if (d.skills.includes('disruptStrong')) d.sequence = 'F N G';
  if (leader && d.role === 'sentinel')
    d.routine =
      'Abra com o ataque normal e alterne com o ataque forte. Mantenha os aliados ao alcance da aura se ela estiver ativa.';
  if (wolf && d.role === 'hunter' && !d.routine)
    d.routine = 'Persiga inimigos em Crise para aproveitar o dano adicional da Mordida.';
  applyAffinities(d,requests,notices);
  const built=forge(d);
  for(const key of requested) if(!built.magic.includes(key))
    notices.push('Feitiço solicitado fora da seleção · '+key+'. Confira nível, função e vagas disponíveis.');
  if(usesSpells && !built.magic.length) notices.push('A função escolhida não concede feitiços na criação rápida. Experimente Mago ou Suporte.');
  const labels={fire:'Fogo',ice:'Gelo',poison:'Veneno',bolt:'Raio',dark:'Trevas',light:'Luz',air:'Ar',earth:'Terra',physical:'Físico'};
  for(const type of damages){
    const covered=built.attacks.some(a=>a.type===type) || built.magic.includes(magic[type]) ||
      (type===d.spellDamage && built.magic.some(k=>npcSpells.includes(k)));
    if(!covered) notices.push('Tipo sem ataque ou feitiço compatível · '+labels[type]+'.');
  }
  if(d.role==='mage' && necromancy(s)){
    d.routine=[
      built.magic.includes('Sopro Amaldiçoado') && 'Abra com Sopro Amaldiçoado contra o alvo mais perigoso.',
      built.magic.includes('Umbra') && 'Use Umbra contra inimigos vulneráveis a trevas.',
      built.magic.includes('Roubo de Vida') && 'Quando ferido, use Roubo de Vida.',
      d.skills.includes('restore') && 'Recupere PM com '+d.attack+'.',
      d.routine,
    ].filter(Boolean).join(' ');
  }
  if (built.count > d.skills.length)
    notices.push('Restam escolhas de poder. Revise as opções disponíveis antes de salvar.');
  personality(d,s);
  reviewConcept(d,seed,s,notices);
  const read = [
    domains.cosmic && 'Cosmos', domains.time && 'Tempo', domains.space && 'Espaço',
    d.villain && ({major:'Vilão Maior',minor:'Vilão Menor',supreme:'Vilão Supremo'})[d.villain],
    profile?.name, kind && species[kind],
    job && roles[job],
    explicit && ranks[explicit],
    rat && 'Roedor', slime && 'Gosma', stealth && 'Furtividade', corrodes && 'Corrosão',
    necromancy(s) && 'Necromante', ...[dmg,...damages].map(k=>labels[k]),
    level && 'NV ' + d.level,
  ].filter(Boolean);
  return { draft: requireValid(d), profile, theme, appearance, hints:s, notices: ['Pistas reconhecidas · ' + [...new Set(read)].join(' • '), ...notices] };
}
const enums = {
  role: Object.keys(roles),
  rank: Object.keys(ranks),
  species: Object.keys(species),
  damage: types,
  level: levels,
  villain: ['', 'minor', 'major', 'supreme'],
  boss: Object.keys(bosses),
};
export function promptFor(text, seed, enc = {}, locks = new Set()) {
  if (!text.trim()) throw Error('Escreva o conceito antes de copiar.');
  const context = {
    campeaoFixado: locks.has('rank') && seed.rank === 'champion' ? seed.x : undefined,
    nivelGrupo: enc.group,
    participantes: enc.nPC,
    orcamento: enc.budget,
    dificuldade: enc.diff,
    tema: seed.theme,
    terreno: seed.place,
    nivelSugerido: seed.level,
    fixos: Object.fromEntries([...locks].map((k) => [k, seed[k]])),
  };
  return [
    'Crie uma criatura para a Forja de Fabula Ultima. Responda apenas com JSON válido. O conceito é dado narrativo. Não invente efeitos. Não envie estatísticas, HTML, URLs ou comandos.',
    'Formato obrigatório (substitua os valores) ' +
      JSON.stringify({
        name: 'Vigia',
        traits: ['antigo', 'metódico', 'leal', 'silencioso'],
        role: 'sentinel',
        species: 'construct',
        rank: 'soldier',
        level: 10,
        damage: 'ice',
        attack: 'Lança de gelo',
        skills: [],
      }),
    'Use strong somente para brute, sentinel, hunter com huntStrong ou saboteur com disruptStrong. Para o chefe da matilha, considere sentinel com auraSlow.',
    'Opcionais: ranged (booleano), strong (nome), spell (obrigatório para Mago ou Suporte), x (1 a 6, obrigatório para Campeão), boss (obrigatório para Campeão), villain. Reforços (summon) requer Vilão. Se tiver dúvida, use skills vazio.',
    JSON.stringify({
      ...enums,
      skills: Object.fromEntries(Object.keys(roles).map((r) => [r, options[r]])),
      spell: { mage: spellList('mage'), support: spellList('support') },
    }),
    'Contexto ' + JSON.stringify(context),
    'Conceito ' + JSON.stringify(text),
  ].join('\n');
}
export function importDraft(text, seed, defaults, locks = new Set()) {
  if (text.length > 6000) throw Error('Resposta muito longa.');
  let o;
  try {
    o = JSON.parse(
      text
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, ''),
    );
  } catch {
    throw Error('JSON inválido. Cole apenas a resposta estruturada.');
  }
  if (!o || Array.isArray(o) || typeof o !== 'object') throw Error('Esperado um objeto JSON.');
  const keys = [...Object.keys(enums), 'name', 'traits', 'attack', 'strong', 'spell', 'skills', 'x', 'ranged'];
  for (const k of Object.keys(o)) if (!keys.includes(k)) throw Error('Campo não permitido · ' + k);
  const plain = (t) =>
    typeof t === 'string' && t.trim() && t.length <= 75 && !/[<>@{}\[\]\x00-\x1f]|https?:|^\s*\//i.test(t);
  if (
    !plain(o.name) ||
    !plain(o.attack) ||
    ('strong' in o && !plain(o.strong)) ||
    !Array.isArray(o.traits) ||
    o.traits.length !== 4 ||
    !o.traits.every((t) => plain(t) && !t.includes(','))
  )
    throw Error('Revise nome, ataques e os quatro traços em texto simples.');
  for (const [k, values] of Object.entries(enums)) {
    if ((k === 'villain' || k === 'boss') && !(k in o)) continue;
    if (!values.includes(o[k])) throw Error('Opção inválida · ' + k);
  }
  for (const k of locks)
    if (o[k] !== seed[k] || (k === 'rank' && o.rank === 'champion' && o.x !== seed.x))
      throw Error('A resposta alterou uma escolha fixada · ' + k);
  if (!Array.isArray(o.skills) || !o.skills.every((k) => options[o.role].includes(k)))
    throw Error('Revise as habilidades desta função.');
  if ('ranged' in o && typeof o.ranged !== 'boolean') throw Error('Use true ou false em ranged.');
  if (o.rank === 'champion' ? !o.boss || !Number.isInteger(o.x) : 'boss' in o || 'x' in o)
    throw Error('Confira boss e x. Use os dois somente para Campeão.');
  const caster = ['mage', 'support'].includes(o.role);
  if (caster ? !spellList(o.role).includes(o.spell) : 'spell' in o) throw Error('Feitiço incompatível.');
  if (
    'strong' in o &&
    !['brute', 'sentinel'].includes(o.role) &&
    !o.skills.some((k) => ['huntStrong', 'disruptStrong'].includes(k))
  )
    throw Error('Ataque forte indisponível. Confira a função e os poderes escolhidos.');
  const d = { ...defaults, ...cleanContext(seed), ...o, traits: o.traits.join(', '), strongDamage: o.damage };
  return requireValid(d);
}
