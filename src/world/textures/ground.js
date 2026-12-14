// Pintores das camadas de piso e estrutura viária (dono: agente TERRA).
// Contrato: { nomeDaCamada: (size, rng) => HTMLCanvasElement | Uint8Array RGBA }. Alpha conforme texnames.js.
import { RNG } from '../../core/rng.js';
import { MARKS } from '../roads.js';

const clamp8 = v => v < 0 ? 0 : v > 255 ? 255 : v, mix = (a, b, t) => a + (b - a) * t, sat = v => v < 0 ? 0 : v > 1 ? 1 : v, step = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- ruído repetível em cache: [0,1], média ~.5 ----------
const cache = new Map();
/** Ruído fractal sem emenda: `cells` células na primeira oitava (cx por cy). */
function noise(n, cx, oct, seed, cy = cx, gain = .5) {
  const key = [n, cx, cy, oct, seed, gain].join(); let F = cache.get(key); if (F) return F; F = new Float32Array(n * n); const rng = new RNG(seed * 7919 + 13); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++, cx *= 2, cy *= 2, amp *= gain) {
    if (cx > n || cy > n) break; tot += amp; const G = new Float32Array(cx * cy); for (let i = 0; i < G.length; i++) G[i] = rng.next(); const X0 = new Uint16Array(n), X1 = new Uint16Array(n), XT = new Float32Array(n); for (let x = 0; x < n; x++) { const f = x * cx / n, i = f | 0, t = f - i; X0[x] = i; X1[x] = (i + 1) % cx; XT[x] = t * t * (3 - 2 * t); }
    for (let y = 0, k = 0; y < n; y++) { const f = y * cy / n, j = f | 0, q = f - j, t = q * q * (3 - 2 * q), a = j * cx, b = (j + 1) % cy * cx; for (let x = 0; x < n; x++, k++) { const i = X0[x], l = X1[x], u = XT[x], p = G[a + i] + (G[a + l] - G[a + i]) * u, r = G[b + i] + (G[b + l] - G[b + i]) * u; F[k] += amp * (p + (r - p) * t); } }
  }
  for (let i = 0; i < F.length; i++) F[i] /= tot; cache.set(key, F); return F;
}
const white = n => { const key = 'w' + n; let F = cache.get(key); if (!F) { F = new Float32Array(n * n); const r = new RNG(99); for (let i = 0; i < F.length; i++) F[i] = r.next(); cache.set(key, F); } return F; };
/** Preenche pixel a pixel: f(x, y, i, o) grava o[0..3] = r,g,b,a em 0..255. */
function fill(n, f) { const d = new Uint8Array(n * n * 4), o = [0, 0, 0, 255]; for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { f(x, y, i, o); const k = i * 4; d[k] = clamp8(o[0]); d[k + 1] = clamp8(o[1]); d[k + 2] = clamp8(o[2]); d[k + 3] = clamp8(o[3]); } return d; }
/** Traço irregular sem emenda: multiplica a cor por `k` e move o alpha para `al`. */
function crack(d, n, rng, x, y, ang, len, w, k, al, wander = .35, branch = .04) {
  for (let s = 0; s < len; s++) {
    ang += (rng.next() - .5) * wander; x += Math.cos(ang); y += Math.sin(ang); const r = Math.max(.6, w * (.6 + .6 * rng.next()));
    for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) { const q = Math.hypot(i, j) / r; if (q > 1) continue; const p = (((y + j | 0) % n + n) % n * n + ((x + i | 0) % n + n) % n) * 4, t = (1 - q * q) * .85; for (let c = 0; c < 3; c++) d[p + c] = Math.min(255, d[p + c] * mix(1, k, t)); d[p + 3] = mix(d[p + 3], al, t); }
    if (rng.next() < branch && len - s > 12) crack(d, n, rng, x, y, ang + (rng.chance(.5) ? 1 : -1) * rng.range(.5, 1.3), (len - s) * .5, w * .8, k, al, wander, 0);
  }
}
/** Mancha macia: aproxima a cor de `c` com força `f` e o alpha de `al`. */
function stain(d, n, rng, N, x, y, rx, ry, c, f, al) { for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) { const px = ((x + i | 0) % n + n) % n, py = ((y + j | 0) % n + n) % n, k = py * n + px, q = 1 - Math.hypot(i / rx, j / ry) + (N[k] - .5) * 1.1; if (q <= 0) continue; const t = Math.min(1, q * 1.6) * f, p = k * 4; d[p] = mix(d[p], c[0], t); d[p + 1] = mix(d[p + 1], c[1], t); d[p + 2] = mix(d[p + 2], c[2], t); d[p + 3] = mix(d[p + 3], al, t); } }
function paint(n, draw) { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(n / 512, n / 512); draw(g); return c; }
const pixels = (c, n) => c.getContext('2d').getImageData(0, 0, n, n).data;

