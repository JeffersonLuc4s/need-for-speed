// Letreiros e anúncios fictícios de Porto Rubro. Dados puros: o pintor (textures/signage.js) desenha, buildings/landmarks/props usam o uv.
//
// Folhas (512×512 px; v cresce para CIMA, como em todas as camadas da cidade):
//   signs_a, signs_b  horizontais 4:1, 2 colunas × 8 linhas (256×64 px)
//   signs_c           metade esquerda: 8 horizontais 4:1; metade direita: 2 × 4 placas quadradas (128×128 px)
//   signs_v           verticais 1:4, 8 colunas × 2 linhas (64×256 px)
//   billboard_a       8 outdoors 2:1, 2 colunas × 4 linhas (256×128 px)
//   billboard_b       linhas de cima: 4 outdoors 2:1; linhas de baixo: 4 murais/grafites 2:1 (usar com KIND.STD)
// Cada anúncio: { id, layer, uv:[u0,v0,u1,v1] (pronto para MeshBuilder.quad), ratio (largura/altura), px:[x,y,w,h] no canvas, glow:[r,g,b] sRGB da luz que espalha }.
import { TEX } from './texnames.js';

/** id, texto, subtítulo, fundo, cor do texto, cor do contorno/detalhe, fonte (0 bloco, 1 condensada, 2 manuscrita, 3 serifada, 4 redonda), estilo (n néon em tubo, p placa, f faixa diagonal, x xadrez) */
const A = [ // comércio em geral
  ['pastel', 'PASTEL DE VENTO', 'pastelaria · caldo de cana', '#a3150f', '#ffe9a8', '#ffc21a', 0, 'p'],
  ['lan', 'LAN HOUSE PING ALTO', '24 máquinas · 1 funciona', '#0a1030', '#7df0ff', '#2a7bff', 1, 'n'],
  ['locadora', 'LOCADORA REBOBINE', 'fitas e DVD', '#14307a', '#ffd93b', '#ffffff', 0, 'f'],
  ['bigode', 'OFICINA DO BIGODE', 'motor · câmbio · conselho', '#e0a010', '#171310', '#a81c10', 1, 'x'],
  ['pneus', 'PNEUS CARECA & FILHOS', 'seminovos quase redondos', '#191919', '#ffdd22', '#e02a1a', 1, 'p'],
  ['padaria', 'PADARIA MIOLO MOLE', 'pão quente de hora em hora', '#6d3413', '#ffe6bd', '#e9a64a', 2, 'p'],
  ['radio', 'RÁDIO GIRO 207,5', 'só toca o que presta', '#c01024', '#ffffff', '#ffcf2a', 0, 'f'],
  ['otica', 'ÓTICA TÔ VENDO', 'exame na hora', '#eef2ee', '#17508e', '#e23b2e', 4, 'p'],
  ['farmacia', 'FARMÁCIA SANTO ALÍVIO', 'plantão 24 h', '#f2f6f0', '#0c7a3c', '#d8282c', 4, 'p'],
  ['borracha', 'BORRACHARIA FURO CERTO', '24 horas · bata forte', '#f0e6c8', '#b3150f', '#1a1a1a', 1, 'p'],
  ['som', 'SOM TREME-TUDO', 'alarmes · subwoofer · multa', '#12061f', '#ff5cf0', '#8a3bff', 0, 'n'],
  ['bar', 'BAR DO ZÉ NINGUÉM', 'fiado só amanhã', '#e9c23a', '#7a1310', '#1b3f8a', 2, 'p'],
  ['boi', 'CHURRASCARIA BOI SONSO', 'rodízio até desistir', '#30100a', '#ff8a2a', '#ffd26a', 3, 'n'],
  ['celular', 'CELULAR TIJOLÃO', 'toques polifônicos', '#ff6a00', '#ffffff', '#202020', 0, 'f'],
  ['moveis', 'MÓVEIS PARCELA ETERNA', 'em 99 vezes sem dó', '#f4d81c', '#c01a1a', '#1a1a1a', 0, 'f'],
  ['sorvete', 'SORVETERIA PINGUIM SUADO', '31 sabores de baunilha', '#bfe6f2', '#c22a78', '#1d6fa8', 2, 'p'],
];
const B = [ // pontos do jogo e lugares
  ['garagem', 'GARAGEM DO TONHO', 'mecânica · funilaria · silêncio', '#1b1c20', '#ff3b2b', '#ffb020', 1, 'n'],
  ['loja-centro', 'RUBRO MOTORS', 'novos · seminovos · nervosos', '#8e0d12', '#ffffff', '#ffb020', 0, 'p'],
  ['loja-orla', 'EXÓTICOS DA ORLA', 'importados sob consulta', '#0d1a26', '#f3d48a', '#f3d48a', 3, 'p'],
  ['oficina-neon', 'NÉON PERFORMANCE', 'preparação · remapeamento', '#0b0714', '#4df5ff', '#ff3bd0', 1, 'n'],
  ['oficina-vila', 'PREPARAÇÕES ESPERANÇA', 'turbo, fé e ferramenta', '#184a2c', '#ffe27a', '#ffffff', 1, 'p'],
  ['oficina-porto', 'GALPÃO 13', 'entrada pelos fundos', '#2a2c2e', '#ffb020', '#ff5a1e', 0, 'x'],
  ['posto-centro', 'POSTO IPÊ', 'gasolina · álcool · café', '#f2c400', '#5a2a82', '#ffffff', 0, 'f'],
  ['posto-vila', 'POSTO ACÁCIA', 'aditivada de verdade', '#0f7a3e', '#fff3b0', '#ffd400', 0, 'f'],
  ['posto-orla', 'POSTO MARESIA', 'lava-rápido · conveniência', '#0c7fb4', '#ffffff', '#ff7a2a', 0, 'f'],
  ['posto-serra', 'POSTO DO CORVO', 'último antes da serra', '#1c1a22', '#ff5a3a', '#d8d2c4', 0, 'f'],
  ['posto-porto', 'POSTO GUINDASTE', 'diesel · arla · prosa', '#e8650c', '#121212', '#ffffff', 0, 'f'],
  ['hotel', 'MARESIA PALACE', 'hotel', '#101a30', '#ffd98a', '#ff9d4a', 3, 'n'],
  ['autodromo', 'AUTÓDROMO SANTA RITA', '3.138 metros de coragem', '#b01018', '#ffffff', '#111111', 1, 'x'],
  ['aeroclube', 'AEROCLUBE CAMPO VELHO', 'escola de pouso (às vezes)', '#e9e3cf', '#1c3f6e', '#c8321e', 1, 'p'],
  ['terminal', 'TERMINAL PORTO VELHO', 'cais 1 a 9', '#17324a', '#f2ede2', '#ffb020', 1, 'p'],
  ['vila', 'VILA ESPERANÇA', 'a última que morre', '#2360a0', '#ffffff', '#ffd54a', 4, 'p'],
];
const C = [
  ['mercado', 'MERCADO MUNICIPAL', 'desde 1911', '#e8dcc0', '#7a2416', '#2c5a3a', 3, 'p'],
  ['estacao', 'ESTAÇÃO CENTRAL', 'PORTO RUBRO', '#1f3a34', '#f0e2b8', '#f0e2b8', 3, 'p'],
  ['pousada', 'POUSADA NEBLINA', 'lareira · fondue · vista (às vezes)', '#4a2a16', '#ffe0a0', '#e89a3c', 2, 'n'],
  ['cinema', 'CINE POEIRA', 'sessão dupla todo dia', '#260610', '#ffd23a', '#ff2b4a', 3, 'n'],
  ['karaoke', 'KARAOKÊ DESAFINADO', 'sua voz, nosso problema', '#150622', '#ff7ad0', '#58e0ff', 2, 'n'],
  ['fliper', 'FLIPERAMA FICHA ÚNICA', '', '#04120e', '#6dff9a', '#ffe23a', 1, 'n'],
  ['lamen', 'LÁMEN DO DRAGÃO', 'aberto até o último gole', '#2a0606', '#ff5a3a', '#ffc23a', 0, 'n'],
  ['disco', 'DISCOTECA 33 ROTAÇÕES', '', '#0a0620', '#b07aff', '#39e0ff', 4, 'n'],
];
/** Placas quadradas: [id, figura, fundo, cor] */
const Q = [['q-cruz', 'cruz', '#06180c', '#3dff7a'], ['q-pneu', 'pneu', '#f0c020', '#141414'], ['q-cafe', 'cafe', '#3a1c0c', '#ffdca0'], ['q-peixe', 'peixe', '#082038', '#7ae0ff'],
  ['q-vinil', 'vinil', '#1a0620', '#ff5ad0'], ['q-joy', 'joystick', '#061410', '#7dffb0'], ['q-estac', 'P', '#1450b0', '#ffffff'], ['q-bola8', 'bola8', '#0c4a28', '#ffffff']];
