// Provas, capítulos e marcos prontos para uso: junta os dados de book.js com o nível de cada capítulo (rivais, metas de referência, prêmios).
// Formato final em docs/ARQUITETURA.md (seção 11) e docs/notas/modos.md (goal e legs).
import { RNG } from '../core/rng.js';
import { BOOK, MARKS } from './book.js';
import { RIVALS } from './rivals.js';

/** [perf original, perf com tudo no nível 4] de cada carro: escolhe a preparação que põe o rival no nível do capítulo. */
const PERF = { pardal: [238, 409], caicara: [238, 414], civitas: [308, 490], imperador: [312, 493], corisco: [365, 556], kaze: [351, 548], kaminari: [411, 633], bandeirante: [405, 607], ryu: [423, 634], adler: [486, 707], kitsune: [528, 776], falke: [523, 763], fulmine: [613, 876], aurelia: [626, 874], arauto: [707, 978] };

/** Nível de cada capítulo: perf médio dos rivais, perícia, agressividade, carros que aparecem, carro de referência das metas, prêmio-base e reputação. */
const TIER = [
  { perf: 224, skill: .3, aggr: .15, cars: ['pardal'], ref: ['pardal', 0], cash: 700, rep: 24 },
  { perf: 268, skill: .56, aggr: .3, cars: ['pardal', 'caicara'], ref: ['pardal', 1], cash: 1600, rep: 40 },
  { perf: 322, skill: .6, aggr: .35, cars: ['pardal', 'caicara', 'civitas'], ref: ['civitas', .5], cash: 2300, rep: 55 },
  { perf: 360, skill: .63, aggr: .38, cars: ['civitas', 'caicara', 'imperador'], ref: ['civitas', 1.5], cash: 3200, rep: 70 },
  { perf: 400, skill: .66, aggr: .42, cars: ['civitas', 'imperador', 'corisco', 'kaze'], ref: ['kaze', 1], cash: 4000, rep: 85 },
  { perf: 462, skill: .68, aggr: .45, cars: ['corisco', 'kaze', 'imperador'], ref: ['kaze', 2], cash: 5400, rep: 100 },
  { perf: 508, skill: .7, aggr: .48, cars: ['kaze', 'corisco', 'bandeirante', 'ryu', 'kaminari'], ref: ['ryu', 1.5], cash: 7200, rep: 115 },
  { perf: 556, skill: .72, aggr: .5, cars: ['kaminari', 'bandeirante', 'ryu', 'corisco'], ref: ['ryu', 2], cash: 10000, rep: 130 },
  { perf: 600, skill: .74, aggr: .53, cars: ['ryu', 'bandeirante', 'kaminari', 'adler'], ref: ['adler', 2], cash: 14000, rep: 145 },
  { perf: 648, skill: .76, aggr: .55, cars: ['adler', 'kitsune', 'ryu', 'falke'], ref: ['kitsune', 2], cash: 19000, rep: 160 },
  { perf: 700, skill: .78, aggr: .58, cars: ['kitsune', 'falke', 'adler'], ref: ['falke', 2.5], cash: 25000, rep: 175 },
  { perf: 748, skill: .8, aggr: .6, cars: ['falke', 'kitsune', 'fulmine', 'aurelia'], ref: ['aurelia', 1.5], cash: 32000, rep: 190 },
  { perf: 790, skill: .82, aggr: .62, cars: ['fulmine', 'aurelia', 'arauto'], ref: ['aurelia', 2.5], cash: 40000, rep: 210 },
];
const MODE_PAY = { circuito: 1, sprint: 1, eliminacao: 1.1, duelo: 1.1, arrancada: .8, drift: .85, radar: .85, contrarrelogio: .85, pedagio: .9, fuga: 1.2 };
const BOSS_PAY = 3;
/** Provas que é preciso vencer em cada capítulo para desafiar o chefe (~70% de 11). */
const NEED = 8;
/** Nenhuma fuga passa disso (s). */
const CHASE_LIMIT = 390;
const REF_MODES = new Set(['drift', 'radar', 'contrarrelogio', 'pedagio']);

/** Gente da rua: os nomes se repetem pela campanha, sempre escolhidos pela prova. */
const CREW = ['Bagaço', 'Tia Rute', 'Parafuso', 'Nanico', 'Goiaba', 'Siri', 'Marreta', 'Lu Sem Freio', 'Vovô Zico', 'Catraca', 'Zoião', 'Jiló', 'Dona Cida', 'Bituca', 'Fumaça', 'Cabeção', 'Rê Turbina', 'Pinguela', 'Mosca', 'Tampinha', 'Galego', 'Nena', 'Carbono', 'Xaxim', 'Biela', 'Quiabo', 'Sombra', 'Magrela', 'Torresmo', 'Índigo', 'Cacá', 'Estopa', 'Buzina', 'Farofa', 'Neblina', 'Rolha'];
/** Duelos contra alguém citado na chamada da prova. */
const DUEL_NAME = { 'c01-e09': 'Bagaço', 'c03-e11': 'Parafuso', 'c04-e10': 'Vovô Zico', 'c05-e09': 'Rê Turbina', 'c07-e08': 'Dona Cida', 'c08-e11': 'Marreta', 'c09-e07': 'Índigo', 'c10-e10': 'Carbono', 'c11-e09': 'Sombra', 'c12-e10': 'Neblina' };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), pad = n => String(n).padStart(2, '0'), round50 = v => Math.round(v / 50) * 50;
const upgFor = (carId, perf) => { const [a, b] = PERF[carId]; return clamp(Math.round((perf - a) / (b - a) * 16) / 4, 0, 4); };
const RIVAL = Object.fromEntries(RIVALS.map(r => [r.id, r]));

