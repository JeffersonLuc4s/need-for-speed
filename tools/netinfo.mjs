// Relatório da malha viária: node tools/netinfo.mjs [--nodes] [--ways]
import { RoadNetwork } from '../src/world/network.js';
const t0 = performance.now(), n = new RoadNetwork(), ms = performance.now() - t0;
const km = n.edges.reduce((a, e) => a + e.len, 0) / 1000;
console.log(`nós ${n.nodes.length}, arestas ${n.edges.length}, ${km.toFixed(1)} km, ${ms.toFixed(0)} ms, desníveis ${n.overpasses.length}`);
const seen = new Set([0]), st = [0];
while (st.length) { const k = st.pop(); for (const ei of n.nodes[k].edges) { const o = n.other(n.edges[ei], k); if (!seen.has(o)) { seen.add(o); st.push(o); } } }
console.log('desconectados:', n.nodes.filter(x => !seen.has(x.idx)).map(x => x.id).join(', ') || 'nenhum');
console.log('pontas soltas:', n.nodes.filter(x => x.degree === 1).map(x => x.id).join(', ') || 'nenhuma');
const g = new Map(), cv = new Map();
for (const e of n.edges) {
  for (let i = 1; i < e.n; i++) { const s = Math.abs(e.y[i] - e.y[i - 1]) / (e.s[i] - e.s[i - 1]); if (!(g.get(e.way)?.s > s)) g.set(e.way, { s, x: e.x[i] | 0, z: e.z[i] | 0 }); }
  for (let i = 2; i < e.n - 2; i++) {
    let a = Math.atan2(e.tz[i + 1], e.tx[i + 1]) - Math.atan2(e.tz[i - 1], e.tx[i - 1]); a = Math.atan2(Math.sin(a), Math.cos(a));
    const r = (e.s[i + 1] - e.s[i - 1]) / Math.abs(a || 1e-6); if (!(cv.get(e.way)?.r < r)) cv.set(e.way, { r, x: e.x[i] | 0, z: e.z[i] | 0, half: e.half });
  }
}
const list = a => a.join(' | ') || 'nenhum';
console.log('rampas > 11%:', list([...g].filter(([, v]) => v.s > .11).map(([k, v]) => `${k} ${(v.s * 100).toFixed(0)}%@${v.x},${v.z}`)));
console.log('raio < meia-largura+4:', list([...cv].filter(([, v]) => v.r < v.half + 4).map(([k, v]) => `${k} R${v.r.toFixed(0)}@${v.x},${v.z}`)));
console.log('arestas < 45 m:', list(n.edges.filter(e => e.len < 45).map(e => `${e.id} ${e.len.toFixed(0)}m ${n.nodes[e.a].id}→${n.nodes[e.b].id}`)));
console.log('desnível baixo (<6 m):', list(n.overpasses.filter(o => o.gap < 6).map(o => `${o.upper}>${o.lower} ${o.gap.toFixed(1)}m@${o.x | 0},${o.z | 0}`)));
if (n.warnings.length) console.log('AVISOS:\n ' + n.warnings.join('\n '));
if (process.argv.includes('--nodes')) for (const x of n.nodes) console.log(x.id, x.x | 0, x.y.toFixed(1), x.z | 0, 'grau', x.degree);
if (process.argv.includes('--ways')) { const m = {}; for (const e of n.edges) m[e.way] = (m[e.way] || 0) + e.len; console.log(Object.entries(m).map(([k, v]) => `${k}: ${(v / 1000).toFixed(2)} km`).join('\n')); }
