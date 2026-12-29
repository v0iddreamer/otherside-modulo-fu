// Mesa simulada para conferir a HUD: um Foundry mínimo com 4 a 6 heróis e criaturas.
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const root = resolve(__dirname, '../..');
const ART = process.env.ART; // pasta com artes de exemplo, fora do módulo
const sheets = require('../../module.json').styles;
const html = `<!doctype html><meta charset="utf-8"><style>button{height:32px;overflow:hidden}body{margin:0;background:#948e82}</style>${sheets.map((s) => `<link rel="stylesheet" href="/${s}">`).join('')}`;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.css': 'text/css', '.mjs': 'text/javascript', '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2' };

exports.open = async () => {
  const srv = createServer(async (req, res) => {
    const url = req.url.split('?')[0].replace(/^\/modules\/[\w-]+/, '');
    if (url === '/') return res.setHeader('Content-Type', 'text/html'), res.end(html);
    try {
      const path = url.startsWith('/art/') ? resolve(ART, url.slice(5)) : resolve(root, '.' + url);
      res.setHeader('Content-Type', MIME[extname(path)] || 'application/octet-stream');
      res.end(await readFile(path));
    } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch();
  return { br, url: `http://127.0.0.1:${srv.address().port}`, close: async () => { await br.close(); srv.close(); } };
};

/** Abre uma página no papel pedido: mestre, jogador ou transmissao. */
exports.table = async ({ br, url }, { role = 'mestre', heroes = 4, foes = 'chefe', width = 1920, height = 1080, sidebar = 0, style = 'pinceladas', texture = 'seca', variant = '', palette = 'tinta', art = !!ART } = {}) => {
  const page = await br.newPage({ viewport: { width, height } });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => ['warning', 'error'].includes(m.type()) && !/404|enquadramento/.test(m.text()) && page.errors.push(m.text().slice(0, 300)));
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.evaluate(async ({ role, heroes, foes, sidebar, style, texture, variant, palette, art }) => {
    const img = (f) => (art ? `/art/${f}` : '/styles/portrait.svg');
    window.config = { enabled: true, sfxVolume: 0, chatCombat: false, lequeStyle: style, lequeTexture: texture, lequePixel: variant, lequeOlhar: variant, lequeColagem: variant, lequeConstelacao: variant, lequeTerror: variant, lequePalette: palette, lequeColors: ['#2f3cf2', '#ff2f9e', '#5ef0ff'], exploreOn: true, streamUser: 'cam', heroColors: true };
    window.CONFIG = { statusEffects: [] };
    const hooks = {};
    window.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once() {}, callAll: (n, ...a) => hooks[n]?.forEach((f) => f(...a)), call: (n, ...a) => hooks[n]?.forEach((f) => f(...a)) };
    window.foundry = { utils: { deepClone: (v) => structuredClone(v), getProperty: (o, p) => p.split('.').reduce((x, k) => x?.[k], o), randomID: () => 'sessao' }, applications: { api: { DialogV2: { confirm: async () => true } } } };
    window.notes = [];
    const note = (t) => window.notes.push(t);
    window.ui = { sidebar: {}, notifications: { warn: note, info: note, error: note } };
    window.sent = [];
    document.body.insertAdjacentHTML('beforeend', `<div id="sidebar" style="position:fixed;right:0;top:0;width:${role === 'transmissao' ? 0 : sidebar}px;height:100%;background:#222"></div>`);
    const it = (type, name, o = {}) => ({ id: name, name, type, img: o.img ?? '/styles/portrait.svg', system: { cost: o.mp ? { amount: o.mp, resource: 'mp' } : o.ip ? { amount: o.ip, resource: 'ip' } : null, ipCost: { value: o.ip ?? 0 }, targeting: { rule: o.rule ?? 'single', max: o.max ?? 1 }, description: o.desc ?? 'Texto da ficha com a regra completa desta opção, para ler com calma ao passar o mouse.', damageType: { value: o.dmg }, rollInfo: { damage: { type: { value: o.dmg }, hasDamage: { value: !!o.dmg } } }, attributes: { primary: { value: 'ins' }, secondary: { value: 'wlp' } } } });
    const spells = [it('spell', 'Fulgur', { mp: 10, rule: 'multiple', max: 3, dmg: 'bolt' }), it('spell', 'Ignis', { mp: 10, rule: 'multiple', max: 3, dmg: 'fire' }), it('spell', 'Glacies', { mp: 10, rule: 'multiple', max: 3, dmg: 'ice' }), it('spell', 'Mortalha', { mp: 40 })];
    window.manySpells = Array.from({ length: 12 }, (_, i) => it('spell', `Magia de nome comprido ${i + 1}`, { mp: 5 + i, dmg: 'fire' }));
    const H = [['Cain', 'cain.webp', 72, 80, 34, 50], ['Sorreio', 'sorreio.webp', 30, 62, 60, 60], ['Luna', 'luna.webp', 55, 58, 22, 40], ['Sussubean', 'sussu.webp', 40, 44, 30, 30], ['Lourenço de Albris', 'cain.webp', 20, 60, 10, 40], ['Maria', 'luna.webp', 0, 50, 30, 45], ['João', 'sussu.webp', 44, 50, 30, 45]].slice(0, heroes);
    const F = { chefe: [['Abominação Ancestral', 'major', 212, 330, 3]], grupo: [['Guardião de Latão', 'champion', 96, 150, 0], ['Gárgula', 'elite', 38, 100, 0], ['Diabrete de Ferro', 'soldier', 36, 40, 0]], muitos: Array.from({ length: 8 }, (_, i) => [`Goblin ${i + 1}`, i ? 'soldier' : 'elite', i === 7 ? 0 : 30, 40, 0]) }[foes];
    const flags = {};
    const actor = (a) => ({
      uuid: 'Actor.' + a.id, items: [], statuses: new Set(), effects: [], hasPlayerOwner: a.type === 'character', itemTypes: { basic: [], weapon: [], spell: [], skill: [], consumable: [], classFeature: [] },
      getFlag: (_, k) => (flags[a.id] ??= {})[k] ?? null, setFlag: async (_, k, v) => { (flags[a.id] ??= {})[k] = v; Hooks.callAll('updateActor', a, { flags: { 'otherside-modulo-fu': { [k]: v } } }); }, unsetFlag: async (_, k) => { delete flags[a.id]?.[k]; },
      testUserPermission: (u) => u.isGM || u.character?.id === a.id, sheet: { render: () => note('ficha') }, ...a,
    });
    const cs = [
      ...H.map(([name, f, hp, hm, mp, mm], i) => actor({ id: 'h' + i, name, type: 'character', isOwner: role === 'mestre' || (role === 'jogador' && !i), img: img(f), system: { level: { value: 12 }, resources: { hp: { value: hp, max: hm }, mp: { value: mp, max: mm }, ip: { value: 6, max: 6 }, fp: { value: 3 } } } })),
      ...F.map(([name, tier, hp, hm, fp], i) => actor({ id: 'f' + i, name, type: 'npc', isOwner: role === 'mestre', img: img('abominacao.png'), system: { level: { value: 15 }, rank: { value: ['elite', 'champion'].includes(tier) ? tier : 'soldier' }, villain: { value: tier === 'major' ? 'major' : '' }, resources: { hp: { value: hp, max: hm }, mp: { value: 40, max: 60 }, ip: { value: 0, max: 0 }, fp: { value: fp } } } })),
    ].map((a) => ({ id: 'c' + a.id, actor: a, name: a.name, totalTurns: a.name.startsWith('Guardião') ? 2 : 1, faction: a.type === 'character' ? 'friendly' : 'hostile', tokenId: a.type === 'npc' ? 't' + a.id : null, token: a.type === 'npc' ? { id: 't' + a.id, name: a.name } : null }));
    cs[0].actor.itemTypes.spell = spells;
    cs[0].actor.itemTypes.basic = [it('basic', 'Cajado', { dmg: 'physical' }), it('basic', 'Adaga de aço', { dmg: 'physical' })];
    cs[0].actor.itemTypes.consumable = [it('consumable', 'Remédio', { ip: 3 }), it('consumable', 'Elixir', { ip: 3 }), it('consumable', 'Tônico', { ip: 2 })];
    const f0 = cs.find((c) => c.actor.type === 'npc').actor;
    f0.itemTypes.basic = [it('basic', 'Maré de tentáculos', { dmg: 'physical' })];
    f0.itemTypes.spell = [it('spell', 'Olhar do abismo', { mp: 10, rule: 'multiple', max: 5, dmg: 'dark' })];
    cs[1].actor.statuses = new Set(['shaken']);
    CONFIG.statusEffects.push({ id: 'shaken', name: 'Abalado' });
    cs.get = (id) => cs.find((c) => c.id === id);
    const user = { id: role === 'transmissao' ? 'cam' : role, name: role, isGM: role === 'mestre', active: true, targets: new Set(), character: role === 'jogador' ? cs[0].actor : null };
    const combat = { id: 'test', round: 2, started: true, combatants: cs, isTurnStarted: false, combatant: null, turnsLeft: Object.fromEntries(cs.map((c) => [c.id, c.id === 'ch3' ? 0 : 1])), countTurnsLeft() { return this.turnsLeft; }, system: { currentTurn: 'friendly' },
      startTurn: async (c) => { combat.combatant = c; combat.isTurnStarted = true; Stage.refresh(); }, endTurn: async () => { combat.combatant = null; combat.isTurnStarted = false; Stage.refresh(); }, nextRound: async () => { combat.round++; Stage.refresh(); } };
    const actors = cs.map((c) => c.actor);
    actors.get = (id) => actors.find((a) => a.id === id);
    const users = [user];
    users.activeGM = user.isGM ? user : { id: 'gm' };
    users.get = (id) => users.find((u) => u.id === id);
    window.game = { combat, combats: { get: () => null }, actors, user, users, scenes: Object.assign([], { get: () => null }), socket: { on: (_, f) => (window.receive = f), emit: (_, m) => window.sent.push(m) }, modules: new Map(), time: { worldTime: 0 },
      settings: { get: (_, k) => config[k], set: async (_, k, v) => { config[k] = v; window.changed?.(k); }, register() {} } };
    window.fromUuidSync = (id) => actors.find((a) => a.uuid === id);
    window.ChatMessage = { create: async (m) => note(m.content), getSpeaker: () => ({}) };
    const boxes = { chefe: [[90, 400, 700, 480]], grupo: [[560, 480, 330, 330], [280, 560, 250, 250], [90, 620, 190, 190]], muitos: [] }[foes];
    const place = new Map(cs.filter((c) => c.token).map((c, i) => [c.tokenId, boxes[i]]));
    const fit = innerWidth / 1920;
    window.canvas = { ready: true, scene: null, stage: { worldTransform: { apply: (p) => p } }, tokens: { placeables: [], controlled: [], get: (id) => { const b = place.get(id); return b && { id, visible: true, bounds: { x: b[0] * fit, y: b[1] * fit + (innerHeight - innerWidth * 9 / 16), width: b[2] * fit, height: b[3] * fit } }; } }, animatePan() {} };
    if (art && foes !== 'muitos') {
      const src = foes === 'chefe' ? ['abominacao.png'] : ['guardian_golem.png', 'gargoyle.png', 'iron_imp.png'];
      document.body.insertAdjacentHTML('afterbegin', `<div id="cena"><img src="/art/campo.jpg" style="position:fixed;inset:0;width:100%;height:100%;object-fit:cover">${src.map((s, i) => { const b = [...place.values()][i]; return `<img src="/art/${s}" style="position:fixed;object-fit:contain;image-rendering:pixelated;left:${b[0] * fit}px;top:${b[1] * fit + (innerHeight - innerWidth * 9 / 16)}px;width:${b[2] * fit}px;height:${b[3] * fit}px${foes === 'chefe' ? ';scale:-1 1' : ''}">`; }).join('')}</div>`);
    }
    const { Stage } = await import('/scripts/stage.mjs');
    const { Shell } = await import('/scripts/features/shell/shell.mjs');
    const { Results } = await import('/scripts/features/shell/results.mjs');
    window.mesa = { Stage, Shell, Results, cs, combat, flags };
    /** Um ataque que chegou ao chat, com o resultado em cada alvo. */
    window.golpe = (from, item, targets, extra = {}) => {
      const m = { getFlag: (_, k) => (k === 'Check' ? { actorUuid: 'Actor.' + from, result: 15, additionalData: { targets: targets.map(([id, result]) => ({ uuid: 'Actor.' + id, result })) }, ...extra } : k === 'Item' ? 'Item.x' : null) };
      const old = window.fromUuidSync;
      window.fromUuidSync = (id) => (id === 'Item.x' ? { name: item, type: 'spell', parent: actors.get(from) } : old(id));
      Hooks.callAll('createChatMessage', m);
      window.fromUuidSync = old;
    };
    window.dano = (id, n) => {
      const a = actors.get(id);
      Hooks.callAll('preUpdateActor', a);
      a.system.resources.hp.value = Math.max(0, a.system.resources.hp.value - n);
      Hooks.callAll('updateActor', a, { system: { resources: { hp: {} } } });
    };
    Stage.init();
    Stage.render();
    Shell.render();
  }, { role, heroes, foes, sidebar, style, texture, variant, palette, art });
  await page.waitForTimeout(350);
  return page;
};

