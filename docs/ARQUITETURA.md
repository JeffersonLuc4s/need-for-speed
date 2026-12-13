# CORTE DE GIRO — arquitetura e contratos

Jogo de corrida de rua em mundo aberto, na linha dos clássicos da era PS2 (2003–2006): cidade à noite, asfalto molhado, néon, polícia, garagem e uma lista de rivais. **HTML + CSS + JavaScript (ES modules) + WebGL2, zero dependências, zero arquivos de mídia externos**: geometria, texturas, sons e músicas são gerados por código. Interface em **português do Brasil**.

"Corte de giro" é o limitador de rotação do motor. O conta-giros e a faixa vermelha são o motivo visual de toda a identidade.

Cidade: **Porto Rubro**, metrópole litorânea fictícia (6,4 × 5,2 km, ~112 km de vias). Marcas, carros, pessoas e anúncios são todos fictícios: **nunca use marcas, logotipos, músicas ou nomes reais**.

## 1. Regras para todos

1. **Cada arquivo tem um dono** (tabela na seção 3). Só escreva nos seus arquivos. Precisa de algo em arquivo alheio? Contorne no seu lado e registre em `docs/notas/<seu-agente>.md` (pedidos, decisões, limitações; curto).
2. **Os contratos deste documento são fixos.** Pode acrescentar campos/métodos opcionais; não pode renomear, remover nem mudar unidades. Leia a versão 0 do arquivo que você vai substituir: os comentários dela fazem parte do contrato.
3. Módulos: só `import { a, b as c } from './x.js'` estático e **exports nomeados** (`export const/function/class`). Sem `export default`, sem `export *`, sem `import()` dinâmico em `src/`, sem dependências circulares com uso no topo do módulo. O empacotador (`tools/build.mjs`) depende disso.
4. **Nada de DOM/GL no topo dos módulos.** Todo módulo de `src/` deve poder ser importado no Node. Os módulos de mundo (dados), física, IA, modos e carreira devem **rodar** no Node, sem DOM: a validação da campanha simula todas as corridas sem navegador.
5. Determinismo: geração de mundo e simulação usam `RNG` (src/core/rng.js), nunca `Math.random`. Efeitos visuais e sonoros podem usar `Math.random`.
6. Zero alocação evitável em código por quadro (laços de física, IA, partículas, desenho): reutilize arrays e objetos.
7. Outros agentes estão trabalhando **ao mesmo tempo** na mesma árvore. Um módulo alheio pode estar no meio de uma edição: se algo fora do seu escopo quebrar, espere um pouco e tente de novo; não conserte arquivo alheio. Teste o seu módulo isolado numa bancada `dev/<seu-agente>*.html`.
8. **Não use git** (nem commit, nem checkout, nem stash). Não instale nada. Não crie arquivos fora do seu escopo. Capturas e temporários vão para a pasta de rascunho indicada na sua tarefa, nunca para o repositório.
9. Código enxuto e legível, comentários só onde o porquê não é óbvio. Nada de restos: sem `TODO`, `console.log` ou código morto na entrega.
10. Qualidade de produção: sem erros no console, sem NaN, sem vazamento (todo `createX` tem o `dispose/delete` correspondente).

### Convenções
- Metros, segundos, radianos, kg. Y para cima, destro. **Frente local = −Z, direita = +X.** `yaw` positivo vira à **esquerda**; frente = `(-sin yaw, -cos yaw)` em (x, z). No mapa, x → leste e z → sul (desenha direto em canvas 2D com o norte para cima).
- `steer` nos controles: **+ = direita**. `lateral` em vias/rotas: **+ = direita**.
- Cores de material em **RGB linear** (`hexToLinear('#rrggbb')`); cores do `MeshBuilder` em sRGB 0..255.
- Matrizes `Float32Array(16)` column-major. Vetores `[x, y, z]`.

## 2. Ferramentas

