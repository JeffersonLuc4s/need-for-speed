// Catálogo de veículos (dados). Geometria em src/cars/models; física lê `phys`; loja lê price/tier/unlock.
// phys: mass kg, power kW no pico, torque Nm no pico, idle/redline/limiter rpm, gears (relações), final, drive FWD|RWD|AWD,
//       cd·A (m²), wheelbase/track m, cgH m, frontBias (peso na dianteira), grip (coef. base), brake (m/s²), steer (graus máx.), nitro (força extra kN)
// engine: perfil sonoro { cyl, layout, turbo 0..1, rough 0..1, pitch, whine }
const car = (id, brand, name, tier, price, desc, phys, engine, extra = {}) => ({ id, brand, name, fullName: `${brand} ${name}`, tier, price, desc, phys, engine, role: 'player', ...extra });

const list = [
  car('pardal', 'Gávea', 'Pardal 1.6', 1, 12000, 'O quadradinho que todo mundo aprendeu a dirigir. Leve, honesto e cheio de peça barata.',
    { mass: 960, power: 84, torque: 145, idle: 850, redline: 6600, limiter: 6900, gears: [3.45, 1.95, 1.29, .97, .78], final: 4.1, drive: 'FWD', cda: .66, wheelbase: 2.36, track: 1.36, cgH: .5, frontBias: .62, grip: 1.0, brake: 9.5, steer: 36, nitro: 2.6 }, { cyl: 4, layout: 'I', turbo: 0, rough: .45, pitch: 1 }),
  car('caicara', 'Monteiro', 'Caiçara', 1, 14500, 'Sedãzinho de tração traseira dos anos 80. Sai de lado só de olhar feio.',
    { mass: 930, power: 88, torque: 152, idle: 800, redline: 6300, limiter: 6600, gears: [3.6, 2.05, 1.38, 1, .82], final: 4.0, drive: 'RWD', cda: .7, wheelbase: 2.39, track: 1.31, cgH: .5, frontBias: .54, grip: .97, brake: 9.2, steer: 38, nitro: 2.6 }, { cyl: 4, layout: 'I', turbo: 0, rough: .6, pitch: .92 }),
  car('civitas', 'Hanko', 'Civitas VTi', 1, 21000, 'Hatch japonês que grita até nove mil giros e ainda pede mais uma marcha.',
    { mass: 1030, power: 119, torque: 155, idle: 900, redline: 8200, limiter: 8600, gears: [3.4, 2.1, 1.48, 1.14, .9], final: 4.4, drive: 'FWD', cda: .62, wheelbase: 2.57, track: 1.47, cgH: .46, frontBias: .61, grip: 1.05, brake: 10, steer: 35, nitro: 2.9 }, { cyl: 4, layout: 'I', turbo: 0, rough: .25, pitch: 1.18 }),
  car('imperador', 'Monteiro', 'Imperador SS', 2, 34000, 'Seis canecos em linha, capô sem fim e ronco de domingo. Clássico nacional.',
    { mass: 1180, power: 160, torque: 330, idle: 700, redline: 5600, limiter: 5900, gears: [3.07, 2.02, 1.39, 1], final: 3.4, drive: 'RWD', cda: .78, wheelbase: 2.67, track: 1.41, cgH: .52, frontBias: .56, grip: 1.0, brake: 9.5, steer: 35, nitro: 3.4 }, { cyl: 6, layout: 'I', turbo: 0, rough: .75, pitch: .78 }),
  car('corisco', 'Gávea', 'Corisco GTI', 2, 38000, 'Turbo, câmbio curto e um chassi que cola na guia. Veneno de rua estreita.',
    { mass: 1290, power: 169, torque: 350, idle: 850, redline: 6500, limiter: 6800, gears: [3.36, 2.09, 1.47, 1.1, .87, .72], final: 3.9, drive: 'FWD', cda: .68, wheelbase: 2.58, track: 1.53, cgH: .48, frontBias: .61, grip: 1.09, brake: 10.4, steer: 35, nitro: 3.2 }, { cyl: 4, layout: 'I', turbo: .6, rough: .3, pitch: 1 }),
  car('kaze', 'Hanko', 'Kaze S', 2, 42000, 'Cupê de tração traseira, entre-eixos na medida. Nasceu para derrapar na serra.',
    { mass: 1220, power: 172, torque: 290, idle: 900, redline: 7200, limiter: 7500, gears: [3.32, 1.9, 1.31, 1, .76], final: 4.08, drive: 'RWD', cda: .63, wheelbase: 2.52, track: 1.5, cgH: .46, frontBias: .54, grip: 1.05, brake: 10.2, steer: 42, nitro: 3.2 }, { cyl: 4, layout: 'I', turbo: .7, rough: .3, pitch: 1.05 }),
  car('kaminari', 'Kaminari', 'WRZ Rali', 3, 64000, 'Sedã integral com alma de rali. Chuva, terra, calçada: tanto faz.',
    { mass: 1390, power: 224, torque: 420, idle: 800, redline: 7200, limiter: 7500, gears: [3.45, 2.1, 1.5, 1.15, .92, .74], final: 3.9, drive: 'AWD', cda: .72, wheelbase: 2.54, track: 1.51, cgH: .49, frontBias: .58, grip: 1.12, brake: 10.8, steer: 36, nitro: 3.8 }, { cyl: 4, layout: 'B', turbo: .85, rough: .6, pitch: .88 }),
  car('bandeirante', 'Monteiro', 'Bandeirante V8', 3, 69000, 'Cinco litros de falta de educação. Em linha reta, pede licença para ninguém.',
    { mass: 1630, power: 313, torque: 540, idle: 700, redline: 6600, limiter: 6900, gears: [3.2, 2.1, 1.5, 1.12, .86, .68], final: 3.4, drive: 'RWD', cda: .78, wheelbase: 2.72, track: 1.58, cgH: .5, frontBias: .55, grip: 1.06, brake: 10.5, steer: 36, nitro: 4.2 }, { cyl: 8, layout: 'V', turbo: 0, rough: .8, pitch: .72 }),
  car('ryu', 'Hanko', 'Ryu RZ', 3, 78000, 'Lenda biturbo dos anos 90. O bloco aguenta o que você tiver coragem de mandar.',
    { mass: 1480, power: 261, torque: 480, idle: 750, redline: 7000, limiter: 7300, gears: [3.4, 2.02, 1.4, 1.08, .86, .7], final: 3.5, drive: 'RWD', cda: .65, wheelbase: 2.55, track: 1.53, cgH: .46, frontBias: .53, grip: 1.11, brake: 11, steer: 37, nitro: 4.2 }, { cyl: 6, layout: 'I', turbo: .9, rough: .35, pitch: .95 }),
  car('adler', 'Adler', 'C4 Sport', 4, 118000, 'Cupê alemão de precisão cirúrgica. Freia tarde, gira cedo e não perdoa erro alheio.',
    { mass: 1520, power: 331, torque: 540, idle: 800, redline: 7600, limiter: 7900, gears: [4.0, 2.4, 1.6, 1.2, 1, .84], final: 3.2, drive: 'RWD', cda: .67, wheelbase: 2.81, track: 1.59, cgH: .46, frontBias: .51, grip: 1.18, brake: 11.8, steer: 36, nitro: 4.5 }, { cyl: 6, layout: 'I', turbo: .5, rough: .3, pitch: 1.02 }),
  car('kitsune', 'Kaminari', 'Kitsune R', 4, 135000, 'Tração integral, dois turbos e um computador que entende de curva melhor que você.',
    { mass: 1580, power: 368, torque: 610, idle: 800, redline: 7200, limiter: 7500, gears: [3.8, 2.3, 1.6, 1.2, .95, .78], final: 3.5, drive: 'AWD', cda: .68, wheelbase: 2.67, track: 1.56, cgH: .47, frontBias: .55, grip: 1.2, brake: 11.8, steer: 35, nitro: 4.8 }, { cyl: 6, layout: 'I', turbo: 1, rough: .35, pitch: .97 }),
  car('falke', 'Falke', '93 Turbo', 4, 152000, 'Motor pendurado atrás, turbo com atraso e reputação de fazer viúvas. Uma joia.',
    { mass: 1440, power: 375, torque: 640, idle: 850, redline: 7000, limiter: 7300, gears: [3.6, 2.1, 1.48, 1.14, .92, .75], final: 3.4, drive: 'RWD', cda: .63, wheelbase: 2.35, track: 1.54, cgH: .45, frontBias: .4, grip: 1.21, brake: 12.2, steer: 36, nitro: 4.8 }, { cyl: 6, layout: 'B', turbo: .9, rough: .5, pitch: 1.04 }),
  car('fulmine', 'Viterbo', 'Fulmine', 5, 310000, 'Uma cunha italiana com doze cilindros nas suas costas. Discrição não vem de série.',
    { mass: 1560, power: 471, torque: 690, idle: 900, redline: 8400, limiter: 8700, gears: [3.1, 2.1, 1.55, 1.22, 1, .84], final: 3.5, drive: 'AWD', cda: .66, wheelbase: 2.67, track: 1.67, cgH: .41, frontBias: .43, grip: 1.3, brake: 13, steer: 34, nitro: 5.4 }, { cyl: 12, layout: 'V', turbo: 0, rough: .3, pitch: 1.12 }),
  car('aurelia', 'Viterbo', 'Aurélia GT', 5, 345000, 'A mais bonita da cidade, e ela sabe disso. V8 central que canta a nove mil giros.',
    { mass: 1420, power: 456, torque: 620, idle: 900, redline: 8800, limiter: 9100, gears: [3.08, 2.18, 1.63, 1.29, 1.03, .84], final: 3.7, drive: 'RWD', cda: .62, wheelbase: 2.65, track: 1.66, cgH: .41, frontBias: .42, grip: 1.32, brake: 13.2, steer: 35, nitro: 5.4 }, { cyl: 8, layout: 'V', turbo: 0, rough: .2, pitch: 1.22 }),
  car('arauto', 'Arauto', 'Zero', 5, 520000, 'Protótipo brasileiro que nunca deveria ter saído do galpão. Só existem três.',
    { mass: 1290, power: 566, torque: 820, idle: 900, redline: 8200, limiter: 8500, gears: [3.0, 2.12, 1.6, 1.28, 1.05, .88, .74], final: 3.5, drive: 'RWD', cda: .6, wheelbase: 2.7, track: 1.7, cgH: .38, frontBias: .42, grip: 1.4, brake: 14, steer: 34, nitro: 6 }, { cyl: 8, layout: 'V', turbo: .8, rough: .35, pitch: 1.08 }),
  car('fantasma', 'Monteiro', 'Fantasma', 5, 0, 'O Imperador preto que ninguém viu duas vezes. Agora é seu.',
    { mass: 1240, power: 590, torque: 980, idle: 800, redline: 7200, limiter: 7500, gears: [2.9, 1.95, 1.45, 1.14, .92, .76], final: 3.2, drive: 'RWD', cda: .68, wheelbase: 2.67, track: 1.56, cgH: .44, frontBias: .52, grip: 1.36, brake: 13.4, steer: 37, nitro: 6 }, { cyl: 8, layout: 'V', turbo: .9, rough: .9, pitch: .74 }, { special: true, base: 'imperador' }),
];

