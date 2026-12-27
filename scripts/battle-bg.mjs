/**
 * Fundo de batalha: uma imagem (ou vídeo) por cena que substitui o fundo do mapa só durante o combate.
 * Nada é gravado na cena além da escolha (flag); ao fim do combate o fundo original volta.
 */
import { Janela } from './features/leque/janela.mjs';
import { explorationMap } from './scenes.mjs';
import { floorOptions, surfaces, loadStill, composeFloor, paintFloor } from './battle-floor.mjs';
import { MODULE_ID, route, warn, setting } from './util.mjs';
import { quiet } from './core/log.mjs';

const FLAG = 'battleBg';
const FLOOR = 'battleFloor';
/** A imagem de fundo de uma cena, em qualquer formato do Foundry. */
export const sceneImage = scene => scene.background?.src || scene.img || scene.levels?.get?.(scene.initialLevel)?.background?.src || scene.levels?.contents?.[0]?.background?.src || '';
const videoPath = path => /\.(webm|mp4|m4v|ogv|mov)(?:[?#]|$)/i.test(path);
const save = (scene,src,floor) => scene.update({
  [`flags.${MODULE_ID}.${FLAG}`]:src, [`flags.${MODULE_ID}.${FLOOR}`]:floor
});

export class BattleBg {
  static #state = null; // { mesh, texture, w, h, added }
  static #revision = 0;

  static init() {
    const again = () => setTimeout(() => this.sync(), 50);
    Hooks.on('canvasReady', again);
    Hooks.on('updateCombat', again);
    Hooks.on('deleteCombat', again);
    Hooks.on('createCombat', again);
    Hooks.on('canvasTearDown', () => { this.#revision++; this.#restore(); });
    Hooks.on('updateScene', (scene, changes) => {
      if (scene.id === canvas?.scene?.id && foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) again();
    });
    for (const hook of ['getSceneContextOptions', 'getSceneDirectoryEntryContext', 'getSceneNavigationContext']) {
      Hooks.on(hook, (_app, options) => this.#menu(options));
    }
    this.sync();
  }

  static #menu(options) {
    if (!Array.isArray(options)) return;
    const sceneOf = (li) => {
      const el = li?.[0] ?? li;
      const id = el?.dataset?.entryId ?? el?.dataset?.documentId ?? el?.dataset?.sceneId;
      return id ? game.scenes.get(id) : null;
    };
    options.push(
      {
        label: 'Fundo de batalha (Otherside)',
        icon: '<i class="fa-solid fa-image"></i>',
        visible: () => game.user.isGM,
        callback: (li) => pickBattleBg(sceneOf(li)),
      },
      {
        label: 'Remover fundo de batalha',
        icon: '<i class="fa-solid fa-image-slash"></i>',
        visible: (li) => game.user.isGM && !!sceneOf(li) && (!!battleBgOf(sceneOf(li)) || floorOptions(sceneOf(li).getFlag(MODULE_ID,FLOOR)).mode!=='off'),
        callback: (li) => save(sceneOf(li),'',floorOptions()),
      },
    );
  }

  /** Deve estar ligado agora? (combate iniciado nesta cena e a cena tem fundo de batalha) */
  static #wanted() {
    const scene = canvas?.scene;
    if (!scene || explorationMap(scene)) return null;
    const floor=floorOptions(scene.getFlag(MODULE_ID,FLOOR));
    const src=battleBgOf(scene) || (floor.mode!=='off' && sceneImage(scene));
    const c = game.combat;
    const prep=setting('staging');
    const staging=(game.user.isGM || prep?.open) && prep?.scene===scene.id;
    if (!src || (!c?.started && !staging) || (c?.scene && c.scene.id !== scene.id)) return null;
    return {src,floor,scene};
  }

  static async sync() {
    if (!canvas?.ready) return;
    const revision=++this.#revision;
    const desired=this.#wanted();
    if(!desired) return this.#restore();
    const {src,floor,scene}=desired;
    const id=JSON.stringify([scene.id,src,floor]);
    const r=canvas.dimensions?.sceneRect ?? canvas.dimensions;
    if(this.#state?.id===id && !this.#state.mesh.destroyed) return;
    this.#restore();
    let owned;
    try {
      const load = foundry.canvas?.loadTexture ?? globalThis.loadTexture;
      let tex;
      if(floor.mode!=='off' && !videoPath(src)){
        const surface=await composeFloor(src,floor,r);
        if(revision!==this.#revision || canvas.scene!==scene || !this.#wanted()) return;
        tex=owned=PIXI.Texture.from(surface);
      } else tex=await load(route(src));
      if(revision!==this.#revision || canvas.scene!==scene || !this.#wanted()) return;
      if (!tex) throw new Error('textura não carregou');
      const video = tex.baseTexture?.resource?.source ?? tex.source?.resource;
      if (video instanceof HTMLVideoElement) {
        video.loop = true;
        video.muted = true;
        video.play?.().catch(() => {});
      }
      const mesh = this.#findMesh();

      if (mesh) {
        this.#state = { id, owned, mesh, texture: mesh.texture, w: mesh.width, h: mesh.height, added: false };
        mesh.texture = tex;
        mesh.width = this.#state.w || r.width;
        mesh.height = this.#state.h || r.height;
      } else {
        // cena sem imagem de fundo: põe a imagem por baixo de tudo
        const sprite = new PIXI.Sprite(tex);
        sprite.x = r.x;
        sprite.y = r.y;
        sprite.width = r.width;
        sprite.height = r.height;
        sprite.zIndex = -1e9;
        const parent = canvas.primary ?? canvas.stage;
        parent.addChildAt(sprite, 0);
        this.#state = { id, owned, mesh: sprite, added: true };
      }
    } catch (err) {
      if (revision!==this.#revision) return;
      if(this.#state) this.#restore();
      else owned?.destroy(true);
      warn('fundo de batalha', err);
      if(game.user.isGM) ui.notifications.warn('Não foi possível aplicar o cenário. Confira o fundo e a textura do chão.');
    }
  }

  /** Procura a imagem de fundo da cena no canvas (muda de lugar entre versões do Foundry). */
  static #findMesh() {
    const direct = [canvas.primary?.background, canvas.environment?.background, canvas.level?.background].find((m) => m?.texture);
    if (direct) return direct;
    const scene = canvas.scene;
    const bgSrc = scene?.background?.src ?? scene?.img ?? scene?.levels?.contents?.[0]?.background?.src;
    if (!bgSrc) return null;
    const srcOf = (t) => t?.baseTexture?.resource?.src ?? t?.source?.resource?.src ?? t?.baseTexture?.cacheId ?? t?.source?.label ?? '';
    const want = decodeURIComponent(bgSrc).split('?')[0];
    const walk = (node, depth) => {
      if (!node || depth > 4) return null;
      if (node.texture && decodeURIComponent(srcOf(node.texture)).split('?')[0].endsWith(want)) return node;
      for (const ch of node.children ?? []) {
        const hit = walk(ch, depth + 1);
        if (hit) return hit;
      }
      return null;
    };
    return walk(canvas.primary, 0);
  }

  static #restore() {
    const s = this.#state;
    this.#state = null;
    if (!s) return;
    try {
      if (s.added) s.mesh.destroy?.();
      else if (s.mesh && !s.mesh.destroyed) {
        s.mesh.texture = s.texture;
        s.mesh.width = s.w;
        s.mesh.height = s.h;
      }
    } catch (err) {
      quiet('battle-bg: canvas já foi desmontado', err);
    } finally {
      s.owned?.destroy(true);
    }
  }
}

export const battleBgOf = scene => scene?.getFlag(MODULE_ID, FLAG) ?? '';

export async function pickBattleBg(scene) {
  if (!game.user.isGM || !scene) return;
  let src=battleBgOf(scene);
  const floor=floorOptions(scene.getFlag(MODULE_ID,FLOOR));
  const ranges=[
    ['height','Altura do chão',15,58],['perspective','Perspectiva',0,100],
    ['sample','Faixa inferior da imagem',2,30],['repeat','Repetições da textura',1,10],
    ['fade','Transição',0,60],['shade','Escurecimento',0,70]
  ];
  const content=`<section class="osc-surface">
    <div class="floor-preview"></div>
    <small role="status"></small>
    <div class="floor-path"><button type="button" data-file="src">Escolher fundo</button><span data-src></span>
      <button type="button" data-original>Usar cena</button></div>
    <label>Superfície<select name="mode">${Object.entries(surfaces).map(([id,label])=>`<option value="${id}" ${floor.mode===id?'selected':''}>${label}</option>`).join('')}</select></label>
    <div class="floor-path" data-tile><button type="button" data-file="tile">Escolher textura</button><span></span></div>
    <div data-adjust>
    ${ranges.map(([id,label,min,max])=>`<label data-row="${id}">${label}<input type="range" name="${id}" min="${min}" max="${max}" value="${floor[id]}"><output></output></label>`).join('')}
    <label data-tint><input type="checkbox" name="tint" ${floor.tint?'checked':''}> Harmonizar com as cores do cenário</label>
    </div></section>`;
  let ready=false,rev=0;
  const result=await Janela.wait({
    window:{title:'Cenário de batalha · '+scene.name},position:{width:580},content,
    buttons:[{action:'apply',label:'Aplicar',callback:()=>ready},{action:'cancel',label:'Cancelar',callback:()=>false}],
    rejectClose:false,
    render:(_event,dialog)=>{
      dialog ??= _event.target;
      const root=dialog.element.querySelector('.osc-surface');
      const q=sel=>root.querySelector(sel);
      const preview=document.createElement('canvas'),note=q('small');
      preview.setAttribute('aria-label','Prévia do cenário');
      q('.floor-preview').replaceChildren(preview);
      const apply=dialog.element.querySelector('[data-action="apply"]');
      const cache=new Map();
      const image=path=>{
        if(!cache.has(path)) cache.set(path,loadStill(path).catch(err=>{cache.delete(path);throw err;}));
        return cache.get(path);
      };
      const flag=ok=>{ready=ok;if(apply)apply.disabled=!ok;};
      const draw=async()=>{
        const version=++rev;
        flag(false);
        const path=src||sceneImage(scene),auto=floor.mode==='auto',off=floor.mode==='off';
        q('[data-src]').textContent=src?src.split('/').pop():'Fundo da cena';
        q('[data-tile] span').textContent=floor.tile.split('/').pop()||'Selecione uma imagem';
        q('[data-tile]').hidden=floor.mode!=='custom';
        q('[data-adjust]').hidden=off;
        q('[data-tint]').hidden=auto;
        for(const [id] of ranges){
          const row=q('[data-row="'+id+'"]');
          row.hidden=id==='repeat'?auto:id==='sample'?!auto:false;
          row.querySelector('output').textContent=floor[id]+(id==='repeat'?'×':'%');
        }
        note.textContent='Carregando…';
        preview.hidden=true;
        if(!path||videoPath(path)){
          note.textContent=off?(path?'Vídeo original durante o combate.':'A cena manterá o fundo original.'):'Escolha uma imagem estática para usar o chão.';
          return flag(off);
        }
        try{
          const bg=await image(path);
          if(version!==rev)return;
          if(floor.mode==='custom'&&!floor.tile)throw Error('Escolha uma textura para o chão.');
          const tile=floor.mode==='custom'?await image(floor.tile):null;
          if(version!==rev)return;
          const ratio=(scene.width||bg.width)/(scene.height||bg.height);
          preview.width=Math.min(640,Math.round(380*ratio));
          preview.height=Math.round(preview.width/ratio);
          paintFloor(preview,bg,floor,tile);
          preview.hidden=false;
          note.textContent=off?'Apenas durante o combate.':'Durante a preparação, o piso realinha as criaturas.';
          flag(true);
        } catch(err){if(version===rev)note.textContent=err.message;}
      };
      root.addEventListener('input',e=>{
        const el=e.target;
        if(!Object.hasOwn(floor,el.name))return;
        floor[el.name]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
        draw();
      });
      q('[data-original]').onclick=()=>{src='';draw();};
      for(const button of root.querySelectorAll('[data-file]')) button.onclick=()=>{
        const tile=button.dataset.file==='tile';
        const FP=foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
        new FP({type:tile?'image':'imagevideo',current:tile?floor.tile:src,callback:path=>{
          if(tile)floor.tile=path;
          else src=path;
          draw();
        }}).render(true);
      };
      draw();
    }
  });
  if(result!==true || !ready) return;
  await save(scene,src,floorOptions(floor));
  ui.notifications.info('Cenário de batalha salvo para '+scene.name+'.');
  return true;
}
