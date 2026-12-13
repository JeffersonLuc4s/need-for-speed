// Definição dos glifos de "Giro Texto": reta, semi-condensada, peso regular/médio,
// x-height generoso (540/1000) e aberturas amplas para legibilidade a 13–16 px.
import { Shape, poly, rrect, ellipse, contour, finish } from './geometry.mjs';

const H = 720;          // altura de maiúsculas
const XH = 540;         // altura de minúsculas (generosa p/ corpo pequeno)
const SW = 78;          // haste vertical maiúscula
const SH = 68;          // barra horizontal maiúscula
const sw = 72;          // haste vertical minúscula
const sh = 62;          // barra horizontal minúscula
const DIGIT_ADV = 500;

const rect = (x0, y0, x1, y1) => rrect(x0, y0, x1, y1, 0);

function slantBar(x0, y0, x1, y1, w) {
  const hw = w / 2;
  return poly([x0 - hw, y0], [x1 - hw, y1], [x1 + hw, y1], [x0 + hw, y0]);
}
function strokeBar(x0, y0, x1, y1, t) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L * (t / 2), ny = dx / L * (t / 2);
  return poly([x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]);
}
function ring(x0, y0, x1, y1, rx, ry, w, h, a = 0.46) {
  const s = new Shape();
  s.add(rrect(x0, y0, x1, y1, [rx, ry], a));
  const irx = Math.max(14, rx - w * 0.78), iry = Math.max(14, ry - h * 0.78);
  s.sub(rrect(x0 + w, y0 + h, x1 - w, y1 - h, [irx, iry], a));
  return s;
}

// ---------- Acentos ----------
function acute(cx, y) { return poly([cx - 22, y], [cx + 22, y], [cx + 88, y + 114], [cx + 16, y + 114]); }
function grave(cx, y) { return poly([cx - 22, y], [cx + 22, y], [cx - 16, y + 114], [cx - 88, y + 114]); }
function circumflex(cx, y) {
  return poly([cx - 108, y], [cx - 56, y], [cx, y + 66], [cx + 56, y], [cx + 108, y], [cx + 24, y + 116], [cx - 24, y + 116]);
}
function tilde(cx, y) {
  return contour([
    [cx - 112, y + 14, 1], [cx - 78, y + 92, 0], [cx - 24, y + 90, 1],
    [cx + 6, y + 88, 0], [cx + 20, y + 54, 1],
    [cx + 36, y + 32, 0], [cx + 58, y + 34, 1],
    [cx + 78, y + 36, 0], [cx + 92, y + 82, 1],
    [cx + 118, y + 68, 1], [cx + 94, y - 8, 0], [cx + 38, y - 6, 1],
    [cx + 4, y - 4, 0], [cx - 14, y + 28, 1],
    [cx - 30, y + 50, 0], [cx - 50, y + 48, 1],
    [cx - 72, y + 46, 0], [cx - 86, y + 2, 1],
  ]);
}
function diaeresis(cx, y) {
  const s = new Shape();
  s.add(rrect(cx - 94, y, cx - 22, y + 78, 14));
  s.add(rrect(cx + 22, y, cx + 94, y + 78, 14));
  return s.resolve();
}
function cedilla(cx) {
  const s = new Shape();
  s.add(rect(cx - 20, -56, cx + 22, 16));
  s.add(rrect(cx - 46, -152, cx + 58, -42, [30, 30], 0.46));
  s.sub(rrect(cx - 72, -108, cx + 8, -80, 0));
  s.sub(rect(cx - 72, -160, cx - 20, -96));
  return s;
}

