import test from 'node:test';
import assert from 'node:assert/strict';
import { groups, initChatEffects, sceneSpells } from '../scripts/features/combat/chat-effects.mjs';

const hooks = {};
globalThis.Hooks = { on: (n, f) => (hooks[n] = f) };
globalThis.fromUuidSync = (u) => ({ barreira: { type: 'spell' }, postura: { type: 'skill' } })[u] ?? null;

const effect = (itemUuid, event) => ({ name: itemUuid, system: { duration: { event } }, flags: { projectfu: { Source: { itemUuid } } } });

test('Dissipar encerra só feitiço com duração de Cena', () => {
  const actor = { effects: [effect('barreira', 'endOfScene'), effect('barreira', 'endOfTurn'), effect('postura', 'endOfScene'), { system: {} }] };
  assert.deepEqual(sceneSpells(actor), [actor.effects[0]]);
});

test('Purificar, Dissipar e Tela em Branco ganham um botão por alvo; outros feitiços ficam como estão', () => {
  initChatEffects();
  const draw = (fuid, name, targets) => {
    const data = { sections: [] }, flags = {};
    hooks['projectfu.renderCheck'](data, { additionalData: { targets } }, { uuid: 'Actor.a' }, { name, uuid: 'i', system: { fuid } }, flags);
    return { html: data.sections.map((s) => s.content).join(''), on: !!flags.projectfu?.Effects };
  };
  const two = [{ uuid: 'Actor.b', name: 'Bia' }, { uuid: 'Actor.c', name: 'Caio' }];
  const count = (html, action) => html.split(`data-action="${action}"`).length - 1;
  const cleanse = draw('cleanse', 'Cleanse', two);
  assert.deepEqual([count(cleanse.html, 'clearEffect'), count(cleanse.html, 'oscEndSpells'), cleanse.on], [2, 0, true]);
  const dispel = draw('', 'Dissipar', two.slice(0, 1));
  assert.deepEqual([count(dispel.html, 'clearEffect'), count(dispel.html, 'oscEndSpells')], [0, 1]);
  const slate = draw('clean-slate', 'Clean Slate', two);
  assert.deepEqual([count(slate.html, 'clearEffect'), count(slate.html, 'oscEndSpells')], [2, 2]);
  assert.deepEqual(draw('heal', 'Curar', two), { html: '', on: false });
});

test('Atalhos de grupo só aparecem quando juntam mais de uma ficha', () => {
  const r = (uuid, hero) => ({ uuid, hero });
  assert.deepEqual(groups([r('a', true)]), []);
  assert.deepEqual(groups([r('a', true), r('b', true), r('x', false)]).map((g) => [g.id, g.uuids.length]), [['heroes', 2], ['all', 3]]);
});
