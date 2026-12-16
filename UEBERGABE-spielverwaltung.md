# Übergabe: Gemeinsamer Kern „Spielverwaltung + Anmeldung“ (Stand nach Phase 4)

_Geschrieben am 2026-12-16 vom Orchestrator nach Abschluss von Phase 4. Der Lauf wurde auf Wunsch des Betreibers nach Phase 4 angehalten._

Maßgeblich ist weiterhin **`PLAN-spielverwaltung.md`**: Abschnitt 0 enthält die Regeln für ausführende Agenten, Abschnitt 8 die Statustabelle, Abschnitt 9 das Testprotokoll, und jedes Arbeitspaket (AP) hat eine Übergabenotiz. Dieses Dokument fasst nur zusammen, was die nächste Sitzung zum Weitermachen wissen muss.

---

## 1. Stand

| Phase | Inhalt | Stand | Merge auf `main` |
|---|---|---|---|
| 1 | Kern `js/game-session.js` (Storage, Spielwähler, Guard, Team-Sitz) + Node-Tests | ☑ | `c75bd25` |
| 2 | Pilot Schiffeversenken | ☑ | `e8c60c5` |
| 3 | QuizPfad, Labyrinth, Leiterspiel (Leiterspiel neu mit exklusivem Beitritt, E2) | ☑ inkl. AP-3.fix1 | `5f5d36e` |
| 4 | Roster-Baustein `gsCreateRoster` + Just One, Insider, Hochstapler | ☑ inkl. AP-4.fix1 | `9430462` |
| 5 | Risiko-Quiz (AP-5.1 … 5.4, 5.rev, 5.doc) | ☐ offen | – |
| 6 | Vorlagen, Duplikat-Prüfung, `js/session-guard.js` löschen, Gesamtabnahme (AP-6.1, 6.2, 6.rev, 6.doc) | ☐ offen | – |

Gesamt: 30 von 40 APs erledigt, 10 offen. `node tests/run-tests.js` meldet **147/147 grün**. Das letzte ZIP hat die Baseline `9430462`.

**Welche Seite nutzt was:**
- **Über den Kern** laufen Schiffeversenken, QuizPfad, Labyrinth, Leiterspiel, Just One, Insider und Hochstapler. Jedes Spiel hat ein eigenes Kern-Objekt (`_bsCore`, `_qpCore`, `_labCore`, `_lsCore`, `_joCore`, `_inCore`, `_hsCore`) und darüber einen dünnen Wrapper mit den alten Signaturen.
- **Noch nicht migriert** ist das Risiko-Quiz. Nur noch `risiko-quiz/index.html` und `risiko-quiz/view.html` binden `js/session-guard.js` ein.

---

## 2. Weitermachen: Phase 5 (Risiko-Quiz)

Ablauf wie in den Phasen 2 bis 4. Es gibt ein Arbeitspaket pro Agent, und nach jedem AP wird verifiziert (git status, Tests, Statuszeile), bevor das nächste startet.

1. Worktree von `main` anlegen:
   ```
   git worktree add C:/tmp/spiele-sv-phase-5 -b sv-phase-5 origin/main
   git -C C:/tmp/spiele-sv-phase-5 push -u origin sv-phase-5
   ```
2. **AP-5.1** (opus): Die Spielstand-Methoden des `StorageManager` an den Kern delegieren. Offen aus AP-1.rev (M3): Wie viel von `StorageManager` wird Wrapper? Das entscheidet der AP-Agent und begründet es. Dabei unbedingt beachten:
   - **Die Hinweise im AP-Abschnitt** (aus AP-1.rev, AP-2.rev, AP-3.fix1): `storage` ist immer das Kern-Objekt, nie der Wrapper. Und `StorageManager` bzw. die Deserialisierung darf `_rev` **nicht** entfernen, sonst greift der Rev-Schutz gegen verspätete Altstände nicht.
   - **Reset-Pfade in `risiko-quiz/js/game.js`** (ca. Z. 1668 und 1727): Sie brauchen `save(…, {withTakenTeams:true})` oder `mutate`, sobald der exklusive Beitritt kommt (AP-5.4).
   - **Schlüssel** `rq_myteam_<CODE>` (AP-5.4).
   - **`sseRetryMs` für Risiko** wird in AP-5.1 entschieden. Bisherige Werte: Schiffeversenken 10000, Labyrinth 2000, alle anderen 0.
