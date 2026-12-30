/**
 * Respostas a um golpe que já está na tela: dons psíquicos, infusões, Contra-ataque, Fogo Cruzado, Imbatível e as outras. Cada uma aparece no painel
 * de resultado só para quem pode usá-la, só quando a regra deixa, e some depois de usada.
 */
import { MODULE_ID, esc, num, streamUserId } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { members, outOfFight, turnKey } from '../../state/combat.mjs';
import { inCrisis } from '../../rules/table.mjs';
import { checkOf, damageDone, dealsDamage } from '../combat/hits.mjs';
import { actorAt, friendly, judged, rewrite } from '../combat/protect.mjs';
import { basicAction, costOf, damageTypeOf } from '../../fu.mjs';
import { COND, DMG, ask, clockOf, dataOf, featuresOf, foesOf, has, have, levelOf, load, partyOf, plain, post } from './base.mjs';
import { act, categoryOf, rangeOf, tell, weaponsFor, withRoll } from './extra.mjs';
import { breakWeapon, breaksNow } from './mastery.mjs';
import { giftAmount, giftCost, giftNamed, isFocus, lifeTargets, shieldOf, useGift } from './esper.mjs';

const own = (msg) => msg?.flags?.[MODULE_ID] ?? {};
const used = (msg, key) => (own(msg).reacted ?? []).includes(key);
const targetsOf = (check) => check?.additionalData?.targets ?? [];

/** Heróis em cena que este usuário controla. O mestre só responde por quem está sem jogador conectado. */
function mine(down = false) {
  const camera = streamUserId();
  const played = (a) => game.users.some((u) => u.active && !u.isGM && u.id !== camera && a.testUserPermission(u, 'OWNER'));
  const answers = (a) => (everyone ? played(a) : a.isOwner && !(game.user.isGM && played(a)));
  return members(game.combat).filter((c) => (down || !outOfFight(c)) && c.actor.type === 'character' && answers(c.actor)).map((c) => c.actor);
}
let everyone = false; // só enquanto `awaited` pergunta pelos jogadores

/* ------------------------------------------------------------------ o que oferecer */

/** Quem o Escudo Psíquico tira deste golpe. Vazio: não muda nada, então nem aparece. */
export function shielded(check, esper, hurt = new Map()) {
  const kind = check.additionalData?.targetedDefense ?? (check.type === 'accuracy' ? 'def' : 'mdef');
  if (!['accuracy', 'magic'].includes(check.type) || check.critical || check.fumble || !['def', 'mdef'].includes(kind)) return [];
  if (num(check.result) >= shieldOf(esper)) return [];
  const covered = new Set((has(esper, 'psychic-field', 'campo psíquico|psychic field') ? partyOf(esper) : [esper]).map((a) => a.uuid));
  return targetsOf(check).filter((t) => t.result === 'hit' && covered.has(t.uuid) && !hurt.has(t.uuid));
}

const effectOn = (actor, fuid) => Array.from(actor?.effects ?? []).find((e) => !e.disabled && e.system?.fuid === fuid) ?? null;
/** Uma vez por cena: fica anotado na ficha com o combate de agora. */
const spentOnce = (actor, key) => actor.flags?.[MODULE_ID]?.once?.[key] === game.combat?.id;
const spendOnce = (actor, key) => actor.update({ [`flags.${MODULE_ID}.once.${key}`]: game.combat.id });
const weaponOf = (check) => (check?.itemUuid ? fromUuidSync(check.itemUuid) : null);
const bondWith = (actor, other) => Array.from(actor.system?.bonds ?? []).find((b) => String(b.name).trim().toLowerCase() === String(other?.name).trim().toLowerCase()) ?? null;
const alone = (actor) => { const { mainHand, offHand } = actor.system?.equipped ?? {}; return !(mainHand && offHand) || mainHand === offHand; };

/** Quem caiu com este golpe e pode ficar com 1 PV. */
function lastStand(check, hurt, add) {
  const down = (a) => a.type === 'character' && hurt.has(a.uuid) && have(a, 'hp') <= 0;
  for (const a of mine(true)) {
    const arcanum = a.system?.equipped?.arcanum;
    const gift = arcanum && !spentOnce(a, 'sacrifice') && has(a, 'arcane-sacrifice', 'sacrifício arcano|arcane sacrifice');
    if (gift && partyWith(a).some(down)) add('sacrifice', a, gift.name.toUpperCase(), 'Quem caiu fica com 1 PV, e o arcano vai embora sem efeito final.');
    if (!down(a)) continue;
    if (effectOn(a, 'pfu-mercy')) add('mercy', a, 'PIEDADE: 1 PV', 'Fica de pé com 1 PV, e o feitiço acaba.');
    const tough = !spentOnce(a, 'unbreakable') && has(a, 'unbreakable', 'imbatível|unbreakable');
    if (tough) add('unbreakable', a, `${tough.name.toUpperCase()}: 1 PV`, 'Uma vez por cena, fica de pé com 1 PV.');
    const burst = a.system?.vehicle?.embarked && !spentOnce(a, 'overload') && has(a, 'overload-burst', 'sobrecarga explosiva|overload burst');
    if (burst) add('overload', a, `${burst.name.toUpperCase()}: 1 PV`, 'Fica com 1 PV, sai do veículo e a explosão fere uma criatura.');
  }
}
/** O grupo, com quem está caído. */
const partyWith = (actor) => members(game.combat).filter((c) => c.actor.type === 'character' && friendly(c.actor) === friendly(actor)).map((c) => c.actor);

