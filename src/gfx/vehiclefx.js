// Efeitos que nascem dos veículos: fumaça, marcas, poeira, spray, faíscas, estilhaços, chamas, faróis, lanternas e giroflex.
import { mPoint, mDir, clamp01 } from '../core/math.js';

const ASPHALT = 0, CONCRETE = 1, SIDEWALK = 2, GRASS = 3, DIRT = 4, SAND = 5, WATER = 6; // mesma ordem de SURFACE (world.js)
const DUST = { [GRASS]: [.3, .3, .17], [DIRT]: [.46, .35, .23], [SAND]: [.66, .55, .37] }, NITRO = [.32, .58, 1], BANG = [1, .5, .16], SMOKE = [.8, .8, .83], OLD_SMOKE = [.34, .34, .36];
const HEAD = [1, .93, .8], WHITE = [2.6, 2.5, 2.3], RED = [2.2, .07, .035], BLUE = [.08, .22, 2.6], POOL = [4.6, 4.2, 3.5], TAIL_POOL = [.9, .03, .02];
const NEAR = 160, FAR = 420, REAL_HEADLIGHTS = 3;
const DEF = { exhausts: [[.4, .28, 2.2]], headlights: [[.62, .62, -2.1], [-.62, .62, -2.1]], taillights: [[.64, .7, 2.2], [-.64, .7, 2.2]] };

