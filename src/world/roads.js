// Superfície das vias: junções recortadas, contornos (guia a guia), calçadas, taludes de borda e a malha de colisão.
// Tudo nasce de uma única descrição: cada braço de junção é cortado onde as guias se encontram, o miolo vira um polígono
// triangulado, e o lado de fora da pista é percorrido em CADEIAS fechadas (o contorno de cada quadra).
import { clamp, lerp, smoothstep, segIntersect, segT } from '../core/math.js';
import { hash2, RNG } from '../core/rng.js';
import { ROAD, districtAt } from './mapdata.js';
import { MeshBuilder, KIND } from '../core/meshbuilder.js';
import { TEX, TEX_M } from './texnames.js';

export const SURF = { ASPHALT: 0, CONCRETE: 1, SIDEWALK: 2, GRASS: 3, DIRT: 4, SAND: 5, WATER: 6, METAL: 7 };
export const CURB = 0.14;            // altura da guia
export const FACE = 0.05;            // recuo do topo da guia
const DEG = Math.PI / 180, ZEBRA = new Set(['centro', 'neon', 'orla']);
export const edgeSurface = e => e.cls === 'dirt' ? SURF.DIRT : e.cls === 'port' || e.cls === 'runway' ? SURF.CONCRETE : SURF.ASPHALT;

// ---------- amostragem de arestas ----------
const L = { i: 0, t: 0 };
/** Segmento e fração de uma posição s na aresta (em L.i, L.t). */
export function locate(e, s) {
  s = clamp(s, 0, e.len); let i = Math.min(e.n - 2, Math.floor(s / e.len * (e.n - 1)));
  while (i > 0 && e.s[i] > s) i--; while (i < e.n - 2 && e.s[i + 1] < s) i++;
  L.i = i; L.t = clamp((s - e.s[i]) / (e.s[i + 1] - e.s[i]), 0, 1); return L;
}
/** Ponto da aresta em s, deslocado `off` m para a direita do sentido a→b. g = inclinação dy/ds. */
export function edgePoint(e, s, off = 0, o = {}) {
  const { i, t } = locate(e, s), j = i + 1;
  o.x = lerp(e.x[i] - e.tz[i] * off, e.x[j] - e.tz[j] * off, t); o.z = lerp(e.z[i] + e.tx[i] * off, e.z[j] + e.tx[j] * off, t); o.y = lerp(e.y[i], e.y[j], t);
  const tx = lerp(e.tx[i], e.tx[j], t), tz = lerp(e.tz[i], e.tz[j], t), l = Math.hypot(tx, tz) || 1; o.tx = tx / l; o.tz = tz / l;
  o.g = lerp(e.g[i], e.g[j], t); o.i = t < .5 ? i : j; return o;
}

// ---------- malha de colisão: triângulos em grade ----------
const GC = 8, GX0 = -3400, GZ0 = -3000, GNX = 850, GNZ = 700;
export class Soup {
  constructor() { this.nv = 0; this.nt = 0; this.v = new Float32Array(5 << 17); this.ix = new Uint32Array(3 << 18); this.surf = new Uint8Array(1 << 18); this.edge = new Int16Array(1 << 18); this.hint = new Uint16Array(1 << 18); this.grow = (a, n) => { const b = new a.constructor(n); b.set(a); return b; }; }
  /** gx, gz: inclinação da superfície (dy/dx, dy/dz) usada na suavização. */
  vert(x, y, z, gx = 0, gz = 0) { const k = this.nv * 5; if (k + 5 > this.v.length) this.v = this.grow(this.v, this.v.length * 2); const v = this.v; v[k] = x; v[k + 1] = y; v[k + 2] = z; v[k + 3] = gx; v[k + 4] = gz; return this.nv++; }
  /** surf < 8: superfície; +8 = faceta plana (talude, guia), sem suavização. */
  tri(a, b, c, surf, edge, hint) {
    const t = this.nt; if (t === this.surf.length) { const n = t * 2; this.ix = this.grow(this.ix, n * 3); this.surf = this.grow(this.surf, n); this.edge = this.grow(this.edge, n); this.hint = this.grow(this.hint, n); }
    this.ix[t * 3] = a; this.ix[t * 3 + 1] = b; this.ix[t * 3 + 2] = c; this.surf[t] = surf; this.edge[t] = edge; this.hint[t] = hint; this.nt++;
  }
  bake() {
    const { v, ix, nt } = this, p = this.p = new Float32Array(nt * 9), start = this.start = new Uint32Array(GNX * GNZ + 1), box = new Int16Array(nt * 4);
    for (let t = 0; t < nt; t++) {
      const a = ix[t * 3] * 5, b = ix[t * 3 + 1] * 5, c = ix[t * 3 + 2] * 5, ax = v[a], az = v[a + 2], bx = v[b], bz = v[b + 2], cx = v[c], cz = v[c + 2], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), q = t * 9;
      if (Math.abs(d) < 1e-5) { box[t * 4 + 1] = -1; continue; }
      p[q] = cx; p[q + 1] = cz; p[q + 2] = (bz - cz) / d; p[q + 3] = (cx - bx) / d; p[q + 4] = (cz - az) / d; p[q + 5] = (ax - cx) / d;
      const ya = v[a + 1] - v[c + 1], yb = v[b + 1] - v[c + 1]; p[q + 6] = v[c + 1]; p[q + 7] = ya * p[q + 2] + yb * p[q + 4]; p[q + 8] = ya * p[q + 3] + yb * p[q + 5];
      const x0 = box[t * 4] = clamp(Math.floor((Math.min(ax, bx, cx) - GX0) / GC), 0, GNX - 1), x1 = box[t * 4 + 1] = clamp(Math.floor((Math.max(ax, bx, cx) - GX0) / GC), 0, GNX - 1), z0 = box[t * 4 + 2] = clamp(Math.floor((Math.min(az, bz, cz) - GZ0) / GC), 0, GNZ - 1), z1 = box[t * 4 + 3] = clamp(Math.floor((Math.max(az, bz, cz) - GZ0) / GC), 0, GNZ - 1);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) start[i * GNZ + j + 1]++;
    }
    for (let i = 0; i < GNX * GNZ; i++) start[i + 1] += start[i];
    const at = start.slice(), list = this.list = new Uint32Array(start[GNX * GNZ]);
    for (let t = 0; t < nt; t++) for (let i = box[t * 4]; i <= box[t * 4 + 1]; i++) for (let j = box[t * 4 + 2]; j <= box[t * 4 + 3]; j++) list[at[i * GNZ + j]++] = t;
    this.v = this.v.slice(0, this.nv * 5); this.ix = ix.slice(0, nt * 3); this.surf = this.surf.slice(0, nt); this.edge = this.edge.slice(0, nt); this.hint = this.hint.slice(0, nt); return this;
  }
  /** Triângulo mais alto com y <= yMax sob (x,z), ou -1. Altura e inclinação ficam em hy, hgx, hgz. */
  find(x, z, yMax) {
    const cx = (x - GX0) / GC | 0, cz = (z - GZ0) / GC | 0; if (cx < 0 || cz < 0 || cx >= GNX || cz >= GNZ) return -1;
    const c = cx * GNZ + cz, p = this.p, list = this.list; let bt = -1, by = -1e9;
    for (let k = this.start[c], e = this.start[c + 1]; k < e; k++) {
      const t = list[k], q = t * 9, dx = x - p[q], dz = z - p[q + 1], u = p[q + 2] * dx + p[q + 3] * dz; if (u < -1e-3 || u > 1.001) continue;
      const w = p[q + 4] * dx + p[q + 5] * dz; if (w < -1e-3 || u + w > 1.001) continue;
      const y = p[q + 6] + p[q + 7] * dx + p[q + 8] * dz; if (y > by && y <= yMax) { by = y; bt = t; }
    }
    if (bt < 0) return -1;
    const q = bt * 9; this.hgx = p[q + 7]; this.hgz = p[q + 8];
    if (this.surf[bt] < 8) { // correção quadrática: segue a curva vertical entre vértices e dá normais contínuas
      const v = this.v, i = bt * 3, a = this.ix[i] * 5, b = this.ix[i + 1] * 5, d = this.ix[i + 2] * 5, dx = x - p[q], dz = z - p[q + 1], u = p[q + 2] * dx + p[q + 3] * dz, w = p[q + 4] * dx + p[q + 5] * dz, r = 1 - u - w;
      const pl = u * (v[a + 1] + v[a + 3] * (x - v[a]) + v[a + 4] * (z - v[a + 2])) + w * (v[b + 1] + v[b + 3] * (x - v[b]) + v[b + 4] * (z - v[b + 2])) + r * (v[d + 1] + v[d + 3] * dx + v[d + 4] * dz);
      by += clamp((pl - by) * .5, -.02, .02); this.hgx = u * v[a + 3] + w * v[b + 3] + r * v[d + 3]; this.hgz = u * v[a + 4] + w * v[b + 4] + r * v[d + 4];
    }
    this.hy = by; return bt;
  }
}

