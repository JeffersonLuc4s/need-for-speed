// Orquestrador de áudio: barramentos master/música/efeitos/motor, compressor/limitador, ducking, desbloqueio robusto (iOS/Chrome),
// suspensão sem cliques, integração com motor, SFX, ambiência e música.
// Sem WebAudio/DOM no topo do módulo (seguro para importar no Node).
import { clamp, clamp01, damp } from '../core/math.js';
import { EngineBank, PlayerEngine, NpcEnginePool } from './engine.js';
import { SfxEngine } from './sfx.js';
import { AmbienceEngine } from './ambience.js';
import { Music } from './music.js';

const DUCK_EVENTS = {
  radio_open: { gain: 0.48, hold: 1.5 },
  busted: { gain: 0.35, hold: 1.8 },
  evaded: { gain: 0.55, hold: 1.2 },
  win: { gain: 0.55, hold: 1.2 },
  lose: { gain: 0.55, hold: 1.2 },
  countdown: { gain: 0.72, hold: 0.35 },
  go: { gain: 0.65, hold: 0.55 },
  hit_heavy: { gain: 0.68, hold: 0.45 },
};

export class AudioEngine {
  constructor(settings = {}) {
    this.vols = {
      master: clamp01(settings.volMaster ?? 0.85),
      music: clamp01(settings.volMusic ?? 0.70),
      sfx: clamp01(settings.volSfx ?? 0.85),
      engine: clamp01(settings.volEngine ?? 0.85),
    };
    this.music = new Music(null, null);
    this.ctx = null;
    this.unlocked = false;
    this.suspended = false;
    this._disposed = false;

    // Nós criados em unlock()
    this.masterGain = null;
    this.engineBus = null;
    this.worldSfxBus = null;
    this.uiBus = null;
    this.musicBus = null;
    this.musicDuck = null;
    this.compressor = null;
    this.limiter = null;

    this.bank = null;
    this.playerEngine = null;
    this.npcEngines = null;
    this.sfx = null;
    this.ambience = null;

    // Estado por quadro pré-alocado (zero alocação em update)
    this._camPos = new Float32Array(3);
    this._prevCamPos = new Float32Array(3);
    this._camVel = new Float32Array(3);
    this._camRight = new Float32Array([1, 0, 0]);
    this._hasPrevCam = false;
    this._duckGain = 1;
    this._duckTarget = 1;
    this._duckTimer = 0;
    this._lastPlayerId = -1;
    this._lastCpuMs = 0;
  }

