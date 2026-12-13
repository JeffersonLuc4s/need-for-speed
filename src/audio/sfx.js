// Efeitos sonoros (34 one-shots do contrato + laços contínuos: pneu, rolagem, brita/grama, vento, raspão, nitro, chuva, sirene BR, helicóptero e estática de rádio).
// Sem WebAudio/DOM no topo do módulo.
import { clamp, clamp01, lerp, smoothstep, damp, TAU } from '../core/math.js';

const SOUND_SPEED = 343;
const MAX_ONESHOTS = 12;

export const SFX_NAMES = [
  'ui_move', 'ui_ok', 'ui_back', 'ui_error', 'ui_buy', 'ui_upgrade',
  'countdown', 'go', 'lap', 'checkpoint', 'win', 'lose',
  'nitro_on', 'shift', 'backfire', 'blowoff',
  'hit_light', 'hit_heavy', 'hit_metal', 'scrape', 'glass', 'land', 'prop',
  'horn', 'siren_whoop', 'radio_open', 'radio_close', 'busted', 'evaded',
  'radar_flash', 'drift_bank', 'cash', 'unlock', 'camera',
];

export const UI_SFX = new Set([
  'ui_move', 'ui_ok', 'ui_back', 'ui_error', 'ui_buy', 'ui_upgrade',
  'countdown', 'go', 'lap', 'checkpoint', 'win', 'lose',
  'radar_flash', 'drift_bank', 'cash', 'unlock', 'camera',
  'radio_open', 'radio_close', 'busted', 'evaded',
]);

const REVERB_SFX = new Set([
  'backfire', 'blowoff', 'hit_light', 'hit_heavy', 'hit_metal',
  'glass', 'land', 'prop', 'horn', 'siren_whoop', 'nitro_on',
]);

const COOLDOWNS = {
  hit_light: 0.08, hit_heavy: 0.12, hit_metal: 0.09, scrape: 0.15,
  glass: 0.14, prop: 0.07, backfire: 0.08, blowoff: 0.25,
  ui_move: 0.03, horn: 0.22,
};

/** Gera buffers compartilhados de ruído (branco, rosa, granular de brita/grama, chuva) sem DC. */
function buildNoiseBuffers(ctx) {
  const sr = ctx.sampleRate || 44100;
  let s = 0x1234567;
  const rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296 * 2 - 1; };

  const make = (dur, fn) => {
    const n = Math.round(dur * sr);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    fn(d, n, sr, rand);
    // Remoção de DC + crossfade curto de emenda para laço limpo
    let mean = 0;
    for (let i = 0; i < n; i++) mean += d[i];
    mean /= n;
    for (let i = 0; i < n; i++) d[i] -= mean;
    const xf = Math.min(256, n >> 4);
    for (let i = 0; i < xf; i++) {
      const t = i / xf;
      d[i] = d[i] * t + d[n - xf + i] * (1 - t);
    }
    return buf;
  };

  // Ruído branco (impactos, vento, spray, estática)
  const white = make(2.0, (d, n, _, r) => {
    for (let i = 0; i < n; i++) d[i] = r() * 0.65;
  });

  // Ruído rosa (rolagem, nitro, chuva)
  const pink = make(2.5, (d, n, _, r) => {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = r();
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  });

  // Ruído granular para brita/terra/grama (micro-estalos de cascalho)
  const gravel = make(2.0, (d, n, _, r) => {
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const w = r();
      lp += (w - lp) * 0.25;
      const grain = Math.abs(w) > 0.965 ? w * 0.9 : 0;
      d[i] = clamp(lp * 0.35 + grain * 0.55, -0.75, 0.75);
    }
  });

  // Textura de chuva (gotículas + chiado contínuo)
  const rain = make(2.4, (d, n, _, r) => {
    let lp = 0, drop = 0;
    for (let i = 0; i < n; i++) {
      const w = r();
      lp += (w - lp) * 0.32;
      if (Math.abs(w) > 0.985) drop = w * 0.6;
      drop *= 0.94;
      d[i] = clamp((w - lp) * 0.42 + drop * 0.45, -0.7, 0.7);
    }
  });

  return { white, pink, gravel, rain };
}

