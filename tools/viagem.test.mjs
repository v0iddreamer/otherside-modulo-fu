// A viagem por dias: contas de regras.mjs e a jornada inteira com a cena e o diário de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Explore } from '../scripts/explore.mjs';
import { MODULE_ID } from '../scripts/util.mjs';
import { ENCONTROS, ACHADOS } from '../scripts/features/viagem/encontros.mjs';
import { curva, trecho, dias, etapa, posicao, faltam, apurar, proximoGuia, saidas, sortear, gastar, encher, abrir, cobrir, faixa, visivel, converter, resumo, GRUPOS } from '../scripts/features/viagem/regras.mjs';

const marca = (x, die, terrain = 'bosque', cap = false) => ({ x, y: 300, d: { die, terrain, cap } });
const estrada = { id: 'mata', name: 'Pela mata', from: 'Raska', to: 'Torre', fromK: '', toK: '', pts: [{ x: 200, y: 300 }, marca(400, 8), { x: 500, y: 250 }, marca(600, 12, 'floresta'), marca(800, 20, 'campo', true)] };

test('cada marca é um dia; montaria junta marcas e vale a maior ameaça', () => {
  assert.deepEqual(dias(estrada).map((d) => [d.i, d.die]), [[1, 8], [3, 12], [4, 8]], 'região próspera não passa de d8');
  assert.deepEqual(dias(estrada, 2).map((d) => [d.i, d.die]), [[3, 12], [4, 8]]);
  assert.deepEqual(dias(estrada, 3).map((d) => d.i), [4]);
  assert.equal(curva(estrada.pts).length, 81);
  assert.deepEqual(trecho(estrada.pts, 1, 0).at(-1), { x: 400, y: 300 });
});

test('a volta percorre os mesmos dias ao contrário', () => {
  const legs = dias(estrada);
  assert.deepEqual(etapa(estrada, legs, 0, false), { de: 0, para: 1, die: 8, terrain: 'bosque', leg: 1 });
  assert.equal(etapa(estrada, legs, 3, false), null);
  assert.deepEqual(etapa(estrada, legs, 2, true), { de: 3, para: 1, die: 12, terrain: 'floresta', leg: 1 });
  assert.equal(etapa(estrada, legs, 0, true), null);
  assert.deepEqual([faltam(legs, 1, false), faltam(legs, 1, true)], [2, 1]);
  assert.deepEqual(posicao(estrada, legs, 2), { x: 600, y: 300 });
});

test('a votação fecha com mais da metade; quem saiu não conta; empate fica com o mestre', () => {
  const v = (u, p) => ({ u, p });
  assert.equal(apurar([v('a', 'x'), v('b', 'x')], ['a', 'b', 'c']).vence, 'x');
  assert.equal(apurar([v('a', 'x'), v('fora', 'x')], ['a', 'b', 'c']).vence, null);
  assert.equal(apurar([v('a', 'x'), v('b', 'y')], ['a', 'b']).empate, true);
  assert.equal(apurar([], []).empate, false);
});

test('o guia roda entre os heróis e pula quem não está conectado', () => {
  assert.equal(proximoGuia(['a', 'b', 'c'], 'a'), 'b');
  assert.equal(proximoGuia(['a', 'b', 'c'], 'c'), 'a');
  assert.equal(proximoGuia(['a', 'b', 'c'], 'a', (h) => h === 'c'), 'c');
  assert.equal(proximoGuia(['a', 'b'], 'b', () => false), 'a');
  assert.equal(proximoGuia([], 'a'), null);
});

