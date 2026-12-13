// Física: mede desempenho numa pista sintética e na cidade, confere que toda preparação melhora o carro e que controles aleatórios não quebram nada.
// node tools/test-physics.mjs [--tabela] [--preparo] [--paredes] [--pista] [--robustez] [--custo] [--min 10] [--carro id]   (sem opção: tudo)
import { Vehicle, buildSpec, perfIndex, resolveVehicleCollisions } from '../src/physics/vehicle.js';
import { PLAYER_CARS, CARS, UPGRADES } from '../src/cars/catalog.js';
import { ColliderSet, WALL } from '../src/world/colliders.js';
import { World } from '../src/world/world.js';
import { buildRoute } from '../src/world/route.js';
import { RNG } from '../src/core/rng.js';

const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true; };
const all = !['tabela', 'preparo', 'pista', 'robustez', 'custo', 'paredes'].some(opt), only = opt('carro'), DT = 1 / 120, full = Object.fromEntries(UPGRADES.map(u => [u.id, 4]));
let bad = 0; const check = (ok, msg) => { if (!ok) { bad++; console.log('  ✗ ' + msg); } return ok; };
export const flatWorld = () => ({ colliders: new ColliderSet(), hitProp: () => .95, groundAt(x, z, y, o) { o.y = 5; o.nx = 0; o.ny = 1; o.nz = 0; o.surface = 0; o.edge = -1; o.lateral = 0; return o; } });
// a reta sintética não tem fim: recentraliza o carro para não sair dos limites do mundo
const run = (v, w, secs, fn) => { for (let i = 0, n = Math.round(secs * 120); i < n; i++) { v.step(DT, w); v.events.length = 0; if (Math.abs(v.pos[0]) > 2000 || Math.abs(v.pos[2]) > 1500) { v._ox = (v._ox || 0) + v.pos[0]; v._oz = (v._oz || 0) + v.pos[2]; for (const g of v._g) { g.x -= v.pos[0]; g.z -= v.pos[2]; } v.pos[0] = v.pos[2] = 0; } if (fn && fn((i + 1) * DT) === false) return (i + 1) * DT; } return secs; };
const place = (v, kmh = 0) => { v.placeAt(0, 5, 0, 0, kmh / 3.6); Object.assign(v.controls, { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false }); v.nitro = 1; };

export function measure(id, up) {
  const w = flatWorld(), v = new Vehicle(id, up), c = v.controls, o = { id, perf: perfIndex(v.spec), spec: v.spec }; let x = 0;
  place(v); c.throttle = 1; o.t100 = o.t200 = o.q = NaN; run(v, w, 90, t => { x += v.speed * DT; const k = v.speedKmh; if (!(o.t100 > 0) && k >= 100) o.t100 = t; if (!(o.t200 > 0) && k >= 200) o.t200 = t; if (!(o.q > 0) && x >= 402) o.q = t; if (!(o.km > 0) && x >= 1000) o.km = t; }); o.top = v.speedKmh;
  c.nitro = true; let tn = 0; run(v, w, 20, () => { v.nitro = 1; tn = Math.max(tn, v.speedKmh); }); o.topN = tn;
  place(v, 100); c.brake = 1; x = 0; o.brakeT = run(v, w, 12, () => { x += v.speed * DT; return v.speed > .3; }); o.brake = x;
  place(v, 90); c.steer = 1; let ay = 0, top = 0; run(v, w, 5, t => { c.throttle = Math.max(0, Math.min(.6, (90 - v.speedKmh) * .08 + .12)); ay += (Math.abs(v.ay) / 9.81 - ay) * .03; top = Math.max(top, ay); }); o.lat = top;
  return o;
}
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '—').padStart(6);

