// Utilitários de composição, sequenciamento por grade (16 passos/compasso) e estrutura de seções.
import { degreeToMidi, rootName, SCALES as SCALES_REF } from '../synth.js';

// Constrói uma camada de bateria a partir de strings de 16 passos:
// 'X' = acento (1.0), 'x' = normal (0.78), 'o' = médio (0.58), '.' = fantasma (0.35), '-' ou ' ' = silêncio
export function drumLayer(patterns, opts = {}) {
  const fillPatterns = opts.fill || null;
  const minIntensity = opts.minIntensity ?? 0;
  const sidechainKick = opts.sidechainKick ?? true;

  return {
    kind: 'drum',
    role: 'drum',
    minIntensity,
    barEvents(bar, totalBars) {
      const isFill = fillPatterns && totalBars >= 4 && bar === totalBars - 1;
      const src = isFill ? fillPatterns : patterns;
      const events = [];
      for (const [inst, spec] of Object.entries(src)) {
        const str = Array.isArray(spec) ? spec[bar % spec.length] : spec;
        if (!str) continue;
        const clean = str.replace(/\s+/g, '');
        for (let s = 0; s < Math.min(16, clean.length); s++) {
          const ch = clean[s];
          if (ch === '-' || ch === '_') continue;
          const vel = ch === 'X' ? 1.0 : ch === 'x' ? 0.78 : ch === 'o' ? 0.58 : ch === '.' ? 0.34 : 0;
          if (vel <= 0) continue;
          const isKick = inst.startsWith('kick');
          events.push({
            step: s,
            inst,
            vel,
            durSteps: 1,
            sidechainTrigger: sidechainKick && isKick && vel >= 0.75,
            gain: opts.gains?.[inst] ?? opts.gain ?? 0.82,
            reverb: inst.includes('snare') || inst === 'clap' ? (opts.snareReverb ?? 0.14) : inst === 'crash' ? 0.3 : 0,
            pitchJitter: opts.pitchJitter ?? 0.012,
          });
        }
      }
      return events;
    },
  };
}

// Camada de baixo seguindo uma progressão de graus da escala por compasso
// pattern: array de [step, degreeOffset, durSteps, vel?]
export function bassLayer(inst, prog, pattern, opts = {}) {
  const octave = opts.octave ?? 1;
  const minIntensity = opts.minIntensity ?? 0;
  return {
    kind: 'melodic',
    role: 'bass',
    minIntensity,
    barEvents(bar, totalBars, track) {
      const rootDeg = prog[bar % prog.length];
      const pat = typeof pattern === 'function' ? pattern(bar, totalBars) : pattern;
      const events = [];
      let prevMidi = null;
      for (let i = 0; i < pat.length; i++) {
        const [step, degOff, durSteps, vel = 0.85, extra] = pat[i];
        const midi = degreeToMidi(track.root, track.scale, rootDeg + degOff, octave);
        events.push({
          step,
          inst,
          midi,
          durSteps,
          vel,
          opts: {
            gain: opts.gain,
            cutoff: opts.cutoff,
            q: opts.q,
            wave: opts.wave,
            sidechain: opts.sidechain ?? true,
            glideFrom: extra?.glide ? prevMidi : undefined,
          },
        });
        prevMidi = midi;
      }
      return events;
    },
  };
}

// Camada melódica (lead, pluck, vocalChop, brass, rhodes, guitar)
// phrases: array de frases por compasso; cada frase é array de [step, degree, durSteps, vel?, extra?]
export function motifLayer(inst, phrases, opts = {}) {
  const octave = opts.octave ?? 4;
  const minIntensity = opts.minIntensity ?? 0;
  const role = opts.role || 'lead';
  return {
    kind: 'melodic',
    role,
    minIntensity,
    barEvents(bar, totalBars, track) {
      const phrase = phrases[bar % phrases.length];
      if (!phrase || phrase.length === 0) return [];
      const events = [];
      for (let i = 0; i < phrase.length; i++) {
        const [step, deg, durSteps, vel = 0.78, extra] = phrase[i];
        if (deg === null || deg === undefined) continue;
        const midi = degreeToMidi(track.root, track.scale, deg, octave);
        events.push({
          step,
          inst,
          midi,
          durSteps,
          vel,
          passing: extra?.passing || false,
          opts: {
            gain: opts.gain,
            cutoff: opts.cutoff,
            wave: opts.wave,
            power: opts.power,
            delay: opts.delay,
            reverb: opts.reverb,
            sidechain: opts.sidechain ?? false,
            vowel: extra?.vowel,
          },
        });
      }
      return events;
    },
  };
}

// Camada de acordes / pads / stabs seguindo a progressão
// voicing: offsets de graus da escala (ex: [0, 2, 4] = tríade diatônica, [0, 4] = quinta aberta sem choque)
export function chordLayer(inst, prog, hits, opts = {}) {
  const octave = opts.octave ?? 3;
  const voicing = opts.voicing || [0, 2, 4];
  const minIntensity = opts.minIntensity ?? 0;
  return {
    kind: 'melodic',
    role: 'pad',
    minIntensity,
    barEvents(bar, totalBars, track) {
      const rootDeg = prog[bar % prog.length];
      const events = [];
      for (let i = 0; i < hits.length; i++) {
        const [step, durSteps, vel = 0.65] = hits[i];
        for (let v = 0; v < voicing.length; v++) {
          const midi = degreeToMidi(track.root, track.scale, rootDeg + voicing[v], octave);
          events.push({
            step,
            inst,
            midi,
            durSteps,
            vel: vel * (v === 0 ? 1.0 : 0.85),
            opts: {
              gain: opts.gain,
              cutoff: opts.cutoff,
              reverb: opts.reverb ?? 0.3,
              delay: opts.delay ?? 0.12,
              sidechain: opts.sidechain ?? true,
              power: false,
            },
          });
        }
      }
      return events;
    },
  };
}

