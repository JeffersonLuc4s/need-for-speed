// Prédios comuns de cada bairro. Cada gerador recebe o Pen (posicionado no lote) e a ficha `b` criada por city.js.
// Referencial do lote: x ao longo da fachada, frente = +z (a rua fica em z = +d/2), y = 0 no piso térreo.
import { MeshBuilder, KIND } from '../core/meshbuilder.js';
import { RNG } from '../core/rng.js';
import { TEX, TEX_M } from './texnames.js';
import { SIGNS, SHOP_SIGNS, NEON_SIGNS, ICON_SIGNS, VERT_SIGNS, BILLBOARDS, MURALS } from './signs.js';

export const FLOOR = 3.5, WHITE = [255, 255, 255], SHOP_H = 4.2;
export const DARK = [64, 64, 70], STEEL = [150, 154, 160];
/** Lados de um retângulo: [x0, z0, x1, z1, bit], com bit = 1 frente, 2 direita, 4 fundos, 8 esquerda (o mesmo de b.sides). */
export const ring = (w, d, x = 0, z = 0) => { const a = w / 2, b = d / 2; return [[x - a, z + b, x + a, z + b, 1], [x + a, z + b, x + a, z - b, 2], [x + a, z - b, x - a, z - b, 4], [x - a, z - b, x - a, z + b, 8]]; };

/**
 * Escreve geometria em coordenadas locais do lote. Malhas por alcance: low (volumes nus, só de longe, no lugar das outras), far (casca),
 * mid (letreiros, varandas, muros), near (miudezas) e cut (recortes). block(), roof(), gable() e hip() em far já deixam a versão low.
 */
