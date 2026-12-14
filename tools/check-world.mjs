// Confere o chão de Porto Rubro: compara World.groundAt com a malha desenhada (raio vertical nos triângulos de terreno e pistas).
// node tools/check-world.mjs [--ver 8]   → código 1 se houver falha. Falhas: desnível > 3 cm, buraco, terreno acima da pista, colisor cruzando via aberta.
import { World } from '../src/world/world.js';
import { Blocks, meshSurface, meshSurfaceLow } from '../src/world/roads.js';
import { WORLD } from '../src/world/mapdata.js';
import { WORLD_STRIDE } from '../src/core/meshbuilder.js';
import { ColliderSet } from '../src/world/colliders.js';

const argv = process.argv, SHOW = argv.includes('--ver') ? +argv[argv.indexOf('--ver') + 1] : 5, TOL = .03, CELL = 10, now = () => performance.now(), t0 = now();
const w = World.create(), t1 = now(), T = w.terrain, terra = new Blocks(400), via = new Blocks(400), far = new Blocks(800), farVia = new Blocks(800), list = B => { const l = []; B.emit(m => l.push(m)); return l; };
for (let x = WORLD.minX; x < WORLD.maxX; x += 400) for (let z = WORLD.minZ; z < WORLD.maxZ; z += 400) T.mesh(terra.at(x + 1, z + 1), x, z);
for (let x = -3200; x < WORLD.maxX; x += 800) for (let z = -3200; z < WORLD.maxZ; z += 800) T.meshLow(far.at(x + 1, z + 1), x, z, 800);
meshSurface(w.roads, T, via); meshSurfaceLow(w.roads, farVia); const t2 = now();

/** Índice dos triângulos voltados para cima, em células de CELL m. */
class Index {
  constructor(meshes) {
    this.g = new Map(); this.t = []; this.n = 0;
    for (const m of meshes) {
      const f = new Float32Array(m.vertices), s = WORLD_STRIDE / 4, I = m.indices;
      for (let k = 0; k < I.length; k += 3) {
        const a = I[k] * s, b = I[k + 1] * s, c = I[k + 2] * s, ax = f[a], az = f[a + 2], bx = f[b] - ax, bz = f[b + 2] - az, cx = f[c] - ax, cz = f[c + 2] - az, d = bz * cx - bx * cz; if (d < 1e-5) continue;
        const id = this.n++; this.t.push(ax, f[a + 1], az, bx, f[b + 1] - f[a + 1], bz, cx, f[c + 1] - f[a + 1], cz, d);
        const x0 = Math.floor((ax + Math.min(0, bx, cx)) / CELL), x1 = Math.floor((ax + Math.max(0, bx, cx)) / CELL), z0 = Math.floor((az + Math.min(0, bz, cz)) / CELL), z1 = Math.floor((az + Math.max(0, bz, cz)) / CELL);
        for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const q = (i + 4096) * 8192 + j + 4096; let l = this.g.get(q); if (!l) this.g.set(q, l = []); l.push(id * 10); }
      }
    }
  }
  /** Maior altura em (x,z) entre lo e hi, ou -Infinity. */
  top(x, z, hi = 1e9, lo = -1e9) {
    const l = this.g.get((Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096), T = this.t; let best = -Infinity; if (!l) return best;
    for (const i of l) { const px = x - T[i], pz = z - T[i + 2], d = T[i + 9], u = (pz * T[i + 6] - px * T[i + 8]) / d, v = (px * T[i + 5] - pz * T[i + 3]) / -d * -1, e = -1e-4; if (u < e || v < e || u + v > 1 - e) continue; const y = T[i + 1] + u * T[i + 4] + v * T[i + 7]; if (y <= hi && y >= lo && y > best) best = y; }
    return best;
  }
}
const land = new Index(list(terra)), road = new Index(list(via)), low = new Index(list(far)), lowRoad = new Index(list(farVia)), fails = new Map(); let max = 0, samples = 0;
const fail = (kind, text) => { let l = fails.get(kind); if (!l) fails.set(kind, l = []); l.push(text); }, at = (x, z) => x.toFixed(1) + ' ' + z.toFixed(1), g = {};
/** Um ponto de piso: grade da física × malha, e terreno por baixo. */
function probe(x, z, y, name, tol = TOL, boca = false) {
  samples++; w.groundAt(x, z, y + .6, g); const m = road.top(x, z, y + 1.8); if (m < y - 1.5) { fail('buraco', `${name} (${at(x, z)})`); return; }
  const d = Math.abs(g.y - m); if (d > max) max = d; if (d > tol) fail('desnível', `${name} (${at(x, z)}) física ${g.y.toFixed(3)} malha ${m.toFixed(3)}`);
  const h = land.top(x, z, y + 4.5); if (h > m + .005) fail('terreno na pista', `${name} (${at(x, z)}) +${(h - m).toFixed(2)} m`);
  if (boca) return; const L = low.top(x, z, y + 4.5), f = lowRoad.top(x, z, y + 2, y - 2); if (f > -1e9 && L > f + .05) fail('versão de longe: terreno na pista', `${name} (${at(x, z)}) +${(L - f).toFixed(2)} m`);
}
/** Colisor fixo cruzando o trecho A→B na altura do carro. */
const cross = (ax, az, bx, bz, cx, cz, dx, dz) => { const s = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px); return s(ax, az, bx, bz, cx, cz) * s(ax, az, bx, bz, dx, dz) < 0 && s(cx, cz, dx, dz, ax, az) * s(cx, cz, dx, dz, bx, bz) < 0; }, o2 = [0, 0];
function walk(ax, az, bx, bz, y, name) {
  const mx = (ax + bx) / 2, mz = (az + bz) / 2, r = Math.hypot(bx - ax, bz - az) / 2 + .5;
  w.colliders.query(mx, mz, r, y + .35, y + 1.5, it => { if (it.prop?.breakable) return; if (it.seg ? cross(ax, az, bx, bz, it.x0, it.z0, it.x1, it.z1) : (ColliderSet.closest({ x0: ax, z0: az, x1: bx, z1: bz }, it.x, it.z, o2), Math.hypot(o2[0] - it.x, o2[1] - it.z) < it.r)) fail('colisor na via', `${name} (${at(mx, mz)}) tipo ${it.kind}`); });
}

