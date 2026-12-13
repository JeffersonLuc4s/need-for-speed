// Jogo salvo: 3 vagas, versão com migração, gravação segura e configurações. Funciona sem localStorage (fica só na memória).
import { defaultCustom, stockUpgrades, CAR_BY_ID } from '../cars/catalog.js';

export const SAVE_VERSION = 1;
export const SLOTS = 3;
const KEY = slot => `cdg.save.${slot}`, SETTINGS_KEY = 'cdg.settings';

// ---------- armazenamento ----------
const memory = new Map();
let usable = null;
function storage() {
  if (usable === null) {
    try { const s = globalThis.window?.localStorage; if (s) { s.setItem('cdg.teste', '1'); s.removeItem('cdg.teste'); usable = s; } else usable = false; } catch { usable = false; }
  }
  return usable || null;
}
const read = k => { try { return storage()?.getItem(k) ?? memory.get(k) ?? null; } catch { return memory.get(k) ?? null; } };
/** Grava e confere. Cota estourada ou navegador bloqueado: guarda na memória e devolve false. */
const write = (k, v) => { memory.set(k, v); try { const s = storage(); if (!s) return false; s.setItem(k, v); return s.getItem(k) === v; } catch { return false; } };
const erase = k => { memory.delete(k); try { storage()?.removeItem(k); } catch { /* sem armazenamento */ } };

// ---------- dados ----------
const newStats = () => ({
  playTime: 0, races: 0, wins: 0, podiums: 0, distance: 0, topSpeed: 0, bestDrift: 0, driftPoints: 0, overtakes: 0, crashes: 0, jumps: 0, bestJump: 0, nitroTime: 0,
  pursuits: 0, escapes: 0, busted: 0, bounty: 0, bountyTotal: 0, disabled: 0, roadblocks: 0, cashEarned: 0, cashSpent: 0, carsBought: 0, partsBought: 0, freeRides: 0,
});
export const newCar = (uid, carId, custom) => ({ uid, carId, upgrades: stockUpgrades(), custom: { ...defaultCustom(carId), ...custom }, parts: [], km: 0, spent: 0 });
const newData = name => ({
  v: SAVE_VERSION, name: String(name || 'Piloto').trim().slice(0, 16) || 'Piloto', cash: 1500, rep: 0, chapter: 0, chapterName: 'Prólogo', progress: 0,
  garage: [newCar(1, 'pardal')], carUid: 1, nextUid: 2, events: {}, milestones: {}, bosses: {}, scenes: {}, queue: [], firsts: {}, emblems: [], radars: {}, drifts: {}, ronda: 0, stats: newStats(), savedAt: 0,
});
/** Passos de migração: MIGRATE[n] leva da versão n para a n+1. */
const MIGRATE = { 0: d => { d.events ||= {}; d.v = 1; } };

const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v, d, min = 0) => Number.isFinite(v) ? Math.max(min, v) : d;
/** Conserta o que der: campo ausente ou de tipo errado volta ao padrão. → dados válidos ou null */
function sanitize(raw) {
  if (!isObj(raw) || typeof raw.name !== 'string') return null;
  let v = Number.isInteger(raw.v) ? raw.v : 0; if (v > SAVE_VERSION) return null;
  while (v < SAVE_VERSION) { MIGRATE[v]?.(raw); v++; }
  const d = newData(raw.name);
  for (const k of ['events', 'milestones', 'bosses', 'scenes', 'firsts', 'radars', 'drifts']) if (isObj(raw[k])) d[k] = raw[k];
  for (const k of ['queue', 'emblems']) if (Array.isArray(raw[k])) d[k] = raw[k].filter(x => typeof x === 'string');
  for (const k of ['cash', 'rep', 'chapter', 'progress', 'ronda', 'savedAt']) d[k] = num(raw[k], d[k]);
  if (typeof raw.chapterName === 'string') d.chapterName = raw.chapterName;
  for (const k in raw.stats) if (Number.isFinite(raw.stats[k])) d.stats[k] = raw.stats[k];
  const cars = (Array.isArray(raw.garage) ? raw.garage : []).filter(c => isObj(c) && CAR_BY_ID[c.carId]?.role === 'player' && Number.isInteger(c.uid));
  if (cars.length) d.garage = cars.map(c => {
    const n = newCar(c.uid, c.carId, isObj(c.custom) ? c.custom : null), dc = defaultCustom(c.carId); n.custom.paint = { ...dc.paint, ...n.custom.paint }; n.custom.vinyl = { ...dc.vinyl, ...n.custom.vinyl };
    for (const k in n.upgrades) n.upgrades[k] = Math.min(4, Math.round(num(c.upgrades?.[k], 0)));
    n.parts = Array.isArray(c.parts) ? c.parts.filter(p => typeof p === 'string') : []; n.km = num(c.km, 0); n.spent = num(c.spent, 0); return n;
  });
  d.carUid = d.garage.some(c => c.uid === raw.carUid) ? raw.carUid : d.garage[0].uid; d.nextUid = Math.max(num(raw.nextUid, 2), ...d.garage.map(c => c.uid + 1));
  return d;
}
const parse = text => { if (!text) return null; try { return sanitize(JSON.parse(text)); } catch { return null; } };

