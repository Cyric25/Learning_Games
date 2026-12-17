# Übergabe: Gemeinsamer Kern „Spielverwaltung + Anmeldung“ (Stand nach Phase 7: Plan abgeschlossen)

_Aktualisiert am 2026-12-17 mit AP-7.doc. **Der Plan ist abgeschlossen:** alle 52 Arbeitspakete sind ☑. Offen sind nur noch Schritte des Orchestrators: Merge von `sv-phase-7` nach `main`, Push und das Gesamt-ZIP (folgen durch Orchestrator)._

Maßgeblich ist weiterhin **`PLAN-spielverwaltung.md`**: Abschnitt 0 enthält die Regeln für ausführende Agenten, Abschnitt 8 die Statustabelle, Abschnitt 9 das Testprotokoll, Abschnitt 11 die Sammelliste der Altbestandsfehler (N1 bis N30, jeder Eintrag mit Endstatus), und jedes Arbeitspaket (AP) hat eine Übergabenotiz. Dieses Dokument fasst nur zusammen, was die nächste Sitzung wissen muss.

---

## 1. Stand

| Phase | Inhalt | Stand | Merge auf `main` |
|---|---|---|---|
| 1 | Kern `js/game-session.js` (Storage, Spielwähler, Guard, Team-Sitz) + Node-Tests | ☑ | `c75bd25` |
| 2 | Pilot Schiffeversenken | ☑ | `e8c60c5` |
| 3 | QuizPfad, Labyrinth, Leiterspiel (Leiterspiel neu mit exklusivem Beitritt, E2) | ☑ inkl. AP-3.fix1 | `5f5d36e` |
| 4 | Roster-Baustein `gsCreateRoster` + Just One, Insider, Hochstapler | ☑ inkl. AP-4.fix1 | `9430462` |
| 5 | Risiko-Quiz (exklusiver Beitritt, E2) | ☑ inkl. AP-5.fix1 | in `main` gemergt |
| 6 | Vorlagen, Duplikat-Prüfung, `js/session-guard.js` gelöscht, Gesamtabnahme, Abschlussdokumentation | ☑ inkl. AP-6.fix1 | in `main` gemergt |
| 7 | Nachtrag Altbestandsfehler: AP-7.1 … 7.7, 7.rev, 7.fix1, 7.doc (Branch `sv-phase-7`) | ☑ | folgt durch Orchestrator |

**Plan abgeschlossen: 52 von 52 APs erledigt.** `node tests/run-tests.js` meldet **396/396 grün**.

**Was nach Phase 7 gilt:**
- Alle acht Multi-Device-Spiele laufen über den Kern (`_bsCore`, `_qpCore`, `_labCore`, `_lsCore`, `_joCore`, `_inCore`, `_hsCore`, `_rqCore`) mit dünnen Wrappern; keine Storage-Kopien. `js/session-guard.js` ist gelöscht, der Guard steckt im Kern.
- Der Kern kennt seit Phase 7 die Helfer `gsSafeId`, `gsSafeNum`, `gsDropBadIds` (Werte fremder Geräte in den `sanitize`-Hooks klemmen) und `gsElapsedSec` (Frage-Restzeit nach F5). `claim` liefert `false` auch bei ungesehenem Reset; die gespeicherte Teamwahl hat einen `_rc`-Zusatz; `mutate` hält die Viewer-Id fest; der Offline-`save` übernimmt `takenTeams`. Details: `docs/architektur.md` §7.
- `api.php` hat genau eine Ausnahme im Geheimfeld-Schutz: `isImpostorKick()` (Lehrkraft-Kick eines von zwei Hochstaplern, nur ohne `playerId`). Siehe `docs/api-referenz.md`.
- Risiko-Quiz: Die Lehrkraft speichert über `StorageManager.saveTeacherState` (Zusammenführung, Warteschlange, fremder Reset → Übernahme mit Hinweis). Siehe `docs/spiele/risiko-quiz.md`.
- Doku, `CLAUDE.md`, Vorlagenkommentare und Datei-Map sind auf diesem Stand.

**Cache-Stände** (bei jeder Änderung an `game-session.js` `?v=` auf **allen 25 Einbindungsseiten** erhöhen):

| Datei | Stand |
|---|---|
| `js/game-session.js` | `?v=8` (alle 25 Seiten) |
| `risiko-quiz/js/shared.js` | `?v=5` (Risiko `index/admin/view/practice.html`, Wurzel-`admin.html`) |
| `risiko-quiz/js/game.js` | `?v=6` · `admin.js?v=4` · `css/game.css?v=3` · `css/admin.css?v=2` |
| `quizpfad/js/quizpfad.js` | `?v=6` · `css/quizpfad.css?v=2` |
| `Labyrint-Quiz/js/labyrinth.js` | `?v=7` · `css/labyrinth.css?v=2` · `play.js?v=5` |
| `Leiterspiel-quiz/js/leiterspiel.js` | `?v=12` · `css/leiterspiel.css?v=3` |
| `schiffeversenken/js/shared.js` | `?v=3` (index, view, board) |
| `just-one/js/shared.js`, `insider/js/shared.js`, `hochstapler/js/shared.js` | `?v=4` |
| `just-one/js/game.js` | `?v=2` · `insider/js/game.js?v=2` · `hochstapler/js/game.js?v=3` |
| `play.js` der drei Roster-Spiele | `?v=4` |

