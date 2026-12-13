# Trilha Sonora — Relatório Final (`musica`)

| Título | Artista | Gênero | BPM | Tom | Dur | Contexto | Pico / RMS (dBFS) |
|---|---|---|---|---|---|---|---|
| Asfalto Molhado | Banda V8 | Drum'n'Bass | 172 | Fm | 2:47 | corrida | -1.90 / -14.49 |
| Marcha Quente | Núcleo Rubro | Big Beat | 132 | Em | 2:55 | corrida | -1.19 / -15.06 |
| Fumaça no Píer | Subsolo 04 | Electro Breaks | 134 | Dm | 2:52 | corrida | -2.20 / -15.75 |
| Pistão e Ferrugem | Aço Frio | Rock Industrial | 140 | C#m | 2:45 | corrida | -2.49 / -14.62 |
| Tambor da Madrugada | Coletivo Litoral | Funk / Maculelê | 130 | Gm | 2:43 | corrida, livre | -2.37 / -14.29 |
| Sinal Verde | Circuito Sul | Techno Acid | 138 | Am | 2:47 | corrida | -2.20 / -14.94 |
| Sirene no Espelho | Unidade Zero | Perseg. Industrial | 152 | Bm | 2:32 | perseguicao | -2.41 / -14.45 |
| Cerco Fechado | Banda V8 | DnB Tenso | 174 | D# Fríg | 2:35 | perseguicao | -2.60 / -14.72 |
| Dúzia Rubra | Aço Frio | Rock Chefe | 146 | F#m | 2:51 | chefe | -3.71 / -14.73 |
| Corte no Vermelho | Núcleo Rubro | Neurofunk Chefe | 168 | Cm | 2:40 | chefe | -2.44 / -15.58 |
| Pneu Cantando | Lado B Porto | Hip-Hop Drift | 96 | D#m | 2:40 | drift | -2.06 / -14.55 |
| Quarto de Milha | Turbina 99 | Electro-Rock | 148 | G#m | 2:23 | arrancada | -2.53 / -14.84 |
| Brisa do Cais | Trio Baía | Samba-Rock | 114 | A Dór | 2:57 | livre, drift | -1.13 / -15.24 |
| Néons da Avenida | Faróis Altos | Synthwave | 118 | Dm | 2:59 | livre | -1.25 / -15.02 |
| Chave na Ignição | Garagem 12 | House Escuro | 120 | Cm | 3:04 | menu, garagem | -2.52 / -14.46 |
| Óleo e Cromo | Lado B Porto | Trip-Hop Garagem | 92 | Fm | 3:08 | menu, garagem | -2.34 / -14.93 |
| Memória do Asfalto | Trio Baía | Cinematográfico | 86 | Gm | 2:36 | historia | -3.27 / -14.99 |
| Bandeirada | Corte de Giro | Vinheta Vitória | 136 | C Mix | 0:07 | vitoria | -3.45 / -14.34 |
| Motor Fundido | Corte de Giro | Vinheta Derrota | 84 | Dm | 0:06 | derrota | -2.08 / -14.33 |

**Medições (`dev/musica.html`, 19/19 via OfflineAudioContext, 0 erros de console):** picos -1.13 a -3.71 dBFS (< -1 dB); RMS faixas completas -15.75 a -14.29 dBFS (variação **±0.73 dB**, meta ±1.5 dB); DC ≤ 0.00079; silêncio máx 0 s; 0 NaN; centroide 790–2675 Hz; teoria musical 19/19 OK (0 notas fora da escala, 0 choques de semitom sustentados); simulação longa (24.000 passos): 0 nós vazados em 190.500 criados, pico 30/48 vozes, 0.008 ms/quadro (meta ≤ 0.3 ms).
**Integração:** `import { Music, TRACKS } from './music.js'`. Instancie `new Music(ctx, musicGain)` (ou `new Music()` e depois `music.attach(ctx, musicGain)` ao desbloquear o áudio); contrato completo: `play(ctx)`, `stop(fade)`, `next()`, `setIntensity(0..1)`, `now`, `onTrack(cb)`, `suspend()`, `resume()`, `dispose()`, `TRACKS`. Todos os 7 módulos importam sem DOM/WebAudio no Node.
**Limitações:** síntese 100% procedural sem amostras externas (cortes vocais são formantes sintéticos); guitarra usa waveshaping + filtro de gabinete leve para manter custo < 0.01 ms/quadro.
