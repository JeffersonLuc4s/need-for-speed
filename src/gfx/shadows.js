// Passadas auxiliares: cascatas de sombra do sol/lua e cubemap dinâmico em torno do carro.
import { m4, mMul, mInvert, mLookAt, frustumPlanes, sphereInFrustum } from '../core/math.js';
import { makeTexture, UNIT } from './glutil.js';
import { CASCADE_RADIUS } from './quality.js';
import { O } from './frame.js';

/** Cada cascata cobre uma esfera à frente da câmera, presa a passos de um texel; as distantes só são refeitas de tempos em tempos. */
export class Shadows {
  constructor(r) { this.r = r; this.list = CASCADE_RADIUS.map(R => ({ R, m: m4(), tex: m4(), planes: new Float32Array(24), texel: 1, cx: 1e9, cy: 0, cz: 0, draw: false })); this.X = new Float32Array(3); this.Y = new Float32Array(3); }
  resize() {
    const gl = this.r.gl, n = this.r.q.shadowRes; this.free(); this.tex = makeTexture(gl, gl.TEXTURE_2D_ARRAY, n, n, gl.DEPTH_COMPONENT24, { depth: 3, compare: true });
    this.fbo = [0, 1, 2].map(i => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.tex, 0, i); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); return f; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.invalidate();
  }
  invalidate() { for (const c of this.list) c.cx = 1e9; }
  setSun(s) { const r = Math.hypot(s[0], s[2]) || 1e-3; this.X.set([s[2] / r, 0, -s[0] / r]); this.Y.set([-s[1] * s[0] / r, r, -s[1] * s[2] / r]); this.invalidate(); }
  plan(camera) {
    const r = this.r, S = r.sun, X = this.X, Y = this.Y, n = r.q.shadowRes, e = camera.pos, f = r.fwd, fl = Math.hypot(f[0], f[2]) || 1, zo = r.clip ? 1 : 2;
    for (let i = 0; i < 3; i++) {
      const c = this.list[i]; c.draw = false; if (i >= r.q.cascades) continue;
      const R = c.R, k = i ? .72 : .6, x = e[0] + f[0] / fl * R * k, y = e[1] - 1, z = e[2] + f[2] / fl * R * k, moved = Math.hypot(x - c.cx, y - c.cy, z - c.cz);
      const step = i === 1 ? (r.q.cascades <= 2 ? 3 : 2) : 6;
      if (i && moved < R * .28 && (r.frame + i) % step) continue;
      c.draw = true; c.cx = x; c.cy = y; c.cz = z; const t = c.texel = 2 * R / n, a = 1 / R, m = c.m, q = c.tex;
      const px = Math.round((x * X[0] + z * X[2]) / t) * t, py = Math.round((x * Y[0] + y * Y[1] + z * Y[2]) / t) * t, pz = Math.round(x * S[0] + y * S[1] + z * S[2]), near = pz + R + 420, D = 2 * R + 480;
      for (let j = 0; j < 3; j++) { m[j * 4] = X[j] * a; m[j * 4 + 1] = Y[j] * a; m[j * 4 + 2] = -S[j] / D * zo; m[j * 4 + 3] = 0; } m[12] = -px * a; m[13] = -py * a; m[14] = near / D * zo - (zo - 1); m[15] = 1;
      for (let j = 0; j < 16; j += 4) { q[j] = (m[j] + m[j + 3]) * .5; q[j + 1] = (m[j + 1] + m[j + 3]) * .5; q[j + 2] = r.clip ? m[j + 2] : (m[j + 2] + m[j + 3]) * .5; q[j + 3] = m[j + 3]; }
      frustumPlanes(c.planes, m); if (r.clip) { c.planes[16] = m[2] * D; c.planes[17] = m[6] * D; c.planes[18] = m[10] * D; c.planes[19] = m[14] * D; }
    }
  }
  render() {
    const r = this.r, gl = r.gl, n = r.q.shadowRes; gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clearDepth(1); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); gl.disable(gl.BLEND);
    for (let i = 0; i < 3; i++) {
      const c = this.list[i]; if (!c.draw) continue; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[i]); gl.viewport(0, 0, n, n); gl.clear(gl.DEPTH_BUFFER_BIT);
      const cap = Math.min(c.R * 2.2 + 120, r.q.shadowDist || 360), sm = i === 0 ? 0 : i === 1 ? .018 : .032;
      r.collect(c.planes, r.eye, cap, 2, sm); if (i >= (r.q.shadowCut ?? 2)) r.nC = 0; r.drawStatics('wd', 'wdcut', c.m);
      if (i > 1) continue; const u = r.prog.use('md'); gl.uniformMatrix4fv(u.uLVP, false, c.m); for (let j = 0; j < r.qn; j++) { const q = r.queue[j]; if (q.cast && !q.blend && sphereInFrustum(c.planes, q.x, q.y, q.z, q.r)) r.drawModel(q, u); }
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  free() { const gl = this.r.gl; if (!this.tex) return; gl.deleteTexture(this.tex); this.fbo.forEach(f => gl.deleteFramebuffer(f)); this.tex = null; }
}

