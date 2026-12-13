// Radar: soma das velocidades em N radares da rota. Contra rivais, vence a maior soma. Puro JS.
import { Race } from './race.js';
import { estimateRoute, medalOf, specOf, fmtInt } from './tuning.js';

/** Carro de referência das metas automáticas: goal.ref, senão o 1º oponente, senão o do jogador. */
export const refSpec = (s, ev) => ev.goal?.ref ? specOf(ev.goal.ref) : ev.opponents?.length ? specOf(ev.opponents[0]) : s.player.vehicle.spec;

export class Radar extends Race {
  describe() {
    const s = this.s, g = this.ev.goal || {}, T = this.track, R = s.route, n = Math.max(1, g.at?.length || g.count || g.checkpoints || 6), est = estimateRoute(R, refSpec(s, this.ev), { world: s.world, use: .78, wet: s.weather.wet }); this.radars = []; let sum = 0;
    const speedAt = d => est.v[R.wrapI(Math.round((R.startS + d) / R.step))] * 3.6;
    for (let k = 0; k < n; k++) { // o ponto mais rápido de cada n-ésimo do percurso
      let d; if (g.at) d = g.at[k] * T.dist; else { const a = T.dist * (k + .25) / n, b = T.dist * (k + .9) / n; let bv = -1; for (let q = a; q <= b; q += 8) { const v = speedAt(q); if (v > bv + .5) { bv = v; d = q; } } }
      sum += speedAt(d); const o = T.at(d, {}); this.radars.push({ d, x: o.x, z: o.z });
    }
    this.medals = g.medals || [.8, .89, .97].map(k => Math.round(sum * k * (1 - .15 * (this.ev.traffic || 0)) * s.difficulty.score ** .35 / 5) * 5); this.solo = s.racers.length < 2; this.list = this.radars.map(() => ({ speed: 0, done: false })); this.box = { list: this.list, next: null, sum: 0, target: this.medals[0] };
    for (const r of s.racers) { r.rad = 0; r.score = 0; } const G = this.goal; G.label = this.solo ? 'Some velocidade nos radares' : 'Maior soma nos radares'; G.unit = 'km/h'; G.medals = this.solo ? this.medals : null; this._goal();
  }
  _goal() { const G = this.goal, v = this.s.player.score; G.value = Math.round(v); G.medal = medalOf(v, this.medals); G.target = this.medals[Math.min(2, G.medal)]; this.box.target = G.target; }
  _advance(r, dt, t) {
    super._advance(r, dt, t); const q = this.radars[r.rad]; if (!q || r.prog.best < q.d) return; const kmh = Math.abs(r.vehicle.speed) * 3.6; r.rad++; r.score += kmh;
    if (r.isPlayer) { const o = this.list[r.rad - 1]; o.speed = kmh; o.done = true; this._goal(); this.s.emit('radar', { speed: kmh, n: r.rad, total: this.radars.length }); }
  }
  ahead(a, b) { return a.score !== b.score && (a.rad === b.rad || a.finished && b.finished) ? a.score > b.score : super.ahead(a, b); }
  /** Rivais ainda na pista: projeta a soma pelo que já fizeram. */
  _final(r) { return r.rad >= this.radars.length || !r.rad ? r.score : r.score * this.radars.length / r.rad; }
  onFinish(r, t) {
    r.finished = true; r.score = Math.round(r.score); if (!r.isPlayer) return; let pos = 1; for (const o of this.s.racers) if (o !== r) { o.score = Math.round(this._final(o)); if (o.score > r.score) pos++; } r.pos = pos; const medal = this.solo ? medalOf(r.score, this.medals) : Math.max(0, 4 - pos);
    this.order.sort((a, b) => b.score - a.score); this.s.emit('finish', { pos, time: t }); this.s.say(`Soma: ${fmtInt(r.score)} km/h`, medal ? 'ok' : 'warn'); this.end({ win: this.solo ? medal > 0 : pos <= this.need, pos, medal });
  }
  _rank(dt) { if (!this.ended) super._rank(dt); }
  hud(h) { super.hud(h); const me = this.s.player, q = this.radars[me.rad], B = this.box; B.sum = Math.round(me.score); B.next = q && !me.finished ? Math.max(0, q.d - me.total) : null; h.radar = B; this.goal.value = B.sum; if (q) { this.cpOut.x = q.x; this.cpOut.z = q.z; } for (let i = me.rad; i < this.radars.length; i++) this.s.marker(this.radars[i].x, this.radars[i].z, 0, 'radar', null, ''); }
  result(res) { super.result(res); res.radarSum = Math.round(this.s.player.score); res.score = res.radarSum; res.medals = this.medals; }
}
