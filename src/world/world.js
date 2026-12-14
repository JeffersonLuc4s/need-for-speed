// Mundo: dados + consultas físicas. create() é puro (Node); buildMeshes() envia geometria ao renderizador.
// Partes: roads.js (pistas, junções, calçadas, colisão de piso), terrain.js (relevo), structures.js (viadutos, túneis, ponte,
// defensas, postes, semáforos), barriers.js (fechamento de corrida) e city.js (cidade).
import { RoadNetwork } from './network.js';
import { ColliderSet } from './colliders.js';
import { WORLD, POIS, districtAt } from './mapdata.js';
import { City } from './city.js';
import { Terrain, CHUNK } from './terrain.js';
import { RoadSurface, SURF, CURB, Blocks, meshSurface, meshSurfaceLow, meshMarks } from './roads.js';
import { Structures } from './structures.js';
import { Barriers } from './barriers.js';
import { TEX } from './texnames.js';
import { MeshBuilder } from '../core/meshbuilder.js';

/** Propriedades por superfície: grip multiplica aderência, drag é resistência extra (m/s² a 20 m/s), rough sacode a suspensão. */
export const SURFACE = SURF;
export const SURFACE_PROPS = [
  { name: 'asphalt', grip: 1, drag: 0, rough: .02 }, { name: 'concrete', grip: .97, drag: 0, rough: .04 }, { name: 'sidewalk', grip: .92, drag: .2, rough: .12 }, { name: 'grass', grip: .62, drag: 2.4, rough: .3 },
  { name: 'dirt', grip: .72, drag: 1, rough: .32 }, { name: 'sand', grip: .55, drag: 4, rough: .25 }, { name: 'water', grip: .3, drag: 14, rough: .1 }, { name: 'metal', grip: .85, drag: 0, rough: .06 },
];
export const WALK_H = CURB; // altura da guia

const TILE = 800, LOD = 640, tileKey = (x, z) => Math.floor(x / TILE) * 4096 + Math.floor(z / TILE); // ladrilho da versão simples e distância de troca (m)

export class World {
  static create() { return new World(); }
  constructor() {
    this.network = new RoadNetwork(); this.colliders = new ColliderSet(); this.lamps = []; this.props = [];
    this.terrain = new Terrain(); this.roads = new RoadSurface(this.network, (x, z) => this.terrain.natural(x, z)); this.terrain.carve(this.roads);
    this.pois = POIS.map(p => { const r = this.network.nearest(p.x, p.z, Infinity, 200); const side = r.lateral >= 0 ? 1 : -1, off = r.edge.half + r.edge.walk + 1; return { ...p, road: r, gx: r.x - r.tz * side * (off - 4), gz: r.z + r.tx * side * (off - 4) }; });
    this._g = { y: 0, nx: 0, ny: 1, nz: 0, surface: 0, edge: -1, lateral: 0 }; this._s = [0, 0];
    this.structures = new Structures(this); this.city = new City(this); this.barriers = new Barriers(this);
  }
  districtAt(x, z) { return districtAt(x, z); }
  /** Altura do terreno (sem pistas). Debaixo de vias ao nível do chão fica ~1 m abaixo da pista: para pousar objetos use groundAt. */
  terrainHeight(x, z) { return this.terrain.height(x, z); }
  /**
   * Solo sob (x,z): a superfície mais alta com y <= yRef + 1.2 (viadutos e túneis têm vários níveis).
   * out: { y, nx, ny, nz, surface, edge (índice ou -1), lateral (distância ao eixo da via) }
   */
  groundAt(x, z, yRef = 1e9, out = this._g) {
    const S = this.roads.soup, t = S.find(x, z, yRef + 1.2), T = this.terrain, h = T.height(x, z);
    if (t >= 0) {
      const sf = S.surf[t], y = S.hy; // a pista vence o terreno; no talude de borda vale o que estiver mais alto
      if (sf < 8 && (h < y + 6 || yRef > 1e8) || h <= y || h > yRef + 1.2 || T.isHole(x, z)) { // terreno muito acima = morro sobre túnel; sem yRef a via ainda vence
        const gx = S.hgx, gz = S.hgz, l = 1 / Math.sqrt(gx * gx + 1 + gz * gz), e = this.network.edges[S.edge[t]], i = S.hint[t]; out.y = y; out.nx = -gx * l; out.ny = l; out.nz = -gz * l; out.surface = sf & 7; out.edge = sf < 8 || (sf & 7) === SURF.SIDEWALK ? e.idx : -1;
        out.lateral = Math.abs((z - e.z[i]) * e.tx[i] - (x - e.x[i]) * e.tz[i]); return out;
      }
    }
    const top = T.pave(x, z), g = T.slope(x, z, this._s), l = 1 / Math.sqrt(g[0] * g[0] + 1 + g[1] * g[1]); out.y = Math.max(h, WORLD.seaLevel - 1); out.nx = -g[0] * l; out.ny = l; out.nz = -g[1] * l;
    out.surface = h < WORLD.seaLevel - .3 ? SURF.WATER : top === TEX.sidewalk_wave || top === TEX.concrete && !T.ground(x, z) ? SURF.SIDEWALK : top === TEX.sand || h < 2.9 ? SURF.SAND : T.ground(x, z) ? SURF.CONCRETE : SURF.GRASS; out.edge = -1; out.lateral = 0; return out;
  }
  /** Fecha os braços da rota (colisores já; painéis de setas e portais no próximo update). → handle para clearBarriers */
  setBarriers(route) { return this.barriers.set(route); }
  clearBarriers(h) { this.barriers.clear(h); }
  /** Marcador do próximo posto: só visual, um por vez. yaw = sentido da prova, half = meia largura da pista; setCheckpoint(null) tira. */
  setCheckpoint(x, y, z, yaw, half) { this.barriers.checkpoint(x, y, z, yaw, half); }
  /** Objeto quebrável atingido. A física chama isto; devolve a fração de velocidade que o carro mantém. */
  hitProp(prop, vehicle) { return prop.owner === 'terra' ? this.structures.hitProp(prop, vehicle) : this.city.hitProp(prop, vehicle); }
  /** Semáforo do braço `edge` ao chegar no nó: 'green'|'yellow'|'red' (tráfego da IA). */
  trafficLight(nodeIdx, edgeIdx, time) { const n = this.network.nodes[nodeIdx]; if (n.degree < 4) return 'green'; const k = this.roads.signalArm(nodeIdx, edgeIdx), ph = (time / 12 + (Math.round(nodeIdx * 5.92) & 31) / 16) % 2; return k === (ph | 0) ? (ph % 1 > .85 ? 'yellow' : 'green') : 'red'; }

