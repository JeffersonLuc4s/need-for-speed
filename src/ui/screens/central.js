// Central da carreira, A Dúzia Rubra e cenas de história.
import { h, btn, heading, money, fmtInt, pct, portrait, tach, put, ticksRule } from '../widgets.js';
import { DISTRICTS } from '../../world/mapdata.js';
import { cashOf, repOf, levelOf, currentChapter, requirementsOf, rivalsOf, progressOf, carName, carOf, castOf, chaptersOf } from './dados.js';

/** Faixa de status no topo: caixa, reputação e nível. */
export function statusBar(app) {
  const lv = levelOf(app);
  return h('div.sb', { attrs: { 'aria-label': 'Situação' } },
    h('span.sb-i.sb-cash', h('small', 'Caixa'), h('b', money(cashOf(app)))),
    h('span.sb-i', h('small', 'Reputação'), h('b', fmtInt(repOf(app)))),
    lv ? h('span.sb-i', h('small', 'Nível'), h('b', String(lv.level)), lv.name ? h('em', lv.name) : null) : null);
}
const rankTxt = r => 'Nº ' + String(r ?? '?').padStart(2, '0');

// ---------- central ----------
export function central(ctx) {
  const { app, ui } = ctx, ch = currentChapter(app), rivals = rivalsOf(app), rival = rivals.find(r => r.chapter === ch?.n) || null;
  const req = ch ? requirementsOf(app, ch.n) : { ok: false, items: [] }, canBoss = ch && (app.career?.canChallengeBoss?.(ch.n) ?? req.ok), car = carOf(app);
  const allDone = chaptersOf(app).length > 0 && chaptersOf(app).every(c => c.done);
  const go = (s, p) => () => ui.show(s, p);
  const ronda = () => ui.confirm({ title: 'Começar uma Nova Ronda?', text: 'A lista recomeça do capítulo 1 com rivais mais fortes. Carros, dinheiro e reputação ficam com você.', ok: 'Começar' }).then(y => {
    if (!y || !ctx.alive) return; const r = app.career.startRonda(); if (!r?.ok) { ui.toast(r?.reason || 'Ainda não dá.', 'erro'); return; }
    ui.play('ui_buy'); app.goGarage('central');
  });
  const menu = h('nav.menu.menu-m.rolo',
    app.career?.canStartRonda ? btn('Nova Ronda', ronda, { cls: 'mn-i forte', ico: 'trofeu', sub: 'A lista de novo, com rivais mais fortes' }) : null,
    btn('Corridas', go('eventos', { chapter: ch?.n }), { cls: 'mn-i', ico: 'trofeu', sub: ch ? `${ch.wins ?? 0} de ${ch.total ?? 0} vencidas neste capítulo` : '' }),
    btn('Rodar pela cidade', () => app.freeroam(), { cls: 'mn-i', ico: 'livre', sub: 'Polícia, radares e atalhos' }),
    btn('Garagem', go('garagem'), { cls: 'mn-i', ico: 'garagem', sub: car ? carName(car.carId) : '' }),
    btn('Concessionária', go('loja'), { cls: 'mn-i', ico: 'loja' }),
    btn('Oficina de preparação', go('preparacao'), { cls: 'mn-i', ico: 'motor' }),
    btn('Visual', go('visual'), { cls: 'mn-i', ico: 'pintura' }),
    h('div.mn-linha', { data: { grupo: '' } },
      btn('Mapa', go('mapa'), { cls: 'pq' }), btn('Lista', go('lista'), { cls: 'pq' }), btn('Números', go('estatisticas'), { cls: 'pq' }), btn('Opções', go('opcoes'), { cls: 'pq' })));
  const head = h('header.ce-cap', h('span.tt-k', ch ? (ch.n === 0 ? 'Prólogo' : `Capítulo ${ch.n}`) : 'Carreira'), h('h1.tt-h' + ((ch?.name || '').length > 11 ? '.tt-l' : ''), ch?.name || 'Porto Rubro'), ch?.subtitle ? h('p.ce-sub', ch.subtitle) : null, ticksRule(28));
  const t = tach({ size: 92, red: .9, label: 'carreira', value: pct(progressOf(app)) }); t.set(progressOf(app));
  const rcard = rival ? h('section.pn.ce-rival',
    h('div.ce-ret', portrait(rival.id, rival.color), h('span.ce-rank', rankTxt(rival.rank))),
    h('div.ce-rinfo', h('span.tt-k', allDone ? 'Lista limpa' : 'Rival da vez'), h('b.ce-rnome', rival.nick || rival.name), rival.nick ? h('span.ce-rreal', rival.name) : null,
      rival.carId ? h('span.ce-rcar', carName(rival.carId)) : null)) : null;
  const reqs = h('section.pn.ce-req', h('span.tt-k', allDone ? 'Fim da lista' : canBoss ? 'Desafio liberado' : 'Para desafiar'),
    req.items.length && !allDone ? h('ul.rq', req.items.map(it => h('li.rq-i' + (it.ok ? '.ok' : ''), h('span.rq-l', it.label), h('span.rq-v', it.target > 1 ? `${fmtInt(Math.min(it.value, it.target))}/${fmtInt(it.target)}` : it.ok ? 'Feito' : 'Falta'),
      h('span.rq-b', h('i', { style: { width: pct(it.target ? it.value / it.target : it.ok ? 1 : 0) } }))))) : h('p.vazio', allDone ? 'Você limpou a lista. A cidade é sua.' : 'Nada pendente.'),
    canBoss && rival && !allDone ? btn(`Desafiar ${rival.nick || rival.name}`, go('eventos', { chapter: ch.n, boss: true }), { cls: 'forte ce-des' }) : null);
  const right = h('div.ce-dir', h('div.ce-topo', statusBar(app), t), rcard, reqs);
  const el = h('div.tl.ce', h('div.ce-esq', head, menu), right);
  return {
    el, title: 'Central', backdrop: 'showroom', frame: [.5, .58],
    hints: [{ a: 'accept', t: 'Escolher' }, { a: 'back', t: 'Menu principal' }],
    back: () => { ui.confirm({ title: 'Voltar ao menu principal?', text: 'O jogo está salvo.', ok: 'Menu principal' }).then(y => { if (y && ctx.alive) app.goTitle(); }); return true; },
  };
}

