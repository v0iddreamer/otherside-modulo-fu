// Da Forja para o Foundry: ficha, compêndio, regravação, rotina e poderes durante o combate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ler } from '../scripts/features/forge/leitura.mjs';
import { montar, propostas } from '../scripts/features/forge/montagem.mjs';
import { CHEFES, FEITICOS } from '../scripts/features/forge/pecas.mjs';
import { actorData, adapt, feitico, origem, saveCreature, textoAtaque } from '../scripts/features/forge/ficha.mjs';
import { fichaHtml, ajustesHtml, nivelPara } from '../scripts/features/forge/ui.mjs';
import { daFrase, criatura, vazio } from '../scripts/features/forge/pedido.mjs';
import { receita, temPeca } from '../scripts/features/forge/receita.mjs';
import { nextMove } from '../scripts/features/forge/rotina.mjs';
import { powerNote } from '../scripts/features/forge/powers.mjs';
import { MODULE_ID as ID } from '../scripts/util.mjs';

const pronta = (frase, op = {}) => propostas(ler(frase, { nivel: 10, herois: 4, ...op }))[0].g;
/** As contas do ProjectFU 5.0.1 (npc-data-model.mjs), para conferir a ficha sem o Foundry. */
function derivar(system) {
  const a = system.attributes;
  const x = { soldier: 1, elite: 2, champion: system.rank.replacedSoldiers }[system.rank.value];
  const nivel = system.level.value;
  system.resources.hp.max = (a.mig.base * 5 + nivel * 2 + system.resources.hp.bonus) * x;
  system.resources.mp.max = (a.wlp.base * 5 + nivel + system.resources.mp.bonus) * (system.rank.value === 'champion' ? 2 : 1);
  system.derived.def.value = a.dex.base + system.derived.def.bonus;
  system.derived.mdef.value = a.ins.base + system.derived.mdef.bonus;
  system.derived.init.value = (a.dex.base + a.ins.base) / 2 + (x > 1 || system.rank.value === 'champion' ? x : 0) + system.derived.init.bonus;
}
const compendio = (uuid) => ({
  type: 'spell',
  toObject: () => ({ _id: 'x', type: 'spell', name: uuid, system: { isOffensive: { value: false }, effects: { entries: ['slow', 'pfu-extra'] }, rollInfo: { damage: { hasDamage: { value: true }, type: { value: 'untyped' }, value: 15 } } } }),
});
function mundo(t) {
  const antes = ['game', 'CONFIG', 'foundry', 'fromUuid', 'ui', 'Hooks'].map((k) => [k, globalThis[k]]);
  t.after(() => antes.forEach(([k, v]) => (globalThis[k] = v)));
  const avisos = [];
  const escuta = new Set();
  let n = 0;
  class Actor {
    constructor(data) {
      Object.assign(this, structuredClone(data), { id: 'a' + ++n, uuid: 'Actor.a' + n });
      this.items.forEach((i) => (i.id = 'i' + ++n));
      derivar(this.system);
    }
    static async create(data) { return new Actor(data); }
    async createEmbeddedDocuments(_t, rows) { this.items.push(...structuredClone(rows).map((i) => ({ ...i, id: 'i' + ++n }))); }
    async deleteEmbeddedDocuments(_t, ids) { this.items = this.items.filter((i) => !ids.includes(i.id)); }
    async update(mudou) {
      const junta = (alvo, novo) => Object.entries(novo).forEach(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? junta((alvo[k] ??= {}), v) : (alvo[k] = v)));
      junta(this, structuredClone(mudou));
      derivar(this.system);
      for (const f of escuta) f(this, { system: { bonuses: {} } });
    }
  }
  const config = {};
  globalThis.game = { user: { isGM: true }, folders: [{ type: 'Actor', name: 'OtherSide · Forja', id: 'pasta' }], settings: { get: (_m, k) => config[k], set: async (_m, k, v) => (config[k] = v) } };
  globalThis.CONFIG = { Actor: { documentClass: Actor } };
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  globalThis.ui = { notifications: { warn: (m) => avisos.push(m) } };
  globalThis.Hooks = { on: (_n, f) => (escuta.add(f), f), off: (_n, f) => escuta.delete(f) };
  globalThis.fromUuid = async (uuid) => compendio(uuid);
  return { avisos, config };
}

