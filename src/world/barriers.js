// Fechamento de corrida: braços fechados com painéis de setas, portais de largada e chegada e o marcador do próximo posto.
// Colisores saem na hora (valem no Node); a malha só é montada em update(), quando já há renderizador e a rota está com as linhas definitivas.
import { KIND } from '../core/meshbuilder.js';
import { TEX } from './texnames.js';
import { WALL } from './colliders.js';
import { Blocks } from './roads.js';

const ORANGE = [255, 122, 34], WHITE = [238, 236, 228], DARK = [34, 35, 40], CYAN = [70, 232, 255], FAR = 900;
const LARGADA = [.004, .505, .996, .745], CHEGADA = [.004, .755, .996, .995]; // faixas de texto da camada `checker`
const BOARD = 4.2, TALL = 2.1, LIFT = 1.02, POST_R = .34;                      // painel de setas (m) e coluna do portal

export class Barriers {
  constructor(world) { this.world = world; this.renderer = null; this.live = new Set(); this.mark = null; this._g = {}; this._p = {}; }

  /** Colisores de cada braço fechado e das colunas dos portais. → handle para clear() */
  set(route) {
    const col = this.world.colliders, ids = [];
    for (const b of route.barriers) { const px = -b.nz, pz = b.nx; ids.push(col.addSegment(b.x - px * b.half, b.z - pz * b.half, b.x + px * b.half, b.z + pz * b.half, b.y - 1, b.y + 3, WALL.BARRIER)); }
    const h = { ids, posts: [], route, objs: null, lines: '' }; this._posts(h); this.live.add(h); return h;
  }
  clear(h) { if (!h || !this.live.delete(h)) return; for (const id of h.ids.concat(h.posts)) this.world.colliders.remove(id); this._drop(h); this.checkpoint(null); }
  _drop(h) { if (h.objs) for (const o of h.objs) this.renderer.removeStatic(o); h.objs = null; }

  /** Afastamento da coluna do portal: na calçada, se houver; senão atrás da defensa. */
  _side(R, p) { const w = R.net.edges[R.edgeIdx[p.i]].walk; return p.half + (w > .6 ? Math.min(w - .4, 1.4) : 1.35); }
  /** Colisores das colunas que ficam ao alcance dos carros (as outras estão atrás da defensa). */
  _posts(h) {
    const R = h.route, col = this.world.colliders; for (const id of h.posts) col.remove(id); h.posts.length = 0; h.lines = R.startS + '/' + R.finishS;
    for (const s of R.closed ? [R.startS] : [R.startS, R.finishS]) { const p = R.at(s, this._p), d = this._side(R, p); if (R.net.edges[R.edgeIdx[p.i]].walk > .6) for (const k of [-d, d]) h.posts.push(col.addCircle(p.x - p.tz * k, p.z + p.tx * k, POST_R, p.y - 1, p.y + 7, WALL.POLE)); }
  }

  /** Marca o portão por onde o jogador deve passar (só visual, um por vez). yaw = sentido da prova; half = meia largura da pista. null tira. */
  checkpoint(x, y, z, yaw = 0, half = 8) {
    const m = this.mark; if (x === null || x === undefined) { if (m?.obj) this.renderer.removeStatic(m.obj); this.mark = null; return; }
    if (m && m.x === x && m.z === z && m.yaw === yaw && m.half === half) return; if (m?.obj) this.renderer.removeStatic(m.obj); this.mark = { x, y, z, yaw, half, obj: null };
  }

  /** Por quadro: monta o que ainda não tem malha (e refaz os portais se o modo mudou a linha de chegada). */
  update() {
    const r = this.renderer; if (!r) return;
    for (const h of this.live) {
      const R = h.route; if (h.lines !== R.startS + '/' + R.finishS) { this._posts(h); this._drop(h); } if (h.objs) continue;
      const B = new Blocks(400), out = h.objs = []; for (const b of R.barriers) this._closure(B.at(b.x, b.z), R, b);
      const a = R.at(R.startS), at = B.at(a.x, a.z); if (R.closed) this._portal(at, R, R.startS, [LARGADA, CHEGADA]); else { this._portal(at, R, R.startS, [LARGADA]); const f = R.at(R.finishS); this._portal(B.at(f.x, f.z), R, R.finishS, [CHEGADA]); }
      B.emit(m => out.push(r.addStatic(m, { castShadow: false, maxDist: FAR })));
    }
    const m = this.mark; if (m && !m.obj) { const B = new Blocks(400); this._gate(B.at(m.x, m.z), m); B.emit(g => { m.obj = r.addStatic(g, { castShadow: false, maxDist: FAR }); }); }
  }
  _y(x, z, y) { return this.world.groundAt(x, z, y + 1, this._g).y; }

