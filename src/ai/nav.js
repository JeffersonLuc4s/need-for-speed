// Navegação comum: GPS do jogador, faixas e projeções sem alocação sobre a malha viária. Puro JS.
import { clamp, lerp } from '../core/math.js';

/** GPS: melhor caminho de `from` a `to` ({x,z} ou [x,z]) pelas vias. → { points:[[x,y,z]…], length, steps } ou null */
export function findRoute(world, from, to, opts = {}) {
  const net = world.network, P = p => Array.isArray(p) ? { x: p[0], z: p[p.length - 1], y: p.length > 2 ? p[1] : undefined } : p, a = P(from), b = P(to);
  const ra = net.nearest(a.x, a.z, a.y === undefined ? Infinity : a.y, 400), rb = net.nearest(b.x, b.z, b.y === undefined ? Infinity : b.y, 400); if (!ra || !rb) return null;
  const pts = []; let length = 0; const push = (x, y, z) => { const l = pts[pts.length - 1]; if (l) { const d = Math.hypot(x - l[0], z - l[2]); if (d < .5) return; length += d; } pts.push([x, y, z]); };
  const run = (e, s0, s1) => { const d = s1 >= s0 ? 1 : -1, q = sampleEdge(e, s0); push(q.x, q.y, q.z); for (let i = d > 0 ? 0 : e.n - 1; i >= 0 && i < e.n; i += d) if ((e.s[i] - s0) * d > 0 && (s1 - e.s[i]) * d > 0) push(e.x[i], e.y[i], e.z[i]); sampleEdge(e, s1, q); push(q.x, q.y, q.z); };
  if (ra.edge === rb.edge) { run(ra.edge, ra.s, rb.s); return { points: pts, length, steps: [] }; }
  let best = null; const cost = opts.cost || (e => e.len * COST[e.cls]);
  for (const [na, da] of [[ra.edge.a, ra.s], [ra.edge.b, ra.edge.len - ra.s]]) for (const [nb, db] of [[rb.edge.a, rb.s], [rb.edge.b, rb.edge.len - rb.s]]) {
    const p = na === nb ? [] : net.path(na, nb, { forbidFirst: ra.edge.idx, cost }); if (!p) continue; let c = (da + db) * COST[ra.edge.cls]; for (const s of p) c += cost(s.edge);
    if (p.length && p[p.length - 1].edge === rb.edge) c += 400; if (!best || c < best.c) best = { c, p, na, nb };
  }
  if (!best) return null;
  run(ra.edge, ra.s, best.na === ra.edge.a ? 0 : ra.edge.len); for (const s of best.p) run(s.edge, s.dir > 0 ? 0 : s.edge.len, s.dir > 0 ? s.edge.len : 0); run(rb.edge, best.nb === rb.edge.a ? 0 : rb.edge.len, rb.s);
  return { points: pts, length, steps: best.p };
}
const COST = { hwy: .8, avenue: .95, street: 1.1, ramp: 1, mount: 1.1, port: 1.1, track: 3, runway: 2, dirt: 2 };

/** Dijkstra enxuto sobre os nós, com vetores reaproveitados: para quem recalcula caminho o tempo todo (polícia). */
export class RoadFinder {
  constructor(net, forbid = FORBID) { const n = net.nodes.length; this.net = net; this.dist = new Float32Array(n); this.via = new Int16Array(n); this.prev = new Int16Array(n); this.done = new Uint8Array(n); this.open = new Int16Array(n * 4); this.ok = net.edges.map(e => !forbid.has(e.cls)); }
  /** Distâncias de `from` a todos os nós (ou só até `to`). blockEdge: aresta proibida na saída. */
  flood(from, blockEdge = -1, to = -1) {
    const { net, dist, via, prev, done, open } = this; dist.fill(1e9); done.fill(0); let m = 0; dist[from] = 0; via[from] = -1; open[m++] = from; this.from = from;
    while (m) {
      let b = 0; for (let i = 1; i < m; i++) if (dist[open[i]] < dist[open[b]]) b = i; const n = open[b]; open[b] = open[--m]; if (done[n]) continue; done[n] = 1; if (n === to) return;
      for (const ei of net.nodes[n].edges) { if (!this.ok[ei] || (n === from && ei === blockEdge)) continue; const e = net.edges[ei], o = e.a === n ? e.b : e.a, d = dist[n] + e.len * COST[e.cls]; if (d < dist[o] && m < open.length) { dist[o] = d; via[o] = ei; prev[o] = n; open[m++] = o; } }
    }
  }
  /** Depois de flood(): arestas (índices, na ordem) até `to` em out → custo ou -1 */
  trace(to, out) { out.length = 0; if (!this.done[to]) return -1; for (let n = to; n !== this.from; n = this.prev[n]) out.push(this.via[n]); out.reverse(); return this.dist[to]; }
}
const FORBID = new Set(['track', 'runway']);

/** Ponto da aresta a s metros do início. Preenche e devolve `o` {x,y,z,tx,tz,i}. */
export function sampleEdge(e, s, o = {}) {
  s = clamp(s, 0, e.len); let i = Math.min(e.n - 2, Math.floor(s / e.len * (e.n - 1))); while (i > 0 && e.s[i] > s) i--; while (i < e.n - 2 && e.s[i + 1] < s) i++;
  const t = clamp((s - e.s[i]) / (e.s[i + 1] - e.s[i]), 0, 1); o.x = lerp(e.x[i], e.x[i + 1], t); o.y = lerp(e.y[i], e.y[i + 1], t); o.z = lerp(e.z[i], e.z[i + 1], t);
  const tx = lerp(e.tx[i], e.tx[i + 1], t), tz = lerp(e.tz[i], e.tz[i + 1], t), l = Math.hypot(tx, tz) || 1; o.tx = tx / l; o.tz = tz / l; o.i = i; return o;
}
/** Centro da faixa k (0 = junto ao canteiro) à direita do eixo, no sentido de marcha (m, positivo). */
export function laneOffset(e, k) { const n = Math.max(1, e.lanes), w = laneWidth(e); return clamp(k, 0, n - 1) * w + w * .5 + (n === 1 ? (e.half - w) * .28 : .25); }
export const laneWidth = e => Math.min(3.9, (e.half - .6) / Math.max(1, e.lanes));
