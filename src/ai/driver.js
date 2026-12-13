// Mãos e pés compartilhados por rivais e polícia: escolha de faixa com obstáculos, direção e pedais. Puro JS, sem alocação por quadro.
import { clamp, clamp01, lerp, approach, wrapAngle } from '../core/math.js';

export const G = 9.81;

/** Lista reutilizável de obstáculos em coordenadas do caminho: ds (m à frente, centro a centro), lat, vs e vl (m/s ao longo e de lado), hl/hw (meias medidas). */
export class Obstacles {
  constructor(max = 40) { this.n = 0; this.max = max; this.list = Array.from({ length: max }, () => ({ ds: 0, lat: 0, vs: 0, vl: 0, hl: 2, hw: 1, w: 1, ref: null })); }
  clear() { this.n = 0; return this; }
  add(ds, lat, vs, vl, hl, hw, w, ref) { if (this.n >= this.max) return; const o = this.list[this.n++]; o.ds = ds; o.lat = lat; o.vs = vs; o.vl = vl; o.hl = hl; o.hw = hw; o.w = w; o.ref = ref; }
}

const CAND = 15;
/**
 * Escolhe o deslocamento lateral e o teto de velocidade que evitam os obstáculos.
 * o: { lat (atual), latV, v (m/s), pref (linha desejada), lo, hi (limites), hl, hw, margin, last (escolha anterior), reach (m/s de deslocamento lateral possível), horizon (s), brake }
 * → out { lat, vMax, block (obstáculo que limita) }
 */
export function planLateral(obs, o, out) {
  let best = Infinity, pick = clamp(o.pref, o.lo, o.hi); const span = o.hi - o.lo, hz = o.horizon;
  let near = false; for (let i = 0; i < obs.n && !near; i++) { const q = obs.list[i], L = q.hl + o.hl; near = q.ds > -L - 3 && q.ds < L + 4 + Math.max(0, o.v - q.vs) * hz; }
  if (near) for (let c = -2; c < CAND; c++) {
    const lat = c === -2 ? clamp(o.pref, o.lo, o.hi) : c === -1 ? clamp(o.last, o.lo, o.hi) : o.lo + span * c / (CAND - 1); let cost = Math.abs(lat - o.pref) * .5 + Math.abs(lat - o.last) * .35 + Math.abs(lat - o.lat) * .12;
    for (let i = 0; i < obs.n && cost < best; i++) {
      const q = obs.list[i], L = q.hl + o.hl, cl = o.v - q.vs; if (q.ds < -L - 2) continue; let t0 = 0; if (q.ds > L) { if (cl < .5) { if (q.ds > L + 6) continue; t0 = 2; } else t0 = (q.ds - L) / cl; } if (t0 > hz) continue;
      const mine = o.lat + clamp(lat - o.lat, -o.reach * (t0 + .12), o.reach * (t0 + .12)), gap = Math.abs(mine - (q.lat + q.vl * Math.min(t0, .9))) - o.hw - q.hw, urg = 1 - t0 / hz * .75;
      if (gap < 0) cost += (14 + 10 * Math.min(1, -gap)) * urg * q.w; else if (gap < o.margin) cost += 6 * (1 - gap / o.margin) * urg * q.w;
    }
    if (cost < best) { best = cost; pick = lat; }
  }
  out.lat = pick; out.vMax = 1e3; out.block = null;
  for (let i = 0; i < obs.n; i++) { // quem continua no caminho limita a velocidade
    const q = obs.list[i], L = q.hl + o.hl, cl = o.v - q.vs; if (q.ds < L * .5 || q.w < .3) continue; const gap = q.ds - L, t = cl > .5 ? Math.max(0, gap) / cl : 9; if (t > hz * 1.3 && gap > 3) continue;
    const mine = o.lat + clamp(pick - o.lat, -o.reach * t, o.reach * t), side = Math.abs(mine - (q.lat + q.vl * Math.min(t, .6))) - o.hw - q.hw; if (side > .12) continue;
    const v = Math.max(0, q.vs) + Math.sqrt(2 * o.brake * .75 * Math.max(0, gap - 1)) * (q.vs < -2 ? .55 : 1) + (gap > 1 ? .4 : -1.5); if (v < out.vMax) { out.vMax = Math.max(0, v); out.block = q.ref; }
  }
  return out;
}

