// Definição dos glifos de "Giro Display": condensada, pesada, itálica 12°,
// cortes diagonais e terminais inspirados em ponteiros e tiques de conta-giros.
import { Shape, poly, rrect, ellipse, contour, finish } from './geometry.mjs';

const H = 720;          // altura de maiúsculas
const SW = 112;         // espessura vertical
const SH = 92;          // espessura horizontal
const SLANT = Math.tan(12 * Math.PI / 180);
const PIVOT = 360;
const DIGIT_ADV = 520;  // largura fixa (tabular) para 0–9

const rect = (x0, y0, x1, y1) => rrect(x0, y0, x1, y1, 0);
const chRect = (x0, y0, x1, y1, corners) => rrect(x0, y0, x1, y1, corners);

/** Haste diagonal com extremidades horizontais em y0 e y1 e largura horizontal w. */
function slantBar(x0, y0, x1, y1, w) {
  const hw = w / 2;
  return poly([x0 - hw, y0], [x1 - hw, y1], [x1 + hw, y1], [x0 + hw, y0]);
}

/** Barra inclinada entre (x0,y0) e (x1,y1) com espessura perpendicular t. */
function strokeBar(x0, y0, x1, y1, t) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L * (t / 2), ny = dx / L * (t / 2);
  return poly([x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]);
}

/** Anel retangular arredondado (base para O, C, G, Q, D, U, 0). */
function ring(x0, y0, x1, y1, rx = 132, ry = 136, sw = SW, sh = SH, a = 0.50) {
  const s = new Shape();
  s.add(rrect(x0, y0, x1, y1, [rx, ry], a));
  const irx = Math.max(18, rx - sw * 0.78), iry = Math.max(18, ry - sh * 0.78);
  s.sub(rrect(x0 + sw, y0 + sh, x1 - sw, y1 - sh, [irx, iry], a));
  return s;
}

// ---------- Acentos (centrados em cx, acima de H = 720) ----------
function acute(cx, y = 768) {
  return poly([cx - 28, y], [cx + 22, y], [cx + 106, y + 126], [cx + 14, y + 126]);
}
function grave(cx, y = 768) {
  return poly([cx - 22, y], [cx + 28, y], [cx - 14, y + 126], [cx - 106, y + 126]);
}
function circumflex(cx, y = 768) {
  const s = new Shape();
  s.add(poly([cx - 122, y], [cx - 64, y], [cx, y + 72], [cx + 64, y], [cx + 122, y], [cx + 28, y + 126], [cx - 28, y + 126]));
  return s.resolve();
}
function tilde(cx, y = 782) {
  // Onda limpa de 2 arcos suaves
  return contour([
    [cx - 124, y + 16, 1], [cx - 88, y + 104, 0], [cx - 28, y + 102, 1],
    [cx + 8, y + 100, 0], [cx + 24, y + 62, 1],
    [cx + 42, y + 36, 0], [cx + 66, y + 38, 1],
    [cx + 88, y + 40, 0], [cx + 102, y + 92, 1],
    [cx + 132, y + 78, 1], [cx + 104, y - 10, 0], [cx + 44, y - 8, 1],
    [cx + 6, y - 6, 0], [cx - 14, y + 32, 1],
    [cx - 32, y + 58, 0], [cx - 56, y + 56, 1],
    [cx - 80, y + 54, 0], [cx - 94, y + 2, 1],
  ]);
}
function diaeresis(cx, y = 776) {
  const s = new Shape();
  s.add(rrect(cx - 108, y, cx - 22, y + 92, { tl: { c: 16 }, br: { c: 16 } }));
  s.add(rrect(cx + 22, y, cx + 108, y + 92, { tl: { c: 16 }, br: { c: 16 } }));
  return s.resolve();
}
function cedilla(cx) {
  const s = new Shape();
  s.add(rect(cx - 26, -64, cx + 28, 20));
  s.add(rrect(cx - 56, -162, cx + 68, -42, [34, 34], 0.48));
  s.sub(rrect(cx - 82, -114, cx + 10, -84, 0));
  s.sub(rect(cx - 82, -168, cx - 26, -98));
  return s;
}

