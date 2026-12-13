// Telas de entrada: abertura, título, vagas de jogo salvo, carregamento e créditos.
import { h, btn, tach, heading, pct, fmtHours, money } from '../widgets.js';
import { logoSVG, animateLogo } from '../logo.js';
import { slotInfo, lastSlot, setLastSlot, SLOTS, exportSlot, importSlot, carName } from './dados.js';

/** Logo do jogo. Com `ctx`, o ponteiro sobe até o corte de giro e fica batendo no limitador enquanto a tela existir. */
export const wordmark = (big = false, ctx = null) => {
  const el = h('div.marca' + (big ? '.marca-g' : '')); el.innerHTML = logoSVG({ variant: big ? 'completo' : 'curto' }); if (ctx) ctx.sub(animateLogo(el)); return el;
};

// ---------- abertura ----------
export function abertura(ctx) {
  const { app, ui } = ctx; let gone = false;
  const go = () => {
    if (gone) return; gone = true;
    app.input?.releaseAll?.();
    try { app.audio?.unlock?.(); app.audio?.music?.play?.('menu'); } catch { /* sem áudio: segue mudo */ }
    ui.play('ui_ok'); ui.show('titulo');
  };
  const el = h('div.tl.ab',
    wordmark(true, ctx),
    h('p.ab-aviso', 'Corrida de rua é ficção. Na cidade de verdade: limite de velocidade, cinto e cabeça no lugar.'),
    h('p.ab-tecla', { attrs: { 'data-f': '', role: 'button', tabindex: '0' }, on: { click: go } }, 'Pressione qualquer tecla'),
    h('p.ab-nota', 'Fones recomendados · O som liga quando você aperta'),
  );
  ctx.on(window, 'keydown', e => { if (!e.repeat) go(); });
  ctx.on(el, 'pointerdown', go);
  return {
    el, backdrop: 'demo', title: 'Abertura', hints: [],
    accept: () => { go(); return true; }, back: () => true,
    update() { const pads = navigator.getGamepads?.(); if (pads) for (const p of pads) if (p?.buttons?.some(b => b.pressed)) { go(); break; } },
  };
}

// ---------- título ----------
export function titulo(ctx) {
  const { app, ui } = ctx, last = lastSlot(), info = last != null ? slotInfo(app, last) : null;
  const any = SLOTS.some(i => slotInfo(app, i));
  const items = [
    info ? btn('Continuar', () => { if (app.loadGame(last) !== false) setLastSlot(last); }, { cls: 'mn-i', sub: `${info.name} · ${info.chapterName || 'Capítulo ' + info.chapter} · ${pct(info.progress)}` }) : null,
    btn('Novo jogo', () => ui.show('vagas', { modo: 'novo' }), { cls: 'mn-i' }),
    btn('Carregar', () => ui.show('vagas', { modo: 'carregar' }), { cls: 'mn-i', locked: !any, data: { why: 'Nenhum jogo salvo ainda.' } }),
    btn('Opções', () => ui.show('opcoes'), { cls: 'mn-i' }),
    btn('Créditos', () => ui.show('creditos'), { cls: 'mn-i' }),
  ];
  const el = h('div.tl.ti', h('div.ti-col', wordmark(true, ctx), h('nav.menu', items)), h('p.ti-rodape', 'Porto Rubro, 2005. Doze nomes na lista. O seu ainda não está nela.'));
  return { el, backdrop: 'demo', title: 'Título', hints: [{ a: 'accept', t: 'Escolher' }], back: () => true };
}

