// Gera as fontes originais do Corte de Giro (WOFF 1.0) em Node puro.
// Uso: node tools/make-font.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWoff } from './font/woff.mjs';
import { buildDisplayFont } from './font/display-glyphs.mjs';
import { buildTextoFont } from './font/texto-glyphs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets/fonts');
mkdirSync(OUT, { recursive: true });

for (const [file, build] of [
  ['giro-display.woff', buildDisplayFont],
  ['giro-texto.woff', buildTextoFont],
]) {
  const t0 = performance.now();
  const font = build();
  const buf = buildWoff(font);
  writeFileSync(path.join(OUT, file), buf);
  console.log(`${file}: ${font.glyphs.length} glifos, ${font.kernPairs.length} pares kern, ${(buf.length / 1024).toFixed(1)} KB (${Math.round(performance.now() - t0)} ms)`);
}
