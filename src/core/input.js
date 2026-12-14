// Entrada unificada: teclado, controle e toque → controles analógicos suavizados + bordas de ação. Sem DOM no topo: o alvo vem no construtor.
import { clamp, approach, damp } from './math.js';

const STORE = 'cdg.controles', NAV = ['up', 'down', 'left', 'right', 'tabPrev', 'tabNext'], REPEAT_FIRST = .38, REPEAT_NEXT = .11;
// Ações remapeáveis: [tecla 1, tecla 2, botão do controle]
const DEFAULTS = {
  throttle: ['ArrowUp', 'KeyW', 7], brake: ['ArrowDown', 'KeyS', 6], steerLeft: ['ArrowLeft', 'KeyA', null], steerRight: ['ArrowRight', 'KeyD', null],
  handbrake: ['Space', null, 1], nitro: ['ShiftLeft', 'KeyN', 0], shiftUp: ['KeyE', null, 5], shiftDown: ['KeyQ', null, 4], lookBack: ['KeyB', null, 2],
  camera: ['KeyC', null, 3], reset: ['KeyR', null, 12], map: ['KeyM', 'Tab', 8], horn: ['KeyH', null, 10], pause: ['Escape', 'KeyP', 9],
};
// Menus: fixas, para ninguém se trancar do lado de fora
const MENU = {
  up: ['ArrowUp', 'KeyW', 12], down: ['ArrowDown', 'KeyS', 13], left: ['ArrowLeft', 'KeyA', 14], right: ['ArrowRight', 'KeyD', 15],
  accept: ['Enter', 'NumpadEnter', 0, 'Space'], back: ['Backspace', 'Escape', 1], alt1: ['KeyX', null, 2], alt2: ['KeyY', 'KeyZ', 3], tabPrev: ['KeyQ', 'PageUp', 4], tabNext: ['KeyE', 'PageDown', 5],
};
/** Nomes para a tela de controles, na ordem de exibição. */
export const ACTION_LABELS = {
  throttle: 'Acelerar', brake: 'Frear / ré', steerLeft: 'Virar à esquerda', steerRight: 'Virar à direita', handbrake: 'Freio de mão', nitro: 'Nitro', shiftUp: 'Subir marcha', shiftDown: 'Reduzir marcha',
  lookBack: 'Olhar para trás', camera: 'Trocar câmera', reset: 'Reposicionar', map: 'Mapa', horn: 'Buzina', pause: 'Pausa',
};
const KEY_NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Espaço', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl dir.', AltLeft: 'Alt', AltRight: 'AltGr', Escape: 'Esc', Enter: 'Enter', NumpadEnter: 'Enter num.', Backspace: 'Backspace', Tab: 'Tab', PageUp: 'Pág. ↑', PageDown: 'Pág. ↓', CapsLock: 'Caps', Delete: 'Del', Insert: 'Ins', Home: 'Home', End: 'End', Comma: ',', Period: '.', Slash: '/', Semicolon: 'Ç', Quote: "'", Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', IntlBackslash: '\\', IntlRo: '/' };
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→', 'Guia'];
const TOUCH_NAMES = { throttle: 'Acelerador', brake: 'Freio', handbrake: 'Freio de mão', nitro: 'Nitro', accept: 'Toque', back: 'Voltar', pause: 'Pausa' };
export const keyName = code => code == null ? '—' : KEY_NAMES[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
export const padName = b => b == null ? '—' : PAD_NAMES[b] || 'Botão ' + b;
const alias = code => code === 'ShiftRight' ? 'ShiftLeft' : code;
const isText = el => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|range|submit|color)$/.test(el.type)));
const TEXT_OK = new Set(['Enter', 'NumpadEnter', 'Escape', 'ArrowUp', 'ArrowDown']);
const clone = b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, [...v]]));

