// Regras da campanha: capítulos, prêmios, garagem, marcos de perseguição, história e extras. Todo o estado vive em `profile.data`.
import { CAR_BY_ID, PLAYER_CARS, UPGRADES, upgradePrice } from '../cars/catalog.js';
import { PART_OPTIONS } from '../cars/parts.js';
import { buildSpec, perfIndex } from '../physics/vehicle.js';
import { CHAPTERS, EVENTS, MILESTONES, setRonda } from './events.js';
import { RIVALS } from './rivals.js';
import { CAST, SCENES, SCENES_BY_TRIGGER } from './story.js';
import { EMBLEMS, RADARS, DRIFT_ZONES } from './extras.js';
import { newCar } from './profile.js';

const EVENT = new Map(EVENTS.map(e => [e.id, e])), MILESTONE = new Map(MILESTONES.map(m => [m.id, m])), RIVAL = new Map(RIVALS.map(r => [r.id, r]));
/** Capítulo em que cada carro chega às lojas. */
const CAR_CHAPTER = { pardal: 0, caicara: 0, civitas: 1, imperador: 2, corisco: 3, kaze: 3, kaminari: 5, bandeirante: 5, ryu: 5, adler: 7, kitsune: 7, falke: 8, fulmine: 10, aurelia: 10, arauto: 11 };
/** Capítulo em que cada nível de preparação é liberado. */
const UPGRADE_CHAPTER = [0, 0, 2, 4, 8];
const LEVELS = [[0, 'Pedestre'], [120, 'Carona'], [350, 'Motorista de domingo'], [750, 'Pé pesado'], [1300, 'Figura conhecida'], [2100, 'Nome de rua'], [3200, 'Dor de cabeça'], [4700, 'Procurado'], [6500, 'Lenda de posto'], [8800, 'Assombração'], [11500, 'Corte de giro']];
const RESALE = .6, RESALE_PARTS = .45, MAX_CARS = 12, OPEN_AHEAD = 4;
const PAINT_PRICE = 250, TINT_PRICE = 150, PLATE_PRICE = 200;
const CUSTOM_SLOTS = ['rims', 'rimSize', 'bumperF', 'bumperR', 'skirts', 'spoiler', 'hood', 'roof', 'exhaust', 'mirrors', 'rideHeight', 'neon'];
const brl = v => 'R$ ' + String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '.');
const no = reason => ({ ok: false, reason });
const round50 = v => Math.round(v / 50) * 50;

export class Career {
  constructor(profile) {
    this.profile = profile; this.cast = CAST; this.rivals = RIVALS; this._air = 0; this._zone = null; this._zoneScore = 0;
    setRonda(this.d.ronda); this._sync();
  }
  get d() { return this.profile.data; }
  get cash() { return this.d.cash; }
  get rep() { return this.d.rep; }
  get ronda() { return this.d.ronda; }
  /** Capítulo atual (número). */
  get current() { return this.d.chapter; }
  get level() { const r = this.d.rep; let i = LEVELS.length - 1; while (i > 0 && r < LEVELS[i][0]) i--; return { level: i + 1, name: LEVELS[i][1], next: LEVELS[i + 1]?.[0] ?? null, from: LEVELS[i][0] }; }

