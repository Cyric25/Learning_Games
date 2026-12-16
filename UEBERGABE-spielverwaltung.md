# Übergabe: Gemeinsamer Kern „Spielverwaltung + Anmeldung“ (Stand nach Phase 5)

_Aktualisiert am 2026-12-16 mit AP-5.doc (Phase 5 abgeschlossen bis auf Merge und ZIP). Der Lauf wurde auf Wunsch des Betreibers nach Phase 4 angehalten und danach mit Phase 5 fortgesetzt._

Maßgeblich ist weiterhin **`PLAN-spielverwaltung.md`**: Abschnitt 0 enthält die Regeln für ausführende Agenten, Abschnitt 8 die Statustabelle, Abschnitt 9 das Testprotokoll, Abschnitt 11 die Sammelliste der Altbestandsfehler, und jedes Arbeitspaket (AP) hat eine Übergabenotiz. Dieses Dokument fasst nur zusammen, was die nächste Sitzung zum Weitermachen wissen muss.

---

## 1. Stand

| Phase | Inhalt | Stand | Merge auf `main` |
|---|---|---|---|
| 1 | Kern `js/game-session.js` (Storage, Spielwähler, Guard, Team-Sitz) + Node-Tests | ☑ | `c75bd25` |
| 2 | Pilot Schiffeversenken | ☑ | `e8c60c5` |
| 3 | QuizPfad, Labyrinth, Leiterspiel (Leiterspiel neu mit exklusivem Beitritt, E2) | ☑ inkl. AP-3.fix1 | `5f5d36e` |
| 4 | Roster-Baustein `gsCreateRoster` + Just One, Insider, Hochstapler | ☑ inkl. AP-4.fix1 | `9430462` |
| 5 | Risiko-Quiz (AP-5.1 … 5.4, 5.rev, 5.fix1, 5.doc; exklusiver Beitritt, E2) | ☑ inkl. AP-5.fix1, Branch `sv-phase-5` | folgt durch Orchestrator |
| 6 | Vorlagen, Duplikat-Prüfung, `js/session-guard.js` löschen, Gesamtabnahme (AP-6.1, 6.2, 6.rev, 6.doc) | ☐ offen | – |
| 7 | Nachtrag: Altbestandsfehler (Sammelliste, Plan-Abschnitt 11; AP-7.1 … 7.4, 7.rev, 7.doc) | ☐ offen | – |

Gesamt: 37 von 47 APs erledigt, 10 offen (4 in Phase 6, 6 in Phase 7). `node tests/run-tests.js` meldet **169/169 grün**. Das letzte ZIP hat noch die Baseline `9430462` (Phase 4); **Merge nach `main`, Push und ZIP für Phase 5 folgen durch den Orchestrator** und sind bei Erscheinen dieser Notiz noch offen.

**Welche Seite nutzt was:**
- **Alle acht Multi-Device-Spiele laufen über den Kern:** Schiffeversenken, QuizPfad, Labyrinth, Leiterspiel, Just One, Insider, Hochstapler und (neu) Risiko-Quiz. Jedes Spiel hat ein eigenes Kern-Objekt (`_bsCore`, `_qpCore`, `_labCore`, `_lsCore`, `_joCore`, `_inCore`, `_hsCore`, `_rqCore`) und darüber einen dünnen Wrapper mit den alten Signaturen.
- **`js/session-guard.js` wird von keiner Seite mehr eingebunden.** Die Datei bleibt bis AP-6.2 liegen (Byte-Vergleich in `tests/game-session.guard.test.js`), dann wird sie gelöscht.
- **Exklusiver Beitritt (Kick, „belegt“, Reconnect) gilt jetzt in allen fünf Team-Spielen** (Schiffeversenken, QuizPfad, Labyrinth, Leiterspiel, Risiko-Quiz).
- **Risiko-Quiz-Besonderheiten:** `StorageManager` bleibt Wrapper (Fragen-Methoden und Legacy-Zweig ohne Code unverändert); Kern-Option `cacheLoads` (spiegelt load, Poll und SSE); `sseRetryMs:10000`; Team-Ids sind Zeitstempel (`teamIds`); der Spielwähler läuft nur in `admin.js` über `gsCreateSelector` (`index.html`/`game.js` behalten ihren Join-Screen). Details: `docs/spiele/risiko-quiz.md`.

---

## 2. Weitermachen: Phase 6 (Abschluss)

Ablauf wie in den Phasen 2 bis 5. Es gibt ein Arbeitspaket pro Agent, und nach jedem AP wird verifiziert (git status, Tests, Statuszeile), bevor das nächste startet.

