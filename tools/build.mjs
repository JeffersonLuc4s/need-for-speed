// Gera dist/: versão de produção (arquivos com hash + service worker) e dist/corte-de-giro.html (arquivo único que abre até por file://).
// Uso: node tools/build.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIST = path.join(ROOT, 'dist');
const read = f => readFileSync(path.join(ROOT, f), 'utf8'), hash = s => createHash('sha256').update(s).digest('hex').slice(0, 10);
const kb = s => (Buffer.byteLength(s) / 1024).toFixed(0) + ' KB', gz = s => (gzipSync(s).length / 1024).toFixed(0) + ' KB gzip';

// ---------- JavaScript: junta os módulos ES em um único escopo por módulo ----------
const mods = new Map(), order = [];
const IMPORT = /^[ \t]*import\s*(?:\{([^}]*)\}|\*\s*as\s+(\w+))?\s*(?:from\s*)?['"](\.[^'"]+)['"];?/gm;
const names = s => s.split(',').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(/\s+as\s+/); return [a.trim(), (b || a).trim()]; });

function load(file, stack = []) {
  if (stack.includes(file)) throw new Error('dependência circular:\n  ' + [...stack.slice(stack.indexOf(file)), file].map(f => path.relative(ROOT, f)).join('\n  → '));
  if (mods.has(file)) return mods.get(file);
  let src = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/;[ \t]*(?=(?:export|import)[ \t]+(?:const|class|function|async|\{|\*))/g, ';\n');
  const rel = path.relative(ROOT, file).replaceAll('\\', '/'), exp = [], deps = [], dep = spec => { const d = path.resolve(path.dirname(file), spec); deps.push(d); load(d, [...stack, file]); return mods.get(d).id; };
  src = src.replace(/^[ \t]*export\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"];?/gm, (_, n, s) => { const id = dep(s); names(n).forEach(([a, b]) => exp.push([`${id}.${a}`, b])); return ''; });
  src = src.replace(IMPORT, (_, n, star, s) => { const id = dep(s); return star ? `const ${star} = ${id};` : n ? `const { ${names(n).map(([a, b]) => a === b ? a : `${a}: ${b}`).join(', ')} } = ${id};` : ''; });
  if (/^[ \t]*export\s+let\b/m.test(src)) throw new Error(`${rel}: "export let" não é suportado pelo empacotador`);
  src = src.replace(/^([ \t]*)export\s+((?:async\s+)?(?:const|class|function\*?)\s+)(\{[^}]*\}|\w+)/gm, (_, sp, kw, n) => { if (n[0] === '{') names(n.slice(1, -1)).forEach(([, b]) => exp.push([b, b])); else exp.push([n, n]); return sp + kw + n; });
  // export const A = 1, B = 2;  → captura os nomes adicionais declarados no mesmo comando
  src = src.replace(/^[ \t]*export\s*\{([^}]*)\};?/gm, (_, n) => { names(n).forEach(([a, b]) => exp.push([a, b])); return ''; });
  if (/^[ \t]*(export|import)\s/m.test(src)) throw new Error(`${rel}: import/export não reconhecido: ${src.match(/^[ \t]*(export|import)\s.*$/m)[0].slice(0, 120)}`);
  const m = { id: '__' + rel.replace(/^src\//, '').replace(/\.js$/, '').replace(/\W/g, '_'), rel, src, exp }; mods.set(file, m); order.push(m); return m;
}
/** export const A = …, B = …: o regex só vê A. Confere contra o módulo real importado no Node. */
async function completeExports() {
  for (const [file, m] of mods) {
    if (m.rel === 'src/main.js') continue;
    const real = Object.keys(await import('file:///' + file.replaceAll('\\', '/'))), have = new Set(m.exp.map(e => e[1]));
    for (const n of real) if (!have.has(n)) m.exp.push([n, n]);
  }
}

/** Remove comentários e indentação sem tocar em strings, templates e regex. */
export function strip(js) {
  let out = '', i = 0; const n = js.length, tpl = []; let prev = '';
  const regexOk = () => /(^|[=(,;:!&|?{}\[+\-*%~^<>\n]|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|new))\s*$/.test(out.slice(-24)) || !out;
  while (i < n) {
    const c = js[i], d = js[i + 1];
    if (c === '/' && d === '/') { while (i < n && js[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = js.indexOf('*/', i + 2); if (js.slice(i, e).includes('\n')) out += '\n'; i = e + 2; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (js[j] !== c) j += js[j] === '\\' ? 2 : 1; out += js.slice(i, j + 1); i = j + 1; continue; }
    if (c === '`' || (c === '}' && tpl.length && tpl[tpl.length - 1] === 0)) { // início de template ou volta de ${}
      if (c === '}') tpl.pop(); let j = i + 1; while (j < n && js[j] !== '`' && !(js[j] === '$' && js[j + 1] === '{')) j += js[j] === '\\' ? 2 : 1;
      if (js[j] === '`') { out += js.slice(i, j + 1); i = j + 1; } else { out += js.slice(i, j + 2); i = j + 2; tpl.push(0); } continue;
    }
    if (tpl.length) { if (c === '{') tpl[tpl.length - 1]++; else if (c === '}') tpl[tpl.length - 1]--; }
    if (c === '/' && regexOk()) { let j = i + 1, cls = false; while (js[j] !== '/' || cls) { if (js[j] === '\\') j++; else if (js[j] === '[') cls = true; else if (js[j] === ']') cls = false; j++; } j++; while (/[a-z]/.test(js[j])) j++; out += js.slice(i, j); i = j; continue; }
    if (c === '\n') { out = out.replace(/[ \t]+$/, ''); if (!out.endsWith('\n')) out += '\n'; i++; while (js[i] === ' ' || js[i] === '\t') i++; continue; }
    out += c; i++;
  }
  return out.trim() + '\n';
}

load(path.join(ROOT, 'src/main.js')); await completeExports();
const js = '(() => {\n"use strict";\n' + order.map(m => `const ${m.id} = (() => {\n${strip(m.src)}${m.exp.length ? `return { ${[...new Map(m.exp.map(e => [e[1], e[0]]))].map(([b, a]) => a === b ? a : `${b}: ${a}`).join(', ')} };\n` : ''}})();\n`).join('') + '})();\n';

new vm.Script(js, { filename: 'jogo.js' }); // recusa saída com erro de sintaxe antes de gravar

// ---------- CSS ----------
const html = read('index.html');
const cssFiles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => m[1]);
const MIME = { '.woff': 'font/woff', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const dataUri = f => `data:${MIME[path.extname(f)]};base64,${readFileSync(f).toString('base64')}`;
const minCss = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n').replace(/\n+/g, '\n').trim();
const cssAs = fn => cssFiles.map(f => minCss(read(f)).replace(/url\((['"]?)(?!data:|#)([^'")]+)\1\)/g, (_, q, u) => `url("${fn(path.join(ROOT, path.dirname(f), u.split(/[?#]/)[0]))}")`)).join('\n');

// ---------- saída ----------
rmSync(DIST, { recursive: true, force: true }); mkdirSync(path.join(DIST, 'assets'), { recursive: true });
const copied = []; const copy = (abs, name = path.basename(abs)) => { const ext = path.extname(name), out = `assets/${name.slice(0, -ext.length)}.${hash(readFileSync(abs))}${ext}`; if (!copied.includes(out)) { copyFileSync(abs, path.join(DIST, out)); copied.push(out); } return out; };
const css = cssAs(abs => path.basename(copy(abs))), cssName = `assets/jogo.${hash(css)}.css`, jsName = `assets/jogo.${hash(js)}.js`;
writeFileSync(path.join(DIST, cssName), css); writeFileSync(path.join(DIST, jsName), js);
const DEV = /[ \t]*<!-- dev -->[\s\S]*?<!-- \/dev -->\n?/g, body = html.replace(DEV, '').replace(/[ \t]*<link rel="stylesheet"[^>]*>\n/g, '').replace(/[ \t]*<script type="module"[^>]*><\/script>\n/g, '');
const stat = ['favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'social.png'].filter(f => existsSync(path.join(ROOT, 'assets', f)));
for (const f of stat) copyFileSync(path.join(ROOT, 'assets', f), path.join(DIST, 'assets', f));
if (existsSync(path.join(ROOT, 'assets/site.webmanifest'))) copyFileSync(path.join(ROOT, 'assets/site.webmanifest'), path.join(DIST, 'assets/site.webmanifest'));
const page = body.replace('</head>', `  <link rel="stylesheet" href="${cssName}">\n  <script defer src="${jsName}"></script>\n  <script>if('serviceWorker'in navigator&&location.protocol==='https:')addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));</script>\n</head>`);
writeFileSync(path.join(DIST, 'index.html'), page);
const files = ['./', cssName, jsName, ...copied, ...stat.filter(f => f !== 'social.png').map(f => 'assets/' + f), ...(existsSync(path.join(DIST, 'assets/site.webmanifest')) ? ['assets/site.webmanifest'] : [])];
writeFileSync(path.join(DIST, 'sw.js'), `// Cache offline. A versão muda a cada build.
const CACHE = 'corte-de-giro-${hash(js + css + page)}', FILES = ${JSON.stringify(files)};
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('corte-de-giro-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put('./', c)); return r; }).catch(() => caches.match('./')));
  else e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
`);
// arquivo único
const single = body.replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>\n?/g, '').replace(/(<link rel="icon"[^>]*href=")([^"]+)"/, (_, a, f) => `${a}${existsSync(path.join(ROOT, f)) ? dataUri(path.join(ROOT, f)) : ''}"`)
  .replace('</head>', () => `<style>${cssAs(dataUri)}</style>\n</head>`).replace('</body>', () => `<script>${js.replaceAll('</script', '<\\/script')}</script>\n</body>`);
writeFileSync(path.join(DIST, 'corte-de-giro.html'), single); writeFileSync(path.join(DIST, '.nojekyll'), '');
console.log(`${order.length} módulos\njs  ${kb(js)} (${gz(js)})\ncss ${kb(css)} (${gz(css)})\narquivo único ${kb(single)} (${gz(single)})\ndist/: ${readdirSync(path.join(DIST, 'assets')).length} arquivos em assets/`);
