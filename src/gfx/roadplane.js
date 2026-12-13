// Altura da pista deduzida dos próprios triângulos KIND.ROAD enviados ao renderizador, e o plano do reflexo ajustado a ela.
import { WORLD_STRIDE, KIND } from '../core/meshbuilder.js';

const C = 4, key = (cx, cz) => (cx + 4096) * 8192 + cz + 4096;
const AHEAD = [0, 5, 11, 18, 27, 38, 52], WEIGHT = [1, 1, .9, .7, .45, .28, .15];

export class RoadPlane {
  constructor() { this.cells = new Map(); this.y = 0; this.sx = 0; this.sz = 0; this.valid = false; this.plane = new Float32Array([0, 1, 0, 0]); this.age = 0; }
  /** Rasteriza os triângulos de pista de uma malha de mundo numa grade de 4 m (várias alturas por célula). */
  addMesh(m) {
    const f = new Float32Array(m.vertices), u8 = new Uint8Array(m.vertices), S = WORLD_STRIDE, I = m.indices;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2]; if (u8[a * S + 29] !== KIND.ROAD) continue;
      const ax = f[a * 8], ay = f[a * 8 + 1], az = f[a * 8 + 2], bx = f[b * 8], by = f[b * 8 + 1], bz = f[b * 8 + 2], cx = f[c * 8], cy = f[c * 8 + 1], cz = f[c * 8 + 2], den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(den) < 1e-4) continue;
      const x0 = Math.floor(Math.min(ax, bx, cx) / C), x1 = Math.floor(Math.max(ax, bx, cx) / C), z0 = Math.floor(Math.min(az, bz, cz) / C), z1 = Math.floor(Math.max(az, bz, cz) / C); if ((x1 - x0) * (z1 - z0) > 4e4) continue;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
        const x = (i + .5) * C, z = (j + .5) * C, u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, w = 1 - u - v;
        if (u < -.15 || v < -.15 || w < -.15) continue; const y = u * ay + v * by + w * cy, k = key(i, j), l = this.cells.get(k);
        if (!l) this.cells.set(k, [y]); else if (!l.some(q => Math.abs(q - y) < .6)) l.push(y);
      }
    }
  }
  /** Altura da pista mais próxima de yRef em (x,z), ou NaN. */
  height(x, z, yRef, tol = 3) { const l = this.cells.get(key(Math.floor(x / C), Math.floor(z / C))); let b = NaN, e = tol; if (l) for (const y of l) { const d = Math.abs(y - yRef); if (d < e) { e = d; b = y; } } return b; }
  /** Ajusta o plano à pista sob e à frente da câmera. → Float32Array [nx,ny,nz,d] ou null. */
  fit(camera, dt, focus) {
    let fx = camera.target[0] - camera.pos[0], fz = camera.target[2] - camera.pos[2]; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    const ox = focus ? focus[0] : camera.pos[0] + fx * 4, oz = focus ? focus[2] : camera.pos[2] + fz * 4, cy = focus ? focus[1] + .6 : camera.pos[1];
    let y = NaN; const list = this.cells.get(key(Math.floor(ox / C), Math.floor(oz / C))); if (list) { let b = -1e9; for (const q of list) if (q < cy + .6 && q > b) b = q; if (b > cy - 60) y = b; }
    if (y !== y) { for (let r = 1; r <= 6 && y !== y; r++) for (let a = 0; a < 8; a++) { const q = this.height(ox + Math.cos(a * .785) * r * 6, oz + Math.sin(a * .785) * r * 6, cy - 3, 12); if (q === q) { y = q; break; } } }
    if (y !== y) { this.age += dt; if (this.age > .5) this.valid = false; return this.valid ? this.plane : null; }
    let sw = 0, sd = 0, sh = 0, sdd = 0, sdh = 0, yp = y, slope = 0, dp = 0;
    for (let i = 0; i < AHEAD.length; i++) { const d = AHEAD[i], h = this.height(ox + fx * d, oz + fz * d, yp + slope * (d - dp), 1.2 + d * .05); if (h !== h) continue; if (d > dp) slope = (h - yp) / (d - dp) * .5 + slope * .5; yp = h; dp = d; const w = WEIGHT[i]; sw += w; sd += w * d; sh += w * h; sdd += w * d * d; sdh += w * d * h; }
    let s = 0, y0 = y; if (sw > 1.5) { s = (sw * sdh - sd * sh) / (sw * sdd - sd * sd || 1); y0 = (sh - s * sd) / sw; }
    const snap = !this.valid || Math.abs(this.y + this.sx * ox + this.sz * oz - y0) > 2.5, k = snap ? 1 : 1 - Math.exp(-10 * dt);
    this.sx += (s * fx - this.sx) * k; this.sz += (s * fz - this.sz) * k; const c = y0 - this.sx * ox - this.sz * oz; this.y = c; this.valid = true; this.age = 0;
    return this.set(this.y, this.sx, this.sz);
  }
  set(c, sx, sz) { const n = 1 / Math.hypot(sx, 1, sz), p = this.plane; p[0] = -sx * n; p[1] = n; p[2] = -sz * n; p[3] = -c * n; return p; }
  /** Plano imposto por quem chama: { y, n } num ponto de referência. */
  force(g, x, z) { const n = g.n || [0, 1, 0], p = this.plane; p[0] = n[0]; p[1] = n[1]; p[2] = n[2]; p[3] = -(n[0] * x + n[1] * g.y + n[2] * z); return p; }
}
