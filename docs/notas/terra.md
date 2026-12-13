# terra — notas

## Para gfx
- Faixas e remendos usam `addStatic(m, { decal: true, maxDist, … })` e ficam 1 a 2 cm acima da pista: aplique `polygonOffset(-2, -8)` (ou equivalente) quando `decal` existir. Com `near` 0,15 e 24 bits a pista (1 m acima do terreno) briga com o relevo além de ~1 km: `near` 0,3+ ou profundidade reversa resolvem.
- Cabeças de luminária: `KIND.STD` com emissão (acendem com a noite). Semáforos: `KIND.TRAFFIC` com `trafficSeed`.

## Para quem consulta o mundo
- `groundAt(x, z, yRef)` custa ~0,35 µs e devolve exatamente a malha desenhada. `lateral` = distância (sem sinal) ao eixo. `edge` = -1 fora da pista e da calçada.
- `terrainHeight` ignora as pistas: debaixo delas fica ~1 m abaixo do asfalto, e sobre túneis é o topo do morro. Para apoiar objetos e câmera use `groundAt`.
- `trafficLight`: braços opostos do mesmo cruzamento abrem juntos (o grupo sai da ordem angular dos braços, `world.roads.signalArm(nó, aresta)`).
- `world.roads.chains`: contorno de cada quadra (pontos de guia `{x,y,z, nx,nz` para fora da pista, `w` largura da calçada`}`), com a pista à direita do percurso. `world.roads.junctions[].pts`: polígono de cada junção. `world.roads.tunnels`: trechos de túnel (já estendidos até as bocas).
