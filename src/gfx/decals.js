// Decalques no chão reenviados a cada quadro: mancha de contato sob os carros e fachos falsos dos carros distantes.
const BLOB = 16, MAXB = 160;

/** Pool instanciado com 4 vec4 por item, reenviado a cada quadro. */
export class InstancePool {
  constructor(gl, max, vec4s) { this.gl = gl; this.max = max; this.n = 0; this.k = vec4s * 4; this.data = new Float32Array(max * this.k); this.vao = gl.createVertexArray(); this.vb = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < vec4s; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, this.k * 4, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); }
  upload() { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW); if (this.n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * this.k); }
  dispose() { this.gl.deleteVertexArray(this.vao); this.gl.deleteBuffer(this.vb); }
}

export class Decals extends InstancePool {
  constructor(gl) { super(gl, MAXB, 4); this.lights = new InstancePool(gl, MAXB, 4); }
  /** Retângulo apoiado no chão: pos = centro, yaw, comprimento, largura (m), normal. kind 0 sombra, 1 facho, 2 halo. */
  add(kind, pos, yaw, len, wid, n, strength, color) {
    const P = kind ? this.lights : this; if (P.n >= P.max) return; const d = P.data, o = P.n++ * BLOB, nx = n ? n[0] : 0, ny = n ? n[1] : 1, nz = n ? n[2] : 0; let fx = -Math.sin(yaw), fz = -Math.cos(yaw), fy = -(fx * nx + fz * nz) / ny; const l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
    d[o] = pos[0] + nx * .015; d[o + 1] = pos[1] + ny * .015; d[o + 2] = pos[2] + nz * .015; d[o + 3] = strength; d[o + 4] = fx * len / 2; d[o + 5] = fy * len / 2; d[o + 6] = fz * len / 2; d[o + 7] = kind; d[o + 8] = (fy * nz - fz * ny) * wid / 2; d[o + 9] = (fz * nx - fx * nz) * wid / 2; d[o + 10] = (fx * ny - fy * nx) * wid / 2; d[o + 11] = 0;
    d[o + 12] = color ? color[0] : 0; d[o + 13] = color ? color[1] : 0; d[o + 14] = color ? color[2] : 0; d[o + 15] = 0;
  }
  reset() { this.n = this.lights.n = 0; }
  dispose() { super.dispose(); this.lights.dispose(); }
}