1. **Zuerst abschließen (Orchestrator):** Merge `sv-phase-5` nach `main`, Push, ZIP (`create-zip.ps1`) für Phase 5.
2. Worktree für Phase 6 von `main` anlegen:
   ```
   git worktree add C:/tmp/spiele-sv-phase-6 -b sv-phase-6 origin/main
   git -C C:/tmp/spiele-sv-phase-6 push -u origin sv-phase-6
   ```
3. ~~**AP-6.1**~~ ☑ erledigt: Vorlage `_templates/spielverwaltung/game-session-setup.js`, `XxxStorage.js`/`game-manager.js` gelöscht; CLAUDE.md-Abschnitt „Spielverwaltung" (Copy-Paste-Code) bleibt für AP-6.doc.
4. **AP-6.2** (sonnet): Duplikat-Prüfung per Grep, verwaiste Funktionen entfernen, `js/session-guard.js` löschen und die Guard-Tests auf `js/game-session.js` als einzige Ladequelle umstellen. Dabei beachten: Kommentare in `Labyrint-Quiz/play.html`, `Labyrint-Quiz/js/{labyrinth,play}.js` und `quizpfad/js/quizpfad.js` erwähnen „session-guard“ nur als Text; Grep darf diese Treffer nicht blockieren (Kommentar anpassen oder als Treffer erklären).
5. AP-6.rev (opus, nur lesend), bei Befunden AP-6.fix1, dann AP-6.doc. Danach Merge, Push auf `main`, ZIP.

**Danach Phase 7 (Nachtrag, auf Wunsch des Betreibers):** Die unterwegs gefundenen Altbestandsfehler stehen gesammelt in **Plan-Abschnitt 11** (Nummern N1 bis N18, Status je Eintrag) und werden in Phase 7 behoben (Branch `sv-phase-7`, AP-7.1 bis AP-7.doc, Beschreibung im Plan). **Entscheidung zu N1 (Hochstapler-„Geist“):** Die Runde wird weitergespielt; dafür ist `api.php` ausdrücklich freigegeben (Geheimfeld-Schutz nur für gefilterte Viewer). Bis Phase 7 bleibt `api.php` unverändert.

**Bei jedem AP-Start** den Fortschritt im Chat melden (Vorgabe des Betreibers): `Phase <N> – AP-<N.x> (<Kurztitel>) läuft / <k> APs offen` plus „Noch zu machen“.

---

## 3. Offene Befunde und Entscheidungen

Die frühere Liste (A bis H) wird hier **nicht mehr doppelt geführt**: Alle Altbestandsfehler und bewusst offenen Punkte stehen in **`PLAN-spielverwaltung.md` Abschnitt 11** (Nummer, Fundstelle, Quelle, Status). Zuordnung der alten Buchstaben: A = N1, B = N2, C = N13 (akzeptiert), D = N4, N9, N10, E = N11, F = N12, H = N8; G war erledigt (Testserver-CSP, nur Testserver-Effekt).

Zusätzlich zur Sammelliste:
- **Dashboard-Artefakt nicht auffindbar (offen):** Das Artefakt „Fortschritt Spielverwaltung-Kern“ (Slug im Plan, Regel 18a) ist mit dem aktuell angemeldeten Konto nicht auffindbar („not found“). Das Dashboard konnte seit dieser Phase nicht nachgezogen werden. Der Betreiber muss prüfen, mit welchem Konto das Artefakt angelegt wurde, oder ein neues Artefakt freigeben/anlegen lassen; danach `tools/plan-status.ps1` und den Ablauf aus Abschnitt 4 einmal ausführen.
- **Hinweis zu N15:** Teamwechsel/„Verlassen“ geben den Platz nur im Risiko-Quiz frei. Beim Prüfen am Code zeigte sich, dass nur QuizPfad (`backToJoin`) und Leiterspiel (`leaveGame`) überhaupt einen freiwilligen Ausstieg haben; Schiffeversenken und Labyrinth rufen `seat.forget` nur bei Kick, Reset oder Wartezustand auf. Das ist in Phase 7 (AP-7.1) zu bestätigen.