// ---------- Letras base A–Z ----------
function buildLetters() {
  const L = {};

  // A: topo chanfrado + pernas diagonais sólidas + travessa energética
  L.A = {
    w: 500, lsb: 18, rsb: 18,
    shape: () => {
      const s = new Shape();
      s.add(poly([0, 0], [176, H], [324, H], [500, 0], [380, 0], [340, 152], [160, 152], [120, 0]));
      s.sub(poly([184, 244], [316, 244], [258, 560], [242, 560]));
      return s;
    }
  };

  // B: haste esquerda com chanfro superior + dois bojos tensos
  L.B = {
    w: 468, lsb: 48, rsb: 34,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, 160, H, { tl: { c: [42, 42] } }));
      s.add(rrect(40, 326, 444, H, { tr: [130, 130], br: [110, 110] }, 0.50));
      s.add(rrect(40, 0, 468, 412, { tr: [120, 120], br: [136, 136] }, 0.50));
      s.sub(rrect(SW, 414, 332, H - SH, { tr: [58, 58], br: [52, 52] }, 0.48));
      s.sub(rrect(SW, SH, 354, 328, { tr: [54, 54], br: [62, 62] }, 0.48));
      return s;
    }
  };

  // C: anel aberto com cortes diagonais nos terminais
  L.C = {
    w: 452, lsb: 34, rsb: 30,
    shape: () => {
      const s = ring(0, -10, 464, H + 10, 140, 150, SW, SH);
      s.sub(poly([250, 214], [520, 214], [520, 496], [250, 496]));
      // Corte diagonal no terminal superior e inferior
      s.sub(poly([452, 468], [520, 468], [520, 560], [430, 560]));
      return s;
    }
  };

  // D: haste reta com chanfro leve + curva tensa à direita
  L.D = {
    w: 468, lsb: 48, rsb: 34,
    shape: () => {
      const s = new Shape();
      s.add(rrect(0, 0, 468, H, { tl: { c: [42, 42] }, tr: [158, 168], br: [158, 168] }, 0.50));
      s.sub(rrect(SW, SH, 468 - SW, H - SH, { tr: [76, 86], br: [76, 86] }, 0.48));
      return s;
    }
  };

  // E: três braços com ponta cortada em diagonal (estilo marcador)
  L.E = {
    w: 410, lsb: 48, rsb: 30,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, SW, H, { tl: { c: [38, 38] } }));
      s.add(poly([40, H - SH], [410, H - SH], [392, H], [40, H]));
      s.add(poly([40, 320], [362, 320], [344, 320 + SH], [40, 320 + SH]));
      s.add(poly([40, 0], [410, 0], [392, SH], [40, SH]));
      return s;
    }
  };

  // F
  L.F = {
    w: 396, lsb: 48, rsb: 24,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, SW, H, { tl: { c: [38, 38] } }));
      s.add(poly([40, H - SH], [396, H - SH], [378, H], [40, H]));
      s.add(poly([40, 314], [352, 314], [334, 314 + SH], [40, 314 + SH]));
      return s;
    }
  };

  // G: C + esporão interno firme
  L.G = {
    w: 468, lsb: 34, rsb: 34,
    shape: () => {
      const s = ring(0, -10, 468, H + 10, 140, 150, SW, SH);
      s.sub(rect(248, 360, 520, 504));
      s.add(rect(240, 304, 468, 392));
      s.add(rect(468 - SW, 0, 468, 392));
      return s;
    }
  };

  // H
  L.H = {
    w: 458, lsb: 48, rsb: 48,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, SW, H, { tl: { c: [36, 36] } }));
      s.add(rect(458 - SW, 0, 458, H));
      s.add(rect(60, 318, 400, 318 + SH));
      return s;
    }
  };

  // I: haste limpa com chanfro no topo
  L.I = {
    w: 140, lsb: 52, rsb: 52,
    shape: () => new Shape().add(chRect(14, 0, 14 + SW, H, { tl: { c: [32, 32] } }))
  };

  // J
  L.J = {
    w: 396, lsb: 28, rsb: 46,
    shape: () => {
      const s = ring(0, -10, 396, H + 10, 132, 142, SW, SH);
      s.sub(rect(-20, 232, 396 - SW - 2, H + 30));
      s.add(rect(396 - SW, 220, 396, H));
      return s;
    }
  };

  // K: haste + duas diagonais em ângulo de ponteiro
  L.K = {
    w: 472, lsb: 48, rsb: 24,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, SW, H, { tl: { c: [36, 36] } }));
      s.add(poly([94, 312], [336, H], [468, H], [218, 364], [472, 0], [340, 0], [140, 286], [94, 240]));
      return s;
    }
  };

  // L
  L.L = {
    w: 386, lsb: 48, rsb: 24,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, SW, H, { tl: { c: [36, 36] } }));
      s.add(poly([40, 0], [386, 0], [368, SH], [40, SH]));
      return s;
    }
  };

  // M: condensada, pernas firmes, V central nítido
  L.M = {
    w: 586, lsb: 46, rsb: 46,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, 108, H, { tl: { c: [34, 34] } }));
      s.add(rect(478, 0, 586, H));
      s.add(poly([0, H], [122, H], [293, 270], [464, H], [586, H], [478, 460], [344, 140], [242, 140], [108, 460]));
      return s;
    }
  };

  // N
  L.N = {
    w: 472, lsb: 48, rsb: 48,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, 108, H, { tl: { c: [34, 34] } }));
      s.add(rect(364, 0, 472, H));
      s.add(poly([0, H], [124, H], [472, 0], [348, 0]));
      return s;
    }
  };

  // O
  L.O = {
    w: 472, lsb: 34, rsb: 34,
    shape: () => ring(0, -10, 472, H + 10, 146, 152, SW, SH)
  };

  // P
  L.P = {
    w: 454, lsb: 48, rsb: 28,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, SW, H, { tl: { c: [38, 38] } }));
      s.add(rrect(40, 290, 454, H, { tr: [136, 136], br: [136, 136] }, 0.50));
      s.sub(rrect(SW, 290 + SH, 454 - SW, H - SH, { tr: [58, 58], br: [58, 58] }, 0.48));
      return s;
    }
  };

  // Q: O + cauda diagonal cortante (ponteiro!)
  L.Q = {
    w: 472, lsb: 34, rsb: 34,
    shape: () => {
      const s = ring(0, -10, 472, H + 10, 146, 152, SW, SH);
      s.add(poly([258, 130], [362, 130], [488, -68], [380, -68]));
      return s;
    }
  };

  // R: P + perna diagonal com corte
  L.R = {
    w: 468, lsb: 48, rsb: 26,
    shape: () => {
      const s = new Shape();
      s.add(chRect(0, 0, SW, H, { tl: { c: [38, 38] } }));
      s.add(rrect(40, 304, 452, H, { tr: [132, 132], br: [120, 120] }, 0.50));
      s.sub(rrect(SW, 304 + SH, 452 - SW, H - SH, { tr: [54, 54], br: [52, 52] }, 0.48));
      s.add(poly([232, 326], [352, 326], [468, 0], [344, 0]));
      return s;
    }
  };

  // S: duas cápsulas conectadas por barra central firme, aberturas limpas
  L.S = {
    w: 448, lsb: 34, rsb: 34,
    shape: () => {
      const s = new Shape();
      // Anel superior
      s.add(rrect(8, 316, 440, H + 10, [132, 130], 0.50));
      // Anel inferior
      s.add(rrect(0, -10, 448, 408, [136, 134], 0.50));
      // Furo superior (abre para a direita)
      s.sub(rrect(8 + SW, 406, 440 - SW, H + 10 - SH, [50, 46], 0.48));
      s.sub(rect(240, 406, 480, 506));
      // Furo inferior (abre para a esquerda)
      s.sub(rrect(SW, -10 + SH, 448 - SW, 318, [52, 48], 0.48));
      s.sub(rect(-30, 214, 210, 318));
      return s;
    }
  };

  // T: barra superior com chanfro esquerdo + haste central
  L.T = {
    w: 440, lsb: 18, rsb: 18,
    shape: () => {
      const s = new Shape();
      s.add(poly([18, H], [440, H], [422, H - SH], [0, H - SH]));
      s.add(rect(220 - SW / 2, 0, 220 + SW / 2, H - 20));
      return s;
    }
  };

  // U
  L.U = {
    w: 462, lsb: 46, rsb: 46,
    shape: () => {
      const s = ring(0, -10, 462, H + 160, 146, 152, SW, SH);
      s.sub(rect(-30, H, 500, H + 200));
      return s;
    }
  };

  // V
  L.V = {
    w: 488, lsb: 18, rsb: 18,
    shape: () => new Shape().add(poly([0, H], [122, H], [244, 166], [366, H], [488, H], [312, 0], [176, 0]))
  };

  // W
  L.W = {
    w: 636, lsb: 18, rsb: 18,
    shape: () => new Shape().add(poly(
      [0, H], [110, H], [186, 186], [268, H], [368, H], [450, 186], [526, H], [636, H],
      [512, 0], [404, 0], [318, 434], [232, 0], [124, 0]
    ))
  };

  // X
  L.X = {
    w: 472, lsb: 20, rsb: 20,
    shape: () => {
      const s = new Shape();
      s.add(slantBar(66, 0, 406, H, 128));
      s.add(slantBar(406, 0, 66, H, 128));
      return s;
    }
  };

  // Y
  L.Y = {
    w: 468, lsb: 18, rsb: 18,
    shape: () => {
      const s = new Shape();
      s.add(poly([0, H], [126, H], [234, 412], [342, H], [468, H], [290, 290], [290, 0], [178, 0], [178, 290]));
      return s;
    }
  };

  // Z
  L.Z = {
    w: 444, lsb: 30, rsb: 30,
    shape: () => {
      const s = new Shape();
      s.add(poly([16, H], [444, H], [444, H - SH], [16, H - SH]));
      s.add(poly([0, 0], [430, 0], [412, SH], [0, SH]));
      s.add(poly([310, H - 10], [444, H - 10], [134, 10], [0, 10]));
      return s;
    }
  };

  return L;
}