- `node tools/serve.mjs [porta]` — servidor estático.
- `node tools/shot.mjs <url> <saida.png> [--size 1280x720] [--wait "js"] [--eval "js"] [--keys "KeyW:3000,KeyW+KeyD:800"] [--delay ms] [--mobile] [--logs]` — abre o Chrome headless com a **GPU real** (RTX 3060), espera `window.__ready === true` (ou `--wait`), roda `--eval`, segura teclas, captura e lista erros do console. Cada execução sobe o próprio servidor e fecha tudo no fim.
- `tools/lib/browser.mjs` — a mesma coisa como biblioteca (`Browser.launch()`, `page.goto/eval/waitFor/screenshot/press/clickSel`) para roteiros com várias capturas. Use `try/finally { await b.close() }` sempre.
- `node tools/netinfo.mjs [--nodes|--ways]` — relatório da malha viária. `dev/map.html?labels=1&x0=..&x1=..&z0=..&z1=..` desenha o mapa; `&route=no1,no2&closed=1` desenha uma rota.
- `dev/drive.html?x=&z=&yaw=&env=&car=&cam=x,y,z,tx,ty,tz` — dirigir no mundo com o que existir até o momento.
- `node tools/check.mjs` — importa todos os módulos no Node e acusa violações das regras.

**Trabalho visual se confere olhando**: capture, abra a imagem com a ferramenta Read, critique com rigor, corrija, repita. Veja de vários ângulos, distâncias e ambientes. Não declare pronto o que você não viu.

## 3. Donos

| Agente | Arquivos |
|---|---|
| base (orquestrador) | `src/core/{math,rng,bus,meshbuilder}.js`, `src/world/{mapdata,network,route,colliders,texnames}.js`, `src/cars/catalog.js`, `src/main.js`, `src/game/app.js`, `index.html`, `tools/*` |
| **gfx** | `src/gfx/**` (renderer, shaders, ambiente, sombras, reflexos, pós, céu, água, partículas, marcas de pneu, `vehiclefx.js`) |
| **terra** | `src/world/{world,terrain,roads,structures,barriers}.js`, `src/world/textures/ground.js` (terreno, pistas, junções, calçadas, viadutos, túneis, ponte, defensas, postes, semáforos, barreiras de corrida, colisão dessas coisas) |
| **cidade** | `src/world/{city,buildings,props,landmarks,signs}.js`, `src/world/textures/**` exceto `ground.js` (prédios, casas, porto, orla, vegetação, outdoors, pontos de referência, texturas procedurais) |
| **carros** | `src/cars/{carvisual,parts,vinyls,wheels,showroom}.js`, `src/cars/models/**` |
| **fisica** | `src/physics/**`, `src/core/input.js`, `src/game/camerarig.js` |
| **ia** | `src/ai/**` |
| **modos** | `src/modes/**` |
| **carreira** | `src/career/**`, `tools/sim-career.mjs` |
| **menus** | `src/ui/{ui,widgets}.js`, `src/ui/screens/**`, `css/{base,menus}.css` |
| **hud** | `src/ui/{hud,minimap,touch}.js`, `src/ui/hud/**`, `css/hud.css` |
| **audio** | `src/audio/{audio,engine,sfx,ambience}.js` |
| **musica** | `src/audio/{music,synth}.js`, `src/audio/tracks/**` |
| **marca** | `assets/**` (fonte, ícones, manifest, imagem social), `tools/make-font.mjs`, `src/ui/logo.js`, `css/fonts.css` |

## 4. Direção de arte

Referência: corrida de rua em PS2, refeita como a gente *lembra* dela. Noite úmida, postes de sódio alaranjados, néon refletindo comprido no asfalto, faróis e lanternas deixando rastro, skyline com janelas acesas, entardecer dourado e poeirento. Contraste alto, sombras frias, luzes quentes. Modelos facetados na medida, texturas de perto legíveis, nada de cara de protótipo: sem chão liso infinito, sem caixas nuas, sem cores puras.

Interface: preto-asfalto `#07080b`, osso `#f2ede2`, vermelho da faixa do conta-giros `#ff2b2b`, âmbar de instrumento `#ffb020`, ciano frio `#39d5ff` só para nitro, verde `#58e07a` só para confirmação. Motivo gráfico: **arco e tiques de conta-giros**, cortes diagonais de 12°, numerais grandes em itálico. Evite cara de painel web genérico (cartões arredondados, degradê roxo, sombras difusas). Fontes: `'Giro Display'` (títulos, números; caixa alta, com acentos) e `'Giro Texto'` (texto corrido), ambas de `css/fonts.css`, com reserva `Bahnschrift, 'Arial Narrow', 'Roboto Condensed', sans-serif`.

