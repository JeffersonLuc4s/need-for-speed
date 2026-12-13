// Geometria dos glifos: formas fechadas de retas e quadráticas, somadas e subtraídas em ordem,
// resolvidas por um booleano exato sobre as curvas (sem achatar em polígono).
const EPS = 1e-9, SNAP = .02, SIDE = .04;
const lerp = (a, b, t) => a + (b - a) * t;
const near = (a, b, e = SNAP) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e;

/** Pontos [x, y, on?] (on = 1 por padrão; 0 = ponto de controle) → segmentos { p, c, q }. */
export function contour(points) {
  const pts = points.map(([x, y, on = 1]) => ({ x, y, on }));
  const full = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]; full.push(a);
    if (!a.on && !b.on) full.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: 1 });
  });
  const start = full.findIndex(p => p.on), ring = [...full.slice(start), ...full.slice(0, start)], segs = [];
  for (let i = 0; i < ring.length;) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (b.on) { segs.push({ p: [a.x, a.y], c: null, q: [b.x, b.y] }); i++; }
    else { const d = ring[(i + 2) % ring.length]; segs.push({ p: [a.x, a.y], c: [b.x, b.y], q: [d.x, d.y] }); i += 2; }
  }
  return segs.filter(s => !near(s.p, s.q, 1e-6));
}
export const poly = (...pts) => contour(pts);

/** Retângulo com cantos próprios. Canto: número | [rx, ry] | { c: [cx, cy] } (chanfro). `a` = tensão: .41 círculo, .6 quase quadrado. */
export function rrect(x0, y0, x1, y1, r = 0, a = .5) {
  const corner = Array.isArray(r) || typeof r === 'number' ? { tl: r, tr: r, br: r, bl: r } : { tl: 0, tr: 0, br: 0, bl: 0, ...r };
  const out = [];
  // sentido horário com y para cima: tl → tr → br → bl
  const put = (x, y, ux, uy, vx, vy, k) => { // entra pela direção u, sai pela v (ambas apontam do canto para dentro das arestas)
    const ch = k?.c; const [rx, ry] = ch ? (Array.isArray(ch) ? ch : [ch, ch]) : Array.isArray(k) ? k : [k, k];
    if (!rx || !ry) { out.push([x, y]); return; }
    const ru = ux ? rx : ry, rv = vx ? rx : ry;
    out.push([x + ux * ru, y + uy * ru]);
    if (!ch) out.push([x + ux * ru * (1 - a), y + uy * ru * (1 - a), 0], [x + vx * rv * (1 - a), y + vy * rv * (1 - a), 0]);
    out.push([x + vx * rv, y + vy * rv]);
  };
  put(x0, y1, 0, -1, 1, 0, corner.tl); put(x1, y1, -1, 0, 0, -1, corner.tr);
  put(x1, y0, 0, 1, -1, 0, corner.br); put(x0, y0, 1, 0, 0, 1, corner.bl);
  return contour(out);
}
export const ellipse = (cx, cy, rx, ry, a = .4142) => rrect(cx - rx, cy - ry, cx + rx, cy + ry, [rx, ry], a);

const mapSeg = (s, f) => ({ ...s, p: f(s.p), c: s.c && f(s.c), q: f(s.q) });
export const mapSegs = (segs, f) => segs.map(s => mapSeg(s, f));

/** Glifo em construção: lista ordenada de somas e subtrações. */
export class Shape {
  constructor() { this.ops = []; }
  add(...cs) { for (const c of cs) this.ops.push({ add: true, segs: c }); return this; }
  sub(...cs) { for (const c of cs) this.ops.push({ add: false, segs: c }); return this; }
  /** Incorpora outra forma já resolvida, transformada por [a b c d e f] (x' = ax + cy + e). */
  use(other, [a, b, c, d, e, f] = [1, 0, 0, 1, 0, 0]) {
    const resolved = other instanceof Shape ? other.resolve() : other;
    const fn = ([x, y]) => [a * x + c * y + e, b * x + d * y + f];
    this.ops.push({ add: true, segs: resolved.flatMap(k => mapSegs(k, fn)) }); return this;
  }
  resolve() { return resolve(this.ops); }
}

const at = (s, t) => s.c
  ? [lerp(lerp(s.p[0], s.c[0], t), lerp(s.c[0], s.q[0], t), t), lerp(lerp(s.p[1], s.c[1], t), lerp(s.c[1], s.q[1], t), t)]
  : [lerp(s.p[0], s.q[0], t), lerp(s.p[1], s.q[1], t)];