/**
 * Abre o mapa da viagem com o módulo de verdade: cena, diário do mestre e gravação simulados.
 * st: estado inicial por cima do padrão (dois caminhos, três coisas escondidas). mesa.vj guarda a cena e o diário.
 */
exports.explore = (page, st = {}) => page.evaluate(async (st) => {
  const { Explore } = await import('/scripts/explore.mjs');
  const ID = 'otherside-modulo-fu';
  game.combat = null;
  document.querySelector('#cena')?.remove();
  document.body.style.background = '#222';
  let n = 0;
  foundry.utils.randomID = () => `id${++n}`;
  // update do Foundry: chave com pontos, "-=" apaga, objeto junta, lista troca
  const junta = (alvo, v) => { for (const [k, x] of Object.entries(v)) { if (x && typeof x === 'object' && !Array.isArray(x) && alvo[k] && typeof alvo[k] === 'object' && !Array.isArray(alvo[k])) junta(alvo[k], x); else alvo[k] = structuredClone(x); } };
  const grava = (doc, hook) => async (upd) => {
    const mudou = {};
    for (const [path, v] of Object.entries(upd)) {
      const ks = path.split('.');
      const last = ks.pop();
      let o = doc; let m = mudou;
      for (const k of ks) { o = o[k] ??= {}; m = m[k] ??= {}; }
      m[last] = v;
      if (last.startsWith('-=')) delete o[last.slice(2)];
      else junta(o, { [last]: v });
    }
    Hooks.callAll(hook, doc, structuredClone(mudou));
    return doc;
  };
  const doc = (o, hook) => { const d = { ...o, getFlag: (_, k) => d.flags[ID]?.[k] ?? null }; d.update = grava(d, hook); d.setFlag = (_, k, v) => d.update({ [`flags.${ID}.${k}`]: v }); d.unsetFlag = async (_, k) => { delete d.flags[ID][k]; }; return d; };
  const dia = (die, terrain) => ({ die, terrain, cap: false });
  const flag = {
    on: true, v: 2, t0: 0, mapa: '/art/mapa.jpg', open: [[555, 642, 165], [1288, 158, 145]], pos: { x: 555, y: 642 },
    log: [{ d: 1, p: 0, txt: 'O grupo saiu de Raska' }],
    paths: [
      { id: 'mata', name: 'Pela mata', from: 'Raska', fromK: '', to: 'Torre de Albris', toK: 'torre', pts: [{ x: 555, y: 642 }, { x: 660, y: 540 }, { x: 790, y: 408, d: dia(12, 'floresta') }, { x: 1000, y: 270 }, { x: 1204, y: 170, d: dia(12, 'floresta') }] },
      { id: 'vale', name: 'Pelo vale', from: 'Raska', fromK: '', to: 'Torre de Albris', toK: 'torre', pts: [{ x: 555, y: 642 }, { x: 724, y: 667, d: dia(8, 'campo') }, { x: 895, y: 573, d: dia(8, 'campo') }, { x: 990, y: 440, d: dia(10, 'colina') }, { x: 1110, y: 340 }, { x: 1204, y: 170, d: dia(10, 'colina') }] },
    ],
    places: [], signs: [], trip: null, ...st.flag,
  };
  const content = {
    torre: { type: 'assentamento', name: 'Torre de Albris', ref: '', actors: [], note: '', level: 2, x: 1204, y: 170, shown: true, npcs: [] },
    brisa: { type: 'assentamento', name: 'Vila de Brisa', ref: '', actors: [], note: 'A vila esconde a irmã do vilão.', level: 1, x: 880, y: 520, shown: false, sinal: 'Fumaça ao sul', dica: 'Doze casas, uma fumaça só. Ninguém fecha a porta por aqui.', npcs: [] },
    pedra: { type: 'pista', name: 'Pedra riscada', ref: '', actors: [], note: '', x: 1105, y: 480, shown: false, sinal: '', dica: 'Uma seta aponta para o lado errado.' },
    ...st.content,
  };
  canvas.scene = doc({ id: 'mapa', name: 'Vale de Raska', flags: { [ID]: { explore: flag } } }, 'updateScene');
  const lista = (a) => Object.assign(a, { get: (id) => a.find((x) => x.id === id) ?? null });
  game.scenes = lista([canvas.scene, ...(st.cenas ?? []).map(([id, name, mapa]) => doc({ id, name, flags: { [ID]: { explore: { on: true, v: 2, mapa } } } }, 'updateScene'))]);
  game.journal = lista(game.user.isGM ? [doc({ id: 'diario', name: 'Diário', flags: { [ID]: { mapScene: 'mapa', content } } }, 'updateJournalEntry')] : []);
  if (game.user.isGM) game.users.activeGM = game.user;
  else { for (const [k, c] of Object.entries(content)) if (c.shown) flag.places.push({ k, x: c.x, y: c.y, name: c.name, type: c.type }); else if (c.sinal) flag.signs.push({ k, x: c.x, y: c.y, t: c.sinal }); }
  game.tables ??= [];
  game.packs ??= new Map();
  game.time.advance = async (s) => { game.time.worldTime += s; Hooks.callAll('updateWorldTime'); };
  const outros = game.actors.filter((a) => a.type === 'character' && a !== game.user.character);
  outros.slice(0, game.user.character ? 3 : 4).forEach((c, i) => game.users.push({ id: `u${i + 1}`, active: true, isGM: false, character: c }));
  // dados na ordem pedida em mesa.dados; sem pedido, 3
  mesa.dados = [];
  foundry.dice = { Roll: class { async evaluate() { this.total = mesa.dados.shift() ?? 3; return this; } async toMessage() {} } };
  Explore.init(document.querySelector('#osc-root'));
  mesa.Explore = Explore;
  mesa.vj = { cena: canvas.scene, diario: game.journal[0] };
  mesa.Stage.refresh();
  Hooks.callAll('canvasReady');
  await new Promise((r) => setTimeout(r, 60));
}, st);

