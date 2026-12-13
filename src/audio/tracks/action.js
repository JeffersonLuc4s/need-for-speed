// 6 faixas de ação: 2 perseguição, 2 chefe, 1 drift e 1 arrancada.
import { drumLayer, bassLayer, motifLayer, chordLayer, arpLayer, defineTrack } from './patterns.js';

// 7. Sirene no Espelho — Unidade Zero (Perseguição Breakbeat/Industrial, 152 BPM, Bm, ~2:32)
const sireneNoEspelho = (() => {
  const prog = [0, 0, 5, 4]; // tensão i - i - VI - v
  const progB = [3, 5, 6, 4];
  const drums = drumLayer({
    kickPunch: ['X-----x---X-x---', 'X-----x-X---x---'],
    snareCrack: ['----X-------X---', '----X--o----X-o-'],
    hatC: ['x-x-x-x-x-x-x-x-'],
    rim: ['--o-------o-----'],
  }, {
    fill: {
      kickPunch: 'X---X---X-X-X---',
      snareCrack: '----X-----X-XXXX',
      crash: 'X---------------',
    },
    gains: { kickPunch: 0.94, snareCrack: 0.9, hatC: 0.44, rim: 0.55 },
  });
  const introDrums = drumLayer({
    kickPunch: 'X-------X-------',
    hatC: 'x-o-x-o-x-o-x-o-',
    rim: '----o-------o---',
  }, { gains: { kickPunch: 0.82, hatC: 0.4, rim: 0.55 } });

  const bass = bassLayer('reese', prog, [
    [0, 0, 4, 0.92], [4, 0, 2, 0.82], [6, 2, 2, 0.86], [8, 0, 4, 0.92], [12, 4, 4, 0.88],
  ], { octave: 1, cutoff: 480, gain: 0.3 });

  const pulse = arpLayer('pluck', prog, [0, 0, 4, 0, 2, 0, 4, 0, 0, 0, 4, 0, 5, 4, 2, 0], {
    octave: 3, minIntensity: 0.25, gain: 0.16, cutoff: 2800,
  });

  // Metais tensos crescem conforme a intensidade da perseguição sobe
  const brass = motifLayer('brass', [
    [[0, 0, 6, 0.86], [8, 4, 4, 0.88], [12, 2, 4, 0.82]],
    [[0, 5, 6, 0.88], [8, 4, 6, 0.86]],
  ], { octave: 3, minIntensity: 0.45, gain: 0.22 });

  const gtr = bassLayer('guitarMute', prog, [
    [0, 0, 1, 0.9], [2, 0, 1, 0.82], [6, 2, 1, 0.86], [8, 0, 1, 0.9], [10, 0, 1, 0.84], [12, 4, 2, 0.88],
  ], { octave: 2, minIntensity: 0.65, gain: 0.24, sidechain: false });

  const lead = motifLayer('lead', [
    [[0, 7, 3, 0.85], [4, 5, 3, 0.82], [8, 4, 4, 0.86], [12, 2, 4, 0.8]],
    [[0, 4, 3, 0.84], [4, 7, 3, 0.88], [8, 9, 4, 0.9], [12, 7, 4, 0.84]],
  ], { octave: 4, minIntensity: 0.72, gain: 0.19, cutoff: 4000 });

  const padB = chordLayer('pad', progB, [[0, 16, 0.56]], { octave: 3, voicing: [0, 4], cutoff: 1400, gain: 0.14 });

  return defineTrack({
    id: 'sirene-no-espelho',
    title: 'Sirene no Espelho',
    artist: 'Unidade Zero',
    genre: 'Perseguição Industrial',
    bpm: 152,
    root: 11, // B
    scale: 'minor',
    swing: 0.02,
    contexts: ['perseguicao'],
    gainTrim: 0.92,
    sections: {
      intro: { bars: 8, layers: [introDrums, bass, pulse] },
      verso: { bars: 16, layers: [drums, bass, pulse, brass] },
      refrao: { bars: 16, layers: [drums, bass, pulse, brass, gtr, lead] },
      quebra: { bars: 8, layers: [introDrums, padB, pulse] },
      ponte: { bars: 16, layers: [drums, bass, padB, brass, gtr] },
      climax: { bars: 20, layers: [drums, bass, pulse, brass, gtr, lead] },
      outro: { bars: 12, layers: [drums, bass, pulse, brass] },
    },
    arrangement: [
      { name: 'intro', bars: 8 },
      { name: 'verso', bars: 16 },
      { name: 'refrao', bars: 16 },
      { name: 'quebra', bars: 8 },
      { name: 'ponte', bars: 16 },
      { name: 'climax', bars: 20 },
      { name: 'outro', bars: 12 },
    ],
  });
})();