// ---------- Numerais 0–9 (largura fixa DIGIT_ADV = 520) ----------
function buildDigits() {
  const D = {};
  const DW = 448; // conteúdo de 0..448 centrado em DIGIT_ADV = 520 (margem 36 cada lado)

  // 0: anel condensado com corte diagonal interno discreto (estilo painel)
  D['0'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = ring(0, -10, DW, H + 10, 144, 152, SW, SH);
      // Pequeno traço diagonal interno (ponteiro)
      s.add(strokeBar(138, 240, 310, 480, 56));
      return s;
    }
  };

  // 1: haste forte com bico angular + base firme, centrado em DW
  D['1'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = new Shape();
      s.add(rect(182, 0, 182 + SW, H));
      s.add(poly([64, 526], [194, H], [294, H], [294, 616], [188, 616], [96, 468]));
      s.add(poly([72, 0], [392, 0], [376, SH - 4], [72, SH - 4]));
      return s;
    }
  };

  // 2: arco superior + diagonal forte + base cortada
  D['2'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = new Shape();
      s.add(rrect(4, 344, DW - 4, H + 10, [138, 138], 0.50));
      s.sub(rrect(4 + SW, 344 + SH, DW - 4 - SW, H + 10 - SH, [50, 48], 0.48));
      s.sub(rect(-20, 320, 290, 494));
      s.add(poly([320, 434], [444, 434], [148, 86], [0, 86]));
      s.add(poly([0, 0], [DW, 0], [DW - 18, SH], [0, SH]));
      return s;
    }
  };

  // 3
  D['3'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = new Shape();
      s.add(rrect(8, 320, DW - 4, H + 10, [132, 132], 0.50));
      s.add(rrect(0, -10, DW, 408, [136, 136], 0.50));
      s.sub(rrect(8 + SW, 408, DW - 4 - SW, H + 10 - SH, [48, 46], 0.48));
      s.sub(rrect(SW, -10 + SH, DW - SW, 320, [52, 48], 0.48));
      s.sub(rect(-30, 408, 184, 502));
      s.sub(rect(-30, 212, 184, 320));
      return s;
    }
  };

  // 4: diagonal afiada + barra + haste
  D['4'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = new Shape();
      s.add(rect(274, 0, 274 + SW, H));
      s.add(rect(0, 206, DW, 206 + SH));
      s.add(poly([0, 224], [244, H], [358, H], [118, 224]));
      return s;
    }
  };

  // 5
  D['5'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = new Shape();
      s.add(poly([20, H], [DW - 12, H], [DW - 28, H - SH], [20, H - SH]));
      s.add(rect(20, 336, 20 + SW, H));
      s.add(rrect(0, -10, DW, 444, [136, 136], 0.50));
      s.sub(rrect(SW, -10 + SH, DW - SW, 444 - SH, [52, 50], 0.48));
      s.sub(rect(-30, 208, 178, 354));
      return s;
    }
  };

  // 6
  D['6'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = ring(0, -10, DW, H + 10, 140, 146, SW, SH);
      s.sub(rect(226, 402, DW + 30, 514));
      s.add(rrect(0, -10, DW, 434, [136, 136], 0.50));
      s.sub(rrect(SW, -10 + SH, DW - SW, 434 - SH, [52, 50], 0.48));
      return s;
    }
  };

  // 7
  D['7'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = new Shape();
      s.add(poly([12, H], [DW, H], [DW, H - SH], [0, H - SH]));
      s.add(poly([322, H - 10], [DW, H - 10], [220, 0], [98, 0]));
      return s;
    }
  };

  // 8
  D['8'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = new Shape();
      s.add(rrect(12, 320, DW - 12, H + 10, [132, 130], 0.50));
      s.add(rrect(0, -10, DW, 412, [138, 136], 0.50));
      s.sub(rrect(12 + SW, 410, DW - 12 - SW, H + 10 - SH, [48, 46], 0.48));
      s.sub(rrect(SW, -10 + SH, DW - SW, 322, [54, 50], 0.48));
      return s;
    }
  };

  // 9
  D['9'] = {
    adv: DIGIT_ADV, w: DW,
    shape: () => {
      const s = ring(0, -10, DW, H + 10, 140, 146, SW, SH);
      s.sub(rect(-30, 206, 222, 318));
      s.add(rrect(0, 286, DW, H + 10, [136, 136], 0.50));
      s.sub(rrect(SW, 286 + SH, DW - SW, H + 10 - SH, [52, 50], 0.48));
      return s;
    }
  };

  return D;
}

