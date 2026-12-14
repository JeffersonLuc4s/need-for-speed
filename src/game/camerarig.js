// Comportamento da câmera: perseguição, primeira pessoa e cinemáticas. Escreve em Camera { pos, target, fov, roll }. Puro JS (roda no Node).
import { clamp, clamp01, lerp, damp, dampAngle, smoothstep, wrapAngle } from '../core/math.js';

export const CAMERA_MODES = ['perto', 'longe', 'capo', 'parachoque'];
const CHASE = { perto: { back: 2.75, up: 1.62, look: .92, ahead: 1.6 }, longe: { back: 4.7, up: 2.25, look: .95, ahead: 2 } };
const BLEND = .7; // s de transição ao sair de uma cinemática

export class CameraRig {
  constructor(camera) {
    this.camera = camera; this.mode = 'perto'; this.baseFov = camera.fov || 62; this.shakeScale = 1; this.cinematic = null; this.data = null;
    this._g = { y: 0, nx: 0, ny: 1, nz: 0, surface: 0, edge: -1, lateral: 0 }; this._t = 0; this._trauma = 0; this._fov = this.baseFov; this._from = { p: [0, 0, 0], t: [0, 0, 0], k: 0 }; this._cam = [0, 0, 0]; this._tgt = [0, 0, 0]; this.snap();
  }
  /** Próximo update sem transição. */
  snap() { this._snap = true; this._from.k = 0; }
  cycle() { this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length]; if (CHASE[this.mode]) this._snap = true; return this.mode; }
  /** Impacto 0..1 (acumula e decai). */
  shake(a) { this._trauma = Math.min(1, this._trauma + a * .8); }
  /**
   * 'largada' { session|vehicles, vehicle? } · 'chegada' { vehicle } · 'pego' { vehicle } · 'orbita' { vehicle, t? }
   * Repetir a chamada com o mesmo nome só atualiza os dados.
   */
  setCinematic(name, data = {}) { this.data = data; if (this.cinematic === name) return; this.cinematic = name; this._ct = 0; this._shot = -1; this._cineSnap = true; }
  clearCinematic() {
    if (!this.cinematic) return; const soft = this.cinematic === 'largada' && this._shot === 2, f = this._from; this.cinematic = null; this.data = null; this._snap = true;
    if (soft) { for (let i = 0; i < 3; i++) { f.p[i] = this.camera.pos[i]; f.t[i] = this.camera.target[i]; } f.k = 1; } else f.k = 0;
  }

  /** opts: { lookBack } */
  update(dt, v, world, opts = {}) {
    dt = Math.min(dt, .1); this._t += dt; if (!v) return; const C = this.camera;
    if (!Array.isArray(C.pos)) C.pos = [0, 0, 0]; if (!Array.isArray(C.target)) C.target = [0, 0, 0];
    for (const e of v.events) if (e.type === 'land' && !e._cam) { e._cam = true; this.shake(clamp(e.impact / 11, .08, .6)); }
    if (this.cinematic) { this._ct += dt; this._cine(dt, (this.data && this.data.vehicle) || v, world); C.roll = damp(C.roll || 0, 0, 6, dt); this._apply(dt, v, .35); return; }
    const back = !!opts.lookBack; if (back !== this._back) { this._back = back; this._flip = true; }
    if (CHASE[this.mode]) this._chase(dt, v, world, CHASE[this.mode], back); else this._onboard(dt, v, back);
    const f = this._from; if (f.k > 0) { f.k = Math.max(0, f.k - dt / BLEND); const k = f.k * f.k * (3 - 2 * f.k); for (let i = 0; i < 3; i++) { this._cam[i] = lerp(this._cam[i], f.p[i], k); this._tgt[i] = lerp(this._tgt[i], f.t[i], k); } this._clear(world, v, .4); }
    this._apply(dt, v, 1); this._snap = false;
  }

  _chase(dt, v, world, K, back) {
    const S = v.spec, sp = Math.hypot(v.vel[0], v.vel[2]), snap = this._snap, beta = v.speed > 3 ? clamp(v.slipAngle, -1, 1) : 0, fast = clamp01(sp / 75), nitro = v.nitroActive ? 1 : 0;
    // olha para onde o carro vai mais do que para onde aponta: na derrapagem aparece a lateral
    this._drift = snap ? 0 : damp(this._drift, beta * .62 * smoothstep(3, 9, sp), 5, dt); const want = v.yaw - this._drift;
    this._yaw = snap ? v.yaw : dampAngle(this._yaw, want, lerp(6.5, 10, fast), dt); const lag = wrapAngle(this._yaw - want); if (Math.abs(lag) > .6) this._yaw = want + Math.sign(lag) * .6;
    this._y = snap ? v.pos[1] : damp(this._y + v.vel[1] * dt, v.pos[1], 11, dt); if (Math.abs(this._y - v.pos[1]) > .5) this._y = v.pos[1] + Math.sign(this._y - v.pos[1]) * .5;
    const n = v.normal, yaw = this._yaw + (back ? Math.PI : 0), fx = -Math.sin(yaw), fz = -Math.cos(yaw), slope = -(n[0] * fx + n[2] * fz) / Math.max(.4, n[1]); this._slope = snap || this._flip ? slope : damp(this._slope, v.onGround ? slope : slope * .5, 4.5, dt); this._flip = false;
    this._push = snap ? 0 : damp(this._push, clamp((v.ax || 0) * .045, -.45, .5) + nitro * .55, 5, dt);
    let dist = S.length / 2 + K.back + 1.15 * fast * fast + .25 * fast + this._push, up = K.up + Math.max(0, S.height - 1.35) * .8; dist += Math.max(0, S.length - 4.6) * .25;
    // parede entre o carro e a câmera: encurta na hora, devolve devagar
    const X = v.pos[0], Z = v.pos[2], Y = this._y, hit = world.colliders.raycast(X, Z, -fx, -fz, dist + .5, Y + up - .35) - .5; this._dist = snap ? Math.min(dist, hit) : hit < this._dist ? damp(this._dist, hit, 30, dt) : damp(this._dist, Math.min(dist, hit), 4, dt);
    const d = Math.max(1.4, this._dist), near = clamp01((dist - d) / 3), c = this._cam, t = this._tgt; c[0] = X - fx * d; c[2] = Z - fz * d; c[1] = Y + up + near * .5 - d * clamp(this._slope, -.5, .5) * .85;
    t[0] = X + fx * K.ahead; t[2] = Z + fz * K.ahead; t[1] = Y + K.look + K.ahead * this._slope * .7; this._unstick(world, c, Y); this._floor(world, v, .55);
    const C = this.camera; C.roll = snap ? 0 : damp(C.roll || 0, clamp((v.ay || 0) * -.0014, -.02, .02) * (back ? -1 : 1), 4, dt);
    this._wantFov = this.baseFov + 11 * fast + 4 * smoothstep(60, 110, sp) + nitro * 7;
  }

  _onboard(dt, v, back) {
    const S = v.spec, hood = this.mode === 'capo', n = v.normal, fx0 = -Math.sin(v.yaw), fz0 = -Math.cos(v.yaw), k = fx0 * n[0] + fz0 * n[2]; let fx = fx0 - k * n[0], fy = -k * n[1], fz = fz0 - k * n[2]; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    const along = hood ? (back ? -S.length * .32 : S.length * .02) : S.length * (back ? -.5 : .5) + (back ? -.08 : .08), up = hood ? S.height * .83 : S.height * .42, c = this._cam, t = this._tgt, s = back ? -1 : 1, pitch = v.pitch * .7;
    c[0] = v.pos[0] + fx * along + n[0] * up; c[1] = v.pos[1] + fy * along + n[1] * up + Math.sin(v.pitch) * along; c[2] = v.pos[2] + fz * along + n[2] * up;
    t[0] = c[0] + fx * 10 * s; t[1] = c[1] + (fy + pitch) * 10 * s - (hood ? .28 : 0); t[2] = c[2] + fz * 10 * s;
    const right = -(n[0] * -fz0 + n[2] * fx0); this.camera.roll = (Math.atan(right) * -.8 - v.roll * .7) * s; const fast = clamp01(Math.abs(v.speed) / 75); this._wantFov = this.baseFov + 5 + 9 * fast + (v.nitroActive ? 7 : 0); this._flip = false;
  }

  // ---------- cinemáticas ----------
  _cine(dt, v, world) {
    const T = this._ct, c = this._cam, t = this._tgt, P = v.pos, yaw = v.yaw, cut = this._cineSnap; this._cineSnap = false; let hold = false;
    const polar = (ang, dist, h, look = .7) => { const a = yaw + ang; c[0] = P[0] - Math.sin(a) * dist; c[2] = P[2] - Math.cos(a) * dist; c[1] = P[1] + h; t[0] = P[0]; t[1] = P[1] + look; t[2] = P[2]; }; // ang 0 = à frente do carro
    if (this.cinematic === 'largada') {
      const vs = this.data.vehicles || this.data.session?.vehicles || [v], me = vs[0] || v;
      if (T < 3.4 && vs.length > 1) { // trilho baixo ao lado do grid, do último ao primeiro
        this._shot = 0; let a = vs[0], b = vs[0], lo = 1e9, hi = -1e9; const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw); for (let i = 0; i < Math.min(vs.length, 12); i++) { const q = vs[i], s = (q.pos[0] - me.pos[0]) * fx + (q.pos[2] - me.pos[2]) * fz; if (Math.abs(s) > 90) continue; if (s < lo) { lo = s; a = q; } if (s > hi) { hi = s; b = q; } }
        const k = smoothstep(0, 3.4, T), x = lerp(a.pos[0], b.pos[0], k), y = lerp(a.pos[1], b.pos[1], k), z = lerp(a.pos[2], b.pos[2], k), side = 4.4; t[0] = x - fx * .5; t[1] = y + .55; t[2] = z - fz * .5; c[0] = x + fx * 3.4 - fz * side; c[2] = z + fz * 3.4 + fx * side; c[1] = y + .75 + .5 * k; this._wantFov = 46; this._clear(world, me, .45, x, y, z);
      } else { const q = vs.length > 1 ? T - 3.4 : T; v = me;
        if (q < 2.6) { this._shot = 1; const k = smoothstep(0, 2.6, q), a = me.yaw + lerp(-.75, -.35, k), d = lerp(6.4, 4.6, k); c[0] = me.pos[0] - Math.sin(a) * d; c[2] = me.pos[2] - Math.cos(a) * d; c[1] = me.pos[1] + lerp(.6, 1, k); t[0] = me.pos[0]; t[1] = me.pos[1] + .62; t[2] = me.pos[2]; this._wantFov = 44; }
        else { this._shot = 2; const k = smoothstep(0, 2.4, q - 2.6), a = me.yaw + Math.PI + lerp(.9, .12, k), d = lerp(7.5, me.spec.length / 2 + 3.1, k); c[0] = me.pos[0] - Math.sin(a) * d; c[2] = me.pos[2] - Math.cos(a) * d; c[1] = me.pos[1] + lerp(2.8, 1.7, k); t[0] = me.pos[0]; t[1] = me.pos[1] + .9; t[2] = me.pos[2]; this._wantFov = lerp(50, this.baseFov, k); }
        this._clear(world, me, .45);
      }
    } else if (this.cinematic === 'chegada') { // câmera de beira de pista que reencontra o carro
      const f = this._from, dx = P[0] - f.p[0], dz = P[2] - f.p[2], d = Math.hypot(dx, dz), behind = -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) > 0; // passou por ela
      this._shotT = (this._shotT || 0) + dt; const still = Math.abs(v.speed) < 3;
      if (cut || still && this._shot !== 9 || (!still && (behind && d > 30 || d > 75 || this._shotT > 6))) {
        this._shotT = 0; this._shot = still ? 9 : 1; this._side = -(this._side || 1); const ahead = clamp(Math.abs(v.speed) * 1.1, 12, 42), fx = -Math.sin(yaw), fz = -Math.cos(yaw); let x = P[0] + fx * ahead - fz * 5.5 * this._side, z = P[2] + fz * ahead + fx * 5.5 * this._side;
        const r = world.network?.nearest(x, z, P[1] + 3, 40); if (r) { const s = Math.sign(r.lateral) || 1, off = clamp(Math.abs(r.lateral), 3, r.edge.half - 1.2); x = r.x - r.tz * off * s; z = r.z + r.tx * off * s; }
        world.groundAt(x, z, P[1] + 1.5, this._g); f.p[0] = x; f.p[2] = z; f.p[1] = this._g.y + .9;
      }
      if (this._shot === 9) { hold = true; polar(.6 + T * .16, 6.2, 1.5); this._wantFov = 48; } else { c[0] = f.p[0]; c[1] = f.p[1]; c[2] = f.p[2]; t[0] = P[0]; t[1] = P[1] + .6; t[2] = P[2]; const D = Math.hypot(P[0] - c[0], P[2] - c[2]); this._wantFov = clamp(420 / Math.max(7, D), 22, 58); }
      if (hold) this._clear(world, v, .45); else this._floor(world, v, .5);
    } else if (this.cinematic === 'pego') { const k = smoothstep(0, 5, T); polar(2.5 + T * .13, lerp(9, 5.6, k), lerp(5.2, 1.7, k)); this._wantFov = 50; this._clear(world, v, .5); }
    else { // orbita: planos alternados acompanhando o carro
      const shot = Math.floor(T / 7) % 4, k = (T % 7) / 7; if (shot !== this._shot) { this._shot = shot; this._cineSnap = true; } this._wantFov = 50;
      if (shot === 0) polar(Math.PI - .7 + k * .9, 6.6, 1.25); else if (shot === 1) polar(-.95 + k * .35, 5.6, .7); else if (shot === 2) polar(Math.PI * .5 + k * .5, 8.2, 2.9); else polar(Math.PI + .35 - k * .7, 5.4, .95);
      this._clear(world, v, .45);
    }
  }

  // ---------- segurança: chão, teto de túnel e paredes ----------
  _floor(world, v, min) {
    const c = this._cam, g = world.groundAt(c[0], c[2], Math.max(v.pos[1], Math.min(c[1], v.pos[1] + 3)) + .6, this._g), y = g.y + min; if (c[1] < y) c[1] = y;
    const near = world.network?.nearest(c[0], c[2], v.pos[1] + 2, 16);
    if (near && near.edge.tunnel[near.i]) { const ceil = near.y + 5.2; if (c[1] > ceil) c[1] = Math.max(y, ceil); }
  }
  /** Puxa a câmera para dentro da parede mais próxima entre ela e o assunto. */
  _clear(world, v, min, x = v.pos[0], y = v.pos[1], z = v.pos[2]) { const c = this._cam, dx = c[0] - x, dz = c[2] - z, d = Math.hypot(dx, dz); if (d > .5) { const h = world.colliders.raycast(x, z, dx / d, dz / d, d + .4, Math.max(y + .5, c[1] - .2)) - .4; if (h < d) { const k = Math.max(.9, h) / d; c[0] = x + dx * k; c[2] = z + dz * k; c[1] += (1 - k) * .6; } } this._floor(world, v, min); }
  _unstick(world, c, y) { this._ux = this._uz = 0; this._cx = c[0]; this._cz = c[2]; this._near ||= it => { let px, pz; if (it.seg) { const dx = it.x1 - it.x0, dz = it.z1 - it.z0, t = clamp01(((this._cx - it.x0) * dx + (this._cz - it.z0) * dz) / (dx * dx + dz * dz || 1)); px = it.x0 + dx * t; pz = it.z0 + dz * t; } else { if (it.r > 1.5) return; px = it.x; pz = it.z; } const ex = this._cx - px, ez = this._cz - pz, R = .34 + (it.seg ? 0 : it.r), d = Math.hypot(ex, ez); if (d < R && d > 1e-3) { this._cx += ex / d * (R - d); this._cz += ez / d * (R - d); } }; world.colliders.query(c[0], c[2], .4, c[1] - .2, c[1] + .2, this._near); c[0] = this._cx; c[2] = this._cz; }

  _apply(dt, v, amount) {
    const C = this.camera, c = this._cam, t = this._tgt, sp = Math.abs(v.speed), T = this._t; this._trauma = Math.max(0, this._trauma - dt * 1.7);
    const s = this.shakeScale * amount, hit = this._trauma * this._trauma, fine = (v.rumble || 0) * .016 + .0075 * smoothstep(48, 100, sp) + (v.nitroActive ? .006 : 0) + (v.scraping || 0) * .008;
    const a = (hit * .2 + fine) * s, b = (hit * .16 + fine * .7) * s, ox = a * (Math.sin(T * 47.3) + Math.sin(T * 31.7 + 2)) * .6, oy = a * (Math.sin(T * 53.9 + 1) + Math.sin(T * 37.1 + 4)) * .6, q = b * (Math.sin(T * 41.3 + 3) + Math.sin(T * 29.9)) * .6;
    const dx = t[0] - c[0], dz = t[2] - c[2], l = Math.hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l;
    C.pos[0] = c[0] + rx * ox; C.pos[1] = c[1] + oy * .7; C.pos[2] = c[2] + rz * ox; C.target[0] = t[0] + rx * (ox + q * l * .2); C.target[1] = t[1] + oy; C.target[2] = t[2] + rz * (ox + q * l * .2);
    const w = this._wantFov || this.baseFov; this._fov = this._snap || this._cineSnap || this.cinematic === 'chegada' && this._shotT < .05 ? w : damp(this._fov, w, 5, dt); C.fov = this._fov;
  }
}
