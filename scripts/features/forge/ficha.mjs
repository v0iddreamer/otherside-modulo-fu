/**
 * Da montagem para o Foundry: transforma a ficha em números de montagem.mjs em um NPC do ProjectFU,
 * salva e confere se o sistema chegou aos mesmos números. Também adapta o nível de NPCs que já existem.
 */
import { MODULE_ID, esc, setting } from '../../util.mjs';
import { TIPOS, CONDICOES, automatico } from './pecas.mjs';

const mapValues = (obj, fn) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fn(v)]));
const val = (value) => ({ value });
const base = (value) => ({ base: value });
const p = (text) => `<p>${esc(text)}</p>`;
const DADO = { DES: 'dex', AST: 'ins', VIG: 'mig', VON: 'wlp' };
const dados = (teste) => {
  const [a, b] = teste.split(' + ');
  return { primary: val(DADO[a]), secondary: val(DADO[b]) };
};
const VILAO = { menor: 'minor', maior: 'major', supremo: 'supreme' };

/** Feitiços nos compêndios do ProjectFU: a ficha usa o item do sistema, com alvo, custo e cura que ele já calcula. */
const COMPENDIO = {
  aura: 'jd9jMsj2PNq99M64', bastiao: 'W2jMFJBOausmpSOY', adivinha: 'AAsEhxIBxlig3hRk', vortex: 'uw114Kvtwea82d2X', curar: 'uQd6aE423mPv12Vc',
  ventus: 'czRvhEWniKUB6B1K', ignis: 'smvo8sxjGdaHFgtl', fulgur: 'aFLirnrD8OYJOz5O', iceberg: 'sB647bIQ23qlvgGg', parar: 'MWL6NbfZjFkcQ4oC',
  lux: 'c73bNM930l9ZUJZh', dissipar: '6QG5ZZgRs4xnxlVl', mortalhaEl: 'eJMcolfWWUBU4oWA', drain: '300SqWOqTrc7Qb3L', boulder: '7i3Zat2ctLyi1z8l',
  reforcar: 'ZxDpmAqbYQqDULxd', omega: 'XJM910rLM6sj55Uf', enfurecer: 'tUIUOqw8U9flVYFn', barreira: 'pGDJPfT1bc2vErY9', glacies: 'yiIuMcjHsK0ch1Fh',
  terra: 'VtuW7j5FAIWw56gi', thunderbolt: 'jZRTJfKbjPzSvKV4', flare: 'WLzrT6tVslNHrQZA', despertar: 'NfVMYKMJ8Qp1DHJL', espelho: 'mPwO3kzv6N1P1kiD',
  umbra: 'q0iHNjkDnWaQJgZN', purificar: 'YIxwINZ4z4p04H8n',
};
const COMPENDIO_MESTRE = {
  maldicao: 'rEWv1yWQHse3soqn', devasta: '32sA6nb1MVPzP8lc', envenenar: 'PYXh4QmqJDiA2tqy', concha: 'zf8HeDLrqXVMhGt4', enfraquecer: 'AUIhgG59yCsNnaT4',
  lamber: 'Up14pnEa8pWzGkDD', mana: 'Jr3T9bVRZdWMmAIw', soproAm: 'e5IBMtSXDyfWo0kb', vida: 'MEp2lJPOwnmHvDwk', brado: 'sJc4OnOFGBTiQEzs',
  ultra: 'S291phTQNL0qbGYa', furia: 'dSlyecqTxIXXSa1l', sopro: 'SSfB2SP3DVfwslhv', acelerar: 'w93PJbDwQ2WvkXvK', condArea: '1JaRWZz48d1dtVN0',
};
export const origem = (id) =>
  COMPENDIO[id] ? `Compendium.projectfu.skills.Item.${COMPENDIO[id]}` : `Compendium.projectfu.game-master.Item.${COMPENDIO_MESTRE[id]}`;

const frase = (t) => t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.');
const marca = (extra = {}) => ({ [MODULE_ID]: { forja: true, ...extra } });

