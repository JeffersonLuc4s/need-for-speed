// Pausa, opções, controles e estatísticas.
import { h, btn, optRow, sliderRow, yesNo, tabs, heading, clear, fmtHours, fmtInt, money, pct, tach, fmtKm } from '../widgets.js';
import { ACTION_LABELS, keyName, padName } from '../../core/input.js';
import { MODE_NAMES, ENV_NAMES, statsOf, cashOf, repOf, progressOf, levelOf, routeName } from './dados.js';

// ---------- pausa ----------
export function pausa(ctx, params) {
  const { app, ui } = ctx, ev = params.event || app.event || {}, livre = ev.mode === 'livre';
  const leave = (label, to, ico) => btn(label, async () => {
    if (livre || await ui.confirm({ title: 'Abandonar a prova?', text: 'A prova atual é perdida, sem prêmio. O resto está salvo.', ok: 'Abandonar', danger: true })) app.quitEvent(to);
  }, { cls: 'mn-i', ico });
  const items = [
    btn('Continuar', () => app.resume(), { cls: 'mn-i' }),
    !livre ? btn('Recomeçar a prova', async () => { if (await ui.confirm({ title: 'Recomeçar do zero?', text: 'A tentativa atual não conta.', ok: 'Recomeçar' })) { app.resume(); app.restart(); } }, { cls: 'mn-i' }) : null,
    livre ? btn('Mapa da cidade', () => ui.show('mapa', { session: app.session, live: true }), { cls: 'mn-i' }) : null,
    leave('Voltar para a garagem', 'central', 'garagem'),
    !livre ? leave('Rodar pela cidade', 'livre', 'livre') : null,
    !livre ? leave('Lista de corridas', 'eventos', 'trofeu') : null,
    btn('Menu principal', async () => { if (await ui.confirm({ title: 'Sair para o menu principal?', text: livre ? 'O jogo está salvo.' : 'A prova atual é perdida. O resto está salvo.', ok: 'Sair', danger: !livre })) app.goTitle(); }, { cls: 'mn-i' }),
    h('div.mn-linha', { data: { grupo: '' } }, btn('Opções', () => ui.show('opcoes'), { cls: 'pq' }), btn('Controles', () => ui.show('controles'), { cls: 'pq' })),
  ];
  const info = h('aside.pn.pa-info',
    h('span.tt-k', livre ? 'Passeio' : MODE_NAMES[ev.mode] || 'Prova'), h('h2.pa-ev', livre ? 'Porto Rubro' : ev.name || ''),
    !livre && routeName(ev) ? h('p.pa-rota', routeName(ev)) : null,
    h('dl.kv', ev.laps > 1 ? [h('dt', 'Voltas'), h('dd', String(ev.laps))] : null, ev.env ? [h('dt', 'Clima'), h('dd', ENV_NAMES[app.session?.env || ev.env] || '')] : null,
      ev.rewards?.cash ? [h('dt', 'Prêmio'), h('dd', money(ev.rewards.cash))] : null),
    ev.brief ? h('p.pa-brief', ev.brief) : null);
  const el = h('div.tl.pa', h('div.pa-col', heading('Pausa', 'Parado'), h('nav.menu.rolo', items)), info);
  return { el, title: 'Pausa', backdrop: 'sessao', hints: [{ a: 'accept', t: 'Escolher' }, { a: 'back', t: 'Continuar' }], back: () => { app.resume(); return true; } };
}

