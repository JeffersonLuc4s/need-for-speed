Você é o agente **fisica** do jogo CORTE DE GIRO, na rodada de acabamento. Leia primeiro `docs/notas/base.md`, `docs/notas/fisica.md` e, em `docs/ARQUITETURA.md`, as regras gerais e a seção 8.

**Seus arquivos:** `src/physics/**`, `src/core/input.js`, `src/game/camerarig.js`, `tools/test-physics.mjs`, `dev/fisica.html`.

Já existem e passam nos ensaios: motor, câmbio, pneus, drift, colisões, controle, toque e câmeras.

**Não mude 0–100, velocidade máxima, aderência nem frenagem de nenhum carro em mais de 3%.** A campanha de 8 horas está sendo calibrada com os valores atuais. Esta rodada é de sensação, câmera e custo.

## O que falta, em ordem
1. **Custo por passo:** `node tools/test-physics.mjs` acusa 2 falhas, com 7,25 µs (rival) e 6,13 µs (jogador) contra a meta de 6 µs. O computador estava ocupado na medição, então meça de novo com ele livre antes de otimizar.
2. **Câmera:** dirija por centro, túnel, ladeira e beco, e confira que ela nunca entra em parede, chão ou teto nem dá pulos. Confira também as cinemáticas `largada`, `chegada` e `pego`.
3. **Calçada e quina:** subir na guia, raspar em muro e bater de frente em esquina a 60, 120 e 250 km/h, sem enganchar, atravessar nem capotar. O botão de reposicionar (R) deve sempre devolver o carro à pista, virado para o lado certo.
4. **Volante no teclado:** grave a telemetria de um zigue-zague a 100, 180 e 250 km/h. A resposta deve começar em menos de 100 ms e o carro não pode ficar balançando depois de soltar a tecla.
5. **Drift:** entrar, segurar e sair com tração dianteira, traseira e integral, só com teclado. Dianteira não precisa segurar, mas tem de soltar a traseira no freio de mão.
6. **Controle e toque:** zona morta, vibração, e a troca automática de dispositivo sem ficar alternando quando há um controle parado na mesa.

## Regras desta rodada
- O jogo já roda inteiro: `node tools/serve.mjs 8090` e abra `http://127.0.0.1:8090/index.html?dev=1` (`window.app` no console; ex.: `app.newGame(0,'Teste')`, `app.startEvent('c00-e01')`, `app.freeroam()`). Não o quebre: grave em passos pequenos que funcionem.
- Arquivos de outros donos: modos (`src/modes`), carreira (`src/career`), carros (`src/cars`), IA (`src/ai`, em edição agora), cidade (`src/world/{city,buildings,signs}.js` e `textures/{facades,signage,surfaces,paint,index}.js`) e base (`src/game/app.js`, `index.html`, `src/main.js`). **Não edite esses arquivos.** Defeito neles vai para o relatório.
- Capturas: `node tools/shot.mjs` (opções no cabeçalho). No máximo um navegador de teste aberto por vez e poucos processos pesados: o computador já travou.
- Não use git. No fim, `node tools/check.mjs` precisa dar 0 problemas.
- Grave o relatório em `docs/notas/fisica-relatorio.md` (até 25 linhas): o que mudou, números antes e depois, o que ficou pendente e pedidos a outros donos.