const deriv = (s, t) => s.c
  ? [2 * lerp(s.c[0] - s.p[0], s.q[0] - s.c[0], t), 2 * lerp(s.c[1] - s.p[1], s.q[1] - s.c[1], t)]
  : [s.q[0] - s.p[0], s.q[1] - s.p[1]];
/** Trecho [t0, t1] de um segmento. */
function sub(s, t0, t1) {
  const p = at(s, t0), q = at(s, t1);
  if (!s.c) return { ...s, p, q };
  const d = deriv(s, t0), k = (t1 - t0) / 2;
  return { ...s, p, c: [p[0] + d[0] * k, p[1] + d[1] * k], q };
}
const box = s => { const c = s.c || s.p; return [Math.min(s.p[0], s.q[0], c[0]), Math.min(s.p[1], s.q[1], c[1]), Math.max(s.p[0], s.q[0], c[0]), Math.max(s.p[1], s.q[1], c[1])]; };
const apart = (a, b, e = SNAP) => a[0] > b[2] + e || b[0] > a[2] + e || a[1] > b[3] + e || b[1] > a[3] + e;

/** Extremos internos no eixo k (0 = x, 1 = y). */
function extrema(s, k) {
  if (!s.c) return [];
  const a = s.p[k] - s.c[k], den = a - (s.c[k] - s.q[k]);
  const t = Math.abs(den) < EPS ? -1 : a / den;
  return t > 1e-4 && t < 1 - 1e-4 ? [t] : [];
}

/** Número de voltas de uma forma em torno do ponto. */
function winding(mono, x, y) {
  let w = 0;
  for (const s of mono) {
    const y0 = s.p[1], y1 = s.q[1];
    const up = y0 <= y && y < y1, down = y1 <= y && y < y0;
    if (!up && !down) continue;
    let t;
    if (!s.c) t = (y - y0) / (y1 - y0);
    else { let lo = 0, hi = 1; for (let i = 0; i < 46; i++) { t = (lo + hi) / 2; if ((at(s, t)[1] < y) === up) lo = t; else hi = t; } }
    if (at(s, t)[0] > x) w += up ? 1 : -1;
  }
  return w;
}
const monotone = s => { const t = extrema(s, 1)[0]; return t === undefined ? [s] : [sub(s, 0, t), sub(s, t, 1)]; };

function paramOnLine(s, p) {
  const dx = s.q[0] - s.p[0], dy = s.q[1] - s.p[1], L = dx * dx + dy * dy;
  const t = ((p[0] - s.p[0]) * dx + (p[1] - s.p[1]) * dy) / L;
  return Math.abs((p[0] - s.p[0]) * dy - (p[1] - s.p[1]) * dx) / Math.sqrt(L) < SNAP && t > 0 && t < 1 ? t : null;
}
function intersect(a, b, ta, tb) {
  if (apart(box(a), box(b))) return;
  if (!a.c && !b.c) {
    const r = [a.q[0] - a.p[0], a.q[1] - a.p[1]], s = [b.q[0] - b.p[0], b.q[1] - b.p[1]];
    const den = r[0] * s[1] - r[1] * s[0], scale = Math.hypot(...r) * Math.hypot(...s);
    for (const p of [b.p, b.q]) { const t = paramOnLine(a, p); if (t !== null) ta.push(t); }
    for (const p of [a.p, a.q]) { const t = paramOnLine(b, p); if (t !== null) tb.push(t); }
    if (Math.abs(den) < 1e-7 * scale) return;
    const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1];
    const t = (dx * s[1] - dy * s[0]) / den, u = (dx * r[1] - dy * r[0]) / den;
    if (t > -1e-6 && t < 1 + 1e-6 && u > -1e-6 && u < 1 + 1e-6) { ta.push(t); tb.push(u); }
    return;
  }
  if (a.c && b.c && ((near(a.p, b.p) && near(a.q, b.q)) || (near(a.p, b.q) && near(a.q, b.p))) && near(a.c, b.c)) return;
  if (!a.c || !b.c) { // reta × quadrática
    const [l, q, tl, tq] = a.c ? [b, a, tb, ta] : [a, b, ta, tb];
    const nx = l.q[1] - l.p[1], ny = l.p[0] - l.q[0], f = p => (p[0] - l.p[0]) * nx + (p[1] - l.p[1]) * ny, L = nx * nx + ny * ny;
    const d0 = f(q.p), d1 = f(q.c), d2 = f(q.q), A = d0 - 2 * d1 + d2, B = 2 * (d1 - d0), C = d0;
    const roots = [];
    if (Math.abs(A) < 1e-7 * Math.sqrt(L)) { if (Math.abs(B) > EPS) roots.push(-C / B); }
    else { let D = B * B - 4 * A * C; if (D > -1e-6 * L) { D = Math.sqrt(Math.max(0, D)); roots.push((-B + D) / (2 * A), (-B - D) / (2 * A)); } }
    for (const t of roots) {
      if (t < -1e-6 || t > 1 + 1e-6) continue;
      const p = at(q, t), u = ((p[0] - l.p[0]) * -ny + (p[1] - l.p[1]) * nx) / L;
      if (u > -1e-6 && u < 1 + 1e-6) { tl.push(u); tq.push(t); }
    }
    return;
  }
  const seen = [];
  (function rec(a0, a1, b0, b1, depth) {
    const sa = sub(a, a0, a1), sb = sub(b, b0, b1);
    if (seen.length > 8 || apart(box(sa), box(sb), 1e-4)) return;
    if (depth > 22) { const p = at(a, (a0 + a1) / 2); if (!seen.some(o => near(o, p, .05))) { seen.push(p); ta.push((a0 + a1) / 2); tb.push((b0 + b1) / 2); } return; }
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2;
    rec(a0, am, b0, bm, depth + 1); rec(am, a1, b0, bm, depth + 1); rec(a0, am, bm, b1, depth + 1); rec(am, a1, bm, b1, depth + 1);
  })(0, 1, 0, 1, 0);
}