function grid(n, id, count) {
  const t = TIER[n], rng = new RNG(id), names = rng.shuffle([...CREW]);
  return Array.from({ length: count }, (_, i) => { // o primeiro é o mais forte; a fila cai dali para trás
    const k = count > 1 ? i / (count - 1) : .25, carId = rng.pick(t.cars);
    return { name: (!i && DUEL_NAME[id]) || names[i], carId, skill: +(t.skill + .05 - k * .14).toFixed(3), upg: upgFor(carId, t.perf + 14 - k * 46), aggression: +clamp(t.aggr + rng.range(-.12, .12), 0, 1).toFixed(2) };
  });
}
function build(c, [name, mode, route, env, brief, o], i) {
  const id = `c${pad(c.n)}-e${pad(i + 1)}`, t = TIER[c.n], pay = MODE_PAY[mode], goal = {};
  if (mode === 'circuito' || mode === 'sprint') goal.pos = 1; if (REF_MODES.has(mode)) goal.ref = { carId: t.ref[0], upg: t.ref[1] };
  return {
    id, chapter: c.n, name, mode, route, reverse: !!o.rev, laps: o.laps || 1, env, opponents: grid(c.n, id, o.n || 0), traffic: o.tr || 0, police: o.pol || 0, goal: Object.assign(goal, mode === 'fuga' ? { limit: CHASE_LIMIT } : null, o.goal),
    rewards: { cash: round50(t.cash * pay), rep: Math.round(t.rep * pay) }, required: c.n === 0, ...(c.n === 0 ? { tutorial: true } : null), brief,
  };
}
function buildBoss(c) {
  const r = RIVAL[c.boss], t = TIER[c.n], f = c.legs[0];
  return {
    id: `c${pad(c.n)}-chefe`, chapter: c.n, name: c.bossName, mode: 'duelo', route: f.route, reverse: !!f.rev, laps: f.laps || 1, env: f.env, boss: r.id,
    legs: c.legs.map(l => ({ route: l.route, reverse: !!l.rev, laps: l.laps || 1, mode: l.mode || (l.laps ? 'circuito' : 'sprint'), env: l.env })),
    opponents: [{ name: r.nick, rival: r.id, carId: r.carId, skill: r.skill, upg: r.upg, aggression: r.aggression, custom: r.custom }],
    traffic: 0, police: 0, goal: {}, rewards: { cash: t.cash * BOSS_PAY, rep: t.rep * BOSS_PAY }, required: true, brief: c.bossBrief,
  };
}

const built = BOOK.map(c => ({ c, events: c.rows.map((r, i) => build(c, r, i)), boss: c.boss ? buildBoss(c) : null }));
export const EVENTS = built.flatMap(b => b.boss ? [...b.events, b.boss] : b.events);

let repSum = 0;
/** `need`: vitórias para o chefe; `rep`: reputação exigida (sempre alcançável só com as vitórias obrigatórias). */
export const CHAPTERS = built.map(({ c, events, boss }) => {
  const t = TIER[c.n], need = boss ? NEED : events.length, least = events.map(e => e.rewards.rep).sort((a, b) => a - b).slice(0, need).reduce((a, b) => a + b, 0);
  const rep = boss ? Math.floor((repSum + least) / 10) * 10 : 0; repSum += least + (boss ? boss.rewards.rep : 0);
  return { id: `c${pad(c.n)}`, n: c.n, name: c.name, subtitle: c.subtitle, district: c.district, rival: c.boss || null, events: events.map(e => e.id), boss: boss?.id || null, need, rep, cash: t.cash, perf: t.perf };
});

export const MILESTONES = Object.entries(MARKS).flatMap(([n, list]) => list.map(([type, target, label, heat], i) => ({
  id: `c${pad(n)}-m${i + 1}`, chapter: +n, type, target, label, ...(heat ? { heat } : null), optional: i > 0, reward: { cash: round50(TIER[n].cash * .6), rep: Math.round(TIER[n].rep * .6) },
})));

// ---------- Nova Ronda ----------
const BASE = EVENTS.map(e => ({ skills: e.opponents.map(o => o.skill), upgs: e.opponents.map(o => o.upg), cash: e.rewards.cash, ref: e.goal.ref?.upg }));
/** Ajusta as provas à ronda atual (0 = primeira campanha): rivais mais bem preparados e mais afiados, prêmio 25% maior por ronda. */
export function setRonda(n = 0) {
  EVENTS.forEach((e, i) => {
    const b = BASE[i]; e.opponents.forEach((o, k) => { o.skill = Math.min(.99, b.skills[k] + .05 * n); o.upg = Math.min(4, b.upgs[k] + .75 * n); });
    e.rewards.cash = round50(b.cash * (1 + .25 * n)); if (e.goal.ref) e.goal.ref.upg = Math.min(4, b.ref + .75 * n);
  });
}