// ---------- Maiúsculas A–Z ----------
function buildUpper() {
  const U = {};
  U.A = { w: 496, lsb: 24, rsb: 24, shape: () => new Shape()
    .add(poly([0, 0], [198, H], [298, H], [496, 0], [412, 0], [362, 164], [134, 164], [84, 0]))
    .sub(poly([158, 232], [338, 232], [254, 594], [242, 594])) };
  U.B = { w: 462, lsb: 54, rsb: 38, shape: () => new Shape()
    .add(rect(0, 0, SW + 20, H))
    .add(rrect(30, 336, 438, H, { tr: [130, 130], br: [110, 110] }, 0.46))
    .add(rrect(30, 0, 462, 404, { tr: [118, 118], br: [134, 134] }, 0.46))
    .sub(rrect(SW, 404, 360, H - SH, { tr: [68, 68], br: [58, 58] }, 0.46))
    .sub(rrect(SW, SH, 382, 336, { tr: [62, 62], br: [72, 72] }, 0.46)) };
  U.C = { w: 454, lsb: 40, rsb: 34, shape: () => {
    const s = ring(0, -10, 462, H + 10, 152, 162, SW, SH);
    s.sub(rect(240, 210, 510, 510));
    return s;
  }};
  U.D = { w: 468, lsb: 54, rsb: 38, shape: () => new Shape()
    .add(rrect(0, 0, 468, H, { tr: [168, 180], br: [168, 180] }, 0.46))
    .sub(rrect(SW, SH, 468 - SW, H - SH, { tr: [100, 112], br: [100, 112] }, 0.46)) };
  U.E = { w: 404, lsb: 54, rsb: 34, shape: () => new Shape()
    .add(rect(0, 0, SW, H)).add(rect(0, H - SH, 404, H)).add(rect(0, 332, 356, 332 + SH)).add(rect(0, 0, 404, SH)) };
  U.F = { w: 392, lsb: 54, rsb: 28, shape: () => new Shape()
    .add(rect(0, 0, SW, H)).add(rect(0, H - SH, 392, H)).add(rect(0, 326, 344, 326 + SH)) };
  U.G = { w: 468, lsb: 40, rsb: 40, shape: () => {
    const s = ring(0, -10, 468, H + 10, 152, 162, SW, SH);
    s.sub(rect(240, 356, 510, 510));
    s.add(rect(240, 308, 468, 376));
    s.add(rect(468 - SW, 0, 468, 376));
    return s;
  }};
  U.H = { w: 456, lsb: 54, rsb: 54, shape: () => new Shape()
    .add(rect(0, 0, SW, H)).add(rect(456 - SW, 0, 456, H)).add(rect(40, 332, 416, 332 + SH)) };
  U.I = { w: 112, lsb: 58, rsb: 58, shape: () => new Shape().add(rect(16, 0, 16 + SW, H)) };
  U.J = { w: 384, lsb: 34, rsb: 52, shape: () => {
    const s = ring(0, -10, 384, H + 10, 144, 154, SW, SH);
    s.sub(rect(-20, 224, 384 - SW - 2, H + 30));
    s.add(rect(384 - SW, 210, 384, H));
    return s;
  }};
  U.K = { w: 462, lsb: 54, rsb: 28, shape: () => new Shape()
    .add(rect(0, 0, SW, H))
    .add(poly([62, 318], [362, H], [458, H], [174, 366], [462, 0], [364, 0], [110, 300], [62, 248])) };
  U.L = { w: 382, lsb: 54, rsb: 28, shape: () => new Shape().add(rect(0, 0, SW, H)).add(rect(0, 0, 382, SH)) };
  U.M = { w: 584, lsb: 54, rsb: 54, shape: () => new Shape()
    .add(rect(0, 0, SW, H)).add(rect(584 - SW, 0, 584, H))
    .add(poly([0, H], [88, H], [292, 232], [496, H], [584, H], [584 - SW, 514], [326, 128], [258, 128], [SW, 514])) };
  U.N = { w: 472, lsb: 54, rsb: 54, shape: () => new Shape()
    .add(rect(0, 0, SW, H)).add(rect(472 - SW, 0, 472, H)).add(poly([0, H], [88, H], [472, 0], [384, 0])) };
  U.O = { w: 476, lsb: 40, rsb: 40, shape: () => ring(0, -10, 476, H + 10, 160, 170, SW, SH) };
  U.P = { w: 448, lsb: 54, rsb: 32, shape: () => new Shape()
    .add(rect(0, 0, SW, H))
    .add(rrect(30, 306, 448, H, { tr: [142, 142], br: [142, 142] }, 0.46))
    .sub(rrect(SW, 306 + SH, 448 - SW, H - SH, { tr: [76, 76], br: [76, 76] }, 0.46)) };
  U.Q = { w: 476, lsb: 40, rsb: 40, shape: () => {
    const s = ring(0, -10, 476, H + 10, 160, 170, SW, SH);
    s.add(poly([286, 128], [362, 128], [486, -64], [408, -64]));
    return s;
  }};
  U.R = { w: 458, lsb: 54, rsb: 30, shape: () => new Shape()
    .add(rect(0, 0, SW, H))
    .add(rrect(30, 316, 446, H, { tr: [138, 138], br: [128, 128] }, 0.46))
    .sub(rrect(SW, 316 + SH, 446 - SW, H - SH, { tr: [72, 72], br: [66, 66] }, 0.46))
    .add(poly([252, 336], [336, 336], [458, 0], [370, 0])) };
  U.S = { w: 444, lsb: 38, rsb: 38, shape: () => new Shape()
    .add(rrect(10, 326, 434, H + 10, [138, 138], 0.46))
    .add(rrect(0, -10, 444, 404, [142, 142], 0.46))
    .sub(rrect(10 + SW, 400, 434 - SW, H + 10 - SH, [68, 66], 0.46))
    .sub(rect(240, 400, 480, 504))
    .sub(rrect(SW, -10 + SH, 444 - SW, 330, [72, 68], 0.46))
    .sub(rect(-30, 212, 200, 330)) };
  U.T = { w: 436, lsb: 20, rsb: 20, shape: () => new Shape().add(rect(0, H - SH, 436, H)).add(rect(218 - SW / 2, 0, 218 + SW / 2, H - 10)) };
  U.U = { w: 458, lsb: 52, rsb: 52, shape: () => {
    const s = ring(0, -10, 458, H + 160, 160, 170, SW, SH);
    s.sub(rect(-20, H, 490, H + 200));
    return s;
  }};
  U.V = { w: 480, lsb: 22, rsb: 22, shape: () => new Shape().add(poly([0, H], [86, H], [240, 120], [394, H], [480, H], [286, 0], [194, 0])) };
  U.W = { w: 628, lsb: 22, rsb: 22, shape: () => new Shape().add(poly(
    [0, H], [82, H], [168, 152], [274, H], [354, H], [460, 152], [546, H], [628, H],
    [514, 0], [426, 0], [314, 490], [202, 0], [114, 0]
  )) };
  U.X = { w: 464, lsb: 24, rsb: 24, shape: () => new Shape().add(slantBar(46, 0, 418, H, 92)).add(slantBar(418, 0, 46, H, 92)) };
  U.Y = { w: 460, lsb: 22, rsb: 22, shape: () => new Shape().add(poly([0, H], [90, H], [230, 384], [370, H], [460, H], [269, 308], [269, 0], [191, 0], [191, 308])) };
  U.Z = { w: 432, lsb: 34, rsb: 34, shape: () => new Shape()
    .add(rect(0, H - SH, 432, H)).add(rect(0, 0, 432, SH)).add(poly([336, H - 10], [432, H - 10], [96, 10], [0, 10])) };
  return U;
}