for (const e of w.network.edges) {
  const name = e.way + '#' + e.idx, lat = [-e.half + .12, -e.half * .66, -e.half * .33, 0, e.half * .33, e.half * .66, e.half - .12], side = e.walk > .5 ? [-e.half - e.walk * .5, e.half + e.walk * .5] : [];
  const s0 = e.st[0], s1 = e.st[e.st.length - 1]; // do recorte da junção em diante vale o polígono dela
  for (let i = 0; i < e.n; i++) { if (e.s[i] < s0 || e.s[i] > s1) continue; const X = l => e.x[i] - e.tz[i] * l, Z = l => e.z[i] + e.tx[i] * l; for (const l of lat) probe(X(l), Z(l), e.y[i], name + ' s' + (e.s[i] | 0) + '/' + (e.len | 0) + ' l' + l.toFixed(1), TOL, e.tunnel[i] || e.tunnel[Math.min(e.n - 1, i + 5)] || e.tunnel[Math.max(0, i - 5)]); if (e.s[i] > 70 && e.s[i] < e.len - 70 && !e.tunnel[i]) for (const l of side) probe(X(l), Z(l), e.y[i] + .1, name + ' calçada', .05); }
  for (const l of [-e.half + 1.1, -e.half * .5, 0, e.half * .5, e.half - 1.1]) for (let i = 1; i < e.n; i++) if (e.s[i - 1] >= s0 && e.s[i] <= s1) walk(e.x[i - 1] - e.tz[i - 1] * l, e.z[i - 1] + e.tx[i - 1] * l, e.x[i] - e.tz[i] * l, e.z[i] + e.tx[i] * l, (e.y[i] + e.y[i - 1]) / 2, name + ' s' + (e.s[i] | 0) + '/' + (e.len | 0) + ' l' + l.toFixed(1));
}
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
const rim = (P, x, z) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { ColliderSet.closest({ x0: P[i].x, z0: P[i].z, x1: P[j].x, z1: P[j].z }, x, z, o2); d = Math.min(d, Math.hypot(o2[0] - x, o2[1] - z)); } return d; };
for (const J of w.roads.junctions) {
  const P = J.pts; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y = 0; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); y += p.y / P.length; }
  for (let x = x0 + .37; x < x1; x += 1.3) for (let z = z0 + .41; z < z1; z += 1.3) if (inside(P, x, z) && rim(P, x, z) > .06) { let s = 0, k = 0; for (const p of P) { const q = 1 / ((p.x - x) ** 2 + (p.z - z) ** 2 + .1) ** 2; s += q; k += q * p.y; } probe(x, z, k / s, 'junção'); }
}
// travessia de cada junção, de um braço a outro, por dentro do cruzamento
for (const arms of w.roads.arms) for (let i = 0; i < arms.length; i++) for (let j = i + 1; j < arms.length; j++) {
  const end = a => { const e = a.e, s = a.from ? a.cut : e.len - a.cut; let k = 0; while (k < e.n - 1 && e.s[k] < s) k++; const d = a.from ? -1 : 1; return [e.x[k], e.z[k], e.tx[k] * d, e.tz[k] * d, e.y[k]]; }, A = end(arms[i]), B = end(arms[j]), D = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2.6; if (A[2] * B[2] + A[3] * B[3] > .3) continue; // curva fechada demais: ninguém faz
  let px = A[0], pz = A[1]; for (let q = 1; q <= 12; q++) { const t = q / 12, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t, x = a * A[0] + b * (A[0] + A[2] * D) + c * (B[0] + B[2] * D) + d * B[0], z = a * A[1] + b * (A[1] + A[3] * D) + c * (B[1] + B[3] * D) + d * B[1]; walk(px, pz, x, z, A[4] + (B[4] - A[4]) * t, 'junção ' + arms[i].e.way + ' → ' + arms[j].e.way); px = x; pz = z; }
}
// mapa inteiro: nenhum furo no relevo e groundAt igual ao que se vê
const R = { n: 0, holes: 0 }; for (let x = WORLD.minX + 20; x < WORLD.maxX - 20; x += 23.7) for (let z = WORLD.minZ + 20; z < WORLD.maxZ - 20; z += 23.3) { R.n++; const h = land.top(x, z), m = Math.max(h, road.top(x, z)), y = w.groundAt(x, z, m + .5, g).y; if (m === -Infinity) fail('furo no mapa', at(x, z)); else if (Math.abs(m - y) > .06 && m > WORLD.seaLevel - .9) fail('relevo ≠ física', `(${at(x, z)}) física ${y.toFixed(2)} malha ${m.toFixed(2)}`); }

console.log(`mundo ${(t1 - t0) | 0} ms, malhas ${(t2 - t1) | 0} ms | triângulos: terreno ${land.n}, pistas ${road.n}, de longe ${low.n + lowRoad.n} | ${samples} pontos nas vias, ${R.n} no mapa | maior desnível ${(max * 100).toFixed(1)} cm`);
for (const [k, l] of fails) { console.log(`✗ ${k}: ${l.length}`); for (const s of l.slice(0, SHOW)) console.log('   ' + s); }
console.log(fails.size ? '' : 'tudo certo'); process.exit(fails.size ? 1 : 0);
