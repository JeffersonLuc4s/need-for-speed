// Estruturas viárias: defensas, muretas e arrimos (ao longo das cadeias de contorno), viadutos e pilares, túneis e bocas,
// Ponte Rubra, iluminação pública, semáforos, pórticos e placas, zebras do autódromo e limites do mundo.
// O construtor só gera dados (colisores, luminárias, props); mesh() gera geometria.
import { clamp, lerp, smoothstep } from '../core/math.js';
import { RNG, hash2 } from '../core/rng.js';
import { MeshBuilder, KIND } from '../core/meshbuilder.js';
import { TEX, TEX_M } from './texnames.js';
import { WORLD, coastZ, bayDepth, districtAt } from './mapdata.js';
import { WALL } from './colliders.js';
import { edgePoint, lowStations, Blocks } from './roads.js';
import { SIGN } from './textures/ground.js';
import { trafficSeed, LENS } from '../gfx/signals.js';

const NONE = 0, RAIL = 1, PARA = 2, STONE = 3, TRACK = 4, LINING = 5; // tipos de borda
const SODIUM = [1, .56, .2], COLD = [.82, .92, 1], WARM = [1, .78, .48], HALIDE = [1, .86, .62];
const RUBRO = [196, 34, 30], yawOf = (dx, dz) => Math.atan2(-dx, -dz);
const TUBE = 8.4; // altura interna no eixo do túnel

export class Structures {
  /** @param world já com network, terrain, roads, colliders, lamps e props */
  constructor(world) {
    this.world = world; this.net = world.network; this.roads = world.roads; this.terrain = world.terrain; this.rng = new RNG('estruturas');
    this.posts = []; this.piers = []; this.signals = []; this.gantries = []; this.signs = []; this.portals = []; this.broken = [];
    this._bridge(); this._classify(); this._barrierColliders(); this._tunnels(); this._piers(); this._lamps(); this._signals(); this._signsAndGantries(); this._bounds();
  }

