# Labyrinth-Quiz

Canvas-basiertes Labyrinth: 2–6 Teams navigieren ein 16×16-Labyrinth, sammeln
Symbole ein und öffnen Türen durch richtige Antworten. Ziel: mit allen Symbolen
das Ziel erreichen.

## Dateien

| Datei | Rolle |
|-------|-------|
| `Labyrint-Quiz/index.html` | Lehrergerät (Setup, Canvas-Board, Fragen-Bewertung) |
| `Labyrint-Quiz/js/labyrinth.js` | Lehrer-Spiellogik + `GameSync`-Wrapper, Spielwähler (`selector`), Kick (`seat`) |
| `Labyrint-Quiz/js/play.js` | Schülergerät (`play.html`) + eigener `GameSync`-Wrapper, Team-Beitritt (`seat`) |
| `Labyrint-Quiz/js/maze.js` | `SeededRNG` + `MazeGenerator` (Recursive Backtracker) |
| `Labyrint-Quiz/js/renderer.js` | `MazeRenderer` (Canvas: Labyrinth, Figuren, Animationen) |
| `Labyrint-Quiz/board.html` | Tafelansicht |
| `Labyrint-Quiz/solo.html` | Einzelspieler (rein lokal, Stoppuhr + Highscores) |
| `Labyrint-Quiz/designer.html` | Labyrinth-Editor (Wände/Türen setzen) |
| `Labyrint-Quiz/admin.html` | Verweis auf `../admin.html` |

