/** Poderes comuns em que a regra manda escolher antes de mirar: Tempo Roubado, Cometa e Vulcão. */
import { ATTR, alliesOf, ask, feature, foesOf, has, have, levelOf, partyOf, post, withFeature } from './base.mjs';
import { costOf, targetRule } from '../../fu.mjs';
import { esc, num } from '../../util.mjs';

const everyone = (actor) => [...foesOf(actor), ...partyOf(actor)];
const slow = (a) => !!a.statuses?.has?.('slow');

function stolenTime(actor, item) {
  const sl = levelOf(item);
  const blood = 10 + sl * 5;
  const max = Math.min(sl, Math.floor(have(actor, 'mp') / 5));
  const waiting = (a) => { const c = game.combat?.combatants?.find?.((x) => x.actor?.uuid === a.uuid); return !c || game.combat.countTurnsLeft?.()?.[c.id] !== 0; };
  const picks = [
    ['lento', 'Causar Lento', everyone(actor).filter((a) => !slow(a))],
    ['cura', 'Curar Lento', everyone(actor).filter(slow)],
    ['dano', `Inimigo Lento perde ${blood} PV`, foesOf(actor)],
    ['equipar', 'Ação de Equipamento de graça', everyone(actor)],
    ['turno', 'Aliado age logo depois de você', alliesOf(actor).filter(waiting)],
  ].filter(([, , list]) => list.length);
  return async () => {
    const got = await ask({
      title: item.name, ok: 'Usar', width: 620, text: `Até ${sl} ${sl === 1 ? 'opção' : 'opções'}, 5 PM cada. Cada uma com o seu alvo.`,
      fields: picks.map(([name, label, list]) => ({ name, label, value: '', options: [['', 'Não'], ...list.map((a) => [a.uuid, a.name])] })),
      preview: (v) => {
        const n = picks.filter(([k]) => v[k]).length;
        const foe = v.dano && fromUuidSync(v.dano);
        const stop = !n ? 'Marque pelo menos uma.' : n > max ? (n > sl ? `No máximo ${sl}.` : 'PM insuficiente.') : foe && !slow(foe.actor ?? foe) && v.lento !== v.dano ? `${esc(foe.name)} precisa estar Lento.` : '';
        return { html: `<p><b>${n * 5} PM</b>${stop ? `. ${stop}` : ''}</p>`, ok: !stop };
      },
    });
    if (!got) return null;
    const name = (k) => esc(fromUuidSync(got[k])?.name ?? '');
    const n = picks.filter(([k]) => got[k]).length;
    const text = [
      got.lento && '<p>O alvo sofre: @EFFECT[slow]</p>', got.dano && `<p>O inimigo perde: @LOSS[${blood} hp]</p>`,
      got.cura && `<p>${name('cura')} se cura de Lento.</p>`, got.equipar && `<p>${name('equipar')} pode usar Equipamento de graça.</p>`, got.turno && `<p>${name('turno')} age logo depois de ${esc(actor.name)}.</p>`,
    ].filter(Boolean).join('');
    return {
      target: { rule: 'none', max: 0 }, fixed: null, cost: `${n * 5} PM`,
      run: () => post({
        actor, item, text, skill: true, cost: { resource: 'mp', amount: n * 5 },
        data: { only: { effect: [got.lento].filter(Boolean), loss: [got.dano].filter(Boolean) }, cure: got.cura ? [{ statuses: ['slow'], to: [got.cura] }] : [] },
      }),
    };
  };
}

/** Um alvo com mais dano, ou todos os inimigos. O sistema soma os 20 a mais quando o alvo é um só. */
const oneOrAll = (actor, item, run) => async () => {
  const foes = foesOf(actor);
  const got = await ask({ title: item.name, fields: [{ name: 'modo', label: 'Quem atinge', value: foes.length > 1 ? 'todos' : 'um', options: [['um', 'Uma criatura, 20 de dano a mais'], ['todos', 'Todos os inimigos', foes.length < 2]] }] });
  if (!got) return null;
  return got.modo === 'todos' ? { target: { rule: 'none', max: 0 }, fixed: foes, run } : { target: { rule: 'single', max: 1 }, offensive: true, run };
};

/** Matemágica: o feitiço de uma criatura pega todas as que têm aquele dado naquele atributo, pelo dobro do custo. */
const mathemagic = (actor, item, run, skill) => async () => {
  const all = everyone(actor);
  const price = num(costOf(item)?.amount);
  const fits = (v) => all.filter((a) => num(a.system?.attributes?.[v.attr]?.current) === Number(v.dado));
  const poor = have(actor, 'mp') < price * 2;
  const got = await ask({
    title: item.name, width: 600,
    fields: [
      { name: 'modo', label: 'Alvos', value: 'um', options: [['um', 'Uma criatura'], ['conta', `${skill.name}: todas com o mesmo dado (${price * 2} PM)`, poor]] },
      { name: 'attr', label: 'Atributo', value: 'dex', options: Object.entries(ATTR) }, { name: 'dado', label: 'Dado', value: '8', options: [6, 8, 10, 12].map((n) => [n, `d${n}`]) },
    ],
    preview: (v) => {
      if (v.modo === 'um') return { html: '<p>O alvo vem na próxima tela.</p>', ok: true };
      const list = fits(v);
      return { html: `<p><b>${price * 2} PM</b>. ${list.length ? `Atinge ${list.map((a) => esc(a.name)).join(', ')}, aliados inclusive.` : 'Ninguém em cena tem esse dado.'}</p>`, ok: list.length > 0 };
    },
  });
  if (!got) return null;
  if (got.modo === 'um') return { run };
  const targets = fits(got);
  const costs = [{ name: skill.name, resource: 'mp', amount: price, note: 'O custo do feitiço dobra.' }];
  return { target: { rule: 'none', max: 0 }, fixed: targets, cost: `${price * 2} PM`, run: () => withFeature(item, feature(actor, targets, { bare: true, costs }), () => run(targets)) };
};

/** A escolha de antes da mira deste item, ou nada. */
export function choiceOf(actor, item, run) {
  const fuid = item.system?.fuid;
  const is = (code, names) => fuid === code || new RegExp(`^(${names})$`, 'i').test(String(item.name).trim());
  if (item.type === 'skill' && is('stolen-time', 'tempo roubado|stolen time')) return stolenTime(actor, item);
  if (item.type === 'spell' && (is('comet', 'cometa|comet') || is('volcano', 'vulcão|volcano'))) return oneOrAll(actor, item, run);
  const math = item.type === 'spell' && targetRule(item).rule === 'single' && num(costOf(item)?.amount) > 0 && has(actor, 'mathemagic', 'matemágica|mathemagic');
  if (math) return mathemagic(actor, item, run, math);
  return null;
}
