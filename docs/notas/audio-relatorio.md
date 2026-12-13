# audio — relatório final

## O que existe
- `src/audio/engine.js`: `EngineBank`, `PlayerEngine` e `NpcEnginePool`. Pré-renderiza 8 ciclos periódicos (4 faixas de RPM × carga/alívio) por carro para todos os 16 modelos do jogador com ordens de ignição 4 tempos (`f = rpm/120*cyl`), layouts I4/B4/I6/B6/V8 cross-plane/V8 flat-plane/V12, formantes de escape/admissão, corte de giro picotando, turbo/supercharger e troca de marcha. Pool leve de até 6 motores NPC com pan estéreo, atenuação e Doppler próprio.
- `src/audio/sfx.js`: `SfxEngine` com os 34 one-shots do contrato (seção 14), cooldown/teto de vozes e espacialização 3D opcional, além de 10 laços contínuos pré-alocados: pneu (seco/molhado), rolagem + spray, brita/terra/grama, vento, raspão, nitro, chuva, helicóptero policial (heat ≥ 4), estática de rádio e até 2 sirenes brasileiras (wail/yelp/bitonal) com Doppler.
- `src/audio/ambience.js`: `AmbienceEngine` com 4 leitos cruzados por distrito (`urban`, `ocean`, `port`, `serra` com grilos noturnos) e reverberação de túnel/viaduto via `ConvolverNode` com IR estéreo procedural (1,15 s) ativada pela flag `tunnel[]` e `overpasses`.
- `src/audio/audio.js`: `AudioEngine` com barramentos `master`, `engine`, `worldSfx`, `ui` (ativo em pausa/menus), `music` (acoplado estaticamente a `Music` de `./music.js`), compressor + limitador em −1,5 dBFS, ducking em eventos-chave, `unlock()` robusto (Chrome/iOS), `suspend()/resume()` e troca de carro/sessão sem cliques nem vazamentos.
- `dev/audio.html`: bancada offline/interativa com espectrograma e forma de onda 1000→8000 RPM, métricas dos 16 motores, 34 SFX e simulação de corrida de 60 s.

## Medições (`dev/audio.html` + `node tools/check.mjs`)
- **Import Node (`check.mjs`)**: 0 violações em `src/audio/{audio,engine,sfx,ambience}.js` e `music.js`; zero erros de console no Chrome.
- **CPU (corrida simulada 60 s, 3600 quadros, 15 carros + 3 viaturas)**: média **0,078 ms/quadro** (meta ≤ 0,4 ms); pico de **39 vozes** (meta ≤ 40).
- **Preparo por carro**: máx. **110,2 ms** (meta ≤ 400 ms), em cache compartilhado por `carId`.
- **Qualidade de sinal**: pico global **−3,35 dBFS** (< −1 dBFS), **0 NaN**, DC máx. **5,4×10⁻⁹** nos motores e **0,001** nos SFX, emenda de laço máx. **0,046**, 0/34 SFX silenciosos ou clipados.
- **Distinção dos 16 motores (4000 RPM carga)**: centroides de **406 Hz** (`kaminari` B4) a **988 Hz** (`fulmine` V12), passando por I4 (426–569 Hz), V8 cross-plane (502–519 Hz), I6/B6 (602–685 Hz) e V8 flat-plane (792–802 Hz); varredura 1000→8000 RPM contínua no espectrograma.

## Integração com `app.js`
- Compatível direto com `src/game/app.js`: `new AudioEngine(settings)`, `audio.unlock()` no primeiro gesto do usuário (UI/Input), `audio.setVolumes(...)`, `audio.update(dt, { camera, player, vehicles, police, env, session, paused })`, `audio.play(nome, opts)`, `audio.music.*`, `audio.suspend()/resume()`. Lê `vehicle.events` sem mutar o array.

## Limitações e pedidos
- **Pedido a `base`/`menus`**: garantir chamada de `app.audio.unlock()` no primeiro evento `pointerdown`/`keydown` da tela de abertura/título para desbloquear o `AudioContext` em navegadores restritivos.
- **Limitação**: o preparo dos 8 buffers do carro do jogador ocorre de forma síncrona (~50–110 ms) na primeira troca de carro; pré-aquecer durante a tela de carregamento da corrida elimina qualquer engasgo no quadro 0.
