/**
 * Montagem da ficha pela Criação Rápida do Bestiário I (pp. 24 a 73) e pelo Livro Básico (pp. 293 a 311).
 * Recebe um pedido (leitura.mjs ou os botões da janela) e devolve a ficha em números e textos,
 * sem nada do Foundry: quem vira ator é ficha.mjs. A conferência com o livro está em tools/forja.test.mjs.
 */
import { fold } from './catalog.mjs';
import { NIVEIS, NUM, FUNCAO, PATENTE, ULTIMA } from './tabelas.mjs';
import { PECAS, FEITICOS, LISTAS, CHEFES, CHEFE_PADRAO, DESVANTAGENS, CONDICOES, TIPOS } from './pecas.mjs';
import { votosDe } from './leitura.mjs';

export const SOCIAIS =
  'barricada aconselhar inspirar estrategia matilha auraCalma aura intercepta bloqVul seguir auraCura bateria ameaca apoio aconselha2 brado curar barreira purificar acelerar reforcar mortalhaEl'.split(
    ' ',
  );
export const feiticosDe = (f, sp) => [...new Set([f + 'Base', f, 'sp_' + sp].flatMap((L) => LISTAS[L]?.l.split(' ') ?? []))];
export const podeEscolher = (id, f, sp) =>
  PECAS[id] ? [PECAS[id].s, PECAS[id].c].some((z) => z?.split(' ').includes(f)) || !!PECAS[id].sp?.split(' ').includes(sp) : feiticosDe(f, sp).includes(id);