/** Resolve as operações em contornos simples, sem sobreposição, com o preenchido à direita (convenção TrueType). */
export function resolve(ops) {
  const shapes = ops.map(o => ({ add: o.add, mono: o.segs.flatMap(monotone) }));
  const inside = (x, y) => shapes.reduce((v, s) => winding(s.mono, x, y) ? s.add : v, false);
  let id = 0; const segs = ops.flatMap(o => o.segs.map(s => ({ ...s, id: id++ })));
  const cuts = segs.map(() => [0, 1]);
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) intersect(segs[i], segs[j], cuts[i], cuts[j]);

  const verts = [];
  const vertex = p => { let i = verts.findIndex(v => near(v, p, SNAP * 2)); if (i < 0) i = verts.push(p) - 1; return i; };
  for (const s of segs) { vertex(s.p); vertex(s.q); }
  const pieces = new Map();
  segs.forEach((s, i) => {
    const ts = cuts[i].map(t => Math.min(1, Math.max(0, t))).sort((x, y) => x - y);
    let last = 0, a = vertex(s.p);
    for (const t of ts) {
      if (t - last < 1e-7) continue;
      const b = vertex(at(s, t)); if (b === a) continue;
      const piece = { ...sub(s, last, t), t0: last, t1: t, a, b }, m = at(piece, .5), d = deriv(piece, .5), L = Math.hypot(...d);
      const ox = d[1] / L * SIDE, oy = -d[0] / L * SIDE; // direita do percurso
      const right = inside(m[0] + ox, m[1] + oy), left = inside(m[0] - ox, m[1] - oy);
      if (right !== left) {
        const e = right ? piece : { ...piece, p: piece.q, q: piece.p, a: b, b: a, t0: t, t1: last };
        e.p = verts[e.a]; e.q = verts[e.b];
        pieces.set(`${e.a}>${e.b}@${Math.round(m[0] * 8)},${Math.round(m[1] * 8)}`, e);
      }
      last = t; a = b;
    }
  });
  // trechos iguais vindos de formas diferentes podem cair em células vizinhas da chave
  const list = []; for (const e of pieces.values()) if (!list.some(o => o.a === e.a && o.b === e.b && near(at(o, .5), at(e, .5), .2))) list.push(e);

  const out = new Map(); for (const e of list) (out.get(e.a) ?? out.set(e.a, []).get(e.a)).push(e);
  const loops = [];
  for (const first of list) {
    if (first.used) continue;
    const loop = []; let e = first;
    while (e && !e.used) {
      e.used = true; loop.push(e);
      const din = deriv(e, 1), options = (out.get(e.b) || []).filter(o => !o.used);
      e = options.sort((x, y) => turn(din, deriv(x, 0)) - turn(din, deriv(y, 0)))[0];
    }
    if (loop[0].a !== loop.at(-1).b) throw new Error(`contorno aberto em ${loop.at(-1).q} → ${loop[0].p}`);
    loops.push(tidy(loop));
  }
  return loops.filter(l => Math.abs(area(l)) > 2);
}
const turn = (u, v) => Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); // mais negativo = vira mais à direita

