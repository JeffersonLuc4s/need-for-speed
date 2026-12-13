// Ensaios da IA sem navegador: node tools/test-ai.mjs [corridas|carros|trafego|policia|tudo] [--rota nome] [--carros a,b] [--n 8] [--skill .85] [--molhado 1] [-v] [--onde]
// policia: [--nivel 1,5] [--piloto novato] [--n fugas por nível e piloto] [--min 5] · trafego: [--lugar aero] [--semente x] [--min 10]
import { World, SURFACE } from '../src/world/world.js';
import { buildRoute, Route } from '../src/world/route.js';
import { Vehicle, resolveVehicleCollisions, perfIndex } from '../src/physics/vehicle.js';
import { PLAYER_CARS } from '../src/cars/catalog.js';
import { RNG } from '../src/core/rng.js';
import { RacerAI } from '../src/ai/racer.js';
import { Traffic } from '../src/ai/traffic.js';
import { PoliceManager } from '../src/ai/police.js';
import { TEST_ROUTES } from '../dev/ia-rotas.js';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, verbose = argv.includes('-v'), what = argv[0] && !argv[0].startsWith('-') ? argv[0] : 'corridas';
const DT = 1 / 60, SUB = 2, wet = +opt('molhado', 0), env = { wet };
let fails = 0; const check = (ok, msg) => { if (!ok) { fails++; console.log('  ✗ ' + msg); } return ok; };
const t0 = performance.now(), world = World.create(); console.log(`mundo ${(performance.now() - t0).toFixed(0)} ms`);
const ROAD_OK = new Set([SURFACE.ASPHALT, SURFACE.CONCRETE, SURFACE.METAL]), g = {}, fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** O centro do carro está sobre alguma pista? (malha viária ou piso pavimentado real) */
const onRoad = v => { const r = world.network.nearest(v.pos[0], v.pos[2], v.pos[1] + .5, 30); return (r && r.dist < r.edge.half) || ROAD_OK.has(world.groundAt(v.pos[0], v.pos[2], v.pos[1] + .5, g).surface); };
export function race(def, cars, { laps = def.laps, skill = .85, seed = 1, limit = 900, rubber = 0, trace = null } = {}) {
  const route = buildRoute(world.network, def.wp, def), bar = world.setBarriers(route), rng = new RNG(seed), L = route.closed ? route.length * laps : route.finishS - route.startS;
  const all = cars.map((c, k) => { const o = typeof c === 'string' ? { id: c } : c, v = new Vehicle(o.id, o.upg ? Object.fromEntries(['motor', 'turbo', 'transmissao', 'suspensao', 'pneus', 'freios', 'peso', 'nitro'].map(u => [u, o.upg])) : undefined), p = route.gridSlot(k); v.placeAt(p.x, p.y, p.z, p.yaw); return { v, ai: new RacerAI(v, route, { skill: o.skill ?? skill, aggression: o.agg ?? rng.next(), rng: rng.fork(k), name: o.id, world, wet }), id: o.id, off: 0, t: 0, hits: 0, car: 0, wall: 0, stuck: 0, maxStuck: 0, top: 0, resets: 0, after: 0, where: [] }; });
  const vs = all.map(a => a.v), ctx = { world, vehicles: vs, player: null, time: 0, laps, rubber, env }; let time = 0, cpu = 0;
  while (time < limit && all.some(a => !a.done)) {
    const c0 = performance.now(); for (const a of all) a.ai.update(DT, ctx); cpu += performance.now() - c0;
    for (let k = 0; k < SUB; k++) { for (const v of vs) v.step(DT / SUB, world, env); resolveVehicleCollisions(vs, DT / SUB); }
    time += DT; ctx.time = time;
    for (const a of all) {
      for (const e of a.v.events) if (a.done) { if (e.type === 'hit' && !e.scrape && e.impulse > 1.5) a.after++; } else if (e.type === 'hit' && !e.scrape && e.impulse > 1.5) { if (e.other) a.car++; else a.hits++; a.wall = Math.max(a.wall, e.other ? 0 : e.impulse); a.where.push([e.other ? 'carro' : 'parede', a.ai.s, time, e.impulse]); if (verbose && !e.other && e.impulse > 8) console.log(`    ${a.id} t=${time.toFixed(1)} parede ${e.kind} ${e.impulse.toFixed(0)} m/s em ${e.x.toFixed(0)},${e.z.toFixed(0)} s=${a.ai.s.toFixed(0)} lat ${a.ai.lateral.toFixed(1)} limites ${a.ai.line.lo[a.ai.i].toFixed(1)}/${a.ai.line.hi[a.ai.i].toFixed(1)} linha ${a.ai.line.off[a.ai.i].toFixed(1)} pista ${route.net.edges[route.edgeIdx[a.ai.i]].id}`); } else if (e.type === 'reset') { a.resets++; a.where.push(['reset', a.ai.s, time, 0]); }
      a.v.events.length = 0; if (a.done) continue; if (!Number.isFinite(a.v.pos[0] + a.v.yaw)) { check(false, `NaN em ${a.id}`); a.done = true; continue; }
      if (!onRoad(a.v)) a.off += DT; a.t = time; a.top = Math.max(a.top, a.v.speedKmh);
      if (Math.abs(a.v.speed) < 2 && time > 4) { a.stuck += DT; a.maxStuck = Math.max(a.maxStuck, a.stuck); } else a.stuck = 0; if (a.ai.finished) a.done = true; trace?.(a, time);
    }
  }
  world.clearBarriers(bar); return { route, all, time, L, us: cpu / (time / DT) / all.length * 1000 };
}
const GRID = [['adler'], ['kitsune'], ['falke'], ['ryu'], ['bandeirante'], ['kaminari'], ['adler'], ['kaze']];
function corridas() {
  const only = opt('rota'), n = +opt('n', 8), skill = +opt('skill', .85), cars = opt('carros')?.split(',') || Array.from({ length: n }, (_, k) => GRID[k % 8][0]);
  console.log('rota             km   carros | melhor   pior  | v.méd  topo | fora%  pior | paredes carros  após | preso  reset | µs/IA');
  for (const [k, def] of Object.entries(TEST_ROUTES)) {
    if (only && !only.split(',').includes(k)) continue; const r = race(def, cars, { skill }), A = r.all, off = A.reduce((s, a) => s + a.off, 0) / A.reduce((s, a) => s + a.t, 0) * 100, wo = Math.max(...A.map(a => a.off / a.t * 100)), done = A.filter(a => a.ai.finished).length, km = r.L / 1000, best = Math.min(...A.map(a => a.t));
    console.log(`${k.padEnd(16)} ${km.toFixed(1).padStart(4)} ${done}/${A.length}   | ${fmt(best)} ${fmt(Math.max(...A.map(a => a.t)))} | ${(km / best * 3600).toFixed(0).padStart(4)}  ${Math.max(...A.map(a => a.top)).toFixed(0).padStart(4)} | ${off.toFixed(2).padStart(5)} ${wo.toFixed(1).padStart(5)} | ${String(A.reduce((s, a) => s + a.hits, 0)).padStart(4)} ${String(A.reduce((s, a) => s + a.car, 0)).padStart(6)} ${String(A.reduce((s, a) => s + a.after, 0)).padStart(5)} | ${Math.max(...A.map(a => a.maxStuck)).toFixed(1).padStart(4)} ${String(A.reduce((s, a) => s + a.resets, 0)).padStart(4)}   | ${r.us.toFixed(1)}`);
    if (verbose) for (const a of A) console.log(`    ${a.id.padEnd(12)} ${fmt(a.t)} ${a.ai.finished ? '' : 'NÃO TERMINOU s=' + a.ai.s.toFixed(0)} fora ${(a.off / a.t * 100).toFixed(2)}% paredes ${a.hits} (${a.wall.toFixed(0)} m/s) carros ${a.car} preso ${a.maxStuck.toFixed(1)}`);
    if (argv.includes('--onde')) { const m = {}; for (const a of A) for (const [t, s, at, j] of a.where) { const q = `${t} s≈${Math.round(s / 60) * 60}`, o = m[q] ||= { n: 0, j: 0, t: at }; o.n++; o.j = Math.max(o.j, j); } console.log('    ' + Object.entries(m).sort((x, y) => y[1].n - x[1].n).slice(0, 12).map(([q, o]) => `${q} ×${o.n} (${o.j.toFixed(0)} m/s, 1º ${o.t.toFixed(0)} s)`).join(' | ')); }
    check(km / best * 3600 < 260, `${k}: média impossível (${(km / best * 3600).toFixed(0)} km/h)`); check(done === A.length, `${k}: ${A.length - done} não terminaram`); if (skill >= .7) check(off < 1, `${k}: ${off.toFixed(2)}% fora da pista`);
  }
}
function carros() {
  console.log('carro         índice | autódromo  centro   serra');
  for (const c of PLAYER_CARS) { const r = ['autodromo', 'centro_avenidas', 'serra'].map(k => race(TEST_ROUTES[k], [c.id], { laps: k === 'autodromo' ? 2 : 1, skill: +opt('skill', 1) }).all[0]); console.log(`${c.id.padEnd(13)} ${String(perfIndex(new Vehicle(c.id).spec)).padStart(5)}  | ` + r.map(a => `${fmt(a.t)}${a.ai.finished ? '' : '!'} ${(a.off / a.t * 100).toFixed(1)}% ${a.hits}p`).join('  ')); for (const a of r) check(a.ai.finished, `${c.id} não terminou`); }
}
const SPOTS = { centro: [300, 130], neon: [490, -560], porto: [2150, 1150], orla: [-400, 1450], vila: [-1900, 300], aero: [2000, -100], serra: [-700, -1350], anel: [1590, 100] };
/** Carrocerias encostadas: círculos ao longo de cada carro, com folga de 10 cm. */
function touching(a, b) {
  const d2 = (a.pos[0] - b.pos[0]) ** 2 + (a.pos[2] - b.pos[2]) ** 2, A = a.spec, B = b.spec; if (d2 > ((A.length + B.length) / 2) ** 2) return false;
  const la = (A.length - A.width) / 2, lb = (B.length - B.width) / 2, r = (A.width + B.width) / 2 - .1; for (let i = -1; i <= 1; i += .25) for (let j = -1; j <= 1; j += .25) { const x = a.pos[0] - Math.sin(a.yaw) * la * i - b.pos[0] + Math.sin(b.yaw) * lb * j, z = a.pos[2] - Math.cos(a.yaw) * la * i - b.pos[2] + Math.cos(b.yaw) * lb * j; if (x * x + z * z < r * r) return true; } return false;
}
function trafego() {
  const mins = +opt('min', 10); console.log('lugar    ativos | v.méd km/h | parado% | maior espera | batidas próprias | sobreposições | ms/quadro');
  for (const [k, [x, z]] of Object.entries(SPOTS)) {
    if (opt('lugar') && opt('lugar') !== k) continue; const q = world.network.nearest(x, z, Infinity, 300), tr = new Traffic(world, { density: 1, max: 30, rng: new RNG(k + opt('semente', '')) }), focus = [q.x, q.y, q.z], ghost = []; let n = 0, sv = 0, stop = 0, maxW = 0, hits = 0, over = 0, cpu = 0, act = 0, F = mins * 3600;
    for (let f = 0; f < F; f++) {
      const c0 = performance.now(); tr.update(DT, focus, ghost, f * DT); for (let s = 0; s < SUB; s++) for (const v of tr.vehicles) v.step(DT / SUB, world, env); cpu += performance.now() - c0;
      if (f % 2 === 0) resolveVehicleCollisions(tr.vehicles, DT); act += tr.vehicles.length;
      if (f % 30 === 0) for (const v of tr.vehicles) { n++; sv += v.speed; if (v.speed < .3) stop++; if (v.waitT > maxW) { maxW = v.waitT; if (verbose && maxW > 40) console.log(`   espera ${maxW.toFixed(0)} s ${v.e.id} s=${v.s.toFixed(0)}/${v.e.len.toFixed(0)} → ${v.next?.e.id} gap ${v.gap.toFixed(1)} want ${v.want.gap} resv ${v.resv}`); } if (v.mode !== 'faixa' && !v.seen) { v.seen = true; hits++; if (verbose) console.log(`   bateu ${v.carId} ${v.e.id} s=${v.s.toFixed(0)} curva ${v.curve} t=${(f * DT).toFixed(0)}`); } for (const o of tr.vehicles) if (o.id > v.id && Math.abs(o.pos[1] - v.pos[1]) < 2.5 && touching(v, o)) { over++; if (verbose) console.log(`   sobrepostos ${v.carId} ${v.mode} ${v.e.id} s=${v.s.toFixed(0)} v=${v.speed.toFixed(1)} curva ${v.curve} e ${o.carId} ${o.mode} ${o.e.id} s=${o.s.toFixed(0)} v=${o.speed.toFixed(1)} curva ${o.curve} t=${(f * DT).toFixed(0)}`); } }
      for (const v of tr.vehicles) v.events.length = 0;
    }
    console.log(`${k.padEnd(8)} ${(act / F).toFixed(1).padStart(5)} | ${(sv / n * 3.6).toFixed(0).padStart(6)}     | ${(stop / n * 100).toFixed(0).padStart(5)}   | ${maxW.toFixed(0).padStart(6)} s     | ${String(hits).padStart(8)}         | ${String(over).padStart(7)}       | ${(cpu / F).toFixed(3)}`);
    check(hits <= 1, `${k}: tráfego bateu sozinho ${hits} vezes`); check(maxW < 90, `${k}: engarrafou (${maxW.toFixed(0)} s)`);
  }
}
/** Rota sorteada à frente do carro, sem repetir rua (o mesmo passeio que o modo aberto faz). */
function wander(v, rng) {
  const net = world.network, n = net.nearest(v.pos[0], v.pos[2], v.pos[1] + 2, 400), dir = -Math.sin(v.yaw) * n.tx - Math.cos(v.yaw) * n.tz >= 0 ? 1 : -1, steps = [{ edge: n.edge, dir }]; let len = 0;
  for (let k = 0; k < 40 && len < 4000; k++) {
    const l = steps[steps.length - 1], at = l.dir > 0 ? l.edge.b : l.edge.a, u = net.armDir(l.edge, at), opt = [], w = [];
    for (const ei of net.nodes[at].edges) { const e = net.edges[ei]; if (e === l.edge || ['dirt', 'runway', 'track'].includes(e.cls) || steps.some(s => s.edge === e)) continue; const d = net.armDir(e, at), c = -(u[0] * d[0] + u[1] * d[1]); if (c < -.3) continue; opt.push(e); w.push(.5 + (1 - Math.abs(c)) * .8 + (c + 1) * e.half / 16); }
    if (!opt.length) break; const e = rng.weighted(opt, w); steps.push({ edge: e, dir: e.a === at ? 1 : -1 }); len += e.len;
  }
  const R = new Route(net, steps, false); R.startS = 0; R.finishS = R.length; return R;
}
// every/hold: a cada tantos segundos o piloto erra e perde o ritmo por hold segundos (batida leve, curva errada, susto)
const PILOTS = { novato: { skill: .45, every: 16, hold: 1.5 }, experiente: { skill: .92, every: 40, hold: .9 } }, CHASE_CARS = [null, ['pardal', 0], ['kaze', 1], ['ryu', 1], ['kitsune', 2], ['falke', 3]], UPS = ['motor', 'turbo', 'transmissao', 'suspensao', 'pneus', 'freios', 'peso', 'nitro'];
export function chase(level, pilot, seed, limit = 300) {
  const rng = new RNG(seed * 977 + level), P = PILOTS[pilot], [id, upg] = CHASE_CARS[level], v = new Vehicle(id, Object.fromEntries(UPS.map(u => [u, upg]))), spots = Object.values(SPOTS), [sx, sz] = spots[seed % spots.length], q = world.network.nearest(sx, sz, Infinity, 300); v.placeAt(q.x - q.tz * 3, q.y, q.z + q.tx * 3, Math.atan2(-q.tx, -q.tz), 15);
  const pol = new PoliceManager(world, { rng: rng.fork('policia') }), tr = new Traffic(world, { density: .5, max: 16, rng: rng.fork('trafego') }), pilotAI = () => new RacerAI(v, R, { skill: P.skill, aggression: .6, rng: rng.fork('p' + t), world }), all = [], ctx = { world, vehicles: all, player: v, time: 0, laps: 1, rubber: 0, env, traffic: null, police: null }, pctx = { traffic: tr, vehicles: [v], env };
  const o = { end: 'tempo', t: 0, level, units: 0, jam: 0, jamMax: 0, lost: 0, seen: 0, near: 0, max: 0, stats: pol.stats }; let t = 0, R = wander(v, rng), ai = pilotAI(), slip = 0, next = P.every * rng.range(.4, 1), still = 0, hot = 0, hitAt = -9; pol.start(level);
  for (; t < limit && pol.state !== 'pego' && pol.state !== 'escapou'; t += DT) {
    all.length = 0; all.push(v, ...pol.units, ...tr.vehicles); ctx.time = t; still = Math.abs(v.speed) < 1 ? still + DT : 0;
    if (ai.s > R.length - 90 || ai.finished || still > 10) { if (still > 10 || R.length < 120) v.resetOnRoad(world); still = 0; R = wander(v, rng); ai = pilotAI(); }
    ai.update(DT, ctx); if (t > next) { next = t + P.every * rng.range(.6, 1.4); slip = P.hold; } if (slip > 0 && v.speed > 6) { slip -= DT; v.controls.throttle = 0; v.controls.brake = .6; v.controls.nitro = false; }
    tr.update(DT, v.pos, all, t); pol.update(DT, v, pctx); all.length = 0; all.push(v, ...pol.units, ...tr.vehicles); for (let k = 0; k < SUB; k++) { for (const a of all) a.step(DT / SUB, world, env); resolveVehicleCollisions(all, DT / SUB); }
    for (const e of v.events) if (e.type === 'hit' && e.other?.kind === 'traffic' && e.impulse > 4 && t - hitAt > 2) { hitAt = t; pol.infraction('batida_trafego', e.impulse); } for (const a of all) a.events.length = 0;
    for (const e of pol.drain()) if (verbose && e.type !== 'radio' && e.type !== 'infraction') console.log(`      ${t.toFixed(1)} s ${e.type} ${e.level || ''}`);
    hot++; o.max = Math.max(o.max, pol.level); if (pol.seen) o.seen++; let n = 0; for (const u of pol.units) { if (u.out || u.role === 'bloqueio') continue; n++; if (u.dist < 30) o.near++; u.jamT = Math.abs(u.speed) < 1 && u.dist > 20 ? (u.jamT || 0) + DT : 0; if (u.jamT > 5) { o.jam += DT; if (u.jamT > o.jamMax) o.jamMax = u.jamT; } if (!Number.isFinite(u.pos[0] + u.yaw)) check(false, 'NaN em viatura'); } o.units += n;
  }
  o.t = t; o.unitT = o.units * DT; o.units /= hot; o.near /= hot; o.seen /= hot; if (pol.state === 'pego') o.end = 'pego'; else if (pol.state === 'escapou') o.end = 'fugiu'; return o;
}
const median = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN, avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
function policia() {
  const n = +opt('n', 16), lim = +opt('min', 5) * 60, rate = {}; console.log(`${n} fugas por linha, até ${lim} s. presa = parada > 5 s longe do suspeito, em % do tempo das viaturas`);
  console.log('nível piloto      | fugiu  pego tempo | fuga em  captura em | à vista | ativas coladas | presa%  pior | baixas bloq. pregos | nível final');
  for (const level of opt('nivel', '1,2,3,4,5').split(',').map(Number)) for (const pilot of opt('piloto', 'novato,experiente').split(',')) {
    const A = Array.from({ length: n }, (_, k) => chase(level, pilot, k + 1, lim)), by = e => A.filter(a => a.end === e), S = k => avg(A.map(a => a.stats[k])).toFixed(1).padStart(5), T = a => a.length ? `${median(a.map(x => x.t)).toFixed(0)} s`.padStart(6) : '     -', jam = A.reduce((s, a) => s + a.jam, 0) / A.reduce((s, a) => s + a.unitT, 0) * 100; rate[pilot + level] = { esc: by('fugiu').length / n, bust: by('pego').length / n, t: median(by('fugiu').map(x => x.t)), jam };
    console.log(`  ${level}   ${pilot.padEnd(11)} | ${String(by('fugiu').length).padStart(4)} ${String(by('pego').length).padStart(5)} ${String(by('tempo').length).padStart(5)} | ${T(by('fugiu'))}   ${T(by('pego'))}     | ${(avg(A.map(a => a.seen)) * 100).toFixed(0).padStart(4)}%   | ${avg(A.map(a => a.units)).toFixed(1).padStart(5)} ${avg(A.map(a => a.near)).toFixed(1).padStart(6)}  | ${jam.toFixed(1).padStart(5)} ${Math.max(...A.map(a => a.jamMax)).toFixed(0).padStart(5)} s | ${S('disabled')} ${S('roadblocks')} ${S('spikes')} | ${avg(A.map(a => a.max)).toFixed(1)}`);
    check(jam < 5, `nível ${level}: viaturas presas ${jam.toFixed(1)}% do tempo`);
  }
  const r = rate; if (r.novato1) { check(r.novato1.esc >= .75, `nível 1: novato só despista em ${(r.novato1.esc * 100).toFixed(0)}%`); check(r.novato1.t < 100, `nível 1: despistar leva ${r.novato1.t?.toFixed(0)} s`); }
  if (r.experiente5) check(r.experiente5.esc > .15 && r.experiente5.esc < .8, `nível 5: experiente despista ${(r.experiente5.esc * 100).toFixed(0)}% (quer-se difícil mas possível)`); if (r.novato5 && r.novato1) check(r.novato5.esc < r.novato1.esc, 'nível 5 não é mais difícil que o 1');
  longe();
}
/** Suspeito a mais de 60 m de qualquer via, em vários lugares, com a perseguição ligada. */
function longe() {
  let n = 0, fell = 0; const net = world.network, v = new Vehicle('kaze'), all = [], rng = new RNG(5); v.placeAt(300, 5, 130, 0);
  for (let k = 0; k < 4000 && n < 12; k++) {
    const x = rng.range(-2600, 2600), z = rng.range(-2300, 2000); if (net.nearest(x, z, Infinity, 75) || world.groundAt(x, z).surface === SURFACE.WATER) continue; const r = net.nearest(x, z, Infinity, 500); if (!r) continue; n++; const pol = new PoliceManager(world, { rng: new RNG(n) }); v.placeAt(r.x, r.y, r.z, Math.atan2(-r.tx, -r.tz), 15); pol.start(1 + n % 5);
    try { for (let f = 0; f < 60 * 14; f++) { if (f > 240 && f < 600) { v.pos[0] = x; v.pos[2] = z; v.pos[1] = world.groundAt(x, z).y + .4; v.vel[0] = 5; v.vel[2] = 0; } all.length = 0; all.push(v); pol.update(DT, v, { vehicles: all, env }); for (const u of pol.units) u.step(DT, world, env); if (f > 600) v.placeAt(r.x, r.y, r.z, 0, 15); pol.drain(); } } catch (e) { fell++; console.log('    ' + e.stack.split('\n').slice(0, 2).join(' ')); }
  }
  console.log(`longe das vias: ${n} lugares, ${fell} quedas`); check(n >= 8 && !fell, `polícia caiu em ${fell} de ${n} lugares longe das vias`);
}
const RUN = { corridas, carros, trafego, policia }; for (const k of what === 'tudo' ? Object.keys(RUN) : [what]) { console.log(`\n== ${k}`); RUN[k](); }
console.log(fails ? `\n${fails} falha(s)` : '\ntudo certo'); process.exit(fails ? 1 : 0);