// ---------- asfaltos e pisos ----------
function asphalt(n, rng, base, o) {
  const A = noise(n, 4, 5, 1), B = noise(n, 8, 4, 2), G = noise(n, 128, 2, 3), W = white(n);
  const d = fill(n, (x, y, i, p) => {
    const g = (W[i] - .5) * o.grain + (G[i] - .5) * o.agg, q1 = W[(i * 7 + 331) % W.length], q2 = W[(i * 5 + 77) % W.length], stone = q1 > .93 ? o.stone * (.5 + (q1 - .93) * 14) : q2 < .085 ? -o.pit * (1.4 - q2 * 10) : 0, m = (A[i] - .5) * o.mottle, v = g + stone + m, dirt = (B[i] - .5) * 10;
    p[0] = base[0] + v + dirt * .7; p[1] = base[1] + v + dirt * .5; p[2] = base[2] + v; p[3] = 70 + 120 * step(.5, .72, A[i] + (G[i] - .5) * .25) + (W[i] - .5) * 40; // poças rasas nas baixadas
  });
  for (let k = 0; k < o.oil; k++) { const r = rng.range(8, 26); stain(d, n, rng, B, rng.next() * n, rng.next() * n, r | 0, r * rng.range(.8, 2.2) | 0, [base[0] * .52, base[1] * .52, base[2] * .55], .5, 190); }
  for (let k = 0; k < o.cracks; k++) crack(d, n, rng, rng.next() * n, rng.next() * n, rng.next() * 6.3, rng.range(60, o.len), o.cw, .5, 30);
  for (let k = 0; k < o.tar; k++) crack(d, n, rng, rng.next() * n, rng.next() * n, rng.next() * 6.3, rng.range(90, 260), 1.7, .76, 150, .2, 0); // trincas seladas com piche
  return d;
}
function slabs(n, rng, base, sl, o) { // concreto em placas com junta
  const A = noise(n, 4, 5, 11), G = noise(n, 64, 3, 12), W = white(n), tone = []; for (let i = 0; i < 16; i++) tone.push(rng.range(-9, 9)); const s = n / sl;
  const d = fill(n, (x, y, i, p) => {
    const ix = x / s | 0, iy = y / s | 0, e = Math.min(x % s, s - x % s, y % s, s - y % s), j = e < 1.6 ? -52 : e < 3 ? -16 : e < 14 ? -7 * (1 - e / 14) : 0, br = o.broom ? ((W[(y * 131 + (x >> 5)) % W.length] - .5) * 12) : 0, v = tone[(iy * 4 + ix) % 16] + (A[i] - .5) * 40 + (G[i] - .5) * 18 + (W[i] - .5) * 16 + br + j;
    p[0] = base[0] + v; p[1] = base[1] + v * .98; p[2] = base[2] + v * .94; p[3] = 60 + 90 * step(.52, .75, A[i]) + (j < -10 ? -30 : 0);
  });
  for (let k = 0; k < o.oil; k++) { const r = rng.range(10, 34) | 0; stain(d, n, rng, A, rng.next() * n, rng.next() * n, r, r * 1.5 | 0, [base[0] * .5, base[1] * .5, base[2] * .5], .45, 170); }
  for (let k = 0; k < o.cracks; k++) crack(d, n, rng, rng.next() * n, rng.next() * n, rng.next() * 6.3, rng.range(40, 150), 1.1, .55, 30); return d;
}
/** Peças assentadas: rows × cols deslocadas. f(u, v, cellRandom, i) → tom; arredonda e escurece o rejunte. */
function blocks(n, rng, cols, rows, o) {
  const N = noise(n, 8, 4, 21), W = white(n), R = new Float32Array(rows * cols * 2); for (let i = 0; i < R.length; i++) R[i] = rng.next();
  return fill(n, (x, y, i, p) => {
    const jy = o.jitter ? (N[i] - .5) * o.jitter : 0, v = (y + jy + n) % n / n * rows, r = v | 0, u = ((x + jy) / n * cols + (r & 1 ? o.shift || 0 : 0) + cols) % cols, c = u | 0, fu = u - c, fv = v - r, k = r * cols + c, pw = n / cols, ph = n / rows, e = Math.min(Math.min(fu, 1 - fu) * pw, Math.min(fv, 1 - fv) * ph), h = step(o.gap, o.gap + o.round, e), lit = (fv < .5 ? 1 : -1) * (1 - step(o.gap, o.gap + o.round * 2, e)) * o.bevel, col = o.color(R[k * 2], R[k * 2 + 1], x / n, y / n), t = (W[i] - .5) * o.grain + (N[i] - .5) * o.mottle + lit;
    for (let q = 0; q < 3; q++) p[q] = mix(o.grout[q] + t * .5, col[q] + t, h); p[3] = mix(26, o.gloss + (N[i] - .5) * 90, h);
  });
}
const gravelly = (n, base, o) => { const A = noise(n, 6, 5, 31), C = noise(n, 64, 2, 32), F = noise(n, 32, 3, 33), W = white(n); return fill(n, (x, y, i, p) => { const e = C[i] - C[(i + n * 2 + 2) % C.length], v = e * o.relief + (A[i] - .5) * o.mottle + (F[i] - .5) * o.mid + (W[i] - .5) * o.grain; p[0] = base[0] + v; p[1] = base[1] + v * o.g; p[2] = base[2] + v * o.b; p[3] = 255; }); };