export class Pen {
  constructor() { this.low = new MeshBuilder(16384, 32768); this.far = new MeshBuilder(65536, 131072); this.mid = new MeshBuilder(65536, 131072); this.near = new MeshBuilder(32768, 65536); this.cut = new MeshBuilder(4096, 8192); this.at(0, 0, 0, 0); }
  reset() { this.far.reset(); this.mid.reset(); this.near.reset(); this.cut.reset(); }
  at(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); return this; }
  wx(x, z) { return this.x + x * this.c + z * this.s; }
  wz(x, z) { return this.z - x * this.s + z * this.c; }
  /** Parede vertical de (x0,z0) a (x1,z1); de frente para ela, x0 fica à esquerda. ao0/ao1: base e topo. */
  wall(m, x0, z0, x1, z1, y0, y1, u0, v0, u1, v1, ao0 = 255, ao1 = 255) {
    const ax = this.wx(x0, z0), az = this.wz(x0, z0), bx = this.wx(x1, z1), bz = this.wz(x1, z1), l = Math.hypot(bx - ax, bz - az) || 1, nx = (az - bz) / l, nz = (bx - ax) / l, Y = this.y, keep = m.ao;
    m.ao = ao0; const i = m.vert(ax, Y + y0, az, nx, 0, nz, u0, v0); m.vert(bx, Y + y0, bz, nx, 0, nz, u1, v0); m.ao = ao1; m.vert(bx, Y + y1, bz, nx, 0, nz, u1, v1); m.vert(ax, Y + y1, az, nx, 0, nz, u0, v1); m.ao = keep; m.tri(i, i + 1, i + 2); m.tri(i, i + 2, i + 3);
  }
  pt(p) { return [this.wx(p[0], p[2]), this.y + p[1], this.wz(p[0], p[2])]; }
  /** Quad livre (pontos locais, anti-horário visto de fora). */
  quad(m, a, b, c, d, uv) { m.quad(this.pt(a), this.pt(b), this.pt(c), this.pt(d), uv); }
  tri(m, a, b, c, uv = [0, 0, 1, 0, .5, 1]) {
    const p = this.pt(a), q = this.pt(b), r = this.pt(c), ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = m.vert(p[0], p[1], p[2], nx, ny, nz, uv[0], uv[1]); m.vert(q[0], q[1], q[2], nx, ny, nz, uv[2], uv[3]); m.vert(r[0], r[1], r[2], nx, ny, nz, uv[4], uv[5]); m.tri(i, i + 1, i + 2);
  }
  flat(m, x, z, w, d, y, M = 8) { const a = w / 2, b = d / 2; this.quad(m, [x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], [0, 0, w / M, d / M]); }
  box(m, x, y, z, sx, sy, sz, M = 0, faces = 'nsewt', turn = 0) { m.box(this.wx(x, z), this.y + y, this.wz(x, z), sx, sy, sz, this.yaw + turn, M, faces); }
  cyl(m, x, y, z, r0, r1, h, seg = 8, uv = [1, 1], cap = true) { m.cyl(this.wx(x, z), this.y + y, this.wz(x, z), r0, r1, h, seg, uv, cap); }
  /** Barra fina entre dois pontos locais (treliça, estai, perna de guindaste). t = espessura. */
  bar(m, a, b, t, M = 4) {
    const p = this.pt(a), q = this.pt(b), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1, h = t / 2; let ux = d[2] / l, uz = -d[0] / l; const f = Math.hypot(ux, uz); if (f < .01) { ux = this.c; uz = -this.s; } else { ux /= f; uz /= f; }
    const vx = -d[1] * uz / l, vy = (d[0] * uz - d[2] * ux) / l, vz = d[1] * ux / l, C = (o, s, t2) => [o[0] + (ux * s + vx * t2) * h, o[1] + vy * t2 * h, o[2] + (uz * s + vz * t2) * h], K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [s0, t0] = K[i], [s1, t1] = K[(i + 1) % 4]; m.quad(C(p, s1, t1), C(p, s0, t0), C(q, s0, t0), C(q, s1, t1), [0, 0, t / M, l / M]); }
  }
  /** Telhado de duas águas com cumeeira ao longo de x (axis 0) ou z (axis 1); oitões na cor da parede. */
  gable(m, x, z, w, d, y, h, over, roofTex, tint, wallTex, wallTint, axis = 0) {
    if (m === this.far) this.gable(this.low, x, z, w, d, y, h, over, roofTex, tint, wallTex, wallTint, axis);
    const M = TEX_M[roofTex] || 4, L = axis ? d : w, S = axis ? w : d, P = (u, yy, v) => axis ? [x + v, yy, z - u] : [x + u, yy, z + v], a = L / 2 + over, b = S / 2 + over, e = y - over * h / (S / 2), sl = Math.hypot(b, y + h - e);
    m.mat(TEX[roofTex], KIND.STD, tint); for (const s of [1, -1]) this.quad(m, P(-a * s, e, b * s), P(a * s, e, b * s), P(a * s, y + h, 0), P(-a * s, y + h, 0), [0, 0, 2 * a / M, sl / M]);
    m.mat(TEX[wallTex], KIND.STD, wallTint); for (const s of [1, -1]) this.tri(m, P(L / 2 * s, y, S / 2 * s), P(L / 2 * s, y, -S / 2 * s), P(L / 2 * s, y + h, 0), [0, 0, S / 6, 0, S / 12, h / 6]);
    if (m === this.low) return; m.mat(TEX[roofTex], KIND.STD, tint.map(v => v * .45)); m.ao = 110; for (const s of [1, -1]) this.quad(m, P(a * s, e - .02, b * s), P(-a * s, e - .02, b * s), P(-a * s, e + .02 + over * h / (S / 2), S / 2 * s), P(a * s, e + .02 + over * h / (S / 2), S / 2 * s), [0, 0, 2 * a / M, .2]); m.ao = 255;
  }
  hip(m, x, z, w, d, y, h, over, roofTex, tint) {
    if (m === this.far) this.hip(this.low, x, z, w, d, y, h, over, roofTex, tint);
    const M = TEX_M[roofTex] || 4, a = w / 2 + over, b = d / 2 + over, r = Math.max(0, a - b), q = Math.max(0, b - a), T = [[x - r, y + h, z + q], [x + r, y + h, z + q], [x + r, y + h, z - q], [x - r, y + h, z - q]], B = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]]; m.mat(TEX[roofTex], KIND.STD, tint);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, l = i & 1 ? 2 * b : 2 * a; if (Math.hypot(T[i][0] - T[j][0], T[i][2] - T[j][2]) < .01) this.tri(m, B[i], B[j], T[i], [0, 0, l / M, 0, l / 2 / M, h * 1.4 / M]); else this.quad(m, B[i], B[j], T[j], T[i], [0, 0, l / M, h * 1.4 / M]); }
  }
  /** Anúncio virado para +z local (ou girado por `turn`); (x,y,z) = centro da base, w = largura. glow 0: pintura sem luz própria. */
  sign(m, id, x, y, z, w, glow = 80, turn = 0, seed = 0) {
    if (m === this.far && !(this.copying && w >= 8.6)) { m = this.mid; if (w >= 8.6 && y > 22) this.sign(this.low, id, x, y, z, w, glow, turn); }
    const s = SIGNS[id], h = w / s.ratio; glow *= s.gain; const c = Math.cos(turn) * w / 2, q = -Math.sin(turn) * w / 2; m.mat(s.layer, glow ? KIND.EMISSIVE : KIND.STD, WHITE, glow); m.seed = seed; this.wall(m, x - c, z - q, x + c, z + q, y, y + h, s.uv[0], s.uv[1], s.uv[2], s.uv[3]); m.seed = 0; return h;
  }
  /** Caixa de letreiro com moldura. */
  signBox(m, id, x, y, z, w, depth = .25, glow = 80, turn = 0, seed = 0) { const h = w / SIGNS[id].ratio, o = depth / 2 + .02, q = m === this.far ? this.mid : m; q.mat(TEX.metal, KIND.STD, DARK); this.box(q, x, y - .08, z, w + .16, h + .16, depth, 4, 'nsewtb', turn); this.sign(m, id, x + Math.sin(turn) * o, y, z + Math.cos(turn) * o, w, glow, turn, seed); return h; }
  /** Tubo ou fita de luz. */
  strip(m, x, y, z, sx, sy, sz, color, glow = 120) { m.mat(TEX.light, KIND.EMISSIVE, color, glow); this.box(m, x, y, z, sx, sy, sz, 0, 'nsewt'); if (m === this.far && y > 50) { this.low.mat(TEX.light, KIND.EMISSIVE, color, glow); this.box(this.low, x, y, z, sx, sy, sz, 0, sx > sz ? 'ns' : 'ew'); } }
}