  // ---------- bordas ----------
  _classify() {
    const T = this.terrain;
    for (const C of this.roads.chains) {
      const n = C.length, drop = (p, d) => T.height(p.x + p.nx * (p.w + d), p.z + p.nz * (p.w + d)) - p.y;
      for (const p of C) {
        const c = p.e.cls; p.bar = NONE; p.bo = p.w + .45; p.bh = 0; if (p.tu) { p.bar = LINING; p.bo = p.w > .05 ? p.w + .25 : .62; continue; }
        if (p.br) { p.bar = PARA; p.bo = Math.max(p.w, 0) + .3; continue; }
        if (c === 'track') { p.bar = TRACK; p.bo = clamp(p.lim - .6, .5, 5.2); continue; }
        const up = Math.min(drop(p, 6), drop(p, 4.6) + 1.2), down = Math.min(drop(p, 6), drop(p, 11)), wet = T.height(p.x + p.nx * (p.w + 13), p.z + p.nz * (p.w + 13)) < .4;
        if (c === 'dirt') continue; if (up > 1.5 && p.lim > 7 && p.w < 1) { p.bar = STONE; p.bo = .75; p.bh = clamp(up + .25, 1.1, 5.5); } else if (c === 'hwy' || c === 'ramp' || c === 'mount' || down < -2.4 || wet) p.bar = RAIL;
      }
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const p = C[i], a = C[(i + n - 1) % n], b = C[(i + 1) % n]; if (p.bar !== a.bar && a.bar === b.bar && p.bar !== LINING && p.bar !== PARA) { p.bar = a.bar; p.bo = a.bo; p.bh = (a.bh + b.bh) / 2; } } // sem trechos de um ponto só
      for (let i = 0; i < n; i++) { const p = C[i], q = C[(i + 1) % n]; if (p.bar === STONE && q.bar === STONE) { const m = (p.bh + q.bh) / 2; p.bh = lerp(p.bh, m, .6); } }
    }
  }
  static offset(p) { return [p.x + p.nx * p.bo, p.z + p.nz * p.bo]; }
  _barrierColliders() {
    const col = this.world.colliders, H = [0, 1, 1.15, 0, 1.1, 6], KD = [0, WALL.RAIL, WALL.CONCRETE, WALL.CONCRETE, WALL.RAIL, WALL.CONCRETE];
    for (const C of this.roads.chains) {
      const n = C.length; let start = C.findIndex((p, i) => p.bar !== C[(i + n - 1) % n].bar); if (start < 0) start = 0;
      let pts = [], kind = NONE; const flush = () => {
        for (let i = 0; i + 1 < pts.length;) { let j = i + 1; for (let k = i + 2; k < pts.length && k < i + 8; k++) { const A = pts[i], B = pts[k], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l > 32) break; let ok = true; for (let q = i + 1; q < k && ok; q++) ok = Math.abs((pts[q][0] - A[0]) * (B[1] - A[1]) - (pts[q][1] - A[1]) * (B[0] - A[0])) / l < .05; if (!ok) break; j = k; }
          let y0 = 1e9, y1 = -1e9; for (let q = i; q <= j; q++) { y0 = Math.min(y0, pts[q][2]); y1 = Math.max(y1, pts[q][3]); } if (Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) > .05) col.addSegment(pts[i][0], pts[i][1], pts[j][0], pts[j][1], y0 - (kind === PARA ? .3 : 1), y1, KD[kind]); i = j; }
        pts = [];
      };
      for (let k = 0; k <= n; k++) { const p = C[(start + k) % n], at = [p.x + p.nx * p.bo, p.z + p.nz * p.bo, p.y, p.y + (p.bar === STONE ? p.bh + .6 : H[p.bar])]; if (k === n) { if (p.bar && kind) pts.push(at); flush(); break; } if (p.bar !== kind) { if (p.bar && kind) pts.push(at); flush(); kind = p.bar; } if (p.bar) pts.push(at); }
    }
  }

  // ---------- túneis ----------
  _tunnels() {
    for (const { e, i0, i1 } of this.roads.tunnels) {
      for (const [i, d] of [[i0, 1], [i1, -1]]) { const p = edgePoint(e, e.s[i], 0, {}); this.portals.push({ e, i, x: p.x, y: p.y, z: p.z, dx: p.tx * d, dz: p.tz * d, w: e.half + (e.walk ? 1.45 : .62), name: e.name }); }
      for (let s = e.s[i0] + 8, k = 0; s < e.s[i1] - 4; s += 18, k++) { const p = edgePoint(e, s, 0, {}); this.world.lamps.push({ x: p.x, y: p.y + TUBE - 1, z: p.z, color: WARM, radius: 19, intensity: 1.15, halo: false, tunnel: true }); }
    }
  }
  // perfil interno (distância além da borda da pista → altura), do rodapé ao eixo
  static tube(e) { const h = e.half, w = e.walk ? 1.2 : 0; return [[h + w, w ? .14 : 0], [h + w + .25, w ? .75 : .85], [h + w + .42, .95], [h + w + .5, 4.3], [h + w - .6, 5.7], [h * .62, TUBE - .75], [0, TUBE]]; }

  // ---------- viadutos ----------
  /** Há via (ou calçada) sob (x,z) abaixo da altura y, com folga r? */
  _roadBelow(x, z, y, r) { const S = this.roads.soup; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * .7, r * .7], [-r * .7, r * .7], [r * .7, -r * .7], [-r * .7, -r * .7]]) { const t = S.find(x + a, z + b, y); if (t >= 0 && (S.surf[t] < 8 || (S.surf[t] & 7) === 2)) return true; } return false; }
  _piers() {
    const P = {}, B = this.bridge;
    for (const e of this.net.edges) {
      const gap = e.cls === 'hwy' ? 34 : 27, cols = e.cls === 'hwy' ? [-e.half + 4.2, e.half - 4.2] : [0], r = e.cls === 'hwy' ? .95 : .85;
      for (let i = 0; i < e.n; i++) {
        if (!e.bridge[i]) continue; let j = i; while (j + 1 < e.n && e.bridge[j + 1]) j++; const a = e.s[i], b = e.s[j], n = Math.max(1, Math.round((b - a) / gap)); i = j;
        for (let k = 0; k <= n; k++) {
          const s0 = a + (b - a) * (k + .5) / (n + 1) * (n + 1) / Math.max(1, n); if (s0 > b) continue; let ok = null;
          for (const d of [0, 4, -4, 8, -8, 12, -12]) { const s = s0 + d; if (s < a + 2 || s > b - 2) continue; edgePoint(e, s, 0, P); if (B && e === B.e && s > B.s0 - 16 && s < B.s1 + 16) continue; const feet = cols.map(o => [P.x - P.tz * o, P.z + P.tx * o]); if (feet.some(([x, z]) => this._roadBelow(x, z, P.y - 2.5, r + .9))) continue; const low = feet.map(([x, z]) => this.terrain.height(x, z)); if (P.y - Math.max(...low) < 4) continue; ok = { e, s, feet, low, r, x: P.x, y: P.y, z: P.z, tx: P.tx, tz: P.tz }; break; }
          if (!ok) continue; this.piers.push(ok); ok.feet.forEach(([x, z], q) => this.world.colliders.addCircle(x, z, r, ok.low[q] - 2, ok.y - 2.2, WALL.CONCRETE));
        }
      }
    }
  }

  // ---------- Ponte Rubra ----------
  _bridge() {
    const e = this.net.edges.find(q => q.way === 'ponte'); if (!e) return; const mid = e.len * .492, half = 142; // torres simétricas em torno da baía
    const tower = s => { const p = edgePoint(e, s, 0, {}); return { s, x: p.x, y: p.y, z: p.z, tx: p.tx, tz: p.tz }; }; this.bridge = { e, s0: mid - half, s1: mid + half, towers: [tower(mid - half), tower(mid + half)], top: 74 };
    const w = e.half + 2.6; for (const t of this.bridge.towers) for (const sd of [-1, 1]) this.world.colliders.addBox(t.x - t.tz * sd * (w + 3.5), t.z + t.tx * sd * (w + 3.5), 5, 7, yawOf(t.tx, t.tz), -12, t.y - 3, WALL.CONCRETE);
  }

  // ---------- iluminação ----------
  _lamps() {
    const L = this.world.lamps, P = {}, kinds = { hwy: ['expressa', 44, 10.6, 2.4, COLD, 22, 1.1], avenue: ['rua', 34, 8.4, 2.2, SODIUM, 20, 1.05], street: ['rua', 33, 7.6, 1.7, SODIUM, 17, 1], ramp: ['expressa', 38, 9.4, 1.8, COLD, 18, 1], port: ['porto', 46, 10.5, 1.4, HALIDE, 22, 1.1] };
    for (const e of this.net.edges) {
      let k = kinds[e.cls]; const lit = e.way === 'estrada-morro' || e.way === 'mirante'; if (!k && lit) k = ['rua', 62, 6.6, 1.2, SODIUM, 15, .85]; if (!k) continue; const far = e.way === 'contorno' && e.cls === 'hwy';
      let [type, gap, h, arm, color, radius, inten] = k; if (far) gap = 66; const from = e.cut[0] + (e.walk ? 7 : 4), to = e.len - e.cut[1] - (e.walk ? 7 : 4), n = Math.floor((to - from) / gap) + 1; if (to < from) continue; let side = hash2(e.idx, 5) < .5 ? 1 : -1; const st = n > 1 ? (to - from) / (n - 1) : 0;
      for (let i = 0; i < n; i++, side = -side) {
        const s = n > 1 ? from + i * st : (from + to) / 2, d = edgePoint(e, s, 0, P); if (e.tunnel[P.i]) continue; const br = e.bridge[P.i], orla = districtAt(P.x, P.z).id === 'orla' && e.cls !== 'hwy' && e.cls !== 'ramp' && e.cls !== 'mount', sides = orla && e.way === 'beira-mar' ? [1, -1] : [side];
        for (const sd of sides) {
          const t = orla ? 'orla' : type, hh = orla ? 6.2 : h, aa = orla ? 0 : arm, off = e.half + (e.walk ? .55 : br ? .3 : e.cls === 'port' ? 1.3 : 1.25); edgePoint(e, s, sd * off, P); const g = this.world.groundAt(P.x, P.z, P.y + .6), y = br && !e.walk ? P.y + .95 : g.y; if (Math.abs(y - P.y) > 2 || this._clash(P.x, P.z, e, y) || this._deckOver(P.x, P.z, y, hh)) continue;
          const ix = P.tz * sd, iz = -P.tx * sd; this._post(t, P.x, y, P.z, yawOf(ix, iz), hh, !br); L.push({ x: P.x + ix * aa, y: y + hh - .1, z: P.z + iz * aa, color: orla ? WARM : color, radius: orla ? 15 : radius, intensity: orla ? .95 : inten });
        }
      }
    }
    // autódromo: refletores altos em volta do traçado
    const tr = this.net.edges.find(e => e.cls === 'track'); if (tr) for (let s = 40; s < tr.len; s += 92) { const sd = (s / 92 | 0) & 1 ? 1 : -1, p = edgePoint(tr, s, sd * (tr.half + 8), P), y = this.world.groundAt(P.x, P.z, P.y + 1).y; if (this._roadNear(P.x, P.z, P.y + 2, 4)) continue; const ix = P.tz * sd, iz = -P.tx * sd; this._post('refletor', P.x, y, P.z, yawOf(ix, iz), 15, false); L.push({ x: P.x + ix * 2, y: y + 14.6, z: P.z + iz * 2, color: COLD, radius: 34, intensity: 1.7 }); }
  }
  /** Tabuleiro passando na altura do poste (ou logo acima dele)? */
  _deckOver(x, z, y, h) { const S = this.roads.soup; for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (S.find(x + a, z + b, y + h + 2.2) >= 0 && S.hy > y + 2.5) return true; return false; }
  _roadNear(x, z, y, r) { return this._roadBelow(x, z, y, r); }
  // o pé do poste cairia na pista ou calçada de outra via?
  _clash(x, z, e, y) { const S = this.roads.soup, t = S.find(x, z, y + 1); return t >= 0 && S.surf[t] < 8 && S.surf[t] !== 2 || t >= 0 && S.edge[t] !== e.idx && S.surf[t] < 8 && S.surf[t] !== 2; }
  _post(type, x, y, z, yaw, h, breakable, extra) {
    const prop = { kind: 'poste', owner: 'terra', type, x, y, z, yaw, breakable, broken: false, mass: type === 'semaforo' ? 90 : 60, index: -1, ...extra }; this.posts.push(prop); this.world.props.push(prop);
    this.world.colliders.addCircle(x, z, type === 'refletor' ? .45 : .14, y - 1, y + h, WALL.POLE, breakable ? prop : null); return prop;
  }
  /** Poste derrubado: some (o efeito fica com a física) e volta quando ninguém está olhando. → fração de velocidade mantida */
  hitProp(prop) { if (prop.broken) return 1; prop.broken = true; prop.t = 45; this.broken.push(prop); const h = this.handles?.[prop.type]; if (h) h.hide(prop.index); if (prop.head) prop.head.visible = false; return prop.type === 'semaforo' || prop.type === 'porto' ? .9 : .93; }
  update(dt, camera) {
    for (let i = this.broken.length - 1; i >= 0; i--) { const p = this.broken[i]; p.t -= dt; if (p.t > 0) continue; const c = camera?.pos; if (c && Math.hypot(c[0] - p.x, c[2] - p.z) < 160) { p.t = 5; continue; } p.broken = false; this.handles?.[p.type]?.show(p.index); if (p.head) p.head.visible = true; this.broken.splice(i, 1); }
  }

  // ---------- semáforos ----------
  _signals() {
    const P = {};
    for (const arms of this.roads.arms) {
      const nd = this.net.nodes[arms[0]?.node]; if (!nd || nd.degree < 4) continue; const d = districtAt(nd.x, nd.z).id; if ((d !== 'centro' && d !== 'neon' && d !== 'orla') || !arms.every(a => a.e.walk)) continue;
      for (const a of arms) {
        const e = a.e, s = a.from ? a.cut + .4 : e.len - a.cut - .4, sd = a.from ? -1 : 1; edgePoint(e, s, sd * (e.half + .6), P); const y = this.world.groundAt(P.x, P.z, P.y + .6).y, o = a.from ? 1 : -1, out = [P.tx * o, P.tz * o], toRoad = [P.tz * sd, -P.tx * sd]; // out: para quem vem chegando
        const arm = this.roads.signalArm(nd.idx, e.idx), reach = 4.3, pr = this._post('semaforo', P.x, y, P.z, yawOf(...toRoad), 5.6, true); this.signals.push({ x: P.x, y, z: P.z, out, toRoad, reach, node: nd.idx, arm, plate: SIGN.plate(e.way), prop: pr });
      }
    }
  }

  // ---------- pórticos e placas ----------
  _signsAndGantries() {
    const P = {}, rng = this.rng, DEST = [[100, 0], [960, 1230], [-900, 1480], [-1400, -1900], [500, -620], [2200, -300], [-1900, 200], [1000, -1600]];
    for (const e of this.net.edges) {
      const free = (s, m) => s > e.cut[0] + m && s < e.len - e.cut[1] - m;
      if (e.cls === 'hwy') for (let s = 150 + (e.idx % 3) * 60, k = 0; s < e.len - 90; s += 620, k++) {
        if (!free(s, 30)) continue; edgePoint(e, s, 0, P); let t = false; for (let q = Math.max(0, P.i - 6); q < Math.min(e.n, P.i + 7); q++) t ||= !!e.tunnel[q]; if (t || this.bridge && e === this.bridge.e && s > this.bridge.s0 - 170 && s < this.bridge.s1 + 170) continue;
        const pick = (dx, dz) => DEST.map(([x, z], i) => { const vx = x - P.x, vz = z - P.z, l = Math.hypot(vx, vz); return { i, l, c: (vx * dx + vz * dz) / l }; }).filter(q => q.c > .3 && q.l > 380).sort((u, v) => u.l - v.l).slice(0, 2).map(q => q.i), f = pick(P.tx, P.tz), b = pick(-P.tx, -P.tz), w = e.half + 1.6, br = e.bridge[P.i]; if (!f.length) f.push(8); if (!b.length) b.push(e.way === 'contorno' ? 8 : 9);
        this.gantries.push({ x: P.x, y: P.y, z: P.z, tx: P.tx, tz: P.tz, w, f, b, br }); if (!br) for (const sd of [-1, 1]) this.world.colliders.addCircle(P.x - P.tz * sd * w, P.z + P.tx * sd * w, .3, P.y - 1, P.y + 7, WALL.POLE);
      }
      const put = (s, sd, sg, sz = .9, hgt = 2.1) => { const off = e.half + (e.walk ? .5 : 1.15); edgePoint(e, s, sd * off, P); if (e.tunnel[P.i] || e.bridge[P.i]) return; const g = this.world.groundAt(P.x, P.z, P.y + .6); if (Math.abs(g.y - P.y) > 1.5) return; const face = sd > 0 ? -1 : 1; this.signs.push({ x: P.x, y: g.y, z: P.z, dx: P.tx * face, dz: P.tz * face, sg, sz, hgt }); }; // a face olha para quem anda pela direita
      const speed = { hwy: '100', avenue: '60', street: '50', mount: '50', ramp: '50', port: '30' }[e.cls]; if (speed && e.len > 140) { put(e.cut[0] + 26, 1, speed); put(e.len - e.cut[1] - 26, -1, speed); }
      if (e.cls === 'mount' || (e.cls === 'hwy' && e.way === 'contorno') || e.way === 'serra-terra') this._curves(e, put);
      if (e.tunnel.includes(1)) { const a = e.s[e.tunnel.indexOf(1)], b = e.s[e.tunnel.lastIndexOf(1)]; put(Math.max(e.cut[0] + 8, a - 60), 1, 'tunel'); put(Math.min(e.len - e.cut[1] - 8, b + 60), -1, 'tunel'); }
    }
    for (const arms of this.roads.arms) if (arms.length === 3) for (const a of arms) if (a.gap < 150 && a.prev.gap < 150 && a.e.walk && a.e.cls === 'street') { const e = a.e, s = a.from ? a.cut + 3 : e.len - a.cut - 3, sd = a.from ? -1 : 1; edgePoint(e, s, sd * (e.half + .5), P); const o = a.from ? 1 : -1; this.signs.push({ x: P.x, y: this.world.groundAt(P.x, P.z, P.y + .6).y, z: P.z, dx: P.tx * o, dz: P.tz * o, sg: 'pare', sz: .85, hgt: 2.1 }); }
  }
  // advertência antes e setas luminosas por fora das curvas fechadas
  _curves(e, put) {
    const k = i => { const a = Math.max(0, i - 2), b = Math.min(e.n - 1, i + 2); return (e.tx[a] * e.tz[b] - e.tz[a] * e.tx[b]) / (e.s[b] - e.s[a]); }, lim = e.cls === 'hwy' ? 1 / 230 : 1 / 75;
    for (let i = 3; i < e.n - 3; i++) {
      const c = k(i); if (Math.abs(c) < lim) continue; const sg = Math.sign(c); let j = i; while (j < e.n - 3 && k(j + 1) * sg > lim * .7) j++; const s0 = e.s[i], s1 = e.s[j]; i = j + 2; if (s1 - s0 < 16) continue;
      put(Math.max(e.cut[0] + 5, s0 - 45), 1, sg > 0 ? 'curvaD' : 'curvaE'); put(Math.min(e.len - e.cut[1] - 5, s1 + 45), -1, sg > 0 ? 'curvaE' : 'curvaD');
      for (let s = s0 + 4; s < s1; s += e.cls === 'hwy' ? 26 : 13) { const P = edgePoint(e, s, -sg * (e.half + 1.35), {}); if (e.bridge[P.i] || e.tunnel[P.i]) continue; this.signs.push({ x: P.x, y: P.y, z: P.z, dx: 0, dz: 0, sg: 'seta', nx: P.tz * -sg * -1, nz: -P.tx * -sg * -1, dir: sg }); }
    }
  }

  // ---------- limites ----------
  _bounds() {
    const C = this.world.colliders, m = 26, x0 = WORLD.minX + m, x1 = WORLD.maxX - m, z0 = WORLD.minZ + m, z1 = WORLD.maxZ - m, seg = (a, b, c, d, y1 = 900) => C.addSegment(a, b, c, d, -60, y1, WALL.BOUND);
    for (let k = 0; k < 16; k++) { const f = k / 16, g = (k + 1) / 16; seg(lerp(x0, x1, f), z0, lerp(x0, x1, g), z0); seg(lerp(x0, x1, f), z1, lerp(x0, x1, g), z1); seg(x0, lerp(z0, z1, f), x0, lerp(z0, z1, g)); seg(x1, lerp(z0, z1, f), x1, lerp(z0, z1, g)); }
    const S = 25, sea = (x, z) => Math.max(z - coastZ(x), bayDepth(x, z)) - 34, A = []; // contorno a ~34 m da margem (passa por baixo da ponte)
    for (let x = x0; x < x1; x += S) for (let z = 560; z < z1; z += S) { const a = sea(x, z), b = sea(x + S, z), c = sea(x + S, z + S), d = sea(x, z + S), p = [], cut = (u, v, ax, az, bx, bz) => { if (u > 0 !== v > 0) { const t = u / (u - v); p.push(lerp(ax, bx, t), lerp(az, bz, t)); } }; if (a > 0 === b > 0 && b > 0 === c > 0 && c > 0 === d > 0) continue; cut(a, b, x, z, x + S, z); cut(b, c, x + S, z, x + S, z + S); cut(c, d, x + S, z + S, x, z + S); cut(d, a, x, z + S, x, z); for (let q = 0; q + 3 < p.length; q += 4) seg(p[q], p[q + 1], p[q + 2], p[q + 3], 5); }
  }

  // ==================== geometria ====================
  /** full(x, z): construtor do bloco detalhado que cobre o ponto (some de longe; ver meshLow). Ponte Rubra, túneis e bocas ficam sempre. */
  mesh(renderer, full) {
    const B = { at: full }, M = new Blocks(1600), near = new Blocks(200), add = o => m => renderer.addStatic(m, o);
    this._meshBorders(B, near); this._meshDecks(B); this._meshPiers(B); this._meshGantries(B); this._meshTunnels(renderer, M); this._meshBridge(M); this._meshSigns(near); this._meshLenses(renderer);
    M.emit(add({ tag: 'marcos' })); near.emit(add({ tag: 'placas', maxDist: 420, reflect: true, castShadow: false })); this._meshPosts(renderer);
  }
  /** Viadutos de longe: parapeito, fundo do tabuleiro e pilares em caixas. */
  meshLow(blocks) {
    for (const e of this.net.edges) {
      if (!e.bridge.includes(1)) continue; const L = lowStations(e), o = e.half + e.walk + .5, red = e.way === 'ponte';
      for (let k = 0; k + 1 < L.length; k++) {
        const p = L[k], q = L[k + 1]; if (!p.br || !q.br) continue; const b = blocks.at((p.x + q.x) / 2, (p.z + q.z) / 2), P = (a, l, y) => [a.x - a.tz * l, a.y + y, a.z + a.tx * l], n = [-p.tz, 0, p.tx], f = [p.tz, 0, -p.tx], uv = [0, 0, (q.s - p.s) / 6, .4];
        b.mat(red ? TEX.metal : TEX.concrete, KIND.STD, red ? RUBRO : [204, 200, 192]); b.quad(P(q, o, -1.35), P(p, o, -1.35), P(p, o, .88), P(q, o, .88), uv, n); b.quad(P(p, -o, -1.35), P(q, -o, -1.35), P(q, -o, .88), P(p, -o, .88), uv, f); b.quad(P(p, o - .5, 0), P(q, o - .5, 0), P(q, o - .5, .88), P(p, o - .5, .88), uv, f); b.quad(P(q, .5 - o, 0), P(p, .5 - o, 0), P(p, .5 - o, .88), P(q, .5 - o, .88), uv, n);
        b.ao = 150; b.mat(red ? TEX.metal : TEX.concrete, KIND.STD, red ? [150, 34, 30] : [176, 173, 166]); b.quad(P(p, o, -1.35), P(q, o, -1.35), P(q, -o, -1.35), P(p, -o, -1.35), uv, [0, -1, 0]); b.ao = 255;
      }
    }
    for (const p of this.piers) { const b = blocks.at(p.x, p.z), yaw = yawOf(p.tx, p.tz); b.mat(TEX.concrete, KIND.STD, p.e.way === 'ponte' ? [206, 150, 140] : [196, 192, 184]); p.feet.forEach(([x, z], k) => b.box(x, p.low[k] - 1.5, z, p.r * 1.8, p.y - 3.4 - p.low[k] + 1.5, p.r * 1.8, yaw, 6, 'nsew')); b.box(p.x, p.y - 3.4, p.z, p.feet.length > 1 ? p.e.half * 2 - 2 : 6.4, 2, p.r * 2 + .3, yaw, 6, 'nsew'); }
  }
  // faixa entre dois pontos de cadeia; perfis [deslocamento, altura] em p e q; frente = lado da pista
  static strip(b, p, q, da, ya, db, yb, u0, u1, v0, v1, nx, ny, flip) {
    const V = (a, d, y, u, v) => b.vert(a.x + a.nx * d, a.y + y, a.z + a.nz * d, a.nx * nx, ny, a.nz * nx, u, v), i = V(p, da[0], ya[0], u0, v0), j = V(q, da[1], ya[1], u1, v0), k = V(q, db[1], yb[1], u1, v1), l = V(p, db[0], yb[0], u0, v1);
    if (flip) { b.tri(i, k, j); b.tri(i, l, k); } else { b.tri(i, j, k); b.tri(i, k, l); }
  }
  _meshBorders(B, near) {
    const { strip } = Structures, posts = this.railPosts = [];
    for (const C of this.roads.chains) {
      const n = C.length; let acc = 0;
      for (let i = 0; i < n; i++) {
        const p = C[i], q = C[(i + 1) % n], t = p.bar && q.bar ? (p.bar === LINING ? q.bar : p.bar) : NONE; if (!t || (p.bar === LINING && q.bar === LINING)) { acc = 0; continue; }
        const b = B.at((p.x + q.x) / 2, (p.z + q.z) / 2), u0 = p.run, u1 = p.run + p.len, o = [p.bo, q.bo], red = p.e.way === 'ponte', plus = v => [o[0] + v, o[1] + v], two = v => [v, v];
        if (t === RAIL || t === TRACK) {
          const z = t === TRACK ? [.18, .86] : [.42, .76], off = t === TRACK ? -.1 : 0; b.mat(TEX.rail, KIND.METAL, t === TRACK ? [214, 216, 220] : [196, 200, 204]);
          const gy = t === TRACK ? [this.terrain.height(p.x + p.nx * p.bo, p.z + p.nz * p.bo) - p.y + .02, this.terrain.height(q.x + q.nx * q.bo, q.z + q.nz * q.bo) - q.y + .02].map(v => clamp(v, -.8, .8)) : [0, 0], hy = v => [gy[0] + v, gy[1] + v];
          strip(b, p, q, o, hy(z[0] + off), o, hy(z[1]), u0 / 2, u1 / 2, 1, 0, -1, 0); strip(b, p, q, plus(.07), hy(z[0] + off), plus(.07), hy(z[1]), u0 / 2, u1 / 2, 1, 0, 1, 0, true);
          if (t === TRACK) { b.mat(TEX.track_curb, KIND.STD, [255, 255, 255]); strip(b, p, q, plus(-.02), hy(.86), plus(.09), hy(.9), u0 / 8, u1 / 8, 0, .1, 0, 1); }
          for (; acc < p.len; acc += 4) { const f = acc / p.len; posts.push(lerp(p.x + p.nx * (p.bo + .12), q.x + q.nx * (q.bo + .12), f), lerp(p.y + gy[0], q.y + gy[1], f), lerp(p.z + p.nz * (p.bo + .12), q.z + q.nz * (q.bo + .12), f), Math.atan2(p.nx, p.nz), 1, 1, 1, 1); } acc -= p.len;
        } else if (t === PARA) {
          const J = TEX.jersey, M = TEX_M.jersey, c = red ? [226, 70, 58] : [226, 222, 212], lo = -1.35, bk = .42, w = [p.w, q.w].map((v, z) => Math.min(v, o[z])); b.mat(J, KIND.STD, c);
          strip(b, p, q, w, two(0), plus(-.12), two(.12), u0 / M, u1 / M, .98, .86, -.5, .85); strip(b, p, q, plus(-.12), two(.12), plus(.1), two(.88), u0 / M, u1 / M, .86, .12, -.96, .25); strip(b, p, q, plus(.1), two(.88), plus(bk), two(.88), u0 / M, u1 / M, .12, 0, 0, 1);
          b.mat(red ? TEX.metal : TEX.concrete, KIND.STD, red ? RUBRO : [204, 200, 192]); strip(b, p, q, plus(bk), two(lo), plus(bk), two(.88), u0 / 6, u1 / 6, 1, .62, 1, 0, true); strip(b, p, q, two(-.6), two(lo), plus(bk), two(lo), u0 / 6, u1 / 6, 0, .2, 0, -1, true);
          if (p.e.cls === 'hwy') { b.mat(TEX.rail, KIND.METAL, red ? [230, 60, 50] : [190, 194, 198]); strip(b, p, q, plus(.2), two(1.12), plus(.2), two(1.24), u0 / 2, u1 / 2, .3, .2, -1, 0); strip(b, p, q, plus(.27), two(1.12), plus(.27), two(1.24), u0 / 2, u1 / 2, .3, .2, 1, 0, true); for (; acc < p.len; acc += 4) posts.push(lerp(p.x + p.nx * (p.bo + .24), q.x + q.nx * (q.bo + .24), acc / p.len), lerp(p.y, q.y, acc / p.len) + .5, lerp(p.z + p.nz * (p.bo + .24), q.z + q.nz * (q.bo + .24), acc / p.len), Math.atan2(p.nx, p.nz), .98, red ? .9 : 1, red ? .2 : 1, red ? .18 : 1); acc -= p.len; }
        } else if (t === STONE) {
          const h = [p.bar === STONE ? p.bh : .9, q.bar === STONE ? q.bh : .9], wall = p.e.cls === 'mount', T = wall ? TEX.cobble : TEX.concrete, M = wall ? 4 : 6, top = [this.terrain.height(p.x + p.nx * (p.bo + 5.4), p.z + p.nz * (p.bo + 5.4)) - p.y, this.terrain.height(q.x + q.nx * (q.bo + 5.4), q.z + q.nz * (q.bo + 5.4)) - q.y], sl = [Math.max(h[0] - .1, top[0] - .25), Math.max(h[1] - .1, top[1] - .25)];
          b.mat(T, KIND.STD, wall ? [206, 198, 186] : [214, 210, 202]); strip(b, p, q, o, two(-.3), plus(h.map(v => v * .08)[0]), h, u0 / M, u1 / M, (h[0] + .3) / M, 0, -.99, .08); b.mat(TEX.concrete, KIND.STD, [206, 202, 194]); strip(b, p, q, plus(h[0] * .08), h, plus(.75), h, u0 / 6, u1 / 6, 0, .12, 0, 1);
          b.mat(TEX.grass, KIND.TERRAIN, [150, 90, 0]); strip(b, p, q, plus(.75), h, plus(5.4), sl, u0 / 10, u1 / 10, 0, .5, -.35, .93);
        }
        if (t !== RAIL && t !== TRACK && t !== PARA) acc = 0;
      }
    }
  }
  _meshDecks(B) {
    const P = {}, Q = {}, g = {}; let G;
    for (const e of this.net.edges) {
      const h = e.half + .2, red = e.way === 'ponte', girders = e.cls === 'hwy' ? [-.74, -.25, .25, .74] : [-.55, .55], gw = .42, tex = red ? TEX.metal : TEX.concrete, col = red ? [150, 34, 30] : [176, 173, 166];
      for (let k = 0; k + 1 < e.st.length; k++) {
        edgePoint(e, e.st[k], 0, P); edgePoint(e, e.st[k + 1], 0, Q); if (!e.bridge[P.i] || !e.bridge[Q.i]) continue; const b = B.at((P.x + Q.x) / 2, (P.z + Q.z) / 2), u0 = e.st[k] / 6, u1 = e.st[k + 1] / 6; this.world.groundAt(P.x, P.z, P.y - 3.2, g); G = g.edge >= 0 && P.y - g.y < 5.4 ? 1.2 : 1.95; // vigas rasas onde o vão é baixo
        const pt = (p, o, y) => [p.x - p.tz * o, p.y + y, p.z + p.tx * o], quad = (o0, y0, o1, y1, v, n) => { const a = pt(P, o0, y0), c = pt(P, o1, y1), d = pt(Q, o1, y1), f = pt(Q, o0, y0); b.quad(a, f, d, c, [u0, 0, u1, v], n); };
        b.mat(tex, KIND.STD, col); b.ao = 150; quad(-h, -1.05, h, -1.05, h / 3, [0, -1, 0]); for (const o of girders) { const c = o * e.half; quad(c - gw, -G, c + gw, -G, .14, [0, -1, 0]); quad(c - gw, -1.05, c - gw, -G, .15, [P.tz, 0, -P.tx]); quad(c + gw, -G, c + gw, -1.05, .15, [-P.tz, 0, P.tx]); } b.ao = 255;
      }
    }
    for (const j of this.roads.junctions) { if (!j.arms.some(a => a.e.bridge[a.from ? 0 : a.e.n - 1])) continue; const b = B.at(j.x, j.z); b.mat(TEX.concrete, KIND.STD, [170, 167, 160]); b.ao = 150; const v = j.pts.map(p => b.vert(p.x, p.y - 1.05, p.z, 0, -1, 0, p.x / 6, p.z / 6)); for (const t of j.tris) b.tri(v[t[0]], v[t[1]], v[t[2]]); b.ao = 255; }
  }
  _meshPiers(B) {
    for (const p of this.piers) {
      const b = B.at(p.x, p.z), yaw = yawOf(p.tx, p.tz), hwy = p.feet.length > 1, red = p.e.way === 'ponte', cap = p.y - 1.95, w = hwy ? p.e.half * 2 - 2 : 6.4; b.mat(TEX.concrete, KIND.STD, red ? [206, 150, 140] : [196, 192, 184]);
      p.feet.forEach(([x, z], k) => { const y0 = p.low[k] - 1.5; b.cyl(x, y0, z, p.r, p.r, cap - 1.5 - y0, 10, [1, (cap - y0) / 6], false); b.cyl(x, y0, z, p.r + .5, p.r + .5, 1.9, 8, [1, .3]); });
      b.box(p.x, cap - 1.5, p.z, w, 1.5, p.r * 2 + .3, yaw, 6, 'nsewtb'); if (!hwy) b.box(p.x, cap - 2.4, p.z, w * .55, .9, p.r * 2 + .1, yaw, 6, 'nsewb');
    }
  }
  _meshTunnels(renderer, M) {
    const P = {};
    for (const { e, i0, i1 } of this.roads.tunnels) {
      const B = new Blocks(8192);
      const prof = Structures.tube(e), m = prof.length, S = e.st.filter(s => s > e.s[i0] + .1 && s < e.s[i1] - .1); S.unshift(e.s[i0]); S.push(e.s[i1]); const A = [0]; for (let k = 1; k < m; k++) A.push(A[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
      const layer = k => k === 0 ? [TEX.jersey, [198, 194, 184], 4, 8] : k < 3 ? [TEX.tunnel_tile, [255, 232, 196], 4, 15] : [TEX.concrete_dark, [255, 216, 170], 6, 16];
      for (let q = 0; q + 1 < S.length; q++) for (const sd of [-1, 1]) {
        const a = edgePoint(e, S[q], 0, {}), c = edgePoint(e, S[q + 1], 0, {}), b = B.at((a.x + c.x) / 2, (a.z + c.z) / 2); b.ao = 90;
        for (let k = 0; k + 1 < m; k++) { const [T, col, M, glow] = layer(k), [w0, h0] = prof[k], [w1, h1] = prof[k + 1], dl = Math.hypot(w1 - w0, h1 - h0), nw = -(h1 - h0) / dl, nh = (w1 - w0) / dl, v = (p, w, h, u, z) => b.vert(p.x - p.tz * sd * w, p.y + h, p.z + p.tx * sd * w, -p.tz * sd * nw, nh < 0 ? nh : -Math.abs(nh), p.tx * sd * nw, u / M, z / M); b.mat(T, KIND.EMISSIVE, col, glow); const i = v(a, w0, h0, S[q], -A[k]), j = v(c, w0, h0, S[q + 1], -A[k]), l = v(c, w1, h1, S[q + 1], -A[k + 1]), o = v(a, w1, h1, S[q], -A[k + 1]); if (sd > 0) { b.tri(i, l, j); b.tri(i, o, l); } else { b.tri(i, j, l); b.tri(i, l, o); } }
        b.ao = 255;
      }
      const L0 = e.s[i0], L1 = e.s[i1], lamp = [255, 226, 176];
      for (let s = L0 + 5; s < L1 - 4; s += 9) for (const o of [-.4, .4]) { edgePoint(e, s, o * e.half, P); const b = B.at(P.x, P.z), h = lerp(TUBE, TUBE - .75, .4 / .62) - .22; b.mat(TEX.metal, KIND.STD, [90, 92, 96]).box(P.x, P.y + h, P.z, .5, .24, 3.2, yawOf(P.tx, P.tz), 2, 'nsew'); b.mat(TEX.light, KIND.EMISSIVE, lamp, 210).box(P.x, P.y + h - .02, P.z, .38, .02, 3, yawOf(P.tx, P.tz), 0, 'b'); }
      for (let s = L0 + 12; s < L1 - 10; s += 16) for (const sd of [-1, 1]) { edgePoint(e, s, sd * (prof[1][0] - .05), P); B.at(P.x, P.z).mat(TEX.white, KIND.EMISSIVE, sd > 0 ? [255, 120, 40] : [235, 240, 255], 70).box(P.x, P.y + .62, P.z, .06, .1, .5, yawOf(P.tx, P.tz), 0); } // balizadores
      for (let s = L0 + 70; s < L1 - 60; s += 110) for (const o of [-.32, .32]) { edgePoint(e, s, o * e.half, P); const b = B.at(P.x, P.z), h = TUBE - 1.6, y = yawOf(P.tx, P.tz); b.mat(TEX.metal, KIND.METAL, [150, 154, 158]).box(P.x, P.y + h, P.z, 1.1, 1, 4.2, y, 3, 'nsewb'); b.mat(TEX.concrete_dark, KIND.STD, [20, 20, 22]); for (const z of [-1, 1]) b.box(P.x + P.tx * 2.14 * z, P.y + h + .12, P.z + P.tz * 2.14 * z, .8, .76, .03, y, 0, 'ns'); } // ventiladores
      for (let s = L0 + 45; s < L1 - 40; s += 75) { edgePoint(e, s, prof[2][0], P); const b = B.at(P.x, P.z), y = yawOf(P.tx, P.tz); b.mat(TEX.white, KIND.EMISSIVE, [60, 220, 110], 120).box(P.x, P.y + 2.4, P.z, .12, .42, 1.1, y, 0, 'nsewb'); b.mat(TEX.metal, KIND.STD, [170, 44, 38]).box(P.x, P.y + .95, P.z, .3, 1.25, .8, y, 2); }
      B.emit(m => renderer.addStatic(m, { tag: 'tuneis', maxDist: 500 }));
    }
    for (const p of this.portals) this._portal(M.at(p.x, p.z), p);
  }
  // Emboque: frontão com o vão do tubo, blocos laterais que escoram o corte e laje que cobre o encontro com o morro
  _portal(b, p) {
    const rx = -p.dz, rz = p.dx, at = (l, h, d) => [p.x + rx * l + p.dx * d, p.y + h, p.z + rz * l + p.dz * d], out = [-p.dx, 0, -p.dz], prof = Structures.tube(p.e), W = p.w + 7.5, H = 11.2, F = -1.2, side = p.w + .75, yaw = yawOf(p.dx, p.dz), UV = 6, c1 = [202, 197, 187];
    const face = (l0, h0, l1, h1, l2, h2, l3, h3, d, n = out) => { const A = at(l0, h0, d), Bq = at(l1, h1, d), C = at(l2, h2, d), D = at(l3, h3, d), i = b.vert(...A, ...n, l0 / 4, -h0 / 4); b.vert(...Bq, ...n, l1 / 4, -h1 / 4); b.vert(...C, ...n, l2 / 4, -h2 / 4); b.vert(...D, ...n, l3 / 4, -h3 / 4); b.tri(i, i + 1, i + 2); b.tri(i, i + 2, i + 3); };
    b.mat(TEX.cobble, KIND.STD, [214, 206, 192]); // visto de fora, +l (direita de quem entra) fica à direita
    for (const s of [-1, 1]) { for (let k = 0; k + 1 < prof.length; k++) { const [w0, h0] = prof[k], [w1, h1] = prof[k + 1]; const q = [[w0 * s, h0], [w0 * s, H], [w1 * s, H], [w1 * s, h1]]; const o = s > 0 ? [q[3], q[0], q[1], q[2]] : [q[0], q[3], q[2], q[1]]; face(...o[0], ...o[1], ...o[2], ...o[3], F); } const x0 = prof[0][0] - .02; s > 0 ? face(x0, -1, W, -1, W, H, x0, H, F) : face(-W, -1, -x0, -1, -x0, H, -W, H, F); } // frontão em gomos verticais acima do arco
    for (const s of [-1, 1]) for (let k = 0; k + 1 < prof.length; k++) { const [w0, h0] = prof[k], [w1, h1] = prof[k + 1], a = at(w0 * s, h0, F), c = at(w0 * s, h0, .2), d = at(w1 * s, h1, .2), e = at(w1 * s, h1, F); b.mat(TEX.concrete, KIND.STD, [150, 146, 138]); if (s > 0) b.quad(c, a, e, d, [0, 0, .25, .25]); else b.quad(a, c, d, e, [0, 0, .25, .25]); } // espessura do vão
    b.mat(TEX.concrete, KIND.STD, c1); const top = (d0, d1, w, y) => b.quad(at(-w, y, d0), at(w, y, d0), at(w, y, d1), at(-w, y, d1), [0, 0, w / 3, (d1 - d0) / 6]); top(F, 9, W, H - 1.6); top(F, F + .9, W, H); b.quad(at(W, H - 1.6, F + .9), at(-W, H - 1.6, F + .9), at(-W, H, F + .9), at(W, H, F + .9), [0, 0, 8, .3]);
    const D = 13, h0 = H - .7, h1 = 1.5, Y = -2.5, quad = (q, n, uv) => { const i = b.nv; q.forEach((v, k) => b.vert(...at(...v), ...n, uv[k][0], uv[k][1])); const A = at(...q[0]), Bq = at(...q[1]), C = at(...q[2]), ux = Bq[0] - A[0], uy = Bq[1] - A[1], uz = Bq[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], k = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; if (k > 0) { b.tri(i, i + 1, i + 2); b.tri(i, i + 2, i + 3); } else { b.tri(i, i + 2, i + 1); b.tri(i, i + 3, i + 2); } };
    for (const s of [-1, 1]) { // muros de ala: descem em rampa do frontão até a pista, com capa de concreto e talude gramado atrás
      const li = s * side, lo = s * (side + 6.8), lc = s * (side + .65), E1 = F - D, nin = [-rx * s, 0, -rz * s], nout = [rx * s, 0, rz * s], k = (h0 - h1) / D, up = [p.dx * -k * .8, .8, p.dz * -k * .8];
      b.mat(TEX.cobble, KIND.STD, [214, 206, 192]); quad([[li, Y, F], [li, Y, E1], [li, h1, E1], [li, h0, F]], nin, [[0, -Y / 4], [D / 4, -Y / 4], [D / 4, -h1 / 4], [0, -h0 / 4]]); quad([[lo, Y, F], [lo, Y, E1], [lo, h1, E1], [lo, h0, F]], nout, [[0, -Y / 4], [D / 4, -Y / 4], [D / 4, -h1 / 4], [0, -h0 / 4]]); quad([[li, Y, E1], [lo, Y, E1], [lo, h1, E1], [li, h1, E1]], out, [[0, .6], [1.7, .6], [1.7, -.4], [0, -.4]]);
      b.mat(TEX.grass, KIND.TERRAIN, [190, 40, 0]); quad([[lc, h1, E1], [lo, h1, E1], [lo, h0, F], [lc, h0, F]], up, [[0, 0], [1, 0], [1, 2], [0, 2]]);
      b.mat(TEX.concrete, KIND.STD, [222, 218, 208]); const ci = s * (side - .1); quad([[ci, h1 + .22, E1 - .1], [lc, h1 + .22, E1 - .1], [lc, h0 + .22, F], [ci, h0 + .22, F]], up, [[0, 0], [.13, 0], [.13, 2.4], [0, 2.4]]); quad([[ci, h1 - .1, E1 - .1], [ci, h1 + .22, E1 - .1], [ci, h0 + .22, F], [ci, h0 - .1, F]], nin, [[0, 0], [0, .06], [2.4, .06], [2.4, 0]]); quad([[lc, h1, E1], [lc, h1 + .22, E1 - .1], [lc, h0 + .22, F], [lc, h0, F]], nout, [[0, 0], [0, .04], [2.4, .04], [2.4, 0]]); quad([[ci, h1 - .1, E1 - .1], [lc, h1 - .1, E1 - .1], [lc, h1 + .22, E1 - .1], [ci, h1 + .22, E1 - .1]], out, [[0, 0], [.13, 0], [.13, .06], [0, .06]]);
      b.mat(TEX.gravel, KIND.STD, [176, 168, 156]); quad([[s * (p.e.half + p.e.walk - .3), -.12, F + .4], [s * (side + .1), -.12, F + .4], [s * (side + .1), -.12, E1 - 1], [s * (p.e.half + p.e.walk - .3), -.12, E1 - 1]], [0, 1, 0], [[0, 0], [.3, 0], [.3, 2.4], [0, 2.4]]); // pé do muro
      b.mat(TEX.concrete, KIND.STD, c1); b.quad(...(s > 0 ? [at(W, -1, 9), at(W, -1, F), at(W, H, F), at(W, H, 9)] : [at(-W, -1, F), at(-W, -1, 9), at(-W, H, 9), at(-W, H, F)]).reverse(), [0, 0, 1.7, 2]);
      const g = SIGN.small('defesa'), m = s * (side + .42), y0 = .35, d = E1 - .05; b.mat(TEX.road_signs, KIND.STD, [255, 255, 255], 40); b.quad(at(m - .38, y0, d), at(m + .38, y0, d), at(m + .38, y0 + .76, d), at(m - .38, y0 + .76, d), s > 0 ? [g[0], g[3], g[2], g[1]] : [g[2], g[3], g[0], g[1]], out); // marcador de obstáculo
    }
    b.mat(TEX.concrete, KIND.STD, [232, 228, 218]); { // aduela saliente em volta do arco
      const O = prof.slice(1).map(([w, h], k, L) => { const u = L[Math.max(0, k - 1)], v = L[Math.min(L.length - 1, k + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]); return k === L.length - 1 ? [0, h + .75] : [w + (v[1] - u[1]) / l * .75, h - (v[0] - u[0]) / l * .75]; }), I = prof.slice(1), f = F - .22; I[0] = [I[0][0], -.5]; O[0][1] = -.5;
      for (const s of [-1, 1]) for (let k = 0; k + 1 < I.length; k++) { quad([[I[k][0] * s, I[k][1], f], [O[k][0] * s, O[k][1], f], [O[k + 1][0] * s, O[k + 1][1], f], [I[k + 1][0] * s, I[k + 1][1], f]], out, [[0, k / 2], [.13, k / 2], [.13, k / 2 + .5], [0, k / 2 + .5]]); const nw = O[k][0] - I[k][0], nh = O[k][1] - I[k][1], l = Math.hypot(nw, nh) || 1, n = [rx * s * nw / l, nh / l, rz * s * nw / l]; quad([[O[k][0] * s, O[k][1], F], [O[k][0] * s, O[k][1], f], [O[k + 1][0] * s, O[k + 1][1], f], [O[k + 1][0] * s, O[k + 1][1], F]], n, [[0, 0], [.04, 0], [.04, .5], [0, .5]]); quad([[I[k][0] * s, I[k][1], F], [I[k][0] * s, I[k][1], f], [I[k + 1][0] * s, I[k + 1][1], f], [I[k + 1][0] * s, I[k + 1][1], F]], n.map(v => -v), [[0, 0], [.04, 0], [.04, .5], [0, .5]]); }
    }
    b.mat(TEX.white, KIND.EMISSIVE, [255, 60, 40], 110); { const a = at(0, 9.35, F - .06); b.box(a[0], a[1], a[2], p.w * 2 + 4, .14, .1, yaw, 0, 'nsewtb'); }
    const g = SIGN.small('tunel'), s = at(p.w - 1.2, 9.75, F - .08), rr = .55, v = (l, h) => [s[0] + rx * l, s[1] + h, s[2] + rz * l]; b.mat(TEX.road_signs, KIND.STD, [255, 255, 255], 30); b.quad(v(-rr, -rr), v(rr, -rr), v(rr, rr), v(-rr, rr), [g[0], g[3], g[2], g[1]], out);
  }
  _meshBridge(B) {
    const R = this.bridge; if (!R) return; const { e, top } = R, P = {}, w = e.half + 2.4, CAB = [226, 62, 50];
    const beam = (b, A, C, r, r1 = r, n = 4, uv = 6) => { const d = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], l = Math.hypot(...d); d.forEach((v, i) => { d[i] = v / l; }); const s = Math.abs(d[1]) > .95 ? [1, 0, 0] : [-d[2], 0, d[0]], sl = Math.hypot(...s), U = s.map(v => v / sl), V = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]], base = b.nv; for (let k = 0; k <= n; k++) { const a = (k + .5) / n * 6.28319, c = Math.cos(a), q = Math.sin(a), N = [0, 1, 2].map(i => U[i] * c + V[i] * q); b.vert(A[0] + N[0] * r, A[1] + N[1] * r, A[2] + N[2] * r, ...N, k / n * r * 6 / uv, 0); b.vert(C[0] + N[0] * r1, C[1] + N[1] * r1, C[2] + N[2] * r1, ...N, k / n * r * 6 / uv, l / uv); } for (let k = 0; k < n; k++) { const i = base + k * 2; b.tri(i, i + 2, i + 3); b.tri(i, i + 3, i + 1); } };
    for (const t of R.towers) {
      const b = B.at(t.x, t.z), at = (o, h) => [t.x - t.tz * o, t.y + h, t.z + t.tx * o], bed = -8 - t.y;
      for (const s of [-1, 1]) {
        b.mat(TEX.metal, KIND.STD, RUBRO); beam(b, at(s * (w + 3.4), bed + 6), at(s * w, 4), 2.5, 2); beam(b, at(s * w, 4), at(s * 3.2, top * .62), 2, 1.6); beam(b, at(s * 3.2, top * .62), at(s * 2.2, top), 1.6, 1.25); b.mat(TEX.concrete, KIND.STD, [186, 180, 170]); { const q = at(s * (w + 3.4), 0); b.box(q[0], -10, q[2], 12, 13.5, 14, yawOf(t.tx, t.tz), 6); }
        b.mat(TEX.white, KIND.EMISSIVE, [255, 58, 40], 150); beam(b, at(s * (w - .3), 5.4), at(s * (3.2 + 1.5), top * .62), .12, .12, 4, 1); const a = at(s * 2.2, top + 1.2); b.seed = 40 + s * 20; b.mat(TEX.light, KIND.BLINK, [255, 40, 30], 255).box(a[0], a[1], a[2], .8, .8, .8); b.seed = 0;
      }
      b.mat(TEX.metal, KIND.STD, RUBRO); for (const [h, o, r] of [[-3.2, w, 1.5], [15, lerp(w, 3.2, .235), 1], [top * .62, 3.2, 1.2], [top - 1.4, 2.4, 1.1]]) beam(b, at(-o, h), at(o, h), r);
      for (const dir of [-1, 1]) for (let k = 1; k <= 11; k++) { const s = t.s + dir * (9 + k * 11.6), h = lerp(top * .64, top - 2, k / 11); for (const sd of [-1, 1]) { edgePoint(e, s, sd * (e.half + .62), P); const c = B.at((t.x + P.x) / 2, (t.z + P.z) / 2); c.mat(TEX.white, KIND.STD, CAB, 7); beam(c, [P.x, P.y + .7, P.z], at(sd * 2.4, h), .13, .13, 4, 1); c.mat(TEX.metal, KIND.STD, RUBRO).box(P.x, P.y + .2, P.z, .5, 1, .9, yawOf(P.tx, P.tz), 2); } }
    }
    for (let s = R.s0 - 130; s < R.s1 + 130; s += 5) for (const sd of [-1, 1]) { edgePoint(e, s, sd * (e.half + .78), P); B.at(P.x, P.z).mat(TEX.white, KIND.EMISSIVE, [255, 92, 60], 130).box(P.x, P.y - .5, P.z, .1, .16, 2.2, yawOf(P.tx, P.tz), 0); } // linha de luz na borda do tabuleiro
  }
  _meshGantries(B) {
    for (const g of this.gantries) {
      const b = B.at(g.x, g.z), yaw = yawOf(g.tx, g.tz), at = (o, h, d = 0) => [g.x - g.tz * o + g.tx * d, g.y + h, g.z + g.tx * o + g.tz * d], H = 6.5; b.mat(TEX.metal, KIND.METAL, [168, 172, 176]);
      for (const s of [-1, 1]) { const p = at(s * g.w, g.br ? -.8 : -.8); b.box(p[0], p[1], p[2], .34, H + 1.6, .34, yaw, 4); } for (const [h, d] of [[H, -.35], [H, .35], [H + .8, 0]]) { const p = at(0, h, d); b.box(p[0], p[1], p[2], g.w * 2, .16, .16, yaw, 4, 'nsewtb'); } for (let o = -g.w + 1; o < g.w; o += 1.9) { const p = at(o, H, 0); b.box(p[0], p[1], p[2], .08, .82, .6, yaw, 4, 'ew'); }
      const panel = (k, o, dir) => { const uv = SIGN.panel(k), w = 7, h = 1.75, d = -dir * .55, n = [-g.tx * dir, 0, -g.tz * dir], L = (l, y) => at(o + l * dir, H - .25 + y, d); b.mat(TEX.road_signs, KIND.STD, [255, 255, 255], 34); b.quad(L(-w / 2, 0), L(w / 2, 0), L(w / 2, h), L(-w / 2, h), [uv[0], uv[3], uv[2], uv[1]], n); b.mat(TEX.metal, KIND.STD, [120, 124, 128]); b.quad(L(w / 2, 0).map((v, i) => v - n[i] * .04), L(-w / 2, 0).map((v, i) => v - n[i] * .04), L(-w / 2, h).map((v, i) => v - n[i] * .04), L(w / 2, h).map((v, i) => v - n[i] * .04), [0, 0, 1, .3], n.map(v => -v)); };
      g.f.forEach((k, i) => panel(k, (g.f.length > 1 ? (i ? 1 : -1) * 3.6 : 0) + g.w * .5, 1)); g.b.forEach((k, i) => panel(k, (g.b.length > 1 ? (i ? 1 : -1) * 3.6 : 0) - g.w * .5, -1));
    }
  }
  _meshSigns(N) {
    for (const s of this.signs) {
      const b = N.at(s.x, s.z); b.mat(TEX.metal, KIND.STD, [150, 154, 158]);
      if (s.sg === 'seta') { // placa de curva: setas laranja apontando para dentro da curva, legível nos dois sentidos
        const n = [s.nx, 0, s.nz], r = [s.nz, 0, -s.nx]; b.box(s.x, s.y - .4, s.z, .09, 1.1, .09, 0, 0); b.mat(TEX.chevron, KIND.STD, [255, 255, 255], 60); const L = (l, h, d = .06) => [s.x + r[0] * l + n[0] * d, s.y + h, s.z + r[2] * l + n[2] * d];
        b.quad(L(-.62, .7), L(.62, .7), L(.62, 1.6), L(-.62, 1.6), s.dir > 0 ? [.02, 0, .5, 1] : [.5, 0, .02, 1], n); b.mat(TEX.metal, KIND.STD, [110, 112, 116]); b.quad(L(.62, .7, .02), L(-.62, .7, .02), L(-.62, 1.6, .02), L(.62, 1.6, .02), [0, 0, .3, .2], [-n[0], 0, -n[2]]); continue;
      }
      const rx = s.dz, rz = -s.dx, z = s.sz / 2, uv = SIGN.small(s.sg), y = s.y + s.hgt, L = (l, h, d) => [s.x + rx * l + s.dx * d, y + h, s.z + rz * l + s.dz * d]; b.box(s.x, s.y - .5, s.z, .07, s.hgt + s.sz + .5, .07, yawOf(s.dx, s.dz), 0);
      b.mat(TEX.road_signs, KIND.STD, [255, 255, 255], 26); b.quad(L(-z, 0, .05), L(z, 0, .05), L(z, s.sz, .05), L(-z, s.sz, .05), [uv[0], uv[3], uv[2], uv[1]], [s.dx, 0, s.dz]);
    }
  }
  // caixas dos focos + lentes (KIND.TRAFFIC): uma na ponta do braço e outra no poste
  _meshLenses(renderer) {
    const b = new MeshBuilder(256, 512); for (const s of this.signals) {
      b.reset(); const yaw = yawOf(...s.out), rx = s.out[1], rz = -s.out[0];
      for (const [d, h] of [[s.reach, 4.62], [.22, 2.5]]) {
        const x = s.x + s.toRoad[0] * d, z = s.z + s.toRoad[1] * d, y = s.y + h; b.mat(TEX.metal, KIND.STD, [34, 36, 38]).box(x, y, z, .38, 1.12, .24, yaw, 0, 'nsewtb'); b.mat(TEX.metal, KIND.STD, [20, 21, 22]).box(x - s.out[0] * .13, y - .12, z - s.out[1] * .13, .62, 1.36, .03, yaw, 0, 'nsewtb');
        [[LENS.red, [255, 46, 32], .92], [LENS.yellow, [255, 190, 40], .56], [LENS.green, [40, 255, 130], .2]].forEach(([lens, c, yy]) => { b.seed = trafficSeed(s.node, s.arm, lens); b.mat(TEX.light, KIND.TRAFFIC, c, 255); const q = (l, v) => [x + rx * l + s.out[0] * .135, y + yy + v, z + rz * l + s.out[1] * .135], r = .13; b.quad(q(-r, -r), q(r, -r), q(r, r), q(-r, r), [0, 0, 1, 1], [s.out[0], 0, s.out[1]]); }); b.seed = 0;
      }
      if (s.plate) { const uv = s.plate, w = .82, h = .3, d = 1.35, x = s.x + s.toRoad[0] * d, z = s.z + s.toRoad[1] * d, y = s.y + 3.5, q = (l, v, k) => [x + rx * l * k + s.out[0] * .04 * k, y + v, z + rz * l * k + s.out[1] * .04 * k]; b.mat(TEX.road_signs, KIND.STD, [255, 255, 255], 30); for (const k of [1, -1]) b.quad(q(-w, 0, k), q(w, 0, k), q(w, h * 1.4, k), q(-w, h * 1.4, k), [uv[0], uv[3], uv[2], uv[1]], [s.out[0] * k, 0, s.out[1] * k]); }
      s.prop.head = renderer.addStatic(b.build(), { maxDist: 330, castShadow: false });
    }
  }
  _meshPosts(renderer) {
    const M = new MeshBuilder(512, 1024), G = [112, 118, 122], bent = (h, arm, r) => { M.cyl(0, -.6, 0, r * 1.7, r * 1.7, .95, 6, [1, 1]); M.cyl(0, 0, 0, r, r * .62, h, 6, [1, 4], false); if (arm) { M.box(0, h - .12, -arm / 2, r * 1.1, .12, arm, 0, 2, 'nsewtb'); } }, head = (z, y, w, l, c, e) => { M.mat(TEX.metal, KIND.STD, [84, 88, 92]).box(0, y, z, w + .08, .13, l + .1, 0, 1, 'nsewt'); M.mat(TEX.light, KIND.STD, c, e).box(0, y - .015, z, w, .02, l, 0, 0, 'nsewb'); };
    const make = { // frente local −Z = para a pista
      expressa: () => { M.mat(TEX.metal, KIND.STD, G); bent(10.6, 2.4, .13); head(-2.4, 10.45, .34, .8, [226, 238, 255], 255); },
      rua: () => { M.mat(TEX.metal, KIND.STD, [96, 98, 96]); bent(8.2, 2.1, .11); head(-2.1, 8.05, .3, .7, [255, 184, 92], 255); },
      orla: () => { M.mat(TEX.metal, KIND.STD, [58, 62, 64]); bent(5.7, 0, .09); M.box(0, 5.5, 0, 1.5, .07, .07, 0, 1, 'nsewtb'); M.mat(TEX.light, KIND.STD, [255, 222, 168], 235); for (const s of [-1, 1]) { M.cyl(s * .72, 5.56, 0, .1, .22, .2, 8, [1, 1], false); M.cyl(s * .72, 5.76, 0, .22, .1, .22, 8); } },
      porto: () => { M.mat(TEX.concrete, KIND.STD, [186, 182, 172]); bent(10.4, 1.2, .16); for (const s of [-.35, .35]) { M.mat(TEX.metal, KIND.STD, [84, 88, 92]).box(s, 10.2, -1.3, .5, .34, .5, 0, 1, 'nsewt'); M.mat(TEX.light, KIND.STD, [255, 226, 178], 255).box(s, 10.18, -1.3, .42, .02, .42, 0, 0, 'nsewb'); } },
      refletor: () => { M.mat(TEX.metal, KIND.STD, G); bent(15, 0, .22); M.box(0, 13.7, -.3, 3.2, 1.7, .14, 0, 3, 'nsewtb'); M.mat(TEX.light, KIND.STD, [226, 238, 255], 255); for (let i = 0; i < 8; i++) M.box(-1.2 + i % 4 * .8, 13.85 + (i >> 2) * .78, -.42, .56, .56, .08, 0, 0, 'n'); },
      semaforo: () => { M.mat(TEX.metal, KIND.STD, [70, 74, 76]); bent(5.5, 4.4, .1); },
    };
    this.handles = {}; const groups = {}; for (const p of this.posts) { const g = groups[p.type] ||= []; p.index = g.length; g.push(p); }
    const colors = [1, 1, 1]; for (const [t, g] of Object.entries(groups)) { M.reset(); make[t](); const d = new Float32Array(g.length * 8); g.forEach((p, i) => d.set([p.x, p.y, p.z, p.yaw, 1, ...colors], i * 8)); this.handles[t] = renderer.addInstances(M.build(), d, { maxDist: t === 'refletor' ? 1500 : 620, cell: 300 }); }
    M.reset().mat(TEX.rail, KIND.STD, [150, 154, 158]).box(0, -.5, 0, .1, 1.22, .14, 0, 2); renderer.addInstances(M.build(), new Float32Array(this.railPosts), { maxDist: 170, cell: 220, castShadow: false, reflect: false }); this.railPosts = null;
  }
}