// 8. Cerco Fechado — Banda V8 (Perseguição DnB Agressivo, 174 BPM, D#m, ~2:34)
const cercoFechado = (() => {
  const prog = [0, 0, 1, 0]; // Frígio: tensão de perseguição i - i - bII - i
  const progB = [3, 1, 4, 0];
  const drums = drumLayer({
    kickDnB: ['X---------x-----', 'X-------x-x-----'],
    snareDnB: ['----X-------X---', '----X--o----X--o'],
    hatC: ['xoxoxoxoxoxoxoxo'],
    ride: ['x---x---x---x---'],
  }, {
    fill: {
      kickDnB: 'X-------x---x---',
      snareDnB: '----X-----X-XXXX',
      crash: 'X---------------',
    },
    gains: { kickDnB: 0.94, snareDnB: 0.92, hatC: 0.44, ride: 0.34 },
  });
  const introDrums = drumLayer({
    kickDnB: 'X---------------',
    hatC: 'x-x-x-x-x-x-x-x-',
    snareDnB: '----o-------o---',
  }, { gains: { kickDnB: 0.78, hatC: 0.38, snareDnB: 0.56 } });

  const reese = bassLayer('reese', prog, [
    [0, 0, 6, 0.94], [6, 0, 4, 0.85], [10, 4, 4, 0.9, { glide: true }], [14, 2, 2, 0.82],
  ], { octave: 1, cutoff: 560, q: 3.8, gain: 0.32 });
  const sub = bassLayer('sub', prog, [[0, 0, 10, 0.88], [10, 0, 6, 0.84]], { octave: 1, gain: 0.36 });

  const brass = chordLayer('brass', prog, [[0, 6, 0.8], [10, 6, 0.78]], {
    octave: 3, voicing: [0, 4], minIntensity: 0.4, gain: 0.2,
  });
  const arp = arpLayer('pluck', prog, [0, null, 4, null, 2, null, 4, 7, 0, null, 4, null, 2, 4, 7, null], {
    octave: 4, minIntensity: 0.5, gain: 0.16,
  });
  const lead = motifLayer('lead', [
    [[0, 7, 4, 0.86], [4, 4, 4, 0.82], [8, 5, 4, 0.85], [12, 4, 4, 0.8]],
    [[0, 2, 4, 0.84], [4, 4, 4, 0.86], [8, 7, 8, 0.9]],
  ], { octave: 4, minIntensity: 0.7, gain: 0.19, cutoff: 4200 });
  const padB = chordLayer('pad', progB, [[0, 16, 0.55]], { octave: 3, voicing: [0, 4], cutoff: 1500, gain: 0.14 });

  return defineTrack({
    id: 'cerco-fechado',
    title: 'Cerco Fechado',
    artist: 'Banda V8',
    genre: "Drum'n'Bass Tenso",
    bpm: 174,
    root: 3, // D#
    scale: 'phrygian',
    swing: 0.03,
    contexts: ['perseguicao'],
    gainTrim: 0.85,
    sections: {
      intro: { bars: 12, layers: [introDrums, sub, padB] },
      verso: { bars: 16, layers: [drums, reese, sub, arp] },
      refrao: { bars: 16, layers: [drums, reese, sub, brass, arp, lead] },
      quebra: { bars: 12, layers: [introDrums, padB, brass] },
      ponte: { bars: 16, layers: [drums, reese, padB, brass, arp] },
      climax: { bars: 24, layers: [drums, reese, sub, brass, arp, lead] },
      outro: { bars: 16, layers: [drums, reese, sub, brass] },
    },
    arrangement: [
      { name: 'intro', bars: 12 },
      { name: 'verso', bars: 16 },
      { name: 'refrao', bars: 16 },
      { name: 'quebra', bars: 12 },
      { name: 'ponte', bars: 16 },
      { name: 'climax', bars: 24 },
      { name: 'outro', bars: 16 },
    ],
  });
})();