  // ---------- capítulos e provas ----------
  _won(id) { return (this.d.events[id]?.wins || 0) > 0; }
  _wins(n) { let w = 0; for (const id of CHAPTERS[n].events) if (this._won(id)) w++; return w; }
  _done(n) { const c = CHAPTERS[n]; return c.boss ? this._won(c.boss) : this._wins(n) === c.events.length; }
  isUnlocked(n) { return n <= this.d.chapter; }
  /** A campanha terminou? (o Fantasma caiu nesta ronda) */
  get finished() { return this._done(CHAPTERS.length - 1); }
  chapters() {
    return CHAPTERS.map(c => {
      const wins = this._wins(c.n), done = this._done(c.n), total = c.events.length;
      return { id: c.id, n: c.n, name: c.name, subtitle: c.subtitle, district: c.district, rival: c.rival, events: c.events, boss: c.boss ? [c.boss] : [], unlocked: this.isUnlocked(c.n), done, wins, total, progress: (wins + (c.boss && done ? 1 : 0)) / (total + (c.boss ? 1 : 0)) };
    });
  }
  status(id) {
    const e = EVENT.get(id); if (!e) return 'bloqueado';
    if (this._won(id)) return 'vencido';
    if (!this.isUnlocked(e.chapter)) return 'bloqueado';
    if (e.boss) { if (!this.canChallengeBoss(e.chapter)) return 'bloqueado'; } else {
      const i = CHAPTERS[e.chapter].events.indexOf(id), w = this._wins(e.chapter);
      if (i >= w + (e.chapter ? OPEN_AHEAD : 1)) return 'bloqueado';
    }
    return this.d.events[id]?.tries ? 'disputado' : 'novo';
  }
  eventsOf(n) {
    const c = CHAPTERS[n]; if (!c) return [];
    return [...c.events, ...(c.boss ? [c.boss] : [])].map(id => { const s = this.d.events[id] || {}; return { ...EVENT.get(id), status: this.status(id), best: s.best ?? null, medal: s.medal || 0, wins: s.wins || 0, tries: s.tries || 0 }; });
  }
  /** O que falta para desafiar o chefe do capítulo. */
  requirements(n) {
    const c = CHAPTERS[n]; if (!c || !c.boss) { const v = c ? this._wins(n) : 0, t = c ? c.events.length : 0; return { ok: v >= t, items: [{ id: 'vitorias', label: 'Provas do prólogo', value: v, target: t, ok: v >= t }] }; }
    const wins = this._wins(n), items = [
      { id: 'vitorias', label: 'Vitórias no capítulo', value: Math.min(wins, c.need), target: c.need, ok: wins >= c.need },
      { id: 'reputacao', label: 'Reputação', value: Math.min(this.d.rep, c.rep), target: c.rep, ok: this.d.rep >= c.rep },
      ...this.milestones(n).filter(m => !m.optional).map(m => ({ id: m.id, label: m.label, value: m.value, target: m.target, ok: m.done })),
    ];
    return { ok: items.every(i => i.ok), items };
  }
  canChallengeBoss(n) { return this.isUnlocked(n) && !!CHAPTERS[n]?.boss && this.requirements(n).ok; }
  milestones(n) { return MILESTONES.filter(m => m.chapter === n).map(m => { const v = this.d.milestones[m.id] || 0; return { ...m, value: Math.min(v, m.target), done: v >= m.target }; }); }
  /** Avanço da campanha principal + extras, 0..1 (1 = 100%). */
  progress() {
    const d = this.d, part = (n, t) => t ? Math.min(1, n / t) : 1; let wins = 0, gold = 0, mil = 0;
    for (const e of EVENTS) if (this._won(e.id)) { wins++; if (d.events[e.id].medal >= 3) gold++; }
    for (const m of MILESTONES) if ((d.milestones[m.id] || 0) >= m.target) mil++;
    const main = .7 * part(wins, EVENTS.length) + .1 * part(mil, MILESTONES.length), ex = .08 * part(gold, EVENTS.length) + .06 * part(d.emblems.length, EMBLEMS.length);
    return Math.min(1, main + ex + .04 * part(RADARS.filter(r => d.radars[r.id] >= r.target).length, RADARS.length) + .02 * part(DRIFT_ZONES.filter(z => d.drifts[z.id] >= z.target).length, DRIFT_ZONES.length));
  }
  _sync() { const d = this.d; d.chapter = Math.min(d.chapter, CHAPTERS.length - 1); d.chapterName = CHAPTERS[d.chapter].name; d.progress = this.progress(); }

  // ---------- dinheiro e reputação ----------
  _earn(v) { v = Math.round(v); this.d.cash += v; this.d.stats.cashEarned += v; return v; }
  _spend(v) { v = Math.round(v); this.d.cash -= v; this.d.stats.cashSpent += v; }
  _gain() { return { cash: 0, rep: 0, unlocked: [], story: [], levelUp: null, medal: 0, firstWin: false, record: false, fine: 0, milestones: [], prize: null }; }
  _pay(g, cash, rep) { const l = this.level.level; g.cash += this._earn(cash); rep = Math.round(rep); this.d.rep += rep; g.rep += rep; const n = this.level; if (n.level > l) g.levelUp = { level: n.level, name: n.name }; }
  _fine(g) { const base = CHAPTERS[this.d.chapter].cash, v = round50(Math.min(this.d.cash * .08, base * .3)); if (v > 0) { this._spend(v); g.fine += v; } }

