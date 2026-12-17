# Architektur

## 1. Grundprinzipien

- **Kein Build-System.** Jede Seite ist reines HTML/CSS/JS, das direkt im
  Browser läuft. Es gibt keinen Transpiler, Bundler oder Paketmanager. Änderungen
  wirken sofort nach dem Neuladen.
- **Kein Framework.** Reines DOM (`document.getElementById`, `innerHTML`,
  `addEventListener`). Zustand liegt in globalen Variablen bzw. IIFE-Closures.
- **Server optional.** Alles funktioniert grundsätzlich per `localStorage`. Der
  PHP-Server (`api.php`) fügt Multi-Device-Sync hinzu. Jedes Spiel erkennt
  `file://` und schaltet Server-Zugriffe automatisch ab.
- **Progressive Verschlechterung.** Ist der Server nicht erreichbar, fällt jedes
  Spiel auf `localStorage` zurück, ohne zu brechen.

## 2. Verzeichnisstruktur

```
Spiele/
  spiele.html              Startseite / Spielauswahl
  admin.html               Zentraler Frageneditor (data/questions.json)
  vorschlaege.html         Schüler reichen Fragen-Vorschläge ein
  api.php                  Zentrale PHP-API (Multi-Game, SSE, Drafts, Escape-Room)
  .htaccess                Apache-Konfiguration
  create-zip.ps1           Backup-/Deploy-Skript (+ create-zip-game/-memory.ps1)
  CLAUDE.md                Verbindliche Kurzreferenz (Styling, Muster)
  categories.json          Stadt-Land-Fluss Legacy-Kategorien

  js/rich-content.js       Gemeinsames Rendering: Text + KaTeX + Bilder (alle Spiele)
  css/spielwaehler.css     Einheitlicher Spielwähler-Look (Risiko-Optik, alle Spiele mit Spielverwaltung)
  lib/katex/               KaTeX lokal, zentral (früher memory/lib/katex)

  data/                    NICHT im Deploy-ZIP (Laufzeitdaten)
    questions.json         ZENTRALE Fragendatenbank (alle Quiz-Spiele)
    images/                Zentrale Bild-Ablage (?f=image-upload; bleibt HTTP-lesbar)
    questions.json.bak[2/3] Rotierende Backups (Server-seitig)
    drafts.json            Eingereichte Fragen-Vorschläge
    settings.json          Diverse Einstellungen
    memory/pairs.json      Memory-Paare
    escape-room/game_*.json Escape-Room-Spiele (Server-Sync)
    leiterspiel-designer/boards.json  Gespeicherte Custom-Bretter
    labyrinth-designer/mazes.json     Gespeicherte Custom-Labyrinthe
    games/
      risiko-quiz/  <CODE>.json + index.json (+ .lock)
      leiterspiel/  <CODE>.json + index.json (+ .lock)
      labyrinth/    <CODE>.json + index.json (+ .lock)
      quizpfad/     <CODE>.json + index.json (+ .lock)
      just-one/     <CODE>.json + index.json (+ .lock)
      insider/      <CODE>.json + index.json (+ .lock)
      hochstapler/  <CODE>.json + index.json (+ .lock)
      codenames/    <PIN>.json + index.json (+ .lock)
  schiffeversenken/data/games/  <CODE>.json + index.json (+ .lock)

  <spiel>/                 Ein Ordner pro Spiel (siehe docs/spiele/)
  _templates/              Copy-Paste-Vorlagen für neue Spiele (Spielverwaltung)
  dist/                    Pro-Spiel-ZIPs (Ausgabe von create-zip)
  backups/                 Spiele.zip (Upload-Delta) + FULL/ (Voll-Archive)
```

**Wichtig:** Die Spielstand-Verzeichnisse liegen bis auf Schiffeversenken alle
unter `data/games/<spiel>/`. Schiffeversenken nutzt aus historischen Gründen
`schiffeversenken/data/games/`. Die maßgebliche Zuordnung steht in `api.php` im
Array `$gameDirs`.

## 3. Seitentypen pro Multi-Device-Spiel

Die fünf server-synchronisierten Quiz-Spiele folgen demselben Rollenschema:

| Datei | Rolle | Beschreibung |
|-------|-------|--------------|
| `index.html` | **Lehrergerät** (autoritativ) | Spielwähler, Setup, Spielbrett, Fragen-Auflösung. Erzeugt den Code. |
| `view.html` (bzw. `play.html` beim Labyrinth) | **Schülergerät** | Beitritt per Code, Team wählen, mitspielen |
| `board.html` | **Tafelansicht** (Beamer) | reine Anzeige, kein Eingriff (nicht bei allen Spielen) |
| `solo.html` | **Einzelspieler** | rein lokal, kein Server, kein Sync (bei mehreren Spielen) |
| `admin.html` | **Verweis** | zeigt nur Info-Karte + Link auf die zentrale `../admin.html` |