test('sorteio: sempre três diferentes, do terreno, sem repetir e sem passar do tamanho da ameaça', () => {
  const livro = [...ENCONTROS, ...ACHADOS];
  assert.equal(new Set(livro.map((e) => e.id)).size, livro.length);
  for (const [grupo, [terrain]] of Object.entries(GRUPOS)) for (const tipo of ['perigo', 'descoberta']) for (const die of [6, 8, 10, 12, 20]) {
    let usados = [];
    for (let i = 0; i < 12; i++) {
      const tres = sortear({ tipo, terrain, die, usados, livro });
      assert.equal(new Set(tres.map((e) => e.id)).size, 3, `${grupo} ${tipo} d${die}`);
      assert.ok(tres.every((e) => e.tipo === tipo));
      if (tipo === 'perigo' && die <= 8) assert.ok(tres.every((e) => e.tam === 1));
      if (!i) assert.ok(!tres.some((e) => usados.includes(e.id)));
      usados = gastar(usados, tres[0].id, livro);
    }
  }
  const guardado = ENCONTROS.find((e) => e.tam === 3);
  assert.equal(sortear({ tipo: 'perigo', terrain: 'gelo', die: 6, guardados: [guardado.id], livro })[0].id, guardado.id, 'o guardado vem primeiro');
  const emCrise = sortear({ tipo: 'perigo', terrain: 'bosque', die: 12, crise: true, livro });
  assert.ok(emCrise.slice(0, 2).every((e) => e.tam < 3));
});

test('relógio, névoa e resumo', () => {
  assert.deepEqual([encher(9, 10, false), encher(10, 10, true), encher(13, 10, true), encher(16, 10, true)], [0, 1, 2, 3]);
  const open = abrir([], faixa(trecho(estrada.pts, 0, 1)));
  assert.ok(visivel(open, { x: 300, y: 300 }) && !visivel(open, { x: 700, y: 300 }));
  assert.deepEqual(abrir([[0, 0, 100]], [[10, 0, 20]]), [[0, 0, 100]]);
  const parte = cobrir([[500, 500, 300]], [500, 500, 90]);
  assert.ok(!visivel(parte, { x: 500, y: 500 }) && visivel(parte, { x: 500, y: 320 }));
  assert.equal(resumo([{ n: 1 }, { n: 2 }, { n: 3, look: true }]), 'Dois dias de estrada e um nos arredores.');
});

test('mapa antigo: o descoberto abre a névoa, os lugares viram pontos e o grupo fica onde estava', () => {
  const r = converter({ visited: ['0,0'], trail: ['0,1'], content: { '0,1': { type: 'assentamento' }, '4,4': { type: 'combate' }, pnovo: { type: 'local' } }, size: 100, rect: { x: 50, y: 0, width: 800 }, center: (k) => { const [i, j] = k.split(',').map(Number); return { x: 100 + j * 100, y: 50 + i * 100 }; } });
  assert.deepEqual(r.pos, { x: 300, y: 100 });
  assert.deepEqual(r.points, { '0,1': { x: 300, y: 100, shown: true }, '4,4': { x: 900, y: 900, shown: false } });
  assert.ok(visivel(r.open, { x: 100, y: 100 }) && !visivel(r.open, { x: 900, y: 900 }));
});

