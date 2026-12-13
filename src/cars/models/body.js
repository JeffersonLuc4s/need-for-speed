// Construtor de carroceria: ficha paramétrica (specs.js, npc.js) → malhas por material.
// Duas cintas (carroceria baixa e cabine) + duas chapas (capô/tampa e teto), recortadas por triangulação com restrições.
import { trimmed, borders, roundPoly, offsetPoly } from './cdt.js';
import { curve, bump, sstep, Wrap, capNormal } from './surface.js';
import { Geo } from './geo.js';
import { swatchUV, atlasBox, ATLAS } from './atlas.js';

const PLASTIC = [.02, .021, .024], RUBBER = [.012, .012, .013], PIT = [.006, .006, .007], STEEL = [.55, .56, .58], GREY = [.2, .2, .22];
const lin = (a, b, t) => a + (b - a) * t;
const dedupe = a => [...a].sort((x, y) => x - y).filter((x, i, b) => !i || x - b[i - 1] > 1e-3);

/** Funções de forma derivadas da ficha (também usadas para apoiar peças sobre a lataria). */
export function shapeOf(S) {
  const W = curve(S.W), ys = curve(S.ys), yc = curve(S.yc), yb = curve(S.yb), rows = S.rows.map(r => ({ h: r[0], d: curve(r[1]), f: [S.nose + r[2], r[3]], r: [S.tail - r[4], r[5]], hard: !!r[6] })), top = rows[rows.length - 1], p = S.crown || 2.4, fa = -S.wb / 2, ra = S.wb / 2;
  const wTop = z => W(z) - top.d(z), humps = (S.humps || []).map(h => ({ ...h, a: curve(h.a) }));
  const cap = (x, z) => { const u = Math.min(1.2, Math.abs(x) / wTop(z)); let y = ys(z) + (yc(z) - ys(z)) * (1 - u ** p); for (const h of humps) if (z > h.z[0] && z < h.z[1]) y += h.a(z) * (h.u ? bump((u - h.u) / h.w) : h.f(u)); return y; };
  const F = S.flare || { a: [0, 0], w: .14 }, R = S.arch.r, yw = S.wheel.r + (S.arch.dy || 0);
  const push = (x, y, z) => { let d = 0; for (let i = 0; i < 2; i++) { const zc = i ? ra : fa, a = F.a[i]; if (!a) continue; const q = Math.hypot(z - zc, Math.max(0, y - yw)) - R[i]; if (q < F.w) d += a * (F.sharp ? 1 - sstep(F.w * .7, F.w, q) : 1 - sstep(0, F.w, q)) * sstep(S.nose + .12, S.nose + .4, z) * (1 - sstep(S.tail - .4, S.tail - .12, z)); } for (const b of S.bulge || []) d += b.a * bump((z - b.z) / b.w) * bump((y - b.y) / b.h); return d; };
  const ca = S.ca, low = new Wrap({ H: S.Hd || .62, bow: S.bow, bowR: S.bowR, lid: cap, push, rows: rows.map((r, k) => ({ v: r.h, hard: r.hard, f: r.f, r: r.r, zf: S.zf, zr: S.zr, x: z => W(z) - r.d(z), y: r.y || (z => { const b = yb(z); return b + r.h * (ys(z) - b); }), a: [pick(ca[0], k), pick(ca[2], k)], b: [pick(ca[1], k), pick(ca[3], k)] })) });
  const g = S.gh, wr = curve(g.wr), yr = curve(g.yr), roof = (x, z) => yr(z) - g.crown * Math.min(1.1, Math.abs(x) / wr(z)) ** 2.3, rail = g.rail || [.04, .055], inset = curve(g.inset ?? .03), gc = g.ca || [.8, .6, .8, .6], foot = (x, z) => cap(x, z) - .006;
  const x0 = z => wTop(z) - inset(z), x2 = z => wr(z) + rail[0], y2 = z => roof(wr(z), z) - rail[1], hf = g.head || [.07, .07], mid = (a, b, d) => z => (a(z) + b(z)) / 2 + d, yw0 = cap(0, g.wb), yr0 = cap(0, g.rb);
  const R0 = { v: 0, f: [g.wb, yw0], r: [g.rb, yr0], zf: g.ap[0], zr: g.cp[0], x: x0, y: z => cap(x0(z), z) }, R2 = { v: .88, f: [g.wt[0], g.wt[1]], r: [g.rt[0], g.rt[1]], zf: g.ap[1], zr: g.cp[1], x: x2, y: y2 }, R3 = { v: 1, f: [g.wt[0] + hf[0], 0], r: [g.rt[0] - hf[1], 0], zf: g.ap[1] + (g.zh ?? .05), zr: g.cp[1] - (g.zh ?? .05), x: wr, y: z => roof(wr(z), z) };
  const zf1 = lin(g.ap[0], g.ap[1], .5), zr1 = lin(g.cp[0], g.cp[1], .5) + (g.cm || 0), k1 = z => (z - zf1) / (zr1 - zf1), at0 = z => lin(g.ap[0], g.cp[0], k1(z)), at2 = z => lin(g.ap[1], g.cp[1], k1(z));
  const R1 = { v: .45, f: [lin(g.wb, g.wt[0], .5) - (g.bf ?? .015), lin(yw0, g.wt[1], .5) + (g.bf ?? .015)], r: g.rm || [lin(g.rb, g.rt[0], .5) + (g.br ?? .015), lin(yr0, g.rt[1], .5) + (g.br ?? .015)], zf: zf1, zr: zr1, x: z => lin(x0(at0(z)), x2(at2(z)), .5) + (g.barrel ?? .015), y: z => lin(R0.y(at0(z)), y2(at2(z)), .5) };
  const up = new Wrap({ H: g.H || .5, lid: roof, foot, bow: 0, rows: [R0, R1, R2, R3].map(r => ({ ...r, a: [gc[0], gc[2]], b: [gc[1], gc[3]] })) });
  return { W, ys, yc, yb, wTop, cap, roof, low, up, fa, ra, yw, x0, dims: { length: S.tail - S.nose, width: 2 * (Math.max(...[0, .2, .4, .6, .8, 1].map(t => W(lin(S.zf, S.zr, t)))) + Math.max(...F.a)), height: S.height ?? yr(g.yr.reduce((a, b) => b[1] > a[1] ? b : a)[0]), front: -S.nose, rear: S.tail } };
}
const pick = (a, k) => Array.isArray(a) ? a[Math.min(k, a.length - 1)] : a;

