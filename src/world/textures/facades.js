// Fachadas: módulo de 12 × 14 m com 4 × 4 janelas (128 px por célula). Alpha = máscara de janela; o shader pinta o cômodo e o reflexo por trás dela.
// Casas: 6 × 6 m com 2 × 2 vãos de 256 px. Lojas: 12 × 4,2 m, uma fileira de 4 vãos de 3 m (128 × 512 px).
import { N, surface, css, rect, weather, drips, pack } from './paint.js';

const C = 128, GLASS = [58, 74, 88];
/** Tela + máscara; cell(g, hole, x, y, col, row) desenha cada vão. hole(x,y,w,h,a) marca vidro. */
function facade(rng, base, cell, o = {}) {
  const g = surface(), m = surface(), hole = (x, y, w, h, a = 255) => rect(m, x, y, w, h, `rgb(${a},0,0)`); rect(m, 0, 0, N, N, '#000'); rect(g, 0, 0, N, N, css(base)); if (o.before) o.before(g);
  const n = o.n || 4, s = N / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cell(g, hole, i * s, j * s, i, j, m); if (o.after) o.after(g, m);
  weather(g, rng, o.cloud ?? .38, o.grain ?? .3); drips(g, rng, o.drips ?? 22, [34, 28, 22], .22); return pack(g, m);
}
/** Vidro com céu refletido, moldura e sombra do vão. */
function pane(g, hole, rng, x, y, w, h, o = {}) {
  const { frame = [214, 210, 202], f = 4, glass = GLASS, split = 1, rows = 1, sh = 9 } = o; rect(g, x - f, y - f, w + 2 * f, h + 2 * f, css(frame)); rect(g, x - f, y + h + f - 2, w + 2 * f, 2, css(frame, .55));
  const k = rng.range(.75, 1.15), q = g.createLinearGradient(x, y, x + w * .35, y + h); q.addColorStop(0, css(glass, k * .75)); q.addColorStop(.5, css(glass, k * 1.25)); q.addColorStop(1, css(glass, k * .62)); rect(g, x, y, w, h, q); hole(x, y, w, h);
  rect(g, x, y, w, sh, 'rgba(0,0,0,.5)'); rect(g, x, y, sh * .6, h, 'rgba(0,0,0,.3)');
  for (let i = 1; i < split; i++) { rect(g, x + w * i / split - 2, y, 4, h, css(frame, .92)); hole(x + w * i / split - 2, y, 4, h, 0); } for (let i = 1; i < rows; i++) { rect(g, x, y + h * i / rows - 2, w, 4, css(frame, .92)); hole(x, y + h * i / rows - 2, w, 4, 0); }
}
const sill = (g, x, y, w, c) => { rect(g, x, y, w, 6, css(c, 1.12)); rect(g, x, y + 6, w, 7, 'rgba(0,0,0,.34)'); };
function aircon(g, hole, rng, x, y) { rect(g, x + 4, y + 26, 34, 10, 'rgba(0,0,0,.3)'); rect(g, x, y, 34, 26, css([206, 204, 196], rng.range(.8, 1.05))); rect(g, x + 3, y + 4, 19, 18, '#565a5c'); for (let i = 0; i < 4; i++) rect(g, x + 3, y + 6 + i * 4, 19, 1.5, '#8a8e90'); rect(g, x + 25, y + 5, 6, 3, '#777'); hole(x, y, 34, 26, 0); const q = g.createLinearGradient(0, y + 26, 0, y + 84); q.addColorStop(0, 'rgba(50,36,20,.35)'); q.addColorStop(1, 'rgba(50,36,20,0)'); rect(g, x + 6, y + 26, 5, 58, q); }
const cloth = (g, rng, x, y, w) => { for (let q = x; q < x + w - 8;) { const l = rng.range(9, 20); rect(g, q, y, l, rng.range(14, 30), css(rng.pick([[220, 80, 70], [80, 130, 200], [240, 232, 220], [230, 190, 80], [120, 170, 110]]), rng.range(.75, 1))); q += l + 4; } };
/** Friso horizontal com luz em cima e sombra embaixo. */
const ledge = (g, y, h, c) => { rect(g, 0, y, N, h, css(c, 1.1)); rect(g, 0, y, N, 2, 'rgba(255,255,255,.35)'); rect(g, 0, y + h, N, 7, 'rgba(0,0,0,.3)'); };

