import { MODULE_ID } from '../../util.mjs';
import { FUNCAO as roles, ESPECIE as species } from './tabelas.mjs';
import { profiles, fold } from './catalog.mjs';

const tags = {ice:'Gelo',fire:'Fogo',poison:'Veneno',bolt:'Raio',earth:'Terra',air:'Ar',
  light:'Luz',dark:'Trevas',metal:'Metal',barro:'Barro',negro:'Negro',floresta:'Madeira',mar:'Água',
  leader:'Líder',...roles};
const synonyms={ice:'frio glacial neve',fire:'chamas brasa',dark:'sombras',bolt:'eletrico trovão',poison:'venenoso tóxico',mar:'mar oceano'};
const art = new Map();
for (const p of profiles) for (const {id,tag} of p.art) {
  const title = [p.name,tags[tag]].filter(Boolean).join(' · ');
  const words = [...p.aliases,species[p.species],tags[tag],synonyms[tag],id.replaceAll('_',' ')].filter(Boolean);
  const entry = art.get(id) ?? { id, title, search:'', path:'modules/'+MODULE_ID+'/styles/creatures-cc0/'+id+'.png' };
  entry.search += ' '+fold(words.join(' '));
  art.set(id,entry);
}
export const gallery = [...art.values()].sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
export function searchGallery(text) {
  const terms=fold(text).split(/[^a-z0-9]+/).filter(t=>t && !['de','da','do','das','dos'].includes(t));
  return gallery.filter(a=>terms.every(t=>a.search.includes(t)));
}

// Restringir primeiro ao perfil. Uma arte congelada de outra espécie não
// substitui a criatura pedida. Variantes incompatíveis só aparecem na busca.
export function suggestions(result) {
  const {profile,draft:d,hints='',theme}=result;
  const p=profile ?? (d.species==='elemental' ? profiles.find(x=>x.name==='Elemental') : null);
  if (!p || d.species!==p.species) return [];
  const cold=['gelo','esquecido'].includes(theme);
  // o material escrito na frase vale mais que o elemento do golpe
  const preferred=[];
  if (/\bmadeira\b/.test(hints)) preferred.push('floresta');
  if (/\b(ferro|metal|aco|bronze)/.test(hints)) preferred.push('metal');
  if (/\bargila|barro\b/.test(hints)) preferred.push('barro');
  if (/\bnegro\b/.test(hints)) preferred.push('negro');
  if (/\b(mar|oceano|marinh[oa])\b/.test(hints)) preferred.push('mar');
  preferred.push(result.appearance,d.damage);
  if (cold && d.damage!=='fire') preferred.push('ice');
  if (theme==='bosque') preferred.push('floresta');
  if (theme==='rio') preferred.push('mar');
  if (d.rank!=='soldier' || /\b(lider|rainha|alfa)\b/.test(hints)) preferred.push('leader');
  if (theme) preferred.push(theme);
  preferred.push(d.role,'');
  const matching=p.art.filter(a=>preferred.includes(a.tag))
    .sort((a,b)=>preferred.indexOf(a.tag)-preferred.indexOf(b.tag));
  const best=matching[0]?.tag;
  return matching.filter(a=>a.tag===best).map(a=>art.get(a.id));
}