  /** Resultado de uma prova → recompensas, desbloqueios e cenas (formato em docs/notas/carreira.md). */
  complete(result) {
    const g = this._gain(), e = EVENT.get(result?.eventId); if (!e) return g;
    const d = this.d, st = d.stats, s = d.events[e.id] ||= { wins: 0, tries: 0, medal: 0, best: null }, n = e.chapter, openBefore = this._openIds(n), bossBefore = this.canChallengeBoss(n);
    s.tries++; st.races++; const medal = result.win ? Math.max(1, result.medal || (result.pos === 1 ? 3 : 1)) : 0; g.medal = medal;
    if (result.topSpeed > st.topSpeed) st.topSpeed = result.topSpeed;
    if (result.pos <= 3 && result.total > 1 && !result.dnf) st.podiums++;
    if (e.mode === 'drift' && result.score > 0) { st.driftPoints += Math.round(result.score); st.bestDrift = Math.max(st.bestDrift, Math.round(result.score)); }
    if (result.distance && !this._ticked) st.distance += result.distance;
    const key = e.mode === 'drift' || e.mode === 'radar' ? 'score' : e.mode === 'fuga' || e.mode === 'pedagio' ? null : 'time', value = e.mode === 'drift' ? result.score : e.mode === 'radar' ? result.radarSum : result.time;
    if (key && value > 0 && !result.dnf && (!s.best || (key === 'time' ? value < s.best.time : value > s.best.score))) { g.record = !!s.best; s.best = { [key]: key === 'time' ? value : Math.round(value) }; }
    if (result.win) {
      st.wins++; g.firstWin = s.wins === 0; s.wins++;
      const k = g.firstWin ? 1 + (medal - 1) * .08 : (s.wins === 2 ? .4 : .25) + Math.max(0, medal - s.medal) * .08;
      this._pay(g, round50(e.rewards.cash * k), e.rewards.rep * (g.firstWin ? 1 : .2)); s.medal = Math.max(s.medal, medal);
    } else {
      const k = !result.dnf && result.total > 1 ? { 2: .2, 3: .1 }[result.pos] || .03 : .03;
      this._pay(g, round50(e.rewards.cash * k), e.rewards.rep * .08); if (e.boss) this._story(g, 'perdeu:' + n);
    }
    if (result.pursuit) this._pursuitStats(g, result.pursuit, result.win ? 'escapou' : 'pego', e.mode === 'fuga' && !result.win);
    if (e.mode !== 'fuga' || result.win) this._first(g, 'modo:' + e.mode);
    if (g.firstWin) this._story(g, 'evento:' + e.id);
    this._advance(g, n, openBefore, bossBefore, g.firstWin && e.boss ? e : null);
    this._sync(); return g;
  }
  _openIds(n) { return new Set([...CHAPTERS[n].events].filter(id => this.status(id) !== 'bloqueado')); }
  _advance(g, n, openBefore, bossBefore, boss) {
    const d = this.d, c = CHAPTERS[n];
    for (const id of this._openIds(n)) if (!openBefore.has(id)) g.unlocked.push({ kind: 'evento', id, label: 'Prova: ' + EVENT.get(id).name });
    if (g.firstWin && this._wins(n) === Math.ceil(c.need / 2)) this._story(g, 'meio:' + n);
    if (!bossBefore && this.canChallengeBoss(n) && !this._done(n)) { g.unlocked.push({ kind: 'chefe', id: c.boss, label: `Desafio: ${RIVAL.get(c.rival).nick}` }); this._story(g, 'chefe:' + n); }
    if (boss) {
      d.bosses[boss.boss] = d.bosses[boss.boss] || 'vencido'; this._story(g, 'venceu:' + n);
      if (n === CHAPTERS.length - 1) { if (!d.garage.some(x => x.carId === 'fantasma')) { this._addCar('fantasma', RIVAL.get(boss.boss).custom); g.unlocked.push({ kind: 'carro', id: 'fantasma', label: CAR_BY_ID.fantasma.fullName + ' na sua garagem' }); } this._story(g, 'fim'); } else g.prize = boss.boss;
    }
    if (d.chapter === n && this._done(n) && n + 1 < CHAPTERS.length) {
      d.chapter = n + 1; g.unlocked.push({ kind: 'capitulo', id: CHAPTERS[n + 1].id, label: `Capítulo ${n + 1}: ${CHAPTERS[n + 1].name}` });
      for (const k in CAR_CHAPTER) if (CAR_CHAPTER[k] === n + 1) g.unlocked.push({ kind: 'carro', id: k, label: CAR_BY_ID[k].fullName + ' nas lojas' });
      const lv = UPGRADE_CHAPTER.indexOf(n + 1); if (lv > 1) g.unlocked.push({ kind: 'peca', id: 'nivel' + lv, label: `Preparação nível ${lv}` });
      this._story(g, 'cap:' + (n + 1));
    }
  }

