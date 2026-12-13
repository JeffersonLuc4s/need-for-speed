// Sessão: motor comum de todos os modos. Monta rota, carros, tráfego e polícia, roda a física em subpassos e preenche o objeto do HUD.
// As regras de cada modo ficam em classes próprias (rules.js → race.js, duelo.js, fuga.js, livre.js…). Puro JS: roda no Node sem DOM.
import { clamp } from '../core/math.js';
import { RNG } from '../core/rng.js';
import { buildRoute } from '../world/route.js';
import { WORLD } from '../world/mapdata.js';
import { SURFACE } from '../world/world.js';
import { ENVIRONMENTS } from '../gfx/environments.js';
import { defaultCustom, CAR_BY_ID } from '../cars/catalog.js';
import { Vehicle, resolveVehicleCollisions } from '../physics/vehicle.js';
import { RacerAI } from '../ai/racer.js';
import { Traffic } from '../ai/traffic.js';
import { PoliceManager } from '../ai/police.js';
import { ROUTES } from '../career/routes.js';
import { DIFFICULTY, upgradesFor, rivalCustom } from './tuning.js';
import { Bonus } from './bonus.js';
import { Circuito, Sprint } from './race.js';
import { Eliminacao } from './eliminacao.js';
import { makeDuelo } from './duelo.js';
import { Arrancada } from './arrancada.js';
import { Drift } from './drift.js';
import { Radar } from './radar.js';
import { ContraRelogio, Pedagio } from './relogio.js';
import { Fuga } from './fuga.js';
import { Livre } from './livre.js';

const RULES = { circuito: Circuito, sprint: Sprint, eliminacao: Eliminacao, arrancada: Arrancada, drift: Drift, radar: Radar, contrarrelogio: ContraRelogio, pedagio: Pedagio, fuga: Fuga, livre: Livre }; RULES.duelo = makeDuelo(m => RULES[m] || Sprint);
const NO_INPUT = { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, shiftUp: false, shiftDown: false };
const HZ = 120, MAX_DT = .1, MAX_RIVALS = 11, GHOST_T = 1.6;
const RIVAL_COLORS = ['#ffb020', '#39d5ff', '#58e07a', '#ff7ad1', '#c9a0ff', '#f2ede2', '#ff8a3d', '#9be15d', '#6ea8ff', '#ffd76a', '#e0617a'];

/** Alças que chegam rente deixam a barreira atravessada na pista da prova: recua cada uma pelo próprio braço até sair da faixa. */
function clearLane(R) {
  for (const b of R.barriers) {
    const e = R.net.edges[b.edge], d = e.a === b.node ? 1 : -1, hint = R.nodes.find(n => n.node === b.node)?.s; let i = 0, bd = Infinity; for (let k = 0; k < e.n; k++) { const q = (e.x[k] - b.x) ** 2 + (e.z[k] - b.z) ** 2; if (q < bd) { bd = q; i = k; } }
    const inside = (x, z) => { const p = R.project(x, z, hint, 90, 90); return Math.abs(p.lateral) < R.half[p.i] + .6 && p.dist < R.half[p.i] + 4; };
    for (let n = 0; n < 24 && i > 1 && i < e.n - 2; n++, i += d) {
      const x = e.x[i], z = e.z[i], nx = -e.tx[i] * d, nz = -e.tz[i] * d, px = -nz * b.half, pz = nx * b.half; if (inside(x - px, z - pz) || inside(x + px, z + pz) || inside(x, z)) continue; b.x = x; b.y = e.y[i]; b.z = z; b.nx = nx; b.nz = nz; break;
    }
  }
}

/** Monta uma partida. opts: seção 10 de docs/ARQUITETURA.md (+ routes, markers, trafficMax; autopilot aceita true ou { skill, aggression }). */
export function createSession(opts) { return new Session(opts); }

