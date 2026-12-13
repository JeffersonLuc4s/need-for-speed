// Renderiza os PNGs de PWA, Apple Touch Icon e imagem social (1200×630) via Chrome headless.
// Uso: node tools/make-icons.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Browser } from './lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets');

const b = await Browser.launch({ gpu: false, serve: true, root: ROOT });
try {
  const page = await b.newPage({ width: 512, height: 512, dpr: 1 });

  async function renderShot(name, w, h, query) {
    await page.resize(w, h, 1, false);
    await page.goto(`dev/marca-render.html?mode=${query}`);
    await page.waitFor('window.__ready === true', 15000);
    await page.screenshot(path.join(OUT, name));
    console.log(`ok: assets/${name} (${w}x${h})`);
  }

  await renderShot('icon-512.png', 512, 512, 'icon');
  await renderShot('icon-192.png', 192, 192, 'icon');
  await renderShot('icon-maskable-512.png', 512, 512, 'maskable');
  await renderShot('apple-touch-icon.png', 180, 180, 'icon');
  await renderShot('social.png', 1200, 630, 'social');

  if (page.errors.length) {
    console.error('Erros no console:', page.errors);
    process.exitCode = 1;
  }
} finally {
  await b.close();
}