// ---------- Minúsculas a–z ----------
function buildLower() {
  const L = {};
  L.a = { w: 404, lsb: 36, rsb: 46, shape: () => new Shape()
    .add(rrect(16, 310, 404, XH + 8, { tl: [120, 110], tr: [130, 120] }, 0.46))
    .sub(rrect(16 + sw, 310, 404 - sw, XH + 8 - sh, { tl: [60, 56], tr: [66, 62] }, 0.46))
    .sub(rect(-20, 290, 200, 396))
    .add(rect(404 - sw, 0, 404, XH - 90))
    .add(rrect(0, -8, 404, 304, [120, 116], 0.46))
    .sub(rrect(sw, -8 + sh, 404 - sw, 304 - sh, [58, 54], 0.46)) };
  L.b = { w: 422, lsb: 50, rsb: 36, shape: () => new Shape()
    .add(rect(0, 0, sw, H + 10))
    .add(ring(0, -8, 422, XH + 8, 148, 154, sw, sh).resolve()[0])
    .sub(rrect(sw, -8 + sh, 422 - sw, XH + 8 - sh, [84, 88], 0.46)) };
  L.c = { w: 392, lsb: 36, rsb: 32, shape: () => {
    const s = ring(0, -8, 400, XH + 8, 144, 152, sw, sh);
    s.sub(rect(200, 156, 440, 384));
    return s;
  }};
  L.d = { w: 422, lsb: 36, rsb: 50, shape: () => new Shape()
    .add(rect(422 - sw, 0, 422, H + 10))
    .add(rrect(0, -8, 422, XH + 8, [148, 154], 0.46))
    .sub(rrect(sw, -8 + sh, 422 - sw, XH + 8 - sh, [84, 88], 0.46)) };
  L.e = { w: 412, lsb: 36, rsb: 34, shape: () => {
    const s = ring(0, -8, 412, XH + 8, 146, 152, sw, sh);
    s.sub(rect(180, 134, 440, 260));
    s.add(rect(30, 240, 412, 240 + sh));
    return s;
  }};
  L.f = { w: 280, lsb: 28, rsb: 20, shape: () => new Shape()
    .add(rrect(58, 0, 340, H + 10, { tl: [120, 120] }, 0.46))
    .sub(rrect(58 + sw, -20, 380, H + 10 - sh, { tl: [58, 58] }, 0.46))
    .sub(rect(280, 400, 400, H + 30))
    .add(rect(0, XH - sh, 264, XH)) };
  L.g = { w: 422, lsb: 36, rsb: 48, shape: () => new Shape()
    .add(rrect(0, 0, 422, XH + 8, [144, 150], 0.46))
    .sub(rrect(sw, sh, 422 - sw, XH + 8 - sh, [82, 86], 0.46))
    .add(rect(422 - sw, -100, 422, XH))
    .add(rrect(12, -200, 422, 60, { bl: [130, 120], br: [136, 128] }, 0.46))
    .sub(rrect(12 + sw, -200 + sh, 422 - sw, 60, { bl: [66, 62], br: [70, 66] }, 0.46))
    .sub(rect(-20, -90, 210, 62)) };
  L.h = { w: 416, lsb: 50, rsb: 50, shape: () => new Shape()
    .add(rect(0, 0, sw, H + 10))
    .add(rrect(0, 0, 416, XH + 8, { tr: [138, 138] }, 0.46))
    .sub(rrect(sw, -20, 416 - sw, XH + 8 - sh, { tr: [74, 76] }, 0.46)) };
  L.i = { w: 100, lsb: 54, rsb: 54, shape: () => new Shape()
    .add(rect(14, 0, 14 + sw, XH))
    .add(rrect(10, 616, 10 + sw + 8, 616 + sw + 6, 14)) };
  L.j = { w: 190, lsb: 16, rsb: 52, shape: () => new Shape()
    .add(rrect(-40, -200, 190, XH, { br: [120, 120] }, 0.46))
    .sub(rrect(-80, -200 + sh, 190 - sw, XH + 20, { br: [56, 56] }, 0.46))
    .sub(rect(-80, -220, 10, 10))
    .add(rrect(190 - sw - 4, 616, 194, 616 + sw + 6, 14)) };
  L.k = { w: 404, lsb: 50, rsb: 24, shape: () => new Shape()
    .add(rect(0, 0, sw, H + 10))
    .add(poly([56, 224], [306, XH], [398, XH], [156, 286], [404, 0], [310, 0], [98, 228], [56, 178])) };
  L.l = { w: 100, lsb: 54, rsb: 54, shape: () => new Shape().add(rect(14, 0, 14 + sw, H + 10)) };
  L.m = { w: 632, lsb: 50, rsb: 50, shape: () => new Shape()
    .add(rect(0, 0, sw, XH))
    .add(rrect(0, 0, 352, XH + 8, { tr: [120, 120] }, 0.46))
    .sub(rrect(sw, -20, 352 - sw, XH + 8 - sh, { tr: [58, 60] }, 0.46))
    .add(rrect(280, 0, 632, XH + 8, { tr: [120, 120] }, 0.46))
    .sub(rrect(280 + sw, -20, 632 - sw, XH + 8 - sh, { tr: [58, 60] }, 0.46)) };
  L.n = { w: 416, lsb: 50, rsb: 50, shape: () => new Shape()
    .add(rect(0, 0, sw, XH))
    .add(rrect(0, 0, 416, XH + 8, { tr: [138, 138] }, 0.46))
    .sub(rrect(sw, -20, 416 - sw, XH + 8 - sh, { tr: [74, 76] }, 0.46)) };
  L.o = { w: 424, lsb: 36, rsb: 36, shape: () => ring(0, -8, 424, XH + 8, 150, 156, sw, sh) };
  L.p = { w: 422, lsb: 50, rsb: 36, shape: () => new Shape()
    .add(rect(0, -200, sw, XH))
    .add(rrect(0, -8, 422, XH + 8, [148, 154], 0.46))
    .sub(rrect(sw, -8 + sh, 422 - sw, XH + 8 - sh, [84, 88], 0.46)) };
  L.q = { w: 422, lsb: 36, rsb: 50, shape: () => new Shape()
    .add(rect(422 - sw, -200, 422, XH))
    .add(rrect(0, -8, 422, XH + 8, [148, 154], 0.46))
    .sub(rrect(sw, -8 + sh, 422 - sw, XH + 8 - sh, [84, 88], 0.46)) };
  L.r = { w: 268, lsb: 50, rsb: 18, shape: () => new Shape()
    .add(rect(0, 0, sw, XH))
    .add(rrect(0, 320, 320, XH + 8, { tl: [110, 110] }, 0.46))
    .sub(rrect(sw, 300, 360, XH + 8 - sh, { tl: [50, 50] }, 0.46))
    .sub(rect(268, 300, 380, XH + 30)) };
  L.s = { w: 388, lsb: 34, rsb: 34, shape: () => new Shape()
    .add(rrect(10, 246, 378, XH + 8, [114, 110], 0.46))
    .add(rrect(0, -8, 388, 306, [118, 114], 0.46))
    .sub(rrect(10 + sw, 304, 378 - sw, XH + 8 - sh, [52, 48], 0.46))
    .sub(rect(200, 304, 420, 386))
    .sub(rrect(sw, -8 + sh, 388 - sw, 248, [56, 52], 0.46))
    .sub(rect(-20, 152, 180, 248)) };
  L.t = { w: 280, lsb: 24, rsb: 24, shape: () => new Shape()
    .add(rrect(76, -6, 320, 680, { bl: [110, 110] }, 0.46))
    .sub(rrect(76 + sw, -6 + sh, 360, 700, { bl: [50, 50] }, 0.46))
    .sub(rect(268, -20, 380, 240))
    .add(rect(0, XH - sh, 260, XH)) };
  L.u = { w: 416, lsb: 50, rsb: 50, shape: () => new Shape()
    .add(rect(416 - sw, 0, 416, XH))
    .add(rrect(0, -8, 416, XH, { bl: [138, 138] }, 0.46))
    .sub(rrect(sw, -8 + sh, 416 - sw, XH + 20, { bl: [74, 76] }, 0.46)) };
  L.v = { w: 420, lsb: 24, rsb: 24, shape: () => new Shape().add(poly([0, XH], [78, XH], [210, 96], [342, XH], [420, XH], [250, 0], [170, 0])) };
  L.w = { w: 576, lsb: 24, rsb: 24, shape: () => new Shape().add(poly(
    [0, XH], [74, XH], [154, 116], [252, XH], [324, XH], [422, 116], [502, XH], [576, XH],
    [470, 0], [390, 0], [288, 380], [186, 0], [106, 0]
  )) };
  L.x = { w: 404, lsb: 26, rsb: 26, shape: () => new Shape().add(slantBar(42, 0, 362, XH, 84)).add(slantBar(362, 0, 42, XH, 84)) };
  L.y = { w: 420, lsb: 24, rsb: 24, shape: () => new Shape()
    .add(poly([0, XH], [78, XH], [210, 108], [342, XH], [420, XH], [180, -200], [102, -200], [170, 0])) };
  L.z = { w: 376, lsb: 34, rsb: 34, shape: () => new Shape()
    .add(rect(0, XH - sh, 376, XH)).add(rect(0, 0, 376, sh)).add(poly([286, XH - 8], [376, XH - 8], [90, 8], [0, 8])) };
  // Dotless i para í
  L.dotlessi = { w: 100, lsb: 54, rsb: 54, shape: () => new Shape().add(rect(14, 0, 14 + sw, XH)) };
  return L;
}

