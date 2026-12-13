// Prova das 8 horas: node tools/sim-career.mjs [--ate N] [--so N] [--est] [--skill .75] [--v] [--jobs N] [--json arquivo]
// Joga a campanha inteira na ordem com createSession(autopilot), comprando carros e peças com o dinheiro ganho, e soma o tempo de pista real.
// --est: estima por perfil de velocidade em vez de simular (segundos em vez de minutos de máquina). --so N: só o capítulo N, com o carro de referência do nível.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { setPriority, constants } from 'node:os';
import { World } from '../src/world/world.js';
import { createSession } from '../src/modes/session.js';
import { estimateRoute, specOf } from '../src/modes/tuning.js';
import { buildRoute } from '../src/world/route.js';
import { ROUTES } from '../src/career/routes.js';
import { EVENTS } from '../src/career/events.js';

const CTRL = { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, shiftUp: false, shiftDown: false }, EV = new Map(EVENTS.map(e => [e.id, e]));
const MAX = 15 * 60; // s de jogo: nenhuma prova pode passar disso

function estimate(world, ev, car) {
  const spec = specOf(car), leg = l => { const d = ROUTES[l.route], r = buildRoute(world.network, d.waypoints, { ...d, reverse: !!l.reverse }); return estimateRoute(r, spec, { world, use: .74, rolling: false }).time * (l.laps || 1); };
  let t = 8; const g = ev.goal;
  if (Array.isArray(ev.legs)) for (const l of ev.legs) t += 8 + (l.mode === 'arrancada' ? 60 : leg(l)); else if (ev.mode === 'arrancada') t += g.runs * 30; else if (ev.mode === 'eliminacao') t += leg({ ...ev, laps: ev.opponents.length });
  else if (ev.mode === 'fuga') t += 60 + (g.type === 'tempo' ? g.value : 100); else t += leg(ev) * (ev.mode === 'drift' ? 1.5 : 1);
  return { win: true, pos: 1, total: 2, time: t, wall: t, medal: 2, est: true };
}
function play(world, ev, player, skill, seed) {
  const s = createSession({ world, event: ev, player, difficulty: 'normal', seed, autopilot: { skill, aggression: .45 } }), dt = 1 / 60; let t = 0; s.skipIntro();
  while (!s.result && t < MAX) { s.update(dt, CTRL); s.drain(); for (const v of s.allVehicles()) v.events.length = 0; t += dt; }
  const r = s.result ? { ...s.result } : { win: false, pos: 99, total: 1, time: t, medal: 0, stuck: true }; r.wall = t + 5; r.best = s.racers[1]?.time || 0; s.dispose(); return JSON.parse(JSON.stringify(r));
}

