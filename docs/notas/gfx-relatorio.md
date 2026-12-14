# Relatório final — agente gfx (rodada de acabamento)

## O que mudou
- **Mar (`src/gfx/shaders/world.js`)**: `KIND.WATER` agora combina 4 escalas e direções rotacionadas (211 m, 83 m, 29 m, 8,7 m) com leve domain warp e atenuação progressiva por distância, eliminando listras/repetição vistos do alto.
- **Grama à noite (`src/gfx/shaders/world.js`)**: dessaturação e contenção do verde da grama (`k.x`) proporcionais a `NIGHT` e resposta reduzida da luz de postes no `KIND.TERRAIN` (×0,66), evitando grama verde-néon sob postes.
- **Desempenho e qualidades (`src/gfx/quality.js`, `shadows.js`, `post.js`, `renderer.js`)**: cortes por distância/tamanho aparente (`shadowDist`, `shadowCut`, `reflectDist`, `reflectSmall`, `envDist`, `envStep`, `drawDist`, `small`), remoção de cutouts/partículas no reflexo em `media` e cascatas reduzidas em `baixa`/`media`.
- **Resolução dinâmica (`src/gfx/renderer.js`)**: `_autoScale` com EMA por `dt`, histerese (16,6 / 11,2 ms com GPU timer; 19,5 / 16,9 ms sem timer) e cooldown crescente (`upCool` 5→12 s) para evitar oscilação.
- **Perda de contexto (`src/gfx/renderer.js`)**: proteção contra `this.lost`/`gl.isContextLost()` em `render`, `resize`, `setQuality`, `setLamps`, `setWorldTextures`, `updateTexture` e `deleteTexture`; `onContextLost('contextlost')` testado com `WEBGL_lose_context` sem erros em cascata.
- **Carros à noite (`src/gfx/shaders/model.js`)**: reforço sutil de luz do céu dependente de `NIGHT` e ângulo rasante (`1 - nv`) para manter a carroceria legível entre postes.

## Números antes e depois (`c00-e01`, 1280×720, `app.renderer.stats`)
- **Antes (rodada anterior)**: 467 draws / 1,49 M tris principais; 613 draws / 2,06 M tris totais.
- **Depois (média 18 quadros em regime permanente)**:
  - `baixa` (960×540): **82 draws / 183k tris** (total **97 draws / 219k tris**, CPU 0,78 ms)
  - `media` (1152×648): **96 draws / 281k tris** (total **157 draws / 439k tris**, CPU 1,03 ms)
  - `alta` (1280×720): **119 draws / 351k tris** (total **205 draws / 584k tris**, CPU 1,02 ms, GPU 4,47 ms)
  - `ultra` (1280×720): **140 draws / 369k tris** (total **265 draws / 718k tris**, CPU 1,18 ms, GPU 4,46 ms)

## Verificações e pendências
- Capturas conferidas: mar visto do alto, grama à noite, modo retrô (640×448), sequência em movimento, 7 ambientes em 2 locais (Centro com carro e Orla/Ponte). `autoScale` validado (desce para 0,8, mantém na zona morta, sobe para 0,9). `WEBGL_lose_context` validado com 0 erros no console. `node tools/check.mjs`: 131 módulos, 0 problemas.
- **Pendente / pedidos a outros donos**: nenhum bloqueio; `dev/drive.html` usa cubo simples como carro de teste (sem `CarVisual`), então a legibilidade dos carros foi validada no jogo inteiro (`index.html?dev=1`).
