/**
 * O que as automações de combate precisam saber de uma criatura da Forja.
 * As fichas novas já guardam isso pronto (flags.forge.receita, escrita por ficha.mjs). As feitas até a 0.23 guardam
 * o rascunho do formulário antigo (flags.forge.draft): aqui ele é traduzido, para os poderes delas continuarem valendo.
 */
import { MODULE_ID } from '../../util.mjs';

const PECA_ANTIGA = {
  collapse: 'colapso', guard: 'guarda', recover: 'recupera', bypass: 'ignora', restore: 'recuperaPM', auraSlow: 'auraCalma',
  ambush: 'emboscada', bait: 'isca', huntStrong: 'forteCacador', disruptStrong: 'forteSabota', slow: 'golpeCond', multi: 'multi',
};
const CHEFE_ANTIGO = {
  life: 'vidaMorte', aura: 'sofrimento', crisis: 'crise', charge: 'catastrofe', binary: 'binario', opposed: 'desgaste', summon: 'convoca', adapt: 'adapta',
};

function traduzir(d) {
  const quick = d.method === 'quick';
  const pecas = (d.skills ?? []).map((k) => PECA_ANTIGA[k]).filter(Boolean);
  if (quick && d.role === 'brute' && d.temper && d.rank !== 'champion') pecas.push('humor');
  const marca = quick && ['sentinel', 'saboteur'].includes(d.role);
  return {
    funcao: quick ? d.role : '', nivel: d.level, pecas, chefe: quick && d.rank === 'champion' ? CHEFE_ANTIGO[d.boss] ?? '' : '',
    cond: marca ? d.onHit ?? 'slow' : pecas.includes('golpeCond') ? 'slow' : '',
    contra: quick && d.role === 'hunter' ? 'crise' : '', impede: 'cura',
    cond4: 'slow', cond5: 'weak', el: 'ice', par: ['ice', 'fire'],
  };
}

export function receita(actor) {
  const f = actor?.flags?.[MODULE_ID]?.forge;
  const r = f?.receita ?? (f?.draft && traduzir(f.draft));
  if (!r) return null;
  // cópia de nível adaptado: os números mudam, as habilidades ficam as do nível original
  return { ...r, nivel: Number(f.adapted ? r.nivel : actor.system.level?.value ?? r.nivel) };
}
export const temPeca = (actor, id) => !!receita(actor)?.pecas.includes(id);

/** Ataque normal (0), forte (1) ou nenhum dos dois (-1). As fichas da 0.7.18 não numeravam os ataques. */
export function golpe(actor, item) {
  if (item?.type !== 'basic' || !receita(actor)) return -1;
  const slot = item.flags?.[MODULE_ID]?.attackSlot;
  if (slot != null) return slot;
  return Array.from(actor.items ?? []).filter((i) => i.type === 'basic').findIndex((i) => i.id === item.id);
}
