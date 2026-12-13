// Malha viária: transforma WAYS em nós e arestas com geometria 3D, índice espacial e caminhos. Puro JS (Node ou navegador).
import { WAYS, ROAD, baseHeight } from './mapdata.js';
import { clamp, lerp, smoothstep, segIntersect, segT } from '../core/math.js';

export const STEP = 4;   // espaçamento das amostras das arestas (m)
const CELL = 32;         // célula do índice espacial (m)
const LEVEL = 3.5;       // diferença de altura que separa níveis (m)

/** Catmull-Rom centrípeta em xz; demais dimensões interpoladas suavemente. */
function spline(pts, closed, step) {
  const n = pts.length;
  const P = i => closed ? pts[(i + n) % n] : i < 0 ? pts[0].map((v, k) => 2 * v - pts[1][k]) : i >= n ? pts[n - 1].map((v, k) => 2 * v - pts[n - 2][k]) : pts[i];
  const D = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])));
  const out = [], segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const t1 = D(p0, p1), t2 = t1 + D(p1, p2), t3 = t2 + D(p2, p3), cnt = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < cnt; k++) {
      const t = lerp(t1, t2, k / cnt), o = new Array(p1.length);
      for (let d = 0; d < 2; d++) {
        const A1 = (t1 - t) / t1 * p0[d] + t / t1 * p1[d], A2 = (t2 - t) / (t2 - t1) * p1[d] + (t - t1) / (t2 - t1) * p2[d], A3 = (t3 - t) / (t3 - t2) * p2[d] + (t - t2) / (t3 - t2) * p3[d];
        const B1 = (t2 - t) / t2 * A1 + t / t2 * A2, B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3;
        o[d] = (t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2;
      }
      const f = k / cnt, g = f * f * (3 - 2 * f);
      for (let d = 2; d < p1.length; d++) o[d] = lerp(p1[d], p2[d], g);
      out.push(o);
    }
  }
  if (!closed) out.push([...pts[n - 1]]);
  return out;
}
function cumulative(x, z, closed) {
  const n = x.length, s = new Float64Array(n + (closed ? 1 : 0));
  for (let i = 1; i < s.length; i++) s[i] = s[i - 1] + Math.hypot(x[i % n] - x[i - 1], z[i % n] - z[i - 1]);
  return s;
}
const norm2 = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
/** terreno-base médio num raio de ~45 m: perfis iniciais coerentes entre vias que se cruzam */
const softBase = (x, z) => { let a = baseHeight(x, z) * 2; for (let k = 0; k < 6; k++) a += baseHeight(x + 45 * Math.cos(k * 1.0472), z + 45 * Math.sin(k * 1.0472)); return a / 8; };
const segCount = w => w.closed ? w.x.length : w.x.length - 1;

export class RoadNetwork {
  constructor(ways = WAYS) {
    this.nodes = []; this.edges = []; this.nodeById = new Map(); this.edgeById = new Map();
    this.overpasses = []; this.warnings = [];
    const W = this._sampleWays(ways);
    this._snapEnds(W); this._profiles(W);
    const cuts = this._intersections(W);
    this._makeNodes(W, cuts); this._makeEdges(W); this._relaxHeights(); this._markBridges(); this._index();
  }

  // 1. amostragem densa das vias (~2 m)
  _sampleWays(defs) {
    return defs.map((d, wi) => {
      const s = spline(d.pts.map(p => [p[0], p[1], p[2] || 0, p[3] === 't' ? 1 : 0]), !!d.closed, 2);
      return { wi, d, cls: ROAD[d.cls], closed: !!d.closed, x: s.map(p => p[0]), z: s.map(p => p[1]), h: s.map(p => p[2]), tun: s.map(p => p[3]), cuts: [] };
    });
  }