if (all || opt('tabela')) {
  console.log('carro         índice  0–100  0–200   400m    máx  +nitro  100–0  lat g │ completo: índice 0–100  0–200   400m    máx  +nitro  100–0  lat g');
  const rows = []; for (const c of PLAYER_CARS) { if (only && c.id !== only) continue; const a = measure(c.id), b = measure(c.id, full), s = m => `${String(m.perf).padStart(5)} ${f(m.t100)} ${f(m.t200)} ${f(m.q)} ${f(m.top, 0)} ${f(m.topN, 0)}  ${f(m.brake)} ${f(m.lat, 2)}`; rows.push([c, a, b]); console.log(c.id.padEnd(13), s(a), ' │', '         ', s(b)); if (opt('est')) console.log('   est', f(a.spec.est.t100), f(a.spec.est.t200), f(a.spec.est.q), f(a.spec.est.vTop * 3.6, 0), '|', f(b.spec.est.t100), f(b.spec.est.t200), f(b.spec.est.q), f(b.spec.est.vTop * 3.6, 0)); }
  if (!only) {
    const g = k => rows.find(r => r[0].id === k); check(Math.abs(g('pardal')[1].t100 - 10) < 1, 'Pardal original 0–100 ≈ 10 s'); check(Math.abs(g('arauto')[1].t100 - 2.8) < .35, 'Arauto original 0–100 ≈ 2,8 s');
    check(Math.abs(g('pardal')[1].top - 175) < 8, 'Pardal original ≈ 175 km/h'); check(Math.max(...rows.map(r => r[2].top)) > 375 && Math.max(...rows.map(r => r[2].top)) < 405, 'máxima geral ≈ 390 km/h');
    for (const [c, a, b] of rows) { check(a.brake > 22 && a.brake < 50, c.id + ': frenagem plausível'); check(b.t100 < a.t100 && b.top > a.top && b.brake < a.brake && b.lat > a.lat, c.id + ': completo melhor que original'); check(a.topN < a.top * 1.2, c.id + ': nitro sem velocidade absurda'); }
  }
}

if (all || opt('preparo')) {
  let n = 0; for (const c of PLAYER_CARS) { if (only && c.id !== only) continue; for (const u of UPGRADES) { let prev = measure(c.id); for (let l = 1; l <= 4; l++) { const m = measure(c.id, { [u.id]: l }), S = `${c.id} ${u.id} ${l}`; n++;
    check(m.km <= prev.km + .06, `${S}: 1000 m ${prev.km.toFixed(2)} → ${m.km.toFixed(2)}`); check(m.top >= prev.top - 1, `${S}: máxima ${prev.top.toFixed(1)} → ${m.top.toFixed(1)}`); check(m.brake <= prev.brake + .15, `${S}: frenagem ${prev.brake.toFixed(1)} → ${m.brake.toFixed(1)}`); check(m.lat >= prev.lat - .02, `${S}: lateral ${prev.lat.toFixed(3)} → ${m.lat.toFixed(3)}`); check(m.perf >= prev.perf, `${S}: índice ${prev.perf} → ${m.perf}`); prev = m; } } }
  console.log(`preparação: ${n} combinações conferidas`);
}

if (all || opt('paredes')) { // não atravessa, não engancha, pune na medida
  for (const kmh of [60, 120, 200, 300, 380]) for (const deg of [4, 10, 25, 45, 70, 90]) {
    const w = flatWorld(), v = new Vehicle('kaze'); for (let k = -300; k < 300; k += 4) w.colliders.addSegment(60 + Math.sin(k * .7) * .03, k, 60 + Math.sin((k + 4) * .7) * .03, k + 4, 0, 9, WALL.CONCRETE);
    v.placeAt(60 - 1.2 - 12 * Math.sin(deg * Math.PI / 180), 5, 12 * Math.cos(deg * Math.PI / 180), -deg * Math.PI / 180, kmh / 3.6); v.controls.throttle = 1; let max = 0, minV = 1e9; for (let i = 0; i < 240; i++) { v.step(DT, w); max = Math.max(max, v.pos[0]); if (i < 90) minV = Math.min(minV, Math.hypot(v.vel[0], v.vel[2]) * 3.6); }
    check(max < 60, `atravessou a parede a ${kmh} km/h, ${deg}°`); if (opt('paredes')) console.log(`${kmh} km/h ${deg}°: mínima ${minV.toFixed(0)} km/h, depois de 2 s ${v.speedKmh.toFixed(0)} km/h, guinada final ${(v.yaw * 57.3).toFixed(0)}°, dano ${v.damage.toFixed(3)}`);
    if (deg <= 10) check(minV > kmh * .85, `raspão a ${kmh} km/h ${deg}° custou demais (${minV.toFixed(0)})`);
  }
}

