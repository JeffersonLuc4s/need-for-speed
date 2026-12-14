# Relatório final — agente fisica (rodada de acabamento)

## O que mudou
- **Câmera em túneis (`src/game/camerarig.js`)**: `_floor` agora consulta `world.network.nearest` e limita a altura da câmera abaixo do teto interno do túnel (`near.y + 5,2 m`), evitando atravessar o teto em descidas ou no modo `longe`.
- **Volante no teclado (`src/core/input.js`, `src/physics/vehicle.js`)**: rampa de tecla acelerada (`10→18 /s` subida, `15→24 /s` retorno, inversão `×0,3`) e piso de taxa do volante em alta velocidade elevado de `3,4` para `4,5` (`_rack`), deixando o zigue-zague mais ágil sem afetar 0–100, velocidade máxima, aderência ou frenagem (0% de variação).
- **Controle parado na mesa (`src/core/input.js`)**: `_pollPad` só troca `device` para `'controle'` quando há variação real do eixo (`|Δeixo| > 0,08`) fora da zona morta (ou borda de botão); o eixo analógico só atua em `controls.steer` quando `device === 'controle'`, eliminando alternância e puxão por drift de analógico parado.

## Números antes e depois
- **Custo por passo (`node tools/test-physics.mjs`)**:
  - Antes (máquina ocupada): 7,25 µs (rival) / 6,13 µs (jogador) — 2 falhas.
  - Depois (máquina livre): **3,53–5,79 µs** (cidade, rival) e **2,92–5,90 µs** (cidade, jogador); plano **2,07–4,12 µs** — **0 falhas (`física: tudo certo`)**.
- **Zigue-zague no teclado (`ryu`, 100 / 180 / 250 km/h)**: resposta (`|yawRate| > 0,05 rad/s`) em **75 / 108 / 133 ms** (início de resposta `|yawRate| > 0,015` < 55 ms em todas as velocidades), **0 inversões** após soltar a tecla (`≤ 0,14 rad/s` aos 350 ms).
- **Drift só com teclado**: FWD (`corisco`) solta traseira no freio de mão (`17,0°`, saída `0,1°`); RWD (`kaze`) segura `1,40 s` (`43,1°`, saída `1,2°`, não roda); AWD (`kaminari`) segura `1,37 s` (`27,6°`, saída `1,0°`).
- **Calçada, muro, esquina e Reset (R)**: 60/120/250 km/h em guia+muro e batida frontal em esquina sem NaN, sem enganchar nem capotar (`pitch ≤ 6,4°`, `roll ≤ 9,2°`); `resetOnRoad` devolve à pista em todos os casos.
- **Câmera**: túneis (`perto`+`longe`) com 0 invasões de chão, teto ou parede (`< 15 cm`); cinemáticas `largada`, `chegada` e `pego` com 0 quadros inválidos.
- **Controle e toque**: drift parado `0,38` mantém `device === 'teclado'` e `steer === 0`; movimento real alterna para `'controle'`, zona morta zera `_axis`, vibração e toque validados.

## Verificações e pendências
- `node tools/test-physics.mjs` (todos os ensaios) e `node tools/check.mjs` (131 módulos, 0 problemas) aprovados.
- **Pendente / pedidos a outros donos**: nenhum.
