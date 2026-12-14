// Conta-giros assinatura de CORTE DE GIRO (canvas 2D com cache do mostrador estático).
// Peça de capa: arco com tiques, faixa vermelha, ponteiro com inércia, marcha, velocidade enorme em itálico,
// turbo em âmbar, nitro em ciano, luz de troca, janela de arrancada e tremor/pisca no corte de giro.
// Puro JS no topo: sem acesso ao DOM até ser instanciado.
import { clamp } from '../../core/math.js';

const DEG = Math.PI / 180;
// Arco principal do conta-giros: 138° (embaixo à esquerda) até 352° (direita) → 214°, deixando o quadrante inferior direito livre para a velocidade
const A_START = 138 * DEG;
const A_END = 352 * DEG;
const A_SPAN = A_END - A_START;

// Arco de nitro (ciano, externo à esquerda): 144° até 248°
const N_START = 144 * DEG;
const N_END = 248 * DEG;

// Arco de turbo (âmbar, interno inferior-esquerdo): 146° até 224°
const B_START = 146 * DEG;
const B_END = 224 * DEG;

const GEAR_LABEL = ['R', 'N', '1', '2', '3', '4', '5', '6', '7', '8'];

export class Tachometer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this._w = 0;
    this._h = 0;
    this._dpr = 1;
    this._bgCanvas = null;
    this._bgRedline = -1;
    this._bgMaxRpm = -1;
    this._bgUnits = '';

    // Estado físico do ponteiro e efeitos (zero alocação por quadro)
    this._init = false;
    this._rpmDisp = 900;
    this._rpmVel = 0;
    this._boostDisp = 0;
    this._nitroDisp = 0;
    this._limiterFlash = 0;
    this._shiftPulse = 0;
    this._time = 0;
  }

  resize(w, h, dpr = 1) {
    if (w <= 0 || h <= 0) return;
    if (this._w === w && this._h === h && this._dpr === dpr) return;
    this._w = w;
    this._h = h;
    this._dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this._bgRedline = -1; // força reconstruir fundo
  }

  _rpmMaxFor(redline) {
    // Arredonda o teto do mostrador para o próximo milhar cheio acima da faixa vermelha
    const rl = Math.max(4000, redline || 7500);
    return Math.ceil((rl + 1200) / 1000) * 1000;
  }

  _buildBg(redline, maxRpm, units) {
    if (typeof document === 'undefined') return;
    const w = this._w, h = this._h, dpr = this._dpr;
    if (!this._bgCanvas) this._bgCanvas = document.createElement('canvas');
    const c = this._bgCanvas;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const cx = w * 0.54;
    const cy = h * 0.54;
    const R = Math.min(w, h) * 0.42;

    // 1. Disco-base escuro translúcido com aro metálico sutil (legível em fundo claro ou escuro)
    const grad = g.createRadialGradient(cx, cy, R * 0.15, cx, cy, R * 1.14);
    grad.addColorStop(0, 'rgba(7, 8, 11, 0.88)');
    grad.addColorStop(0.76, 'rgba(11, 13, 18, 0.84)');
    grad.addColorStop(0.95, 'rgba(7, 8, 11, 0.70)');
    grad.addColorStop(1, 'rgba(7, 8, 11, 0)');
    g.beginPath();
    g.arc(cx, cy, R * 1.14, 0, Math.PI * 2);
    g.fillStyle = grad;
    g.fill();

    // 2. Trilho do arco de nitro (externo esquerdo)
    const rNitro = R * 1.045;
    g.beginPath();
    g.arc(cx, cy, rNitro, N_START, N_END);
    g.strokeStyle = 'rgba(57, 213, 255, 0.16)';
    g.lineWidth = R * 0.065;
    g.lineCap = 'butt';
    g.stroke();

    // 3. Trilho do arco principal de RPM
    const rArc = R * 0.90;
    g.beginPath();
    g.arc(cx, cy, rArc, A_START, A_END);
    g.strokeStyle = 'rgba(242, 237, 226, 0.12)';
    g.lineWidth = R * 0.11;
    g.stroke();

    // 4. Faixa vermelha estática a partir de redline
    const rlFrac = clamp(redline / maxRpm, 0.5, 0.95);
    const aRed = A_START + rlFrac * A_SPAN;
    g.beginPath();
    g.arc(cx, cy, rArc, aRed, A_END);
    g.strokeStyle = 'rgba(255, 43, 43, 0.42)';
    g.lineWidth = R * 0.11;
    g.stroke();

    // Filete rubro nítido na borda externa da redline
    g.beginPath();
    g.arc(cx, cy, R * 0.965, aRed, A_END);
    g.strokeStyle = '#ff2b2b';
    g.lineWidth = Math.max(2, R * 0.025);
    g.stroke();

    // 5. Trilho de turbo (arco interno âmbar)
    const rBoost = R * 0.61;
    g.beginPath();
    g.arc(cx, cy, rBoost, B_START, B_END);
    g.strokeStyle = 'rgba(255, 176, 32, 0.16)';
    g.lineWidth = R * 0.045;
    g.stroke();

    // Rótulo TURBO pequeno
    g.save();
    g.font = `700 ${Math.max(8, R * 0.095)}px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif`;
    g.fillStyle = 'rgba(255, 176, 32, 0.72)';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    const bAng = B_START - 6 * DEG;
    g.fillText('TURBO', cx + Math.cos(bAng) * (rBoost - R * 0.08), cy + Math.sin(bAng) * (rBoost - R * 0.08));
    g.restore();

    // 6. Tiques maiores (cada 1000 RPM) e menores (cada 250 RPM) + numerais
    const thousands = Math.round(maxRpm / 1000);
    const totalSub = thousands * 4;
    for (let i = 0; i <= totalSub; i++) {
      const f = i / totalSub;
      const ang = A_START + f * A_SPAN;
      const isMajor = (i % 4) === 0;
      const isHalf = (i % 2) === 0 && !isMajor;
      const isRed = f >= rlFrac - 0.001;
      const rOut = R * 0.96;
      const rIn = isMajor ? R * 0.81 : isHalf ? R * 0.86 : R * 0.895;

      g.beginPath();
      g.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
      g.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
      g.strokeStyle = isRed ? '#ff2b2b' : isMajor ? '#f2ede2' : 'rgba(242, 237, 226, 0.48)';
      g.lineWidth = isMajor ? Math.max(2, R * 0.028) : Math.max(1, R * 0.014);
      g.stroke();

      if (isMajor) {
        const num = i / 4;
        const rTxt = R * 0.70;
        const tx = cx + Math.cos(ang) * rTxt;
        const ty = cy + Math.sin(ang) * rTxt;
        g.save();
        g.font = `italic 800 ${Math.max(10, R * 0.145)}px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = isRed ? '#ff2b2b' : '#f2ede2';
        g.fillText(String(num), tx, ty);
        g.restore();
      }
    }

    // 7. Rótulo da unidade (KM/H ou MPH) sob a velocidade
    g.save();
    g.font = `700 ${Math.max(9, R * 0.11)}px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif`;
    g.textAlign = 'right';
    g.textBaseline = 'top';
    g.fillStyle = 'rgba(242, 237, 226, 0.65)';
    g.fillText(units === 'mph' ? 'MPH' : 'KM/H', cx + R * 0.84, cy + R * 0.66);
    g.restore();

    // Rótulo N2O junto ao arco de nitro
    g.save();
    g.font = `800 ${Math.max(8, R * 0.095)}px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif`;
    g.fillStyle = 'rgba(57, 213, 255, 0.82)';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    const nAng = N_END + 6 * DEG;
    g.fillText('N2O', cx + Math.cos(nAng) * (rNitro + R * 0.04), cy + Math.sin(nAng) * (rNitro + R * 0.04));
    g.restore();

    this._bgRedline = redline;
    this._bgMaxRpm = maxRpm;
    this._bgUnits = units;
  }

  /**
   * Atualiza física do ponteiro e desenha o conta-giros.
   * @param {number} dt
   * @param {object} h       Objeto session.hud()
   * @param {object} opts    { units: 'kmh'|'mph', dragWindow: [min, max]|null }
   */
  draw(dt, h, opts = {}) {
    const ctx = this.ctx;
    const w = this._w, hPx = this._h;
    if (!ctx || !w || !hPx || !h) return;

    this._time += dt;
    const units = opts.units === 'mph' ? 'mph' : 'kmh';
    const redline = h.redline || 7500;
    const maxRpm = this._rpmMaxFor(redline);

    if (this._bgRedline !== redline || this._bgMaxRpm !== maxRpm || this._bgUnits !== units) {
      this._buildBg(redline, maxRpm, units);
    }

    // Inércia física do ponteiro (snap no 1º quadro; mola amortecida rápida nos seguintes)
    const targetRpm = clamp(h.rpm || 0, 0, maxRpm);
    if (this._init && dt > 0 && dt < 0.15) {
      const kSpring = 190;
      const kDamp = 22;
      const acc = (targetRpm - this._rpmDisp) * kSpring - this._rpmVel * kDamp;
      this._rpmVel += acc * dt;
      this._rpmDisp = clamp(this._rpmDisp + this._rpmVel * dt, 0, maxRpm);
      const sm = 1 - Math.exp(-dt * 16);
      this._boostDisp += (clamp(h.boost || 0, 0, 1) - this._boostDisp) * sm;
      this._nitroDisp += (clamp(h.nitro || 0, 0, 1) - this._nitroDisp) * sm;
    } else {
      this._init = true;
      this._rpmDisp = targetRpm;
      this._rpmVel = 0;
      this._boostDisp = clamp(h.boost || 0, 0, 1);
      this._nitroDisp = clamp(h.nitro || 0, 0, 1);
    }

    const inLimiter = !!h.limiter || this._rpmDisp >= redline * 1.02;
    const nearRedline = this._rpmDisp >= redline * 0.91;
    if (inLimiter) {
      this._limiterFlash = 1;
    } else {
      this._limiterFlash = Math.max(0, this._limiterFlash - dt * 8);
    }

    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    ctx.clearRect(0, 0, w, hPx);

    // Tremor do mostrador no corte de giro ("corte de giro")
    let jx = 0, jy = 0;
    if (inLimiter) {
      const ph = this._time * 68;
      jx = Math.sin(ph) * 2.1 + Math.cos(ph * 1.7) * 0.9;
      jy = Math.cos(ph * 1.3) * 1.8;
    }

    ctx.save();
    ctx.translate(jx, jy);

    // 1. Base em cache
    if (this._bgCanvas) {
      ctx.drawImage(this._bgCanvas, 0, 0, w, hPx);
    }

    const cx = w * 0.54;
    const cy = hPx * 0.54;
    const R = Math.min(w, hPx) * 0.42;
    const rArc = R * 0.90;
    const rNitro = R * 1.045;
    const rBoost = R * 0.61;
    const rlFrac = clamp(redline / maxRpm, 0.5, 0.95);
    const rpmFrac = clamp(this._rpmDisp / maxRpm, 0, 1);
    const aNow = A_START + rpmFrac * A_SPAN;
    const aRed = A_START + rlFrac * A_SPAN;

    // 2. Janela de troca de arrancada (se ativa)
    const win = opts.dragWindow;
    if (win && win.length === 2) {
      const w0 = A_START + clamp(win[0] / maxRpm, 0, 1) * A_SPAN;
      const w1 = A_START + clamp(win[1] / maxRpm, 0, 1) * A_SPAN;
      const inWin = this._rpmDisp >= win[0] && this._rpmDisp <= win[1];
      ctx.beginPath();
      ctx.arc(cx, cy, rArc, w0, w1);
      ctx.strokeStyle = inWin ? '#58e07a' : 'rgba(88, 224, 122, 0.55)';
      ctx.lineWidth = R * 0.145;
      ctx.stroke();
    }

    // 3. Preenchimento dinâmico do arco de RPM
    if (rpmFrac > 0.005) {
      // Parte antes da faixa vermelha
      const aPre = Math.min(aNow, aRed);
      if (aPre > A_START) {
        ctx.beginPath();
        ctx.arc(cx, cy, rArc, A_START, aPre);
        ctx.strokeStyle = nearRedline ? '#ffb020' : '#f2ede2';
        ctx.lineWidth = R * 0.095;
        ctx.stroke();
      }
      // Parte dentro da faixa vermelha
      if (aNow > aRed) {
        const blink = inLimiter ? ((Math.floor(this._time * 22) & 1) ? 1 : 0.35) : 1;
        ctx.beginPath();
        ctx.arc(cx, cy, rArc, aRed, aNow);
        ctx.strokeStyle = `rgba(255, 43, 43, ${blink})`;
        ctx.lineWidth = R * 0.115;
        ctx.stroke();
      }
    }

    // Pulso rubro na faixa inteira durante o corte de giro
    if (inLimiter && (Math.floor(this._time * 22) & 1)) {
      ctx.beginPath();
      ctx.arc(cx, cy, rArc, aRed, A_END);
      ctx.strokeStyle = 'rgba(255, 43, 43, 0.85)';
      ctx.lineWidth = R * 0.15;
      ctx.stroke();
    }

    // 4. Arco de nitro (ciano)
    if (this._nitroDisp > 0.005) {
      const nEnd = N_START + (N_END - N_START) * this._nitroDisp;
      const active = !!h.nitroActive;
      ctx.beginPath();
      ctx.arc(cx, cy, rNitro, N_START, nEnd);
      ctx.strokeStyle = active ? '#7ae8ff' : '#39d5ff';
      ctx.lineWidth = active ? R * 0.088 : R * 0.065;
      ctx.stroke();
      if (active) {
        ctx.beginPath();
        ctx.arc(cx, cy, rNitro, N_START, nEnd);
        ctx.strokeStyle = 'rgba(57, 213, 255, 0.38)';
        ctx.lineWidth = R * 0.15;
        ctx.stroke();
      }
    }

    // 5. Arco de turbo (âmbar)
    if (this._boostDisp > 0.01) {
      const bEnd = B_START + (B_END - B_START) * this._boostDisp;
      ctx.beginPath();
      ctx.arc(cx, cy, rBoost, B_START, bEnd);
      ctx.strokeStyle = this._boostDisp > 0.8 ? '#ff6a1a' : '#ffb020';
      ctx.lineWidth = R * 0.05;
      ctx.stroke();
    }

    // 6. Indicador de dano (só aparece acima de 35%)
    const dmg = clamp(h.damage || 0, 0, 1);
    if (dmg > 0.35) {
      const dmgBlink = dmg > 0.7 ? (Math.floor(this._time * 8) & 1 ? 1 : 0.7) : 0.92;
      ctx.save();
      ctx.font = `800 ${Math.max(10, R * 0.11)}px "Giro Display", Bahnschrift, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(7, 8, 11, 0.95)';
      const dTxt = `DANO ${Math.round(dmg * 100)}%`;
      ctx.strokeText(dTxt, cx - R * 0.14, cy + R * 0.80);
      ctx.fillStyle = dmg > 0.7 ? `rgba(255, 78, 78, ${dmgBlink})` : `rgba(255, 176, 32, ${dmgBlink})`;
      ctx.fillText(dTxt, cx - R * 0.14, cy + R * 0.80);
      ctx.restore();
    }

    // 7. Luz de troca (shift light) no topo-direito do mostrador
    const slX = cx + R * 0.56;
    const slY = cy - R * 0.42;
    const slR = R * 0.068;
    const shiftOn = inLimiter || nearRedline || (win && this._rpmDisp >= win[0] && this._rpmDisp <= win[1]);
    const shiftCol = (win && this._rpmDisp >= win[0] && this._rpmDisp <= win[1])
      ? '#58e07a'
      : inLimiter
        ? ((Math.floor(this._time * 22) & 1) ? '#ff2b2b' : '#ffffff')
        : '#ffb020';

    ctx.beginPath();
    ctx.arc(slX, slY, slR * 1.35, 0, Math.PI * 2);
    ctx.fillStyle = '#07080b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(slX, slY, slR, 0, Math.PI * 2);
    ctx.fillStyle = shiftOn ? shiftCol : 'rgba(242, 237, 226, 0.16)';
    ctx.fill();
    if (shiftOn) {
      ctx.beginPath();
      ctx.arc(slX, slY, slR * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = shiftCol === '#58e07a' ? 'rgba(88, 224, 122, 0.28)' : 'rgba(255, 43, 43, 0.30)';
      ctx.fill();
    }

    // 8. Caixa de marcha (corte diagonal 12°, grande e nítida)
    const gearIdx = clamp((h.gear ?? 0) + 1, 0, GEAR_LABEL.length - 1);
    const gearStr = GEAR_LABEL[gearIdx];
    const gx = cx + R * 0.34;
    const gy = cy - R * 0.12;
    const gw = R * 0.34;
    const gh = R * 0.36;
    const skew = gh * 0.21; // tan(12°) ≈ 0.2125

    ctx.beginPath();
    ctx.moveTo(gx - gw * 0.5 + skew * 0.5, gy - gh * 0.5);
    ctx.lineTo(gx + gw * 0.5 + skew * 0.5, gy - gh * 0.5);
    ctx.lineTo(gx + gw * 0.5 - skew * 0.5, gy + gh * 0.5);
    ctx.lineTo(gx - gw * 0.5 - skew * 0.5, gy + gh * 0.5);
    ctx.closePath();
    ctx.fillStyle = inLimiter ? '#ff2b2b' : 'rgba(7, 8, 11, 0.92)';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, R * 0.02);
    ctx.strokeStyle = inLimiter ? '#f2ede2' : nearRedline ? '#ffb020' : '#ff2b2b';
    ctx.stroke();

    ctx.save();
    ctx.font = `italic 900 ${Math.round(R * 0.30)}px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inLimiter ? '#07080b' : '#f2ede2';
    ctx.fillText(gearStr, gx - 1, gy + 1.5);
    ctx.restore();

    // Etiqueta M (manual) discreta ao lado da marcha
    if (h.manual) {
      ctx.save();
      ctx.font = `700 ${Math.max(8, R * 0.095)}px "Giro Display", Bahnschrift, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffb020';
      ctx.fillText('MAN', gx - gw * 0.1, gy - gh * 0.5 - R * 0.075); // acima da marcha: embaixo fica a velocidade de 3 dígitos
      ctx.restore();
    }

    // 9. Ponteiro com cauda, sombra dura e eixo metálico
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(aNow);
    // Sombra dura do ponteiro
    ctx.beginPath();
    ctx.moveTo(-R * 0.16, -R * 0.028 + 2);
    ctx.lineTo(R * 0.90, 2);
    ctx.lineTo(-R * 0.16, R * 0.028 + 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fill();
    // Corpo do ponteiro
    ctx.beginPath();
    ctx.moveTo(-R * 0.17, -R * 0.032);
    ctx.lineTo(R * 0.91, -R * 0.008);
    ctx.lineTo(R * 0.91, R * 0.008);
    ctx.lineTo(-R * 0.17, R * 0.032);
    ctx.closePath();
    ctx.fillStyle = inLimiter ? '#ffffff' : '#ff2b2b';
    ctx.fill();
    ctx.restore();

    // Pino central do ponteiro
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.095, 0, Math.PI * 2);
    ctx.fillStyle = '#1b1f27';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, R * 0.022);
    ctx.strokeStyle = '#f2ede2';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.038, 0, Math.PI * 2);
    ctx.fillStyle = '#ff2b2b';
    ctx.fill();

    // 10. Velocidade enorme em numerais itálicos (canto inferior direito do mostrador)
    const rawSpeed = Math.max(0, h.speed || 0);
    const spd = Math.min(999, Math.round(units === 'mph' ? rawSpeed * 0.621371 : rawSpeed));
    const spdStr = String(spd);
    const sx = cx + R * 0.86;
    const sy = cy + R * 0.58;
    const spdFont = Math.round(R * 0.56);

    ctx.save();
    ctx.font = `italic 900 ${spdFont}px "Giro Display", Bahnschrift, "Arial Narrow", sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    // Contorno duro para legibilidade sobre fundo claro (entardecer) e escuro (noite)
    ctx.lineWidth = Math.max(3, R * 0.055);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(7, 8, 11, 0.92)';
    ctx.strokeText(spdStr, sx, sy);
    ctx.fillStyle = h.nitroActive ? '#7ae8ff' : '#f2ede2';
    ctx.fillText(spdStr, sx, sy);
    ctx.restore();

    ctx.restore();
  }

  dispose() {
    this._bgCanvas = null;
  }
}
