// Base das regras de um modo. A sessão cuida do motor (física, IA, polícia); as regras cuidam de objetivo, progresso e fim. Puro JS.
export const INTRO_TIME = 6.5;

export class Rules {
  /** onEnd(desfecho): usado pelo duelo, que encadeia regras; sem ele o fim encerra a sessão. */
  constructor(session, event, onEnd = null) {
    this.s = session; this.ev = event; this.onEnd = onEnd; this.ended = false; this.introTime = INTRO_TIME; this.startState = 'intro';
    this.goal = { label: '', value: 0, target: 0, unit: '', timeLeft: null, medal: 0, medals: null }; this.hasGoal = true; this.cd = 3.2; this.said = 4;
  }
  /** Monta rota e grid. */
  enter() {}
  /** Contagem. → true no instante da largada. */
  prestart(dt) {
    this.cd -= dt; const n = Math.ceil(this.cd); if (n < this.said && n > 0 && n <= 3) { this.said = n; this.s.emit('countdown', { n }); } return this.cd <= 0;
  }
  countdown() { return this.said <= 3 ? this.said : null; }
  go() {}
  /** Antes da física: pode alterar controles. */
  control(dt) {}
  /** Depois da física. */
  update(dt) {}
  /** Ponto de retorno à pista de um competidor → { x, y, z, yaw, speed }. */
  resetPoint(r) { return null; }
  afterReset(r) {}
  /** Encerra: d = { win, pos, dnf?, score?, ... } (vai para o resultado). */
  end(d) { if (this.ended) return; this.ended = true; if (this.onEnd) this.onEnd(d); else this.s.finish(d); }
  busted() { this.end({ win: false, dnf: true, busted: true }); }
  hud(h) {}
  result(r) {}
  exit() {}
}
