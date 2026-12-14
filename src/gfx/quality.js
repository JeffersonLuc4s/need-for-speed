// Tabela de qualidades e registro de todos os programas. O que muda o shader vira #define; o resto são tamanhos de alvo e frequências.
import { FULL_VS } from './glutil.js';
import { WORLD_VS, WORLD_FS, WORLD_DEPTH_FS } from './shaders/world.js';
import { MODEL_VS, MODEL_FS, DEPTH_FS } from './shaders/model.js';
import { SKY_VS, SKY_FS } from './shaders/sky.js';
import { NOISE_FS, ATLAS_FS, STREAK_FS, DOWN_FS, UP_FS, COMP_FS, FXAA_FS, DITHER_FS, CRT_FS } from './shaders/post.js';
import { PART_VS, PART_FS, GLOW_VS, GLOW_FS, DECAL_VS, DECAL_FS, SKID_VS, SKID_FS, RAIN_VS, RAIN_FS, DRIP_VS, DRIP_FS, BAKE_VS, BAKE_FS } from './shaders/fx.js';

// planar/scale: fração da resolução; env: lado do cubemap; dpr: teto do devicePixelRatio; *Dist: alcance (m) das passadas extras.
export const QUALITY = {
  baixa: { scale: .75, msaa: 0, shadows: 1, shadowRes: 1024, cascades: 1, shadowDist: 130, shadowCut: 0, lights: 4, planar: 0, env: 0, interior: 0, lampRes: 2048, bloom: 3, rain: 1200, fx: .5, dpr: 1, reflectDist: 0, reflectSmall: .08, envDist: 0, envStep: 2, drawDist: 950, small: .012 },
  media: { scale: .9, msaa: 0, shadows: 1, shadowRes: 1536, cascades: 2, shadowDist: 220, shadowCut: 1, lights: 6, planar: .34, env: 64, interior: 1, lampRes: 3072, bloom: 4, rain: 2800, fx: .8, dpr: 1.25, reflectDist: 260, reflectSmall: .055, envDist: 95, envStep: 2, drawDist: 1650, small: .006 },
  alta: { scale: 1, msaa: 4, shadows: 2, shadowRes: 2048, cascades: 3, shadowDist: 360, shadowCut: 2, lights: 12, planar: .5, env: 128, interior: 1, lampRes: 4096, bloom: 6, rain: 5500, fx: 1, dpr: 1.5, reflectDist: 520, reflectSmall: .035, envDist: 150, envStep: 1, drawDist: 3500, small: 0 },
  ultra: { scale: 1, msaa: 4, shadows: 2, shadowRes: 3072, cascades: 3, shadowDist: 520, shadowCut: 3, lights: 12, planar: .75, env: 256, interior: 1, lampRes: 4096, bloom: 7, rain: 8000, fx: 1.3, dpr: 2, reflectDist: 1100, reflectSmall: .02, envDist: 280, envStep: 1, drawDist: 1e9, small: 0 },
};
export const CASCADE_RADIUS = [20, 72, 250];
export const RETRO_W = 640, RETRO_H = 448;

const D = o => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `#define ${k} ${v === true ? 1 : v}\n`).join('');

/** Sufixos: cut = recorte, r = reflexo planar (corta abaixo do plano), c = cubemap, d = só profundidade. */
export function defineAll(g, q) {
  const base = { SHADOWS: q.shadows, LIGHTS: q.lights, PLANAR: q.planar > 0, ENVMAP: q.env > 0, INTERIOR: q.interior }, full = D({ FULL: 1, ...base });
  g.define('world', WORLD_VS, WORLD_FS, full);
  g.define('worldcut', WORLD_VS, WORLD_FS, full + D({ CUT: 1, A2C: q.msaa > 0 }));
  g.define('model', MODEL_VS, MODEL_FS, D(base));
  for (const [s, clip] of [['r', 1], ['c', 0]]) {
    const d = D({ SIMPLE: 1, CLIP: clip }) + '#define LIGHTS 0\n';
    g.define('world' + s, WORLD_VS, WORLD_FS, d); g.define('world' + s + 'cut', WORLD_VS, WORLD_FS, d + D({ CUT: 1 }));
    g.define('model' + s, MODEL_VS, MODEL_FS, d); g.define('sky' + s, SKY_VS, SKY_FS, D({ SIMPLE: 1 }));
  }
  g.define('sky', SKY_VS, SKY_FS);
  g.define('wd', WORLD_VS, DEPTH_FS, D({ DEPTH_ONLY: 1 })); g.define('wdcut', WORLD_VS, WORLD_DEPTH_FS, D({ DEPTH_ONLY: 1, CUT: 1 })); g.define('md', MODEL_VS, DEPTH_FS, D({ DEPTH_ONLY: 1 }));
  const L = `#define LIGHTS ${Math.min(6, q.lights)}\n`;
  g.define('part', PART_VS, PART_FS, L); g.define('rain', RAIN_VS, RAIN_FS, L); g.define('drip', DRIP_VS, DRIP_FS, L);
  g.define('glow', GLOW_VS, GLOW_FS, D({ OCCLUDE: 1 })); g.define('glowc', GLOW_VS, GLOW_FS); g.define('decal', DECAL_VS, DECAL_FS); g.define('skid', SKID_VS, SKID_FS);
  g.define('bake', BAKE_VS, BAKE_FS); g.define('bakeh', BAKE_VS, BAKE_FS, D({ HMAP: 1 }));
  for (const [k, f] of [['noise', NOISE_FS], ['atlas', ATLAS_FS], ['streak', STREAK_FS], ['down', DOWN_FS], ['up', UP_FS], ['comp', COMP_FS], ['fxaa', FXAA_FS], ['dither', DITHER_FS], ['crt', CRT_FS]]) g.define(k, FULL_VS, f);
}
