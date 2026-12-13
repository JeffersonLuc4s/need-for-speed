// Veículo: estado + integração a 120 Hz. Puro JS.
// Plano: corpo rígido 3 GDL (frente, lado, guinada) com dois eixos de pneus de escorregamento combinado, motor/embreagem/rodas implícitos.
// Vertical: carroceria sobre mola (sai do chão em lombadas, assenta com batente); rolagem e mergulho são molas sobre o plano das rodas: nunca capota.
import { clamp, clamp01, lerp, damp, approach, smoothstep, wrapAngle, DEG } from '../core/math.js';
import { SURFACE_PROPS } from '../world/world.js';
import { makeSpec, perfOf, torqueAt, G, GZ } from './spec.js';
import { moveAndCollide, resolvePairs } from './collide.js';

const RPM = Math.PI / 30, NO_ENV = { wet: 0 }, MAX_EVENTS = 64;
const KAPPA = .11;        // escorregamento longitudinal de pico
const BUMP = .105;        // curso até o batente (m)

/** Aplica preparação ao carro do catálogo → especificação final de física. upgrades: {motor:0..4, ...} */
export function buildSpec(carId, upgrades) { return makeSpec(carId, upgrades); }
/** Índice de desempenho 100..999 exibido na interface e usado no pareamento de rivais. */
export function perfIndex(spec) { return perfOf(spec); }

/** Curva do pneu: s = escorregamento normalizado pelo pico; slide = aderência restante quando solto. */
const tire = (s, slide) => s < 1 ? s * (1.5 - .5 * s * s) : slide + (1 - slide) / (1 + (s - 1) * (s - 1) * .9);

let NEXT = 1;
export class Vehicle {
  constructor(carId, upgrades, opts = {}) {
    this.id = NEXT++; this.carId = carId; this.spec = buildSpec(carId, upgrades); this.name = opts.name || ''; this.kind = opts.kind || 'racer'; // racer|traffic|police
    this.isPlayer = !!opts.isPlayer;
    this.pos = [0, 0, 0];          // ponto no chão sob o centro do carro (no ar: a altura da carroceria em repouso)
    this.vel = [0, 0, 0]; this.yaw = 0; this.yawRate = 0; this.pitch = 0; this.roll = 0; this.normal = [0, 1, 0]; // normal do plano das rodas
    this.controls = { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, shiftUp: false, shiftDown: false }; // steer + = direita
    this.autoGear = true; this.gear = 1; this.rpm = 900; this.shiftT = 0;        // gear -1 ré, 0 neutro
    this.speed = 0;               // m/s com sinal, ao longo da frente
    this.lateralSpeed = 0; this.slipAngle = 0; this.drifting = false;
    this.nitro = 1; this.nitroActive = false; this.boost = 0; // boost: pressão do turbo 0..1
    this.onGround = true; this.airTime = 0; this.surface = 0; this.edge = -1;
    this.wheels = [0, 1, 2, 3].map(i => ({ front: i < 2, side: i & 1 ? 1 : -1, steer: 0, spin: 0, spinRate: 0, susp: 0, slip: 0, contact: true, surface: 0, x: 0, y: 0, z: 0 })); // FL, FR, RL, RR; susp: compressão (m, + = comprimida); x,y,z: ponto de contato
    this.damage = 0; this.events = []; // { type:'hit'|'land'|'shift'|'backfire'|'blowoff'|'prop'|'reset', ... } — consumidor esvazia a cada quadro
    this.frozen = false; this.tireBlown = false; this.assist = { steer: .6, abs: true, tc: true, ...opts.assist };
    // extras de leitura (câmera, áudio, HUD)
    this.ax = 0; this.ay = 0;     // aceleração no referencial do carro (m/s²; frente, direita), suavizada
    this.load = 1;                // peso aparente sobre as rodas (1 = parado)
    this.rumble = 0;              // 0..1: vibração do piso
    this.limiterCut = false;      // corte de giro ativo neste instante
    this.engineLoad = 0;          // -1 freio-motor … 1 plena carga
    this.wheelSpin = 0;           // 0..1 patinagem das rodas motrizes
    this.scraping = 0;            // 0..1 encostado em parede (decai)
    this._g = [0, 1, 2, 3].map(() => ({ y: 0, nx: 0, ny: 1, nz: 0, surface: 0, edge: -1, lateral: 0, x: 0, z: 0 }));
    this._tick = this.id; this._wake();
  }
  get speedKmh() { return Math.abs(this.speed) * 3.6; }
  get forward() { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }

