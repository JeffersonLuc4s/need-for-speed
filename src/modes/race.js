// Corrida em rota: grid, progresso, posições, diferenças, voltas e chegada. Circuito e sprint são ela pura; outros modos derivam daqui.
import { clamp } from '../core/math.js';
import { Rules } from './rules.js';
import { Track, Progress } from './progress.js';

const STUCK_T = 9, GRACE = 60;

export class Race extends Rules {
  constructor(session, event, onEnd) { super(session, event, onEnd); this.need = event.goal?.pos || 1; this.order = []; this.graceT = -1; this.posT = 0; this.shown = 0; this.cpOut = { x: 0, z: 0 }; this._q = {}; }
  laps() { return this.ev.laps || 1; }
  enter() {
    const s = this.s, n = s.racers.length; s.loadRoute(this.ev, n); this.track = new Track(s.route, this.laps()); this.laps_ = this.track.laps;
    const last = this.ev.grid ?? n - 1; let k = 0; this.order.length = 0;
    for (const r of s.racers) {
      const slot = r.isPlayer ? Math.min(last, n - 1) : (k === last ? ++k : k); if (!r.isPlayer) k++;
      const g = s.gridSlot(slot, n), total = g.s - s.route.startS; r.prog = new Progress(this.track); r.prog.reset(s.route.closed && total > s.route.length / 2 ? total - s.route.length : total);
      s.placeRacer(r, g.x, g.z, g.y, g.yaw); r.total = r.prog.total; r.lap = 1; r.finished = r.dnf = r.out = false; r.time = 0; r.lapTimes.length = 0; r.lapStart = 0; r.best = 0; r.top = 0; r.pos = slot + 1; r.stuckT = 0; r.mark = 0; r.score = 0; this.order.push(r);
    }
    this.order.sort((a, b) => a.pos - b.pos); this.shown = s.player.pos; this.describe();
  }
  describe() { const g = this.goal, n = this.s.racers.length; g.label = this.need > 1 ? `Chegue entre os ${this.need} primeiros` : n > 1 ? 'Vença a corrida' : 'Complete o percurso'; g.target = this.need; g.unit = 'º'; this.posGoal = true; }
  go() { for (const r of this.s.racers) r.lapStart = 0; }
  update(dt) {
    const s = this.s, t = s.raceT; if (s.state === 'intro' || s.state === 'contagem') return;
    for (const r of s.racers) if (!r.out) this._advance(r, dt, t);
    this._rank(dt); if (!this.ended) this._limits(dt);
  }
  _advance(r, dt, t) {
    const p = r.prog, T = this.track, v = r.vehicle, before = p.total, d = p.update(v, dt, t); r.total = p.total; if (r.finished) return;
    r.top = Math.max(r.top, Math.abs(v.speed) * 3.6);
    while (r.prog.cp < T.checkpoints.length - 1 && p.total >= T.checkpoints[p.cp]) { p.cp++; this.onCheckpoint(r, p.cp, t); }
    const lap = Math.min(T.laps, Math.floor(p.best / T.lapLen)); while (p.laps < lap) {
      const at = p.laps + 1, tt = clamp(t - (p.total - at * T.lapLen) / Math.max(5, Math.abs(d) / dt), t - dt, t), lt = tt - r.lapStart; p.laps = at; r.lapStart = tt; r.lapTimes.push(lt); const best = !r.best || lt < r.best; if (best) r.best = lt;
      if (r.isPlayer && T.laps > 1 && at < T.laps) this.s.emit('lap', { n: at + 1, time: lt, best: best && at > 1 }); this.onLap(r, at, tt); if (at >= T.laps) { r.time = tt; this.onFinish(r, tt); break; }
    }
    r.lap = Math.min(T.laps, p.laps + 1); this._watch(r, dt, before);
  }
  /** Contramão, fora de rota e preso: avisa e, se insistir, recoloca. */
  _watch(r, dt) {
    const p = r.prog, s = this.s; if (r.isPlayer && !s.autopilot) { if (p.offT > 6 || p.wrongT > 9) s.reposition(r); return; }
    if (p.total > r.mark + 6 || r.vehicle.frozen) { r.mark = p.total; r.stuckT = 0; } else r.stuckT += dt;
    const far = r.isPlayer || s.distToPlayer(r.vehicle) > 60; if (p.offT > 5 && far || r.stuckT > (far ? STUCK_T : STUCK_T * 2)) { s.reposition(r); r.mark = p.total; r.stuckT = 0; }
  }
  onCheckpoint(r, k, t) { if (r.isPlayer && this.s.racers.length === 1) this.s.emit('checkpoint', { n: k }); }
  onLap(r, n, t) {}
  onFinish(r, t) {
    r.finished = true; this._rank(0); if (!r.isPlayer) return; this.s.emit('finish', { pos: r.pos, time: t }); this.end(this.verdict(r));
  }
  verdict(r) { return { win: !r.dnf && r.pos <= this.need, pos: r.pos, dnf: r.dnf, medal: r.dnf ? 0 : clamp(4 - r.pos, 0, 3) }; }
  /** Todos os rivais já chegaram: o jogador tem um prazo. */
  _limits(dt) {
    const s = this.s, me = s.player; if (me.finished || me.out || s.racers.length < 2) return; if (this.graceT < 0) { for (const r of s.racers) if (!r.isPlayer && !r.finished && !r.dnf && !r.out) return; this.graceT = Math.max(GRACE, s.raceT * .25); s.say(`Todos já chegaram: ${Math.round(this.graceT)} s para terminar`, 'warn'); return; }
    this.graceT -= dt; if (this.graceT <= 0) { me.dnf = true; me.time = s.raceT; s.emit('finish', { pos: me.pos, time: 0, dnf: true }); this.end(this.verdict(me)); }
  }
  ahead(a, b) { if (a.out !== b.out) return b.out; if (a.out) return a.outN > b.outN; if (a.finished !== b.finished) return a.finished; if (a.finished) return a.time < b.time; return a.total > b.total; }
  _rank(dt) {
    const o = this.order, me = this.s.player; for (let i = 1; i < o.length; i++) { const r = o[i]; let j = i - 1; while (j >= 0 && this.ahead(r, o[j])) { o[j + 1] = o[j]; j--; } o[j + 1] = r; }
    for (let i = 0; i < o.length; i++) o[i].pos = i + 1;
    if (me.pos === this.shown) this.posT = 0; else if ((this.posT += dt) > .6) { if (me.pos < this.shown && this.s.raceT > 4 && !me.finished) this.s.emit('overtake', { pos: me.pos }); this.shown = me.pos; this.posT = 0; }
  }
  /** Segundos de `r` em relação ao jogador: − está à frente, + está atrás. */
  gap(r) {
    const me = this.s.player; if (r === me || !r.prog || !me.prog) return 0; const t = this.s.raceT, f = (a, b) => { if (a.finished && b.finished) return b.time - a.time; const q = a.prog.timeAt(Math.max(0, b.prog.total)); return q < 0 ? 0 : Math.max(0, t - q); };
    return me.total > r.total ? f(me, r) : -f(r, me);
  }
  resetPoint(r) {
    const p = r.prog, o = this.track.at(p.good, this._q), lat = clamp(p.lateral, -o.half * .45, o.half * .45); p.reset(p.good); return { x: o.x - o.tz * lat, y: o.y, z: o.z + o.tx * lat, yaw: Math.atan2(-o.tx, -o.tz), speed: r.isPlayer ? 8 : 10, rx: -o.tz, rz: o.tx };
  }
  nextPoint() { const p = this.s.player.prog, T = this.track; return Math.min(T.dist, T.checkpoints[Math.min(p.cp, T.checkpoints.length - 1)]); }
  hud(h) {
    const s = this.s, me = s.player, p = me.prog, T = this.track; h.pos = me.pos; h.total = s.racers.length; h.lap = me.lap; h.laps = T.laps; h.lapTime = me.finished ? me.lapTimes[me.lapTimes.length - 1] || 0 : Math.max(0, s.raceT - me.lapStart); h.bestLap = me.best || null; h.lastLap = me.lapTimes.length ? me.lapTimes[me.lapTimes.length - 1] : null;
    h.progress = clamp(p.total / T.dist, 0, 1); const live = s.state === 'correndo'; h.wrongWay = live && p.wrongWay; h.offRoute = live && p.offRoute; if (this.posGoal) this.goal.value = me.pos; if (this.graceT >= 0) this.goal.timeLeft = Math.max(0, this.graceT);
    const c = this.cpOut, np = this.nextPoint(), o = T.at(np, this._q); c.x = o.x; c.y = o.y; c.z = o.z; c.yaw = Math.atan2(-o.tx, -o.tz); c.half = o.half; c.line = np % T.lapLen < 1 || T.lapLen - np % T.lapLen < 1; h.map.checkpoint = me.finished ? null : this.cpOut; h.map.route = s.route;
    for (let i = 0; i < this.order.length; i++) { const r = this.order[i]; s.standing(r.name, r.pos, this.gap(r), r.isPlayer, r.finished, r.out || r.dnf, r.score); }
  }
  /** Tempo final, ou projeção pelo ritmo para quem ainda corre. */
  finalTime(r) { if (r.finished) return r.time; if (r.out || r.dnf) return r.time; const t = this.s.raceT; return t + (this.track.dist - r.total) / Math.max(8, r.total / Math.max(1, t)); }
  result(res) {
    const me = this.s.player; res.time = me.time || this.s.raceT; res.bestLap = me.best || 0; res.lapTimes = [...me.lapTimes]; res.total = this.s.racers.length; res.dist = this.track.dist;
    res.standings = this.order.map((r, i) => ({ name: r.name, carId: r.carId, time: this.finalTime(r), pos: i + 1, isPlayer: r.isPlayer, dnf: r.dnf || r.out, score: r.score || undefined }));
  }
}

export class Circuito extends Race {}
export class Sprint extends Race {}
