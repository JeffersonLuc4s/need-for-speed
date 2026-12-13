// Garagem 3D: fundo vivo dos menus. Três palcos (garagem, loja, lista), câmera orbital com foco por peça e iluminação de estúdio.
import { m4, mTranslation, clamp, damp, DEG, TAU } from '../core/math.js';
import { Camera } from '../gfx/camera.js';
import { CarVisual } from './carvisual.js';
import { carDims, specOf } from './models/dims.js';
import { garageRoom, shopRoom, listRoom, wallSheet, floorSheet } from './models/rooms.js';

const OX = 4600, OY = 300; // longe da cidade: o alcance curto da câmera descarta o mundo inteiro
const light = (x, y, z, color, radius) => ({ rel: [x, y, z], pos: [OX + x, OY + y, z], color, radius });
const ENV = { name: 'Garagem', night: 1, skyGlow: [0, 0, 0], fogColor: [.01, .01, .014], fogDensity: 0, clouds: 0, stars: 0, wet: 0, rain: 0 };
const STAGES = {
  garagem: { room: garageRoom, floor: 'epoxi', reflect: .6, glow: 3.4, yaw: 38, lights: .32,
    env: { ...ENV, sunDir: [.35, .88, -.42], sunColor: [.42, .43, .45], ambientSky: [.22, .23, .255], ambientGround: [.1, .097, .095], skyTop: [.16, .17, .19], skyHorizon: [.1, .1, .11], exposure: 1.12, bloom: .75, grade: { tint: [1.03, 1, .97], contrast: 1.1, saturation: 1.08, lift: [.002, .003, .006] } },
    lamps: [light(-3.4, 3.7, -2.6, [3.2, 3.4, 3.5], 9), light(3.4, 3.7, -2.6, [3.2, 3.4, 3.5], 9), light(0, 3.8, 3.4, [2.8, 3, 3.1], 9), light(0, 2.9, 5.9, [4.5, .5, .4], 7), light(6.3, 2.2, 1, [4, 2.4, 1.1], 6)] },
  loja: { room: shopRoom, floor: 'estudio', reflect: .75, glow: 4.4, yaw: 38, spin: .12, lights: .6,
    env: { ...ENV, sunDir: [.3, .92, -.3], sunColor: [.75, .73, .7], ambientSky: [.34, .34, .355], ambientGround: [.13, .12, .115], skyTop: [.2, .2, .21], skyHorizon: [.08, .075, .07], exposure: 1.05, bloom: .7, grade: { tint: [1.02, 1, .98], contrast: 1.1, saturation: 1.06, lift: [0, 0, 0] } },
    lamps: [light(0, 4.4, 0, [2.6, 2.6, 2.7], 9), light(-5, 2.4, -4, [5, 3.4, 2], 9), light(5, 2.4, -4, [5, 3.4, 2], 9), light(0, 2.4, 6, [4, 4.6, 6], 9)] },
  lista: { room: listRoom, floor: 'estudio', reflect: .9, glow: 4.6, yaw: 23, lights: 1,
    env: { ...ENV, sunDir: [.1, .8, .62], sunColor: [.5, .4, .42], ambientSky: [.075, .085, .12], ambientGround: [.05, .03, .03], skyTop: [.02, .022, .03], skyHorizon: [.03, .012, .012], exposure: 1.25, bloom: 1.05, grade: { tint: [1, .99, 1.03], contrast: 1.16, saturation: 1.1, lift: [.002, .001, .006] } },
    lamps: [light(-1.6, 3.6, 4.6, [14, 1.5, 1.3], 11), light(-5.4, 2.6, -1, [3, 5.4, 11], 10), light(5.4, 2.6, -1, [3, 5.4, 11], 10), light(0, 4.6, -3.4, [5.5, 5.3, 5], 9)] },
};
// foco: ângulo (graus a partir da frente, para a direita do carro), altura, distância em comprimentos de carro, alvo { x, y, z } em frações das medidas
const FOCUS = { geral: [38, 10, 1.22, 0, .4, 0], frente: [24, 7, .82, 0, .4, -.3], traseira: [154, 9, .84, 0, .42, .3], lateral: [88, 6, 1.12, 0, .4, 0], roda: [66, 4, .5, .42, .24, -.29], capo: [22, 27, .72, 0, .6, -.26], spoiler: [148, 17, .68, 0, .72, .34], neon: [56, 4, 1.02, 0, .16, 0], motor: [14, 33, .62, 0, .58, -.28], interior: [72, 15, .48, .1, .7, .04] };
const WIDE = { geral: .75, lateral: 1, frente: .7, traseira: .7, neon: .9 }, lerp = (a, b, t) => a + (b - a) * t; // quanto a câmera recua quando a interface ocupa parte da tela
const NOFLAGS = { castShadow: false, envmap: true }, FLOORF = { castShadow: false, reflect: false, envmap: true };

