# Relatório final — modos

## O que existe (`src/modes/`)
`session.js` (motor comum, HUD, eventos), `rules.js`/`race.js` (base, circuito, sprint), `progress.js` (progresso com portões contra atalho), `eliminacao`, `duelo` (pernas), `arrancada`, `drift`, `radar`, `relogio` (contrarrelógio e pedágio), `fuga`, `livre`, `open` (GPS e passeio do piloto), `bonus` (fina, vácuo, salto, drift), `drifting` (placar), `tuning` (dificuldade, metas automáticas).

## Testes (Node, um processo)
- `node tools/test-modes.mjs`: **38 de 38**. Todos os modos até o resultado, transições de estado, HUD sem NaN, medalhas, zero colisor vazado; jogador parado, fora do mapa, água, atalho, contramão, pausa longa, saída no meio, grades de 1 a 12 carros, duas provas iguais com a mesma semente, arrancada e drift pelos controles do jogador, rádio, perseguição longe das vias.
- `node tools/test-modes.mjs --eventos`: **os 150 eventos reais chegam ao resultado**, sem erro. Filtro opcional: `--eventos c07` ou `--eventos fuga`.
- Custo: 0,64 ms por quadro com 8 carros, tráfego cheio e polícia nível 5 (meta: 4 ms). Pior média entre os eventos: 0,34 ms.
- `dev/modos.html` (renderizador + `hud()` cru): circuito, livre e arrancada capturados e conferidos.

## Vitórias do piloto automático
Perícia 0,72, dificuldade normal, **uma tentativa por evento**, com o carro do rival mais forte (nos modos de meta, o carro de `goal.ref`):
radar 11/11 · drift 13/13 · contrarrelógio 13/13 · pedágio 10/10 · arrancada 10/12 · duelo e chefes 14/22 · fuga 5/10 · eliminação 5/12 · circuito 6/25 · sprint 6/22.

## Limites
- "O jogador mediano vence em 1 a 3 tentativas" **não está provado**: nenhuma pessoa jogou, e o piloto só fez uma tentativa. Circuito e sprint dos capítulos finais são os pontos a vigiar (rivais 0,74 a 0,87 contra piloto 0,72).
- Drift com piloto automático é simulado pela perícia; o 13/13 não prova que as medalhas são justas. O placar real foi testado só com derrapagem forçada (765 pontos), e as faixas são estimativa: precisam de teste com gente.
- Nas fugas do c08 em diante o piloto foi pego em todas as 4; não sei se uma pessoa passa.
- São 24 emblemas (os da carreira), não 40: mantive uma lista só. Saltos rendem bônus e recorde em `career.freeTick`, sem rampas marcadas.
- Checkpoints, radares e emblemas não têm modelo 3D; aparecem só no mapa e no HUD.

## Pedidos
Ver `docs/notas/modos.md`: base (`accept()` e `freeTick` no livre), IA (queda em `police.js` com o jogador longe das vias, já contornada), física (`_tick`), HUD (objetivo durante a fuga).
