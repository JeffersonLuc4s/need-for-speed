// Cidade: chão das quadras, lotes, prédios e a montagem das malhas por bloco. Dados puros no construtor; geometria em buildMeshes().
import { lerp, segT } from '../core/math.js';
import { RNG, hash2 } from '../core/rng.js';
import { MeshBuilder, KIND, WORLD_STRIDE } from '../core/meshbuilder.js';
import { WORLD, coastZ, bayDepth, districtAt } from './mapdata.js';
import { WALL } from './colliders.js';
import { TEX } from './texnames.js';
import { Pen, build, BOX_L, BOX_W } from './buildings.js';
import { placeLandmarks } from './landmarks.js';
import { Props } from './props.js';

const G = 4, GX = Math.ceil((WORLD.maxX - WORLD.minX) / G), GZ = Math.ceil((WORLD.maxZ - WORLD.minZ) / G), FAR = 64, CELL = 32, CHUNK = 250, GAP = .5, LOD_FAR = 420;
/** > 0 dentro d'água; < 0 = distância aproximada até a margem. */
export const seaDist = (x, z) => Math.max(z - coastZ(x), bayDepth(x, z));
const rest = () => new Promise(r => setTimeout(r));

/** Junta malhas prontas numa só. */
function merge(L) {
  const nv = L.reduce((n, m) => n + m.vertexCount, 0), vertices = new Uint8Array(nv * WORLD_STRIDE), indices = new Uint32Array(L.reduce((n, m) => n + m.indices.length, 0)), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; let v = 0, i = 0;
  for (const m of L) { vertices.set(new Uint8Array(m.vertices), v * WORLD_STRIDE); for (const k of m.indices) indices[i++] = k + v; v += m.vertexCount; for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], m.min[c]); max[c] = Math.max(max[c], m.max[c]); } }
  return { format: 'world', vertices: vertices.buffer, indices, vertexCount: nv, min, max };
}
/** Ocupação do terreno: distância às vias e retângulos já tomados. */
export class Site {
  constructor(world) {
    this.world = world; this.net = world.network; this.cells = new Map(); this.rects = []; this.deep = new Map();
    for (const { e, i0, i1 } of world.roads.tunnels) for (let i = i0; i < i1; i++) if (e.s[i] - e.s[i0] > 30 && e.s[i1] - e.s[i + 1] > 30) this.deep.set(e.idx * 4096 + i, 1);
    const f = this.f = new Float32Array(GX * GZ).fill(FAR);
    for (const e of this.net.edges) for (let i = 0; i + 1 < e.n; i++) {
      if (this.deep.has(e.idx * 4096 + i)) continue; const w = e.half + e.walk, R = FAR + w, ax = e.x[i], az = e.z[i], bx = e.x[i + 1], bz = e.z[i + 1], L = Math.min(R, 44 + w);
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - L - WORLD.minX) / G)), i1 = Math.min(GX - 1, Math.floor((Math.max(ax, bx) + L - WORLD.minX) / G)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - L - WORLD.minZ) / G)), j1 = Math.min(GZ - 1, Math.floor((Math.max(az, bz) + L - WORLD.minZ) / G)), dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      for (let j = j0; j <= j1; j++) { const z = WORLD.minZ + (j + .5) * G - az; for (let k = i0; k <= i1; k++) { const x = WORLD.minX + (k + .5) * G - ax; let t = (x * dx + z * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - dx * t, ez = z - dz * t, d = Math.sqrt(ex * ex + ez * ez) - w, q = j * GX + k; if (d < f[q]) f[q] = d; } }
    }
  }
  /** Distância aproximada (m) até a beirada externa da calçada mais próxima; satura em ~44. */
  road(x, z) {
    const u = (x - WORLD.minX) / G - .5, v = (z - WORLD.minZ) / G - .5, i = Math.max(0, Math.min(GX - 2, Math.floor(u))), j = Math.max(0, Math.min(GZ - 2, Math.floor(v))), k = j * GX + i, f = this.f, a = Math.min(1, Math.max(0, u - i)), b = Math.min(1, Math.max(0, v - j));
    return lerp(lerp(f[k], f[k + 1], a), lerp(f[k + GX], f[k + GX + 1], a), b);
  }
  /** Ponto a pelo menos m metros (≤ 1,5 exato) de qualquer pista ou calçada. */
  free(x, z, m = GAP) {
    if (x < WORLD.minX + 20 || x > WORLD.maxX - 20 || z < WORLD.minZ + 20 || z > WORLD.maxZ - 20) return false;
    const r = this.road(x, z); if (r < m - 1.2) return false; if (r > 14) return true; if (m > 1.5 && r < m + .6) return false;
    if (r < m + 2) { let ok = true; this.net.forSegments(x, z, (e, i) => { if (!ok || this.deep.has(e.idx * 4096 + i)) return; const t = segT(x, z, e.x[i], e.z[i], e.x[i + 1], e.z[i + 1]); if (Math.hypot(x - lerp(e.x[i], e.x[i + 1], t), z - lerp(e.z[i], e.z[i + 1], t)) < e.half + e.walk + m) ok = false; }); if (!ok) return false; }
    const g = this.world.groundAt(x, z, 1e9); return g.edge < 0; // esquinas arredondadas avançam sobre o lote
  }
  /** Distância exata até a beira de pista mais próxima (99 = longe). */
  lane(x, z) { let m = 99; this.net.forSegments(x, z, (e, i) => { if (this.deep.has(e.idx * 4096 + i)) return; const t = segT(x, z, e.x[i], e.z[i], e.x[i + 1], e.z[i + 1]); m = Math.min(m, Math.hypot(x - lerp(e.x[i], e.x[i + 1], t), z - lerp(e.z[i], e.z[i + 1], t)) - e.half); }); return m; }
  /** Retângulo (w na direção local x, d na local z) livre de vias, com folga m. */
  rect(x, z, yaw, w, d, m = GAP) {
    const c = Math.cos(yaw), s = Math.sin(yaw), nx = Math.max(1, Math.ceil(w / 3)), nz = Math.max(1, Math.ceil(d / 3)), P = (u, v) => this.free(x + u * c + v * s, z - u * s + v * c, m);
    if (!P(0, 0)) return false; for (let i = 0; i <= nx; i++) { const u = (i / nx - .5) * w; if (!P(u, d / 2) || !P(u, -d / 2)) return false; } for (let i = 1; i < nz; i++) { const v = (i / nz - .5) * d; if (!P(w / 2, v) || !P(-w / 2, v)) return false; }
    return true;
  }
  _cells(x, z, R, fn) { for (let a = Math.floor((x - R) / CELL); a <= Math.floor((x + R) / CELL); a++) for (let b = Math.floor((z - R) / CELL); b <= Math.floor((z + R) / CELL); b++) if (fn(a * 4096 + b) === false) return; }
  /** Algum retângulo tomado a menos de `gap`? */
  taken(x, z, yaw, w, d, gap = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), a = w / 2 + gap, b = d / 2 + gap; let hit = false;
    this._cells(x, z, Math.hypot(a, b), k => { const L = this.cells.get(k); if (L) for (const r of L) {
      const dx = r.x - x, dz = r.z - z, cc = Math.abs(c * r.c + s * r.s), cs = Math.abs(s * r.c - c * r.s);
      if (Math.abs(dx * c - dz * s) > a + r.a * cc + r.b * cs || Math.abs(dx * s + dz * c) > b + r.a * cs + r.b * cc || Math.abs(dx * r.c - dz * r.s) > r.a + a * cc + b * cs || Math.abs(dx * r.s + dz * r.c) > r.b + a * cs + b * cc) continue; hit = true; return false;
    } });
    return hit;
  }
  take(x, z, yaw, w, d, tag = '') { const r = { x, z, yaw, a: w / 2, b: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), tag }; this.rects.push(r); this._cells(x, z, Math.hypot(w, d) / 2, k => { const L = this.cells.get(k); if (L) L.push(r); else this.cells.set(k, [r]); }); return r; }
}

