// Colisões no plano: caixa orientada de cantos arredondados contra paredes/postes (com subpassos: não atravessa a 400 km/h) e entre veículos. Puro JS.
import { clamp, clamp01, segT } from '../core/math.js';
import { WALL } from '../world/colliders.js';
import { WORLD } from '../world/mapdata.js';

const ROUND = .35;      // raio dos cantos da carroceria (m)
const STRIDE = .3;      // avanço máximo entre testes (m) < ROUND: a varredura é contínua
const SPIN = .62;       // quanto do giro físico a batida transmite (arcade: não roda o carro por qualquer toque)
const found = []; const collect = it => { found.push(it); };
const hit = { px: 0, pz: 0, nx: 0, nz: 0, depth: 0, end: false }; // coordenadas locais: x = direita, z = frente
// [restituição, atrito] por tipo de parede
const FEEL = { [WALL.RAIL]: [.2, .06], [WALL.CONCRETE]: [.18, .09], [WALL.BARRIER]: [.25, .08], [WALL.FENCE]: [.15, .14], [WALL.TREE]: [.12, .1], [WALL.POLE]: [.12, .08], [WALL.BOUND]: [.3, .05] }, FEEL0 = [.18, .1];

/** Ponto do segmento × caixa interna (hx,hz). Preenche `hit`; devolve false se não toca. */
function boxSegment(hx, hz, ax, az, bx, bz) {
  // recorte do segmento pela caixa interna
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az; let inside = true;
  for (let k = 0; k < 4 && inside; k++) { const p = k === 0 ? -dx : k === 1 ? dx : k === 2 ? -dz : dz, q = k === 0 ? ax + hx : k === 1 ? hx - ax : k === 2 ? az + hz : hz - az; if (Math.abs(p) < 1e-9) { if (q < 0) inside = false; } else { const t = q / p; if (p < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; if (t0 > t1) inside = false; } }
  if (inside) { // fundo demais para o arredondamento: menor translação entre a normal da parede e as faces da caixa
    const l = Math.hypot(dx, dz) || 1; let mx = -dz / l, mz = dx / l, D = -(ax * mx + az * mz); if (D < 0) { mx = -mx; mz = -mz; D = -D; }
    const x0 = ax + dx * t0, x1 = ax + dx * t1, z0 = az + dz * t0, z1 = az + dz * t1; let best = hx * Math.abs(mx) + hz * Math.abs(mz) - D; hit.nx = mx; hit.nz = mz; hit.end = false;
    let o = hx - Math.min(x0, x1); if (o < best) { best = o; hit.nx = -1; hit.nz = 0; } o = hx + Math.max(x0, x1); if (o < best) { best = o; hit.nx = 1; hit.nz = 0; }
    o = hz - Math.min(z0, z1); if (o < best) { best = o; hit.nx = 0; hit.nz = -1; } o = hz + Math.max(z0, z1); if (o < best) { best = o; hit.nx = 0; hit.nz = 1; }
    hit.px = (x0 + x1) / 2; hit.pz = (z0 + z1) / 2; hit.depth = best + ROUND; return true;
  }
  let best = ROUND * ROUND, ok = false;
  for (let k = 0; k < 2; k++) { const px = k ? bx : ax, pz = k ? bz : az, qx = clamp(px, -hx, hx), qz = clamp(pz, -hz, hz), ex = qx - px, ez = qz - pz, d = ex * ex + ez * ez; if (d < best) { best = d; ok = true; hit.px = px; hit.pz = pz; hit.nx = ex; hit.nz = ez; hit.end = true; } }
  for (let k = 0; k < 4; k++) { const cx = k & 1 ? hx : -hx, cz = k & 2 ? hz : -hz, t = segT(cx, cz, ax, az, bx, bz); if (t <= 0 || t >= 1) continue; const px = ax + dx * t, pz = az + dz * t, ex = cx - px, ez = cz - pz, d = ex * ex + ez * ez; if (d < best) { best = d; ok = true; hit.px = px; hit.pz = pz; hit.nx = ex; hit.nz = ez; hit.end = false; } }
  if (!ok) return false; const d = Math.sqrt(best); if (d < 1e-6) { hit.nx = 0; hit.nz = -Math.sign(hit.pz || 1); } else { hit.nx /= d; hit.nz /= d; } hit.depth = ROUND - d; return true;
}

/** Avança o carro por vel·dt resolvendo contatos com o cenário. */
export function moveAndCollide(v, world, dt) {
  const S = v.spec, dx = v.vel[0] * dt, dz = v.vel[2] * dt, dist = Math.sqrt(dx * dx + dz * dz), ex = S.width / 2, ez = S.length / 2, y = v.pos[1];
  found.length = 0; world.colliders.query(v.pos[0] + dx / 2, v.pos[2] + dz / 2, Math.sqrt(ex * ex + ez * ez) + dist / 2 + .1, y + .35, y + Math.min(1.1, S.height), collect);
  if (v._scrapeT > 0) v._scrapeT -= dt; if (v._hitT > 0) v._hitT -= dt; else v._hitT = 0;
  if (!found.length) { v.pos[0] += dx; v.pos[2] += dz; }
  else {
    const n = Math.min(24, Math.max(1, Math.ceil(dist / STRIDE))), h = dt / n;
    for (let k = 0; k < n; k++) {
      v.pos[0] += v.vel[0] * h; v.pos[2] += v.vel[2] * h;
      for (let pass = 0; pass < 2; pass++) { let any = false; for (let i = 0; i < found.length; i++) { const it = found[i]; if (it && touch(v, it, ex, ez)) { any = true; if (it.prop && it.prop.breakable) smash(v, it, world, i); else respond(v, it); } } if (!any) break; }
    }
    found.length = 0;
  }
  const M = 6, x0 = WORLD.minX + M, x1 = WORLD.maxX - M, z0 = WORLD.minZ + M, z1 = WORLD.maxZ - M;
  if (v.pos[0] < x0) { v.pos[0] = x0; v.vel[0] = Math.abs(v.vel[0]) * .2; } else if (v.pos[0] > x1) { v.pos[0] = x1; v.vel[0] = -Math.abs(v.vel[0]) * .2; }
  if (v.pos[2] < z0) { v.pos[2] = z0; v.vel[2] = Math.abs(v.vel[2]) * .2; } else if (v.pos[2] > z1) { v.pos[2] = z1; v.vel[2] = -Math.abs(v.vel[2]) * .2; }
}

let C = { x: 0, z: 0, nx: 0, nz: 0, depth: 0 }; // contato em coordenadas do mundo
function touch(v, it, ex, ez) {
  const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), hx = ex - ROUND, hz = ez - ROUND, X = v.pos[0], Z = v.pos[2];
  if (it.seg) {
    const a = it.x0 - X, b = it.z0 - Z, c = it.x1 - X, d = it.z1 - Z, ax = -a * fz + b * fx, az = a * fx + b * fz, bx = -c * fz + d * fx, bz = c * fx + d * fz;
    if (Math.min(ax, bx) > ex || Math.max(ax, bx) < -ex || Math.min(az, bz) > ez || Math.max(az, bz) < -ez || !boxSegment(hx, hz, ax, az, bx, bz) || hit.depth <= 0) return false;
    if (Math.abs(hit.nz) > .7) { // quina de parede pegando só a ponta do para-choque: desvia em vez de parar
      const lo = Math.min(ax, bx), hi = Math.max(ax, bx), over = lo > 0 ? ex - lo : hi < 0 ? ex + hi : 9; if (over < ex * .85) { const s = lo > 0 ? -1 : 1, z = hit.nz * .5, l = Math.hypot(1, z); hit.nx = s / l; hit.nz = z / l; hit.depth = Math.min(hit.depth, over); }
    }
  } else {
    const a = it.x - X, b = it.z - Z, cx = -a * fz + b * fx, cz = a * fx + b * fz, qx = clamp(cx, -hx, hx), qz = clamp(cz, -hz, hz); let nx = qx - cx, nz = qz - cz; const d = Math.hypot(nx, nz), R = ROUND + it.r; if (d >= R) return false;
    if (d < 1e-5) { nx = cx > 0 ? -1 : 1; nz = 0; hit.depth = R + hx - Math.abs(cx); } else { nx /= d; nz /= d; hit.depth = R - d; if (Math.abs(nz) > .5 && Math.abs(cx) > ex * .25) { nx = (cx > 0 ? -1 : 1) * Math.max(Math.abs(nx), .85); const l = Math.hypot(nx, nz); nx /= l; nz /= l; } }
    hit.nx = nx; hit.nz = nz; hit.px = cx + nx * it.r; hit.pz = cz + nz * it.r;
  }
  C.nx = -hit.nx * fz + hit.nz * fx; C.nz = hit.nx * fx + hit.nz * fz; C.x = X - hit.px * fz + hit.pz * fx; C.z = Z + hit.px * fx + hit.pz * fz; C.depth = hit.depth; return true;
}

