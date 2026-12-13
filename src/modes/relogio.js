// Contra o relógio: contrarrelógio (muitos checkpoints, medalha por tempo total) e pedágio (poucas cancelas, medalha pelo tempo que sobra). Puro JS.
import { Race } from './race.js';
import { refSpec } from './radar.js';
import { estimateRoute, medalOf } from './tuning.js';

class Relogio extends Race {
  describe() {
    const s = this.s, g = this.ev.goal || {}, T = this.track, R = s.route, est = estimateRoute(R, refSpec(s, this.ev), { world: s.world, use: .76, wet: s.weather.wet, rolling: false }), D = s.difficulty.time, n = this.gatesPerLap(g, T); T.setCheckpoints(n);
    const timeAt = d => est.t[R.wrapI(Math.round((R.startS + d) / R.step))] || 0, t0 = R.closed ? 0 : timeAt(0), lap = R.closed ? est.time : timeAt(T.lapLen - 1) - t0, seg = [], easy = 1.04 + (this.ev.traffic || 0) * (R.closed ? .12 : .35); this.par = (lap * T.laps + 3) * easy; // folga para erros e tráfego
    for (let k = 0, last = 0; k < T.checkpoints.length; k++) { const d = T.checkpoints[k], w = Math.round(d / T.lapLen * n) % n, at = w === 0 ? lap : timeAt(d % T.lapLen) - t0, cum = (Math.ceil(d / T.lapLen - 1e-6) - 1) * lap + at; seg.push((cum - last) * easy); last = cum; }
    this.slack(g, seg, D); this.n = 0; const G = this.goal; G.unit = 's'; G.timeLeft = this.left; G.medals = this.medals; this.warned = false;
  }
  update(dt) {
    super.update(dt); const s = this.s, G = this.goal; if (this.ended || s.state !== 'correndo') return; this.left -= dt; G.timeLeft = Math.max(0, this.left); this.live();
    if (this.left < 6 && !this.warned) { this.warned = true; s.say('Tempo acabando', 'warn'); } else if (this.left > 20) this.warned = false;
    if (this.left <= 0) { const me = s.player; me.dnf = true; me.time = s.raceT; s.emit('finish', { pos: 2, time: 0, dnf: true }); s.say('Tempo esgotado', 'warn'); this.end({ win: false, pos: 2, dnf: true, medal: 0 }); }
  }
  onCheckpoint(r, k) { if (!r.isPlayer) return; const b = this.bonus[k - 1] || 0; this.left += b; this.n = k; this.s.emit('checkpoint', { n: k, total: this.track.checkpoints.length, bonus: b }); }
  onFinish(r, t) { r.finished = true; const m = this.score(t); this.s.emit('finish', { pos: 1, time: t }); this.end({ win: m.win, pos: 1, medal: m.medal }); }
  result(res) { super.result(res); res.timeLeft = Math.max(0, this.left); res.medals = this.medals; }
}

export class ContraRelogio extends Relogio {
  gatesPerLap(g, T) { return Math.max(1, Math.round(T.lapLen / (g.every || 750))); }
  slack(g, seg, D) {
    this.medals = g.medals || [1.15, 1.02, .93].map(k => Math.round(this.par * k * D)); const lim = this.medals[0], sum = seg.reduce((a, b) => a + b, 0), k = (lim + 4) / (sum + 6); // o relógio zera pouco depois do tempo do bronze
    this.left = g.start ?? Math.round(seg[0] * k + 6); this.bonus = seg.slice(1).map(v => g.bonus ?? Math.round(v * k * 2) / 2); this.goal.label = 'Termine antes de o tempo acabar';
  }
  live() { const G = this.goal, t = this.s.raceT; G.value = t; G.medal = medalOf(t, this.medals, true); G.target = this.medals[Math.max(0, G.medal - 1)]; }
  score(t) { const medal = medalOf(t, this.medals, true); return { win: medal > 0, medal }; }
}

export class Pedagio extends Relogio {
  gatesPerLap(g, T) { return Math.max(1, Math.ceil((g.gates || g.checkpoints || 5) / T.laps)); }
  slack(g, seg, D) {
    const k = 1.1 * D; this.left = g.start ?? Math.round(seg[0] * k + 5); this.bonus = seg.slice(1).map(v => g.bonus ?? Math.round(v * k)); const spare = this.left + this.bonus.reduce((a, b) => a + b, 0) - this.par;
    this.medals = g.medals || [0, Math.max(3, Math.round(spare * .7)), Math.max(6, Math.round(spare * 1.3))]; this.goal.label = 'Cruze as cancelas a tempo';
  }
  live() { const G = this.goal; G.value = this.n; G.target = this.track.checkpoints.length; G.unit = 'cancelas'; G.medal = medalOf(this.left, this.medals); }
  score() { return { win: true, medal: Math.max(1, medalOf(this.left, this.medals)) }; }
}
