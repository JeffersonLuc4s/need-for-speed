// Identidade visual do Corte de Giro: logo SVG em 3 variantes + animação do ponteiro no corte.
// Sem acesso a DOM no topo do módulo (importável no Node).
export { icon, ICON_NAMES } from '../../assets/icons.js';

function ticksArc(cx, cy, rOut, rIn, startDeg, endDeg, count, redFrom, fg, red, amber) {
  const out = [];
  for (let i = 0; i <= count; i++) {
    const f = i / count;
    const deg = startDeg + (endDeg - startDeg) * f;
    const rad = deg * Math.PI / 180;
    const major = i % 3 === 0 || i === count;
    const ri = major ? rIn - 6 : rIn;
    const x1 = (cx + Math.cos(rad) * ri).toFixed(1);
    const y1 = (cy + Math.sin(rad) * ri).toFixed(1);
    const x2 = (cx + Math.cos(rad) * rOut).toFixed(1);
    const y2 = (cy + Math.sin(rad) * rOut).toFixed(1);
    const col = f >= redFrom ? red : f >= redFrom - 0.14 ? amber : fg;
    const op = f >= redFrom ? 1 : major ? 0.85 : 0.42;
    const sw = major ? 3.2 : 1.7;
    out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-opacity="${op}" stroke-width="${sw}" stroke-linecap="butt"/>`);
  }
  return out.join('');
}

function arcPath(cx, cy, r, startDeg, endDeg) {
  const a0 = startDeg * Math.PI / 180, a1 = endDeg * Math.PI / 180;
  const x0 = (cx + Math.cos(a0) * r).toFixed(1), y0 = (cy + Math.sin(a0) * r).toFixed(1);
  const x1 = (cx + Math.cos(a1) * r).toFixed(1), y1 = (cy + Math.sin(a1) * r).toFixed(1);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M${x0} ${y0}A${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

/**
 * Devolve string SVG do logo do Corte de Giro.
 * @param {{ variant?: 'completo'|'curto'|'marca', mono?: boolean, className?: string }} [opts]
 */
export function logoSVG({ variant = 'completo', mono = false, className = '' } = {}) {
  const fg = mono ? 'currentColor' : '#f2ede2';
  const red = mono ? 'currentColor' : '#ff2b2b';
  const amber = mono ? 'currentColor' : '#ffb020';
  const bg = mono ? 'none' : '#07080b';
  const dim = mono ? 'currentColor' : '#1b1f29';
  const cls = className ? ` class="${className}"` : '';
  const font = "'Giro Display', Bahnschrift, 'Arial Narrow', sans-serif";

  if (variant === 'marca') {
    const cx = 64, cy = 68;
    const ticks = ticksArc(cx, cy, 50, 41, -210, 28, 18, 0.72, fg, red, amber);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" data-logo="marca"${cls} role="img" aria-label="Corte de Giro">` +
      (mono ? '' : `<polygon points="10,4 124,4 118,124 4,124" fill="${bg}"/>`) +
      `<path d="${arcPath(cx, cy, 46, -210, 28)}" fill="none" stroke="${dim}" stroke-opacity="${mono ? 0.25 : 1}" stroke-width="10"/>` +
      `<path d="${arcPath(cx, cy, 46, -34, 28)}" fill="none" stroke="${red}" stroke-opacity="${mono ? 0.9 : 1}" stroke-width="11"/>` +
      ticks +
      // Faixa diagonal de corte atravessando o mostrador
      `<polygon points="14,96 108,76 112,86 18,106" fill="${red}" fill-opacity="${mono ? 0.35 : 0.22}"/>` +
      // Ponteiro cravado na faixa vermelha
      `<g data-role="needle" data-cx="${cx}" data-cy="${cy}" data-base="-16" transform="rotate(-16 ${cx} ${cy})">` +
        `<polygon points="${cx - 10},${cy + 4} ${cx + 49},${cy - 1.5} ${cx + 49},${cy + 1.5} ${cx - 10},${cy - 4}" fill="${red}"/>` +
        `<polygon points="${cx + 4},${cy - 0.8} ${cx + 46},${cy - 0.4} ${cx + 46},${cy + 0.4} ${cx + 4},${cy + 0.8}" fill="${fg}" fill-opacity="${mono ? 0.5 : 0.85}"/>` +
      `</g>` +
      `<circle cx="${cx}" cy="${cy}" r="10" fill="${mono ? 'none' : '#0b0d12'}" stroke="${fg}" stroke-width="2.5"/>` +
      `<circle cx="${cx}" cy="${cy}" r="3.6" fill="${red}"/>` +
      `<text x="64" y="114" text-anchor="middle" font-family="${font}" font-size="18" letter-spacing="2" fill="${fg}">CDG</text>` +
      `</svg>`;
  }

  if (variant === 'curto') {
    const cx = 312, cy = 78;
    const ticks = ticksArc(cx, cy, 56, 48, -198, 12, 15, 0.70, fg, red, amber);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 108" data-logo="curto"${cls} role="img" aria-label="Corte de Giro">` +
      `<path d="${arcPath(cx, cy, 52, -198, 12)}" fill="none" stroke="${dim}" stroke-opacity="${mono ? 0.2 : 0.9}" stroke-width="8"/>` +
      `<path d="${arcPath(cx, cy, 52, -46, 12)}" fill="none" stroke="${red}" stroke-width="9"/>` +
      ticks +
      // Texto compacto
      `<text x="16" y="54" font-family="${font}" font-size="48" letter-spacing="1.5" fill="${fg}">CORTE</text>` +
      `<polygon points="16,66 72,66 67,92 11,92" fill="${mono ? 'none' : red}"${mono ? ' stroke="currentColor" stroke-width="2.4"' : ''}/>` +
      `<text x="41" y="87" text-anchor="middle" font-family="${font}" font-size="22" fill="${mono ? 'currentColor' : '#07080b'}">DE</text>` +
      `<text x="80" y="96" font-family="${font}" font-size="46" letter-spacing="2" fill="${fg}">GIRO</text>` +
      // Corte diagonal vermelho
      `<polygon points="8,60 286,54 282,59 6,65" fill="${red}"/>` +
      // Ponteiro
      `<g data-role="needle" data-cx="${cx}" data-cy="${cy}" data-base="-18" transform="rotate(-18 ${cx} ${cy})">` +
        `<polygon points="${cx - 10},${cy + 3.2} ${cx + 54},${cy - 1.2} ${cx + 54},${cy + 1.2} ${cx - 10},${cy - 3.2}" fill="${red}"/>` +
        `<line x1="${cx + 6}" y1="${cy}" x2="${cx + 50}" y2="${cy}" stroke="${fg}" stroke-width="1.1" stroke-opacity="0.8"/>` +
      `</g>` +
      `<circle cx="${cx}" cy="${cy}" r="7.5" fill="${mono ? 'none' : '#0b0d12'}" stroke="${fg}" stroke-width="2"/>` +
      `<circle cx="${cx}" cy="${cy}" r="2.8" fill="${red}"/>` +
      `</svg>`;
  }

  // Variante 'completo' (680×220)
  const cx = 548, cy = 154;
  const ticks = ticksArc(cx, cy, 114, 96, -206, 14, 24, 0.72, fg, red, amber);
  const bottomTicks = Array.from({ length: 28 }, (_, i) => {
    const x = 22 + i * 16;
    const isRed = i >= 21;
    const isAmber = i >= 17 && i < 21;
    const h = i % 4 === 0 || isRed ? 14 : 8;
    const col = isRed ? red : isAmber ? amber : fg;
    const op = isRed ? 1 : isAmber ? 0.9 : 0.45;
    return `<polygon points="${x},208 ${x + 5},208 ${x + 5 + h * 0.21},${208 - h} ${x + h * 0.21},${208 - h}" fill="${col}" fill-opacity="${op}"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 220" data-logo="completo"${cls} role="img" aria-label="Corte de Giro">` +
    // Arco de conta-giros à direita
    `<path d="${arcPath(cx, cy, 105, -206, 14)}" fill="none" stroke="${dim}" stroke-opacity="${mono ? 0.22 : 0.95}" stroke-width="16"/>` +
    `<path d="${arcPath(cx, cy, 105, -44, 14)}" fill="none" stroke="${red}" stroke-width="17"/>` +
    `<path d="${arcPath(cx, cy, 88, -206, 14)}" fill="none" stroke="${fg}" stroke-opacity="0.18" stroke-width="1.5"/>` +
    ticks +
    // Rótulo técnico do mostrador
    `<text x="${cx - 46}" y="${cy - 34}" font-family="${font}" font-size="14" letter-spacing="2" fill="${fg}" fill-opacity="0.55">RPM ×1000</text>` +
    `<text x="${cx + 58}" y="${cy - 44}" font-family="${font}" font-size="15" fill="${red}">9</text>` +
    // Palavra CORTE (topo)
    `<text x="20" y="102" font-family="${font}" font-size="108" letter-spacing="3" fill="${fg}">CORTE</text>` +
    // Faixa vermelha cortando entre CORTE e GIRO
    `<polygon points="14,114 484,102 478,111 10,123" fill="${red}"/>` +
    // Placa inclinada "DE" + palavra "GIRO"
    `<polygon points="22,128 118,128 106,184 10,184" fill="${mono ? 'none' : red}"${mono ? ' stroke="currentColor" stroke-width="4"' : ''}/>` +
    `<text x="64" y="172" text-anchor="middle" font-family="${font}" font-size="44" letter-spacing="1" fill="${mono ? 'currentColor' : '#07080b'}">DE</text>` +
    `<text x="128" y="186" font-family="${font}" font-size="102" letter-spacing="4" fill="${fg}">GIRO</text>` +
    // Ponteiro animado do conta-giros atravessando a faixa vermelha
    `<g data-role="needle" data-cx="${cx}" data-cy="${cy}" data-base="-16" transform="rotate(-16 ${cx} ${cy})">` +
      `<polygon points="${cx - 22},${cy + 5.5} ${cx + 114},${cy - 2} ${cx + 114},${cy + 2} ${cx - 22},${cy - 5.5}" fill="${red}"/>` +
      `<polygon points="${cx + 8},${cy - 1.2} ${cx + 108},${cy - 0.5} ${cx + 108},${cy + 0.5} ${cx + 8},${cy + 1.2}" fill="${fg}" fill-opacity="${mono ? 0.5 : 0.9}"/>` +
    `</g>` +
    `<circle cx="${cx}" cy="${cy}" r="15" fill="${mono ? 'none' : '#0b0d12'}" stroke="${fg}" stroke-width="3"/>` +
    `<circle cx="${cx}" cy="${cy}" r="5.5" fill="${red}"/>` +
    // Régua de tiques na base
    bottomTicks +
    `</svg>`;
}

/**
 * Anima o ponteiro do logo: sobe acelerando, bate no corte de giro e vibra no limitador.
 * Respeita prefers-reduced-motion. Devolve função stop() para encerrar o laço.
 */
export function animateLogo(el) {
  if (!el) return () => {};
  const needle = el.matches?.('[data-role="needle"]') ? el : el.querySelector?.('[data-role="needle"]');
  if (!needle) return () => {};

  const cx = Number(needle.getAttribute('data-cx') || 548);
  const cy = Number(needle.getAttribute('data-cy') || 154);
  const redDeg = Number(needle.getAttribute('data-base') || -16);
  const idleDeg = -182;

  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (reduced) {
    needle.setAttribute('transform', `rotate(${redDeg} ${cx} ${cy})`);
    return () => {};
  }

  let raf = 0, alive = true;
  const t0 = performance.now();

  const tick = now => {
    if (!alive) return;
    const t = (now - t0) / 1000;
    let deg;
    if (t < 0.85) {
      // Sobe de marcha lenta até o corte com curva exponencial de acelerada
      const p = t / 0.85;
      const ease = 1 - Math.pow(1 - p, 2.6);
      deg = idleDeg + (redDeg + 6 - idleDeg) * ease;
    } else {
      // Limitador de giro: oscila rápido batendo e voltando no corte (corte-corte-corte)
      const lt = t - 0.85;
      const wave = Math.sin(lt * 46) * 4.2 + Math.sin(lt * 23) * 2.1;
      const dip = (lt % 3.6) > 3.15 ? -18 * Math.sin(((lt % 3.6) - 3.15) / 0.45 * Math.PI) : 0;
      deg = redDeg + wave + dip;
    }
    needle.setAttribute('transform', `rotate(${deg.toFixed(2)} ${cx} ${cy})`);
    raf = requestAnimationFrame(tick);
  };

  raf = requestAnimationFrame(tick);
  return () => { alive = false; if (raf) cancelAnimationFrame(raf); };
}
