// Motor de síntese musical, bancos de percussão pré-renderizados, barramentos de efeitos e teoria musical.
// Zero uso de DOM/WebAudio no topo do módulo (importável no Node).

export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  pentMinor: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_MAP = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4,
  F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function noteToMidi(str) {
  if (typeof str === 'number') return str;
  const m = /^([A-G][#b]?)(-?\d)$/.exec(str);
  if (!m) return 60;
  return (parseInt(m[2], 10) + 1) * 12 + NOTE_MAP[m[1]];
}

export function rootName(rootPc, scale = 'minor') {
  const n = NOTE_NAMES[((rootPc % 12) + 12) % 12];
  const suf = scale === 'major' ? 'M' : scale === 'mixolydian' ? ' Mix' : scale === 'dorian' ? ' Dór' : scale === 'phrygian' ? ' Fríg' : 'm';
  return `${n}${suf}`;
}

export function degreeToMidi(rootPc, scaleName, degree, octave = 3) {
  const sc = SCALES[scaleName] || SCALES.minor;
  const len = sc.length;
  const octShift = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  return (octave + 1 + octShift) * 12 + ((rootPc % 12) + 12) % 12 + sc[idx];
}

export function isInScale(midi, rootPc, scaleName) {
  const sc = SCALES[scaleName] || SCALES.minor;
  const pc = ((Math.round(midi) - rootPc) % 12 + 12) % 12;
  return sc.includes(pc);
}

// PRNG local determinístico para geração de buffers (ruído de bateria e reverb) sem depender de Math.random
function makeNoiseRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 * 2 - 1;
  };
}

function removeDCAndFade(data, fadeInSamples = 16, fadeOutSamples = 64) {
  const n = data.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += data[i];
  const mean = sum / n;
  for (let i = 0; i < n; i++) data[i] -= mean;
  const fi = Math.min(fadeInSamples, n >> 1);
  for (let i = 0; i < fi; i++) data[i] *= i / fi;
  const fo = Math.min(fadeOutSamples, n >> 1);
  for (let i = 0; i < fo; i++) data[n - 1 - i] *= i / fo;
}

function makeMonoBuffer(ctx, dur, fillFn) {
  const sr = ctx.sampleRate;
  const len = Math.max(64, Math.floor(dur * sr));
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  fillFn(d, sr);
  removeDCAndFade(d, 8, Math.min(128, len >> 2));
  return buf;
}

function makeStereoBuffer(ctx, dur, fillFn) {
  const sr = ctx.sampleRate;
  const len = Math.max(64, Math.floor(dur * sr));
  const buf = ctx.createBuffer(2, len, sr);
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(1);
  fillFn(l, r, sr);
  removeDCAndFade(l, 16, Math.min(256, len >> 2));
  removeDCAndFade(r, 16, Math.min(256, len >> 2));
  return buf;
}

function makeDistortionCurve(amount = 28) {
  const n = 512;
  const curve = new Float32Array(n);
  const k = amount * 0.14;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    // Saturação centrada em zero (sem injetar DC)
    curve[i] = Math.tanh(x * k) / norm;
  }
  return curve;
}

