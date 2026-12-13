// Utilidades WebGL2: cache de programas com compilação paralela, alvos de renderização e texturas.
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision mediump sampler2DArrayShadow; precision highp samplerCube;
`;
/** Unidade fixa de cada sampler: ligada uma vez por quadro, nunca por draw. */
export const UNIT = { uTex: 0, uMap: 1, uLamp: 2, uLampH: 3, uShadow: 4, uEnv: 5, uRefl: 6, uReflB: 7, uNoise: 8, uAtlas: 9, uDepth: 10, uSrc: 11, uSrc2: 12, uSrc3: 13, uReflC: 14 };

export class Programs {
  constructor(gl) { this.gl = gl; this.par = gl.getExtension('KHR_parallel_shader_compile'); this.defs = new Map(); this.map = new Map(); }
  define(key, vs, fs, defines = '') { this.defs.set(key, [vs, fs, defines]); }
  /** Dispara a compilação sem esperar o resultado. */
  start(key) {
    const old = this.map.get(key); if (old) return old;
    const gl = this.gl, [vs, fs, defines] = this.defs.get(key), p = gl.createProgram(), sh = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, HEAD + defines + src); gl.compileShader(s); gl.attachShader(p, s); sh.push(s); }
    gl.linkProgram(p); const e = { key, p, sh, u: null }; this.map.set(key, e); return e;
  }
  ready(key) { const e = this.start(key); return !!e.u || !this.par || this.gl.getProgramParameter(e.p, this.par.COMPLETION_STATUS_KHR); }
  get(key) {
    const e = this.map.get(key) || this.start(key); if (e.u) return e;
    const gl = this.gl;
    if (!gl.getProgramParameter(e.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`programa ${key}: ` + (e.sh.map(s => gl.getShaderInfoLog(s)).filter(Boolean).join('\n') || gl.getProgramInfoLog(e.p)));
    for (const s of e.sh) gl.deleteShader(s); e.sh = null; e.u = {}; gl.useProgram(e.p);
    for (let i = 0, n = gl.getProgramParameter(e.p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) {
      const a = gl.getActiveUniform(e.p, i), name = a.name.replace('[0]', ''), loc = gl.getUniformLocation(e.p, a.name); if (!loc) continue;
      e.u[name] = loc; if (name in UNIT) gl.uniform1i(loc, UNIT[name]);
    }
    const b = gl.getUniformBlockIndex(e.p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(e.p, b, 0);
    return e;
  }
  use(key) { const e = this.get(key); this.gl.useProgram(e.p); return e.u; }
  /** Esquece programas cujo prefixo não serve mais (troca de qualidade). */
  clear() { for (const e of this.map.values()) this.gl.deleteProgram(e.p); this.map.clear(); this.defs.clear(); }
}

export function makeTexture(gl, target, w, h, ifmt, { filter = gl.LINEAR, min = filter, wrap = gl.CLAMP_TO_EDGE, levels = 1, depth = 0, compare = false } = {}) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(target, t);
  if (depth) gl.texStorage3D(target, levels, ifmt, w, h, depth); else gl.texStorage2D(target, levels, ifmt, w, h);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
  if (compare) { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  return t;
}
/** Alvo de cor com profundidade opcional ('tex' = textura amostrável, 'rb' = renderbuffer) e MSAA opcional. */
export class Target {
  constructor(gl, w, h, ifmt, { depth = null, dfmt = gl.DEPTH_COMPONENT24, samples = 0, filter, wrap } = {}) {
    this.gl = gl; this.w = w; this.h = h; this.samples = samples; this.fbo = gl.createFramebuffer(); this.flat = null; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    if (samples) {
      this.crb = this.rb(ifmt, gl.COLOR_ATTACHMENT0); this.drb = this.rb(dfmt, gl.DEPTH_ATTACHMENT);
    } else {
      this.tex = makeTexture(gl, gl.TEXTURE_2D, w, h, ifmt, { filter, wrap }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
      if (depth === 'rb') this.drb = this.rb(dfmt, gl.DEPTH_ATTACHMENT);
      else if (depth === 'tex') {
        this.dtex = makeTexture(gl, gl.TEXTURE_2D, w, h, dfmt, { filter: gl.NEAREST }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.dtex, 0);
        this.flat = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  rb(fmt, at) { const gl = this.gl, r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (this.samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, fmt, this.w, this.h); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, this.w, this.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r; }
  /** flat = só a cor (para amostrar a própria profundidade enquanto desenha efeitos). */
  bind(flat = false) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, flat ? this.flat : this.fbo); gl.viewport(0, 0, this.w, this.h); }
  dispose() { const gl = this.gl; gl.deleteFramebuffer(this.fbo); if (this.flat) gl.deleteFramebuffer(this.flat); if (this.tex) gl.deleteTexture(this.tex); if (this.dtex) gl.deleteTexture(this.dtex); if (this.crb) gl.deleteRenderbuffer(this.crb); if (this.drb) gl.deleteRenderbuffer(this.drb); }
}
/** Triângulo de tela cheia sem buffers: vértice comum de todas as passadas de imagem. */
export const FULL_VS = `out vec2 vT; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; vT=q; gl_Position=vec4(q*2.-1.,0.,1.); }`;
