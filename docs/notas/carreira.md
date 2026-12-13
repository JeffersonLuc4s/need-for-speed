# carreira — formatos que os outros módulos consomem

## Dados
- `book.js` (dados crus das provas) → `events.js` (`EVENTS`, `CHAPTERS`, `MILESTONES`). `goal` e `legs` seguem `docs/notas/modos.md`; chefe é um evento só, `cNN-chefe`, com `boss` e 3 `legs`.
- `routes.js`: 76 rotas; `dev/carreira.html?p=0..3` desenha todas. `extras.js`: emblemas, radares fixos e trechos de drift do modo livre.
- `node tools/check-career.mjs` valida tudo em segundos; `node tools/sim-career.mjs` joga a campanha com a física real (`--est` estima, `--so N` um capítulo, `--v` prova a prova).

## `Career`
- `chapters()` → `[{ id, n, name, subtitle, district, rival, events, boss:[id], unlocked, done, wins, total, progress }]` (n=0 = prólogo); `current`, `cash`, `rep`, `level {level,name,next,from}`, `rivals`, `cast`, `car`, `garage()`.
- `eventsOf(n)` (com `status`, `best {time|score}`, `medal`), `status(id)`, `requirements(n)` → `{ ok, items:[{ id, label, value, target, ok }] }`, `canChallengeBoss(n)`, `milestones(n)` (o 1º é exigido, `optional` não), `progress()`.
- `complete(result)` → `{ cash, rep, unlocked:[{kind,id,label}], story:[ids], levelUp, medal, firstWin, record, fine, milestones, prize }`; com `prize`: `prizes(rivalId)` e `claimPrize(rivalId, 'carro'|'dinheiro'|'peca')`. `pursuit(stats, 'escapou'|'pego')` para o modo livre.
- `buyCar, sellCar, selectCar, buyUpgrade, buyPart, setCustom` → `{ ok, reason? }`. `buyPart` cobra e guarda; `setCustom` aplica e cobra só o que faltar (o `total` da interface é ignorado). `carOffers()`, `upgradeOffers()`, `resale(car)`.
- `nextStory()` → próxima cena ou `null`; `trigger('loja'…)` para primeiras vezes.

## Pedidos
- **base** (atendido em `app.js`): chamar `career.freeTick(vehicle, dt, session.mode !== 'livre')` a cada quadro em que o jogador dirige, antes de esvaziar `vehicle.events`. É o que conta quilômetros, saltos, batidas e tempo de nitro e, no modo livre, coleta emblemas, radares e drift; devolve `null` ou avisos `[{ type:'emblema'|'radar'|'drift', name, cash, … }]` para o HUD/toast.
- **menus**: na central, com `career.canStartRonda`, um botão “Nova Ronda” que confirma e chama `career.startRonda()` (recomeça a lista com rivais mais fortes; garagem, dinheiro e reputação ficam).
- **modos** (corrigido: `arrancada.js` agora devolve `autoGear` em `exit()`): nada pendente. A arrancada da Faísca continua como última perna.
- **ia** (defeito medido): `PoliceManager._plotRoad` (police.js:233) lê `this.road.s` com `this.road` nulo quando o jogador está a mais de 60 m de qualquer via: exceção que derruba a sessão. Falta a guarda `this.road &&`.
