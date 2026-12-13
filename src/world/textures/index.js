// Texturas procedurais do mundo: junta os pintores de piso (ground.js, TERRA) e os da cidade.
import { TEX_LIST, TEX_SIZE } from '../texnames.js';
import { RNG } from '../../core/rng.js';
import { GROUND_PAINTERS } from './ground.js';
import { FACADE_PAINTERS } from './facades.js';
import { SURFACE_PAINTERS } from './surfaces.js';
import { SIGN_PAINTERS } from './signage.js';

/** → camadas na ordem de TEX_LIST (null = cor-base). Cede o laço a cada ~40 ms. */
export async function paintTextures(onProgress = () => {}) {
  const P = { ...SURFACE_PAINTERS, ...FACADE_PAINTERS, ...SIGN_PAINTERS, ...GROUND_PAINTERS }, out = []; let t = performance.now();
  if (typeof document !== 'undefined' && document.fonts) await Promise.race([document.fonts.load("48px 'Giro Display'", 'GIRO').catch(() => {}), new Promise(r => setTimeout(r, 600))]); // letreiros usam a fonte do jogo
  for (let i = 0; i < TEX_LIST.length; i++) {
    const [name] = TEX_LIST[i]; out.push(P[name] ? P[name](TEX_SIZE, new RNG('tex-' + name)) : null);
    if (performance.now() - t > 40) { onProgress(i / TEX_LIST.length, 'texturas'); await new Promise(r => setTimeout(r)); t = performance.now(); }
  }
  return out;
}
