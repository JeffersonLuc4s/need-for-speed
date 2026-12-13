// Minimapa em corrida (cache em mosaicos do RoadNetwork) e mapa vetorial completo da cidade (usado pela tela mapa).
// Puro JS no topo: sem DOM fora de chamadas em tempo de execução.
import { WORLD, DISTRICTS, coastZ, bayDepth, baseHeight } from '../world/mapdata.js';
import { clamp } from '../core/math.js';

export const MARKER_NAMES = {
  rival: 'Rival',
  policia: 'Polícia',
  bloqueio: 'Bloqueio',
  evento: 'Evento',
  chefe: 'Chefe',
  loja: 'Concessionária',
  oficina: 'Oficina',
  garagem: 'Garagem',
  posto: 'Posto',
  radar: 'Radar',
  destino: 'GPS',
};

const MARKER_COLORS = {
  rival: '#ffb020',
  policia: '#ff2b2b',
  bloqueio: '#ff2b2b',
  evento: '#ff2b2b',
  chefe: '#ffb020',
  loja: '#39d5ff',
  oficina: '#ffb020',
  garagem: '#58e07a',
  posto: '#f2ede2',
  radar: '#39d5ff',
  destino: '#58e07a',
};

// Largura visual por classe de via (em metros do mundo, mínimo em px garantido na hora de desenhar)
const CLS_STYLE = {
  dirt:   { w: 7,  col: '#4a433b', order: 0 },
  street: { w: 9,  col: '#383e4b', order: 1 },
  port:   { w: 11, col: '#3d4554', order: 2 },
  mount:  { w: 9,  col: '#454a56', order: 3 },
  ramp:   { w: 9,  col: '#4b5364', order: 4 },
  avenue: { w: 14, col: '#50586a', order: 5 },
  track:  { w: 13, col: '#5c6475', order: 6 },
  runway: { w: 28, col: '#4a5160', order: 7 },
  hwy:    { w: 20, col: '#6b758a', order: 8 },
};

// ---------- projeção ----------

/** Ajusta a câmera do mapa para enquadrar toda Porto Rubro dentro de w × h com margem em px. */
export function fitCity(w, h, pad = 24) {
  const ww = WORLD.maxX - WORLD.minX;
  const wh = WORLD.maxZ - WORLD.minZ;
  const scale = Math.min((w - pad * 2) / ww, (h - pad * 2) / wh);
  return {
    x: (WORLD.minX + WORLD.maxX) * 0.5,
    z: (WORLD.minZ + WORLD.maxZ) * 0.5,
    scale: Math.max(0.01, scale),
    rot: 0,
    w,
    h,
  };
}

/** Projeta coordenadas do mundo (x, z) para pixels de tela [px, py]. */
export function mapProject(view, x, z, out = [0, 0]) {
  const dx = x - view.x;
  const dz = z - view.z;
  const s = view.scale;
  if (view.rot) {
    const c = Math.cos(view.rot), sn = Math.sin(view.rot);
    out[0] = view.w * 0.5 + (dx * c - dz * sn) * s;
    out[1] = view.h * 0.5 + (dx * sn + dz * c) * s;
  } else {
    out[0] = view.w * 0.5 + dx * s;
    out[1] = view.h * 0.5 + dz * s;
  }
  return out;
}

/** Converte pixels de tela (px, py) para coordenadas do mundo [x, z]. */
export function mapUnproject(view, px, py, out = [0, 0]) {
  const ux = (px - view.w * 0.5) / view.scale;
  const uz = (py - view.h * 0.5) / view.scale;
  if (view.rot) {
    const c = Math.cos(-view.rot), sn = Math.sin(-view.rot);
    out[0] = view.x + (ux * c - uz * sn);
    out[1] = view.z + (ux * sn + uz * c);
  } else {
    out[0] = view.x + ux;
    out[1] = view.z + uz;
  }
  return out;
}

// ---------- geometria de costa, relevo e rótulos (cache puro, sem DOM) ----------

let _coastPoly = null;
function getCoastPolygon() {
  if (_coastPoly) return _coastPoly;
  const pts = [];
  for (let x = WORLD.minX - 200; x <= WORLD.maxX + 200; x += 64) {
    pts.push([x, coastZ(x)]);
  }
  _coastPoly = pts;
  return pts;
}

