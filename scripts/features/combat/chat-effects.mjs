/**
 * Efeitos que o ProjectFU deixa só no texto do chat, e os poucos botões dele que saem errados ou faltam.
 *
 * O chat fica recolhido no combate, e os links do texto (recuperar, perder, dano, efeito, arma) só alcançam o token
 * selecionado: herói sem token fica de fora. Aqui eles viram linhas do painel de resultado, com escolha de quem recebe.
 * A conta e a aplicação continuam nas rotinas do ProjectFU (module/enrichers/inline-*.mjs, module/pipelines).
 */
import { isHero, members, outOfFight } from '../../state/combat.mjs';
import { fail } from '../../core/log.mjs';
import { unpackFields as unpack } from '../../fu.mjs';
import { button } from './gamble.mjs';

const SYS = 'projectfu';
const LINKS = { 'inline-recovery': 'gain', 'inline-loss': 'loss', 'inline-damage': 'damage', 'inline-effect': 'effect', 'inline-weapon': 'weapon', 'inline-type': 'type', 'inline-clock': 'clock' };
const VERB = { gain: 'Recuperar ', loss: 'Perder ', damage: 'Dano ', effect: '', weapon: 'Arma: ', type: '', clock: '' };
const PT = { HP: 'PV', MP: 'PM', IP: 'PI', FP: 'PF', SL: 'NP' };
const pt = (s) => s.replace(/\b(HP|MP|IP|FP|SL)\b/g, (w) => PT[w]);
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const load = (path) => import(foundry.utils.getRoute(`systems/${SYS}/module/${path}.mjs`));

/* ------------------------------------------------------------------ ler a mensagem */

/** Item que mandou o texto: a habilidade lembrada por uma regra, ou o próprio item da mensagem. */
export const owner = (a) => a.closest('.chat-item-text')?.dataset.itemId ?? null;

/** O link está numa frase de Oportunidade do livro? Só vale com crítico. */
function opportunity(a) {
  const block = a.closest('p, li, div');
  const before = clean(block?.textContent).split(clean(a.textContent))[0];
  return /opportunity\s*:|oportunidade\s*:/i.test(before);
}

export const kindOf = (a) => LINKS[[...a.classList].find((c) => LINKS[c])];
export function linkKey(a) {
  const d = a.dataset;
  const kind = kindOf(a);
  const what = kind === 'type' ? d.args : kind === 'clock' ? `${d.id} ${d.command} ${d.value}` : d.status ?? d.fuid ?? d.effect;
  return JSON.stringify([kind, d.type, d.amount, what, d.choices, owner(a)]);
}
/** Relógio: só o que a habilidade avança ou esvazia na ficha de quem usou; criar um relógio na mesa fica com o mestre. */
const usable = (a) => kindOf(a) && (kindOf(a) !== 'clock' || ['update', 'reset'].includes(a.dataset.command));
export const anchors = (node) => [...node.querySelectorAll('.message-content a.inline')].filter(usable);

/** O sistema já tem botão para o mesmo efeito? Então o link do texto é repetido. */
function repeated(a, kind, rows, main) {
  const d = a.dataset;
  const from = owner(a) ?? main;
  if (kind === 'effect') return rows.some((r) => r.action === 'applyEffect' && r.effectId && [d.status, d.fuid, d.uuid].includes(r.effectId));
  if (kind === 'gain' || kind === 'loss') {
    return rows.some((r) => {
      const f = r.action === 'updateResource' ? unpack(r.fields) : null;
      return f && f.type === d.type && (f.amount > 0) === (kind === 'gain') && f.sourceInfo?.itemUuid === from;
    });
  }
  return kind === 'damage' && !owner(a) && rows.some((r) => r.action === 'applyDamage');
}

/** Lembretes do ProjectFU que já têm botão próprio aqui (classes/reactions.mjs, classes/command.mjs): sem linha repetida. */
const HANDLED = new Set(['bone-crusher', 'warning-shot', 'crossfire', 'high-speed', 'life-transference']);
const handled = (a) => { const id = owner(a); return !!id && HANDLED.has(fromUuidSync(id)?.system?.fuid); };