Die Spiellogik liegt entweder in einer separaten `js/`-Datei (Risiko-Quiz,
Leiterspiel, QuizPfad, Labyrinth) oder inline in der HTML (Schiffeversenken,
Escape Room). Die Storage-Logik der server-synchronisierten Spiele steckt nicht
mehr in Kopien, sondern im gemeinsamen Kern `js/game-session.js` (siehe
§ 7); jedes Spiel hat nur einen dünnen Wrapper darüber.

## 4. Zentrale Fragendatenbank

Alle fragenbasierten Spiele lesen **eine** Datei: `data/questions.json`. Das
Format des Risiko-Quiz ist das Master-Format; jedes andere Spiel konvertiert
beim Laden mit einer eigenen `convertRQto…()`-Funktion in sein internes Format.

Ladepfad (Standard-Muster in jedem Spiel):
1. `fetch('../api.php?f=questions')` — bevorzugt (Server)
2. `fetch('../data/questions.json')` — statischer Fallback (bleibt bewusst per HTTP lesbar)
3. `localStorage['rq_questions']` — Offline-Fallback

Bearbeitet wird die Datenbank ausschließlich über die zentrale `admin.html`.
Die `admin.html` der einzelnen Spiele sind nur Verweise. Details zum Format:
[datenformate.md](datenformate.md).

## 5. Multi-Game <a id="multi-game"></a>

Damit mehrere Klassen parallel spielen können, trägt jedes Spiel einen
**4-stelligen Code** (z. B. `A3K7`, ohne verwechselbare Zeichen O/I/0/1).

- Das Lehrergerät erzeugt den Code beim Anlegen eines Spiels.
- Schüler öffnen `view.html?code=XXXX` oder tippen den Code im Spielwähler ein.
- Pro Code existiert eine Spielstand-Datei `<CODE>.json` und ein Eintrag in der
  `index.json`-Registry des Spiels.
- **Auto-Cleanup:** Spiele, die seit 24 h nicht aktualisiert wurden, werden bei
  jedem Registry-Abruf serverseitig gelöscht (`cleanupExpiredGames`).

Gemeinsame Implementierung: Kern `js/game-session.js` (siehe § 7). Beispiel-
konfiguration und HTML-/CSS-Vorlagen für neue Spiele:
`_templates/spielverwaltung/` (Einstieg `game-session-setup.js`; siehe auch
`CLAUDE.md → ## Spielverwaltung`). Neue Multi-Device-Spiele müssen den Kern
verwenden, keine eigenen Storage-Kopien.

## 6. Echtzeit-Synchronisation

### SSE mit Polling-Fallback

Jedes Storage-Objekt bietet `subscribe(code, callback)`. Ablauf:
1. Ist ein Server da, wird ein **Server-Sent-Events**-Stream geöffnet
   (`?f=<prefix>sse&code=XXXX`). Der Server hält die Verbindung bis zu 30 s
   offen und schickt bei jeder Dateiänderung den kompletten Spielstand.
2. Bricht SSE ab, wird auf **Polling** umgeschaltet (Intervall 1000 ms auf
   Lehrergeräten, 500 ms bei Schiffeversenken-Views). Nach mehreren Fehlern
   bzw. nach ~10 s wird erneut SSE versucht (kein dauerhaftes Polling).
3. Ohne Server (`file://`) läuft ein `localStorage`-Poll.

Der Callback wird nur bei **tatsächlicher Änderung** aufgerufen (JSON-Vergleich
mit dem letzten Stand) — sonst gäbe es Dauer-Re-Renders und flackernde
Eingabefelder/Timer.

### SSE-Details (Server, `api.php` → `sseStream`)

- Erkennt Änderungen zweistufig: pro Iteration billig `filemtime+filesize`,
  nur bei Abweichung zusätzlich `md5_file` (fängt mehrere Saves in derselben
  Sekunde bei gleicher Größe ab).
- Sendet alle 2 s einen Keepalive-Kommentar (`:ka`), damit
  `connection_aborted()` geschlossene Clients erkennt und den PHP-Worker
  freigibt — relevant bei 25+ gleichzeitigen Geräten einer Klasse.

## 7. Schreibmodell (wichtig!) <a id="schreibmodell"></a>

Das Sync-Modell ist **bewusst gemischt**:

- **Autoritative Schreiber** (Lehrergerät, rundenbasierte Spielzüge) schreiben
  den kompletten Spielstand direkt (Plain-Save, **ohne** `_baseRev`). Zu einem
  Zeitpunkt gibt es dafür genau einen legitimen Schreiber (wer gerade dran ist),
  daher ist Last-Write-Wins hier akzeptabel.