  /** Painéis de LED apontando para onde a prova segue, sobre blocos plásticos, com luzes correndo no topo. */
  _closure(m, R, b) {
    const rx = b.nz, rz = -b.nx, yaw = Math.atan2(b.nx, b.nz), W = b.half * 2, P = (l, d) => [b.x + rx * l + b.nx * d, b.z + rz * l + b.nz * d]; // l cresce para a direita de quem vem da prova
    const nd = R.net.nodes[b.node], pass = R.nodes.filter(n => n.node === b.node), s = pass.length ? pass : [{ s: R.project(b.x, b.z).s }];
    let turn = 0; for (const q of s) { const o = R.at(q.s + nd.radius + 10, this._p), k = o.tx * rx + o.tz * rz; if (Math.abs(k) > .2) turn += Math.sign(k); } const dir = turn < 0 ? -1 : 1;
    const nb = Math.max(3, Math.round(W / 2)), wb = W / nb;
    for (let i = 0; i < nb; i++) { const l = -b.half + (i + .5) * wb, [x, z] = P(l, .1); m.mat(TEX.jersey, KIND.STD, i & 1 ? WHITE : ORANGE); m.box(x, this._y(x, z, b.y) - .05, z, wb - .1, .95, .5, yaw, 2); }
    const n = Math.max(2, Math.floor(W / (BOARD + .35))), step = W / n;
    for (let i = 0; i < n; i++) {
      const l = -b.half + (i + .5) * step, [x, z] = P(l, -.3), y = Math.max(this._y(x, z, b.y), b.y - .4) + LIFT; m.mat(TEX.metal, KIND.STD, DARK); m.box(x, y - .04, z, BOARD + .12, TALL + .08, .14, yaw, 2, 'nsewtb'); for (const k of [-1, 1]) { const [px, pz] = P(l + k * 1.3, -.3); m.box(px, y - LIFT, pz, .09, LIFT, .09, yaw, 0, 'nsew'); }
      const q = (u, v) => { const c = P(l + u * BOARD / 2, -.2); return [c[0], y + v, c[1]]; }; m.mat(TEX.chevron, KIND.EMISSIVE, [255, 235, 215], 170); m.quad(q(-1, 0), q(1, 0), q(1, TALL), q(-1, TALL), dir > 0 ? [0, .97, .5, .03] : [.5, .97, 0, .03], [b.nx, 0, b.nz]);
      for (const k of [-.5, .5]) { const c = P(l + k * step, -.24); m.mat(TEX.light, KIND.BLINK, [255, 150, 30], 255); m.seed = (240 - dir * Math.round((l / step + k) * 2) * 4) & 255; m.box(c[0], y + TALL + .08, c[1], .24, .24, .24, yaw, 0, 'nsewt'); m.seed = 0; }
    }
  }