/**
 * Direção: segue curvatura k com correção de posição (e: m que faltam para a direita) e rumo (psi: rad que faltam para a direita).
 * w: rigidez (rad/s) — motorista fino usa mais. Escreve controls.steer.
 */
export function steerPath(v, k, e, psi, w, dt, wet = 0) {
  const sp = Math.max(Math.abs(v.speed), 5), vv = sp * sp, kMax = v.latLimit(sp, wet) / vv; let want = k + clamp(w * w * e / vv, -.6 * kMax - .01, .6 * kMax + .01) + 1.7 * w * Math.sin(clamp(psi, -1.5, 1.5)) / sp;
  if (sp > 8) { const now = -v.yawRate / sp; want += clamp((want - now) * .35, -.3 * kMax, .3 * kMax); want = clamp(want, -1.25 * kMax, 1.25 * kMax); }
  const c = v.controls; c.steer = approach(c.steer, v.steerFor(want, wet), 9 * dt); return want;
}

/** Pedais: leva o carro a `want` m/s; ff = aceleração que o perfil pede (m/s²). Alivia em derrapagem e patinagem. */
export function pedals(v, want, ff, dt) {
  const c = v.controls, S = v.spec, sp = v.speed, err = want - sp; let a = err * 2.2 + ff; const slip = Math.abs(v.slipAngle || 0);
  let th = 0, br = 0; if (a > -.4) th = clamp01(a / 3 + .18); else br = clamp01(-a / S.brake); if (err > 1.5) th = Math.max(th, .9);
  if (slip > .12 && sp > 9) { th *= clamp(1 - (slip - .12) * (S.drive === 'FWD' ? 1 : 2.6), .25, 1); br *= clamp(1 - (slip - .12) * 2, .3, 1); }
  if (br > 0 && sp < 1.2 && want >= 0) br = Math.min(br, .25); // freio leve parado: não engata a ré sem querer
  c.throttle = approach(c.throttle, th, (th < c.throttle ? 14 : 7) * dt); c.brake = approach(c.brake, br, 12 * dt); c.handbrake = false;
}

/** Vira-se para (x,z) à baixa velocidade, com ré se for preciso. Usado em recuperação e retorno. → true enquanto manobra. */
export function turnTo(v, x, z, m, dt) {
  const c = v.controls, err = wrapAngle(Math.atan2(v.pos[0] - x, v.pos[2] - z) - v.yaw), a = Math.abs(err); m.t = (m.t || 0) + dt; m.still = Math.abs(v.speed) < .8 ? (m.still || 0) + dt : 0;
  if (m.back === undefined) m.back = a > 2; if (m.still > .9 && m.t > .9) { m.back = !m.back; m.t = m.still = 0; } if (m.back && (m.t > 2.4 || a < .8)) { m.back = false; m.t = 0; }
  c.handbrake = false; c.nitro = false; const s = clamp(-err * 1.8, -1, 1); if (m.back) { c.steer = -s; c.brake = v.speed < -7 ? 0 : .75; c.throttle = 0; } else { c.steer = s; c.throttle = v.speed > 9 ? 0 : .6; c.brake = v.speed < -.6 ? .6 : v.speed > 12 ? .5 : 0; if (v.speed < -.6) { c.throttle = .5; c.brake = 0; } }
  return a > .5;
}

export const smoothTo = (a, b, r, dt) => lerp(a, b, 1 - Math.exp(-r * dt));
