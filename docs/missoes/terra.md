Você é o agente **terra** do jogo CORTE DE GIRO, na rodada de acabamento. Leia primeiro `docs/notas/base.md`, `docs/notas/terra.md` e, em `docs/ARQUITETURA.md`, as regras gerais e a parte do mundo.

**Seus arquivos:** `src/world/{world,terrain,roads,structures,barriers}.js`, `src/world/textures/ground.js`, `dev/terra*.html`, `tools/check-world.mjs`.

Já existem e estão bons: relevo, pistas, junções, túneis, Ponte Rubra, postes, semáforos e sinalização.

## O que falta, em ordem
1. **`barriers.js` não existe.** `world.setBarriers(route)` só cria colisores invisíveis: o jogador bate no nada. Crie as setas luminosas nos braços fechados, o portal de largada e o de chegada, e o marcador do próximo posto (`world.setCheckpoint(x, y, z, yaw, half)`, com `null` para tirar). Precisam ser legíveis a 250 km/h, de dia e de noite, e sumir por inteiro em `clearBarriers`. Mantenha a assinatura e o retorno atuais de `setBarriers`, porque `src/modes/session.js` depende deles. Ninguém chama `setCheckpoint` ainda: descreva a chamada no relatório.
2. **`tools/check-world.mjs` não existe.** Percorra arestas e junções comparando `groundAt` com a malha desenhada: diferença de até 3 cm na pista, sem buracos, sem terreno acima da pista e sem colisor atravessando via aberta. Corrija o que ele acusar.
3. **Bocas de túnel:** o emboque está em degraus, com placas laranja lisas.
4. **Asfalto de dia** parece borrado em manchas grandes: mais grão, trincas e remendos.
5. Confira por captura as alças do anel, os cotovelos da serra, a orla e o viaduto por baixo, procurando frestas e superfícies piscando.
6. **Peso para notebook:** só terreno, pistas e estruturas dão 315 draws e 758 mil triângulos na largada de `c00-e01`. Faça versões simples de longe e use `maxDist`, sem buracos nem saltos visíveis. Meta para a cena inteira: 300 draws e 700 mil triângulos.
7. **Piso urbano:** a cidade desenha uma cópia de 216 mil triângulos só para trocar o material das quadras. Veja o pedido em `docs/notas/cidade-relatorio.md` e descreva no relatório o que ela pode apagar.
8. **Orla:** superfície de areia e calçadão ao sul da Beira-Mar em `groundAt`.

## Regras desta rodada
- O jogo já roda inteiro: `node tools/serve.mjs 8090` e abra `http://127.0.0.1:8090/index.html?dev=1` (`window.app` no console; ex.: `app.newGame(0,'Teste')`, `app.startEvent('c00-e01')`, `app.freeroam()`). Não o quebre: grave em passos pequenos que funcionem.
- Arquivos de outros donos: modos (`src/modes`), carreira (`src/career`), carros (`src/cars`), IA (`src/ai`, em edição agora), cidade (`src/world/{city,buildings,signs}.js` e `textures/{facades,signage,surfaces,paint,index}.js`) e base (`src/game/app.js`, `index.html`, `src/main.js`). **Não edite esses arquivos.** Defeito neles vai para o relatório.
- Capturas: `node tools/shot.mjs` (opções no cabeçalho). No máximo um navegador de teste aberto por vez e poucos processos pesados: o computador já travou.
- Não use git. No fim, `node tools/check.mjs` precisa dar 0 problemas.
- Grave o relatório em `docs/notas/terra-relatorio.md` (até 25 linhas): o que mudou, números antes e depois, o que ficou pendente e pedidos a outros donos.