let _districtCenters = null;
function getDistrictCenters() {
  if (_districtCenters) return _districtCenters;
  _districtCenters = DISTRICTS.map(d => {
    let sx = 0, sz = 0;
    for (const p of d.poly) { sx += p[0]; sz += p[1]; }
    return { id: d.id, name: d.name, x: sx / d.poly.length, z: sz / d.poly.length };
  });
  return _districtCenters;
}

function getSortedEdges(net) {
  if (!net) return [];
  if (net._hudSortedEdges) return net._hudSortedEdges;
  const list = [...net.edges].sort((a, b) => (CLS_STYLE[a.cls]?.order ?? 1) - (CLS_STYLE[b.cls]?.order ?? 1));
  net._hudSortedEdges = list;
  return list;
}

// ---------- desenho de ícones de marcadores ----------

/** Desenha o ícone vetorial de um marcador em (px, py) com tamanho `size` (px CSS). */
export function drawMarkerIcon(ctx, kind, px, py, size = 7, opts = {}) {
  const time = opts.time || 0;
  const baseCol = opts.color || MARKER_COLORS[kind] || '#f2ede2';
  const r = size;

  ctx.save();
  ctx.translate(px, py);

  if (kind === 'policia') {
    const alt = Math.floor(time * 9) & 1;
    const c1 = alt ? '#ff2b2b' : '#2f80ff';
    const c2 = alt ? '#2f80ff' : '#ff2b2b';
    // Halo de alerta
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
    ctx.fillStyle = alt ? 'rgba(255,43,43,0.28)' : 'rgba(47,128,255,0.28)';
    ctx.fill();
    // Seta direcional se tiver yaw, senão losango bicolor
    if (opts.yaw != null) ctx.rotate(-opts.yaw - (opts.rot || 0));
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 0.9, r * 0.85);
    ctx.lineTo(0, r * 0.45);
    ctx.lineTo(-r * 0.9, r * 0.85);
    ctx.closePath();
    ctx.fillStyle = c1;
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.24);
    ctx.strokeStyle = c2;
    ctx.stroke();
  } else if (kind === 'rival') {
    if (opts.yaw != null) ctx.rotate(-opts.yaw - (opts.rot || 0));
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.1);
    ctx.lineTo(r * 0.85, r * 0.8);
    ctx.lineTo(0, r * 0.35);
    ctx.lineTo(-r * 0.85, r * 0.8);
    ctx.closePath();
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#07080b';
    ctx.stroke();
  } else if (kind === 'bloqueio') {
    ctx.fillStyle = '#07080b';
    ctx.fillRect(-r * 1.25, -r * 0.55, r * 2.5, r * 1.1);
    ctx.fillStyle = '#ff2b2b';
    ctx.fillRect(-r * 1.05, -r * 0.35, r * 0.6, r * 0.7);
    ctx.fillRect(r * 0.45, -r * 0.35, r * 0.6, r * 0.7);
    ctx.fillStyle = '#f2ede2';
    ctx.fillRect(-r * 0.3, -r * 0.35, r * 0.6, r * 0.7);
  } else if (kind === 'garagem') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.1);
    ctx.lineTo(r * 1.05, -r * 0.1);
    ctx.lineTo(r * 0.75, -r * 0.1);
    ctx.lineTo(r * 0.75, r * 0.95);
    ctx.lineTo(-r * 0.75, r * 0.95);
    ctx.lineTo(-r * 0.75, -r * 0.1);
    ctx.lineTo(-r * 1.05, -r * 0.1);
    ctx.closePath();
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#07080b';
    ctx.stroke();
  } else if (kind === 'loja' || kind === 'oficina') {
    // Losango técnico cortado
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.1);
    ctx.lineTo(r * 1.1, 0);
    ctx.lineTo(0, r * 1.1);
    ctx.lineTo(-r * 1.1, 0);
    ctx.closePath();
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#07080b';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#07080b';
    ctx.fill();
  } else if (kind === 'evento' || kind === 'chefe') {
    // Bandeira/escudo inclinado
    const pulse = kind === 'chefe' ? 1 + 0.14 * Math.sin(time * 5) : 1;
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.95);
    ctx.lineTo(r * 1.05, -r * 0.95);
    ctx.lineTo(r * 0.65, r * 0.95);
    ctx.lineTo(-r * 1.15, r * 0.95);
    ctx.closePath();
    ctx.fillStyle = baseCol;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#07080b';
    ctx.stroke();
    ctx.fillStyle = '#07080b';
    ctx.fillRect(-r * 0.3, -r * 0.35, r * 0.55, r * 0.7);
  } else if (kind === 'radar') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    ctx.fillStyle = '#07080b';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = baseCol;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = baseCol;
    ctx.fill();
  } else if (kind === 'destino') {
    const pulse = 1 + 0.25 * Math.sin(time * 5);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.2 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = baseCol;
    ctx.fill();
  } else {
    // Posto ou genérico
    ctx.fillStyle = baseCol;
    ctx.strokeStyle = '#07080b';
    ctx.lineWidth = 1.3;
    ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
  }
  ctx.restore();
}

