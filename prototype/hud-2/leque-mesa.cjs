// Mesa simulada para conferir o layout Leque: um Foundry mínimo com 4 a 6 heróis e criaturas.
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
exports.table = async ({ br, url }, { role = 'mestre', heroes = 4, foes = 'chefe', width = 1920, height = 1080, sidebar = 0, layout = 'leque', style = 'pinceladas', texture = 'seca', variant = '', palette = 'tinta', art = !!ART } = {}) => {
  const page = await br.newPage({ viewport: { width, height } });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => ['warning', 'error'].includes(m.type()) && !/404|enquadramento/.test(m.text()) && page.errors.push(m.text().slice(0, 300)));
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.evaluate(async ({ role, heroes, foes, sidebar, layout, style, texture, variant, palette, art }) => {
    const img = (f) => (art ? `/art/${f}` : '/styles/portrait.svg');
    window.config = { enabled: true, hud2Theme: 'arcade', sfxVolume: 0, chatCombat: false, bigText: true, tableLayout: layout, lequeStyle: style, lequeTexture: texture, lequePixel: variant, lequeOlhar: variant, lequeColagem: variant, lequeConstelacao: variant, lequePalette: palette, lequeColors: ['#2f3cf2', '#ff2f9e', '#5ef0ff'], exploreOn: true, streamUser: 'cam', heroColors: true };
    window.CONFIG = { statusEffects: [] };
    const hooks = {};
    window.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once() {}, callAll: (n, ...a) => hooks[n]?.forEach((f) => f(...a)), call: (n, ...a) => hooks[n]?.forEach((f) => f(...a)) };
    window.foundry = { utils: { deepClone: structuredClone, getProperty: (o, p) => p.split('.').reduce((x, k) => x?.[k], o), randomID: () => 'sessao' }, applications: { api: { DialogV2: { confirm: async () => true } } } };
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
  }, { role, heroes, foes, sidebar, layout, style, texture, variant, palette, art });
  await page.waitForTimeout(350);
  return page;
};

/** Troca a cena para o mapa de região, sem PIXI: só as peças da interface. */
exports.explore = (page) => page.evaluate(async () => {
  const { Explore } = await import('/scripts/explore.mjs');
  game.combat = null;
  document.querySelector('#cena')?.remove();
  document.body.style.background = 'url(/art/mapa.jpg) center/cover fixed';
  const flag = { on: true, log: [{ d: 1, p: 0, txt: 'O grupo saiu de Raska.' }, { d: 2, p: 1, txt: 'Descoberta: um marco antigo.' }], terrain: { '5,5': 'campo', '4,5': 'floresta', '6,5': 'montanha', '5,4': 'agua' }, trail: ['5,5'], content: {} };
  canvas.scene = { id: 'mapa', name: 'Vale de Raska', getFlag: () => flag, setFlag: async (_, _k, v) => { Object.assign(flag, v); Explore.refresh(); } };
  canvas.grid = { isHexagonal: true, size: 100, getCenterPoint: ({ i, j }) => ({ x: j * 100 + (i % 2) * 50, y: i * 87 }), getAdjacentOffsets: ({ i, j }) => [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]].map(([a, b]) => ({ i: i + a, j: j + b })) };
  Object.assign(Explore, { _redrawLayer() {}, _inside: () => true, partyHex: () => '5,5', partyToken: () => ({ actor: null }), heroes: () => game.actors.filter((a) => a.type === 'character'), _voters: () => [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }], save: async (p) => { Object.assign(flag, p); Explore.refresh(); } });
  game.users.push({ id: 'u1', active: true, character: game.actors[0] }, { id: 'u2', active: true, character: game.actors[2] });
  Explore.votes = new Map([['u1', '5,6'], ['u2', '5,6']]);
  Explore.root = document.createElement('div');
  Explore.root.className = 'osc-exp';
  document.querySelector('#osc-root').append(Explore.root);
  Explore.root.addEventListener('click', (ev) => Explore._onClick(ev));
  Explore._registerShell();
  window.mesa.Explore = Explore;
  Explore.refresh();
  mesa.Stage.refresh();
});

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

/** Evento aberto no mapa: perigo, descoberta ou assentamento. */
exports.event = (page, kind) => page.evaluate(async (kind) => {
  const { Explore } = mesa;
  const npcs = [{ id: 'n1', name: 'Anselmo', role: 'Ferreiro', attitude: 'amigavel', trait: 'Fala alto', known: true }, { id: 'n2', name: 'Irmã Tessa', role: 'Curandeira', attitude: 'neutra', trait: 'Esconde um segredo', known: false }];
  const ct = kind === 'assentamento' ? { type: kind, name: 'Vila de Raska', level: 2, npcs, note: 'O prefeito mente sobre a mina.' } : null;
  await Explore.openEvent('5,5', ct, { die: 8, total: kind === 'perigo' ? 7 : 1, kind: ct ? null : kind, grimoire: [] });
}, kind);

/** Masmorra por cenas, na terceira sala. */
exports.dungeon = (page) => page.evaluate(async () => {
  const { Dungeons } = await import('/scripts/features/dungeons/dungeon.mjs');
  const rooms = [['passagem', 'Portão de ferro'], ['obstaculo', 'Ponte partida'], ['armadilha', 'Salão dos espelhos'], ['tesouro', 'Cofre'], ['foco', 'O coração']].map(([k, title], i) => ({ id: 'r' + i, kind: k, title, text: 'O ar pesa e cada passo ecoa duas vezes.', gm: i === 2 ? 'O terceiro espelho é falso.' : '', revealed: i <= 2, done: i < 2 }));
  const dg = { style: 'cenas', name: 'Ruínas de Albris', theme: 'Ruína antiga', rooms, cur: 2, clocks: [{ name: 'O teto cede', size: 6, filled: 2 }], focus: { kind: 'Emoção', text: 'A saudade de quem ficou.' } };
  const ct = { type: 'masmorra', name: dg.name, dg };
  mesa.Explore.content = () => ct;
  await mesa.Explore.save({ dg: Dungeons.pub(dg, '5,5', dg.name) });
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