**Deploy:** Upload per `backups/Spiele.zip`, erzeugt mit `create-zip.ps1 -Full` (das normale Delta enthält die früheren Phasen nicht). **Merge von `sv-phase-7` nach `main`, Push und das ZIP folgen durch den Orchestrator** (Reihenfolge: erst Git, dann ZIP; beim Bericht ausdrücklich erwähnen, dass ein ZIP erstellt wurde). Wegen der neuen `?v=`-Stände müssen Schülergeräte nach dem Upload die Seiten neu laden; eine noch gecachte `?v=6`-Seite belegt nach einem Reset ein Team und lässt ein altes `_rc` stehen (Review G2, akzeptiert, die Lehrkraft muss dann trennen).

---

## 2. Offene und akzeptierte Einträge

Alle Einträge der Sammelliste (Plan-Abschnitt 11) haben einen Endstatus. **Behoben** sind N1–N8, N10, N11, N14–N16, N18–N30 und der Hauptteil von N17. **Bewusst akzeptiert** (keine Arbeit mehr geplant, Betreiber kann widersprechen):

| Eintrag | Inhalt |
|---|---|
| N9 | Leiterspiel: Teamliste und Kick erst ab `playing`, nicht in der Startreihe (kurz, wird mit dem Wechsel nachgeladen) |
| N12 | Löschen und Neuanlegen unter demselben Code: `_rev` beginnt bei 1, Kick wird auf einem noch offenen alten Gerät verspätet erkannt |
| N13 | Ohne `playerId` liefert der Server den vollen Stand samt Geheimwort (keine Authentifizierung, Schutz nur vor ehrlichen Clients) |
| Rest N17 (und N15) | `takenTeams` kennt keinen Besitzer: Einzel-Kick bei geschlossenem Gerät oder „Verlassen“ eines noch nicht gekickt geglaubten Geräts kann einen fremden Platz freigeben; die Lehrkraft kann erneut trennen |
| G2 (AP-7.rev) | Deploy-Übergang: gecachte `?v=6`-Seite belegt nach Reset neu und lässt ein altes `_rc` stehen |
| 2 Beobachtungen AP-7.fix1 | (1) Öffnet ein zweiter Lehrkraft-Tab ein laufendes Risiko-Quiz-Spiel, verwirft `loadGame` die offene Frage am Server (wie F5). (2) Zwei Lehrkraft-Tabs mit **gleichem** `resetCount` überschreiben sich gegenseitig. Außerdem: Der Rückfall-Plain-Save der Lehrkraft (nur nach Fehler) kann eine gleichzeitige Meldung überschreiben |

---

## 3. Weitere Hinweise

- **Dashboard-Artefakt nicht auffindbar (offen):** Das Artefakt „Fortschritt Spielverwaltung-Kern“ (Slug in Abschnitt 4) ist mit dem aktuell angemeldeten Konto nicht auffindbar („not found“) und wurde seit AP-5.doc nicht mehr nachgezogen. Der Betreiber muss prüfen, mit welchem Konto es angelegt wurde, oder ein neues Artefakt freigeben lassen; danach `tools/plan-status.ps1` und den Ablauf aus Abschnitt 4 einmal ausführen.
- **Nicht im Browser geprüft:** SSE-Echtzeit (Testserver puffert ca. 30 s); `file://`-Betrieb nur per Node-Attrappe.
- **Während des Laufs behobene Bestandsfehler** (nicht nur Migration): QuizPfad-`resetCount` ging bei jedem Lehrkraft-Speichern verloren; Labyrinth `play.html` ohne `#team-select-screen`; Rev-Schutz gegen verspätete Stände; Roster-Spiele luden vor dem Beitritt ungefiltert; Risiko-Poll-Rückfall und gespeicherte Teamwahl nach Spielende (Review Phase 5); in Phase 7 alle Einträge N1–N30.

---

## 4. Umgebung und Werkzeuge

- **Testserver** `C:\allinkl-testserver` (Apache + MariaDB, `http://localhost:8080/spiele-test/`):
  - Starten mit `start-server.cmd`, stoppen mit `stop-server.cmd`, beides aus PowerShell. In Git Bash schlägt das Stop-Skript fehl.
  - Vor dem Start prüfen, ob er noch läuft (Zustand nach Phase 5 nicht festgehalten).
  - Sync mit `powershell -ExecutionPolicy Bypass -File tools/sync-testserver.ps1` (aus dem Worktree heraus).
  - Das DB-Passwort steht in `C:\allinkl-testserver\README.md` und gehört **nie** in Repo-Dateien.
