/**
 * Retratos para o OBS: um quadro por herói, com fundo liso, retrato, vida e status, em imagem pronta.
 *
 * O computador do mestre ativo desenha cada quadro (card.mjs) e grava um PNG na pasta persistente do módulo.
 * O OBS lê com um arquivo .html baixado para o próprio computador, que troca a imagem quando ela muda.
 * Nenhuma página é servida pelo Foundry: ele não deixa páginas de módulo rodarem. A imagem só leva o que já
 * aparece na live: heróis, nunca criaturas, anotações ou alvos ainda em escolha.
 */
import { dress, movable } from '../leque/janela.mjs';
import { MODULE_ID, esc, route, setting, streamOn, warn } from '../../util.mjs';
import { isActiveGM } from '../../core/bus.mjs';
import * as FU from '../../fu.mjs';
import { actorKey } from '../../state/combat.mjs';
import { eyesOf, guessEyes, adjustEyes } from '../leque/eyes.mjs';
import { currentStyle, currentColors, LEQUE_STYLES } from '../leque/layout.mjs';
import { identityOf, toneOf } from '../leque/hud.mjs';
import { slug } from '../../explore-travel.mjs';
import { heroImage, borrowed, SIDE } from './card.mjs';

const EVERY = 1000;
/** O que o quadro mostra. Uma escolha para a mesa toda, para os heróis combinarem na live. */
const LOOK = { crop: 'rosto', back: 'quadro', style: '', mp: true, extra: true, ident: true };
const look = () => ({ ...LOOK, ...setting('obsLook') });
const HOOKS = ['updateActor', 'createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect', 'createCombat', 'updateCombat', 'createCombatant', 'updateCombatant', 'deleteCombatant', 'deleteCombat', `${MODULE_ID}.golpe`];

/** O mestre ativo grava; a tela da transmissão, nunca. */
const allowed = () => game.user.isGM && isActiveGM() && !streamOn();

export function newCode() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  while (out.length < 16) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && out.length < 16) out += abc[b % 62];
  return out;
}

let confirmed = () => new Set();
let timer = 0;
let busy = false;
let last = 0;
let failed = false;
/** id do herói → { mark, blob, href }: a última imagem de cada um. mark: o que ela mostra. */
const images = new Map();
/** id do herói → mark da imagem que já está no servidor. */
const sent = new Map();
/** Quem quer saber das imagens novas: a prévia e a janela avulsa. */
const viewers = new Set();

function heroes() {
  const combat = FU.activeCombat();
  const party = combat ? FU.partyOf(combat) : [];
  if (party.length) return party.map((c) => ({ actor: c.actor, combatant: c }));
  return game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner).map((actor) => ({ actor, combatant: null }));
}

async function eyes(actor, src) {
  const own = eyesOf(actor);
  if (own) return own;
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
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
  const { style, texture } = currentStyle();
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
      condicoes: FU.statusIcons(actor).filter((x) => x.id !== 'crisis' && x.id !== 'ko').map((x) => x.label),
    };
  }));
  return { tema: { estilo: style, textura: texture, cores: currentColors() }, herois: list };
}

/* ------------------------------------------------------------------ gravação */
export const fileName = (key, id = '') => `obs-${key}${id ? `-${id}` : ''}.png`;
const address = (name) => new URL(route(`modules/${MODULE_ID}/storage/${name}`), location.origin).href;

async function upload(name, blob) {
  const picker = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  if (!picker?.uploadPersistent) throw Error('Este Foundry não oferece gravação persistente.');
  const result = await picker.uploadPersistent(MODULE_ID, '', new File([blob], name, { type: 'image/png' }), {}, { notify: false });
  if (!result || result.error || result.success === false) throw Error(result?.error || 'O servidor recusou a gravação.');
}

/** Imagem mínima cuja largura muda a cada gravação: o OBS olha só para ela antes de baixar as outras de novo. */
function beacon() {
  const cv = Object.assign(document.createElement('canvas'), { width: 1 + (Math.floor(Date.now() / 1000) % 2000), height: 1 });
  return new Promise((done) => cv.toBlob(done, 'image/png'));
}

/** Redesenha quem mudou e, com o envio ligado, grava. */
async function update() {
  if (busy) return queue();
  busy = true;
  last = Date.now();
  try {
    const { tema, herois } = await snapshot();
    const how = look();
    const on = setting('obsOn') === true;
    const key = setting('obsKey');
    let fresh = false;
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
        await upload(fileName(key, h.id), images.get(h.id).blob);
        sent.set(h.id, mark);
        fresh = true;
      }
    }
    if (fresh) await upload(fileName(key), await beacon());
    failed = false;
  } finally {
    busy = false;
  }
}

