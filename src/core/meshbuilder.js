// Construtor de malhas do MUNDO (formato empacotado de 32 bytes/vértice). Puro JS: roda no Node.
//
// Layout (WORLD_STRIDE = 32):
//   0  f32x3 posição (m, espaço do mundo ou do prop)
//  12  i8x4n normal.xyz + w (w: balanço ao vento 0..1 em folhagem)
//  16  f32x2 uv (repetível)
//  24  u8x4n cor sRGB rgb (multiplica o albedo) + a (intensidade emissiva / brilho próprio 0..1)
//  28  u8x4  layer (índice em TEX), kind (KIND.*), ao (0..255 = 0..1), seed (aleatório por objeto)
export const WORLD_STRIDE = 32;
export const KIND = {
  STD: 0,      // opaco difuso comum
  ROAD: 1,     // asfalto: recebe molhado/reflexo; alpha da textura = brilho da tinta/rugosidade
  FACADE: 2,   // fachada: alpha da textura = máscara de janela (acende à noite por janela, usando seed)
  EMISSIVE: 3, // neon/letreiro/luminária: cor da textura*cor emitida com força `a`
  FOLIAGE: 4,  // recorte por alpha (malha "cutout"), dupla face, balança ao vento
  TERRAIN: 5,  // terreno: layer = textura base; cor.rgb = pesos de mistura (grama, rocha, areia)
  WATER: 6,    // mar/rio
  METAL: 7,    // vidro/metal refletivo (env map)
  BLINK: 8,    // luz que pisca (torres, obras); seed = fase
  TRAFFIC: 9,  // semáforo; seed codifica grupo e cor
};
const N = v => { const q = Math.round(v * 127); return q < -127 ? -127 : q > 127 ? 127 : q; };

