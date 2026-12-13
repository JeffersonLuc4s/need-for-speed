# Relatório final — agente menus

- **Telas entregues (19/19)** em `src/ui/{ui,widgets}.js`, `src/ui/screens/{dados,inicio,central,eventos,mapa,oficina,visual,sistema}.js` e `css/{base,menus}.css`: `abertura`, `titulo`, `vagas`, `carregando`, `central`, `eventos`, `lista`, `mapa`, `garagem`, `loja`, `preparacao`, `visual`, `historia` (diálogo, rádio, SMS, jornal), `resultado` (com espólio de chefe), `pausa`, `opcoes`, `controles`, `estatisticas`, `creditos`.
- **Bancada**: `dev/menus.html?screen=…&case=padrao|rico|longo|vazio|bloqueado|completo` usa `RoadNetwork`, `buildRoute`, `buildSpec`/`perfIndex`, `PART_OPTIONS`, `Input` e `UI` reais com `app` falsa.
- **Verificação**: 64 capturas em 1280×720, 1920×1080 e 844×390 (`--mobile`) + casos extremos inspecionados visualmente; zero erros no console, zero overflow de página, `node tools/check.mjs` sem alertas em `src/ui/**`. Fluxo completo só com teclado (`abertura → titulo → novo jogo → central → loja → comprar → preparar → visual → eventos → largar`) passou 100% com foco verificado em cada tela.
- **Integração com `app`**:
  - Instanciar `new UI(document.querySelector('#ui'), app)`; chamar `ui.update(dt)` por quadro após `input.update(dt)`.
  - API: `ui.show(tela, params)`, `ui.back()`, `ui.hide()`, `ui.clearHistory()`, `ui.refresh()`, `ui.loading(p, label)`, `ui.toast(texto, kind)`, `ui.current`, `ui.backdrop` (`'demo'|'showroom'|'sessao'|'nada'`).
  - Ações chamadas na `app`: `newGame(slot, name)`, `loadGame(slot)`, `deleteGame(slot)`, `save()`, `goTitle()`, `goGarage(s, p)`, `freeroam()`, `startEvent(id)`, `restart()`, `quitEvent()`, `resume()`, `finishResults()`, `applySettings(partial)`, `setGps(x, z, label)`, além de `app.audio.unlock/play/music`, `app.input.pressed/glyph/bindings/rebind/clearBinding/resetBindings/releaseAll`, `app.showroom.setStage/setCar/setCustom/focus/orbit/zoom/setFrame`, `app.world.network` e `app.career.*` (centralizado em `src/ui/screens/dados.js`).
- **Limitações atuais**:
  - Como `src/career/{profile,story}.js` e `src/ui/minimap.js` ainda não existiam em disco durante a entrega, `dados.js` evita imports diretos para eles: lê vagas via `app.Profile`/`app.slotInfo`/`localStorage`, lê elenco via `app.career.cast`/`scene.cast`, e `mapa.js` renderiza Porto Rubro direto de `world.network` + `mapdata.js`.
  - A marca no título usa tipografia CSS (`wordmark`) até `src/ui/logo.js` (agente `marca`) ser integrado.
- **Pedidos a outros donos** (todos opcionais; nada quebra sem eles):
  - **base (`app.js`)**: expor `app.Profile = Profile` (ou `slotInfo/exportSlot/importSlot`) para `vagas` listar/exportar/importar saves usando o formato oficial do `Profile`.
  - **carreira**: expor `career.cast = CAST` para `lista` e `historia` mostrarem cores/cargos do elenco sem acoplamento de import.
  - **carros**: manter `showroom.setFrame(cx, cy)` para centrar o carro na área livre entre os painéis.
  - **hud**: se desejado posteriormente, `mapa.js` pode trocar seu desenho próprio pelo `drawCityMap` de `src/ui/minimap.js`.
