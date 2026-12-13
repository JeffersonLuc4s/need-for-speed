// Escrita do bloco uniforme `Frame` (mesma ordem de shaders/common.js) e escolha das luzes dinâmicas do quadro.
export const O = { vp: 0, view: 16, cam: 32, sun: 36, sunC: 40, ambS: 44, ambG: 48, skyT: 52, skyH: 56, glow: 60, fog: 64, lampR: 68, scr: 72, plane: 76, misc: 80, tan: 84, casc: 88, city: 92, refl: 96, sh: 112, lights: 160 };
export const MAX_LIGHTS = 12;
const FLOATS = O.lights + MAX_LIGHTS * 16;

export class FrameBlocks {
  constructor(gl) {
    this.gl = gl; this.f = new Float32Array(FLOATS); this.bufs = {}; this.score = new Float32Array(MAX_LIGHTS); this.pick = new Array(MAX_LIGHTS).fill(null);
    for (const k of ['main', 'refl', 'cube']) { const b = this.bufs[k] = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, this.f.byteLength, gl.DYNAMIC_DRAW); }
  }
  put3(o, v, w) { const f = this.f; f[o] = v[0]; f[o + 1] = v[1]; f[o + 2] = v[2]; f[o + 3] = w; }
  put4(o, a, b, c, d) { const f = this.f; f[o] = a; f[o + 1] = b; f[o + 2] = c; f[o + 3] = d; }
  send(name) { const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.bufs[name]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.f); this.bind(name); }
  bind(name) { this.gl.bindBufferBase(this.gl.UNIFORM_BUFFER, 0, this.bufs[name]); }
  /** Mantém as `max` luzes mais importantes: brilho × alcance, descontada a distância à câmera e o que fica atrás dela. → quantas */
  lights(list, cam, fwd, max) {
    const S = this.score, P = this.pick; let n = 0;
    for (const l of list) {
      const dx = l.pos[0] - cam[0], dy = l.pos[1] - cam[1], dz = l.pos[2] - cam[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), R = l.radius || 10;
      if (dx * fwd[0] + dy * fwd[1] + dz * fwd[2] < -R || d > 260 + R) continue;
      const s = (l.priority || 1) * (l.color[0] + l.color[1] + l.color[2]) * R / (6 + Math.max(0, d - R * .5)); if (s <= 0 || (n === max && s <= S[n - 1])) continue;
      let i = n < max ? n++ : n - 1; while (i > 0 && S[i - 1] < s) { S[i] = S[i - 1]; P[i] = P[i - 1]; i--; } S[i] = s; P[i] = l;
    }
    for (let i = 0; i < n; i++) {
      const l = P[i], o = O.lights + i * 16, d = l.dir, kind = l.beam ? 2 : d && l.cone !== undefined ? 1 : 0; P[i] = null; this.put3(o, l.pos, l.radius || 10); this.put3(o + 4, l.color, kind);
      if (!kind) { this.put4(o + 8, 0, -1, 0, -1); this.put4(o + 12, 0, 1, 0, 1); continue; }
      const L = Math.hypot(d[0], d[1], d[2]) || 1, x = d[0] / L, y = d[1] / L, z = d[2] / L, h = Math.hypot(x, z) || 1e-3, u = l.up, cone = l.cone ?? .8, inner = l.inner ?? Math.min(.999, cone * .5 + .5);
      this.put4(o + 8, x, y, z, cone); if (u) this.put4(o + 12, u[0], u[1], u[2], inner); else this.put4(o + 12, -x * y / h, h, -z * y / h, inner);
    }
    return n;
  }
  dispose() { for (const k in this.bufs) this.gl.deleteBuffer(this.bufs[k]); }
}