  /** Gera e envia toda a geometria. onProgress(0..1, rótulo) */
  async buildMeshes(renderer, onProgress = () => {}) {
    const rest = () => new Promise(r => setTimeout(r)), T = this.terrain, mb = new MeshBuilder(16384, 65536), add = (m, o) => renderer.addStatic(m, o); this.barriers.renderer = renderer;
    const full = new Blocks(CHUNK), low = new Blocks(TILE), x1 = WORLD.maxX, z1 = WORLD.maxZ; this.tiles = [];
    for (let cx = WORLD.minX; cx < x1; cx += CHUNK) for (let cz = WORLD.minZ; cz < z1; cz += CHUNK) T.mesh(full.at(cx + 1, cz + 1), cx, cz);
    T.meshFar(mb, m => add(m.build(), { castShadow: false, tag: 'longe' })); T.meshWater(mb, m => add(m.build(), { castShadow: false, reflect: false, water: true }));
    for (let cx = Math.floor(WORLD.minX / TILE) * TILE; cx < x1; cx += TILE) for (let cz = Math.floor(WORLD.minZ / TILE) * TILE; cz < z1; cz += TILE) T.meshLow(low.at(cx + 1, cz + 1), cx, cz, TILE);
    onProgress(.2, 'terreno'); await rest();
    meshSurface(this.roads, T, full); meshSurfaceLow(this.roads, low); onProgress(.4, 'pistas'); await rest();
    const cut = new Blocks(200), flat = new Blocks(200); meshMarks(this.roads, cut, flat); cut.emit(m => add(m, { tag: 'faixas', cutout: true, castShadow: false, reflect: false, decal: true, maxDist: 260 })); flat.emit(m => add(m, { tag: 'remendos', castShadow: false, reflect: false, decal: true, maxDist: 160 }));
    onProgress(.55, 'sinalização'); await rest();
    const solid = new Blocks(CHUNK); this.structures.mesh(renderer, (x, z) => solid.at(x, z)); this.structures.meshLow(low); const near = new Map(), join = (m, o) => { const k = tileKey(m.cx, m.cz); let l = near.get(k); if (!l) near.set(k, l = []); l.push(add(m, o)); };
    full.emit(m => join(m, { castShadow: false, tag: 'chao' })); solid.emit(m => join(m, { tag: 'estruturas' }));
    low.emit(m => { const o = add(m, { castShadow: false, tag: 'simples', lod: true }); o.visible = false; this.tiles.push({ x: m.cx, z: m.cz, full: near.get(tileKey(m.cx, m.cz)) || [], low: o, far: false }); }); onProgress(.65, 'estruturas'); await rest();
    await this.city.buildMeshes(renderer, p => onProgress(.65 + p * .35, 'cidade')); renderer.setLamps?.(this.lamps);
    onProgress(1, 'pronto');
  }
  // ladrilhos além de LOD m trocam chão e estruturas detalhados por uma malha simples (com folga para não piscar)
  _lod(camera) {
    const [x, , z] = camera.pos; for (const t of this.tiles) { const d = Math.hypot(Math.max(t.x - TILE / 2 - x, x - t.x - TILE / 2, 0), Math.max(t.z - TILE / 2 - z, z - t.z - TILE / 2, 0)), far = d > (t.far ? LOD - 40 : LOD); if (far === t.far) continue; t.far = t.low.visible = far; for (const o of t.full) o.visible = !far; }
  }
  /** Por quadro: animações do cenário (semáforos, objetos quebrados, barcos…). */
  update(dt, time, camera) { if (this.tiles && camera) this._lod(camera); this.structures.update(dt, camera); this.barriers.update(); this.city.update(dt, time, camera); }
}