/** O dano do compêndio é o do livro sem o bônus de nível, que vai em bonuses.damage.spell. */
export async function feitico(m, g) {
  const fonte = await fromUuid(origem(m.id)).catch(() => null);
  if (fonte?.type !== 'spell') {
    // compêndio fora do ar: o feitiço continua na lista do combate, com custo e texto, sem rolar sozinho
    const [custo] = m.mp.split(' ');
    return {
      type: 'miscAbility',
      name: m.nome,
      flags: marca({ feitico: m.id }),
      system: { description: p(frase(m.ef)), cost: { resource: 'mp', amount: custo, perTarget: m.mp.includes('×') }, targeting: { rule: 'special', max: 0 } },
    };
  }
  const item = fonte.toObject();
  delete item._id;
  item.name = m.nome;
  item.flags = { ...item.flags, ...marca({ feitico: m.id }) };
  const s = item.system;
  s.description = p((m.regra === m.nome ? '' : m.regra + '. ') + frase(m.ef));
  if (m.ofensivo) {
    s.isOffensive = val(true);
    s.rollInfo.attributes = dados(g.magiaTeste);
  }
  // roubos e sopros vêm sem tipo; os demais já têm o tipo certo
  const dano = s.rollInfo?.damage;
  if (dano?.hasDamage?.value) dano.type = val(m.el);
  if (m.id === 'enfraquecer') s.effects.entries = [`pfu-weaken-${m.el}`];
  else if (m.conds.length) s.effects.entries = [...m.conds, ...(s.effects.entries ?? []).filter((k) => !CONDICOES[k])];
  return item;
}

const ALVO_UNICO = ['aconselhar', 'inspirar', 'duo', 'estrategia', 'hipnose'];
const RELOGIO = { ruina: 6, contagem: 6, pegue: 8 };
const relogio = (nome, max) => ({ hasClock: val(true), progress: { enabled: true, name: nome, current: 0, max } });

/** Rotina em passos que o combate sabe seguir (rotina.mjs). */
function passos(g) {
  const acha = (texto) => {
    const [, nome, se] = texto.match(/^(.*?)(?: \((.*)\))?$/);
    if (nome === 'Guarda') return { cat: 'guard' };
    const cat = g.ataques.some((a) => a.nome === nome) ? 'attack' : g.magias.some((m) => m.nome === nome) ? 'spells' : 'skills';
    return { cat, name: nome, ...(se && { se: se === 'sem PM' ? 'semPM' : se === 'em Crise' ? 'crise' : 'aliadoCrise' }) };
  };
  return { passos: g.rotina.map(acha), inicio: g.inicioRodada ? acha(g.inicioRodada) : null, fim: g.fimRodada ? acha(g.fimRodada) : null };
}

/** O que as automações leem durante o combate (receita.mjs). Todas as chaves sempre presentes: regravar a ficha não deixa sobra. */
function receitaDe(g) {
  const { dados: c, ataques: [n, f] } = g;
  return {
    funcao: g.funcao, nivel: g.nivel, pecas: g.pecas, chefe: g.chefe?.id ?? '', desvantagem: g.desvantagem?.id ?? '',
    cond: n.cond ?? '', contra: n.contra ?? '', tira: { ip: n.tira?.ip ?? 0, mp: n.tira?.mp ?? 0 }, impede: f?.impede ?? '',
    cond4: c.cond4, cond5: c.cond5, el: c.el, par: c.par, post: c.post, fraco: c.fraco, forte: c.forte, massivo: c.massivo, defesa: 12 + Math.floor(g.nivel / 20),
  };
}

export const textoAtaque = (a) => [a.multi > 1 && `Multi (${a.multi}): até ${a.multi} alvos`, ...a.efeito].filter(Boolean).map(frase).join(' ');

/** Texto de cada regra que o mestre lê no próprio painel durante o combate. */
export function lembretes(g) {
  const linha = (z) => `${z.nome}: ${z.ef}${automatico(z.id) ? '' : ' (Você aplica.)'}`;
  return [
    ...(g.chefe ? [linha(g.chefe)] : []),
    ...(g.desvantagem ? [linha(g.desvantagem)] : []),
    ...g.regras.map(linha),
    ...g.ataques.filter((a) => a.efeito.length).map((a) => `${a.nome}: ${a.efeito.join('; ')}.`),
  ];
}