export class Session {
  constructor(opts) {
    const ev = this.event = opts.event, P = opts.player || {}; this.opts = opts; this.world = opts.world; this.mode = RULES[ev.mode] ? ev.mode : 'circuito'; this.difficulty = DIFFICULTY[opts.difficulty] || DIFFICULTY.normal;
    this.rng = new RNG(`${ev.id}:${opts.seed ?? 1}`); this.env = ENVIRONMENTS[ev.env] ? ev.env : 'noite'; this.weather = { wet: ENVIRONMENTS[this.env].wet }; this.stats = opts.profileStats || {};
    this.autopilot = opts.autopilot ? { skill: .72, aggression: .5, ...(typeof opts.autopilot === 'object' ? opts.autopilot : {}) } : null;
    this.state = 'intro'; this.stateT = 0; this.time = 0; this.raceT = 0; this.clock = 0; this.result = null; this.disposed = false; this.route = null; this.barriers = null;
    this.vehicles = []; this.racers = []; this._all = []; this._col = []; this._ev = []; this._evOut = []; this._reset = false; this.resets = 0; this.manual = false;
    this._ctx = { world: this.world, vehicles: this.vehicles, player: null, time: 0, laps: 1, rubber: this.difficulty.rubber, env: this.weather, traffic: null, police: null }; this._pctx = { time: 0, traffic: null, vehicles: this.vehicles, env: this.weather };
    this._addRacer(new Vehicle(CAR_BY_ID[P.carId] ? P.carId : 'pardal', P.upgrades, { isPlayer: true, name: P.name || 'Você' }), { name: P.name || 'Você', custom: P.custom || defaultCustom(P.carId), isPlayer: true, skill: this.autopilot?.skill ?? .7, aggression: this.autopilot?.aggression ?? .5 }); this.player = this.racers[0];
    if (!RULES[this.mode].ghosts) for (const o of (ev.opponents || []).slice(0, MAX_RIVALS)) this.addRival(o);
    this._initHud(); this.bonus = new Bonus(this); this.rules = new RULES[this.mode](this, ev); this.traffic = null; this.police = null; this.rules.enter();
    if (ev.traffic > 0 && !this.rules.noTraffic) this.traffic = new Traffic(this.world, { density: clamp(ev.traffic, 0, 1), rng: this.rng.fork('trafego'), max: opts.trafficMax ?? 24, route: this.route || undefined });
    if (ev.police > 0 || this.rules.needsPolice) this.police = new PoliceManager(this.world, { rng: this.rng.fork('policia'), ...this.rules.policeOpts });
    this.setState(this.rules.startState); this.rules.ready?.();
  }
  _addRacer(vehicle, o) { const r = { vehicle, ai: null, name: o.name, carId: vehicle.carId, custom: o.custom, skill: o.skill, aggression: o.aggression, isPlayer: !!o.isPlayer, pos: this.racers.length + 1, lap: 1, total: 0, finished: false, time: 0, dnf: false, out: false, lapTimes: [], best: 0, top: 0, score: 0, ghostT: 0, waterT: 0, prog: null, color: RIVAL_COLORS[(this.racers.length + 10) % 11] }; vehicle._tick = this.racers.length; /* fase de amostragem da física independe de quantos carros já existiram: mesma semente, mesma corrida */ this.racers.push(r); this.vehicles.push(vehicle); return r; }
  addRival(o) { const carId = CAR_BY_ID[o.carId] ? o.carId : 'pardal', v = new Vehicle(carId, o.upgrades || upgradesFor(o.upg || 0), { name: o.name }); return this._addRacer(v, { name: o.name, custom: o.custom || rivalCustom(carId, o.name, o.upg || 0), skill: clamp((o.skill ?? .6) + this.difficulty.skill, .05, 1), aggression: o.aggression ?? .5 }); }

