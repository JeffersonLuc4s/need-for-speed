// Garagem (meus carros), Concessionária (loja por faixa) e Oficina de Preparação (8 itens × 4 níveis).
import { h, btn, tabs, bars, heading, clear, put, money, fmtInt, fmtKm } from '../widgets.js';
import { statusBar } from './central.js';
import { CAR_BY_ID, defaultCustom, stockUpgrades } from '../../cars/catalog.js';
import { carOf, garageOf, carOffers, upgradeOffers, carPerf, perfBars, cashOf, TIER_NAMES, DRIVE_NAMES } from './dados.js';

function restoreShowroom(app) {
  const c = carOf(app);
  if (c && app.showroom) { app.showroom.setStage?.('garagem'); app.showroom.setCar?.(c.carId, c.custom); app.showroom.focus?.('geral'); }
}
function attachOrbit(ctx, area, showroom) {
  if (!showroom) return;
  let drag = false, lx = 0, ly = 0;
  ctx.on(area, 'pointerdown', e => { if (e.target.closest('button,input,.pn,.tl-top,.abas')) return; drag = true; lx = e.clientX; ly = e.clientY; area.setPointerCapture?.(e.pointerId); });
  ctx.on(area, 'pointermove', e => { if (!drag) return; showroom.orbit?.((e.clientX - lx) * .006, (e.clientY - ly) * .005); lx = e.clientX; ly = e.clientY; });
  ctx.on(area, 'pointerup', () => { drag = false; });
  ctx.on(area, 'wheel', e => { if (e.target.closest('.rolo')) return; showroom.zoom?.(e.deltaY * .002); }, { passive: true });
}

// ---------- garagem ----------
export function garagem(ctx) {
  const { app, ui } = ctx;
  const list = garageOf(app), active = carOf(app);
  let viewed = active || list[0] || null;
  const col = h('div.of-lista.rolo', { data: { grupo: '' } });
  const info = h('aside.pn.of-info');
  const bEl = bars([]);
  const topBar = h('div.of-topo', heading('Minha frota', 'Garagem'), statusBar(app));

  function preview(item) {
    viewed = item;
    if (item && app.showroom) { app.showroom.setStage?.('garagem'); app.showroom.setCar?.(item.carId, item.custom); app.showroom.focus?.('geral'); }
    clear(info);
    if (!item) { info.append(h('p.vazio', 'Nenhum carro na garagem.')); return; }
    const cat = CAR_BY_ID[item.carId] || {}, pf = carPerf(item.carId, item.upgrades);
    const isCur = active && (item.uid === active.uid || item === active);
    const sellVal = Math.round((cat.price || 10000) * .55);
    bEl.set(perfBars(pf, pf));

    const actBtns = h('div.of-acoes', { data: { grupo: '' } },
      isCur
        ? h('span.of-emuso', 'Carro selecionado')
        : btn('Usar este carro', () => {
            const r = app.career?.selectCar?.(item.uid);
            if (r?.ok === false) { ui.play('ui_error'); ui.toast(r.reason || 'Não foi possível trocar.', 'erro'); return; }
            app.save?.(); ui.play('ui_ok'); ui.toast(`${cat.fullName || item.carId} pronto para a rua.`, 'ok'); ui.refresh();
          }, { cls: 'forte' }),
      btn('Preparação', () => { if (!isCur) app.career?.selectCar?.(item.uid); ui.show('preparacao'); }, { cls: 'pq' }),
      btn('Visual', () => { if (!isCur) app.career?.selectCar?.(item.uid); ui.show('visual'); }, { cls: 'pq' }),
      list.length > 1
        ? btn(`Vender (${money(sellVal)})`, async () => {
            if (!await ui.confirm({ title: `Vender ${cat.fullName || item.carId}?`, text: `Você recebe ${money(sellVal)}. Peças e visual desse carro vão junto.`, ok: 'Vender', danger: true })) return;
            const r = app.career?.sellCar?.(item.uid);
            if (r?.ok === false) { ui.play('ui_error'); ui.toast(r.reason || 'Não foi possível vender.', 'erro'); return; }
            app.save?.(); ui.play('ui_buy'); ui.toast(`Carro vendido por ${money(sellVal)}.`, 'ok'); ui.refresh();
          }, { cls: 'pq perigo' })
        : null,
    );

    put(info,
      h('div.of-cab',
        h('div', h('span.tt-k', TIER_NAMES[cat.tier] || 'Garagem'), h('h2.of-nom', cat.fullName || item.carId)),
        h('div.of-id', h('small', 'ÍNDICE'), h('b', String(pf.perf)))),
      cat.desc ? h('p.of-desc', cat.desc) : null,
      bEl,
      h('dl.kv',
        h('dt', 'Tração'), h('dd', DRIVE_NAMES[cat.phys?.drive] || '—'),
        h('dt', 'Potência'), h('dd', Math.round(pf.spec.power * 1.36) + ' cv'),
        h('dt', 'Peso'), h('dd', Math.round(pf.spec.mass) + ' kg'),
        h('dt', 'Rodado'), h('dd', fmtKm((item.km || 0) * 1000))),
      actBtns,
    );
  }

  for (const item of list) {
    const cat = CAR_BY_ID[item.carId] || {}, pf = carPerf(item.carId, item.upgrades), isCur = active && (item.uid === active.uid || item === active);
    const b = h('button.of-i' + (isCur ? '.ativo' : ''), { attrs: { type: 'button', 'data-f': '' } },
      h('span.of-in', h('b', cat.fullName || item.carId), h('small', (DRIVE_NAMES[cat.phys?.drive] || '') + (isCur ? ' · Na pista' : ''))),
      h('span.of-ip', `ID ${pf.perf}`));
    b.addEventListener('foco', () => preview(item));
    b.addEventListener('click', () => {
      if (viewed !== item) { preview(item); return; }
      if (!isCur) {
        const r = app.career?.selectCar?.(item.uid);
        if (r?.ok !== false) { app.save?.(); ui.toast(`${cat.fullName || item.carId} selecionado.`, 'ok'); ui.refresh(); }
      }
    });
    col.append(b);
  }
  if (!list.length) col.append(h('p.vazio', 'Sua garagem está vazia.'));
  preview(viewed);

  const el = h('div.tl.of-tl', topBar, h('div.of-corpo', col, info));
  attachOrbit(ctx, el, app.showroom);
  return {
    el, title: 'Garagem', backdrop: 'showroom', frame: [.52, .56],
    first: () => col.querySelector('.ativo') || col.querySelector('[data-f]'),
    hints: [{ a: 'accept', t: 'Selecionar' }, { a: 'back', t: 'Voltar' }],
    dispose: () => restoreShowroom(app),
  };
}

