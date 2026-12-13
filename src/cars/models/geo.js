// Acumulador de malhas por material, com espelhamento, e sólidos auxiliares (torno, varredura, loft).
import { bodyUV, swatchUV } from './atlas.js';
const REG = ['', 'side', 'top', 'front', 'rear', 'uv'], WHITE = [1, 1, 1];

export class Geo {
  constructor() { this.g = {}; this.mir = true; this.seams = []; this.to('paint'); }
  /** Grupo atual: paint, dark, chrome, glass, lens, head, tail. Triângulos emitidos com mir = true ganham o gêmeo do outro lado. */
  to(name) { this.c = this.g[name] ||= { name, p: [], n: [], c: [], u: [], r: [], i: [], i1: [] }; return this; }
  v(p, n, col = WHITE, ao = 1, reg = 0, u = 0, v = 0) { const c = this.c, i = c.r.length; c.p.push(p[0], p[1], p[2]); c.n.push(n[0], n[1], n[2]); c.c.push(col[0], col[1], col[2], ao); c.u.push(u, v); c.r.push(reg); return i; }
  tri(a, b, d) { (this.mir ? this.c.i : this.c.i1).push(a, b, d); }
  seam(i) { this.seams.push(this.c, i); }
  /** Quad plano virado para `hint`. uv opcional: [[u,v]×4]. */
  quad(A, B, C, D, hint, col, ao, reg = 0, uv) {
    const ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], wx = D[0] - B[0], wy = D[1] - B[1], wz = D[2] - B[2]; let n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx]; const l = Math.hypot(...n); if (l < 1e-10) return; const f = n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0 ? -1 : 1; n = n.map(x => x / l * f);
    const q = [A, B, C, D].map((p, i) => this.v(p, n, col, ao, uv ? 5 : reg, uv ? uv[i][0] : 0, uv ? uv[i][1] : 0)); if (f > 0) { this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]); } else { this.tri(q[0], q[2], q[1]); this.tri(q[0], q[3], q[2]); }
  }
  /** Malha solta com normais automáticas: arestas mais abertas que `deg` viram vinco. closed: garante faces para fora. uv(p, n) → [reg, u, v]. */
  solid(P, T, { col, ao = 1, deg = 38, closed = true, reg = 0, uv, hint } = {}) {
    const nt = T.length / 3, fn = []; let vol = 0; for (let t = 0; t < nt; t++) { const a = P[T[t * 3]], b = P[T[t * 3 + 1]], c = P[T[t * 3 + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; fn.push(n); vol += a[0] * n[0] + a[1] * n[1] + a[2] * n[2]; }
    let s = 1; if (closed && vol < 0) s = -1; if (hint) { let d = 0; for (const n of fn) d += n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2]; s = d < 0 ? -1 : 1; }
    const by = new Map(), key = p => Math.round(p[0] * 2e4) + ',' + Math.round(p[1] * 2e4) + ',' + Math.round(p[2] * 2e4), cs = Math.cos(deg * Math.PI / 180), L = fn.map(n => Math.hypot(...n)); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const q = key(P[T[t * 3 + k]]); if (!by.has(q)) by.set(q, []); by.get(q).push(t); }
    const made = new Map(); for (let t = 0; t < nt; t++) {
      if (L[t] < 1e-12) continue; const id = []; for (let k = 0; k < 3; k++) {
        const vi = T[t * 3 + k], p = P[vi], q = key(p); let x = 0, y = 0, z = 0; for (const o of by.get(q)) if (L[o] > 1e-12 && (fn[o][0] * fn[t][0] + fn[o][1] * fn[t][1] + fn[o][2] * fn[t][2]) / (L[o] * L[t]) > cs) { x += fn[o][0]; y += fn[o][1]; z += fn[o][2]; } const l = Math.hypot(x, y, z) * s || 1, n = [x / l, y / l, z / l], mk = q + '|' + Math.round(n[0] * 50) + ',' + Math.round(n[1] * 50) + ',' + Math.round(n[2] * 50) + (uv ? '|' + vi : '');
        let i = made.get(mk); if (i === undefined) { const e = uv ? uv(p, n, vi) : [reg, 0, 0]; made.set(mk, i = this.v(p, n, typeof col === 'function' ? col(p, n, vi) : col, typeof ao === 'function' ? ao(p, n) : ao, e[0], e[1], e[2])); } id.push(i);
      } if (s > 0) this.tri(id[0], id[1], id[2]); else this.tri(id[0], id[2], id[1]);
    }
  }
  /** Loft entre laços com o mesmo número de pontos. */
  loft(loops, o = {}) {
    const n = loops[0].length, P = loops.flat(), T = [], m = o.open ? n - 1 : n; for (let i = 0; i + 1 < loops.length; i++) for (let j = 0; j < m; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; T.push(a, b, d, a, d, c); }
    if (!o.open && o.caps !== false) for (const [b, f] of [[0, 1], [(loops.length - 1) * n, -1]]) for (let j = 1; j + 1 < n; j++) f > 0 ? T.push(b, b + j + 1, b + j) : T.push(b, b + j, b + j + 1); this.solid(P, T, { closed: !o.open, ...o });
  }
  /** Caixa com base em eixos próprios. r: chanfro. */
  box(c, s, o = {}) {
    const [x, y, z] = c, [a, b, d] = s.map(v => v / 2), r = Math.min(o.r ?? 0, a * .9, b * .9, d * .9), M = o.m || (p => p), ring = (yy, k) => { const A = a - k, D = d - k, q = r; return q ? [[A, D - q], [A - q, D], [q - A, D], [-A, D - q], [-A, q - D], [q - A, -D], [A - q, -D], [A, q - D]].map(p => M([x + p[0], y + yy, z + p[1]])) : [[A, D], [-A, D], [-A, -D], [A, -D]].map(p => M([x + p[0], y + yy, z + p[1]])); };
    this.loft(r ? [ring(-b, r), ring(-b + r, 0), ring(b - r, 0), ring(b, r)] : [ring(-b, 0), ring(b, 0)], o);
  }
  /** Torno em torno do eixo `ax` a partir de `c`: prof = [[raio, avanço]…]. */
  lathe(c, ax, prof, seg = 12, o = {}) {
    const l = Math.hypot(...ax), w = ax.map(x => x / l), h = Math.abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let u = [h[1] * w[2] - h[2] * w[1], h[2] * w[0] - h[0] * w[2], h[0] * w[1] - h[1] * w[0]]; const lu = Math.hypot(...u); u = u.map(x => x / lu); const t = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    const loops = prof.map(([r, d]) => { const q = []; for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, C = Math.cos(a) * r, S = Math.sin(a) * r * (o.sq || 1); q.push([0, 1, 2].map(k => c[k] + w[k] * d + u[k] * C + t[k] * S)); } return q; }); this.loft(loops, { closed: false, caps: false, hint: o.hint, ...o });
  }
  /** Varredura de uma seção [[lado, cima]…] ao longo de um caminho; up(i) ou vetor fixo. Pontas fechadas. */
  sweep(path, sec, o = {}) {
    const n = path.length, loops = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)]; let f = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...f) || 1; f = f.map(x => x / l); const U = o.up ? (typeof o.up === 'function' ? o.up(i) : o.up) : [0, 1, 0]; let r = [f[1] * U[2] - f[2] * U[1], f[2] * U[0] - f[0] * U[2], f[0] * U[1] - f[1] * U[0]]; const lr = Math.hypot(...r) || 1; r = r.map(x => x / lr); const t = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], k = o.scale ? o.scale(i) : 1; return sec.map(s => [0, 1, 2].map(j => p[j] + r[j] * s[0] * k + t[j] * s[1] * k)); }); this.loft(loops, o);
  }
  tube(path, r, o = {}) { const n = o.seg || 6, sec = []; for (let i = 0; i < n; i++) sec.push([Math.cos(i / n * Math.PI * 2) * r, Math.sin(i / n * Math.PI * 2) * r]); this.sweep(path, sec, { deg: 60, ...o }); }

  /** Costura: normais médias onde superfícies vizinhas se encontram com ângulo suave. */
  weld(cos = .42) {
    const B = new Map(), s = this.seams; for (let k = 0; k < s.length; k += 2) { const c = s[k], i = s[k + 1], q = [0, 1, 2].map(j => Math.round(c.p[i * 3 + j] * 5e3)).join(); if (!B.has(q)) B.set(q, []); B.get(q).push([c, i, c.n[i * 3], c.n[i * 3 + 1], c.n[i * 3 + 2]]); }
    for (const b of B.values()) if (b.length > 1) for (const e of b) { let x = 0, y = 0, z = 0; for (const f of b) if (e[2] * f[2] + e[3] * f[3] + e[4] * f[4] > cos) { x += f[2]; y += f[3]; z += f[4]; } const l = Math.hypot(x, y, z) || 1; e[0].n.splice(e[1] * 3, 3, x / l, y / l, z / l); } this.seams = [];
  }
  /** → { grupo: { positions, normals, uvs, colors, indices } } com o lado esquerdo espelhado. */
  finish(box, only) {
    this.weld(); const out = {}, none = swatchUV('none'), q = [0, 0]; for (const [name, c] of Object.entries(this.g)) {
      if (only && !only.includes(name) || !(c.i.length + c.i1.length)) continue; const nv = c.r.length, map = new Int32Array(nv).fill(-1); let m = nv; for (const i of c.i) if (map[i] < 0) map[i] = m++;
      const P = new Float32Array(m * 3), N = new Float32Array(m * 3), U = new Float32Array(m * 2), C = new Uint8Array(m * 4), I = new Uint32Array(c.i.length * 2 + c.i1.length);
      const put = (i, j, f) => { const x = c.p[i * 3] * f, y = c.p[i * 3 + 1], z = c.p[i * 3 + 2]; let a = c.n[i * 3] * f; if (x === 0 && c.r[i] && c.r[i] < 5) a = 0; P[j * 3] = x; P[j * 3 + 1] = y; P[j * 3 + 2] = z; N[j * 3] = a; N[j * 3 + 1] = c.n[i * 3 + 1]; N[j * 3 + 2] = c.n[i * 3 + 2]; for (let k = 0; k < 4; k++) C[j * 4 + k] = Math.max(0, Math.min(255, Math.round(c.c[i * 4 + k] * 255))); const r = c.r[i]; if (r === 5) { U[j * 2] = c.u[i * 2]; U[j * 2 + 1] = c.u[i * 2 + 1]; } else if (r && box) { bodyUV(box, REG[r], x || f * 1e-9, y, z, q); U[j * 2] = q[0]; U[j * 2 + 1] = q[1]; } else { U[j * 2] = none[0]; U[j * 2 + 1] = none[1]; } };
      for (let i = 0; i < nv; i++) { put(i, i, 1); if (map[i] >= 0) put(i, map[i], -1); } let k = 0; for (let t = 0; t < c.i.length; t += 3) { const [a, b, d] = [c.i[t], c.i[t + 1], c.i[t + 2]]; I[k++] = a; I[k++] = b; I[k++] = d; I[k++] = map[a]; I[k++] = map[d]; I[k++] = map[b]; } I.set(c.i1, k);
      out[name] = { positions: P, normals: N, uvs: U, colors: C, indices: I };
    } return out;
  }
}