export function actorData(g, extra = {}) {
  const a = g.atributos;
  const danoNivel = g.dados.ex;
  const hp = g.pv / g.x - 5 * a.VIG - 2 * g.nivel;
  const mp = g.pm / (g.patente === 'champion' ? 2 : 1) - 5 * a.VON - g.nivel;
  const system = {
    level: val(g.nivel),
    species: val(g.especie),
    role: val(g.funcao),
    traits: val(g.tracos.join(', ')),
    rank: { value: g.patente, replacedSoldiers: g.x },
    villain: val(VILAO[g.villain] ?? ''),
    resources: { hp: { value: g.pv, bonus: hp }, mp: { value: g.pm, bonus: mp }, fp: val(g.ultima) },
    attributes: Object.fromEntries(Object.entries(DADO).map(([nome, k]) => [k, base(a[nome])])),
    useEquipment: val(false),
    derived: { def: { bonus: g.def[0] }, mdef: { bonus: g.def[1] }, init: { bonus: 0 } },
    affinities: mapValues(TIPOS, () => base(0)),
    immunities: mapValues(CONDICOES, () => base(false)),
    bonuses: { accuracy: { accuracyCheck: g.prec, magicCheck: g.mag }, damage: { melee: danoNivel, ranged: danoNivel, spell: danoNivel } },
  };
  for (const [k, v] of Object.entries(g.af)) system.affinities[k] = base(v);
  for (const k of g.imC) system.immunities[k] = base(true);
  const items = g.ataques.map((x, attackSlot) => ({
    type: 'basic',
    name: x.nome,
    flags: marca({ multi: x.multi, attackSlot }),
    system: {
      attributes: dados(x.hit),
      accuracy: val(0),
      hasDamage: true,
      damage: val(x.dano - danoNivel),
      damageType: val(x.el),
      defense: x.def === 'DEF M.' ? 'mdef' : 'def',
      type: val(x.longe ? 'ranged' : 'melee'),
      // aparece na linha do ataque, na ficha e no chat do ProjectFU
      quality: val(x.multi > 1 ? `Multi (${x.multi})` : ''),
      description: p(textoAtaque(x)),
      ...(x.drena && { traits: ['absorb-half'] }),
      // no ataque normal quem aplica a condição é a automação; no forte, o botão do resultado
      ...(attackSlot && x.cond && { effects: { entries: [x.cond] } }),
    },
  }));
  for (const x of g.acoes)
    items.push({
      type: 'miscAbility',
      name: x.nome,
      flags: marca(),
      system: {
        description: p(x.ef),
        cost: { resource: 'mp', amount: x.mp ? String(x.mp) : '', perTarget: false },
        targeting: ALVO_UNICO.includes(x.id) ? { rule: 'single', max: 1 } : { rule: 'self', max: 0 },
      },
    });
  for (const x of g.regras)
    items.push({ type: 'rule', name: x.nome, flags: marca(), system: { description: p(x.ef), ...(x.id === 'colapso' && relogio(x.nome, 6)) } });
  if (g.chefe) {
    const { id, nome, ef } = g.chefe;
    // as que gastam um turno entram em Habilidade; Carga e Reforços têm botão próprio no combate (powers.mjs)
    const turno = (g.inicioRodada === nome || g.fimRodada === nome) && !['catastrofe', 'convoca'].includes(id);
    items.push({
      type: turno ? 'miscAbility' : 'rule',
      name: nome,
      flags: marca({ relogio: RELOGIO[id] ? id : '' }),
      system: { description: p(ef), ...(turno && { targeting: { rule: 'self', max: 0 } }), ...(RELOGIO[id] && relogio(nome, RELOGIO[id])) },
    });
  }
  if (g.desvantagem) items.push({ type: 'rule', name: g.desvantagem.nome, flags: marca(), system: { description: p(g.desvantagem.ef) } });
  const linhas = [`Rotina: ${g.rotina.join(', ')}.`, g.inicioRodada && `${g.inicioRodada} usa o primeiro turno da rodada.`, g.fimRodada && `${g.fimRodada} usa o último turno da rodada.`].filter(Boolean);
  items.push({ type: 'rule', name: 'Forja · Rotina', flags: marca(), system: { description: linhas.map(p).join('') } });
  const { img, tokenImg, cutinArt, pedido, lugar } = extra;
  return {
    type: 'npc',
    name: g.nome,
    ...(img && { img }),
    ...((tokenImg || img) && { prototypeToken: { name: g.nome, texture: { src: tokenImg || img } } }),
    system,
    items,
    flags: { [MODULE_ID]: { ...(cutinArt && { cutinArt }), forge: { receita: receitaDe(g), ...passos(g), notes: lembretes(g), pedido: JSON.stringify(pedido ?? null), lugar: lugar ?? '' } } },
  };
}

