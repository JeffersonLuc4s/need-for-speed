// Modo livre: Porto Rubro aberta, com eventos, lojas, postos, radares, zonas de drift, emblemas, GPS e polícia reativa. Puro JS.
// Emblemas, radares e zonas ficam em src/career/extras.js; coleção, recordes e prêmios são de career.freeTick(), que o app chama a cada quadro.
import { Open } from './open.js';
import { ROUTES } from '../career/routes.js';
import { RADARS, DRIFT_ZONES } from '../career/extras.js';
import { DriftScorer } from './drifting.js';
import { fmtInt } from './tuning.js';

const POI_KIND = { garage: 'garagem', dealer: 'loja', shop: 'loja', gas: 'posto' }, POI_TEXT = { garage: 'Entrar na garagem', dealer: 'Entrar na concessionária', shop: 'Entrar na oficina' };
const BUSTED_T = 5, NEAR = 11, EVENT_COLOR = { vencido: '#58e07a', disputado: '#ffb020', novo: '#ff2b2b' };

export class Livre extends Open {
  constructor(session, event) {
    super(session, event); this.startState = 'correndo'; this.hasGoal = false; this.policeOpts = { patrol: session.opts.patrol ?? 2 }; this.prompt = { text: '', action: 'accept', kind: '', poi: '', id: '' };
    this.target = null; this.holdT = 0; this.zone = null; this.zoneT = 0; this.scan = 0; this.extra = []; this.drift = { total: 0, current: 0, mult: 1, angle: 0, active: false, chain: 0 };
  }
  enter() {
    const s = this.s, W = s.world, net = W.network; this.scorer = new DriftScorer(W); this.radars = RADARS.map(r => { const n = net.nearest(r.x, r.z, Infinity, 80); return { ...r, y: n.y, tx: n.tx, tz: n.tz, half: n.edge.half, vmax: n.edge.vmax || 90, prev: 0 }; });
    this.spots = W.pois.map(p => ({ x: p.gx, z: p.gz, kind: POI_KIND[p.kind] || 'loja', poi: p.kind, id: p.id, label: p.name, color: null, text: POI_TEXT[p.kind] || '' })); this._events(s.opts.markers || [], net);
    const at = s.opts.start, g = this.spots.find(p => p.poi === 'garage') || this.spots[0], n = net.nearest(at?.x ?? g.x, at?.z ?? g.z, at?.y ?? Infinity, 400), lat = Math.min(3.5, n.edge.half * .5);
    s.placeRacer(s.player, n.x - n.tz * lat, n.z + n.tx * lat, n.y, at?.yaw ?? Math.atan2(-n.tx, -n.tz)); s.player.total = 0;
  }
  ready() { this.s.player.vehicle.frozen = false; }
  /** Eventos: `{ id, status, event }` (posição tirada da largada) ou marcador já com x/z. Eventos na mesma largada se espalham pelos braços do cruzamento. */
  _events(list, net) {
    const used = new Map(); for (const m of list) {
      if (m.x !== undefined) { if (m.kind === 'evento' || m.kind === 'loja') this.spots.push({ poi: '', color: null, text: m.label, ...m }); else this.extra.push({ ...m, gone: false }); continue; } // extras que faltam: só aparecem no mapa
      const ev = m.event, key = ev?.route || ev?.legs?.[0]?.route, def = typeof key === 'string' ? ROUTES[key] : key; if (!def) continue;
      const w0 = def.waypoints[ev.reverse && !def.closed ? def.waypoints.length - 1 : 0], nd = Array.isArray(w0) ? net.nearestNode(w0[0], w0[1]) : w0.startsWith('way:') ? net.nodes[net.edges.find(e => e.way === w0.slice(4)).a] : net.node(w0), k = used.get(nd.idx) || 0; used.set(nd.idx, k + 1);
      const deg = nd.edges.length, e = net.edges[nd.edges[k % deg]], fwd = e.a === nd.idx, d = Math.min(e.len * .5, nd.radius + 12 + 26 * Math.floor(k / deg)), i = Math.min(e.n - 1, Math.round(d / e.len * (e.n - 1))), j = fwd ? i : e.n - 1 - i;
      this.spots.push({ x: e.x[j], z: e.z[j], kind: 'evento', poi: '', id: m.id, label: ev.name, color: EVENT_COLOR[m.status] || '#ff2b2b', text: `${ev.boss ? 'Desafiar' : 'Disputar'}: ${ev.name}` });
    }
  }
  get hot() { const st = this.s.police?.state; return st === 'perseguicao' || st === 'esfriamento'; }
  accept() { const t = this.target; if (!t || this.s.state !== 'correndo') return false; if (this.hot) { this.s.say('Despiste a polícia antes', 'warn'); return false; } this.s.emit('enter', { kind: t.kind, poi: t.poi, id: t.id }); this.target = null; return true; }
  busted() { this.bustT = BUSTED_T; }
  control(dt) {
    const s = this.s; super.control(dt); if (s.state !== 'pego' || (this.bustT -= dt) > 0) return; const v = s.player.vehicle; s.police.reset(); v.frozen = false; v.damage = 0; v.nitro = 1; v.tireBlown = false; v.resetOnRoad(s.world); s.setState('correndo');
  }
  update(dt) {
    const s = this.s, v = s.player.vehicle, p = v.pos; if (s.state !== 'correndo') return; s.player.total += Math.abs(v.speed) * dt; s.player.top = Math.max(s.player.top, v.speedKmh); this.updateGps(dt);
    for (const r of this.radars) { // travessia do plano do radar
      const dx = p[0] - r.x, dz = p[2] - r.z; if (dx * dx + dz * dz > 900 || Math.abs(p[1] - r.y) > 4) { r.prev = 0; continue; } const a = dx * r.tx + dz * r.tz || 1e-6; if (r.prev * a < 0 && Math.abs(dx * -r.tz + dz * r.tx) < r.half + 2) this._flash(r, v.speedKmh); r.prev = a;
    }
    if ((this.scan -= dt) <= 0) { this.scan = .1; this._near(v); }
    if (this.zone) { const pts = this.scorer.update(v, dt); if (pts) s.emit('drift', { points: pts }); }
    // convite também aceito só com os pedais: parar na vaga e puxar o freio de mão (serve para toque e controle)
    const hold = !!this.target && v.controls.handbrake && Math.abs(v.speed) < 1.5 && !s.autopilot; this.holdT = hold ? this.holdT + dt : 0; if (this.holdT > .5) { this.holdT = -2; this.accept(); }
  }
  _flash(r, kmh) {
    if (kmh < 60) return; this.s.emit('radar', { speed: kmh, id: r.id, name: r.name, target: r.target }); const over = kmh - r.vmax - 35; if (over > 0) this.s.police.infraction('velocidade', over);
  }
  _near(v) {
    const s = this.s, p = v.pos; let best = null, bd = NEAR * NEAR; for (const q of this.spots) { const d = (q.x - p[0]) ** 2 + (q.z - p[2]) ** 2; if (d < bd) { bd = d; best = q; } }
    if (best?.poi === 'gas') { if (!this.hot && (v.damage > .02 || v.tireBlown || v.nitro < .95)) { v.damage = 0; v.tireBlown = false; v.nitro = 1; s.say('Carro consertado e nitro cheio', 'ok'); } best = null; } this.target = best;
    for (const e of this.extra) if (e.kind === 'emblema' && !e.gone && (e.x - p[0]) ** 2 + (e.z - p[2]) ** 2 < 196) e.gone = true;
    const z = DRIFT_ZONES.find(q => (q.x - p[0]) ** 2 + (q.z - p[2]) ** 2 < q.r * q.r); if (z && z !== this.zone) { this._closeZone(); this.zone = z; this.scorer.reset(); s.say(`Zona de drift: ${z.name} · alvo ${fmtInt(z.target)}`); }
    this.zoneT = z ? 0 : this.zoneT + .1; if (!z && this.zone && this.zoneT > 1.2) this._closeZone();
  }
  _closeZone() { const z = this.zone, D = this.scorer; if (!z) return; this.zone = null; D.bank(); if (D.total > 300) this.s.say(`${z.name}: ${fmtInt(D.total)} pontos`, D.total >= z.target ? 'ok' : 'info'); D.reset(); }
  hud(h) {
    super.hud(h); const s = this.s; h.progress = 0;
    for (const q of this.spots) s.marker(q.x, q.z, 0, q.kind, q.color, q.label); for (const e of this.extra) if (!e.gone) s.marker(e.x, e.z, 0, e.kind, null, e.label);
    if (this.target && s.state === 'correndo') { const t = this.target, o = h.prompt = this.prompt; o.text = this.hot ? 'Despiste a polícia antes de entrar' : t.text; o.kind = t.kind; o.poi = t.poi; o.id = t.id; }
    if (this.zone) { const d = h.drift = this.drift, D = this.scorer; d.total = D.total; d.current = Math.round(D.current); d.mult = D.mult; d.angle = D.angle; d.active = D.active; d.chain = D.chain; } else h.drift = null;
  }
}
