// Cálculos compartilhados. Sem gravações, DOM ou dependência do mundo aberto.

// LB pp. 33, 84–86. A ficha do ProjectFU pode usar um multiplicador próprio.
export function inCrisis(actor) {
  const hp = actor?.system?.resources?.hp;
  if (hp?.value != null && hp.value <= 0) return false;
  if (typeof hp?.inCrisis === 'boolean') return hp.inCrisis;
  if (hp?.max > 0 && hp.value != null)
    return hp.value <= (hp.crisisScore ?? Math.floor(hp.max / 2));
  return !!actor?.statuses?.has?.('crisis');
}

// LB pp. 293–295. Aliados com turno próprio entram no orçamento, mas não elevam o nível.
export function partyLevel(heroes) {
  return heroes.reduce((level, actor) => {
    const n = Number(actor?.system?.level?.value);
    return actor?.type !== 'npc' && Number.isFinite(n) ? Math.max(level, n) : level;
  }, 1);
}
export function threatBand(level, group) {
  const diff = level - group;
  return diff < 0 ? 'weak' : diff <= 5 ? 'normal' : diff <= 10 ? 'high' : 'extreme';
}

// LB pp. 93, 108 e Bestiário I p. 28. Fraco, forte, intenso.
export function hazardDamage(level) {
  if (level >= 40) return [30, 50, 80];
  if (level >= 20) return [20, 40, 60];
  return [10, 30, 40];
}

// LB pp. 33, 226. O arredondamento incide sobre a parcela de Fabula.
export function sessionExp(count, fab, ult) {
  if (!Number.isSafeInteger(count) || count < 1) return 0;
  if (![fab, ult].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  const each = 5 + ult + Math.floor(fab / count);
  return Number.isSafeInteger(each) ? each : null;
}