/** Golpe Pulverizador: o Trespassar com arma pesada pode causar o Resultado Alto de dano. */
function pulverize(check, a, add) {
  const weapon = fromUuidSync(check.additionalData?.weaponUsedBySkill ?? '');
  if (check.type !== 'accuracy' || dealsDamage(check) || !weapon || categoryOf(weapon) !== 'heavy' || rangeOf(weapon) !== 'melee' || !targetsOf(check).some((t) => t.result === 'hit')) return;
  const skill = weaponOf(check) === has(a, 'breach', 'trespassar|breach') && has(a, 'pulverizing-strike', 'golpe pulverizador|pulverizing strike');
  if (skill) add('pulverize', a, skill.name.toUpperCase(), 'O Trespassar também causa dano igual ao Resultado Alto, sem o bônus da arma.', { remake: true });
}

/** O que quem acertou pode fazer antes de o dano entrar. */
function onOwnHit(check, a, add) {
  if (breaksNow(check)) add('break', a, 'OU VAI OU RACHA: ENCERRAR', 'Resultado par: a arma muda de forma ou vai para a mochila agora. Sem o clique, acontece no fim do turno.', { soft: true });
  pulverize(check, a, add);
  const hits = targetsOf(check).filter((t) => t.result === 'hit');
  if (check.type !== 'accuracy' || !dealsDamage(check) || !hits.length || check.additionalData.oscForest) return;
  const item = weaponOf(check);
  const reach = rangeOf(item);
  const trick = reach === 'melee' ? has(a, 'bone-crusher', 'quebra-ossos|bone crusher') : reach === 'ranged' && has(a, 'warning-shot', 'tiro de aviso|warning shot');
  if (trick) add('trick', a, trick.name.toUpperCase(), 'Este ataque não causa dano e, no lugar, atrapalha quem foi atingido.', { remake: true });
  const [only, ...others] = targetsOf(check);
  const bond = !others.length && bondWith(a, actorAt(only.uuid));
  const heart = num(bond?.strength) > 0 && !check.additionalData.oscHeart && heartTurn.get(a.uuid) !== turnKey(game.combat) && game.combat.combatant?.actor?.uuid === a.uuid && have(a, 'hp') > 1 && has(a, 'heartbreaker', 'desalmado|heartbreaker');
  if (heart) add('heart', a, `${heart.name.toUpperCase()} · ${Math.floor(have(a, 'hp') / 2)} PV`, `Mais ${num(bond.strength) * 10} de dano, pelo Laço com ${only.name}.`, { remake: true });
  const forest = reach === 'melee' && categoryOf(item) === 'spear' && alone(a) && have(a, 'mp') >= 20 && has(a, 'iron-forest', 'floresta de ferro|iron forest');
  if (forest) add('forest', a, `${forest.name.toUpperCase()} · 20 PM`, 'Metade do dano, e um tipo de ação passa a custar 10 PM para um dos atingidos.', { remake: true });
}
const heartTurn = new Map(); // Desalmado: uma vez por turno