export class Showroom {
  constructor(renderer) {
    this.r = renderer; this.cam = new Camera(); this.cam.fov = 30; this.cam.near = .12; this.cam.far = 60; this.stage = 'garagem'; this.rooms = {}; this.carId = null; this.visual = null; this.time = 0; this.part = 'geral'; this.frame = [.5, .5]; this.fade = 1; this.idle = 0; this.spin = 0;
    this.yaw = this.tYaw = 38 * DEG; this.pitch = this.tPitch = 10 * DEG; this.dist = this.tDist = 1.22; this.zoomK = this.tZoom = 1; this.at = [0, .5, 0]; this.tAt = [0, .5, 0]; this.fx = this.fy = 0;
    this.car = { pos: [OX, OY, 0], yaw: 0, pitch: 0, roll: 0, normal: [0, 1, 0], wheels: [0, 1, 2, 3].map(i => ({ steer: i < 2 ? -.32 : 0, spin: .4, spinRate: 0, susp: 0 })), controls: { brake: 0 }, gear: 1, damage: 0, onGround: true }; this.opts = { lights: .3, brake: false, reverse: false, siren: 0, time: 0, distance: 0 };
    this.ground = { y: OY, n: [0, 1, 0] }; this.view = { time: 0, fade: 0, focus: [OX, OY + .7, 0], ground: this.ground }; this.matRoom = m4(); this.matDisc = m4(); this.matHaloM = m4(); mTranslation(this.matRoom, OX, OY, 0); this.glowC = [0, 0, 0]; this.gp = [0, 0, 0]; this.gd = [0, 0, 0];
  }
  async load() {
    const r = this.r, n = r.opts?.quality === 'baixa' ? 1024 : 2048; this.sheet = r.createTexture(wallSheet(n)); this.floors = { epoxi: r.createTexture(floorSheet(n / 2, 'epoxi'), { repeat: true }), estudio: r.createTexture(floorSheet(n / 2, 'estudio'), { repeat: true }) };
    const mesh = this._room('garagem'); this.floorMesh = r.createMesh(floorData(12, 0)); this.discMesh = r.createMesh(floorData(3.3, 1)); this.haloMesh = r.createMesh(floorData(1, 2));
    this.matSheet = { color: [1, 1, 1], roughness: .78, map: this.sheet }; this.matCity = { color: [0, 0, 0], roughness: .2, clearcoat: .6, map: this.sheet }; this.matBake = { color: [0, 0, 0], roughness: .6, clearcoat: .15, emissive: [1, 1, 1] }; this.matGlow = { color: [0, 0, 0], roughness: 1, emissive: [3, 3, 3] }; this.matHalo = { color: [0, 0, 0], roughness: 1, clearcoat: 0, additive: true, opacity: .02, emissive: [0, 0, 0] }; this.matFloor = { color: [1, 1, 1], roughness: .34, clearcoat: .35, map: null, reflect: .6 }; return mesh;
  }
  _room(name) { let o = this.rooms[name]; if (!o) { const d = STAGES[name].room(), mesh = {}; for (const k in d.mesh) mesh[k] = this.r.createMesh(d.mesh[k]); o = this.rooms[name] = { mesh, half: d.half, lift: d.lift || 0, disc: d.disc || 0 }; } return o; }
  setCar(carId, custom) {
    if (carId === this.carId && this.visual) return this.setCustom(custom); const old = this.visual; this.visual = new CarVisual(this.r, carId, custom, { tex: this.r.opts?.quality === 'baixa' ? 1024 : 2048, solo: true }); old?.dispose(); this.carId = carId; this.dims = carDims(carId); this.fade = Math.max(this.fade, .85); this.focus(this.part, true);
  }
  setCustom(custom) { this.visual?.setCustom(custom); }
  /** part: 'geral','frente','traseira','lateral','roda','capo','spoiler','neon','motor','interior'. */
  focus(part, keep = false) {
    const f = FOCUS[part] || FOCUS.geral, D = this.dims || { length: 4.4, width: 1.8, height: 1.35, front: 2.2, rear: 2.2 }, S = this.carId ? specOf(this.carId) : null; this.part = FOCUS[part] ? part : 'geral'; const a = part === 'geral' || !FOCUS[part] ? STAGES[this.stage].yaw : f[0];
    if (!(keep && this.part === 'geral')) { this.tYaw = this.yaw + wrap(a * DEG - this.yaw); this.tPitch = f[1] * DEG; this.tZoom = 1; } this.tDist = f[2] * Math.max(3.9, D.length); const zc = (D.rear - D.front) / 2; this.tAt[0] = f[3] * D.width; this.tAt[1] = f[4] * D.height; this.tAt[2] = part === 'roda' && S ? -S.wb / 2 : part === 'motor' && S?.midEngine ? D.rear * .5 : zc + f[5] * D.length; if (part === 'motor' && S?.midEngine) this.tYaw = this.yaw + wrap(160 * DEG - this.yaw); this.idle = 0;
  }
  orbit(dx, dy) { this.tYaw -= dx; this.tPitch = clamp(this.tPitch + dy, -1 * DEG, 48 * DEG); this.idle = -6; }
  zoom(d) { this.tZoom = clamp(this.tZoom * Math.exp(d), .62, 1.45); this.idle = -3; }
  /** Centro da área livre da tela (0..1): o carro é enquadrado ali. */
  setFrame(cx, cy) { this.frame[0] = cx; this.frame[1] = cy; }
  setStage(name) { if (!STAGES[name] || name === this.stage) return; this.stage = name; if (this.sheet) this._room(name); this.fade = 1; this.spin = 0; this.focus('geral'); this.yaw = this.tYaw; }
  update(dt) {
    dt = clamp(dt, 0, .1); this.time += dt; this.idle += dt; const S = STAGES[this.stage], k = 5; if (this.part === 'geral' && this.idle > 5 && !S.spin) this.tYaw += dt * .05 * Math.min(1, (this.idle - 5) / 3); if (S.spin && this.part === 'geral') this.spin = (this.spin + dt * S.spin) % TAU; else this.spin = damp(this.spin, this.spin > Math.PI ? TAU : 0, 3, dt);
    this.yaw = damp(this.yaw, this.tYaw, k, dt); this.pitch = damp(this.pitch, this.tPitch, k, dt); this.dist = damp(this.dist, this.tDist, k * .8, dt); this.zoomK = damp(this.zoomK, this.tZoom, 7, dt); for (let i = 0; i < 3; i++) this.at[i] = damp(this.at[i], this.tAt[i], k, dt); this.fx = damp(this.fx, this.frame[0] - .5, 4, dt); this.fy = damp(this.fy, this.frame[1] - .5, 4, dt); this.fade = damp(this.fade, 0, 5, dt); if (this.fade < .004) this.fade = 0;
    if (Math.abs(this.yaw) > 40) { const o = Math.round(this.yaw / TAU) * TAU; this.yaw -= o; this.tYaw -= o; }
  }
  render(dt = .016) {
    const r = this.r, S = STAGES[this.stage], room = this._room(this.stage), M = this.matRoom, t = this.time, c = this.cam, aspect = r.aspect || 1.78; if (!this.floorMesh) return; r.setEnvironment(S.env);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), h = room.half, tan = Math.tan(c.fov * DEG / 2), dist = this.dist * this.zoomK / tan * .5 * Math.max(1, 1.5 / aspect) * .66 / lerp(1, clamp(2 * Math.min(this.fx + .5, .5 - this.fx), .5, 1), WIDE[this.part] ?? .35); let x = this.at[0], y = this.at[1] + room.lift, z = this.at[2];
    const vx = sy * cp, vz = -cy * cp, rx = cy, rz = sy, ox = -this.fx * 2 * dist * tan * aspect, oy = this.fy * 2 * dist * tan; // direita da câmera = (−cy, 0, −sy) vista de fora
    let px = x + vx * dist - rx * ox, py = y + sp * dist + oy, pz = z + vz * dist - rz * ox, tx = x - rx * ox, ty = y + oy, tz = z - rz * ox; const k = Math.min(1, edge(tx, px, h[0] - .5), edge(tz, pz, h[2] - .5)), wide = k < 1 ? 1 / Math.max(.45, k) : 1; px = tx + (px - tx) * k; py = clamp(ty + (py - ty) * k, .16, h[1] - .5); pz = tz + (pz - tz) * k; // perto da parede, aproxima e abre a lente
    c.pos[0] = OX + px; c.pos[1] = OY + py; c.pos[2] = pz; c.target[0] = OX + tx; c.target[1] = OY + ty; c.target[2] = tz; const fov = c.fov; c.fov = Math.min(70, 2 * Math.atan(tan * wide) / DEG);
    const m = room.mesh; if (m.t) r.draw(m.t, M, this.matSheet, NOFLAGS); if (m.b) r.draw(m.b, M, this.matBake, NOFLAGS); if (m.e) { const f = this.stage === 'garagem' && (t % 11 < .06 || t % 11 > .14 && t % 11 < .19) ? .55 : 1, g = this.matGlow.emissive; g[0] = g[1] = g[2] = S.glow * f; r.draw(m.e, M, this.matGlow, NOFLAGS); } if (m.c) { this.matCity.emissive = CITY; r.draw(m.c, M, this.matCity, NOFLAGS); }
    this.matFloor.map = this.floors[S.floor]; this.matFloor.reflect = S.reflect; r.draw(this.floorMesh, M, this.matFloor, FLOORF); this.ground.y = OY + room.lift; const D = this.dims, N = this.matDisc, cs = Math.cos(this.spin), sn = Math.sin(this.spin); if (room.disc) { N[0] = N[10] = cs; N[2] = sn; N[8] = -sn; N[5] = 1; N[12] = OX; N[13] = OY + room.lift; N[15] = 1; r.draw(this.discMesh, N, this.matFloor, FLOORF); } for (const l of S.lamps) r.addLight(l);
    if (this.visual) {
      const v = this.car, o = this.opts; v.pos[1] = OY + room.lift; v.yaw = -this.spin; o.time = t; o.lights = S.lights; this.visual.draw(v, o); if (this.visual.neon) { const H = this.matHaloM, a = D.length * .64, b = D.width * .92, n = this.visual.neon, e = this.matHalo.emissive; H[0] = cs * b; H[2] = sn * b; H[8] = -sn * a; H[10] = cs * a; H[5] = 1; H[12] = OX; H[13] = OY + room.lift + .006; H[14] = (D.rear - D.front) / 2; H[15] = 1; for (let i = 0; i < 3; i++) e[i] = n[i] * 42; // opacidade mínima: some o reflexo, fica só o brilho
        r.draw(this.haloMesh, H, this.matHalo, HALOF); } const A = this.visual.anchors, V = this.visual.matrix, hc = this.visual.headColor; this.gd[0] = -V[8]; this.gd[1] = 0; this.gd[2] = -V[10];
      if (r.addGlow) for (const p of A.headlights) { for (let i = 0; i < 3; i++) { this.gp[i] = V[i] * p[0] + V[4 + i] * p[1] + V[8 + i] * (p[2] - .05) + V[12 + i]; this.glowC[i] = hc[i] * 1.6 * S.lights; } r.addGlow(this.gp, this.glowC, .3, this.gd); }
    }
    this.view.time = t; this.view.fade = this.fade; r.render(c, dt, this.view); c.fov = fov;
  }
  dispose() { const r = this.r; for (const o of Object.values(this.rooms)) for (const k in o.mesh) r.deleteMesh(o.mesh[k]); this.rooms = {}; for (const k of ['floorMesh', 'discMesh', 'haloMesh']) if (this[k]) { r.deleteMesh(this[k]); this[k] = null; } if (this.sheet) { r.deleteTexture(this.sheet); for (const k in this.floors) r.deleteTexture(this.floors[k]); } this.floorMesh = this.sheet = null; this.visual?.dispose(); this.visual = null; this.carId = null; }
}
const HALOF = { castShadow: false, reflect: false };
/** Piso em grade com a sombra de contato do carro assada. kind: 0 salão quadrado, 1 disco giratório, 2 mancha de néon (cor por vértice). */
function floorData(R, kind) {
  const P = [], N = [], U = [], C = [], I = [], n = kind === 2 ? 24 : 60, w = t => kind ? t : Math.sign(t) * (Math.abs(t) * .28 + Math.abs(t) ** 3 * .72); // malha mais densa perto do carro
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    let x = w(i / n * 2 - 1) * R, z = w(j / n * 2 - 1) * R; if (kind) { const m = Math.max(Math.abs(x), Math.abs(z)), l = Math.hypot(x, z); if (l) { x *= m / l; z *= m / l; } }
    P.push(x, 0, z); N.push(0, 1, 0); U.push((x + 12) / 4, (z + 12) / 4); if (kind === 2) { const f = Math.max(0, 1 - Math.hypot(x, z)) ** 1.5; C.push(f, f, f, 1); } else { const d = Math.hypot(Math.max(0, Math.abs(x) - .62), Math.max(0, Math.abs(z) - 1.8)), k = clamp(d / .6, 0, 1); C.push(1, 1, 1, .1 + .9 * k * k * (3 - 2 * k)); }
    if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + n + 2, a, a + n + 2, a + 1); }
  }
  return { positions: new Float32Array(P), normals: new Float32Array(N), uvs: new Float32Array(U), colors: Uint8Array.from(C, v => Math.round(v * 255)), indices: new Uint32Array(I) };
}
const CITY = [.04, .03, .05], wrap = a => a - Math.round(a / TAU) * TAU;
/** Fração do caminho alvo→câmera que cabe dentro da parede em ±lim. */
const edge = (a, b, lim) => Math.abs(b) <= lim ? 1 : clamp(((b > 0 ? lim : -lim) - a) / (b - a || 1), .2, 1);
