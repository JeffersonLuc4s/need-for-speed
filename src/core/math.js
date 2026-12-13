// Matemática compartilhada. Convenções: Y para cima, metros, segundos, radianos, destro.
// Frente local = -Z, direita local = +X. yaw positivo = anti-horário visto de cima (vira à ESQUERDA).
// No mapa: x → leste, z → sul (logo, (x, z) desenha direto em um canvas 2D, norte para cima).
export const PI = Math.PI, TAU = Math.PI * 2, DEG = Math.PI / 180;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => a === b ? 0 : clamp01((v - a) / (b - a));
export const remap = (v, a, b, c, d) => c + (d - c) * invLerp(a, b, v);
export const smoothstep = (a, b, v) => { const t = invLerp(a, b, v); return t * t * (3 - 2 * t); };
export const sign = v => v < 0 ? -1 : 1;
/** Aproximação exponencial independente de framerate. lambda = 1/constante de tempo. */
export const damp = (cur, target, lambda, dt) => target + (cur - target) * Math.exp(-lambda * dt);
export const approach = (cur, target, maxDelta) => cur < target ? Math.min(cur + maxDelta, target) : Math.max(cur - maxDelta, target);
export const wrapAngle = a => { a = (a + PI) % TAU; return a < 0 ? a + PI : a - PI; };
export const dampAngle = (cur, target, lambda, dt) => cur + wrapAngle(target - cur) * (1 - Math.exp(-lambda * dt));
export const hypot2 = (x, z) => Math.sqrt(x * x + z * z);

/** Direção horizontal "para frente" de um yaw: [x, z]. */
export const yawForwardX = yaw => -Math.sin(yaw);
export const yawForwardZ = yaw => -Math.cos(yaw);
/** Yaw cuja frente aponta para (dx, dz). */
export const yawFromDir = (dx, dz) => Math.atan2(-dx, -dz);

// ---------- vec3 ----------
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const vcopy = (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; };
export const vset = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };
export const vadd = (o, a, b) => { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; o[2] = a[2] + b[2]; return o; };
export const vsub = (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; };
export const vscale = (o, a, s) => { o[0] = a[0] * s; o[1] = a[1] * s; o[2] = a[2] * s; return o; };
export const vmad = (o, a, b, s) => { o[0] = a[0] + b[0] * s; o[1] = a[1] + b[1] * s; o[2] = a[2] + b[2] * s; return o; };
export const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vlen = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const vdist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
export const vcross = (o, a, b) => {
  const ax = a[0], ay = a[1], az = a[2], bx = b[0], by = b[1], bz = b[2];
  o[0] = ay * bz - az * by; o[1] = az * bx - ax * bz; o[2] = ax * by - ay * bx; return o;
};
export const vnorm = (o, a) => { const l = vlen(a) || 1; o[0] = a[0] / l; o[1] = a[1] / l; o[2] = a[2] / l; return o; };
export const vlerp = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };

