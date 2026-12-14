# terra: relatório da rodada de acabamento

| Item | Antes | Depois |
|---|---|---|
| Largada `c00-e01`, jogo inteiro | 405 draws, 999 mil triângulos | 140 draws, 369 mil |
| Néon / ponte (modo livre) | 300 e 922 mil / 188 e 339 mil | 166 e 529 mil / 93 e 213 mil |
| Cópia do piso urbano (cidade) | 216 mil triângulos | não é mais gerada |
| Barreiras | colisor invisível | painéis de setas no sentido da prova, luzes correndo, portais LARGADA e CHEGADA; tudo sai em `clearBarriers` |
| `groundAt` | 0,33 µs | 0,30 a 0,33 µs |

- **`tools/check-world.mjs`**: 290 mil pontos nas vias e 60 mil no mapa; maior desnível 2,4 cm, sem buracos, terreno na pista nem colisor em via aberta. Corrigido: parapeito do anel que barrava quem passa por baixo na Av. República Norte, relevo até 30 cm diferente da física fora das vias, queda dentro do túnel para quem anda no morro acima dele.
- **Versão de longe**: além de 640 m, ladrilhos de 800 m viram uma malha simples (91 mil triângulos no mapa todo). Comparada em 6 vistas, sem diferença visível.
- **Túneis**: muros de ala em rampa, moldura de concreto no arco, marcador pequeno no lugar das placas laranja.
- **Orla**: calçadão conta como calçada e areia como areia em `groundAt`. **Asfalto**: mais grão, trincas e remendos. Saíram 10 postes que furavam viadutos.
- **Testes**: `check`, `check-city`, `test-ai corridas` e `test-modes` sem falhas. `--eventos`: 150 de 150 chegam ao fim; vitórias do piloto automático 99 → 96; 125 provas iguais e 25 com outro tempo ou posição (a maioria até 5%; as fugas `c04-e09` e `c11-e06` variam mais). O resultado depende da ordem em que o teste roda: `c11-e06` perde na lista completa e vence sozinha, com o tempo de antes (242,3 s).

**Pendente**: texturas acima de 25 ms: `asphalt` 47, `marks` 49, `road_signs` 46, `sidewalk_wave` 39. A Av. República Norte passa sob o anel com só 4 m de vão (cota de `network.js`; as vigas ficaram mais rasas ali).
**Não testado**: ninguém dirigiu; a leitura das setas a 250 km/h foi julgada só por imagem parada, a cerca de 100 m. Desempenho em notebook real, zebras do autódromo e cotovelos da serra um a um também não foram conferidos.

**Pedidos**
- modos: ninguém chama `world.setCheckpoint(x, y, z, yaw, half)`. Ao trocar de posto: `const o = track.at(track.checkpoints[r.prog.cp]); world.setCheckpoint(o.x, o.y, o.z, Math.atan2(-o.tx, -o.tz), o.half)`; `setCheckpoint(null)` tira.
- cidade: pode apagar `_paving()` e `pave()` de `city.js`; os pátios de `_pad()` continuam necessários.
- gfx: a faixa branca vaza em pontilhado através do parapeito visto de lado (fator 2 do `polygonOffset` dos decalques); -0,5 deve bastar. O asfalto ainda recebe manchas grandes do ruído de 67 m no shader.
