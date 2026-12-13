// Linha de corrida: deslocamento lateral ótimo (curvatura mínima dentro da largura útil) e perfil de velocidade. Puro JS.
import { clamp, lerp, segT } from '../core/math.js';
import { SURFACE, SURFACE_PROPS } from '../world/world.js';

const G = 9.81, CACHE = new WeakMap();
const EDGE_MARGIN = 1.5;          // meia largura do carro + folga até o limite da pista
const WALL_MARGIN = 2.1;          // folga até paredes e defensas
const STRIDES = [16, 8, 4, 2, 1]; // relaxação grossa → fina

/** Linha da rota (em cache). Com `world`, mede a largura útil no chão e nos colisores reais; sem ele, usa só a malha viária. */
export function racingLine(route, world) {
  let l = CACHE.get(route); if (!l || (world && !l.measured)) CACHE.set(route, l = new RacingLine(route, world)); return l;
}

export class RacingLine {
  constructor(route, world) {
    const n = this.n = route.n, F = () => new Float32Array(n); this.route = route; this.step = route.step; this.closed = route.closed; this.measured = !!world;
    this.lo = F(); this.hi = F(); this.off = F(); this.x = F(); this.z = F(); this.k = F(); this.ds = F(); this.grade = F(); this.kv = F(); this.tx = F(); this.tz = F(); this.grip = F().fill(1);
    this._bounds(route, world); this._relax(route); this._derive(route);
  }
  _bounds(R, world) {
    const n = this.n, g = {}, net = R.net;
    const onNet = (x, z, y) => { let ok = false; net.forSegments(x, z, (e, j) => { if (ok || Math.abs(e.y[j] - y) > 3) return; const t = segT(x, z, e.x[j], e.z[j], e.x[j + 1], e.z[j + 1]), dx = x - lerp(e.x[j], e.x[j + 1], t), dz = z - lerp(e.z[j], e.z[j + 1], t); ok = dx * dx + dz * dz < e.half * e.half; }); return ok; };
    const paved = s => s === SURFACE.ASPHALT || s === SURFACE.CONCRETE || s === SURFACE.METAL, onRoad = (x, z, y) => { if (onNet(x, z, y)) return true; if (!world) return false; const q = world.groundAt(x, z, y + .5, g); return Math.abs(q.y - y) < 1.2 && paved(q.surface); };
    for (let i = 0; i < n; i++) {
      const rx = -R.tz[i], rz = R.tx[i], h = R.half[i]; this.grip[i] = net.edges[R.edgeIdx[i]].cls === 'dirt' ? .72 : world ? Math.max(.6, SURFACE_PROPS[world.groundAt(R.x[i], R.z[i], R.y[i] + .5, g).surface].grip) : 1;
      for (const sd of [-1, 1]) {
        let w = h; while (w > 1.5 && !(onRoad(R.x[i] + rx * sd * w, R.z[i] + rz * sd * w, R.y[i]) && onRoad(R.x[i] + rx * sd * w * .6, R.z[i] + rz * sd * w * .6, R.y[i]))) w -= .5;
        const m = Math.max(w - EDGE_MARGIN, .2); if (sd < 0) this.lo[i] = -m; else this.hi[i] = m;
      }
      if (world) this._walls(R, world, i);
    }
    for (const b of R.barriers) { // as barreiras fecham os braços: a linha não entra no recuo além da pista usada
      const p = R.project(b.x, b.z); for (let q = -8; q <= 8; q++) { const i = R.wrapI(p.i + q), m = R.half[i] - EDGE_MARGIN - .8; this.lo[i] = Math.max(this.lo[i], -m); this.hi[i] = Math.min(this.hi[i], m); }
    }
    // mínimo local: o carro tem comprimento e não muda de faixa de uma amostra para outra
    for (let pass = 0; pass < 2; pass++) { const a = Float32Array.from(this.lo), b = Float32Array.from(this.hi); for (let i = 0; i < n; i++) for (const d of [-1, 1]) { const j = R.wrapI(i + d); this.lo[i] = Math.max(this.lo[i], a[j] - .35); this.hi[i] = Math.min(this.hi[i], b[j] + .35); } }
    for (let i = 0; i < n; i++) if (this.lo[i] > this.hi[i]) this.lo[i] = this.hi[i] = (this.lo[i] + this.hi[i]) / 2;
  }
  /** Aperta os limites da amostra i até o que houver de sólido na pista: paredes, postes e pontas de barreira. */
  _walls(R, world, i) {
    const tx = R.tx[i], tz = R.tz[i], L = this.step * .5 + 2, lim = R.half[i] + WALL_MARGIN; let lo = this.lo[i], hi = this.hi[i];
    world.colliders.query(R.x[i], R.z[i], lim + 1, R.y[i] + .35, R.y[i] + 1.1, it => {
      if (it.prop && it.prop.breakable) return; let a, b;
      if (it.seg) {
        const x0 = it.x0 - R.x[i], z0 = it.z0 - R.z[i], x1 = it.x1 - R.x[i], z1 = it.z1 - R.z[i], s0 = x0 * tx + z0 * tz, s1 = x1 * tx + z1 * tz, l0 = x0 * -tz + z0 * tx, l1 = x1 * -tz + z1 * tx; if (Math.max(s0, s1) < -L || Math.min(s0, s1) > L) return;
        const d = s1 - s0, at = s => Math.abs(d) < 1e-6 ? 0 : clamp((s - s0) / d, 0, 1), p = Math.abs(d) < 1e-6 ? l0 : lerp(l0, l1, at(-L)), q = Math.abs(d) < 1e-6 ? l1 : lerp(l0, l1, at(L)); a = Math.min(p, q); b = Math.max(p, q);
      } else { const x = it.x - R.x[i], z = it.z - R.z[i], s = x * tx + z * tz, l = x * -tz + z * tx; if (Math.abs(s) > L + it.r) return; a = l - it.r; b = l + it.r; }
      if (a > lim || b < -lim || (a < -lim && b > lim)) return; if (a + b < 0) lo = Math.max(lo, b + WALL_MARGIN); else hi = Math.min(hi, a - WALL_MARGIN);
    });
    if (lo > hi) lo = hi = (lo + hi) / 2; this.lo[i] = lo; this.hi[i] = hi;
  }
  _relax(R) {
    const n = this.n, o = this.off, X = this.x, Z = this.z, lo = this.lo, hi = this.hi, put = i => { X[i] = R.x[i] - R.tz[i] * o[i]; Z[i] = R.z[i] + R.tx[i] * o[i]; };
    for (let i = 0; i < n; i++) put(i);
    for (const st of STRIDES) {
      if (n < st * 6) continue; const eps = .02 * st, iters = st > 1 ? 70 : 90;
      for (let it = 0; it < iters; it++) for (let q = 0; q < n; q += st) {
        const i = it & 1 ? q : n - 1 - (n - 1) % st - q; if (i < 0) continue; if (!this.closed && (i < st * 2 || i >= n - st * 2)) continue;
        const a = R.wrapI(i - st), b = R.wrapI(i + st), c = R.wrapI(i - 2 * st), d = R.wrapI(i + 2 * st), w = 6 + 2 * eps;
        const px = ((4 + eps) * (X[a] + X[b]) - X[c] - X[d]) / w - R.x[i], pz = ((4 + eps) * (Z[a] + Z[b]) - Z[c] - Z[d]) / w - R.z[i];
        const v = px * -R.tz[i] + pz * R.tx[i]; o[i] = clamp(o[i] + (v - o[i]) * 1.15, lo[i], hi[i]); put(i);
      }
      if (st > 1) for (let q = 0; q < n; q += st) { const b = q + st < n ? q + st : this.closed ? 0 : n - 1, len = q + st < n ? st : n - q; for (let k = 1; k < len; k++) { const i = q + k; o[i] = clamp(lerp(o[q], o[b], k / len), lo[i], hi[i]); put(i); } }
    }
  }
  _derive(R) {
    const n = this.n, { x, z, k, ds, tx, tz, grade, kv } = this, raw = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = R.wrapI(i - 1), b = R.wrapI(i + 1), dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz) || 1; tx[i] = dx / l; tz[i] = dz / l; ds[i] = Math.hypot(x[b] - x[i], z[b] - z[i]) || this.step; }
    for (let i = 0; i < n; i++) { const a = R.wrapI(i - 1), b = R.wrapI(i + 1), l = ds[a] + ds[i]; raw[i] = (tx[a] * tz[b] - tz[a] * tx[b]) / Math.max(1, l); }
    for (let i = 0; i < n; i++) k[i] = (raw[R.wrapI(i - 1)] + 2 * raw[i] + raw[R.wrapI(i + 1)]) / 4;
    for (let i = 0; i < n; i++) { const a = R.wrapI(i - 2), b = R.wrapI(i + 2); grade[i] = (R.y[b] - R.y[a]) / (4 * this.step); }
    for (let i = 0; i < n; i++) { const a = R.wrapI(i - 3), b = R.wrapI(i + 3); kv[i] = (grade[b] - grade[a]) / (6 * this.step); }
  }
}

