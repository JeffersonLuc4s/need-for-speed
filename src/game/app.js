// Aplicação: carrega tudo, guarda o estado global, roda o laço principal e liga sessão, vídeo, áudio e interface.
import { bus } from '../core/bus.js';
import { RNG, hashString } from '../core/rng.js';
import { Input } from '../core/input.js';
import { Renderer } from '../gfx/renderer.js';
import { Camera } from '../gfx/camera.js';
import { VehicleFX } from '../gfx/vehiclefx.js';
import { World } from '../world/world.js';
import { paintTextures } from '../world/textures/index.js';
import { TEX_SIZE } from '../world/texnames.js';
import { CarVisual, preloadCars } from '../cars/carvisual.js';
import { Showroom } from '../cars/showroom.js';
import { CARS, defaultCustom } from '../cars/catalog.js';
import { createSession } from '../modes/session.js';
import { EVENTS } from '../career/events.js';
import { Career } from '../career/career.js';
import { Profile, loadSettings, saveSettings } from '../career/profile.js';
import { AudioEngine } from '../audio/audio.js';
import { UI } from '../ui/ui.js';
import { Hud } from '../ui/hud.js';
import { CameraRig } from './camerarig.js';

const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));
const END_WAIT = 4.5;              // s entre o fim da prova e a tela de resultado
const VISUAL_TTL = 4;              // s que o modelo de um veículo sumido fica em cache
const DRAW_DIST = 620;             // m
const MUSIC = { drift: 'drift', arrancada: 'arrancada', fuga: 'perseguicao', livre: 'livre' };
const DEMOS = [
  { route: 'demo-orla', mode: 'sprint', env: 'noite', car: 'ryu' }, { route: 'demo-centro', mode: 'circuito', env: 'noite_chuva', car: 'kitsune' }, { route: 'demo-serra', mode: 'sprint', env: 'entardecer', car: 'adler' },
];
const DEMO_ROUTES = {
  'demo-orla': { name: '', waypoints: [[-2420, 1445], [560, 1440], [1810, 1160]] }, 'demo-centro': { name: '', waypoints: [[100, 110], [520, 110], [520, -700], [100, -700]], closed: true }, 'demo-serra': { name: '', waypoints: [[-1500, -430], [-1400, -1930], [-700, -1180]] },
};

/** Texto do HUD para o que a carreira registrou no modo livre (emblema, recorde de radar, zona de drift). */
const foundText = g => {
  const cash = g.cash ? ' · +R$ ' + g.cash.toLocaleString('pt-BR') : '';
  if (g.type === 'emblema') return 'EMBLEMA ' + g.count + '/' + g.total + ' · ' + g.name + cash;
  if (g.type === 'radar') return (g.beaten ? 'RADAR BATIDO · ' : 'NOVO RECORDE · ') + g.speed + ' KM/H' + cash;
  return (g.beaten ? 'ZONA DOMINADA · ' : 'MELHOR DRIFT · ') + (g.score || 0).toLocaleString('pt-BR') + ' PTS' + cash;
};

export class App {
  Profile = Profile;               // a tela de vagas lê, exporta e importa por aqui
  constructor({ canvas, uiRoot, hudRoot, onFatal }) {
    this.canvas = canvas; this.onFatal = onFatal; this.bus = bus; this.settings = loadSettings();
    this.profile = null; this.career = null; this.session = null; this.world = null; this.showroom = null; this.event = null;
    this.state = 'inicio';         // inicio | demo | garagem | corrida
    this.paused = false; this.time = 0; this.fade = 1; this.fadeTo = 0; this.endT = 0; this.attempt = 0; this.demoI = 0;
    this.visuals = new Map(); this.fxItems = []; this.view = { speed: 0, nitro: 0, damage: 0, fade: 0, focus: null };
    this.input = new Input(window, this.settings); this.audio = new AudioEngine(this.settings);
    this.ui = new UI(uiRoot, this); this.hud = new Hud(hudRoot, this); this.frame = this.frame.bind(this);
    // O navegador só libera som depois de um gesto, e o controle não conta como gesto: tenta em todos até conseguir.
    const wake = () => { this.audio.unlock(); if (this.audio.unlocked && this.audio.ctx?.state === 'running') for (const t of ['pointerdown', 'keydown', 'touchend']) removeEventListener(t, wake, true); };
    for (const t of ['pointerdown', 'keydown', 'touchend']) addEventListener(t, wake, true);
  }

