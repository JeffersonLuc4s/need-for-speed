# Notas do agente menus

## O que `app` (base) chama e espera
- `index.html`: `css/fonts.css`, `css/base.css`, `css/menus.css`, `css/hud.css`; `<canvas id="jogo">` e depois `<div id="ui"></div>`. `new UI(document.querySelector('#ui'), app)`.
- `ui.show(tela, params)`, `ui.back()`, `ui.hide()`, `ui.current` (nome ou `null`), `ui.toast(texto, 'ok'|'erro'|'info'|'musica')`, `ui.loading(p, rotulo)`, `ui.update(dt)` uma vez por quadro, **depois** de `input.update`.
- `ui.backdrop`: o que a `app` deve desenhar atrás da tela atual: `'demo'` (corrida de demonstração), `'showroom'`, `'sessao'` (corrida congelada) ou `'nada'` (fundo opaco; pode pular o render).
- Se `input.update`/`ui.update` pararem (aba oculta), nada quebra.

## Pedidos (todos opcionais; a interface funciona sem eles)
- **carros**: `showroom.setFrame(cx, cy)` — centro da área livre da tela em fração 0..1 (os painéis ocupam a esquerda/direita; o carro deve aparecer centrado no espaço livre). A interface chama `showroom.setFrame?.(x, y)` ao abrir cada tela.
- **fisica**: `input.held(action)` (booleano) para repetir a navegação com a direção segurada no controle.
- **carreira**: o que a interface lê está centralizado em `src/ui/screens/dados.js`.
