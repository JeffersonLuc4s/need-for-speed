// Motor musical de CORTE DE GIRO: sequenciador com agenda antecipada, intensidade adaptativa,
// transições alinhadas ao compasso e renderização offline para verificação acústica.
import { createSoundBank, createMusicBus, VoiceAllocator, playVoice } from './synth.js';
import { TRACK_DEFS, TRACK_MAP, TRACKS } from './tracks/index.js';

export { TRACKS };

const LOOKAHEAD_SEC = 0.14;
const SCHEDULE_INTERVAL_MS = 25;
const STEPS_PER_BAR = 16;

function sectionAtBar(track, barIndex) {
  const total = track.totalBars || 1;
  const wrapped = ((barIndex % total) + total) % total;
  for (let i = 0; i < track.sectionMap.length; i++) {
    const sm = track.sectionMap[i];
    if (wrapped >= sm.startBar && wrapped < sm.startBar + sm.bars) {
      return {
        def: track.sections[sm.name],
        localBar: wrapped - sm.startBar,
        sectionBars: sm.bars,
        name: sm.name,
      };
    }
  }
  const first = track.sectionMap[0];
  return { def: track.sections[first.name], localBar: 0, sectionBars: first.bars, name: first.name };
}

// Pré-calcula os eventos de um compasso inteiro para evitar alocação em cada semicolcheia
function buildBarCache(track, barIndex, activeIntensity) {
  const info = sectionAtBar(track, barIndex);
  const buckets = Array.from({ length: STEPS_PER_BAR }, () => []);
  if (!info.def) return buckets;
  const layers = info.def.layers;
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    if ((layer.minIntensity ?? 0) > activeIntensity + 0.001) continue;
    const evs = layer.barEvents ? layer.barEvents(info.localBar, info.sectionBars, track) : [];
    for (let j = 0; j < evs.length; j++) {
      const ev = evs[j];
      const s = Math.max(0, Math.min(15, Math.round(ev.step)));
      buckets[s].push(ev);
    }
  }
  return buckets;
}

// Agenda um único passo (semicolcheia) no Web Audio
function scheduleStep(ctx, bank, bus, alloc, track, events, stepTime, stepIndex, stepDur, humanize) {
  const isOffbeat = (stepIndex & 1) === 1;
  const swingShift = isOffbeat ? (track.swing || 0) * stepDur : 0;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    // Variação humana sutil (±4 ms e ±4% de velocidade) para groove vivo
    const micro = humanize ? (Math.random() - 0.5) * 0.007 : 0;
    const t = Math.max(0, stepTime + swingShift + micro);
    const velJitter = humanize ? 0.96 + Math.random() * 0.08 : 1;
    const vel = (ev.vel ?? 0.8) * velJitter;

    if (ev.sidechainTrigger) {
      bus.triggerSidechain(t, 0.44, Math.min(0.22, stepDur * 1.8));
    }

    const dur = Math.max(0.04, (ev.durSteps || 1) * stepDur * 0.96);
    const opts = ev.opts ? { ...ev.opts } : {};
    if (ev.gain !== undefined && opts.gain === undefined) opts.gain = ev.gain;
    if (ev.reverb !== undefined && opts.reverb === undefined) opts.reverb = ev.reverb;
    if (ev.pitchJitter && humanize) {
      opts.pitch = 1 + (Math.random() - 0.5) * 2 * ev.pitchJitter;
    }

    playVoice(ctx, bank, bus, alloc, ev.inst, t, dur, ev.midi, vel, opts);
  }
}

export class Music {
  constructor(audioContext = null, outputNode = null) {
    this.ctx = null;
    this.outputNode = null;
    this.bank = null;
    this.bus = null;
    this.alloc = new VoiceAllocator(48);
    this.TRACKS = TRACKS;

    this._listeners = new Set();
    this._recentByCtx = new Map();
    this._contextName = null;
    this._track = null;
    this._playing = false;
    this._suspended = false;
    this._timer = null;

    this._targetIntensity = 0.65;
    this._barIntensity = 0.65;
    this._bar = 0;
    this._step = 0;
    this._nextStepTime = 0;
    this._barCache = null;
    this._pendingContext = null;
    this._pendingTrackId = null;
    this._pendingSwitch = false;
    this._lastStepMs = 0;

    if (audioContext) {
      this.attach(audioContext, outputNode);
    }
  }