- **Umkämpfte Schreibpfade** (Team-Beitritt, Kick, „Ich weiß es!"-Meldung)
  laufen über **optimistische Nebenläufigkeitskontrolle** (`mutate()`-Helfer):
  Sie senden `_baseRev`; stimmt die Version nicht mehr, antwortet der Server mit
  **HTTP 409 + aktuellem Stand**, und der Client merged neu und wiederholt.

Das Feld `takenTeams` (belegte Teams) wird **server-seitig gemerged**: Plain-Saves
senden es nicht mit (Clients strippen es aus dem POST-Body, behalten es aber
lokal), nur `mutate()`-Aufrufe schreiben es. Dadurch kann ein veralteter
Spielzug-Snapshot keine frisch beigetretenen Teams „phantom-kicken".

Details und Protokoll: [api-referenz.md → Nebenläufigkeit](api-referenz.md#nebenlaeufigkeit).

### Storage-Objekte (Überblick)

| Spiel | Objekt | API-Prefix | localStorage-Prefix | Ort |
|-------|--------|-----------|---------------------|-----|
| Risiko-Quiz | `StorageManager` | (keiner) | `rq_` (Stand: `rq_gamestate_<CODE>`) | Kern (`_rqCore`) + Wrapper `StorageManager` in `risiko-quiz/js/shared.js` (Fragen-Methoden und Legacy-Zweig ohne Code unverändert) |
| Leiterspiel | `LsStorage` | `ls-` | `ls_gs_` | Kern (`_lsCore`) + Wrapper in `leiterspiel.js` + `view.html` |
| QuizPfad | `QpStorage` | `qp-` | `qp_gs_` | Kern (`_qpCore`) + Wrapper in `quizpfad.js` + `view.html` + `board.html` |
| Labyrinth | `GameSync` / `BoardSync` | `labyrinth-` | `lab_` | Kern (`_labCore`) + Wrapper in `play.js` + `labyrinth.js` + `board.html` |
| Schiffeversenken | `BsStorage` | `bs-` | `bs_gs_` | Kern (`_bsCore` = `gsCreateStorage`) + Wrapper in `schiffeversenken/js/shared.js` |
| Just One | `JoStorage` | `jo-` | `jo_gs_` | Kern (`_joCore`) + Wrapper in `just-one/js/shared.js` |
| Insider | `InStorage` | `in-` | `in_gs_` | Kern (`_inCore`) + Wrapper in `insider/js/shared.js` |
| Hochstapler | `HsStorage` | `hs-` | `hs_gs_` | Kern (`_hsCore`) + Wrapper in `hochstapler/js/shared.js` |
| Codenames | (eigenes `apiPost`) | action-basiert | — | `codenames/game.js` + `admin.html` |

Schiffeversenken ist das erste Spiel mit Kern + Wrapper: `BsStorage` ist ein
neunzeiliger Wrapper mit den alten Methodennamen/Signaturen über `_bsCore`
(`apiPrefix:'bs-'`, `lsKey: c=>'bs_gs_'+c`, `pollMs:500`, `sseRetryMs` Standard
10000), die Aufrufstellen blieben unverändert. QuizPfad (`QpStorage`),
Labyrinth (`GameSync`, `BoardSync`) und Leiterspiel (`LsStorage`) folgen
demselben Muster (Phase 3), ebenso Just One, Insider und Hochstapler
(Phase 4), und das Risiko-Quiz (Phase 5): `StorageManager` behält alle
Namen, nur die Spielstand-Methoden sind Einzeiler auf `_rqCore`; die
Fragen-Methoden (`loadQuestions`/`saveQuestions`) und der Legacy-Zweig ohne
Code bleiben eigenständig.

Alle server-synchronisierten Objekte (außer Codenames) bieten dieselbe
Schnittstelle: `save`, `load`, `mutate`, `subscribe`, `loadGamesRegistry`,
`deleteGame`, `checkServer` (bzw. `hasServer`). Codenames ist rein
action-basiert (Server ist voll autoritativ) und pollt alle 1,5 s.

#### Gemeinsamer Kern `js/game-session.js`

**Stand (nach Phase 7, Plan abgeschlossen): alle acht Spiele laufen über den Kern** (Schiffeversenken
Phase 2; QuizPfad, Labyrinth, Leiterspiel Phase 3; Just One, Insider,
Hochstapler Phase 4; Risiko-Quiz Phase 5). Ihre Seiten binden
`js/game-session.js` ein; Storage, Spielwähler, Team-Beitritt/Kick und
Session-Guard laufen über den Kern. Die frühere Einzeldatei
`js/session-guard.js` wurde in Phase 6 (AP-6.2) gelöscht; der Guard steckt nur
noch im Kern. Kern-Objekte: `_bsCore`, `_qpCore`, `_labCore`, `_lsCore`,
`_joCore`, `_inCore`, `_hsCore`, `_rqCore`. Beim Risiko-Quiz delegiert nur
`admin.js` den Spielwähler an `gsCreateSelector` (`index.html`/`game.js` behalten
ihren eigenen Join-Screen, siehe [risiko-quiz.md](spiele/risiko-quiz.md)).

Der Kern ersetzt die früher duplizierten Objekte (`QpStorage`, `LsStorage`,
`GameSync`, `BsStorage`, `JoStorage`, …) durch **eine** Fabrik. Jedes Spiel
behält sein Objekt mit den bisherigen Methodennamen und delegiert nur noch an
den Kern (dünner Kompatibilitäts-Wrapper); API-URLs und localStorage-Schlüssel
werden konfiguriert, nicht abgeleitet, damit laufende Spiele und gespeicherte
Teamwahlen die Umstellung überleben. **Verbindlich:** Neue Multi-Device-Spiele
nutzen den Kern, keine eigenen Storage-Kopien (Vorlage:
`_templates/spielverwaltung/game-session-setup.js`).

Fünf Bausteine:

| Baustein | Zweck |
|----------|-------|
| `gsCreateStorage(cfg)` | Code erzeugen, `save`/`load`, CAS-`mutate`, Registry, `subscribe` (SSE mit Polling-Fallback), localStorage-Fallback |
| `gsCreateSelector(cfg)` | Spielwähler (Lehrkraft-Startscreen) auf dem kanonischen Markup `#game-selector.gs-screen`: Spielliste, Erstellen, Beitritt per Code, Löschen, Code-Badge |
| `gsCreateTeamSeat(cfg)` | Exklusiver Team-Beitritt (`takenTeams`), Lehrkraft-Kick, Kick-Erkennung, Auto-Reconnect; nutzt den Guard |
| `gsCreateRoster(cfg)` | Offenes Spieler-Roster (Just One, Insider, Hochstapler): Beitritt mit Namen, Lehrkraft-Kick, Kick-Erkennung, Reconnect, `playerId`-Verwaltung |
| `sgCreateGuard` / `sgMarkReset` | Session-Guard (Beitritt erst nach Spielstart, Reset meldet Schülergeräte ab) |

Wichtige Optionen von `gsCreateStorage` (Standardwerte in Klammern):
`apiPrefix` (Pflicht; `''` = Risiko-Quiz), `lsKey` (Pflicht, `code => Schlüssel`),
`lsScanPrefix`, `apiBase` (`'../api.php'`, auch Funktion), `serverCheck`
(`'head'`; `'protocol'` = nur `file:`-Prüfung, Labyrinth), `serialize` /
`deserialize` / `sanitize` (Hooks), `viewerFilter` (`false`; sendet
`?playerId=`), `stripTakenTeams` (`true`: Plain-Saves senden `takenTeams`
nicht mit, nur `save(gs,{withTakenTeams:true})` und `mutate()` schreiben es),
`pollMs` (1000), `sseRetryMs` (10000), `cacheLoads` (`false`), `defaultTitle`.
`sseRetryMs` ist die Wartezeit nach einem SSE-Fehler, bis SSE erneut versucht
wird (dazwischen Polling); `0` = nie wieder SSE, dauerhaft Polling. Das ist
heute je Spiel verschieden und wird im Migrations-AP gesetzt: QuizPfad, Just
One, Insider, Hochstapler, Leiterspiel `0`; Schiffeversenken `10000`;
Labyrinth `2000`; Risiko-Quiz `10000` (bisher 2 Versuche, dann dauerhaft
Polling; jetzt sofort Polling und nach 10 s ein neuer SSE-Versuch).

**`cacheLoads` (nur Risiko-Quiz):** Spiegelt jeden empfangenen Stand roh
(mit `_rev`) nach `localStorage`, und zwar in `load`, im Poll **und** per SSE.
Der Server bleibt maßgeblich: „OK ohne `meta`" (Spiel gelöscht) liefert `null`
statt des Caches; der Cache gilt nur bei Netz- oder HTTP-Fehler (`load` und
Poll). Die Spiegelung per SSE ist nötig, damit der Poll-Rückfall nach einem
kurzen SSE-Aussetzer keinen älteren Stand aus dem Cache meldet (Review M1,
Phase 5). Ohne `cacheLoads` schreiben GETs nichts in `localStorage`. Die
Option liegt im Kern statt im Wrapper, weil `mutate` intern lädt und
`gsCreateSelector`/`gsCreateTeamSeat` direkt mit dem Kern-Objekt arbeiten.

**Kern-Objekt statt Wrapper (Fallstrick):** `gsCreateTeamSeat` braucht als
`storage` das **Kern-Objekt** aus `gsCreateStorage` (Signatur
`mutate(fn, {code, tries})`), **nicht** den Kompatibilitäts-Wrapper des Spiels
(`mutate(code, fn, tries)`). Mit dem Wrapper antwortet der Server mit HTTP 400
„invalid code“, `claim` liefert still `null` und die Teamliste bleibt
unverändert. Muster in Schiffeversenken: der Kern liegt in
`schiffeversenken/js/shared.js` als Top-Level-`const _bsCore` und ist dadurch
in den Seiten global erreichbar:
`gsCreateTeamSeat({storage:_bsCore, exclusive:true, savedKey:c=>'bs_myteam_'+c, guard:{…}})`.
Neue Spiele legen den Kern daher ebenfalls als benanntes, globales Objekt ab
(`_qpCore`, `_labCore`, `_lsCore`, …); dasselbe gilt für `gsCreateSelector`
(`storage:` = Kern-Objekt).

**Rev-Grenze in `gsCreateTeamSeat` (seit AP-3.fix1):** `claim` bzw. `reconnect`
merken sich die `_rev` des Stands, der den eigenen Platz belegt. `check` meldet
für einen **verspätet zugestellten** Stand (SSE-Puffer, Poll von vor dem
`claim`) mit kleinerer `_rev` und ohne eigene Id kein `'lost-seat'`; ein
Stand mit `_rev >=` Grenze (echter Kick) oder ohne `_rev` löst es weiter aus.
Der Schutz wirkt nur, wenn die Stände `_rev` enthalten – Serialisierung und
Hooks dürfen `_rev` nicht entfernen.

**Reset-Grenze von `claim` (seit `?v=8`, nur mit Guard):** `check` merkt sich
`resetCount` und `_rev` des zuletzt gesehenen **gestarteten** Standes. `claim`
liefert `false` (wie „belegt“), wenn das Spiel nicht gestartet ist oder einen
anderen `resetCount` hat als dieser gesehene Stand; eine ältere `_rev` als
gesehen gilt als Cache, dann entscheidet der Server. Grund: Der Guard würde das
Gerät gleich abmelden, der Platz bliebe aber belegt. Die Spielseiten geben bei
`false` den **frisch geladenen Stand durch ihren normalen Update-Handler**
(`check`/Guard meldet ab → Code-Eingabe, sonst Teamwahl) und zeichnen nicht nur
die Teamliste neu; bei `null` (Fehler) wie bisher die Teamwahl.

**Gespeicherte Teamwahl mit `_rc`-Zusatz (seit `?v=7`):** `claim` schreibt neben
`savedKey` (`xx_myteam_<CODE>`, bleibt eine reine Zahl) den Schlüssel
`savedKey + '_rc'` mit `"<teamId>|<resetCount>"` des Standes nach dem `claim`.
`reconnect` verwirft die Wahl, wenn der Zusatz zu einem anderen Team gehört
(wird ignoriert) oder sein `resetCount` nicht zu `gs.resetCount` (fehlend = 0)
passt: Ein Gerät, das beim Reset geschlossen war, übernimmt dann kein Team mehr,
das inzwischen ein anderes Gerät hat. Alte reine Zahlen ohne Zusatz gelten wie
früher. `forget`, `lost-seat`, Guard-Kick und eine verworfene Wahl löschen beide
Schlüssel. Rest (akzeptiert, N17): Wird ein einzelnes Gerät bei geschlossenem
Gerät gekickt und danach nimmt ein anderes dasselbe Team, kennt `takenTeams`
keinen Besitzer; die Lehrkraft kann erneut trennen.

**`mutate` mit fester Viewer-Id (seit `?v=7`):** `mutate` bildet den
`playerId`-Anhang einmal vor dem ersten `await`; Laden, jeder POST und jede
409-Wiederholung desselben Aufrufs nutzen ihn. Löscht ein Kick oder `forget`
während des Schreibens die Viewer-Id, geht kein gefilterter Stand mehr ohne
`playerId` an den Server (Fall des Hochstapler-„Geists“). `load`, `subscribe` und
Poll nehmen weiter die jeweils aktuelle Id.

**Offline-`save` und `takenTeams`:** Ohne Server (`file://`, mehrere Fenster)
übernimmt ein Save ohne `withTakenTeams` `takenTeams` aus dem gespeicherten
localStorage-Stand, wie der Server es mergt; ein Beitritt aus einem anderen
Fenster geht nicht verloren. `stripTakenTeams:false` ist ausgenommen.

**Helfer für Werte fremder Geräte** (global, in `sanitize`-Hooks benutzen):

| Helfer | Wirkung |
|--------|---------|
| `gsSafeId(v)` | Text oder endliche Zahl, der zu `[A-Za-z0-9_-]{1,64}` passt, sonst `''`; Pflicht für Ids, die in `onclick`/HTML landen |
| `gsSafeNum(v, fallback)` | endliche Zahl (auch als Text `'42'`), sonst Ersatzwert (ohne Angabe 0); `null` bleibt `null`, **`undefined` wird zum Ersatzwert** (fehlende Felder vorher prüfen, sonst legt der Hook sie neu an) |
| `gsDropBadIds(gs, round)` | Roster-Spiele: verwirft Einträge mit ungültiger Id in `players`, `turnOrder` und den in `round` genannten Feldern von `currentRound` (`ids`, `lists`, `maps`, `votes`); `null`/fehlende Felder bleiben |
| `gsElapsedSec(key, id)` | Sekunden seit der ersten Anzeige der Frage `id` auf diesem Tab (sessionStorage unter `key`, übersteht F5): Fragen-Timer startet nach dem Neuladen nicht wieder bei voller Zeit |

Regeln: Werte im `sanitize`-Hook klemmen, nicht an jeder Anzeigestelle; alle
Kopien des Hooks (Lehrkraft, Schüler, Tafel) ändern. **`null` und fehlende Felder
nicht anlegen** (gefilterte Stände enthalten sie regulär nicht). **PHP macht aus
einem leeren `{}` ein `[]`** (Dekodierung mit `assoc`): leere Objekt-Felder
(Labyrinth `config`, Schiffeversenken `grid`/`questionPlayCounts`/
`questionCycleState.subByTop`, Risiko `session`) stellt der Hook bei
`Array.isArray(x) && x.length === 0` wieder als `{}` her, sonst gehen Einträge
beim nächsten Speichern verloren. Die Tests laden die echten Hooks
(`tests/zahlen-sanitize.test.js`, `tests/roster-sanitize.test.js`).

**Spielcodes im Spielwähler:** `gsCreateSelector.show()` zeigt nur Codes, die zu
`/^[A-Z0-9]{4,6}$/` passen (wie `requireValidCode` in `api.php`); der frühere
Adapter `_rqSelectorStorage` im Risiko-Quiz entfiel, `_rqCore` wird direkt
übergeben.

**resetCount-Falle:** `api.php` mergt serverseitig nur `takenTeams`. Jeder
Plain-Save der Lehrkraft muss `resetCount` aus dem Stand mitschicken (das
Spiel hält ihn im lokalen State), sonst fällt er auf dem Server weg und der
Guard erkennt einen späteren Reset nicht (Schülergeräte landen nur in der
Teamwahl statt auf der Code-Eingabe). Reset-/Startpfade, die `takenTeams`
leeren, müssen `mutate` oder `save(gs, {withTakenTeams:true})` nutzen.

**Cache-Bust:** Der Webserver liefert JS ohne Cache-Control. Bei jeder
Änderung an `js/game-session.js` die Version in `?v=` auf **allen**
Einbindungsseiten erhöhen (aktuell `game-session.js?v=8` auf allen 25 Einbindungsseiten); ebenso bei
geänderten Spielskripten (`?v=`). Neu eingebundene Seiten bekommen gleich
`?v=`.

#### `gsCreateRoster` <a id="roster"></a>

Offenes Spieler-Roster statt fixer Teamliste (`players[]` mit
`{id,name,joinedAt}`, optional `turnOrder[]`). Wie `gsCreateTeamSeat` braucht
`storage` das **Kern-Objekt** (`_joCore`/`_inCore`/`_hsCore`, mit
`viewerFilter:true`), nicht den Wrapper.

```js
const roster = gsCreateRoster({
  storage: _joCore,                  // Pflicht
  idKey: c => 'jo_playerId_' + c,    // Pflicht: heutiger localStorage-Schlüssel
  turnOrder: true,                   // false (Hochstapler): kick lässt turnOrder unberührt
  onJoin: (draft, id, name) => {},   // optional, nur beim Neueintrag (Insider: turnOrder.push)
  onKick: (draft, id) => {}          // optional, nach dem Entfernen (currentRound aufräumen)
});
```

| Methode | Zweck |
|---------|-------|
| `playerId(code)` / `saved(code)` / `me()` | Id holen bzw. anlegen (`'p-<zeit36>-<zufall36>'`) / nur lesen / eigene Id |
| `join(code, name)` | setzt die Viewer-Id **vor** dem Laden, `mutate`: `players += {id,name,joinedAt}`; ist die Id schon in `players` (Re-Join), wird **nichts gespeichert** und der geladene Stand zurückgegeben → Stand oder `null` |
| `kick(code, id)` | `mutate`: aus `players[]` und `turnOrder[]` (`currentTurnIdx` klemmen), dann `onKick` → Stand oder `null` |
| `reconnect(code, gs)` | gespeicherte Id in `gs.players` → Id; sonst Schlüssel löschen, Viewer-Id `null` |
| `isKicked(gs, id?)` | nur bei vorhandenem `players`-Array: eigene Id fehlt |
| `forget(code)` | Schlüssel löschen, Viewer-Id `null` |

**Rev-Grenze:** wie bei `gsCreateTeamSeat`. `join`/`reconnect` merken die
`_rev` des Stands mit der eigenen Id; `isKicked` wertet für die eigene Id einen
Stand mit kleinerer `_rev` (verspätet zugestellt) nicht als Kick. Der
Viewer-Filter in `api.php` lässt `_rev` im Stand.

**Viewer-Filter (Schutzumfang):** Schülerseiten setzen **vor jedem Laden** eine
Viewer-Id: die gespeicherte `playerId` oder, vor dem Beitritt (neues Gerät, nach
Kick), den Sentinel `'*'`; die Tafel sendet immer `'*'`. Der Filter schützt
**nur vor ehrlichen Clients**: ohne `playerId` liefert der Server den vollen
Stand (Lehrkraft-Pfad ohne Authentifizierung, siehe
[§8](#sicherheit)). Ein Schüler, der die Konsole benutzt, kommt an die Geheimfelder.
Einzige Serverausnahme beim Geheimfeld-Schutz: der Lehrkraft-Kick eines von zwei
Hochstaplern (`isImpostorKick()`, siehe [api-referenz.md](api-referenz.md)).

Wichtige Optionen von `gsCreateSelector`: `storage` (Pflicht), `viewUrl`,
`pageUrl`, `statusLabels`, `createSkeleton`, `onCreated`, `onEnter`,
`showScreen`, `confirmDelete`, `onReset`, `bannerLinks` sowie für abweichende
Spiele `expiryHint` (`true`; `false` = kein „· Xh Ym übrig“), `bannerId`
(`'code-banner'`; Leiterspiel `'ls-code-banner'`; Leiterspiel, QuizPfad, Labyrinth und Schiffeversenken rufen das Badge nicht mehr auf und zeigen den Code fest in der Kopfzeile; Just One, Insider und Hochstapler nutzen es nie und zeigen den Code im Spiel als Chip `#game-code-link`), `bannerStyle` (Inline-Stil
wie bisher; `null` = kein Inline-Stil, Spiel-CSS gilt) und `renderBanner(code)`
(eigenes Badge-HTML, muss `.code-val` enthalten). `gsCreateTeamSeat`: `storage`
(Pflicht), `exclusive` (`true`), `savedKey`, `teamIds`, `guard`; Reihenfolge
immer zuerst `seat.join(code)`. **Exklusiver Beitritt gilt jetzt in allen fünf
Team-Spielen** (Schiffeversenken, QuizPfad, Labyrinth, Leiterspiel seit AP-3.7,
Risiko-Quiz seit AP-5.4; Schlüssel `bs_/qp_/lab_/ls_/rq_myteam_<CODE>`).
`teamIds` ist nur nötig, wenn die Team-Ids keine Array-Indizes sind
(Risiko-Quiz: Zeitstempel-Ids, `teamIds: gs => gs.teams.map(t => t.id)`).
Teamwechsel und „Verlassen" geben den Platz serverseitig frei (`seat.forget`,
danach `seat.release`; nur mit eigener Team-Id, nach einem Kick ist sie `null`):
Risiko-Quiz (`switchTeam`/`leaveGame`), QuizPfad (`backToJoin`) und Leiterspiel
(`leaveGame`); Schiffeversenken und Labyrinth haben keinen freiwilligen
Teamwechsel. Schlägt `release` fehl, bleibt der Platz belegt und die Lehrkraft
kann trennen (Rest, akzeptiert: `takenTeams` kennt keinen Besitzer). Vollständige Referenz: Kopfkommentare in
[`js/game-session.js`](../js/game-session.js), Spezifikation Plan 4.2–4.4.

**Einbindung:** klassisches Skript, keine ES-Module, vor dem Spielskript:
`<script src="../js/game-session.js"></script>`.

**Kurzbeispiel** (QuizPfad, Wrapper-Muster aus Plan 4.6):

```js
const _qpCore = gsCreateStorage({ apiPrefix:'qp-', lsKey:c=>'qp_gs_'+c,
  lsScanPrefix:'qp_gs_', serialize:_qpSer, deserialize:_qpDeser,
  defaultTitle:'QuizPfad' });
const QpStorage = {
  setCode: c => _qpCore.setCode(c), getCode: () => _qpCore.getCode(),
  generateCode: () => _qpCore.generateCode(), checkServer: () => _qpCore.checkServer(),
  save: (gs, opts) => _qpCore.save(gs, opts),
  mutate: (code, fn, tries) => _qpCore.mutate(fn, { code, tries }),
  load: c => _qpCore.load(c), loadGamesRegistry: () => _qpCore.loadGamesRegistry(),
  deleteGame: c => _qpCore.deleteGame(c), subscribe: (c, cb) => _qpCore.subscribe(c, cb)
};
```

**Session-Guard:** `sgCreateGuard` / `sgMarkReset` (Beitritt erst nach Spielstart,
Reset meldet Schülergeräte ab) stehen im Abschnitt „Session-Guard“ von
`game-session.js`; die Tests laden den Kern als einzige Quelle
(`tests/game-session.guard.test.js`). Tests:
[entwicklung.md → Tests](entwicklung.md#tests).

## 8. Sicherheitsmodell <a id="sicherheit"></a>

Kontext: Schulnetz, Schüler haben die Spielcodes und können die
Entwicklerkonsole öffnen. Das Modell ist pragmatisch, kein Hochsicherheitsdesign.

- **Admin-Token:** Destruktive Endpunkte (Fragendatenbank überschreiben, Spiele
  löschen, Wortlisten/Designer-Bibliotheken schreiben, Vorschläge löschen)
  verlangen den Header `X-Admin-Key: LP-Spiele-2026`. Das Token steht
  zwangsläufig im Quelltext der Lehrkraft-Seiten — es ist eine **Hürde gegen
  Copy-Paste-Vandalismus**, kein echtes Geheimnis. Schüler-Pfade (Spielzüge,
  Beitritt, Vorschläge *einreichen*) bleiben absichtlich offen.
- **XSS:** Alle Nutzertexte (Teamnamen, Fragen, Antworten) werden beim Rendern
  escaped. `color`/`emoji`/`symbolIcon` aus dem synchronisierten Zustand werden
  an der **Vertrauensgrenze** (Deserialisierung) auf sichere Werte geklemmt
  (`#rrggbb`-Regex bzw. kurze Emoji ohne Sonderzeichen), weil der Zustand von
  jedem mit dem Code beschreibbar ist.
- **Direktzugriff:** `.htaccess` sperrt HTTP-Zugriff auf `data/games/`,
  `schiffeversenken/data/games/` und `data/drafts.json` (sonst leakte z. B. das
  Codenames-Kartenlayout). `data/questions.json` bleibt lesbar (statischer
  Fallback der Clients).
- **Backups:** Vor dem Überschreiben von `questions.json`/`gamestate.json`
  rotiert der Server 3 Backup-Generationen (`.bak`, `.bak2`, `.bak3`).
- **Atomarität:** Alle Server-Writes erfolgen atomar (Temp-Datei + `rename`);
  Registry- und CAS-Writes zusätzlich unter `flock` auf einer `.lock`-Datei
  (die absichtlich nie gelöscht wird — sonst bräche die Lock-Semantik).

Bekannte, bewusst akzeptierte Grenzen: Escape-Room-Lösungen und -Codes liegen
clientseitig (localStorage/DOM) und sind mit Aufwand einsehbar; das Escape-Room-
Admin-Passwort (`LP@FOS`) steht im Quelltext. Für den Schulkontext akzeptiert.
Vollständige Liste: [entwicklung.md → Restrisiken](entwicklung.md#restrisiken).

## 9. Theming

Alle Seiten teilen den localStorage-Key `spiele_theme` (`'dark'`/`'light'`), damit
das Theme beim Navigieren erhalten bleibt. Zwei Muster:
- **Light-Standard** (SLF, Startseite, QuizPfad, Labyrinth, Leiterspiel,
  Lernkarten): Klasse `body.dark` überschreibt.
- **Dark-Standard** (Risiko-Quiz, Schiffeversenken, Memory): Klasse `body.light`
  überschreibt.

Escape Room hat ein eigenes System (`body.player-mode` / `body.admin-mode`),
Codenames ebenfalls unabhängig. Die vollständigen CSS-Variablen-Paletten stehen
in `CLAUDE.md → ## Styling-System`.

## 10. Deployment <a id="deployment"></a>

1. Voraussetzung: PHP-Webhosting mit Apache. `mod_rewrite` wird für die
   `.htaccess`-Regeln (SSE-Buffering, Zugriffssperren) empfohlen; fehlt es, läuft
   das Spiel trotzdem, aber SSE kann gepuffert werden (Clients fallen dann auf
   Polling zurück).
2. Gesamtes Verzeichnis hochladen. Das `data/`-Verzeichnis wird bei Bedarf
   automatisch angelegt (`mkdir`), muss aber beschreibbar sein.
3. Einstiegspunkt: `spiele.html`.
4. Für Updates das per `create-zip.ps1` erzeugte `backups/Spiele.zip` hochladen
   (enthält nur geänderte Dateien, **keine** Spieldaten — siehe
   [entwicklung.md](entwicklung.md#backup-und-deployment)).

Das produktive Hosting ist ein Shared-Host (z. B. All-Inkl). Die SSE-Dauer
(30 s) und die Worker-Freigabe per Keepalive sind darauf ausgelegt, den
begrenzten PHP-Prozesspool bei Klassenstärke nicht zu erschöpfen.