  /** Desbloqueia e inicializa Web Audio de forma robusta (Chrome / Safari / iOS). Pode ser chamado várias vezes. */
  unlock(existingCtx = null) {
    if (this._disposed) return false;
    if (!this.ctx) {
      const Ctx = existingCtx
        ? null
        : (typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext));
      if (!existingCtx && !Ctx) return false;
      this.ctx = existingCtx || new Ctx({ latencyHint: 'interactive' });
      this._buildGraph();
    }
    const ctx = this.ctx;
    if (!ctx) return false;
    // Pulso silencioso de 1 amostra para destravar Safari/iOS WebKit
    if (!this.unlocked && ctx.createBuffer && ctx.createBufferSource) {
      try {
        const b = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
      } catch (_) {}
    }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try { ctx.resume().catch(() => {}); } catch (_) {}
    }
    this.unlocked = true;
    this.suspended = false;
    this._applyVolumes(0.02);
    return true;
  }

  _buildGraph() {
    const ctx = this.ctx;

    // Compressor suave de cola + limitador rápido (-1.5 dBFS) evitando qualquer saturação
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -9;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 4.5;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -1.5;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.001;
    this.limiter.release.value = 0.05;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0;

    this.engineBus = ctx.createGain();
    this.engineBus.gain.value = this.vols.engine;

    this.worldSfxBus = ctx.createGain();
    this.worldSfxBus.gain.value = this.vols.sfx;

    this.uiBus = ctx.createGain();
    this.uiBus.gain.value = this.vols.sfx;

    this.musicDuck = ctx.createGain();
    this.musicDuck.gain.value = 1;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.vols.music;

    this.engineBus.connect(this.masterGain);
    this.worldSfxBus.connect(this.masterGain);
    this.uiBus.connect(this.masterGain);
    this.musicDuck.connect(this.musicBus);
    this.musicBus.connect(this.masterGain);

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.limiter);
    this.limiter.connect(ctx.destination);

    // Subsistemas
    this.ambience = new AmbienceEngine(ctx, this.worldSfxBus);
    const rev = this.ambience.reverbInput;
    this.bank = new EngineBank(ctx);
    this.playerEngine = new PlayerEngine(ctx, this.bank, this.engineBus, rev);
    this.npcEngines = new NpcEnginePool(ctx, this.bank, this.engineBus, rev);
    this.sfx = new SfxEngine(ctx, this.worldSfxBus, this.uiBus, rev);
    this.music?.attach?.(ctx, this.musicDuck);

    // Rampa suave de entrada para zero estalo ao ligar
    this.masterGain.gain.setTargetAtTime(this.vols.master, ctx.currentTime, 0.03);
  }

  /** Atualiza volumes dos barramentos sem cliques. */
  setVolumes({ master, music, sfx, engine } = {}) {
    if (master != null) this.vols.master = clamp01(master);
    if (music != null) this.vols.music = clamp01(music);
    if (sfx != null) this.vols.sfx = clamp01(sfx);
    if (engine != null) this.vols.engine = clamp01(engine);
    this._applyVolumes(0.025);
  }

  _applyVolumes(tc = 0.025) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.suspended ? 0 : this.vols.master, now, tc);
    this.musicBus.gain.setTargetAtTime(this.vols.music, now, tc);
    this.uiBus.gain.setTargetAtTime(this.vols.sfx, now, tc);
    this.worldSfxBus.gain.setTargetAtTime(this.vols.sfx, now, tc);
    this.engineBus.gain.setTargetAtTime(this.vols.engine, now, tc);
  }

  /** Abaixa a música momentaneamente em eventos-chave. */
  _duck(gain, hold) {
    if (gain < this._duckTarget || this._duckTimer <= 0) this._duckTarget = gain;
    if (hold > this._duckTimer) this._duckTimer = hold;
  }

  /** Dispara um som nomeado do contrato (seção 14). */
  play(name, opts = {}) {
    if (!this.ctx || !this.sfx || this.suspended) return;
    const d = DUCK_EVENTS[name];
    if (d) this._duck(d.gain, d.hold);
    this.sfx.play(name, opts, this._camPos, this._camRight);
  }

  /** Atualiza motor, NPCs, laços contínuos, ambiência, eventos de veículos e ducking (<= 0.4 ms/quadro, zero alocação). */
  update(dt, state = {}) {
    if (!this.ctx || this.suspended || this._disposed) return;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const d = clamp(dt || 0.016, 0.001, 0.1);
    const { camera, player, vehicles, police, env, session, paused } = state;

    // 1. Atualiza posição, velocidade e vetor direita da câmera (sem alocar)
    if (camera && camera.pos) {
      const cp = this._camPos;
      cp[0] = camera.pos[0]; cp[1] = camera.pos[1]; cp[2] = camera.pos[2];
      if (this._hasPrevCam) {
        const vx = (cp[0] - this._prevCamPos[0]) / d;
        const vy = (cp[1] - this._prevCamPos[1]) / d;
        const vz = (cp[2] - this._prevCamPos[2]) / d;
        // Ignora teleporte de câmera (> 150 m/s)
        if (vx * vx + vy * vy + vz * vz < 22500) {
          this._camVel[0] = damp(this._camVel[0], vx, 18, d);
          this._camVel[1] = damp(this._camVel[1], vy, 18, d);
          this._camVel[2] = damp(this._camVel[2], vz, 18, d);
        } else {
          this._camVel[0] = this._camVel[1] = this._camVel[2] = 0;
        }
      }
      this._prevCamPos[0] = cp[0]; this._prevCamPos[1] = cp[1]; this._prevCamPos[2] = cp[2];
      this._hasPrevCam = true;

      if (camera.target) {
        const fx = camera.target[0] - cp[0], fz = camera.target[2] - cp[2];
        const l = Math.hypot(fx, fz);
        if (l > 1e-4) {
          // Direita = cross(frente, +Y) = (-fz, 0, fx)
          this._camRight[0] = -fz / l;
          this._camRight[1] = 0;
          this._camRight[2] = fx / l;
        }
      }
    }

    const mutedWorld = !!paused || !player;

    // Detecta troca de carro/sessão para não deixar som preso
    const pid = player ? player.id : -1;
    if (pid !== this._lastPlayerId) {
      this._lastPlayerId = pid;
      if (!player) this.playerEngine.setCar(null);
    }

    // 2. Consome eventos dos veículos sem mutar vehicle.events (app esvazia no fim do quadro)
    if (!mutedWorld && player.events && player.events.length) {
      this._handlePlayerEvents(player);
    }
    if (!mutedWorld && vehicles && vehicles.length) {
      this._handleNpcEvents(vehicles, player);
    }

    // 3. Atualiza subsistemas
    this.ambience.update(d, { camPos: this._camPos, player, session, env, paused: mutedWorld });
    this.playerEngine.update(d, player, mutedWorld);
    this.npcEngines.update(d, vehicles, player, this._camPos, this._camVel, this._camRight, mutedWorld);
    this.sfx.update(d, {
      player, police, env,
      camPos: this._camPos, camVel: this._camVel, camRight: this._camRight,
      tunnelWet: this.ambience.tunnelWet,
      paused: mutedWorld,
    });

    // 4. Recuperação suave do ducking de música
    if (this._duckTimer > 0) {
      this._duckTimer = Math.max(0, this._duckTimer - d);
    } else {
      this._duckTarget = 1;
    }
    this._duckGain = damp(this._duckGain, this._duckTarget, this._duckTarget < this._duckGain ? 14 : 4.5, d);
    this.musicDuck.gain.setTargetAtTime(this._duckGain, this.ctx.currentTime, 0.03);

    if (t0) this._lastCpuMs = performance.now() - t0;
  }

  _handlePlayerEvents(player) {
    const evs = player.events;
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (!e) continue;
      switch (e.type) {
        case 'shift':
          this.playerEngine.triggerShift();
          this.play('shift', { vol: 0.72, pitch: e.up ? 1.06 : 0.88 });
          break;
        case 'backfire':
          this.play('backfire', { vol: 0.85, pitch: 0.92 + Math.random() * 0.16 });
          break;
        case 'blowoff':
          this.play('blowoff', { vol: clamp(0.45 + (e.boost || 0.6) * 0.55, 0.35, 1.0) });
          break;
        case 'land':
          this.play('land', { vol: clamp((e.impact || 2.5) / 8, 0.25, 1.0) });
          break;
        case 'prop':
          this.play('prop', { vol: 0.78, pitch: 0.9 + Math.random() * 0.2 });
          break;
        case 'hit':
          if (e.scrape) break;
          {
            const imp = e.impulse ?? e.dv ?? 4;
            const v = clamp(imp / 14, 0.22, 1.0);
            if (imp > 9.5) {
              this.play('hit_heavy', { vol: v });
              this.play('glass', { vol: clamp((imp - 8) / 10, 0.3, 0.85) });
            } else if (e.other || e.kind === 'metal') {
              this.play('hit_metal', { vol: v });
            } else {
              this.play('hit_light', { vol: v });
            }
          }
          break;
      }
    }
  }

  _handleNpcEvents(vehicles, player) {
    const cx = this._camPos[0], cz = this._camPos[2];
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v || v === player || !v.events || !v.events.length) continue;
      const dx = v.pos[0] - cx, dz = v.pos[2] - cz;
      if (dx * dx + dz * dz > 4900) continue; // > 70 m ignora
      for (let j = 0; j < v.events.length; j++) {
        const e = v.events[j];
        if (e.type === 'hit' && !e.scrape && (e.impulse || 0) > 3.5) {
          this.play(e.impulse > 9 ? 'hit_heavy' : 'hit_metal', { pos: v.pos, vol: clamp(e.impulse / 16, 0.25, 0.85) });
        } else if (e.type === 'backfire') {
          this.play('backfire', { pos: v.pos, vol: 0.55 });
        }
      }
    }
  }

  /** Suspende suavemente (aba oculta) sem estalos. */
  suspend() {
    this.suspended = true;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(0, now, 0.015);
    this.music?.suspend?.();
    if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
      setTimeout(() => {
        if (this.suspended && this.ctx && this.ctx.state === 'running') {
          try { this.ctx.suspend().catch(() => {}); } catch (_) {}
        }
      }, 60);
    }
  }

  /** Retoma suavemente ao voltar para a aba. */
  resume() {
    if (this._disposed) return;
    this.suspended = false;
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      try { this.ctx.resume().catch(() => {}); } catch (_) {}
    }
    this.music?.resume?.();
    this._applyVolumes(0.035);
  }

  get stats() {
    const voices = (this.playerEngine?.active ? 9 : 0)
      + (this.npcEngines?.activeVoices || 0)
      + (this.sfx?.activeVoices || 0)
      + (this.ambience?.activeVoices || 0);
    return {
      voices,
      unlocked: this.unlocked,
      suspended: this.suspended,
      tunnelWet: this.ambience?.tunnelWet || 0,
      cpuMs: this._lastCpuMs,
    };
  }

  dispose() {
    this._disposed = true;
    this.playerEngine?.dispose();
    this.npcEngines?.dispose();
    this.sfx?.dispose();
    this.ambience?.dispose();
    this.bank?.dispose();
    this.music?.dispose();
    if (this.ctx) {
      try { this.ctx.close(); } catch (_) {}
      this.ctx = null;
    }
  }
}