  _closestOnOthers(ways, w, x, z, h, maxD) {
    let best = null;
    for (const o of ways) {
      if (o === w) continue;
      const n = o.x.length, m = segCount(o);
      for (let i = 0; i < m; i++) {
        if (Math.abs(o.x[i] - x) > maxD + 4 || Math.abs(o.z[i] - z) > maxD + 4) continue;
        const j = (i + 1) % n, t = segT(x, z, o.x[i], o.z[i], o.x[j], o.z[j]), px = lerp(o.x[i], o.x[j], t), pz = lerp(o.z[i], o.z[j], t), d = Math.hypot(px - x, pz - z);
        if (d < maxD && Math.abs(lerp(o.h[i], o.h[j], t) - h) < LEVEL && (!best || d < best.d)) best = { d, x: px, z: pz, o, k: i, t };
      }
    }
    return best;
  }

  // 2. encaixa extremidades soltas em outras vias próximas
  _snapEnds(ways) {
    for (const w of ways) {
      if (w.closed) continue;
      for (const end of [0, 1]) {
        const i = end ? w.x.length - 1 : 0, b = this._closestOnOthers(ways, w, w.x[i], w.z[i], w.h[i], 24);
        if (!b) continue;
        const dx = b.x - w.x[i], dz = b.z - w.z[i], R = Math.min(24, w.x.length - 1);
        for (let k = 0; k < R; k++) { const q = end ? i - k : i + k, f = 1 - smoothstep(0, R, k); w.x[q] += dx * f; w.z[q] += dz * f; }
      }
    }
  }

  // 3. alturas: terreno-base suavizado + h; túneis interpolam entre as bocas
  _profiles(ways) {
    for (const w of ways) {
      const n = w.x.length;
      w.s = cumulative(w.x, w.z, w.closed); w.L = w.s[w.s.length - 1];
      let b = w.x.map((x, i) => Math.max(softBase(x, w.z[i]), 3));
      for (let i = 0; i < n; i++) if (w.tun[i] > 0.02) {
        let j = i; while (j < n && w.tun[j] > 0.02) j++;
        const a = Math.max(0, i - 1), e = Math.min(n - 1, j);
        for (let k = i; k < j; k++) b[k] = lerp(b[a], b[e], (k - a) / (e - a));
        i = j;
      }
      const win = w.d.cls === 'mount' || w.d.cls === 'dirt' ? 16 : w.d.cls === 'hwy' ? 45 : 24, at = i => w.closed ? (i % n + n) % n : clamp(i, 0, n - 1);
      for (let pass = 0; pass < 3; pass++) {
        const o = new Array(n); let acc = 0;
        for (let k = -win; k <= win; k++) acc += b[at(k)];
        for (let i = 0; i < n; i++) { o[i] = acc / (2 * win + 1); acc += b[at(i + win + 1)] - b[at(i - win)]; }
        b = o;
      }
      w.y = b.map((v, i) => v + w.h[i]);
    }
  }

