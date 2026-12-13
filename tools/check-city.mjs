// Prova a cidade: nada sobre via, calçada, túnel ou viaduto; sem sobreposição nem prédio na água; pontos do jogo atendidos; resultado determinístico.
// node tools/check-city.mjs
import { World } from '../src/world/world.js';
import { City, seaDist } from '../src/world/city.js';
import { ColliderSet, WALL } from '../src/world/colliders.js';
import { segT } from '../src/core/math.js';

const world = World.create(); world.colliders = new ColliderSet(); world.lamps = []; world.props = [];
const t0 = performance.now(), city = new City(world), ms = performance.now() - t0, net = world.network, errors = {}, fail = (rule, what) => (errors[rule] ||= []).push(what);

/** Folga (m) até a beirada externa da calçada mais próxima e até a pista; trechos de túnel sob o morro não contam. */
const C = 40, grid = new Map(); for (const e of net.edges) for (let i = 0; i + 1 < e.n; i++) {
  if (city.site.deep.has(e.idx * 4096 + i)) continue; const x0 = Math.min(e.x[i], e.x[i + 1]) - 30, x1 = Math.max(e.x[i], e.x[i + 1]) + 30, z0 = Math.min(e.z[i], e.z[i + 1]) - 30, z1 = Math.max(e.z[i], e.z[i + 1]) + 30; for (let a = Math.floor(x0 / C); a <= x1 / C; a++) for (let b = Math.floor(z0 / C); b <= z1 / C; b++) { const k = a * 8192 + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([e, i]); }
}
function slack(x, z) { let walk = 99, lane = 99; for (const [e, i] of grid.get(Math.floor(x / C) * 8192 + Math.floor(z / C)) || []) { const t = segT(x, z, e.x[i], e.z[i], e.x[i + 1], e.z[i + 1]), d = Math.hypot(x - e.x[i] - (e.x[i + 1] - e.x[i]) * t, z - e.z[i] - (e.z[i + 1] - e.z[i]) * t) - e.half; if (d < lane) lane = d; if (d - e.walk < walk) walk = d - e.walk; } return { walk, lane }; }
function* outline(b, step = 1.5) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), P = (u, v) => [b.x + u * c + v * s, b.z - u * s + v * c], nx = Math.max(1, Math.ceil(b.w / step)), nz = Math.max(1, Math.ceil(b.d / step)); for (let i = 0; i <= nx; i++) { yield P((i / nx - .5) * b.w, b.d / 2); yield P((i / nx - .5) * b.w, -b.d / 2); } for (let i = 0; i <= nz; i++) { yield P(b.w / 2, (i / nz - .5) * b.d); yield P(-b.w / 2, (i / nz - .5) * b.d); } yield P(0, 0); }
const where = (k, x, z) => `${k} em ${Math.round(x)},${Math.round(z)}`;

