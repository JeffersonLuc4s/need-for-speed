// Disposição da textura da lataria (frações de 0..1 num canvas quadrado): lados, topo, frente, traseira, placa e amostras de material.
export const ATLAS = { sideR: [0, 0, 1, .25], sideL: [0, .25, 1, .25], top: [0, .5, 1, .34375], front: [0, .84375, .34, .15625], rear: [.34, .84375, .34, .15625], plate: [.69, .85, .15, .055] }; // [x, y, larg, alt]
/** Amostras: cor sRGB; alpha 0 = deixa ver a pintura. Células de 1/32 a partir de (.69, .92). */
export const SWATCH = { none: null, black: '#0b0c0e', silver: '#a9adb3', satin: '#17181b', red: '#7d0a0e', amber: '#c8650c', white: '#d9dde0', smoke: '#2a0607', carbon: '#15171a', copper: '#8a4a2a' };
const names = Object.keys(SWATCH), C = 1 / 32;
export const swatchRect = n => { const i = names.indexOf(n); return [.69 + (i % 9) * C, .918 + (i / 9 | 0) * C, C, C]; };
export const swatchUV = n => { const r = swatchRect(n); return [r[0] + C / 2, r[1] + C / 2]; };
/** Metros cobertos por cada vista. box: { len, zc, h, w } (zc = centro em z). */
export const atlasBox = dims => ({ len: Math.max(4.9, dims.length + .06), zc: (dims.rear - dims.front) / 2, h: Math.max(1.5, dims.height + .04), w: Math.max(2.12, dims.width + .06) });
/** Ponto da lataria → uv. reg: 'side' | 'top' | 'front' | 'rear'. */
export function bodyUV(box, reg, x, y, z, o) {
  if (reg === 'side') { const r = x >= 0 ? ATLAS.sideR : ATLAS.sideL, u = (z - box.zc) / box.len; o[0] = r[0] + (.5 + (x >= 0 ? -u : u)) * r[2]; o[1] = r[1] + (1 - y / box.h) * r[3]; }
  else if (reg === 'top') { const r = ATLAS.top; o[0] = r[0] + (.5 - (z - box.zc) / box.len) * r[2]; o[1] = r[1] + (.5 + x / box.w) * r[3]; }
  else { const r = ATLAS[reg]; o[0] = r[0] + (.5 + (reg === 'front' ? -x : x) / box.w) * r[2]; o[1] = r[1] + (1 - Math.min(1, y / 1.02)) * r[3]; }
  return o;
}