// 9. Dúzia Rubra — Aço Frio (Chefe Rock Industrial / Big Beat, 146 BPM, F#m, ~2:51)
const duziaRubra = (() => {
  const prog = [0, 0, 5, 4]; // i - i - VI - v
  const progB = [3, 5, 6, 4];
  const drums = drumLayer({
    kickPunch: ['X-x---X-X---x---', 'X-x---X---x-X---'],
    snareCrack: ['----X-------X---'],
    hatC: ['x-x-x-x-x-x-x-x-'],
    crash: ['X---------------', '----------------'],
  }, {
    fill: {
      kickPunch: 'X-x-X-x-X---X---',
      snareCrack: '----X-----X-XXXX',
      crash: 'X---------------',
    },
    gains: { kickPunch: 0.95, snareCrack: 0.92, hatC: 0.44, crash: 0.52 },
  });
  const introDrums = drumLayer({
    kickPunch: 'X-------X-------',
    snareCrack: '----x-------x---',
    ride: 'x---x---x---x---',
  }, { gains: { kickPunch: 0.86, snareCrack: 0.72, ride: 0.38 } });

  const bass = bassLayer('reese', prog, [
    [0, 0, 4, 0.92], [4, 0, 4, 0.86], [8, 4, 4, 0.9], [12, 2, 4, 0.84],
  ], { octave: 1, cutoff: 480, gain: 0.3 });

  const chug = bassLayer('guitarMute', prog, [
    [0, 0, 1, 0.94], [2, 0, 1, 0.84], [4, 0, 1, 0.9], [6, 2, 1, 0.84],
    [8, 0, 1, 0.94], [10, 0, 1, 0.84], [12, 4, 1, 0.9], [14, 2, 1, 0.84],
  ], { octave: 2, gain: 0.25, sidechain: false });

  const power = chordLayer('guitar', prog, [[0, 6, 0.86], [8, 6, 0.84]], {
    octave: 2, voicing: [0, 4], gain: 0.22, minIntensity: 0.35, sidechain: false, reverb: 0.18,
  });
  const powerB = chordLayer('guitar', progB, [[0, 8, 0.88], [8, 8, 0.84]], {
    octave: 2, voicing: [0, 4], gain: 0.23, minIntensity: 0.3, sidechain: false, reverb: 0.18,
  });

  const brass = chordLayer('brass', prog, [[0, 8, 0.78], [8, 8, 0.74]], {
    octave: 3, voicing: [0, 4], minIntensity: 0.5, gain: 0.2,
  });

  const lead = motifLayer('lead', [
    [[0, 7, 4, 0.88], [4, 9, 4, 0.86], [8, 7, 4, 0.84], [12, 4, 4, 0.82]],
    [[0, 5, 4, 0.85], [4, 4, 4, 0.82], [8, 2, 4, 0.84], [12, 0, 4, 0.88]],
  ], { octave: 4, minIntensity: 0.6, gain: 0.2, cutoff: 4200 });

  const pad = chordLayer('pad', prog, [[0, 16, 0.56]], { octave: 3, voicing: [0, 4], gain: 0.13 });

  return defineTrack({
    id: 'duzia-rubra',
    title: 'Dúzia Rubra',
    artist: 'Aço Frio',
    genre: 'Rock Chefe',
    bpm: 146,
    root: 6, // F#
    scale: 'minor',
    swing: 0,
    contexts: ['chefe'],
    gainTrim: 0.78,
    sections: {
      intro: { bars: 8, layers: [introDrums, chug, pad] },
      verso: { bars: 16, layers: [drums, bass, chug, power] },
      refrao: { bars: 16, layers: [drums, bass, chug, power, brass, lead] },
      quebra: { bars: 8, layers: [introDrums, pad, brass] },
      ponte: { bars: 16, layers: [drums, bass, powerB, brass, lead] },
      climax: { bars: 24, layers: [drums, bass, chug, power, brass, lead] },
      outro: { bars: 16, layers: [drums, bass, chug, power] },
    },
    arrangement: [
      { name: 'intro', bars: 8 },
      { name: 'verso', bars: 16 },
      { name: 'refrao', bars: 16 },
      { name: 'quebra', bars: 8 },
      { name: 'ponte', bars: 16 },
      { name: 'climax', bars: 24 },
      { name: 'outro', bars: 16 },
    ],
  });
})();

