// Cadeia de imagem: alvos do tamanho da tela, bloom, composição (tonemap, gradação, borrão de velocidade), FXAA ou tela de tubo.
import { Target, UNIT } from './glutil.js';
import { O } from './frame.js';

const WHITE = [1, 1, 1], BLACK = [0, 0, 0];

export class Post {
  constructor(r) { this.r = r; this.key = ''; this.bloom = []; this.blur = 0; }
  /** (Re)cria os alvos quando muda o tamanho interno, a qualidade ou o modo retrô. */
  resize(w, h) {
    const r = this.r, gl = r.gl, q = r.q, F = r.fmt, key = `${w}x${h}${r.opts.retro}`; if (key === this.key) return; this.free(); this.key = key;
    this.hdr = new Target(gl, w, h, F.hdr, { depth: 'tex', dfmt: F.depth }); if (q.msaa) this.ms = new Target(gl, w, h, F.hdr, { samples: q.msaa, dfmt: F.depth });
    this.ldr = new Target(gl, w, h, gl.RGBA8); if (r.opts.retro) this.ldr2 = new Target(gl, w, h, gl.RGBA8);
    let bw = w, bh = h; for (let i = 0; i < q.bloom; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); this.bloom.push(new Target(gl, bw, bh, F.small)); }
    if (q.planar) { const rw = Math.max(16, Math.round(w * q.planar)), rh = Math.max(16, Math.round(h * q.planar)); this.refl = new Target(gl, rw, rh, F.small, { depth: 'tex', dfmt: F.depth }); this.reflB = new Target(gl, rw >> 1, rh >> 1, F.small); this.reflC = new Target(gl, rw >> 2, rh >> 2, F.small); }
  }
  free() { for (const k of ['hdr', 'ms', 'ldr', 'ldr2', 'refl', 'reflB', 'reflC']) { this[k]?.dispose(); this[k] = null; } for (const b of this.bloom) b.dispose(); this.bloom = []; this.key = ''; }
  /** Duas versões borradas do reflexo: riscos médios e longos na vertical, quase sem espalhar para os lados. */
  streaks() {
    const r = this.r, gl = r.gl; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); const u = r.prog.use('streak');
    r.bind2D(UNIT.uSrc, this.refl.tex); this.reflB.bind(); gl.uniform4f(u.uDir, 0, .0075, .0016, 0); r.tri(); r.bind2D(UNIT.uSrc, this.reflB.tex); this.reflC.bind(); gl.uniform4f(u.uDir, 0, .042, .0045, 0); r.tri();
  }
  resolve() { if (!this.ms) return; const gl = this.r.gl, H = this.hdr; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, H.fbo); gl.blitFramebuffer(0, 0, H.w, H.h, 0, 0, H.w, H.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); }
  run(view, dt) {
    const r = this.r, gl = r.gl, E = r.env, G = E.grade || {}, B = this.bloom, g = r.prog, o = r.opts, w = this.hdr.w, h = this.hdr.h; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    let u = g.use('down'), src = this.hdr; for (let i = 0; i < B.length; i++) { B[i].bind(); r.bind2D(UNIT.uSrc, src.tex); gl.uniform4f(u.uPar, 1 / src.w, 1 / src.h, .85 / (E.exposure || 1), i ? 0 : 1); r.tri(); src = B[i]; }
    u = g.use('up'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = B.length - 1; i > 0; i--) { B[i - 1].bind(); r.bind2D(UNIT.uSrc, B[i].tex); gl.uniform4f(u.uPar, 1.1 / B[i].w, 1.1 / B[i].h, .86, 0); r.tri(); } gl.disable(gl.BLEND);
    const sp = Math.min(1, Math.max(0, view.speed || 0)), ni = Math.min(1, view.nitro || 0), mb = +o.motionBlur; this.blur += ((sp * sp * .085 + ni * .05) * mb - this.blur) * Math.min(1, dt * 6);
    // ponto de fuga: 90 m à frente da câmera
    const V = r.vp, F = r.fwd, e = r.eye, x = e[0] + F[0] * 90, y = e[1] + F[1] * 90, z = e[2] + F[2] * 90, ww = V[3] * x + V[7] * y + V[11] * z + V[15] || 1, fx = (V[0] * x + V[4] * y + V[8] * z + V[12]) / ww * .5 + .5, fy = (V[1] * x + V[5] * y + V[9] * z + V[13]) / ww * .5 + .5;
    const t = G.tint || WHITE, l = G.lift || BLACK, rain = E.rain || 0; this.ldr.bind(); u = g.use('comp'); r.bind2D(UNIT.uSrc, this.hdr.tex); r.bind2D(UNIT.uSrc2, B[0].tex);
    gl.uniform4f(u.uA, E.exposure ?? 1, E.bloom ?? .5, this.blur, .02 + ni * .05); gl.uniform4f(u.uB, r.time, E.vignette ?? .32, view.damage || 0, view.fade || 0); gl.uniform4f(u.uC, fx, fy, r.aspect, rain > .2 && o.lensDrops !== false && !view.ground ? rain : 0);
    gl.uniform4f(u.uD, t[0], t[1], t[2], G.contrast ?? 1.05); gl.uniform4f(u.uE, l[0], l[1], l[2], G.saturation ?? 1); gl.uniform4f(u.uF, .016 + .012 * E.night, (view.flash || 0) * .6, ni * mb, 0); r.tri();
    const cw = r.canvas.width, ch = r.canvas.height; let last = this.ldr;
    if (o.retro) { this.ldr2.bind(); g.use('dither'); r.bind2D(UNIT.uSrc, this.ldr.tex); r.tri(); last = this.ldr2; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); u = g.use(o.retro ? 'crt' : 'fxaa'); r.bind2D(UNIT.uSrc, last.tex); if (o.retro) gl.uniform4f(u.uPar, w, h, ch, r.time); else gl.uniform4f(u.uPar, 1 / w, 1 / h, 1, 0); r.tri();
    for (const k of [UNIT.uSrc, UNIT.uSrc2, UNIT.uDepth]) r.bind2D(k, r.blankT); gl.bindVertexArray(null);
  }
}
/** Reflexo planar: cena espelhada no plano da pista, com brilhos e partículas, e os borrões verticais. */
export class Mirror {
  constructor(r, m4) { this.r = r; this.M = m4(); this.view = m4(); this.vp = m4(); this.planes = new Float32Array(24); this.eye = [0, 0, 0]; }
  setup(camera, p, mMul) { const [a, b, c, d] = p, M = this.M; M[0] = 1 - 2 * a * a; M[1] = M[4] = -2 * a * b; M[2] = M[8] = -2 * a * c; M[5] = 1 - 2 * b * b; M[6] = M[9] = -2 * b * c; M[10] = 1 - 2 * c * c; M[12] = -2 * a * d; M[13] = -2 * b * d; M[14] = -2 * c * d; M[3] = M[7] = M[11] = 0; M[15] = 1; mMul(this.view, camera.view, M); mMul(this.vp, this.r.proj, this.view); }
  render(camera, [a, b, c, d]) {
    const r = this.r, gl = r.gl, f = r.ubo.f, T = r.post.refl, e = camera.pos, h = 2 * (a * e[0] + b * e[1] + c * e[2] + d), E = this.eye; E[0] = e[0] - a * h; E[1] = e[1] - b * h; E[2] = e[2] - c * h;
    f.set(this.vp, O.vp); f.set(this.view, O.view); r.ubo.put3(O.cam, E, r.time); r.ubo.put4(O.scr, T.w, T.h, 1 / T.w, 1 / T.h); f[O.misc] = 0; r.ubo.send('refl'); r.frustum(this.planes, this.vp);
    T.bind(); r.clear(); gl.frontFace(gl.CW); r.drawQueue('modelr', this.planes, 1, false);
    r.collect(this.planes, E, r.q.reflectDist, 1, r.q.reflectSmall ?? .035); if (r.q.planar < .45) r.nC = 0;
    r.drawStatics('worldr', 'worldrcut'); r.drawSky('skyr', camera.invView, true); r.drawQueue('modelr', this.planes, 1, true); gl.frontFace(gl.CCW);
    T.bind(true); r.bind2D(UNIT.uDepth, T.dtex); r.drawGlows('glow', true); if (r.q.planar >= .45) r.drawParticles(); r.post.streaks();
  }
}