export const chefeCabe = (k, { so, villain, l }) => {
  const o = CHEFES[k][4];
  return !(so && o.g) && !(o.u && !villain) && !(o.min > l);
};
const GOLPE = {
  construct: ['Pancada', 'Esmagamento'],
  demon: ['Garra infernal', 'Castigo'],
  elemental: ['Rajada', 'Erupção'],
  beast: ['Mordida', 'Bote'],
  humanoid: ['Golpe', 'Golpe decisivo'],
  monster: ['Garra', 'Investida'],
  undead: ['Toque frio', 'Abraço da cova'],
  plant: ['Chicote de cipó', 'Raízes'],
};
/** Condições comuns (Lento, Fraco, Atordoado, Abalado) que cada feitiço usa. */
const GASTA = { condArea: 1, soproAm: 1, maldicao: 1, ultra: 2 };
const MIN = { soldier: 2, elite: 3, champion: 4 };
const oposto = { ice: 'fire', fire: 'ice', bolt: 'earth', earth: 'air', air: 'bolt', light: 'dark', dark: 'light', poison: 'fire', physical: 'bolt' };
export function montar(r) {
  const so = r.sozinha && !['support', 'sentinel'].includes(r.funcao);
  const f = r.funcao,
    sp = r.especie,
    rank = r.villain && r.patente === 'soldier' ? (so ? 'champion' : 'elite') : r.patente,
    l = r.nivel,
    i = NIVEIS.indexOf(l),
    N = NUM[f],
    mult = rank === 'champion' ? r.x : rank === 'elite' ? 2 : 1;
  const nt = l >= 60 ? 3 : l >= 40 ? 2 : l >= 20 ? 1 : 0,
    bonus = Math.floor(l / 10),
    ex = [0, 0, 5, 5, 10, 10, 15][i];
  const at = [...N.a];
  for (let j = 0; j < nt; j++) at[N.up[j]] += 2;
  const el = r.elementos[0],
    el2 = r.elementos[1] ?? el;
  const c4 =
    r.conds.find((c) => !['poisoned', 'enraged'].includes(c)) ??
    (el === 'ice' ? 'slow' : el === 'dark' ? 'shaken' : el === 'light' || el === 'bolt' || el === 'air' ? 'dazed' : 'weak');
  const c = {
    l,
    el,
    ex,
    massivo: l >= 40 ? 80 : l >= 20 ? 60 : 40,
    cond: r.conds[0] ?? c4,
    cond4: c4,
    cond5: c4 === 'weak' ? 'slow' : 'weak',
    hip: r.conds.find((k) => ['dazed', 'enraged', 'shaken'].includes(k)) ?? (['dazed', 'shaken'].includes(c4) ? c4 : 'dazed'),
    guardEl: oposto[el],
    villain: r.villain,
    so,
    fraco: l >= 40 ? 30 : l >= 20 ? 20 : 10,
    forte: l >= 40 ? 50 : l >= 20 ? 40 : 30,
  };
  // vagas
  const vaga = {
    fn: (rank === 'champion' ? r.x : rank === 'elite' ? 1 : 0) + nt,
    cus: rank === 'champion' ? 0 : 1,
    sp: { beast: 2, humanoid: 3, monster: 2 }[sp] ?? 1,
    spFn: ['beast', 'humanoid', 'monster'].includes(sp) ? 2 : 1,
  };
  const total = vaga.fn + vaga.cus + vaga.sp;
  let chefe = null;
  const pecas = [],
    magias = [],
    pacotes = [],
    atendido = new Set(),
    fora = [];
  const CD = {
      veneno: 'poisoned',
      medo: 'shaken',
      confundir: 'dazed',
      hipnose: 'dazed',
      ilusao: 'dazed',
      lentidao: 'slow',
      prender: 'slow',
      fraqueza: 'weak',
      provocar: 'enraged',
    };
  const patOK = (p) => (!p.min || rank !== 'soldier') && (!p.max || (p.max === 'elite' ? rank !== 'champion' : rank === 'soldier'));
  const has = (s, v) => !!s && s.split(' ').includes(v);
  const vagaFn = () => {
    if (vaga.fn) {
      vaga.fn--;
      return 1;
    }
    if (vaga.cus && !['brute', 'mage'].includes(f)) {
      vaga.cus--;
      return 1;
    }
    if (vaga.sp && vaga.spFn) {
      vaga.sp--;
      vaga.spFn--;
      return 1;
    }
    return 0;
  };
  const invoca = () => chefe && CHEFES[chefe][3] === 'invocacao' && chefe !== 'coordena';
  const podeP = (id) => {
    const p = PECAS[id];
    if (id === 'duo' && rank !== 'champion') return false;
    if (rank === 'champion' && ['aconselhar', 'inspirar'].includes(id)) return false;
    if (so && SOCIAIS.includes(id)) return false;
    if (pecas.includes(id) || !patOK(p)) return false;
    if (p.pre && !magias.includes(p.pre)) return false;
    if (id === 'resist' && ['brute', 'sentinel', 'support'].includes(f) && l >= 10 && ['undead', 'elemental', 'demon', 'construct'].includes(sp)) return false;
    if (
      id === 'troca' &&
      (['binario', 'posturaEl', 'criseEl'].includes(chefe) || ['physical', 'poison'].includes(el) || !magias.some((m) => m !== 'omega' && m !== 'drain'))
    )
      return false;
    if ((id === 'humor' && pecas.includes('humor2')) || (id === 'humor2' && pecas.includes('humor'))) return false;
    if (id === 'mdefF' && !pecas.some((z) => ['forteCacador', 'forteSabota'].includes(z))) return false;
    if (id === 'aconselha2' && !pecas.some((z) => ['duo', 'aconselhar'].includes(z))) return false;
    if (id === 'auraCura' && invoca()) return false;
    if (id === 'ultimaOrdem' && !pecas.some((z) => ['duo', 'aconselhar', 'inspirar', 'estrategia'].includes(z))) return false;
    if (id === 'multi' && f === 'sentinel' && rank === 'soldier') return false;
    if (id === 'aconselhar' && pecas.includes('auraCura') && rank === 'champion') return false;
    return (
      (has(p.c, f) && vaga.cus) || (has(p.sp, sp) && vaga.sp) || (has(p.s, f) && (vaga.fn || (vaga.cus && !['brute', 'mage'].includes(f)) || (vaga.sp && vaga.spFn)))
    );
  };
  const poe = (id) => {
    if (!podeP(id)) return false;
    const p = PECAS[id];
    if (has(p.c, f) && vaga.cus) vaga.cus--;
    else if (has(p.sp, sp) && vaga.sp) vaga.sp--;
    else if (has(p.s, f)) {
      if (!vagaFn()) return false;
    } else return false;
    pecas.push(id);
    p.faz?.split(' ').forEach((z) => atendido.add(z));
    return true;
  };
  const podeF = (id, L) => has(LISTAS[L].l, id) && (FEITICOS[id][6] ?? 0) <= l && !(id === 'devasta' && rank === 'soldier') && !(LISTAS[L].min && rank === 'soldier');
  const abre = (L) => {
    pacotes.push({ L, v: LISTAS[L].n });
  };
  if (f === 'mage') abre('mageBase');
  if (f === 'support') abre('supportBase');
  const feitico = (id) => {
    if (magias.includes(id) || (id === 'devasta' && chefe === 'devastacao') || (so && SOCIAIS.includes(id)) || (id === 'curar' && invoca())) return false;
    let k = pacotes.find((k) => k.v > 0 && podeF(id, k.L));
    if (!k) {
      const S = 'sp_' + sp;
      if (LISTAS[S] && vaga.sp && podeF(id, S) && !pacotes.some((k) => k.L === S)) {
        vaga.sp--;
        abre(S);
      } else if (LISTAS[f] && podeF(id, f) && pacotes.filter((k) => k.L === f).length < (f === 'saboteur' || f === 'sentinel' ? 2 : 1) && vagaFn()) abre(f);
      else return false;
      k = pacotes.at(-1);
    }
    k.v--;
    magias.push(id);
    FEITICOS[id][4].split(' ').forEach((z) => atendido.add(z));
    return true;
  };
  // 1. ataque normal
  const arma = r.armas[0],
    arma2 = r.armas[1],
    e = r.ent;
  const n1 = {
    nome: arma?.nome ?? (e?.g1 || GOLPE[sp][0]),
    longe: arma
      ? arma.longe
      : /sabre|estocad|faca|garra|mordida|golpe|florete|adaga|punho|beijo|bicada|pancada|corte|tapa|soco/i.test(e?.g1 ?? '')
        ? false
        : r.longe || ['mage', 'support'].includes(f) || /dardo|tiro|disparo|flech|frasco|raio|rajada|feixe|descarga/i.test(e?.g1 ?? ''),
    el: arma && !arma.el && !r.elementos.some((z) => z !== 'physical') ? 'physical' : arma?.el && r.elementos[0] === 'physical' ? arma.el : el,
    dano: (f === 'hunter' ? 10 : 5) + ex,
    multi: f === 'brute' ? 2 : 1,
    def: f === 'mage' && l >= 10 ? 'DEF M.' : 'DEF',
    hit: N.hit,
    efeito: [],
  };
  const quer = (z) => r.ideia.includes(z),
    cobre = (z) => atendido.add(z);
  if (f === 'hunter') {
    if (quer('drenar')) {
      n1.efeito.push('recupera metade do dano em PV');
      n1.drena = true;
      cobre('drenar');
    } else {
      n1.contra = quer('emboscada') ? 'agiu' : quer('mira') || !r.conds.length ? 'crise' : 'condicao';
      n1.efeito.push('+5 contra ' + { agiu: 'quem já agiu nesta rodada', crise: 'alvos em Crise', condicao: 'quem tiver uma condição' }[n1.contra]);
      if (quer('mira')) cobre('mira');
    }
  }
  if (f === 'saboteur') {
    if (quer('roubar')) {
      n1.efeito.push('o alvo perde 1 PI');
      n1.tira = { ip: 1 };
      cobre('roubar');
    } else if (quer('drenarpm') && !r.conds.length) {
      n1.efeito.push(`o alvo perde ${c.fraco} PM`);
      n1.tira = { mp: c.fraco };
      cobre('drenarpm');
    } else {
      n1.efeito.push('deixa ' + CONDICOES[c.cond]);
      n1.cond = c.cond;
      ['status', 'medo', 'confundir', 'lentidao', 'fraqueza', 'veneno'].forEach((z) => {
        if (quer(z)) cobre(z);
      });
    }
  }
  if (f === 'sentinel') {
    n1.efeito.push('deixa ' + CONDICOES[c4]);
    n1.cond = c4;
    cobre('status');
    ['medo', 'confundir', 'lentidao', 'fraqueza'].forEach((z) => {
      if (quer(z) && r.conds.includes(c4)) cobre(z);
    });
  }
  if (f === 'brute') cobre('area');
  // 2. forte
  const nomeForte = arma2?.nome ?? (e?.g2 && fold(e.g2) !== fold(n1.nome) ? e.g2 : e?.g1 || GOLPE[sp][1]);
  let n2 = null;
  const forte = (d, ef = [], o = {}) =>
    (n2 = {
      nome: nomeForte === n1.nome ? nomeForte + ' pesado' : nomeForte,
      longe: arma2 ? arma2.longe : f === 'brute' ? false : n1.longe,
      el: arma2?.el ?? el2,
      dano: d + ex,
      multi: 1,
      def: 'DEF',
      hit: f === 'brute' ? 'VIG + VIG' : N.hit,
      efeito: ef,
      ...o,
    });
  if (['brute', 'sentinel'].includes(f)) {
    forte(f === 'brute' ? 10 : 10);
    cobre('dois_ataques');
  }
  // 3. pedidos, na ordem em que aparecem
  const PEDE = {
    veneno: ['envenenar'],
    maldicao: ['maldicao', 'soproAm', 'ultra', 'enfraquecer'],
    cura: [rank === 'champion' ? 'purificar' : 'curar', 'auraCura', 'curar', 'purificar', 'inspirar'],
    proteger: ['intercepta', 'barreira', 'barricada', 'bloqVul', 'retalia', 'auraCalma'],
    guardar: ['ameaca', 'progresso'],
    drenar: ['vida'],
    drenarpm: ['mana', 'drain', 'sifao', 'drenaEl'],
    voar: ['voo'],
    contra: ['isca', 'retalia', 'espelho', 'espinhos'],
    crise: ['humor', 'humor2'],
    emboscada: ['emboscada', 'tecnica'],
    invisivel: ['camuflagem'],
    esquiva: ['esquivo'],
    fuga: ['camuflagem'],
    comandar: ['estrategia', 'duo', 'inspirar', 'aconselhar', 'brado', 'auraCalma'],
    aomorrer: ['ultimaOrdem', 'vingativo', 'almaPM', 'despedida'],
    area: [...({ mage: [], hunter: ['forteCacador'], saboteur: ['multi', 'condArea'], support: ['multi'], sentinel: ['multi'] }[f] ?? [])],
    regenerar: ['lamber', 'duro', 'vida'],
    imortal: ['duro', 'lamber'],
    prender: ['esmagar', 'forteSabota', 'enredar', 'maldicao'],
    hipnose: ['hipnose', 'furia', 'ultra', 'maldicao', 'condArea'],
    ilusao: ['tecnica', 'espelho', 'condArea', 'ultra'],
    medo: ['condArea', 'soproAm', 'maldicao', 'ultra', 'inquieta'],
    confundir: ['condArea', 'soproAm', 'maldicao', 'ultra'],
    lentidao: ['forteSabota', 'soproAm', 'maldicao', 'parar'],
    fraqueza: ['enfraquecer', 'soproAm', 'maldicao'],
    provocar: ['enfurecer', 'furia', 'ameaca'],
    carregar: ['guarda', 'mira'],
    mira: ['mira'],
    matilha: ['matilha', 'seguir', 'brado'],
    destruir: ['devasta', 'colapso', 'colateral'],
    blindado: ['armadura', 'resistEsp', 'resist', 'concha', 'pv'],
    dissipar: ['dissipar', 'dissipaGolpe'],
    mudar: ['troca'],
    espinhos: ['espinhos'],
    tempo: ['acelerar', 'parar'],
    prever: ['adivinha'],
    perfurar: ['ignora'],
    impedirCura: ['forteSabota'],
    veloz: ['relampago', 'acelerar'],
    dois_ataques: ['forteCacador', 'forteSabota'],
    energizar: ['bateria'],
    dois: ['troca'],
  };
  /** Quantas condições comuns a ficha já espalha: são quatro, e a quinta só repetiria. */
  const espalha = () => (['poisoned', 'enraged', undefined].includes(n1.cond) ? 0 : 1) + (pecas.includes('forteLonge') ? 1 : 0) + magias.reduce((s, id) => s + (GASTA[id] ?? 0), 0);
  const repete = (id) => (GASTA[id] && espalha() + GASTA[id] > 4) || (id === 'sopro' && magias.includes('soproAm')) || (id === 'soproAm' && magias.includes('sopro'));
  const tenta = (id) => (PECAS[id] ? poe(id) : FEITICOS[id] ? feitico(id) : false);
  const elF = { ice: 'glacies', fire: 'ignis', earth: 'terra', bolt: 'fulgur', air: 'ventus', light: 'lux', dark: 'umbra' };
  const altaF = { ice: 'iceberg', fire: 'flare', bolt: 'thunderbolt', earth: 'boulder', air: 'vortex' };
  // campeão escolhe a habilidade de chefe pelo pedido
  const PAR = { air: 'earth', earth: 'air', dark: 'light', light: 'dark', fire: 'ice', ice: 'fire' };
  c.par = PAR[el] ? [el, PAR[el]] : PAR[el2] ? [el2, PAR[el2]] : ['fire', 'ice'];
  const quem = [el, el2].filter((z) => !['physical', 'poison'].includes(z));
  const p1 = quem[0] ?? 'fire',
    p2 = quem.find((z) => z !== p1 && oposto[z] !== p1) ?? (p1 === 'dark' ? 'ice' : 'dark');
  c.post = [
    [p1, oposto[p1]],
    [p2, oposto[p2]],
  ];
  const okC = (k) => chefeCabe(k, { so, villain: r.villain, l }) && !(f === 'support' && CHEFES[k][3] === 'invocacao' && k !== 'coordena' && quer('cura'));
  chefe = null;
  if (rank === 'champion') {
    // primeiro o que só existe como habilidade de chefe
    const ord = [
      'invocar',
      'invisivel',
      'destruir',
      'regenerar',
      'imortal',
      'contra',
      'drenar',
      'mudar',
      'emboscada',
      'comandar',
      'crise',
      'medo',
      'blindado',
      'mira',
      'tempo',
      'fuga',
      'esquiva',
      'dissipar',
      'hipnose',
      'ilusao',
      'prever',
      'impedirCura',
      'provocar',
      'matilha',
      'guardar',
    ];
    const tem = (z) => Object.keys(CHEFES).filter((k) => okC(k) && has(CHEFES[k][1], z) && !(k === 'posturaEl' && l < 30)),
      v = r.variacao ?? 0,
      pid = ord.find((z) => quer(z) && tem(z).length);
    let id = r.chefe && okC(r.chefe) ? r.chefe : null;
    if (!id && pid) {
      const L = tem(pid);
      id = L[v % L.length];
    }
    if (!id && r.elementos.length > 1 && PAR[el] === el2) id = 'binario';
    if (!id) {
      const L = [
        f === 'support' && quer('cura') ? 'vidaMorte' : CHEFE_PADRAO[f],
        ...{
          brute: ['crise', 'folego', 'contra', 'desgaste'],
          hunter: ['camufla', 'dorDividida', 'contra', 'pegue'],
          mage: ['defesas', 'nihilo', 'criseEl', 'adapta'],
          saboteur: ['crise', 'sofrimento', 'provaPonto', 'zumbi'],
          sentinel: ['punir', 'formacao', 'adapta', 'postura'],
          support: ['vidaMorte', 'formacao', 'desgaste', 'decreto'],
        }[f],
      ].filter(okC);
      id = L[v % L.length];
    }
    chefe = id;
    CHEFES[id][1].split(' ').forEach((z) => z && cobre(z));
  }
  // desvantagem: dá mais uma habilidade de função
  let neg = '';
  if (r.neg && DESVANTAGENS[r.neg]) {
    const o = DESVANTAGENS[r.neg][2];
    if ((o.s && rank !== 'soldier') || (o.g && so)) fora.push(`${DESVANTAGENS[r.neg][0]}: o livro reserva para soldados com aliados.`);
    else if (r.neg === 'pouso' && (['mage', 'support'].includes(f) || !poe('voo'))) fora.push('Pouso forçado: precisa de Voo e de um ataque forte.');
    else {
      neg = r.neg;
      vaga.fn++;
      if (neg === 'pouso' && f === 'hunter') poe('forteCacador');
      if (neg === 'pouso' && f === 'saboteur') poe('forteSabota');
    }
  }
  // escolhas feitas à mão: feitiços antes dos automáticos, o resto depois
  const mao = (r.fixas ?? []).filter((id) => podeEscolher(id, f, sp));
  for (const id of mao) if (FEITICOS[id]) feitico(id);
  if (f === 'mage') {
    for (const z of r.elementos.slice(0, 2)) if (elF[z]) feitico(elF[z]);
    cobre('area');
  }
  if (f === 'mage' && r.elementos.includes('poison')) {
    feitico('soproAm');
    cobre('veneno');
  }
  const ANTES = {
    mdefF: f === 'hunter' ? ['forteCacador'] : ['forteSabota'],
    aconselha2: rank === 'champion' ? ['duo'] : ['aconselhar'],
    ultimaOrdem: rank === 'champion' ? ['duo'] : ['aconselhar', 'estrategia'],
    despedida: ['enfraquecer'],
  };
  for (const id of mao)
    if (PECAS[id]) {
      if (!podeP(id)) for (const a of ANTES[id] ?? []) if (PECAS[a] ? poe(a) : feitico(a)) break;
      poe(id);
    }
  for (const id of mao) if (!pecas.includes(id) && !magias.includes(id)) fora.push(`${PECAS[id]?.n ?? FEITICOS[id][0]}: não coube.`);
  const nAc = () => 1 + (n2 || pecas.includes('forteCacador') || pecas.includes('forteSabota') ? 1 : 0) + magias.length + pecas.filter((p) => PECAS[p].k === 'acao').length;
  // a última vaga fica guardada enquanto faltar ação no turno
  const guardaVaga = (id) => nAc() < MIN[rank] && PECAS[id] && PECAS[id].k !== 'acao' && PECAS[id].k !== 'forte' && vaga.fn + vaga.cus + vaga.sp <= 1;
  const pedidos = [...r.ideia];
  const atende = () => {
    for (const z of pedidos) {
      if (atendido.has(z) && !['cura', 'comandar', 'proteger'].includes(z)) continue;
      if (['invocar', 'magia', 'voar', 'forte_bruto'].includes(z)) continue;
      for (const id of PEDE[z] ?? [])
        if (!guardaVaga(id) && !repete(id) && tenta(id)) {
          atendido.add(z);
          break;
        }
    }
    if (quer('voar') && !pecas.includes('voo') && !guardaVaga('voo')) poe('voo');
  };
  atende();
  if (pecas.includes('forteCacador')) forte(15, ['depois de usar, não age até o fim do próximo turno'], { multi: 2 });
  const impede = (oque) =>
    forte(5, [oque === 'cura' ? 'o alvo não recupera PV até o fim do próximo turno' : 'o alvo não pode usar a ação Atacar até o fim do próximo turno'], { impede: oque });
  if (pecas.includes('forteSabota')) impede(!quer('impedirCura') && (quer('prender') || quer('lentidao')) ? 'atacar' : 'cura');
  const magico = quer('magia') || el !== 'physical' || ['undead', 'demon', 'elemental', 'plant'].includes(sp);
  // 4. piso de ações por patente (médias do Bestiário)
  const reforco = {
    brute: magico
      ? ['esmagar', 'soproAm', 'condArea', 'lamber', 'sopro', 'vida', 'ultra', 'brado', 'concha']
      : ['esmagar', 'lamber', 'brado', 'condArea', 'enfurecer', 'concha', 'reforcar', 'sopro'],
    hunter: magico
      ? ['soproAm', 'forteCacador', 'sopro', 'maldicao', 'lamber', 'vida', 'mana', 'ultra', 'brado']
      : ['forteCacador', 'brado', 'lamber', 'concha', 'soproAm', 'sopro'],
    mage: [altaF[el], altaF[el2], 'soproAm', 'omega', 'vida', 'mana', 'drain', 'devasta'],
    saboteur: ['condArea', 'forteSabota', 'ultra', 'hipnose', 'soproAm', 'maldicao', 'enfraquecer', 'parar', 'drain', 'envenenar', 'lamber', 'sopro'],
    sentinel: ['barricada', 'sopro', 'lamber', 'concha', 'brado', 'soproAm', 'maldicao'],
    support:
      rank === 'champion'
        ? ['duo', 'estrategia', 'brado', 'purificar', 'despertar', 'reforcar', 'acelerar', 'espelho']
        : ['curar', 'barreira', 'inspirar', 'estrategia', 'brado', 'purificar', 'aconselhar', 'lamber'],
  }[f].filter(Boolean);
  const gira = (a) => {
    const k = (r.variacao ?? 0) % Math.max(1, a.length);
    a.push(...a.splice(0, k));
    return a;
  };
  gira(reforco);
  // pacotes já pagos primeiro
  for (const k of pacotes)
    for (const id of reforco)
      if (k.v > 0 && !repete(id) && FEITICOS[id] && podeF(id, k.L) && !magias.includes(id) && !(so && SOCIAIS.includes(id)) && !(nAc() >= MIN[rank] && rank === 'soldier')) {
        k.v--;
        magias.push(id);
      }
  for (const id of reforco) {
    if (nAc() >= MIN[rank]) break;
    if (!repete(id) && tenta(id)) {
      if (id === 'forteCacador') forte(15, ['depois de usar, não age até o fim do próximo turno'], { multi: 2 });
      if (id === 'forteSabota') impede('cura');
    }
  }
  atende();
  if (quer('voar') && !pecas.includes('voo')) fora.push('Voo não coube.');
  // 5. vagas restantes: até o limite, sem encher de regra (Bestiário p. 26)
  const teto = { soldier: 2, elite: 3, champion: 4 }[rank] + (nt > 1 ? 1 : 0);
  const passivas = {
    brute: ['humor', 'humor2', 'guarda', 'recupera', 'armadura', 'pv', 'imuneCond', 'mdef', 'opostos', 'absorve', 'imune2'],
    hunter: ['emboscada', 'isca', 'matilha', 'esquivo', 'relampago', 'mira', 'pv', 'resist', 'resistEsp', 'mdefF', 'opostos', 'absorve', 'imune2'],
    mage: ['recuperaPM', 'troca', 'imuneEl', 'resist', 'volatil', 'drenaEl', 'imuneCond', 'subjugar', 'maestria', 'opostos', 'absorve', 'imune2'],
    saboteur: ['multi', 'inquieta', 'sombra', 'mdef', 'sifao', 'enredar', 'pv', 'resist', 'atrapalha', 'compromisso', 'mdefF', 'opostos', 'absorve', 'imune2'],
    sentinel: ['ignora', 'resist', 'auraCalma', 'intercepta', 'ameaca', 'multi', 'progresso', 'retalia', 'pv', 'apoio', 'opostos', 'absorve', 'imune2'],
    support: ['recuperaPM', 'auraCura', 'multi', 'bloqVul', 'seguir', 'resist', 'mdef', 'pv', 'aconselha2', 'opostos', 'absorve', 'imune2'],
  }[f];
  gira(passivas);
  const nReg = () => pecas.filter((p) => ['regra', 'mod'].includes(PECAS[p].k) && p !== 'voo').length;
  for (const id of passivas) {
    if (vaga.fn + vaga.cus + vaga.sp === 0) break;
    if (nReg() >= teto && !['pv', 'resist', 'imuneEl', 'imuneCond'].includes(id)) continue;
    poe(id);
  }
  // cada fonte de condição leva uma diferente: primeiro as pedidas, depois as que sobram
  const comuns = ['slow', 'weak', 'dazed', 'shaken'];
  const fila = [...new Set([...r.conds.filter((k) => comuns.includes(k)), c4, ...(pecas.includes('hipnose') ? ['dazed'] : []), 'weak', 'slow', 'dazed', 'shaken'])];
  let vez = 0;
  const outra = () => fila[vez++ % 4];
  const condDe = {};
  if (magias.includes('condArea')) condDe.condArea = [outra()];
  if (comuns.includes(n1.cond)) {
    const nova = outra();
    n1.efeito = n1.efeito.map((t) => (t === 'deixa ' + CONDICOES[n1.cond] ? 'deixa ' + CONDICOES[nova] : t));
    n1.cond = nova;
  }
  if (pecas.includes('golpeCond')) n1.cond = outra();
  if (pecas.includes('forteLonge') && n2) n2.cond = outra();
  for (const id of ['soproAm', 'maldicao']) if (magias.includes(id)) condDe[id] = [outra()];
  if (magias.includes('ultra')) condDe.ultra = [outra(), outra()];
  const postas = [...new Set([n1.cond, n2?.cond, ...Object.values(condDe).flat()].filter(Boolean))];
  c.cond = n1.cond ?? postas[0] ?? c.cond;
  c.hip = postas.find((k) => ['dazed', 'enraged', 'shaken'].includes(k)) ?? (magias.some((id) => ['furia', 'enfurecer'].includes(id)) ? 'enraged' : c.hip);
  // aplica modificadores
  if (pecas.includes('multi')) {
    n1.multi = 2;
  }
  if (arma?.tag === 'multi' && f === 'hunter' && n2) cobre('area');
  if (pecas.includes('mdef')) n1.def = 'DEF M.';
  if (pecas.includes('recuperaPM')) n1.efeito.push(`recupera ${l >= 30 ? 20 : 10} PM`);
  if (pecas.includes('ignora')) n1.efeito.push('ignora Resistências');
  if (l >= 30 && f === 'hunter') n1.efeito.push('em Crise, ignora Resistências');
  if (l >= 30 && f === 'saboteur') n1.efeito.push('fora de Crise, ignora Resistências');
  if (pecas.includes('golpeCond')) {
    n1.efeito.push('deixa ' + CONDICOES[n1.cond]);
  }
  if (pecas.includes('forteLonge') && n2) {
    n2.longe = true;
    n2.hit = 'DES + VIG';
    n2.efeito.push('deixa ' + CONDICOES[n2.cond]);
  }
  // números
  let hp = N.hp[i] + (pecas.includes('pv') ? 10 : 0),
    mp = N.mp[i] + pacotes.reduce((s, k) => s + (LISTAS[k.L].pm || (LISTAS[k.L].troca && k.v === 1) ? 10 : 0), 0);
  hp *= mult;
  if (rank === 'champion') mp *= 2;
  // afinidades
  if (pecas.includes('mdefF') && n2) n2.def = 'DEF M.';
  const af = {},
    imC = [];
  const poeA = (k, v) => {
    if (k && !(k in af)) {
      af[k] = v;
      return 1;
    }
    return 0;
  };
  if (['construct', 'elemental', 'undead'].includes(sp)) {
    af.poison = 2;
    imC.push('poisoned');
  }
  if (sp === 'construct') af.earth = 1;
  if (sp === 'undead') {
    af.dark = 2;
    af.light = -1;
  }
  if (sp === 'plant') imC.push('dazed', 'shaken', 'enraged');
  if (sp === 'elemental') af[r.elementos.find((k) => !['physical', 'poison'].includes(k)) ?? 'earth'] = 2;
  for (const [k, v] of r.afin) {
    if (k in af && af[k] >= 1 && v === -1) aviso(`A espécie já dá ${TIPOS[k]} como Resistência ou Imunidade. A Vulnerabilidade pedida não entrou.`);
    else af[k] = v;
  }
  function aviso(t) {
    fora.push(t);
  }
  const ordemV = [oposto[el], oposto[el2], 'bolt', 'fire', 'ice', 'light', 'dark', 'air', 'earth', 'poison'].filter((k) => k !== el && k !== el2);
  const LIM = {
    humanoid: ['dark', 'light', 'physical', 'poison'],
    plant: ['air', 'bolt', 'fire', 'ice'],
    construct: ['air', 'bolt', 'fire', 'ice'],
    undead: ['air', 'bolt', 'earth', 'fire', 'ice'],
    elemental: [oposto[r.elementos.find((k) => !['physical', 'poison'].includes(k)) ?? 'earth']],
  };
  const poeV = (L) => {
    const k = [...ordemV.filter((k) => L.includes(k)), ...L].find((k) => !(k in af) && k !== el);
    if (!k) {
      const y = L.find((k) => !(k in af));
      if (!y) return 0;
      af[y] = -1;
      return 1;
    }
    af[k] = -1;
    return 1;
  };
  const dadas = Object.values(r.afin).filter(([, v]) => v === -1).length;
  let nFn = N.vul + (f === 'saboteur' && n1.efeito.some((t) => /Envenenado|Furioso/.test(t)) ? 1 : 0) + (pecas.includes('duo') ? 1 : 0) - dadas;
  if (['humanoid', 'plant'].includes(sp)) poeV(LIM[sp]);
  if (['construct', 'elemental', 'undead'].includes(sp) && vaga.sp === 0) poeV(LIM[sp]);
  for (const k of ordemV) {
    if (nFn <= 0) break;
    if (poeA(k, -1)) nFn--;
  }
  const ordemR = [el, el2, 'dark', 'ice', 'air', 'earth', 'fire', 'bolt', 'light', 'poison'];
  const res = (n) => {
    for (const k of ordemR) {
      if (n <= 0) break;
      if (poeA(k, 1)) n--;
    }
  };
  const imu = () => {
    for (const k of ordemR) {
      if (poeA(k, 2)) return;
      if (af[k] === 1 && !(sp === 'construct' && k === 'earth')) {
        af[k] = 2;
        res(1);
        return;
      }
    }
  };
  if (sp === 'demon') res(2);
  if (l >= 10 && ['brute', 'sentinel', 'support'].includes(f)) res(2);
  if (pecas.includes('resist')) res(2);
  if (pecas.includes('imuneEl')) imu();
  if (l >= 30 && ['brute', 'mage'].includes(f)) imu();
  if (l >= 50) {
    if (f === 'hunter') res(2);
    if (['saboteur', 'support'].includes(f)) imu();
    if (f === 'sentinel') imC.push('shaken', 'weak');
  }
  if (pecas.includes('imuneCond')) imC.push('shaken', 'poisoned');
  let prec = bonus + (l >= 10 && ['hunter', 'saboteur'].includes(f) ? 3 : 0),
    mag = bonus + (l >= 50 && f === 'mage' ? 3 : 0);
  let d = [...N.d];
  if (l >= 30 && f === 'sentinel') d = [d[0] + 2, d[1] + 1];
  if (l >= 30 && f === 'support') d = [d[0] + 1, d[1] + 2];
  const magF = magias.map((id) => {
    const m = FEITICOS[id],
      [k4 = c4, k5 = c.cond5] = condDe[id] ?? [],
      elM = ['sopro', 'soproAm'].includes(id) && f === 'mage' && elF[el] && r.elementos.includes('poison') ? 'poison' : el;
    return {
      id,
      el: m[5] ?? elM,
      conds: { ultra: [k4, k5], envenenar: ['poisoned'], furia: ['enraged'], enfurecer: ['enraged'], maldicao: [k4], soproAm: [k4], condArea: [k4] }[id] ?? [],
      ofensivo: !'condArea devasta lamber concha brado curar aura barreira purificar acelerar reforcar mortalhaEl espelho adivinha despertar bastiao dissipar'
        .split(' ')
        .includes(id),
      nome:
        id === 'sopro'
          ? {
              ice: 'Sopro gélido',
              fire: 'Sopro ardente',
              bolt: 'Faísca',
              poison: 'Sopro tóxico',
              dark: 'Sopro sombrio',
              light: 'Sopro radiante',
              air: 'Rajada',
              earth: 'Sopro de areia',
              physical: 'Sopro de impacto',
            }[el]
          : id === 'soproAm'
            ? {
                ice: 'Sopro de gelo',
                fire: 'Sopro de brasa',
                bolt: 'Descarga',
                poison: 'Névoa tóxica',
                dark: 'Toque amaldiçoado',
                light: 'Clarão',
                air: 'Lufada',
                earth: 'Chuva de pedras',
                physical: 'Golpe amaldiçoado',
              }[f === 'mage' && r.elementos.includes('poison') ? 'poison' : el]
            : id === 'condArea' && r.nomeDado
              ? ({ weak: 'Exaustão', slow: 'Passos de chumbo', dazed: 'Vertigem', shaken: 'Terror' }[k4] ?? m[0])
              : m[0],
      regra: m[0],
      mp: m[1],
      alvo: m[2],
      ef: m[3]
        .replace('{el}', TIPOS[elM])
        .replace('{c4}', CONDICOES[k4])
        .replace('{c5}', CONDICOES[k5])
        .replace('{barr}', l >= 40 ? 14 : l >= 20 ? 13 : 12)
        .replace('{lamber}', l >= 60 ? 50 : l >= 40 ? 40 : l >= 20 ? 30 : 20)
        .replace('{curar}', l >= 40 ? 60 : l >= 20 ? 50 : 40)
        .replace(id === 'drain' ? /^$/ : /RA \+ (\d+)/, (_, n) => 'RA + ' + (+n + ex))
        .replace(id === 'devasta' ? /^30/ : /^$/, (m) => (m ? String(30 + ex) : '')),
    };
  });
  if (pecas.includes('absorve')) {
    const k = sp === 'undead' ? 'dark' : Object.keys(af).find((k) => af[k] === (sp === 'demon' ? 1 : 2) && k !== 'poison');
    if (k) af[k] = 3;
  }
  if (pecas.includes('imune2')) imC.push('dazed', 'shaken');
  if (chefe === 'sofrimento' && imC.includes(c4)) imC.splice(0, imC.length, ...imC.filter((k) => k !== c4));
  if (neg === 'trava') for (const k of ['dazed', 'shaken', 'slow', 'weak']) while (imC.includes(k)) imC.splice(imC.indexOf(k), 1);
  c.neutro = [el, el2, 'physical', 'bolt', 'air', 'earth', 'fire', 'ice', 'light', 'dark', 'poison'].find((k) => !(k in af)) ?? el;
  if (chefe === 'posturaEl') {
    for (const [a, b] of c.post) {
      delete af[a];
      delete af[b];
    }
    af[c.post[0][0]] = 2;
    af[c.post[0][1]] = -1;
  }
  if (chefe === 'binario') {
    af[c.par[0]] = 2;
    af[c.par[1]] = -1;
  }
  if (!Object.values(af).includes(-1)) af[ordemV.find((k) => !(k in af)) ?? oposto[el]] = -1;
  // pedidos sem peça
  if (quer('invocar') && !(rank === 'champion' && invoca()))
    fora.push(
      rank === 'champion'
        ? 'Invocação ficou de fora: a habilidade de chefe foi para outro pedido.'
        : 'Invocar é habilidade de chefe no Bestiário. Marque Campeão ou ponha as criaturas já na cena.',
    );
  const ROT = {
    veneno: 'veneno',
    maldicao: 'maldição',
    cura: 'cura',
    proteger: 'proteção',
    guardar: 'guardar território',
    drenar: 'drenar PV',
    drenarpm: 'drenar PM',
    contra: 'contra-ataque',
    crise: 'efeito em Crise',
    emboscada: 'emboscada',
    invisivel: 'ficar invisível',
    esquiva: 'esquiva',
    fuga: 'fuga',
    comandar: 'comando',
    aomorrer: 'efeito ao cair',
    roubar: 'roubar itens',
    area: 'ataque em área',
    regenerar: 'regeneração',
    imortal: 'não morrer',
    prender: 'prender',
    hipnose: 'hipnose',
    ilusao: 'ilusão',
    provocar: 'provocar',
    carregar: 'golpe carregado',
    destruir: 'destruição',
    dissipar: 'dissipar',
    mudar: 'mudar de forma',
    tempo: 'tempo',
    prever: 'prever',
    perfurar: 'perfurar',
    impedirCura: 'impedir cura',
    dois_ataques: 'segundo ataque',
    energizar: 'energizar',
    medo: 'medo',
    confundir: 'atordoar',
    lentidao: 'lentidão',
    fraqueza: 'fraqueza',
    magia: 'magia',
    espinhos: 'espinhos',
    veloz: 'velocidade',
    mira: 'perseguição',
    matilha: 'agir em grupo',
    blindado: 'blindagem',
  };
  if (quer('magia')) {
    if (f === 'mage' || magias.length > 1) cobre('magia');
    else atendido.delete('magia');
  }
  const txt = [...[n1, n2].filter(Boolean).flatMap((a) => a.efeito), ...magF.map((m) => m.ef), chefe === 'crise' ? 'deixa ' + CONDICOES[c4] : ''].join('; ');
  for (const [z, k] of Object.entries(CD))
    if (quer(z) && !['prender', 'hipnose', 'ilusao'].includes(z)) new RegExp('(deixa|e)( todos)? [^;]*' + CONDICOES[k]).test(txt) ? cobre(z) : atendido.delete(z);
  for (const z of r.ideia)
    if (!atendido.has(z) && ROT[z] && z !== 'invocar' && z !== 'voar')
      fora.push(`${ROT[z][0].toUpperCase() + ROT[z].slice(1)}: ${FUNCAO[f]} ${PATENTE[rank]} não tem peça para isso.`);
  const acoes = pecas.filter((p) => PECAS[p].k === 'acao').map((p) => ({ id: p, nome: PECAS[p].n, mp: PECAS[p].mp, ef: PECAS[p].t(c) }));
  const regras = pecas.filter((p) => PECAS[p].k === 'regra').map((p) => ({ id: p, nome: PECAS[p].n, ef: PECAS[p].t(c) }));
  const mods = pecas.filter((p) => !['regra', 'acao'].includes(PECAS[p].k)).map((p) => PECAS[p].n);
  // rotina
  const of = magF.filter((m) => m.ofensivo || ['condArea', 'dissipar'].includes(m.id)).map((m) => m.nome),
    util = magF.filter((m) => !of.includes(m.nome) && !['lamber', 'curar', 'devasta'].includes(m.id)).map((m) => m.nome),
    cur = magF.filter((m) => ['lamber', 'curar'].includes(m.id)).map((m) => m.nome + (m.id === 'lamber' ? ' (em Crise)' : ' (se alguém estiver em Crise)')),
    ac = acoes.map((a) => a.nome),
    G = pecas.includes('guarda') || pecas.includes('mira') ? ['Guarda'] : [],
    n = n1.nome,
    w = n2 ? [n2.nome] : [];
  const alt = (L) => (L.length ? L.flatMap((z) => [n, z]) : [n]);
  let rot = {
    brute: [...G, n, ...w, ...util, ...of, ...ac, ...cur],
    hunter: [...G, ...alt([...w, ...util, ...of, ...ac, ...cur])],
    mage: rank === 'soldier' ? [...of, ...util, ...cur, n + ' (sem PM)'] : [...of.slice(0, 1), n, ...of.slice(1), ...util, ...cur],
    saboteur: [n, ...of, ...util, ...w, ...ac, ...cur],
    sentinel: [...ac, ...util, n, ...w, ...of, ...cur],
    support: alt([...util, ...ac, ...of, ...cur]),
  }[f];
  const uso = chefe && CHEFES[chefe][4].uso,
    fim = uso === 'fim' ? CHEFES[chefe][0] : magias.includes('devasta') ? 'Devastação' : '',
    ini1 = uso === 'ini' ? CHEFES[chefe][0] : '';
  const turnos = rank === 'soldier' ? 1 : mult;
  const adj = {
    ice: 'da Geada',
    fire: 'das Cinzas',
    bolt: 'da Tempestade',
    poison: 'da Peste',
    dark: 'do Ocaso',
    light: 'da Aurora',
    air: 'dos Ventos',
    earth: 'da Montanha',
    physical: 'da Fronteira',
  }[el];
  const suj = r.sujeito ? r.sujeito[0].toUpperCase() + r.sujeito.slice(1) : r.nome;
  const tit = r.texto.match(/(?<!\p{L})(rei|rainha|imperador|imperatriz|deusa?|lorde|mestre|general|líder) d[aeo]s? [\p{L}-]+/iu)?.[0];
  const pv = r.villain ? ULTIMA[r.villain] : 0;
  return {
    ultima: pv,
    villain: r.villain,
    sozinha: so,
    nome: r.nomeDado ? r.nomeDado : tit ? tit[0].toUpperCase() + tit.slice(1) : suj + ' ' + adj,
    especie: sp,
    funcao: f,
    patente: rank,
    x: mult,
    nivel: l,
    atributos: { DES: at[0], AST: at[1], VIG: at[2], VON: at[3] },
    pv: hp,
    pm: mp,
    ini: (at[0] + at[1]) / 2 + (rank === 'soldier' ? 0 : mult),
    def: d,
    prec,
    mag,
    af,
    imC: [...new Set(imC)],
    ataques: [n1, n2].filter(Boolean),
    magias: magF,
    acoes,
    regras,
    mods,
    chefe: chefe && { id: chefe, nome: CHEFES[chefe][0], ef: CHEFES[chefe][2](c) },
    desvantagem: neg && { id: neg, nome: DESVANTAGENS[neg][0], ef: DESVANTAGENS[neg][1](c) },
    dados: c,
    rotina: rot,
    turnos,
    inicioRodada: ini1,
    fimRodada: fim,
    magiaTeste: (at[2] > at[1] ? 'VIG' : 'AST') + ' + VON',
    tracos: tracosDe(r, f, rank),
    pecas,
    vagas: { total, sobra: vaga.fn + vaga.cus + vaga.sp },
    fora: [...new Set(fora)],
    atendido: [...atendido],
  };
}
// Função automática: a que atende mais pedidos com a espécie e a patente escolhidas.
export function melhorFuncao(r) {
  let m = null;
  for (const f of [...new Set([...(r.ent?.funcoes ?? []), r.funcao, ...Object.keys(FUNCAO)])]) {
    if (['support', 'sentinel'].includes(f) && r.sozinha) continue;
    const g = montar({ ...r, funcao: f }),
      n =
        r.ideia.filter((z) => g.atendido.includes(z)).length +
        Math.max(0, r.voto?.[f] ?? 0) / 50 +
        votosDe(r.ideia, f) * 0.3 +
        (r.neg && g.desvantagem ? 1 : 0) +
        (r.fixas ?? []).filter((z) => g.pecas.includes(z) || g.magias.some((m) => m.id === z)).length;
    if (!m || n > m.n) m = { n, f };
  }
  return m.f;
}