// ---------- loja (concessionária) ----------
export function loja(ctx) {
  const { app, ui } = ctx;
  const offers = carOffers(app);
  const tiers = [...new Set(offers.map(o => o.tier))].sort((a, b) => a - b);
  let tierIdx = 0;
  const curCar = carOf(app), curPf = curCar ? carPerf(curCar.carId, curCar.upgrades) : null;

  const col = h('div.of-lista.rolo', { data: { grupo: '' } });
  const info = h('aside.pn.of-info');
  const bEl = bars([]);
  const topBar = h('div.of-topo', heading('Concessionária', 'Loja de carros'), statusBar(app));
  const tb = tabs(tiers.map(t => ({ t: `Faixa ${t}` })), tierIdx, i => { tierIdx = i; renderTier(); });

  function preview(o) {
    clear(info);
    if (!o) { info.append(h('p.vazio', 'Nenhum carro nesta faixa.')); return; }
    const cat = CAR_BY_ID[o.carId], pf = carPerf(o.carId, stockUpgrades());
    if (app.showroom) { app.showroom.setStage?.('loja'); app.showroom.setCar?.(o.carId, defaultCustom(o.carId)); app.showroom.focus?.('geral'); }
    bEl.set(perfBars(curPf || pf, pf));
    const cash = cashOf(app), canBuy = !o.locked && !o.owned && cash >= o.price;
    const why = o.owned ? 'Você já tem este carro na garagem.' : o.locked ? (o.reason || 'Ainda trancado na carreira.') : cash < o.price ? `Falta ${money(o.price - cash)}.` : '';

    const buyBtn = btn(o.owned ? 'Já está na garagem' : `Comprar · ${money(o.price)}`, async () => {
      if (!canBuy) { ui.play('ui_error'); if (why) ui.toast(why, 'erro'); return; }
      if (!await ui.confirm({ title: `Comprar ${cat.fullName}?`, text: `Sai por ${money(o.price)}. Ele vai direto para sua garagem.`, ok: 'Comprar' })) return;
      const r = app.career?.buyCar?.(o.carId);
      if (r?.ok === false) { ui.play('ui_error'); ui.toast(r.reason || 'Não deu para comprar.', 'erro'); return; }
      app.save?.(); ui.play('ui_buy'); ui.toast(`${cat.fullName} estacionado na garagem.`, 'ok'); ui.refresh();
    }, { cls: canBuy ? 'forte' : '', locked: !canBuy, data: { why } });

    const diff = curPf ? pf.perf - curPf.perf : 0;
    put(info,
      h('div.of-cab',
        h('div', h('span.tt-k', TIER_NAMES[cat.tier] || ''), h('h2.of-nom', cat.fullName)),
        h('div.of-id', h('small', 'ÍNDICE'), h('b', String(pf.perf)), curPf && diff ? h('em' + (diff > 0 ? '.mais' : '.menos'), (diff > 0 ? '+' : '') + diff) : null)),
      h('p.of-desc', cat.desc),
      curPf ? h('p.of-comp', `Comparado ao seu ${CAR_BY_ID[curCar.carId]?.name || 'carro atual'} (ID ${curPf.perf})`) : null,
      bEl,
      h('dl.kv',
        h('dt', 'Tração'), h('dd', DRIVE_NAMES[cat.phys.drive] || '—'),
        h('dt', 'Potência'), h('dd', Math.round(pf.spec.power * 1.36) + ' cv'),
        h('dt', 'Peso'), h('dd', Math.round(pf.spec.mass) + ' kg'),
        h('dt', 'Preço'), h('dd', money(o.price))),
      why && !o.owned ? h('p.of-aviso', why) : null,
      buyBtn,
    );
  }

  function renderTier() {
    tb.set(tierIdx);
    const t = tiers[tierIdx], list = offers.filter(o => o.tier === t);
    clear(col);
    for (const o of list) {
      const cat = CAR_BY_ID[o.carId], pf = carPerf(o.carId, stockUpgrades());
      const b = h('button.of-i' + (o.locked ? '.tranc' : '') + (o.owned ? '.ativo' : ''), { attrs: { type: 'button', 'data-f': '' } },
        h('span.of-in', h('b', cat.fullName), h('small', o.owned ? 'Na garagem' : o.locked ? (o.reason || 'Trancado') : money(o.price))),
        h('span.of-ip', `ID ${pf.perf}`));
      b.addEventListener('foco', () => preview(o));
      b.addEventListener('click', () => {
        preview(o);
        const go = info.querySelector('.bt'); if (go) ctx.focus(go, true);
      });
      col.append(b);
    }
    const first = col.querySelector('[data-f]');
    if (first) { preview(list[0]); ctx.focus(first, true); } else preview(null);
  }

  const el = h('div.tl.of-tl', topBar, tiers.length > 1 ? tb : null, h('div.of-corpo', col, info));
  attachOrbit(ctx, el, app.showroom);
  renderTier();
  return {
    el, title: 'Concessionária', backdrop: 'showroom', frame: [.52, .56],
    first: () => col.querySelector('[data-f]'),
    hints: [{ a: 'accept', t: 'Ver / comprar' }, { a: 'tabPrev', t: 'Faixa' }, { a: 'tabNext', t: 'Faixa' }, { a: 'back', t: 'Voltar' }],
    tab(d) { if (tiers.length < 2) return false; tierIdx = (tierIdx + d + tiers.length) % tiers.length; renderTier(); return true; },
    dispose: () => restoreShowroom(app),
  };
}