// ---------- Pontuação e símbolos ----------
function buildPunct() {
  const P = {};
  const dot = (x, y, sz = 108) => rrect(x, y, x + sz, y + sz, { tl: { c: 16 }, br: { c: 16 } });

  P['.'] = { w: 112, lsb: 42, rsb: 42, shape: () => new Shape().add(dot(0, 0, 112)) };
  P[','] = { w: 116, lsb: 38, rsb: 42, shape: () => new Shape().add(poly([12, 112], [116, 112], [116, 0], [42, -138], [-12, -138], [26, 0], [12, 0])) };
  P[':'] = { w: 112, lsb: 42, rsb: 42, shape: () => new Shape().add(dot(0, 0, 112)).add(dot(0, 390, 112)) };
  P[';'] = { w: 116, lsb: 38, rsb: 42, shape: () => new Shape().add(dot(4, 390, 112)).add(poly([12, 112], [116, 112], [116, 0], [42, -138], [-12, -138], [26, 0], [12, 0])) };
  P['!'] = { w: 120, lsb: 48, rsb: 48, shape: () => new Shape().add(dot(4, 0, 112)).add(poly([4, 176], [116, 176], [120, H], [0, H])) };
  P['?'] = {
    w: 416, lsb: 30, rsb: 34,
    shape: () => {
      const s = new Shape();
      s.add(rrect(0, 344, 416, H + 10, [134, 134], 0.50));
      s.sub(rrect(SW, 344 + SH, 416 - SW, H + 10 - SH, [48, 48], 0.48));
      s.sub(rect(-30, 310, 210, 496));
      s.add(rect(152, 180, 152 + SW, 404));
      s.add(dot(152, 0, 112));
      return s;
    }
  };
  P["'"] = { w: 104, lsb: 40, rsb: 40, shape: () => new Shape().add(poly([10, H], [104, H], [84, 480], [18, 480])) };
  P['"'] = { w: 236, lsb: 38, rsb: 38, shape: () => new Shape().add(poly([10, H], [104, H], [84, 480], [18, 480])).add(poly([142, H], [236, H], [216, 480], [150, 480])) };
  P['('] = {
    w: 220, lsb: 36, rsb: 24,
    shape: () => {
      const s = new Shape();
      s.add(rrect(0, -120, 440, H + 60, [200, 260], 0.46));
      s.sub(rrect(102, -120 + 40, 480, H + 60 - 40, [130, 210], 0.46));
      s.sub(rect(220, -160, 520, H + 100));
      return s;
    }
  };
  P[')'] = {
    w: 220, lsb: 24, rsb: 36,
    shape: () => {
      const s = new Shape();
      s.add(rrect(-220, -120, 220, H + 60, [200, 260], 0.46));
      s.sub(rrect(-260, -120 + 40, 118, H + 60 - 40, [130, 210], 0.46));
      s.sub(rect(-300, -160, 0, H + 100));
      return s;
    }
  };
  P['['] = { w: 216, lsb: 44, rsb: 24, shape: () => new Shape().add(rect(0, -110, 92, H + 50)).add(rect(0, H - 30, 216, H + 50)).add(rect(0, -110, 216, -30)) };
  P[']'] = { w: 216, lsb: 24, rsb: 44, shape: () => new Shape().add(rect(124, -110, 216, H + 50)).add(rect(0, H - 30, 216, H + 50)).add(rect(0, -110, 216, -30)) };
  P['/'] = { w: 320, lsb: 16, rsb: 16, shape: () => new Shape().add(poly([0, -90], [102, -90], [320, H + 50], [218, H + 50])) };
  P['\\'] = { w: 320, lsb: 16, rsb: 16, shape: () => new Shape().add(poly([0, H + 50], [102, H + 50], [320, -90], [218, -90])) };
  P['-'] = { w: 260, lsb: 36, rsb: 36, shape: () => new Shape().add(poly([0, 290], [260, 290], [244, 382], [16, 382])) };
  P['–'] = { w: 360, lsb: 36, rsb: 36, shape: () => new Shape().add(poly([0, 294], [360, 294], [344, 378], [16, 378])) };
  P['—'] = { w: 540, lsb: 32, rsb: 32, shape: () => new Shape().add(poly([0, 296], [540, 296], [524, 376], [16, 376])) };
  P['−'] = { w: 340, lsb: 36, rsb: 36, shape: () => new Shape().add(rect(0, 296, 340, 382)) };
  P['+'] = { w: 380, lsb: 36, rsb: 36, shape: () => new Shape().add(rect(0, 296, 380, 382)).add(rect(147, 150, 233, 528)) };
  P['='] = { w: 380, lsb: 36, rsb: 36, shape: () => new Shape().add(rect(0, 412, 380, 494)).add(rect(0, 210, 380, 292)) };
  P['×'] = { w: 380, lsb: 36, rsb: 36, shape: () => new Shape().add(strokeBar(44, 186, 336, 492, 86)).add(strokeBar(44, 492, 336, 186, 86)) };
  P['<'] = { w: 360, lsb: 32, rsb: 32, shape: () => new Shape().add(poly([0, 340], [344, 540], [360, 444], [148, 340], [360, 236], [344, 140])) };
  P['>'] = { w: 360, lsb: 32, rsb: 32, shape: () => new Shape().add(poly([360, 340], [16, 540], [0, 444], [212, 340], [0, 236], [16, 140])) };
  P['‹'] = { w: 260, lsb: 28, rsb: 28, shape: () => new Shape().add(poly([0, 340], [238, 530], [260, 446], [120, 340], [260, 234], [238, 150])) };
  P['›'] = { w: 260, lsb: 28, rsb: 28, shape: () => new Shape().add(poly([260, 340], [22, 530], [0, 446], [140, 340], [0, 234], [22, 150])) };
  P['%'] = {
    w: 580, lsb: 28, rsb: 28,
    shape: () => {
      const s = new Shape();
      s.add(poly([86, 0], [174, 0], [494, H], [406, H]));
      s.add(rrect(0, 424, 232, H, [74, 74], 0.48));
      s.sub(rrect(68, 492, 164, H - 68, [28, 28], 0.46));
      s.add(rrect(348, 0, 580, 296, [74, 74], 0.48));
      s.sub(rrect(416, 68, 512, 228, [28, 28], 0.46));
      return s;
    }
  };
  P['$'] = {
    w: 448, lsb: 34, rsb: 34,
    shape: () => {
      const s = new Shape();
      s.add(rrect(8, 316, 440, H + 4, [132, 130], 0.50));
      s.add(rrect(0, -4, 448, 408, [136, 134], 0.50));
      s.sub(rrect(8 + SW, 406, 440 - SW, H + 4 - SH, [50, 46], 0.48));
      s.sub(rect(240, 406, 480, 506));
      s.sub(rrect(SW, -4 + SH, 448 - SW, 318, [52, 48], 0.48));
      s.sub(rect(-30, 214, 210, 318));
      s.add(rect(188, -110, 260, H + 96));
      return s;
    }
  };
  P['#'] = {
    w: 484, lsb: 26, rsb: 26,
    shape: () => {
      const s = new Shape();
      s.add(slantBar(128, 0, 178, H, 86));
      s.add(slantBar(308, 0, 358, H, 86));
      s.add(rect(20, 448, 484, 534));
      s.add(rect(0, 188, 464, 274));
      return s;
    }
  };
  P['&'] = {
    w: 492, lsb: 30, rsb: 26,
    shape: () => {
      const s = new Shape();
      // Laço inferior
      s.add(rrect(0, -10, 412, 404, [132, 132], 0.50));
      // Laço superior
      s.add(rrect(44, 344, 368, H + 10, [118, 118], 0.50));
      s.sub(rrect(SW, -10 + SH, 412 - SW, 404 - SH, [48, 46], 0.48));
      s.sub(rrect(44 + 92, 344 + 82, 368 - 92, H + 10 - 82, [36, 36], 0.46));
      // Abre a direita do meio e puxa perna para baixo-direita
      s.sub(rect(310, 264, 460, 434));
      s.add(poly([174, 396], [282, 396], [492, 0], [380, 0]));
      s.add(poly([340, 260], [452, 260], [360, 46], [262, 112]));
      return s;
    }
  };
  P['@'] = {
    w: 580, lsb: 30, rsb: 30,
    shape: () => {
      const s = ring(0, -40, 580, H + 20, 190, 200, 82, 76);
      s.sub(rect(310, -60, 600, 110));
      s.add(ring(136, 146, 444, 540, 100, 104, 78, 74).resolve()[0]);
      s.sub(rrect(214, 220, 366, 466, [40, 42], 0.46));
      s.add(rect(368, 146, 446, 540));
      s.add(rrect(368, 146, 580, 380, { br: [110, 110] }, 0.48));
      s.sub(rrect(446, 222, 498, 410, 0));
      return s;
    }
  };
  P['*'] = {
    w: 360, lsb: 24, rsb: 24,
    shape: () => {
      const s = new Shape(), cx = 180, cy = 530, r = 160;
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + i * Math.PI / 3;
        s.add(strokeBar(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 74));
      }
      return s;
    }
  };
  P['°'] = {
    w: 240, lsb: 26, rsb: 26,
    shape: () => ring(0, 470, 240, H, 92, 92, 66, 66)
  };
  P['º'] = {
    w: 256, lsb: 26, rsb: 26,
    shape: () => {
      const s = ring(0, 390, 256, H, 88, 92, 68, 66);
      s.add(rect(8, 286, 248, 344));
      return s;
    }
  };
  P['ª'] = {
    w: 272, lsb: 24, rsb: 24,
    shape: () => {
      const s = new Shape();
      s.add(poly([0, 390], [92, H], [180, H], [272, 390], [202, 390], [182, 456], [90, 456], [70, 390]));
      s.sub(poly([104, 514], [168, 514], [140, 646], [132, 646]));
      s.add(rect(10, 286, 262, 344));
      return s;
    }
  };
  P['…'] = {
    w: 444, lsb: 36, rsb: 36,
    shape: () => new Shape().add(dot(0, 0, 104)).add(dot(170, 0, 104)).add(dot(340, 0, 104))
  };
  P['•'] = { w: 220, lsb: 48, rsb: 48, shape: () => new Shape().add(ellipse(110, 360, 104, 104)) };
  P['·'] = { w: 140, lsb: 48, rsb: 48, shape: () => new Shape().add(dot(16, 304, 108)) };

  // Setas e símbolos de HUD/UI
  P['→'] = {
    w: 560, lsb: 32, rsb: 32,
    shape: () => new Shape()
      .add(rect(0, 314, 460, 406))
      .add(poly([300, 580], [412, 580], [560, 360], [412, 140], [300, 140], [430, 360]))
  };
  P['←'] = {
    w: 560, lsb: 32, rsb: 32,
    shape: () => new Shape()
      .add(rect(100, 314, 560, 406))
      .add(poly([260, 580], [148, 580], [0, 360], [148, 140], [260, 140], [130, 360]))
  };
  P['↑'] = {
    w: 460, lsb: 32, rsb: 32,
    shape: () => new Shape()
      .add(rect(184, 40, 276, 560))
      .add(poly([20, 410], [230, 680], [440, 410], [344, 410], [230, 558], [116, 410]))
  };
  P['↓'] = {
    w: 460, lsb: 32, rsb: 32,
    shape: () => new Shape()
      .add(rect(184, 160, 276, 680))
      .add(poly([20, 310], [230, 40], [440, 310], [344, 310], [230, 162], [116, 310]))
  };
  P['↻'] = {
    w: 520, lsb: 30, rsb: 30,
    shape: () => {
      const s = ring(20, 80, 500, 620, 210, 210, 88, 84);
      s.sub(rect(280, 310, 540, 520));
      s.add(poly([274, 666], [496, 556], [336, 404]));
      return s;
    }
  };
  P['★'] = {
    w: 560, lsb: 28, rsb: 28,
    shape: () => {
      const pts = [], cx = 280, cy = 350, R = 290, r = 118;
      for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 - i * Math.PI / 5;
        const rad = i % 2 === 0 ? R : r;
        pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
      }
      return new Shape().add(poly(...pts));
    }
  };

  return P;
}