/** Cena, diário, relógio e dados de mentira. A tela é a do mestre. */
function mesa(t, { dados = [], conteudo = {}, explore = {} } = {}) {
  const muda = (obj, upd) => {
    for (const [path, v] of Object.entries(upd)) {
      const keys = path.split('.');
      const fim = keys.pop();
      const alvo = keys.reduce((o, k) => (o[k] ??= {}), obj);
      if (fim.startsWith('-=')) delete alvo[fim.slice(2)];
      else alvo[fim] = structuredClone(v);
    }
  };
  const doc = (id, flags) => ({ id, name: id, flags: { [MODULE_ID]: flags }, getFlag(_, k) { return this.flags[MODULE_ID][k]; }, async update(u) { muda(this, u); } });
  const cena = doc('mapa', { explore: { on: true, v: 2, t0: 0, open: [], paths: [structuredClone(estrada)], ...explore } });
  const diario = doc('diario', { mapScene: 'mapa', content: conteudo });
  const heroi = (id, dono) => ({ id, name: id, type: 'character', items: [], flags: {}, getFlag: () => null, testUserPermission: (u) => u.id === dono, system: { level: { value: 5 }, resources: { hp: { value: 40, max: 40 }, fp: { value: 3 }, ip: { value: 6, max: 6 } } }, async update(u) { muda(this, u); } });
  const herois = [heroi('Cain', 'u1'), heroi('Luna', 'u2')];
  const gm = { id: 'gm', isGM: true, active: true };
  const chat = [];
  globalThis.canvas = { scene: cena };
  globalThis.game = {
    user: gm, users: Object.assign([gm, { id: 'u1', active: true }, { id: 'u2', active: true }], { activeGM: gm, get(id) { return this.find((u) => u.id === id); } }),
    actors: Object.assign([...herois], { get(id) { return this.find((a) => a.id === id); } }), journal: [diario], tables: [], modules: new Map(), settings: { get: () => null },
    time: { worldTime: 0, async advance(n) { this.worldTime += n; } },
  };
  globalThis.foundry = { utils: { randomID: () => Math.random().toString(36).slice(2, 10) } };
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { info() {}, warn: assert.fail, error: assert.fail } };
  globalThis.ChatMessage = { create: async (m) => chat.push(m.content) };
  globalThis.Roll = class { async evaluate() { assert.ok(dados.length, 'rolagem a mais'); this.total = dados.shift(); return this; } async toMessage() {} };
  const x = Object.assign(Object.create(Explore), { heroes: () => herois, refresh() {}, purse: () => null, _fila: Promise.resolve(), _queue: Promise.resolve(), cena: null, openEvent: async (k) => { x.aberto = k; } });
  const pede = (op, v = null, u = 'gm') => x._recebe({ op, v, u });
  return { x, pede, herois, chat, cena, get t() { return x.state().trip; } };
}

test('jornada: voto, guia, dia calmo, perigo, consequência e chegada com diário', async (t) => {
  const outra = { ...structuredClone(estrada), id: 'vale', name: 'Pelo vale' };
  const m = mesa(t, { dados: [3, 7, 2], explore: { paths: [structuredClone(estrada), outra] } });
  await m.pede('chamar');
  assert.equal(m.t.stage, 'escolha');
  await m.pede('votar', 'mata', 'u1');
  await m.pede('votar', 'nenhum', 'u2');
  assert.equal(m.t.stage, 'escolha', 'caminho que não existe não vale');
  await m.pede('votar', 'mata', 'u2');
  assert.deepEqual([m.t.stage, m.t.path, m.t.guide, m.t.legs.length], ['dia', 'mata', 'Cain', 3]);
  await m.pede('rolar', null, 'u2');
  assert.equal(m.t.stage, 'dia', 'quem não é o guia não rola');
  await Promise.all([m.pede('rolar', null, 'u1'), m.pede('rolar', null, 'u1')]);
  assert.deepEqual([m.t.stage, m.t.n, m.t.leg], ['noite', 1, 1], 'dois cliques valem uma rolagem');
  assert.equal(game.time.worldTime, 11 * 3600);
  await m.pede('seguir', null, 'u1');
  assert.deepEqual([m.t.stage, m.t.guide, game.time.worldTime], ['dia', 'Luna', 24 * 3600]);
  await m.pede('rolar', null, 'u2');
  assert.deepEqual([m.t.stage, m.t.roll.kind], ['sorte', 'perigo']);
  assert.equal(JSON.stringify(m.cena.flags).includes('"tres"'), false, 'o sorteio não vai para a cena, que os jogadores leem');
  const [id] = m.x._cofre().tres;
  await m.pede('usar', id, 'u2');
  assert.equal(m.t.stage, 'sorte', 'só o mestre escolhe');
  await m.pede('usar', id);
  assert.equal(m.t.stage, 'cena');
  assert.deepEqual(m.x._cofre().usados, [id]);
  await m.pede('resultado', 'passou');
  await m.pede('concluir', '');
  assert.deepEqual([m.t.stage, m.t.days.length, m.t.days[1].kind], ['noite', 2, 'perigo']);
  await m.pede('seguir');
  await m.pede('rolar');
  assert.deepEqual([m.t.stage, m.t.found.name, m.t.days.length], ['chegada', 'Torre', 3]);
  assert.match(m.chat.at(-1), /CHEGADA · Torre.*Três dias de estrada/s);
  await m.pede('parar');
  assert.equal(m.t, null);
  assert.deepEqual(m.x.state().pos, { x: 800, y: 300 });
});