/** Abre a cena de descanso. */
exports.rest = (page, st = {}) => page.evaluate(async (st) => {
  const { Interlude } = await import('/scripts/features/interlude/interlude.mjs');
  game.combat = null;
  document.querySelector('#cena')?.remove();
  document.body.style.background = 'url(/art/acampamento.jpg) center/cover fixed';
  window.changed = () => Interlude.refresh();
  config.interlude = { on: true, place: 'ermos', session: 's', picks: {}, ...st };
  const training = { h0: ['double', 'sleep'], h1: ['massage'], h2: ['forge', 'dream'] };
  for (const [id, list] of Object.entries(training)) (mesa.flags[id] ??= {}).campTraining = list;
  game.actors.forEach((a) => (a.system.bonds = a.id === 'h0' ? [{ name: 'Luna', admInf: '', loyMis: 'loyalty', affHat: 'affection' }, { name: 'Raska', admInf: 'admiration', loyMis: '', affHat: '' }] : []));
  Interlude.init(document.querySelector('#osc-root'));
  mesa.Interlude = Interlude;
  mesa.Stage.refresh();
}, st);

/** Põe a jornada numa etapa pronta. extra: por cima do que a etapa traz. Precisa de explore antes. */
exports.etapa = (page, etapa, extra = {}) => page.evaluate(async ({ etapa, extra }) => {
  const roll = { id: '', die: 0, base: 0, total: 0, kind: '', by: '', carto: false, notes: [] };
  const scene = { uid: '', id: '', title: '', text: '', tam: 0, tipo: '', attrs: [], nd: 10, cheio: 0, lead: '', rolls: [], ideas: [], res: '', grim: [] };
  const base = { id: 'j', stage: 'escolha', path: '', back: false, leg: 0, legs: [], mult: 1, n: 0, look: 0, guide: '', votes: [], roll, scene, found: { k: '', name: '', text: '', tipo: '' }, talk: '', days: [] };
  const on = { path: 'mata', guide: 'h0', legs: [{ i: 2, die: 12, terrain: 'floresta' }, { i: 4, die: 12, terrain: 'floresta' }] };
  const um = { ...on, leg: 1, n: 1 };
  const ponte = { ...scene, uid: 'c', id: 'ponte', tipo: 'perigo', tam: 1, title: 'A ponte podre', text: 'As cordas estalam uma a uma. Do outro lado, a trilha continua.', attrs: ['dex', 'ins'] };
  const days = [{ n: 1, look: false, kind: 'calmo', title: 'Floresta', text: 'O grupo seguiu sem parar.' }, { n: 2, look: true, kind: 'arredores', title: 'Arredores', text: 'O grupo encontrou Vila de Brisa.' }, { n: 3, look: false, kind: 'perigo', title: 'A ponte podre', text: 'Custou caro, mas passou.' }];
  const oito = { ...roll, id: 'r', die: 12, base: 12, total: 8, kind: 'perigo', by: 'Cain' };
  const trip = {
    escolha: { votes: [{ u: 'u1', p: 'mata' }, { u: 'u2', p: 'vale' }] },
    dia: on,
    sorte: { ...um, stage: 'sorte', roll: oito },
    cena: { ...um, stage: 'cena', scene: { ...ponte, lead: 'h1', rolls: [{ actor: 'h2', papel: 'apoio', total: 12, ok: true, bond: 1 }] } },
    relogio: { ...um, stage: 'cena', scene: { ...ponte, uid: 'r', tam: 2, cheio: 2, title: 'Névoa que chama nomes', rolls: [{ actor: 'h2', papel: 'relogio', total: 13, ok: true, bond: 0 }] } },
    noite: { ...um, stage: 'noite', roll: { ...oito, total: 3, kind: '' }, days: days.slice(0, 1) },
    conversa: { ...um, stage: 'noite', talk: 'Cain pergunta a Luna qual foi a última vez que dormiu sem medo.', days: days.slice(0, 1) },
    achado: { ...um, stage: 'achado', n: 2, found: { k: 'brisa', name: 'Vila de Brisa', text: 'Doze casas, uma fumaça só. Ninguém fecha a porta por aqui.', tipo: 'assentamento' }, days: days.slice(0, 2) },
    chegada: { ...on, stage: 'chegada', leg: 2, n: 3, found: { k: 'torre', name: 'Torre de Albris', text: '', tipo: 'assentamento' }, days },
  }[etapa];
  const open = [[555, 642, 165], [1288, 158, 145], ...(['escolha', 'dia'].includes(etapa) ? [] : [[610, 590, 92], [660, 540, 92], [725, 470, 92], [790, 408, 110]])];
  await mesa.vj.cena.update({ 'flags.otherside-modulo-fu.explore.open': open, 'flags.otherside-modulo-fu.explore.trip': { ...base, stage: etapa, ...trip, ...extra } });
  if (etapa === 'sorte' && game.user.isGM) await mesa.Explore._sortear(mesa.Explore.state().trip);
  await new Promise((r) => setTimeout(r, 60));
}, { etapa, extra });
/** Um lugar aberto no mapa: a vila, com moradores. */
exports.event = (page) => page.evaluate(async () => {
  const { Explore } = mesa;
  const npcs = [{ id: 'n1', name: 'Anselmo', role: 'Ferreiro', attitude: 'amigavel', trait: 'Fala alto', known: true }, { id: 'n2', name: 'Irmã Tessa', role: 'Curandeira', attitude: 'neutra', trait: 'Esconde um segredo', known: false }];
  await Explore.openEvent('torre', { type: 'assentamento', name: 'Vila de Raska', level: 2, npcs, note: 'O prefeito mente sobre a mina.' });
});