/**
 * Perfil de velocidade (m/s) da linha para um carro. lim: { lat (m/s², número ou função da velocidade), brake (m/s²), drag (1/m), top, loose? (0..1, imunidade a piso solto) }
 * Curva limita por aderência (com alívio em lombadas), depois a frenagem é propagada de trás para a frente.
 */
export function speedProfile(line, lim, out = new Float32Array(line.n)) {
  const n = line.n, R = line.route, { k, kv, grade, ds, grip } = line, f = typeof lim.lat === 'function' ? lim.lat : () => lim.lat, T = TABLE, loose = (lim.loose || 0) * .6; for (let i = 0; i < T.length; i++) T[i] = f(i * 2);
  const lat = v => { const q = Math.min(v / 2, T.length - 1.001), i = q | 0; return T[i] + (T[i + 1] - T[i]) * (q - i); };
  for (let i = 0; i < n; i++) {
    const c = Math.abs(k[i]), g = lerp(grip[i], 1, loose), bump = clamp(kv[i], -.02, .008); let v = lim.top; if (c > 4e-4 || bump < 0) { v = Math.min(v, 30); for (let it = 0; it < 4; it++) { const a = lat(v) * g, q = c - a / G * bump; v = q > 1e-5 ? (v + Math.min(lim.top, Math.sqrt(a / q))) / 2 : (v + lim.top) / 2; } const a = lat(v) * g, q = c - a / G * bump; v = q > 1e-5 ? Math.sqrt(a / q) : lim.top; }
    if (kv[i] < -1e-4) v = Math.min(v, Math.sqrt(1.1 * G / -kv[i])); out[i] = Math.min(lim.top, v);
  }
  for (let q = line.closed ? 2 * n - 1 : n - 2; q >= 0; q--) {
    const i = q % n, j = R.wrapI(i + 1), v = out[j]; if (v >= out[i]) continue;
    const g = lerp(grip[i], 1, loose), used = Math.min(1, v * v * Math.abs(k[i]) / (lat(v) * g)), a = lim.brake * g * Math.sqrt(1 - used * used * .9) + lim.drag * v * v + grade[i] * G; out[i] = Math.min(out[i], Math.sqrt(v * v + 2 * Math.max(1, a) * ds[i]));
  }
  return out;
}
const TABLE = new Float32Array(64);
