// Painéis específicos por modo: drift, arrancada, radar, pedágio/contrarrelógio, polícia/fuga, eliminação e livre.
// Zero alocação por quadro; só altera o DOM quando o valor formatado muda.
import { clamp } from '../../core/math.js';
import { districtAt } from '../../world/mapdata.js';
import { goalProgress } from './fim.js';

const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};

export function fmtInt(n) {
  const v = Math.round(n || 0);
  return v.toLocaleString('pt-BR');
}

export function fmtTime(sec) {
  const s = Math.max(0, sec || 0);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  const whole = Math.floor(r);
  const cent = Math.floor((r - whole) * 100);
  return `${m}:${whole < 10 ? '0' : ''}${whole},${cent < 10 ? '0' : ''}${cent}`;
}

export function fmtClock(sec) {
  const s = Math.max(0, sec || 0);
  const m = Math.floor(s / 60);
  const whole = Math.floor(s - m * 60);
  return `${m}:${whole < 10 ? '0' : ''}${whole}`;
}

const QUALITY_TEXT = {
  perfeita: 'TROCA PERFEITA',
  boa: 'BOA TROCA',
  cedo: 'TROCA CEDO',
  tarde: 'TROCA TARDE',
  queimou: 'QUEIMOU A LARGADA',
  perfect: 'TROCA PERFEITA',
  good: 'BOA TROCA',
  early: 'TROCA CEDO',
  late: 'TROCA TARDE',
};

const MEDAL_NAMES = ['—', 'BRONZE', 'PRATA', 'OURO'];

