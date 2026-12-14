// Renderizador WebGL2: HDR com MSAA, sombras em cascata, reflexo planar no molhado, cubemap dinâmico, mapa de luz dos postes, efeitos e pós.
// Ordem do quadro: sombras → 1 face do cubemap → reflexo planar → cena → resolve → brilhos/partículas/chuva → pós.
import { m4, mMul, frustumPlanes, aabbInFrustum, sphereInFrustum } from '../core/math.js';
import { hash2 } from '../core/rng.js';
import { WORLD_STRIDE } from '../core/meshbuilder.js';
import { TEX_LIST, TEX_SIZE } from '../world/texnames.js';
import { ENVIRONMENTS } from './environments.js';
import { Programs, UNIT, makeTexture } from './glutil.js';
import { QUALITY, RETRO_W, RETRO_H, defineAll } from './quality.js';
import { FrameBlocks, O, MAX_LIGHTS } from './frame.js';
import { RoadPlane } from './roadplane.js';
import { LampField } from './lamps.js';
import { Decals, InstancePool } from './decals.js';
import { SkidMarks } from './skidmarks.js';
import { Particles } from './particles.js';
import { Shadows, EnvCube } from './shadows.js';
import { Post, Mirror } from './post.js';

const BINS = 28, WHITE = [1, 1, 1], BLACK = [0, 0, 0];

/** Efeitos transitórios. Posições/velocidades em mundo (m, m/s). Intensidades são por quadro: chame enquanto o efeito durar. */
class Fx {
  constructor(r) { this.r = r; this.parts = new Particles(r.gl, pos => { const y = r.road.height(pos[0], pos[2], pos[1], 2); return y === y ? y : pos[1] - .8; }); this.skids = new SkidMarks(r.gl); }
  smoke(pos, vel, amount, color) { this.parts.smoke(pos, vel, amount, color); }     // fumaça de pneu (amount 0..1; color [r,g,b] opcional)
  dust(pos, vel, amount, color) { this.parts.dust(pos, vel, amount, color); }       // poeira/grama/areia
  sparks(pos, vel, count) { this.parts.sparks(pos, vel, count); }                   // faíscas de metal
  flame(pos, dir, strength, color, vel) { this.parts.flame(pos, dir, strength, color, vel); } // chama de escape/nitro (todo quadro enquanto ativa; vel = velocidade do carro)
  debris(pos, vel, count, color) { this.parts.debris(pos, vel, count, color); }     // estilhaços
  splash(pos, vel, amount) { this.parts.splash(pos, vel, amount); }                 // água
  glassBurst(pos, vel) { this.parts.glassBurst(pos, vel); }
  skid(key, pos, normal, width, alpha) { this.skids.add(key, pos, normal, width, alpha, this.r.time); } // marca contínua por `key` (ex.: 'p0-rl'); alpha 0 encerra o traço
  clear() { this.parts.clear(); this.skids.clear(); }
}