// ---------- peças comuns ----------
/** Volume de fachada: células de 3 m por lado, sem cortar janela. blank: lados sem janela (empena). M/H: metros por unidade de uv. */
export function block(p, m, b, w, d, y0, y1, layer, tint, o = {}) {
  if (m === p.far) block(p, p.low, b, w, d, y0, y1, layer, tint, o);
  const { x = 0, z = 0, blank = 0, ao = 235, M = 12, H = 14, shift = b.seed & 3, v0 = 0 } = o;
  for (const [x0, z0, x1, z1, bit] of ring(w, d, x, z)) {
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (blank & bit) { m.mat(TEX.plaster, KIND.STD, o.blankTint || tint); p.wall(m, x0, z0, x1, z1, y0, y1, 0, y0 / 6, l / 6, y1 / 6, ao, 255); continue; }
    const n = Math.max(1, Math.round(l / 3)) * 3 / M; m.mat(TEX[layer], KIND.FACADE, tint); m.seed = b.seed % 240; p.wall(m, x0, z0, x1, z1, y0, y1, shift / 4, v0, shift / 4 + n, v0 + (y1 - y0) / H, ao, 255); m.seed = 0;
  }
}
export function band(p, m, w, d, y0, y1, color, o = {}) { const { x = 0, z = 0, layer = 'plaster', faces = 'nsew', M = 6 } = o; m.mat(TEX[layer], KIND.STD, color); p.box(m, x, y0, z, w, y1 - y0, d, M, faces); }
/** Platibanda e laje. */
export function roof(p, m, w, d, y, color, o = {}) { const { x = 0, z = 0, h = .9 } = o; if (m === p.far) { p.low.mat(TEX.roof_flat, KIND.STD, [205, 200, 195]); p.flat(p.low, x, z, w, d, y); } band(p, m, w, d, y, y + h, color, o); m.mat(TEX.roof_flat, KIND.STD, [205, 200, 195]); p.flat(m, x, z, w, d, y + Math.min(.35, h * .4)); }
/** Embasamento: desce do piso até abaixo do terreno. */
export function skirt(p, m, b, w = b.w, d = b.d) { const lo = b.lo - b.y; m.mat(TEX.concrete, KIND.STD, [196, 190, 182]); for (const [x0, z0, x1, z1] of ring(w, d)) { const l = Math.hypot(x1 - x0, z1 - z0); p.wall(m, x0, z0, x1, z1, lo, 0, 0, lo / 6, l / 6, 0, 120, 190); } }
export function clutter(p, r, w, d, y, big) {
  const m = p.near; m.mat(TEX.metal, KIND.STD, STEEL); for (let k = 0, n = r.int(1, 3); k < n; k++) p.box(m, r.range(-.32, .32) * w, y, r.range(-.32, .32) * d, r.range(1.2, 2.6), r.range(.8, 1.5), r.range(1.2, 2), 4);
  if (big) { p.far.mat(TEX.plaster, KIND.STD, [190, 184, 174]); p.box(p.far, r.range(-.2, .2) * w, y, -.22 * d, Math.min(5, w * .4), r.range(2.4, 3.6), Math.min(4.5, d * .3), 6); }
}
export function waterTank(p, m, x, y, z, s = 1, color = [70, 120, 190]) { m.mat(TEX.plaster, KIND.STD, [150, 146, 140]); p.box(m, x, y, z, 1.5 * s, .7 * s, 1.5 * s, 6, 'nsew'); m.mat(TEX.plaster, KIND.STD, color); p.cyl(m, x, y + .7 * s, z, .62 * s, .85 * s, 1.1 * s, 7); }
export function blinker(p, m, x, y, z, seed = 0, s = .7) { m.mat(TEX.light, KIND.BLINK, [255, 40, 30], 255); m.seed = seed & 127; p.box(m, x, y, z, s, s, s, 0, 'nsewtb'); m.seed = 0; }
export function antenna(p, x, y, z, h, seed = 0) { const m = p.far; m.mat(TEX.metal, KIND.STD, [190, 70, 60]); p.box(m, x, y, z, .45, h * .6, .45, 4, 'nsew'); p.box(m, x, y + h * .6, z, .2, h * .4, .2, 4, 'nsew'); blinker(p, m, x, y + h, z, seed); }
/** Outdoor: painel, moldura e pernas. */
export function billboard(p, m, id, x, y, z, w, legs, turn = 0, back = true) {
  if (m === p.far) m = p.mid;
  const h = w / 2, t = Math.cos(turn), s = -Math.sin(turn), sn = Math.sin(turn) * .2, cs = Math.cos(turn) * .2; m.mat(TEX.metal, KIND.STD, DARK);
  for (const k of [-.36, .36]) p.box(m, x + k * w * t, y, z + k * w * s, .3, legs + .4, .3, 4, 'nsew', turn); p.box(m, x, y + legs - .2, z, w + .5, h + .4, .35, 4, 'nsewtb', turn);
  p.sign(m, id, x + sn, y + legs, z + cs, w, 46, turn); if (back) p.sign(m, id, x - sn, y + legs, z - cs, w, 46, turn + Math.PI);
}
export const GLOWS = [[255, 60, 170], [60, 220, 255], [255, 70, 60], [140, 90, 255], [90, 255, 150], [255, 180, 50]];
const SHOPS = ['shop_a', 'shop_b', 'shop_c'], TURN = { 1: 0, 2: Math.PI / 2, 4: Math.PI, 8: -Math.PI / 2 };
/** Térreo comercial nos lados com rua: vitrines, faixa com letreiros e marquise. Luz derramada na calçada vai para b.lit. */
export function shopfront(p, b, r, w, d, night = false) {
  const m = p.far, f = p.near, q = p.mid, layer = r.pick(SHOPS), list = night ? [...NEON_SIGNS, ...NEON_SIGNS, ...SHOP_SIGNS.slice(0, 13)] : SHOP_SIGNS, trim = r.pick([[70, 74, 84], [120, 40, 36], [50, 84, 72], [168, 150, 120], [44, 52, 92]]);
  for (const [x0, z0, x1, z1, bit] of ring(w, d)) {
    const l = Math.hypot(x1 - x0, z1 - z0); if (!(b.sides & bit)) { m.mat(TEX.plaster, KIND.STD, [150, 146, 142]); p.wall(m, x0, z0, x1, z1, 0, SHOP_H, 0, 0, l / 6, .7, 130, 220); p.low.mat(TEX.plaster, KIND.STD, [150, 146, 142]); p.wall(p.low, x0, z0, x1, z1, 0, SHOP_H, 0, 0, l / 6, .7); continue; }
    const n = Math.max(1, Math.round(l / 3)) / 4, u = r.int(0, 3) / 4; m.mat(TEX[layer], KIND.FACADE, WHITE, 26); m.seed = b.seed % 240; p.wall(m, x0, z0, x1, z1, 0, SHOP_H, u, 0, u + n, 1, 190, 235); m.seed = 0; p.low.mat(TEX[layer], KIND.FACADE, WHITE, 26); p.low.seed = b.seed % 240; p.wall(p.low, x0, z0, x1, z1, 0, SHOP_H, u, 0, u + n, 1); p.low.seed = 0;
    const turn = TURN[bit], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ox = Math.sin(turn), oz = Math.cos(turn);
    q.mat(TEX.metal, KIND.STD, trim); p.box(q, cx + ox * .34, SHOP_H - .16, cz + oz * .34, l, .22, .7, 4, 'nsewtb', turn); if (night || b.seed & 1) { f.mat(TEX.light, KIND.EMISSIVE, night ? r.pick(GLOWS) : [255, 214, 150], night ? 150 : 70); p.box(f, cx + ox * .71, SHOP_H - .12, cz + oz * .71, l * .98, .1, .06, 0, 'nsewtb', turn); }
    const k = Math.max(1, Math.floor(l / 9)), step = l / k, sw = Math.min(step * .86, 8.5);
    for (let i = 0; i < k; i++) { if (k > 1 && r.chance(.12)) continue; const t = -l / 2 + step * (i + .5), id = r.pick(list); p.signBox(m, id, cx + oz * t + ox * .16, SHOP_H + .22, cz - ox * t + oz * .16, sw, .24, night ? 105 : 62, turn, r.chance(.04) ? 251 : 0); b.lit.push([SIGNS[id].glow, cx + oz * t + ox * 2.6, cz - ox * t + oz * 2.6]); }
  }
}