// ---------- vagas ----------
export function vagas(ctx, params) {
  const { app, ui } = ctx, novo = params.modo === 'novo';
  const grid = h('div.vg-grade');
  const start = async (i, info) => {
    if (novo) {
      if (info && !await ui.confirm({ title: `Sobrescrever a vaga ${i + 1}?`, text: `O jogo de ${info.name} (${pct(info.progress)}) vai ser apagado de vez.`, ok: 'Sobrescrever', danger: true })) return;
      const name = await ui.prompt({ title: 'Como a rua vai te chamar?', text: 'Seu apelido aparece nas listas e nos rádios da polícia.', value: '', max: 14, placeholder: 'Apelido', ok: 'Ligar o motor' });
      if (name == null) return; setLastSlot(i); app.newGame(i, name || 'Piloto');
    } else if (info) { if (app.loadGame(i) !== false) setLastSlot(i); }
    else ui.play('ui_error');
  };
  const doExport = async i => {
    const text = exportSlot(app, i); if (!text) { ui.toast('Não deu para exportar esta vaga.', 'erro'); return; }
    try { await navigator.clipboard?.writeText(text); ui.toast('Texto copiado. Guarde num lugar seguro.', 'ok'); } catch { /* sem área de transferência: o texto fica na janela */ }
    await ui.prompt({ title: `Vaga ${i + 1} em texto`, text: 'Copie este texto para levar o jogo para outro navegador.', value: text, multiline: true, readonly: true, max: 200000, ok: 'Fechar' });
  };
  const doImport = async (i, info) => {
    if (info && !await ui.confirm({ title: `Importar por cima da vaga ${i + 1}?`, text: `O jogo de ${info.name} vai ser substituído.`, ok: 'Substituir', danger: true })) return;
    const text = await ui.prompt({ title: `Importar para a vaga ${i + 1}`, text: 'Cole o texto exportado de um jogo salvo.', multiline: true, max: 200000, ok: 'Importar' });
    if (!text) return; const r = importSlot(app, i, text);
    if (r.ok) { ui.toast('Jogo importado.', 'ok'); ui.refresh(); } else { ui.play('ui_error'); ui.toast(r.reason || 'Texto inválido.', 'erro'); }
  };
  const doDelete = async (i, info) => {
    if (!await ui.confirm({ title: `Apagar a vaga ${i + 1}?`, text: `${info.name}, ${pct(info.progress)} da carreira. Não tem volta.`, ok: 'Apagar', danger: true })) return;
    app.deleteGame(i); if (lastSlot() === i) setLastSlot(''); ui.toast('Vaga apagada.', 'info'); ui.refresh();
  };
  for (const i of SLOTS) {
    const info = slotInfo(app, i);
    const main = h('button.vg' + (info ? '' : '.vg-vazia'), { attrs: { type: 'button', 'data-f': '', 'aria-disabled': !novo && !info ? 'true' : null }, data: { why: 'Vaga vazia.' } },
      h('span.vg-n', String(i + 1).padStart(2, '0')),
      info ? [
        h('b.vg-nome', info.name),
        h('span.vg-cap', info.chapterName || `Capítulo ${info.chapter}`),
        h('span.vg-pr', h('i', { style: { width: pct(info.progress) } })),
        h('dl.vg-kv', h('dt', 'Carreira'), h('dd', pct(info.progress)), h('dt', 'Tempo'), h('dd', fmtHours(info.playTime)), h('dt', 'Carro'), h('dd', carName(info.carId)), h('dt', 'Caixa'), h('dd', money(info.cash || 0))),
      ] : [h('b.vg-nome', 'Vaga livre'), h('span.vg-cap', novo ? 'Começar uma carreira aqui' : 'Nada salvo')],
      h('span.vg-acao', novo ? (info ? 'Sobrescrever' : 'Começar aqui') : info ? 'Carregar' : ''),
    );
    main.addEventListener('click', () => start(i, info));
    const tools = h('div.vg-ferr', { data: { grupo: '' } },
      info ? btn('Exportar', () => doExport(i), { cls: 'pq' }) : null,
      btn('Importar', () => doImport(i, info), { cls: 'pq' }),
      info ? btn('Apagar', () => doDelete(i, info), { cls: 'pq perigo' }) : null);
    grid.append(h('div.vg-col', main, tools));
  }
  const el = h('div.tl.vg-tl', heading(novo ? 'Novo jogo' : 'Carregar', novo ? 'Escolha uma vaga' : 'Jogos salvos'), grid,
    h('p.nota', 'O jogo salva sozinho depois de cada corrida e compra. Exportar gera um texto para levar o progresso para outro navegador.'));
  return { el, title: 'Vagas', backdrop: 'demo', hints: [{ a: 'accept', t: novo ? 'Escolher vaga' : 'Carregar' }, { a: 'back', t: 'Voltar' }] };
}

