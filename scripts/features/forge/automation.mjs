import {initPowers,serial,resolveBasic,locked,fieldDamage,enhanced} from './powers.mjs';
import { MODULE_ID, setting } from '../../util.mjs';
import { inCrisis, targetData, HAZARD_STATUS } from '../../fu.mjs';
import { members as combatants } from '../../state/combat.mjs';
import { receita, temPeca, golpe } from './receita.mjs';
import { isActiveGM } from '../../core/bus.mjs';

/** O alvo se encaixa no bônus do Caçador: ferido, com alguma condição ou já tendo agido nesta rodada. */
function exposed(target, against, combat) {
  if (against === 'crise') return inCrisis(target);
  if (against === 'condicao') return Object.keys(HAZARD_STATUS).some((k) => target?.statuses?.has(k));
  if (against !== 'agiu') return false;
  const c = combatants(combat).find((x) => x.actor === target || x.actor?.uuid === target?.uuid);
  return !!c && !!combat.system?.rounds?.[combat.round]?.includes(c.id);
}
const ATTACKS = ['basic', 'weapon', 'customWeapon'];
export function forgeDamage(ctx) {
  const a = ctx.sourceActor;
  const b = globalThis.game?.combat;
  fieldDamage(ctx, b);
  if (ATTACKS.includes(ctx.item?.type) && temPeca(ctx.actor, 'armadura') && !inCrisis(ctx.actor)) ctx.addBonus('Armadura especial', -5);
  if (golpe(a, ctx.item) !== 0) return;
  const r = receita(a);
  const counter = enhanced(ctx, b);
  if (counter) ctx.addBonus('Guarda aprimorada', 5);
  if (exposed(ctx.actor, r.contra, b)) ctx.addBonus({ crise: 'Caçador · alvo em Crise', condicao: 'Caçador · alvo com condição', agiu: 'Caçador · alvo já agiu' }[r.contra], 5);
  if (r.pecas.includes('humor') && inCrisis(a)) ctx.addBonus('Mau humor · Crise', 5);
  const veteran = r.nivel >= 30 && ((r.funcao === 'hunter' && inCrisis(a)) || (r.funcao === 'saboteur' && !inCrisis(a)));
  if (ctx.affinity === 1 && (counter || r.pecas.includes('ignora') || veteran)) {
    ctx.modifiers.delete('affinity');
    ctx.affinity = 0;
    ctx.affinityMessage = 'FU.ChatApplyDamageResistantIgnored';
  }
}
const marker = (e) => e.flags?.[MODULE_ID]?.ambush;
export async function syncAmbush(a, first) {
  if (!a) return;
  const on = first && temPeca(a, 'emboscada');
  const own = Array.from(a.effects ?? []).filter(marker);
  if (!on && own.length)
    await a.deleteEmbeddedDocuments(
      'ActiveEffect',
      own.map((e) => e.id),
    );
  if (on && !own.length)
    await a.createEmbeddedDocuments('ActiveEffect', [
      {
        name: 'Emboscada · DES ↑',
        img: 'systems/projectfu/styles/static/statuses/DexUp.webp',
        flags: { [MODULE_ID]: { ambush: true } },
        system: {
          changes: [{ key: 'system.attributes.dex', type: 'projectfu.apply', value: 'upgrade' }],
          duration: { event: 'endOfScene' },
        },
      },
    ]);
}
const members = (c) =>
  Array.from(c?.combatants ?? [])
    .map((x) => x.actor)
    .filter(Boolean);
let previous = new Map(),
  work = Promise.resolve();
async function reconcile(extra) {
  const current = new Map();
  for (const c of game.combats)
    for (const a of members(c)) {
      current.set(a.uuid, {
        a,
        first: current.get(a.uuid)?.first || (c.started && c.round === 1 && setting('enabled') !== false),
      });
    }
  const all = new Map([...previous, ...extra.map((a) => [a.uuid, { a }]), ...current]);
  previous = current;
  for (const [id, { a }] of all)
    try {
      await syncAmbush(a, current.get(id)?.first);
      if (!current.has(id) || !Array.from(game.combats).some((c) => c.started && members(c).some((m) => m.uuid === id))) {
        const expired = Array.from(a.effects ?? []).filter((e) => e.flags?.[MODULE_ID]?.noHealing);
        if (expired.length)
          await a.deleteEmbeddedDocuments(
            'ActiveEffect',
            expired.map((e) => e.id),
          );
      }
    } catch (err) {
      console.error('OtherSide | Emboscada', err);
    }
}
const pending = new Map();
async function blockHealing(target, combat) {
  const old = Array.from(target.effects ?? []).find((e) => e.flags?.[MODULE_ID]?.noHealing);
  const interval = combat.isTurnStarted && combat.combatant?.actor?.uuid === target.uuid ? 2 : 1;
  const duration = { event: 'endOfTurn', tracking: 'self', interval, remaining: interval };
  if (old) return old.update({ 'system.duration': duration, disabled: false });
  return target.createEmbeddedDocuments('ActiveEffect', [
    {
      name: 'Recuperação de PV bloqueada',
      img: 'icons/svg/blood.svg',
      flags: { [MODULE_ID]: { noHealing: true } },
      system: {
        duration,
        changes: [{ key: 'system.multipliers.incomingRecovery.hp', type: 'override', value: '0', priority: 100 }],
      },
    },
  ]);
}