// ---------- Centro ----------
const GLASS = ['fac_glass_blue', 'fac_glass_dark', 'fac_glass_gold', 'fac_office', 'fac_office2'];
const TIERS = { 0: [[.62, .78], [.86, .86], [1, .8]], 1: [[1, 1]], 2: [[.8, 1], [1, .8]], 3: [[.8, 1], [1, .8]], 4: [[.45, .84], [.7, .84], [.88, .82], [1, .78]] };
function octagon(p, m, b, w, d, y0, y1, layer, tint, stone) {
  const a = w / 2, c = d / 2, e = Math.min(a, c) * .42, P = [[-a + e, c], [a - e, c], [a, c - e], [a, -c + e], [a - e, -c], [-a + e, -c], [-a, -c + e], [-a, c - e]];
  for (let i = 0; i < 8; i++) { const q = P[i], s = P[(i + 1) % 8], n = Math.max(1, Math.round(Math.hypot(s[0] - q[0], s[1] - q[1]) / 3)) / 4; m.mat(TEX[layer], KIND.FACADE, tint); m.seed = b.seed % 240; p.wall(m, q[0], q[1], s[0], s[1], y0, y1, i, 0, i + n, (y1 - y0) / 14); m.seed = 0; p.low.mat(TEX[layer], KIND.FACADE, tint); p.low.seed = b.seed % 240; p.wall(p.low, q[0], q[1], s[0], s[1], y0, y1, i, 0, i + n, (y1 - y0) / 14); p.low.seed = 0; m.mat(TEX.plaster, KIND.STD, stone); p.wall(m, q[0], q[1], s[0], s[1], y1, y1 + .9, 0, 0, n * 2, .15); }
  m.mat(TEX.roof_flat, KIND.STD, [190, 186, 182]); p.flat(m, 0, 0, w, d - 2 * e, y1 + .3); p.flat(m, 0, 0, w - 2 * e, d, y1 + .32);
}
function tower(p, b, r) {
  const m = p.far, { w, d } = b, n = Math.round(b.h / FLOOR), layer = b.layer || r.weighted(GLASS, [4, 3, 2, 2, 3]), g = r.int(205, 255), tint = b.tint || [g, g - r.int(0, 12), g - r.int(0, 20)], stone = r.pick([[176, 170, 160], [120, 122, 128], [150, 132, 116], [92, 94, 102]]), style = b.style ?? r.int(0, 4), py = SHOP_H + 2 * FLOOR;
  const glow = b.glow || r.pick([[255, 196, 120], [120, 200, 255], [255, 90, 70], [190, 140, 255], [130, 255, 210], [255, 240, 210]]);
  skirt(p, m, b); shopfront(p, b, r, w, d); block(p, m, b, w, d, SHOP_H, py, 'fac_office', stone); roof(p, m, w, d, py, stone);
  let y = py, sw = w - 3, sd = d - 3;
  for (const [k, shrink] of TIERS[style]) {
    const y1 = SHOP_H + Math.max(4, Math.round(n * k)) * FLOOR; if (y1 <= y) continue;
    if (style === 2) { block(p, m, b, sw, sd * .62, y, y1, layer, tint); block(p, m, b, sw * .62, sd, y, y1 + FLOOR, layer, tint); roof(p, m, sw, sd * .62, y1, stone); roof(p, m, sw * .62, sd, y1 + FLOOR, stone); }
    else if (style === 3) octagon(p, m, b, sw, sd, y, y1, layer, tint, stone);
    else { block(p, m, b, sw, sd, y, y1, layer, tint); roof(p, m, sw, sd, y1, stone); if (style !== 1 || b.seed & 2) { m.mat(TEX.plaster, KIND.STD, stone); for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(m, sx * sw / 2, y, sz * sd / 2, .9, y1 - y + 1.4, .9, 6); } }
    y = y1; if (k < 1) { sw *= shrink; sd *= shrink; }
  }
  if (style === 2) { y += FLOOR; sw *= .62; }
  if (b.h > 55 && style !== 3) { for (const k of [-1, 1]) { p.strip(m, 0, y + .95, k * sd / 2, sw, .35, .2, glow, 90); p.strip(m, k * sw / 2, y + .95, 0, .2, .35, sd, glow, 90); } }
  const mh = r.range(3, 6); m.mat(TEX.metal, KIND.STD, STEEL); p.box(m, 0, y, 0, sw * .5, mh, sd * .5, 4); clutter(p, r, sw, sd, y, false);
  if (b.h > 60) { if (r.chance(.6)) antenna(p, sw * .12, y + mh, 0, r.range(9, 24), b.seed); else { const id = r.pick(['radio', 'otica', 'moveis', 'celular', 'boi', 'disco']); for (const k of [0, Math.PI]) p.signBox(m, id, 0, y + mh + .3, 0, Math.min(sw * .9, 18), .5, 90, k); } }
}
function empena(p, b, r, y, blank) { // painel pintado na parede lateral cega
  if (!blank || y < 12 || !r.chance(.45)) return; const s = r.chance(.5) ? 1 : -1, id = r.chance(.55) ? r.pick(MURALS) : r.pick(BILLBOARDS), w = Math.min(b.d * .84, (y - 6) * 1.9); p.sign(p.far, id, s * (b.w / 2 + .05), y - w / 2 - 1.2, 0, w, 0, s * Math.PI / 2);
}
function rooftopAd(p, b, r, y, chance) { if (y < 48 && b.w >= 11 && r.chance(chance)) billboard(p, p.far, r.pick(BILLBOARDS), 0, y + .3, b.d / 2 - 1.4, Math.min(14, b.w - 1.5), 2.2); }
function office(p, b, r) {
  const m = p.far, { w, d } = b, n = Math.max(2, Math.round((b.h - SHOP_H) / FLOOR)), y = SHOP_H + n * FLOOR, layer = r.pick(['fac_office', 'fac_office2', 'fac_residential', 'fac_residential2', 'fac_balcony']), tint = r.pick([[255, 250, 240], [226, 214, 196], [214, 224, 232], [236, 214, 186], [206, 200, 196]]), stone = tint.map(v => v * .78), blank = ~b.sides & (r.chance(.65) ? 10 : 0);
  skirt(p, m, b); shopfront(p, b, r, w, d); block(p, m, b, w, d, SHOP_H, y, layer, tint, { blank }); roof(p, m, w, d, y, stone, { h: 1.1 }); p.mid.mat(TEX.plaster, KIND.STD, stone); p.box(p.mid, 0, y - .25, d / 2 + .12, w, .5, .5, 6, 'sewtb'); empena(p, b, r, y, blank); clutter(p, r, w, d, y + .35, true);
  if (r.chance(.5)) waterTank(p, p.near, r.range(-.3, .3) * w, y + .35, -.3 * d, 1.5, [150, 160, 170]); if (b.h > 24 && r.chance(.3)) antenna(p, w * .3, y, -d * .3, r.range(5, 9), b.seed); rooftopAd(p, b, r, y, .22);
}
function old(p, b, r) {
  const m = p.far, { w, d } = b, n = Math.max(1, Math.round((b.h - SHOP_H) / FLOOR)), y = SHOP_H + n * FLOOR, tint = r.pick([[255, 236, 200], [238, 206, 170], [214, 226, 206], [240, 214, 206], [206, 218, 230], [250, 244, 226]]), trim = [236, 226, 204], over = b.sides & 10 ? .7 : 0;
  skirt(p, m, b); shopfront(p, b, r, w, d); block(p, m, b, w, d, SHOP_H, y, 'fac_old', tint, { blank: ~b.sides & 10 }); const q = p.mid; q.mat(TEX.plaster, KIND.STD, trim); p.box(q, 0, y - .1, 0, w + over, .45, d + .9, 6, 'nsewtb');
  if (r.chance(.45)) p.hip(m, 0, 0, w, d, y + .35, 2.6, .2, 'roof_tile', [232, 214, 206]);
  else { roof(p, m, w, d, y + .3, trim, { h: 1.2 }); p.quad(m, [-w * .22, y + 1.5, d / 2 + .05], [w * .22, y + 1.5, d / 2 + .05], [w * .13, y + 2.9, d / 2 + .05], [-w * .13, y + 2.9, d / 2 + .05]); q.mat(TEX.plaster, KIND.STD, trim); for (const k of [-.47, -.16, .16, .47]) p.box(q, k * w, y + 1.4, d / 2 - .25, .5, .9, .5, 6); }
  q.mat(TEX.plaster, KIND.STD, trim); for (let k = 0, c = Math.max(2, Math.round(w / 6)); k <= c; k++) p.box(q, -w / 2 + .3 + (w - .6) * k / c, SHOP_H + 2.6, d / 2 + .06, .55, y - SHOP_H - 2.6, .3, 6, 'sew');
}

