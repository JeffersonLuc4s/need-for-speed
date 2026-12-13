// Superfícies paramétricas da carroceria: curvas monótonas, "cintas" horizontais (frente → lateral → traseira) e chapas vistas de cima.
const slopes = (t, v, hard, n, get) => { // PCHIP: derivadas à esquerda e à direita de cada nó
  const L = new Float64Array(n), R = new Float64Array(n), d = new Float64Array(Math.max(1, n - 1)); for (let i = 0; i < n - 1; i++) d[i] = (get(i + 1) - get(i)) / ((t[i + 1] - t[i]) || 1e-9);
  for (let i = 0; i < n; i++) {
    if (i === 0) L[i] = R[i] = d[0] || 0; else if (i === n - 1) L[i] = R[i] = d[n - 2]; else if (hard && hard[i]) { L[i] = d[i - 1]; R[i] = d[i]; }
    else { const a = d[i - 1], b = d[i]; if (a * b <= 0) L[i] = R[i] = 0; else { const h0 = t[i] - t[i - 1], h1 = t[i + 1] - t[i], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; L[i] = R[i] = (w1 + w2) / (w1 / a + w2 / b); } }
  }
  return [L, R];
};
/** Curva y(t) por pontos [t, y, quina?] ou constante. Fora do intervalo prolonga em linha reta suave. */
export function curve(p) {
  if (typeof p === 'function') return p; if (typeof p === 'number') return () => p;
  const n = p.length, t = p.map(q => q[0]), v = p.map(q => q[1]), [L, R] = slopes(t, v, p.map(q => q[2]), n, i => v[i]);
  return x => {
    if (n === 1) return v[0]; if (x <= t[0]) return v[0] + (x - t[0]) * R[0]; if (x >= t[n - 1]) return v[n - 1] + (x - t[n - 1]) * L[n - 1];
    let i = 0; while (x > t[i + 1]) i++; const h = t[i + 1] - t[i], u = (x - t[i]) / h, w = 1 - u; return v[i] * (1 + 2 * u) * w * w + R[i] * h * u * w * w + v[i + 1] * u * u * (3 - 2 * u) - L[i + 1] * h * u * u * w;
  };
}
export const bump = u => { u = Math.abs(u); return u >= 1 ? 0 : (1 - u * u) ** 2; };
export const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Cinta: pilha de contornos horizontais. s: 0 = centro da frente, 1 = início da lateral, 2 = fim da lateral, 3 = centro da traseira. v: 0 = base … 1 = topo.
 * rows[k] = { v, hard, f:[z, y], r:[z, y], zf, zr, x:z=>m, y:z=>m, a:[frente, traseira], b:[frente, traseira] }. a/b: quanto a frente fica reta e quanto a lateral avança na quina.
 * lid(x, z) fixa a altura da última linha (encaixe com a chapa de cima); foot(x, z) a da primeira. push(x, y, z) → deslocamento lateral (alargadores).
 */