  // ---------- carga ----------
  async boot() {
    const ui = this.ui, step = (p, label) => ui.loading(p, label);
    ui.show('carregando', {}); step(0, 'Ligando a ignição'); await nextFrame();
    const r = this.renderer = new Renderer(this.canvas, this._videoOpts());
    r.onContextLost = () => this.onFatal('A placa de vídeo reiniciou', 'O navegador perdeu o contexto gráfico. Seu progresso está salvo: recarregue para continuar.');
    this.camera = new Camera(); this.rig = new CameraRig(this.camera); this.fx = new VehicleFX(r); this._applyCamera();
    step(.04, 'Traçando as ruas'); await nextFrame();
    this.world = World.create(); step(.22, 'Pintando a cidade'); await nextFrame();
    r.setWorldTextures(await paintTextures(p => step(.22 + p * .28, 'Pintando a cidade')), TEX_SIZE); await nextFrame();
    await this.world.buildMeshes(r, p => step(.5 + p * .32, 'Erguendo Porto Rubro')); r.setLamps(this.world.lamps);
    step(.84, 'Acendendo a garagem'); await nextFrame();
    this.showroom = new Showroom(r); await this.showroom.load();
    // Tráfego e viaturas entram em cena no meio da corrida: ficam prontos (e em memória) desde já, para não engasgar.
    const crowd = CARS.filter(c => c.role !== 'player'); this.crowd = []; for (let i = 0; i < crowd.length; i++) { step(.84 + .08 * i / crowd.length, 'Enchendo as ruas'); this.crowd.push(...preloadCars(r, [crowd[i].id])); await nextFrame(); }
    step(.92, 'Aquecendo os pneus'); await nextFrame(); await r.warmup?.(); step(1, 'Pronto');
    addEventListener('visibilitychange', () => this._visibility()); addEventListener('blur', () => { if (this._driving()) this.pause(); });
    addEventListener('resize', () => r.resize()); addEventListener('pagehide', () => this.save());
    this._startDemo(); this.last = performance.now(); requestAnimationFrame(this.frame); ui.show('abertura', {});
  }
  _videoOpts() { const s = this.settings; return { quality: s.quality, scale: s.scale, retro: s.retro, motionBlur: s.motionBlur }; }
  _applyCamera() { const s = this.settings, g = this.rig; g.mode = s.camera || 'perto'; g.baseFov = s.fov; g.shakeScale = s.shake; }
  _visibility() { if (document.hidden) { if (this._driving()) this.pause(); this.save(); this.audio.suspend(); } else this.audio.resume(); }
  _driving() { return this.state === 'corrida' && !this.paused && !!this.session && this.session.state !== 'terminado' && this.session.state !== 'pego'; }

  // ---------- perfis e configurações ----------
  newGame(slot, name) { this._useProfile(Profile.create(slot, name)); this.career.trigger?.('inicio'); this.goGarage(); }
  loadGame(slot) { const p = Profile.load(slot); if (!p) { this.ui.toast('Esta vaga não pôde ser lida.', 'erro'); return false; } this._useProfile(p); this.goGarage(); return true; }
  deleteGame(slot) { Profile.delete(slot); if (this.profile?.slot === slot) { this.profile = null; this.career = null; } }
  _useProfile(p) { this.profile = p; this.career = new Career(p); this.bus.emit('perfil', p); }
  save() { this.profile?.save(); }
  applySettings(partial) {
    Object.assign(this.settings, partial); const s = this.settings; saveSettings(s);
    if (['quality', 'scale', 'retro', 'motionBlur'].some(k => k in partial)) this.renderer?.setQuality(this._videoOpts());
    this.audio.setVolumes({ master: s.volMaster, music: s.volMusic, sfx: s.volSfx, engine: s.volEngine }); if (this.rig) this._applyCamera();
    const p = this.session?.vehicles[0]; if (p && this.state === 'corrida') this._assist(p); this.bus.emit('config', partial);
  }
  _assist(v) { const s = this.settings; v.autoGear = s.autoGear; v.assist.steer = s.steerAssist; v.assist.abs = s.abs; v.assist.tc = s.tc; }