// Bestiário pp. 80–81. Somente a adaptação numérica, nunca a progressão por função.
export function adapt(actor, level, name) {
  const data = actor.toObject(),
    s = data.system,
    old = s.level.value;
  if (
    data.type !== 'npc' ||
    !['soldier', 'elite', 'champion'].includes(s.rank.value) ||
    !Number.isInteger(level) ||
    level < 5 ||
    level > 60
  )
    throw Error('Escolha um NPC de batalha e um nível de 5 a 60.');
  const checks = Math.floor(level / 10) - Math.floor(old / 10),
    damage = 5 * (Math.floor(level / 20) - Math.floor(old / 20));
  const n = s.rank.value === 'champion' ? s.rank.replacedSoldiers : s.rank.value === 'elite' ? 2 : 1;
  if (n < 1 || n > 6 || !Number.isInteger(n)) throw Error('Confira a patente do original.');
  s.level.value = level;
  s.role = { value: 'custom' };
  const bonuses = (s.bonuses ??= {});
  for (const [key, fields, delta] of [
    ['accuracy', ['accuracyCheck', 'magicCheck'], checks],
    ['damage', ['melee', 'ranged', 'spell'], damage],
  ]) {
    const group = (bonuses[key] ??= {});
    for (const field of fields) group[field] = (group[field] ?? 0) + delta;
  }
  const hp = actor.system.resources.hp.max + 2 * (level - old) * n,
    mp = actor.system.resources.mp.max + (level - old) * (s.rank.value === 'champion' ? 2 : 1);
  if (!(hp > 0 && mp >= 0)) throw Error('Confira PV e PM da adaptação.');
  s.resources.hp.value = hp;
  s.resources.mp.value = mp;
  for (const key of ['_id', 'ownership', 'folder', '_stats', 'sort']) delete data[key];
  data.name = name.trim() || actor.name;
  data.prototypeToken = { ...data.prototypeToken, name: data.name, actorLink: false };
  data.flags = {
    ...data.flags,
    [MODULE_ID]: {
      ...data.flags?.[MODULE_ID],
      forge: {
        ...data.flags?.[MODULE_ID]?.forge,
        source: actor.uuid,
        adapted:true,
        notes: [...(data.flags?.[MODULE_ID]?.forge?.notes ?? []),'Adaptação de nível ' + old + ' → ' + level + ' · revisar habilidades e efeitos especiais.'],
      },
    },
  };
  return { data, hp, mp, checks, damage };
}