  /** Pórtico sobre a linha: colunas com luz, viga com o texto e faixa quadriculada no chão. */
  _portal(m, R, s, texts) {
    const p = R.at(s, this._p), { x: X, y: Y, z: Z, tx, tz } = p, half = p.half, side = this._side(R, p), rx = -tz, rz = tx, yaw = Math.atan2(-tx, -tz);
    const P = (l, d) => [X + rx * l + tx * d, Z + rz * l + tz * d], top = 7.5, beam = 1.5, y1 = Y + top - beam, color = texts[0] === LARGADA ? [90, 255, 130] : [255, 70, 50];
    for (const k of [-1, 1]) {
      const [x, z] = P(k * side, 0), y = Math.min(this._y(x, z, Y), Y + .4) - .3; m.mat(TEX.metal, KIND.STD, DARK); m.box(x, y, z, .56, Y + top - y, .56, yaw, 3); m.mat(TEX.concrete_dark, KIND.STD, [200, 200, 200]); m.box(x, y, z, .96, .75, .96, yaw, 3);
      m.mat(TEX.checker, KIND.STD, [255, 255, 255], 30); for (const f of [-1, 1]) { const a = (l, h) => { const c = P(k * side + l * -f, f * -.29); return [c[0], Y + h, c[1]]; }; m.quad(a(.28, 1), a(-.28, 1), a(-.28, 2.2), a(.28, 2.2), [0, .25, .125, 0], [-tx * f, 0, -tz * f]); }
      for (const f of [-1, 1]) { const [lx, lz] = P(k * (side - .02) - k * .24, f * .3); m.mat(TEX.light, KIND.EMISSIVE, color, 200); m.box(lx, Y + 2.3, lz, .08, top - beam - 2.4, .05, yaw, 0); }
    }
    const [cx, cz] = [X, Z], len = side * 2 + .56; m.mat(TEX.metal, KIND.STD, DARK); m.box(cx, y1, cz, len, beam, .7, yaw, 3, 'nsewtb'); m.mat(TEX.light, KIND.EMISSIVE, color, 190); for (const f of [-1, 1]) { const [lx, lz] = P(0, f * .33); m.box(lx, y1 - .07, lz, len - .6, .07, .06, yaw, 0, 'nsewb'); }
    const sign = (l, wide, uv, d, f) => { const a = (u, h) => { const c = P(l + u * wide / 2 * f, d); return [c[0], y1 + h, c[1]]; }; m.quad(a(-1, .1), a(1, .1), a(1, beam - .1), a(-1, beam - .1), [uv[0], uv[3], uv[2], uv[1]], [-tx * f, 0, -tz * f]); }; // f=1: voltado para quem chega
    const wide = Math.min(5.2, (len - 1.6) / texts.length - .4), gap = texts.length > 1 ? wide / 2 + .9 : 0;
    for (const f of [1, -1]) { texts.forEach((t, i) => { m.mat(TEX.checker, KIND.EMISSIVE, [255, 248, 236], 72); sign((texts.length > 1 ? (i ? 1 : -1) * gap : 0) * f, wide, t, -.36 * f, f); });
      const used = texts.length > 1 ? gap + wide / 2 : wide / 2, rest = len / 2 - .4 - used - .3; if (rest > .5) { const q = Math.round(rest / .34) / 8; m.mat(TEX.checker, KIND.EMISSIVE, [255, 255, 255], 40); for (const k of [-1, 1]) sign(k * (used + .3 + rest / 2), rest, [0, .005, q, .495], -.36 * f, f); } if (texts.length > 1) { m.mat(TEX.checker, KIND.EMISSIVE, [255, 255, 255], 40); sign(0, 1.3, [0, .005, .5, .495], -.36 * f, f); } }
    this._strip(m, P, half, Y, 1.5, (u, v) => [u / 3, v * .5 + (v ? -.005 : .005)], KIND.STD, [235, 235, 235], 0);
  }
  /** Faixa transversal pousada na pista (u em m, v 0..1 ao longo do sentido da prova). */
  _strip(m, P, half, Y, deep, uv, kind, color, glow, tex = TEX.checker) {
    const n = Math.max(4, Math.ceil(half * 2 / 1.5)), rows = []; m.mat(tex, kind, color, glow);
    for (let j = 0; j < 3; j++) { const row = []; for (let i = 0; i <= n; i++) { const l = (i / n * 2 - 1) * half, [x, z] = P(l, (j / 2 - .5) * deep), y = this._y(x, z, Y); const t = uv(l, j / 2); row.push(m.vert(x, y + .024, z, this._g.nx, this._g.ny, this._g.nz, t[0], t[1])); } rows.push(row); }
    for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i]; m.tri(a, b, c); m.tri(a, c, d); }
  }
  /** Portão do próximo posto: dois pilares de luz com setas para dentro, arco fino e faixa no chão. */
  _gate(m, k) {
    const tx = -Math.sin(k.yaw), tz = -Math.cos(k.yaw), rx = -tz, rz = tx, side = k.half + .5, P = (l, d) => [k.x + rx * l + tx * d, k.z + rz * l + tz * d], H = 5.6;
    for (const s of [-1, 1]) {
      const [x, z] = P(s * side, 0), y = Math.min(this._y(x, z, k.y), k.y + .4) - .2; m.mat(TEX.metal, KIND.STD, DARK); m.box(x, y, z, .5, H + .2, .24, k.yaw, 2); m.mat(TEX.light, KIND.EMISSIVE, CYAN, 220); for (const e of [-1, 1]) { const [a, b] = P(s * side + e * .27, 0); m.box(a, y + .3, b, .07, H, .28, k.yaw, 0); }
      for (const f of [-1, 1]) for (let i = 0; i < 4; i++) { const h = 1 + i * 1.05, c = (l, v) => { const q = P(s * side + l * -f, f * -.13); return [q[0], y + h + v, q[1]]; }, u = s * f > 0 ? [.25, .9, 0, .1] : [0, .9, .25, .1]; m.mat(TEX.chevron, KIND.EMISSIVE, [60, 255, 255], 230); m.quad(c(.22, 0), c(-.22, 0), c(-.22, .8), c(.22, .8), u, [-tx * f, 0, -tz * f]); }
    }
    m.mat(TEX.light, KIND.EMISSIVE, CYAN, 190); m.box(k.x, k.y + H, k.z, side * 2 + .5, .16, .16, k.yaw, 0, 'nsewtb');
    this._strip(m, P, k.half, k.y, .5, (u, v) => [u / 2, v], KIND.EMISSIVE, CYAN, 110, TEX.light);
  }
}
