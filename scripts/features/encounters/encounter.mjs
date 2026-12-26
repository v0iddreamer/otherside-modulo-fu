import { Janela } from '../leque/janela.mjs';
import { partyLevel, threatBand } from '../../rules/table.mjs';
// Livro Básico pp. 293–295. O sorteio propõe uma composição entre as fichas disponíveis.
import { MODULE_ID, esc, setting, forgeOn } from '../../util.mjs';
import { NPC_INDEX_FIELDS, npcProfile, RANK_PT } from '../../fu.mjs';
import { AZURE_ADVERSARIES, AZURE_HABITATS } from './habitats.mjs';
import { quiet, fail } from '../../core/log.mjs';

export const DIFFS = {
  facil: { label: 'FÁCIL', d: -1 },
  normal: { label: 'NORMAL', d: 0 },
  dificil: { label: 'DIFÍCIL', d: 1 },
};
export const DUNGEON = 'masmorra';
// Listas editáveis independentes dos terrenos e das regras de viagem.
export const THEMES = {
  esquecido:'Frio e esquecido', gelo:'Frio', mar:'Mar', floresta:'Floresta',
  montanha:'Montanha', deserto:'Deserto', pantano:'Pântano', ruina:'Ruínas',
  rio:'Rio', campo:'Campo', assentamento:'Urbano',
};
const forgotten = new Set([
  'eRHuGo9cEfUzVkEC','w2wkVmhhspk91qmd', // Black Wolf, Wolf
  'xTmEn7iiCEep52k2','mOBsjA0Ufahyhwm2', // Frost Orb, Ice Mage
  'khONIEoX7pzZ4VG9','nMqDRXwGWfxV8tqG', // Graveknight, Skeleton
  'jNleSOqq3PtajsMa','Cb0wfKxftzb3DHVP','O1kX0UMOZXGuNm3w', // Banshee, Reaper, Skeleton Bird
]);
const themePlaces=Object.fromEntries(Object.entries(THEMES).map(([id,label])=>['tema-'+id,'Tema · '+label]));
const FOLDER = 'Otherside · Encontros';
// Ferramenta de preparação. A faixa e a equivalência em soldados são independentes do sorteio.
const sources={all:'Todas',azure:'Azure',world:'Listas do mestre'};
const ranges={weak:'Muito fraca',normal:'Apropriada',high:'Significativa',extreme:'Excessiva'};
const inRange = (c, group, threat = 'normal') => threatBand(c.prof.level, group) === threat;
const signature = entries => entries.map(e=>e.uuid).sort().join('|');

export function composeEncounter(pool,budget,previous=[],random=Math.random) {
  // Para cada soma, mantenha duas soluções distintas. Assim o mestre pode
  // trocar a formação anterior sem tentativas aleatórias em laço.
  const old = new Set(previous.map(e=>e.uuid));
  const best = Array.from({length:budget+1},()=>[]);
  best[0].push({picks:[],copies:0,score:0});
  for(const c of pool){
    const cost=c.prof.soldiers;
    if(!Number.isInteger(cost) || cost<1 || cost>budget) continue;
    const score=random()*cost + (old.has(c.uuid)?0:0.35);
    // Em ordem decrescente, nenhuma solução de origem já inclui esta ficha.
    for(let used=budget-cost; used>=0; used--){
      for(const prefix of best[used]){
        const limit=c.prof.villain?1:Math.floor((budget-used)/cost);
        for(let count=1;count<=limit;count++){
          const dest=best[used+count*cost];
          dest.push({picks:[...prefix.picks,...Array(count).fill(c)],
            copies:prefix.copies+count-1,score:prefix.score+score+random()*.01});
          dest.sort((a,b)=>a.copies-b.copies || b.score-a.score);
          if(dest.length>2) dest.pop();
        }
      }
    }
  }
  const choices=best[budget];
  const last=signature(previous);
  return (choices.find(x=>signature(x.picks)!==last) ?? choices[0])?.picks ?? [];
}