**Ordnername** ist `Labyrint-Quiz` (ohne „h").

## Aufbau über den gemeinsamen Kern (seit Phase 3)

Labyrinth läuft über `js/game-session.js`
([architektur.md → Kern](../architektur.md#schreibmodell)); `index.html`,
`play.html` und `board.html` binden `../js/game-session.js?v=8` ein
(`labyrinth.js?v=7`, `css/labyrinth.css?v=2`, `play.js?v=5`).

- **Storage:** `labyrinth.js`, `play.js` und `board.html` definieren je
  `_labCore = gsCreateStorage({apiPrefix:'labyrinth-', lsKey:c=>'lab_'+c,
  lsScanPrefix:'lab_', apiBase:…, serverCheck:'protocol', sanitize:_labSan,
  sseRetryMs:2000, defaultTitle:'Labyrinth-Quiz'})` (`play.js` zusätzlich
  `pollMs:500`). `GameSync` (labyrinth.js, play.js) und `BoardSync` sind dünne
  Wrapper mit den alten code-first-Signaturen (`save(code,state)`,
  `mutate(code,fn,tries)`, `unsubscribe()`). Der Registry-Scan über `lab_`
  ignoriert Einträge ohne `meta` (z. B. `lab_myteam_<CODE>`).
- **Spielwähler:** `const selector = gsCreateSelector({storage:_labCore,
  statusLabels:{playing,rolling:'🟢 Läuft', finished:'🏁 Beendet'}, …})`;
  die öffentlichen Namen (`showGameSelector`, `createNewGame`, `_gsEnter`, …)
  delegieren. `statusLabels` muss `rolling` kennen (der Kern-Default nur
  `playing`/`finished`).
- **Team-Beitritt/Kick:** `gsCreateTeamSeat({storage:_labCore, exclusive:true,
  savedKey:c=>'lab_myteam_'+c, …})` in `play.js` (`join`, `check`, `reconnect`,
  `claim`, `forget`) und `labyrinth.js` (`kickTeam` → `seat.release`).
  **`storage` ist `_labCore`, nicht `GameSync`.**
- **Fehlerbehebung `play.html`:** Seit f8e41f7 fehlte die Zeile
  `<div class="play-screen" id="team-select-screen">`; die Teamwahl stand
  ungestylt oben links, blieb auf dem Spielbildschirm sichtbar und „belegt“
  erschien erst nach Reload. Wiederhergestellt: Teamwahl gestylt, nach der
  Wahl ausgeblendet, „belegt“ live.
- **Reset:** `resetGameToSetup` leert `takenTeams` per `mutate`
  (`sgMarkReset`); auch der Plain-Save-Rückfall (CAS gescheitert) schreibt
  `{withTakenTeams:true}`.
- **Verhaltensdeltas (unsichtbar bzw. klein):** Fehlendes Spiel meldet jetzt
  „Spiel nicht gefunden.“ (vorher `Spiel "CODE" nicht gefunden.`); Reconnect
  500 statt 200 ms nach SSE-`reconnect`, Offline-Poll 500 statt 1000 ms,
  sofortiger Poll nach SSE-Fehler; Dedup über alle Kanäle; `reconnect` führt
  ein während der Abwesenheit gekicktes Team direkt zur Teamwahl; die Kartenliste
  sortiert nach `updatedAt||createdAt`.
- **Spielcode ohne schwebendes Badge:** `showCodeBanner()` ruft nicht
  `selector.showCodeBanner()` auf, sondern füllt feste Stellen: Setup
  (`#setup-code-banner`), Kategorien (`.lab-code-line`) und die Kopfzeile des
  Spielfelds (`#lab-header-code` → `play.html`, `#lab-header-board` → `board.html`);
  auch beim Wiedereintritt in ein laufendes Spiel.
- **`sanitize`-Hook (`_labSan`, seit Phase 7):** klemmt Zahlen mit `gsSafeNum`
  (`teams[].score/symbolsFound`, `currentTeamIdx`, `diceValue`, `stepsRemaining`,
  `diceValues[]`, `config.teamCount/symbolsPerTeam/timerSeconds/mazeSize`,
  `activeQuestion.teamIdx`); `board.html` escaped den Teamnamen (`_bEsc`).
  **N23:** PHP liefert ein leeres `config` (im Setup) als `[]`; der Hook macht
  daraus wieder `{}`.
- **F5 bei offener Frage (N30):** Vorher blieb das aktive Team danach dauerhaft
  blockiert. `restoreQuestion` (beim Start der Spielansicht) zeigt dieselbe Frage
  (bzw. das Ergebnis mit „Weiter“, bzw. „Warten auf die Lehrkraft“), ohne neu zu
  wählen oder zu speichern; die Restzeit kommt aus `gsElapsedSec('lab_qstart_' +
  code, frageId)`. Ist die Frage nicht auffindbar, erscheint der Knopf „Zug beenden“.
- **`kickTeam`:** Bei `null` zeigt die Lehrkraft das Team nicht als frei (unverändert,
  ohne Meldung).

## Besonderheit: Labyrinth wird nicht gespeichert, sondern rekonstruiert

Der Spielstand enthält nur `seed` + `config`; das eigentliche Grid wird auf jedem
Gerät aus dem Seed neu erzeugt (`buildLocalGrid`). Das hält die Spielstände klein.

## Spielmechanik & Punkte

| Aktion | Punkte |
|--------|--------|
| Symbol eingesammelt (richtig) | +10 |
| Tür geöffnet (richtig) | 0 |
| Ziel + alle Symbole | +50 Bonus |
| Falsche Antwort | 0 |

**Weitergehen nach einer Frage:** Eine Tür- oder Symbolfrage kostet einen Zug. Bei
richtiger Antwort geht das Team mit den übrigen Zügen weiter (`phase = 'direction'`),
bei falscher Antwort oder ohne Restzüge ist das nächste Team dran (Solo: neu würfeln).
Liegt direkt hinter der Tür ein eigenes Symbol, folgt sofort die Symbolfrage.

**Türen** sind von beiden Seiten passierbar (`getDoorOnPassage` in `maze.js`, genutzt
von `play.js` und `solo.html`): Frage richtig → Team steht dahinter, die Tür bleibt an
ihrem Platz und muss beim nächsten Durchgang neu geöffnet werden. Früher ging das nur
von einer Seite; seit Türen nicht mehr umschwenken, sperrte das Teams dauerhaft aus.

Exklusiver Team-Beitritt über `takenTeams` (jetzt `gsCreateTeamSeat` im Kern,
siehe `CLAUDE.md → ## Exklusiver Team-Beitritt`).

## Sync-Besonderheiten (behobene Fallstricke)

- **`_rev`-Echo-Filter:** `postState` übernimmt `_lastStateRev` erst aus der
  **bestätigten** Server-Antwort (nicht optimistisch vorab) — sonst würde ein
  fehlgeschlagener POST alle folgenden Fremd-Updates als „veraltet" verwerfen.
  Veraltete Echos werden komplett ignoriert (nicht mehr aufs Canvas gerendert).
- **Kick-Härtung:** `handleKicked` stoppt laufende Würfelanimation (`diceAnimId`)
  und Timer; `postState` bricht bei `myTeamId===null` ab; nach Kick wird die
  Teamauswahl neu abonniert.
- **Renderer-Leak:** `MazeRenderer.destroy()` meldet den Resize-Listener ab; vor
  jeder Neuanlage eines Renderers (index/play/board/solo) aufgerufen — sonst
  zeichneten alte Renderer beim Fensterresize ihren alten Zustand.
- **XSS:** `color`/`emoji`/`symbolIcon` bei der Deserialisierung (`_san`) geklemmt.
- **Board-Poll (board.html):** Change-Detection + 1000 ms Intervall (statt
  400 ms ohne Vergleich).

## Wichtige Funktionen

`labyrinth.js`: `convertRQtoLabyrinth` · `buildSetupUI` · `placeTeamSymbols` ·
`applyRemoteState` · `showTeacherEvalModal` / `resolveOpenQuestion` ·
`renderBoard` · `kickTeam` · `showResult`.
`play.js`: `buildLocalGrid` · `onRemoteUpdate` · `rollDice` /
`chooseDirection` · `showQuestionModal` · `resolveQuestionResult` · `postState` ·
`handleKicked`.
`maze.js`: `MazeGenerator.generate` / `addExtraConnections`.
`mc-options.js`: `labMcOptions(container, q, onDone)` → `{ finish() }`, gemeinsame
MC-Antwortauswahl für `play.html` und `solo.html`. Bei mehreren richtigen Antworten
(`mcIsMulti`) an-/abwählen + „Auswahl bestätigen“, richtig nur bei exakt vollständiger
Auswahl; `activeQuestion.multi` steuert den Hinweis auf Tafel, Zuschauer- und Lehrkraft-Ansicht.
`maze-look.js`: `drawMazeScene` (Boden, Schatten, Mauern) / `drawMazeDoor` /
`mazeLookReady`; auch vom Designer genutzt. Texturen `Labyrint-Quiz/img/boden.webp`,
`mauer.webp`, `tuer.webp` (kachelbar, aus dem Canva-Design „Labyrinth-Texturen“).
Zum Austauschen gleich benannte quadratische Bilder ablegen und `MAZE_TEX_VERSION`
erhöhen. Fehlen die Bilder, wird einfarbig gezeichnet.
**Labyrinth immer ganz sichtbar:** `MazeRenderer` nimmt das größte Quadrat, das in den
Behälter (`canvas.parentElement`) passt, und prüft das per `ResizeObserver` und vor jedem
Zeichnen (`fit()`). Dafür braucht der Behälter `min-height:0`/`min-width:0`; Spielansichten
hängen an `position:fixed`/`height:100%`, nie an `100vh` (zählt auf iPad/Handy die
Browserleiste mit). Hochformat: Labyrinth oben, Rest darunter; quer: nebeneinander.
`renderer.js`: `MazeRenderer.render` / `animateMove` / `animateDoorAlpha` /
`destroy`.
