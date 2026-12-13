// Visual de um carro: junta carroceria, rodas, materiais e textura; escolhe o nível de detalhe e enfileira os desenhos.
import { m4, mMul, mFromYawNormal, hexToLinear, clamp, clamp01 } from '../core/math.js';
import { defaultCustom } from './catalog.js';
import { specOf } from './models/dims.js';
import { buildCar } from './models/body.js';
import { addons } from './models/addons.js';
import { applyKit } from './models/kits.js';
import { Geo } from './models/geo.js';
import { swatchUV } from './models/atlas.js';
import { wheelMeshes, wheelX, addWheel, rimDesign, rimRadius } from './wheels.js';
import { paintBody, detailCanvas, bodyTexKey } from './vinyls.js';

const KIT = ['bumperF', 'bumperR', 'skirts', 'spoiler', 'hood', 'roof', 'exhaust', 'mirrors'], IDLE_LIMIT = 24, BLUR_RATE = 34, NO_SHADOW = { castShadow: false }, PLAIN = undefined;
/** Altura do rebaixamento por nível (m). */
export const RIDE_DROP = [0, .022, .042, .062];

/** Recursos por renderizador, com contagem de uso: instâncias iguais dividem malhas e texturas. */
class Store {
  constructor(r) { this.r = r; this.map = new Map(); this.tick = 0; this.detail = r.createTexture(detailCanvas(512)); }
  get(key, make, free) { let e = this.map.get(key); if (!e) { e = { v: make(), n: 0, free }; this.map.set(key, e); } e.n++; e.t = ++this.tick; return e.v; }
  drop(key) { const e = this.map.get(key); if (!e) return; e.n--; let idle = 0; for (const x of this.map.values()) if (x.n <= 0) idle++; while (idle > IDLE_LIMIT) { let k = null, o = null; for (const [q, x] of this.map) if (x.n <= 0 && (!o || x.t < o.t)) { o = x; k = q; } o.free(o.v); this.map.delete(k); idle--; } }
}
const stores = new WeakMap(), storeOf = r => { let s = stores.get(r); if (!s) stores.set(r, s = new Store(r)); return s; };
const freeMeshes = r => o => { for (const k in o.mesh) r.deleteMesh(o.mesh[k]); };

/** Dados de malha de um carro (puro; roda no Node). lod 0 cheio, 1 médio, 2 simples (tudo em uma malha de lataria + luzes). */
export function carMeshData(carId, parts, lod) {
  const S = applyKit(specOf(carId), parts), B = buildCar(S, { lod }); addons(B, parts); const G = B.G; let keep;
  if (lod === 2) { // junta plásticos, vidros e rodas na malha da lataria, usando amostras escuras da textura
    const black = swatchUV('black'), silver = swatchUV('silver'), P = G.to('paint').c; for (const k of ['dark', 'glass', 'chrome', 'lens']) { const c = G.g[k]; if (!c) continue; const uv = k === 'chrome' ? silver : black, b = P.r.length; for (let i = 0; i < c.r.length; i++) { P.p.push(c.p[i * 3], c.p[i * 3 + 1], c.p[i * 3 + 2]); P.n.push(c.n[i * 3], c.n[i * 3 + 1], c.n[i * 3 + 2]); P.c.push(1, 1, 1, c.c[i * 4 + 3]); P.u.push(...uv); P.r.push(5); } for (const i of c.i) P.i.push(i + b); for (const i of c.i1) P.i1.push(i + b); }
    const W = new Geo(); W.mir = false; W.to('w'); for (let i = 0; i < 2; i++) addWheel(W, { d: { ...rimDesign(S, 0), n: 0 }, R: S.wheel.r, w: S.wheel.w, rim: rimRadius(S, 0), color: [.3, .3, .32], lod: 2, at: [wheelX(S, i), S.wheel.r, (i ? 1 : -1) * S.wb / 2] }); const c = W.c, b = P.r.length; for (let i = 0; i < c.r.length; i++) { const l = Math.hypot(c.p[i * 3 + 1] - S.wheel.r, c.p[i * 3 + 2] - Math.sign(c.p[i * 3 + 2]) * S.wb / 2); P.p.push(c.p[i * 3], c.p[i * 3 + 1], c.p[i * 3 + 2]); P.n.push(c.n[i * 3], c.n[i * 3 + 1], c.n[i * 3 + 2]); P.c.push(1, 1, 1, 1); P.u.push(...(l < rimRadius(S, 0) * .9 ? silver : black)); P.r.push(5); } for (const i of c.i1) P.i.push(i + b); keep = ['paint', 'head', 'tail', 'sirR', 'sirB'];
  }
  return { groups: G.finish(B.box, keep), anchors: B.anchors, S };
}