/** Links do texto como linhas do painel. */
export function textEffects(nodes, rows, { main = null, crit = false, skip = () => false } = {}) {
  const out = new Map();
  for (const node of nodes) {
    for (const a of anchors(node)) {
      const kind = kindOf(a);
      const key = linkKey(a);
      if (out.has(key) || skip(a) || handled(a) || repeated(a, kind, rows, main)) continue;
      const chance = opportunity(a);
      if (chance && !crit) continue;
      const box = a.closest('.chat-item-text');
      const words = pt(clean(a.textContent));
      out.set(key, {
        key, pick: true, link: true, chance, kind, status: a.dataset.status ?? null, resource: a.dataset.type,
        label: VERB[kind] + words,
        ...(kind === 'clock' ? { clock: true } : {}), // mexe na ficha de quem usou: não pergunta quem recebe
        name: chance ? 'Oportunidade' : clean(box?.closest('fieldset')?.querySelector('legend')?.textContent),
        note: box ? pt(clean(box.textContent)) : '',
      });
    }
  }
  return [...out.values()];
}

/* ------------------------------------------------------------------ escolher quem recebe */

/** O valor de um link, já contado para quem usa ("40"). Vazio quando a conta depende do alvo ou não fecha. */
export async function amountOf(msgId, a) {
  const [{ InlineHelper, InlineSourceInfo }, { ExpressionContext, Expressions }] = await Promise.all([load('helpers/inline-helper'), load('expressions/expressions')]);
  const message = game.messages.get(msgId);
  const n = Number(await Expressions.evaluateAsync(a.dataset.amount, ExpressionContext.fromSourceInfo(InlineSourceInfo.fromChatMessage(message) ?? InlineHelper.determineSource(message, a), [])));
  return Number.isFinite(n) ? Math.abs(Math.floor(n)) : null;
}

const friendly = (kind) => kind === 'gain' || kind === 'weapon';

/** Quem pode receber, só o que este usuário controla: mirados primeiro no que fere, quem agiu primeiro no que ajuda. */
export function receivers(row, { actor = null, targets = [] } = {}) {
  const seats = members(game.combat).filter((c) => !c.hidden && (isHero(c) || !outOfFight(c)));
  const all = new Map();
  const add = (a, hero) => a?.isOwner && !all.has(a.uuid) && all.set(a.uuid, { uuid: a.uuid, name: a.name, hero });
  const heroOf = (a) => seats.find((c) => c.actor.uuid === a?.uuid);
  const side = (a) => (heroOf(a) ? isHero(heroOf(a)) : a?.type === 'character');
  const aimed = targets.map((uuid) => fromUuidSync(uuid)).map((d) => d?.actor ?? d).filter(Boolean);
  const helps = friendly(row.kind) || (row.kind === 'effect' && !row.status);
  const first = helps ? [actor, ...aimed.filter((a) => side(a) === side(actor))] : aimed;
  for (const a of first) add(a, side(a));
  const mine = side(actor);
  const rest = seats.map((c) => c.actor).sort((a, b) => ((side(b) === mine) - (side(a) === mine)) * (helps ? 1 : -1));
  for (const a of rest) add(a, side(a));
  if (!seats.length) for (const a of game.actors ?? []) if (a.type === 'character' && a.hasPlayerOwner) add(a, true);
  add(actor, mine);
  return [...all.values()];
}

/** Atalhos de grupo, quando há mais de um de cada. */
export function groups(list) {
  const heroes = list.filter((r) => r.hero);
  const foes = list.filter((r) => !r.hero);
  return [
    heroes.length > 1 && { id: 'heroes', label: 'Heróis', uuids: heroes.map((r) => r.uuid) },
    foes.length > 1 && { id: 'foes', label: 'Inimigos', uuids: foes.map((r) => r.uuid) },
    heroes.length && foes.length && { id: 'all', label: 'Todos', uuids: list.map((r) => r.uuid) },
  ].filter(Boolean);
}

/* ------------------------------------------------------------------ aplicar */