export class MeshBuilder {
  constructor(vcap = 1024, icap = 2048) {
    this.buf = new ArrayBuffer(vcap * WORLD_STRIDE); this.views();
    this.idx = new Uint32Array(icap); this.vcap = vcap; this.icap = icap; this.reset();
  }
  views() { this.f = new Float32Array(this.buf); this.i8 = new Int8Array(this.buf); this.u8 = new Uint8Array(this.buf); }
  reset() { this.nv = 0; this.ni = 0; this.layer = 0; this.kind = 0; this.ao = 255; this.seed = 0; this.col = [255, 255, 255, 0]; this.min = [1e9, 1e9, 1e9]; this.max = [-1e9, -1e9, -1e9]; return this; }
  /** Estado aplicado aos próximos vértices. cor: 0..255 sRGB; emis: 0..255. */
  mat(layer, kind = KIND.STD, color, emis = 0) { this.layer = layer; this.kind = kind; if (color) { this.col[0] = color[0]; this.col[1] = color[1]; this.col[2] = color[2]; } else this.col[0] = this.col[1] = this.col[2] = 255; this.col[3] = emis; return this; }
  vert(x, y, z, nx, ny, nz, u, v, nw = 0) {
    if (this.nv === this.vcap) { this.vcap *= 2; const b = new ArrayBuffer(this.vcap * WORLD_STRIDE); new Uint8Array(b).set(this.u8); this.buf = b; this.views(); }
    const i = this.nv++, f = i * 8, b = i * 32;
    this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z; this.i8[b + 12] = N(nx); this.i8[b + 13] = N(ny); this.i8[b + 14] = N(nz); this.i8[b + 15] = N(nw);
    this.f[f + 4] = u; this.f[f + 5] = v; this.u8[b + 24] = this.col[0]; this.u8[b + 25] = this.col[1]; this.u8[b + 26] = this.col[2]; this.u8[b + 27] = this.col[3];
    this.u8[b + 28] = this.layer; this.u8[b + 29] = this.kind; this.u8[b + 30] = this.ao; this.u8[b + 31] = this.seed;
    if (x < this.min[0]) this.min[0] = x; if (y < this.min[1]) this.min[1] = y; if (z < this.min[2]) this.min[2] = z;
    if (x > this.max[0]) this.max[0] = x; if (y > this.max[1]) this.max[1] = y; if (z > this.max[2]) this.max[2] = z;
    return i;
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.icap) { this.icap *= 2; const n = new Uint32Array(this.icap); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  /** Quad a,b,c,d em ordem anti-horária vista de fora. uvs: [u0,v0,u1,v1] mapeia a→(u0,v0) b→(u1,v0) c→(u1,v1) d→(u0,v1). */
  quad(a, b, c, d, uv = [0, 0, 1, 1], n) {
    if (!n) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    }
    const i = this.vert(a[0], a[1], a[2], n[0], n[1], n[2], uv[0], uv[1]); this.vert(b[0], b[1], b[2], n[0], n[1], n[2], uv[2], uv[1]);
    this.vert(c[0], c[1], c[2], n[0], n[1], n[2], uv[2], uv[3]); this.vert(d[0], d[1], d[2], n[0], n[1], n[2], uv[0], uv[3]);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3); return i;
  }
  /** Caixa orientada: centro da BASE (cx,y0,cz), tamanho (sx,sy,sz), yaw. uvScale: metros por repetição (0 = 0..1 por face). faces: máscara 'nsewtb'. */
  box(cx, y0, cz, sx, sy, sz, yaw = 0, uvScale = 0, faces = 'nsewt') {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2, y1 = y0 + sy;
    const P = (x, y, z) => [cx + x * c + z * s, y, cz - x * s + z * c];
    const U = (w, h) => uvScale ? [0, 0, w / uvScale, h / uvScale] : [0, 0, 1, 1];
    for (const f of faces) {
      if (f === 's') this.quad(P(-hx, y0, hz), P(hx, y0, hz), P(hx, y1, hz), P(-hx, y1, hz), U(sx, sy));
      else if (f === 'n') this.quad(P(hx, y0, -hz), P(-hx, y0, -hz), P(-hx, y1, -hz), P(hx, y1, -hz), U(sx, sy));
      else if (f === 'e') this.quad(P(hx, y0, hz), P(hx, y0, -hz), P(hx, y1, -hz), P(hx, y1, hz), U(sz, sy));
      else if (f === 'w') this.quad(P(-hx, y0, -hz), P(-hx, y0, hz), P(-hx, y1, hz), P(-hx, y1, -hz), U(sz, sy));
      else if (f === 't') this.quad(P(-hx, y1, hz), P(hx, y1, hz), P(hx, y1, -hz), P(-hx, y1, -hz), U(sx, sz));
      else if (f === 'b') this.quad(P(-hx, y0, -hz), P(hx, y0, -hz), P(hx, y0, hz), P(-hx, y0, hz), U(sx, sz));
    }
    return this;
  }
  /** Cilindro/cone vertical com base em (cx,y0,cz). */
  cyl(cx, y0, cz, r0, r1, h, seg = 8, uv = [1, 1], cap = true) {
    const base = this.nv, sl = (r0 - r1) / (h || 1), k = 1 / Math.hypot(1, sl);
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.vert(cx + c * r0, y0, cz + s * r0, c * k, sl * k, s * k, i / seg * uv[0], 0); this.vert(cx + c * r1, y0 + h, cz + s * r1, c * k, sl * k, s * k, i / seg * uv[0], uv[1]); }
    for (let i = 0; i < seg; i++) { const a = base + i * 2; this.tri(a, a + 1, a + 3); this.tri(a, a + 3, a + 2); }
    if (cap && r1 > 0.001) { const c0 = this.vert(cx, y0 + h, cz, 0, 1, 0, .5, .5); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; this.vert(cx + Math.cos(a) * r1, y0 + h, cz + Math.sin(a) * r1, 0, 1, 0, .5 + Math.cos(a) * .5, .5 + Math.sin(a) * .5); } for (let i = 0; i < seg; i++) this.tri(c0, c0 + i + 2, c0 + i + 1); }
    return this;
  }
  get empty() { return this.ni === 0; }
  /** → { vertices:ArrayBuffer, indices:Uint32Array, vertexCount, min, max } (formato "WorldMesh") */
  build() { return { format: 'world', vertices: this.buf.slice(0, this.nv * WORLD_STRIDE), indices: this.idx.slice(0, this.ni), vertexCount: this.nv, min: [...this.min], max: [...this.max] }; }
}
