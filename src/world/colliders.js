// Conjunto de colisores estáticos (segmentos verticais = paredes; círculos = postes/árvores) com hash espacial. Puro JS.
import { segT } from '../core/math.js';

const CELL = 24;
const key = (a, b) => (a + 2048) * 4096 + (b + 2048);

/** Tipos de parede: afetam som, faísca e atrito. */
export const WALL = { BUILDING: 1, RAIL: 2, CONCRETE: 3, BARRIER: 4, FENCE: 5, TREE: 6, POLE: 7, CONTAINER: 8, BOUND: 9 };

export class ColliderSet {
  constructor() { this.items = []; this.grid = new Map(); this.free = []; this.mark = 1; }
  _put(it, x0, z0, x1, z1) {
    const id = this.free.length ? this.free.pop() : this.items.length; it.id = id; it.m = 0; it.cells = []; this.items[id] = it;
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { const k = key(a, b); let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(it); it.cells.push(k); }
    return id;
  }
  /** Parede vertical de (x0,z0) a (x1,z1), entre as alturas y0 e y1. Colide dos dois lados. */
  addSegment(x0, z0, x1, z1, y0, y1, kind = WALL.BUILDING) {
    return this._put({ seg: true, x0, z0, x1, z1, y0, y1, kind }, Math.min(x0, x1) - 1, Math.min(z0, z1) - 1, Math.max(x0, x1) + 1, Math.max(z0, z1) + 1);
  }
  /** Retângulo orientado (4 segmentos). sx/sz = largura total nos eixos locais. → ids */
  addBox(cx, cz, sx, sz, yaw, y0, y1, kind = WALL.BUILDING) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (x, z) => [cx + x * c + z * s, cz - x * s + z * c], a = sx / 2, b = sz / 2, q = [P(-a, -b), P(a, -b), P(a, b), P(-a, b)];
    return q.map((p, i) => this.addSegment(p[0], p[1], q[(i + 1) % 4][0], q[(i + 1) % 4][1], y0, y1, kind));
  }
  /** Círculo (poste/árvore). prop: dado livre; se prop.breakable, a física chama world.hitProp(prop, veículo) em vez de bloquear. */
  addCircle(x, z, r, y0, y1, kind = WALL.POLE, prop = null) { return this._put({ seg: false, x, z, r, y0, y1, kind, prop }, x - r - 1, z - r - 1, x + r + 1, z + r + 1); }
  remove(id) {
    const it = this.items[id]; if (!it) return; for (const k of it.cells) { const c = this.grid.get(k), i = c.indexOf(it); if (i >= 0) { c[i] = c[c.length - 1]; c.pop(); } }
    this.items[id] = null; this.free.push(id);
  }
  /** Chama fn(item) uma vez por colisor cuja célula toca o círculo (x,z,r) e cuja faixa vertical cruza [y0,y1]. */
  query(x, z, r, y0, y1, fn) {
    const m = ++this.mark, a0 = Math.floor((x - r) / CELL), a1 = Math.floor((x + r) / CELL), b0 = Math.floor((z - r) / CELL), b1 = Math.floor((z + r) / CELL);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const c = this.grid.get(key(a, b)); if (!c) continue; for (let i = 0; i < c.length; i++) { const it = c[i]; if (it.m === m) continue; it.m = m; if (it.y1 >= y0 && it.y0 <= y1) fn(it); } }
  }
  /** Raio no plano xz (câmera, linha de visão). → distância até o primeiro segmento, ou maxD */
  raycast(x, z, dx, dz, maxD, y) {
    let best = maxD; const steps = Math.ceil(maxD / CELL) + 1, seen = ++this.mark;
    for (let k = 0; k <= steps; k++) {
      const px = x + dx * Math.min(k * CELL, maxD), pz = z + dz * Math.min(k * CELL, maxD), ca = Math.floor(px / CELL), cb = Math.floor(pz / CELL);
      for (let a = ca - 1; a <= ca + 1; a++) for (let b = cb - 1; b <= cb + 1; b++) { const c = this.grid.get(key(a, b)); if (!c) continue;
        for (const it of c) { if (it.m === seen || !it.seg || y < it.y0 || y > it.y1) continue; it.m = seen; const sx = it.x1 - it.x0, sz = it.z1 - it.z0, den = dx * sz - dz * sx; if (Math.abs(den) < 1e-9) continue; const t = ((it.x0 - x) * sz - (it.z0 - z) * sx) / den, u = ((it.x0 - x) * dz - (it.z0 - z) * dx) / den; if (t >= 0 && t < best && u >= 0 && u <= 1) best = t; } }
      if (best < k * CELL) break;
    }
    return best;
  }
  /** Ponto mais próximo de um segmento-colisor. */
  static closest(it, x, z, o) { const t = segT(x, z, it.x0, it.z0, it.x1, it.z1); o[0] = it.x0 + (it.x1 - it.x0) * t; o[1] = it.z0 + (it.z1 - it.z0) * t; return o; }
}
