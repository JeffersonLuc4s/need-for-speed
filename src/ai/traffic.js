// Tráfego da cidade: cinemático e barato sobre as faixas; vira corpo físico (Vehicle) ao ser atingido. Puro JS.
// Campos extras para o visual e o áudio: indicator (-1 esquerda, 0, 1 direita, 2 pisca-alerta), controls.brake, custom (pintura) e evento { type:'horn' }.
import { clamp, damp, wrapAngle } from '../core/math.js';
import { RNG } from '../core/rng.js';
import { CAR_BY_ID, defaultCustom } from '../cars/catalog.js';
import { Vehicle } from '../physics/vehicle.js';
import { laneOffset, sampleEdge } from './nav.js';

const R_OUT = 430, R_OPEN = 300, R_HID = 130, R_BEHIND = 120; // surgimento: limite, à vista, atrás de prédios, às costas do jogador (m)
const NO_TRAFFIC = new Set(['track', 'runway', 'dirt']);
const CLASS_W = { hwy: 2.2, avenue: 1.7, street: .9, ramp: .25, mount: .45, port: .8 };
const DRIVE = { t_bus: [1.1, .8], t_truck: [1, .85], t_van: [1.6, .92] }; // [aceleração, fator de velocidade]
//                 hatch sedan taxi suv pickup van bus truck
const MODELS = ['t_hatch', 't_sedan', 't_taxi', 't_suv', 't_pickup', 't_van', 't_bus', 't_truck'];
const MIX = {
  porto: [2, 2, .3, 1, 3, 3, .2, 6], serra: [3, 3, .1, 2, 3, .8, .2, .3], neon: [3, 4, 5, 2, .6, .8, .8, .2], centro: [4, 4, 4, 2, 1, 2, 1.6, .5],
  orla: [3, 4, 2.5, 3, 1, 1, 1.4, .2], vila: [5, 4, 1, 2, 2.5, 1.5, .8, .5], aero: [3, 3, 1, 2, 3, 2, .6, 2.5], morro: [4, 3, 1, 2, 1, 1, .2, .1], autodromo: [3, 3, .5, 3, 3, 1, .3, .5],
};
const PAINT = ['#c9ccd1', '#d8d9d6', '#8d9198', '#4a4e55', '#1b1d21', '#16181c', '#7d1a1d', '#1e3560', '#5a4632', '#2f4a3a', '#b9a98a', '#a8201f'], TRUCKS = ['#e4e2da', '#b42a22', '#1f4f8f', '#c98a1c', '#3d4247'], BUSES = ['#d8372c', '#e7b422', '#2d7d46', '#2a62a8'];

class TrafficCar extends Vehicle {
  constructor(carId, rng) {
    super(carId, undefined, { kind: 'traffic' }); const d = DRIVE[carId] || [2, 1], c = this.custom = defaultCustom(carId);
    c.paint = { type: carId === 't_taxi' ? 'solida' : rng.pick(['metalica', 'solida', 'metalica']), color: carId === 't_taxi' ? '#e8b21a' : carId === 't_bus' ? rng.pick(BUSES) : carId === 't_truck' || carId === 't_van' ? rng.pick(TRUCKS) : rng.pick(PAINT), color2: '#15171a' };
    this.accel = d[0]; this.pace = d[1]; this.long = this.spec.length; this.indicator = 0; this.mode = 'faixa'; // faixa | solto (física) | parado
    this.cx = new Float32Array(4); this.cz = new Float32Array(4); this.cs = new Float32Array(9); this.cy0 = this.cy1 = 0; // curva atual no nó (Bézier cúbica + comprimentos acumulados)
    this.ex = 0; this.ez = 0; this.stepped = true; this.lead = 0; this.want = {};
  }
  step(dt, world, env) {
    const dvx = this.vel[0] - this.ex, dvz = this.vel[2] - this.ez;
    if (this.mode === 'faixa') { if (dvx * dvx + dvz * dvz > .8) this.knock(Math.hypot(dvx, dvz)); else { this.stepped = true; this.pos[0] += this.ex * dt; this.pos[1] += this.vel[1] * dt; this.pos[2] += this.ez * dt; this.yaw = wrapAngle(this.yaw + this.yawRate * dt); return; } }
    if (this.mode === 'parado') { if (dvx * dvx + dvz * dvz < .04) return; this.knock(Math.hypot(dvx, dvz)); }
    super.step(dt, world, env); this.ex = this.vel[0]; this.ez = this.vel[2]; this.stepped = true;
  }
  knock(dv) { // batida: solta o carro para a física, que freia e roda sozinho
    const p = this.pos, v = this.vel, vx = v[0], vy = v[1], vz = v[2], r = this.yawRate; if (this.mode !== 'solto') { this.placeAt(p[0], p[1], p[2], this.yaw, -Math.sin(this.yaw) * vx - Math.cos(this.yaw) * vz); v[0] = vx; v[1] = vy; v[2] = vz; this.yawRate = r; } // acorda a suspensão e as rodas
    if (this.mode === 'faixa') this.worst = 0; this.worst = Math.max(this.worst, dv); this.mode = 'solto'; this.restT = 0; this.indicator = 2; const c = this.controls; c.throttle = 0; c.brake = .45; c.steer = clamp(this.yawRate * .4, -1, 1);
  }
}

