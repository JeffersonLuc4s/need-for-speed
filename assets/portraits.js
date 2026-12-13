// Retratos vetoriais paramétricos do elenco de Corte de Giro (estilo capa de jogo 2004).
// Iluminação lateral bicolor, poucos tons, formas angulosas, adultos variados e dignos.

const SKINS = [
  ['#e8c4a8', '#c69878', '#7d543c'], // claro quente
  ['#dfb594', '#b88563', '#6e4730'], // claro oliva
  ['#cfa07a', '#a6724f', '#603b25'], // pardo claro
  ['#bc875e', '#925d3b', '#522f1b'], // pardo médio
  ['#9f6a44', '#764729', '#3f2212'], // pardo escuro
  ['#825132', '#5d341c', '#31180b'], // negro médio
  ['#663c24', '#472615', '#241108'], // negro retinto
  ['#e3bda5', '#bd8f76', '#744e3c'], // rosado
];

const HAIR_COLS = [
  ['#14161c', '#262b36'], // preto azulado
  ['#241914', '#3f2c22'], // castanho escuro
  ['#4b3120', '#6d4a32'], // castanho médio
  ['#7a5430', '#a67747'], // loiro escuro
  ['#2c2e34', '#5c626e'], // grisalho
  ['#561c1c', '#822c2c'], // acobreado escuro
];

const PALETTES = [
  ['#ff2b2b', '#39d5ff'], // vermelho corte + ciano nitro
  ['#ffb020', '#39d5ff'], // âmbar sódio + ciano
  ['#ff4824', '#5c8cff'], // laranja escape + azul noite
  ['#e62958', '#35d6c6'], // carmim + turquesa
  ['#d8a020', '#ff2b2b'], // ouro + vermelho
  ['#39d5ff', '#ff2b2b'], // ciano + vermelho
];

const JACKET_COLS = [
  ['#1a1e28', '#2a3140'],
  ['#251618', '#3c2125'],
  ['#172226', '#24373d'],
  ['#24201a', '#3a3428'],
  ['#1c1824', '#2e273d'],
];

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function uidFrom(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return 'pt' + h.toString(36);
}