// Piloto mínimo (perseguição pura + perfil de velocidade) para comparar carros nas mesmas vias.
export function lap(world, route, id, up, log) {
  const v = new Vehicle(id, up), S = v.spec, n = route.n, prof = new Float32Array(n), g = route.gridSlot(0), p = {}, use = .78; v.placeAt(g.x, g.y, g.z, g.yaw);
  for (let i = 0; i < n; i++) { let k = 0; for (let q = -3; q <= 3; q++) k += Math.abs(route.curv[route.wrapI(i + q)]); k /= 7; let vv = 120; for (let it = 0; it < 4; it++) vv = Math.min(115, Math.sqrt(v.latLimit(vv) * use / Math.max(k, 1e-4))); const a = route.wrapI(i - 4), b = route.wrapI(i + 4), bend = b > a ? (2 * route.y[i] - route.y[a] - route.y[b]) / (16 * route.step * route.step) : 0; if (bend > 1e-4) vv = Math.min(vv, Math.sqrt(9 / bend)); prof[i] = vv; }
  for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) { const j = route.wrapI(i + 1); if (j > i || route.closed) prof[i] = Math.min(prof[i], Math.sqrt(prof[j] ** 2 + 2 * S.brake * .7 * route.step)); }
  let s = route.startS - 7, t = 0, done = 0, off = 0; const L = route.closed ? route.length : route.finishS - route.startS;
  while (t < 900 && done < L) {
    const pr = route.project(v.pos[0], v.pos[2], s, 20, 40); let d = pr.s - s; if (d < -route.length / 2) d += route.length; else if (d > route.length / 2) d -= route.length; done += d; s = pr.s; if (Math.abs(pr.lateral) > route.half[pr.i] + 1) off += DT;
    const sp = Math.abs(v.speed); route.at(s + 5 + sp * .32, p); const dx = p.x - v.pos[0], dz = p.z - v.pos[2], D = Math.hypot(dx, dz), e = Math.atan2(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw), -dx * Math.sin(v.yaw) - dz * Math.cos(v.yaw));
    const want = prof[route.wrapI(pr.i + Math.round(sp * .1 / route.step))], c = v.controls; c.steer = v.steerFor(2 * Math.sin(e) / Math.max(D, 4)); c.throttle = Math.max(0, Math.min(1, (want - sp) * .8 + .3)); c.brake = sp > want + .6 ? Math.min(1, (sp - want) * .3) : 0;
    v.step(DT, world); v.events.length = 0; t += DT; if (log) log(t, v, pr);
  }
  return { t: done >= L ? t : 900 + (L - done), off };
}
export const COURSES = { autodromo: [['way:autodromo'], { closed: true }], centro: [[[-480, -700], [520, -700], [520, 620], [-480, 110]], { closed: true }], serra: [[[-1500, -430], [-1400, -1930], [-400, -2400]], {}] };
if (all || opt('pista')) {
  const w = World.create(), routes = Object.entries(COURSES).map(([k, a]) => [k, buildRoute(w.network, ...a)]), rows = [];
  for (const c of PLAYER_CARS) { if (only && c.id !== only) continue; for (const up of [undefined, full]) { const r = routes.map(([, R]) => lap(w, R, c.id, up)), T = r.reduce((a, b) => a + b.t, 0), idx = perfIndex(buildSpec(c.id, up)); rows.push({ n: c.id + (up ? '+' : ''), T, idx }); console.log((c.id + (up ? ' completo' : '')).padEnd(22), 'índice', String(idx).padStart(4), ' tempos', r.map(x => x.t.toFixed(1).padStart(6) + (x.off > .5 ? '!' : ' ')).join(' '), ' total', T.toFixed(1)); } }
  console.log('percursos:', routes.map(([k, R]) => `${k} ${(R.length / 1000).toFixed(1)} km`).join(', '));
  if (!only) { rows.sort((a, b) => b.T - a.T); let inv = 0, tot = 0; for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) if (rows[i].T / rows[j].T > 1.015) { tot++; if (rows[i].idx > rows[j].idx) { if (++inv <= 12) console.log(`  ordem trocada: ${rows[i].n} (${rows[i].idx}, ${rows[i].T.toFixed(1)} s) × ${rows[j].n} (${rows[j].idx}, ${rows[j].T.toFixed(1)} s)`); } } check(inv / tot < .04, `índice fora de ordem em ${inv} de ${tot} pares`); }
}

