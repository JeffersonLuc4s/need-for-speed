# carros — notas para os outros donos

## Para GFX (tudo opcional; funciona sem)
- `mesh.colors.rgb` multiplica `mat.color`; `colors.a` é oclusão assada. Nos faróis/lanternas uso `emissive` uniforme por draw.
- Carros usam: `clearcoat`, `flake`, `pearl`, `metallic`, `roughness`, `map` (RGBA sobre a pintura), `opacity`, `additive`. Vidro = `opacity < 1` com `clearcoat: 1`; o ideal é o reflexo do ambiente somar por cima da transparência (não ser multiplicado por `opacity`).
- `opts.castShadow:false` nos vidros, lentes e néon.
- `visual.anchors`: `{ exhausts:[[x,y,z]…], headlights:[[x,y,z]…], taillights:[…], plate:[x,y,z] }` em coordenadas locais (frente −Z); mude de instância para mundo com `visual.matrix` (Float32Array(16), matriz da carroceria do último `draw`).

## Para FÍSICA
- `src/cars/models/dims.js` (puro, roda no Node): `carDims(carId)` → `{ length, width, height, front, rear, wheelR, wheelW }` em metros (front/rear = distância do centro entre eixos às pontas).

## Para JOGO e UI
- `preloadCars(renderer, ids)` (`src/cars/carvisual.js`) constrói modelos antes da corrida; devolve visuais que precisam de `dispose`.
- `PART_OPTIONS[slot]` = `[{ id, name, price, minRep }]`; em `neon` o `id` é a cor (`'#rrggbb'`) ou `null`; em `paintTypes` é o tipo de pintura.
- Viaturas e táxi ignoram `custom.paint` e `custom.plate`: cor e placa vêm da ficha.
- Triângulos, desenhos e pendências: `docs/notas/carros-relatorio.md`.
