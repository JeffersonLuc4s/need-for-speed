// Partículas na CPU em pools fixos por família; tudo sai em uma draw call com alfa pré-multiplicado (aditivo e opaco convivem).
import { InstancePool } from './decals.js';

const rnd = (a, b) => a + (b - a) * Math.random(), GREY = [.82, .82, .84], DUST = [.5, .4, .28], SPARK = [1, .55, .16], STILL = [0, 0, 0];
// família → [capacidade, peso (m/s²), arrasto (1/s), maciez (m), iluminada, aditiva, estica]
const FAM = { smoke: [620, -.5, 1.5, .7, 1, 0, 0], dust: [420, .6, 1.3, .6, 1, 0, 0], spray: [420, 7, 1.1, .25, 1, 0, 0], debris: [260, 13, .3, .03, 1, 0, 0], glass: [160, 12, .4, .02, 1, 0, 0], flame: [200, 0, 0, .12, 0, 1, 0], spark: [520, 11, .7, .04, 0, 1, 1] };
const ORDER = Object.keys(FAM), F = { x: 0, y: 1, z: 2, vx: 3, vy: 4, vz: 5, t: 6, life: 7, size: 8, grow: 9, rot: 10, spin: 11, r: 12, g: 13, b: 14, a: 15, cell: 16, floor: 17 }, K = 18;