/** Masmorra por cenas, na terceira sala. */
exports.dungeon = (page) => page.evaluate(async () => {
  const { Dungeons } = await import('/scripts/features/dungeons/dungeon.mjs');
  const rooms = [['passagem', 'Portão de ferro'], ['obstaculo', 'Ponte partida'], ['armadilha', 'Salão dos espelhos'], ['tesouro', 'Cofre'], ['foco', 'O coração']].map(([k, title], i) => ({ id: 'r' + i, kind: k, title, text: 'O ar pesa e cada passo ecoa duas vezes.', gm: i === 2 ? 'O terceiro espelho é falso.' : '', revealed: i <= 2, done: i < 2 }));
  const dg = { style: 'cenas', name: 'Ruínas de Albris', theme: 'Ruína antiga', rooms, cur: 2, clocks: [{ name: 'O teto cede', size: 6, filled: 2 }], focus: { kind: 'Emoção', text: 'A saudade de quem ficou.' } };
  const ct = { type: 'masmorra', name: dg.name, dg };
  mesa.Explore.content = (k) => (k ? ct : {});
  await mesa.vj.cena.update({ 'flags.otherside-modulo-fu.explore.dg': Dungeons.pub(dg, 'torre', dg.name) });
  mesa.Explore.refresh();
});