/** Regras de testada por bairro: w largura (múltiplos de 3), d fundos, back recuo, gap vão entre vizinhos. */
const LOTS = {
  centro: { w: [15, 18, 21, 24, 27, 30], d: [27, 21, 15, 12], back: 1.3, gap: [.75, 1.5, 4], slope: 5 },
  neon: { w: [9, 12, 12, 15, 18], d: [18, 15, 12, 9], back: 1.3, gap: [.9, .8, 2.5], slope: 5 },
  orla: { w: [18, 21, 24, 27, 33], d: [18, 15, 12], back: 3.2, gap: [.15, 4, 10], slope: 5 },
  vila: { w: [10, 11, 12, 13, 15], d: [20, 17, 15], back: .7, gap: [.85, .3, 5], slope: 6 },
  aero: { w: [24, 30, 36, 45], d: [30, 24, 18], back: 6, gap: [0, 8, 34], slope: 5 },
  porto: { w: [30, 36, 45], d: [27, 24, 18], back: 5, gap: [0, 6, 20], slope: 4 },
  morro: { w: [7, 8, 9], d: [9, 7], back: 1.2, gap: [.5, .4, 5], slope: 8 },
};

export class City {
  /** Dados puros; registra colisores e luminárias em `world`. */
  constructor(world) {
    this.world = world; this.site = new Site(world); this.buildings = []; this.seq = 1; this.rng = new RNG('porto-rubro'); this.lods = []; this.pads = []; this.shore = this._shore();
    placeLandmarks(this); this._frontages(); this._interiors(); this._yards(); this.props = new Props(this);
  }
  ground(x, z) { return this.world.terrainHeight(x, z); }
  /** Cota do chão para apoiar objetos: o piso real, ou o topo do morro quando há um túnel embaixo. */
  floor(x, z) { const y = this.world.groundAt(x, z).y, h = this.ground(x, z); return h > y + 4 ? h : y; }
  /** Cota z do eixo da Beira-Mar a cada 20 m de x (0 = sem avenida): ao sul dela é calçadão e areia. */
  _shore() { const a = new Float32Array(Math.ceil((WORLD.maxX - WORLD.minX) / 20)); for (const e of this.world.network.edges) if (e.way === 'beira-mar') for (let i = 0; i + 1 < e.n; i++) for (let k = 0; k <= 4; k++) a[Math.floor((lerp(e.x[i], e.x[i + 1], k / 4) - WORLD.minX) / 20)] = lerp(e.z[i], e.z[i + 1], k / 4); return a; }
  /** Metros ao sul da Beira-Mar (≤ 0 = não é praia). */
  beach(x, z) { const s = this.shore[Math.floor((x - WORLD.minX) / 20)]; return s && x < 700 ? z - s : 0; }
  wetness(x, z) { return seaDist(x, z); }
  wet(x, z, yaw, w, d) { const c = Math.cos(yaw), s = Math.sin(yaw); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (seaDist(x + u * c * w / 2 + v * s * d / 2, z - u * s * w / 2 + v * c * d / 2) > -6) return true; return false; }

