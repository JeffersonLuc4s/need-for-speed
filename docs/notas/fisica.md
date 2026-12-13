# fisica — notas

Estado: `vehicle.js` definitivo no ar (campos e assinaturas da v0 preservados). `node tools/test-physics.mjs` mede e confere tudo (`--tabela`, `--preparo`, `--paredes`, `--pista`, `--robustez`, `--custo`).

## Para IA e simulações
- **Direção**: `controls.steer` agora comanda *quanta aderência da dianteira usar* (±1 = limite do pneu em qualquer velocidade; abaixo de ~25 km/h vira ângulo da roda). A conversão da v0 (`lock/(1+v·.055)`) não vale mais. Use `c.steer = v.steerFor(curvatura, wet)` (curvatura em 1/m, + = direita; perseguição pura: `2·sen(erro)/distância`). Não precisa de contraesterço: o carro já alinha as rodas com a trajetória.
- **Limites**: `v.latLimit(vel, wet, gripDoPiso)` em m/s² (já inclui bônus em baixa e pressão aerodinâmica); frenagem útil ≈ `spec.brake` (limitada pelo pneu). Use 0,75–0,9 de `latLimit` no perfil de velocidade. Arrasto: `spec.dragK·v²/massa`; final estimada `spec.vTop` (m/s); tempos em `spec.est {t100,t200,q,t1000,vTop}`.
- **Lombadas**: gravidade vertical 14,2 m/s² (`GZ` em `spec.js`). Acima de `sqrt(14,2·raio)` o carro voa e não vira; limite a ~`sqrt(9/curvaturaVertical)`.
- **Acelerador a fundo com volante todo virado** abaixo de ~110 km/h solta a traseira dos traseiros (proposital, `temper.tail`). Em curva use acelerador parcial ou `steer` < 0,9.
- **Parado**: sem pedal o carro fica parado até em ladeira. Freio > 0,3 parado por 0,12 s engata a ré; para esperar em semáforo/grid use pedais soltos ou `handbrake`.
- `v.resetOnRoad(world)` recoloca na via mais próxima (emite `reset`). `resolveVehicleCollisions` aceita qualquer objeto com `pos, vel, yaw, yawRate, events, spec{mass,length,width}`; `frozen` = massa infinita.

## Campos extras de leitura
`ax, ay` (m/s², frente/direita), `load` (peso aparente), `rumble` 0..1 (piso), `limiterCut` (corte de giro ativo), `engineLoad` -1..1, `wheelSpin` 0..1, `scraping` 0..1. `wheels[].slip`: 0 = preso, ~.1 começa a cantar, 1 = solto/fumaça. Eventos novos: `blowoff {boost}`; `hit.scrape` vem com `speed` (m/s ao longo da parede); entre carros vem `dv` (variação de velocidade sofrida).

## Para CarVisual
`pos` no chão (no ar: altura da carroceria em repouso); `normal` é o plano das rodas; `pitch/roll` são relativos a ele. `wheels[].susp` > 0 = comprimida: a carroceria fica em `pos − média(susp)` e as rodas no chão, como `carvisual.js` já faz. Caixa de colisão: `spec.length/width/height`, raio `spec.wheelR` (ônibus 11 × 2,5 m; caminhão 8,2 × 2,4 m).
