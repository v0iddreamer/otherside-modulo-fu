import { Janela } from '../leque/janela.mjs';
import { sessionExp } from '../../rules/table.mjs';
import { awardSession } from './operations.mjs';
/**
 * 0.27.0 — Interlúdio: descanso e cena de descanso.
 *
 * Regras: descanso LB p.90 (barraca mágica 4 PI p.104, hospitalidade, local seguro, estalagem p.125),
 * Laços e cena de descanso LB p.56–57 e p.91 (uma escolha por PJ: criar Laço, adicionar ou trocar emoção),
 * Atividades de Acampamento Natural Fantasy p.130 (regra opcional; benefício até o próximo descanso),
 * EXP de fim de sessão LB p.226 (5 + Ultima gastos por vilões + Fabula gastos pelo grupo ÷ PJs, arredondado para baixo, p. 33).
 *
 * Estado: setting world 'interlude' (só o mestre ativo grava). Jogadores pedem pelo socket 'ilreq';
 * Laços o próprio dono grava na ficha dele. Contagem de Pontos de Fabula e Ultima gastos: setting 'sessionPoints'.
 */
import { MODULE_ID, esc, setting, streamOn } from '../../util.mjs';
import { fitAll, frameAttr } from '../../art-fit.mjs';
import { colorOf, pickHeroColor } from '../../hero-color.mjs';
import { stageScene, enterScene } from '../../scenes.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { Shell } from '../shell/shell.mjs';
import { Leque, lequeOn } from '../leque/hud.mjs';
import { draft, resetDraft, watchPicks, restView, bondSheet, newBond, setChip } from '../leque/rest.mjs';
import { partyHeroes } from '../../explore-travel.mjs';
import { Settlements, TENT_IP } from '../settlements/settlement.mjs';
import { artOf, BOND_PAIRS, BOND_MAX, emotionPt, bondsOf, writeBonds, fpOf, isVillain, res } from '../../fu.mjs';

import { activityPanel, preview, buffs, catalog, choices, chooseFlavor, cooking, eligible, ingredients, known, resolveActivity, snapshot, tastes } from './camp.mjs';

const PLACES = { ermos: 'NOS ERMOS', assentamento: 'NO ASSENTAMENTO' };
const FLAG_CAMP = 'camp';

/** O ator Grupo que paga pelos heróis: o que está no mapa de onde vieram ou, sem ele, o único Grupo do mundo que tem algum deles. */
export function groupOf(heroes, origin) {
  const holds = (a) => a?.type === 'party' && partyHeroes(a).some((h) => heroes.includes(h));
  const tokens = game.scenes?.get?.(origin)?.tokens;
  const onMap = [...(tokens?.values?.() ?? tokens ?? [])].map((t) => t.actor).find(holds);
  if (onMap) return onMap;
  const groups = game.actors.filter((a) => holds(a) && [...(a.system?.characters ?? [])].length);
  return groups.length === 1 ? groups[0] : null;
}

// A ficha lê os mesmos marcadores que a HUD, sem criar um efeito mecânico em duplicidade.
export function campSheet(app,html){
  const h=app.actor ?? app.document;
  if(h?.type!=='character'|| !h.isOwner || !h.system?.resources || setting('enabled')===false) return;
  const root=app.element?.querySelector ? app.element : html;
  const header=root?.querySelector?.('.sheet-header .header-fields');
  if(!header) return;
  header.querySelector('.osc-sheet-camp')?.remove();
  const list=buffs(h);
  if(!list.length) return;
  header.insertAdjacentHTML('beforeend',`<details class="osc-sheet-camp"><summary>Acampamento · ${list.length}</summary>
    ${list.map(b=>`<p><b>${esc(b.name)}</b> · ${esc(b.from)}<br>${esc(b.desc)}</p>`).join('')}
    <small>Registre o uso em Acampamento. Treinamento Marcial expira no descanso longo, com baixa manual.</small></details>`);
}

