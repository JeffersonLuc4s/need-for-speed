// Síntese de motores: 16 carros do jogador (ciclos de combustão pré-renderizados por faixa de giro e carga) + pool leve de NPCs com Doppler e espacialização.
// Sem WebAudio/DOM no topo do módulo (seguro para importar no Node).
import { clamp, clamp01, lerp, smoothstep, damp, TAU } from '../core/math.js';
import { CAR_BY_ID } from '../cars/catalog.js';

const SAMPLE_RATE = 44100;
const SOUND_SPEED = 343;
const NPC_MAX_VOICES = 6;
const NPC_MAX_DIST = 185;
const TWO_PI = TAU;

/** Perfis acústicos detalhados por layout + parâmetros do carro (cyl, layout, turbo, rough, pitch). */
export function buildEngineProfile(carId) {
  const car = CAR_BY_ID[carId] || CAR_BY_ID.pardal;
  const e = car.engine || { cyl: 4, layout: 'I', turbo: 0, rough: .4, pitch: 1 };
  const p = car.phys || { idle: 800, redline: 6800, limiter: 7100 };
  const cyl = e.cyl || 4;
  const layout = e.layout || 'I';
  const turbo = e.turbo || 0;
  const rough = e.rough ?? .4;
  const pitch = e.pitch || 1;
  const idle = p.idle || 800;
  const redline = p.redline || 6800;
  const limiter = p.limiter || redline + 300;
  const fireOrder = cyl * 0.5; // ordem de ignição (ciclo 4 tempos: f = rpm/120 * cyl)

  // Assinatura de ordens harmônicas relativa à frequência de virabrequim (order 1 = rpm/60)
  // Cada entrada: [ordem, ampLoad, ampCoast]
  let orders;
  let formants; // [freqHz, Q, gain] — ressonâncias de escape, coletor e admissão
  let camBoostRpm = 0;

  if (layout === 'B' && cyl === 4) {
    // Boxer 4 (WRZ Rali): coletor desigual gera forte pulsação em 1.0, 1.5, 2.0, 2.5
    orders = [
      [0.5, 0.14, 0.22], [1.0, 0.52, 0.62], [1.5, 0.44, 0.48], [2.0, 1.00, 0.78],
      [2.5, 0.34, 0.28], [3.0, 0.38, 0.24], [4.0, 0.48, 0.20], [5.0, 0.18, 0.08],
      [6.0, 0.22, 0.08], [8.0, 0.10, 0.04],
    ];
    formants = [[115 * pitch, 2.1, 1.35], [310 * pitch, 1.7, 1.15], [980 * pitch, 1.5, 0.65]];
  } else if (layout === 'B' && cyl === 6) {
    // Boxer 6 (Falke 93 Turbo): rasgado metálico + arrefecimento/admissão aguda
    orders = [
      [1.0, 0.18, 0.22], [1.5, 0.48, 0.54], [2.0, 0.20, 0.18], [3.0, 1.00, 0.80],
      [4.5, 0.46, 0.32], [6.0, 0.54, 0.24], [7.5, 0.22, 0.09], [9.0, 0.28, 0.08],
      [12.0, 0.12, 0.03],
    ];
    formants = [[145 * pitch, 1.9, 1.15], [480 * pitch, 2.0, 1.25], [1580 * pitch, 1.8, 0.95]];
  } else if (layout === 'I' && cyl === 6) {
    // 6 em linha: suave e cantador (3.0, 6.0, 9.0) + corpo grave no Imperador ou raspado no Adler
    const gritty = rough > 0.55;
    orders = [
      [0.5, gritty ? 0.18 : 0.07, gritty ? 0.24 : 0.10],
      [1.0, gritty ? 0.26 : 0.12, gritty ? 0.30 : 0.15],
      [1.5, gritty ? 0.54 : 0.36, gritty ? 0.58 : 0.42],
      [3.0, 1.00, 0.82],
      [4.5, gritty ? 0.36 : 0.42, 0.26],
      [6.0, gritty ? 0.44 : 0.58, 0.25],
      [7.5, 0.18, 0.08],
      [9.0, gritty ? 0.20 : 0.32, 0.09],
      [12.0, 0.12, 0.03],
    ];
    const hiFreq = carId === 'adler' ? 1320 : carId === 'ryu' ? 1120 : carId === 'kitsune' ? 1200 : 820;
    formants = [
      [(gritty ? 105 : 135) * pitch, 2.0, gritty ? 1.45 : 1.15],
      [(gritty ? 275 : 410) * pitch, 1.8, 1.15],
      [hiFreq * pitch, 1.7, gritty ? 0.55 : 0.88],
    ];
  } else if (layout === 'V' && cyl === 8) {
    const flatPlane = rough < 0.4 && pitch > 1.0;
    if (flatPlane) {
      // V8 virabrequim plano (Aurélia GT, Arauto Zero): agudo exótico limpo
      orders = [
        [1.0, 0.10, 0.12], [2.0, 0.34, 0.40], [4.0, 1.00, 0.80], [6.0, 0.38, 0.24],
        [8.0, 0.62, 0.26], [10.0, 0.22, 0.08], [12.0, 0.34, 0.09], [16.0, 0.14, 0.03],
      ];
      formants = [[165 * pitch, 1.8, 1.0], [540 * pitch, 1.9, 1.2], [1780 * pitch, 1.9, 1.15]];
    } else {
      // V8 cross-plane clássico (Bandeirante, Fantasma, polícia): borbulho 2.0/2.5/3.0/3.5 + 4.0
      orders = [
        [0.5, 0.16, 0.22], [1.0, 0.34, 0.42], [1.5, 0.28, 0.34], [2.0, 0.64, 0.68],
        [2.5, 0.38, 0.42], [3.0, 0.42, 0.38], [3.5, 0.30, 0.26], [4.0, 1.00, 0.78],
        [5.0, 0.26, 0.16], [6.0, 0.34, 0.18], [8.0, 0.44, 0.16], [10.0, 0.15, 0.05],
      ];
      formants = [[92 * pitch, 2.2, 1.55], [245 * pitch, 1.7, 1.25], [760 * pitch, 1.4, 0.65]];
    }
  } else if (layout === 'V' && cyl === 12) {
    // V12 (Fulmine): canto agudo denso em 6.0, 3.0, 9.0, 12.0
    orders = [
      [1.5, 0.16, 0.20], [3.0, 0.52, 0.56], [4.5, 0.24, 0.20], [6.0, 1.00, 0.80],
      [9.0, 0.48, 0.26], [12.0, 0.58, 0.24], [15.0, 0.20, 0.07], [18.0, 0.26, 0.08],
    ];
    formants = [[185 * pitch, 1.8, 0.95], [620 * pitch, 2.0, 1.25], [2050 * pitch, 1.9, 1.2]];
  } else {
    // I4 padrão (Pardal, Caiçara, Civitas, Corisco, Kaze, tráfego)
    const screamer = carId === 'civitas';
    if (screamer) camBoostRpm = 5600;
    orders = [
      [0.5, 0.12 + rough * 0.18, 0.18 + rough * 0.20],
      [1.0, 0.26 + rough * 0.22, 0.34 + rough * 0.22],
      [1.5, 0.14 + rough * 0.16, 0.20 + rough * 0.16],
      [2.0, 1.00, 0.80],
      [3.0, 0.28 + rough * 0.16, 0.22],
      [4.0, screamer ? 0.66 : 0.50, 0.24],
      [5.0, 0.16, 0.08],
      [6.0, screamer ? 0.42 : 0.28, 0.10],
      [8.0, screamer ? 0.26 : 0.14, 0.04],
    ];
    formants = [
      [(screamer ? 150 : 118) * pitch, 1.9, 1.2],
      [(screamer ? 460 : 340) * pitch, 1.7, 1.15],
      [(screamer ? 1520 : 960) * pitch, 1.6, screamer ? 1.05 : 0.72],
    ];
  }

  // 4 faixas de giro cobrindo marcha lenta até o corte com sobreposição suave
  const span = Math.max(2000, redline - idle);
  const bands = [
    Math.round(idle * 1.12),
    Math.round(idle + span * 0.28),
    Math.round(idle + span * 0.62),
    Math.round(redline * 0.95),
  ];

  // Semente determinística por carro para fases harmônicas distintas e reproduzíveis
  let seed = 2166136261;
  for (let i = 0; i < carId.length; i++) seed = Math.imul(seed ^ carId.charCodeAt(i), 16777619);

  return {
    carId, cyl, layout, turbo, rough, pitch, idle, redline, limiter,
    fireOrder, orders, formants, bands, camBoostRpm, seed: seed >>> 0,
    supercharger: carId === 'fantasma' ? 0.55 : 0,
  };
}

