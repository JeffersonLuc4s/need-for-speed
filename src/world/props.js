// Vegetação, mobiliário de rua e objetos quebráveis. Posições e colisores saem no construtor (dados puros); malhas em buildMeshes().
// Três famílias: PLANTS e LIGHT são instâncias (LIGHT quebra ao toque); o mobiliário fixo vira ficha em city.buildings e se funde às malhas do bloco.
import { clamp, lerp } from '../core/math.js';
import { hash2 } from '../core/rng.js';
import { MeshBuilder, KIND, WORLD_STRIDE } from '../core/meshbuilder.js';
import { WORLD, districtAt } from './mapdata.js';
import { WALL } from './colliders.js';
import { TEX, TEX_LIST } from './texnames.js';
import { Pen, WHITE, DARK, STEEL } from './buildings.js';
import { outdoor } from './landmarks.js';

const WARM = [255, 206, 140], COLD = [200, 226, 255], std = (m, tex, c = WHITE, glow = 0) => m.mat(TEX[tex], KIND.STD, c, glow);

// ---------- plantas ----------
/** Cartão de folhas a,b (base) c,d (topo), com normais abertas a partir do centro da copa para a luz não denunciar o plano. */
function card(m, P, lift, cy, uv) {
  const i = m.nv; P.forEach((p, k) => { const nx = p[0], ny = p[1] - cy + lift, nz = p[2], l = Math.hypot(nx, ny, nz) || 1; m.vert(p[0], p[1], p[2], nx / l, ny / l, nz / l, k === 0 || k === 3 ? uv[0] : uv[2], k < 2 ? uv[1] : uv[3], clamp(p[1] / 9, 0, 1)); }); m.tri(i, i + 1, i + 2); m.tri(i, i + 2, i + 3);
}
function crossed(m, n, r, y0, y1, lift, uv = [0, 0, 1, 1], a0 = 0) { for (let k = 0; k < n; k++) { const a = a0 + k * Math.PI / n, c = Math.cos(a) * r, s = Math.sin(a) * r; card(m, [[-c, y0, -s], [c, y0, s], [c, y1, s], [-c, y1, -s]], lift, (y0 + y1) / 2, uv); } }
function tree(m, leaf) { std(m, 'bark'); m.cyl(0, -.5, 0, .26, .15, 3.4, 5, [1, 2], false); m.mat(TEX[leaf], KIND.FOLIAGE); crossed(m, 3, 2.7, 1.7, 7.1, 1.6); card(m, [[-2.4, 3.6, 2.4], [2.4, 4.1, 2.4], [2.4, 4.6, -2.4], [-2.4, 4.2, -2.4]], 3, 3, [0, 0, 1, 1]); }
function palm(m) {
  std(m, 'bark', [226, 214, 196]); const X = [0, .25, .7, 1.3], Y = [-.5, 2.6, 5.4, 8], R = [.24, .18, .15, .12]; for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832, b = (i + 1) / 5 * 6.2832, P = (q, t) => [X[q] + Math.cos(t) * R[q], Y[q], Math.sin(t) * R[q]]; m.quad(P(k, b), P(k, a), P(k + 1, a), P(k + 1, b), [0, k, .4, k + 1]); }
  m.mat(TEX.palm, KIND.FOLIAGE); for (let i = 0; i < 9; i++) { const a = i * 2.4, up = .5 + (i % 3) * .32, c = Math.cos(a), s = Math.sin(a), w = .75, B = [[0, 0], [1.9, up], [3.7, up - 1.5]], Q = (d, h, q) => [1.3 + c * d - s * q, 8 + h, s * d + c * q]; for (let k = 0; k < 2; k++) { const [d0, h0] = B[k], [d1, h1] = B[k + 1]; card(m, [Q(d0, h0, -w), Q(d0, h0, w), Q(d1, h1, w), Q(d1, h1, -w)], 5, 8, [0, k / 2, 1, (k + 1) / 2]); } }
}
const PLANTS = {
  arvore: { make: m => tree(m, 'leaves'), maxDist: 330, trunk: .3 }, ipe: { make: m => tree(m, 'leaves2'), maxDist: 330, trunk: .3 }, palmeira: { make: palm, maxDist: 380, trunk: .24 },
  pinheiro: { make: m => { m.mat(TEX.pine, KIND.FOLIAGE); crossed(m, 3, 2.7, -.3, 10.8, 4, [.01, .01, .49, .99]); }, maxDist: 460, trunk: .3 },
  araucaria: { make: m => { m.mat(TEX.pine, KIND.FOLIAGE); crossed(m, 3, 3.6, -.3, 13.6, 6, [.51, .01, .99, .99], .4); }, maxDist: 460, trunk: .34 },
  arbusto: { make: m => { m.mat(TEX.bush, KIND.FOLIAGE); crossed(m, 2, 1.2, -.15, 1.6, .9); }, maxDist: 120, shadow: false },
};

