# Hochstapler

Bluffspiel nach dem Imposter-Prinzip („Der Hochstapler", Oh Happy Games), für
die Klasse adaptiert: Alle sehen dasselbe Geheimwort — **außer dem
Hochstapler**, der nur erfährt, dass er der Hochstapler ist. Reihum nennt jede
Person **mündlich** ein Hinweiswort (das Geheimwort selbst ist tabu); der
Hochstapler blufft mit. Nach den Hinweisrunden: mündliche Diskussion +
**digitale Abstimmung**. Wird der Hochstapler enttarnt, hat er eine **letzte
Chance**: Errät er das Geheimwort (mündlich, Lehrkraft wertet), gewinnt er
trotzdem. Wird ein:e Unschuldige:r gewählt, gewinnt der Hochstapler.

**Klassen-Adaption:** Hinweise und Diskussion laufen mündlich im Raum. Digital
sind nur Beitritt, Wort-/Rollenanzeige, Rundensteuerung durch die Lehrkraft
und die Abstimmung auf den Schülergeräten.

## Dateien

| Datei | Rolle |
|-------|-------|
| `hochstapler/index.html` | Lehrkraft: Spielwähler, Setup (Hinweisrunden, 1/2 Hochstapler), Kategorien, Warteraum, Rundenmoderation |
| `hochstapler/view.html` | Schülergerät: Beitritt, Wort-/Rollenkarte (gedrückt halten), Sprechreihenfolge, Abstimmung |
| `hochstapler/board.html` | Tafelansicht (Viewer-Sentinel `'*'`): Hinweisrunde, Sprechreihenfolge, Abstimmungsfortschritt, Auflösung |
| `hochstapler/admin.html` | Reiner Verweis auf `just-one/admin.html` (Begriffs-Editor) |
| `hochstapler/js/shared.js` | `_hsCore` (`gsCreateStorage`) + `HsStorage`-Wrapper; Prefixe `hs-`/`hs_gs_`, `_hsSanitizeState` klemmt `votes` (kein Duplikat der Storage-Logik mehr) |
| `hochstapler/js/game.js` | Lehrkraft-Logik; Kategorie-UI ist ein dokumentiertes Duplikat aus `just-one/js/game.js` |
| `hochstapler/js/play.js` | Schülergerät-Logik (Beitritt, Kick-Erkennung, Rollenkarte, Stimmabgabe) |
| `hochstapler/js/board.js` | Tafel-Rendering |
| `hochstapler/css/hochstapler.css` | Alle Styles — **dokumentiertes Duplikat** von `insider/css/insider.css` (plus Sprechreihenfolge-Chips, minus Timer) |
| `data/games/hochstapler/` | Pro-Code Spielstände + `index.json` Registry (Prefix `hs-` in `api.php`) |

**Geteilte Einbindungen (nicht kopiert):**
`../just-one/js/wordlist-shared.js` (Begriffs-DB) und
`../insider/js/vote-shared.js` (Abstimmungslogik, gemeinsam mit Insider).

## Begriffsquelle: Just-One-Begriffs-DB (kein eigener Editor)

Wie Insider: Geheimwörter kommen aus `data/just-one/wordlists.json` über
`JoWordlistStorage`/`JoWordlistModel`; gepflegt wird ausschließlich in
`just-one/admin.html`.

## Viewer-gefilterter State + Geheimfeld-Schutz

`filterHsState()` in `api.php` (`?playerId=…`), solange die Runde nicht
`resolved` ist:

| Viewer | `secretWord` | `impostorIds` |
|--------|:---:|:---:|
| Lehrkraft (kein `playerId`) | ✔ | ✔ (alle) |
| Ehrliche:r | ✔ | `[]` |
| Hochstapler | – | `[eigene Id]` — bei 2 Hochstaplern kennen sie einander **nicht** |
| Tafel (`'*'`) | – | `[]` |

Beim Schreiben stellt `protectSecretRoundFields()` (siehe
[insider.md](insider.md) bzw. `api.php`) `secretWord` und die **vollständige**
`impostorIds`-Liste aus dem gespeicherten Stand wieder her (nur bei gleicher
`currentRound.num`) — sonst würde die Stimmabgabe eines gefilterten Clients
die Geheimfelder löschen bzw. die Liste auf die eigene Id reduzieren.

## Rundenablauf (State Machine)

`currentRound.phase`: `roleReveal` → `hinting` → `voting` → `voteClosed` →
(`lastChance`) → `resolved`

1. **roleReveal** — Lehrkraft zieht Begriff; 1 Hochstapler zufällig (bzw. 2
   bei aktiviertem Setup-Schalter **und** ≥ 5 Spieler:innen — sonst
   automatisch nur 1). `speakOrder` wird pro Runde gemischt.
2. **hinting** — `hintRound: 1..settings.hintRounds` (Standard 2,
   konfigurierbar 1–4). Hinweise mündlich in der angezeigten Reihenfolge;
   Lehrkraft schaltet weiter oder öffnet vorzeitig die Abstimmung.
3. **voting** — identische Logik wie Insider (`vote-shared.js`): alle stimmen
   ab, wählbar sind alle außer sich selbst; letzte Stimme schließt
   (`vtCloseVote`), Gleichstand → einmalige Stichwahl, erneuter Gleichstand →
   `votedId:null`.
4. **voteClosed → Auflösen** (Lehrkraft, Force-Write): Ist die gewählte Person
   Hochstapler → `lastChance`; sonst (oder bei `votedId:null`) → `resolved`
   mit `result:'impostor'`.
5. **lastChance** — der enttarnte Hochstapler rät das Wort **mündlich**, die
   Lehrkraft wertet: erraten → `result:'impostor'`, falsch →
   `result:'honest'`. Bei 2 Hochstaplern zählt nur die gewählte Person
   (eine Abstimmung pro Runde).
6. **resolved** — Wort + alle Hochstapler werden für alle aufgedeckt
   (Filter endet).

Kein festes Rundenziel: „Spiel beenden" zeigt `results: {honest, impostor}` +
`roundHistory`. Mindestens **3** Spieler:innen. Kick des letzten verbliebenen
Hochstaplers bricht die Runde ab; kein Timer (bewusst — die Hinweisrunden
taktet die Lehrkraft).

## Aufbau über den gemeinsamen Kern (seit Phase 4)

Hochstapler läuft über `js/game-session.js`
([architektur.md → Kern](../architektur.md#schreibmodell)); index/view/board
binden `../js/game-session.js?v=8` **vor** `js/shared.js` ein.

- **Storage:** `js/shared.js` definiert `_hsCore = gsCreateStorage({apiPrefix:'hs-',
  lsKey:c=>'hs_gs_'+c, lsScanPrefix:'hs_gs_', sanitize:…, viewerFilter:true,
  sseRetryMs:0, defaultTitle:'Spiel'})` plus einen ca. 12-zeiligen Wrapper mit den
  alten Signaturen (`mutate(fn, tries)`). `_hsCore` ist ein globales `const` und aus
  `game.js`/`play.js` direkt nutzbar; Roster und Spielwähler brauchen das
  **Kern-Objekt**, nicht den Wrapper.
- **Spielwähler (`game.js`):** `const selector = gsCreateSelector({storage:_hsCore, expiryHint:false,
  statusLabels, createSkeleton, onCreated, onEnter, onReset})`; die öffentlichen Namen
  (`showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`,
  `resetToSelector`) bleiben Function Declarations und delegieren daran.
- **Roster:** `const roster = gsCreateRoster({storage:_hsCore, idKey:c=>'hs_playerId_'+c, turnOrder:false, onKick})`
  in `game.js` (Lehrkraft: `roster.kick` aus `kickPlayer`) und `play.js`
  (`roster.saved`/`join`/`reconnect`/`isKicked`/`forget`). `onKick` räumt die
  laufende Runde auf, `playerId`-Format und Schlüssel `hs_playerId_<CODE>` sind unverändert.
  API: [architektur.md → `gsCreateRoster`](../architektur.md#roster).
- **Verhaltensdeltas (unsichtbar/verbessernd):** Im Polling-Fallback ruft der Kern `cb`
  nur bei geänderten Daten auf (kein Re-Render im Sekundentakt); die Spielliste sortiert
  nach `updatedAt||createdAt`; `deleteGame` schreibt den Code groß; `isKicked` hat eine
  **Rev-Grenze** (ein verspäteter Stand von vor dem eigenen Beitritt gilt nicht als Kick);
  `enterCode` setzt die Viewer-Id schon vor dem **ersten** Laden (`gespeicherte Id || '*'`),
  das Geheimfeld steht also auch bei einem neuen Gerät nie ungefiltert im Speicher;
  ein gekicktes Gerät schreibt nichts mehr (`if (!myPlayerId) return;` in den
  Schüler-Schreibaktionen).
- **Hochstapler-Besonderheit:** `turnOrder:false` (das Spiel führt `speakOrder` je Runde statt einer Master-Rotation), kein `onJoin`; `onKick` bereinigt `impostorIds`/`speakOrder`/`votes`/`runoffIds`, ohne verbleibenden Hochstapler wird die Runde `null`.

### Kick, Härtung und Grenzen (Stand nach Phase 7)

- **Kick bei 2 Hochstaplern:** Die Runde läuft mit dem anderen weiter, im Ergebnis
  steht kein „(entfernt)“ mehr. `onKick` kürzt `impostorIds`; der Server übernimmt
  die verkürzte Liste nur über die enge Ausnahme `isImpostorKick()` in `api.php`
  (Lehrkraft-POST ohne `playerId`, siehe [api-referenz.md](../api-referenz.md));
  das Geheimwort bleibt geschützt. Wird der **einzige** Hochstapler gekickt, wird
  `currentRound=null` gesetzt (Runde abgebrochen, wie vorher). Ist die gekickte Person
  der gewählte Hochstapler (`votedId`) und die Phase `voteClosed` oder `lastChance`,
  öffnet `onKick` die Abstimmung neu (`phase='voting'`, `votes={}`, `votedId=null`,
  `runoffIds=null`); bleiben in `runoffIds` weniger als zwei, wird sie `null` (und die
  Stimmen geleert). Fehlt nur noch die Stimme des Gekickten, lässt sich die
  Abstimmung über „Abstimmung jetzt schließen“ schließen. `finishRound` merkt sich
  `currentRound.votedImpostor` (nicht aus `impostorIds` ableiten: nach einem Kick
  fehlt die gewählte Person dort).
- **Gekicktes Gerät stimmt nicht mehr ab:** `submitVote` bricht im `mutate` ab, wenn
  die eigene Id nicht (mehr) in `players` steht (`roster.isKicked`), schreibt nichts
  und zeigt danach den regulären Kick-Bildschirm.
- **Ids und Zahlen geklemmt:** Der `sanitize`-Hook (`js/shared.js`, `?v=4`) verwirft
  Einträge mit ungültiger Id (`gsDropBadIds`: `players`, `speakOrder`, `votes`,
  `runoffIds`, `votedId`, `impostorIds`) und klemmt Zahlen (`roundsPlayed`,
  `settings.hintRounds`, `currentRound.num/hintRound`, `roundHistory[].num`, `results.*`) mit `gsSafeNum`; `null`
  und fehlende Felder bleiben. Ein erneuter `join` speichert nichts (Stand wird nur
  zurückgegeben); `mutate` hält die Viewer-Id fest, ein Kick während des Schreibens
  schickt keinen gefilterten Stand ohne `playerId` mehr.
- **Schutzumfang des Viewer-Filters:** er schützt nur vor ehrlichen Clients; ohne `playerId`
  liefert der Server den vollen Stand (Lehrkraft-Pfad ohne Authentifizierung, siehe
  [architektur.md §8](../architektur.md#sicherheit)).

## Spielcode in der Kopfzeile

Der Code steht im Setup (`#setup-code-banner`), groß in der Lobby (`#lobby-code-val`) und während des Spiels fest in der Spiel-Kopfzeile: Chip `#game-code-link` („📱 CODE ↗“, Link auf `view.html?code=…`) neben „📺 Tafel“, gefüllt in `renderGameScreen()`. So finden Nachzügler:innen und neu geladene Geräte den Code auch nach dem Start. Die Buttons stehen in `.game-header-btns`; CSS in `hochstapler/css/hochstapler.css`.

## Theme

Standard-Palette Orange (Light) / Dunkelblau (`body.dark`), kein
spielspezifisches Theme.

## Rich-Content (seit Juli 2026)

Begriffe aus der Just-One-DB dürfen Formeln/Bilder enthalten; Wortkarten,
Auflösung und Tafel rendern über `renderRichContent()` (`js/rich-content.js`).