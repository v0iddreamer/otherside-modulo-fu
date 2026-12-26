import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { profiles } from '../scripts/features/forge/catalog.mjs';
import { gallery, searchGallery, suggestions } from '../scripts/features/forge/art.mjs';
import { ler } from '../scripts/features/forge/leitura.mjs';
import { propostas } from '../scripts/features/forge/montagem.mjs';
import { daFrase, criatura } from '../scripts/features/forge/pedido.mjs';
import { pistaDaArte } from '../scripts/features/forge/ui.mjs';
import { ESPECIE, FUNCAO } from '../scripts/features/forge/tabelas.mjs';

const pedir = (frase) => {
  const q = ler(frase, { nivel: 10, herois: 4 });
  const e = daFrase(frase, q, propostas(q)[0].f);
  return { q, e, g: criatura(e) };
};
const imagens = (frase, tema) => {
  const { e, g } = pedir(frase);
  return suggestions(pistaDaArte(e, g, tema)).map((x) => x.id);
};

test('Catálogo · todo nome e apelido chega à espécie certa', () => {
  assert.equal(new Set(profiles.map((p) => p.name)).size, profiles.length);
  assert.deepEqual(new Set(profiles.map((p) => p.species)), new Set(Object.keys(ESPECIE)));
  const erradas = [];
  for (const p of profiles) {
    assert.ok(p.roles.every((f) => f in FUNCAO), p.name);
    for (const nome of [p.name, ...p.aliases]) if (pedir(nome).g.especie !== p.species) erradas.push(`${nome}: ${pedir(nome).g.especie} em vez de ${p.species}`);
  }
  assert.deepEqual(erradas, []);
  assert.equal(pedir('cavaleiro mecânico').g.especie, 'construct');
});
test('Arte simples · segue a criatura, o elemento e o lugar, e não inventa quando não há', () => {
  assert.deepEqual(imagens('golem'), ['stone_golem']);
  assert.deepEqual(imagens('urso', 'gelo'), ['polar_bear']);
  assert.deepEqual(imagens('golem de madeira'), ['wood_golem']);
  assert.deepEqual(imagens('serpente do mar'), ['sea_snake']);
  assert.deepEqual(imagens('dragão de gelo vulnerável a fogo'), ['ice_dragon']);
  assert.deepEqual(imagens('rato de veneno'), ['green_rat']);
  assert.deepEqual(imagens('lobo comum'), ['wolf']);
  assert.deepEqual(imagens('taverneiro zangado'), []);
});

test('A galeria inclui cada PNG CC0 uma vez e só sugere caminhos locais conhecidos',()=>{
  const path=new URL('../styles/creatures-cc0/',import.meta.url);
  const files=readdirSync(path).filter(f=>f.endsWith('.png'));
  assert.deepEqual(gallery.map(a=>a.id+'.png').sort(),files.sort());
  const credits=readFileSync(new URL('CREDITS.txt',path),'utf8');
  for (const picture of gallery) {
    assert.match(picture.id,/^[a-z0-9_]+$/);
    assert.equal(picture.path,'modules/otherside-modulo-fu/styles/creatures-cc0/'+picture.id+'.png');
    assert.ok(credits.includes(picture.id+'.png  monster/'));
    const data=readFileSync(new URL(picture.id+'.png',path));
    assert.equal(data.toString('hex',0,8),'89504e470d0a1a0a');
    assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[32,32]);
  }
  assert.equal(searchGallery('dragao de gelo')[0].id,'ice_dragon');
  assert.equal(searchGallery('rato de veneno')[0].id,'green_rat');
  assert.deepEqual(searchGallery('<script>'),[]);
});
