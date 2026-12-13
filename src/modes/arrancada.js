// Arrancada: aquecimento, árvore, reação, trocas na janela ideal, faixas travadas e melhor de N puxadas. Puro JS.
// Todos os carros usam as mesmas regras: os rivais e o piloto automático erram a reação e as trocas conforme a perícia.
import { clamp, lerp, wrapAngle } from '../core/math.js';
import { torqueAt } from '../physics/spec.js';
import { Race } from './race.js';

const WARM = 4.5, LIGHT = .62, REVIEW = 3.6, HEAT_LO = .5, HEAT_HI = .82, LAUNCH = [.5, .76]; // frações da faixa vermelha
const BOOST = { perfeita: [2.1, .8], boa: [.9, .6], cedo: [0, 0], tarde: [0, 0] }, TEXT = { perfeita: 'Largada perfeita', boa: 'Boa largada', cedo: 'Largada fraca', tarde: 'Patinou na largada' };

/** Rotação em que a marcha seguinte passa a empurrar mais que a atual. */
function shiftPoint(S, gear) { const a = S.ratios[gear - 1], b = S.ratios[gear]; if (!b) return S.redline; for (let r = S.redline * .7; r < S.redline * 1.01; r += 25) if (torqueAt(S, r * b / a) * b > torqueAt(S, r) * a) return r; return S.redline * .995; }

/** Motorista de arrancada: só acelera, troca e solta o nitro; a faixa é travada pelas regras. */
class Dragster {
  constructor(r, rng) { this.r = r; this.rng = rng; this.finished = false; this.react = Math.max(.08, lerp(.42, .13, r.skill) + rng.gauss() * .05); this.heatGoal = lerp(.55, 1, r.skill); this.launch = lerp(LAUNCH[0], LAUNCH[1], .5) + rng.gauss() * lerp(.2, .05, r.skill); this.plan(); }
  plan() { this.err = this.rng.gauss() * lerp(.07, .022, this.r.skill); this.gear = this.r.vehicle.gear; }
  update() {
    const r = this.r, v = r.vehicle, c = v.controls, d = r.drag; c.brake = 0; c.handbrake = c.shiftUp = c.shiftDown = c.nitro = false; c.throttle = 1; if (this.finished) { c.throttle = 0; c.brake = v.speed > 2 ? .7 : 0; c.handbrake = v.speed <= 2; return; }
    if (v.frozen) { const want = d.heat < this.heatGoal && d.phase === 0 ? .66 : this.launch; c.throttle = clamp(want + (want - v.rpm / v.spec.redline) * 2, 0, 1); return; } if (v.gear !== this.gear) this.plan();
    if (v.gear < v.spec.ratios.length && v.rpm > d.point * (1 + this.err) && v.shiftT <= 0) c.shiftUp = true; c.nitro = v.gear >= 2 && v.speed > 22 && v.nitro > .05;
  }
}

