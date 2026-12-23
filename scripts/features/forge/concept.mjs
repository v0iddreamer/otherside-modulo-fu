import { profileOf, themedProfile } from './catalog.mjs';
import { forge, statusOptions } from './rules.mjs';

const elements = {
  ice: /^(gelo|gelad|geada|frio|fria|congel|neve|invern|glacial|nevasca|gelid|polar|criom|permafrost|ice|frost)/,
  fire: /^(fogo|chama|incendi|lava|vulcan|labareda|ardente|brasa|pirom|flamejant|igne|fire)/,
  bolt: /^(raio|eletric|trovao|relampago|tempestade|trovoada|choque|fulgur|thunder|lightning)/,
  poison: /^(venen|envenena|toxic|peconh|toxina|peste|acido|acida|corrosiv|poison)/,
  dark: /^(trevas|sombra|escuridao|sombrio|sombria|necrotic|dark|shadow)/,
  light: /^(luz|sagrad|solar|radiante|luminos|light$)/,
  air: /^(ar$|vento|furacao|vendaval|tornado|ciclone|wind$)/,
  earth: /^(terra$|pedra|rocha|sismic|terremoto|terreo|earth$)/,
  physical: /^fisic/,
};
const element = word => Object.keys(elements).find(k=>elements[k].test(word));
const conditions = {
  poisoned:/\b(envenena|envenenad|aplica veneno)/, slow:/\b(lent[oa]|lentidao|desacelera|congela)/,
  weak:/\b(enfraquece|aplica frac[oa]|causa fraqueza)/, dazed:/\b(confund|confus)/,
  shaken:/\b(abalad|apavora|amedronta|assusta)/, enraged:/\b(enfurece|aplica furioso|causa furia)/,
};
export const terrain = {
  esquecido:'do Último Inverno', gelo:'da Tundra', mar:'das Marés', floresta:'do Bosque',
  bosque:'do Bosque', ruina:'das Ruínas', deserto:'das Dunas', montanha:'dos Picos',
  rio:'das Corredeiras', pantano:'do Brejo', campo:'das Planícies', assentamento:'da Cidade',
  masmorra:'das Catacumbas', colina:'das Colinas', estrada:'da Estrada',
};
const places = {
  esquecido:/\besquecid/, gelo:/\b(gelo|tundra|neve|geleira|glaciar|inverno|polar|frio)/,
  mar:/\b(mar\b|mares\b|oceano|marinh|abissal|recife|aquatic|agua\b)/, floresta:/\b(floresta|selva|bosque|mata\b|madeira)/,
  montanha:/\b(montanha|picos?\b)/, deserto:/\b(deserto|duna|areia)/, pantano:/\b(pantano|brejo|mangue)/,
  ruina:/\b(ruinas?|cemiterio)/, rio:/\b(rio\b|lago\b)/, assentamento:/\b(cidade|urbano|vila\b)/,
};
const find = (s,table) => Object.keys(table).find(k=>table[k].test(s));
export function readConcept(s, seed) {
  const requests=[];
  const source=s.replace(/\bpedra filosofal\b/g,'').replace(
    /\b(vulneravel|fraco|fraca|fraqueza|resistente|resistencia|imune|imunidade)\s+(?:(?:a|ao|as|contra|de|o|dano|do|da)\s+)*([a-z]+)/g,
    (full,kind,word)=>{
      const key=element(word);
      if (!key) return full;
      requests.push({key, value:kind.startsWith('im')?2:kind.startsWith('res')?1:-1, label:full});
      return ' ';
    });
  const focus=source.split(/\b(?:que (?:caca|persegue|ataca|invoca|odeia|devora|protege|defende|cura)|contra|caca aos?)\b/)[0];
  let profile=profileOf(focus);
  const explicit=source.match(/\b(?:ataques?|dano|sopro|golpes?|dispara|cospe|magia|cuspindo|atira)\s+(?:(?:de|do|da|com|tipo|a|o)\s+)*([a-z]+)/)?.[1];
  const types=[...new Set([element(explicit??''),...source.split(/[^a-z]+/).map(element)].filter(Boolean))];
  const theme=find(source,places)||seed.theme||seed.place;
  const appearance=source.split(/\b(?:ataques?|dano|sopro|golpes?|dispara|cospe|magia|cuspindo|atira|que)\b/)[0]
    .split(/[^a-z]+/).map(element).find(Boolean);
  const generic=!profile && /\b(criatura|monstro|inimigo|adversario|encontro)\b/.test(s) &&
    !/\b(morto vivo|morto-vivo|construto|demonio|elemental|fera|humanoide|planta)\b/.test(s);
  if (generic) profile=themedProfile(theme,seed);
  const condition=find(source,conditions);
  const ranged=/\b(?:a distancia|dispar|atira|cospe|cuspindo|projetil|lanca (raio|bola|flecha)|arco\b|flecha|rifle|arqueir|torreta|canhao)/.test(source);
  const melee=/\b(?:corpo a corpo|curto alcance|melee)\b/.test(source);
  return {profile, generic:generic && !!profile, appearance, focus, types, requests, theme, condition, ranged, melee};
}

// Só reorganiza escolhas existentes. Uma afinidade obrigatória ou o orçamento
// da ficha sempre prevalece sobre o texto do mestre.
export function applyAffinities(d, requests, notices) {
  const applied=[];
  for (const request of requests) {
    const candidates = [d.priority];
    for (let i=0;i<d.priority.length;i++) {
      const next=d.priority.filter(k=>k!==request.key);
      next.splice(i,0,request.key);
      candidates.push(next);
    }
    const order=candidates.find(priority=>{
      const m=forge({...d,priority});
      return !m.errors.length && [...applied,request].every(r=>m.aff[r.key]===r.value);
    });
    if (order) {
      d.priority=order;
      applied.push(request);
      notices.push('Afinidade aplicada · '+request.label);
    } else notices.push('Afinidade não aplicada · '+request.label+'. Confira as escolhas permitidas na ficha.');
  }
}

export function applyCondition(d, condition, notices) {
  if (!condition) return;
  if (['saboteur','sentinel'].includes(d.role) && Object.hasOwn(statusOptions(d.role),condition)) d.onHit=condition;
  else notices.push('Condição não aplicada ao ataque · '+statusOptions('saboteur')[condition]+'. Confira a função selecionada.');
}
