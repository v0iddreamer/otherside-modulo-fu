/**
 * Resumo das últimas rodadas: o que o chat já mostrou a esta pessoa, em poucas linhas, para ninguém precisar abri-lo.
 *
 * A fonte é só o chat. Cada mensagem leva a rodada em que nasceu (marca) e o resumo é refeito das mensagens a cada
 * desenho: desfazer, Proteger, nova rolagem e recarregar a página não deixam nada velho na tela.
 * Sigilo: mensagem que a pessoa não vê não entra, e criatura oculta no rastreador aparece como ??? e sem o golpe.
 */
import { MODULE_ID, esc, num, setting, streamOn, visibleAction } from '../../util.mjs';
import { members } from '../../state/combat.mjs';

/** Rodadas à vista, contando a atual, e quantas mensagens do fim do chat são lidas. */
const ROUNDS = 3;
const SCAN = 150;
const SKIP = new Set(['initiative', 'support', 'group']);
const UNIT = { hp: 'PV', mp: 'PM', ip: 'PI', fp: 'PF' };
const VEIL = '???';

const fu = (msg) => msg.flags?.projectfu ?? {};
const same = (a, b) => !!a && !!b && a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
const text = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const upper = (s) => String(s ?? '').toLocaleUpperCase('pt-BR');

/** O que só existe no HTML da mensagem. O texto não muda depois de criado, a não ser com Proteger. */
const read = new WeakMap();
function parts(msg) {
  const old = read.get(msg);
  if (old?.content === msg.content) return old;
  const dom = new DOMParser().parseFromString(msg.content ?? '', 'text/html');
  const a = dom.querySelector('a[data-action^="revertResource"], a[data-action="removeEffect"], a[data-action="revertDamage"]');
  const strong = [...(dom.querySelector('section')?.querySelectorAll('strong') ?? [])].map(text);
  const out = { content: msg.content, act: a?.dataset.action ?? '', data: { ...a?.dataset }, strong, type: text(dom.querySelector('.inline-damage')) };
  read.set(msg, out);
  return out;
}

/** A pessoa desta tela pode ver a mensagem? A transmissão nunca mostra sussurro, mesmo aberta no login do mestre. */
const allowed = (msg) => visibleAction(msg) && !(streamOn() && msg.whisper?.length);

/** Afinidade que mudou o dano, pelo rótulo que o sistema põe na mensagem. */
function affinity(msg) {
  const is = (k) => same(msg.flavor, game.i18n?.localize?.(`FU.Affinity${k}`));
  return is('Resistance') ? 'RESISTIU' : is('Vulnerable') ? 'VULNERÁVEL' : is('Immune') ? 'IMUNE' : is('Absorption') ? 'ABSORVEU' : '';
}

