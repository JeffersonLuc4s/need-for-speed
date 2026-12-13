// Drift: pontos por ângulo, velocidade e continuidade até o fim da rota. Rivais não dividem a pista: a pontuação deles é simulada pelo avanço. Puro JS.
import { clamp } from '../core/math.js';
import { Race } from './race.js';
import { DriftScorer } from './drifting.js';
import { estimateRoute, medalOf, niceScore, fmtInt } from './tuning.js';

const TIGHT = 1 / 75, ZONE = 1.4, RATE = 150; // RATE: pontos por segundo de trecho técnico de um motorista mediano

export class Drift extends Race {
  describe() {
    const s = this.s, g = this.ev.goal || {}, R = s.route, n = R.n, T = this.track; this.scorer = new DriftScorer(s.world); this.zone = new Uint8Array(n); // trechos técnicos: curva fechada, com folga antes e depois
    for (let i = 0; i < n; i++) if (Math.abs(R.curv[i]) > TIGHT) for (let k = -5; k <= 3; k++) this.zone[R.wrapI(i + k)] = 1;
    this.cum = new Float32Array(n + 1); for (let i = 0; i < n; i++) this.cum[i + 1] = this.cum[i] + R.step * (this.zone[i] ? 1 : .18); const base = this.cum[n] * T.laps / 15 * RATE, k = s.difficulty.score;
    this.medals = g.medals ? g.medals.map(v => niceScore(v * k)) : [.5, 1, 1.75].map(m => niceScore(base * m * k)); const rng = s.rng.fork('drift'), ops = this.ev.opponents || []; this.solo = !ops.length;
    const sim = skill => this.medals[0] * (.45 + 1.7 * clamp(skill, 0, 1)) * (1 + rng.gauss() * .07), mk = (o, isPlayer, target) => ({ name: o.name, carId: o.carId, isPlayer, target, skill: o.skill, score: 0, pos: 1, seed: rng.range(0, 6) });
    this.table = ops.map(o => mk(o, false, sim((o.skill ?? .6) + s.difficulty.skill))); this.me = mk(s.player, true, s.autopilot ? sim(s.autopilot.skill) : 0); this.table.push(this.me);
    const est = estimateRoute(R, s.player.vehicle.spec, { world: s.world, use: .7, wet: s.weather.wet }); this.limit = Math.round((est.time * T.laps * 2.1 + 25) / 5) * 5; const G = this.goal; G.label = this.solo ? 'Pontue derrapando' : 'Maior pontuação de drift'; G.unit = 'pts'; G.medals = this.solo ? this.medals : null; G.timeLeft = this.limit; this.box = { total: 0, current: 0, mult: 1, angle: 0, active: false, chain: 0 };
  }
  /** Fração técnica do percurso já vencida, 0..1. */
  _done(total) { const R = this.s.route, L = this.track.laps, lap = clamp(total / this.track.lapLen, 0, L), f = lap % 1, i = Math.round((R.startS + f * this.track.lapLen) / R.step); return lap >= L ? 1 : (Math.floor(lap) + this.cum[clamp(i, 0, R.n)] / this.cum[R.n]) / L; }
  update(dt) {
    super.update(dt); const s = this.s, me = s.player, v = me.vehicle, R = s.route, i = me.prog.i, D = this.scorer; if (this.ended || s.state !== 'correndo') return;
    if (s.autopilot) this.me.score = Math.round(this.me.target * this._done(me.prog.best) / 10) * 10; else { const pts = D.update(v, dt, this.zone[i] ? ZONE : 1, me.prog.offRoute ? 0 : v.vel[0] * R.tx[i] + v.vel[2] * R.tz[i]); if (pts) { s.emit('drift', { points: pts }); v.nitro = Math.min(1, v.nitro + .04); } if (D.lost) s.say(`Corrente perdida: ${D.lost}`, 'warn'); this.me.score = D.total; }
    for (const o of this.table) if (!o.isPlayer) { const p = this._done(me.prog.best); o.score = Math.round(o.target * clamp(p + Math.sin(p * 9 + o.seed) * .05 * p * (1 - p) * 4, 0, 1) / 10) * 10; }
    this._sort(); const G = this.goal; G.value = this.me.score; G.medal = medalOf(G.value, this.medals); G.target = this.solo ? this.medals[Math.min(2, G.medal)] : Math.max(...this.table.filter(o => !o.isPlayer).map(o => o.score)); G.timeLeft = Math.max(0, this.limit - s.raceT); if (G.timeLeft <= 0) this.onFinish(me, s.raceT);
  }
  _sort() { this.table.sort((a, b) => b.score - a.score); for (let i = 0; i < this.table.length; i++) this.table[i].pos = i + 1; }
  onFinish(r, t) {
    if (this.ended) return; r.finished = true; r.time = t; if (!this.s.autopilot) { const pts = this.scorer.bank(); if (pts) this.s.emit('drift', { points: pts }); this.me.score = this.scorer.total; } else this.me.score = Math.round(this.me.target * this._done(r.prog.best) / 10) * 10;
    for (const o of this.table) if (!o.isPlayer) o.score = Math.round(o.target / 10) * 10; this._sort(); const m = medalOf(this.me.score, this.medals), pos = this.me.pos; this.s.emit('finish', { pos, time: t }); this.s.say(`${fmtInt(this.me.score)} pontos`, m ? 'ok' : 'warn'); this.goal.value = this.me.score; this.end({ win: this.solo ? m > 0 : pos <= this.need, pos: this.solo ? 1 : pos, medal: this.solo ? m : Math.max(0, 4 - pos) });
  }
  hud(h) {
    const S = this.s; super.hud(h); h.standings.length = 0; for (const o of this.table) S.standing(o.name, o.pos, NaN, o.isPlayer, false, false, o.score); h.pos = this.me.pos; h.total = this.table.length; this.goal.value = this.me.score;
    const b = this.box, D = this.scorer; b.total = this.me.score; b.current = Math.round(D.current); b.mult = D.mult; b.angle = D.angle; b.active = D.active; b.chain = D.chain; h.drift = b;
  }
  result(res) { super.result(res); res.score = this.me.score; res.total = this.table.length; res.medals = this.medals; res.bestChain = this.scorer.bestChain; res.standings = this.table.map(o => ({ name: o.name, carId: o.carId, time: res.time, pos: o.pos, isPlayer: o.isPlayer, score: o.score })); }
}
/** A sessão não cria carros para os oponentes deste modo. */
Drift.ghosts = true;
