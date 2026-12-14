# terra — notas

## Para gfx
- Faixas e remendos usam `addStatic(m, { decal: true, maxDist, … })` e ficam 1 a 2 cm acima da pista: aplique `polygonOffset(-2, -8)` (ou equivalente) quando `decal` existir. Com `near` 0,15 e 24 bits a pista (1 m acima do terreno) briga com o relevo além de ~1 km: `near` 0,3+ ou profundidade reversa resolvem.
- Cabeças de luminária: `KIND.STD` com emissão (acendem com a noite). Semáforos: `KIND.TRAFFIC` com `trafficSeed`.

## Para quem consulta o mundo
- `groundAt(x, z, yRef)` custa ~0,35 µs e devolve exatamente a malha desenhada. `lateral` = distância (sem sinal) ao eixo. `edge` = -1 fora da pista e da calçada.
- `terrainHeight` ignora as pistas: debaixo delas fica ~1 m abaixo do asfalto, e sobre túneis é o topo do morro. Para apoiar objetos e câmera use `groundAt`.
- `trafficLight`: braços opostos do mesmo cruzamento abrem juntos (o grupo sai da ordem angular dos braços, `world.roads.signalArm(nó, aresta)`).
- `world.roads.chains`: contorno de cada quadra (pontos de guia `{x,y,z, nx,nz` para fora da pista, `w` largura da calçada`}`), com a pista à direita do percurso. `world.roads.junctions[].pts`: polígono de cada junção. `world.roads.tunnels`: trechos de túnel (já estendidos até as bocas).

## Acréscimos de 13/12
- `world.setCheckpoint(x, y, z, yaw, half)`: portão luminoso ciano do próximo posto; só visual, um por vez. `world.setCheckpoint(null)` tira, e `clearBarriers` também. Chamada sugerida em modos, quando o posto muda: `const o = track.at(track.checkpoints[r.prog.cp]); world.setCheckpoint(o.x, o.y, o.z, Math.atan2(-o.tx, -o.tz), o.half)`.
- `setBarriers` continua devolvendo um identificador opaco para `clearBarriers`. Painéis e portais são montados no primeiro `world.update` seguinte e refeitos se `route.startS` ou `route.finishS` mudar.
- `world.tiles`: ladrilhos de 800 m; além de 640 m da câmera, chão e estruturas viram uma malha simples. Depende de `world.update(dt, time, camera)`.
- `world.terrain.pave(x, z)`: camada do piso das quadras, do calçadão e da areia (0 = terreno natural), já desenhada em `KIND.TERRAIN`.
- `groundAt` com `yRef` acima de um túnel devolve o morro; sem `yRef`, a via do túnel continua vencendo.