// ---------- triangulação de polígono simples (orelhas + trocas de Delaunay) ----------
export function triangulate(P) {
  const n = P.length, X = P.map(p => p.x), Z = P.map(p => p.z), cr = (a, b, c) => (X[b] - X[a]) * (Z[c] - Z[a]) - (Z[b] - Z[a]) * (X[c] - X[a]), I = [...P.keys()], T = [];
  let area = 0; for (let i = 0, j = n - 1; i < n; j = i++) area += X[j] * Z[i] - X[i] * Z[j]; if (area < 0) I.reverse();
  while (I.length > 3) {
    let best = -1, bq = -Infinity;
    for (let i = 0; i < I.length; i++) {
      const a = I[(i + I.length - 1) % I.length], b = I[i], c = I[(i + 1) % I.length], k = cr(a, b, c); if (k <= 1e-7) continue;
      let ok = true; for (const q of I) { if (q === a || q === b || q === c) continue; if (cr(a, b, q) >= -1e-9 && cr(b, c, q) >= -1e-9 && cr(c, a, q) >= -1e-9 && !(X[q] === X[a] && Z[q] === Z[a]) && !(X[q] === X[c] && Z[q] === Z[c])) { ok = false; break; } }
      if (!ok) continue;
      const l = Math.max((X[a] - X[b]) ** 2 + (Z[a] - Z[b]) ** 2, (X[c] - X[b]) ** 2 + (Z[c] - Z[b]) ** 2, (X[a] - X[c]) ** 2 + (Z[a] - Z[c]) ** 2), ql = k / l; if (ql > bq) { bq = ql; best = i; }
    }
    if (best < 0) { best = 0; let m = Infinity; for (let i = 0; i < I.length; i++) { const k = Math.abs(cr(I[(i + I.length - 1) % I.length], I[i], I[(i + 1) % I.length])); if (k < m) { m = k; best = i; } } I.splice(best, 1); continue; }
    T.push([I[(best + I.length - 1) % I.length], I[best], I[(best + 1) % I.length]]); I.splice(best, 1);
  }
  if (I.length === 3 && cr(I[0], I[1], I[2]) > 1e-7) T.push(I);
  const inC = (a, b, c, d) => { const ax = X[a] - X[d], az = Z[a] - Z[d], bx = X[b] - X[d], bz = Z[b] - Z[d], cx = X[c] - X[d], cz = Z[c] - Z[d]; return (ax * ax + az * az) * (bx * cz - cx * bz) - (bx * bx + bz * bz) * (ax * cz - cx * az) + (cx * cx + cz * cz) * (ax * bz - bx * az) > 1e-6; };
  for (let it = 0, again = true; again && it < 60; it++) {
    again = false; const E = new Map(); T.forEach((t, k) => { for (let i = 0; i < 3; i++) E.set(t[i] * n + t[(i + 1) % 3], k * 3 + i); }); const dirty = new Set();
    for (const [key, v] of E) {
      const a = Math.floor(key / n), b = key % n, w = E.get(b * n + a); if (w === undefined || a > b) continue; const t = v / 3 | 0, s = w / 3 | 0; if (dirty.has(t) || dirty.has(s)) continue;
      const c = T[t][(v % 3 + 2) % 3], d = T[s][(w % 3 + 2) % 3]; if (cr(c, d, b) <= 1e-7 || cr(d, c, a) <= 1e-7 || !inC(a, b, c, d)) continue;
      T[t] = [c, d, b]; T[s] = [d, c, a]; dirty.add(t).add(s); again = true;
    }
  }
  return T;
}

// ---------- alturas: alças e vias que se fundem em ângulo agudo seguem a via principal até se separarem ----------
const slopes = e => { const g = e.g ||= new Float32Array(e.n), m = e.n - 1; for (let i = 0; i <= m; i++) { const a = Math.max(0, i - 1), b = Math.min(m, i + 1); g[i] = (e.y[b] - e.y[a]) / (e.s[b] - e.s[a]); } };
/** Braços do nó em ordem horária (vista de cima): { e, from (sai do nó `a` da aresta), ang }. */
export function nodeArms(net, nd) {
  const arms = [];
  for (const ei of new Set(nd.edges)) { const e = net.edges[ei]; for (const from of [true, false]) if ((from ? e.a : e.b) === nd.idx) { const k = Math.min(e.n - 1, 4), l = e.n - 1, dx = from ? e.x[k] - e.x[0] : e.x[l - k] - e.x[l], dz = from ? e.z[k] - e.z[0] : e.z[l - k] - e.z[l]; arms.push({ e, from, node: nd.idx, ang: Math.atan2(dz, dx) }); } }
  arms.sort((a, b) => a.ang - b.ang); arms.forEach((a, i) => { const b = arms[(i + 1) % arms.length]; a.gap = arms.length < 2 ? 360 : ((b.ang - a.ang) / DEG + 360) % 360; a.next = b; b.prev = a; }); return arms;
}
function conform(net, arms) {
  const n = arms.length, thr = a => arms.some(b => b !== a && b.e.way === a.e.way && Math.abs(Math.abs(((b.ang - a.ang) / DEG + 540) % 360 - 180) - 180) < 20), touched = new Map();
  for (let pass = 0; pass < 2; pass++) for (const A of arms) {
    const B = A.next; if (n < 3 || A.gap > 64 || A === B) continue; const ta = thr(A), tb = thr(B), rank = (a, t) => (t ? 100 : 0) + a.e.half, M = rank(A, ta) >= rank(B, tb) ? A : B, S = M === A ? B : A; if (!!pass === (ta || tb)) continue;
    const m = M.e, e = S.e, lim = m.half + m.walk + e.half + e.walk + 1, reach = Math.min(m.len * .5, 150); let k = 0;
    for (; k < (e.n - 1) * .5; k++) {
      const i = S.from ? k : e.n - 1 - k; let bd = 1e9, by = 0;
      for (let q = 0; q < m.n - 1; q++) { const j = M.from ? q : m.n - 2 - q; if ((M.from ? m.s[j] : m.len - m.s[j + 1]) > reach) break; const t = segT(e.x[i], e.z[i], m.x[j], m.z[j], m.x[j + 1], m.z[j + 1]), d = Math.hypot(lerp(m.x[j], m.x[j + 1], t) - e.x[i], lerp(m.z[j], m.z[j + 1], t) - e.z[i]); if (d < bd) { bd = d; by = lerp(m.y[j], m.y[j + 1], t); } }
      if (bd > lim) break; const od = by - e.y[i]; e.y[i] = by; S.off = od;
    }
    if (!k) continue; const s0 = S.from ? e.s[k - 1] : e.len - e.s[e.n - k], R = Math.min(70, (e.len - s0) * .6); // dilui o ajuste no resto do braço
    for (let q = k; q < e.n; q++) { const i = S.from ? q : e.n - 1 - q, d = (S.from ? e.s[i] : e.len - e.s[i]) - s0; if (d > R) break; e.y[i] += S.off * (1 - smoothstep(0, R, d)); }
    const p = touched.get(e) || [0, 0]; p[S.from ? 0 : 1] = k; touched.set(e, p);
  }
  return touched;
}
function relax(net, e, pin) {
  const C = ROAD[e.cls], { y, n } = e, K = 16 / C.vr, pinned = new Uint8Array(n); for (let i = 0; i < n; i++) if (i < pin[0] || n - 1 - i < pin[1] || e.s[i] < net.nodes[e.a].radius || e.len - e.s[i] < net.nodes[e.b].radius) pinned[i] = 1;
  for (let it = 0; it < 240; it++) {
    const k = Math.min(it < 120 ? [24, 12, 6, 3, 2, 1][it % 6] : 1, n - 1), G = C.grade * 4 * k, mv = (i, v) => { if (!pinned[i]) y[i] += v; };
    for (let q = 0; q < n - k; q++) { const i = it & 1 ? q : n - 1 - k - q, d = y[i + k] - y[i], c = d > G ? (d - G) / 2 : d < -G ? (d + G) / 2 : 0; if (c) { mv(i, pinned[i + k] ? 2 * c : c); mv(i + k, pinned[i] ? -2 * c : -c); } }
    for (let i = 1; i < n - 1; i++) { const c = y[i - 1] - 2 * y[i] + y[i + 1], v = c > K ? c - K : c < -K ? c + K : 0; if (v) { mv(i, v * .3); mv(i - 1, -v * .15); mv(i + 1, -v * .15); } }
  }
}