export class ModePanels {
  constructor(root) {
    this.root = root;
    this._cache = Object.create(null);

    // 1. Meta / Tempo restante / Medalhas (topo central: contrarrelógio, pedágio, meta geral)
    this.goalBox = el('div', 'h-goal');
    this.goalLabel = el('span', 'h-goal-lbl');
    this.goalVal = el('span', 'h-goal-val');
    this.goalTimer = el('span', 'h-goal-timer');
    this.goalMedals = el('div', 'h-goal-medals');
    this.goalMedalEls = [el('span', 'h-med b', 'B'), el('span', 'h-med p', 'P'), el('span', 'h-med o', 'O')];
    this.goalMedals.append(...this.goalMedalEls);
    this.goalBox.append(this.goalLabel, this.goalTimer, this.goalVal, this.goalMedals);
    this.goalBox.hidden = true;

    // 2. Drift (topo central + bloco de corrente abaixo do topo, deixando centro livre)
    this.driftBox = el('div', 'h-drift');
    this.driftTotalLbl = el('span', 'h-drift-tlbl', 'PONTOS');
    this.driftTotal = el('span', 'h-drift-tot', '0');
    const dRow = el('div', 'h-drift-live');
    this.driftCurr = el('span', 'h-drift-cur', '+0');
    this.driftMult = el('span', 'h-drift-mul', '×1');
    this.driftAng = el('span', 'h-drift-ang', '0°');
    dRow.append(this.driftCurr, this.driftMult, this.driftAng);
    const dBarWrap = el('div', 'h-drift-bar');
    this.driftBarFill = el('div', 'h-drift-fill');
    dBarWrap.append(this.driftBarFill);
    this.driftBox.append(this.driftTotalLbl, this.driftTotal, dRow, dBarWrap);
    this.driftBox.hidden = true;
    this._driftBankTimer = 0;

    // 3. Arrancada (raias com rival + árvore de natal + qualidade da troca)
    this.dragBox = el('div', 'h-drag');
    this.dragTree = el('div', 'h-tree');
    this.treeLights = [];
    for (let i = 0; i < 4; i++) {
      const l = el('span', 'h-tree-l');
      this.treeLights.push(l);
      this.dragTree.append(l);
    }
    this.dragLanes = el('div', 'h-lanes');
    const laneP = el('div', 'h-lane');
    this.lanePFill = el('div', 'h-lane-fill p');
    this.lanePLbl = el('span', 'h-lane-lbl', 'VOCÊ');
    laneP.append(this.lanePFill, this.lanePLbl);
    const laneR = el('div', 'h-lane');
    this.laneRFill = el('div', 'h-lane-fill r');
    this.laneRLbl = el('span', 'h-lane-lbl', 'RIVAL');
    laneR.append(this.laneRFill, this.laneRLbl);
    this.dragDist = el('span', 'h-drag-dist', '0 / 402 m');
    this.dragLanes.append(laneP, laneR, this.dragDist);
    this.dragQual = el('div', 'h-drag-qual');
    this.dragBox.append(this.dragTree, this.dragLanes, this.dragQual);
    this.dragBox.hidden = true;
    this._dragQualTimer = 0;

    // 4. Radar (próximo radar, soma, lista de pontos e flash da foto)
    this.radarBox = el('div', 'h-radar');
    this.radarNext = el('div', 'h-rad-next');
    this.radarSum = el('div', 'h-rad-sum');
    this.radarDots = el('div', 'h-rad-dots');
    this.radarBox.append(this.radarNext, this.radarSum, this.radarDots);
    this.radarBox.hidden = true;
    this.radarFlash = el('div', 'h-rad-flash');
    this._radarFlashT = 0;
    this._radarCount = 0;
    this._radarDotEls = [];

    // 5. Polícia / Fuga (nível de procura, barras opostas de fuga/captura, recompensa, unidades, rádio)
    this.polBox = el('div', 'h-pol');
    const pTop = el('div', 'h-pol-top');
    this.polHeat = el('div', 'h-pol-heat');
    this.polFlames = [];
    for (let i = 0; i < 5; i++) {
      const f = el('span', 'h-heat-pip');
      this.polFlames.push(f);
      this.polHeat.append(f);
    }
    this.polState = el('span', 'h-pol-st', 'PERSEGUIÇÃO');
    this.polUnits = el('span', 'h-pol-un', '0 VIATURAS');
    pTop.append(this.polHeat, this.polState, this.polUnits);

    const pBars = el('div', 'h-pol-bars');
    const bBustWrap = el('div', 'h-pol-side bust');
    const bBustLbl = el('span', 'h-pol-blbl', 'CAPTURA');
    const bBustTrack = el('div', 'h-pol-track');
    this.polBustFill = el('div', 'h-pol-fill bust');
    bBustTrack.append(this.polBustFill);
    bBustWrap.append(bBustLbl, bBustTrack);

    const bEvWrap = el('div', 'h-pol-side evade');
    const bEvLbl = el('span', 'h-pol-blbl', 'FUGA');
    const bEvTrack = el('div', 'h-pol-track');
    this.polEvFill = el('div', 'h-pol-fill evade');
    bEvTrack.append(this.polEvFill);
    bEvWrap.append(bEvLbl, bEvTrack);
    pBars.append(bBustWrap, bEvWrap);

    const pMeta = el('div', 'h-pol-meta');
    this.polBounty = el('span', 'h-pol-bty', 'R$ 0');
    this.polGoal = el('span', 'h-pol-goal');
    this.polGoal.hidden = true;
    this.polTime = el('span', 'h-pol-tm', '0:00');
    pMeta.append(this.polBounty, this.polTime);

    this.polRadio = el('div', 'h-radio');
    this.polRadioTag = el('span', 'h-radio-tag', 'RÁDIO');
    this.polRadioTxt = el('span', 'h-radio-txt');
    this.polRadio.append(this.polRadioTag, this.polRadioTxt);
    this.polRadio.hidden = true;
    this._radioTimer = 0;

    this.polBox.append(pTop, pBars, this.polGoal, pMeta, this.polRadio);
    this.polBox.hidden = true;

    // 6. Modo livre: convite (prompt) + banner de bairro/rua
    this.promptBox = el('div', 'h-prompt');
    this.promptKey = el('span', 'h-prompt-k');
    this.promptTxt = el('span', 'h-prompt-t');
    this.promptBox.append(this.promptKey, this.promptTxt);
    this.promptBox.hidden = true;

    this.locBox = el('div', 'h-loc');
    this.locDistrict = el('span', 'h-loc-d');
    this.locStreet = el('span', 'h-loc-s');
    this.locBox.append(this.locDistrict, this.locStreet);
    this.locBox.hidden = true;
    this._locTimer = 0;
    this._locProbe = 0;
    this._lastDistrict = '';
    this._lastStreet = '';

    // Topo central: uma coluna só, para que dois painéis ligados ao mesmo tempo nunca ocupem o mesmo lugar
    this.top = el('div', 'h-topc');
    this.top.append(this.polBox, this.goalBox, this.dragBox, this.radarBox, this.locBox, this.driftBox);
    root.append(this.top, this.radarFlash, this.promptBox);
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
    this._driftBankTimer = 0;
    this._dragQualTimer = 0;
    this._radarFlashT = 0;
    this._radioTimer = 0;
    this._locTimer = 0;
    this._lastDistrict = '';
    this._lastStreet = '';
    this.radarFlash.classList.remove('on');
    this._setShow('radioShow', this.polRadio, false);
    this._setShow('locShow', this.locBox, false);
  }

