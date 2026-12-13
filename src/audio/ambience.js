// Ambiência por distrito (centro/urbano, orla/mar, porto/industrial, serra/grilos) + reverberação de túnel/viaduto via ConvolverNode com impulso gerado.
// Sem WebAudio/DOM no topo do módulo.
import { clamp01, damp, lerp, TAU } from '../core/math.js';
import { districtAt } from '../world/mapdata.js';

/** Gera resposta ao impulso estéreo (1.15 s) de túnel de concreto com reflexões iniciais e cauda amortecida. */
export function buildTunnelIR(ctx, dur = 1.15) {
  const sr = ctx.sampleRate || 44100;
  const n = Math.round(dur * sr);
  const buf = ctx.createBuffer(2, n, sr);
  let s = 0x51a7c3;
  const rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296 * 2 - 1; };

  // Reflexões iniciais características de paredes paralelas de túnel (ms)
  const taps = [
    [0.011, 0.55], [0.019, -0.45], [0.029, 0.38], [0.041, -0.30],
    [0.056, 0.25], [0.074, -0.20], [0.095, 0.16],
  ];

  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      // Decaimento exponencial com amortecimento de agudos progressivo
      const env = Math.exp(-t * 4.4);
      const w = rand();
      const cut = lerp(0.38, 0.08, clamp01(t / dur));
      lp += (w - lp) * cut;
      d[i] = lp * env * 0.34;
    }
    for (let k = 0; k < taps.length; k++) {
      const idx = Math.round((taps[k][0] + ch * 0.0023) * sr);
      if (idx < n) d[idx] += taps[k][1] * (ch ? -1 : 1) * 0.55;
    }
    // Remove DC e normaliza energia
    let mean = 0;
    for (let i = 0; i < n; i++) mean += d[i];
    mean /= n;
    for (let i = 0; i < n; i++) d[i] -= mean;
  }
  return buf;
}

/** Gera os 4 leitos de ambiência pré-renderizados (emenda limpa, zero DC). */
function buildAmbienceBuffers(ctx) {
  const sr = ctx.sampleRate || 44100;
  let s = 0x9e3779b9;
  const rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296 * 2 - 1; };

  const finalize = (d) => {
    const n = d.length;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += d[i];
    mean /= n;
    for (let i = 0; i < n; i++) d[i] -= mean;
    const xf = Math.min(512, n >> 4);
    for (let i = 0; i < xf; i++) {
      const t = i / xf;
      d[i] = d[i] * t + d[n - xf + i] * (1 - t);
    }
  };

  // 1. Urbano (tráfego distante + zumbido elétrico suave de cidade à noite)
  const urban = ctx.createBuffer(1, Math.round(3.0 * sr), sr);
  {
    const d = urban.getChannelData(0);
    let lp = 0;
    const invN = TAU / d.length;
    for (let i = 0; i < d.length; i++) {
      lp += (rand() - lp) * 0.04;
      const hum = Math.sin(i * invN * 180) * 0.06 + Math.sin(i * invN * 360) * 0.03;
      d[i] = lp * 0.45 + hum;
    }
    finalize(d);
  }

  // 2. Orla / Mar (ondas quebrando e recuando em ciclo de 4 s)
  const ocean = ctx.createBuffer(1, Math.round(4.0 * sr), sr);
  {
    const d = ocean.getChannelData(0);
    let lp = 0;
    const invN = TAU / d.length;
    for (let i = 0; i < d.length; i++) {
      lp += (rand() - lp) * 0.14;
      const wave = 0.38 + 0.62 * Math.pow(0.5 + 0.5 * Math.sin(i * invN), 1.6);
      d[i] = lp * wave * 0.55;
    }
    finalize(d);
  }

  // 3. Porto / Industrial (grave de navios/guindastes + vento metálico)
  const port = ctx.createBuffer(1, Math.round(3.5 * sr), sr);
  {
    const d = port.getChannelData(0);
    let lp = 0;
    const invN = TAU / d.length;
    for (let i = 0; i < d.length; i++) {
      lp += (rand() - lp) * 0.06;
      const drone = Math.sin(i * invN * 192) * 0.14 + Math.sin(i * invN * 288) * 0.08;
      d[i] = lp * 0.42 + drone;
    }
    finalize(d);
  }

  // 4. Serra (vento de altitude + grilos noturnos pulsados em ~4.4 kHz)
  const serra = ctx.createBuffer(1, Math.round(3.0 * sr), sr);
  {
    const d = serra.getChannelData(0);
    let lp = 0;
    const invN = TAU / d.length;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      lp += (rand() - lp) * 0.09;
      // Grilos: pulsos curtos em 4350 Hz agrupados em trinados
      const chirpGate = Math.pow(Math.max(0, Math.sin(t * TAU * 2.0)), 6);
      const pulse = 0.5 + 0.5 * Math.sin(t * TAU * 36);
      const cricket = Math.sin(t * TAU * 4350) * chirpGate * pulse * 0.14;
      const breeze = lp * (0.32 + 0.12 * Math.sin(i * invN));
      d[i] = breeze + cricket;
    }
    finalize(d);
  }

  return { urban, ocean, port, serra };
}