  // ---------- navegação entre cenas ----------
  goTitle() { this.save(); this._endSession(); this._startDemo(); this.hud.hide(); this.ui.show('titulo', {}); this.audio.music.play('menu'); }
  /** Garagem: pano de fundo de toda a carreira fora da pista. */
  goGarage(screen = 'central', params = {}) {
    this.input.releaseAll(); this._endSession(); this.state = 'garagem'; this.paused = false; this.hud.hide(); this._cut(); const c = this.career.car; this.showroom.setStage('garagem'); this.showroom.setCar(c.carId, c.custom); this.showroom.focus('geral');
    this.audio.music.play('garagem'); this.ui.clearHistory?.();
    // replace: a pausa ou o resultado da prova que acabou não podem ficar no histórico, senão "Voltar" reabre uma corrida que não existe mais
    const open = () => this.ui.show(screen, { ...params, replace: true }); if (!this._story(open)) open();
  }
  /** Mostra as cenas pendentes em sequência e então chama `then`. → true se havia alguma. */
  _story(then) {
    const scene = this.career.nextStory(); if (!scene) return false;
    this.audio.music.play('historia'); this.ui.show('historia', { scene, onEnd: () => { if (!this._story(then)) { this.audio.music.play(this.state === 'corrida' ? this._musicFor() : 'garagem'); then(); } } }); return true;
  }
  async freeroam(params = {}) { await this._begin({ id: 'livre', name: 'Porto Rubro', mode: 'livre', route: null, laps: 1, env: params.env || this._freeEnv(), opponents: [], traffic: .55, police: 0, goal: {}, rewards: {} }, params); }
  _freeEnv() { const l = ['noite', 'entardecer', 'noite_chuva', 'noite', 'amanhecer', 'nublado']; return l[(this.profile.stats.freeRides = (this.profile.stats.freeRides || 0) + 1) % l.length]; }
  async startEvent(id) { const ev = EVENTS.find(e => e.id === id); if (!ev) throw new Error('evento inexistente: ' + id); this.attempt = 0; await this._begin(ev); }
  async restart() { this.attempt++; await this._begin(this.event); }
  /** Sai da pista. to: 'eventos' (lista de provas) | 'central' (garagem) | 'livre' (cidade). */
  quitEvent(to = this.event && this.event.mode !== 'livre' ? 'eventos' : 'central') { this.save(); this._leave(to); }
  _leave(to) { if (to !== 'livre') { this.goGarage(to); return; } const go = () => this.freeroam(); if (!this._story(go)) go(); }
  pause() { if (!this._driving()) return; this.paused = true; this.hud.setPaused(true); this.audio.music.setIntensity(0); this._open('pausa', { event: this.event }); }
  resume() { this.paused = false; this.ui.hide(); this.hud.setPaused(false); this.last = performance.now(); }
  setGps(x, z, label) { this.session?.setGps?.(x, z, label); }