export class Input {
  /** target: window (ou outro EventTarget). settings (opcionais): vibration, steerSens 0,5..1,5, deadzone 0..0,4. */
  constructor(target, settings = {}) {
    this.target = target; this.settings = settings; this.device = 'teclado'; this.bindings = clone(DEFAULTS); this._load();
    this.controls = { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, shiftUp: false, shiftDown: false, lookBack: false };
    this.touch = { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, shiftUp: false, shiftDown: false, lookBack: false }; this._touchOn = false;
    this._keys = new Set(); this._edges = new Set(); this._pending = new Set(); this._pad = new Uint8Array(20); this._padPrev = new Uint8Array(20); this._padVal = new Float32Array(20); this._axis = 0; this._padOn = false;
    this._hold = Object.fromEntries(NAV.map(a => [a, 0])); this._rep = {}; this._capture = null; this._steerKey = 0; this._listeners = [];
    if (target?.addEventListener) {
      const on = (t, n, f, o) => { t.addEventListener(n, f, o); this._listeners.push([t, n, f, o]); };
      on(target, 'keydown', e => this._down(e)); on(target, 'keyup', e => this._up(e)); on(target, 'blur', () => this.releaseAll());
      on(target, 'touchstart', () => { this.device = 'toque'; }, { passive: true }); on(target, 'gamepaddisconnected', () => { this._pad.fill(0); this._padVal.fill(0); this._axis = 0; if (this.device === 'controle') this.device = 'teclado'; });
      const doc = target.document; if (doc) on(doc, 'visibilitychange', () => { if (doc.hidden) this.releaseAll(); });
    }
  }
  dispose() { for (const [t, n, f, o] of this._listeners) t.removeEventListener(n, f, o); this._listeners.length = 0; this.releaseAll(); }

  // ---------- eventos ----------
  _down(e) {
    const code = alias(e.code); if (!code) return;
    if (this._capture && this._capture.slot < 2) { e.preventDefault(); if (!e.repeat) this._captured(code === 'Escape' && this._capture.action !== 'pause' ? null : code); return; }
    if (isText(e.target) && !TEXT_OK.has(code)) return;
    if (e.ctrlKey && !/^Control/.test(code) || e.metaKey || e.altKey && !/^Alt/.test(code)) return;
    if (!isText(e.target) && this._uses(code)) e.preventDefault();
    if (e.repeat) return; this._keys.add(code); this._pending.add(code); this.device = 'teclado';
  }
  _up(e) { const code = alias(e.code); this._keys.delete(code); if (code === 'Space' && !isText(e.target)) e.preventDefault(); }
  _uses(code) { for (const k in this.bindings) if (this.bindings[k][0] === code || this.bindings[k][1] === code) return true; for (const k in MENU) if (MENU[k].includes(code)) return true; return false; }
  /** Solta tudo (perda de foco, troca de tela). */
  releaseAll() { this._keys.clear(); this._pending.clear(); this._edges.clear(); this._pad.fill(0); this._padPrev.fill(1); this._padVal.fill(0); this._axis = 0; for (const a of NAV) this._hold[a] = 0; this._zeroTouch(); const c = this.controls; c.steer = c.throttle = c.brake = 0; c.handbrake = c.nitro = c.shiftUp = c.shiftDown = c.lookBack = false; }
  _zeroTouch() { const t = this.touch; t.steer = t.throttle = t.brake = 0; t.handbrake = t.nitro = t.shiftUp = t.shiftDown = t.lookBack = false; }