/** Mesmo caminho do clique do ProjectFU, com os alvos escolhidos no lugar do token selecionado. */
export async function applyText(msgId, nodes, key, actors, { shift = false } = {}) {
  const a = nodes.flatMap(anchors).find((x) => linkKey(x) === key);
  if (!a || !actors.length) return false;
  const kind = JSON.parse(key)[0];
  const [{ InlineHelper, InlineSourceInfo }, { ExpressionContext, Expressions }] = await Promise.all([load('helpers/inline-helper'), load('expressions/expressions')]);
  const message = game.messages.get(msgId);
  let source = InlineSourceInfo.fromChatMessage(message) ?? InlineHelper.determineSource(message, a);
  const item = owner(a) ? fromUuidSync(owner(a)) : null;
  if (item) source = InlineSourceInfo.fromInstance(item.actor ?? source.resolveActor(), item);
  const d = a.dataset;

  if (kind === 'effect') {
    const { InlineEffects } = await load('enrichers/inline-effects');
    const read = (v) => (v ? unpack(v) : null);
    for (const actor of actors) {
      // o efeito é copiado: a rotina do sistema altera o objeto que recebe
      await InlineEffects.onDropActor(actor, null, { type: 'InlineEffect', sourceInfo: source, config: read(d.config), effect: read(d.effect), status: d.status });
    }
    return true;
  }
  if (kind === 'type') {
    const { InlineType } = await load('enrichers/inline-type');
    for (const actor of actors) await InlineType.onDropActor(actor, null, { dataType: 'InlineType', sourceInfo: source, type: d.type, args: d.args, config: unpack(d.config) ?? undefined });
    return true;
  }
  if (kind === 'clock') {
    const actor = source.resolveActor() ?? actors[0];
    const clock = actor?.resolveProgress?.(d.id);
    if (!clock) return void ui.notifications.warn(`${actor?.name ?? 'A ficha'} não tem o relógio deste efeito.`);
    if (d.command === 'reset') return void await actor.updateProgress(d.id, -clock.current);
    const n = Number(await Expressions.evaluateAsync(d.value, ExpressionContext.fromSourceInfo(source, actors)));
    if (n) await actor.updateProgress(d.id, n);
    return true;
  }
  if (kind === 'weapon') {
    const { InlineWeapon } = await load('enrichers/inline-weapon');
    for (const actor of actors) await InlineWeapon.onDropActor(actor, null, { type: 'InlineWeapon', sourceInfo: source, choices: d.choices, config: unpack(d.config) ?? {} });
    return true;
  }

  const check = message.getFlag(SYS, 'Check');
  const [{ CheckConfiguration }, { CommonEvents }] = await Promise.all([load('checks/check-configuration'), load('checks/common-events')]);
  const context = ExpressionContext.fromSourceInfo(source, actors);
  if (check) context.withCheck(check);
  let amount = await Expressions.evaluateAsync(d.amount, context);

  if (kind === 'damage') {
    const [{ DamagePipeline, DamageRequest }, { Checks }, { BonusesDataModel }] = await Promise.all([
      load('pipelines/damage-pipeline'), load('checks/checks'), load('documents/actors/common/bonuses-data-model')]);
    const config = CheckConfiguration.configure(Checks.constructDisplayCheck(context.actor, context.item));
    config.setDamage(d.type, amount);
    if (check) config.addTraits(CheckConfiguration.inspect(check).getTraits());
    const damage = config.getDamage();
    if (context.actor) {
      damage.addModifiers(BonusesDataModel.collectDamageBonuses(context.actor.system.bonuses, damage.type));
      await CommonEvents.calculateDamage(context.actor, context.item, config);
    }
    const request = new DamageRequest(source, actors, damage);
    if (shift) request.addTraits('ignore-resistances');
    if (d.traits && d.traits !== 'undefined') request.addTraits(...d.traits.split(','));
    await DamagePipeline.process(request);
    return true;
  }

  if (context.actor && check) {
    const config = CheckConfiguration.configure(foundry.utils.deepClone(check));
    config.setResource(d.type, amount);
    const resource = config.getResource();
    await CommonEvents.calculateResource(context.actor, context.item, config, resource);
    amount = resource.total;
  }
  const { ResourcePipeline, ResourceRequest } = await load('pipelines/resource-pipeline');
  if (kind === 'gain') await ResourcePipeline.processRecovery(new ResourceRequest(source, actors, d.type, amount, d.uncapped === 'true'));
  else await ResourcePipeline.processLoss(new ResourceRequest(source, actors, d.type, -Math.abs(amount)));
  return true;
}

