import { turnKey } from '../state/combat.mjs';
import { missing, wrap } from '../core/patches.mjs';
import { quiet } from '../core/log.mjs';
import { num, warn } from '../util.mjs';

let pendingTargets = null;
let lastUse = null;
let timer;

/** Monta os dados de alvo no formato do FU (helpers/targeting.mjs constructData). */
export function targetData(actor) {
  const d = actor.system?.derived ?? {};
  const at = actor.system?.attributes ?? {};
  return {
    name: actor.name,
    uuid: actor.uuid,
    link: actor.link,
    result: 'none',
    def: num(d.def?.value),
    mdef: num(d.mdef?.value),
    defenses: {
      def: num(d.def?.value),
      mdef: num(d.mdef?.value),
      dex: num(at.dex?.current),
      ins: num(at.ins?.current),
      mig: num(at.mig?.current),
      wlp: num(at.wlp?.current),
    },
    isOwner: actor.isOwner,
  };
}

/**
 * O FU pega os alvos de game.user.targets (só tokens). Heróis sem token não podem ser alvo assim.
 * Trocamos "alvos padrão" pelos alvos escolhidos na interface enquanto a ação estiver em andamento.
 */
export function patchTargets() {
  const cfg = game.projectfu?.CheckConfiguration;
  if (!cfg?.configure) return missing('fu.setDefaultTargets', 'CheckConfiguration do FU não encontrado: alvos sem token não vão funcionar');
  let proto;
  try {
    proto = Object.getPrototypeOf(cfg.configure({ additionalData: {}, modifiers: [] }));
  } catch (err) {
    return missing('fu.setDefaultTargets', `não consegui ler CheckConfigurer: ${err?.message ?? err}`);
  }
  wrap('fu.setDefaultTargets', proto, 'setDefaultTargets', (original) => function (...args) {
    const p = pendingTargets;
    const check = this.check;
    if (p && p.until > Date.now() && p.turn === turnKey(game.combat) &&
        (!check?.actorUuid || check.actorUuid === p.actor) &&
        (!check?.itemUuid || check.itemUuid === p.item)) {
      try {
        const result = this.setTargets(p.actors.map(targetData));
        if (p.prompt) pendingTargets = null;
        return result;
      } catch (err) {
        warn('alvos', err);
      }
    }
    return original.apply(this, args);
  });
}

/** Marca também os tokens (quando existem) para os efeitos visuais de outros módulos. */
function markTokens(actors) {
  try {
    const want = new Set(actors.map((a) => a.uuid));
    const tokens = canvas?.tokens?.placeables ?? [];
    for (const t of tokens) {
      const on = !!t.actor && want.has(t.actor.uuid);
      if (on !== t.isTargeted) t.setTarget(on, { releaseOthers: false });
    }
  } catch (err) {
    quiet('fu: sem canvas', err);
  }
}

/** Solta todos os alvos marcados deste usuário (o FU e outros módulos leem game.user.targets). */
export function clearTargets() {
  pendingTargets = null;
  lastUse = null;
  clearTimeout(timer);
  unmark();
}

function unmark() {
  try {
    for (const t of [...(game.user.targets ?? [])]) t.setTarget?.(false, { releaseOthers: false, groupSelection: true });
  } catch (err) {
    quiet('fu: sem canvas', err);
  }
}

// A janela de Estudo/Impedimento pode resolver depois do clique. Nunca deixar
// seu alvo passar para outro ator, item, turno ou rolagem posterior.
function begin(actor, targets, item, prompt = false) {
  clearTimeout(timer);
  const action = {
    actor: actor.uuid ?? actor.id, item: item?.uuid, turn: turnKey(game.combat),
    actors: targets ?? [], prompt, at: Date.now(), until: Date.now() + 120000,
  };
  lastUse = action;
  pendingTargets = targets ? action : null;
  markTokens(action.actors);
  return action;
}

export function recentTargets(actor, item) {
  if (!lastUse || !actor || lastUse.actor !== (actor.uuid ?? actor.id) ||
      (item?.uuid && lastUse.item !== item.uuid) || lastUse.turn !== turnKey(game.combat) ||
      Date.now() - lastUse.at > 20000) return [];
  return lastUse.actors;
}

export async function useItem(actor, item, targets = null) {
  if (!item) return;
  const action = begin(actor, targets, item);
  try {
    await item.roll();
  } catch (err) {
    warn('roll', err);
    ui.notifications.error(`Não consegui usar ${item.name} (veja o console, F12).`);
  } finally {
    if (pendingTargets === action) pendingTargets = null;
    if (lastUse === action) timer = setTimeout(() => {
      if (lastUse === action) unmark();
    }, 2500);
  }
}

export async function basicAction(actor, kind, targets = null) {
  const Handler = game.projectfu?.ActionHandler;
  if (!Handler) return ui.notifications.error('Ações do FU não encontradas.');
  const action = begin(actor, targets, null, kind === 'study' || kind === 'hinder');
  try {
    await new Handler(actor).handleAction(kind);
  } catch (err) {
    warn('action', kind, err);
  } finally {
    // O ActionHandler 5.0.1 aguarda a janela e o teste. Se a janela foi
    // cancelada, nenhum teste consumiu a seleção.
    if (pendingTargets === action) {
      pendingTargets = null;
      if (action.prompt && lastUse === action) clearTargets();
    }
  }
}