## 5. Mundo (`src/world`)

- `RoadNetwork` (`network.js`): `nodes[{idx,id,x,y,z,degree,radius,edges:[idxAresta],ways}]`, `edges[{idx,id,way,name,cls,half,walk,lanes,vmax,rail,a,b,n,len,x[],y[],z[],tx[],tz[],s[],h[],tunnel[],bridge[]}]` (amostras a cada ~4 m; y é a superfície da pista). `nearest()`, `forSegments()`, `path()`, `overpasses`.
- `buildRoute(net, waypoints, {closed, avoid, reverse})` → `Route` (`route.js`): `x,y,z,tx,tz,half,curv,s` a cada ~4 m, `length, closed, startS, finishS, barriers[], at(s), project(x,z,hintS), gridSlot(k)`. `['way:autodromo']` e `['way:anel']` percorrem vias fechadas.
- `World.create()` é puro; `await world.buildMeshes(renderer, onProgress)` envia geometria. `world.groundAt(x,z,yRef,out)`, `world.colliders` (`ColliderSet`: `addSegment/addBox/addCircle/remove/query/raycast`), `world.setBarriers(route)/clearBarriers(h)`, `world.hitProp(prop, vehicle)`, `world.trafficLight(node,edge,time)`, `world.lamps`, `world.props`, `world.pois` (cada um com `road`, `gx`, `gz`), `world.update(dt,time,camera)`.
- **A física e a malha visível devem coincidir** (tolerância 3 cm na pista, 15 cm no terreno).
- Integração terra ↔ cidade: `World` chama, dentro de `create()`, `new City(world)` de `city.js` (dados puros: lotes, prédios, objetos, colisores, `lamps` extras) e, em `buildMeshes()`, `await city.buildMeshes(renderer, onProgress)`; em `update()`, `city.update(dt,time,camera)`. `City` pode usar `world.network`, `world.terrainHeight(x,z)`, `world.colliders`, `world.districtAt`. A cidade não coloca nada a menos de `half + walk + 0.5` m do eixo de via nenhuma, nem sob viadutos baixos (< 12 m de vão), nem sobre bocas de túnel. `City.VERSION 0` já existe como casca vazia.
- `city.hitProp(prop, vehicle)`: props quebráveis (cones, placas, lixeiras, hidrantes, bancas, postes finos).
- Texturas: `paintTextures(onProgress)` em `src/world/textures/index.js` → `Promise<(HTMLCanvasElement|Uint8Array|null)[]>` na ordem de `TEX_LIST` (512×512 RGBA), entregue a `renderer.setWorldTextures(layers, 512)`.
  `ground.js` (TERRA) exporta `GROUND_PAINTERS { camada: (size, rng) => canvas|Uint8Array }` para pisos e estrutura viária: `asphalt … gravel` (inclui `marks`, `curb`), `concrete`, `concrete_dark`, `tunnel_tile`, `rail`, `jersey`, `road_signs`, `chevron`, `checker`, `track_curb`, `water`. CIDADE pinta todas as outras e mantém o `index.js` que junta tudo.
- Formato de vértice, `KIND` e `TEX`: ver `src/core/meshbuilder.js` e `src/world/texnames.js`. Fachadas: 1 unidade de uv = módulo de 12 m × 14 m com 4 × 4 janelas; `seed` varia quais janelas acendem.
- Orçamento de geometria na tela: ≤ 1,5 M triângulos, ≤ 900 draw calls na qualidade alta. Geração total do mundo (dados + malhas + texturas): ≤ 7 s nesta máquina.

## 6. Renderizador (`src/gfx/renderer.js`)

API pública na versão 0 (leia os comentários JSDoc): `createWorldMesh, addStatic, addInstances, removeStatic, createMesh, deleteMesh, createTexture, updateTexture, deleteTexture, setWorldTextures, setLamps, setEnvironment, setQuality, resize, draw, addLight, render(camera, dt, view), fx.*, stats, env`. `fx`: `smoke, dust, sparks, flame, debris, splash, glassBurst, skid, clear`.

`VehicleFX` (`src/gfx/vehiclefx.js`): `new VehicleFX(renderer)`, `update(dt, items, world, env)` com `items = [{ vehicle, visual }]` (visual = CarVisual, pode ser null): gera fumaça, marcas, poeira, faíscas (a partir de `vehicle.events`), chama de nitro/escape, faróis como luz dinâmica do jogador, giroflex. `clear()`.