// ---------- leves (quebráveis): raio do colisor, altura, massa (kg) e desenho ----------
const LIGHT = {
  lixeira: { r: .3, h: 1.1, mass: 12, make: (p, m) => { std(m, 'metal', [58, 118, 84]); p.cyl(m, 0, .12, 0, .25, .3, .78, 8, [2, 1]); std(m, 'metal', DARK); p.cyl(m, 0, .9, 0, .32, .2, .14, 8); p.box(m, 0, 0, 0, .16, .14, .16); } },
  cone: { r: .22, h: .75, mass: 3, make: (p, m) => { std(m, 'white', [38, 38, 40]); p.box(m, 0, 0, 0, .44, .05, .44); std(m, 'white', [255, 98, 24]); p.cyl(m, 0, .05, 0, .17, .11, .28, 7, [1, 1], false); std(m, 'white', [245, 245, 240], 10); p.cyl(m, 0, .33, 0, .11, .08, .14, 7, [1, 1], false); std(m, 'white', [255, 98, 24]); p.cyl(m, 0, .47, 0, .08, .03, .24, 7); } },
  cavalete: { r: .6, h: 1.1, mass: 14, make: (p, m) => { std(m, 'wood', [230, 210, 180]); for (const x of [-.55, .55]) for (const z of [-.22, .22]) p.box(m, x, 0, z, .07, 1, .07); for (let k = 0; k < 6; k++) { std(m, 'white', k & 1 ? [245, 245, 240] : [226, 60, 30], 8); p.box(m, -.62 + k * .25, .68, 0, .25, .26, .1, 0, 'nst'); } m.mat(TEX.light, KIND.BLINK, [255, 170, 40], 255); p.box(m, .5, .96, 0, .14, .16, .14); } },
  orelhao: { r: .4, h: 2.1, mass: 45, make: (p, m) => {
    std(m, 'metal', STEEL); p.box(m, 0, 0, -.1, .1, 1.5, .1); std(m, 'metal', [60, 70, 150]); p.box(m, 0, 1.1, 0, .34, .5, .2); std(m, 'white', [255, 116, 30], 12);
    for (let i = 0; i < 6; i++) { const a = Math.PI * i / 6, b = Math.PI * (i + 1) / 6, x0 = Math.cos(a) * .52, y0 = 1.5 + Math.sin(a) * .5, x1 = Math.cos(b) * .52, y1 = 1.5 + Math.sin(b) * .5; p.quad(m, [x0, y0, .42], [x0, y0, -.3], [x1, y1, -.3], [x1, y1, .42]); p.quad(m, [x0, y0, -.3], [x0, y0, .42], [x1, y1, .42], [x1, y1, -.3]); p.tri(m, [x1, y1, -.3], [x0, y0, -.3], [0, 1.2, -.3]); p.tri(m, [x0, y0, -.3], [x1, y1, -.3], [0, 1.2, -.3]); }
  } },
  hidrante: { r: .24, h: .8, mass: 60, make: (p, m) => { std(m, 'metal', [206, 40, 32]); p.cyl(m, 0, 0, 0, .15, .13, .58, 7); p.cyl(m, 0, .58, 0, .17, .05, .18, 7); p.box(m, 0, .36, 0, .46, .14, .14, 0, 'nsewtb'); } },
  jornal: { r: .32, h: 1.1, mass: 22, make: (p, m) => { std(m, 'metal', [236, 190, 40]); p.box(m, 0, .25, 0, .5, .8, .42); std(m, 'white', [230, 226, 214], 14); p.box(m, 0, .62, .2, .38, .32, .04, 0, 's'); std(m, 'metal', DARK); p.box(m, 0, 0, 0, .3, .25, .3); } },
  banco: { r: .6, h: .85, mass: 38, make: (p, m) => { std(m, 'wood', [210, 170, 130]); p.box(m, 0, .42, 0, 1.6, .07, .46, 3, 'nsewtb'); p.box(m, 0, .56, -.24, 1.6, .34, .05, 3, 'nsewt'); std(m, 'metal', DARK); for (const x of [-.62, .62]) p.box(m, x, 0, -.05, .07, .6, .42); } },
  caixote: { r: .4, h: .9, mass: 16, make: (p, m) => { std(m, 'wood'); p.box(m, 0, 0, 0, .7, .45, .5, 1); p.box(m, .06, .46, .03, .62, .4, .46, 1, 'nsewt', .3); } },
  tambor: { r: .34, h: .95, mass: 26, make: (p, m) => { std(m, 'rust', [120, 170, 220]); p.cyl(m, 0, 0, 0, .3, .3, .9, 9, [2, 1]); std(m, 'metal', DARK); p.cyl(m, 0, .42, 0, .32, .32, .06, 9, [1, 1], false); } },
  guardasol: { r: .25, h: 2.2, mass: 7, make: (p, m) => {
    std(m, 'metal', [236, 236, 230]); p.box(m, 0, 0, 0, .06, 2.1, .06); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4, A = [Math.cos(a) * 1.35, 1.75, Math.sin(a) * 1.35], B = [Math.cos(b) * 1.35, 1.75, Math.sin(b) * 1.35]; std(m, 'white', i & 1 ? [150, 146, 140] : WHITE); p.tri(m, B, A, [0, 2.25, 0]); std(m, 'white', [120, 116, 110]); p.tri(m, A, B, [0, 2.2, 0]); }
    std(m, 'wood', [250, 220, 180]); p.box(m, 1, .25, .3, .55, .06, 1.5, 3, 'nsewt'); p.box(m, -.9, .25, -.2, .55, .06, 1.5, 3, 'nsewt', .3);
  } },
};