// 10. Corte no Vermelho — Núcleo Rubro (Chefe Neurofunk / Synth, 168 BPM, Cm, ~2:40)
const corteNoVermelho = (() => {
  const prog = [0, 0, 5, 6]; // i - i - VI - VII
  const progB = [3, 5, 0, 4];
  const drums = drumLayer({
    kickDnB: ['X---------x-----', 'X-------x-x---o-'],
    snareDnB: ['----X-------X---'],
    hatC: ['x-x-x-x-x-x-x-x-'],
    hatO: ['--------------o-'],
  }, {
    fill: {
      kickDnB: 'X---x---X---x---',
      snareDnB: '----X-----X-XXXX',
      crash: 'X---------------',
    },
    gains: { kickDnB: 0.94, snareDnB: 0.92, hatC: 0.45 },
  });
  const introDrums = drumLayer({
    kickDnB: 'X---------------',
    hatC: 'x---x---x---x---',
    rim: '----o-------o---',
  }, { gains: { kickDnB: 0.8, hatC: 0.4, rim: 0.55 } });

  const reese = bassLayer('reese', prog, [
    [0, 0, 6, 0.94], [6, 2, 4, 0.86], [10, 4, 4, 0.92, { glide: true }], [14, 2, 2, 0.84],
  ], { octave: 1, cutoff: 620, q: 4.2, gain: 0.32 });
  const acid = bassLayer('acid303', prog, [
    [0, 0, 2, 0.88], [4, 4, 2, 0.84], [8, 2, 2, 0.86], [12, 4, 2, 0.9], [14, 0, 2, 0.84],
  ], { octave: 2, cutoff: 1900, q: 7.5, gain: 0.22, minIntensity: 0.35 });

  const lead = motifLayer('lead', [
    [[0, 7, 3, 0.86], [4, 4, 3, 0.82], [8, 5, 4, 0.86], [12, 4, 4, 0.82]],
    [[0, 2, 4, 0.84], [4, 4, 4, 0.88], [8, 7, 4, 0.9], [12, 9, 4, 0.86]],
  ], { octave: 4, minIntensity: 0.45, gain: 0.2, cutoff: 4200 });

  const vocal = motifLayer('vocalChop', [
    [[0, 4, 3, 0.78, { vowel: 0 }], [8, 7, 3, 0.8, { vowel: 2 }]],
    [[4, 5, 3, 0.76, { vowel: 1 }], [12, 4, 3, 0.74, { vowel: 3 }]],
  ], { octave: 4, minIntensity: 0.65, gain: 0.25 });

  const padB = chordLayer('pad', progB, [[0, 16, 0.56]], { octave: 3, voicing: [0, 2, 4], gain: 0.14 });

  return defineTrack({
    id: 'corte-no-vermelho',
    title: 'Corte no Vermelho',
    artist: 'Núcleo Rubro',
    genre: 'Neurofunk Chefe',
    bpm: 168,
    root: 0, // C
    scale: 'minor',
    swing: 0.03,
    contexts: ['chefe'],
    gainTrim: 0.92,
    sections: {
      intro: { bars: 12, layers: [introDrums, reese, padB] },
      verso: { bars: 16, layers: [drums, reese, acid] },
      refrao: { bars: 16, layers: [drums, reese, acid, lead, vocal] },
      quebra: { bars: 12, layers: [introDrums, padB, vocal] },
      ponte: { bars: 16, layers: [drums, reese, padB, lead] },
      climax: { bars: 24, layers: [drums, reese, acid, lead, vocal] },
      outro: { bars: 16, layers: [drums, reese, acid] },
    },
    arrangement: [
      { name: 'intro', bars: 12 },
      { name: 'verso', bars: 16 },
      { name: 'refrao', bars: 16 },
      { name: 'quebra', bars: 12 },
      { name: 'ponte', bars: 16 },
      { name: 'climax', bars: 24 },
      { name: 'outro', bars: 16 },
    ],
  });
})();

