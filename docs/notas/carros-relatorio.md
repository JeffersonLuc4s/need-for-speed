# Carros e garagem 3D: relatório

27 modelos feitos por código (16 do jogador, 3 viaturas, 8 de tráfego), todos conferidos por captura nas bancadas `dev/carros.html` e `dev/garagem.html`.

## Triângulos e desenhos por carro
Configuração de fábrica, com as quatro rodas. Cada célula traz triângulos / chamadas de desenho. A luz de ré soma 1 desenho quando acesa.

| Carro | Medidas (m) | Cheio (até 35 m) | Médio (35 a 120 m) | Simples (além de 120 m) |
|---|---|---|---|---|
| pardal | 3.81×1.63×1.35 | 15172 / 10 | 5240 / 9 | 1576 / 3 |
| caicara | 4.12×1.60×1.32 | 15158 / 10 | 5600 / 9 | 1532 / 3 |
| civitas | 4.06×1.72×1.36 | 15508 / 10 | 4692 / 9 | 1678 / 3 |
| imperador | 4.61×1.78×1.36 | 15596 / 10 | 5466 / 9 | 1796 / 3 |
| corisco | 4.18×1.82×1.45 | 16214 / 10 | 4876 / 9 | 1884 / 3 |
| kaze | 4.38×1.76×1.27 | 14778 / 10 | 4452 / 9 | 1760 / 3 |
| kaminari | 4.38×1.81×1.42 | 15887 / 10 | 5025 / 9 | 1988 / 3 |
| bandeirante | 4.72×1.99×1.37 | 15892 / 10 | 4806 / 9 | 1636 / 3 |
| ryu | 4.47×1.86×1.27 | 15772 / 10 | 4476 / 9 | 1634 / 3 |
| adler | 4.63×1.92×1.39 | 15544 / 10 | 5022 / 9 | 1840 / 3 |
| kitsune | 4.60×1.90×1.36 | 14912 / 10 | 4794 / 9 | 1968 / 3 |
| falke | 4.22×1.82×1.27 | 14480 / 10 | 4682 / 9 | 1656 / 3 |
| fulmine | 4.52×2.07×1.12 | 14268 / 10 | 4596 / 9 | 1702 / 3 |
| aurelia | 4.43×2.01×1.20 | 15578 / 10 | 4630 / 9 | 1492 / 3 |
| arauto | 4.62×2.08×1.10 | 17054 / 10 | 5638 / 9 | 1974 / 3 |
| fantasma | 4.61×1.89×1.33 | 15695 / 10 | 5241 / 9 | 1950 / 3 |
| pm_sedan | 4.52×1.77×1.48 | 16918 / 12 | 4888 / 11 | 1948 / 5 |
| pm_coupe | 4.72×1.99×1.37 | 16226 / 12 | 5180 / 11 | 1990 / 5 |
| pm_suv | 4.89×2.03×1.86 | 16188 / 12 | 5366 / 11 | 2412 / 5 |
| t_hatch | 3.84×1.70×1.55 | 11740 / 10 | 4072 / 9 | 1486 / 3 |
| t_sedan | 4.52×1.77×1.48 | 13090 / 10 | 4260 / 9 | 1480 / 3 |
| t_taxi | 4.52×1.77×1.48 | 13162 / 10 | 4332 / 9 | 1552 / 3 |
| t_suv | 4.46×1.86×1.68 | 14104 / 10 | 4746 / 9 | 1948 / 3 |
| t_pickup | 5.16×1.84×1.75 | 12188 / 10 | 4694 / 9 | 1970 / 3 |
| t_van | 5.30×1.99×2.25 | 12632 / 10 | 4626 / 9 | 1660 / 3 |
| t_bus | 11.00×2.49×3.00 | 18204 / 10 | 5908 / 9 | 3218 / 3 |
| t_truck | 8.16×2.28×3.20 | 13048 / 10 | 5198 / 9 | 1978 / 3 |

- Garagem com carro: 12 a 17 desenhos e 26 a 34 mil triângulos no quadro (sem contar o reflexo do piso e o cubo de ambiente).
- Construir os três níveis de um modelo leva de 80 a 250 ms na primeira vez. Depois fica em cache e é dividido entre carros iguais.
- A garagem só constrói o nível cheio (`opts.solo`).

## Conteúdo
- Rodas: 17 desenhos, 4 tamanhos, disco e pinça, versão borrada em alta rotação.
- Peças (`PART_OPTIONS`): 6 para-choques dianteiros, 5 traseiros, 6 saias (2 alargadores), 13 aerofólios, 7 capôs, 5 tetos, 7 escapes, 4 retrovisores, 4 alturas, 9 opções de néon, 5 pinturas. A contagem inclui a opção original.
- Vinis: 28 opções (27 desenhos e "Sem vinil") em duas cores; texto legível dos dois lados; placa com o texto do jogador.
- Garagem: palcos `garagem`, `loja` e `lista`; 10 focos; `setFrame` recua a câmera quando a interface ocupa parte da tela; a câmera para antes das paredes.

## Como usar
- `new CarVisual(renderer, carId, custom, { tex, solo })`, `setCustom`, `draw(vehicle, { lights, brake, reverse, siren, time, distance, hideBody })`, `dispose`.
- `preloadCars(renderer, ids)` constrói modelos na tela de carregamento; devolve os visuais, que precisam de `dispose`.
- `carDims(carId)` em `src/cars/models/dims.js` dá as medidas reais, sem GL.
- Viaturas e táxi têm cor e placa próprias na ficha (`color`, `placa`); a cor recebida em `custom` é ignorada neles.
- `dev/carros.html?set=spoiler,rims&car=a,b` mostra uma célula por opção; `dev/garagem.html?cenas=[…]` junta várias cenas numa imagem.

## Pendências e limites
- O nível cheio passa da meta inicial de 4 a 9 mil triângulos (12 a 18 mil). Interior, forro e rodas são o maior peso; é onde cortar se faltar desempenho.
- As viaturas usam 12 desenhos no nível cheio e 5 no simples, por causa do giroflex.
- O ônibus e o furgão têm sombreado irregular na borda do teto, e o para-brisa do nível simples mostra um vinco ao centro. Só se nota de perto.
- Letreiro de destino do ônibus é uma faixa acesa sem texto. `damage` só fosca a pintura; não há amassados.
- Desempenho não foi medido em quadros por segundo numa corrida com o tráfego completo.
- Nem toda combinação de peça com carro foi vista: cada opção de roda, para-choque, saia, aerofólio, capô, teto, escape, retrovisor e vinil foi conferida em um carro. Das alturas, tamanhos de roda e cores de néon, só algumas.

## Pedidos a outros donos
- Jogo/app: chamar `preloadCars` (ou criar os visuais) para viaturas e tráfego no carregamento, para não engasgar quando o primeiro aparece.
- GFX: manchas de contato e halos de chão são cobertos por malhas dinâmicas; na garagem isso foi contornado assando a sombra no piso.