// ---------- contornos e junções ----------
/** Superfície completa das vias. Lê e ajusta `net` (alturas das alças, extensão dos túneis); não toca em DOM/GL. */
export class RoadSurface {
  /** natural(x,z): altura natural do terreno. */
  constructor(net, natural) {
    this.net = net; const touched = new Map(), arms = this.arms = net.nodes.map(nd => nodeArms(net, nd));
    for (const a of arms) for (const [e, p] of conform(net, a)) { const q = touched.get(e) || [0, 0]; touched.set(e, [Math.max(q[0], p[0]), Math.max(q[1], p[1])]); }
    for (const [e, p] of touched) relax(net, e, p);
    for (const e of net.edges) slopes(e);
    net._markBridges(); this._tunnels(natural); this._decimate(); this._corners(); this._junctions(); this._chains(); this._soup();
  }

  // Estende as bocas dos túneis até onde o morro ainda cobre o tubo; trechos: { e, i0, i1 } (amostras dentro do tubo)
  _tunnels(natural) {
    this.tunnels = [];
    for (const e of this.net.edges) {
      let a = e.tunnel.indexOf(1); if (a < 0) continue; let b = e.tunnel.lastIndexOf(1); const w = e.half + e.walk, cover = i => Math.min(natural(e.x[i], e.z[i]), natural(e.x[i] - e.tz[i] * w, e.z[i] + e.tx[i] * w), natural(e.x[i] + e.tz[i] * w, e.z[i] - e.tx[i] * w)) - e.y[i];
      while (a > 1 && cover(a - 1) > 9) a--; while (b < e.n - 2 && cover(b + 1) > 9) b++;
      for (let i = a; i <= b; i++) { e.tunnel[i] = 1; e.bridge[i] = 0; } this.tunnels.push({ e, i0: a, i1: b });
    }
  }
  // Amostras que a malha usa: pula as que ficam a ~1 cm da corda
  _decimate() {
    for (const e of this.net.edges) {
      const K = [0]; let i = 0;
      while (i < e.n - 1) {
        let j = i + 1;
        for (let c = i + 2; c < Math.min(e.n, i + 5); c++) {
          if (e.bridge[c] !== e.bridge[i] || e.tunnel[c] !== e.tunnel[i]) break; const l = e.s[c] - e.s[i]; let ok = true;
          for (let k = i + 1; k < c && ok; k++) { const t = (e.s[k] - e.s[i]) / l; ok = Math.hypot(lerp(e.x[i], e.x[c], t) - e.x[k], lerp(e.z[i], e.z[c], t) - e.z[k]) < .025 && Math.abs(lerp(e.y[i], e.y[c], t) - e.y[k]) < .012; }
          if (!ok) break; j = c;
        }
        K.push(i = j);
      }
      e.keep = K;
    }
  }
  // Ponto de um braço a `s` m do nó. side: +1 direita / -1 esquerda de quem SAI do nó
  _armPt(a, s, side, o) { const e = a.e, p = edgePoint(e, a.from ? s : e.len - s, (a.from ? side : -side) * e.half, o); if (!a.from) { p.tx = -p.tx; p.tz = -p.tz; p.g = -p.g; } return p; }
  _corners() {
    const P = {}, Q = {};
    for (const arms of this.arms) {
      for (const A of arms) {
        const B = A.next, c = A.corner = { A, B, open: true, sA: 0, sB: 0, g: 180, qA: 0, qB: 0 }; B.cornerL = c; if (arms.length < 2 || A.gap > 172) continue;
        const poly = (a, side) => { const o = [], e = a.e, lim = Math.min(e.len * .46, 130); for (let k = 0; k < e.n; k++) { const i = a.from ? k : e.n - 1 - k, s = a.from ? e.s[i] : e.len - e.s[i]; if (s > lim) break; const p = this._armPt(a, s, side, {}); p.s = s; o.push(p); } return o; }, pa = poly(A, 1), pb = poly(B, -1);
        for (let i = pa.length - 2; i >= 0 && c.open; i--) for (let j = pb.length - 2; j >= 0; j--) { const a0 = pa[i], a1 = pa[i + 1], b0 = pb[j], b1 = pb[j + 1]; if (Math.abs(a0.x - b0.x) > 12 || Math.abs(a0.z - b0.z) > 12) continue; const r = segIntersect(a0.x, a0.z, a1.x, a1.z, b0.x, b0.z, b1.x, b1.z); if (r) { c.open = false; c.qA = lerp(a0.s, a1.s, r[0]); c.qB = lerp(b0.s, b1.s, r[1]); break; } }
        if (c.open) continue;
        this._armPt(A, c.qA, 1, P); this._armPt(B, c.qB, -1, Q); const g = c.g = Math.acos(clamp(P.tx * Q.tx + P.tz * Q.tz, -1, 1)) / DEG, hw = x => x.e.cls === 'hwy' || x.e.cls === 'ramp';
        const base = hw(A) && hw(B) ? 14 : A.e.walk && B.e.walk ? Math.max(A.e.walk, B.e.walk) + 3.2 : A.e.cls === 'port' || A.e.cls === 'runway' || B.e.cls === 'runway' || A.e.cls === 'track' || B.e.cls === 'track' ? 11 : 7.5;
        const r = base * clamp((g - 12) / 50, .14, 1), t = clamp(r / Math.tan(g / 2 * DEG), 3.5, 26); c.sA = Math.min(c.qA + t, A.e.len * .47); c.sB = Math.min(c.qB + t, B.e.len * .47); c.r = r;
      }
      // lados sem encontro (via que segue reta, lado de fora de uma curva, mudança de largura)
      for (const A of arms) { const c = A.corner; if (!c.open) continue; const B = c.B, w = (x, y) => 7 + 1.4 * Math.max(0, y.e.half - x.e.half); const opp = (x, k) => k && !k.open && A.gap > 190 ? (x === k.A ? k.sA : k.sB) : 0; c.sA = Math.min(A.e.len * .4, Math.max(w(A, B), opp(A, A.cornerL))); c.sB = Math.min(B.e.len * .4, Math.max(w(B, A), opp(B, B.corner))); if (arms.length < 2) c.sA = c.sB = 0; }
      for (const A of arms) { A.cut = Math.max(A.corner.sA, A.cornerL.sB); if (A.e.len - A.cut < 8) A.cut = A.e.len * .47; }
      for (const A of arms) A.corner.pts = this._curve(A.corner);
    }
    for (const e of this.net.edges) e.cut = [0, 0];
    for (const arms of this.arms) { // braços urbanos ganham faixa de pedestre logo depois do corte
      const town = arms.length > 2 && arms.every(a => a.e.walk) && ZEBRA.has(districtAt(this.net.nodes[arms[0].node].x, this.net.nodes[arms[0].node].z).id);
      for (const a of arms) { a.e.cut[a.from ? 0 : 1] = a.cut; a.zebra = town && a.e.len - a.cut > 30 ? a.cut + 1 : 0; }
    }
    for (const e of this.net.edges) e.fix = [e.cut[0], e.len - e.cut[1]];
    for (const arms of this.arms) for (const a of arms) if (a.zebra) for (const d of [0, .35, 2.65, 3]) a.e.fix.push(a.from ? a.zebra + d : a.e.len - a.zebra - d);
    for (const e of this.net.edges) e.fix.sort((x, y) => x - y);
  }
  // Curva da guia entre dois braços: Bézier cúbica tangente aos dois lados. Pontos com inclinação (gx, gz) e tangente
  _curve(c) {
    const a = this._armPt(c.A, c.sA, 1, {}), b = this._armPt(c.B, c.sB, -1, {}), d = Math.hypot(b.x - a.x, b.z - a.z), one = c.A === c.B && c.sA === 0;
    const mk = (x, y, z, tx, tz, f) => ({ x, y, z, tx, tz, f, gx: lerp(a.tx * a.g, b.tx * b.g, f), gz: lerp(a.tz * a.g, b.tz * b.g, f) });
    if (one) return [mk(a.x, a.y, a.z, -a.tx, -a.tz, 0), mk(b.x, b.y, b.z, b.tx, b.tz, 1)];
    const ux = -a.tx, uz = -a.tz, den = ux * b.tz - uz * b.tx, th = Math.acos(clamp(ux * b.tx + uz * b.tz, -1, 1)); let ha = d / 3, hb = d / 3;
    if (Math.abs(den) > .12) { const p = ((b.x - a.x) * b.tz - (b.z - a.z) * b.tx) / den, q = ((b.x - a.x) * uz - (b.z - a.z) * ux) / den, k = 4 / 3 * Math.tan(th / 4) / Math.tan(th / 2); if (p > 0 && q < 0) { ha = Math.min(p * k, d); hb = Math.min(-q * k, d); } }
    const N = clamp(Math.ceil(Math.max(d / 4, th / .22)), 2, 14), o = [];
    for (let k = 0; k <= N; k++) {
      const t = k / N, m = 1 - t, A = m * m * m, B = 3 * m * m * t, C = 3 * m * t * t, D = t * t * t, x1 = a.x + ux * ha, z1 = a.z + uz * ha, x2 = b.x - b.tx * hb, z2 = b.z - b.tz * hb;
      let tx = m * m * (x1 - a.x) + 2 * m * t * (x2 - x1) + t * t * (b.x - x2), tz = m * m * (z1 - a.z) + 2 * m * t * (z2 - z1) + t * t * (b.z - z2); const l = Math.hypot(tx, tz) || 1;
      o.push(mk(A * a.x + B * x1 + C * x2 + D * b.x, lerp(a.y, b.y, t * t * (3 - 2 * t)), A * a.z + B * z1 + C * z2 + D * b.z, tx / l, tz / l, t));
    }
    return o;
  }
  /** Posições s usadas pela malha entre s0 e s1 (inclusive): amostras mantidas + cortes da pista e rampas de guia (e.fix). */
  stations(e, s0, s1) {
    const o = [s0], F = e.fix; let f = 0; const add = s => { if (s > o[o.length - 1] + .02 && s < s1 - .02) o.push(s); };
    for (const i of e.keep) { const s = e.s[i]; while (f < F.length && F[f] <= s) add(F[f++]); if (s > s0 + 1 && s < s1 - 1 && (!f || s - F[f - 1] > .9) && (f >= F.length || F[f] - s > .9)) add(s); }
    while (f < F.length) add(F[f++]); o.push(s1); return o;
  }
  /** Grupo do semáforo (0|1) de um braço: braços opostos no mesmo grupo. */
  signalArm(node, edge) { const A = this.arms[node], i = A.findIndex(a => a.e.idx === edge); return i & 1; }
  _junctions() {
    this.junctions = [];
    for (const arms of this.arms) {
      if (arms.length < 2) continue; const P = [], put = (p, gx, gz) => { const q = P[P.length - 1], f = P[0]; if (q && Math.hypot(q.x - p.x, q.z - p.z) < .02 || f && P.length > 2 && Math.hypot(f.x - p.x, f.z - p.z) < .02) return; P.push({ x: p.x, y: p.y, z: p.z, gx, gz }); };
      const side = (a, s, sd) => { const p = this._armPt(a, s, sd, {}); put(p, p.tx * p.g, p.tz * p.g); }, run = (a, s0, s1) => { const e = a.e, S = a.from ? this.stations(e, s0, s1) : this.stations(e, e.len - s1, e.len - s0).map(s => e.len - s).reverse(); return S; };
      for (const A of arms) {
        side(A, A.cut, -1); side(A, A.cut, 1); const c = A.corner, B = c.B;
        if (A.cut > c.sA + .02) for (const s of run(A, c.sA, A.cut).reverse().slice(1)) side(A, s, 1);
        for (const p of c.pts) put(p, p.gx, p.gz);
        if (B.cut > c.sB + .02) for (const s of run(B, c.sB, B.cut).slice(1, -1)) side(B, s, -1);
      }
      const nd = this.net.nodes[arms[0].node]; this.junctions.push({ node: nd.idx, arms, pts: P, tris: triangulate(P), x: nd.x, z: nd.z, y: nd.y });
    }
  }
  // Cadeias: meia-aresta → esquina → meia-aresta…, com a pista à direita e o lado de fora à esquerda
  _chains() {
    const seen = new Set(); this.chains = []; const at = (e, end) => this.arms[end ? e.b : e.a].find(a => a.e === e && a.from === !end);
    for (const e0 of this.net.edges) for (const d0 of [1, -1]) {
      if (seen.has(e0.idx * 2 + (d0 < 0 ? 1 : 0))) continue; const C = []; let e = e0, dir = d0;
      do {
        seen.add(e.idx * 2 + (dir < 0 ? 1 : 0)); const dep = at(e, dir < 0), arr = at(e, dir > 0), s0 = dep.cornerL.sB, s1 = arr.corner.sA, S = dir > 0 ? this.stations(e, s0, e.len - s1) : this.stations(e, s1, e.len - s0).reverse();
        for (const s of S) {
          const p = edgePoint(e, s, -dir * e.half, {}), o = dir > 0 ? s : e.len - s, r = e.len - o, cl = dep.cornerL, ca = arr.corner;
          p.gx = p.tx * p.g; p.gz = p.tz * p.g; p.nx = dir * p.tz; p.nz = -dir * p.tx; p.e = e; p.s = s; p.dir = dir; p.walk = e.tunnel[p.i] && e.walk ? 1.2 : e.walk; p.br = e.bridge[p.i]; p.tu = e.tunnel[p.i]; p.node = -1; p.kh = CURB; for (const [A, q] of [[dep, o], [arr, r]]) if (A.zebra && q > A.zebra + .3 && q < A.zebra + 2.7) p.kh = .02;
          p.lim = Math.min(cl.open ? 99 : (o - cl.qB) * Math.tan(cl.g / 2 * DEG), ca.open ? 99 : (r - ca.qA) * Math.tan(ca.g / 2 * DEG)); C.push(p);
        }
        const c = arr.corner, a = C[C.length - 1], B = c.B, b = edgePoint(B.e, B.from ? c.sB : B.e.len - c.sB), bw = B.e.walk, tur = B.e.tunnel[b.i], brb = B.e.bridge[b.i], N = c.pts.length - 1;
        for (let k = 1; k < N; k++) { const p = c.pts[k], half = k * 2 < N, A = half ? c.A : B; C.push({ ...p, nx: p.tz, nz: -p.tx, g: 0, e: A.e, s: A.from ? (half ? c.sA : c.sB) : A.e.len - (half ? c.sA : c.sB), dir: 0, i: 0, walk: lerp(a.walk, bw, p.f), br: a.br || brb ? 1 : 0, tu: a.tu && tur, node: c.A.node, kh: CURB, lim: c.open ? 99 : Math.max(.3, Math.min((c.sA - c.qA), (c.sB - c.qB)) * Math.tan(c.g / 2 * DEG)), corner: c, f: p.f }); }
        e = B.e; dir = B.from ? 1 : -1;
      } while (!(e === e0 && dir === d0));
      // largura da calçada: cabe no vértice das esquinas e varia sem degrau
      const n = C.length; for (let i = 0; i < n; i++) { const p = C[i], q = C[(i + 1) % n]; p.len = Math.hypot(q.x - p.x, q.z - p.z); p.w = Math.min(p.walk, Math.max(0, p.lim - .04)); }
      for (let i = 0; i < n * 2; i++) { const p = C[i % n], q = C[(i + 1) % n]; q.w = Math.min(q.w, p.w + p.len * .3); } for (let i = n * 2 - 1; i >= 0; i--) { const p = C[i % n], q = C[(i + 1) % n]; p.w = Math.min(p.w, q.w + p.len * .3); }
      let run = 0; for (const p of C) { p.run = run; run += p.len; } this.chains.push(C);
    }
  }
  /** Perfil de borda a partir da guia: [distância, altura relativa] × 4 (calçada) e × 3 (talude que mergulha no terreno). */
  static walkProfile(p, o) { const w = p.w; o[0] = 0; o[1] = 0; o[2] = Math.min(FACE, w); o[3] = w < .06 ? 0 : p.kh; o[4] = Math.min(1.5, w); o[5] = w < .06 ? 0 : lerp(p.kh, CURB, clamp(w / 1.5, 0, 1)); o[6] = w; o[7] = o[5]; return o; }
  static skirtProfile(p, o) {
    const w = p.w, top = w < .06 ? 0 : CURB * clamp(w / 1.5, 0, 1), a = w ? .8 : 1.4, b = 3.2, ya = w ? Math.min(top, .07) : -.05, m = Math.max(.02, p.lim - .03 - w); o[0] = w; o[1] = top;
    const A = Math.min(a, m), B = Math.min(b, m); o[2] = w + A; o[3] = lerp(top, ya, A / a); o[4] = w + B; o[5] = B <= a ? o[3] - .01 : lerp(ya, -1.25, (B - a) / (b - a)); return o;
  }
  _soup() {
    const S = this.soup = new Soup(), P = {}, up = (a, b, c, s, e, h) => S.tri(a, b, c, s, e, h);
    for (const e of this.net.edges) { // pista
      const sf = edgeSurface(e); e.st = this.stations(e, e.cut[0], e.len - e.cut[1]); let l = -1, r = -1;
      for (const s of e.st) { const p = edgePoint(e, s, -e.half, P), gx = p.tx * p.g, gz = p.tz * p.g, a = S.vert(p.x, p.y, p.z, gx, gz), h = p.i; edgePoint(e, s, e.half, P); const b = S.vert(P.x, P.y, P.z, gx, gz); if (l >= 0) { up(l, r, b, sf, e.idx, h); up(l, b, a, sf, e.idx, h); } l = a; r = b; }
    }
    for (const j of this.junctions) {
      const v = j.pts.map(p => S.vert(p.x, p.y, p.z, p.gx, p.gz));
      for (const t of j.tris) {
        const cx = (j.pts[t[0]].x + j.pts[t[1]].x + j.pts[t[2]].x) / 3, cz = (j.pts[t[0]].z + j.pts[t[1]].z + j.pts[t[2]].z) / 3; let b = null, bd = 1e9, bi = 0;
        for (const a of j.arms) { const e = a.e; for (let k = 0; k < Math.min(e.n, 36); k += 2) { const i = a.from ? k : e.n - 1 - k, d = ((e.x[i] - cx) ** 2 + (e.z[i] - cz) ** 2) / (e.half * e.half); if (d < bd) { bd = d; b = e; bi = i; } } }
        up(v[t[0]], v[t[1]], v[t[2]], edgeSurface(b), b.idx, bi);
      }
    }
    const w = new Float64Array(8), k = new Float64Array(6);
    for (const C of this.chains) {
      const n = C.length, W = [], K = [];
      for (const p of C) { W.push(null); K.push(null); const i = W.length - 1; const col = (o, m, smooth) => { const r = []; for (let q = 0; q < m; q++) { const d = o[q * 2]; r.push(S.vert(p.x + p.nx * d, p.y + o[q * 2 + 1], p.z + p.nz * d, smooth ? p.gx : 0, smooth ? p.gz : 0)); } return r; }; if (p.w > 0 || C[(i + 1) % n].w > 0 || C[(i + n - 1) % n].w > 0) W[i] = col(RoadSurface.walkProfile(p, w), 4, true); if (!p.tu) K[i] = col(RoadSurface.skirtProfile(p, k), 3, false); else { k[0] = p.w; k[1] = p.w > .1 ? CURB : 0; k[2] = p.w + 2; k[3] = k[1]; k[4] = p.w + 5; k[5] = k[1]; K[i] = col(k, 3, false); } }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, p = C[i], q = C[j], e = p.e.idx;
        if (W[i] && W[j] && (p.w > 0 || q.w > 0)) for (let c = 0; c < 3; c++) { const s = c === 0 ? SURF.SIDEWALK + 8 : SURF.SIDEWALK; up(W[i][c], W[i][c + 1], W[j][c + 1], s, e, p.i); up(W[i][c], W[j][c + 1], W[j][c], s, e, p.i); }
        if (!(p.br && q.br) && K[i] && K[j]) for (let c = 0; c < 2; c++) { const s = (p.e.walk || c ? SURF.GRASS : SURF.DIRT) + 8; up(K[i][c], K[i][c + 1], K[j][c + 1], s, e, p.i); up(K[i][c], K[j][c + 1], K[j][c], s, e, p.i); }
      }
    }
    S.bake();
  }
}