export class Profile {
  constructor(slot, data) { this.slot = slot; this.data = data; }
  get name() { return this.data.name; }
  get stats() { return this.data.stats; }

  static create(slot, name) { const p = new Profile(slot, newData(name)); p.save(); return p; }
  /** Lê a vaga; se a gravação principal estiver corrompida, usa a temporária ou a cópia anterior. → Profile | null */
  static load(slot) {
    const k = KEY(slot);
    for (const key of [k, k + '.tmp', k + '.bak']) { const d = parse(read(key)); if (d) { const p = new Profile(slot, d); p.recovered = key !== k; if (p.recovered) p.save(); return p; } }
    return null;
  }
  static delete(slot) { for (const s of ['', '.tmp', '.bak']) erase(KEY(slot) + s); }
  static peek(slot) { const k = KEY(slot); for (const key of [k, k + '.tmp', k + '.bak']) { const d = parse(read(key)); if (d) return new Profile(slot, d).summary(); } return null; }
  static exportText(slot) { return Profile.load(slot)?.toText() ?? null; }
  /** → { ok, reason? } */
  static importText(slot, text) {
    const d = parse(String(text || '').trim()); if (!d) return { ok: false, reason: 'O texto não é um jogo salvo válido.' };
    new Profile(slot, d).save(); return { ok: true };
  }

  /** Grava em chave temporária, confere, guarda a anterior como cópia e só então troca. → true se ficou em disco */
  save() {
    this.data.savedAt = Date.now(); const k = KEY(this.slot), text = JSON.stringify(this.data), ok = write(k + '.tmp', text); if (!ok && storage()) return false;
    const old = read(k); if (old && old !== text && parse(old)) write(k + '.bak', old);
    const done = write(k, text); if (done || !storage()) erase(k + '.tmp'); return done;
  }
  toText() { return JSON.stringify(this.data); }
  summary() {
    const d = this.data, car = d.garage.find(c => c.uid === d.carUid) || d.garage[0];
    return { name: d.name, chapter: d.chapter, chapterName: d.chapterName, progress: d.progress, playTime: d.stats.playTime, carId: car.carId, cash: d.cash, rep: d.rep, ronda: d.ronda, savedAt: d.savedAt };
  }
}

// ---------- configurações ----------
export const DEFAULT_SETTINGS = {
  quality: 'alta', scale: 1, retro: false, motionBlur: true, fov: 70, shake: 1, units: 'kmh', volMaster: .9, volMusic: .7, volSfx: .9, volEngine: .9,
  difficulty: 'normal', autoGear: true, steerAssist: .3, abs: true, tc: true, vibration: true, hudScale: 1, minimapRotate: true, camera: 'perto', language: 'pt-BR',
};
const fits = (v, d) => typeof d === 'string' ? typeof v === 'string' : typeof v === 'boolean' || Number.isFinite(v); // liga/desliga e intensidade se misturam (ex.: steerAssist)
export function loadSettings() {
  const s = { ...DEFAULT_SETTINGS }; let raw = null; try { raw = JSON.parse(read(SETTINGS_KEY)); } catch { /* texto corrompido: fica o padrão */ }
  if (isObj(raw)) for (const k in raw) if (!(k in s) || fits(raw[k], s[k])) s[k] = raw[k];
  return s;
}
export const saveSettings = s => write(SETTINGS_KEY, JSON.stringify(s));