// ---------- Bairro Néon ----------
function neon(p, b, r) {
  const m = p.far, { w, d } = b, n = Math.max(2, Math.round((b.h - SHOP_H) / FLOOR)), y = SHOP_H + n * FLOOR, layer = r.weighted(['fac_neon', 'fac_residential2', 'fac_old', 'fac_glass_dark', 'fac_office2'], [6, 3, 1, 2, 1]), tint = r.pick([[255, 236, 250], [226, 210, 255], [255, 220, 206], [206, 226, 255], [230, 255, 240], [255, 255, 255]]), blank = ~b.sides & 10, glow = r.pick(GLOWS);
  skirt(p, m, b); shopfront(p, b, r, w, d, true); block(p, m, b, w, d, SHOP_H, y, layer, tint, { blank, blankTint: [150, 140, 152] }); roof(p, m, w, d, y, [120, 112, 130]); empena(p, b, r, y, blank); clutter(p, r, w, d, y + .35, n > 4);
  for (const [bit, L, D] of [[1, w, d], [2, d, w], [8, d, w]]) {
    if (!(b.sides & bit)) continue; const turn = TURN[bit], ox = Math.sin(turn), oz = Math.cos(turn), X = (t, o) => [t * oz + (D / 2 + o) * ox, -t * ox + (D / 2 + o) * oz], line = (t, y0, o, sx, sy, g) => { const [x, z] = X(t, o); p.mid.mat(TEX.light, KIND.EMISSIVE, glow, g); p.box(p.mid, x, y0, z, sx, sy, .12, 0, 'sewtb', turn); };
    for (const k of r.shuffle([-.46, .46, 0]).slice(0, bit === 1 ? r.int(1, 2) : 1)) { // verticais em balanço, empilhados
      const [x, z] = X(k * L, .95); for (let yy = SHOP_H + 2.6; yy < y - 4.5; yy += 5.75) { const id = r.pick(VERT_SIGNS), sw = 1.35; p.signBox(m, id, x, yy, z, sw, .28, 120, turn + Math.PI / 2, r.chance(.06) ? 252 : 0); p.sign(m, id, x - oz * .16, yy, z + ox * .16, sw, 120, turn - Math.PI / 2); b.lit.push([SIGNS[id].glow, x, z]); if (r.chance(.45)) break; }
    }
    if (y > 17 && r.chance(.5)) { const id = r.pick([...BILLBOARDS, ...NEON_SIGNS]), q = SIGNS[id].ratio, sw = Math.min(L * .8, q > 3 ? 11 : 9), [x, z] = X(0, .2); p.signBox(m, id, x, r.range(SHOP_H + 3, Math.max(SHOP_H + 3.1, y - sw / q - 1)), z, sw, .3, 110, turn); }
    else if (r.chance(.6)) { const [x, z] = X(r.range(-.25, .25) * L, .12); p.signBox(m, r.pick(ICON_SIGNS), x, SHOP_H + 3.4, z, 2.6, .25, 120, turn); }
    if (r.chance(.55)) { line(0, y + .9, .06, L, .14, 170); if (r.chance(.4)) line(0, SHOP_H + FLOOR * 2 - .1, .06, L, .14, 170); }
    if (r.chance(.4)) for (const s of [-1, 1]) line(s * (L / 2 - .1), SHOP_H + 1.4, .08, .12, y - SHOP_H - 1, 150);
  }
  p.near.mat(TEX.metal, KIND.STD, [180, 180, 176]); for (let k = 0; k < n; k++) if (r.chance(.6)) p.box(p.near, (r.int(0, Math.floor(w / 3) - 1) + .5) * 3 - w / 2 + 1.1, SHOP_H + k * FLOOR + .3, d / 2 + .25, .9, .6, .5, 0, 'sewtb');
  if (r.chance(.3)) waterTank(p, m, w * .25, y + .35, -d * .2, 1.8, [120, 92, 70]); if (n > 5 && r.chance(.4)) antenna(p, -w * .3, y, -d * .25, r.range(4, 8), b.seed); rooftopAd(p, b, r, y, .35);
}