Ambientes: chaves de `ENVIRONMENTS` (`noite, noite_chuva, entardecer, amanhecer, dia, nublado, chuva`).

Desempenho-alvo: 60 qps em 1080p na qualidade `alta` em GPU média; `baixa` utilizável em celular/integrada. Qualidades: `baixa | media | alta | ultra`.

## 7. Carros (`src/cars`)

- `catalog.js`: 16 carros do jogador, 3 de polícia, 8 de tráfego; `UPGRADES`, `upgradePrice`, `defaultCustom(carId)` (esquema de personalização).
- `CarVisual` (`carvisual.js`): `new CarVisual(renderer, carId, custom)`, `setCustom(custom)`, `draw(v, opts)`, `dispose()`, `anchors { exhausts, headlights, taillights, plate }` (coordenadas locais). `v` é um `Vehicle` ou objeto com a mesma forma mínima `{ pos, yaw, pitch, roll, normal, wheels[4]{steer,spin,susp}, controls{brake}, gear, damage }`. `opts { lights:0..1, brake:bool, reverse:bool, siren:0|1, nitro:bool, time, distance (m até a câmera; escolhe LOD), hideBody }`. Origem local: no chão, centro entre os eixos, frente −Z. Geometria em cache por carro + peças, compartilhada entre instâncias.
- `PART_OPTIONS` (`parts.js`): `{ rims:[{id,name,price,minRep}], bumperF:[…], bumperR, skirts, spoiler, hood, roof, exhaust, mirrors, rideHeight, rimSize, neon:[…cores], paintTypes:[…], vinyls:[…] }` — a loja e a interface leem daqui. Preço 0 = original.
- `Showroom` (`showroom.js`): garagem 3D. `new Showroom(renderer)`, `await load()`, `setCar(carId, custom)`, `setCustom(custom)`, `focus(part)` com `part ∈ 'geral','frente','traseira','lateral','roda','capo','spoiler','neon','motor','interior'`, `orbit(dx,dy)`, `zoom(d)`, `setStage('garagem'|'loja'|'lista')`, `update(dt)`, `render()` (configura ambiente próprio e chama `renderer.render`), `dispose()`. O cenário da garagem usa malhas dinâmicas (`renderer.draw`) ou estáticas com `visible` controlado, sem atrapalhar o mundo.

## 8. Física, entrada e câmera

- `Vehicle` (`src/physics/vehicle.js`): campos públicos da versão 0 são contrato (a interface, IA, áudio e efeitos leem). `step(dt, world, env)` a 120 Hz; `resolveVehicleCollisions(vehicles, dt)` depois de todos os `step`. `buildSpec(carId, upgrades)`, `perfIndex(spec)`.
- `vehicle.events`: lista acumulada no quadro (`hit {impulse m/s, x,y,z,nx,nz, kind?, other?, scrape?}`, `land {impact}`, `shift {up}`, `backfire`, `prop {prop}`, `reset`). Quem produz só acrescenta; **`app` esvazia no fim do quadro**, depois de áudio, efeitos e sessão lerem.
- `Input` (`src/core/input.js`): `new Input(target, settings)`, `update(dt)` uma vez por quadro, `controls { steer, throttle, brake, handbrake, nitro, shiftUp, shiftDown, lookBack }` (steer/throttle/brake analógicos suavizados), `pressed(action)` borda do quadro para `pause, camera, reset, map, horn, up, down, left, right, accept, back, alt1, alt2, tabPrev, tabNext`, `device 'teclado'|'controle'|'toque'`, `glyph(action)` texto da tecla/botão atual, `bindings`, `rebind(action, slot)` → Promise, `setTouch({steer,throttle,brake,handbrake,nitro})`, `vibrate(strong, weak, ms)`.
- `CameraRig` (`src/game/camerarig.js`): `new CameraRig(camera)`, `mode` ('perto','longe','capo','parachoque'), `cycle()`, `update(dt, vehicle, world, { lookBack })`, `shake(a)`, `setCinematic(nome, dados)` ('largada','chegada','pego','orbita') e `clearCinematic()`, `snap()` (sem transição).

## 9. IA (`src/ai`)

