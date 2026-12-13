// 6 faixas principais de corrida: Drum'n'Bass, Big Beat, Electro Breaks, Rock Industrial, Funk/Maculelê e Techno Acid.
import { drumLayer, bassLayer, motifLayer, chordLayer, arpLayer, defineTrack } from './patterns.js';

// 1. Asfalto Molhado — Banda V8 (Drum'n'Bass, 172 BPM, Fm, ~2:47)
const asfaltoMolhado = (() => {
  const prog = [0, 0, 5, 3]; // i - i - VI - iv
  const progB = [5, 3, 0, 4]; // VI - iv - i - v
  const dnbDrums = drumLayer({
    kickDnB: ['X---------x-----', 'X---------x---o-'],
    snareDnB: ['----X-------X---', '----X--.--o-X---'],
    hatC: ['x-x-x-x-x-x-x-x-', 'xoxoxoxoxoxoxoxo'],
    ride: ['x---x---x---x---'],
  }, {
    fill: {
      kickDnB: 'X-------x---x---',
      snareDnB: '----X-----x-X-XX',
      hatC: 'x-x-x-x-x-x-----',
      crash: 'X---------------',
    },
    gains: { kickDnB: 0.9, snareDnB: 0.88, hatC: 0.45, ride: 0.34 },
  });
  const introDrums = drumLayer({
    hatC: 'x-o-x-o-x-o-x-o-',
    snareDnB: '----o-------o---',
    kickDnB: 'X---------------',
  }, { gains: { hatC: 0.4, snareDnB: 0.55, kickDnB: 0.72 } });

  const reese = bassLayer('reese', prog, [
    [0, 0, 6, 0.9], [6, 0, 4, 0.78], [10, 4, 4, 0.85, { glide: true }], [14, 2, 2, 0.75],
  ], { octave: 1, cutoff: 460, gain: 0.3, minIntensity: 0 });
  const reeseB = bassLayer('reese', progB, [
    [0, 0, 8, 0.92], [8, 2, 4, 0.8], [12, 4, 4, 0.86, { glide: true }],
  ], { octave: 1, cutoff: 540, gain: 0.32, minIntensity: 0 });
  const sub = bassLayer('sub', prog, [[0, 0, 10, 0.85], [10, 0, 6, 0.8]], { octave: 1, gain: 0.36 });

  const pad = chordLayer('pad', prog, [[0, 16, 0.58]], { octave: 3, voicing: [0, 2, 4], cutoff: 1400, gain: 0.14 });
  const padB = chordLayer('pad', progB, [[0, 16, 0.62]], { octave: 3, voicing: [0, 2, 4], cutoff: 1650, gain: 0.15 });

  const lead = motifLayer('lead', [
    [[0, 7, 3, 0.85], [4, 4, 2, 0.75], [6, 5, 2, 0.72], [10, 4, 4, 0.82]],
    [[0, 2, 3, 0.8], [4, 4, 3, 0.82], [8, 7, 4, 0.86], [12, 5, 4, 0.76]],
    [[0, 5, 3, 0.84], [4, 7, 3, 0.85], [8, 9, 4, 0.88], [12, 7, 4, 0.8]],
    [[0, 4, 4, 0.82], [6, 2, 4, 0.78], [10, 0, 6, 0.85]],
  ], { octave: 4, minIntensity: 0.35, gain: 0.18, cutoff: 3400 });

  const arp = arpLayer('pluck', prog, [0, null, 2, null, 4, null, 7, null, 4, null, 2, null, 0, null, 4, null], {
    octave: 4, minIntensity: 0.55, gain: 0.14,
  });

  const vocal = motifLayer('vocalChop', [
    [[0, 4, 3, 0.72, { vowel: 0 }], [10, 7, 3, 0.7, { vowel: 2 }]],
    [[6, 4, 3, 0.68, { vowel: 3 }], [12, 2, 3, 0.65, { vowel: 1 }]],
  ], { octave: 4, minIntensity: 0.65, gain: 0.24 });

  return defineTrack({
    id: 'asfalto-molhado',
    title: 'Asfalto Molhado',
    artist: 'Banda V8',
    genre: "Drum'n'Bass",
    bpm: 172,
    root: 5, // F
    scale: 'minor',
    swing: 0.04,
    contexts: ['corrida'],
    gainTrim: 0.96,
    sections: {
      intro: { bars: 12, layers: [introDrums, pad, sub] },
      verso: { bars: 16, layers: [dnbDrums, reese, sub, pad, arp] },
      refrao: { bars: 16, layers: [dnbDrums, reese, sub, pad, lead, arp, vocal] },
      quebra: { bars: 12, layers: [introDrums, padB, vocal, lead] },
      ponte: { bars: 16, layers: [dnbDrums, reeseB, padB, lead, arp] },
      climax: { bars: 24, layers: [dnbDrums, reese, sub, pad, lead, arp, vocal] },
      outro: { bars: 24, layers: [dnbDrums, reese, pad, arp] },
    },
    arrangement: [
      { name: 'intro', bars: 12 },
      { name: 'verso', bars: 16 },
      { name: 'refrao', bars: 16 },
      { name: 'quebra', bars: 12 },
      { name: 'ponte', bars: 16 },
      { name: 'climax', bars: 24 },
      { name: 'outro', bars: 24 },
    ],
  });
})();