export class Renderer {
  /** @param {HTMLCanvasElement} canvas @param {{quality?:'baixa'|'media'|'alta'|'ultra', scale?:number, retro?:boolean, autoScale?:boolean, motionBlur?:number|boolean, lensDrops?:boolean, preserve?:boolean}} opts */
  constructor(canvas, opts = {}) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    if (!gl) throw new Error('WEBGL2_INDISPONIVEL');
    this.canvas = canvas; this.opts = { quality: 'alta', scale: 1, retro: false, autoScale: false, motionBlur: 1, ...opts };
    /** draws/tris/ms: passada principal e CPU (como na v0); all*: todas as passadas; gpuMs: tempo de GPU medido. */
    this.stats = { draws: 0, tris: 0, ms: 0, gpuMs: 0, allDraws: 0, allTris: 0, width: 0, height: 0, scale: 1 };
    /** Chamado com 'contextlost' e 'contextrestored'. Depois de perdido, render() não faz nada; recarregue a página ao restaurar. */
    this.onContextLost = null; this.lost = false;
    this._onLost = e => { e.preventDefault(); this.lost = true; this.query = null; this.onContextLost?.('contextlost'); }; this._onRestored = () => this.onContextLost?.('contextrestored');
    canvas.addEventListener('webglcontextlost', this._onLost); canvas.addEventListener('webglcontextrestored', this._onRestored);
    this._caps();
    this.statics = []; this.dirty = true; this.queue = []; this.qn = 0; this.sorted = []; this.lights = []; this.time = 0; this.frame = 0; this.dyn = 1; this.dynT = 0; this.upCool = 5; this.load = 12; this.bolt = 0; this.boltT = 9; this.nO = this.nC = 0;
    this.vp = m4(); this.proj = m4(); this.planes = new Float32Array(24); this.eye = new Float32Array(3); this.fwd = new Float32Array(3); this.lastEye = new Float32Array(3); this.rainV = new Float32Array(3);
    this.prog = new Programs(gl); this.ubo = new FrameBlocks(gl); this.road = new RoadPlane(); this.emptyVAO = gl.createVertexArray(); this.decals = new Decals(gl); this.glows = new InstancePool(gl, 240, 3); this.fx = new Fx(this);
    this.blankT = makeTexture(gl, gl.TEXTURE_2D, 1, 1, gl.RGBA8); this.lampField = new LampField(gl, this.prog, this.fmt); this.lamps = []; this.shadows = new Shadows(this); this.cube = new EnvCube(this); this.post = new Post(this); this.mirror = new Mirror(this, m4);
    this._setup(); this._bakeStatic(); this.setEnvironment('noite'); this._defaultTextures(); this.resize();
  }
  _caps() {
    const gl = this.gl, E = n => gl.getExtension(n); this.cbf = !!E('EXT_color_buffer_float'); E('OES_texture_float_linear'); this.aniso = E('EXT_texture_filter_anisotropic'); this.timer = E('EXT_disjoint_timer_query_webgl2'); this.clip = E('EXT_clip_control'); this.queries = []; this.query = null;
    if (this.clip) this.clip.clipControlEXT(this.clip.LOWER_LEFT_EXT, this.clip.ZERO_TO_ONE_EXT); // profundidade invertida em float: sem z-fighting a quilômetros
    const f = this.cbf; this.fmt = { hdr: f ? gl.RGBA16F : gl.RGBA8, small: f ? gl.R11F_G11F_B10F : gl.RGBA8, height: f ? gl.RG16F : gl.RGBA8, depth: this.clip ? gl.DEPTH_COMPONENT32F : gl.DEPTH_COMPONENT24 };
  }
  /** Aplica a qualidade atual: programas, sombras, cubemap e alvos. */
  _setup() {
    const gl = this.gl, q = this.q = { ...(QUALITY[this.opts.quality] || QUALITY.alta) }; q.msaa = this.cbf ? Math.min(q.msaa, gl.getParameter(gl.MAX_SAMPLES)) : 0; if (!this.cbf) q.env = 0;
    this.prog.clear(); defineAll(this.prog, q); this.shadows.resize(); this.cube.resize(); this.post.free(); this.fx.parts.scale = q.fx;
  }
  /** Compila tudo em paralelo sem travar a página. onProgress(0..1). Opcional: sem ele, cada programa compila na primeira vez que é usado. */
  async warmup(onProgress = () => {}) {
    const keys = [...this.prog.defs.keys()].filter(k => this.opts.retro ? k !== 'fxaa' : k !== 'crt' && k !== 'dither'), t0 = performance.now(); for (const k of keys) this.prog.start(k);
    while (!this.lost) { const n = keys.filter(k => this.prog.ready(k)).length; onProgress(n / keys.length); if (n === keys.length || performance.now() - t0 > 60000) break; await new Promise(r => setTimeout(r, 16)); }
    if (!this.lost) for (const k of keys) this.prog.get(k);
  }
  _bakeStatic() { // ruído repetível e atlas de partículas
    const gl = this.gl; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const bake = (key, n, wrap) => {
      const t = makeTexture(gl, gl.TEXTURE_2D, n, n, gl.RGBA8, { min: gl.LINEAR_MIPMAP_LINEAR, wrap, levels: Math.log2(n) + 1 }), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, n, n); this.prog.use(key); this.tri();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); this.bind2D(15, t); gl.generateMipmap(gl.TEXTURE_2D); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
    };
    this.noise = bake('noise', 512, gl.REPEAT); this.atlas = bake('atlas', 1024, gl.CLAMP_TO_EDGE);
  }
  // ---------- recursos ----------
  _defaultTextures() { // cores chapadas com ruído até setWorldTextures()
    const n = 32, layers = TEX_LIST.map(([, c, , al], l) => {
      const d = new Uint8Array(n * n * 4);
      for (let i = 0; i < n * n; i++) { const r = (hash2(i, l) + hash2(i % 8, l + 99) * .4) * 22 - 15, x = (i % n) % 8, y = (i / n | 0) % 8; for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.max(0, Math.min(255, c[k] + r)); d[i * 4 + 3] = al === 'w' ? (x > 1 && x < 6 && y > 1 && y < 6 ? 255 : 0) : al === 'r' ? 90 + r * 2 : 255; }
      return d;
    }); this.setWorldTextures(layers, n);
  }
  /** layers: (Uint8Array RGBA | HTMLCanvasElement | null)[] na ordem de TEX_LIST, todas size×size. null mantém a cor-base. */
  setWorldTextures(layers, size = TEX_SIZE) {
    if (this.lost) return;
    const gl = this.gl, A = gl.TEXTURE_2D_ARRAY; if (this.texArray) gl.deleteTexture(this.texArray); this.texArray = makeTexture(gl, A, size, size, gl.RGBA8, { depth: TEX_LIST.length, levels: Math.log2(size) + 1 | 0, min: gl.LINEAR_MIPMAP_LINEAR, wrap: gl.REPEAT });
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); const flat = new Uint8Array(size * size * 4);
    for (let i = 0; i < TEX_LIST.length; i++) {
      let l = layers[i]; if (!l) { const [, c, , al] = TEX_LIST[i]; l = flat; for (let k = 0; k < l.length; k += 4) { l[k] = c[0]; l[k + 1] = c[1]; l[k + 2] = c[2]; l[k + 3] = al === 'r' ? 90 : 255; } }
      gl.texSubImage3D(A, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, l);
    }
    gl.generateMipmap(A); if (this.aniso) gl.texParameterf(A, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, this.opts.quality === 'baixa' ? 4 : 8);
  }
  _worldVAO(vb, ib) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    const A = (i, n, t, norm, off) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, WORLD_STRIDE, off); }; A(0, 3, gl.FLOAT, false, 0); A(1, 4, gl.BYTE, true, 12); A(2, 2, gl.FLOAT, false, 16); A(3, 4, gl.UNSIGNED_BYTE, true, 24); A(4, 4, gl.UNSIGNED_BYTE, false, 28); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); return vao;
  }
  /** Malha do mundo (MeshBuilder.build()) → identificador reutilizável. */
  createWorldMesh(m) {
    const gl = this.gl, vb = gl.createBuffer(), ib = gl.createBuffer(), short = m.vertexCount < 65536; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.vertices, gl.STATIC_DRAW);
    const vao = this._worldVAO(vb, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, short ? new Uint16Array(m.indices) : m.indices, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, vb, ib, count: m.indices.length, type: short ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, min: m.min, max: m.max, uses: 0 };
  }
  /**
   * Geometria estática do mundo, com descarte por frustum/distância.
   * opts: { cutout:false (recorte alpha/dupla face), maxDist:Infinity, castShadow:true, reflect:true, water:false, decal:false (colado 1–2 cm acima de outra superfície) }
   */
  addStatic(mesh, opts = {}) {
    if (!mesh.vao) this.road.addMesh(mesh); const h = mesh.vao ? mesh : this.createWorldMesh(mesh), o = { mesh: h, vao: h.vao, min: h.min, max: h.max, visible: true, maxDist: Infinity, castShadow: true, reflect: true, ...opts, inst: 0 };
    h.uses++; if (h.count) { this.statics.push(o); this.dirty = true; } return o;
  }
  /**
   * Instâncias de um prop. data: Float32Array com 8 floats por instância [x,y,z,yaw, escala, r,g,b(tinta 0..1)].
   * opts iguais a addStatic + { cell:250 } (agrupamento para descarte). → handle { count, hide(i), show(i), set(i, [8 floats]), remove() }
   */
  addInstances(mesh, data, opts = {}) {
    const gl = this.gl, h = mesh.vao ? mesh : this.createWorldMesh(mesh), n = data.length / 8, cell = opts.cell || 250, groups = new Map(), where = [], a = h.min, b = h.max, R = Math.hypot(Math.max(-a[0], b[0]), Math.max(-a[2], b[2]));
    for (let i = 0; i < n; i++) { const k = Math.floor(data[i * 8] / cell) * 65536 + Math.floor(data[i * 8 + 2] / cell); let g = groups.get(k); if (!g) groups.set(k, g = { ids: [], o: null }); where.push({ g, at: g.ids.length * 8 }); g.ids.push(i); }
    const grow = (o, v, q) => { const s = v[q + 4], lo = [-R, a[1], -R], hi = [R, b[1], R]; for (let c = 0; c < 3; c++) { o.min[c] = Math.min(o.min[c], v[q + c] + lo[c] * s); o.max[c] = Math.max(o.max[c], v[q + c] + hi[c] * s); } };
    for (const g of groups.values()) {
      const arr = new Float32Array(g.ids.length * 8), o = g.o = { mesh: h, vao: this._worldVAO(h.vb, h.ib), min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], visible: true, maxDist: Infinity, castShadow: true, reflect: true, ...opts, inst: g.ids.length, arr, ibuf: gl.createBuffer() };
      g.ids.forEach((id, j) => { arr.set(data.subarray(id * 8, id * 8 + 8), j * 8); grow(o, arr, j * 8); }); gl.bindBuffer(gl.ARRAY_BUFFER, o.ibuf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      for (const l of [5, 6]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, (l - 5) * 16); gl.vertexAttribDivisor(l, 1); } h.uses++; if (h.count) this.statics.push(o);
    }
    gl.bindVertexArray(null); this.dirty = true;
    const put = i => { const { g, at } = where[i]; gl.bindBuffer(gl.ARRAY_BUFFER, g.o.ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, at * 4, g.o.arr, at, 8); };
    return {
      count: n, hide: i => { const { g, at } = where[i]; g.o.arr[at + 4] = 0; put(i); }, show: i => { const { g, at } = where[i]; g.o.arr[at + 4] = data[i * 8 + 4]; put(i); },
      set: (i, v) => { const { g, at } = where[i]; g.o.arr.set(v, at); grow(g.o, g.o.arr, at); this.dirty = true; put(i); }, remove: () => { for (const g of groups.values()) this.removeStatic(g.o); },
    };
  }
  removeStatic(o) { const i = this.statics.indexOf(o), gl = this.gl, h = o.mesh; if (i < 0) return; this.statics.splice(i, 1); this.dirty = true; if (o.ibuf) { gl.deleteVertexArray(o.vao); gl.deleteBuffer(o.ibuf); } if (--h.uses <= 0) this.deleteMesh(h); }
  /** Malha dinâmica (carros, garagem): { positions, normals, uvs?, colors? (Uint8 RGBA: rgb tinta, a = oclusão), indices }. */
  createMesh(m) {
    const gl = this.gl, vao = gl.createVertexArray(), p = m.positions, n = p.length / 3, f32 = a => a instanceof Float32Array ? a : new Float32Array(a); gl.bindVertexArray(vao);
    const B = (loc, d, c, t, norm) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, c, t, norm, 0, 0); return b; };
    const bufs = [B(0, f32(p), 3, gl.FLOAT, false), B(1, f32(m.normals), 3, gl.FLOAT, false), B(2, m.uvs ? f32(m.uvs) : new Float32Array(n * 2), 2, gl.FLOAT, false), B(3, m.colors || new Uint8Array(n * 4).fill(255), 4, gl.UNSIGNED_BYTE, true)];
    const ib = gl.createBuffer(), idx = n < 65536 ? new Uint16Array(m.indices) : new Uint32Array(m.indices); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { const c = i % 3; if (p[i] < lo[c]) lo[c] = p[i]; if (p[i] > hi[c]) hi[c] = p[i]; }
    return { vao, bufs, ib, count: idx.length, type: n < 65536 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, dynamic: true, c: n ? lo.map((v, i) => (v + hi[i]) / 2) : [0, 0, 0], r: n ? Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 : 0 };
  }
  deleteMesh(h) { const gl = this.gl; gl.deleteVertexArray(h.vao); (h.bufs || []).forEach(b => gl.deleteBuffer(b)); if (h.vb) gl.deleteBuffer(h.vb); gl.deleteBuffer(h.ib); }
  /** Textura 2D (vinil, placa, painel) a partir de canvas/ImageBitmap. opts: { mips:true, repeat:false } */
  createTexture(src, opts = {}) {
    const gl = this.gl, T = gl.TEXTURE_2D, t = gl.createTexture(), w = opts.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; t.mips = opts.mips !== false; this.updateTexture(t, src); gl.texParameteri(T, gl.TEXTURE_WRAP_S, w); gl.texParameteri(T, gl.TEXTURE_WRAP_T, w); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, t.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (this.aniso) gl.texParameterf(T, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
  }
  updateTexture(t, src) { if (this.lost) return; const gl = this.gl; this.bind2D(15, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); if (t.mips !== false) gl.generateMipmap(gl.TEXTURE_2D); }
  deleteTexture(t) { if (!this.lost) this.gl.deleteTexture(t); }
  /** Luminárias fixas [{x,y (da luminária),z,color:[r,g,b],radius,intensity,halo?}] → mapa de luz visto de cima (assado uma vez) + halos. */
  setLamps(lamps) { this.lamps = lamps; if (this.lost) return; this.lampField.set(lamps, Math.min(this.q.lampRes, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE))); this.cube.left = 6; }
  // ---------- quadro ----------
  /** key de ENVIRONMENTS ou objeto com os mesmos campos. */
  setEnvironment(e) { const n = typeof e === 'string' ? ENVIRONMENTS[e] || ENVIRONMENTS.noite : e; if (n === this.env) return; this.env = n; const l = Math.hypot(...n.sunDir); this.sun = n.sunDir.map(v => v / l); this.shadows.setSun(this.sun); this.cube.left = 6; }
  setQuality(o) {
    if (typeof o === 'string') o = { quality: o }; const was = this.opts.quality, lamp = this.q.lampRes; Object.assign(this.opts, o); if (this.lost) return;
    if (this.opts.quality !== was) { this._setup(); if (this.q.lampRes !== lamp && this.lamps.length) this.setLamps(this.lamps); } this.dyn = 1; this.dynT = 0; this.upCool = 5; this.resize();
  }
  resize() { if (this.lost) return; const c = this.canvas, s = Math.min(globalThis.devicePixelRatio || 1, this.q.dpr), w = Math.max(1, Math.round(c.clientWidth * s)), h = Math.max(1, Math.round(c.clientHeight * s)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } this.aspect = w / h; }
  /**
   * Enfileira uma malha dinâmica neste quadro. mat = { color:[r,g,b] linear, metallic:0, roughness:.5, clearcoat:0, flake:0, pearl:null|[r,g,b], matte:0, glass:false, reflect:0,
   *   emissive:[0,0,0], opacity:1, map:null (RGBA sobre a pintura), doubleSided:false, additive:false }. opts: { castShadow:true, reflect:true, envmap:false }
   */
  draw(mesh, matrix, mat, opts) {
    let q = this.queue[this.qn]; if (!q) this.queue.push(q = { mesh: null, m: new Float32Array(16), mat: null, cast: true, reflect: true, envmap: false, blend: false, x: 0, y: 0, z: 0, r: 0, d: 0, i: 0 });
    const m = q.m, c = mesh.c || BLACK; m.set(matrix); q.i = this.qn++; q.mesh = mesh; q.mat = mat; q.cast = opts?.castShadow !== false; q.reflect = opts?.reflect !== false; q.envmap = !!opts?.envmap; q.blend = (mat.opacity ?? 1) < 1 || !!mat.additive;
    q.x = m[0] * c[0] + m[4] * c[1] + m[8] * c[2] + m[12]; q.y = m[1] * c[0] + m[5] * c[1] + m[9] * c[2] + m[13]; q.z = m[2] * c[0] + m[6] * c[1] + m[10] * c[2] + m[14];
    q.r = (mesh.r ?? 50) * Math.sqrt(Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10]));
  }
  /** Luz dinâmica do quadro: { pos, color:[r,g,b], radius, dir?, cone? (cosseno externo), inner?, beam? (facho de farol duplo), up?, priority? } — faróis, giroflex, nitro, neon. */
  addLight(l) { this.lights.push(l); }
  /** Mancha de contato no chão sob um objeto, neste quadro. */
  addBlob(pos, yaw, length, width, normal, strength = .8) { this.decals.add(0, pos, yaw, length, width, normal, strength, null); }
  /** Luz barata desenhada no chão (multiplica o que já está iluminado): kind 'facho' | 'halo'. */
  addGroundLight(kind, pos, yaw, length, width, normal, color, strength = 1) { this.decals.add(kind === 'facho' ? 1 : 2, pos, yaw, length, width, normal, strength, color); }
  /** Brilho voltado para a câmera (farol, lanterna, giroflex), com oclusão. size em metros; dir opcional limita o lado visível. */
  addGlow(pos, color, size, dir) { const G = this.glows; if (G.n >= G.max) return; const d = G.data, o = G.n++ * 12; d[o] = pos[0]; d[o + 1] = pos[1]; d[o + 2] = pos[2]; d[o + 3] = size; d[o + 4] = color[0]; d[o + 5] = color[1]; d[o + 6] = color[2]; d[o + 7] = 900; d[o + 8] = dir ? dir[0] : 0; d[o + 9] = dir ? dir[1] : 0; d[o + 10] = dir ? dir[2] : 0; d[o + 11] = dir ? 1 : 0; }

  /** Desenha o quadro. view: { speed 0..1 (borrão radial), nitro 0..1, damage 0..1, fade 0..1 (preto), focus:null | [x,y,z] do carro, time, ground:{y,n}, flash } */
  render(camera, dt, view = {}) {
    if (this.lost || this.gl.isContextLost()) { this.lost = true; this._endFrame(); return; }
    const gl = this.gl, t0 = performance.now(), E = this.env, st = this.stats, q = this.q, U = this.ubo, f = U.f, retro = this.opts.retro, k = this.opts.scale * q.scale * this.dyn;
    const w = retro ? RETRO_W : Math.max(16, Math.round(this.canvas.width * k)), h = retro ? RETRO_H : Math.max(16, Math.round(this.canvas.height * k)); this.post.resize(w, h); st.width = w; st.height = h; st.scale = k;
    this.time = (this.time + dt) % 7200; this.frame++; st.allDraws = st.allTris = 0; camera.update(this.aspect); if (this.dirty) this._rebuild(); this._timerBegin();
    const e = camera.pos, F = this.fwd, focus = view.focus || camera.target, flash = view.flash || this._lightning(dt), tx = 1 / camera.proj[0], ty = 1 / camera.proj[5]; F[0] = -camera.view[2]; F[1] = -camera.view[6]; F[2] = -camera.view[10]; this.eye.set(e);
    this.perspective(this.proj, tx, ty, camera.near, camera.far); mMul(this.vp, this.proj, camera.view); this.frustum(this.planes, this.vp);
    const plane = view.ground ? this.road.force(view.ground, focus[0], focus[2]) : this.road.fit(camera, dt, view.focus), wet = E.wet || 0, S = E.sunColor;
    const planar = !!(q.planar && plane && (wet > .03 || view.ground) && plane[0] * e[0] + plane[1] * e[1] + plane[2] * e[2] + plane[3] > .05), shadow = S[0] + S[1] + S[2] > .05;
    if (planar) this.mirror.setup(camera, plane, mMul); if (shadow) this.shadows.plan(camera);
    const nl = U.lights(this.lights, e, F, Math.min(q.lights, MAX_LIGHTS)), cx = 200 - e[0], cz = -150 - e[2], cl = Math.hypot(cx, cz) || 1, C = this.shadows.list;
    U.put3(O.sun, this.sun, E.night); U.put3(O.sunC, S, wet); U.put3(O.ambS, E.ambientSky, E.rain || 0); U.put3(O.ambG, E.ambientGround, flash); U.put3(O.skyT, E.skyTop, E.clouds); U.put3(O.skyH, E.skyHorizon, E.stars || 0); U.put3(O.glow, E.skyGlow, Math.min(1, Math.max(0, (E.night - .12) / .3))); U.put3(O.fog, E.fogColor, E.fogDensity);
    f.set(this.lampField.rect, O.lampR); if (plane) f.set(plane, O.plane); else U.put4(O.plane, 0, 1, 0, 1e4); U.put4(O.casc, C[0].texel, C[1].texel, C[2].texel, 1 / q.shadowRes); U.put4(O.city, cx / cl, cz / cl, Math.min(1, Math.max(0, (cl - 600) / 2200)), (view.time ?? this.time) % 2400);
    f.set(this.mirror.vp, O.refl); for (let i = 0; i < 3; i++) f.set(C[Math.min(i, q.cascades - 1)].tex, O.sh + i * 16);
    const main = () => { f.set(this.vp, O.vp); f.set(camera.view, O.view); U.put3(O.cam, e, this.time); U.put4(O.scr, w, h, 1 / w, 1 / h); U.put4(O.misc, planar ? 1 : 0, q.env ? 1 : 0, shadow ? 1 : 0, nl); f[O.tan] = tx; f[O.tan + 1] = ty; this._depthK(O.tan + 2, camera.near, camera.far); };
    main(); this.decals.upload(); this.decals.lights.upload(); this.glows.upload(); this.fx.parts.update(dt); this.fx.parts.inst.upload(); this.fx.skids.upload(); this._bindShared(); U.send('main');
    if (shadow) this.shadows.render(); if (q.env) { this.cube.render(focus); main(); } if (planar) this.mirror.render(camera, plane);
    this._scene(camera, dt); this.post.run(view, dt); this._timerEnd(); this._endFrame(); st.ms = performance.now() - t0; this._autoScale(dt);
  }
  _endFrame() { for (let i = 0; i < this.qn; i++) this.queue[i].mat = this.queue[i].mesh = null; this.sorted.length = 0; this.qn = 0; this.lights.length = 0; this.decals.reset(); this.glows.n = 0; }
  _scene(camera, dt) {
    const gl = this.gl, H = this.post.hdr, st = this.stats, d0 = st.allDraws, t0 = st.allTris, S = this.fx.skids, D = this.decals; this.ubo.bind('main'); (this.post.ms || H).bind(); this.clear();
    this.drawQueue('model', this.planes, 0, false); this.collect(this.planes, this.eye, this.q.drawDist || 1e9, 0, this.q.small || 0); this.drawStatics('world', 'worldcut'); this.drawSky('sky', camera.invView, false);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (S.used) { this.prog.use('skid'); gl.bindVertexArray(S.vao); gl.drawElements(gl.TRIANGLES, S.used * 6, gl.UNSIGNED_SHORT, 0); st.allDraws++; }
    if (D.n) { this.prog.use('decal'); this._quads(D.vao, D.n); } if (D.lights.n) { this.prog.use('decal'); gl.blendFunc(gl.DST_COLOR, gl.ONE); this._quads(D.lights.vao, D.lights.n); }
    gl.disable(gl.BLEND); gl.depthMask(true); this.drawQueue('model', this.planes, 0, true); st.draws = st.allDraws - d0; st.tris = st.allTris - t0;
    this.post.resolve(); H.bind(true); this.bind2D(UNIT.uDepth, H.dtex); gl.disable(gl.DEPTH_TEST); this.drawGlows('glow', false); this.drawParticles(); this._rain(camera, dt);
  }
  _quads(vao, n) { const gl = this.gl; gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); this.stats.allDraws++; }
  _lightning(dt) { if (!(this.env.rain > .6)) return 0; if ((this.boltT -= dt) < 0) { this.boltT = 11 + Math.random() * 26; this.bolt = .16 + Math.random() * .2; } this.bolt *= Math.exp(-5.5 * dt); return this.bolt > .004 ? this.bolt * (Math.random() < .3 ? .45 : 1) : 0; }
  _rain(camera, dt) {
    const gl = this.gl, R = this.env.rain || 0, p = this.lastEye, v = this.rainV, e = camera.pos; for (let i = 0; i < 3; i++) { const s = (e[i] - p[i]) / Math.max(dt, 1e-3); v[i] += ((Math.abs(s) < 120 ? s : 0) - v[i]) * .2; p[i] = e[i]; } if (R < .02) return;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); const u = this.prog.use('rain'), n = this.q.rain * R; gl.uniform4f(u.uVel, v[0], v[1], v[2], 0); this._quads(this.emptyVAO, n | 0);
    if (this.road.valid) { this.prog.use('drip'); this._quads(this.emptyVAO, n * .25 | 0); } gl.disable(gl.BLEND);
  }

  // ---------- blocos usados por todas as passadas ----------
  tri() { const gl = this.gl; gl.bindVertexArray(this.emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  bind2D(unit, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  clear() { const gl = this.gl; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.clearDepth(this.clip ? 0 : 1); gl.depthFunc(this.clip ? gl.GREATER : gl.LESS); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
  /** Projeção: invertida em [1..0] quando há EXT_clip_control, senão a convencional. tx, ty = tan(fov/2). */
  perspective(o, tx, ty, n, f) { o.fill(0); o[0] = 1 / tx; o[5] = 1 / ty; o[11] = -1; if (this.clip) { o[10] = n / (f - n); o[14] = n * f / (f - n); } else { o[10] = (f + n) / (n - f); o[14] = 2 * f * n / (n - f); } return o; }
  _depthK(o, n, f) { const u = this.ubo.f; if (this.clip) { u[o] = n * f / (f - n); u[o + 1] = n / (f - n); } else { u[o] = f * n / (n - f); u[o + 1] = ((f + n) / (n - f) - 1) / 2; } }
  frustum(o, m) {
    frustumPlanes(o, m); if (!this.clip) return o; // profundidade invertida: perto é w−z ≥ 0, longe é z ≥ 0
    for (let i = 0; i < 2; i++) { const w = i ? 0 : 1, z = i ? 1 : -1, a = w * m[3] + z * m[2], b = w * m[7] + z * m[6], c = w * m[11] + z * m[10], d = w * m[15] + z * m[14], l = Math.hypot(a, b, c) || 1, k = 16 + i * 4; o[k] = a / l; o[k + 1] = b / l; o[k + 2] = c / l; o[k + 3] = d / l; } return o;
  }
  _bindShared() {
    const gl = this.gl, P = this.post, B = (unit, target, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); }; B(UNIT.uTex, gl.TEXTURE_2D_ARRAY, this.texArray); B(UNIT.uShadow, gl.TEXTURE_2D_ARRAY, this.shadows.tex); B(UNIT.uEnv, gl.TEXTURE_CUBE_MAP, this.cube.tex);
    this.bind2D(UNIT.uLamp, this.lampField.tex); this.bind2D(UNIT.uLampH, this.lampField.hmap); this.bind2D(UNIT.uNoise, this.noise); this.bind2D(UNIT.uAtlas, this.atlas); this.bind2D(UNIT.uRefl, P.refl?.tex || this.blankT); this.bind2D(UNIT.uReflB, P.reflB?.tex || this.blankT); this.bind2D(UNIT.uReflC, P.reflC?.tex || this.blankT); this.bind2D(UNIT.uMap, this.blankT);
  }
  _rebuild() { // limites em vetor contíguo: o descarte percorre isto várias vezes por quadro
    const n = this.statics.length; this.dirty = false; if (!this.bounds || this.bounds.length < n * 6) { const c = Math.ceil(n * 1.3) + 64; this.bounds = new Float32Array(c * 6); this.next = new Int32Array(c); this.visO = new Int32Array(c); this.visC = new Int32Array(c); this.heads = new Int32Array(BINS); }
    const b = this.bounds; for (let i = 0; i < n; i++) { const s = this.statics[i], m = s.cutout ? .5 : 0; for (let c = 0; c < 3; c++) { b[i * 6 + c] = s.min[c] - m; b[i * 6 + 3 + c] = s.max[c] + m; } }
  }
  /** Estáticos visíveis → visO (opacos, de perto para longe) e visC (recortes). mode: 0 cena, 1 reflexos, 2 sombras. small: descarta o que ocupar menos que essa fração da distância. */
  collect(planes, eye, cap, mode, small) {
    const S = this.statics, b = this.bounds, heads = this.heads, next = this.next; heads.fill(-1); let no = 0, nc = 0;
    for (let i = 0, k = 0, n = S.length; i < n; i++, k += 6) {
      const s = S[i]; if (!s.visible || (mode === 1 && !s.reflect) || (mode === 2 && (!s.castShadow || s.decal))) continue;
      const x0 = b[k], y0 = b[k + 1], z0 = b[k + 2], x1 = b[k + 3], y1 = b[k + 4], z1 = b[k + 5], dx = x0 > eye[0] ? x0 - eye[0] : eye[0] > x1 ? eye[0] - x1 : 0, dz = z0 > eye[2] ? z0 - eye[2] : eye[2] > z1 ? eye[2] - z1 : 0, d2 = dx * dx + dz * dz, mx = s.maxDist < cap ? s.maxDist : cap;
      if (d2 > mx * mx || !aabbInFrustum(planes, x0, y0, z0, x1, y1, z1)) continue; if (small) { const e = Math.max(x1 - x0, y1 - y0, z1 - z0); if (e * e < d2 * small * small) continue; }
      if (s.cutout) { this.visC[nc++] = i; continue; } let q = Math.log2(1 + d2 * .004) * 1.6 | 0; if (q >= BINS) q = BINS - 1; next[i] = heads[q]; heads[q] = i;
    }
    for (let q = 0; q < BINS; q++) for (let i = heads[q]; i >= 0; i = next[i]) this.visO[no++] = i; this.nO = no; this.nC = nc;
  }
  _drawList(list, n, u) {
    const gl = this.gl, st = this.stats; let li = -1, lf = -1, ld = false;
    for (let j = 0; j < n; j++) {
      const s = this.statics[list[j]], m = s.mesh, inst = s.inst, ii = inst ? 1 : 0, fade = inst && s.maxDist < 1e6 ? s.maxDist : 0; if (ii !== li || fade !== lf) { gl.uniform2f(u.uInst, ii, fade); li = ii; lf = fade; }
      if (!!s.decal !== ld) { ld = !ld; const k = this.clip ? 1 : -1; if (ld) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2 * k, 8 * k); } else gl.disable(gl.POLYGON_OFFSET_FILL); }
      gl.bindVertexArray(s.vao); if (inst) gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.type, 0, inst); else gl.drawElements(gl.TRIANGLES, m.count, m.type, 0); st.allDraws++; st.allTris += m.count / 3 * (inst || 1);
    }
    if (ld) gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  /** Desenha o resultado de collect(). lvp: matriz da luz nas passadas de sombra. */
  drawStatics(key, cutKey, lvp) {
    const gl = this.gl; if (this.nO) { const u = this.prog.use(key); if (lvp) gl.uniformMatrix4fv(u.uLVP, false, lvp); gl.enable(gl.CULL_FACE); this._drawList(this.visO, this.nO, u); } if (!this.nC) return;
    const u = this.prog.use(cutKey), a2c = cutKey === 'worldcut' && this.q.msaa > 0; if (lvp) gl.uniformMatrix4fv(u.uLVP, false, lvp); gl.disable(gl.CULL_FACE); if (a2c) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); this._drawList(this.visC, this.nC, u); if (a2c) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.CULL_FACE);
  }
  drawModel(q, u) { const gl = this.gl, h = q.mesh; gl.uniformMatrix4fv(u.uM, false, q.m); if (q.mat.doubleSided) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); gl.bindVertexArray(h.vao); gl.drawElements(gl.TRIANGLES, h.count, h.type, 0); this.stats.allDraws++; this.stats.allTris += h.count / 3; }
  _material(M, u) {
    const gl = this.gl, p = M.pearl, op = M.opacity ?? 1, ro = M.roughness ?? .5; gl.uniform3fv(u.uColor, M.color || WHITE); gl.uniform3fv(u.uEmis, M.emissive || BLACK); gl.uniform4f(u.uPbr, M.metallic || 0, ro, M.clearcoat || 0, M.flake || 0); if (p) gl.uniform4f(u.uPearl, p[0], p[1], p[2], 1); else gl.uniform4f(u.uPearl, 0, 0, 0, 0);
    gl.uniform4f(u.uExt, op, M.map ? 1 : 0, M.matte || 0, M.reflect || 0); gl.uniform1f(u.uGlass, M.glass || (op < 1 && !M.additive && ro < .3) ? 1 : 0); gl.uniform1f(u.uAdd, M.additive ? 1 : 0); this.bind2D(UNIT.uMap, M.map || this.blankT);
  }
  /** Malhas da fila que passam no filtro. mode: 0 cena, 1 reflexo planar, 2 cubemap. blend: opacas ou translúcidas (estas, de longe para perto). */
  drawQueue(key, planes, mode, blend) {
    const gl = this.gl, V = this.sorted, e = this.eye; let n = 0; V.length = 0;
    for (let i = 0; i < this.qn; i++) { const q = this.queue[i]; if (q.blend !== blend || (mode === 1 && !q.reflect) || (mode === 2 && !q.envmap) || !sphereInFrustum(planes, q.x, q.y, q.z, q.r)) continue; q.d = (q.m[12] - e[0]) ** 2 + (q.m[13] - e[1]) ** 2 + (q.m[14] - e[2]) ** 2; V.push(q); n++; } if (!n) return;
    if (blend) { V.sort((a, b) => Math.abs(b.d - a.d) > 4 ? b.d - a.d : a.i - b.i); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
    const u = this.prog.use(key); let last = null; for (let i = 0; i < n; i++) { const q = V[i]; if (q.mat !== last) this._material(last = q.mat, u); this.drawModel(q, u); } if (blend) { gl.disable(gl.BLEND); gl.depthMask(true); } gl.enable(gl.CULL_FACE);
  }
  drawSky(key, invView, mirror) { const gl = this.gl, u = this.prog.use(key); gl.depthFunc(this.clip ? gl.GEQUAL : gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.uniformMatrix4fv(u.uInvView, false, invView); gl.uniform2f(u.uFlip, mirror ? 1 : 0, this.clip ? 0 : 1); this.tri(); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.depthFunc(this.clip ? gl.GREATER : gl.LESS); }
  /** Halos dos postes e brilhos do quadro. 'glow' testa oclusão pela textura de profundidade; 'glowc' (cubemap) usa o teste comum. below: descarta o que está sob o plano do reflexo. */
  drawGlows(key, below) {
    const gl = this.gl, L = this.lampField, lamps = L.halos && this.env.night > .12, own = this.glows.n && key === 'glow'; if (!lamps && !own) return; const u = this.prog.use(key); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE); if (key === 'glow') gl.disable(gl.DEPTH_TEST);
    if (lamps) { gl.uniform2f(u.uOn, 1, below ? 1 : 0); this._quads(L.vao, L.halos); } if (own) { gl.uniform2f(u.uOn, 0, below ? 1 : 0); this._quads(this.glows.vao, this.glows.n); } gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
  }
  drawParticles() { const gl = this.gl, I = this.fx.parts.inst; if (!I.n) return; this.prog.use('part'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); this._quads(I.vao, I.n); gl.disable(gl.BLEND); }

  // ---------- medição ----------
  _timerBegin() { if (!this.timer) return; const gl = this.gl; this.query = this.queries.find(q => !q.busy) || null; if (!this.query) { if (this.queries.length > 5) return; this.queries.push(this.query = { q: gl.createQuery(), busy: false }); } gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.query.q); }
  _timerEnd() {
    const gl = this.gl, T = this.timer; if (!T) return; if (this.query) { gl.endQuery(T.TIME_ELAPSED_EXT); this.query.busy = true; this.query = null; } const bad = gl.getParameter(T.GPU_DISJOINT_EXT);
    for (const q of this.queries) if (q.busy && gl.getQueryParameter(q.q, gl.QUERY_RESULT_AVAILABLE)) { q.busy = false; if (!bad) this.stats.gpuMs += (gl.getQueryParameter(q.q, gl.QUERY_RESULT) / 1e6 - this.stats.gpuMs) * .2; }
  }
  /** Resolução dinâmica em degraus, com histerese e espera crescente para não oscilar. */
  _autoScale(dt) {
    if (!this.opts.autoScale || this.opts.retro || !(dt > 0) || dt > .1) return;
    const hasGpu = !!(this.timer && this.stats.gpuMs > .5), sample = hasGpu ? this.stats.gpuMs : dt * 1000;
    const a = 1 - Math.exp(-dt * 2.5); this.load += (sample - this.load) * a; this.dynT += dt;
    const hi = hasGpu ? 16.6 : 19.5, lo = hasGpu ? 11.2 : 16.9;
    if (this.load > hi && this.dynT >= 2.0 && this.dyn > .56) {
      this.dyn = Math.max(.55, +(this.dyn - .1).toFixed(2)); this.dynT = 0; this.upCool = Math.min(12, this.upCool * 1.4);
    } else if (this.load < lo && (!hasGpu ? this.stats.ms < 6.5 : true) && this.dynT >= this.upCool && this.dyn < 1) {
      this.dyn = Math.min(1, +(this.dyn + .1).toFixed(2)); this.dynT = 0;
    }
  }
  /** Libera tudo que o renderizador criou, inclusive as malhas estáticas (as de createMesh/createTexture são de quem as criou). */
  dispose() {
    const gl = this.gl; this.canvas.removeEventListener('webglcontextlost', this._onLost); this.canvas.removeEventListener('webglcontextrestored', this._onRestored); for (const s of [...this.statics]) this.removeStatic(s);
    for (const o of [this.lampField, this.decals, this.glows, this.fx.parts, this.fx.skids, this.ubo]) o.dispose(); this.post.free(); this.shadows.free(); this.cube.free(); this.prog.clear(); for (const t of [this.noise, this.atlas, this.texArray, this.blankT]) gl.deleteTexture(t); gl.deleteVertexArray(this.emptyVAO); for (const q of this.queries) gl.deleteQuery(q.q);
  }
}