test('investigar gasta um dia, também rola e revela o que o mestre escondeu', async (t) => {
  const conteudo = { p1: { type: 'local', name: 'Moinho', sinal: 'Fumaça', x: 480, y: 420, shown: false, note: 'segredo' }, p2: { type: 'local', name: 'Longe', x: 1500, y: 800, shown: false } };
  const m = mesa(t, { dados: [3, 4], conteudo });
  await m.pede('chamar');
  assert.equal(m.t.stage, 'dia', 'um caminho só não precisa de voto');
  await m.pede('rolar');
  await m.x._publicar();
  assert.deepEqual([m.x.state().signs.map((s) => s.t), m.x.state().places.length], [['Fumaça'], 0]);
  assert.doesNotMatch(JSON.stringify(m.cena.flags), /Moinho|segredo|Longe/);
  await m.pede('investigar', null, 'u1');
  assert.deepEqual([m.t.stage, m.t.found.name, m.t.n, m.t.leg], ['achado', 'Moinho', 2, 1], 'o grupo não andou');
  assert.deepEqual(m.x.state().places.map((p) => p.name), ['Moinho']);
  assert.ok(visivel(m.x.state().open, { x: 480, y: 420 }));
  assert.equal(m.t.days.length, 2);
  assert.equal(Math.floor(game.time.worldTime / 86400), 1);
  await m.pede('visitar', null, 'u1');
  assert.equal(m.x.aberto, 'p1');
});

test('investigar onde nada foi escondido sugere três achados e não repete a escolha', async (t) => {
  const m = mesa(t, { dados: [3, 4] });
  await m.pede('chamar');
  await m.pede('rolar');
  await m.pede('investigar');
  assert.equal(m.t.stage, 'sugestao');
  const antes = m.x._cofre().tres;
  assert.ok(antes.every((id) => ACHADOS.some((a) => a.id === id)));
  await m.pede('outros');
  assert.ok(!m.x._cofre().tres.some((id) => antes.includes(id)));
  await m.pede('usar', '');
  await m.pede('concluir', '');
  assert.equal(m.t.stage, 'noite', 'um achado por investigação');
  assert.equal(m.t.days.length, 2);
});

test('teste em grupo: o líder decide; relógio soma por herói e falha quando todos tentaram', async (t) => {
  const m = mesa(t, { dados: [7] });
  await m.pede('chamar');
  await m.pede('rolar');
  await m.pede('usar', '');
  const v = (actor, papel, total, ok) => ({ id: m.t.scene.uid, actor, papel, total, ok, bond: 0 });
  await m.pede('liderar', 'Luna', 'u1');
  assert.equal(m.t.scene.lead, '', 'ninguém lidera com o herói dos outros');
  await m.pede('liderar', 'Cain', 'u1');
  await m.pede('teste', v('Luna', 'apoio', 12, true), 'u2');
  assert.equal(m.t.scene.res, '');
  await m.pede('teste', v('Cain', 'lider', 8, false), 'u1');
  assert.equal(m.t.scene.res, 'falhou');
  await m.x._trip(m.t, { scene: { ...m.t.scene, tam: 2, res: '', rolls: [] } });
  await m.pede('teste', v('Cain', 'relogio', 13, true));
  assert.deepEqual([m.t.scene.cheio, m.t.scene.res], [2, '']);
  await m.pede('teste', v('Cain', 'relogio', 16, true));
  assert.equal(m.t.scene.cheio, 3, 'usar Laço ou rolar de novo troca o resultado, não soma outra vez');
  await m.pede('teste', v('Cain', 'relogio', 13, true));
  assert.equal(m.t.scene.cheio, 2);
  await m.pede('teste', v('Luna', 'relogio', 5, false));
  assert.deepEqual([m.t.scene.cheio, m.t.scene.res], [2, 'falhou']);
});