if (all || opt('robustez')) {
  const minutes = Number(opt('min')) || 10, w = World.create(), rng = new RNG(77), W = w.network, cars = (only ? [only] : ['pardal', 'caicara', 'kaminari', 'bandeirante', 'falke', 'arauto', 'fantasma', 't_bus']), vs = cars.map((id, i) => { const v = new Vehicle(id, i & 1 ? full : undefined, { isPlayer: i === 0, assist: { steer: i % 3 / 2, abs: i % 2 === 0, tc: i % 4 !== 1 } }), e = W.edges[rng.int(0, W.edges.length - 1)], k = e.n >> 1; v.placeAt(e.x[k], e.y[k], e.z[k], Math.atan2(-e.tx[k], -e.tz[k])); v.autoGear = i !== 4; return v; });
  let worst = 0, air = 0, maxV = 0, out = 0, below = 0, resets = 0; const g = { y: 0 }, t0 = performance.now();
  for (let i = 0; i < minutes * 7200; i++) {
    for (const v of vs) { const c = v.controls; if (rng.chance(.012)) { c.steer = rng.chance(.4) ? 0 : rng.range(-1, 1); c.throttle = rng.chance(.75) ? 1 : 0; c.brake = rng.chance(.12) ? 1 : 0; c.handbrake = rng.chance(.08); c.nitro = rng.chance(.2); c.shiftUp = rng.chance(.3); c.shiftDown = rng.chance(.2); }
      v.step(DT, w, { wet: i % 14400 < 7200 ? 0 : 1 }); if (i % 2400 === 2399) { v.resetOnRoad(w); resets++; } }
    resolveVehicleCollisions(vs, DT);
    for (const v of vs) { v.events.length = 0; const sp = Math.hypot(...v.vel), ok = Number.isFinite(sp + v.pos[0] + v.pos[1] + v.pos[2] + v.yaw + v.yawRate + v.rpm + v.pitch + v.roll + v.wheels[0].susp + v.normal[0]); if (!ok) { check(false, `NaN em ${v.carId} aos ${(i / 120).toFixed(1)} s`); i = 1e9; break; } maxV = Math.max(maxV, sp * 3.6); air = Math.max(air, v.airTime); worst = Math.max(worst, Math.abs(v.yawRate)); if (Math.abs(v.pos[0]) > 3200 || Math.abs(v.pos[2]) > 2800) out++; if (i % 60 === 0 && v.onGround) { w.groundAt(v.pos[0], v.pos[2], v.pos[1] + .5, g); if (v.pos[1] < g.y - .8) below++; } }
  }
  console.log(`robustez: ${minutes} min × ${vs.length} carros em ${((performance.now() - t0) / 1000).toFixed(1)} s; pico ${maxV.toFixed(0)} km/h, maior voo ${air.toFixed(2)} s, guinada máx. ${worst.toFixed(1)} rad/s`); check(!out, 'saiu do mundo'); check(maxV < 520, 'velocidade absurda'); check(below < minutes * 4, `afundou no chão ${below}×`); check(air < 8, 'voo longo demais');
}

if (all || opt('custo')) {
  for (const [name, w] of [['plano', flatWorld()], ['cidade', World.create()]]) { const v = new Vehicle('ryu'), p = new Vehicle('ryu', undefined, { isPlayer: true }); for (const q of [v, p]) { const e = w.network?.edges[40]; if (e) q.placeAt(e.x[2], e.y[2], e.z[2], Math.atan2(-e.tx[2], -e.tz[2])); else q.placeAt(0, 5, 0, 0); q.controls.throttle = .5; const go = n => { const t = performance.now(); for (let i = 0; i < n; i++) { q.controls.steer = Math.sin(i * .01) * .6; q.step(DT, w); q.events.length = 0; } return (performance.now() - t) / n * 1000; }; go(20000); const us = go(60000); console.log(`custo (${name}, ${q.isPlayer ? 'jogador' : 'rival'}): ${us.toFixed(2)} µs por step`); if (name === 'plano') check(us < 6, 'passo acima de 6 µs'); } }
}
console.log(bad ? `${bad} falha(s)` : 'física: tudo certo'); process.exit(bad ? 1 : 0);
