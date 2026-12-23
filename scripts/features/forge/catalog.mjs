// Vocabulário local. Cada linha descreve uma criatura, funções sugeridas,
// golpes e variantes gráficas. Todos os valores de jogo passam por forge().
export const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const records = [];
function group(species, rows) {
  for (const [aliases, jobs, attacks, pictures = '', damage = 'physical'] of rows) {
    const [name, ...other] = aliases.split('|');
    const [attack, strong] = attacks.split('|');
    const art = pictures ? pictures.split(' ').map(token => {
      const [id, tag = ''] = token.split(':');
      return { id, tag };
    }) : [];
    records.push({name, aliases:[name,...other].map(fold), species, roles:jobs.split(' '), attack, strong, art, damage});
  }
}

group('beast', [
  ['Lobo|loba|lobos|lobas|wolf','hunter sentinel','Mordida|Salto Predatório','wolf warg:leader'],
  ['Cão|cachorro|cães|mastim|cão de guerra','hunter sentinel','Presa de Caça|Investida de Guerra','hound war_dog:sentinel'],
  ['Rato|ratazana|roedor|camundongo|rata|rat','hunter saboteur sentinel','Mordida|Enxame Faminto','rat grey_rat green_rat:poison'],
  ['Morcego|quiróptero|bat','hunter saboteur','Mordida|Rasante','bat fire_bat:fire'],
  ['Urso|ursa|urso polar|urso negro|bear','brute sentinel hunter','Garrada|Abraço Esmagador','bear black_bear:negro polar_bear:ice'],
  ['Aranha|aranha lobo|tarântula|aracnídeo|spider','saboteur hunter','Quelíceras|Casulo','spider wolf_spider:leader','poison'],
  ['Escorpião|escorpiões|lacrau','saboteur sentinel','Ferrão|Pinça Esmagadora','scorpion emperor_scorpion:leader','poison'],
  ['Serpente|cobra|víbora|naja|sucuri|jiboia|serpente marinha|snake','hunter saboteur sentinel','Bote|Constrição','snake viper:poison anaconda:brute sea_snake:mar shock_serpent:bolt'],
  ['Crocodilo|jacaré|aligátor','brute hunter','Bote Submerso|Giro da Morte','crocodile alligator'],
  ['Chacal|chacais','hunter saboteur','Mordida Rápida|Banquete da Matilha','jackal'],
  ['Javali|porco selvagem|javaporco|boar','brute sentinel','Presas|Atropelo','hog'],
  ['Elefante|mamute|mastodonte','brute sentinel','Trombada|Pisoteio','elephant'],
  ['Sapo|rã|anfíbio','saboteur hunter','Língua Pegajosa|Salto Espinhoso','giant_frog spiny_frog:poison'],
  ['Lagarto|iguana|lagartixa','hunter sentinel','Chicotada de Cauda|Bote Escamoso','giant_lizard iguana'],
  ['Besouro|escaravelho','sentinel brute','Chifre de Quitina|Aríete Blindado','giant_beetle'],
  ['Formiga|formiga rainha|rainha das formigas','sentinel brute','Mandíbulas|Marcha da Colônia','giant_ant queen_ant:leader'],
  ['Abelha|vespa|marimbondo|rainha das abelhas','hunter saboteur','Ferroada|Ataque do Enxame','killer_bee queen_bee:leader','poison'],
  ['Tartaruga|cágado|jabuti','sentinel brute','Mordida de Bico|Giro do Casco','turtle snapping_turtle:brute'],
  ['Caranguejo|siri|crustáceo','sentinel brute','Pinça|Quebra-cascos','fire_crab:fire'],
  ['Água-viva|medusa marinha|água viva','saboteur mage','Filamento Urticante|Véu Paralisante','jellyfish','bolt'],
  ['Sanguessuga|sanguessugas','saboteur hunter','Sucção|Enxame Hematófago','giant_leech'],
  ['Verme|minhoca|verme da areia','brute hunter','Mandíbula Circular|Erupção Subterrânea','worm'],
  ['Iaque|yak','brute sentinel','Chifrada|Corrida da Manada','yak'],
  ['Caracol|caramujo|lesma','sentinel saboteur','Muco|Peso da Concha','giant_snail'],
  ['Borboleta|mariposa','support saboteur','Escamas de Pó|Dança das Asas','butterfly_5','air'],
  ['Centopeia|lacraia','saboteur hunter','Mandíbulas de Peçonha|Espiral Dentada','giant_centipede','poison'],
  ['Tubarão|tubarões|cação|shark','hunter brute','Mordida Serrilhada|Frenesi','shark'],
  ['Enguia|poraquê','saboteur hunter','Descarga|Corrente Profunda','electric_eel','bolt'],
  ['Corvo|gralha','hunter saboteur','Bicada|Revoada','raven'],
  ['Tigre|tigresa','hunter brute','Garras Listradas|Salto da Selva'],
  ['Pantera|onça|jaguar|leopardo','hunter saboteur','Garra Silenciosa|Salto das Copas'],
  ['Raposa|raposo','saboteur hunter','Bote Astuto|Finta de Cauda'],
  ['Águia|falcão|gavião|falcões','hunter sentinel','Bicada|Mergulho'],
  ['Leão|leoa|leões','brute hunter','Garra Real|Rugido da Savana'],
  ['Hiena','hunter saboteur','Mordida|Risada do Bando'],
  ['Polvo|lula|cefalópode','saboteur sentinel','Tentáculo|Nuvem de Tinta'],
  ['Baleia|orca','brute sentinel','Caudada|Onda de Choque'],
  ['Pinguim','hunter support','Bicada|Deslize no Gelo','','ice'],
]);

