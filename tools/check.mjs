// Verificações estáticas: node tools/check.mjs — importa cada módulo no Node e confere as regras da seção 1 de docs/ARQUITETURA.md.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = readdirSync(path.join(ROOT, 'src'), { recursive: true }).map(f => path.join(ROOT, 'src', f)).filter(f => f.endsWith('.js'));
let bad = 0; const fail = (f, m) => { bad++; console.log(`✗ ${path.relative(ROOT, f)}: ${m}`); };
for (const f of files) {
  const src = readFileSync(f, 'utf8'), code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
  if (/export\s+default|export\s+\*/.test(code)) fail(f, 'export default / export * não permitido');
  if (/[^.\w]import\s*\(/.test(code)) fail(f, 'import() dinâmico não permitido');
  if (/\bconsole\.log\(/.test(code)) fail(f, 'console.log esquecido');
  if (/https?:\/\/(?!www\.w3\.org|127\.0\.0\.1|localhost)/.test(code)) fail(f, 'URL externa');
  if (/^src.(world|physics|ai|modes|career)/.test(path.relative(ROOT, f)) && /Math\.random\(/.test(code)) fail(f, 'Math.random em código determinístico');
  for (const m of code.matchAll(/from\s*['"](\.[^'"]+)['"]/g)) if (!existsSync(path.resolve(path.dirname(f), m[1]))) fail(f, `import inexistente: ${m[1]}`);
  try { await import(pathToFileURL(f).href); } catch (e) { fail(f, `não importa no Node: ${e.message.split('\n')[0]}`); }
}
console.log(`${files.length} módulos, ${bad} problema(s)`); process.exit(bad ? 1 : 0);
