// Mapa grande de Porto Rubro em canvas: vias, distritos, costa/água, marcadores filtráveis, zoom/arrastar, GPS e início de evento.
import { h, btn, tabs, heading, clear, put, money } from '../widgets.js';
import { WORLD, DISTRICTS, POIS, coastZ } from '../../world/mapdata.js';
import { chaptersOf, eventsOf, routeOf, MODE_NAMES, ENV_NAMES, STATUS_NAMES } from './dados.js';

const FILTERS = [
  { id: 'tudo',    t: 'Tudo' },
  { id: 'evento',  t: 'Corridas' },
  { id: 'oficina', t: 'Oficinas e lojas' },
  { id: 'posto',   t: 'Postos' },
];

const KIND_COLOR = {
  evento: '#ff2b2b', chefe: '#ff4fa3', garagem: '#58e07a', loja: '#39d5ff', oficina: '#ffb020', posto: '#f2ede2', radar: '#4d7dff', emblema: '#c58bff', destino: '#58e07a',
};
const KIND_LABEL = {
  evento: 'Corrida', chefe: 'Chefe', garagem: 'Garagem', loja: 'Concessionária', oficina: 'Oficina', posto: 'Posto', radar: 'Radar', emblema: 'Emblema', destino: 'GPS',
};

const POI_KIND = { garage: 'garagem', dealer: 'loja', shop: 'oficina', gas: 'posto' };