group('monster', [
  ['Dragão|dragões|dragoa|dragon','brute sentinel mage hunter','Garra Dracônica|Sopro Ancestral','dragon fire_drake:fire ice_dragon:ice storm_dragon:bolt shadow_dragon:dark swamp_dragon:poison golden_dragon:light iron_dragon:metal'],
  ['Draco|drake','hunter brute','Mordida Alada|Sopro em Arco','fire_drake:fire swamp_drake:poison'],
  ['Hidra|hydra','brute sentinel','Mordidas Simultâneas|Fúria das Cabeças','hydra_5'],
  ['Serpe|wyvern|víverna','hunter saboteur','Garra Aérea|Ferrão de Cauda','wyvern'],
  ['Basilisco','saboteur sentinel','Olhar Paralisante|Mordida Pétrea','basilisk','earth'],
  ['Kraken|leviatã|leviathan','brute sentinel saboteur','Chicote Abissal|Abraço das Profundezas','kraken_head'],
  ['Grifo|griffon|griffin','hunter brute','Garras|Mergulho Mortal','griffon'],
  ['Hipogrifo','hunter sentinel','Coice Alado|Rasante','hippogriff'],
  ['Harpia','saboteur hunter','Garras Curvas|Grito Estridente','harpy','air'],
  ['Mantícora|manticore','hunter saboteur','Dardo de Cauda|Chuva de Espinhos','manticore','poison'],
  ['Minotauro','brute sentinel','Machadada|Investida do Labirinto','minotaur'],
  ['Esfinge','mage saboteur','Enigma Solar|Veredito','sphinx','light'],
  ['Fênix|phoenix','mage support hunter','Pluma Ardente|Coroa de Fogo','phoenix','fire'],
  ['Yeti|abominável das neves|fera de gelo','brute hunter','Soco Glacial|Avalanche','ice_beast','ice'],
  ['Ciclope','brute sentinel','Maçada|Arremesso de Rochedo','cyclops'],
  ['Gigante|giganta','brute sentinel','Punho Colossal|Abalo do Vale','hill_giant frost_giant:ice fire_giant:fire stone_giant:earth'],
  ['Troll|trol','brute sentinel','Garra Pesada|Esmaga-ossos','troll'],
  ['Ogro|ogra','brute sentinel mage','Porretada|Pancada Sísmica','ogre ogre_mage:mage'],
  ['Gosma|gelatina|geleia|visgo|slime|ameba|limo','saboteur brute sentinel','Pseudópode|Engolfar','jelly acid_blob:poison azure_jelly:ice death_ooze:dark'],
  ['Mímico|baú vivo|baú mímico|mimic','saboteur hunter','Mordida do Baú|Armadilha de Dentes'],
  ['Quimera','brute hunter mage','Presa Tríplice|Sopro Quimérico'],
  ['Lobisomem|licantropo|lobisomens','hunter brute','Garra Lunar|Uivo da Lua Cheia'],
  ['Unicórnio','support hunter','Chifre de Prata|Galope Celeste','','light'],
  ['Verme do gelo|verme glacial','brute hunter','Presa de Gelo|Ruptura Glacial','','ice'],
]);

