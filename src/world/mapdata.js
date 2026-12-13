// Mapa de PORTO RUBRO: metrópole litorânea fictícia. Dados puros (sem DOM/GL).
// Ponto de via: [x, z, h=0, flag] — h = altura ACIMA do terreno-base suavizado (viaduto/ponte); flag 't' = túnel.
// Cruzamentos entre vias no mesmo nível viram junções automaticamente (ver network.js);
// com diferença de altura > 3.5 m viram passagem em desnível.
import { smoothstep, lerp } from '../core/math.js';
import { fbm2, noise2 } from '../core/rng.js';

export const WORLD = { minX: -3200, maxX: 3200, minZ: -2800, maxZ: 2400, seaLevel: 0, cityName: 'Porto Rubro' };

// half: meia-largura da pista; walk: calçada (m, cada lado); lanes: faixas por sentido; vmax: km/h do tráfego; rail: defensa lateral; grade: inclinação máx.; vr: raio vertical mín. (m)
export const ROAD = {
  hwy:    { half: 13,  walk: 0, lanes: 3, vmax: 100, rail: true,  grade: .06, vr: 900, label: 'Via expressa' },
  avenue: { half: 9.5, walk: 4, lanes: 2, vmax: 65,  rail: false, grade: .085, vr: 380, label: 'Avenida' },
  street: { half: 7,   walk: 3, lanes: 1, vmax: 50,  rail: false, grade: .11, vr: 260, label: 'Rua' },
  ramp:   { half: 5.5, walk: 0, lanes: 1, vmax: 55,  rail: true,  grade: .1, vr: 260, label: 'Alça de acesso' },
  mount:  { half: 6,   walk: 0, lanes: 1, vmax: 55,  rail: true,  grade: .13, vr: 160, label: 'Estrada' },
  port:   { half: 8.5, walk: 0, lanes: 1, vmax: 45,  rail: false, grade: .06, vr: 400, label: 'Via portuária' },
  track:  { half: 7.5, walk: 0, lanes: 0, vmax: 0,   rail: true,  grade: .06, vr: 400, label: 'Pista' },
  runway: { half: 22,  walk: 0, lanes: 0, vmax: 0,   rail: false, grade: .01, vr: 4000, label: 'Pista de pouso' },
  dirt:   { half: 5,   walk: 0, lanes: 0, vmax: 0,   rail: false, grade: .17, vr: 110, label: 'Estrada de terra' },
};

// Distritos: ordem importa (primeiro que contém vence). poly em (x,z).
export const DISTRICTS = [
  { id: 'porto',   name: 'Porto Velho',        poly: [[1330, 640], [3200, 640], [3200, 2400], [1330, 2400]] },
  { id: 'morro',   name: 'Morro da Sentinela', poly: [[-1080, 800], [-1010, 720], [-240, 720], [-20, 820], [-20, 1190], [-300, 1280], [-800, 1280], [-1080, 1180]] },
  { id: 'orla',    name: 'Orla Dourada',       poly: [[-3200, 1150], [-1080, 1010], [-20, 900], [1330, 780], [1330, 2400], [-3200, 2400]] },
  { id: 'neon',    name: 'Bairro Néon',        poly: [[-160, -1010], [1120, -1010], [1120, -330], [-160, -330]] },
  { id: 'centro',  name: 'Centro',             poly: [[-960, -880], [1330, -880], [1330, 900], [-960, 900]] },
  { id: 'aero',    name: 'Campo Velho',        poly: [[1330, -1240], [3200, -1240], [3200, 640], [1330, 640]] },
  { id: 'autodromo', name: 'Autódromo de Santa Rita', poly: [[760, -2260], [2050, -2260], [2050, -1240], [760, -1240]] },
  { id: 'vila',    name: 'Vila Esperança',     poly: [[-3200, -980], [-960, -980], [-960, 1010], [-1080, 1010], [-3200, 1150]] },
  { id: 'serra',   name: 'Serra do Corvo',     poly: [[-3200, -2800], [3200, -2800], [3200, -1240], [-3200, -980]] },
];
export function inPoly(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  }
  return c;
}
export const districtAt = (x, z) => DISTRICTS.find(d => inPoly(x, z, d.poly)) || DISTRICTS[DISTRICTS.length - 1];