  _wake() {
    this._fresh = true; this._h = this._y = this.pos[1]; this._rack = 0; this._delta = 0; this._sF = this._sR = this.speed; this._cut = 0; this._bfT = 0; this._revT = 0; this._overT = 0; this._engage = 1; this._locked = false; this._nitroF = 0; this._tc = 1; this._drift = 0; this._latF = this._latR = 0; this._pathR = 0;
    this._ph = this._phV = this._ro = this._roV = 0; this._gp = this._gr = 0; this._climb = 0; this._scrapeT = 0; this._stillT = 0; this._bumpT = 0; this._shD = this._shU = false; this._bfN = 0;
  }
  placeAt(x, y, z, yaw, speed = 0) {
    this.pos[0] = x; this.pos[1] = y; this.pos[2] = z; this.yaw = yaw; this.vel[0] = -Math.sin(yaw) * speed; this.vel[1] = 0; this.vel[2] = -Math.cos(yaw) * speed; this.speed = speed;
    this.yawRate = this.lateralSpeed = this.slipAngle = this.pitch = this.roll = this.ax = this.ay = this.boost = 0; this.load = 1; this.drifting = false; this.nitroActive = false; this.onGround = true; this.airTime = 0; this.shiftT = 0; this.normal[0] = this.normal[2] = 0; this.normal[1] = 1;
    const S = this.spec; this.gear = 1; while (this.gear < S.ratios.length && speed / S.wheelR * S.ratios[this.gear - 1] / RPM > S.redline * .8) this.gear++;
    this.rpm = clamp(speed / S.wheelR * S.ratios[this.gear - 1] / RPM, S.idle, S.redline); this._wake(); this._sF = this._sR = speed;
    for (const w of this.wheels) { w.susp = w.slip = w.steer = 0; w.y = y; w.contact = true; }
  }
  /** Volta para a pista mais próxima, parado e alinhado à via (sentido mais próximo do atual). */
  resetOnRoad(world) {
    const r = world.network.nearest(this.pos[0], this.pos[2], this.pos[1] + 3, 400) || world.network.nearest(this.pos[0], this.pos[2], Infinity, 2000); if (!r) return;
    const dir = -Math.sin(this.yaw) * r.tx - Math.cos(this.yaw) * r.tz >= 0 ? 1 : -1, lat = Math.min(3, r.edge.half * .35) * dir;
    this.placeAt(r.x - r.tz * lat, r.y, r.z + r.tx * lat, Math.atan2(-r.tx * dir, -r.tz * dir)); this.emit({ type: 'reset' });
  }
  emit(e) { if (this.events.length < MAX_EVENTS) this.events.push(e); }

  /** Aceleração lateral sustentável agora (m/s²). surfGrip: SURFACE_PROPS[..].grip. */
  latLimit(speed = Math.abs(this.speed), wet = 0, surfGrip = 1) {
    const S = this.spec; return (S.muLat * surfGrip * (1 - .18 * wet * (1 - .7 * S.temper.loose)) * (1 + .2 * (1 - smoothstep(14, 42, speed)))) * (G + S.downK * speed * speed / S.mass) * .95;
  }
  /** Comando de direção (-1..1, + = direita) que produz a curvatura pedida (1/m, + = direita) à velocidade atual. Para pilotos automáticos. */
  steerFor(curv, wet = 0) {
    const S = this.spec, v = Math.abs(this.speed), dyn = smoothstep(4, 10, v), geo = Math.atan(curv * S.wheelbase) / (S.steer * DEG), q = clamp(curv * v * v / this.latLimit(v, wet), -1, 1);
    return clamp(lerp(geo, 2 * Math.sin(Math.asin(q) / 3), dyn), -1, 1);
  }