/** Verticais: [id, texto (uma letra por linha), fundo, letra, contorno, néon] */
const V = [['v-hotel', 'HOTEL', '#12060a', '#ff4a3a', '#ffd06a', 1], ['v-bar', 'BAR', '#04141c', '#3ae6ff', '#ff4ad0', 1], ['v-lamen', 'LÁMEN', '#b01410', '#fff0c0', '#ffd040', 0], ['v-sinuca', 'SINUCA', '#06200f', '#7dff8a', '#ffffff', 1],
  ['v-karaoke', 'KARAOKÊ', '#180420', '#ff6ae0', '#7ad8ff', 1], ['v-fliper', 'FLIPER', '#0a0a28', '#ffe63a', '#ff3a6a', 1], ['v-sushi', 'SUSHI', '#f2ead8', '#b81a14', '#151515', 0], ['v-disco', 'DISCO', '#10061e', '#b48aff', '#4affd8', 1],
  ['v-24h', '24H', '#1a0a02', '#ff9a2a', '#ffe08a', 1], ['v-pastel', 'PASTEL', '#e8b010', '#8e120c', '#ffffff', 0], ['v-cine', 'CINEMA', '#200408', '#ffc83a', '#ff3040', 1], ['v-tattoo', 'TATTOO', '#0a0a0c', '#ff3a4a', '#e8e8e8', 1],
  ['v-boliche', 'BOLICHE', '#04102a', '#5ab4ff', '#ffb43a', 1], ['v-drinks', 'DRINKS', '#021a18', '#4affc8', '#ff6ab4', 1], ['v-pizza', 'PIZZA', '#0c5a2a', '#ffffff', '#e8301c', 0], ['v-dvd', 'DVD', '#10204a', '#ffffff', '#ff9a1c', 0]];