export async function react(msg, combat, resolve) {
  const f = msg.flags?.projectfu,
    list = members(combat);
  if (!f || !combat?.started) return;
  const c = f.Check;
  const find = (id) => list.find((a) => a.uuid === id);
  const free = async (a, enemy) => {
    const item = Array.from(a.items ?? []).find((i) => golpe(a, i) === 0);
    if (locked(combat,Array.from(combat.combatants).find(t=>t.actor===a)) || !item || a.system.resources.hp.value <= 0 || enemy.system.resources.hp.value <= 0) return;
    await game.projectfu.Checks.accuracyCheck(a, item, (check) => {
      const config = game.projectfu.CheckConfiguration.configure(check);
      config.setHrZero(true);
      config.setTargets([targetData(enemy)]);
      check.additionalData.othersideBait = true;
    });
  };
  if (f.Damage != null && f.Source) {
    const a = Array.from(combat.combatants).find((x) =>
      msg.speaker?.token ? x.tokenId === msg.speaker.token : x.actor?.id === msg.speaker?.actor,
    )?.actor;
    const queue=pending.get(a?.uuid) ?? [];
    const index=queue.findIndex(p=>p.combat===combat.id && p.round===combat.round &&
      (!p.check || !f.Source.checkId || p.check===f.Source.checkId) &&
      p.item===f.Source.itemUuid && p.source===f.Source.actorUuid);
    if(index>=0){
      const [p]=queue.splice(index,1);
      if(!queue.length)pending.delete(a.uuid);
      const enemy = find(p.source);
      if (enemy && temPeca(a, 'isca')) await free(a, enemy);
    }
  }
  if (c?.type !== 'accuracy' || !c.itemUuid || !Number.isFinite(c.result)) return;
  const a = find(c.actorUuid);
  if (!a || (!msg.author?.isGM && !a.testUserPermission?.(msg.author, 'OWNER'))) return;
  const item = resolve(c.itemUuid);
  if (!item || item.actor?.uuid !== a.uuid) return;
  await resolveBasic(combat,a,item,c);
  const r = receita(a),
    slot = golpe(a, item),
    ad = c.additionalData;
  if (slot === 0 && r.pecas.includes('recuperaPM')) {
    const mp = a.system.resources.mp;
    if (mp.value < mp.max)
      await a.update({ 'system.resources.mp.value': Math.min(mp.max, mp.value + (r.nivel >= 30 ? 20 : 10)) });
  }
  for (const t of ad?.targets ?? []) {
    const target = find(t.uuid);
    if (!target || target === a) continue;
    if (t.result === 'hit' && slot === 1 && r.pecas.includes('forteSabota') && r.impede === 'cura') await blockHealing(target, combat);
    if (t.result === 'hit' && slot === 0) {
      if (r.cond && !target.statuses?.has(r.cond)) await target.toggleStatusEffect(r.cond, { active: true });
      for (const [key, amount] of Object.entries(r.tira ?? {})) {
        const had = target.system.resources[key]?.value;
        if (had > 0) await target.update({ [`system.resources.${key}.value`]: Math.max(0, had - amount) });
      }
    }
    if (!temPeca(target, 'isca') || ad.othersideBait) continue;

    if (c.result % 2 !== 0 || !(item.system.type?.value === 'melee' || ad.traits?.includes?.('melee'))) continue;
    if (t.result === 'miss') await free(target, a);
    else if(t.result==='hit'){
      const queue=(pending.get(target.uuid)??[]).filter(p=>p.combat===combat.id && p.round===combat.round);
      if(c.id && queue.some(p=>p.check===c.id && p.source===a.uuid && p.item===item.uuid))continue;
      queue.push({check:c.id,source:a.uuid,item:item.uuid,combat:combat.id,round:combat.round});
      pending.set(target.uuid,queue);
    }
  }
}
export function initForge() {
  initPowers();
  Hooks.on('projectfu.pipelines.damage.preCalculate', (ctx) => {
    if (setting('enabled') !== false) forgeDamage(ctx);
  });
  const queue = (extra = []) => {
    if (isActiveGM()) work = work.then(() => reconcile(extra)).catch((e) => console.error('OtherSide | Forja', e));
  };
  for (const h of ['canvasReady', 'createCombatant', 'updateCombat', 'combatStart', 'combatRound', 'updateUser'])
    Hooks.on(h, () => queue());
  Hooks.on('deleteCombatant', (c) => queue(c.actor ? [c.actor] : []));
  Hooks.on('deleteCombat', (c) => {
    pending.clear();
    queue(members(c));
  });
  Hooks.on('createChatMessage', (msg) => {
    if (isActiveGM() && setting('enabled') !== false)
      serial(()=>react(msg,game.combat,(uuid)=>fromUuidSync(uuid)));
  });
  queue();
}