// ---------- relevo ----------
export const coastZ = x => 1690 + 70 * Math.sin(x / 620 + 0.6) + 45 * Math.sin(x / 260 + 2) + (x > 1400 ? smoothstep(1400, 1700, x) * 210 : 0);
/** Baía que separa Centro/Orla do Porto. >0 dentro d'água (aprox. metros até a margem). */
export const bayDepth = (x, z) => {
  if (z < 560) return -999;
  const c = 1130 + 40 * Math.sin(z / 260), w = 60 + 170 * smoothstep(640, 1150, z) + 60 * smoothstep(1300, 1800, z);
  return w - Math.abs(x - c) - 160 * smoothstep(820, 660, z);
};
const bump = (x, z, cx, cz, rx, rz, h, rot = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot), dx = x - cx, dz = z - cz, u = (dx * c + dz * s) / rx, v = (-dx * s + dz * c) / rz, d = u * u + v * v;
  return d >= 1 ? 0 : h * (1 - d) * (1 - d);
};
/** Altura-base do terreno (antes do recorte pelas vias). */
export function baseHeight(x, z) {
  let h = 5 + 1.6 * fbm2(x / 420, z / 420, 2, 7);
  // Serra do Corvo
  let m = bump(x, z, -1350, -1900, 1350, 900, 250, 0.05) + bump(x, z, -250, -1780, 900, 620, 150, -0.1) + bump(x, z, -2350, -1750, 900, 900, 120);
  m += bump(x, z, 300, -2600, 1300, 420, 60);
  if (m > 0) h += m * (1 + 0.16 * fbm2(x / 260, z / 260, 4, 31));
  // Morro da Sentinela (entre o Centro e a Orla)
  h += bump(x, z, -560, 985, 560, 330, 120) * (1 + 0.1 * noise2(x / 90, z / 90, 5));
  // Colinas da Vila Esperança
  h += bump(x, z, -2050, 120, 950, 780, 46) + bump(x, z, -1500, -420, 600, 420, 18);
  // Colinas a leste
  h += bump(x, z, 3050, -500, 620, 1500, 70) + bump(x, z, 2700, -2300, 900, 700, 90);
  // Mar e baía
  const sea = Math.max(z - coastZ(x), bayDepth(x, z));
  if (sea > -60) h = lerp(h, sea > 0 ? -3 - Math.min(sea, 200) * 0.06 : 2.4, smoothstep(-60, 14, sea));
  return h;
}

// ---------- vias ----------
// leve ondulação para a grade do centro não parecer papel quadriculado
const warp = (x, z) => [x + 34 * Math.sin(z / 310 + 0.5) + 10 * Math.sin(z / 130), z + 30 * Math.sin(x / 360 + 1.1)];
const W = pts => pts.map(([x, z, ...r]) => [...warp(x, z), ...r]);
/** linha reta amostrada (para o warp curvar) */
const line = (x0, z0, x1, z1, step = 90) => {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)), o = [];
  for (let i = 0; i <= n; i++) o.push([lerp(x0, x1, i / n), lerp(z0, z1, i / n)]);
  return o;
};

export const WAYS = [];
const way = (id, name, cls, pts, opt = {}) => WAYS.push({ id, name, cls, pts, ...opt });

// Via Expressa — anel elevado em torno do centro
way('anel', 'Via Expressa', 'hwy', [
  [-1180, -1010, 8], [-760, -1075, 8], [-250, -1080, 8], [300, -1090, 8], [850, -1080, 8], [1240, -1030, 8], [1500, -880, 8], [1600, -600, 8],
  [1610, -250, 8], [1590, 120, 8], [1530, 400, 8], [1380, 560, 9], [1100, 590, 9], [760, 700, 8.5], [420, 760, 8], [40, 735, 8], [-260, 700, 8],
  [-640, 690, 8], [-960, 640, 8], [-1190, 470, 8], [-1290, 180, 8], [-1310, -200, 8], [-1310, -600, 8], [-1270, -880, 8],
], { closed: true });