// ---------- malhas ----------
/** Um MeshBuilder por bloco de `size` m; emit(fn) entrega cada malha não vazia. */
export class Blocks {
  constructor(size) { this.size = size; this.m = new Map(); }
  at(x, z) { const k = Math.floor(x / this.size) * 8192 + Math.floor(z / this.size); let b = this.m.get(k); if (!b) this.m.set(k, b = new MeshBuilder(2048, 4096)); return b; }
  /** Entrega cada malha com o centro do seu bloco (cx, cz) e esvazia. */
  emit(fn) { for (const [k, b] of this.m) if (!b.empty) { const i = Math.round(k / 8192), m = b.build(); m.cx = (i + .5) * this.size; m.cz = (k - i * 8192 + .5) * this.size; fn(m); } this.m.clear(); }
}
/** Folha de marcações (camada `marks`): tira de tinta em u 0..1/8 (v repete), borracha em 1/8..2/8 e 12 células de 128 px. [u0,v0,u1,v1] */
const CELL = (c, r, w = 1) => [.25 + c * .25 + .004, r * .25 + .004, .25 + (c + w) * .25 - .004, (r + 1) * .25 - .004];
export const MARKS = {
  line: [.008, 0, .117, 1], rubber: [.133, 0, .242, 1], ahead: CELL(0, 0), left: CELL(1, 0), right: CELL(2, 0), aheadRight: CELL(0, 1), aheadLeft: CELL(1, 1), manhole: CELL(2, 1),
  digit: d => { const c = d % 5 * .125, r = d < 5 ? 2 : 2.5; return [.25 + c + .004, r * .25 + .004, .25 + c + .121, (r + .5) * .25 - .004]; }, stop: CELL(0, 3, 2), drain: CELL(2, 3),
};
const YELLOW = [236, 186, 62], WHITE = [226, 224, 214], OLD = new Set(['r-barao', 'r-mercado', 'r-correio', 'vila-5', 'vila-6', 'vila-7', 'vila-8', 'vila-4', 'r-karaoke', 'r-fiacao']), COBBLE = new Set(['r-ourives', 'orla-2', 'orla-5']);
const roadTex = e => e.cls === 'dirt' ? TEX.dirt : e.cls === 'runway' ? TEX.runway : e.cls === 'port' ? TEX.concrete_road : COBBLE.has(e.way) ? TEX.cobble : OLD.has(e.way) ? TEX.asphalt_old : TEX.asphalt;
const roadM = e => e.cls === 'dirt' ? TEX_M.dirt : e.cls === 'runway' ? TEX_M.runway : COBBLE.has(e.way) ? TEX_M.cobble : e.cls === 'port' ? 8 : 6.4; // m por repetição
const tint = (e, k = 1) => { const h = .9 + .1 * hash2(e.idx, 7), w = hash2(e.idx, 9) * 6 - 3; return [clamp((250 + w) * h * k, 0, 255), 250 * h * k, clamp((250 - w) * h * k, 0, 255)]; };