  // ---------- sessões ----------
  async _begin(ev, extra = {}) {
    if (this._loading) return; this._loading = true;
    try {
      this.ui.show('carregando', { event: ev }); this.ui.loading(.3, ev.name); this.hud.hide(); await nextFrame(); await nextFrame();
      this._endSession(); const s = this._create(ev, { player: this.career.playerSetup(), markers: ev.mode === 'livre' ? this._markers() : null, ...extra }); this.session = s; this.event = ev; this._assist(s.vehicles[0]);
      this.renderer.setEnvironment(s.env); this.ui.loading(.7, ev.name); await nextFrame(); for (const v of s.vehicles) this._visual(v);
      this.audio.bank?.getCar(s.vehicles[0].carId);   // sintetiza o motor agora, não no primeiro quadro da corrida
      this.state = 'corrida'; this.paused = false; this.endT = 0; this.rig.clearCinematic(); this.rig.snap(); if (s.state === 'intro') this.rig.setCinematic('largada', { session: s, route: s.route });
      this._cut(); this.ui.hide(); this.hud.show(ev.mode); this.audio.music.play(this._musicFor()); this.last = performance.now(); this.bus.emit('sessao', s);
    } finally { this._loading = false; }
  }
  _create(event, opts) { return createSession({ world: this.world, event, difficulty: this.settings.difficulty, seed: hashString(event.id + ':' + this.attempt), profileStats: this.profile?.stats, ...opts }); }
  _markers() { const c = this.career, out = []; for (const ch of c.chapters()) if (ch.unlocked) for (const id of [...ch.events, ...ch.boss]) { const st = c.status(id); if (st !== 'bloqueado') out.push({ id, status: st, event: EVENTS.find(e => e.id === id) }); } return [...out, ...(c.mapMarkers?.() || [])]; }
  _musicFor() { const e = this.event; return e.boss ? 'chefe' : MUSIC[e.mode] || 'corrida'; }
  _endSession() {
    if (this.session) { this.session.dispose(); this.session = null; } for (const o of this.visuals.values()) o.visual.dispose(); this.visuals.clear(); this.fxItems.length = 0; this.fx?.clear(); this.rig?.clearCinematic();
  }
  _startDemo() {
    this._endSession(); const d = DEMOS[this.demoI++ % DEMOS.length], rng = new RNG(this.demoI * 77), cars = rng.shuffle(['corisco', 'kaze', 'bandeirante', 'falke', 'fulmine', 'imperador', 'kaminari']);
    const ev = { id: 'demo', name: '', mode: d.mode, route: DEMO_ROUTES[d.route], laps: 2, env: d.env, traffic: .35, police: 0, goal: {}, rewards: {}, opponents: cars.slice(0, 4).map((carId, i) => ({ name: 'Rival ' + (i + 1), carId, skill: .8, upg: 2, aggression: .5 })) };
    this.session = this._create(ev, { autopilot: true, player: { carId: d.car, upgrades: {}, custom: defaultCustom(d.car), name: '', perf: 0 } }); this.session.skipIntro(); this.event = ev; this.state = 'demo'; this.paused = false;
    this.renderer.setEnvironment(this.session.env); this.rig.snap(); this.demoT = 0; this._cut();
  }
  _cut() { this.fade = 1; this.fadeTo = 0; }
  /** Abre uma tela a partir da pista. Solta as teclas antes: sem isso a mesma tecla que abriu já seria lida pela tela nova. */
  _open(name, params) { this.input.releaseAll(); this.ui.show(name, params); }

  // ---------- fim de prova ----------
  _finish() {
    const s = this.session, res = s.result; this.hud.hide(); const gain = this.career.complete(res); this.save();
    this.state = 'corrida'; this.paused = true; this.audio.music.play(res.win ? 'vitoria' : 'derrota'); this._open('resultado', { result: res, gain, event: this.event, canRestart: true });
  }
  /** Botões de saída da tela de resultado; sem destino, segue a carreira. */
  finishResults(to = this.event?.boss ? 'central' : 'eventos') { this._leave(to); }