/** Pele de vidro: base = cor do vidro, metal = montantes. */
function curtain(rng, base, metal, o = {}) {
  return facade(rng, base.map(v => v * .55), (g, hole, x, y, i, j) => {
    const sp = o.spandrel ?? 28; for (const k of [0, 64]) { const b = rng.range(.82, 1.18), q = g.createLinearGradient(x + k, y, x + k + 40, y + C); q.addColorStop(0, css(base, b * 1.15)); q.addColorStop(.45, css(base, b * .82)); q.addColorStop(.55, css(base, b * 1.35)); q.addColorStop(1, css(base, b * .7)); rect(g, x + k, y + sp, 64, C - sp, q); hole(x + k + 3, y + sp + 3, 58, C - sp - 5); }
    rect(g, x, y, C, sp, css(base, o.sp ?? .5)); hole(x, y + 3, C, sp - 4, 60); rect(g, x, y, C, 4, css(metal)); rect(g, x, y + 4, C, 3, 'rgba(0,0,0,.4)'); rect(g, x, y + sp, C, 3, css(metal, .85));
    for (const k of [0, 64]) { rect(g, x + k - 2, y, 5, C, css(metal, k ? .85 : 1.05)); rect(g, x + k + 3, y, 3, C, 'rgba(0,0,0,.35)'); }
  }, { cloud: .2, grain: .12, drips: 6 });
}

