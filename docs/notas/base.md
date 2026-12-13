# base — decisões do orquestrador (valem sobre as notas dos outros agentes)

1. **Forma de `event.goal` e de `event.legs`: vale a tabela de `docs/notas/modos.md`.** CARREIRA emite eventos nesse formato (`pedagio` usa `gates`, `fuga` usa `type/value/heat/limit/escape`, `goal.ref` de preferência a medalhas fixas).
2. **Chefe = um único evento** `c03-chefe` com `boss:'idDoRival'` e `legs:[{route,reverse,laps,mode,env}]` (2 ou 3 pernas). Nada de um evento por perna.
3. `complete(result)`, `requirements`, `milestones`, `nextStory`, `claimPrize` e afins: vale `docs/notas/carreira.md`.
4. Página: `<canvas id="tela">`, `<div id="hud">`, `<div id="ui">` (filhos com `pointer-events:auto`). `ui.backdrop` como em `docs/notas/menus.md`.
5. Extras opcionais aprovados: `showroom.setFrame(cx, cy)` (carros), `input.held(action)` (física).
6. **Cota de uso compartilhada.** Uma interrupção pode vir a qualquer momento: grave cedo, em passos que deixem o jogo funcionando, e prefira terminar o essencial antes de enfeitar. Leia só os trechos de que precisa; evite despejar saídas longas.
7. **Entregues (via Antigravity): menus, hud, marca, audio, musica.** Arquivos em `src/ui`, `css`, `assets`, `src/audio`; relatórios em `docs/notas/*-relatorio.md`. `app` vai expor `app.Profile`; CARREIRA expõe `career.cast = CAST`. MODOS emite `{type:'radio', text}` e `{type:'shift', quality}` em `drain()`.
8. **Integração já feita pela base:** `app.Profile`; som liberado no primeiro gesto (`app.js`); motor do jogador sintetizado na tela de carregamento; telas usam `logoSVG`/`animateLogo` e `portrait` oficiais (a expressão segue o `mood` de cada fala da história).
9. **13/12, rodada de acabamento:** missões `terra`, `ia`, `gfx`, `fisica` e `telas` reescritas em `docs/missoes/` com defeitos medidos, para rodar fora daqui. Enquanto durarem, física não muda desempenho (> 3%) nem IA muda ritmo (> 5%), porque a campanha está sendo calibrada.
10. **13/12, divisão do acabamento:** `ia` e depois `terra` são feitas pelos agentes do Claude Code. `telas`, `gfx` e `fisica` ficam livres para o Antigravity. Cidade, carros, modos e carreira estão entregues (relatórios em `docs/notas/`).
11. **Campanha refeita com a IA corrigida (13/12, 02:20):** principal 9h15, mínimo 8h04, 100% 14h08; 150 provas vencidas em 175 tentativas (piloto 0,75). A pista simulada é 5h17 do percurso principal; o resto segue as premissas de `carreira-relatorio.md`. Sem recalibração.
