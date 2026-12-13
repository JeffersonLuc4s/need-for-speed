// Especificação de física: catálogo + preparação → parâmetros prontos para o integrador, estimativa de desempenho e índice. Puro JS.
import { clamp, clamp01, lerp } from '../core/math.js';
import { CAR_BY_ID, stockUpgrades } from '../cars/catalog.js';

export const G = 9.81;
export const GZ = 14.2; // gravidade do movimento vertical: voos mais curtos e carro mais preso ao chão nas lombadas
const RPM = Math.PI / 30;
const CURVE_N = 64;

// Temperamento por tração; cada carro ajusta o que o distingue.
// front/rear: aderência relativa dos eixos. slide: aderência da traseira já solta. angle: ângulo de deriva sustentável (graus).
// tail: quanto a potência solta a traseira (0..1). lift: traseira leve ao aliviar/frear em curva. inertia: momento de guinada relativo.
// rack: velocidade da direção. loose: imunidade a chuva/terra (0..1). lag: atraso do turbo (s). roll/dive: rolagem e mergulho da carroceria.
const TEMPER = {
  FWD: { front: 1, rear: 1.09, slide: .86, angle: 27, tail: 0, lift: .35, inertia: 1, rack: 1, loose: .05, lag: .3, roll: 1, dive: 1, down: .1 },
  RWD: { front: 1.01, rear: 1.08, slide: .88, angle: 40, tail: .55, lift: .3, inertia: 1, rack: 1, loose: 0, lag: .3, roll: 1, dive: 1, down: .12 },
  AWD: { front: 1, rear: 1.09, slide: .9, angle: 33, tail: .22, lift: .2, inertia: 1, rack: 1, loose: .35, lag: .34, roll: 1, dive: 1, down: .15 },
};
const CAR_TEMPER = {
  pardal: { rear: 1.12, lift: .2, rack: .95, roll: 1.25, dive: 1.2 },
  caicara: { rear: 1.04, tail: .85, slide: .9, angle: 43, roll: 1.35, dive: 1.25, inertia: .92 },
  civitas: { front: 1.02, lift: .45, rack: 1.1, roll: .95 },
  imperador: { tail: .7, rack: .88, roll: 1.4, dive: 1.35, inertia: 1.1, slide: .86 },
  corisco: { front: 1.05, rear: 1.11, rack: 1.1, roll: .85, lift: .4 },
  kaze: { rear: 1.05, tail: .8, slide: .93, angle: 45, rack: 1.12, inertia: .92, roll: .95 },
  kaminari: { loose: .72, rear: 1.11, angle: 36, tail: .3, roll: .95 },
  bandeirante: { tail: 1, rack: .86, roll: 1.25, dive: 1.45, inertia: 1.14, slide: .84, lift: .25 },
  ryu: { tail: .62, lag: .55 },
  adler: { rear: 1.1, tail: .42, rack: 1.12, roll: .78, dive: .85, lift: .35 },
  kitsune: { front: 1.04, rear: 1.12, tail: .2, rack: 1.08, roll: .78, loose: .5, lag: .42 },
  falke: { front: .97, rear: 1.08, lift: 1, inertia: 1.3, lag: .9, tail: .5, slide: .84, rack: 1.08, roll: .8 },
  fulmine: { rack: 1.18, roll: .55, dive: .7, down: .5, tail: .3 },
  aurelia: { rack: 1.24, roll: .52, dive: .65, down: .5, inertia: .9, tail: .45, slide: .88 },
  arauto: { rack: 1.26, roll: .42, dive: .55, down: .9, tail: .45, lag: .34 },
  fantasma: { tail: .75, roll: .7, dive: .95, down: .3, slide: .9, lag: .4 },
  t_van: { rear: 1.12, roll: 1.4, rack: .8 }, t_bus: { rear: 1.2, roll: .8, rack: .55, inertia: 1.5 }, t_truck: { rear: 1.2, roll: .8, rack: .55, inertia: 1.4 },
  pm_suv: { rear: 1.14, roll: 1.3, loose: .55, inertia: 1.15 }, pm_coupe: { rear: 1.12, loose: .5 }, pm_sedan: { rear: 1.1, tail: .35 },
};
// Dimensões que não saem do entre-eixos: [comprimento, largura, altura, raio da roda]
const SIZE = { t_bus: [11, 2.5, 3.1, .48], t_truck: [8.2, 2.4, 3.2, .46], t_van: [5.3, 1.98, 2.25, .34], t_pickup: [5.2, 1.82, 1.78, .36], t_suv: [4.5, 1.82, 1.7, .35], pm_suv: [5, 1.98, 1.86, .38] };

