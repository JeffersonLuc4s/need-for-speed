# cidade — relatório

**Pronto** (`src/world/{city,buildings,landmarks,props,signs}.js`, `textures/{index,paint,facades,surfaces,signage}.js`, `tools/check-city.mjs`, `dev/cidade*.html`)
- 11.079 peças: prédios por bairro, pátios de contêineres, mobiliário de rua fixo, fiação (Vila, Campo Velho), lanternas (Néon), outdoors nas vias expressas, pneus no autódromo.
- 11 fachadas de `world.pois` (garagem, oficinas, lojas, postos) com letreiro e pátio livre. Ficha em `poi.lot` (`x, z, yaw, w, d, y`).
- Marcos: Conta-Giros, Matriz e praça, Mercado, Estação, torre-telão, disco gigante, Maresia Palace, roda-gigante, píer, Sentinela, observatório, torre de TV, pousadas, caixa-d'água, campinho, capela, 4 guindastes, navio, refinaria, torre de controle, hangares, aviões, arquibancadas, boxes, cronometragem.
- 36 mil plantas e 6.384 objetos quebráveis instanciados. `hitProp` devolve 0,90 a 0,995; a peça voa e volta após 45 s, com a câmera a mais de 160 m.
- Piso fosco nas quadras de Centro, Néon e Porto; calçadão e areia na Orla. 80 anúncios fictícios em português.

**Verificação**: `check-city` ok (afastamento, vias, túneis, viadutos, sobreposição, água, chão, determinismo); `check` ok.
`test-ai` tem 3 falhas (`centro_avenidas`, `anel_rev`, `contorno`), as mesmas sem prédios, pátios e objetos: não vêm deles.

**Medido na bancada (1280×720), draws / mil triângulos visíveis**: largada c00-e01 371/968; Néon 230/539; Centro 210/532; Beira-Mar 212/528; Serra 184/405; mirante 355/1.037. Antes da última fusão das malhas distantes: Vila 128/161; Porto 107/161; Campo Velho 91/78; Autódromo 71/55; ponte 415/1.013.
Tempos variam por rodada: dados do mundo 2,7 a 3,4 s (cidade 0,9 a 1,1 s); malhas 2,0 a 2,7 s (mundo todo); texturas 1,6 a 2,4 s.

**Não ficou**: a meta de 300 draws e 700 mil triângulos não foi atingida na largada, na ponte e no mirante. Sem a cidade, a largada já dava 315/758 mil. A cidade fecha em 713 mil triângulos no total, sem contar instâncias e piso (216 mil).
- Posto do Corvo fica a cerca de 85 m do ponto original (encosta íngreme). A roda-gigante não gira. O voo dos objetos foi exercitado sem erro, mas não conferido em imagem. Nada foi medido no app completo nesta rodada.

**Pedidos**
- terra: LOD e `maxDist` em terreno, pistas e estruturas (a maior parte do custo); piso urbano em `KIND.TERRAIN` no lugar de `KIND.ROAD`, o que dispensa minha cópia; superfície de areia e calçadão ao sul da Beira-Mar (a física ainda vê grama em parte).
- telas/modos: usar `poi.lot` para câmera e marcador.
- ia: as 3 rotas acima.