export function mapa(ctx, params) {
  const { app, ui } = ctx, live = !!params.live;
  const net = app.world?.network || null;

  // Coleta marcadores: POIs fixos + eventos desbloqueados + marcadores extras da carreira
  const allMarkers = [];
  for (const p of POIS) {
    const kind = POI_KIND[p.kind] || 'posto';
    allMarkers.push({ id: p.id, x: p.x, z: p.z, kind, group: kind === 'posto' ? 'posto' : 'oficina', label: p.name, sub: KIND_LABEL[kind], poi: p.kind });
  }
  const chs = chaptersOf(app);
  for (const ch of chs) {
    if (!ch.unlocked) continue;
    for (const ev of eventsOf(app, ch.n)) {
      if (ev.status === 'bloqueado') continue;
      const r = routeOf(app, ev);
      const x = r?.x?.[0] ?? 0, z = r?.z?.[0] ?? 0;
      allMarkers.push({
        id: ev.id, x, z, kind: ev.boss ? 'chefe' : 'evento', group: 'evento',
        label: ev.name, sub: `${MODE_NAMES[ev.mode] || ev.mode} · ${ENV_NAMES[ev.env] || 'Noite'} · ${money(ev.rewards?.cash || 0)}`,
        event: ev, route: r,
      });
    }
  }
  const extra = app.career?.mapMarkers?.() || [];
  for (const m of extra) {
    if (m?.x == null || m?.z == null) continue;
    allMarkers.push({ id: m.id || `m-${allMarkers.length}`, x: m.x, z: m.z, kind: m.kind || 'radar', group: 'evento', label: m.label || KIND_LABEL[m.kind] || 'Ponto', sub: m.sub || '' });
  }

  let filterIdx = 0;
  let visible = [];
  let selected = null;
  let gpsTarget = null;
  let dirty = true;

  // Estado da câmera do mapa (mundo → canvas)
  const view = { cx: 0, cz: -150, zoom: 1, w: 800, h: 520 };
  const worldW = WORLD.maxX - WORLD.minX, worldH = WORLD.maxZ - WORLD.minZ;
  const baseScale = () => Math.min(view.w / worldW, view.h / worldH) * .94;
  const scale = () => baseScale() * view.zoom;
  const toScreen = (x, z) => [view.w / 2 + (x - view.cx) * scale(), view.h / 2 + (z - view.cz) * scale()];
  const toWorld = (px, py) => [view.cx + (px - view.w / 2) / scale(), view.cz + (py - view.h / 2) / scale()];

  const canvas = h('canvas.mp-cv');
  const stage = h('div.mp-palco', canvas);
  const sideList = h('div.mp-lista.rolo', { data: { grupo: '' } });
  const card = h('div.mp-card');
  const zoomLabel = h('span.mp-zl', '100%');

  const tb = tabs(FILTERS.map(f => ({ t: f.t })), filterIdx, i => { filterIdx = i; applyFilter(); });

  function setZoom(z) {
    view.zoom = Math.max(.85, Math.min(6, z));
    zoomLabel.textContent = Math.round(view.zoom * 100) + '%';
    dirty = true;
  }
  function centerOn(m) {
    if (!m) return;
    view.cx = m.x; view.cz = m.z;
    if (view.zoom < 1.8) setZoom(1.8);
    dirty = true;
  }

  function showCard(m) {
    selected = m; dirty = true;
    clear(card);
    if (!m) { card.append(h('p.vazio', 'Escolha um ponto no mapa.')); return; }
    const act = [];
    if (m.event) {
      act.push(btn(m.event.boss ? 'Desafiar chefe' : 'Iniciar corrida', () => app.startEvent(m.event.id), { cls: 'forte pq' }));
    } else if (m.poi === 'dealer' || m.poi === 'shop' || m.poi === 'garage') {
      const dest = { dealer: 'loja', shop: 'preparacao', garage: 'garagem' }[m.poi];
      if (!live) act.push(btn('Ir direto', () => ui.show(dest), { cls: 'forte pq' }));
    }
    act.push(btn('Definir GPS', () => {
      gpsTarget = { x: m.x, z: m.z, label: m.label };
      app.setGps?.(m.x, m.z, m.label);
      ui.toast(`GPS marcado: ${m.label}.`, 'ok');
      dirty = true;
      if (live) { app.resume?.(); }
    }, { cls: 'pq' }));

    put(card,
      h('span.tt-k', KIND_LABEL[m.kind] || 'Local'),
      h('h2.mp-cnom', m.label),
      m.sub ? h('p.mp-csub', m.sub) : null,
      m.event ? h('p.mp-cst', `Situação: ${STATUS_NAMES[m.event.status] || m.event.status || 'Novo'}`) : null,
      h('div.mp-cbt', { data: { grupo: '' } }, act),
    );
  }

  function applyFilter() {
    tb.set(filterIdx);
    const f = FILTERS[filterIdx].id;
    visible = f === 'tudo' ? allMarkers : allMarkers.filter(m => m.group === f);
    clear(sideList);
    if (!visible.length) {
      sideList.append(h('p.vazio', 'Nenhum marcador neste filtro.'));
      showCard(null); return;
    }
    for (const m of visible) {
      const b = h('button.mp-i', { attrs: { type: 'button', 'data-f': '' } },
        h('i.mp-dot', { style: { background: KIND_COLOR[m.kind] || '#f2ede2' } }),
        h('span.mp-it', h('b', m.label), h('small', m.sub || KIND_LABEL[m.kind] || '')));
      b.addEventListener('foco', () => { showCard(m); });
      b.addEventListener('click', () => {
        if (selected !== m) { showCard(m); centerOn(m); return; }
        const primary = card.querySelector('.bt'); if (primary) primary.click();
      });
      sideList.append(b);
    }
    const first = sideList.querySelector('[data-f]');
    showCard(visible[0]);
    if (first) ctx.focus(first, true);
    dirty = true;
  }

  // Interação no canvas (arrastar, zoom, clicar em marcador)
  let drag = false, moved = false, lx = 0, ly = 0;
  ctx.on(canvas, 'pointerdown', e => { drag = true; moved = false; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture?.(e.pointerId); });
  ctx.on(canvas, 'pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    if (Math.hypot(dx, dy) > 3) moved = true;
    view.cx -= dx / scale(); view.cz -= dy / scale();
    view.cx = Math.max(WORLD.minX, Math.min(WORLD.maxX, view.cx));
    view.cz = Math.max(WORLD.minZ, Math.min(WORLD.maxZ, view.cz));
    lx = e.clientX; ly = e.clientY; dirty = true;
  });
  ctx.on(canvas, 'pointerup', e => {
    if (!drag) return; drag = false;
    if (!moved) {
      const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      let hit = null, best = 20;
      for (const m of visible) {
        const [mx, my] = toScreen(m.x, m.z), d = Math.hypot(mx - px, my - py);
        if (d < best) { best = d; hit = m; }
      }
      if (hit) {
        showCard(hit);
        const idx = visible.indexOf(hit);
        const b = sideList.children[idx]; if (b) ctx.focus(b, false);
      } else {
        const [wx, wz] = toWorld(px, py);
        gpsTarget = { x: wx, z: wz, label: 'Ponto no mapa' };
        app.setGps?.(wx, wz, 'Ponto no mapa');
        ui.toast('GPS marcado no ponto clicado.', 'info');
        dirty = true;
      }
    }
  });
  ctx.on(canvas, 'wheel', e => { e.preventDefault(); setZoom(view.zoom * (e.deltaY > 0 ? .86 : 1.16)); }, { passive: false });

  function draw() {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width), hgt = Math.round(r.height);
    if (canvas.width !== w * dpr || canvas.height !== hgt * dpr) { canvas.width = w * dpr; canvas.height = hgt * dpr; }
    view.w = w; view.h = hgt;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fundo terra + água (baía ao sul de coastZ)
    c.fillStyle = '#0b0d12'; c.fillRect(0, 0, w, hgt);
    c.fillStyle = '#071422';
    c.beginPath();
    const [xL] = toScreen(WORLD.minX - 600, 0), [xR] = toScreen(WORLD.maxX + 600, 0);
    c.moveTo(xL, hgt + 20);
    for (let x = WORLD.minX - 400; x <= WORLD.maxX + 400; x += 120) {
      const [sx, sy] = toScreen(x, coastZ(x));
      c.lineTo(sx, sy);
    }
    c.lineTo(xR, hgt + 20); c.closePath(); c.fill();

    // Grade sutil
    c.strokeStyle = 'rgba(242,237,226,.04)'; c.lineWidth = 1;
    for (let x = -3000; x <= 3000; x += 500) { const [sx] = toScreen(x, 0); c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, hgt); c.stroke(); }
    for (let z = -2500; z <= 2000; z += 500) { const [, sy] = toScreen(0, z); c.beginPath(); c.moveTo(0, sy); c.lineTo(w, sy); c.stroke(); }

    // Distritos (polígonos leves + rótulos)
    const labels = [];
    for (const d of DISTRICTS) {
      if (!d.poly?.length) continue;
      let sxSum = 0, sySum = 0;
      c.beginPath();
      d.poly.forEach(([px, pz], i) => { const [sx, sy] = toScreen(px, pz); sxSum += sx; sySum += sy; i ? c.lineTo(sx, sy) : c.moveTo(sx, sy); });
      c.closePath(); c.strokeStyle = 'rgba(242,237,226,.06)'; c.lineWidth = 1; c.stroke();
      labels.push([d.name.toUpperCase(), sxSum / d.poly.length, sySum / d.poly.length]);
    }

    // Vias da malha real
    if (net?.edges?.length) {
      const sc = scale();
      for (const e of net.edges) {
        const cls = e.cls;
        const lw = cls === 'hwy' ? 3.2 : cls === 'avenue' || cls === 'track' ? 2.2 : cls === 'runway' ? 4 : 1.3;
        c.strokeStyle = cls === 'hwy' ? '#4a5160' : cls === 'track' ? '#a63838' : cls === 'dirt' ? '#584735' : '#2d3340';
        c.lineWidth = Math.max(1, lw * Math.min(2.2, sc * 5));
        c.beginPath();
        for (let i = 0; i < e.n; i += 2) { const [sx, sy] = toScreen(e.x[i], e.z[i]); i ? c.lineTo(sx, sy) : c.moveTo(sx, sy); }
        const [ex, ey] = toScreen(e.x[e.n - 1], e.z[e.n - 1]); c.lineTo(ex, ey);
        c.stroke();
      }
    }

    // Rota do evento selecionado
    if (selected?.route?.x?.length) {
      const rt = selected.route;
      c.strokeStyle = '#ff2b2b'; c.lineWidth = 3.2; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i < rt.x.length; i += 2) { const [sx, sy] = toScreen(rt.x[i], rt.z[i]); i ? c.lineTo(sx, sy) : c.moveTo(sx, sy); }
      if (rt.closed) c.closePath();
      c.stroke();
    }

    // Marcadores
    for (const m of visible) {
      const [sx, sy] = toScreen(m.x, m.z), isSel = m === selected, col = KIND_COLOR[m.kind] || '#f2ede2';
      if (isSel) { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(sx, sy, 12, 0, Math.PI * 2); c.stroke(); }
      c.fillStyle = col; c.beginPath(); c.arc(sx, sy, isSel ? 6.5 : 4.8, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#07080b'; c.lineWidth = 1.6; c.stroke();
    }

    // Nomes dos bairros por cima de vias e marcadores, com contorno para ler sobre qualquer coisa
    const fs = Math.max(9, Math.min(13, w / 60));
    c.font = `italic 800 ${fs}px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const put0 = [];
    for (const [t, lx0, ly0] of labels) {
      // sai de cima do marcador mais próximo, para cima ou para baixo
      const half = c.measureText(t).width / 2 + 6; let y = ly0, bs = Infinity;
      for (const q of [0, -.9, .9, -1.7, 1.7, -2.5, 2.5]) {
        const k = q * fs;
        let sc = Math.abs(k) / 30; for (const m of visible) { const [mx, my] = toScreen(m.x, m.z); if (Math.abs(mx - lx0) < half && Math.abs(my - ly0 - k) < fs * .9) sc++; }
        for (const q of put0) if (Math.abs(q[0] - lx0) < half + q[2] && Math.abs(q[1] - ly0 - k) < fs * 1.2) sc += 9;
        if (sc < bs) { bs = sc; y = ly0 + k; }
      }
      put0.push([lx0, y, half]);
      c.strokeStyle = 'rgba(7,8,11,.92)'; c.lineWidth = 4; c.strokeText(t, lx0, y); c.fillStyle = 'rgba(242,237,226,.86)'; c.fillText(t, lx0, y);
    }

    // GPS
    if (gpsTarget) {
      const [gx, gy] = toScreen(gpsTarget.x, gpsTarget.z);
      c.strokeStyle = '#58e07a'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(gx - 8, gy); c.lineTo(gx + 8, gy); c.moveTo(gx, gy - 8); c.lineTo(gx, gy + 8); c.stroke();
    }

    // Posição do jogador (se em sessão)
    const pv = params.session?.vehicles?.[0] || app.session?.vehicles?.[0];
    if (pv?.pos) {
      const [px, py] = toScreen(pv.pos[0], pv.pos[2]);
      c.save(); c.translate(px, py); c.rotate(-(pv.yaw || 0));
      c.fillStyle = '#f2ede2'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 4); c.lineTo(-6, 7); c.closePath(); c.fill();
      c.restore();
    }
    dirty = false;
  }

  const tools = h('div.mp-tools',
    btn('−', () => setZoom(view.zoom / 1.25), { cls: 'pq mp-zb' }),
    zoomLabel,
    btn('+', () => setZoom(view.zoom * 1.25), { cls: 'pq mp-zb' }),
    btn('Cidade toda', () => { view.cx = 0; view.cz = -150; setZoom(1); }, { cls: 'pq' }),
  );
  const leg = h('div.mp-leg', [['evento', 'Corrida'], ['chefe', 'Chefe'], ['garagem', 'Garagem'], ['loja', 'Loja'], ['oficina', 'Oficina'], ['posto', 'Posto'], ['radar', 'Radar'], ['emblema', 'Emblema']].map(([k, t]) =>
    h('span', h('i', { style: { background: KIND_COLOR[k] } }), t)));

  const el = h('div.tl.mp-tl',
    h('div.of-topo', heading('Porto Rubro', 'Mapa'), tools),
    tb,
    h('div.mp-corpo',
      h('aside.pn.mp-esq', sideList, card),
      h('div.pn.mp-dir', stage, leg)));

  ctx.on(window, 'resize', () => { dirty = true; });
  applyFilter();

  return {
    el, title: 'Mapa', backdrop: 'nada',
    first: () => sideList.querySelector('[data-f]'),
    hints: [{ a: 'accept', t: 'Selecionar' }, { a: 'tabPrev', t: 'Filtro' }, { a: 'tabNext', t: 'Filtro' }, { a: 'alt1', t: 'Aproximar', fn: () => setZoom(view.zoom * 1.3) }, { a: 'alt2', t: 'Afastar', fn: () => setZoom(view.zoom / 1.3) }, { a: 'back', t: live ? 'Voltar ao carro' : 'Voltar' }],
    tab(d) { filterIdx = (filterIdx + d + FILTERS.length) % FILTERS.length; applyFilter(); return true; },
    back() { if (live) { app.resume?.(); return true; } return false; },
    update() { if (live && app.input?.pressed?.('map')) { app.resume?.(); return; } if (dirty) draw(); },
  };
}
