# Leiterspiel-Quiz (Snakes & Ladders)

Klassisches Leiterspiel mit 100 Feldern (10×10). Teams würfeln, beantworten
Fragen und rücken vor; Leitern führen hoch, Schlangen runter. Custom-Bretter aus
dem Designer werden unterstützt.

## Dateien

| Datei | Rolle |
|-------|-------|
| `Leiterspiel-quiz/index.html` | Lehrergerät (Setup, Brett, Würfel, Fragen) |
| `Leiterspiel-quiz/js/leiterspiel.js` | Spiellogik + `LsStorage`-Wrapper, Spielwähler (`selector`), Kick (`seat`) |
| `Leiterspiel-quiz/view.html` | Schülergerät (Team wählen, würfeln, MC) |
| `Leiterspiel-quiz/solo.html` | Einzelspieler (rein lokal, Highscores) |
| `Leiterspiel-quiz/designer.html` | Brett-Designer (Polygon-Felder, Leitern/Schlangen) |
| `Leiterspiel-quiz/js/board-themes.js` | `LsThemes`: Themenbretter (Spielpläne, Zeichnung der Leitern/Schlangen, Auswahlkarten), genutzt von index, view und solo |
| `Leiterspiel-quiz/css/board-themes.css` | Bilder, Feldfarben und Rahmen je Thema (`.lt-<id>`), Brettgröße, Auswahlkarten |
| `Leiterspiel-quiz/img/bretter/` | `<id>.webp` (Brett) und `<id>-klein.webp` (Auswahlkarte), aus Canva |
| `Leiterspiel-quiz/admin.html` | Verweis auf `../admin.html` |

## Aufbau über den gemeinsamen Kern (seit Phase 3)

