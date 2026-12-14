// Peças de interface: criação de DOM sem innerHTML, botões navegáveis, linhas de opção, barras, conta-giros e seletor de cor.
import { portrait as drawPortrait } from '../../assets/portraits.js';
import { icon as drawIcon } from '../../assets/icons.js';
// Nada toca o DOM no topo do módulo.

const SVGNS = 'http://www.w3.org/2000/svg';

/** h('div.classe.outra', { text, on: {click}, data: {k}, attrs: {k}, style }, ...filhos). Texto sempre por textContent. */
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'); const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  if (props) setProps(el, props);
  add(el, kids); return el;
}
/** Mesmo que h() em SVG. */
export function s(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  if (attrs) for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
  add(el, kids); return el;
}
function setProps(el, p) {
  for (const k in p) {
    const v = p[k]; if (v == null || v === false) continue;
    if (k === 'text') el.textContent = v;
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'on') for (const e in v) el.addEventListener(e, v[e]);
    else if (k === 'data') for (const d in v) el.dataset[d] = v[d];
    else if (k === 'attrs') for (const a in v) { if (v[a] != null && v[a] !== false) el.setAttribute(a, v[a] === true ? '' : v[a]); }
    else if (k === 'style') { for (const st in v) if (st.startsWith('--')) el.style.setProperty(st, v[st]); else el.style[st] = v[st]; }
    else el[k] = v;
  }
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k); else el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const clear = el => { while (el.firstChild) el.firstChild.remove(); return el; };
/** Limpa o elemento e adiciona filhos ignorando null/false e achatando arrays. */
export const put = (el, ...kids) => { clear(el); add(el, kids); return el; };

// ---------- formatos ----------
export const fmtInt = v => String(Math.round(+v || 0)).replace(/\B(?=(\d{3})+$)/g, '.');
export const money = v => (v < 0 ? '−R$ ' : 'R$ ') + fmtInt(Math.abs(v));
export const fmtTime = t => {
  if (t == null || !isFinite(t)) return '—';
  const m = Math.floor(t / 60), sec = t - m * 60; return `${m}:${sec < 10 ? '0' : ''}${sec.toFixed(2).replace('.', ',')}`;
};
export const fmtHours = t => { t = Math.max(0, +t || 0); const hh = Math.floor(t / 3600), mm = Math.floor(t / 60) % 60; return hh ? `${hh} h ${String(mm).padStart(2, '0')} min` : `${mm} min`; };
export const fmtKm = m => (m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m');
export const pct = f => Math.round(Math.max(0, Math.min(1, +f || 0)) * 100) + '%';

// ---------- foco e controles ----------
/** Botão navegável. opts: { sub, cls, locked (texto do motivo), tag, data } */
export function btn(label, onClick, opts = {}) { // opts.ico: nome do ícone antes do rótulo
  const b = h('button.bt' + (opts.cls ? '.' + opts.cls.split(' ').join('.') : ''), { attrs: { type: 'button', 'data-f': '', 'aria-disabled': opts.locked ? 'true' : null }, data: opts.data });
  b.append(h('span.bt-r', opts.ico ? ico(opts.ico) : null, label));
  if (opts.sub) b.append(h('span.bt-s', opts.sub));
  if (opts.tag) b.append(h('span.bt-t', opts.tag));
  b.addEventListener('click', e => { e.stopPropagation(); onClick?.(b, e); });
  return b;
}

/**
 * Linha de opção com ‹ valor ›. list: [{ v, t }], get() → v, set(v). Esquerda/direita trocam; aceitar avança.
 */
export function optRow(label, list, get, set, opts = {}) {
  const val = h('span.op-v'), prev = h('span.op-a', { attrs: { 'aria-hidden': 'true' }, text: '‹' }), next = h('span.op-a', { attrs: { 'aria-hidden': 'true' }, text: '›' });
  const row = h('button.op', { attrs: { type: 'button', 'data-f': '' } }, h('span.op-l', label), h('span.op-c', prev, val, next));
  if (opts.note) row.append(h('span.op-n', opts.note));
  const idx = () => Math.max(0, list.findIndex(o => o.v === get()));
  const paint = () => { const i = idx(); val.textContent = list[i].t; row.dataset.end = i === 0 ? 'a' : i === list.length - 1 ? 'b' : ''; };
  const step = d => { const i = idx(), j = opts.wrap ? (i + d + list.length) % list.length : Math.max(0, Math.min(list.length - 1, i + d)); if (j === i) return false; set(list[j].v); paint(); return true; };
  row.onLR = step;
  prev.addEventListener('click', e => { e.stopPropagation(); if (step(-1)) row.dispatchEvent(new CustomEvent('mudou', { bubbles: true })); });
  next.addEventListener('click', e => { e.stopPropagation(); if (step(1)) row.dispatchEvent(new CustomEvent('mudou', { bubbles: true })); });
  row.addEventListener('click', () => { if (!step(1)) { set(list[0].v); paint(); } row.dispatchEvent(new CustomEvent('mudou', { bubbles: true })); });
  row.refresh = paint; paint(); return row;
}
export const yesNo = [{ v: false, t: 'Desligado' }, { v: true, t: 'Ligado' }];

/** Linha com barra (volume, campo de visão...). fmt(v) → texto. */
export function sliderRow(label, min, max, stepV, get, set, fmt = v => pct((v - min) / (max - min))) {
  const fill = h('span.sl-f'), val = h('span.sl-v');
  const bar = h('span.sl-b', fill, h('span.sl-t'));
  const row = h('button.op.sl', { attrs: { type: 'button', 'data-f': '' } }, h('span.op-l', label), h('span.op-c', bar, val));
  const paint = () => { const v = get(); fill.style.width = ((v - min) / (max - min) * 100) + '%'; val.textContent = fmt(v); };
  const put = v => { v = Math.round(Math.max(min, Math.min(max, v)) / stepV) * stepV; v = +v.toFixed(4); if (v === get()) return false; set(v); paint(); return true; };
  row.onLR = d => put(get() + d * stepV);
  let drag = false;
  const at = e => { const r = bar.getBoundingClientRect(); if (put(min + (max - min) * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)))) row.dispatchEvent(new CustomEvent('mudou', { bubbles: true })); };
  bar.addEventListener('pointerdown', e => { drag = true; bar.setPointerCapture(e.pointerId); at(e); e.stopPropagation(); });
  bar.addEventListener('pointermove', e => { if (drag) at(e); });
  bar.addEventListener('pointerup', () => { drag = false; });
  bar.addEventListener('click', e => e.stopPropagation());
  row.refresh = paint; paint(); return row;
}

