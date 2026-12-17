# Risiko-Quiz

Jeopardy-artiges Quiz-Brett für die Klasse. **Master-Spiel** des Projekts: Der
Risiko-Quiz-Admin (`../admin.html`) ist der zentrale Frageneditor, und das
`questions.json`-Format ist das Master-Format.

## Dateien

| Datei | Rolle |
|-------|-------|
| `risiko-quiz/index.html` | Lehrergerät (Setup, Brett, Fragen-Auflösung) |
| `risiko-quiz/js/game.js` | Spiellogik des Lehrergeräts |
| `risiko-quiz/view.html` | Schülergerät (Team wählen, MC beantworten, „Ich weiß es!"); mit `&tafel=1` direkt Tafel-/Zuschauermodus (Header-Button „📺 Tafel" im Lehrkraft-Board). Leere Felder (keine Frage in Kategorie/Stufe) erscheinen wie auf dem Lehrkraft-Board als „–" (`.cell-empty`) |
| `risiko-quiz/practice.html` | Freistehender Übungsmodus (kein Server) |
| `risiko-quiz/index.html` (Screen) / `admin.html` | Admin = zentrale Fragendatenbank |
| `risiko-quiz/js/shared.js` | `StorageManager` (Wrapper über den Kern `_rqCore`) + `GameModel` + `MDParser` (von allen Quiz-Spielen genutzt!) |
| `js/game-session.js` | Gemeinsamer Kern (Storage, Spielwähler, Team-Beitritt/Kick, Guard); von index/view/admin/practice und Root-`admin.html` vor `shared.js` eingebunden |
| `risiko-quiz/css/game.css`, `admin.css` | Styles (Dark-Standard, `body.light`) |

`shared.js` ist die Grundlage der zentralen `admin.html` und wird von mehreren
Spielen mitgenutzt — Änderungen dort wirken breit.

## Aufbau über den gemeinsamen Kern (seit Phase 5)