export class Traffic {
  /** opts: { density 0..1, rng, max (≤ 30), route? (em corrida: anda só pelas vias da rota e respeita as barreiras) } */
  constructor(world, opts = {}) {
    this.world = world; this.net = world.network; this.rng = opts.rng || new RNG(77); this.max = Math.min(30, opts.max ?? 24); this.density = opts.density ?? .5; this.route = opts.route || null;
    this.vehicles = []; this.pool = []; this.frame = 0; this.time = 0; this._p = {}; this._q = {}; this.cuts = new Float32Array(this.net.edges.length * 2); this._buildSpots();
  }
  setDensity(d) { this.density = clamp(d, 0, 1); }
  clear() { while (this.vehicles.length) this._retire(this.vehicles.length - 1); }

  // ---------- pontos de surgimento ----------
  _buildSpots() {
    const R = this.route, used = R && new Set(R.steps.map(s => s.edge.idx)), nodes = R && new Set(R.nodes.map(n => n.node)); this.allowed = new Uint8Array(this.net.edges.length); this.spots = new Map(); this.total = 0;
    if (R) for (const st of R.steps) { nodes.add(st.edge.a); nodes.add(st.edge.b); }
    for (const e of this.net.edges) {
      if (NO_TRAFFIC.has(e.cls) || e.lanes < 1) continue; if (R && !used.has(e.idx) && (nodes.has(e.a) || nodes.has(e.b))) continue; this.allowed[e.idx] = 1;
      for (let s = 25; s < e.len - 25; s += 22) { const p = sampleEdge(e, s, {}), k = this._cell(p.x, p.z); let c = this.spots.get(k); if (!c) this.spots.set(k, c = []); c.push({ e, s, x: p.x, y: p.y, z: p.z, w: CLASS_W[e.cls] * (R && !used.has(e.idx) ? .25 : 1) }); }
    }
  }
  _cell(x, z) { return (Math.floor(x / 120) + 64) * 256 + Math.floor(z / 120) + 64; }
  _hidden(x, y, z, f, hx, hz) {
    const dx = x - f[0], dz = z - f[2], d = Math.hypot(dx, dz); if (d > R_OPEN) return true; if (d < R_BEHIND) return false; if ((dx * hx + dz * hz) / d < -.35) return true;
    return d > R_HID && this.world.colliders.raycast(f[0], f[2], dx / d, dz / d, d, Math.max(f[1], y) + 2.2) < d - 4;
  }
  _trySpawn(f, hx, hz, speed, vehicles) {
    const r = this.rng, ahead = clamp(speed * 3, 0, 130), a = r.next() * 6.2832, rad = r.range(R_BEHIND, R_OUT - ahead), c = this.spots.get(this._cell(f[0] + hx * ahead + Math.cos(a) * rad, f[2] + hz * ahead + Math.sin(a) * rad)); if (!c) return;
    const sp = r.pick(c); if (r.next() * 2.2 > sp.w) return; const d = Math.hypot(sp.x - f[0], sp.z - f[2]); if (d > R_OUT - 15 || !this._hidden(sp.x, sp.y, sp.z, f, hx, hz)) return;
    const R = this.route; if (R && this._grid) { const p = R.project(sp.x, sp.z); let g = p.s - R.startS; if (R.closed && g > R.length / 2) g -= R.length; if (p.dist < 30 && g > -260 && g < 380) return; } // largada livre
    const e = sp.e, dir = r.chance(.5) ? 1 : -1, lane = r.int(0, e.lanes - 1), dist = this.world.districtAt(sp.x, sp.z).id, w = (MIX[dist] || MIX.centro).slice(); if (e.cls === 'street' || e.cls === 'mount') w[6] *= .15; if (e.cls === 'hwy') w[7] += 1.6; else if (e.cls !== 'port') w[7] *= .6; if (e.cls === 'avenue') w[6] *= 1.6;
    const id = r.weighted(MODELS, w), s = dir > 0 ? sp.s : e.len - sp.s, lat = laneOffset(e, id === 't_bus' || id === 't_truck' ? e.lanes - 1 : lane); sampleEdge(e, sp.s, this._p); const px = this._p.x - this._p.tz * lat * dir, pz = this._p.z + this._p.tx * lat * dir;
    for (const o of this.vehicles) { const q = Math.hypot(o.pos[0] - px, o.pos[2] - pz); if (q < 24 || (q < 90 && o.e === e && o.dir === dir && Math.abs(o.speed - e.vmax / 4) > 5)) return; } for (const o of vehicles) if (Math.hypot(o.pos[0] - px, o.pos[2] - pz) < 60) return;
    const k = this.pool.findIndex(v => v.carId === id); let v; if (k >= 0 && (this.pool.length > 6 || r.chance(.6))) { v = this.pool[k]; this.pool.splice(k, 1); } else v = new TrafficCar(id, r);
    v.mode = 'faixa'; v.edge = e.idx; v.e = e; v.dir = dir; v.s = s; v.lane = id === 't_bus' || id === 't_truck' ? e.lanes - 1 : lane; v.lat = v.latT = lat; v.next = null; v.curve = false; v.resv = -1; v.cut = 0; v.waitT = v.hornT = v.swerve = v.restT = v.worst = v.goneT = 0; v.temper = r.range(.86, 1.12) * v.pace; v.nerve = r.next(); v.blow = 0; v.indicator = 0; v.damage = 0; v.tireBlown = false; v.events.length = 0; v.offYaw = 0; v.latV = 0; v.gap = 1e3; v.leadV = 0; v.seen = false; v.want.gap = 1e3; v.want.v = 0; v.want.max = 99; v.passT = 0; v.passLat = 0; v.keep = 0; v.claim = -9;
    v.placeAt(0, 0, 0, 0, 0); this._pose(v, 0, this._p); const q = this._p; v.placeAt(q.x, q.y, q.z, q.yaw); v.speed = e.vmax / 3.6 * v.temper * .85; v.ex = v.ez = 0;
    v.tx = q.x; v.tz = q.z; v.stepped = true; v.wheelA = 0; this._chooseNext(v); const room = e.len - v.cut - s - v.long / 2 - 4; if (room < 4) { this.pool.push(v); return; } v.speed = Math.min(v.speed, Math.sqrt(4 * room)); this.vehicles.push(v);
  }
  _retire(i) { const v = this.vehicles[i]; this.vehicles[i] = this.vehicles[this.vehicles.length - 1]; this.vehicles.pop(); v.resv = -1; if (this.pool.length < 24 && v.damage < .05) this.pool.push(v); }

