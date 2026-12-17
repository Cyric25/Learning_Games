# Entwicklung & Erweiterung

## 0. Vor JEDER Erweiterung: Spezifikation abfragen ⚠️

**Stehende Anweisung des Betreibers:** Wenn ein neues Spiel oder eine größere
Erweiterung gewünscht wird, sind zuerst die folgenden Spezifikationsfragen zu
klären — **bevor** mit dem Planen oder Implementieren begonnen wird. Nicht raten,
nicht mit Defaults „einfach loslegen". Erst fragen, dann planen.

### Spezifikations-Fragebogen (neues Spiel / größere Erweiterung)

1. **Mehrspieler / Multi-Device?**
   - Einzelspieler (rein lokal, kein Server) — wie Memory, Lernkarten, SLF?
   - Oder Multi-Device: mehrere Geräte, ein Spiel, Echtzeit-Sync — wie die
     Quiz-Spiele? → dann Spielverwaltung + Code-System + SSE nötig.

2. **Welche Ansichten werden gebraucht?**
   - Lehrergerät (`index.html`, autoritativ)?
   - Schülergerät (`view.html`/`play.html`)?
   - **Tafelansicht** (`board.html`, Beamer, reine Anzeige)?
   - Einzelspieler-Variante (`solo.html`)?

3. **Fragen aus der zentralen Datenbank (`data/questions.json`) — ja/nein?**
   - Ja (Standard, empfohlen): Konvertierung mit True-Leaf-Regel; Admin verweist
     auf `../admin.html`.
   - Nein: nur wenn die Spielmechanik ein grundlegend anderes Format braucht
     (wie Memory = Paare, Codenames = Wortlisten). Dann eigene Datenstruktur,
     eigener Editor, Grund dokumentieren.

4. **Wenn Multi-Device: Team-Modell?**
   - Feste Teams von der Lehrkraft angelegt?
   - Exklusiver Team-Beitritt (`takenTeams`, ein Gerät pro Team)?
   - Kick durch Lehrkraft nötig?

5. **Wer wertet Antworten aus?**
   - MC automatisch auf dem Schülergerät (schnell) oder über Lehrkraft-Round-Trip?
   - Offene Fragen (immer manuell durch die Lehrkraft)?

6. **Persistenz / Wiederaufnahme?**
   - Soll ein laufendes Spiel nach Reload/Standby fortsetzbar sein
     (Lehrer-Reentry, Schüler-Reconnect)?
   - Highscores (localStorage) bei Einzelspieler?

7. **Editor / Designer nötig?** (z. B. Board-/Labyrinth-Designer)

8. **Theme?** Standard-Palette (Orange hell / Dunkelblau dunkel) oder
   spielspezifisch (Begründung)?

Erst wenn diese Punkte geklärt sind, einen Plan erstellen. Die Antworten
bestimmen, welche der untenstehenden Muster/Vorlagen zum Einsatz kommen.

> Diese Regel gilt auch für KI-Assistenten und ist zusätzlich in `CLAUDE.md`
> verankert.

## 1. Konventionen

- **Sprache:** UI und Code-Kommentare auf Deutsch. Knappe Kommentare, nur wo der
  Code die Einschränkung nicht selbst zeigt.
- **Kein Build, kein Framework, keine neuen Abhängigkeiten.** Reines DOM.
- **Bestehenden Stil je Datei übernehmen** (Namensgebung, Kommentardichte).
- **Öffentliche Funktionsnamen nicht umbenennen** — viele hängen an inline
  `onclick="…"`-Attributen.
- **Styling-Paletten** stehen in `CLAUDE.md → ## Styling-System` (Orange/Dunkelblau
  Standard). Theme-Key: `spiele_theme`.

## 2. Wiederkehrende Muster & Fallstricke