function makeSoftClipCurve(drive = 1.45) {
  const n = 512;
  const curve = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

// Pré-renderiza toda a bateria, percussão, impulsos de reverb e curvas de waveshaper
export function createSoundBank(ctx) {
  const rnd = makeNoiseRng(20040519);

  // Bumbos
  const kickPunch = makeMonoBuffer(ctx, 0.36, (d, sr) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const f = 48 + 145 * Math.exp(-t * 38);
      ph += (2 * Math.PI * f) / sr;
      const body = Math.sin(ph) * Math.exp(-t * 9.5);
      const click = Math.sin(2 * Math.PI * 2600 * t) * Math.exp(-t * 220) * 0.35 + rnd() * Math.exp(-t * 180) * 0.22;
      d[i] = Math.tanh((body + click) * 1.45) * 0.92;
    }
  });

  const kickSub = makeMonoBuffer(ctx, 0.48, (d, sr) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const f = 42 + 95 * Math.exp(-t * 28);
      ph += (2 * Math.PI * f) / sr;
      const body = Math.sin(ph) * Math.exp(-t * 5.8);
      const click = Math.sin(2 * Math.PI * 1200 * t) * Math.exp(-t * 160) * 0.18;
      d[i] = Math.tanh((body + click) * 1.25) * 0.9;
    }
  });

  const kickDnB = makeMonoBuffer(ctx, 0.24, (d, sr) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const f = 56 + 170 * Math.exp(-t * 52);
      ph += (2 * Math.PI * f) / sr;
      const body = Math.sin(ph) * Math.exp(-t * 15);
      const snap = rnd() * Math.exp(-t * 210) * 0.28;
      d[i] = Math.tanh((body + snap) * 1.55) * 0.9;
    }
  });

  const kickFunk = makeMonoBuffer(ctx, 0.34, (d, sr) => {
    // Tamborzão carioca: grave redondo + pele estalada
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const f = 54 + 125 * Math.exp(-t * 32);
      ph += (2 * Math.PI * f) / sr;
      const body = Math.sin(ph) * Math.exp(-t * 8.2);
      const skin = Math.sin(2 * Math.PI * 320 * t) * Math.exp(-t * 48) * 0.36;
      const slap = rnd() * Math.exp(-t * 140) * 0.22;
      d[i] = Math.tanh((body + skin + slap) * 1.4) * 0.9;
    }
  });

  // Caixas e palmas
  const snareCrack = makeMonoBuffer(ctx, 0.28, (d, sr) => {
    let lp = 0;
    let hp = 0;
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const f = 175 + 90 * Math.exp(-t * 45);
      ph += (2 * Math.PI * f) / sr;
      const tone = Math.sin(ph) * Math.exp(-t * 18) * 0.65;
      const n = rnd();
      lp += 0.32 * (n - lp);
      hp = n - lp * 0.5;
      const wire = hp * Math.exp(-t * 14) * 0.72;
      d[i] = Math.tanh((tone + wire) * 1.35) * 0.85;
    }
  });

  const snareDnB = makeMonoBuffer(ctx, 0.2, (d, sr) => {
    let lp = 0;
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const f = 215 + 110 * Math.exp(-t * 60);
      ph += (2 * Math.PI * f) / sr;
      const tone = Math.sin(ph) * Math.exp(-t * 24) * 0.72;
      const n = rnd();
      lp += 0.24 * (n - lp);
      const wire = (n - lp * 0.65) * Math.exp(-t * 19) * 0.68;
      d[i] = Math.tanh((tone + wire) * 1.45) * 0.86;
    }
  });

  const snareTight = makeMonoBuffer(ctx, 0.17, (d, sr) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const tone = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 28) * 0.5;
      const n = rnd();
      lp += 0.28 * (n - lp);
      const wire = (n - lp * 0.55) * Math.exp(-t * 24) * 0.75;
      d[i] = Math.tanh((tone + wire) * 1.3) * 0.82;
    }
  });

  const clap = makeMonoBuffer(ctx, 0.26, (d, sr) => {
    let bp1 = 0;
    let bp2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const n = rnd();
      // Bandpass simples centrado nos médios (~1.3 kHz)
      bp1 += 0.22 * (n - bp1);
      bp2 += 0.08 * (bp1 - bp2);
      const mid = bp1 - bp2;
      const burst =
        Math.exp(-Math.pow((t - 0.004) / 0.003, 2)) +
        0.85 * Math.exp(-Math.pow((t - 0.014) / 0.0035, 2)) +
        0.75 * Math.exp(-Math.pow((t - 0.024) / 0.004, 2)) +
        0.7 * (t > 0.022 ? Math.exp(-(t - 0.022) * 14) : 0);
      d[i] = Math.tanh(mid * burst * 3.8) * 0.8;
    }
  });

  const rim = makeMonoBuffer(ctx, 0.08, (d, sr) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const s = (Math.sin(2 * Math.PI * 520 * t) + 0.65 * Math.sin(2 * Math.PI * 1480 * t)) * Math.exp(-t * 70);
      d[i] = Math.tanh(s * 1.5) * 0.78;
    }
  });

  // Pratos metálicos (6 parciais inarmônicos + ruído agudo)
  const metalRatios = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
  const makeHat = (dur, decay, toneAmt) => makeMonoBuffer(ctx, dur, (d, sr) => {
    let prev = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      let m = 0;
      for (let k = 0; k < metalRatios.length; k++) {
        m += Math.sign(Math.sin(2 * Math.PI * metalRatios[k] * 11 * t));
      }
      const raw = (m / metalRatios.length) * toneAmt + rnd() * (1 - toneAmt);
      const hp = raw - prev * 0.88;
      prev = raw;
      d[i] = hp * Math.exp(-t * decay) * 0.58;
    }
  });

  const hatC = makeHat(0.065, 58, 0.35);
  const hatO = makeHat(0.32, 9.5, 0.42);
  const ride = makeHat(0.55, 5.2, 0.62);
  const crash = makeHat(1.1, 2.8, 0.35);

  // Percussão brasileira e efeitos
  const shaker = makeMonoBuffer(ctx, 0.075, (d, sr) => {
    let prev = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const n = rnd();
      const hp = n - prev * 0.82;
      prev = n;
      const env = Math.sin(Math.min(1, t / 0.018) * Math.PI * 0.5) * Math.exp(-t * 42);
      d[i] = hp * env * 0.52;
    }
  });

  const makeAgogo = (f0) => makeMonoBuffer(ctx, 0.24, (d, sr) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const s =
        Math.sin(2 * Math.PI * f0 * t) * Math.exp(-t * 13) +
        0.48 * Math.sin(2 * Math.PI * f0 * 2.41 * t) * Math.exp(-t * 24) +
        0.22 * Math.sin(2 * Math.PI * f0 * 3.92 * t) * Math.exp(-t * 36);
      d[i] = Math.tanh(s * 1.1) * 0.72;
    }
  });
  const agogoHi = makeAgogo(960);
  const agogoLo = makeAgogo(720);

  const atabaque = makeMonoBuffer(ctx, 0.3, (d, sr) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const f = 148 + 72 * Math.exp(-t * 26);
      ph += (2 * Math.PI * f) / sr;
      const skin = Math.sin(ph) * Math.exp(-t * 11) + 0.32 * Math.sin(ph * 1.58) * Math.exp(-t * 20);
      const slap = rnd() * Math.exp(-t * 120) * 0.25;
      d[i] = Math.tanh((skin + slap) * 1.25) * 0.82;
    }
  });

  const scratch = makeMonoBuffer(ctx, 0.22, (d, sr) => {
    let ph = 0;
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const u = t / 0.22;
      // Movimento de vinil ida e volta
      const speed = Math.sin(u * Math.PI * 2);
      const f = 220 + Math.abs(speed) * 680;
      ph += (2 * Math.PI * f * (speed >= 0 ? 1 : -1)) / sr;
      const sig = Math.sin(ph) * 0.65 + Math.sin(ph * 2.5) * 0.3 + rnd() * 0.15;
      lp += 0.35 * (sig - lp);
      const env = Math.sin(u * Math.PI) * (0.35 + 0.65 * Math.abs(speed));
      d[i] = Math.tanh(lp * 1.8) * env * 0.7;
    }
  });

  // Impulso de reverb estéreo (sala/plate limpo, 0.95 s, sem DC)
  const reverbIR = makeStereoBuffer(ctx, 0.95, (l, r, sr) => {
    let lpL = 0;
    let lpR = 0;
    const pre = Math.floor(0.014 * sr);
    for (let i = pre; i < l.length; i++) {
      const t = (i - pre) / sr;
      const env = Math.exp(-t * 4.4) * (1 - Math.exp(-t * 70));
      const alpha = Math.max(0.1, 0.52 * Math.exp(-t * 1.2));
      lpL += alpha * (rnd() - lpL);
      lpR += alpha * (rnd() - lpR);
      l[i] = lpL * env * 0.62;
      r[i] = lpR * env * 0.62;
    }
  });

  return {
    drums: {
      kick: kickPunch,
      kickPunch,
      kickSub,
      kickDnB,
      kickFunk,
      snare: snareCrack,
      snareCrack,
      snareDnB,
      snareTight,
      clap,
      rim,
      hatC,
      hatO,
      ride,
      crash,
      shaker,
      agogoHi,
      agogoLo,
      atabaque,
      scratch,
    },
    reverbIR,
    distCurve: makeDistortionCurve(34),
    overdriveCurve: makeDistortionCurve(16),
    tapeCurve: makeSoftClipCurve(1.22),
  };
}

