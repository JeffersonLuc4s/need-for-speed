// Triangulação de Delaunay com restrições, em 2D. Base das superfícies recortadas (caixas de roda, faróis, vidros) da carroceria.
const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
function inCircle(ax, ay, bx, by, cx, cy, px, py) {
  const dx = ax - px, dy = ay - py, ex = bx - px, ey = by - py, fx = cx - px, fy = cy - py;
  const ap = dx * dx + dy * dy, bp = ex * ex + ey * ey, cp = fx * fx + fy * fy;
  return dx * (ey * cp - bp * fy) - dy * (ex * cp - bp * fx) + ap * (ex * fy - ey * fx);
}
const nx = e => e % 3 === 2 ? e - 2 : e + 1, pv = e => e % 3 === 0 ? e + 2 : e - 1;

class Mesh2 {
  constructor(xy) {
    const n = xy.length / 2; this.n = n; this.p = new Float64Array(n * 2 + 6); this.p.set(xy); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, xy[i * 2]); x1 = Math.max(x1, xy[i * 2]); y0 = Math.min(y0, xy[i * 2 + 1]); y1 = Math.max(y1, xy[i * 2 + 1]); }
    const d = Math.max(x1 - x0, y1 - y0) * 20 + 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; this.p.set([cx - d, cy - d * .9, cx + d, cy - d * .8, cx, cy + d], n * 2);
    this.t = [n, n + 1, n + 2]; this.h = [-1, -1, -1]; this.v2e = new Int32Array(n + 3).fill(-1); this.last = 0; this.fixed = new Set();
  }
  o(a, b, c) { const p = this.p; return orient(p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1], p[c * 2], p[c * 2 + 1]); }
  link(a, b) { this.h[a] = b; if (b >= 0) this.h[b] = a; }
  locate(i) {
    let t = this.last;
    for (let guard = 0; guard < 1e5; guard++) { let moved = false; for (let k = 0; k < 3; k++) { const e = t * 3 + k; if (this.o(this.t[e], this.t[nx(e)], i) < 0 && this.h[e] >= 0) { t = this.h[e] / 3 | 0; moved = true; break; } } if (!moved) return t; }
    throw new Error('cdt: laço na busca');
  }
  flip(a) { // troca a diagonal do quadrilátero formado pelos dois triângulos vizinhos à aresta a
    const t = this.t, h = this.h, b = h[a], al = nx(a), ar = pv(a), br = nx(b), bl = pv(b), p0 = t[ar], p1 = t[bl]; t[a] = p1; t[b] = p0; const hb = h[bl], ha = h[ar]; this.link(a, hb); this.link(b, ha); this.link(ar, bl);
    const v = this.v2e; v[t[a]] = a; v[t[al]] = al; v[t[ar]] = ar; v[t[b]] = b; v[t[br]] = br; v[t[bl]] = bl; return [a, al, b, br];
  }
  bad(a) { const b = this.h[a]; if (b < 0) return false; const t = this.t, p = this.p, i = t[a] * 2, j = t[nx(a)] * 2, k = t[pv(a)] * 2, q = t[pv(b)] * 2; return inCircle(p[i], p[i + 1], p[j], p[j + 1], p[k], p[k + 1], p[q], p[q + 1]) > 1e-12; }
  insert(i) {
    const f = this.locate(i), e = f * 3, T = this.t, H = this.h, [a, b, c] = [T[e], T[e + 1], T[e + 2]], [ha, hb, hc] = [H[e], H[e + 1], H[e + 2]], g = T.length;
    T[e + 2] = i; T.push(b, c, i, c, a, i); H.push(-1, -1, -1, -1, -1, -1); this.link(e, ha); this.link(g, hb); this.link(g + 3, hc); this.link(e + 1, g + 2); this.link(g + 1, g + 5); this.link(g + 4, e + 2);
    const v = this.v2e; v[a] = e; v[b] = g; v[c] = g + 3; v[i] = e + 2; this.last = f; const st = [e, g, g + 3];
    while (st.length) { const q = st.pop(); if (this.bad(q)) { const r = this.flip(q); for (const s of r) if (T[pv(s)] === i) st.push(s); } }
  }
  edge(a, b) { let e = this.v2e[a]; const s = e; do { if (this.t[nx(e)] === b) return e; e = this.h[pv(e)]; } while (e !== s && e >= 0); return -1; }
  constrain(a, b) {
    if (a === b) return; const key = (x, y) => x < y ? x + ',' + y : y + ',' + x; if (this.edge(a, b) >= 0) { this.fixed.add(key(a, b)); return; }
    let e = this.v2e[a]; const s = e; const q = []; // arestas cruzadas
    do { const u = this.t[nx(e)], w = this.t[pv(e)], ou = this.o(a, b, u), ow = this.o(a, b, w); if (ou < 0 && ow > 0 && this.o(u, w, a) * this.o(u, w, b) < 0) { q.push(nx(e)); break; } e = this.h[pv(e)]; } while (e !== s && e >= 0);
    if (!q.length) return; const pairs = []; let c = q[0];
    for (let g = 0; g < 1e4; g++) { pairs.push([this.t[c], this.t[nx(c)]]); const d = this.h[c], k = this.t[pv(d)]; if (k === b) break; c = this.o(a, b, k) > 0 ? nx(d) : pv(d); if (this.o(a, b, k) > 0) { if (!(this.o(a, b, this.t[c]) * this.o(a, b, this.t[nx(c)]) < 0)) c = pv(d); } else if (!(this.o(a, b, this.t[c]) * this.o(a, b, this.t[nx(c)]) < 0)) c = nx(d); }
    for (let g = 0; pairs.length && g < 1e4; g++) {
      const [u, w] = pairs.shift(), d = this.edge(u, w); if (d < 0) continue; const p0 = this.t[pv(d)], p1 = this.t[pv(this.h[d])];
      if (this.o(p0, p1, u) * this.o(p0, p1, w) >= 0) { pairs.push([u, w]); continue; } // quadrilátero côncavo: tenta depois
      this.flip(d); if (p0 !== a && p0 !== b && p1 !== a && p1 !== b || (p0 !== a || p1 !== b) && (p0 !== b || p1 !== a)) if (this.o(a, b, p0) * this.o(a, b, p1) < 0) pairs.push([p0, p1]);
    }
    this.fixed.add(key(a, b));
  }
  polish() { const key = (x, y) => x < y ? x + ',' + y : y + ',' + x; for (let pass = 0, ch = 1; ch && pass < 6; pass++) { ch = 0; for (let e = 0; e < this.t.length; e++) if (this.h[e] > e && this.bad(e) && !this.fixed.has(key(this.t[e], this.t[nx(e)]))) { const d = this.h[e], u = this.t[e], w = this.t[nx(e)], p0 = this.t[pv(e)], p1 = this.t[pv(d)]; if (this.o(p0, p1, u) * this.o(p0, p1, w) < 0) { this.flip(e); ch++; } } } }
}