test('meia-volta retorna pela mesma estrada e o descanso passa a vez ao próximo guia', async (t) => {
  const m = mesa(t, { dados: [3, 3] });
  await m.pede('chamar');
  await m.pede('voltar');
  assert.equal(m.t.back, false, 'não há para onde voltar na partida');
  await m.pede('rolar');
  await m.x.rest(canvas.scene);
  assert.deepEqual([m.t.stage, m.t.guide, game.time.worldTime], ['dia', 'Luna', 24 * 3600]);
  await m.pede('voltar');
  await m.pede('rolar');
  assert.deepEqual([m.t.stage, m.t.found.name], ['chegada', 'Raska']);
});

test('grupo parado no meio do caminho pode seguir ou voltar dali', async (t) => {
  assert.deepEqual(saidas(estrada, null, 70).map((r) => [r.key, r.falta]), [['mata', 3]]);
  assert.deepEqual(saidas(estrada, { x: 800, y: 300 }, 70).map((r) => [r.key, r.back, r.falta]), [['mata', true, 3]]);
  assert.deepEqual(saidas(estrada, { x: 1200, y: 300 }, 70), []);
  assert.deepEqual(saidas(estrada, { x: 400, y: 300 }, 70, 3).map((r) => [r.key, r.falta]), [['mata', 1], ['mata:volta', 1]], 'a montaria não pula o ponto de partida');
  const m = mesa(t, { dados: [3, 3, 3] });
  await m.pede('chamar');
  await m.pede('rolar');
  await m.pede('parar');
  assert.deepEqual(m.x.state().pos, { x: 400, y: 300 });
  await m.pede('chamar');
  assert.equal(m.t.stage, 'escolha');
  await m.pede('partir', 'mata');
  assert.deepEqual([m.t.leg, game.time.worldTime], [1, 24 * 3600], 'depois de um dia de estrada, sai na manhã seguinte');
  await m.pede('rolar');
  assert.deepEqual([m.t.stage, m.t.leg], ['noite', 2]);
  await m.pede('parar');
  await m.pede('chamar');
  await m.pede('partir', 'mata:volta');
  await m.pede('rolar');
  assert.deepEqual([m.t.stage, m.t.back, m.t.leg], ['noite', true, 1]);
});

test('descanso com o acampamento aberto passa ao próximo guia', async (t) => {
  const m = mesa(t, { dados: [3] });
  await m.pede('chamar');
  await m.pede('rolar');
  canvas.scene = { id: 'acampamento', getFlag: () => null };
  await m.x.rest(m.cena);
  assert.deepEqual([m.x.state(m.cena).trip.stage, m.x.state(m.cena).trip.guide], ['dia', 'Luna']);
});

test('no último dia, quem tem Cartografia ainda pode refazer a rolagem antes da chegada', async (t) => {
  const curto = { ...structuredClone(estrada), pts: estrada.pts.slice(0, 2) };
  const m = mesa(t, { dados: [3, 4], explore: { paths: [curto] } });
  let mapa = [{ key: 'map' }];
  m.herois[1].getFlag = () => mapa;
  m.herois[1].setFlag = async (_s, _k, v) => { mapa = v; };
  await m.pede('chamar');
  await m.pede('rolar');
  assert.equal(m.t.stage, 'noite');
  await m.pede('investigar');
  assert.equal(m.t.stage, 'noite', 'no destino não há arredores a investigar');
  await m.pede('carto', 'Luna', 'u2');
  assert.deepEqual([m.t.stage, m.t.days.length, mapa.length], ['chegada', 1, 0]);
});