  _pollPad() {
    this._padPrev.set(this._pad); const nav = this.target?.navigator, list = nav?.getGamepads ? nav.getGamepads() : null; let p = null;
    if (list) for (const g of list) if (g && g.connected && (!p || g.mapping === 'standard' && p.mapping !== 'standard')) p = g;
    this.gamepad = p; if (!p) { if (this._padOn) { this._pad.fill(0); this._padVal.fill(0); this._axis = 0; this._axisX = this._axisY = 0; this._restX = this._restY = undefined; this._padOn = false; } return; }
    this._padOn = true; let active = false; const n = Math.min(20, p.buttons.length);
    for (let i = 0; i < n; i++) { const b = p.buttons[i], v = b.value || (b.pressed ? 1 : 0); this._padVal[i] = v < .04 ? 0 : v; const on = v > (this._pad[i] ? .3 : .45) ? 1 : 0; if (on && !this._pad[i]) active = true; this._pad[i] = on; }
    const x = p.axes[0] || 0, y = p.axes[1] || 0, dz = clamp(this.settings.deadzone ?? .12, 0, .4), m = Math.max(0, (Math.abs(x) - dz) / (1 - dz)); this._axis = Math.sign(x) * Math.min(1, .45 * m + .55 * m * m * m) * clamp(this.settings.steerSens ?? 1, .5, 1.5); this._axis = clamp(this._axis, -1, 1);
    // repouso: segue o eixo bem devagar; analógico torto parado não toma o comando, mas empurrar, mesmo com calma, toma
    const rx = this._restX ?? x, ry = this._restY ?? y, minA = Math.max(.25, dz + .1); this._restX = rx + (x - rx) * .01; this._restY = ry + (y - ry) * .01;
    if ((Math.abs(x) > minA && Math.abs(x - rx) > .15) || (Math.abs(y) > .5 && Math.abs(y - ry) > .15)) active = true;
    this._axisX = x; this._axisY = y; if (active) this.device = 'controle';
    if (this._capture && this._capture.slot === 2) for (let i = 0; i < n; i++) if (this._pad[i] && !this._padPrev[i]) { this._captured(i); this._padPrev[i] = 1; break; }
  }

  // ---------- por quadro ----------
  update(dt) {
    this._edges.clear(); for (const k of this._pending) this._edges.add(k); this._pending.clear(); this._pollPad();
    const c = this.controls, t = this.touch, h = a => this._digital(a), v = a => { const b = this.bindings[a][2]; return b == null ? 0 : this._padVal[b]; };
    const key = (h('steerRight') ? 1 : 0) - (h('steerLeft') ? 1 : 0), th = Math.max(h('throttle') ? 1 : 0, v('throttle'), t.throttle), br = Math.max(h('brake') ? 1 : 0, v('brake'), t.brake);
    // tecla é liga/desliga: sobe depressa (<100ms mesmo a 250 km/h), volta mais depressa ainda e cruza o zero sem demora
    if (key * this._steerKey < 0) this._steerKey *= .3; this._steerKey = approach(this._steerKey, key, (key ? 18 : 24) * dt);
    if (key || Math.abs(this._steerKey) > .01) c.steer = this._steerKey; else if (this.device === 'controle' && Math.abs(this._axis) > 0) c.steer = damp(c.steer, this._axis, 30, dt); else c.steer = damp(c.steer, t.steer, this._touchOn ? 20 : 30, dt); if (Math.abs(c.steer) < .002) c.steer = 0;
    c.throttle = approach(c.throttle, th, (th > c.throttle ? 12 : 16) * dt); c.brake = approach(c.brake, br, (br > c.brake ? 9 : 18) * dt);
    c.handbrake = this.held('handbrake') || t.handbrake; c.nitro = this.held('nitro') || t.nitro; c.lookBack = this.held('lookBack') || t.lookBack;
    c.shiftUp = this.held('shiftUp') || this._edge('shiftUp') || t.shiftUp; c.shiftDown = this.held('shiftDown') || this._edge('shiftDown') || t.shiftDown;
    for (const a of NAV) { this._rep[a] = false; if (this.held(a)) { const o = this._hold[a]; this._hold[a] = o + dt; if (o === 0) this._rep[a] = true; else if (o + dt >= REPEAT_FIRST && Math.floor((o + dt - REPEAT_FIRST) / REPEAT_NEXT) !== Math.floor((o - REPEAT_FIRST) / REPEAT_NEXT)) this._rep[a] = true; } else this._hold[a] = 0; }
  }
  _map(a) { return this.bindings[a] || MENU[a]; }
  _digital(a) { const b = this._map(a); return !!b && (this._keys.has(b[0]) || this._keys.has(b[1]) || (b.length > 3 && this._keys.has(b[3]))); }
  _stick(a) { const x = this._axisX || 0, y = this._axisY || 0; return this._padOn && (a === 'up' ? y < -.55 : a === 'down' ? y > .55 : a === 'left' ? x < -.55 : a === 'right' ? x > .55 : false); }
  _edge(a) { const b = this._map(a); if (!b) return false; return this._edges.has(b[0]) || this._edges.has(b[1]) || (b.length > 3 && this._edges.has(b[3])) || (b[2] != null && this._pad[b[2]] && !this._padPrev[b[2]] ? true : false); }
  /** Ação segurada agora. */
  held(action) { const b = this._map(action); return !!b && (this._digital(action) || (b[2] != null && !!this._pad[b[2]]) || this._stick(action)); }
  /** Borda do quadro; direções e abas repetem ao segurar. */
  pressed(action) { if (this._capture) return false; return this._hold[action] !== undefined ? this._rep[action] || this._edge(action) && this._hold[action] === 0 : this._edge(action); }

