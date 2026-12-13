// Progresso na rota: distância percorrida à prova de atalho, volta, contramão, fora de rota e parciais para diferenças em segundos. Puro JS.
import { clamp, lerp } from '../core/math.js';

const BACK = 10, AHEAD = 15;     // janela de busca em amostras (~4 m)
const SPLIT = 20;                // m entre registros de passagem
const GATE_M = 9, OFF_M = 13;    // m além da pista + calçada: portão de checkpoint válido / fora de rota

/** Percurso da prova: rota + voltas + portões. `total` é sempre medido a partir da linha de largada. */
export class Track {
  constructor(route, laps = 1) {
    this.route = route; this.laps = route.closed ? Math.max(1, Math.round(laps) || 1) : 1;
    this.lapLen = route.closed ? route.length : route.finishS - route.startS; this.dist = this.lapLen * this.laps;
    const n = Math.max(2, Math.round(this.lapLen / 160)); this.gate = this.lapLen / n; this.gates = n * this.laps; // portões invisíveis contra atalho
    this.checkpoints = []; this.setCheckpoints(Math.max(1, Math.round(this.lapLen / 900)));
  }
  /** Checkpoints visíveis: n por volta (a linha é o último) ou lista de distâncias desde a largada dentro da volta. */
  setCheckpoints(n) { const l = Array.isArray(n) ? n : Array.from({ length: n }, (_, i) => (i + 1) * this.lapLen / n); this.checkpoints.length = 0; for (let k = 0; k < this.laps; k++) for (const d of l) this.checkpoints.push(k * this.lapLen + d); return this; }
  at(total, o) { return this.route.at(this.route.startS + total, o); }
  walkAt(i) { const R = this.route; return R.net ? R.net.edges[R.edgeIdx[i]].walk : 0; }
}

export class Progress {
  constructor(track) { this.track = track; this.split = new Float32Array(Math.ceil(track.dist / SPLIT) + 2).fill(-1); this.reset(0); this.splits = 0; this.next = 0; this.cp = 0; this.laps = 0; this.best = -Infinity; }
  /** Reposiciona o rastreio em `total` metros (após colocar o carro). Portões já vencidos continuam valendo. */
  reset(total) { const R = this.track.route; this.u = Math.round((total + R.startS) / R.step); this.i = R.wrapI(this.u); this.total = total; this.lateral = 0; this.off = 0; this.good = total; this.offT = this.wrongT = 0; this.blocked = false; this.offRoute = this.wrongWay = false; }
  /** → distância avançada neste quadro. `time` em s desde a largada. */
  update(v, dt, time) {
    const T = this.track, R = T.route, n = R.n, x = v.pos[0], z = v.pos[2]; let bu = this.u, bd = Infinity;
    for (let k = this.u - BACK; k <= this.u + AHEAD; k++) { if (!R.closed && (k < 0 || k >= n)) continue; const i = R.wrapI(k), dx = R.x[i] - x, dz = R.z[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bu = k; } }
    const i = R.wrapI(bu), dx = x - R.x[i], dz = z - R.z[i], along = clamp(dx * R.tx[i] + dz * R.tz[i], -R.step, R.step), side = R.half[i] + T.walkAt(i), before = this.total;
    let off = Math.max(0, Math.sqrt(Math.max(0, bd - along * along)) - side); if (Math.abs(v.pos[1] - R.y[i]) > 5) off += 60; // caiu do viaduto: mesma projeção, outro nível
    let total = bu * R.step + along - R.startS; this.lateral = dx * -R.tz[i] + dz * R.tx[i]; this.off = off; this.blocked = false;
    const gate = (this.next + 1) * T.gate;
    if (total >= gate) { if (off > GATE_M) { this.blocked = true; total = Math.max(before, gate - 1); if (total > gate - .5) total = gate - 1; } else while (this.next < T.gates && total >= (this.next + 1) * T.gate) this.next++; }
    if (!this.blocked) { this.u = bu; this.i = i; } this.total = total;
    if (total > this.best) { this.best = total; while (this.splits * SPLIT <= total && this.splits < this.split.length) this.split[this.splits++] = time; }
    const along2 = v.vel[0] * R.tx[i] + v.vel[2] * R.tz[i];
    if (off > OFF_M || this.blocked) this.offT += dt; else if (off < 3) { this.offT = 0; if (along2 > -1 && v.onGround) this.good = total; } else this.offT = Math.max(0, this.offT - dt);
    this.wrongT = along2 < -4 ? this.wrongT + dt : along2 > 1 || Math.abs(along2) < .3 ? 0 : Math.max(0, this.wrongT - dt * 2);
    this.offRoute = this.offT > 1.2; this.wrongWay = this.wrongT > .9; return total - before;
  }
  /** Instante em que passou por `total` metros (interpolado), ou -1. */
  timeAt(total) { const k = total / SPLIT, i = k | 0; if (k < 0 || i >= this.splits) return -1; const a = this.split[i], b = this.split[i + 1]; return i + 1 < this.splits ? lerp(a, b, k - i) : a; }
}
