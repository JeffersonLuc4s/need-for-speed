// Polícia: infrações, cinco níveis de procura, táticas de perseguição, bloqueios e pregos. Puro JS.
// Contrato na seção 9 de docs/ARQUITETURA.md. Extras: opts.patrol (viaturas em ronda quando calmo), opts.maxHeat, opts.heatRate; unit.siren, unit.role, unit.callsign.
// drain(): { type:'radio', from, unit, text, topic } e avisos { type:'start'|'heat'|'lost'|'found'|'roadblock'|'roadblock_passed'|'spikes'|'spike_hit'|'spikes_avoided'|'disabled'|'ram'|'evaded'|'busted'|'infraction', ... }.
import { clamp, damp, wrapAngle, lerp } from '../core/math.js';
import { RNG } from '../core/rng.js';
import { Vehicle, buildSpec, perfIndex } from '../physics/vehicle.js';
import { RoadFinder, sampleEdge } from './nav.js';
import { Obstacles, planLateral, steerPath, pedals, turnTo } from './driver.js';
import { Radio } from './radio.js';

// max: perseguidores; see: alcance da visão (m); cool: esfriamento (s); every: intervalo entre reforços (s); bote: intervalo entre botes (s, 0 = não ataca);
// perf: desempenho relativo ao suspeito; use: fração da aderência que o motorista aproveita; block: intervalo entre bloqueios (s); up: segundos para subir de nível; top: teto de velocidade em relação à máxima do suspeito
const LEVEL = [null,
  { max: 2, cars: ['pm_sedan'], see: 95, cool: 16, every: 18, bote: 0, perf: .66, use: .69, top: .78, block: 0, up: 120 },
  { max: 4, cars: ['pm_sedan'], see: 115, cool: 17, every: 13, bote: 8, perf: .76, use: .76, top: .85, block: 0, up: 110 },
  { max: 5, cars: ['pm_sedan'], see: 130, cool: 19, every: 12, bote: 6.5, perf: .83, use: .8, top: .91, block: 32, up: 120 },
  { max: 6, cars: ['pm_coupe', 'pm_sedan', 'pm_coupe'], see: 140, cool: 22, every: 11, bote: 5.5, perf: .9, use: .84, top: .96, block: 28, spikes: true, up: 150 },
  { max: 7, cars: ['pm_coupe', 'pm_suv', 'pm_coupe', 'pm_suv'], see: 150, cool: 26, every: 10, bote: 4.5, perf: .96, use: .87, top: 1, block: 26, spikes: true, front: true, up: 1e9 },
];
const INFRACTION = { velocidade: .22, batida: .12, batida_trafego: .15, batida_viatura: .16, contramao: .06, dano: .08, fuga: .4, bloqueio: .1 };
const TOUGH = { pm_sedan: .3, pm_coupe: .34, pm_suv: .75 }; // dano que tira a unidade de combate
const CRUMB = 5, TRAIL = 64, AHEAD = 14, WAKE = TRAIL + AHEAD, ROAD = 56, STEP = 6;
const UP_KEYS = ['motor', 'turbo', 'transmissao', 'suspensao', 'pneus', 'freios', 'peso', 'nitro'], allUp = k => Object.fromEntries(UP_KEYS.map(u => [u, k])), PERF = {};

/** Polilinha que um carro segue: pontos, tangentes, curvatura e espaçamento. */
class Track {
  constructor(n) { this.max = n; for (const k of ['x', 'y', 'z', 'tx', 'tz', 'k', 'half', 'ds']) this[k] = new Float32Array(n); this.n = 0; this.d2 = 0; }
  push(x, y, z, half) { if (this.n >= this.max) return; const i = this.n++; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.half[i] = half; }
  finish(passes) {
    const { x, z, tx, tz, k, ds, n } = this;
    for (let p = 0; p < passes; p++) { let a = x[0], b = z[0]; for (let i = 1; i < n - 1; i++) { const c = x[i], d = z[i]; x[i] = (a + 2 * c + x[i + 1]) / 4; z[i] = (b + 2 * d + z[i + 1]) / 4; a = c; b = d; } }
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz) || 1; tx[i] = dx / l; tz[i] = dz / l; ds[i] = i < n - 1 ? Math.hypot(x[i + 1] - x[i], z[i + 1] - z[i]) : 0; }
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); k[i] = (tx[a] * tz[b] - tz[a] * tx[b]) / Math.max(2, ds[a] + (b > i ? ds[i] : 0)); }
  }
  /** Índice mais próximo de (px,pz) entre from e to; deixa a distância² em d2. */
  nearest(px, pz, from, to) { let b = from, bd = 1e12; for (let i = Math.max(0, from), m = Math.min(this.n, to); i < m; i++) { const d = (this.x[i] - px) ** 2 + (this.z[i] - pz) ** 2; if (d < bd) { bd = d; b = i; } } this.d2 = bd; return b; }
}

