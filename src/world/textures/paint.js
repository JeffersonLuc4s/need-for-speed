// Ferramentas de pintura das camadas da cidade. Tudo é desenhado com o topo para cima e sai como RGBA com v crescendo para cima.
export const N = 512;
export function surface(w = N, h = w) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return c.getContext('2d', { willReadFrequently: true });
}
export const css = (c, k = 1, a = 1) => `rgba(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0},${a})`;
export function rect(g, x, y, w, h, fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }

let kit = null;
/** Ruídos repetíveis compartilhados: grain (fino) e cloud (manchas). */
function noises(rng) {
  if (kit) return kit; const grain = surface(256), a = grain.createImageData(256, 256); for (let i = 0; i < a.data.length; i += 4) { a.data[i] = a.data[i + 1] = a.data[i + 2] = 128 + (rng.next() - .5) * 120; a.data[i + 3] = 255; } grain.putImageData(a, 0, 0);
  const S = 256, v = new Float32Array(S * S); for (const [n, w] of [[4, .5], [8, .28], [16, .16], [48, .12]]) {
    const L = new Float32Array(n * n).map(() => rng.next()), s = t => t * t * (3 - 2 * t);
    for (let y = 0; y < S; y++) { const fy = y / S * n, y0 = Math.floor(fy), ty = s(fy - y0), y1 = (y0 + 1) % n; for (let x = 0; x < S; x++) { const fx = x / S * n, x0 = Math.floor(fx), tx = s(fx - x0), x1 = (x0 + 1) % n, p = L[y0 * n + x0] + (L[y0 * n + x1] - L[y0 * n + x0]) * tx, q = L[y1 * n + x0] + (L[y1 * n + x1] - L[y1 * n + x0]) * tx; v[y * S + x] += (p + (q - p) * ty) * w; } }
  }
  const cloud = surface(S), b = cloud.createImageData(S, S); for (let i = 0; i < v.length; i++) { const q = Math.max(0, Math.min(255, (v[i] / 1.06 - .5) * 420 + 150)); b.data[i * 4] = b.data[i * 4 + 1] = b.data[i * 4 + 2] = q; b.data[i * 4 + 3] = 255; } cloud.putImageData(b, 0, 0);
  return kit = { grain: grain.canvas, cloud: cloud.canvas };
}
/** Sujeira geral: manchas largas (cloud) e grão fino. */
export function weather(g, rng, cloud = .35, grain = .25, scale = 2) {
  const K = noises(rng), dx = rng.int(0, 255), dy = rng.int(0, 255), tile = (img, s, a) => { g.globalAlpha = a; const w = 256 * s; for (let x = -dx * s % w - w; x < N; x += w) for (let y = -dy * s % w - w; y < N; y += w) g.drawImage(img, x, y, w, w); };
  g.save(); g.globalCompositeOperation = 'multiply'; if (cloud) tile(K.cloud, scale, cloud); g.globalCompositeOperation = 'overlay'; if (grain) tile(K.grain, 1, grain); g.restore();
}
/** Escorridos verticais de sujeira a partir de y, repetíveis na vertical. */
export function drips(g, rng, n, color = [30, 26, 20], a = .25, y0 = null) {
  for (let i = 0; i < n; i++) { const x = rng.range(0, N), y = y0 ?? rng.range(0, N), w = rng.range(2, 12), h = rng.range(50, 200); for (const o of [0, -N]) { const q = g.createLinearGradient(0, y + o, 0, y + o + h); q.addColorStop(0, css(color, 1, a * rng.range(.4, 1))); q.addColorStop(1, css(color, 1, 0)); rect(g, x, y + o, w, h, q); } }
}
/** Junta cor e máscara. mask: contexto (canal R = alpha), número fixo 0..255, ou null para usar o próprio alpha com `base` sob as áreas vazias. */
export function pack(g, mask, base) {
  const n = g.canvas.width, s = g.getImageData(0, 0, n, n).data, a = mask && typeof mask === 'object' ? mask.getImageData(0, 0, n, n).data : null, fix = typeof mask === 'number' ? mask : 255, o = new Uint8Array(n * n * 4), S = new Uint32Array(s.buffer), O = new Uint32Array(o.buffer), flat = base ? (base[2] << 16 | base[1] << 8 | base[0]) >>> 0 : 0;
  for (let y = 0; y < n; y++) { let i = y * n, j = (n - 1 - y) * n; for (let x = 0; x < n; x++, i++, j++) { const p = S[i]; if (base) { const al = p >>> 24; O[j] = ((al < 8 ? flat : p & 0xffffff) | al << 24) >>> 0; } else O[j] = ((p & 0xffffff) | (a ? a[i * 4] : fix) << 24) >>> 0; } }
  return o;
}
