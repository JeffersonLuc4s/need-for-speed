Você é o agente **ia** do jogo CORTE DE GIRO, na rodada de acabamento. Leia primeiro `docs/notas/base.md`, `docs/notas/fisica.md` e, em `docs/ARQUITETURA.md`, as regras gerais e a seção 9.

**Seus arquivos:** `src/ai/**`, `tools/test-ai.mjs`, `dev/ia*`. Nesta rodada você também pode corrigir a função `project` de `src/world/route.js`, se a causa do item 1 estiver nela (avise no relatório).

Já existem e funcionam: rivais, traçado, tráfego, polícia e rádio. Rodam no Node, sem navegador.

## Defeitos medidos em 13/12 (`node tools/test-ai.mjs corridas` e `trafego`)
0. A queda de `police.js` longe das vias (`_forecast`/`_plotRoad`) já foi corrigida pela base. Inclua o caso no ensaio da polícia.
1. **Volta impossível:** na rota `serra` (9,5 km) o melhor fez 0:44,4, e na `morro` (4,3 km) fez 0:26,3, ou 771 e 588 km/h de média. O progresso salta quando a estrada passa perto de si mesma. Um rival venceria o jogador do nada. Descubra se o erro está no ensaio, em `RacerAI` ou em `project`, e corrija. Confira se `src/modes/progress.js` sofre do mesmo mal (só leia e relate).
2. **Rivais presos até o fim do tempo:** `centro_avenidas` (4 de 8 não terminam), `anel_rev` (2) e `contorno` (5). Meta: todos terminam em todas as rotas. Pista boa para achar a causa: em `node tools/test-ai.mjs carros`, com **um carro só**, `caicara`, `corisco` e `kaze` batem 2 vezes em parede na rota do centro e nunca mais saem, enquanto os outros batem nas mesmas paredes e seguem. A ré de recuperação falha nesse caso.
3. **Batidas demais:** `morro` (111 entre carros), `anel_rev` (89), `serra` (88), `terra` (83), e paredes em `anel` (85) e `morro` (64). Reduza pelo menos à metade sem deixar os rivais lentos.
4. **Tráfego no distrito `aero`** engarrafa (98 s de espera) e há sobreposições em `aero` (9) e `serra` (6).
5. **Falta o ensaio da polícia:** `node tools/test-ai.mjs policia` quebra porque a função não existe. Escreva a perseguição simulada nos níveis 1 a 5, medindo tempo até captura, taxa de fuga, unidades ativas e viaturas presas, e ajuste para ser justo: nível 1 fácil de despistar, nível 5 difícil mas possível.

**Não mude o ritmo geral dos rivais em mais de 5%** nas rotas que já funcionam, porque a campanha está sendo calibrada com ele agora.

## Regras desta rodada
- O jogo já roda inteiro: `node tools/serve.mjs 8090` e abra `http://127.0.0.1:8090/index.html?dev=1` (`window.app` no console; ex.: `app.newGame(0,'Teste')`, `app.startEvent('c00-e01')`, `app.freeroam()`). Não o quebre: grave em passos pequenos que funcionem.
- Quem está mexendo ao mesmo tempo em outros arquivos: modos (`src/modes`), carreira (`src/career`), carros (`src/cars`), cidade (`src/world/{city,buildings,signs}.js` e `textures/{facades,signage,surfaces,paint,index}.js`) e base (`src/game/app.js`, `index.html`, `src/main.js`). **Não edite esses arquivos.** Defeito neles vai para o relatório.
- Capturas: `node tools/shot.mjs` (opções no cabeçalho). No máximo um navegador de teste aberto por vez e poucos processos pesados: o computador já travou.
- Não use git. No fim, `node tools/check.mjs` precisa dar 0 problemas.
- Grave o relatório em `docs/notas/ia-relatorio.md` (até 25 linhas): o que mudou, números antes e depois, o que ficou pendente e pedidos a outros donos.
