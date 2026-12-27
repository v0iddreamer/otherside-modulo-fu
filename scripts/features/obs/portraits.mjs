/**
 * Retratos para o OBS: uma imagem por herói, com avatar, vida e status.
 *
 * O computador do mestre ativo desenha cada quadro (card.mjs) e grava um PNG em
 * Data/otherside-avatares, uma pasta só deles, fácil de achar no Windows.
 * O OBS usa uma fonte "Imagem" apontada para esse arquivo: ele mesmo olha a data a cada segundo e recarrega.
 * Fonte "Navegador" não serve: o Foundry não deixa páginas de módulo rodarem e o OBS 33 bloqueia arquivo local
 * que busca algo em localhost. A imagem só leva o que já
 * aparece na live: heróis, nunca criaturas, anotações ou alvos ainda em escolha.
 */
import { dress, movable } from '../leque/janela.mjs';
import { MODULE_ID, esc, route, setting, streamOn, streamUserId, warn } from '../../util.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import * as FU from '../../fu.mjs';
import { actorKey } from '../../state/combat.mjs';
import { eyesOf, guessEyes, adjustEyes } from '../leque/eyes.mjs';
import { currentStyle, currentColors, tones, statusRing, LEQUE_STYLES } from '../leque/layout.mjs';
import { identityOf, toneOf } from '../leque/hud.mjs';
import { slug } from '../../explore-travel.mjs';
import { heroImage, borrowed, inTime, size } from './card.mjs';

/** O OBS compara a data do arquivo em segundos: duas gravações no mesmo segundo esconderiam a última. */
const EVERY = 1100;
/** O que o quadro mostra. Uma escolha para a mesa toda, para os heróis combinarem na live. */
const LOOK = { format: 'webcam', side: 'direita', crop: 'rosto', back: 'quadro', style: '', mp: true, extra: true, ident: true };
const look = () => ({ ...LOOK, ...setting('obsLook') });
const HOOKS = ['updateActor', 'createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect', 'createCombat', 'updateCombat', 'createCombatant', 'updateCombatant', 'deleteCombatant', 'deleteCombat', `${MODULE_ID}.golpe`];

/** O mestre ativo grava; a tela da transmissão, nunca. */
const allowed = () => game.user.isGM && isActiveGM() && !streamOn();

let confirmed = () => new Set();
let timer = 0;
let busy = false;
let last = 0;
let failed = false;
/** id do herói → { mark, blob, href }: a última imagem de cada um. mark: o que ela mostra. */
const images = new Map();
/** id do herói → mark da imagem que já está no servidor. */
const sent = new Map();
/** id do herói → hora da última gravação. */
const written = new Map();
/** Quem quer saber das imagens novas: a prévia e a janela avulsa. */
const viewers = new Set();

function heroes() {
  const combat = FU.activeCombat();
  const party = combat ? FU.partyOf(combat) : [];
  if (party.length) return party.map((c) => ({ actor: c.actor, combatant: c }));
  return game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner).map((actor) => ({ actor, combatant: null }));
}

/** Ajuste fino do avatar na ficha: s tamanho; x e y deslocamento, em alturas do corpo. */
const FLAG_FIT = 'avatar';
const fitOf = (actor) => {
  const f = actor.getFlag?.(MODULE_ID, FLAG_FIT) ?? {};
  const within = (v, lo, hi, or) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
  return { s: within(f.s, 0.5, 2, 1), x: within(f.x, -1, 1, 0), y: within(f.y, -1, 1, 0) };
};

async function eyes(actor, src) {
  const own = eyesOf(actor);
  if (own) return own;
  const img = new Image();
  img.src = src;
  try {
    await inTime(img.decode(), src);
    return await guessEyes(img);
  } catch {
    return { x: 0.5, y: 0.18, h: 0.2 };
  }
}

/** Imagens de token do herói, da mais certa para a menos: a que está na cena, a do protótipo, as sorteáveis. */
async function tokenArt(actor, combatant) {
  const own = actor.prototypeToken?.texture?.src;
  const list = [combatant?.token?.texture?.src, actor.getActiveTokens?.(false, true)?.[0]?.texture?.src, own];
  if (own?.includes('*')) list.push(...await actor.getTokenImages?.().catch(() => []) ?? []);
  return [...new Set(list)].filter((src) => src && !src.includes('*') && !src.endsWith('icons/svg/mystery-man.svg')).slice(0, 4);
}

