// Recompensa de direção em qualquer modo: fina no tráfego, vácuo, salto e drift rendem nitro e pontos de estilo. Puro JS.
import { clamp, wrapAngle } from '../core/math.js';
import { DriftScorer } from './drifting.js';

const NEAR = 1.15; // m entre as laterais para valer como fina

export class Bonus {
  constructor(session) { this.s = session; this.style = 0; this.ahead = new Map(); this.hitT = 0; this.draftT = 0; this.said = 0; this.streak = 0; this.streakT = 0; this.air = 0; this.drift = new DriftScorer(session.world); this.near = 0; this.jumps = 0; this.bestJump = 0; }
  _give(text, pts, nitro) { const v = this.s.player.vehicle; v.nitro = Math.min(1, v.nitro + nitro); this.style += pts; this.s.emit('message', { text: `${text} +${pts}`, kind: 'ciano', points: pts }); }
  update(dt) {
    const s = this.s, v = s.player.vehicle, sp = Math.abs(v.speed), fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw); this.hitT -= dt; if ((this.streakT -= dt) < 0) this.streak = 0;
    for (const e of v.events) if (e.type === 'hit' && e.impulse > 1.2) this.hitT = .8; else if (e.type === 'reset') this.ahead.clear();
    // fina: um carro do tráfego passa da frente para trás, rente, com diferença de velocidade
    if (s.traffic) for (const o of s.traffic.vehicles) {
      const dx = o.pos[0] - v.pos[0], dz = o.pos[2] - v.pos[2]; if (dx * dx + dz * dz > 400 || Math.abs(o.pos[1] - v.pos[1]) > 3) { if (this.ahead.size) this.ahead.delete(o.id); continue; }
      const lz = dx * fx + dz * fz, lx = dx * -fz + dz * fx, was = this.ahead.get(o.id); if (lz > 1) { this.ahead.set(o.id, 1); continue; } if (was !== 1) continue; this.ahead.set(o.id, 0);
      const gap = Math.abs(lx) - (v.spec.width + o.spec.width) / 2, rel = Math.hypot(v.vel[0] - o.vel[0], v.vel[2] - o.vel[2]); if (gap > NEAR || rel < 11 || sp < 19 || this.hitT > 0) continue;
      this.streak++; this.streakT = 6; this.near++; this._give(this.streak > 1 ? `FINA ×${this.streak}` : 'FINA', 50 * Math.min(5, this.streak), .05);
    }
    // vácuo: colado atrás de alguém rápido; alivia o arrasto de quem segue (vale para todos os competidores)
    let mine = false; for (const r of s.racers) { const a = r.vehicle; if (r.out || a.frozen || Math.abs(a.speed) < 25) continue; const pull = this._draft(a, s.vehicles) || (s.police ? this._draft(a, s.police.units) : 0); if (!pull) continue; const k = .4 * pull * a.spec.dragK * a.speed * a.speed / a.spec.mass * dt / Math.max(1, Math.abs(a.speed)); a.vel[0] *= 1 + k; a.vel[2] *= 1 + k; if (r.isPlayer) mine = true; }
    if (mine) { const t = this.draftT; this.draftT += dt; v.nitro = Math.min(1, v.nitro + dt * .045); if (t < 1.6 && this.draftT >= 1.6) this._give('VÁCUO', 40, .02); } else this.draftT = Math.max(0, this.draftT - dt * 2);
    // salto
    if (!v.onGround && sp > 12) this.air += dt; else { if (this.air > .55 && this.hitT <= 0) { this.jumps++; this.bestJump = Math.max(this.bestJump, this.air); const t = this.air; this._give(`SALTO ${t.toFixed(1).replace('.', ',')} s`, Math.round(clamp(t, 0, 4) * 100), clamp(t * .08, 0, .2)); } this.air = 0; }
    // drift (o modo drift usa o próprio placar)
    if (s.mode === 'drift') return; const D = this.drift, pts = D.update(v, dt); if (D.active) v.nitro = Math.min(1, v.nitro + dt * .05); if (pts >= 400) this._give('DRIFT', Math.round(Math.min(600, pts / 8) / 10) * 10, .03);
  }
  _draft(a, list) {
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw); for (const o of list) { if (o === a) continue; const dx = o.pos[0] - a.pos[0], dz = o.pos[2] - a.pos[2], d = dx * fx + dz * fz; if (d < 4 || d > 24 || Math.abs(dx * -fz + dz * fx) > 1.5 || Math.abs(o.speed) < 22 || Math.abs(wrapAngle(o.yaw - a.yaw)) > .3) continue; return 1 - (d - 4) / 24; } return 0;
  }
}