// Cria o barramento de efeitos da música: sidechain, EQ de equilíbrio, filtro adaptativo, delay, reverb, saturação, DC blocker e limiter
export function createMusicBus(ctx, outputNode, bank, bpm = 128) {
  const dryIn = ctx.createGain();
  dryIn.gain.value = 0.62;
  const sidechainIn = ctx.createGain();
  sidechainIn.gain.value = 0.62;
  const sidechainGain = ctx.createGain();

  // EQ de masterização para equilíbrio espectral limpo (sem lama nos graves, brilho nos médios-agudos)
  const lowShelf = ctx.createBiquadFilter();
  lowShelf.type = 'lowshelf';
  lowShelf.frequency.value = 180;
  lowShelf.gain.value = -4.5;

  const midPresence = ctx.createBiquadFilter();
  midPresence.type = 'peaking';
  midPresence.frequency.value = 1400;
  midPresence.Q.value = 0.85;
  midPresence.gain.value = 2.5;

  const highShelf = ctx.createBiquadFilter();
  highShelf.type = 'highshelf';
  highShelf.frequency.value = 2800;
  highShelf.gain.value = 4.2;

  const toneFilter = ctx.createBiquadFilter();
  toneFilter.type = 'lowpass';
  toneFilter.frequency.value = 16000;
  toneFilter.Q.value = 0.72;

  const saturator = ctx.createWaveShaper();
  saturator.curve = bank.tapeCurve;
  saturator.oversample = 'none';

  // DC blocker pós-saturação (remove qualquer componente DC e sub-lama < 30 Hz)
  const hpFilter = ctx.createBiquadFilter();
  hpFilter.type = 'highpass';
  hpFilter.frequency.value = 30;
  hpFilter.Q.value = 0.707;

  // Compressor atuando como limiter transparente abaixo de -1.2 dBFS
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4.0;
  limiter.knee.value = 5;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.11;

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.82;

  const fadeGain = ctx.createGain();
  fadeGain.gain.value = 1.0;

  // Delay sincronizado ao andamento (colcheia pontuada)
  const delaySend = ctx.createGain();
  delaySend.gain.value = 0.22;
  const delayNode = ctx.createDelay(1.5);
  delayNode.delayTime.value = Math.min(1.2, (60 / bpm) * 0.75);
  const delayFb = ctx.createGain();
  delayFb.gain.value = 0.32;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 2800;
  delaySend.connect(delayNode);
  delayNode.connect(delayFilter);
  delayFilter.connect(delayFb);
  delayFb.connect(delayNode);
  delayFilter.connect(toneFilter);

  // Reverb convolvido
  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 0.2;
  const reverbHp = ctx.createBiquadFilter();
  reverbHp.type = 'highpass';
  reverbHp.frequency.value = 300;
  const convolver = ctx.createConvolver();
  convolver.buffer = bank.reverbIR;
  reverbSend.connect(reverbHp);
  reverbHp.connect(convolver);
  convolver.connect(toneFilter);

  // Cadeia principal: entrada -> EQ -> filtro adaptativo -> saturator -> DC blocker -> limiter -> ganho -> saída
  sidechainIn.connect(sidechainGain);
  sidechainGain.connect(lowShelf);
  dryIn.connect(lowShelf);
  lowShelf.connect(midPresence);
  midPresence.connect(highShelf);
  highShelf.connect(toneFilter);
  toneFilter.connect(saturator);
  saturator.connect(hpFilter);
  hpFilter.connect(limiter);
  limiter.connect(masterGain);
  masterGain.connect(fadeGain);
  if (outputNode) fadeGain.connect(outputNode);

  return {
    dryIn,
    sidechainIn,
    sidechainGain,
    toneFilter,
    delaySend,
    delayNode,
    reverbSend,
    masterGain,
    fadeGain,
    setBpm(newBpm) {
      delayNode.delayTime.value = Math.min(1.2, (60 / newBpm) * 0.75);
    },
    triggerSidechain(time, depth = 0.42, release = 0.16) {
      const g = sidechainGain.gain;
      const floor = Math.max(0.22, 1 - depth);
      g.cancelScheduledValues(time);
      g.setValueAtTime(1.0, time);
      g.linearRampToValueAtTime(floor, time + 0.008);
      g.exponentialRampToValueAtTime(1.0, time + release);
    },
    setIntensity(v, now) {
      const clamped = Math.max(0, Math.min(1, v));
      const freq = 3400 * Math.pow(18000 / 3400, clamped);
      if (now !== undefined && toneFilter.frequency.setTargetAtTime) {
        toneFilter.frequency.setTargetAtTime(freq, now, 0.18);
      } else {
        toneFilter.frequency.value = freq;
      }
    },
    dispose() {
      const nodes = [
        dryIn, sidechainIn, sidechainGain, lowShelf, midPresence, highShelf,
        toneFilter, saturator, hpFilter, limiter, masterGain, fadeGain,
        delaySend, delayNode, delayFb, delayFilter,
        reverbSend, reverbHp, convolver,
      ];
      for (const n of nodes) {
        try { n.disconnect(); } catch { /* já desconectado */ }
      }
    },
  };
}