**Während des Laufs behoben** (Bestandsfehler, nicht nur Migration):
- QuizPfad: Der Reset-Zähler ging bei jedem Lehrkraft-Speichern verloren (auch Hotfix `fc4336f` direkt auf `main`).
- Labyrinth `play.html`: Ein Container fehlte, dadurch war die Teamwahl ungestylt und nicht live.
- Rev-Schutz: Ein verspätet zugestellter alter Spielstand wirft Schülergeräte nicht mehr aus Team oder Spielerliste.
- Roster-Spiele: Der erste Load vor dem Beitritt läuft jetzt gefiltert (`playerId=*`), und gekickte Geräte schreiben nicht mehr.
- Risiko-Quiz (Review Phase 5): Poll-Rückfall meldete nach kurzem SSE-Aussetzer einen alten `setup`-Stand (M1, `cacheLoads` spiegelt jetzt auch SSE); nach Spielende blieb die Teamwahl gespeichert (M2).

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
  - **JS-Cache nach dem Sync:** `fetch(url,{cache:'reload'})`, dann neu laden. Bei jeder Kern-Änderung `game-session.js?v=` auf **allen** Einbindungsseiten erhöhen. Aktuell **`game-session.js?v=5` auf allen 25 Einbindungsseiten** (Risiko: `shared.js?v=2`, `game.js?v=3`, `game.css?v=3`, `admin.js?v=2`, `admin.css?v=2`; Roster-Spiele `play.js?v=3`; die übrigen Stände stehen in der Datei-Map).
  - **Risiko-Quiz testen:** Spiele über die echte Lehrkraft-Oberfläche (`risiko-quiz/index.html`) anlegen, nicht per API. Die Lehrkraft ist `localhost`, Schüler `127.0.0.1` und `s2.localhost:8080`, Tafel `?tafel=1`. Das Reset-Menü hängt hinter dem Lehrermodus-Passwort: stattdessen `resetGame()` im Lehrkraft-Tab aufrufen (vorher `window.confirm` überschreiben), Spielende mit `showEndScreen()`. Kick: `kickTeam(<Zeitstempel-Id>)`. Kick und Belegung erscheinen auf Schülergeräten wegen des SSE-Puffers erst nach etwa 30 s. Auf dem Testserver liegen fremde Spiele `3W4S` und `H5RX` (nicht löschen).
  - **Offline (T6):** `file://` lässt sich im Browser-Pane nicht steuern. Stattdessen einen Node-Static-Server nehmen, der `api.php` mit `socket.destroy()` abbricht. Ein 404 simuliert kein Offline.
  - **Begriffe für Just One, Insider, Hochstapler:** als String-Array setzen, im Lehrkraft-Tab über `localStorage.jo_wordlists` oder `wordlistData`, danach wieder löschen.
  - **Prozesse:** Nur selbst gestartete Prozesse über die eigene PID stoppen, nie per Port-Filter.
- **Dashboard-Artefakt** (Fortschritt, Plan-Regel 18a): Slug `d981b17d-c738-457d-aba1-cb778315c072`, Datensatz `datasets/aps` war zuletzt auf Version 32. **Stand Phase 5: Das Artefakt ist mit dem aktuell angemeldeten Konto nicht auffindbar („not found“), das Dashboard wurde für AP-5.doc nicht aktualisiert (offen, siehe Abschnitt 3).** Ablauf je Status-Änderung:
  1. `tools/plan-status.ps1 -Plan PLAN-spielverwaltung.md -Out <json>`
  2. `upload_asset`
  3. `db_write update datasets/aps` mit `ifVersion`, `source.url`, `updated.at`, `updated.by`
  4. altes Asset per `delete_asset` löschen
  - Steht auch in der Memory-Datei `reference_dashboard_spielverwaltung.md`.
- **Hilfsskripte des Orchestrators** (`apstart.sh`, `phasemerge.sh`, `parse-inline.js`) lagen im Session-Scratchpad und sind ggf. weg. Ihre Aufgaben:
  - **`apstart.sh`:** Status-Symbol in Abschnitt 8 setzen, committen, pushen, Status exportieren.
  - **`phasemerge.sh`:** `origin/main` in den Phasen-Branch mergen (`.zip-baseline` von `main` nehmen), Tests, Push von Branch und `HEAD:main`, Fast-Forward-Pull im Hauptordner.
  - **`parse-inline.js`:** Inline-`<script>`-Blöcke einer HTML-Datei mit `new Function` parsen.
- **Alte Worktrees:** `C:\tmp\spiele-sv-phase-1` bis `-5` (die ersten beiden waren gesperrt) und `.git/worktrees/spiele-hotfix`. Aufräumen mit `git worktree prune` bzw. `git worktree remove --force <pfad>`, sobald die Ordner nicht mehr gesperrt sind. Die Branches `sv-phase-1` bis `sv-phase-4` sind vollständig in `main` gemergt; `sv-phase-5` folgt nach dem Merge durch den Orchestrator.

---

## 5. Hinweis zum Lauf

In AP-4.2 hat ein Test-Agent beim Aufräumen per Port-Filter neben seinen eigenen zwei Node-Servern den unbekannten Prozess **PID 7216** beendet (gegen 15:55–16:00 Uhr). Testserver und Browser liefen danach normal weiter. Falls auf dem Rechner seitdem etwas fehlt, könnte es daran liegen.
