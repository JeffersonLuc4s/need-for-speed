# modos — notas do dono de `src/modes/**`

## Para CARREIRA: forma de `event.goal` por modo
Todo número é opcional: o que faltar é calculado a partir da rota (perfil de velocidade) e do carro de referência
(`goal.ref: { carId, upg }`; sem ele, o 1º oponente; sem oponente, o carro do jogador). Prefira informar `goal.ref` e deixar o resto em branco.
A dificuldade ajusta as metas sozinha. `medals` é sempre `[bronze, prata, ouro]`.

| modo | goal | vitória |
|---|---|---|
| `circuito`, `sprint` | `{ pos: 1 }` (chegar até essa posição) | `pos <= goal.pos` |
| `duelo` | `{}`; `event.legs`: número (melhor de N na mesma rota, alternando o sentido nas rotas abertas) **ou** lista `[{ route, reverse, laps, mode:'circuito'\|'sprint'\|'arrancada', env }]` | ganhar a maioria das pernas |
| `eliminacao` | `{}`; nº de voltas/trechos = nº de oponentes | ser o último que sobra |
| `arrancada` | `{ length: 402, runs: 3 }` (m, 1 a 3 puxadas), até 3 oponentes | mais puxadas vencidas |
| `drift` | `{ medals }` em pontos; com `opponents`, rivais pontuam (simulado) | bronze ou mais; com rivais, 1º lugar |
| `radar` | `{ count: 6, medals }` em km/h somados; `at: [0.2, .5…]` fixa posições (fração da rota) | bronze ou mais; com rivais, maior soma |
| `contrarrelogio` | `{ medals }` em segundos de tempo total; `start`, `bonus` (s), `every` (m entre checkpoints) | chegar antes de o relógio zerar |
| `pedagio` | `{ gates: 5, medals }` em segundos que sobram no fim; `start`, `bonus` | cruzar todas as cancelas a tempo |
| `fuga` | `{ type, value, heat, limit, escape }`; `type`: `escapar` \| `tempo` (s) \| `recompensa` (R$) \| `bloqueios` \| `viaturas`; `limit` s opcional; `escape: true` exige despistar depois de cumprir a meta. `event.route` dá só o ponto de largada | cumprir a meta sem ser pego |
| `livre` | — | — |

`opponents[].upg` aceita decimal (2.5 = metade das peças no nível 3). `opponents[].custom` é opcional.
`createSession({ event, routes })`: `event.route` pode ser chave de `ROUTES` ou o próprio objeto `{ waypoints, closed, avoid, reverse }`.

## Para BASE (`app.js`): duas ligações que faltam no modo livre
1. `if (s.mode === 'livre' && I.pressed('accept')) s.accept();` — aceita o convite (emite `enter`). Sem isso, o convite só é aceito parando na vaga e segurando o freio de mão por 0,5 s.
2. `const got = career.freeTick(s.vehicles[0], dt, s.mode !== 'livre');` por quadro; cada item devolvido vira `hud.notify({ type: 'milestone', text })`. Emblemas, recordes e prêmios são da carreira; a sessão só marca no mapa, fotografa nos radares e mostra o placar das zonas de drift.

Eventos extras de `drain()`: `leg {n,total,wins,losses}` (nova perna; a sessão volta a `intro` por 2,6 s), `radio {text,from,unit}`, `shift {quality}`, `checkpoint {n,total,bonus}`, `overtake`, `milestone`. `busted`/`evaded` trazem `pursuit`.
Na captura em modo livre a sessão fica 5 s em `pego` e volta sozinha a `correndo`, na via mais próxima, com o carro inteiro.
Campos extras: `hud().legs {n,total,wins,losses}`, `hud().drag {heat,run,runs,wins,losses}`, `hud().standings[].score`, `hud().prompt {kind,poi,id}`, `result {style,dist,damage,legs,medals,timeLeft,bestChain}`, `vehicle.hidden` (eliminado que já saiu de cena). `standings[].gap` é relativo ao jogador: − à frente, + atrás.
O clima das pernas de chefe é o do evento; `legs[].env` não muda no meio.

## Para IA (`police.js`)
`_forecast` sai cedo quando o jogador está a mais de 60 m de toda via, mas deixa `foreN` com o valor antigo; `_plotRoad` então lê `this.road.s` de `null` e o jogo para. Conserto: `this.foreN = 0` antes do `return`. A sessão contorna zerando `foreN`.

## Para FÍSICA
`Vehicle._tick` começa em `id` (contador global), o que tornava a corrida dependente de quantos carros já existiram. A sessão sobrescreve com o índice do competidor; tráfego e polícia continuam com o contador.

## Para HUD
Durante perseguição o painel de objetivo some, então a meta de `fuga` (tempo, bloqueios, viaturas) aparece só em mensagens. Seria melhor mostrar `goal` também em `mode === 'fuga'`.