// ---------- mat4 (column-major, Float32Array(16)) ----------
export const m4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
export const mIdentity = o => { o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o; };
export const mCopy = (o, a) => { o.set(a); return o; };
export function mMul(o, a, b) {
  const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7];
  const a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11], a12 = a[12], a13 = a[13], a14 = a[14], a15 = a[15];
  for (let i = 0; i < 16; i += 4) {
    const x = b[i], y = b[i + 1], z = b[i + 2], w = b[i + 3];
    o[i] = a0 * x + a4 * y + a8 * z + a12 * w; o[i + 1] = a1 * x + a5 * y + a9 * z + a13 * w;
    o[i + 2] = a2 * x + a6 * y + a10 * z + a14 * w; o[i + 3] = a3 * x + a7 * y + a11 * z + a15 * w;
  }
  return o;
}
export function mPerspective(o, fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2); o.fill(0);
  o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = 2 * far * near / (near - far); return o;
}
export function mOrtho(o, l, r, b, t, n, f) {
  o.fill(0); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
  o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1; return o;
}
/** Matriz de visão (mundo → câmera). */
export function mLookAt(o, eye, target, up = [0, 1, 0]) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0; o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0; o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
  o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]); o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]); o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]); o[15] = 1;
  return o;
}
export function mInvert(o, a) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!d) return mIdentity(o); d = 1 / d;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d; o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d; o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d; o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d; o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
  return o;
}
export const mTranslation = (o, x, y, z) => { mIdentity(o); o[12] = x; o[13] = y; o[14] = z; return o; };
export const mScaling = (o, x, y, z) => { o.fill(0); o[0] = x; o[5] = y; o[10] = z; o[15] = 1; return o; };
/** Translação * Ry(yaw) * Rx(pitch) * Rz(roll). pitch>0 levanta o nariz; roll>0 inclina para a esquerda. */
export function mCompose(o, x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
  o[0] = (cy * cz + sy * sx * sz) * s; o[1] = cx * sz * s; o[2] = (-sy * cz + cy * sx * sz) * s; o[3] = 0;
  o[4] = (-cy * sz + sy * sx * cz) * s; o[5] = cx * cz * s; o[6] = (sy * sz + cy * sx * cz) * s; o[7] = 0;
  o[8] = sy * cx * s; o[9] = -sx * s; o[10] = cy * cx * s; o[11] = 0;
  o[12] = x; o[13] = y; o[14] = z; o[15] = 1; return o;
}
/** Matriz com base dada por frente (fx,fz no plano) e normal do solo n. Útil para apoiar objetos na pista. */
export function mFromYawNormal(o, x, y, z, yaw, nx, ny, nz) {
  const fx0 = -Math.sin(yaw), fz0 = -Math.cos(yaw);
  const d = fx0 * nx + fz0 * nz; let fx = fx0 - d * nx, fy = -d * ny, fz = fz0 - d * nz;
  const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
  const rx = fy * nz - fz * ny, ry = fz * nx - fx * nz, rz = fx * ny - fy * nx; // f × n = direita
  o[0] = rx; o[1] = ry; o[2] = rz; o[3] = 0; o[4] = nx; o[5] = ny; o[6] = nz; o[7] = 0; o[8] = -fx; o[9] = -fy; o[10] = -fz; o[11] = 0;
  o[12] = x; o[13] = y; o[14] = z; o[15] = 1; return o;
}
export const mPoint = (o, m, p) => { const x = p[0], y = p[1], z = p[2]; o[0] = m[0] * x + m[4] * y + m[8] * z + m[12]; o[1] = m[1] * x + m[5] * y + m[9] * z + m[13]; o[2] = m[2] * x + m[6] * y + m[10] * z + m[14]; return o; };
export const mDir = (o, m, p) => { const x = p[0], y = p[1], z = p[2]; o[0] = m[0] * x + m[4] * y + m[8] * z; o[1] = m[1] * x + m[5] * y + m[9] * z; o[2] = m[2] * x + m[6] * y + m[10] * z; return o; };

// ---------- frustum ----------
/** 6 planos (nx,ny,nz,d) em Float32Array(24) a partir de viewProj. */
export function frustumPlanes(o, m) {
  for (let i = 0; i < 6; i++) {
    const r = i >> 1, s = i & 1 ? -1 : 1, k = i * 4;
    const a = m[3] + s * m[r], b = m[7] + s * m[4 + r], c = m[11] + s * m[8 + r], d = m[15] + s * m[12 + r], l = Math.hypot(a, b, c) || 1;
    o[k] = a / l; o[k + 1] = b / l; o[k + 2] = c / l; o[k + 3] = d / l;
  }
  return o;
}
export function sphereInFrustum(p, x, y, z, r) {
  for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false;
  return true;
}
export function aabbInFrustum(p, x0, y0, z0, x1, y1, z1) {
  for (let i = 0; i < 24; i += 4) {
    const a = p[i], b = p[i + 1], c = p[i + 2];
    if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
  }
  return true;
}

// ---------- geometria 2D (plano xz) ----------
/** Ponto mais próximo do segmento. Retorna t∈[0,1]. */
export function segT(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  return l2 ? clamp01(((px - ax) * dx + (pz - az) * dz) / l2) : 0;
}
/** Interseção de segmentos: null ou [t, u]. */
export function segIntersect(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}
/** Cor sRGB '#rrggbb' → [r,g,b] linear. */
export function hexToLinear(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
}