// Controlador de polifonia e limpeza garantida de nós
export class VoiceAllocator {
  constructor(maxVoices = 48) {
    this.maxVoices = maxVoices;
    this.active = 0;
    this.peak = 0;
    this.totalScheduled = 0;
    this.dropped = 0;
  }

  acquire(cost = 1) {
    if (this.active + cost > this.maxVoices) {
      this.dropped++;
      return false;
    }
    this.active += cost;
    this.totalScheduled++;
    if (this.active > this.peak) this.peak = this.active;
    return true;
  }

  release(cost = 1) {
    this.active = Math.max(0, this.active - cost);
  }
}

function connectOut(node, bus, opts) {
  const dest = opts?.sidechain ? bus.sidechainIn : bus.dryIn;
  node.connect(dest);
  if (opts?.delay > 0) {
    const g = node.context.createGain();
    g.gain.value = opts.delay;
    node.connect(g);
    g.connect(bus.delaySend);
    return g;
  }
  return null;
}

function attachReverb(node, bus, opts) {
  if (opts?.reverb > 0) {
    const g = node.context.createGain();
    g.gain.value = opts.reverb;
    node.connect(g);
    g.connect(bus.reverbSend);
    return g;
  }
  return null;
}

function autoCleanup(source, nodesToDisconnect, alloc, cost) {
  source.onended = () => {
    for (let i = 0; i < nodesToDisconnect.length; i++) {
      const n = nodesToDisconnect[i];
      if (n) {
        try { n.disconnect(); } catch { /* ok */ }
      }
    }
    alloc.release(cost);
  };
}