/** Teste pedido a todos. */
exports.check = (page) => page.evaluate(async () => {
  const { GroupCheck } = await import('/scripts/group-check.mjs');
  GroupCheck._apply({ id: 't1', primary: 'dex', secondary: 'ins', difficulty: 10, label: 'Escapar do Pisotear', actors: ['h0', 'h1', 'h2', 'h3'], done: ['h1'] });
});

/** Diálogos do Foundry simulados: a marcação do DialogV2 e o CSS de base que costuma vazar para dentro. */
exports.dialogs = (page) => page.evaluate(() => {
  document.head.insertAdjacentHTML('afterbegin', '<style>@layer f{.application{position:fixed;z-index:100;display:flex;flex-direction:column;background:#222;color:#ddd;font:14px sans-serif}.application button{height:32px;width:100%}.application select{height:32px;width:100%}.application label{line-height:32px;flex:1}.application input[type=checkbox]{appearance:none}h3,h4{border-bottom:2px solid red}}</style>');
  const wait = (o) => new Promise((done) => {
    const el = document.createElement('dialog');
    el.className = `application dialog ${(o.classes ?? []).join(' ')}`;
    el.open = true;
    el.style.margin = 0;
    const buttons = o.buttons ?? (o.ok ? [{ action: 'ok', ...o.ok }] : [{ action: 'yes', label: 'Sim', callback: () => true }, { action: 'no', label: 'Não', callback: () => false }]);
    el.innerHTML = `<header class="window-header"><h1 class="window-title">${o.window.title}</h1><button type="button" class="header-control">✕</button></header><section class="window-content"><form class="dialog-form standard-form"><div class="dialog-content standard-form">${o.content}</div><footer class="form-footer">${buttons.map((b) => `<button type="submit" data-action="${b.action}">${b.label}</button>`).join('')}</footer></form></section>`;
    document.body.append(el);
    const app = { element: el, close() { el.remove(); done(null); }, setPosition(p) { for (const k of ['width', 'left', 'top']) if (p[k] !== undefined) el.style[k] = `${p[k]}px`; } };
    el.querySelector('form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const b = buttons.find((x) => x.action === ev.submitter.dataset.action);
      const value = b.callback ? b.callback(ev, ev.submitter) : b.action;
      el.remove();
      done(value);
    });
    el.querySelector('.header-control').onclick = () => app.close();
    o.render?.({ target: app }, app);
  });
  Object.assign(foundry.applications.api, { DialogV2: { wait, confirm: wait, prompt: wait } });
  foundry.applications.ux = { FormDataExtended: class { constructor(form) { this.object = Object.fromEntries([...form.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value])); } } };
  foundry.utils.getRoute = (s) => `/${s.replace('modules/otherside-modulo-fu/', '')}`;
  Hooks.off = () => {};
  game.users.activeGM = game.user;
});

