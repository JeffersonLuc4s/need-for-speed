Você é o agente **gfx** do jogo CORTE DE GIRO, na rodada de acabamento. Leia primeiro `docs/notas/base.md`, `docs/notas/gfx.md`, `docs/notas/terra.md` e, em `docs/ARQUITETURA.md`, as regras gerais, a direção de arte e a parte do renderizador.

**Seus arquivos:** `src/gfx/**` e `dev/gfx*.html`. Mantenha a API pública: todos dependem dela.

Já existem e estão bonitos: HDR, bloom, reflexo no molhado, chuva, céu, postes, sombras, pintura e partículas.

## O que falta, em ordem
1. **Mar visto do alto** mostra listras e repetição evidentes (`dev/drive.html?env=entardecer&cam=700,60,1560,1150,30,1190`). Misture escalas e direções de onda, e suavize com a distância.
2. **Grama** verde e saturada demais sob os postes, à noite.
3. **Desempenho para notebook.** Na largada de `c00-e01` medi 467 draws e 1,49 milhão de triângulos visíveis, e 613 draws e 2,06 milhões somando sombra e reflexo. A cidade está cortando a parte dela; você corta as passadas de sombra e reflexo (distância, tamanho na tela, objetos que não contribuem) e confirma que `baixa`, `media`, `alta` e `ultra` têm custos claramente diferentes. Meça com `app.renderer.stats`.
4. **Resolução dinâmica** (`autoScale`): confira se baixa e sobe sem ficar oscilando.
5. **Perda de contexto gráfico:** force com `WEBGL_lose_context` e confirme que `onContextLost` é chamado, sem erro em cascata.
6. **Estabilidade em movimento:** capture sequências e procure cintilação, sombras tremendo e superfícies piscando. Confira também o modo retrô.
7. Percorra os 7 ambientes em dois lugares e acerte exposição e cor. Os carros precisam continuar legíveis à noite.

## Regras desta rodada
- O jogo já roda inteiro: `node tools/serve.mjs 8090` e abra `http://127.0.0.1:8090/index.html?dev=1` (`window.app` no console; ex.: `app.newGame(0,'Teste')`, `app.startEvent('c00-e01')`, `app.freeroam()`). Não o quebre: grave em passos pequenos que funcionem.
- Arquivos de outros donos: modos (`src/modes`), carreira (`src/career`), carros (`src/cars`), IA (`src/ai`, em edição agora), cidade (`src/world/{city,buildings,signs}.js` e `textures/{facades,signage,surfaces,paint,index}.js`) e base (`src/game/app.js`, `index.html`, `src/main.js`). **Não edite esses arquivos.** Defeito neles vai para o relatório.
- Capturas: `node tools/shot.mjs` (opções no cabeçalho). No máximo um navegador de teste aberto por vez e poucos processos pesados: o computador já travou.
- Não use git. No fim, `node tools/check.mjs` precisa dar 0 problemas.
- Grave o relatório em `docs/notas/gfx-relatorio.md` (até 25 linhas): o que mudou, números antes e depois, o que ficou pendente e pedidos a outros donos.