// ---------- Montagem completa de Giro Display ----------
export function buildDisplayFont() {
  const letters = buildLetters();
  const digits = buildDigits();
  const punct = buildPunct();

  const glyphs = [];
  // 0: .notdef
  const notdef = new Shape();
  notdef.add(rect(40, 0, 420, H));
  notdef.sub(rect(112, 72, 348, H - 72));
  glyphs.push({ name: '.notdef', codes: [], advance: 480, contours: finish(notdef.resolve(), { slant: SLANT, pivot: PIVOT }) });

  // Espaço e NBSP
  glyphs.push({ name: 'space', codes: [0x20, 0xa0], advance: 230, contours: [] });

  const emit = (name, codes, def, dxExtra = 0) => {
    const resolved = def.shape().resolve();
    const lsb = def.adv != null ? Math.round((def.adv - def.w) / 2) : (def.lsb ?? 36);
    const adv = def.adv != null ? def.adv : Math.round(lsb + def.w + (def.rsb ?? 36));
    const contours = finish(resolved, { slant: SLANT, pivot: PIVOT, dx: lsb + dxExtra });
    glyphs.push({ name, codes, advance: adv, contours });
  };

  // A–Z (mapeando a–z para os mesmos glifos caixa-alta)
  for (let i = 0; i < 26; i++) {
    const ch = String.fromCharCode(65 + i);
    const lc = 97 + i;
    emit(ch, [65 + i, lc], letters[ch]);
  }

  // 0–9 (largura fixa)
  for (let i = 0; i < 10; i++) {
    const ch = String(i);
    emit('d' + ch, [48 + i], digits[ch]);
  }

  // Acentos do português (maiúsculas + minúsculas mapeadas no mesmo glifo)
  const accented = [
    ['Á', 'á', 'A', s => s.add(acute(250))],
    ['À', 'à', 'A', s => s.add(grave(250))],
    ['Â', 'â', 'A', s => s.use(circumflex(250))],
    ['Ã', 'ã', 'A', s => s.add(tilde(250))],
    ['É', 'é', 'E', s => s.add(acute(205))],
    ['Ê', 'ê', 'E', s => s.use(circumflex(205))],
    ['Í', 'í', 'I', s => s.add(acute(70))],
    ['Ó', 'ó', 'O', s => s.add(acute(236))],
    ['Ô', 'ô', 'O', s => s.use(circumflex(236))],
    ['Õ', 'õ', 'O', s => s.add(tilde(236))],
    ['Ú', 'ú', 'U', s => s.add(acute(231))],
    ['Ü', 'ü', 'U', s => s.use(diaeresis(231))],
    ['Ç', 'ç', 'C', s => s.use(cedilla(242))],
  ];
  for (const [up, lo, base, mod] of accented) {
    const def = letters[base];
    emit(up, [up.charCodeAt(0), lo.charCodeAt(0)], {
      ...def,
      shape: () => { const s = def.shape(); mod(s); return s; }
    });
  }

  // Pontuação e símbolos
  for (const [ch, def] of Object.entries(punct)) {
    emit('u' + ch.charCodeAt(0).toString(16), [ch.charCodeAt(0)], def);
  }

  // Kerning básico (aplicado a maiúsculas, minúsculas e variantes acentuadas)
  const A_GRP = 'AÁÀÂÃaáàâã';
  const E_GRP = 'EÉÊeéê';
  const O_GRP = 'OÓÔÕoóôõ';
  const U_GRP = 'UÚÜuúü';
  const C_GRP = 'CÇcç';
  const grp = ch => {
    if (ch === 'A') return A_GRP;
    if (ch === 'E') return E_GRP;
    if (ch === 'O') return O_GRP;
    if (ch === 'U') return U_GRP;
    if (ch === 'C') return C_GRP;
    return ch + ch.toLowerCase();
  };

  const baseKern = [
    ['A', 'V', -48], ['V', 'A', -48],
    ['A', 'W', -38], ['W', 'A', -38],
    ['A', 'Y', -48], ['Y', 'A', -48],
    ['A', 'T', -44], ['T', 'A', -46],
    ['L', 'T', -46], ['L', 'V', -48], ['L', 'W', -38], ['L', 'Y', -52],
    ['P', 'A', -42], ['F', 'A', -42],
    ['T', 'O', -26], ['T', 'C', -24], ['T', 'G', -24], ['T', 'Q', -24],
    ['V', 'O', -24], ['W', 'O', -20], ['Y', 'O', -26],
    ['R', 'T', -22], ['R', 'V', -24], ['R', 'Y', -26],
    ['K', 'O', -22], ['K', 'C', -20],
    ['P', '.', -64], ['P', ',', -64], ['F', '.', -60], ['F', ',', -60],
    ['T', '.', -52], ['T', ',', -52], ['V', '.', -48], ['V', ',', -48],
    ['W', '.', -38], ['W', ',', -38], ['Y', '.', -52], ['Y', ',', -52],
    ['A', "'", -40], ['A', '"', -40], ['L', "'", -48], ['L', '"', -48],
  ];

  const kernPairs = [];
  for (const [l, r, v] of baseKern) {
    const ls = /[A-Z]/.test(l) ? grp(l) : l;
    const rs = /[A-Z]/.test(r) ? grp(r) : r;
    for (const a of ls) for (const b of rs) kernPairs.push([a.charCodeAt(0), b.charCodeAt(0), v]);
  }

  return {
    meta: {
      family: 'Giro Display',
      subfamily: 'Regular',
      fullName: 'Giro Display',
      psName: 'GiroDisplay-Regular',
      version: '1.000',
    },
    metrics: {
      upm: 1000,
      ascent: 950,
      descent: -220,
      capHeight: H,
      xHeight: 560,
      weightClass: 800,
      widthClass: 3, // Condensed
      italicAngle: -12,
      caretRise: 1000,
      caretRun: Math.round(1000 * SLANT),
    },
    glyphs,
    kernPairs,
  };
}
