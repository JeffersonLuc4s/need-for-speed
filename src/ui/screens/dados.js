// Tudo o que a interface lê da carreira, do perfil e do catálogo passa por aqui: um só lugar para adaptar formatos.
import { ROUTES } from '../../career/routes.js';
import { buildRoute } from '../../world/route.js';
import { buildSpec, perfIndex } from '../../physics/vehicle.js';
import { upgradesFor } from '../../modes/tuning.js';
import { CAR_BY_ID, PLAYER_CARS, UPGRADES, upgradePrice, stockUpgrades } from '../../cars/catalog.js';

export const MODE_NAMES = { circuito: 'Circuito', sprint: 'Sprint', eliminacao: 'Eliminação', duelo: 'Duelo', arrancada: 'Arrancada', drift: 'Drift', radar: 'Radar', contrarrelogio: 'Contra o relógio', pedagio: 'Pedágio', fuga: 'Fuga', livre: 'Rodar livre' };
export const MODE_DESC = {
  circuito: 'Voltas fechadas. Quem cruzar primeiro na última leva.', sprint: 'De um ponto a outro da cidade, sem volta.', eliminacao: 'O último de cada volta sai. Sobra um.',
  duelo: 'Você contra um. Melhor de várias pernas.', arrancada: 'Reta, troca de marcha no ponto e nada de piscar.', drift: 'Pontos de lado. Bater zera a sequência.',
  radar: 'Passe voando pelos radares. Vale a soma das velocidades.', contrarrelogio: 'Só você e o relógio. Cada posto dá mais tempo.', pedagio: 'Cancelas em sequência; chegue antes de o tempo zerar.',
  fuga: 'A polícia já está atrás de você. Cumpra a meta e suma.', livre: 'A cidade inteira, sem cronômetro.',
};
export const ENV_NAMES = { noite: 'Noite', noite_chuva: 'Noite, chuva', entardecer: 'Entardecer', amanhecer: 'Amanhecer', dia: 'Dia', nublado: 'Nublado', chuva: 'Chuva' };
export const STATUS_NAMES = { bloqueado: 'Trancado', novo: 'Novo', disputado: 'Disputado', vencido: 'Vencido' };
export const DRIVE_NAMES = { FWD: 'Dianteira', RWD: 'Traseira', AWD: 'Integral' };

const call = (o, k, ...a) => { const v = o?.[k]; return typeof v === 'function' ? v.apply(o, a) : v; };
const safe = (fn, dflt) => { try { const v = fn(); return v ?? dflt; } catch (e) { console.error(e); return dflt; } };

// ---------- perfil e vagas ----------
/** Campo do jogador: procura na carreira, no perfil e nos dados do perfil. */
export function stat(app, key, dflt = 0) {
  for (const o of [app.career, app.profile, app.profile?.data]) { const v = call(o, key); if (v != null) return v; }
  return dflt;
}
export const cashOf = app => +stat(app, 'cash', 0) || 0;
export const repOf = app => +stat(app, 'rep', 0) || 0;
export function levelOf(app) { const l = call(app.career, 'level'); return l && typeof l === 'object' ? l : l != null ? { level: l, name: '' } : null; }
export const statsOf = app => app.profile?.stats || app.profile?.data?.stats || {};

const LAST = 'cdg.menus.vaga';
const SLOT_KEYS = i => [`cdg.save.${i}`, `cdg.profile.${i}`, `cdg.vaga.${i}`, `corteDeGiro.slot.${i}`];
export const lastSlot = () => { try { const v = localStorage.getItem(LAST); return v == null || v === '' ? null : +v; } catch { return null; } };
export const setLastSlot = i => { try { localStorage.setItem(LAST, i === '' || i == null ? '' : String(i)); } catch { /* sem armazenamento */ } };
export const SLOTS = [0, 1, 2];

function readRawSlot(i) {
  try {
    for (const k of SLOT_KEYS(i)) { const raw = localStorage.getItem(k); if (raw) return { key: k, raw }; }
  } catch { /* sem armazenamento */ }
  return null;
}