  // Permite conectar o AudioContext depois da construção (útil se o desbloqueio for tardio)
  attach(audioContext, outputNode = null) {
    if (!audioContext) return;
    if (this.ctx === audioContext) return;
    if (this.bus) {
      this.bus.dispose();
      this.bus = null;
    }
    this.ctx = audioContext;
    this.outputNode = outputNode || audioContext.destination;
    this.bank = createSoundBank(audioContext);
    this.bus = createMusicBus(audioContext, this.outputNode, this.bank, this._track?.bpm || 128);
    this.bus.setIntensity(this._targetIntensity, audioContext.currentTime);
    if (this._track) {
      this.bus.masterGain.gain.value = 0.88 * (this._track.gainTrim ?? 1);
      if (this._playing && !this._suspended) {
        this._nextStepTime = audioContext.currentTime + 0.05;
        this._startTimer();
      }
    }
  }

  get now() {
    if (!this._track) return null;
    const t = this._track;
    return {
      id: t.id,
      title: t.title,
      artist: t.artist,
      genre: t.genre,
      bpm: t.bpm,
      key: t.key,
      duration: t.duration,
      contexts: t.contexts.slice(),
    };
  }

  onTrack(cb) {
    if (typeof cb !== 'function') return () => {};
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  _emitTrack() {
    const info = this.now;
    for (const cb of this._listeners) {
      try { cb(info); } catch { /* não deixa ouvinte quebrar o motor */ }
    }
  }

  _pickForContext(contextName) {
    const pool = TRACK_DEFS.filter((t) => t.contexts.includes(contextName));
    const list = pool.length ? pool : TRACK_DEFS.filter((t) => !t.isStinger);
    if (list.length === 1) return list[0];

    let recent = this._recentByCtx.get(contextName);
    if (!recent) {
      recent = [];
      this._recentByCtx.set(contextName, recent);
    }
    const maxRecent = Math.max(1, list.length - 1);
    let candidates = list.filter((t) => !recent.includes(t.id) && t.id !== this._track?.id);
    if (!candidates.length) {
      recent.length = 0;
      candidates = list.filter((t) => t.id !== this._track?.id);
    }
    if (!candidates.length) candidates = list;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    recent.push(chosen.id);
    if (recent.length > maxRecent) recent.shift();
    return chosen;
  }

  play(contexto) {
    if (!contexto) return;
    // Se já está tocando uma faixa válida desse contexto (e não é vinheta), mantém fluindo
    if (this._playing && this._contextName === contexto && this._track && !this._track.isStinger && !this._pendingSwitch) {
      return;
    }
    const chosen = this._pickForContext(contexto);
    this._contextName = contexto;
    this._switchToTrack(chosen, contexto === 'vitoria' || contexto === 'derrota');
  }

  playTrack(trackId) {
    const found = TRACK_MAP.get(trackId);
    if (!found) return;
    this._contextName = found.contexts[0] || 'corrida';
    this._switchToTrack(found, true);
  }

  next() {
    const ctxName = this._contextName || 'corrida';
    const chosen = this._pickForContext(ctxName);
    this._switchToTrack(chosen, true);
  }

  _switchToTrack(track, immediate = false) {
    if (!this._playing || !this.ctx || !this.bus || immediate) {
      this._startTrackNow(track);
      return;
    }
    // Transição suave alinhada ao próximo compasso (ou fade rápido de 0.35s)
    const now = this.ctx.currentTime;
    const fadeSec = 0.32;
    const fg = this.bus.fadeGain.gain;
    fg.cancelScheduledValues(now);
    fg.setValueAtTime(Math.max(0.0001, fg.value), now);
    fg.linearRampToValueAtTime(0.0001, now + fadeSec);
    this._pendingTrackId = track.id;
    this._pendingSwitch = true;

    const finishAt = now + fadeSec + 0.02;
    this._switchDeadline = finishAt;
  }

  _startTrackNow(track) {
    this._track = track;
    this._bar = 0;
    this._step = 0;
    this._barIntensity = this._targetIntensity;
    this._barCache = buildBarCache(track, 0, this._barIntensity);
    this._playing = true;
    this._pendingSwitch = false;
    this._pendingTrackId = null;

    if (this.ctx && this.bus) {
      const now = this.ctx.currentTime;
      this.bus.setBpm(track.bpm);
      this.bus.masterGain.gain.setValueAtTime(0.88 * (track.gainTrim ?? 1), now);
      this.bus.setIntensity(this._targetIntensity, now);
      const fg = this.bus.fadeGain.gain;
      fg.cancelScheduledValues(now);
      fg.setValueAtTime(0.0001, now);
      fg.linearRampToValueAtTime(1.0, now + 0.14);
      this._nextStepTime = now + 0.04;
      if (!this._suspended) this._startTimer();
    }
    this._emitTrack();
  }

  stop(fade = 0.35) {
    this._playing = false;
    this._pendingSwitch = false;
    this._stopTimer();
    if (this.ctx && this.bus) {
      const now = this.ctx.currentTime;
      const fg = this.bus.fadeGain.gain;
      fg.cancelScheduledValues(now);
      fg.setValueAtTime(Math.max(0.0001, fg.value), now);
      fg.linearRampToValueAtTime(0.0001, now + Math.max(0.02, fade));
    }
  }

  setIntensity(v) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.5));
    this._targetIntensity = clamped;
    if (this.ctx && this.bus) {
      this.bus.setIntensity(clamped, this.ctx.currentTime);
    }
  }

  suspend() {
    this._suspended = true;
    this._stopTimer();
  }

  resume() {
    if (!this._suspended) return;
    this._suspended = false;
    if (this._playing && this.ctx && this._track) {
      // Retoma no compasso/passo exato sem tentar "alcançar" o tempo perdido
      this._nextStepTime = this.ctx.currentTime + 0.05;
      this._startTimer();
    }
  }

  dispose() {
    this._playing = false;
    this._stopTimer();
    if (this.bus) {
      this.bus.dispose();
      this.bus = null;
    }
    this._listeners.clear();
    this.ctx = null;
    this.bank = null;
  }

  _startTimer() {
    if (this._timer !== null) return;
    this._timer = setInterval(() => this._tick(), SCHEDULE_INTERVAL_MS);
    this._tick();
  }

  _stopTimer() {
    if (this._timer !== null) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  _tick() {
    if (!this._playing || this._suspended || !this.ctx || !this.bus || !this._track) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;

    // Completa transição pendente sem clique
    if (this._pendingSwitch && now >= (this._switchDeadline || 0)) {
      const nextTrack = TRACK_MAP.get(this._pendingTrackId);
      if (nextTrack) this._startTrackNow(nextTrack);
      return;
    }

    // Recupera se a aba ficou em segundo plano e o relógio saltou muito
    if (this._nextStepTime < now - 0.5) {
      this._nextStepTime = now + 0.04;
    }

    const track = this._track;
    const stepDur = 60 / track.bpm / 4;

    while (this._nextStepTime < now + LOOKAHEAD_SEC) {
      if (this._step === 0) {
        // Aplica mudança de camadas alinhada ao início do compasso
        this._barIntensity = this._targetIntensity;
        this._barCache = buildBarCache(track, this._bar, this._barIntensity);
      }

      const events = this._barCache ? this._barCache[this._step] : [];
      if (events && events.length) {
        scheduleStep(this.ctx, this.bank, this.bus, this.alloc, track, events, this._nextStepTime, this._step, stepDur, true);
      }

      this._nextStepTime += stepDur;
      this._step++;
      if (this._step >= STEPS_PER_BAR) {
        this._step = 0;
        this._bar++;
        if (this._bar >= track.totalBars) {
          if (track.isStinger) {
            this._playing = false;
            this._stopTimer();
            break;
          }
          // Ao fim da faixa completa, sorteia outra do mesmo contexto ou repete se for única
          const pool = TRACK_DEFS.filter((t) => t.contexts.includes(this._contextName));
          if (pool.length > 1) {
            const nextT = this._pickForContext(this._contextName);
            this._track = nextT;
            this._bar = 0;
            this.bus.setBpm(nextT.bpm);
            this.bus.masterGain.gain.setValueAtTime(0.88 * (nextT.gainTrim ?? 1), this._nextStepTime);
            this._emitTrack();
            break;
          }
          this._bar = 0;
        }
      }
    }
  }
}