  /** Um passo fixo (dt = 1/120). world: groundAt/colliders. env: { wet:0..1 } */
  step(dt, world, env = NO_ENV) {
    const S = this.spec, T = S.temper, c = this.controls, W = this.wheels;
    this._probe(dt, world); this._heave(dt);
    const wet = env.wet || 0, yaw = this.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (this.frozen) { this.vel[0] = this.vel[2] = 0; this.yawRate = 0; this.speed = this.lateralSpeed = this.slipAngle = 0; this.drifting = false; this.nitroActive = false; this._engine(dt, clamp01(c.throttle), 0, 0, 0, 0); this._posture(dt, 0, 0); return; }

    let u = this.vel[0] * fx + this.vel[2] * fz, v = this.vel[2] * fx - this.vel[0] * fz, r = this.yawRate; // frente, direita, guinada (+ esquerda)
    const au = Math.abs(u), V = Math.hypot(u, v), L = S.wheelbase, a = S.cf, b = S.cr, ground = this.onGround;

    // ---- superfície e carga por eixo ----
    const g = this._g, p0 = SURFACE_PROPS[g[0].surface], p1 = SURFACE_PROPS[g[1].surface], p2 = SURFACE_PROPS[g[2].surface], p3 = SURFACE_PROPS[g[3].surface];
    const loose = T.loose, sf = lerp((p0.grip + p1.grip) / 2, 1, loose * .6), sr = lerp((p2.grip + p3.grip) / 2, 1, loose * .6), surfDrag = (p0.drag + p1.drag + p2.drag + p3.drag) / 4 * (1 - loose * .4);
    const wetK = (1 - .18 * wet * (1 - .7 * loose)) * (this.tireBlown ? .62 : 1), agile = 1 + .2 * (1 - smoothstep(14, 42, au));
    const N = S.mass * G * Math.min(this.load, 1.7) + S.downK * V * V, tr = S.mass * clamp(this.ax, -14, 14) * S.cgH / L, Nf = ground ? Math.max(N * S.frontBias - tr, N * .12) : 0, Nr = ground ? Math.max(N * (1 - S.frontBias) + tr, N * .12) : 0;
    const apF = .125 + (1 - sf) * .16, apR = .125 + (1 - sr) * .16;

    // ---- direção ----
    const steer = clamp(c.steer, -1, 1), back = steer * this._rack < 0 || Math.abs(steer) < Math.abs(this._rack), slideR = Math.atan2(v + r * b, Math.max(au, 4));
    this._rack = approach(this._rack, steer, T.rack * lerp(7.5, 3.4, smoothstep(6, 70, au)) * (back ? 1.8 : 1) * dt);
    const lock = S.steer * DEG, assist = this.assist.steer, dyn = u > 0 ? smoothstep(4, 10, au) : 0, keep = lerp(.6, 1, assist);
    let cmd = this._rack * apF; if (this._rack * slideR > 0) cmd *= 1 + Math.min(2, Math.abs(slideR) / apR) * .6 * (1 - keep) + this._drift * .5;
    const want = clamp(lerp(-this._rack * lock, -cmd + Math.atan(L * r / Math.max(au, 6)) - keep * slideR, dyn), -lock, lock);
    this._delta = approach(this._delta, want, 9 * dt); const delta = this._delta, cd = Math.cos(delta), sd = Math.sin(delta);

    // ---- pedais, ré e câmbio ----
    let th = clamp01(c.throttle), br = clamp01(c.brake), hand = !!c.handbrake; const thIn = th;
    if (this.gear > 0) { this._revT = br > .3 && th < .1 && u < .8 && !hand ? this._revT + dt : 0; if (this._revT > .12) { this.gear = -1; this.shiftT = .08; this._revT = 0; } } else if (this.gear < 0 && th > .1 && br < .1 && u > -1) { this.gear = 1; this.shiftT = .08; }
    if (this.gear < 0) { const t = th; th = br; br = t; }
    this._gearbox(dt, au, th);
    const ratio = this.gear > 0 ? S.ratios[this.gear - 1] : this.gear < 0 ? S.revRatio : 0;

    // ---- pneus: escorregamento com as rodas como estão ----
    const vfl = v - r * a, uf = u * cd - vfl * sd, wf = u * sd + vfl * cd, ur = u, wr = v + r * b, df = Math.max(Math.abs(uf), 3), dr = Math.max(Math.abs(ur), 3);
    const drift = this._drift, muF = S.muLat * T.front * sf * wetK * agile, turn = this.gear > 0 ? Math.abs(this._rack) : 0,
      loosen = turn * (T.tail * th * .15 * (1 - smoothstep(17, 36, au)) + T.lift * (1 - th) * .12 * smoothstep(11, 24, au)), muR = S.muLat * T.rear * (1 - loosen) * sr * wetK * agile, // potência e alívio soltam a traseira conforme o carro
      muX = S.muLong / S.muLat / agile;
    const xF = (this._sF - uf) / df / KAPPA, yF = wf / df / apF, xR = (this._sR - ur) / dr / KAPPA, yR = wr / dr / apR, mF = Math.hypot(xF, yF), mR = Math.hypot(xR, yR);
    const cF = mF > 1e-4 ? tire(mF, .9) / mF : 1.5, cR = mR > 1e-4 ? tire(mR, T.slide) / mR : 1.5;
    const KF = ground ? muF * muX * Nf * cF / (df * KAPPA) : 0, KR = ground ? muR * muX * Nr * cR / (dr * KAPPA) : 0;
    const tl = ground ? tr * (.6 - .5 * T.lift) : 0; let fyF = -muF * (Nf + tl) * cF * yF, fyR = -muR * Math.max(Nr - tl, 0) * cR * yR; // a transferência pesa menos no lateral: freia e vira sem rodar

    // ---- freios ----
    const share = clamp(Nf / (Nf + Nr + 1) + .03, .3, .85), B = br * S.brake * S.mass * (ground ? 1 : 0) * Math.min(1, .35 + .65 * Math.min(sf, sr)); let bF = B * share, bR = B * (1 - share) * (1 - .5 * turn);
    if (this.assist.abs) { const res = .62; bF = Math.min(bF, muF * muX * Nf * .95 * Math.sqrt(1 - Math.min(res, this._latF * this._latF))); bR = Math.min(bR, muR * muX * Nr * .9 * Math.sqrt(1 - Math.min(res, this._latR * this._latR))); }
    if (hand) bR += muR * Nr * 2.5 + 800;

    // ---- motor + rodas ----
    const declutch = hand && S.drive !== 'FWD', nitro = this._nitro(dt, u, ground);
    if (S.drive === 'AWD' && !declutch) {
      this._engine(dt, th, ratio, KF * uf + KR * ur, KF + KR, bF + bR, 2); this._sF = this._sR = this._s;
    } else if (S.drive === 'FWD') { this._s = this._sF; this._engine(dt, th, ratio, KF * uf, KF, bF, 1); this._sF = this._s; this._sR = this._free(dt, this._sR, KR * ur, KR, bR); }
    else { this._s = this._sR; this._engine(dt, th, declutch ? 0 : ratio, KR * ur, KR, bR, 1); this._sR = this._s; this._sF = this._free(dt, this._sF, KF * uf, KF, bF); if (declutch && S.drive === 'AWD') this._s = this._sF; }
    const maxF = muF * muX * Nf, maxR = muR * muX * Nr, fxF = clamp(KF * (this._sF - uf), -maxF, maxF), fxR = clamp(KR * (this._sR - ur), -maxR, maxR) * (hand ? .55 : 1);
    this._latF = ground ? Math.min(1, Math.abs(fyF) / (muF * Nf + 1)) : 0; this._latR = ground ? Math.min(1, Math.abs(fyR) / (muR * Nr + 1)) : 0;

    // ---- controle de tração: solta mais a traseira durante a derrapagem ----
    const slipD = S.drive === 'FWD' ? xF : S.drive === 'RWD' ? xR : Math.max(xF, xR), lim = this.assist.tc ? 1.5 + T.tail * .9 + drift * (1.5 + T.tail * 2.2) : 9; this.wheelSpin = damp(this.wheelSpin, ground ? clamp01((Math.abs(slipD) - 1.2) / 4) * clamp01(th * 4) : 0, 14, dt);
    this._tc = damp(this._tc, Math.abs(slipD) > lim && this.gear !== 0 ? clamp(1 - (Math.abs(slipD) - lim) * .5, .25, 1) : 1, 26, dt);

    // ---- forças na carroceria ----
    const nx = this.normal[0], nz = this.normal[2], ny = this.normal[1], slope = ground ? G * ny : 0;
    let aF = (fxF * cd + fyF * sd + fxR + nitro - S.dragK * u * V) / S.mass + slope * (nx * fx + nz * fz);
    let aR = (fyF * cd - fxF * sd + fyR - S.dragK * v * V) / S.mass + slope * (nz * fx - nx * fz);
    if (ground && V > .05) { const q = (G * .014 + surfDrag * Math.min(2, V / 20) + (this.tireBlown ? 1.1 : 0)) * Math.min(1, V) / V; aF -= u * q; aR -= v * q; }
    let yawAcc = (-(fyF * cd - fxF * sd) * a + fyR * b) / S.inertia;

    // ---- assistência de derrapagem e amortecimento de guinada ----
    const path = V > 4 ? -(aR * u - aF * v) / (V * V) : r; this._pathR = damp(this._pathR, path, 30, dt);
    const beta = u > 2 ? Math.atan2(v, u) : 0, slid = Math.abs(slideR) / apR, hot = ground && u > 6 && (slid > 1.5 || (hand && slid > .5));
    this._drift = drift + ((hot ? 1 : slid < 1.05 || u < 5 ? 0 : drift) - drift) * (1 - Math.exp(-(hot ? 11 : 6) * dt));
    if (ground && u > 3) {
      const D = this._drift, side = beta < 0 ? -1 : 1, into = -this._rack * side, calm = lerp(2.2, 7.5, smoothstep(8, 60, au)) * (1 - .72 * D) * (hand ? .35 : 1);
      yawAcc -= calm * (r - this._pathR);
      if (D > .02) {
        const top = T.angle * DEG, power = S.drive === 'FWD' ? 1 - .75 * thIn : thIn, hold = clamp(power * (.24 + .52 * into) + .24 * Math.max(0, into) + (hand ? .25 : 0), 0, 1) * top, err = side * hold - beta, over = Math.abs(beta) > top ? (Math.abs(beta) - top) * 26 : 0;
        yawAcc += D * lerp(.35, 1, assist) * (clamp(err * 13, -5.5, 5.5) - (r - this._pathR) * 3.6) - side * over * lerp(.4, 1, assist);
        if (thIn > .2 && S.drive !== 'FWD') { const push = D * thIn * Math.min(1, V / 12) * Math.min(Math.abs(Math.sin(beta)), .6) * 4.6 / Math.max(V, 1); aF += u * push; aR += v * push; } // repõe parte do que o ângulo rouba
      }
    }
    if (this.tireBlown && ground) yawAcc += Math.sin(this._tick * .05) * .5 * Math.min(1, V / 20);

    // ---- integração no plano ----
    if (!ground) { r = damp(r, 0, 1.6, dt); if (u > 6) r += clamp(-beta, -.5, .5) * 1.6 * dt; }
    r = clamp(r + yawAcc * dt, -5, 5); u += aF * dt; v += aR * dt;
    if (ground) { // manobra lenta: cinemática pura, sem pneu patinar de lado
      this._bumpT = Math.max(0, this._bumpT - dt); const k = (1 - smoothstep(1.5, 5, V)) * (this._bumpT > 0 || Math.abs(this._sR - ur) > 2.5 && thIn > .7 ? 0 : 1); if (k > 0) { const rk = u * Math.tan(delta) / L; r = lerp(r, rk, k * .4); v = lerp(v, -rk * b, k * .4); }
      this._stillT = V < .4 && th < .04 && this._bumpT <= 0 ? this._stillT + dt : 0; if (this._stillT > .05) { u = 0; v = 0; r = 0; }
    }
    this.vel[0] = fx * u - fz * v; this.vel[2] = fz * u + fx * v; this.yawRate = r; this.yaw = wrapAngle(yaw + r * dt);
    moveAndCollide(this, world, dt);

    // ---- estado derivado ----
    const f2 = -Math.sin(this.yaw), f3 = -Math.cos(this.yaw); this.speed = this.vel[0] * f2 + this.vel[2] * f3; this.lateralSpeed = this.vel[2] * f2 - this.vel[0] * f3;
    this.slipAngle = Math.abs(this.speed) > 3 ? Math.atan2(this.lateralSpeed, Math.abs(this.speed)) : 0; this.drifting = ground && Math.abs(this.slipAngle) > .22 && this.speed > 8;
    this.ax = damp(this.ax, aF, 16, dt); this.ay = damp(this.ay, aR, 16, dt); this._posture(dt, this.ax, this.ay);
    const skF = clamp01((mF - .9) / 2.2) * clamp01(Math.hypot(this._sF - uf, wf) / 2.5), skR = clamp01((mR - .9) / 2.2) * clamp01(Math.hypot(this._sR - ur, wr) / 2.5);
    for (let i = 0; i < 4; i++) { const w = W[i], f = i < 2; w.steer = f ? delta : 0; w.spinRate = (f ? this._sF : this._sR) / S.wheelR; w.spin = (w.spin + w.spinRate * dt) % 6283.185307179586; w.slip = w.contact ? (f ? skF : skR) : 0; w.surface = g[i].surface; }
    if (this._bfT > 0) this._bfT -= dt; if (this.scraping > 0) this.scraping = Math.max(0, this.scraping - dt * 5);
  }

