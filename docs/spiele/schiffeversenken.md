# Schiffeversenken-Quiz

Schiffe versenken für die Klasse: Teams beschießen ein gemeinsames Gitter (Größe nach
Gruppenzahl: 2 → 8×8, 3 → 10×10, 4 → 12×12); ein Treffer
setzt eine richtig beantwortete Frage voraus. Wer alle gegnerischen Schiffe
versenkt bzw. als Letztes übrig bleibt, gewinnt.

## Dateien

| Datei | Rolle |
|-------|-------|
| `schiffeversenken/index.html` | Spielleiter (Setup, Alle-Schiffe-Grid, Fragen) — Logik inline |
| `schiffeversenken/view.html` | Spielergerät (schießen, MC beantworten) — Logik inline |
| `schiffeversenken/board.html` | Tafelansicht |
| `schiffeversenken/solo.html` | Einzelspieler gegen KI-Gegner (rein lokal) |
| `schiffeversenken/js/shared.js` | Kern-Konfiguration `_bsCore` (`gsCreateStorage`) + dünner Wrapper `BsStorage` (Prefix `bs-`, LS `bs_gs_`) |
| `js/game-session.js` | Gemeinsamer Kern: Storage, Spielwähler, Team-Beitritt/Kick, Session-Guard (von index/view/board eingebunden) |
| `schiffeversenken/css/game.css` | Styles (Dark-Standard, `body.light`) |

`BsStorage` liegt **einmal** in `js/shared.js` und wird von index/view/board
gemeinsam genutzt — im Gegensatz zu den anderen Spielen keine Duplikate.

## Aufbau über den gemeinsamen Kern (seit Phase 2)