  // ---------- caminho ----------
  _chooseNext(v) {
    const net = this.net, n = v.dir > 0 ? v.e.b : v.e.a, nd = net.nodes[n], u = net.armDir(v.e, n); let tot = 0, pick = null; v.node = n;
    for (let pass = 0; pass < 2 && !pick; pass++) for (const ei of nd.edges) {
      const e = net.edges[ei]; if (ei === v.e.idx || !this.allowed[ei]) continue; const a = net.armDir(e, n), c = -(u[0] * a[0] + u[1] * a[1]); if (!pass && c < -.55) continue;
      const big = v.long > 7, w = (c > .85 ? 3 : 1) * CLASS_W[e.cls] * (big && (e.cls === 'street' || e.cls === 'mount') ? .15 : 1); tot += w; if (this.rng.next() * tot < w) pick = { e, dir: e.a === n ? 1 : -1, c, side: c > .85 ? 0 : u[0] * a[1] - u[1] * a[0] < 0 ? 1 : -1 };
    }
    v.next = pick; v.cut = pick ? this._cut(v.e, n) : 0; v.turn = pick ? pick.side : 0;
    if (pick && pick.side) { v.lane = pick.side > 0 ? v.e.lanes - 1 : 0; } v.latT = laneOffset(v.e, Math.min(v.lane, v.e.lanes - 1));
  }
  /** Recuo da linha de retenção: em encontros de ângulo fechado (alças), só onde as duas vias já se separaram. */
  _cut(e, n) {
    const k = e.idx * 2 + (e.a === n ? 0 : 1); if (this.cuts[k]) return this.cuts[k]; const net = this.net, nd = net.nodes[n], u = net.armDir(e, n); let c = nd.radius + 3;
    for (const oi of nd.edges) {
      const o = net.edges[oi], w = net.armDir(o, n); if (oi === e.idx || u[0] * w[0] + u[1] * w[1] < .5) continue;
      for (; c < e.len * .42; c += 3) { const p = sampleEdge(e, e.a === n ? c : e.len - c, this._p), q = sampleEdge(o, o.a === n ? c : o.len - c, this._q); if (Math.abs((p.x - q.x) * -q.tz + (p.z - q.z) * q.tx) > Math.max(o.half, e.half) + 2) break; }
    }
    return this.cuts[k] = Math.min(c, e.len * .42);
  }
  _makeCurve(v) {
    const nx = v.next, c2 = this._cut(nx.e, v.node), a = sampleEdge(v.e, v.dir > 0 ? v.e.len - v.cut : v.cut, this._p), b = sampleEdge(nx.e, nx.dir > 0 ? c2 : nx.e.len - c2, this._q); v.cut2 = c2;
    const lane2 = nx.side > 0 ? nx.e.lanes - 1 : nx.side < 0 ? 0 : Math.min(v.lane, nx.e.lanes - 1), l2 = laneOffset(nx.e, lane2); v.lane2 = lane2; v.lat2 = l2;
    const ax = a.x - a.tz * v.lat * v.dir, az = a.z + a.tx * v.lat * v.dir, bx = b.x - b.tz * l2 * nx.dir, bz = b.z + b.tx * l2 * nx.dir, h = Math.hypot(bx - ax, bz - az) * (nx.side ? .42 : .33);
    v.cx[0] = ax; v.cx[1] = ax + a.tx * v.dir * h; v.cx[2] = bx - b.tx * nx.dir * h; v.cx[3] = bx; v.cz[0] = az; v.cz[1] = az + a.tz * v.dir * h; v.cz[2] = bz - b.tz * nx.dir * h; v.cz[3] = bz; v.cy0 = a.y; v.cy1 = b.y;
    let px = ax, pz = az; for (let k = 1; k < 9; k++) { bez(v, k / 8, P); v.cs[k] = v.cs[k - 1] + Math.hypot(P.x - px, P.z - pz); px = P.x; pz = P.z; } v.clen = v.cs[8];
  }
  /** Pose a d metros adiante no caminho do carro → o { x, y, z, yaw } */
  _pose(v, d, o) {
    let s = v.s + d, e = v.e, dir = v.dir, lat = v.lat;
    if (v.curve || (v.next && s > e.len - v.cut && v.resv === v.node)) {
      if (!v.curve) s -= e.len - v.cut; if (s <= v.clen) { let k = 0; while (k < 7 && v.cs[k + 1] < s) k++; const t = (k + clamp((s - v.cs[k]) / (v.cs[k + 1] - v.cs[k] || 1), 0, 1)) / 8; bez(v, t, o); o.y = v.cy0 + (v.cy1 - v.cy0) * s / v.clen; return o; }
      s = s - v.clen + v.cut2; e = v.next.e; dir = v.next.dir; lat = v.lat2;
    }
    s = Math.min(s, e.len); sampleEdge(e, dir > 0 ? s : e.len - s, o); o.yaw = Math.atan2(-o.tx * dir, -o.tz * dir); o.x -= o.tz * lat * dir; o.z += o.tx * lat * dir; return o;
  }