  // ---------- chefes ----------
  /** Espólio do chefe: o jogador escolhe um. */
  prizes(rivalId) {
    const r = RIVAL.get(rivalId), c = CAR_BY_ID[r?.carId]; if (!r || this.d.bosses[rivalId] !== 'vencido') return [];
    const part = this._prizePart(r), u = UPGRADES.find(x => x.id === part);
    return [
      { id: 'carro', title: c.fullName, desc: r.prize || `O carro de ${r.nick}, do jeito que está.` },
      { id: 'dinheiro', title: brl(this._prizeCash(r)), desc: 'Notas usadas, sequência aleatória, nenhuma pergunta.' },
      { id: 'peca', title: `${u.name} de elite`, desc: `Nível 4 no seu ${CAR_BY_ID[this.car.carId].name}. Ninguém vende isso na sua idade.` },
    ];
  }
  _prizeCash(r) { return round50(CAR_BY_ID[r.carId].price * .5); }
  _prizePart(r) { const u = this.car.upgrades; return u[r.part] < 4 ? r.part : UPGRADES.reduce((a, b) => u[b.id] < u[a.id] ? b : a).id; }
  claimPrize(rivalId, id) {
    const r = RIVAL.get(rivalId); if (!r || this.d.bosses[rivalId] !== 'vencido') return no('Esse espólio já foi retirado.');
    if (id === 'carro') this._addCar(r.carId, r.custom, r.upg);
    else if (id === 'dinheiro') this._earn(this._prizeCash(r));
    else if (id === 'peca') this.car.upgrades[this._prizePart(r)] = 4;
    else return no('Prêmio desconhecido.');
    this.d.bosses[rivalId] = id; this.profile.save(); return { ok: true };
  }

  // ---------- polícia ----------
  _pursuitStats(g, p, how, fined) {
    const st = this.d.stats, esc = how === 'escapou', heat = Math.max(1, Math.round(p.heat || 1)), bounty = Math.round(p.bounty || 0);
    st.pursuits++; if (esc) { st.escapes++; st.bountyTotal += bounty; st.bounty = Math.max(st.bounty, bounty); } else st.busted++;
    st.disabled += p.disabled || 0; st.roadblocks += p.roadblocks || 0;
    for (const m of MILESTONES) {
      if (!this.isUnlocked(m.chapter)) continue; const was = this.d.milestones[m.id] || 0; if (was >= m.target) continue;
      let v = was;
      if (m.type === 'escape') { if (esc && heat >= m.heat) v = was + 1; } else if (m.type === 'bounty') { if (esc) v = was + bounty; } else if (m.type === 'roadblocks') v = was + (p.roadblocks || 0); else if (m.type === 'disabled') v = was + (p.disabled || 0); else if (m.type === 'pursuitTime') v = Math.max(was, Math.round(p.time || 0));
      if (v === was) continue; this.d.milestones[m.id] = v;
      if (v >= m.target) { g.milestones.push({ id: m.id, label: m.label, done: true }); this._pay(g, m.reward.cash, m.reward.rep); g.unlocked.push({ kind: 'evento', id: m.id, label: 'Marco cumprido: ' + m.label }); }
    }
    if (fined) this._fine(g); this._first(g, esc ? 'policia' : 'pego');
  }
  /** Fim de perseguição no modo livre. stats: police.stats + heat máximo. */
  pursuit(stats, how) {
    const g = this._gain(), n = this.d.chapter, open = this._openIds(n), boss = this.canChallengeBoss(n);
    this._pursuitStats(g, stats || {}, how, how !== 'escapou');
    if (how === 'escapou') this._pay(g, round50(Math.min((stats.bounty || 0) * .04, CHAPTERS[n].cash * .5)), Math.min(30, 4 * Math.max(1, Math.round(stats.heat || 1))));
    this._advance(g, n, open, boss, null); this._sync(); return g;
  }