/** Abas com Q/E. items: [{ t, sub? }] */
export function tabs(items, active, onPick) {
  const el = h('div.abas', { attrs: { role: 'tablist' } });
  items.forEach((it, i) => {
    const t = h('button.aba', { attrs: { type: 'button', role: 'tab', 'aria-selected': i === active ? 'true' : 'false' } }, h('span', it.t), it.sub ? h('small', it.sub) : null);
    if (it.locked) t.dataset.locked = '';
    t.addEventListener('click', e => { e.stopPropagation(); onPick(i); });
    el.append(t);
  });
  el.set = i => [...el.children].forEach((c, k) => c.setAttribute('aria-selected', k === i ? 'true' : 'false'));
  return el;
}

/** Barras comparativas. rows: [{ label, a (0..1 atual), b (0..1 prévia, opcional), text }] */
export function bars(rows) {
  const el = h('div.barras');
  el.set = list => {
    clear(el);
    for (const r of list) {
      const a = clamp01(r.a), b = r.b == null ? a : clamp01(r.b), up = b > a + .002, down = b < a - .002;
      const track = h('span.br-t', h('span.br-a', { style: { width: (Math.min(a, b) * 100) + '%' } }));
      if (up) track.append(h('span.br-up', { style: { left: (a * 100) + '%', width: ((b - a) * 100) + '%' } }));
      if (down) track.append(h('span.br-dn', { style: { left: (b * 100) + '%', width: ((a - b) * 100) + '%' } }));
      for (let k = 1; k < 10; k++) track.append(h('i', { style: { left: k * 10 + '%' } }));
      el.append(h('div.br' + (up ? '.mais' : down ? '.menos' : ''), h('span.br-l', r.label), track, h('span.br-v', r.text ?? '')));
    }
  };
  el.set(rows); return el;
}
const clamp01 = v => Math.max(0, Math.min(1, +v || 0));