function moodParts(mood, cx, ey, my, skinDark, hairMain, keyCol) {
  const m = String(mood || 'neutro').toLowerCase();
  // Sobrancelhas
  let browL = `M${cx - 19} ${ey - 9}L${cx - 5} ${ey - 7}`;
  let browR = `M${cx + 5} ${ey - 7}L${cx + 19} ${ey - 9}`;
  // Boca
  let mouth = `M${cx - 9} ${my}Q${cx} ${my + 1.5} ${cx + 9} ${my}`;
  let eyeScaleY = 1;

  if (m === 'raiva' || m === 'bravo' || m === 'furia') {
    browL = `M${cx - 19} ${ey - 11}L${cx - 4} ${ey - 5}`;
    browR = `M${cx + 4} ${ey - 5}L${cx + 19} ${ey - 11}`;
    mouth = `M${cx - 10} ${my + 2}Q${cx} ${my - 4} ${cx + 10} ${my + 2}`;
    eyeScaleY = 0.78;
  } else if (m === 'provocacao' || m === 'confiante' || m === 'vitoria') {
    browL = `M${cx - 19} ${ey - 8}L${cx - 5} ${ey - 7}`;
    browR = `M${cx + 5} ${ey - 10}L${cx + 19} ${ey - 12}`;
    mouth = `M${cx - 9} ${my + 1}Q${cx + 2} ${my + 4} ${cx + 11} ${my - 3}`;
  } else if (m === 'sorriso' || m === 'feliz') {
    browL = `M${cx - 19} ${ey - 10}Q${cx - 12} ${ey - 12} ${cx - 5} ${ey - 9}`;
    browR = `M${cx + 5} ${ey - 9}Q${cx + 12} ${ey - 12} ${cx + 19} ${ey - 10}`;
    mouth = `M${cx - 10} ${my - 1}Q${cx} ${my + 7} ${cx + 10} ${my - 1}`;
  } else if (m === 'serio' || m === 'frio' || m === 'tenso') {
    browL = `M${cx - 19} ${ey - 8}L${cx - 5} ${ey - 6}`;
    browR = `M${cx + 5} ${ey - 6}L${cx + 19} ${ey - 8}`;
    mouth = `M${cx - 8} ${my + 1}L${cx + 8} ${my + 1}`;
    eyeScaleY = 0.85;
  } else if (m === 'surpresa' || m === 'choque') {
    browL = `M${cx - 19} ${ey - 12}Q${cx - 12} ${ey - 15} ${cx - 5} ${ey - 11}`;
    browR = `M${cx + 5} ${ey - 11}Q${cx + 12} ${ey - 15} ${cx + 19} ${ey - 12}`;
    mouth = `M${cx - 5} ${my + 1}A5 4 0 1 0 ${cx + 5} ${my + 1}A5 4 0 1 0 ${cx - 5} ${my + 1}Z`;
    eyeScaleY = 1.15;
  } else if (m === 'derrota' || m === 'triste') {
    browL = `M${cx - 19} ${ey - 6}L${cx - 5} ${ey - 10}`;
    browR = `M${cx + 5} ${ey - 10}L${cx + 19} ${ey - 6}`;
    mouth = `M${cx - 8} ${my + 3}Q${cx} ${my - 2} ${cx + 8} ${my + 3}`;
  }

  const eyeH = 3.4 * eyeScaleY;
  const eyTop = (ey - eyeH).toFixed(1), eyBot = (ey + eyeH).toFixed(1), lidTop = (ey - eyeH - 1.2).toFixed(1);
  return (
    // Olhos (esclera discreta + íris escura + brilho lateral)
    `<path d="M${cx - 18} ${ey}Q${cx - 11} ${eyTop} ${cx - 5} ${ey}Q${cx - 11} ${eyBot} ${cx - 18} ${ey}Z" fill="#e9e4da"/>` +
    `<path d="M${cx + 5} ${ey}Q${cx + 11} ${eyTop} ${cx + 18} ${ey}Q${cx + 11} ${eyBot} ${cx + 5} ${ey}Z" fill="#e9e4da"/>` +
    `<circle cx="${cx - 11}" cy="${ey}" r="2.3" fill="#0d0f14"/>` +
    `<circle cx="${cx + 11}" cy="${ey}" r="2.3" fill="#0d0f14"/>` +
    `<circle cx="${cx - 10}" cy="${ey - 0.8}" r="0.8" fill="${keyCol}" fill-opacity="0.85"/>` +
    `<circle cx="${cx + 12}" cy="${ey - 0.8}" r="0.8" fill="${keyCol}" fill-opacity="0.85"/>` +
    // Pálpebra superior pesada (estilo gráfico 2004)
    `<path d="M${cx - 19} ${ey - 0.5}Q${cx - 11} ${lidTop} ${cx - 4} ${ey - 0.5}" fill="none" stroke="#090b10" stroke-width="1.8"/>` +
    `<path d="M${cx + 4} ${ey - 0.5}Q${cx + 11} ${lidTop} ${cx + 19} ${ey - 0.5}" fill="none" stroke="#090b10" stroke-width="1.8"/>` +
    // Sobrancelhas
    `<path d="${browL}" fill="none" stroke="${hairMain}" stroke-width="2.7" stroke-linecap="square"/>` +
    `<path d="${browR}" fill="none" stroke="${hairMain}" stroke-width="2.7" stroke-linecap="square"/>` +
    // Nariz (plano de sombra lateral)
    `<path d="M${cx} ${ey + 2}L${cx - 2.5} ${ey + 15}L${cx + 3.5} ${ey + 16}" fill="none" stroke="${skinDark}" stroke-width="1.8" stroke-linejoin="miter"/>` +
    // Boca
    `<path d="${mouth}" fill="none" stroke="${skinDark}" stroke-width="2.1" stroke-linecap="round"/>`
  );
}

/**
 * Gera retrato vetorial SVG para o personagem `id` com expressão `mood`.
 * @param {string} id Identificador do personagem/rival (determinístico)
 * @param {string} [mood='neutro'] neutro|serio|provocacao|raiva|sorriso|surpresa|tenso|derrota|vitoria|oculto
 * @param {{ color?: string, size?: number, className?: string }} [opts]
 */
