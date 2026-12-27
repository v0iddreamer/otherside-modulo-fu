/**
 * Testes da cena de viagem, rolados na tela de cada jogador pelo sistema: líder, apoios e tentativas no relógio.
 * O resultado volta marcado na mensagem do chat; quem lê e grava é o mestre responsável (viagem.mjs).
 */
import { checkOutcome } from '../../fu.mjs';
import { askBond } from '../combat/initiative.mjs';

const MARCA = 'oscJornada';
const APOIO = 10;
export const ATRIBUTOS = { dex: 'DES', ins: 'AST', mig: 'VIG', wlp: 'VON' };
export const nomeDoTeste = (attrs) => attrs.map((a) => ATRIBUTOS[a]).join(' + ');

const bom = (r) => r.ok;
/** +1 por apoio que passou e só o Laço mais forte entre eles. */
export function ajuda(cena) {
  const list = cena.rolls.filter((r) => r.papel === 'apoio' && bom(r));
  return { count: list.length, bond: Math.max(0, ...list.map((r) => Number(r.bond) || 0)) };
}

const rolando = new Set();
/** papel: 'lider', 'apoio' ou 'relogio'. */
export async function rolar(cena, actor, papel) {
  const { Checks, CheckConfiguration } = game.projectfu ?? {};
  if (!Checks?.attributeCheck || !CheckConfiguration?.configure) throw Error('Teste do FU não encontrado.');
  if (rolando.has(actor.id)) return;
  rolando.add(actor.id);
  try {
    const [primary, secondary] = cena.attrs;
    const bond = papel === 'apoio' ? await askBond(actor, game.actors.get(cena.lead)) : 0;
    const prepara = (check, nd) => {
      check.primary = primary;
      check.secondary = secondary;
      check.additionalData[MARCA] = { id: cena.uid, actor: actor.id, papel, bond };
      CheckConfiguration.configure(check).setDifficulty(nd).setLabel?.(cena.title);
    };
    if (papel === 'apoio') {
      await Checks.supportCheck(actor, (check) => {
        prepara(check, APOIO);
        check.generateOpportunity = false;
        check.additionalData.supportCheck = { groupCheck: cena.uid, bond: [] };
      });
      return;
    }
    const mais = papel === 'lider' ? ajuda(cena) : { count: 0, bond: 0 };
    await Checks.attributeCheck(actor, { primary, secondary }, null, (check) => {
      prepara(check, cena.nd);
      if (mais.count) check.modifiers.push({ label: 'Apoios', value: mais.count });
      if (mais.bond) check.modifiers.push({ label: 'Laço mais forte', value: mais.bond });
    });
  } finally {
    rolando.delete(actor.id);
  }
}

/** Lê uma mensagem do chat. Devolve { id, actor, papel, total, ok, bond } se for um teste da viagem. */
export function lerTeste(msg) {
  const m = msg.flags?.projectfu?.Check?.additionalData?.[MARCA];
  const o = m && checkOutcome(msg);
  return o ? { id: m.id, actor: m.actor, papel: m.papel, bond: Number(m.bond) || 0, total: o.total, ok: !!o.pass } : null;
}
