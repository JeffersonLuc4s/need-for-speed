// Biblioteca de ícones vetoriais do Corte de Giro (24×24, currentColor).
// Linguagem única: traço firme 1.9, cantos chanfrados, sem preenchimento excessivo.

const PATHS = {
  // ---------- Modos de jogo (11) ----------
  circuito:
    '<path d="M5 18L7 7c.3-1.6 1.7-3 3.5-3h7.2c1.8 0 3 1.4 2.6 3.2l-.8 3.6c-.4 1.6-1.8 2.7-3.4 2.7H12l-.6 2.5h7.6"/>' +
    '<path d="M4 18h6M16.5 14l2.5 2-2.5 2"/>',
  sprint:
    '<path d="M3 17l4.5-10h4.5l-2 5h4.5l-2 5H3z" fill="currentColor" stroke="none"/>' +
    '<path d="M15 7h6l-3 5h3l-6 7"/>',
  eliminacao:
    '<path d="M4 6h14l-3 12H4"/>' +
    '<path d="M15 4l5 5M20 4l-5 5"/>' +
    '<path d="M7 10h6M6 14h5"/>',
  duelo:
    '<path d="M3 16l3-8h5l-3 8H3zM13 16l3-8h5l-3 8h-5z"/>' +
    '<path d="M10.5 4l3 16"/>',
  arrancada:
    '<path d="M7 3v18M17 3v18"/>' +
    '<circle cx="12" cy="7" r="1.8" fill="currentColor" stroke="none"/>' +
    '<circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/>' +
    '<circle cx="12" cy="17" r="1.8"/>',
  drift:
    '<path d="M4 17c4 0 5-4 8-4s4 4 8 4"/>' +
    '<path d="M4 13c4 0 5-4 8-4s4 4 8 4" opacity=".45"/>' +
    '<path d="M14 5l6 1.5-2.5 4"/>',
  radar:
    '<path d="M4 17a10 10 0 0 1 16 0"/>' +
    '<path d="M7.5 17a6 6 0 0 1 9 0"/>' +
    '<circle cx="12" cy="17" r="1.6" fill="currentColor" stroke="none"/>' +
    '<path d="M12 17l5-7"/>',
  contrarrelogio:
    '<circle cx="12" cy="13" r="7.5"/>' +
    '<path d="M9.5 3h5M12 3v2.5M12 13l4-3.5"/>',
  pedagio:
    '<path d="M4 20V7l2-2h12l2 2v13"/>' +
    '<path d="M4 11h16M8 11v9M16 11v9"/>' +
    '<path d="M9 8h6"/>',
  fuga:
    '<path d="M5 17h14l-1.5-6h-11L5 17z"/>' +
    '<path d="M7.5 11L9 7h6l1.5 4"/>' +
    '<path d="M12 3v2M5 5l1.5 1.5M19 5l-1.5 1.5"/>' +
    '<path d="M6 20h12"/>',
  livre:
    '<polygon points="12,3 20,20 12,16.5 4,20"/>' +
    '<path d="M12 3v13.5"/>',

  // ---------- Climas e horários (7 ambientes) ----------
  noite:
    '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>' +
    '<path d="M16 5h3M17.5 3.5v3"/>',
  noite_chuva:
    '<path d="M17.5 11A5 5 0 0 1 11 4.5a5 5 0 1 0 6.5 6.5z"/>' +
    '<path d="M7 15l-1.5 4M12 15l-1.5 4M17 15l-1.5 4"/>',
  entardecer:
    '<path d="M3 16h18"/>' +
    '<path d="M6.5 16a5.5 5.5 0 0 1 11 0"/>' +
    '<path d="M12 5v3M5 9l2 2M19 9l-2 2M6 20h12"/>',
  amanhecer:
    '<path d="M3 17h18"/>' +
    '<path d="M7 17a5 5 0 0 1 10 0"/>' +
    '<path d="M12 4v5M9.5 6.5L12 4l2.5 2.5"/>',
  dia:
    '<circle cx="12" cy="12" r="4.5"/>' +
    '<path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
  nublado:
    '<path d="M7 17h11a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 8 7.5a4.5 4.5 0 0 0-1 9.5z"/>',
  chuva:
    '<path d="M6.5 14h11a3.5 3.5 0 0 0 .7-6.9A5 5 0 0 0 8.5 6a4 4 0 0 0-2 8z"/>' +
    '<path d="M8 17l-1.5 4M13 17l-1.5 4M18 17l-1.5 4"/>',

  // ---------- Categorias de preparação (8) ----------
  motor:
    '<path d="M6 9h9l2 2h3v6h-3l-2 2H7l-2-2v-6l1-2z"/>' +
    '<path d="M8 6h6M11 6v3M3 11v5M3 13.5h2"/>',
  turbo:
    '<circle cx="11" cy="13" r="6.5"/>' +
    '<circle cx="11" cy="13" r="2.2"/>' +
    '<path d="M11 6.5H20v4h-3"/>',
  transmissao:
    '<path d="M6 5v14M12 5v14M18 5v9M6 12h12"/>' +
    '<circle cx="6" cy="5" r="1.4" fill="currentColor" stroke="none"/>' +
    '<circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none"/>' +
    '<circle cx="18" cy="5" r="1.4" fill="currentColor" stroke="none"/>',
  suspensao:
    '<path d="M8 4h8M8 20h8M12 4v3M12 17v3"/>' +
    '<path d="M8 8l8 2.5-8 2.5 8 2.5-8 2"/>',
  pneus:
    '<circle cx="12" cy="12" r="8"/>' +
    '<circle cx="12" cy="12" r="3.5"/>' +
    '<path d="M12 4v4.5M12 15.5V20M4 12h4.5M15.5 12H20"/>',
  freios:
    '<circle cx="11" cy="12" r="7.5"/>' +
    '<circle cx="11" cy="12" r="2.5"/>' +
    '<path d="M16.5 6.5l3 2.5v6l-3 2.5"/>',
  peso:
    '<path d="M5 19h14l-2-10H7L5 19z"/>' +
    '<path d="M9.5 9a2.5 2.5 0 0 1 5 0"/>' +
    '<path d="M12 12v4M10 14l2 2 2-2"/>',
  nitro:
    '<path d="M10 4h4v3l2 2v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-2V4z"/>' +
    '<path d="M8 12h8M12 12l-1.5 3h3L12 18"/>',

  // ---------- Peças visuais ----------
  pintura:
    '<path d="M18 5l-7 7-4-4 7-7 4 4z" transform="translate(0,2)"/>' +
    '<path d="M7 10l-3 3v3h3l3-3"/>' +
    '<path d="M17 14c1.5 2 2.5 3.2 2.5 4.5a2.5 2.5 0 0 1-5 0c0-1.3 1-2.5 2.5-4.5z"/>',
  rodas:
    '<circle cx="12" cy="12" r="8"/>' +
    '<circle cx="12" cy="12" r="2.2"/>' +
    '<path d="M12 4l0 5.8M18.9 8l-5 2.9M18.9 16l-5-2.9M12 20v-5.8M5.1 16l5-2.9M5.1 8l5 2.9"/>',
  parachoque:
    '<path d="M3 10h18l-1.5 6h-15L3 10z"/>' +
    '<path d="M7 13h10M5 7h4M15 7h4"/>',
  saias:
    '<path d="M3 14h18v3H3z"/>' +
    '<path d="M6 10l3 4M18 10l-3 4"/>',
  spoiler:
    '<path d="M3 9l2-3h14l2 3H3z"/>' +
    '<path d="M7 9l-1 8M17 9l1 8M4 17h16"/>',
  capo:
    '<path d="M4 17l2.5-10h11L20 17H4z"/>' +
    '<path d="M10 10h4M9.5 13h5"/>',
  teto:
    '<path d="M4 16l3.5-8h9L20 16"/>' +
    '<path d="M9.5 8l1-3h3l1 3"/>',
  escape:
    '<path d="M4 14h9l3-3h4v5h-4l-3-2"/>' +
    '<path d="M18 8h3M19 5h2"/>',
  neon:
    '<path d="M4 13l2-5h12l2 5H4z"/>' +
    '<path d="M5 17h14" stroke-width="2.4"/>' +
    '<path d="M8 20h8" opacity=".55"/>',
  vinil:
    '<path d="M4 18L10 6h4l-6 12H4z" fill="currentColor" stroke="none"/>' +
    '<path d="M13 18l5-10h2.5l-5 10H13z"/>',

  // ---------- UI geral ----------
  garagem:
    '<path d="M3 10l9-6 9 6v10h-3v-7H6v7H3V10z"/>' +
    '<path d="M6 16h12M6 19h12"/>',
  loja:
    '<path d="M4 9l1.5-5h13L20 9"/>' +
    '<path d="M4 9h16v11H4V9z"/>' +
    '<path d="M9 14h6"/>',
  mapa:
    '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z"/>' +
    '<path d="M9 4v14M15 6v14"/>',
  policia:
    '<path d="M12 3l7 3v5c0 4.8-3 8.2-7 10-4-1.8-7-5.2-7-10V6l7-3z"/>' +
    '<path d="M12 8l1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 14l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4L12 8z" fill="currentColor" stroke="none"/>',
  trofeu:
    '<path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/>' +
    '<path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>' +
    '<path d="M12 14v4M8 20h8"/>',
  medalha:
    '<path d="M8 3l4 6 4-6M7 3h10"/>' +
    '<circle cx="12" cy="15" r="5.5"/>' +
    '<circle cx="12" cy="15" r="2" fill="currentColor" stroke="none"/>',
  dinheiro:
    '<path d="M12 3v18"/>' +
    '<path d="M16.5 7.5c0-1.8-2-3-4.5-3s-4.5 1.2-4.5 3 2 2.8 4.5 3.5 4.5 1.7 4.5 3.5-2 3-4.5 3-4.5-1.2-4.5-3"/>',
  reputacao:
    '<polygon points="12,3 14.8,8.8 21,9.7 16.5,14 17.6,20.2 12,17.2 6.4,20.2 7.5,14 3,9.7 9.2,8.8"/>',
  cadeado:
    '<rect x="5" y="11" width="14" height="9"/>' +
    '<path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>' +
    '<circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none"/>',
  engrenagem:
    '<circle cx="12" cy="12" r="3.2"/>' +
    '<path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>' +
    '<circle cx="12" cy="12" r="6.8" stroke-dasharray="3.5 2.6"/>',
  som:
    '<path d="M4 9.5h4l5-4v13l-5-4H4v-5z"/>' +
    '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mudo:
    '<path d="M4 9.5h4l5-4v13l-5-4H4v-5z"/>' +
    '<path d="M16 9l5 6M21 9l-5 6"/>',
  teclado:
    '<rect x="2.5" y="6" width="19" height="12"/>' +
    '<path d="M6 10h2M10 10h2M14 10h2M18 10h.5M7 14h10"/>',
  controle:
    '<path d="M5.5 8h13l2 8.5a2.2 2.2 0 0 1-3.5 2L14.5 16h-5L7 18.5a2.2 2.2 0 0 1-3.5-2L5.5 8z"/>' +
    '<path d="M7.5 12h3M9 10.5v3"/>' +
    '<circle cx="15.5" cy="11" r="1" fill="currentColor" stroke="none"/>' +
    '<circle cx="17.5" cy="13" r="1" fill="currentColor" stroke="none"/>',
  toque:
    '<path d="M12 11V5.5a1.5 1.5 0 0 1 3 0V11"/>' +
    '<path d="M15 9.5a1.5 1.5 0 0 1 3 0V15a5.5 5.5 0 0 1-5.5 5.5h-1a5.5 5.5 0 0 1-5-3.2L4.5 13a1.4 1.4 0 0 1 2.2-1.6L9 13.5V9.5"/>' +
    '<path d="M9 4a5 5 0 0 1 6 0" opacity=".55"/>',
  carro:
    '<path d="M3 15l1.5-5h15L21 15v3h-2v-1.5H5V18H3v-3z"/>' +
    '<path d="M6.5 10l2-4h7l2 4"/>' +
    '<circle cx="7" cy="13.5" r="1" fill="currentColor" stroke="none"/>' +
    '<circle cx="17" cy="13.5" r="1" fill="currentColor" stroke="none"/>',
};

const ALIAS = {
  rims: 'rodas',
  bumperF: 'parachoque',
  bumperR: 'parachoque',
  skirts: 'saias',
  hood: 'capo',
  roof: 'teto',
  exhaust: 'escape',
  paint: 'pintura',
  vinyl: 'vinil',
  vinyls: 'vinil',
  trofeus: 'trofeu',
  medalhas: 'medalha',
};

export const ICON_NAMES = Object.keys(PATHS);

/**
 * Devolve string SVG 24×24 em `currentColor` para o ícone pedido.
 * opts: { size?: number, className?: string, title?: string }
 */
export function icon(name, opts = {}) {
  const key = PATHS[name] ? name : (ALIAS[name] || 'livre');
  const body = PATHS[key];
  const size = opts.size || 24;
  const cls = opts.className ? ` class="${opts.className}"` : '';
  const aria = opts.title ? ` role="img" aria-label="${opts.title}"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"${cls}${aria}>${body}</svg>`;
}