// ---------- mobiliário fixo (fundido às malhas do bloco) ----------
function banca(p, b) { const m = p.mid; std(m, 'metal', [60, 110, 70]); p.box(m, 0, b.lo - b.y, -.2, 3, 2.5 - b.lo + b.y, 1.3, 4); std(m, 'metal', [230, 200, 60]); p.box(m, 0, 2.3, .7, 3.2, .1, 1, 4, 'nsewtb'); m.mat(TEX.shop_b, KIND.FACADE, WHITE, 60); p.wall(m, -1.4, .47, 1.4, .47, .5, 2.2, 0, .15, .25, .8); p.sign(m, 'q-cafe', 0, 2.5, .3, 1, 70); b.lit.push([WARM, 0, 2]); }
function ponto(p, b, r) {
  const m = p.mid; std(m, 'metal', [70, 76, 90]); for (const x of [-1.9, 1.9]) p.box(m, x, b.lo - b.y, -.5, .1, 2.5 - b.lo + b.y, .1); std(m, 'metal', [206, 60, 44]); p.box(m, 0, 2.5, 0, 4.2, .14, 1.5, 4, 'nsewtb'); m.mat(TEX.white, KIND.METAL, [110, 140, 150]); p.wall(m, -1.8, -.5, .6, -.5, .4, 2.3, 0, 0, 1, 1); p.wall(m, .6, -.52, -1.8, -.52, .4, 2.3, 0, 0, 1, 1);
  p.signBox(m, r.pick(['q-vinil', 'q-peixe', 'q-joy']), 1.3, .5, -.45, 1.1, .14, 70); std(m, 'wood'); p.box(m, -.6, .45, -.2, 2.2, .07, .4, 3, 'nsewtb'); p.strip(p.near, 0, 2.42, 0, 3, .06, .12, COLD, 170); b.lit.push([COLD, 0, .6]);
}
function quiosque(p, b, r) {
  const m = p.mid, c = r.pick([[240, 120, 60], [60, 160, 180], [240, 200, 70]]); std(m, 'wood', [220, 190, 150]); p.cyl(m, 0, b.lo - b.y, 0, 1.9, 1.9, 1.15 - b.lo + b.y, 8, [6, .5]); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + .78; p.box(m, Math.cos(a) * 1.7, 1.1, Math.sin(a) * 1.7, .12, 1.5, .12, 3); }
  std(m, 'wood', [206, 176, 110]); p.cyl(m, 0, 2.5, 0, 3.1, .3, 1.5, 10, [8, 1], false); m.mat(TEX.light, KIND.EMISSIVE, WARM, 60); p.cyl(m, 0, 1.2, 0, .7, .7, 1.2, 6); std(m, 'white', c); p.cyl(m, 0, 2.36, 0, 3.12, 3.12, .16, 10, [1, 1], false); for (const t of [0, Math.PI]) p.signBox(m, r.pick(['sorvete', 'bar', 'pastel']), 0, 2.6, Math.cos(t) * 2.7, 3.6, .12, 80, t); b.lit.push([WARM, 0, -3], [WARM, 0, 3]);
}
function salvavidas(p, b) {
  const m = p.mid; std(m, 'wood', [240, 226, 200]); for (const x of [-1.1, 1.1]) for (const z of [-1, 1]) p.box(m, x, b.lo - b.y, z, .16, 2.4 - b.lo + b.y, .16, 3); p.box(m, 0, 2.2, .2, 3, .16, 3.2, 3, 'nsewtb'); std(m, 'plaster', [220, 50, 40]); p.box(m, 0, 2.36, -.2, 2.2, 1.9, 1.9, 6); std(m, 'plaster', WHITE); p.box(m, 0, 3, -.2, 2.24, .4, 1.94, 6, 'nsew');
  p.hip(m, 0, -.2, 2.6, 2.4, 4.26, .8, .2, 'corrugated', [245, 240, 226]); std(m, 'wood'); p.bar(m, [1.2, 0, 3.6], [1.2, 2.2, 1.8], .12); std(m, 'white', [240, 236, 226]); p.box(m, 1.2, 4.2, -.2, .05, 1.9, .05); std(m, 'white', [255, 210, 40]); p.box(m, 1.2, 5.6, .2, .02, .5, .8, 0, 'ew');
}
function barraca(p, b, r) {
  const m = p.mid, c = r.pick([[220, 50, 40], [40, 110, 180], [40, 140, 80], [240, 170, 40]]); std(m, 'metal', STEEL); for (const x of [-1.4, 1.4]) for (const z of [-1, 1]) p.box(m, x, b.lo - b.y, z, .06, 2.2 - b.lo + b.y, .06);
  for (let i = 0; i < 6; i++) { std(m, 'white', i & 1 ? [246, 242, 230] : c); const w = 3.2 / 6, x = -1.6 + i * w; p.quad(m, [x, 2.1, 1.4], [x + w, 2.1, 1.4], [x + w, 2.8, 0], [x, 2.8, 0]); p.quad(m, [x + w, 2.1, -1.2], [x, 2.1, -1.2], [x, 2.8, 0], [x + w, 2.8, 0]); } std(m, 'wood'); p.box(m, 0, 0, .7, 2.8, .9, .7, 3); p.strip(p.near, 0, 2.2, 0, 1.2, .06, .1, WARM, 200); b.lit.push([WARM, 0, 1.8]);
}
function cacamba(p) { const m = p.mid; std(m, 'rust', [240, 190, 70]); p.quad(m, [-1.2, 0, .8], [1.2, 0, .8], [1.8, 1.2, .9], [-1.8, 1.2, .9]); p.quad(m, [1.2, 0, -.8], [-1.2, 0, -.8], [-1.8, 1.2, -.9], [1.8, 1.2, -.9]); p.quad(m, [1.2, 0, .8], [1.2, 0, -.8], [1.8, 1.2, -.9], [1.8, 1.2, .9]); p.quad(m, [-1.2, 0, -.8], [-1.2, 0, .8], [-1.8, 1.2, .9], [-1.8, 1.2, -.9]); std(m, 'gravel'); p.flat(m, 0, 0, 3.2, 1.6, 1.02, 6); }
const PAINT = [[176, 30, 28], [36, 70, 130], [210, 208, 202], [40, 42, 46], [150, 154, 160], [60, 96, 70], [214, 170, 50], [110, 60, 40]];
/** Carro parado, comprimento ao longo de z. */
function carro(p, b, r) {
  const m = p.mid, c = r.pick(PAINT), van = r.chance(.2), W = .84, body = (z0, z1, y0, y1, a, k, q0, q1) => { const B = [[-a, y0, z1], [a, y0, z1], [a, y0, z0], [-a, y0, z0]], T = [[-k, y1, z1 - q1], [k, y1, z1 - q1], [k, y1, z0 + q0], [-k, y1, z0 + q0]]; for (let i = 0; i < 4; i++) p.quad(m, B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]); p.quad(m, ...T); };
  m.mat(TEX.white, KIND.METAL, c); body(-2.05, 2.05, .28, .86, W, W * .96, .08, .1); m.mat(TEX.white, KIND.METAL, [26, 32, 38]); if (van) body(-1.95, 1.3, .86, 1.75, W * .94, W * .84, .1, .6); else body(-1.55, .95, .86, 1.36, W * .92, W * .72, .5, .75); m.mat(TEX.white, KIND.METAL, c); if (van) p.flat(m, 0, -.5, 1.4, 2.4, 1.77); else p.flat(m, 0, -.2, 1.18, 1.16, 1.38);
  std(m, 'white', [22, 22, 24]); for (const x of [-.76, .76]) for (const z of [-1.3, 1.3]) p.box(m, x, 0, z, .2, .6, .62, 0, 'nsew'); std(m, 'white', [240, 240, 226], 14); for (const x of [-.56, .56]) p.box(m, x, .56, 2.03, .32, .16, .05, 0, 's'); std(m, 'white', [190, 20, 18], 14); for (const x of [-.58, .58]) p.box(m, x, .58, -2.04, .3, .14, .05, 0, 'n');
}
/** Pilhas de pneus listradas ao longo de x (b.w). */
function pneus(p, b) { const m = p.mid; for (let x = -b.w / 2 + .4, i = 0; x < b.w / 2; x += .8, i++) { std(m, 'white', i & 1 ? [228, 226, 218] : [30, 30, 33]); p.cyl(m, x, b.lo - b.y, 0, .38, .38, 1.1 - b.lo + b.y, 6); } }
/** Poste de madeira com cruzeta; b.to = [dx, dy, dz] local até o próximo poste. */
function fiacao(p, b) { const m = p.mid; std(m, 'wood', [150, 130, 112]); p.cyl(m, 0, b.lo - b.y, 0, .15, .1, 8.4 - b.lo + b.y, 5, [1, 3]); p.box(m, 0, 7.7, 0, 2, .12, .12, 3, 'nsewtb'); if (b.seed % 3 === 0) { std(m, 'metal', STEEL); p.cyl(m, .5, 6.2, 0, .3, .3, .9, 7); } if (b.to) for (const x of [-.9, 0, .9]) wire(p, p.near, [x, 7.85, 0], [x + b.to[0], 7.85 + b.to[1], b.to[2]], 1, .025, 4); }
/** Fio com barriga `sag`. → função da curva (0..1) */
function wire(p, m, a, c, sag, t, n) { std(m, 'white', [24, 24, 28]); const P = k => [lerp(a[0], c[0], k), lerp(a[1], c[1], k) - sag * 4 * k * (1 - k), lerp(a[2], c[2], k)]; for (let i = 0; i < n; i++) { const u = P(i / n), v = P((i + 1) / n), A = [u[0], u[1] - t, u[2]], B = [v[0], v[1] - t, v[2]]; p.quad(m, A, B, v, u); p.quad(m, B, A, u, v); } return P; }
/** Cordão de lanternas atravessando a rua entre dois mastros (b.span metros ao longo de x). */
function lanternas(p, b, r) {
  const m = p.mid, L = b.span, C = r.pick([[[255, 50, 40], [255, 170, 60]], [[255, 70, 180], [80, 220, 255]], [[255, 50, 40], [255, 50, 40]]]); std(m, 'metal', DARK); for (const s of [-1, 1]) p.box(m, s * L / 2, b.lo - b.y, 0, .14, 9.2 - b.lo + b.y, .14, 4);
  const P = wire(p, m, [-L / 2, 9.1, 0], [L / 2, 9.1, 0], .9, .04, 6), n = Math.round(L / 2.6); for (let i = 1; i < n; i++) { const [x, y, z] = P(i / n); m.mat(TEX.light, KIND.EMISSIVE, C[i & 1], 130); p.cyl(m, x, y - .75, z, .16, .28, .3, 6, [1, 1], false); p.cyl(m, x, y - .45, z, .28, .14, .28, 6); } b.lit.push([C[0], -L / 4, 0], [C[1], L / 4, 0]);
}

