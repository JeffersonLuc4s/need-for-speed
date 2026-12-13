// Rotas de corrida: sequência de nós → linha central contínua com largura, curvatura, progresso e barreiras. Puro JS.
import { clamp, lerp } from '../core/math.js';

export const ROUTE_STEP = 4;

/**
 * @param {RoadNetwork} net
 * @param {Array<string|number|[number,number]>} waypoints ids de nós (ou [x,z] → nó mais próximo). Entre dois waypoints usa o menor caminho.
 *   Caso especial: ['way:autodromo'] percorre uma via FECHADA inteira (closed implícito).
 * @param {{closed?:boolean, avoid?:string[], reverse?:boolean}} opts  avoid: ids de via ou classes proibidas
 * @returns {Route}
 */
export function buildRoute(net, waypoints, opts = {}) {
  if (typeof waypoints[0] === 'string' && waypoints[0].startsWith('way:')) {
    const st = net.edges.filter(e => e.way === waypoints[0].slice(4)).map(edge => ({ edge, dir: opts.reverse ? -1 : 1 }));
    if (!st.length) throw new Error('via inexistente: ' + waypoints[0]);
    return new Route(net, opts.reverse ? st.reverse() : st, true);
  }
  let wp = waypoints.map(w => Array.isArray(w) ? net.nearestNode(w[0], w[1], n => n.degree > 1) : net.node(w));
  if (opts.reverse) wp = [...wp].reverse();
  if (opts.closed && wp[0] !== wp[wp.length - 1]) wp.push(wp[0]);
  const avoid = opts.avoid?.length ? new Set(opts.avoid) : undefined, steps = [];
  for (let i = 0; i + 1 < wp.length; i++) {
    const last = steps[steps.length - 1], p = net.path(wp[i], wp[i + 1], { forbidFirst: last?.edge.idx, avoid });
    if (!p) throw new Error(`rota sem caminho: ${wp[i].id} → ${wp[i + 1].id}`);
    steps.push(...p);
  }
  return new Route(net, steps, !!opts.closed);
}