const npc = (id, name, role, phys, engine, extra) => ({ id, brand: '', name, fullName: name, tier: 0, price: 0, desc: '', role, phys: { idle: 800, redline: 6200, limiter: 6500, gears: [3.4, 2, 1.4, 1.05, .82], final: 3.7, drive: 'FWD', cda: .75, wheelbase: 2.6, track: 1.5, cgH: .52, frontBias: .58, grip: 1, brake: 9.5, steer: 36, nitro: 0, ...phys }, engine: { cyl: 4, layout: 'I', turbo: 0, rough: .4, pitch: .95, ...engine }, ...extra });
list.push(
  npc('pm_sedan', 'Viatura PR-11', 'police', { mass: 1500, power: 190, torque: 360, drive: 'RWD', grip: 1.1, brake: 11 }, { cyl: 6 }),
  npc('pm_coupe', 'Interceptador PR-40', 'police', { mass: 1500, power: 360, torque: 580, drive: 'AWD', grip: 1.2, brake: 12, cda: .68 }, { cyl: 8, layout: 'V', rough: .6, pitch: .8 }),
  npc('pm_suv', 'Blindado Rinoceronte', 'police', { mass: 2600, power: 340, torque: 780, drive: 'AWD', grip: 1.1, brake: 10.5, cda: 1.0, wheelbase: 2.95, track: 1.68, cgH: .66 }, { cyl: 8, layout: 'V', rough: .7, pitch: .66 }),
  npc('t_hatch', 'Hatch popular', 'traffic', { mass: 1020, power: 60, torque: 110 }, {}),
  npc('t_sedan', 'Sedã', 'traffic', { mass: 1200, power: 85, torque: 160 }, {}),
  npc('t_taxi', 'Táxi', 'traffic', { mass: 1220, power: 85, torque: 160 }, {}),
  npc('t_suv', 'Utilitário', 'traffic', { mass: 1650, power: 110, torque: 240, cda: .95, cgH: .65 }, {}),
  npc('t_pickup', 'Picape', 'traffic', { mass: 1550, power: 100, torque: 230, cda: .95, wheelbase: 3.0, cgH: .6 }, {}),
  npc('t_van', 'Furgão', 'traffic', { mass: 1900, power: 85, torque: 250, cda: 1.3, wheelbase: 3.1, cgH: .8 }, { rough: .7, pitch: .7 }),
  npc('t_bus', 'Ônibus urbano', 'traffic', { mass: 11000, power: 190, torque: 900, cda: 4.5, wheelbase: 5.9, track: 2.1, cgH: 1.1 }, { cyl: 6, rough: .9, pitch: .45 }),
  npc('t_truck', 'Caminhão baú', 'traffic', { mass: 9000, power: 180, torque: 900, cda: 4.8, wheelbase: 4.8, track: 2.0, cgH: 1.2 }, { cyl: 6, rough: .95, pitch: .42 }),
);