// ---------- marcações viárias (recorte) ----------
function marks(n) {
  const c = paint(n, g => {
    g.fillStyle = '#fff'; const U = ([a, b, d, e]) => [a * 512, b * 512, (d - a) * 512, (e - b) * 512]; { const [x, , w] = U(MARKS.line); g.fillRect(x - 3, 0, w + 6, 512); }
    const arrow = (cell, parts) => { const [x, y, w, h] = U(cell); g.save(); g.translate(x, y); g.scale(w / 100, h / 100); const tri = p => { g.beginPath(); p.forEach(q => g.lineTo(...q)); g.fill(); }; if (parts.includes('a')) { g.fillRect(44, 34, 12, 64); tri([[50, 2], [70, 38], [30, 38]]); } if (parts.includes('d')) { g.fillRect(44, 46, 12, 52); g.fillRect(44, 46, 30, 9); tri([[96, 50], [70, 34], [70, 67]]); } if (parts.includes('e')) { g.fillRect(44, 46, 12, 52); g.fillRect(26, 46, 30, 9); tri([[4, 50], [30, 34], [30, 67]]); } g.restore(); };
    arrow(MARKS.ahead, 'a'); arrow(MARKS.left, 'e'); arrow(MARKS.right, 'd'); arrow(MARKS.aheadRight, 'ad'); arrow(MARKS.aheadLeft, 'ae');
    g.textAlign = 'center'; g.textBaseline = 'middle'; const txt = (s, cell, sx) => { const [x, y, w, h] = U(cell); g.save(); g.translate(x + w / 2, y + h / 2); g.font = '700 100px "Arial Narrow",Arial,sans-serif'; const m = g.measureText(s).width; g.scale(w * sx / m, h / 78); g.fillText(s, 0, 5); g.restore(); };
    for (let k = 0; k < 10; k++) txt(String(k), MARKS.digit(k), .82); txt('PARE', MARKS.stop, .94);
    { const [x, y, w, h] = U(MARKS.manhole), cx = x + w / 2, cy = y + h / 2; g.fillStyle = '#3a3a3c'; g.beginPath(); g.arc(cx, cy, w * .46, 0, 7); g.fill(); g.strokeStyle = '#19191a'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, w * .39, 0, 7); g.stroke(); g.strokeStyle = '#55544f'; g.lineWidth = 4; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(cx - 34, cy + k * 12); g.lineTo(cx + 34, cy + k * 12); g.stroke(); } g.fillStyle = '#6b6a64'; g.font = '700 17px Arial'; g.fillText('ÁGUAS P.R.', cx, cy); }
    { const [x, y, w, h] = U(MARKS.drain); g.fillStyle = '#4a4a48'; g.fillRect(x + 8, y + 2, w - 16, h - 4); g.fillStyle = '#0c0c0d'; for (let k = 0; k < 8; k++) g.fillRect(x + 20, y + 10 + k * 14, w - 40, 7); }
  });
  const d = new Uint8Array(pixels(c, n)), A = noise(n, 16, 4, 41), F = noise(n, 64, 2, 42), W = white(n), x0 = MARKS.rubber[0] * n, x1 = MARKS.rubber[2] * n, mx = [MARKS.manhole, MARKS.drain].map(r => r.map(v => v * n));
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const k = i * 4; if (x >= x0 - 2 && x <= x1 + 2) { const t = (x - x0) / (x1 - x0) * 2 - 1, a = 1 - t * t * .7 + (F[i] - .5) * .8 + (W[i] - .5) * .9; d[k] = d[k + 1] = d[k + 2] = 235; d[k + 3] = a > .72 ? 255 : 0; continue; }
    if (mx.some(r => x >= r[0] && x < r[2] && y >= r[1] && y < r[3])) { const v = (W[i] - .5) * 22 + (A[i] - .5) * 24; for (let c = 0; c < 3; c++) d[k + c] = clamp8(d[k + c] + v); continue; }
    const wear = A[i] * .62 + F[i] * .38 + (W[i] - .5) * .16; if (wear > .7) d[k + 3] = d[k + 3] * .25; const v = 238 - 50 * step(.45, .66, wear) + (W[i] - .5) * 14; d[k] = v; d[k + 1] = v * .99; d[k + 2] = v * .955; // tinta gasta
  }
  return d;
}