/** PRNG local rápido (xorshift32) para síntese de buffer determinística. */
function makeRand(seed) {
  let s = (seed | 0) || 1337;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296); };
}

/** Aplica filtro biquad bandpass/peaking/lowpass em laço periódico (2 passagens = zero clique na emenda). */
function applyPeriodicBiquad(buf, type, freq, Q, gainDb, sr) {
  const n = buf.length;
  const f = clamp(freq, 25, sr * 0.44);
  const w0 = TWO_PI * f / sr;
  const cos = Math.cos(w0), sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.2, Q));
  let b0, b1, b2, a0, a1, a2;
  if (type === 'peaking') {
    const A = Math.pow(10, gainDb / 40);
    b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A;
    a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
  } else if (type === 'lowpass') {
    b0 = (1 - cos) * 0.5; b1 = 1 - cos; b2 = (1 - cos) * 0.5;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else { // highpass
    b0 = (1 + cos) * 0.5; b1 = -(1 + cos); b2 = (1 + cos) * 0.5;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  // Passagem 1: aquece o estado do filtro (1 ciclo completo garante continuidade na emenda)
  const warm = Math.min(n, 6144);
  for (let i = n - warm; i < n; i++) {
    const x0 = buf[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
  }
  // Passagem 2: filtra o buffer inteiro com continuidade perfeita
  for (let i = 0; i < n; i++) {
    const x0 = buf[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
    buf[i] = y0;
  }
}

/**
 * Sintetiza um ciclo contínuo (N ciclos exatos de 4 tempos) em Float32Array para (profile, rpm, loadMode).
 * loadMode: true = plena carga (acelerando), false = freio-motor (aliviando).
 * Garante: harmônicos na frequência exata de ignição (rpm/120*cyl), zero DC, zero clique na emenda, pico controlado.
 */
export function synthesizeEngineLoop(profile, rpm, loadMode = true, sr = SAMPLE_RATE) {
  const fCrank = rpm / 60;
  const fCycle = rpm / 120; // 1 ciclo completo de 4 tempos = 2 voltas do virabrequim
  // Escolhe número inteiro de ciclos (~0.32..0.48 s) para dar textura orgânica sem pesar na memória
  const targetDur = rpm < 2000 ? 0.46 : 0.36;
  const cycles = Math.max(3, Math.round(targetDur * fCycle));
  const n = Math.max(1024, Math.round((cycles / fCycle) * sr));
  const out = new Float32Array(n);

  const rand = makeRand(profile.seed ^ (Math.round(rpm) * 37) ^ (loadMode ? 0x55aa : 0xaa55));
  const rpmNorm = clamp01((rpm - profile.idle) / Math.max(1000, profile.redline - profile.idle));
  const turboDamp = 1 - profile.turbo * 0.22; // turbo amortece levemente os agudos extremos do escape
  const camActive = profile.camBoostRpm > 0 && rpm >= profile.camBoostRpm ? 1 : 0;

  // 1. Síntese aditiva exata por ordens de combustão + variação orgânica entre ciclos
  const orders = profile.orders;
  const phases = new Float32Array(orders.length);
  for (let k = 0; k < orders.length; k++) phases[k] = rand() * TWO_PI;

  // Pré-calcula amplitude efetiva de cada ordem respeitando Nyquist
  const amps = new Float32Array(orders.length);
  const kCycles = new Int32Array(orders.length);
  for (let k = 0; k < orders.length; k++) {
    const ord = orders[k][0];
    const freq = ord * fCrank;
    if (freq >= sr * 0.42) continue;
    let a = loadMode ? orders[k][1] : orders[k][2];
    // Ordens altas crescem com RPM e carga
    if (ord > profile.fireOrder) {
      a *= lerp(0.55, 1.25, rpmNorm) * turboDamp;
      if (camActive && loadMode) a *= 1.38;
    } else if (ord < profile.fireOrder) {
      // Sub-harmônicos e borbulho mais presentes em baixa rotação ou desaceleração
      a *= lerp(1.15, 0.72, rpmNorm) * (0.75 + profile.rough * 0.55);
    }
    // Rolagem suave perto de Nyquist
    const nyqFade = 1 - smoothstep(sr * 0.30, sr * 0.42, freq);
    amps[k] = a * nyqFade;
    // Número inteiro exato de períodos dentro do buffer -> emenda 100% contínua
    kCycles[k] = Math.max(1, Math.round(ord * 2 * cycles));
  }

  // 2. Ruído periódico de fluxo de escape/admissão modulado pelo envelope de ignição
  const noiseBuf = new Float32Array(n);
  let lp = 0;
  const noiseCut = clamp(0.08 + rpmNorm * 0.22, 0.06, 0.35);
  for (let i = 0; i < n; i++) {
    const w = rand() * 2 - 1;
    lp += (w - lp) * noiseCut;
    noiseBuf[i] = lp;
  }
  // Remove salto do filtro no wrap
  for (let i = 0; i < 64; i++) {
    const t = i / 64;
    noiseBuf[i] = lerp(noiseBuf[n - 1], noiseBuf[i], t);
  }

  const fireK = Math.max(1, Math.round(profile.fireOrder * 2 * cycles));
  const noiseAmt = (loadMode ? 0.18 : 0.14) * (0.75 + profile.rough * 0.5) * lerp(0.7, 1.35, rpmNorm);
  const drive = loadMode ? (1.35 + rpmNorm * 0.65 + profile.rough * 0.35) : (0.95 + profile.rough * 0.25);
  const asym = loadMode ? 0.12 : 0.05; // leve assimetria de pressão de combustão -> enriquece harmônicos pares

  const invN = TWO_PI / n;
  for (let i = 0; i < n; i++) {
    const t = i * invN;
    let s = 0;
    for (let k = 0; k < orders.length; k++) {
      const a = amps[k];
      if (a > 0) s += a * Math.sin(kCycles[k] * t + phases[k]);
    }
    // Leve respiração de ciclo (flutter de combustão) — periódica no buffer inteiro
    const flutter = 1 + profile.rough * 0.12 * Math.sin(t * 2 + 0.7) + profile.rough * 0.07 * Math.cos(t * 3);
    // Envelope de fluxo de gás pulsante na taxa de ignição
    const pulseEnv = 0.55 + 0.45 * Math.sin(fireK * t);
    s = s * flutter + noiseBuf[i] * noiseAmt * pulseEnv;
    // Saturação suave assimétrica (simula pressão no coletor sem ceifar)
    out[i] = Math.tanh((s + asym * s * s) * drive);
  }

  // 3. Ressonâncias físicas de escape e admissão (formantes por carro)
  const fm = profile.formants;
  applyPeriodicBiquad(out, 'highpass', Math.max(32, 38 * profile.pitch), 0.707, 0, sr);
  applyPeriodicBiquad(out, 'peaking', fm[0][0], fm[0][1], (loadMode ? 5.5 : 4.0) * fm[0][2], sr);
  applyPeriodicBiquad(out, 'peaking', fm[1][0] * lerp(0.92, 1.12, rpmNorm), fm[1][1], (loadMode ? 4.5 : 2.5) * fm[1][2], sr);
  applyPeriodicBiquad(out, 'peaking', fm[2][0] * lerp(0.90, 1.15, rpmNorm), fm[2][1], (loadMode ? 4.0 : -1.5) * fm[2][2], sr);
  applyPeriodicBiquad(out, 'lowpass', loadMode ? lerp(3200, 6800, rpmNorm) * profile.pitch : lerp(1800, 3800, rpmNorm) * profile.pitch, 0.75, 0, sr);

  // 4. Remoção exata de DC e normalização segura (pico ~0.68 = -3.35 dBFS)
  let mean = 0;
  for (let i = 0; i < n; i++) mean += out[i];
  mean /= n;
  let peak = 1e-6;
  for (let i = 0; i < n; i++) {
    const v = out[i] - mean;
    out[i] = v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }
  const scale = 0.68 / peak;
  for (let i = 0; i < n; i++) out[i] *= scale;

  return out;
}

/** Banco de buffers pré-renderizados em cache por carId (compartilhado entre instâncias). */
export class EngineBank {
  constructor(ctx) {
    this.ctx = ctx;
    this.cache = new Map();
    this.npcCache = new Map();
  }

  /** Prepara os 8 buffers (4 faixas × carga/alívio) de um carro do jogador. */
  getCar(carId) {
    let entry = this.cache.get(carId);
    if (entry) return entry;
    const profile = buildEngineProfile(carId);
    const sr = this.ctx.sampleRate || SAMPLE_RATE;
    const loadBufs = [];
    const coastBufs = [];
    for (let i = 0; i < profile.bands.length; i++) {
      const rpm = profile.bands[i];
      const dL = synthesizeEngineLoop(profile, rpm, true, sr);
      const dC = synthesizeEngineLoop(profile, rpm, false, sr);
      const bL = this.ctx.createBuffer(1, dL.length, sr);
      bL.copyToChannel(dL, 0);
      const bC = this.ctx.createBuffer(1, dC.length, sr);
      bC.copyToChannel(dC, 0);
      loadBufs.push(bL);
      coastBufs.push(bC);
    }
    entry = { profile, loadBufs, coastBufs };
    this.cache.set(carId, entry);
    return entry;
  }

  /** Buffer leve (1 faixa) para veículos NPC por grupo de timbre. */
  getNpc(carId) {
    const car = CAR_BY_ID[carId];
    const e = car?.engine || { cyl: 4, layout: 'I', rough: .4, pitch: 1 };
    const key = e.pitch < 0.55 ? 'heavy'
      : e.cyl >= 12 ? 'v12'
      : e.cyl >= 8 ? (e.rough < 0.4 ? 'v8flat' : 'v8')
      : e.cyl >= 6 ? 'i6'
      : e.layout === 'B' ? 'b4'
      : 'i4';
    let entry = this.npcCache.get(key);
    if (entry) return entry;
    const sampleCar = key === 'heavy' ? 't_truck'
      : key === 'v12' ? 'fulmine'
      : key === 'v8flat' ? 'aurelia'
      : key === 'v8' ? 'bandeirante'
      : key === 'i6' ? 'ryu'
      : key === 'b4' ? 'kaminari'
      : 'pardal';
    const profile = buildEngineProfile(sampleCar);
    const refRpm = key === 'heavy' ? 1800 : 3200;
    const sr = this.ctx.sampleRate || SAMPLE_RATE;
    const data = synthesizeEngineLoop(profile, refRpm, true, sr);
    const buf = this.ctx.createBuffer(1, data.length, sr);
    buf.copyToChannel(data, 0);
    entry = { buf, refRpm, profile };
    this.npcCache.set(key, entry);
    return entry;
  }

  dispose() {
    this.cache.clear();
    this.npcCache.clear();
  }
}

/** Motor completo do jogador: 4 faixas com crossfade por RPM, mistura carga/alívio, filtro dinâmico, corte de giro, turbo e supercharger. */
export class PlayerEngine {
  constructor(ctx, bank, outNode, reverbSend) {
    this.ctx = ctx;
    this.bank = bank;
    this.carId = null;
    this.entry = null;
    this.active = false;
    this.sources = [];
    this.bandGainsL = [];
    this.bandGainsC = [];

    // Cadeia de saída do motor do jogador
    this.toneFilter = ctx.createBiquadFilter();
    this.toneFilter.type = 'lowpass';
    this.toneFilter.frequency.value = 3200;
    this.toneFilter.Q.value = 0.8;

    this.bodyShelf = ctx.createBiquadFilter();
    this.bodyShelf.type = 'lowshelf';
    this.bodyShelf.frequency.value = 180;
    this.bodyShelf.gain.value = 2;

    this.outGain = ctx.createGain();
    this.outGain.gain.value = 0;

    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.45;

    this.toneFilter.connect(this.bodyShelf);
    this.bodyShelf.connect(this.outGain);
    this.outGain.connect(outNode);
    if (reverbSend) {
      this.outGain.connect(this.reverbGain);
      this.reverbGain.connect(reverbSend);
    }

    // Sub-cadeia do turbo / supercharger (assobio contínuo)
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1800;
    this.turboOsc2 = ctx.createOscillator();
    this.turboOsc2.type = 'triangle';
    this.turboOsc2.frequency.value = 3600;
    this.turboFilter = ctx.createBiquadFilter();
    this.turboFilter.type = 'bandpass';
    this.turboFilter.frequency.value = 2800;
    this.turboFilter.Q.value = 3.2;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;

    this.turboOsc.connect(this.turboFilter);
    this.turboOsc2.connect(this.turboFilter);
    this.turboFilter.connect(this.turboGain);
    this.turboGain.connect(outNode);
    this.turboOsc.start();
    this.turboOsc2.start();

    // Estado suavizado interno (zero alocação por quadro)
    this._rpm = 900;
    this._load = 0;
    this._boost = 0;
    this._cutPhase = 0;
    this._shiftDip = 0;
    this._idlePhase = 0;
  }

  /** Carrega/troca o carro do jogador sem cliques e sem vazar nós antigos. */
  setCar(carId) {
    if (this.carId === carId && this.active) return;
    this._stopBands();
    this.carId = carId;
    if (!carId) { this.entry = null; this.active = false; return; }
    const entry = this.bank.getCar(carId);
    this.entry = entry;
    const now = this.ctx.currentTime;
    const n = entry.profile.bands.length;
    for (let i = 0; i < n; i++) {
      const sL = this.ctx.createBufferSource();
      sL.buffer = entry.loadBufs[i];
      sL.loop = true;
      const gL = this.ctx.createGain();
      gL.gain.setValueAtTime(0, now);
      sL.connect(gL);
      gL.connect(this.toneFilter);
      sL.start(now, (i * 0.07) % Math.max(0.05, entry.loadBufs[i].duration));

      const sC = this.ctx.createBufferSource();
      sC.buffer = entry.coastBufs[i];
      sC.loop = true;
      const gC = this.ctx.createGain();
      gC.gain.setValueAtTime(0, now);
      sC.connect(gC);
      gC.connect(this.toneFilter);
      sC.start(now, (i * 0.11) % Math.max(0.05, entry.coastBufs[i].duration));

      this.sources.push(sL, sC);
      this.bandGainsL.push(gL);
      this.bandGainsC.push(gC);
    }
    this.active = true;
  }

  _stopBands() {
    for (let i = 0; i < this.sources.length; i++) {
      try { this.sources[i].stop(); } catch (_) {}
      try { this.sources[i].disconnect(); } catch (_) {}
    }
    for (let i = 0; i < this.bandGainsL.length; i++) {
      try { this.bandGainsL[i].disconnect(); } catch (_) {}
      try { this.bandGainsC[i].disconnect(); } catch (_) {}
    }
    this.sources.length = 0;
    this.bandGainsL.length = 0;
    this.bandGainsC.length = 0;
  }

  /** Pulso de corte momentâneo na troca de marcha. */
  triggerShift() { this._shiftDip = 0.095; }

  /** Atualiza o motor por quadro (zero alocações). */
  update(dt, vehicle, muted) {
    const now = this.ctx.currentTime;
    const tc = 0.025;
    if (muted || !vehicle) {
      this.outGain.gain.setTargetAtTime(0, now, 0.04);
      this.turboGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }
    if (vehicle.carId !== this.carId) this.setCar(vehicle.carId);
    const entry = this.entry;
    if (!entry) return;
    const prof = entry.profile;
    const bands = prof.bands;

    // Suavização de RPM, carga e pressão de turbo
    const targetRpm = clamp(vehicle.rpm || prof.idle, prof.idle * 0.55, prof.limiter * 1.06);
    this._rpm = damp(this._rpm, targetRpm, 38, dt);
    const th = clamp01(vehicle.controls?.throttle ?? 0);
    const rawLoad = vehicle.engineLoad != null ? clamp01(vehicle.engineLoad * 0.55 + th * 0.55) : th;
    this._load = damp(this._load, rawLoad, 18, dt);
    this._boost = damp(this._boost, clamp01(vehicle.boost || 0), 16, dt);

    // Respiração de marcha lenta (idle lope)
    const idleMix = 1 - smoothstep(prof.idle * 1.05, prof.idle * 1.65, this._rpm);
    this._idlePhase = (this._idlePhase + dt * (2.6 + prof.rough * 2.4)) % TWO_PI;
    const lope = 1 + idleMix * prof.rough * 0.14 * Math.sin(this._idlePhase);

    // Corte de giro (picote no limitador)
    const cutting = !!vehicle.limiterCut || this._rpm >= prof.limiter * 0.99;
    let cutMul = 1;
    if (cutting) {
      this._cutPhase = (this._cutPhase + dt * 21) % 1;
      cutMul = this._cutPhase < 0.45 ? 0.16 : 1.0;
    } else {
      this._cutPhase = 0;
    }

    // Queda breve na troca de marcha
    if (this._shiftDip > 0) this._shiftDip = Math.max(0, this._shiftDip - dt);
    const shiftMul = this._shiftDip > 0 ? lerp(0.32, 1, 1 - this._shiftDip / 0.095) : 1;

    // Pesos das 4 faixas de RPM (crossfade contínuo)
    const n = bands.length;
    const rpm = this._rpm * (1 + idleMix * prof.rough * 0.015 * Math.sin(this._idlePhase));
    const loadW = this._load;
    const coastW = 1 - loadW * 0.82;

    for (let i = 0; i < n; i++) {
      let w = 0;
      if (i === 0 && rpm <= bands[0]) w = 1;
      else if (i === n - 1 && rpm >= bands[n - 1]) w = 1;
      else if (i > 0 && rpm >= bands[i - 1] && rpm <= bands[i]) {
        w = smoothstep(bands[i - 1], bands[i], rpm);
      } else if (i < n - 1 && rpm > bands[i] && rpm < bands[i + 1]) {
        w = 1 - smoothstep(bands[i], bands[i + 1], rpm);
      }
      // Equal-power leve para manter energia constante nas transições
      const ew = Math.sqrt(clamp01(w));
      const rate = clamp(rpm / bands[i], 0.38, 2.25);
      const sL = this.sources[i * 2];
      const sC = this.sources[i * 2 + 1];
      sL.playbackRate.setTargetAtTime(rate, now, tc);
      sC.playbackRate.setTargetAtTime(rate, now, tc);
      this.bandGainsL[i].gain.setTargetAtTime(ew * (0.28 + loadW * 0.72), now, tc);
      this.bandGainsC[i].gain.setTargetAtTime(ew * coastW * 0.62, now, tc);
    }

    // Filtro dinâmico (abre no acelerador e em alto giro, fecha no alívio)
    const rpmNorm = clamp01((rpm - prof.idle) / Math.max(1000, prof.redline - prof.idle));
    const cutoff = lerp(1150, 7200, clamp01(rpmNorm * 0.68 + loadW * 0.42)) * clamp(prof.pitch, 0.7, 1.3);
    this.toneFilter.frequency.setTargetAtTime(clamp(cutoff, 450, 11000), now, 0.03);
    this.bodyShelf.gain.setTargetAtTime(lerp(3.5, 0.5, rpmNorm) + loadW * 2.0, now, 0.04);

    // Ganho mestre do motor do jogador (sem saturação)
    const baseGain = lerp(0.36, 0.62, rpmNorm) * lerp(0.76, 1.0, loadW) * lope * cutMul * shiftMul;
    this.outGain.gain.setTargetAtTime(baseGain, now, cutting ? 0.006 : 0.022);

    // Assobio de turbo e/ou supercharger
    const turboAmt = prof.turbo;
    const scAmt = prof.supercharger;
    if (turboAmt > 0.05 || scAmt > 0.05) {
      const whineLevel = Math.max(turboAmt * this._boost, scAmt * (0.2 + rpmNorm * 0.8) * (0.3 + loadW * 0.7));
      const tFreq = scAmt > 0.1
        ? lerp(680, 3400, rpmNorm)
        : lerp(1450, 4800, clamp01(this._boost * 0.75 + rpmNorm * 0.35));
      this.turboOsc.frequency.setTargetAtTime(tFreq, now, 0.03);
      this.turboOsc2.frequency.setTargetAtTime(tFreq * 1.98, now, 0.03);
      this.turboFilter.frequency.setTargetAtTime(clamp(tFreq * 1.15, 600, 7500), now, 0.03);
      this.turboGain.gain.setTargetAtTime(whineLevel * 0.11 * cutMul, now, 0.035);
    } else {
      this.turboGain.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  dispose() {
    this._stopBands();
    try { this.turboOsc.stop(); this.turboOsc2.stop(); } catch (_) {}
    try {
      this.toneFilter.disconnect(); this.bodyShelf.disconnect();
      this.outGain.disconnect(); this.reverbGain.disconnect();
      this.turboOsc.disconnect(); this.turboOsc2.disconnect();
      this.turboFilter.disconnect(); this.turboGain.disconnect();
    } catch (_) {}
  }
}

/** Pool leve de motores de NPCs (rivais, tráfego, polícia) com limite de vozes, pan estéreo e Doppler próprio. */
export class NpcEnginePool {
  constructor(ctx, bank, outNode, reverbSend, maxVoices = NPC_MAX_VOICES) {
    this.ctx = ctx;
    this.bank = bank;
    this.voices = [];
    for (let i = 0; i < maxVoices; i++) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2600;
      const panner = ctx.createStereoPanner();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      filter.connect(panner);
      panner.connect(gain);
      gain.connect(outNode);
      if (reverbSend) gain.connect(reverbSend);
      this.voices.push({
        vehId: -1, carKey: null, src: null, refRpm: 3000,
        filter, panner, gain, rate: 1,
      });
    }
    // Lista reutilizável para seleção dos mais próximos sem alocar por quadro
    this._cands = Array.from({ length: 16 }, () => ({ v: null, d2: 0 }));
    this._used = new Uint8Array(maxVoices);
  }

  _assign(voice, v, now) {
    const entry = this.bank.getNpc(v.carId);
    if (voice.src && voice.carKey === entry.buf) {
      voice.vehId = v.id;
      voice.refRpm = entry.refRpm;
      return;
    }
    if (voice.src) {
      try { voice.src.stop(); } catch (_) {}
      try { voice.src.disconnect(); } catch (_) {}
    }
    const src = this.ctx.createBufferSource();
    src.buffer = entry.buf;
    src.loop = true;
    src.connect(voice.filter);
    src.start(now, (v.id * 0.13) % Math.max(0.05, entry.buf.duration));
    voice.src = src;
    voice.carKey = entry.buf;
    voice.vehId = v.id;
    voice.refRpm = entry.refRpm;
  }

  update(dt, vehicles, player, camPos, camVel, camRight, muted) {
    const now = this.ctx.currentTime;
    const voices = this.voices;
    if (muted || !vehicles || !vehicles.length) {
      for (let i = 0; i < voices.length; i++) {
        voices[i].gain.gain.setTargetAtTime(0, now, 0.04);
      }
      return;
    }

    // Seleciona os N veículos mais próximos (excluindo o jogador) sem alocar
    const maxD2 = NPC_MAX_DIST * NPC_MAX_DIST;
    const cands = this._cands;
    let count = 0;
    const cx = camPos[0], cy = camPos[1], cz = camPos[2];

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v || v === player || v.isPlayer) continue;
      const dx = v.pos[0] - cx, dy = v.pos[1] - cy, dz = v.pos[2] - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > maxD2) continue;
      if (count < voices.length) {
        cands[count].v = v; cands[count].d2 = d2; count++;
      } else {
        // Substitui o mais distante se este for mais próximo
        let worst = 0;
        for (let j = 1; j < count; j++) if (cands[j].d2 > cands[worst].d2) worst = j;
        if (d2 < cands[worst].d2) { cands[worst].v = v; cands[worst].d2 = d2; }
      }
    }

    this._used.fill(0);
    // 1a passada: mantém vozes já atribuídas ao mesmo veículo (evita trocas)
    for (let c = 0; c < count; c++) {
      const v = cands[c].v;
      let vi = -1;
      for (let j = 0; j < voices.length; j++) {
        if (!this._used[j] && voices[j].vehId === v.id) { vi = j; break; }
      }
      if (vi >= 0) {
        this._used[vi] = 1;
        this._updateVoice(voices[vi], v, cands[c].d2, camPos, camVel, camRight, dt, now);
        cands[c].v = null;
      }
    }
    // 2a passada: atribui vozes livres aos novos veículos próximos
    for (let c = 0; c < count; c++) {
      const v = cands[c].v;
      if (!v) continue;
      let vi = -1;
      for (let j = 0; j < voices.length; j++) {
        if (!this._used[j]) { vi = j; break; }
      }
      if (vi < 0) break;
      this._used[vi] = 1;
      this._assign(voices[vi], v, now);
      this._updateVoice(voices[vi], v, cands[c].d2, camPos, camVel, camRight, dt, now);
    }
    // Silencia vozes ociosas
    for (let j = 0; j < voices.length; j++) {
      if (!this._used[j]) {
        voices[j].gain.gain.setTargetAtTime(0, now, 0.05);
        voices[j].vehId = -1;
      }
    }
  }

  _updateVoice(voice, v, d2, camPos, camVel, camRight, dt, now) {
    const dist = Math.sqrt(d2);
    const invD = dist > 0.01 ? 1 / dist : 0;
    const dx = (v.pos[0] - camPos[0]) * invD;
    const dy = (v.pos[1] - camPos[1]) * invD;
    const dz = (v.pos[2] - camPos[2]) * invD;

    // Doppler próprio: v_rel > 0 afastando (pitch cai), v_rel < 0 aproximando (pitch sobe)
    const rvx = (v.vel ? v.vel[0] : 0) - camVel[0];
    const rvy = (v.vel ? v.vel[1] : 0) - camVel[1];
    const rvz = (v.vel ? v.vel[2] : 0) - camVel[2];
    const vRel = clamp(rvx * dx + rvy * dy + rvz * dz, -95, 95);
    const doppler = clamp(SOUND_SPEED / (SOUND_SPEED + vRel), 0.72, 1.38);

    const rpm = clamp(v.rpm || 1200, 650, 9200);
    const targetRate = clamp((rpm / voice.refRpm) * doppler, 0.35, 2.4);
    voice.rate = damp(voice.rate, targetRate, 20, dt);

    // Pan estéreo pelo vetor direita da câmera
    const pan = clamp((dx * camRight[0] + dz * camRight[2]) * smoothstep(2, 14, dist), -0.92, 0.92);

    // Atenuação por distância + papel (rivais/polícia ligeiramente mais presentes que tráfego)
    const refD = v.kind === 'traffic' ? 11 : 16;
    const roleMul = v.kind === 'traffic' ? 0.17 : 0.28;
    const atten = (1 / (1 + Math.pow(dist / refD, 1.55))) * (1 - smoothstep(NPC_MAX_DIST * 0.72, NPC_MAX_DIST, dist));
    const cutoff = lerp(4200, 650, clamp01(dist / NPC_MAX_DIST));

    if (voice.src) voice.src.playbackRate.setTargetAtTime(voice.rate, now, 0.03);
    voice.filter.frequency.setTargetAtTime(cutoff, now, 0.04);
    voice.panner.pan.setTargetAtTime(pan, now, 0.03);
    voice.gain.gain.setTargetAtTime(atten * roleMul, now, 0.035);
  }

  get activeVoices() {
    let n = 0;
    for (let i = 0; i < this.voices.length; i++) if (this.voices[i].vehId >= 0) n++;
    return n;
  }

  dispose() {
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (v.src) { try { v.src.stop(); v.src.disconnect(); } catch (_) {} }
      try { v.filter.disconnect(); v.panner.disconnect(); v.gain.disconnect(); } catch (_) {}
    }
    this.voices.length = 0;
  }
}