export const CARS = list;
export const CAR_BY_ID = Object.fromEntries(list.map(c => [c.id, c]));
export const PLAYER_CARS = list.filter(c => c.role === 'player');

// ---------- preparação ----------
// Níveis 0 (original) a 4 (elite). Preço do nível n = base do carro × frac × [—, 1, 2.1, 3.8, 6.5][n], arredondado a 50.
export const UPGRADES = [
  { id: 'motor',       name: 'Motor',        frac: .065, desc: 'Comando, cabeçote e injeção.',     affects: ['power'] },
  { id: 'turbo',       name: 'Turbo',        frac: .07,  desc: 'Mais pressão, mais força no meio do giro.', affects: ['power', 'torque'] },
  { id: 'transmissao', name: 'Transmissão',  frac: .05,  desc: 'Trocas rápidas e relações mais longas.', affects: ['shift', 'top'] },
  { id: 'suspensao',   name: 'Suspensão',    frac: .045, desc: 'Menos rolagem, mais estabilidade.', affects: ['grip', 'steer'] },
  { id: 'pneus',       name: 'Pneus',        frac: .05,  desc: 'Composto mais macio e mais largo.', affects: ['grip'] },
  { id: 'freios',      name: 'Freios',       frac: .035, desc: 'Discos e pinças maiores.',          affects: ['brake'] },
  { id: 'peso',        name: 'Redução de peso', frac: .055, desc: 'Menos banco, mais fibra.',       affects: ['mass'] },
  { id: 'nitro',       name: 'Nitro',        frac: .04,  desc: 'Cilindro maior e recarga mais rápida.', affects: ['nitro'] },
];
export const UPGRADE_MULT = [0, 1, 2.1, 3.8, 6.5];
export const upgradePrice = (car, upId, level) => Math.round(Math.max(car.price, 12000) * UPGRADES.find(u => u.id === upId).frac * UPGRADE_MULT[level] / 50) * 50;
export const stockUpgrades = () => Object.fromEntries(UPGRADES.map(u => [u.id, 0]));