if (isMainThread) setPriority(constants.priority.PRIORITY_LOW); // não disputa a máquina com quem está usando
if (!isMainThread) {
  const world = World.create();
  parentPort.on('message', m => { let r; try { r = workerData.est ? estimate(world, EV.get(m.id), m.player) : play(world, EV.get(m.id), m.player, m.skill, m.seed); } catch (e) { r = { win: false, pos: 99, total: 1, time: 0, wall: 0, medal: 0, error: e.stack.split('\n').slice(0, 3).join(' ') }; } parentPort.postMessage({ k: m.k, r }); });
} else {
  const { Career } = await import('../src/career/career.js'), { Profile } = await import('../src/career/profile.js'), { CHAPTERS, MILESTONES } = await import('../src/career/events.js');
  const { CAR_BY_ID, UPGRADES, upgradePrice } = await import('../src/cars/catalog.js'), { buildSpec, perfIndex } = await import('../src/physics/vehicle.js');
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = n => process.argv.includes('--' + n);
  const est = has('est'), only = arg('so', null), last = +arg('ate', 12), SKILL = +arg('skill', .75), verbose = has('v');
  /** Sobrecarga declarada: menus, garagem e história por prova; perseguição no modo livre por marco obrigatório; provas repetidas. */
  const MENU = 45, CHASE = 300, REPEAT = .2, EXTRAS = 75 * 60; // extras do 100%: emblemas, radares, drift livre e medalhas
  const jobs = est ? 1 : +arg('jobs', 1), pool = Array.from({ length: jobs }, () => ({ w: new Worker(fileURLToPath(import.meta.url), { workerData: { est } }), busy: false })), queue = [], wait = new Map(); let K = 0;
  const pump = () => { for (const p of pool) { if (p.busy || !queue.length) continue; const m = queue.shift(); p.busy = true; p.w.postMessage(m); } };
  for (const p of pool) p.w.on('message', ({ k, r }) => { p.busy = false; wait.get(k)(r); wait.delete(k); pump(); });
  const run = (id, player, seed) => new Promise(res => { const k = K++; wait.set(k, res); queue.push({ k, id, player, skill: SKILL, seed }); pump(); });

  const profile = Profile.create(0, 'Mediano'), c = new Career(profile), bought = [];
  const perf = (carId, u) => perfIndex(buildSpec(carId, u));
  /** Jogador mediano: troca de carro quando o novo, com o que sobra de dinheiro, passa folgado o atual; o resto vai em peças pelo melhor ganho por real. */
  function tune(car, cash, buy) {
    let u = { ...car.upgrades }, spent = 0, p = perf(car.carId, u);
    for (;;) { let best = null; for (const k of UPGRADES) { const n = u[k.id] + 1; if (n > 4 || c.upgradeLock(n)) continue; const cost = upgradePrice(CAR_BY_ID[car.carId], k.id, n); if (cost > cash - spent) continue; const g = (perf(car.carId, { ...u, [k.id]: n }) - p) / cost; if (g > 0 && (!best || g > best.g)) best = { g, id: k.id, n, cost }; } if (!best) return { p, spent }; u[best.id] = best.n; spent += best.cost; p = perf(car.carId, u); if (buy) c.buyUpgrade(best.id, best.n); }
  }
  function shop() {
    const now = tune(c.car, c.cash), old = c.car; let best = null;
    for (const o of c.carOffers()) { if (o.locked || o.owned) continue; const cash = c.cash + c.resale(old) - o.price; if (c.cash < o.price || cash < 0) continue; const t = tune({ carId: o.carId, upgrades: Object.fromEntries(UPGRADES.map(u => [u.id, 0])) }, cash); if (t.p > now.p + 12 && (!best || t.p > best.p)) best = { p: t.p, id: o.carId }; }
    if (best) { c.buyCar(best.id); c.sellCar(old.uid); bought.push(CAR_BY_ID[best.id].name); }
    tune(c.car, c.cash, true);
  }
  const fmt = s => `${Math.floor(s / 3600)}h${String(Math.round(s % 3600 / 60)).padStart(2, '0')}`, pad = (v, n) => String(v).padStart(n), rows = [], dump = []; let lost = 0, must = 0, mustN = 0, least = 0, all = 0, allN = 0, chases = 0, bad = 0, tries = 0, wins = 0;
  console.log('cap  provas  vit/tent  min(todas)  min(8)  chefe  maior   dinheiro  perf×rivais  carro');
  for (const ch of CHAPTERS) {
    if (ch.n > last) break; if (only !== null && ch.n !== +only) { // pula: assume vitórias
      for (const id of ch.events.slice(0, ch.need)) c.complete({ eventId: id, win: true, pos: 1, total: 6, medal: 3 }); for (const m of MILESTONES) if (m.chapter === ch.n && !m.optional) profile.data.milestones[m.id] = m.target; if (ch.boss) { const g = c.complete({ eventId: ch.boss, win: true, pos: 1, total: 2, medal: 3 }); if (g.prize) c.claimPrize(g.prize, 'dinheiro'); } shop(); continue;
    }
    const times = []; let att = 0, won = 0, big = 0; shop(); const p0 = c.perfOf();
    const go = async (ids) => {
      let todo = ids.map(id => ({ id, n: 0 }));
      while (todo.length) {
        const setup = { ...c.playerSetup() }, rs = await Promise.all(todo.map(t => run(t.id, setup, 1000 * ch.n + t.n))), next = [];
        rs.forEach((r, i) => {
          const t = todo[i], e = EV.get(t.id); att++; tries++; dump.push({ id: t.id, mode: e.mode, ...r, standings: undefined }); c.complete({ ...r, eventId: t.id, pursuit: null }); big = Math.max(big, r.wall);
          if (r.error || r.stuck || r.wall > 7.5 * 60) { bad++; console.log(`   ! ${t.id} ${e.mode} ${r.error || (r.stuck ? 'não terminou' : 'longa demais')} ${(r.wall / 60).toFixed(1)} min`); }
          if (verbose) console.log(`   ${t.id} ${e.mode.padEnd(14)} ${r.win ? 'V' : '-'} ${pad(r.pos, 2)}º/${r.total} ${(r.wall / 60).toFixed(1)} min medalha ${r.medal} ${e.name}`);
          if (!r.win) lost += r.wall; if (r.win) { won++; wins++; times[ids.indexOf(t.id)] = r.wall; } else if (++t.n < 5) next.push(t); else { bad++; console.log(`   ! ${t.id} ${e.mode} sem vitória em 5 tentativas (${e.name})`); times[ids.indexOf(t.id)] = r.wall; c.complete({ eventId: t.id, win: true, pos: 1, total: 2, medal: 1 }); }
        }); todo = next; if (todo.length) tune(c.car, c.cash * .5, true);
      }
    };
    await go(ch.events); const evs = times.slice(); times.length = 0; for (const m of MILESTONES) if (m.chapter === ch.n && !m.optional) { profile.data.milestones[m.id] = m.target; chases++; c._pay(c._gain(), m.reward.cash, m.reward.rep); }
    let boss = 0; if (ch.boss) { shop(); await go([ch.boss]); boss = times[0]; const g = c.prizes(ch.rival); if (g.length) { const r = c.rivals.find(x => x.id === ch.rival); c.claimPrize(ch.rival, perf(r.carId, Object.fromEntries(UPGRADES.map(u => [u.id, Math.floor(r.upg)]))) > c.perfOf() + 15 ? 'carro' : 'dinheiro'); const b = [...c.garage()].sort((x, y) => c.perfOf(y) - c.perfOf(x))[0]; if (b.uid !== c.car.uid) { const old = c.car.uid; c.selectCar(b.uid); c.sellCar(old); bought.push(CAR_BY_ID[b.carId].name + ' (prêmio)'); } } }
    const sum = evs.reduce((a, b) => a + b, 0), need = ch.need / ch.events.length, low = [...evs].sort((a, b) => a - b).slice(0, ch.need).reduce((a, b) => a + b, 0);
    must += sum * need + boss; least += low + boss; mustN += ch.need + (boss ? 1 : 0); all += sum + boss; allN += ch.events.length + (boss ? 1 : 0);
    rows.push({ cap: ch.n, provas: allN, min: (sum + boss) / 60 }); console.log(`${pad(ch.n, 3)}  ${pad(ch.events.length + (boss ? 1 : 0), 6)}  ${pad(won + '/' + att, 8)}  ${pad((sum / 60).toFixed(1), 10)}  ${pad((sum * need / 60).toFixed(1), 6)}  ${pad((boss / 60).toFixed(1), 5)}  ${pad((big / 60).toFixed(1), 5)}  ${pad(Math.round(c.cash), 9)}  ${pad(p0 + '×' + ch.perf, 11)}  ${CAR_BY_ID[c.car.carId].name}`);
  }
  const chase = chases * CHASE, total = (t, n, x) => (t + x) * (1 + REPEAT) + n * MENU * (1 + REPEAT);
  console.log(`\npista, percurso principal: ${fmt(must)} em ${mustN} provas (só as 8 mais curtas de cada capítulo: ${fmt(least)}); marcos obrigatórios: ${fmt(chase)}; tudo: ${fmt(all)} em ${allN} provas`);
  console.log(`vitórias/tentativas: ${wins}/${tries} (repetição medida: ${Math.round((tries / wins - 1) * 100)}% das provas, ${fmt(lost)} de pista perdida); carros: ${bought.join(' → ')}`);
  console.log(`PERCURSO PRINCIPAL (+${MENU} s por prova, +${REPEAT * 100}% de repetição): ${fmt(total(must, mustN, chase))} — mínimo absoluto ${fmt(total(least, mustN, chase))}`);
  console.log(`100%: ${fmt(total(all, allN, chase * 2) + EXTRAS)}${bad ? `\n${bad} problema(s)` : ''}`);
  if (arg('json')) writeFileSync(arg('json'), JSON.stringify(dump)); for (const p of pool) p.w.terminate();
}
