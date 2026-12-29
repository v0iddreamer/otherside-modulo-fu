/**
 * Estudo (LB pp. 70 e 319): cada herói testa uma vez por ficha, mesmo que a criatura apareça de novo.
 * Outras perguntas continuam livres, e uma nova forma pode ser estudada outra vez.
 * O resultado fica na ficha do herói: flags.estudos = { <ficha>: total }.
 */
import { MODULE_ID, esc, num } from '../../util.mjs';
import { quiet } from '../../core/log.mjs';
import { Janela } from '../leque/janela.mjs';

/** A mesma ficha em todas as cópias: a origem no compêndio ou, sem ela, a ficha da barra lateral. */
export const sheetKey = (actor) => String(actor?._stats?.compendiumSource ?? '').split('.').pop() || actor?.id || '';
const all = (hero) => hero?.getFlag?.(MODULE_ID, 'estudos') ?? {};
export const studied = (hero, target) => all(hero)[sheetKey(target)] ?? null;
const write = (hero, patch) => hero.setFlag(MODULE_ID, 'estudos', { ...all(hero), ...patch });

/** Esquece o estudo desta ficha: a criatura mudou de forma. */
export async function forgetStudy(target, heroes) {
  for (const h of heroes) if (studied(h, target) !== null) await write(h, { [sheetKey(target)]: null });
}

/** Antes do teste: avisa se a ficha já foi estudada. false: a pessoa desistiu. */
export async function mayStudy(hero, targets) {
  const known = (targets ?? []).filter((t) => t?.type === 'npc' && studied(hero, t) !== null);
  if (hero?.type !== 'character' || !known.length) return true;
  const list = known.map((t) => `${esc(t.name)} (${num(studied(hero, t))})`).join(', ');
  const rest = targets.length > known.length ? ' As outras criaturas recebem o resultado normalmente.' : '';
  const go = await Janela.wait({
    window: { title: 'Já estudada' },
    content: `<p>${esc(hero.name)} já estudou ${list}. O teste pela ficha vale uma vez por herói.${rest}</p><p>Ainda dá para perguntar outra coisa ao mestre, como desejos e motivações.</p>`,
    buttons: [
      { action: 'other', label: 'Perguntar outra coisa', default: true },
      { action: 'form', label: 'Mudou de forma' },
      { action: 'back', label: 'Voltar' },
    ],
    rejectClose: false,
  });
  if (go === 'form') for (const t of known) await forgetStudy(t, [hero]);
  return go === 'other' || go === 'form';
}

/** Um Estudo chegou: guarda o primeiro resultado e devolve só as fichas que ele revela agora. */
export function rememberStudy(hero, targets, result) {
  if (hero?.type !== 'character') return targets;
  const fresh = targets.filter((t) => t.type !== 'npc' || studied(hero, t) === null);
  const patch = Object.fromEntries(fresh.filter((t) => t.type === 'npc').map((t) => [sheetKey(t), num(result)]));
  if (Object.keys(patch).length) write(hero, patch).catch((err) => quiet('estudo: guardar', err));
  return fresh;
}

let asked = false;
/** Na edição brasileira as faixas são 7/10/13; o ProjectFU vem com 10/13/16. Pergunta uma vez por carregamento. */
export async function checkTiers() {
  if (asked || !game.user.isGM) return;
  try {
    if (game.settings.get('projectfu', 'useRevisedStudyRule')) return;
  } catch (err) {
    return quiet('estudo: sem a regra', err);
  }
  asked = true;
  const yes = await Janela.confirm({
    window: { title: 'Faixas do Estudo' },
    content: '<p>O sistema está revelando as fichas com 10, 13 e 16. No Livro Básico (p. 319) as faixas são 7, 10 e 13.</p><p>Usar as faixas do livro neste mundo?</p>',
    rejectClose: false,
  });
  if (yes) await game.settings.set('projectfu', 'useRevisedStudyRule', true);
}