/** Pista, junções, calçadas e bordas. ground/… recebe tudo que é opaco. */
export function meshSurface(R, terrain, blocks) {
  const P = {}, w = [0, 0, 0], g = [0, 0];
  for (const e of R.net.edges) {
    const M = roadM(e), h = e.half, cols = [-h, -h + .9, 0, h - .9, h], T = roadTex(e), K = e.cls === 'dirt' ? KIND.STD : KIND.ROAD, edge = tint(e, .72), mid = tint(e); let mb = null, last = -1, prev = null;
    e.st.forEach((s, k) => {
      const emit = (b, q) => { let i0 = -1; b.ao = q.tu ? 105 : 255; for (let c = 0; c < 5; c++) { const f = cols[c] / h * .5 + .5; b.mat(T, K, c === 0 || c === 4 ? edge : mid); const i = b.vert(lerp(q.lx, q.rx, f), q.y, lerp(q.lz, q.rz, f), -q.tx * q.g, 1, -q.tz * q.g, cols[c] / M, q.s / M); if (!c) i0 = i; } b.ao = 255; return i0; };
      edgePoint(e, s, -h, P); const lx = P.x, lz = P.z; edgePoint(e, s, h, P); const q = { x: (lx + P.x) / 2, y: P.y, z: (lz + P.z) / 2, lx, lz, rx: P.x, rz: P.z, tx: P.tx, tz: P.tz, g: P.g, s, tu: e.tunnel[P.i] };
      if (prev) { const b = blocks.at((prev.x + q.x) / 2, (prev.z + q.z) / 2); if (b !== mb) { mb = b; last = emit(b, prev); } const n = emit(b, q); for (let c = 0; c < 4; c++) { b.tri(last + c, last + c + 1, n + c + 1); b.tri(last + c, n + c + 1, n + c); } last = n; }
      prev = q;
    });
  }
  for (const j of R.junctions) {
    const b = blocks.at(j.x, j.z), main = j.arms.reduce((a, c) => c.e.half > a.e.half ? c : a), e = main.e, M = roadM(e), ca = Math.cos(main.ang), sa = Math.sin(main.ang), dirt = e.cls === 'dirt'; b.mat(roadTex(e), dirt ? KIND.STD : KIND.ROAD, tint(e, .97));
    const v = j.pts.map(p => { const dx = p.x - j.x, dz = p.z - j.z; return b.vert(p.x, p.y, p.z, -p.gx, 1, -p.gz, (-dx * sa + dz * ca) / M, (dx * ca + dz * sa) / M); }); for (const t of j.tris) b.tri(v[t[0]], v[t[2]], v[t[1]]);
  }
  const W = new Float64Array(8), S = new Float64Array(6);
  for (const C of R.chains) {
    const n = C.length;
    const wave = p => districtAt(p.x, p.z).id === 'orla' && (p.e.way === 'beira-mar' || p.e.way === 'av-palmeiras');
    for (let i = 0; i < n; i++) {
      const p = C[i], q = C[(i + 1) % n], b = blocks.at((p.x + q.x) / 2, (p.z + q.z) / 2), r0 = p.run, r1 = p.run + p.len;
      b.ao = p.tu ? 105 : 255; const pair = (d, k, nx, ny, M, vo) => [p, q].map((a, z) => b.vert(a.x + a.nx * d[z], a.y + k[z], a.z + a.nz * d[z], a.nx * nx - a.gx * ny, ny, a.nz * nx - a.gz * ny, (z ? r1 : r0) / M, vo ?? d[z] / M));
      const strip = (A, B) => { b.tri(A[0], B[1], B[0]); b.tri(A[0], A[1], B[1]); };
      if (p.w > 0 || q.w > 0) {
        const a = RoadSurface.walkProfile(p, W).slice(), c = RoadSurface.walkProfile(q, W), at = (o, d) => { const x = Math.min(d, o[6]); return [x, x <= o[2] ? o[3] : lerp(o[3], o[5], clamp((x - o[2]) / Math.max(.01, o[4] - o[2]), 0, 1))]; };
        b.mat(TEX.curb, KIND.ROAD, [196, 192, 184]); strip(pair([0, 0], [0, 0], -.95, .3, 2, 0), pair([a[2], c[2]], [a[3], c[3]], -.95, .3, 2, .07)); b.mat(TEX.curb, KIND.ROAD, [236, 232, 222]); const a3 = at(a, .33), c3 = at(c, .33);
        strip(pair([a[2], c[2]], [a[3], c[3]], 0, 1, 2, .1), pair([a3[0], c3[0]], [a3[1], c3[1]], 0, 1, 2, .25)); const wv = wave(p), t = wv ? TEX.sidewalk_wave : TEX.sidewalk, M = wv ? TEX_M.sidewalk_wave : TEX_M.sidewalk; b.mat(t, KIND.ROAD, [238, 236, 230]);
        const m = pair([a[4], c[4]], [a[5], c[5]], 0, 1, M); strip(pair([a3[0], c3[0]], [a3[1], c3[1]], 0, 1, M), m); strip(m, pair([a[6], c[6]], [a[7], c[7]], 0, 1, M));
      }
      if (p.tu || q.tu || (p.br && q.br)) continue; // talude de borda
      const a = RoadSurface.skirtProfile(p, S).slice(), c = RoadSurface.skirtProfile(q, S), cls = p.e.cls, u = terrain.pave(p.x + p.nx * (p.w + 4), p.z + p.nz * (p.w + 4)); let M = TEX_M.grass;
      const soil = () => { if (u) b.mat(u, KIND.TERRAIN, [255, 0, 0]); else { terrain.slope(p.x + p.nx * 5, p.z + p.nz * 5, g); b.mat(TEX.grass, KIND.TERRAIN, terrain._weights(p.x, p.z, p.y, g[0], g[1], w)); M = TEX_M.grass; } };
      if (p.w > .05 || u) soil(); else if (cls === 'dirt') { b.mat(TEX.dirt, KIND.STD, [226, 220, 206]); M = TEX_M.dirt; } else { b.mat(TEX.gravel, KIND.STD, [186, 178, 166]); M = TEX_M.gravel; }
      strip(pair([a[0], c[0]], [a[1], c[1]], 0, 1, M), pair([a[2], c[2]], [a[3], c[3]], 0, 1, M)); soil(); strip(pair([a[2], c[2]], [a[3], c[3]], 0, 1, M), pair([a[4], c[4]], [a[5], c[5]], .45, .89, M));
    }
  }
}

