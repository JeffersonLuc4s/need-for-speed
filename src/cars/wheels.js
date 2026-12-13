// Rodas: pneu, aro, disco de freio e desenhos esportivos, com versão borrada para alta rotação. Eixo da roda = X; face externa = +X.
import { Geo } from './models/geo.js';
import { hexToLinear } from '../core/math.js';

const TAU = Math.PI * 2, TYRE = [.011, .011, .012], WALL = [.019, .019, .02], DISC = [.5, .5, .52], DARK = [.02, .02, .022];
// n raios; w0/w1 largura no cubo e no aro; x0/x1 recuo no cubo e no aro (m, 0 = face); tw torção; pair afastamento de raio duplo; y abertura em Y
export const RIM_DESIGNS = [
  { name: 'Original', price: 0, minRep: 0 },
  { name: 'Estrela 5', price: 450, minRep: 0, n: 5, w0: .062, w1: .05, x0: .02, x1: .004, hub: .062 },
  { name: 'Palito 10', price: 600, minRep: 0, n: 10, w0: .022, w1: .018, x0: .022, x1: .004, hub: .058 },
  { name: 'Duplo 5', price: 900, minRep: 0, n: 5, w0: .026, w1: .022, x0: .03, x1: .004, pair: .085, hub: .06 },
  { name: 'Malha Fina', price: 1300, minRep: 300, n: 14, w0: .013, w1: .012, x0: .03, x1: .012, cross: .42, hub: .062, lip: .018, bolts: 20 },
  { name: 'Turbina', price: 1500, minRep: 500, n: 9, w0: .05, w1: .034, x0: .015, x1: .006, tw: .5, hub: .07 },
  { name: 'Tridente 7', price: 1900, minRep: 800, n: 7, w0: .03, w1: .016, x0: .03, x1: .004, y: .17, hub: .055 },
  { name: 'Seis Socos', price: 2300, minRep: 1200, n: 6, w0: .056, w1: .044, x0: .034, x1: .004, hub: .05, deep: .03 },
  { name: 'Copo Fundo', price: 2700, minRep: 1600, n: 8, w0: .034, w1: .03, x0: .05, x1: .062, hub: .06, lip: .055, bolts: 24 },
  { name: 'Lâmina 12', price: 3100, minRep: 2200, n: 12, w0: .02, w1: .016, x0: .02, x1: .004, tw: .62, hub: .055 },
  { name: 'Cinco Pétalas', price: 3400, minRep: 2800, n: 5, w0: .07, w1: .125, x0: .03, x1: .012, hub: .05 },
  { name: 'Rali 7', price: 3800, minRep: 3500, n: 7, w0: .05, w1: .06, x0: .022, x1: .01, hub: .075, lip: .012 },
  { name: 'Bloco Autobahn', price: 4600, minRep: 4500, n: 5, w0: .1, w1: .13, x0: .012, x1: .004, hub: .07 },
  { name: 'Cruz Dupla', price: 5400, minRep: 6000, n: 10, w0: .017, w1: .013, x0: .036, x1: .004, y: .13, hub: .052, deep: .026 },
  { name: 'Raio Clássico', price: 6200, minRep: 7500, n: 24, w0: .006, w1: .006, x0: .02, x1: .03, cross: .5, hub: .045, lip: .02 },
  { name: 'Disco Aéreo', price: 7400, minRep: 9000, n: 20, w0: .03, w1: .048, x0: .01, x1: .006, tw: .3, hub: .09 },
  { name: 'Vértice', price: 8800, minRep: 12000, n: 5, w0: .05, w1: .02, x0: .045, x1: .003, y: .3, hub: .05, deep: .034 },
];
/** Rodas de fábrica citadas pelas fichas (S.wheel.style). */
export const STOCK_RIMS = {
  calota: { n: 12, w0: .02, w1: .034, x0: .006, x1: .012, hub: .1, lip: .01, flat: .014 }, orbital: { n: 8, w0: .05, w1: .07, x0: .016, x1: .008, hub: .06 }, aco: { n: 8, w0: .062, w1: .075, x0: .03, x1: .034, hub: .085, lip: .035 }, ralada: { n: 5, w0: .062, w1: .085, x0: .03, x1: .02, hub: .07, lip: .025, chrome: 1 },
  esporte5: { n: 5, w0: .055, w1: .04, x0: .03, x1: .004, hub: .055 }, estrela6: { n: 6, w0: .042, w1: .036, x0: .026, x1: .004, hub: .055 }, duplo7: { n: 7, w0: .018, w1: .016, x0: .026, x1: .004, pair: .06, hub: .055 }, dez: { n: 10, w0: .026, w1: .02, x0: .03, x1: .004, hub: .055 }, turbo: { n: 5, w0: .045, w1: .05, x0: .028, x1: .004, hub: .05, tw: .18 }, cinco: { n: 5, w0: .04, w1: .024, x0: .04, x1: .003, hub: .05, y: .2, deep: .03 }, furo: { n: 5, w0: .11, w1: .15, x0: .02, x1: .008, hub: .08 }, proto: { n: 9, w0: .018, w1: .012, x0: .046, x1: .003, hub: .045, y: .2, deep: .03, lock: 1 },
};