// ---------- Orla ----------
function seaside(p, b, r) {
  const m = p.far, { w, d } = b, hotel = b.h > 40, n = Math.max(3, Math.round((b.h - SHOP_H) / FLOOR)), y = SHOP_H + n * FLOOR, layer = r.pick(hotel ? ['fac_hotel', 'fac_balcony', 'fac_hotel'] : ['fac_balcony', 'fac_residential', 'fac_hotel']), tint = r.pick([[255, 252, 244], [255, 240, 220], [236, 246, 250], [255, 232, 214], [246, 250, 236]]), trim = r.pick([[250, 246, 236], [120, 176, 190], [222, 150, 110], [240, 236, 226]]), glass = r.chance(.5), rail = glass ? [120, 160, 170] : trim.map(v => v * .92);
  skirt(p, m, b); if (hotel || r.chance(.55)) shopfront(p, b, r, w, d); else block(p, m, b, w, d, 0, SHOP_H, 'fac_residential', tint, { H: 16.8 });
  block(p, m, b, w, d, SHOP_H, y, layer, tint); roof(p, m, w, d, y, trim, { h: 1.1 });
  const q = p.mid, bays = w > 20 && r.chance(.5) ? [[-w * .27, w * .36], [w * .27, w * .36]] : [[0, w * .82]], wave = r.chance(.35) ? .6 : 0;
  for (let k = 0; k < n; k++) for (const [x, bw] of bays) { const yy = SHOP_H + k * FLOOR, out = 1.5 + wave * Math.sin(k * .9); q.mat(TEX.plaster, KIND.STD, trim); p.box(q, x, yy - .12, d / 2 + out / 2, bw, .22, out, 6, 'stb'); q.mat(glass ? TEX.white : TEX.plaster, glass ? KIND.METAL : KIND.STD, rail); p.box(q, x, yy + .1, d / 2 + out / 2, bw, .95, out - .02, 6, 'sew'); }
  band(p, m, w * .45, d * .5, y + .4, y + 3.8, trim, { faces: 'nsewt' }); clutter(p, r, w, d, y + .4, false);
  if (hotel) { if (r.chance(.5)) p.signBox(m, r.pick(['radio', 'sorvete', 'otica', 'celular']), 0, y + 4, d * .1, Math.min(14, w * .7), .4, 90); if (r.chance(.5)) antenna(p, w * .18, y + 3.8, -d * .1, 8, b.seed); } else if (r.chance(.4)) waterTank(p, p.near, -w * .3, y + .4, -d * .25, 1.6, [225, 225, 220]);
}