// Rodovia do Contorno — grande arco externo
way('contorno', 'Rodovia do Contorno', 'hwy', [
  [1240, -1030, 8], [1480, -1130, 6], [1760, -1250, 1], [2080, -1420], [2240, -1750], [2120, -2120], [1760, -2380], [1250, -2450], [700, -2400], [150, -2330], [-400, -2400], [-950, -2480],
  [-1600, -2520], [-2200, -2440], [-2680, -2150], [-2880, -1700], [-2850, -1150], [-2760, -650], [-2860, -150], [-2880, 400], [-2740, 900], [-2560, 1230], [-2420, 1445],
]);
// Túnel da Serra: liga o anel à Rodovia do Contorno por baixo da montanha
way('tunel-serra', 'Túnel da Serra', 'hwy', [
  [-250, -1080, 8], [-285, -1230, 4], [-330, -1380, 0, 't'], [-370, -1600, 0, 't'], [-380, -1850, 0, 't'], [-385, -2060, 0, 't'], [-395, -2200, 0], [-400, -2400],
]);

// Centro: avenidas e ruas
for (const [id, n, c, x, z0, z1] of [
  ['r-barao', 'Rua do Barão', 'street', -700, -250, 620], ['av-republica', 'Avenida da República', 'avenue', -480, -420, 620], ['r-ourives', 'Rua dos Ourives', 'street', -290, -250, 620],
  ['r-imperio', 'Rua do Império', 'street', -100, -250, 110], ['r-aurora', 'Rua Aurora', 'street', 300, -250, 620], ['av-ipe', 'Avenida do Ipê', 'avenue', 520, -860, 620], ['r-cais', 'Rua do Cais', 'street', 730, -250, 620],
]) way(id, n, c, W(line(x, z0, x, z1)));
way('av-central', 'Avenida Central', 'avenue', [...W(line(100, -860, 100, 620)), [215, 800], [225, 990], [165, 1180], [130, 1330], [120, 1490]]);
way('r-imperio-sul', 'Rua do Império Sul', 'street', W(line(-100, 290, -100, 620)));
for (const [id, n, c, z, x0, x1] of [
  ['av-norte', 'Avenida Norte', 'avenue', -250, -1130, 1130], ['r-bolsa', 'Rua da Bolsa', 'street', -70, -700, 730], ['av-matriz', 'Avenida da Matriz', 'avenue', 110, -1130, 1250],
  ['r-correio', 'Rua do Correio', 'street', 290, -700, 730], ['r-mercado', 'Rua do Mercado', 'street', 460, -700, 730], ['av-sul', 'Avenida Sul', 'avenue', 620, -860, 730],
]) way(id, n, c, W(line(x0, z, x1, z)));

// Bairro Néon
way('r-lanterna', 'Rua das Lanternas', 'street', W(line(-90, -400, 960, -400)));
way('r-dragao', 'Rua do Dragão', 'street', W(line(-90, -545, 960, -545)));
way('av-neon', 'Avenida Néon', 'avenue', W(line(-480, -700, 1130, -700)));
way('r-fliper', 'Rua do Fliperama', 'street', W(line(100, -860, 960, -860)));
way('r-sakura', 'Rua Sakura', 'street', W(line(-90, -700, -90, -250)));
way('r-karaoke', 'Rua do Karaokê', 'street', W(line(310, -860, 310, -250)));
way('r-vinil', 'Rua do Vinil', 'street', W(line(740, -860, 740, -250)));
way('r-arcadia', 'Rua Arcádia', 'street', W(line(960, -860, 960, -250)));
way('av-republica-n', 'Avenida da República Norte', 'avenue', [...W([[-480, -420], [-480, -560], [-480, -700]]), [-500, -850], [-560, -960], [-700, -1180]]);

// Leste do centro → Campo Velho
way('av-leste', 'Avenida do Aeroclube', 'avenue', [...W([[1130, -250]]), [1290, -190], [1450, -140], [1700, -120], [1960, -160], [2120, -330], [2140, -640], [2100, -960], [2010, -1180], [1900, -1330, 0]]);
way('av-docas', 'Avenida das Docas', 'avenue', [...W([[1250, 110]]), [1420, 200], [1640, 330], [1800, 520], [1830, 760], [1820, 1000]]);
way('r-fiacao', 'Rua da Fiação', 'street', [[1960, -160], [2010, 60], [1960, 280], [1800, 520]]);
way('r-estacao', 'Rua da Estação', 'street', W([[1130, -700], [1150, -550], [1140, -400], [1130, -250], [1150, -70], [1250, 110]]));