/** Resumo de uma vaga, ou null se vazia: { name, chapter, chapterName, progress, playTime, carId, cash, savedAt } */
export function slotInfo(app, i) {
  return safe(() => {
    const P = app?.Profile || app?.profile?.constructor;
    if (P?.peek) { const pk = P.peek(i); if (pk !== undefined) return pk || null; }
    if (typeof app?.slotInfo === 'function') return app.slotInfo(i) || null;
    if (P?.load) {
      const p = P.load(i); if (!p) return null;
      const sm = p.summary?.(); if (sm) return sm;
      const d = p.data || p, car = d.car || d.garage?.find?.(c => c.uid === d.carUid) || d.garage?.[0];
      return { name: d.name || p.name || 'Piloto', chapter: d.chapter ?? 0, chapterName: d.chapterName || '', progress: d.progress ?? 0, playTime: d.stats?.playTime || 0, carId: car?.carId || 'pardal', cash: d.cash ?? 0, savedAt: d.savedAt || d.updated || null };
    }
    const found = readRawSlot(i); if (!found) return null;
    const d = JSON.parse(found.raw), car = d.car || d.garage?.find?.(c => c.uid === d.carUid) || d.garage?.[0];
    return { name: d.name || 'Piloto', chapter: d.chapter ?? 0, chapterName: d.chapterName || '', progress: d.progress ?? 0, playTime: d.stats?.playTime || 0, carId: car?.carId || 'pardal', cash: d.cash ?? 0, savedAt: d.savedAt || null };
  }, null);
}
export function exportSlot(app, i) {
  return safe(() => {
    const P = app?.Profile || app?.profile?.constructor;
    if (typeof app?.exportSlot === 'function') return app.exportSlot(i);
    if (P?.exportText) return P.exportText(i);
    const p = P?.load?.(i); if (p) return p.export?.() ?? p.toText?.() ?? JSON.stringify(p.data || p);
    return readRawSlot(i)?.raw || null;
  }, null);
}
/** → { ok, reason? } */
export function importSlot(app, i, text) {
  return safe(() => {
    if (typeof app?.importSlot === 'function') return app.importSlot(i, text);
    const P = app?.Profile || app?.profile?.constructor;
    const fn = P?.importText || P?.import || P?.fromText;
    if (fn) { const r = fn.call(P, i, text); return r && typeof r === 'object' && 'ok' in r ? r : { ok: !!r, reason: r ? '' : 'O texto não é um jogo salvo válido.' }; }
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.name !== 'string') return { ok: false, reason: 'O texto não é um jogo salvo válido.' };
    localStorage.setItem(SLOT_KEYS(i)[0], JSON.stringify(parsed));
    return { ok: true };
  }, { ok: false, reason: 'O texto não é um jogo salvo válido.' });
}

// ---------- capítulos, eventos e rivais ----------
export const chaptersOf = app => safe(() => app.career?.chapters() || [], []);
export function currentChapter(app) {
  const list = chaptersOf(app), c = call(app.career, 'current');
  if (c != null) return typeof c === 'object' ? c : list.find(ch => ch.n === c) || list[0];
  return list.find(ch => ch.unlocked && !ch.done) || [...list].reverse().find(ch => ch.unlocked) || list[0] || null;
}
export const eventsOf = (app, n) => safe(() => app.career?.eventsOf(n) || [], []);
export const requirementsOf = (app, n) => safe(() => app.career?.requirements(n) || { ok: false, items: [] }, { ok: false, items: [] });
export const milestonesOf = (app, n) => safe(() => app.career?.milestones?.(n) || [], []);
export const progressOf = app => safe(() => +app.career?.progress() || 0, 0);

/** Elenco da história: lê de app.career.cast / app.cast / cena, com reserva limpa. */
export function castOf(app, who, sceneCast) {
  const map = sceneCast || app?.career?.cast || app?.cast || {};
  return map[who] || { name: who || '', role: '', color: '#c4bfb3' };
}

/** Rival por id, completado com o elenco da história: { id, name, nick, role, color, carId, district, bio, quote, rank, chapter, status } */
export function rivalsOf(app) {
  const chs = chaptersOf(app), given = safe(() => call(app.career, 'rivals') || [], []), byId = new Map(given.map(r => [r.id, r]));
  const castMap = app?.career?.cast || app?.cast || {};
  const out = []; let rank = 12;
  for (const ch of chs) {
    const rid = typeof ch.rival === 'object' ? ch.rival?.id : ch.rival; if (!rid || ch.n === 0) continue;
    const g = byId.get(rid) || (typeof ch.rival === 'object' ? ch.rival : {}), cast = castMap[rid] || {};
    const bossDone = ch.done || ((ch.boss || []).length > 0 && (ch.boss || []).every(id => safe(() => app.career.status(id), '') === 'vencido'));
    out.push({ ...cast, ...g, id: rid, name: g.name || cast.name || rid, nick: g.nick || cast.nick || '', role: g.role || cast.role || '', color: g.color || cast.color || '#ff2b2b',
      rank: g.rank ?? rank, chapter: ch.n, district: g.district || ch.district || '', status: bossDone ? 'derrotado' : ch.unlocked ? 'atual' : 'bloqueado' });
    rank--;
  }
  for (const g of given) if (!out.some(r => r.id === g.id)) out.push({ status: 'bloqueado', color: '#ff2b2b', ...castMap[g.id], ...g });
  return out.sort((a, b) => b.rank - a.rank);
}

