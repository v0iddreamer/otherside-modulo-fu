import { floorOptions } from './battle-floor.mjs';
import { MODULE_ID } from './util.mjs';

const names = { arena: 'OtherSide · Campo de batalha', camp: 'OtherSide · Acampamento' };
const managed = (scene, kind) => scene?.getFlag(MODULE_ID, 'stageKind') === kind;

export const explorationMap = scene => !!scene?.getFlag?.(MODULE_ID,'explore')?.on;

// Reaproveitar a arena apenas quando não sobrou nenhum participante anterior.
// Não apagar documentos do mestre ao preparar a próxima luta.
export const occupiedArena=scene=>managed(scene,'arena')&&[...(scene.tokens??[])].some(t=>
  t.actorId||t.actor||t.getFlag?.(MODULE_ID,'spawned')||t.flags?.[MODULE_ID]?.attempt);

export async function stageScene(kind, exclude) {
  if (!game.user.isGM || !names[kind]) throw Error('Cena indisponível.');
  const existing = game.scenes.find(s => s.id!==exclude && !explorationMap(s) && managed(s, kind) && !occupiedArena(s) && ![...game.combats].some(c => c.scene?.id === s.id));
  if (existing) return existing;
  const src = `modules/${MODULE_ID}/styles/${kind}.png`;
  const id = foundry.utils.randomID();
  const scene = await CONFIG.Scene.documentClass.create({
    name: names[kind], width: 2000, height: 1125, padding: 0, navigation: false,
    grid: { type: 0, size: 120 }, tokenVision: false, fog: { exploration: false },
    levels: [{ _id: id, name: 'Palco', background: { src } }], initialLevel: id,
    flags: { [MODULE_ID]: { stageKind: kind } },
  }, { renderSheet: false, keepEmbeddedIds: true });
  if (!scene) throw Error('Falha ao criar a cena de ' + names[kind]);
  return scene;
}

export async function enterScene(scene) {
  if (!scene) throw Error('Cena de destino ausente.');
  if (canvas.scene?.id === scene.id && canvas.ready && scene.active) return;
  let timer, hook;
  const ready = new Promise(resolve => {
    hook = Hooks.on('canvasReady', view => {
      if ((view?.scene ?? canvas.scene)?.id === scene.id) resolve();
    });
  });
  try {
    await scene.activate({ pullUsers: true });
    if (canvas.ready && canvas.scene?.id === scene.id) return;
    await Promise.race([ready, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('A cena demorou para carregar: ' + scene.name)), 30000);
    })]);
  } finally {
    clearTimeout(timer);
    Hooks.off('canvasReady', hook);
  }
}

// Só as cópias criadas pelo gerador recebem PV. Nunca atualize a ficha de origem.
export async function fillEncounterHP(tokens) {
  for (const token of tokens) {
    const actor = token.actor;
    if (token.actorLink || !actor?.isToken) throw Error('O inimigo precisa de uma ficha independente.');
    const hp = actor.system.resources.hp;
    if (Number.isFinite(hp.max) && hp.max > 0 && hp.value !== hp.max) {
      await actor.update({ 'system.resources.hp.value': hp.max });
    }
  }
}

export function formation(rect, index, count, size, token = {}, footprint = size, floor = null) {
  const grounded = floor && floor.mode!=='off';
  const depth = grounded ? rect.height*floor.height/100 : 0;
  const columns = grounded ? Math.max(Math.round(Math.sqrt(count*1.4)),Math.min(count, Math.floor(rect.width*.37/(footprint*1.08)))) : Math.round(Math.sqrt(count * 1.4));
  const cols = Math.min(count,columns);
  const rows = Math.ceil(count / cols);
  const row = Math.floor(index / cols);
  const inRow = Math.min(cols,count - row * cols);
  const dx = Math.min(Math.max(footprint * 1.24,size * 2), rect.width * (grounded ? .37 : .53) / cols);
  const dy = Math.min(Math.max(footprint * 1.1,size * 1.8), rect.height * .56 / rows);
  // A referência da formação é a base do token, mesmo com alturas diferentes.
  const feet=rect.y+rect.height-depth*(rows===1 ? .48 : .65-.46*row/(rows-1));
  const tokenH=size*(token.height||1);
  return {
    x: Math.round(rect.x + rect.width * (grounded ? .38 : .51) + (index % cols - (inRow - 1) / 2) * dx - size * (token.width || 1) / 2),
    y: grounded ? Math.round(Math.max(rect.y, feet-tokenH)) : Math.round(rect.y + rect.height * .49 + (row - (rows - 1) / 2) * dy - size * (token.height || 1) / 2),
  };
}

/**
 * Um passo de tamanho (meio quadrado) para a criatura: muda o token inteiro, e não só o desenho, para o clique,
 * a mira e as animações acompanharem. Os pés ficam onde estavam. Sem mudança possível, devolve null.
 */
export function resized(token, step, grid) {
  const big = Math.max(token.width, token.height);
  const next = Math.min(Math.max(9, big), Math.max(.5, (Math.round(big * 2) + step) / 2));
  if (next === big) return null;
  const side = v => Math.max(.5, Math.round(v * next / big * 2) / 2);
  const width = side(token.width), height = side(token.height);
  return { width, height, x: Math.round(token.x + (token.width - width) * grid / 2), y: Math.round(token.y + (token.height - height) * grid) };
}

export function frameStage() {
  if (!managed(canvas.scene, 'arena') && !managed(canvas.scene, 'camp')) return;
  const { x, y, width, height } = canvas.dimensions.sceneRect;
  canvas.pan({ x: x + width / 2, y: y + height / 2, scale: Math.max(window.innerWidth / width, window.innerHeight / height) });
}

export async function spawnEnemies(scene,actors,independent=true,offset=0,attempt=null) {
      if(!actors.length)return [];
      if(!scene||canvas.scene?.id!==scene.id||explorationMap(scene))throw Error('Abra a arena para adicionar criaturas.');
      const r=canvas.dimensions.sceneRect;
      const footprint = canvas.grid.size * Math.max(1,...actors.map(a => Math.max(a.prototypeToken?.width || 1,a.prototypeToken?.height || 1)));
      const floor=floorOptions(scene.getFlag(MODULE_ID,'battleFloor'));
      if(floor.mode==='off') Object.assign(floor,{mode:'stage',height:40});
      const docs = await Promise.all(actors.map(async (actor, i) => {
        const pos = formation(r, offset+i, offset+actors.length, canvas.grid.size, actor.prototypeToken, footprint, floor);
        const doc = await actor.getTokenDocument({ ...pos, hidden: false });
        const data = doc.toObject();
        if (independent) {
          data.actorLink = false;
          data.disposition = -1;
          data.lockRotation = true;
          data.rotation = 0;
          if (data.texture) data.texture.scaleY=Math.abs(data.texture.scaleY||1);
        }
        if(data.texture) data.texture.scaleX=-Math.abs(data.texture.scaleX||1);
        foundry.utils.setProperty(data, `flags.${MODULE_ID}.spawned`, true);
        if(attempt) foundry.utils.setProperty(data, `flags.${MODULE_ID}.attempt`, attempt);
        return data;
      }));
      const tokens = docs.length ? await scene.createEmbeddedDocuments('Token', docs) : [];
      try {
        if(tokens.length!==actors.length)throw Error('O Foundry não criou todos os tokens.');
        if (independent) await fillEncounterHP(tokens);
        return tokens;
      } catch(error) {
        if(tokens.length) await scene.deleteEmbeddedDocuments('Token',tokens.map(t=>t.id));
        throw error;
      }
}