export const Encounters = {
  theme(value=setting('encounterTheme')) {
    return {id:Object.hasOwn(THEMES,value?.id)?value.id:'',strict:!!value?.strict};
  },

  async chooseTheme(current,world=false) {
    const {id,strict}=this.theme(current);
    const options=Object.entries(THEMES).map(([key,label])=>`<option value="${key}" ${id===key?'selected':''}>${label}</option>`).join('');
    const result=await Janela.wait({
      window:{title:'Tema dos encontros'},position:{width:440},
      content:`<div class="osc-exp-form osc-theme">
        <label>Tema<select name="theme"><option value="">Seguir o terreno</option>${options}</select></label>
        <p>O tema define a lista de criaturas. O mapa, o dado de viagem e o nível das fichas permanecem iguais.</p>
        <label class="row"><input type="checkbox" name="strict" ${strict?'checked':''}> Exigir também o terreno atual</label>
        <p>Com essa opção, só entram fichas presentes nas duas listas. Se faltar uma formação, o sorteio fica vazio.</p>
      </div>`,
      buttons:[
        ...(!world?[{action:'once',label:'Só neste encontro',default:true}]:[]),
        {action:'save',label:'Usar na campanha',default:world},
      ].map(b=>({...b,callback:(_e,btn)=>({save:b.action==='save',id:btn.form.elements.namedItem('theme').value,strict:btn.form.elements.namedItem('strict').checked})})),
      rejectClose:false,
    });
    if(!result) return null;
    const theme=this.theme(result);
    if(result.save) await game.settings.set(MODULE_ID,'encounterTheme',theme);
    return theme;
  },

  azurePack() {
    return game.modules.get('fu-azure-compendia')?.active ? game.packs.get(AZURE_ADVERSARIES) ?? null : null;
  },

  /** Todas as criaturas que podem aparecer num lugar (terreno ou masmorra), com o ajuste do mestre. */
  async candidates(place) {
    const pools = setting('encounterPools') ?? {};
    const mine = pools[place] ?? {};
    const off = new Set(mine.off ?? []);
    const out = new Map();
    const pack = this.azurePack();
    if (pack) {
      try {
        const idx = await pack.getIndex({ fields: [...NPC_INDEX_FIELDS, 'img'] });
        for (const e of idx) {
          const h = AZURE_HABITATS[e._id];
          if (!h) continue;
          const terrs = h[0].split(',').filter(Boolean);
          const here = place === 'tema-esquecido' ? forgotten.has(e._id)
            : place === DUNGEON ? h[1].includes('m') : terrs.includes(place.replace(/^tema-/,''));
          if (!here) continue;
          const uuid = e.uuid ?? `Compendium.${pack.collection}.Actor.${e._id}`;
          out.set(uuid, { uuid, name: e.name, img: e.img, prof: npcProfile(e), night: h[1].includes('n'), mine: false });
        }
      } catch (err) {
        fail('encontros: índice da Azure', err);
      }
    }
    for (const u of mine.add ?? []) {
      if (out.has(u)) continue;
      const a = await fromUuid(u).catch((err) => quiet('encontros: criatura do mestre', err));
      if (a?.documentName !== 'Actor' || a.type !== 'npc') continue;
      const p = npcProfile(a);
      out.set(u, { uuid: u, name: a.name, img: a.img, prof: p, night: p.species === 'undead' || p.species === 'demon', mine: true });
    }
    return [...out.values()].map((c) => ({ ...c, off: off.has(c.uuid) }));
  },

  /** Monta um encontro (sem criar nada ainda). */
  async configure(enc){
    return Janela.wait({
      window:{title:'Composição · Livro Básico, pp. 293–294'},
      content:`<div class="osc-exp-form osc-theme"><label>Ameaça dos inimigos<select name="threat">${Object.entries(ranges).map(([k,v])=>`<option value="${k}" ${enc.threat===k?'selected':''}>${v}</option>`).join('')}</select></label>
        <label>Origem<select name="origin">${Object.entries(sources).map(([k,v])=>`<option value="${k}" ${enc.origin===k?'selected':''}>${v}</option>`).join('')}</select></label><label>NPCs aliados poderosos com turnos próprios<input name="allies" type="number" min="0" max="100" step="1" value="${enc.allies??0}"></label></div>`,
      buttons:[{action:'apply',label:'Aplicar',callback:(_e,b)=>({origin:b.form.elements.origin.value,threat:b.form.elements.threat.value,allies:Number(b.form.elements.allies.value)})}],rejectClose:false
    });
  },
  async build({ place, night = false, diff = null, heroes = [], previous = null, theme = previous?.theme, allies=previous?.allies??0, threat=previous?.threat??"normal",origin=previous?.origin??"all" }) {
    theme=this.theme(theme);
    if(!Number.isSafeInteger(allies)||allies<0||allies>100)throw Error('Quantidade de aliados fora do limite do gerador (0–100).');
    const nPC = heroes.length;
    const group = partyLevel(heroes);
    if(!Object.hasOwn(DIFFS,diff)) return {place,theme,night,group,nPC,allies,threat,origin,diff:null,entries:[]};
    const budget = nPC ? Math.max(0,nPC + allies + DIFFS[diff].d) : 0;
    let all = await this.candidates(place);
    const filters=[['Terreno',all.length]];
    if(theme.id){
      const local=new Set(all.filter(c=>!c.off).map(c=>c.uuid));
      const excluded=new Set(setting('encounterPools')?.[place]?.off ?? []);
      all=(await this.candidates('tema-'+theme.id)).filter(c=>!excluded.has(c.uuid) && (!theme.strict || local.has(c.uuid)));
    }
    if(theme.id)filters.push([theme.strict?'Tema e terreno':'Tema escolhido',all.length]);
    if(origin==='world')all=all.filter(c=>c.mine);
    if(origin==='azure')all=all.filter(c=>!c.mine);
    const active=all.filter(c=>!c.off && c.prof.soldiers>0);
    const levels=active.filter(c=>inRange(c,group,threat));
    const pool=levels.filter(c=>c.prof.soldiers<=budget);
    filters.push(['Origem',all.length],['Ativas com patente válida',active.length],['Faixa de nível',levels.length],['Dentro do orçamento',pool.length]);
    const last=previous && previous.place===place && previous.diff===diff && (previous.theme?.id??'')===theme.id && !!previous.theme?.strict===theme.strict ? previous.entries ?? [] : [];
    const picks=composeEncounter(pool,budget,last);
    const entries = picks.map((c) => {
      const to = c.prof.level;
      return {
        uuid: c.uuid, name: c.name, img: c.img, rank: c.prof.rank, soldiers: c.prof.soldiers,
        from: c.prof.level, to, note: c.prof.villain ? 'Vilão · confirme com a mesa' : '',
      };
    });
    return {
      place, theme, night, diff, nPC, group, budget, allies, threat, origin,
      turns: entries.reduce((s, e) => s + e.soldiers, 0),
      entries, filters, poolSize: pool.length, total: all.length, repeated: picks.length>0 && signature(last)===signature(picks), azure: !!this.azurePack(),
    };
  },

  /**
   * A criatura feita na Forja toma o lugar do sorteio nesta proposta. Uma segunda entra junto da primeira,
   * e Sortear de novo volta às fichas do lugar.
   */
  withForged(enc, actor, copies = 1) {
    const prof = npcProfile(actor);
    const mine = enc.entries.filter((e) => e.forja);
    const one = { uuid: actor.uuid, name: actor.name, img: actor.img, rank: prof.rank, soldiers: prof.soldiers, from: prof.level, to: prof.level, note: '', forja: true };
    const entries = [...mine, ...Array.from({ length: copies }, () => ({ ...one }))];
    return { ...enc, diff: enc.diff ?? 'normal', budget: enc.budget ?? enc.nPC, entries, turns: entries.reduce((s, e) => s + e.soldiers, 0), repeated: false, filters: null };
  },

  async _folder() {
    return game.folders.find((f) => f.type === 'Actor' && f.name === FOLDER)
      ?? CONFIG.Folder.documentClass.create({ name: FOLDER, type: 'Actor', color: '#ff2bd6' });
  },

  /** Cria (ou reaproveita) as fichas do mundo no nível certo. Devolve uuids, um por criatura. */
  async materialize(enc) {
    const folder = await this._folder();
    const made = new Map();
    const out = [];
    for (const e of enc.entries) {
      const key = `${e.uuid}|${e.to}`;
      let actor = made.get(key) ?? game.actors.find((a) => {
        const f = a.getFlag(MODULE_ID, 'enc');
        return f?.src === e.uuid && f?.level === e.to;
      });
      if (!actor) {
        const src = await fromUuid(e.uuid).catch((err) => fail('encontros: ficha', err));
        if (src?.documentName !== 'Actor') throw Error(`Ficha indisponível · ${e.name}. Sorteie novamente.`);
        if (!src.pack && src.system?.level?.value === e.to) {
          actor = src;
        } else {
          const data = src.toObject();
          delete data._id;
          data.folder = folder?.id ?? null;
          data.name = `${src.name} · nv ${e.to}`;
          foundry.utils.setProperty(data, `flags.${MODULE_ID}.enc`, { src: e.uuid, level: e.to });
          foundry.utils.setProperty(data, '_stats.compendiumSource', src.pack ? e.uuid : null);
          actor = await CONFIG.Actor.documentClass.create(data);
        }
      }
      if (!actor) throw Error('Falha ao criar a ficha de '+e.name+'. Revise o encontro antes de iniciar.');
      made.set(key, actor);
      out.push(actor.uuid);
    }
    return out;
  },

  /** Cena de batalha do lugar, de dia ou de noite (aceita o formato antigo: um uuid só). */
  battleScene(place, night) {
    const v = (setting('exploreBattle') ?? {})[place];
    if (!v) return '';
    if (typeof v === 'string') return v;
    return (night ? v.night || v.day : v.day || v.night) || '';
  },

  /** HTML do resumo no card do evento (só o mestre vê). */
  html(enc, placeLabel) {
    if (!enc) return '';
    const head = `<div class="osc-xk">ENCONTRO · ${esc(placeLabel)} · ${enc.night ? 'NOITE' : 'DIA'}</div>
      <div class="osc-xev-btns">${forgeOn()?'<button class="osc-xb sm" data-x="forge">CRIAR MONSTRO</button>':''}<button class="osc-xb sm" data-x="enc-settings">${ranges[enc.threat]??ranges.normal} · ${sources[enc.origin]??sources.all} · +${enc.allies??0} aliados</button><button class="osc-xb sm" data-x="enc-theme">TEMA · ${THEMES[enc.theme?.id] ?? 'Seguir o terreno'}${enc.theme?.id && enc.theme.strict?' + terreno':''}</button>
      ${enc.theme?.id?'<button class="osc-xb sm" data-x="enc-theme-list">Editar tema</button>':''}</div>`;
    const diffs = Object.entries(DIFFS).map(([k, d]) => `<button class="osc-xb sm ${enc.diff === k ? 'on' : ''}" data-x="enc-diff" data-v="${k}">${d.label}</button>`).join('');
    if(!enc.diff) return `<div class="osc-xenc">${head}<div class="osc-xenc-meta">Escolha a dificuldade · ${enc.nPC} PJ · nível ${enc.group}</div><div class="osc-xev-btns">${diffs}</div></div>`;
    const groups = new Map();
    for (const e of enc.entries) groups.set(e.uuid, { ...e, n: (groups.get(e.uuid)?.n ?? 0) + 1 });
    const rows = enc.entries.length
      ? [...groups.values()].map((e) => `<div class="osc-xenc-row"><img src="${esc(e.img || 'icons/svg/mystery-man.svg')}" alt=""><div><b>${esc(e.name)}${e.n > 1 ? ` ×${e.n}` : ''}</b><span>${RANK_PT[e.rank] ?? ''} · nv ${e.from}${e.to !== e.from ? ` → ${e.to}` : ''}</span>${e.note ? `<em>${esc(e.note)}</em>` : ''}</div></div>`).join('')
      : `<div class="osc-xenc-empty">${enc.theme?.id ? 'Sem formação válida para este tema. Edite a lista, ajuste a dificuldade ou troque o tema.' : enc.azure ? 'Nenhuma composição exata nessa faixa. Confira as criaturas e a dificuldade.' : 'Compêndio da Azure desligado. Adicione criaturas em CRIATURAS no editor.'}</div>`;
    return `<div class="osc-xenc">
      ${head}
      <div class="osc-xenc-meta">Grupo nv ${enc.group} · ${enc.nPC} PJ${enc.nPC > 1 ? 's' : ''} · ${ranges[enc.threat]??ranges.normal} · ${enc.turns}/${enc.budget} soldados (turnos inimigos)</div>
      <div class="osc-xev-btns">${diffs}</div>
      ${enc.filters?`<details class="osc-xenc-meta"><summary>Como o sorteio filtrou as fichas</summary>${enc.filters.map(([name,n])=>esc(name)+' · '+Number(n)).join('<br>')}</details>`:''}
      ${enc.filters?`<div class="osc-xenc-meta">${enc.poolSize} de ${enc.total} fichas disponíveis para o sorteio${enc.repeated?' · Única formação possível':''}</div>`:''}
      <div class="osc-xenc-list">${rows}</div>
      <div class="osc-xev-btns">
        <button class="osc-xb sm" data-x="enc-re">SORTEAR DE NOVO</button>
        <button class="osc-xb sm" data-x="enc-pool">CRIATURAS</button>
        <button class="osc-xb sm" data-x="enc-place">${enc.place === DUNGEON ? 'USAR O TERRENO' : 'USAR MASMORRA'}</button>
        ${enc.entries.length ? '<button class="osc-xb hot" data-x="enc-go">LUTAR</button>' : ''}
      </div>
    </div>`;
  },

  /** Janela do mestre: liga/desliga criaturas de um lugar e aceita fichas arrastadas. */
  async poolDialog(place, places, heroes=[],threat="normal") {
    const group=partyLevel(heroes);
    const all = (await this.candidates(place)).sort((a, b) => Number(inRange(b,group,threat))-Number(inRange(a,group,threat)) || a.prof.level - b.prof.level || a.name.localeCompare(b.name));
    const opts = Object.entries({...places,...themePlaces}).map(([k, l]) => `<option value="${k}" ${k === place ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const current=all.filter(c=>inRange(c,group,threat)).length;
    const rows = all
      .map((c, i) => `${i===0 && current?'<b>Na faixa do grupo</b>':''}${i===current?'<b>Fora da faixa</b>':''}<label class="row osc-xpool-row"><input type="checkbox" name="on${i}" ${c.off ? '' : 'checked'}><img src="${esc(c.img || '')}" alt=""> ${esc(c.name)} <small>nv ${c.prof.level} · ${RANK_PT[c.prof.rank] ?? c.prof.rank}${c.prof.villain ? ' · vilão' : ''}${c.night ? ' · noite' : ''}${c.mine ? ' · sua' : ''}</small></label>`)
      .join('') || '<p class="hint">Nenhuma criatura ainda.</p>';
    let switchTo = null;
    const res = await Janela.wait({
      window: { title: 'Criaturas do lugar' },
      position: { width: 520 },
      content: `<div class="osc-exp-form">
        <label>Lugar <select name="place">${opts}</select></label>
        <p class="hint">Grupo nv ${group} · ameaça ${ranges[threat]} · ${current} de ${all.length} fichas na faixa. Desmarque para excluir deste lugar ou arraste outras fichas abaixo.</p>
        <input type="search" placeholder="Buscar criatura" aria-label="Buscar criatura">
        <div class="osc-xpool">${rows}</div>
        <label>Adicionar (arraste atores aqui) <textarea name="add" rows="2"></textarea></label>
      </div>`,
      buttons: [
        { action: 'save', label: 'Salvar', default: true, callback: (_e, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object },
        { action: 'cancel', label: 'Fechar', callback: () => null },
      ],
      render: (_ev, dlg) => {
        const el = dlg?.element ?? _ev?.target?.element;
        el?.querySelector('input[type=search]')?.addEventListener('input',e=>{
          const term=e.target.value.trim().toLocaleLowerCase();
          for(const row of el.querySelectorAll('.osc-xpool-row')) row.hidden=!row.textContent.toLocaleLowerCase().includes(term);
        });
        const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
        const ta = el?.querySelector('textarea[name="add"]');
        ta?.addEventListener('dragover', (e) => e.preventDefault());
        ta?.addEventListener('drop', (e) => {
          e.preventDefault();
          const d = TE?.getDragEventData?.(e);
          if (d?.uuid) ta.value = `${ta.value.trim()}\n${d.uuid}`.trim();
        });
        el?.querySelector('select[name="place"]')?.addEventListener('change', (e) => {
          switchTo = e.target.value;
          (dlg ?? _ev.target).close();
        });
      },
    }).catch((err) => quiet('encontros: janela de criaturas', err));
    if (switchTo && switchTo !== place) return this.poolDialog(switchTo, places, heroes,threat);
    if (!res) return;
    const pools = foundry.utils.deepClone(setting('encounterPools') ?? {});
    const cur = pools[place] ?? { add: [], off: [] };
    const off=new Set(cur.off);
    all.forEach((c,i)=>res[`on${i}`]?off.delete(c.uuid):off.add(c.uuid));
    cur.off=[...off];
    const add = String(res.add ?? '').split(/\s+/).map((s) => s.trim()).filter(Boolean);
    cur.add = [...new Set([...(cur.add ?? []), ...add])];
    pools[place] = cur;
    await game.settings.set(MODULE_ID, 'encounterPools', pools);
    return place;
  },
};