- `racer.js`: `class RacerAI`: `new RacerAI(vehicle, route, { skill 0..1, aggression 0..1, rng, name })`, `update(dt, ctx)` com `ctx = { world, vehicles, player, time, laps, rubber 0..1 }` escreve `vehicle.controls`. Campos: `s, lap, total` (m acumulados), `finished`. Também serve de **piloto automático** do jogador nas simulações e na tela de demonstração.
- `traffic.js`: `class Traffic`: `new Traffic(world, { density 0..1, rng, max, route? })`, `update(dt, focus:[x,y,z], vehicles, time)`, `vehicles[]` (mesma forma pública de `Vehicle`, `kind:'traffic'`), `setDensity(d)`, `clear()`. Surge/some fora da vista; para no semáforo; ao ser batido vira corpo físico.
- `police.js`: `class PoliceManager`: `new PoliceManager(world, { rng })`, `heat` 0..5 (decimal), `state 'calmo'|'perseguicao'|'esfriamento'|'pego'|'escapou'`, `units[]` (`Vehicle`, `kind:'police'`), `start(heat)`, `reset()`, `infraction(type, value)`, `update(dt, player, { time, traffic, vehicles })`, `evade 0..1`, `busted 0..1`, `stats { time, bounty, disabled, roadblocks, spikes, infractions, damage }`, `roadblocks[]`, `spikes[]`, `drain()` → avisos de rádio/eventos `[{type, ...}]`.

## 10. Modos (`src/modes`)

`createSession(opts)` em `src/modes/session.js` → `Session`. `opts = { world, event, player: { carId, upgrades, custom, name, perf }, difficulty 'facil'|'normal'|'dificil', seed, autopilot:false, profileStats }`.

`Session`: `mode`, `route`, `vehicles[]` (índice 0 = jogador), `racers[]` (`{ vehicle, ai, name, carId, custom, pos, lap, total, finished, time, dnf, isPlayer }`), `traffic`, `police`, `env` (chave), `state 'intro'|'contagem'|'correndo'|'terminado'|'pego'`, `time`, `update(dt, controls)` (faz os subpassos: `n = ceil(dt*120)`), `hud()` → objeto da seção 12 reutilizado, `result` (quando terminado), `drain()` → eventos `[{type,...}]` para app/áudio/HUD (`countdown{n}, go, lap{n,time,best}, checkpoint, overtake{pos}, finish{pos}, eliminated{name}, radar{speed}, drift{points}, shift{quality}, busted, evaded, milestone{…}, message{text}`), `skipIntro()`, `resetPlayer()`, `allVehicles()` (corrida + tráfego + polícia), `dispose()`.

Modos (`event.mode`): `circuito, sprint, eliminacao, duelo, arrancada, drift, radar, contrarrelogio, pedagio, fuga, livre`.

`result`: `{ eventId, mode, win, pos, total, time, bestLap, lapTimes, topSpeed, score, radarSum, pursuit, dnf, medal:0..3, standings:[{name,carId,time,pos,isPlayer}] }`.

## 11. Carreira (`src/career`)

- `routes.js`: `ROUTES { chave: { name, waypoints, closed, avoid?, reverse? } }`.
- `events.js`: `EVENTS[]` e `CHAPTERS[]`. Evento: `{ id:'c03-e05', chapter, name, mode, route, reverse?, laps, env, opponents:[{name,carId,skill,upg 0..4,aggression}], traffic 0..1, police 0..5, goal:{…por modo}, rewards:{cash,rep,part?}, required:bool, boss?:rivalId, brief }`.
- `rivals.js`: os 12 da lista **A Dúzia Rubra**. `story.js`: falas e cenas por gatilho.
- `profile.js`: `Profile` (3 vagas em localStorage, versionado, exportar/importar texto, autosave, estatísticas). `career.js`: `class Career`: `new Career(profile)`, `chapters()`, `eventsOf(ch)`, `status(eventId) 'bloqueado'|'novo'|'disputado'|'vencido'`, `canChallengeBoss(ch)`, `requirements(ch)`, `complete(result)` → `{ cash, rep, unlocked:[…], story:[…], levelUp }`, `buyCar, sellCar, buyUpgrade, buyPart, setCustom, selectCar, playerSetup()` → `{carId, upgrades, custom, name, perf}`, `milestones(ch)`, `progress()` 0..1.
- Meta: **8 horas** de percurso principal (mínimo obrigatório), comprovadas por `tools/sim-career.mjs`.