/** Depois de um golpe de um inimigo. */
function onFoeHit(check, a, foe, hurt, add) {
  const item = weaponOf(check);
  const spot = targetsOf(check).find((t) => t.uuid === a.uuid);
  const mp = have(a, 'mp');
  const pending = targetsOf(check).some((t) => t.result === 'hit') && !hurt.size;
  if (check.type === 'accuracy' && rangeOf(item) === 'melee' && spot && num(check.result) % 2 === 0 && (spot.result === 'miss' || hurt.has(a.uuid) || !dealsDamage(check))) {
    const back = has(a, 'counterattack', 'contra-ataque|counterattack');
    if (back && weaponsFor(a, { reach: 'melee' }).length) add('counter', a, back.name.toUpperCase(), `Resultado par: ataque livre contra ${foe.name}.`);
  }
  if (check.type === 'accuracy' && rangeOf(item) === 'ranged' && pending && !check.critical) {
    const cross = has(a, 'crossfire', 'fogo cruzado|crossfire');
    const price = 5 + num(check.result);
    if (cross && mp >= price && weaponsFor(a, { reach: 'ranged' }).length) add('crossfire', a, `${cross.name.toUpperCase()} · ${price} PM`, 'O ataque erra todos os alvos.');
  }
  if (check.type === 'magic' && !hurt.size) {
    const price = 10 + spellPrice(item, targetsOf(check).length);
    if (effectOn(a, 'pfu-magic-guard') && mp >= price) add('silence', a, `GUARDA MÁGICA · ${price} PM`, 'O feitiço não acontece.');
    if (spot && effectOn(a, 'pfu-mirror')) add('mirror', a, 'ESPELHAR', `${foe.name} vira o alvo no lugar de ${a.name}.`);
  }
  const swarm = num(clockOf(a, 'swirling-swarm')?.current);
  const kind = check.additionalData?.targetedDefense ?? 'def';
  if (check.type === 'accuracy' && kind === 'def' && spot?.result === 'hit' && swarm > 0 && !check.critical && !hurt.has(a.uuid) && has(a, 'swirling-swarm', 'enxame rodopiante|swirling swarm')) {
    add('swarm', a, `ENXAME: +${swarm} DEFESA`, 'Gasta todos os pontos de Ímpeto contra este ataque.');
  }
  if (!hurt.has(a.uuid)) return;
  const lesson = has(a, 'painful-lesson', 'lição dolorosa|painful lesson');
  if (lesson) add('lesson', a, lesson.name.toUpperCase(), `Estudar ${foe.name} agora, com +${levelOf(lesson)} no teste.`);
  const dark = inCrisis(a) && !spentOnce(a, 'darkness') && has(a, 'heart-of-darkness', 'coração da escuridão|heart of darkness');
  if (dark && Array.from(a.system?.bonds ?? []).length < 6 && foesOf(a).some((f) => !bondWith(a, f))) add('darkness', a, dark.name.toUpperCase(), 'Em Crise: cria um Laço de Ódio com uma criatura.');
}
const spellPrice = (item, aimed) => { const c = costOf(item); return num(c?.amount) * (c?.perTarget ? Math.max(1, aimed) : 1); };

/** Muda os dados de um teste. Fica no painel sem prender: fechar é recusar. */
function onDice(check, attacker, hurt, add) {
  const [p, q] = [num(check.primary?.result), num(check.secondary?.result)];
  if (hurt.size || !p || !q || !check.roll) return;
  for (const a of mine()) {
    const lucky = attacker.uuid === a.uuid && !spentOnce(a, 'lucky') && has(a, 'lucky-seven', 'sete da sorte|lucky seven');
    const n = lucky ? luckyOf(a) : 0;
    if (n > Math.min(p, q)) add('lucky', a, `${lucky.name.toUpperCase()}: ${n}`, `Troca um dos dados (${p} e ${q}) por ${n}. Uma vez por cena.`, { soft: true, remake: true });
    if (effectOn(a, 'pfu-divination') && !check.critical && !check.fumble && !check.additionalData.oscDivined) add('divine', a, 'DIVINAÇÃO', `Rolar de novo os dois dados (${p} e ${q}).`, { soft: true, remake: true });
  }
}
const luckyOf = (a) => num(clockOf(a, 'lucky-seven')?.current) || 7;

