// Marcas de pneu contínuas num único buffer circular (uma draw call).
const SEG = 6000, SV = 6; // segmentos; floats por vértice: posição, u, força, nascimento

/** Marcas de pneu: anel de segmentos; cada `key` mantém a borda aberta do traço atual. */
export class SkidMarks {
  constructor(gl) {
    this.gl = gl; this.trails = new Map(); this.head = 0; this.used = 0; this.d0 = SEG; this.d1 = 0; this.data = new Float32Array(SEG * 4 * SV); this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, SV * 4, i * 12); }
    const ix = new Uint16Array(SEG * 6); for (let i = 0; i < SEG; i++) { const v = i * 4; ix.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6); } this.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
  }
  add(key, pos, n, width, alpha, time) {
    let t = this.trails.get(key); if (!(alpha > .02)) { if (t) t.on = false; return; }
    if (!t) this.trails.set(key, t = { on: false, has: false, x: 0, y: 0, z: 0, a: 0, e: new Float32Array(6), seg: -1 });
    if (t.on && Math.hypot(pos[0] - t.x, pos[1] - t.y, pos[2] - t.z) > 6) t.on = false;
    if (!t.on) { t.on = true; t.has = false; t.x = pos[0]; t.y = pos[1]; t.z = pos[2]; t.a = 0; t.seg = -1; return; }
    const dx = pos[0] - t.x, dy = pos[1] - t.y, dz = pos[2] - t.z, l = Math.hypot(dx, dy, dz); if (l < .06) return;
    let sx = dy * n[2] - dz * n[1], sy = dz * n[0] - dx * n[2], sz = dx * n[1] - dy * n[0]; const k = width / 2 / (Math.hypot(sx, sy, sz) || 1); sx *= k; sy *= k; sz *= k; const e = t.e, lx = n[0] * .012, ly = n[1] * .012, lz = n[2] * .012;
    if (!t.has) { e[0] = t.x + lx - sx; e[1] = t.y + ly - sy; e[2] = t.z + lz - sz; e[3] = t.x + lx + sx; e[4] = t.y + ly + sy; e[5] = t.z + lz + sz; t.has = true; }
    const stretch = t.seg >= 0 && t.len < .45; let i = t.seg; // trechos curtos alongam o segmento em vez de gastar outro
    if (!stretch) { i = t.seg = this.head; this.head = (this.head + 1) % SEG; this.used = Math.min(SEG, this.used + 1); t.len = 0; this.vert(i, 0, e[0], e[1], e[2], -1, t.a, time); this.vert(i, 1, e[3], e[4], e[5], 1, t.a, time); }
    e[0] = pos[0] + lx - sx; e[1] = pos[1] + ly - sy; e[2] = pos[2] + lz - sz; e[3] = pos[0] + lx + sx; e[4] = pos[1] + ly + sy; e[5] = pos[2] + lz + sz; this.vert(i, 2, e[0], e[1], e[2], -1, alpha, time); this.vert(i, 3, e[3], e[4], e[5], 1, alpha, time);
    t.len += l; t.x = pos[0]; t.y = pos[1]; t.z = pos[2]; t.a = alpha; if (i < this.d0) this.d0 = i; if (i > this.d1) this.d1 = i;
  }
  vert(i, v, x, y, z, u, a, t) { const o = (i * 4 + v) * SV, d = this.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = u; d[o + 4] = a; d[o + 5] = t; }
  upload() { if (this.d1 < this.d0) return; const gl = this.gl, k = 4 * SV; gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, this.d0 * k * 4, this.data, this.d0 * k, (this.d1 - this.d0 + 1) * k); this.d0 = SEG; this.d1 = -1; }
  clear() { this.trails.clear(); this.data.fill(0); this.head = this.used = 0; this.d0 = 0; this.d1 = SEG - 1; }
  dispose() { const gl = this.gl; gl.deleteVertexArray(this.vao); gl.deleteBuffer(this.vb); gl.deleteBuffer(this.ib); }
}