/** Curva de torque em rotação plena carga (Nm), CURVE_N amostras de 0 ao limitador. */
function torqueCurve(p, power, torque, turbo) {
  const o = new Float32Array(CURVE_N + 1), rp = p.redline * .93, tp = power * 1000 / (rp * RPM), peak = Math.max(torque, tp * 1.02), rt = p.redline * (turbo > .3 ? .5 : .64), low = turbo > .3 ? .4 : .5;
  for (let i = 0; i <= CURVE_N; i++) {
    const r = p.limiter * i / CURVE_N;
    o[i] = r < rt ? peak * lerp(low, 1, Math.sin(r / rt * Math.PI / 2) ** 1.15) : r < rp ? lerp(peak, tp, ((r - rt) / (rp - rt)) ** 1.7) : tp * (1 - 1.5 * (r - rp) / p.redline);
  }
  return o;
}
export const torqueAt = (S, rpm) => { const f = clamp(rpm / S.limiter, 0, 1) * CURVE_N, i = Math.min(CURVE_N - 1, f | 0); return S.curve[i] + (S.curve[i + 1] - S.curve[i]) * (f - i); };

/** Aplica preparação ao carro do catálogo → especificação final de física. upgrades: {motor:0..4, ...} */
export function makeSpec(carId, upgrades) {
  const c = CAR_BY_ID[carId], p = c.phys, u = { ...stockUpgrades(), ...upgrades }, t = { ...TEMPER[p.drive], ...CAR_TEMPER[carId] }, size = SIZE[carId];
  const turbo = clamp01(Math.max(c.engine.turbo, u.turbo * .11 + c.engine.turbo * .8)), wheelR = size ? size[3] : c.tier >= 4 ? .335 : c.tier >= 2 ? .32 : .3;
  const S = {
    ...p, carId, temper: t, upgrades: u, turbo,
    power: p.power * (1 + u.motor * .06 + u.turbo * .065), torque: p.torque * (1 + u.motor * .05 + u.turbo * .085),
    mass: p.mass * (1 - u.peso * .035), grip: p.grip * (1 + u.pneus * .035 + u.suspensao * .012), brake: p.brake * (1 + u.freios * .055 + u.pneus * .012),
    shiftTime: .3 - u.transmissao * .05, finalMul: 1, eff: .88 + u.transmissao * .008, rollMul: 1 - u.suspensao * .13,
    nitroForce: p.nitro * 1000 * (1 + u.nitro * .12), nitroCap: 2.4 + u.nitro * 1.1, nitroRegen: .05 + u.nitro * .012,
    length: size ? size[0] : p.wheelbase + 1.65, width: size ? size[1] : p.track + .28, height: size ? size[2] : 1.35, wheelR,
  };
  S.curve = torqueCurve(p, S.power, S.torque, turbo); S.peakTorque = Math.max(...S.curve);
  S.cf = p.wheelbase * (1 - p.frontBias); S.cr = p.wheelbase * p.frontBias; // distâncias do CG aos eixos
  S.inertia = S.mass * S.cf * S.cr * 1.12 * t.inertia;
  S.dragK = .9 * p.cda; S.downK = t.down * 1.1; // N/(m/s)²
  S.engineJ = .07 + S.peakTorque * .00028; S.wheelM = 20 + S.mass * .006; // inércia do motor (kg·m²); rodas de um eixo como massa equivalente (kg)
  S.heave = (c.tier >= 4 ? 14.5 : 12.5) * (1 + u.suspensao * .05); S.muLat = S.grip * 1.12; S.muLong = S.grip * 1.2;
  // transmissão: cada nível libera relações mais longas e fica com a que anda mais (nunca piora o carro)
  let best = null; for (let k = 0; k <= u.transmissao; k++) { const m = 1 - k * .022; S.ratios = p.gears.map(g => g * p.final * m); const e = estimate(S), score = e.t1000 - e.vTop * .03; if (!best || score < best.score - 1e-6) best = { score, e, m, r: S.ratios }; }
  S.ratios = best.r; S.finalMul = best.m; S.est = best.e; S.revRatio = -S.ratios[0] * 1.05;
  S.vTop = S.est.vTop;
  S.holdGear = S.est.holdGear; // no pedal a fundo o câmbio automático não passa da marcha que dá a maior máxima
  return S;
}