/** Por bairro: passo (m), árvore de rua [espécie, chance] e o que aparece na faixa entre a calçada e os prédios [tipo, peso]. */
const STREET = {
  centro: { gap: 13, tree: ['arvore', .4], items: [['lixeira', 4], ['orelhao', 2], ['hidrante', 1.5], ['banco', 2], ['jornal', 1.5], ['banca', 2], ['ponto', 1.5], [null, 4]] },
  neon: { gap: 11, tree: ['ipe', .08], items: [['lixeira', 4], ['orelhao', 2], ['hidrante', 1.5], ['jornal', 3], ['caixote', 2], ['cone', 1], [null, 2]] },
  orla: { gap: 13, tree: ['palmeira', .7], items: [['lixeira', 3], ['banco', 4], ['orelhao', 1], ['ponto', 1.5], ['arbusto', 4], [null, 3]] },
  vila: { gap: 15, tree: ['ipe', .16], items: [['lixeira', 3], ['orelhao', 1], ['caixote', 1.5], ['barraca', 1.2], ['cacamba', .8], ['carro', 2], ['arbusto', 3], ['ponto', .7], [null, 3]] },
  aero: { gap: 19, tree: ['arvore', .12], items: [['tambor', 3], ['cone', 2], ['cacamba', 1.5], ['carro', 2], ['arbusto', 3], [null, 3]] },
  porto: { gap: 15, tree: [null, 0], items: [['tambor', 4], ['cone', 3], ['caixote', 4], ['cavalete', 2], ['cacamba', 2], ['carro', 1], [null, 4]] },
  serra: { gap: 24, tree: ['arvore', .3], items: [['arbusto', 4], ['cone', 1], [null, 4]] },
  autodromo: { gap: 14, tree: ['arvore', .2], items: [['cone', 3], ['lixeira', 2], ['barraca', 2], ['carro', 3], [null, 2]] },
  morro: { gap: 16, tree: ['arvore', .2], items: [['lixeira', 2], ['caixote', 2], ['arbusto', 4], [null, 3]] },
};
/** Fixos de calçada: [desenho, largura, fundos, altura]. */
const FIXED = { banca: [banca, 3, 1.4, 2.6], ponto: [ponto, 4.2, 1.4, 2.7], barraca: [barraca, 3.2, 2.4, 2.8], cacamba: [cacamba, 3.6, 1.8, 1.2], carro: [carro, 1.8, 4.3, 1.5] };
/** Mata e árvores soltas: [chance por célula de 12 m, [espécie, peso]]. */
const WILD = {
  serra: [.78, [['pinheiro', 6], ['araucaria', 2], ['arvore', 3], ['arbusto', 2]]], autodromo: [.16, [['arvore', 3], ['ipe', 1], ['arbusto', 2]]], morro: [.34, [['arvore', 4], ['ipe', 1], ['arbusto', 3]]], vila: [.2, [['arvore', 4], ['ipe', 2], ['arbusto', 3], ['palmeira', 1]]],
  orla: [.16, [['palmeira', 4], ['arvore', 2], ['arbusto', 3]]], centro: [.14, [['arvore', 4], ['ipe', 2], ['arbusto', 2]]], aero: [.06, [['arvore', 2], ['arbusto', 3]]], neon: [.04, [['ipe', 1]]], porto: [.015, [['arbusto', 1]]],
};