/** Forja no Foundry simulado: guarda as fichas criadas em window.fichas. */
exports.forja = (page) => page.evaluate(async () => {
  config.forja = true;
  window.fichas = [];
  window.fromUuid = async () => { throw Error('sem compêndio'); };
  game.folders = [{ type: 'Actor', name: 'OtherSide · Forja', id: 'pasta' }];
  CONFIG.Actor = { documentClass: { create: async (dados) => {
    const s = dados.system, x = s.rank.value === 'soldier' ? 1 : s.rank.replacedSoldiers || 2;
    const a = { ...structuredClone(dados), id: 'nova' + fichas.length, uuid: 'Actor.nova' + fichas.length, getFlag: (_, k) => dados.flags['otherside-modulo-fu']?.[k] ?? null, testUserPermission: () => true, sheet: { render() {} } };
    a.system.resources.hp.max = (s.attributes.mig.base * 5 + s.level.value * 2 + s.resources.hp.bonus) * x;
    a.system.resources.mp.max = (s.attributes.wlp.base * 5 + s.level.value + s.resources.mp.bonus) * (s.rank.value === 'champion' ? 2 : 1);
    fichas.push(a);
    game.actors.push(a);
    return a;
  } } };
  const { Explore } = await import('/scripts/explore.mjs');
  Explore.heroes = () => game.actors.filter((a) => a.type === 'character');
  Explore._startCombat = async (ct) => { window.started = ct; };
  mesa.forja = (await import('/scripts/features/forge/ui.mjs')).openForge;
  mesa.roster = (await import('/scripts/features/forge/roster.mjs')).openRoster;
});

