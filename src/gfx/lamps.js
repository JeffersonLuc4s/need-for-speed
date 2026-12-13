// Postes: mapa de luz visto de cima (assado uma vez na GPU) e halos instanciados.
import { makeTexture } from './glutil.js';

export class LampField {
  constructor(gl, prog, hdrFormat) { this.gl = gl; this.prog = prog; this.fmt = hdrFormat; this.rect = new Float32Array(4); this.count = 0; this.blank(); }
  blank() { const gl = this.gl; this.tex = makeTexture(gl, gl.TEXTURE_2D, 1, 1, gl.RGBA8); this.hmap = makeTexture(gl, gl.TEXTURE_2D, 1, 1, gl.RGBA8); this.rect.set([0, 0, 1e-6, 1e-6]); }
  set(lamps, maxSize) {
    const gl = this.gl; this.dispose(); this.count = lamps.length; if (!lamps.length) return this.blank();
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const l of lamps) { const r = (l.radius || 16) * 1.6 + 8; x0 = Math.min(x0, l.x - r); x1 = Math.max(x1, l.x + r); z0 = Math.min(z0, l.z - r); z1 = Math.max(z1, l.z + r); }
    const W = x1 - x0, D = z1 - z0, mpt = Math.max(W, D) / maxSize > .25 ? Math.max(W, D) / maxSize : .25, w = Math.max(4, Math.ceil(W / mpt)), h = Math.max(4, Math.ceil(D / mpt)), k = 4; this.rect.set([x0, z0, 1 / W, 1 / D]);
    const a = new Float32Array(lamps.length * 8), g = new Float32Array(lamps.length * 12); let halos = 0;
    lamps.forEach((l, i) => { const c = l.color || [1, .62, .3], I = l.intensity ?? 1; a.set([l.x, l.y, l.z, l.radius || 16, c[0] * 4, c[1] * 4, c[2] * 4, I], i * 8); if (l.halo !== false) { const q = Math.min(1.6, Math.sqrt(I)); g.set([l.x, l.y, l.z, 1.7 * q, c[0] * 3.4 * q, c[1] * 3.4 * q, c[2] * 3.4 * q, 3800, 0, 0, 0, 0], halos++ * 12); } });
    const vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); this.attr(2, 32);
    const pass = (key, ifmt, tw, th, grow) => { const t = makeTexture(gl, gl.TEXTURE_2D, tw, th, ifmt), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, tw, th); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); const u = this.prog.use(key); gl.uniform4fv(u.uRect, this.rect); gl.uniform1f(u.uGrow, grow); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.length); gl.deleteFramebuffer(f); return t; };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.tex = pass('bake', this.fmt.small, w, h, 1); this.hmap = pass('bakeh', this.fmt.height, Math.ceil(w / k), Math.ceil(h / k), 1.6); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteVertexArray(vao); gl.deleteBuffer(vb);
    if (halos) { this.vao = gl.createVertexArray(); this.vb = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, g.subarray(0, halos * 12), gl.STATIC_DRAW); this.attr(3, 48); } gl.bindVertexArray(null); this.halos = halos;
  }
  attr(n, stride) { const gl = this.gl; for (let i = 0; i < n; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride, i * 16); gl.vertexAttribDivisor(i, 1); } }
  dispose() { const gl = this.gl; gl.deleteTexture(this.tex); gl.deleteTexture(this.hmap); if (this.vao) { gl.deleteVertexArray(this.vao); gl.deleteBuffer(this.vb); this.vao = null; } this.halos = 0; }
}
