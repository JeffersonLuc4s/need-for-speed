// Medidas externas e ficha resolvida por carro. Puro: roda no Node.
import { CAR_BY_ID } from '../catalog.js';
import { SPECS } from './specs.js';
import { NPCS } from './npc.js';
import { shapeOf } from './body.js';

const memo = new Map(), dims = new Map();
/** Ficha com entre-eixos e bitola do catálogo. */
export function specOf(carId) {
  let s = memo.get(carId); if (s) return s; const base = SPECS[carId] || NPCS[carId] || SPECS.kaze, c = CAR_BY_ID[carId]; s = typeof base === 'function' ? base(specOf) : base; s = { ...s, id: carId, wb: c.phys.wheelbase, track: c.phys.track }; memo.set(carId, s); return s;
}
/** { length, width, height, front, rear, wheelR, wheelW } em metros; front/rear medidos do centro entre eixos. */
export function carDims(carId) { let d = dims.get(carId); if (!d) { const S = specOf(carId); d = { ...shapeOf(S).dims, wheelR: S.wheel.r, wheelW: S.wheel.w }; dims.set(carId, d); } return d; }
