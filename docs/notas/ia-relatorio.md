# IA: relatório da rodada de acabamento

`test-ai tudo`, `test-modes` e `check` sem falhas. `--eventos`: 150 de 150 chegam ao fim, 99 vitórias do piloto automático antes e depois.

| Item | Antes | Depois | O que mudou |
|---|---|---|---|
| Volta impossível | serra 0:44,4; morro 0:26,3 | 3:49,6; 1:57,8 | `RacerAI` buscava a posição inicial na rota inteira e caía na segunda passagem da estrada pelo mesmo lugar. `project` e `progress.js` não têm o defeito |
| Terminam (de 8) | centro_avenidas 4, anel_rev 6, contorno 3 | 8 em todas as 19 rotas | O traçado não via pontas de barreira dentro da pista (`racingline.js`); quem fica 5 s sem avançar dá ré e volta pelo meio (`racer.js`) |
| `carros` (um só) | 3 não terminavam o centro; todos batiam | 16 terminam, 0 batidas | idem |
| Batidas entre carros | morro 84, anel_rev 89, serra 95, terra 83 | 18, 20, 12, 16 | Após a chegada o rival para em fila antes da barreira |
| Batidas em parede | anel 85, morro 91, contorno 96 | 1, 0, 0 | idem |
| Tráfego `aero`: maior espera | 60 a 92 s | 21 a 28 s | No cruzamento, cede a vez a quem espera há mais de 14 s. Pior dos 8 bairros com 4 sementes: 35 s |
| Sobreposições | aero 3 a 9, serra 6 | 0 e 0 | Quase todas eram carro em viaduto sobre a rua: o ensaio ignorava a altura. Resta 1 caso real na orla |

Ritmo nas rotas que já funcionavam: diferença de até 1 s. As linhas de batidas não contam toques após a chegada, que antes entravam na soma. Contando tudo (paredes + carros, antes e depois): morro 175 e 46, serra 141 e 31, terra 102 e 29, contorno 202 e 65.

**Polícia** (`node tools/test-ai.mjs policia --n 24`): fugas de 5 min, de novato / experiente. Nível 1: 21 e 24 de 24 (35 s); 2: 17 e 24; 3: 5 e 18; 4: 4 e 11; 5: 1 e 4. Antes do ajuste (só 4 fugas por linha) o novato não escapava do nível 1 e ninguém escapava do 5. Viaturas presas: até 1,3% do tempo. Longe das vias: 12 lugares, 0 quedas.
Ajustes em `police.js`: potência e velocidade máxima da viatura proporcionais às do jogador, esfriamento mais curto nos níveis 3 a 5 e mais longo no 1, captura mais lenta (2,6 a 4 s), novo bloqueio em até 7 s quando o jogador desvia do anterior. Nas 10 fugas da campanha com 10 sementes: 78 vitórias em 100 antes, 87 depois, mínimo 7 em 10.

**Pendente:** 26 das 150 provas trocaram de resultado (13 para cada lado) e 21 variaram mais de 5% no tempo; a média por modo, fora fuga e duelo, ficou em até 1,3%. Rivais ainda batem forte no tráfego às vezes (`c06-e01`). `dev/ia.html` não foi feito. Nada foi visto no navegador nem jogado por uma pessoa; o novato é um piloto automático com erros sorteados.

**Pedidos:** base/modos: em rota aberta, afastar a barreira do fim (fica a 70 m da chegada; de 200 km/h são precisos uns 150 m). Carreira: `c07-e09` pede R$ 8.000 e fuga em 390 s, e a mediana é 360 s; sugiro limite de 480 s.