// ---------- carregando ----------
const TIPS = [
  'Freie em linha reta e solte o freio ao apontar para a curva. O carro vira melhor com peso na frente.',
  'Nitro rende mais em marcha alta e em reta longa. Na saída de curva lenta ele só faz o pneu patinar.',
  'Na chuva o asfalto vira sabão nas faixas pintadas e nas tampas de bueiro. Pise fundo só com a roda reta.',
  'Na arrancada, troque quando o ponteiro entrar na faixa verde. No corte de giro você perde tempo.',
  'A polícia segue o barulho: quanto mais estrago você deixa para trás, mais viaturas aparecem.',
  'Beco e estacionamento quebram a linha de visão das viaturas. Sumir é melhor que correr.',
  'No drift, emende as curvas sem endireitar o carro: o multiplicador só sobe enquanto você estiver de lado.',
  'Peças de suspensão e pneus valem mais que motor nos circuitos do Centro. Na Orla é o contrário.',
  'Bater em parede em alta velocidade custa mais tempo do que tirar o pé meio segundo antes.',
  'Radar mede na passagem: chegue na reta já embalado e não freie para mirar.',
  'Câmbio manual troca mais cedo e mais rápido que o automático. Ligue nas opções quando pegar o jeito.',
  'Cada rival da Dúzia Rubra tem um bairro. Correr lá antes do desafio ensina o caminho.',
];
export function carregando(ctx, params) {
  const ev = params.event, t = tach({ size: 220, red: .86, label: 'Carregando', value: '0%' }), label = h('p.cg-l', 'Ligando a ignição'), tip = h('p.cg-dica');
  let k = Math.floor(Math.random() * TIPS.length), shown = 0, target = 0, tipT = 0;
  const nextTip = () => { tip.textContent = TIPS[k++ % TIPS.length]; };
  nextTip();
  const el = h('div.tl.cg',
    h('div.cg-top', ev?.name ? [h('span.tt-k', 'A seguir'), h('h1.tt-h', ev.name)] : wordmark(false)),
    h('div.cg-meio', t, label),
    h('div.cg-pe', h('span.tt-k', 'Dica de direção'), tip));
  return {
    el, title: 'Carregando', backdrop: 'nada', hints: [],
    back: () => true, accept: () => true,
    setProgress(p, l) { target = Math.max(target, Math.max(0, Math.min(1, +p || 0))); if (l) label.textContent = l; if (!ctx.ui.hidden && document.hidden) shown = target; },
    update(dt) {
      shown += (target - shown) * Math.min(1, dt * 10); if (target - shown < .002) shown = target;
      t.set(shown, pct(shown)); tipT += dt; if (tipT > 5.5) { tipT = 0; nextTip(); }
    },
  };
}

// ---------- créditos ----------
const CREDITS = [
  ['Corte de Giro', ['Um jogo de corrida de rua feito inteiro em código: cidade, carros, texturas, sons e trilha nascem no seu navegador, sem um arquivo de mídia sequer.']],
  ['Cidade', ['Porto Rubro, malha viária, relevo e pistas', 'Prédios, porto, orla, néon e outdoors']],
  ['Garagem', ['Dezesseis carros fictícios e suas peças', 'Pintura, vinis, rodas e oficina']],
  ['Pista', ['Física de pneu, câmbio, turbo e nitro', 'Pilotos rivais, trânsito e polícia de Porto Rubro']],
  ['Ruído', ['Motores sintetizados cilindro a cilindro', 'Trilha original gerada em tempo real']],
  ['Tela', ['Renderização WebGL 2, chuva, reflexos e pós-processamento', 'Interface, painel e mapa']],
  ['Aviso', ['Marcas, carros, pessoas, músicas e lugares são fictícios. Qualquer semelhança é coincidência ou saudade.']],
  ['Obrigado', ['A quem passou madrugadas nas locadoras e nas lan houses em 2005.']],
];
export function creditos(ctx) {
  const roll = h('div.cr-rolo.rolo', h('div.cr-in', wordmark(true), CREDITS.map(([t, lines]) => h('section.cr-b', h('h2', t), lines.map(l => h('p', l))))));
  let y = 0, hold = 1.2;
  const el = h('div.tl.cr', roll);
  ctx.on(roll, 'wheel', () => { hold = 3; }, { passive: true });
  ctx.on(roll, 'pointerdown', () => { hold = 3; });
  return {
    el, title: 'Créditos', hints: [{ a: 'back', t: 'Voltar' }],
    nav(d) { if (d === 'up' || d === 'down') { roll.scrollTop += d === 'down' ? 60 : -60; y = roll.scrollTop; hold = 2; } return true; },
    update(dt) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (hold > 0) { hold -= dt; y = roll.scrollTop; return; }
      y += dt * 34; roll.scrollTop = y; if (roll.scrollTop + roll.clientHeight >= roll.scrollHeight - 1) hold = 4;
    },
  };
}
