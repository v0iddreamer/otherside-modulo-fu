/**
 * 0.21.0 · Tokens dos inimigos "vivos" durante o combate:
 *  - respiração leve (estica e encolhe um pouco, com os pés no chão);
 *  - flutuação para quem voa ou é pequeno o bastante para pairar não é adivinhada: todos respiram igual;
 *  - tremida curta quando levam dano; avanço curto quando é a vez deles.
 *  - no Leque, quem age e quem está na mira saltam do cenário: maiores, erguidos e com contorno de adesivo.
 * Só mexe no desenho do token (mesh), nunca na posição real do documento. Desliga com "Reduzir efeitos".
 */
import { MODULE_ID, setting } from './util.mjs';
import * as FU from './fu.mjs';
import { attackRate, reduceFx } from './settings.mjs';
import { dropDeadFilters } from './foe-focus.mjs';

const state = new WeakMap(); // mesh → { bsx, bsy, by, bx, lsx, lsy, ly, lx, phase }
const shakes = new Map(); // token id → início da tremida
const lunges = new Map(); // token id → início do avanço
let popped = new Map(); // token id → 'vez' | 'mira'
const raised = new Map(); // token id → quanto já saltou (0 a 1)
let ticker = null;
let paused = false;
let acting = 0; // animações do Azure em andamento
let drawn = 0;
let guarded = [];
let tokens = [];

function enabled() {
  return !paused && setting('foeIdle') !== false && !reduceFx();
}

/** Tokens hostis do combate ativo na cena atual. */
function collect() {
  const combat = FU.activeCombat();
  if (!combat || !canvas?.ready || combat.scene?.id && combat.scene.id !== canvas.scene?.id) return [];
  return FU.foesOf(combat)
    .map((c) => c.token?.object ?? canvas.tokens?.get?.(c.tokenId))
    .filter((t) => t?.mesh && !t.document?.hidden);
}

/* ---- contorno: branco por dentro e a cor de destaque por fora, como o recorte do retrato ---- */
const RING = `
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform highp vec4 inputSize;
uniform vec4 inputClamp;
uniform vec3 uColor;
uniform float uSize;
float ring(float r) {
  float a = 0.0;
  for (int i = 0; i < 32; i++) {
    float t = float(i) * 0.19634954;
    a = max(a, texture2D(uSampler, clamp(vTextureCoord + vec2(cos(t), sin(t)) * r * inputSize.zw, inputClamp.xy, inputClamp.zw)).a);
  }
  return a;
}
void main() {
  float body = texture2D(uSampler, vTextureCoord).a;
  float near = max(body, ring(uSize * 0.5));
  float far = max(near, ring(uSize));
  gl_FragColor = vec4(mix(uColor, vec3(1.0), near) * far, far) * (1.0 - body);
}`;
const RING_PX = 512; // lado maior da criatura na imagem pronta
const RING_PAD = 20;
const rings = new Map(); // token id → { sprite, image, k, tex }
let ringFails = false;

function dropRing(id) {
  const r = rings.get(id);
  if (!r) return;
  rings.delete(id);
  if (!r.sprite.destroyed) r.sprite.destroy();
  r.image.destroy(true);
}

/**
 * O contorno é calculado uma vez, vira imagem e acompanha o token. Como filtro ao vivo ele era refeito
 * em todo quadro e, com uma criatura em foco, custava mais que desenhar o resto da cena.
 */
function bakeRing(texture, color) {
  const k = RING_PX / Math.max(texture.width, texture.height);
  const size = { width: Math.ceil(texture.width * k) + RING_PAD * 2, height: Math.ceil(texture.height * k) + RING_PAD * 2 };
  const src = new PIXI.Sprite(texture);
  src.scale.set(k);
  src.position.set(RING_PAD, RING_PAD);
  const f = new PIXI.Filter(undefined, RING, { uColor: color, uSize: 16 });
  f.padding = RING_PAD;
  src.filters = [f];
  const box = new PIXI.Container();
  box.addChild(src);
  const out = PIXI.RenderTexture.create(size);
  canvas.app.renderer.render(box, { renderTexture: out, clear: true });
  src.filters = null;
  box.destroy({ children: true });
  f.destroy?.();
  const sprite = new PIXI.Sprite(out);
  sprite.eventMode = 'none';
  return { sprite, image: out, k };
}