// 11. Pneu Cantando — Lado B Porto (Hip-Hop Instrumental / Drift, 96 BPM, Ebm, ~2:40)
const pneuCantando = (() => {
  const prog = [0, 0, 5, 4]; // i - i - VI - v
  const progB = [3, 5, 0, 4];
  const drums = drumLayer({
    kickSub: ['X-----x---x-----', 'X-----x--x----o-'],
    snareCrack: ['----X-------X---'],
    clap: ['----x-------x---'],
    hatC: ['x-x-x-x-x-x-x-x-', 'x-x-xox-x-x-xox-'],
    scratch: ['------------x---', '----------------'],
  }, {
    fill: {
      kickSub: 'X-----x---x-X---',
      snareCrack: '----X-----x-X-XX',
      scratch: '------------X---',
    },
    gains: { kickSub: 0.94, snareCrack: 0.88, clap: 0.62, hatC: 0.42, scratch: 0.56 },
  });
  const introDrums = drumLayer({
    kickSub: 'X---------x-----',
    hatC: 'x---x---x---x---',
    rim: '----o-------o---',
  }, { gains: { kickSub: 0.85, hatC: 0.38, rim: 0.6 } });

  const sub = bassLayer('sub', prog, [
    [0, 0, 6, 0.94], [6, 0, 4, 0.85], [10, 2, 4, 0.88, { glide: true }], [14, 0, 2, 0.8],
  ], { octave: 1, gain: 0.44 });

  const brass = motifLayer('brass', [
    [[0, 0, 4, 0.84], [6, 2, 2, 0.8], [10, 4, 4, 0.86]],
    [[0, 4, 4, 0.84], [6, 2, 4, 0.8], [12, 0, 4, 0.85]],
  ], { octave: 3, minIntensity: 0.3, gain: 0.21 });

  const lead = motifLayer('pluck', [
    [[0, 7, 2, 0.82], [3, 4, 2, 0.78], [6, 5, 2, 0.8], [10, 4, 3, 0.84], [14, 2, 2, 0.76]],
    [[0, 4, 2, 0.8], [4, 7, 3, 0.84], [8, 5, 2, 0.78], [12, 4, 4, 0.82]],
  ], { octave: 4, minIntensity: 0.45, gain: 0.22 });

  const vocal = motifLayer('vocalChop', [
    [[2, 4, 3, 0.76, { vowel: 0 }], [10, 7, 3, 0.78, { vowel: 3 }]],
    [[6, 4, 3, 0.74, { vowel: 1 }], [14, 2, 2, 0.72, { vowel: 4 }]],
  ], { octave: 4, minIntensity: 0.55, gain: 0.25 });

  const rhodes = chordLayer('rhodes', prog, [[0, 12, 0.62]], { octave: 3, voicing: [0, 2, 4], gain: 0.18 });
  const rhodesB = chordLayer('rhodes', progB, [[0, 12, 0.64]], { octave: 3, voicing: [0, 2, 4], gain: 0.19 });

  return defineTrack({
    id: 'pneu-cantando',
    title: 'Pneu Cantando',
    artist: 'Lado B Porto',
    genre: 'Hip-Hop Drift',
    bpm: 96,
    root: 3, // Eb
    scale: 'minor',
    swing: 0.14,
    contexts: ['drift'],
    gainTrim: 0.96,
    sections: {
      intro: { bars: 6, layers: [introDrums, sub, rhodes] },
      verso: { bars: 12, layers: [drums, sub, rhodes, brass] },
      refrao: { bars: 12, layers: [drums, sub, rhodes, brass, lead, vocal] },
      quebra: { bars: 6, layers: [introDrums, rhodesB, vocal] },
      ponte: { bars: 12, layers: [drums, sub, rhodesB, lead] },
      climax: { bars: 10, layers: [drums, sub, rhodes, brass, lead, vocal] },
      outro: { bars: 6, layers: [drums, sub, rhodes] },
    },
    arrangement: [
      { name: 'intro', bars: 6 },
      { name: 'verso', bars: 12 },
      { name: 'refrao', bars: 12 },
      { name: 'quebra', bars: 6 },
      { name: 'ponte', bars: 12 },
      { name: 'climax', bars: 10 },
      { name: 'outro', bars: 6 },
    ],
  });
})();