  // ---------- garagem ----------
  get car() { return this.d.garage.find(c => c.uid === this.d.carUid) || this.d.garage[0]; }
  garage() { return this.d.garage; }
  perfOf(car = this.car) { return perfIndex(buildSpec(car.carId, car.upgrades)); }
  playerSetup() { const c = this.car; return { carId: c.carId, upgrades: { ...c.upgrades }, custom: c.custom, name: this.profile.name, perf: this.perfOf(c) }; }
  resale(car) { return round50((CAR_BY_ID[car.carId].price || 400000) * RESALE + car.spent * RESALE_PARTS); }
  _addCar(carId, custom, upg = 0) { const c = newCar(this.d.nextUid++, carId, custom); for (const u of UPGRADES) c.upgrades[u.id] = Math.max(0, Math.min(4, Math.floor(upg))); this.d.garage.push(c); return c; }
  carLock(carId) { const ch = CAR_CHAPTER[carId]; return ch === undefined ? 'Não está à venda.' : ch > this.d.chapter && !this.d.ronda ? `Chega às lojas no capítulo ${ch}.` : ''; }
  carOffers() { const own = new Set(this.d.garage.map(c => c.carId)); return PLAYER_CARS.filter(c => !c.special).map(c => { const reason = this.carLock(c.id); return { carId: c.id, price: c.price, locked: !!reason, reason, owned: own.has(c.id) }; }); }
  buyCar(carId, custom) {
    const c = CAR_BY_ID[carId], lock = this.carLock(carId); if (!c || lock) return no(lock || 'Carro inexistente.');
    if (this.d.garage.length >= MAX_CARS) return no('A garagem está cheia. Venda um carro antes.');
    if (this.d.cash < c.price) return no(`Falta ${brl(c.price - this.d.cash)}.`);
    this._spend(c.price); this.d.stats.carsBought++; const n = this._addCar(carId, custom); this.d.carUid = n.uid; this._first(null, 'carro'); this.profile.save(); return { ok: true, uid: n.uid };
  }
  sellCar(uid) {
    const i = this.d.garage.findIndex(c => c.uid === uid); if (i < 0) return no('Esse carro não é seu.');
    if (this.d.garage.length < 2) return no('É o seu único carro. O Tonho não faz carona.');
    const v = this.resale(this.d.garage[i]); this._earn(v); this.d.garage.splice(i, 1); if (this.d.carUid === uid) this.d.carUid = this.d.garage[0].uid; this.profile.save(); return { ok: true, cash: v };
  }
  selectCar(uid) { if (!this.d.garage.some(c => c.uid === uid)) return no('Esse carro não é seu.'); this.d.carUid = uid; this.profile.save(); return { ok: true }; }
  upgradeLock(level) { const ch = UPGRADE_CHAPTER[level]; return ch > this.d.chapter && !this.d.ronda ? `Nível ${level} a partir do capítulo ${ch}.` : ''; }
  upgradeOffers() { const c = this.car, cat = CAR_BY_ID[c.carId], out = []; for (const u of UPGRADES) for (let n = 1; n <= 4; n++) { const reason = this.upgradeLock(n); out.push({ id: u.id, level: n, price: upgradePrice(this._priced(cat), u.id, n), locked: !!reason, reason, owned: c.upgrades[u.id] >= n }); } return out; }
  _priced(cat) { return cat.price ? cat : { ...cat, price: 400000 }; } // o Fantasma não tem preço de tabela
  buyUpgrade(upId, level) {
    const c = this.car, cur = c.upgrades[upId]; if (cur === undefined) return no('Peça inexistente.');
    const n = level ?? cur + 1; if (n > 4 || cur >= 4) return no('Essa peça já está no máximo.'); if (n <= cur) return no('O carro já tem coisa melhor.');
    const lock = this.upgradeLock(n); if (lock) return no(lock);
    const p = upgradePrice(this._priced(CAR_BY_ID[c.carId]), upId, n); if (this.d.cash < p) return no(`Falta ${brl(p - this.d.cash)}.`);
    this._spend(p); c.spent += p; c.upgrades[upId] = n; this.d.stats.partsBought++; this._first(null, 'peca'); this.profile.save(); return { ok: true, price: p };
  }
  // ---------- visual ----------
  _ownsPart(slot, id) { return id === 0 || id == null || this.car.parts.includes(`${slot}:${id}`); }
  /** Compra uma peça visual (fica guardada no carro). Quem aplica é `setCustom`. */
  buyPart(slot, id) {
    if (this._ownsPart(slot, id)) return { ok: true, price: 0 };
    const o = PART_OPTIONS[slot]?.find(x => x.id === id); if (!o) return no('Peça inexistente.');
    if ((o.minRep || 0) > this.d.rep) return no(`Exige ${o.minRep} de reputação.`); if (this.d.cash < o.price) return no(`Falta ${brl(o.price - this.d.cash)}.`);
    this._spend(o.price); this.car.parts.push(`${slot}:${id}`); this.d.stats.partsBought++; this._first(null, 'visual'); return { ok: true, price: o.price };
  }
  /** Aplica o visual. Peças ainda não compradas e tinta nova são cobradas aqui; o que `buyPart` já cobrou não paga de novo. */
  setCustom(custom) {
    const c = this.car, old = c.custom, need = []; let cost = 0;
    for (const s of CUSTOM_SLOTS) if (custom[s] !== old[s] && !this._ownsPart(s, custom[s])) need.push([s, custom[s]]);
    const type = custom.paint?.type !== old.paint?.type; if (type && !this._ownsPart('paintTypes', custom.paint.type)) need.push(['paintTypes', custom.paint.type]);
    if (custom.vinyl?.id !== old.vinyl?.id && !this._ownsPart('vinyls', custom.vinyl?.id)) need.push(['vinyls', custom.vinyl.id]);
    if (!type && (custom.paint?.color !== old.paint?.color || custom.paint?.color2 !== old.paint?.color2)) cost += PAINT_PRICE;
    if (Math.abs((custom.tint ?? .35) - (old.tint ?? .35)) > .02) cost += TINT_PRICE; if ((custom.plate || '') !== (old.plate || '')) cost += PLATE_PRICE;
    const total = cost + need.reduce((a, [s, id]) => a + (PART_OPTIONS[s]?.find(o => o.id === id)?.price || 0), 0); if (this.d.cash < total) return no(`Falta ${brl(total - this.d.cash)}.`);
    for (const [s, id] of need) { const r = this.buyPart(s, id); if (!r.ok) return r; }
    // a peça que sai do carro continua sua
    const keep = (s, id) => { if (!this._ownsPart(s, id)) c.parts.push(`${s}:${id}`); };
    for (const s of CUSTOM_SLOTS) keep(s, old[s]); keep('paintTypes', old.paint?.type); keep('vinyls', old.vinyl?.id);
    if (cost) this._spend(cost); c.custom = JSON.parse(JSON.stringify(custom)); this.profile.save(); return { ok: true, price: total };
  }

