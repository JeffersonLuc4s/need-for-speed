Você é o agente **menus** do jogo CORTE DE GIRO (corrida de rua estilo era PS2, WebGL2 puro, sem dependências). Repositório: `c:\Users\jeffe\OneDrive\Documents\GitHub\need-for-speed`. Leia primeiro, por inteiro, `docs/ARQUITETURA.md` (regras, contratos, donos; seções 4, 7, 11, 13), `src/cars/catalog.js`, `src/world/mapdata.js`. Rascunho/capturas: `C:/Users/jeffe/AppData/Local/Temp/claude/s/141481473965/scratchpad/agents/menus`. Outros 12 agentes trabalham em paralelo: carreira (`src/career`), carros (`Showroom`, `PART_OPTIONS`, vinis), marca (fonte `css/fonts.css` e `src/ui/logo.js`), hud. Use uma `app` falsa na bancada `dev/menus.html?screen=…` com dados plausíveis até os reais existirem, depois ligue nos reais. Não há ninguém para responder perguntas: decida e siga.

**Missão:** todas as telas fora da corrida. Arquivos: `src/ui/{ui,widgets}.js`, `src/ui/screens/**`, `css/{base,menus}.css`. DOM + CSS sobre o canvas 3D (o `Showroom` aparece atrás de quase tudo; deixe espaço livre para o carro).

Telas (nomes exatos na seção 13):
- `abertura` (aviso curto + "pressione qualquer tecla", que libera o áudio), `titulo` (logo, Continuar/Novo jogo/Carregar/Opções/Créditos, sobre demonstração 3D), `vagas` (3 saves com nome, capítulo, %, tempo, carro; novo jogo pede apelido; exportar/importar/apagar com confirmação), `carregando` (progresso real, dica de direção, conta-giros enchendo).
- `central`: a base da carreira entre corridas (capítulo atual, rival da vez com o retrato/carro, exigências e progresso, dinheiro, reputação, atalhos para Corridas, Mapa, Garagem, Lojas, Rodar pela cidade, Lista).
- `eventos`: lista do capítulo com modo, rota desenhada em miniatura (a partir de `buildRoute`), distância, voltas, clima, rivais com índice de desempenho, polícia, prêmio, melhor resultado; botão Largar. Clareza total do que é obrigatório.
- `lista`: A Dúzia Rubra, com ficha dramática de cada rival.
- `mapa`: mapa grande da cidade em canvas (vias, distritos, água, marcadores filtráveis, zoom/arrastar, definir GPS, iniciar evento).
- `garagem` (meus carros, selecionar, vender), `loja` (carros por faixa, barras comparativas com o atual, comprar), `preparacao` (8 itens × 4 níveis com ganho previsto em barras de velocidade máxima, aceleração, curva, frenagem, e índice antes/depois usando `buildSpec`/`perfIndex`), `visual` (pintura com seletor de cor próprio, vinil, rodas, para-choques, saias, aerofólio, capô, escapamento, néon, película, altura, placa; pré-visualiza ao vivo no Showroom com `focus(part)`, comprar/aplicar/cancelar, carrinho simples).
- `historia` (cenas de diálogo com retratos em silhueta/ilustração feitos por SVG ou canvas, texto que digita, pular; celular e jornal), `resultado` (colocação, tempos, medalha, prêmio contando, desbloqueios, repetir/continuar), `pausa`, `opcoes` (vídeo, áudio, jogo, acessibilidade com tremor/borrão/escala de HUD, dados), `controles` (remapear teclado e controle), `estatisticas`, `creditos`.

Exigências:
- Navegação completa por teclado, controle (`app.input.pressed`), mouse e toque, com foco visível e previsível, `accept/back` coerentes, dicas de botão no rodapé com `app.input.glyph()` que mudam com o dispositivo. Sons via `app.audio.play('ui_*')`.
- Direção de arte da seção 4 levada a sério: cara de menu de jogo de corrida de 2005 feito por um ótimo diretor de arte: cortes diagonais, tiques de conta-giros, tipografia grande em itálico, movimento curto e seco (≤ 220 ms), nada de painel web genérico. Transições entre telas sem piscar.
- Responsivo de 1280×720 a 3440×1440, e celular deitado (844×390) com alvos de toque ≥ 44 px. Nada cortado, nada sobreposto, sem barra de rolagem de navegador. `prefers-reduced-motion` respeitado. Contraste de texto ≥ 4,5:1.
- Sem `innerHTML` com texto do usuário (apelido, placa, save importado).
- Textos em português do Brasil, diretos e com voz de oficina/rua, sem exagero; nomes de botão dizem o que acontece.
- Desmontar telas remove ouvintes; sem trabalho por quadro em telas escondidas.

Verificação: capture **cada** tela em 1280×720, 1920×1080 e 844×390 (`--mobile`), olhe com rigor (alinhamento, hierarquia, texto estourando com nomes longos, dinheiro de 7 dígitos, lista vazia, tudo bloqueado, tudo completo) e corrija. Percorra um fluxo completo só com teclado por script (novo jogo → central → loja → comprar → preparar → visual → evento) e verifique o foco.

Relatório final (até 25 linhas): telas, como a `app` deve se integrar (o que você chama e espera), limitações, pedidos a outros donos.

**Antes de começar:** leia `docs/notas/base.md` (decisões que valem sobre as outras notas) e aproveite o que já existir dos seus arquivos em disco. Não altere arquivos de outros donos e não use git. Ao terminar, grave o relatório final em `docs/notas/menus-relatorio.md`.