/** @returns {{ round, who, act, crit, fumble, total, costs: string[], rows: {name, out, notes: string[]}[] }[]} da mais antiga à mais nova */
export function recap(combat) {
  if (!combat?.started) return [];
  const units = members(combat);
  const secret = !game.user.isGM || streamOn();
  const byUuid = (uuid) => units.find((c) => c.actor.uuid === uuid);
  const speaker = ({ token, actor } = {}) => units.find((c) => (token ? c.tokenId === token : c.actor.id === actor));
  /** Quem é, sem entregar criatura oculta. */
  const person = (c, uuid, fallback) => ({ uuid: c?.actor.uuid ?? uuid ?? fallback, name: c ? c.token?.name ?? c.actor.name : fallback || '', veiled: !!(c?.hidden && secret) });

  const list = [];
  const open = (msg, who, act, extra = {}) => {
    const entry = { round: num(msg.flags[MODULE_ID].round), who, act, costs: [], rows: [], ...extra };
    list.push(entry);
    return entry;
  };
  const row = (entry, who) => {
    let r = entry.rows.find((x) => x.who.uuid === who.uuid);
    if (!r) entry.rows.push((r = { who, out: '', notes: [] }));
    return r;
  };
  const last = (fn) => list.findLast(fn);

  for (const msg of Array.from(game.messages?.contents ?? game.messages ?? []).slice(-SCAN)) {
    const mark = msg.flags?.[MODULE_ID];
    if (mark?.combat !== combat.id || num(mark.round) <= num(combat.round) - ROUNDS || !allowed(msg)) continue;
    const f = fu(msg);
    if (f.RevertedAction?.length) continue;
    const c = speaker(msg.speaker);
    const me = person(c, null, msg.speaker?.alias);

    if (f.Check || f.Item) {
      const check = f.Check;
      if (check && SKIP.has(check.type)) continue;
      const item = f.Item ? fromUuidSync(f.Item) : null;
      const who = check?.actorUuid ? person(byUuid(check.actorUuid), check.actorUuid, msg.speaker?.alias) : me;
      const targets = check?.additionalData?.targets ?? [];
      // nova rolagem do mesmo teste: vale a última, com o custo que já tinha saído
      const before = check?.id && list.findIndex((x) => x.check === check.id);
      const old = before >= 0 ? list.splice(before, 1)[0] : null;
      const entry = open(msg, who, item?.name ?? 'Teste', { check: check?.id, item: f.Item, crit: !!check?.critical, fumble: !!check?.fumble, costs: old?.costs ?? [], total: check && !targets.length ? check.result : null });
      for (const t of targets) row(entry, person(byUuid(t.uuid), t.uuid, t.name)).out = t.result === 'hit' ? 'ACERTO' : t.result === 'miss' ? 'ESQUIVOU' : '';
      continue;
    }

    if (f.Damage != null) {
      const src = f.Source ?? {};
      const from = src.checkId && last((x) => x.check === src.checkId);
      const entry = from || last((x) => src.itemUuid && x.item === src.itemUuid && x.who.uuid === src.actorUuid)
        || open(msg, person(byUuid(src.actorUuid), src.actorUuid, ''), src.name ?? 'Dano');
      const { data, type } = parts(msg);
      const aff = affinity(msg);
      const r = row(entry, me);
      r.hurt = aff !== 'ABSORVEU';
      r.notes.push([`${r.hurt ? '−' : '+'}${f.Damage} ${UNIT[data.resource?.toLowerCase()] ?? 'PV'}`, upper(type)].filter(Boolean).join(' '), ...(aff ? [aff] : []));
      continue;
    }

    const { act, data, strong } = parts(msg);
    if (act.startsWith('revertResource')) {
      const from = strong.at(-1) ?? '';
      const loss = act.endsWith('Loss');
      const who = person(byUuid(data.uuid) ?? c, data.uuid, me.name);
      const value = `${loss ? '−' : '+'}${data.amount} ${UNIT[data.resource] ?? upper(data.resource)}`;
      const entry = last((x) => same(x.act, from));
      if (entry && loss && entry.who.uuid === who.uuid) entry.costs.push(value);
      else if (entry) row(entry, who).notes.push(value);
      else open(msg, who, same(from, who.name) ? '' : from).costs.push(value);
    } else if (act === 'removeEffect') {
      const who = person(byUuid(data.actorId) ?? c, data.actorId, me.name);
      const from = (strong[1] ?? '').replace(/\.$/, '').trim();
      const entry = last((x) => same(x.act, from));
      if (entry) row(entry, who).notes.push(upper(data.name));
      else open(msg, who, data.name);
    } else if (!Object.keys(f).length && c) {
      // dano reduzido a zero: o sistema só deixa uma frase, sem marca
      const none = (x) => same(msg.content, game.i18n?.format?.('FU.ChatApplyDamageNone', { actor: c.actor.name, from: x.act }));
      const entry = last(none);
      if (entry) row(entry, me).notes.push('SEM DANO');
    }
  }
  return list.map(shown).filter(Boolean);
}

/** Tira o que a pessoa não pode ver e junta quem teve o mesmo desfecho numa linha só. */
function shown({ round, who, act, crit, fumble, total, costs, rows }) {
  const lines = [];
  for (const r of rows) {
    if (r.who.veiled) continue;
    const say = r.notes.length ? r.notes : [r.out];
    const key = say.join(' · ');
    const twin = lines.find((x) => x.key === key);
    if (twin) twin.names.push(r.who.name);
    else lines.push({ key, names: [r.who.name], say: say.filter(Boolean), miss: r.out === 'ESQUIVOU' });
  }
  for (const l of lines) if (l.names.length > 1) l.say = l.say.map((s) => (s === 'ESQUIVOU' ? 'ESQUIVARAM' : s));
  if (who.veiled) return lines.length ? { round, who: VEIL, act: '', costs: [], lines } : null;
  return { round, who: who.name, act, crit, fumble, total, costs, lines };
}

/** O miolo do painel: rodadas separadas, a mais nova embaixo, como no chat. */
export function recapHtml(list) {
  let round = null;
  return list.map((x) => {
    const head = x.round === round ? '' : `<h5>Rodada ${x.round}</h5>`;
    round = x.round;
    const flair = x.crit ? ' · CRÍTICO!' : x.fumble ? ' · FALHA CRÍTICA' : '';
    const lines = x.lines.map((l) => `<span class="${l.miss ? 'lq-erro' : ''}"><u>${esc(upper(l.names.join(' + ')))}</u> ${esc(l.say.join(' · '))}</span>`).join('');
    return `${head}<p><b>${esc(upper(x.who))}</b>${x.act ? ` ${esc(upper(x.act))}${flair}` : ''}${x.total != null ? ` <b>${esc(x.total)}</b>` : ''}${x.costs.length ? ` <small>${esc(x.costs.join(' '))}</small>` : ''}${lines}</p>`;
  }).join('');
}

/** O resumo para esta tela, ou nada: transmissão ou nenhuma ação ainda. */
export function recapView(combat) {
  if (streamOn()) return null;
  const list = recap(combat);
  return list.length ? { html: recapHtml(list), open: setting('recapOpen') !== false } : null;
}

export function initRecap(refresh) {
  Hooks.on('preCreateChatMessage', (msg) => {
    const combat = game.combat;
    if (combat?.started) msg.updateSource({ flags: { [MODULE_ID]: { combat: combat.id, round: combat.round } } });
  });
  for (const hook of ['createChatMessage', 'updateChatMessage', 'deleteChatMessage']) {
    Hooks.on(hook, () => game.combat?.started && refresh());
  }
}
