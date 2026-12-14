# Corte de Giro

Jogo de corrida de rua no navegador, com o clima dos jogos de PS2: noite úmida, néon, polícia e doze rivais na cidade fictícia de Porto Rubro.

Feito em HTML, CSS, JavaScript e WebGL 2, sem nenhuma dependência. Modelos, texturas, sons e músicas são gerados por código.

## Jogar

Precisa de um navegador atual com WebGL 2 e, de preferência, placa de vídeo dedicada.

```
npm run build
```

Depois abra `dist/corte-de-giro.html` com dois cliques. É um arquivo único, que funciona sem internet e sem servidor.

| Ação | Teclado |
|---|---|
| Acelerar, frear, virar | Setas ou WASD |
| Freio de mão | Espaço |
| Nitro | Shift ou N |
| Marchas (câmbio manual) | E e Q |
| Câmera / olhar para trás | C / B |
| Voltar para a pista | R |
| Mapa (cidade livre) | M |
| Pausa | Esc |

Controle e toque também funcionam. As teclas podem ser trocadas em Opções.

O progresso fica salvo no navegador, em três vagas. Na tela de vagas dá para exportar o jogo em texto e levar para outro computador.

## Publicar

A pasta `dist/` é um site estático completo: envie o conteúdo dela para qualquer hospedagem. Em HTTPS, o jogo continua abrindo sem internet depois da primeira visita.

O jogo está no ar em https://corte-de-giro.vercel.app. Se o endereço mudar, atualize `og:url` e `og:image` no `index.html`.

Na Vercel, importe o repositório e publique: o `vercel.json` já diz como gerar a `dist/`. Cada push na `main` publica uma versão nova.

## Desenvolver

Requer Node 22 ou mais novo. Não há nada para instalar.

| Comando | O que faz |
|---|---|
| `npm start` | Abre o projeto em `http://127.0.0.1:8080` |
| `npm run check` | Confere os módulos e as regras de código |
| `npm run build` | Gera `dist/` |
| `node tools/test-physics.mjs` | Mede e testa os carros |
| `node tools/test-ai.mjs` | Testa rivais e trânsito |
| `node tools/test-modes.mjs` | Testa os modos de corrida |

Com `?dev=1` no endereço, o jogo fica acessível no console como `window.app`.

| Pasta | Conteúdo |
|---|---|
| `src/core` | Matemática, entrada, sorteio e malhas |
| `src/gfx` | Renderizador, luz, clima e efeitos |
| `src/world` | Cidade, ruas e terreno |
| `src/physics`, `src/ai` | Direção, rivais, trânsito e polícia |
| `src/cars` | Modelos, peças, vinis e garagem |
| `src/modes`, `src/career` | Regras das provas, campanha e história |
| `src/audio`, `src/ui` | Motores, efeitos, trilha, menus e HUD |
| `dev` | Páginas de teste de cada parte |

A arquitetura está em [docs/ARQUITETURA.md](docs/ARQUITETURA.md) e as decisões de cada área em [docs/notas](docs/notas).

Marcas, pessoas e lugares são fictícios. Corrida de rua é só no jogo.