export function buildCar(S, { lod = 0 } = {}) {
  const X = shapeOf(S), { low, up, cap, roof, fa, ra, yw } = X, G = new Geo(), hi = lod === 0, fine = hi && !S.lite, far = lod === 2, gap = fine ? .016 : hi ? .03 : far ? .12 : .05, box = atlasBox(X.dims), anchors = { exhausts: [], headlights: [], taillights: [], plate: [0, .6, S.tail] };
  const aoLow = (x, y, z) => { let a = lin(.5, 1, sstep(.08, .5, y)); for (let i = 0; i < 2; i++) a *= lin(.72, 1, sstep(0, .1, Math.hypot(z - (i ? ra : fa), y - yw) - S.arch.r[i])); return a; };
  const tint = { black: ['dark', PLASTIC], rubber: ['dark', RUBBER], pit: ['dark', PIT], steel: ['chrome', STEEL], chrome: ['chrome', [.8, .81, .83]], body: ['paint'], paint: ['paint'], gloss: ['paint', 0, 'black'], silver2: ['chrome', [.7, .71, .73]], satin: ['paint', 0, 'satin'], red: ['paint', 0, 'red'], smoke: ['paint', 0, 'smoke'], amber: ['paint', 0, 'amber'], white: ['paint', 0, 'white'], tail: ['tail'], head: ['head'], rev: ['paint', 0, 'white'], glass: ['glass'], lens: ['lens'] };
  const aim = t => { const e = tint[t]; G.to(e[0]); return e; };

  /** Emite uma cinta triangulada. skip: regiões tratadas à parte. shift(p, n) desloca o vértice (relevos de região). */
  function emit(W, m, skip, seams) {
    const N = m.pts.length, sv = m.pts.map(p => [W.uns(p[0]), p[1] / W.H]), memo = new Map(), n = [0, 0, 0];
    for (let t = 0; t < m.tag.length; t++) {
      const tag = m.tag[t]; if (skip(tag)) continue; const e = aim(tag), ids = [m.tris[t * 3], m.tris[t * 3 + 1], m.tris[t * 3 + 2]], s = (sv[ids[0]][0] + sv[ids[1]][0] + sv[ids[2]][0]) / 3, v = (sv[ids[0]][1] + sv[ids[1]][1] + sv[ids[2]][1]) / 3, b = W.band(v), lo = W.bands[b], hiV = W.bands[b + 1];
      let reg = 0, uv = null; if (e[0] === 'paint') { if (e[2]) uv = swatchUV(e[2]); else { W.n(s, v, n, lo, hiV); reg = n[1] > .72 ? 2 : Math.abs(n[0]) > Math.abs(n[2]) ? 1 : n[2] < 0 ? 3 : 4; } }
      const out = ids.map(i => { const k = ((i * 6 + b) * 8 + reg) * 16 + (e[2] ? 1 + Object.keys(tint).indexOf(tag) % 15 : 0), mk = e[0] + k; let q = memo.get(mk); if (q === undefined) { const p = W.p(sv[i][0], sv[i][1]); if (p[0] < 1e-6) p[0] = 0; W.n(sv[i][0], sv[i][1], n, lo, hiV); q = G.v(p, n, e[1] || undefined, W === low ? aoLow(...p) : 1, uv ? 5 : reg, uv?.[0], uv?.[1]); memo.set(mk, q); if (e[0] === 'paint' && seams(sv[i][1])) G.seam(q); } return q; }); G.tri(out[0], out[2], out[1]);
      if (tag === 'rev' && hi) { G.to('rev'); G.tri(...[0, 2, 1].map(j => { const q = sv[ids[j]], p = W.p(q[0], q[1]); W.n(q[0], q[1], n, lo, hiV); return G.v(p.map((x, a) => x + n[a] * .002), n); })); }
    }
  }
  const dom = (W, r, outline) => { // pontos da ficha → domínio da cinta
    if (r.c) { const [cx, cy, rx, ry = rx] = r.c, n = hi ? 20 : 10, o = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; o.push(outline(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)); } return o; }
    return roundPoly(r.p.map(p => [...outline(p[0], p[1]), p[2] ?? (p[0] === 0 && r.at !== 's' ? 0 : undefined)]), r.r ?? .02, .1, hi ? 3 : 1);
  };
  const clampS = (W, pl) => { const M = W.sig(3); return pl.map(p => [Math.max(0, Math.min(M, p[0])), p[1]]); };

  // ---------- carroceria baixa ----------
  const long = Math.max(1, (S.tail - S.nose) / 5), nF = fine ? 11 : hi ? 8 : far ? 3 : 6, nR = fine ? 9 : hi ? 6 : far ? 3 : 5, sides = [], step = (fine ? .15 : hi ? .24 : far ? .7 : .34) * long; for (const [i, zc] of [[0, fa], [1, ra]]) for (const k of hi ? [-1, -.8, -.45, 0, .45, .8, 1] : [-1, 0, 1]) sides.push(zc + S.arch.r[i] * k * 1.06); for (let z = S.zf; z < S.zr; z += step) sides.push(z); sides.push(S.zr);
  const zs = dedupe(sides.filter(z => z >= S.zf && z <= S.zr)).filter((z, i, a) => z === S.zf || z === S.zr || !i || z - a[i - 1] > step * .35), sL = []; for (let i = 0; i <= nF; i++) sL.push(i / nF); for (const z of zs) if (z > S.zf + 1e-3 && z < S.zr - 1e-3) sL.push(1 + (z - S.zf) / (S.zr - S.zf)); for (let i = 0; i <= nR; i++) sL.push(2 + i / nR);
  let vL = low.t.slice(); if (fine) { const e = []; for (let i = 0; i + 1 < vL.length; i++) if (vL[i + 1] - vL[i] > .12) e.push((vL[i] + vL[i + 1]) / 2); vL.push(...e); } vL = dedupe(vL);
  const outer = []; for (const s of sL) outer.push(low.d(s, 0)); for (const v of vL.slice(1, -1)) outer.push(low.d(3, v)); for (const s of [...sL].reverse()) outer.push(low.d(s, 1)); for (const v of vL.slice(1, -1).reverse()) outer.push(low.d(0, v));
  const regs = [], cuts = [], sideV = (z, y) => { const s = 1 + (z - S.zf) / (S.zr - S.zf); let a = -.4, b = 1.1; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; low.p(s, c)[1] < y ? a = c : b = c; } return low.d(s, (a + b) / 2); };
  for (const [i, zc] of [[0, fa], [1, ra]]) { const R = S.arch.r[i], q = 2 / (pick(S.arch.n || 2, i)), n = hi ? 16 : far ? 5 : 8, pl = [], yb = X.yb(zc) - .06, cut = S.arch.cut?.[i]; for (let k = 0; k <= n; k++) { const a = Math.PI * k / n, c = Math.cos(a), s = Math.sin(a); let y = yw + R * Math.abs(s) ** q; if (cut) y = Math.min(y, cut); pl.push(sideV(zc + R * Math.sign(c) * Math.abs(c) ** q, y)); } pl.push(sideV(zc - R, yb), sideV(zc + R, yb)); regs.push({ name: 'arch' + i, poly: pl }); }
  const list = (S.zones || []).filter(r => hi || !r.hi && !(far && (r.kit || r.at === 's' || r.t === 'rev' || r.t === 'amber'))); for (const r of list) {
    const f = r.at === 'r' ? (x, y) => low.d(...low.rear(x, y)) : r.at === 's' ? (z, y) => low.d(...low.side(z, y)) : (x, y) => low.d(...low.front(x, y)), poly = clampS(low, dom(low, r, f)), id = cuts.length; if (r.seal) regs.push({ name: r.sealTag || 'gloss', poly: clampS(low, offsetPoly(poly, r.seal)) });
    const deep = { lamp: 1, grille: 1, duct: 1 }[r.t]; const name = deep ? (hi ? 'cut' + id : r.t === 'lamp' ? 'head' : 'pit') : r.t; if (deep && hi) cuts.push({ ...r, name }); regs.push({ name, poly });
    if (r.core) regs.push({ name: r.core[1] || 'tail', poly: clampS(low, offsetPoly(poly, -r.core[0])) }); if (r.t === 'lamp' && !hi) cuts.push(r);
  }
  const lines = low.rows.filter(r => r.hard).map(r => sL.map(s => low.d(s, r.v))), grid = []; for (const s of sL) for (const v of vL) grid.push(low.d(s, v));
  if (hi && S.flare?.sharp) for (const [i, zc] of [[0, fa], [1, ra]]) if (S.flare.a[i] > .02) for (const k of [.68, .84, 1.02]) for (let j = 1; j < 16; j++) { const a = Math.PI * j / 16, R = S.arch.r[i] + S.flare.w * k, y = yw + R * Math.sin(a); if (y < X.ys(zc) - .03) grid.push(sideV(zc + R * Math.cos(a), y)); } // anéis: o degrau do alargador precisa de vértices próprios
  const mL = trimmed(outer, regs, lines, grid, gap); emit(low, mL, t => t.startsWith('arch') || t.startsWith('cut'), v => v > .9999);
  const P = (m, W, i) => W.p(W.uns(m.pts[i][0]), m.pts[i][1] / W.H);

  // caixas de roda: lábio + forro
  for (const [i, zc] of [[0, fa], [1, ra]]) {
    const E = borders(mL, 'arch' + i), lip = S.arch.lip ?? .03, xi = S.track / 2 - S.wheel.w * .5 - .13, at = (p, x, k = 0) => [x, p[1] + k * (p[1] - yw) / S.arch.r[i], p[2] + k * (p[2] - zc) / S.arch.r[i]];
    for (const [a, b] of E) { const A = P(mL, low, a), B = P(mL, low, b); if (A[1] < X.yb(A[2]) - .03 && B[1] < X.yb(B[2]) - .03 || mL.pts[a][1] < 1e-6 && mL.pts[b][1] < 1e-6) continue; const C = at(A, A[0] - lip), D = at(B, B[0] - lip), h = [0, yw - (A[1] + B[1]) / 2, zc - (A[2] + B[2]) / 2], nrm = p => { const l = Math.hypot(yw - p[1], zc - p[2]) || 1; return [0, (yw - p[1]) / l, (zc - p[2]) / l]; };
      S.arch.black ? aim('black') : G.to('paint'); const q = [A, B, D, C].map((p, k) => G.v(p, nrm(p), S.arch.black ? PLASTIC : undefined, .55, S.arch.black ? 0 : 1)); const ux = [B[1] - A[1], B[2] - A[2]], s = -ux[1] * h[1] + ux[0] * h[2]; s > 0 ? (G.tri(q[0], q[1], q[2]), G.tri(q[0], q[2], q[3])) : (G.tri(q[0], q[2], q[1]), G.tri(q[0], q[3], q[2]));
      G.to('dark'); const C2 = at(A, A[0] - lip, .02), D2 = at(B, B[0] - lip, .02), E2 = at(A, xi, .02), F2 = at(B, xi, .02); G.quad(C, D, D2, C2, [1, 0, 0], PIT, .4); G.quad(C2, D2, F2, E2, h, PIT, .5); G.quad(E2, F2, [xi, X.yb(zc), B[2]], [xi, X.yb(zc), A[2]], [1, 0, 0], PIT, .3); }
  }
  // rebaixos: faróis, grades, dutos
  const lampDir = r => r.dir || (r.at === 'r' ? [0, 0, -1] : r.at === 's' ? [-.94, 0, .34] : [-.12, 0, 1]);
  if (hi) for (const r of cuts) {
    const dir = lampDir(r), dp = r.depth ?? (r.t === 'lamp' ? .055 : r.t === 'grille' ? .03 : .09), mv = (p, d) => [p[0] + dir[0] * d, p[1] + dir[1] * d, p[2] + dir[2] * d], wall = r.wall || (r.t === 'lamp' ? 'steel' : 'pit'), back = r.back || (r.t === 'lamp' ? 'black' : 'pit');
    for (const [a, b, c] of borders(mL, r.name)) { const A = P(mL, low, a), B = P(mL, low, b), C = P(mL, low, c); if (A[0] < 1e-4 && B[0] < 1e-4) continue; const e = aim(wall); G.quad(A, B, mv(B, dp), mv(A, dp), [C[0] - (A[0] + B[0]) / 2, C[1] - (A[1] + B[1]) / 2, C[2] - (A[2] + B[2]) / 2], e[1], .6, e[2] ? 5 : 0, e[2] ? Array(4).fill(swatchUV(e[2])) : undefined); }
    const n = [0, 0, 0]; let cx = 0, cy = 0, cz = 0, k = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9, zb = 0; for (let t = 0; t < mL.tag.length; t++) if (mL.tag[t] === r.name) {
      const ids = [0, 2, 1].map(j => mL.tris[t * 3 + j]), e = aim(r.fill ? 'head' : back), tex = r.tex && G.c.name === 'dark', q = ids.map(i => { const s = low.uns(mL.pts[i][0]), v = mL.pts[i][1] / low.H, p = low.p(s, v); low.n(s, v, n); cx += p[0]; cy += p[1]; cz += p[2]; k++; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); const o = mv(p, dp), a = r.at === 's' ? p[2] - S.nose : p[0], u = tex ? detailUV(r.tex, a, p[1]) : e[2] ? swatchUV(e[2]) : null; return G.v(o, n, tex ? [.03, .03, .033] : e[1] || undefined, r.t === 'duct' ? .25 : .8, u ? 5 : 0, u?.[0], u?.[1]); }); G.tri(...q);
      if (r.t === 'lamp' && r.lens !== false) { G.to('lens'); G.tri(...ids.map(i => { const s = low.uns(mL.pts[i][0]), v = mL.pts[i][1] / low.H; return G.v(low.p(s, v), low.n(s, v, n)); })); }
    }
    cx /= k; cy /= k; cz /= k; if (r.t === 'lamp') (r.at === 'r' ? anchors.taillights : anchors.headlights).push([cx, cy, cz]);
    for (const u of r.units || []) lampUnit(r, u, dir, dp); if (r.bars) for (let i = 1; i <= r.bars; i++) { const y = lin(y0, y1, i / (r.bars + 1)), pth = []; const inv = r.at === 'r' ? (x, y) => low.rear(x, y) : (x, y) => low.front(x, y); for (let j = 0; j <= 6; j++) { const x = lin(Math.max(0, x0), x1 - .012, j / 6), [s, v] = inv(x, y); pth.push(mv(low.p(s, v), dp * .25)); } aim(r.barTag || 'black'); const t = r.barH || .008; G.mir = true; G.sweep(pth, [[-.006, -t], [-.006, t], [.012, t], [.012, -t]], { col: tint[r.barTag || 'black'][1], deg: 20, reg: 0, ...(tint[r.barTag]?.[0] === 'paint' ? { uv: () => tint[r.barTag][2] ? [5, ...swatchUV(tint[r.barTag][2])] : [3, 0, 0] } : {}) }); }
  } else for (const r of cuts) if (r.t === 'lamp') { const c = r.c || r.p.reduce((a, p) => [a[0] + p[0] / r.p.length, a[1] + p[1] / r.p.length], [0, 0]), [s, v] = r.at === 's' ? low.side(c[0], c[1]) : low.front(c[0], c[1]); anchors.headlights.push(low.p(s, v)); }
  function lampUnit(r, u, dir, dp) { // refletor + projetor/bulbo de um farol
    const [s, v] = r.at === 's' ? low.side(u.p[0], u.p[1]) : r.at === 'r' ? low.rear(u.p[0], u.p[1]) : low.front(u.p[0], u.p[1]), p = low.p(s, v), R = u.r, d = u.d ?? dp * .55, ax = r.ax || (r.at === 'r' ? [.05, 0, 1] : [.12, .02, -1]), c = [p[0] + dir[0] * d, p[1] + dir[1] * d, p[2] + dir[2] * d], lit = r.at === 'r' ? 'tail' : 'head';
    if (u.t === 'bar') { const q = u.q.map(a => { const [s2, v2] = r.at === 's' ? low.side(a[0], a[1]) : r.at === 'r' ? low.rear(a[0], a[1]) : low.front(a[0], a[1]), o = low.p(s2, v2); return [o[0] + dir[0] * d * .5, o[1] + dir[1] * d * .5, o[2] + dir[2] * d * .5]; }); G.to(lit); G.tube(q, u.r, { seg: 5 }); return; }
    G.to('chrome'); G.lathe(c, ax, [[R * 1.06, -.01], [R * 1.06, .012], [R * .95, .014], [R * .86, -.004]], hi ? 16 : 8, { col: u.ring || [.75, .76, .78], deg: 50 }); G.to(lit); const k = u.t === 'proj' ? .5 : .12; G.lathe(c, ax, [[R * .88, -.006], [R * .72, R * k * .55], [R * .4, R * k * .9], [0, R * k]], hi ? 14 : 8, { deg: 60 });
  }

  // ---------- chapas (capô, base da cabine, tampa) e assoalho ----------
  const edge = sL.map(s => low.p(s, 1)), plan = edge.map(p => [p[0] < 1e-6 ? 0 : p[0], p[2]]), zN = plan[0][1], zT = plan[plan.length - 1][1], nz = Math.ceil((zT - zN) / (fine ? .16 : hi ? .26 : far ? .8 : .4) / long), outC = plan.slice(); for (let i = nz - 1; i > 0; i--) outC.push([0, lin(zN, zT, i / nz)]);
  const sU = []; for (let i = 0; i <= (fine ? 8 : hi ? 6 : far ? 2 : 4); i++) sU.push(i / (fine ? 8 : hi ? 6 : far ? 2 : 4)); const nm = fine ? 13 : hi ? 9 : far ? 3 : 6; for (let i = 1; i < nm; i++) sU.push(1 + i / nm); for (let i = 0; i <= (fine ? 8 : hi ? 6 : far ? 2 : 4); i++) sU.push(2 + i / (fine ? 8 : hi ? 6 : far ? 2 : 4));
  const base = sU.map(s => up.p(s, 0)), hole = base.map(p => [Math.max(0, p[0] - .02), p[2]]), gC = []; hole[0][1] += .02; hole[hole.length - 1][1] -= .02; hole[0][0] = hole[hole.length - 1][0] = 0; for (let i = 1; i < hole.length - 1; i++) { const c = (S.gh.wb + S.gh.rb) / 2; hole[i][1] += (c - hole[i][1]) * .02; }
  const cr = [{ name: 'hole', poly: hole }]; if (S.cowl !== 0 && hi) { const k = S.cowl ?? .07, a = sU.filter(s => s < 1.01).map(s => up.p(s, 0)); cr.unshift({ name: 'black', poly: [...a.map(p => [Math.max(0, p[0] - (p[0] > .02 ? .015 : 0)), p[2] - k]), ...a.reverse().map(p => [Math.max(0, p[0]), p[2] + .01])] }); }
  for (const r of S.top || []) if (hi || !r.hi) { const pl = r.c ? Array.from({ length: 16 }, (_, i) => [r.c[0] + Math.cos(i / 8 * Math.PI) * r.c[2], r.c[1] + Math.sin(i / 8 * Math.PI) * (r.c[3] || r.c[2])]) : roundPoly(r.p, r.r ?? .02, .12, hi ? 3 : 1); cr.push({ name: r.t, poly: pl.map(p => [Math.max(0, p[0]), p[1]]), z: r }); }
  for (let i = 0; i <= nz; i++) { const z = lin(zN, zT, i / nz), w = X.wTop(z); for (const u of fine ? [0, .18, .36, .54, .7, .83, .94] : hi ? [0, .3, .6, .85] : far ? [0, .6] : [0, .45, .8]) gC.push([u * w, z]); }
  const sheet = (m, f, reg, skip, seam) => { const memo = new Map(), n = [0, 0, 0]; for (let t = 0; t < m.tag.length; t++) { const tag = m.tag[t]; if (skip(tag)) continue; const e = aim(tag === 'vent' ? 'pit' : tag), q = [0, 2, 1].map(j => { const i = m.tris[t * 3 + j], k = tag + i; let id = memo.get(k); if (id === undefined) { const p = m.pts[i], u = e[2] ? swatchUV(e[2]) : tag === 'vent' ? detailUV('slat', p[0], p[1] + 5) : null; capNormal(f, p[0], p[1], n); id = G.v([p[0], f(p[0], p[1]), p[1]], n, e[1] || undefined, tag === 'vent' ? .6 : 1, u ? 5 : reg, u?.[0], u?.[1]); memo.set(k, id); if (e[0] === 'paint') seam(i, id); } return id; }); G.tri(...q); } };
  const mC = trimmed(outC, cr, [], gC, gap); sheet(mC, cap, 2, t => t === 'hole', (i, id) => i < plan.length && G.seam(id));
  { // assoalho
    const bot = sL.map(s => low.p(s, 0)), pl = bot.map(p => [Math.max(0, p[0]), p[2]]), out = pl.slice(); for (let i = 5; i > 0; i--) out.push([0, lin(pl[0][1], pl[pl.length - 1][1], i / 6)]); const xi = S.track / 2 - S.wheel.w * .5 - .13, w = [fa, ra].map((zc, i) => ({ name: null, poly: [[xi, zc - S.arch.r[i]], [2, zc - S.arch.r[i]], [2, zc + S.arch.r[i]], [xi, zc + S.arch.r[i]]] })), m = trimmed(out, w, [], [], .05, 'pit'), by = new Map(bot.map((p, i) => [i, p[1]]));
    G.to('dark'); const id = m.pts.map((p, i) => G.v([p[0], by.get(i) ?? X.yb(Math.max(S.zf, Math.min(S.zr, p[1]))), p[1]], [0, -1, 0], PIT, .25)); for (let t = 0; t < m.tag.length; t++) G.tri(id[m.tris[t * 3]], id[m.tris[t * 3 + 1]], id[m.tris[t * 3 + 2]]);
  }

  // ---------- cabine ----------
  const g = S.gh, vU = fine ? [0, .22, .45, .67, .88, .95, 1] : hi ? [0, .45, .88, .95, 1] : far ? [0, .88, 1] : [0, .45, .88, 1], oU = []; for (const s of sU) oU.push(up.d(s, 0)); for (const v of vU.slice(1, -1)) oU.push(up.d(3, v)); for (const s of [...sU].reverse()) oU.push(up.d(s, 1)); for (const v of vU.slice(1, -1).reverse()) oU.push(up.d(0, v));
  const sAt = (z, v) => { let a = .6, b = 2.4; for (let i = 0; i < 26; i++) { const c = (a + b) / 2; up.p(c, v)[2] < z ? a = c : b = c; } return (a + b) / 2; };
  const gl = g.glass || {}, gr = [], win = (poly, r, tag = 'glass') => { const pl = roundPoly(poly, r, .12, hi ? 3 : 1); if (hi && g.seal !== 0) gr.push({ name: g.sealTag || 'rubber', poly: clampS(up, offsetPoly(pl, g.seal ?? .014)) }); gr.push({ name: tag, poly: clampS(up, pl) }); };
  const wv = gl.v || [.05, .87], bv = gl.bv || wv, ws = gl.ws || [.9, .86], bs = gl.bs || [2.12, 2.16]; for (const b of g.black || []) gr.push({ name: b.t || 'gloss', poly: roundPoly(b.p.map(p => up.d(sAt(p[0], p[1]), p[1])), b.r ?? .01, .12, 1) });
  win([[0, wv[0] * up.H, 0], [up.sig(ws[0]), wv[0] * up.H], [up.sig(ws[1]), wv[1] * up.H], [0, wv[1] * up.H, 0]], .05); if (bs) win([[up.sig(3), bv[0] * up.H, 0], [up.sig(3), bv[1] * up.H, 0], [up.sig(bs[1]), bv[1] * up.H], [up.sig(bs[0]), bv[0] * up.H]], g.br2 ?? .05, gl.back || 'glass');
  for (const w of g.win) win(w.map(p => [...up.d(sAt(p[0], p[1]), p[1]), p[2]]), .03);
  for (const r of g.zones || []) gr.push({ name: r.t, poly: clampS(up, roundPoly(r.p.map(p => up.d(p[0], p[1])), r.r ?? .02, .12, 2)) });
  const gU = []; for (const s of sU) for (const v of vU) gU.push(up.d(s, v)); const mU = trimmed(oU, gr, [], gU, gap); emit(up, mU, () => false, v => v > .9999 || v < 1e-6);
  if (hi) { // forro interno: avesso das colunas e do teto
    const q = new Map(), n = [0, 0, 0]; G.to('dark'); const inn = i => { let k = q.get(i); if (k === undefined) { const s = up.uns(mU.pts[i][0]), v = mU.pts[i][1] / up.H, p = up.p(s, v); up.n(s, v, n); k = G.v(p.map((x, j) => Math.max(j ? -9 : 0, x - n[j] * .03)), n.map(x => -x), [.05, .05, .052], .6); q.set(i, k); } return k; };
    for (let t = 0; t < mU.tag.length; t++) if (mU.tag[t] !== 'glass') G.tri(inn(mU.tris[t * 3]), inn(mU.tris[t * 3 + 1]), inn(mU.tris[t * 3 + 2]));
    for (const [a, b, c] of borders(mU, 'glass')) { const s = i => [up.uns(mU.pts[i][0]), mU.pts[i][1] / up.H], A = up.p(...s(a)), B = up.p(...s(b)), C = up.p(...s(c)); if (A[0] < 1e-4 && B[0] < 1e-4) continue; const na = up.n(...s(a)), nb = up.n(...s(b)); G.quad(A, B, B.map((x, j) => x - nb[j] * .03), A.map((x, j) => x - na[j] * .03), [C[0] - A[0], C[1] - A[1], C[2] - A[2]], RUBBER, .7); }
  }
  // teto
  const top = sU.map(s => up.p(s, 1)), pT = top.map(p => [p[0] < 1e-6 ? 0 : p[0], p[2]]), oT = pT.slice(), a0 = pT[0][1], a1 = pT[pT.length - 1][1], nt = hi ? 7 : 3; for (let i = nt - 1; i > 0; i--) oT.push([0, lin(a0, a1, i / nt)]); const gT = []; for (let i = 0; i <= nt; i++) for (const u of hi ? [0, .3, .6, .85] : [.5]) { const z = lin(a0, a1, i / nt); gT.push([u * curve(g.wr)(z), z]); }
  const mT = trimmed(oT, (S.roofZones || []).map(r => ({ name: r.t, poly: roundPoly(r.p, r.r ?? .02, .15, 2).map(p => [Math.max(0, p[0]), p[1]]) })), [], gT, hi ? .02 : .06); sheet(mT, roof, 2, () => false, (i, id) => i < pT.length && G.seam(id));
  if (hi) { G.to('dark'); const id = mT.pts.map(p => G.v([p[0], roof(p[0], p[1]) - .03, p[1]], [0, -1, 0], [.05, .05, .052], .5)); for (let t = 0; t < mT.tag.length; t++) G.tri(id[mT.tris[t * 3]], id[mT.tris[t * 3 + 1]], id[mT.tris[t * 3 + 2]]); }

  // lanternas: âncora pelo centro da malha acesa
  if (!anchors.taillights.length && G.g.tail) { const p = G.g.tail.p; let a = [0, 0, 0]; for (let i = 0; i < p.length; i++) a[i % 3] += p[i] / (p.length / 3); anchors.taillights.push(a); }
  if (!anchors.headlights.length) anchors.headlights.push([X.wTop(S.zf) * .75, .65, S.nose + .05]);
  for (const k of ['headlights', 'taillights']) anchors[k] = anchors[k].flatMap(p => [p, [-p[0], p[1], p[2]]]);
  return { G, X, box, anchors, low, up, S, hi, far, aim, tint };
}

/** uv na textura de detalhes (grade colmeia, filetes, fibra): mosaicos de 0,64 m. */
export function detailUV(t, a, b) { const o = { hex: [0, 0], slat: [.5, 0], carbon: [0, .5] }[t], f = x => { x = Math.abs(x) % 1.28; return x > .64 ? 1.28 - x : x; }; return [o[0] + .004 + f(a) / .64 * .492, o[1] + .004 + f(b) / .64 * .492]; }
export const COLORS = { PLASTIC, RUBBER, PIT, STEEL, GREY };
export { ATLAS };