/** Conta-giros em SVG: arco de 240°, tiques, faixa vermelha. el.set(frac) move o ponteiro e o preenchimento. */
export function tach({ size = 200, red = .82, ticks = 9, label = '', value = '' } = {}) {
  const R = 46, A0 = 210, SW = 240, rad = d => (d - 90) * Math.PI / 180;
  const pt = (a, r) => [50 + r * Math.cos(rad(a)), 50 + r * Math.sin(rad(a))];
  const arc = (f0, f1, r) => { const a0 = A0 + SW * f0 - 360, a1 = A0 + SW * f1 - 360, [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  const g = s('g');
  for (let i = 0; i <= (ticks - 1) * 4; i++) {
    const f = i / ((ticks - 1) * 4), a = A0 + SW * f - 360, big = i % 4 === 0, [x0, y0] = pt(a, R - (big ? 9 : 5)), [x1, y1] = pt(a, R - 1.5);
    g.append(s('line', { x1: x0.toFixed(2), y1: y0.toFixed(2), x2: x1.toFixed(2), y2: y1.toFixed(2), class: f >= red ? 'tq tq-r' : big ? 'tq tq-g' : 'tq' }));
  }
  const fill = s('path', { d: arc(0, .001, R - 12), class: 'tc-f' });
  const needle = s('line', { x1: 50, y1: 50, x2: 50, y2: 14, class: 'tc-n' });
  const svg = s('svg', { viewBox: '0 0 100 100', class: 'tach', width: size, height: size, 'aria-hidden': 'true' },
    s('path', { d: arc(0, 1, R - 12), class: 'tc-b' }), s('path', { d: arc(red, 1, R - 1), class: 'tc-r' }), g, fill, needle, s('circle', { cx: 50, cy: 50, r: 3.2, class: 'tc-c' }));
  const val = h('b.tc-v', value), lab = h('span.tc-l', label);
  const el = h('div.tc', svg, h('div.tc-t', val, lab));
  el.set = (f, v, l) => {
    f = clamp01(f); fill.setAttribute('d', arc(0, Math.max(.001, f), R - 12)); needle.setAttribute('transform', `rotate(${(A0 + SW * f - 360).toFixed(2)} 50 50)`);
    el.classList.toggle('no-vermelho', f >= red); if (v != null) val.textContent = v; if (l != null) lab.textContent = l;
  };
  el.set(0); return el;
}

/** Fileira de tiques (decoração de títulos). */
export const ticksRule = (n = 24) => { const r = h('span.tiques', { attrs: { 'aria-hidden': 'true' } }); for (let i = 0; i < n; i++) r.append(h('i' + (i % 4 === 0 ? '.g' : '') + (i >= n - 4 ? '.r' : ''))); return r; };

/** Título de tela: sobretítulo pequeno + título grande em itálico. */
export const heading = (kicker, title, extra) => h('header.tt', h('span.tt-k', kicker), h('h1.tt-h', title), ticksRule(28), extra || null);

/** Medalha 0..3 (nenhuma, bronze, prata, ouro). */
export const medal = (m, big) => h('span.md.md' + (m | 0) + (big ? '.md-g' : ''), { attrs: { title: ['Sem medalha', 'Bronze', 'Prata', 'Ouro'][m | 0] } });

// ---------- cor ----------
export function hexToHsv(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16) || 0, r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let hh = 0;
  if (d) hh = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hh / 6, mx ? d / mx : 0, mx];
}
export function hsvToHex(hh, sat, v) {
  const f = (n, k = (n + hh * 6) % 6) => v - v * sat * Math.max(0, Math.min(k, 4 - k, 1));
  return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}

/**
 * Seletor de cor próprio: quadrado saturação×brilho, faixa de matiz e amostras.
 * Com foco no quadrado as setas mexem saturação/brilho; na faixa, esquerda/direita mexem a matiz.
 */
