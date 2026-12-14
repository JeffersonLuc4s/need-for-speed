# Relatório final — telas (menus e HUD), rodada de acabamento

## O que mudou
- `src/ui/hud/fim.js` (novo): um só lugar decide como cada prova termina. Faixa final do HUD e tela de resultado usam o mesmo texto. Prova sem rivais (contrarrelógio, pedágio, radar, drift, fuga) mostra meta, valor alcançado e degraus de medalha, sem colocação.
- `src/ui/hud/modes.js`, `css/hud.css`: painéis do topo em uma coluna (`.h-topc`); meta e drift, bairro e drift não se cobrem mais. No modo livre o drift só aparece com sequência em andamento. Na fuga, meta, progresso e tempo restante ficam visíveis durante a perseguição.
- `src/ui/hud/overlays.js`: a faixa final sai de cena quando começa a perna seguinte do duelo e quando o jogador volta à rua no modo livre.
- `src/ui/hud.js`, `tacho.js`: sem "1º/1" em prova solo; painéis somem no fim e na apresentação; DANO e MAN longe da velocidade.
- `screens/eventos.js`: resultado sem "melhor volta 0:00"; ícones de modo e clima; botão de largar sempre à vista; lista legível sobre o carro.
- `screens/central.js`: Nova Ronda com confirmação; ícones; título longo em uma linha.
- `screens/mapa.js`: nomes dos bairros com contorno, desviando de marcadores; cores próprias para chefe, radar e emblema; a tecla do mapa também fecha.

## Verificação
- Jogo real em 1280×720 e 844×390: 11 telas só com teclado e só com controle, foco sempre visível, volta correta, 0 erros no console.
- Vitória e derrota em contrarrelógio, drift, fuga; derrota em radar; vitória em pedágio, circuito e chefe de duas pernas.
- Extremos: nome de 14 letras, R$ 8.765.432, capítulo 12 completo, Nova Ronda.

## Pendente
- Nada que impeça jogar. Toque em aparelho físico não foi testado, só a emulação de tamanho.
