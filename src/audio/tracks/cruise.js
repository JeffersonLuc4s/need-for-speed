// 5 faixas de cruzeiro/menu/garagem/história + 2 vinhetas (vitória e derrota).
import { drumLayer, bassLayer, motifLayer, chordLayer, arpLayer, defineTrack } from './patterns.js';

// 13. Brisa do Cais — Trio Baía (Samba-Rock Elétrico, 114 BPM, A Dórico, ~2:57)
const brisaDoCais = (() => {
  const prog = [0, 3, 0, 4]; // i - IV - i - v (dórico sueco/brasileiro)
  const progB = [5, 3, 2, 4];
  const drums = drumLayer({
    kickFunk: ['X-----x---X---o-', 'X-----x--oX-----'],
    snareTight: ['----X-------X---'],
    rim: ['--o---o---o---o-'],
    shaker: ['x-o-x-o-x-o-x-o-'],
    agogoHi: ['x--x--x---x-----', 'x-----x--x--x---'],
    agogoLo: ['------o-----o-x-'],
    hatO: ['--------------o-'],
  }, {
    fill: {
      kickFunk: 'X-----x---x-X---',
      snareTight: '----X-----o-X-XX',
      agogoHi: 'X---X---X---X---',
    },
    gains: { kickFunk: 0.9, snareTight: 0.8, rim: 0.56, shaker: 0.36, agogoHi: 0.42, agogoLo: 0.38 },
  });
  const introDrums = drumLayer({
    kickFunk: 'X---------x-----',
    shaker: 'x-o-x-o-x-o-x-o-',
    rim: '----o--o----o---',
  }, { gains: { kickFunk: 0.78, shaker: 0.36, rim: 0.56 } });

  const slap = bassLayer('slap', prog, [
    [0, 0, 3, 0.9], [3, 0, 2, 0.76], [6, 2, 2, 0.84], [8, 4, 3, 0.88], [12, 2, 2, 0.8], [14, 0, 2, 0.78],
  ], { octave: 1, gain: 0.4 });
  const slapB = bassLayer('slap', progB, [
    [0, 0, 4, 0.9], [6, 2, 2, 0.84], [8, 4, 4, 0.88], [14, 2, 2, 0.8],
  ], { octave: 1, gain: 0.4 });

  const rhodes = chordLayer('rhodes', prog, [[0, 6, 0.72], [6, 4, 0.66], [10, 6, 0.7]], {
    octave: 3, voicing: [0, 2, 4], gain: 0.21,
  });
  const rhodesB = chordLayer('rhodes', progB, [[0, 8, 0.72], [8, 8, 0.68]], {
    octave: 3, voicing: [0, 2, 4], gain: 0.22,
  });

  const lead = motifLayer('lead', [
    [[0, 4, 2, 0.8], [3, 5, 2, 0.78], [6, 7, 3, 0.84], [10, 4, 3, 0.8], [14, 2, 2, 0.75]],
    [[0, 0, 3, 0.78], [4, 2, 2, 0.76], [6, 4, 4, 0.84], [12, 5, 4, 0.8]],
  ], { octave: 4, minIntensity: 0.4, gain: 0.17, cutoff: 3200 });

  const brass = motifLayer('brass', [
    [[0, 0, 3, 0.76], [6, 2, 2, 0.74], [10, 4, 3, 0.78]],
    [[6, 4, 3, 0.78], [12, 2, 3, 0.74]],
  ], { octave: 3, minIntensity: 0.55, gain: 0.18 });

  return defineTrack({
    id: 'brisa-do-cais',
    title: 'Brisa do Cais',
    artist: 'Trio Baía',
    genre: 'Samba-Rock',
    bpm: 114,
    root: 9, // A
    scale: 'dorian',
    swing: 0.14,
    contexts: ['livre', 'drift'],
    gainTrim: 1.18,
    sections: {
      intro: { bars: 8, layers: [introDrums, slap, rhodes] },
      verso: { bars: 16, layers: [drums, slap, rhodes] },
      refrao: { bars: 16, layers: [drums, slap, rhodes, lead, brass] },
      quebra: { bars: 8, layers: [introDrums, rhodesB] },
      ponte: { bars: 16, layers: [drums, slapB, rhodesB, lead] },
      climax: { bars: 12, layers: [drums, slap, rhodes, lead, brass] },
      outro: { bars: 8, layers: [drums, slap, rhodes] },
    },
    arrangement: [
      { name: 'intro', bars: 8 },
      { name: 'verso', bars: 16 },
      { name: 'refrao', bars: 16 },
      { name: 'quebra', bars: 8 },
      { name: 'ponte', bars: 16 },
      { name: 'climax', bars: 12 },
      { name: 'outro', bars: 8 },
    ],
  });
})();