## 12. Objeto do HUD (`session.hud()`)

```js
{ mode, state, env, time, countdown: 3|2|1|0|null,
  speed /*km/h*/, gear, rpm, idle, redline, limiter, nitro:0..1, nitroActive, boost:0..1, damage:0..1, manual:bool,
  pos, total, lap, laps, lapTime, bestLap, lastLap, progress:0..1, wrongWay, offRoute,
  standings: [{ name, pos, gap /*s*/, isPlayer, finished, out }],
  goal: { label, value, target, unit, timeLeft, medal /*0..3*/, medals:[b,p,o] } | null,
  drift: { total, current, mult, angle, active, chain } | null,
  drag:  { dist, length, window:[rpmMin, rpmMax], quality, rival: { name, dist } } | null,
  radar: { list: [{ speed, done }], next /*m*/, sum, target } | null,
  police:{ state, heat, evade, busted, units, bounty, time, nearest } | null,
  map: { x, z, yaw, route: Route|null, checkpoint: {x,z}|null, markers: [{ x, z, yaw, kind:'rival'|'policia'|'bloqueio'|'evento'|'loja'|'garagem'|'posto'|'radar'|'destino', color, label }] },
  prompt: { text, action } | null }
```
`Hud` (`src/ui/hud.js`): `new Hud(root, app)`, `show(mode)`, `hide()`, `update(dt, hud)`, `notify(ev)` (eventos de `session.drain()`), `setPaused(b)`.

## 13. Interface (`src/ui`)

`UI` (`src/ui/ui.js`): `new UI(root, app)`, `show(screen, params)`, `back()`, `hide()`, `current`, `toast(text, kind)`, `loading(p, label)`, `update(dt)` (navegação por `app.input.pressed`). Telas: `abertura, titulo, vagas, central, eventos, lista, garagem, loja, preparacao, visual, mapa, historia, resultado, pausa, opcoes, controles, estatisticas, creditos, carregando`. Tudo navegável por **teclado, controle, mouse e toque**.

`app` (fachada; `src/game/app.js`): `profile, career, settings, input, audio, session, world, showroom, bus, state` e ações `newGame(slot,name), loadGame(slot), deleteGame(slot), save(), goTitle(), goGarage(), freeroam(), startEvent(id), restart(), quitEvent(), resume(), pause(), finishResults(), applySettings(partial), setGps(x,z,label)`. Configurações: `{ quality, scale, retro, motionBlur, fov, shake, units:'kmh', volMaster, volMusic, volSfx, volEngine, difficulty, autoGear, steerAssist, abs, tc, vibration, hudScale, minimapRotate, camera, language:'pt-BR' }`.

## 14. Áudio (`src/audio`)

- `AudioEngine` (`audio.js`): `new AudioEngine(settings)`, `unlock()` (gesto do usuário), `setVolumes({master,music,sfx,engine})`, `update(dt, { camera, player, vehicles, police, env, session, paused })`, `play(nome, { pos, vol, pitch })`, `music` (instância de `Music`), `suspend()/resume()`. Nomes de `play`: `ui_move, ui_ok, ui_back, ui_error, ui_buy, ui_upgrade, countdown, go, lap, checkpoint, win, lose, nitro_on, shift, backfire, blowoff, hit_light, hit_heavy, hit_metal, scrape, glass, land, prop, horn, siren_whoop, radio_open, radio_close, busted, evaded, radar_flash, drift_bank, cash, unlock, camera`.
- `Music` (`music.js`): `new Music(audioContext, outputNode)`, `play(contexto)` com `menu, garagem, corrida, drift, arrancada, perseguicao, chefe, livre, vitoria, derrota, historia`, `stop(fade)`, `next()`, `setIntensity(0..1)`, `now { title, artist }`, `onTrack(cb)`, `TRACKS` (biblioteca para a tela de opções).

## 15. Laço principal (`src/game/app.js`)

Por quadro: `input.update` → `session.update(dt, controls)` → `world.update` → `cameraRig.update` → `CarVisual.draw` de cada veículo visível → `vehicleFx.update` → `audio.update` → `renderer.render` → `hud.update`/`ui.update` → esvazia `vehicle.events`.