export function offers(msg) {
  const check = checkOf(msg);
  if (!check || !game.combat?.started) return [];
  const attacker = actorAt(check.actorUuid);
  if (!attacker) return [];
  const hurt = damageDone(msg.id);
  const out = [];
  const add = (key, actor, label, tip, more = {}) => {
    const id = `${key}:${actor.uuid}`;
    if (!used(msg, id)) out.push({ id, key, msg: msg.id, actor: actor.uuid, name: actor.name, label, tip, ...more });
  };
  onDice(check, attacker, hurt, add);
  if (hurt.size) lastStand(check, hurt, add);
  for (const a of mine()) {
    const foe = friendly(attacker) !== friendly(a);
    const pays = have(a, 'mp') >= giftCost(a);
    const gift = (fuid) => (pays ? giftNamed(a, fuid) : null);
    const shield = foe && gift('psychic-shield');
    if (shield && shielded(check, a, hurt).length) add('shield', a, `${shield.name.toUpperCase()} · ${giftCost(a)} PM`, `A Defesa vira ${shieldOf(a)} e este golpe erra.`);
    const back = foe && hurt.has(a.uuid) && gift('psychic-backlash');
    if (back) add('backlash', a, `${back.name.toUpperCase()} · ${giftCost(a)} PM`, `${attacker.name} perde ${giftAmount(a, 'psychic-backlash')} PM e fica Atordoado ou Abalado.`);
    const life = attacker.uuid === a.uuid && hurt.size && gift('life-transference');
    const saved = life ? lifeTargets(a) : [];
    if (saved.length) add('life', a, `${life.name.toUpperCase()} · ${giftCost(a)} PM`, `${saved.map((x) => `${x.name} recupera ${giftAmount(a, 'life-transference', x)} PV`).join(' ou ')}.`);
    if (attacker.uuid === a.uuid && !hurt.size) onOwnHit(check, a, add);
    if (foe) onFoeHit(check, a, attacker, hurt, add);
    const type = check.additionalData?.damage?.type;
    const shed = hurt.has(a.uuid) && DMG[type] && !['physical', 'untyped'].includes(type) && have(a, 'hp') > 10 && !effectOn(a, `pfu-ecdysis-${type}`) && has(a, 'ecdysis', 'ecdise|ecdysis');
    if (shed) add('ecdysis', a, `${shed.name.toUpperCase()} · 10 PV`, `Resistência a ${DMG[type]} até usar de novo.`);
    if (hurt.has(a.uuid) && effectOn(a, 'pfu-hydra-dance')) add('hydra', a, 'HIDRA: 5 PV OU PM', 'Depois de sofrer dano, recupera 5 PV ou 5 PM.');
    const vials = attacker.uuid === a.uuid && check.type === 'accuracy' && dealsDamage(check) && !hurt.size && !check.additionalData.infusion && featuresOf(a, 'infusions')[0];
    if (vials && have(a, 'ip') >= costOfVial(vials) && targetsOf(check).some((t) => t.result === 'hit')) add('infusion', a, `INFUSÃO · ${costOfVial(vials)} PI`, 'Junta uma infusão a este ataque, antes do dano.', { remake: true });
  }
  return out;
}

/** Respostas que mudam o golpe: só valem antes de o dano entrar. */
const BEFORE = new Set(['shield', 'crossfire', 'silence', 'mirror', 'swarm']);
/** Para o mestre: quais jogadores ainda podem mudar este golpe. Aplicar o dano antes tira a vez deles. */
export function awaited(msg) {
  if (!game.user.isGM) return [];
  everyone = true;
  try {
    const list = new Map();
    for (const o of offers(msg).filter((x) => BEFORE.has(x.key))) list.set(o.name, [...(list.get(o.name) ?? []), o.label.split(/ · |:/)[0]]);
    return [...list].map(([name, labels]) => ({ name, labels }));
  } finally {
    everyone = false;
  }
}

/* ------------------------------------------------------------------ usar */

const costOfVial = (item) => num(dataOf(item).ipCost) || 2;
const LISTS = [['basic', 'basicInfusions'], ['advanced', 'advancedInfusions'], ['superior', 'superiorInfusions']];
/** As infusões que o nível do inventor já abre. */
export function infusionsOf(item) {
  const top = LISTS.findIndex(([r]) => r === (dataOf(item).rank || 'basic'));
  return LISTS.slice(0, top + 1).flatMap(([, list]) => Array.from(dataOf(item)[list] ?? []));
}

/** Marca a resposta como usada; `more` muda o cartão ou levanta quem caiu. */
function finish(pick, more = {}) {
  if (Object.keys(more).length && !isActiveGM() && !game.users.activeGM) return void ui.notifications.warn(`${pick.label}: precisa do mestre conectado.`);
  send({ msg: pick.msg, id: pick.id, ...more });
  return true;
}
const modify = (check, fn) => game.projectfu.Checks.modifyCheck(check.id, (c) => fn(c, game.projectfu.CheckConfiguration));

/** Os dados com valor novo, no formato que o ProjectFU lê de volta. */
function redice(check, values) {
  const { Die, NumericTerm } = foundry.dice.terms;
  const roll = (check.roll instanceof Roll ? check.roll : Roll.fromData(check.roll)).clone();
  const old = (check.roll instanceof Roll ? check.roll : Roll.fromData(check.roll)).terms;
  [0, 2].forEach((at, i) => {
    const options = { ...old[at].options, faces: old[at].faces ?? old[at].options?.faces };
    roll.terms[at] = values ? new NumericTerm({ number: values[i], options }) : new Die({ faces: options.faces, options: old[at].options });
  });
  return { roll };
}

const stand = (key, before) => async (pick, actor) => {
  const down = pick.key === 'sacrifice' ? partyWith(actor).filter((a) => have(a, 'hp') <= 0) : [actor];
  if (!finish(pick, { stand: down.map((a) => a.uuid) })) return false;
  if (key) await spendOnce(actor, key);
  await before?.(actor, down);
  return true;
};
const nullify = (price, name, after) => async (pick, actor, msg, check) => {
  const skill = name(actor);
  if (!finish(pick, { cover: targetsOf(check).map((t) => t.uuid), miss: true })) return false;
  await post({ actor, item: skill, targets: [], skill: true, cost: { resource: 'mp', amount: price(check) }, text: `<p>${esc(actor.name)} anula ${esc(weaponOf(check)?.name ?? 'o golpe')} de ${esc(actorAt(check.actorUuid).name)}.</p>` });
  await after?.(actor, check);
  return true;
};