  /** Avisos vindos da sessão: HUD, sons e carreira. */
  _sessionEvents() {
    const s = this.session, A = this.audio;
    for (const e of s.drain()) {
      if (this.state === 'corrida') this.hud.notify(e);
      if (this.state !== 'corrida') continue;
      switch (e.type) {
        case 'countdown': A.play('countdown'); this.rig.clearCinematic(); break;
        case 'go': A.play('go'); break;
        case 'lap': A.play('lap'); break;
        case 'checkpoint': A.play('checkpoint'); break;
        case 'finish': A.play(s.result?.win ?? e.pos === 1 ? 'win' : 'lose'); this.rig.setCinematic('chegada', { vehicle: s.vehicles[0] }); break;
        case 'radar': A.play('radar_flash'); break;
        case 'drift': A.play('drift_bank'); break;
        case 'busted': A.play('busted'); this.rig.setCinematic('pego', { vehicle: s.vehicles[0] }); if (s.mode === 'livre') this._pursuitEnd('pego'); break;
        case 'evaded': A.play('evaded'); if (s.mode === 'livre') this._pursuitEnd('escapou'); break;
        case 'radio': A.play('radio_open'); break;
        case 'enter': this._enter(e); return;
      }
    }
  }
  _pursuitEnd(how) { const g = this.career.pursuit({ ...this.session.police.stats, heat: this.session.police.peak ?? this.session.police.heat }, how); if (g) this.hud.notify({ type: 'pursuit-end', how, gain: g }); this.save(); }
  /** Jogador aceitou um convite no modo livre: loja, oficina, garagem ou evento. */
  _enter(e) { this.save(); if (e.kind === 'evento') this.startEvent(e.id); else this.goGarage({ dealer: 'loja', shop: 'preparacao', garage: 'central' }[e.poi] || 'central'); }