const segX = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx; if (Math.abs(den) < 1e-12) return null; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t > -1e-6 && t < 1.000001 && u > -1e-6 && u < 1.000001 ? [t, u] : null; };
export function inPoly(poly, x, y) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
const segD2 = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0, ex = p[0] - a[0] - dx * t, ey = p[1] - a[1] - dy * t; return ex * ex + ey * ey; };

/**
 * Domínio 2D recortado → triângulos por região.
 * outer: polígono externo. regions: [{ name, poly }] (a última que contém o triângulo vence; name null = furo). lines: polilinhas que não podem ser cruzadas (vincos).
 * grid: pontos internos soltos [[x,y]], descartados a menos de `clear` m de qualquer restrição.
 * → { pts:[[x,y]], tris:[a,b,c,…] anti-horários, tag:[nome por triângulo] }
 */
export function trimmed(outer, regions, lines, grid, clear = .012, base = 'paint') {
  const segs = [], add = (pl, closed) => { for (let i = 0; i + 1 < pl.length + (closed ? 1 : 0); i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6) segs.push({ a, b, cut: [] }); } };
  add(outer, true); for (const r of regions) add(r.poly, true); for (const l of lines) add(l, false);
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) { const A = segs[i], B = segs[j]; if (Math.max(A.a[0], A.b[0]) < Math.min(B.a[0], B.b[0]) - 1e-6 || Math.min(A.a[0], A.b[0]) > Math.max(B.a[0], B.b[0]) + 1e-6 || Math.max(A.a[1], A.b[1]) < Math.min(B.a[1], B.b[1]) - 1e-6 || Math.min(A.a[1], A.b[1]) > Math.max(B.a[1], B.b[1]) + 1e-6) continue; const x = segX(A.a, A.b, B.a, B.b); if (x) { const P = [A.a[0] + (A.b[0] - A.a[0]) * x[0], A.a[1] + (A.b[1] - A.a[1]) * x[0]]; A.cut.push([x[0], P]); B.cut.push([x[1], P]); } else for (const [S, p] of [[A, B.a], [A, B.b], [B, A.a], [B, A.b]]) if (segD2(p, S.a, S.b) < 1e-12) { const dx = S.b[0] - S.a[0], dy = S.b[1] - S.a[1]; S.cut.push([((p[0] - S.a[0]) * dx + (p[1] - S.a[1]) * dy) / (dx * dx + dy * dy), p]); } }
  const pts = [], cells = new Map(), T = 2e-4; // funde pontos a menos de 0,2 mm
  const id = p => { const cx = Math.round(p[0] / T / 4), cy = Math.round(p[1] / T / 4); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const k of cells.get((cx + i) + ':' + (cy + j)) || []) if (Math.hypot(pts[k][0] - p[0], pts[k][1] - p[1]) < T) return k; const k = pts.length, c = cx + ':' + cy; pts.push([p[0], p[1]]); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(k); return k; };
  const cons = []; for (const s of segs) { const c = [[0, s.a], ...s.cut.filter(q => q[0] > 1e-6 && q[0] < 1 - 1e-6), [1, s.b]].sort((a, b) => a[0] - b[0]); for (let i = 0; i + 1 < c.length; i++) { const a = id(c[i][1]), b = id(c[i + 1][1]); if (a !== b) cons.push([a, b]); } }
  const c2 = clear * clear; for (const g of grid) if (inPoly(outer, g[0], g[1]) && !segs.some(s => Math.min(s.a[0], s.b[0]) < g[0] + clear && Math.max(s.a[0], s.b[0]) > g[0] - clear && segD2(g, s.a, s.b) < c2)) id(g);
  const xy = new Float64Array(pts.length * 2); let h = 7; const J = () => { h = Math.imul(h, 1103515245) + 12345 & 0x7fffffff; return (h / 0x7fffffff - .5) * 2e-7; }; pts.forEach((p, i) => { xy[i * 2] = p[0] + J(); xy[i * 2 + 1] = p[1] + J(); });
  const M = new Mesh2(xy), order = [...pts.keys()]; for (let i = order.length - 1; i > 0; i--) { h = Math.imul(h, 1103515245) + 12345 & 0x7fffffff; const j = h % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } for (const i of order) M.insert(i); for (const [a, b] of cons) M.constrain(a, b); M.polish();
  const tris = [], tag = []; for (let t = 0; t < M.t.length; t += 3) { const [a, b, c] = [M.t[t], M.t[t + 1], M.t[t + 2]]; if (a >= M.n || b >= M.n || c >= M.n || M.o(a, b, c) < 1e-9) continue; const x = (pts[a][0] + pts[b][0] + pts[c][0]) / 3, y = (pts[a][1] + pts[b][1] + pts[c][1]) / 3; if (!inPoly(outer, x, y)) continue; let nm = base; for (const r of regions) if (inPoly(r.poly, x, y)) nm = r.name; if (nm !== null) { tris.push(a, b, c); tag.push(nm); } }
  return { pts, tris, tag };
}

