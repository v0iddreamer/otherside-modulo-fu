/** As reações: o vocabulário dos balões de JRPG e mangá. dark: cor sobre fundo escuro; light: cor sobre fundo claro. */
export const REACTIONS = [
  { id: 'susto', name: 'Susto', dark: '#ffd93b', light: '#d3204f', text: '!!!' },
  { id: 'duvida', name: 'Dúvida', dark: '#5ef0ff', light: '#2b36c9', text: '???' },
  { id: 'silencio', name: 'Silêncio', dark: '#ffffff', light: '#14101f', art: '<circle cx="14" cy="54" r="12" fill="currentColor"/><circle cx="50" cy="54" r="12" fill="currentColor"/><circle cx="86" cy="54" r="12" fill="currentColor"/>' },
  { id: 'gota', name: 'Sem graça', dark: '#58b8ff', light: '#2487dd', art: '<path d="M50 4C66 34 82 48 82 68a32 32 0 0 1-64 0C18 48 34 34 50 4Z" fill="currentColor"/><path d="M34 66a17 17 0 0 0 14 19" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>' },
  { id: 'veia', name: 'Raiva', dark: '#ff5a5a', light: '#d8202f', art: '<path d="M38 6v20c0 8-4 12-12 12H6M62 6v20c0 8 4 12 12 12h20M38 94V74c0-8-4-12-12-12H6M62 94V74c0-8 4-12 12-12h20" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round"/>' },
  { id: 'cor', name: 'Carinho', dark: '#ff6fb5', light: '#e02a80', art: '<path d="M50 90C8 60 4 42 8 28 14 8 38 6 50 26 62 6 86 8 92 28c4 14 0 32-42 62Z" fill="currentColor"/>' },
  { id: 'nota', name: 'Bom humor', dark: '#7dffb8', light: '#0b8a5a', art: '<path d="M34 78V16l50-10v60" fill="none" stroke="currentColor" stroke-width="12"/><ellipse cx="22" cy="80" rx="18" ry="14" fill="currentColor"/><ellipse cx="72" cy="68" rx="18" ry="14" fill="currentColor"/>' },
  { id: 'ideia', name: 'Ideia', dark: '#ffd93b', light: '#c98200', art: '<path d="M50 4a34 34 0 0 1 18 63v9H32v-9A34 34 0 0 1 50 4Z" fill="currentColor"/><path d="M34 86h32M40 97h20" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>' },
];
export const reaction = (id) => {
  const r = REACTIONS.find((x) => x.id === id);
  return r ? `<span class="cv-rx" style="--cor:${r.dark};--cor2:${r.light}">${r.text ?? `<svg viewBox="0 0 100 100" aria-hidden="true">${r.art}</svg>`}</span>` : '';
};