// ---------- rotas ----------
const routeCache = new Map();
/** Route da prova (com cache), ou null sem mundo. */
export function routeOf(app, ev) {
  const net = app.world?.network; if (!net || !ev) return null;
  const leg = Array.isArray(ev.legs) && ev.legs.length ? ev.legs[0] : ev, key = leg.route, def = typeof key === 'string' ? ROUTES[key] : key;
  if (!def?.waypoints) return null;
  const id = (typeof key === 'string' ? key : JSON.stringify(def.waypoints)) + (leg.reverse ? ':r' : '');
  if (!routeCache.has(id)) routeCache.set(id, safe(() => buildRoute(net, def.waypoints, { closed: !!def.closed, avoid: def.avoid, reverse: !!(leg.reverse ?? def.reverse) }), null));
  return routeCache.get(id);
}
export const routeName = ev => { const k = Array.isArray(ev?.legs) && ev.legs.length ? ev.legs[0].route : ev?.route; return typeof k === 'string' ? ROUTES[k]?.name || '' : k?.name || ''; };

// ---------- carros ----------
const perfCache = new Map();
/** Números do carro: { perf, top km/h, t100 s, grip, brake, spec } */
export function carPerf(carId, upgrades) {
  const u = { ...stockUpgrades(), ...upgrades }, key = carId + JSON.stringify(u);
  let r = perfCache.get(key);
  if (!r) { const sp = buildSpec(carId, u); r = { perf: perfIndex(sp), top: sp.est.vTop * 3.6, t100: sp.est.t100, grip: sp.grip * (sp.temper?.front || 1), brake: sp.brake, spec: sp }; perfCache.set(key, r); if (perfCache.size > 400) perfCache.delete(perfCache.keys().next().value); }
  return r;
}
export const oppPerf = o => carPerf(CAR_BY_ID[o.carId] ? o.carId : 'pardal', upgradesFor(o.upg || 0)).perf;
/** Linhas normalizadas para barras(): a = atual, b = prévia. */
export function perfBars(a, b = a) {
  const n = { top: v => (v - 140) / 230, acc: v => (10.5 - v) / 8.2, grip: v => (v - .85) / .65, brake: v => (v - 8.5) / 6.5 };
  return [
    { label: 'Velocidade final', a: n.top(a.top), b: n.top(b.top), text: Math.round(b.top) + ' km/h' },
    { label: 'Aceleração', a: n.acc(a.t100), b: n.acc(b.t100), text: '0–100 em ' + b.t100.toFixed(1).replace('.', ',') + ' s' },
    { label: 'Curva', a: n.grip(a.grip), b: n.grip(b.grip), text: b.grip.toFixed(2).replace('.', ',') + ' g' },
    { label: 'Frenagem', a: n.brake(a.brake), b: n.brake(b.brake), text: b.brake.toFixed(1).replace('.', ',') + ' m/s²' },
  ];
}
export const carName = id => CAR_BY_ID[id]?.fullName || id || '—';
export const carOf = app => app.career?.car || null;
export const garageOf = app => safe(() => call(app.career, 'garage') || [], []);
export const TIER_NAMES = ['', 'Faixa 1 · Popular', 'Faixa 2 · Esportivo', 'Faixa 3 · Lenda de rua', 'Faixa 4 · Importado', 'Faixa 5 · Exótico'];
/** Ofertas da concessionária normalizadas: [{ carId, price, locked, reason, owned }] */
export function carOffers(app) {
  const given = safe(() => call(app.career, 'carOffers') || null, null), owned = new Set(garageOf(app).map(c => c.carId));
  const src = given || PLAYER_CARS.filter(c => !c.special).map(c => ({ carId: c.id }));
  return src.map(o => { const id = o.carId || o.id, c = CAR_BY_ID[id]; return { ...o, carId: id, price: o.price ?? c?.price ?? 0, locked: o.locked ?? (o.ok === false), reason: o.reason || '', owned: o.owned ?? owned.has(id), tier: c?.tier || 1 }; }).filter(o => CAR_BY_ID[o.carId]);
}
/** Itens de preparação: [{ id, name, desc, level, levels:[{ n, price, locked, reason }] }] */
export function upgradeOffers(app) {
  const car = carOf(app); if (!car) return [];
  const given = safe(() => call(app.career, 'upgradeOffers') || [], []), cat = CAR_BY_ID[car.carId];
  return UPGRADES.map(u => {
    const lvl = car.upgrades?.[u.id] || 0, g = given.filter(o => (o.id || o.upId) === u.id);
    const levels = [1, 2, 3, 4].map(n => { const o = g.find(x => (x.level ?? x.n) === n) || (g.length === 1 && !('level' in g[0]) ? g[0] : {}); return { n, price: o.price ?? upgradePrice(cat, u.id, n), locked: !!(o.locked ?? o.ok === false), reason: o.reason || '' }; });
    return { ...u, level: lvl, levels };
  });
}