  triggerRadarFlash() {
    this._radarFlashT = 0.45;
    this.radarFlash.classList.add('on');
  }

  triggerDriftBank() {
    this._driftBankTimer = 0.55;
    this.driftBox.classList.add('banked');
  }

  triggerShiftQuality(quality) {
    const k = String(quality || '').toLowerCase();
    const txt = QUALITY_TEXT[k] || String(quality || '').toUpperCase();
    if (!txt) return;
    this._setText('dragQualTxt', this.dragQual, txt);
    this._setClass('dragQualCls', this.dragQual, `h-drag-qual on q-${k}`);
    this._dragQualTimer = 1.25;
  }

  showRadio(text) {
    if (!text) return;
    this._setText('radioTxt', this.polRadioTxt, text);
    this._setShow('radioShow', this.polRadio, true);
    this._radioTimer = 4.2;
  }

  /**
   * Atualiza todos os painéis de modo com base em session.hud().
   * @param {number} dt
   * @param {object} h
   * @param {object} ctx { app, net }
   */
  update(dt, h, ctx) {
    // Timers leves
    if (this._radarFlashT > 0) {
      this._radarFlashT -= dt;
      if (this._radarFlashT <= 0) this.radarFlash.classList.remove('on');
    }
    if (this._driftBankTimer > 0) {
      this._driftBankTimer -= dt;
      if (this._driftBankTimer <= 0) this.driftBox.classList.remove('banked');
    }
    if (this._dragQualTimer > 0) {
      this._dragQualTimer -= dt;
      if (this._dragQualTimer <= 0) this._setClass('dragQualCls', this.dragQual, 'h-drag-qual');
    }
    if (this._radioTimer > 0) {
      this._radioTimer -= dt;
      if (this._radioTimer <= 0) this._setShow('radioShow', this.polRadio, false);
    }

    // 1. Meta / Tempo restante (oculta quando painel policial está ativo no topo central para evitar colisão)
    const pol = h.police;
    const polHot = !!pol && (pol.state === 'perseguicao' || pol.state === 'esfriamento' || (pol.heat || 0) >= 0.5);
    const g = h.goal;
    const showGoal = !polHot && !!g && (g.timeLeft != null || (h.mode !== 'drift' && h.mode !== 'radar' && h.mode !== 'arrancada' && (g.label || g.target != null)));
    this._setShow('goalShow', this.goalBox, showGoal);
    if (showGoal) {
      this._setText('goalLbl', this.goalLabel, (g.label || 'META').toUpperCase());
      const hasTimer = g.timeLeft != null;
      this._setShow('goalTimerShow', this.goalTimer, hasTimer);
      if (hasTimer) {
        const tl = Math.max(0, g.timeLeft);
        this._setText('goalTimer', this.goalTimer, fmtTime(tl));
        const urg = tl < 5 ? 'h-goal-timer crit' : tl < 15 ? 'h-goal-timer warn' : 'h-goal-timer';
        this._setClass('goalTimerCls', this.goalTimer, urg);
      }
      const str = goalProgress(g);
      this._setShow('goalValShow', this.goalVal, !!str);
      if (str) {
        this._setText('goalVal', this.goalVal, str);
        this._setClass('goalValCls', this.goalVal, this._driftBankTimer > 0 ? 'h-goal-val ok' : 'h-goal-val');
      }
      const hasMed = Array.isArray(g.medals) && g.medals.length === 3;
      this._setShow('goalMedShow', this.goalMedals, hasMed);
      if (hasMed) {
        const m = g.medal || 0;
        for (let i = 0; i < 3; i++) {
          const on = m >= i + 1;
          this._setClass(`med${i}`, this.goalMedalEls[i], `h-med ${i === 0 ? 'b' : i === 1 ? 'p' : 'o'}${on ? ' on' : ''}`);
        }
      }
    }

    // 2. Drift
    const d = h.drift;
    const free = h.mode === 'livre';
    const showDrift = !!d && (!free || d.active || (d.current || 0) >= 1 || this._driftBankTimer > 0);
    this._setShow('driftShow', this.driftBox, showDrift);
    if (showDrift) {
      // Com a meta na tela o total já está nela; aqui fica só a sequência em andamento
      this._setShow('driftTotShow', this.driftTotal, !showGoal);
      this._setShow('driftLblShow', this.driftTotalLbl, !showGoal);
      const totStr = fmtInt(d.total);
      this._setText('driftTot', this.driftTotal, totStr);
      const cur = Math.round(d.current || 0);
      this._setText('driftCur', this.driftCurr, cur > 0 ? `+${fmtInt(cur)}` : '—');
      const mul = Math.max(1, Math.round((d.mult || 1) * 10) / 10);
      this._setText('driftMul', this.driftMult, `×${mul}`);
      const ang = Math.round(Math.abs(d.angle || 0));
      this._setText('driftAng', this.driftAng, `${ang}°`);
      const ch = clamp(d.chain ?? (d.active ? 1 : 0), 0, 1);
      const wPct = `${Math.round(ch * 100)}%`;
      if (this._cache.driftW !== wPct) {
        this._cache.driftW = wPct;
        this.driftBarFill.style.width = wPct;
      }
      const cls = `h-drift${d.active ? ' active' : ''}${ch > 0 && ch < 0.3 && cur > 0 ? ' fading' : ''}${this._driftBankTimer > 0 ? ' banked' : ''}`;
      this._setClass('driftCls', this.driftBox, cls);
    }

    // 3. Arrancada
    const dr = h.drag;
    const showDrag = !!dr;
    this._setShow('dragShow', this.dragBox, showDrag);
    if (showDrag) {
      const len = Math.max(1, dr.length || 402);
      const pPct = `${Math.round(clamp((dr.dist || 0) / len, 0, 1) * 100)}%`;
      const rPct = `${Math.round(clamp((dr.rival?.dist || 0) / len, 0, 1) * 100)}%`;
      if (this._cache.dragP !== pPct) { this._cache.dragP = pPct; this.lanePFill.style.width = pPct; }
      if (this._cache.dragR !== rPct) { this._cache.dragR = rPct; this.laneRFill.style.width = rPct; }
      this._setText('dragRName', this.laneRLbl, (dr.rival?.name || 'RIVAL').toUpperCase());
      this._setText('dragDist', this.dragDist, `${Math.round(dr.dist || 0)} / ${Math.round(len)} m`);

      // Árvore de natal durante contagem / largada
      const cd = h.countdown;
      const showTree = h.state === 'contagem' || (cd != null && cd >= 0);
      this._setShow('treeShow', this.dragTree, showTree);
      if (showTree) {
        // 3 = luz 0 âmbar, 2 = 0+1 âmbar, 1 = 0+1+2 âmbar, 0 = luz 3 verde
        for (let i = 0; i < 4; i++) {
          let st = 'h-tree-l';
          if (cd === 0 && i === 3) st = 'h-tree-l go';
          else if (cd === 3 && i === 0) st = 'h-tree-l amb';
          else if (cd === 2 && i <= 1) st = 'h-tree-l amb';
          else if (cd === 1 && i <= 2) st = 'h-tree-l amb';
          this._setClass(`tl${i}`, this.treeLights[i], st);
        }
      }
      if (dr.quality && dr.quality !== this._cache.lastDragQual) {
        this._cache.lastDragQual = dr.quality;
        this.triggerShiftQuality(dr.quality);
      }
    }

    // 4. Radar
    const rad = h.radar;
    const showRad = !!rad;
    this._setShow('radShow', this.radarBox, showRad);
    if (showRad) {
      const nxt = rad.next != null ? `PRÓX. RADAR ${Math.round(rad.next)} m` : 'TODOS OS RADARES';
      this._setText('radNext', this.radarNext, nxt);
      const sumStr = rad.target ? `${fmtInt(rad.sum)} / ${fmtInt(rad.target)} km/h` : `${fmtInt(rad.sum)} km/h`;
      this._setText('radSum', this.radarSum, sumStr);
      const list = rad.list || [];
      if (list.length !== this._radarCount) {
        this._radarCount = list.length;
        this.radarDots.textContent = '';
        this._radarDotEls.length = 0;
        for (let i = 0; i < list.length; i++) {
          const dot = el('span', 'h-rad-dot');
          this.radarDots.append(dot);
          this._radarDotEls.push(dot);
        }
      }
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const dEl = this._radarDotEls[i];
        const cls = item.done ? 'h-rad-dot done' : 'h-rad-dot';
        this._setClass(`rd${i}`, dEl, cls);
        this._setText(`rdt${i}`, dEl, item.done ? `${Math.round(item.speed)}` : String(i + 1));
      }
    }