group('humanoid', [
  ['Sereia|sirena','saboteur support mage','Canto Hipnótico|Lamento do Recife','mermaid siren'],
  ['Tritão|tritões|povo do mar|homem peixe','sentinel hunter mage','Tridente|Investida da Maré','merfolk merfolk_aquamancer:mage merfolk_fighter:sentinel'],
  ['Centauro','hunter sentinel','Tiro a Galope|Carga da Estepe','centaur'],
  ['Goblin|goblim|goblins','saboteur hunter brute','Faca Serrilhada|Armadilha de Sucata','goblin'],
  ['Kobold|coboldo','hunter saboteur','Funda|Bomba de Túneis','kobold'],
  ['Hobgoblin','sentinel brute','Lança de Guerra|Quebra-fileiras','hobgoblin'],
  ['Gnoll|gnol','hunter brute support','Machadinha|Grito do Clã','gnoll gnoll_shaman:support'],
  ['Orc|orque|orca guerreira','brute sentinel hunter mage','Machado de Guerra|Golpe do Clã','orc orc_warlord:leader orc_wizard:mage orc_priest:support'],
  ['Anão|anã|anões|dwarf','sentinel brute','Martelo da Forja|Quebra-rocha','dwarf'],
  ['Elfo|elfa|elf','hunter mage sentinel support','Lâmina Élfica|Dança das Folhas','elf deep_elf_master_archer:hunter deep_elf_mage:mage deep_elf_priest:support deep_elf_knight:sentinel'],
  ['Alquimista|boticário|boticária','saboteur support','Ampola Cáustica|Transmutação Reversa','deep_dwarf_artificer'],
  ['Engenheiro|engenheira|artífice|inventor|mecânico','saboteur sentinel','Chave de Impacto|Explosão de Caldeira','deep_dwarf_artificer'],
  ['Necromante|necromântico|necromancer','mage saboteur','Toque Funesto|Marcha dos Mortos','necromancer','dark'],
  ['Naga','saboteur mage sentinel','Lâmina Serpentina|Aperto das Escamas','naga naga_mage:mage'],
  ['Fauno|sátiro','support saboteur','Nota Dissonante|Dança Selvagem','faun'],
  ['Druida|xamã|xamãs','support mage','Cajado de Raízes|Voz do Bosque','spriggan_druid','earth'],
  ['Soldado|miliciano|recruta','sentinel hunter brute mage','Lança|Choque de Escudo','human'],
  ['Cavaleiro|cavaleira|paladino|paladina','sentinel brute','Estocada|Investida da Ordem','deep_elf_knight'],
  ['Arqueiro|arqueira|atirador|atiradora','hunter sentinel','Flecha Certeira|Chuva de Flechas','deep_elf_master_archer'],
  ['Sacerdote|sacerdotisa|clérigo|clériga|curandeiro|curandeira','support mage','Selo Sagrado|Veredito Celeste','deep_elf_priest','light'],
  ['Mago|maga|feiticeiro|feiticeira|bruxa|bruxo|conjurador','mage support','Dardo Arcano|Ruptura Arcana','deep_elf_mage'],
  ['Pirata|corsário|corsária|bucaneiro','hunter saboteur brute','Talho de Sabre|Salva de Canhões'],
  ['Bandido|bandida|salteador|ladrão|ladra|saqueador','hunter saboteur','Faca Oculta|Assalto'],
  ['Assassino|assassina|ninja|sicário','hunter saboteur','Lâmina Oculta|Execução'],
  ['Bardo|barda|menestrel|trovador','support saboteur','Acorde Cortante|Finale'],
  ['Monge|monja|pugilista','brute hunter','Punho Aberto|Palma do Trovão'],
  ['Caçador|caçadora|patrulheiro|rastreador','hunter sentinel','Estocada de Caça|Armadilha'],
  ['Guerreiro|guerreira|mercenário|mercenária|espadachim','brute sentinel hunter','Golpe de Espada|Corte Cruzado','human'],
]);

