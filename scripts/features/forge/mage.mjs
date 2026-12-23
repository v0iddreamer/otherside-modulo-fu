// O conceito orienta a apresentação e as escolhas permitidas, sem criar efeitos gratuitos.
export function domainsOf(s) {
  const cosmic = /\b(cosmic[oa]|astral|estelar|sideral|estrelas?|galaxias?|constelacoes|constelacao|nebulosas?|cosmos)\b/.test(s);
  const time = /\b(cronomanc\w*|cronist[ao] do tempo|temporal|tempo e espaco|espaco e tempo|(?:controla|dobra|manipula|para|congela|reverte|magia d[eo]|mag[oa] do) (?:o )?tempo)\b/.test(s);
  const space = /\b(espaco[ -]tempo|espaco e tempo|tempo e espaco|espacial|dimensional|gravidade|portais|(?:controla|dobra|manipula) (?:o )?espaco)\b/.test(s);
  return { cosmic, time, space };
}

export function prepareMage(d, s, domains, damages, magic, seed, quoted, choose) {
  const {cosmic,time,space}=domains;
  const themed=cosmic||time||space;
  const high=d.level>=30;
  const advanced={ice:'Iceberg',fire:'Flare',bolt:'Thunderbolt',earth:'Boulder',air:'Vortex'};
  const element=magic[d.damage];
  const other=damages.map(k=>magic[k]).find(k=>k && k!==element);
  d.spell=element || 'Omega';
  d.spell2=other || (themed && !element && cosmic ? 'Lux' :
    high && advanced[d.damage] ? advanced[d.damage] :
    themed && element ? 'Omega' : high ? (element ? 'Omega' : 'Umbra') : '');
  d.extraSpell='Drain Spirit';
  d.extraSpell2='';
  if(!themed) return;
  const names=time && space ? ['O Vigia do Instante Imóvel','A Testemunha do Último Segundo','O Cartógrafo das Horas'] :
    time ? ['O Guardião da Hora Morta','O Tecelão dos Segundos'] :
    space ? ['O Arquiteto das Distâncias','O Geômetra do Vazio'] :
    ['O Peregrino das Constelações','O Oráculo das Estrelas Mortas'];
  d.name=quoted??choose(names,seed.name);
  d.attack=choose(space?['Dobra Gravitacional','Fratura do Horizonte']:time?['Segundo Perdido','Pulso de Entropia']:['Lança Estelar','Chuva de Meteoros'],seed.attack);
  d.traits=[cosmic && 'estelar',time && 'atemporal',space && 'dimensional','ancestral','enigmático','sereno'].filter(Boolean).slice(0,4).join(', ');
  d.routine=[
    cosmic && 'As estrelas do corpo se rearranjam como galáxias a cada ação.',
    time && 'Para atrasar um adversário, use Impedimento em vez do ataque. Teste ND 10, Lento no sucesso (Básico, p. 71, manual).',
    space && 'Descreva '+d.attack+' como dois pontos distantes que se tocam por um instante.',
    [d.spell,d.spell2].includes('Omega') && 'Reserve Omega para o oponente de maior nível.',
  ].filter(Boolean).join(' ');
  if(time && space) {
    d.clock='Fechar a fenda no espaço-tempo';
    d.segments=({minor:6,major:8,supreme:10})[d.villain]??6;
    d.manual='Objetivo opcional · os heróis podem fechar a fenda antes que as duas linhas do tempo se fundam. O mestre conduz o relógio e decide as consequências.';
  }
}

const supportClues = {
  Curar:/\b(cur[ao]|curar|recupera pv|heal)\b/, Barreira:/\b(barreira|barrier)\b/,
  Cleanse:/\b(purific|limpa condic|cleanse)/, Aura:/\baura\b/,
  Espelho:/\b(espelho|mirror|reflete magias)/, Adivinhação:/\b(adivinhacao|divination|preve o futuro)/,
  Despertar:/\b(despertar|awaken)\b/, Reforçar:/\b(reforcar|reinforce)\b/,
};
export function prepareSupport(d,s,notices){
  const wanted=Object.keys(supportClues).filter(k=>supportClues[k].test(s));
  d.spell=wanted[0]??'Curar';
  d.spell2=wanted[1]??(d.rank!=='soldier'||d.level>=20 ? (d.spell==='Curar'?'Barreira':'Curar') : '');
  if(wanted.length>2) notices.push('Além dos dois feitiços iniciais de Suporte · '+wanted.slice(2).join(', '));
}

export function necromancy(s){
  return /\b(necromant\w*|necromanc\w*|nigromant\w*|lich|arquilich|magia dos mortos)\b/.test(s);
}