/** Outdoors: [id, título, frase, fundo 1, fundo 2, texto, detalhe, figura] */
const O = [['o-refri', 'BORBULHÃO', 'Sabor uva. Cor também.', '#5a1490', '#c43ae0', '#ffffff', '#ffe23a', 'garrafa'], ['o-oleo', 'GIROLUB 20W', 'Seu motor para de reclamar.', '#0c0c10', '#a01810', '#ffffff', '#ffb020', 'lata'],
  ['o-radio', 'RÁDIO GIRO 207,5', 'Volume não é problema. É solução.', '#b0101e', '#ff6a1c', '#ffffff', '#ffe04a', 'ondas'], ['o-celular', 'TIJOLÃO 3000', 'Agora com joguinho da cobra.', '#083a6a', '#2ab4d8', '#ffffff', '#c8ff3a', 'celular'],
  ['o-cafe', 'CAFÉ INSÔNIA', 'Acordado até quarta-feira.', '#2c1408', '#8a4a1c', '#ffe6b8', '#ff7a2a', 'xicara'], ['o-pizza', 'TELE-PIZZA MEIA-NOITE', 'Chega fria, mas chega.', '#0c1a3a', '#c8301c', '#ffffff', '#ffd23a', 'pizza'],
  ['o-gp', 'GP DE SANTA RITA', 'Domingo, 15 h. Leve o chapéu.', '#e8e2d0', '#d01c1c', '#141414', '#141414', 'carro'], ['o-net', 'DISCA-DISCA', '56k de pura emoção.', '#0a6a3a', '#b8e02a', '#ffffff', '#ffffff', 'modem'],
  ['o-seguro', 'SEGUROS DEUSDARÁ', 'Cobrimos quase tudo.', '#e8ecf0', '#6aa0d0', '#10305a', '#e02a2a', 'guarda'], ['o-onibus', 'VIAÇÃO TARTARUGA', 'Devagar também se chega.', '#d8c020', '#1a7a3a', '#10301a', '#ffffff', 'onibus'],
  ['o-pref', 'PREFEITURA DE PORTO RUBRO', 'Obra entregue em breve. Desde 1998.', '#f0f0ea', '#f0f0ea', '#1a3a6a', '#c81c24', 'cone'], ['o-biscoito', 'BISCOITO CASCALHO', 'Crocante demais.', '#c84a10', '#ffc83a', '#ffffff', '#5a1c08', 'biscoito']];
