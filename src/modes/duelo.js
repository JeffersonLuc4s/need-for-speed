// Duelo 1×1. Com `event.legs` (número ou lista de pernas), encadeia as regras de outros modos e vence quem levar a maioria. Puro JS.
import { Rules } from './rules.js';

const PAUSE = 4.5;

/** rulesOf(modo) → classe; vem da sessão para não criar dependência circular. */
export const makeDuelo = rulesOf => class Duelo extends Rules {
  constructor(session, event, onEnd) {
    super(session, event, onEnd); const L = event.legs, list = Array.isArray(L) && L.length ? L : Array.from({ length: Math.max(1, Number(L) || 1) }, (_, i) => ({ reverse: !!event.reverse !== !!(i & 1) }));
    this.legs = list.map(l => ({ ...event, ...l, legs: undefined, goal: { ...event.goal, ...l.goal, pos: 1 } })); this.k = 0; this.wins = 0; this.losses = 0; this.times = [0, 0]; this.pauseT = 0; this.legTimes = []; this.info = { n: 1, total: list.length, wins: 0, losses: 0 };
  }
  _make() { const leg = this.legs[this.k], C = rulesOf(!leg.mode || leg.mode === 'duelo' ? 'sprint' : leg.mode); this.sub = new C(this.s, leg, d => this._legEnd(d)); this.sub.enter(); this.laps_ = this.sub.laps_; this.goal = this.sub.goal; this.hasGoal = this.sub.hasGoal; }
  enter() { this._make(); }
  _legEnd(d) {
    const s = this.s, n = this.legs.length, me = s.player, rival = s.racers[1]; if (d.win) this.wins++; else this.losses++; const mine = me.time || s.raceT; this.legTimes.push(mine); this.times[0] += d.dnf ? mine + 600 : mine; this.times[1] += rival ? this.sub.finalTime?.(rival) || s.raceT : 0; this.info.wins = this.wins; this.info.losses = this.losses;
    if (d.busted || this.wins > n / 2 || this.losses > n / 2 || this.k === n - 1) { const win = !d.busted && (this.wins > this.losses || (this.wins === this.losses && this.times[0] < this.times[1])); this.end({ ...d, win, pos: win ? 1 : 2, medal: win ? 3 : 2 }); return; }
    s.say(`${d.win ? 'Perna vencida' : 'Perna perdida'} · ${this.wins} × ${this.losses}`, d.win ? 'ok' : 'warn'); this.pauseT = PAUSE; me.ai ||= s.pilot(me);
  }
  _next() {
    const s = this.s; this.sub.exit(); this.k++; this.info.n = this.k + 1; this.introTime = 2.6; s.setState('intro'); s.traffic?.clear(); this._make(); if (s.traffic) s.traffic.route = s.route;
    s.emit('leg', { n: this.k + 1, total: this.legs.length, wins: this.wins, losses: this.losses }); s.say(`Perna ${this.k + 1} de ${this.legs.length}`);
  }
  prestart(dt) { return this.sub.prestart(dt); }
  countdown() { return this.sub.countdown(); }
  go() { this.sub.go(); }
  busted() { this.sub.busted(); }
  control(dt) { this.sub.control(dt); }
  update(dt) { this.sub.update(dt); if (this.pauseT > 0 && (this.pauseT -= dt) <= 0) this._next(); }
  resetPoint(r) { return this.sub.resetPoint(r); }
  afterReset(r) { this.sub.afterReset(r); }
  hud(h) { this.sub.hud(h); if (this.legs.length > 1) h.legs = this.info; }
  result(res) { this.sub.result(res); if (this.legs.length > 1) { res.legs = { total: this.legs.length, wins: this.wins, losses: this.losses, times: this.legTimes }; res.time = this.legTimes.reduce((a, b) => a + b, 0); } }
  exit() { this.sub?.exit(); }
};