/** O que cada botão faz. */
const MORE = {
  counter: async (pick, actor, msg, check) => {
    const skill = has(actor, 'counterattack', 'contra-ataque|counterattack');
    const quick = has(actor, 'fleeting-moment', 'momento fugaz|fleeting moment');
    return !!await act({ actor: actor.uuid, name: skill.name, attack: { reach: 'melee' }, foes: [check.actorUuid], single: true, hrZero: true, keepHr: quick ? 'sword' : null }) && finish(pick);
  },
  crossfire: nullify((c) => 5 + num(c.result), (a) => has(a, 'crossfire', 'fogo cruzado|crossfire'), async (actor, check) => {
    const shoot = num(check.result) % 2 === 0 && has(actor, 'bullet-break', 'tiroteio|bullet break');
    if (shoot && weaponsFor(actor, { reach: 'ranged', categories: ['firearm'] }).length) await act({ actor: actor.uuid, name: shoot.name, text: 'Resultado par: ataque livre contra quem atirou.', attack: { reach: 'ranged', categories: ['firearm'] }, foes: [check.actorUuid], single: true, hrZero: true });
  }),
  silence: nullify((c) => 10 + spellPrice(weaponOf(c), targetsOf(c).length), (a) => has(a, 'magic-guard', 'guarda mágica|magic guard')),
  mirror: async (pick, actor) => finish(pick, { mirror: actor.uuid }),
  swarm: async (pick, actor) => {
    const n = num(clockOf(actor, 'swirling-swarm')?.current);
    if (!finish(pick, { cover: [actor.uuid], defense: num(actor.system?.derived?.def?.value) + n })) return false;
    await actor.updateProgress('swirling-swarm', -n);
    return true;
  },
  lesson: async (pick, actor, msg, check) => {
    const skill = has(actor, 'painful-lesson', 'lição dolorosa|painful lesson');
    await withRoll(actor, { label: skill.name, bonus: levelOf(skill) }, () => basicAction(actor, 'study', [actorAt(check.actorUuid)]));
    return finish(pick);
  },
  darkness: async (pick, actor) => {
    const skill = has(actor, 'heart-of-darkness', 'coração da escuridão|heart of darkness');
    const who = await pickOne(`${skill.name}: Laço de Ódio`, foesOf(actor).filter((f) => !bondWith(actor, f)));
    if (!who) return false;
    const bonds = foundry.utils.deepClone(actor._source?.system?.bonds ?? actor.system.bonds ?? []);
    await actor.update({ 'system.bonds': [...bonds, { name: who.name, affHat: 'hatred' }] });
    await spendOnce(actor, 'darkness');
    await post({ actor, item: skill, targets: [], text: `<p>${esc(actor.name)} cria um Laço de Ódio com ${esc(who.name)}.</p>` });
    return finish(pick);
  },
  ecdysis: async (pick, actor, msg, check) => {
    const skill = has(actor, 'ecdysis', 'ecdise|ecdysis');
    const more = has(actor, 'greater-ecdysis', 'ecdise maior|greater ecdysis');
    const { type } = check.additionalData.damage;
    for (const e of Array.from(actor.effects ?? []).filter((x) => /^pfu-ecdysis-/.test(x.system?.fuid ?? ''))) await e.delete();
    await post({ actor, item: skill, targets: [actor], skill: true, cost: { resource: 'hp', amount: 10 }, text: `<p>Você recebe: @EFFECT[pfu-ecdysis-${type}]</p>${more ? '<p>Também pode se livrar de todas as condições e dos feitiços de cena que estão em você.</p>' : ''}`, data: more ? { cure: [{ statuses: Object.keys(COND) }] } : {} });
    return finish(pick);
  },
  mercy: stand(null, (actor) => effectOn(actor, 'pfu-mercy')?.delete()),
  unbreakable: stand('unbreakable'),
  sacrifice: stand('sacrifice', async (actor, down) => {
    const arcanum = actor.items.get(actor.system.equipped.arcanum);
    await actor.update({ 'system.equipped.arcanum': null });
    await post({ actor, item: has(actor, 'arcane-sacrifice', 'sacrifício arcano|arcane sacrifice'), targets: down, text: `<p>${esc(arcanum?.name ?? 'O arcano')} vai embora sem efeito final, e não volta nesta cena. De pé com 1 PV: ${down.map((a) => esc(a.name)).join(', ')}.</p>` });
  }),
  overload: stand('overload', async (actor) => {
    const skill = has(actor, 'overload-burst', 'sobrecarga explosiva|overload burst');
    await actor.update({ 'system.vehicle': actor.system.vehicle.updateEmbarked() });
    const who = await pickOne(`${skill.name}: quem sofre a explosão`, foesOf(actor));
    const got = who && await ask({ title: skill.name, ok: 'Explodir', fields: [{ name: 't', label: 'Tipo de dano', value: 'fire', options: ['bolt', 'dark', 'fire', 'ice', 'light'].map((t) => [t, DMG[t]]) }] });
    if (got) await post({ actor, item: skill, targets: [who], text: `<p>O alvo sofre: @DMG[${Math.floor(num(actor.system.resources.hp.max) / 2)} ${got.t}]</p>` });
  }),
  trick: async (pick, actor, msg, check) => {
    const melee = rangeOf(weaponOf(check)) === 'melee';
    const skill = melee ? has(actor, 'bone-crusher', 'quebra-ossos|bone crusher') : has(actor, 'warning-shot', 'tiro de aviso|warning shot');
    const two = !melee && has(actor, 'perfect-aim', 'mira perfeita|perfect aim');
    const states = melee ? ['dazed', 'weak'] : ['shaken', 'slow'];
    const loss = levelOf(skill) * 10;
    const got = await ask({ title: skill.name, ok: 'Usar', text: `O ataque não causa dano.${two ? ' Escolha até duas opções.' : ''}`, fields: [{ name: 'o', label: 'Quem foi atingido', multi: two ? 2 : 1, value: [], options: [...states.map((s) => [s, `Fica ${COND[s]}`]), ['mp', `Perde ${loss} PM`]] }], preview: (v) => ({ html: '', ok: v.o.length > 0 }) });
    if (!got || damageDone(msg.id).size) return false;
    const targets = targetsOf(check).filter((t) => t.result === 'hit').map((t) => actorAt(t.uuid)).filter(Boolean);
    await modify(check, (c) => { delete c.additionalData.damage; c.additionalData.oscTrick = true; });
    await post({ actor, item: skill, targets, skill: true, text: got.o.map((o) => (o === 'mp' ? `<p>Cada alvo perde: @LOSS[${loss} mp]</p>` : `<p>Cada alvo sofre: @EFFECT[${o}]</p>`)).join('') });
    return finish(pick);
  },
  break: async (pick, actor, msg, check) => await breakWeapon(check) && finish(pick),
  pulverize: async (pick, actor, msg, check) => {
    const weapon = fromUuidSync(check.additionalData.weaponUsedBySkill ?? '');
    const breach = has(actor, 'breach', 'trespassar|breach');
    const extra = levelOf(breach) * 2;
    const got = await ask({ title: `${breach.name}, com o golpe`, ok: 'Usar', fields: [{ name: 'o', label: 'Opção do Trespassar', value: 'dano', options: [['dano', `+${extra} de dano no alvo até o seu próximo turno`], ['escudo', 'Destruir um escudo'], ['armadura', 'Destruir a armadura']] }] });
    if (!got) return false;
    const { BonusesDataModel } = await load('documents/actors/common/bonuses-data-model');
    await modify(check, (c, C) => {
      const type = damageTypeOf(weapon) || 'physical';
      // o ProjectFU só soma os bônus da ficha na primeira rolagem
      C.configure(c).setDamage(type, 0).modifyDamage((d) => { d.addModifiers(BonusesDataModel.collectDamageBonuses(actor.system.bonuses, type, { weaponType: 'melee', weaponCategory: 'heavy' })); return d; });
      // o efeito do Trespassar só entra depois do dano: neste golpe, a parte dele vai somada aqui
      if (got.o === 'dano') C.configure(c).addDamageBonus(breach.name, extra);
      else C.configure(c).setEffects({ entries: [] });
    });
    if (got.o !== 'dano') tell(`${breach.name}: ${targetsOf(check).filter((t) => t.result === 'hit').map((t) => t.name).join(' e ')} perde ${got.o === 'escudo' ? 'um escudo' : 'a armadura'}.`);
    return finish(pick);
  },
  heart: async (pick, actor, msg, check) => {
    const skill = has(actor, 'heartbreaker', 'desalmado|heartbreaker');
    const amount = Math.floor(have(actor, 'hp') / 2);
    const n = num(bondWith(actor, actorAt(targetsOf(check)[0].uuid))?.strength) * 10;
    await modify(check, (c, C) => { C.configure(c).modifyDamage((d) => { d.addModifier(skill.name, n); return d; }); c.additionalData.oscHeart = true; });
    heartTurn.set(actor.uuid, turnKey(game.combat));
    await post({ actor, item: skill, targets: [], skill: true, cost: { resource: 'hp', amount }, text: `<p>O ataque causa mais ${n} de dano.</p>` });
    return finish(pick);
  },
  forest: async (pick, actor, msg, check) => {
    const skill = has(actor, 'iron-forest', 'floresta de ferro|iron forest');
    const hits = targetsOf(check).filter((t) => t.result === 'hit');
    const got = await ask({ title: skill.name, ok: 'Usar', fields: [
      { name: 'a', label: 'Quem fica preso', value: hits[0].uuid, options: hits.map((t) => [t.uuid, t.name]) },
      { name: 'k', label: 'Ação que passa a custar 10 PM', value: 'Ataque', options: ['Ataque', 'Guarda', 'Objetivo', 'Habilidade', 'Feitiço'].map((x) => [x, x]) },
    ] });
    if (!got || damageDone(msg.id).size) return false;
    await modify(check, (c, C) => { C.configure(c).modifyDamage((d) => { d.addMultiplier(skill.name, 0.5); return d; }); c.additionalData.oscForest = true; });
    tell(`Até o próximo turno de ${actor.name}, ${actorAt(got.a).name} paga 10 PM para usar ${got.k}.`);
    await post({ actor, item: skill, targets: [actorAt(got.a)], skill: true, cost: { resource: 'mp', amount: 20 }, text: `<p>Até o seu próximo turno, ${esc(actorAt(got.a).name)} paga 10 PM para usar ${got.k}.</p>` });
    return finish(pick);
  },
  lucky: async (pick, actor, msg, check) => {
    const skill = has(actor, 'lucky-seven', 'sete da sorte|lucky seven');
    const now = [num(check.primary.result), num(check.secondary.result)];
    const n = luckyOf(actor);
    const got = await ask({ title: skill.name, ok: 'Trocar', fields: [{ name: 'd', label: `Qual dado vira ${n}?`, value: now[0] <= now[1] ? '0' : '1', options: now.map((v, i) => [i, String(v)]) }] });
    if (!got) return false;
    const at = Number(got.d);
    await modify(check, (c) => redice(c, now.map((v, i) => (i === at ? n : v))));
    if (clockOf(actor, 'lucky-seven')) await actor.updateProgress('lucky-seven', now[at] - num(clockOf(actor, 'lucky-seven').current));
    await spendOnce(actor, 'lucky');
    return finish(pick);
  },
  divine: async (pick, actor, msg, check) => {
    await modify(check, (c) => { c.additionalData.oscDivined = true; return redice(c, null); });
    const effect = effectOn(actor, 'pfu-divination');
    if (effect?.flags?.[MODULE_ID]?.divined) await effect.delete();
    else await effect?.update({ [`flags.${MODULE_ID}.divined`]: 1 });
    return finish(pick);
  },
};