  // ---------- quadro ----------
  /** focus: [x,y,z] do jogador/câmera. vehicles: todos os veículos que não são do tráfego (corrida e polícia). */
  update(dt, focus, vehicles, time) {
    this.time = time ?? this.time + dt; this.frame++; if (dt <= 0) return; const V = this.vehicles, target = Math.round(this.max * this.density); let pl = null; this._grid = false;
    for (const o of vehicles) { if (o.isPlayer) pl = o; if (o.frozen) this._grid = true; } pl ||= vehicles[0]; let hx = 0, hz = 0, sp = 0; if (pl) { sp = Math.hypot(pl.vel[0], pl.vel[2]); if (sp > 3) { hx = pl.vel[0] / sp; hz = pl.vel[2] / sp; } else { hx = -Math.sin(pl.yaw); hz = -Math.cos(pl.yaw); } }
    for (let i = V.length - 1; i >= 0; i--) {
      const v = V[i], dx = v.pos[0] - focus[0], dz = v.pos[2] - focus[2], d2 = dx * dx + dz * dz;
      if (d2 > R_OUT * R_OUT || (v.goneT > 25 && d2 > 32400) || (v.goneT > 1 && d2 > 8100 && (this.frame + i) % 20 === 0 && this._hidden(v.pos[0], v.pos[1], v.pos[2], focus, hx, hz)) || V.length > target + 2 && d2 > 22500 && (this.frame + i) % 30 === 0 && this._hidden(v.pos[0], v.pos[1], v.pos[2], focus, hx, hz)) { this._retire(i); continue; }
      if (v.mode === 'faixa') this._drive(v, i, dt, vehicles); else this._loose(v, dt);
    }
    const fresh = this.frame < 90; for (let k = fresh ? 12 : 3; k > 0 && V.length < target; k--) this._trySpawn(focus, hx, hz, sp, vehicles);
  }
  _loose(v, dt) {
    if (!v.stepped) return; v.stepped = false; const sp = Math.hypot(v.vel[0], v.vel[2]); v.controls.steer = damp(v.controls.steer, 0, 1.5, dt); if (v.mode === 'solto') { v.restT = sp < .4 ? v.restT + dt : 0; if (v.restT > .8) { v.mode = 'parado'; v.vel[0] = v.vel[2] = v.ex = v.ez = v.yawRate = 0; v.controls.brake = 0; v.restT = 0; } return; }
    v.restT += dt; v.goneT += dt; if (v.worst > 4.5 || v.damage > .25 || v.restT < 3 + v.nerve * 3) return;
    // batida leve: se ainda está na própria faixa, o motorista desiste de reclamar e segue viagem
    const r = this.net.nearest(v.pos[0], v.pos[2], v.pos[1], 20); if (!r || !this.allowed[r.edge.idx]) { v.worst = 9; return; } const f = -Math.sin(v.yaw) * r.tx - Math.cos(v.yaw) * r.tz, s = f > 0 ? r.s : r.edge.len - r.s, lat = r.lateral * Math.sign(f);
    if (Math.abs(f) < .8 || lat < -1 || lat > r.edge.half || s > r.edge.len - 30 || s < 12) { v.worst = 9; return; }
    v.mode = 'faixa'; v.e = r.edge; v.edge = r.edge.idx; v.dir = Math.sign(f); v.s = s; v.lat = lat; v.lane = Math.min(v.lane, r.edge.lanes - 1); v.curve = false; v.resv = -1; v.speed = 0; v.indicator = 0; v.goneT = 0; v.tx = v.pos[0]; v.tz = v.pos[2]; v.ex = v.ez = 0; v.latV = 0; this._pose(v, 0, this._p); v.offYaw = wrapAngle(v.yaw - this._p.yaw); this._chooseNext(v);
  }
  /** Distância livre à frente no próprio caminho considerando o tráfego; devolve também a velocidade do líder em v.leadV. */
  _leader(v, i) {
    let gap = 1e3, lv = 0; const V = this.vehicles, toEnd = v.e.len - v.cut - v.s;
    for (let j = 0; j < V.length; j++) {
      const o = V[j]; if (j === i || o.mode !== 'faixa') continue; let g = -1;
      if (!v.curve) {
        if (o.e === v.e && o.dir === v.dir) { if (o.curve) { if (v.next && o.node === v.node && (o.next.e === v.next.e || o.s < 9)) g = toEnd + o.s; } else if (Math.abs(o.lat - v.lat) < 2.1 || Math.abs(o.lat - v.latT) < 1.6) g = o.s - v.s; }
        else if (v.next && o.e === v.next.e && o.dir === v.next.dir && !o.curve) { if (v.resv === v.node ? Math.abs(o.lat - v.lat2) < 2.1 : true) g = toEnd + (v.resv === v.node ? v.clen - v.cut2 : 12) + o.s; }
      } else if (o.curve && o.node === v.node && o.next.e === v.next.e && o.e === v.e) g = o.s - v.s; else if (!o.curve && o.e === v.next.e && o.dir === v.next.dir && Math.abs(o.lat - v.lat2) < 2.1) g = v.clen - v.s + o.s - v.cut2;
      if (g > 0 || (g === 0 && j < i)) { g -= (v.long + o.long) / 2; if (g < gap) { gap = g; lv = o.speed; } }
    }
    v.leadV = lv; return gap;
  }
  /** Reserva o cruzamento: só entra quem não cruza a trajetória de quem já reservou e tem espaço na saída. */
  _reserve(v, i) {
    const nd = this.net.nodes[v.node], V = this.vehicles, impatient = v.waitT > 9; this._makeCurve(v);
    for (let j = 0; j < V.length; j++) {
      const o = V[j]; if (j === i || o.mode !== 'faixa') continue;
      if (o.e === v.e && o.dir === v.dir && !o.curve && o.s > v.s && o.resv !== o.node && Math.abs(o.lat - v.lat) < 2.1) return false; // alguém na minha frente ainda espera
      if (o.resv === v.node && o.node === v.node && !(o.e === v.e && o.dir === v.dir && Math.abs(o.lat - v.lat) < 2.6) && this._cross(v, o)) { if (!(impatient && o.speed < .5 && !o.curve && o.waitT > 3)) { v.claim = this.frame; return false; } o.resv = -1; } // impaciente: passa na frente de quem reservou e não andou
      if (o.waitT > 14 && o.waitT > v.waitT + 4 && o.node === v.node && o.resv !== o.node && !o.curve && this.frame - o.claim < 3 && this._cross(v, o)) return false; // cede a quem espera há muito tempo por uma brecha
      if (o.e === v.next.e && o.dir === v.next.dir && !o.curve && o.s < v.cut2 + o.long / 2 + v.long + 2 && o.speed < 2 && Math.abs(o.lat - v.lat2) < 2.1) return false; // saída ocupada: não fecha o cruzamento
    }
    v.resv = v.node; return nd.idx === v.node;
  }
  _laneFree(v) {
    for (const o of this.vehicles) if (o !== v && o.e === v.e && o.dir === v.dir && !o.curve && (Math.abs(o.lat - v.latT) < 2 || Math.abs(o.latT - v.latT) < 2 && Math.abs(o.lat - v.lat) > 1)) { const d = o.s - v.s; if (Math.abs(d) < (v.long + o.long) / 2 + 3 + Math.max(0, d > 0 ? v.speed - o.speed : o.speed - v.speed) * 1.6) return false; } return true;
  }
  _cross(a, b) {
    const r = 10.5 + Math.max(0, a.long - 5) * 2 + Math.max(0, b.long - 5) * 2, n = Math.ceil(a.clen / 2.4), m = Math.ceil(b.clen / 2.4);
    for (let i = 0; i <= n; i++) { bez(a, i / n, P); for (let j = 0; j <= m; j++) { bez(b, j / m, Q); if ((P.x - Q.x) ** 2 + (P.z - Q.z) ** 2 < r) return true; } } return false;
  }
  _drive(v, i, dt, vehicles) {
    const c = v.controls, p = this._p; if (!v.stepped) { v.pos[0] += v.ex * dt; v.pos[1] += v.vel[1] * dt; v.pos[2] += v.ez * dt; v.yaw += v.yawRate * dt; } v.stepped = false;
    const hx = v.vel[0] - v.ex, hz = v.vel[2] - v.ez; if (hx * hx + hz * hz > .8) { v.knock(Math.hypot(hx, hz)); return; } // atingido no último subpasso
    if ((v.pos[0] - v.tx) ** 2 + (v.pos[2] - v.tz) ** 2 > .16) { v.knock(1); return; }
    const sp = v.speed, e = v.curve ? v.next.e : v.e; let want = Math.min(e.vmax, v.e.vmax) / 3.6 * v.temper;
    // curva adiante
    this._pose(v, 6, p); const y0 = p.yaw; this._pose(v, 6 + sp * 1.4 + 6, p); const k = Math.abs(wrapAngle(p.yaw - y0)) / (sp * 1.4 + 6); want = Math.min(want, Math.sqrt(2.4 / Math.max(k, 1e-4)));
    if (v.curve && v.turn) want = Math.min(want, 7.5); else if (v.turn && v.next) want = Math.min(want, Math.sqrt(45 + 4 * Math.max(0, v.e.len - v.cut - v.s)));
    // líder e cruzamento
    if ((this.frame + i & 1) === 0 || v.gap < 12) v.gap = this._leader(v, i); else v.gap -= Math.max(0, sp - v.leadV) * dt; let gap = v.gap, lv = v.leadV; v.waitT = sp < .6 ? v.waitT + dt : 0;
    if (!v.curve) {
      const stop = v.e.len - v.cut - v.s - v.long / 2 - 1, need = sp * sp / 4.4 + 9;
      if (!v.next) { if (stop + v.cut < gap) { gap = stop + v.cut - 3; lv = 0; } if (v.waitT > 6) v.goneT = 2; }
      else if (v.resv !== v.node && stop < need) {
        const light = this.world.trafficLight(v.node, v.e.idx, this.time), go = light === 'green' || (light === 'yellow' && stop < sp * sp / 8); if (!(go && this._reserve(v, i)) && stop < gap) { gap = Math.max(.1, stop + .5); lv = 0; if (stop < -2 - v.cut * .3) v.resv = v.node; }
      }
    }
    // corredores, polícia e carros soltos
    if ((this.frame + i) % 3 === 0) this._threats(v, vehicles); if (v.want.gap < gap) { gap = v.want.gap; lv = v.want.v; } want = Math.min(want, v.want.max);
    // IDM
    const a0 = v.accel, b0 = 2.6, s0 = 2.2, ss = s0 + Math.max(0, sp * 1.25 + sp * (sp - lv) / (2 * Math.sqrt(a0 * b0))); let a = a0 * (1 - (sp / Math.max(.5, want)) ** 4 - (gap < 900 ? (ss / Math.max(.4, gap)) ** 2 : 0)); a = clamp(a, -8.5, a0); const ns = Math.max(0, sp + a * dt); if (ns < .05 && a < 0) v.speed = 0; else v.speed = ns;
    c.throttle = a > .1 ? .3 : 0; c.brake = damp(c.brake, a < -.7 || (v.speed < .3 && gap < 8) ? clamp(-a / 7, .25, 1) : 0, 14, dt);
    // avanço e troca de trecho
    v.s += v.speed * dt; if (!v.curve && v.next && v.resv === v.node && v.s >= v.e.len - v.cut) { v.s -= v.e.len - v.cut; this._makeCurve(v); v.curve = true; }
    if (v.curve && v.s >= v.clen) { v.s = v.s - v.clen + v.cut2; v.e = v.next.e; v.edge = v.e.idx; v.dir = v.next.dir; v.lane = v.lane2; v.lat = v.lat2; v.curve = false; v.resv = -1; v.gap = 1e3; this._chooseNext(v); }
    if ((this.frame + i) % 8 === 0) v.keep = Math.abs(v.latT - v.lat) > 1.2 && !this._laneFree(v) ? v.lat : 0; // espera brecha para trocar de faixa
    const left = v.curve ? 0 : v.e.len - v.cut - v.s, pass = v.passT > 0, lt = pass ? v.passLat : clamp((v.keep || v.latT) + v.swerve, .9, v.e.half - v.spec.width / 2 - .3); v.passT -= dt; if (!v.curve) { const acc = clamp((lt - v.lat) * 1.6 - v.latV * 2.4, -2.4, 2.4), lim = Math.min(2.2, v.speed * (pass ? .5 : .22)); v.latV = clamp(v.latV + acc * dt, -lim, lim); v.lat += v.latV * dt; } else v.latV = 0;
    v.indicator = (v.curve || left < 45) && v.turn ? v.turn : Math.abs(lt - v.lat) > 1.4 ? Math.sign(lt - v.lat) : 0;
    // pose → velocidade que leva exatamente a ela ao fim do quadro
    this._pose(v, 0, p); v.offYaw = damp(v.offYaw, 0, Math.min(2, v.speed * .5), dt); const yaw = p.yaw + v.offYaw - Math.atan2(v.latV, Math.max(4, v.speed)), x = p.x, y = p.y, z = p.z; this._pose(v, 4, p); const grade = clamp((p.y - y) / 4, -.3, .3);
    v.tx = x; v.tz = z; v.ex = v.vel[0] = (x - v.pos[0]) / dt; v.ez = v.vel[2] = (z - v.pos[2]) / dt; v.vel[1] = clamp((y - v.pos[1]) / dt, -12, 12); const dy = wrapAngle(yaw - v.yaw); v.yawRate = dy / dt; if (v.ex * v.ex + v.ez * v.ez > 3600) { v.pos[0] = x; v.pos[2] = z; v.ex = v.ez = v.vel[0] = v.vel[2] = 0; }
    const l = 1 / Math.hypot(1, grade); v.normal[0] = Math.sin(yaw) * grade * l; v.normal[1] = l; v.normal[2] = Math.cos(yaw) * grade * l; v.pitch = damp(v.pitch, -a * .006, 5, dt); v.roll = damp(v.roll, clamp(v.yawRate * v.speed * -.006, -.06, .06), 5, dt); v.wheelA = damp(v.wheelA, v.speed > .5 ? clamp(v.yawRate * v.spec.wheelbase / Math.max(2, v.speed), -.6, .6) : v.wheelA, 8, dt);
    const S = v.spec, R = S.wheelR, cy = Math.cos(yaw), sy = Math.sin(yaw); for (const w of v.wheels) { w.steer = w.front ? v.wheelA : 0; w.spinRate = v.speed / R; w.spin = (w.spin + w.spinRate * dt) % 6283.185; const lx = w.side * S.track / 2, lz = (w.front ? -1 : 1) * S.wheelbase / 2; w.x = x + lx * cy + lz * sy; w.z = z - lx * sy + lz * cy; w.y = y; }
    v.rpm = damp(v.rpm, S.idle + (v.speed % 9) / 9 * 1900 + (a > 0 ? 500 : 0), 5, dt); v.gear = 1 + Math.min(4, v.speed / 8 | 0); v.surface = 0; v.onGround = true; v.hornT -= dt;
  }
  /** Reação a quem não é do tráfego: freia atrás, desvia de contramão, encosta para a sirene, buzina quando ameaçado. */
  _threats(v, vehicles) {
    const w = v.want, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), sp = v.speed, reach = 14 + sp * 2.6; w.gap = 1e3; w.v = 0; w.max = 99; let sw = 0;
    for (let n = 0, N = vehicles.length + this.vehicles.length; n < N; n++) {
      const o = n < vehicles.length ? vehicles[n] : this.vehicles[n - vehicles.length]; if (o === v || (n >= vehicles.length && o.mode === 'faixa' && !(o.passT > 0 && o.dir !== v.dir))) continue;
      const dx = o.pos[0] - v.pos[0], dz = o.pos[2] - v.pos[2], d2 = dx * dx + dz * dz; if (d2 > 8100 || Math.abs(o.pos[1] - v.pos[1]) > 3.5) continue; const f = dx * fx + dz * fz, l = dx * -fz + dz * fx, ov = o.vel[0] * fx + o.vel[2] * fz, ol = o.vel[0] * -fz + o.vel[2] * fx, os = Math.hypot(o.vel[0], o.vel[2]), half = (v.spec.width + o.spec.width) / 2 + .35;
      if (o.kind === 'police' && os > 9 && o.siren !== false && f < 12 && f > -75 && ov > sp - 2) { sw = Math.max(sw, 1); w.max = Math.min(w.max, 6.5); }
      if (f > -v.long - 2 && f <= 0 && os < 1 && v.passT > 0) v.passT = .6; // ainda ao lado do obstáculo
      if (f > 0 && f < reach + Math.max(0, -ov) * 1.8) {
        const t = clamp(f / Math.max(4, sp - ov), 0, 2.2); this._pose(v, Math.min(f, 60), this._q); const px = this._q.x - v.pos[0], pz = this._q.z - v.pos[2], pl = px * -fz + pz * fx, lt = l + ol * Math.min(t, 1.2) - pl;
        if (Math.abs(l - pl) < half || Math.abs(lt) < half || (l - pl) * lt < 0) {
          const g = f - (v.long + o.spec.length) / 2; if (ov < -3) { sw = Math.max(sw, l - pl > .8 ? -.3 : 1); w.max = Math.min(w.max, sp * .6 + 1); if (t < 2) this._horn(v, .85); } else { let gp = g; if (os < 1 && !v.curve && o.kind !== 'police') { if (v.passT > 0 || v.waitT > 2 + v.nerve * 3) gp = this._goAround(v, v.lat + l - pl, half + .3, g); else gp = Math.max(.3, g - 5); } if (gp < w.gap) { w.gap = Math.max(.2, gp); w.v = Math.max(0, ov); } if (Math.abs(ol) > 4 && g < 25) this._horn(v, .7); }
        }
      } else if (Math.abs(f) < 7 && Math.abs(l) < half + 1.1 && Math.abs(ov - sp) > 11) this._horn(v, .5);
      if (f > 0 && os < 1 && v.waitT > 4 && w.gap < 8) this._horn(v, .12);
    }
    v.swerve = sw > 0 ? sw * Math.min(2.6, v.e.half - v.latT) : sw * 2.4;
  }
  /** Contorna um obstáculo parado na faixa (batida, carro do jogador): escolhe o lado que exige menos desvio e espera a contramão livre. → distância útil */
  _goAround(v, at, clear, g) {
    const e = v.e, lim = e.half - v.spec.width / 2 - .15, right = at + clear, left = at - clear, okR = right <= lim, okL = left >= -lim; if (Math.abs(v.lat - at) > clear - .25 && v.passT > 0) { v.passT = .6; v.want.max = Math.min(v.want.max, 6); return 1e3; }
    let to; if (okR && (!okL || right - v.lat < v.lat - left)) to = right; else if (okL) to = left; else return g;
    if (to < .9) for (const o of this.vehicles) if (o.e === e && o.dir !== v.dir && o.mode === 'faixa' && !o.curve && o.lat < 4 - to) { const d = e.len - o.s - v.s; if (d > -4 && d < 30 + o.speed * 3 && !(v.passT > 0 && o.speed < 1)) return Math.max(.3, g - 5); }
    v.passT = .6; v.passLat = to; v.want.max = Math.min(v.want.max, 2.5); return Math.max(g, 1.5) + 2;
  }
  _horn(v, p) { if (v.hornT > 0) return; v.hornT = 2.5 + v.nerve * 4; if (this.rng.chance(p * (.5 + v.nerve * .5))) v.events.push({ type: 'horn', long: v.carId === 't_truck' || v.carId === 't_bus' }); }
}

const P = { x: 0, z: 0, yaw: 0 }, Q = { x: 0, z: 0, yaw: 0 };
function bez(v, t, o) {
  const u = 1 - t, X = v.cx, Z = v.cz, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; o.x = a * X[0] + b * X[1] + c * X[2] + d * X[3]; o.z = a * Z[0] + b * Z[1] + c * Z[2] + d * Z[3];
  const p = u * u, q = 2 * u * t, r = t * t; o.yaw = Math.atan2(-(p * (X[1] - X[0]) + q * (X[2] - X[1]) + r * (X[3] - X[2])), -(p * (Z[1] - Z[0]) + q * (Z[2] - Z[1]) + r * (Z[3] - Z[2]))); return o;
}