  // ---------- laço ----------
  frame(t) {
    requestAnimationFrame(this.frame); const dt = Math.min(.1, Math.max(0, (t - this.last) / 1000)); this.last = t; this.time += dt; if (document.hidden) return;
    this.input.update(dt); this.fade += (this.fadeTo - this.fade) * (1 - Math.exp(-dt * 6)); this.view.fade = this.fade < .01 ? 0 : this.fade;
    const s = this.session, live = s && !this.paused && this.state !== 'garagem';
    if (live) this._step(s, dt);
    if (this.session && this.state !== 'garagem') this._draw(this.session, live ? dt : 0); else if (this.state === 'garagem' && this.ui.backdrop !== 'nada') { this.showroom.update(dt); this.showroom.render(dt); }
    this.audio.update(dt, { camera: this.camera, player: s && this.state === 'corrida' ? s.vehicles[0] : null, vehicles: s ? s.allVehicles() : null, police: s?.police, env: this.renderer.env, session: s, paused: !live || this.state === 'demo' });
    if (s) for (const v of s.allVehicles()) v.events.length = 0;
    this.ui.update(dt);
  }
  _step(s, dt) {
    const I = this.input, racing = this.state === 'corrida'; s.update(dt, I.controls); this._sessionEvents(); if (this.session !== s) return;
    this.world.update(dt, this.time, this.camera);
    if (!racing) { this.demoT += dt; if (this.demoT > 45 || s.state === 'terminado') { this.fadeTo = 1; if (this.fade > .97) this._startDemo(); } return; }
    if (this.profile) this.profile.stats.playTime = (this.profile.stats.playTime || 0) + dt;
    if (s.state === 'terminado' || s.state === 'pego') { if (s.mode !== 'livre' && s.result) { this.endT += dt; if (this.endT > END_WAIT || (this.endT > 1.2 && I.pressed('accept'))) this._finish(); } return; }
    if (I.pressed('pause')) { this.pause(); return; } if (I.pressed('camera')) { this.rig.cycle(); this.settings.camera = this.rig.mode; saveSettings(this.settings); this.audio.play('camera'); }
    if (s.state === 'intro' && I.pressed('accept')) s.skipIntro(); if (I.pressed('reset')) s.resetPlayer(); if (I.pressed('horn')) this.audio.play('horn', { pos: s.vehicles[0].pos });
    if (s.mode === 'livre' && I.pressed('accept')) { s.accept(); this._sessionEvents(); if (this.session !== s || this.state !== 'corrida') return; }
    if (this.career?.freeTick) { const got = this.career.freeTick(s.vehicles[0], dt, s.mode !== 'livre'); if (got) { for (const g of got) this.hud.notify({ type: 'milestone', text: foundText(g) }); this.audio.play('checkpoint'); this.save(); } }
    if (I.pressed('map') && s.mode === 'livre') { this.paused = true; this._open('mapa', { session: s, live: true }); }
    for (const e of s.vehicles[0].events) if (e.type === 'hit' && !e.scrape && e.impulse > 3) { this.rig.shake(Math.min(1, e.impulse / 16)); if (this.settings.vibration) I.vibrate(Math.min(1, e.impulse / 18), .4, 140); }
    if (s.police) { const hot = s.police.state === 'perseguicao' || s.police.state === 'esfriamento'; if (hot !== this._hot) { this._hot = hot; if (s.mode === 'livre' || s.mode === 'fuga') this.audio.music.play(hot ? 'perseguicao' : this._musicFor()); } if (hot) this.audio.music.setIntensity(Math.min(1, s.police.heat / 5 + .25)); }
    else this.audio.music.setIntensity(Math.min(1, .35 + s.vehicles[0].speedKmh / 320 + (s.racers[0]?.pos <= 2 ? .15 : 0)));
  }
  _visual(v) {
    let o = this.visuals.get(v.id); if (!o) { const racer = this.session.racers.find(r => r.vehicle === v); o = { visual: new CarVisual(this.renderer, v.carId, racer?.custom || v.custom || defaultCustom(v.carId)), item: null, opts: { lights: 0, brake: false, reverse: false, siren: 0, nitro: false, time: 0, distance: 0, hideBody: false }, seen: 0 }; o.item = { vehicle: v, visual: o.visual }; this.visuals.set(v.id, o); } return o;
  }
  _draw(s, dt) {
    const p = s.vehicles[0], cam = this.camera, env = this.renderer.env, racing = this.state === 'corrida'; this.renderer.resize();
    if (!racing && dt) this.rig.setCinematic('orbita', { vehicle: p, t: this.demoT }); if (dt || !racing) this.rig.update(dt, p, this.world, this.input.controls);
    this.fxItems.length = 0; const lights = Math.min(1, env.night * 1.6 + (env.rain || 0) * .6), first = racing && !this.rig.cinematic && (this.rig.mode === 'capo' || this.rig.mode === 'parachoque');
    for (const v of s.allVehicles()) {
      const dx = v.pos[0] - cam.pos[0], dz = v.pos[2] - cam.pos[2], d = Math.hypot(dx, dz); if (d > DRAW_DIST) continue; const o = this._visual(v), q = o.opts; o.seen = this.time;
      q.lights = lights; q.brake = v.controls.brake > .1 && v.gear >= 0; q.reverse = v.gear < 0; q.siren = v.siren ?? 0; q.nitro = v.nitroActive; q.time = this.time; q.distance = d; q.hideBody = first && v === p; o.visual.draw(v, q); this.fxItems.push(o.item);
    }
    for (const [id, o] of this.visuals) if (this.time - o.seen > VISUAL_TTL && o.item.vehicle !== p) { o.visual.dispose(); this.visuals.delete(id); }
    this.fx.update(dt, this.fxItems, this.world, env);
    const V = this.view, blur = this.settings.motionBlur ? 1 : 0; V.speed = Math.min(1, p.speedKmh / 330) * blur; V.nitro = p.nitroActive ? blur : 0; V.damage = p.damage;
    this.renderer.render(cam, dt, V);
    if (racing && !this.paused) {
      const h = s.hud(), c = h.map.checkpoint; this.hud.update(dt, h);
      if (c && !c.line && (s.state === 'correndo' || s.state === 'contagem')) this.world.setCheckpoint(c.x, c.y, c.z, c.yaw, c.half); else this.world.setCheckpoint(null); // na linha de chegada já existe o portal
    }
  }
}
