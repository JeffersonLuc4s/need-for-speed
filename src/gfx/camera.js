// Câmera de renderização (só matrizes). O comportamento (perseguição, capô, cinema) fica em src/game/camerarig.js.
import { m4, mPerspective, mLookAt, mMul, mInvert, frustumPlanes, DEG } from '../core/math.js';

export class Camera {
  constructor() { this.pos = [0, 5, 10]; this.target = [0, 0, 0]; this.up = [0, 1, 0]; this.fov = 62; this.near = 0.15; this.far = 5200; this.roll = 0; this.view = m4(); this.proj = m4(); this.viewProj = m4(); this.invView = m4(); this.planes = new Float32Array(24); this.aspect = 16 / 9; }
  update(aspect = this.aspect) {
    this.aspect = aspect; let up = this.up;
    if (this.roll) { // inclina o "para cima" em torno da direção de visão
      const fx = this.target[0] - this.pos[0], fz = this.target[2] - this.pos[2], l = Math.hypot(fx, fz) || 1, s = Math.sin(this.roll), c = Math.cos(this.roll); up = [-fz / l * s, c, fx / l * s];
    }
    mPerspective(this.proj, this.fov * DEG, aspect, this.near, this.far); mLookAt(this.view, this.pos, this.target, up); mMul(this.viewProj, this.proj, this.view); mInvert(this.invView, this.view); frustumPlanes(this.planes, this.viewProj); return this;
  }
  /** Projeta ponto do mundo → [x, y] em 0..1 da tela, ou null se atrás. */
  project(x, y, z) { const m = this.viewProj, w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w <= 0.01) return null; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5, .5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5]; }
}
