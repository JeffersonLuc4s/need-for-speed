// Eliminação: a cada volta (ou trecho, em rota aberta) o último sai. Puro JS.
import { Race } from './race.js';

export class Eliminacao extends Race {
  laps() { return Math.max(1, this.s.racers.length - 1); }
  describe() { const n = this.s.racers.length, T = this.track; this.cuts = Math.max(1, n - 1); this.cutLen = T.dist / this.cuts; this.cut = 1; T.setCheckpoints(this.s.route.closed ? 1 : this.cuts); const g = this.goal; g.label = 'Não seja o último'; g.unit = 'º'; g.target = this.cuts; this.posGoal = true; }
  update(dt) { super.update(dt); if (!this.ended && this.s.state === 'correndo') this._knock(); this._park(); }
  _knock() {
    const s = this.s, at = this.cut * this.cutLen, me = s.player; let alive = 0, done = 0; for (const r of s.racers) if (!r.out) { alive++; if (r.prog.best >= at || r.finished) done++; } if (done < Math.max(1, alive - 1)) return;
    if (alive > 1) { let last = null; for (const r of this.order) if (!r.out) last = r; last.out = true; last.outN = this.cut; last.outAt = last.time = s.raceT; this.cut++; this._rank(0); s.emit('eliminated', { name: last.name, isPlayer: last.isPlayer, left: alive - 1 }); this.goal.target = Math.max(1, alive - 2); if (last === me) { this.end({ win: false, pos: alive, medal: Math.max(0, 4 - alive) }); return; } }
    if (alive <= 2) { me.finished = true; me.time = s.raceT; s.emit('finish', { pos: 1, time: s.raceT }); this.end({ win: true, pos: 1, medal: 3 }); }
  }
  /** Eliminados encostam e, longe do jogador, saem da simulação. */
  _park() {
    const s = this.s; for (const r of s.racers) {
      if (!r.out || r.hidden || r.isPlayer) continue; const v = r.vehicle, c = v.controls; c.throttle = 0; c.nitro = false; c.brake = v.speed > 2 ? .6 : 0; c.handbrake = v.speed <= 2; c.steer = v.speed > 2 ? v.steerFor(.004) : 0; if (s.raceT - r.outAt > 6 && s.distToPlayer(v) > 90) r.hidden = v.hidden = true;
    }
  }
  onFinish(r) { r.finished = true; }
  _limits() {}
}