async function infuse(actor, msg) {
  const item = featuresOf(actor, 'infusions')[0];
  const list = infusionsOf(item);
  if (!list.length) return void ui.notifications.warn(`${item.name}: nenhuma infusão escrita na ficha.`);
  const got = await ask({
    title: item.name, ok: 'Infundir', fields: [{ name: 'i', label: 'Infusão', value: '0', options: list.map((x, i) => [i, x.name]) }],
    preview: (v) => { const x = list[Number(v.i)]; return { html: `<p><b>+${num(x.extraDamage)} de dano${x.changedDamageType ? `, tipo ${DMG[x.changedDamageType]}` : ''}.</b> ${esc(plain(x.description))}</p>`, ok: true }; },
  });
  if (!got || damageDone(msg.id).size) return;
  const x = list[Number(got.i)];
  const { Checks, CheckConfiguration } = game.projectfu;
  await Checks.modifyCheck(checkOf(msg).id, (check) => {
    CheckConfiguration.configure(check).modifyDamage((damage) => {
      if (x.changedDamageType) damage.type = x.changedDamageType;
      damage.addModifier(`${item.name}: ${x.name}`, num(x.extraDamage));
      return damage;
    });
    check.additionalData.infusion = { itemName: item.name, itemImg: item.img, itemId: item.id, infusionName: x.name, ipCost: costOfVial(item), description: x.description };
  });
  return true;
}