/** Cena de conversa: a mesa sem combate e, se vier um estado, a conversa já aberta. */
exports.talk = (page, st = null) => page.evaluate(async (st) => {
  const { Conversa } = await import('/scripts/features/conversa/conversa.mjs');
  game.combat = null;
  document.querySelector('#cena')?.remove();
  config.conversa = st ? { on: true, id: 'c1', lugar: 'Arredores de Raska', fundo: '/art/campo.jpg', alvo: '', frase: '', npcs: [], ...st } : {};
  // o mundo tem olhares marcados na ficha, como na mesa do Luan
  const eyes = { h0: [0.44, 0.33, 0.08], h1: [0.55, 0.22, 0.14], h2: [0.5, 0.31, 0.12], h3: [0.49, 0.31, 0.12] };
  for (const [id, [x, y, h]] of Object.entries(eyes)) (mesa.flags[id] ??= {}).olhar = { x, y, h };
  // diário do mestre, onde moram as falas prontas
  window.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0 } };
  game.journal = [];
  window.JournalEntry = { create: async ({ ownership, flags }) => {
    const own = flags['otherside-modulo-fu'];
    const doc = { ownership, getFlag: (_, k) => own[k], setFlag: async (_, k, v) => { own[k] = v; } };
    game.journal.push(doc);
    return doc;
  } };
  Conversa.init(document.querySelector('#osc-root'));
  mesa.Conversa = Conversa;
  window.changed = () => Conversa.changed();
  mesa.Stage.refresh();
}, st);
