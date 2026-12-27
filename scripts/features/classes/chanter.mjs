/** Bardo: um verso junta volume (custo e alcance), tom (efeito) e escala (tipo, condição, atributo e recuperação). */
import { ATTR, COND, DMG, RES, alliesOf, ask, dataOf, dropLines, featuresOf, feature, foesOf, has, have, keepLinks, post, raw, step, SPEND_LINE } from './base.mjs';
import { num } from '../../util.mjs';
import { grantFree } from './free.mjs';
import { follow, mine, playing } from './theme-song.mjs';

const VOLUMES = { low: ['Baixo', 10], medium: ['Médio', 20], high: ['Alto', 30] };
const REACH = { low: 'você ou outra criatura', medium: 'todos os aliados que ouvem você', high: 'todos os inimigos que ouvem você' };
const priceOf = (verse, volume) => num(dataOf(verse).config?.[volume]) || VOLUMES[volume][1];

/** O tom com os dados da chave no lugar dos códigos, só com o efeito que combina com ela. */
export function verseText(tone, key) {
  const k = dataOf(key);
  const say = {
    type: k.damageType, typeLocal: DMG[k.damageType], status: k.status, statusLocal: COND[k.status],
    attribute: k.attribute, attributeLocal: ATTR[k.attribute], resource: k.resource, resourceLocal: RES[k.resource],
  };
  const text = raw(dataOf(tone).description).replace(/@DATA\[key\.(\w+)\]/g, (all, name) => say[name] ?? all);
  const kin = /pfu-(?:energetic|haunting|menacing)-tone-(\w+)/;
  return dropLines(keepLinks(text, (link) => {
    const m = link.match(kin);
    return !m || m[1] === k.attribute || m[1] === k.damageType;
  }), SPEND_LINE);
}

/** O que o verso faz, em uma frase, para conferir antes de cantar. */
function summary(actor, tone, key) {
  const k = dataOf(key);
  const wlp = num(actor.system?.attributes?.wlp?.current);
  const type = k.damageType === 'physical' ? 'físico' : `de ${DMG[k.damageType]}`;
  const says = {
    'calm-tone': `Cada alvo recupera ${wlp * 2 + step(actor, 10, 20, 30)} ${RES[k.resource]}.${k.resource === 'mp' ? ' Quem canta não recupera.' : ''}`,
    'energetic-tone': `Ao passar num teste com ${ATTR[k.attribute]} que mexe num relógio, cada alvo mexe em mais uma seção.`,
    'frantic-tone': `Cada alvo sofre ${wlp * 2 + step(actor, 0, 5, 10)} de dano ${type}.`,
    'haunting-tone': `Cada alvo fica ${COND[k.status]} e perde a Resistência a dano ${type}.`,
    'lively-tone': `${ATTR[k.attribute]} de cada alvo sobe um dado (até d12).`,
    'menacing-tone': `O próximo dano que cada alvo sofrer vira dano ${type}.`,
    'solemn-tone': `Cada alvo se cura de ${COND[k.status]} e ganha Resistência a dano ${type}.`,
  };
  return says[tone.system?.fuid] ?? 'O efeito está escrito no tom, na ficha.';
}

