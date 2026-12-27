/** Poderes comuns em que a regra manda escolher antes de mirar: Tempo Roubado, Cometa e Vulcão. */
import { alliesOf, ask, foesOf, have, levelOf, partyOf, post } from './base.mjs';
import { esc } from '../../util.mjs';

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

/** A escolha de antes da mira deste item, ou nada. */
export function choiceOf(actor, item, run) {
  const fuid = item.system?.fuid;
  const is = (code, names) => fuid === code || new RegExp(`^(${names})$`, 'i').test(String(item.name).trim());
  if (item.type === 'skill' && is('stolen-time', 'tempo roubado|stolen time')) return stolenTime(actor, item);
  if (item.type === 'spell' && (is('comet', 'cometa|comet') || is('volcano', 'vulcão|volcano'))) return oneOrAll(actor, item, run);
  return null;
}