/** Mapeia distrito de Porto Rubro -> grupo de ambiência. */
function districtBed(id) {
  if (id === 'orla') return 'ocean';
  if (id === 'porto' || id === 'aero') return 'port';
  if (id === 'serra' || id === 'autodromo') return 'serra';
  return 'urban';
}

export class AmbienceEngine {
  constructor(ctx, outNode) {
    this.ctx = ctx;
    this.beds = {};
    this._weights = { urban: 0, ocean: 0, port: 0, serra: 0 };
    this._tunnelWet = 0;
    this._manualReverb = -1;

    const bufs = buildAmbienceBuffers(ctx);
    const keys = ['urban', 'ocean', 'port', 'serra'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const src = ctx.createBufferSource();
      src.buffer = bufs[k];
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(outNode);
      src.start();
      this.beds[k] = { src, gain };
    }

    // Reverberação de túnel/viaduto (send/return)
    this.reverbInput = ctx.createGain();
    this.reverbInput.gain.value = 1;
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = buildTunnelIR(ctx);
    this.reverbFilter = ctx.createBiquadFilter();
    this.reverbFilter.type = 'lowpass';
    this.reverbFilter.frequency.value = 3400;
    this.reverbWetGain = ctx.createGain();
    this.reverbWetGain.gain.value = 0;

    this.reverbInput.connect(this.convolver);
    this.convolver.connect(this.reverbFilter);
    this.reverbFilter.connect(this.reverbWetGain);
    this.reverbWetGain.connect(outNode);
  }

  /** Força um nível de reverberação (0..1) para testes em bancada; passe < 0 para voltar ao automático. */
  setReverb(amount) { this._manualReverb = amount; }

  get tunnelWet() { return this._tunnelWet; }

  /** Detecta se o jogador está dentro de túnel ou sob viaduto usando dados puros do mundo. */
  _detectEnclosure(player, session, camPos) {
    if (this._manualReverb >= 0) return clamp01(this._manualReverb);
    const net = session?.world?.network;
    if (!net) return 0;

    let wet = 0;
    // 1. Verifica flag tunnel[] na aresta atual do jogador
    if (player && player.edge >= 0 && player.edge < net.edges.length) {
      const e = net.edges[player.edge];
      if (e && e.tunnel) {
        const px = player.pos[0], pz = player.pos[2];
        let best = 0, bestD2 = 1e12;
        for (let i = 0; i < e.n; i++) {
          const dx = e.x[i] - px, dz = e.z[i] - pz;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) { bestD2 = d2; best = i; }
        }
        if (e.tunnel[best]) wet = 0.68;
      }
    }
    // 2. Verifica passagem sob viaduto (overpasses)
    if (wet < 0.35 && net.overpasses && camPos) {
      const cx = camPos[0], cy = camPos[1], cz = camPos[2];
      const ov = net.overpasses;
      for (let i = 0; i < ov.length; i++) {
        const o = ov[i];
        const dx = o.x - cx, dz = o.z - cz;
        if (dx * dx + dz * dz < 625 && o.y != null && cy < o.y - 1.5) {
          wet = Math.max(wet, 0.32);
          break;
        }
      }
    }
    return wet;
  }

  update(dt, { camPos, player, session, env, paused }) {
    const now = this.ctx.currentTime;
    const keys = ['urban', 'ocean', 'port', 'serra'];
    if (paused || !camPos) {
      for (let i = 0; i < keys.length; i++) this.beds[keys[i]].gain.gain.setTargetAtTime(0, now, 0.08);
      this.reverbWetGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const dist = districtAt(camPos[0], camPos[2]);
    const activeBed = districtBed(dist.id);
    const night = env?.night ?? 0.6;
    const targetWet = this._detectEnclosure(player, session, camPos);
    this._tunnelWet = damp(this._tunnelWet, targetWet, 6, dt);

    // Leito de ambiência atenua um pouco dentro de túneis e ganha presença à noite na serra
    const tunnelAtten = 1 - this._tunnelWet * 0.65;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const tgt = k === activeBed ? 1 : 0;
      this._weights[k] = damp(this._weights[k], tgt, 1.8, dt);
      let baseVol = k === 'ocean' ? 0.14 : k === 'serra' ? lerp(0.08, 0.14, night) : 0.10;
      this.beds[k].gain.gain.setTargetAtTime(this._weights[k] * baseVol * tunnelAtten, now, 0.08);
    }

    // Reverberação de túnel/viaduto
    this.reverbWetGain.gain.setTargetAtTime(this._tunnelWet * 0.58, now, 0.06);
  }

  get activeVoices() {
    let n = 0;
    const keys = ['urban', 'ocean', 'port', 'serra'];
    for (let i = 0; i < keys.length; i++) if (this.beds[keys[i]].gain.gain.value > 0.002) n++;
    return n;
  }

  dispose() {
    const keys = ['urban', 'ocean', 'port', 'serra'];
    for (let i = 0; i < keys.length; i++) {
      const b = this.beds[keys[i]];
      try { b.src.stop(); b.src.disconnect(); b.gain.disconnect(); } catch (_) {}
    }
    try {
      this.reverbInput.disconnect(); this.convolver.disconnect();
      this.reverbFilter.disconnect(); this.reverbWetGain.disconnect();
    } catch (_) {}
  }
}