/** Estações mínimas de uma aresta para ver de longe: corda a menos de 35 cm do traçado, sem misturar ponte e chão. */
export function lowStations(e) {
  const S = e.st, P = S.map(s => edgePoint(e, s, 0, {})), br = P.map(p => !!e.bridge[p.i]), out = [0]; let a = 0;
  while (a < S.length - 1) { let b = a + 1; for (let k = a + 2; k < S.length && S[k] - S[a] < 160 && br[k] === br[a + 1]; k++) { const A = P[a], B = P[k], dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1; let ok = true; for (let q = a + 1; q < k && ok; q++) { const C = P[q], t = ((C.x - A.x) * dx + (C.z - A.z) * dz) / (l * l); ok = Math.abs((C.x - A.x) * dz - (C.z - A.z) * dx) / l < .35 && Math.abs(A.y + (B.y - A.y) * t - C.y) < .3; } if (!ok) break; b = k; } out.push(b); a = b; }
  return out.map(k => ({ ...P[k], s: S[k], br: br[k] }));
}
/** Pistas vistas de longe: fita, calçadas e saia; junções pelo polígono. Uma malha por ladrilho. */
export function meshSurfaceLow(R, blocks) {
  for (const e of R.net.edges) {
    const M = roadM(e), h = e.half, w = e.walk, L = lowStations(e), T = roadTex(e), K = e.cls === 'dirt' ? KIND.STD : KIND.ROAD, mid = tint(e, .97);
    for (let k = 0; k + 1 < L.length; k++) {
      const p = L[k], q = L[k + 1], b = blocks.at((p.x + q.x) / 2, (p.z + q.z) / 2), V = (a, o, y, ny, nx) => b.vert(a.x - a.tz * o, a.y + y, a.z + a.tx * o, -a.tz * nx, ny, a.tx * nx, o / M, a.s / M), quad = (o0, y0, o1, y1, ny = 1, nx = 0) => { const i = V(p, o0, y0, ny, nx), j = V(p, o1, y1, ny, nx), m = V(q, o1, y1, ny, nx), n = V(q, o0, y0, ny, nx); b.tri(i, j, m); b.tri(i, m, n); };
      b.mat(T, K, mid); quad(-h, 0, h, 0); if (e.tunnel[p.i] && e.tunnel[q.i]) continue; if (w > .5) { b.mat(TEX.sidewalk, KIND.ROAD, [238, 236, 230]); quad(-h - w, CURB, -h, CURB); quad(h, CURB, h + w, CURB); }
      if (p.br && q.br) continue; const o = h + w; b.mat(w > .5 ? TEX.concrete : TEX.gravel, KIND.STD, [176, 168, 156]); quad(-o - 2.5, -5, -o, 0, .8, -.5); quad(o, 0, o + 2.5, -5, .8, .5);
    }
  }
  for (const j of R.junctions) { const b = blocks.at(j.x, j.z), e = j.arms.reduce((a, c) => c.e.half > a.e.half ? c : a).e, M = roadM(e); b.mat(roadTex(e), e.cls === 'dirt' ? KIND.STD : KIND.ROAD, tint(e, .97)); const v = j.pts.map(p => b.vert(p.x, p.y, p.z, 0, 1, 0, p.x / M, p.z / M)); for (const t of j.tris) b.tri(v[t[0]], v[t[2]], v[t[1]]); }
}

