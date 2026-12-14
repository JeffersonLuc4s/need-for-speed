// Lista de eventos do capítulo (com miniatura da rota gerada por buildRoute) e tela de resultado pós-prova.
import { h, btn, tabs, heading, clear, put, medal, money, fmtInt, fmtTime, fmtKm, pct, ico, ticksRule } from '../widgets.js';
import { isSolo, isBusted, reached, goalText, medalSteps, modeOf } from '../hud/fim.js';
import { statusBar } from './central.js';
import { chaptersOf, currentChapter, eventsOf, routeOf, routeName, MODE_NAMES, MODE_DESC, ENV_NAMES, STATUS_NAMES, carPerf, oppPerf, carOf, carName } from './dados.js';

/** Desenha a rota em um canvas 2D com largada, chegada (ou volta fechada) e direção. */
function drawRouteMini(canvas, route) {
  const w = canvas.width, hgt = canvas.height, c = canvas.getContext('2d');
  c.clearRect(0, 0, w, hgt);
  // grade sutil
  c.strokeStyle = 'rgba(242,237,226,.06)'; c.lineWidth = 1;
  for (let x = 24; x < w; x += 24) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hgt); c.stroke(); }
  for (let y = 24; y < hgt; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  if (!route?.x?.length) {
    c.fillStyle = 'rgba(196,191,179,.45)'; c.font = '600 13px Bahnschrift, sans-serif'; c.textAlign = 'center';
    c.fillText('ROTA LIVRE / CIDADE', w / 2, hgt / 2 + 4); return;
  }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const n = route.x.length;
  for (let i = 0; i < n; i++) { const x = route.x[i], z = route.z[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const pad = 22, span = Math.max(40, x1 - x0, z1 - z0);
  const sc = Math.min((w - pad * 2) / Math.max(40, x1 - x0), (hgt - pad * 2) / Math.max(40, z1 - z0));
  const ox = w / 2 - (x0 + x1) / 2 * sc, oy = hgt / 2 - (z0 + z1) / 2 * sc;
  const px = i => route.x[i] * sc + ox, py = i => route.z[i] * sc + oy;
  const path = () => { c.beginPath(); c.moveTo(px(0), py(0)); for (let i = 1; i < n; i += 2) c.lineTo(px(i), py(i)); c.lineTo(px(n - 1), py(n - 1)); if (route.closed) c.closePath(); };
  // brilho da pista
  c.lineCap = 'round'; c.lineJoin = 'round';
  path(); c.strokeStyle = 'rgba(255,43,43,.22)'; c.lineWidth = 9; c.stroke();
  path(); c.strokeStyle = '#ff2b2b'; c.lineWidth = 3; c.stroke();
  // seta de sentido no primeiro terço
  const k = Math.min(n - 2, Math.max(2, (n * .25) | 0));
  const ang = Math.atan2(py(k + 1) - py(k), px(k + 1) - px(k)), ax = px(k), ay = py(k);
  c.save(); c.translate(ax, ay); c.rotate(ang);
  c.fillStyle = '#f2ede2'; c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -4.5); c.lineTo(-2.5, 0); c.lineTo(-5, 4.5); c.closePath(); c.fill();
  c.restore();
  // largada (verde) e chegada (quadriculado)
  const sx = px(0), sy = py(0);
  c.fillStyle = '#58e07a'; c.beginPath(); c.arc(sx, sy, 5.5, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#07080b'; c.lineWidth = 2; c.stroke();
  if (!route.closed) {
    const fx = px(n - 1), fy = py(n - 1);
    c.fillStyle = '#f2ede2'; c.fillRect(fx - 5, fy - 5, 10, 10);
    c.fillStyle = '#07080b'; c.fillRect(fx - 5, fy - 5, 5, 5); c.fillRect(fx, fy, 5, 5);
  }
}

function heatBadge(heat) {
  const lv = Math.max(0, Math.min(5, Math.round(+heat || 0)));
  if (!lv) return 'Sem polícia';
  return `Nível ${lv} · ${'●'.repeat(lv)}${'○'.repeat(5 - lv)}`;
}

// ---------- eventos ----------
export function eventos(ctx, params) {
  const { app, ui } = ctx;
  const chs = chaptersOf(app), unlocked = chs.filter(c => c.unlocked);
  const startCh = params.chapter != null ? chs.find(c => c.n === params.chapter) : currentChapter(app);
  let chIdx = Math.max(0, unlocked.findIndex(c => c.n === startCh?.n));
  let selected = null;
  const myCar = carOf(app), myPerf = myCar ? carPerf(myCar.carId, myCar.upgrades).perf : 0;

  const listEl = h('div.ev-lista.rolo', { data: { grupo: '' } });
  const detail = h('aside.pn.ev-det');
  const tb = tabs(unlocked.map(c => ({ t: unlocked.length > 8 ? (c.n === 0 ? 'Pról.' : String(c.n)) : c.n === 0 ? 'Prólogo' : `Cap. ${c.n}`, sub: c.done ? '✓' : `${c.wins ?? 0}/${c.total ?? 0}` })), chIdx, i => { chIdx = i; renderChapter(); });

  function launch(ev) {
    if (!ev) return;
    if (ev.status === 'bloqueado') { ui.play('ui_error'); ui.toast(ev.boss ? 'Cumpra os requisitos do capítulo antes de desafiar o chefe.' : 'Evento ainda trancado.', 'erro'); return; }
    app.startEvent(ev.id);
  }

  function showDetail(ev) {
    selected = ev;
    clear(detail);
    if (!ev) { detail.append(h('p.vazio', 'Nenhum evento neste capítulo ainda.')); return; }
    const route = routeOf(app, ev);
    const canvas = h('canvas.ev-mini', { width: 380, height: 170 });
    drawRouteMini(canvas, route);
    const laps = ev.legs?.length ? `${ev.legs.length} pernas` : (route?.closed || ev.laps > 1) ? `${ev.laps || 1} volta${(ev.laps || 1) > 1 ? 's' : ''}` : 'Trecho único';
    const dist = route ? fmtKm(route.length * (route.closed ? Math.max(1, ev.laps || 1) : 1)) : '—';
    const opps = ev.opponents || [];
    const oppList = opps.length
      ? h('ul.ev-riv', opps.slice(0, 5).map(o => {
          const p = oppPerf(o), diff = p - myPerf;
          return h('li', h('span.ev-rn', o.name || 'Rival'), h('span.ev-rc', carName(o.carId)),
            h('b.ev-rp' + (diff > 35 ? '.alto' : diff < -25 ? '.baixo' : ''), `ID ${p}`));
        }))
      : h('p.ev-solo', MODE_DESC[ev.mode] || 'Prova solo.');

    const bestTxt = ev.best
      ? (ev.best.time ? fmtTime(ev.best.time) : ev.best.score ? fmtInt(ev.best.score) + ' pts' : ev.best.pos ? `${ev.best.pos}º lugar` : 'Concluído')
      : 'Ainda não disputado';

    const goBtn = btn(ev.boss ? 'Desafiar chefe' : 'Largar', () => launch(ev), {
      cls: 'forte ev-go',
      locked: ev.status === 'bloqueado',
      data: { why: ev.boss ? 'Cumpra os requisitos do capítulo antes de desafiar.' : 'Evento trancado.' },
    });

    put(detail,
      h('div.ev-dtop',
        h('div', h('span.tt-k', (ev.boss ? 'Chefe · ' : ev.required ? 'Obrigatório · ' : 'Opcional · ') + (MODE_NAMES[ev.mode] || ev.mode)), h('h2.ev-dnom', ev.name)),
        ev.medal ? medal(ev.medal, true) : null),
      h('div.ev-mapa', canvas, h('span.ev-rnom', routeName(ev) || 'Porto Rubro')),
      ev.brief ? h('p.ev-brief', ev.brief) : null,
      h('dl.kv.ev-kv',
        h('dt', 'Distância'), h('dd', `${dist} · ${laps}`),
        h('dt', 'Clima'), h('dd', ENV_NAMES[ev.env] || 'Noite'),
        h('dt', 'Polícia'), h('dd', heatBadge(ev.police)),
        h('dt', 'Prêmio'), h('dd', `${money(ev.rewards?.cash || 0)}${ev.rewards?.rep ? ' · +' + fmtInt(ev.rewards.rep) + ' rep' : ''}`),
        h('dt', 'Melhor'), h('dd', bestTxt),
        h('dt', 'Seu carro'), h('dd', myCar ? `${carName(myCar.carId)} (ID ${myPerf})` : '—'),
      ),
      h('div.ev-rbloco', h('span.tt-k', opps.length ? `Rivais (${opps.length})` : 'Formato'), oppList),
      h('div.ev-acao', goBtn),
    );
  }

  function renderChapter() {
    tb.set(chIdx);
    const ch = unlocked[chIdx], evs = ch ? eventsOf(app, ch.n) : [];
    clear(listEl);
    if (!evs.length) {
      listEl.append(h('p.vazio', 'Nenhuma corrida disponível neste capítulo.'));
      showDetail(null); return;
    }
    let firstBtn = null, bossBtn = null;
    for (const ev of evs) {
      const st = ev.status || 'novo';
      const item = h('button.ev-i.ev-' + st + (ev.boss ? '.ev-chefe' : '') + (ev.required ? '.ev-obrig' : ''), { attrs: { type: 'button', 'data-f': '' } },
        h('span.ev-flag', ev.boss ? 'CHEFE' : ev.required ? 'OBRIG.' : 'EXTRA'),
        h('span.ev-mid',
          h('b.ev-nom', ev.name),
          h('small.ev-meta', ico(ev.mode), ico(ev.env || 'noite'), `${MODE_NAMES[ev.mode] || ev.mode} · ${ENV_NAMES[ev.env] || 'Noite'} · ${money(ev.rewards?.cash || 0)}`)),
        h('span.ev-dir', ev.medal ? medal(ev.medal) : h('em.ev-st', STATUS_NAMES[st] || st)));
      item.addEventListener('foco', () => showDetail(ev));
      item.addEventListener('click', () => {
        if (selected === ev) launch(ev);
        else showDetail(ev);
      });
      listEl.append(item);
      if (!firstBtn) firstBtn = item;
      if (ev.boss && !bossBtn) bossBtn = item;
    }
    const pick = (params.boss && bossBtn) || [...listEl.children].find((_, i) => evs[i]?.required && evs[i]?.status !== 'vencido') || firstBtn;
    if (pick) { showDetail(evs[[...listEl.children].indexOf(pick)]); ctx.focus(pick, true); }
  }

  const head = h('div.ev-topo', heading('Carreira', 'Corridas'), statusBar(app));
  const el = h('div.tl.ev-tl', head, unlocked.length > 1 ? tb : null, h('div.ev-corpo', listEl, detail));
  renderChapter();
  return {
    el, title: 'Corridas', backdrop: 'showroom', frame: [.5, .62],
    first: () => listEl.querySelector('.foco') || listEl.querySelector('[data-f]'),
    hints: [{ a: 'accept', t: 'Largar' }, { a: 'tabPrev', t: 'Capítulo' }, { a: 'tabNext', t: 'Capítulo' }, { a: 'back', t: 'Voltar' }],
    tab(d) { if (unlocked.length < 2) return false; chIdx = (chIdx + d + unlocked.length) % unlocked.length; renderChapter(); return true; },
  };
}

// ---------- resultado ----------
export function resultado(ctx, params) {
  const { app, ui } = ctx;
  const res = params.result || {}, gain = params.gain || {}, ev = params.event || app.event || {};
  const win = !!res.win, busted = isBusted(res), solo = isSolo(res, ev), mode = modeOf(res, ev), laps = (res.lapTimes || []).length;
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cashTarget = gain.cash || 0, repTarget = gain.rep || 0, fine = gain.fine || 0;
  let animT = reduced ? 1 : 0;

  const cashVal = h('b.rs-num', money(reduced ? cashTarget : 0));
  const repVal = h('b.rs-num', '+' + fmtInt(reduced ? repTarget : 0));
  const posText = solo ? ['', 'Bronze', 'Prata', 'Ouro'][win ? res.medal | 0 : 0] : res.pos ? `${res.pos}º` : '—';
  const posSub = solo ? '' : res.total ? `de ${res.total}` : '';

  // Prova sem rivais: no lugar da tabela, o que era pedido e o que foi feito
  const got = solo ? reached(res, ev) : null, steps = solo ? medalSteps(res, ev) : [];
  const goals = solo ? h('section.pn.rs-dir', h('span.tt-k', 'Meta'), mode === 'fuga' ? h('p.rs-meta', goalText(ev)) : null,
    h('div.rs-feito' + (win ? '.ok' : ''), h('small', got.label), h('b', got.text)),
    steps.length ? h('ol.rs-degraus', steps.map(x => { const ok = win && (res.medal | 0) >= x.m; return h('li' + (ok ? '.ok' : ''), medal(x.m), h('span', ['', 'Bronze', 'Prata', 'Ouro'][x.m]), h('b', x.text), h('em', ok ? 'Feito' : '')); })) : null) : null;

  const standings = !solo && (res.standings || []).length
    ? h('ol.rs-tab', res.standings.slice(0, 8).map(r =>
        h('li' + (r.isPlayer ? '.eu' : ''), h('span.rs-p', `${r.pos}º`), h('span.rs-n', r.name), h('span.rs-c', carName(r.carId)), h('span.rs-t', mode === 'drift' ? fmtInt(r.score) + ' pts' : mode === 'radar' ? fmtInt(r.score) + ' km/h' : r.dnf ? 'Fora' : r.time ? fmtTime(r.time) : '—'))))
    : null;

  const unlocks = (gain.unlocked || []).length
    ? h('div.rs-desb', h('span.tt-k', 'Desbloqueado'), h('ul', gain.unlocked.map(u => h('li', u.label || u.id))))
    : null;

  // Prêmio do chefe (se houver)
  let prizeChosen = !gain.prize;
  const prizeBox = h('div.rs-premio');
  if (gain.prize && app.career?.prizes) {
    const opts = app.career.prizes(gain.prize) || [];
    if (opts.length) {
      prizeBox.append(h('span.tt-k', 'Espólio do chefe — escolha um'),
        h('div.rs-pgrid', { data: { grupo: '' } }, opts.map(o =>
          btn(o.title || o.id, () => {
            if (prizeChosen) return;
            app.career.claimPrize?.(gain.prize, o.id);
            prizeChosen = true; ui.play('ui_buy'); ui.toast(`Você escolheu: ${o.title}.`, 'ok');
            clear(prizeBox).append(h('p.rs-pfeito', `Espólio recebido: ${o.title}`));
            ctx.focus(contBtn, true);
          }, { cls: 'rs-pbt', sub: o.desc || '' }))));
    } else prizeChosen = true;
  }

  const leave = (label, to, cls = '', ico) => btn(label, () => {
    if (!prizeChosen) { ui.play('ui_error'); ui.toast('Escolha o espólio do chefe primeiro.', 'erro'); return; }
    app.finishResults(to);
  }, { cls: 'rs-bt' + cls, ico });
  const contBtn = leave('Continuar', undefined, ' forte');
  const repBtn = params.canRestart !== false ? btn('Correr de novo', () => app.restart(), { cls: 'rs-bt' }) : null;

  const stats = h('dl.kv.rs-kv',
    res.time > 0 && mode !== 'arrancada' ? [h('dt', solo && !win ? 'Tempo na pista' : 'Tempo total'), h('dd', fmtTime(res.time))] : null,
    res.bestLap > 0 && (laps > 1 || mode === 'arrancada') ? [h('dt', mode === 'arrancada' ? 'Melhor puxada' : 'Melhor volta'), h('dd', fmtTime(res.bestLap))] : null,
    res.legs ? [h('dt', 'Pernas'), h('dd', `${res.legs.wins} × ${res.legs.losses}`)] : null,
    res.topSpeed ? [h('dt', 'Velocidade máx.'), h('dd', Math.round(res.topSpeed) + ' km/h')] : null,
    res.dist > 50 && !res.dnf ? [h('dt', 'Distância'), h('dd', fmtKm(res.dist))] : null,
    res.damage > .005 ? [h('dt', 'Dano no carro'), h('dd', pct(res.damage))] : null,
    res.bestChain > 0 ? [h('dt', 'Melhor sequência'), h('dd', fmtInt(res.bestChain) + ' pts')] : null,
    mode === 'fuga' && ev.goal?.type !== 'recompensa' && res.pursuit?.bounty ? [h('dt', 'Recompensa pela sua cabeça'), h('dd', money(res.pursuit.bounty))] : null,
    !solo && mode === 'drift' && res.score ? [h('dt', 'Pontuação'), h('dd', fmtInt(res.score) + ' pts')] : null,
    !solo && res.radarSum ? [h('dt', 'Soma dos radares'), h('dd', Math.round(res.radarSum) + ' km/h')] : null,
    fine ? [h('dt', 'Multa'), h('dd', money(-fine))] : null,
  );

  const el = h('div.tl.rs-tl' + (win ? '.rs-win' : '.rs-lose'),
    h('div.rs-cab',
      h('div', h('span.tt-k', `${ev.name || 'Prova'} · ${MODE_NAMES[res.mode || ev.mode] || ''}`),
        h('h1.tt-h', busted ? 'Preso' : win ? 'Vitória' : res.dnf ? 'Tempo esgotado' : 'Derrota'), ticksRule(28)),
      h('div.rs-placar' + (solo ? '.rs-solo' : ''), posText ? h('b.rs-pos', posText) : null, posSub ? h('span.rs-tot', posSub) : null, win && res.medal ? medal(res.medal, true) : null)),
    h('div.rs-corpo',
      h('section.pn.rs-esq',
        h('div.rs-ganhos',
          h('div.rs-g', h('small', 'Prêmio'), cashVal),
          h('div.rs-g', h('small', 'Reputação'), repVal),
          gain.levelUp ? h('div.rs-g.rs-up', h('small', 'Subiu de nível'), h('b.rs-num', `${gain.levelUp.level}${gain.levelUp.name ? ' · ' + gain.levelUp.name : ''}`)) : null),
        stats,
        gain.record ? h('p.rs-rec', 'Novo recorde pessoal nesta prova.') : null,
        unlocks,
        prizeBox.childNodes.length ? prizeBox : null),
      goals || (standings ? h('section.pn.rs-dir', h('span.tt-k', 'Classificação'), standings) : null)),
    h('div.rs-acoes', { data: { grupo: '' } }, leave('Garagem', 'central', '', 'garagem'), leave('Cidade', 'livre', '', 'livre'), repBtn, contBtn));

  return {
    el, title: 'Resultado', backdrop: 'sessao',
    first: () => (!prizeChosen ? prizeBox.querySelector('[data-f]') : contBtn),
    hints: [{ a: 'accept', t: 'Escolher' }],
    back: () => { if (prizeChosen) app.finishResults(); return true; },
    update(dt) {
      if (animT >= 1) return;
      animT = Math.min(1, animT + dt / 1.1);
      const e = 1 - Math.pow(1 - animT, 3);
      cashVal.textContent = money(Math.round(cashTarget * e));
      repVal.textContent = '+' + fmtInt(Math.round(repTarget * e));
    },
  };
}
