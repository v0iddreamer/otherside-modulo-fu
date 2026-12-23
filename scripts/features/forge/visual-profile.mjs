import { fold, profiles, profileOf } from './catalog.mjs';
import { species } from './rules.mjs';
import { suggestions } from './art.mjs';

// Nomes da distribuição dos artistas. Uma pista de arte nunca altera uma ficha salva.
const nouns=[
 ['Dragão',/tiamat/],['Polvo',/octopot/],['Goblin',/gunblin/],['Naga',/lamia/],
 ['Elefante',/elephant/],['Tigre',/weretiger/],['Centopeia',/centipede/],['Borboleta',/butterfly/],
 ['Sanguessuga',/leech/],['Besouro',/scarab|bug hercules/],['Salamandra',/salamander/],
 ['Cão',/\bdog\b/],['Águia',/\beagle/],['Pantera',/panther/],['Raposa',/kitsune/],
 ['Draco',/drakee/],['Fantasma',/ghost/],['Marionete',/puppet|voidoll/],['Caveira',/gazers skull/],
 ['Espinheiro',/cactus/],['Trepadeira',/toxic root/],['Mago',/cybermancer|halloween witch/],
 ['Torreta',/machines cannon|assault station/],['Demônio',/demon|seven sins/],['Unicórnio',/alicorn/],
 ['Cavaleiro morto-vivo',/skull knight|skeleton knight|undead claw knight|dullahan/],
 ['Dragão esqueleto',/skeleton dragon/],['Lobisomem',/werewolf/],['Zumbi',/undead walker|jiangshi/],
 ['Mímico',/mimic/],['Orbe',/arcane orb/],['Golem',/golem/],['Gosma',/slime/],['Yeti',/yeti/],
 ['Esqueleto',/skeleton/],['Vampiro',/vampire/],['Ceifador',/reaper/],['Lich',/\blich\b/],
 ['Múmia',/mummy/],['Súcubo',/succubus/],['Cão infernal',/hellhound|cerberus|hound inferni/],
 ['Aranha',/spider(?! crab)|imperial widow/],['Caranguejo',/crab/],['Lobo',/\bwolf\b/],
 ['Urso',/bear\b/],['Leão',/\blion\b/],['Serpente',/snake|serpens|cobra/],['Verme',/\bworm\b/],
 ['Tartaruga',/turtle/],['Crocodilo',/crocodile/],['Sapo',/frog|toad/],['Abelha',/bee\b|hornette/],
 ['Morcego',/\bbat\b/],['Escorpião',/scorpion/],['Lagarto',/lizard/],['Javali',/warthog|\bboar/],
 ['Formiga',/\bant\b/],['Corvo',/raven|crow/],['Tubarão',/shark/],['Água-viva',/jellyfish/],
 ['Caracol',/snail/],['Polvo',/octopus/],['Pinguim',/penguin/],['Sereia',/mermaid/],
 ['Hidra',/hydra/],['Dragão',/dragon(?!slayer| slayer| knight)|wyvern|wyrm/],
 ['Gigante',/\btitan[s]?\b|king of giants/],['Quimera',/chimera/],['Minotauro',/minotaur/],
 ['Ogro',/ogre/],['Grifo',/griffon|gryphon/],['Harpia',/harpy/],['Esfinge',/sphinx/],
 ['Gárgula',/gargoyle/],['Robô',/clockwork|automaton|robot|machinery|mecha\b/],
 ['Dríade',/dryad/],['Cogumelo',/shroom/],['Planta carnívora',/carnivorous|maneater plan/],
 ['Ent',/forest tree/],['Orc',/\borc\b/],['Elfo',/\b(elf|elves)\b/],['Anão',/dwarf|dwarves/],
 ['Goblin',/goblin/],['Kobold',/kobold/],['Pirata',/pirate/],['Monge',/monk/],
 ['Cavaleiro',/knight/],['Mago',/mage\b|sorceress|warlock/],['Sacerdote',/priest/],
 ['Arqueiro',/archer/],['Assassino',/assas+in/],['Bandido',/bandit|rogue/],['Soldado',/soldier|guard\b/],
 ['Guerreiro',/warrior/],['Diabrete',/\bimp\b|devilimp/],['Espectro',/banshee|wh?isp/],
 ['Elemental',/minivolcano|volcanic|pumice rock|elemental|kindred|ice (spike|glacier|snow)|gemstone|djinn/],
];
// Quando falta um perfil específico, mostrar a espécie sugerida e deixar o conceito editável.
const families=[
 ['Morto-vivo',/undead|skull tree/],['Construto',/fallen .*sword|library book swarm|objects|machines|chariot|automaton|crystal|clockwork/],
 ['Planta',/plant|flower|sprout|mandrake|tree|spora|willow|seaweed/],
 ['Elemental',/minivolcano|volcanic|pumice rock|elemental|fairy|shiva|spawn|flame|snobros|orb|mist|kindred|snowball/],
 ['Demônio',/eldritch|darkness|inferni|evil god|abomination|darklord|dark queen/],
 ['Fera',/caterpillar|sabretooth|bug originator|insect|mantis|gorilla|avian|bull|goat|mosquito|fish|deer|grasshopper|dodo|owl|peacock|\bmoth|bunny|hawk|sheep|parrot|cat\b|panda|pelican|seagull|vulture|lobster|urchin|shell/],
 ['Humanoide',/witch hunters|spirit fighter|cyber blader|egypt axe|library book master/],
 ['Monstro',/zodiac|behemoth|tiamat|nightmares|spike hopper|leviathan|gazer|sea |xmas|halloween|t rex|snowman|tentacle|drakenvamp/]
];
const elements={ice:/\b(ice|snow|frost|winter|glaci|yeti|gelo|neve|inverno|frio)/,fire:/\b(fire|flame|flaming|lava|ignis|fogo)/,
  poison:/\b(toxic|poison|venom|venen)/,dark:/\b(dark|shadow|void|trevas|sombr)/,bolt:/thunder|lightning|raio/,
  air:/\b(wind|vento)/,earth:/\b(earth|rock|stone|terra|pedra)/,light:/\b(holy|light\b|luz)/};
