import { esc, setting, isStreamUser } from '../../util.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { DICE, THREAT, TERRAINS, travelMods, travelStep, hexPerDay, transport, finalDie } from '../../explore-travel.mjs';
import { ingredients } from '../interlude/camp.mjs';
import { lequeOn } from '../leque/hud.mjs';

const VOTE_DELAY = 3000;
/** Quanto tempo o resultado da viagem fica na frase do alto. */
const ROLL_MS = 9000;
export const parse = (k) => {
  const [i, j] = String(k).split(',').map(Number);
  return { i, j };
};

// Mesma instância de Explore para a votação, o deslocamento e o diário.
export const journey = {
  /* ------------------------------------------------------------ voto e passo */
  _clickHex(k) {
    const here = this.partyHex();
    const st = this.state();
    if (!here || st.locked || this.event || this.planning || this.rolling || st.dg) return;
    if(k===here && game.user.isGM) return this.arrive(k,true);
    if (!this.neighbors(here).includes(k)) return;
    if (game.user.isGM) return this.step(k); // mestre desempata / força
    if (isStreamUser()) return;
    const mine = this.votes.get(game.user.id) === k ? null : k;
    this._applyVote(game.user.id, mine);
    Bus.emit('xvote', { u: game.user.id, k: mine, s: canvas.scene.id });
  },
  _applyVote(u, k) {
    if (!this._voters().some(v => v.id === u)) return;
    const here = this.partyHex();
    if (k && (!here || !this.neighbors(here).includes(k) || this.state().locked || this.event || this.state().dg)) return;
    if (k) this.votes.set(u, k);
    else this.votes.delete(u);
    if (isActiveGM()) this._checkMajority();
    this.refresh(true);
  },
  _voters() {
    const sid = setting('streamUser');
    return game.users.filter((u) => u.active && !u.isGM && u.id !== sid);
  },
  _tally() {
    const m = new Map();
    const voters = new Map(this._voters().map(u => [u.id, u]));
    for (const [uid, k] of this.votes) {
      const u = voters.get(uid);
      if (!u) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(u);
    }
    return m;
  },
  _checkMajority() {
    const need = Math.floor(this._voters().length / 2) + 1;
    let win = null;
    for (const [k, us] of this._tally()) if (us.length >= need) win = k;
    if (win === (this.countdown?.k ?? null)) return;
    clearTimeout(this._voteTimer);
    this.countdown = win ? { k: win, at: Date.now() + VOTE_DELAY } : null;
    Bus.emit('xcount', { c: this.countdown, s: canvas.scene.id });
    const sceneId = canvas.scene.id;
    if (win) this._voteTimer = setTimeout(() => {
      if (!isActiveGM() || canvas.scene?.id !== sceneId || this.countdown?.k !== win) return;
      if ((this._tally().get(win)?.length ?? 0) <= this._voters().length / 2) return this._checkMajority();
      if (this.state().locked || this.event || this.planning || this.rolling || this.state().dg || !this.partyHex() || !this.neighbors(this.partyHex()).includes(win)) {
        this.countdown = null;
        this.votes.clear();
        Bus.emit('xclear',{s:canvas.scene.id});
        return this.refresh(true);
      }
      this.step(win);
    }, VOTE_DELAY);
  },
  async step(k,dragFrom=null) {
    if (!game.user.isGM || this._stepping || this.planning || this.event || this.rolling) return;
    const t = this.partyToken();
    const from = dragFrom ?? this.partyHex();
    if (!t || !from) return ui.notifications.warn('Defina o token do grupo no editor (ferramenta GRUPO).');
    if(from===k || this.state().dg) return;
    this._stepping = true;
    clearTimeout(this._voteTimer);
    this.votes.clear();
    this.countdown = null;
    Bus.emit('xclear', { s: canvas.scene.id });
    try {
      const st = this.state();
      const before = this.clock();
      const heroes = this.heroes();
      const mods = travelMods(heroes);
      const routeDie = Math.max(st.routeDie||0,this.dieOf(from),this.dieOf(k));
      const destination=st.on && this.content(k);
      const stop=['assentamento','ruina'].includes(this.terrainOf(k)) ||
        ['assentamento','ruina'].includes(destination?.type);
      const progress=travelStep(st,transport(mods,st.transport).current.mult,{now:this.elapsed(),stop});
      const {due}=progress;
      const needsTest=due && !st.travelPaid;
      const c = canvas.grid.getCenterPoint(parse(k));
      if(!dragFrom) await t.document.update({ x: c.x - t.w / 2, y: c.y - t.h / 2 },{oscTravel:true});
      this._tokenHex=k;
      const visited = [...st.visited.filter((v) => v !== k), k];
      const terr = TERRAINS[this.terrainOf(k)]?.label ?? '';
      const log = [...st.log, { d: before.day, p: before.per, txt: `→ ${terr}` }].slice(-40);
      const trail = st.trail.at(-1) === from ? st.trail : [from];
      await this.save({visited,log,routeDie:st.travelPaid?0:routeDie,
        travelPaid:!!st.travelPaid && !due,travelLeft:progress.travelLeft,trail:[...trail,k].slice(-128)});
      try { await game.time.advance(progress.seconds); }
      catch(err){console.warn('OtherSide | Relógio',err);ui.notifications.warn('O relógio não avançou. Confira o horário do mundo.');}
      try { this._emitPan(c, 1); } catch(err){ console.warn('OtherSide | Câmera',err); }
      if(needsTest) await this._testTravel(k,routeDie,true);
      if(!this.event) await this.arrive(k);
    } catch(err){
      console.error('OtherSide | Movimento',err);
      ui.notifications.error('Movimento · '+err.message);
    } finally {
      this._stepping = false;
    }
  },
  async _testTravel(k,die,automatic=false){
    if(this.rolling || this.event || !game.user.isGM) return;
    this.rolling=true;
    try{
      const heroes=this.heroes();
      await this.travelRoll(die,travelMods(heroes),heroes,false,async roll=>{
        if(!automatic || roll.kind || roll.cartoOk){
          await this.openEvent(k,null,roll);
          if(automatic && this.event?.roll===roll) this.event.arrival=k;
        }
        await this._logRoll(roll,false,!automatic);
      });
    }catch(err){
      console.error('OtherSide | Viagem',err);
      ui.notifications.error('Viagem · '+err.message);
    }finally{this.rolling=false;}
  },
  async arrive(k,townsOnly=false) {
    if(!game.user.isGM || !k) return;
    let ct=this.content(k);
    if(!ct && this.terrainOf(k)==='assentamento'){
      ct={type:'assentamento',name:'Assentamento',level:null,ref:'',actors:[],note:'',once:false,done:false};
    }
    if(!ct && this.terrainOf(k)==='ruina') ct={type:'ruina',name:'Ruína',once:false};
    if(!ct || (townsOnly && !['assentamento','ruina'].includes(ct.type))) return;
    if(!ct.done || ['assentamento','ruina','npc'].includes(ct.type)) return this.openEvent(k,ct,null);
  },
  _notifyRoll({die,total,kind,reroll}){
    if(!DICE.includes(die)||!Number.isInteger(total)||total<1||total>die) return;
    this.lastTravel=(reroll?'Cartografia':'Viagem')+' d'+die+' → '+total+' · '+(kind==='perigo'?'Perigo':kind==='descoberta'?'Descoberta':'Sem incidentes');
    // no Leque o resultado aparece na frase do alto, para todos; nos outros layouts, no aviso do Foundry
    if(lequeOn()){
      this.rolled={die,total,kind,until:Date.now()+ROLL_MS};
      setTimeout(()=>this.refresh(),ROLL_MS+50);
    }else globalThis.ui?.notifications?.info?.(this.lastTravel);
    this.refresh();
  },
  async _logRoll(r, reroll = false, manual=false) {
    const notice={s:canvas.scene.id,die:r.die,total:r.total,kind:r.kind,reroll};
    Bus.emit('xtravel',notice);
    this._notifyRoll(notice);
    const txt = `${reroll ? 'Cartografia' : 'Viagem'} d${r.die} → ${r.total} · ${r.kind ?? 'sem incidentes'}`;
    const st=this.state();
    const advance=manual && !st.routeDie;
    const progress=reroll ? {} : {routeDie:0,travelPaid:advance,travelLeft:advance?hexPerDay(st):0};
    try { await this.save({lastTravel:txt,...progress, log:[...st.log,{...this._now(),txt}].slice(-40)});
    } catch(err){
      console.warn("OtherSide | Diário",err);
      ui.notifications.warn("Viagem · Não foi possível salvar a rolagem no diário.");
    }
  },
  async travelRoll(baseDie, mods, heroes, reroll = false, onResult=null) {
    const die = finalDie(baseDie, mods);
    const r = await new (globalThis.foundry?.dice?.Roll ?? globalThis.Roll)(`1d${die}`).evaluate();
    const total = r.total;
    const kind = total >= 6 ? 'perigo' : total <= mods.discover ? 'descoberta' : null;
    const result={ die, base: baseDie, total, kind, cartoOk: !reroll && mods.cartography.length > 0, grimoire: mods.grimoire };
    if(onResult) await onResult(result);
    const problem=(label,err)=>{
      console.warn('OtherSide | Viagem',err);
      ui.notifications.warn('Viagem · '+label+' falhou. O resultado continua no mapa.');
    };
    const notes = [];
    if (mods.stepDown) notes.push(`Viajante Experiente (${esc(mods.stepDown)}): d${baseDie} → d${die}`);
    if (mods.discoverBy) notes.push(`Caçador de Tesouros (${esc(mods.discoverBy)}): descoberta com ${mods.discover} ou menos`);
    const mode = transport(mods,this.state().transport).current;
    if (mode.mult !== 1) notes.push(`${esc(mode.label)} · distância ×${mode.mult}`);
    if (reroll) notes.push('Cartografia: rolagem refeita, vale a nova');
    // Prático: recupera NP Pontos de Inventário depois de cada teste de Viagem
    for (const { actor, level } of reroll ? [] : mods.resourceful) {
      const ip = actor.system?.resources?.ip;
      if (!ip) continue;
      const before = Number(ip.value ?? 0);
      const v = Math.min(Number(ip.max ?? 0), before + level);
      if (v > before) {
        try { await actor.update({ 'system.resources.ip.value': v }); }
        catch(err){problem('Prático',err);continue;}
        notes.push(`Prático (${esc(actor.name)}): +${v - before} PI`);
      }
    }
    for (const ck of reroll ? [] : mods.cook) try {notes.push(`Cozinheiro Viajante (${esc(ck.name)}): ${esc(await ingredients(ck.actor,ck.level*2))}`);} catch(err){problem('Ingredientes',err);}

    const head = kind === 'perigo' ? 'PERIGO!' : kind === 'descoberta' ? 'DESCOBERTA!' : 'SEM INCIDENTES';
    try {await r.toMessage({
      speaker: { alias: 'Teste de Viagem' },
      flavor: `<div class="osc-exp-chat"><b>${head}</b> · ${THREAT[die] ?? ''} d${die}${notes.length ? `<ul>${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}</div>`,
    });} catch(err){problem('Chat',err);}
    return result;
  },
};