export function colorPicker(get, set, swatches = []) {
  let [hh, sat, val] = hexToHsv(get());
  const sv = h('canvas.cp-sv', { width: 160, height: 100 }), hue = h('canvas.cp-h', { width: 160, height: 12 });
  const dot = h('span.cp-d'), hd = h('span.cp-hd'), hex = h('span.cp-x');
  const svBox = h('div.cp-svb', { attrs: { 'data-f': '', tabindex: '-1', role: 'slider', 'aria-label': 'Saturação e brilho' } }, sv, dot);
  const hueBox = h('div.cp-hb', { attrs: { 'data-f': '', tabindex: '-1', role: 'slider', 'aria-label': 'Matiz' } }, hue, hd);
  const sw = h('div.cp-sw');
  const el = h('div.cp', h('div.cp-top', svBox, h('div.cp-side', h('span.cp-big'), hex)), hueBox, sw);
  const big = el.querySelector('.cp-big');
  const emit = () => { const c = hsvToHex(hh, sat, val); set(c); paint(); el.dispatchEvent(new CustomEvent('mudou', { bubbles: true })); };
  function paint() {
    const c = hsvToHex(hh, sat, val), x = sv.getContext('2d');
    x.fillStyle = hsvToHex(hh, 1, 1); x.fillRect(0, 0, 160, 100);
    let gr = x.createLinearGradient(0, 0, 160, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 160, 100);
    gr = x.createLinearGradient(0, 0, 0, 100); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 160, 100);
    dot.style.left = sat * 100 + '%'; dot.style.top = (1 - val) * 100 + '%'; hd.style.left = hh * 100 + '%';
    big.style.background = c; hex.textContent = c.toUpperCase();
    for (const b of sw.children) b.setAttribute('aria-pressed', b.dataset.c === c ? 'true' : 'false');
  }
  const hx = hue.getContext('2d'), hg = hx.createLinearGradient(0, 0, 160, 0);
  for (let i = 0; i <= 6; i++) hg.addColorStop(i / 6, hsvToHex(i / 6 % 1, 1, 1)); hx.fillStyle = hg; hx.fillRect(0, 0, 160, 12);
  svBox.onNav = d => { if (d === 'left' || d === 'right') sat = clamp01(sat + (d === 'right' ? .05 : -.05)); else val = clamp01(val + (d === 'up' ? .05 : -.05)); emit(); return true; };
  svBox.navEdge = d => (d === 'left' && sat <= 0) || (d === 'right' && sat >= 1) || (d === 'up' && val >= 1) || (d === 'down' && val <= 0);
  hueBox.onLR = d => { hh = (hh + d * 1 / 72 + 1) % 1; emit(); return true; };
  const drag = (box, fn) => {
    let on = false; const at = e => { const r = box.getBoundingClientRect(); fn(clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height)); emit(); };
    box.addEventListener('pointerdown', e => { on = true; box.setPointerCapture(e.pointerId); at(e); });
    box.addEventListener('pointermove', e => { if (on) at(e); }); box.addEventListener('pointerup', () => { on = false; });
  };
  drag(svBox, (x, y) => { sat = x; val = 1 - y; }); drag(hueBox, x => { hh = Math.min(.999, x); });
  for (const c of swatches) {
    const b = h('button.cp-s', { attrs: { type: 'button', 'data-f': '', 'aria-label': c }, data: { c }, style: { background: c } });
    b.addEventListener('click', e => { e.stopPropagation(); [hh, sat, val] = hexToHsv(c); emit(); });
    sw.append(b);
  }
  el.reset = c => { [hh, sat, val] = hexToHsv(c); paint(); };
  paint(); return el;
}

// ---------- ícones e retratos ----------
/** Ícone de assets/icons.js como elemento; a cor é a do texto. */
export function ico(name, cls = '') { const el = h('span.ic' + (cls ? '.' + cls : ''), { attrs: { 'aria-hidden': 'true' } }); el.innerHTML = drawIcon(name); return el; }
/** Retrato do personagem `seed` (sempre o mesmo rosto), com expressão. hidden = silhueta de quem ainda não apareceu. */
export function portrait(seed, color = '#ff2b2b', { mood = '', hidden = false } = {}) {
  const box = document.createElement('div'); box.innerHTML = drawPortrait(seed, hidden ? 'oculto' : mood || 'neutro', { color, className: 'pt' + (hidden ? ' pt-x' : '') });
  const svg = box.firstElementChild; svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.setAttribute('aria-hidden', 'true'); return svg;
}