// ---------- placas de rodovia ----------
/** Folha `road_signs`: painéis 256×64 (2 × 5), placas 64×64 (8 × 2) e nomes de rua 128×32 (4 × 2). uv = [u0,v0,u1,v1]. */
const PANELS = [['CENTRO', 'Av. Central', '↑'], ['PONTE RUBRA', 'Porto Velho', '↗'], ['ORLA DOURADA', 'Av. Beira-Mar', '↑'], ['SERRA DO CORVO', 'Mirante', '↖'], ['BAIRRO NÉON', 'Av. Néon', '↗'], ['CAMPO VELHO', 'Aeroclube', '↗'], ['VILA ESPERANÇA', 'Av. Esperança', '↗'], ['AUTÓDROMO', 'Santa Rita', '↗'], ['RODOVIA DO CONTORNO', 'Todas as direções', '↑'], ['VIA EXPRESSA', 'Anel central', '↑']];
const SMALL = ['30', '50', '60', '80', '100', 'pare', 'pref', 'curvaD', 'curvaE', 'sinuosa', 'tunel', 'radar', 'pedestre', 'cruz', 'defesa', 'contorno'], PLATES = ['AV. CENTRAL', 'AV. NORTE', 'AV. NÉON', 'AV. BEIRA-MAR', 'AV. REPÚBLICA', 'AV. DO IPÊ', 'AV. DA MATRIZ', 'AV. SUL'];
const E = .003;
export const SIGN = {
  panel: k => { const c = k % 2, r = k >> 1; return [c / 2 + E, r / 8 + E, (c + 1) / 2 - E, (r + 1) / 8 - E]; },
  small: name => { const k = SMALL.indexOf(name), c = k % 8, r = k >> 3; return [c / 8 + E, (5 + r) / 8 + E, (c + 1) / 8 - E, (6 + r) / 8 - E]; },
  plate: way => { const k = ['av-central', 'av-norte', 'av-neon', 'beira-mar', 'av-republica', 'av-ipe', 'av-matriz', 'av-sul'].indexOf(way); return k < 0 ? null : [(k % 4) / 4 + E, 7 / 8 + (k >> 2) / 16 + E, (k % 4 + 1) / 4 - E, 7 / 8 + ((k >> 2) + 1) / 16 - E]; },
};
function roadSigns(n) {
  const c = paint(n, g => {
    const F = '"Giro Display",Bahnschrift,"Arial Narrow",Arial,sans-serif', rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }; g.textBaseline = 'middle';
    const fit = (s, x, y, w, px, al = 'left') => { g.textAlign = al; g.font = `700 ${px}px ${F}`; const m = g.measureText(s).width, k = Math.min(1, w / m); g.save(); g.translate(x, y); g.scale(k, 1); g.fillText(s, 0, 0); g.restore(); };
    PANELS.forEach(([a, b, ar], k) => { const x = k % 2 * 256, y = (k >> 1) * 64; g.fillStyle = k === 8 ? '#123f86' : '#0c5a37'; rr(x + 1, y + 1, 254, 62, 7); g.fill(); g.strokeStyle = '#f1f0e6'; g.lineWidth = 2.5; rr(x + 5, y + 5, 246, 54, 5); g.stroke(); g.fillStyle = '#f6f4ea'; fit(a, x + 14, y + 25, 182, 28); fit(b, x + 14, y + 47, 182, 15); fit(ar, x + 226, y + 34, 40, 44, 'center'); });
    SMALL.forEach((s, k) => {
      const x = k % 8 * 64, y = 320 + (k >> 3) * 64, cx = x + 32, cy = y + 32; g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
      const poly = (r, m, rot) => { g.beginPath(); for (let i = 0; i < m; i++) g.lineTo(cx + r * Math.cos(rot + i / m * 6.2832), cy + r * Math.sin(rot + i / m * 6.2832)); g.closePath(); }, warn = () => { poly(31, 4, 0); g.fillStyle = '#f2b518'; g.fill(); poly(27, 4, 0); g.strokeStyle = '#15130c'; g.lineWidth = 2.2; g.stroke(); g.fillStyle = g.strokeStyle = '#15130c'; g.lineWidth = 5; };
      if (/^\d/.test(s)) { g.fillStyle = '#c81e22'; g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill(); g.fillStyle = '#f3f1e8'; g.beginPath(); g.arc(cx, cy, 23, 0, 7); g.fill(); g.fillStyle = '#141414'; fit(s, cx, cy + 2, 37, 32, 'center'); }
      else if (s === 'pare') { poly(31, 8, Math.PI / 8); g.fillStyle = '#f3f1e8'; g.fill(); poly(28, 8, Math.PI / 8); g.fillStyle = '#c01a1f'; g.fill(); g.fillStyle = '#f6f4ea'; fit('PARE', cx, cy + 2, 46, 24, 'center'); }
      else if (s === 'pref') { g.beginPath(); g.moveTo(x + 3, y + 8); g.lineTo(x + 61, y + 8); g.lineTo(cx, y + 59); g.closePath(); g.fillStyle = '#c81e22'; g.fill(); g.beginPath(); g.moveTo(x + 16, y + 15); g.lineTo(x + 48, y + 15); g.lineTo(cx, y + 44); g.closePath(); g.fillStyle = '#f3f1e8'; g.fill(); }
      else if (s === 'defesa') { g.beginPath(); g.rect(x + 12, y + 2, 40, 60); g.clip(); g.fillStyle = '#f2b518'; g.fillRect(x + 12, y + 2, 40, 60); g.fillStyle = '#15130c'; for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(x + 12, y + 4 + i * 20); g.lineTo(x + 52, y + 26 + i * 20); g.lineTo(x + 52, y + 37 + i * 20); g.lineTo(x + 12, y + 15 + i * 20); g.fill(); } }
      else if (s === 'contorno') { g.fillStyle = '#f3f1e8'; rr(x + 8, y + 4, 48, 56, 12); g.fill(); g.fillStyle = '#123f86'; rr(x + 11, y + 7, 42, 50, 10); g.fill(); g.fillStyle = '#f3f1e8'; fit('PR', cx, y + 20, 34, 16, 'center'); fit('015', cx, y + 40, 36, 22, 'center'); }
      else { warn(); const m = p => { g.beginPath(); p.forEach(q => g.lineTo(cx + q[0], cy + q[1])); g.stroke(); }, head = (a, b, t) => { g.save(); g.translate(cx + a, cy + b); g.rotate(t); g.beginPath(); g.moveTo(0, -8); g.lineTo(7, 4); g.lineTo(-7, 4); g.fill(); g.restore(); };
        if (s === 'curvaD') { m([[-5, 15], [-5, 2], [3, -5]]); head(7, -8, .85); } else if (s === 'curvaE') { m([[5, 15], [5, 2], [-3, -5]]); head(-7, -8, -.85); } else if (s === 'sinuosa') { m([[-5, 16], [-5, 9], [5, 1], [5, -3], [-3, -9]]); head(-5, -13, -.3); } else if (s === 'cruz') { m([[0, 15], [0, -15]]); m([[-14, 0], [14, 0]]); } else if (s === 'tunel') { g.beginPath(); g.arc(cx, cy + 2, 13, Math.PI, 0); g.lineTo(cx + 13, cy + 12); g.lineTo(cx - 13, cy + 12); g.fill(); } else if (s === 'radar') { g.fillRect(cx - 12, cy - 7, 18, 12); m([[10, -6], [15, -10]]); m([[11, 0], [17, 0]]); m([[-3, 5], [-3, 15]]); } else { g.beginPath(); g.arc(cx, cy - 13, 4, 0, 7); g.fill(); m([[0, -7], [0, 4], [-6, 15]]); m([[0, 4], [6, 14]]); m([[-8, 1], [0, -5], [8, 1]]); } }
      g.restore();
    });
    PLATES.forEach((s, k) => { const x = k % 4 * 128, y = 448 + (k >> 2) * 32; g.fillStyle = '#1b4fa0'; rr(x + 1, y + 1, 126, 30, 3); g.fill(); g.strokeStyle = '#eceade'; g.lineWidth = 1.5; rr(x + 3.5, y + 3.5, 121, 25, 2); g.stroke(); g.fillStyle = '#f4f2e8'; fit(s, x + 64, y + 17, 112, 19, 'center'); });
  });
  const d = new Uint8Array(pixels(c, n)), A = noise(n, 8, 4, 51), W = white(n); for (let i = 0; i < n * n; i++) { const v = (A[i] - .5) * 26 + (W[i] - .5) * 9; for (let k = 0; k < 3; k++) d[i * 4 + k] = clamp8(d[i * 4 + k] + v); d[i * 4 + 3] = d[i * 4 + 3] > 110 ? 255 : 0; } return d;
}

