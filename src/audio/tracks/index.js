// Biblioteca completa da trilha sonora de CORTE DE GIRO.
import { RACE_TRACKS } from './race.js';
import { ACTION_TRACKS } from './action.js';
import { CRUISE_TRACKS } from './cruise.js';

export const TRACK_DEFS = [
  ...RACE_TRACKS,
  ...ACTION_TRACKS,
  ...CRUISE_TRACKS,
];

export const TRACK_MAP = new Map(TRACK_DEFS.map((t) => [t.id, t]));

// Metadados públicos para a tela de opções e biblioteca musical
export const TRACKS = TRACK_DEFS.map((t) => ({
  id: t.id,
  title: t.title,
  artist: t.artist,
  genre: t.genre,
  bpm: t.bpm,
  key: t.key,
  duration: t.duration,
  contexts: t.contexts.slice(),
  isStinger: t.isStinger,
}));