/** Quem recebe quando a regra deixa escolher um só. Com um candidato, nem pergunta. */
async function pickOne(title, actors) {
  if (actors.length < 2) return actors[0] ?? null;
  const got = await ask({ title, fields: [{ name: 'a', label: 'Quem recebe?', value: actors[0].uuid, options: actors.map((a) => [a.uuid, a.name]) }] });
  return actors.find((a) => a.uuid === got?.a) ?? null;
}

/** Clique no painel. Devolve se a resposta foi usada. */
export async function react(pick) {
  const msg = game.messages.get(pick.msg);
  const actor = actorAt(pick.actor);
  // o dano pode ter entrado enquanto o botão estava na tela
  if (!msg || !actor || !offers(msg).some((o) => o.id === pick.id)) return void ui.notifications.warn('Essa resposta não vale mais para este golpe.');
  let ok = false;
  if (MORE[pick.key]) return MORE[pick.key](pick, actor, msg, checkOf(msg));
  if (pick.key === 'infusion') ok = await infuse(actor, msg);
  if (pick.key === 'shield') {
    if (!isActiveGM() && !game.users.activeGM) return void ui.notifications.warn('O Escudo Psíquico precisa do mestre conectado.');
    const defense = shieldOf(actor); // antes de o relógio avançar
    ok = await useGift(actor, giftNamed(actor, 'psychic-shield'), [actor]);
    const field = has(actor, 'psychic-field', 'campo psíquico|psychic field');
    if (ok) send({ msg: msg.id, id: pick.id, cover: (field ? partyOf(actor) : [actor]).map((a) => a.uuid), defense });
    return ok;
  }
  if (pick.key === 'backlash') ok = await useGift(actor, giftNamed(actor, 'psychic-backlash'), [actorAt(checkOf(msg).actorUuid)]);
  if (pick.key === 'life') {
    const who = await pickOne('Transferência de vida', lifeTargets(actor));
    ok = !!who && await useGift(actor, giftNamed(actor, 'life-transference'), [who]);
  }
  if (pick.key === 'hydra') {
    const dance = featuresOf(actor, 'dance').find((i) => i.system?.fuid === 'hydra-dance') ?? featuresOf(actor, 'dance')[0];
    if (dance) await post({ actor, item: dance, targets: [actor], text: '<p>Você recupera: @GAIN[5 hp] ou @GAIN[5 mp]</p>' });
    ok = !!dance;
  }
  if (ok) send({ msg: msg.id, id: pick.id });
  return ok;
}