// ---------- Numerais 0–9 (largura fixa DIGIT_ADV = 500) ----------
function buildDigits() {
  const D = {}, DW = 420;
  D['0'] = { adv: DIGIT_ADV, w: DW, shape: () => ring(0, -10, DW, H + 10, 152, 162, SW, SH) };
  D['1'] = { adv: DIGIT_ADV, w: DW, shape: () => new Shape()
    .add(rect(182, 0, 182 + SW, H))
    .add(poly([80, 540], [190, H], [260, H], [260, 626], [182, 626], [102, 492]))
    .add(rect(86, 0, 356, SH)) };
  D['2'] = { adv: DIGIT_ADV, w: DW, shape: () => new Shape()
    .add(rrect(6, 354, DW - 6, H + 10, [140, 140], 0.46))
    .sub(rrect(6 + SW, 354 + SH, DW - 6 - SW, H + 10 - SH, [68, 66], 0.46))
    .sub(rect(-20, 330, 270, 504))
    .add(poly([316, 444], [412, 444], [108, 64], [0, 64]))
    .add(rect(0, 0, DW, SH)) };
  D['3'] = { adv: DIGIT_ADV, w: DW, shape: () => new Shape()
    .add(rrect(12, 326, DW - 6, H + 10, [132, 132], 0.46))
    .add(rrect(0, -10, DW, 404, [138, 138], 0.46))
    .sub(rrect(12 + SW, 400, DW - 6 - SW, H + 10 - SH, [64, 62], 0.46))
    .sub(rrect(SW, -10 + SH, DW - SW, 330, [68, 64], 0.46))
    .sub(rect(-30, 400, 174, 504)).sub(rect(-30, 206, 174, 330)) };
  D['4'] = { adv: DIGIT_ADV, w: DW, shape: () => new Shape()
    .add(rect(270, 0, 270 + SW, H)).add(rect(0, 208, DW, 208 + SH))
    .add(poly([0, 224], [250, H], [336, H], [88, 224])) };
  D['5'] = { adv: DIGIT_ADV, w: DW, shape: () => new Shape()
    .add(rect(20, H - SH, DW - 16, H)).add(rect(20, 350, 20 + SW, H))
    .add(rrect(0, -10, DW, 434, [138, 138], 0.46))
    .sub(rrect(SW, -10 + SH, DW - SW, 434 - SH, [68, 66], 0.46))
    .sub(rect(-30, 204, 176, 362)) };
  D['6'] = { adv: DIGIT_ADV, w: DW, shape: () => {
    const s = ring(0, -10, DW, H + 10, 144, 154, SW, SH);
    s.sub(rect(218, 412, DW + 30, 520));
    s.add(rrect(0, -10, DW, 424, [138, 138], 0.46));
    s.sub(rrect(SW, -10 + SH, DW - SW, 424 - SH, [68, 66], 0.46));
    return s;
  }};
  D['7'] = { adv: DIGIT_ADV, w: DW, shape: () => new Shape()
    .add(rect(0, H - SH, DW, H)).add(poly([334, H - 8], [DW, H - 8], [190, 0], [102, 0])) };
  D['8'] = { adv: DIGIT_ADV, w: DW, shape: () => new Shape()
    .add(rrect(14, 332, DW - 14, H + 10, [134, 132], 0.46))
    .add(rrect(0, -10, DW, 402, [140, 138], 0.46))
    .sub(rrect(14 + SW, 400, DW - 14 - SW, H + 10 - SH, [64, 62], 0.46))
    .sub(rrect(SW, -10 + SH, DW - SW, 334, [68, 64], 0.46)) };
  D['9'] = { adv: DIGIT_ADV, w: DW, shape: () => {
    const s = ring(0, -10, DW, H + 10, 144, 154, SW, SH);
    s.sub(rect(-30, 200, 202, 308));
    s.add(rrect(0, 296, DW, H + 10, [138, 138], 0.46));
    s.sub(rrect(SW, 296 + SH, DW - SW, H + 10 - SH, [68, 66], 0.46));
    return s;
  }};
  return D;
}