/* ------------------------------------------------------------------ consertos de habilidades */

const isItem = (item, fuid, nome) => item?.system?.fuid === fuid || clean(item?.name).toLowerCase() === nome;
const CLEAR = [['cleanse', 'purificar'], ['clean-slate', 'tela em branco']];
const END = [['dispel', 'dissipar'], ['clean-slate', 'tela em branco']];

/** Feitiços de Cena sobre a criatura (LB 77): o efeito guarda de que item veio. */
export function sceneSpells(actor) {
  return Array.from(actor?.effects ?? []).filter((e) => {
    if (e.system?.duration?.event !== 'endOfScene') return false;
    const from = e.flags?.[SYS]?.Source?.itemUuid;
    return !!from && fromUuidSync(from)?.type === 'spell';
  });
}

async function endSpells(data) {
  const actor = fromUuidSync(data.actorId ?? data.id ?? '');
  if (!actor) return;
  if (!actor.isOwner) return void ui.notifications.warn(`Peça ao mestre para aplicar em ${actor.name}.`);
  const found = sceneSpells(actor);
  if (!found.length) return void ui.notifications.info(`${actor.name} não está sob nenhum feitiço de Cena.`);
  for (const e of found) await e.delete();
  ui.notifications.info(`${actor.name}: ${found.map((e) => e.name).join(', ')} terminou.`);
}

/** Purificar, Tela em Branco e Dissipar cobram o custo e não trazem botão. */
function addMissingButtons(data, check, actor, item, flags) {
  const clear = CLEAR.some(([f, nome]) => isItem(item, f, nome));
  const end = END.some(([f, nome]) => isItem(item, f, nome));
  if (!clear && !end) return;
  const fields = { sourceInfo: { name: item.name, actorUuid: actor.uuid, itemUuid: item.uuid } };
  const targets = check.additionalData?.targets ?? [];
  const rows = (targets.length ? targets : [{ uuid: '', name: '' }]).flatMap((t) => [
    clear && button('clearEffect', t.uuid, fields, 'Curar condições', t.name),
    end && button('oscEndSpells', t.uuid, fields, 'Encerrar feitiços', t.name),
  ].filter(Boolean));
  (flags[SYS] ??= {}).Effects = true; // sem isto o sistema não liga os cliques
  data.sections.push({ order: 2100, content: rows.join('') });
}

function fixButtons(msg, html) {
  const root = html?.querySelectorAll ? html : html?.[0];
  if (!root) return;
  for (const a of root.querySelectorAll('a[data-action="oscEndSpells"]')) {
    a.addEventListener('click', (ev) => {
      ev.preventDefault();
      endSpells({ ...a.dataset }).catch((err) => fail('encerrar feitiços', err));
    });
  }
  // Roubo de Alma: quem recupera os PI é o ladino, e o sistema põe o botão no inimigo
  const uuid = msg.getFlag?.(SYS, 'Item');
  const item = typeof uuid === 'string' ? fromUuidSync(uuid) : null;
  if (item?.actor && isItem(item, 'soul-steal', 'roubo de alma')) {
    for (const a of root.querySelectorAll('a[data-action="updateResource"]')) {
      if (unpack(a.dataset.fields)?.type === 'ip') a.dataset.actorId = item.actor.uuid;
    }
  }
}

export function initChatEffects() {
  Hooks.on(`${SYS}.renderCheck`, (data, check, actor, item, flags) => {
    if (actor && item) addMissingButtons(data, check, actor, item, flags);
  });
  Hooks.on('renderChatMessageHTML', fixButtons);
}

