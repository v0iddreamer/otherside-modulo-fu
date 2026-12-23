import { esc } from '../../util.mjs';

// Cada tema experimental tem um ID estável. As escolhas legadas continuam
// independentes; sair da HUD experimental devolve o tema pessoal anterior.
export const HUD2_THEMES = Object.freeze({
  arcade: 'OtherSide · Neon',
  azul: 'OtherSide · Azul 0.27',
  cartografia: 'Cartografia',
  'sinal-partido': 'Sinal partido',
});

export function applyHud2Theme(root, selected) {
  if (typeof selected === 'string' && Object.hasOwn(HUD2_THEMES, selected)) {
    root.dataset.hud2Theme = selected;
  } else {
    delete root.dataset.hud2Theme;
  }
}

// Usa somente rodada e lado, que já aparecem na faixa antiga.
export function combatRibbon({ round, side }) {
  return '<div class="osc-h2-turn"><span class="osc-h2-kicker">COMBATE</span>' +
    '<span class="osc-h2-round">RODADA ' + esc(round) + '</span>' +
    (side ? '<span class="osc-h2-side">' + esc(side) + '</span>' : '') + '</div>';
}

// O agrupamento visual não muda a ação nem o destino do clique.
export function travelToolbar(items) {
  const known = ['roll', 'period', 'rest', 'editor', 'lock', 'asplayer'];
  const labels = {
    roll: 'Rolar viagem',
    period: 'Avançar período',
    rest: 'Acampar',
    editor: 'Editor do mapa',
  };
  const travel = [];
  const map = [];
  const extra = [];
  for (const item of items) {
    const key = item.x;
    if (!known.includes(key)) {
      extra.push(item);
      continue;
    }
    const label = key === 'lock'
      ? (item.on ? 'Destravar mapa' : 'Travar mapa')
      : key === 'asplayer'
        ? (item.on ? 'Ver como mestre' : 'Ver como jogador')
        : labels[key];
    const next = { ...item, label, toggle: ['editor', 'lock', 'asplayer'].includes(key) };
    (['roll', 'period', 'rest'].includes(key) ? travel : map).push(next);
  }
  return [
    { id: 'travel', title: 'Viagem', items: travel },
    { id: 'map', title: 'Mapa', items: map },
    { id: 'extra', title: 'Outras ações', items: extra },
  ].filter((group) => group.items.length);
}

export function explorationRibbon({ scene, right }) {
  return '<div class="osc-h2-trip"><div class="osc-h2-place"><span class="osc-h2-kicker">EXPLORAÇÃO</span>' +
    '<span class="osc-h2-scene">' + esc(scene || 'Mapa') + '</span></div>' +
    (right ? '<span class="osc-h2-clock">' + esc(right) + '</span>' : '') + '</div>';
}