3. AP-5.2 bis AP-5.4, dann AP-5.rev (opus, nur lesend), bei Befunden AP-5.fix1, dann AP-5.doc. Danach Merge, Push auf `main`, ZIP.
4. Phase 6 wie im Plan. In AP-6.2 wird `js/session-guard.js` gelöscht (erst wenn Risiko migriert ist) und die Vorlagen werden ersetzt (Entscheidung E6).

**Bei jedem AP-Start** den Fortschritt im Chat melden (Vorgabe des Betreibers): `Phase <N> – AP-<N.x> (<Kurztitel>) läuft / <k> APs offen` plus „Noch zu machen“.

---

## 3. Offene Befunde und Entscheidungen

| # | Befund | Wo | Vorschlag | Braucht |
|---|---|---|---|---|
| A | **Hochstapler-„Geist“** (G1 aus AP-4.rev, Altbestand): Wird einer von 2 Hochstaplern gekickt, stellt `protectSecretRoundFields` `impostorIds` wieder her. Das Spiel läuft richtig weiter, aber das Ergebnis zeigt „(entfernt) & …“. | `api.php` Z. ~129, `hochstapler/js/game.js` onKick | (a) In `api.php` den Schutz nur bei gefilterten Viewern anwenden, oder (b) beim Kick eines Hochstaplers die Runde zurücksetzen | Entscheidung Betreiber (`api.php` ist im Plan ein Nicht-Ziel) |
| B | **Ungeescapte `playerId` in `onclick`** (G3, Altbestand): Ein präparierter Client könnte Code in die Lehrkraft-Seite einschleusen. | Lehrkraft-Chips und Abstimmungsbuttons in Just One, Insider, Hochstapler | Ids über `data-id` übergeben oder auf `/^[\w-]+$/` klemmen | Härtung in Phase 6 |
| C | **Viewer-Filter schützt nur vor ehrlichen Clients**: Ohne `playerId` liefert der Server den vollen Stand (Lehrkraft-Pfad ohne Authentifizierung). Dokumentiert in `docs/architektur.md` §7. | `api.php` | Nur mit Authentifizierung lösbar | Bewusste Entscheidung, derzeit akzeptiert |
| D | **Leiterspiel-Kleinkram**: Teamliste und Kick erst ab `playing`, nicht schon in der Startreihe (G4-Rest). Ein neues Spiel nach `confirmQuit` erbt `resetCount`/`createdAt` (G5). `team.position` wird ungeklemmt in innerHTML geschrieben (G6). | `Leiterspiel-quiz/js/leiterspiel.js`, `view.html` | Siehe `docs/spiele/leiterspiel.md` → Bekannte Einschränkungen | Optional, Phase 6 |
| E | **Re-Join speichert gefilterten Stand** (G4 aus AP-4.rev): Über die Oberfläche nicht erreichbar. | `gsCreateRoster.join` | Nur vermerkt | – |
| F | **Grenzfall gleicher Code**: Wird ein Spiel gelöscht und unter **demselben** Code neu angelegt, beginnt `_rev` wieder bei 1. Ein Kick wird auf einem alten Gerät erst erkannt, wenn die neue `_rev` die gespeicherte Grenze erreicht. | Rev-Grenze in `gsCreateTeamSeat`/`gsCreateRoster` | Nur vermerkt; Codes sind zufällig | – |
| G | **Content-Security-Policy auf dem Live-Server?** Die Webroot-`.htaccess` des Testservers (gehört zur Klassenverwaltung, einem anderen Projekt) setzt `script-src 'self'` und blockiert damit alle Inline-Skripte der Spiele. `tools/sync-testserver.ps1` hebt das nur im Testordner `spiele-test/.htaccess` auf. | Testserver-Webroot | **Klären, ob die Spiele live unter derselben Webroot laufen.** Falls ja, brauchen sie dort dieselbe Aufhebung oder die Inline-Skripte müssen ausgelagert werden. | Antwort Betreiber |
| H | **Schiffeversenken Reset-Race** (G2 aus AP-2.rev, Altbestand) | `schiffeversenken/index.html` Z. ~510–514 | Siehe Übergabenotiz AP-2.rev | Optional |

**Während des Laufs behoben** (Bestandsfehler, nicht nur Migration):
- QuizPfad: Der Reset-Zähler ging bei jedem Lehrkraft-Speichern verloren. Das ist auch als Hotfix `fc4336f` direkt auf `main` gegangen.
- Labyrinth `play.html`: Ein Container fehlte, dadurch war die Teamwahl ungestylt und nicht live.
- Rev-Schutz: Ein verspätet zugestellter alter Spielstand wirft Schülergeräte nicht mehr aus Team oder Spielerliste.
- Roster-Spiele: Der erste Load vor dem Beitritt läuft jetzt gefiltert (`playerId=*`), und gekickte Geräte schreiben nicht mehr.