Das Leiterspiel läuft über `js/game-session.js`
([architektur.md → Kern](../architektur.md#schreibmodell)); `index.html` und
`view.html` binden `../js/game-session.js?v=8` ein (`leiterspiel.js?v=14`, `css/leiterspiel.css?v=3`).

- **Storage:** `leiterspiel.js` und `view.html` definieren je
  `_lsCore = gsCreateStorage({apiPrefix:'ls-', lsKey:c=>'ls_gs_'+c,
  lsScanPrefix:'ls_gs_', serialize:_lsSer, deserialize:_lsDeser,
  sanitize:_lsSanitizeTeams, sseRetryMs:0, defaultTitle:'Schlangen & Leitern'})`
  (Emoji-Klemmung im `sanitize`-Hook). `LsStorage` ist nur noch ein Wrapper
  (`mutate(code,fn,tries)` neu dazugekommen).
- **Spielwähler:** `const selector = gsCreateSelector({storage:_lsCore,
  bannerId:'ls-code-banner', statusLabels:{…'dice-order':'🎲 Startreihe'}, …})`;
  das Lehrermodus-Gate (`body.teacher`, `.gs-teacher-action`) bleibt in `index.html`.
- **Spielcode ohne schwebendes Badge:** `showCodeBanner()` ruft nicht
  `selector.showCodeBanner()` auf, sondern füllt feste Stellen: Setup
  (`#setup-code-banner`), Startreihe (`#dice-order-code`) und die Kopfzeile des
  Spielfelds (`#ls-header-code`, Link zur Schüleransicht).
- **Exklusiver Beitritt (neu, bewusste Verhaltensänderung):** Bisher konnte jedes
  Gerät jedes Team wählen. Jetzt `gsCreateTeamSeat({storage:_lsCore,
  exclusive:true, savedKey:c=>'ls_myteam_'+c, …})`: belegte Teams erscheinen in
  `view.html` als „belegt“ (`.team-select-btn.taken`/`.ts-taken`, live), die
  Teamwahl wird in `ls_myteam_<CODE>` gemerkt (Auto-Reconnect nach F5), die
  Zuschauer-Option belegt nichts. In der Teamliste der Lehrkraft zeigen
  `.team-conn-dot` und `.team-kick-btn` ein verbundenes Gerät; `kickTeam` ruft
  `seat.release`. Ein Kick führt das Schülergerät mit Meldung zurück zur
  Teamwahl (`'lost-seat'` → `handleKicked`). **`storage` ist `_lsCore`, nicht
  `LsStorage`.** Ein laufendes Spiel ohne `takenTeams` (Altstand) löst keinen
  falschen Kick aus.
- **Reset/Start:** `confirmQuit` (Reset, `sgMarkReset`) und der Spielstart
  (`proceedFromCategories`) leeren `takenTeams` und speichern mit
  `{withTakenTeams:true}`; alle übrigen Lehrkraft-Saves sind Plain-Saves, die
  `resetCount` aus dem vollständig gehaltenen `gameState` mitschreiben.
  Beim Wechsel zu „Spiel starten“ übernimmt `refreshTakenTeams()` die belegten
  Teams per `load`.
- **Kleine Textabweichungen (unsichtbar bis klein):** Leerlisten im Spielwähler
  als `<p class="gs-empty">` statt Inline-Stil; Offline-Poll 500 statt 300 ms.

### Verhalten und Grenzen (Stand nach Phase 7)

- **Verlassen gibt den Platz frei:** `leaveGame` (`view.html`) ruft `seat.forget`
  und danach `seat.release` (nicht abgewartet; nur mit eigener Team-Id, nach einem
  Kick ist sie `null`). Schlägt `release` fehl, bleibt der Platz belegt und die
  Lehrkraft kann trennen. Rest (akzeptiert, N15): `takenTeams` kennt keinen
  Besitzer; drückt ein gekicktes Gerät „Verlassen“, bevor es den Kick gesehen hat,
  und hat ein anderes Gerät das Team schon genommen, wird dessen Platz frei.
- **`kickTeam`:** Liefert `seat.release` `null` (Speichern scheiterte, z. B. HTTP
  500), lädt die Lehrkraft den Serverstand neu, zeigt das Team nicht lokal als frei
  und meldet „Das Gerät konnte nicht getrennt werden …“.
- **Neues Spiel:** `initialGameState()` liefert immer ein neues Objekt; Anlegen und
  „Zurück zum Spielwähler“ setzen `gameState` darauf zurück, ein neues Spiel erbt
  weder `createdAt` noch `resetCount`. `initDiceOrder` setzt den Würfelknopf auf
  `rollForOrder` zurück (zweites Spiel ohne Neuladen: Reihenfolge wird ausgewürfelt).
  `confirmQuit`/`resetToSetup` beenden still Fragen-Timer, Würfelanimation, Frage- und
  Bonusmodal (`discardQuestion`); verzögerte Schritte laufen über `later()` und
  verfallen bei neuem `gameState`.
- **Zahlen geklemmt:** Der `sanitize`-Hook (`leiterspiel.js`, `view.html`) klemmt
  `position`, `score`, `correctCount`, `wrongCount`, `diceRollForOrder`,
  `pendingDice` und `liveQuestion.teamIdx/diceResult` mit `gsSafeNum`.
- **F5 bei offener Frage (Schülergerät):** Die gewertete Frage zeigt das Ergebnis, sonst
  läuft der Timer mit Restzeit (`gsElapsedSec('ls_qstart_' + code, frageId)`).
- Teamliste mit Punkt und ✕ erscheint erst ab `playing`, nicht schon in der
  Startreihenfolge (`dice-order`; N9, akzeptiert: Beitritte dort werden mit dem
  Wechsel auf `playing` per `refreshTakenTeams` nachgeladen).

## Themenbretter

Die Lehrkraft wählt das Brett im Setup (`#theme-picker`), im Solomodus wählt die
spielende Person selbst. Jedes Thema hat ein eigenes Bild, eigene Feldfarben, einen
eigenen Zeichenstil **und einen eigenen Spielplan**:

| Id | Name | Leitern | Schlangen |
|----|------|---------|-----------|
| `klassisch` | Klassisch | 4→14, 9→31, 21→42, 28→84, 51→67 | 16→6, 47→26, 62→19, 93→73, 98→87 |
| `buecher` | Bibliothek | 6→29, 24→57, 25→48, 53→93, 77→97 | 42→2, 43→23, 67→46, 92→71, 98→62 |
| `chemie` | Moleküle | 3→39, 14→32, 26→48, 37→62, 65→82, 75→96 | 21→2, 30→9, 60→40, 71→50, 74→54, 92→53 |
| `labor` | Labor | 5→25, 28→48, 29→50, 34→64, 38→58, 76→98 | 26→7, 41→19, 73→53, 92→70, 94→67 |
| `dschungel` | Dschungel | 3→45, 12→49, 31→71, 33→67, 38→62 | 30→10, 34→14, 35→16, 61→39, 94→74, 98→55, 99→63 |
| `weltall` | Weltall | 10→73, 23→79, 25→84, 26→85 | 78→24, 80→20, 86→27, 92→50 |

- **Spielstand:** `gameState.boardTheme` (Themen-Id; `null` bei eigenem Brett aus dem
  Designer). Fehlt das Feld oder ist es unbekannt, gilt `klassisch` (`LsThemes.id`).
  Leitern und Schlangen selbst stehen wie bisher in `board[n].ladderTo/snakeTo`.
- **Themenbrett und eigenes Brett schließen sich aus:** Wer das eine wählt, hebt das
  andere auf.
- **Neues Thema:** Eintrag in `THEMES`, CSS-Block `.lt-<id>` und `.lt-card-<id>`, zwei
  Bilder. `tests/leiterspiel-bretter.test.js` prüft Spielpläne, Bilder und CSS.
- **Ebenen:** `isolation: isolate` gehört an den Container, nicht an `.board-grid`,
  sonst liegen die Figuren unter den Schlangen.
- **Größe:** Auf dem Schülergerät zeichnet ein `ResizeObserver` Leitern und Schlangen
  bei jeder Größenänderung neu; im Querformat begrenzt `max-width` das Brett, damit
  der Würfel sichtbar bleibt.
- Solo-Bestenlisten gelten für alle Bretter gemeinsam.

## Regeln auf allen Brettern

- Zeitlimits: leicht 30 s, mittel 45 s, schwer 60 s · Punkte: 10/20/30
- Bonusfelder: `roll_again`, `free_move`, `swap` (ein pro Zeile)

## Custom-Bretter

`designer.html` speichert Bretter in `data/leiterspiel-designer/boards.json`
(+ localStorage `ls_custom_boards`). Im Setup wählbar; `gameState.customBoardId`
wird gespeichert. Custom-Bretter können ≠100 Felder haben — die Feldanzahl kommt
aus `getFieldCount()` (bzw. `gs.board.length-1`), nicht aus hartkodierten 100.
Gerendert werden sie als SVG (`renderCustomBoardSVG`), das Standardbrett als Grid.

## Ablauf & Sync

1. Spielwähler, Setup (Teams, Modus, Kategorien), Würfel-Reihenfolge (`dice-order`).
2. Schüler würfelt → `liveQuestion` wird gesetzt → auf dem Lehrergerät öffnet sich
   das Frage-Modal. MC wertet das Schülergerät aus (`doSelectMcAnswer`), bewegt
   die Figur und schaltet den Zug weiter.
3. Der Lehrer-`onSSEUpdate` reagiert auf `phase='finished'` (Schüler-Sieg) und
   überschreibt ihn nicht mehr durch einen lokalen Timer-Ablauf.

## Besonderheiten / behobene Fallstricke

- **Schüler-Sieg:** `onSSEUpdate` behandelt `phase==='finished'` explizit (Modal
  schließen, Timer stoppen, Sieger anzeigen) — sonst machte der lokale Timer den
  Sieg rückgängig.
- **Doppel-Auswertung:** `resolveQuestion` lädt bei per SSE empfangenen Fragen
  frisch und bricht ab, wenn das Schülergerät bereits ausgewertet hat.
- **`freeMove`/Custom-Boards:** alle Sieg-Checks nutzen `getFieldCount()`.
- **Dice-Button nach Reload:** `_gsEnter` stellt bei laufender Frage das Modal
  wieder her bzw. gibt sonst den Würfel frei.
- **Schüleransicht (`view.html`):** eigener `convertRQ` mit True-Leaf-Regel und
  Kategoriefilter (`pickQuestion` respektiert `activeCategoryIds`); Board wird bei
  Spielwechsel über eine Board-Signatur neu aufgebaut; Custom-Boards ≠100 Felder
  werden dynamisch gerendert; Frage-Overlay wird bei remote Spielende geschlossen.
- **XSS:** `emoji` bei der Deserialisierung geklemmt, Team-/Kategorienamen escaped.
- **Deadlock-Schutz:** liefert `pickQuestion()` null, wird der Würfel wieder
  freigegeben statt still hängenzubleiben.

## Wichtige Funktionen (`js/leiterspiel.js`)

`convertRQtoLeiterspiel` · `generateBoard` / `getFieldCount` ·
`renderThemePicker` · `renderBoard` / `renderCustomBoardSVG` / `drawLaddersAndSnakes` (→ `LsThemes.draw`) · `rollDice` ·
`askQuestion` · `resolveQuestion` · `moveTeam` / `freeMove` · `showBonusModal` ·
`nextTurn` · `showWinner` · `onSSEUpdate` · `_gsEnter`.