// Camada de arpejo seguindo a progressão do compasso
export function arpLayer(inst, prog, pattern, opts = {}) {
  const octave = opts.octave ?? 4;
  const minIntensity = opts.minIntensity ?? 0.35;
  return {
    kind: 'melodic',
    role: 'arp',
    minIntensity,
    barEvents(bar, totalBars, track) {
      const rootDeg = prog[bar % prog.length];
      const events = [];
      for (let s = 0; s < pattern.length; s++) {
        const degOff = pattern[s];
        if (degOff === null || degOff === undefined) continue;
        const midi = degreeToMidi(track.root, track.scale, rootDeg + degOff, octave);
        events.push({
          step: s,
          inst,
          midi,
          durSteps: opts.durSteps ?? 1,
          vel: (s % 4 === 0 ? 0.82 : 0.62) * (opts.vel ?? 1),
          opts: {
            gain: opts.gain ?? 0.17,
            cutoff: opts.cutoff ?? 3400,
            delay: opts.delay ?? 0.28,
            reverb: opts.reverb ?? 0.18,
            sidechain: opts.sidechain ?? true,
          },
        });
      }
      return events;
    },
  };
}

// Condução de vozes: ajusta notas melódicas sustentadas que colidiriam por semitom (1 ou 11) com o baixo do compasso,
// movendo-as para o grau diatônico consonante mais próximo na escala da faixa.
function applyVoiceLeading(sectionDef, track) {
  const bassLayers = sectionDef.layers.filter((l) => l.role === 'bass');
  if (!bassLayers.length) return sectionDef;

  const scale = [0, 2, 3, 5, 7, 8, 10]; // fallback
  const wrappedLayers = sectionDef.layers.map((layer) => {
    if (layer.kind === 'drum' || layer.role === 'bass') return layer;
    const origBarEvents = layer.barEvents;
    return {
      ...layer,
      barEvents(bar, totalBars, tr) {
        const bassSteps = new Array(16).fill(null);
        for (let b = 0; b < bassLayers.length; b++) {
          const bevs = bassLayers[b].barEvents(bar, totalBars, tr);
          for (let j = 0; j < bevs.length; j++) {
            const be = bevs[j];
            if (be.midi == null) continue;
            const st = Math.max(0, Math.min(15, Math.round(be.step)));
            const span = Math.min(16 - st, Math.ceil(be.durSteps || 1));
            for (let k = 0; k < span; k++) bassSteps[st + k] = Math.round(be.midi);
          }
        }
        const evs = origBarEvents(bar, totalBars, tr);
        const root = ((tr.root % 12) + 12) % 12;
        const sc = SCALES_REF[tr.scale] || scale;
        return evs.map((ev) => {
          if (ev.midi == null || (ev.durSteps || 1) < 2) return ev;
          const st = Math.max(0, Math.min(15, Math.round(ev.step)));
          const span = Math.min(16 - st, Math.ceil(ev.durSteps || 1));
          const bassSet = new Set();
          for (let k = 0; k < span; k++) {
            if (bassSteps[st + k] != null) bassSet.add(bassSteps[st + k] % 12);
          }
          if (!bassSet.size) return ev;

          const clashes = (m) => {
            const pc = ((m % 12) + 12) % 12;
            for (const bp of bassSet) {
              const d = Math.abs(pc - bp) % 12;
              if (d === 1 || d === 11) return true;
            }
            return false;
          };

          if (!clashes(ev.midi)) return ev;
          // Procura nota diatônica mais próxima (distância ±1..±5 semitons) sem choque
          for (let delta = 1; delta <= 5; delta++) {
            for (const dir of [1, -1]) {
              const cand = ev.midi + dir * delta;
              const rel = ((cand - root) % 12 + 12) % 12;
              if (sc.includes(rel) && !clashes(cand)) {
                return { ...ev, midi: cand };
              }
            }
          }
          return ev;
        });
      },
    };
  });

  return { ...sectionDef, layers: wrappedLayers };
}

// Finaliza a definição de uma faixa calculando a duração exata e metadados
export function defineTrack(spec) {
  let totalBars = 0;
  const sectionMap = [];
  const secPerBar = (60 / spec.bpm) * 4;
  for (const item of spec.arrangement) {
    const def = spec.sections[item.name];
    const bars = item.bars || def?.bars || 4;
    sectionMap.push({
      name: item.name,
      startBar: totalBars,
      bars,
      startSec: totalBars * secPerBar,
      endSec: (totalBars + bars) * secPerBar,
    });
    totalBars += bars;
  }
  const duration = Math.round(totalBars * secPerBar * 10) / 10;
  const track = {
    ...spec,
    key: rootName(spec.root, spec.scale),
    totalBars,
    duration,
    sectionMap,
    gainTrim: spec.gainTrim ?? 1.0,
    swing: spec.swing ?? 0,
    isStinger: !!spec.isStinger,
  };
  const sections = {};
  for (const [k, def] of Object.entries(spec.sections)) {
    sections[k] = applyVoiceLeading(def, track);
  }
  track.sections = sections;
  return track;
}