  /** Amostra o solo sob as rodas em rodízio (jogador: 2 por passo; demais: 1) e extrapola pela inclinação. */
  _probe(dt, world) {
    const S = this.spec, W = this.wheels, g = this._g, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), hx = S.track / 2, hz = S.wheelbase / 2, t = this._tick++, vx = this.vel[0], vz = this.vel[2]; if (Math.abs(this.pos[1] - this._y) > .4) { this._fresh = true; this._h = this.pos[1]; } const fresh = this._fresh, py = this._h; // recolocado por fora: recomeça do chão
    let climb = 0, rough = 0, hang = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], s = g[i], lx = w.side * hx, lz = i < 2 ? -hz : hz; w.x = this.pos[0] + lx * cy + lz * sy; w.z = this.pos[2] - lx * sy + lz * cy;
      if (fresh || (((t & 3) === i || (this.isPlayer && (t + 2 & 3) === i)) && ((w.x - s.x) ** 2 + (w.z - s.z) ** 2 > .01 || (t & 60) === 0))) { world.groundAt(w.x, w.z, py + .5, s); s.x = w.x; s.z = w.z; if (!(s.ny > .3)) { s.ny = 1; s.nx = s.nz = 0; } }
      const P = SURFACE_PROPS[s.surface], k = clamp(-(s.nx * vx + s.nz * vz) / s.ny, -30, 30); let y = s.y - (s.nx * (w.x - s.x) + s.nz * (w.z - s.z)) / s.ny;
      if (P.rough > .05) y += Math.sin(w.x * 2.1 + w.z * 1.3) * Math.sin(w.z * 2.7 - w.x * .7) * P.rough * .09;
      w.y = fresh ? y : y + (w.y + k * dt - y) * Math.exp(-55 * dt); climb += k; rough += P.rough; if (w.y < py - 1) hang++;
    }
    this.surface = g[2].surface; this.edge = g[0].edge >= 0 ? g[0].edge : g[2].edge;
    this._climbRaw = climb / 4; this.rumble = damp(this.rumble, this.onGround ? Math.min(1, rough / 4 * 2.4 * Math.min(1, Math.hypot(vx, vz) / 14)) : 0, 10, dt);
    const yF = (W[0].y + W[1].y) / 2, yR = (W[2].y + W[3].y) / 2, yl = (W[0].y + W[2].y) / 2, yr = (W[1].y + W[3].y) / 2;
    this._gy = (yF + yR) / 2; this._sp = clamp((yF - yR) / S.wheelbase, -.9, .9); this._sr = clamp((yr - yl) / S.track, -.7, .7);
    if (fresh) { this._fresh = false; this._gp = this._ph = Math.atan(this._sp); this._gr = this._ro = Math.atan(this._sr); this._phV = this._roV = 0; this._climb = this._climbRaw; this._h = this.pos[1] = this._y = this._gy; this.vel[1] = this._climbRaw; this._setNormal(); }
  }
  /** Mola vertical da carroceria: voo, pouso e peso aparente. */
  _heave(dt) {
    const S = this.spec, w = S.heave, sag = GZ / (w * w), was = this.onGround; this._climb = damp(this._climb, this._climbRaw, 24, dt);
    const comp = sag + this._gy - this._h; let acc = 0;
    if (comp > 0) acc = clamp(w * w * comp + 1.15 * w * (this._climb - this.vel[1]), 0, 60);
    this.load = damp(this.load, acc / GZ, 30, dt); this.vel[1] += (acc - GZ) * dt; this._h += this.vel[1] * dt;
    const air = comp < -.015; if (air) { this.airTime += dt; if (this.airTime > .05) this.onGround = false; } else { if (!was) { const hit = this._climb - this.vel[1]; if (this.airTime > .16 && hit > 1.1) this.emit({ type: 'land', impact: hit }); } this.onGround = true; this.airTime = 0; }
    const floor = this._gy - BUMP; if (this._h < floor) { this._h = floor; if (this.vel[1] < this._climb) this.vel[1] = this._climb + Math.min(1.2, (this._climb - this.vel[1]) * .12); }
    this.pos[1] = this._y = this.onGround ? this._gy : this._h;
  }
  /** Rolagem e mergulho: molas sobre o plano das rodas; no ar a carroceria busca a trajetória de voo. */
  _posture(dt, ax, ay) {
    const S = this.spec, T = S.temper, W = this.wheels, k = 1 - Math.exp(-26 * dt), soft = S.cgH / .48 * S.rollMul, air = !this.onGround;
    if (air) { const path = Math.atan2(this.vel[1], Math.max(8, Math.hypot(this.vel[0], this.vel[2]))) * .55; this._phV += ((path - this._ph) * 5 - this._phV * 2.4) * dt; this._roV += (-this._ro * 7 - this._roV * 3) * dt; const q = 1 - Math.exp(-9 * dt); this._gp += (this._ph - this._gp) * q; this._gr += (this._ro - this._gr) * q; }
    else {
      const gp = Math.atan(this._sp), gr = Math.atan(this._sr); this._gp += (gp - this._gp) * k; this._gr += (gr - this._gr) * k;
      const idle = this.frozen || Math.abs(this.speed) < 4 ? this.engineLoad * T.roll * .009 * clamp01(S.peakTorque / 450) : 0, tp = gp + clamp(ax, -13, 11) * .0037 * T.dive * soft, tr = gr + clamp(ay, -15, 15) * .0046 * T.roll * soft + idle, wp = 10.5 + 2.5 * (1 - S.rollMul), wr = 9.5 + 3 * (1 - S.rollMul);
      this._phV += ((tp - this._ph) * wp * wp - this._phV * wp * 1.05) * dt; this._roV += ((tr - this._ro) * wr * wr - this._roV * wr * .95) * dt;
    }
    this._ph = clamp(this._ph + this._phV * dt, -.8, .8); this._ro = clamp(this._ro + this._roV * dt, -.6, .6); this._setNormal();
    this.pitch = clamp(this._ph - this._gp, -.16, .16); this.roll = clamp(this._ro - this._gr, -.16, .16);
    const sp = Math.sin(this._ph), sr = Math.sin(this._ro), hz = S.wheelbase / 2, hx = S.track / 2, droop = -Math.min(.09, GZ / (S.heave * S.heave)), y = this._h;
    for (let i = 0; i < 4; i++) { const w = W[i], d = w.y - (y + (i < 2 ? hz : -hz) * sp + w.side * hx * sr); w.contact = d > droop - .03; w.susp = damp(w.susp, clamp(d, droop, .1), 60, dt); }
  }
  _setNormal() {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), a = Math.tan(this._gp), b = Math.tan(this._gr), x = -a * fx + b * fz, z = -a * fz - b * fx, l = 1 / Math.hypot(x, 1, z); this.normal[0] = x * l; this.normal[1] = l; this.normal[2] = z * l;
  }

  _nitro(dt, u, ground) {
    const S = this.spec, on = !!this.controls.nitro && S.nitroForce > 0 && u > 4 && (this.nitroActive ? this.nitro > 0 : this.nitro > .04);
    this.nitroActive = on; this.nitro = clamp01(this.nitro + (on ? -1 / S.nitroCap : S.nitroRegen * (this._drift > .5 ? 1 : .5)) * dt);
    this._nitroF = approach(this._nitroF, on && ground ? 1 : 0, 9 * dt);
    return this._nitroF * S.nitroForce * (1 - smoothstep(.96, 1.16, u / S.vTop));
  }

  _gearbox(dt, au, th) {
    const S = this.spec, c = this.controls, n = S.ratios.length; if (this.shiftT > 0) { this.shiftT -= dt; if (this.shiftT <= 0) this._engage = 0; return; }
    this._engage = Math.min(1, this._engage + dt * 11); if (this.gear < 1) return;
    const i = this.gear - 1, at = k => au / S.wheelR * S.ratios[k] / RPM; let to = 0;
    if (c.shiftUp && !this._shU && this.gear < n) to = 1; else if (c.shiftDown && !this._shD && this.gear > 1 && at(i - 1) < S.limiter * .99) to = -1; this._shU = !!c.shiftUp; this._shD = !!c.shiftDown;
    if (this.autoGear && !to) {
      const eager = lerp(.5, .985, smoothstep(.15, .9, th)), up = S.redline * eager; this._overT = this.rpm > S.redline * .985 ? this._overT + dt : 0;
      if (this.gear < (th > .6 ? S.holdGear : n) && this.onGround && (Math.max(at(i), this.wheelSpin < .15 ? this.rpm * .99 : 0) > up || (this._overT > .3 && at(i + 1) > S.redline * .42))) to = 1;
      else if (this.gear > 1) { const kick = lerp(.34, .7, smoothstep(.3, .95, th)) * (this._drift > .4 ? .72 : 1), low = at(i - 1); if (low < S.redline * kick * 1.18 && at(i) < S.redline * kick && low < S.redline * eager * .93) to = -1; }
    }
    if (to) { if (to > 0 && this.rpm > S.redline * .8 && th > .5) this._bang(.5); this.gear += to; this.shiftT = S.shiftTime * (to > 0 ? 1 : .7); this.emit({ type: 'shift', up: to > 0 }); }
  }
  /** Estouro no escape. chance é determinística (sequência por carro). */
  _bang(chance) {
    if (this._bfT > 0) return; const S = this.spec, k = (Math.imul(++this._bfN, 2654435761) >>> 0) / 4294967296; if (k < chance * (.6 + S.turbo * .4 + S.temper.tail * .2)) { this.emit({ type: 'backfire' }); this._bfT = .11; }
  }

  _free(dt, s, ku, K, B) { const D = S_WHEEL / dt + K, q = (S_WHEEL / dt * s + ku) / D, d = B / D; return Math.abs(q) <= d ? 0 : q - Math.sign(q) * d; }

  /**
   * Motor + embreagem + eixo motriz, resolvidos de forma implícita (estável com qualquer relação de marcha).
   * ku, K: força do pneu linearizada F = K·s − ku; B: freio (N); axles: eixos acoplados. Atualiza rpm e this._s (velocidade periférica).
   */
  _engine(dt, th, ratio, ku, K, B, axles = 1) {
    const S = this.spec, shifting = this.shiftT > 0, w = this.rpm * RPM, J = S.engineJ, prev = this.boost;
    // turbo: enche com giro e carga, alivia ao soltar
    const spool = th > .25 ? smoothstep(.2, .58, this.rpm / S.redline) * th : 0, tau = spool > prev ? (.12 + S.temper.lag * .75) * (.4 + .6 * S.turbo) : .12; this.boost = S.turbo > .05 ? damp(prev, shifting ? prev * .9 : spool, 1 / tau, dt) : 0;
    if (S.turbo > .25) { if (prev > .55 && th < .1 && !this._vent) { this._vent = true; this.emit({ type: 'blowoff', boost: prev }); this._bang(.7); } else if (prev < .3 || th > .5) this._vent = false; }
    const drag = S.peakTorque * (.05 + .13 * this.rpm / S.redline); let Te = -drag * (1 - th);
    if (this._cut > 0) { this._cut -= dt; Te = -S.peakTorque * .45; } else if (this.rpm >= S.limiter) { this._cut = .05; Te = -drag; this._bang(.55); }
    else if (!shifting) Te += torqueAt(S, this.rpm) * (1 - .42 * S.turbo * (1 - this.boost)) * th * this._tc;
    this.limiterCut = this._cut > 0; if (this.rpm < S.idle) Te += (S.idle - this.rpm) * RPM * J * 14 + drag;
    this.engineLoad = damp(this.engineLoad, clamp(Te / S.peakTorque, -1, 1), 20, dt);
    if (ratio === 0 || shifting) { // desacoplado: motor livre
      let we = w + Te / (J * 1.9) * dt; if (shifting && ratio) we = damp(w, Math.max(S.idle * RPM, Math.abs(this._s || 0) / S.wheelR * Math.abs(ratio)), 12, dt);
      this.rpm = clamp(we / RPM, S.idle * .6, S.limiter * 1.02); if (!this.frozen) this._s = this._free(dt, this._s || 0, ku, K, B); return;
    }
    const g = ratio / S.wheelR, sync = Math.abs((this._s || 0) * g) / RPM; if (sync < S.idle * 1.15) this._locked = false; else if (Math.abs(sync - this.rpm) < this.rpm * .06) this._locked = true;
    const cap = S.peakTorque * 2.4 * (this._locked ? 1 : smoothstep(S.idle * 1.05, S.idle + (S.redline - S.idle) * .8, this.rpm)) * this._engage, kc = S.peakTorque * .09, M = S.wheelM * axles, s = this._s || 0; if (Te > 0) { Te *= S.eff; if (this.gear === S.holdGear && this.rpm > S.redline) Te *= clamp01((S.limiter * .995 - this.rpm) / (S.limiter * .995 - S.redline)); } // perdas; na última marcha útil o giro encosta no limite sem picotar
    const A11 = J / dt + kc, A12 = -kc * g, A22 = M / dt + kc * g * g + K, b1 = J / dt * w + Te, b2 = M / dt * s + ku, det = A11 * A22 - A12 * A12;
    let we = (b1 * A22 - A12 * b2) / det, sn = (A11 * b2 - A12 * b1) / det, D = A22 - A12 * A12 / A11; const Tc = kc * (we - g * sn);
    if (Math.abs(Tc) > cap) { const q = Math.sign(Tc) * cap; D = M / dt + K; sn = (b2 + q * g) / D; we = w + (Te - q) * dt / J; }
    if (B > 0) { const d = B / D, o = sn; sn = Math.abs(sn) <= d ? 0 : sn - Math.sign(sn) * d; if (Math.abs(Tc) <= cap) we += (sn - o) * kc * g / A11; }
    this._s = sn; this.rpm = clamp(we / RPM, S.idle * .6, S.limiter * 1.03);
  }
}
const S_WHEEL = 24; // massa equivalente de um eixo livre (kg)

/** Colisões entre veículos (chamar uma vez por passo, após todos os step). */
export function resolveVehicleCollisions(vehicles, dt) { resolvePairs(vehicles, dt); }