/** Murais (sem luz própria): [id, figura, cores] */
const M = [['m-olho', 'olho', ['#1a2a5a', '#ff5a3a', '#ffd23a', '#38d0c0']], ['m-giro', 'GIRO', ['#202024', '#ff2b6a', '#ffd23a', '#3ad0ff']], ['m-onda', 'onda', ['#0c4a7a', '#2ab0d0', '#f4e8c8', '#ff8a3a']], ['m-rubro', 'RUBRO', ['#b8b0a0', '#c8141c', '#141414', '#ffffff']]];

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const bright = (a, b) => { const p = hex(a), q = hex(b), s = c => Math.max(...c) - Math.min(...c); return s(p) >= s(q) ? p : q; };
/** Todos os anúncios por id. `def` = linha da tabela acima, para o pintor. */
export const SIGNS = {};
const put = (kind, layer, def, px, glow) => { const [x, y, w, h] = px, e = .6; SIGNS[def[0]] = { id: def[0], kind, layer: TEX[layer], sheet: layer, px, def, ratio: w / h, glow, uv: [(x + e) / 512, 1 - (y + h - e) / 512, (x + w - e) / 512, 1 - (y + e) / 512] }; return def[0]; };
const row = (L, layer, cols = 2) => L.map((d, i) => put('h', layer, d, [(i % cols) * 256, (i / cols | 0) * 64, 256, 64], d[7] === 'n' ? bright(d[4], d[5]) : bright(d[3], d[4])));
/** Listas de ids por uso. */
export const SHOP_SIGNS = row(A, 'signs_a');
row(B, 'signs_b'); export const NEON_SIGNS = row(C, 'signs_c', 1).slice(3);
export const ICON_SIGNS = Q.map((d, i) => put('q', 'signs_c', d, [256 + (i % 2) * 128, (i >> 1) * 128, 128, 128], bright(d[2], d[3])));
export const VERT_SIGNS = V.map((d, i) => put('v', 'signs_v', d, [(i % 8) * 64, (i >> 3) * 256, 64, 256], bright(d[3], d[2])));
export const BILLBOARDS = O.map((d, i) => put('o', i < 8 ? 'billboard_a' : 'billboard_b', d, [(i % 2) * 256, ((i % 8) >> 1) * 128, 256, 128], bright(d[3], d[4])));
export const MURALS = M.map((d, i) => put('m', 'billboard_b', d, [(i % 2) * 256, 256 + (i >> 1) * 128, 256, 128], [0, 0, 0]));

// Placas de fundo claro acendem com menos força, senão estouram à noite.
for (const s of Object.values(SIGNS)) { const c = s.def[s.kind === 'h' || s.kind === 'o' ? 3 : 2], l = typeof c === 'string' && c[0] === '#' ? hex(c) : [0, 0, 0], y = (l[0] * .3 + l[1] * .59 + l[2] * .11) / 255; s.gain = y > .45 ? Math.max(.42, 1.1 - y * .72) : 1; }