// ---------- Pontuação e símbolos ----------
function buildPunct() {
  const P = {};
  const dot = (x, y, sz = 86) => rrect(x, y, x + sz, y + sz, 16);
  P['.'] = { w: 88, lsb: 42, rsb: 42, shape: () => new Shape().add(dot(0, 0, 88)) };
  P[','] = { w: 92, lsb: 40, rsb: 42, shape: () => new Shape().add(poly([10, 88], [92, 88], [92, 0], [34, -124], [-8, -124], [24, 0], [10, 0])) };
  P[':'] = { w: 88, lsb: 42, rsb: 42, shape: () => new Shape().add(dot(0, 0, 88)).add(dot(0, 360, 88)) };
  P[';'] = { w: 92, lsb: 40, rsb: 42, shape: () => new Shape().add(dot(4, 360, 88)).add(poly([10, 88], [92, 88], [92, 0], [34, -124], [-8, -124], [24, 0], [10, 0])) };
  P['!'] = { w: 92, lsb: 48, rsb: 48, shape: () => new Shape().add(dot(2, 0, 88)).add(rect(8, 164, 84, H)) };
  P['?'] = { w: 380, lsb: 32, rsb: 34, shape: () => new Shape()
    .add(rrect(0, 350, 380, H + 10, [134, 134], 0.46))
    .sub(rrect(SW, 350 + SH, 380 - SW, H + 10 - SH, [64, 64], 0.46))
    .sub(rect(-30, 320, 190, 500))
    .add(rect(150, 174, 150 + SW, 404))
    .add(dot(146, 0, 88)) };
  P["'"] = { w: 76, lsb: 40, rsb: 40, shape: () => new Shape().add(poly([6, H], [76, H], [60, 500], [16, 500])) };
  P['"'] = { w: 196, lsb: 38, rsb: 38, shape: () => new Shape().add(poly([6, H], [76, H], [60, 500], [16, 500])).add(poly([120, H], [190, H], [174, 500], [130, 500])) };
  P['('] = { w: 204, lsb: 36, rsb: 24, shape: () => new Shape()
    .add(rrect(0, -120, 420, H + 50, [190, 260], 0.46))
    .sub(rrect(76, -120 + 36, 460, H + 50 - 36, [130, 220], 0.46))
    .sub(rect(204, -160, 500, H + 90)) };
  P[')'] = { w: 204, lsb: 24, rsb: 36, shape: () => new Shape()
    .add(rrect(-216, -120, 204, H + 50, [190, 260], 0.46))
    .sub(rrect(-256, -120 + 36, 128, H + 50 - 36, [130, 220], 0.46))
    .sub(rect(-300, -160, 0, H + 90)) };
  P['['] = { w: 192, lsb: 44, rsb: 24, shape: () => new Shape().add(rect(0, -110, 68, H + 40)).add(rect(0, H - 24, 192, H + 40)).add(rect(0, -110, 192, -46)) };
  P[']'] = { w: 192, lsb: 24, rsb: 44, shape: () => new Shape().add(rect(124, -110, 192, H + 40)).add(rect(0, H - 24, 192, H + 40)).add(rect(0, -110, 192, -46)) };
  P['/'] = { w: 296, lsb: 18, rsb: 18, shape: () => new Shape().add(poly([0, -90], [76, -90], [296, H + 40], [220, H + 40])) };
  P['\\'] = { w: 296, lsb: 18, rsb: 18, shape: () => new Shape().add(poly([0, H + 40], [76, H + 40], [296, -90], [220, -90])) };
  P['-'] = { w: 240, lsb: 38, rsb: 38, shape: () => new Shape().add(rect(0, 240, 240, 304)) };
  P['–'] = { w: 340, lsb: 38, rsb: 38, shape: () => new Shape().add(rect(0, 240, 340, 304)) };
  P['—'] = { w: 520, lsb: 32, rsb: 32, shape: () => new Shape().add(rect(0, 240, 520, 304)) };
  P['−'] = { w: 320, lsb: 38, rsb: 38, shape: () => new Shape().add(rect(0, 244, 320, 308)) };
  P['+'] = { w: 360, lsb: 38, rsb: 38, shape: () => new Shape().add(rect(0, 244, 360, 308)).add(rect(148, 100, 212, 452)) };
  P['='] = { w: 360, lsb: 38, rsb: 38, shape: () => new Shape().add(rect(0, 348, 360, 412)).add(rect(0, 168, 360, 232)) };
  P['×'] = { w: 340, lsb: 38, rsb: 38, shape: () => new Shape().add(strokeBar(40, 146, 300, 406, 66)).add(strokeBar(40, 406, 300, 146, 66)) };
  P['<'] = { w: 330, lsb: 34, rsb: 34, shape: () => new Shape().add(poly([0, 276], [316, 464], [330, 396], [118, 276], [330, 156], [316, 88])) };
  P['>'] = { w: 330, lsb: 34, rsb: 34, shape: () => new Shape().add(poly([330, 276], [14, 464], [0, 396], [212, 276], [0, 156], [14, 88])) };
  P['‹'] = { w: 230, lsb: 28, rsb: 28, shape: () => new Shape().add(poly([0, 276], [210, 456], [230, 394], [96, 276], [230, 158], [210, 96])) };
  P['›'] = { w: 230, lsb: 28, rsb: 28, shape: () => new Shape().add(poly([230, 276], [20, 456], [0, 394], [134, 276], [0, 158], [20, 96])) };
  P['%'] = { w: 540, lsb: 32, rsb: 32, shape: () => new Shape()
    .add(poly([90, 0], [156, 0], [450, H], [384, H]))
    .add(rrect(0, 444, 212, H, [74, 74], 0.46)).sub(rrect(56, 500, 156, H - 56, [30, 30], 0.46))
    .add(rrect(328, 0, 540, 276, [74, 74], 0.46)).sub(rrect(384, 56, 484, 220, [30, 30], 0.46)) };
  P['$'] = { w: 432, lsb: 38, rsb: 38, shape: () => new Shape()
    .add(rrect(10, 326, 422, H + 4, [136, 136], 0.46))
    .add(rrect(0, -4, 432, 404, [140, 140], 0.46))
    .sub(rrect(10 + SW, 400, 422 - SW, H + 4 - SH, [64, 62], 0.46)).sub(rect(236, 400, 460, 504))
    .sub(rrect(SW, -4 + SH, 432 - SW, 330, [68, 64], 0.46)).sub(rect(-30, 212, 196, 330))
    .add(rect(188, -100, 244, H + 90)) };
  P['#'] = { w: 460, lsb: 28, rsb: 28, shape: () => new Shape()
    .add(slantBar(124, 0, 174, H, 66)).add(slantBar(296, 0, 346, H, 66))
    .add(rect(20, 456, 460, 522)).add(rect(0, 198, 440, 264)) };
  P['&'] = { w: 472, lsb: 34, rsb: 30, shape: () => new Shape()
    .add(rrect(0, -10, 392, 392, [132, 132], 0.46))
    .add(rrect(44, 340, 348, H + 10, [118, 118], 0.46))
    .sub(rrect(SW, -10 + SH, 392 - SW, 392 - SH, [62, 60], 0.46))
    .sub(rrect(44 + 70, 340 + 62, 348 - 70, H + 10 - 62, [50, 50], 0.46))
    .sub(rect(290, 256, 440, 424))
    .add(poly([174, 386], [254, 386], [472, 0], [390, 0]))
    .add(poly([324, 256], [410, 256], [336, 42], [258, 96])) };
  P['@'] = { w: 560, lsb: 32, rsb: 32, shape: () => {
    const s = ring(0, -40, 560, H + 20, 190, 200, 62, 58);
    s.sub(rect(310, -60, 580, 100));
    s.add(rrect(136, 152, 424, 520, [104, 108], 0.46));
    s.sub(rrect(198, 210, 362, 462, [52, 56], 0.46));
    s.add(rect(364, 152, 424, 520));
    s.add(rrect(364, 152, 560, 370, { br: [110, 110] }, 0.46));
    s.sub(rect(424, 210, 498, 396));
    return s;
  }};
  P['*'] = { w: 320, lsb: 28, rsb: 28, shape: () => {
    const s = new Shape(), cx = 160, cy = 540, r = 144;
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + i * Math.PI / 3;
      s.add(strokeBar(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 56));
    }
    return s;
  }};
  P['°'] = { w: 216, lsb: 28, rsb: 28, shape: () => ring(0, 480, 216, H, 92, 92, 52, 52) };
  P['º'] = { w: 232, lsb: 28, rsb: 28, shape: () => ring(0, 410, 232, H, 88, 92, 54, 52).add(rect(8, 316, 224, 366)) };
  P['ª'] = { w: 244, lsb: 26, rsb: 26, shape: () => new Shape()
    .add(poly([0, 410], [88, H], [156, H], [244, 410], [186, 410], [168, 468], [76, 468], [58, 410]))
    .sub(poly([90, 518], [154, 518], [126, 654], [118, 654]))
    .add(rect(8, 316, 236, 366)) };
  P['…'] = { w: 380, lsb: 36, rsb: 36, shape: () => new Shape().add(dot(0, 0, 84)).add(dot(148, 0, 84)).add(dot(296, 0, 84)) };
  P['•'] = { w: 192, lsb: 48, rsb: 48, shape: () => new Shape().add(ellipse(96, 276, 88, 88)) };
  P['·'] = { w: 112, lsb: 48, rsb: 48, shape: () => new Shape().add(dot(14, 232, 84)) };
  P['→'] = { w: 520, lsb: 34, rsb: 34, shape: () => new Shape().add(rect(0, 244, 440, 308)).add(poly([286, 474], [374, 474], [520, 276], [374, 78], [286, 78], [414, 276])) };
  P['←'] = { w: 520, lsb: 34, rsb: 34, shape: () => new Shape().add(rect(80, 244, 520, 308)).add(poly([234, 474], [146, 474], [0, 276], [146, 78], [234, 78], [106, 276])) };
  P['↑'] = { w: 420, lsb: 34, rsb: 34, shape: () => new Shape().add(rect(178, 40, 242, 540)).add(poly([20, 410], [210, 660], [400, 410], [322, 410], [210, 560], [98, 410])) };
  P['↓'] = { w: 420, lsb: 34, rsb: 34, shape: () => new Shape().add(rect(178, 140, 242, 660)).add(poly([20, 290], [210, 40], [400, 290], [322, 290], [210, 140], [98, 290])) };
  P['↻'] = { w: 480, lsb: 30, rsb: 30, shape: () => {
    const s = ring(20, 60, 460, 580, 200, 200, 66, 64);
    s.sub(rect(270, 290, 500, 480));
    s.add(poly([264, 628], [462, 522], [320, 384]));
    return s;
  }};
  P['★'] = { w: 520, lsb: 30, rsb: 30, shape: () => {
    const pts = [], cx = 260, cy = 320, R = 264, r = 108;
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 - i * Math.PI / 5, rad = i % 2 === 0 ? R : r;
      pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
    }
    return new Shape().add(poly(...pts));
  }};
  return P;
}