export const GROUND_PAINTERS = {
  asphalt: (n, rng) => asphalt(n, rng, [64, 65, 69], { grain: 28, agg: 34, stone: 28, pit: 24, mottle: 9, oil: 3, cracks: 5, len: 170, cw: .8, tar: 2 }),
  asphalt_old: (n, rng) => asphalt(n, rng, [82, 79, 75], { grain: 32, agg: 40, stone: 32, pit: 28, mottle: 15, oil: 4, cracks: 14, len: 240, cw: 1.1, tar: 4 }),
  concrete_road: (n, rng) => slabs(n, rng, [128, 125, 117], 2, { broom: true, oil: 6, cracks: 5 }),
  runway: (n, rng) => { const d = slabs(n, rng, [92, 91, 90], 2, { broom: false, oil: 5, cracks: 8 }); for (let y = 0; y < n; y++) if (y % 5 === 0) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; d[k] *= .9; d[k + 1] *= .9; d[k + 2] *= .9; } return d; },
  sidewalk: (n, rng) => { const d = blocks(n, rng, 8, 8, { gap: .9, round: 2, bevel: 14, grain: 22, mottle: 44, grout: [78, 74, 68], gloss: 72, color: (a, b) => { const t = (a - .5) * 26, w = b > .95 ? -15 : 0; return [146 + t + w, 141 + t + w, 131 + t * .9 + w]; } }); for (let k = 0; k < 7; k++) crack(d, n, rng, rng.next() * n, rng.next() * n, rng.next() * 6.3, rng.range(20, 90), .9, .58, 20); return d; },
  sidewalk_wave: (n, rng) => { // calçada portuguesa: pedrinhas pretas e brancas em ondas
    return blocks(n, rng, 96, 96, { gap: .15, round: 1.4, bevel: 9, jitter: 10, shift: .5, grain: 14, mottle: 30, grout: [104, 99, 90], gloss: 96, color: (a, b, u, v) => { const w = (v * 3 + .2 * Math.sin(u * Math.PI * 4) + 1) % 1, t = (a - .5) * 30; return w < .42 ? [50 + t * .6, 48 + t * .6, 50 + t * .6] : [196 + t, 190 + t, 176 + t]; } });
  },
  curb: (n, rng) => { const A = noise(n, 8, 5, 61), W = white(n), t = [rng.range(-10, 10), rng.range(-10, 10)]; return fill(n, (x, y, i, p) => { const s = n / 2, e = Math.min(x % s, s - x % s), v = t[x / s | 0] + (A[i] - .5) * 46 + (W[i] - .5) * 34 + (e < 2.5 ? -62 : 0) - 34 * step(.35, 0, y / n) * step(.4, .7, A[i]); p[0] = 156 + v; p[1] = 153 + v; p[2] = 145 + v; p[3] = 80 + (A[i] - .5) * 80; }); },
  cobble: (n, rng) => blocks(n, rng, 20, 32, { gap: .9, round: 4, bevel: 22, jitter: 14, shift: .5, grain: 20, mottle: 36, grout: [52, 48, 43], gloss: 132, color: (a, b) => { const t = (a - .5) * 44, r = (b - .5) * 10; return [106 + t + r, 99 + t, 95 + t - r]; } }),
  marks: n => marks(n),
  dirt: (n, rng) => { const d = gravelly(n, [112, 92, 68], { relief: 70, mottle: 46, mid: 30, grain: 24, g: .86, b: .66 }), A = noise(n, 6, 4, 34); for (let k = 0; k < 9; k++) { const r = rng.range(14, 44) | 0; stain(d, n, rng, A, rng.next() * n, rng.next() * n, r, r, [86, 70, 52], .4, 255); } return d; },
  grass: n => { const A = noise(n, 5, 5, 71), B = noise(n, 128, 2, 72, 48), C = noise(n, 24, 3, 73), W = white(n); return fill(n, (x, y, i, p) => { const b = (B[i] - .5) * 64 + (W[i] - .5) * 26, dry = step(.46, .86, A[i] * .45 + C[i] * .55); p[0] = mix(60, 96, dry) + b * .8; p[1] = mix(78, 92, dry) + b; p[2] = mix(38, 50, dry) + b * .5; p[3] = 255; }); },
  rock: (n, rng) => { const A = noise(n, 3, 6, 81, 5, .58), B = noise(n, 24, 4, 82, 12), W = white(n), d = fill(n, (x, y, i, p) => { const up = A[(i + n * 3) % A.length] - A[i], s = Math.abs((A[i] * 7) % 1 - .5) * 2, v = up * 900 + (A[i] - .5) * 60 + (B[i] - .5) * 46 - 34 * step(.9, 1, s) + (W[i] - .5) * 18; p[0] = 112 + v; p[1] = 104 + v * .97; p[2] = 95 + v * .92; p[3] = 255; }); for (let k = 0; k < 9; k++) crack(d, n, rng, rng.next() * n, rng.next() * n, rng.range(1, 2.2), rng.range(60, 220), 1.6, .5, 255, .5); return d; },
  sand: n => { const A = noise(n, 6, 4, 91), R = noise(n, 4, 3, 92, 40), W = white(n); return fill(n, (x, y, i, p) => { const r = (R[(i + n) % R.length] - R[i]) * 260, v = r + (A[i] - .5) * 26 + (W[i] - .5) * 22; p[0] = 206 + v; p[1] = 186 + v * .97; p[2] = 146 + v * .88; p[3] = 255; }); },
  gravel: n => gravelly(n, [128, 122, 113], { relief: 150, mottle: 30, mid: 40, grain: 44, g: .98, b: .93 }),
  concrete: (n, rng) => { // forma de tábuas, furos de tirante e escorrido
    const A = noise(n, 4, 5, 101), S = noise(n, 32, 3, 102, 3), W = white(n), tone = []; for (let i = 0; i < 8; i++) tone.push(rng.range(-7, 7)); const b = n / 8;
    return fill(n, (x, y, i, p) => { const r = y / b | 0, e = y % b, hx = (x + b * 2) % (n / 2) - n / 4, hy = (y + b) % (n / 2) - n / 4, h = Math.hypot(hx, hy), v = tone[r] + (e < 1.5 ? -20 : 0) + (x % (n / 2) < 2 ? -26 : 0) + (A[i] - .5) * 42 + (W[i] - .5) * 15 - 34 * step(.58, .8, S[i]) + (h < 4 ? -52 : h < 6 ? -14 : 0); p[0] = 146 + v; p[1] = 143 + v; p[2] = 135 + v * .97; p[3] = 60 + 60 * S[i]; });
  },
  concrete_dark: (n, rng) => { const d = slabs(n, rng, [96, 95, 93], 2, { broom: false, oil: 7, cracks: 8 }); return d; },
  tunnel_tile: (n, rng) => blocks(n, rng, 16, 32, { gap: .7, round: 1.6, bevel: 12, shift: .5, grain: 9, mottle: 40, grout: [96, 92, 82], gloss: 176, color: (a, b, u, v) => { const t = (a - .5) * 12, g = v > .86 ? -22 : 0; return b > .985 ? [120, 112, 98] : [204 + t + g, 200 + t + g, 186 + t + g]; } }),
  rail: n => { // defensa metálica em W: v cobre a altura da lâmina
    const A = noise(n, 8, 4, 111), S = noise(n, 64, 2, 112, 4), W = white(n); return fill(n, (x, y, i, p) => { const t = y / n, w = Math.sin(t * Math.PI * 4 + .4), e = t < .05 || t > .95 ? -30 : 0, j = x % n < 3 ? -50 : 0, bx = Math.abs(x - 40), by = Math.min(Math.abs(y - n * .3), Math.abs(y - n * .7)), bolt = Math.hypot(bx, by) < 9 ? -38 : 0, rust = step(.63, .82, A[i] * .7 + S[i] * .3), v = w * 34 + e + j + bolt + (S[i] - .5) * 24 + (W[i] - .5) * 12; p[0] = mix(168 + v, 138 + v * .6, rust); p[1] = mix(172 + v, 92 + v * .5, rust); p[2] = mix(177 + v, 58 + v * .4, rust); p[3] = mix(170, 40, rust); });
  },
  jersey: (n, rng) => { const A = noise(n, 5, 5, 121), S = noise(n, 64, 3, 122, 4), W = white(n), d = fill(n, (x, y, i, p) => { const t = y / n, jx = x % (n / 2), j = jx < 4 ? -70 : jx < 7 ? 14 : 0, dirt = step(.5, 1, t) * 34 * (A[i] + .4) + 26 * step(.6, .8, S[i]), v = (A[i] - .5) * 34 + (W[i] - .5) * 18 + j - dirt; p[0] = 178 + v; p[1] = 174 + v; p[2] = 163 + v; p[3] = 60; }); for (let k = 0; k < 14; k++) { const y = rng.range(.3, .8) * n, dark = rng.chance(.7); crack(d, n, rng, rng.next() * n, y, rng.chance(.5) ? 0 : Math.PI, rng.range(40, 150), rng.range(.8, 2), dark ? .62 : 1.15, 80, .04, 0); } return d; },
  road_signs: n => roadSigns(n),
  chevron: n => { const W = white(n), A = noise(n, 8, 4, 131); return fill(n, (x, y, i, p) => { const u = x / n * 4, v = y / n, t = (u + Math.abs(v - .5) * 1.1) % 1, on = step(.02, .05, t) * (1 - step(.5, .53, t)), g = (W[i] - .5) * 14 + (A[i] - .5) * 26, lamp = ((x % 8 - 4) ** 2 + (y % 8 - 4) ** 2) < 9 ? 1 : .72; p[0] = mix(17, 255 * lamp + g, on); p[1] = mix(16, 126 * lamp + g * .6, on); p[2] = mix(18, 22 * lamp, on); p[3] = 255; }); },
  checker: n => { // metade de cima: quadriculado 8 × 4; embaixo: LARGADA e CHEGADA, uma por quarto
    const W = white(n), A = noise(n, 8, 4, 141), T = pixels(paint(n, g => { g.fillStyle = '#0c0c10'; g.fillRect(0, 256, 512, 256); g.textAlign = 'center'; g.textBaseline = 'middle'; ['LARGADA', 'CHEGADA'].forEach((t, k) => { const y = 320 + k * 128; g.font = `italic 900 110px "Giro Display",Impact,"Arial Narrow",sans-serif`; const w = Math.min(1.5, 472 / g.measureText(t).width); g.save(); g.translate(256, y + 5); g.scale(w, 1); g.fillStyle = k ? '#ffffff' : '#ffe9c8'; g.fillText(t, 0, 0); g.restore(); }); }), n);
    return fill(n, (x, y, i, p) => { if (y * 2 >= n) { p[0] = T[i * 4]; p[1] = T[i * 4 + 1]; p[2] = T[i * 4 + 2]; p[3] = 255; return; } const s = n / 8, c = ((x / s | 0) + (y / s | 0)) & 1, v = (c ? 226 : 24) + (W[i] - .5) * 18 + (A[i] - .5) * (c ? 34 : 18); p[0] = v; p[1] = v; p[2] = v * .98; p[3] = 255; });
  },
  track_curb: n => { const W = white(n), A = noise(n, 6, 5, 151), R = noise(n, 4, 3, 152, 48); return fill(n, (x, y, i, p) => { const c = x < n / 2, e = x % (n / 2) < 3 ? -30 : 0, rub = 70 * step(.56, .78, R[i]), v = (A[i] - .5) * 40 + (W[i] - .5) * 20 + e - rub; p[0] = (c ? 188 : 214) + v; p[1] = (c ? 38 : 208) + v * (c ? .6 : 1); p[2] = (c ? 36 : 196) + v * (c ? .6 : 1); p[3] = 120; }); },
  water: n => { const A = noise(n, 5, 5, 161), B = noise(n, 14, 4, 162, 22), W = white(n); return fill(n, (x, y, i, p) => { const r = 1 - Math.abs(A[i] - .5) * 2, q = 1 - Math.abs(B[i] - .5) * 2, c = step(.86, 1, r) * .5 + step(.9, 1, q) * .35, v = (A[i] - .5) * 26 + (W[i] - .5) * 5; p[0] = 18 + v * .6 + c * 34; p[1] = 46 + v + c * 48; p[2] = 62 + v + c * 52; p[3] = 255; }); },
};
