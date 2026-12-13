# Relatório final — carreira

76 rotas, 150 provas (prólogo com 6 + 12 capítulos de 11 + chefe), 12 rivais, 102 cenas, economia, perfil com 3 vagas e Nova Ronda.
`node tools/check-career.mjs`: 6235 verificações, 0 problemas. `node tools/sim-career.mjs`: a campanha inteira, com a física real, num processo só.

## Horas
| | Total | Faixa pedida |
|---|---|---|
| Percurso principal (8 de 11 provas por capítulo + chefe) | **9h11** | 8h00–9h30 |
| Mínimo (sempre as 8 provas mais curtas) | **8h01** | ≥ 8h00, sem folga |
| 100% | **14h03** | 12h–16h |

De onde sai o 9h11. **Só a pista é medida; o resto são premissas minhas**, declaradas no começo de `sim-career.mjs`:

| Parcela | Tempo | Origem |
|---|---|---|
| Pista, 114 provas | 5h14 | simulado |
| Marcos de perseguição, 12 × 5 min | 1h00 | premissa |
| Menus, garagem e história, 45 s por prova | 1h25 | premissa |
| Repetição, +20% sobre tudo | 1h32 | premissa (na simulação, 17% das tentativas foram repetições: 1h18 de pista nas 150 provas) |

Sem nenhuma repetição, o percurso principal cai para cerca de 7h40, e o mínimo para 6h40. O 100% ainda inclui 75 min estimados de extras e 24 marcos.

## Por capítulo (piloto automático, perícia 0,75, dificuldade normal)
| Cap. | Provas | Vitórias/tentativas | Min. (todas, sem chefe) | Min. (8) | Chefe | Dinheiro no fim | Carro no fim |
|---|---|---|---|---|---|---|---|
| 0 | 6 | 6/6 | 9,1 | 9,1 | – | 4.550 | Pardal |
| 1 | 12 | 12/14 | 29,4 | 21,4 | 4,5 | 12.550 | Civitas |
| 2 | 12 | 12/13 | 27,8 | 20,2 | 5,2 | 39.350 | Civitas |
| 3 | 12 | 12/14 | 27,3 | 19,8 | 4,0 | 39.750 | Corisco |
| 4 | 12 | 12/13 | 26,1 | 19,0 | 4,8 | 63.350 | Corisco |
| 5 | 12 | 12/12 | 32,6 | 23,7 | 5,3 | 42.000 | WRZ Rali |
| 6 | 12 | 12/17 | 25,4 | 18,5 | 4,2 | 140.000 | WRZ Rali |
| 7 | 12 | 12/13 | 29,5 | 21,5 | 3,7 | 68.450 | Kitsune |
| 8 | 12 | 12/15 | 28,2 | 20,5 | 5,2 | 94.400 | Kitsune |
| 9 | 12 | 12/14 | 30,1 | 21,9 | 4,3 | 219.350 | Kitsune |
| 10 | 12 | 12/12 | 28,8 | 20,9 | 4,2 | 165.750 | Fulmine |
| 11 | 12 | 12/18 | 30,0 | 21,8 | 4,7 | 312.300 | Fulmine |
| 12 | 12 | 12/14 | 28,6 | 20,8 | 4,4 | 467.150 | Fulmine |

Maior prova: 7,2 min (chefe do 6, quando vai à terceira perna).

## Dá para terminar?
- Perícia 0,75: todas as 150 provas vencidas em até 5 tentativas.
- Perícia 0,6 (piloto mais fraco): 147 de 150, com 34% de repetição; todos os chefes e o prólogo vencidos. Faltaram `c04-e09`, `c10-e01` e `c12-e02`, que são opcionais (bastam 8 de 11).
- Corrigido na última rodada: fuga do prólogo, que ninguém vencia; corridas do prólogo, perdidas 8 em 8 com o carro original; e os chefes 1, 5, 7, 10, 11 e 12, aliviados porque o piloto fraco, ou mesmo o médio, perdia quase sempre ao chegar neles.
- O piso de perícia dos rivais no `check-career` baixou de 0,3 para 0,2, só no prólogo, para aceitar esse ajuste.

## Limites
- Nenhuma pessoa jogou a campanha; a dificuldade foi medida com piloto automático. O equilíbrio é sensível: 0,5 a 1 nível de peça no chefe vira o resultado.
- **Sobra dinheiro do capítulo 9 em diante** (467 mil no fim). A meta "sem sobra" não foi atingida no trecho final; as trocas de carro saem nos capítulos 1, 3, 5, 7 e 10.
- Depois de cada derrota, o jogador simulado gasta parte do dinheiro em peças. Quem não mexer no carro vai achar mais difícil.
- Os marcos de perseguição não foram jogados na simulação. A pontuação de drift do piloto é simulada.
- As 4 últimas rotas de arrancada foram conferidas só por números, não no desenho.

## Pedidos em aberto
Ver `docs/notas/carreira.md`: botão Nova Ronda (menus) e a guarda de `road` nulo em `_plotRoad` (ia).
