// Integridade da campanha: node tools/check-career.mjs — rotas, provas, capítulos, desbloqueio sem beco, textos e gravação.
import { RoadNetwork } from '../src/world/network.js';
import { buildRoute } from '../src/world/route.js';
import { ROUTES } from '../src/career/routes.js';
import { EVENTS, CHAPTERS, MILESTONES, setRonda } from '../src/career/events.js';
import { RIVALS } from '../src/career/rivals.js';
import { CAST, SCENES, SCENES_BY_TRIGGER } from '../src/career/story.js';
import { EMBLEMS, RADARS, DRIFT_ZONES } from '../src/career/extras.js';
import { Career } from '../src/career/career.js';
import { Profile } from '../src/career/profile.js';
import { CAR_BY_ID } from '../src/cars/catalog.js';
import { PART_OPTIONS } from '../src/cars/parts.js';
import { buildSpec, perfIndex } from '../src/physics/vehicle.js';
import { ENV_KEYS } from '../src/gfx/environments.js';

let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗ ' + m); } };
const MODES = ['circuito', 'sprint', 'eliminacao', 'duelo', 'arrancada', 'drift', 'radar', 'contrarrelogio', 'pedagio', 'fuga'], FUGA = ['escapar', 'tempo', 'recompensa', 'bloqueios', 'viaturas'];
const uniq = (list, what) => { const s = new Set(); for (const id of list) { ok(!s.has(id), `${what} repetido: ${id}`); s.add(id); } };

// ---------- rotas ----------
const net = new RoadNetwork(), RANGE = { circuito: [1.5, 8.6], sprint: [3, 14], drift: [1.4, 5], arrancada: [.4, 1.2] }, len = {};
ok(Object.keys(ROUTES).length >= 45, 'menos de 45 rotas'); uniq(Object.values(ROUTES).map(r => r.name), 'nome de rota');
for (const [k, d] of Object.entries(ROUTES)) {
  let r; try { r = buildRoute(net, d.waypoints, d); } catch (e) { ok(false, `rota ${k}: ${e.message}`); continue; }
  const M = r.steps.length, way = d.waypoints[0].startsWith('way:'), km = len[k] = r.length / 1000, [lo, hi] = RANGE[d.use]; ok(km >= lo && km <= hi, `rota ${k}: ${km.toFixed(2)} km fora de ${lo}–${hi}`);
  const edges = r.steps.map(s => s.edge.idx), ends = r.steps.map(s => s.dir > 0 ? s.edge.b : s.edge.a); ok(new Set(edges).size === edges.length, `rota ${k}: via repetida`); if (!way) ok(new Set(ends).size === ends.length, `rota ${k}: nó repetido`);
  for (let i = 0; i < (d.closed && !way ? M : M - 1); i++) { const a = r.steps[i], b = r.steps[(i + 1) % M], u = net.armDir(a.edge, ends[i]), v = net.armDir(b.edge, ends[i]), t = 180 - Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) * 57.3; ok(t < 135, `rota ${k}: curva de ${t.toFixed(0)}° em ${net.nodes[ends[i]].id}`); }
}
const usesRamp = k => buildRoute(net, ROUTES[k].waypoints, ROUTES[k]).steps.some(s => s.edge.cls === 'ramp');

// ---------- provas e capítulos ----------
uniq(EVENTS.map(e => e.id), 'prova'); uniq(EVENTS.map(e => e.name), 'nome de prova'); const byId = new Map(EVENTS.map(e => [e.id, e]));
for (const e of EVENTS) {
  const w = `${e.id} (${e.name})`, legs = Array.isArray(e.legs) ? e.legs : [e]; ok(MODES.includes(e.mode), w + ': modo'); ok(e.brief?.length > 20 && e.brief.length <= 180, w + ': chamada'); ok(e.rewards.cash > 0 && e.rewards.rep > 0, w + ': prêmio');
  for (const l of legs) { ok(ROUTES[l.route], w + ': rota ' + l.route); ok(ENV_KEYS.includes(l.env), w + ': ambiente ' + l.env); ok(!(l.reverse && usesRamp(l.route)), w + ': alça na contramão'); ok(l.laps === 1 || ROUTES[l.route].closed, w + ': voltas em rota aberta'); if (['circuito', 'eliminacao'].includes(l.mode)) ok(ROUTES[l.route].closed, w + ': circuito em rota aberta'); if (l.mode === 'arrancada') ok(ROUTES[l.route].use === 'arrancada', w + ': arrancada em rota curva'); }
  for (const o of e.opponents) { ok(CAR_BY_ID[o.carId]?.role === 'player', w + ': carro ' + o.carId); ok(o.skill > (e.chapter ? .3 : .2) && o.skill <= 1 && o.upg >= 0 && o.upg <= 4 && o.aggression >= 0 && o.aggression <= 1, w + ': rival ' + o.name); } uniq(e.opponents.map(o => o.name), w + ': rival');
  if (['circuito', 'sprint', 'eliminacao', 'duelo', 'arrancada'].includes(e.mode)) ok(e.opponents.length > 0, w + ': sem rivais'); if (e.mode === 'duelo') ok(e.opponents.length === 1, w + ': duelo com mais de um');
  if (e.mode === 'arrancada') ok(e.goal.length + 130 <= len[e.route] * 1000 + 1, w + `: reta curta (${(len[e.route] * 1000).toFixed(0)} m)`); if (e.mode === 'fuga') ok(FUGA.includes(e.goal.type), w + ': meta de fuga');
}
ok(CHAPTERS.length === 13, '13 capítulos');
for (const c of CHAPTERS) {
  const ev = c.events.map(id => byId.get(id)), cnt = {}; for (const e of ev) cnt[e.mode] = (cnt[e.mode] || 0) + 1; for (const m in cnt) ok(cnt[m] <= 3, `cap. ${c.n}: ${cnt[m]}x ${m}`); uniq(ev.map(e => e.route), `cap. ${c.n}: rota`);
  if (c.n) { ok(ev.length >= 10 && ev.length <= 12, `cap. ${c.n}: ${ev.length} provas`); ok(Object.keys(cnt).length >= 9, `cap. ${c.n}: só ${Object.keys(cnt).length} modos`); ok(byId.get(c.boss).legs.length >= 2 && byId.get(c.boss).legs.length <= 3, `cap. ${c.n}: pernas`); ok(MILESTONES.filter(m => m.chapter === c.n).length >= 2, `cap. ${c.n}: marcos`); }
}
uniq(MILESTONES.map(m => m.id), 'marco');