export class Particles {
  constructor(gl, floorAt) {
    this.pools = {}; let total = 0; for (const n of ORDER) { const cap = FAM[n][0]; this.pools[n] = { d: new Float32Array(cap * K), cap, head: 0, live: 0 }; total += cap; }
    this.inst = new InstancePool(gl, total, 4); this.floorAt = floorAt; this.dt = 1 / 60; this.scale = 1; this.time = 0;
  }
  emit(fam, x, y, z, vx, vy, vz, life, size, grow, col, a, cell) {
    const P = this.pools[fam], d = P.d, o = P.head * K; P.head = (P.head + 1) % P.cap; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = 0; d[o + 7] = life; d[o + 8] = size; d[o + 9] = grow; d[o + 10] = rnd(0, 6.28); d[o + 11] = rnd(-1, 1); d[o + 12] = col[0]; d[o + 13] = col[1]; d[o + 14] = col[2]; d[o + 15] = a; d[o + 16] = cell; d[o + 17] = -1e9; return o;
  }
  /** Quantos emitir neste quadro para uma taxa por segundo. */
  rate(r) { const n = r * this.dt * this.scale; return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); }
  smoke(pos, vel, amount, color = GREY) { for (let i = this.rate(46 * amount); i > 0; i--) { const s = rnd(.22, .4); this.emit('smoke', pos[0] + rnd(-.12, .12), pos[1] + rnd(.04, .16), pos[2] + rnd(-.12, .12), vel[0] * .28 + rnd(-.8, .8), vel[1] * .2 + rnd(.35, 1.1), vel[2] * .28 + rnd(-.8, .8), rnd(1.1, 2.3) * (.6 + .5 * amount), s, rnd(1.1, 2.1), color, rnd(.22, .4) * (.45 + .55 * amount), Math.random() * 4 | 0); } }
  dust(pos, vel, amount, color = DUST) { for (let i = this.rate(34 * amount); i > 0; i--) this.emit('dust', pos[0] + rnd(-.2, .2), pos[1] + rnd(.02, .15), pos[2] + rnd(-.2, .2), vel[0] * .35 + rnd(-1, 1), rnd(.5, 1.6), vel[2] * .35 + rnd(-1, 1), rnd(.8, 1.7), rnd(.25, .45), rnd(1.3, 2.4), color, rnd(.2, .42) * (.4 + .6 * amount), 12 + (Math.random() * 4 | 0)); if (Math.random() < amount * .25 * this.scale) this.chunk('debris', pos, vel, .35, color, rnd(.015, .04)); }
  sparks(pos, vel, count) { const fl = this.floorAt(pos); for (let i = Math.ceil(count * this.scale); i > 0; i--) { const k = rnd(.25, .95), o = this.emit('spark', pos[0], pos[1], pos[2], vel[0] * k + rnd(-3.4, 3.4), vel[1] * k + rnd(.2, 4.6), vel[2] * k + rnd(-3.4, 3.4), rnd(.25, .85), rnd(.008, .018), 0, SPARK, rnd(5, 16), 8); this.pools.spark.d[o + F.floor] = fl; } }
  flame(pos, dir, strength, color, base = STILL) { const c = color || [.35, .55, 1], n = this.rate(95); for (let i = 0; i < n; i++) { const s = rnd(2, 5.5) * strength; this.emit('flame', pos[0], pos[1], pos[2], base[0] + dir[0] * s + rnd(-.25, .25), base[1] + dir[1] * s + rnd(-.1, .25), base[2] + dir[2] * s + rnd(-.25, .25), rnd(.06, .16) * (.6 + strength * .6), rnd(.07, .13) * (.6 + strength * .5), rnd(.5, 1.1), c, rnd(1.6, 3.4) * strength, 4 + (Math.random() * 4 | 0)); } }
  chunk(fam, pos, vel, spread, col, size) { const o = this.emit(fam, pos[0] + rnd(-.2, .2), pos[1] + rnd(0, .3), pos[2] + rnd(-.2, .2), vel[0] * rnd(.2, .8) + rnd(-4, 4) * spread, vel[1] * .3 + rnd(1, 5) * spread, vel[2] * rnd(.2, .8) + rnd(-4, 4) * spread, rnd(.9, 2.2), size, 0, col, 1, fam === 'glass' ? 11 : 10), d = this.pools[fam].d; d[o + F.spin] = rnd(-14, 14); d[o + F.floor] = this.floorAt(pos); }
  debris(pos, vel, count, color = [.16, .16, .17]) { for (let i = Math.ceil(count * this.scale); i > 0; i--) this.chunk('debris', pos, vel, 1, color, rnd(.01, .042)); }
  splash(pos, vel, amount) { for (let i = this.rate(60 * amount); i > 0; i--) this.emit('spray', pos[0] + rnd(-.15, .15), pos[1] + rnd(0, .1), pos[2] + rnd(-.15, .15), vel[0] * rnd(.35, .7) + rnd(-1, 1), rnd(1, 2.8) * (.5 + amount * .5), vel[2] * rnd(.35, .7) + rnd(-1, 1), rnd(.3, .75), rnd(.12, .26), rnd(1.3, 2.8), [.75, .82, .9], rnd(.14, .3) * (.4 + .6 * amount), Math.random() < .45 ? 9 : Math.random() * 4 | 0); }
  glassBurst(pos, vel) { for (let i = 0; i < 34 * this.scale; i++) this.chunk('glass', pos, vel, .9, [.8, 1, 1.05], rnd(.012, .035)); }
  clear() { for (const n of ORDER) { this.pools[n].d.fill(0); this.pools[n].live = 0; } }
  update(dt) {
    this.dt = dt; this.time += dt; const out = this.inst.data; let n = 0;
    for (const fam of ORDER) {
      const [cap, grav, drag, soft, lit, add, str] = FAM[fam], P = this.pools[fam], d = P.d, kd = Math.exp(-drag * dt), rigid = fam === 'debris' || fam === 'glass';
      for (let i = 0, o = 0; i < cap; i++, o += K) {
        const life = d[o + 7]; if (life <= 0) continue; const t = d[o + 6] += dt; if (t >= life) { d[o + 7] = 0; continue; }
        d[o + 3] *= kd; d[o + 4] = d[o + 4] * kd - grav * dt; d[o + 5] *= kd; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 10] += d[o + 11] * dt; d[o + 8] += d[o + 9] * dt * (rigid ? 0 : 1 - .5 * t / life);
        if (d[o + 1] < d[o + 17] + .02 && d[o + 4] < 0) { d[o + 1] = d[o + 17] + .02; d[o + 4] *= -.38; d[o + 3] *= .7; d[o + 5] *= .7; d[o + 11] *= .5; }
        const q = t / life, o2 = n++ * 16, fade = str ? 1 - q * q : rigid ? Math.min(1, (1 - q) * 4) : add ? 1 - q : Math.min(1, q * 9) * (1 - q) * (1 - q * .35);
        out[o2] = d[o]; out[o2 + 1] = d[o + 1]; out[o2 + 2] = d[o + 2]; out[o2 + 3] = d[o + 8]; const heat = str ? 1 - q * .75 : 1; out[o2 + 4] = d[o + 12]; out[o2 + 5] = d[o + 13] * heat; out[o2 + 6] = d[o + 14] * heat * heat; out[o2 + 7] = d[o + 15] * fade;
        out[o2 + 8] = d[o + 10]; out[o2 + 9] = d[o + 16]; out[o2 + 10] = add; out[o2 + 11] = soft; if (str) { out[o2 + 12] = d[o + 3] * .035; out[o2 + 13] = d[o + 4] * .035; out[o2 + 14] = d[o + 5] * .035; } else out[o2 + 12] = out[o2 + 13] = out[o2 + 14] = 0; out[o2 + 15] = lit;
      }
    }
    this.inst.n = n;
  }
  dispose() { this.inst.dispose(); }
}