export class Arrancada extends Race {
  noTraffic = true;
  /** Devolve o câmbio de cada um: numa disputa com pernas, a próxima não pode seguir em manual. */
  exit() { for (const r of this.s.racers) if (r.gear0 !== undefined) { r.vehicle.autoGear = r.gear0; r.gear0 = undefined; } super.exit(); }
  enter() {
    for (const r of this.s.racers) r.gear0 ??= r.vehicle.autoGear;
    const g = this.ev.goal || {}; this.runs = clamp(Math.round(g.runs || 3), 1, 3); this.run = this.run || 1; if (this.run === 1) { this.pts = new Map(this.s.racers.map(r => [r, 0])); this.bestT = new Map(); this.times = []; } super.enter();
  }
  describe() {
    const s = this.s, R = s.route, n = s.racers.length; this.length = Math.min(this.ev.goal?.length || 402, R.length - R.startS - 130); R.finishS = R.startS + this.length; this.track.dist = this.track.lapLen = this.length; this.track.checkpoints = [this.length]; this.track.gates = 1; this.track.gate = this.length;
    const w = Math.min(4.2, (R.at(R.startS, this._q).half * 2 - 2.6) / n); s.racers.forEach((r, i) => {
      const lane = (i - (n - 1) / 2) * w, o = R.at(R.startS - 3, this._q), v = r.vehicle; s.placeRacer(r, o.x - o.tz * lane, o.z + o.tx * lane, o.y, Math.atan2(-o.tx, -o.tz)); v.frozen = true; v.gear = 1; v.autoGear = false; r.prog.reset(-3); r.total = -3; r.pos = i + 1; r.drag = { lane, heat: 0, phase: 0, react: 0, pen: 0, push: 0, pushT: 0, gear: 1, rpm: 0, point: shiftPoint(v.spec, 1), quality: null, qT: 0, go: false }; r.ai = r.isPlayer && !s.autopilot ? null : new Dragster(r, s.rng.fork(`d${this.run}:${r.name}`));
    });
    this.order.sort((a, b) => a.pos - b.pos); this.phase = 0; this.phT = 0; this.reviewT = 0; this.lit = 4; this.need = 1; this.box = { dist: 0, length: this.length, window: [0, 0], quality: null, rival: n > 1 ? { name: '', dist: 0 } : null, heat: 0, run: 1, runs: this.runs, wins: 0, losses: 0 }; const G = this.goal; G.label = `Puxada ${this.run} de ${this.runs}`; G.value = this.pts.get(s.player); G.target = Math.floor(this.runs / 2) + 1; G.unit = ''; s.say('Aqueça os pneus: giro no verde', 'info');
  }
  /** Aquecimento e depois as três âmbares; o verde larga. */
  prestart(dt) {
    const s = this.s; this.phT += dt; if (this.phase === 0) { for (const r of s.racers) { const k = r.vehicle.rpm / r.vehicle.spec.redline; r.drag.heat = clamp(r.drag.heat + dt * (k > HEAT_LO && k < HEAT_HI ? .34 : k >= HEAT_HI ? -.12 : -.02), 0, 1); } if (this.phT < WARM) return false; this.phase = 1; this.phT = 0; for (const r of s.racers) r.drag.phase = 1; this._up = true; }
    const me = s.player, up = me.vehicle.controls.shiftUp; if (!me.ai && up && !this._up && !me.drag.pen) { me.drag.pen = .6; s.say('Queimou a largada: +0,6 s', 'warn'); } this._up = up; const n = 3 - Math.floor(this.phT / LIGHT); if (n < this.lit && n > 0) { this.lit = n; s.emit('countdown', { n }); } return n <= 0;
  }
  countdown() { return this.phase ? this.lit > 3 ? null : this.lit : null; }
  go() { for (const r of this.s.racers) { r.vehicle.frozen = true; r.drag.go = false; r.lapStart = 0; } }
  _launch(r, t) {
    const v = r.vehicle, d = r.drag, k = v.rpm / v.spec.redline, w = this.s.difficulty.window, c = (LAUNCH[0] + LAUNCH[1]) / 2, h = (LAUNCH[1] - LAUNCH[0]) / 2 * (r.isPlayer ? w : 1), off = Math.abs(k - c) / h; d.go = true; d.react = t; v.frozen = false; v.gear = 1; d.gear = 1;
    this._grade(r, off < .55 ? 'perfeita' : off < 1.25 ? 'boa' : k < c ? 'cedo' : 'tarde', 1.5 + d.heat * 1.2); if (r.isPlayer) this.s.say(`${TEXT[d.quality]} · reação ${t.toFixed(2).replace('.', ',')} s`, d.quality === 'perfeita' || d.quality === 'boa' ? 'ok' : 'warn');
  }
  _grade(r, q, mul = 1) { const d = r.drag, b = BOOST[q]; d.quality = q; d.qT = .9; d.push = b[0] * mul; d.pushT = b[1]; }
  /** Janela da troca: [boa−, perfeita−, perfeita+, boa+] em rpm. */
  _window(r) { const d = r.drag, S = r.vehicle.spec, w = r.isPlayer ? this.s.difficulty.window : 1, p = d.point; d.w0 = p * (1 - .05 * w); d.w1 = Math.min(S.limiter * .998, p * (1 + .022 * w)); return d; }
  control(dt) {
    const s = this.s, live = s.state === 'correndo' || s.state === 'terminado', R = s.route;
    for (const r of s.racers) {
      const v = r.vehicle, d = r.drag, c = v.controls; v.autoGear = false; if (!live) continue; const t = s.raceT;
      if (!d.go) { if (r.ai ? t >= r.ai.react + d.pen : t >= d.pen && (c.shiftUp && !this._up || c.throttle > .5 && t > d.pen + .42)) this._launch(r, t); else continue; if (r.isPlayer) c.shiftUp = false; }
      // faixa travada: o volante é do trilho; o jogador só sente o carro
      const o = R.at(R.startS + r.total + 10 + Math.max(0, v.speed) * .25, this._q), x = o.x - o.tz * d.lane - v.pos[0], z = o.z + o.tx * d.lane - v.pos[2], l = Math.hypot(x, z) || 1; c.steer = v.steerFor(2 * Math.sin(wrapAngle(v.yaw - Math.atan2(-x, -z))) / l, s.weather.wet); c.handbrake = r.finished && c.handbrake;
      if (d.pushT > 0 && v.onGround) { d.pushT -= dt; const a = d.push * dt; v.vel[0] -= Math.sin(v.yaw) * a; v.vel[2] -= Math.cos(v.yaw) * a; } d.rpm = v.rpm; if (r.finished && r.ai) r.ai.finished = true;
    }
    if (live) this._up = s.player.vehicle.controls.shiftUp;
  }
  update(dt) {
    super.update(dt); const s = this.s; for (const r of s.racers) {
      const v = r.vehicle, d = r.drag; if (d.qT > 0 && (d.qT -= dt) <= 0) d.quality = null; if (d.go && v.gear > d.gear && !r.finished) { const w = this._window(r), k = d.rpm, q = k >= w.w0 && k <= w.w1 ? 'perfeita' : k >= w.w0 * .93 && k <= w.w1 * 1.02 ? 'boa' : k < w.w0 ? 'cedo' : 'tarde'; this._grade(r, q); if (r.isPlayer) { s.emit('shift', { quality: q, up: true }); if (q === 'perfeita') v.nitro = Math.min(1, v.nitro + .06); } } if (v.gear > 0 && v.gear !== d.gear) { d.gear = v.gear; d.point = shiftPoint(v.spec, v.gear); }
    }
    if (this.ended || s.state !== 'correndo') return; let left = 0; for (const r of s.racers) if (!r.finished) left++; if (this.reviewT > 0) { if ((this.reviewT -= dt) <= 0) this._next(); } else if (!left || s.player.finished && s.raceT > s.player.time + 3.5 || s.raceT > 45) this._close();
  }
  onFinish(r, t) { r.finished = true; r.time = t; if (r.isPlayer) r.ai ||= new Dragster(r, this.s.rng.fork('fim')); if (r.ai) r.ai.finished = true; }
  _limits() {}
  _watch() {}
  _close() {
    const s = this.s; for (const r of s.racers) if (!r.finished) r.time = r.isPlayer ? 99 : s.raceT + 1; const o = [...s.racers].sort((a, b) => a.time - b.time), w = o[0], me = s.player; this.pts.set(w, this.pts.get(w) + 1); for (const r of o) if (r.time < (this.bestT.get(r) ?? 99)) this.bestT.set(r, r.time); this.times.push(me.time);
    s.say(w === me ? `Puxada vencida · ${me.time.toFixed(2).replace('.', ',')} s` : `${w.name} venceu a puxada`, w === me ? 'ok' : 'warn'); this.goal.value = this.pts.get(me); this.reviewT = REVIEW; const top = Math.max(...this.pts.values()); this.last = this.run >= this.runs || top > this.runs / 2; if (this.last) this.reviewT = .4;
  }
  _next() {
    const s = this.s, me = s.player; if (!this.last) { this.run++; s.setState('contagem'); this.enter(); return; }
    this.order.sort((a, b) => this.pts.get(b) - this.pts.get(a) || this.bestT.get(a) - this.bestT.get(b)); this.order.forEach((r, i) => { r.pos = i + 1; }); s.emit('finish', { pos: me.pos, time: this.bestT.get(me) }); this.end({ win: me.pos === 1, pos: me.pos, medal: clamp(4 - me.pos, 0, 3) });
  }
  _rank(dt) { if (!this.ended) super._rank(dt); }
  hud(h) {
    super.hud(h); const s = this.s, me = s.player, d = me.drag, b = this.box, w = this._window(me), S = me.vehicle.spec, hold = !d.go; h.manual = true; b.dist = clamp(me.total, 0, this.length); b.quality = d.quality; b.heat = d.heat; b.run = this.run; b.wins = this.pts.get(me); if (hold) { const f = this.phase ? LAUNCH : [HEAT_LO, HEAT_HI]; b.window[0] = f[0] * S.redline; b.window[1] = f[1] * S.redline; } else { b.window[0] = w.w0; b.window[1] = w.w1; }
    if (b.rival) { let best = null; for (const r of s.racers) if (r !== me && (!best || r.total > best.total)) best = r; b.rival.name = best.name; b.rival.dist = clamp(best.total, 0, this.length); b.losses = Math.max(...s.racers.filter(r => r !== me).map(r => this.pts.get(r))); } h.drag = b; h.wrongWay = h.offRoute = false;
  }
  result(res) { super.result(res); const me = this.s.player; res.time = this.bestT.get(me) ?? me.time; res.lapTimes = [...this.times]; res.bestLap = res.time; res.standings = this.order.map((r, i) => ({ name: r.name, carId: r.carId, time: this.bestT.get(r) ?? r.time, pos: i + 1, isPlayer: r.isPlayer, score: this.pts.get(r) })); }
}