  // ---------- rota e grid ----------
  loadRoute(ev, cars = 1) {
    this.unloadRoute(); const def = typeof ev.route === 'string' ? (this.opts.routes || ROUTES)[ev.route] || ROUTES[ev.route] : ev.route; if (!def) throw new Error('rota inexistente: ' + ev.route);
    const r = this.route = buildRoute(this.world.network, def.waypoints, { closed: def.closed, avoid: def.avoid, reverse: !!def.reverse !== !!ev.reverse });
    if (!r.closed) { // folga antes da largada para o grid e depois da chegada para frear; o nó final fica aberto
      r.startS = Math.max(r.startS, Math.min(r.length * .2, 12 + cars * 6)); r.finishS = r.length - clamp(r.length * .07, 40, 190); const last = r.steps[r.steps.length - 1], end = last.dir > 0 ? last.edge.b : last.edge.a; r.barriers = r.barriers.filter(b => b.node !== end);
    }
    clearLane(r); this.barriers = this.world.setBarriers(r); return r;
  }
  unloadRoute() { if (this.barriers) { this.world.clearBarriers(this.barriers); this.barriers = null; } this.route = null; }
  /** Vaga k de n no grid: duas colunas alternadas, espaçamento que cabe na reta de largada. → { x, y, z, yaw, s } */
  gridSlot(k, n) {
    const R = this.route, gap = R.closed ? 6.5 : Math.min(6.5, (R.startS - 9) / Math.max(1, n - 1)), p = R.at(R.closed ? R.startS - 6 - k * gap : Math.max(3, R.startS - 6 - k * gap)), lat = (k & 1 ? 1 : -1) * Math.min(2.8, p.half * .4);
    return { x: p.x - p.tz * lat, y: p.y, z: p.z + p.tx * lat, yaw: Math.atan2(-p.tx, -p.tz), s: p.s };
  }
  placeRacer(r, x, z, yRef, yaw, speed = 0) {
    const v = r.vehicle, g = this.world.groundAt(x, z, yRef + 1); v.placeAt(x, g.y, z, yaw, speed); v.damage = r.keepDamage ? v.damage : 0; v.nitro = 1; v.tireBlown = false; v.frozen = speed === 0 && this.state !== 'correndo'; r.ghostT = 0; r.waterT = 0; r.ai = null;
    if (this.route && (!r.isPlayer || this.autopilot)) r.ai = this.pilot(r);
  }
  pilot(r, route = this.route) { return new RacerAI(r.vehicle, route, { skill: r.skill, aggression: r.aggression, rng: this.rng.fork('ia:' + r.name + r.vehicle.carId), name: r.name, world: this.world, wet: this.weather.wet }); }
  distToPlayer(v) { const p = this.vehicles[0].pos; return Math.hypot(v.pos[0] - p[0], v.pos[2] - p[2]); }

  // ---------- estado ----------
  setState(st) { this.state = st; this.stateT = 0; }
  emit(type, data) { this._ev.push(data ? { type, ...data } : { type }); }
  say(text, kind = 'info') { this.emit('message', { text, kind }); }
  drain() { const a = this._ev; this._ev = this._evOut; this._ev.length = 0; this._evOut = a; return a; }
  skipIntro() { if (this.state === 'intro') this.setState('contagem'); }
  resetPlayer() { if (this.state === 'correndo') this._reset = true; }
  /** Modo livre: aceita o convite (prompt) na tela. → true se havia um. */
  accept() { return !!this.rules.accept?.(); }
  setGps(x, z, label) { this.rules.setGps?.(x, z, label); }
  _go() { this.setState('correndo'); this.raceT = this.time = 0; for (const r of this.racers) if (!r.out) r.vehicle.frozen = false; this.emit('go'); this.rules.go(); }
  /** Fim da prova para o jogador: congela o relógio dele e monta o resultado; os outros seguem correndo. */
  finish(d) {
    if (this.result) return; const me = this.player, P = this.police, st = P ? { ...P.stats, heat: P.peak || P.heat, busted: P.state === 'pego', escaped: P.state === 'escapou' } : null;
    this.result = { eventId: this.event.id, mode: this.mode, win: !!d.win, pos: d.pos ?? me.pos, total: this.racers.length, time: this.raceT, bestLap: 0, lapTimes: [], topSpeed: Math.round(me.top), score: 0, radarSum: 0, pursuit: st, dnf: !!d.dnf, medal: d.medal ?? (d.win ? 3 : 0), standings: [], style: this.bonus.style, dist: me.total || 0, damage: me.vehicle.damage };
    this.rules.result(this.result); Object.assign(this.result, d.extra); if (this.state !== 'pego') this.setState('terminado'); this._hadAuto = !!me.ai; if (!me.ai && this.route) me.ai = this.pilot(me);
  }

