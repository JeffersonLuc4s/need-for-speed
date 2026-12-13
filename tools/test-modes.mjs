// Verificação dos modos: node tools/test-modes.mjs [filtro] [--eventos [filtro]]
// Simula cada modo com piloto automático e confere estados, posições, resultado, medalhas, NaN, colisores vazados e ms por quadro; depois os casos de borda.
// --eventos roda todos os eventos de src/career/events.js (se existir) uma vez cada.
import { existsSync } from 'node:fs';
import { World } from '../src/world/world.js';
import { createSession } from '../src/modes/session.js';
import { upgradesFor } from '../src/modes/tuning.js';

const args = process.argv.slice(2), events = args.includes('--eventos'), only = args.filter(a => !a.startsWith('--'))[0] || '';
const world = World.create(), used = () => world.colliders.items.reduce((n, c) => n + (c ? 1 : 0), 0), base = used(); let bad = 0, worst = 0;
const CARS = ['civitas', 'kaze', 'corisco', 'imperador', 'kaminari', 'pardal', 'caicara', 'ryu', 'bandeirante', 'adler', 'kitsune', 'falke'];
const opp = (n, skill = .5) => CARS.slice(0, n).map((carId, i) => ({ name: 'Rival ' + (i + 1), carId, skill: Math.min(1, skill + .03 * i), upg: 1, aggression: .5 }));
const make = (ev, o = {}) => createSession({ world, event: { id: 't', env: 'noite', laps: 1, traffic: .3, police: 0, opponents: [], goal: {}, rewards: {}, ...ev }, player: { carId: 'kaze', upgrades: {}, name: 'Eu' }, difficulty: 'normal', seed: 1, profileStats: {}, autopilot: true, ...o });
const ORDER = { intro: ['contagem'], contagem: ['correndo'], correndo: ['terminado', 'pego', 'intro', 'contagem'], pego: ['correndo'], terminado: [] };

/** Roda até o fim (ou `max` segundos) conferindo invariantes. → { seen, frames, ms } */
function run(s, max, { dt = 1 / 60, fail, controls } = {}) {
  let f = 0, st = s.state; const seen = {}, h0 = s.hud(), t0 = performance.now();
  while (f * dt < max && s.state !== 'terminado' && !(s.state === 'pego' && s.mode !== 'livre')) {
    s.update(dt, controls); f++; const h = s.hud(); if (h !== h0) fail('hud() trocou de objeto'); if (s.state !== st) { if (!ORDER[st].includes(s.state)) fail(`transição ${st} → ${s.state}`); st = s.state; }
    if (![h.speed, h.progress, h.time, h.rpm, h.lapTime, h.map.x, h.map.z].every(Number.isFinite)) { fail('valor não finito no HUD'); break; } if (h.progress < 0 || h.progress > 1 || h.pos < 1 || h.pos > h.total) fail(`progresso/posição fora da faixa: ${h.progress} ${h.pos}/${h.total}`);
    if (h.standings.length && s.racers.length > 1 && h.standings.length === s.racers.length && h.standings.some((x, i) => i && x.pos < h.standings[i - 1].pos)) fail('classificação fora de ordem'); for (const e of s.drain()) seen[e.type] = (seen[e.type] || 0) + 1; if (bad > 40) break;
  }
  return { seen, frames: f, ms: (performance.now() - t0) / Math.max(1, f) };
}
function check(name, fn) {
  if (only && !events && !name.includes(only)) return; const errs = new Set(), fail = m => errs.add(m); let info = ''; try { info = fn(fail) || ''; } catch (e) { fail(e.stack.split('\n').slice(0, 3).join(' ')); } const left = used() - base; if (left) fail(`${left} colisores vazados`);
  bad += errs.size; console.log(`${errs.size ? '✗' : '✓'} ${name} ${info}${errs.size ? '\n    ' + [...errs].join('\n    ') : ''}`);
}
function result(s, fail) {
  const r = s.result; if (!r) { fail('sem resultado'); return ''; } if (typeof r.win !== 'boolean' || !(r.pos >= 1) || !Number.isFinite(r.time) || !(r.medal >= 0 && r.medal <= 3)) fail('resultado malformado ' + JSON.stringify(r)); if (r.win && r.dnf) fail('venceu sem terminar'); if (s.nan) fail(`${s.nan} estados inválidos`);
  if (!r.standings.length || r.standings.filter(x => x.isPlayer).length !== 1 || r.standings.some(x => !Number.isFinite(x.time))) fail('classificação final inválida'); return `${r.win ? 'venceu' : 'perdeu'} ${r.pos}/${r.total} ${r.time.toFixed(1)} s medalha ${r.medal}${r.score ? ' placar ' + r.score : ''}${s.resets ? ` resgates ${s.resets}` : ''}`;
}
const full = (ev, max = 900, o) => fail => { const s = make(ev, o), q = run(s, max, { fail }), out = result(s, fail); worst = Math.max(worst, q.ms); for (let k = 0; k < 120; k++) s.update(1 / 60); s.dispose(); s.dispose(); return `${out} · ${q.ms.toFixed(2)} ms/q`; };