const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
/** Uma face por quadro (todas na largada ou após um salto); os mips servem de reflexo rugoso. */
export class EnvCube {
  constructor(r) { this.r = r; this.pos = [1e9, 0, 0]; this.tgt = [0, 0, 0]; this.view = m4(); this.vp = m4(); this.inv = m4(); this.proj = m4(); this.planes = new Float32Array(24); this.face = 0; this.left = 6; r.perspective(this.proj, 1, 1, .3, 1500); }
  resize() {
    const gl = this.r.gl, n = this.r.q.env || 1; this.free(); this.left = 6; this.tex = makeTexture(gl, gl.TEXTURE_CUBE_MAP, n, n, this.r.fmt.small, { min: gl.LINEAR_MIPMAP_LINEAR, levels: Math.log2(n) + 1 | 0 }); this.fbo = gl.createFramebuffer(); this.rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, n, n); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  render(focus) {
    const r = this.r, gl = r.gl, f = r.ubo.f, n = r.q.env, p = this.pos; if (Math.hypot(focus[0] - p[0], focus[2] - p[2]) > 40) this.left = 6;
    if (!this.left && (r.q.envStep || 1) > 1 && r.frame % r.q.envStep) return;
    let count = this.left || (n > 200 ? 2 : 1); this.left = 0; p[0] = focus[0]; p[1] = focus[1] + .9; p[2] = focus[2];
    const sm = n <= 64 ? .06 : n <= 128 ? .045 : .03;
    for (; count > 0; count--) {
      const i = this.face = (this.face + 1) % 6, [d, up] = FACES[i], t = this.tgt; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, this.tex, 0); gl.viewport(0, 0, n, n); r.clear();
      for (let k = 0; k < 3; k++) t[k] = p[k] + d[k]; mLookAt(this.view, p, t, up); mMul(this.vp, this.proj, this.view); mInvert(this.inv, this.view); r.frustum(this.planes, this.vp);
      f.set(this.vp, O.vp); f.set(this.view, O.view); r.ubo.put3(O.cam, p, r.time); r.ubo.put4(O.scr, n, n, 1 / n, 1 / n); f[O.tan] = f[O.tan + 1] = 1; r.ubo.send('cube');
      r.collect(this.planes, p, r.q.envDist, 1, sm); if (n <= 64) r.nC = 0; r.drawStatics('worldc', 'worldccut'); r.drawQueue('modelc', this.planes, 2, false); r.drawSky('skyc', this.inv, false); r.drawGlows('glowc', false);
    }
    gl.activeTexture(gl.TEXTURE0 + UNIT.uEnv); gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.tex); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  }
  free() { const gl = this.r.gl; if (!this.tex) return; gl.deleteTexture(this.tex); gl.deleteFramebuffer(this.fbo); gl.deleteRenderbuffer(this.rb); this.tex = null; }
}
