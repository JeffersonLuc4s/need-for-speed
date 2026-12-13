# Relatório final — agente HUD

## O que existe
- `src/ui/hud.js` (`Hud`): orquestrador do HUD em corrida (posição, volta/progresso, classificação até 8 nomes, tempos, `hudScale`, zero alocação e zero layout read por quadro, dirty-checking em todo o DOM).
- `src/ui/hud/tacho.js` (`Tachometer`): conta-giros assinatura em canvas 2D com cache estático, faixa vermelha a partir de `redline`, ponteiro com inércia física, marcha cortada a 12°, luz de troca, janela verde de arrancada, velocidade itálica até 999 km/h (ou mph), turbo âmbar, nitro ciano, alerta de dano e tremor/pisca no corte de giro.
- `src/ui/minimap.js` (`Minimap`, `drawCityMap`, `mapProject`, `mapUnproject`, `fitCity`, `drawMarkerIcon`, `MARKER_NAMES`): minimapa em mosaicos 4×4 do `RoadNetwork`, zoom por velocidade, rotação opcional, rota/GPS, checkpoints e ícones (rivais, polícia piscando, bloqueios, eventos, lojas, garagem, postos, radar, destino) + mapa vetorial para a tela `mapa`.
- `src/ui/hud/modes.js` (`ModePanels`): painéis de drift, arrancada (árvore de natal, raias, qualidade da troca), radar (+ flash da foto), pedágio/contrarrelógio (tempo restante e medalhas), fuga/polícia (procura, captura×fuga, recompensa, viaturas, rádio) e livre (convite `prompt` + banner de bairro/rua).
- `src/ui/hud/overlays.js` (`HudOverlays`): contagem 3-2-1-VAI, alertas (contramão, fora da rota, último colocado), fila de mensagens curtas, vinheta de alerta, tarja de intro/chefe e telas finais (`PEGO`, `ESCAPOU`, `ELIMINADO`, chegada).
- `src/ui/touch.js` (`TouchControls`): controles multitoque via Pointer Events (volante deslizante ou setas, auto-acelerador, freio, freio de mão, nitro, marchas manuais, câmera, pausa, aviso de retrato), visíveis apenas quando `input.device === 'toque'`.
- `css/hud.css` e bancada `dev/hud.html` (testa todos os modos, estados, noite/entardecer, extremos, toque e benchmark).

## Como a `app` chama
- `new Hud(hudRoot, app)` → `hud.show(mode)`, `hud.hide()`, `hud.update(dt, session.hud())`, `hud.notify(ev)` (eventos de `session.drain()`), `hud.setPaused(b)`, `hud.dispose()`.
- Lê `app.settings.{hudScale, minimapRotate, units}`, `app.world.network`, `app.input.{device, glyph, setTouch}`, `app.event` e `app.pause()`.

## Verificação e custo medido
- `node tools/check.mjs`: 0 violações nos arquivos de HUD (todos importam no Node sem DOM).
- 15 capturas visuais reais em `1280×720`, `1920×1080`, `2560×1080` e `844×390` (`--mobile` + toque), noite e entardecer, com valores extremos (8 nomes longos, 999 km/h, 1.250.000 pts, 12 viaturas): 0 erros no console e 0 colisões após refinamento.
- Custo medido (média em 600 quadros em `dev/hud.html?bench=1` com cenário extremo): **0,150 ms/quadro** em 1280×720 e **0,143 ms/quadro** em 1920×1080 (orçamento ≤ 0,6 ms).

## Limitações e pedidos a outros donos
- **menus (`src/ui/screens/mapa.js`)**: `drawCityMap` e helpers estão prontos e exportados em `src/ui/minimap.js` conforme `docs/notas/hud.md`; `mapa.js` já funciona de forma autônoma, mas pode passar a importar `drawCityMap` se desejar unificar o estilo.
- **modos (`src/modes/session.js`)**: para a legenda do rádio policial aparecer, emitir `{ type: 'radio', text }` em `session.drain()`; para qualidade de troca na arrancada, emitir `{ type: 'shift', quality }` ou preencher `hud.drag.quality`.
