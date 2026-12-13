Você é o agente **cidade** do jogo CORTE DE GIRO (corrida de rua estilo era PS2, WebGL2 puro, sem dependências). Repositório: `c:\Users\jeffe\OneDrive\Documents\GitHub\need-for-speed`. Leia primeiro, por inteiro, `docs/ARQUITETURA.md` (regras, contratos, donos, direção de arte) e `src/world/{mapdata,network,texnames,world,city,colliders}.js`, `src/core/{meshbuilder,rng,math}.js`, `src/gfx/renderer.js`, `dev/drive.html`. Veja o mapa com `dev/map.html` pelo `tools/shot.mjs`. Rascunho/capturas: `C:/Users/jeffe/AppData/Local/Temp/claude/s/141481473965/scratchpad/agents/cidade`. Outros 12 agentes trabalham em paralelo (terra faz chão, vias, postes, pontes e túneis). Não há ninguém para responder perguntas: decida e siga.

**Missão:** encher Porto Rubro de vida: `src/world/{city,buildings,props,landmarks,signs}.js` e `src/world/textures/**` (menos `ground.js`). Cada distrito tem de ser reconhecível em um segundo, a 200 km/h.

Entregas:
1. **Lotes**: descubra os quarteirões a partir da malha viária (varrendo as laterais das arestas ou por grade de ocupação) e preencha sem invadir pista/calçada, outros prédios, baía, mar, alças e viadutos (regra de afastamento na arquitetura). Respeite o relevo (embasamento desce até o terreno).
2. **Prédios** (`buildings.js`) por distrito, com silhueta variada (recuos, coroamentos, caixas-d'água, antenas com KIND.BLINK, marquises, térreo comercial com vitrine acesa, varandas, empenas cegas com grafite/letreiro):
   - Centro: torres de vidro e escritórios, praça da Matriz com igreja, prédios antigos no miolo. O skyline visto da Orla e da serra precisa impressionar.
   - Bairro Néon: prédios médios, ruas estreitas, letreiros verticais empilhados, lanternas, telões, fios.
   - Orla Dourada: hotéis e apartamentos claros com varandas, quiosques, coqueiros, calçadão, postos de salva-vidas.
   - Vila Esperança: casas térreas e sobrados com telhado de barro, muros, portões, campinho, árvores, caixas-d'água, fiação.
   - Porto Velho: galpões, pilhas coloridas de contêineres, guindastes enormes iluminados, refinaria com chamas e tanques, navio atracado.
   - Campo Velho: hangares, torre de controle, aviões parados, fiação, terrenos industriais.
   - Autódromo: arquibancadas, boxes, torre de cronometragem, outdoors, barreira de pneus.
   - Serra: mata densa de pinheiros e árvores, mirante com observatório, torre de transmissão, pousada, barracas.
   - Morro da Sentinela: casinhas coloridas empilhadas na encosta, com as luzes acesas à noite, e um marco no topo (farol ou monumento original, não copie monumento real).
3. **Pontos de referência** (`landmarks.js`): pelo menos 10 peças únicas visíveis de longe, uma ou mais por distrito. Fachadas especiais para os `world.pois` (garagem, lojas, oficinas, postos de gasolina com cobertura iluminada), com letreiro legível e área livre para estacionar.
4. **Letreiros** (`signs.js`): folhas de textura com anúncios e néons **fictícios e em português**, com humor discreto de época (oficina, refrigerante, rádio, lan house, pastelaria, pneus, locadora), desenhados com Canvas 2D. Nada de marca real. Uv de cada anúncio documentado.
5. **Vegetação e props** (`props.js`): instanciados com `addInstances` e `maxDist`: coqueiros, árvores, arbustos, pinheiros (cartões cruzados que fiquem bons de perto), lixeiras, bancas, pontos de ônibus, orelhões, hidrantes, cones, cavaletes, bancos, caçambas, carros estacionados simples, outdoors. Os leves são quebráveis: colisor circular com `prop { breakable:true, id, kind, mass }`; `hitProp` esconde a instância, devolve a fração de velocidade mantida (0,9–0,99), e anima a peça voando (pool) em `update`. Árvores grossas bloqueiam (WALL.TREE), mas nunca a menos de 2,5 m da borda da pista.
6. **Texturas** (`textures/index.js` e arquivos próprios): todas as camadas de fachada, telhado, parede, contêiner, folhas, letreiros, etc. Fachadas: módulo de 12 m × 14 m com 4 × 4 janelas, alpha = máscara de janela, com sujeira, frisos, ar-condicionado, sombra própria. Cara de textura de 2004 feita por um bom artista, legível a 512². Total de pintura ≤ 2,5 s (considere ceder o laço com `await` entre camadas; pode usar OffscreenCanvas).
7. Colisores: fachadas como segmentos/caixas (use poucos por prédio); colisores só onde um carro alcança.

Orçamentos: dados ≤ 1 s, malhas ≤ 1,5 s; mundo de cidade ≤ 900 k triângulos no total antes de descarte; fundir por bloco de ~250 m e por tipo (opaco, recorte); prédios com `maxDist` generoso (skyline visível a 3 km), miudezas ≤ 350 m.

Verificação obrigatória: script Node `tools/check-city.mjs` que prova que nenhum prédio/prop/colisor está sobre via, calçada ou a menos do afastamento mínimo, nem dentro de túnel/viaduto baixo, e que o resultado é determinístico. Capturas no nível da rua em todos os distritos, de dia e de noite, em movimento e paradas, mais vistas aéreas e o skyline visto da Orla, da ponte e do mirante. Olhe cada uma com rigor (repetição de fachada, prédio flutuando, quarteirão vazio, letreiro espelhado, folha com borda preta) e itere até parecer uma cidade, não um gerador de caixas. O renderizador e o terreno estarão evoluindo enquanto você trabalha; recapture no fim.

Relatório final (até 25 linhas): o que existe, números, limitações, pedidos a outros donos.

**Antes de começar:** leia `docs/notas/base.md` (decisões que valem sobre as outras notas) e aproveite o que já existir dos seus arquivos em disco. Não altere arquivos de outros donos e não use git. Ao terminar, grave o relatório final em `docs/notas/cidade-relatorio.md`.