// ---------- Vila e Morro ----------
const PASTEL = [[255, 238, 206], [250, 206, 170], [206, 228, 240], [214, 236, 204], [252, 226, 150], [244, 200, 200], [255, 252, 244], [226, 210, 236], [190, 214, 200]];
const VIVID = [[255, 196, 92], [240, 120, 96], [110, 190, 220], [140, 206, 130], [250, 226, 120], [232, 140, 180], [244, 236, 220], [170, 150, 220], [226, 150, 90]];
const HOUSE = { M: 6, H: 6 };
function house(p, b, r) {
  const m = p.far, f = p.near, q = p.mid, tint = r.pick(PASTEL), two = r.chance(.42), hw = b.w - r.pick([1, 1, 3]), hd = Math.min(b.d - 5, r.range(8, 11)), z = b.d / 2 - hd / 2 - r.range(2.6, 4), y = two ? 6.15 : 3.15, wall = r.chance(.5) ? 'house_wall' : 'house_wall2', tile = r.pick([[255, 246, 240], [236, 206, 190], [255, 224, 200], [206, 190, 184]]), lo = b.lo - b.y, kind = r.next();
  q.mat(TEX.plaster, KIND.STD, [150, 140, 130]); for (const [x0, z0, x1, z1] of ring(hw, hd, 0, z)) p.wall(q, x0, z0, x1, z1, lo, .15, 0, 0, 2, .4, 130, 190);
  block(p, m, b, hw, hd, .15, y, wall, tint, { ...HOUSE, z, shift: b.seed & 1 ? 0 : 2 });
  if (kind < .5) p.gable(m, 0, z, hw, hd, y, hd * .24, .55, 'roof_tile', tile, 'plaster', tint, 0); else if (kind < .68) p.gable(m, 0, z, hw, hd, y, hw * .24, .5, 'roof_tile', tile, 'plaster', tint, 1); else if (kind < .84) p.hip(m, 0, z, hw, hd, y, 2.1, .55, 'roof_tile', tile);
  else { roof(p, m, hw, hd, y, tint.map(v => v * .85), { z, h: .8 }); waterTank(p, f, hw * .25, y + .3, z - hd * .2); }
  if (two && r.chance(.6)) { q.mat(TEX.plaster, KIND.STD, [236, 230, 220]); p.box(q, 0, 3, z + hd / 2 + .6, hw * .7, .14, 1.2, 6, 'sewtb'); q.mat(TEX.metal, KIND.STD, [90, 90, 94]); p.box(q, 0, 3.14, z + hd / 2 + 1.16, hw * .7, .9, .05, 4, 'ns'); }
  // muro, portão e divisas
  const h = r.range(1.5, 2.3), fz = b.d / 2 - .12, gw = 3, gx = (r.chance(.5) ? 1 : -1) * (b.w / 2 - gw / 2 - .7), mt = r.chance(.35) ? tint : r.pick([[214, 206, 194], [186, 160, 140], [236, 230, 218]]), ml = r.chance(.22) ? 'brick' : 'plaster', y0 = Math.min(0, lo); q.mat(TEX[ml], KIND.STD, mt);
  for (const [a, c] of [[-b.w / 2, gx - gw / 2], [gx + gw / 2, b.w / 2]]) if (c - a > .2) p.box(q, (a + c) / 2, lo, fz, c - a, h - lo, .2, TEX_M[ml], 'nst'); for (const s of [-1, 1]) p.box(q, s * (b.w / 2 - .1), lo, -.12, .2, h - lo - .2, b.d - .3, TEX_M[ml], 'ewt');
  q.mat(TEX.garage_door, KIND.STD, r.pick([[110, 120, 130], [150, 90, 70], [80, 110, 90], [190, 190, 190]])); p.box(q, gx, y0, fz, gw, h + .1 - y0, .08, 0, 'nst');
}
function shack(p, b, r) { // casinhas empilhadas do morro
  const m = p.far, lo = b.lo - b.y, n = b.n || r.int(1, 3); let y = 0, w = b.w, d = b.d, x = 0, z = 0; m.mat(TEX.concrete, KIND.STD, [170, 160, 150]); for (const [x0, z0, x1, z1] of ring(w, d)) p.wall(m, x0, z0, x1, z1, lo, 0, 0, lo / 6, w / 6, 0, 110, 190);
  for (let k = 0; k < n; k++) {
    const raw = r.chance(.22), tint = raw ? [214, 150, 124] : r.pick(VIVID); block(p, m, b, w, d, y, y + 3, r.chance(.5) ? 'house_wall' : 'house_wall2', tint, { ...HOUSE, x, z, shift: r.int(0, 1) * 2 }); y += 3; m.mat(TEX.roof_flat, KIND.STD, [210, 202, 192]); p.box(m, x, y, z, w + .5, .18, d + .5, 8, 'nsewt'); p.low.mat(TEX.roof_flat, KIND.STD, [210, 202, 192]); p.flat(p.low, x, z, w, d, y); y += .18;
    if (k < n - 1) { const nw = w * r.range(.68, 1), nd = d * r.range(.7, 1); x += (w - nw) / 2 * r.pick([-1, 1]); z -= (d - nd) / 2; w = nw; d = nd; }
  }
  if (r.chance(.6)) waterTank(p, p.near, x + w * .22, y, z - d * .2); if (r.chance(.35)) p.gable(m, x, z, w, d, y, 1.1, .3, 'corrugated', [196, 190, 186], 'plaster', [210, 190, 170], 0); else { p.near.mat(TEX.concrete, KIND.STD, [190, 184, 176]); for (const s of [-1, 1]) p.box(p.near, x + s * (w / 2 - .2), y, z + d / 2 - .2, .18, .9, .18, 6); }
}