const TR = {
  especie: {
    construct: 'resistente',
    demon: 'cruel',
    elemental: 'instável',
    beast: 'territorial',
    humanoid: 'ambicioso',
    monster: 'faminto',
    undead: 'amaldiçoado',
    plant: 'paciente',
  },
  funcao: { brute: 'poderoso', hunter: 'preciso', mage: 'erudito', saboteur: 'traiçoeiro', sentinel: 'leal', support: 'disciplinado' },
  patente: { soldier: 'previsível', elite: 'experiente', champion: 'orgulhoso' },
  ideia: {
    veneno: 'venenoso',
    medo: 'assustador',
    confundir: 'enigmático',
    lentidao: 'calculista',
    fraqueza: 'corrosivo',
    provocar: 'provocador',
    maldicao: 'vingativo',
    hipnose: 'manipulador',
    ilusao: 'enganador',
    roubar: 'ganancioso',
    drenar: 'voraz',
    drenarpm: 'insaciável',
    regenerar: 'resiliente',
    imortal: 'obstinado',
    blindado: 'blindado',
    esquiva: 'ágil',
    invisivel: 'furtivo',
    voar: 'alado',
    crise: 'furioso',
    aomorrer: 'explosivo',
    espinhos: 'espinhoso',
    emboscada: 'silencioso',
    mira: 'persistente',
    veloz: 'rápido',
    destruir: 'destrutivo',
    contra: 'vigilante',
    prender: 'possessivo',
    cura: 'gentil',
    proteger: 'protetor',
    comandar: 'autoritário',
    matilha: 'gregário',
    invocar: 'temido',
    magia: 'místico',
    tempo: 'sereno',
    prever: 'sábio',
    area: 'explosivo',
  },
};
function tracosDe(r, f, rank) {
  return [
    ...new Set([
      ...(r.tempero ?? []).slice(0, 2),
      ...r.ideia
        .map((z) => TR.ideia[z])
        .filter(Boolean)
        .slice(0, 2),
      TR.funcao[f],
      TR.especie[r.especie],
      TR.patente[rank],
      'implacável',
      'solitário',
    ]),
  ].slice(0, 4);
}

// três propostas prontas, cada uma com um papel diferente
export function propostas(r) {
  const base = r.ent?.funcoes ?? [];
  return Object.keys(FUNCAO)
    .filter((f) => !(r.sozinha && ['support', 'sentinel'].includes(f)))
    .map((f) => {
      const g = montar({ ...r, funcao: f });
      const n = r.ideia.filter((z) => g.atendido.includes(z)).length;
      return { f, g, n, p: n + votosDe(r.ideia, f) * 0.3 + Math.max(0, r.voto?.[f] ?? 0) * 0.06 + (base.includes(f) ? ([0.8, 0.5, 0.3][base.indexOf(f)] ?? 0) : 0) };
    })
    .sort((a, b) => b.p - a.p)
    .slice(0, 3);
}