/** Sintetiza e dispara qualquer um dos 34 efeitos one-shot diretamente no destino dado. */
export function triggerOneShot(ctx, noises, name, dest, opts = {}) {
  const now = ctx.currentTime;
  const vol = clamp(opts.vol ?? 1, 0, 1.5);
  const pitch = clamp(opts.pitch ?? 1, 0.4, 2.5);
  const out = ctx.createGain();
  out.gain.setValueAtTime(vol, now);
  out.connect(dest);

  let endT = now + 0.35;

  const tone = (type, f0, f1, dur, amp, delay = 0, q = 0, filterFreq = 0) => {
    const t0 = now + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(clamp(f0 * pitch, 25, 16000), t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(clamp(f1 * pitch, 25, 16000), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + Math.min(0.012, dur * 0.18));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (filterFreq > 0) {
      const flt = ctx.createBiquadFilter();
      flt.type = q > 0 ? 'bandpass' : 'lowpass';
      flt.frequency.setValueAtTime(clamp(filterFreq * pitch, 60, 14000), t0);
      if (q > 0) flt.Q.value = q;
      osc.connect(flt); flt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    if (t0 + dur + 0.03 > endT) endT = t0 + dur + 0.03;
  };

  const noiseBurst = (buf, dur, amp, fType, f0, f1, Q = 1, delay = 0, attack = 0.005) => {
    const t0 = now + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = fType;
    flt.frequency.setValueAtTime(clamp(f0 * pitch, 40, 16000), t0);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(clamp(f1 * pitch, 40, 16000), t0 + dur);
    flt.Q.value = Q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + Math.min(attack, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g); g.connect(out);
    src.start(t0, (Math.random() * 1.1) % Math.max(0.1, buf.duration - 0.1));
    src.stop(t0 + dur + 0.02);
    if (t0 + dur + 0.03 > endT) endT = t0 + dur + 0.03;
  };

  switch (name) {
    // ---------- UI ----------
    case 'ui_move':
      tone('triangle', 740, 520, 0.055, 0.34);
      noiseBurst(noises.white, 0.03, 0.16, 'highpass', 3200, 3200, 1);
      break;
    case 'ui_ok':
      tone('triangle', 520, 780, 0.09, 0.34);
      tone('sine', 1040, 1040, 0.12, 0.24, 0.035);
      break;
    case 'ui_back':
      tone('triangle', 560, 310, 0.11, 0.34);
      break;
    case 'ui_error':
      tone('sawtooth', 195, 160, 0.11, 0.20, 0, 0, 900);
      tone('sawtooth', 155, 130, 0.14, 0.20, 0.09, 0, 800);
      break;
    case 'ui_buy':
      tone('triangle', 660, 660, 0.07, 0.22, 0);
      tone('triangle', 880, 880, 0.09, 0.24, 0.055);
      tone('sine', 1320, 1320, 0.22, 0.22, 0.11);
      break;
    case 'ui_upgrade':
      // Chave pneumática + confirmação mecânica
      noiseBurst(noises.white, 0.08, 0.26, 'bandpass', 1800, 2600, 2.2, 0);
      noiseBurst(noises.white, 0.09, 0.24, 'bandpass', 2100, 1500, 2.4, 0.09);
      tone('sawtooth', 260, 540, 0.18, 0.18, 0.16, 0, 1400);
      tone('triangle', 880, 1175, 0.22, 0.20, 0.20);
      break;
    case 'cash':
      tone('sine', 1175, 1175, 0.08, 0.20, 0);
      tone('sine', 1568, 1568, 0.22, 0.22, 0.055);
      noiseBurst(noises.white, 0.06, 0.10, 'highpass', 5000, 5000, 1, 0.04);
      break;
    case 'unlock':
      tone('triangle', 440, 440, 0.12, 0.22, 0);
      tone('triangle', 554, 554, 0.12, 0.22, 0.08);
      tone('triangle', 659, 659, 0.14, 0.24, 0.16);
      tone('sine', 880, 880, 0.34, 0.26, 0.24);
      break;
    case 'camera':
      noiseBurst(noises.white, 0.045, 0.36, 'bandpass', 2400, 1200, 1.5);
      tone('sine', 920, 640, 0.055, 0.28);
      break;

    // ---------- CORRIDA / EVENTOS ----------
    case 'countdown':
      tone('triangle', 440, 438, 0.18, 0.30);
      tone('sine', 880, 876, 0.16, 0.14);
      break;
    case 'go':
      tone('sawtooth', 880, 885, 0.32, 0.22, 0, 0, 2600);
      tone('triangle', 1320, 1315, 0.35, 0.22, 0);
      tone('sine', 220, 180, 0.25, 0.24, 0);
      break;
    case 'lap':
      tone('triangle', 587, 587, 0.10, 0.24, 0);
      tone('triangle', 880, 880, 0.24, 0.26, 0.09);
      break;
    case 'checkpoint':
      tone('sine', 698, 1046, 0.13, 0.22);
      break;
    case 'radar_flash':
      noiseBurst(noises.white, 0.05, 0.28, 'highpass', 3600, 1800, 1.2);
      tone('sine', 1760, 1320, 0.12, 0.22, 0.02);
      break;
    case 'drift_bank':
      tone('triangle', 523, 659, 0.09, 0.20, 0);
      tone('sine', 784, 1046, 0.18, 0.22, 0.06);
      break;
    case 'win':
      tone('sawtooth', 440, 440, 0.14, 0.16, 0, 0, 1800);
      tone('sawtooth', 554, 554, 0.14, 0.17, 0.11, 0, 2000);
      tone('sawtooth', 659, 659, 0.16, 0.18, 0.22, 0, 2200);
      tone('triangle', 880, 880, 0.48, 0.26, 0.34);
      tone('sine', 220, 220, 0.50, 0.20, 0.34);
      break;
    case 'lose':
      tone('sawtooth', 330, 311, 0.20, 0.18, 0, 0, 1100);
      tone('sawtooth', 294, 262, 0.24, 0.18, 0.18, 0, 900);
      tone('triangle', 220, 175, 0.45, 0.22, 0.38);
      break;

    // ---------- VEÍCULO ----------
    case 'nitro_on':
      tone('sine', 120, 48, 0.24, 0.38);
      noiseBurst(noises.pink, 0.38, 0.38, 'bandpass', 600, 2200, 1.3, 0, 0.015);
      noiseBurst(noises.white, 0.22, 0.20, 'highpass', 2400, 4800, 0.9, 0.02);
      break;
    case 'shift':
      tone('sine', 155, 62, 0.075, 0.28);
      noiseBurst(noises.white, 0.055, 0.18, 'bandpass', 950, 420, 1.8);
      break;
    case 'backfire':
      // Estouro seco e grave no escapamento
      tone('sine', 135, 38, 0.13, 0.42);
      noiseBurst(noises.pink, 0.16, 0.44, 'bandpass', 380, 120, 1.1, 0, 0.002);
      noiseBurst(noises.white, 0.08, 0.26, 'bandpass', 1400, 520, 1.4, 0.008, 0.002);
      break;
    case 'blowoff':
      // Válvula de alívio / turbo flutter ("pssh-tu-tu-tu")
      noiseBurst(noises.white, 0.12, 0.56, 'bandpass', 3400, 2000, 2.2, 0, 0.005);
      noiseBurst(noises.white, 0.08, 0.44, 'bandpass', 2800, 1800, 2.5, 0.09, 0.004);
      noiseBurst(noises.white, 0.07, 0.32, 'bandpass', 2300, 1600, 2.6, 0.155, 0.004);
      break;
    case 'hit_light':
      tone('sine', 130, 46, 0.14, 0.44);
      noiseBurst(noises.pink, 0.16, 0.46, 'lowpass', 1400, 280, 0.8, 0, 0.003);
      break;
    case 'hit_heavy':
      tone('sine', 110, 30, 0.28, 0.56);
      noiseBurst(noises.pink, 0.34, 0.58, 'lowpass', 1900, 190, 0.9, 0, 0.002);
      noiseBurst(noises.white, 0.24, 0.42, 'bandpass', 1100, 450, 1.4, 0.01);
      break;
    case 'hit_metal':
      tone('sine', 145, 42, 0.18, 0.44);
      tone('triangle', 420, 290, 0.22, 0.28, 0, 2.5, 950);
      tone('sawtooth', 715, 580, 0.19, 0.22, 0, 2.8, 1650);
      noiseBurst(noises.white, 0.24, 0.44, 'bandpass', 1800, 750, 1.5, 0, 0.003);
      break;
    case 'scrape':
      noiseBurst(noises.white, 0.28, 0.52, 'bandpass', 1600, 2400, 2.2, 0, 0.015);
      noiseBurst(noises.pink, 0.28, 0.44, 'bandpass', 620, 880, 1.6, 0, 0.015);
      break;
    case 'glass':
      noiseBurst(noises.white, 0.28, 0.28, 'highpass', 4200, 2400, 1.1, 0, 0.002);
      tone('sine', 3400, 2800, 0.10, 0.12, 0.01);
      tone('sine', 4750, 3900, 0.12, 0.10, 0.035);
      tone('sine', 5600, 4200, 0.11, 0.09, 0.07);
      break;
    case 'land':
      tone('sine', 95, 34, 0.18, 0.40);
      noiseBurst(noises.pink, 0.16, 0.30, 'lowpass', 520, 140, 1.0, 0, 0.004);
      break;
    case 'prop':
      tone('sine', 180, 72, 0.11, 0.26);
      noiseBurst(noises.gravel, 0.18, 0.30, 'bandpass', 1200, 450, 1.2, 0, 0.003);
      break;
    case 'horn':
      // Buzina automotiva bitonal (Fá#4 + Lá#4) com leve saturação de corneta
      tone('sawtooth', 370, 368, 0.34, 0.18, 0, 0, 1850);
      tone('sawtooth', 466, 464, 0.34, 0.18, 0, 0, 2100);
      break;

    // ---------- POLÍCIA / RÁDIO ----------
    case 'siren_whoop':
      tone('sawtooth', 540, 1480, 0.28, 0.22, 0, 0, 2400);
      break;
    case 'radio_open':
      noiseBurst(noises.white, 0.14, 0.48, 'bandpass', 1750, 1500, 1.8, 0, 0.003);
      tone('sine', 1240, 1240, 0.065, 0.30, 0.01);
      break;
    case 'radio_close':
      tone('sine', 960, 960, 0.06, 0.28, 0);
      noiseBurst(noises.white, 0.11, 0.44, 'bandpass', 1600, 1200, 1.8, 0.025, 0.003);
      break;
    case 'busted':
      tone('sawtooth', 780, 420, 0.34, 0.20, 0, 0, 1600);
      tone('sawtooth', 390, 195, 0.42, 0.22, 0.18, 0, 900);
      noiseBurst(noises.pink, 0.30, 0.24, 'lowpass', 700, 180, 1.0, 0.12);
      break;
    case 'evaded':
      tone('triangle', 440, 554, 0.14, 0.20, 0);
      tone('triangle', 659, 880, 0.26, 0.22, 0.12);
      tone('sine', 1108, 1108, 0.30, 0.16, 0.24);
      break;

    default:
      tone('sine', 520, 420, 0.08, 0.16);
      break;
  }

  return endT - now;
}

/** Gerenciador de one-shots (com espacialização, cooldown e teto de vozes) + laços contínuos de mundo/veículo. */
export class SfxEngine {
  constructor(ctx, worldBus, uiBus, reverbSend) {
    this.ctx = ctx;
    this.worldBus = worldBus;
    this.uiBus = uiBus;
    this.reverbSend = reverbSend;
    this.noises = buildNoiseBuffers(ctx);
    this._lastPlay = Object.create(null);
    this._activeOneShots = 0;

    // ---------- Laços contínuos (pré-alocados, zero nós por quadro) ----------
    this._loops = [];
    const makeLoop = (buf, fType, freq, Q, dest, withReverb = false) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = fType;
      flt.frequency.value = freq;
      flt.Q.value = Q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(flt);
      flt.connect(gain);
      gain.connect(dest);
      if (withReverb && reverbSend) gain.connect(reverbSend);
      src.start();
      const item = { src, flt, gain };
      this._loops.push(item);
      return item;
    };

    // 1. Pneu cantando (asfalto/concreto: banda principal + harmônico de chiado)
    this.tireA = makeLoop(this.noises.white, 'bandpass', 1150, 7.5, worldBus, true);
    this.tireB = makeLoop(this.noises.white, 'bandpass', 2180, 8.5, worldBus, false);
    // 2. Rolagem no piso + spray molhado
    this.roll = makeLoop(this.noises.pink, 'lowpass', 340, 0.7, worldBus, false);
    this.spray = makeLoop(this.noises.rain, 'bandpass', 1450, 0.9, worldBus, false);
    // 3. Brita / terra / grama
    this.gravel = makeLoop(this.noises.gravel, 'bandpass', 950, 1.2, worldBus, false);
    // 4. Vento por velocidade
    this.wind = makeLoop(this.noises.pink, 'bandpass', 420, 0.85, worldBus, false);
    // 5. Raspão em metal/concreto
    this.scrapeLoop = makeLoop(this.noises.white, 'bandpass', 1750, 4.2, worldBus, true);
    // 6. Nitro contínuo
    this.nitroLoop = makeLoop(this.noises.pink, 'bandpass', 520, 1.1, worldBus, true);
    // 7. Chuva
    this.rainLoop = makeLoop(this.noises.rain, 'highpass', 780, 0.6, worldBus, false);
    // 8. Helicóptero policial (nível de procura >= 4)
    this.heliLoop = makeLoop(this.noises.pink, 'lowpass', 165, 1.4, worldBus, false);
    this._heliPhase = 0;
    // 9. Estática de rádio (leito breve após abertura de rádio)
    this.radioStatic = makeLoop(this.noises.white, 'bandpass', 1800, 2.6, uiBus, false);
    this._radioTimer = 0;

    // 10. Sirenes de polícia brasileira (até 2 viaturas próximas com wail/yelp/bitonal + Doppler)
    this.sirens = [];
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 780;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1150;
      flt.Q.value = 1.6;
      const pan = ctx.createStereoPanner();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(flt); flt.connect(pan); pan.connect(gain);
      gain.connect(worldBus);
      if (reverbSend) gain.connect(reverbSend);
      osc.start();
      this.sirens.push({ osc, flt, pan, gain, phase: i * 1.9, modeT: i * 4.2, unitId: -1 });
    }

    this._sirenCands = [{ u: null, d2: 0 }, { u: null, d2: 0 }];
    this._prevNitro = false;
  }

  /** Dispara um efeito nomeado. Respeita cooldown, teto de vozes e espacialização opcional. */
  play(name, opts, camPos, camRight) {
    const now = this.ctx.currentTime;
    const cd = COOLDOWNS[name] || 0;
    if (cd > 0 && now - (this._lastPlay[name] || -10) < cd) return;
    if (this._activeOneShots >= MAX_ONESHOTS && !UI_SFX.has(name)) return;
    this._lastPlay[name] = now;

    if (name === 'radio_open') this._radioTimer = 1.4;
    else if (name === 'radio_close') this._radioTimer = 0;

    const isUi = UI_SFX.has(name);
    let vol = opts?.vol ?? 1;
    let dest = isUi ? this.uiBus : this.worldBus;
    let panner = null;

    // Espacialização para sons do mundo com posição 3D
    if (!isUi && opts?.pos && camPos && camRight) {
      const dx = opts.pos[0] - camPos[0], dy = opts.pos[1] - camPos[1], dz = opts.pos[2] - camPos[2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 220) return;
      const atten = 1 / (1 + Math.pow(dist / 22, 1.45));
      vol *= atten;
      if (vol < 0.015) return;
      panner = this.ctx.createStereoPanner();
      const invD = dist > 0.01 ? 1 / dist : 0;
      panner.pan.value = clamp(((dx * camRight[0] + dz * camRight[2]) * invD) * smoothstep(2, 16, dist), -0.92, 0.92);
      panner.connect(dest);
      if (REVERB_SFX.has(name) && this.reverbSend) panner.connect(this.reverbSend);
      dest = panner;
    } else if (!isUi && REVERB_SFX.has(name) && this.reverbSend) {
      const split = this.ctx.createGain();
      split.connect(dest);
      split.connect(this.reverbSend);
      panner = split;
      dest = split;
    }

    this._activeOneShots++;
    const dur = triggerOneShot(this.ctx, this.noises, name, dest, { vol, pitch: opts?.pitch ?? 1 });
    setTimeout(() => {
      this._activeOneShots = Math.max(0, this._activeOneShots - 1);
      if (panner) { try { panner.disconnect(); } catch (_) {} }
    }, Math.ceil((dur + 0.08) * 1000));
  }

  /** Atualiza todos os laços contínuos sem alocar objetos por quadro. */
  update(dt, { player, police, env, camPos, camVel, camRight, tunnelWet, paused }) {
    const now = this.ctx.currentTime;
    const tc = 0.035;

    // Estática de rádio (no uiBus)
    if (this._radioTimer > 0) {
      this._radioTimer = Math.max(0, this._radioTimer - dt);
      this.radioStatic.gain.gain.setTargetAtTime(paused ? 0 : 0.035, now, 0.03);
    } else {
      this.radioStatic.gain.gain.setTargetAtTime(0, now, 0.05);
    }

    if (paused || !player) {
      for (let i = 0; i < this._loops.length; i++) {
        if (this._loops[i] !== this.radioStatic) this._loops[i].gain.gain.setTargetAtTime(0, now, 0.05);
      }
      for (let i = 0; i < this.sirens.length; i++) this.sirens[i].gain.gain.setTargetAtTime(0, now, 0.05);
      this._prevNitro = false;
      return;
    }

    const speed = Math.abs(player.speed || 0); // m/s
    const speedKmh = speed * 3.6;
    const onGround = player.onGround !== false;
    const wet = env?.wet || 0;
    const rain = env?.rain || 0;
    const surf = player.surface || 0; // 0 asphalt, 1 concrete, 2 sidewalk, 3 grass, 4 dirt, 5 sand, 6 water, 7 metal
    const looseSurf = surf === 3 || surf === 4 || surf === 5;

    // 1. Pneu cantando (escorregamento das 4 rodas + drift)
    let maxSlip = 0;
    const W = player.wheels;
    if (W) {
      for (let i = 0; i < W.length; i++) if (W[i].slip > maxSlip) maxSlip = W[i].slip;
    }
    const slipAmt = onGround && !looseSurf && speed > 2.5
      ? clamp01(Math.max((maxSlip - 0.10) * 1.15, player.drifting ? 0.45 : 0, (player.wheelSpin || 0) * 0.85))
      : 0;
    const tireGain = slipAmt * lerp(0.24, 0.13, wet) * smoothstep(2.5, 11, speed);
    const tireFreq = lerp(980, 1520, clamp01(slipAmt * 0.65 + speedKmh / 240)) * lerp(1, 0.82, wet);
    this.tireA.flt.frequency.setTargetAtTime(tireFreq, now, tc);
    this.tireA.flt.Q.setTargetAtTime(lerp(8.5, 3.2, wet), now, tc);
    this.tireA.gain.gain.setTargetAtTime(tireGain, now, 0.025);
    this.tireB.flt.frequency.setTargetAtTime(tireFreq * 1.92, now, tc);
    this.tireB.gain.gain.setTargetAtTime(tireGain * (1 - wet * 0.6) * 0.42, now, 0.025);

    // 2. Rolagem no piso + spray molhado
    const rollGain = onGround ? smoothstep(2, 35, speed) * (0.14 + (player.rumble || 0) * 0.14) : 0;
    this.roll.flt.frequency.setTargetAtTime(lerp(180, 620, clamp01(speed / 65)) + (player.rumble || 0) * 260, now, 0.05);
    this.roll.gain.gain.setTargetAtTime(rollGain, now, 0.04);

    const sprayGain = onGround && wet > 0.05 ? smoothstep(4, 42, speed) * wet * 0.16 : 0;
    this.spray.flt.frequency.setTargetAtTime(lerp(900, 2400, clamp01(speed / 65)), now, 0.05);
    this.spray.gain.gain.setTargetAtTime(sprayGain, now, 0.05);

    // 3. Brita / terra / grama
    const gravelGain = onGround && looseSurf ? smoothstep(1.5, 22, speed) * (0.20 + maxSlip * 0.18) : 0;
    this.gravel.flt.frequency.setTargetAtTime(surf === 3 ? 720 : 1220, now, 0.05);
    this.gravel.gain.gain.setTargetAtTime(gravelGain, now, 0.04);

    // 4. Vento por velocidade
    const windNorm = smoothstep(14, 82, speed);
    const windGain = windNorm * windNorm * 0.24 * (1 - tunnelWet * 0.35);
    this.wind.flt.frequency.setTargetAtTime(lerp(280, 920, windNorm), now, 0.06);
    this.wind.gain.gain.setTargetAtTime(windGain, now, 0.06);

    // 5. Raspão contínuo
    const scrapeAmt = clamp01(player.scraping || 0) * smoothstep(1.5, 16, speed);
    this.scrapeLoop.flt.frequency.setTargetAtTime(lerp(1100, 2900, clamp01(speed / 50)), now, 0.03);
    this.scrapeLoop.gain.gain.setTargetAtTime(scrapeAmt * 0.26, now, 0.025);

    // 6. Nitro contínuo (+ disparo nitro_on na borda de subida)
    const nitroOn = !!player.nitroActive;
    if (nitroOn && !this._prevNitro) this.play('nitro_on', { vol: 0.9 }, camPos, camRight);
    this._prevNitro = nitroOn;
    this.nitroLoop.flt.frequency.setTargetAtTime(lerp(420, 1250, clamp01(speed / 75)), now, 0.04);
    this.nitroLoop.gain.gain.setTargetAtTime(nitroOn ? 0.28 : 0, now, 0.04);

    // 7. Chuva (reduz dentro de túnel)
    const rainGain = rain * 0.15 * (1 - tunnelWet * 0.72);
    this.rainLoop.gain.gain.setTargetAtTime(rainGain, now, 0.08);

    // 8. Helicóptero policial (nível >= 4 em perseguição ativa)
    const heliActive = police && police.state === 'perseguicao' && (police.heat || 0) >= 4;
    if (heliActive) {
      this._heliPhase = (this._heliPhase + dt * 13.5 * TAU) % TAU;
      const thump = 0.55 + 0.45 * Math.sin(this._heliPhase);
      this.heliLoop.gain.gain.setTargetAtTime(0.11 * thump * (1 - tunnelWet * 0.8), now, 0.02);
    } else {
      this.heliLoop.gain.gain.setTargetAtTime(0, now, 0.12);
    }

    // 9. Sirenes de polícia brasileira (wail / yelp / bitonal) nas 2 viaturas mais próximas
    this._updateSirens(dt, police, camPos, camVel, camRight, now);
  }

  _updateSirens(dt, police, camPos, camVel, camRight, now) {
    const units = police?.units;
    const cands = this._sirenCands;
    cands[0].u = null; cands[0].d2 = 1e12;
    cands[1].u = null; cands[1].d2 = 1e12;

    if (units && units.length && camPos) {
      const maxD2 = 240 * 240;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u || !u.siren) continue;
        const dx = u.pos[0] - camPos[0], dy = u.pos[1] - camPos[1], dz = u.pos[2] - camPos[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > maxD2) continue;
        if (d2 < cands[0].d2) {
          cands[1].u = cands[0].u; cands[1].d2 = cands[0].d2;
          cands[0].u = u; cands[0].d2 = d2;
        } else if (d2 < cands[1].d2) {
          cands[1].u = u; cands[1].d2 = d2;
        }
      }
    }

    for (let i = 0; i < this.sirens.length; i++) {
      const s = this.sirens[i];
      const u = cands[i].u;
      if (!u) {
        s.gain.gain.setTargetAtTime(0, now, 0.06);
        s.unitId = -1;
        continue;
      }
      s.unitId = u.id;
      const dist = Math.sqrt(cands[i].d2);
      const invD = dist > 0.01 ? 1 / dist : 0;
      const dx = (u.pos[0] - camPos[0]) * invD;
      const dy = (u.pos[1] - camPos[1]) * invD;
      const dz = (u.pos[2] - camPos[2]) * invD;

      const rvx = (u.vel ? u.vel[0] : 0) - camVel[0];
      const rvy = (u.vel ? u.vel[1] : 0) - camVel[1];
      const rvz = (u.vel ? u.vel[2] : 0) - camVel[2];
      const vRel = clamp(rvx * dx + rvy * dy + rvz * dz, -90, 90);
      const doppler = clamp(SOUND_SPEED / (SOUND_SPEED + vRel), 0.76, 1.32);

      // Padrão de sirene brasileira: alterna wail (4.5s), yelp rápido (3.0s) e bitonal (2.5s)
      s.modeT = (s.modeT + dt) % 10.0;
      let baseFreq;
      if (s.modeT < 4.5) {
        // Wail clássico (varredura lenta 650..1420 Hz)
        s.phase = (s.phase + dt * 0.42) % 1;
        const tri = 1 - Math.abs(s.phase * 2 - 1);
        baseFreq = lerp(650, 1420, tri * tri * (3 - 2 * tri));
      } else if (s.modeT < 7.5) {
        // Yelp urgente (varredura rápida ~2.9 Hz)
        s.phase = (s.phase + dt * 2.9) % 1;
        const tri = 1 - Math.abs(s.phase * 2 - 1);
        baseFreq = lerp(690, 1460, tri);
      } else {
        // Bitonal brasileiro (660 / 880 Hz)
        s.phase = (s.phase + dt * 2.2) % 1;
        baseFreq = s.phase < 0.5 ? 660 : 880;
      }

      const freq = clamp(baseFreq * doppler, 320, 2600);
      const pan = clamp((dx * camRight[0] + dz * camRight[2]) * smoothstep(2, 18, dist), -0.92, 0.92);
      const atten = (1 / (1 + Math.pow(dist / 26, 1.45))) * (1 - smoothstep(180, 240, dist));

      s.osc.frequency.setTargetAtTime(freq, now, 0.015);
      s.flt.frequency.setTargetAtTime(freq * 1.15, now, 0.025);
      s.pan.pan.setTargetAtTime(pan, now, 0.03);
      s.gain.gain.setTargetAtTime(atten * 0.16, now, 0.03);
    }
  }

  get activeVoices() {
    let n = this._activeOneShots;
    // Laços contínuos ativos (conta só os com ganho > 0.002)
    for (let i = 0; i < this._loops.length; i++) if (this._loops[i].gain.gain.value > 0.002) n++;
    for (let i = 0; i < this.sirens.length; i++) if (this.sirens[i].unitId >= 0) n++;
    return n;
  }

  dispose() {
    for (let i = 0; i < this._loops.length; i++) {
      const l = this._loops[i];
      try { l.src.stop(); l.src.disconnect(); l.flt.disconnect(); l.gain.disconnect(); } catch (_) {}
    }
    for (let i = 0; i < this.sirens.length; i++) {
      const s = this.sirens[i];
      try { s.osc.stop(); s.osc.disconnect(); s.flt.disconnect(); s.pan.disconnect(); s.gain.disconnect(); } catch (_) {}
    }
    this._loops.length = 0;
    this.sirens.length = 0;
  }
}