/** Arestas [a, b, vértice oposto] (a→b no sentido do triângulo da região A) que separam a região A do resto (ou de B, se dado). */
export function borders(m, A, B) {
  const own = new Map(); for (let t = 0; t < m.tag.length; t++) for (let k = 0; k < 3; k++) own.set(m.tris[t * 3 + k] + ',' + m.tris[t * 3 + (k + 1) % 3], t); const out = [];
  for (let t = 0; t < m.tag.length; t++) if (m.tag[t] === A) for (let k = 0; k < 3; k++) { const a = m.tris[t * 3 + k], b = m.tris[t * 3 + (k + 1) % 3], o = own.get(b + ',' + a), g = o === undefined ? null : m.tag[o]; if (g !== A && (B === undefined || g === B)) out.push([a, b, m.tris[t * 3 + (k + 2) % 3]]); }
  return out;
}

/** Arredonda quinas e subdivide lados. pts: [x, y, raio?]; step: comprimento máximo do lado. */
export function roundPoly(pts, r = .02, step = .12, seg = 3) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], R = p[2] ?? r, la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(R, la * .48, lb * .48);
    if (k < .002) { out.push([p[0], p[1]]); continue; } const A = [p[0] + (a[0] - p[0]) / la * k, p[1] + (a[1] - p[1]) / la * k], B = [p[0] + (b[0] - p[0]) / lb * k, p[1] + (b[1] - p[1]) / lb * k];
    for (let j = 0; j <= seg; j++) { const t = j / seg, u = 1 - t; out.push([A[0] * u * u + 2 * p[0] * u * t + B[0] * t * t, A[1] * u * u + 2 * p[1] * u * t + B[1] * t * t]); }
  }
  const res = []; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length], k = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / step)); for (let j = 0; j < k; j++) res.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); } return res;
}
/** Afasta o contorno d m para fora (d > 0) pela bissetriz de cada vértice. */
export function offsetPoly(poly, d) {
  let A = 0; const n = poly.length; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; } const s = A > 0 ? 1 : -1;
  return poly.map((p, i) => { const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n]; let ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1]; const lu = Math.hypot(ux, uy) || 1, lv = Math.hypot(vx, vy) || 1; ux /= lu; uy /= lu; vx /= lv; vy /= lv; let mx = uy + vy, my = -ux - vx; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const c = Math.max(.5, mx * uy - my * ux); return [p[0] + mx * d * s / c, p[1] + my * d * s / c]; });
}
