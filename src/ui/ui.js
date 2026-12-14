// Interface fora da corrida: pilha de telas, foco espacial, rodapé com dicas de botão, janelas de confirmação, avisos e carga.
// Navegação por app.input.pressed (teclado e controle), mouse e toque. Ver docs/notas/menus.md.
import { h, clear } from './widgets.js';
import { abertura, titulo, vagas, carregando, creditos } from './screens/inicio.js';
import { central, lista, historia } from './screens/central.js';
import { eventos, resultado } from './screens/eventos.js';
import { mapa } from './screens/mapa.js';
import { garagem, loja, preparacao } from './screens/oficina.js';
import { visual } from './screens/visual.js';
import { pausa, opcoes, controles, estatisticas } from './screens/sistema.js';

const SCREENS = { abertura, titulo, vagas, carregando, creditos, central, lista, historia, eventos, resultado, mapa, garagem, loja, preparacao, visual, pausa, opcoes, controles, estatisticas };
/** Telas que zeram o histórico ao abrir. */
const ROOTS = new Set(['abertura', 'titulo', 'central', 'carregando', 'pausa', 'resultado', 'historia']);
/** Telas de passagem: nunca voltam pelo histórico. */
const TRANSIENT = new Set(['abertura', 'carregando', 'historia']);
const DIRS = ['up', 'down', 'left', 'right'];
const OUT_MS = 170;

/** Contexto de uma tela aberta: ouvintes e temporizadores somem junto com ela. */
class ScreenCtx {
  constructor(ui) { this.ui = ui; this.app = ui.app; this._off = []; this.alive = true; }
  on(target, type, fn, opts) { target.addEventListener(type, fn, opts); this._off.push(() => target.removeEventListener(type, fn, opts)); }
  later(fn, ms) { const id = setTimeout(() => { if (this.alive) fn(); }, ms); this._off.push(() => clearTimeout(id)); }
  sub(off) { if (typeof off === 'function') this._off.push(off); }
  play(name) { this.ui.play(name); }
  focus(el, silent = true) { this.ui.focus(el, silent); }
  hints() { this.ui._paintHints(); }
  dispose() { this.alive = false; for (const f of this._off.splice(0)) f(); }
}