- **Fallstricke beim Browser-Test** (Details in `docs/entwicklung.md` → Tests):
  - **SSE gepuffert:** Der Testserver puffert SSE etwa 20 bis 30 s, die Spiele fallen auf Polling zurück.
  - **Getrennter localStorage:** Für mehrere Schülergeräte die Origins `localhost`, `127.0.0.1`, `s2.localhost:8080`, `s3.localhost:8080` usw. nutzen. `[::1]` geht nicht.
  - **JS-Cache nach dem Sync:** `fetch(url,{cache:'reload'})`, dann neu laden. Bei jeder Kern-Änderung `game-session.js?v=` auf **allen** Einbindungsseiten erhöhen. Aktuell **`game-session.js?v=8` auf allen 25 Einbindungsseiten** (übrige Stände: Tabelle in Abschnitt 1).
  - **Risiko-Quiz testen:** Spiele über die echte Lehrkraft-Oberfläche (`risiko-quiz/index.html`) anlegen, nicht per API. Die Lehrkraft ist `localhost`, Schüler `127.0.0.1` und `s2.localhost:8080`, Tafel `?tafel=1`. Das Reset-Menü hängt hinter dem Lehrermodus-Passwort: stattdessen `resetGame()` im Lehrkraft-Tab aufrufen (vorher `window.confirm` überschreiben), Spielende mit `showEndScreen()`. Kick: `kickTeam(<Zeitstempel-Id>)`. Kick und Belegung erscheinen auf Schülergeräten wegen des SSE-Puffers erst nach etwa 30 s. Auf dem Testserver liegen fremde Spiele `3W4S` und `H5RX` (nicht löschen).
  - **Offline (T6):** `file://` lässt sich im Browser-Pane nicht steuern. Stattdessen einen Node-Static-Server nehmen, der `api.php` mit `socket.destroy()` abbricht. Ein 404 simuliert kein Offline.
  - **Begriffe für Just One, Insider, Hochstapler:** als String-Array setzen, im Lehrkraft-Tab über `localStorage.jo_wordlists` oder `wordlistData`, danach wieder löschen.
  - **Prozesse:** Nur selbst gestartete Prozesse über die eigene PID stoppen, nie per Port-Filter.
- **Dashboard-Artefakt** (Fortschritt, Plan-Regel 18a): Slug `d981b17d-c738-457d-aba1-cb778315c072`, Datensatz `datasets/aps` war zuletzt auf Version 32. **Stand Phase 5 und 6: Das Artefakt ist mit dem aktuell angemeldeten Konto nicht auffindbar („not found“), das Dashboard wurde für AP-5.doc nicht aktualisiert (offen, siehe Abschnitt 3).** Ablauf je Status-Änderung:
  1. `tools/plan-status.ps1 -Plan PLAN-spielverwaltung.md -Out <json>`
  2. `upload_asset`
  3. `db_write update datasets/aps` mit `ifVersion`, `source.url`, `updated.at`, `updated.by`
  4. altes Asset per `delete_asset` löschen
  - Steht auch in der Memory-Datei `reference_dashboard_spielverwaltung.md`.
- **Hilfsskripte des Orchestrators** (`apstart.sh`, `phasemerge.sh`, `parse-inline.js`) lagen im Session-Scratchpad und sind ggf. weg. Ihre Aufgaben:
  - **`apstart.sh`:** Status-Symbol in Abschnitt 8 setzen, committen, pushen, Status exportieren.
  - **`phasemerge.sh`:** `origin/main` in den Phasen-Branch mergen (`.zip-baseline` von `main` nehmen), Tests, Push von Branch und `HEAD:main`, Fast-Forward-Pull im Hauptordner.
  - **`parse-inline.js`:** Inline-`<script>`-Blöcke einer HTML-Datei mit `new Function` parsen.
- **Alte Worktrees:** `C:\tmp\spiele-sv-phase-1` bis `-5` (die ersten beiden waren gesperrt) und `.git/worktrees/spiele-hotfix`. Aufräumen mit `git worktree prune` bzw. `git worktree remove --force <pfad>`, sobald die Ordner nicht mehr gesperrt sind. Die Branches `sv-phase-1` bis `sv-phase-5` sind vollständig in `main` gemergt; `sv-phase-6` folgt nach dem Merge. Neu: `C:\tmp\spiele-sv-phase-6`.

---

## 5. Hinweis zum Lauf

In AP-4.2 hat ein Test-Agent beim Aufräumen per Port-Filter neben seinen eigenen zwei Node-Servern den unbekannten Prozess **PID 7216** beendet (gegen 15:55–16:00 Uhr). Testserver und Browser liefen danach normal weiter. Falls auf dem Rechner seitdem etwas fehlt, könnte es daran liegen.