function drawPlayerArrow(ctx, px, py, yaw, rot, size = 8.5) {
  ctx.save();
  ctx.translate(px, py);
  // No mundo: frente = (-sin yaw, -cos yaw). No canvas: norte = (0, -1).
  // Vetor (0, -1) rotacionado por -yaw vira (-sin yaw, -cos yaw).
  // Se o mapa está rotacionado por rot, soma +rot.
  ctx.rotate(-yaw + rot);
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.3);
  ctx.lineTo(size * 0.95, size * 0.95);
  ctx.lineTo(0, size * 0.42);
  ctx.lineTo(-size * 0.95, size * 0.95);
  ctx.closePath();
  ctx.fillStyle = '#f2ede2';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#07080b';
  ctx.stroke();
  // Detalhe rubro no bico
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.3);
  ctx.lineTo(size * 0.34, -size * 0.25);
  ctx.lineTo(-size * 0.34, -size * 0.25);
  ctx.closePath();
  ctx.fillStyle = '#ff2b2b';
  ctx.fill();
  ctx.restore();
}

// ---------- mapa vetorial completo (para a tela `mapa` e fallback) ----------

function drawWaterAndLand(ctx, view, relief) {
  const { w, h, x: vx, z: vz, scale, rot } = view;
  // Fundo terra-asfalto
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  if (rot) ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.translate(-vx, -vz);

  // Mar ao sul da costa
  const coast = getCoastPolygon();
  ctx.beginPath();
  ctx.moveTo(coast[0][0], coast[0][1]);
  for (let i = 1; i < coast.length; i++) ctx.lineTo(coast[i][0], coast[i][1]);
  ctx.lineTo(WORLD.maxX + 600, WORLD.maxZ + 600);
  ctx.lineTo(WORLD.minX - 600, WORLD.maxZ + 600);
  ctx.closePath();
  ctx.fillStyle = '#071422';
  ctx.fill();

  // Baía entre Centro/Orla e Porto Velho
  ctx.beginPath();
  for (let z = 620; z <= 1860; z += 45) {
    const c = 1130 + 40 * Math.sin(z / 260);
    const hw = Math.max(0, 60 + 170 * clamp((z - 640) / 510, 0, 1) + 60 * clamp((z - 1300) / 500, 0, 1) - 160 * clamp((820 - z) / 160, 0, 1));
    if (z === 620) ctx.moveTo(c - hw, z);
    else ctx.lineTo(c - hw, z);
  }
  for (let z = 1860; z >= 620; z -= 45) {
    const c = 1130 + 40 * Math.sin(z / 260);
    const hw = Math.max(0, 60 + 170 * clamp((z - 640) / 510, 0, 1) + 60 * clamp((z - 1300) / 500, 0, 1) - 160 * clamp((820 - z) / 160, 0, 1));
    ctx.lineTo(c + hw, z);
  }
  ctx.closePath();
  ctx.fillStyle = '#071422';
  ctx.fill();

  // Linha da orla
  ctx.beginPath();
  ctx.moveTo(coast[0][0], coast[0][1]);
  for (let i = 1; i < coast.length; i++) ctx.lineTo(coast[i][0], coast[i][1]);
  ctx.strokeStyle = 'rgba(57, 213, 255, 0.25)';
  ctx.lineWidth = Math.max(2, 1.5 / scale);
  ctx.stroke();

  // Curvas de nível suaves na Serra / Morro (só na tela grande)
  if (relief) {
    ctx.strokeStyle = 'rgba(242, 237, 226, 0.05)';
    ctx.lineWidth = 1.2 / scale;
    const step = 160;
    for (let x = WORLD.minX; x <= WORLD.maxX; x += step) {
      for (let z = WORLD.minZ; z <= 1300; z += step) {
        const y = baseHeight(x, z);
        if (y > 45) {
          ctx.beginPath();
          ctx.arc(x, z, 28 + (y - 45) * 0.25, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }

  ctx.restore();
}

function strokePolylineWorld(ctx, xs, zs, n, closed, step = 1) {
  if (!n) return;
  ctx.beginPath();
  ctx.moveTo(xs[0], zs[0]);
  for (let i = step; i < n; i += step) ctx.lineTo(xs[i], zs[i]);
  if (n > 1) ctx.lineTo(xs[n - 1], zs[n - 1]);
  if (closed) ctx.closePath();
  ctx.stroke();
}

function drawRoadsWorld(ctx, net, scale, detail = 1) {
  if (!net) return;
  const edges = getSortedEdges(net);
  const step = scale < 0.18 ? 3 : scale < 0.35 ? 2 : 1;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Contorno escuro (borda das vias)
  ctx.strokeStyle = '#050609';
  for (let k = 0; k < edges.length; k++) {
    const e = edges[k];
    const st = CLS_STYLE[e.cls] || CLS_STYLE.street;
    ctx.lineWidth = Math.max(st.w, 3.2 / scale) + 2.6 / scale;
    strokePolylineWorld(ctx, e.x, e.z, e.n, false, step);
  }

  // Preenchimento das vias
  for (let k = 0; k < edges.length; k++) {
    const e = edges[k];
    const st = CLS_STYLE[e.cls] || CLS_STYLE.street;
    ctx.strokeStyle = st.col;
    ctx.lineWidth = Math.max(st.w * detail, 2.2 / scale);
    strokePolylineWorld(ctx, e.x, e.z, e.n, false, step);
    // Linha central sutil na via expressa
    if (e.cls === 'hwy' && scale > 0.22) {
      ctx.strokeStyle = 'rgba(242, 237, 226, 0.18)';
      ctx.lineWidth = Math.max(1.2, 1.0 / scale);
      strokePolylineWorld(ctx, e.x, e.z, e.n, false, step);
    }
  }
}

function drawRouteAndGpsWorld(ctx, route, gps, scale) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (route && route.n > 1) {
    // Brilho externo da rota
    ctx.strokeStyle = 'rgba(255, 43, 43, 0.32)';
    ctx.lineWidth = Math.max(24, 9.5 / scale);
    strokePolylineWorld(ctx, route.x, route.z, route.n, route.closed, 1);
    // Traço principal da rota
    ctx.strokeStyle = '#ff2b2b';
    ctx.lineWidth = Math.max(11, 3.8 / scale);
    strokePolylineWorld(ctx, route.x, route.z, route.n, route.closed, 1);
  }
  if (gps && gps.length > 1) {
    ctx.strokeStyle = 'rgba(57, 213, 255, 0.30)';
    ctx.lineWidth = Math.max(20, 7.5 / scale);
    ctx.beginPath();
    ctx.moveTo(gps[0][0], gps[0][1]);
    for (let i = 1; i < gps.length; i++) ctx.lineTo(gps[i][0], gps[i][1]);
    ctx.stroke();

    ctx.strokeStyle = '#39d5ff';
    ctx.lineWidth = Math.max(9, 3.0 / scale);
    ctx.beginPath();
    ctx.moveTo(gps[0][0], gps[0][1]);
    for (let i = 1; i < gps.length; i++) ctx.lineTo(gps[i][0], gps[i][1]);
    ctx.stroke();
  }
}

const _tmpP = [0, 0];

/**
 * Desenho vetorial completo da cidade (usado pela tela `mapa` do agente menus).
 * Contrato documentado em docs/notas/hud.md.
 */
export function drawCityMap(ctx, net, opts = {}) {
  const view = opts.view || fitCity(ctx.canvas.width, ctx.canvas.height);
  const { w, h, x: vx, z: vz, scale, rot } = view;
  const time = opts.time || 0;

  drawWaterAndLand(ctx, view, !!opts.relief);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  if (rot) ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.translate(-vx, -vz);

  drawRoadsWorld(ctx, net, scale, 1);
  drawRouteAndGpsWorld(ctx, opts.route, opts.gps, scale);

  ctx.restore();

  // Nomes dos bairros
  if (opts.districts) {
    ctx.save();
    ctx.font = '700 11px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const centers = getDistrictCenters();
    for (let i = 0; i < centers.length; i++) {
      const d = centers[i];
      mapProject(view, d.x, d.z, _tmpP);
      if (_tmpP[0] < -80 || _tmpP[0] > w + 80 || _tmpP[1] < -20 || _tmpP[1] > h + 20) continue;
      const txt = d.name.toUpperCase();
      ctx.fillStyle = 'rgba(7, 8, 11, 0.72)';
      ctx.fillText(txt, _tmpP[0] + 1, _tmpP[1] + 1);
      ctx.fillStyle = 'rgba(242, 237, 226, 0.45)';
      ctx.fillText(txt, _tmpP[0], _tmpP[1]);
    }
    ctx.restore();
  }

  // Nomes das vias quando bem aproximado
  if (opts.names && net && scale > 0.35) {
    ctx.save();
    ctx.font = '600 10px "Giro Texto", Bahnschrift, "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const seen = new Set();
    const edges = net.edges;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (!e.name || seen.has(e.way)) continue;
      const mid = e.n >> 1;
      mapProject(view, e.x[mid], e.z[mid], _tmpP);
      if (_tmpP[0] < 20 || _tmpP[0] > w - 20 || _tmpP[1] < 16 || _tmpP[1] > h - 16) continue;
      seen.add(e.way);
      ctx.fillStyle = 'rgba(7, 8, 11, 0.8)';
      ctx.fillText(e.name, _tmpP[0] + 1, _tmpP[1] + 1);
      ctx.fillStyle = 'rgba(242, 237, 226, 0.72)';
      ctx.fillText(e.name, _tmpP[0], _tmpP[1]);
    }
    ctx.restore();
  }

  // Marcadores
  const markers = opts.markers;
  if (markers && markers.length) {
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      mapProject(view, m.x, m.z, _tmpP);
      if (_tmpP[0] < -20 || _tmpP[0] > w + 20 || _tmpP[1] < -20 || _tmpP[1] > h + 20) continue;
      const isSel = opts.selected && opts.selected === m;
      const sz = isSel ? 9.5 : 6.5;
      if (isSel) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(_tmpP[0], _tmpP[1], 14 + 2.5 * Math.sin(time * 6), 0, Math.PI * 2);
        ctx.strokeStyle = '#f2ede2';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
      drawMarkerIcon(ctx, m.kind, _tmpP[0], _tmpP[1], sz, { color: m.color, yaw: m.yaw, rot, time });
      if (isSel && m.label) {
        ctx.save();
        ctx.font = '700 12px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif';
        const tw = ctx.measureText(m.label).width;
        const bx = clamp(_tmpP[0] - tw * 0.5 - 8, 8, w - tw - 24);
        const by = _tmpP[1] - 28;
        ctx.fillStyle = 'rgba(7, 8, 11, 0.9)';
        ctx.fillRect(bx, by, tw + 16, 20);
        ctx.fillStyle = '#ff2b2b';
        ctx.fillRect(bx, by, 3, 20);
        ctx.fillStyle = '#f2ede2';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.label, bx + 9, by + 10);
        ctx.restore();
      }
    }
  }

  // Jogador
  if (opts.player) {
    mapProject(view, opts.player.x, opts.player.z, _tmpP);
    drawPlayerArrow(ctx, _tmpP[0], _tmpP[1], opts.player.yaw || 0, rot, 8.5);
  }
}

