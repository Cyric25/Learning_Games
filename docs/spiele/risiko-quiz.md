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
Root-`admin.html`); alle binden `../js/game-session.js?v=6` davor ein,
`shared.js?v=2`.

- **Kern-Objekt `_rqCore`** (direkt nach `StorageManager` in `shared.js`):
  `gsCreateStorage({apiPrefix:'', lsKey:c=>'rq_gamestate_'+c, serverCheck:'protocol',
  serialize (ohne categories, tiefe Kopie), sanitize (Teamfarben klemmen),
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
  _rqSelectorStorage, …})` liefert Spielliste und Löschen
  (`showGameSelector`/`deleteGameFromSelector` delegieren;
  `window._gsEnter = enterGame`). **`index.html`/`game.js` (`#join-screen`)
  bleiben bewusst unverändert:** Sie haben kein `#game-selector`/`#gs-code-input`
  (Ids `#join-code`/`#join-error`) und keine Spielliste, `joinGame` prüft vorab
  per `loadGameState`, ob das Spiel existiert („nicht gefunden"/„Verbindungsfehler"),
  und `createNewGame` baut Fragen und Slot-Screen auf. `createNewGame`
  (Code über `GameModel.generateUniqueGameCode()` mit Registry-Abgleich, weil
  `_rqCore.generateCode()` keine Kollision prüft) und `enterGame` bleiben im Spiel.
- **Registry-Codefilter:** `_rqSelectorStorage` ist ein Adapter um `_rqCore`, der
  `loadGamesRegistry` auf Codes `/^[A-Z0-9]{4,6}$/` filtert, bevor der Kern
  rendert (der Kern-`esc` maskiert kein `'`; sonst könnte ein präparierter
  Registry-Eintrag Code in `onclick` einschleusen). Nicht entfernen.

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
  klickbar; `joinTeam` ist `async`, bei `false`/`null` wird frisch geladen und
  die Liste neu gezeichnet (bei `null` zusätzlich „Verbindungsfehler …").
  Zuschauer-Option und Tafelmodus (`?tafel=1`) rufen nie `claim` auf.
- **Reconnect:** Nach einem Neuladen übernimmt das Gerät seine gespeicherte Wahl
  (`rq_myteam_<CODE>`), einmalig pro Seitenaufruf, nicht für die Tafel.
- **Kick (Lehrkraft, `game.js`):** In der Teamleiste zeigt jede Karte einen
  grünen Punkt (belegt) und einen ✕-Knopf; `kickTeam` ruft `seat.release`. Das
  gekickte Gerät sieht „Du wurdest vom Spielleiter getrennt…" und landet in der
  Teamwahl (`handleKicked`, `'lost-seat'`).
- **Platz wird freigegeben** bei Teamwechsel (`switchTeam`) und „Spiel
  verlassen" (`leaveGame`): erst `seat.forget()`, dann `seat.release`, sonst
  würde `check()` das eigene Fehlen als Kick werten. (QuizPfad und Leiterspiel
  geben den Platz so nicht frei, siehe deren Doku, N15.)
- **Teamwahl endet mit dem Spielende:** Im Zweig `finished` ruft `view.html`
  `seat.forget()`; sonst würde ein Gerät nach „Nochmal spielen" ein Team
  übernehmen, das inzwischen ein anderes Gerät belegt.
- **Belegungs-Poll:** Die Lehrkraft lädt `gameData` nur einmal und bekäme
  Beitritte/Kicks sonst nie mit. `startTakenTeamsPoll()` (alle 1,5 s, übernimmt
  nur `takenTeams`) läuft nur **während des Spiels**: gestartet in `startGame()`
  (auch „Fortsetzen"), gestoppt in `showEndScreen`, `replayGame`, `resetGame`.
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
  vorher). Cache-Bust: `risiko-quiz/js/game.js?v=3`, `css/game.css?v=3`,
  `admin.js?v=2`, `admin.css?v=2`.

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
4. **Steal-Modus** (optional): Nach falscher Antwort dürfen Teams mit ≥100 Punkten
   „Ich weiß es!" drücken; das schnellste Team darf klauen.
5. **Ende**: Rangliste.

## Besonderheiten

- **Timer** respektiert `settings.timerEnabled`. Ist er aus, läuft auf dem
  Lehrergerät kein Countdown (sonst würde er automatisch „falsch" werten). Beim
  Ablauf lädt das Lehrergerät kurz frisch, um eine in letzter Sekunde
  eingegangene Schülerantwort zu bevorzugen. Schülergeräte rechnen die Restzeit
  aus `liveQuestion.openedAt` (gegen Uhren-Skew geklemmt, kein Neustart nach
  Reload).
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
`startStealPhase` / `stealTeamClick` · `handleTeamAction` (SSE-Empfang) ·
`showEndScreen` · `offerTeacherResume` / `resumeTeacherGame`.

Zeilennummern in `memory/reference_file_map.md` (regelmäßig veraltet — im Zweifel
per Grep auf Funktionsnamen suchen).

## Bekannte Einschränkungen

Nummern verweisen auf die Sammelliste Altbestandsfehler (Plan-Abschnitt 11,
Behebung in Phase 7):

- **N5:** Die Spielliste zeigt immer „⚙ Setup": Die Registry liest `phase`,
  Risiko-Quiz schreibt `status`. Die Statuslabels sind trotzdem auf
  `running`/`paused`/`finished` gesetzt, damit sich nichts ändert, falls das
  behoben wird.
- **N6:** Der erste Klick auf eine eingeklappte Kategorie in „Spielfeld
  konfigurieren" bewirkt nichts (`!undefined` in `slotSourceCollapsed`).
- **N7:** `stealCandidates` bzw. eine gleichzeitige „Ich weiß es!"-Meldung kann
  von einem Lehrer-Plain-Save überschrieben werden (Fenster durch Schüler-CAS +
  SSE minimal, einmal beobachtet, Ursache nicht belegt). Vollständiges
  Server-Merging wäre semantisch heikel, weil die Lehrkraft die Liste legitim
  leert.
- **N14:** Nach „Spiel zurücksetzen" sind im Teams-Screen alle Teams abgewählt
  (`activeTeamIds = []`); Starten ohne erneutes Ankreuzen meldet „Mindestens 2
  Teams wählen."
- **N16:** Nach „Spiel zurücksetzen" kann ein auf der Lehrkraftseite offenes
  Fragenmodal stehen bleiben; „Weiter" schließt es.
- **N17:** War ein Gerät bei Kick oder Reset geschlossen, behält es seine
  gespeicherte Teamwahl und übernimmt später ein Team, das inzwischen ein anderes
  Gerät hat (`takenTeams` kennt nur Team-Ids). Betrifft alle Team-Spiele.
- **N18:** Unter `file://` mit mehreren Fenstern kann ein Lehrkraft-Save bis zu
  1,5 s altes `takenTeams` schreiben; ein Beitritt kurz davor geht dann verloren.
- Während ein Gerät den Stand per SSE bekommt, verzögern sich Teamwahl-Liste,
  Punkt und ✕ bei gepuffertem SSE (z. B. Testserver, ca. 30 s) entsprechend.