for (const b of city.buildings) {
  if (b.over) continue; let w = 99, on = false; for (const [x, z] of outline(b)) { w = Math.min(w, slack(x, z).walk); const g = world.groundAt(x, z); if (g.edge >= 0 && city.floor(x, z) - g.y < 4) on = true; }
  const name = where(b.fn?.name || b.t, b.x, b.z); if (w < .49) fail('afastamento de 0,5 m da calçada', `${name} (${w.toFixed(2)} m)`); if (on) fail('sobre pista ou calçada', name); if (!(b.y >= b.lo)) fail('embasamento invertido', name); if (b.t !== 'marco' && seaDist(b.x, b.z) > -10) fail('na água', name);
}
const R = city.site.rects, near = new Map(); let pairs = 0; R.forEach((r, i) => { const k = Math.floor(r.x / 64) * 8192 + Math.floor(r.z / 64); if (!near.has(k)) near.set(k, []); near.get(k).push(i); r.i = i; });
const apart = (p, q) => { const dx = q.x - p.x, dz = q.z - p.z, cc = Math.abs(p.c * q.c + p.s * q.s), cs = Math.abs(p.s * q.c - p.c * q.s), e = .06; return Math.abs(dx * p.c - dz * p.s) > p.a + q.a * cc + q.b * cs - e || Math.abs(dx * p.s + dz * p.c) > p.b + q.a * cs + q.b * cc - e || Math.abs(dx * q.c - dz * q.s) > q.a + p.a * cc + p.b * cs - e || Math.abs(dx * q.s + dz * q.c) > q.b + p.a * cs + p.b * cc - e; };
for (const p of R) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const j of near.get((Math.floor(p.x / 64) + a) * 8192 + Math.floor(p.z / 64) + b) || []) if (j > p.i) { pairs++; if (!apart(p, R[j])) fail('lotes sobrepostos', `${p.tag} × ${where(R[j].tag, p.x, p.z)}`); }
let trees = 0, light = 0; for (const it of world.colliders.items) {
  if (it.seg) { for (const t of [0, .25, .5, .75, 1]) { const x = it.x0 + (it.x1 - it.x0) * t, z = it.z0 + (it.z1 - it.z0) * t; if (slack(x, z).walk < .45) { fail('colisor de parede perto demais da calçada', where(`tipo ${it.kind}`, x, z)); break; } } continue; }
  const s = slack(it.x, it.z); if (it.kind === WALL.TREE) { trees++; if (s.lane < 2.5) fail('árvore a menos de 2,5 m da pista', where('árvore', it.x, it.z)); } else { if (it.prop) light++; if (s.walk - it.r < .05) fail('objeto sobre a calçada ou a pista', where(it.prop?.kind || 'poste', it.x, it.z)); }
}
for (const [k, S] of Object.entries(city.props.sets)) for (let i = 0; i < S.data.length; i += 8) { const x = S.data[i], z = S.data[i + 2], s = slack(x, z), y = city.floor(x, z); if (s.lane < (S.props.length ? .5 : k === 'arbusto' ? 1 : 2.5)) fail('planta ou objeto junto à pista', where(k, x, z)); if (Math.abs(y - S.data[i + 1]) > .2) fail('objeto fora do chão', where(k, x, z)); if (S.data.slice(i, i + 8).some(v => !Number.isFinite(v))) fail('valor inválido', where(k, x, z)); }
for (const p of world.pois) if (!p.lot) fail('ponto do jogo sem fachada', p.id); else if (Math.hypot(p.lot.x - p.x, p.lot.z - p.z) > 130) fail('fachada longe do ponto', `${p.id} (${Math.round(Math.hypot(p.lot.x - p.x, p.lot.z - p.z))} m)`);
for (const m of city.missing) fail('marco sem lugar', m);
const sign = c => { let h = 2166136261; const add = v => { h = Math.imul(h ^ Math.round(v * 1000), 16777619) >>> 0; }; for (const b of c.buildings) { add(b.x); add(b.z); add(b.yaw); add(b.h); add(b.seed); } for (const S of Object.values(c.props.sets)) S.data.forEach(add); return h; };
const other = World.create(), a = sign(city), b = sign(other.city); if (a !== b) fail('não determinístico', `${a} ≠ ${b}`);

const plants = Object.entries(city.props.sets).filter(([, S]) => !S.props.length).map(([k, S]) => `${k} ${S.data.length / 8}`).join(', ');
console.log(`cidade: ${city.buildings.length} peças, ${world.colliders.items.length} colisores (${trees} árvores, ${light} quebráveis), ${pairs} pares testados, dados em ${Math.round(ms)} ms, assinatura ${a.toString(16)}\nplantas: ${plants}`);
for (const [rule, L] of Object.entries(errors)) { console.log(`FALHA ${rule}: ${L.length}`); for (const x of L.slice(0, 6)) console.log('  ', x); }
console.log(Object.keys(errors).length ? 'cidade com problemas' : 'cidade ok'); process.exitCode = Object.keys(errors).length ? 1 : 0;