// ---------- opções ----------
const QUALITY = [{ v: 'baixa', t: 'Baixa' }, { v: 'media', t: 'Média' }, { v: 'alta', t: 'Alta' }, { v: 'ultra', t: 'Ultra' }];
const DIFFS = [{ v: 'facil', t: 'Fácil' }, { v: 'normal', t: 'Normal' }, { v: 'dificil', t: 'Difícil' }];
const CAMS = [{ v: 'perto', t: 'Perto' }, { v: 'longe', t: 'Longe' }, { v: 'capo', t: 'Capô' }, { v: 'parachoque', t: 'Para-choque' }];
const DEFAULTS = { quality: 'alta', scale: 1, retro: false, motionBlur: true, fov: 70, shake: 1, volMaster: .9, volMusic: .7, volSfx: .9, volEngine: .9, difficulty: 'normal', autoGear: true, steerAssist: .3, abs: true, tc: true, vibration: true, hudScale: 1, minimapRotate: true, camera: 'perto', units: 'kmh' };
const TABS = ['Vídeo', 'Áudio', 'Jogo', 'Acessibilidade', 'Dados'];

export function opcoes(ctx, params) {
  const { app, ui } = ctx, S = app.settings; let tab = params.tab || 0;
  const get = k => S[k] ?? DEFAULTS[k], set = k => v => app.applySettings({ [k]: v });
  const num = (label, k, min, max, step, fmt) => sliderRow(label, min, max, step, () => +get(k), set(k), fmt);
  const flag = (label, k, list = yesNo) => typeof get(k) === 'number' ? num(label, k, 0, 1, .1) : optRow(label, list, () => !!get(k), set(k));
  const body = h('div.op-lista.rolo', { data: { grupo: '' } }), note = h('p.op-nota');
  const pages = [
    () => [optRow('Qualidade gráfica', QUALITY, () => get('quality'), set('quality'), { note: 'Baixa para celular e vídeo integrado; Ultra para placa parruda.' }),
      num('Resolução interna', 'scale', .5, 1, .05, v => Math.round(v * 100) + '%'), flag('Filtro de época (PS2)', 'retro'), num('Campo de visão', 'fov', 55, 90, 1, v => v + '°')],
    () => [num('Volume geral', 'volMaster', 0, 1, .05), num('Música', 'volMusic', 0, 1, .05), num('Efeitos', 'volSfx', 0, 1, .05), num('Motores', 'volEngine', 0, 1, .05),
      app.audio?.music?.next ? btn('Pular faixa', () => { app.audio.music.next(); ctx.later(paintNow, 60); }, { cls: 'op-bt', sub: nowPlaying() }) : null],
    () => [optRow('Dificuldade', DIFFS, () => get('difficulty'), set('difficulty'), { note: 'Vale para a próxima prova.' }), optRow('Câmbio', [{ v: true, t: 'Automático' }, { v: false, t: 'Manual' }], () => !!get('autoGear'), set('autoGear')),
      flag('Assistência de direção', 'steerAssist'), flag('ABS', 'abs'), flag('Controle de tração', 'tc'), optRow('Câmera padrão', CAMS, () => get('camera'), set('camera')),
      optRow('Minimapa', [{ v: true, t: 'Gira com o carro' }, { v: false, t: 'Norte para cima' }], () => !!get('minimapRotate'), set('minimapRotate'))],
    () => [num('Tremor de câmera', 'shake', 0, 1, .1), flag('Borrão de movimento', 'motionBlur'), num('Tamanho do painel', 'hudScale', .7, 1.3, .05, v => Math.round(v * 100) + '%'), flag('Vibração', 'vibration')],
    () => [btn('Remapear controles', () => ui.show('controles'), { cls: 'op-bt', sub: 'Teclado e controle' }),
      btn('Restaurar opções de fábrica', async () => { if (await ui.confirm({ title: 'Voltar tudo ao padrão?', text: 'Vídeo, som, jogo e acessibilidade. Jogos salvos e controles ficam como estão.', ok: 'Restaurar' })) { app.applySettings({ ...DEFAULTS }); render(); ui.toast('Opções restauradas.', 'ok'); } }, { cls: 'op-bt' }),
      app.state !== 'corrida' && app.state !== 'garagem' ? btn('Jogos salvos', () => ui.show('vagas', { modo: 'carregar' }), { cls: 'op-bt', sub: 'Exportar, importar e apagar' }) : null],
  ];
  const NOTES = ['Mudanças de vídeo valem na hora.', 'O som só liga depois do primeiro toque ou tecla.', 'Assistências ajudam quem está começando; o tempo de volta não é penalizado.', 'Tremor e borrão em zero deixam a imagem parada mesmo em alta velocidade.', 'Seus jogos salvos ficam neste navegador.'];
  const tb = tabs(TABS.map(t => ({ t })), tab, i => { tab = i; render(); });
  function nowPlaying() { const n = app.audio?.music?.now; return n?.title ? `Tocando: ${n.title}${n.artist ? ' — ' + n.artist : ''}` : 'Nada tocando'; }
  function paintNow() { const b = body.querySelector('.op-bt .bt-s'); if (b && tab === 1) b.textContent = nowPlaying(); }
  function render() { tb.set(tab); clear(body).append(...pages[tab]().filter(Boolean)); note.textContent = NOTES[tab]; ctx.focus(body.querySelector('[data-f]')); }
  const el = h('div.tl.op-tl', heading('Ajustes', 'Opções'), h('div.pn.op-pn', tb, body, note));
  render();
  return { el, title: 'Opções', backdrop: app.state === 'corrida' ? 'sessao' : 'nada', first: () => body.querySelector('[data-f]'), hints: [{ a: 'tabPrev', t: 'Aba' }, { a: 'tabNext', t: 'Aba' }, { a: 'left', t: 'Mudar' }, { a: 'back', t: 'Voltar' }],
    tab(d) { tab = (tab + d + TABS.length) % TABS.length; render(); return true; } };
}

