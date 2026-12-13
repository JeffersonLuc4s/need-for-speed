// Personalização visual: pintura (seletor próprio), vinil, rodas, carroceria, néon, película, altura e placa.
// Pré-visualiza ao vivo no Showroom com focus(part) e soma alterações novas em um carrinho simples.
import { h, btn, tabs, heading, put, colorPicker, sliderRow, money, fmtInt, pct } from '../widgets.js';
import { statusBar } from './central.js';
import { PART_OPTIONS, PAINT_COLORS, partOption } from '../../cars/parts.js';
import { CAR_BY_ID, defaultCustom } from '../../cars/catalog.js';
import { carOf, cashOf, repOf } from './dados.js';

const clone = o => JSON.parse(JSON.stringify(o));

const CATS = [
  { id: 'pintura',  t: 'Pintura',    focus: 'lateral' },
  { id: 'vinil',    t: 'Vinil',      focus: 'lateral' },
  { id: 'rodas',    t: 'Rodas',      focus: 'roda' },
  { id: 'frente',   t: 'Frente',     focus: 'frente' },
  { id: 'traseira', t: 'Traseira',   focus: 'traseira' },
  { id: 'lateral',  t: 'Lateral',    focus: 'lateral' },
  { id: 'detalhes', t: 'Detalhes',   focus: 'neon' },
];

const SLOTS_BY_CAT = {
  frente:   [{ slot: 'bumperF', label: 'Para-choque dianteiro', focus: 'frente' }, { slot: 'hood', label: 'Capô', focus: 'capo' }],
  traseira: [{ slot: 'bumperR', label: 'Para-choque traseiro', focus: 'traseira' }, { slot: 'spoiler', label: 'Aerofólio', focus: 'spoiler' }, { slot: 'exhaust', label: 'Escapamento', focus: 'traseira' }],
  lateral:  [{ slot: 'skirts', label: 'Saias e alargadores', focus: 'lateral' }, { slot: 'roof', label: 'Teto', focus: 'capo' }, { slot: 'mirrors', label: 'Espelhos', focus: 'lateral' }],
};