export class Wrap {
  constructor(o) {
    Object.assign(this, o); this.K = this.rows.length; this.t = this.rows.map(r => r.v); this.hard = this.rows.map(r => r.hard); this.memo = new Map();
    const m = this.rows[this.rows.length >> 1], w = m.x((m.zf + m.zr) / 2); this.Lf = (w + m.zf - m.f[0]) * .86; this.Lr = (w + m.r[0] - m.zr) * .86; this.Ls = m.zr - m.zf; this.H = o.H || .62; this.bands = [0, ...this.rows.filter(r => r.hard).map(r => r.v), 1];
  }
  row(k, s, o) {
    const R = this.rows[k];
    if (s >= 1 && s <= 2) { const z = R.zf + (R.zr - R.zf) * (s - 1); o[0] = R.x(z); o[1] = R.y(z); o[2] = z; }
    else {
      const fr = s < 1, t = fr ? s : 3 - s, z1 = fr ? R.zf : R.zr, e = fr ? R.f : R.r, i = fr ? 0 : 1, x1 = R.x(z1), y1 = R.y(z1), q = 1 - t, dx = (R.x(z1 + .01) - R.x(z1 - .01)) / .02, dy = (R.y(z1 + .01) - R.y(z1 - .01)) / .02, h = (z1 - e[0]) * R.b[i];
      const b0 = q * q * q, b1 = 3 * q * q * t, b2 = 3 * q * t * t, b3 = t * t * t; o[0] = b1 * R.a[i] * x1 + b2 * (x1 - dx * h) + b3 * x1; o[1] = (b0 + b1) * e[1] + b2 * (y1 - dy * h) + b3 * y1; o[2] = (b0 + b1) * e[0] + b2 * (z1 - h) + b3 * z1;
      if (this.bow && i === 0) o[2] += this.bow * (o[0] / x1) ** 2 * q; if (this.bowR && i === 1) o[2] -= this.bowR * (o[0] / x1) ** 2 * q;
    }
    if (k === this.K - 1 && this.lid) o[1] = this.lid(o[0], o[2]); if (k === 0 && this.foot) o[1] = this.foot(o[0], o[2]);
  }
  at(s) {
    let c = this.memo.get(s); if (c) return c; const K = this.K, P = new Float64Array(K * 3), q = [0, 0, 0]; for (let k = 0; k < K; k++) { this.row(k, s, q); P[k * 3] = q[0]; P[k * 3 + 1] = q[1]; P[k * 3 + 2] = q[2]; }
    c = { P, m: [0, 1, 2].map(j => slopes(this.t, null, this.hard, K, i => P[i * 3 + j])) }; this.memo.set(s, c); return c;
  }
  p(s, v, o = [0, 0, 0]) {
    const c = this.at(s), t = this.t, K = this.K; let i = 0; while (i < K - 2 && v > t[i + 1]) i++; const h = t[i + 1] - t[i], u = (v - t[i]) / h, w = 1 - u, A = (1 + 2 * u) * w * w, B = h * u * w * w, C = u * u * (3 - 2 * u), D = h * u * u * w;
    if (u >= 0 && u <= 1) for (let j = 0; j < 3; j++) o[j] = c.P[i * 3 + j] * A + c.m[j][1][i] * B + c.P[i * 3 + 3 + j] * C - c.m[j][0][i + 1] * D; else for (let j = 0; j < 3; j++) o[j] = u < 0 ? c.P[i * 3 + j] + (v - t[i]) * c.m[j][1][i] : c.P[i * 3 + 3 + j] + (v - t[i + 1]) * c.m[j][0][i + 1];
    if (this.push) o[0] += this.push(o[0], o[1], o[2]); return o;
  }
  /** Normal para fora; a faixa [lo, hi] de v mantém a derivada do lado certo do vinco. */
  n(s, v, o = [0, 0, 0], lo = 0, hi = 1) {
    const e = 4e-3, v0 = Math.max(lo + 1e-4, v - e), v1 = Math.min(hi - 1e-4, v + e), s0 = Math.max(0, s - e), s1 = Math.min(3, s + e), a = this.p(s0, v, A0), b = this.p(s1, v, B0), c = this.p(s, v0, C0), d = this.p(s, v1, D0);
    let sx = b[0] - a[0], sy = b[1] - a[1], sz = b[2] - a[2]; const ux = d[0] - c[0], uy = d[1] - c[1], uz = d[2] - c[2]; if (s < 1e-6 || s > 3 - 1e-6) { sy = sz = 0; sx = s < 1 ? 1 : -1; }
    const x = uy * sz - uz * sy, y = uz * sx - ux * sz, z = ux * sy - uy * sx, l = Math.hypot(x, y, z) || 1; o[0] = x / l; o[1] = y / l; o[2] = z / l; return o;
  }
  band(v) { const b = this.bands; let i = 0; while (i < b.length - 2 && v > b[i + 1]) i++; return i; }
  // domínio métrico (m) para a triangulação
  sig(s) { return s < 1 ? s * this.Lf : s <= 2 ? this.Lf + (s - 1) * this.Ls : this.Lf + this.Ls + (s - 2) * this.Lr; }
  uns(g) { return g < this.Lf ? g / this.Lf : g <= this.Lf + this.Ls ? 1 + (g - this.Lf) / this.Ls : 2 + (g - this.Lf - this.Ls) / this.Lr; }
  d(s, v) { return [this.sig(s), v * this.H]; }
  /** (s, v) do ponto cuja projeção nos eixos i, j (0 x, 1 y, 2 z) é (a, b), dentro de s0..s1. */
  inv(i, j, a, b, s0, s1) {
    let bs = s0, bv = .5, best = 1e9; const q = this.q ||= [0, 0, 0]; for (let m = 0; m <= 14; m++) for (let n = 0; n <= 8; n++) { const s = s0 + (s1 - s0) * m / 14; this.p(s, n / 8, q); const e = (q[i] - a) ** 2 + (q[j] - b) ** 2; if (e < best) { best = e; bs = s; bv = n / 8; } }
    for (let it = 0; it < 14; it++) {
      const c = this.p(bs, bv, [0, 0, 0]), es = 1e-3, p = this.p(bs + es, bv, [0, 0, 0]), r = this.p(bs, bv + es, [0, 0, 0]), A = (p[i] - c[i]) / es, B = (r[i] - c[i]) / es, C = (p[j] - c[j]) / es, D = (r[j] - c[j]) / es, det = A * D - B * C, fx = a - c[i], fy = b - c[j]; if (Math.abs(det) < 1e-7 || fx * fx + fy * fy < 1e-12) break;
      bs = Math.max(s0, Math.min(s1, bs + Math.max(-.2, Math.min(.2, (fx * D - fy * B) / det)))); bv = Math.max(-.3, Math.min(1.2, bv + Math.max(-.2, Math.min(.2, (fy * A - fx * C) / det))));
    }
    return [bs, bv];
  }
  front(x, y) { return this.inv(0, 1, x, y, 0, 1); }
  rear(x, y) { return this.inv(0, 1, x, y, 2, 3); }
  side(z, y) { return this.inv(2, 1, z, y, .35, 2.65); }
}
const A0 = [0, 0, 0], B0 = [0, 0, 0], C0 = [0, 0, 0], D0 = [0, 0, 0];

/** Normal de uma chapa y = f(x, z). */
export function capNormal(f, x, z, o = [0, 0, 0]) { const e = .006, gx = x < 1e-6 ? 0 : (f(x + e, z) - f(x - e, z)) / (2 * e), gz = (f(x, z + e) - f(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); o[0] = -gx / l; o[1] = 1 / l; o[2] = -gz / l; return o; }