export function chanter(actor) {
  const verse = featuresOf(actor, 'verse')[0];
  const keys = featuresOf(actor, 'key');
  const tones = featuresOf(actor, 'tone');
  if (!verse) return [];
  const mp = have(actor, 'mp');
  const costs = Object.keys(VOLUMES).map((v) => priceOf(verse, v));
  return [{
    key: verse.id, item: verse, name: 'Cantar verso', cost: `${Math.min(...costs)} a ${Math.max(...costs)} PM`, dim: mp < Math.min(...costs) / (playing(actor) ? 2 : 1),
    summary: 'Escolha volume, tom e escala', desc: 'O volume diz quem ouve e quanto custa. O tom diz o que o verso faz. A escala diz o tipo de dano, a condição, o atributo ou a recuperação.',
    ask: async () => {
      if (!keys.length || !tones.length) {
        ui.notifications.warn(`${actor.name} precisa de pelo menos uma escala e um tom na ficha.`);
        return null;
      }
      const chord = has(actor, 'power-chord', 'trilha épica|acorde poderoso|power chord');
      const theme = has(actor, 'theme-song', 'canção tema|canção-tema|música tema|theme song');
      const boosts = [chord && ['chord', 'Trilha Épica: dobra o custo'], chord && ['chordfp', 'Trilha Épica: 1 PF', have(actor, 'fp') < 1], theme && !mine(actor) && ['theme', 'Começar a canção-tema depois deste verso']].filter(Boolean);
      const song = playing(actor);
      const find = (list, id) => list.find((i) => i.id === id);
      const price = (v) => {
        const on = v.boost ?? [];
        return priceOf(verse, v.volume) * (on.includes('chord') ? 2 : 1) / (song && dataOf(find(keys, v.key)).damageType === song ? 2 : 1);
      };
      const got = await ask({
        title: 'Cantar verso', ok: 'Cantar',
        fields: [
          { name: 'volume', label: 'Volume', value: 'low', options: Object.entries(VOLUMES).map(([id, [name]]) => [id, `${name} · ${priceOf(verse, id)} PM`]) },
          { name: 'tone', label: 'Tom', value: (find(tones, dataOf(verse).tone?.id) ?? tones[0]).id, options: tones.map((i) => [i.id, i.name]) },
          { name: 'key', label: 'Escala', value: (find(keys, dataOf(verse).key?.id) ?? keys[0]).id, options: keys.map((i) => [i.id, i.name]) },
          boosts.length && { name: 'boost', label: 'Reforço', multi: boosts.length, options: boosts },
        ].filter(Boolean),
        preview: (v) => {
          const tone = find(tones, v.tone), key = find(keys, v.key);
          const loud = v.volume !== 'low';
          const badChord = !loud && v.boost?.some((b) => b.startsWith('chord'));
          const twice = v.boost?.includes('chord') && v.boost.includes('chordfp');
          const cost = price(v);
          const stop = !tone || !key ? 'Escolha um tom e uma escala.' : badChord ? 'A Trilha Épica pede volume médio ou alto.' : twice ? 'A Trilha Épica se paga uma vez só.' : cost > mp ? `Faltam ${cost - mp} PM.` : '';
          return { html: `<p><b>${cost} PM</b>, atinge ${REACH[v.volume]}.</p>${tone && key ? `<p>${summary(actor, tone, key)}</p>` : ''}${stop ? `<p><b>${stop}</b></p>` : ''}`, ok: !stop };
        },
      });
      return got && sing(actor, verse, { ...got, tone: find(tones, got.tone), key: find(keys, got.key), cost: price(got) });
    },
  }];
}

/** Volume baixo pede a mira; médio e alto já sabem quem ouve. */
function sing(actor, verse, { volume, tone, key, cost, boost = [] }) {
  const fuid = tone.system?.fuid;
  const k = dataOf(key);
  const chord = boost.some((b) => b.startsWith('chord'));
  const run = async (targets) => {
    // PM não volta para quem canta
    const reached = fuid === 'calm-tone' && k.resource === 'mp' ? targets.filter((a) => a.uuid !== actor.uuid) : targets;
    // quem lê a ficha vê o último verso cantado, como na janela do sistema
    dataOf(verse).updateSource?.({ key: key.uuid, tone: tone.uuid });
    const { targets: to } = feature(actor, reached);
    await post({
      actor, item: verse, text: verseText(tone, key), tags: [`Volume ${VOLUMES[volume][0].toLowerCase()}`, tone.name, key.name], targets: reached, trait: 'verse', skill: true,
      cost: { resource: 'mp', amount: cost },
      data: {
        kind: 'verse', targets: to,
        ...(fuid === 'solemn-tone' && COND[k.status] ? { cure: [{ statuses: [k.status] }] } : {}),
        ...(chord ? { extra: [{ id: 'acorde', label: 'Trilha Épica', to: [actor, ...alliesOf(actor)].map((a) => a.uuid) }] } : {}),
        ...(boost.includes('chordfp') ? { costs: [{ name: 'Trilha Épica', resource: 'fp', amount: 1 }] } : {}),
      },
    });
    await follow(actor, k.damageType, boost.includes('theme'));
    const vibrato = volume !== 'high' && has(actor, 'vibrato');
    if (vibrato) grantFree(actor, { name: vibrato.name, hrZero: true });
  };
  const name = `${tone.name} · ${key.name}`;
  const base = { name, cost: `${cost} PM`, summary: summary(actor, tone, key), offensive: ['frantic-tone', 'haunting-tone', 'menacing-tone'].includes(fuid), run };
  if (volume === 'low') return { ...base, target: { rule: 'single', max: 1 } };
  const fixed = volume === 'medium' ? alliesOf(actor) : foesOf(actor);
  if (!fixed.length) {
    ui.notifications.warn(volume === 'medium' ? 'Nenhum aliado para ouvir o verso.' : 'Nenhum inimigo para ouvir o verso.');
    return null;
  }
  return { ...base, target: { rule: 'none', max: 0 }, fixed };
}
