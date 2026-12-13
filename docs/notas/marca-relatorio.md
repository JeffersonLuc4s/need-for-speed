# Relatório final — agente marca (CORTE DE GIRO)

## O que foi entregue
- **Fontes originais (Node puro → TrueType/WOFF 1.0)** geradas por `tools/make-font.mjs` (`tools/font/{woff,display-glyphs,texto-glyphs,geometry}.mjs`) e declaradas em `css/fonts.css`:
  - `assets/fonts/giro-display.woff` (94 glifos, 380 pares de kerning, 6,3 KB): itálica 12°, condensada, pesada, chanfros diagonais de conta-giros, numerais tabulares fixos (520u), cobertura completa A–Z (minúsculas mapeadas), 0–9, acentos PT-BR (`ÁÀÂÃÉÊÍÓÔÕÚÜÇ`), pontuação e símbolos (`.,:;!?'"()[]/\-–—−+×%$#&@*=<>ºª°…•·‹›→←↑↓↻★`).
  - `assets/fonts/giro-texto.woff` (133 glifos, 29 pares de kerning, 7,1 KB): reta, semi-condensada, peso regular/médio, x-height generoso (540/1000), maiúsculas/minúsculas + acentos PT-BR + numerais tabulares. Validada visualmente a 13 px e 16 px no Chrome com boa legibilidade.
- **Logo** (`src/ui/logo.js`): `logoSVG({ variant: 'completo'|'curto'|'marca', mono })` retorna string SVG legível de 120 px a tela cheia; `animateLogo(el)` anima o ponteiro até o corte de giro respeitando `prefers-reduced-motion` e retorna `stop()`. Re-exporta `icon` e `ICON_NAMES`.
- **Ícones** (`assets/icons.js`, 52 ícones 24×24 `currentColor`): 11 modos, 7 climas/horários, 8 categorias de preparação (`UPGRADES`), 10 peças visuais (com aliases EN/PT), 16 ícones de UI geral.
- **Retratos** (`assets/portraits.js`): `portrait(id, mood, opts)` retorna SVG determinístico estilo capa de jogo 2004 (iluminação lateral bicolor, tons variados, expressões `neutro|serio|provocacao|raiva|sorriso|surpresa|tenso|derrota|vitoria|oculto`).
- **Favicon, PWA e Social** (`tools/make-icons.mjs` + `dev/marca-render.html`): `assets/favicon.svg`, `assets/site.webmanifest`, `assets/icon-192.png`, `assets/icon-512.png`, `assets/icon-maskable-512.png`, `assets/apple-touch-icon.png`, `assets/social.png` (1200×630).

## Verificação
- Bancada `dev/marca.html` inspecionada visualmente no Chrome: `document.fonts.check` positivo para ambas as fontes, zero erros/avisos OTS no console, contornos limpos, numerais perfeitamente alinhados, logo `mono` e olhos dos retratos corrigidos e re-verificados.
- `src/ui/logo.js`, `assets/icons.js` e `assets/portraits.js` importam limpos no Node sem DOM/GL.

## Limitações e pedidos a outros donos
- **menus**: `src/ui/screens/inicio.js` e `src/ui/widgets.js` ainda usam `wordmark` textual e `portrait` em silhueta próprios; podem passar a usar `logoSVG`/`animateLogo` (`src/ui/logo.js`), `icon` (`assets/icons.js`) e `portrait` (`assets/portraits.js`) quando desejarem.
- **carreira**: `src/career/{rivals,story}.js` ainda não existiam na entrega; `portrait(id, mood)` já gera rostos distintos e consistentes para qualquer `id` do elenco e suporta `opts.color` para combinar com a cor de cada rival.
- **hud**: pode usar `Giro Display` diretamente para velocímetro/cronômetro (dígitos 0–9 têm avanço fixo).