export class PoliceManager {
  constructor(world, opts = {}) {
    this.world = world; this.net = world.network; this.rng = opts.rng || new RNG(911); this.patrol = opts.patrol ?? 0; this.maxHeat = opts.maxHeat ?? 5; this.heatRate = opts.heatRate ?? 1;
    this.units = []; this.roadblocks = []; this.spikes = []; this._ev = []; this.radio = new Radio(world, this.rng.fork('radio')); this.finder = new RoadFinder(this.net);
    this.wake = new Track(WAKE); this.crumbs = { x: new Float32Array(TRAIL), y: new Float32Array(TRAIL), z: new Float32Array(TRAIL), head: 0, n: 0 }; this.fore = Array.from({ length: 10 }, () => ({ edge: -1, dir: 1, d0: 0 }));
    this.obs = new Obstacles(48); this._plan = { lat: 0, vMax: 0, block: null }; this._po = {}; this._p = {}; this._q = {}; this._path = []; this.serial = 10; this.reset();
  }
  reset() {
    this.heat = 0; this.state = 'calmo'; this.evade = 0; this.busted = 0; this.level = 0; this.units.length = this.roadblocks.length = this.spikes.length = this._ev.length = 0;
    this.crumbs.n = this.crumbs.head = 0; this.foreN = 0; this.wake.n = 0; this.wakeP = 0; this.road = null; this.pDir = 1; this.pLat = 0; this.pSpeed = 0; this.lastKnown = [0, 0, 0]; this._closest = null;
    this.tick = 0; this.stateT = 0; this.seenT = 0; this.foundT = 0; this.seen = false; this.fresh = false; this.opening = false; this.dispatchT = 0; this.blockT = 14; this.posT = 6; this.via = ''; this.viaT = 0; this.wrongT = 0; this.suspT = 0; this.ramT = 0; this.blownT = 0;
    this.stats = { time: 0, bounty: 0, disabled: 0, lost: 0, roadblocks: 0, spikes: 0, infractions: 0, damage: 0 };
  }
  /** Começa a perseguição no nível dado (1..5). */
  start(heat = 1) {
    this.heat = clamp(Math.max(this.heat, heat), 1, 5); if (this.state === 'perseguicao') return; this.state = 'perseguicao'; this.level = Math.floor(this.heat); this.stateT = this.seenT = this.evade = this.busted = 0; this.blockT = 16; this.opening = true; this.fresh = true;
    for (const u of this.units) if (u.role === 'ronda' && u.dist < 160) { u.role = 'perseguir'; u.siren = true; this.fresh = false; } this._ev.push({ type: 'start', level: this.level });
  }
  /** type: velocidade (value = km/h acima do limite) | batida | batida_trafego | batida_viatura | contramao | dano | bloqueio | fuga */
  infraction(type, value = 0) {
    if (this.state === 'pego') return; this.stats.infractions++; const calm = this.state === 'calmo' || this.state === 'escapou', was = this.heat; let w = INFRACTION[type] ?? .08; if (type === 'velocidade') w *= clamp(.5 + value / 80, .5, 1.8);
    this.heat = Math.min(this.maxHeat, this.heat + w * (calm ? 1.6 : .55) * this.heatRate); if (!calm) this.stats.bounty += 120 * Math.max(1, this.level); this._ev.push({ type: 'infraction', kind: type, value }); if (calm && was < 1 && this.heat >= 1) this.start(this.heat);
  }
  drain() { const e = this._ev; this._ev = []; return e; }