  // 4. cruzamentos em nível (viram nós) e em desnível (overpasses)
  _intersections(ways) {
    const grid = new Map(), key = (a, b) => a * 100003 + b, raw = [], cellOf = (w, i) => { const j = (i + 1) % w.x.length; return [Math.floor((w.x[i] + w.x[j]) / 32), Math.floor((w.z[i] + w.z[j]) / 32)]; };
    for (const w of ways) for (let i = 0, m = segCount(w); i < m; i++) { const [a, b] = cellOf(w, i), k = key(a, b); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(w.wi, i); }
    const push = (w, i, t, o, k, u) => {
      const j = (i + 1) % w.x.length, l = (k + 1) % o.x.length, x = lerp(w.x[i], w.x[j], t), z = lerp(w.z[i], w.z[j], t);
      const ya = lerp(w.y[i], w.y[j], t), yb = lerp(o.y[k], o.y[l], u), ha = lerp(w.h[i], w.h[j], t), hb = lerp(o.h[k], o.h[l], u);
      if (Math.abs(ya - yb) > 12 || Math.abs(ha - hb) > LEVEL) this.overpasses.push({ x, z, upper: ya > yb ? w.d.id : o.d.id, lower: ya > yb ? o.d.id : w.d.id, gap: Math.abs(ya - yb) });
      else raw.push({ x, z, y: (ya + yb) / 2, a: w, sa: w.s[i] + (w.s[i + 1] - w.s[i]) * t, b: o, sb: o.s[k] + (o.s[k + 1] - o.s[k]) * u });
    };
    for (const w of ways) for (let i = 0, m = segCount(w); i < m; i++) {
      const j = (i + 1) % w.x.length, [cx, cz] = cellOf(w, i);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const c = grid.get(key(cx + a, cz + b)); if (!c) continue;
        for (let q = 0; q < c.length; q += 2) {
          if (c[q] <= w.wi) continue;
          const o = ways[c[q]], k = c[q + 1], l = (k + 1) % o.x.length, r = segIntersect(w.x[i], w.z[i], w.x[j], w.z[j], o.x[k], o.z[k], o.x[l], o.z[l]);
          if (r) push(w, i, r[0], o, k, r[1]);
        }
      }
    }
    // extremidade encostada sem cruzar de fato
    for (const w of ways) {
      if (w.closed) continue;
      for (const end of [0, 1]) {
        const i = end ? w.x.length - 1 : 0, x = w.x[i], z = w.z[i];
        if (raw.some(r => (r.a === w || r.b === w) && Math.hypot(r.x - x, r.z - z) < 10)) continue;
        const b = this._closestOnOthers(ways, w, x, z, w.h[i], 4);
        if (b) push(w, end ? i - 1 : 0, end ? 1 : 0, b.o, b.k, b.t);
      }
    }
    return raw;
  }

  // 5. nós: agrupa cruzamentos a menos de 14 m no mesmo nível
  _makeNodes(ways, raw) {
    const nodes = [], names = new Set();
    const addCut = (nd, w, s) => { if (w.closed && s >= w.L - 0.01) s -= w.L; if (!w.cuts.some(c => c.nd === nd && Math.abs(c.s - s) < 40)) w.cuts.push({ s, nd }); };
    for (const r of raw) {
      let nd = nodes.find(n => Math.hypot(n.x - r.x, n.z - r.z) < 14 && Math.abs(n.ys[0] - r.y) < 9);
      if (!nd) {
        const [p, q] = r.a.wi < r.b.wi ? [r.a, r.b] : [r.b, r.a];
        let id = `${p.d.id}*${q.d.id}`, k = 2; while (names.has(id)) id = `${p.d.id}*${q.d.id}#${k++}`;
        names.add(id); nd = { id, x: r.x, z: r.z, ys: [], ways: new Set() }; nodes.push(nd);
      }
      nd.ys.push(r.y); nd.ways.add(r.a.d.id).add(r.b.d.id); addCut(nd, r.a, r.sa); addCut(nd, r.b, r.sb);
    }
    for (const w of ways) {
      if (w.closed) { if (!w.cuts.length) this.warnings.push(`via fechada sem ligação: ${w.d.id}`); continue; }
      for (const end of [0, 1]) {
        const s = end ? w.L : 0, c = w.cuts.find(c => Math.abs(c.s - s) < 14);
        if (c) { c.s = s; continue; }
        const i = end ? w.x.length - 1 : 0, nd = { id: `${w.d.id}:${end ? 'b' : 'a'}`, x: w.x[i], z: w.z[i], ys: [w.y[i]], ways: new Set([w.d.id]) };
        nodes.push(nd); w.cuts.push({ s, nd });
      }
    }
    nodes.forEach((n, i) => { n.idx = i; n.y = n.ys.reduce((a, b) => a + b, 0) / n.ys.length; n.edges = []; n.ways = [...n.ways]; delete n.ys; this.nodeById.set(n.id, n); });
    this.nodes = nodes;
  }

  // 6. arestas entre cortes consecutivos, reamostradas a ~STEP m
  _makeEdges(ways) {
    for (const w of ways) {
      w.cuts.sort((a, b) => a.s - b.s);
      const C = w.cuts, n = w.x.length, pairs = [];
      for (let i = 0; i + 1 < C.length; i++) pairs.push([C[i], C[i + 1], C[i + 1].s - C[i].s]);
      if (w.closed && C.length) pairs.push([C[C.length - 1], C[0], w.L - C[C.length - 1].s + C[0].s]);
      let cur = 0;
      const sample = s => {
        if (w.closed) s = (s % w.L + w.L) % w.L;
        if (s < w.s[cur]) cur = 0;
        while (cur + 2 < w.s.length && w.s[cur + 1] < s) cur++;
        const i = cur, j = (i + 1) % n, t = clamp((s - w.s[i]) / ((w.s[i + 1] - w.s[i]) || 1), 0, 1), f = a => lerp(a[i], a[j], t);
        return [f(w.x), f(w.y), f(w.z), f(w.h), f(w.tun)];
      };
      pairs.forEach(([a, b, len], pi) => {
        if (len < 6) { this.warnings.push(`aresta curta demais em ${w.d.id} (${len.toFixed(1)} m) ${a.nd.id} → ${b.nd.id}`); return; }
        const N = Math.max(2, Math.round(len / STEP)) + 1, F = () => new Float32Array(N), U = () => new Uint8Array(N);
        const e = {
          id: `${w.d.id}/${pi}`, idx: this.edges.length, way: w.d.id, name: w.d.name, cls: w.d.cls,
          half: w.cls.half, walk: w.cls.walk, lanes: w.cls.lanes, vmax: w.cls.vmax, rail: w.cls.rail,
          a: a.nd.idx, b: b.nd.idx, n: N, len: 0, x: F(), y: F(), z: F(), tx: F(), tz: F(), s: F(), h: F(), tunnel: U(), bridge: U(),
        };
        for (let i = 0; i < N; i++) { const p = sample(a.s + len * i / (N - 1)); e.x[i] = p[0]; e.y[i] = p[1]; e.z[i] = p[2]; e.h[i] = p[3]; e.tunnel[i] = p[4] > 0.5 ? 1 : 0; }
        // extremidades exatamente no nó
        for (const [nd, i0] of [[a.nd, 0], [b.nd, N - 1]]) {
          const dx = nd.x - e.x[i0], dz = nd.z - e.z[i0], R = Math.min(5, N - 1);
          for (let k = 0; k < R; k++) { const q = i0 ? i0 - k : k, f = 1 - k / R; e.x[q] += dx * f; e.z[q] += dz * f; }
        }
        for (let i = 1; i < N; i++) e.s[i] = e.s[i - 1] + Math.hypot(e.x[i] - e.x[i - 1], e.z[i] - e.z[i - 1]);
        e.len = e.s[N - 1];
        const da = a.nd.y - e.y[0], db = b.nd.y - e.y[N - 1], R = Math.min(e.len / 2, 70);
        for (let i = 0; i < N; i++) e.y[i] += da * (1 - smoothstep(0, R, e.s[i])) + db * (1 - smoothstep(0, R, e.len - e.s[i]));
        for (let i = 0; i < N; i++) { const p = Math.max(0, i - 1), q = Math.min(N - 1, i + 1), [x, z] = norm2(e.x[q] - e.x[p], e.z[q] - e.z[p]); e.tx[i] = x; e.tz[i] = z; }
        this.edges.push(e); this.edgeById.set(e.id, e); a.nd.edges.push(e.idx); b.nd.edges.push(e.idx);
      });
    }
  }

  // 7. relaxação global de alturas: limita inclinação e curvatura vertical, mantém junções planas e o vão dos viadutos
  _relaxHeights(iterations = 260) {
    for (const nd of this.nodes) {
      nd.degree = nd.edges.length; nd.radius = 2;
      if (nd.degree >= 3) { let m = 0; for (const ei of nd.edges) m = Math.max(m, this.edges[ei].half); nd.radius = m + 3; }
      nd._pins = [];
      for (const ei of new Set(nd.edges)) {
        const e = this.edges[ei];
        for (const from of [0, 1]) { if ((from ? e.b : e.a) !== nd.idx) continue; for (let i = 0; i < e.n; i++) { const d = from ? e.len - e.s[i] : e.s[i]; if (d <= nd.radius && d < e.len * 0.45) nd._pins.push(e.y, i); } }
      }
    }
    const spans = [];
    for (const o of this.overpasses) {
      const find = id => { let b = null; for (const e of this.edges) if (e.way === id) for (let i = 0; i < e.n; i++) { const d = (e.x[i] - o.x) ** 2 + (e.z[i] - o.z) ** 2; if (!b || d < b.d) b = { d, e, i }; } return b; };
      const u = find(o.upper), l = find(o.lower); if (u && l) spans.push([u, l, o]);
    }
    for (let it = 0; it < iterations; it++) {
      const stride = it < 120 ? [48, 24, 12, 6, 3, 1][it % 6] : 1; // multiescala: corrige desníveis longos rapidamente
      for (const e of this.edges) {
        const k = Math.min(stride, e.n - 1), G = ROAD[e.cls].grade * 0.97 * STEP * k, K = STEP * STEP / ROAD[e.cls].vr, y = e.y, n = e.n, fwd = it & 1;
        for (let q = 0; q < n - k; q++) { const i = fwd ? q : n - 1 - k - q, d = y[i + k] - y[i]; if (d > G) { const c = (d - G) / 2; y[i] += c; y[i + k] -= c; } else if (d < -G) { const c = (d + G) / 2; y[i] += c; y[i + k] -= c; } }
        for (let q = 1; q < n - 1; q++) { const i = fwd ? q : n - 1 - q, c = y[i - 1] - 2 * y[i] + y[i + 1]; const v = c > K ? c - K : c < -K ? c + K : 0; if (v) { y[i] += v * 0.3; y[i - 1] -= v * 0.15; y[i + 1] -= v * 0.15; } }
      }
      for (const [u, l] of spans) { const g = u.e.y[u.i] - l.e.y[l.i], v = 6.6 - g; if (v > 0) for (let k = -6; k <= 6; k++) { const a = u.i + k, b = l.i + k; if (a >= 0 && a < u.e.n) u.e.y[a] += v * 0.35; if (b >= 0 && b < l.e.n) l.e.y[b] -= v * 0.15; } }
      for (const nd of this.nodes) { const p = nd._pins; if (!p.length) continue; let a = 0; for (let k = 0; k < p.length; k += 2) a += p[k][p[k + 1]]; a /= p.length / 2; nd.y = a; for (let k = 0; k < p.length; k += 2) p[k][p[k + 1]] = a; }
    }
    for (const [u, l, o] of spans) o.gap = u.e.y[u.i] - l.e.y[l.i];
    for (const nd of this.nodes) delete nd._pins;
  }
  _markBridges() {
    for (const e of this.edges) for (let i = 0; i < e.n; i++) { const b = baseHeight(e.x[i], e.z[i]); e.bridge[i] = !e.tunnel[i] && e.y[i] - Math.max(b, -1) > 2.2 && (e.h[i] > 1.2 || b < 0.5) ? 1 : 0; }
  }

  _index() {
    const g = this.grid = new Map();
    for (const e of this.edges) {
      const m = e.half + e.walk + 2;
      for (let i = 0; i + 1 < e.n; i++) {
        const x0 = Math.floor((Math.min(e.x[i], e.x[i + 1]) - m) / CELL), x1 = Math.floor((Math.max(e.x[i], e.x[i + 1]) + m) / CELL);
        const z0 = Math.floor((Math.min(e.z[i], e.z[i + 1]) - m) / CELL), z1 = Math.floor((Math.max(e.z[i], e.z[i + 1]) + m) / CELL);
        for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const k = a * 4096 + b; let c = g.get(k); if (!c) g.set(k, c = []); c.push(e.idx, i); }
      }
    }
  }

  /** Visita os segmentos (aresta, i) indexados na célula de (x,z). Alcance garantido: meia-largura + calçada + 2 m. */
  forSegments(x, z, fn) {
    const c = this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (c) for (let q = 0; q < c.length; q += 2) fn(this.edges[c[q]], c[q + 1]);
  }

  /**
   * Projeção na via mais próxima (yRef escolhe o nível: só considera vias com y <= yRef + 2.5).
   * → null | { edge, i, t, s, lateral (+ = direita do sentido a→b), dist, x, y, z, tx, tz }
   */
  nearest(x, z, yRef = Infinity, maxDist = 60) {
    let best = null, bd = maxDist * maxDist;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), R = Math.ceil(maxDist / CELL);
    for (let r = 0; r <= R; r++) {
      if (best && Math.sqrt(bd) < (r - 1) * CELL) break;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
        const c = this.grid.get((cx + a) * 4096 + cz + b); if (!c) continue;
        for (let q = 0; q < c.length; q += 2) {
          const e = this.edges[c[q]], i = c[q + 1], t = segT(x, z, e.x[i], e.z[i], e.x[i + 1], e.z[i + 1]);
          const px = lerp(e.x[i], e.x[i + 1], t), pz = lerp(e.z[i], e.z[i + 1], t), d = (px - x) ** 2 + (pz - z) ** 2;
          if (d >= bd) continue;
          const y = lerp(e.y[i], e.y[i + 1], t); if (y > yRef + 2.5) continue;
          bd = d; best = { edge: e, i, t, x: px, y, z: pz };
        }
      }
    }
    if (!best) return null;
    const { edge: e, i, t } = best, [tx, tz] = norm2(lerp(e.tx[i], e.tx[i + 1], t), lerp(e.tz[i], e.tz[i + 1], t));
    best.tx = tx; best.tz = tz; best.s = lerp(e.s[i], e.s[i + 1], t); best.dist = Math.sqrt(bd);
    best.lateral = (x - best.x) * -tz + (z - best.z) * tx;
    return best;
  }

  node(id) { const n = typeof id === 'number' ? this.nodes[id] : typeof id === 'object' ? id : this.nodeById.get(id); if (!n) throw new Error(`nó inexistente: ${id}`); return n; }
  other(edge, nodeIdx) { return edge.a === nodeIdx ? edge.b : edge.a; }
  /** Direção [dx,dz] com que a aresta SAI do nó. */
  armDir(edge, nodeIdx) {
    const k = Math.min(edge.n - 1, 4), l = edge.n - 1;
    return edge.a === nodeIdx ? norm2(edge.x[k] - edge.x[0], edge.z[k] - edge.z[0]) : norm2(edge.x[l - k] - edge.x[l], edge.z[l - k] - edge.z[l]);
  }
  nearestNode(x, z, filter) {
    let b = null, bd = Infinity;
    for (const n of this.nodes) { if (filter && !filter(n)) continue; const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; b = n; } }
    return b;
  }

  /**
   * Caminho mínimo entre nós. opts: { forbidFirst: idxAresta, avoid: Set(way|cls), cost: edge => número }
   * → [{ edge, dir: 1|-1 }] ou null
   */
  path(from, to, opts = {}) {
    const A = this.node(from), B = this.node(to), dist = new Map([[A.idx + ':-1', 0]]), prev = new Map(), open = [[0, A.idx, -1]];
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [d, n, via] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      const key = n + ':' + via; if (d > dist.get(key)) continue;
      if (n === B.idx && via !== -1) { const out = []; let k = key; while (prev.has(k)) { const p = prev.get(k); out.push(p.step); k = p.key; } return out.reverse(); }
      for (const ei of this.nodes[n].edges) {
        if (ei === via || (via === -1 && ei === opts.forbidFirst)) continue;
        const e = this.edges[ei]; if (opts.avoid && (opts.avoid.has(e.way) || opts.avoid.has(e.cls))) continue;
        const m = this.other(e, n); let turn = 0;
        if (via >= 0) { const u = this.armDir(this.edges[via], n), v = this.armDir(e, n); if (u[0] * v[0] + u[1] * v[1] > 0.8) turn = 1500; } // retorno fechado demais
        const nd = d + (opts.cost ? opts.cost(e) : e.len) + turn, nk = m + ':' + ei;
        if (nd < (dist.get(nk) ?? Infinity)) { dist.set(nk, nd); prev.set(nk, { key, step: { edge: e, dir: e.a === n ? 1 : -1 } }); open.push([nd, m, ei]); }
      }
    }
    return null;
  }
}
