/** Canção-tema do Bardo: um efeito na ficha guarda a escala enquanto ela toca, e acaba pelas regras do poder. */
import { MODULE_ID } from '../../util.mjs';
import { fail } from '../../core/log.mjs';
import { turnKey } from '../../state/combat.mjs';
import { DMG, partyOf } from './base.mjs';

const flagOf = (e) => e.flags?.[MODULE_ID]?.canto ?? null;
const songOn = (actor) => Array.from(actor.effects ?? []).find((e) => flagOf(e)) ?? null;
/** A canção que toca no grupo: a metade do custo vale para todo aliado que canta. */
export const playing = (actor) => { const e = partyOf(actor).map(songOn).find(Boolean); return e ? flagOf(e).type : null; };
export const mine = (actor) => { const e = songOn(actor); return e ? flagOf(e).type : null; };

/** Depois de cada verso: outra escala encerra a canção; a mesma a mantém; `start` começa. */
export async function follow(actor, type, start) {
  const now = songOn(actor);
  if (now && flagOf(now).type !== type) await now.delete();
  else if (now) return void await now.update({ [`flags.${MODULE_ID}.canto.turn`]: turnKey(game.combat) });
  if (!start) return;
  // só uma canção-tema toca por vez; a de um aliado sai se a ficha dele for sua, senão o mestre tira
  for (const a of partyOf(actor)) if (a !== actor && a.isOwner) await songOn(a)?.delete();
  await actor.createEmbeddedDocuments('ActiveEffect', [{
    name: `Canção-tema (${DMG[type]})`, img: 'icons/svg/sound.svg', flags: { [MODULE_ID]: { canto: { type, turn: turnKey(game.combat) } }, projectfu: { Source: { name: 'Canção-tema', actorUuid: actor.uuid } } },
    system: {
      duration: { event: 'endOfScene', tracking: 'self', interval: 1, remaining: 1 },
      changes: [{ key: `system.affinities.${type}`, type: 'projectfu.apply', value: 'upgrade' }, { key: `system.bonuses.damage.${type}`, type: 'add', value: '5' }],
    },
  }]);
}

export function initThemeSong() {
  Hooks.on('projectfu.events.combat', (event, register) => {
    const actor = event.type === 'FU.EndOfTurn' ? event.actor : null;
    const song = actor && songOn(actor);
    // terminou o turno sem cantar: a canção para
    if (song && flagOf(song).turn !== turnKey(game.combat)) register(() => song.delete().catch((err) => fail('canção-tema', err)));
  });
}