// Porto Velho
way('docas-n', 'Via das Docas Norte', 'port', [[1500, 800], [1830, 760], [2150, 750], [2500, 760]]);
way('docas-m', 'Via dos Contêineres', 'port', [[1500, 1040], [1820, 1000], [2150, 1010], [2520, 1030]]);
way('docas-s', 'Via dos Guindastes', 'port', [[1480, 1330], [1800, 1300], [2150, 1310], [2540, 1330]]);
way('cais-s', 'Cais do Sul', 'port', [[1500, 1660], [1800, 1690], [2150, 1700], [2560, 1690]]);
way('docas-o', 'Via da Balsa', 'port', [[1500, 800], [1490, 1040], [1480, 1330], [1500, 1660]]);
way('docas-c', 'Via do Armazém', 'port', [[1820, 1000], [1800, 1300], [1800, 1690]]);
way('docas-l', 'Via da Refinaria', 'port', [[2150, 750], [2150, 1010], [2150, 1310], [2150, 1700]]);
way('docas-ll', 'Via do Farol', 'port', [[2500, 760], [2560, 880], [2520, 1030], [2540, 1330], [2560, 1690]]);
way('av-refinaria', 'Avenida da Refinaria', 'avenue', [[1800, 520], [2100, 480], [2420, 530], [2500, 760]]);
// Ponte Rubra: Orla → Porto por cima da baía
way('ponte', 'Ponte Rubra', 'hwy', [[560, 1440, 0], [690, 1380, 3], [820, 1290, 13], [960, 1230, 24], [1150, 1190, 30], [1330, 1180, 24], [1400, 1180, 15], [1480, 1180, 7], [1640, 1180, 0], [1810, 1160, 0]]);

// Orla Dourada
way('beira-mar', 'Avenida Beira-Mar', 'avenue', [[-2420, 1445], [-2150, 1535], [-1800, 1545], [-1450, 1505], [-1100, 1495], [-750, 1530], [-400, 1555], [-100, 1535], [120, 1490], [330, 1475], [560, 1440], [760, 1430], [850, 1330], [860, 1120], [840, 940], [812, 780], [762, 685], [741, 618]]);
way('av-palmeiras', 'Avenida das Palmeiras', 'avenue', [[-2560, 1230], [-2300, 1290], [-1950, 1330], [-1600, 1320], [-1250, 1300], [-900, 1340], [-560, 1375], [-250, 1365], [130, 1330], [400, 1270], [640, 1200], [850, 1120]]);
for (const [i, x, n, z0, z1] of [[1, -2150, 'Rua das Conchas', 1300, 1535], [2, -1800, 'Rua do Coral', 1325, 1545], [3, -1450, 'Rua da Maré', 1310, 1505], [4, -1100, 'Rua do Pescador', 1320, 1495], [5, -750, 'Rua da Restinga', 1355, 1530], [6, -400, 'Rua do Surfe', 1370, 1555], [7, -120, 'Rua do Mirante', 1355, 1537]])
  way('orla-' + i, n, 'street', [[x - 10, z0], [x, 1440], [x, z1]]);
way('orla-n', 'Rua do Farolete', 'street', [[225, 990], [420, 960], [640, 960], [840, 940]]);
way('orla-c', 'Rua da Enseada', 'street', [[420, 960], [430, 1120], [400, 1270], [330, 1475]]);
// Túnel da Sentinela: Centro → Orla por baixo do morro; e a subida do morro
way('tunel-morro', 'Túnel da Sentinela', 'avenue', [...W([[-480, 620]]), [-478, 720], [-480, 800, 0, 't'], [-490, 950, 0, 't'], [-510, 1120, 0, 't'], [-535, 1250], [-560, 1375]]);
way('estrada-morro', 'Estrada da Sentinela', 'mount', [[-900, 1340], [-960, 1240], [-940, 1110], [-860, 1010], [-745, 1005], [-690, 1080], [-600, 1125], [-500, 1105], [-400, 1060], [-330, 980], [-360, 890], [-460, 850], [-580, 860], [-690, 880], [-800, 850], [-880, 770], [-870, 690], [-850, 590]]);

