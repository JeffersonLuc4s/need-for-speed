// Controles de toque (celular/tablet): volante deslizante ou setas, acelerador automático opcional,
// freio, freio de mão, nitro, marchas manuais, câmera, pausa e aviso para girar em retrato.
// Multitoque via Pointer Events; aparece somente quando input.device === 'toque' (ou forçado).
import { clamp } from '../core/math.js';

const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};

export class TouchControls {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.steerMode = 'slider'; // 'slider' | 'arrows'
    this.autoThrottle = false;
    this.forced = false;
    this._visible = false;
    this._manual = false;

    // Estado reutilizado passado a input.setTouch (zero alocação por evento)
    this._state = {
      steer: 0,
      throttle: 0,
      brake: 0,
      handbrake: false,
      nitro: false,
      shiftUp: false,
      shiftDown: false,
    };

    // Rastreio de ponteiros ativos por controle
    this._steerPtr = null;
    this._steerCenter = 0;
    this._steerHalf = 70;
    this._arrowLeftPtr = null;
    this._arrowRightPtr = null;
    this._btnPtrs = new Map(); // pointerId -> key ('throttle'|'brake'|'handbrake'|'nitro'|'shiftUp'|'shiftDown')
    this._listeners = [];

    // Raiz do overlay de toque
    this.wrap = el('div', 'h-touch');
    this.wrap.hidden = true;

    // Barra superior de utilidades (pausa, câmera, modo volante, auto-acelerador)
    const topBar = el('div', 'ht-top');
    this.btnPause = el('button', 'ht-util', 'MENU');
    this.btnCam = el('button', 'ht-util', 'CÂM');
    this.btnSteerMode = el('button', 'ht-util', 'VOLANTE');
    this.btnAuto = el('button', 'ht-util', 'AUTO');
    topBar.append(this.btnPause, this.btnCam, this.btnSteerMode, this.btnAuto);

    // Esquerda: direção (slider ou setas)
    this.leftZone = el('div', 'ht-left');
    // Volante deslizante
    this.slider = el('div', 'ht-slider');
    this.sliderTrack = el('div', 'ht-slider-track');
    this.sliderKnob = el('div', 'ht-slider-knob');
    this.slider.append(this.sliderTrack, this.sliderKnob);
    // Setas
    this.arrows = el('div', 'ht-arrows');
    this.arrows.hidden = true;
    this.btnLeft = el('button', 'ht-btn ht-arr', '◀');
    this.btnRight = el('button', 'ht-btn ht-arr', '▶');
    this.arrows.append(this.btnLeft, this.btnRight);
    this.leftZone.append(this.slider, this.arrows);

    // Direita: pedais e ações
    this.rightZone = el('div', 'ht-right');
    this.btnNitro = el('button', 'ht-btn ht-nitro', 'N2O');
    this.btnHand = el('button', 'ht-btn ht-hand', 'MÃO');
    this.btnBrake = el('button', 'ht-btn ht-brake', 'FREIO');
    this.btnGas = el('button', 'ht-btn ht-gas', 'ACEL');
    this.shiftBox = el('div', 'ht-shifts');
    this.btnShiftUp = el('button', 'ht-btn ht-sh', '+');
    this.btnShiftDn = el('button', 'ht-btn ht-sh', '−');
    this.shiftBox.append(this.btnShiftUp, this.btnShiftDn);
    this.shiftBox.hidden = true;
    this.rightZone.append(this.shiftBox, this.btnNitro, this.btnHand, this.btnBrake, this.btnGas);

    // Aviso de orientação retrato (CSS controla visibilidade em portrait)
    this.portraitWarn = el('div', 'ht-portrait');
    this.portraitWarn.append(
      el('div', 'ht-port-ico', '↻'),
      el('div', 'ht-port-t', 'GIRE O APARELHO'),
      el('div', 'ht-port-s', 'CORTE DE GIRO funciona melhor na horizontal'),
    );

    this.wrap.append(topBar, this.leftZone, this.rightZone, this.portraitWarn);
    root.append(this.wrap);

