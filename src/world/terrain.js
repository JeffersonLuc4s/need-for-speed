// Terreno: grade de 5 m recortada pelas vias, malha adaptativa (5 a 40 m), mar e horizonte.
// A consulta de altura usa a MESMA grade e diagonal da malha, então física e imagem coincidem.
import { clamp, lerp, smoothstep } from '../core/math.js';
import { fbm2, noise2, hash2 } from '../core/rng.js';
import { WORLD, baseHeight, coastZ, bayDepth, districtAt } from './mapdata.js';
import { KIND } from '../core/meshbuilder.js';
import { TEX, TEX_M } from './texnames.js';

const S = 5, X0 = WORLD.minX, Z0 = WORLD.minZ, NX = (WORLD.maxX - X0) / S + 1, NZ = (WORLD.maxZ - Z0) / S + 1;
export const CHUNK = 400;
const HOLE = 1, FLIP = 2; // FLIP: a malha corta esta célula pela outra diagonal
const DEPTH = 1; // quanto o terreno afunda debaixo da pista
const rise = d => d < 3.2 ? 0 : (d - 3.2) * 1.15;

export class Terrain {
  constructor() { this.h = new Float32Array(NX * NZ); this.cell = new Uint8Array(NX * NZ); this._natural(); }

  // relevo natural a cada 10 m, interpolado (Catmull-Rom) para 5 m
  _natural() {
    const h = this.h; for (let j = 0; j < NZ; j += 2) for (let i = 0; i < NX; i += 2) h[j * NX + i] = baseHeight(X0 + i * S, Z0 + j * S);
    const mid = (a, b, c, d) => (9 * (b + c) - a - d) / 16, at = (i, j) => h[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)];
    for (let j = 0; j < NZ; j += 2) for (let i = 1; i < NX; i += 2) h[j * NX + i] = mid(at(i - 3, j), at(i - 1, j), at(i + 1, j), at(i + 3, j));
    for (let j = 1; j < NZ; j += 2) for (let i = 0; i < NX; i++) h[j * NX + i] = mid(at(i, j - 3), at(i, j - 1), at(i, j + 1), at(i, j + 3));
    this.base = h.slice();
  }
  /** Relevo natural (sem recorte), bilinear. */
  natural(x, z) { const u = clamp((x - X0) / S, 0, NX - 1.001), v = clamp((z - Z0) / S, 0, NZ - 1.001), i = u | 0, j = v | 0, k = j * NX + i, b = this.base; return lerp(lerp(b[k], b[k + 1], u - i), lerp(b[k + NX], b[k + NX + 1], u - i), v - j); }

  /** Recorta o relevo pelas cadeias de contorno (RoadSurface). */
  carve(roads) {
    const N = NX * NZ, h = this.h, base = this.base, dist = this.dist = new Float32Array(N).fill(1e9), ny = new Float32Array(N), rad = new Float32Array(N), ws = new Float32Array(N), ys = new Float32Array(N), cap = new Float32Array(N).fill(1e9);
    for (const C of roads.chains) for (let i = 0, n = C.length; i < n; i++) {
      const p = C[i], q = C[(i + 1) % n]; if (p.tu || q.tu) continue; const bridge = p.br && q.br, top = bridge ? -1.9 : p.w > .5 ? .07 : -.04;
      const ax = p.x + p.nx * p.w, az = p.z + p.nz * p.w, bx = q.x + q.nx * q.w, bz = q.z + q.nz * q.w, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-6;
      const ox = ax + p.nx * 18, oz = az + p.nz * 18, diff = Math.max(Math.abs(this.natural(ox, oz) - p.y), Math.abs(this.natural(ax, az) - p.y)), R = bridge ? 3 : clamp(10 + 2.6 * diff, 14, 80), inner = Math.max(12, p.e.half + p.w + 9), E = Math.max(R, inner);
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - E - X0) / S)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, bx) + E - X0) / S)), j0 = Math.max(0, Math.ceil((Math.min(az, bz) - E - Z0) / S)), j1 = Math.min(NZ - 1, Math.floor((Math.max(az, bz) + E - Z0) / S));
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
        const x = X0 + k * S, z = Z0 + j * S, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.hypot(ex, ez); if (d > E) continue;
        const v = j * NX + k, out = ex * lerp(p.nx, q.nx, t) + ez * lerp(p.nz, q.nz, t) >= 0, y = lerp(p.y, q.y, t) + top; if (!out && d > inner) continue; if (bridge) { const c = y + (out ? rise(d) : 0); if (c < cap[v]) cap[v] = c; continue; }
        if (d < Math.abs(dist[v]) - 1e-4) { dist[v] = out ? d : -d; ny[v] = y; rad[v] = R; }
        if (out) { const w = 1 / (d + .5) ** 3; ws[v] += w; ys[v] += w * y; const c = y + rise(d); if (c < cap[v]) cap[v] = c; }
      }
    }
    for (let v = 0; v < N; v++) {
      const d = dist[v]; if (d > 1e8) { if (cap[v] < h[v]) h[v] = cap[v]; continue; }
      h[v] = d <= 0 ? Math.min(ny[v] - DEPTH, cap[v]) : Math.min(lerp(ys[v] / ws[v], base[v], smoothstep(0, rad[v], d)), cap[v]);
    }
    for (const T of roads.tunnels) this._tunnel(T);
    this.top = new Uint8Array(N).fill(255); this.shore = new Float32Array(Math.ceil((WORLD.maxX - X0) / 20)); for (const e of roads.net.edges) if (e.way === 'beira-mar') for (let i = 0; i + 1 < e.n; i++) for (let k = 0; k <= 4; k++) this.shore[Math.floor((lerp(e.x[i], e.x[i + 1], k / 4) - X0) / 20)] = lerp(e.z[i], e.z[i + 1], k / 4);
    this._levels();
  }
  // Terreno sobre o tubo e bocas: atrás do emboque o morro fica acima do teto; as células que cruzam a boca viram furo
  _tunnel({ e, i0, i1 }) {
    const w = e.half + e.walk, up = 9.8, W = w + 12, near = (x, z) => { let b = 1e9, bi = i0; for (let i = i0; i <= i1; i++) { const d = (e.x[i] - x) ** 2 + (e.z[i] - z) ** 2; if (d < b) { b = d; bi = i; } } return bi; };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = i0; i <= i1; i++) { x0 = Math.min(x0, e.x[i]); x1 = Math.max(x1, e.x[i]); z0 = Math.min(z0, e.z[i]); z1 = Math.max(z1, e.z[i]); }
    const a0 = Math.floor((x0 - W - 10 - X0) / S), a1 = Math.ceil((x1 + W + 10 - X0) / S), b0 = Math.floor((z0 - W - 10 - Z0) / S), b1 = Math.ceil((z1 + W + 10 - Z0) / S), mark = new Map();
    for (let j = b0; j <= b1; j++) for (let k = a0; k <= a1; k++) {
      const x = X0 + k * S, z = Z0 + j * S, i = near(x, z), dx = x - e.x[i], dz = z - e.z[i], al = dx * e.tx[i] + dz * e.tz[i], la = Math.abs(-dx * e.tz[i] + dz * e.tx[i]), v = j * NX + k; if (la > W + 10) continue;
      const inside = !(i === i0 && al < 0 || i === i1 && al > 0); mark.set(v, inside ? 1 : 2); if (!inside) continue;
      const y = e.y[i] + up, nat = Math.min(i - i0, i1 - i) < 22 ? this.base[v] : this.h[v], lid = y + Math.max(0, Math.min(Math.abs(e.s[i] - e.s[i0]) + (i === i0 ? al : 0), Math.abs(e.s[i1] - e.s[i]) - (i === i1 ? al : 0)) - 8) * .9, want = Math.min(Math.max(nat, y), lid + Math.max(0, la - w - 8) * .6); this.h[v] = la < W ? want : lerp(want, Math.max(this.h[v], Math.min(nat, y)), (la - W) / 10); if (la < W) this.dist[v] = 60;
    }
    for (const [v, m] of mark) { // célula com cantos dos dois lados da boca, na largura do tubo
      const a = mark.get(v + 1), b = mark.get(v + NX), c = mark.get(v + NX + 1); if (!a || !b || !c || (m === a && a === b && b === c)) continue;
      const x = X0 + (v % NX + .5) * S, z = Z0 + ((v / NX | 0) + .5) * S, i = near(x, z), la = Math.abs(-(x - e.x[i]) * e.tz[i] + (z - e.z[i]) * e.tx[i]); if (la < w + 4.5) this.cell[v] |= HOLE;
    }
  }

  // Quadtree restrita: célula fina junto às vias, grossa onde o relevo é liso; regrava a grade com o que a malha desenha
  _levels() {
    const { h, dist, cell } = this, lev = this.lev = new Uint8Array((NX - 1) * (NZ - 1)), CX = NX - 1, CZ = NZ - 1;
    const need = (i, j, k) => { // precisa dividir o bloco de k células?
      const a = h[j * NX + i], b = h[j * NX + i + k], c = h[(j + k) * NX + i], d = h[(j + k) * NX + i + k]; let near = 1e9, err = 0;
      for (let q = 0; q <= k; q++) for (let p = 0; p <= k; p++) { const v = (j + q) * NX + i + p; if (dist[v] > -2.5 && Math.abs(dist[v]) < near) near = Math.abs(dist[v]); if (q < k && p < k && cell[v]) return true; const u = p / k, w = q / k, y = u + w <= 1 ? a + (b - a) * u + (c - a) * w : d + (c - d) * (1 - u) + (b - d) * (1 - w); err = Math.max(err, Math.abs(y - h[v])); }
      if (k < 8 || near < 60) { const g = this.ground(X0 + i * S, Z0 + j * S); for (const [p, q] of [[k, 0], [0, k], [k, k]]) if (this.ground(X0 + (i + p) * S, Z0 + (j + q) * S) !== g) return true; }
      const praia = this.beach(X0 + (i + k / 2) * S, Z0 + (j + k / 2) * S); if (praia > -k * S && praia < 40 + k * S) { const g = this.pave(X0 + i * S, Z0 + j * S); for (const [p, q] of [[k - 1, 0], [0, k - 1], [k - 1, k - 1]]) if (this.pave(X0 + (i + p) * S, Z0 + (j + q) * S) !== g) return true; }
      return near < 7 || err > (near < 45 ? .12 + near * .01 : .8);
    };
    const set = (i, j, k, l) => { for (let q = 0; q < k; q++) lev.fill(l, (j + q) * CX + i, (j + q) * CX + i + k); };
    const rec = (i, j, k) => { if (k > 1 && need(i, j, k)) { const m = k / 2; rec(i, j, m); rec(i + m, j, m); rec(i, j + m, m); rec(i + m, j + m, m); } else set(i, j, k, k); };
    for (let j = 0; j < CZ; j += 8) for (let i = 0; i < CX; i += 8) rec(i, j, 8);
    for (let again = true; again;) { // vizinhos diferem no máximo um nível
      again = false;
      for (const k of [8, 4]) for (let j = 0; j < CZ; j += k) for (let i = 0; i < CX; i += k) {
        if (lev[j * CX + i] !== k) continue; let m = k;
        for (let q = 0; q < k; q++) { if (i > 0) m = Math.min(m, lev[(j + q) * CX + i - 1]); if (i + k < CX) m = Math.min(m, lev[(j + q) * CX + i + k]); if (j > 0) m = Math.min(m, lev[(j - 1) * CX + i + q]); if (j + k < CZ) m = Math.min(m, lev[(j + k) * CX + i + q]); }
        if (m < k / 2) { set(i, j, k, k / 2); again = true; }
      }
    }
    // regrava alturas intermediárias das folhas grandes
    for (const k of [8, 4, 2]) for (let j = 0; j < CZ; j += k) for (let i = 0; i < CX; i += k) {
      if (lev[j * CX + i] !== k) continue; const m = k / 2, v = j * NX + i, f = this._fan(i, j, k), A = h[v], B = h[v + k], C = h[v + k * NX], D = h[v + k * NX + k], M = h[v + m * NX + m];
      const E = [f & 1 ? h[v + m] : (A + B) / 2, f & 2 ? h[v + m * NX + k] : (B + D) / 2, f & 4 ? h[v + k * NX + m] : (C + D) / 2, f & 8 ? h[v + m * NX] : (A + C) / 2];
      for (let q = 0; q <= k; q++) for (let p = 0; p <= k; p++) {
        const u = p / k, w = q / k; let y;
        if (!f) y = u + w <= 1 ? A + (B - A) * u + (C - A) * w : D + (C - D) * (1 - u) + (B - D) * (1 - w);
        else { const a = u - .5, b = w - .5, s = Math.max(Math.abs(a), Math.abs(b)) * 2; if (!s) y = M; else { const au = a / s + .5, bw = b / s + .5, seg = (P, R, Q, t) => t < .5 ? lerp(P, R, t * 2) : lerp(R, Q, t * 2 - 1); const edge = Math.abs(a) >= Math.abs(b) ? (a > 0 ? seg(B, E[1], D, bw) : seg(A, E[3], C, bw)) : b > 0 ? seg(C, E[2], D, au) : seg(A, E[0], B, au); y = lerp(M, edge, s); } }
        h[v + q * NX + p] = y;
      }
      if (f) for (let p = 0; p < k; p++) cell[v + p * NX + p] |= FLIP;
    }
  }
  // máscara dos lados com vizinho mais fino: 1 norte (z-), 2 leste, 4 sul, 8 oeste
  _fan(i, j, k) { const { lev } = this, CX = NX - 1, CZ = NZ - 1, at = (a, b) => a < 0 || b < 0 || a >= CX || b >= CZ ? 99 : lev[b * CX + a]; return (at(i, j - 1) < k ? 1 : 0) | (at(i + k, j) < k ? 2 : 0) | (at(i, j + k) < k ? 4 : 0) | (at(i - 1, j) < k ? 8 : 0); }

  /** Altura do terreno desenhado. Fora do mapa, continua o relevo distante. */
  height(x, z) {
    const u = (x - X0) / S, v = (z - Z0) / S; if (!(u >= 0 && v >= 0 && u < NX - 1 && v < NZ - 1)) return this.far(x, z);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NX + i, h = this.h; if (this.cell[k] & FLIP) return a > b ? h[k] + (h[k + 1] - h[k]) * a + (h[k + NX + 1] - h[k + 1]) * b : h[k] + (h[k + NX] - h[k]) * b + (h[k + NX + 1] - h[k + NX]) * a;
    return a + b <= 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + NX] - h[k]) * b : h[k + NX + 1] + (h[k + NX] - h[k + NX + 1]) * (1 - a) + (h[k + 1] - h[k + NX + 1]) * (1 - b);
  }
  isHole(x, z) { const i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S); return i >= 0 && j >= 0 && i < NX - 1 && j < NZ - 1 && !!(this.cell[j * NX + i] & HOLE); }
  /** Inclinação (dy/dx, dy/dz) por diferenças da grade, sem o degrau sob as pistas. → [gx, gz] em `o` */
  slope(x, z, o) {
    const i = clamp(Math.round((x - X0) / S), 1, NX - 2), j = clamp(Math.round((z - Z0) / S), 1, NZ - 2), g = v => this.h[v] + (this.dist[v] <= 0 ? DEPTH : 0), k = j * NX + i; o[0] = (g(k + 1) - g(k - 1)) / (2 * S); o[1] = (g(k + NX) - g(k - NX)) / (2 * S); return o;
  }
  far(x, z) {
    const dx = Math.max(X0 - x, x - WORLD.maxX, 0), dz = Math.max(Z0 - z, 0), d = Math.hypot(dx, dz), cx = clamp(x, X0, WORLD.maxX), cz = clamp(z, Z0, WORLD.maxZ), sea = Math.max(z - coastZ(clamp(x, X0 - 900, WORLD.maxX + 900)), bayDepth(cx, z)), b = sea > -60 ? baseHeight(x, z) : lerp(this.natural(cx, cz), baseHeight(x, z), smoothstep(0, 300, d));
    const land = smoothstep(60, 900, -sea); return b + land * smoothstep(60, 1800, d) * (170 + 260 * Math.abs(fbm2(x / 900, z / 900, 4, 77)) + 90 * noise2(x / 2100, z / 2100, 5)) * (1 - .45 * smoothstep(2200, 3800, d));
  }

  // ---------- malha ----------
  // pesos grama/rocha/areia por declive, altitude e proximidade do mar
  _weights(x, z, h, gx, gz, o) {
    const s = Math.hypot(gx, gz), n = noise2(x / 23, z / 23, 3) * .5 + noise2(x / 7, z / 7, 4) * .25; let rock = smoothstep(.5, .95, s + n * .25) + smoothstep(90, 190, h + n * 40) * .35, sand = 0;
    if (h < 3.4) { const sea = Math.max(z - coastZ(x), bayDepth(x, z)); sand = smoothstep(-74, -50, sea + n * 10) * (1 - smoothstep(2.9, 3.4, h)); }
    rock = Math.min(1, rock) * (1 - sand); o[0] = 255 * (1 - rock - sand); o[1] = 255 * rock; o[2] = 255 * sand; return o;
  }
  /** Emite um bloco de CHUNK m em `mb` (canto em cx, cz). */
  mesh(mb, cx, cz) {
    const { h, lev, cell } = this, CX = NX - 1, n = CHUNK / S, i0 = (cx - X0) / S, j0 = (cz - Z0) / S, ids = new Map(), g = [0, 0], w = [0, 0, 0];
    const V = (i, j, L) => { const k = (j * NX + i) * 128 + L; let q = ids.get(k); if (q !== undefined) return q; const x = X0 + i * S, z = Z0 + j * S, y = h[j * NX + i]; this.slope(x, z, g); const l = 1 / Math.hypot(g[0], 1, g[1]); mb.mat(L || TEX.grass, KIND.TERRAIN, L ? PAVED : this._weights(x, z, y, g[0], g[1], w)); ids.set(k, q = mb.vert(x, y, z, -g[0] * l, l, -g[1] * l, x / TEX_M.grass, z / TEX_M.grass)); return q; };
    for (let j = j0; j < Math.min(j0 + n, NZ - 1); j++) for (let i = i0; i < Math.min(i0 + n, NX - 1); i++) {
      const k = lev[j * CX + i]; if (i % k || j % k || k === 1 && cell[j * NX + i] & HOLE) continue; const u = this.pave(X0 + (i + k / 2) * S, Z0 + (j + k / 2) * S), f = k > 1 ? this._fan(i, j, k) : 0, a = V(i, j, u), b = V(i + k, j, u), c = V(i, j + k, u), d = V(i + k, j + k, u);
      if (!f) { mb.tri(a, c, b); mb.tri(b, c, d); continue; }
      const m = k / 2, o = V(i + m, j + m, u), R = [a, f & 8 ? V(i, j + m, u) : -1, c, f & 4 ? V(i + m, j + k, u) : -1, d, f & 2 ? V(i + k, j + m, u) : -1, b, f & 1 ? V(i + m, j, u) : -1].filter(q => q >= 0);
      for (let q = 0; q < R.length; q++) mb.tri(o, R[q], R[(q + 1) % R.length]);
    }
  }
  /** Versão de longe de um ladrilho de `size` m: grade de 20 e 40 m, sempre abaixo das pistas, com saia no contorno. */
  meshLow(mb, cx, cz, size) {
    const K = 4, h = this.h, dist = this.dist, i0 = Math.max(0, Math.round((cx - X0) / S)), j0 = Math.max(0, Math.round((cz - Z0) / S)), i1 = Math.min(NX - 1, Math.round((cx + size - X0) / S)), j1 = Math.min(NZ - 1, Math.round((cz + size - Z0) / S)), n = (i1 - i0) / K, m = (j1 - j0) / K, R = n + 1; if (n < 1 || m < 1) return;
    const H = new Float32Array(R * (m + 1)), near = new Uint8Array(R * (m + 1)), w = [0, 0, 0], g = v => h[v] + (dist[v] <= 0 ? DEPTH : 0);
    for (let b = 0; b <= m; b++) for (let a = 0; a <= n; a++) { // junto a uma via vale o ponto mais baixo em 20 m: nunca cobre a pista
      const i = i0 + a * K, j = j0 + b * K, v = b * R + a; let lo = 1e9, road = false; for (let q = Math.max(0, j - K); q <= Math.min(NZ - 1, j + K); q++) for (let p = Math.max(0, i - K); p <= Math.min(NX - 1, i + K); p++) { const k = q * NX + p; if (h[k] < lo) lo = h[k]; if (dist[k] <= 0) road = true; } H[v] = road ? lo : h[j * NX + i]; near[v] = road ? 1 : 0;
    }
    const big = new Uint8Array(R * (m + 1)); for (let b = 0; b + 2 <= m; b += 2) for (let a = 0; a + 2 <= n; a += 2) { // folhas de 40 m onde a grade de 20 m não faz falta
      const v = b * R + a, A = H[v], B = H[v + 2], C = H[v + 2 * R], D = H[v + 2 * R + 2], e = [[1, (A + B) / 2], [R, (A + C) / 2], [R + 2, (B + D) / 2], [2 * R + 1, (C + D) / 2], [R + 1, (B + C) / 2]]; if (e.every(([o, y]) => { const d = y - H[v + o]; return near[v + o] ? d < .4 && d > -1.5 : Math.abs(d) < 1; })) big[v] = 1;
    }
    for (let b = 0; b + 2 <= m; b += 2) for (let a = 0; a + 2 <= n; a += 2) { const v = b * R + a; if (!big[v]) continue; H[v + 1] = (H[v] + H[v + 2]) / 2; H[v + R] = (H[v] + H[v + 2 * R]) / 2; H[v + R + 2] = (H[v + 2] + H[v + 2 * R + 2]) / 2; H[v + 2 * R + 1] = (H[v + 2 * R] + H[v + 2 * R + 2]) / 2; }
    const ids = new Map(), V = (a, b, L, dy = 0) => {
      const k = ((b * R + a) * 128 + L) * 2 + (dy ? 1 : 0); let q = ids.get(k); if (q !== undefined) return q; const i = clamp(i0 + a * K, 2, NX - 3), j = clamp(j0 + b * K, 2, NZ - 3), x = X0 + (i0 + a * K) * S, z = Z0 + (j0 + b * K) * S, y = H[b * R + a], c = j * NX + i, gx = (g(c + 2) - g(c - 2)) / (4 * S), gz = (g(c + 2 * NX) - g(c - 2 * NX)) / (4 * S), l = 1 / Math.hypot(gx, 1, gz);
      mb.mat(L || TEX.grass, KIND.TERRAIN, L ? PAVED : this._weights(x, z, y, gx, gz, w)); q = mb.vert(x, y + dy, z, -gx * l, l, -gz * l, x / TEX_M.grass, z / TEX_M.grass); ids.set(k, q); return q;
    };
    const cell = (a, b, k) => { const L = this.pave(X0 + (i0 + (a + k / 2) * K) * S, Z0 + (j0 + (b + k / 2) * K) * S), A = V(a, b, L), B = V(a + k, b, L), C = V(a, b + k, L), D = V(a + k, b + k, L); mb.tri(A, C, B); mb.tri(B, C, D); };
    for (let b = 0; b < m; b++) for (let a = 0; a < n; a++) { const v = (b & ~1) * R + (a & ~1); if (big[v]) { if (!(a & 1) && !(b & 1)) cell(a, b, 2); } else cell(a, b, 1); }
    const wall = (a, b, c, d) => { const p = V(a, b, 0), q = V(c, d, 0), r = V(a, b, 0, -14), t = V(c, d, 0, -14); mb.tri(p, q, t); mb.tri(p, t, r); };
    for (let a = 0; a < n; a++) { wall(a + 1, 0, a, 0); wall(a, m, a + 1, m); } for (let b = 0; b < m; b++) { wall(0, b, 0, b + 1); wall(n, b + 1, n, b); }
  }
  /** Chão urbano (concreto para a física)? */
  ground(x, z) {
    const d = districtAt(x, z).id; if (d === 'porto') return bayDepth(x, z) <= -40 && z <= coastZ(x) - 40; return (d === 'neon' || d === 'centro') && bayDepth(x, z) <= -45;
  }
  /** Metros ao sul do eixo da Beira-Mar (≤ 0 = não é praia). */
  beach(x, z) { const s = this.shore[Math.floor((x - X0) / 20)]; return s && x < 700 ? z - s : 0; }
  /** Camada do piso fosco (calçamento das quadras, calçadão, areia) na célula de 5 m de (x,z), ou 0 onde vale o terreno natural. */
  pave(x, z) {
    const i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S); if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return 0; const k = j * NX + i, c = this.top[k]; if (c !== 255) return c; return this.top[k] = this._pave(X0 + (i + .5) * S, Z0 + (j + .5) * S, k);
  }
  _pave(x, z, k) {
    const D = districtAt(x, z).id, road = Math.min(this.dist[k], this.dist[k + 1], this.dist[k + NX], this.dist[k + NX + 1]) + 2; // distância à beirada da calçada
    if (D === 'orla') { const b = this.beach(x, z); if (b > 0) return Math.max(z - coastZ(x), bayDepth(x, z)) > 10 ? 0 : b < 27 ? TEX.sidewalk_wave : TEX.sand; return road < 5 ? TEX.concrete : 0; }
    if (!this.ground(x, z)) return 0; const q = hash2(Math.floor(x / 60), Math.floor(z / 60), 3); if (D === 'porto') return q < .6 ? TEX.concrete_road : TEX.gravel; if (road < 7) return TEX.concrete; // sem desenho de placas: o material de terreno gira a textura
    return D === 'neon' ? (q < .5 ? TEX.cobble : TEX.asphalt_old) : q < .4 ? TEX.asphalt_old : q < .75 ? TEX.cobble : TEX.grass;
  }
  /** Relevo distante (anel fora do mapa) e plano do mar. Blocos grandes; push(fn) recebe cada malha. */
  meshFar(mb, emit) {
    const D = [-5, 0, 60, 160, 340, 640, 1100, 1700, 2500, 3600], X1 = WORLD.maxX, Z1 = WORLD.maxZ, g = [0, 0, 0], grid = (P, nu, nv) => { // nu × nv pontos; P(i,j) → [x,z,y]
      mb.reset(); const E = 20; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const [x, z, y] = P(i, j), gx = (this.far(x + E, z) - this.far(x - E, z)) / (2 * E), gz = (this.far(x, z + E) - this.far(x, z - E)) / (2 * E), l = 1 / Math.hypot(gx, 1, gz); mb.mat(TEX.grass, KIND.TERRAIN, this._weights(x, z, y, gx, gz, g)).vert(x, y, z, -gx * l, l, -gz * l, x / TEX_M.grass, z / TEX_M.grass); }
      for (let j = 0; j + 1 < nv; j++) for (let i = 0; i + 1 < nu; i++) { const a = j * nu + i; mb.tri(a, a + nu, a + 1); mb.tri(a + 1, a + nu, a + nu + 1); } emit(mb);
    };
    const H = (x, z, k) => k ? (k === 1 ? this.height(clamp(x, X0 + .01, X1 - .01), clamp(z, Z0 + .01, Z1 - .01)) : this.far(x, z)) : this.height(clamp(x, X0 + 6, X1 - 6), clamp(z, Z0 + 6, Z1 - 6)) - 2.5, R = D.length;
    for (let c = 0; c < 4; c++) { const a = X0 + c * 1600; grid((i, j) => { const x = a + i * 40, z = Z0 - D[R - 1 - j]; return [x, z, H(x, z, R - 1 - j)]; }, 41, R); }
    for (let c = 0; c < 4; c++) { const a = Z0 + c * 1300; grid((i, j) => { const x = X0 - D[R - 1 - i], z = a + j * 40; return [x, z, H(x, z, R - 1 - i)]; }, R, 33 + (c < 3 ? 1 : 0)); grid((i, j) => { const x = X1 + D[i], z = a + j * 40; return [x, z, H(x, z, i)]; }, R, 33 + (c < 3 ? 1 : 0)); }
    const K = D.slice(1); grid((i, j) => { const x = X0 - K[R - 2 - i], z = Z0 - K[R - 2 - j]; return [x, z, H(x, z, 2)]; }, R - 1, R - 1); grid((i, j) => { const x = X1 + K[i], z = Z0 - K[R - 2 - j]; return [x, z, H(x, z, 2)]; }, R - 1, R - 1);
  }
  /** Mar e baía: só onde há fundo abaixo do nível do mar, mais o horizonte ao sul. */
  meshWater(mb, emit) {
    const Q = 80, M = TEX_M.water, put = (x0, z0, x1, z1, st) => { const nx = Math.round((x1 - x0) / st), nz = Math.round((z1 - z0) / st); mb.reset().mat(TEX.water, KIND.WATER); const id = new Map(), V = (i, j) => { const k = j * 4096 + i; let v = id.get(k); if (v === undefined) { const x = x0 + i * st, z = z0 + j * st; id.set(k, v = mb.vert(x, WORLD.seaLevel, z, 0, 1, 0, x / M, z / M)); } return v; }; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * st, z = z0 + j * st; let wet = false; for (let a = 0; a <= 4 && !wet; a++) for (let b = 0; b <= 4; b++) if (this.height(x + a * st / 4, z + b * st / 4) < WORLD.seaLevel + .3) { wet = true; break; } if (!wet) continue; const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1); mb.tri(a, c, b); mb.tri(b, c, d); } if (!mb.empty) emit(mb); };
    for (let c = 0; c < 8; c++) put(X0 + c * 800, 560, X0 + (c + 1) * 800, WORLD.maxZ, Q);
    put(X0 - 4000, WORLD.maxZ, WORLD.maxX + 4000, WORLD.maxZ + 4800, 400); put(X0 - 4000, 800, X0, WORLD.maxZ, 400); put(WORLD.maxX, 800, WORLD.maxX + 4000, WORLD.maxZ, 400);
  }
}
export const PAVED = [255, 0, 0]; // pesos de KIND.TERRAIN: só a camada do piso