// ---------- controles ----------
export function controles(ctx) {
  const { app, ui } = ctx, I = app.input; let waiting = null;
  const list = h('div.ct-lista.rolo', { data: { grupo: '' } });
  const label = (a, slot) => { const b = I.bindings[a]?.[slot]; return slot === 2 ? padName(b) : keyName(b); };
  const render = () => {
    const at = ui.focused ? [...list.querySelectorAll('[data-f]')].indexOf(ui.focused) : 0; clear(list);
    list.append(h('div.ct-cab', h('span', 'Ação'), h('span', 'Tecla'), h('span', 'Tecla 2'), h('span', 'Controle')));
    for (const a in ACTION_LABELS) {
      if (!I.bindings[a]) continue;
      const cells = [0, 1, 2].map(slot => {
        const c = h('button.ct-c' + (I.bindings[a][slot] == null ? '.ct-vazio' : ''), { attrs: { type: 'button', 'data-f': '' }, data: { a, slot } }, label(a, slot));
        c.addEventListener('click', () => capture(a, slot, c)); return c;
      });
      list.append(h('div.ct-l', h('span.ct-n', ACTION_LABELS[a]), ...cells));
    }
    const all = list.querySelectorAll('[data-f]'); if (at >= 0 && all[at]) ctx.focus(all[at]);
  };
  async function capture(a, slot, cell) {
    if (waiting) { I.cancelRebind?.(); return; }
    waiting = cell; cell.classList.add('ct-espera'); cell.textContent = slot === 2 ? 'Aperte um botão…' : 'Aperte uma tecla…'; ctx.hints();
    const code = await I.rebind(a, slot); waiting = null; if (!ctx.alive) return;
    if (code != null) ui.play('ui_ok'); render(); ctx.hints();
  }
  render();
  const el = h('div.tl.ct-tl', heading('Ajustes', 'Controles'), h('div.pn.ct-pn', list, h('p.op-nota', 'Menus usam setas, Enter e Esc (ou direcional, A e B) e não mudam. Esc cancela a captura.')));
  return {
    el, title: 'Controles', backdrop: app.state === 'corrida' ? 'sessao' : 'nada', first: () => list.querySelector('[data-f]'),
    hints: () => waiting ? [{ a: 'back', t: 'Cancelar' }] : [{ a: 'accept', t: 'Trocar' }, { a: 'alt1', t: 'Limpar' }, { a: 'alt2', t: 'Padrão' }, { a: 'back', t: 'Voltar' }],
    back: () => { if (waiting) { I.cancelRebind?.(); return true; } return false; },
    alt(n) {
      const f = ui.focused;
      if (n === 1 && f?.dataset.a) { if (f.dataset.a === 'pause' && f.dataset.slot === '0') { ui.play('ui_error'); ui.toast('A pausa precisa de uma tecla.', 'erro'); return; } I.clearBinding(f.dataset.a, +f.dataset.slot); ui.play('ui_back'); render(); }
      if (n === 2) ui.confirm({ title: 'Voltar os controles ao padrão?', text: 'Todas as teclas e botões voltam ao original.', ok: 'Restaurar' }).then(y => { if (y && ctx.alive) { I.resetBindings(); render(); ui.toast('Controles restaurados.', 'ok'); } });
    },
    dispose() { if (waiting) I.cancelRebind?.(); },
  };
}