function spoke(G, D, a, R, xf, col, hi, o = {}) { // raio de seção trapezoidal do cubo ao aro
  const r0 = D.hub * .8, r1 = R - .004, st = hi ? D.tw || D.deep ? 5 : 3 : 2, loops = [], dp = D.flat || .024; for (let i = 0; i < st; i++) { const t = i / (st - 1), r = r0 + (r1 - r0) * t, an = a + (o.a1 ?? 0) * (D.y ? Math.max(0, t - .35) / .65 : t) + (D.tw || 0) * t * t, w = D.w0 + (D.w1 - D.w0) * t, x = xf - (D.x0 + (D.x1 - D.x0) * (D.deep ? t ** 2.4 : t)), off = o.off || 0, c = Math.cos(an), s = Math.sin(an), q = (u, d) => [x - d, c * r - s * (u + off), s * r + c * (u + off)]; loops.push(hi ? [q(-w / 2, dp), q(w / 2, dp), q(w / 2, .006), q(w * .34, 0), q(-w * .34, 0), q(-w / 2, .006)] : [q(-w / 2, dp), q(w / 2, dp), q(w * .4, 0), q(-w * .4, 0)]); }
  G.loft(loops, { col, deg: 30, caps: false, closed: true });
}
/** G recebe a roda centrada na origem. d: desenho; R/w: pneu; rim: raio do aro (m); side ±1; lod 0|1; blur: disco borrado. */
export function addWheel(G, { d, R, w, rim, color, lod = 0, blur = false, at = [0, 0, 0], side = 1 }) {
  if (lod === 2) { G.lathe([at[0] - w / 2, at[1], at[2]], [1, 0, 0], [[R * .7, 0], [R * .97, .01], [R * .97, w - .01], [rim * .94, w], [rim * .88, w - .015], [0, w - .03]], 10, { col: color, deg: 35 }); return; } // longe: pneu e calota em 100 triângulos
  const hi = lod === 0, seg = hi ? 22 : 12, T = new Geo(), xf = w / 2 - .006, rc = d.chrome ? [.8, .8, .82] : color, lip = d.lip || .006, r2 = rim - .014; T.mir = false; T.to('w');
  const ring = (prof, col, deg = 40) => T.lathe([0, 0, 0], [1, 0, 0], prof, seg, { col, deg }); const h = w / 2;
  ring([[rim, -h + .012], [(rim + R) / 2, -h - .003], [R - .018, -h + .006]], WALL); ring([[R - .018, -h + .006], [R, -h + .024], [R, h - .024], [R - .018, h - .006]], TYRE); ring([[R - .018, h - .006], [(rim + R) / 2, h + .003], [rim + .004, h - .004]], WALL);
  if (hi) for (const k of [-.28, .28]) ring([[R + .0008, h * k - .005], [R + .0008, h * k + .005]], [.003, .003, .003]);
  ring([[rim + .006, h - .004], [rim + .002, h + .002], [rim - .008, h - .002], [r2, h - .012], [r2 - .006, h - lip - .02]], d.chrome || d.lip > .03 ? [.82, .82, .84] : rc); ring([[r2 - .006, h - lip - .02], [r2 - .02, 0], [r2 - .022, -h + .02]], DARK); ring([[r2 - .022, -h + .03], [0, -h + .03]], [.008, .008, .009]);
  const rd = Math.min(.175, rim * .76); ring([[rd, -.032], [rd, -.012], [rd * .52, -.011], [rd * .5, .004], [0, .006]], blur ? DISC : (p) => Math.hypot(p[1], p[2]) < rd * .55 ? [.12, .12, .13] : DISC, 30);
  if (blur) { const cov = t => Math.min(.75, d.n * (d.pair || d.y || d.cross ? 1.7 : 1) * (d.w0 + (d.w1 - d.w0) * t) / (TAU * (d.hub + (rim - d.hub) * t))), prof = []; for (let i = 0; i <= 5; i++) { const t = 1 - i / 5; prof.push([d.hub * .8 + (r2 - d.hub * .8) * t, xf - d.x0 - (d.x1 - d.x0) * t - .01]); } ring(prof, p => { const t = Math.max(0, Math.min(1, (Math.hypot(p[1], p[2]) - d.hub) / (rim - d.hub))), c = cov(t), k = 1 + .16 * Math.sin(t * 19); return rc.map(x => (x * c + .03 * (1 - c)) * k); }, 180); }
  else for (let i = 0; i < d.n; i++) { const a = i / d.n * TAU + Math.PI / 2; if (d.pair) for (const s of [-1, 1]) spoke(T, d, a, r2, xf, rc, hi, { off: s * d.pair / 2 }); else if (d.y) for (const s of [-1, 1]) spoke(T, d, a, r2, xf, rc, hi, { a1: s * d.y }); else if (d.cross) for (const s of [-1, 1]) spoke(T, d, a, r2, xf, rc, hi && d.n < 20, { a1: s * d.cross }); else spoke(T, d, a, r2, xf, rc, hi); }
  const hx = xf - d.x0; T.lathe([0, 0, 0], [1, 0, 0], [[d.hub, hx - .03], [d.hub, hx - .004], [d.hub * .9, hx + .001], [d.hub * .5, hx + .002], [d.hub * .46, hx + .009], [d.hub * .38, hx + .012], [0, hx + .012]], hi ? 18 : 8, { col: p => Math.hypot(p[1], p[2]) < d.hub * .44 ? rc.map(x => x * .45 + .02) : rc, deg: 35 });
  if (hi && !blur) { if (!d.lock) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; T.lathe([hx - .004, Math.cos(a) * d.hub * .7, Math.sin(a) * d.hub * .7], [1, 0, 0], [[.007, 0], [.007, .011], [0, .012]], 5, { col: [.5, .5, .52], deg: 30 }); } else T.lathe([hx, 0, 0], [1, 0, 0], [[.032, 0], [.028, .03], [0, .032]], 6, { col: [.6, .05, .03], deg: 30 }); for (let i = 0; i < (d.bolts || 0); i++) { const a = i / d.bolts * TAU; T.lathe([xf - d.x1 + .002, Math.cos(a) * (r2 - .012), Math.sin(a) * (r2 - .012)], [1, 0, 0], [[.0045, 0], [0, .005]], 4, { col: [.75, .7, .55] }); } }
  const c = T.c, map = []; for (let i = 0; i < c.r.length; i++) map.push(G.v([at[0] + c.p[i * 3] * side, at[1] + c.p[i * 3 + 1], at[2] + c.p[i * 3 + 2] * side], [c.n[i * 3] * side, c.n[i * 3 + 1], c.n[i * 3 + 2] * side], [c.c[i * 4], c.c[i * 4 + 1], c.c[i * 4 + 2]], lod === 2 ? .8 : 1)); for (let t = 0; t < c.i1.length; t++) G.c.i1.push(map[c.i1[t]]);
}
export const rimRadius = (S, size) => Math.min(S.wheel.r * .81, S.wheel.r * (S.wheel.rim || .66) + size * .0135);
export const rimDesign = (S, id) => id ? RIM_DESIGNS[id] || RIM_DESIGNS[1] : STOCK_RIMS[S.wheel.style] || STOCK_RIMS.esporte5;
/** Malhas de roda de um carro: { front, rear } (rear = eixo inteiro). custom: { rims, rimColor, rimSize }. */
export function wheelMeshes(S, custom, lod, blur) {
  const d = rimDesign(S, custom.rims), rim = rimRadius(S, custom.rimSize || 0), color = hexToLinear(!custom.rims && S.wheel.color ? S.wheel.color : custom.rimColor || '#c9ccd2'), wf = S.wheel.w, wr = S.wheel.wr || wf, o = { d, R: S.wheel.r, rim, color, lod, blur }, F = new Geo(), A = new Geo(); F.mir = A.mir = false; F.to('w'); A.to('w');
  addWheel(F, { ...o, w: wf }); const x = wheelX(S, 1); addWheel(A, { ...o, w: wr, at: [x, 0, 0], side: 1 }); addWheel(A, { ...o, w: wr, at: [-x, 0, 0], side: -1 }); return { front: F.finish(null).w, rear: A.finish(null).w };
}
/** Meia-bitola visual do eixo i (0 dianteiro, 1 traseiro). */
export const wheelX = (S, i) => S.track / 2 + (S.wheel.out?.[i] || 0);
