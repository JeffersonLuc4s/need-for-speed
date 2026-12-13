# Notas do agente HUD

## Mapa da cidade para a tela `mapa` (agente menus)

`src/ui/minimap.js` exporta o desenho vetorial do mapa. Não guarda estado: chame a cada quadro em que a vista mudar (≈ 1 ms com a cidade inteira).

```js
import { drawCityMap, mapProject, mapUnproject, fitCity, drawMarkerIcon, MARKER_NAMES } from '../minimap.js';

// ctx já escalado pelo dpr; todas as medidas em px CSS
const view = fitCity(w, h, 24);            // { x, z, scale, rot, w, h } — centro em metros, scale em px/m, rot em rad
drawCityMap(ctx, net, {
  view,
  relief: true,                            // curvas de nível (só na tela grande)
  districts: true,                         // nomes dos bairros
  names: true,                             // nomes das vias quando scale > 0.35
  route,                                   // Route (corrida) ou null
  gps,                                     // resultado de gpsPath() ou null
  markers: [{ x, z, yaw, kind, color, label }],   // mesma forma de hud().map.markers; kind da seção 12
  selected: marker,                        // realça o marcador e escreve o label
  player: { x, z, yaw },
  time,                                    // segundos; faz polícia e seleção piscarem
});
const [px, py] = mapProject(view, x, z);   // mundo → tela
const [x, z] = mapUnproject(view, px, py); // tela → mundo (clique, arraste, zoom no cursor)
drawMarkerIcon(ctx, kind, px, py, tamanho, { color, time }); // para a legenda
MARKER_NAMES[kind];                        // "Garagem", "Evento", …
```