  // ---------- quadro ----------
  update(dt, player, ctx = {}) {
    if (!player || dt <= 0) return; this.player = player; this.tick++; this.stateT += dt; this.radio.update(dt); this.others = ctx.vehicles || []; this.cars = ctx.traffic ? ctx.traffic.vehicles || ctx.traffic : []; this.wet = ctx.env?.wet || 0;
    const st = this.stats; this._locate(player); if (this.state === 'pego') { for (const u of this.units) this._hold(u); return; }
    if (this.state === 'perseguicao' || this.state === 'esfriamento') {
      const hot = this.state === 'perseguicao'; st.time += dt; if (hot) this.heat = Math.min(this.maxHeat, this.heat + dt / LEVEL[this.level].up * this.heatRate); st.bounty += dt * (hot ? 12 : 3) * this.level;
      const L = clamp(Math.floor(this.heat + 1e-6), 1, 5); if (L > this.level) { this.level = L; this._ev.push({ type: 'heat', level: L }); this._say('nivel' + L, 2); this.dispatchT = Math.min(this.dispatchT, 2); }
      this._perceive(dt); if (this.level) { this._dispatch(dt); this._obstruct(dt); this._checkSpikes(dt); this._talk(dt); this._judge(dt); }
    } else this._patrol(dt);
    if (this.blownT > 0 && (this.blownT -= dt) <= 0) player.tireBlown = false; // pneu de rodar murcho: recupera a aderência
    this.ramT -= dt; this._roles(); for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i]; if (this._alive(u, i, dt)) this._driveUnit(u, dt); }
  }
  _say(topic, pri = 0, u) { const e = this.radio.say(topic, this.player, (u || this._closest || this.units[0])?.callsign || 'Rubro 12', pri); if (e) this._ev.push(e); return !!e; }

  /** Via do suspeito, rastro de migalhas, previsão de rota e a esteira (rastro + trecho adiante) que as unidades próximas seguem. */
  _locate(p) {
    const c = this.crumbs, sp = this.pSpeed = Math.hypot(p.vel[0], p.vel[2]), last = (c.head + TRAIL - 1) % TRAIL, gap = c.n ? (p.pos[0] - c.x[last]) ** 2 + (p.pos[2] - c.z[last]) ** 2 : 1e9;
    if (gap > CRUMB * CRUMB) { if (gap > 900) c.n = 0; c.x[c.head] = p.pos[0]; c.y[c.head] = p.pos[1]; c.z[c.head] = p.pos[2]; c.head = (c.head + 1) % TRAIL; c.n = Math.min(TRAIL, c.n + 1); }
    if (this.tick % 12 === 1 || !this.foreN) this._forecast(p, sp);
    if (this.tick % 4 !== 1 && this.wake.n) return;
    const W = this.wake, o = this._p; W.n = 0; for (let k = c.n; k > 0; k--) { const i = (c.head + TRAIL - k) % TRAIL; W.push(c.x[i], c.y[i], c.z[i], 6); } if (W.n > 1 && (W.x[W.n - 1] - p.pos[0]) ** 2 + (W.z[W.n - 1] - p.pos[2]) ** 2 < 4) W.n--; W.push(p.pos[0], p.pos[1], p.pos[2], 6); this.wakeP = W.n - 1;
    const dx = sp > 3 ? p.vel[0] / sp : -Math.sin(p.yaw), dz = sp > 3 ? p.vel[2] / sp : -Math.cos(p.yaw), on = this.foreN && this.road && this.road.dist < this.road.edge.half + 3;
    for (let j = 1; j <= AHEAD; j++) { const bx = p.pos[0] + dx * CRUMB * j, bz = p.pos[2] + dz * CRUMB * j, w = Math.min(1, j / 5); if (on && this._foreAt(CRUMB * j + (this.tick % 12) / 60 * sp, this.pLat, o)) W.push(lerp(bx, o.x, w), o.y, lerp(bz, o.z, w), o.half); else W.push(bx, p.pos[1], bz, 5); }
    W.finish(2);
  }
  _forecast(p, sp) { // o suspeito segue em frente: em cada nó, o braço mais reto
    const r = this.road = this.net.nearest(p.pos[0], p.pos[2], p.pos[1] + 1, 60); if (!r) { this.foreN = 0; return; } const fx = sp > 2 ? p.vel[0] : -Math.sin(p.yaw), fz = sp > 2 ? p.vel[2] : -Math.cos(p.yaw); let e = r.edge, dir = fx * r.tx + fz * r.tz >= 0 ? 1 : -1, d = dir > 0 ? e.len - r.s : r.s, k = 1;
    this.pDir = dir; this.pLat = r.lateral * dir; const f0 = this.fore[0]; f0.edge = e.idx; f0.dir = dir; f0.d0 = d - e.len;
    for (; k < this.fore.length && d < 900; k++) {
      const n = dir > 0 ? e.b : e.a, u = this.net.armDir(e, n); let best = null, bc = -.6; for (const ei of this.net.nodes[n].edges) { const o = this.net.edges[ei]; if (o === e || !this.finder.ok[ei]) continue; const a = this.net.armDir(o, n), cs = -(u[0] * a[0] + u[1] * a[1]) + o.half * .012; if (cs > bc) { bc = cs; best = o; } } if (!best) break;
      e = best; dir = e.a === n ? 1 : -1; const f = this.fore[k]; f.edge = e.idx; f.dir = dir; f.d0 = d; d += e.len;
    }
    this.foreN = k;
  }
  /** Ponto d metros adiante na rota prevista do suspeito, com deslocamento lateral. */
  _foreAt(d, lat, o) {
    for (let k = 0; k < this.foreN; k++) { const f = this.fore[k], e = this.net.edges[f.edge], s = d - f.d0; if (s > e.len) continue; sampleEdge(e, f.dir > 0 ? s : e.len - s, o); const l = clamp(lat, -e.half + 1.8, e.half - 1.8) * f.dir; o.x -= o.tz * l; o.z += o.tx * l; o.half = e.half; o.edge = e; o.dir = f.dir; o.se = s; return true; } return false;
  }

  _perceive(dt) {
    const p = this.player, L = LEVEL[this.level]; let any = false, near = 1e9; this._closest = null;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i]; if (u.out) continue; const dx = p.pos[0] - u.pos[0], dz = p.pos[2] - u.pos[2], d = u.dist = Math.hypot(dx, dz), dy = Math.abs(p.pos[1] - u.pos[1]); if (d < near && u.role !== 'bloqueio') { near = d; this._closest = u; }
      if ((this.tick + i * 3) % 12 === 0) { u.sees = d < 22 && dy < 5; if (!u.sees && d < L.see && dy < 12 && ((dx * -Math.sin(u.yaw) + dz * -Math.cos(u.yaw)) / d > -.3 || d < 45)) u.sees = this.world.colliders.raycast(u.pos[0], u.pos[2], dx / d, dz / d, d, Math.max(u.pos[1], p.pos[1]) + 1.6) > d - 3; }
      if (u.sees) any = true;
    }
    this.seen = any; if (any) { this.seenT = 0; this.foundT += dt; this.lastKnown[0] = p.pos[0]; this.lastKnown[1] = p.pos[1]; this.lastKnown[2] = p.pos[2]; } else { this.seenT += dt; this.foundT = 0; }
    if (this.opening) { this.seenT = Math.min(this.seenT, 1); if (this.stateT > 1 && this.units.length) { this.opening = false; this._say('inicio', 2); } }
    if (this.state === 'perseguicao') { this.evade = Math.max(0, this.evade - dt * .5); if (this.seenT > 2.6) { this.state = 'esfriamento'; this.stateT = 0; this._ev.push({ type: 'lost' }); this._say('perdeu', 1); } }
    else if (this.foundT > .35) { this.state = 'perseguicao'; this.stateT = 0; this._ev.push({ type: 'found' }); this._say('achou', 2); }
    else { this.evade += dt / L.cool * (this.pSpeed < 2 ? 1.25 : 1); if (this.evade >= 1) this._end('escapou'); }
  }
  _judge(dt) {
    const p = this.player; let close = 0; for (const u of this.units) if (!u.out && u.dist < 11 && Math.abs(u.pos[1] - p.pos[1]) < 3) close++;
    if (close && Math.abs(p.speed) < 2.6 && this.pSpeed < 3.5) { const was = this.busted; this.busted += dt / (close >= 3 ? 2.6 : close === 2 ? 3.2 : 4) * (this.level === 1 ? .8 : 1); if (was < .35 && this.busted >= .35) this._say('cercado', 1); if (this.busted >= 1) { this._end('pego'); return; } } else this.busted = Math.max(0, this.busted - dt * (this.pSpeed > 6 ? 1.2 : .5));
    const r = this.road; this.wrongT = r && r.edge.lanes > 0 && this.pSpeed > 14 && this.pLat < -1.5 ? this.wrongT + dt : Math.max(this.wrongT < 0 ? this.wrongT : 0, this.wrongT - dt); if (this.wrongT < 0) this.wrongT = Math.min(0, this.wrongT + dt * 1.5); if (this.wrongT > 3.5) { this.wrongT = -9; this.infraction('contramao'); this._say('contramao'); }
  }
  _end(state) {
    this.state = state; this.stateT = 0; if (this.blownT > 0) { this.blownT = 0; this.player.tireBlown = false; }
    if (state === 'pego') { this.busted = 1; this._ev.push({ type: 'busted', stats: this.stats }); this._say('pego', 2); return; }
    this.evade = 1; this.heat = 0; this.level = 0; this._ev.push({ type: 'evaded', stats: this.stats }); this._say('escapou', 2); for (const u of this.units) { u.siren = false; u.role = 'sair'; u.frozen = false; } this.roadblocks.length = this.spikes.length = 0;
  }
  _patrol(dt) { // ronda: vigia a velocidade de quem passa
    const p = this.player, r = this.road; if (this.state === 'escapou' && this.stateT > 5) { this.state = 'calmo'; this.evade = 0; } this.heat = Math.max(0, this.heat - dt * .012); let n = 0, eyes = null;
    for (const u of this.units) { if (u.role !== 'ronda') continue; n++; const dx = p.pos[0] - u.pos[0], dz = p.pos[2] - u.pos[2], d = u.dist = Math.hypot(dx, dz); if (d < 75 && d > 1 && this.tick % 6 === 0 && this.world.colliders.raycast(u.pos[0], u.pos[2], dx / d, dz / d, d, p.pos[1] + 1.5) > d - 3) eyes = u; }
    if (n < this.patrol && this.state === 'calmo' && (this.dispatchT -= dt) <= 0) { this.dispatchT = 3; this._spawn('ronda', 'pm_sedan'); }
    const over = r ? p.speedKmh - (r.edge.vmax || 90) - 35 : 0; if (eyes && over > 0) { this.suspT += dt * 6 * (1 + over / 60); if (this.suspT > 1.1) { this.suspT = 0; this._closest = eyes; this.infraction('velocidade', over); if (this.state === 'calmo') this._say('infracao', 1, eyes); } } else if (over <= 0) this.suspT = Math.max(0, this.suspT - dt * .3);
  }
  _talk(dt) {
    const r = this.road, name = r ? r.edge.name : ''; this.posT -= dt;
    if (this.state !== 'perseguicao') { if (this.posT <= 0) { this.posT = this.rng.range(8, 13); this._say('busca'); } return; }
    if (name !== this.via) { if ((this.viaT += dt) > .9) { const first = !this.via; this.via = name; this.viaT = 0; if (!first && this.rng.chance(.7) && this._say('virou')) this.posT = this.rng.range(8, 13); } } else this.viaT = 0;
    if (this.posT <= 0) { this.posT = this.rng.range(9, 15); this._say('posicao'); }
  }

  // ---------- reforços ----------
  _hidden(x, y, z, dist) {
    const p = this.player, dx = x - p.pos[0], dz = z - p.pos[2], d = Math.hypot(dx, dz); if (d > 290) return true; if (d < dist) return false; const go = this.pSpeed > 3, fx = go ? p.vel[0] / this.pSpeed : -Math.sin(p.yaw), fz = go ? p.vel[2] / this.pSpeed : -Math.cos(p.yaw);
    return (dx * fx + dz * fz) / d < -.3 || this.world.colliders.raycast(p.pos[0], p.pos[2], dx / d, dz / d, d, Math.max(p.pos[1], y) + 2) < d - 4;
  }
  _clear(x, z, r) { for (const list of [this.units, this.cars, this.others]) for (const o of list) if ((o.pos[0] - x) ** 2 + (o.pos[2] - z) ** 2 < r * r) return false; return (this.player.pos[0] - x) ** 2 + (this.player.pos[2] - z) ** 2 > r * r; }
  _make(carId, role) { // a preparação da viatura acompanha o desempenho do suspeito
    let up = 0, tame = 1; if (role !== 'ronda') { const s = this.player.spec; if (this._ps !== s) { this._ps = s; this._perf = perfIndex(s); } const list = PERF[carId] ||= [0, 1, 2, 3, 4].map(k => perfIndex(buildSpec(carId, allUp(k)))), want = this._perf * LEVEL[Math.max(1, this.level)].perf; while (up < 4 && list[up] < want) up++; tame = clamp(want / list[up], .5, 1); }
    const u = new Vehicle(carId, allUp(up), { kind: 'police' }), n = this.serial = 10 + (this.serial * 7 + 3) % 83; u.role = role; u.tame = tame; u.siren = role !== 'ronda' && role !== 'bloqueio'; u.name = u.callsign = carId === 'pm_suv' ? 'Rinoceronte ' + (1 + n % 6) : carId === 'pm_coupe' ? 'Interceptador ' + (1 + n % 9) : 'Rubro ' + n;
    u.sees = u.out = u.lone = false; u.dist = 1e3; u.lat = u.lastLat = 0; u.lane = 0; u.track = new Track(ROAD); u.trackT = 0; u.mode = ''; u.wi = 0; u.boteT = this.rng.range(2, 5); u.bote = 0; u.slot = 0; u.slotT = 0; u.stuckT = u.manT = u.farT = u.age = u.lastDamage = 0; u.man = {}; u.nerve = this.rng.next(); u.goal = -1; return u;
  }
  /** Coloca uma unidade fora da vista. 'perseguir' entra pelo rastro ou por uma transversal; 'frente' vem de encontro; 'ronda' patrulha. */
  _spawn(role, carId) {
    const c = this.crumbs, o = this._p, rng = this.rng, p = this.player, at = { x: 0, y: 0, z: 0, yaw: 0, v: 0 }, set = (x, y, z, yaw, v) => { at.x = x; at.y = y; at.z = z; at.yaw = yaw; at.v = v; return true; }; let ok = false;
    if (role === 'perseguir' && (this.fresh || rng.chance(.4))) {
      for (let b = this.fresh ? 11 : 26; b < Math.min(c.n, TRAIL - 2) && !ok; b += 4) { const i = (c.head + TRAIL - b) % TRAIL, j = (i + 1) % TRAIL, x = c.x[i], z = c.z[i]; if (this._clear(x, z, 9) && (this.fresh || this._hidden(x, c.y[i], z, 115))) ok = set(x, c.y[i], z, Math.atan2(x - c.x[j], z - c.z[j]), Math.min(this.pSpeed, 32)); }
      if (!ok && this.fresh && this.road) { const r = this.road, dir = this.pDir, e = r.edge; for (const back of [45, 58, 72, 90, 115]) { const s = r.s - dir * back; if (s < 4 || s > e.len - 4) continue; sampleEdge(e, s, o); const l = 2.5 * dir, x = o.x - o.tz * l, z = o.z + o.tx * l; if (this._clear(x, z, 8)) { ok = set(x, o.y, z, Math.atan2(-o.tx * dir, -o.tz * dir), Math.min(this.pSpeed, 25)); break; } } }
    }
    if (role === 'frente') for (let k = 0; k < 4 && !ok; k++) if (this._foreAt(rng.range(190, 420), -2.5, o) && o.edge.cls !== 'dirt' && this._hidden(o.x, o.y, o.z, 170) && this._clear(o.x, o.z, 12)) ok = set(o.x, o.y, o.z, Math.atan2(o.tx * o.dir, o.tz * o.dir), 18);
    if (!ok && role !== 'frente') { // numa rua próxima, de preferência adiante
      const lead = role === 'ronda' ? 0 : Math.min(160, this.pSpeed * 4), known = this.state === 'esfriamento' ? this.lastKnown : p.pos, cx = known[0] + p.vel[0] / (this.pSpeed + .1) * lead, cz = known[2] + p.vel[2] / (this.pSpeed + .1) * lead;
      for (let k = 0; k < 10 && !ok; k++) {
        const a = rng.next() * 6.2832, d = rng.range(60, 300), r = this.net.nearest(cx + Math.cos(a) * d, cz + Math.sin(a) * d, Infinity, 70); if (!r || !this.finder.ok[r.edge.idx] || r.edge.cls === 'dirt') continue; const dp = Math.hypot(r.x - p.pos[0], r.z - p.pos[2]); if (dp < (this.fresh ? 70 : 130) || dp > 420 || !(this.fresh || this._hidden(r.x, r.y, r.z, 130))) continue;
        const dir = role === 'ronda' ? rng.chance(.5) ? 1 : -1 : (p.pos[0] - r.x) * r.tx + (p.pos[2] - r.z) * r.tz > 0 ? 1 : -1, l = 2.6 * dir, x = r.x - r.tz * l, z = r.z + r.tx * l; if (this._clear(x, z, 10)) ok = set(x, r.y, z, Math.atan2(-r.tx * dir, -r.tz * dir), role === 'ronda' ? 10 : 18);
      }
    }
    if (!ok) return null; const u = this._make(carId, role); u.placeAt(at.x, at.y, at.z, at.yaw, at.v); this.units.push(u); return u;
  }
  _dispatch(dt) {
    const L = LEVEL[this.level]; let n = 0, front = 0; for (const u of this.units) if (!u.out && u.role !== 'bloqueio') { n++; if (u.role === 'frente') front++; } this.dispatchT -= dt;
    if (this.fresh) { const k = this.level >= 3 ? 3 : this.level; for (let i = 0; i < k; i++) this._spawn('perseguir', L.cars[i % L.cars.length]); if (this.units.length) { this.fresh = false; this.dispatchT = L.every * .8; } return; }
    if (this.dispatchT > 0 || n >= L.max || (this.state === 'esfriamento' && n >= Math.ceil(L.max * .45))) return; this.dispatchT = 1.2;
    const role = L.front && front < 2 && this.state === 'perseguicao' && this.rng.chance(.55) ? 'frente' : 'perseguir', u = this._spawn(role, role === 'frente' ? 'pm_suv' : this.rng.pick(L.cars)); if (u) { this.dispatchT = L.every * this.rng.range(.7, 1.3) * (n === 0 ? .4 : 1); this._say(role === 'frente' ? 'blindado' : 'reforco', 0, u); }
  }

  // ---------- bloqueios e pregos ----------
  _obstruct(dt) {
    const L = LEVEL[this.level], p = this.player, rng = this.rng;
    for (let i = this.roadblocks.length - 1; i >= 0; i--) {
      const b = this.roadblocks[i], dx = p.pos[0] - b.x, dz = p.pos[2] - b.z, d = Math.hypot(dx, dz); b.t += dt; if (d < 70) for (const u of b.units) if (u.frozen) { u.frozen = false; u.siren = true; }
      if (!b.passed && dx * b.tx + dz * b.tz > 4 && d < 45) { b.passed = true; b.t = 0; this.stats.roadblocks++; this.stats.bounty += 900 * this.level; this._ev.push({ type: 'roadblock_passed' }); this._say('furou', 1); let k = 0; for (const u of b.units) if (!u.out && u.role === 'bloqueio' && k++ < 2) { u.role = 'perseguir'; u.age = 0; } }
      if ((b.passed && b.t > 4) || d > 430 || (!b.passed && b.t > 40 && d > 150)) { if (!b.passed) this.blockT = Math.min(this.blockT, 7); for (const u of b.units) if (u.role === 'bloqueio') { u.role = 'sair'; u.frozen = false; } this.roadblocks.splice(i, 1); }
    }
    if (!L.block || this.state !== 'perseguicao') return; this.blockT -= dt; if (this.blockT > 0 || this.roadblocks.length || this.pSpeed < 14) return; this.blockT = 1.5;
    const o = this._p, d = clamp(this.pSpeed * 7.5, 190, 340) + rng.range(0, 60); if (!this._foreAt(d, 0, o)) return; const e = o.edge; if (o.se < 28 || o.se > e.len - 28 || e.cls === 'dirt' || e.half > 14 || (e.tunnel[o.i] && e.half < 8) || !this._hidden(o.x, o.y, o.z, 180)) return;
    const tx = o.tx * o.dir, tz = o.tz * o.dir, yaw = Math.atan2(-tx, -tz), side = rng.chance(.5) ? 1 : -1; this.blockT = L.block * rng.range(.8, 1.3); if (L.spikes && rng.chance(.4)) { this._laySpikes(o.x, o.y, o.z, tx, tz, e, side, true); return; }
    const len = 4.7, W = e.half * 2, n = clamp(Math.round((W - lerp(6.6, 4.9, (this.level - 3) / 2)) / len), 1, 4), open = rng.int(0, n), gapWidth = W - n * len, b = { x: o.x, y: o.y, z: o.z, tx, tz, yaw, edge: e.idx, half: e.half, gap: 0, gapWidth, units: [], t: 0, passed: false }; let at = -e.half;
    for (let k = 0; k <= n; k++) {
      if (k === open) { b.gap = at + gapWidth / 2; at += gapWidth; } if (k === n) break; const l = at + len / 2, x = b.x - tz * l, z = b.z + tx * l; at += len; if (!this._clear(x, z, 4)) continue;
      const u = this._make(this.level >= 5 && k % 2 === 0 ? 'pm_suv' : this.level === 4 && k === 0 ? 'pm_coupe' : 'pm_sedan', 'bloqueio'); u.placeAt(x, b.y, z, yaw + (rng.chance(.5) ? 1 : -1) * rng.range(1.3, 1.6)); u.frozen = true; b.units.push(u); this.units.push(u);
    }
    if (!b.units.length) return; this.roadblocks.push(b); this._ev.push({ type: 'roadblock', x: b.x, z: b.z }); this._say('bloqueio', 1, b.units[0]);
    if (this.level >= 5 && o.se > 75 && rng.chance(.5) && this._foreAt(d - 48, 0, o)) this._laySpikes(o.x, o.y, o.z, o.tx * o.dir, o.tz * o.dir, o.edge, b.gap > 0 ? -1 : 1, false);
  }
  /** Tapete de pregos cobrindo cerca de metade da pista a partir de um dos lados. tx,tz: sentido da corrida. */
  _laySpikes(x, y, z, tx, tz, e, side, guard) {
    const length = e.half * lerp(.95, 1.2, this.level - 4), c = side * (e.half - length / 2 - .3), yaw = Math.atan2(-tx, -tz); this.spikes.push({ x: x - tz * c, y, z: z + tx * c, tx, tz, yaw, length, half: length / 2, t: 0, hit: false, along: -1e3 }); this._ev.push({ type: 'spikes', x, z });
    if (guard) { const l = side * (e.half - 1.2), gx = x - tz * l + tx * 9, gz = z + tx * l + tz * 9; if (this._clear(gx, gz, 4)) { const u = this._make('pm_sedan', 'bloqueio'); u.placeAt(gx, y, gz, yaw + .5 * side); u.frozen = true; u.lone = true; this.units.push(u); } } this._say('pregos', 1);
  }
  _checkSpikes(dt) {
    const p = this.player; for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i], dx = p.pos[0] - s.x, dz = p.pos[2] - s.z, along = dx * s.tx + dz * s.tz, lat = dx * -s.tz + dz * s.tx, was = s.along; s.t += dt; s.along = along;
      if (!s.hit && was > -40 && was < 1.2 && along >= -1.5 && Math.abs(p.pos[1] - s.y) < 2 && Math.abs(lat) < s.half + p.spec.width / 2) { s.hit = true; this.stats.spikes++; p.tireBlown = true; this.blownT = 9; this._ev.push({ type: 'spike_hit' }); this._say('pneu', 2); }
      else if (!s.hit && was < 5 && along >= 5 && was > -40 && Math.abs(lat) < 25) { this.stats.bounty += 700 * this.level; this._ev.push({ type: 'spikes_avoided' }); }
      if ((along > 40 && s.t > 3) || dx * dx + dz * dz > 270400 || s.t > 60) { this.spikes.splice(i, 1); for (const u of this.units) if (u.lone && u.role === 'bloqueio') { u.role = along > 0 ? 'perseguir' : 'sair'; u.frozen = false; } }
    }
  }

  // ---------- unidades ----------
  _hold(u) { const c = u.controls; c.throttle = 0; c.nitro = false; c.handbrake = true; c.brake = u.speed > 3 ? .7 : 0; c.steer = damp(c.steer, 0, 4, 1 / 60); }
  /** Vida útil: pancadas, unidades presas e as que ficaram para trás. → false se saiu de cena */
  _alive(u, i, dt) {
    u.age += dt; const p = this.player, dd = u.damage - u.lastDamage, d = u.dist = Math.hypot(u.pos[0] - p.pos[0], u.pos[2] - p.pos[2]), away = u.role === 'sair' || u.out, act = this.state === 'perseguicao' || this.state === 'esfriamento';
    if (dd > .012) { u.lastDamage = u.damage; this.stats.damage += Math.round(dd * 45000); if (d < 8 && act && !u.out) { this.stats.bounty += 250; if (this.ramT <= 0) { this.ramT = 4; this._ev.push({ type: 'ram', unit: u.callsign }); this.infraction('batida_viatura'); this._say('batida', 0, u); } } }
    if (!u.out && u.damage > TOUGH[u.carId]) { u.out = true; u.damage = Math.max(u.damage, .9); u.siren = u.frozen = u.sees = false; this.stats.disabled++; this.stats.bounty += 1500 * Math.max(1, this.level); this._ev.push({ type: 'disabled', unit: u.callsign }); this._say('baixa', 1, u); }
    const block = u.role === 'bloqueio'; u.farT = !u.sees && d > 170 && !block ? u.farT + dt : 0; let gone = u.pos[1] < -6 || (d > (u.role === 'frente' ? 450 : 400) && !block && u.age > 3); if (!gone && (this.tick + i) % 10 === 0 && !block) gone = ((away && d > 70) || u.farT > 9 || (u.stuckT > 9 && d > 60)) && this._hidden(u.pos[0], u.pos[1], u.pos[2], away ? 70 : 110);
    if (gone) { if (!away && act && u.role !== 'ronda') { this.stats.lost++; this.dispatchT = Math.min(this.dispatchT, 5); } this.units.splice(i, 1); } return !gone;
  }
  /** Distribui postos a quem está perto: colado, lado esquerdo, lado direito, à frente (caixa). Cada um mantém o seu enquanto puder. */
  _roles() {
    if (this.tick % 20 || !this.level) return; const N = this._near ||= []; N.length = 0; for (const u of this.units) if (!u.out && u.role === 'perseguir' && u.dist < 60) N.push(u); N.sort((a, b) => a.dist - b.dist); let used = 0; const order = this.level >= 3 ? ORDER3 : ORDER2;
    for (const u of N) { if (this.level < 2) { u.slot = 0; continue; } let s = u.slot; if (used & 1 << s || (s === 0 && !(used & 2) && this.tick > u.slotT + 200) || (s === 3 && this.level < 3)) { s = 0; for (const k of order) if (!(used & 1 << k)) { s = k; break; } u.slotT = this.tick; } u.slot = s; used |= 1 << s; }
  }
  _driveUnit(u, dt) {
    if (u.out || u.role === 'bloqueio') { this._hold(u); if (u.out) u.controls.handbrake = u.speed < 6; return; } u.boteT -= dt; const L = LEVEL[Math.max(1, this.level)], W = this.wake; let on = false;
    // esteira do suspeito, se ela passa por perto; senão, pelas ruas
    if (this.state === 'perseguicao' && u.role === 'perseguir' && W.n > 3) { const keep = u.mode === 'esteira', k = keep && this.tick % 60 ? W.nearest(u.pos[0], u.pos[2], u.wi - 6, u.wi + 12) : W.nearest(u.pos[0], u.pos[2], 0, W.n); if (W.d2 < (keep ? 484 : 196) && Math.abs(W.y[k] - u.pos[1]) < 4) { on = true; u.wi = k; } }
    if (on) { u.mode = 'esteira'; this._follow(u, W, u.wi, L, dt, true); return; }
    if (u.mode !== 'rua') { u.mode = 'rua'; u.trackT = 0; } if ((u.trackT -= dt) <= 0) { u.trackT = .55 + u.nerve * .3; this._plotRoad(u); } if (u.track.n < 3) { this._hold(u); return; } this._follow(u, u.track, u.track.nearest(u.pos[0], u.pos[2], 0, u.track.n), L, dt, false);
  }
  /** Caminho pelas ruas: interceptação adiante na rota prevista, busca pelo bairro ou ronda. */
  _plotRoad(u) {
    const T = u.track, net = this.net, r = net.nearest(u.pos[0], u.pos[2], u.pos[1] + 1, 90), F = this.finder, o = this._q; T.n = 0; if (!r) return; const e = r.edge, dir = -Math.sin(u.yaw) * r.tx - Math.cos(u.yaw) * r.tz >= 0 ? 1 : -1, path = this._path, f0 = this.fore[0]; path.length = 0; let goal = -1, head = dir, last = -1;
    if (this.state === 'perseguicao' && (u.role === 'perseguir' || u.role === 'frente') && this.foreN && this.road) {
      if (f0.edge === e.idx) { const d = this.road.s - r.s; head = Math.abs(d) < 15 && u.role !== 'frente' ? this.pDir : Math.sign(d) || 1; } // mesma via: direto até ele
      else {
        F.flood(dir > 0 ? e.b : e.a, e.idx); const rest = dir > 0 ? e.len - r.s : r.s, vp = Math.max(9, this.pSpeed), ne = net.edges[f0.edge]; let best = 1e9;
        if (u.role === 'frente') { goal = f0.dir > 0 ? ne.b : ne.a; last = f0.edge; }
        else for (let k = 0; k <= this.foreN; k++) { // chega ao nó antes dele? senão, entra atrás
          const end = k === this.foreN, f = this.fore[end ? k - 1 : k], fe = net.edges[f.edge], nd = end === (f.dir > 0) ? fe.b : fe.a; if (!F.done[nd]) continue; const tu = (rest + F.dist[nd]) / 27, tp = (end ? f.d0 + fe.len : f.d0) / vp; if (k > 0 && tu > tp + 1.5) continue;
          const c = k === 0 ? tu * 1.6 + 4 : Math.max(tu, tp) + (tp > 16 ? 9 : 0); if (c < best) { best = c; goal = nd; last = k === 0 ? f0.edge : -1; }
        }
        if (goal >= 0) F.trace(goal, path);
      }
    } else { // busca ou ronda: destinos sorteados perto do último ponto conhecido
      const n = dir > 0 ? e.b : e.a; if (u.goal < 0 || u.goal === n) { const roam = u.role === 'ronda' || u.role === 'sair', c = roam ? u.pos : this.lastKnown, R = roam ? 600 : 160 + this.stateT * 8; u.goal = -1; for (let k = 0; k < 14 && u.goal < 0; k++) { const j = this.rng.int(0, net.nodes.length - 1), nd = net.nodes[j], d = Math.hypot(nd.x - c[0], nd.z - c[2]); if (d < R * (1 + k * .1) && j !== n && d > 40) u.goal = j; } }
      if (u.goal >= 0) { goal = u.goal; F.flood(n, e.idx); F.trace(goal, path); }
    }
    if (last >= 0 && path[path.length - 1] !== last && last !== e.idx) path.push(last);
    const lane = u.lane = u.role === 'ronda' ? Math.min(e.half * .45, 3.4) : Math.min(2.4, e.half * .3); let s = head > 0 ? r.s : e.len - r.s, cur = e, d = head, k = 0;
    for (let guard = 0; guard < 400 && T.n < T.max; guard++) {
      const nb = net.nodes[d > 0 ? cur.b : cur.a], na = net.nodes[d > 0 ? cur.a : cur.b]; if (s > cur.len) { if (k >= path.length) break; const nx = net.edges[path[k++]]; if (nx.a !== nb.idx && nx.b !== nb.idx) break; s -= cur.len; cur = nx; d = cur.a === nb.idx ? 1 : -1; continue; }
      const cb = Math.min(nb.degree > 2 ? nb.radius * .8 : 2, cur.len * .3), ca = Math.min(na.degree > 2 ? na.radius * .8 : 2, cur.len * .3); if (!((s > cur.len - cb && k < path.length) || (s < ca && cur !== e))) { sampleEdge(cur, d > 0 ? s : cur.len - s, o); T.push(o.x - o.tz * lane * d, o.y, o.z + o.tx * lane * d, cur.half); } s += STEP;
    }
    if (T.n > 2) T.finish(2);
  }
  /** Segue uma polilinha a partir do índice i; na esteira do suspeito, ocupa o posto e dá o bote. */
  _follow(u, T, i, L, dt, onWake) {
    const p = this.player, S = u.spec, c = u.controls, px = u.pos[0] - T.x[i], pz = u.pos[2] - T.z[i], tx = T.tx[i], tz = T.tz[i], lat = px * -tz + pz * tx, sp = Math.abs(u.speed), lm = u.latLimit(sp, this.wet) * L.use, bk = S.brake * L.use * .85, head = Math.atan2(-tx, -tz), psi = wrapAngle((sp > 4 ? Math.atan2(-u.vel[0], -u.vel[2]) : u.yaw) - head); c.nitro = false;
    if (u.manT > 0 || u.stuckT > 1.3 || (sp < 9 && Math.abs(wrapAngle(u.yaw - head)) > 1.75)) { // meia-volta ou desencalhe
      if (u.manT <= 0) { u.manT = 3.5; u.man.t = u.man.still = 0; u.man.back = u.stuckT > 1.3 ? true : undefined; } u.manT -= dt; u.stuckT = Math.abs(u.speed) < 1 ? u.stuckT + dt : Math.min(u.stuckT, 1); const j = Math.min(T.n - 1, i + 3); if (!turnTo(u, T.x[j], T.z[j], u.man, dt) && !u.man.back) u.manT = u.stuckT = 0; return;
    }
    let v = 95; for (let k = i, s = 0; k < T.n - 1 && s < 30 + sp * sp / bk; k++) { const kk = Math.abs(T.k[k]); if (kk > 2e-3) v = Math.min(v, Math.sqrt(lm / kk + 2 * bk * Math.max(0, s - 4))); s += T.ds[k]; } // curvas adiante, com frenagem antecipada
    let pref = 0, half = T.half[Math.min(T.n - 1, i + 2)], target = null, rel = 0;
    if (onWake) {
      const wp = this.wakeP; for (let k = Math.min(i, wp); k < Math.max(i, wp); k++) rel += T.ds[k]; if (i > wp) rel = -rel; rel -= px * tx + pz * tz; target = p; // rel: metros que faltam até o suspeito
      const len = (S.length + p.spec.length) / 2, wd = (S.width + p.spec.width) / 2, slot = u.slot, pv = this.pSpeed; let off = 0, lag = len + (this.level < 2 ? 7 : 3); if (rel < 45) { if (slot === 1 || slot === 2) { off = (slot === 1 ? -1 : 1) * (wd + .55); lag = S.length * .42; } else if (slot === 3) { off = rel > -len ? (u.nerve > .5 ? 1 : -1) * (wd + .8) : 0; lag = -len - 5; } }
      if (u.bote > 0) { u.bote -= dt; if (slot === 0) lag = len - 1.5; else { off *= -.35; lag -= .6; } if (u.bote <= 0) u.boteT = L.bote * this.rng.range(.7, 1.4); }
      else if (L.bote && u.boteT <= 0 && pv > 6 && (slot === 0 ? rel < len + 5 : slot < 3 && Math.abs(rel - lag) < 2 && Math.abs(lat - off) < 1.2)) { u.bote = .8; if (slot && this.rng.chance(.3)) this._say('pressao', 0, u); }
      pref = off; half = Math.max(half, Math.abs(off) + 1.5); const gap = rel - lag, box = slot === 3 && rel < -len; let vt = box ? pv - 4 : pv + clamp(gap * .7, -12, clamp(6 + rel * .22, 6, 30)); if (pv < 4 && rel < 14) vt = gap * .6; v = Math.min(v, Math.max(0, vt));
    } else if (u.role === 'frente') {
      v = Math.min(v, 27); if (u.dist < 130) { const dx = p.pos[0] + p.vel[0] * .25 - T.x[i], dz = p.pos[2] + p.vel[2] * .25 - T.z[i]; if (dx * tx + dz * tz > 2) { target = p; pref = clamp(dx * -tz + dz * tx, -half + u.lane + 1.2, half - 1.2); } else if (u.dist > 12 && u.age > 4) { u.role = 'perseguir'; u.mode = ''; } }
    } else v = Math.min(v, u.role === 'ronda' || u.role === 'sair' ? 12.5 : this.state === 'esfriamento' ? 19 : 95); if (!onWake && i >= T.n - 3) v = Math.min(v, u.role === 'perseguir' ? 9 : 6);
    const O = this.obs.clear(); this._scan(O, this.cars, u, target, T, i, 1); this._scan(O, this.units, u, target, T, i, .6); this._scan(O, this.others, u, target, T, i, 1);
    const q = this._po, side = onWake ? 0 : u.lane; q.lat = lat; q.v = sp; q.pref = pref; q.lo = Math.min(pref, 0, -half + 1.1 + side); q.hi = Math.max(pref, 0, half - 1.1 - side); q.hl = S.length / 2; q.hw = S.width / 2; q.margin = .5; q.last = u.lastLat; q.reach = clamp(sp * .16, 1, 4.2); q.horizon = 2.4; q.brake = bk; planLateral(O, q, this._plan); u.lastLat = this._plan.lat; v = Math.min(v, this._plan.vMax, p.spec.vTop * L.top);
    u.lat = damp(u.lat, this._plan.lat, 4.5, dt); steerPath(u, T.k[Math.min(T.n - 1, i + Math.round(sp * .16 / Math.max(2, T.ds[i])))], u.lat - lat, psi, onWake ? 2.1 : 1.7, dt, this.wet); pedals(u, v, 0, dt); if (u.tame < 1) c.throttle = Math.min(c.throttle, u.tame + .25 * clamp(1 - sp / 12, 0, 1)); u.stuckT = Math.abs(u.speed) < 1 && v > 5 ? u.stuckT + dt : 0;
  }
  /** Projeta os outros veículos na polilinha como obstáculos. */
  _scan(O, list, u, skip, T, i, w) {
    const tx = T.tx[i], tz = T.tz[i]; for (const o of list) {
      if (o === u || o === skip) continue; const dx = o.pos[0] - u.pos[0], dz = o.pos[2] - u.pos[2], ds = dx * tx + dz * tz; if (ds < -7 || dx * dx + dz * dz > 6400 || Math.abs(o.pos[1] - u.pos[1]) > 3) continue; let j = i, a = 0; while (j < T.n - 1 && a < ds) a += T.ds[j++];
      const cr = Math.abs(Math.sin(o.yaw - u.yaw)), l = o.spec.length, b = o.spec.width; O.add(ds, (o.pos[0] - T.x[j]) * -T.tz[j] + (o.pos[2] - T.z[j]) * T.tx[j], o.vel[0] * tx + o.vel[2] * tz, o.vel[0] * -tz + o.vel[2] * tx, lerp(l, b, cr) / 2, lerp(b, l, cr) / 2, w, o);
    }
  }
}
const ORDER2 = [1, 2, 0], ORDER3 = [1, 2, 3, 0];