/** Só o que a live pode ver. */
export async function snapshot() {
  const combat = FU.activeCombat();
  const active = combat ? FU.activeCombatant(combat) : null;
  const aimed = confirmed();
  const { style, texture, variant } = currentStyle();
  const list = await Promise.all(heroes().map(async ({ actor, combatant }) => {
    const r = FU.res(actor);
    const art = FU.artOf(actor, combatant);
    const down = r.hp.max > 0 && r.hp.value <= 0;
    return {
      id: actor.id, nome: actor.name, identidade: identityOf(actor),
      arte: { olhar: art, token: await tokenArt(actor, combatant) },
      olhar: await eyes(actor, art),
      pv: [r.hp.value, r.hp.max], pm: [r.mp.value, r.mp.max], pi: r.ip.max ? r.ip.value : null, pf: r.fp,
      crise: !down && FU.inCrisis(actor), caido: down,
      situacao: active && combatant?.id === active.id ? 'agindo' : aimed.has(actorKey(actor)) ? 'mira' : '',
      cor: toneOf(actor),
      condicoes: FU.statusIcons(actor).filter((x) => x.id !== 'crisis' && x.id !== 'ko').map(({ id, label, img }) => ({ id, label, img })),
      ajuste: fitOf(actor),
    };
  }));
  return { tema: { estilo: style, textura: texture, variacao: variant, cores: currentColors(), tons: tones(), anel: statusRing() }, herois: list };
}

/* ------------------------------------------------------------------ gravação */
/** Nome do arquivo de um herói: legível na pasta. Dois heróis com o mesmo nome ganham o id. */
export function fileName(id) {
  const all = heroes().map(({ actor }) => ({ id: actor.id, name: slug(actor.name) || actor.id }));
  const mine = all.find((x) => x.id === id)?.name ?? id;
  return `${mine}${all.filter((x) => x.name === mine).length > 1 ? `-${id}` : ''}.png`;
}
const DIR = 'otherside-avatares';
/**
 * Pasta dos avatares no computador do mestre. O navegador não conta onde o Foundry guarda os dados: no portátil,
 * o mestre cola o caminho uma vez. Sem ele vale a instalação comum; o Explorador entende o atalho %localappdata%.
 */