export const FACADE_PAINTERS = {
  fac_glass_blue: (n, r) => curtain(r, [70, 108, 146], [176, 188, 198]),
  fac_glass_dark: (n, r) => curtain(r, [44, 50, 62], [104, 108, 116], { spandrel: 18, sp: .7 }),
  fac_glass_gold: (n, r) => curtain(r, [142, 112, 66], [196, 168, 118], { spandrel: 34 }),
  fac_office: (n, r) => facade(r, [182, 176, 164], (g, hole, x, y, i) => {
    rect(g, x, y, 10, C, css([196, 190, 178])); rect(g, x + 10, y, 5, C, 'rgba(0,0,0,.28)'); pane(g, hole, r, x + 24, y + 30, 92, 70, { split: 2, frame: [120, 118, 112] }); sill(g, x + 18, y + 104, 104, [182, 176, 164]);
    if (r.chance(.5)) { const h = r.range(12, 48); rect(g, x + 24, y + 30, 92, h, css([212, 206, 190], .85)); for (let k = 3; k < h; k += 5) rect(g, x + 24, y + 30 + k, 92, 1.5, 'rgba(0,0,0,.22)'); hole(x + 24, y + 30, 92, h, 110); } if (r.chance(.18)) aircon(g, hole, r, x + 76, y + 76);
  }, { before: g => { for (let j = 0; j < 4; j++) ledge(g, j * C, 9, [188, 182, 170]); } }),
  fac_office2: (n, r) => facade(r, [132, 138, 146], (g, hole, x, y) => {
    pane(g, hole, r, x, y + 32, C, 66, { f: 0, frame: [90, 96, 104], split: 2 }); rect(g, x, y + 26, C, 6, css([166, 172, 180])); rect(g, x, y + 98, C, 5, css([104, 110, 118])); for (const k of [0, 32, 64, 96]) { rect(g, x + k, y, 7, C, css([170, 174, 180])); rect(g, x + k + 7, y, 6, C, 'rgba(0,0,0,.36)'); hole(x + k, y, 10, C, 0); }
  }, { drips: 12 }),
  fac_residential: (n, r) => { const W = [[18, 92], [44, 40], [18, 92], [30, 68]]; return facade(r, [204, 190, 166], (g, hole, x, y, i, j) => {
    const [a, w] = W[i], h = i === 1 ? 34 : 62, yy = y + 32; pane(g, hole, r, x + a, yy, w, h, { split: i === 1 ? 1 : 2, frame: i === 1 ? [160, 156, 148] : [232, 228, 218] }); sill(g, x + a - 6, yy + h + 4, w + 12, [204, 190, 166]);
    if (i !== 1 && r.chance(.55)) { const q = w * r.pick([.5, .5, .3]); for (let k = 0; k < h; k += 5) { rect(g, x + a, yy + k, q, 3.4, css([176, 158, 128], r.range(.85, 1))); rect(g, x + a, yy + k + 3.4, q, 1.6, 'rgba(40,30,20,.8)'); } hole(x + a, yy, q, h, 0); } if (i !== 1 && r.chance(.35)) aircon(g, hole, r, x + a + w * .5, yy + h + 3); if (i === 0 && r.chance(.4)) cloth(g, r, x + a, yy + h - 4, w * .8);
  }, { before: g => { for (let j = 0; j < 4; j++) { rect(g, 0, j * C + 2, N, 7, 'rgba(255,255,255,.14)'); rect(g, 0, j * C + 9, N, 4, 'rgba(0,0,0,.2)'); } }, drips: 34 }); },
  fac_residential2: (n, r) => facade(r, [164, 112, 92], (g, hole, x, y, i) => {
    pane(g, hole, r, x + 30, y + 28, 68, 68, { split: 2, rows: 2, frame: [238, 232, 220], f: 6 }); sill(g, x + 20, y + 102, 88, [222, 214, 200]); rect(g, x + 22, y + 14, 84, 8, css([222, 214, 200])); rect(g, x + 22, y + 22, 84, 3, 'rgba(0,0,0,.35)'); if (r.chance(.25)) aircon(g, hole, r, x + 60, y + 74); if (r.chance(.4)) for (let k = 0; k < 5; k++) { rect(g, x + 32 + k * 13, y + 92 - r.range(4, 12), 10, 12, css([70, 112, 56], r.range(.7, 1.2))); }
  }, { before: g => { for (let y = 0; y < N; y += 8) { rect(g, 0, y, N, 1.5, 'rgba(60,34,26,.4)'); for (let x = (y / 8 & 1) * 12; x < N; x += 24) { rect(g, x, y, 1.5, 8, 'rgba(60,34,26,.35)'); if (r.chance(.2)) rect(g, x, y, 24, 8, `rgba(${r.chance(.5) ? '40,20,14' : '250,200,170'},.16)`); } } } }),
  fac_balcony: (n, r) => facade(r, [220, 214, 204], (g, hole, x, y) => {
    rect(g, x + 8, y + 18, 112, 104, css([176, 170, 162])); rect(g, x + 8, y + 18, 112, 14, 'rgba(0,0,0,.42)'); rect(g, x + 8, y + 32, 112, 12, 'rgba(0,0,0,.2)'); pane(g, hole, r, x + 18, y + 34, 92, 86, { split: 3, frame: [230, 228, 222], sh: 12 }); if (r.chance(.3)) cloth(g, r, x + 24, y + 62, 60);
    rect(g, x + 2, y + 78, 124, 5, css([236, 232, 224])); for (let k = 4; k < 124; k += 9) { rect(g, x + k, y + 82, 3, 40, css([228, 224, 216])); hole(x + k, y + 82, 3, 40, 0); } hole(x + 2, y + 78, 124, 5, 0); rect(g, x, y + 120, C, 8, css([232, 226, 216])); hole(x, y + 120, C, 8, 0); rect(g, x, y + 8, C, 3, 'rgba(0,0,0,.18)');
  }, { drips: 26 }),
  fac_old: (n, r) => facade(r, [212, 196, 164], (g, hole, x, y, i, j) => {
    const tall = j % 2 === 0, yy = y + 28, h = 78; g.fillStyle = css([238, 226, 200]); g.beginPath(); g.arc(x + 64, yy + 10, 38, Math.PI, 0); g.lineTo(x + 102, yy + h); g.lineTo(x + 26, yy + h); g.fill(); rect(g, x + 58, yy - 32, 12, 14, css([246, 236, 212]));
    pane(g, hole, r, x + 36, yy + 6, 56, h - 8, { split: 2, rows: 3, frame: j > 1 ? [92, 74, 56] : [226, 220, 206], f: 3 }); if (!tall) { g.fillStyle = css([238, 226, 200]); g.beginPath(); g.moveTo(x + 30, yy); g.lineTo(x + 64, yy - 18); g.lineTo(x + 98, yy); g.fill(); } sill(g, x + 22, yy + h, 84, [236, 224, 198]);
    if (tall) { rect(g, x + 22, yy + h - 26, 84, 3, '#2a2420'); for (let k = 24; k < 106; k += 7) { rect(g, x + k, yy + h - 24, 2, 24, '#2a2420'); hole(x + k, yy + h - 24, 2, 24, 0); } } if (r.chance(.4)) { rect(g, x + 36, yy + 6, 20, h - 8, css([66, 96, 84], r.range(.8, 1.1))); for (let k = 0; k < h - 10; k += 5) rect(g, x + 38, yy + 8 + k, 16, 1.6, 'rgba(0,0,0,.4)'); hole(x + 36, yy + 6, 20, h - 8, 0); }
  }, { before: g => { for (let y = 0; y < N; y += 32) { rect(g, 0, y, N, 2, 'rgba(70,50,30,.2)'); for (let x = (y / 32 & 1) * 32; x < N; x += 64) rect(g, x, y, 2, 32, 'rgba(70,50,30,.14)'); } for (let j = 0; j < 4; j++) ledge(g, j * C, 7, [226, 212, 182]); }, drips: 40 }),
  fac_hotel: (n, r) => facade(r, [226, 218, 204], (g, hole, x, y) => {
    rect(g, x + 4, y + 14, 120, 100, css([190, 182, 170])); rect(g, x + 4, y + 14, 120, 12, 'rgba(0,0,0,.4)'); pane(g, hole, r, x + 10, y + 26, 108, 84, { split: 2, frame: [206, 200, 188], sh: 10, glass: [64, 92, 108] }); rect(g, x, y + 76, C, 36, 'rgba(150,196,204,.34)'); rect(g, x, y + 74, C, 4, css([236, 234, 228])); hole(x, y + 74, C, 4, 0); rect(g, x, y + 112, C, 16, css([242, 236, 224])); hole(x, y + 112, C, 16, 0); rect(g, x, y, C, 4, 'rgba(0,0,0,.25)'); rect(g, x, y, 4, C, css([236, 230, 216]));
  }, { drips: 14, cloud: .28 }),
  fac_neon: (n, r) => facade(r, [112, 100, 122], (g, hole, x, y, i, j) => {
    const w = r.pick([64, 84, 84]), h = r.pick([56, 68]), a = (C - w) / 2 + r.range(-8, 8); pane(g, hole, r, x + a, y + 26, w, h, { split: 2, frame: r.pick([[150, 146, 150], [84, 80, 90], [176, 166, 150]]) }); sill(g, x + a - 4, y + 30 + h, w + 8, [120, 108, 130]);
    if (r.chance(.55)) aircon(g, hole, r, x + r.range(8, 84), y + 92 - r.range(0, 10)); if (r.chance(.22)) cloth(g, r, x + 20, y + 90, 90); if (r.chance(.25)) { for (let k = 0; k < w; k += 8) rect(g, x + a + k, y + 26, 2, h, 'rgba(20,18,24,.9)'); }
  }, { before: g => { for (let y = 0; y < N; y += 16) rect(g, 0, y, N, 1.4, 'rgba(20,14,28,.4)'); for (let x = 0; x < N; x += 16) rect(g, x, 0, 1.4, N, 'rgba(20,14,28,.3)'); for (let i = 0; i < 60; i++) rect(g, r.int(0, 31) * 16, r.int(0, 31) * 16, 15, 15, `rgba(${r.chance(.5) ? '30,20,44' : '200,180,210'},.16)`); }, after: g => { for (const x of [4, 262]) { rect(g, x, 0, 8, N, '#6a5f58'); rect(g, x, 0, 3, N, '#94877c'); rect(g, x + 8, 0, 4, N, 'rgba(0,0,0,.4)'); for (let y = 20; y < N; y += C) rect(g, x - 2, y, 12, 6, '#51483f'); } }, drips: 46, cloud: .5 }),
  fac_industrial: (n, r) => facade(r, [150, 140, 126], (g, hole, x, y, i) => {
    rect(g, x - 1, y, 16, C, css([132, 92, 74])); for (let k = 0; k < C; k += 8) rect(g, x, y + k, 15, 1.5, 'rgba(0,0,0,.3)'); rect(g, x + 15, y, 5, C, 'rgba(0,0,0,.3)'); pane(g, hole, r, x + 28, y + 22, 88, 80, { split: 5, rows: 4, frame: [74, 80, 78], f: 4 }); sill(g, x + 22, y + 106, 100, [160, 150, 136]);
    for (let k = 0; k < 4; k++) if (r.chance(.6)) { const a = r.int(0, 4) * 17.6, b = r.int(0, 3) * 20; rect(g, x + 30 + a, y + 24 + b, 14, 16, css(r.pick([[120, 130, 124], [30, 32, 34], [170, 160, 130]]))); hole(x + 30 + a, y + 24 + b, 14, 16, 0); }
  }, { drips: 46, cloud: .5 }),
  fac_warehouse: (n, r) => facade(r, [176, 170, 160], (g, hole, x, y, i, j) => {
    if (j === 0) { pane(g, hole, r, x + 14, y + 46, 100, 40, { split: 4, rows: 2, frame: [104, 106, 104] }); sill(g, x + 8, y + 90, 112, [170, 164, 154]); } if (j === 3) { rect(g, x, y + 70, C, 58, css([126, 122, 116])); rect(g, x, y + 66, C, 5, css([150, 146, 138])); } if (r.chance(.16) && j) rect(g, x + 20, y + 20, 70, 60, css([186, 180, 170], r.range(.8, 1.05)));
  }, { before: g => { for (let x = 0; x < N; x += 12) { rect(g, x, 0, 5, N, 'rgba(255,255,255,.14)'); rect(g, x + 7, 0, 4, N, 'rgba(0,0,0,.2)'); } for (let y = C; y < N; y += C) { rect(g, 0, y, N, 3, 'rgba(0,0,0,.35)'); for (let x = 6; x < N; x += 24) rect(g, x, y + 5, 3, 3, 'rgba(40,20,10,.6)'); } }, drips: 60, cloud: .55 }),
  house_wall: (n, r) => facade(r, [222, 210, 188], (g, hole, x, y, i, j) => {
    if (i === 0) { pane(g, hole, r, x + 64, y + 62, 128, 104, { split: 2, frame: [236, 232, 222], f: 8, sh: 12 }); sill(g, x + 48, y + 176, 160, [232, 224, 206]); if (j) { for (let k = 0; k <= 128; k += 16) { rect(g, x + 63 + k, y + 58, 3, 112, '#f2eee4'); hole(x + 63 + k, y + 58, 3, 112, 0); } for (const k of [60, 112, 164]) { rect(g, x + 60, y + k, 136, 3, '#f2eee4'); hole(x + 60, y + k, 136, 3, 0); } } }
    else if (j) { rect(g, x + 76, y + 64, 96, 192, css([238, 232, 220])); const d = [[120, 74, 44], 1]; rect(g, x + 84, y + 72, 80, 184, css(d[0])); for (const k of [0, 1]) for (const l of [0, 1]) { rect(g, x + 92 + k * 36, y + 84 + l * 84, 28, 72, 'rgba(0,0,0,.25)'); rect(g, x + 95 + k * 36, y + 88 + l * 84, 24, 66, css(d[0], 1.15)); } rect(g, x + 154, y + 164, 5, 12, '#d8c070'); rect(g, x + 70, y + 50, 108, 8, css([210, 120, 84])); rect(g, x + 70, y + 58, 108, 6, 'rgba(0,0,0,.35)'); rect(g, x + 196, y + 110, 22, 30, '#9a9c98'); rect(g, x + 200, y + 116, 14, 10, '#404444'); }
    else { pane(g, hole, r, x + 88, y + 70, 76, 80, { split: 2, frame: [236, 232, 222], f: 8 }); sill(g, x + 74, y + 160, 104, [232, 224, 206]); }
  }, { n: 2, before: g => house(g, r), drips: 24 }),
  house_wall2: (n, r) => facade(r, [206, 212, 200], (g, hole, x, y, i, j) => {
    if (i === 1 && j) { pane(g, hole, r, x + 56, y + 56, 140, 190, { split: 3, frame: [120, 84, 56], f: 8, sh: 14 }); rect(g, x + 40, y + 34, 172, 10, css([196, 92, 64])); rect(g, x + 40, y + 44, 172, 8, 'rgba(0,0,0,.35)'); return; }
    const w = 112, a = x + 72, b = y + 62, h = 100; pane(g, hole, r, a, b, w, h, { split: 2, frame: [110, 78, 52], f: 7 }); sill(g, a - 14, b + h + 8, w + 28, [218, 220, 208]); for (const s of [a - 48, a + w + 8]) { rect(g, s, b - 4, 40, h + 8, css([70, 112, 120])); for (let k = 4; k < h; k += 7) rect(g, s + 5, b + k, 30, 3, 'rgba(0,0,0,.35)'); }
    if (r.chance(.6)) for (let k = 0; k < 9; k++) rect(g, a + k * 12, b + h + r.range(-8, 2), 11, 12, css(r.pick([[196, 70, 80], [70, 120, 60], [90, 140, 70]])));
  }, { n: 2, before: g => house(g, r), drips: 28 }),
  shop_a: (n, r) => shop(r, ['vitrine', 'vitrine', 'porta', 'balcao'], [74, 70, 78]), shop_b: (n, r) => shop(r, ['balcao', 'grade', 'vitrine', 'porta'], [120, 96, 74]), shop_c: (n, r) => shop(r, ['porta', 'vitrine', 'balcao', 'vitrine'], [62, 82, 104]),
};
function house(g, r) { for (const y of [0, 256]) { rect(g, 0, y, N, 6, 'rgba(255,255,255,.2)'); rect(g, 0, y + 6, N, 4, 'rgba(0,0,0,.16)'); } rect(g, 0, 440, N, 72, 'rgba(70,50,40,.34)'); rect(g, 0, 438, N, 3, 'rgba(0,0,0,.25)'); for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(${r.chance(.5) ? '120,96,80' : '245,238,224'},.25)`; g.beginPath(); g.ellipse(r.range(0, N), r.range(20, N), r.range(14, 60), r.range(8, 34), 0, 0, 7); g.fill(); } }
/** Interior visto pela vitrine: parede quente, prateleiras com mercadoria e balcão. */
function interior(g, r, x, y, w, h) {
  const q = g.createLinearGradient(0, y, 0, y + h), k = r.range(.8, 1.1), t = r.pick([[226, 178, 112], [206, 170, 128], [190, 176, 150], [222, 160, 104]]); q.addColorStop(0, css(t, k)); q.addColorStop(.6, css(t, k * .62)); q.addColorStop(1, css(t, k * .3)); rect(g, x, y, w, h, q);
  for (let j = 0; j < 4; j++) { const sy = y + h * (.34 + j * .17); for (let i = x + 3; i < x + w - 6;) { const a = r.range(4, 12), b = r.range(14, 44); if (r.chance(.85)) rect(g, i, sy - b, a, b, css(r.pick([[206, 70, 56], [66, 116, 176], [230, 196, 90], [236, 226, 204], [92, 150, 96], [120, 70, 50]]), r.range(.5, .95))); i += a + 1.5; } rect(g, x, sy, w, 5, 'rgba(50,32,20,.75)'); }
  if (r.chance(.6)) { const px = x + r.range(.2, .7) * w, c = css(r.pick([[40, 36, 44], [70, 40, 36], [36, 48, 70]]), .8); g.fillStyle = c; g.beginPath(); g.ellipse(px, y + h * .42, 5, 13, 0, 0, 7); g.fill(); rect(g, px - 8, y + h * .46, 17, h * .5, c); }
}
/** Térreo comercial: cada vão tem 3 m de largura; desenho comprimido na horizontal (42 px/m por 122 px/m). */
function shop(r, kinds, wall) {
  const g = surface(), m = surface(), hole = (x, y, w, h, a = 255) => rect(m, x, y, w, h, `rgb(${a},0,0)`); rect(m, 0, 0, N, N, '#000'); rect(g, 0, 0, N, N, css(wall));
  kinds.forEach((k, i) => {
    const x = i * C; rect(g, x, 0, C, 60, css(wall, .8)); rect(g, x, 56, C, 8, 'rgba(0,0,0,.4)');
    if (k === 'grade') { rect(g, x + 10, 70, 108, 442, '#8d9092'); for (let y = 72; y < N; y += 13) { rect(g, x + 10, y, 108, 4, '#b4b8ba'); rect(g, x + 10, y + 9, 108, 3, '#5c6062'); } g.save(); g.translate(x + 64, 330); g.scale(.36, 1); g.rotate(-.12); g.font = "900 120px Impact, 'Arial Narrow', sans-serif"; g.textAlign = 'center'; g.lineWidth = 14; g.strokeStyle = '#1a1a22'; g.strokeText('GIRÃO', 0, 0); g.fillStyle = '#e8427a'; g.fillText('GIRÃO', 0, 0); g.restore(); }
    else {
      const top = 74, bot = k === 'porta' ? 506 : k === 'balcao' ? 360 : 440; rect(g, x + 6, top - 8, 116, bot - top + 14, css([206, 200, 190], .7)); interior(g, r, x + 10, top, 108, bot - top); hole(x + 10, top, 108, bot - top, 88); rect(g, x + 10, top, 108, 26, 'rgba(0,0,0,.5)'); rect(g, x + 10, 138, 108, 8, '#c8c4ba'); hole(x + 10, 138, 108, 8, 0); rect(g, x + 62, top, 4, bot - top, '#c8c4ba'); hole(x + 62, top, 4, bot - top, 0);
      if (k === 'porta') { rect(g, x + 10, 470, 108, 36, '#8a8478'); hole(x + 10, 470, 108, 36, 0); for (const q of [54, 70]) { rect(g, x + q, 300, 4, 60, '#e8e0c8'); hole(x + q, 300, 4, 60, 0); } }
      else if (k === 'balcao') { rect(g, x + 4, 360, 120, 152, css(wall, 1.2)); rect(g, x + 2, 356, 124, 12, '#d8d2c4'); for (let q = 0; q < 6; q++) for (let y = 380; y < 500; y += 40) rect(g, x + 8 + q * 19, y, 17, 36, css(r.pick([[220, 214, 200], [190, 60, 50], [210, 204, 190]]), r.range(.85, 1))); }
      else { for (let q = 0; q < 5; q++) { const w = 12, y = r.range(330, 400); rect(g, x + 14 + q * 21, y, w, 436 - y, css(r.pick([[220, 80, 70], [80, 140, 210], [240, 220, 120], [230, 230, 230], [120, 190, 120]]))); hole(x + 14 + q * 21, y, w, 436 - y, 60); } rect(g, x + 4, 440, 120, 72, css(wall, 1.15)); }
      if (r.chance(.7)) { const px = x + r.pick([16, 74]), py = r.range(170, 230), c = r.pick([['#f8e23a', '#c01a1a'], ['#e8382c', '#fff'], ['#fff', '#1450a0']]); rect(g, px, py, 36, 78, c[0]); rect(g, px + 4, py + 10, 28, 22, c[1]); rect(g, px + 4, py + 42, 28, 6, c[1]); rect(g, px + 4, py + 56, 20, 6, c[1]); hole(px, py, 36, 78, 40); }
    }
    rect(g, x - 5, 0, 11, N, css(wall, 1.3)); rect(g, x + 6, 0, 4, N, 'rgba(0,0,0,.4)'); hole(x - 5, 0, 11, N, 0);
  });
  rect(g, 0, 496, N, 16, 'rgba(0,0,0,.35)'); weather(g, r, .3, .2); drips(g, r, 12, [20, 18, 14], .25, 60); return pack(g, m);
}