// ---------- visual ----------
/** Personalização padrão. Ids de peças são inteiros 0..N (0 = original); ver PART_OPTIONS em src/cars/parts.js */
export const defaultCustom = (carId) => ({
  paint: { type: 'metalica', color: DEFAULT_COLORS[carId] || '#b8bcc4', color2: '#101216' }, // type: solida|metalica|perolada|fosca|cromada
  rims: 0, rimColor: '#c9ccd2', rimSize: 0, // rimSize 0..3
  bumperF: 0, bumperR: 0, skirts: 0, spoiler: 0, hood: 0, roof: 0, exhaust: 0, mirrors: 0,
  rideHeight: 0, // 0 original … 3 rebaixado
  vinyl: { id: 0, color1: '#ffffff', color2: '#d4202a' }, tint: .35, neon: null /* '#00e0ff' | null */, headlight: '#fff4dc', plate: 'GIRO-13', number: null,
});
export const DEFAULT_COLORS = { pardal: '#c8202c', caicara: '#e0b23a', civitas: '#1d58c4', imperador: '#d8541c', corisco: '#d9dde2', kaze: '#f2f3f0', kaminari: '#1743b8', bandeirante: '#a8161e', ryu: '#e86a12', adler: '#3d6fa8', kitsune: '#6a6f78', falke: '#f0c419', fulmine: '#f08a12', aurelia: '#c50f1f', arauto: '#0d7a52', fantasma: '#08090b' };