export function portrait(id, mood = 'neutro', opts = {}) {
  const seed = String(id || 'piloto');
  const rng = hashStr(seed);
  const pick = arr => arr[rng() % arr.length];
  const uid = uidFrom(seed + ':' + mood);

  const skin = pick(SKINS);
  const hairCol = pick(HAIR_COLS);
  const pal = pick(PALETTES);
  const jacket = pick(JACKET_COLS);

  const keyCol = opts.color || pal[0];
  const rimCol = pal[1] === keyCol ? '#39d5ff' : pal[1];
  const hidden = mood === 'oculto';

  const faceStyle = rng() % 4;   // 0 angular, 1 oval, 2 largo, 3 fino
  const hairStyle = rng() % 8;   // 0 undercut, 1 longo, 2 cacheado, 3 coque, 4 curto militar, 5 chanel, 6 topete, 7 careca/raspado
  const beard = rng() % 5;       // 0 nenhum (40%), 1 nenhum, 2 barba curta, 3 cavanhaque, 4 barba fechada
  const acc = rng() % 8;         // 0..4 nenhum, 5 óculos escuros, 6 óculos armação, 7 argola/colar
  const outfit = rng() % 4;      // 0 jaqueta racing, 1 gola alta couro, 2 moletom zíper, 3 camisa aberta

  const cx = 60, hy = 58;
  const hw = [23, 22, 25, 20][faceStyle];
  const jawY = [86, 87, 85, 88][faceStyle];
  const chinW = [8, 6, 11, 5][faceStyle];
  const ey = 56, my = 76;

  const headPath =
    `M${cx - hw} ${hy - 8}` +
    `C${cx - hw} ${hy - 28} ${cx - 12} ${hy - 32} ${cx} ${hy - 32}` +
    `C${cx + 12} ${hy - 32} ${cx + hw} ${hy - 28} ${cx + hw} ${hy - 8}` +
    `L${cx + hw - 2} ${hy + 12}` +
    `L${cx + chinW} ${jawY}` +
    `L${cx - chinW} ${jawY}` +
    `L${cx - hw + 2} ${hy + 12}Z`;

  // Cabelo traseiro (para estilos longos)
  let hairBack = '';
  if (hairStyle === 1) {
    hairBack = `<path d="M${cx - hw - 7} ${hy - 14}C${cx - hw - 10} ${hy + 18} ${cx - hw - 8} ${hy + 44} ${cx - hw - 2} 118L${cx + hw + 2} 118C${cx + hw + 8} ${hy + 44} ${cx + hw + 10} ${hy + 18} ${cx + hw + 7} ${hy - 14}Z" fill="${hairCol[0]}"/>`;
  } else if (hairStyle === 2) {
    hairBack = `<path d="M${cx - hw - 11} ${hy - 6}C${cx - hw - 14} ${hy - 36} ${cx - 18} ${hy - 44} ${cx} ${hy - 42}C${cx + 18} ${hy - 44} ${cx + hw + 14} ${hy - 36} ${cx + hw + 11} ${hy - 6}C${cx + hw + 12} ${hy + 14} ${cx + hw + 4} ${hy + 22} ${cx + hw - 2} ${hy + 18}L${cx - hw + 2} ${hy + 18}C${cx - hw - 4} ${hy + 22} ${cx - hw - 12} ${hy + 14} ${cx - hw - 11} ${hy - 6}Z" fill="${hairCol[0]}"/>`;
  } else if (hairStyle === 3) {
    hairBack = `<circle cx="${cx}" cy="${hy - 36}" r="12" fill="${hairCol[0]}"/><circle cx="${cx + 3}" cy="${hy - 38}" r="7" fill="${hairCol[1]}" opacity="0.5"/>`;
  } else if (hairStyle === 5) {
    hairBack = `<path d="M${cx - hw - 7} ${hy - 12}L${cx - hw - 9} ${jawY + 4}L${cx - hw + 4} ${jawY + 2}L${cx + hw - 4} ${jawY + 2}L${cx + hw + 9} ${jawY + 4}L${cx + hw + 7} ${hy - 12}Z" fill="${hairCol[0]}"/>`;
  }

  // Cabelo frontal
  let hairFront = '';
  if (hairStyle === 0) {
    hairFront = `<path d="M${cx - hw - 1} ${hy - 12}C${cx - hw} ${hy - 34} ${cx - 10} ${hy - 38} ${cx + 4} ${hy - 36}C${cx + 18} ${hy - 34} ${cx + hw + 3} ${hy - 26} ${cx + hw + 1} ${hy - 10}L${cx + hw - 4} ${hy - 18}C${cx + 6} ${hy - 24} ${cx - 10} ${hy - 22} ${cx - hw + 2} ${hy - 14}Z" fill="${hairCol[0]}"/>` +
      `<path d="M${cx - 8} ${hy - 34}L${cx + 14} ${hy - 28}L${cx + 6} ${hy - 23}L${cx - 12} ${hy - 28}Z" fill="${hairCol[1]}"/>`;
  } else if (hairStyle === 1 || hairStyle === 5) {
    hairFront = `<path d="M${cx - hw - 3} ${hy - 6}C${cx - hw - 4} ${hy - 34} ${cx - 8} ${hy - 38} ${cx} ${hy - 37}C${cx + 10} ${hy - 38} ${cx + hw + 4} ${hy - 34} ${cx + hw + 3} ${hy - 6}L${cx + hw - 3} ${hy - 16}L${cx + 6} ${hy - 26}L${cx - 14} ${hy - 16}Z" fill="${hairCol[0]}"/>`;
  } else if (hairStyle === 2) {
    hairFront = `<path d="M${cx - hw - 3} ${hy - 14}Q${cx - 12} ${hy - 28} ${cx} ${hy - 22}Q${cx + 12} ${hy - 28} ${cx + hw + 3} ${hy - 14}L${cx + hw + 6} ${hy - 28}Q${cx} ${hy - 42} ${cx - hw - 6} ${hy - 28}Z" fill="${hairCol[1]}"/>`;
  } else if (hairStyle === 3 || hairStyle === 4) {
    hairFront = `<path d="M${cx - hw} ${hy - 12}C${cx - hw} ${hy - 32} ${cx - 10} ${hy - 35} ${cx} ${hy - 35}C${cx + 10} ${hy - 35} ${cx + hw} ${hy - 32} ${cx + hw} ${hy - 12}L${cx + hw - 4} ${hy - 20}Q${cx} ${hy - 26} ${cx - hw + 4} ${hy - 20}Z" fill="${hairCol[0]}"/>`;
  } else if (hairStyle === 6) {
    hairFront = `<path d="M${cx - hw} ${hy - 12}L${cx - hw + 2} ${hy - 36}L${cx + 16} ${hy - 40}L${cx + hw + 4} ${hy - 24}L${cx + hw} ${hy - 10}L${cx + hw - 4} ${hy - 20}L${cx - 6} ${hy - 24}Z" fill="${hairCol[0]}"/>` +
      `<path d="M${cx - 8} ${hy - 35}L${cx + 15} ${hy - 38}L${cx + 12} ${hy - 30}L${cx - 6} ${hy - 28}Z" fill="${hairCol[1]}"/>`;
  }

  // Barba
  let beardSvg = '';
  if (beard === 2) {
    beardSvg = `<path d="M${cx - hw + 3} ${hy + 12}L${cx - chinW} ${jawY}L${cx + chinW} ${jawY}L${cx + hw - 3} ${hy + 12}L${cx + hw - 6} ${hy + 16}L${cx + chinW - 1} ${jawY - 5}L${cx - chinW + 1} ${jawY - 5}L${cx - hw + 6} ${hy + 16}Z" fill="${hairCol[0]}" opacity="0.72"/>`;
  } else if (beard === 3) {
    beardSvg = `<path d="M${cx - 10} ${my - 4}L${cx + 10} ${my - 4}L${cx + 8} ${jawY}L${cx - 8} ${jawY}Z" fill="${hairCol[0]}" opacity="0.65"/>`;
  } else if (beard === 4) {
    beardSvg = `<path d="M${cx - hw + 2} ${hy + 8}L${cx - hw + 2} ${hy + 14}L${cx - chinW - 1} ${jawY + 2}L${cx + chinW + 1} ${jawY + 2}L${cx + hw - 2} ${hy + 14}L${cx + hw - 2} ${hy + 8}L${cx + 11} ${my - 2}L${cx - 11} ${my - 2}Z" fill="${hairCol[0]}" opacity="0.88"/>`;
  }

  // Roupa / ombros
  let outfitSvg = `<path d="M10 136L16 102L42 92L78 92L104 102L110 136Z" fill="${jacket[0]}"/>`;
  if (outfit === 0) {
    // Jaqueta racing com faixa diagonal na cor do personagem
    outfitSvg +=
      `<path d="M40 92L60 112L80 92L88 96L60 124L32 96Z" fill="${jacket[1]}"/>` +
      `<polygon points="22,136 36,96 44,96 30,136" fill="${keyCol}"/>` +
      `<polygon points="84,136 92,102 98,104 90,136" fill="${keyCol}" opacity="0.7"/>`;
  } else if (outfit === 1) {
    // Gola alta de couro
    outfitSvg +=
      `<path d="M42 88L46 106L74 106L78 88L84 94L76 114L44 114L36 94Z" fill="${jacket[1]}"/>` +
      `<line x1="60" y1="106" x2="60" y2="136" stroke="${keyCol}" stroke-width="2"/>`;
  } else if (outfit === 2) {
    // Moletom com zíper e capuz caído
    outfitSvg +=
      `<path d="M36 94Q60 106 84 94L92 104Q60 118 28 104Z" fill="${jacket[1]}"/>` +
      `<line x1="60" y1="102" x2="60" y2="136" stroke="#d8d4ca" stroke-width="1.6" stroke-dasharray="3 2"/>`;
  } else {
    // Camisa aberta sobre camiseta
    outfitSvg +=
      `<polygon points="48,94 72,94 68,136 52,136" fill="#101218"/>` +
      `<polygon points="40,92 54,136 44,136 32,96" fill="${jacket[1]}"/>` +
      `<polygon points="80,92 66,136 76,136 88,96" fill="${jacket[1]}"/>`;
  }

  // Acessórios
  let accSvg = '';
  if (acc === 5) {
    // Óculos escuros estilo 2004
    accSvg =
      `<path d="M${cx - 21} ${ey - 4}H${cx - 3}L${cx - 5} ${ey + 6}H${cx - 19}Z" fill="#090b10" stroke="${keyCol}" stroke-width="1.2"/>` +
      `<path d="M${cx + 3} ${ey - 4}H${cx + 21}L${cx + 19} ${ey + 6}H${cx + 5}Z" fill="#090b10" stroke="${keyCol}" stroke-width="1.2"/>` +
      `<line x1="${cx - 3}" y1="${ey - 2}" x2="${cx + 3}" y2="${ey - 2}" stroke="${keyCol}" stroke-width="1.4"/>` +
      `<polygon points="${cx - 18},${ey - 2} ${cx - 11},${ey - 2} ${cx - 14},${ey + 4} ${cx - 19},${ey + 4}" fill="${rimCol}" fill-opacity="0.35"/>` +
      `<polygon points="${cx + 6},${ey - 2} ${cx + 13},${ey - 2} ${cx + 10},${ey + 4} ${cx + 5},${ey + 4}" fill="${rimCol}" fill-opacity="0.35"/>`;
  } else if (acc === 6) {
    // Óculos de armação fina
    accSvg =
      `<rect x="${cx - 20}" y="${ey - 5}" width="16" height="10" fill="none" stroke="#d8d4ca" stroke-width="1.3"/>` +
      `<rect x="${cx + 4}" y="${ey - 5}" width="16" height="10" fill="none" stroke="#d8d4ca" stroke-width="1.3"/>` +
      `<line x1="${cx - 4}" y1="${ey - 1}" x2="${cx + 4}" y2="${ey - 1}" stroke="#d8d4ca" stroke-width="1.3"/>`;
  } else if (acc === 7) {
    // Argola na orelha + colar discreto
    accSvg =
      `<circle cx="${cx - hw - 1}" cy="${ey + 11}" r="3.2" fill="none" stroke="${keyCol}" stroke-width="1.4"/>` +
      `<path d="M${cx - 11} 96Q${cx} 106 ${cx + 11} 96" fill="none" stroke="#d8d4ca" stroke-width="1.3" stroke-opacity="0.8"/>`;
  }

  const sizeAttrs = opts.size ? ` width="${opts.size}" height="${Math.round(opts.size * 1.133)}"` : '';
  const cls = opts.className ? ` class="${opts.className}"` : '';

  if (hidden) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 136"${sizeAttrs}${cls} role="img" aria-label="Rival desconhecido">` +
      `<defs>` +
        `<linearGradient id="${uid}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${keyCol}" stop-opacity="0.32"/><stop offset="100%" stop-color="#07080b"/></linearGradient>` +
        `<linearGradient id="${uid}rim" x1="1" y1="0" x2="0" y2="0"><stop offset="0%" stop-color="${keyCol}"/><stop offset="22%" stop-color="${keyCol}" stop-opacity="0"/></linearGradient>` +
      `</defs>` +
      `<rect width="120" height="136" fill="#090b10"/>` +
      `<polygon points="-10,136 74,-10 128,-10 44,136" fill="url(#${uid}bg)"/>` +
      `<g fill="#050608">` +
        `<path d="M12 136L18 102L46 92H74L102 102L108 136Z"/>` +
        `<rect x="${cx - 10}" y="80" width="20" height="20"/>` +
        `<path d="${headPath}"/>` +
      `</g>` +
      `<path d="${headPath}" fill="url(#${uid}rim)"/>` +
      `<text x="60" y="76" text-anchor="middle" font-family="'Giro Display', Bahnschrift, sans-serif" font-size="44" fill="${keyCol}">?</text>` +
      `</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 136"${sizeAttrs}${cls} role="img" aria-label="Retrato de ${seed}">` +
    `<defs>` +
      `<linearGradient id="${uid}bg" x1="0" y1="0" x2="1" y2="1">` +
        `<stop offset="0%" stop-color="${keyCol}" stop-opacity="0.45"/>` +
        `<stop offset="55%" stop-color="#0c0f16" stop-opacity="0.95"/>` +
        `<stop offset="100%" stop-color="${rimCol}" stop-opacity="0.28"/>` +
      `</linearGradient>` +
      `<linearGradient id="${uid}k" x1="0" y1="0" x2="1" y2="0.2">` +
        `<stop offset="0%" stop-color="${keyCol}" stop-opacity="0.48"/>` +
        `<stop offset="32%" stop-color="${keyCol}" stop-opacity="0"/>` +
      `</linearGradient>` +
      `<linearGradient id="${uid}r" x1="1" y1="0" x2="0" y2="0.2">` +
        `<stop offset="0%" stop-color="${rimCol}" stop-opacity="0.62"/>` +
        `<stop offset="26%" stop-color="${rimCol}" stop-opacity="0"/>` +
      `</linearGradient>` +
      `<clipPath id="${uid}hc"><path d="${headPath}"/></clipPath>` +
    `</defs>` +
    // Fundo com faixas 12°
    `<rect width="120" height="136" fill="#090b10"/>` +
    `<rect width="120" height="136" fill="url(#${uid}bg)"/>` +
    `<polygon points="-16,136 58,-10 74,-10 0,136" fill="${keyCol}" fill-opacity="0.16"/>` +
    `<polygon points="74,136 130,26 138,26 82,136" fill="${rimCol}" fill-opacity="0.14"/>` +
    // Cabelo traseiro
    hairBack +
    // Ombros e roupa
    outfitSvg +
    // Pescoço + sombra do queixo
    `<rect x="${cx - 10}" y="80" width="20" height="22" fill="${skin[1]}"/>` +
    `<polygon points="${cx - 10},80 ${cx + 10},80 ${cx + 10},91 ${cx - 10},87" fill="${skin[2]}"/>` +
    // Orelhas
    `<ellipse cx="${cx - hw}" cy="${ey + 5}" rx="3.5" ry="6" fill="${skin[1]}"/>` +
    `<ellipse cx="${cx + hw}" cy="${ey + 5}" rx="3.5" ry="6" fill="${skin[2]}"/>` +
    // Cabeça base + plano de sombra lateral (cel-shading 2004)
    `<path d="${headPath}" fill="${skin[0]}"/>` +
    `<g clip-path="url(#${uid}hc)">` +
      `<polygon points="${cx + 2},20 ${cx + 40},20 ${cx + 40},96 ${cx - 2},96 ${cx + 5},68" fill="${skin[1]}"/>` +
      `<polygon points="${cx + 14},20 ${cx + 40},20 ${cx + 40},96 ${cx + 10},96" fill="${skin[2]}" fill-opacity="0.6"/>` +
      beardSvg +
    `</g>` +
    // Expressão facial
    moodParts(mood, cx, ey, my, skin[2], hairCol[0], keyCol) +
    // Cabelo frontal + acessórios
    hairFront +
    accSvg +
    // Iluminação lateral bicolor (key light à esquerda, rim light à direita)
    `<path d="${headPath}" fill="url(#${uid}k)"/>` +
    `<path d="${headPath}" fill="url(#${uid}r)"/>` +
    `<path d="M10 136L16 102L42 92L78 92L104 102L110 136Z" fill="url(#${uid}k)"/>` +
    `<path d="M10 136L16 102L42 92L78 92L104 102L110 136Z" fill="url(#${uid}r)"/>` +
    // Moldura de corte no canto
    `<polygon points="0,128 120,128 120,136 0,136" fill="#07080b" fill-opacity="0.72"/>` +
    `<rect x="0" y="133" width="38" height="3" fill="${keyCol}"/>` +
    `</svg>`;
}