group('undead', [
  ['Cavaleiro morto-vivo|cavaleiro morto vivo|cavaleira morta viva|cavaleiro da morte|cavaleiro espectral','sentinel brute','Fio do Sepulcro|Última Vigília','death_knight','dark'],
  ['Dragão esqueleto|dragão morto vivo|dragão de ossos|dragão ósseo','brute mage','Presas de Osso|Sopro Fúnebre','bone_dragon','dark'],
  ['Vampiro|vampira|nosferatu','hunter mage sentinel','Beijo Rubro|Banquete da Lua','vampire vampire_mage:mage vampire_knight:sentinel','dark'],
  ['Espectro|aparição|assombração|alma penada|wraith','saboteur mage hunter','Toque Incorpóreo|Lamento','wraith freezing_wraith:ice drowned_soul:mar','dark'],
  ['Fantasma|espírito errante|alma perdida','saboteur hunter','Toque Frio|Grito do Além','ghost freezing_wraith:ice drowned_soul:mar','dark'],
  ['Múmia','sentinel mage','Faixa Maldita|Maldição da Tumba','mummy mummy_priest:mage','dark'],
  ['Carniçal|carniçais|ghoul','hunter saboteur','Unhas Pútridas|Devorar','ghoul','poison'],
  ['Lich|arquilich|mago morto vivo','mage saboteur','Raio da Cripta|Réquiem','lich','dark'],
  ['Esqueleto|ossada|guerreiro esqueleto','sentinel hunter brute','Lâmina de Osso|Quebra-ossos','skeletal_warrior skeleton_humanoid_small'],
  ['Caveira|crânio','saboteur mage','Mordida Oca|Sorriso Mortal','flying_skull','dark'],
  ['Zumbi|zombie|cadáver|morto vivo|morta viva','brute saboteur','Garra Pútrida|Abraço da Cova','zombie_small'],
]);

group('demon', [
  ['Demônio|diabo|demônia|demon','brute mage saboteur','Garra Profana|Pacto de Sangue','red_devil ice_devil:ice blizzard_demon:ice shadow_demon:dark sun_demon:light','dark'],
  ['Diabrete|imp|capeta','saboteur hunter','Tridente Curto|Trapaça','imp shadow_imp:dark iron_imp:metal','fire'],
  ['Ceifador|ceifadora|reaper','hunter brute','Gadanha|Colheita de Almas','reaper','dark'],
  ['Ifrit|efreet|gênio do fogo','mage brute','Chicote de Brasas|Forno Celeste','efreet','fire'],
  ['Cão infernal|cão do inferno|cachorro infernal|hellhound','hunter brute','Presa de Brasa|Bote Infernal','hell_hound','fire'],
  ['Súcubo|íncubo','saboteur mage','Sussurro|Sonho Sombrio','','dark'],
]);

group('elemental', [
  ['Elemental|espírito de|espírito do|espírito da','mage sentinel brute hunter','Pulso Primordial|Ruptura','fire_elemental:fire air_elemental:air earth_elemental:earth water_elemental:mar iron_elemental:metal orb_of_ice:ice orb_of_electricity:bolt'],
  ['Orbe|esfera arcana','mage saboteur','Pulso Orbital|Colapso','orb_of_ice:ice orb_of_fire:fire orb_of_electricity:bolt'],
  ['Salamandra','mage hunter','Cauda de Brasa|Incêndio','salamander','fire'],
]);

group('construct', [
  ['Golem|gólem','sentinel brute hunter','Punho de Cerco|Impacto do Núcleo','guardian_golem stone_golem:earth iron_golem:metal crystal_golem:ice electric_golem:bolt wood_golem:floresta clay_golem:barro'],
  ['Robô|autômato|máquina|androide|mecha|construto','brute sentinel hunter saboteur','Punho Hidráulico|Ruptura do Núcleo','spellforged_servitor iron_golem:metal electric_golem:bolt'],
  ['Gárgula','sentinel hunter','Garra de Pedra|Queda da Torre','gargoyle molten_gargoyle:fire','earth'],
  ['Armadura animada|armadura viva|armadura vazia','sentinel brute','Fio Vazio|Peso do Aço','guardian_golem'],
  ['Marionete|boneca|boneco|fantoche','saboteur hunter','Fio Cortante|Último Ato'],
  ['Torreta|sentinela mecânica|canhão automático','sentinel hunter','Bala Traçante|Fogo de Barragem','spellforged_servitor'],
]);

