import { MODULE_ID, esc, setting } from '../../util.mjs';
import { DMG_TYPES_PT } from '../../fu.mjs';
import { forge, attrs, spells, npcSpells, statusOptions } from './rules.mjs';

const mapValues = (obj, fn) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fn(v)]));
const val = (value) => ({ value });
const base = (value) => ({ base: value });
const bonus = (value) => ({ bonus: value });
const attributes = (hit) => {
  const [a, b] = hit.split(' ');
  return { primary: val(a), secondary: val(b) };
};
export function actorData(d) {
  const m = forge(d);
  if (m.errors.length) throw Error(m.errors.join(' '));
  const name = d.name?.trim();
  if (!name) throw Error('Dê um nome à criatura.');
  const system = {
    level: val(d.level),
    species: val(d.species),
    role: val(d.method === 'quick' ? d.role : 'custom'),
    traits: val(d.traits),
    rank: { value: d.rank, replacedSoldiers: m.n },
    villain: val(d.villain || ''),
    resources: {
      hp: { value: m.maxHP, bonus: m.hp },
      mp: { value: m.maxMP, bonus: m.mp },
      fp: val({ minor: 5, major: 10, supreme: 15 }[d.villain] ?? 0),
    },
    attributes: Object.fromEntries(attrs.map((k, i) => [k, base(m.a[i])])),
    useEquipment: val(d.method === 'base' && (d.species === 'humanoid' || d.skills.includes('equipment'))),
    derived: { def: bonus(m.df), mdef: bonus(m.mf), init: bonus(m.initBonus) },
    affinities: mapValues(m.aff, base),
    immunities: Object.fromEntries(m.immune.map((k) => [k, base(true)])),
    bonuses: {
      accuracy: { accuracyCheck: m.acc, magicCheck: m.mag },
      damage: { melee: m.damage, ranged: m.damage, spell: m.damage },
    },
  };
  const items = m.attacks.map((a, attackSlot) => ({
    type: 'basic',
    name: a.name,
    flags: { [MODULE_ID]: { multi: a.multi, attackSlot } },
    system: {
      attributes: attributes(a.hit),
      accuracy: val(0),
      hasDamage: true,
      damage: val(a.damage),
      damageType: val(a.type),
      defense: a.defense,
      type: val(a.range),
      description: (a.multi > 1 ? '<p>Multi (2)</p>' : '') + (a.reminder ? '<p>' + esc(a.reminder) + '</p>' : ''),
    },
  }));
  if (d.skills.includes('collapse'))
    items.push({
      type: 'rule',
      name: 'Colapso',
      system: { hasClock: val(true), progress: { enabled: true, name: 'Colapso', current: 0, max: 6 } },
    });
  if (d.clock?.trim())
    items.push({
      type: 'rule',
      name: d.clock.trim(),
      system: {
        hasClock: val(true),
        progress: { enabled: true, name: d.clock.trim(), current: 0, max: Number(d.segments) },
      },
    });
  const notes = [...m.notes, d.routine, d.manual, ...m.sources].filter(Boolean);
  items.push({
    type: 'rule',
    name: 'Forja · Rotina e efeitos',
    system: { description: notes.map((t) => '<p>' + esc(t) + '</p>').join('') },
  });
  return {
    type: 'npc',
    name,
    ...(d.img ? {img:d.img} : {}),
    ...(d.tokenImg||d.img ? {prototypeToken:{texture:{src:d.tokenImg||d.img}}} : {}),
    system,
    items,
    flags: { [MODULE_ID]: { ...(d.cutinArt?{cutinArt:d.cutinArt}:{}), forge: { draft: d, notes: m.notes } } },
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

export function spellDetail(key,d) {
  if (key==='Drain Spirit') return 'Drena PM e recupera metade dos PM perdidos pelo alvo.';
  if (key==='Omega') return 'Perda de PV conforme o nível do alvo.';
  if (!npcSpells.includes(key)) return ({Umbra:'Trevas',Lux:'Luz',Ignis:'Fogo',Glacies:'Gelo',Terra:'Terra',Fulgur:'Raio',Ventus:'Ar'})[key]??'';
  const type=DMG_TYPES_PT[d.spellDamage ?? d.damage];
  if (key==='Sopro Amaldiçoado') return type+' · '+statusOptions('mage')[d.curseStatus??'weak']+' ao acertar. Confira a condição no alvo.';
  if (key==='Sopro') return type;
  return type+' · Recupere manualmente em '+(key==='Roubo de Vida'?'PV':'PM')+' metade dos PV que o alvo perdeu.';
}

export async function spellItem(key,d) {
  const npc=npcSpells.includes(key);
  const pack=npc?'game-master':'skills';
  const spell=await fromUuid('Compendium.projectfu.'+pack+'.Item.'+spells[key]);
  if (spell?.type !== 'spell') throw Error('Feitiço indisponível no ProjectFU · '+key);
  const item=spell.toObject();
  delete item._id;
  item.name=key;
  if (item.system.isOffensive?.value) item.system.rollInfo.attributes=attributes('ins wlp');
  if (npc) {
    const damage=item.system.rollInfo.damage;
    damage.type.value=d.spellDamage??d.damage;
    item.system.description='<p>RA + '+Number(damage.value)+' · '+esc(spellDetail(key,d))+'</p>';
    if(key==='Sopro Amaldiçoado') item.system.effects.entries=[d.curseStatus??'weak'];
  }
  return item;
}

export async function saveCreature(d, source, showSheet = true) {
  if (!game.user.isGM) throw Error('Somente o mestre pode criar adversários.');
  const m = source ? adapt(source, d.level, d.name) : forge(d);
  const data = source ? m.data : actorData(d);
  if (!source) for (const key of m.magic) data.items.push(await spellItem(key,d));
  if (!source && data.system.useEquipment.value && !game.settings.get('projectfu', 'npcEquipment'))
    throw Error('Ative equipamento de NPC no ProjectFU antes de usar este perfil do Livro Básico.');
  const ActorClass = CONFIG.Actor.documentClass;
  const verify = (a) => {
    if (!source && m.magic.length) {
      const saved=Array.from(a.items).filter(i=>i.type==='spell');
      for (const key of m.magic)
        if (!saved.some(i=>i.name===key)) throw Error('Feitiço ausente na ficha · '+key);
    }
    const s = a.system;
    if (
      !source &&
      (attrs.some((k, i) => s.attributes[k].base !== m.a[i]) ||
        Object.entries(m.aff).some(([k, v]) => s.affinities[k].base !== v) ||
        m.immune.some((k) => !s.immunities[k].base))
    )
      throw Error('Atributos ou afinidades divergiram da prévia.');
    if (s.resources.hp.max !== (source ? m.hp : m.maxHP) || s.resources.mp.max !== (source ? m.mp : m.maxMP))
      throw Error('PV ou PM divergiram. Confira o original e os efeitos ativos.');
    if (
      !source &&
      (s.bonuses.accuracy.accuracyCheck !== m.acc ||
        s.bonuses.accuracy.magicCheck !== m.mag ||
        ['melee', 'ranged', 'spell'].some((k) => s.bonuses.damage[k] !== m.damage))
    )
      throw Error('Bônus divergiram da prévia.');
    if (
      !source &&
      (s.derived.init.value !== m.init || s.derived.def.value !== m.a[0] + m.df || s.derived.mdef.value !== m.a[1] + m.mf)
    )
      throw Error('Iniciativa ou defesas divergiram da prévia.');
  };
  const temporary = structuredClone(data);
  for (const item of temporary.items ?? []) item._id ??= foundry.utils.randomID();
  verify(new ActorClass(temporary));
  const folder =
    game.folders.find((f) => f.type === 'Actor' && f.name === 'OtherSide · Forja') ??
    (await CONFIG.Folder.documentClass.create({ type: 'Actor', name: 'OtherSide · Forja' }));
  const actor = await ActorClass.create({ ...data, folder: folder.id });
  if (!actor) throw Error('O Foundry não criou a ficha.');
  try {
    verify(actor);
  } catch (err) {
    ui.notifications.warn('Ficha salva para revisão · ' + err.message + ' Não foi incluída no encontro nem no sorteio.');
    actor.sheet.render(true);
    return null;
  }
  try {
    if (!source && d.publish) {
      const pools = foundry.utils.deepClone(setting('encounterPools') ?? {});
      for (const k of [d.place, d.theme ? 'tema-' + d.theme : null].filter(Boolean)) {
        const pool = (pools[k] ??= { off: [], add: [] });
        pool.add = [...new Set([...(pool.add ?? []), actor.uuid])];
      }
      await game.settings.set(MODULE_ID, 'encounterPools', pools);
    }
  } catch (err) {
    ui.notifications.warn('Ficha válida e salva. Falha ao incluir nas listas de sorteio · ' + err.message);
  }
  if (showSheet) actor.sheet.render(true);
  return actor;
}