function confere(a, g) {
  const s = a.system;
  const difere = [
    s.resources.hp.max !== g.pv && 'PV',
    s.resources.mp.max !== g.pm && 'PM',
    s.derived.init.value !== g.ini && 'Iniciativa',
    s.derived.def.value !== g.atributos.DES + g.def[0] && 'Defesa',
    s.derived.mdef.value !== g.atributos.AST + g.def[1] && 'Defesa Mágica',
    Object.entries(DADO).some(([nome, k]) => s.attributes[k].base !== g.atributos[nome]) && 'atributos',
    Object.entries(g.af).some(([k, v]) => s.affinities[k].base !== v) && 'afinidades',
    g.imC.some((k) => !s.immunities[k].base) && 'imunidades',
  ].filter(Boolean);
  if (difere.length) throw Error(`O sistema chegou a outro valor em ${difere.join(', ')}.`);
}
const PASTA = 'OtherSide · Forja';
async function pasta() {
  return game.folders.find((f) => f.type === 'Actor' && f.name === PASTA) ?? (await CONFIG.Folder.documentClass.create({ type: 'Actor', name: PASTA }));
}
const mestre = () => {
  if (!game.user.isGM) throw Error('Somente o mestre pode criar adversários.');
};
/** Lugares onde a criatura pode ser sorteada em viagem. */
async function sortear(actor, lugar) {
  const pools = foundry.utils.deepClone(setting('encounterPools') ?? {});
  let mudou = false;
  for (const pool of Object.values(pools))
    if (pool.add?.includes(actor.uuid)) {
      pool.add = pool.add.filter((u) => u !== actor.uuid);
      mudou = true;
    }
  if (lugar) {
    const pool = (pools[lugar] ??= { off: [], add: [] });
    pool.add = [...(pool.add ?? []), actor.uuid];
    mudou = true;
  }
  if (mudou) await game.settings.set(MODULE_ID, 'encounterPools', pools);
}

/**
 * Quando a função ou o nível de uma ficha muda, o ProjectFU regrava sozinho atributos e bônus, sem avisar quando terminou.
 * Troca os dois antes e espera essa gravação passar, para os nossos números ficarem por último.
 */
async function trocarFuncao(actor, { role, level }) {
  if (actor.system.role.value === role.value && actor.system.level.value === level.value) return;
  const passou = new Promise((resolve) => {
    const fim = () => {
      clearTimeout(limite);
      Hooks.off('updateActor', id);
      resolve();
    };
    const id = Hooks.on('updateActor', (a, changed) => a.id === actor.id && changed.system?.bonuses && fim());
    const limite = setTimeout(fim, 1500);
  });
  await actor.update({ system: { role, level } });
  await passou;
}

/** Salva a criatura e devolve o ator. Com alvo, regrava aquela ficha: o que o mestre pôs nela à mão continua. */
export async function saveCreature(g, extra = {}, alvo = null) {
  mestre();
  const data = actorData(g, extra);
  const feiticos = await Promise.all(g.magias.map((m) => feitico(m, g)));
  if (feiticos.some((i) => i.type !== 'spell')) ui.notifications.warn('Não achei os feitiços no compêndio do ProjectFU. Eles entraram só com custo e texto: role pela ficha.');
  data.items.push(...feiticos);
  let actor = alvo;
  if (alvo) {
    const { items, type: _tipo, ...resto } = data;
    await trocarFuncao(alvo, resto.system);
    const antigos = Array.from(alvo.items).filter((i) => i.flags?.[MODULE_ID]?.forja).map((i) => i.id);
    await alvo.createEmbeddedDocuments('Item', items);
    if (antigos.length) await alvo.deleteEmbeddedDocuments('Item', antigos);
    await alvo.update(resto);
  } else {
    actor = await CONFIG.Actor.documentClass.create({ ...data, folder: (await pasta()).id });
    if (!actor) throw Error('O Foundry não criou a ficha.');
  }
  try {
    confere(actor, g);
  } catch (err) {
    // salva mesmo assim: um módulo que mexe em NPCs pode mudar um número, e o mestre está com pressa
    ui.notifications.warn(`${actor.name} foi salva, mas confira a ficha. ${err.message}`);
  }
  try {
    await sortear(actor, extra.lugar);
  } catch (err) {
    ui.notifications.warn(`${actor.name} foi salva, mas não entrou na lista de sorteio: ${err.message}`);
  }
  return actor;
}

/** Cópia de um NPC qualquer em outro nível. */
export async function saveAdapted(source, level, name) {
  mestre();
  const m = adapt(source, level, name);
  const actor = await CONFIG.Actor.documentClass.create({ ...m.data, folder: (await pasta()).id });
  if (!actor) throw Error('O Foundry não criou a ficha.');
  if (actor.system.resources.hp.max !== m.hp || actor.system.resources.mp.max !== m.mp)
    ui.notifications.warn(`${actor.name} foi salva, mas confira PV e PM: o original tem efeitos que mudam esses números.`);
  return actor;
}