test('Ficha · o ProjectFU chega aos mesmos números, em toda função, patente e nível', () => {
  for (const funcao of ['brute', 'hunter', 'mage', 'saboteur', 'sentinel', 'support'])
    for (const patente of ['soldier', 'elite', 'champion'])
      for (const nivel of [5, 10, 20, 30, 40, 50, 60]) {
        const g = montar({ ...ler('criatura de fogo'), ent: null, funcao, patente, nivel, x: 4, villain: '', sozinha: false, ideia: ['dois_ataques'], fixas: [] });
        const { system, items } = actorData(g);
        derivar(system);
        const quem = `${funcao} ${patente} ${nivel}`;
        assert.deepEqual([system.resources.hp.max, system.resources.mp.max, system.derived.init.value], [g.pv, g.pm, g.ini], quem);
        assert.deepEqual([system.derived.def.value, system.derived.mdef.value], [g.atributos.DES + g.def[0], g.atributos.AST + g.def[1]], quem);
        const golpes = items.filter((i) => i.type === 'basic');
        assert.deepEqual(golpes.map((i) => i.system.damage.value + system.bonuses.damage.melee), g.ataques.map((a) => a.dano), quem);
        assert.ok(golpes.every((i) => ['dex', 'ins', 'mig', 'wlp'].includes(i.system.attributes.primary.value)), quem);
      }
});
test('Feitiços · vêm do compêndio com nome, tipo, condição e teste da ficha', async (t) => {
  mundo(t);
  const g = pronta('necromante de trevas e veneno', { nivel: 20 });
  for (const id of Object.keys(FEITICOS)) assert.match(origem(id), /^Compendium\.projectfu\.(skills|game-master)\.Item\.\w{16}$/, id);
  const base = { nome: 'Névoa', regra: 'Sopro amaldiçoado', mp: '10', ef: 'RA + 20 de veneno', ofensivo: true };
  const sopro = await feitico({ ...base, id: 'soproAm', el: 'poison', conds: ['shaken'] }, g);
  assert.equal(sopro.name, 'Névoa');
  assert.equal(sopro.system.rollInfo.damage.type.value, 'poison');
  assert.deepEqual(sopro.system.effects.entries, ['shaken', 'pfu-extra'], 'troca a condição e mantém o resto');
  assert.equal(sopro.system.rollInfo.attributes.secondary.value, 'wlp');
  assert.equal(sopro.system.isOffensive.value, true);
  const fraca = await feitico({ ...base, id: 'enfraquecer', el: 'dark', conds: [] }, g);
  assert.deepEqual(fraca.system.effects.entries, ['pfu-weaken-dark']);
  globalThis.fromUuid = async () => { throw Error('sem compêndio'); };
  const reserva = await feitico({ ...base, id: 'curar', el: '', conds: [], mp: '10 × A' }, g);
  assert.deepEqual([reserva.type, reserva.system.cost], ['miscAbility', { resource: 'mp', amount: '10', perTarget: true }]);
});
test('Salvar · cria na pasta, regrava sem perder o que o mestre pôs e troca o lugar do sorteio', async (t) => {
  const { avisos, config } = mundo(t);
  const q = ler('mago de gelo vilão menor, nível 20', { nivel: 5, herois: 4 });
  let e = daFrase('mago de gelo', q, 'mage');
  const g = criatura(e);
  const a = await saveCreature(g, { img: 'mago.webp', pedido: e, lugar: 'tema-gelo' });
  assert.deepEqual(avisos, []);
  assert.equal(a.folder, 'pasta');
  assert.deepEqual([a.img, a.prototypeToken.texture.src], ['mago.webp', 'mago.webp']);
  assert.equal(a.items.filter((i) => i.type === 'spell').length, g.magias.length);
  assert.deepEqual(config.encounterPools['tema-gelo'].add, [a.uuid]);
  assert.deepEqual(criatura(JSON.parse(a.flags[ID].forge.pedido)), g, 'reabre igual');
  a.items.push({ id: 'meu', type: 'rule', name: 'Anotação do mestre' });
  e = { ...e, nivel: 40, funcao: 'brute', patente: 'elite' };
  const outra = criatura(e);
  assert.equal(await saveCreature(outra, { pedido: e, lugar: '' }, a), a);
  assert.deepEqual(avisos, []);
  assert.equal(a.system.level.value, 40);
  assert.ok(a.items.some((i) => i.id === 'meu'));
  assert.equal(a.items.filter((i) => i.type === 'basic').length, outra.ataques.length, 'os golpes antigos saem');
  assert.deepEqual(config.encounterPools['tema-gelo'].add, []);
  game.user.isGM = false;
  await assert.rejects(saveCreature(g), /mestre/);
});
test('Nível de NPC de fora · a cópia muda os números e preserva o original', () => {
  const dados = actorData(pronta('lobo elite'));
  const fonte = { system: { resources: { hp: { max: 120 }, mp: { max: 50 } } }, toObject: () => structuredClone(dados) };
  const copia = adapt(fonte, 20, 'Teste');
  assert.deepEqual([copia.hp, copia.mp, copia.checks, copia.damage], [160, 60, 1, 5]);
  assert.equal(dados.system.level.value, 10);
});