/** Força máxima na roda (N) na marcha i à velocidade v, com turbo cheio. */
function wheelForce(S, i, v) {
  const r = S.ratios[i], rpm = v * 1.025 / S.wheelR * r / RPM; /* 2,5%: escorregamento típico de pneu e embreagem */ const end = S.limiter * .995; if (rpm >= end) return 0;
  return torqueAt(S, Math.max(rpm, S.redline * .42)) * r * S.eff / S.wheelR * (rpm > S.redline ? (end - rpm) / (end - S.redline) : 1);
}
const resist = (S, v) => S.dragK * v * v + S.mass * G * .014;

/** Desempenho estimado por integração simples: usado pela interface, pelo índice e pelo nitro. Velocidades em m/s, tempos em s. */
function estimate(S) {
  const n = S.ratios.length, driven = S.drive === 'AWD' ? 1 : S.drive === 'FWD' ? S.frontBias : 1 - S.frontBias;
  let v = 0, x = 0, t = 0, g = 0, a = 0, shift = 0, t100 = 99, t200 = 99, q = 99, t1000 = 99;
  const dt = .04;
  while (t < 60) {
    while (g < n - 1 && (v / S.wheelR * S.ratios[g] / RPM > S.redline * .985)) { g++; shift = S.shiftTime; }
    const load = driven + (S.drive === 'FWD' ? -1 : S.drive === 'RWD' ? 1 : 0) * a * S.cgH / (G * S.wheelbase), lim = S.muLong * G * clamp(load, .2, 1) * .94 + S.downK * v * v * driven / S.mass;
    const spool = 1 - .42 * S.turbo * Math.exp(-t / (.25 + S.temper.lag));
    let f = shift > 0 ? 0 : Math.min(wheelForce(S, g, v) * spool / S.mass, lim); shift -= dt;
    a = f - resist(S, v) / S.mass; v += a * dt; x += v * dt; t += dt;
    if (t100 === 99 && v >= 27.78) t100 = t; if (t200 === 99 && v >= 55.56) t200 = t; if (q === 99 && x >= 402) q = t; if (x >= 1000) { t1000 = t; break; }
  }
  let vTop = 0, holdGear = n; for (let i = 0; i < n; i++) { let k = 10; while (k < 160 && (wheelForce(S, i, k) > resist(S, k) || k * S.ratios[i] / S.wheelR / RPM < S.redline * .5)) k += .25; if (wheelForce(S, i, k - .25) > 0 && k > vTop + .4) { vTop = k; holdGear = i + 1; } }
  return { t100, t200, q, t1000, vTop, holdGear, lat: S.muLat, brake100: 27.78 ** 2 / (2 * Math.min(S.brake, S.muLong * G)) };
}

/** Índice de desempenho 100..999. Pesos ajustados ao tempo somado de volta em autódromo, centro e serra (tools/test-physics.mjs --pista). */
export function perfOf(S) {
  const e = S.est; return Math.round(clamp(13.75 * 1000 / e.t1000 + .25 * e.vTop + 318 * S.grip * S.temper.front + 1.5 * S.brake + 4 * S.upgrades.nitro - 556, 100, 999));
}