  /** Registra um prédio: cota do piso, embasamento, lados com rua e colisor. → ficha ou null */
  add(t, x, z, yaw, w, d, h, o = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), H = (u, v) => this.ground(x + u * c + v * s, z - u * s + v * c), a = H(-w / 2, d / 2), b = H(w / 2, d / 2), e = H(w / 2, -d / 2), f = H(-w / 2, -d / 2), m = H(0, d / 2), lo = Math.min(a, b, e, f), hi = Math.max(a, b, e, f);
    if (o.slope && hi - lo > o.slope) return null; const front = Math.max(a, b, m), y = (o.floor === 'mid' ? (lo + hi) / 2 : Math.max(front, lerp(lo, hi, .5))) + .06;
    let sides = 1; const R = (u, v) => this.site.road(x + u * c + v * s, z - u * s + v * c) < 5; if (R(w / 2, 0)) sides |= 2; if (R(0, -d / 2)) sides |= 4; if (R(-w / 2, 0)) sides |= 8;
    const q = { t, x, z, yaw, w, d, h, y, lo: lo - .8, sides, seed: this.seq++, ...o }; this.buildings.push(q); this.site.take(x, z, yaw, w, d, t);
    if (o.solid !== false) q.col = this.world.colliders.addBox(x, z, w, d, yaw, lo - 2, y + h + 2, o.wall || WALL.BUILDING); return q;
  }
  /** Altura pretendida no Centro: pico no miolo financeiro, caindo até a Via Expressa. */
  _centroH(x, z, r) {
    const core = Math.exp(-(((x - 230) / 400) ** 2 + ((z - 30) / 230) ** 2)), hist = Math.hypot((x + 54) / 1.5, z - 222) < 170;
    if (hist) return { t: 'old', h: 4.2 + 3.5 * r.int(2, 4) }; const h = lerp(15, 74, core) * r.range(.6, 1.45); if (core > .25 && r.chance(.12 + core * .34)) return { t: 'tower', h: lerp(60, 150, core) * r.range(.72, 1.05) };
    return h > 46 ? { t: 'tower', h } : r.chance(.22) ? { t: 'old', h: Math.min(h, 18) } : { t: 'office', h };
  }
  _kind(D, x, z, r, w) {
    if (D === 'centro') return this._centroH(x, z, r);
    if (D === 'neon') return r.chance(.06) ? { t: 'tower', h: r.range(50, 78) } : { t: 'neon', h: 4.2 + 3.5 * r.weighted([3, 4, 5, 6, 8, 10], [3, 4, 4, 3, 2, 1]) };
    if (D === 'orla') { const beach = z > 1380 && x < 500; return { t: 'seaside', h: 4.2 + 3.5 * (beach ? r.weighted([6, 9, 12, 15, 19], [2, 3, 4, 3, 2]) : r.int(3, 7)) }; }
    if (D === 'vila') return r.chance(.07) ? { t: 'old', h: 7.7 } : { t: 'house', h: 5, solid: true };
    if (D === 'morro') return { t: 'shack', h: 8, n: r.int(1, 3), floor: 'mid' };
    return { t: 'depot', h: r.range(7, 11) };
  }
  // varre as duas laterais de cada aresta e encosta lotes na testada
  _frontages() {
    const r = this.rng.fork('testadas'), S = this.site, order = { avenue: 0, street: 1, mount: 2, port: 3 }, E = this.world.network.edges.filter(e => e.cls in order).sort((a, b) => order[a.cls] - order[b.cls] || a.idx - b.idx), p = [0, 0, 0, 0];
    const at = (e, s) => { let i = 0; while (i + 2 < e.n && e.s[i + 1] < s) i++; const t = Math.max(0, Math.min(1, (s - e.s[i]) / (e.s[i + 1] - e.s[i]))); p[0] = lerp(e.x[i], e.x[i + 1], t); p[1] = lerp(e.z[i], e.z[i + 1], t); p[2] = e.tunnel[i]; return p; };
    for (const e of E) for (const side of [1, -1]) {
      let s = 0, w = 0; while (s < e.len - 6) {
        const [mx, mz] = at(e, s + 4), D = districtAt(mx, mz).id, L = LOTS[D]; if (!L || e.cls === 'mount' && D !== 'morro' || e.cls === 'port' && D !== 'aero' && D !== 'porto' || p[2]) { s += 12; continue; }
        if (!w) w = r.pick(L.w); const [ax, az] = at(e, Math.min(e.len, s)), bx = p[0], bz = p[1]; at(e, Math.min(e.len, s + w)); const cx = p[0], cz = p[1], l = Math.hypot(cx - bx, cz - bz); if (l < w * .6) break;
        const tx = (cx - bx) / l, tz = (cz - bz) / l, nx = -tz * side, nz = tx * side, yaw = Math.atan2(-nx, -nz); let ok = false;
        const [px, pz] = at(e, Math.min(e.len, s + w / 2)), back = L.back + (D === 'orla' && e.way === 'beira-mar' ? 4 : 0), off0 = e.half + e.walk + back;
        for (const d of L.d) { for (const ex of [0, 1]) { const o = off0 + ex + d / 2, x = px + nx * o, z = pz + nz * o; if (districtAt(x, z).id !== D || D === 'orla' && this.beach(x, z) > 0 || seaDist(x, z) > (D === 'porto' ? -30 : -70)) continue; if (S.taken(x, z, yaw, w, d, -.02) || !S.rect(x, z, yaw, w, d)) continue;
          const k = this._kind(D, x, z, r, w); ok = !!this.add(k.t, x, z, yaw, w, d, k.h, { slope: L.slope, n: k.n, floor: k.floor }); if (ok) break; } if (ok) break; }
        if (ok) { s += w + (r.chance(L.gap[0]) ? .02 : r.range(L.gap[1], L.gap[2])); w = 0; } else { s += 3; if (w > L.w[0] && r.chance(.5)) w = L.w[0]; }
      }
    }
  }
  // miolo das quadras: torres, anexos e segunda fileira alinhados à via mais próxima
  _interiors() {
    const r = this.rng.fork('miolo'), S = this.site, RULE = { centro: .5, neon: .6, orla: .28, vila: .3, morro: .5, aero: .2 };
    const cells = []; for (let x = WORLD.minX + 40; x < WORLD.maxX - 40; x += 11) for (let z = WORLD.minZ + 40; z < WORLD.maxZ - 40; z += 11) { const q = S.road(x, z); if (q < 7 || q > 43.9 && hash2(x, z, 5) > .5) continue; const D = districtAt(x, z).id, R = RULE[D]; if (R && r.chance(R)) cells.push([x, z, D]); }
    for (const [x0, z0, D] of r.shuffle(cells)) {
      const x = x0 + r.range(-3, 3), z = z0 + r.range(-3, 3), dist = S.road(x, z); if (seaDist(x, z) > -75 || D === 'orla' && this.beach(x, z) > 0) continue; if (dist > 42 && (D === 'vila' || D === 'orla' || D === 'aero')) continue; if (S.taken(x, z, 0, 9, 9)) continue;
      const n = this.world.network.nearest(x, z, Infinity, 90), yaw = n ? Math.atan2(n.x - x, n.z - z) : 0; let w, d, k;
      if (D === 'centro') { const c = this._centroH(x, z, r); k = c.t === 'old' ? { t: 'annex', h: 7 } : c.h > 40 ? { t: 'tower', h: c.h } : { t: r.chance(.5) ? 'office' : 'annex', h: Math.min(c.h, 30) }; w = r.pick([18, 21, 24, 27]); d = r.pick([18, 21, 24]); if (k.t === 'annex') { w = 15; d = 12; k.h = Math.min(k.h, 10.5); } }
      else if (D === 'neon') { k = r.chance(.25) ? { t: 'neon', h: 4.2 + 3.5 * r.int(5, 10) } : { t: 'annex', h: 3.5 * r.int(2, 5) }; w = r.pick([12, 15]); d = r.pick([12, 15]); }
      else if (D === 'orla') { k = { t: 'seaside', h: 4.2 + 3.5 * r.int(4, 12) }; w = r.pick([18, 21]); d = 15; } else if (D === 'vila') { k = { t: 'house', h: 5 }; w = r.pick([11, 12, 13]); d = 16; } else if (D === 'morro') { k = { t: 'shack', h: 8, n: r.int(1, 3), floor: 'mid' }; w = r.pick([6, 7, 8, 9]); d = r.pick([6, 7, 8]); } else { k = { t: 'depot', h: r.range(7, 11) }; w = r.pick([24, 30]); d = 24; }
      if (S.taken(x, z, yaw, w, d, D === 'morro' ? 1.4 : D === 'vila' ? 2 : 4) || !S.rect(x, z, yaw, w, d)) continue; this.add(k.t, x, z, yaw, w, d, k.h, { slope: D === 'morro' ? 8 : 5, n: k.n, floor: k.floor });
    }
  }

  // pátios de contêineres e galpões no miolo do porto
  _yards() {
    const r = this.rng.fork('patios'), S = this.site; for (let x = 1350; x < WORLD.maxX - 60; x += 21) for (let z = 660; z < WORLD.maxZ - 60; z += 17) {
      if (districtAt(x, z).id !== 'porto' || S.road(x, z) < 4 || hash2(Math.floor(x / 90), Math.floor(z / 90), 8) < .3 || r.chance(.45)) continue; const n = this.world.network.nearest(x, z, Infinity, 90), yaw = (n ? Math.atan2(n.x - x, n.z - z) : 0) + (hash2(Math.floor(x / 130), Math.floor(z / 130), 9) < .5 ? Math.PI / 2 : 0), nx = r.int(1, 3), nz = r.int(3, 7), w = nx * (BOX_L + .9), d = nz * (BOX_W + .14);
      if (seaDist(x, z) > -18 || S.taken(x, z, yaw, w, d, 4) || !S.rect(x, z, yaw, w, d, 1.2)) continue; const max = r.weighted([2, 3, 4, 5], [3, 4, 3, 1]); this.add('containers', x, z, yaw, w, d, max * 2.6, { nx, nz, max, slope: 3, wall: WALL.CONTAINER });
    }
  }

  // ---------- malhas ----------
  /** Cobre o chão urbano com piso fosco, copiando a malha do terreno 4 cm acima (mesmos triângulos, sem flutuar). */
  _paving(renderer) {
    const T = this.world.terrain, C = 400, src = new MeshBuilder(16384, 65536), out = new MeshBuilder(16384, 65536), A = Object.create(T), mark = { tex: TEX.white, m: 1, col: [255, 255, 255] }; let n = 0;
    A.ground = (x, z) => this.pave(x, z) ? mark : null;
    for (let cx = WORLD.minX; cx < WORLD.maxX; cx += C) for (let cz = WORLD.minZ; cz < WORLD.maxZ; cz += C) {
      let any = false; for (let i = 0; i <= 8 && !any; i++) for (let j = 0; j <= 8; j++) if (this.pave(cx + i * 50, cz + j * 50)) { any = true; break; } if (!any) continue;
      T.mesh.call(A, src.reset(), cx, cz); out.reset(); const ids = new Map();
      const V = (v, layer) => { const k = v * 256 + layer; let q = ids.get(k); if (q !== undefined) return q; const f = v * 8, b = v * WORLD_STRIDE; out.mat(layer, KIND.TERRAIN, [255, 0, 0]); q = out.vert(src.f[f], src.f[f + 1] + .045, src.f[f + 2], src.i8[b + 12] / 127, src.i8[b + 13] / 127, src.i8[b + 14] / 127, src.f[f] / 6, src.f[f + 2] / 6); ids.set(k, q); return q; };
      for (let t = 0; t < src.ni; t += 3) { const a = src.idx[t], b = src.idx[t + 1], c = src.idx[t + 2]; if (src.u8[a * WORLD_STRIDE + 29] !== KIND.ROAD) continue; const x = (src.f[a * 8] + src.f[b * 8] + src.f[c * 8]) / 3, z = (src.f[a * 8 + 2] + src.f[b * 8 + 2] + src.f[c * 8 + 2]) / 3, L = this.pave(x, z) || (districtAt(x, z).id === 'orla' && this.beach(x, z) > 0 ? TEX.sand : TEX.sidewalk); out.tri(V(a, L), V(b, L), V(c, L)); }
      if (!out.empty) { renderer.addStatic(out.build(), { castShadow: false, decal: true, reflect: false, maxDist: 450 }); n += out.ni / 3; }
    }
    for (const q of this.pads) n += this._pad(renderer, q); return n;
  }
  /** Pátio de um ponto do jogo, moldado ao solo real. */
  _pad(renderer, q) {
    const m = new MeshBuilder(128, 512), N = 8, c = Math.cos(q.yaw), s = Math.sin(q.yaw); m.mat(TEX.concrete, KIND.TERRAIN, [255, 0, 0]);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = (i / N - .5) * q.w, v = (j / N - .5) * q.d, x = q.x + u * c + v * s, z = q.z - u * s + v * c; m.vert(x, this.world.groundAt(x, z).y + .06, z, 0, 1, 0, u / 6, v / 6); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; m.tri(a, a + N + 1, a + 1); m.tri(a + 1, a + N + 1, a + N + 2); } renderer.addStatic(m.build(), { castShadow: false, decal: true, reflect: false, maxDist: 350 }); return m.ni / 3;
  }
  /** Camada do piso fosco em (x,z), ou 0 onde vale o terreno natural. */
  pave(x, z) {
    const D = districtAt(x, z).id; if (D === 'orla') { const b = this.beach(x, z), q = this.site.road(x, z); if (b > 0) return seaDist(x, z) > 10 ? 0 : b < 27 ? TEX.sidewalk_wave : TEX.sand; return q < 5 ? TEX.sidewalk : 0; }
    if (D !== 'centro' && D !== 'neon' && D !== 'porto' || !this.world.terrain.ground(x, z)) return 0; const q = hash2(Math.floor(x / 60), Math.floor(z / 60), 3);
    if (D === 'porto') return q < .6 ? TEX.concrete_road : TEX.gravel; if (this.site.road(x, z) < 7) return TEX.sidewalk; return D === 'neon' ? (q < .5 ? TEX.cobble : TEX.concrete) : q < .4 ? TEX.sidewalk : q < .75 ? TEX.cobble : TEX.grass;
  }
  async buildMeshes(renderer, onProgress = () => {}) {
    this.renderer = renderer; const groups = new Map(), p = new Pen(), st = this.stats = { pave: this._paving(renderer), tris: 0, chunks: 0 }; await rest();
    for (const b of this.buildings) { const k = Math.floor(b.x / CHUNK) * 512 + Math.floor(b.z / CHUNK); let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(b); }
    const tiles = new Map(), big = new Map(), add = (m, o) => { st.tris += m.ni / 3; return renderer.addStatic(m.build(), o); };
    for (const [k, g] of groups) { const q = (Math.floor(k / 512) >> 1) * 512 + ((k % 512 + 512) % 512 >> 1); let B = big.get(q); if (!B) big.set(q, B = []); B.push(g); }
    let n = 0; for (const B of big.values()) {
      const L = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, full: [], low: null, far: false }; p.low.reset();
      for (const g of B) {
        p.reset(); for (const b of g) { build(p, b); this._spill(b); const R = Math.hypot(b.w, b.d) / 2; L.x0 = Math.min(L.x0, b.x - R); L.x1 = Math.max(L.x1, b.x + R); L.z0 = Math.min(L.z0, b.z - R); L.z1 = Math.max(L.z1, b.z + R); }
        for (const [m, o] of [[p.far, {}], [p.mid, { maxDist: 330 }], [p.near, { maxDist: 110, reflect: false, castShadow: false }], [p.cut, { maxDist: 260, cutout: true, reflect: false }]]) if (!m.empty) L.full.push(add(m, o));
      }
      if (!p.low.empty) { const w = p.low.build(), k = Math.floor((L.x0 + L.x1) / 3000) * 64 + Math.floor((L.z0 + L.z1) / 3000); st.tris += p.low.ni / 3; L.low = renderer.addStatic(w, { castShadow: false }); L.low.visible = false; this.lods.push(L); let T = tiles.get(k); if (!T) tiles.set(k, T = { list: [], parts: [], mesh: null }); T.list.push(L); T.parts.push(w); }
      st.chunks++; if (++n % 8 === 0) { onProgress(.2 + .8 * n / big.size, 'cidade'); await rest(); }
    }
    for (const T of tiles.values()) { T.mesh = renderer.addStatic(merge(T.parts), { castShadow: false }); T.mesh.visible = false; T.parts = null; } this.tiles = [...tiles.values()]; this.props.buildMeshes(renderer); onProgress(1, 'cidade');
  }
  // luz dos letreiros derramada na calçada, no máximo três por prédio
  _spill(b) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), step = Math.max(1, Math.ceil(b.lit.length / 3)); for (let i = 0; i < b.lit.length; i += step) { const [g, u, v] = b.lit[i]; this.world.lamps.push({ x: b.x + u * c + v * s, y: b.y + 5, z: b.z - u * s + v * c, color: g.map(q => (q / 255) ** 2.2), radius: 9, intensity: .55, halo: false }); }
  }
  // troca casca detalhada por volumes simples além de LOD_FAR (com folga para não piscar); ladrilho de 1,5 km todo distante vira uma malha só
  _lod(camera) {
    const [x, , z] = camera.pos; for (const L of this.lods) { const dx = Math.max(L.x0 - x, x - L.x1, 0), dz = Math.max(L.z0 - z, z - L.z1, 0), d = Math.hypot(dx, dz), far = d > (L.far ? LOD_FAR - 30 : LOD_FAR); if (far === L.far) continue; L.far = far; for (const o of L.full) o.visible = !far; }
    for (const T of this.tiles || []) { const all = T.list.every(L => L.far); T.mesh.visible = all; for (const L of T.list) L.low.visible = L.far && !all; }
  }
  update(dt, time, camera) { if (camera) this._lod(camera); this.props.update(dt, camera); }
  hitProp(prop, vehicle) { return this.props.hit(prop, vehicle); }
}