// Vila Esperança
way('av-vila', 'Avenida Esperança', 'avenue', [...W([[-1130, 110]]), [-1290, 130], [-1480, 190], [-1700, 180], [-1920, 90], [-2150, 30], [-2400, 60], [-2640, 170], [-2880, 400]]);
way('av-pinheiros', 'Avenida dos Pinheiros', 'avenue', [...W([[-1130, -250]]), [-1300, -330], [-1500, -430], [-1760, -480], [-2050, -440], [-2300, -480], [-2550, -600], [-2760, -650]]);
way('av-acacias', 'Avenida das Acácias', 'avenue', [[-1480, 190], [-1500, 400], [-1560, 620], [-1640, 850], [-1620, 1080], [-1600, 1320]]);
way('vila-1', 'Rua das Hortênsias', 'street', [[-1500, -430], [-1560, -220], [-1600, -20], [-1700, 180], [-1760, 390], [-1800, 600], [-1850, 830], [-1900, 1080], [-1950, 1330]]);
way('vila-2', 'Rua dos Jasmins', 'street', [[-1760, -480], [-1820, -280], [-1900, -90], [-1920, 90], [-2010, 300], [-2060, 520], [-2070, 760], [-2180, 1000], [-2300, 1290]]);
way('vila-3', 'Rua das Camélias', 'street', [[-2050, -440], [-2130, -220], [-2150, 30], [-2280, 280], [-2340, 540], [-2400, 800], [-2740, 900]]);
way('vila-4', 'Rua do Coreto', 'street', [[-1500, 400], [-1760, 390], [-2010, 300], [-2280, 280], [-2540, 340], [-2880, 400]]);
way('vila-5', 'Rua da Olaria', 'street', [[-1560, 620], [-1800, 600], [-2060, 520], [-2340, 540]]);
way('vila-6', 'Rua do Campinho', 'street', [[-1640, 850], [-1850, 830], [-2070, 760], [-2400, 800]]);
way('vila-7', 'Rua dos Canários', 'street', [[-1560, -220], [-1820, -280], [-2130, -220], [-2400, -240], [-2400, 60]]);
way('vila-8', 'Rua do Açude', 'street', [[-2300, -480], [-2400, -240]]);
way('vila-s', 'Rua da Ladeira', 'street', [...W([[-860, 620]]), [-1010, 660], [-1200, 760], [-1380, 840], [-1640, 850]]);

// Serra do Corvo
way('serra-o', 'Estrada da Serra', 'mount', [
  [-1500, -430], [-1620, -640], [-1700, -860], [-1850, -1010], [-2060, -1080], [-2230, -1200], [-2200, -1370], [-2030, -1410], [-1850, -1330], [-1660, -1260], [-1480, -1290], [-1440, -1400], [-1550, -1490], [-1740, -1520],
  [-1900, -1590], [-1930, -1710], [-1810, -1790], [-1640, -1750], [-1480, -1690], [-1330, -1700], [-1230, -1790], [-1290, -1890], [-1400, -1930],
]);
way('mirante', 'Mirante do Corvo', 'mount', [[-1400, -1930], [-1330, -2010], [-1200, -2010], [-1120, -1930], [-1090, -1820], [-1000, -1740], [-870, -1720], [-780, -1640], [-800, -1530], [-900, -1470], [-1020, -1440], [-1090, -1350], [-1030, -1270], [-900, -1250], [-780, -1260], [-700, -1180]]);
way('serra-n', 'Descida do Corvo', 'mount', [[-1400, -1930], [-1540, -1990], [-1700, -2000], [-1840, -2050], [-1860, -2160], [-1740, -2210], [-1560, -2190], [-1400, -2200], [-1300, -2270], [-1340, -2370], [-1480, -2440], [-1600, -2520]]);
way('serra-l', 'Estrada do Vale', 'mount', [[-700, -1180], [-560, -1270], [-480, -1390], [-330, -1470], [-160, -1430], [-40, -1330], [110, -1290], [230, -1370], [200, -1500], [90, -1590], [60, -1710], [170, -1800], [330, -1790], [460, -1710], [560, -1590], [700, -1490], [860, -1420]]);
way('serra-represa', 'Estrada da Represa', 'mount', [[330, -1790], [420, -1920], [400, -2060], [280, -2160], [220, -2250], [150, -2330]]);
way('serra-terra', 'Trilha do Garimpo', 'dirt', [[-2230, -1200], [-2400, -1300], [-2480, -1480], [-2420, -1680], [-2300, -1850], [-2200, -2020], [-2250, -2230], [-2200, -2440]]);

