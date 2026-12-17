# QuizPfad

Lineares Brettspiel: Teams rücken durch richtige Antworten auf einem
Mäander-Pfad vor (Schlangenlayout). Nutzt die zentrale Fragendatenbank.

## Dateien

| Datei | Rolle |
|-------|-------|
| `quizpfad/index.html` | Lehrergerät (Spielwähler, Setup, Brett, Fragen) |
| `quizpfad/js/quizpfad.js` | Spiellogik + `QpStorage`-Wrapper, Spielwähler (`selector`), Kick (`seat`) |
| `quizpfad/view.html` | Schülergerät (Team wählen, MC beantworten) |
| `quizpfad/board.html` | Tafelansicht (Beamer, reine Anzeige) |
| `quizpfad/admin.html` | Verweis auf `../admin.html` |
| `quizpfad/css/quizpfad.css` | Styles (Light-Standard „Brettspiel", `body.dark`) |

## Aufbau über den gemeinsamen Kern (seit Phase 3)

QuizPfad läuft über `js/game-session.js`
([architektur.md → Kern](../architektur.md#schreibmodell)); alle drei Seiten
binden `../js/game-session.js?v=8` ein (der Session-Guard steckt im Kern; `quizpfad.js?v=6`, `css/quizpfad.css?v=2`).

- **Storage:** `quizpfad.js`, `view.html` und `board.html` definieren je
  `_qpCore = gsCreateStorage({apiPrefix:'qp-', lsKey:c=>'qp_gs_'+c,
  lsScanPrefix:'qp_gs_', serialize:_qpSer, deserialize:_qpDeser,
  sanitize:_qpSanitizeTeams, sseRetryMs:0, defaultTitle:'QuizPfad'})`.
  `QpStorage` ist nur ein Wrapper mit den alten Signaturen (`mutate(code,fn,tries)`);
  `board.html` hat nur `setCode,getCode,checkServer,load,subscribe`.
- **Spielwähler (`quizpfad.js`):** `const selector = gsCreateSelector({storage:_qpCore, …})`;
  `showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`,
  `showCodeBanner`, `resetToSelector` delegieren an `selector`. Das
  Lehrermodus-Gate bleibt in `index.html`; kein schwebendes Code-Badge mehr:
  `showCodeBanner()` zeigt den Code fest in den Kopfzeilen von Setup und Spielfeld
  (`.qp-code-link` → `view.html`, `.qp-code-val`); Tafel-Link = „📺 Tafelansicht“.
- **Team-Beitritt/Kick:** `const seat = gsCreateTeamSeat({storage:_qpCore,
  exclusive:true, savedKey:c=>'qp_myteam_'+c, …})` in `view.html`
  (`join`/`check`/`reconnect`/`claim`/`forget`) und `quizpfad.js`
  (`kickTeam` → `seat.release`). **`storage` ist `_qpCore`, nicht `QpStorage`.**
  Die Warte-Anzeige „⏳ Warte auf den Spielstart…“ und der Auto-Reconnect
  (`qp_myteam_<CODE>`) sind unverändert.
- **Fehlerbehebung `resetCount`:** `buildCurrentGameState()` schrieb früher
  kein `resetCount`; ein Neustart/Plain-Save der Lehrkraft setzte es auf dem
  Server zurück, der zweite Reset führte Schüler nur in die Teamwahl statt zur
  Code-Eingabe. Jetzt hält `quizpfad.js` `resetCount` als Modulvariable, liest
  es in `onEnter` aus dem Stand und schreibt es in jeden Save
  ([architektur.md → resetCount-Falle](../architektur.md#schreibmodell)).
- **Verhaltensdeltas (unsichtbar):** `reconnect` akzeptiert auch Altstände ohne
  `takenTeams` (früher verworfen); ein belegtes Team löst keinen
  überflüssigen POST aus; die Spielliste sortiert nach `updatedAt||createdAt`;
  Offline-Poll 500 ms statt 300 ms.

### Verhalten und Grenzen (Stand nach Phase 7)

- **Verlassen gibt den Platz frei:** `backToJoin` (`view.html`) ruft `seat.forget`
  und danach `seat.release` (nicht abgewartet; nur mit eigener Team-Id, nach einem
  Kick ist sie `null`). Schlägt `release` fehl, bleibt der Platz belegt und die
  Lehrkraft kann trennen. Rest (akzeptiert, N15): `takenTeams` kennt keinen Besitzer.
- **`kickTeam`:** Liefert `seat.release` `null` (z. B. HTTP 500), lädt die Lehrkraft
  den Serverstand neu, zeigt das Team nicht lokal als frei und meldet „Das Gerät
  konnte nicht getrennt werden …“.
- **F5 bei offener Frage (N30):** Teamwahl und Reconnect wenden den Stand sofort
  ganz an: das Fragen-Overlay erscheint sofort, eine bereits beantwortete Frage
  ist gesperrt (vorher erst beim nächsten Stand).
- **Zahlen geklemmt:** Der `sanitize`-Hook klemmt `position`, `correctCount`,
  `wrongCount`, `round`, `fieldCount`, `currentTeamIdx` und
  `liveQuestion.teamIdx/advanceAmount` mit `gsSafeNum`; `difficulty` bleibt Text und
  wird in `board.html` mit `esc()` ausgegeben.

## Ablauf

1. Spielwähler/Join, Setup (Teamanzahl, Kategorien).
2. Brett aus 30 Feldern im Schlangenlayout. Fragen liefern Felder-Vorschub.
3. Die Lehrkraft wählt pro Zug die Schwierigkeit (`renderDifficultyPicker` →
   `teacherPicksDifficulty`); die zugehörige Frage öffnet sich.
4. MC wird vom Schülergerät ausgewertet (`submitAnswer`/`submitMultiAnswer`),
   offene Fragen von der Lehrkraft.
5. **Bonusfelder** verändern den Zug.

## Bonusfelder

| Typ | Effekt |
|-----|--------|
| `advance` | +2 Felder vor |
| `setback` | −2 Felder zurück |
| `extra` | sofort nochmal dran |
| `joker` | Frage überspringen (1× pro Spiel) |
| `duel` | Teamduell: gleiche Frage, schneller gewinnt |

## Konvertierung

`convertRQtoQuizPfad(rqData)` → flache Blatt-Kategorien mit True-Leaf-Regel,
`kategorie` = Blatt-ID. Standard-Difficulty-Mapping.

## Besonderheiten / behobene Fallstricke

- **Multi-Correct in `view.html`:** Es gibt Toggle-Auswahl + Bestätigen-Button,
  damit Fragen mit ≥2 richtigen Indizes beantwortbar sind (früher wurde jede
  Antwort als falsch gewertet).
- **Deadlock bei Lehrkraft-Reload:** `_gsEnter` schließt eine bereits beantwortete
  `liveQuestion` beim Wiedereinstieg ab; `applyRemoteAnswer` läuft unabhängig von
  der Modal-Sichtbarkeit (sonst fror das Spiel ein).
- **Lost-Update-Schutz:** Schüler-Antworten laden vor dem Speichern frisch
  (`saveAnswer`), Beitritt/Kick über `QpStorage.mutate` (CAS).
- **Sieger-Ermittlung:** Der Index-`reduce` vergleicht direkt gegen
  `teams[best].position` (nicht gegen `-1` bei falsy Index 0).
- **Duell sichtbar:** `startDuel` publiziert das Duell als `qpLiveQ` mit
  `isDuel:true` (teamIdx −1 = read-only) und speichert sofort, damit Schüler-/
  Tafelansicht es sehen und die Frage nicht bei Reload verloren geht.
- **Board.html Setup-Phase** zeigt einen Wartehinweis statt einer leeren Seite.
- **XSS:** `color` wird bei der Deserialisierung geklemmt, `esc()` überall auf
  Namen/Fragetexte in `view.html`/`board.html`.

## Wichtige Funktionen (`js/quizpfad.js`)

`_gsEnter` · `startSSESubscription` / `applyRemoteAnswer` · `convertRQtoQuizPfad` ·
`renderCategorySelector` · `generateBoard` · `renderBoard` ·
`renderDifficultyPicker` / `teacherPicksDifficulty` · `showQuestionModal` ·
`resolveQuestion` / `continueAfterQuestion` · `moveTeam` · `startDuel` ·
`nextTurn` · `kickTeam` · `showWinner`.