### True-Leaf-Erkennung (Kategoriehierarchien)
Ein Knoten ist nur dann ein Blatt, wenn `questions.length > 0 && (subcategories||[]).length === 0`.
Falsche Prüfung → Kategorien verschwinden. Betrifft alle `convertRQto…`,
`_buildCatNode`, `_countLeafQ`, `collectLeafCategories`.
Details: [datenformate.md](datenformate.md#kritische-regel-true-leaf-erkennung).

### IIFE-Scope bei `onclick`
Funktionen innerhalb `(function(){…})()` sind aus inline `onclick="…"` **nicht**
erreichbar — nur `window.xxx = …`-Exports. Seiteneffekte in einen
`window.`-Export legen. (Trat im Escape Room mehrfach auf.)

### Function Declaration vs. Assignment beim Spielwähler
`onclick="createNewGame()"` findet die Funktion nur, wenn sie eine gehoistete
Function Declaration ist (`async function createNewGame(){}`), nicht als
`window.createNewGame = async function(){}` (nicht gehoistet). `_gsEnter`/
`_gsDelete` als Declarations definieren und danach manuell exportieren.

### Kern statt Storage-Kopien
Die Storage-Logik aller acht Multi-Device-Spiele liegt im gemeinsamen Kern
`js/game-session.js` (`gsCreateStorage` …); die Spiel-Objekte (`LsStorage`,
`QpStorage`, `GameSync`, `JoStorage`, …) sind dünne Wrapper darüber (Liste in
[architektur.md](architektur.md#schreibmodell)). Änderungen am Sync-Verhalten
gehören in den Kern, nicht in einen Wrapper, und lösen einen `?v=`-Bump auf
allen Einbindungsseiten aus. **Neue Spiele bekommen keine eigene Storage-Kopie.**

### Schreibmodell nicht verwechseln
Rundenbasierte Spielzüge = Force-Write. Nur umkämpfte Pfade (Beitritt/Kick/
Steal) = `mutate()` mit `_baseRev`. Siehe
[api-referenz.md](api-referenz.md#nebenlaeufigkeit).

### `takenTeams` nur über `mutate()`
Plain-Saves müssen `takenTeams` aus dem POST-Body strippen (localStorage behält
es), der Server merged es. Sonst Phantom-Kicks.

### XSS an der Vertrauensgrenze
`color`/`emoji`/`symbolIcon` aus dem Sync-Zustand bei der Deserialisierung
klemmen (nicht an jeder Render-Stelle). Nutzertexte immer escapen.

### Rich-Content nur über js/rich-content.js
Inhalts-Strings (Fragen, Optionen, Antworten, Begriffe, …) werden mit
`renderRichContent()` angezeigt (escaped selbst, rendert `$…$`-Formeln und
`![…](…)`-Bilder mit geklemmter src) bzw. `richToPlainText()` für Stellen ohne
HTML. Keine eigenen Formel-/Bild-Renderer bauen; pro Seite
`lib/katex/katex.min.js` + `js/rich-content.js` einbinden. Details:
[datenformate.md §0](datenformate.md) und `CLAUDE.md → Rich-Content`.

### Change-Detection im `subscribe`
Callback nur bei tatsächlicher Änderung aufrufen (JSON-Vergleich), sonst
Dauer-Re-Renders / flackernde Timer & Eingabefelder.

## 3. Tests <a id="tests"></a>

Seit Phase 1 des Kern-Umbaus gibt es einen kleinen Node-Testlauf (ohne npm,
nur Node-Bordmittel) für den gemeinsamen Kern `js/game-session.js`:

```
node tests/run-tests.js            # alle Tests
node tests/run-tests.js teamseat   # nur Tests, deren "Datei Testname" den Filter enthält
```

- Gefunden werden `tests/*.test.js`; jede Datei exportiert ein Objekt
  `{ 'Testname': async function () { … } }` (oder eine Funktion, die es liefert).
- `TEST_TIMEOUT_MS` — Zeitlimit pro Test (Standard 5000; `0` = kein Limit).
  `TEST_DIR` — anderer Testordner (nur für die Selbsttests des Läufers).
- **Exit-Codes:** `0` alles grün; `1` bei Fehlschlag, Zeitüberschreitung, wenn
  der Prozess ohne Summenzeile endet (hängende Promise, vorzeitiges
  `process.exit`) oder wenn 0 Tests ausgeführt wurden (auch Filter ohne
  Treffer). Der Lauf ist nie still grün.
- `tests/helpers/fake-env.js` stellt Attrappen für die Browser-Umgebung
  (`localStorage`, `fetch`, `EventSource`, Timer, `location`, `document`):
  `createEnv({protocol})`, `env.load('js/game-session.js')`, globale
  Funktionen unter `env.ctx`.
- Die Kern-Testdateien (`game-session.storage/cache/selector/guard/teamseat/roster.test.js`,
  zusammen 166 Tests; `cache` sichert die Kern-Option `cacheLoads` des
  Risiko-Quiz ab, einschließlich SSE-Spiegelung und HTTP-Fehler im Poll)
  sind der Vertrag des Kerns und werden nicht angepasst, um Fehler zu
  „reparieren“ (Ausnahme in Phase 7: der Re-Join-Test des Rosters, weil Re-Join
  jetzt nichts mehr speichert).
- **Seit Phase 7 zusätzlich** (alle laden die echten Spieldateien; Seiten-Skripte
  laufen über `tests/helpers/fake-page.js`): `zahlen-sanitize` (Hooks der
  sieben Spiele klemmen Zahlen/Ids, PHP-Rundlauf `[]`↔`{}`), `roster-sanitize`
  (`gsDropBadIds` in Just One/Insider/Hochstapler), `team-spiele-altfehler`
  (N8, N10, N15), `hochstapler-kick` (N1, Kick-Fälle), `risiko-storage`
  (`saveTeacherState`, Zusammenführung, fremder Reset), `nebenfunde` und
  `nebenfunde-beitritt` (N24–N30, `claim`-Reset-Grenze, `gsElapsedSec`).
  Stand nach Phase 7: **396 Tests**. Neue Fehlerbehebungen immer zuerst als roten
  Test festhalten.

**Testserver (`tools/sync-testserver.ps1`):**
`powershell -ExecutionPolicy Bypass -File tools\sync-testserver.ps1 [-Target <Pfad>]`
spiegelt das Repo per `robocopy /MIR` nach `…\spiele-test` des lokalen
All-Inkl-Testservers (Standard `C:\allinkl-testserver\www\htdocs\w0000001\spiele-test`;
das Ziel muss auf `\spiele-test` enden). Nicht kopiert werden `.git`
(`/XD`/`/XF`), `.claude`, `backups`, `dist`, `tests`, `tools` und `data\` —
Testdaten im Ziel bleiben erhalten. Zusätzlich hängt das Skript idempotent
einen Block `# BEGIN/END sync-testserver: CSP-Override` (`Header always unset
Content-Security-Policy`) an die **Ziel-**`.htaccess` an. Grund: Die
Webroot-`.htaccess` des Testservers gehört zu einem anderen Projekt und setzt
`script-src 'self'`; das blockiert die Inline-Skripte der Spiele. Die
`.htaccess` des Repos bleibt unverändert.

**Dashboard-Export (`tools/plan-status.ps1`):** liest Statustabelle
(Abschnitt 8) und Phasenübersicht (Abschnitt 6) aus `PLAN-spielverwaltung.md`
und schreibt sie als JSON für das Fortschritts-Dashboard (Plan-Regel 18a):
`powershell -ExecutionPolicy Bypass -File tools\plan-status.ps1 [-Plan …] [-Out …]`.
`tests/` und `tools/` sind nicht Teil des Deploy-ZIPs.

**Browser-Tests auf dem Testserver (Erfahrungen aus Phase 2):**

- **SSE wird gepuffert:** Der lokale Testserver (Apache/PHP unter Windows)
  liefert SSE-Antworten erst am Stream-Ende (erste Daten nach ~30 s). Updates
  (Spielstart, Reset, Kick) kommen im Test daher nur etwa alle 30 s per SSE an;
  das ist kein Codefehler. Für Latenztests im Tab `window.EventSource` durch
  eine Attrappe ersetzen, die sofort `onerror` feuert — dann greift das
  Polling (z. B. 500 ms). Zu viele parallele EventSource-Verbindungen
  (Browser-Limit) verschärfen das.
- **`file://`-Test (T6):** Der Browser-Pane kann `file://` nicht steuern.
  Stattdessen einen kleinen Node-Static-Server ohne PHP starten (z. B.
  `127.0.0.1:8099`); `api.php` ist dort nicht verfügbar, der Client fällt
  auf den localStorage-Pfad zurück. Der `file:`-Zweig des Kerns selbst ist
  durch die Kern-Tests abgedeckt. Server danach wieder stoppen.
- **`data/questions.json` fehlt:** Der Sync schließt `data\` aus, der Testserver
  hat daher keine zentrale Fragendatenbank. Eine kleine Testdatei (einige
  Fragen) von Hand unter `spiele-test\data\questions.json` anlegen; sie bleibt
  bei späteren Syncs erhalten.
- Mit `window.confirm`-Überschreibung vermeiden, dass Löschdialoge den Test
  blockieren; Testspiele danach löschen.
- **Cache-Bust (Regel):** Der Webserver sendet JS ohne Cache-Control, Browser behalten
  nach einem Update das alte Skript. Bei jeder Änderung an `js/game-session.js`
  `?v=` auf allen Einbindungsseiten erhöhen (Grep `game-session.js?v=`), ebenso bei
  geänderten Spielskripten. Im Browser-Test sonst die Seite per
  `fetch(url,{cache:'reload'})` + Reload aktualisieren.

Für alles andere gilt weiterhin der manuelle Prüfablauf:

- **PHP-Syntax:** `php -l api.php`, `php -l codenames/api.php`
- **JS-Syntax:** `node --check <datei.js>` für jede geänderte `.js`
- **Inline-Scripts (HTML):** jeden `<script>`-Block ohne `src` extrahieren und
  per `new Function(src)` in Node parsen (kleines Wegwerf-Skript).
- **Server-Verhalten:** `php -S 127.0.0.1:8899` + `curl` — z. B. CAS-409,
  `takenTeams`-Merge, Token 403/200, Schüler-Pfade offen. Testspielstände danach
  löschen (`data/games/<spiel>/TSTx.json` + `.lock` + Registry-Eintrag).
  **Achtung:** von `php -S` erzeugte/veränderte Dateien unter `data/` prüfen und
  nicht versehentlich versionierte Dateien (z. B. `data/drafts.json`) committen.
- **Logik-Roundtrips:** wo sinnvoll ein Wegwerf-Node-Skript, das die reine
  Funktion prüft (Beispiel: MD-Export→Parse→Vergleich für `MDParser`).

## 4. Checkliste: neues Multi-Device-Spiel

Wenn der Fragebogen (§0) „Multi-Device + zentrale DB" ergibt:

1. Ordner anlegen; HTML-/CSS-Vorlagen und die Beispielkonfiguration aus
   `_templates/spielverwaltung/` übernehmen (`_templates/README.md` erklärt die
   Integration).
2. In `api.php` einen Prefix im `$gameDirs`-Array ergänzen (Verzeichnis unter
   `data/games/<spiel>/`). SSE/Registry/Game-Endpunkte entstehen automatisch aus
   dem Prefix.
3. In `.htaccess` den SSE-`RewriteCond` und die Deny-Regel um den neuen Prefix
   erweitern.
4. Kern `js/game-session.js` einbinden und nach
   `_templates/spielverwaltung/game-session-setup.js` konfigurieren
   (`gsCreateStorage` + dünner Wrapper, `gsCreateSelector`,
   `gsCreateTeamSeat` bzw. `gsCreateRoster`); keine eigenen Storage-Kopien
   (verbindliche Regel, `CLAUDE.md → Spielverwaltung`). Bekannte Fallen stehen
   im Kopf von `game-session-setup.js` (Kern-Objekt statt Wrapper als
   `storage`, `seat.join`/`check` zuerst, `resetCount` bei jedem Plain-Save,
   Viewer-Id bei Roster-Spielen, `sanitize` klemmt Werte fremder Geräte und legt
   fehlende Felder nicht an, PHP macht aus leerem `{}` ein `[]`, `claim` → `false`
   heißt „frischen Stand durch den Update-Handler geben“, `?v=`-Bump auf allen
   Seiten, aktuell `game-session.js?v=8`).
5. `index.html` (Spielwähler + Setup + Board), `view.html`, optional
   `board.html`/`solo.html`. `admin.html` als Verweis auf `../admin.html`.
   **Der Spielwähler nutzt den einheitlichen Look:** `css/spielwaehler.css`
   einbinden + Klasse `gs-screen` am Selector-Screen (verbindliche Regel,
   siehe `CLAUDE.md → Spielverwaltung → Einheitlicher Spielwähler-Look`).
6. Konvertierung `convertRQto<Spiel>` mit True-Leaf-Regel; `activeCategoryIds`
   für Resume speichern.
7. Spiel in `spiele.html` registrieren (`DEFAULT_ENABLED`/`NEW_GAMES`).
8. Dokument unter `docs/spiele/<spiel>.md` anlegen und in `docs/README.md`
   verlinken. `reference_file_map.md` (Memory) aktualisieren.
9. Testablauf aus §3 durchlaufen.

## 5. Backup & Deployment <a id="backup-und-deployment"></a>

Workflow des Betreibers (Reihenfolge einhalten):

1. **Erst Git:** `git add -A && git commit` (Message auf Deutsch), dann
   `git push origin main`.
2. **Dann ZIP:**
   `powershell -ExecutionPolicy Bypass -File ".../create-zip.ps1"`
   - erzeugt `backups/Spiele.zip` (Delta: nur geänderte Dateien seit letztem ZIP,
     **ohne** Spieldaten) → dieses auf den Server hochladen
   - erzeugt ein versioniertes Voll-Archiv unter `backups/FULL/`
   - erzeugt bei Bedarf Pro-Spiel-ZIPs unter `dist/` (alle Spiele inkl. Just One,
     Insider, Hochstapler). Jedes Einzelspiel-ZIP enthält zusätzlich die
     gemeinsamen Ordner `js/`, `css/`, `lib/`, `api.php`, `.htaccess` und die
     Querbezüge (Insider → `just-one/js/wordlist-shared.js`, Hochstapler →
     zusätzlich `insider/js/vote-shared.js`), Pfade wie im Projekt; ohne
     Spieldaten (`data/`), Tests, Tools, Vorlagen. Ändert sich eine gemeinsame
     Datei, werden im Delta-Lauf alle Einzelspiel-ZIPs neu gebaut. Nicht
     enthalten sind Seiten anderer Spiele, auf die nur verlinkt wird
     (`spiele.html`, `admin.html`, `just-one/admin.html`).
3. Immer erwähnen, dass ein ZIP erstellt wurde.
4. Das normale Delta enthält nur Änderungen seit dem letzten ZIP. Soll ein
   Upload-Paket alle Änderungen mehrerer Phasen enthalten (z. B. am Ende des
   Kern-Umbaus), `create-zip.ps1 -Full` verwenden.

Weitere Skripte: `create-zip-game.ps1` (einzelnes Spiel), `create-zip-memory.ps1`.
GitHub-Repo: https://github.com/Cyric25/Learning_Games

**Nicht committen/löschen:** Inhalte von `data/games/` sind teils versioniert
(bestehende Konvention) — nicht anfassen. Keine Laufzeitdaten committen, die der
Server erzeugt.

## 6. Offene Restrisiken <a id="restrisiken"></a>

Bewusst offen gelassen (Schulkontext-Abwägung):

- **Escape-Room-Lösungen** liegen clientseitig (localStorage/DOM) und sind mit
  Aufwand einsehbar; das Escape-Room-Admin-Passwort `LP@FOS` steht im Quelltext.
- **Admin-Token** `LP-Spiele-2026` ist kein Geheimnis (steht im Client-Quelltext),
  nur eine Vandalismus-Hürde. Bei Bedarf ändern (siehe
  [api-referenz.md → Admin-Token](api-referenz.md#3-admin-token)).
- **Risiko-Quiz Speichern:** Der Rückfall-Plain-Save der Lehrkraft (nur nach Fehler
  oder sechs Konflikten) kann eine gleichzeitige Schüler-Meldung überschreiben; zwei
  Lehrkraft-Tabs mit gleichem `resetCount` überschreiben sich gegenseitig
  (→ [risiko-quiz.md](spiele/risiko-quiz.md)).
- **Offene Posten der Sammelliste (Plan-Abschnitt 11), bewusst akzeptiert:** N9
  (Leiterspiel: Teamliste/Kick erst ab `playing`), N12 (Löschen und Neuanlegen unter
  demselben Code: verspätete Kick-Erkennung auf altem Gerät), N13 (ohne `playerId`
  liefert der Server den vollen Stand), Rest von N17/N15 (`takenTeams` kennt keinen
  Besitzer).
- **Memory-Paare / Settings** haben keinen Token-Schutz (nicht Teil der
  Härtungsrunde).
- **SSE bei sehr großen Klassen** hält je Verbindung einen PHP-Worker (bis 30 s).
  Keepalive gibt abgebrochene Verbindungen frei; bei extrem knappem
  Worker-Budget bleibt Long-Polling die sauberere (nicht umgesetzte) Alternative.

## 7. Referenzdokumente

- `CLAUDE.md` — verbindliche Kurzreferenz (Styling-Paletten, Copy-Paste-Muster,
  MD-Dialekte im Detail).
- `memory/reference_file_map.md` (im Memory-Ordner der KI) — Screen-IDs und
  JS-Funktions-Zeilennummern. **Regelmäßig veraltet** — Zeilennummern immer per
  Grep auf Funktionsnamen verifizieren.
- `_templates/README.md` — Integrationsanleitung für die Spielverwaltung.