// Autódromo de Santa Rita (circuito fechado) + acesso
way('autodromo', 'Autódromo de Santa Rita', 'track', [
  [950, -1620], [950, -1800], [960, -2000], [1030, -2130], [1170, -2170], [1280, -2090], [1290, -1960], [1360, -1860], [1490, -1850], [1580, -1940], [1660, -2060], [1800, -2080], [1900, -1980], [1890, -1840], [1780, -1740], [1620, -1690], [1480, -1640], [1430, -1540], [1330, -1470], [1190, -1480], [1080, -1440], [980, -1480],
], { closed: true });
way('acesso-autodromo', 'Acesso do Autódromo', 'avenue', [[620, -1190, 0], [760, -1300], [860, -1420], [950, -1560]]);
way('av-autodromo', 'Avenida do Autódromo', 'avenue', [...W([[520, -860]]), [500, -980], [530, -1100], [620, -1190]]);
// Campo Velho: pista de pouso abandonada (arrancadas)
way('pista-pouso', 'Pista do Aeroclube', 'runway', [[2420, -1130], [2430, -700], [2440, -200], [2450, 280]]);
way('taxi-n', 'Taxiway Norte', 'port', [[2100, -960], [2260, -1010], [2422, -1040]]);
way('taxi-s', 'Taxiway Sul', 'port', [[2010, 60], [2200, 130], [2447, 150]]);
way('taxi-f', 'Saída da Refinaria', 'port', [[2449, 270], [2440, 400], [2420, 530]]);

// Alças de acesso ao anel (h: 8 → 0)
const ramp = (id, pts) => way(id, 'Alça da Via Expressa', 'ramp', pts);
ramp('alca-no', [[-960, -1046, 8], [-840, -1000, 6.5], [-700, -930, 2.5], [-560, -900, 0], [-510, -870, 0]]);
ramp('alca-ne', [[1080, -1060, 8], [1000, -1005, 6], [948, -940, 2.5], [931, -878, 0]]);
ramp('alca-l', [[1600, -520, 8], [1560, -400, 6], [1540, -270, 2.5], [1530, -132, 0]]);
ramp('alca-l2', [[1600, 20, 8], [1545, 110, 6], [1500, 180, 2.5], [1480, 235, 0]]);
ramp('alca-s', [[620, 728, 8], [535, 712, 6], [460, 672, 2.5], [415, 632, 0]]);
ramp('alca-so', [[-500, 692, 8], [-600, 735, 6], [-720, 715, 2.5], [-868, 680, 0]]);
ramp('alca-o', [[-1235, 380, 8], [-1318, 335, 6], [-1368, 255, 2.5], [-1385, 160, 0]]);
ramp('alca-o2', [[-1311, -590, 8], [-1352, -520, 6], [-1388, -450, 2.5], [-1405, -384, 0]]);
ramp('alca-n2', [[250, -1089, 8], [340, -1030, 6], [400, -960, 2.5], [430, -835, 0]]);

// Pontos de interesse (ancorados ao nó/via mais próximo em tempo de execução)
export const POIS = [
  { id: 'garagem', kind: 'garage', name: 'Garagem do Tonho', x: -640, z: 200 },
  { id: 'loja-centro', kind: 'dealer', name: 'Rubro Motors', x: 420, z: 130 },
  { id: 'loja-orla', kind: 'dealer', name: 'Exóticos da Orla', x: -950, z: 1500 },
  { id: 'oficina-neon', kind: 'shop', name: 'Néon Performance', x: 600, z: -560 },
  { id: 'oficina-vila', kind: 'shop', name: 'Preparações Esperança', x: -1800, z: 170 },
  { id: 'oficina-porto', kind: 'shop', name: 'Galpão 13', x: 2130, z: 1150 },
  { id: 'posto-centro', kind: 'gas', name: 'Posto Ipê', x: 540, z: 300 },
  { id: 'posto-vila', kind: 'gas', name: 'Posto Acácia', x: -1580, z: 700 },
  { id: 'posto-orla', kind: 'gas', name: 'Posto Maresia', x: 300, z: 1350 },
  { id: 'posto-serra', kind: 'gas', name: 'Posto do Corvo', x: -690, z: -1150 },
  { id: 'posto-porto', kind: 'gas', name: 'Posto Guindaste', x: 1840, z: 1180 },
];