// ---------- A Dúzia Rubra ----------
export function lista(ctx) {
  const { app } = ctx, rivals = rivalsOf(app), col = h('div.li-lista.rolo', { data: { grupo: '' } }), dossier = h('section.pn.li-dos');
  const show = r => {
    const hid = r.status === 'bloqueado';
    put(dossier,
      h('div.li-ret', portrait(r.id, r.color, { hidden: hid }), h('span.li-rank', rankTxt(r.rank))),
      h('div.li-txt', h('span.tt-k', r.status === 'derrotado' ? 'Fora da lista · derrotado' : hid ? 'Ainda longe do seu alcance' : 'Na mira'),
        h('h2.li-nick', r.nick || r.name), r.nick ? h('p.li-nome', r.name + (r.role ? ' · ' + r.role : '')) : r.role ? h('p.li-nome', r.role) : null,
        h('dl.kv', r.carId ? [h('dt', 'Carro'), h('dd', carName(r.carId))] : null, r.district ? [h('dt', 'Território'), h('dd', DISTRICTS.find(d => d.id === r.district)?.name || r.district)] : null, r.chapter != null ? [h('dt', 'Capítulo'), h('dd', String(r.chapter))] : null),
        h('p.li-bio', hid ? 'Ninguém fala o nome dele alto. Suba na lista e ele aparece.' : r.bio || 'Sem ficha. Só boato.'),
        r.quote && !hid ? h('blockquote.li-q', '“' + r.quote + '”') : null));
  };
  for (const r of rivals) {
    const b = h('button.li-i.li-' + r.status, { attrs: { type: 'button', 'data-f': '' } }, h('span.li-n', String(r.rank ?? '').padStart(2, '0')), h('span.li-t', h('b', r.nick || r.name), h('small', r.status === 'derrotado' ? 'Derrotado' : r.status === 'atual' ? 'Rival da vez' : 'Trancado')));
    b.addEventListener('foco', () => show(r)); col.append(b);
  }
  if (!rivals.length) col.append(h('p.vazio', 'A lista ainda não chegou na rua.'));
  const cur = [...col.children].find((b, i) => rivals[i]?.status === 'atual') || col.firstChild;
  const el = h('div.tl.li', h('div.li-esq', heading('A lista', 'A Dúzia Rubra'), col), dossier);
  return { el, title: 'A Dúzia Rubra', backdrop: app.state === 'garagem' ? 'nada' : undefined, first: cur?.matches?.('[data-f]') ? cur : null, hints: [{ a: 'back', t: 'Voltar' }] };
}