// ---------- preparação ----------
const LVL_NAMES = ['Original', 'Rua', 'Esporte', 'Pista', 'Elite'];
const FOCUS_PART = { motor: 'motor', turbo: 'motor', transmissao: 'geral', suspensao: 'roda', pneus: 'roda', freios: 'roda', peso: 'lateral', nitro: 'traseira' };

export function preparacao(ctx) {
  const { app, ui } = ctx;
  const car = carOf(app);
  if (!car) return { el: h('div.tl.of-tl', heading('Oficina', 'Preparação'), h('p.vazio', 'Selecione um carro na garagem primeiro.')), title: 'Preparação', hints: [{ a: 'back', t: 'Voltar' }] };

  const cat = CAR_BY_ID[car.carId], items = upgradeOffers(app), basePf = carPerf(car.carId, car.upgrades);
  const col = h('div.of-lista.rolo', { data: { grupo: '' } });
  const info = h('aside.pn.of-info');
  const bEl = bars([]);
  const topBar = h('div.of-topo', heading(cat?.fullName || car.carId, 'Preparação'), statusBar(app));

  function showItem(u) {
    app.showroom?.focus?.(FOCUS_PART[u.id] || 'geral');
    clear(info);
    const nextLvl = Math.min(4, u.level + 1);
    const nextOpt = u.levels[nextLvl - 1];
    const maxed = u.level >= 4;
    const prevPf = maxed ? basePf : carPerf(car.carId, { ...car.upgrades, [u.id]: nextLvl });
    const diff = prevPf.perf - basePf.perf;
    bEl.set(perfBars(basePf, prevPf));

    const cash = cashOf(app);
    const lvlStrip = h('div.pr-niveis', { data: { grupo: '' } }, u.levels.map(lv => {
      const owned = lv.n <= u.level, isNext = lv.n === u.level + 1, locked = lv.locked || lv.n > u.level + 1;
      const canBuy = isNext && !lv.locked && cash >= lv.price;
      const why = owned ? 'Já instalado.' : lv.locked ? (lv.reason || 'Ainda trancado.') : lv.n > u.level + 1 ? `Instale o nível ${u.level + 1} primeiro.` : cash < lv.price ? `Falta ${money(lv.price - cash)}.` : '';
      const b = h('button.pr-nv' + (owned ? '.feito' : isNext ? '.prox' : '.tranc'), { attrs: { type: 'button', 'data-f': '', 'aria-disabled': owned || !canBuy ? 'true' : null }, data: { why } },
        h('span.pr-nn', `Nível ${lv.n} · ${LVL_NAMES[lv.n]}`),
        h('b.pr-np', owned ? 'Instalado' : lv.locked ? 'Trancado' : money(lv.price)));
      b.addEventListener('foco', () => {
        const pf = carPerf(car.carId, { ...car.upgrades, [u.id]: Math.max(u.level, lv.n) });
        bEl.set(perfBars(basePf, pf));
      });
      b.addEventListener('click', () => {
        if (!canBuy) { ui.play('ui_error'); if (why) ui.toast(why, 'erro'); return; }
        const r = app.career?.buyUpgrade?.(u.id, lv.n);
        if (r?.ok === false) { ui.play('ui_error'); ui.toast(r.reason || 'Não foi possível instalar.', 'erro'); return; }
        app.save?.(); ui.play('ui_upgrade'); ui.toast(`${u.name} nível ${lv.n} instalado.`, 'ok'); ui.refresh();
      });
      return b;
    }));

    put(info,
      h('div.of-cab',
        h('div', h('span.tt-k', `${u.name} · Nível ${u.level}/4`), h('h2.of-nom', maxed ? 'No limite' : `Próximo: ${LVL_NAMES[nextLvl]}`)),
        h('div.of-id', h('small', 'ÍNDICE'), h('b', `${basePf.perf}`), diff > 0 ? h('em.mais', `→ ${prevPf.perf} (+${diff})`) : null)),
      h('p.of-desc', u.desc),
      bEl,
      lvlStrip,
      !maxed && nextOpt && !nextOpt.locked && cash < nextOpt.price ? h('p.of-aviso', `Falta ${money(nextOpt.price - cash)} para o nível ${nextLvl}.`) : null,
    );
  }

  for (const u of items) {
    const pips = h('span.pr-pips', [1, 2, 3, 4].map(n => h('i' + (n <= u.level ? '.on' : ''))));
    const next = u.levels[u.level];
    const b = h('button.of-i' + (u.level >= 4 ? '.ativo' : ''), { attrs: { type: 'button', 'data-f': '' } },
      h('span.of-in', h('b', u.name), h('small', u.level >= 4 ? 'Nível máximo' : next?.locked ? 'Trancado' : `Nível ${u.level + 1} · ${money(next?.price || 0)}`)),
      pips);
    b.addEventListener('foco', () => showItem(u));
    b.addEventListener('click', () => {
      showItem(u);
      const prox = info.querySelector('.pr-nv.prox'); if (prox) ctx.focus(prox, true);
    });
    col.append(b);
  }
  if (items.length) showItem(items[0]);

  const el = h('div.tl.of-tl', topBar, h('div.of-corpo', col, info));
  attachOrbit(ctx, el, app.showroom);
  return {
    el, title: 'Preparação', backdrop: 'showroom', frame: [.52, .56],
    first: () => col.querySelector('[data-f]'),
    hints: [{ a: 'accept', t: 'Escolher / instalar' }, { a: 'back', t: 'Voltar' }],
    dispose: () => restoreShowroom(app),
  };
}