export function buildTextoFont() {
  const U = buildUpper();
  const L = buildLower();
  const D = buildDigits();
  const P = buildPunct();

  const glyphs = [];
  const notdef = new Shape().add(rect(40, 0, 400, H)).sub(rect(96, 56, 344, H - 56));
  glyphs.push({ name: '.notdef', codes: [], advance: 460, contours: finish(notdef.resolve()) });
  glyphs.push({ name: 'space', codes: [0x20, 0xa0], advance: 240, contours: [] });

  const emit = (name, codes, def) => {
    const resolved = def.shape().resolve();
    const lsb = def.adv != null ? Math.round((def.adv - def.w) / 2) : (def.lsb ?? 36);
    const adv = def.adv != null ? def.adv : Math.round(lsb + def.w + (def.rsb ?? 36));
    glyphs.push({ name, codes, advance: adv, contours: finish(resolved, { dx: lsb }) });
  };

  for (let i = 0; i < 26; i++) { const ch = String.fromCharCode(65 + i); emit(ch, [65 + i], U[ch]); }
  for (let i = 0; i < 26; i++) { const ch = String.fromCharCode(97 + i); emit(ch, [97 + i], L[ch]); }
  for (let i = 0; i < 10; i++) { const ch = String(i); emit('d' + ch, [48 + i], D[ch]); }

  // Acentos maiúsculos
  const accU = [
    ['Á', 'A', s => s.add(acute(248, 768))],
    ['À', 'A', s => s.add(grave(248, 768))],
    ['Â', 'A', s => s.add(circumflex(248, 768))],
    ['Ã', 'A', s => s.add(tilde(248, 780))],
    ['É', 'E', s => s.add(acute(202, 768))],
    ['Ê', 'E', s => s.add(circumflex(202, 768))],
    ['Í', 'I', s => s.add(acute(56, 768))],
    ['Ó', 'O', s => s.add(acute(238, 768))],
    ['Ô', 'O', s => s.add(circumflex(238, 768))],
    ['Õ', 'O', s => s.add(tilde(238, 780))],
    ['Ú', 'U', s => s.add(acute(229, 768))],
    ['Ü', 'U', s => s.use(diaeresis(229, 774))],
    ['Ç', 'C', s => s.use(cedilla(234))],
  ];
  for (const [ch, base, mod] of accU) {
    const def = U[base];
    emit(ch, [ch.charCodeAt(0)], { ...def, shape: () => { const s = def.shape(); mod(s); return s; } });
  }

  // Acentos minúsculos
  const accL = [
    ['á', 'a', s => s.add(acute(206, 596))],
    ['à', 'a', s => s.add(grave(206, 596))],
    ['â', 'a', s => s.add(circumflex(206, 596))],
    ['ã', 'a', s => s.add(tilde(206, 608))],
    ['é', 'e', s => s.add(acute(206, 596))],
    ['ê', 'e', s => s.add(circumflex(206, 596))],
    ['í', 'dotlessi', s => s.add(acute(50, 596))],
    ['ó', 'o', s => s.add(acute(212, 596))],
    ['ô', 'o', s => s.add(circumflex(212, 596))],
    ['õ', 'o', s => s.add(tilde(212, 608))],
    ['ú', 'u', s => s.add(acute(208, 596))],
    ['ü', 'u', s => s.use(diaeresis(208, 604))],
    ['ç', 'c', s => s.use(cedilla(204))],
  ];
  for (const [ch, base, mod] of accL) {
    const def = L[base];
    emit(ch, [ch.charCodeAt(0)], { ...def, shape: () => { const s = def.shape(); mod(s); return s; } });
  }

  for (const [ch, def] of Object.entries(P)) emit('u' + ch.charCodeAt(0).toString(16), [ch.charCodeAt(0)], def);

  const kernPairs = [
    ['A', 'V', -36], ['V', 'A', -36], ['A', 'T', -36], ['T', 'A', -36],
    ['L', 'T', -38], ['L', 'V', -38], ['P', 'A', -36], ['F', 'A', -34],
    ['T', 'o', -34], ['T', 'e', -34], ['T', 'a', -34], ['T', 'r', -30],
    ['V', 'o', -28], ['V', 'e', -28], ['V', 'a', -28],
    ['W', 'o', -24], ['W', 'e', -24], ['W', 'a', -24],
    ['Y', 'o', -34], ['Y', 'e', -34], ['Y', 'a', -34],
    ['P', '.', -54], ['P', ',', -54], ['F', '.', -48], ['F', ',', -48],
    ['r', '.', -32], ['r', ',', -32], ['v', '.', -32], ['v', ',', -32],
  ].map(([a, b, v]) => [a.charCodeAt(0), b.charCodeAt(0), v]);

  return {
    meta: { family: 'Giro Texto', subfamily: 'Regular', fullName: 'Giro Texto', psName: 'GiroTexto-Regular', version: '1.000' },
    metrics: { upm: 1000, ascent: 940, descent: -220, capHeight: H, xHeight: XH, weightClass: 500, widthClass: 4, italicAngle: 0, caretRise: 1, caretRun: 0 },
    glyphs,
    kernPairs,
  };
}