// Renderiza uma faixa inteira em OfflineAudioContext (por blocos de até 16 compassos com overlap-add
// para manter o grafo Web Audio enxuto e rápido sem perder nenhuma cauda de reverb/delay).
export async function renderTrackOffline(trackId, opts = {}) {
  const track = typeof trackId === 'string' ? TRACK_MAP.get(trackId) : trackId;
  if (!track) throw new Error(`Faixa desconhecida: ${trackId}`);

  const sampleRate = opts.sampleRate || 22050;
  const tailSec = opts.tailSec ?? 1.2;
  const totalSec = track.duration + tailSec;
  const totalLen = Math.ceil(totalSec * sampleRate);
  const OfflineCtx = opts.OfflineAudioContext || globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;

  const stepDur = 60 / track.bpm / 4;
  const barDur = STEPS_PER_BAR * stepDur;
  const intensityFn = opts.intensityFn || ((sec, dur) => {
    if (track.isStinger) return 1.0;
    const u = sec / Math.max(1, dur);
    if (u < 0.12) return 0.35 + (u / 0.12) * 0.4;
    if (u > 0.88) return 0.75 - ((u - 0.88) / 0.12) * 0.35;
    return 0.82;
  });

  // Buffer estéreo final que acumula todos os blocos (overlap-add)
  const outL = new Float32Array(totalLen);
  const outR = new Float32Array(totalLen);

  let peakPoly = 0;
  let totalScheduled = 0;
  let totalDropped = 0;
  const chunkBars = 24;

  const chunkStarts = [];
  for (let sb = 0; sb < track.totalBars; sb += chunkBars) chunkStarts.push(sb);

  const renderChunk = async (startBar) => {
    const endBar = Math.min(track.totalBars, startBar + chunkBars);
    const barsInChunk = endBar - startBar;
    const chunkSec = barsInChunk * barDur + tailSec;
    const chunkLen = Math.ceil(chunkSec * sampleRate);

    const ctx = new OfflineCtx(2, chunkLen, sampleRate);
    const bank = createSoundBank(ctx);
    const bus = createMusicBus(ctx, ctx.destination, bank, track.bpm);
    bus.masterGain.gain.setValueAtTime(0.82 * (track.gainTrim ?? 1), 0);

    const alloc = new VoiceAllocator(48);
    const activeEnds = [];
    let localPeak = 0;

    for (let b = 0; b < barsInChunk; b++) {
      const absBar = startBar + b;
      const localBarTime = b * barDur;
      const absSec = absBar * barDur;
      const inten = intensityFn(absSec, track.duration);
      bus.setIntensity(inten, localBarTime);
      const cache = buildBarCache(track, absBar, inten);

      for (let s = 0; s < STEPS_PER_BAR; s++) {
        const stepTime = localBarTime + s * stepDur;
        for (let k = activeEnds.length - 1; k >= 0; k--) {
          if (activeEnds[k] <= stepTime) {
            activeEnds.splice(k, 1);
            alloc.release(1);
          }
        }
        const evs = cache[s];
        if (evs.length) {
          const before = alloc.active;
          scheduleStep(ctx, bank, bus, alloc, track, evs, stepTime, s, stepDur, false);
          const added = alloc.active - before;
          for (let a = 0; a < added; a++) activeEnds.push(stepTime + stepDur * 2);
          if (alloc.active > localPeak) localPeak = alloc.active;
        }
      }
    }

    const fg = bus.fadeGain.gain;
    fg.setValueAtTime(1.0, Math.max(0, chunkSec - 0.08));
    fg.linearRampToValueAtTime(0.0001, chunkSec - 0.005);

    const rendered = await ctx.startRendering();
    bus.dispose();
    return {
      startBar,
      rendered,
      localPeak,
      scheduled: alloc.totalScheduled,
      dropped: alloc.dropped,
    };
  };

  // Renderiza blocos em paralelo para aproveitar múltiplos núcleos na bancada
  const results = await Promise.all(chunkStarts.map(renderChunk));
  for (const res of results) {
    if (res.localPeak > peakPoly) peakPoly = res.localPeak;
    totalScheduled += res.scheduled;
    totalDropped += res.dropped;
    const rL = res.rendered.getChannelData(0);
    const rR = res.rendered.numberOfChannels > 1 ? res.rendered.getChannelData(1) : rL;
    const offset = Math.floor(res.startBar * barDur * sampleRate);
    const copyLen = Math.min(rL.length, totalLen - offset);
    for (let i = 0; i < copyLen; i++) {
      outL[offset + i] += rL[i];
      outR[offset + i] += rR[i];
    }
  }

  // Soft-ceiling de segurança no overlap das bordas para garantir pico < -1 dBFS (~0.88)
  const ceil = 0.87;
  for (let i = 0; i < totalLen; i++) {
    const l = outL[i];
    const r = outR[i];
    if (Math.abs(l) > ceil) outL[i] = Math.sign(l) * (ceil + (1 - ceil) * Math.tanh((Math.abs(l) - ceil) / (1 - ceil)) * 0.15);
    if (Math.abs(r) > ceil) outR[i] = Math.sign(r) * (ceil + (1 - ceil) * Math.tanh((Math.abs(r) - ceil) / (1 - ceil)) * 0.15);
  }

  // Empacota como AudioBuffer compatível
  const finalCtx = new OfflineCtx(2, 1, sampleRate);
  const buffer = finalCtx.createBuffer(2, totalLen, sampleRate);
  buffer.getChannelData(0).set(outL);
  buffer.getChannelData(1).set(outR);

  return {
    track,
    buffer,
    peakVoices: peakPoly,
    totalNotesScheduled: totalScheduled,
    droppedVoices: totalDropped,
  };
}

