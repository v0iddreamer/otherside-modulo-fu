import {forge, skills} from './rules.mjs';

// Função declarada precede verbos, alvos e nomes de aliados mencionados depois.
const roles = {
  mage:'mag[oa]', support:'suporte', hunter:'cacador[a]?', brute:'brutamontes',
  saboteur:'sabotador[a]?', sentinel:'(?:sentinela|guardiao|guardia)',
};
export function namedRole(s) {
  const subject=s.split(/\b(?:que|contra|protege|persegue|invoca|caca|ataca|odeia|devora|defende|cura|para enfrentar)\b/)[0];
  return Object.keys(roles).find(k=>new RegExp('\\b'+roles[k]+'\\b').test(subject));
}

const actions=[
  [/\b(?:contra[ -]?atac|retalia|revida|reage a golpes)/,'bait','hunter'],
  [/\b(?:bloqueia|anula|impede|interrompe|corta) (?:a |as )?(?:cura|regeneracao|recuperacao de pv)/,'disruptStrong','saboteur'],
  [/\b(?:emboscad|ataca de surpresa|ataca primeiro)/,'ambush','hunter'],
  [/\b(?:ataca|golpeia|atinge) (?:dois|varios|multiplos|diversos) (?:alvos|inimigos|oponentes)/,'multi','saboteur'],
  [/\b(?:perfura|atravessa|ignora) (?:as )?resistencias/,'bypass','sentinel'],
  [/\b(?:drena|absorve|recupera|regenera) (?:os? |seus? )?(?:pm|mana|pontos de mente)/,'restore'],
  [/\b(?:golpe|ataque) (?:apos|depois d[ae]) (?:a )?guarda/,'guard','brute'],
  [/\b(?:ataca|atinge|mira) (?:a )?(?:defesa magica|defm)/,'magic'],
];
export function intentions(s) {
  const matches=actions.filter(([pattern])=>pattern.test(s));
  return { powers:matches.map(([,key])=>key), role:matches.find(([, ,r])=>r)?.[2] };
}

const unresolved=[
  [/\b(?:ressuscita|revive|reanima)/,'ressurreição'],
  [/\b(?:teletransport|teleport|troca de lugar)/,'teletransporte'],
  [/\b(?:copia|imita|rouba) (?:os |as )?(?:habilidades|ataques|magias|poderes)/,'cópia de poderes'],
  [/\b(?:absorve|rouba|drena) (?:a |os? )?(?:vida|pv)/,'drenagem de PV'],
  [/\b(?:invisiv|invisibilidade)/,'invisibilidade'],
  [/\b(?:transforma|muda de forma|metamorfose)/,'transformação'],
  [/\b(?:paralisa|congela o tempo|para o tempo|anula o turno)/,'paralisia ou perda de turno'],
  [/\b(?:regenera|recupera) (?:os? |seus? )?(?:pv|vida)/,'regeneração de PV'],
];
export function reviewConcept(d,seed,s,notices) {
  const manual=unresolved.filter(([re])=>re.test(s)).map(([,label])=>label);
  if (/\b(?:cura|curar|restaura pv de) (?:os |seus )?(?:aliados|feridos|companheiros)/.test(s) && !forge(d).magic.includes('Curar'))
    manual.push('cura de aliados (use Suporte com Curar)');
  if(manual.length) {
    const note='Sem efeito automático · '+manual.join(', ')+'.';
    d.manual=[d.manual,note].filter(Boolean).join(' ');
    notices.push(note);
  }
  const requested=intentions(s).powers.filter(k=>d.skills.includes(k));
  for(const k of requested) notices.push('Poder correspondente · '+skills[k]);
  if(!seed.name || seed.method!=='quick')return;
  const signature=x=>{
    const m=forge(x);
    if(m.errors.length)return null;
    return JSON.stringify([x.species,x.role,x.rank,x.level,x.villain,m.n,x.rank==='champion'?x.boss:null,
      m.a,m.maxHP,m.maxMP,m.attacks.map(a=>[a.hit,a.damage,a.defense,a.range,a.multi,a.type]),
      [...m.magic].sort(),[...x.skills].sort(),x.onHit,x.temper,x.negative]);
  };
  if(signature(seed)===signature(d))
    notices.push('Mesmo perfil de combate da proposta anterior. Nome, traços, rotina e afinidades podem variar. Para mudar as ações, indique outra função ou poder.');
}

export function personality(d,s) {
  const traits=s.match(/\b(?:passiv[oa]|neutr[oa]|distante|indiferente|calm[oa]|silencios[oa]|cruel|impassivel|vingativ[oa]|pacific[oa]|protetor[a]?|leal|covarde|agressiv[oa]|curios[oa]|arrogante|impulsiv[oa]|orgulhos[oa]|solitari[oa]|ganancios[oa]|cautelos[oa]|furtiv[oa])\b/g)??[];
  if(!traits.length)return;
  const names=traits.map(t=>t.replace(/^solitari/,'solitári'));
  d.traits=[...new Set([...names,...d.traits.split(/, */)])].slice(0,4).join(', ');
  if(/\b(passiv[oa]|pacific[oa]|cautelos[oa])\b/.test(s) && d.sequence) {
    d.sequence='G '+d.sequence.split(' ').filter(k=>k!=='G').join(' ');
    d.routine='Comece em Guarda. Reaja quando alguém ameaçar seu domínio. '+(d.routine||'');
  }
}