  // ---------- história ----------
  _story(g, key) {
    for (const s of SCENES_BY_TRIGGER[key] || []) { if (this.d.scenes[s.id]) continue; this.d.scenes[s.id] = 1; this.d.queue.push(s.id); g?.story.push(s.id); }
  }
  _first(g, key) { if (this.d.firsts[key]) return; this.d.firsts[key] = 1; this._story(g, 'primeira:' + key); }
  /** Enfileira as cenas de um gatilho ('inicio', 'loja', 'policia'…), uma única vez cada. */
  trigger(key) { if (SCENES_BY_TRIGGER[key]) this._story(null, key); else this._first(null, key); }
  /** Próxima cena pendente (já sai da fila) ou null. */
  nextStory() { while (this.d.queue.length) { const s = SCENES[this.d.queue.shift()]; if (s) return s; } return null; }

  // ---------- modo livre ----------
  /** Uma vez por quadro enquanto o jogador dirige: estatísticas e, no modo livre, emblemas, radares e trechos de drift. → null | avisos */
  freeTick(v, dt, racing = false) {
    const st = this.d.stats, sp = Math.abs(v.speed), x = v.pos[0], z = v.pos[2]; let out = null; this._ticked = true;
    st.distance += sp * dt; this.car.km += sp * dt / 1000; if (v.nitroActive) st.nitroTime += dt; const kmh = sp * 3.6; if (kmh > st.topSpeed) st.topSpeed = kmh;
    if (!v.onGround) this._air += dt; else { if (this._air > .45) { st.jumps++; st.bestJump = Math.max(st.bestJump, this._air); } this._air = 0; }
    for (const e of v.events) if (e.type === 'hit' && !e.scrape && e.impulse > 4) st.crashes++;
    if (racing) return null;
    const say = o => (out ||= []).push(o);
    for (const e of EMBLEMS) if ((e.x - x) ** 2 + (e.z - z) ** 2 < 196 && !this.d.emblems.includes(e.id)) { this.d.emblems.push(e.id); const all = this.d.emblems.length === EMBLEMS.length, cash = round50(CHAPTERS[this.d.chapter].cash * (all ? 3 : .2)); this._earn(cash); this.d.rep += all ? 300 : 15; say({ type: 'emblema', id: e.id, name: e.name, count: this.d.emblems.length, total: EMBLEMS.length, cash }); this._sync(); }
    for (const r of RADARS) {
      const near = (r.x - x) ** 2 + (r.z - z) ** 2 < 400; if (!near) { if (this._radar === r.id) this._radar = null; continue; } if (this._radar === r.id) continue;
      this._radar = r.id; const old = this.d.radars[r.id] || 0; if (kmh <= old || kmh < 60) continue;
      const first = old < r.target && kmh >= r.target, cash = first ? round50(CHAPTERS[this.d.chapter].cash * .3) : 0; this.d.radars[r.id] = Math.round(kmh); if (cash) { this._earn(cash); this.d.rep += 20; }
      say({ type: 'radar', id: r.id, name: r.name, speed: Math.round(kmh), target: r.target, beaten: kmh >= r.target, cash }); this._sync();
    }
    const zone = DRIFT_ZONES.find(q => (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r) || null;
    if (zone !== this._zone || (zone && kmh < 8 && this._zoneScore)) {
      const q = this._zone, s = Math.round(this._zoneScore); this._zoneScore = 0; this._zone = zone;
      if (q && s > 500 && s > (this.d.drifts[q.id] || 0)) { const first = (this.d.drifts[q.id] || 0) < q.target && s >= q.target, cash = first ? round50(CHAPTERS[this.d.chapter].cash * .4) : 0; this.d.drifts[q.id] = s; if (cash) { this._earn(cash); this.d.rep += 25; } say({ type: 'drift', id: q.id, name: q.name, score: s, target: q.target, beaten: s >= q.target, cash }); this._sync(); }
    }
    if (zone && v.drifting && v.onGround) this._zoneScore += Math.min(1.2, Math.abs(v.slipAngle)) * sp * 34 * dt;
    return out;
  }
  /** Emblemas e radares que faltam, para o mapa. */
  mapMarkers() {
    const out = []; for (const e of EMBLEMS) if (!this.d.emblems.includes(e.id)) out.push({ id: e.id, kind: 'emblema', x: e.x, z: e.z, label: 'Emblema' });
    for (const r of RADARS) if (!(this.d.radars[r.id] >= r.target)) out.push({ id: r.id, kind: 'radar', x: r.x, z: r.z, label: `${r.name} · ${r.target} km/h` }); return out;
  }

  // ---------- Nova Ronda ----------
  get canStartRonda() { return this.finished; }
  /** Recomeça a lista com rivais mais fortes. Carros, dinheiro, reputação, extras e estatísticas ficam. */
  startRonda() {
    if (!this.finished) return no('Derrube o Fantasma primeiro.'); const d = this.d;
    d.ronda++; d.chapter = 1; d.milestones = {}; d.bosses = {}; for (const e of EVENTS) if (e.chapter > 0) delete d.events[e.id];
    setRonda(d.ronda); this._story(null, 'ronda'); this._sync(); this.profile.save(); return { ok: true };
  }
}
export { MILESTONE as MILESTONE_BY_ID };