Schiffeversenken ist das Pilotspiel für `js/game-session.js`
([architektur.md → Kern](../architektur.md#schreibmodell)). Alle drei Seiten
binden `<script src="../js/game-session.js?v=8">` vor `js/shared.js?v=4` ein; das
frühere `js/session-guard.js` wurde in Phase 6 gelöscht (der Guard steckt im Kern).

- **Storage:** `shared.js` konfiguriert `_bsCore = gsCreateStorage({apiPrefix:'bs-',
  lsKey:c=>'bs_gs_'+c, lsScanPrefix:'bs_gs_', serialize, deserialize, sanitize,
  pollMs:500, defaultTitle:'Spiel'})`. `BsStorage` ist nur noch ein Wrapper mit
  den alten Signaturen (`save(gs,opts)`, `mutate(code,fn,tries)`, `load`,
  `loadGamesRegistry`, `deleteGame`, `subscribe`, `setCode`, `getCode`,
  `generateCode`, `checkServer`); keine eigene fetch-/EventSource-Logik mehr.
- **Spielwähler (`index.html`):** `const selector = gsCreateSelector({…})`;
  `showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`,
  `showCodeBanner`, `resetToSelector` sind Function Declarations, die an
  `selector` delegieren. Spielspezifisch bleiben `createSkeleton`, `onCreated`,
  `onEnter` (Screen je `phase`) und `onReset`. Kein schwebendes Code-Badge mehr:
  `showCodeBanner()` füllt `#bs-header-code` in der Spielleiter-Kopfzeile (Link zur
  Schüleransicht). `showCodeBannerInline` (Setup-Banner) bleibt eigenes Markup.
- **Team-Beitritt/Kick:** `view.html` und `index.html` erzeugen je
  `const seat = gsCreateTeamSeat({storage:_bsCore, exclusive:true,
  savedKey:c=>'bs_myteam_'+c, …})`. **`storage` muss `_bsCore` sein, nicht
  `BsStorage`** (sonst scheitert `claim` still mit HTTP 400). `view.html`:
  `seat.join`/`check` (Guard + Kick-Erkennung in `onRemoteUpdate`),
  `seat.reconnect` (Auto-Wiederverbindung), `seat.claim` (Teamwahl; bei `false`
  = belegt bzw. `null` = Fehler wird frisch geladen und die Liste neu gezeichnet),
  `seat.forget` in `handleKicked`. `index.html`: `kickTeam` ruft
  `seat.release(code, teamId)`. `myTeamId` bleibt Spielvariable und wird nach
  `claim`/`reconnect` vom Spiel gesetzt. Der Reset (`sgMarkReset` + `mutate`
  in `startGame`) leert `takenTeams` weiterhin vor dem Plain-Save.
- **Unverändert:** localStorage-Schlüssel `bs_gs_<CODE>` / `bs_myteam_<CODE>`,
  schnelles Client-Sync-Muster, `solo.html`, Meldungstexte und Zeiten.

### Geringfügige Verhaltensdeltas gegenüber vor Phase 2

Für Spieler unsichtbar, im Code aber unterscheidbar:

- Ein belegtes Team lösen löst keinen überflüssigen POST mehr aus.
- Offline (localStorage) schreibt `mutate` unter dem übergebenen Code.
- Die Spielliste sortiert nach `updatedAt || createdAt` (die Server-Registry
  hat immer `updatedAt`).
- `reconnect` verwirft den gespeicherten Schlüssel auch bei unbekannter Team-Id.
- `deleteGame` schreibt den Code in Großbuchstaben.
- `mutate`: `fn` darf `false` zurückgeben (= Abbruch); `save` liefert
  `{ok,rev}|null` statt `undefined` (Aufrufer ignorieren das).

**Reset (N8, behoben):** `startGame` speichert mit **einem**
`BsStorage.save(gameState, {withTakenTeams:true})` (Reset-Zähler aus dem geladenen
Stand fortgeführt); ein Beitritt während des Neustarts hinterlässt so kein belegtes
Team mehr.

**`sanitize`-Hook (seit Phase 7):** klemmt `team.id`, `ship.size`, `winner`,
`currentTurnIndex`, `liveQuestion.teamIdx` mit `gsSafeNum`; `liveQuestion.coordinate`
nur im Format `A1` bis `L12`, sonst `''`; `gridSize` nur 8/10/12 (sonst 10, fehlend bleibt fehlend). **N23:** PHP liefert leere Objekte als `[]`
(`grid` im Setup, `questionPlayCounts` und `questionCycleState.subByTop` vor der ersten
Frage; nur `view.html` schreibt sie). Der Hook macht aus leerem `[]` wieder `{}`, sonst
gingen Zähler und Zyklusstand verloren und die Fragenwiederholung wäre nicht mehr
ausgeschlossen.

**F5 bei offener MC-Frage (N30):** Der MC-Timer läuft mit Restzeit weiter
(`gsElapsedSec('bs_qstart_' + code, frageId)`); ist sie abgelaufen, gilt wie bisher
die Timeout-Wertung.

## Schnelles Client-Sync-Muster

Schiffeversenken verarbeitet MC-Antworten **lokal auf dem Schülergerät** und
speichert den Endzustand direkt, statt über einen Lehrergerät-Round-Trip zu
gehen. Das halbiert die Latenz. Der Poll-Fallback läuft mit 500 ms (`pollMs:500` in `_bsCore`).
Kernfunktion: `submitMCAnswer` (view.html) ruft `applyShot`/`advanceTurn` lokal
und speichert fire-and-forget. Offene Fragen laufen weiterhin über die Lehrkraft.

**Spielleiter-Modal:** `index.html` zeigt jede laufende Frage. MC-Fragen sind dort nur
zur Ansicht („Warte auf Antwort…“); die Lösung erscheint erst nach „👁 Lösung zeigen“
(`mcRevealedFor`, pro Frage-Id), „✕ Frage abbrechen“ ruft `abortLiveQuestion`.

**Trefferdarstellung (alle Ansichten):** Treffer immer in voller Teamfarbe des
getroffenen Schiffs; ein versenktes Schiff zeigt Schraffur + ⚓ (`.sunk`/`.sunk-ship`),
nicht mehr 55 % Deckkraft — blasse Felder sahen aus wie ungetroffene bzw. eigene Schiffe.
`css/game.css?v=4` (index/solo).

**Feldgröße nach Gruppenzahl:** `startGame()` setzt `gridSize = bsGridSizeFor(teams.length)`
(2 → 8, 3 → 10, 4 → 12; Helfer in `js/shared.js`: `bsGridSizeFor`, `bsGridSize(gs)` mit
Rückfall 10 für Altspiele, `bsCols(n)` = Spalten A…L) und platziert die Schiffe (6/4/2 je
Team) im n×n-Raster — die Schiffsdichte bleibt so bei ca. 33–38 %. Keine Einstellung im
Setup. Lehrkraft (`renderSLGrid`), Schülergerät (`renderPlayerGrid`, Eingabeprüfung
„A1 bis L12“) und Tafel (`renderBoardGrid`, Zellgröße durch `GRID_N + 1`) lesen die Größe
aus dem Spielstand. Die Zellgröße skaliert über die CSS-Variable `--gs` auf `.grid-outer`
(`calc(38px * 10 / var(--gs, 10))`), das Raster bleibt also etwa gleich breit; 12×12 passt
auf ein 375-px-Handy. Solo (`solo.html` und Solo-Modus in `view.html`) bleibt 10×10.

**Schiffe ausblenden (Spielleiter):** Button „🙈 Schiffe“ / „👁 Schiffe“ in der Kopfzeile
blendet ungetroffene Schiffe im Spielleiter-Raster aus (`toggleShipVisibility`,
localStorage `bs_sl_hide_ships`, gilt pro Gerät für alle Spiele) — für den Fall, dass
die Spielleiter-Seite an der Tafel läuft.

## Fragenauswahl mit Kategorie-Cycling

`selectQuestionWithCycling` rotiert Ober- und Unterkategorien im Round-Robin
(`questionCycleState: { topIdx, subByTop }` im GameState), damit die Fragen
gleichmäßig aus allen gewählten Kategorien kommen. `flattenQuestions` nutzt die
True-Leaf-Regel.

## Sync-Besonderheiten (behobene Fallstricke)

- **`fireShot` setzt `_shownLqId`:** sonst baut das SSE-Echo des eigenen Saves
  Overlay + MC-Timer neu auf (Timer springt zurück, Buttons unter dem Finger weg).
- **`onRemoteUpdate`-Guard:** die Zuweisung an `remoteState` steht hinter dem
  `submittingShot`-Guard, damit ein verspäteter Poll den lokal fortgeschriebenen
  Stand nicht überschreibt.
- **Team-Beitritt/Kick via `gsCreateTeamSeat`** (CAS über `_bsCore.mutate`); Kick lädt frisch.
- **`confirmEndGame`** awaitet den Save, bevor `resetToSelector` den Code auf
  null setzt (sonst POST gegen `code=null`, Schüler hängen im Spiel).
- **Frage-Abbrechen:** Das Turn-Banner hat einen „✕ Frage abbrechen"-Button
  (`abortLiveQuestion`) — nötig, falls ein Schülergerät mit offener MC-Frage
  abstürzt; lädt vor dem Abbruch frisch (kein doppelter `advanceTurn`).
- **Join-Subscription:** wer vor Spielstart beitritt, abonniert sofort (sieht
  belegte Teams + Spielstart). Nach Kick wird neu abonniert, der MC-Timer gestoppt.
- **`checkServer`-TTL:** ein einzelner Timeout schaltet das Gerät nicht dauerhaft
  offline (negatives Ergebnis nur 15 s gecacht).
- **SSE-Rückkehr:** nach SSE-Fehler wird nach ~10 s erneut SSE versucht.
- **Solo:** `startSolo` setzt den Code auf null und speichert nicht auf den
  Server (sonst Müll-Spiel unter fremdem Code).
- **XSS:** `color`/`emoji` bei der Deserialisierung geklemmt.
- **`.hidden` in view.html:** generische Regel `.hidden{display:none!important}`
  — vorher fehlte sie für `open-waiting`/`elim-banner`/`winner-banner`, sodass
  „Beantworte die Frage mündlich…" unter den MC-Buttons und das Versenkt-Banner
  dauerhaft sichtbar waren (MC wirkte „kaputt").
- **Mehrfach-Richtige (`correctIndices`):** view.html und solo.html bieten
  Auswahl + „✓ Auswahl bestätigen"; Wertung über `mcIsCorrect`, Fragen beim
  Laden über `mcNormalize` (`js/mc-utils.js`). Vorher zählte nur die erste
  richtige Option, MC ohne Lösung war immer „falsch".
- **Keine Wiederholung:** `questionPlayCounts` im Spielstand — gewählt wird
  immer aus den am wenigsten gespielten Fragen (erst alle einmal, dann neu).

## Wichtige Funktionen (`index.html` inline)

`flattenQuestions` / `buildCategoryUI` · `placeShipsForAllTeams` · `startGame` ·
`renderSLGrid` (alle Schiffe sichtbar) · `renderTurnBanner` · `processShot`
(**Kernlogik: Schuss, Treffer, Versenkung, Sieg**) · `abortLiveQuestion` ·
`kickTeam` · `confirmEndGame`.
`view.html` inline: `selectQuestionWithCycling` · `fireShot` · `submitMCAnswer` /
`handleMCTimeout` · `advanceTurn` · `handleKicked`.
