// Orquestrador do HUD em corrida de CORTE DE GIRO.
// Contrato (Seção 12): new Hud(root, app), show(mode), hide(), update(dt, hud), notify(ev), setPaused(b), dispose().
// Zero DOM no topo do módulo; zero layout read por quadro; dirty-checking em todos os textos e atributos.
import { clamp } from '../core/math.js';
import { Minimap } from './minimap.js';
import { Tachometer } from './hud/tacho.js';
import { ModePanels, fmtTime } from './hud/modes.js';
import { HudOverlays } from './hud/overlays.js';
import { TouchControls } from './touch.js';

const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};

const MAX_STANDINGS = 8;

export class Hud {
  /**
   * @param {HTMLElement} root  #hud
   * @param {object} app        Fachada App
   */
  constructor(root, app = null) {
    this.root = root;
    this.app = app;
    this.mode = null;
    this.visible = false;
    this.paused = false;
    this._time = 0;
    this._cache = Object.create(null);
    this._lastScale = -1;
    this._tachoOpts = { units: 'kmh', dragWindow: null };
    this._mapOpts = { speed: 0, rotate: true, time: 0, policeHot: false };
    this._modeCtx = { app, net: null };
    this._ovCtx = { app };

    // Container raiz dentro de #hud (pointer-events: none por padrão; só toque liga pointer-events)
    this.layer = el('div', 'hud-layer');
    this.layer.hidden = true;

    // --- CANTO SUPERIOR ESQUERDO: Posição, Volta/Progresso, Classificação ---
    this.tl = el('div', 'h-corner h-tl');
    this.raceBox = el('div', 'h-race');

    const posRow = el('div', 'h-pos-row');
    this.posWrap = el('div', 'h-pos');
    this.posNum = el('span', 'h-pos-n', '1');
    this.posOrd = el('span', 'h-pos-o', 'º');
    this.posTot = el('span', 'h-pos-t', '/8');
    this.posWrap.append(this.posNum, this.posOrd, this.posTot);

    this.lapWrap = el('div', 'h-lap');
    this.lapLbl = el('span', 'h-lap-lbl', 'VOLTA');
    this.lapVal = el('span', 'h-lap-val', '1/3');
    this.lapWrap.append(this.lapLbl, this.lapVal);

    posRow.append(this.posWrap, this.lapWrap);

    // Barra de progresso em rota aberta (sprint / radar / pedagio / contrarrelogio)
    this.progWrap = el('div', 'h-prog');
    this.progTrack = el('div', 'h-prog-track');
    this.progFill = el('div', 'h-prog-fill');
    this.progPct = el('span', 'h-prog-pct', '0%');
    this.progTrack.append(this.progFill);
    this.progWrap.append(this.progTrack, this.progPct);
    this.progWrap.hidden = true;

    // Lista de classificação (pré-alocada para até 8 corredores: zero alocação por quadro)
    this.standingsEl = el('div', 'h-stand');
    this._standRows = [];
    for (let i = 0; i < MAX_STANDINGS; i++) {
      const row = el('div', 'h-st-row');
      const rPos = el('span', 'h-st-p');
      const rNam = el('span', 'h-st-n');
      const rGap = el('span', 'h-st-g');
      row.append(rPos, rNam, rGap);
      row.hidden = true;
      this.standingsEl.append(row);
      this._standRows.push({ row, rPos, rNam, rGap, p: '', n: '', g: '', cls: '', vis: false });
    }

    this.raceBox.append(posRow, this.progWrap, this.standingsEl);
    this.tl.append(this.raceBox);

    // --- CANTO SUPERIOR DIREITO: Tempos (prova, melhor, última) ---
    this.tr = el('div', 'h-corner h-tr');
    this.timeBox = el('div', 'h-times');
    const tMain = el('div', 'h-tm-main');
    this.timeLbl = el('span', 'h-tm-lbl', 'TEMPO');
    this.timeVal = el('span', 'h-tm-val', '0:00,00');
    tMain.append(this.timeLbl, this.timeVal);

    this.bestRow = el('div', 'h-tm-sub');
    this.bestLbl = el('span', 'h-tm-slbl', 'MELHOR');
    this.bestVal = el('span', 'h-tm-sval', '—');
    this.bestRow.append(this.bestLbl, this.bestVal);
    this.bestRow.hidden = true;

    this.lastRow = el('div', 'h-tm-sub');
    this.lastLbl = el('span', 'h-tm-slbl', 'ÚLTIMA');
    this.lastVal = el('span', 'h-tm-sval', '—');
    this.lastRow.append(this.lastLbl, this.lastVal);
    this.lastRow.hidden = true;

    this.timeBox.append(tMain, this.bestRow, this.lastRow);
    this.tr.append(this.timeBox);

    // --- CANTO INFERIOR ESQUERDO: Minimapa ---
    this.bl = el('div', 'h-corner h-bl');
    this.mapFrame = el('div', 'h-map-frame');
    this.mapCanvas = el('canvas', 'h-map-cv');
    this.mapFrame.append(this.mapCanvas);
    this.bl.append(this.mapFrame);

    // --- CANTO INFERIOR DIREITO: Conta-giros assinatura ---
    this.br = el('div', 'h-corner h-br');
    this.tachoCanvas = el('canvas', 'h-tacho-cv');
    this.br.append(this.tachoCanvas);

    // --- Botão MENU: sempre à vista para quem joga com mouse e teclado (no toque, a barra de cima tem o seu) ---
    this.menuBtn = el('button', 'h-menu');
    this.menuBtn.type = 'button';
    this.menuBtn.tabIndex = -1;
    this.menuKey = el('kbd', 'h-menu-k', 'ESC');
    this.menuBtn.append(el('span', null, 'MENU'), this.menuKey);
    // pointerdown sem foco: se o botão ficasse focado, o freio de mão (espaço) o apertaria de novo
    this.menuBtn.addEventListener('pointerdown', e => { e.preventDefault(); this.app?.audio?.play?.('ui_ok'); this.app?.pause?.(); });
    this.menuBtn.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // ver touch.js: evita o clique fantasma na pausa

    this.layer.append(this.tl, this.tr, this.bl, this.br, this.menuBtn);

    // Submódulos
    this.minimap = new Minimap(this.mapCanvas, app?.world?.network || null);
    this.tacho = new Tachometer(this.tachoCanvas);
    this.modes = new ModePanels(this.layer);
    this.overlays = new HudOverlays(this.layer);
    this.touch = new TouchControls(this.layer, app);

    if (root) root.append(this.layer);

    this._onResize = () => this._resizeCanvases();
    if (typeof window !== 'undefined') window.addEventListener('resize', this._onResize);
    this._resizeCanvases();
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

  _resizeCanvases() {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scale = clamp(this.app?.settings?.hudScale ?? 1, 0.75, 1.3);
    const compact = vh <= 500 || vw <= 900;

    // Tamanhos lógicos dos canvases (sem ler layout!)
    const u = compact ? Math.min(vw / 1040, vh / 500) : Math.min(vw / 1280, vh / 720);
    const isDrag = this.mode === 'arrancada';
    const touchCompact = compact && this.touch._visible;

    const mapSize = Math.round(clamp((touchCompact ? 98 : compact ? 124 : 182) * u * scale, 88, 260));
    const tachoBase = isDrag ? (compact ? 196 : 284) : (touchCompact ? 142 : compact ? 176 : 244);
    const tachoSize = Math.round(clamp(tachoBase * u * scale, 126, 360));

    this.mapFrame.style.width = `${mapSize}px`;
    this.mapFrame.style.height = `${mapSize}px`;
    this.minimap.resize(mapSize, mapSize, dpr);

    this.tachoCanvas.style.width = `${tachoSize}px`;
    this.tachoCanvas.style.height = `${tachoSize}px`;
    this.tacho.resize(tachoSize, tachoSize, dpr);
  }

  _applyScale() {
    const sc = clamp(this.app?.settings?.hudScale ?? 1, 0.75, 1.3);
    if (sc === this._lastScale) return;
    this._lastScale = sc;
    this.layer.style.setProperty('--hud-scale', String(sc));
    this._resizeCanvases();
  }

  /** Ativa o HUD para o modo informado. */
  show(mode) {
    this.mode = mode || 'circuito';
    this.visible = true;
    this.paused = false;
    this.layer.hidden = false;
    this.layer.dataset.mode = this.mode;
    this.layer.classList.remove('paused');
    if (this.app?.world?.network) this.minimap.setNetwork(this.app.world.network);
    this.modes.reset();
    this.overlays.reset();
    this._applyScale();
    this._resizeCanvases();
  }

  /** Esconde completamente o HUD e solta o estado de toque. */
  hide() {
    this.visible = false;
    this.layer.hidden = true;
    this.touch.release();
  }

  /** Pausa/retoma a camada do HUD (esconde botões de toque enquanto pausado). */
  setPaused(b) {
    this.paused = !!b;
    this.layer.classList.toggle('paused', this.paused);
    if (this.paused) this.touch.release();
  }

  /** Recebe eventos pontuais de session.drain(). */
  notify(ev) {
    if (!ev) return;
    if (ev.type === 'radar') this.modes.triggerRadarFlash();
    else if (ev.type === 'drift') this.modes.triggerDriftBank();
    else if (ev.type === 'shift' && ev.quality) this.modes.triggerShiftQuality(ev.quality);
    else if (ev.type === 'radio') this.modes.showRadio(ev.text || ev.message || '');
    this.overlays.handleEvent(ev, this.app);
  }

  /**
   * Atualiza todo o HUD a cada quadro. Custo alvo ≤ 0,6 ms.
   * @param {number} dt
   * @param {object} h  Objeto session.hud() (Seção 12)
   */
  update(dt, h) {
    if (!this.visible || !h) return;
    this._time += dt;
    this._applyScale();

    if (h.mode && h.mode !== this.mode) {
      this.mode = h.mode;
      this.layer.dataset.mode = this.mode;
      this._resizeCanvases();
    }

    // Atualiza toque antes de aplicar classes de layout para evitar 1 frame de sobreposição
    const prevTouch = this.touch._visible;
    this.touch.update(h, this.paused);
    if (this.touch._visible !== prevTouch) this._resizeCanvases();

    const input = this.app?.input;
    this._setShow('menuBtn', this.menuBtn, !this.touch._visible && h.state !== 'terminado' && h.state !== 'pego');
    this._setShow('menuKey', this.menuKey, input?.device !== 'toque');
    this._setText('menuKeyT', this.menuKey, input?.glyph?.('pause') || 'Esc');

    const hideDriveUi = h.state === 'intro';
    this.layer.classList.toggle('is-intro', hideDriveUi);
    this.layer.classList.toggle('is-over', h.mode !== 'livre' && (h.state === 'terminado' || h.state === 'pego'));
    this.layer.classList.toggle('is-touch', this.touch._visible);

    // 1. Canto superior esquerdo: posição, volta, progresso e classificação
    const hasPos = h.pos != null && h.total > 1 && h.mode !== 'livre' && h.mode !== 'fuga' && h.mode !== 'contrarrelogio' && h.mode !== 'pedagio';
    const hasLaps = (h.laps || 0) > 1;
    const hasProg = !hasLaps && h.progress != null && h.mode !== 'livre' && h.mode !== 'fuga' && h.mode !== 'arrancada';
    const showRace = !hideDriveUi && (hasPos || hasLaps || hasProg || (h.standings && h.standings.length > 1));
    this._setShow('raceShow', this.raceBox, showRace);

    if (showRace) {
      this._setShow('posShow', this.posWrap, hasPos);
      if (hasPos) {
        this._setText('posN', this.posNum, String(h.pos));
        this._setText('posT', this.posTot, `/${h.total}`);
      }
      this._setShow('lapShow', this.lapWrap, hasLaps);
      if (hasLaps) {
        this._setText('lapV', this.lapVal, `${clamp(h.lap || 1, 1, h.laps)}/${h.laps}`);
      }
      this._setShow('progShow', this.progWrap, hasProg);
      if (hasProg) {
        const pct = Math.round(clamp(h.progress || 0, 0, 1) * 100);
        const pctStr = `${pct}%`;
        this._setText('progPct', this.progPct, pctStr);
        if (this._cache.progW !== pctStr) {
          this._cache.progW = pctStr;
          this.progFill.style.width = pctStr;
        }
      }

      // Lista de classificação
      const list = h.standings;
      const hasList = Array.isArray(list) && list.length > 1 && h.mode !== 'livre' && h.mode !== 'arrancada';
      this._setShow('standShow', this.standingsEl, hasList);
      if (hasList) {
        const count = Math.min(MAX_STANDINGS, list.length);
        for (let i = 0; i < MAX_STANDINGS; i++) {
          const r = this._standRows[i];
          if (i < count) {
            const it = list[i];
            if (!r.vis) { r.vis = true; r.row.hidden = false; }
            const pStr = `${it.pos ?? (i + 1)}º`;
            const nStr = it.name || '—';
            let gStr = '';
            if (it.out) gStr = 'FORA';
            else if (it.finished) gStr = 'FIM';
            else if (it.pos === 1 || i === 0) gStr = 'LÍDER';
            else if (it.gap != null && Number.isFinite(it.gap)) {
              const sg = it.gap >= 0 ? '+' : '−';
              gStr = `${sg}${Math.abs(it.gap).toFixed(2).replace('.', ',')} s`;
            }
            const cls = `h-st-row${it.isPlayer ? ' me' : ''}${it.out ? ' out' : ''}`;
            if (r.p !== pStr) { r.p = pStr; r.rPos.textContent = pStr; }
            if (r.n !== nStr) { r.n = nStr; r.rNam.textContent = nStr; }
            if (r.g !== gStr) { r.g = gStr; r.rGap.textContent = gStr; }
            if (r.cls !== cls) { r.cls = cls; r.row.className = cls; }
          } else if (r.vis) {
            r.vis = false;
            r.row.hidden = true;
          }
        }
      }
    }

    // 2. Canto superior direito: tempos
    const showTime = !hideDriveUi && h.mode !== 'livre';
    this._setShow('timeShow', this.timeBox, showTime);
    if (showTime) {
      const tVal = fmtTime(hasLaps && h.lapTime != null ? h.lapTime : h.time);
      this._setText('timeLbl', this.timeLbl, hasLaps ? 'VOLTA' : 'TEMPO');
      this._setText('timeVal', this.timeVal, tVal);

      const hasBest = h.bestLap != null && h.bestLap > 0;
      this._setShow('bestShow', this.bestRow, hasBest);
      if (hasBest) this._setText('bestVal', this.bestVal, fmtTime(h.bestLap));

      const hasLast = h.lastLap != null && h.lastLap > 0;
      this._setShow('lastShow', this.lastRow, hasLast);
      if (hasLast) this._setText('lastVal', this.lastVal, fmtTime(h.lastLap));
    }

    // 3. Minimapa (esconde na intro e na arrancada)
    const showMap = !hideDriveUi && !!h.map && h.mode !== 'arrancada';
    this._setShow('mapShow', this.bl, showMap);
    if (showMap) {
      const net = this.app?.world?.network || null;
      if (net && net !== this.minimap.net) this.minimap.setNetwork(net);
      const mo = this._mapOpts;
      mo.speed = h.speed || 0;
      mo.rotate = this.app?.settings?.minimapRotate !== false;
      mo.time = this._time;
      mo.policeHot = !!(h.police && (h.police.state === 'perseguicao' || h.police.state === 'esfriamento'));
      this.minimap.draw(dt, h.map, mo);
    }

    // 4. Conta-giros assinatura (esconde só na intro)
    const showTacho = !hideDriveUi;
    this._setShow('tachoShow', this.br, showTacho);
    if (showTacho) {
      const to = this._tachoOpts;
      to.units = this.app?.settings?.units === 'mph' ? 'mph' : 'kmh';
      to.dragWindow = h.drag?.window || null;
      this.tacho.draw(dt, h, to);
    }

    // 5. Painéis por modo
    this._modeCtx.app = this.app;
    this._modeCtx.net = this.app?.world?.network || null;
    this.modes.update(dt, h, this._modeCtx);

    // 6. Sobreposições (contagem, alertas, intro, fila de mensagens, telas finais)
    this._ovCtx.app = this.app;
    this.overlays.update(dt, h, this._ovCtx);
  }

  dispose() {
    if (typeof window !== 'undefined') window.removeEventListener('resize', this._onResize);
    this.minimap.dispose();
    this.tacho.dispose();
    this.modes.dispose();
    this.overlays.dispose();
    this.touch.dispose();
    this.layer.remove();
  }
}