// ---------- rivais ----------
ok(RIVALS.length === 12 && new Set(RIVALS.map(r => r.rank)).size === 12, 'a Dúzia tem doze');
for (const r of RIVALS) {
  ok(CAR_BY_ID[r.carId], r.nick + ': carro'); ok(r.taunts.length >= 3 && r.win.length >= 2 && r.lose.length >= 2 && r.bio && r.quote, r.nick + ': textos');
  for (const s of ['rims', 'bumperF', 'bumperR', 'skirts', 'spoiler', 'hood', 'roof', 'exhaust', 'mirrors', 'rideHeight', 'rimSize']) ok(PART_OPTIONS[s].some(o => o.id === r.custom[s]), `${r.nick}: ${s} ${r.custom[s]}`);
  ok(PART_OPTIONS.vinyls.some(o => o.id === r.custom.vinyl.id), r.nick + ': vinil'); ok(PART_OPTIONS.paintTypes.some(o => o.id === r.custom.paint.type), r.nick + ': pintura');
}

// ---------- textos ----------
const scenes = Object.values(SCENES), texts = [...scenes.flatMap(s => s.lines.map(l => [s.id, l.text])), ...RIVALS.flatMap(r => [...r.taunts, ...r.win, ...r.lose, r.quote].map(t => [r.id, t])), ...EVENTS.map(e => [e.id, e.brief])];
ok(scenes.length >= 60, `só ${scenes.length} cenas`); ok(Object.values(SCENES_BY_TRIGGER).flat().length === scenes.length, 'cena com id repetido');
const MOODS = ['neutro', 'serio', 'provocacao', 'raiva', 'sorriso', 'surpresa', 'tenso', 'derrota', 'vitoria', 'oculto']; // assets/portraits.js
for (const s of scenes) { ok(s.lines.length && s.title && s.place, s.id + ': vazia'); for (const l of s.lines) { ok(CAST[l.who], `${s.id}: quem é ${l.who}?`); ok(MOODS.includes(l.mood), `${s.id}: humor ${l.mood}`); } const m = s.when.match(/^evento:(.+)$/); if (m) ok(byId.has(m[1]), s.id + ': gatilho ' + s.when); }
for (const [id, t] of texts) { ok(t.length <= 180, `${id}: fala com ${t.length} caracteres`); ok(!/lorem|TODO|xxx|undefined|\bNaN\b|\[.*\]|\{|\}/.test(t), `${id}: texto suspeito: ${t}`); }
for (const c of CHAPTERS.slice(1)) for (const k of ['cap', 'meio', 'chefe', 'venceu', 'perdeu']) ok(SCENES_BY_TRIGGER[`${k}:${c.n}`], `sem cena ${k}:${c.n}`);

// ---------- extras sobre as vias ----------
for (const e of [...EMBLEMS, ...RADARS]) { const r = net.nearest(e.x, e.z, Infinity, 80); ok(r && r.dist < r.edge.half + 6, `extra ${e.id} (${e.name}) a ${r?.dist.toFixed(0)} m da via`); }
uniq([...EMBLEMS, ...RADARS, ...DRIFT_ZONES].map(e => e.id), 'extra');

