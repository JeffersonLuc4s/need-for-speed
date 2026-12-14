// Sobreposições do HUD: contagem 3-2-1-VAI, alertas críticos (contramão, fora da rota, último colocado),
// fila de mensagens curtas, tarja de apresentação do evento/chefe na intro, vinheta de alerta e telas finais.
import { fmtTime, fmtInt } from './modes.js';
import { ending } from './fim.js';

const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};

const MODE_LABELS = {
  circuito: 'CIRCUITO',
  sprint: 'SPRINT',
  eliminacao: 'ELIMINAÇÃO',
  duelo: 'DUELO',
  arrancada: 'ARRANCADA',
  drift: 'DRIFT',
  radar: 'RADAR',
  contrarrelogio: 'CONTRARRELÓGIO',
  pedagio: 'PEDÁGIO',
  fuga: 'FUGA POLICIAL',
  livre: 'MODO LIVRE',
};

const ENV_LABELS = {
  noite: 'NOITE',
  noite_chuva: 'NOITE CHUVOSA',
  entardecer: 'ENTARDECER',
  amanhecer: 'AMANHECER',
  dia: 'DIA',
  nublado: 'NUBLADO',
  chuva: 'CHUVA',
};

export class HudOverlays {
  constructor(root) {
    this.root = root;
    this._cache = Object.create(null);

    // 1. Vinheta de alerta nas bordas da tela (polícia, captura, dano crítico, último colocado)
    this.vignette = el('div', 'h-vig');

    // 2. Contagem regressiva 3-2-1-VAI
    this.cdEl = el('div', 'h-cd');
    this.cdEl.hidden = true;
    this._cdLast = null;
    this._cdTimer = 0;

    // 3. Alerta crítico (contramão / fora da rota / último em eliminação) — acima do centro, sem tampar a pista
    this.alertEl = el('div', 'h-alert');
    this.alertEl.hidden = true;

    // 4. Fila de mensagens curtas (máximo 3 visíveis, no topo-direito/centro-superior sem poluir)
    this.feedEl = el('div', 'h-feed');
    this._queue = [];
    this._slots = [];
    for (let i = 0; i < 3; i++) {
      const s = el('div', 'h-msg');
      s.hidden = true;
      this.feedEl.append(s);
      this._slots.push({ el: s, timer: 0, text: '', kind: '' });
    }

    // 5. Tarja de apresentação do evento / chefe na intro
    this.introEl = el('div', 'h-intro');
    this.introTag = el('span', 'h-intro-tag');
    this.introTitle = el('div', 'h-intro-title');
    this.introSub = el('div', 'h-intro-sub');
    this.introHint = el('div', 'h-intro-hint');
    this.introEl.append(this.introTag, this.introTitle, this.introSub, this.introHint);
    this.introEl.hidden = true;

    // 6. Sobreposição de encerramento (PEGO, ESCAPOU, ELIMINADO, CHEGADA)
    this.endEl = el('div', 'h-end');
    this.endTag = el('span', 'h-end-tag');
    this.endTitle = el('div', 'h-end-title');
    this.endSub = el('div', 'h-end-sub');
    this.endEl.append(this.endTag, this.endTitle, this.endSub);
    this.endEl.hidden = true;
    this._endLocked = false;
    this._endTimer = 0;

    root.append(this.vignette, this.cdEl, this.alertEl, this.feedEl, this.introEl, this.endEl);
  }

  _setText(key, node, val) {
    if (this._cache[key] === val) return;
    this._cache[key] = val;
    node.textContent = val;
  }

  _setShow(key, node, vis) {
    if (this._cache[key] === vis) return;
    this._cache[key] = vis;
    node.hidden = !vis;
  }

  _setClass(key, node, cls) {
    if (this._cache[key] === cls) return;
    this._cache[key] = cls;
    node.className = cls;
  }

  reset() {
    this._cdLast = null;
    this._cdTimer = 0;
    this._state = '';
    this._endLocked = false;
    this._endTimer = 0;
    this._queue.length = 0;
    for (let i = 0; i < this._slots.length; i++) {
      this._slots[i].timer = 0;
      this._slots[i].el.hidden = true;
    }
    this._setShow('cdShow', this.cdEl, false);
    this._setShow('alertShow', this.alertEl, false);
    this._setShow('introShow', this.introEl, false);
    this._setShow('endShow', this.endEl, false);
    this._setClass('vigCls', this.vignette, 'h-vig');
  }

  /** Empilha mensagem curta sem poluir o centro da tela. kind: 'info'|'ok'|'warn'|'rubro'|'ciano' */
  pushMessage(text, kind = 'info', duration = 2.6) {
    if (!text) return;
    // Evita duplicata imediata
    for (let i = 0; i < this._slots.length; i++) {
      if (this._slots[i].timer > 0 && this._slots[i].text === text) {
        this._slots[i].timer = duration;
        return;
      }
    }
    // Procura vaga livre
    for (let i = 0; i < this._slots.length; i++) {
      const s = this._slots[i];
      if (s.timer <= 0) {
        this._showInSlot(s, text, kind, duration);
        return;
      }
    }
    // Se cheio, enfileira (máx 4 pendentes)
    if (this._queue.length < 4) this._queue.push({ text, kind, duration });
  }

