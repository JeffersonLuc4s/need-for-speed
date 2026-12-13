// Piloto automático: rivais, jogador em simulação e modo demonstração. Usa só os controles do carro: mesma física, sem trapaça. Puro JS.
import { clamp, lerp, damp, wrapAngle, smoothstep } from '../core/math.js';
import { RNG, hashString } from '../core/rng.js';
import { racingLine, speedProfile } from './racingline.js';
import { Obstacles, planLateral, steerPath, pedals, turnTo } from './driver.js';

/**
 * new RacerAI(vehicle, route, { skill 0..1, aggression 0..1, rng, name, world?, wet? })
 * update(dt, { world, vehicles, player, time, laps, rubber 0..1, env?, traffic?, police? }) escreve vehicle.controls.
 * vehicles: todo mundo que se deve evitar (pode já incluir tráfego e polícia); traffic/police (gerentes ou listas) somam-se a eles.
 * Leitura: s (m na rota), lap, total (m desde a largada), finished, lateral, recovering.
 */
export class RacerAI {
  constructor(vehicle, route, opts = {}) {
    this.vehicle = vehicle; this.route = route; this.skill = clamp(opts.skill ?? .7, 0, 1); this.aggression = clamp(opts.aggression ?? .5, 0, 1); this.name = opts.name || vehicle.name || ''; this.rng = opts.rng || new RNG(hashString(this.name + vehicle.carId + vehicle.id));
    this.s = 0; this.i = 0; this.lap = 1; this.total = 0; this.finished = false; this.lateral = 0; this.recovering = false; this.wet = opts.wet ?? 0; this.world = opts.world || null; this.line = null; this.prof = null;
    this._first = true; this._obs = new Obstacles(40); this._plan = { lat: 0, vMax: 1e3, block: null }; this._q = { lat: 0, v: 0, pref: 0, lo: 0, hi: 0, hl: 0, hw: 0, margin: 0, last: 0, reach: 0, horizon: 0, brake: 0 }; this._man = {};
    this.dev = 0; this.last = 0; this.stuckT = 0; this.lostT = 0; this.manT = 0; this.trailT = 0; this.mark = -1e9; this.markT = 0; this.tries = 0; this.failAt = 0; this.shy = 0; this.nitroOn = false; this.pace = 1; this.gap = 0; this.pi = -1; this.tick = this.rng.int(0, 59);
    this.wob = this.rng.next() * 50; this.err = 0; this.errT = 0; this.corner = false; this.bay = this.rng.int(0, 3); this.react = .08 + (1 - this.skill) * .3 + this.rng.next() * .14; this.style = this.rng.range(-1, 1);
    if (this.world) this._prepare(this.world);
  }
  _prepare(world, wet = this.wet) {
    this.wet = wet; this.world = world; this.line = racingLine(this.route, world); const v = this.vehicle, S = v.spec, k = this.skill; this.use = lerp(.7, .955, k); this.brk = S.brake * lerp(.62, .9, k) * (1 - .12 * wet);
    this.prof = speedProfile(this.line, { lat: sp => v.latLimit(sp, wet) * this.use, brake: this.brk, drag: S.dragK / S.mass, top: S.vTop * 1.15, loose: S.temper.loose }, this.prof || undefined);
  }
  /** Progresso na rota por busca local a partir do índice anterior. */
  _locate() {
    const R = this.route, x = this.vehicle.pos[0], z = this.vehicle.pos[2], n = R.n; let b = this.i, bd = Infinity;
    if (!this._first) for (let k = -5; k <= 9; k++) { const i = R.wrapI(this.i + k), d = (R.x[i] - x) ** 2 + (R.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } }
    if (this._first) b = this._start(); else if (bd > 3600) { const p = R.project(x, z, this.s, 100, 140); if (Math.abs(R.y[p.i] - this.vehicle.pos[1]) < 7) b = p.i; }
    const dx = x - R.x[b], dz = z - R.z[b], s = R.wrapS(R.s[b] + clamp(dx * R.tx[b] + dz * R.tz[b], -R.step, R.step)); let d = s - (this._first ? R.startS : this.s); if (R.closed) d -= Math.round(d / R.length) * R.length; this.total = this._first ? d : this.total + d;
    this.s = s; this.i = b; this.lateral = dx * -R.tz[b] + dz * R.tx[b]; this._first = false; return n;
  }
  /** Ponto inicial: onde a rota passa duas vezes pelo mesmo lugar, vale a passagem no sentido do carro e mais perto da largada. */
  _start() {
    const R = this.route, v = this.vehicle, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), cost = i => Math.hypot(R.x[i] - v.pos[0], R.z[i] - v.pos[2]) + Math.abs(R.y[i] - v.pos[1]) * 2 + (fx * R.tx[i] + fz * R.tz[i] < -.2 ? 40 : 0);
    let best = Infinity, b = 0, bd = Infinity; for (let i = 0; i < R.n; i++) best = Math.min(best, cost(i));
    for (let i = 0; i < R.n; i++) { const c = cost(i); if (c > best + 5) continue; let d = R.s[i] - R.startS; if (R.closed) d -= Math.round(d / R.length) * R.length; d = Math.abs(d) + c * 8; if (d < bd) { bd = d; b = i; } } return b;
  }
  update(dt, ctx) {
    const v = this.vehicle, c = v.controls, R = this.route, S = v.spec, wet = ctx.env?.wet ?? this.wet; if (!this.line || wet !== this.wet || (ctx.world && !this.line.measured)) this._prepare(ctx.world || this.world, wet); if (dt <= 0) return;
    const ln = this.line, sp = Math.abs(v.speed), k = this.skill; this._locate(); this.tick++; const L = R.length, goal = R.closed ? L * (ctx.laps || 1) : R.finishS - R.startS; this.lap = R.closed ? Math.max(1, Math.floor(this.total / L) + 1) : 1; if (this.total >= goal) this.finished = true;
    if (v.frozen) { c.throttle = .35 + .3 * Math.max(0, Math.sin((ctx.time || 0) * (3 + this.style) + this.wob)); c.brake = 0; c.steer = 0; c.nitro = c.handbrake = false; this.waited = 0; return; }
    if ((this.waited = (this.waited ?? 1) + dt) < this.react) { c.throttle = 0; return; }
    if (this.finished && !R.closed && sp < 1.5) { c.throttle = c.brake = 0; c.handbrake = true; c.nitro = this.recovering = false; return; }
    const i = this.i, head = Math.atan2(-ln.tx[i], -ln.tz[i]), psi = wrapAngle((sp > 5 && v.speed > 0 ? Math.atan2(-v.vel[0], -v.vel[2]) : v.yaw) - head);
    if (this._recover(dt, ctx, head, sp)) return;

    // ---- ritmo: elástico discreto, oscilação humana e erros nas freadas ----
    if (this.tick % 12 === 0) this._rubber(ctx); this.wob += dt * (.22 + .1 * this.aggression); const wob = Math.sin(this.wob * 1.7) * .6 + Math.sin(this.wob * .63 + 1) * .4, soft = 1 - k;
    const ahead = R.wrapI(i + Math.round((8 + sp * 1.1) / R.step)), bend = Math.abs(ln.k[ahead]) > .008; if (bend && !this.corner) { const r = this.rng.next(), p = soft * .16 + .004; this.err = r < p ? this.rng.range(.03, .05 + soft * .05) : r < p * 2 ? -this.rng.range(.04, .1) : 0; this.errT = 2.4; } this.corner = bend; if ((this.errT -= dt) < 0) this.err = 0;
    const pace = clamp(this.pace * (1 + wob * soft * .035 + this.err), .6, 1.06 - .02 * k);

    // ---- obstáculos na referência da rota ----
    const q = this._q, O = this._obs.clear(), tx = R.tx[i], tz = R.tz[i], vs = v.vel[0] * tx + v.vel[2] * tz, vl = v.vel[0] * -tz + v.vel[2] * tx, hz = lerp(2, 3.2, k); this.foe = null; this.foeD = 1e9; this._scan(O, ctx.vehicles, vs, hz); if (ctx.traffic) this._scan(O, ctx.traffic.vehicles || ctx.traffic, vs, hz); if (ctx.police) this._scan(O, ctx.police.units || ctx.police, vs, hz);
    const look = R.wrapI(i + Math.round(clamp(sp * .55, 2, 40) / R.step)), off = ln.off[look] + wob * soft * .9; q.lat = this.lateral; q.v = Math.max(vs, 0); q.lo = Math.max(ln.lo[i], ln.lo[look] - 1); q.hi = Math.min(ln.hi[i], ln.hi[look] + 1); if (q.lo > q.hi) q.lo = q.hi = (q.lo + q.hi) / 2; q.pref = clamp(off + this._defend(sp), q.lo, q.hi); q.last = clamp(this.last, q.lo, q.hi); if (this.finished) q.pref = R.closed ? q.hi * .7 : clamp(this.lateral, q.lo * .8, q.hi * .8); else if (this.shy > 0) q.pref = (q.lo + q.hi) / 2; // depois de insistir numa parede: pelo meio da pista
    q.hl = S.length / 2; q.hw = S.width / 2; q.margin = lerp(.75, .3, this.aggression); q.reach = clamp(sp * .17, 1.2, 4.8); q.horizon = hz; q.brake = this.brk; const pl = planLateral(O, q, this._plan); this.last = pl.lat;
    const want = pl.lat - ln.off[look]; this.dev = damp(this.dev, want, O.n ? 5.5 : 2.2, dt); const aim = clamp(ln.off[i] + this.dev, Math.min(ln.lo[i], 0), Math.max(ln.hi[i], 0));

    // ---- velocidade (terminada a rota aberta, para em fila antes da barreira do fim) ----
    const pre = R.wrapI(i + Math.round(sp * .1 / R.step)), j2 = R.wrapI(pre + 2), dk = ln.k[pre], tight = clamp(1 - dk * this.dev, .6, 1.25); let vt = this.prof[pre] * pace * Math.sqrt(dk * dk > 1e-5 ? tight : 1); const ff = clamp((this.prof[j2] ** 2 - this.prof[pre] ** 2) / (2 * Math.max(4, 2 * R.step)), -this.brk, 0) * smoothstep(-6, 0, sp - vt);
    if (this.pace < 1) vt = Math.min(vt, S.vTop * (.2 + .8 * this.pace)); if (this.finished) vt = Math.min(vt, R.closed ? 20 : Math.sqrt(2 * this.brk * .9 * Math.max(0, L - this.s - 14 - this.bay * 7))); const jam = pl.vMax < vt; vt = Math.min(vt, pl.vMax); const e = aim - this.lateral; if (Math.abs(e) > 2.5) vt *= 1 - clamp((Math.abs(e) - 2.5) * .03, 0, .25); // longe da linha: calma
    steerPath(v, ln.k[R.wrapI(i + Math.round((2 + sp * .12) / R.step))], e, psi, lerp(1.5, 2.35, k), dt, wet); pedals(v, vt, jam ? 0 : ff, dt); if (!v.onGround) { c.steer = damp(c.steer, 0, 6, dt); c.brake = 0; }
    this._nitro(sp, vt, goal, wet); this.trailT = jam && pl.block && pl.block.kind === 'racer' && this.foeD < 16 ? this.trailT + dt : Math.max(0, this.trailT - dt * .5);
    this.stuckT = sp < 1.5 && !(jam && pl.vMax < 2 && this.stuckT < 3) ? this.stuckT + dt : jam && sp < 1.5 ? this.stuckT + dt * .35 : 0;
  }
  /** Elástico: só ritmo, nunca física. À frente alivia até ~7%; atrás aperta até o próprio limite. */
  _rubber(ctx) {
    const r = ctx.rubber || 0, p = ctx.player, R = this.route; if (!p || p === this.vehicle) { this.pace = 1; this.gap = 0; return; } let b = this.pi, bd = Infinity; if (b >= 0) for (let k = -8; k <= 24; k++) { const i = R.wrapI(this.pi + k), d = (R.x[i] - p.pos[0]) ** 2 + (R.z[i] - p.pos[2]) ** 2; if (d < bd) { bd = d; b = i; } }
    if (b < 0 || (bd > 2500 && this.tick % 60 === 0)) { b = R.project(p.pos[0], p.pos[2]).i; this.pTotal = undefined; } let ps = R.s[b] - R.startS; if (this.pTotal === undefined) { if (R.closed) { ps -= Math.round((ps - this.total) / R.length) * R.length; } this.pTotal = ps; } else { let d = R.s[b] - this.pS; if (R.closed) d -= Math.round(d / R.length) * R.length; this.pTotal += d; } this.pS = R.s[b]; this.pi = b;
    const gap = this.gap = this.total - this.pTotal, t = gap / Math.max(12, Math.abs(this.vehicle.speed)); const want = t > 0 ? 1 - r * .075 * smoothstep(1.2, 9, t) : 1 + r * .03 * smoothstep(1, 7, -t); this.pace = lerp(this.pace, want, .12);
  }
  _scan(O, list, vs, hz) {
    const v = this.vehicle, R = this.route, i = this.i, tx = R.tx[i], tz = R.tz[i], n = list ? list.length : 0; for (let m = 0; m < n; m++) {
      const o = list[m]; if (o === v || o.gone) continue; const dx = o.pos[0] - v.pos[0], dz = o.pos[2] - v.pos[2], d2 = dx * dx + dz * dz; if (d2 > 62500 || Math.abs(o.pos[1] - v.pos[1]) > 4 + Math.sqrt(d2) * .12) continue; const along = dx * tx + dz * tz; if (along < -16) continue;
      let j = R.wrapI(i + Math.round(clamp(along, -16, 250) / R.step)), bd = (R.x[j] - o.pos[0]) ** 2 + (R.z[j] - o.pos[2]) ** 2; for (let g = 0; g < 40; g++) { const a = R.wrapI(j + 1), b = R.wrapI(j - 1), da = (R.x[a] - o.pos[0]) ** 2 + (R.z[a] - o.pos[2]) ** 2, db = (R.x[b] - o.pos[0]) ** 2 + (R.z[b] - o.pos[2]) ** 2; if (da < bd && da <= db) { j = a; bd = da; } else if (db < bd) { j = b; bd = db; } else break; }
      const ox = o.pos[0] - R.x[j], oz = o.pos[2] - R.z[j], lat = ox * -R.tz[j] + oz * R.tx[j]; if (Math.abs(lat) > R.half[j] + 5) continue; let ds = R.s[j] + ox * R.tx[j] + oz * R.tz[j] - this.s; if (R.closed) ds -= Math.round(ds / R.length) * R.length; let ov = o.vel[0] * R.tx[j] + o.vel[2] * R.tz[j]; const ol = o.vel[0] * -R.tz[j] + o.vel[2] * R.tx[j]; if (ds > 30 + (vs - ov) * hz && ds > 24) continue;
      if (o.kind === 'racer') { if (Math.abs(ds) < Math.abs(this.foeD)) { this.foeD = ds; this.foe = o; this.foeLat = lat; this.foeV = ov; } if (this.trailT > .7 && ds > 0 && ds < 18) ov -= 3 + this.aggression * 3; } // cansou de seguir: procura o lado livre
      const rel = wrapAngle(o.yaw - Math.atan2(-R.tx[j], -R.tz[j])), cr = Math.abs(Math.sin(rel)), l = o.spec.length, w = o.spec.width; O.add(ds, lat, ov, ol, lerp(l, w, cr) / 2, lerp(w, l, cr) / 2, o.kind === 'racer' ? lerp(1, .7, this.aggression) : 1.2, o);
    }
  }
  /** Defesa: fecha parte da porta para quem vem colado atrás. */
  _defend(sp) { if (!this.foe || this.foeD > -3 || this.foeD < -15 || sp < 15 || this.aggression < .3 || this.foeV < sp - 3) return 0; return clamp(this.foeLat - this.lateral, -1, 1) * (this.aggression - .2) * 1.9; }
  _nitro(sp, vt, goal, wet) {
    const v = this.vehicle, c = v.controls, R = this.route, N = v.spec.nitroForce; if (!N) { c.nitro = false; return; } const reach = sp * 1.7 + 20; let free = sp > 12 && vt > sp + 5 && Math.abs(c.steer) < .35 && Math.abs(v.slipAngle) < .1 && c.brake < .05; for (let d = 0; free && d < reach; d += R.step * 2) if (this.prof[R.wrapI(this.i + Math.round(d / R.step))] < sp + 3 + d * .04) free = false;
    const left = goal - this.total, fight = this.foe && Math.abs(this.foeD) < 25, keep = left < 900 ? .02 : fight || this.gap < -30 ? .3 : .62 - .2 * this.aggression, start = v.nitro > keep + .12; this.nitroOn = free && !this.finished && this.pace > .965 && this.skill > .15 && (this.nitroOn ? v.nitro > Math.max(.02, keep - .25) : start) && !(wet > .6 && sp < 22); c.nitro = this.nitroOn;
  }
  /** Preso, rodado ou perdido: manobra; em último caso volta à pista longe dos olhos do jogador. → true se assumiu os controles */
  _recover(dt, ctx, head, sp) {
    const v = this.vehicle, R = this.route, i = this.i, ln = this.line, turned = Math.abs(wrapAngle(v.yaw - head)), far = Math.abs(this.lateral) > R.half[i] + 14 || Math.abs(v.pos[1] - R.y[i]) > 7 && v.onGround;
    // sem avanço por 5 s (nem preso atrás de alguém): bateu e insiste no mesmo lugar
    if (this.total > this.mark + 4 || this.total < this.mark - 60) { this.mark = this.total; this.markT = 0; if (this.tries && this.total > this.failAt + 25) this.tries = 0; } else if (!this._plan.block || this._plan.vMax > 3 || this.markT > 9) this.markT += dt;
    this.shy = Math.max(0, this.shy - dt); if (this.markT > 5 && this.manT <= 0) { this.markT = 0; this.tries++; this.failAt = this.mark; this.shy = 5; this.stuckT = 2; if (this.tries > 2) this.lostT = Math.max(this.lostT, 7); }
    this.lostT = this.tries > 2 || far || this.manT > 0 || this.stuckT > 2 ? this.lostT + dt : Math.max(0, this.lostT - dt * 2); if (this.lostT > 6 && this._respawn(ctx)) return true;
    if (this.manT <= 0 && !(this.stuckT > 1.4) && !(turned > 1.6 && sp < 9)) { this.recovering = false; return false; }
    if (this.manT <= 0) { this.manT = 3.6; this._man.t = this._man.still = 0; this._man.back = this.stuckT > 1.4 ? true : undefined; } this.manT -= dt; this.recovering = true; const j = R.wrapI(i + 3), aim = ln.off[j] * .5; if (!turnTo(v, R.x[j] - R.tz[j] * aim, R.z[j] + R.tx[j] * aim, this._man, dt) && !this._man.back) { this.manT = 0; this.stuckT = 0; this.recovering = false; } else if (this.manT <= 0) this.stuckT = 0; return true;
  }
  _respawn(ctx) {
    const v = this.vehicle, p = ctx.player, R = this.route; if (p && p !== v && this.lostT < 25) { const dx = v.pos[0] - p.pos[0], dz = v.pos[2] - p.pos[2], d = Math.hypot(dx, dz); if (d < 160 && !(d > 45 && dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw) < -10)) return false; }
    const i = this.i, lat = clamp(this.line.off[i], -R.half[i] + 2.5, R.half[i] - 2.5), x = R.x[i] - R.tz[i] * lat, z = R.z[i] + R.tx[i] * lat; for (const o of ctx.vehicles || []) if (o !== v && (o.pos[0] - x) ** 2 + (o.pos[2] - z) ** 2 < 64) return false;
    v.placeAt(x, R.y[i], z, Math.atan2(-R.tx[i], -R.tz[i]), 6); v.events.push({ type: 'reset' }); this.lostT = this.stuckT = this.manT = this.dev = this.tries = this.markT = this.shy = 0; this.last = lat; this.recovering = false; return true;
  }
}
