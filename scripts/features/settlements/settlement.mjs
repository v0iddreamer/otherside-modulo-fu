// Livro Básico, pp. 90, 105 e 124–125. Os números são chaves de compatibilidade do mapa.
import { resumeRest } from '../interlude/operations.mjs';
import { esc, setting } from '../../util.mjs';
import { spendZenit, zenitOf, ipRoom, gainIP } from '../../fu.mjs';

export const IP_PRICE = 10;
export const TENT_IP = 4;

export const LEVELS = {
  2: {label:'Aldeia',inn:5},
  3: {label:'Vila',inn:10},
  4: {label:'Cidade',inn:20}
};
export const levelOf = ct => Object.hasOwn(LEVELS,ct?.level) ? Number(ct.level) : null;

export function services(level) {
  const town=LEVELS[level];
  if(!town) return [];
  return [['market','Repor inventário · 10z por PI'],['inn','Estalagem · '+town.inn+'z por pessoa'],['host','Pedir hospitalidade']];
}

export const Settlements = {
  LEVELS,

  /** O que os jogadores veem do lugar. */
  pub(ct) {
    const lv = levelOf(ct);
    return { level: lv, label: LEVELS[lv]?.label ?? 'Tipo a definir' };
  },

  gmHtml(ct, party, heroes) {
    const lv = levelOf(ct);
    const L = LEVELS[lv];
    const n = heroes.length;
    const z = zenitOf(party, heroes);
    const room = heroes.reduce((s, h) => s + ipRoom(h), 0);
    const types=Object.entries(LEVELS).map(([key,town])=>
      `<button class="osc-xb sm" data-x="set-type" data-v="${key}" ${lv===Number(key)?'disabled':''}>${town.label}</button>`).join('');
    return `<div class="osc-xset">
      <div class="osc-xev-btns">${types}</div>
      ${!L?'Escolha o tipo do assentamento.':`
      <div class="osc-xidea-p">${L.inn}z por pessoa e noite · Grupo ${z}z · ${n} herói(s)</div>
      <div class="osc-xev-btns">
        <button class="osc-xb sm" data-x="set-inn">Estalagem · ${L.inn*n}z</button>
        <button class="osc-xb sm" data-x="set-host">Hospitalidade</button>
        <button class="osc-xb sm" data-x="set-ip" ${room ? '' : 'disabled'}>Repor inventário · ${IP_PRICE}z por PI</button>
      </div>`}
    </div>`;
  },

  pubHtml(p,interactive=true) {
    if(!p) return '';
    if(!levelOf(p)) return '<div class="osc-xset pub">Aguardando o mestre definir o tipo do assentamento.</div>';
    const level=levelOf(p);
    return `<div class="osc-xset pub"><div>Hospedagem · ${LEVELS[level].inn}z por pessoa e noite</div>
      ${interactive?`<div class="osc-town">${services(level).map(([key,label])=>`<button class="osc-xb" data-x="town" data-v="${key}">${label}</button>`).join('')}</div>
      <small>O mercado usa seus zênites. As demais ações enviam um pedido ao mestre.</small>`:''}</div>`;
  },

  async visit(key,p,heroes,title) {
    const service=services(levelOf(p)).find(([id])=>id===key);
    if(!service || this.visiting) return;
    this.visiting=true;
    try{
      const mine=heroes.filter(h=>h.isOwner);
      const h=await this._pickHero(mine,service[1]);
      if(!h) return ui.notifications.info('Selecione um herói do grupo para participar.');
      let text='Solicitação · '+service[1];
      if(key==='market'){
        const max=Math.min(ipRoom(h),Math.floor(zenitOf(null,[h])/IP_PRICE));
        if(max<1) return ui.notifications.info('Inventário cheio ou saldo inferior a 10z.');
        const n=await foundry.applications.api.DialogV2.wait({
          window:{title:'Mercado · '+h.name},
          content:`<label>Reposição · 10z por PI<select name="qty">${Array.from({length:max},(_,i)=>`<option value="${i+1}">${i+1} PI · ${(i+1)*IP_PRICE}z</option>`).join('')}</select></label>`,
          buttons:[{action:'buy',label:'Comprar',callback:(_,btn)=>Number(btn.form.querySelector('select').value)},{action:'cancel',label:'Voltar',callback:()=>0}],rejectClose:false
        });
        const z=zenitOf(null,[h]),cost=IP_PRICE*n;
        if(!Number.isInteger(n)||n<=0||n>ipRoom(h)||cost>z) return;
        await h.update({'system.resources.zenit.value':z-cost,'system.resources.ip.value':Number(h.system.resources.ip.value)+n});
        text='Mercado · +'+n+' PI · −'+cost+'z';
      }
      return await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:h}),content:`<b>${esc(title)}</b><p>${esc(text)}</p>`});
    }finally{this.visiting=false;}
  },

  async _chat(title, lines) {
    await ChatMessage.create({
      speaker: { alias: 'Assentamento' },
      content: `<div class="osc-exp-chat"><b>${esc(title)}</b><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`,
    });
  },

  async _restAll(heroes,how,after,party=null,kind='rest',payment=[]) {
    try{
      const paid=await resumeRest(heroes,party,kind,how,after,payment);
      if(paid)await this._chat('DESCANSO',[paid,heroes.map(h=>h.name).join(', ')+': PV, PM e condições recuperados.'])
        .catch(()=>ui.notifications.warn('Descanso concluído. O aviso do chat falhou.'));
    }catch(err){
      ui.notifications.error('Descanso pendente · '+err.message+' Retome pela mesma opção.');
    }
  },

  async action(a,ct,party,heroes,after) {
    const lv=levelOf(ct), L=LEVELS[lv];
    const kind=a==='set-inn'?a+'-'+lv:a;
    const rest=(how,payment=[])=>this._restAll(heroes,how,after,party,kind,payment);
    if(setting('restPending')?.kind && a!=='set-ip')return rest('');
    if(a==='set-inn' && L){
      const cost=L.inn*heroes.length;
      const charges=party?.system?.resources?.zenit ? [[party,'zenit',cost]] : heroes.map(h=>[h,'zenit',L.inn]);
      return rest(`Estalagem (${L.label}) · ${cost}z pagos.`,charges);
    }
    if(a==='set-host')return rest('Hospitalidade de alguém do lugar.');
    if(ct.place==='ermos' && a==='set-safe')return rest('Local seguro, a critério do mestre.');
    if(ct.place==='ermos' && a==='set-tent'){
      const can=heroes.filter(h=>Number(h.system?.resources?.ip?.value??0)>=TENT_IP);
      const who=await this._pickHero(can,'Quem monta a barraca mágica? (gasta 4 PI)');
      if(who)return rest(`Barraca mágica de ${who.name} (−${TENT_IP} PI).`,[[who,'ip',TENT_IP]]);
      return;
    }
    if (L && a === 'set-ip') return this._ipDialog(party, heroes);
  },

  async _pickHero(list, title) {
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    const D = foundry.applications.api.DialogV2;
    const id = await D.wait({
      window: { title },
      content: '<p>Escolha o herói.</p>',
      buttons: list.map((h) => ({ action: h.id, label: h.name, callback: () => h.id })),
      rejectClose: false,
    });
    return list.find((h) => h.id === id) ?? null;
  },

  async _ipDialog(party, heroes) {
    const rows = heroes.filter((h) => ipRoom(h) > 0)
      .map((h, i) => `<label class="row">${esc(h.name)} (faltam ${ipRoom(h)}) <input type="number" name="h${i}" data-id="${h.id}" min="0" max="${ipRoom(h)}" value="${ipRoom(h)}"></label>`).join('');
    const D = foundry.applications.api.DialogV2;
    let picks = null;
    const ok = await D.wait({
      window: { title: `Recarga de PI · ${IP_PRICE}z cada` },
      content: `<div class="osc-exp-form"><p class="hint">Grupo tem ${zenitOf(party, heroes)}z. Sem ator Grupo, cada herói paga a parte dele.</p>${rows}</div>`,
      buttons: [
        { action: 'ok', label: 'Comprar', default: true, callback: (_e, btn) => {
          picks = [...btn.form.querySelectorAll('input[data-id]')].map((f) => ({ id: f.dataset.id, n: Math.max(0, Math.floor(Number(f.value) || 0)) }));
          return true;
        } },
        { action: 'cancel', label: 'Cancelar', callback: () => false },
      ],
      rejectClose: false,
    });
    if (!ok || !picks) return;
    const want = picks.map((p) => ({ h: heroes.find((x) => x.id === p.id), n: p.n })).filter((p) => p.h && p.n > 0);
    const total = want.reduce((s, p) => s + p.n * IP_PRICE, 0);
    if (!total) return;
    const per = Object.fromEntries(want.map((p) => [p.h.id, p.n * IP_PRICE]));
    if (!(await spendZenit(party, heroes, total, per))) return ui.notifications.warn(`Otherside: faltam zênites (${total}z).`);
    const lines = [];
    for (const p of want) lines.push(`${p.h.name}: +${await gainIP(p.h, p.n)} PI`);
    await this._chat(`RECARGA DE PI · ${total}z`, lines);
  },
};