/** Sinalização horizontal. cut: malha recortada (camada marks); flat: remendos opacos. Ambas finas, para usar com maxDist. */
export function meshMarks(R, cut, flat) {
  const { net, soup } = R, rng = new RNG('sinalizacao'), P = {}, Q = {}, UP = .018;
  const drape = (x, z, y) => soup.find(x, z, y + 1) >= 0 ? soup.hy : y, line = MARKS.line;
  // fita de tinta entre s0 e s1 com deslocamento lateral `off`; segue as estações da malha (ou a junção, por amostragem)
  const ribbon = (e, s0, s1, off, wd, uv = line, vm = 4, free = false, mb = null) => {
    const S = [s0]; if (free) { for (let s = s0 + 3; s < s1 - 1; s += 3) S.push(s); } else for (const s of e.st) if (s > s0 + .05 && s < s1 - .05) S.push(s); S.push(s1); let pl, pr, px, pz, pv, b = null;
    for (const s of S) {
      const v = s / vm; edgePoint(e, s, off - wd / 2, P); edgePoint(e, s, off + wd / 2, Q); const yl = (free ? drape(P.x, P.z, P.y) : chord(e, s)) + UP, yr = free ? drape(Q.x, Q.z, Q.y) + UP : yl, cx = (P.x + Q.x) / 2, cz = (P.z + Q.z) / 2;
      if (pl) { const nb = mb || cut.at((px + cx) / 2, (pz + cz) / 2); b = nb; b.mat(TEX.marks, KIND.ROAD, col); const i = b.vert(...pl, 0, 1, 0, uv[0], pv); b.vert(...pr, 0, 1, 0, uv[2], pv); b.vert(Q.x, yr, Q.z, 0, 1, 0, uv[2], v); b.vert(P.x, yl, P.z, 0, 1, 0, uv[0], v); b.tri(i, i + 1, i + 2); b.tri(i, i + 2, i + 3); }
      pl = [P.x, yl, P.z]; pr = [Q.x, yr, Q.z]; px = cx; pz = cz; pv = v;
    }
  };
  const chord = (e, s) => { const S = e.st; let k = e._k || 0; if (k > S.length - 2 || S[k] > s) k = 0; while (k < S.length - 2 && S[k + 1] < s) k++; e._k = k; if (s < S[0] || s > S[S.length - 1]) return edgePoint(e, s, 0, {}).y; const a = edgePoint(e, S[k], 0, A).y, b = edgePoint(e, S[k + 1], 0, A).y; return lerp(a, b, (s - S[k]) / (S[k + 1] - S[k])); }, A = {};
  const dash = (e, s0, s1, off, wd, on, offL, free) => { const n = Math.max(1, Math.round((s1 - s0) / (on + offL))), st = (s1 - s0) / n; for (let k = 0; k < n; k++) ribbon(e, s0 + k * st + offL / 2 * st / (on + offL), s0 + k * st + (offL / 2 + on) * st / (on + offL), off, wd, line, 4, free); };
  /** Decalque com o centro em (x,z), topo do desenho para (dx,dz). */
  const decal = (x, z, y, dx, dz, w, l, uv, mb, layer = TEX.marks, up = UP) => { const rx = -dz, rz = dx, pt = (a, b) => { const X = x + rx * a * w / 2 + dx * b * l / 2, Z = z + rz * a * w / 2 + dz * b * l / 2; return [X, drape(X, Z, y) + up, Z]; }; const b = mb || cut.at(x, z); b.mat(layer, KIND.ROAD, col); const p = [pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], i = b.vert(...p[0], 0, 1, 0, uv[0], uv[3]); b.vert(...p[1], 0, 1, 0, uv[2], uv[3]); b.vert(...p[2], 0, 1, 0, uv[2], uv[1]); b.vert(...p[3], 0, 1, 0, uv[0], uv[1]); b.tri(i, i + 1, i + 2); b.tri(i, i + 2, i + 3); };
  let col = WHITE; const worn = (c, e) => { const k = .72 + .28 * hash2(e.idx, 3); return c.map(v => v * k); };
  const merge = a => a.gap !== undefined && a.through; // a via principal atravessa o nó sem interromper as faixas
  for (const arms of R.arms) for (const a of arms) { const o = arms.find(b => b !== a && b.e.cls === a.e.cls && Math.abs(Math.abs(((b.ang - a.ang) / DEG + 540) % 360 - 180) - 180) < 22); a.through = !!o && arms.every(b => b === a || b === o || b.e.cls === 'ramp' || (a.e.cls === 'hwy' || a.e.cls === 'mount') || arms.length === 2); }
  for (const e of net.edges) {
    const armA = R.arms[e.a].find(a => a.e === e && a.from), armB = R.arms[e.b].find(a => a.e === e && !a.from), h = e.half, c = e.cls, z0 = e.cut[0] + (armA.zebra ? 5 : .3), z1 = e.len - e.cut[1] - (armB.zebra ? 5 : .3), thrA = merge(armA), thrB = merge(armB);
    const long = (off, wd, on, gap) => { on ? dash(e, z0, z1, off, wd, on, gap) : ribbon(e, z0, z1, off, wd); if (thrA) on ? dash(e, 0, z0, off, wd, on, gap, true) : ribbon(e, 0, z0, off, wd, line, 4, true); if (thrB) on ? dash(e, z1, e.len, off, wd, on, gap, true) : ribbon(e, z1, e.len, off, wd, line, 4, true); };
    const edges = (off, wd) => { for (const s of [-1, 1]) { const ca = s > 0 ? armA.corner.sA : armA.cornerL.sB, cb = s > 0 ? armB.cornerL.sB : armB.corner.sA; ribbon(e, z0, z1, s * off, wd); if (ca < z0 - 1) ribbon(e, Math.max(0, ca), z0, s * off, wd, line, 4, true); if (cb < e.len - z1 - 1) ribbon(e, z1, e.len - Math.max(0, cb), s * off, wd, line, 4, true); } };
    if (c !== 'dirt' && c !== 'runway' && c !== 'track') {
      col = worn(YELLOW, e); if (c === 'hwy' || c === 'avenue') for (const s of [-1, 1]) long(s * .2, .14, 0); else if (c === 'mount') mountLine(e, z0, z1, ribbon, dash, thrA, thrB); else long(0, .14, 3, 5);
      col = worn(WHITE, e); for (let k = 1; k < e.lanes; k++) for (const s of [-1, 1]) long(s * h * k / e.lanes, .13, c === 'hwy' ? 4 : 3, c === 'hwy' ? 8 : 5);
      if (c === 'hwy' || c === 'ramp' || c === 'mount' || c === 'port') edges(h - (c === 'hwy' ? .7 : .4), .15);
    }
    if (c === 'track') { col = WHITE; edges(h - .25, .14); }
    if (c === 'hwy') { col = WHITE; for (let s = z0 + 6; s < z1; s += 16) for (const o of [0, -h / 3, h / 3, -2 * h / 3, 2 * h / 3]) { const y = chord(e, s); edgePoint(e, s, o, P); const b = cut.at(P.x, P.z); b.mat(TEX.white, KIND.EMISSIVE, o ? [255, 250, 235] : [255, 190, 70], 46).box(P.x, y, P.z, .12, .03, .1, Math.atan2(-P.tx, -P.tz)); } } // olhos-de-gato
    if (c === 'runway') runwayMarks(e, ribbon, dash, decal, h, v => { col = v; }, thrA, thrB, rng);
    for (const a of [armA, armB]) { // chegada ao cruzamento
      const at = s => a.from ? s : e.len - s, sd = a.from ? -1 : 1, node = net.nodes[a.node]; if (node.degree < 3 || a.through) continue;
      const bar = (s, o0, o1, wd, l) => { edgePoint(e, at(s), (o0 + o1) / 2, P); decal(P.x, P.z, P.y, P.tx, P.tz, Math.abs(o1 - o0), l, [line[0], 0, line[2], l / 4]); };
      col = worn(WHITE, e); let stop = a.cut + .9;
      if (a.zebra) { const n = Math.floor((2 * h - .8) / .95); for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * .95; bar(a.zebra + 1.5, o - .25, o + .25, 0, 3); } stop = a.zebra + 4.2; }
      if ((c === 'street' || c === 'avenue' || c === 'port' || c === 'ramp') && e.len > 50) {
        bar(stop, sd * .3, sd * (h - .4), 0, .45); const dir = a.from ? -1 : 1, minor = node.degree === 3 && a.gap < 150 && a.prev.gap < 150;
        for (let k = 0; k < e.lanes; k++) { const o = sd * h * (k + .5) / e.lanes; edgePoint(e, at(stop + (minor ? 5 : 8)), o, P); const ex = node.degree === 3 && !minor; if (minor && k === 0 && !e.walk === false) decal(P.x, P.z, P.y, P.tx * dir, P.tz * dir, 3, 3.2, MARKS.stop); else if (e.lanes > 1 && !ex) decal(P.x, P.z, P.y, P.tx * dir, P.tz * dir, 1.5, 4.6, k ? (node.degree > 3 ? MARKS.aheadRight : MARKS.right) : node.degree > 3 ? MARKS.ahead : MARKS.left); }
      }
    }
    if (e.walk && c !== 'dirt') for (let s = z0 + rng.range(6, 30); s < z1 - 5; s += rng.range(24, 70)) { // tampas, bocas de lobo e remendos
      const k = rng.next(), y = chord(e, s); col = [255, 255, 255]; if (k < .45) { edgePoint(e, s, rng.range(-.8, .8) * h * .7, P); decal(P.x, P.z, y, P.tx, P.tz, .95, .95, MARKS.manhole); } else if (k < .6) { edgePoint(e, s, (rng.chance(.5) ? 1 : -1) * (h - .35), P); decal(P.x, P.z, y, P.tx, P.tz, .6, 1.2, MARKS.drain); }
    }
    if (c !== 'dirt' && c !== 'track' && c !== 'runway' && !COBBLE.has(e.way)) for (let s = z0 + rng.range(4, 50); s < z1 - 10; s += rng.range(18, 80)) {
      const l = rng.range(1.5, 8), w = rng.range(.9, 3.2), o0 = rng.range(-1, 1) * (h - w / 2 - .5), off = w / 2 + .35, o = Math.abs(o0) < off && off < h - w / 2 - .3 ? (o0 < 0 ? -off : off) : o0, k = rng.range(.62, .86); edgePoint(e, s, o, P); // nunca por cima da faixa central const y = chord(e, s), b = flat.at(P.x, P.z), v = rng.next(); col = [240 * k, 246 * k, 255 * k]; decal(P.x, P.z, y, P.tx, P.tz, w, l, [v, v, v + w / 6.4, v + l / 6.4], b, e.cls === 'port' ? TEX.concrete : OLD.has(e.way) ? TEX.asphalt : TEX.asphalt_old, .009);
    }
  }
}
// serra: faixa dupla contínua nas curvas, tracejada nas retas
function mountLine(e, z0, z1, ribbon, dash, thrA, thrB) {
  const tight = s => { const i = locate(e, s).i, a = Math.max(0, i - 3), b = Math.min(e.n - 1, i + 4); return Math.abs(e.tx[a] * e.tz[b] - e.tz[a] * e.tx[b]) / (e.s[b] - e.s[a]) > 1 / 190; };
  for (let s = z0; s < z1 - 6; s += 24) { const t = Math.min(s + 24, z1); if (tight((s + t) / 2)) { ribbon(e, s, t, -.16, .12); ribbon(e, s, t, .16, .12); } else dash(e, s, t, 0, .13, 4, 8); }
  if (thrA && z0 > 1) ribbon(e, 0, z0, 0, .13, undefined, 4, true); if (thrB && e.len - z1 > 1) ribbon(e, z1, e.len, 0, .13, undefined, 4, true);
}
// pista de pouso: eixo, bordas, cabeceiras com barras e número, toque e borracha
function runwayMarks(e, ribbon, dash, decal, h, color, thrA, thrB, rng) {
  color([232, 230, 222]); const z0 = e.cut[0], z1 = e.len - e.cut[1], P = {}; for (const s of [-1, 1]) ribbon(e, z0, z1, s * (h - 1.2), .9); dash(e, z0, z1, 0, .6, 18, 12);
  if (thrA) { dash(e, 0, z0, 0, .6, 18, 12, true); } if (thrB) dash(e, z1, e.len, 0, .6, 18, 12, true);
  const head = (s, dir, num) => { for (let k = 0; k < 12; k++) { const o = (k - 5.5) * 3.2 + (k < 6 ? -.8 : .8); edgePoint(e, s + dir * 10, o, P); decal(P.x, P.z, P.y, P.tx * dir, P.tz * dir, 1.5, 14, MARKS.line); } [...num].forEach((d, k) => { edgePoint(e, s + dir * 27, (k - .5) * 5 * dir, P); decal(P.x, P.z, P.y, P.tx * dir, P.tz * dir, 4, 10, MARKS.digit(+d)); }); for (const o of [-9, 9]) { edgePoint(e, s + dir * 60, o, P); decal(P.x, P.z, P.y, P.tx * dir, P.tz * dir, 3, 24, MARKS.line); } };
  if (e.id.endsWith('/1')) { head(z0 + 8, 1, '18'); head(z1 - 8, -1, '36'); }
  color([24, 23, 24]); for (let k = 0; k < e.len / 22; k++) { const s = z0 + rng.next() * Math.max(1, z1 - z0 - 70), o = rng.gauss() * 4.2, l = rng.range(18, 60); for (const q of [-.85, .85]) ribbon(e, s, Math.min(z1, s + l), o + q, rng.range(.25, .5), MARKS.rubber, 9); }
}