// 2. Marcha Quente — Núcleo Rubro (Big Beat / Breakbeat, 132 BPM, Em, ~2:54)
const marchaQuente = (() => {
  const prog = [0, 0, 5, 6]; // i - i - VI - VII
  const progB = [3, 5, 0, 6];
  const breakDrums = drumLayer({
    kickPunch: ['X-----x---X-----', 'X-----x---X--o--'],
    snareCrack: ['----X-------X---', '----X--o----X--o'],
    hatC: ['x-x-x-x-x-x-x-x-'],
    hatO: ['--------------o-'],
    scratch: ['------------x---', '----------------'],
  }, {
    fill: {
      kickPunch: 'X-----x-X-------',
      snareCrack: '----X-----x-X-XX',
      crash: 'X---------------',
    },
    gains: { kickPunch: 0.92, snareCrack: 0.88, hatC: 0.44, scratch: 0.52 },
  });
  const introDrums = drumLayer({
    kickPunch: 'X---------x-----',
    hatC: 'x-o-x-o-x-o-x-o-',
    clap: '----x-------x---',
  }, { gains: { kickPunch: 0.82, hatC: 0.4, clap: 0.6 } });

  const bass = bassLayer('acid303', prog, [
    [0, 0, 3, 0.92], [3, 0, 2, 0.78], [6, 2, 2, 0.82], [8, 0, 3, 0.9], [12, 4, 2, 0.85], [14, 2, 2, 0.78],
  ], { octave: 1, cutoff: 1350, q: 6.2, gain: 0.3 });
  const bassB = bassLayer('acid303', progB, [
    [0, 0, 4, 0.92], [4, 2, 4, 0.84], [8, 4, 4, 0.88], [12, 2, 4, 0.8],
  ], { octave: 1, cutoff: 1650, q: 7.0, gain: 0.31 });

  const stabs = chordLayer('stab', prog, [[0, 2, 0.82], [6, 2, 0.75], [10, 2, 0.8]], {
    octave: 3, voicing: [0, 4], gain: 0.22, minIntensity: 0.25,
  });
  const riff = motifLayer('guitarMute', [
    [[0, 0, 2, 0.9], [2, 0, 2, 0.75], [6, 2, 2, 0.82], [8, 0, 2, 0.9], [12, 4, 2, 0.85], [14, 2, 2, 0.78]],
    [[0, 0, 2, 0.9], [4, 0, 2, 0.8], [6, 4, 2, 0.86], [10, 2, 2, 0.82], [12, 0, 4, 0.88]],
  ], { octave: 2, minIntensity: 0.5, gain: 0.23, role: 'arp' });
  const lead = motifLayer('lead', [
    [[0, 7, 4, 0.84], [6, 4, 2, 0.78], [8, 5, 4, 0.82], [12, 4, 4, 0.76]],
    [[0, 2, 4, 0.8], [4, 4, 4, 0.84], [8, 7, 6, 0.88]],
  ], { octave: 4, minIntensity: 0.6, gain: 0.18 });
  const pad = chordLayer('pad', prog, [[0, 16, 0.5]], { octave: 3, voicing: [0, 4], cutoff: 1200, gain: 0.13 });

  return defineTrack({
    id: 'marcha-quente',
    title: 'Marcha Quente',
    artist: 'Núcleo Rubro',
    genre: 'Big Beat',
    bpm: 132,
    root: 4, // E
    scale: 'minor',
    swing: 0.08,
    contexts: ['corrida'],
    gainTrim: 1.1,
    sections: {
      intro: { bars: 8, layers: [introDrums, bass, pad] },
      verso: { bars: 16, layers: [breakDrums, bass, stabs, pad] },
      refrao: { bars: 16, layers: [breakDrums, bass, stabs, riff, lead] },
      quebra: { bars: 8, layers: [introDrums, pad, stabs] },
      ponte: { bars: 16, layers: [breakDrums, bassB, riff, lead] },
      climax: { bars: 20, layers: [breakDrums, bass, stabs, riff, lead, pad] },
      outro: { bars: 12, layers: [breakDrums, bass, stabs] },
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

// 3. Fumaça no Píer — Subsolo 04 (Electro Breaks, 134 BPM, Dm, ~2:52)
const fumacaNoPier = (() => {
  const prog = [0, 0, 3, 4]; // i - i - iv - v
  const progB = [5, 3, 6, 4];
  const drums = drumLayer({
    kickSub: ['X-----x---x-----', 'X-----x-----x---'],
    snareTight: ['----X-------X---'],
    clap: ['----x-------x---'],
    hatC: ['x-x-x-x-x-x-x-x-'],
    hatO: ['--o-------o-----'],
  }, {
    fill: {
      kickSub: 'X---X---x---x---',
      snareTight: '----X-----X-XXXX',
      crash: 'X---------------',
    },
    gains: { kickSub: 0.9, snareTight: 0.85, clap: 0.55, hatC: 0.42 },
  });
  const introDrums = drumLayer({
    kickSub: 'X---------x-----',
    hatC: 'x---x---x---x---',
    rim: '----o-------o---',
  }, { gains: { kickSub: 0.8, hatC: 0.38, rim: 0.6 } });

  const bass = bassLayer('sub', prog, [
    [0, 0, 3, 0.9], [6, 0, 3, 0.84], [10, 4, 3, 0.86], [14, 2, 2, 0.78],
  ], { octave: 1, gain: 0.4 });
  const acid = bassLayer('acid303', prog, [
    [0, 0, 2, 0.82], [4, 2, 2, 0.76], [8, 4, 2, 0.85], [12, 2, 2, 0.78], [14, 0, 2, 0.75],
  ], { octave: 2, cutoff: 1800, q: 6.5, gain: 0.2, minIntensity: 0.35 });
  const arp = arpLayer('pluck', prog, [0, 4, 7, 4, 2, 4, 7, 4, 0, 4, 7, 9, 7, 4, 2, 0], {
    octave: 4, minIntensity: 0.2, gain: 0.16,
  });
  const arpB = arpLayer('pluck', progB, [0, 2, 4, 7, 4, 2, 0, 4, 7, 9, 7, 4, 2, 4, 0, null], {
    octave: 4, minIntensity: 0.2, gain: 0.17,
  });
  const vocal = motifLayer('vocalChop', [
    [[0, 0, 3, 0.75, { vowel: 1 }], [6, 4, 3, 0.78, { vowel: 0 }], [12, 2, 3, 0.72, { vowel: 4 }]],
    [[2, 4, 3, 0.76, { vowel: 2 }], [8, 7, 4, 0.8, { vowel: 0 }], [14, 4, 2, 0.7, { vowel: 3 }]],
  ], { octave: 4, minIntensity: 0.5, gain: 0.25 });
  const pad = chordLayer('pad', prog, [[0, 16, 0.55]], { octave: 3, voicing: [0, 2, 4], gain: 0.13 });

  return defineTrack({
    id: 'fumaca-no-pier',
    title: 'Fumaça no Píer',
    artist: 'Subsolo 04',
    genre: 'Electro Breaks',
    bpm: 134,
    root: 2, // D
    scale: 'minor',
    swing: 0.05,
    contexts: ['corrida'],
    gainTrim: 0.98,
    sections: {
      intro: { bars: 8, layers: [introDrums, bass, arp] },
      verso: { bars: 16, layers: [drums, bass, acid, arp, pad] },
      refrao: { bars: 16, layers: [drums, bass, acid, arp, vocal, pad] },
      quebra: { bars: 8, layers: [introDrums, pad, vocal] },
      ponte: { bars: 16, layers: [drums, bass, arpB, vocal] },
      climax: { bars: 20, layers: [drums, bass, acid, arp, vocal, pad] },
      outro: { bars: 12, layers: [drums, bass, arp] },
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

// 4. Pistão e Ferrugem — Aço Frio (Rock Industrial, 140 BPM, C#m, ~2:45)
const pistaoEFerrugem = (() => {
  const prog = [0, 0, 5, 6]; // i - i - VI - VII
  const progB = [3, 5, 6, 4];
  const drums = drumLayer({
    kickPunch: ['X-x---X-X-x-----', 'X-x---X---x-X---'],
    snareCrack: ['----X-------X---'],
    hatC: ['x-x-x-x-x-x-x-x-'],
    crash: ['X---------------', '----------------'],
  }, {
    fill: {
      kickPunch: 'X-x-X-x-X-------',
      snareCrack: '----X-----X-XXXX',
      crash: 'X---------------',
    },
    gains: { kickPunch: 0.94, snareCrack: 0.9, hatC: 0.42, crash: 0.5 },
  });
  const introDrums = drumLayer({
    kickPunch: 'X-------X-------',
    snareCrack: '----x-------x---',
    hatC: 'x---x---x---x---',
  }, { gains: { kickPunch: 0.85, snareCrack: 0.7 } });

  const bass = bassLayer('reese', prog, [
    [0, 0, 2, 0.9], [2, 0, 2, 0.8], [4, 0, 2, 0.85], [6, 0, 2, 0.8],
    [8, 0, 2, 0.9], [10, 0, 2, 0.8], [12, 2, 2, 0.85], [14, 0, 2, 0.8],
  ], { octave: 1, cutoff: 420, gain: 0.28 });

  const chug = bassLayer('guitarMute', prog, [
    [0, 0, 1, 0.92], [2, 0, 1, 0.82], [4, 0, 1, 0.88], [6, 0, 1, 0.8],
    [8, 0, 1, 0.92], [10, 0, 1, 0.82], [12, 0, 1, 0.88], [14, 0, 1, 0.8],
  ], { octave: 2, gain: 0.25, sidechain: false });

  const powerGtr = chordLayer('guitar', prog, [[0, 6, 0.85], [8, 6, 0.82]], {
    octave: 2, voicing: [0, 4], gain: 0.22, minIntensity: 0.4, sidechain: false, reverb: 0.16,
  });
  const powerGtrB = chordLayer('guitar', progB, [[0, 8, 0.86], [8, 8, 0.82]], {
    octave: 2, voicing: [0, 4], gain: 0.23, minIntensity: 0.35, sidechain: false, reverb: 0.16,
  });

  const lead = motifLayer('lead', [
    [[0, 7, 4, 0.85], [4, 5, 2, 0.78], [6, 4, 2, 0.78], [8, 2, 4, 0.82], [12, 4, 4, 0.8]],
    [[0, 7, 4, 0.86], [4, 9, 4, 0.88], [8, 7, 4, 0.84], [12, 4, 4, 0.8]],
  ], { octave: 4, minIntensity: 0.55, gain: 0.19, cutoff: 3800 });

  const pad = chordLayer('pad', prog, [[0, 16, 0.5]], { octave: 3, voicing: [0, 4], cutoff: 1300, gain: 0.12 });

  return defineTrack({
    id: 'pistao-e-ferrugem',
    title: 'Pistão e Ferrugem',
    artist: 'Aço Frio',
    genre: 'Rock Industrial',
    bpm: 140,
    root: 1, // C#
    scale: 'minor',
    swing: 0,
    contexts: ['corrida'],
    gainTrim: 0.9,
    sections: {
      intro: { bars: 8, layers: [introDrums, chug, pad] },
      verso: { bars: 16, layers: [drums, bass, chug, pad] },
      refrao: { bars: 16, layers: [drums, bass, chug, powerGtr, lead] },
      quebra: { bars: 8, layers: [introDrums, bass, pad] },
      ponte: { bars: 16, layers: [drums, bass, powerGtrB, lead] },
      climax: { bars: 20, layers: [drums, bass, chug, powerGtr, lead] },
      outro: { bars: 12, layers: [drums, bass, chug] },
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

// 5. Tambor da Madrugada — Coletivo Litoral (Funk Carioca / Maculelê Eletrônico, 130 BPM, Gm, ~2:42)
const tamborDaMadrugada = (() => {
  const prog = [0, 0, 5, 6]; // i - i - VI - VII
  const progB = [3, 4, 0, 0];
  // Batida inspirada no tamborzão + maculelê (3-3-4-2-4 sincopado)
  const drums = drumLayer({
    kickFunk: ['X--x--X---x-X---', 'X--x--X---x---x-'],
    atabaque: ['---x----x--x--o-', '---o--x----x--x-'],
    clap: ['----X-------X---'],
    agogoHi: ['x--x--x---x-----', 'x-----x--x--x---'],
    agogoLo: ['------o-----o-x-', '---o--------o-x-'],
    shaker: ['x-o-x-o-x-o-x-o-'],
  }, {
    fill: {
      kickFunk: 'X--x--X-X-x-X---',
      atabaque: '--x-x-x-x-x-x-XX',
      agogoHi: 'X---X---X---X---',
    },
    gains: { kickFunk: 0.94, atabaque: 0.74, clap: 0.78, agogoHi: 0.44, agogoLo: 0.42, shaker: 0.36 },
  });
  const introDrums = drumLayer({
    kickFunk: 'X--x--X---------',
    shaker: 'x-o-x-o-x-o-x-o-',
    agogoHi: 'x-----x---x-----',
  }, { gains: { kickFunk: 0.85, shaker: 0.36, agogoHi: 0.42 } });

  const sub = bassLayer('sub', prog, [
    [0, 0, 3, 0.92], [3, 0, 3, 0.82], [6, 2, 4, 0.88], [12, 4, 4, 0.84],
  ], { octave: 1, gain: 0.42 });
  const slap = bassLayer('slap', prog, [
    [0, 0, 2, 0.85], [6, 2, 2, 0.8], [10, 4, 2, 0.84], [14, 2, 2, 0.78],
  ], { octave: 2, minIntensity: 0.3, gain: 0.28 });

  const brass = motifLayer('brass', [
    [[0, 0, 3, 0.84], [6, 2, 2, 0.8], [10, 4, 4, 0.86]],
    [[0, 4, 3, 0.84], [6, 2, 3, 0.8], [12, 0, 4, 0.85]],
  ], { octave: 3, minIntensity: 0.45, gain: 0.2 });

  const vocal = motifLayer('vocalChop', [
    [[0, 7, 2, 0.78, { vowel: 0 }], [3, 7, 2, 0.72, { vowel: 0 }], [6, 4, 3, 0.8, { vowel: 1 }], [12, 2, 3, 0.75, { vowel: 3 }]],
    [[0, 4, 3, 0.76, { vowel: 2 }], [6, 7, 3, 0.82, { vowel: 0 }], [10, 5, 2, 0.74, { vowel: 1 }], [14, 4, 2, 0.72, { vowel: 0 }]],
  ], { octave: 4, minIntensity: 0.55, gain: 0.25 });

  const padB = chordLayer('pad', progB, [[0, 16, 0.52]], { octave: 3, voicing: [0, 2, 4], gain: 0.13 });

  return defineTrack({
    id: 'tambor-da-madrugada',
    title: 'Tambor da Madrugada',
    artist: 'Coletivo Litoral',
    genre: 'Funk / Maculelê',
    bpm: 130,
    root: 7, // G
    scale: 'minor',
    swing: 0.09,
    contexts: ['corrida', 'livre'],
    gainTrim: 0.94,
    sections: {
      intro: { bars: 8, layers: [introDrums, sub] },
      verso: { bars: 16, layers: [drums, sub, slap] },
      refrao: { bars: 16, layers: [drums, sub, slap, brass, vocal] },
      quebra: { bars: 8, layers: [introDrums, padB, vocal] },
      ponte: { bars: 16, layers: [drums, sub, padB, brass] },
      climax: { bars: 16, layers: [drums, sub, slap, brass, vocal] },
      outro: { bars: 8, layers: [drums, sub, slap] },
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

// 6. Sinal Verde — Circuito Sul (Techno Escuro / Acid 303, 138 BPM, Am, ~2:47)
const sinalVerde = (() => {
  const prog = [0, 0, 0, 5]; // hipnótico i - i - i - VI
  const progB = [3, 3, 5, 4];
  const drums = drumLayer({
    kickPunch: ['X---X---X---X---'],
    clap: ['----X-------X---'],
    hatC: ['--x---x---x---x-'],
    hatO: ['--o-------o-----'],
    ride: ['x-x-x-x-x-x-x-x-'],
  }, {
    fill: {
      kickPunch: 'X---X---X---X-X-',
      clap: '----X-----X-XXXX',
      crash: 'X---------------',
    },
    gains: { kickPunch: 0.94, clap: 0.78, hatC: 0.48, hatO: 0.44, ride: 0.28 },
  });
  const introDrums = drumLayer({
    kickPunch: 'X---X---X---X---',
    hatC: '--x---x---x---x-',
  }, { gains: { kickPunch: 0.88, hatC: 0.42 } });

  const sub = bassLayer('sub', prog, [
    [2, 0, 2, 0.86], [6, 0, 2, 0.86], [10, 0, 2, 0.86], [14, 0, 2, 0.86],
  ], { octave: 1, gain: 0.4 });
  const acid = bassLayer('acid303', prog, [
    [0, 0, 2, 0.92], [3, 0, 2, 0.75], [6, 2, 2, 0.88], [8, 4, 2, 0.94], [11, 2, 2, 0.78], [14, 4, 2, 0.9],
  ], { octave: 2, cutoff: 1500, q: 8.5, gain: 0.25, minIntensity: 0.2 });
  const acidB = bassLayer('acid303', progB, [
    [0, 0, 2, 0.92], [2, 2, 2, 0.82], [6, 4, 2, 0.9], [10, 2, 2, 0.84], [12, 0, 2, 0.92], [14, 4, 2, 0.86],
  ], { octave: 2, cutoff: 1850, q: 8.8, gain: 0.26, minIntensity: 0.2 });

  const stab = chordLayer('stab', prog, [[6, 2, 0.78], [14, 2, 0.76]], {
    octave: 3, voicing: [0, 4], minIntensity: 0.45, gain: 0.21,
  });
  const arp = arpLayer('pluck', prog, [0, null, 4, 2, null, 4, 7, null, 0, null, 4, 7, 4, null, 2, null], {
    octave: 4, minIntensity: 0.6, gain: 0.16,
  });
  const pad = chordLayer('pad', prog, [[0, 16, 0.55]], { octave: 3, voicing: [0, 4], cutoff: 1250, gain: 0.14 });

  return defineTrack({
    id: 'sinal-verde',
    title: 'Sinal Verde',
    artist: 'Circuito Sul',
    genre: 'Techno Acid',
    bpm: 138,
    root: 9, // A
    scale: 'minor',
    swing: 0,
    contexts: ['corrida'],
    gainTrim: 0.95,
    sections: {
      intro: { bars: 8, layers: [introDrums, sub, pad] },
      verso: { bars: 16, layers: [drums, sub, acid, pad] },
      refrao: { bars: 16, layers: [drums, sub, acid, stab, arp] },
      quebra: { bars: 8, layers: [introDrums, pad, arp] },
      ponte: { bars: 16, layers: [drums, sub, acidB, stab] },
      climax: { bars: 20, layers: [drums, sub, acid, stab, arp, pad] },
      outro: { bars: 12, layers: [drums, sub, acid] },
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

export const RACE_TRACKS = [
  asfaltoMolhado,
  marchaQuente,
  fumacaNoPier,
  pistaoEFerrugem,
  tamborDaMadrugada,
  sinalVerde,
];