group('plant', [
  ['Ent|treant|árvore|árvore viva|arvoroso','sentinel brute','Raiz Retorcida|Queda do Tronco','treant'],
  ['Cogumelo|fungo|micélio','saboteur support','Esporos|Nuvem de Micélio','wandering_mushroom deathcap:poison','poison'],
  ['Espinheiro|roseira|arbusto','sentinel hunter','Espinho Curvo|Cerca de Espinhos','thorn_hunter'],
  ['Lótus|flor|lírio','support saboteur','Pétala Afiada|Perfume Entorpecente','thorn_lotus'],
  ['Trepadeira|cipó|vinha|liana','saboteur sentinel','Chicote de Vinha|Emaranhado','vine_stalker'],
  ['Planta carnívora|planta|dioneia|mandrágora','brute saboteur','Boca de Folhas|Engolir','oklob_plant'],
  ['Dríade|ninfa do bosque','support mage','Ramo da Vida|Ira da Floresta','dryad','earth'],
]);

export const profiles = records;
const normalized = s => fold(s).replace(/[-–]/g,' ').replace(/\s+/g,' ').trim();
const lookup = new Map();
for (const profile of profiles) for (const alias of profile.aliases) {
  const word = normalized(alias);
  lookup.set(word,profile);
  if (!word.includes(' ') && /[aeiou]$/.test(word)) lookup.set(word+'s',profile);
}
const occupations=new Set(['Soldado','Arqueiro','Guerreiro','Cavaleiro','Mago','Sacerdote','Caçador','Druida','Assassino']);
const longest = Math.max(...Array.from(lookup.keys(),word=>word.split(' ').length));
// A expressão mais específica vence. "Dragão de ossos" é diferente de "dragão".
// Não confundir o sujeito com a presa descrita na segunda parte da frase.
export function profileOf(text) {
  const words = normalized(text).split(/[^a-z0-9]+/);
  let fallback;
  for (let i=0;i<words.length;i++) {
    if (fallback && /^(que|contra|ataca|caca|persegue|protege|invoca)$/.test(words[i])) break;
    for (let n=Math.min(longest,words.length-i);n>0;n--) {
      const p=lookup.get(words.slice(i,i+n).join(' '));
      if (!p) continue;
      if (occupations.has(p.name)) {
        if (words[i+1]==='de' && p.name==='Caçador') return p;
        fallback??=p;
        break;
      }
      return p;
    }
  }
  return fallback;
}

// Sugestões de ambientação do módulo. A escolha só entra em pedidos genéricos.
export const habitats = {
  esquecido:['Espectro','Yeti','Cavaleiro morto-vivo','Urso','Gigante','Dragão'],
  gelo:['Urso','Dragão','Yeti','Gigante','Gosma','Espectro'],
  mar:['Sereia','Kraken','Tubarão','Enguia','Tritão','Serpente'],
  floresta:['Ent','Lobo','Javali','Dríade','Cogumelo','Espinheiro','Urso'],
  pantano:['Crocodilo','Sapo','Sanguessuga','Serpente','Gosma'],
  deserto:['Escorpião','Múmia','Esfinge','Serpente','Chacal'],
  montanha:['Grifo','Gárgula','Gigante','Iaque','Troll'],
  campo:['Centauro','Abelha','Javali','Lobo','Gnoll'],
  rio:['Enguia','Crocodilo','Sapo','Tartaruga','Serpente'],
  ruina:['Esqueleto','Gárgula','Fantasma','Golem','Múmia'],
  assentamento:['Soldado','Alquimista','Guerreiro','Arqueiro','Mago'],
  masmorra:['Rato','Aranha','Esqueleto','Morcego','Kobold'],
};
export function themedProfile(theme,seed) {
  const names=habitats[theme==='bosque'?'floresta':theme];
  if (!Array.isArray(names)) return;
  const last=names.findIndex(name=>seed.name?.startsWith(name+' ') || seed.name===name);
  return profiles.find(p=>p.name===names[(last+1)%names.length]);
}