// Dispara uma voz de instrumento no tempo exato `time`
export function playVoice(ctx, bank, bus, alloc, inst, time, dur, midi, vel = 0.8, opts = {}) {
  const v = Math.max(0.02, Math.min(1.2, vel));
  const d = Math.max(0.03, dur);

  // 1. Bateria e percussão pré-renderizada
  const drumBuf = bank.drums[inst];
  if (drumBuf) {
    if (!alloc.acquire(1)) return;
    const src = ctx.createBufferSource();
    src.buffer = drumBuf;
    const pitchJitter = opts.pitch || 1;
    src.playbackRate.setValueAtTime(pitchJitter, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(v * (opts.gain ?? 0.85), time);

    src.connect(g);
    const dg = connectOut(g, bus, opts);
    const rg = attachReverb(g, bus, opts);
    src.start(time);
    autoCleanup(src, [src, g, dg, rg], alloc, 1);
    return;
  }

  const freq = midiToFreq(midi);

  // 2. Baixo Sub (limpo e firme)
  if (inst === 'sub') {
    if (!alloc.acquire(1)) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    if (opts.glideFrom) {
      osc.frequency.setValueAtTime(midiToFreq(opts.glideFrom), time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + Math.min(0.09, d * 0.4));
    }
    const sub2 = ctx.createOscillator();
    sub2.type = 'triangle';
    sub2.frequency.setValueAtTime(freq * 2, time);
    const g2 = ctx.createGain();
    g2.gain.value = 0.14;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.42);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.012);
    env.gain.setValueAtTime(peak * 0.88, time + Math.max(0.02, d - 0.04));
    env.gain.exponentialRampToValueAtTime(0.0001, time + d + 0.03);

    osc.connect(env);
    sub2.connect(g2);
    g2.connect(env);
    const dg = connectOut(env, bus, opts);
    osc.start(time);
    sub2.start(time);
    osc.stop(time + d + 0.04);
    sub2.stop(time + d + 0.04);
    autoCleanup(osc, [osc, sub2, g2, env, dg], alloc, 1);
    return;
  }

  // 3. Baixo Reese (DnB / Chefe / Perseguição)
  if (inst === 'reese') {
    if (!alloc.acquire(2)) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq, time);
    o1.detune.setValueAtTime(-11, time);
    o2.detune.setValueAtTime(11, time);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    const baseCut = opts.cutoff || 380;
    flt.frequency.setValueAtTime(baseCut * 2.1, time);
    flt.frequency.exponentialRampToValueAtTime(baseCut, time + Math.min(0.28, d));
    flt.Q.value = opts.q || 3.2;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.28);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.015);
    env.gain.setValueAtTime(peak * 0.82, time + Math.max(0.02, d - 0.04));
    env.gain.exponentialRampToValueAtTime(0.0001, time + d + 0.05);

    o1.connect(flt);
    o2.connect(flt);
    flt.connect(env);
    const dg = connectOut(env, bus, opts);
    o1.start(time);
    o2.start(time);
    o1.stop(time + d + 0.06);
    o2.stop(time + d + 0.06);
    autoCleanup(o1, [o1, o2, flt, env, dg], alloc, 2);
    return;
  }

  // 4. Baixo Acid 303 (Techno / Electro / Big Beat)
  if (inst === 'acid303') {
    if (!alloc.acquire(1)) return;
    const osc = ctx.createOscillator();
    osc.type = opts.wave || 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    const accent = v > 0.88 ? 1.7 : 1.0;
    const topCut = Math.min(5200, (opts.cutoff || 1400) * accent);
    flt.frequency.setValueAtTime(topCut, time);
    flt.frequency.exponentialRampToValueAtTime(220, time + Math.min(0.22, d * 0.85));
    flt.Q.value = opts.q || 7.5;

    const shaper = ctx.createWaveShaper();
    shaper.curve = bank.overdriveCurve;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.27);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.006);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.25), time + d);
    env.gain.exponentialRampToValueAtTime(0.0001, time + d + 0.03);

    osc.connect(flt);
    flt.connect(shaper);
    shaper.connect(env);
    const dg = connectOut(env, bus, opts);
    osc.start(time);
    osc.stop(time + d + 0.04);
    autoCleanup(osc, [osc, flt, shaper, env, dg], alloc, 1);
    return;
  }

  // 5. Baixo Slap (Samba-rock / Hip-hop / Funk)
  if (inst === 'slap') {
    if (!alloc.acquire(2)) return;
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(freq, time);
    const o2 = ctx.createOscillator();
    o2.type = 'sawtooth';
    o2.frequency.setValueAtTime(freq * 2, time);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(2600, time);
    flt.frequency.exponentialRampToValueAtTime(340, time + 0.11);
    flt.Q.value = 2.4;

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.45, time);
    g2.gain.exponentialRampToValueAtTime(0.04, time + 0.08);

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.38);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.004);
    env.gain.exponentialRampToValueAtTime(peak * 0.45, time + 0.07);
    env.gain.exponentialRampToValueAtTime(0.0001, time + d + 0.03);

    o1.connect(flt);
    o2.connect(g2);
    g2.connect(flt);
    flt.connect(env);
    const dg = connectOut(env, bus, opts);
    o1.start(time);
    o2.start(time);
    o1.stop(time + d + 0.04);
    o2.stop(time + d + 0.04);
    autoCleanup(o1, [o1, o2, g2, flt, env, dg], alloc, 2);
    return;
  }

  // 6. Guitarra distorcida e Palm Mute (Rock Industrial / Chefe / Arrancada)
  if (inst === 'guitar' || inst === 'guitarMute') {
    const isMute = inst === 'guitarMute';
    const power = opts.power !== false;
    if (!alloc.acquire(power ? 2 : 1)) return;
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    let o2 = null;
    if (power) {
      o2 = ctx.createOscillator();
      o2.type = 'sawtooth';
      o2.frequency.setValueAtTime(freq * 1.4983, time); // 5ª justa
      o2.detune.setValueAtTime(4, time);
    }

    const shaper = ctx.createWaveShaper();
    shaper.curve = bank.distCurve;

    // Simulação de gabinete 4x12 (corta sub-lama e agudos ásperos, realça médios)
    const cabHp = ctx.createBiquadFilter();
    cabHp.type = 'highpass';
    cabHp.frequency.value = 110;
    const cabLp = ctx.createBiquadFilter();
    cabLp.type = 'lowpass';
    cabLp.frequency.setValueAtTime(isMute ? 1550 : 3400, time);
    if (isMute) {
      cabLp.frequency.exponentialRampToValueAtTime(480, time + Math.min(0.11, d));
    }
    cabLp.Q.value = isMute ? 2.2 : 1.4;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? (isMute ? 0.24 : 0.21));
    const noteDur = isMute ? Math.min(d, 0.14) : d;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.005);
    if (isMute) {
      env.gain.exponentialRampToValueAtTime(0.0001, time + noteDur + 0.02);
    } else {
      env.gain.setValueAtTime(peak * 0.85, time + Math.max(0.02, noteDur - 0.03));
      env.gain.exponentialRampToValueAtTime(0.0001, time + noteDur + 0.05);
    }

    o1.connect(shaper);
    if (o2) o2.connect(shaper);
    shaper.connect(cabHp);
    cabHp.connect(cabLp);
    cabLp.connect(env);
    const dg = connectOut(env, bus, opts);
    const rg = attachReverb(env, bus, opts);
    o1.start(time);
    if (o2) o2.start(time);
    o1.stop(time + noteDur + 0.06);
    if (o2) o2.stop(time + noteDur + 0.06);
    autoCleanup(o1, [o1, o2, shaper, cabHp, cabLp, env, dg, rg], alloc, power ? 2 : 1);
    return;
  }

  // 7. Pad atmosférico
  if (inst === 'pad') {
    if (!alloc.acquire(2)) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq, time);
    o1.detune.setValueAtTime(-8, time);
    o2.detune.setValueAtTime(8, time);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(opts.cutoff || 1450, time);
    flt.Q.value = 1.1;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.16);
    const atk = Math.min(0.28, d * 0.35);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + atk);
    env.gain.setValueAtTime(peak * 0.85, time + Math.max(atk + 0.02, d - 0.12));
    env.gain.exponentialRampToValueAtTime(0.0001, time + d + 0.25);

    o1.connect(flt);
    o2.connect(flt);
    flt.connect(env);
    const dg = connectOut(env, bus, opts);
    const rg = attachReverb(env, bus, { reverb: opts.reverb ?? 0.35 });
    o1.start(time);
    o2.start(time);
    o1.stop(time + d + 0.28);
    o2.stop(time + d + 0.28);
    autoCleanup(o1, [o1, o2, flt, env, dg, rg], alloc, 2);
    return;
  }

  // 8. Lead sintético expressivo
  if (inst === 'lead') {
    if (!alloc.acquire(2)) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = opts.wave || 'sawtooth';
    o2.type = 'square';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq, time);
    o2.detune.setValueAtTime(7, time);

    const g2 = ctx.createGain();
    g2.gain.value = 0.35;

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(opts.cutoff || 3600, time);
    flt.frequency.exponentialRampToValueAtTime(Math.max(700, (opts.cutoff || 3600) * 0.45), time + d);
    flt.Q.value = 2.2;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.2);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.01);
    env.gain.setValueAtTime(peak * 0.78, time + Math.max(0.02, d - 0.03));
    env.gain.exponentialRampToValueAtTime(0.0001, time + d + 0.07);

    o1.connect(flt);
    o2.connect(g2);
    g2.connect(flt);
    flt.connect(env);
    const dg = connectOut(env, bus, { ...opts, delay: opts.delay ?? 0.22 });
    const rg = attachReverb(env, bus, { reverb: opts.reverb ?? 0.2 });
    o1.start(time);
    o2.start(time);
    o1.stop(time + d + 0.08);
    o2.stop(time + d + 0.08);
    autoCleanup(o1, [o1, o2, g2, flt, env, dg, rg], alloc, 2);
    return;
  }

  // 9. Pluck / Arpejo (Synthwave / House / Electro)
  if (inst === 'pluck') {
    if (!alloc.acquire(1)) return;
    const osc = ctx.createOscillator();
    osc.type = opts.wave || 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(opts.cutoff || 4200, time);
    flt.frequency.exponentialRampToValueAtTime(360, time + Math.min(0.24, d));
    flt.Q.value = 2.0;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.24);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.12, d) + 0.04);

    osc.connect(flt);
    flt.connect(env);
    const dg = connectOut(env, bus, { ...opts, delay: opts.delay ?? 0.25 });
    const rg = attachReverb(env, bus, { reverb: opts.reverb ?? 0.18 });
    osc.start(time);
    osc.stop(time + Math.max(0.12, d) + 0.05);
    autoCleanup(osc, [osc, flt, env, dg, rg], alloc, 1);
    return;
  }

  // 10. Stab (Big Beat / House / Electro)
  if (inst === 'stab') {
    if (!alloc.acquire(2)) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 1.1892, time); // 3ª menor para stab clássico

    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(Math.min(4800, freq * 3.8), time);
    flt.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.5), time + 0.18);
    flt.Q.value = 1.6;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.26);
    const sd = Math.min(d, 0.26);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + sd + 0.04);

    o1.connect(flt);
    o2.connect(flt);
    flt.connect(env);
    const dg = connectOut(env, bus, { ...opts, delay: opts.delay ?? 0.28 });
    const rg = attachReverb(env, bus, { reverb: opts.reverb ?? 0.25 });
    o1.start(time);
    o2.start(time);
    o1.stop(time + sd + 0.05);
    o2.stop(time + sd + 0.05);
    autoCleanup(o1, [o1, o2, flt, env, dg, rg], alloc, 2);
    return;
  }

  // 11. Rhodes / Teclado Elétrico (Menu / Garagem / Samba-Rock / História)
  if (inst === 'rhodes') {
    if (!alloc.acquire(2)) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2, time);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.24, time);
    g2.gain.exponentialRampToValueAtTime(0.02, time + 0.18);

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.22);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.008);
    env.gain.exponentialRampToValueAtTime(peak * 0.32, time + Math.min(0.4, d));
    env.gain.exponentialRampToValueAtTime(0.0001, time + d + 0.14);

    o1.connect(env);
    o2.connect(g2);
    g2.connect(env);
    const dg = connectOut(env, bus, { ...opts, delay: opts.delay ?? 0.15 });
    const rg = attachReverb(env, bus, { reverb: opts.reverb ?? 0.28 });
    o1.start(time);
    o2.start(time);
    o1.stop(time + d + 0.16);
    o2.stop(time + d + 0.16);
    autoCleanup(o1, [o1, o2, g2, env, dg, rg], alloc, 2);
    return;
  }

  // 12. Corte vocal sintético por formantes (A/E/I/O/U)
  if (inst === 'vocalChop') {
    if (!alloc.acquire(1)) return;
    const vowels = [
      [730, 1090], // A
      [530, 1840], // E
      [390, 2200], // I
      [570, 840],  // O
      [440, 1020], // U
    ];
    const [f1, f2] = vowels[(opts.vowel ?? (midi % 5)) % 5];
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(f1, time);
    bp1.Q.value = 5.5;

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(f2, time);
    bp2.Q.value = 6.5;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.34);
    const vd = Math.min(d, 0.32);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.015);
    env.gain.setValueAtTime(peak * 0.85, time + Math.max(0.02, vd - 0.04));
    env.gain.exponentialRampToValueAtTime(0.0001, time + vd + 0.05);

    osc.connect(bp1);
    osc.connect(bp2);
    bp1.connect(env);
    bp2.connect(env);
    const dg = connectOut(env, bus, { ...opts, delay: opts.delay ?? 0.32 });
    const rg = attachReverb(env, bus, { reverb: opts.reverb ?? 0.32 });
    osc.start(time);
    osc.stop(time + vd + 0.06);
    autoCleanup(osc, [osc, bp1, bp2, env, dg, rg], alloc, 1);
    return;
  }

  // 13. Brass / Metais de tensão (Perseguição / Chefe / Vitória)
  if (inst === 'brass') {
    if (!alloc.acquire(2)) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq, time);
    o1.detune.setValueAtTime(-6, time);
    o2.detune.setValueAtTime(6, time);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(420, time);
    flt.frequency.exponentialRampToValueAtTime(2800, time + Math.min(0.09, d * 0.4));
    flt.frequency.exponentialRampToValueAtTime(1200, time + d);
    flt.Q.value = 1.6;

    const env = ctx.createGain();
    const peak = v * (opts.gain ?? 0.22);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.03);
    env.gain.setValueAtTime(peak * 0.85, time + Math.max(0.04, d - 0.05));
    env.gain.exponentialRampToValueAtTime(0.0001, time + d + 0.08);

    o1.connect(flt);
    o2.connect(flt);
    flt.connect(env);
    const dg = connectOut(env, bus, opts);
    const rg = attachReverb(env, bus, { reverb: opts.reverb ?? 0.25 });
    o1.start(time);
    o2.start(time);
    o1.stop(time + d + 0.09);
    o2.stop(time + d + 0.09);
    autoCleanup(o1, [o1, o2, flt, env, dg, rg], alloc, 2);
  }
}