/* ------------------------------------------------------------------ gravar no golpe */

/** Marca a resposta como usada e, quando ela anula ou desvia o golpe, corrige o cartão. Só o mestre responsável. */
async function record({ msg: id, id: key, cover = null, defense = null, miss = false, mirror = null, stand = null, user: userId }) {
  const msg = game.messages.get(id);
  const actor = actorAt(key?.slice(key.indexOf(':') + 1));
  const user = game.users.get(userId);
  if (!msg || !actor || !(user?.isGM || actor.testUserPermission(user, 'OWNER')) || used(msg, key)) return;
  const change = { flags: { [MODULE_ID]: { reacted: [...(own(msg).reacted ?? []), key] } } };
  if (cover || mirror) {
    const check = checkOf(msg);
    const hurt = damageDone(id);
    const covered = new Set(cover ?? [mirror]);
    const to = mirror ? actorAt(check.actorUuid) : null;
    const targets = foundry.utils.deepClone(targetsOf(check));
    let { content } = msg;
    targets.forEach((t, i) => {
      if ((t.result !== 'hit' && !mirror) || !covered.has(t.uuid) || hurt.has(t.uuid)) return;
      const verdict = judged(check, to ?? actorAt(t.uuid), defense === null ? null : num(defense));
      if (miss) verdict.data.result = 'miss';
      if (!mirror && verdict.data.result !== 'miss') return;
      const next = rewrite(content, i, t.uuid, { ...verdict, kind: verdict.kind ?? 'mdef' });
      if (!next) return void ui.notifications.warn('Não reconheci o cartão do ataque. Não aplique o dano.');
      content = next;
      targets[i] = verdict.data;
    });
    change.content = content;
    change.flags.projectfu = { Check: { additionalData: { targets } } };
  }
  await msg.update(change);
  if (mirror) await effectOn(actor, 'pfu-mirror')?.delete();
  // só quem realmente está caído volta, e só do próprio grupo
  for (const a of (stand ?? []).map(actorAt)) if (a && friendly(a) === friendly(actor) && have(a, 'hp') <= 0) await a.update({ 'system.resources.hp.value': 1 });
}

let work = Promise.resolve();
const queue = (m) => (work = work.then(() => record(m)).catch((err) => fail('resposta ao golpe', err)));
function send(m) {
  const request = { ...m, user: game.user.id };
  if (isActiveGM()) queue(request);
  else Bus.emit('react', request);
}

/** Depois de dar cobertura com a Guarda, o Psiônico pode devolver PM a quem cobriu. */
export async function afterCover(actor, ally) {
  const gift = giftNamed(actor, 'reassuring-presence');
  if (!gift || !ally || have(actor, 'mp') < giftCost(actor)) return;
  const got = await ask({ title: gift.name, ok: `Usar · ${giftCost(actor)} PM`, text: `${ally.name} recupera ${giftAmount(actor, 'reassuring-presence', ally)} PM${isFocus(actor, ally) ? ' e se cura de Atordoado, Furioso ou Abalado, à escolha' : ''}.`, fields: [] });
  if (got) await useGift(actor, gift, [ally]);
}

export function initReactions() {
  Bus.on('react', (m) => { if (isActiveGM()) queue(m); });
}
