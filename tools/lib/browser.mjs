// Controle do Chrome/Edge via DevTools Protocol, sem dependências (Node >= 22).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../serve.mjs';

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const KEY = {
  ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Enter: 13, Escape: 27, Space: 32, ShiftLeft: 16, ShiftRight: 16,
  ControlLeft: 17, Tab: 9, Backspace: 8, AltLeft: 18,
};
function keyInfo(code) {
  if (KEY[code]) return { code, vk: KEY[code], key: code === 'Space' ? ' ' : code.replace(/(Left|Right)$/, m => code.startsWith('Arrow') ? m : '') };
  if (/^Key[A-Z]$/.test(code)) return { code, vk: code.charCodeAt(3), key: code[3].toLowerCase(), text: code[3].toLowerCase() };
  if (/^Digit\d$/.test(code)) return { code, vk: code.charCodeAt(5), key: code[5], text: code[5] };
  if (/^F\d+$/.test(code)) return { code, vk: 111 + Number(code.slice(1)), key: code };
  return { code, vk: 0, key: code };
}

export class Page {
  constructor(browser, sessionId) {
    this.b = browser; this.sid = sessionId; this.logs = []; this.errors = []; this.failed = [];
    browser.on(sessionId, (m, p) => {
      if (m === 'Runtime.consoleAPICalled') {
        const text = p.args.map(a => a.value !== undefined ? (typeof a.value === 'object' ? JSON.stringify(a.value) : String(a.value)) : (a.description || a.type)).join(' ');
        this.logs.push(`[${p.type}] ${text}`);
        if (p.type === 'error' || p.type === 'assert') this.errors.push(text);
      } else if (m === 'Runtime.exceptionThrown') {
        const d = p.exceptionDetails;
        this.errors.push(`${d.text} ${d.exception?.description || ''} @ ${d.url || ''}:${d.lineNumber}`);
      } else if (m === 'Log.entryAdded' && p.entry.level === 'error' && !/favicon\.ico/.test(p.entry.url || '')) {
        this.errors.push(`[log] ${p.entry.text} ${p.entry.url || ''}`);
      }
    });
  }
  send(method, params) { return this.b.send(method, params, this.sid); }
  async init(w, h, dpr, mobile) {
    await this.send('Page.enable'); await this.send('Runtime.enable'); await this.send('Log.enable');
    await this.resize(w, h, dpr, mobile);
  }
  async resize(width, height, deviceScaleFactor = 1, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile });
    if (mobile) await this.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }
  async goto(url) {
    if (!/^(https?|file|data|about):/.test(url)) url = `http://127.0.0.1:${this.b.port}/${url.replace(/^\//, '')}`;
    await this.send('Page.navigate', { url }); await sleep(150);
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async waitFor(expr, timeout = 60000) {
    const t0 = Date.now();
    for (;;) {
      const ok = await this.eval(`(()=>{try{return !!(${expr})}catch(e){return false}})()`).catch(() => false);
      if (ok) return true;
      if (Date.now() - t0 > timeout) throw new Error(`timeout (${timeout} ms) esperando: ${expr}\n` + this.errors.slice(0, 8).join('\n'));
      await sleep(100);
    }
  }
  async screenshot(file, clip) {
    const r = await this.send('Page.captureScreenshot', { format: /\.jpe?g$/i.test(file) ? 'jpeg' : 'png', ...( /\.jpe?g$/i.test(file) ? { quality: 88 } : {}), ...(clip ? { clip: { scale: 1, ...clip } } : {}) });
    mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  }
  async keyDown(code) { const k = keyInfo(code); await this.send('Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', code: k.code, key: k.key, windowsVirtualKeyCode: k.vk, ...(k.text ? { text: k.text } : {}) }); }
  async keyUp(code) { const k = keyInfo(code); await this.send('Input.dispatchKeyEvent', { type: 'keyUp', code: k.code, key: k.key, windowsVirtualKeyCode: k.vk }); }
  async press(code, ms = 60) { await this.keyDown(code); await sleep(ms); await this.keyUp(code); await sleep(30); }
  async click(x, y) {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  }
  async clickSel(sel) {
    const p = await this.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    if (!p) throw new Error('seletor não encontrado: ' + sel);
    await this.click(p[0], p[1]);
  }
  sleep(ms) { return sleep(ms); }
}

export class Browser {
  constructor() { this.seq = 0; this.pending = new Map(); this.handlers = new Map(); }
  on(sid, fn) { this.handlers.set(sid, fn); }
  static async launch({ gpu = true, args = [], serve = true, root } = {}) {
    const b = new Browser();
    const exe = CANDIDATES.find(p => existsSync(p));
    if (!exe) throw new Error('Chrome/Edge não encontrado; defina CHROME_PATH');
    if (serve) { b.srv = await startServer(0, root); b.port = b.srv.port; }
    b.profile = mkdtempSync(path.join(os.tmpdir(), 'cdg-chrome-'));
    b.proc = spawn(exe, [
      '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${b.profile}`, '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-background-networking', '--disable-sync', '--disable-component-update', '--mute-audio',
      '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling', '--force-color-profile=srgb',
      ...(gpu ? ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : ['--disable-gpu']),
      ...args, 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'ignore'] });
    const exit = () => b.killSync(); process.once('exit', exit);
    for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => process.exit(1));
    const portFile = path.join(b.profile, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(portFile) || readFileSync(portFile, 'utf8').split('\n').length < 2) {
      if (Date.now() - t0 > 30000) throw new Error('Chrome não abriu a porta de depuração');
      await sleep(50);
    }
    const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split('\n');
    b.ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
    await new Promise((ok, fail) => { b.ws.onopen = ok; b.ws.onerror = () => fail(new Error('falha no websocket CDP')); });
    b.ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id) { const p = b.pending.get(m.id); b.pending.delete(m.id); if (p) m.error ? p[1](new Error(`${p[2]}: ${m.error.message}`)) : p[0](m.result); }
      else b.handlers.get(m.sessionId)?.(m.method, m.params);
    };
    return b;
  }
  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    return new Promise((ok, fail) => { this.pending.set(id, [ok, fail, method]); this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
  }
  async newPage({ width = 1280, height = 720, dpr = 1, mobile = false } = {}) {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const p = new Page(this, sessionId); p.targetId = targetId;
    await p.init(width, height, dpr, mobile);
    return p;
  }
  killSync() {
    if (this.dead) return; this.dead = true;
    try { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(this.proc.pid), '/T', '/F'], { stdio: 'ignore' }); else this.proc.kill('SIGKILL'); } catch {}
    for (let i = 0; i < 10; i++) { try { rmSync(this.profile, { recursive: true, force: true }); break; } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); } }
  }
  async close() {
    try { await Promise.race([this.send('Browser.close'), sleep(1500)]); } catch {}
    this.killSync(); await this.srv?.close();
  }
}