export class Route {
  constructor(net, steps, closed) {
    this.net = net; this.steps = steps; this.closed = closed;
    const P = []; // [x, y, z, half, edgeIdx, edgeS]
    const M = steps.length, endNode = st => net.nodes[st.dir > 0 ? st.edge.b : st.edge.a], startNode = st => net.nodes[st.dir > 0 ? st.edge.a : st.edge.b];
    const at = (st, d) => { // ponto a d metros do início do passo
      const e = st.edge, s = clamp(st.dir > 0 ? d : e.len - d, 0, e.len); let i = Math.min(e.n - 2, Math.floor(s / e.len * (e.n - 1)));
      while (i > 0 && e.s[i] > s) i--; while (i < e.n - 2 && e.s[i + 1] < s) i++;
      const t = clamp((s - e.s[i]) / (e.s[i + 1] - e.s[i]), 0, 1);
      return [lerp(e.x[i], e.x[i + 1], t), lerp(e.y[i], e.y[i + 1], t), lerp(e.z[i], e.z[i + 1], t), e.half, e.idx, s];
    };
    // recuo de cada lado do nó para arredondar a curva
    const cut = (a, b) => {
      const nd = endNode(a), u = armOut(a.edge, a.dir < 0), v = armOut(b.edge, b.dir > 0), cos = -(u[0] * v[0] + u[1] * v[1]); // 1 = reto
      const base = cos > 0.97 ? 8 : nd.radius + 5 + (1 - cos) * 5;
      return Math.min(base, a.edge.len * 0.42, b.edge.len * 0.42);
    };
    this.nodes = [];
    const cuts = steps.map((st, i) => (i + 1 < M || closed) ? cut(st, steps[(i + 1) % M]) : 0);
    for (let i = 0; i < M; i++) {
      const st = steps[i], c0 = i ? cuts[i - 1] : closed ? cuts[M - 1] : 0, c1 = cuts[i], L = st.edge.len, cnt = Math.max(1, Math.round((L - c0 - c1) / ROUTE_STEP));
      for (let k = 0; k <= cnt; k++) P.push(at(st, c0 + (L - c0 - c1) * k / cnt));
      if (c1 > 0) { // Bézier quadrática pelo nó
        const A = at(st, L - c1), nx = steps[(i + 1) % M], B = at(nx, c1), nd = endNode(st), q = Math.max(2, Math.round(2 * c1 / ROUTE_STEP));
        for (let k = 1; k < q; k++) { const t = k / q, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; P.push([a * A[0] + b * nd.x + c * B[0], a * A[1] + b * nd.y + c * B[1], a * A[2] + b * nd.z + c * B[2], lerp(A[3], B[3], t), t < .5 ? A[4] : B[4], t < .5 ? A[5] : B[5]]); }
      }
    }
    // remove duplicados e reamostra uniformemente
    const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const a = Q[Q.length - 1]; if (Math.hypot(P[i][0] - a[0], P[i][2] - a[2]) > 0.05) Q.push(P[i]); }
    if (closed) { const a = Q[0], b = Q[Q.length - 1]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.05) Q.push(a); }
    const cs = [0]; for (let i = 1; i < Q.length; i++) cs.push(cs[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][2] - Q[i - 1][2]));
    const L = this.length = cs[cs.length - 1], n = this.n = Math.max(4, Math.round(L / ROUTE_STEP)) + (closed ? 0 : 1), step = this.step = L / (closed ? n : n - 1);
    for (const k of ['x', 'y', 'z', 'tx', 'tz', 'half', 'curv', 's']) this[k] = new Float32Array(n);
    this.edgeIdx = new Int16Array(n); this.edgeS = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++) {
      const s = i * step; while (j + 2 < Q.length && cs[j + 1] < s) j++;
      const a = Q[j], b = Q[j + 1], t = clamp((s - cs[j]) / (cs[j + 1] - cs[j]), 0, 1);
      this.x[i] = lerp(a[0], b[0], t); this.y[i] = lerp(a[1], b[1], t); this.z[i] = lerp(a[2], b[2], t); this.half[i] = lerp(a[3], b[3], t); this.s[i] = s;
      this.edgeIdx[i] = t < .5 ? a[4] : b[4]; this.edgeS[i] = t < .5 ? a[5] : b[5];
    }
    // leve suavização para eliminar quinas
    for (let pass = 0; pass < 2; pass++) for (const k of ['x', 'z', 'half']) {
      const a = this[k], o = Float32Array.from(a); for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) continue; a[i] = (o[this.wrapI(i - 1)] + 2 * o[i] + o[this.wrapI(i + 1)]) / 4; }
    }
    for (let i = 0; i < n; i++) { const p = this.wrapI(i - 1), q = this.wrapI(i + 1), dx = this.x[q] - this.x[p], dz = this.z[q] - this.z[p], l = Math.hypot(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; }
    for (let i = 0; i < n; i++) { const p = this.wrapI(i - 1), q = this.wrapI(i + 1); this.curv[i] = (this.tx[p] * this.tz[q] - this.tz[p] * this.tx[q]) / (2 * step); } // + = curva à direita (1/raio)
    // nós atravessados e barreiras nos braços não usados
    const used = new Set(steps.map(s => s.edge.idx)); this.barriers = []; const seen = new Set();
    for (let i = 0; i < M; i++) {
      const nd = endNode(steps[i]); if (i === M - 1 && !closed) break;
      const pr = this.project(nd.x, nd.z); this.nodes.push({ node: nd.idx, s: pr.s });
      if (seen.has(nd.idx)) continue; seen.add(nd.idx);
      for (const ei of nd.edges) { if (!used.has(ei)) this._barrier(nd, net.edges[ei]); }
    }
    if (!closed) for (const [st, nd, end] of [[steps[0], startNode(steps[0]), false], [steps[M - 1], endNode(steps[M - 1]), true]]) {
      // depois da chegada, a rua mais reta fica aberta: quem cruza a linha a 200 km/h precisa de uns 150 m para parar
      let exit = -1; if (end) { const u = net.armDir(st.edge, nd.idx); let best = .5; for (const ei of nd.edges) { if (used.has(ei)) continue; const o = net.armDir(net.edges[ei], nd.idx), c = -(u[0] * o[0] + u[1] * o[1]); if (c > best) { best = c; exit = ei; } } }
      for (const ei of nd.edges) if (ei !== exit && !used.has(ei) && !seen.has(nd.idx)) this._barrier(nd, net.edges[ei]);
    }
    /** linha de largada e chegada (m ao longo da rota) */
    this.startS = closed ? 0 : Math.min(70, L * 0.1); this.finishS = closed ? L : L - Math.min(70, L * 0.1);
  }
  _barrier(nd, e) {
    const fwd = e.a === nd.idx, d = Math.min(nd.radius + e.half * 0.4 + 5, e.len * 0.4); let i = 0; if (fwd) while (i < e.n - 1 && e.s[i] < d) i++; else { i = e.n - 1; while (i > 0 && e.len - e.s[i] < d) i--; }
    const sg = fwd ? 1 : -1; // (nx,nz): normal apontando para a corrida (de volta ao nó)
    this.barriers.push({ x: e.x[i], y: e.y[i], z: e.z[i], nx: -e.tx[i] * sg, nz: -e.tz[i] * sg, half: e.half + e.walk + 0.5, edge: e.idx, node: nd.idx });
  }
  wrapI(i) { return this.closed ? (i % this.n + this.n) % this.n : clamp(i, 0, this.n - 1); }
  wrapS(s) { return this.closed ? (s % this.length + this.length) % this.length : clamp(s, 0, this.length); }
  /** Amostra interpolada em s. Preenche e devolve `o`: {x,y,z,tx,tz,half,curv,s,i} */
  at(s, o = {}) {
    s = this.wrapS(s); const f = s / this.step, i = Math.min(Math.floor(f), this.n - 1), j = this.wrapI(i + 1), t = f - i;
    o.x = lerp(this.x[i], this.x[j], t); o.y = lerp(this.y[i], this.y[j], t); o.z = lerp(this.z[i], this.z[j], t);
    const tx = lerp(this.tx[i], this.tx[j], t), tz = lerp(this.tz[i], this.tz[j], t), l = Math.hypot(tx, tz) || 1; o.tx = tx / l; o.tz = tz / l;
    o.half = lerp(this.half[i], this.half[j], t); o.curv = lerp(this.curv[i], this.curv[j], t); o.s = s; o.i = i; return o;
  }
  /**
   * Projeta (x,z) na rota. Com hintS busca só numa janela ao redor (essencial em rotas que se cruzam).
   * → { s, lateral (+ = direita), dist, i }
   */
  project(x, z, hintS, back = 60, ahead = 140) {
    let a = 0, b = this.n - 1; if (hintS !== undefined) { a = Math.floor((hintS - back) / this.step); b = Math.ceil((hintS + ahead) / this.step); if (!this.closed) { a = clamp(a, 0, this.n - 1); b = clamp(b, 0, this.n - 1); } }
    let bi = this.wrapI(a), bd = Infinity; for (let k = a; k <= b; k++) { const i = this.wrapI(k), d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    const dx = x - this.x[bi], dz = z - this.z[bi], along = dx * this.tx[bi] + dz * this.tz[bi], lateral = dx * -this.tz[bi] + dz * this.tx[bi];
    return { s: this.wrapS(this.s[bi] + clamp(along, -this.step, this.step)), lateral, dist: Math.sqrt(bd), i: bi };
  }
  /** Posição de largada k (0 = pole): alterna lados, 9 m entre filas. → {x,y,z,yaw,s,lateral} */
  gridSlot(k) {
    const s = this.startS - 7 - k * 6.5, p = this.at(this.closed ? s : Math.max(2, s)), lat = (k & 1 ? 1 : -1) * Math.min(2.6, p.half * 0.4);
    return { x: p.x - p.tz * lat, y: p.y, z: p.z + p.tx * lat, yaw: Math.atan2(-p.tx, -p.tz), s: p.s, lateral: lat };
  }
}

/** Direção saindo da extremidade da aresta (fromA: lado do nó a). Vale também para arestas em laço. */
function armOut(e, fromA) {
  const k = Math.min(e.n - 1, 4), l = e.n - 1, dx = fromA ? e.x[k] - e.x[0] : e.x[l - k] - e.x[l], dz = fromA ? e.z[k] - e.z[0] : e.z[l - k] - e.z[l], d = Math.hypot(dx, dz) || 1;
  return [dx / d, dz / d];
}