  /** Estado do toque; campos omitidos ficam como estão. null solta tudo. */
  setTouch(s) { if (!s) { this._zeroTouch(); this._touchOn = false; return; } const t = this.touch; for (const k in t) if (s[k] !== undefined) t[k] = typeof t[k] === 'number' ? clamp(+s[k] || 0, k === 'steer' ? -1 : 0, 1) : !!s[k]; this._touchOn = true; if (t.steer || t.throttle || t.brake || t.handbrake || t.nitro) this.device = 'toque'; }

  // ---------- remapeamento ----------
  /** Espera a próxima tecla (slot 0 ou 1) ou botão do controle (slot 2). → Promise<código|null se cancelado>. Esc cancela. */
  rebind(action, slot = 0) {
    if (!this.bindings[action]) return Promise.resolve(null); if (this._capture) this._captured(null);
    return new Promise(resolve => { this._capture = { action, slot, resolve }; });
  }
  cancelRebind() { if (this._capture) this._captured(null); }
  _captured(code) {
    const { action, slot, resolve } = this._capture; this._capture = null; this._keys.clear(); this._pending.clear(); this._edges.clear();
    if (code !== null) { const B = this.bindings, old = B[action][slot]; for (const k in B) for (let s = 0; s < 3; s++) if ((s === 2) === (slot === 2) && B[k][s] === code && !(k === action && s === slot)) B[k][s] = k === action ? null : s === slot ? old : null; B[action][slot] = code; this._save(); }
    resolve(code);
  }
  clearBinding(action, slot) { if (this.bindings[action] && action !== 'pause') { this.bindings[action][slot] = null; this._save(); } }
  resetBindings() { this.bindings = clone(DEFAULTS); this._save(); }
  _save() { try { this.target?.localStorage?.setItem(STORE, JSON.stringify(this.bindings)); } catch { /* armazenamento bloqueado: vale só nesta sessão */ } }
  _load() { try { const s = JSON.parse(this.target?.localStorage?.getItem(STORE) || 'null'); if (s) for (const k in DEFAULTS) if (Array.isArray(s[k])) this.bindings[k] = DEFAULTS[k].map((d, i) => s[k][i] === undefined ? d : s[k][i]); } catch { /* dado inválido: fica o padrão */ } }

  /** Texto da tecla/botão atual da ação no dispositivo em uso (ou no informado). 'steer' devolve o par. */
  glyph(action, device = this.device) {
    if (action === 'steer') return device === 'controle' ? 'L' : device === 'toque' ? 'Toque' : `${this.glyph('steerLeft', device)} ${this.glyph('steerRight', device)}`;
    const b = this._map(action); if (!b) return ''; if (device === 'toque') return TOUCH_NAMES[action] || 'Toque';
    if (device === 'controle') return b[2] != null ? padName(b[2]) : /^steer/.test(action) ? 'L' : '—'; return keyName(b[0] ?? b[1]);
  }
  /** Vibra o controle (ou o celular). strong/weak 0..1. */
  vibrate(strong, weak, ms = 120) {
    if (this.settings.vibration === false) return;
    if (this.device === 'controle') this.gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {});
    else if (this.device === 'toque' && strong > .25) this.target?.navigator?.vibrate?.(Math.min(80, ms * strong));
  }
}