// 14. Néons da Avenida — Faróis Altos (Synthwave Contido, 118 BPM, Dm, ~2:59)
const neonsDaAvenida = (() => {
  const prog = [0, 5, 2, 6]; // i - VI - III - VII
  const progB = [3, 5, 0, 4];
  const drums = drumLayer({
    kickPunch: ['X-------X-------', 'X-------X-----o-'],
    snareCrack: ['----X-------X---'],
    hatC: ['x-x-x-x-x-x-x-x-'],
    hatO: ['--------------o-'],
  }, {
    fill: {
      kickPunch: 'X-------X---X---',
      snareCrack: '----X-----x-X-XX',
      crash: 'X---------------',
    },
    snareReverb: 0.28,
    gains: { kickPunch: 0.92, snareCrack: 0.86, hatC: 0.4 },
  });
  const introDrums = drumLayer({
    kickPunch: 'X-------X-------',
    hatC: 'x---x---x---x---',
  }, { gains: { kickPunch: 0.82, hatC: 0.36 } });

  const bass = bassLayer('acid303', prog, [
    [0, 0, 2, 0.88], [2, 0, 2, 0.78], [4, 0, 2, 0.84], [6, 0, 2, 0.78],
    [8, 0, 2, 0.88], [10, 0, 2, 0.78], [12, 0, 2, 0.84], [14, 0, 2, 0.78],
  ], { octave: 1, cutoff: 1050, q: 3.5, gain: 0.3 });

  const pad = chordLayer('pad', prog, [[0, 16, 0.62]], { octave: 3, voicing: [0, 2, 4], cutoff: 1600, gain: 0.16 });
  const padB = chordLayer('pad', progB, [[0, 16, 0.65]], { octave: 3, voicing: [0, 2, 4], cutoff: 1750, gain: 0.17 });

  const arp = arpLayer('pluck', prog, [0, 2, 4, 7, 4, 2, 0, 2, 4, 7, 9, 7, 4, 2, 4, 2], {
    octave: 4, minIntensity: 0.15, gain: 0.17,
  });

  const lead = motifLayer('lead', [
    [[0, 7, 6, 0.84], [6, 4, 2, 0.78], [8, 5, 4, 0.82], [12, 4, 4, 0.78]],
    [[0, 2, 6, 0.8], [6, 4, 2, 0.78], [8, 7, 8, 0.86]],
    [[0, 9, 6, 0.86], [6, 7, 2, 0.8], [8, 5, 4, 0.82], [12, 4, 4, 0.78]],
    [[0, 2, 8, 0.82], [8, 0, 8, 0.84]],
  ], { octave: 4, minIntensity: 0.4, gain: 0.19, cutoff: 3400 });

  return defineTrack({
    id: 'neons-da-avenida',
    title: 'Néons da Avenida',
    artist: 'Faróis Altos',
    genre: 'Synthwave',
    bpm: 118,
    root: 2, // D
    scale: 'minor',
    swing: 0,
    contexts: ['livre'],
    gainTrim: 1.08,
    sections: {
      intro: { bars: 8, layers: [introDrums, bass, pad, arp] },
      verso: { bars: 16, layers: [drums, bass, pad, arp] },
      refrao: { bars: 16, layers: [drums, bass, pad, arp, lead] },
      quebra: { bars: 8, layers: [introDrums, padB, arp] },
      ponte: { bars: 16, layers: [drums, bass, padB, lead] },
      climax: { bars: 16, layers: [drums, bass, pad, arp, lead] },
      outro: { bars: 8, layers: [drums, bass, pad, arp] },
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

// 15. Chave na Ignição — Garagem 12 (House Escuro / Groove Frio, 120 BPM, Cm, ~3:04)
const chaveNaIgnicao = (() => {
  const prog = [0, 0, 5, 3]; // i - i - VI - iv
  const progB = [3, 5, 0, 4];
  const drums = drumLayer({
    kickSub: ['X---X---X---X---'],
    clap: ['----x-------x---'],
    hatC: ['--x---x---x---x-'],
    hatO: ['--o-------o-----'],
    shaker: ['x-o-x-o-x-o-x-o-'],
  }, {
    fill: {
      kickSub: 'X---X---X---X---',
      clap: '----x-----x-x-xx',
      shaker: 'x-o-x-o-x-o-x-o-',
    },
    gains: { kickSub: 0.88, clap: 0.65, hatC: 0.4, hatO: 0.36, shaker: 0.32 },
  });
  const introDrums = drumLayer({
    kickSub: 'X---X---X---X---',
    shaker: 'x-o-x-o-x-o-x-o-',
  }, { gains: { kickSub: 0.8, shaker: 0.3 } });

  const sub = bassLayer('sub', prog, [
    [0, 0, 3, 0.86], [6, 0, 3, 0.82], [10, 4, 3, 0.84], [14, 2, 2, 0.78],
  ], { octave: 1, gain: 0.42 });

  const rhodes = chordLayer('rhodes', prog, [[0, 6, 0.68], [10, 6, 0.64]], {
    octave: 3, voicing: [0, 2, 4], gain: 0.21,
  });
  const rhodesB = chordLayer('rhodes', progB, [[0, 10, 0.7]], {
    octave: 3, voicing: [0, 2, 4], gain: 0.22,
  });

  const stab = chordLayer('stab', prog, [[6, 2, 0.72], [14, 2, 0.68]], {
    octave: 3, voicing: [0, 4], minIntensity: 0.2, gain: 0.19,
  });

  const pluck = motifLayer('pluck', [
    [[0, 7, 2, 0.74], [6, 4, 2, 0.72], [10, 5, 2, 0.74], [14, 4, 2, 0.7]],
    [[2, 2, 2, 0.72], [8, 4, 3, 0.76], [12, 7, 3, 0.78]],
  ], { octave: 4, minIntensity: 0.3, gain: 0.18, cutoff: 2600 });

  const pad = chordLayer('pad', prog, [[0, 16, 0.52]], { octave: 3, voicing: [0, 2, 4], cutoff: 1250, gain: 0.14 });

  return defineTrack({
    id: 'chave-na-ignicao',
    title: 'Chave na Ignição',
    artist: 'Garagem 12',
    genre: 'House Escuro',
    bpm: 120,
    root: 0, // C
    scale: 'minor',
    swing: 0.08,
    contexts: ['menu', 'garagem'],
    gainTrim: 1.0,
    sections: {
      intro: { bars: 8, layers: [introDrums, sub, pad] },
      verso: { bars: 16, layers: [drums, sub, rhodes, pad] },
      refrao: { bars: 16, layers: [drums, sub, rhodes, stab, pluck, pad] },
      quebra: { bars: 8, layers: [introDrums, rhodesB, pad] },
      ponte: { bars: 16, layers: [drums, sub, rhodesB, pluck] },
      climax: { bars: 16, layers: [drums, sub, rhodes, stab, pluck, pad] },
      outro: { bars: 12, layers: [drums, sub, rhodes, pad] },
    },
    arrangement: [
      { name: 'intro', bars: 8 },
      { name: 'verso', bars: 16 },
      { name: 'refrao', bars: 16 },
      { name: 'quebra', bars: 8 },
      { name: 'ponte', bars: 16 },
      { name: 'climax', bars: 16 },
      { name: 'outro', bars: 12 },
    ],
  });
})();

// 16. Óleo e Cromo — Lado B Porto (Trip-Hop / Hip-Hop Frio, 92 BPM, Fm, ~3:08)
const oleoECromo = (() => {
  const prog = [0, 0, 5, 4]; // i - i - VI - v
  const progB = [3, 5, 2, 4];
  const drums = drumLayer({
    kickSub: ['X-----x---o-----', 'X-----x--o----o-'],
    snareTight: ['----X-------X---'],
    rim: ['--o-------o---o-'],
    hatC: ['x-o-x-o-x-o-x-o-'],
    scratch: ['------------o---', '----------------'],
  }, {
    fill: {
      kickSub: 'X-----x---x-----',
      snareTight: '----X-----o-X-XX',
      rim: '--o---o---------',
    },
    gains: { kickSub: 0.88, snareTight: 0.8, rim: 0.52, hatC: 0.36, scratch: 0.44 },
  });
  const introDrums = drumLayer({
    kickSub: 'X---------o-----',
    rim: '----o-------o---',
    hatC: 'x---x---x---x---',
  }, { gains: { kickSub: 0.78, rim: 0.52, hatC: 0.32 } });

  const sub = bassLayer('sub', prog, [
    [0, 0, 6, 0.88], [6, 0, 4, 0.82], [10, 4, 4, 0.84], [14, 2, 2, 0.78],
  ], { octave: 1, gain: 0.44 });

  const rhodes = chordLayer('rhodes', prog, [[0, 10, 0.72], [10, 6, 0.64]], {
    octave: 3, voicing: [0, 2, 4], gain: 0.22,
  });
  const rhodesB = chordLayer('rhodes', progB, [[0, 12, 0.74]], {
    octave: 3, voicing: [0, 2, 4], gain: 0.23,
  });

  const vocal = motifLayer('vocalChop', [
    [[0, 4, 4, 0.72, { vowel: 3 }], [10, 7, 3, 0.7, { vowel: 0 }]],
    [[6, 4, 4, 0.7, { vowel: 4 }], [12, 2, 4, 0.68, { vowel: 1 }]],
  ], { octave: 4, minIntensity: 0.25, gain: 0.24 });

  const pluck = motifLayer('pluck', [
    [[0, 7, 3, 0.74], [4, 5, 2, 0.7], [6, 4, 4, 0.76], [12, 2, 4, 0.72]],
    [[0, 4, 3, 0.74], [6, 7, 4, 0.78], [12, 4, 4, 0.74]],
  ], { octave: 4, minIntensity: 0.3, gain: 0.19, cutoff: 2500 });

  const pad = chordLayer('pad', prog, [[0, 16, 0.54]], { octave: 3, voicing: [0, 2, 4], cutoff: 1150, gain: 0.15 });

  return defineTrack({
    id: 'oleo-e-cromo',
    title: 'Óleo e Cromo',
    artist: 'Lado B Porto',
    genre: 'Trip-Hop Garagem',
    bpm: 92,
    root: 5, // F
    scale: 'minor',
    swing: 0.15,
    contexts: ['menu', 'garagem'],
    gainTrim: 1.0,
    sections: {
      intro: { bars: 6, layers: [introDrums, sub, rhodes] },
      verso: { bars: 12, layers: [drums, sub, rhodes, pad] },
      refrao: { bars: 12, layers: [drums, sub, rhodes, vocal, pluck, pad] },
      quebra: { bars: 6, layers: [introDrums, rhodesB, pad] },
      ponte: { bars: 12, layers: [drums, sub, rhodesB, vocal] },
      climax: { bars: 12, layers: [drums, sub, rhodes, vocal, pluck, pad] },
      outro: { bars: 12, layers: [drums, sub, rhodes, pad] },
    },
    arrangement: [
      { name: 'intro', bars: 6 },
      { name: 'verso', bars: 12 },
      { name: 'refrao', bars: 12 },
      { name: 'quebra', bars: 6 },
      { name: 'ponte', bars: 12 },
      { name: 'climax', bars: 12 },
      { name: 'outro', bars: 12 },
    ],
  });
})();

// 17. Memória do Asfalto — Trio Baía (Ambient Cinematográfico / História, 86 BPM, Gm, ~2:36)
const memoriaDoAsfalto = (() => {
  const prog = [0, 5, 3, 4]; // i - VI - iv - v
  const progB = [5, 3, 0, 4];
  const pulseDrums = drumLayer({
    kickSub: ['X-------o-------'],
    rim: ['----o-------o---'],
    shaker: ['x---o---x---o---'],
  }, { gains: { kickSub: 0.8, rim: 0.48, shaker: 0.28 } });
  const lightDrums = drumLayer({
    kickSub: 'X---------------',
    shaker: 'x---o---x---o---',
  }, { gains: { kickSub: 0.72, shaker: 0.25 } });

  const sub = bassLayer('sub', prog, [[0, 0, 12, 0.85], [12, 0, 4, 0.75]], { octave: 1, gain: 0.44 });
  const pad = chordLayer('pad', prog, [[0, 16, 0.72]], { octave: 3, voicing: [0, 2, 4], cutoff: 1400, gain: 0.2 });
  const padB = chordLayer('pad', progB, [[0, 16, 0.75]], { octave: 3, voicing: [0, 2, 4], cutoff: 1600, gain: 0.21 });

  const rhodes = motifLayer('rhodes', [
    [[0, 0, 4, 0.76], [4, 2, 4, 0.74], [8, 4, 6, 0.8]],
    [[0, 5, 4, 0.78], [4, 4, 4, 0.74], [8, 2, 8, 0.78]],
    [[0, 3, 4, 0.76], [4, 5, 4, 0.78], [8, 7, 8, 0.82]],
    [[0, 4, 6, 0.78], [8, 2, 4, 0.74], [12, 0, 4, 0.76]],
  ], { octave: 4, minIntensity: 0, gain: 0.22, reverb: 0.4 });

  const brass = chordLayer('brass', prog, [[0, 12, 0.65]], {
    octave: 3, voicing: [0, 4], minIntensity: 0.35, gain: 0.17,
  });

  return defineTrack({
    id: 'memoria-do-asfalto',
    title: 'Memória do Asfalto',
    artist: 'Trio Baía',
    genre: 'Cinematográfico',
    bpm: 86,
    root: 7, // G
    scale: 'minor',
    swing: 0.04,
    contexts: ['historia'],
    gainTrim: 0.88,
    sections: {
      intro: { bars: 8, layers: [lightDrums, sub, pad] },
      verso: { bars: 12, layers: [pulseDrums, sub, pad, rhodes] },
      refrao: { bars: 12, layers: [pulseDrums, sub, pad, rhodes, brass] },
      quebra: { bars: 8, layers: [lightDrums, padB, rhodes] },
      climax: { bars: 8, layers: [pulseDrums, sub, padB, rhodes, brass] },
      outro: { bars: 8, layers: [lightDrums, sub, pad] },
    },
    arrangement: [
      { name: 'intro', bars: 8 },
      { name: 'verso', bars: 12 },
      { name: 'refrao', bars: 12 },
      { name: 'quebra', bars: 8 },
      { name: 'climax', bars: 8 },
      { name: 'outro', bars: 8 },
    ],
  });
})();

// 18. Bandeirada — Corte de Giro (Vinheta Vitória, 136 BPM, C Mixolídio, ~7.1 s)
const bandeirada = (() => {
  const prog = [0, 5, 6, 0]; // I - VI - bVII - I triunfante
  const drums = drumLayer({
    kickPunch: ['X-----x---X-----', 'X---X-x-X---X---', 'X-----x---X-X---', 'X---------------'],
    snareCrack: ['----X-------X---', '----X-------X---', '----X-----X-XXXX', '----------------'],
    crash: ['X---------------', '----------------', '----------------', 'X---------------'],
    hatC: ['x-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-----', '----------------'],
  }, { gains: { kickPunch: 0.92, snareCrack: 0.88, crash: 0.56 } });

  const bass = bassLayer('sub', prog, [
    [0, 0, 8, 0.9], [8, 0, 8, 0.86],
  ], { octave: 1, gain: 0.42 });

  const brass = motifLayer('brass', [
    [[0, 0, 4, 0.88], [4, 2, 4, 0.86], [8, 4, 8, 0.92]],
    [[0, 5, 4, 0.88], [4, 4, 4, 0.86], [8, 7, 8, 0.92]],
    [[0, 6, 4, 0.9], [4, 7, 4, 0.92], [8, 9, 8, 0.95]],
    [[0, 7, 14, 0.94]],
  ], { octave: 3, gain: 0.24 });

  const lead = motifLayer('lead', [
    [[0, 4, 4, 0.85], [4, 7, 4, 0.88], [8, 9, 8, 0.9]],
    [[0, 7, 4, 0.86], [4, 9, 4, 0.88], [8, 11, 8, 0.92]],
    [[0, 9, 4, 0.9], [4, 11, 4, 0.92], [8, 14, 8, 0.95]],
    [[0, 14, 14, 0.94]],
  ], { octave: 4, gain: 0.2 });

  return defineTrack({
    id: 'bandeirada',
    title: 'Bandeirada',
    artist: 'Corte de Giro',
    genre: 'Vinheta Vitória',
    bpm: 136,
    root: 0, // C
    scale: 'mixolydian',
    swing: 0,
    contexts: ['vitoria'],
    isStinger: true,
    gainTrim: 0.82,
    sections: {
      fanfarra: { bars: 4, layers: [drums, bass, brass, lead] },
    },
    arrangement: [{ name: 'fanfarra', bars: 4 }],
  });
})();

// 19. Motor Fundido — Corte de Giro (Vinheta Derrota, 84 BPM, Dm, ~5.7 s)
const motorFundido = (() => {
  const prog = [0, 5]; // descida sombria
  const drums = drumLayer({
    kickSub: ['X-------x-------', 'X---------------'],
    snareCrack: ['----x-----------', '----------------'],
    crash: ['X---------------', '----------------'],
  }, { gains: { kickSub: 0.88, snareCrack: 0.72, crash: 0.45 } });

  const bass = bassLayer('reese', prog, [[0, 0, 14, 0.88]], { octave: 1, cutoff: 340, gain: 0.34 });
  const pad = chordLayer('pad', prog, [[0, 14, 0.72]], { octave: 3, voicing: [0, 2, 4], cutoff: 1100, gain: 0.2 });
  const brass = motifLayer('brass', [
    [[0, 4, 6, 0.84], [6, 3, 4, 0.8], [10, 2, 6, 0.78]],
    [[0, 0, 14, 0.82]],
  ], { octave: 3, gain: 0.22 });

  return defineTrack({
    id: 'motor-fundido',
    title: 'Motor Fundido',
    artist: 'Corte de Giro',
    genre: 'Vinheta Derrota',
    bpm: 84,
    root: 2, // D
    scale: 'minor',
    swing: 0,
    contexts: ['derrota'],
    isStinger: true,
    gainTrim: 1.0,
    sections: {
      queda: { bars: 2, layers: [drums, bass, pad, brass] },
    },
    arrangement: [{ name: 'queda', bars: 2 }],
  });
})();

export const CRUISE_TRACKS = [
  brisaDoCais,
  neonsDaAvenida,
  chaveNaIgnicao,
  oleoECromo,
  memoriaDoAsfalto,
  bandeirada,
  motorFundido,
];