export const Interlude = {
  root: null,
  _fp: new Map(),
  _typing: null,

  init(stageRoot) {
    // 18/12: na casca, o Interlúdio é um modo (faixa + barra do mestre) e o painel é a janela central
    Shell.register('interlude', {
      priority: 40,
      active: () => this.visible(),
      leque: () => this._lequeView(),
      strip: () => ({ label: `INTERLÚDIO · ${PLACES[this.st().place] ?? ''}`, right: this.st().rested ? 'DESCANSO FEITO' : '' }),
      gm: () => {
        const s = this.st();
        const items = s.rested ? [] : Object.entries(PLACES).map(([k, l]) => ({ il: 'place', v: k, label: l, on: s.place === k }));
        if (!s.rested) {
          items.push(...(s.place === 'assentamento' ? [2,3,4].map(level=>({il:'set-inn',v:String(level),label:Settlements.LEVELS[level].label+' · '+Settlements.LEVELS[level].inn+'z por PJ'})) : [
            { il: 'set-safe', label:'LOCAL SEGURO' },
            { il: 'set-tent', label: `BARRACA MÁGICA · ${TENT_IP} PI` }]),
            { il: 'set-host', label: 'HOSPITALIDADE' },
            { il: 'rested', label: 'JÁ DESCANSARAM', title: 'Ex.: estalagem no card do assentamento' },
          );
        }
        items.push({ il: 'close', label: 'ENCERRAR INTERLÚDIO', end: true });
        return { title: 'INTERLÚDIO', items };
      },
      onClick: (ev) => this._onClick(ev),
    });
    this.root = document.createElement('div');
    this.root.className = 'osc-il';
    this.root.hidden = true;
    (stageRoot ?? document.body).appendChild(this.root);
    this.tray = document.createElement('details');
    this.tray.className='osc-benefits';
    (stageRoot ?? document.body).appendChild(this.tray);
    this.tray.addEventListener('click',ev=>this._onClick(ev).catch(err=>fail('benefício',err)));
    this.root.addEventListener('click', (ev) => this._onClick(ev).catch((err) => fail('interlúdio', err)));
    const inspect=ev=>{
      const label=ev.target.closest?.('.camp-library label');
      if(!label) return;
      const library=label.closest('.camp-library');
      const item=catalog.find(a=>a.id===label.querySelector('input').value);
      library.querySelector('.camp-preview').innerHTML=preview(item);
      library.querySelector('.is-current')?.classList.remove('is-current');
      label.classList.add('is-current');
      const ids=[...library.querySelectorAll('input:checked')].map(el=>el.value);
      const count=Number(library.dataset.base)+ids.length;
      library.parentElement.querySelector('[data-count]').textContent=count+' / 2';
      library.querySelector('button').disabled=count!==2;
      library.querySelector('.camp-chosen').textContent=count>2?'Escolha apenas duas':ids.map(id=>catalog.find(a=>a.id===id).name).join(' · ') || 'Selecione as atividades';
    };
    for(const type of ['mouseover','focusin','change']) this.root.addEventListener(type,inspect);
    this.root.addEventListener('contextmenu',ev=>{
      const btn=ev.target.closest('.osc-camp-pick');
      if(btn){ev.preventDefault(); pickHeroColor(game.actors.get(btn.dataset.actor));}
    });
    Hooks.on('renderApplicationV2',campSheet);
    window.addEventListener('resize',()=>fitAll(this.root,'.camp-art img,.camp-mini img'));
    this.root.addEventListener('input',ev=>{
      if(ev.target.dataset.draft==='name' && draft.bond){
        draft.bond.name=ev.target.value;
        ev.target.closest('[data-box]').querySelector('[data-il="bond"]').disabled=!(draft.bond.name.trim() && draft.bond.emo);
        return;
      }
      const box=ev.target.closest('[data-box="exp"]');
      if(!box) return;
      const {each,heroes}=this._shares(box);
      box.querySelector('output').textContent=heroes.length ? each+' EXP cada' : 'Escolha os participantes';
    });
    this.root.addEventListener('change', ev => {
      if (!ev.target.matches('select[name="mode"]')) return;
      const box = ev.target.closest('[data-box]');
      const create = ev.target.value === 'new';
      box.querySelector('[name="name"]').hidden = !create;
      const which = box.querySelector('[name="which"]');
      if (which) which.hidden = create;
      box.querySelector('[name="remove"]').hidden=ev.target.value!=='swap';
    });
    this.root.addEventListener('focusout', () => setTimeout(() => this._pending && this.refresh(), 0));
    Bus.on('ilreq', (msg) => {
      if (isActiveGM()) this._queue(msg).catch((err) => fail('interlúdio: pedido', err));
    });
    Hooks.on('canvasReady', () => this.refresh());
    Hooks.on(`${MODULE_ID}.redraw`, () => lequeOn() && this.refresh());
    Hooks.on(`${MODULE_ID}.interlude`, (place, opts) => this.toggle(place, opts));
    for (const a of game.actors ?? []) this._seeFp(a);
    const seeTokens = () => canvas?.scene?.tokens?.forEach?.((t) => this._seeFp(t.actor));
    seeTokens();
    Hooks.on('canvasReady', seeTokens);
    Hooks.on('createActor', (a) => this._seeFp(a));
    Hooks.on('createToken', (t) => this._seeFp(t.actor));
    Hooks.on('createCombatant', (c) => this._seeFp(c.actor));
    const spent = (actor, ch) => {
      const fp = ch?.system?.resources?.fp?.value;
      if (actor && fp !== undefined) this._countFp(actor, Number(fp));
    };
    Hooks.on('updateActor', (actor, ch) => {
      spent(actor, ch);
      if (ch?.flags?.[MODULE_ID] || (this.st().on && ch?.system)) this.refresh();
    });
    // criatura da arena é ficha solta: no Foundry a mudança dela chega pelo token, e não pela ficha da barra lateral.
    // Se os dois avisos vierem, o segundo já encontra o valor novo e não conta de novo.
    Hooks.on('updateActorDelta', (delta, ch) => spent(delta.parent?.actor, ch));
    this.refresh();
  },

  st() {
    const s = setting('interlude') ?? {};
    return { members:s.members, before:s.before, session:s.session, origin: s.origin, camp: s.camp, on: !!s.on, place: s.place ?? 'ermos', rested: !!s.rested, picks: s.picks ?? {} };
  },
  visible() {
    const s = this.st();
    return s.on && (!s.camp || s.camp === canvas?.scene?.id);
  },
  async _set(patch) {
    if (!game.user.isGM) return;
    await game.settings.set(MODULE_ID, 'interlude', { ...this.st(), ...patch });
  },

  heroes(all=false) {
    const s=this.st();
    const ids=all || !s.on ? null : s.members;
    return game.actors.filter(a=>a.type==='character' && a.hasPlayerOwner && (!ids || ids.includes(a.id)));
  },

  async toggle(place = null, opts = {}) {
    if (!isActiveGM() || this.moving || this.resting) return;
    if(this.st().on && this.visible() && setting('restPending')?.kind)return ui.notifications.warn('Retome o descanso antes de sair do interlúdio.');
    this.moving = true;
    const s = this.st();
    const origin = canvas.scene;
    try {
      if (s.on) {
        if (!this.visible() && game.scenes.get(s.camp)) return await enterScene(game.scenes.get(s.camp));
        const back = game.scenes.get(s.origin);
        if (back && back.id !== origin.id) await enterScene(back);
        this.selection = null;
        return await this._set({ on: false, origin: null, camp: null });
      }
      const camp = await stageScene('camp');
      await enterScene(camp);
      this.selection = null;
      const before = opts.before ?? snapshot(this.heroes());
      await this._set({ on: true, origin: origin.id, camp: camp.id, place: place ?? 'ermos', rested: false, session:foundry.utils.randomID(), members:Object.keys(before), before, picks: {} });
      if(opts.rested) await this._confirmRest(opts.before);
    } catch (err) {
      ui.notifications.error('OtherSide · ' + err.message);
      if (origin && canvas.scene?.id !== origin.id) await enterScene(origin);
    } finally { this.moving = false; }
  },

  async _confirmRest(before) {
    const s=this.st();
    if(s.rested) return;
    for(const h of this.heroes()){
      // Natural Fantasy p. 133 não equipara todo descanso a um descanso longo.
      const retained=buffs(h).filter(m=>m.key==='multi');
      if(retained.length) await h.setFlag(MODULE_ID,FLAG_CAMP,retained);
      else if(buffs(h).length) await h.unsetFlag(MODULE_ID,FLAG_CAMP);
      if(s.place==='assentamento' && cooking(h)){
        const result=await ingredients(h,cooking(h));
        await ChatMessage.create({speaker:{alias:'Culinária'},content:esc(h.name+' · '+result)});
      }
    }
    await this._set({rested:true,before:before ?? s.before});
  },
  _benefits(){
    if(!this.tray) return;
    const rows=[];
    if(!streamOn() && setting('enabled')!==false) for(const h of this.heroes(true).filter(h=>h.isOwner)){
      const count=Number(h.getFlag(MODULE_ID,'campFlavors')||0);
      if(count) rows.push(`<div><b>${esc(h.name)} · ${count} sabores a escolher</b><select aria-label="Sabor">${Object.entries(tastes).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><button data-il="taste" data-actor="${h.id}">Receber ingrediente</button></div>`);
      for(const m of buffs(h)) rows.push(`<div><b>${esc(h.name)} · ${esc(m.name)}</b><p>${esc(m.desc)}</p><small>De ${esc(m.from)}</small>${m.key==='map'?' · Usar na viagem':`<button data-il="used" data-actor="${h.id}" data-v="${esc(m.id)}">${m.key==='multi'?'Usado ou descanso longo':'Marcar como usado'}</button>`}</div>`);
    }
    this.tray.hidden=!rows.length;
    this.tray.innerHTML=`<summary>⛺ Acampamento · ${rows.length}</summary>${rows.join('')}`;
  },

  /* ------------------------------------------------------------ pontos gastos na sessão */
  /** Guarda o saldo de pontos assim que a ficha aparece: sem isso, o primeiro gasto dela não teria com o que comparar. */
  _seeFp(actor) {
    const key = actor?.uuid ?? actor?.id;
    if (key && !this._fp.has(key)) this._fp.set(key, fpOf(actor));
  },
  async _countFp(actor, now) {
    const before = this._fp.get(actor.uuid??actor.id);
    this._fp.set(actor.uuid??actor.id, now);
    if (!isActiveGM() || before === undefined || now >= before) return;
    const write=async()=>{
      const sp = { fabula: 0, ultima: 0, ...(setting('sessionPoints') ?? {}) };
      if (actor.type === 'character') sp.fabula += before - now;
      else if (isVillain(actor)) sp.ultima += before - now;
      else return;
      await game.settings.set(MODULE_ID, 'sessionPoints', sp);
    };
    this.pointWrites=(this.pointWrites??Promise.resolve()).then(write,write);
    return this.pointWrites;
  },

  /* ------------------------------------------------------------ pedidos */
  _req(op, data) {
    const msg = { t: 'ilreq', op, ...data, session:this.st().session, u: game.user.id };
    if (isActiveGM()) return this._queue(msg);
    Bus.emit('ilreq', msg);
  },
  _queue(msg) {
    const next=(this.pending ?? Promise.resolve()).then(()=>this._apply(msg));
    this.pending=next.catch(()=>{});
    return next;
  },
  async _apply(msg) {
    const s=this.st();
    const actor=this.heroes(['used','taste'].includes(msg.op)).find(h=>h.id===msg.actorId);
    const user=game.users.get(msg.u);
    if(!actor || !user?.active || !(user.isGM || actor.testUserPermission(user,'OWNER'))) return;
    if(msg.op==='used'){
      const list=buffs(actor);
      const index=list.findIndex(b=>b.id===msg.id && b.key!=='map');
      if(index<0) return;
      return actor.setFlag(MODULE_ID,FLAG_CAMP,list.filter((_,i)=>i!==index));
    }
    if(msg.op==='taste') return chooseFlavor(actor,msg.taste);
    if(!s.on || !this.visible() || s.session!==msg.session || this.moving) return;
    const prev=s.picks[actor.id] ?? {};
    const save=patch=>this._set({picks:{...s.picks,[actor.id]:{...prev,...patch}}});
    if(msg.op==='pick' && msg.key==='bond' && !prev.bond) return save({bond:String(msg.value)});
    if(msg.op==='train' && !prev.act){
      const current=known(actor);
      const chosen=catalog.filter(a=>msg.ids?.includes(a.id) && !current.includes(a));
      if(!chosen.length || chosen.length+current.length!==2) return;
      if(game.settings.get('projectfu','optionCampingRules')){
        await actor.createEmbeddedDocuments('Item',chosen.map(a=>({type:'optionalFeature',name:a.name,system:{data:{type:'projectfu.campActivity',description:a.desc}}})));
      } else await actor.setFlag(MODULE_ID,'campTraining',[...(actor.getFlag(MODULE_ID,'campTraining')??[]),...chosen.map(a=>a.id)]);
      return save({trained:true});
    }
    if(msg.op!=='act' || prev.act || !s.rested) return;
    const act=known(actor).find(a=>a.id===msg.itemId);
    if(!act) return;
    const target=eligible(act,actor,this.heroes()).find(t=>t.id===msg.targetId);
    const opts=choices(act,actor);
    const option=opts?.find(o=>o.id===msg.option);
    if(!target || (opts && !option)) return;
    const result=await resolveActivity(act,actor,target,option,s.before?.[actor.id]);
    const title=act.name+(actor.id===target.id?'':' → '+target.name);
    await save({act:title+' · '+result});
    await ChatMessage.create({speaker:{alias:actor.name},content:`<b>${esc(title)}</b><p>${esc(result)}</p>`});
  },

  /* ------------------------------------------------------------ layout Leque */
  _lequeView() {
    const s = this.st();
    const heroes = this.heroes();
    const inn = (level) => ({ key: `inn${level}`, il: 'set-inn', v: String(level), name: Settlements.LEVELS[level].label, cost: `${Settlements.LEVELS[level].inn} z por herói`, text: 'Uma noite na estalagem.' });
    const rests = [
      ...(s.place === 'assentamento' ? [2, 3, 4].map(inn) : [
        { key: 'safe', il: 'set-safe', name: 'Local seguro', cost: 'Sem custo', text: 'O grupo encontrou abrigo.' },
        { key: 'tent', il: 'set-tent', name: 'Barraca mágica', cost: `${TENT_IP} PI`, text: 'Alguém do grupo paga o custo.' }]),
      { key: 'host', il: 'set-host', name: 'Hospitalidade', cost: 'Sem custo', text: 'Alguém recebeu o grupo.' },
      { key: 'rested', il: 'rested', name: 'Já descansaram', cost: 'Ajuste', text: 'A recuperação já foi aplicada.' },
    ];
    const mine = heroes.filter((h) => h.isOwner);
    // cada jogador cai direto no próprio herói; o mestre entra no de quem precisar
    if (!game.user.isGM && !mine.some((h) => h.id === this.selection) && mine.length) {
      this.selection = mine[0].id;
      resetDraft(this.selection);
    }
    return restView({ gm: Leque.gmView(), state: s, heroes, mine, selection: this.selection, rests, buffs });
  },

  /** Cliques que só mudam a escolha em andamento neste computador. */
  _lequeClick(what, b) {
    const { v } = b.dataset;
    if (what === 'act') Object.assign(draft, { act: draft.act === v ? null : v, target: null, option: null });
    if (what === 'option') draft.option = v;
    if (what === 'target') draft.target = b.dataset.actor;
    if (what === 'train' && !draft.train.delete(v)) {
      const room = 2 - known(game.actors.get(this.selection)).length;
      if (draft.train.size >= room) draft.train.delete([...draft.train][0]);
      draft.train.add(v);
    }
    if (what === 'bond') draft.bond = v && draft.bond?.mode !== v ? newBond(v) : null;
    if (what === 'chip') setChip(b.dataset.key, v);
    const actor = game.actors.get(this.selection);
    if (what === 'learn' && actor?.isOwner) {
      this._req('train', { actorId: actor.id, ids: [...draft.train] });
      draft.train = new Set();
    }
    if (what === 'do' && actor?.isOwner) this._req('act', { actorId: actor.id, itemId: draft.act, targetId: v, option: draft.option ?? undefined });
    document.activeElement?.blur?.();
    return this.refresh();
  },

  /** Só o que precisa de campos vira folha central: Laço, grupo e experiência. O resto é do leque. */
  _lequeSheet(selected, title, controls) {
    if (selected) return draft.bond && !this.st().picks[selected.id]?.bond ? bondSheet(selected) : '';
    if (!controls) return '';
    return `<section class="osc-z4 lq-folha"><header><h2>${esc(title)}</h2><button type="button" data-il="choose" aria-label="Fechar">✕</button></header>${controls}</section>`;
  },

  /* ------------------------------------------------------------ ações */
  async _onClick(ev) {
    const b = ev.target.closest?.('[data-il]');
    if (!b) return;
    const a = b.dataset.il;
    const id = b.dataset.actor;
    const actor = id ? game.actors.get(id) : null;
    const gm = game.user.isGM;
    const box = b.closest('[data-box]');
    if (a.startsWith('lq-')) return this._lequeClick(a.slice(3), b);
    if (a==='color' && actor?.isOwner) return pickHeroColor(actor);
    if (a === 'choose') {
      this.selection = this.selection === id ? null : id;
      resetDraft(this.selection);
      return this.refresh();
    }
    if(['members','place'].includes(a) && setting('restPending')?.kind)return ui.notifications.warn('Conclua o descanso antes de trocar o grupo ou local.');
    if(a==='members' && gm && !this.st().rested && !this.resting){
      const members=[...this.root.querySelectorAll('[name="member"]:checked')].map(input=>input.value);
      if(!members.length) return ui.notifications.warn('Escolha quem vai descansar.');
      this.selection=null;
      return this._set({members});
    }
    if (a === 'close' && gm) return this.toggle();
    if (a === 'place' && gm && !this.st().rested && !this.resting) return this._set({ place: b.dataset.v });
    if ((a.startsWith('set-') || a==='rested') && gm && !this.st().rested && !this.resting) {
      this.resting=true;
      try {
        if(a==='rested' && setting('restPending')?.kind)return ui.notifications.warn('Retome o descanso pendente antes de confirmar.');
        if(a==='rested') return await this._confirmRest();
        const level=this.st().place==='assentamento'?Number(b.dataset.v)||2:0;
        return await Settlements.action(a,{level,place:this.st().place},groupOf(this.heroes(),this.st().origin),this.heroes(),async before=>{
          await this._confirmRest(before);
          Hooks.callAll(`${MODULE_ID}.interludeRest`, this.st().origin);
        });
      } finally {this.resting=false;}
    }
    if (a==='train' && actor?.isOwner) {
      const ids=[...box.querySelectorAll('[name="training"]:checked')].map(x=>x.value);
      if(ids.length+known(actor).length!==2) return ui.notifications.warn('Escolha duas atividades diferentes no total.');
      return this._req('train',{actorId:id,ids});
    }
    if (a==='act' && actor?.isOwner) {
      const el=b.closest('[data-activity]');
      return this._req('act',{actorId:id,itemId:el.dataset.activity,targetId:el.querySelector('[name="target"]')?.value ?? id,option:el.querySelector('[name="option"]')?.value});
    }
    if(a==='taste' && actor?.isOwner) return this._req('taste',{actorId:id,taste:b.parentElement.querySelector('select').value});
    if(a==='used' && actor?.isOwner) return this._req('used',{actorId:id,id:b.dataset.v});
    if (a === 'bond' && actor?.isOwner) return this._bond(actor, box);
    if (a === 'bondskip' && actor?.isOwner) return this._req('pick', { actorId: actor.id, key: 'bond', value: 'pulou' });
    if(a==='new-session' && gm)return this.newSession();
    if (a === 'exp' && gm) return this._exp().catch(err=>ui.notifications.error('EXP · '+err.message));
  },

  async _bond(actor, box) {
    const q = (n) => box?.querySelector(`[name="${n}"]`)?.value ?? '';
    const mode = q('mode');
    const bonds = bondsOf(actor);
    let text = '';
    if (mode === 'new') {
      const name = q('name').trim();
      const emo = q('emo');
      const pair = Object.keys(BOND_PAIRS).find((p) => BOND_PAIRS[p].some(([k]) => k === emo));
      if (!name || !pair) return ui.notifications.warn('Otherside: dê um nome ao Laço e escolha uma emoção.');
      if (bonds.length >= BOND_MAX) return ui.notifications.warn(`Otherside: o máximo é ${BOND_MAX} Laços (LB p.56).`);
      bonds.push({ name, admInf: '', loyMis: '', affHat: '', bonus: null, [pair]: emo });
      text = `novo Laço com ${name} (${emotionPt(emo)})`;
    } else {
      const i = Number(q('which'));
      const bd = bonds[i];
      if (!bd) return ui.notifications.warn('Otherside: escolha um Laço.');
      const emo = q('emo');
      const pair = Object.keys(BOND_PAIRS).find((p) => BOND_PAIRS[p].some(([k]) => k === emo));
      if (!pair) return;
      if (mode === 'add' && bd[pair]) return ui.notifications.warn('Otherside: esse par já tem uma emoção; use TROCAR.');
      if(mode==='swap'){
        const remove=q('remove');
        if(!Object.hasOwn(BOND_PAIRS,remove) || !bd[remove]) return ui.notifications.warn('Escolha a emoção que deseja retirar.');
        if(remove!==pair && bd[pair]) return ui.notifications.warn('O novo par já tem uma emoção.');
      }
      if (mode === 'swap' && bd[pair] === emo) return ui.notifications.warn('Otherside: escolha a outra emoção do par.');
      const old = mode==='swap'?bd[q('remove')]:bd[pair];
      if(mode==='swap') bd[q('remove')]='';
      bd[pair] = emo;
      text = mode === 'add' ? `${bd.name}: + ${emotionPt(emo)}` : `${bd.name}: ${emotionPt(old)} → ${emotionPt(emo)}`;
    }
    await writeBonds(actor, bonds);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="osc-exp-chat"><b>LAÇO</b><p>${esc(actor.name)}: ${esc(text)}</p></div>` });
    return this._req('pick', { actorId: actor.id, key: 'bond', value: text });
  },

  _shares(box) {
    const heroes=this.heroes(true).filter(h=>box.querySelector(`[name="xpMember"][value="${h.id}"]:checked`));
    const points=name=>Math.max(0,Math.floor(Number(box.querySelector(`[name="${name}"]`).value)||0));
    const fab=points('fab'),ult=points('ult');
    return {heroes,fab,ult,each:sessionExp(heroes.length, fab, ult)};
  },
  async newSession(){
    if(!isActiveGM() || this.awarding || !setting('sessionPoints')?.receipt)return;
    if(!await Janela.confirm({
      window:{title:'Nova sessão'},content:'<p>A distribuição anterior já foi concluída. Iniciar outra sessão mantendo os gastos novos?</p>',defaultYes:false
    }))return;
    const reset=async()=>{
      const current=setting('sessionPoints');
      if(isActiveGM() && current.receipt)await game.settings.set(MODULE_ID,'sessionPoints',{fabula:current.fabula,ultima:current.ultima});
    };
    this.pointWrites=(this.pointWrites??Promise.resolve()).then(reset,reset);
    return this.pointWrites;
  },
  _xpFields(heroes,sp){
    return `<div class="camp-grid">${this.heroes(true).map(h=>`<label><input type="checkbox" name="xpMember" value="${h.id}" ${heroes.includes(h)?'checked':''}>${esc(h.name)}</label>`).join('')}</div>
      <label>Fabula gastos <input type="number" name="fab" min="0" step="1" value="${sp.fabula}"></label>
      <label>Ultima gastos <input type="number" name="ult" min="0" step="1" value="${sp.ultima}"></label>`;
  },
  async openSession(){
    if(this.awarding || this.sessionDialog)return;
    if(!isActiveGM())return ui.notifications.warn('Apenas o mestre ativo distribui EXP.');
    this.sessionDialog=true;
    try{
      await this.pointWrites;
      const sp=setting('sessionPoints');
      if(sp.receipt){
        const result=await Janela.wait({window:{title:'Sessão concluída'},rejectClose:false,
          content:`<p>${sp.receipt.count} fichas receberam ${sp.receipt.each} EXP cada.</p>`,
          buttons:[{action:'close',label:'Fechar',default:true},{action:'new',label:'Nova sessão',callback:()=>true}]});
        if(result===true)await this.newSession();
        return;
      }
      const selection=sp.award?null:await Janela.wait({window:{title:'Fim da sessão · EXP'},rejectClose:false,
        content:'<p>Marque quem participou da sessão e confira os gastos.</p>'+this._xpFields(this.heroes(true),sp),
        buttons:[{action:'review',label:'Conferir EXP',callback:(_e,b)=>this._shares(b.form)},{action:'close',label:'Cancelar'}]});
      if(!sp.award && !selection?.heroes)return;
      if(selection && !selection.heroes.length)throw Error('Escolha os participantes.');
      const names=selection?selection.heroes.map(h=>h.name):sp.award.changes.filter(c=>!c.done).map(c=>this.heroes(true).find(h=>(h.uuid??h.id)===c.id)?.name??c.id);
      const each=selection?.each??sp.award.each;
      if(!await Janela.confirm({window:{title:selection?'Distribuir EXP':'Retomar distribuição'},
        content:`<p>${each} EXP por participante · ${esc(names.join(', ')||'Concluir recibo')}</p><p>Confirme que a EXP desta sessão não foi paga por outra ferramenta.</p>`,defaultYes:false}))return;
      if(JSON.stringify(sp)!==JSON.stringify(setting('sessionPoints')))throw Error('Os gastos mudaram. Reabra Fim da sessão.');
      await this._exp(selection);
    }catch(err){ui.notifications.error('EXP · '+err.message);}
    finally{this.sessionDialog=false;}
  },
  async _exp(selection=undefined) {
    if(this.awarding)return;
    this.awarding=true;
    try {
      const all=this.heroes(true);
      const choice=selection===undefined && !setting('sessionPoints')?.award ? this._shares(this.root.querySelector('[data-box="exp"]')) : selection;
      const distribute=()=>awardSession(choice,all);
      const pending=(this.pointWrites??Promise.resolve()).then(distribute,distribute);
      this.pointWrites=pending.catch(()=>{});
      const award=await pending;
      const {changes,each,ult,fab}=award;
      const lines=changes.map(c=>{
        const h=all.find(x=>(x.uuid??x.id)===c.id);
        return (h?.name??c.id)+' · +'+each+' EXP (agora '+c.after+')'+
          (Number(h?.system.level?.value)>=50?' · nível máximo':c.after>=10?' · subir 1 nível e gastar 10 EXP na ficha':'');
      });
      this.selection=null;
      try{
        await ChatMessage.create({speaker:{alias:'Fim da sessão'},content:`<div class="osc-exp-chat"><b>FIM DA SESSÃO · LB p.226</b><p>5 + ${ult} Ultima + ⌊${fab} Fabula ÷ ${changes.length} PJ⌋ = ${each} EXP cada</p><ul>${lines.map(l=>'<li>'+esc(l)+'</li>').join('')}</ul></div>`});
      }catch(err){ui.notifications.warn('EXP creditada. Falhou apenas o aviso no chat.');}
    } finally { this.awarding=false; }
  },

  /* ------------------------------------------------------------ tela */
  _bar(cur, max, cls) {
    const p = max ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
    return `<div class="osc-il-bar ${cls}"><i style="--value:${p}%;width:${p}%"></i><span>${({ hp: 'PV', mp: 'PM', ip: 'PI' })[cls]} ${cur}/${max}</span></div>`;
  },

  _heroCard(h, s, choose = false) {
    const r = res(h);
    const pick = s.picks[h.id] ?? {};
    const camp = h.getFlag(MODULE_ID, FLAG_CAMP) ?? [];
    const tone = setting('heroColors') !== false && colorOf(h);
    return `<div class="osc-il-hero ${this.selection===h.id?'is-chosen':''}" style="--camp-tone:${tone || '#bb98ff'}">
      ${choose ? `<button type="button" class="osc-camp-pick" data-il="choose" data-actor="${h.id}" aria-expanded="${this.selection === h.id}" title="Atividades e laços · Clique direito para mudar a cor">` : ''}
      <span class="camp-art"><img src="${esc(artOf(h))}"${frameAttr(h)} alt=""></span>
      <b>${esc(h.name)}</b>
      ${choose ? '</button>' : ''}
      ${this._bar(r.hp.value, r.hp.max, 'hp')}${this._bar(r.mp.value, r.mp.max, 'mp')}${r.ip.max ? this._bar(r.ip.value, r.ip.max, 'ip') : ''}
      <div class="osc-il-tags">${pick.bond ? '<em class="ok">LAÇO ✓</em>' : '<em>LAÇO</em>'}${pick.act ? '<em class="ok">ATIVIDADE ✓</em>' : ''}</div>
      ${camp.length ? `<small>${camp.length} benefício(s)</small>` : ''}
    </div>`;
  },

  _ownForms(h, s, heroes) {
    const pick = s.picks[h.id] ?? {};
    const bonds = bondsOf(h);
    const emoOpts = Object.values(BOND_PAIRS).flat().map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
    const bondList = bonds.map((b, i) => `<option value="${i}">${esc(b.name)} (${['admInf', 'loyMis', 'affHat'].map((p) => b[p]).filter(Boolean).map(emotionPt).join(', ') || 'sem emoção'})</option>`).join('');
    const actForm=activityPanel(h,heroes,s);
    const bondForm = pick.bond
      ? `<div class="osc-il-done">Laço: ${esc(pick.bond)}</div>`
      : `<div class="osc-il-row"><span>Laço</span><select name="mode"><option value="new">CRIAR</option>${bonds.length ? '<option value="add">ADICIONAR EMOÇÃO</option><option value="swap">TROCAR EMOÇÃO</option>' : ''}</select>
        <input name="name" placeholder="Pessoa ou vínculo">
        ${bonds.length ? `<select hidden name="which">${bondList}</select>` : ''}
        <select hidden name="remove" aria-label="Retirar emoção"><option value="">Retirar emoção…</option>${Object.entries(BOND_PAIRS).map(([k,pairs])=>`<option value="${k}">${pairs.map(([,label])=>label).join(' / ')}</option>`).join('')}</select>
        <select name="emo">${emoOpts}</select>
        <button class="osc-xb sm" data-il="bond" data-actor="${h.id}">CONFIRMAR</button><button class="osc-xb sm" data-il="bondskip" data-actor="${h.id}">PULAR</button></div>
        <div class="osc-il-hint">Uma escolha por cena de descanso (LB p.91). Máximo ${BOND_MAX} Laços; uma emoção de cada par.</div>`;
    return `<div class="osc-il-own" data-box="${h.id}">
      <div class="osc-xk">${esc(h.name).toUpperCase()}</div>
      ${actForm}<details class="camp-choice"><summary>Laços</summary>${bondForm}</details>
    </div>`;
  },

  refresh() {
    if (!this.root) return;
    this._benefits();
    // não redesenhar enquanto alguém digita num campo do painel (redesenha ao sair dele)
    const act = document.activeElement;
    if (!streamOn() && act && this.visible() && this.root.contains(act) && act.type !== 'checkbox' && /INPUT|SELECT|TEXTAREA/.test(act.tagName)) {
      this._pending = true;
      return;
    }
    this._pending = false;
    const s = this.st();
    this.root.hidden = !this.visible() || streamOn();
    Shell.refresh();
    if (this.root.hidden) {
      this.root.innerHTML = '';
      Shell.center('interlude', null, false);
      return;
    }
    const gm = game.user.isGM;
    const heroes = this.heroes();
    watchPicks(s.picks, s.session, () => this.refresh());
    const mine = heroes.filter((h) => h.isOwner && (!gm || h.hasPlayerOwner));
    const sp = { fabula: 0, ultima: 0, ...(setting('sessionPoints') ?? {}) };
    const restBox = gm
      ? `<div class="osc-il-gm">
          <div class="osc-xk" data-box="exp">FIM DA SESSÃO · LB p.226
            ${sp.receipt?`<p>✓ ${sp.receipt.each} EXP por participante · ${sp.receipt.count} fichas.</p><button data-il="new-session">Nova sessão</button>`:
              sp.award?`<p>Distribuição pendente · ${sp.award.each} EXP por participante.</p><button data-il="exp">Retomar distribuição</button>`:`
            ${this._xpFields(heroes,sp)}
            <output>${sessionExp(heroes.length, Number(sp.fabula), Number(sp.ultima))} EXP cada</output>
            <button class="osc-xb sm" data-il="exp">Distribuir EXP</button>`}
          </div>
        </div>`
      : '';
    const selected = mine.find(h => h.id === this.selection);
    const xp = gm && this.selection === 'exp';
    const roster=gm && this.selection==='members' && !s.rested;
    const list=roster ? `<div class="camp-grid">${this.heroes(true).map(h=>`<label><input type="checkbox" name="member" value="${h.id}" ${heroes.includes(h)?'checked':''}>${esc(h.name)}</label>`).join('')}</div><button data-il="members">Confirmar grupo</button>`:'';
    const title = roster ? 'Quem descansa?' : xp ? 'Fim da sessão' : selected?.name;
    const accent=selected && setting('heroColors')!==false && colorOf(selected);
    const controls = roster ? list : selected ? this._ownForms(selected, s, heroes) : xp ? restBox : '';
    if (lequeOn()) {
      this.root.innerHTML = this._lequeSheet(selected, title, controls);
      return Shell.center('interlude', this.root.querySelector('.osc-z4'), !!this.root.firstElementChild);
    }
    this.root.innerHTML = `<div class="osc-camp" style="${accent?'--camp-accent:'+accent:''}" data-gm="${gm ? 1 : 0}">
      <section class="osc-camp-rail">
        <header><strong>${s.rested ? 'Grupo descansado' : s.place === 'assentamento' ? 'Na estalagem' : 'À luz da fogueira'}</strong>
        ${gm && !s.rested?'<button type="button" data-il="choose" data-actor="members">Grupo</button>':''}
        ${gm ? `<button type="button" data-il="choose" data-actor="exp"  aria-expanded="${xp}">Experiência</button>` : ''}</header>
        <div class="osc-il-heroes">${heroes.map(h => this._heroCard(h, s, mine.includes(h))).join('')}</div>

      </section>
      ${controls ? `<section class="osc-camp-sheet"><header>${selected ? `<span class="camp-mini"><img src="${esc(artOf(selected))}"${frameAttr(selected)} alt=""></span>`:""}<strong>${esc(title)}</strong>
        ${selected ? `<button type="button" data-il="color" data-actor="${selected.id}">◈ Cor</button>`:''}
        <button type="button" data-il="choose" aria-label="Fechar ações">⌄</button></header>${controls}</section>` : ''}
    </div>`;
    fitAll(this.root,'.camp-art img,.camp-mini img');
    Shell.center('interlude', null, false);
  },
};