// Ataque e magias cobrem elementos diferentes. O tipo dos sopros e roubos
// é escolhido na criação e não depende da ordem em que os elementos aparecem.
export function prepareSpells(d,s,damages,magic,condition,quoted,seed,choose,notices){
  const necro=necromancy(s);
  const life=/\b(?:roubo de vida|(?:rouba|drena|absorve) (?:a |os? )?(?:vida|pv))\b/.test(s);
  const mana=/\b(?:roubo de mana|(?:rouba|drena|absorve) (?:a |os? )?(?:mana|pm))\b/.test(s);
  const poison=damages.includes('poison') || d.damage==='poison';
  const curse=['weak','dazed','shaken','slow'].includes(condition) || /\b(maldicao|amaldico|sopro amaldicoado)/.test(s);
  const breath=/\bsopro\b/.test(s);
  const elements=damages.filter(k=>magic[k]);
  if(necro && !elements.length) elements.push('dark');
  const extraType=damages.find(k=>!magic[k] && k!==d.damage);
  if(necro || poison || curse || breath || extraType || life || mana){
    d.spellDamage=extraType??(poison?'poison':d.damage);
    d.curseStatus=['weak','dazed','shaken','slow'].includes(condition)?condition:necro?'shaken':'weak';
    const flexible=curse||necro?'Sopro Amaldiçoado':'Sopro';
    const picks=elements.filter(k=>k!==d.damage).map(k=>magic[k]);
    if(curse||breath||poison||extraType||necro) picks.push(flexible);
    if(magic[d.damage]) picks.push(magic[d.damage]);
    const unique=[...new Set(picks)];
    d.spell=unique[0]??'Omega';
    d.spell2=unique[1]??'';
    d.extraSpell=mana?'Roubo de Mana':life||necro?'Roubo de Vida':'Drain Spirit';
    d.extraSpell2=mana && life?'Roubo de Vida':necro?'Drain Spirit':'';
    if(!d.spell2 && (life||mana) && !magic[d.damage]) d.spell='Sopro';
    if(necro){
      d.name=quoted??choose(poison?['Necromante da Peste Negra','O Embalsamador da Névoa','A Voz do Ossário']:
        ['Necromante do Último Rito','O Arauto das Sepulturas','O Colecionador de Almas'],seed.name);
      d.attack=choose(d.damage==='poison'?['Icor Cadavérico','Agulha de Bile']:['Dízimo das Almas','Toque do Sepulcro'],seed.attack);
      d.traits=['necromante',d.species==='undead'?'insepulto':'ritualista',poison?'pestilento':'sombrio','calculista'].join(', ');
    }
  } else if(!magic[d.damage] && !Object.values(domainsOf(s)).some(Boolean)){
    notices.push('Tipo sem magia elemental definida. Confira a sugestão de Omega.');
  }
  return necro||life||mana;
}

// Priorize feitiços pedidos pelo nome e reserve a lista inicial para os
// que não podem ser aprendidos por Repertório.
export function namedSpells(s){
  const names=['Glacies','Ignis','Fulgur','Ventus','Lux','Umbra','Omega','Iceberg','Flare','Thunderbolt','Boulder','Vortex','Drain Spirit','Roubo de Vida','Roubo de Mana','Sopro Amaldiçoado'];
  if(/\b(?:magia|feitico|conjura|lanca) terra\b/.test(s)) names.push('Terra');
  return names.filter(k=>new RegExp('\\b'+k.toLowerCase().replace('ç','c')+'\\b').test(s));
}

export function prioritize(d,requested,spellList){
  if(!requested.length) return false;
  const base=spellList('mage',d.level);
  const extra=spellList('repertoire',d.level);
  const priority=[...requested.filter(k=>!extra.includes(k)),...requested.filter(k=>extra.includes(k))];
  const initial=priority.filter(k=>base.includes(k)).slice(0,2);
  const added=priority.filter(k=>extra.includes(k)&&!initial.includes(k)).slice(0,2);
  for(const k of [d.spell,d.spell2]) {
    if(initial.length<2 && base.includes(k) && !initial.includes(k) && !added.includes(k) &&
      !(initial.length && k==='Omega' && d.damage==='physical')) initial.push(k);
  }
  if(!initial.length) initial.push('Sopro');
  for(const k of [d.extraSpell,d.extraSpell2,'Drain Spirit','Roubo de Mana']) {
    if(added.length < (d.extraSpell2?2:1) && extra.includes(k) && !initial.includes(k) && !added.includes(k)) added.push(k);
  }
  [d.spell,d.spell2='']=initial;
  [d.extraSpell,d.extraSpell2='']=added;
  return added.some(k=>requested.includes(k));
}