    // 5. Polícia / Fuga
    this._setShow('polShow', this.polBox, polHot);
    if (polHot) {
      const heatLvl = clamp(Math.floor(pol.heat || 1), 1, 5);
      for (let i = 0; i < 5; i++) {
        this._setClass(`hp${i}`, this.polFlames[i], i < heatLvl ? 'h-heat-pip on' : 'h-heat-pip');
      }
      const isCool = pol.state === 'esfriamento';
      this._setText('polSt', this.polState, isCool ? 'ESFRIAMENTO' : `PROCURA ×${heatLvl}`);
      this._setClass('polBoxCls', this.polBox, `h-pol${isCool ? ' cool' : ''}${(pol.busted || 0) > 0.4 ? ' danger' : ''}`);
      const un = Math.max(0, Math.round(pol.units || 0));
      this._setText('polUn', this.polUnits, `${un} ${un === 1 ? 'VIATURA' : 'VIATURAS'}`);
      const bPct = `${Math.round(clamp(pol.busted || 0, 0, 1) * 100)}%`;
      const ePct = `${Math.round(clamp(pol.evade || 0, 0, 1) * 100)}%`;
      if (this._cache.polB !== bPct) { this._cache.polB = bPct; this.polBustFill.style.width = bPct; }
      if (this._cache.polE !== ePct) { this._cache.polE = ePct; this.polEvFill.style.width = ePct; }
      this._setText('polBty', this.polBounty, `R$ ${fmtInt(pol.bounty || 0)}`);
      this._setText('polTm', this.polTime, fmtClock(pol.time || 0));
      const hasPolGoal = !!g && !!g.label;
      this._setShow('polGoalShow', this.polGoal, hasPolGoal);
      if (hasPolGoal) {
        const pr = goalProgress(g);
        const left = g.timeLeft != null ? ` · RESTAM ${fmtClock(g.timeLeft)}` : '';
        this._setText('polGoalTxt', this.polGoal, `${g.label.toUpperCase()}${pr ? ` · ${pr}` : ''}${left}`);
        this._setClass('polGoalCls', this.polGoal, g.timeLeft != null && g.timeLeft < 30 ? 'h-pol-goal warn' : 'h-pol-goal');
      }
    }

