// Peças que alteram a própria carroceria: cada kit transforma a ficha antes da construção, então tudo continua encaixado em qualquer carro.
import { bump, curve, sstep } from './surface.js';

const F = (S, x, y, r, o = {}) => { const b = S.kitF || { y0: .2, y1: .46, w: .72 }, Y = t => b.y0 + (b.y1 - b.y0) * t; return { at: 'f', p: x.map((v, i) => [v * b.w, Y(y[i]), r?.[i]]), ...o }; };
const FRONT = {
  2: S => [F(S, [0, .5, .58, .52, 0], [.95, .95, .6, .1, .04], [0, .03, .03, .04, 0], { t: 'grille', tex: 'hex', depth: .05, r: .03 }), F(S, [.72, .98, 1, .8], [.72, .78, .3, .2], null, { t: 'duct', depth: .07, r: .03, units: [{ p: [(S.kitF?.w || .72) * .88, (S.kitF?.y0 || .2) + ((S.kitF?.y1 || .46) - (S.kitF?.y0 || .2)) * .5], r: .036, t: 'proj' }] })],
  3: S => [F(S, [0, .42, .56, .44, 0], [.9, .9, .5, .06, .06], [0, .02, .02, .02, 0], { t: 'grille', tex: 'hex', depth: .05 }), F(S, [.74, .8, .84, .78], [.95, .95, .1, .05], null, { t: 'duct', depth: .06, r: .012 }), F(S, [.9, .96, .99, .94], [.95, .95, .15, .1], null, { t: 'duct', depth: .06, r: .012 })],
  4: S => [F(S, [0, .66, .78, .7, 0], [.98, .98, .62, .04, .02], [0, .03, .03, .04, 0], { t: 'grille', tex: 'hex', depth: .07 }), F(S, [.86, 1.02, 1.03, .9], [.9, .86, .12, .1], null, { t: 'duct', depth: .08, r: .02 })],
  5: S => [F(S, [0, .34, .48, .3, 0], [1.02, 1.02, .4, .0, -.02], [0, .05, .05, .05, 0], { t: 'grille', tex: 'hex', depth: .07 }), F(S, [.6, .96, 1.02, .66], [.66, .88, .24, .08], null, { t: 'grille', tex: 'slat', depth: .07, r: .04 })],
};
const R = (S, x, y, o) => { const b = S.kitR || { y0: .24, y1: .46, w: .7 }; return { at: 'r', p: x.map((v, i) => [v * b.w, b.y0 + (b.y1 - b.y0) * y[i]]), ...o }; };
const REAR = {
  2: S => [R(S, [0, .6, .66, 0], [.62, .62, -.1, -.1], { t: 'satin', r: .02 })],
  3: S => [R(S, [0, .46, .52, 0], [.66, .66, -.1, -.1], { t: 'satin', r: .02 }), R(S, [.76, 1, .98, .8], [.8, .9, .2, .1], { t: 'duct', depth: .06, r: .02 })],
  4: S => [R(S, [0, .8, .9, 0], [.74, .74, -.1, -.1], { t: 'satin', r: .02 }), R(S, [.9, 1.02, 1.02, .94], [1.1, 1.1, .3, .25], { t: 'duct', depth: .06, r: .012 })],
};
/** Quanto cada para-choque avança e desce: [para fora, para baixo]. */
const OUT_F = [[0, 0], [.008, .012], [.03, .035], [.022, .03], [.03, .02], [.045, .035]], OUT_R = [[0, 0], [.006, .01], [.015, .02], [.028, .03], [.02, .015]], OUT_S = [[0, 0], [0, 0], [.035, .04], [.012, .03], [.02, .025], [.025, .03]];

export function applyKit(S0, P = {}) {
  const bf = P.bumperF || 0, br = P.bumperR || 0, sk = P.skirts || 0, hood = P.hood || 0; if (!(bf || br || sk || hood || P.spoiler || P.roof)) return S0;
  const S = { ...S0, zones: [...S0.zones || []], top: [...S0.top || []], humps: [...S0.humps || []], bulge: [...S0.bulge || []], rows: S0.rows.map(r => r.slice()) }, fa = -S.wb / 2, ra = S.wb / 2, yb = curve(S0.yb), F0 = S0.flare || { a: [0, 0], w: .14 };
  const [fo, fd] = OUT_F[bf], [ro, rd] = OUT_R[br], [so, sd] = OUT_S[sk]; S.yb = z => yb(z) - (z < fa ? fd : z > ra ? rd : sd);
  S.rows.slice(0, 2).forEach((r, k) => { r[2] -= fo * (k ? 1 : .8); r[3] -= fd * (k ? .4 : 1); r[4] -= ro * (k ? 1 : .8); r[5] -= rd * (k ? .4 : 1); });
  if (FRONT[bf]) S.zones = [...S.zones.filter(z => z.kit !== 'f'), ...FRONT[bf](S).map(z => ({ ...z, kit: 'f' }))]; if (REAR[br]) S.zones = [...S.zones.filter(z => z.kit !== 'r'), ...REAR[br](S).map(z => ({ ...z, kit: 'r' }))];
  if (bf > 1) S.trim = (S.trim || []).filter(t => t.kit !== 'f'); if (br > 1) S.trim = (S.trim || []).filter(t => t.kit !== 'r'); if (sk > 1) S.trim = (S.trim || []).filter(t => t.kit !== 's');
  if (so) S.bulge.push({ z: 0, w: S.wb * .62, y: yb(0) + .05, h: .16, a: so });
  if (sk === 4) { S.flare = { a: F0.a.map(a => a + .05), w: .085, sharp: 1 }; S.wheel = { ...S.wheel, out: [.035, .04] }; S.rivets = 1; } else if (sk === 5) { S.flare = { a: F0.a.map((a, i) => a + .045 + i * .012), w: .24 }; S.wheel = { ...S.wheel, out: [.032, .042] }; }
  const zn = S.nose + S.rows[S.rows.length - 1][2], zw = S.gh.wb, zc = S.hoodAt?.[0] ?? (zn + zw) / 2, L = (zw - zn) / 2; if (hood && S.midEngine) return S;
  if (hood === 1 || hood === 4) S.humps.push({ z: [zn, zw], a: z => .032 * sstep(zn + .12, zc, z) * (1 - sstep(zw - .12, zw - .02, z)), f: u => 1 - sstep(.3, .46, u) }); if (hood === 2 || hood === 5) S.humps.push({ z: [zn, zw], a: z => .012 * sstep(zn + .1, zc, z) * (1 - sstep(zw - .1, zw, z)), f: u => 1 - sstep(.34, .5, u) });
  if (hood === 3) { S.humps.push({ z: [zn, zw], a: z => .02 * bump((z - zc) / L), f: u => bump((u - .48) / .3) }); S.top.push({ t: 'vent', p: [[.2, zc - .02], [.44, zc - .12], [.46, zc + .12], [.24, zc + .2]], r: .03 }); }
  return S;
}