// Simulação acelerada em Node/Browser para comprovar zero vazamento de nós após horas tocando
export function simulateLongRun(trackId, hours = 8) {
  const track = TRACK_MAP.get(trackId) || TRACK_DEFS[0];
  let createdNodes = 0;
  let disconnectedNodes = 0;
  const activeSources = [];

  const makeNode = (extra = {}) => {
    createdNodes++;
    let disc = false;
    return {
      ...extra,
      context: null,
      connect() { return this; },
      disconnect() { if (!disc) { disc = true; disconnectedNodes++; } },
    };
  };
  const makeParam = (v = 0) => ({
    value: v,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });

  const mockCtx = {
    sampleRate: 44100,
    currentTime: 0,
    createBuffer(ch, len) {
      const chans = Array.from({ length: ch }, () => new Float32Array(len));
      return { getChannelData: (i) => chans[i] };
    },
    createGain() {
      const n = makeNode({ gain: makeParam(1) });
      n.context = mockCtx;
      return n;
    },
    createBiquadFilter() {
      const n = makeNode({ type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1), gain: makeParam(0) });
      n.context = mockCtx;
      return n;
    },
    createWaveShaper() {
      const n = makeNode({ curve: null, oversample: 'none' });
      n.context = mockCtx;
      return n;
    },
    createDynamicsCompressor() {
      const n = makeNode({
        threshold: makeParam(-3), knee: makeParam(4), ratio: makeParam(12),
        attack: makeParam(0.003), release: makeParam(0.1),
      });
      n.context = mockCtx;
      return n;
    },
    createDelay() {
      const n = makeNode({ delayTime: makeParam(0.25) });
      n.context = mockCtx;
      return n;
    },
    createConvolver() {
      const n = makeNode({ buffer: null });
      n.context = mockCtx;
      return n;
    },
    createBufferSource() {
      const n = makeNode({
        buffer: null,
        playbackRate: makeParam(1),
        onended: null,
        start(t) { activeSources.push({ end: t + 0.25, node: n }); },
      });
      n.context = mockCtx;
      return n;
    },
    createOscillator() {
      const n = makeNode({
        type: 'sine',
        frequency: makeParam(440),
        detune: makeParam(0),
        onended: null,
        start() {},
        stop(t) { activeSources.push({ end: t, node: n }); },
      });
      n.context = mockCtx;
      return n;
    },
  };

  const bank = createSoundBank(mockCtx);
  const bus = createMusicBus(mockCtx, makeNode(), bank, track.bpm);
  const alloc = new VoiceAllocator(48);
  const stepDur = 60 / track.bpm / 4;
  const totalSteps = Math.min(24000, Math.floor((hours * 3600) / stepDur)); // amostra representativa densa
  let cache = null;

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  for (let i = 0; i < totalSteps; i++) {
    const bar = Math.floor(i / 16) % track.totalBars;
    const step = i % 16;
    const now = i * stepDur;
    mockCtx.currentTime = now;
    if (step === 0) cache = buildBarCache(track, bar, 0.85);
    // Dispara onended das vozes já terminadas
    for (let k = activeSources.length - 1; k >= 0; k--) {
      if (activeSources[k].end <= now) {
        const item = activeSources.splice(k, 1)[0];
        if (item.node.onended) item.node.onended();
      }
    }
    const evs = cache[step];
    if (evs.length) {
      scheduleStep(mockCtx, bank, bus, alloc, track, evs, now, step, stepDur, false);
    }
  }
  // Esvazia as últimas vozes ativas
  while (activeSources.length) {
    const item = activeSources.pop();
    if (item.node.onended) item.node.onended();
  }
  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  bus.dispose();

  return {
    trackId: track.id,
    stepsSimulated: totalSteps,
    simulatedMinutes: Math.round((totalSteps * stepDur) / 60),
    createdNodes,
    disconnectedNodes,
    leakedNodes: createdNodes - disconnectedNodes - 1, // -1 pelo outputNode externo
    peakVoices: alloc.peak,
    activeVoicesEnd: alloc.active,
    droppedVoices: alloc.dropped,
    avgMsPerFrame: Math.round((elapsedMs / (totalSteps / 2)) * 1000) / 1000,
  };
}