// ---------- história ----------
const CPS = 52; // caracteres por segundo
export function historia(ctx, params) {
  const { app, ui } = ctx, sc = params.scene || { lines: [] }, lines = sc.lines || [], kind = sc.kind || 'cena';
  let i = -1, typed = 0, full = '', done = false;
  const end = () => { if (done) return; done = true; params.onEnd ? params.onEnd() : ui.back(); };
  const topo = h('header.hi-topo', h('span.tt-k', sc.place || { sms: 'Mensagem', jornal: 'Banca de jornal', radio: 'Rádio da polícia' }[kind] || 'Porto Rubro'), sc.title ? h('h1.tt-h', sc.title) : null);
  let el, step;
  if (kind === 'jornal') {
    const lead = lines[0]?.text || '', rest = lines.slice(1);
    el = h('div.tl.hi.hi-jornal', h('article.jr', h('div.jr-cab', h('span', 'Diário do Porto'), h('span', 'Edição da madrugada'), h('span', 'R$ 2,50')), h('h1.jr-h', sc.title || ''), h('p.jr-lead', lead),
      h('div.jr-col', rest.map(l => h('p', (l.who && l.who !== 'jornal' ? castOf(app, l.who, sc.cast).name + ': ' : '') + l.text))), h('div.jr-foto', portrait(sc.id || 'jornal', '#98948a'))));
    step = () => end();
  } else if (kind === 'sms') {
    const feed = h('div.sm-feed.rolo');
    el = h('div.tl.hi.hi-sms', topo, h('div.sm-fone', h('div.sm-cab', h('b', castOf(app, lines[0]?.who, sc.cast).name || 'Número privado'), h('small', 'agora')), feed));
    step = () => {
      if (i >= lines.length - 1) return end(); i++; const l = lines[i], me = l.who === 'jogador' || l.who === 'voce';
      feed.append(h('p.sm-b' + (me ? '.sm-eu' : ''), l.text)); feed.scrollTop = feed.scrollHeight; ui.play('ui_move');
    };
  } else {
    const who = [...new Set(lines.map(l => l.who).filter(w => w && w !== 'narrador'))].slice(0, 3);
    const stage = h('div.hi-palco', who.map((w, k) => h('figure.hi-p', { data: { who: w, lado: k % 2 ? 'd' : 'e' } }, portrait(w, castOf(app, w, sc.cast).color))));
    const name = h('b.hi-nome'), text = h('p.hi-txt'), more = h('span.hi-mais', { attrs: { 'aria-hidden': 'true' } });
    const box = h('div.hi-caixa' + (kind === 'radio' ? '.hi-radio' : ''), name, text, more);
    el = h('div.tl.hi', topo, stage, box);
    step = () => {
      if (typed < full.length) { typed = full.length; text.textContent = full; return; }
      if (i >= lines.length - 1) return end(); i++; const l = lines[i], c = castOf(app, l.who, sc.cast);
      name.textContent = l.who === 'narrador' ? '' : c.name; name.style.color = c.color || ''; full = l.text || ''; typed = 0; text.textContent = '';
      for (const f of stage.children) f.classList.toggle('fala', f.dataset.who === l.who);
      box.dataset.mood = l.mood || '';
      const fig = [...stage.children].find(f => f.dataset.who === l.who); if (fig && l.mood && fig.dataset.mood !== l.mood) { fig.dataset.mood = l.mood; put(fig, portrait(l.who, c.color, { mood: l.mood })); }
    };
    const tick = dt => { if (typed < full.length) { typed = Math.min(full.length, typed + dt * CPS); text.textContent = full.slice(0, Math.floor(typed)); } more.hidden = typed < full.length; };
    ctx.tick = tick;
  }
  el.addEventListener('click', () => step());
  if (kind !== 'jornal') step();
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    el, title: 'História', backdrop: 'nada', hints: [{ a: 'accept', t: 'Avançar' }, { a: 'alt1', t: 'Pular cena', fn: end }],
    accept: () => { step(); return true; }, back: () => { end(); return true; },
    update(dt) { if (ctx.tick) ctx.tick(reduced ? 99 : dt); },
  };
}