// ---------- Minimapa em corrida (cache em mosaicos 4×4 do RoadNetwork) ----------

const TILE_GRID = 4;
const TILE_PX = 384; // 4×384 = 1536 px cobrindo 6400×5200 m (~0,24 px/m)

export class Minimap {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('../world/network.js').RoadNetwork | null} net
   */
  constructor(canvas, net = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.net = net;
    this.tiles = null;
    this._tileW = (WORLD.maxX - WORLD.minX) / TILE_GRID;
    this._tileH = (WORLD.maxZ - WORLD.minZ) / TILE_GRID;
    this._w = 0;
    this._h = 0;
    this._dpr = 1;
    this._scaleSmooth = 0.28;
    this._yawSmooth = 0;
    this._rotInit = false;
    this._view = { x: 0, z: 0, scale: 0.28, rot: 0, w: 180, h: 180 };
    this._p = [0, 0];
    this._routeCanvas = null;
    this._cachedRoute = null;
    if (net) this.setNetwork(net);
  }

  setNetwork(net) {
    if (net === this.net && this.tiles) return;
    this.net = net;
    this.tiles = null;
    if (net && typeof document !== 'undefined') this._buildTiles();
  }

  _buildTiles() {
    const tiles = new Array(TILE_GRID * TILE_GRID);
    const tw = this._tileW;
    const th = this._tileH;
    const sx = TILE_PX / tw;
    const sy = TILE_PX / th;
    const edges = getSortedEdges(this.net);
    const coast = getCoastPolygon();

    for (let gy = 0; gy < TILE_GRID; gy++) {
      for (let gx = 0; gx < TILE_GRID; gx++) {
        const c = document.createElement('canvas');
        c.width = TILE_PX;
        c.height = TILE_PX;
        const g = c.getContext('2d');
        const x0 = WORLD.minX + gx * tw;
        const z0 = WORLD.minZ + gy * th;
        const x1 = x0 + tw;
        const z1 = z0 + th;
        const pad = 40;

        g.fillStyle = '#0b0e14';
        g.fillRect(0, 0, TILE_PX, TILE_PX);

        g.save();
        g.scale(sx, sy);
        g.translate(-x0, -z0);

        // Água (mar)
        if (z1 > 1400) {
          g.beginPath();
          g.moveTo(coast[0][0], coast[0][1]);
          for (let i = 1; i < coast.length; i++) g.lineTo(coast[i][0], coast[i][1]);
          g.lineTo(WORLD.maxX + 400, WORLD.maxZ + 400);
          g.lineTo(WORLD.minX - 400, WORLD.maxZ + 400);
          g.closePath();
          g.fillStyle = '#071728';
          g.fill();
        }
        // Água (baía)
        if (x1 > 800 && x0 < 1500 && z1 > 600) {
          g.beginPath();
          for (let z = 620; z <= 1860; z += 45) {
            const cx = 1130 + 40 * Math.sin(z / 260);
            const hw = Math.max(0, 60 + 170 * clamp((z - 640) / 510, 0, 1) + 60 * clamp((z - 1300) / 500, 0, 1) - 160 * clamp((820 - z) / 160, 0, 1));
            if (z === 620) g.moveTo(cx - hw, z); else g.lineTo(cx - hw, z);
          }
          for (let z = 1860; z >= 620; z -= 45) {
            const cx = 1130 + 40 * Math.sin(z / 260);
            const hw = Math.max(0, 60 + 170 * clamp((z - 640) / 510, 0, 1) + 60 * clamp((z - 1300) / 500, 0, 1) - 160 * clamp((820 - z) / 160, 0, 1));
            g.lineTo(cx + hw, z);
          }
          g.closePath();
          g.fillStyle = '#071728';
          g.fill();
        }

        g.lineCap = 'round';
        g.lineJoin = 'round';

        // Contorno escuro das vias que interceptam o mosaico
        g.strokeStyle = '#050609';
        for (let k = 0; k < edges.length; k++) {
          const e = edges[k];
          if (!this._edgeInBox(e, x0 - pad, z0 - pad, x1 + pad, z1 + pad)) continue;
          const st = CLS_STYLE[e.cls] || CLS_STYLE.street;
          g.lineWidth = Math.max(st.w, 12) + 8;
          strokePolylineWorld(g, e.x, e.z, e.n, false, 2);
        }
        // Preenchimento das vias
        for (let k = 0; k < edges.length; k++) {
          const e = edges[k];
          if (!this._edgeInBox(e, x0 - pad, z0 - pad, x1 + pad, z1 + pad)) continue;
          const st = CLS_STYLE[e.cls] || CLS_STYLE.street;
          g.strokeStyle = st.col;
          g.lineWidth = Math.max(st.w, 10);
          strokePolylineWorld(g, e.x, e.z, e.n, false, 2);
        }

        g.restore();
        tiles[gy * TILE_GRID + gx] = c;
      }
    }
    this.tiles = tiles;
  }

  _edgeInBox(e, x0, z0, x1, z1) {
    // Checagem rápida por extremos + ponto médio (arestas são curtas)
    const n = e.n, mid = n >> 1;
    const minX = Math.min(e.x[0], e.x[mid], e.x[n - 1]);
    const maxX = Math.max(e.x[0], e.x[mid], e.x[n - 1]);
    if (maxX < x0 || minX > x1) return false;
    const minZ = Math.min(e.z[0], e.z[mid], e.z[n - 1]);
    const maxZ = Math.max(e.z[0], e.z[mid], e.z[n - 1]);
    return !(maxZ < z0 || minZ > z1);
  }

  resize(w, h, dpr = 1) {
    if (w <= 0 || h <= 0) return;
    if (this._w === w && this._h === h && this._dpr === dpr) return;
    this._w = w;
    this._h = h;
    this._dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  /**
   * Atualiza e desenha o minimapa (≤ 0,15 ms por quadro graças aos mosaicos).
   * @param {number} dt
   * @param {object} mapData  hud.map
   * @param {object} opts     { speed, rotate, time, policeHot }
   */
  draw(dt, mapData, opts = {}) {
    const ctx = this.ctx;
    const w = this._w, h = this._h;
    if (!ctx || !w || !h || !mapData) return;

    const speed = opts.speed || 0;
    const rotate = opts.rotate !== false;
    const time = opts.time || 0;

    // Zoom suave conforme velocidade: perto devagar, mais aberto a 300 km/h
    const speedT = clamp(speed / 300, 0, 1);
    const baseScale = (w / 180) * (0.31 - speedT * 0.13);
    const k = dt > 0 ? 1 - Math.exp(-dt * 4.5) : 1;
    this._scaleSmooth += (baseScale - this._scaleSmooth) * k;

    // Rotação suave (heading-up): quando yaw = 0, frente = (0,-1) já aponta para cima.
    // Frente no mundo = (-sin yaw, -cos yaw). Para girar essa frente até (0, -1), rotacionamos o mapa por +yaw.
    const targetRot = rotate ? (mapData.yaw || 0) : 0;
    if (!this._rotInit) {
      this._yawSmooth = targetRot;
      this._rotInit = true;
    } else {
      let diff = targetRot - this._yawSmooth;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this._yawSmooth += diff * (dt > 0 ? 1 - Math.exp(-dt * 9) : 1);
    }

    // Desloca o foco levemente à frente do jogador quando rotacionando (dá mais visão da próxima curva)
    const lookAhead = rotate ? 48 + speedT * 75 : 0;
    const yaw = mapData.yaw || 0;
    const fx = mapData.x - Math.sin(yaw) * lookAhead;
    const fz = mapData.z - Math.cos(yaw) * lookAhead;

    const view = this._view;
    view.x = fx;
    view.z = fz;
    view.scale = this._scaleSmooth;
    view.rot = this._yawSmooth;
    view.w = w;
    view.h = h;

    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Fundo escuro
    ctx.fillStyle = 'rgba(7, 8, 11, 0.86)';
    ctx.fillRect(0, 0, w, h);

    // 1. Mosaicos das vias (ou grade tática se net ainda não foi entregue)
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    if (view.rot) ctx.rotate(view.rot);
    ctx.scale(view.scale, view.scale);
    ctx.translate(-view.x, -view.z);

    if (this.tiles) {
      const radiusM = (Math.hypot(w, h) * 0.55) / view.scale;
      const gx0 = clamp(Math.floor((view.x - radiusM - WORLD.minX) / this._tileW), 0, TILE_GRID - 1);
      const gx1 = clamp(Math.floor((view.x + radiusM - WORLD.minX) / this._tileW), 0, TILE_GRID - 1);
      const gy0 = clamp(Math.floor((view.z - radiusM - WORLD.minZ) / this._tileH), 0, TILE_GRID - 1);
      const gy1 = clamp(Math.floor((view.z + radiusM - WORLD.minZ) / this._tileH), 0, TILE_GRID - 1);
      for (let gy = gy0; gy <= gy1; gy++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const tile = this.tiles[gy * TILE_GRID + gx];
          if (tile) {
            ctx.drawImage(tile, WORLD.minX + gx * this._tileW, WORLD.minZ + gy * this._tileH, this._tileW, this._tileH);
          }
        }
      }
    } else {
      // Grade sutil de fallback caso rode sem RoadNetwork
      ctx.strokeStyle = 'rgba(242, 237, 226, 0.08)';
      ctx.lineWidth = 1.5 / view.scale;
      const gStep = 120;
      const sx0 = Math.floor((view.x - 600) / gStep) * gStep;
      const sz0 = Math.floor((view.z - 600) / gStep) * gStep;
      ctx.beginPath();
      for (let x = sx0; x <= view.x + 600; x += gStep) { ctx.moveTo(x, view.z - 600); ctx.lineTo(x, view.z + 600); }
      for (let z = sz0; z <= view.z + 600; z += gStep) { ctx.moveTo(view.x - 600, z); ctx.lineTo(view.x + 600, z); }
      ctx.stroke();
    }

    // 2. Rota destacada e GPS
    if (mapData.route || mapData.gps) {
      drawRouteAndGpsWorld(ctx, mapData.route, mapData.gps, view.scale);
    }

    ctx.restore();

    // 3. Checkpoint atual
    const p = this._p;
    if (mapData.checkpoint) {
      mapProject(view, mapData.checkpoint.x, mapData.checkpoint.z, p);
      this._clampEdge(p, w, h, 10);
      const pulse = 1 + 0.25 * Math.sin(time * 7);
      ctx.save();
      ctx.beginPath();
      ctx.arc(p[0], p[1], 6.5 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffb020';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#f2ede2';
      ctx.fill();
      ctx.restore();
    }

    // 4. Marcadores (rivais, polícia, bloqueios, eventos, lojas, destino)
    const markers = mapData.markers;
    if (markers && markers.length) {
      const mPad = 8;
      for (let i = 0; i < markers.length; i++) {
        const m = markers[i];
        mapProject(view, m.x, m.z, p);
        const out = p[0] < mPad || p[0] > w - mPad || p[1] < mPad || p[1] > h - mPad;
        if (out) {
          // Só prende na borda itens prioritários (polícia, destino, chefe, rival próximo)
          if (m.kind !== 'destino' && m.kind !== 'policia' && m.kind !== 'chefe') continue;
          this._clampEdge(p, w, h, mPad);
        }
        drawMarkerIcon(ctx, m.kind, p[0], p[1], out ? 4.5 : 5.5, { color: m.color, yaw: m.yaw, rot: view.rot, time });
      }
    }

    // 5. Seta do jogador
    mapProject(view, mapData.x, mapData.z, p);
    drawPlayerArrow(ctx, p[0], p[1], yaw, view.rot, 7.2);

    // 6. Indicador de Norte (N) discreto na borda
    const nAng = view.rot - Math.PI * 0.5;
    const nr = Math.min(w, h) * 0.44;
    const nx = w * 0.5 + Math.cos(nAng) * nr;
    const ny = h * 0.5 + Math.sin(nAng) * nr;
    ctx.save();
    ctx.fillStyle = 'rgba(7, 8, 11, 0.85)';
    ctx.beginPath();
    ctx.arc(nx, ny, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 9px "Giro Display", Bahnschrift, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff2b2b';
    ctx.fillText('N', nx, ny + 0.5);
    ctx.restore();

    // 7. Pulso de borda em perseguição policial
    if (opts.policeHot) {
      const alt = Math.floor(time * 7) & 1;
      ctx.strokeStyle = alt ? 'rgba(255, 43, 43, 0.85)' : 'rgba(47, 128, 255, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    }
  }

  _clampEdge(p, w, h, pad) {
    const cx = w * 0.5, cy = h * 0.5;
    const dx = p[0] - cx, dy = p[1] - cy;
    const mx = cx - pad, my = cy - pad;
    const s = Math.max(Math.abs(dx) / mx, Math.abs(dy) / my);
    if (s > 1) {
      p[0] = cx + dx / s;
      p[1] = cy + dy / s;
    }
  }

  dispose() {
    this.tiles = null;
    this.net = null;
  }
}
