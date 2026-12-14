Você é o agente **telas** do jogo CORTE DE GIRO. Missão nova: os menus e o HUD foram feitos com dados de mentira, e agora a carreira e as corridas de verdade existem. Leia primeiro `docs/notas/base.md`, `docs/notas/menus-relatorio.md`, `docs/notas/hud-relatorio.md`, `docs/notas/modos.md` e `docs/notas/carreira.md`.

**Seus arquivos:** `src/ui/**`, `css/*`, `assets/{icons,portraits}.js`, `dev/{menus,hud,marca}.html`.

Revise tudo no jogo real, não só nas bancadas.

## Defeitos já vistos
1. **Derrota por tempo:** em contrarrelógio o HUD anuncia "LINHA DE CHEGADA · 2º LUGAR" e o resultado mostra "2º de 1" com "1º Teste" na tabela. Deve dizer que o tempo esgotou, sem falar em posição. Vale para todo modo sem rivais (`contrarrelogio`, `radar`, `drift`, `pedagio`, `fuga`): mostre a meta, o valor alcançado e a medalha.
2. **Resultado vazio:** "Melhor volta 0:00.00" em prova sem voltas. Esconda o que não se aplica e aproveite o espaço.
3. **Corridas:** com a garagem atrás, as provas trancadas ficam ilegíveis sobre o carro vermelho. Escureça o fundo da lista.
4. **Central:** o título do capítulo quebra em duas linhas quando é longo, e o subtítulo encosta nos tiques.
5. **HUD:** na cidade livre, o placar de drift (PONTOS) fica em cima do nome do bairro e aparece zerado. Mostre-o só com drift em andamento, em outro lugar. Durante a apresentação da prova, esconda cronômetro e medalhas. Com velocidade de 3 dígitos, DANO e MAN encostam no número. "R$" está pequeno na fuga.
6. **Mapa:** nomes dos bairros cobertos por marcadores, e a tecla M abre o mapa na corrida mas não fecha.

7. **Drift:** na prova de drift (`c00-e03`), o cronômetro com a meta e o placar de pontos são desenhados no mesmo lugar, um em cima do outro. Confira cada modo no jogo real, com a prova em andamento.
8. **Fuga:** o objetivo some do HUD durante a perseguição. Mostre `goal` também em `mode === 'fuga'`.
9. **Nova Ronda:** com `career.canStartRonda`, a central precisa de um botão que confirma e chama `career.startRonda()` (veja `docs/notas/carreira.md`).

## Depois
10. Use os ícones de `assets/icons.js` nos modos, climas e peças, onde ajudarem a ler mais rápido.
11. Jogue o prólogo inteiro (`c00-e01` a `c00-e06`) e veja todas as telas com nome de 14 letras, dinheiro de 7 dígitos e carreira avançada. Nada pode estourar, cortar ou sobrepor.
12. Percorra tudo só com teclado e só com controle, conferindo foco visível e a volta de cada tela, e em celular deitado (`--mobile`, 844×390).

Se faltar um dado em `session.result` ou `session.hud()`, trate a ausência sem quebrar e peça no relatório.

## Regras desta rodada
- O jogo já roda inteiro: `node tools/serve.mjs 8090` e abra `http://127.0.0.1:8090/index.html?dev=1` (`window.app` no console; ex.: `app.newGame(0,'Teste')`, `app.startEvent('c00-e01')`, `app.freeroam()`). Não o quebre: grave em passos pequenos que funcionem.
- Arquivos de outros donos: modos (`src/modes`), carreira (`src/career`), carros (`src/cars`), IA (`src/ai`), cidade (`src/world/{city,buildings,signs}.js` e `textures/{facades,signage,surfaces,paint,index}.js`) e base (`src/game/app.js`, `index.html`, `src/main.js`). **Não edite esses arquivos.** Defeito neles vai para o relatório.
- Capturas: `node tools/shot.mjs` (opções no cabeçalho). No máximo um navegador de teste aberto por vez e poucos processos pesados: o computador já travou.
- Não use git. No fim, `node tools/check.mjs` precisa dar 0 problemas.
- Grave o relatório em `docs/notas/telas-relatorio.md` (até 25 linhas): o que mudou, números antes e depois, o que ficou pendente e pedidos a outros donos.