// ---------- Porto e Campo Velho ----------
/** Telhado em arco ao longo de z (hangares, galpões, mercado). */
export function vault(p, m, w, d, y, up, seg, tint, over = .4, layer = 'corrugated') {
  m.mat(TEX[layer], KIND.STD, tint); const f = k => [(-1 + 2 * k / seg) * w / 2, y + up * (1 - (-1 + 2 * k / seg) ** 2)], M = TEX_M[layer];
  for (let k = 0; k < seg; k++) { const [a, ya] = f(k), [c, yc] = f(k + 1), l = Math.hypot(c - a, yc - ya); p.quad(m, [a, ya, d / 2 + over], [c, yc, d / 2 + over], [c, yc, -d / 2 - over], [a, ya, -d / 2 - over], [0, 0, l / M, d / M]); for (const q of [1, -1]) p.quad(m, [(q > 0 ? a : c), y, d / 2 * q], [(q > 0 ? c : a), y, d / 2 * q], [(q > 0 ? c : a), q > 0 ? yc : ya, d / 2 * q], [(q > 0 ? a : c), q > 0 ? ya : yc, d / 2 * q], [0, 0, l / M, 1]); }
}
function depot(p, b, r) {
  const m = p.far, { w, d } = b, y = b.h, tint = r.pick([[214, 206, 190], [170, 190, 196], [200, 160, 136], [176, 196, 170], [222, 214, 206], [150, 160, 176]]), wall = r.chance(.6) ? 'fac_warehouse' : 'fac_industrial', kind = r.int(0, 2);
  skirt(p, m, b); block(p, m, b, w, d, 0, y, wall, tint, { H: Math.max(7, y) });
  if (kind === 0) { // sheds
    const n = Math.max(2, Math.round(w / 9)), s = w / n;
    for (let k = 0; k < n; k++) { const x = -w / 2 + k * s; m.mat(TEX.corrugated, KIND.STD, [190, 180, 170]); p.quad(m, [x, y, d / 2], [x + s, y + 3, d / 2], [x + s, y + 3, -d / 2], [x, y, -d / 2], [0, 0, s / 3, d / 3]); m.mat(TEX.fac_industrial, KIND.FACADE, tint); m.seed = b.seed % 240; p.wall(m, x + s, d / 2, x + s, -d / 2, y, y + 3, 0, 0, d / 12, .25); m.seed = 0; m.mat(TEX.plaster, KIND.STD, tint.map(v => v * .8)); p.tri(m, [x, y, d / 2], [x + s, y, d / 2], [x + s, y + 3, d / 2], [0, .1, 1, .1, 1, .6]); p.tri(m, [x + s, y, -d / 2], [x, y, -d / 2], [x + s, y + 3, -d / 2], [0, .1, 1, .1, 0, .6]); }
  } else if (kind === 1) p.gable(m, 0, 0, w, d, y, Math.min(w, d) * .16, .6, 'corrugated', [200, 190, 180], 'corrugated', tint, w > d ? 0 : 1); else vault(p, m, w, d, y, Math.min(w, 50) * .15, 6, [186, 196, 200]);
  if (kind !== 1) { p.low.mat(TEX.corrugated, KIND.STD, [190, 188, 184]); p.flat(p.low, 0, 0, w, d, y + (kind ? Math.min(w, 50) * .08 : 1.5)); }
  const q = p.mid, doors = Math.max(1, Math.floor(w / 13)); for (let k = 0; k < doors; k++) { const x = -w / 2 + w / doors * (k + .5); q.mat(TEX.garage_door, KIND.STD, r.pick([[200, 120, 70], [110, 140, 160], [180, 180, 176], [120, 150, 110]])); p.box(q, x, 0, d / 2 + .06, 4.6, 4.6, .14, 4, 'sewt'); q.mat(TEX.metal, KIND.STD, DARK); p.box(q, x, 4.9, d / 2 + .5, 5.2, .14, 1, 4, 'sewtb'); p.strip(p.near, x, 5.3, d / 2 + .3, .7, .18, .3, [255, 196, 120], 200); b.lit.push([[255, 180, 100], x, d / 2 + 4]); }
  if (b.sign || r.chance(.5)) p.signBox(m, b.sign || r.pick(['terminal', 'pneus', 'borracha', 'bigode']), 0, Math.max(5.5, y - 2.6), d / 2 + .16, Math.min(9, w * .6), .2, 70); if (r.chance(.4)) { m.mat(TEX.metal, KIND.STD, [170, 170, 172]); for (const k of [-.25, .25]) p.cyl(m, k * w, y, -d * .2, .5, .5, 4, 7); }
}
const BOXES = [[178, 62, 48], [52, 96, 150], [214, 148, 44], [72, 128, 92], [206, 204, 196], [120, 60, 110], [64, 132, 150], [190, 92, 40], [92, 100, 112]];
export const BOX_L = 12.2, BOX_W = 2.44, BOX_H = 2.6;
/** Pilhas de contêineres: b.nx × b.nz pilhas de até b.max alturas. */
function containers(p, b, r) {
  const m = p.far, lo = b.lo - b.y; let x = -b.w / 2 + BOX_L / 2;
  for (let i = 0; i < b.nx; i++, x += BOX_L + .9) { const H = Array.from({ length: b.nz }, () => Math.min(b.max, r.int(1, b.max + 1))); for (let k = 0; k < b.nz; k++) {
    const z = b.d / 2 - BOX_W / 2 - k * (BOX_W + .14), n = H[k]; p.low.mat(TEX.container, KIND.STD, r.pick(BOXES)); if (k % 2 === 0) p.box(p.low, x, 0, z - BOX_W / 2, BOX_L, n * BOX_H, BOX_W * 2, 0, 'nsewt');
    for (let q = 0; q < n; q++) { const c = r.pick(BOXES), y0 = q ? q * BOX_H : lo, y1 = (q + 1) * BOX_H - .03, dx = r.range(-.12, .12); m.mat(TEX.container, KIND.STD, c); for (const [x0, z0, x1, z1, bit] of ring(BOX_L, BOX_W, x + dx, z)) if (!(bit & 5) || q >= (H[k + (bit === 1 ? -1 : 1)] || 0)) p.wall(m, x0, z0, x1, z1, y0, y1, 0, 0, bit & 5 ? 1 : .2, 1, q ? 225 : 150, 255); if (q === n - 1) { m.mat(TEX.container, KIND.STD, c.map(v => v * .8)); p.flat(m, x + dx, z, BOX_L, BOX_W, y1, 12); } }
  } }
}
/** Anexos baixos no miolo das quadras. */
function annex(p, b, r) { const m = p.far, tint = r.pick([[196, 188, 178], [176, 168, 164], [206, 196, 176]]), y = Math.max(1, Math.round(b.h / FLOOR)) * FLOOR; skirt(p, m, b); block(p, m, b, b.w, b.d, 0, y, r.pick(['fac_residential', 'fac_office', 'fac_residential2', 'fac_industrial']), tint); roof(p, m, b.w, b.d, y, tint.map(v => v * .8)); clutter(p, r, b.w, b.d, y + .35, true); }

const BUILD = { tower, office, old, neon, seaside, house, shack, depot, containers, annex };
/** Gera o prédio `b` na caneta. b.lit recebe [cor, x, z] (local) das luzes que batem na calçada. */
export function build(p, b) { p.at(b.x, b.y, b.z, b.yaw); b.lit = []; (b.fn || BUILD[b.t])(p, b, new RNG(b.seed * 7919 + 13)); }