export function visual(ctx) {
  const { app, ui } = ctx, car = carOf(app);
  if (!car) return { el: h('div.tl.vi-tl', heading('Oficina', 'Visual'), h('p.vazio', 'Selecione um carro na garagem primeiro.')), title: 'Visual', hints: [{ a: 'back', t: 'Voltar' }] };

  const cat = CAR_BY_ID[car.carId], base = { ...defaultCustom(car.carId), ...clone(car.custom || {}) };
  base.paint = { ...defaultCustom(car.carId).paint, ...(base.paint || {}) };
  base.vinyl = { ...defaultCustom(car.carId).vinyl, ...(base.vinyl || {}) };
  const draft = clone(base);
  const ownedSet = new Set(Array.isArray(car.parts) ? car.parts : []);
  const rep = repOf(app);

  let catIdx = 0;
  const isOwned = (slot, id) => {
    if (id === 0 || id == null || id === base[slot]) return true;
    if (slot === 'paintTypes' && id === base.paint.type) return true;
    if (slot === 'vinyls' && id === base.vinyl.id) return true;
    return ownedSet.has(`${slot}:${id}`);
  };

  /** Calcula itens do carrinho a partir da diferença entre draft e base. */
  function cartItems() {
    const items = [];
    const add = (slot, id, label) => {
      if (isOwned(slot, id)) return;
      const opt = partOption(slot, id); if (!opt || !opt.price) return;
      items.push({ slot, id, label: `${label}: ${opt.name}`, price: opt.price });
    };
    if (draft.paint.type !== base.paint.type) add('paintTypes', draft.paint.type, 'Acabamento');
    else if (draft.paint.color !== base.paint.color || draft.paint.color2 !== base.paint.color2) items.push({ slot: 'paint', id: 'cor', label: 'Pintura nova', price: 250 });
    if (draft.vinyl.id !== base.vinyl.id) add('vinyls', draft.vinyl.id, 'Vinil');
    for (const [slot, label] of [['rims', 'Rodas'], ['rimSize', 'Aro'], ['bumperF', 'Para-choque D'], ['bumperR', 'Para-choque T'], ['skirts', 'Saias'], ['spoiler', 'Aerofólio'], ['hood', 'Capô'], ['roof', 'Teto'], ['exhaust', 'Escapamento'], ['mirrors', 'Espelhos'], ['rideHeight', 'Altura'], ['neon', 'Néon']]) {
      if (draft[slot] !== base[slot]) add(slot, draft[slot], label);
    }
    if (Math.abs((draft.tint ?? .35) - (base.tint ?? .35)) > .02) items.push({ slot: 'tint', id: 'pelicula', label: 'Película', price: 150 });
    if ((draft.plate || '') !== (base.plate || '')) items.push({ slot: 'plate', id: 'placa', label: 'Placa personalizada', price: 200 });
    return items;
  }

  function changed() { return JSON.stringify(draft) !== JSON.stringify(base); }
  function preview() { app.showroom?.setCustom?.(draft); paintCart(); }

  const body = h('div.vi-corpo.rolo', { data: { grupo: '' } });
  const cartEl = h('div.vi-car');
  const tb = tabs(CATS.map(c => ({ t: c.t })), catIdx, i => { catIdx = i; renderCat(); });

  function paintCart() {
    const items = cartItems(), total = items.reduce((a, b) => a + b.price, 0), cash = cashOf(app), hasChg = changed();
    const canPay = hasChg && cash >= total;
    put(cartEl,
      h('div.vi-ctop',
        h('span.vi-cq', hasChg ? (items.length ? `${items.length} item${items.length > 1 ? 's' : ''} no carrinho` : 'Ajuste sem custo') : 'Nenhuma mudança'),
        h('b.vi-ctot' + (total > cash ? '.falta' : ''), total ? money(total) : 'Grátis')),
      h('div.vi-cbt', { data: { grupo: '' } },
        btn('Cancelar', () => cancelChanges(), { cls: 'pq' }),
        btn(total ? `Comprar e aplicar` : 'Aplicar', () => applyChanges(), { cls: canPay ? 'forte pq' : 'pq', locked: !canPay, data: { why: !hasChg ? 'Nada mudou ainda.' : `Falta ${money(total - cash)}.` } })),
    );
  }

  async function applyChanges() {
    const items = cartItems(), total = items.reduce((a, b) => a + b.price, 0);
    if (!changed()) { ui.toast('Nenhuma alteração para aplicar.', 'info'); return; }
    if (total > cashOf(app)) { ui.play('ui_error'); ui.toast(`Falta ${money(total - cashOf(app))}.`, 'erro'); return; }
    for (const it of items) {
      if (app.career?.buyPart && !['paint', 'tint', 'plate'].includes(it.slot)) {
        const r = app.career.buyPart(it.slot, it.id);
        if (r?.ok === false) { ui.play('ui_error'); ui.toast(r.reason || `Não foi possível comprar ${it.label}.`, 'erro'); return; }
      }
    }
    const r = app.career?.setCustom?.(clone(draft), total);
    if (r?.ok === false) { ui.play('ui_error'); ui.toast(r.reason || 'Não foi possível aplicar o visual.', 'erro'); return; }
    Object.assign(base, clone(draft));
    app.save?.(); ui.play(total ? 'ui_buy' : 'ui_ok'); ui.toast(total ? `Visual aplicado por ${money(total)}.` : 'Visual aplicado.', 'ok');
    ui.refresh();
  }

  async function cancelChanges() {
    if (changed() && !await ui.confirm({ title: 'Descartar as mudanças?', text: 'O carro volta ao visual de antes.', ok: 'Descartar', danger: true })) return;
    Object.assign(draft, clone(base));
    app.showroom?.setCustom?.(base);
    ui.back();
  }

  /** Lista de opções de um slot de PART_OPTIONS. */
  function slotBlock(slot, label, focusPart, getter, setter) {
    const opts = PART_OPTIONS[slot] || [];
    const wrap = h('section.vi-sec', h('span.tt-k', label));
    const list = h('div.vi-opcoes');
    for (const o of opts) {
      const owned = isOwned(slot, o.id), locked = !owned && (o.minRep || 0) > rep;
      const sel = getter() === o.id;
      const b = h('button.vi-o' + (sel ? '.sel' : '') + (locked ? '.tranc' : ''), {
        attrs: { type: 'button', 'data-f': '', 'aria-disabled': locked ? 'true' : null },
        data: { why: locked ? `Precisa de ${fmtInt(o.minRep)} de reputação.` : '' },
      },
        o.color ? h('span.vi-cor', { style: { background: o.color } }) : null,
        h('span.vi-on', o.name),
        h('small.vi-op', owned ? (sel ? 'Em uso' : 'Seu') : locked ? `Rep ${fmtInt(o.minRep)}` : o.price ? money(o.price) : 'Original'));
      b.addEventListener('foco', () => { if (focusPart) app.showroom?.focus?.(focusPart); });
      b.addEventListener('click', () => {
        if (locked) return;
        setter(o.id);
        for (const ch of list.children) ch.classList.remove('sel');
        b.classList.add('sel');
        preview();
      });
      list.append(b);
    }
    wrap.append(list);
    return wrap;
  }

  function renderCat() {
    tb.set(catIdx);
    const c = CATS[catIdx];
    app.showroom?.focus?.(c.focus);
    if (c.id === 'pintura') {
      put(body,
        slotBlock('paintTypes', 'Acabamento', 'lateral', () => draft.paint.type, v => { draft.paint.type = v; }),
        h('section.vi-sec', h('span.tt-k', 'Cor principal'), colorPicker(() => draft.paint.color, v => { draft.paint.color = v; preview(); }, PAINT_COLORS)),
        draft.paint.type === 'perolada'
          ? h('section.vi-sec', h('span.tt-k', 'Brilho perolado'), colorPicker(() => draft.paint.color2 || '#101216', v => { draft.paint.color2 = v; preview(); }, PAINT_COLORS.slice(0, 12)))
          : null,
      );
    } else if (c.id === 'vinil') {
      put(body,
        slotBlock('vinyls', 'Desenho', 'lateral', () => draft.vinyl.id, v => { draft.vinyl.id = v; }),
        h('section.vi-sec', h('span.tt-k', 'Cor 1 do vinil'), colorPicker(() => draft.vinyl.color1 || '#ffffff', v => { draft.vinyl.color1 = v; preview(); }, PAINT_COLORS.slice(0, 16))),
        h('section.vi-sec', h('span.tt-k', 'Cor 2 do vinil'), colorPicker(() => draft.vinyl.color2 || '#d4202a', v => { draft.vinyl.color2 = v; preview(); }, PAINT_COLORS.slice(0, 16))),
      );
    } else if (c.id === 'rodas') {
      put(body,
        slotBlock('rims', 'Modelo da roda', 'roda', () => draft.rims, v => { draft.rims = v; }),
        slotBlock('rimSize', 'Tamanho do aro', 'roda', () => draft.rimSize, v => { draft.rimSize = v; }),
        h('section.vi-sec', h('span.tt-k', 'Cor da roda'), colorPicker(() => draft.rimColor || '#c9ccd2', v => { draft.rimColor = v; preview(); }, ['#c9ccd2', '#f2f3f0', '#8b9098', '#22252b', '#0a0b0e', '#d4a338', '#c8202c', '#1d58c4'])),
      );
    } else if (SLOTS_BY_CAT[c.id]) {
      put(body, ...SLOTS_BY_CAT[c.id].map(s => slotBlock(s.slot, s.label, s.focus, () => draft[s.slot], v => { draft[s.slot] = v; })));
    } else if (c.id === 'detalhes') {
      const tintRow = sliderRow('Película nos vidros', 0, .9, .05, () => draft.tint ?? .35, v => { draft.tint = v; preview(); }, v => pct(v));
      const plateBtn = btn('Placa', async () => {
        const val = await ui.prompt({ title: 'Texto da placa', text: 'Até 7 letras ou números (sem acento).', value: draft.plate || '', max: 7, placeholder: 'GIRO-13', ok: 'Aplicar', pattern: /[^A-Za-z0-9-]/g });
        if (val == null) return;
        draft.plate = val.toUpperCase() || 'GIRO-13';
        plateBtn.querySelector('.bt-s').textContent = draft.plate;
        preview();
      }, { cls: 'op-bt', sub: draft.plate || 'GIRO-13' });
      put(body,
        slotBlock('neon', 'Néon embaixo do carro', 'neon', () => draft.neon, v => { draft.neon = v; }),
        slotBlock('rideHeight', 'Altura da suspensão', 'roda', () => draft.rideHeight, v => { draft.rideHeight = v; }),
        h('section.vi-sec', h('span.tt-k', 'Vidros e placa'), tintRow, plateBtn),
      );
    }
    const first = body.querySelector('[data-f]');
    if (first) ctx.focus(first, true);
  }

  // Órbita do Showroom no espaço livre à direita
  let drag = false, lx = 0, ly = 0;
  const el = h('div.tl.vi-tl',
    h('div.of-topo', heading(cat?.fullName || car.carId, 'Visual'), statusBar(app)),
    tb,
    h('aside.pn.vi-painel', body, cartEl));
  ctx.on(el, 'pointerdown', e => { if (e.target.closest('.pn,.abas,.of-topo')) return; drag = true; lx = e.clientX; ly = e.clientY; });
  ctx.on(el, 'pointermove', e => { if (!drag) return; app.showroom?.orbit?.((e.clientX - lx) * .006, (e.clientY - ly) * .005); lx = e.clientX; ly = e.clientY; });
  ctx.on(el, 'pointerup', () => { drag = false; });
  ctx.on(el, 'wheel', e => { if (e.target.closest('.rolo')) return; app.showroom?.zoom?.(e.deltaY * .002); }, { passive: true });

  renderCat();
  paintCart();

  return {
    el, title: 'Visual', backdrop: 'showroom', frame: [.68, .56],
    first: () => body.querySelector('[data-f]'),
    hints: [{ a: 'accept', t: 'Escolher' }, { a: 'tabPrev', t: 'Categoria' }, { a: 'tabNext', t: 'Categoria' }, { a: 'alt1', t: 'Aplicar', fn: () => applyChanges() }, { a: 'back', t: 'Voltar' }],
    tab(d) { catIdx = (catIdx + d + CATS.length) % CATS.length; renderCat(); return true; },
    back() { cancelChanges(); return true; },
    dispose() { app.showroom?.setCustom?.(base); app.showroom?.focus?.('geral'); },
  };
}