// 12. Quarto de Milha — Turbina 99 (Arrancada Electro-Rock Explosivo, 148 BPM, G#m, ~2:23)
const quartoDeMilha = (() => {
  const prog = [0, 0, 6, 5]; // i - i - VII - VI
  const progB = [3, 4, 5, 6];
  const drums = drumLayer({
    kickPunch: ['X---X-x-X---X---', 'X---X-x-X-x-X---'],
    snareCrack: ['----X-------X---'],
    hatC: ['x-x-x-x-x-x-x-x-'],
    crash: ['X---------------', '----------------'],
  }, {
    fill: {
      kickPunch: 'X---X---X-X-X---',
      snareCrack: '----X-----X-XXXX',
      crash: 'X---------------',
    },
    gains: { kickPunch: 0.95, snareCrack: 0.92, hatC: 0.44, crash: 0.5 },
  });
  const introDrums = drumLayer({
    kickPunch: 'X---X---X---X---',
    clap: '----x-------x---',
  }, { gains: { kickPunch: 0.86, clap: 0.7 } });

  const bass = bassLayer('acid303', prog, [
    [0, 0, 2, 0.94], [2, 0, 2, 0.84], [4, 2, 2, 0.88], [6, 0, 2, 0.84],
    [8, 4, 2, 0.92], [10, 2, 2, 0.84], [12, 0, 2, 0.9], [14, 4, 2, 0.86],
  ], { octave: 1, cutoff: 1750, q: 7.2, gain: 0.3 });

  const chug = bassLayer('guitarMute', prog, [
    [0, 0, 1, 0.94], [2, 0, 1, 0.86], [4, 0, 1, 0.9], [6, 0, 1, 0.84],
    [8, 0, 1, 0.94], [10, 0, 1, 0.86], [12, 4, 1, 0.9], [14, 2, 1, 0.84],
  ], { octave: 2, minIntensity: 0.25, gain: 0.24, sidechain: false });

  const arp = arpLayer('pluck', prog, [0, 4, 7, 4, 0, 4, 7, 9, 7, 4, 2, 4, 0, 4, 7, 4], {
    octave: 4, minIntensity: 0.4, gain: 0.16,
  });
  const lead = motifLayer('lead', [
    [[0, 7, 4, 0.88], [4, 9, 4, 0.9], [8, 7, 4, 0.86], [12, 4, 4, 0.84]],
    [[0, 5, 4, 0.86], [4, 4, 4, 0.84], [8, 7, 8, 0.9]],
  ], { octave: 4, minIntensity: 0.55, gain: 0.2, cutoff: 4300 });
  const padB = chordLayer('pad', progB, [[0, 16, 0.54]], { octave: 3, voicing: [0, 4], gain: 0.13 });

  return defineTrack({
    id: 'quarto-de-milha',
    title: 'Quarto de Milha',
    artist: 'Turbina 99',
    genre: 'Electro-Rock',
    bpm: 148,
    root: 8, // G#
    scale: 'minor',
    swing: 0,
    contexts: ['arrancada'],
    gainTrim: 0.92,
    sections: {
      intro: { bars: 8, layers: [introDrums, bass, arp] },
      verso: { bars: 16, layers: [drums, bass, chug, arp] },
      refrao: { bars: 16, layers: [drums, bass, chug, arp, lead] },
      quebra: { bars: 8, layers: [introDrums, padB, arp] },
      ponte: { bars: 16, layers: [drums, bass, padB, lead] },
      climax: { bars: 16, layers: [drums, bass, chug, arp, lead] },
      outro: { bars: 8, layers: [drums, bass, chug] },
    },
    arrangement: [
      { name: 'intro', bars: 8 },
      { name: 'verso', bars: 16 },
      { name: 'refrao', bars: 16 },
      { name: 'quebra', bars: 8 },
      { name: 'ponte', bars: 16 },
      { name: 'climax', bars: 16 },
      { name: 'outro', bars: 8 },
    ],
  });
})();

export const ACTION_TRACKS = [
  sireneNoEspelho,
  cercoFechado,
  duziaRubra,
  corteNoVermelho,
  pneuCantando,
  quartoDeMilha,
];