    // 6. Convite no modo livre (prompt)
    const pr = h.prompt;
    const showPr = !!pr && !!pr.text;
    this._setShow('prShow', this.promptBox, showPr);
    if (showPr) {
      const key = ctx.app?.input?.glyph?.(pr.action || 'accept') || 'ENTER';
      this._setText('prKey', this.promptKey, key);
      this._setText('prTxt', this.promptTxt, pr.text);
    }

    // 7. Banner de bairro / rua ao entrar em nova região no modo livre
    if (h.mode === 'livre' && h.map) {
      this._locProbe -= dt;
      if (this._locProbe <= 0) {
        this._locProbe = 0.6; // consulta leve a cada 600 ms
        const dObj = districtAt(h.map.x, h.map.z);
        const dName = dObj ? dObj.name : '';
        let sName = '';
        if (ctx.net?.nearest) {
          const nr = ctx.net.nearest(h.map.x, h.map.z);
          if (nr && nr.dist < 32 && nr.edge?.name) sName = nr.edge.name;
        }
        if ((dName && dName !== this._lastDistrict) || (sName && sName !== this._lastStreet)) {
          this._lastDistrict = dName;
          if (sName) this._lastStreet = sName;
          this._setText('locD', this.locDistrict, dName.toUpperCase());
          this._setText('locS', this.locStreet, sName || 'PORTO RUBRO');
          this._setShow('locShow', this.locBox, true);
          this._locTimer = 3.6;
        }
      }
      if (this._locTimer > 0) {
        this._locTimer -= dt;
        if (this._locTimer <= 0) this._setShow('locShow', this.locBox, false);
      }
    } else {
      this._setShow('locShow', this.locBox, false);
    }
  }

  dispose() {
    this.top.remove();
    this.radarFlash.remove();
    this.promptBox.remove();
  }
}