  _showInSlot(slot, text, kind, duration) {
    slot.text = text;
    slot.kind = kind;
    slot.timer = duration;
    slot.el.textContent = text;
    slot.el.className = `h-msg k-${kind}`;
    slot.el.hidden = false;
  }

  showCountdown(n) {
    const label = n > 0 ? String(n) : 'VAI!';
    this._cdLast = n;
    this._cdTimer = n === 0 ? 0.95 : 1.05;
    this._setText('cdTxt', this.cdEl, label);
    this._setClass('cdCls', this.cdEl, n === 0 ? 'h-cd go pop' : 'h-cd pop');
    this._setShow('cdShow', this.cdEl, true);
  }

  /** Faixa final a partir do resultado da sessão; sem ele (perna de duelo), usa o evento. */
  _finish(app, pos, time) {
    const s = app?.session, res = s?.result;
    if (res && res.mode !== 'livre') { const e = ending(res, app.event); this.showEnd(e.kind, e.title, e.sub); this._setText('endTag', this.endTag, e.tag); return; }
    this.showEnd(pos > 1 ? 'derrota' : 'chegada', `${pos || 1}º LUGAR`, time ? `TEMPO ${fmtTime(time)}` : '');
  }

  showEnd(kind, title, sub = '', temporarySec = 0) {
    this._endLocked = temporarySec <= 0;
    this._endTimer = temporarySec;
    const tagMap = {
      pego: 'CAPTURADO PELA POLÍCIA',
      escapou: 'PERSEGUIÇÃO ENCERRADA',
      eliminado: 'FORA DA PROVA',
      chegada: 'LINHA DE CHEGADA',
      derrota: 'LINHA DE CHEGADA',
    };
    this._setText('endTag', this.endTag, tagMap[kind] || 'FIM DA PROVA');
    this._setText('endTitle', this.endTitle, title);
    this._setText('endSub', this.endSub, sub);
    this._setClass('endCls', this.endEl, `h-end k-${kind}`);
    this._setShow('endShow', this.endEl, true);
  }

  /** Processa evento de session.drain() enviado via hud.notify(ev). */
  handleEvent(ev, app = null) {
    if (!ev || !ev.type) return;
    switch (ev.type) {
      case 'countdown':
        if (ev.n != null) this.showCountdown(ev.n);
        break;
      case 'go':
        this.showCountdown(0);
        break;
      case 'lap':
        if (ev.best) this.pushMessage(`VOLTA MAIS RÁPIDA · ${fmtTime(ev.time)}`, 'ok', 3.0);
        else if (ev.n != null) this.pushMessage(`VOLTA ${ev.n}${ev.time ? ` · ${fmtTime(ev.time)}` : ''}`, 'info', 2.4);
        break;
      case 'checkpoint':
        this.pushMessage(ev.bonus ? `PARCIAL +${ev.bonus.toFixed(1)}s` : 'PARCIAL', 'ciano', 1.8);
        break;
      case 'overtake':
        this.pushMessage(`ULTRAPASSAGEM · ${ev.pos}º LUGAR`, 'ok', 2.0);
        break;
      case 'radar':
        this.pushMessage(`RADAR · ${Math.round(ev.speed || 0)} KM/H`, 'ciano', 2.4);
        break;
      case 'drift':
        if (ev.points > 0) this.pushMessage(`DRIFT +${fmtInt(ev.points)} PTS`, 'ok', 2.2);
        break;
      case 'eliminated':
        if (ev.isPlayer) this.showEnd('eliminado', 'ELIMINADO', 'Último colocado ao fim da volta');
        else if (ev.name) this.pushMessage(`${ev.name.toUpperCase()} ELIMINADO`, 'warn', 2.6);
        break;
      case 'busted':
        this.showEnd('pego', 'PEGO', 'Viatura imobilizou seu veículo');
        break;
      case 'evaded':
        this.showEnd('escapou', 'ESCAPOU', 'Polícia perdeu seu rastro', 3.4);
        break;
      case 'finish':
        this._finish(app, ev.pos, ev.time);
        break;
      case 'milestone':
        this.pushMessage(ev.text || ev.label || 'MARCO ALCANÇADO', 'warn', 3.0);
        break;
      case 'pursuit-end':
        if (ev.how === 'escapou') this.showEnd('escapou', 'ESCAPOU', ev.gain?.rep ? `+${fmtInt(ev.gain.rep)} REP` : '', 3.4);
        else if (ev.how === 'pego') this.showEnd('pego', 'PEGO', '', 3.4);
        break;
      case 'message':
        if (ev.text) this.pushMessage(ev.text, ev.kind || 'info', 2.5);
        break;
    }
  }