// Validador de teoria musical por código (roda no Node e no navegador)
export function validateTrackTheory(track) {
  const issues = [];
  const scale = SCALES[track.scale] || SCALES.minor;
  const root = ((track.root % 12) + 12) % 12;
  let totalNotes = 0;
  let outOfScale = 0;
  let bassClashes = 0;

  for (const sec of track.arrangement) {
    const def = track.sections[sec.name];
    if (!def) {
      issues.push(`Seção inexistente: ${sec.name}`);
      continue;
    }
    const bars = sec.bars || def.bars || 4;
    for (let bar = 0; bar < bars; bar++) {
      // Mapeia notas sustentadas de baixo por step (16 passos por compasso)
      const bassSteps = new Array(16).fill(null);
      const melodySteps = new Array(16).fill(null);

      for (const layer of def.layers) {
        if (layer.kind === 'drum') continue;
        const events = layer.barEvents ? layer.barEvents(bar, bars, track) : [];
        for (const ev of events) {
          if (ev.midi == null) continue;
          const step = Math.round(ev.step) % 16;
          if (ev.step < 0 || ev.step >= 16) {
            issues.push(`${sec.name} b${bar}: step fora do grid (${ev.step})`);
          }
          totalNotes++;
          const pc = ((Math.round(ev.midi) - root) % 12 + 12) % 12;
          const inSc = scale.includes(pc);
          if (!inSc && (ev.durSteps || 1) > 2 && !ev.passing) {
            outOfScale++;
            if (issues.length < 12) {
              issues.push(`${sec.name} b${bar} s${step}: nota MIDI ${ev.midi} fora da escala ${rootName(root, track.scale)}`);
            }
          }
          if (layer.role === 'bass') {
            const span = Math.min(16 - step, Math.ceil(ev.durSteps || 1));
            for (let k = 0; k < span; k++) bassSteps[step + k] = Math.round(ev.midi);
          } else if (layer.role === 'lead' || layer.role === 'pad' || layer.role === 'arp') {
            if ((ev.durSteps || 1) >= 2) {
              const span = Math.min(16 - step, Math.ceil(ev.durSteps || 1));
              for (let k = 0; k < span; k++) {
                if (!melodySteps[step + k]) melodySteps[step + k] = [];
                melodySteps[step + k].push(Math.round(ev.midi));
              }
            }
          }
        }
      }

      // Verifica choque de semitom sustentado (1 ou 11 semitons) entre baixo e melodia
      for (let s = 0; s < 16; s++) {
        const b = bassSteps[s];
        const ms = melodySteps[s];
        if (b != null && ms) {
          for (const m of ms) {
            const diff = Math.abs(m - b) % 12;
            if (diff === 1 || diff === 11) {
              bassClashes++;
              if (issues.length < 12) {
                issues.push(`${sec.name} b${bar} s${s}: choque de semitom baixo(${b}) vs melodia(${m})`);
              }
            }
          }
        }
      }
    }
  }

  return {
    ok: outOfScale === 0 && bassClashes === 0 && issues.length === 0,
    totalNotes,
    outOfScale,
    bassClashes,
    swing: track.swing || 0,
    issues,
  };
}