export class CarVisual {
  /** opts.tex: lado da textura da lataria (padrão 1024; 2048 para o carro do jogador e a garagem). opts.solo: só o detalhe cheio (garagem). */
  constructor(renderer, carId, custom, opts = {}) {
    this.r = renderer; this.store = storeOf(renderer); this.carId = carId; this.opts = opts; this.keys = []; this.matrix = m4(); this.base = m4(); this.local = m4(); this.mW = [m4(), m4(), m4()]; this.tmp = m4(); this.spin = 0;
    this.mat = { paint: { color: [1, 1, 1], metallic: 0, roughness: .4, clearcoat: 1, flake: 0, pearl: null, emissive: [0, 0, 0], opacity: 1, map: null }, dark: { color: [1, 1, 1], metallic: 0, roughness: .72, clearcoat: 0, map: this.store.detail }, chrome: { color: [.92, .92, .94], metallic: 1, roughness: .16, clearcoat: 0 }, wheel: { color: [1, 1, 1], metallic: .82, roughness: .3, clearcoat: .25 }, glass: { color: [.012, .014, .016], metallic: 0, roughness: .06, clearcoat: 1, opacity: .6 }, glassFar: { color: [.012, .014, .016], metallic: 0, roughness: .06, clearcoat: 1, opacity: .94 }, lens: { color: [.75, .8, .85], metallic: 0, roughness: .04, clearcoat: 1, opacity: .13 }, head: { color: [.7, .72, .75], metallic: .4, roughness: .2, clearcoat: 1, emissive: [0, 0, 0] }, tail: { color: [.32, .008, .01], metallic: 0, roughness: .22, clearcoat: 1, emissive: [0, 0, 0] }, rev: { color: [.8, .8, .8], metallic: 0, roughness: .3, clearcoat: 0, emissive: [1.6, 1.6, 1.5] }, sirR: { color: [.4, .01, .01], roughness: .2, clearcoat: 1, emissive: [0, 0, 0] }, sirB: { color: [.01, .03, .5], roughness: .2, clearcoat: 1, emissive: [0, 0, 0] }, neon: { color: [0, 0, 0], roughness: 1, emissive: [0, 0, 0], additive: true, opacity: 1, map: null } };
    this.haloP = [0, 0, 0]; this.up = UP; this.yaw = 0; this.glow = { pos: [0, 0, 0], color: [0, 0, 0], radius: 3.4 }; this.glow2 = { pos: [0, 0, 0], color: [0, 0, 0], radius: 3.4 }; this.setCustom(custom || defaultCustom(carId));
  }
  setCustom(custom) {
    const spec = specOf(this.carId), c = this.custom = { ...defaultCustom(this.carId), ...custom }; if (spec.color) { c.paint = { type: 'solida', color: spec.color }; c.plate = spec.placa; } const R = this.r, parts = {}, old = this.keys; for (const k of KIT) parts[k] = c[k] || 0; this.keys = []; const pk = this.carId + '|' + KIT.map(k => parts[k]).join('.'), take = (key, make, free) => { this.keys.push(key); return this.store.get(key, make, free); };
    const solo = this.opts.solo, full = a => solo ? [a[0], a[0], a[0]] : a; this.body = full((solo ? [0] : [0, 1, 2]).map(lod => take('b' + lod + pk, () => { const d = carMeshData(this.carId, parts, lod), mesh = {}; for (const k in d.groups) mesh[k] = R.createMesh(d.groups[k]); return { mesh, anchors: d.anchors, S: d.S }; }, freeMeshes(R))));
    const S = this.S = this.body[0].S, wk = this.carId + '|' + [c.rims, c.rimColor, c.rimSize, parts.skirts].join(); this.wheel = full((solo ? [[0, 0]] : [[0, 0], [1, 0], [0, 1]]).map(([lod, blur]) => take('w' + lod + blur + wk, () => { const d = wheelMeshes(S, c, lod, !!blur); return { mesh: { front: R.createMesh(d.front), rear: R.createMesh(d.rear) } }; }, freeMeshes(R)).mesh));
    const size = this.opts.tex || (R.opts?.quality === 'baixa' ? 512 : 1024), M = this.mat, p = c.paint || {}; M.paint.map = take('t' + size + bodyTexKey(this.carId, c), () => R.createTexture(paintBody(S, c, size)), t => R.deleteTexture(t)); for (const k of old) this.store.drop(k);
    const t = p.type || 'metalica', P = M.paint; P.color = hexToLinear(p.color || '#b8bcc4'); P.metallic = { solida: 0, metalica: .45, perolada: .3, fosca: .1, cromada: 1 }[t] ?? .45; P.roughness = this.rough = { solida: .38, metalica: .34, perolada: .3, fosca: .78, cromada: .07 }[t] ?? .34; P.clearcoat = this.coat = t === 'fosca' ? 0 : t === 'cromada' ? .4 : 1; P.flake = t === 'metalica' ? .6 : t === 'perolada' ? .35 : 0; P.pearl = t === 'perolada' ? hexToLinear(p.color2 || '#ffffff').map((x, i) => P.color[i] + (x - P.color[i]) * .6) : null;
    M.glass.opacity = .42 + .55 * clamp01(c.tint ?? .35); this.headColor = hexToLinear(c.headlight || '#fff4dc'); this.neon = c.neon ? hexToLinear(c.neon) : null; this.drop = RIDE_DROP[c.rideHeight || 0] + (S.drop || 0); this.anchors = this.body[0].anchors; return this;
  }
  draw(v, o = PLAIN) {
    const S = this.S, R = this.r, M = this.mat, d = o?.distance ?? 0, lod = d > 120 ? 2 : d > 35 ? 1 : 0, body = this.body[lod].mesh, W = v.wheels, n = v.normal, up = n || UP, B = this.base; mFromYawNormal(B, v.pos[0], v.pos[1], v.pos[2], v.yaw, up[0], up[1], up[2]);
    let heave = 0; if (W) { for (let i = 0; i < 4; i++) heave += clamp(W[i].susp || 0, -.07, .07); heave *= .25; } if (heave < 0 && v.onGround === false) heave = 0;
    const cx = Math.cos(v.pitch || 0), sx = Math.sin(v.pitch || 0), cz = Math.cos(v.roll || 0), sz = Math.sin(v.roll || 0), L = this.local, rc = .32, ty = rc - this.drop - heave; // Rx(pitch)·Rz(roll) em torno do eixo de rolagem
    L[0] = cz; L[1] = cx * sz; L[2] = sx * sz; L[4] = -sz; L[5] = cx * cz; L[6] = sx * cz; L[8] = 0; L[9] = -sx; L[10] = cx; L[12] = sz * rc; L[13] = ty - cx * cz * rc; L[14] = -sx * cz * rc; mMul(this.matrix, B, L);
    const lights = o?.lights ?? 0, brake = o?.brake ?? (v.controls?.brake > .05), head = M.head.emissive, tail = M.tail.emissive, h = this.headColor, tk = .04 + lights * .55 + (brake ? 2.6 : 0); for (let i = 0; i < 3; i++) head[i] = h[i] * lights * 3.2; tail[0] = tk; tail[1] = tk * .035; tail[2] = tk * .03; const dm = clamp01(v.damage || 0); M.paint.roughness = this.rough + dm * .25; M.paint.clearcoat = this.coat * (1 - dm * .6);
    if (!o?.hideBody) {
      const m = this.matrix; R.draw(body.paint, m, M.paint); if (body.head) R.draw(body.head, m, M.head, NO_SHADOW); if (body.tail) R.draw(body.tail, m, M.tail, NO_SHADOW);
      if (lod < 2) { R.draw(body.dark, m, M.dark); if (body.chrome) R.draw(body.chrome, m, M.chrome, NO_SHADOW); if (body.lens) R.draw(body.lens, m, M.lens, NO_SHADOW); if (body.glass) R.draw(body.glass, m, lod ? M.glassFar : M.glass, NO_SHADOW); if (body.rev && (o?.reverse || v.gear === -1)) R.draw(body.rev, m, M.rev, NO_SHADOW); }
      if (body.sirR) { const on = o?.siren, t = (o?.time || 0) * 2.6, a = on && (t % 1) < .5 && (t * 6 % 1) < .6 ? 9 : 0, b = on && (t % 1) >= .5 && (t * 6 % 1) < .6 ? 9 : 0; M.sirR.emissive[0] = a; M.sirR.emissive[1] = a * .03; M.sirB.emissive[2] = b; M.sirB.emissive[1] = b * .12; R.draw(body.sirR, m, M.sirR, NO_SHADOW); R.draw(body.sirB, m, M.sirB, NO_SHADOW); }
      if (this.neon && lod < 2) { this.yaw = v.yaw; this.up = up; this.drawNeon(m); }
    }
    if (lod < 2) {
      const r = S.wheel.r, spinRate = W ? Math.abs(W[0].spinRate || 0) : 0, w = this.wheel[lod ? 1 : spinRate > BLUR_RATE ? 2 : 0], x = wheelX(S, 0), z = S.wb / 2, air = v.onGround === false;
      for (let i = 0; i < 2; i++) R.draw(w.front, this.place(this.mW[i], i ? x : -x, r + (air && W ? clamp(W[i].susp || 0, -.09, 0) : 0), -z, W ? W[i].steer || 0 : 0, W ? W[i].spin || 0 : 0, i ? 1 : -1), M.wheel); R.draw(w.rear, this.place(this.mW[2], 0, r + (air && W ? clamp(W[2].susp || 0, -.09, 0) : 0), z, 0, W ? W[2].spin || 0 : 0, 1), M.wheel);
    }
  }
  /** Matriz da roda: base · T · Ry(esterço) · Rx(−giro) · (meia-volta no lado esquerdo). spin positivo = rolar para a frente (−Z). */
  place(o, x, y, z, steer, spin, side) {
    const L = this.tmp, c = Math.cos(steer), s = Math.sin(steer), a = -spin, ca = Math.cos(a), sa = Math.sin(a), k = side; // colunas de Ry(steer)·Rx(a) com X e Z invertidos se k = −1
    L[0] = c * k; L[1] = 0; L[2] = -s * k; L[3] = 0; L[4] = s * sa; L[5] = ca; L[6] = c * sa; L[7] = 0; L[8] = s * ca * k; L[9] = -sa * k; L[10] = c * ca * k; L[11] = 0; L[12] = x; L[13] = y; L[14] = z; L[15] = 1; return mMul(o, this.base, L);
  }
  drawNeon(m) {
    const B = this.base, n = this.neon, S = this.S, k = 2.2; let g; for (let j = 0; j < 2; j++) { const z = (j ? .38 : -.38) * S.wb; g = j ? this.glow2 : this.glow; g.pos[0] = m[8] * z + m[12] + m[4] * .12; g.pos[1] = m[9] * z + m[13] + m[5] * .12; g.pos[2] = m[10] * z + m[14] + m[6] * .12; for (let i = 0; i < 3; i++) g.color[i] = n[i] * k; this.r.addLight(g); } g = this.haloP; for (let i = 0; i < 3; i++) g[i] = B[12 + i]; this.r.addGroundLight?.('halo', g, this.yaw, S.wb * 1.95, S.track * 1.75, this.up, n, 1.5);
  }
  dispose() { for (const k of this.keys) this.store.drop(k); this.keys = []; }
}
const UP = [0, 1, 0];
/** Constrói de antemão as malhas de uma lista de carros (evita engasgo quando o tráfego aparece). Devolve os visuais prontos. */
export const preloadCars = (renderer, ids) => ids.map(id => new CarVisual(renderer, id));