  /**
   * Atualiza contagem, alertas, intro, vinheta e fila por quadro.
   * @param {number} dt
   * @param {object} h
   * @param {object} ctx { app }
   */
  update(dt, h, ctx) {
    // 1. Contagem vinda do estado (em arrancada, a árvore de natal faz a contagem para não colidir com as raias)
    if (h.mode === 'arrancada' && h.state === 'contagem' && h.countdown !== 0) {
      this._setShow('cdShow', this.cdEl, false);
    } else if (h.state === 'contagem' && h.countdown != null && h.countdown !== this._cdLast) {
      this.showCountdown(h.countdown);
    }
    if (this._cdTimer > 0) {
      this._cdTimer -= dt;
      if (this._cdTimer <= 0) this._setShow('cdShow', this.cdEl, false);
    }

    // 2. Mensagens curtas
    for (let i = 0; i < this._slots.length; i++) {
      const s = this._slots[i];
      if (s.timer > 0) {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.el.hidden = true;
          if (this._queue.length > 0) {
            const nxt = this._queue.shift();
            this._showInSlot(s, nxt.text, nxt.kind, nxt.duration);
          }
        }
      }
    }

    // 3. Tarja de apresentação na intro
    const isIntro = h.state === 'intro';
    this._setShow('introShow', this.introEl, isIntro);
    if (isIntro) {
      const ev = ctx.app?.event || h.event || null;
      const isBoss = !!ev?.boss;
      const modeLbl = MODE_LABELS[h.mode] || String(h.mode || '').toUpperCase();
      const envLbl = ENV_LABELS[h.env] || '';
      const title = ev?.name || modeLbl;
      const loc = ev?.district || ev?.location || 'PORTO RUBRO';
      const sub = [modeLbl, loc, envLbl].filter(Boolean).join(' · ');
      const skipKey = ctx.app?.input?.glyph?.('accept') || 'ENTER';

      this._setClass('introCls', this.introEl, isBoss ? 'h-intro boss' : 'h-intro');
      this._setText('introTag', this.introTag, isBoss ? 'DESAFIO DA DÚZIA RUBRA' : 'EVENTO');
      this._setText('introTitle', this.introTitle, title.toUpperCase());
      this._setText('introSub', this.introSub, sub.toUpperCase());
      this._setText('introHint', this.introHint, `[${skipKey}] PULAR APRESENTAÇÃO`);
    }

    // Nova perna do duelo, ou volta à rua depois de pego no modo livre: a faixa final sai de cena
    if (h.state !== this._state) {
      this._state = h.state;
      if (this._endLocked && (h.state === 'intro' || h.state === 'contagem' || h.state === 'correndo')) {
        this._endLocked = false;
        this._setShow('endShow', this.endEl, false);
      }
    }

    // 4. Encerramento temporário (ex: ESCAPOU no modo livre) ou derivado de estado
    if (this._endTimer > 0) {
      this._endTimer -= dt;
      if (this._endTimer <= 0 && !this._endLocked) {
        this._setShow('endShow', this.endEl, false);
      }
    }
    if (!this._endLocked && h.state === 'pego') {
      this.showEnd('pego', 'PEGO', 'Viatura imobilizou seu veículo');
    } else if (!this._endLocked && h.state === 'terminado' && h.mode !== 'livre' && this.endEl.hidden) {
      this._finish(ctx.app, h.pos, h.time);
    }

    // 5. Alertas críticos (contramão > fora da rota > último colocado em eliminação)
    const isLastElim = h.mode === 'eliminacao' && h.state === 'correndo' && h.total > 1 && h.pos === h.total;
    let alertTxt = '';
    let alertKind = '';
    if (h.wrongWay) { alertTxt = 'CONTRAMÃO'; alertKind = 'rubro'; }
    else if (h.offRoute) { alertTxt = 'FORA DA ROTA'; alertKind = 'warn'; }
    else if (isLastElim) { alertTxt = 'ÚLTIMO COLOCADO · RISCO DE ELIMINAÇÃO'; alertKind = 'rubro'; }

    const showAlert = !!alertTxt && h.state === 'correndo';
    this._setShow('alertShow', this.alertEl, showAlert);
    if (showAlert) {
      this._setText('alertTxt', this.alertEl, alertTxt);
      this._setClass('alertCls', this.alertEl, `h-alert k-${alertKind}`);
    }

    // 6. Vinheta de alerta nas bordas
    let vig = 'h-vig';
    const pol = h.police;
    if (pol && (pol.busted || 0) > 0.35) vig = 'h-vig busted';
    else if (pol && pol.state === 'perseguicao') vig = 'h-vig police';
    else if (h.wrongWay || isLastElim || (h.damage || 0) > 0.72) vig = 'h-vig danger';
    this._setClass('vigCls', this.vignette, vig);
  }

  dispose() {
    this.vignette.remove();
    this.cdEl.remove();
    this.alertEl.remove();
    this.feedEl.remove();
    this.introEl.remove();
    this.endEl.remove();
  }
}
