// Pontuação de drift: ângulo × velocidade × tempo, corrente com multiplicador, muro e trechos técnicos. Puro JS.
import { clamp } from '../core/math.js';

const MIN_ANGLE = .2, MIN_SPEED = 8.5, GRACE = 1.15, SPIN = 1.9, WALL = 1.7;

export class DriftScorer {
  constructor(world) { this.world = world; this.reset(); }
  reset() { this.total = 0; this.bestChain = 0; this.longest = 0; this._open(); }
  _open() { this.current = 0; this.mult = 1; this.chain = 0; this.active = false; this.idle = 0; this.angle = 0; this.side = 0; this.time = 0; this.wall = false; this.wallT = 0; this.lost = ''; }
  /** zone: multiplicador do trecho; fwd: componente da velocidade no sentido da prova (m/s; pião no lugar não pontua). → pontos creditados neste quadro (fim da corrente) ou 0; `lost` diz por que uma corrente caiu. */
  update(v, dt, zone = 1, fwd = Infinity) {
    this.lost = ''; const sp = Math.hypot(v.vel[0], v.vel[2]), a = sp > 4 ? Math.atan2(v.lateralSpeed, v.speed) : 0, abs = Math.abs(a);
    for (const e of v.events) if (e.type === 'hit' && !e.scrape) { if (e.impulse > 7) return this._drop('batida'); if (e.impulse > 2.2 && this.chain) this.mult = Math.max(1, this.mult - 1.5); } else if (e.type === 'reset') return this._drop('reposicionado');
    if (this.chain && abs > SPIN && sp > 5) return this._drop('rodou');
    const on = v.onGround && abs > MIN_ANGLE && abs < SPIN && sp > MIN_SPEED && fwd > 3; this.active = on; this.angle = abs * 57.2958;
    if (on) {
      if (!this.chain) { this.chain = 1; this.side = Math.sign(a); } else if (this.idle > .12 || Math.sign(a) !== this.side) { this.chain++; this.side = Math.sign(a); this.mult = Math.min(8, this.mult + .5); }
      this.idle = 0; this.time += dt; this.wallT -= dt; if (this.wallT <= 0) { this.wallT = .12; this.wall = this._wallNear(v, a); }
      this.mult = Math.min(8, this.mult + dt * .28); this.current += 130 * clamp(abs / .5, .4, 1.8) * (sp / 20) * zone * (this.wall ? 1.6 : 1) * dt; return 0;
    }
    this.wall = false; if (!this.chain) return 0; if ((this.idle += dt) < GRACE) return 0; return this.bank();
  }
  /** Fecha a corrente e credita. */
  bank() { const pts = Math.round(this.current * this.mult); if (pts < 60) { this._open(); return 0; } this.total += pts; this.bestChain = Math.max(this.bestChain, pts); this.longest = Math.max(this.longest, this.time); this._open(); return pts; }
  _drop(why) { const had = this.current * this.mult > 250; this._open(); this.lost = had ? why : ''; return 0; }
  _wallNear(v, a) { // traseira do lado de fora da derrapagem
    const s = a > 0 ? 1 : -1, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), rx = -fz * s, rz = fx * s, L = v.spec.length * .42, W = v.spec.width / 2;
    return this.world.colliders.raycast(v.pos[0] - fx * L + rx * W * .5, v.pos[2] - fz * L + rz * W * .5, rx, rz, WALL + W, v.pos[1] + .5) < WALL + W * .5;
  }
}