    this._bind();
  }

  _on(target, ev, fn) {
    target.addEventListener(ev, fn);
    this._listeners.push([target, ev, fn]);
  }

  _bind() {
    // Utilidades (clique simples)
    this._on(this.btnPause, 'pointerdown', e => { e.preventDefault(); this.app?.pause?.(); });
    // sem isto o clique que o navegador gera depois do toque cairia no item da pausa que acabou de abrir sob o dedo
    this._on(this.btnPause, 'touchstart', e => { if (e.cancelable) e.preventDefault(); });
    this._on(this.btnCam, 'pointerdown', e => {
      e.preventDefault();
      if (this.app?.rig?.cycle) {
        this.app.rig.cycle();
        this.app.audio?.play?.('camera');
      }
    });
    this._on(this.btnSteerMode, 'pointerdown', e => {
      e.preventDefault();
      this.steerMode = this.steerMode === 'slider' ? 'arrows' : 'slider';
      this.slider.hidden = this.steerMode !== 'slider';
      this.arrows.hidden = this.steerMode !== 'arrows';
      this.btnSteerMode.textContent = this.steerMode === 'slider' ? 'VOLANTE' : 'SETAS';
      this._state.steer = 0;
      this._push();
    });
    this._on(this.btnAuto, 'pointerdown', e => {
      e.preventDefault();
      this.autoThrottle = !this.autoThrottle;
      this.btnAuto.classList.toggle('on', this.autoThrottle);
      this._syncThrottle();
      this._push();
    });

    // Slider de direção (multitoque independente)
    this._on(this.slider, 'pointerdown', e => {
      e.preventDefault();
      if (this._steerPtr !== null) return;
      this._steerPtr = e.pointerId;
      try { this.slider.setPointerCapture(e.pointerId); } catch {}
      const rect = this.slider.getBoundingClientRect();
      this._steerCenter = rect.left + rect.width * 0.5;
      this._steerHalf = Math.max(36, rect.width * 0.42);
      this._updateSlider(e.clientX);
    });
    this._on(this.slider, 'pointermove', e => {
      if (e.pointerId !== this._steerPtr) return;
      e.preventDefault();
      this._updateSlider(e.clientX);
    });
    const endSlider = e => {
      if (e.pointerId !== this._steerPtr) return;
      this._steerPtr = null;
      this._state.steer = 0;
      this.sliderKnob.style.transform = 'translate3d(0,0,0)';
      this._push();
    };
    this._on(this.slider, 'pointerup', endSlider);
    this._on(this.slider, 'pointercancel', endSlider);

    // Setas de direção
    const bindArrow = (node, dir) => {
      this._on(node, 'pointerdown', e => {
        e.preventDefault();
        try { node.setPointerCapture(e.pointerId); } catch {}
        if (dir < 0) this._arrowLeftPtr = e.pointerId; else this._arrowRightPtr = e.pointerId;
        node.classList.add('on');
        this._syncArrows();
      });
      const up = e => {
        if (dir < 0 && e.pointerId === this._arrowLeftPtr) this._arrowLeftPtr = null;
        if (dir > 0 && e.pointerId === this._arrowRightPtr) this._arrowRightPtr = null;
        node.classList.remove('on');
        this._syncArrows();
      };
      this._on(node, 'pointerup', up);
      this._on(node, 'pointercancel', up);
    };
    bindArrow(this.btnLeft, -1);
    bindArrow(this.btnRight, 1);

    // Pedais e ações digitais
    const bindHold = (node, key) => {
      this._on(node, 'pointerdown', e => {
        e.preventDefault();
        try { node.setPointerCapture(e.pointerId); } catch {}
        this._btnPtrs.set(e.pointerId, key);
        node.classList.add('on');
        this._syncButtons();
      });
      const up = e => {
        if (!this._btnPtrs.has(e.pointerId)) return;
        this._btnPtrs.delete(e.pointerId);
        node.classList.remove('on');
        this._syncButtons();
      };
      this._on(node, 'pointerup', up);
      this._on(node, 'pointercancel', up);
    };
    bindHold(this.btnGas, 'throttle');
    bindHold(this.btnBrake, 'brake');
    bindHold(this.btnHand, 'handbrake');
    bindHold(this.btnNitro, 'nitro');
    bindHold(this.btnShiftUp, 'shiftUp');
    bindHold(this.btnShiftDn, 'shiftDown');
  }

  _updateSlider(clientX) {
    const v = clamp((clientX - this._steerCenter) / this._steerHalf, -1, 1);
    this._state.steer = Math.abs(v) < 0.04 ? 0 : v;
    this.sliderKnob.style.transform = `translate3d(${Math.round(this._state.steer * this._steerHalf)}px,0,0)`;
    this._push();
  }

  _syncArrows() {
    this._state.steer = (this._arrowRightPtr !== null ? 1 : 0) - (this._arrowLeftPtr !== null ? 1 : 0);
    this._push();
  }

  _syncThrottle() {
    let gas = false;
    for (const k of this._btnPtrs.values()) if (k === 'throttle') { gas = true; break; }
    this._state.throttle = (gas || (this.autoThrottle && this._state.brake === 0)) ? 1 : 0;
  }

  _syncButtons() {
    let gas = false, brk = false, hand = false, nit = false, su = false, sd = false;
    for (const k of this._btnPtrs.values()) {
      if (k === 'throttle') gas = true;
      else if (k === 'brake') brk = true;
      else if (k === 'handbrake') hand = true;
      else if (k === 'nitro') nit = true;
      else if (k === 'shiftUp') su = true;
      else if (k === 'shiftDown') sd = true;
    }
    this._state.brake = brk ? 1 : 0;
    this._state.throttle = (gas || (this.autoThrottle && !brk)) ? 1 : 0;
    this._state.handbrake = hand;
    this._state.nitro = nit;
    this._state.shiftUp = su;
    this._state.shiftDown = sd;
    this._push();
  }

  _push() {
    this.app?.input?.setTouch?.(this._state);
  }

  release() {
    this._steerPtr = null;
    this._arrowLeftPtr = null;
    this._arrowRightPtr = null;
    this._btnPtrs.clear();
    const s = this._state;
    s.steer = s.throttle = s.brake = 0;
    s.handbrake = s.nitro = s.shiftUp = s.shiftDown = false;
    this.sliderKnob.style.transform = 'translate3d(0,0,0)';
    this.app?.input?.setTouch?.(null);
  }

  update(h, paused) {
    const dev = this.app?.input?.device;
    const show = !paused && (this.forced || dev === 'toque') && h && h.state !== 'intro' && h.state !== 'terminado' && h.state !== 'pego';
    if (show !== this._visible) {
      this._visible = show;
      this.wrap.hidden = !show;
      if (!show) this.release();
    }
    if (!show) return;

    const man = !!h.manual;
    if (man !== this._manual) {
      this._manual = man;
      this.shiftBox.hidden = !man;
    }
    if (this.autoThrottle && this._state.brake === 0 && this._state.throttle === 0) {
      this._state.throttle = 1;
      this._push();
    }
  }

  dispose() {
    this.release();
    for (const [t, ev, fn] of this._listeners) t.removeEventListener(ev, fn);
    this._listeners.length = 0;
    this.wrap.remove();
  }
}