function smash(v, it, world, i) {
  found[i] = null; const keep = clamp(world.hitProp(it.prop, v) ?? .95, .3, 1); v.vel[0] *= keep; v.vel[2] *= keep; v.yawRate += (v.id * 7 + it.id & 1 ? 1 : -1) * (1 - keep) * .8; v.emit({ type: 'prop', prop: it.prop });
}

function respond(v, it) {
  const S = v.spec, feel = FEEL[it.kind] || FEEL0, { nx, nz } = C; v.pos[0] += nx * (C.depth + .002); v.pos[2] += nz * (C.depth + .002);
  const rx = C.x - v.pos[0], rz = C.z - v.pos[2], cx = v.vel[0] + v.yawRate * rz, cz = v.vel[2] - v.yawRate * rx, vn = cx * nx + cz * nz, tx = -nz, tz = nx, vt = v.vel[0] * tx + v.vel[2] * tz; v.scraping = 1;
  if (vn < 0) {
    const im = 1 / S.mass, ii = SPIN / S.inertia, arm = rz * nx - rx * nz, e = vn < -4 ? feel[0] : 0, J = -(1 + e) * vn / (im + arm * arm * ii), before = Math.hypot(v.vel[0], v.vel[2]);
    v.vel[0] += J * im * nx; v.vel[2] += J * im * nz; v.yawRate = clamp(v.yawRate + arm * J * ii, -2.6, 2.6);
    const ft = Math.min(feel[1] * J * im, Math.abs(vt) * .5) * Math.sign(vt); v.vel[0] -= tx * ft; v.vel[2] -= tz * ft;
    // raspão: devolve ao longo da parede parte do que a normal tirou
    const give = .34 * (1 - Math.min(1, -vn / (before + .1) / .66)); if (vn < -1 && give > 0) { const now = Math.hypot(v.vel[0], v.vel[2]), add = Math.min(-vn * give, Math.max(0, before * .97 - now)) * Math.sign(vt); v.vel[0] += tx * add; v.vel[2] += tz * add; }
    if (vn < -1.6 && v._hitT <= 0) { v._hitT = .09; v.damage = clamp01(v.damage + Math.max(0, -vn - 2.5) * .006); v.emit({ type: 'hit', impulse: -vn, x: C.x, y: v.pos[1] + .5, z: C.z, nx, nz, kind: it.kind }); v._sF *= .6; v._sR *= .6; return; }
  }
  if (Math.abs(vt) > 3 && v._scrapeT <= 0) { v._scrapeT = .035; v.emit({ type: 'hit', impulse: Math.max(.2, -vn), x: C.x, y: v.pos[1] + .45, z: C.z, nx, nz, kind: it.kind, scrape: true, speed: Math.abs(vt) }); }
}