const labels={ice:'gelo',fire:'fogo',poison:'veneno',dark:'trevas',bolt:'raio',air:'vento',earth:'terra',light:'luz'};
const areas={floresta:/\b(forest|woods|dryad|plant|shroom|floresta|bosque|madeira)/,
  mar:/\b(sea\b|ocean|beach|pirate|mermaid|water|wave|mar\b|pirata|praia)/,
  montanha:/mountain|moutain|montanha/,deserto:/\b(desert|egypt|sand\b|sphinx|areia)/,
  ruina:/undead|skeleton|ruin|mummy|ancient|esqueleto|morto vivo/,
  pantano:/swamp|marsh|toxic|pantano|brejo/,rio:/\b(river|rio|lake|lago|frog|crocodile)/,
  assentamento:/soldier|bandit|guard|rogue|cidade|urbano/,campo:/\b(field|campo|bee|bull|boar)/,
  masmorra:/cave|dungeon|mimic|masmorra|caverna/};
const clean=v=>fold(v.replace(/([a-z])([A-Z])/g,'$1 $2')).replace(/[^a-z0-9]+/g,' ').trim();
export function describe(name,source){
  const text=clean(name);
  const id=nouns.find(([,re])=>re.test(text))?.[0];
  const profile=(source==='custom'||source==='cc0'?profileOf(text):null)
    ?? profiles.find(p=>p.name===id) ?? profileOf(text);
  const element=text==='flaming snowman'?'fire':Object.keys(elements).find(k=>elements[k].test(text));
  const themes=Object.keys(areas).filter(k=>areas[k].test(text));
  if(element==='ice')themes.push('gelo','esquecido');
  if(/undead|skeleton|banshee|reaper|morto vivo|esquecido/.test(text))themes.push('esquecido');
  const extra=/\b(boss|king|queen|chefe|rei)\b/.test(text);
  const family=profile?species[profile.species]:families.find(([,re])=>re.test(text))?.[0];
  const concept=[profile?.name||family,labels[element],extra&&'chefe',!profile&&family&&'“'+name+'”'].filter(Boolean).join(' ');
  const search=clean([text,...(profile?.aliases??[]),family,...themes,labels[element],
    element==='ice'&&'neve inverno frio',extra&&'chefe líder'].filter(Boolean).join(' '));
  return {profile,element,themes,extra,concept:family?concept:'',search};
}
export function matches(entry,q){
  return clean(q).split(' ').filter(t=>!['da','de','do','das','dos'].includes(t))
    .every(t=>entry.search.includes(t)||entry.pixel?.search.includes(t));
}
export function recommend({entries,cfg},result){
  const {draft,profile,theme,appearance}=result;
  const area=theme==='bosque'?'floresta':theme;
  const element=appearance||draft.damage;
  const pixels=cfg.cc0?suggestions(result):[];
  const ranked=[];
  for(const e of entries){
    if(e.pixel?!pixels.includes(e.pixel):!profile||e.profile!==profile||profile.species!==draft.species)continue;
    const thematic=e.themes.includes(area);
    if(cfg.mode==='strict'&&area&&!thematic)continue;
    if(e.element&&element!=='physical'&&element&&element!==e.element)continue;
    const score=(cfg.mode!=='free'&&thematic?20:0)+(e.element===element?8:e.element?-3:0)
      +(e.extra===(draft.rank!=='soldier')?2:0)+(e.pixel?-4:0);
    ranked.push({e,score});
  }
  const exact=ranked.some(({e})=>e.element===element);
  const inArea=ranked.some(({e})=>area&&e.themes.includes(area)&&(!exact||e.element===element));
  return ranked.filter(({e})=>(!exact||e.element===element)&&
    (cfg.mode==='free'||!inArea||e.themes.includes(area))).sort((a,b)=>b.score-a.score).slice(0,6).map(x=>x.e);
}

// Seleciona um perfil compatível com a coleção antes de recorrer à tabela geral.
export function byEnvironment(data,theme,previous,lockedSpecies){
  const area=theme==='bosque'?'floresta':theme;
  const options=[];
  for(const e of data.entries){
    if(!e.profile||!e.themes.includes(area)||(lockedSpecies&&e.profile.species!==lockedSpecies))continue;
    const index=options.findIndex(x=>x.profile===e.profile);
    if(index<0)options.push(e);
    else if(options[index].extra&&!e.extra)options[index]=e;
  }
  if(!options.length)return 'Criatura';
  const last=options.findIndex(e=>e.profile.name===previous);
  return options[(last+1)%options.length].concept;
}