if (events) {
  const file = new URL('../src/career/events.js', import.meta.url); if (!existsSync(file)) { console.log('src/career/events.js ainda não existe'); process.exit(0); } const { EVENTS } = await import(file.href);
  for (const ev of EVENTS) if (ev.id.includes(only) || ev.mode === only) { const ref = ev.goal?.ref || ev.opponents?.[0] || { carId: 'kaze', upg: 1 }; check(`${ev.id} ${ev.mode} ${ev.name}`, full(ev, 1800, { player: { carId: ref.carId, upgrades: upgradesFor(ref.upg), name: 'Eu' } })); } // carro e preparação do rival mais forte
} else {
  check('circuito', full({ mode: 'circuito', route: 'bolsa', laps: 2, opponents: opp(7) })); check('circuito autódromo', full({ mode: 'circuito', route: 'autodromo', traffic: 0, opponents: opp(5) })); check('circuito ao contrário', full({ mode: 'circuito', route: 'labirinto', reverse: true, opponents: opp(3) }));
  check('sprint', full({ mode: 'sprint', route: 'promar', opponents: opp(5) })); check('sprint na serra', full({ mode: 'sprint', route: 'mirantevale', env: 'chuva', opponents: opp(3) })); check('sprint com polícia', full({ mode: 'sprint', route: 'contorno', police: 3, opponents: opp(7) }));
  check('eliminacao circuito', full({ mode: 'eliminacao', route: 'dragao', opponents: opp(4) })); check('eliminacao aberta', full({ mode: 'eliminacao', route: 'beiramar', opponents: opp(4, .3) })); check('duelo', full({ mode: 'duelo', route: 'ladeira', opponents: opp(1) })); check('duelo melhor de 3', full({ mode: 'duelo', route: 'promar', legs: 3, opponents: opp(1) }, 1200));
  check('chefe com pernas mistas', full({ mode: 'duelo', boss: 'x', legs: [{ route: 'bolsa', mode: 'circuito', laps: 1 }, { route: 'pistadepouso', mode: 'arrancada' }, { route: 'grampos', mode: 'drift' }], opponents: opp(1) }, 1200));
  check('arrancada', full({ mode: 'arrancada', route: 'pistadepouso', opponents: opp(1) })); check('arrancada 4 carros', full({ mode: 'arrancada', route: 'retaleste', opponents: opp(3) })); check('drift solo', full({ mode: 'drift', route: 'grampos' })); check('drift com rivais', full({ mode: 'drift', route: 'sentinela', opponents: opp(3) }));
  check('radar solo', full({ mode: 'radar', route: 'contorno' })); check('radar com rivais', full({ mode: 'radar', route: 'arconorte', laps: 2, opponents: opp(3) })); check('contrarrelogio', full({ mode: 'contrarrelogio', route: 'correio', laps: 2 })); check('pedagio', full({ mode: 'pedagio', route: 'porfora', traffic: .2 }));
  for (const [type, value] of [['escapar'], ['tempo', 60], ['recompensa', 4000], ['bloqueios', 1]]) check('fuga ' + type, fail => { const s = make({ mode: 'fuga', route: 'contorno', goal: { type, value, heat: type === 'bloqueios' ? 3 : 2, limit: 420 } }), q = run(s, 600, { fail }), out = result(s, fail); s.dispose(); return `${out} · ${q.ms.toFixed(2)} ms/q`; });
  check('livre', fail => {
    const st = {}, ev = { id: 'x1', name: 'X', mode: 'circuito', route: 'bolsa' }, s = make({ mode: 'livre', route: null, traffic: .55 }, { profileStats: st, markers: [{ id: 'x1', status: 'novo', event: ev }, { id: 'x2', status: 'novo', event: ev }] }); if (s.state !== 'correndo' || s.vehicles[0].frozen) fail('livre deve começar dirigindo'); const q = run(s, 120, { fail }), R = s.rules, v = s.player.vehicle, E = [];
    const r = R.radars[0]; s.police.reset(); v.placeAt(r.x - r.tx * 20, r.y, r.z - r.tz * 20, Math.atan2(-r.tx, -r.tz), 50); for (let k = 0; k < 50; k++) s.update(1 / 60); if (!s.drain().some(e => e.type === 'radar' && e.id === r.id)) fail('radar fixo não fotografou');
    s.police.reset(); const spot = R.spots.find(p => p.id === 'x2'); v.placeAt(spot.x, world.groundAt(spot.x, spot.z).y, spot.z, 0); for (let k = 0; k < 10; k++) s.update(1 / 60); E.push(...s.drain()); if (!s.hud().prompt?.text) fail('sem convite no evento'); if (!s.accept() || !s.drain().some(e => e.type === 'enter' && e.id === 'x2')) fail('aceite não emitiu enter');
    s.setGps(600, -560, 'Oficina'); if (!(s.hud().map.route?.n > 2)) fail('GPS sem caminho'); s.dispose(); return `${q.ms.toFixed(2)} ms/q`;
  });
  // ---------- casos de borda ----------
  check('jogador parado', fail => { const s = make({ mode: 'sprint', route: 'beiramar', traffic: 0, opponents: opp(2) }, { autopilot: false }); run(s, 900, { fail }); if (!s.result?.dnf || s.result.win) fail('parado deveria virar abandono'); s.dispose(); });
  check('contra o relógio parado', fail => { const s = make({ mode: 'pedagio', route: 'promar' }, { autopilot: false }); run(s, 400, { fail }); if (!s.result?.dnf) fail('relógio não encerrou'); s.dispose(); });
  check('fora do mapa, na água e longe da rota', fail => { const s = make({ mode: 'circuito', route: 'bolsa', laps: 3, opponents: opp(1) }, { autopilot: false }); run(s, 14, { fail }); for (const [x, z] of [[-9000, 0], [0, 2300], [-2000, 100]]) { const n = s.resets; s.player.vehicle.placeAt(x, 2, z, 0); run(s, 9, { fail }); if (s.resets === n || s.player.prog.off > 10) fail(`não voltou de ${x},${z}`); } s.dispose(); });
  check('atalho não vale', fail => { const s = make({ mode: 'sprint', route: 'promar', traffic: 0, opponents: opp(1) }, { autopilot: false }); run(s, 12, { fail }); const o = s.route.at(s.route.finishS - 30), v = s.player.vehicle; v.placeAt(o.x, o.y, o.z, Math.atan2(-o.tx, -o.tz), 20); run(s, 4, { fail, controls: { throttle: 1, steer: 0 } }); if (s.player.finished || s.player.total > 600) fail('teleporte contou como progresso'); s.dispose(); });
  check('contramão', fail => { const s = make({ mode: 'circuito', route: 'autodromo', traffic: 0 }, { autopilot: false }); run(s, 11, { fail }); const v = s.player.vehicle; v.yaw += Math.PI; let w = false; for (let k = 0; k < 360; k++) { v.vel[0] = -Math.sin(v.yaw) * 12; v.vel[2] = -Math.cos(v.yaw) * 12; s.update(1 / 60); w ||= s.hud().wrongWay; } if (!w) fail('contramão não avisada'); s.dispose(); });
  check('resetPlayer, pausa longa e saída no meio', fail => { const s = make({ mode: 'circuito', route: 'bolsa', opponents: opp(3) }); run(s, 15, { fail }); s.resetPlayer(); s.update(9); s.update(0); s.update(1 / 144); if (!Number.isFinite(s.hud().speed)) fail('NaN'); s.dispose(); s.update(1 / 60); });
  check('grades de 1 a 12 carros', fail => { for (const n of [0, 1, 5, 11]) for (const route of ['bolsa', 'retaneon', 'descidanorte']) { const s = make({ mode: 'sprint', route, opponents: opp(n) }), V = s.vehicles; for (let i = 0; i < V.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(V[i].pos[0] - V[j].pos[0], V[i].pos[2] - V[j].pos[2]) < 4.4) fail(`${route}: carros sobrepostos no grid de ${n + 1}`); run(s, 14, { fail }); s.dispose(); } });
  check('perseguição longe das vias', fail => {
    const s = make({ mode: 'fuga', route: 'contorno', goal: { type: 'tempo', value: 400, heat: 3 } }), net = world.network; run(s, 25, { fail }); let n = 0; for (let x = -2600; x < 2600 && n < 6; x += 310) for (let z = -2300; z < -1200 && n < 6; z += 170) if (!net.nearest(x, z, Infinity, 75)) { n++; const r = net.nearest(x, z, Infinity, 600); s.player.vehicle.placeAt(r.x, r.y, r.z, 0); run(s, 1.5, { fail }); s.player.vehicle.placeAt(x, world.groundAt(x, z).y, z, 0); run(s, 2, { fail }); } if (!n) fail('nenhum ponto afastado'); s.dispose();
  });
  check('arrancada pelos controles do jogador', fail => {
    const s = make({ mode: 'arrancada', route: 'pistadepouso', opponents: opp(1) }, { autopilot: false }), c = { throttle: 0, shiftUp: false }, v = s.player.vehicle, q = {}; s.skipIntro(); let f = 0, last = null; v.autoGear = true;
    while (!s.result && f++ < 9000) { const d = s.hud().drag; c.shiftUp = !c.shiftUp && s.state === 'correndo' && v.rpm > d.window[0] + 60 && v.gear < 6; c.throttle = s.state === 'contagem' || s.state === 'intro' ? (v.rpm < (d.window[0] + d.window[1]) / 2 ? 1 : 0) : 1; s.update(1 / 60, c); for (const e of s.drain()) if (e.type === 'shift') q[last = e.quality] = (q[e.quality] || 0) + 1; }
    if (!last || !(q.perfeita > 0)) fail('nenhuma troca perfeita: ' + JSON.stringify(q)); if (v.autoGear) fail('câmbio manual não foi imposto'); const out = result(s, fail); s.dispose(); return `${out} ${JSON.stringify(q)}`;
  });
  check('placar de drift do jogador', fail => {
    const s = make({ mode: 'drift', route: 'grampos', traffic: 0 }, { autopilot: false }); run(s, 12, { fail }); const v = s.player.vehicle; let pts = 0, top = 0; for (let k = 0; k < 300; k++) { const i = s.player.prog.i, R = s.route, a = k < 180 ? .6 : 0; if (k % 2 === 0) v.placeAt(R.x[i], R.y[i], R.z[i], Math.atan2(-R.tx[i], -R.tz[i])); v.yaw = Math.atan2(-R.tx[i], -R.tz[i]) + a; v.vel[0] = R.tx[i] * 18; v.vel[2] = R.tz[i] * 18; s.update(1 / 60); top = Math.max(top, s.hud().drift.mult); for (const e of s.drain()) if (e.type === 'drift') pts += e.points; }
    if (pts < 300 || s.hud().goal.value !== pts) fail(`pontos ${pts}, placar ${s.hud().goal.value}`); s.dispose(); return `${pts} pontos, multiplicador ${top.toFixed(1)}`;
  });
  check('rádio e legenda da polícia', fail => { const s = make({ mode: 'fuga', route: 'bolsa', goal: { type: 'tempo', value: 40, heat: 2 } }); s.skipIntro(); let n = 0; for (let k = 0; k < 2400 && !s.result; k++) { s.update(1 / 60); for (const e of s.drain()) if (e.type === 'radio') { n++; if (typeof e.text !== 'string' || !e.text) fail('rádio sem texto'); } } if (!n) fail('sem rádio'); s.dispose(); return `${n} falas`; });
  check('duas provas seguidas e determinismo', fail => { const t = [0, 1].map(() => { const s = make({ mode: 'sprint', route: 'descidanorte', opponents: opp(3) }); run(s, 300, { fail }); const r = s.result.standings.map(x => x.time.toFixed(3)).join(); s.dispose(); return r; }); if (t[0] !== t[1]) fail(`resultados diferentes: ${t}`); });
  check('dificuldades', fail => ['facil', 'normal', 'dificil'].map(difficulty => { const s = make({ mode: 'contrarrelogio', route: 'promar' }, { difficulty }), m = s.rules.medals; s.dispose(); return `${difficulty} ${m}`; }).join(' · '));
  check('desempenho', fail => { const s = make({ mode: 'circuito', route: 'bolsa', laps: 3, traffic: 1, police: 5, opponents: opp(7) }); run(s, 12, { fail }); s.police.start(5); const q = run(s, 60, { fail }); if (q.ms > 4) fail('acima de 4 ms'); s.dispose(); return `${q.ms.toFixed(2)} ms/q (8 carros + tráfego + polícia)`; });
}
console.log(bad ? `\n${bad} problema(s)` : '\ntudo certo'); process.exit(bad ? 1 : 0);