export class VehicleFX {
  constructor(renderer) {
    this.r = renderer; this.state = new Map(); this.frame = 0; this.time = 0; this.p = [0, 0, 0]; this.q = [0, 0, 0]; this.vel = [0, 0, 0]; this.f = [0, 0, -1]; this.b = [0, 0, 1]; this.mat = new Float32Array(16); this.near = [];
    // objetos de luz reaproveitados: nada é criado por quadro
    this.beams = Array.from({ length: REAL_HEADLIGHTS }, () => ({ pos: [0, 0, 0], dir: [0, 0, -1], up: [0, 1, 0], color: [0, 0, 0], radius: 85, beam: true, priority: 6 }));
    this.pool = Array.from({ length: 24 }, () => ({ pos: [0, 0, 0], color: [0, 0, 0], radius: 10, priority: 1 })); this.used = 0;
  }
  _state(v) { let s = this.state.get(v.id); if (!s) this.state.set(v.id, s = { seen: 0, bang: 0, keys: [0, 1, 2, 3].map(i => `${v.id}-${i}`), flash: v.id * 1.7 % 1, skid: false }); s.seen = this.frame; return s; }
  _light(p, color, k, radius, priority) { if (this.used >= this.pool.length) return; const l = this.pool[this.used++]; for (let i = 0; i < 3; i++) { l.pos[i] = p[i]; l.color[i] = color[i] * k; } l.radius = radius; l.priority = priority; this.r.addLight(l); }
  /** Matriz da carroceria: a do último draw() do CarVisual ou uma aproximada pela pose do veículo. */
  _matrix(v, visual) {
    if (visual?.matrix) return visual.matrix; const m = this.mat, n = v.normal, f = this.f, x = f[1] * n[2] - f[2] * n[1], y = f[2] * n[0] - f[0] * n[2], z = f[0] * n[1] - f[1] * n[0];
    m[0] = x; m[1] = y; m[2] = z; m[4] = n[0]; m[5] = n[1]; m[6] = n[2]; m[8] = -f[0]; m[9] = -f[1]; m[10] = -f[2]; m[12] = v.pos[0]; m[13] = v.pos[1]; m[14] = v.pos[2]; m[15] = 1; return m;
  }
  /** items: [{ vehicle, visual }] (visual pode ser null). Lê vehicle.events sem esvaziar. */
  update(dt, items, world, env) {
    const R = this.r, cam = R.eye, night = env.night || 0, wet = env.wet || 0, lightsOn = clamp01(night * 1.6 + (env.rain || 0) * .6); this.frame++; this.time += dt; this.used = 0; const near = this.near; near.length = 0;
    for (const it of items) { const v = it.vehicle, dx = v.pos[0] - cam[0], dz = v.pos[2] - cam[2], d = Math.hypot(dx, dz); it.fxDist = d; if (d > FAR) continue; this._vehicle(v, it.visual, d, dt, wet, lightsOn); if (lightsOn > .05) { it.fxRank = v.isPlayer ? -1e9 : d; near.push(it); } }
    if (near.length) this._headlights(near, lightsOn, night);
    if (this.frame % 240 === 0) for (const [id, s] of this.state) if (this.frame - s.seen > 600) this.state.delete(id);
  }
  _vehicle(v, visual, d, dt, wet, lightsOn) {
    const R = this.r, fx = R.fx, s = this._state(v), S = v.spec, n = v.normal, f = this.f, fl = v.yaw, speed = Math.hypot(v.vel[0], v.vel[2]), p = this.p, vel = this.vel; f[0] = -Math.sin(fl); f[2] = -Math.cos(fl); f[1] = -(f[0] * n[0] + f[2] * n[2]) / (n[1] || 1); const L = Math.hypot(f[0], f[1], f[2]); f[0] /= L; f[1] /= L; f[2] /= L;
    const len = S?.length || 4.4, wid = S?.width || 1.8, air = v.onGround === false ? clamp01(1 - (v.airTime || 0) * 3) : 1; R.addBlob(v.pos, v.yaw, len * 1.16, wid * 1.42, n, .86 * air); if (d > NEAR) return;
    const m = this._matrix(v, visual), A = visual?.anchors || DEF; this._wheels(v, s, d, speed, wet, fx, dt); this._events(v, s, m, A, fx);
    // escape: nitro contínuo e estouros curtos
    s.bang = Math.max(0, s.bang - dt); const nitro = v.nitroActive;
    if (nitro || s.bang > 0) {
      const ex = A.exhausts.length ? A.exhausts : DEF.exhausts, k = nitro ? 1 : s.bang * 9; mDir(this.b, m, [0, .04, 1]); p[0] = p[1] = p[2] = 0;
      for (const e of ex) { mPoint(this.q, m, e); for (let i = 0; i < 3; i++) { p[i] += this.q[i] / ex.length; vel[i] = this.b[i] * 1; } fx.flame(this.q, vel, Math.min(1, k), nitro ? NITRO : BANG, v.vel); if (nitro) R.addGlow(this.q, NITRO, .42); }
      for (let i = 0; i < 3; i++) p[i] += this.b[i] * .5; this._light(p, nitro ? NITRO : BANG, (nitro ? 3.4 : 5) * Math.min(1, k) * (.85 + .15 * Math.random()), 9, 3);
    }
    if ((v.damage || 0) > .62 && speed < 45 && Math.random() < .5) { p[0] = 0; p[1] = .85; p[2] = -len * .36; mPoint(this.q, m, p); vel[0] = v.vel[0] * 1.5; vel[1] = 2; vel[2] = v.vel[2] * 1.5; fx.smoke(this.q, vel, (v.damage - .62) * 1.6, OLD_SMOKE); }
    if (v.siren) this._siren(v, m, s);
    if (lightsOn > .05 || v.controls?.brake > .1) this._lamps(v, m, A, d, lightsOn);
  }
  _wheels(v, s, d, speed, wet, fx, dt) {
    const p = this.p, vel = this.vel, W = v.wheels; s.skid = false;
    for (let i = 0; i < 4; i++) {
      const w = W[i], slip = w.contact === false ? 0 : w.slip || 0, sf = w.surface ?? v.surface ?? 0, hard = sf === ASPHALT || sf === CONCRETE || sf === SIDEWALK; p[0] = w.x; p[1] = w.y; p[2] = w.z;
      if (hard && slip > .3) {
        s.skid = true; fx.skid(s.keys[i], p, v.normal, .21, clamp01((slip - .25) * 1.15) * (1 - wet * .75));
        if (d < 110 && slip > .42) { const k = clamp01((slip - .42) * 1.8) * (1 - wet * .55); if (k > .02) { vel[0] = v.vel[0] * .5; vel[1] = .4; vel[2] = v.vel[2] * .5; p[1] += .08; fx.smoke(p, vel, k, SMOKE); } }
      } else if (s.keys) fx.skid(s.keys[i], p, v.normal, 0, 0);
      if (DUST[sf] && w.contact !== false && speed > 4 && d < 130) { vel[0] = v.vel[0]; vel[1] = 0; vel[2] = v.vel[2]; fx.dust(p, vel, clamp01(speed / 34 * .7 + slip * .6), DUST[sf]); }
      else if (sf === WATER && speed > 2) { vel[0] = v.vel[0]; vel[1] = 0; vel[2] = v.vel[2]; fx.splash(p, vel, clamp01(speed / 14)); }
      else if (hard && wet > .35 && speed > 9 && d < 90 && (i > 1 || wet > .8)) { const side = w.side || (i & 1 ? 1 : -1); vel[0] = v.vel[0] * .75 - this.f[2] * side * 1.3; vel[1] = 0; vel[2] = v.vel[2] * .75 + this.f[0] * side * 1.3; fx.splash(p, vel, clamp01((speed - 9) / 42) * (wet - .25) * .95); }
    }
  }
  _events(v, s, m, A, fx) {
    const p = this.p, vel = this.vel; if (!v.events) return;
    for (const e of v.events) {
      if (e.type === 'backfire') s.bang = .13;
      else if (e.type === 'hit' && e.x !== undefined) {
        p[0] = e.x; p[1] = e.y ?? v.pos[1] + .5; p[2] = e.z; const I = e.impulse || 0, nx = e.nx || 0, nz = e.nz || 0; for (let i = 0; i < 3; i++) vel[i] = v.vel[i] * .7;
        if (e.scrape) { if (Math.random() < .8) { vel[0] += nx * 1.5; vel[2] += nz * 1.5; fx.sparks(p, vel, 3 + Math.min(9, (e.speed || 10) * .22)); } continue; }
        if (I > 1.2) { vel[0] += nx * 3; vel[2] += nz * 3; fx.sparks(p, vel, Math.min(34, 4 + I * 2.2)); } if (I > 4) fx.debris(p, vel, Math.min(22, I * 1.4)); if (I > 7) { const T = A.headlights[0] || DEF.headlights[0]; mPoint(this.q, m, T); fx.glassBurst(Math.hypot(this.q[0] - p[0], this.q[2] - p[2]) < 2 ? this.q : p, vel); }
        if (I > 3) this._light(p, BANG, Math.min(4, I * .35), 7, 1.5);
      } else if (e.type === 'land' && (e.impact || 0) > 2.2) { for (const w of v.wheels) { p[0] = w.x; p[1] = w.y + .05; p[2] = w.z; for (let i = 0; i < 3; i++) vel[i] = v.vel[i] * .8; if (e.impact > 4) fx.sparks(p, vel, 5); fx.smoke(p, vel, .8, SMOKE); } }
      else if (e.type === 'reset') for (const k of s.keys) fx.skid(k, v.pos, v.normal, 0, 0);
    }
  }
  _siren(v, m, s) { const t = (this.time * 2.6 + s.flash) % 1, red = t < .5, on = (t * 12 % 1) < .62; if (!on) return; const p = this.p; p[0] = red ? -.35 : .35; p[1] = 1.5; p[2] = .1; mPoint(this.q, m, p); this.r.addGlow(this.q, red ? RED : BLUE, 1.15); this.q[1] += .25; this._light(this.q, red ? RED : BLUE, 2.1, 17, 1.6); }
  /** Halos das lanternas e o clarão vermelho no chão. */
  _lamps(v, m, A, d, on) {
    const R = this.r, brake = v.controls?.brake > .1 && v.gear >= 0, k = on * .55 + (brake ? 1.5 : 0), q = this.q; mDir(this.b, m, [0, 0, 1]); const T = A.taillights.length ? A.taillights : DEF.taillights;
    for (let i = 0; i < T.length && i < 4; i++) { mPoint(q, m, T[i]); for (let c = 0; c < 3; c++) { q[c] += this.b[c] * .06; this.vel[c] = RED[c] * k * (T.length > 2 ? .6 : 1); } R.addGlow(q, this.vel, brake ? .62 : .42, this.b); }
    if (d < 70) { const l = (v.spec?.length || 4.4) * .5 + 1.1; q[0] = v.pos[0] + this.b[0] * l; q[1] = v.pos[1] + this.b[1] * l; q[2] = v.pos[2] + this.b[2] * l; R.addGroundLight('halo', q, v.yaw, 3.4, 3, v.normal, TAIL_POOL, k * 2); }
  }
  /** Faróis: luz com facho e corte para o jogador e os mais próximos; decalque no chão para o resto. */
  _headlights(list, on, night) {
    const R = this.r, dir = this.b, q = this.q; list.sort((a, b) => a.fxRank - b.fxRank); let real = 0;
    for (const { vehicle: v, visual, fxDist: d } of list) {
      const m = this._matrixOf(v, visual), A = visual?.anchors || DEF, H = A.headlights.length ? A.headlights : DEF.headlights; mDir(dir, m, [0, 0, -1]);
      for (let i = 0; i < H.length && i < 4; i++) { mPoint(q, m, H[i]); for (let c = 0; c < 3; c++) { q[c] += dir[c] * .08; this.vel[c] = WHITE[c] * on * (H.length > 2 ? .6 : 1); } R.addGlow(q, this.vel, d > 60 ? 1 : .62, dir); }
      if (real < REAL_HEADLIGHTS && (v.isPlayer || d < 60)) {
        const l = this.beams[real++], z = H.reduce((a, h) => Math.min(a, h[2]), 0), p = this.p; p[0] = 0; p[1] = .66; p[2] = z - .05; mPoint(l.pos, m, p); p[0] = 0; p[1] = -.022; p[2] = -1; mDir(l.dir, m, p); p[0] = 0; p[1] = 1; p[2] = -.022; mDir(l.up, m, p); const k = on * (v.isPlayer ? 9.5 : 6.5) * (.35 + .65 * night); for (let i = 0; i < 3; i++) l.color[i] = HEAD[i] * k; l.radius = v.isPlayer ? 95 : 60; l.priority = v.isPlayer ? 20 : 2; R.addLight(l);
      } else if (d < 240) { q[0] = v.pos[0] + dir[0] * 10.4; q[1] = v.pos[1] + dir[1] * 10.4; q[2] = v.pos[2] + dir[2] * 10.4; R.addGroundLight('facho', q, v.yaw, 17, 5.6, v.normal, POOL, on * night); }
    }
  }
  _matrixOf(v, visual) { const n = v.normal, f = this.f; f[0] = -Math.sin(v.yaw); f[2] = -Math.cos(v.yaw); f[1] = -(f[0] * n[0] + f[2] * n[2]) / (n[1] || 1); return this._matrix(v, visual); }
  clear() { this.state.clear(); this.r.fx.clear(); }
}