const emCombate = (g, extra = {}) => {
  const a = { ...actorData(g), statuses: new Set(), effects: [], uuid: 'Actor.x', id: 'x' };
  a.items.push(...g.magias.map((m) => ({ type: 'spell', name: m.nome, system: { cost: { resource: 'mp', amount: m.mp.split(' ')[0] } } })));
  a.items.forEach((i, n) => (i.id = 'i' + n));
  a.itemTypes = Object.groupBy(a.items, (i) => i.type);
  derivar(a.system);
  return Object.assign(a, extra);
};
test('Rotina · o combate segue os passos da ficha, pula o que não dá e guarda o último turno', () => {
  const g = pronta('Vilão menor, chefe dragão de fogo que destrói tudo, nível 30');
  const a = emCombate(g);
  const c = { id: 'c', actor: a, faction: 'hostile' };
  const combat = { round: 1, combatants: [c], turns: [] };
  const passo = (round, left, total = g.turnos) => nextMove(Object.assign(combat, { round }), c, { total, left });
  const f = a.flags[ID].forge;
  for (const p of f.passos) assert.ok(p.cat === 'guard' || a.items.some((i) => i.name === p.name), p.name);
  const vistos = new Set();
  for (let r = 1; r < 8; r++) for (let left = g.turnos; left > 0; left--) vistos.add(passo(r, left)?.name ?? 'Guarda');
  assert.ok(vistos.size >= 3, [...vistos].join());
  a.system.resources.mp.value = 0;
  const seco = passo(1, g.turnos);
  assert.notEqual(seco?.cat, 'spells', 'sem PM não sugere feitiço');
  a.flags[ID].forge = { draft: { sequence: 'N F', attack: 'Garra', strong: 'Mordida', crisisMove: 'G' } };
  assert.deepEqual([passo(1, 1, 1).name, passo(2, 1, 1).name], ['Garra', 'Mordida'], 'fichas antigas continuam');
  a.system.resources.hp.value = 1;
  assert.equal(passo(1, 1, 1).cat, 'guard');
});
test('Poderes · todo chefe tem nota no combate, com as condições e os tipos da ficha', () => {
  for (const chefe of Object.keys(CHEFES)) {
    const g = montar({ ...ler('demônio de fogo'), ent: null, funcao: 'brute', patente: 'champion', nivel: 40, x: 4, villain: 'maior', sozinha: false, ideia: [], fixas: [], chefe });
    assert.equal(g.chefe.id, chefe);
    const a = emCombate(g, { getFlag: () => null });
    const c = { id: 'c', actor: a, faction: 'hostile', flags: {}, getFlag: () => null, totalTurns: 4 };
    globalThis.game = { user: { isGM: true }, settings: { get: () => undefined } };
    for (const round of [1, 2]) {
      const nota = powerNote({ round, started: true, combatants: [c], system: { rounds: {} }, isTurnStarted: false, getFlag: () => null }, c);
      assert.ok(nota.startsWith(CHEFES[chefe][0]), `${chefe}: ${nota}`);
      assert.doesNotMatch(nota, /undefined/, chefe);
    }
  }
});
test('Receita · fichas antigas da Forja continuam com os poderes', () => {
  const velha = { system: { level: { value: 10 } }, flags: { [ID]: { forge: { draft: { method: 'quick', role: 'sentinel', rank: 'champion', level: 10, boss: 'life', skills: ['bait', 'bypass'] } } } } };
  const r = receita(velha);
  assert.deepEqual([r.chefe, r.cond, r.cond4, temPeca(velha, 'ignora')], ['vidaMorte', 'slow', 'slow', true]);
  assert.equal(receita({ flags: {} }), null);
});
test('Janela · ficha e ajustes escapam o texto do mestre, e o nível segue o grupo', () => {
  const e = { ...vazio(10), nome: '<img src=x>', ideia: ['voar', 'cura'], sozinha: false };
  const g = criatura(e);
  const html = fichaHtml(g, e) + ajustesHtml(e, g, new Set(['base', 'faz', 'mao']), '');
  assert.ok(!html.includes('<img'));
  assert.doesNotMatch(html, /undefined|NaN|\[object/);
  assert.deepEqual([1, 5, 7, 12, 15, 16, 60].map(nivelPara), [5, 5, 10, 10, 20, 20, 60]);
  assert.match(textoAtaque({ multi: 2, efeito: ['deixa Lento'] }), /Multi \(2\): até 2 alvos\. Deixa Lento\./);
});