// ---------- grafo: do início ao fim só com o mínimo, sem beco ----------
const p = Profile.create(0, 'Verificação'), c = new Career(p), seen = []; let guard = 0; const win = (id, pos = 1) => c.complete({ eventId: id, win: pos === 1, pos, total: 6, time: 100, medal: pos === 1 ? 1 : 0 });
const drain = () => { let s; while ((s = c.nextStory())) seen.push(s.id); }; c.trigger('inicio'); drain();
while (!c.finished && guard++ < 600) {
  const ch = c.current, open = c.eventsOf(ch).filter(e => e.status === 'novo' || e.status === 'disputado'), req = c.requirements(ch), boss = open.find(e => e.boss), next = open.filter(e => !e.boss).sort((a, b) => a.rewards.rep - b.rewards.rep)[0];
  if (boss) { ok(win(boss.id, 2).cash >= 0, 'derrota'); const g = win(boss.id); if (g.prize) { const o = c.prizes(g.prize); ok(o.length === 3, 'espólio de ' + g.prize); ok(c.claimPrize(g.prize, o[guard % 3].id).ok, 'retirar espólio'); ok(!c.claimPrize(g.prize, 'dinheiro').ok, 'espólio em dobro'); } }
  else if (req.items.some(i => i.id.includes('-m') && !i.ok) && req.items[0].ok) c.pursuit({ heat: 5, bounty: 9000, roadblocks: 2, disabled: 2, time: 200 }, 'escapou');
  else if (next) win(next.id); else { ok(false, `beco sem saída no capítulo ${ch}`); break; }
  drain();
}
ok(c.finished, 'a campanha não chega ao fim'); ok(c.garage().some(x => x.carId === 'fantasma'), 'o Fantasma não foi para a garagem'); ok(seen.includes('fim-3'), 'epílogo não tocou');
for (const e of EVENTS) if (c.status(e.id) !== 'vencido') win(e.id); for (const e of EVENTS) c.complete({ eventId: e.id, win: true, pos: 1, total: 2, medal: 3, time: 50 }); for (const m of MILESTONES) p.data.milestones[m.id] = m.target;
p.data.emblems = EMBLEMS.map(e => e.id); for (const r of RADARS) p.data.radars[r.id] = r.target; for (const z of DRIFT_ZONES) p.data.drifts[z.id] = z.target; ok(Math.abs(c.progress() - 1) < 1e-9, '100% dá ' + c.progress());
ok(c.startRonda().ok && c.current === 1 && c.status('c01-e01') === 'novo', 'Nova Ronda'); setRonda(0);

// ---------- compras e gravação ----------
p.data.cash = 1e6; const k0 = c.cash; ok(c.buyCar('kaze').ok && c.cash === k0 - 42000, 'comprar carro'); ok(c.buyUpgrade('motor', 1).ok, 'comprar peça'); const cu = JSON.parse(JSON.stringify(c.car.custom)); cu.rims = 3; cu.paint.color = '#123456';
const k1 = c.cash; ok(c.buyPart('rims', 3).ok && c.setCustom(cu, 99999).ok, 'visual'); ok(k1 - c.cash === PART_OPTIONS.rims[3].price + 250, `visual cobrou ${k1 - c.cash}`); ok(c.sellCar(c.car.uid).ok, 'vender');
const store = new Map(); globalThis.window = { localStorage: { getItem: q => store.get(q) ?? null, setItem: (q, v) => store.set(q, v), removeItem: q => store.delete(q) } };
const { Profile: P2 } = await import('../src/career/profile.js?disco'); const a = P2.create(1, 'Ana'); a.data.cash = 777; a.save(); a.data.cash = 888; a.save(); ok(P2.load(1).data.cash === 888, 'ler vaga');
store.set('cdg.save.1', '{"v":1,"name":"An'); ok(P2.load(1)?.data.cash === 777, 'recuperar cópia anterior'); store.set('cdg.save.2', 'lixo'); ok(P2.load(2) === null && P2.peek(2) === null, 'vaga corrompida sem cópia');
const txt = P2.exportText(1); ok(P2.importText(2, txt).ok && P2.load(2).name === 'Ana', 'importar'); ok(!P2.importText(2, 'oi').ok, 'importar lixo'); P2.delete(1); ok(P2.load(1) === null, 'apagar');

// ---------- nível dos rivais ----------
for (const ch of CHAPTERS) { const l = ch.events.flatMap(id => byId.get(id).opponents).map(o => perfIndex(buildSpec(o.carId, Object.fromEntries(['motor', 'turbo', 'transmissao', 'suspensao', 'pneus', 'freios', 'peso', 'nitro'].map(u => [u, Math.round(o.upg)]))))); const m = l.reduce((x, y) => x + y, 0) / l.length; ok(Math.abs(m - ch.perf) < 45, `cap. ${ch.n}: perf médio ${m.toFixed(0)}, alvo ${ch.perf}`); }
console.log(`${Object.keys(ROUTES).length} rotas, ${EVENTS.length} provas, ${scenes.length} cenas, ${n} verificações, ${bad} problema(s)`); process.exit(bad ? 1 : 0);