/** Junta as mudanças do mesmo instante: no máximo uma rodada por segundo, nunca duas ao mesmo tempo. */
function queue() {
  const wanted = () => allowed() && ((setting('obsOn') === true && setting('obsKey')) || viewers.size);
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
/** O arquivo que vai para o OBS: mostra as imagens gravadas e troca quando mudam. Roda fora do Foundry, sem login. */
export function localPage(ids) {
  const key = setting('obsKey');
  const data = JSON.stringify({ sinal: address(fileName(key)), fotos: ids.map((id) => address(fileName(key, id))) }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>OtherSide · Retratos</title>
<style>html,body{margin:0;height:100%;background:none;overflow:hidden}body{display:flex}div{position:relative;flex:1;height:100%}
img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transition:opacity .25s}p{position:absolute;margin:20px;padding:16px;background:#0a0716;color:#fff;font:20px/1.4 sans-serif}</style></head>
<body><script>
const {sinal,fotos}=${data};
let largura=0,visto=false;
const quadros=fotos.map(()=>document.body.appendChild(document.createElement('div')));
function carregar(endereco){return new Promise((ok,erro)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=erro;i.src=endereco+'?t='+Date.now()})}
async function trocar(quadro,endereco){
  const nova=await carregar(endereco),antiga=[...quadro.querySelectorAll('img')];
  nova.style.opacity=antiga.length?0:1;quadro.append(nova);nova.offsetWidth;nova.style.opacity=1;
  setTimeout(()=>antiga.forEach(x=>x.remove()),300);
}
async function olhar(){
  try{
    const w=(await carregar(sinal)).naturalWidth;
    if(w!==largura){
      const feitas=await Promise.allSettled(fotos.map((f,i)=>trocar(quadros[i],f)));
      if(feitas.every(x=>x.status==='fulfilled'))largura=w;
      if(feitas.some(x=>x.status==='fulfilled')){visto=true;document.querySelector('p')?.remove()}
    }
  }catch{} // sem resposta: fica a última imagem
  setTimeout(olhar,1000);
}
setTimeout(()=>{if(!visto)document.body.insertAdjacentHTML('beforeend','<p>Ainda sem imagem do Foundry.<br>Abra o mundo com o mestre conectado e o envio ligado.<br>Endereço: '+new URL(sinal).origin+'</p>')},6000);
olhar();
<\/script></body></html>`;
}

function download(name, blob) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** Os mesmos quadros numa janela comum, para a captura de janela do OBS. Não passa pelo servidor. */
function openWindow(ids) {
  const w = window.open('', 'osc-retratos', `popup,width=${SIDE * Math.min(ids.length, 3)},height=${SIDE}`);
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

/** Lê a imagem como o OBS vai ler: sem login e sem cache. */
async function published(id) {
  const answer = await fetch(address(fileName(setting('obsKey'), id)), { credentials: 'omit', cache: 'no-store' });
  if (!answer.ok || !answer.headers.get('content-type')?.startsWith('image/')) throw Error(`o endereço da imagem respondeu ${answer.status}`);
}

/** Janela do mestre: escolher o que aparece, ver o quadro de verdade e baixar o arquivo do OBS. */
export async function openPortraits() {
  if (!allowed()) return ui.notifications.warn('Os retratos do OBS são ligados pelo mestre ativo, fora da transmissão.');
  if (document.querySelector('.lq-obs')) return;
  if (!setting('obsKey')) await game.settings.set(MODULE_ID, 'obsKey', newCode());
  const list = heroes().map((h) => h.actor);
  if (!list.length) return ui.notifications.warn('Nenhum herói com jogador neste mundo.');
  const now = look();
  const box = document.createElement('div');
  box.className = 'lq-obs';
  dress(box);
  const select = (name, label, options) => `<label><span>${label}</span><select name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}"${v === now[name] ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const check = (name, label, on = now[name]) => `<label class="lq-caixa"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;
  box.innerHTML = `<header class="j-topo"><h1>Retratos no OBS</h1><button type="button" data-a="fechar" aria-label="Fechar">✕</button></header>
    <div class="j-corpo lq-colunas"><form>
      ${check('on', 'Enviar vida e status para o OBS', setting('obsOn') === true)}
      ${select('hero', 'Herói', [...list.map((a) => [a.id, a.name]), ['grupo', 'Grupo todo']])}
      ${select('crop', 'Imagem', [['rosto', 'Rosto'], ['olhar', 'Só o olhar'], ['token', 'Token inteiro']])}
      ${select('back', 'Fundo', [['quadro', 'Liso, igual ao cartão'], ['nada', 'Transparente atrás do retrato']])}
      ${select('style', 'Estilo', [['', 'Igual à mesa'], ...Object.entries(LEQUE_STYLES)])}
      ${check('ident', 'Mostrar Identidade')}${check('mp', 'Mostrar PM')}${check('extra', 'Mostrar PI e PF')}
    </form><div><div class="lq-previa"></div><output role="status"></output></div>
    <section class="lq-passos"><h3>Como colocar no OBS</h3><p>É uma vez só. Depois a vida, as condições e os pontos mudam sozinhos no OBS, cerca de um segundo depois de mudarem na mesa.</p>
      <ol><li><button type="button" data-a="arquivo" class="is-main">Baixar o arquivo</button> Guarde numa pasta que você não vá apagar.</li>
      <li>No OBS, em <b>Fontes</b>, clique em <b>+</b> e escolha <b>Navegador</b>.</li>
      <li>Marque <b>Arquivo local</b>, clique em <b>Procurar</b> e escolha o arquivo.</li>
      <li class="lq-medida"></li></ol>
      <p>Deixe o Foundry aberto com o mestre: é ele que manda as imagens. Mudou uma opção aqui, o OBS muda junto, sem baixar de novo.</p>
      <details><summary>Mais opções</summary><div class="j-fichas"><button type="button" data-a="dano">Testar dano</button><button type="button" data-a="olhar">Ajustar olhar</button><button type="button" data-a="janela">Abrir em janela</button><button type="button" data-a="imagem">Baixar imagem parada</button><button type="button" data-a="codigo">Trocar código</button></div>
      <small>A imagem parada não atualiza. Trocar o código desliga os arquivos já baixados.</small></details></section></div>`;
  document.body.append(box);
  movable(box, box.querySelector('.j-topo'));
  const f = box.querySelector('form').elements;
  const out = box.querySelector('output');
  const view = box.querySelector('.lq-previa');
  const ids = () => (f.hero.value === 'grupo' ? list.map((a) => a.id) : [f.hero.value]);
  const fileOf = () => `retrato-${f.hero.value === 'grupo' ? 'grupo' : slug(list.find((a) => a.id === f.hero.value).name) || f.hero.value}`;
  let test = null;
  const see = () => {
    if (!box.isConnected) return viewers.delete(see);
    if (test) return;
    view.classList.toggle('lq-varios', ids().length > 1);
    view.replaceChildren(...ids().map((id) => Object.assign(new Image(), { alt: '', src: images.get(id)?.href ?? '' })).filter((x) => x.getAttribute('src')));
    box.querySelector('.lq-medida').textContent = `Em Largura ponha ${SIDE * ids().length}, em Altura ${SIDE}, e confirme.`;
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
        out.textContent = done || `Ligado. O OBS recebe a imagem publicada às ${new Date(last).toLocaleTimeString('pt-BR')}.`;
      } else out.textContent = done || 'Desligado: a prévia aparece só aqui.';
      if (f.crop.value === 'token' && ids().some((id) => borrowed.get(id))) out.textContent += ' Sem imagem de token na ficha: usei a arte do personagem.';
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
    if (name === 'hero') return see();
    if (name === 'on') await game.settings.set(MODULE_ID, 'obsOn', f.on.checked);
    else await game.settings.set(MODULE_ID, 'obsLook', { crop: f.crop.value, back: f.back.value, style: f.style.value, ident: f.ident.checked, mp: f.mp.checked, extra: f.extra.checked });
    return refresh(name === 'on' && !f.on.checked ? 'Desligado. O OBS mantém a última imagem.' : '');
  });
  box.addEventListener('click', async (ev) => {
    const a = ev.target.closest('button')?.dataset.a;
    if (a === 'fechar') {
      box.remove();
      viewers.delete(see);
    }
    if (a === 'arquivo') {
      // quem baixa o arquivo quer usar: o envio liga junto
      download(`${fileOf()}.html`, new Blob([localPage(ids())], { type: 'text/html' }));
      await turnOn();
      await refresh('Arquivo baixado e envio ligado. Agora é só escolher o arquivo no OBS.');
    }
    if (a === 'imagem') for (const id of ids()) if (images.has(id)) download(`retrato-${id}.png`, images.get(id).blob);
    if (a === 'janela' && !openWindow(ids())) out.textContent = 'O navegador bloqueou a janela. Libere pop-ups para este endereço.';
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
    if (a === 'olhar') adjustEyes(list.find((x) => x.id === f.hero.value) ?? list[0]);
    if (a === 'codigo') {
      await game.settings.set(MODULE_ID, 'obsKey', newCode());
      sent.clear();
      await refresh('Código novo. Baixe os arquivos de novo: os antigos param de atualizar.');
    }
  });
  return refresh();
}

export function registerPortraits() {
  game.settings.register(MODULE_ID, 'obsOn', { scope: 'world', config: false, type: Boolean, default: false, onChange: queue });
  game.settings.register(MODULE_ID, 'obsKey', { scope: 'world', config: false, type: String, default: '' });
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
