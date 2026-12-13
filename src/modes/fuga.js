// Fuga: começa com a polícia no encalço. Meta por tipo: escapar, tempo, recompensa, bloqueios ou viaturas. Puro JS.
import { clamp } from '../core/math.js';
import { Open } from './open.js';
import { fmtInt } from './tuning.js';

const KINDS = {
  escapar: { label: 'Despiste a polícia', value: 1, unit: '', read: P => P.state === 'escapou' ? 1 : 0 }, tempo: { label: 'Sobreviva à perseguição', value: 120, unit: 's', read: P => P.stats.time }, recompensa: { label: 'Acumule recompensa', value: 15000, unit: 'R$', read: P => P.stats.bounty },
  bloqueios: { label: 'Fure os bloqueios', value: 2, unit: '', read: P => P.stats.roadblocks }, viaturas: { label: 'Tire viaturas de combate', value: 3, unit: '', read: P => P.stats.disabled },
};
const RETURN_T = 6;

export class Fuga extends Open {
  constructor(session, event, onEnd) {
    super(session, event, onEnd); const g = event.goal || {}, type = KINDS[g.type] ? g.type : 'escapar'; this.kind = KINDS[type]; this.type = type; this.need = type === 'escapar' ? 1 : g.value ?? this.kind.value; this.heat = clamp((g.heat ?? (event.police || 2)) + session.difficulty.heat, 1, 5);
    this.escape = !!g.escape && type !== 'escapar'; this.limit = g.limit || 0; this.backT = 0; this.told = 0; const G = this.goal; G.label = this.kind.label; G.target = this.need; G.unit = this.kind.unit; G.timeLeft = this.limit || null;
  }
  enter() {
    const s = this.s; let p; if (this.ev.route) { const R = s.loadRoute(this.ev, 1); p = R.at(R.startS); s.unloadRoute(); } else p = s.world.network.nearest(...(this.ev.start || [-290, 0]), Infinity, 400);
    s.placeRacer(s.player, p.x - p.tz * 3, p.z + p.tx * 3, p.y, Math.atan2(-p.tx, -p.tz)); s.player.total = 0;
  }
  go() { this.s.police.start(this.heat); this._tell(); }
  /** Meta em mensagem: o painel de polícia ocupa o lugar do objetivo durante a perseguição. */
  _tell(v) { if (this.type === 'escapar') { this.s.say(this.kind.label); return; } const u = this.kind.unit, n = x => u === 'R$' ? `R$ ${fmtInt(x)}` : `${fmtInt(x)}${u ? ' ' + u : ''}`; this.s.say(v === undefined ? `${this.kind.label}: ${n(this.need)}` : `Meta: ${n(v)} de ${n(this.need)}`); }
  control(dt) { super.control(dt); if (this.s.autopilot && this.kind === KINDS.viaturas && this.s.state === 'correndo') this._hunt(); }
  /** Piloto automático com meta de viaturas: persegue a unidade mais próxima que estiver à frente e bate nela. */
  _hunt() {
    const s = this.s, v = s.player.vehicle, c = v.controls; if (s.police.busted > .12 || v.speed < 9) return; const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw); let best = null, bd = 45; for (const u of s.police.units) { if (u.out) continue; const dx = u.pos[0] - v.pos[0], dz = u.pos[2] - v.pos[2], d = Math.hypot(dx, dz); if (d < bd && Math.abs(u.pos[1] - v.pos[1]) < 3 && dx * fx + dz * fz > d * .35) { bd = d; best = u; } }
    if (!best) { if (v.speed > 33) { c.throttle = 0; c.nitro = false; } return; } const dx = best.pos[0] + best.vel[0] * .25 - v.pos[0], dz = best.pos[2] + best.vel[2] * .25 - v.pos[2], l = Math.hypot(dx, dz) || 1; c.steer = v.steerFor(2 * (dx * -fz + dz * fx) / (l * l), s.weather.wet); c.throttle = 1; c.brake = 0; c.nitro = l > 12;
  }
  evaded() { if (this.ended) return; if (this.type === 'escapar') this._win(); else { this.backT = RETURN_T; this.s.say('Despistou cedo demais: a meta não foi cumprida', 'warn'); } }
  _win() { const d = this.s.player.vehicle.damage; this.s.emit('finish', { pos: 1, time: this.s.raceT }); this.end({ win: true, pos: 1, medal: d < .35 ? 3 : d < .7 ? 2 : 1 }); }
  busted() { this.end({ win: false, pos: 1, dnf: true }); }
  update(dt) {
    const s = this.s, P = s.police, me = s.player, G = this.goal; if (s.state !== 'correndo') return; me.total += Math.abs(me.vehicle.speed) * dt; me.top = Math.max(me.top, me.vehicle.speedKmh); this.updateGps(dt);
    if (this.backT > 0 && (this.backT -= dt) <= 0) P.start(this.heat); const v = this.kind.read(P); G.value = Math.min(this.need, v);
    if (this.limit && (G.timeLeft = Math.max(0, this.limit - s.raceT)) <= 0) { s.say('Tempo esgotado', 'warn'); s.emit('finish', { pos: 2, time: s.raceT }); this.end({ win: false, pos: 1, dnf: true }); return; }
    if (this.type === 'escapar') return; const step = Math.min(3, Math.floor(v / this.need * 4)); if (step > this.told && v < this.need) { this.told = step; this._tell(v); } if (v < this.need) return; if (!this.escape) { this._win(); return; }
    this.type = 'escapar'; this.kind = KINDS.escapar; this.need = G.target = 1; G.label = 'Agora despiste a polícia'; G.value = 0; G.unit = ''; s.say(`Meta cumprida: ${fmtInt(v)}. Agora suma!`, 'ok');
  }
  hud(h) { super.hud(h); h.progress = clamp(this.goal.value / this.goal.target, 0, 1); }
  result(res) { const me = this.s.player; res.total = 1; res.time = this.s.raceT; res.score = Math.round(this.s.police.stats.bounty); res.standings = [{ name: me.name, carId: me.carId, time: this.s.raceT, pos: 1, isPlayer: true }]; }
}