function ringColor() {
  const css = getComputedStyle(document.getElementById('osc-root')).getPropertyValue('--lq-p').trim();
  const hex = /^#[0-9a-f]{6}$/i.test(css) ? css : '#ff2f9e';
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

function outline(t, m, on, show) {
  const id = t.document?.id;
  let r = rings.get(id);
  if (!on) return r && dropRing(id);
  const tex = m.texture;
  // criatura em vídeo muda de silhueta a cada quadro: fica só o salto
  if (ringFails || !tex?.valid || !(tex.width > 1) || tex.baseTexture?.resource?.source?.tagName === 'VIDEO') return r && dropRing(id);
  if (r && (r.sprite.destroyed || r.sprite.parent !== t || r.tex !== tex)) {
    dropRing(id);
    r = null;
  }
  try {
    if (!r) {
      r = { ...bakeRing(tex, ringColor()), tex };
      t.addChildAt(r.sprite, 0); // atrás dos ícones de efeito e das barras do token
      rings.set(id, r);
    }
    const s = r.sprite;
    const at = (axis, side) => ((m.anchor?.[axis] ?? 0.5) * tex[side] * r.k + RING_PAD) / r.image[side];
    s.anchor.set(at('x', 'width'), at('y', 'height'));
    s.position.set(m.position.x - t.position.x, m.position.y - t.position.y);
    s.scale.set(m.scale.x / r.k, m.scale.y / r.k);
    s.angle = m.angle;
    s.alpha = m.alpha;
    s.visible = show && m.visible !== false;
  } catch (err) {
    ringFails = true; // sem contorno, o salto continua valendo
    dropRing(id);
    console.warn(`${MODULE_ID} | contorno do token`, err);
  }
}

/** Medidor de desempenho: para respiração, salto e contorno por alguns segundos. */
export function pauseFoeIdle(on) {
  paused = on;
  updateFoeIdle();
}

/** Enquanto o Azure anima, os tokens voltam ao tamanho normal: a cópia que ele mostra é desse tamanho. */
export function settleFoes(step) {
  acting = Math.max(0, acting + step);
}

/** Quem salta agora. Chamado pelo palco sempre que a vez ou os alvos mudam. */
export function popFoes(next) {
  if (next.size === popped.size && [...next].every(([id, why]) => popped.get(id) === why)) return;
  popped = next;
  updateFoeIdle();
}

function restore(t) {
  const m = t?.mesh;
  dropRing(t?.document?.id);
  const s = m && state.get(m);
  if (!s) return;
  if (m.scale.x === s.lsx) m.scale.x = s.bsx;
  if (m.scale.y === s.lsy) m.scale.y = s.bsy;
  if (m.position.y === s.ly) m.position.y = s.by;
  if (m.position.x === s.lx) m.position.x = s.bx;
  state.delete(m);
}

/** Escala e giro que o documento pede: sinal da escala (espelhar) e rotação. */
function fixFlip(t, m, s) {
  const doc = t.document;
  const spawned = !!doc?.flags?.[MODULE_ID]?.spawned;
  const wantY = spawned ? 1 : Math.sign(doc?.texture?.scaleY ?? 1) || 1;
  const wantX = Math.sign(doc?.texture?.scaleX ?? 1) || 1;
  let fixed = '';
  if (Math.sign(m.scale.y) !== wantY && m.scale.y !== 0) {
    m.scale.y = Math.abs(m.scale.y) * wantY;
    if (s.bsy !== undefined) s.bsy = Math.abs(s.bsy) * wantY;
    fixed += ' escalaY';
  }
  if (Math.sign(m.scale.x) !== wantX && m.scale.x !== 0) {
    m.scale.x = Math.abs(m.scale.x) * wantX;
    if (s.bsx !== undefined) s.bsx = Math.abs(s.bsx) * wantX;
    fixed += ' escalaX';
  }
  const rot = spawned || doc?.lockRotation ? 0 : Number(doc?.rotation ?? 0);
  const diff = Math.abs((((m.angle - rot) % 360) + 540) % 360 - 180);
  if (diff > 60) {
    m.angle = rot;
    fixed += ' giro';
  }
  // PIXI também pode representar um reflexo por inclinação de meia volta.
  if (spawned && m.skew) {
    for (const axis of ['x','y']) if (Math.cos(m.skew[axis]) < 0) m.skew[axis]=0;
  }
  if (fixed && !s.warned) {
    s.warned = true;
    console.warn(`${MODULE_ID} | token ${doc?.name} estava virado (${fixed.trim()}); corrigido. Origem provável: animação de outro módulo.`);
  }
}

function tick() {
  const now = performance.now();
  const breathe = enabled();
  const calm = now - drawn < 50; // só respirando: 20 vezes por segundo bastam
  if (!calm) drawn = now;
  for (const t of guarded) {
    const m=t.mesh;
    if(!m||m.destroyed)continue;
    dropDeadFilters(m);
    let s=state.get(m);
    if(!s)state.set(m,s={phase:Math.random()*Math.PI*2});
    fixFlip(t,m,s);
  }
  for (const t of tokens) {
    const m = t.mesh;
    if (!m || m.destroyed) continue;
    let s = state.get(m);
    if (!s) {
      s = { phase: Math.random() * Math.PI * 2 };
      state.set(m, s);
    }
    // o Foundry redesenhou o token? o valor atual vira a nova base
    if (s.lsx === undefined || m.scale.x !== s.lsx) s.bsx = m.scale.x;
    if (s.lsy === undefined || m.scale.y !== s.lsy) s.bsy = m.scale.y;
    if (s.ly === undefined || m.position.y !== s.ly) s.by = m.position.y;
    if (s.lx === undefined || m.position.x !== s.lx) s.bx = m.position.x;

    const id = t.document?.id;
    const gone = t.document?.alpha === 0; // outro módulo escondeu o token e desenha uma cópia no lugar
    const goal = popped.has(id) && !acting && !gone ? 1 : 0;
    let pop = raised.get(id) ?? 0;
    pop = gone || !breathe || Math.abs(goal - pop) < 0.01 ? goal : pop + (goal - pop) * 0.2;
    raised.set(id, pop);
    const moved = m.scale.x !== s.lsx || m.scale.y !== s.lsy || m.position.x !== s.lx || m.position.y !== s.ly || m.alpha !== s.la;
    if (calm && !moved && pop === goal && !shakes.has(id) && !lunges.has(id)) continue;

    const w = breathe ? Math.sin(now / 900 + s.phase) : 0; // ~5,6 s por respiração
    let sy = s.bsy * (1 + 0.022 * w) * (1 + 0.14 * pop);
    let sx = s.bsx * (1 - 0.01 * w) * (1 + 0.14 * pop);
    const texH = m.texture?.height ?? 0;
    let y = s.by - (texH * (sy - s.bsy)) / 2 - texH * Math.abs(s.bsy) * 0.04 * pop; // pés no chão (âncora no centro)
    let x = s.bx;

    const sh = shakes.get(id);
    if (sh) {
      const k = (now - sh) / 420;
      if (k >= 1) shakes.delete(id);
      else x += Math.sin(k * Math.PI * 9) * 7 * (1 - k);
    }
    const lu = lunges.get(id);
    if (lu) {
      const k = (now - lu.start) / lu.duration;
      if (k >= 1) lunges.delete(id);
      else {
        const p = Math.sin(k * Math.PI);
        sy *= 1 + 0.06 * p;
        sx *= 1 + 0.06 * p;
        y -= 10 * p;
      }
    }
    m.scale.set(sx, sy);
    m.position.set(x, y);
    s.lsx = m.scale.x;
    s.lsy = m.scale.y;
    s.ly = m.position.y;
    s.lx = m.position.x;
    s.la = m.alpha;
    outline(t, m, popped.has(id), goal > 0);
  }
}

function stop() {
  ticker?.remove(tick);
  ticker=null;
  for (const t of tokens) restore(t);
  tokens=[];
  guarded=[];
  lunges.clear();
  shakes.clear();
  raised.clear();
}

// O último golpe também anima a derrota. Manter a proteção até sair da cena,
// inclusive sem respiração. Um único callback roda depois das animações PIXI.
export function updateFoeIdle() {
  try {
    const all = collect();
    const appTicker=canvas?.app?.ticker;
    if (!all.length || !appTicker) return stop();
    if (ticker && ticker !== appTicker) stop();
    const fallen=new Set(FU.foesOf(FU.activeCombat()).filter(FU.outOfFight).map(c=>c.tokenId??c.token?.id));
    const next = !paused && (enabled() || popped.size || raised.size) ? all.filter(t=>!fallen.has(t.document.id)) : [];
    for (const t of tokens) if (!next.includes(t)) restore(t);
    guarded=all;
    tokens=next;
    if(!ticker){
      ticker=appTicker;
      ticker.add(tick,undefined,-20);
    }
  } catch (err) {
    console.warn(`${MODULE_ID} | animação dos tokens`, err);
  }
}

export function initFoeIdle() {
  let timer;
  const later = () => {clearTimeout(timer);timer=setTimeout(updateFoeIdle, 50);};
  for (const h of ['canvasReady', 'createCombat', 'deleteCombat', 'createCombatant', 'deleteCombatant', 'updateCombatant', 'updateActor', 'updateActorDelta', 'createToken', 'deleteToken', 'updateToken']) Hooks.on(h, later);
  Hooks.on('canvasTearDown', () => { clearTimeout(timer); stop(); });
  Hooks.on('updateCombat', (combat, changes) => {
    later();
    if (!('turn' in changes) && !foundry.utils.hasProperty(changes, 'system')) return;
    const active = FU.activeCombatant(combat);
    if (active && !FU.isHero(active) && active.tokenId) lunges.set(active.tokenId, {start:performance.now(), duration:650 / attackRate()});
  });
  // dano num inimigo: tremida curta
  const hp = new Map(); // último PV visto (vale também para quem só recebe a atualização)
  Hooks.on('preUpdateActor', (actor) => hp.set(actor.uuid, actor.system?.resources?.hp?.value));
  Hooks.on('updateActor', (actor, changes) => {
    if (!foundry.utils.hasProperty(changes, 'system.resources.hp.value')) return;
    const before = hp.get(actor.uuid);
    const now = actor.system?.resources?.hp?.value;
    hp.set(actor.uuid, now);
    if (before === undefined || !(now < before)) return;
    for (const t of tokens) {
      if (t.actor === actor || t.document?.actorId === actor.id && t.document?.actorLink) shakes.set(t.document.id, performance.now());
    }
  });
  updateFoeIdle();
}
