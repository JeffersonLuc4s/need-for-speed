// Dificuldade, preparação de rivais e estimativa de tempo de rota (base das metas automáticas). Puro JS.
import { clamp, lerp } from '../core/math.js';
import { RNG } from '../core/rng.js';
import { UPGRADES, CAR_BY_ID, defaultCustom } from '../cars/catalog.js';
import { buildSpec, Vehicle } from '../physics/vehicle.js';
import { racingLine, speedProfile } from '../ai/racingline.js';

/**
 * Multiplicadores por dificuldade. Os rivais usam a mesma física do jogador em todas: muda a perícia (skill),
 * a elasticidade (rubber, entregue à IA) e a folga das metas. time/score multiplicam metas de tempo e de pontos.
 */
export const DIFFICULTY = {
  facil: { id: 'facil', skill: -.14, rubber: .7, time: 1.12, score: .8, window: 1.4, heat: -.5 },
  normal: { id: 'normal', skill: -.03, rubber: .45, time: 1, score: 1, window: 1, heat: 0 },
  dificil: { id: 'dificil', skill: .08, rubber: .15, time: .94, score: 1.15, window: .75, heat: .4 },
};

/** Preparação de rival a partir de um nível 0..4 que pode ser decimal: 2.5 = metade das peças no nível 3. */
export function upgradesFor(level = 0) {
  const base = Math.floor(level), up = Math.round((level - base) * UPGRADES.length), o = {};
  UPGRADES.forEach((u, i) => { o[u.id] = clamp(base + (i < up ? 1 : 0), 0, 4); }); return o;
}

const PAINTS = ['#c8202c', '#1d58c4', '#e0b23a', '#f2f3f0', '#16181d', '#5b2a86', '#0d7a52', '#d8541c', '#8f959e', '#1aa3b8', '#e86a12', '#7a1030', '#c8d400', '#2b3a55'];
const NEONS = ['#00e0ff', '#ff2bd0', '#7cff3a', '#ff5a1f', '#8a5bff', null, null];
/** Visual determinístico para rivais sem `custom` próprio. Peças ficam em índices baixos, que toda lista de opções tem. */
export function rivalCustom(carId, name, upg = 0) {
  const r = new RNG(`${carId}:${name}`), c = defaultCustom(carId), n = Math.min(2, Math.ceil(upg / 1.6));
  c.paint = { type: r.pick(['metalica', 'metalica', 'solida', 'perolada', 'fosca']), color: r.pick(PAINTS), color2: r.pick(PAINTS) };
  for (const k of ['rims', 'bumperF', 'bumperR', 'skirts', 'spoiler', 'hood', 'exhaust']) c[k] = r.int(0, n);
  c.rideHeight = r.int(0, n); c.rimSize = r.int(0, n); if (upg > 1) c.neon = r.pick(NEONS);
  if (upg > .5 && r.chance(.6)) c.vinyl = { id: r.int(1, 3), color1: r.pick(PAINTS), color2: r.pick(PAINTS) };
  c.plate = `${name.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase().padEnd(4, 'X')}-${r.int(10, 99)}`; return c;
}

export const specOf = (ref) => buildSpec(CAR_BY_ID[ref.carId] ? ref.carId : 'pardal', ref.upgrades || upgradesFor(ref.upg || 0));

const G = 9.81, latOf = Vehicle.prototype.latLimit;
/**
 * Tempo de uma passada pela rota com um carro, por perfil quase-estático (curva, frenagem, potência e arrasto).
 * use: fração da aderência aproveitada (0.80 = motorista mediano). → { time, v: Float32Array (m/s por amostra), t: Float32Array (s acumulados) }
 */
export function estimateRoute(route, spec, { world, use = .8, wet = 0, rolling = route.closed } = {}) {
  const line = racingLine(route, world), n = line.n, S = spec, probe = { spec: S, speed: 0 }, lat = v => latOf.call(probe, v, wet) * use, drag = S.dragK / S.mass, pw = S.power * 1000 * .86 / S.mass;
  const v = speedProfile(line, { lat, brake: S.brake * use, drag, top: S.vTop, loose: S.temper.loose }), t = new Float32Array(n), launch = lat(8) * (S.drive === 'AWD' ? .95 : .62); let total = 0;
  let cur = rolling ? v[0] : 2; // carro parado na largada; em circuito, volta lançada
  for (let pass = rolling ? 0 : 1; pass < 2; pass++) for (let i = 0, acc = 0; i < n; i++) {
    const j = route.wrapI(i + 1), a = Math.min(pw / Math.max(4, cur), launch) - drag * cur * cur - line.grade[i] * G, nx = Math.sqrt(Math.max(4, cur * cur + 2 * a * line.ds[i]));
    v[i] = Math.min(v[i], cur); t[i] = acc; acc += line.ds[i] / Math.max(2, v[i]); cur = Math.min(nx, v[j]); if (i === n - 1) total = acc;
  }
  return { time: total, v, t };
}
/** Tempo estimado entre duas distâncias da rota (m, s0 < s1), em rota aberta ou dentro da mesma volta. */
export const timeBetween = (est, route, s0, s1) => { const f = s => { const k = clamp(s / route.step, 0, route.n - 1), i = Math.min(route.n - 2, k | 0); return lerp(est.t[i], est.t[i + 1], k - i); }; return f(s1) - f(s0); };

/** Arredonda metas para números que se leem de relance. */
export const niceScore = v => { const p = 10 ** Math.max(1, Math.floor(Math.log10(Math.max(10, v))) - 1); return Math.round(v / p) * p; };
export const medalOf = (value, medals, lower = false) => { let m = 0; if (medals) for (let k = 0; k < 3; k++) if (lower ? value <= medals[k] : value >= medals[k]) m = k + 1; return m; };

export const fmtTime = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2).replace('.', ',')}`; };
export const fmtInt = v => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '.');
