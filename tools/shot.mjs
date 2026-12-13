// Captura de tela de uma página do projeto com WebGL real.
// node tools/shot.mjs <url-relativa> <saida.png> [--size 1280x720] [--wait "expr js"] [--eval "js"] [--delay ms] [--keys "KeyW:2000,ArrowLeft:300"] [--mobile] [--dpr 1] [--logs] [--timeout ms]
// --eval roda depois do --wait; --keys mantém cada tecla pelo tempo dado (sequencial; use + para simultâneas: "KeyW+KeyD:800").
import { Browser } from './lib/browser.mjs';
const argv = process.argv.slice(2); const opt = {}; const pos = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) { const k = argv[i].slice(2); opt[k] = (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) ? true : argv[++i]; } else pos.push(argv[i]); }
if (pos.length < 2) { console.log('uso: node tools/shot.mjs <url> <saida.png> [opções]'); process.exit(1); }
const [w, h] = String(opt.size || '1280x720').split('x').map(Number);
const b = await Browser.launch(); let code = 0;
try {
  const p = await b.newPage({ width: w, height: h, dpr: Number(opt.dpr || 1), mobile: !!opt.mobile });
  await p.goto(pos[0]);
  try {
    await p.waitFor(opt.wait || 'window.__ready === true', Number(opt.timeout || 60000));
    if (opt.eval) { const r = await p.eval(opt.eval); if (r !== undefined) console.log('eval →', typeof r === 'object' ? JSON.stringify(r) : r); }
    if (opt.keys) for (const step of opt.keys.split(',')) {
      const [ks, ms] = step.split(':'); const codes = ks.split('+');
      for (const c of codes) await p.keyDown(c); await p.sleep(Number(ms || 80)); for (const c of codes) await p.keyUp(c); await p.sleep(40);
    }
    await p.sleep(Number(opt.delay || 300));
  } catch (e) { console.error(String(e.message)); code = 2; }
  await p.screenshot(pos[1]); console.log('captura:', pos[1]);
  if (opt.logs) console.log(p.logs.slice(-40).join('\n'));
  if (p.errors.length) { console.error('ERROS NO CONSOLE:\n' + [...new Set(p.errors)].slice(0, 12).join('\n')); code ||= 3; }
} finally { await b.close(); }
process.exit(code);