export class UI {
  constructor(root, app) {
    this.root = root; this.app = app; this.current = null; this.backdrop = 'nada'; this.cur = null; this.stack = []; this.modal = null; this.focused = null; this._dev = '';
    this.hidden = true;
    if (!root || typeof document === 'undefined') return;
    this.wrap = h('div.ui', { attrs: { hidden: true } });
    this.layer = h('div.ui-telas');
    this.foot = h('footer.ui-rodape');
    this.modalLayer = h('div.ui-janela', { attrs: { hidden: true } });
    this.wrap.append(h('div.ui-veu'), this.layer, this.foot, this.modalLayer);
    this.toasts = h('div.ui-avisos', { attrs: { 'aria-live': 'polite' } });
    root.append(this.wrap, this.toasts);
    // clique em item travado: erro e motivo, sem disparar a ação
    this.wrap.addEventListener('click', e => {
      const el = e.target.closest?.('[data-f]'); if (!el || !this.wrap.contains(el)) return;
      if (el.getAttribute('aria-disabled') === 'true') { e.stopPropagation(); e.preventDefault(); this.play('ui_error'); if (el.dataset.why) this.toast(el.dataset.why, 'erro'); this.focus(el, true); return; }
      if (el !== this.focused) this.focus(el, true);
      if (!el.dataset.mudo) this.play('ui_ok');
    }, true);
    this.wrap.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse') return; const el = e.target.closest?.('[data-f]');
      if (el && el !== this.focused && this._layerOf().contains(el)) this.focus(el, true, true);
    });
    this.wrap.addEventListener('contextmenu', e => e.preventDefault());
  }

  // ---------- telas ----------
  /** Abre uma tela. params.replace não empilha a atual. */
  show(name, params = {}) {
    const make = SCREENS[name]; if (!make) throw new Error('tela inexistente: ' + name);
    if (!this.wrap) { this.current = name; return; }
    if (ROOTS.has(name)) this.stack.length = 0;
    else if (this.cur && !params.replace && this.cur.name !== name && !TRANSIENT.has(this.cur.name)) this.stack.push({ name: this.cur.name, params: this.cur.params, at: this._focusIndex() });
    this._render(name, params, -1);
  }
  /** Volta à tela anterior; sem histórico (lista aberta depois da prova, loja aberta pela cidade), volta à tela-mãe. → false se não havia. */
  back() {
    const home = { garagem: 'central', demo: 'titulo' }[this.app.state];
    const prev = this.stack.pop() || (home && this.cur && !ROOTS.has(this.cur.name) ? { name: home, params: {}, at: -1 } : null); if (!prev) return false;
    this.play('ui_back'); this._render(prev.name, prev.params, prev.at); return true;
  }
  clearHistory() { this.stack.length = 0; }
  hide() {
    if (!this.wrap) return; this._close(); this._closeModal(null); this.stack.length = 0; this.current = null; this.hidden = true; this.wrap.hidden = true; this.backdrop = 'sessao';
  }
  _render(name, params, restoreAt) {
    this._closeModal(null); this._close();
    const ctx = new ScreenCtx(this); let scr;
    this.hidden = false; this.wrap.hidden = false; this.current = name;
    try { scr = SCREENS[name](ctx, params) || {}; } catch (e) { ctx.dispose(); throw e; }
    const el = h('section.tela.tela-' + name + '.entra', scr.el); el.setAttribute('aria-label', scr.title || name);
    this.cur = { name, params, scr, ctx, el };
    this.layer.append(el);
    this.backdrop = scr.backdrop || this._contextBackdrop(); this.wrap.dataset.fundo = this.backdrop;
    if (this.backdrop === 'showroom' && this.app.showroom) { const f = scr.frame || [.5, .5]; this.app.showroom.setFrame?.(f[0], f[1]); }
    requestAnimationFrame(() => el.classList.remove('entra'));
    const list = this._candidates(); let first = typeof scr.first === 'function' ? scr.first() : scr.first;
    if (restoreAt >= 0 && list[restoreAt]) first = list[restoreAt];
    this.focused = null; this.focus(first || list[0] || null, true);
    this._paintHints();
  }
  _close() {
    const c = this.cur; if (!c) return; this.cur = null;
    c.ctx.dispose(); try { c.scr.dispose?.(); } catch (e) { console.error(e); }
    const el = c.el; el.classList.add('sai'); el.setAttribute('inert', ''); setTimeout(() => el.remove(), OUT_MS);
  }
  _contextBackdrop() { const st = this.app.state; return st === 'corrida' ? 'sessao' : st === 'garagem' ? 'showroom' : 'demo'; }
  /** Pede à tela atual que se redesenhe (dados mudaram). */
  refresh() { if (this.cur) this._render(this.cur.name, this.cur.params, this._focusIndex()); }

  // ---------- foco ----------
  _layerOf() { return this.modal ? this.modal.box : this.cur ? this.cur.el : this.layer; }
  _candidates() {
    const out = []; for (const el of this._layerOf().querySelectorAll('[data-f]')) if (el.getClientRects().length && !el.closest('[hidden],[inert]')) out.push(el); return out;
  }
  _focusIndex() { return this.focused ? this._candidates().indexOf(this.focused) : -1; }
  focus(el, silent = false, noScroll = false) {
    if (this.focused === el) return;
    if (this.focused) this.focused.classList.remove('foco');
    this.focused = el || null; if (!el) return;
    el.classList.add('foco');
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.focus({ preventScroll: true }); else { if (document.activeElement && document.activeElement !== document.body && document.activeElement !== el && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) document.activeElement.blur(); }
    if (!noScroll) this._reveal(el);
    if (!silent) this.play('ui_move');
    el.dispatchEvent(new CustomEvent('foco', { bubbles: true }));
  }
  _reveal(el) {
    const box = el.closest('.rolo, .of-info, .ev-det, .rs-corpo > .pn'); if (!box) return;
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), pad = 8;
    if (r.top < b.top + pad) box.scrollTop -= b.top + pad - r.top; else if (r.bottom > b.bottom - pad) box.scrollTop += r.bottom - b.bottom + pad;
    if (r.left < b.left + pad) box.scrollLeft -= b.left + pad - r.left; else if (r.right > b.right - pad) box.scrollLeft += r.right - b.right + pad;
  }
  /** Vizinho mais próximo na direção, pelas caixas na tela. */
  _spatial(from, dir) {
    const list = this._candidates(); if (!list.length) return null; if (!from || !list.includes(from)) return list[0];
    const a = from.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2; let best = null, bs = Infinity;
    const scope = from.closest('[data-grupo]');
    for (const el of list) {
      if (el === from) continue; const b = el.getBoundingClientRect(); let main, side;
      if (dir === 'down') { main = b.top - a.bottom; side = Math.max(0, b.left - a.right, a.left - b.right); if (b.top + b.height / 2 <= ay + 1) continue; }
      else if (dir === 'up') { main = a.top - b.bottom; side = Math.max(0, b.left - a.right, a.left - b.right); if (b.top + b.height / 2 >= ay - 1) continue; }
      else if (dir === 'right') { main = b.left - a.right; side = Math.max(0, b.top - a.bottom, a.top - b.bottom); if (b.left + b.width / 2 <= ax + 1) continue; }
      else { main = a.left - b.right; side = Math.max(0, b.top - a.bottom, a.top - b.bottom); if (b.left + b.width / 2 >= ax - 1) continue; }
      if (main < -4 && side > 0) continue;
      const sc = Math.max(main, -20) + side * 3 + (scope && !scope.contains(el) ? 60 : 0);
      if (sc < bs) { bs = sc; best = el; }
    }
    return best;
  }

  // ---------- quadro ----------
  update(dt) {
    if (!this.cur || this.hidden) return;
    const I = this.app.input, scr = this.modal ? null : this.cur.scr;
    if (I && I.device !== this._dev) { this._dev = I.device; this.wrap.dataset.disp = I.device; this._paintHints(); }
    scr?.update?.(dt);
    if (!I || !this.cur) return;
    for (const d of DIRS) if (I.pressed(d)) { this._nav(d); break; }
    if (I.pressed('accept')) this._accept();
    else if (I.pressed('back')) this._back();
    else if (I.pressed('tabPrev')) this._tab(-1);
    else if (I.pressed('tabNext')) this._tab(1);
    else if (I.pressed('alt1')) this._alt(1);
    else if (I.pressed('alt2')) this._alt(2);
  }
  _nav(d) {
    const f = this.focused, scr = this.modal ? null : this.cur?.scr;
    if (f?.onNav && !(f.navEdge && f.navEdge(d)) && f.onNav(d)) return;
    if (f?.onLR && (d === 'left' || d === 'right')) { if (f.onLR(d === 'left' ? -1 : 1)) { this.play('ui_move'); f.dispatchEvent(new CustomEvent('mudou', { bubbles: true })); } return; }
    if (scr?.nav?.(d)) return;
    const n = this._spatial(f, d); if (n) this.focus(n);
  }
  _accept() {
    const f = this.focused, scr = this.modal ? null : this.cur?.scr;
    if (scr?.accept?.(f)) return;
    if (this.modal && f && (f.tagName === 'INPUT' || f.tagName === 'TEXTAREA')) { this.modal.ok?.(); return; }
    if (f) f.click();
  }
  _back() {
    if (this.modal) { this.play('ui_back'); this.modal.cancel(); return; }
    const scr = this.cur?.scr; if (scr?.back) { if (scr.back() !== false) return; }
    this.back();
  }
  _tab(d) { if (!this.modal && this.cur?.scr.tab?.(d)) this.play('ui_move'); }
  _alt(n) { if (this.modal) return; const scr = this.cur?.scr; const hint = this._hintList().find(x => x.a === 'alt' + n); if (hint?.fn) hint.fn(); else scr?.alt?.(n); }

  // ---------- rodapé ----------
  _hintList() {
    if (this.modal) return this.modal.hints;
    const hs = this.cur?.scr.hints; return (typeof hs === 'function' ? hs() : hs) || [];
  }
  _paintHints() {
    if (!this.foot) return; clear(this.foot); const I = this.app.input;
    for (const x of this._hintList()) {
      if (!x) continue;
      const g = I?.glyph ? I.glyph(x.a) : x.a, chip = h('button.dica', { attrs: { type: 'button' }, data: { a: x.a } }, h('kbd', g || '•'), h('span', x.t));
      chip.addEventListener('click', e => { e.stopPropagation(); if (x.fn) x.fn(); else if (x.a === 'accept') this._accept(); else if (x.a === 'back') this._back(); else if (x.a === 'tabPrev') this._tab(-1); else if (x.a === 'tabNext') this._tab(1); else if (x.a === 'alt1') this._alt(1); else if (x.a === 'alt2') this._alt(2); });
      this.foot.append(chip);
    }
  }

  // ---------- janelas ----------
  /** Confirmação. → Promise<boolean> */
  confirm({ title, text, ok = 'Confirmar', cancel = 'Cancelar', danger = false }) {
    return this._modal(title, text, null, [{ t: cancel, v: false }, { t: ok, v: true, cls: danger ? 'perigo' : 'forte' }], false);
  }
  /** Pergunta com campo de texto. → Promise<string|null> */
  prompt({ title, text, value = '', max = 16, placeholder = '', ok = 'Confirmar', multiline = false, readonly = false, pattern = null }) {
    const input = multiline ? h('textarea.campo.campo-g', { attrs: { 'data-f': '', spellcheck: 'false', maxlength: max, placeholder, readonly } }) : h('input.campo', { attrs: { 'data-f': '', type: 'text', maxlength: max, placeholder, autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' } });
    input.value = value;
    if (pattern) input.addEventListener('input', () => { const p = input.selectionStart, v = input.value.replace(pattern, ''); if (v !== input.value) { input.value = v; input.setSelectionRange(p - 1, p - 1); } });
    return this._modal(title, text, input, readonly ? [{ t: ok, v: () => input.value }] : [{ t: 'Cancelar', v: null }, { t: ok, v: () => input.value.trim(), cls: 'forte' }], true);
  }
  /** Janela com conteúdo livre e botões [{ t, v, cls }]. → Promise<v> */
  sheet({ title, text, body, buttons }) { return this._modal(title, text, body, buttons, false); }
  _modal(title, text, body, buttons, focusBody) {
    this._closeModal(null);
    return new Promise(resolve => {
      const prevFocus = this.focused, btns = h('div.jn-bts');
      const box = h('div.jn', { attrs: { role: 'dialog', 'aria-modal': 'true' } }, h('span.tt-k', 'Confirme'), h('h2.jn-t', title || ''), text ? h('p.jn-x', text) : null, body || null, btns);
      const done = v => { if (this.modal?.box !== box) return; this._closeModal(prevFocus); resolve(typeof v === 'function' ? v() : v); };
      let okBtn = null;
      for (const b of buttons) { const el = h('button.bt.jn-b' + (b.cls ? '.' + b.cls : ''), { attrs: { type: 'button', 'data-f': '' } }, h('span.bt-r', b.t)); el.addEventListener('click', e => { e.stopPropagation(); done(b.v); }); btns.append(el); if (b.cls || buttons.length === 1) okBtn = el; }
      const cancelV = buttons.length > 1 ? buttons[0].v : buttons[0].v;
      this.modal = { box, cancel: () => done(typeof cancelV === 'function' ? null : cancelV), ok: () => okBtn?.click(), hints: [{ a: 'accept', t: 'Escolher' }, { a: 'back', t: buttons.length > 1 ? buttons[0].t : 'Fechar' }] };
      clear(this.modalLayer).append(box); this.modalLayer.hidden = false; this.cur?.el.setAttribute('inert', '');
      this.modalLayer.onclick = e => { if (e.target === this.modalLayer) this.modal?.cancel(); };
      this.focused?.classList.remove('foco'); this.focused = null;
      this.focus(focusBody && body ? (body.matches('[data-f]') ? body : body.querySelector('[data-f]')) : okBtn || btns.lastChild, true);
      this._paintHints();
    });
  }
  _closeModal(restore) {
    if (!this.modal) return; this.modal = null; clear(this.modalLayer); this.modalLayer.hidden = true;
    if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) document.activeElement.blur();
    this.cur?.el.removeAttribute('inert'); this.focused = null;
    if (restore && this.cur?.el.contains(restore)) this.focus(restore, true); else if (restore !== null && this.cur) this.focus(this._candidates()[0], true);
    this._paintHints();
  }

  // ---------- avisos, carga e som ----------
  /** Aviso curto no canto. kind: 'ok' | 'erro' | 'info' | 'musica' */
  toast(text, kind = 'info') {
    if (!this.toasts) return;
    const t = h('div.aviso.aviso-' + kind, h('span', String(text)));
    this.toasts.append(t); while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => t.classList.add('sai'), kind === 'erro' ? 3400 : 2600); setTimeout(() => t.remove(), (kind === 'erro' ? 3400 : 2600) + 260);
  }
  /** Progresso de carga 0..1 com rótulo (só tem efeito na tela de carregamento). */
  loading(p, label) { this.cur?.scr.setProgress?.(p, label); }
  play(name) { try { this.app.audio?.play?.(name); } catch { /* áudio ainda travado pelo navegador */ } }
}
