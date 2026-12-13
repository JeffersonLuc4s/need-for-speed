# gfx — contratos extras (todos opcionais; a API da v0 continua igual)

**Semáforo (`KIND.TRAFFIC`)**: `import { trafficSeed, LENS } from '../gfx/signals.js'` (puro, roda no Node).
`seed = fase(0..31)*8 + braço(0|1)*4 + lente(0 verde, 1 amarela, 2 vermelha, 3 âmbar piscante)`; `fase = round(nó*.37*16) & 31`, `braço = node.edges.indexOf(aresta) & 1`. É o ciclo de `World.trafficLight` (erro < 0,4 s), não precisa mudá-lo. Cada lente é um quad próprio com `mb.mat(TEX.light, KIND.TRAFFIC, corDaLente)`; apagada fica escura. O relógio é `view.time` (passe o mesmo `time` de `world.update`); sem ele, usa o relógio interno.

**`render(camera, dt, view)`**: além de `speed, nitro, damage, fade, focus`, aceita `time` (relógio do mundo), `ground: { y, n:[x,y,z] }` (plano do reflexo; sem isso o renderizador o deduz dos triângulos `KIND.ROAD`), `flash` 0..1 (clarão branco).

**Postes**: `setLamps([{x,y,z,color,radius,intensity}])` — `y` é a altura da LUMINÁRIA (não do chão). `intensity: 1` = poste comum de rua; `radius` = alcance da poça no chão em metros (15–22 usual). Cada poste ganha halo; `halo:false` desliga (ex.: luz indireta). A luz vale do alto da luminária até ~16 m abaixo, então viaduto e rua de baixo não se contaminam.

**Terreno**: pesos `rgb` = (camada `layer`, rocha, areia); o que faltar para somar 1 vira terra (`dirt`). Pode usar uv qualquer: o shader usa xz do mundo.
**`ao` < 128** também corta o sol (use em túnel e sob marquise). **FOLIAGE**: `w` da normal = balanço.
**EMISSIVE**: força `a` 255 ≈ letreiro forte (HDR ~5). **Vitrines** `shop_*` acendem quase sempre à noite; as demais fachadas, por janela.

**Materiais dinâmicos** (`draw`): além da v0, `mat.matte:0..1` (fosco), `mat.reflect:0..1` (piso espelhado no plano `view.ground`, para a garagem), `mat.glass:true` (vidro: escurece e reflete). `opts.envmap:true` inclui a malha no cubemap de reflexo (softboxes e paredes da garagem refletem na lataria).
A matriz é copiada em `draw()`; o material é lido só no `render()` (não reutilize o mesmo objeto com valores diferentes no mesmo quadro).
**`renderer.addBlob(pos, yaw, comprimento, largura, normal, força)`**: mancha de contato sob o carro, uma por quadro. `VehicleFX` já chama para os veículos que recebe; o showroom precisa chamar.
**`renderer.addGlow(pos, color, tamanho, dir?)`**: brilho voltado para a câmera (farol, lanterna), com oclusão.