// ---------- veículo × veículo ----------
const invM = v => v.frozen ? 0 : 1 / v.spec.mass, invI = v => v.frozen ? 0 : .6 / (v.spec.inertia || v.spec.mass * (v.spec.length ** 2 + v.spec.width ** 2) / 12);
/** Soma em `acc` os cantos de b dentro de a. */
const acc = { x: 0, z: 0, n: 0 };
function corners(a, b, afx, afz, bfx, bfz) {
  const bx = b.spec.width / 2, bz = b.spec.length / 2, ax = a.spec.width / 2 + .02, az = a.spec.length / 2 + .02;
  for (let k = 0; k < 4; k++) { const p = k & 1 ? bx : -bx, q = k & 2 ? bz : -bz, X = b.pos[0] - p * bfz + q * bfx, Z = b.pos[2] + p * bfx + q * bfz, dx = X - a.pos[0], dz = Z - a.pos[2]; if (Math.abs(-dx * afz + dz * afx) <= ax && Math.abs(dx * afx + dz * afz) <= az) { acc.x += X; acc.z += Z; acc.n++; } }
}
export function resolvePairs(vs, dt) {
  const n = vs.length;
  for (let i = 0; i < n; i++) {
    const a = vs[i], ra = a.spec.length * .5 + a.spec.width * .25;
    for (let j = i + 1; j < n; j++) {
      const b = vs[j], dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2], R = ra + b.spec.length * .5 + b.spec.width * .25;
      if (dx > R || dx < -R || dz > R || dz < -R || Math.abs(a.pos[1] - b.pos[1]) > 1.4) continue; pair(a, b, dx, dz, dt);
    }
  }
}
function pair(a, b, dx, dz, dt) {
  const ma = invM(a), mb = invM(b); if (ma + mb === 0) return;
  const afx = -Math.sin(a.yaw), afz = -Math.cos(a.yaw), bfx = -Math.sin(b.yaw), bfz = -Math.cos(b.yaw), aw = a.spec.width / 2, al = a.spec.length / 2, bw = b.spec.width / 2, bl = b.spec.length / 2, rvx = b.vel[0] - a.vel[0], rvz = b.vel[2] - a.vel[2];
  let best = 1e9, nx = 0, nz = 0, depth = 0;
  for (let k = 0; k < 4; k++) { // eixos separadores: frente e lado de cada caixa; desconta o avanço do último passo para escolher a face certa
    const ux = k === 0 ? afx : k === 1 ? -afz : k === 2 ? bfx : -bfz, uz = k === 0 ? afz : k === 1 ? afx : k === 2 ? bfz : bfx, D = dx * ux + dz * uz;
    const ea = al * Math.abs(afx * ux + afz * uz) + aw * Math.abs(-afz * ux + afx * uz), eb = bl * Math.abs(bfx * ux + bfz * uz) + bw * Math.abs(-bfz * ux + bfx * uz), o = ea + eb - Math.abs(D); if (o <= 0) return;
    const score = o - Math.min(o * .9, Math.abs(rvx * ux + rvz * uz) * dt * 1.5); if (score < best - 1e-4) { best = score; depth = o; const s = D < 0 ? -1 : 1; nx = ux * s; nz = uz * s; }
  }
  acc.x = acc.z = acc.n = 0; corners(a, b, afx, afz, bfx, bfz); corners(b, a, bfx, bfz, afx, afz);
  const px = acc.n ? acc.x / acc.n : a.pos[0] + dx * .5, pz = acc.n ? acc.z / acc.n : a.pos[2] + dz * .5, sum = ma + mb, push = Math.max(0, depth - .015) * .45 / sum;
  a.pos[0] -= nx * push * ma; a.pos[2] -= nz * push * ma; b.pos[0] += nx * push * mb; b.pos[2] += nz * push * mb;
  const rax = px - a.pos[0], raz = pz - a.pos[2], rbx = px - b.pos[0], rbz = pz - b.pos[2];
  const vx = b.vel[0] + b.yawRate * rbz - a.vel[0] - a.yawRate * raz, vz = b.vel[2] - b.yawRate * rbx - a.vel[2] + a.yawRate * rax, vn = vx * nx + vz * nz, tx = -nz, tz = nx, vt = vx * tx + vz * tz;
  a._bumpT = b._bumpT = .25; // empurrado: larga o freio de estacionamento
  if (vn < 0) {
    const ia = invI(a), ib = invI(b), ca = raz * nx - rax * nz, cb = rbz * nx - rbx * nz, e = vn < -3 ? .22 : 0, J = -(1 + e) * vn / (sum + ca * ca * ia + cb * cb * ib), F = clamp(-vt / (sum * 3), -.16 * J, .16 * J);
    const jx = nx * J + tx * F, jz = nz * J + tz * F;
    a.vel[0] -= jx * ma; a.vel[2] -= jz * ma; b.vel[0] += jx * mb; b.vel[2] += jz * mb;
    a.yawRate = clamp(a.yawRate - (raz * jx - rax * jz) * ia, -2.8, 2.8); b.yawRate = clamp(b.yawRate + (rbz * jx - rbx * jz) * ib, -2.8, 2.8);
    bump(a, b, -vn, J * ma, px, pz, -nx, -nz); bump(b, a, -vn, J * mb, px, pz, nx, nz);
  }
  if (Math.abs(vt) > 4) { scrape(a, b, vt, px, pz, -nx, -nz); scrape(b, a, vt, px, pz, nx, nz); }
}
function bump(v, other, vn, dv, x, z, nx, nz) {
  if (vn < 1.2 || v._hitT > 0) return; v._hitT = .1; if (dv > 7 && v.vel[1] < 3) v.vel[1] += Math.min(2.6, (dv - 7) * .22);
  v.damage = clamp01((v.damage || 0) + Math.max(0, dv - 2) * .007); v.events.push({ type: 'hit', impulse: vn, other, x, y: v.pos[1] + .5, z, nx, nz, dv });
}
function scrape(v, other, vt, x, z, nx, nz) { if (v._scrapeT > 0 || v.events.length > 40) return; v._scrapeT = .05; v.events.push({ type: 'hit', impulse: .3, other, x, y: v.pos[1] + .5, z, nx, nz, scrape: true, speed: Math.abs(vt) }); }