---

## 4. Umgebung und Werkzeuge

- **Testserver** `C:\allinkl-testserver` (Apache + MariaDB, `http://localhost:8080/spiele-test/`):
  - Starten mit `start-server.cmd`, stoppen mit `stop-server.cmd`, beides aus PowerShell. In Git Bash schlägt das Stop-Skript fehl.
  - Am Ende dieses Laufs wurde er gestoppt.
  - Sync mit `powershell -ExecutionPolicy Bypass -File tools/sync-testserver.ps1` (aus dem Worktree heraus).
  - Das DB-Passwort steht in `C:\allinkl-testserver\README.md` und gehört **nie** in Repo-Dateien.
- **Fallstricke beim Browser-Test** (Details in `docs/entwicklung.md` → Tests):
  - **SSE gepuffert:** Der Testserver puffert SSE etwa 20 bis 30 s, die Spiele fallen auf Polling zurück.
  - **Getrennter localStorage:** Für mehrere Schülergeräte die Origins `localhost`, `127.0.0.1`, `s2.localhost:8080`, `s3.localhost:8080` usw. nutzen. `[::1]` geht nicht.
  - **JS-Cache nach dem Sync:** `fetch(url,{cache:'reload'})`, dann neu laden. Bei jeder Kern-Änderung `game-session.js?v=` auf **allen** Einbindungsseiten erhöhen. Aktuell `v=2` bei den Team-Spielen und `v=3` bei den Roster-Spielen.
  - **Offline (T6):** `file://` lässt sich im Browser-Pane nicht steuern. Stattdessen einen Node-Static-Server nehmen, der `api.php` mit `socket.destroy()` abbricht. Ein 404 simuliert kein Offline.
  - **Begriffe für Just One, Insider, Hochstapler:** als String-Array setzen, im Lehrkraft-Tab über `localStorage.jo_wordlists` oder `wordlistData`, danach wieder löschen.
  - **Prozesse:** Nur selbst gestartete Prozesse über die eigene PID stoppen, nie per Port-Filter.
- **Dashboard-Artefakt** (Fortschritt, Plan-Regel 18a): Slug `d981b17d-c738-457d-aba1-cb778315c072`, Datensatz `datasets/aps` ist aktuell auf Version 32. Ablauf je Status-Änderung:
  1. `tools/plan-status.ps1 -Plan PLAN-spielverwaltung.md -Out <json>`
  2. `upload_asset`
  3. `db_write update datasets/aps` mit `ifVersion`, `source.url`, `updated.at`, `updated.by`
  4. altes Asset per `delete_asset` löschen
  - Steht auch in der Memory-Datei `reference_dashboard_spielverwaltung.md`.
- **Hilfsskripte des Orchestrators** (`apstart.sh`, `phasemerge.sh`, `parse-inline.js`) lagen im Session-Scratchpad und sind ggf. weg. Ihre Aufgaben:
  - **`apstart.sh`:** Status-Symbol in Abschnitt 8 setzen, committen, pushen, Status exportieren.
  - **`phasemerge.sh`:** `origin/main` in den Phasen-Branch mergen (`.zip-baseline` von `main` nehmen), Tests, Push von Branch und `HEAD:main`, Fast-Forward-Pull im Hauptordner.
  - **`parse-inline.js`:** Inline-`<script>`-Blöcke einer HTML-Datei mit `new Function` parsen.
- **Alte Worktrees:** `C:\tmp\spiele-sv-phase-1` bis `-4` (die ersten beiden waren gesperrt) und `.git/worktrees/spiele-hotfix`. Aufräumen mit `git worktree prune` bzw. `git worktree remove --force <pfad>`, sobald die Ordner nicht mehr gesperrt sind. Die Branches `sv-phase-1` bis `sv-phase-4` sind vollständig in `main` gemergt.

---

## 5. Hinweis zum Lauf

In AP-4.2 hat ein Test-Agent beim Aufräumen per Port-Filter neben seinen eigenen zwei Node-Servern den unbekannten Prozess **PID 7216** beendet (gegen 15:55–16:00 Uhr). Testserver und Browser liefen danach normal weiter. Falls auf dem Rechner seitdem etwas fehlt, könnte es daran liegen.