function tidy(loop) {
  let segs = loop.map(s => ({ p: s.p, c: s.c, q: s.q, id: s.id, t0: s.t0, t1: s.t1 })), changed = true;
  while (changed && segs.length > 2) {
    changed = false;
    for (let i = 0; i < segs.length; i++) {
      const j = (i + 1) % segs.length, a = segs[i], b = segs[j];
      if (!a.c && !b.c) {
        const d = [b.q[0] - a.p[0], b.q[1] - a.p[1]], L = Math.hypot(...d);
        const off = Math.abs((a.q[0] - a.p[0]) * d[1] - (a.q[1] - a.p[1]) * d[0]) / L;
        const fwd = (a.q[0] - a.p[0]) * (b.q[0] - b.p[0]) + (a.q[1] - a.p[1]) * (b.q[1] - b.p[1]) > 0;
        if (off < .05 && fwd) { segs[i] = { ...a, q: b.q }; segs.splice(j, 1); changed = true; break; }
      } else if (a.c && b.c && a.id === b.id && Math.abs(a.t1 - b.t0) < 1e-6) {
        const k = (b.t1 - a.t0) / (a.t1 - a.t0);
        segs[i] = { ...a, c: [a.p[0] + (a.c[0] - a.p[0]) * k, a.p[1] + (a.c[1] - a.p[1]) * k], q: b.q, t1: b.t1 }; segs.splice(j, 1); changed = true; break;
      }
    }
  }
  return segs;
}
/** Área com sinal: negativa = horário (preenchido), positiva = furo. */
export function area(segs) {
  let a = 0; const cross = (p, q) => p[0] * q[1] - q[0] * p[1];
  for (const s of segs) a += s.c ? (2 * cross(s.p, s.c) + 2 * cross(s.c, s.q) + cross(s.p, s.q)) / 6 : cross(s.p, s.q) / 2;
  return a;
}

/** Aplica a inclinação e a escala, insere pontos nos extremos e arredonda. Devolve contornos de [x, y, on]. */
export function finish(contours, { slant = 0, pivot = 0, scale = 1, dx = 0 } = {}) {
  const fn = ([x, y]) => [(x + dx + (y - pivot) * slant) * scale, y * scale], round = p => [Math.round(p[0]), Math.round(p[1])];
  const out = [];
  for (const segs of contours) {
    const split = mapSegs(segs, fn).flatMap(s => {
      const ts = [0, ...extrema(s, 0), ...extrema(s, 1), 1].sort((a, b) => a - b).filter((t, i, l) => !i || t - l[i - 1] > .03);
      if (ts.at(-1) !== 1) ts[ts.length - 1] = 1;
      return ts.slice(1).map((t, i) => sub(s, ts[i], t));
    });
    let pts = split.flatMap(s => s.c ? [[...round(s.p), 1], [...round(s.c), 0]] : [[...round(s.p), 1]]);
    pts = pts.filter((p, i) => { const n = pts[(i + 1) % pts.length]; return !(p[0] === n[0] && p[1] === n[1] && p[2] && n[2]); });
    pts = pts.filter((p, i) => { // ponto sobre a curva implícito no TrueType
      const a = pts.at(i - 1), b = pts[(i + 1) % pts.length];
      return !(i && p[2] && !a[2] && !b[2] && a[0] + b[0] === 2 * p[0] && a[1] + b[1] === 2 * p[1]);
    });
    if (pts.length > 2) out.push(pts);
  }
  return out;
}

/** Pontos [x, y, on] → atributo `d` de SVG (y invertido). */
export function toPath(contours, { scale = 1, dx = 0, dy = 0, digits = 1 } = {}) {
  const n = v => String(+v.toFixed(digits)), P = (x, y) => `${n(x * scale + dx)} ${n(-y * scale + dy)}`;
  return contours.map(c => contour(c)).map(segs => `M${P(...segs[0].p)}` + segs.map(s => s.c ? `Q${P(...s.c)} ${P(...s.q)}` : `L${P(...s.q)}`).join('') + 'Z').join('');
}
/** Amostra o perfil: menor e maior x ocupado em cada faixa de altura (para espacejamento automático). */
export function profile(contours, ys) {
  const left = ys.map(() => Infinity), right = ys.map(() => -Infinity), step = ys[1] - ys[0];
  for (const segs of contours) for (const s of segs) {
    const n = s.c ? 24 : Math.max(2, Math.ceil(Math.abs(s.q[1] - s.p[1]) / step * 3));
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(s, i / n), k = Math.round((y - ys[0]) / step);
      if (k >= 0 && k < ys.length) { left[k] = Math.min(left[k], x); right[k] = Math.max(right[k], x); }
    }
  }
  return { left, right };
}