export function avatarFolder(path) {
  const base = String(path ?? '').trim().replace(/^["']+|["']+$/g, '').replace(/[\\/]+$/, '') || '%localappdata%\\FoundryVTT\\Data';
  const bar = base.includes('/') && !base.includes('\\') ? '/' : '\\';
  const last = base.split(/[\\/]/).at(-1).toLowerCase();
  if (last === DIR) return base;
  return [base, ...(last === 'data' ? [] : ['Data']), DIR].join(bar);
}
const address = (name) => new URL(route(`${DIR}/${name}`), location.origin).href;

let folder = null;
async function upload(name, blob) {
  const picker = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  // a pasta é criada uma vez; se já existe, abrir basta
  folder ??= picker.browse('data', DIR).catch(() => picker.createDirectory('data', DIR, {}));
  try {
    await folder;
  } catch (err) {
    folder = null;
    throw err;
  }
  const result = await picker.upload('data', DIR, new File([blob], name, { type: 'image/png' }), {}, { notify: false });
  if (!result || result.error || result.success === false) throw Error(result?.error || 'O servidor recusou a gravação.');
}

/** Redesenha quem mudou e, com o envio ligado, grava. */
async function update() {
  if (busy) return queue();
  busy = true;
  try {
    const { tema, herois } = await snapshot();
    const how = look();
    const on = setting('obsOn') === true;
    for (const h of herois) {
      const mark = JSON.stringify([h, tema, how]);
      if (images.get(h.id)?.mark !== mark) {
        const blob = await heroImage(h, tema, how);
        const old = images.get(h.id)?.href;
        images.set(h.id, { mark, blob, href: URL.createObjectURL(blob) });
        for (const see of viewers) see();
        if (old) setTimeout(() => URL.revokeObjectURL(old), 5000);
      }
      if (on && sent.get(h.id) !== mark) {
        const wait = EVERY - (Date.now() - (written.get(h.id) ?? 0));
        if (wait > 0) await new Promise((done) => setTimeout(done, wait));
        await upload(fileName(h.id), images.get(h.id).blob);
        written.set(h.id, Date.now());
        sent.set(h.id, mark);
      }
    }
    failed = false;
  } finally {
    last = Date.now();
    busy = false;
  }
}

/** Junta as mudanças do mesmo instante: no máximo uma rodada por segundo, nunca duas ao mesmo tempo. */
function queue() {
  const wanted = () => allowed() && (setting('obsOn') === true || viewers.size);
  if (timer || !wanted()) return;
  timer = setTimeout(async () => {
    timer = 0;
    if (!wanted()) return;
    try {
      await update();
    } catch (err) {
      warn('retratos do OBS', err);
      if (!failed) ui.notifications.warn(`Retratos do OBS: ${err.message}`);
      failed = true; // um aviso só, até voltar a funcionar
    }
  }, Math.max(80, EVERY - (Date.now() - last)));
}

/* ------------------------------------------------------------------ o lado do OBS */
/** Os mesmos quadros numa janela comum, para a captura de janela do OBS. Não passa pelo servidor. */
function openWindow(ids) {
  const [wide, high] = size(look());
  const w = window.open('', 'osc-retratos', `popup,width=${wide * Math.min(ids.length, 3)},height=${high}`);
  if (!w) return false;
  w.document.title = 'OtherSide · Retratos';
  w.document.body.style.cssText = 'margin:0;display:flex;background:#0a0716;overflow:hidden';
  w.document.body.replaceChildren(...ids.map((id) => Object.assign(w.document.createElement('img'), { alt: id, style: `flex:1;min-width:0;max-height:100vh;object-fit:contain` })));
  const see = () => {
    if (w.closed) return viewers.delete(see);
    for (const img of w.document.querySelectorAll('img')) {
      const href = images.get(img.alt)?.href;
      if (href && img.src !== href) img.src = href;
    }
  };
  viewers.add(see);
  see();
  return true;
}

/** Confere no servidor, sem login e sem cache, que a imagem foi mesmo gravada. */
async function published(id) {
  const answer = await fetch(address(fileName(id)), { credentials: 'omit', cache: 'no-store' });
  if (!answer.ok || !answer.headers.get('content-type')?.startsWith('image/')) throw Error(`o endereço da imagem respondeu ${answer.status}`);
}

/** Janela do mestre: escolher o que aparece, ver o quadro de verdade e copiar o endereço da pasta. */
export async function openPortraits() {
  if (!allowed()) return ui.notifications.warn('Os retratos do OBS são ligados pelo mestre ativo, fora da transmissão.');
  if (document.querySelector('.lq-obs')) return;
  const list = heroes().map((h) => h.actor);
  if (!list.length) return ui.notifications.warn('Nenhum herói com jogador neste mundo.');
  const now = look();
  const box = document.createElement('div');
  box.className = 'lq-obs';
  dress(box);
  const select = (name, label, options) => `<label><span>${label}</span><select name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}"${v === now[name] ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const range = (name, label, min, max) => `<label><span>${label}</span><input type="range" data-fit="${name}" min="${min}" max="${max}" step="1"></label>`;
  const check = (name, label, on = now[name]) => `<label class="lq-caixa"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;
  /** Qual login é a tela da live. No automático, mostra quem foi reconhecido. */
  const camera = () => {
    const chosen = setting('streamUser') ?? '';
    const found = game.users.find((u) => u.id === streamUserId());
    const options = [['', chosen ? 'Automático' : `Automático: ${found?.name ?? 'ninguém'}`], ...game.users.filter((u) => !u.isGM).map((u) => [u.id, u.name]), ['none', 'Ninguém']];
    return `<label><span>Tela da live</span><select name="camera">${options.map(([v, l]) => `<option value="${esc(v)}"${v === chosen ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  };
  box.innerHTML = `<header class="j-topo"><h1>Retratos no OBS</h1><button type="button" data-a="fechar" aria-label="Fechar">✕</button></header>
    <div class="j-corpo lq-colunas"><form>
      ${check('on', 'Enviar vida e status para o OBS', setting('obsOn') === true)}
      ${select('hero', 'Herói', list.map((a) => [a.id, a.name]))}
      ${select('format', 'Formato', [['webcam', 'Moldura da webcam'], ['cartao', 'Cartão do jogador'], ['quadro', 'Quadro solto']])}
      <div class="lq-menos-quadro">${select('side', 'Avatar', [['direita', 'À direita'], ['esquerda', 'À esquerda']])}</div>
      <div class="lq-so-quadro">${select('crop', 'Imagem', [['rosto', 'Rosto'], ['olhar', 'Só o olhar'], ['token', 'Token inteiro']])}
      ${select('back', 'Fundo', [['quadro', 'Liso, igual ao cartão'], ['nada', 'Transparente atrás do retrato']])}</div>
      ${select('style', 'Estilo', [['', 'Igual à mesa'], ...Object.entries(LEQUE_STYLES)])}
      <div class="lq-menos-webcam">${check('ident', 'Mostrar Identidade')}</div>${check('mp', 'Mostrar PM')}${check('extra', 'Mostrar PI e PF')}
      ${camera()}
    </form><div><div class="lq-previa"></div><output role="status"></output>
      <fieldset class="lq-ajustar"><legend>Ajuste fino deste herói</legend>${range('s', 'Tamanho', 50, 200)}${range('x', 'Lado', -100, 100)}${range('y', 'Altura', -100, 100)}<button type="button" data-a="igualar">Voltar ao automático</button></fieldset></div>
    <section class="lq-passos"><h3>Como colocar no OBS</h3>
      <label class="lq-caminho"><span>Pasta Data do Foundry</span><input type="text" name="path" spellcheck="false" placeholder="Vazio: instalação comum" value="${esc(setting('obsPath') ?? '')}"></label><small>No Foundry portátil, cole aqui o caminho da pasta Data.</small>
      <ol><li><button type="button" data-a="copiar" class="is-main">Copiar pasta</button></li>
      <li>Abra uma pasta qualquer do Windows, cole na <b>barra de endereço</b> e aperte Enter. Ali há uma imagem por herói.</li>
      <li>Arraste as imagens para dentro da cena no OBS.</li>
      <li class="lq-so-webcam">Ajuste cada uma até a <b>faixa</b> ficar da largura da moldura da webcam, encostada embaixo.</li>
      <li class="lq-so-cartao">Ponha a webcam <b>atrás</b> do cartão, na lista de Fontes, e ajuste-a ao espaço vazio.</li></ol>
      <p>É uma vez só. Depois tudo muda sozinho, um ou dois segundos depois da mesa. O OBS precisa estar no mesmo computador que o Foundry, com o mestre conectado.</p>
      <details><summary>Não achou a pasta, ou outras opções</summary><p>Na tela inicial do Foundry, em Configuração, veja o <b>Caminho de dados do usuário</b>. Dentro dele, abra Data e depois ${DIR}.</p><div class="j-fichas"><button type="button" data-a="dano">Testar dano</button><button type="button" data-a="olhar">Ajustar olhar</button><button type="button" data-a="janela">Abrir em janela</button></div>
      <small>Com o OBS em outro computador, use Abrir em janela e capture essa janela.</small></details></section></div>`;
  document.body.append(box);
  movable(box, 'retratos');
  const f = box.querySelector('form').elements;
  const out = box.querySelector('output');
  const view = box.querySelector('.lq-previa');
  const ids = () => [f.hero.value];
  const hero = () => list.find((a) => a.id === f.hero.value) ?? list[0];
  const knobs = [...box.querySelectorAll('[data-fit]')];
  /** Os controles mostram o ajuste do herói escolhido. Altura: para a direita, sobe. */
  const showFit = () => {
    const v = fitOf(hero());
    for (const el of knobs) el.value = Math.round((el.dataset.fit === 'y' ? -v.y : v[el.dataset.fit]) * 100);
  };
  showFit();
  let test = null;
  const see = () => {
    if (!box.isConnected) return viewers.delete(see);
    if (test) return;
    view.replaceChildren(...ids().map((id) => Object.assign(new Image(), { alt: '', src: images.get(id)?.href ?? '' })).filter((x) => x.getAttribute('src')));
    box.dataset.formato = f.format.value;
    box.dataset.imagem = f.crop.value;
  };
  viewers.add(see);
  see();
  /** Desenha, grava se estiver ligado e confere do jeito que o OBS vai ler. */
  const refresh = async (done = '') => {
    out.textContent = 'Desenhando…';
    try {
      while (busy) await new Promise((r) => setTimeout(r, 60));
      await update();
      see();
      if (setting('obsOn') === true) {
        await published(ids()[0]);
        out.textContent = done || `Ligado. Imagem gravada às ${new Date(last).toLocaleTimeString('pt-BR')}.`;
      } else out.textContent = done || 'Desligado: a prévia aparece só aqui.';
      if ((f.format.value !== 'quadro' || f.crop.value === 'token') && ids().some((id) => borrowed.get(id))) out.textContent += ' Sem imagem de token na ficha: usei a arte do personagem.';
    } catch (err) {
      out.textContent = `Não consegui: ${err.message}`;
      warn('retratos do OBS', err);
    }
  };
  const turnOn = async () => {
    if (setting('obsOn') === true) return;
    f.on.checked = true;
    await game.settings.set(MODULE_ID, 'obsOn', true);
  };
  box.addEventListener('change', async (ev) => {
    const { name } = ev.target;
    if (name === 'path') {
      await game.settings.set(MODULE_ID, 'obsPath', ev.target.value.trim());
      out.textContent = `Os avatares ficam em ${avatarFolder(setting('obsPath'))}`;
      return;
    }
    if (name === 'camera') {
      await game.settings.set(MODULE_ID, 'streamUser', ev.target.value);
      out.textContent = 'Tela da live trocada. O login escolhido recarrega sozinho.';
      return;
    }
    if (ev.target.dataset.fit) {
      const v = Object.fromEntries(knobs.map((el) => [el.dataset.fit, Number(el.value) / 100]));
      await hero().setFlag(MODULE_ID, FLAG_FIT, { ...v, y: -v.y });
      return refresh();
    }
    if (name === 'hero') {
      showFit();
      return see();
    }
    if (name === 'on') await game.settings.set(MODULE_ID, 'obsOn', f.on.checked);
    else await game.settings.set(MODULE_ID, 'obsLook', { format: f.format.value, side: f.side.value, crop: f.crop.value, back: f.back.value, style: f.style.value, ident: f.ident.checked, mp: f.mp.checked, extra: f.extra.checked });
    return refresh(name === 'on' && !f.on.checked ? 'Desligado. O OBS mantém a última imagem.' : '');
  });
  box.addEventListener('click', async (ev) => {
    const a = ev.target.closest('button')?.dataset.a;
    if (a === 'fechar') {
      box.remove();
      viewers.delete(see);
    }
    if (a === 'igualar') {
      await hero().unsetFlag(MODULE_ID, FLAG_FIT);
      showFit();
      await refresh();
    }
    if (a === 'copiar') {
      // quem copia o endereço quer usar: o envio liga junto
      const folderPath = avatarFolder(box.querySelector('[name=path]').value);
      const copied = await navigator.clipboard?.writeText(folderPath).then(() => true, () => false);
      await turnOn();
      await refresh(copied ? 'Pasta copiada e envio ligado. Cole na barra de endereço do Windows.' : `Envio ligado. Copie este endereço: ${folderPath}`);
    }
    if (a === 'janela' && !openWindow(list.map((x) => x.id))) out.textContent = 'O navegador bloqueou a janela. Libere pop-ups para este endereço.';
    if (a === 'dano') {
      const { tema, herois } = await snapshot();
      const h = herois.find((x) => x.id === ids()[0]);
      if (!h || test) return;
      h.pv[0] = Math.max(0, h.pv[0] - 15);
      test = URL.createObjectURL(await heroImage(h, tema, look()));
      view.firstElementChild.src = test;
      setTimeout(() => {
        URL.revokeObjectURL(test);
        test = null;
        see();
      }, 2000);
    }
    if (a === 'olhar') adjustEyes(hero());
  });
  return refresh();
}

export function registerPortraits() {
  game.settings.register(MODULE_ID, 'obsOn', { scope: 'world', config: false, type: Boolean, default: false, onChange: queue });
  game.settings.register(MODULE_ID, 'obsPath', { scope: 'client', config: false, type: String, default: '' });
  game.settings.register(MODULE_ID, 'obsLook', { scope: 'world', config: false, type: Object, default: {}, onChange: queue });
  class PortraitsMenu extends foundry.applications.api.ApplicationV2 { render() { return openPortraits(); } }
  game.settings.registerMenu(MODULE_ID, 'obsRetratos', {
    name: 'Retratos no OBS', label: 'Abrir', icon: 'fa-solid fa-tower-broadcast', restricted: true, type: PortraitsMenu,
    hint: 'Um quadro por herói, com retrato, vida e status, em imagem que o OBS atualiza sozinho.',
  });
}

/** targets(): heróis atingidos por um golpe já confirmado. */
export function initPortraits(targets) {
  confirmed = targets;
  for (const h of HOOKS) Hooks.on(h, queue);
  Hooks.on('updateSetting', (s) => s.key?.startsWith(`${MODULE_ID}.leque`) && queue());
  queue();
}
