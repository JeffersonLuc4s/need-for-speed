// Base dos modos de mundo aberto (livre e fuga): sem rota nem barreiras, GPS e passeio do piloto automático. Puro JS.
import { Route } from '../world/route.js';
import { findRoute } from '../ai/nav.js';
import { Rules } from './rules.js';

const NO_WANDER = new Set(['dirt', 'runway', 'track']);

export class Open extends Rules {
  constructor(session, event, onEnd) { super(session, event, onEnd); this.needsPolice = true; this.gps = null; this.gpsT = 0; this.wander = null; this.still = 0; this.dest = { x: 0, z: 0 }; }
  /** Passeio: rota em linha à frente, escolhendo braços que não voltam; renovada perto do fim. */
  _wander(r) {
    const net = this.s.world.network, v = r.vehicle, n = net.nearest(v.pos[0], v.pos[2], v.pos[1] + 2, 400) || net.nearest(v.pos[0], v.pos[2], Infinity, 2000), rng = this._wr ||= this.s.rng.fork('passeio'), dir = -Math.sin(v.yaw) * n.tx - Math.cos(v.yaw) * n.tz >= 0 ? 1 : -1, steps = [{ edge: n.edge, dir }]; let len = 0;
    for (let k = 0; k < 40 && len < 5000; k++) {
      const l = steps[steps.length - 1], at = l.dir > 0 ? l.edge.b : l.edge.a, u = net.armDir(l.edge, at), opt = [], w = [];
      for (const ei of net.nodes[at].edges) { const e = net.edges[ei]; if (e === l.edge || NO_WANDER.has(e.cls) || steps.some(s => s.edge === e)) continue; const d = net.armDir(e, at), c = -(u[0] * d[0] + u[1] * d[1]); if (c < -.3) continue; opt.push(e); w.push(.3 + (c + 1) * (e.half / 8)); }
      if (!opt.length) break; const e = rng.weighted(opt, w); steps.push({ edge: e, dir: e.a === at ? 1 : -1 }); len += e.len;
    }
    const R = this.wander = new Route(net, steps, false); R.startS = 0; R.finishS = R.length; return R;
  }
  control(dt) {
    const s = this.s, r = s.player; if (!s.autopilot) return; const v = r.vehicle, near = r.ai && r.ai.s > this.wander.length - 90; this.still = Math.abs(v.speed) < 1 && s.state === 'correndo' ? this.still + dt : 0;
    if (!r.ai || near || r.ai.finished || this.still > 10) { if (this.still > 10 || near && this.wander.length < 120) v.resetOnRoad(s.world); this.still = 0; r.ai = s.pilot(r, this._wander(r)); }
  }
  setGps(x, z, label = 'Destino') {
    const p = this.s.vehicles[0].pos, f = x == null ? null : findRoute(this.s.world, { x: p[0], y: p[1] + 2, z: p[2] }, { x, z }); if (!f) { this.gps = null; return; }
    const n = f.points.length, g = { n, closed: false, length: f.length, label, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), i: 0 }; f.points.forEach((q, i) => { g.x[i] = q[0]; g.y[i] = q[1]; g.z[i] = q[2]; }); this.gps = g; this.dest.x = x; this.dest.z = z; this.gpsT = 0;
  }
  updateGps(dt) {
    const g = this.gps; if (!g) return; const p = this.s.vehicles[0].pos; let bi = g.i, bd = Infinity; for (let i = Math.max(0, g.i - 6); i < Math.min(g.n, g.i + 30); i++) { const d = (g.x[i] - p[0]) ** 2 + (g.z[i] - p[2]) ** 2; if (d < bd) { bd = d; bi = i; } } g.i = bi;
    if (Math.hypot(this.dest.x - p[0], this.dest.z - p[2]) < 32) { this.s.say(`Chegou: ${g.label}`, 'ok'); this.gps = null; return; } this.gpsT = bd > 3600 ? this.gpsT + dt : 0; if (this.gpsT > 2) this.setGps(this.dest.x, this.dest.z, g.label);
  }
  hud(h) { const g = this.gps; h.pos = 1; h.total = 1; h.lap = h.laps = 1; h.map.route = g; if (g) this.s.marker(this.dest.x, this.dest.z, 0, 'destino', null, g.label); }
}