/** Ponto e direção da aresta `e` na abscissa `s`, escritos em P. */
function along(e, s, P) { let i = 0; while (i + 2 < e.n && e.s[i + 1] < s) i++; const t = clamp((s - e.s[i]) / (e.s[i + 1] - e.s[i]), 0, 1); P.x = lerp(e.x[i], e.x[i + 1], t); P.z = lerp(e.z[i], e.z[i + 1], t); P.y = lerp(e.y[i], e.y[i + 1], t); P.tx = e.tx[i]; P.tz = e.tz[i]; P.skip = e.tunnel[i] || e.bridge[i]; return P; }

export class Props {
  constructor(city) {
    this.city = city; this.world = city.world; this.site = city.site; this.rng = city.rng.fork('objetos'); this.sets = {}; this.flying = []; this.broken = [];
    for (const k of [...Object.keys(PLANTS), ...Object.keys(LIGHT)]) this.sets[k] = { data: [], props: [] };
    this._streets(); this._beach(); this._track(); this._cars(); this._plaza(); this._wild();
  }
  /** Planta: colisor só onde um carro alcança. */
  plant(kind, x, z, s, yaw, r) {
    const y = this.city.floor(x, z), g = r.range(.8, 1.08), t = PLANTS[kind].trunk; this.sets[kind].data.push(x, y - .08, z, yaw, s, g * r.range(.94, 1.06), g, g * r.range(.86, 1));
    if (t && this.site.road(x, z) < 20) this.world.colliders.addCircle(x, z, t * s, y - 1, y + 4, WALL.TREE);
  }
  light(kind, x, z, yaw, tint = [1, 1, 1]) {
    const L = LIGHT[kind], S = this.sets[kind], y = this.city.floor(x, z), prop = { breakable: true, broken: false, owner: 'cidade', id: S.props.length, kind, mass: L.mass, x, y, z, yaw };
    S.data.push(x, y, z, yaw, 1, ...tint); S.props.push(prop); this.world.props.push(prop); this.world.colliders.addCircle(x, z, L.r, y - .5, y + L.h, WALL.POLE, prop);
  }
  /** Ficha de mobiliário fixo, sem reservar lote. */
  fixed(fn, x, z, yaw, w, d, h, o = {}) { const y = this.city.floor(x, z), b = { t: 'objeto', fn, x, z, yaw, w, d, h, y: y + .02, lo: y - .6, sides: 1, seed: this.city.seq++, solid: false, ...o }; this.city.buildings.push(b); return b; }
  clear(x, z, yaw, w, d, gap = .55) { return !this.site.taken(x, z, yaw, w, d) && this.site.rect(x, z, yaw, w, d, gap); }
  _streets() {
    const r = this.rng.fork('ruas'), S = this.site, W = this.world, P = {};
    for (const e of W.network.edges) {
      if (e.cls === 'hwy') this._outdoors(e, P); if (e.cls !== 'avenue' && e.cls !== 'street' && e.cls !== 'port') continue; const [c0, c1] = e.cut || [12, 12];
      for (const side of [1, -1]) for (let s = c0 + 7 + r.range(0, 8); s < e.len - c1 - 7;) {
        along(e, s, P); const T = STREET[districtAt(P.x, P.z).id], nx = -P.tz * side, nz = P.tx * side, yaw = Math.atan2(-nx, -nz); s += T.gap * r.range(.75, 1.25); if (P.skip) continue;
        const X = o => P.x + nx * (e.half + o), Z = o => P.z + nz * (e.half + o), level = (x, z) => Math.abs(W.groundAt(x, z, P.y + 2).y - P.y) < 1.6;
        if (T.tree[0] && e.walk && r.chance(T.tree[1])) { const o = Math.max(2.65, e.walk - 1), x = X(o), z = Z(o), g = W.groundAt(x, z, P.y + 2); if (g.edge === e.idx && Math.abs(g.y - P.y) < 1.6 && Math.abs(g.lateral - e.half - o) < .4 && S.lane(x, z) > 2.55) this.plant(T.tree[0], x, z, r.range(.72, 1) * (T.tree[0] === 'palmeira' ? 1.05 : .8), r.range(0, 6.28), r); }
        const kind = r.weighted(T.items.map(q => q[0]), T.items.map(q => q[1])); if (!kind) continue;
        if (FIXED[kind]) {
          const [fn, w, d, h] = FIXED[kind], car = kind === 'carro', o = e.walk + .75 + (car ? w : d) / 2, turn = car ? yaw + Math.PI / 2 : yaw, x = X(o), z = Z(o); if (!level(x, z) || !this.clear(x, z, turn, w, d)) continue;
          S.take(x, z, turn, w, d, kind); this.fixed(fn, x, z, turn, w, d, h); W.colliders.addBox(x, z, w, d, turn, P.y - 1, P.y + h, car || kind === 'cacamba' ? WALL.CONTAINER : WALL.FENCE); continue;
        }
        const o = e.walk + (kind === 'arbusto' || kind === 'cavalete' ? 1.15 : .85), x = X(o), z = Z(o); if (!level(x, z) || !this.clear(x, z, yaw, .5, .5, .5)) continue; if (PLANTS[kind]) S.lane(x, z) > 1.1 && this.plant(kind, x, z, r.range(.6, 1), r.range(0, 6), r); else this.light(kind, x, z, yaw + r.range(-.15, .15));
      }
      const D = districtAt(e.x[e.n >> 1], e.z[e.n >> 1]).id; if (D === 'neon' && e.cls === 'street') this._lanterns(e, P); if (D === 'vila' || D === 'aero' && e.cls !== 'port') this._wires(e, P);
    }
  }
  _outdoors(e, P) { // painéis à beira das vias expressas
    for (const side of [1, -1]) for (let s = 60 + 150 * hash2(e.idx, side, 4); s < e.len - 40; s += 330) {
      along(e, s, P); const o = e.half + 9, x = P.x - P.tz * side * o, z = P.z + P.tx * side * o, yaw = Math.atan2(P.tx, P.tz) + .25 * side; if (P.skip || districtAt(x, z).id === 'neon' || !this.clear(x, z, yaw, 12, 2, 1.4) || Math.abs(this.world.groundAt(x, z).y - P.y) > 5) continue;
      this.site.take(x, z, yaw, 12, 2, 'outdoor'); const b = this.fixed(outdoor, x, z, yaw, 12, 2, 13); for (const u of [-4, 4]) this.world.colliders.addCircle(x + u * Math.cos(yaw), z - u * Math.sin(yaw), .3, b.y - 2, b.y + 6, WALL.POLE);
    }
  }
  _lanterns(e, P) {
    const L = 2 * (e.half + e.walk + .75); for (let s = 34; s < e.len - 26; s += 46) {
      along(e, s, P); if (P.skip || ![-1, 1].every(q => this.clear(P.x - P.tz * q * L / 2, P.z + P.tx * q * L / 2, 0, .2, .2, .5))) continue;
      this.fixed(lanternas, P.x, P.z, Math.atan2(P.tx, P.tz), L, .2, 9.2, { span: L, over: true, y: P.y, lo: P.y - .5 }); for (const q of [-1, 1]) this.world.colliders.addCircle(P.x - P.tz * q * L / 2, P.z + P.tx * q * L / 2, .1, P.y - 1, P.y + 9, WALL.POLE);
    }
  }
  _wires(e, P) {
    const side = hash2(e.idx, 3, 9) < .5 ? 1 : -1, n = Math.floor((e.len - 40) / 34), o = e.half + e.walk + .68; let last = null; for (let i = 0; i <= n && n > 0; i++) {
      along(e, 20 + (e.len - 40) * i / n, P); const x = P.x - P.tz * side * o, z = P.z + P.tx * side * o; if (P.skip || !this.clear(x, z, 0, .2, .2, .5)) { last = null; continue; } const b = this.fixed(fiacao, x, z, Math.atan2(P.tx, P.tz), .3, .3, 8.5);
      if (last) { const dx = b.x - last.x, dz = b.z - last.z, c = Math.cos(last.yaw), q = Math.sin(last.yaw); last.to = [dx * c - dz * q, b.y - last.y, dx * q + dz * c]; } last = b; this.world.colliders.addCircle(x, z, .15, P.y - 1, P.y + 8, WALL.POLE);
    }
  }
  _beach() { // calçadão com coqueiros e quiosques, guarda-sóis na areia
    const r = this.rng.fork('praia'), C = this.city, W = this.world, S = this.site, TINT = [[1, .3, .25], [.25, .6, 1], [1, .8, .2], [.3, .85, .5], [1, 1, 1], [1, .5, .75]]; let n = 0;
    for (let x = -2400; x < 690; x += 7, n++) {
      const z0 = C.shore[Math.floor((x - WORLD.minX) / 20)]; if (!z0) continue; const at = o => { const z = z0 + o; return S.free(x, z, 1) && !S.taken(x, z, 0, 3, 3) && C.wetness(x, z) < -13 ? z : 0; }; let z;
      if (n % 2 === 0 && (z = at(17.5 + (n & 2)))) this.plant('palmeira', x, z, r.range(.85, 1.15), r.range(0, 6.28), r); else if (n % 4 === 1 && (z = at(16))) this.light('banco', x, z, 0); else if (n % 8 === 3 && (z = at(16))) this.light('lixeira', x, z, 0);
      if (n % 17 === 8 && (z = at(23))) { S.take(x, z, 0, 6.4, 6.4, 'quiosque'); this.fixed(quiosque, x, z, Math.PI, 6.4, 6.4, 4); W.colliders.addCircle(x, z, 2, 0, 14, WALL.FENCE); }
      if (n % 37 === 20 && (z = at(46) || at(36))) { S.take(x, z, 0, 3.4, 4, 'salva-vidas'); this.fixed(salvavidas, x, z, 0, 3, 3.2, 5.6); W.colliders.addCircle(x, z, 1.4, 0, 14, WALL.FENCE); }
      for (let o = 31; o < 190; o += 7) if (r.chance(.34) && (z = at(o + r.range(-2, 2)))) this.light('guardasol', x + r.range(-2, 2), z, r.range(0, 6.28), r.pick(TINT));
    }
  }
  _track() { // pneus na parte de fora das curvas do autódromo
    const e = this.world.network.edges.find(q => q.cls === 'track'), P = {}; if (!e) return; let i = 0;
    for (let s = 6; s < e.len - 6; s += 7.4) {
      along(e, s, P); while (i + 2 < e.n && e.s[i + 1] < s) i++; const a = Math.max(0, i - 2), b = Math.min(e.n - 1, i + 2), turn = e.tx[a] * e.tz[b] - e.tz[a] * e.tx[b]; if (Math.abs(turn) / (e.s[b] - e.s[a]) < 1 / 130) continue; const side = turn > 0 ? -1 : 1, o = e.half + 2.6, x = P.x - P.tz * side * o, z = P.z + P.tx * side * o, yaw = Math.atan2(P.tz * side, -P.tx * side);
      if (!this.clear(x, z, yaw, 7.2, .8, .9)) continue; this.site.take(x, z, yaw, 7.2, .8, 'pneus'); this.fixed(pneus, x, z, yaw, 7.2, .8, 1.1); this.world.colliders.addBox(x, z, 7.2, .8, yaw, P.y - 2, P.y + 1.4, WALL.BARRIER);
    }
  }
  _cars() { // expostos nas lojas e estacionados nos pátios das oficinas
    const r = this.rng.fork('carros'); for (const p of this.world.pois) {
      const b = p.lot; if (!b || p.kind === 'gas') continue; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), put = (u, v, t, o) => { const x = b.x + u * c + v * s, z = b.z - u * s + v * c; return this.fixed(carro, x, z, b.yaw + t, 1.8, 4.3, 1.5, o); };
      if (p.kind === 'dealer') for (let i = 0; i < 4; i++) put(-b.w / 2 + 1 + (i + .5) * (b.w - 2) / 4, -b.d / 2 + 8.5, r.range(.35, .6), { y: b.y + .1 }); else for (const i of [-1, 1]) { const q = put(i * (b.w / 2 - 2), 5.6, r.range(-.08, .08) + (r.chance(.5) ? Math.PI : 0)); this.world.colliders.addBox(q.x, q.z, 1.8, 4.3, q.yaw, q.y - 1, q.y + 1.5, WALL.CONTAINER); }
    }
  }
  _plaza() { // praça da Matriz: alameda e bancos em volta do coreto
    const r = this.rng.fork('praca'); for (const b of this.city.buildings.filter(q => q.plaza)) for (let i = 0; i < 12; i++) { const a = (i + .5) * Math.PI / 6, c = Math.cos(a), s = Math.sin(a); if (i % 3 !== 1) this.plant(i & 1 ? 'arvore' : 'ipe', b.x + c * 18, b.z + s * 14.5, r.range(.9, 1.15), r.range(0, 6), r); this.light(i % 3 ? 'banco' : 'lixeira', b.x + c * 10.5, b.z + s * 9, Math.atan2(-c, -s)); }
  }
  _wild() {
    const r = this.rng.fork('mato'), S = this.site, C = this.city, G = 12; for (let x0 = WORLD.minX + 30; x0 < WORLD.maxX - 30; x0 += G) for (let z0 = WORLD.minZ + 30; z0 < WORLD.maxZ - 30; z0 += G) {
      const h = hash2(x0, z0, 21); if (h > .78) continue; const x = x0 + (h * 37 % 1 - .5) * 10, z = z0 + (h * 91 % 1 - .5) * 10, q = S.road(x, z); if (q < 3.2) continue; const D = districtAt(x, z).id, W = WILD[D]; if (h > W[0] * (q > 43.9 ? .45 : 1) || D === 'orla' && C.beach(x, z) > 0 || C.wetness(x, z) > -22) continue;
      if (q < 14 && !S.free(x, z, 2.6) || S.taken(x, z, 0, 1.2, 1.2, 1.2)) continue; this.plant(r.weighted(W[1].map(k => k[0]), W[1].map(k => k[1])), x, z, r.range(.75, 1.3), h * 600 % 6.28, r);
    }
  }

  // ---------- malhas ----------
  buildMeshes(renderer) {
    this.renderer = renderer; const p = new Pen(); for (const [k, S] of Object.entries(this.sets)) {
      if (!S.data.length) continue; const L = LIGHT[k], P = PLANTS[k], m = new MeshBuilder(1024, 2048); if (L) L.make(p, m); else P.make(m); const w = m.build(); S.tris = m.ni / 3; if (L) S.piece = piece(w);
      S.handle = renderer.addInstances(w, new Float32Array(S.data), L ? { maxDist: 120, cell: 300, reflect: false, castShadow: false } : { maxDist: P.maxDist, cell: 300, cutout: true, reflect: false, castShadow: P.shadow !== false });
    }
  }
  /** Objeto leve atingido: some do lugar, voa girando e volta bem depois, longe da câmera. → fração de velocidade mantida */
  hit(prop, v) {
    if (prop.broken) return 1; prop.broken = true; prop.t = 45; this.broken.push(prop); const S = this.sets[prop.kind], vel = v?.vel || [0, 0, 0], sp = Math.hypot(vel[0], vel[2]) || 1, k = 1 / (1 + prop.mass / 120), a = hash2(prop.id, Math.round(prop.x), 5) - .5; S.handle?.hide(prop.id);
    if (S.piece) { if (this.flying.length > 11) this.flying.shift(); this.flying.push({ S, x: prop.x, y: prop.y + .1, z: prop.z, g: prop.y, vx: vel[0] * (.75 + .4 * k) - vel[2] * a * .5, vz: vel[2] * (.75 + .4 * k) + vel[0] * a * .5, vy: 2 + Math.min(7, sp * .16) * k, rot: 0, w: (4 + Math.min(sp, 60) * .22) * k, ax: vel[2] / sp, az: -vel[0] / sp, t: 5 }); }
    return clamp(1 - prop.mass / 800, .9, .995);
  }
  update(dt, camera) {
    for (let i = this.broken.length - 1; i >= 0; i--) { const p = this.broken[i]; p.t -= dt; if (p.t > 0 || camera && Math.hypot(camera.pos[0] - p.x, camera.pos[2] - p.z) < 160) continue; p.broken = false; this.sets[p.kind].handle?.show(p.id); this.broken.splice(i, 1); }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.t -= dt; if (f.t <= 0) { this.flying.splice(i, 1); continue; } f.vy -= 9.8 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.rot += f.w * dt; if (f.y < f.g + .1 && f.vy < 0) { f.y = f.g + .1; f.vy *= -.35; f.vx *= .6; f.vz *= .6; f.w *= .55; }
      const h = f.S.mesh ||= this.renderer.createMesh(f.S.piece), c = Math.cos(f.rot), s = Math.sin(f.rot), t = 1 - c, x = f.ax, z = f.az, k = Math.min(1, f.t * 2); // rotação em torno do eixo horizontal (x, 0, z); some encolhendo
      M.set([(t * x * x + c) * k, s * z * k, t * x * z * k, 0, -s * z * k, c * k, s * x * k, 0, t * x * z * k, -s * x * k, (t * z * z + c) * k, 0, f.x, f.y + f.S.piece.h * .25 * t, f.z, 1]); this.renderer.draw(h, M, PIECE, OPTS);
    }
  }
}
const M = new Float32Array(16), PIECE = { color: [1, 1, 1], metallic: 0, roughness: .65 }, OPTS = { castShadow: false, reflect: false };
/** Malha do mundo → malha dinâmica com a cor-base da textura já embutida. */
function piece(w) {
  const n = w.vertexCount, f = new Float32Array(w.vertices), b = new Uint8Array(w.vertices), s = new Int8Array(w.vertices), o = { positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), colors: new Uint8Array(n * 4), indices: w.indices, h: w.max[1] };
  for (let i = 0; i < n; i++) { const q = i * WORLD_STRIDE, c = TEX_LIST[b[q + 28]][1]; for (let k = 0; k < 3; k++) { o.positions[i * 3 + k] = f[i * 8 + k]; o.normals[i * 3 + k] = s[q + 12 + k] / 127; o.colors[i * 4 + k] = b[q + 24 + k] * c[k] / 255; } o.colors[i * 4 + 3] = b[q + 30]; } return o;
}
