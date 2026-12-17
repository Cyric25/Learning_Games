# Insider

Deduktionsspiel nach dem Brettspiel-Original (Oink Games), für die Klasse
adaptiert: Pro Runde kennt der **Master** das Geheimwort und beantwortet
mündliche Ja/Nein-Fragen der **Bürger:innen** („Ja" / „Nein" / „Weiß nicht").
Ein heimlicher **Insider** kennt das Wort ebenfalls und hilft unauffällig mit.
Wird das Wort innerhalb des Zeitlimits nicht erraten → alle verlieren. Wird es
erraten → mündliche Diskussion + **digitale Abstimmung**: Wer war der Insider?
Mehrheitlich enttarnt → Master + Bürger:innen gewinnen; unentdeckt → der
Insider gewinnt allein.

**Klassen-Adaption:** Fragen und Diskussion laufen mündlich im Raum. Digital
sind nur Beitritt, Rollen-/Wortanzeige, Timer, Rundensteuerung durch die
Lehrkraft und die Abstimmung auf den Schülergeräten.

## Dateien

| Datei | Rolle |
|-------|-------|
| `insider/index.html` | Lehrkraft: Spielwähler, Setup (Timer), Kategorien, Warteraum, Rundenmoderation |
| `insider/view.html` | Schülergerät: Beitritt, Rollenkarte (gedrückt halten zum Anzeigen), Timer, Abstimmung |
| `insider/board.html` | Tafelansicht (Viewer-Sentinel `'*'`): Timer, Abstimmungsfortschritt, Auflösung — das Lehrergerät ist wegen der Geheimnisse nicht projizierbar |
| `insider/admin.html` | Reiner Verweis auf `just-one/admin.html` (Begriffs-Editor) |
| `insider/js/shared.js` | `_inCore` (`gsCreateStorage`) + `InStorage`-Wrapper; Prefixe `in-`/`in_gs_`, `_inSanitizeState` klemmt `votes` statt `clues` (kein Duplikat der Storage-Logik mehr) |
| `insider/js/round-shared.js` | Timer-Helfer (`inTimerRemaining`/`inTimerText`), geteilt von game/play/board |
| `insider/js/vote-shared.js` | Abstimmungs-Helfer (`vtTally`, `vtLeaders`, `vtAllVoted`, `vtCloseVote`, `vtPlayerName`) — **auch von Hochstapler eingebunden** (`../insider/js/vote-shared.js`) |
| `insider/js/game.js` | Lehrkraft-Logik; Kategorie-UI ist ein dokumentiertes Duplikat aus `just-one/js/game.js` |
| `insider/js/play.js` | Schülergerät-Logik (Beitritt, Kick-Erkennung, Rollenkarte, Stimmabgabe) |
| `insider/js/board.js` | Tafel-Rendering |
| `insider/css/insider.css` | Alle Styles; Basis-/gs-/Setup-Blöcke dupliziert aus `just-one/css/*` |
| `data/games/insider/` | Pro-Code Spielstände + `index.json` Registry (Prefix `in-` in `api.php`) |

## Begriffsquelle: Just-One-Begriffs-DB (kein eigener Editor)

Insider zieht seine Geheimwörter aus `data/just-one/wordlists.json` über die
unverändert per `<script src="../just-one/js/wordlist-shared.js">` eingebundenen
`JoWordlistStorage`/`JoWordlistModel` (Pool, Ziehen, Wiederholungsschutz über
`usedWordIds`). Gepflegt werden die Begriffe ausschließlich in
`just-one/admin.html`; `insider/admin.html` ist nur ein Verweis.

## Viewer-gefilterter State + Geheimfeld-Schutz

Wie Just One liefert der Server den Zustand **pro Betrachter** unterschiedlich
aus (`filterInsiderState()` in `api.php`, `?playerId=…`), solange die Runde
nicht `resolved` ist:

| Viewer | `secretWord` | `insiderId` |
|--------|:---:|:---:|
| Lehrkraft (kein `playerId`) | ✔ | ✔ |
| Master | ✔ | – |
| Insider | ✔ | ✔ (die eigene) |
| Bürger:in | – | – |
| Tafel (`'*'`) | – | – |

**Neu gegenüber Just One — Geheimfeld-Schutz beim Schreiben:** Bei Just One
schreibt die gefilterte Person (Rater:in) während einer Runde nie den State.
Hier stimmen gefilterte Viewer aber per `mutate()` (CAS) ab — ihr POST-Body
enthält `secretWord`/`insiderId` nicht. `protectSecretRoundFields()` in
`api.php` (analog zum `takenTeams`-Merge, per `$gameProtectedFields`-Map)
stellt die Geheimfelder aus dem gespeicherten Stand wieder her — aber nur
innerhalb **derselben Runde** (`currentRound.num`-Vergleich), damit beim
Rundenwechsel nichts Altes wiederaufersteht. Deshalb trägt jede Runde
verpflichtend eine `num`.

## Rundenablauf (State Machine)

`currentRound.phase`: `roleReveal` → `questioning` → `voting` →
`voteClosed` → `resolved`

1. **roleReveal** — Lehrkraft zieht Begriff; Master rotiert über
   `turnOrder[currentTurnIdx]` (wie Just-One-Rater-Rotation), Insider wird
   zufällig aus den übrigen gelost (der Master ist nie Insider). Rollenkarte
   auf dem Schülergerät hinter „Gedrückt halten zum Anzeigen" (CSS-Blur).
2. **questioning** — `timerStartedAt` (ISO) + `timerSec` im State, jedes Gerät
   rechnet die Restzeit lokal (kein synchrones Ticken). Lehrkraft beendet mit
   „Wort erraten → Abstimmung" oder „Nicht erraten" (→ `resolved`,
   `result:'allLose'`).
3. **voting** — Diskussion mündlich; Stimmen (`votes[voterId] = suspectId`,
   Dictionary → `{}`→`[]`-Klemmung in `_sanitizeState`!) per `mutate()`. Alle
   stimmen ab (auch Master und Insider); wählbar sind alle außer sich selbst
   und dem Master. Die **letzte** Stimme schließt die Abstimmung im selben
   `mutate()` (`vtCloseVote`): eindeutige Mehrheit → `voteClosed`; Gleichstand
   → einmalige **Stichwahl** (`runoffIds`, Stimmen geleert); erneuter
   Gleichstand → `voteClosed` mit `votedId:null` (niemand enttarnt). Lehrkraft
   kann per „Abstimmung schließen" (ebenfalls `mutate()`) vorzeitig schließen.
4. **voteClosed → resolved** — Aufdecken nur durch die Lehrkraft
   („Ergebnis aufdecken", Force-Write): nur ihr Gerät kennt `insiderId`.
   `result`: `'team'` (Insider enttarnt) / `'insider'` / `'allLose'`.
   Ab `resolved` filtert der Server nicht mehr — Wort und Insider werden für
   alle aufgedeckt.

Kein festes Rundenziel: Lehrkraft beendet mit „Spiel beenden"
(Ergebniszähler `results: {team, insider, allLose}` + `roundHistory`).
Mindestens **4** Spieler:innen (Master + Insider + 2 Bürger:innen).
Kick von Master/Insider bricht die laufende Runde ab (`currentRound=null`);
Späteinsteiger:innen kommen ans Ende der Master-Rotation.

## Aufbau über den gemeinsamen Kern (seit Phase 4)

Insider läuft über `js/game-session.js`
([architektur.md → Kern](../architektur.md#schreibmodell)); index/view/board
binden `../js/game-session.js?v=8` **vor** `js/shared.js` ein.

- **Storage:** `js/shared.js` definiert `_inCore = gsCreateStorage({apiPrefix:'in-',
  lsKey:c=>'in_gs_'+c, lsScanPrefix:'in_gs_', sanitize:…, viewerFilter:true,
  sseRetryMs:0, defaultTitle:'Spiel'})` plus einen ca. 12-zeiligen Wrapper mit den
  alten Signaturen (`mutate(fn, tries)`). `_inCore` ist ein globales `const` und aus
  `game.js`/`play.js` direkt nutzbar; Roster und Spielwähler brauchen das
  **Kern-Objekt**, nicht den Wrapper.
- **Spielwähler (`game.js`):** `const selector = gsCreateSelector({storage:_inCore, expiryHint:false,
  statusLabels, createSkeleton, onCreated, onEnter, onReset})`; die öffentlichen Namen
  (`showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`,
  `resetToSelector`) bleiben Function Declarations und delegieren daran.
- **Roster:** `const roster = gsCreateRoster({storage:_inCore, idKey:c=>'in_playerId_'+c, onJoin, onKick})`
  in `game.js` (Lehrkraft: `roster.kick` aus `kickPlayer`) und `play.js`
  (`roster.saved`/`join`/`reconnect`/`isKicked`/`forget`). `onKick` räumt die
  laufende Runde auf, `playerId`-Format und Schlüssel `in_playerId_<CODE>` sind unverändert.
  API: [architektur.md → `gsCreateRoster`](../architektur.md#roster).
- **Verhaltensdeltas (unsichtbar/verbessernd):** Im Polling-Fallback ruft der Kern `cb`
  nur bei geänderten Daten auf (kein Re-Render im Sekundentakt); die Spielliste sortiert
  nach `updatedAt||createdAt`; `deleteGame` schreibt den Code groß; `isKicked` hat eine
  **Rev-Grenze** (ein verspäteter Stand von vor dem eigenen Beitritt gilt nicht als Kick);
  `enterCode` setzt die Viewer-Id schon vor dem **ersten** Laden (`gespeicherte Id || '*'`),
  das Geheimfeld steht also auch bei einem neuen Gerät nie ungefiltert im Speicher;
  ein gekicktes Gerät schreibt nichts mehr (`if (!myPlayerId) return;` in den
  Schüler-Schreibaktionen).
- **Insider-Besonderheit:** `onJoin` hängt Späteinsteiger:innen während `phase==='playing'` ans Ende von `turnOrder` (Master-Rotation, im selben `mutate` wie der Beitritt); `onKick` setzt bei Master/Insider `currentRound=null`, sonst bereinigt es `votes`/`runoffIds`. `submitVote` (inkl. `vtCloseVote`) ist unverändert.

### Härtung und Grenzen (Stand nach Phase 7)

- **Ids und Zahlen geklemmt:** Der `sanitize`-Hook (`js/shared.js`, `?v=4`) verwirft
  Einträge mit ungültiger Id (`gsDropBadIds`: `players`, `turnOrder`, `votes`,
  `runoffIds`, `masterId`, `insiderId`, `votedId`) und klemmt Zahlen (`roundsPlayed`,
  `settings.timerSec`, `currentRound.num/timerSec`, `roundHistory[].num`, `results.*`) mit `gsSafeNum`; `null`
  und fehlende Felder bleiben. Ein manipuliertes Gerät kann so keinen Code in
  `onclick`-Attribute der Lehrkraft-Seite einschleusen.
- **Re-Join und Kick:** Ein erneuter `join` speichert nichts (Stand wird nur
  zurückgegeben). `submitVote` bricht im `mutate` ab, wenn die eigene Id nicht in
  `players` steht (gekicktes Gerät, das den Kick noch nicht gesehen hat); danach
  erscheint der reguläre Kick-Bildschirm. `mutate` hält die Viewer-Id fest.
  `protectSecretRoundFields` kennt für Insider keine Ausnahme (Kick von
  Master/Insider beendet die Runde).
- **Schutzumfang des Viewer-Filters:** er schützt nur vor ehrlichen Clients; ohne `playerId`
  liefert der Server den vollen Stand (Lehrkraft-Pfad ohne Authentifizierung, siehe
  [architektur.md §8](../architektur.md#sicherheit)).

## Spielcode in der Kopfzeile

Der Code steht im Setup (`#setup-code-banner`), groß in der Lobby (`#lobby-code-val`) und während des Spiels fest in der Spiel-Kopfzeile: Chip `#game-code-link` („📱 CODE ↗“, Link auf `view.html?code=…`) neben „📺 Tafel“, gefüllt in `renderGameScreen()`. So finden Nachzügler:innen und neu geladene Geräte den Code auch nach dem Start. Die Buttons stehen in `.game-header-btns`; CSS in `insider/css/insider.css`.

## Theme

Standard-Palette Orange (Light) / Dunkelblau (`body.dark`), kein
spielspezifisches Theme.

## Rich-Content (seit Juli 2026)

Begriffe aus der Just-One-DB dürfen Formeln/Bilder enthalten; Rollenkarten,
Auflösung und Tafel rendern über `renderRichContent()` (`js/rich-content.js`).