  /** Recoloca um competidor na pista, em vaga livre. */
  reposition(r) {
    const p = this.rules.resetPoint(r), v = r.vehicle; if (!p) { v.resetOnRoad(this.world); } else {
      let x = p.x, z = p.z; if (p.rx !== undefined) for (const k of [0, 3, -3, 5.5, -5.5]) { x = p.x + p.rx * k; z = p.z + p.rz * k; if (this._free(x, z, v)) break; }
      const g = this.world.groundAt(x, z, p.y + 1); v.placeAt(x, g.y, z, p.yaw, p.speed); v.tireBlown = false; v.events.push({ type: 'reset' });
    }
    r.ghostT = GHOST_T; r.waterT = 0; this.resets++; if (r.ai) { if (this.route) r.ai = this.pilot(r); } this.rules.afterReset(r);
  }
  _free(x, z, me) { for (const o of this._all) if (o !== me && (o.pos[0] - x) ** 2 + (o.pos[2] - z) ** 2 < 25) return false; return true; }

  // ---------- quadro ----------
  update(dt, controls = NO_INPUT) {
    if (this.disposed || !(dt > 0)) return; dt = Math.min(dt, MAX_DT); const me = this.player, P = this.police; this._gather(); for (const v of this._all) v.events.length = 0;
    this.clock += dt; this.stateT += dt; if (this.state === 'intro' && this.stateT >= this.rules.introTime) this.skipIntro(); else if (this.state === 'contagem' && this.rules.prestart(dt)) this._go();
    const run = this.state !== 'intro' && this.state !== 'contagem'; if (run) { this.raceT += dt; if (this.state === 'correndo') this.time = this.raceT; }
    if (P && run) this._raceHeat();
    if (this._reset) { this._reset = false; this.reposition(me); }
    this._drive(me, controls); this._think(dt, run); this.rules.control(dt); this._simulate(dt); if (run) this._guard(dt);
    this.rules.update(dt); if (this.state === 'correndo') this.bonus.update(dt); if (P) this._law(dt);
  }
  _drive(me, c) { // com a prova encerrada, quem dirige é o piloto automático
    if (me.ai) return; const o = me.vehicle.controls; if (this.state === 'terminado' || this.state === 'pego') { o.steer = 0; o.throttle = 0; o.nitro = false; o.brake = me.vehicle.speed > 1 ? .7 : 0; o.handbrake = true; return; }
    o.steer = c.steer || 0; o.throttle = c.throttle || 0; o.brake = c.brake || 0; o.handbrake = !!c.handbrake; o.nitro = !!c.nitro; o.shiftUp = !!c.shiftUp; o.shiftDown = !!c.shiftDown;
  }
  _think(dt, run) {
    const x = this._ctx, me = this.player, T = this.traffic, P = this.police; x.player = me.vehicle; x.time = this.clock; x.laps = this.rules.laps_ || 1; x.traffic = T; x.police = P;
    for (const r of this.racers) if (r.ai && !r.out) { r.ai.update(dt, x); if (r.finished) this._coast(r); }
    if (T) { T.update(dt, me.vehicle.pos, P ? this._dyn : this.vehicles, this.clock); } if (P && run) { const q = this._pctx; q.time = this.clock; q.traffic = T; const at = me.vehicle.pos; if (P.foreN && !this.world.network.nearest(at[0], at[2], at[1] + 1, 60)) P.foreN = 0; /* longe de toda via, a previsão de rota da polícia não vale mais */ P.update(dt, me.vehicle, q); }
  }
  /** Depois da chegada em rota aberta: freia seguindo a via, mesmo além do fim da rota. */
  _coast(r) {
    const v = r.vehicle, c = v.controls, R = this.route; c.nitro = false; if (!R || R.closed) return; c.throttle = 0; c.handbrake = false; c.brake = v.speed > 3 ? .75 : 0; if (v.speed <= 3) { c.handbrake = true; c.steer = 0; return; }
    const n = this.world.network.nearest(v.pos[0] - Math.sin(v.yaw) * 14, v.pos[2] - Math.cos(v.yaw) * 14, v.pos[1] + 2, 40); if (!n) return; const d = -Math.sin(v.yaw) * n.tx - Math.cos(v.yaw) * n.tz >= 0 ? 1 : -1, lat = Math.min(n.edge.half - 2, 4) * d, dx = n.x - n.tz * lat - v.pos[0], dz = n.z + n.tx * lat - v.pos[2], l = Math.hypot(dx, dz) || 1, side = (dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)) / l; c.steer = v.steerFor(2 * side / l, this.weather.wet);
  }
  _gather() {
    const a = this._all, c = this._col, d = this._dyn ||= []; a.length = c.length = d.length = 0; for (const r of this.racers) { if (r.hidden) continue; a.push(r.vehicle); d.push(r.vehicle); if (r.ghostT <= 0) c.push(r.vehicle); }
    if (this.police) for (const u of this.police.units) { a.push(u); c.push(u); d.push(u); } if (this.traffic) for (const u of this.traffic.vehicles) { a.push(u); c.push(u); } return a;
  }
  _simulate(dt) {
    const a = this._gather(), n = Math.max(1, Math.ceil(dt * HZ - 1e-6)), h = dt / n, W = this.world, E = this.weather;
    for (let k = 0; k < n; k++) { for (let i = 0; i < a.length; i++) a[i].step(h, W, E); resolveVehicleCollisions(this._col, h); }
  }
  /** Água, fora do mapa e estado numérico inválido: volta à pista. */
  _guard(dt) {
    for (const r of this.racers) {
      if (r.hidden) continue; const v = r.vehicle, p = v.pos; if (r.ghostT > 0) { r.ghostT -= dt; if (r.ghostT <= 0 && !this._free(p[0], p[2], v)) r.ghostT = .1; }
      if (!Number.isFinite(p[0] + p[1] + p[2] + v.yaw + v.vel[0] + v.vel[2])) { this.nan = (this.nan || 0) + 1; p[0] = r.safeX || 0; p[1] = r.safeY || 10; p[2] = r.safeZ || 0; v.placeAt(p[0], p[1], p[2], 0); this.reposition(r); continue; }
      if (v.onGround && this.stateT % .5 < dt) { r.safeX = p[0]; r.safeY = p[1]; r.safeZ = p[2]; }
      const bad = v.surface === SURFACE.WATER && v.onGround || p[1] < WORLD.seaLevel - 1.5 || p[0] < WORLD.minX || p[0] > WORLD.maxX || p[2] < WORLD.minZ || p[2] > WORLD.maxZ; r.waterT = bad ? r.waterT + dt : 0; if (r.waterT > 1) { if (r.isPlayer) this.say('De volta à pista', 'warn'); this.reposition(r); }
    }
  }
  /** Corrida com `police` > 0: a polícia entra depois de a prova engrenar. */
  _raceHeat() { const n = this.event.police, me = this.player; if (this.rules.needsPolice || !(n > 0) || this._called || this.state !== 'correndo' || !(me.total > 600)) return; this._called = true; this.police.start(clamp(n + this.difficulty.heat, 1, 5)); }
  _law(dt) {
    const P = this.police, me = this.player, v = me.vehicle, hot = P.state === 'perseguicao' || P.state === 'esfriamento'; 
    if (hot) P.peak = this._hot ? Math.max(P.peak || 0, P.heat) : P.heat; this._hot = hot;
    if (this.state === 'correndo') for (const e of v.events) if (e.type === 'hit' && e.other?.kind === 'traffic' && e.impulse > 4 && this.clock - (this._hitAt ?? -9) > 2) { let seen = hot; for (const u of P.units) if (this.distToPlayer(u) < 130) seen = true; if (seen || this.rng.chance(.35)) { this._hitAt = this.clock; P.infraction('batida_trafego', e.impulse); } }
    for (const e of P.drain()) {
      if (e.type === 'radio') this.emit('radio', { text: e.text, from: e.from, unit: e.unit }); else if (e.type === 'busted') { this.emit('busted', { pursuit: { ...P.stats } }); if (this.state === 'correndo') { this.setState('pego'); this.rules.busted(); } } else if (e.type === 'evaded') { this.emit('evaded', { pursuit: { ...P.stats } }); this.rules.evaded?.(); }
      else if (e.type === 'disabled') this.say('Viatura fora de combate', 'ok'); else if (e.type === 'roadblock_passed') this.say('Bloqueio furado', 'ok'); else if (e.type === 'heat') this.say(`Nível de procura ${e.level}`, 'warn'); else if (e.type === 'spike_hit') this.say('Pneus furados', 'warn');
    }
  }
  allVehicles() { return this._gather(); }

  // ---------- HUD ----------
  _initHud() {
    this._mk = Array.from({ length: 160 }, () => ({ x: 0, z: 0, yaw: 0, kind: '', color: null, label: '' })); this._mn = 0; this._st = Array.from({ length: 12 }, () => ({ name: '', pos: 0, gap: 0, isPlayer: false, finished: false, out: false, score: 0 })); this._pol = { state: '', heat: 0, evade: 0, busted: 0, units: 0, bounty: 0, time: 0, nearest: null };
    this._hud = { mode: this.mode, state: '', env: this.env, time: 0, countdown: null, speed: 0, gear: 1, rpm: 0, idle: 0, redline: 0, limiter: 0, nitro: 0, nitroActive: false, boost: 0, damage: 0, manual: false, pos: 1, total: 1, lap: 1, laps: 1, lapTime: 0, bestLap: null, lastLap: null, progress: 0, wrongWay: false, offRoute: false, standings: [], goal: null, drift: null, drag: null, radar: null, police: null, map: { x: 0, z: 0, yaw: 0, route: null, checkpoint: null, markers: [] }, prompt: null };
  }
  marker(x, z, yaw, kind, color, label) { if (this._mn >= this._mk.length) return; const m = this._mk[this._mn++]; m.x = x; m.z = z; m.yaw = yaw; m.kind = kind; m.color = color; m.label = label; this._hud.map.markers.push(m); }
  standing(name, pos, gap, isPlayer, finished, out, score = 0) { const S = this._hud.standings, o = this._st[S.length]; if (!o) return; o.name = name; o.pos = pos; o.gap = gap; o.isPlayer = isPlayer; o.finished = finished; o.out = out; o.score = score; S.push(o); }
  hud() {
    const h = this._hud, v = this.vehicles[0], S = v.spec, P = this.police, m = h.map; h.state = this.state; h.time = this.player.finished && this.player.time ? this.player.time : this.time; h.countdown = this.state === 'contagem' ? this.rules.countdown() : this.state === 'correndo' && this.stateT < 1 ? 0 : null;
    h.speed = Math.abs(v.speed) * 3.6; h.gear = v.gear; h.rpm = v.rpm; h.idle = S.idle; h.redline = S.redline; h.limiter = S.limiter; h.nitro = v.nitro; h.nitroActive = v.nitroActive; h.boost = v.boost; h.damage = v.damage; h.manual = !v.autoGear;
    h.standings.length = 0; m.markers.length = 0; this._mn = 0; m.x = v.pos[0]; m.z = v.pos[2]; m.yaw = v.yaw; m.route = this.route; m.checkpoint = null; h.prompt = null; h.goal = this.rules.hasGoal ? this.rules.goal : null;
    for (const r of this.racers) if (!r.isPlayer && !r.hidden) this.marker(r.vehicle.pos[0], r.vehicle.pos[2], r.vehicle.yaw, 'rival', r.color, r.name);
    if (P) {
      const hot = P.state !== 'calmo'; let near = null; for (const u of P.units) { if (u.out) continue; const d = this.distToPlayer(u); if (near === null || d < near) near = d; if (hot || d < 260) this.marker(u.pos[0], u.pos[2], u.yaw, 'policia', null, ''); } for (const b of P.roadblocks) if (!b.passed) this.marker(b.x, b.z, 0, 'bloqueio', null, 'Bloqueio');
      if (hot) { const q = h.police = this._pol; q.state = P.state; q.heat = P.heat; q.evade = P.evade; q.busted = P.busted; q.units = P.units.length; q.bounty = Math.round(P.stats.bounty); q.time = P.stats.time; q.nearest = near; } else h.police = null;
    }
    this.rules.hud(h); return h;
  }
  dispose() { if (this.disposed) return; this.disposed = true; this.rules.exit(); this.unloadRoute(); this.traffic?.clear(); this.police?.reset(); this._all.length = this._col.length = 0; }
}