// ---------- estatísticas ----------
const STAT_LABELS = {
  playTime: ['Tempo de jogo', fmtHours], races: ['Provas disputadas'], wins: ['Vitórias'], podiums: ['Pódios'], distance: ['Distância rodada', v => fmtKm(v)], topSpeed: ['Maior velocidade', v => Math.round(v) + ' km/h'],
  bestDrift: ['Melhor drift', v => fmtInt(v) + ' pts'], driftPoints: ['Pontos de drift'], overtakes: ['Ultrapassagens'], crashes: ['Batidas'], nitroTime: ['Tempo de nitro', fmtHours],
  pursuits: ['Perseguições'], escapes: ['Fugas'], busted: ['Vezes que foi pego'], bounty: ['Maior recompensa', money], bountyTotal: ['Recompensa somada', money], disabled: ['Viaturas tiradas de jogo'], roadblocks: ['Bloqueios furados'],
  cashEarned: ['Dinheiro ganho', money], cashSpent: ['Dinheiro gasto', money], carsBought: ['Carros comprados'], partsBought: ['Peças compradas'], freeRides: ['Passeios pela cidade'],
};
export function estatisticas(ctx) {
  const { app } = ctx, st = statsOf(app), prog = progressOf(app), lv = levelOf(app);
  const tiles = [];
  for (const k in STAT_LABELS) if (st[k] != null) { const [l, f] = STAT_LABELS[k]; tiles.push(h('div.es-t', h('b', f ? f(st[k]) : fmtInt(st[k])), h('span', l))); }
  for (const k in st) if (!STAT_LABELS[k] && typeof st[k] === 'number') tiles.push(h('div.es-t', h('b', fmtInt(st[k])), h('span', k.replace(/([A-Z])/g, ' $1').toLowerCase())));
  const t = tach({ size: 170, red: .9, label: 'da carreira', value: pct(prog) }); t.set(prog);
  const side = h('aside.pn.es-lado', t, h('dl.kv', h('dt', 'Caixa'), h('dd', money(cashOf(app))), h('dt', 'Reputação'), h('dd', fmtInt(repOf(app))), lv ? [h('dt', 'Nível'), h('dd', `${lv.level}${lv.name ? ' · ' + lv.name : ''}`)] : null));
  const grid = h('div.es-grade.rolo', { attrs: { 'data-f': '', tabindex: '-1' } }, tiles.length ? tiles : h('p.vazio', 'Nada para contar ainda. Vá para a rua.'));
  const el = h('div.tl.es-tl', heading(app.profile?.name || 'Piloto', 'Estatísticas'), h('div.es-corpo', side, grid));
  return { el, title: 'Estatísticas', backdrop: 'nada', hints: [{ a: 'back', t: 'Voltar' }], nav(d) { if (d === 'up' || d === 'down') grid.scrollTop += d === 'down' ? 80 : -80; return true; } };
}