Das Risiko-Quiz läuft über `js/game-session.js`
([architektur.md → Kern](../architektur.md#schreibmodell)). Die frühere `js/session-guard.js`
wurde in Phase 6 gelöscht (der Guard steckt im Kern). `shared.js` wird von genau
fünf Seiten geladen (`risiko-quiz/{index,view,admin,practice}.html` und
Root-`admin.html`); alle binden `../js/game-session.js?v=8` davor ein,
`shared.js?v=5` (übrige Stände: `game.js?v=6`, `admin.js?v=4`, `game.css?v=3`,
`admin.css?v=2`).

- **Kern-Objekt `_rqCore`** (direkt nach `StorageManager` in `shared.js`):
  `gsCreateStorage({apiPrefix:'', lsKey:c=>'rq_gamestate_'+c, serverCheck:'protocol',
  serialize (ohne categories, tiefe Kopie, schreibt `phase = status`), sanitize
  (`_sanitizeState`: Teamfarben, `team.id/score`, `history[].difficulty/scoreChange`
  klemmen, leere `[]` aus PHP wieder zu Objekten),
  cacheLoads:true, sseRetryMs:10000, defaultTitle:'Spiel'})`. `apiBase` wird aus
  `StorageManager._apiUrl` abgeleitet, damit die Überschreibung in der
  Root-`admin.html` (`./api.php`) auch für den Kern gilt.
- **`StorageManager` bleibt als Wrapper** mit allen alten Namen; die
  Spielstand-Methoden (`setGameCode`, `getGameCode`, `loadGamesRegistry`,
  `loadGameStateByCode`, `saveGameStateByCode`, `deleteGame`, `mutate(fn,tries)`,
  `subscribeGameState`, `loadGameState`/`saveGameState` mit Code) sind Einzeiler
  auf `_rqCore`. **Unverändert** bleiben `loadQuestions`/`saveQuestions`
  (zentrale Fragenbank), `saveGamesRegistry` (ohne Aufrufer) und der
  Legacy-Zweig ohne Code (`loadGameState`/`saveGameState` mit `rq_gamestate`).
  `gsCreateSelector` und `gsCreateTeamSeat` bekommen immer **`_rqCore`**, nie
  den `StorageManager`.
- **Option `cacheLoads`** (nur Risiko): jeder per `load`, Poll und SSE
  empfangene Stand wird roh in `localStorage` gespiegelt; „OK ohne `meta`" (Spiel
  gelöscht) liefert `null`, der Cache gilt nur bei Netz-/HTTP-Fehler. Ohne
  Spiegelung per SSE meldete der Poll-Rückfall nach einem kurzen Aussetzer einen
  alten `setup`-Stand (Review M1, in AP-5.fix1 behoben).
- **Spielwähler nur in `admin.js`:** `const selector = gsCreateSelector({storage:
  _rqCore, …})` liefert Spielliste und Löschen
  (`showGameSelector`/`deleteGameFromSelector` delegieren;
  `window._gsEnter = enterGame`). **`index.html`/`game.js` (`#join-screen`)
  bleiben bewusst unverändert:** Sie haben kein `#game-selector`/`#gs-code-input`
  (Ids `#join-code`/`#join-error`) und keine Spielliste, `joinGame` prüft vorab
  per `loadGameState`, ob das Spiel existiert („nicht gefunden"/„Verbindungsfehler"),
  und `createNewGame` baut Fragen und Slot-Screen auf. `createNewGame`
  (Code über `GameModel.generateUniqueGameCode()` mit Registry-Abgleich, weil
  `_rqCore.generateCode()` keine Kollision prüft) und `enterGame` bleiben im Spiel.
- **Registry-Codefilter:** Seit Phase 7 (N3) filtert der Kern selbst
  (`gsCreateSelector.show()` zeigt nur Codes `/^[A-Z0-9]{4,6}$/`); der frühere
  Adapter `_rqSelectorStorage` ist entfallen und `_rqCore` wird direkt übergeben.
- **Spielliste/Registry:** Weil `_rqCore.serialize` `phase = status` mitschreibt,
  zeigt die Spielliste „🟢 Läuft“/„🏁 Beendet“ statt immer „⚙ Setup“ (alte Spiele nach
  dem nächsten Speichern). Das tote Label „Pausiert“ wurde entfernt.

### Speichern der Lehrkraft (seit Phase 7)

Die Lehrkraft-Seite speichert **nicht** mehr per Plain-Save, sondern über
`StorageManager.saveTeacherState(gameData, {withTakenTeams, handledCell})`
(`autosave()` und „Menü → Speichern“ gehen nur darüber). Sonst überschrieb ihr
älterer `liveQuestion`-Stand eine gleichzeitige „Ich weiß es!“-Meldung (N7).

- **Warteschlange:** Alle Saves laufen durch **eine** Reihe, damit die Reihenfolge
  stimmt; Start/Reset (`withTakenTeams`) sind Plain-Saves an ihrer Stelle der Reihe.
  Ein **wartender** Autosave wird durch den neueren ersetzt (kein Rückstau bei
  langsamem Netz). Ein hängender Save hält die Reihe höchstens 10 s auf
  (`_SAVE_LIMIT_MS`). Nicht in der Reihe: das Anlegen in `createNewGame` und
  `kickTeam` (eigenes CAS über `seat.release`).
- **Zusammenführung:** Autosave = `mutate` mit `rqMergeTeacherState(snap, srv,
  handledCell)` (rein, in `shared.js`) auf einem tief kopierten Schnappschuss. Das
  Schülergerät schreibt nur die Felder der ersten fünf Zeilen; Punkte, `history`,
  `session` und Teamwechsel schreibt es nie (gewertet wird einmal auf der Lehrkraft-Seite).

| Feld | Regel |
|------|-------|
| `liveQuestion.stealCandidates` | gleiche Frage (`id` **und** `openedAt`): Vereinigung nach `teamId`, Eintrag der Lehrkraft hat Vorrang |
| `liveQuestion.teamPassedQuestion` | vom Server, solange die Lehrkraft die Frage nicht gewertet hat |
| `liveQuestion.autoResolved`, `autoCorrect`, `selectedMcIndex`, `selectedMcIndices` | vom Server, wenn `autoResolved` gesetzt und noch nicht gewertet; sonst Lehrkraft |
| `pendingCellAction` | vom Server; entfällt, wenn sie die zuletzt verarbeitete ist (`handledCellAction`), eine Frage offen ist oder das Spiel nicht läuft |
| `takenTeams`, `_rev` | vom Server (Beitritt/Kick sind eigene CAS-Schreibzugriffe); `takenTeams` nur dann aus dem Schnappschuss, wenn der Server den Reset der Lehrkraft noch nicht kennt |
| `resetCount` | **Übernahme mit Hinweis:** Ist der Serverwert höher (fremder Reset, zweiter Lehrkraft-Tab), wird nichts gespeichert; `saveTeacherState` ruft `onTeacherStateOutdated`, `game.js` übernimmt den Serverstand (`adoptServerState` → `loadGame(code, stand)`) und zeigt das Band `#rq-sync-notice`; danach speichern ihre Aktionen wieder |
| übrige Felder (`teams`, `session`, `status`/`phase`, `currentTeamIndex`, `activeTeamIds`, `boardSlots`, `meta`, andere `liveQuestion`-Felder) | Lehrkraft |

  „Gewertet“ heißt `resolved` **oder** Eintrag in `session.playedQuestions` („Weiß
  nicht“ setzt `resolved` nie). Ergebnis `null` → Plain-Save als Rückfall, außer
  der Server hat einen höheren `resetCount` (dann nie). „Menü → Speichern“
  (`saveFromMenu`) meldet einen Fehlschlag als Fehler; beim fremden Reset erscheint
  nur der Hinweis. Ohne Server meldet das Speichern den lokal geschriebenen
  Schnappschuss als Erfolg.
- **Schülergerät (`view.html`):** `selectMcOption`, „Ich weiß es!“ und „Weiß nicht“
  schreiben per `mutate`. Eine Meldung gilt nur für die gezeigte Frage
  (`questionKey` = `id|openedAt`, `mutateShownQuestion`); bei einer neueren Frage
  wird der neue Stand gezeigt statt zu schreiben. Schlägt das Speichern fehl,
  bleibt die Antwort wählbar. Der Knopf „Gemeldet“ kommt aus `teamPassedQuestion`
  im Stand (auch nach F5). `handleTeamAction` übernimmt eine MC-Auswahl ohne
  `autoResolved` nicht (nur Echo) und übernimmt gemeldete `stealCandidates` vor dem
  Zweig „Weiß nicht“.
- **Akzeptierte Reste:** Der Rückfall-Plain-Save kann eine gleichzeitige Meldung
  überschreiben (nur nach Fehler oder sechs Konflikten) und überschreibt, wenn er
  selbst über 10 s hängt, einen neueren Stand; eine noch gecachte alte `view.html`
  schreibt weiter per Plain-Save. Zwei Lehrkraft-Tabs mit **gleichem** `resetCount`
  überschreiben sich gegenseitig; öffnet ein zweiter Tab ein laufendes Spiel,
  verwirft `loadGame` wie bei F5 die offene Frage.

### Exklusiver Beitritt (Entscheidung E2, seit Phase 5)

Bewusste Verhaltensänderung: Jedes Team kann nur von **einem** Schülergerät
gewählt werden, wie in den anderen Team-Spielen
([architektur.md → Kern](../architektur.md#schreibmodell), Kopfkommentar
`gsCreateTeamSeat`).

- **Schülergerät (`view.html`):** `seat = gsCreateTeamSeat({storage:_rqCore,
  exclusive:true, savedKey:c=>'rq_myteam_'+c, teamIds, guard:{…exempt:isTafel}})`.
  Die Team-Ids sind **Zeitstempel** (`team.id`), keine Array-Indizes, daher
  `teamIds` explizit; `takenTeams` und Aufrufe aus `onclick`/Dataset müssen
  Zahlen enthalten (Kick-Knopf: `Number(card.dataset.teamId)`).
  Belegte Teams erscheinen als „belegt" (`.vq-team-option.taken`) und sind nicht
  klickbar; `joinTeam` ist `async`: bei `false` (belegt **oder** ungesehener
  Reset) wird der frisch geladene Stand durch den normalen Update-Handler
  gegeben (Guard meldet ab bzw. Teamliste neu), bei `null` die Teamliste neu
  gezeichnet plus „Verbindungsfehler …".
  Zuschauer-Option und Tafelmodus (`?tafel=1`) rufen nie `claim` auf.
- **Reconnect:** Nach einem Neuladen übernimmt das Gerät seine gespeicherte Wahl
  (`rq_myteam_<CODE>`, daneben `rq_myteam_<CODE>_rc` mit dem `resetCount`; nach einem
  Reset bei geschlossenem Gerät wird sie verworfen), einmalig pro Seitenaufruf,
  nicht für die Tafel.
- **Kick (Lehrkraft, `game.js`):** In der Teamleiste zeigt jede Karte einen
  grünen Punkt (belegt) und einen ✕-Knopf; `kickTeam` ruft `seat.release`; bei
  `null` (z. B. HTTP 500 beim Speichern) wird der Serverstand geladen und das
  Team nur bei Erfolg als frei gezeigt, sonst erscheint eine Meldung. Das
  gekickte Gerät sieht „Du wurdest vom Spielleiter getrennt…" und landet in der
  Teamwahl (`handleKicked`, `'lost-seat'`).
- **Platz wird freigegeben** bei Teamwechsel (`switchTeam`) und „Spiel
  verlassen" (`leaveGame`): erst `seat.forget()`, dann `seat.release`, sonst
  würde `check()` das eigene Fehlen als Kick werten. (QuizPfad `backToJoin` und
  Leiterspiel `leaveGame` machen das seit Phase 7 ebenso.)
- **Teamwahl endet mit dem Spielende:** Im Zweig `finished` ruft `view.html`
  `seat.forget()`; sonst würde ein Gerät nach „Nochmal spielen" ein Team
  übernehmen, das inzwischen ein anderes Gerät belegt.
- **Belegungs-Poll:** Die Lehrkraft lädt `gameData` nur einmal und bekäme
  Beitritte/Kicks sonst nie mit. `startTakenTeamsPoll()` (alle 1,5 s, übernimmt
  nur `takenTeams`) läuft nur **während des Spiels**: gestartet in `startGame()`
  (auch „Fortsetzen"), gestoppt in `showEndScreen`, `replayGame`, `resetGame`.
- **Reset/Neustart:** `resetGame`/`replayGame` beenden zuerst still Modal,
  Fragen-Timer, Team-/Zellen-Abfragen und den verzögerten Endbildschirm
  (`discardQuestion`, ohne zu werten oder zu speichern), behalten `activeTeamIds`
  (eine leere Liste gilt im Teams-Screen als „alle“) und setzen die Klau-Phase zurück.
- **Start/Reset:** `startGame`, `resetGame` und `replayGame` setzen
  `gameData.takenTeams = []` ausdrücklich (`sgMarkReset` leert nur ein schon
  vorhandenes Array) und speichern mit `autosave({withTakenTeams:true})`; alle
  übrigen Saves sind Plain-Saves (der Server mergt `takenTeams`, `resetCount`
  liegt in `gameData`).
- **Altbestand:** Ein laufendes Spiel ohne `takenTeams` im Stand löst keinen
  falschen Kick aus. Ein Gerät, das schon vor dem Update im Team saß, belegt
  nichts; erst nach dem Neuladen gilt die Exklusivität.

### Verhaltensänderungen gegenüber vorher

- **Offline-Spielliste:** `rq_games_registry` wurde von keiner Stelle
  geschrieben, die Liste war offline immer leer. Jetzt scannt der Kern
  `rq_gamestate_*` (der Legacy-Schlüssel `rq_gamestate` zählt nicht mit).
- **SSE-Wiederaufnahme:** Bisher 2 Versuche (1 s/2 s), dann dauerhaft Polling.
  Jetzt sofort Polling und nach 10 s (`sseRetryMs`) ein neuer SSE-Versuch;
  ein kurzer Aussetzer beendet SSE also nicht für das ganze Gerät.
- **Kein Beitritt über `http` ohne erreichbare API:** `serverCheck:'protocol'`
  prüft nur `file:`; ist die API über `http` nicht erreichbar, liefert `claim`
  `null` („Verbindungsfehler"), die Teamwahl gelingt nicht (wie im Labyrinth,
  anders als in Spielen mit `serverCheck:'head'`). Über `file://` funktionieren
  Beitritt, „belegt", Reconnect und Freigabe weiter (nur per Node-Attrappe
  nachgewiesen).
- **Kleinigkeiten:** Beim Laden steht „Lade Spiele…" kursiv; das Löschen-Symbol
  der Spielkarte nutzt `.gs-game-actions .gs-btn-delete` (gleiche Werte wie
  vorher). Cache-Bust-Stände: siehe oben (`shared.js?v=5`, `game.js?v=6`, `admin.js?v=4`,
  `game.css?v=3`, `admin.css?v=2`).

## Ablauf

1. **Spielwähler / Join** (`index.html`): Lehrkraft erstellt Spiel (→ Code) oder
   setzt ein laufendes fort. Schüler geben Code ein → Weiterleitung zu `view.html`.
2. **Setup**: Slots (Kategorie-Spalten) wählen, Teams zusammenstellen,
   Einstellungen (Startkapital, Timer an/aus, Timer-Sekunden, negatives Konto,
   Antwort anzeigen, Steal-Modus).
3. **Spiel**: Brett aus Slots × 5 Schwierigkeiten (100–500). Team wählt Zelle,
   Frage öffnet sich. MC wird vom Schülergerät ausgewertet, offene Fragen von der
   Lehrkraft (Richtig/Falsch erscheinen sofort). Die Lösung sieht vorher nur die
   Lehrkraft (SL-Infobox); für alle wird sie erst nach der Wertung (bzw. nach der
   Klau-Phase) freigegeben — sonst wäre „Ich weiß es!" sinnlos. Einen Button
   „Lösung für alle zeigen" gibt es nicht mehr. „Weiß nicht" drückt nur das Team
   am Zug auf seinem Gerät (Steal-Modus), nicht die Lehrkraft.
   **Punkte-Animation** erst beim Schließen der Frage (zurück in der Übersicht):
   jedes Team mit geändertem Punktestand bekommt „+N"/„−N" direkt über seinem
   Punktestand — Lehrkraft-Board (`scoresBeforeQuestion` in game.js) und
   Schüler/Tafel (`shownScores` in view.html, Punkte während offener Frage
   eingefroren). Gemeinsame Funktion `rqFloatScoreDelta` (shared.js).
   Schülergerät: „🚪 Spiel verlassen" (`leaveGame`) → zurück zu `index.html`.
4. **Steal-Modus / Übernahme** (optional, nur offene Fragen):
   - **Melden:** Teams mit ≥100 Punkten drücken „Ich weiß es!", **solange das Team
     am Zug noch nicht entschieden hat** (Antwort gewertet oder „Weiß nicht").
     Danach lehnt der CAS in `pressIchWeissEs` jede Meldung ab
     (`stealPhase`/`resolved`/`teamPassedQuestion`/`autoResolved`/`answer`).
   - **„Weiß nicht"** kostet das Team am Zug immer fest **−100** (`STEAL_PENALTY`,
     der frühere Schalter „Abzug bei Weiß nicht" / `stealPenalty` entfällt);
     eine falsche Antwort kostet den Feldwert.
   - **Zeit:** Mit der Entscheidung steht der Timer auf allen Ansichten still
     (Lehrkraft: `startStealPhase`, Schülergerät: `syncSQTimer`).
   - **Übernahme:** Nur gemeldete Teams antworten, automatisch in
     Meldereihenfolge (Reihenfolge der `stealCandidates`-Liste = Annahme durch den
     Server), jedes mit **neuem Timer** (`liveQuestion.stealOpenedAt`, volle
     `timerSeconds`). Richtig → +Feldwert, Ende; falsch oder Zeit abgelaufen →
     −100, nächstes gemeldetes Team. Keine Meldung → keine Übernahme.
     „Übernahme beenden →" bricht ohne Wertung ab. Meldungen, die der Server noch
     vor der Entscheidung angenommen hat und die verspätet eintreffen, werden
     hinten angehängt (`addStealCandidates`).
5. **Ende**: Rangliste.

## Besonderheiten

- **Timer** respektiert `settings.timerEnabled`. Ist er aus, läuft auf dem
  Lehrergerät kein Countdown (sonst würde er automatisch „falsch" werten). Beim
  Ablauf lädt das Lehrergerät kurz frisch, um eine in letzter Sekunde
  eingegangene Schülerantwort zu bevorzugen. Schülergeräte rechnen die Restzeit
  aus `liveQuestion.openedAt` bzw. bei einer Übernahme aus
  `liveQuestion.stealOpenedAt` (gegen Uhren-Skew geklemmt, kein Neustart nach
  Reload); nach der Entscheidung steht die Anzeige still (`syncSQTimer`).
- **Schüleraktionen über CAS:** „Ich weiß es!" (`pressIchWeissEs`), Zellen-Auswahl
  (`selectCell`) und „Weiß nicht" (`pressWeissNicht`) nutzen
  `StorageManager.mutate` — so gehen bei gleichzeitigen Meldungen keine verloren.
  Jede prüft, dass das Gerät auch das aktive Team ist.
- **Lehrer-Reentry:** Der zuletzt geladene Code wird in
  `localStorage['rq_last_teacher_code']` gemerkt. Nach einem Reload (bei dem
  `?code=` aus der URL entfernt wird) bietet der Join-Screen einen
  „Laufendes Spiel fortsetzen"-Button.
- **Multi-MC im Admin:** Der Legacy-Editor (`risiko-quiz/js/admin.js`) kann nur
  Single-Correct; beim Speichern löscht er ein evtl. vorhandenes
  `correctIndices`-Array, damit Korrekturen wirken. Multi-Correct wird in der
  zentralen `admin.html` gepflegt.

## Wichtige Funktionen (`js/game.js`)

`init` / `joinGame` / `createNewGame` / `loadGame` (Einstieg) · `openQuestion` ·
`selectMcAnswer` · `startTimer` / `timerExpired` · `resolveQuestion` ·
`startStealPhase` / `addStealCandidates` / `stealTeamClick` / `resolveStealAnswer` ·
`restartModalTimer` · `handleTeamAction` (SSE-Empfang) ·
`showEndScreen` · `offerTeacherResume` / `resumeTeacherGame`.

Zeilennummern in `memory/reference_file_map.md` (regelmäßig veraltet — im Zweifel
per Grep auf Funktionsnamen suchen).

## Bekannte Einschränkungen

Die frühere Liste (N5–N7, N14, N16–N18) ist in Phase 7 behoben (Plan-Abschnitt 11).
Geblieben sind:

- **N17 (Rest, akzeptiert):** Wird ein einzelnes Gerät bei geschlossenem Gerät gekickt
  und nimmt danach ein anderes Gerät dasselbe Team, kennt `takenTeams` keinen Besitzer;
  die Lehrkraft kann erneut trennen.
- **N15 (Rest, akzeptiert):** Drückt ein gekicktes Gerät „Verlassen“, bevor es den Kick
  gesehen hat, und hat inzwischen ein anderes Gerät das Team genommen, wird dessen Platz frei.
- **Speichern:** akzeptierte Reste siehe „Speichern der Lehrkraft“.
- Während ein Gerät den Stand per SSE bekommt, verzögern sich Teamwahl-Liste,
  Punkt und ✕ bei gepuffertem SSE (z. B. Testserver, ca. 30 s) entsprechend.
