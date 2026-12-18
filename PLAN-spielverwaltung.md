# Projektplan: Gemeinsamer Kern „Spielverwaltung + Anmeldung"

_Erstellt am: 2026-12-16 · Letzte Aktualisierung: 2026-12-17 (AP-7.doc erledigt, Plan abgeschlossen)_

> **Status des Plans: abgeschlossen** (2026-12-17) – alle 52 APs ☑, alle Einträge
> der Sammelliste (Abschnitt 11) mit Endstatus. Entscheidungen E1–E6 am 2026-12-16
> vom Betreiber getroffen (Abschnitt 4.0). Offen sind nur Merge von `sv-phase-7`,
> Push und das Gesamt-ZIP (folgen durch den Orchestrator).

## 0. Anweisungen für den ausführenden Agenten

Du arbeitest nach diesem Plan. Er ist die einzige Wahrheitsquelle – du hast
keinen Zugriff auf das Gespräch, in dem er entstand. Halte dich an diese Regeln:

**Rollen und Modelle:**
A. Wird die Abarbeitung von einem Orchestrator koordiniert (Opus), gilt:
   Der Orchestrator delegiert APs an Subagenten und implementiert NIEMALS
   selbst. Er gibt jedem Subagenten dessen AP-Text plus die Abschnitte
   0–5 dieses Plans als Kontext (Abschnitt 4 enthält die technische
   Spezifikation, auf die die APs verweisen), prüft jede Rückmeldung gegen
   die Akzeptanzkriterien des APs, bevor er abhängige APs freigibt, und
   pflegt die Statustabelle. Subagenten werden **AP für AP** beauftragt
   (nach jedem AP anhalten und berichten lassen), nie eine ganze Phase am
   Stück.
B. Jedes AP nennt sein Ausführungsmodell (**Modell:** sonnet | opus).
   Subagenten mit genau diesem Modell starten.
C. Unabhängige APs derselben Phase (keine gemeinsamen Abhängigkeiten,
   disjunkte Dateien) dürfen parallel in getrennten Git-Worktrees laufen.
   APs, die dieselben Dateien ändern, nie parallel ausführen. Alle APs, die
   `js/game-session.js` ändern, sind sequenziell.
D. **Fortschrittsmeldung (Vorgabe des Betreibers):** Bei jedem Start eines
   APs meldet der Orchestrator im Chat in genau dieser Form:
   ```
   Phase <N> – AP-<N.x> (<Kurztitel>) läuft / <k> APs offen
   Noch zu machen:
   - Phase <N+1> – <Titel>
   - Phase <N+2> – <Titel>
   ```

**Arbeitsweise:**
1. Bearbeite genau EIN Arbeitspaket (AP) pro Auftrag.
2. Prüfe vor Beginn die Abhängigkeiten deines APs in der Statustabelle
   (Abschnitt 8). Sind sie nicht ☑, brich ab und melde das.
3. Setze deinen AP-Status auf ◐ (in Arbeit), bevor du beginnst.
4. Bleibe strikt im Scope des APs. Fällt dir Verbesserungspotenzial außerhalb
   auf, notiere es in der Übergabenotiz – setze es nicht um.
5. Beachte die Nicht-Ziele (Abschnitt 2) und Constraints (Abschnitt 3).
6. Zeilennummern in diesem Plan sind Näherungen vom 2026-12-16. Suche immer
   per Grep nach dem genannten Funktions-, Objekt- oder Variablennamen.
7. **Verhaltensgleichheit ist das oberste Ziel jeder Migration.** Ein
   Migrations-AP ersetzt duplizierten Code durch den Kern, ändert aber
   kein für Lehrkraft oder Schüler sichtbares Verhalten, kein
   localStorage-Schlüsselformat, keinen API-Aufruf und kein Feld im
   Spielstand – außer das AP sagt ausdrücklich etwas anderes (einzige
   geplante Ausnahme: AP-3.7 und AP-5.4, Entscheidung E2). Jede Seite,
   die ein Migrations-AP anfasst und `js/session-guard.js` einbindet,
   bindet danach stattdessen `js/game-session.js` ein (nie beide).

**Tests (Pflicht, ein AP ohne bestandene Tests ist nicht fertig):**
8. Nach Abschluss: alle Akzeptanzkriterien einzeln nachweisen + die im AP
   definierten Tests durchführen. Immer zusätzlich: `node --check` für jede
   geänderte `.js`-Datei; bei geänderten HTML-Dateien jeden `<script>`-Block
   ohne `src` extrahieren und mit `new Function(src)` in Node parsen
   (Wegwerf-Skript im Temp-Ordner, nicht im Repo); `php -l api.php`, falls
   `api.php` doch geändert wurde (sollte in keinem AP nötig sein).
9. Sieht das AP TDD vor: Tests zuerst schreiben, Fehlschlag bestätigen,
   rote Tests committen, dann implementieren bis grün. **Tests niemals
   abändern, damit sie bestehen.** Hältst du einen Test für inhaltlich
   falsch, dokumentiere das in der Übergabenotiz und stoppe.
10. Die Kern-Tests laufen mit `node tests/run-tests.js` (ab AP-1.1). Sie
    müssen nach JEDEM AP ab Phase 1 vollständig grün sein.
11. Browser-Klickpfade laufen auf dem lokalen Testserver (Abschnitt 3) mit
    **mindestens zwei Browser-Kontexten** (z. B. normales Fenster =
    Lehrkraft, privates Fenster = Schülergerät), damit getrennte
    localStorage-Bereiche entstehen. Die Browser-Konsole muss frei von
    Fehlern bleiben.
12. Ergebnis ins Testprotokoll (Abschnitt 9) eintragen.
13. Erst dann Status auf ☑. Bei Fehlschlag: Status ✗ (blockiert), Ursache in
    die Übergabenotiz, nicht mit abhängigen APs weitermachen.
14. Nach dem letzten Implementierungs-AP einer Phase zusätzlich:
    Integrationstest der Phase + Regressionscheck aller vorherigen Phasen
    (deren „lauffähiger Endzustand" muss weiterhin funktionieren; bei den
    Migrationsphasen heißt das: die Standard-Testmatrix aus Abschnitt 4.7
    für jedes bereits migrierte Spiel im Kurzdurchlauf T1, T3, T5).
    Eintrag ins Testprotokoll.
15. Danach folgt das Review-AP (`AP-<N>.rev`): frischer Agent, der KEINES
    der APs dieser Phase implementiert hat, ausschließlich lesend. Kritische
    Befunde führen zu Korrektur-APs (Regel 21).

**Übergabe:**
16. Fülle die Übergabenotiz deines APs aus: was geändert wurde, getroffene
    Entscheidungen, was für Folge-APs relevant ist.
17. Hat dein AP Dateien angelegt, verschoben oder wesentlich geändert:
    aktualisiere deren Einträge in der Datei-Map (Pfad in Abschnitt 10).
    Die Projektdokumentation unter `docs/` und `CLAUDE.md` werden im
    `AP-<N>.doc` nachgezogen.
18. Aktualisiere „Letzte Aktualisierung" im Dateikopf.
18a. **Fortschritts-Dashboard nachziehen (Vorgabe des Betreibers):** Nach
    JEDER Statusänderung in Abschnitt 8 (◐ beim Start, ☑/✗ am Ende, neue
    Korrektur-APs) das Claude-Artefakt „Fortschritt Spielverwaltung-Kern"
    aktualisieren (Slug `d981b17d-c738-457d-aba1-cb778315c072`,
    https://claude.ai/artifact/TroUkuXGPbH1CKRstDEi7j):
    1. `powershell -ExecutionPolicy Bypass -File tools/plan-status.ps1 -Out <Temp>\plan-status.json`
    2. Datei mit dem Artefakt-Werkzeug `upload_asset` (Name `plan-status.json`) hochladen → neue `/_blob/<id>`-URL.
    3. Dokument `datasets/aps` per `db_write` `update` (mit `ifVersion` aus `db_get`) ändern: `source.url` = neue URL, `updated.at` = aktuelle Zeit (ISO, UTC mit `Z`), `updated.by` = AP-ID.
    4. Die vorherige JSON-Datei mit `delete_asset` entfernen, wenn kein Dokument sie mehr nennt.
    Die Seite selbst (`files/index.html`) wird dabei NICHT verändert. Hat ein
    Subagent keine Artefakt-Werkzeuge, übernimmt das der Orchestrator.
19. Git: Commit-Messages auf Deutsch mit AP-ID, z. B.
    `AP-1.3: Storage-Fabrik gsCreateStorage`. Jede Message endet mit der
    Zeile `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
    Branch-Modell siehe Abschnitt 3 („Git-Strategie"). Nach jedem AP den
    Phasen-Branch pushen. **Nie direkt auf `main` committen und kein ZIP
    auf Phasen-Branches erzeugen** – Merge nach `main` und ZIP erst im
    Abschluss der Phase (nach `AP-<N>.doc`, durch den Orchestrator).
20. Commit nur der Dateien, die dein AP geändert hat. Kein `git stash`,
    kein `reset`, kein Branch-Wechsel außer dem in Abschnitt 3 beschriebenen.

**Umplanung:**
21. Trägt der Plan nicht (Review-Befunde, blockierte APs, falsche
    Annahmen), werden Korrektur-APs ergänzt (`AP-<N>.fix1`, …) und in
    Statustabelle und Testprotokoll aufgenommen. Bestehende APs und
    Übergabenotizen werden nie gelöscht, nur ergänzt.

## 1. Projektziel

Alle Multi-Device-Spiele (Risiko-Quiz, QuizPfad, Leiterspiel, Labyrinth,
Schiffeversenken, Just One, Insider, Hochstapler) nutzen für Spielverwaltung
und Anmeldung **ein gemeinsames Modul `js/game-session.js`** – analog zur
zentralen Fragendatenbank: eine Storage-Fabrik (Code, save/load, CAS-`mutate`,
Registry, SSE/Polling, localStorage-Fallback), ein Spielwähler-Baustein
(Spielliste, Neues Spiel, Beitreten, Löschen, Code-Badge), ein Team-Beitritts-
Baustein (exklusive Teamwahl, Kick, Kick-Erkennung, Reconnect, Session-Guard – bisher
`js/session-guard.js`, zieht in den Kern um) und ein Roster-Baustein (offenes Spieler-Roster).
Die heute 12 Kopien der Storage-Objekte schrumpfen auf je eine kurze
Konfiguration pro Spiel; Spielstände, API-Endpunkte und das sichtbare
Verhalten bleiben unverändert.

## 2. Nicht-Ziele

- **Keine Änderung am Datenformat der Spielstände** (`data/games/<spiel>/<CODE>.json`,
  `schiffeversenken/data/games/…`, `index.json`-Registries). Keine Migration,
  keine Feldumbenennung.
- **Keine Änderung an `api.php`** und an keinem `…-game`/`…-games`/`…-sse`-Endpunkt.
  Der Server ist heute schon generisch (`$gameDirs`, `gameEndpoint()`,
  `sseStream()`, `$gameFilters`, `$gameProtectedFields`) – der Umbau betrifft
  nur die Clients.
- **Keine Änderung der localStorage-Schlüssel** (`rq_…`, `qp_gs_`, `ls_gs_`,
  `lab_`, `bs_gs_`, `jo_gs_`, `in_gs_`, `hs_gs_`, `qp_myteam_`, `lab_myteam_`,
  `bs_myteam_`, `jo_playerId_`, `in_playerId_`, `hs_playerId_`, `spiele_theme`,
  `spiele_lp_mode`) – laufende Spiele und gespeicherte Teamwahlen müssen den
  Umbau überleben. Neu hinzu kommen nur `ls_myteam_<CODE>` (AP-3.7) und
  `rq_myteam_<CODE>` (AP-5.4).
- **Codenames** (action-basiert, eigenes `apiGet`/`apiPost`, PIN statt Code)
  wird nicht migriert.
- **Escape Room, Memory, Stadt Land Fluss, Lernkarten, Labyrinth-Solo,
  Leiterspiel-Solo** (kein Multi-Device-Sync) werden nicht angefasst.
- **Keine Spiellogik-Änderungen** außer dem exklusiven Team-Beitritt für
  Leiterspiel und Risiko-Quiz (E2) (Rundenablauf, Wertung, Fragenauswahl,
  `usedQuestionIds`-Logik, Rich-Content, MC-Auswertung).
- **Kein neues Spielwähler-Design.** `css/spielwaehler.css` und das kanonische
  Markup (CLAUDE.md → „Einheitlicher Spielwähler-Look") bleiben, wie sie sind.
- **Keine neuen Abhängigkeiten**, kein Build-System, keine ES-Module
  (`<script src>` mit globalen Funktionen, wie `js/session-guard.js`).
- **Das Vorhaben `PLAN-datenbank.md`** (Inhalte in MySQL) wurde am 2026-12-18
  verworfen und die Plandatei gelöscht (kein AP begonnen; letzter Stand in der
  Git-Historie). Es gibt keine Datenbank – alle Inhalte bleiben JSON-Dateien.
- Bekannte Fehler außerhalb von Spielverwaltung/Anmeldung werden in den
  Phasen 1–6 nicht behoben, sondern in der Übergabenotiz vermerkt UND in die
  Sammelliste (Abschnitt 11) eingetragen. Behoben werden sie in Phase 7
  (Wunsch des Betreibers, 2026-12-16).

## 3. Kontext & Constraints

- **Projekt:** Interaktive Unterrichtsspiele, reines HTML/CSS/JS ohne Build und
  ohne Framework, ein zentrales `api.php` (~770 Zeilen). Verbindliche
  Kurzreferenz: `CLAUDE.md`; ausführliche Doku: `docs/` (Einstieg
  `docs/README.md`; Sync/Storage: `docs/architektur.md` §5–7,
  `docs/api-referenz.md`; Entwicklung: `docs/entwicklung.md`).
- **Umgebung live:** Shared Hosting All-Inkl, Apache + PHP 8.x, kein SSH.
  Spiele müssen zusätzlich per `file://` (ohne Server, localStorage-Fallback)
  laufen.
- **Testumgebung:** lokaler All-Inkl-Nachbau unter `C:\allinkl-testserver`
  (Start `start-server.cmd`, Stopp `stop-server.cmd`). Webroot
  `C:\allinkl-testserver\www\htdocs\w0000001` enthält fremde Projekte – nur
  den Unterordner `spiele-test\` benutzen. URL:
  `http://localhost:8080/spiele-test/`. Das Repo wird mit
  `tools/sync-testserver.ps1` dorthin gespiegelt (Skript entsteht in AP-1.1,
  falls es noch nicht existiert). Offline-Test: Seite direkt per `file:///…`
  aus dem Repo öffnen.
- **Node.js** (für `node --check` und `node tests/run-tests.js`) ist auf dem
  Entwicklungsrechner vorhanden; die Tests nutzen nur Node-Bordmittel
  (`assert`, `vm`), keine npm-Pakete.
- **Bestehende Konventionen (verbindlich):** UI und Kommentare deutsch; knappe
  Kommentare; bestehenden Stil je Datei übernehmen; **öffentliche Funktions-
  und Objektnamen nicht umbenennen** (hängen an inline `onclick` und an
  anderen Dateien: `createNewGame`, `joinAsStudent`, `_gsEnter`, `_gsDelete`,
  `kickTeam`, `showCodeBanner`, `StorageManager`, `QpStorage`, `LsStorage`,
  `BsStorage`, `GameSync`, `BoardSync`, `JoStorage`, `InStorage`, `HsStorage`);
  IIFE-Scope-Regel (CLAUDE.md → „Kritisches Muster: IIFE-Scope"): alles, was
  aus `onclick` erreichbar sein muss, ist eine top-level Function Declaration
  oder ein expliziter `window.`-Export; Admin-Token `X-Admin-Key: LP-Spiele-2026`
  bei DELETE unverändert.
- **Einbindung gemeinsamer Skripte:** per
  `<script src="../js/game-session.js"></script>` VOR dem spielspezifischen
  Skript. `js/game-session.js` enthält ab AP-1.5 auch den Session-Guard
  (E4); eine Seite bindet **entweder** `session-guard.js` (noch nicht
  migriert) **oder** `game-session.js` ein, nie beide. Bis zur Löschung in
  AP-6.2 darf die Guard-Logik in keiner der beiden Dateien geändert werden
  (sonst laufen die Kopien auseinander).
- **Hinweis Auto-Commit:** In der Arbeitsumgebung des Betreibers committet und
  pusht ein Stop-Hook nach jedem Agenten-Turn automatisch („Auto: Spiele
  aktualisiert") – auf dem gerade ausgecheckten Branch. Deshalb vor jedem AP
  prüfen, dass der Phasen-Branch ausgecheckt ist, und am Ende des APs selbst
  einen sauberen AP-Commit machen.
- **Git-Strategie:** Pro Phase ein Branch `sv-phase-<N>` von `main`. Merge
  nach `main` erst nach Integrationstest UND Review UND Doku der Phase (jede
  Phase hinterlässt ein lauffähiges Spieleset, deshalb sind Zwischen-Merges
  gewollt: der Betreiber kann nach jeder Phase live gehen). Nach dem Merge
  erzeugt der Orchestrator das ZIP mit
  `powershell -ExecutionPolicy Bypass -File "<Repo>/create-zip.ps1"` und
  nennt es im Chat.
- **Remote-Repository:** https://github.com/Cyric25/Learning_Games (bereits verbunden).

## 4. Architekturentscheidungen und technische Spezifikation

### 4.0 Entscheidungen des Betreibers (vor Start bestätigen)

| Nr | Frage | Vorschlag (Default) | Status |
|---|---|---|---|
| E1 | Plan-Dateiname: `PLAN-spielverwaltung.md` (Konvention neben `PLAN-datenbank.md`) statt `PLAN.md`? | ja | **bestätigt:** `PLAN-spielverwaltung.md` |
| E2 | Risiko-Quiz und Leiterspiel haben heute **keinen exklusiven Team-Beitritt** (mehrere Geräte können dasselbe Team wählen, keine gespeicherte Teamwahl, kein Kick). Bei der Migration so lassen (`exclusive:false`) oder vereinheitlichen (exklusiv + Kick + Reconnect wie QuizPfad)? | So lassen; Vereinheitlichung als optionale APs AP-3.7 / AP-5.4 (nur nach ausdrücklichem Ja) | **entschieden: vereinheitlichen** – AP-3.7 und AP-5.4 sind Pflicht-APs; Risiko-Quiz und Leiterspiel bekommen exklusiven Beitritt, Kick und Reconnect (neue Schlüssel `ls_myteam_<CODE>`, `rq_myteam_<CODE>`) |
| E3 | Kern-Tests als Node-Skripte im Repo unter `tests/` (vom ZIP ausgeschlossen) | ja | **bestätigt** |
| E4 | `js/session-guard.js` bleibt eigene Datei (bereits in 10 Seiten eingebunden); `game-session.js` nutzt es, wenn geladen | ja | **entschieden: geht in `js/game-session.js` auf** – AP-1.5 übernimmt den Guard-Code unverändert (gleiche globale Namen `sgCreateGuard`, `sgMarkReset`, `SG_WAIT_TEXT`, `SG_RESET_TEXT`); jedes Migrations-AP ersetzt auf seinen Seiten `<script src="../js/session-guard.js">` durch `game-session.js`; AP-6.2 löscht `js/session-guard.js` |
| E5 | Reihenfolge: Pilot Schiffeversenken → QuizPfad/Labyrinth/Leiterspiel → Just One/Insider/Hochstapler → Risiko-Quiz zuletzt (Master) | ja | **bestätigt** |
| E6 | `_templates/spielverwaltung/XxxStorage.js` und `game-manager.js` werden am Ende durch eine Konfigurations-Vorlage für `game-session.js` ersetzt (alte Vorlagen gelöscht) | ja | **bestätigt** |

### 4.1 Bestandsaufnahme (Stand 2026-12-16)

| Spiel | Objekt | API-Prefix | LS-Spielstand | Kopien (Datei:Zeile ca.) | Besonderheiten |
|---|---|---|---|---|---|
| Risiko-Quiz | `StorageManager` | `''` | `rq_gamestate_<CODE>` (via `_LS_GS` + `_gsKey()`) | `risiko-quiz/js/shared.js:7` (1 Kopie, ~240 Z.) | verwaltet zusätzlich die Fragen-DB (`loadQuestions`/`saveQuestions`), Methodennamen `loadGameStateByCode`/`saveGameStateByCode`/`subscribeGameState`/`setGameCode`; `mutate(fn)`; strippt `categories` beim Speichern; kein exklusiver Beitritt |
| QuizPfad | `QpStorage` | `qp-` | `qp_gs_` | `quizpfad/js/quizpfad.js:11`, `quizpfad/view.html:221`, `quizpfad/board.html:272` | `_ser/_deser` (`usedQuestionIds` als Set); `save(gs, {withTakenTeams})`; `mutate(code, fn)`; exklusiver Beitritt `qp_myteam_` |
| Leiterspiel | `LsStorage` | `ls-` | `ls_gs_` | `Leiterspiel-quiz/js/leiterspiel.js:16`, `Leiterspiel-quiz/view.html:380` | `_ser/_deser` + Emoji-Klemmung; **kein `mutate`**, kein exklusiver Beitritt, Teamwahl nur im Speicher (`myTeamIdx`) |
| Labyrinth | `GameSync` / `BoardSync` | `labyrinth-` | `lab_` | `Labyrint-Quiz/js/labyrinth.js:11`, `Labyrint-Quiz/js/play.js:16`, `Labyrint-Quiz/board.html:~202` (`BoardSync`) | Signaturen **code-first**: `save(code, state)`, `mutate(code, fn)`; `hasServer()` nur per Protokoll; `_url()` berechnet API-Pfad aus `location.pathname`; Subscription am Objekt (`unsubscribe()`), SSE-Retry nach 2 s; `_san` (color/emoji/symbolIcon); exklusiver Beitritt `lab_myteam_` |
| Schiffeversenken | `BsStorage` | `bs-` | `bs_gs_` | `schiffeversenken/js/shared.js:16` (1 Kopie, von index/view/board genutzt) | `_ser/_deser`; Poll **500 ms** (schnelle Client-Sync); Spielstände unter `schiffeversenken/data/games/`; exklusiver Beitritt `bs_myteam_` |
| Just One | `JoStorage` | `jo-` | `jo_gs_` | `just-one/js/shared.js:4` | **viewer-gefiltert** (`setViewerId` → `&playerId=`); `_sanitizeState` (Namen klemmen, `clues: [] → {}`); `mutate(fn)` mit Abbruch per `return false`; offenes Roster `jo_playerId_` |
| Insider | `InStorage` | `in-` | `in_gs_` | `insider/js/shared.js:6` (Duplikat von `JoStorage`) | wie Just One; Server schützt `secretWord`/`insiderId` |
| Hochstapler | `HsStorage` | `hs-` | `hs_gs_` | `hochstapler/js/shared.js:6` (Duplikat von `JoStorage`) | wie Just One; Server schützt `secretWord`/`impostorIds` |

Weitere Duplikate: Spielwähler-Funktionen (`showGameSelector`, `createNewGame`,
`_gsEnter`, `_gsDelete`, `joinAsStudent`, `showCodeBanner`) in jedem
Lehrkraft-Skript (`quizpfad/js/quizpfad.js`, `Leiterspiel-quiz/js/leiterspiel.js`,
`Labyrint-Quiz/js/labyrinth.js`, `schiffeversenken/index.html`,
`just-one/js/game.js`, `insider/js/game.js`, `hochstapler/js/game.js`,
`risiko-quiz/js/admin.js`); Team-Beitritt/Kick (`selectTeam`, `showTeamSelect`,
`handleKicked`, `kickTeam`) in QuizPfad, Labyrinth, Schiffeversenken.

Bereits zentral: `css/spielwaehler.css`, `js/session-guard.js`
(`sgCreateGuard`, `sgMarkReset`), `js/mc-utils.js`, `js/rich-content.js`,
`js/lp-gate.js`.

### 4.1a Entscheidungen

| Entscheidung | Begründung | Verworfene Alternative |
|---|---|---|
| Eine Datei `js/game-session.js` mit vier Fabriken (`gsCreateStorage`, `gsCreateSelector`, `gsCreateTeamSeat`, `gsCreateRoster`), globale Funktionen mit Präfix `gs` | passt zum Muster von `mc-utils.js` (`mc…`); ein `<script src>` pro Seite | mehrere Dateien: mehr Einbindungsfehler; ES-Module: brechen `file://` |
| Session-Guard (`sgCreateGuard`, `sgMarkReset`) zieht in `js/game-session.js` um, mit unveränderten globalen Namen (E4) | eine Datei für alles rund um Anmeldung; gleiche Namen → Aufrufstellen in den Spielen bleiben unverändert | eigene Datei behalten (Betreiber hat sich dagegen entschieden) |
| **Fabrik + dünner Kompatibilitäts-Wrapper pro Spiel**: jedes Spiel behält sein Objekt (`QpStorage`, `GameSync`, …) mit den heutigen Methodennamen und Signaturen; intern ruft es den Kern | hunderte Aufrufstellen bleiben unverändert → kleine, prüfbare Diffs; Risiko-Quiz kann seine Fragen-Methoden behalten | alle Aufrufstellen auf neue API umschreiben: großes Regressionsrisiko ohne Nutzen |
| Spielspezifisches bleibt als **Hook** im Spiel (`serialize`, `deserialize`, `sanitize`) | `usedQuestionIds`-Set, XSS-Klemmung, `clues`-Fix, `categories`-Strip sind fachlich je Spiel verschieden | generische Klemmung im Kern: würde Felder anderer Spiele kaputtklemmen |
| Kern schreibt **dieselben** API-URLs und localStorage-Schlüssel wie heute (konfiguriert, nicht abgeleitet) | Nicht-Ziel „keine Formatänderung"; laufende Spiele überleben das Update | einheitliche neue Schlüssel: würde gespeicherte Spiele/Teamwahlen verwaisen lassen |
| Server unverändert | `api.php` ist bereits generisch über `$gameDirs` | – |
| Kern-Tests in Node mit Attrappen für `fetch`, `localStorage`, `EventSource`, `location` | Storage-Verhalten (409-Retry, takenTeams-Strip, Fallbacks) ist im Browser schwer reproduzierbar, in Node deterministisch | nur manuelle Browser-Tests: Regressionen bei 8 Spielen fallen zu spät auf |
| Migration Spiel für Spiel, jede Phase einzeln nach `main` mergebar | jederzeit lauffähiger Stand, Live-Gang nach jeder Phase möglich | Big Bang: ein Fehler legt alle Spiele lahm |

### 4.2 `gsCreateStorage(cfg)` – Storage-Fabrik

```js
const core = gsCreateStorage({
  apiPrefix:   'qp-',              // Pflicht; '' = Risiko-Quiz
  lsKey:       code => 'qp_gs_' + code,   // Pflicht; exakt heutiger Schlüssel
  lsScanPrefix:'qp_gs_',           // für Registry-Fallback (Präfix aller Spielstände)
  apiBase:     '../api.php',       // String oder Funktion () => String (Labyrinth: aus location.pathname)
  serverCheck: 'head',             // 'head' = HEAD ?f=<prefix>game&code=PING (2 s Timeout) | 'protocol' = nur file:-Prüfung
  serialize:   gs => gs,           // vor JSON.stringify (z. B. Set → Array, categories entfernen)
  deserialize: d => d,             // nach JSON.parse (z. B. Array → Set)
  sanitize:    d => d,             // XSS-/Strukturklemmung, nach deserialize, bei JEDEM eingehenden Stand
  viewerFilter:false,              // true → setViewerId() hängt &playerId=… an GET/SSE/mutate
  stripTakenTeams: true,           // Plain-Save sendet takenTeams NICHT (Server merged)
  pollMs:      1000,               // Polling-Intervall nach SSE-Fehler (Schiffeversenken: 500)
  sseRetryMs:  10000,              // nach SSE-Fehler: so lange pollen, dann SSE erneut (Labyrinth heute 2000)
  defaultTitle:'QuizPfad'          // Titel im localStorage-Registry-Fallback
});
```

Methoden (alle `code`-Parameter werden zu Großbuchstaben normalisiert; fehlt
`code`, gilt der mit `setCode` gesetzte):

| Methode | Verhalten (muss exakt dem heutigen entsprechen) |
|---|---|
| `setCode(c)` / `getCode()` | aktiver Code (Großbuchstaben) oder `null` |
| `setViewerId(id)` | nur bei `viewerFilter:true` wirksam |
| `generateCode()` | 4 Zeichen aus `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` |
| `checkServer()` → `Promise<bool>` | Ergebnis gecacht; `file:` → immer `false` |
| `save(gs, {code, withTakenTeams})` → `Promise<{ok,rev}|null>` | schreibt `serialize(gs)` VOLL in localStorage; bei Server POST `?f=<prefix>game&code=…` ohne `takenTeams` (außer `withTakenTeams:true` oder `stripTakenTeams:false`); Code vor dem ersten `await` binden; Netzfehler schlucken |
| `load(code)` → `Promise<state|null>` | Server-GET (mit `&playerId` bei Filter); nur Stände mit `meta` gelten; sonst localStorage; immer `sanitize(deserialize(d))` |
| `mutate(fn, {code, tries=6})` → `Promise<state|null>` | lädt, `draft = deepCopy`; `fn(draft) === false` → `null`; offline → localStorage + `draft`; online POST mit `_baseRev = state._rev||0`, **mit** `takenTeams`; 409 → Body als neuen Stand (sanitized) und neu versuchen; OK → `draft._rev = rev`, localStorage schreiben, Ergebnis sanitized zurück; sonst `null` |
| `loadGamesRegistry()` → `Promise<{CODE:{title,status,updatedAt}}>` | Server `?f=<prefix>games`; Fallback: localStorage-Scan über `lsScanPrefix` (`title = meta.title || defaultTitle`, `status = phase || 'setup'`, `updatedAt = meta.createdAt || ''`) |
| `deleteGame(code)` | localStorage-Eintrag löschen; Server DELETE mit Header `X-Admin-Key: LP-Spiele-2026` |
| `subscribe(code, cb)` → `{unsubscribe()}` | Server: SSE `?f=<prefix>sse&code=…`; Event `reconnect` → 500 ms später neu; Fehler → Polling `pollMs`, nach `sseRetryMs` SSE erneut; ohne Server: localStorage-Poll 500 ms; **`cb` nur bei geändertem JSON-Inhalt** (String-Vergleich der Rohdaten); jeder Stand durch `deserialize` + `sanitize`; nach `unsubscribe()` kein einziger weiterer `cb`-Aufruf |

### 4.3 `gsCreateSelector(cfg)` – Spielwähler (Lehrkraft-Startscreen)

Arbeitet auf dem kanonischen Markup (`#game-selector.gs-screen`,
`#gs-game-list`, `#gs-code-input`, `#gs-join-error`) und erzeugt die
Kartenliste exakt im heutigen HTML (`gs-game-card`, `gs-game-code`,
`gs-game-info`, `gs-game-title`, `gs-game-meta`, `gs-btn-delete`).

```js
const selector = gsCreateSelector({
  storage: core,                       // aus gsCreateStorage
  viewUrl: code => 'view.html?code=' + code,   // Ziel für joinAsStudent
  pageUrl: code => 'index.html' + (code ? '?code=' + code : ''),
  statusLabels: { playing:'🟢 Läuft', finished:'🏁 Beendet' },  // Rest: '⚙ Setup'
  createSkeleton: code => ({ meta:{gameCode:code,title:'QuizPfad',createdAt:new Date().toISOString()}, phase:'setup', ... }),
  onEnter: async (code, gs) => { ... },  // spielspezifisch: Screen wählen, rendern, abonnieren
  onCreated: async (code, gs) => { ... },// spielspezifisch: Setup-Screen zeigen
  showScreen: id => showScreen(id),
  confirmDelete: code => confirm('Spiel ' + code + ' wirklich löschen?')
});
// liefert: selector.show(), selector.create(), selector.enter(code),
//          selector.remove(code), selector.joinAsStudent(), selector.showCodeBanner(),
//          selector.resetToSelector()
```

Die öffentlichen Namen bleiben im Spiel als **Function Declarations**, die nur
delegieren (Hoisting-Regel aus CLAUDE.md):
`async function createNewGame(){ return selector.create(); }`,
`function joinAsStudent(){ selector.joinAsStudent(); }`, `async function _gsEnter(c){…}`,
`window._gsEnter = _gsEnter; window._gsDelete = _gsDelete;`.
Ablauf-Hinweis (`xh ym übrig`, 24 h ab `updatedAt||createdAt`), Datumsformat
`de-AT`, `escapeHtml` für Titel, Sortierung nach `updatedAt||createdAt`
absteigend – wie in CLAUDE.md → „Spielwähler — JS-Logik". Das Lehrermodus-Gate
(`body.teacher`, `.gs-teacher-action`) bleibt im Markup/CSS der Spiele.

### 4.4 `gsCreateTeamSeat(cfg)` – Team-Beitritt (Schülergerät + Lehrkraft-Kick)

```js
const seat = gsCreateTeamSeat({
  storage: core,
  exclusive: true,                         // false = Risiko/Leiterspiel heute (E2)
  savedKey: code => 'qp_myteam_' + code,   // null = Teamwahl nicht speichern
  teamIds: gs => (gs.teams||[]).map(t => t.id),
  guard: { isStarted: gs => gs.phase !== 'setup', loginUrl: 'index.html',   // → sgCreateGuard (im Kern)
           exempt: () => isBoardView, onKick: () => {…}, showMessage: msg => {…} }
});
seat.claim(code, teamId)    // exklusiv: mutate → takenTeams += id (abbrechen, wenn belegt); speichert savedKey
seat.release(code, teamId)  // Lehrkraft-Kick: mutate → takenTeams -= id
seat.saved(code)            // gespeicherte Team-ID (Zahl) oder null
seat.check(gs)              // 'kicked' | 'waiting' | 'started' | 'lost-seat'
                            //   ZUERST guard.check (sgCreateGuard aus game-session.js),
                            //   dann: exklusiv + Array.isArray(gs.takenTeams) + eigenes Team fehlt → 'lost-seat'
seat.forget(code)           // savedKey löschen, eigenes Team vergessen
```

`'lost-seat'` ersetzt die heutige Kick-Erkennung (`handleKicked`): das Spiel
löscht seine UI-Zustände und zeigt wieder die Teamwahl. Die Reihenfolge
„Guard zuerst, dann takenTeams-Prüfung" ist verbindlich (CLAUDE.md →
„Beitritt erst nach Spielstart + Reset"). Rendering der Teamliste bleibt im
Spiel (Optik ist je Spiel verschieden).

### 4.5 `gsCreateRoster(cfg)` – offenes Spieler-Roster (Just One, Insider, Hochstapler)

```js
const roster = gsCreateRoster({
  storage: core,                              // viewerFilter:true
  idKey: code => 'jo_playerId_' + code,       // exakt heutiger Schlüssel
});
roster.playerId(code)        // vorhandene oder neue Id (heutiges Format beibehalten: per Grep `getOrCreatePlayerId` ermitteln)
roster.join(code, name)      // mutate → players[] += {id,name,…} (Felder wie heute), setViewerId
roster.kick(code, playerId)  // mutate → aus players[] UND turnOrder[] entfernen
roster.isKicked(gs, id)      // Array.isArray(gs.players) && !players.some(p=>p.id===id)
```

### 4.6 Spielspezifische Wrapper (Muster)

```js
// quizpfad/js/quizpfad.js – ersetzt das ~100-zeilige Objekt
const _qpCore = gsCreateStorage({ apiPrefix:'qp-', lsKey:c=>'qp_gs_'+c, lsScanPrefix:'qp_gs_',
  serialize:_qpSer, deserialize:_qpDeser, defaultTitle:'QuizPfad' });
const QpStorage = {
  setCode: c => _qpCore.setCode(c), getCode: () => _qpCore.getCode(),
  generateCode: () => _qpCore.generateCode(), checkServer: () => _qpCore.checkServer(),
  save: (gs, opts) => _qpCore.save(gs, opts),
  mutate: (code, fn, tries) => _qpCore.mutate(fn, { code, tries }),
  load: c => _qpCore.load(c), loadGamesRegistry: () => _qpCore.loadGamesRegistry(),
  deleteGame: c => _qpCore.deleteGame(c), subscribe: (c, cb) => _qpCore.subscribe(c, cb)
};
```
Labyrinth (`GameSync`) zusätzlich: `save(code, state)` → `core.save(state,{code})`,
`hasServer()` → `serverCheck:'protocol'`, Objekt-`unsubscribe()` merkt sich das
letzte Handle. Risiko (`StorageManager`): nur die Spielstand-Methoden delegieren;
Fragen-Methoden bleiben unverändert.

### 4.7 Standard-Testmatrix je Spiel (Browser, Testserver + `file://`)

Für jedes migrierte Spiel gilt, angepasst an dessen Rollen (Lehrkraft-Gerät L,
Schülergerät S1/S2 in getrennten Browser-Kontexten, Tafel B falls vorhanden):

| Nr | Prüfung | Erwartung |
|---|---|---|
| T1 Beitritt | L erstellt Spiel → Code erscheint im Spielwähler-Liste + Code-Badge; S1 gibt Code im Spielwähler ein | S1 landet in `view.html?code=…`; vor Spielstart nur „⏳ Warte auf den Spielstart…" (Team-Spiele) bzw. Lobby (Roster-Spiele) |
| T2 Teamwahl | L startet; S1 wählt Team A; S2 öffnet Teamwahl | exklusiv: Team A bei S2 als „belegt" deaktiviert, L zeigt grünen Punkt bei A; nicht exklusiv (E2): wie heute |
| T3 Kick | L klickt ✕ bei Team A (bzw. Spieler bei Roster) | S1 kehrt nach kurzer Meldung zur Teamwahl/Code-Eingabe zurück, `…_myteam_<CODE>` bzw. Roster-Eintrag ist entfernt; Team A wieder frei |
| T4 Reset | L setzt das Spiel zurück (Reset-Funktion des Spiels) | alle S-Geräte, die das Spiel laufend sahen, landen auf der Code-Eingabe; `takenTeams` ist auf dem Server leer (`?f=<prefix>game&code=…` im Browser prüfen); Tafel wartet nur |
| T5 Reconnect | S1 lädt die Seite neu (F5) nach dem Start | exklusiv: S1 ist ohne erneute Wahl wieder in Team A; Roster: gleiche playerId |
| T6 Offline | Spiel per `file:///…/index.html` öffnen, Spiel erstellen, Spielwähler neu laden | Spiel erscheint in der Liste (localStorage-Registry-Fallback); keine Konsolenfehler |
| T7 Bestand | Ein vor der Migration angelegtes Spiel (Datei unter `data/games/<spiel>/` bzw. localStorage) nach der Migration öffnen | lädt unverändert, Teamwahl/Reconnect funktionieren |
| T8 Löschen | L löscht ein Spiel im Spielwähler | Eintrag verschwindet, Datei auf dem Server gelöscht |

## 5. Risiken & Rollback

| Risiko | Wahrscheinlichkeit | Auswirkung | Gegenmaßnahme / Rollback |
|---|---|---|---|
| Plain-Save strippt `takenTeams`, Reset (`sgMarkReset`) leert sie aber lokal → Server behält alte Belegung | mittel | hoch (Teams nach Reset „belegt") | Reset-Pfade müssen `save(gs,{withTakenTeams:true})` nutzen (QuizPfad tut das heute); Test T4 prüft den Serverstand; im jeweiligen Migrations-AP alle `sgMarkReset`-Aufrufe per Grep prüfen |
| `usedQuestionIds` als `Set` geht beim Serialisieren verloren (JSON → `{}`) | mittel | mittel (Fragen wiederholen sich) | `serialize`/`deserialize`-Hook je Spiel aus dem heutigen `_ser`/`_deser` übernehmen; Kern-Test mit Set-Feld |
| Viewer-gefilterter State: `&playerId` fehlt an einer Stelle (GET, SSE oder mutate) → Rater:in sieht Geheimwort | niedrig | hoch | Kern-Test: bei `viewerFilter:true` tragen GET-, SSE- und POST-URL `playerId`; T1–T3 für Just One mit Tafel (`'*'`) |
| Leere PHP-Objekte kommen als `[]` zurück (`clues`) | mittel | mittel | `sanitize`-Hook aus `_sanitizeState` unverändert übernehmen |
| Doppelte Callbacks/Flackern durch anderes Dedup-Verhalten | mittel | mittel | Kern-Test „cb nur bei Änderung"; Browser-Check Timer/Eingabefelder |
| Signatur-Abweichungen (`mutate(fn)` vs. `mutate(code, fn)`, `save(code,state)`) | hoch | hoch | Kompatibilitäts-Wrapper je Spiel; Aufrufstellen nicht anfassen; Grep auf alle Aufrufe im AP |
| Schiffeversenken-Latenz steigt (Poll 500 ms, fire-and-forget save) | niedrig | mittel | `pollMs:500`; `save` bleibt nicht-blockierend nutzbar |
| Seite lädt `game-session.js` nicht (falscher Pfad) → alle Funktionen fehlen | mittel | hoch | Klickpfad T1 in jedem AP; Konsole prüfen |
| Seite bindet nach der Migration noch `session-guard.js` ein oder gar keinen Guard (E4) → doppelte Definition bzw. fehlende Reset-Abmeldung | mittel | mittel | jedes Migrations-AP: Grep `session-guard.js` in den Seiten des Spiels, Ersatz durch `game-session.js`; T1/T4 prüfen Guard-Verhalten; AP-6.2 löscht die Datei erst bei 0 Treffern |
| Leiterspiel/Risiko-Quiz: neuer exklusiver Beitritt sperrt Schüler aus (z. B. Gerät gewechselt, Team bleibt belegt) (E2) | mittel | mittel | Kick-Button für die Lehrkraft; Reconnect über `…_myteam_`; im Unterricht kurz erklären; Test T3/T5 |
| Auto-Commit-Hook committet halbfertigen Stand | hoch | gering | Phasen-Branch statt `main`; Merge erst nach Review |
| Laufende Unterrichtsspiele während eines Deploys | niedrig | mittel | Nicht-Ziel „keine Formatänderung" + T7; Deploy außerhalb der Unterrichtszeit |

**Generelle Rollback-Strategie:** Jede Phase ist ein eigener Branch und ein
eigener Merge-Commit auf `main`. Rollback einer Phase = `git revert -m 1
<merge-commit>` und neues ZIP. Da weder Spielstandformat noch API geändert
werden, ist ein Rollback ohne Datenverlust möglich – laufende Spiele laufen
mit der alten Client-Version weiter.

## 6. Phasenübersicht

Jede Phase endet mit `AP-<N>.rev` (unabhängiges Review) und `AP-<N>.doc` (Dokumentation).

| Phase | Ziel | Lauffähiger Endzustand | APs |
|---|---|---|---|
| 1 | Fundament | `js/game-session.js` mit Storage-, Selector- und TeamSeat-Fabrik existiert und ist per Node-Tests abgesichert; kein Spiel nutzt es bisher – alle Spiele laufen unverändert | AP-1.1 … AP-1.5, AP-1.rev, AP-1.doc |
| 2 | Pilot Schiffeversenken | Schiffeversenken (index/view/board) läuft komplett über den Kern; Testmatrix T1–T8 grün | AP-2.1 … AP-2.3, AP-2.rev, AP-2.doc |
| 3 | Team-Spiele | QuizPfad, Labyrinth, Leiterspiel laufen über den Kern; Leiterspiel hat exklusiven Beitritt mit Kick und Reconnect | AP-3.1 … AP-3.7, AP-3.rev, AP-3.doc |
| 4 | Roster-Spiele | Just One, Insider, Hochstapler laufen über den Kern inkl. Roster-Baustein; Viewer-Filter unverändert wirksam | AP-4.1 … AP-4.4, AP-4.rev, AP-4.doc |
| 5 | Risiko-Quiz (Master) | Risiko-Quiz-Spielstände, Spielwähler und Schülerbeitritt (jetzt exklusiv, mit Kick) über den Kern; Fragen-DB-Methoden unverändert | AP-5.1 … AP-5.4, AP-5.rev, AP-5.doc |
| 6 | Abschluss | Vorlagen, CLAUDE.md und Doku beschreiben nur noch den Kern; keine Storage-Duplikate mehr | AP-6.1 … AP-6.2, AP-6.rev, AP-6.doc |
| 7 | Nachtrag: Altbestandsfehler | Alle Einträge der Sammelliste (Abschnitt 11) sind behoben, bewusst akzeptiert oder als nicht reproduzierbar belegt | AP-7.1 … AP-7.7, AP-7.rev, AP-7.fix1, AP-7.doc |

## 7. Arbeitspakete

### Phase 1: Fundament

### AP-1.1: Test- und Sync-Infrastruktur

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** keine

**Ziel & Kontext:**
Für die Kern-Tests (Node, ohne npm) und die Browser-Tests (lokaler Testserver)
wird die Infrastruktur angelegt. Noch kein Produktivcode.

**Betroffene Dateien:**
- `tests/run-tests.js` (neu) – Mini-Testläufer
- `tests/helpers/fake-env.js` (neu) – Attrappen
- `tools/sync-testserver.ps1` (neu, nur falls nicht vorhanden; der Ordner `tools/` existiert bereits mit `tools/plan-status.ps1`, dem Exporter für das Fortschritts-Dashboard – nicht verändern)
- `create-zip.ps1` (ändern: `tests\` und `tools\` ausschließen, falls nicht schon)

**Vorgehen:**
1. Branch `sv-phase-1` von `main` anlegen und auschecken.
2. `tests/helpers/fake-env.js`: exportiert `createEnv({protocol:'http:'|'file:'})`
   mit `localStorage` (Map-basiert, `getItem/setItem/removeItem/key/length`),
   `fetch`-Attrappe (registrierbare Antworten pro URL-Muster + Methode,
   protokolliert alle Aufrufe inkl. Body/Headers, kann Netzwerkfehler werfen),
   `EventSource`-Attrappe (Tests können `message`, `reconnect`, `error`
   auslösen; protokolliert URLs; `close()`), `location`, `AbortSignal.timeout`,
   steuerbare Timer (`setTimeout`/`setInterval`/`clearInterval` mit
   `advance(ms)`), `window`, minimales `document` (für Selector-Tests:
   `getElementById` auf Fake-Elemente mit `innerHTML`/`value`/`textContent`).
3. `createEnv().load(pfad)` lädt eine Browser-Skriptdatei per `vm.runInContext`
   in diesen Kontext, sodass globale Funktionen (`gsCreateStorage`, `sgCreateGuard`)
   als `env.ctx.<name>` erreichbar sind.
4. `tests/run-tests.js`: findet alle `tests/*.test.js`, führt exportierte
   async-Funktionen aus, gibt `✓/✗ <Name>` und eine Summe aus, Exit-Code 1 bei
   Fehlern. Nur `assert`, `vm`, `fs`, `path`.
5. Ein Beispieltest `tests/selftest.test.js` prüft die Attrappen selbst
   (localStorage-Roundtrip, fetch-Protokoll, Timer-advance).
6. `tools/sync-testserver.ps1` (falls nicht vorhanden): `robocopy` des Repos nach
   `C:\allinkl-testserver\www\htdocs\w0000001\spiele-test\` mit `/MIR`,
   ausgeschlossen `.git`, `.claude`, `backups`, `dist`, `tests`, `tools`, **`data`**
   (Testdaten im Ziel bleiben erhalten; Ordner `data` im Ziel wird nur angelegt,
   falls er fehlt). Ausgabe der robocopy-Zusammenfassung.
7. `create-zip.ps1`: prüfen, ob `tests\` und `tools\` ausgeschlossen sind; sonst
   in die vorhandene Ausschlussliste (dort steht z. B. `'\.claude\'`) ergänzen.

**Akzeptanzkriterien:**
- [x] `node tests/run-tests.js` läuft, zeigt den Selbsttest grün, Exit-Code 0.
- [x] Ein absichtlich falscher Test (lokal, nicht committen) führt zu Exit-Code 1.
- [x] `tools/sync-testserver.ps1` spiegelt das Repo; `http://localhost:8080/spiele-test/spiele.html` lädt (HTTP 200).
- [x] `create-zip.ps1` schließt `tests\` und `tools\` aus (Zeilen im Diff sichtbar).
- [x] Datei-Map aktualisiert (neue Dateien eingetragen).

**Tests:**
- `node --check` für alle neuen `.js`-Dateien; `node tests/run-tests.js`.
- Sync-Skript einmal ausführen, Seite im Browser öffnen.

**Übergabenotiz:**
- Neu: `tests/run-tests.js` (Aufruf `node tests/run-tests.js [Filter]`; Testdateien `tests/*.test.js` exportieren ein Objekt `{ 'Name': async fn }`, Fehler per `assert`), `tests/helpers/fake-env.js`, `tests/selftest.test.js` (5 Tests), `tools/sync-testserver.ps1`. `create-zip.ps1`: `\tests\` und `\tools\` in `$excludePaths` ergänzt (`.ps1` war schon über die Endungsliste ausgeschlossen, `.js` in `tests/` nicht). Datei-Map: Abschnitt „Werkzeuge & Tests (Spielverwaltung-Kern)" ergänzt.
- API der Attrappen (für AP-1.2): `const env = createEnv({protocol:'http:'|'file:', pathname, search})`; `env.load('js/game-session.js')` (Pfad relativ zum Repo) → globale Funktionen unter `env.ctx.<name>`; `env.fetch.on(method|'*', urlTeilstring|RegExp, antwort|fn(call))` mit `antwort = {status, body, headers}` oder `{throw:true}` (unregistrierte URL → Fehler „kein Handler", entspricht Netzwerkfehler); `env.fetch.calls` / `callsTo(method, muster)` liefern `{url, method, body, headers}`; `env.eventSources` / `lastEventSource()` mit `emitMessage(obj)`, `emitReconnect()`, `emitError()`; `env.timers.advance(ms)` bzw. `await env.advance(ms)` (spult virtuelle Zeit und arbeitet Promises ab), `await env.flush()`; `env.el(id)` liefert Fake-Elemente (lazy, `innerHTML/value/textContent/classList`); `env.localStorage`; `env.run(code)`.
- Wichtig: `Date.now()` ist NICHT virtualisiert (echte Zeit); Tests, die Zeitstempel/24-h-Ablauf prüfen, müssen die Daten selbst setzen. Timer (`setTimeout/setInterval`) laufen ausschließlich über `advance`, nie von selbst. `AbortSignal.timeout()` ist eine Attrappe ohne Abbruchverhalten; `fetch` antwortet ohne Verzögerung. `HEAD`-Anfragen für `checkServer()` brauchen einen registrierten Handler (`env.fetch.on('HEAD', 'f=bs-game', {status:200})`), sonst gilt der Server als nicht erreichbar.
- `tools/sync-testserver.ps1` verweigert Ziele, die nicht auf `\spiele-test` enden (robocopy `/MIR`-Schutz); `data\` wird weder kopiert noch im Ziel gelöscht. Testserver nach dem Sync unter `http://localhost:8080/spiele-test/…` erreichbar; nach jeder Codeänderung vor Browser-Tests erneut synchronisieren.
- Exit-Code des Sync-Skripts ist 0 auch bei robocopy-Code 1 (Dateien kopiert); nur robocopy ≥ 8 liefert einen Fehlercode.

---

### AP-1.2: Kern-Tests für die Storage-Fabrik (TDD, rot)

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-1.1

**Ziel & Kontext:**
Die Spezifikation aus Abschnitt 4.2 wird als ausführbare Tests festgeschrieben,
BEVOR `js/game-session.js` existiert. Vorbild für das erwartete Verhalten sind
die heutigen Objekte `QpStorage` (`quizpfad/js/quizpfad.js:11`),
`JoStorage` (`just-one/js/shared.js:4`) und `GameSync`
(`Labyrint-Quiz/js/labyrinth.js:11`) – vor dem Schreiben lesen.

**Betroffene Dateien:**
- `tests/game-session.storage.test.js` (neu)

**Vorgehen:**
Tests laden `js/game-session.js`
über `createEnv().load()`. Mindestens diese Fälle (je ein Test):
1. `generateCode()` liefert 4 Zeichen nur aus `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
2. `setCode('a3k7')` → `getCode() === 'A3K7'`.
3. `checkServer()` bei `file:` → `false`, ohne fetch; bei `http:` mit
   `serverCheck:'head'` → genau ein HEAD auf `<apiBase>?f=<prefix>game&code=PING`,
   Ergebnis gecacht (zweiter Aufruf ohne fetch); `serverCheck:'protocol'` → kein fetch.
4. `save()` schreibt `serialize(gs)` vollständig (inkl. `takenTeams`) unter `lsKey(code)`
   und POSTet ohne `takenTeams`; mit `{withTakenTeams:true}` bzw.
   `stripTakenTeams:false` mit `takenTeams`.
5. `save()` bindet den Code vor dem ersten `await` (Code-Wechsel während
   `checkServer` ändert das Ziel nicht).
6. `load()`: Serverantwort mit `meta` → `sanitize(deserialize(d))`; Antwort ohne
   `meta` oder Netzfehler → localStorage; nichts vorhanden → `null`.
7. `serialize`/`deserialize` mit Set-Feld `usedQuestionIds`: Roundtrip Set → Array → Set.
8. `mutate()`: sendet `_baseRev` = `_rev` des geladenen Stands und `takenTeams`;
   409 mit neuem Stand → `fn` wird auf dem neuen Stand erneut ausgeführt;
   Erfolg → Rückgabe trägt `_rev` aus der Antwort, localStorage aktualisiert;
   `fn` gibt `false` → `null`, kein POST; nach `tries` Konflikten → `null`;
   offline → localStorage geschrieben, Draft zurück.
9. `viewerFilter:true` + `setViewerId('p1')`: GET-, SSE- und mutate-URL enthalten
   `&playerId=p1`; bei `viewerFilter:false` nie.
10. `loadGamesRegistry()`: Server-Antwort durchgereicht; offline Scan über
    `lsScanPrefix` mit `title/status/updatedAt` wie in 4.2.
11. `deleteGame()`: localStorage-Eintrag weg; DELETE mit Header
    `X-Admin-Key: LP-Spiele-2026`.
12. `subscribe()`: SSE-URL korrekt; `message` mit gleichem Inhalt zweimal → `cb`
    nur einmal; `error` → Polling im Intervall `pollMs`; nach `sseRetryMs`
    neuer SSE-Versuch; `reconnect` → nach 500 ms neue EventSource; offline →
    localStorage-Poll; nach `unsubscribe()` keine weiteren `cb`-Aufrufe und
    keine laufenden Intervalle.
13. `apiBase` als Funktion wird bei jedem Aufruf ausgewertet.
Tests laufen lassen, Fehlschlag bestätigen (Datei fehlt), rote Tests committen.

**Akzeptanzkriterien:**
- [x] Alle 13 Fälle als eigene Tests vorhanden, Namen deutsch und sprechend.
- [x] `node tests/run-tests.js` schlägt fehl, weil `js/game-session.js` fehlt (dokumentiert).
- [x] Commit `AP-1.2: Kern-Tests Storage-Fabrik (rot)`.

**Tests:**
- `node --check tests/game-session.storage.test.js`; Testlauf (rot erwartet).

**Übergabenotiz:**
- Neu: `tests/game-session.storage.test.js` (Commit e146f1a) mit 14 Tests: die 13 AP-Fälle in Reihenfolge + Test 14 „Pflichtfelder" (aus AP-1.3 Vorgehen 2: `apiPrefix` kein String bzw. `lsKey` keine Funktion → `throw` mit Text `gsCreateStorage`). `tests/helpers/fake-env.js` NICHT geändert (Attrappen reichten).
- **Für AP-1.3 (Implementierung):** `gsCreateStorage` muss eine top-level **Function Declaration** sein (Test liest `env.ctx.gsCreateStorage`; `const` wäre im vm-Kontext nicht sichtbar). Hooks werden über ihren **Rückgabewert** benutzt (Test-Hooks liefern neue Objekte). Grundkonfiguration der Tests: `apiPrefix:'qp-'`, `lsKey:c=>'qp_gs_'+c`, `lsScanPrefix:'qp_gs_'`, `defaultTitle:'QuizPfad'`; Viewer-Test mit `'jo-'`; ein Fall mit `apiPrefix:''`.
- **Erwartete Attrappen-Aufrufe / URLs (exakt, `strictEqual`):** HEAD `<apiBase>?f=<prefix>game&code=PING`; GET/POST/DELETE `<apiBase>?f=<prefix>game&code=<CODE>` (+ `&playerId=<encodeURIComponent(id)>` nur bei GET-load, mutate-POST, SSE und Poll-GET mit `viewerFilter:true`); Registry `<apiBase>?f=<prefix>games`; SSE `<apiBase>?f=<prefix>sse&code=<CODE>`. POSTs mit Header `Content-Type: application/json`, DELETE mit `X-Admin-Key: LP-Spiele-2026`. Standard-`apiBase` = `'../api.php'`; als Funktion bei JEDER Anfrage neu ausgewertet (auch beim SSE-Neuaufbau).
- **Konfigurationswerte/Standards:** `serverCheck` Standard `'head'`; `stripTakenTeams` Standard `true`; `pollMs` Standard 1000; `sseRetryMs` Standard 10000; localStorage-Poll offline fest 500 ms (unabhängig von `pollMs`); reconnect → neue EventSource nach genau 500 ms; `mutate`-`tries` Standard 6, auch wenn `{tries: undefined}` übergeben wird (Wrapper aus 4.6).
- **Auslegungsentscheidungen (Lücken in 4.2, nach Vorbildern entschieden):**
  1. `checkServer`: jede HTTP-Antwort auf HEAD (auch 404) = erreichbar (alle Vorbilder); positives Ergebnis dauerhaft gecacht; negatives Ergebnis wird beim unmittelbar folgenden Aufruf nicht neu geprüft (Jo: dauerhaft, Qp: 15 s – das Wiederholen nach Zeitablauf ist NICHT getestet, AP-1.3 darf Qps 15-s-Regel übernehmen). `serverCheck:'protocol'` → nie fetch. `file:` → immer `false` ohne fetch.
  2. `save` liefert bei Erfolg den geparsten Server-Body (`{ok,rev}`, wie `GameSync`), sonst `null` (ohne Code, offline, HTTP-Fehler, Netzfehler); ohne Code kein localStorage-Schreiben. Option `{code}` hat Vorrang vor `setCode`. Plain-`save` hängt **kein** `&playerId` an (wie `JoStorage.save`).
  3. `load`: Reihenfolge `sanitize(deserialize(d))` auch für localStorage-Stände; kaputtes JSON → `null`; HTTP-Fehler/Antwort ohne `meta`/Netzfehler → localStorage.
  4. `mutate`: Draft = `deserialize(JSON.parse(JSON.stringify(serialize(state))))` (Set bleibt Set, wie Qp); POST-Body = `serialize(draft)` + `_baseRev`; nach 409 wird der **Body** (nicht ein erneutes GET) als neuer Stand genommen; 409 ohne `meta`, anderer HTTP-Fehler, Netzfehler → sofort `null` (genau ein POST); localStorage nach Erfolg = `serialize(draft)` mit `_rev`, **ohne** `_baseRev`; Rückgabe `sanitize(draft)`; kein Stand → `null`, `fn` nicht aufgerufen.
  5. `loadGamesRegistry`: Server-Antwort unverändert; HTTP-Fehler oder Netzfehler → Scan; Scan überspringt Einträge ohne `meta`, kaputtes JSON und fremde Präfixe; CODE = Schlüssel ohne `lsScanPrefix`.
  6. `deleteGame`: Code normalisiert; Netzfehler geschluckt; offline nur localStorage.
  7. `subscribe`: Dedup per String-Vergleich der Rohdaten **gemeinsam** für SSE und Polling (Poll-Antwort gleich letzter SSE-Nachricht → kein `cb`, Vorbild Qp); Nachrichten ohne `meta` lösen kein `cb` aus; nach SSE-Fehler sofort ein Poll-GET, dann alle `pollMs` (Vorbild Qp/Jo; Labyrinth pollt erst nach dem Intervall); SSE-Retry `sseRetryMs` ab Fehlerzeitpunkt, danach kein Polling mehr (Vorbild Labyrinth); erstes localStorage-Poll-Ergebnis nach 500 ms. **Strenger als Vorbild Qp:** eine Poll-Antwort, die erst nach `unsubscribe()` eintrifft, darf kein `cb` mehr auslösen; `unsubscribe()` vor Ende von `checkServer` bzw. während der 500-ms-Reconnect-Wartezeit → keine neue EventSource; nach `unsubscribe()` + Zeitablauf `timers.pending() === 0`.
- **Validierung des Vertrags:** Die Tests wurden gegen eine Wegwerf-Referenzimplementierung im Temp-Ordner (nicht im Repo) geprüft: 19/19 grün; sieben gezielte Abweichungen (kein Dedup, kein takenTeams-Strip, cb nach unsubscribe, 409 per GET neu laden, `tries:undefined`, mutate ohne playerId, kein sofortiger Poll) wurden je von mindestens einem Test erkannt. Der Vertrag ist also erfüllbar und trennscharf.
- Offene Punkte: keine Blocker. Außerhalb des Scopes beobachtet (nicht umgesetzt): `QpStorage.subscribe` kann nach `unsubscribe()` noch ein `cb` aus einem laufenden Poll-Request auslösen; `JoStorage.subscribe` dedupliziert gar nicht – beides wird durch den Kern ab der jeweiligen Migration behoben (gewollte Verbesserung im Sinne von 4.2).

---

### AP-1.3: Storage-Fabrik `gsCreateStorage` implementieren

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-1.2

**Ziel & Kontext:**
`js/game-session.js` mit `gsCreateStorage(cfg)` exakt nach Abschnitt 4.2,
bis alle Tests aus AP-1.2 grün sind. Stil: klassisches Skript mit globalen
Funktionen (wie `js/session-guard.js`), Kopfkommentar mit Kurzanleitung,
deutsche Kommentare.

**Betroffene Dateien:**
- `js/game-session.js` (neu)

**Vorgehen:**
1. Kopfkommentar: Zweck, Einbindung (`<script src="../js/game-session.js">`
   vor dem Spielskript; ersetzt ab AP-1.5 auch `js/session-guard.js`),
   Kurzbeispiel aus 4.6.
2. `gsCreateStorage(cfg)` mit Pflichtfeld-Prüfung (`apiPrefix` als String,
   `lsKey` als Funktion; sonst `throw new Error('gsCreateStorage: …')`).
3. Methoden nach Tabelle 4.2. Gemeinsame Logik aus `JoStorage.mutate` und
   `QpStorage.save` übernehmen, keine neue Semantik erfinden.
4. Tests NICHT ändern. Bis grün iterieren.

**Akzeptanzkriterien:**
- [x] `node tests/run-tests.js` vollständig grün (19/19).
- [x] `node --check js/game-session.js` ok.
- [x] Keine Seite im Repo bindet `game-session.js` bisher ein (Grep).
- [x] Datei-Map: Eintrag `js/game-session.js` mit Funktion `gsCreateStorage`.

**Tests:**
- Kern-Tests; Smoke: `spiele.html` und ein Spiel auf dem Testserver öffnen (unverändert lauffähig).

**Übergabenotiz:**
- Neu: `js/game-session.js` (Commit 6a29b7d), ~270 Zeilen. Einzige top-level Deklaration: `function gsCreateStorage(cfg)` (Function Declaration, im vm-Kontext und im Browser global). Tests unverändert, 19/19 grün beim ersten Lauf.
- **Öffentliche API** (Rückgabeobjekt): `setCode`, `getCode`, `setViewerId`, `generateCode`, `checkServer`, `save(gs,{code,withTakenTeams})`, `load(code)`, `mutate(fn,{code,tries})`, `loadGamesRegistry()`, `deleteGame(code)`, `subscribe(code,cb)` → `{unsubscribe()}` – Verhalten exakt nach 4.2 und den Auslegungen der Übergabenotiz AP-1.2.
- **Interne Hilfen** (Closure in `gsCreateStorage`, nicht global): `base()` (apiBase je Aufruf), `url(f, code)` (`<base>?f=<prefix><f>&code=<code>`), `vp()` (`&playerId=…` nur bei `viewerFilter` + gesetzter Id), `norm()` (Großbuchstaben/null), `isFile()`, `inState(d)` = `sanitize(deserialize(d))`, `lsWrite(code, gs)`, `postJson(url, payload)`; in `subscribe`: `emit` (gemeinsamer Dedup per Rohstring für SSE, Polling und localStorage-Poll), `startSSE`, `startPoll`, `startLocalPoll`, Timer `pollTimer`/`retryTimer`/`reconnectTimer`.
- **Entscheidungen:** `checkServer` übernimmt die 15-s-Regel von `QpStorage` für negative Ergebnisse (Date.now) und teilt sich bei gleichzeitigen Aufrufen ein laufendes HEAD-Promise (verhindert Doppel-HEADs; im Vorbild nicht vorhanden, verhaltensneutral). `AbortSignal.timeout(2000)` nur, wenn vorhanden. Konstante Werte: localStorage-Poll 500 ms (Vorbild Qp hatte 300 ms – laut 4.2/Tests 500), Reconnect 500 ms, Admin-Key `LP-Spiele-2026`. Ohne `lsScanPrefix` liefert der Registry-Fallback `{}`. `mutate` gibt offline den (unsanitierten) Draft zurück wie `JoStorage`/`QpStorage`; online `sanitize(draft)`. `save` liefert bei OK-Antwort mit nicht-parsbarem Body `null`.
- **Für AP-1.4/AP-1.5 (gleiche Datei):** neue Fabriken als weitere top-level Function Declarations unterhalb von `gsCreateStorage` anhängen; den Kopfkommentar (Abschnitt „Folgt in späteren APs") nachziehen. `gsCreateSelector` nutzt nur die öffentliche API (`loadGamesRegistry`, `save`, `load`, `deleteGame`, `setCode`, `getCode`, `generateCode`). AP-1.5: Guard-Code aus `js/session-guard.js` unverändert übernehmen (`var SG_WAIT_TEXT`/`SG_RESET_TEXT` dürfen top-level `var` sein); `seat.claim/release` über `storage.mutate(fn,{code})` – `return false` im `fn` bricht ohne POST ab.
- Offene Punkte: keine. Smoke auf dem Testserver ok (siehe Testprotokoll).

---

### AP-1.4: Spielwähler-Baustein `gsCreateSelector`

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-1.3

**Ziel & Kontext:**
Spielwähler-Logik (heute in jedem Lehrkraft-Skript dupliziert, Vorbild:
`showGameSelector`, `createNewGame`, `_gsEnter`, `_gsDelete`, `joinAsStudent`,
`showCodeBanner`, `resetToSelector` in `quizpfad/js/quizpfad.js` und
`just-one/js/game.js`) als `gsCreateSelector(cfg)` nach Abschnitt 4.3.
TDD: Tests zuerst.

**Betroffene Dateien:**
- `tests/game-session.selector.test.js` (neu)
- `js/game-session.js` (ändern)

**Vorgehen:**
1. Tests (rot, committen): Kartenliste-HTML enthält Code, escapten Titel,
   Statuslabel aus `statusLabels` bzw. `⚙ Setup`, Ablaufhinweis (`h … m übrig`)
   nur bei Restzeit > 0, Sortierung neuestes zuerst, Leertext
   `Noch keine Spiele vorhanden.`; `joinAsStudent()` mit `'ab1'` → Fehlertext
   `Bitte 4-stelligen Code eingeben.`; mit `'ab12'` → Navigation zu
   `viewUrl('AB12')`; `create()` speichert `createSkeleton(code)` und ruft
   `onCreated`; `enter(code)` lädt, bei fehlendem Spiel `alert` +
   Spielwähler, sonst `onEnter(code, gs)`; `remove(code)` fragt
   `confirmDelete`, löscht, rendert neu; `showCodeBanner()` erzeugt
   `#code-banner` einmalig und aktualisiert danach nur `.code-val`.
2. Implementieren bis grün. Markup der Karten exakt wie in CLAUDE.md →
   „Spielwähler — JS-Logik" (Klassen und `onclick="window._gsEnter('CODE')"`).

**Akzeptanzkriterien:**
- [x] Alle Kern-Tests grün (alte + neue): 48/48.
- [x] Kein Spiel geändert.
- [x] Datei-Map ergänzt (`gsCreateSelector`).

**Tests:**
- `node tests/run-tests.js`; `node --check js/game-session.js`.

**Übergabenotiz:**
- Rote Tests: Commit 632ea1a (29 neue Tests ✗, 19 alte ✓). Implementierung: Commit 38684e7, Tests danach unverändert, 48/48 grün.
- Neu in `js/game-session.js`: top-level `function gsCreateSelector(cfg)` (unterhalb von `gsCreateStorage`, diese unverändert); Kopfkommentar um Abschnitt „Spielwähler" ergänzt. Neue Testdatei `tests/game-session.selector.test.js` (29 Tests).
- **API:** `show()` (Screen `game-selector`, „Lade Spiele…", Karten, Leertext), `create()` → Code (generateCode, setCode, `createSkeleton(code)` speichern, `history.replaceState(pageUrl(code))`, dann `onCreated(code, gs)`), `enter(code)` (setCode, load; fehlt → `alert('Spiel nicht gefunden.')` + `show()`; sonst replaceState + `onEnter(code, gs)`), `remove(code)` (`confirmDelete` → `deleteGame` → `show()`), `joinAsStudent()` (Fehlertext `Bitte 4-stelligen Code eingeben.`, sonst `location.href = viewUrl(CODE)`), `showCodeBanner()` (einmalig, danach nur `.code-val`), `resetToSelector()` (`onReset`, setCode(null), replaceState(pageUrl(null)), Banner entfernen, `show()`).
- **Konfiguration:** Pflicht nur `storage` (sonst Error `gsCreateSelector: storage …`). Optional: `viewUrl` (Default `view.html?code=`), `pageUrl` (Default `index.html[?code=]`), `statusLabels` (Default playing/finished; Rest `⚙ Setup`), `createSkeleton`, `onCreated`, `onEnter`, `showScreen` (Default: globales `showScreen`, falls vorhanden), `confirmDelete` (Default `confirm('Spiel CODE wirklich löschen?')`), `onReset`, `defaultTitle` (Default `Spiel`), `dateOptions` (Default Tag/Monat/Jahr 2-stellig + Uhrzeit, `de-AT`; Just One nutzt heute ohne Jahr → dort `dateOptions` setzen), `bannerLinks` (Default ein Link `Link ↗` auf `viewUrl`; QuizPfad/Just One: `[{label:'Ansicht ↗',url:…},{label:'Tafel ↗',url:…}]`).
- **Entscheidungen:** Der Baustein ruft `showCodeBanner()` NICHT selbst nach `create()`/`enter()` – das Spiel ruft es in `onCreated`/`onEnter` auf (wie heute; Just One nutzt stattdessen sein eigenes Inline-Banner und braucht ihn gar nicht). `window._gsEnter`/`_gsDelete` exportiert der Baustein nicht – das Spiel behält Function Declarations + `window.`-Export (Hoisting-Regel). Die Spielwähler-Vorbilder haben `onEnter`-Zweige (Spielstand wiederherstellen, `showScreen`, SSE) – gehören vollständig in das Spiel-`onEnter`. Der Zustand „gs.phase finished → showGameSelector" aus `_gsEnter` von QuizPfad gehört ebenfalls in `onEnter` (`selector.show()`). Code und Banner-Links werden nicht zusätzlich geklemmt (Codes stammen aus generateCode/Registry), Codes in Karten werden HTML-escaped (für gültige Codes identisches Markup).
- **Attrappe (`tests/helpers/fake-env.js`) minimal erweitert:** Elemente haben `parentNode`; `appendChild` setzt es; `body.appendChild` registriert Elemente mit `id` für `getElementById`; `remove()` löst `parentNode` und meldet die id ab; `querySelector('.klasse')` findet Klassen im `innerHTML` (nur Lesen/Schreiben von `textContent`). Bestehende Tests unverändert grün.
- Hinweis AP-1.5/Migration: `showCodeBanner` erkennt ein vorhandenes Banner über `parentNode` + `.code-val`; Spiele mit eigenem Banner-Markup (Labyrinth/Schiffeversenken) brauchen ggf. eine spätere Erweiterung (nicht Teil dieses APs). Browser-Check des Bausteins folgt mit AP-2.2 (Pilot), da noch keine Seite ihn einbindet.
- Offene Punkte: keine. `.zip-baseline` und `create-zip.ps1` erscheinen im `git diff main` (aus AP-1.1, nicht aus diesem AP).

---

### AP-1.5: Session-Guard in den Kern + Team-Beitritts-Baustein `gsCreateTeamSeat`

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-1.4

**Ziel & Kontext:**
Exklusiver Team-Beitritt, Kick und Kick-Erkennung (heute dupliziert in
`quizpfad/view.html`, `Labyrint-Quiz/js/play.js`, `schiffeversenken/view.html`,
Kick-Seite in den Lehrkraft-Skripten; Muster in CLAUDE.md → „Exklusiver
Team-Beitritt") als `gsCreateTeamSeat(cfg)` nach Abschnitt 4.4, angebunden an
`sgCreateGuard`, das in diesem AP aus `js/session-guard.js` in den Kern
übernommen wird (Entscheidung E4). TDD.

**Betroffene Dateien:**
- `tests/game-session.guard.test.js` (neu)
- `tests/game-session.teamseat.test.js` (neu)
- `js/game-session.js` (ändern)
- `js/session-guard.js` (nur lesen – bleibt bis AP-6.2 unverändert liegen)

**Vorgehen:**
0. Session-Guard übernehmen (Entscheidung E4): Inhalt von
   `js/session-guard.js` (`SG_WAIT_TEXT`, `SG_RESET_TEXT`, `sgMarkReset`,
   `sgCreateGuard` inkl. Kopfkommentar als Abschnitt) **unverändert** in
   `js/game-session.js` übernehmen, gleiche globale Namen (`var`/Function
   Declarations wie im Original). Vorher `tests/game-session.guard.test.js`
   schreiben (rot, committen): `sgMarkReset` erhöht `resetCount` und leert
   `takenTeams`; Guard: vor Start `'waiting'`; nach Start `'started'`;
   zurück im Setup nach gesehenem Start → `'kicked'`, `storageKeys` gelöscht,
   `onKick` und `showMessage(SG_RESET_TEXT)` aufgerufen, Navigation zu
   `loginUrl` nach `delayMs`; geänderter `resetCount` → `'kicked'`;
   `exempt` → nie `'kicked'`; nach `'kicked'` bleibt jedes weitere
   `check` `'kicked'`. Die Tests müssen sowohl gegen `js/session-guard.js`
   als auch gegen `js/game-session.js` grün sein (beide Dateien laden,
   Ergebnis vergleichen) – das sichert die Gleichheit der Kopien bis AP-6.2.
1. Tests (rot, committen): `claim` per `mutate` fügt Id zu `takenTeams` hinzu und
   speichert `savedKey`; Team bereits belegt → Rückgabe `false`, kein Speichern;
   zwei gleichzeitige `claim` auf dasselbe Team (409-Simulation) → genau einer
   gewinnt; `release` entfernt Id; `check`: vor Start `'waiting'`, nach Start
   `'started'`, eigenes Team aus `takenTeams` entfernt → `'lost-seat'` und
   `savedKey` gelöscht, `takenTeams` fehlt im Stand (Altstand) → kein
   `'lost-seat'`; Reset (`resetCount` erhöht) → `'kicked'` (über
   `sgCreateGuard`); Guard-Prüfung läuft vor der takenTeams-Prüfung;
   `exclusive:false` → `claim` speichert nur lokal, kein `mutate`,
   nie `'lost-seat'`; `savedKey:null` → nichts in localStorage.
2. Implementieren bis grün. Ohne `guard`-Option verhält sich `check` wie
   „immer gestartet, nie gekickt" (für Roster-Seiten ohne Guard).

**Akzeptanzkriterien:**
- [x] Alle Kern-Tests grün (86/86), Guard-Tests gegen beide Dateien grün.
- [x] `js/session-guard.js` unverändert (`git diff` leer); kein Spiel geändert.
- [x] Datei-Map ergänzt (`gsCreateTeamSeat`, Guard-Abschnitt in `js/game-session.js`).

**Tests:**
- `node tests/run-tests.js`; `node --check js/game-session.js`.
- Phasen-Integrationstest: alle Kern-Tests + Smoke aller 8 Spiele (Spielwähler öffnet, Spiel erstellen) auf dem Testserver – unverändert.

**Übergabenotiz:**
- Rote Tests: Commit 6f5e22d (37 neue Tests ✗, 49 ✓ – darunter der Doppeleinbindungs-Test, der schon mit `session-guard.js` allein besteht). Implementierung: Commit f139bc3, Tests danach unverändert, 86/86 grün. Neu: `tests/game-session.guard.test.js` (11 Tests, jeder läuft gegen `js/session-guard.js` UND `js/game-session.js` und vergleicht die Ergebnisse; zusätzlich Quelltext-Gleichheit per `toString()` von `sgCreateGuard`/`sgMarkReset` und Gleichheit von `SG_WAIT_TEXT`/`SG_RESET_TEXT`), `tests/game-session.teamseat.test.js` (27 Tests). `tests/helpers/fake-env.js` NICHT geändert.
- **Guard im Kern:** Inhalt von `js/session-guard.js` (inkl. Kopfkommentar) byte-gleich als Abschnitt in `js/game-session.js` angehängt (`var SG_WAIT_TEXT`, `var SG_RESET_TEXT`, `function sgMarkReset`, `function sgCreateGuard`). **Doppeleinbindung:** die Datei enthält top-level nur `var` und Function Declarations (kein `const`/`let`/`class`) → beide Dateien gleichzeitig eingebunden ergeben keinen SyntaxError (Test „Doppeleinbindung … beide Reihenfolgen"). Trotzdem gilt Regel 7: nie beide einbinden. Bis AP-6.2 Guard-Code in keiner der beiden Dateien ändern – der Gleichheits-Test schlägt sonst fehl.
- **API `gsCreateTeamSeat(cfg)`** (Function Declaration am Dateiende): Pflicht `storage` (Objekt mit `mutate`, sonst Error `gsCreateTeamSeat: storage …`); optional `exclusive` (Standard `true`), `savedKey` (Funktion oder `null`), `teamIds` (Standard: `t.id` bzw. Array-Index), `guard` (`isStarted`, `loginUrl`, `onKick`, `showMessage`, `exempt`, `delayMs`, `storageKeys` – wird an `sgCreateGuard` durchgereicht; `savedKey(code)` löscht der Sitz beim Guard-Kick selbst mit). Methoden:
  - `join(code)` – neuer Beitritt: frischer Guard, eigenes Team vergessen (localStorage bleibt). Ersetzt `sessionGuard = createSessionGuard()` in `connectToGame`/`joinGame`.
  - `claim(code, id)` – exklusiv über `storage.mutate` (CAS, sendet `takenTeams`); Rückgabe **neuer Stand** bei Erfolg (savedKey geschrieben, `team()` gesetzt), **`false`** wenn belegt/unbekannte Id (auch nach 409), **`null`** bei Fehler (kein Stand, HTTP-/Netzfehler, zu viele Konflikte). Nicht exklusiv: kein Storage-Aufruf, nur lokal merken/speichern → `true`.
  - `release(code, id)` – Lehrkraft-Kick per `mutate` (`takenTeams -= id`) → Stand oder `null`. Ersetzt `kickTeam`-Kern.
  - `reconnect(code, gs)` – Auto-Reconnect: gespeicherte Id übernehmen, wenn Team existiert und (exklusiv) in `takenTeams` steht **oder `takenTeams` fehlt (Altstand)**; sonst savedKey löschen → `null`. (Vorbild QuizPfad; Labyrinth prüft heute `takenTeams` nicht – gleicher Effekt, da die Kick-Erkennung sofort greifen würde.)
  - `check(gs)` – zuerst Guard (`'kicked'`/`'waiting'` werden durchgereicht), dann exklusiv + `Array.isArray(gs.takenTeams)` + eigenes Team fehlt → `'lost-seat'` (savedKey gelöscht, `team()` = null); sonst `'started'`. Ohne `guard`: nie `'kicked'`/`'waiting'`.
  - `saved(code)` (Zahl|null), `team()`, `forget(code)`.
  - Codewechsel: `claim`/`reconnect` mit anderem Code als dem aktuellen rufen intern `join`; beim ersten Code wird der vorhandene Guard weiterbenutzt (damit `check` vor `reconnect` den gesehenen Start nicht verliert).
- **Für Migrations-APs (2.3, 3.2, 3.4, 3.7, 5.3, 5.4):** Storage braucht nur `mutate(fn,{code})` und den 409-Body-Retry aus `gsCreateStorage`; keine weiteren Storage-Optionen nötig. `stripTakenTeams` bleibt Standard `true` (Plain-Save sendet `takenTeams` nicht) → **Reset-Pfade müssen `save(gs,{withTakenTeams:true})` oder `mutate` nutzen** (Risiko-Tabelle Abschnitt 5). UI-Zustände bei `'lost-seat'` (Meldung „Verbindung getrennt", Frage-Modal schließen, `sub.unsubscribe()`) bleiben im Spiel; `guard.onKick` wie heute pro Spiel. Spiele mit Team-Index statt `t.id` (QuizPfad) brauchen keine `teamIds`-Option; Labyrinth/Schiffeversenken: `teamIds: gs => gs.teams.map(t => t.id)` oder Standard. Für E2 (Leiterspiel/Risiko): `savedKey: c => 'ls_myteam_'+c` bzw. `'rq_myteam_'+c`, `exclusive:true`.
- **Für AP-1.rev:** prüfen, ob `claim` bei `exclusive:false` wirklich nie `storage` anfasst (Test vorhanden); `reconnect`-Altstandsregel ist eine Auslegung (oben); `check(null)` ohne Guard liefert `'started'`.
- Smoke: Testserver war aus → nur Apache gestartet (PID 20824), `tools/sync-testserver.ps1`, curl 200 auf `spiele-test/spiele.html`, `spiele-test/Labyrint-Quiz/index.html`, `spiele-test/js/game-session.js`; Apache danach wieder per PowerShell gestoppt. Phasen-Integrationstest/Smoke aller 8 Spiele im Browser nicht durchgeführt (kein Spiel bindet den Kern ein, Spiele unverändert) – dem Orchestrator/AP-1.rev überlassen.
- Offene Punkte: keine Blocker.

---

### AP-1.rev: Unabhängiges Review Phase 1

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-1.1 … AP-1.5 (inkl. Phasen-Integrationstest)

**Ziel & Kontext:**
Unabhängige Qualitätsprüfung der Phase 1 durch einen Agenten, der an keiner
Implementierung beteiligt war. Nur lesend arbeiten – KEINE Datei verändern.

**Vorgehen:**
1. Für jedes Implementierungs-AP der Phase: Code gegen dessen Akzeptanzkriterien prüfen (Stichproben im Quelltext, nicht nur Übergabenotizen glauben).
2. `js/game-session.js` Methode für Methode gegen Abschnitt 4.2–4.4 und gegen die heutigen Objekte `QpStorage`, `JoStorage`, `GameSync` vergleichen: jede Verhaltensabweichung ist ein Befund.
3. Prüfen, ob die Tests die Spezifikation wirklich abdecken (fehlende Fälle = Befund).
4. Scope-Check gegen Abschnitt 2 (kein Spiel geändert, `api.php` unverändert).
5. Befunde mit Schweregrad (kritisch / mittel / gering), AP, Datei, Fundstelle in die Übergabenotiz.

**Akzeptanzkriterien:**
- [x] Jedes Implementierungs-AP geprüft.
- [x] Alle Befunde dokumentiert.
- [x] Keine Datei verändert.

**Tests:**
- entfällt (Review-AP).

**Übergabenotiz:**
- Review durch frischen Opus-Agenten (nur lesend, HEAD 8201550; `git status` danach leer). `node tests/run-tests.js` 86/86 grün. Eingetragen vom Orchestrator.
- Akzeptanzkriterien AP-1.1–1.5: erfüllt (AP-1.1: Kästchen im Plan nicht abgehakt – formal, nachgezogen in AP-1.fix1). Scope-Check: nur `js/game-session.js`, `tests/*`, `tools/sync-testserver.ps1`, `create-zip.ps1`, `.zip-baseline`, Plan geändert; kein Spiel, `api.php`, `js/session-guard.js` unverändert; keine Seite bindet den Kern ein. Doppeleinbindung beider Dateien ohne SyntaxError (nur `var`/Function Declarations).
- **Kritisch:** keine.
- **Mittel:**
  - M1 (AP-1.1, `tests/run-tests.js`): hängender Test (Promise löst nie auf) und Filter ohne Treffer enden mit Exit 0 → stilles Grün. → AP-1.fix1.
  - M2 (AP-1.3, `js/game-session.js` subscribe): SSE-Neuversuch nach `sseRetryMs` immer aktiv; QuizPfad, Roster-Spiele, Leiterspiel, Risiko wechseln heute dauerhaft ins Polling. → AP-1.fix1: `sseRetryMs: 0` = nie neu versuchen; Migrations-APs setzen den Wert passend zum heutigen Verhalten (Regel 7).
  - M3 (AP-1.3 vs. `risiko-quiz/js/shared.js`): `StorageManager` weicht ab (OK ohne `meta` → heute `null` ohne LS-Fallback; LS-Cache bei jedem GET; Offline-Registry aus `rq_games_registry`; 2 SSE-Retries mit Backoff, dann Polling; `categories` nur aus POST-Payload entfernt). → in AP-5.1 entscheiden (Optionen ergänzen oder Methoden im Wrapper belassen).
  - M4 (AP-1.4, Code-Badge): festes `id="code-banner"` + Inline-Stil überstimmt Spiel-CSS (Schiffeversenken `css/game.css`), QuizPfad/Labyrinth eigene Stile, Leiterspiel eigene id `ls-code-banner`. → AP-1.fix1: Optionen `bannerId`, `bannerStyle` (`null` = kein Inline-Stil), `renderBanner(code)`-Hook.
  - M5 (AP-1.4, Ablaufhinweis): Just One/Insider/Hochstapler zeigen heute keinen „Xh Ym übrig". → AP-1.fix1: Option `expiryHint` (Standard `true`).
  - M6 (AP-1.3, Dedup): Roster-Spiele/Labyrinth bekommen neu Dedup über alle Kanäle – vermutlich harmlos; in AP-3.3/AP-4.2 Polling-Fallback gezielt im Browser prüfen.
- **Gering:** G1 Labyrinth-Details (Reconnect 500 statt 200 ms, sofortiger Poll nach SSE-Fehler, Offline-Poll 500 statt 1000 ms, 409-Stand sanitized) → AP-3.3 dokumentieren, ggf. `reconnectMs`/`lsPollMs`; G2 `fn(draft) === false` bricht `mutate` ab (heutige Aufrufer liefern `undefined`) → Falle, in Migrations-APs beachten; G3 `claim` liefert bei belegtem Team `false` ohne Stand → Spiel muss selbst `load()` und Liste neu zeichnen (AP-2.3, AP-3.2); G4 `reconnect` akzeptiert Altstände ohne `takenTeams` (QuizPfad verwirft heute) → AP-3.2 vermerken; G5 `seat.check()` vor `seat.join()` löscht `savedKey` beim Kick nicht → immer zuerst `join` (Kopfkommentar, AP-1.fix1); G6 `quizpfad/view.html` nutzt `QpStorage._ser/_deser` von außen → im Wrapper behalten (AP-3.1); G7 Leiterspiel-/Risiko-Reset per Plain-`save` → mit exklusivem Beitritt `save(gs,{withTakenTeams:true})` oder `mutate` (AP-3.7, AP-5.4); G8 Testlücken (retryTimer nach `unsubscribe`, 15-s-Regel `checkServer`, `dateOptions`, `stopped`-Prüfung in `emit`) → AP-1.fix1; G9 `tools/sync-testserver.ps1` kopiert im Worktree die Datei `.git` → `/XF .git` (AP-1.fix1); G10 `.zip-baseline` im Phasen-Branch → vor dem Merge Stand von `main` übernehmen (AP-1.doc); G11 Guard-Quelltextvergleich empfindlich für Zeilenenden → `\r` entfernen (AP-1.fix1); G12 Plan-Doku (AP-1.1-Kästchen, AP-1.4-Notiz nennt 48 Tests).
- **Phasen-Integrationstest (Orchestrator, 2026-12-16):** Testserver gestartet, Sync, alle 8 Spiele (Risiko `admin.html`, QuizPfad, Leiterspiel, Schiffeversenken, Labyrinth, Just One, Insider, Hochstapler): Spielwähler öffnet, Klick „+ Neues Spiel erstellen" → `?code=…`, Setup-Screen, Eintrag in der Server-Registry (`?f=<prefix>games`), keine Skriptfehler. **Umgebungsbefund:** Die Webroot-`.htaccess` des Testservers (`www/htdocs/w0000001/.htaccess`, gehört zur Klassenverwaltung) setzt `Content-Security-Policy … script-src 'self'` – blockiert alle Inline-Skripte/-Handler der Spiele. Nur auf dem Testserver in `spiele-test/.htaccess` mit `Header always unset Content-Security-Policy` aufgehoben; dauerhaft im Sync-Skript → AP-1.fix1. Nicht im Repo, nicht live.

---

### AP-1.fix1: Korrekturen aus Review Phase 1

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-1.rev

**Ziel & Kontext:**
Das Review (Übergabenotiz AP-1.rev) fand keine kritischen, aber mittlere Befunde, die schon den Piloten (Phase 2) bzw. Regel 7 „Verhalten bleibt gleich" betreffen. Dieses AP behebt sie im Kern und in der Testinfrastruktur, bevor ein Spiel migriert wird. Kein Spiel, kein `api.php`, kein `js/session-guard.js` ändern.

**Betroffene Dateien:**
- `tests/run-tests.js` (ändern)
- `js/game-session.js` (ändern)
- `tests/game-session.*.test.js` (ergänzen; bestehende Tests nur wie unten beschrieben anpassen)
- `tools/sync-testserver.ps1` (ändern)
- Plan, Datei-Map

**Vorgehen:**
1. **M1 Testläufer:** Timeout pro Test (Standard 5000 ms, per Umgebungsvariable `TEST_TIMEOUT_MS` änderbar) per `Promise.race` → Test gilt als fehlgeschlagen. Wächter: Endet der Prozess ohne Summenzeile (z. B. hängende Promise ohne offene Timer), Exit 1 (`process.on('beforeExit')`/`exit`). 0 ausgeführte Tests (z. B. Filter ohne Treffer) → Exit 1. Selbsttests in `tests/selftest.test.js` für alle drei Fälle ergänzen (über Kindprozess `node tests/run-tests.js <Filter>` mit Wegwerf-Testdatei im Temp-Ordner, nicht im Repo hinterlassen).
2. **M2 `sseRetryMs: 0`:** bedeutet „nach SSE-Fehler nie wieder SSE, dauerhaft Polling". Standard bleibt 10000. Test ergänzen. Kopfkommentar: welches Spiel heute welchen Wert braucht (QuizPfad, Just One, Insider, Hochstapler, Leiterspiel → 0; Schiffeversenken 10000; Labyrinth 2000; Risiko → AP-5.1).
3. **M4 Code-Badge:** Optionen in `gsCreateSelector`: `bannerId` (Standard `'code-banner'`), `bannerStyle` (Standard: heutiger Inline-Stil; `null` = kein Inline-Stil, das Spiel-CSS gilt; gilt auch für `.code-val` und Link-Farbe), `renderBanner(code)` (Hook liefert das innere HTML; wenn gesetzt, ersetzt es das Standard-Markup; `.code-val` muss enthalten sein, damit die Aktualisierung funktioniert). Tests ergänzen. Ohne Optionen bleibt die Ausgabe exakt wie bisher (bestehende Tests grün).
4. **M5 `expiryHint`:** Option in `gsCreateSelector`, Standard `true`; `false` → kein „· Xh Ym übrig". Test.
5. **G8 Testlücken:** Tests für die 15-s-Regel bei negativem `checkServer`, `dateOptions`, keine Callbacks nach `unsubscribe` bei laufender Poll-Antwort (`stopped`-Prüfung), `timers.pending()===0` direkt nach `unsubscribe()` (bestehenden Test darf man dafür um diese Prüfung ERWEITERN – nicht abschwächen). Fallen dadurch Fehler im Kern auf: beheben.
6. **G11:** Im Guard-Quelltextvergleich vor dem Vergleich `\r` entfernen (Test robuster machen, nicht schwächer).
7. **G5:** Kopfkommentar `gsCreateTeamSeat`: Reihenfolge „immer zuerst `seat.join(code)`".
8. **G9 + Testserver-CSP:** `tools/sync-testserver.ps1`: robocopy zusätzlich `/XF .git`. Nach dem Kopieren an `spiele-test/.htaccess` des ZIELS einen Block anhängen (nur Testserver, Repo-Datei unverändert): `<IfModule mod_headers.c>` `Header always unset Content-Security-Policy` `</IfModule>` mit Kommentar (Grund: die Webroot-`.htaccess` des Testservers, die zu einem anderen Projekt gehört, setzt `script-src 'self'` und blockiert die Inline-Skripte der Spiele). Nicht-ASCII nur in Kommentaren. Idempotent (nicht doppelt anhängen).
9. Plan: Kästchen der Akzeptanzkriterien von AP-1.1 abhaken (G12).

**Akzeptanzkriterien:**
- [x] `node tests/run-tests.js` grün; Selbsttests belegen Timeout, fehlende Summenzeile und 0 Tests → Exit 1.
- [x] Neue Tests für `sseRetryMs:0`, `bannerId`/`bannerStyle`/`renderBanner`, `expiryHint`, 15-s-Regel, `dateOptions`, `stopped`, `pending()` nach `unsubscribe`.
- [x] Ohne neue Optionen ist das Verhalten des Kerns unverändert (alle bisherigen Tests grün, nur G8/G11-Erweiterungen).
- [x] Sync: `curl -sI http://localhost:8080/spiele-test/spiele.html` ohne `Content-Security-Policy`; `/spiele-test/.git` → 403/404; zweiter Sync hängt den Block nicht doppelt an.
- [x] `git diff --stat main` ohne Spieldateien, `api.php`, `js/session-guard.js`.
- [x] Datei-Map aktualisiert.

**Tests:**
- TDD: neue Tests zuerst, rot committen (`AP-1.fix1: Tests (rot)`), dann implementieren.
- Testserver-Nachweis wie oben.

**Übergabenotiz:**
- Rote Tests: Commit 64eca47 (91 bestanden, 10 fehlgeschlagen). Implementierung: Commit d85f73b, 101 bestanden, 0 fehlgeschlagen. Bestehende Tests nur erweitert: `pending()===0` direkt nach `unsubscribe()` an zwei Stellen im Subscribe-Test (G8), `\r` vor dem Guard-Quelltextvergleich entfernt (G11). `js/session-guard.js`, `api.php`, Spieldateien unverändert; Guard-Abschnitt in `js/game-session.js` weiterhin byte-gleich (geprüft per `includes`).
- **M1 `tests/run-tests.js`:** Zeitlimit pro Test per `Promise.race` (`TEST_TIMEOUT_MS`, Standard 5000, `0` = kein Limit, Meldung „Zeitüberschreitung nach … ms“, nächster Test läuft weiter); Wächter `beforeExit`/`exit`: Prozessende ohne Summenzeile → Meldung „Testlauf endete ohne Summenzeile“ + Exit 1 (auch bei vorzeitigem `process.exit(0)` eines Tests); 0 ausgeführte Tests → „Keine Tests ausgeführt“ + Exit 1. Neu: `TEST_DIR` (anderer Testordner, nur für die Selbsttests). Selbsttests (`tests/selftest.test.js`, +4): Kontrolle Exit 0, Timeout, fehlende Summenzeile (hängende Promise ohne Limit + `process.exit(0)`), 0 Tests (Filter ohne Treffer + leerer Ordner) – über Kindprozess mit Wegwerf-Ordner in `os.tmpdir()`, danach gelöscht; Rekursionsschutz `GS_RUNNER_CHILD`.
- **Neue Optionen (Standardwerte = bisheriges Verhalten):**
  - `gsCreateStorage`: `sseRetryMs: 0` = nach SSE-Fehler nie wieder SSE, dauerhaft Polling (kein Retry-Timer). Standard bleibt 10000; fehlend/ungültig/negativ → 10000. **Werte je Spiel (Migrations-APs setzen):** QuizPfad (AP-3.1), Just One (AP-4.2), Insider (AP-4.3), Hochstapler (AP-4.4), Leiterspiel (AP-3.5) → `0`; Schiffeversenken (AP-2.1) → Standard 10000; Labyrinth (AP-3.3) → `2000`; Risiko-Quiz → Entscheidung in AP-5.1 (M3).
  - `gsCreateSelector`: `expiryHint` (Standard `true`; **`false` für Just One, Insider, Hochstapler**); `bannerId` (Standard `'code-banner'`, gilt für Erzeugen, Aktualisieren und `resetToSelector`; **Leiterspiel: `'ls-code-banner'`**); `bannerStyle` (Standard: bisheriger Inline-Stil; eigener String ersetzt nur den Container-Stil; **`null` = kein Inline-Stil an Container, `.code-val` und Links → Spiel-CSS gilt; für Schiffeversenken (`css/game.css`), QuizPfad und Labyrinth mit eigenen Banner-Stilen** – im jeweiligen AP-2.2/3.2/3.4 gegen das heutige Markup prüfen); `renderBanner(code)` (liefert das innere HTML, ersetzt das Standard-Markup, wird nur beim Erzeugen aufgerufen; **muss `.code-val` enthalten**, sonst entsteht beim nächsten Aufruf ein zweites Banner; für Spiele, deren Banner-Inhalt vom Standard abweicht, z. B. Labyrinth/Schiffeversenken). `dateOptions` war schon vorhanden, jetzt getestet (Just One: ohne Jahr).
- **G8:** neue Tests 15-s-Regel `checkServer` (Date.now im vm-Kontext gesteuert), `stopped`-Prüfung in `emit` (Body trifft erst nach `unsubscribe` ein), `sseRetryMs` ungültig → 10000, `dateOptions`; Kern-Fehler dadurch keine gefunden. Mutationsprobe: `emit` ohne `stopped`, `retryTimer` nicht gelöscht, 15-s-Regel entfernt, eigener `bannerStyle` ignoriert, `dateOptions` ignoriert → je mindestens ein Test rot.
- **G5:** Kopfkommentar `gsCreateTeamSeat` um „IMMER zuerst `seat.join(code)`“ ergänzt. **G12:** AP-1.1-Kästchen abgehakt (die „48/48“ in der AP-1.4-Notiz stimmten zum damaligen Stand und bleiben).
- **G9 + CSP `tools/sync-testserver.ps1`:** robocopy zusätzlich `/XF .git`; eine früher kopierte `.git`-Datei im Ziel wird gelöscht (ausgeschlossene Dateien entfernt `/MIR` nicht). Danach hängt das Skript an `spiele-test/.htaccess` des ZIELS einen Block zwischen `# BEGIN/END sync-testserver: CSP-Override` an (`Header always unset Content-Security-Policy` in `<IfModule mod_headers.c>`), nur wenn der Marker fehlt; da robocopy die geänderte Ziel-`.htaccess` bei jedem Lauf mit der Repo-Fassung überschreibt, steht der Block danach immer genau einmal drin. Repo-`.htaccess` unverändert. Skript rein ASCII (0 Nicht-ASCII-Bytes). Die manuelle Ergänzung des Orchestrators in der Ziel-`.htaccess` ist dadurch ersetzt.
- Für AP-1.doc: `TEST_TIMEOUT_MS`/`TEST_DIR` und den CSP-Override in `docs/entwicklung.md` beschreiben. Offene Punkte: keine.

---

### AP-1.doc: Dokumentation Phase 1

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-1.rev, AP-1.fix1

**Ziel & Kontext:**
Doku auf Phasenstand bringen. Vor dem Merge `.zip-baseline` auf den Stand von `main` setzen (`git checkout main -- .zip-baseline`, Review G10). Den Testserver-Hinweis (CSP der Webroot-`.htaccess`, `tools/sync-testserver.ps1` hebt sie für `spiele-test` auf) in `docs/entwicklung.md` aufnehmen.

**Betroffene Dateien:**
- `docs/architektur.md` (§7 „Storage-Objekte": Absatz „Gemeinsamer Kern `js/game-session.js` (im Aufbau)")
- `docs/entwicklung.md` (Abschnitt Tests: `node tests/run-tests.js`, `tools/sync-testserver.ps1`)
- `CLAUDE.md` (Projektübersicht-Baum: `js/game-session.js`, `tests/`, `tools/`; Abschnitt „Beitritt erst nach Spielstart + Reset": Guard steckt jetzt auch in `js/game-session.js`, `session-guard.js` läuft bis Phase 6 aus)
- Datei-Map (Pfad Abschnitt 10)

**Vorgehen:**
Neue Dateien und Fabriken beschreiben (Zweck, Einbindung, Kurzbeispiel aus 4.6), nicht nur anhängen. Hinweis, dass noch kein Spiel migriert ist.

**Akzeptanzkriterien:**
- [x] Alle genannten Dateien aktualisiert; Datei-Map vollständig für Phase-1-Dateien.
- [x] Danach: Orchestrator merged `sv-phase-1` nach `main`, pusht, erstellt ZIP.

**Tests:**
- Links in `docs/` zeigen auf existierende Abschnitte.

**Übergabenotiz:**
- Commit 020f19a. `docs/architektur.md` §7: neuer Unterabschnitt „Gemeinsamer Kern `js/game-session.js` (im Aufbau)" (Zweck, vier Bausteine, Optionen mit Standardwerten inkl. `sseRetryMs` 0, `stripTakenTeams`/`withTakenTeams`, `viewerFilter`, `expiryHint`/`bannerId`/`bannerStyle`/`renderBanner`, Einbindung, Kurzbeispiel 4.6, Hinweis „noch kein Spiel migriert", Parallelbetrieb mit `session-guard.js` bis Phase 6). `docs/entwicklung.md`: §3 „Tests" (Anker `#tests`) um Testlauf, `TEST_TIMEOUT_MS`/`TEST_DIR`, Exit-Codes, `fake-env.js`, `sync-testserver.ps1` inkl. CSP-Override-Grund und `plan-status.ps1` erweitert. `CLAUDE.md`: Baum um `js/game-session.js`, `tests/`, `tools/`; Hinweis im Abschnitt Beitritt-nach-Start/Reset.
- Datei-Map (`reference_file_map.md`) geprüft: alle Phase-1-Dateien (game-session.js, run-tests.js, fake-env.js, alle Tests, beide Tools) vorhanden, Zeilennummern stimmen (80/318/486/494/560); keine Änderung nötig.
- `.zip-baseline` per `git checkout main -- .zip-baseline` auf den Stand von `main` gesetzt (Review G10), im selben Commit.
- Offene Punkte: Merge nach `main`, Push und ZIP durch den Orchestrator.

---

### Phase 2: Pilot Schiffeversenken

### AP-2.1: `BsStorage` auf den Kern umstellen

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-1.doc

**Ziel & Kontext:**
`BsStorage` in `schiffeversenken/js/shared.js` (~Z. 16–139) wird durch
`gsCreateStorage` + Kompatibilitäts-Wrapper ersetzt (Muster 4.6). `shared.js`
wird von `schiffeversenken/index.html`, `view.html` und `board.html` genutzt.

**Betroffene Dateien:**
- `schiffeversenken/js/shared.js` (ändern)
- `schiffeversenken/index.html`, `view.html`, `board.html` (`<script src="../js/game-session.js">` vor `js/shared.js` ergänzen; vorhandenes `<script src="../js/session-guard.js">` entfernen – der Guard steckt jetzt im Kern, E4)

**Vorgehen:**
1. Branch `sv-phase-2` von `main`.
2. Heutige `_ser`/`_deser` als Funktionen `_bsSer`/`_bsDeser` behalten und als Hooks übergeben; Konfiguration: `apiPrefix:'bs-'`, `lsKey: c=>'bs_gs_'+c`, `lsScanPrefix:'bs_gs_'`, `pollMs:500`, `defaultTitle` = heutiger Fallback-Titel (per Grep in `loadGamesRegistry`).
3. Wrapper mit exakt den heutigen Methodennamen/Signaturen (`save(gs)`, `mutate(code, fn, tries)`, `load`, `loadGamesRegistry`, `deleteGame`, `subscribe`, `setCode`, `getCode`, `generateCode`, `checkServer`). Alle Aufrufstellen per Grep `BsStorage.` prüfen; eine Signatur, die der Wrapper nicht abdeckt, ergänzen statt Aufrufstelle ändern.
4. Reset-Pfad (Grep `sgMarkReset` in `schiffeversenken/index.html`): sicherstellen, dass der Reset `takenTeams` auf dem Server leert (falls heute per Plain-Save → `{withTakenTeams:true}` im Wrapper-Aufruf nötig; Befund in Übergabenotiz).

**Akzeptanzkriterien:**
- [x] `BsStorage` ist ≤ 25 Zeilen Wrapper; keine eigene fetch-/EventSource-Logik mehr in `shared.js`.
- [x] Testmatrix T1, T2, T3, T4, T5, T6, T7, T8 (Abschnitt 4.7) bestanden.
- [x] Schnelle Client-Sync: MC-Antwort auf S1 erscheint auf L in ≤ ~1 s (gemessen 43 ms über den 500-ms-Poll).
- [x] Kern-Tests grün; Datei-Map aktualisiert.

**Tests:**
- `node --check schiffeversenken/js/shared.js`; Inline-Skripte der 3 HTML parsen; Testmatrix auf dem Testserver mit L, S1, S2, B; T6 per `file://`.

**Übergabenotiz:**
- Geändert: `schiffeversenken/js/shared.js` (169 → 29 Zeilen; `BsStorage` = 9 Zeilen Wrapper auf `_bsCore = gsCreateStorage({apiPrefix:'bs-', lsKey:c=>'bs_gs_'+c, lsScanPrefix:'bs_gs_', serialize:_bsSer, deserialize:_bsDeser, sanitize:_bsSanitizeTeams, pollMs:500, defaultTitle:'Spiel'})`; `sseRetryMs` bleibt Standard 10000 wie heute). `index.html`, `view.html`, `board.html`: `<script src="../js/game-session.js">` vor `js/shared.js`; `../js/session-guard.js` aus index/view entfernt; zwei Kommentare angepasst. Wrapper-Signaturen: `save(gs, opts)`, `mutate(code, fn, tries)`, `load`, `loadGamesRegistry`, `deleteGame`, `subscribe`, `setCode`, `getCode`, `generateCode`, `checkServer`. `_ser`/`_deser` wurden von außen nicht benutzt (Grep) und entfallen als Methoden. sanitize läuft jetzt als eigener Hook nach deserialize (vorher in `_deser`).
- Reset-Pfad (`startGame` in index.html): leert `takenTeams` bereits VOR dem Plain-Save per `mutate` → keine Änderung nötig; T4 bestätigt Server-`takenTeams` = [] nach Reset.
- Abweichungen Kern vs. alt (verhaltensneutral für diese Aufrufer): `mutate`: `fn` liefert `false` = Abbruch (alle Schiffeversenken-Aufrufer liefern `undefined`); `save` liefert jetzt `{ok,rev}|null` statt `undefined` (Aufrufer ignorieren es); LocalStorage-Poll dedupliziert wie vorher.
- **Testumgebung (wichtig für AP-2.2/2.3 und alle Folge-APs):** Der Testserver puffert SSE-Antworten bis zum Stream-Ende (curl: erste Daten erst nach 30 s; Ursache Apache/PHP auf Windows, nicht der Code). SSE-Updates kommen dort daher nur alle ~30 s (Reset/Kick-Erkennung im Test ~30 s). Für Latenztests wurde im Lehrkraft-Tab `window.EventSource` durch eine Attrappe ersetzt, die sofort `onerror` feuert → Polling 500 ms, danach `startSSE()`. Zusätzlich hängen weitere parallele EventSource-Verbindungen (6er-Limit/Pufferung). Außerdem: Testserver hat keine `data/questions.json`; für die Tests wurde `spiele-test/data/questions.json` (6 Testfragen) von Hand angelegt (Sync schließt `data` aus, bleibt erhalten).
- `file://` kann der Browser-Pane nicht per Werkzeug steuern; T6 wurde über einen lokalen Node-Static-Server (127.0.0.1:8099, `api.php` bricht die Verbindung ab → Offline-Pfad) ausgeführt; der `file:`-Zweig des Kerns ist durch Kern-Tests abgedeckt.
- Hinweis AP-2.2/2.3: Reset-Test per `showScreen('setup-screen'); startGame()` (Spiel im Playing-Zustand); L-Liste der Kick-Buttons hat die Klasse `team-status-kick`, Verbindungspunkt `team-conn-dot` (Schiffeversenken-eigenes Markup, `renderBanner`/`bannerStyle:null` für Code-Banner nötig: Banner heißt `showCodeBannerInline`, Text „Spielcode: XXXX (klicken zum Kopieren)“). Offene Punkte: keine.

---

### AP-2.2: Spielwähler Schiffeversenken auf `gsCreateSelector`

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-2.1

**Ziel & Kontext:**
Die Spielwähler-Funktionen in `schiffeversenken/index.html` (Grep
`showGameSelector`, `createNewGame`, `_gsEnter`, `_gsDelete`, `joinAsStudent`,
`showCodeBanner`) delegieren an `gsCreateSelector` (Abschnitt 4.3). Die
spielspezifischen Teile (welcher Screen nach `_gsEnter` je `phase`,
Skeleton-State) gehen in `onEnter`/`createSkeleton`/`onCreated`.

**Betroffene Dateien:**
- `schiffeversenken/index.html` (ändern)

**Vorgehen:**
Öffentliche Namen bleiben Function Declarations bzw. `window.`-Exporte (IIFE-Regel). Lehrermodus-Gate unverändert lassen.

**Hinweis aus AP-1.rev:** Code-Badge: `bannerId`/`bannerStyle: null` nutzen, damit `#code-banner` aus `schiffeversenken/css/game.css` wirkt (Review M4).

**Akzeptanzkriterien:**
- [x] T1, T6, T8 bestanden; Kartenliste optisch identisch (Screenshot vorher/nachher in Übergabenotiz beschreiben).
- [x] Keine Konsolenfehler; Kern-Tests grün; Datei-Map aktualisiert.

**Tests:**
- Inline-Skripte parsen; Klickpfade T1, T6, T8.

**Übergabenotiz:**
- Geändert: nur `schiffeversenken/index.html` (Commit 3c206bd; 56 Zeilen neu, 97 entfernt). Block „Spielwähler JS“ ersetzt durch `const selector = gsCreateSelector({...})` plus delegierende **Function Declarations** `showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`, `showCodeBanner`, `resetToSelector` (+ bestehende `window.`-Exporte `joinAsStudent`, `_gsEnter`, `_gsDelete`, `resetToSelector`). Entfallen: die eigene Kartenlisten-/Registry-/Datums-/Ablauf-Logik, `joinAsStudent`-Prüfung, Skeleton-Speichern, Lade-/Löschlogik, Banner-Erzeugung. Bleibt im Spiel: `showCodeBannerInline` (eigenes `#setup-code-banner`, „Spielcode: XXXX (klicken zum Kopieren)“, `copyCode` – kein Teil des Bausteins), Lehrermodus-Gate, `escapeHtml` (wird anderswo noch gebraucht).
- **Verwendete Optionen:** `storage: BsStorage`, `defaultTitle:'Spiel'`, `createSkeleton` (heutiger Skeleton, Titel „Schiffeversenken“), `onCreated` (Teams/Kategorien rendern, `setup-screen`, `showCodeBannerInline`), `onEnter` (setzt `gameState`, wählt Game-/Setup-Screen wie bisher), `onReset` (`bsSub.unsubscribe()`, `gameState = null`), `bannerId:'code-banner'`, `bannerStyle:null` (CSS `#code-banner` in `css/game.css` gilt), `renderBanner` (heutiges inneres HTML: `📱 Schüler:`, `.code-val` mit Inline-`font-family:monospace`, Link „Link ↗“ mit Inline-Stil – `bannerStyle:null` allein hätte die Inline-Stile an `.code-val`/Link weggelassen). Defaults genügen für `statusLabels`, `dateOptions`, `expiryHint` (`true`), `viewUrl`, `pageUrl`, `confirmDelete`, `showScreen` (globales `showScreen`).
- **Vorher/Nachher (Testserver, L=localhost):** Karten-HTML und Code-Banner (`outerHTML`) vor dem Sync (Stand AP-2.1) und nach dem Sync (AP-2.2) verglichen: Banner `<div id="code-banner"><span>📱 Schüler:</span><strong class="code-val" style="font-family:monospace;">4AHM</strong><a href="view.html?code=4AHM" …>Link ↗</a></div>` identisch; Karten identisch bis auf Leerraum zwischen Tags (Kern zerlegt das Markup mehrzeilig), Statuslabel „🟢 Läuft“/„⚙ Setup“, Datum „16.12.26, 13:33“, Ablaufhinweis „· 23h 55m übrig“ gleich; Screenshot des Spielwählers (Code-Feld, „Beitreten“, Karten, „+ Neues Spiel erstellen“, „Solo spielen“) optisch gleich.
- **Tests:** `node --check` n/a (nur HTML); 3 Inline-Skripte von `index.html` per `new Function` geparst; `node tests/run-tests.js` 101/101. **T1** ✓ (Spiel 2PNZ erstellt → Setup-Screen, URL `?code=2PNZ`, Eintrag in Liste und Server-Registry `bs-games`, Inline-Banner „Spielcode: 2PNZ (klicken zum Kopieren)“, Kopieren-Klick ohne Fehler; `resetToSelector` entfernt Banner/URL-Code; S1 auf 127.0.0.1: „ab1“ → „Bitte 4-stelligen Code eingeben.“, „2PNZ“ → `view.html?code=2PNZ` mit „⏳ Warte auf den Spielstart…“); **T6** ✓ (Node-Static-Server 127.0.0.1:8099 ohne PHP, danach gestoppt: Spiel WZWY erstellt, Reload → in Liste, `bs_gs_WZWY` im localStorage, Löschen entfernt Eintrag und Schlüssel); **T8** ✓ (Löschen per ✕ auf dem Testserver: Eintrag aus Liste und Registry weg, `2PNZ.json` fehlt, nur `.lock`). Konsole: keine JS-Fehler (nur Netzwerkmeldungen: 404 favicon, `ERR_EMPTY_RESPONSE` für das absichtlich verweigerte `api.php` im Offline-Test).
- Hinweise für AP-2.3 und Phase 3: Der Baustein ersetzt `showGameSelector` komplett; `selector` ist `const` auf Top-Level der Inline-Skripts (Function Declarations rufen es erst nach dem Laden auf → kein Hoisting-Problem). `window.confirm` im Test überschreiben, sonst blockiert der Dialog. Für QuizPfad/Labyrinth gilt dasselbe Muster: eigenes Banner-Markup per `renderBanner` exakt nachbauen, `bannerStyle:null`, wenn das Spiel-CSS die Positionierung liefert. Die alte Sortierung nutzte nur `updatedAt`, der Baustein `updatedAt||createdAt` – Server-Registry hat immer `updatedAt`, daher verhaltensgleich. Die Testserver-Datei `spiele-test/schiffeversenken/data/games/` enthält die Testspiele 4AHM/BQ6L. Offene Punkte: keine.

---

### AP-2.3: Team-Beitritt/Kick Schiffeversenken auf `gsCreateTeamSeat`

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-2.2

**Ziel & Kontext:**
`selectTeam`, `showTeamSelect` (Rendering bleibt), `handleKicked` und der
Guard-Aufbau (`sgCreateGuard` ~Z. 452) in `schiffeversenken/view.html` sowie
`kickTeam` in `schiffeversenken/index.html` nutzen `gsCreateTeamSeat`
(`exclusive:true`, `savedKey: c=>'bs_myteam_'+c`). Board-Ansicht bleibt
`exempt`.

**Betroffene Dateien:**
- `schiffeversenken/view.html` (ändern)
- `schiffeversenken/index.html` (ändern, nur `kickTeam`)

**Hinweis aus AP-1.rev:** `seat.claim` liefert bei belegtem Team `false` ohne Stand → selbst `load()` und Teamliste neu zeichnen; immer zuerst `seat.join(code)` (Review G3, G5).

**Akzeptanzkriterien:**
- [x] Volle Testmatrix T1–T8 bestanden (Phasen-Integrationstest).
- [x] Keine eigene takenTeams-Lese-/Schreiblogik mehr in `view.html` außer Rendering.
- [x] Kern-Tests grün; Datei-Map aktualisiert.

**Tests:**
- Inline-Skripte parsen; Testmatrix; Regressionscheck: Smoke aller anderen 7 Spiele (unverändert).

**Übergabenotiz:**
- Commit 2e5e980. Geändert: `schiffeversenken/view.html` (101 Zeilen Diff, netto −25) und `schiffeversenken/index.html` (nur `kickTeam` + `const seat`). Keine anderen Dateien, Kern/Tests unverändert.
- **view.html:** `createSessionGuard`/`sessionGuard` entfallen; stattdessen `const seat = gsCreateTeamSeat({storage:_bsCore, exclusive:true, savedKey:c=>'bs_myteam_'+c, guard:{isStarted, loginUrl:'view.html', onKick (gleiche UI-Aufräumarbeit wie vorher), showMessage}})`. `doJoin`: `seat.join(code)` + `seat.check(state)`; `enterStartedGame`: `seat.reconnect(gameCode,state)` (ersetzt die handgeschriebene stillOurs-Logik); `selectTeam`: `seat.claim` – bei `false` (belegt) oder `null` (Fehler) frisch `BsStorage.load` (Fallback `stateHint`) + `showTeamSelect`; `onRemoteUpdate`: ein `seat.check(data)` ersetzt Guard-Prüfung und takenTeams-Kick-Erkennung ('kicked'/'waiting'/'lost-seat'; Reihenfolge Guard → Kick wie vorher, der „gerade gestartet“-Zweig liegt jetzt nach der Kick-Prüfung, was bei `myTeamId===null` gleichwertig ist). `handleKicked` behält UI-Teil (Meldung, 1500-ms-Timer, Re-Subscribe) + `seat.forget`. `showTeamSelect` (Rendering) unverändert, `myTeamId` bleibt als Spielvariable. Meldungen, Zeiten, Schlüssel `bs_myteam_<CODE>` unverändert; Solo-Modus nutzt keinen Sitz.
- **index.html:** `kickTeam` ruft `seat.release(BsStorage.getCode(), teamId)` (eigener Sitz ohne Guard, `savedKey` gesetzt); Reset-Pfad (`sgMarkReset` + `mutate`) blieb unverändert.
- **WICHTIG für Folge-APs (3.2, 3.4, 3.7, 5.3, 5.4):** `gsCreateTeamSeat` braucht als `storage` den **Kern** (`_bsCore`, Signatur `mutate(fn,{code})`), NICHT den Kompatibilitäts-Wrapper (`BsStorage.mutate(code,fn,tries)`). Mit dem Wrapper schlug `claim` still fehl (HTTP 400 „invalid code“, Ergebnis `null`, Teamliste bleibt unverändert) – im Test sofort aufgefallen. Der Kern-Name ist als Top-Level-`const` aus `shared.js` global erreichbar.
- Lehrkraft-Fenster nach Codeänderung neu laden (alte Seite hält die alte Seat-Konfiguration).
- **Tests:** `node --check` n/a (nur HTML); Inline-Skripte index/view/board parsen ok; `node tests/run-tests.js` 101/101. Testserver nach Sync, L=localhost (tab-1), S1=127.0.0.1 (tab-5), S2=localhost (tab-3), B=board.html. Spiel WATS neu erstellt. **T1** S1 gibt Code im Spielwähler ein → view.html; S1 und S2 zeigen vor Start „⏳ Warte auf den Spielstart…“; nach Start (L `startGame()`) erscheint bei beiden nach ~30 s (SSE-Pufferung) die Teamwahl ✓. **Race:** beide Geräte klicken zur gleichen Millisekunde-Marke (±14 ms) „Team Blau“ → Server `takenTeams` [0]; S2 gewinnt (Spielansicht, `bs_myteam_WATS`=0), S1 sieht Blau „belegt“ (disabled) ✓. Zusätzlich im selben Tab 3 gleichzeitige `claim` auf Team Rot von zwei Sitzen → genau einer gewinnt (`[Stand, false, false]`), Server [0,1]. (Konsole: erwartete 409-CAS-Konflikte.) **T2** Blau belegt bei S1 (disabled „belegt“), L zeigt 2 grüne Punkte/2 Kick-Buttons ✓. **T3** ✕ bei Rot → Server [0]; S1 zeigt nach ~19 s (Polling/SSE) „Du wurdest vom Spielleiter getrennt…“, nach 1,5 s Teamwahl, `bs_myteam_WATS` weg, Rot wieder frei und wählbar ✓. **T4** Reset (`showScreen('setup-screen'); startGame()`): Server `takenTeams` [] / resetCount 1; S1 und S2 landen auf `view.html` ohne Code (Code-Eingabe), Schlüssel weg ✓. **T5** F5 bei S1 (Team Rot) → direkt wieder Spielansicht „Team Rot“ ✓. **T6** Node-Static-Server ohne PHP (gestoppt): Spiel erstellen, view.html wartet, nach Start per localStorage Teamwahl + Claim (takenTeams [0], `bs_myteam_VDX7`), Liste zeigt Spiel, Punkt + Kick (takenTeams []), Löschen entfernt `bs_gs_VDX7` ✓ (`file://` selbst nicht steuerbar; Kernpfad durch Kern-Tests). **T7** Bestand 4AHM (Datei mit alter Version angelegt): veralteter Schlüssel + leeres takenTeams → Schlüssel verworfen, Teamwahl; Blau gewählt, F5 → Reconnect ohne Wahl ✓. **T8** WATS löschen: Liste/Registry ohne Eintrag, `WATS.json` fehlt ✓. Board lädt (Spielstand, Teams) ✓. Konsole: keine JS-Fehler (nur Netzwerkmeldungen: 409 CAS, 404 favicon, absichtlich verweigertes api.php offline; 400er stammen aus dem ersten Versuch mit dem Wrapper vor der Korrektur).
- Hinweise Phase 3: `seat.check` liefert 'lost-seat' nur bei `myTeamId`-Kopplung über `claim`/`reconnect` – das Spiel muss danach `myTeamId` selbst setzen. Testserver-Spiele WATS gelöscht; BQ6L/4AHM bleiben. Offene Punkte: keine.

---

### AP-2.rev: Unabhängiges Review Phase 2

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-2.1 … AP-2.3

**Ziel & Kontext:**
Wie AP-1.rev, Gegenstand: Diff `main..sv-phase-2`. Schwerpunkt:
Verhaltensgleichheit Schiffeversenken (Vergleich alter `BsStorage`-Code aus
`git show main:schiffeversenken/js/shared.js` mit Wrapper + Kern), Reset-Pfad
leert `takenTeams` auf dem Server, keine geänderten localStorage-Schlüssel.
Nur lesend; Befunde mit Schweregrad, Datei, Fundstelle.

**Akzeptanzkriterien:**
- [x] Alle APs geprüft, Befunde dokumentiert, keine Datei verändert.

**Tests:**
- entfällt.

**Übergabenotiz:**
- Review durch frischen Opus-Agenten (nur lesend, HEAD 3aff8f7, `git status` danach leer); eingetragen vom Orchestrator. `node tests/run-tests.js` 101/101; Inline-Skripte index 3/3, view 2/2, board 2/2, solo 1/1 parsen.
- AP-2.1, AP-2.2, AP-2.3: Akzeptanzkriterien erfüllt (Zeilenvergleich `git diff main -- schiffeversenken/` + alter `BsStorage`). Schnelle Client-Sync unverändert, `solo.html` unberührt, Schlüssel `bs_gs_`/`bs_myteam_` unverändert. Scope: gegen Merge-Basis nur Plan + 4 Schiffeversenken-Dateien.
- Browser-Stichproben (L localhost, S1 127.0.0.1, Spiel RCVK, danach gelöscht): T1, Teamwahl, T5, T3, T4 bestanden; keine JS-Fehler.
- **Kritisch:** keine. **Mittel:** keine.
- **Gering:** G1 `gsCreateTeamSeat` braucht als `storage` das Kern-Objekt (`mutate(fn,{code})`), nicht den Kompatibilitäts-Wrapper (`mutate(code,fn,tries)`) – sonst schlägt `claim` still fehl (HTTP 400) → Hinweis in AP-3.2/3.4/3.6/3.7/5.3/5.4 und Doku. G2 `schiffeversenken/index.html:510–514` (Fehler schon vor der Migration): Reset leert `takenTeams` per `mutate`, danach Plain-`save` – ein `claim` dazwischen bliebe stehen; außerhalb des Scopes, später ggf. `save(gs,{withTakenTeams:true})`. G3 unsichtbare Verhaltensdeltas: belegtes Team → kein überflüssiger POST mehr; Offline-`mutate` schreibt unter dem übergebenen Code; Sortierung `updatedAt||createdAt`; `reconnect` löscht den Schlüssel auch bei unbekannter Team-Id; `deleteGame` schreibt den Code groß → in AP-2.doc erwähnen. G4 Datei-Map veraltet (`createSessionGuard`, „noch von keiner Seite eingebunden") → AP-2.doc. G5 `.zip-baseline` nur durch `main` bewegt, Merge konfliktfrei.

---

### AP-2.doc: Dokumentation Phase 2

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-2.rev

**Ziel & Kontext:**
`docs/spiele/schiffeversenken.md` (Storage/Beitritt über Kern), `docs/architektur.md`
§7-Tabelle (Spalte „Ort": „Kern + Wrapper in `schiffeversenken/js/shared.js`"),
Datei-Map. Danach Merge `sv-phase-2` → `main`, Push, ZIP (Orchestrator).

**Akzeptanzkriterien:**
- [x] Doku beschreibt den neuen Stand; Datei-Map aktuell.
- [x] Orchestrator: Merge `sv-phase-2` → `main`, Push, ZIP.

**Tests:**
- entfällt (Doku-AP); Links prüfen.

**Übergabenotiz:**
- Commit 5ea78b6. `docs/architektur.md` §7: Tabellenzeile Schiffeversenken (Kern `_bsCore` + Wrapper), Kern-Abschnitt „Stand: Schiffeversenken als Pilot migriert“, Absatz zu `BsStorage`-Wrapper, neuer Absatz „Kern-Objekt statt Wrapper (Fallstrick)“ (G1, Muster `_bsCore`). `docs/spiele/schiffeversenken.md`: Dateitabelle, neuer Abschnitt „Aufbau über den gemeinsamen Kern“ (Storage, Spielwähler, Team-Beitritt/Kick, unverändert), Unterabschnitt Verhaltensdeltas (G3) + Restschwäche G2, Kick-Zeile. `docs/entwicklung.md` §3 Tests: Block „Browser-Tests auf dem Testserver“ (SSE-Pufferung ~30 s/Polling-Attrappe, `file://` per Node-Static-Server, `data/questions.json` von Hand, `confirm`-Override). `CLAUDE.md`: Kern-Hinweis (Pilot, `storage` = Kern-Objekt). Datei-Map (`reference_file_map.md`, außerhalb des Repos) korrigiert (G4: Guard-Zeile Schiffeversenken, „noch von keiner Seite eingebunden“).
- Link-Prüfung: Relativlinks der geänderten Docs per Skript geprüft; ein Fehler (`architektur.md#schreibmodell` aus `docs/spiele/`) behoben, Anker `#schreibmodell`/`#tests` vorhanden. `node tests/run-tests.js` 101/101.
- Offen: Merge nach `main`, Push, ZIP (Orchestrator).

---

### Phase 3: Team-Spiele (QuizPfad, Labyrinth, Leiterspiel)

APs dieser Phase berühren disjunkte Spielordner; QuizPfad-, Labyrinth- und
Leiterspiel-Paare dürfen parallel in Worktrees laufen (je ein Unter-Branch
von `sv-phase-3`), innerhalb eines Spiels sequenziell.

### AP-3.1: QuizPfad – Storage (3 Kopien) auf den Kern

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-2.doc

**Ziel & Kontext:**
`QpStorage` existiert dreimal: `quizpfad/js/quizpfad.js:11`,
`quizpfad/view.html:221`, `quizpfad/board.html:272`. Alle drei werden durch
Kern + Wrapper (Muster 4.6) ersetzt; `_ser`/`_deser` als Hooks; `save(gs, opts)`
mit `withTakenTeams` erhalten; `mutate(code, fn, tries)`-Signatur erhalten.

**Betroffene Dateien:**
- `quizpfad/js/quizpfad.js`, `quizpfad/view.html`, `quizpfad/board.html`, `quizpfad/index.html` (Script-Einbindung: `game-session.js` statt `session-guard.js`, E4)

**Hinweis aus AP-1.rev:** `sseRetryMs: 0` (QuizPfad versucht SSE heute nie neu, Review M2); `_ser`/`_deser` im Wrapper behalten – `quizpfad/view.html` ruft sie von außen (Review G6); `mutate`-Callback darf nicht `false` liefern (G2).

**Akzeptanzkriterien:**
- [x] Keine fetch-/EventSource-Logik mehr in den drei Wrappern.
- [x] T1–T8 bestanden (L, S1, S2, Tafel `board.html`).
- [x] Kern-Tests grün; Datei-Map aktualisiert.

**Tests:**
- `node --check`, Inline-Skripte parsen, Testmatrix.

**Übergabenotiz:**
- Commit 3e14220. Geändert: `quizpfad/js/quizpfad.js` (Objekt ~130 → 10 Z. Wrapper, Z. 17–26), `quizpfad/view.html` (9 Z. Wrapper, Z. 232–240), `quizpfad/board.html` (6 Z. Wrapper, Z. 284–289), `index.html`/`view.html`: `session-guard.js` → `game-session.js`; `board.html`: `game-session.js` neu eingebunden (vor dem Inline-Skript). Keine fetch-/EventSource-Logik mehr in den drei Dateien (Grep).
- **Kern-Variable:** in jeder der drei Dateien `const _qpCore = gsCreateStorage({ apiPrefix:'qp-', lsKey:c=>'qp_gs_'+c, lsScanPrefix:'qp_gs_', serialize:_qpSer, deserialize:_qpDeser, sanitize:_qpSanitizeTeams, sseRetryMs:0, defaultTitle:'QuizPfad' })` (Standard-`pollMs` 1000, Heute-Wert). **Für AP-3.2 `gsCreateTeamSeat({storage: _qpCore, …})` – nicht den Wrapper** (sonst scheitert `claim` still, AP-2.rev G1).
- **Hooks:** `_qpSer`/`_qpDeser` (Set↔Array) und `_qpSanitizeTeams` (Farbklemmung, bisher in `_deser`) – in view/board jetzt dieselben Funktionen inline (vorher abweichende, aber gleichwertige Regex-Variante). Wrapper-Methoden: quizpfad.js und view.html `setCode,getCode,checkServer,_ser,_deser,save(gs,opts),mutate(code,fn,tries),load,subscribe` (+ `generateCode,loadGamesRegistry,deleteGame` nur in quizpfad.js); board.html nur `setCode,getCode,checkServer,load,subscribe`. `_deser` am Wrapper = `_qpSanitizeTeams(_qpDeser(d))` (view.html ruft `_ser/_deser` von außen, G6). `mutate`-Callbacks (`kickTeam`, `selectTeam`) liefern `undefined` (G2 ok).
- **Verhaltensabweichungen (alle verhaltensneutral):** Offline-localStorage-Poll 500 ms statt 300 ms in der Lehrkraft-Kopie (wie view/board schon); Offline-`mutate` gibt den Draft zurück wie vorher; `save` liefert `{ok,rev}|null` statt `undefined` (Aufrufer ignorieren); 409-Stand wird sanitized. Registry-Antwort unverändert. `resetCount`-Beobachtung unten.
- **Fund (Bestand, nicht im Scope, für AP-3.2):** `buildCurrentGameState()` schreibt kein `resetCount` in den Stand; `startGame` ruft `sgMarkReset` darauf, daher steht `resetCount` nach jedem (Neu-)Start der Lehrkraft-Seite wieder bei 1. Folge in T4: ein zweiter Start desselben Spiels leert `takenTeams` (Schüler landen über die `takenTeams`-Kick-Prüfung wieder in der **Teamwahl**), aber nicht auf der Code-Eingabe; der Guard erkennt den Reset nur, wenn `resetCount` steigt. Prüfen/ggf. beheben (Bestandsfehler, `resetCount` in `buildCurrentGameState` aus dem geladenen Stand übernehmen).
- **Fund T7:** Beim ersten Reload der S1-Seite direkt nach dem Sync (Altstand VLDB, Team 1 belegt, `qp_myteam_VLDB=0` vorher gesetzt) war der Schlüssel danach weg (Teamwahl zeigte „Team 1 belegt“); in drei Folgeversuchen (Reload S1, Reload L) blieb der Schlüssel erhalten und S1 stieg direkt wieder in Team 1 ein. Ursache nicht reproduzierbar (vermutlich noch laufende alte S1-Seite parallel zum gleichzeitigen Reload von L und S1). Beobachten in AP-3.rev.
- **Testumgebung:** Testserver hatte nur 6 Fragen (QuizPfad braucht ≥ 10) → in `spiele-test/data/questions.json` (nur Testserver, nicht im Repo) 8 Zusatzfragen ergänzt. Testspiele VLDB (Altstand), TMEF auf dem Testserver stehen lassen (24-h-Cleanup), G4HT/PS6Q sind ältere Setup-Spiele.
- **Hinweise für AP-3.2:** `index.html` bindet jetzt `game-session.js` (Guard daraus); `view.html` nutzt weiter `sgCreateGuard` (jetzt aus dem Kern) und eigene `selectTeam`/`handleKicked`/`showTeamSelect`/`kickTeam` mit `mutate(gameCode, fn)` – `gsCreateTeamSeat` mit `storage: _qpCore`; Banner: `code-banner` mit Inline-Stil heute (`showCodeBanner` in quizpfad.js ~Z. 371) gegen `bannerStyle`/`renderBanner` prüfen; `qp_myteam_` bleibt. Reconnect verwirft heute Altstände ohne `takenTeams` (AP-1.rev G4).

---

### AP-3.2: QuizPfad – Spielwähler + Team-Beitritt/Kick auf den Kern

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-3.1

**Ziel & Kontext:**
Wie AP-2.2 + AP-2.3 für QuizPfad: Spielwähler in `quizpfad/js/quizpfad.js`
(Lehrermodus-Gate bleibt), Team-Beitritt in `quizpfad/view.html`
(`savedKey: c=>'qp_myteam_'+c`, Guard ~Z. 344), `kickTeam` in `quizpfad/js/quizpfad.js`.

**Betroffene Dateien:**
- `quizpfad/js/quizpfad.js`, `quizpfad/view.html`

**Hinweis aus AP-1.rev:** `seat.claim` → `false` ohne Stand: selbst `load()` (G3); `reconnect` akzeptiert Altstände ohne `takenTeams`, QuizPfad verwarf sie bisher – vermerken (G4); QuizPfad-Banner: `bannerStyle`/`bannerLinks` wie heute (M4).

**Hinweis aus AP-2.rev:** `gsCreateTeamSeat({storage: …})` braucht das Kern-Objekt aus `gsCreateStorage` (Signatur `mutate(fn,{code})`), NICHT den Kompatibilitäts-Wrapper (`mutate(code,fn,tries)`) – sonst schlägt `claim` still mit HTTP 400 fehl (Muster: `_bsCore` in `schiffeversenken/js/shared.js`).

**Akzeptanzkriterien:**
- [x] T1–T8 bestanden; Kern-Tests grün; Datei-Map aktualisiert.

**Tests:**
- wie AP-3.1.

**Übergabenotiz:**
- Commit fceaf2f. Geändert: nur `quizpfad/js/quizpfad.js` (−131/+90 Z., Spielwähler-Block ersetzt, `kickTeam`) und `quizpfad/view.html` (Teamwahl/Guard). Kern, Tests, `index.html`, `board.html`, `api.php` unverändert.
- **quizpfad.js:** `const selector = gsCreateSelector({storage: QpStorage, defaultTitle:'QuizPfad', createSkeleton, onCreated, onEnter, onReset, bannerStyle, renderBanner})`. `createSkeleton` setzt vorher den lokalen Stand zurück (`gameCreatedAt`, `board`, `teams`, `takenTeams`, `resetCount` …, wie vorher in `createNewGame`); `onCreated` = Fragen laden, Teamanzahl-Auswahl, `setup-screen`, Banner; `onEnter` = der bisherige `_gsEnter`-Rumpf (Phase `playing` → Board wiederherstellen/SSE/offene Frage; `finished` → `selector.show()`; sonst Setup); `onReset` beendet `qpSub`. Banner: `bannerStyle` = bisheriger Inline-Stil (`var(--bg-sidebar)` …), `renderBanner` = bisheriges Innenmarkup (`📱 Schüler:`, `Ansicht ↗`, `Tafel ↗` mit Inline-Stilen) – `outerHTML` vorher/nachher identisch. Öffentliche Namen bleiben Function Declarations (`showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`, `showCodeBanner`, `resetToSelector`) + `window._gsEnter/_gsDelete`. `kickTeam`: `const seat = gsCreateTeamSeat({storage: _qpCore, exclusive:true, savedKey: c=>'qp_myteam_'+c})`, `seat.release(code, teamId)`; Rückfall bei `null` wie bisher lokal filtern. Lehrermodus-Gate (`index.html`) unverändert.
- **view.html:** `createSessionGuard`/`sessionGuard` entfallen; `const seat = gsCreateTeamSeat({storage: _qpCore, exclusive:true, savedKey, guard:{isStarted: qpIsStarted, loginUrl:'view.html', onKick, showMessage}})`. `connectToGame`: `seat.join(code)` → `seat.check(gs)` (nicht `started` → „⏳ Warte auf den Spielstart…“) → `seat.reconnect(code, gs)` → sonst Teamwahl. `selectTeam`: `seat.claim`; bei `false`/`null` frisch `QpStorage.load` + `showTeamSelect`. `applyGameState`: ein `seat.check(gs)` (`'kicked'` → return, `'waiting'` → Warte-Screen, `'lost-seat'` → `handleKicked()`). `handleKicked` behält UI/Timer (2000 ms) + `seat.forget`; die frühere Abfrage `sessionGuard.isKicked()` ersetzt das lokale Flag `guardKicked` (gesetzt in `onKick`, zurückgesetzt bei `connectToGame`). `showTeamSelect`, Tafel-Button, Meldungen, Zeiten, Schlüssel `qp_myteam_<CODE>` unverändert. Keine eigene `takenTeams`-Schreiblogik mehr in view.html (nur Rendering liest `takenTeams`).
- **Fehlerbehebung (Bestandsfehler, aus AP-3.1 gemeldet):** `buildCurrentGameState()` schrieb kein `resetCount`. Folgen: (a) `startGame` → `sgMarkReset` ergab nach jedem Neustart der Lehrkraft-Seite wieder 1 (zweiter Reset führte Schüler nur in die Teamwahl statt zur Code-Eingabe), (b) **jeder spätere Plain-Save** der Lehrkraft (`QpStorage.save(buildCurrentGameState())`, z. B. nach jedem Zug) entfernte `resetCount` vom Server (api.php merged nur `takenTeams`) – der Guard sähe dann 1 → 0 als Reset. Jetzt: Modulvariable `resetCount`, in `buildCurrentGameState` mitgeschrieben, in `onEnter` aus dem Stand übernommen, bei neuem Spiel 0, in `startGame` nach `sgMarkReset` aus dem Startstand übernommen. Nachweis: Plain-Save lässt `resetCount` 1 stehen; Reset 1 → 2, Lehrkraft-Seite neu laden (`resetCount` = 2 aus dem Stand), Reset 2 → 3; beide Schülergeräte landeten jedes Mal auf der Code-Eingabe, Server `takenTeams` [].
- **Verhaltensabweichungen (verhaltensneutral):** `reconnect` im Kern akzeptiert Altstände ohne `takenTeams` (QuizPfad verwarf sie bisher, AP-1.rev G4); bei gleichzeitigem Beitritt wird ein belegtes Team ohne zusätzlichen POST erkannt; Lehrkraft-Zeile im Spielwähler sortiert nach `updatedAt||createdAt` (Registry hat immer `updatedAt`).
- **Testumgebung / Fallstricke:** Der Browser cachte `quizpfad.js` nach dem Sync (Apache ohne Cache-Control) – die Lehrkraft-Seite lief zunächst mit dem alten Skript; vor Tests Seite mit `fetch(url,{cache:'reload'})` + Reload aktualisieren (gilt für alle Folge-APs mit Browser-Tests). Nach einem Neuladen der Lehrkraft-Seite in ein laufendes Spiel existieren die Team-Zeilen des Setups nicht (`startGame` bricht bei `teams.length === 0` still ab) – vor einem Test-Reset `renderTeamCountSelector(4)` aufrufen. `selectTeam` in einem Tab, der schon ein Team hält, belegt ein zweites (Testartefakt, nicht im Produkt: Teamwahl-Screen ist dann nicht erreichbar).
- **Tests:** `node --check quizpfad/js/quizpfad.js`, Inline-Skripte index 3/3, view 2/2, board 2/2; `node tests/run-tests.js` 101/101. Vorher/Nachher (Testserver, Spiel VLDB): Karten-HTML und `#code-banner` (`outerHTML`) identisch, Screenshot Spielbrett + Banner (unten rechts „📱 Schüler: VLDB Ansicht ↗ Tafel ↗“) optisch gleich. Matrix siehe Testprotokoll.
- Offen / für Folge-APs: Konsole ohne JS-Fehler (nur 409-CAS-Konflikte, 404 favicon, absichtlich verweigertes `api.php` im Offline-Test). Das T7-Fundstück aus AP-3.1 (Schlüssel einmalig weg nach gleichzeitigem Reload) trat bei VLDB/TMEF nicht mehr auf. Testserver-Spiele PS6Q, G4HT (Setup), VLDB, TMEF (Altstand) bleiben stehen; 3HH8/H9NV gelöscht.

---

### AP-3.3: Labyrinth – Storage (`GameSync` ×2, `BoardSync`) auf den Kern

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-2.doc

**Ziel & Kontext:**
`GameSync` in `Labyrint-Quiz/js/labyrinth.js:11` und `Labyrint-Quiz/js/play.js:16`
sowie `BoardSync` in `Labyrint-Quiz/board.html` (~Z. 202) auf Kern + Wrapper.
Abweichungen: code-first-Signaturen `save(code, state)` (Rückgabe `{ok,rev}`),
`mutate(code, fn, tries)`, `hasServer()` (→ `serverCheck:'protocol'`),
`_url()` aus `location.pathname` (→ `apiBase` als Funktion),
Objekt-Methode `unsubscribe()` (Wrapper merkt sich das Handle aus
`core.subscribe`), `_san` als `sanitize`-Hook, `lsKey: c=>'lab_'+c`,
`lsScanPrefix:'lab_'` (**Achtung:** `lab_myteam_…` beginnt ebenfalls mit
`lab_` – Registry-Scan muss Einträge ohne `meta` ignorieren, wie heute).
SSE-Retry heute 2 s → `sseRetryMs:2000` übernehmen.

**Betroffene Dateien:**
- `Labyrint-Quiz/js/labyrinth.js`, `Labyrint-Quiz/js/play.js`, `Labyrint-Quiz/board.html`, `Labyrint-Quiz/index.html`, `Labyrint-Quiz/play.html` (Script-Einbindung: `game-session.js` statt `session-guard.js`, E4)

**Hinweis aus AP-1.rev:** Labyrinth: `sseRetryMs: 2000`; Abweichungen Reconnect 500 statt 200 ms, Offline-Poll 500 statt 1000 ms, sofortiger Poll nach SSE-Fehler dokumentieren, ggf. `reconnectMs`/`lsPollMs` ergänzen; Polling-Fallback im Browser prüfen (Review G1, M6).

**Akzeptanzkriterien:**
- [x] T1–T8 bestanden (L, S1, S2, Tafel).
- [x] Reset (Grep `sgMarkReset` in `labyrinth.js` ~Z. 349) leert `takenTeams` auf dem Server (T4 Serverprüfung).
- [x] Kern-Tests grün; Datei-Map aktualisiert.

**Tests:**
- `node --check`, Inline-Skripte parsen, Testmatrix.

**Übergabenotiz:**
- Commit 58282b6. Geändert: `Labyrint-Quiz/js/labyrinth.js` (Objekt ~130 → Wrapper Z. 30–42, Hook `_labSan` Z. 13–22, `_labCore` Z. 25–28), `Labyrint-Quiz/js/play.js` (Wrapper Z. 35–44, `_labSan` Z. 18, `_labCore` Z. 30), `Labyrint-Quiz/board.html` (Inline-Skript: `_labSan` Z. 205, `_labCore` Z. 217, `BoardSync` Z. 222–229), `index.html`/`play.html`: `session-guard.js` → `game-session.js`; `board.html`: `game-session.js` neu (nach `renderer.js`). Keine fetch-/EventSource-Logik mehr in den drei Dateien (außer `loadMazeLibrary`/`loadQuestions`, nicht Spielstand). Zwei Kommentare auf `game-session.js` umgestellt. Kern, Tests, `api.php` unverändert.
- **Kern-Variable `_labCore`** (in allen drei Dateien gleich, play.js zusätzlich `pollMs: 500`): `gsCreateStorage({ apiPrefix:'labyrinth-', lsKey:c=>'lab_'+c, lsScanPrefix:'lab_', apiBase:() => (location.pathname.includes('/Labyrint-Quiz/') ? '../api.php' : './api.php'), serverCheck:'protocol', sanitize:_labSan, sseRetryMs:2000, defaultTitle:'Labyrinth-Quiz' })`. **Für AP-3.4: `gsCreateTeamSeat({storage: _labCore, …})` und `gsCreateSelector({storage: _labCore, …})` – NICHT den Wrapper** (code-first `mutate(code,fn)` ≠ Kern `mutate(fn,{code})`, AP-2.rev G1).
- **Wrapper:** `GameSync` (labyrinth.js) = `hasServer()` (Protokoll, synchron wie bisher), `generateCode`, `load(code)`, `save(code, state)` → `_labCore.save(state,{code})` (`{ok,rev}|null`, ohne `takenTeams` – wie bisher), `mutate(code, fn, tries)` → `_labCore.mutate(fn,{code,tries})`, `loadGamesRegistry`, `deleteGame`, `subscribe(code, cb)` / `unsubscribe()` (Objekt merkt sich das Handle in `_sub`; `subscribe` beendet die vorherige Subscription wie bisher über `_session`). `GameSync` (play.js) = dieselben ohne `generateCode`/`loadGamesRegistry`/`deleteGame` (gab es dort nie). `BoardSync` = `hasServer`, `load`, `subscribe`, `unsubscribe`. Interne Felder `_es`, `_poll`, `_session`, `_url`, `_san`, `_startPoll` entfallen (Grep: nirgends von außen benutzt). Alle `mutate`-Callbacks (`toSetup`, `kickTeam`, `selectTeam`) liefern `undefined` (G2 ok).
- **Abweichungen alt → Kern (AP-1.rev G1/M6) – Entscheidung: keine neue Kern-Option, nur dokumentiert, da keine spürbar ist:**
  - Reconnect nach SSE-Event `reconnect` 500 statt 200 ms: tritt alle 30 s auf; der Server schickt beim Neuaufbau sofort den aktuellen Stand (`sseStream`, erster Durchlauf) → nur ≤ 300 ms spätere Zustellung, kein Verlust.
  - Offline-localStorage-Poll 500 statt 1000 ms (Lehrkraft, Tafel; play.js war schon 500): schneller, sonst gleich.
  - Sofortiger Poll nach SSE-Fehler (vorher erst nach dem ersten Intervall): schneller. Server-Poll-Intervall unverändert (Lehrkraft/Tafel 1000, Schülergerät 500 per `pollMs`), SSE-Neuversuch nach 2000 ms unverändert (Browser: 7 EventSource-Versuche in ~12 s bei ausgefallenem SSE).
  - Dedup jetzt über alle Kanäle (M6), vorher nur im Polling: im Browser geprüft (Polling-Fallback mit EventSource-Attrappe auf S2: Beitritt von S1 kam in < 1 s an; Tafel 6 Callbacks über Kick/Züge/Reset, keine fehlenden Updates). Doppelte Server-Sendungen desselben Stands (nach `reconnect`) rendern nicht mehr neu – unsichtbar.
  - Polling nach SSE-Fehler fiel früher bei Netzfehler auf den eigenen localStorage-Stand zurück (`load()`), der Kern pollt nur den Server. Sichtbar nur bei http ohne PHP (kein Einsatzszenario); `file://` nutzt weiterhin den localStorage-Poll.
  - Kern normalisiert Codes auf Großbuchstaben (localStorage `lab_<CODE>`) und lässt `encodeURIComponent` weg – alle Aufrufer übergeben bereits große, alphanumerische Codes. 409-Stand wird sanitized (unschädlich).
- **resetCount-Befund (Auftrag Punkt 3): kein Fehler in Labyrinth.** Reset läuft per `mutate` (`resetGameToSetup` → `sgMarkReset`, `takenTeams: []` mit CAS) und behält `resetCount`; `startGame` übernimmt `resetCount` aus `gameState`; die übrigen Plain-Saves (`resolveOpenQuestion`, play.js `postState`) speichern Kopien des geladenen/abonnierten Stands inkl. `resetCount`. Nachweis: Reset rc 1, Neustart + Plain-Save → Server rc 1, Lehrkraft-Seite neu geladen, Reset → rc 2, `takenTeams` [] auf dem Server. Bestehende Lücke unverändert: der Plain-Save-Rückfall in `resetGameToSetup` (nur wenn CAS scheitert) leert `takenTeams` auf dem Server nicht (im Code kommentiert).
- **Bestandsfehler gefunden (nicht im Scope, für AP-3.4 / Orchestrator):** In `Labyrint-Quiz/play.html` fehlt seit Commit f8e41f7 (Session-Guard-Einbau, vor diesem Plan) die Zeile `<div class="play-screen" id="team-select-screen">` (Z. ~262, die schließende `</div>` steht noch). Folgen: `showScreen('team-select-screen')` aktiviert keinen Screen; die Teamliste steht ungestylt oben links und bleibt auch auf dem Spielbildschirm sichtbar (nach Teamwahl 4 Buttons unter dem Spiel); `onLobbyUpdate` zeichnet die Teamliste nie live neu (`onTs` immer `false`) → „belegt“ erscheint bei S2 erst nach Reload/erneutem `showTeamSelect`. Vor und nach der Migration identisch. Empfehlung: in AP-3.4 (Teamwahl) `play.html` in die betroffenen Dateien aufnehmen und die Zeile wiederherstellen.
- **Testumgebung:** Browser-Pane war verborgen → `requestAnimationFrame` feuert nicht; `board.html` abonniert erst im rAF-Callback, daher im Test den Callback-Rumpf (`buildBoardGrid`/`applyBoardState`/`BoardSync.subscribe`) per Hand ausgeführt. SSE-Pufferung des Testservers wie bekannt (Kick/Reset-Erkennung ~31 s). Testserver hat 14 Fragen → Spiele mit 2 Teams × 3 Symbolen (`_cfg` per Konsole). Testspiele: U53E (Altstand, T7), LBR3 (nach Reset im Setup, rc 2) bleiben stehen (24-h-Cleanup); KZ2D gelöscht (T8).

---

### AP-3.4: Labyrinth – Spielwähler + Team-Beitritt/Kick auf den Kern

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-3.3

**Ziel & Kontext:**
Referenz-Implementierung des exklusiven Beitritts (CLAUDE.md nennt
`Labyrint-Quiz/js/play.js` + `labyrinth.js`) auf den Kern: `selectTeam`,
`handleKicked`, `showTeamSelect`-Logik (Rendering bleibt), Guard (~Z. 152 in
`play.js`), `kickTeam`, `renderTeamList`-Datenteil; Spielwähler in
`labyrinth.js`. `savedKey: c=>'lab_myteam_'+c`.

**Betroffene Dateien:**
- `Labyrint-Quiz/js/labyrinth.js`, `Labyrint-Quiz/js/play.js`
- `Labyrint-Quiz/play.html` (Bestandsfehler Teamwahl, aus AP-3.3 gemeldet)

**Hinweis aus AP-2.rev:** `gsCreateTeamSeat({storage: …})` braucht das Kern-Objekt aus `gsCreateStorage` (Signatur `mutate(fn,{code})`), NICHT den Kompatibilitäts-Wrapper (`mutate(code,fn,tries)`) – sonst schlägt `claim` still mit HTTP 400 fehl (Muster: `_bsCore` in `schiffeversenken/js/shared.js`).

**Akzeptanzkriterien:**
- [x] T1–T8 bestanden; Kern-Tests grün; Datei-Map aktualisiert.
- [x] Bestandsfehler `play.html` behoben: Teamwahl gestylt, nach Wahl ausgeblendet, „belegt“ live ohne Reload.

**Tests:**
- wie AP-3.3.

**Übergabenotiz:**
- Commit 18d9f14. Geändert: `Labyrint-Quiz/js/labyrinth.js` (Spielwähler-Block ~100 Z. → `selector` + 7 delegierende Function Declarations; `kickTeam` → `seat.release`), `Labyrint-Quiz/js/play.js` (Guard/Teamwahl/Kick auf `seat`, netto −27 Z.) und `Labyrint-Quiz/play.html` (+1 Z., siehe Fehlerbehebung). Kern, Tests, `index.html`, `board.html`, `api.php` unverändert.
- **labyrinth.js:** `const selector = gsCreateSelector({storage: _labCore, defaultTitle:'Labyrinth-Quiz', statusLabels:{playing,rolling:'🟢 Läuft', finished:'🏁 Beendet'}, viewUrl: c=>'play.html?code='+c, createSkeleton, onCreated, onEnter, onReset, bannerStyle, renderBanner})`. `createSkeleton` setzt `gameCode`/`window.gameCode` (wie vorher vor dem Speichern) und liefert das bisherige Skeleton; `onCreated` = `setup-screen`, `buildSetupUI`, Titelfeld leeren, Banner; `onEnter` = bisheriger `_gsEnter`-Rumpf (Phasen `playing/rolling/direction/question` → Spielbrett + `GameSync.subscribe`; sonst Setup, bei Phase ≠ `setup` Rückfrage + `resetGameToSetup`); `onReset` = `GameSync.unsubscribe()` + Variablen leeren. Banner: `bannerStyle` = bisheriger Inline-Stil, `renderBanner` = bisheriges Innenmarkup (`📱 Code:`, `Spieler ↗`, `Tafel ↗`) – `outerHTML` vorher/nachher identisch. `resetGameToSetup`, `escapeHtml` unverändert (Labyrinth hat kein Lehrermodus-Gate). Öffentliche Namen bleiben Function Declarations (`showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`, `showCodeBanner`, `resetToSelector`) + `window._gsEnter/_gsDelete`. `kickTeam`: `const seat = gsCreateTeamSeat({storage: _labCore, exclusive:true, savedKey: c=>'lab_myteam_'+c})`, `seat.release(gameCode, teamId)`; `renderTeamList` (Rendering, liest nur `takenTeams`) unverändert.
- **play.js:** `createSessionGuard`/`sessionGuard`/`guardCheck` entfallen; `const seat = gsCreateTeamSeat({storage: _labCore, exclusive:true, savedKey, guard:{isStarted: labIsStarted, loginUrl:'play.html', onKick, showMessage, exempt:false}})`. `joinGame`: `seat.join(code)` zuerst → `seat.check(state)` (nicht `started` → Warte-Screen, `seat.forget`) → `seat.reconnect(code, state)` → sonst Teamwahl + Subscription. `selectTeam`: `seat.claim`; `false`/`null` → frisch `GameSync.load` + `showTeamSelect` (G3). `onRemoteUpdate`: ein `seat.check(data)` (`'kicked'`/`'waiting'` → return, `'lost-seat'` → `handleKicked()`), Reihenfolge Guard → Kick wie vorher. `onLobbyUpdate`: `seat.check`. `handleKicked` behält UI/Timer (1500 ms) + `seat.forget`; das frühere `sessionGuard.isKicked()` ersetzt das Flag `guardKicked` (gesetzt in `onKick`, zurückgesetzt in `joinGame`). `showTeamSelect` (Rendering, „belegt“, Tafelansicht-Button), Meldungen, Zeiten, Schlüssel `lab_myteam_<CODE>` unverändert. Keine eigene `takenTeams`-Schreiblogik mehr in `play.js` (nur Rendering liest `takenTeams`).
- **Fehlerbehebung (Bestandsfehler `Labyrint-Quiz/play.html`, seit f8e41f7, aus AP-3.3 gemeldet):** Beim Einbau des Session-Guards ging die Zeile `<div class="play-screen" id="team-select-screen">` verloren (die schließende `</div>` blieb). Folgen vorher: `showScreen('team-select-screen')` aktivierte keinen Screen, Teamliste ungestylt oben links, blieb auf dem Spielbildschirm sichtbar, „belegt“ erst nach Reload. Wiederhergestellt nach `git show f8e41f7^:Labyrint-Quiz/play.html` (Zeile genau so). Danach zeichnet `onLobbyUpdate` die Teamwahl live neu (`onTs` jetzt `true`). Nachweis: Teamwahl zentriert/gestylt (`display:flex; justify-content:center`), genau ein aktiver Screen, nach Wahl `play-screen` sichtbar und `team-select-screen` ausgeblendet; „Ritter belegt“ erschien bei S2 live (~20 s, SSE-Pufferung des Testservers), ebenso „frei“ nach Kick – ohne Reload.
- **Verhaltensabweichungen (verhaltensneutral bzw. Verbesserung):** (a) Kern-`reconnect` übernimmt die gespeicherte Wahl nur, wenn das Team im Spielstand noch in `takenTeams` steht (Altstände ohne das Feld werden akzeptiert) – ein während der Abwesenheit gekicktes Team führt jetzt direkt zur Teamwahl statt erst nach dem ersten Update zum Kick; (b) `selector.enter` meldet ein fehlendes Spiel mit „Spiel nicht gefunden.“ (vorher `Spiel "CODE" nicht gefunden.`); (c) Teamprüfung nach Team-`id` (= Index) statt per Array-Index; (d) Sortierung der Kartenliste nach `updatedAt||createdAt`. Der Spielwähler zeigt Phase `rolling` weiterhin als „🟢 Läuft“ (über `statusLabels`; der Kern-Default kennt nur `playing`/`finished` – bei Folgespielen mit eigenen Phasen immer `statusLabels` setzen).
- **Tests:** `node --check` labyrinth.js/play.js; Inline-Skripte index 2/2, play 0/0, board 1/1; `node tests/run-tests.js` 101/101. Matrix siehe Testprotokoll. Vorher/Nachher (Testserver, Setup-Spiel LBR3): Karten-HTML (bis auf „Xh Ym übrig“) und `#code-banner` (`outerHTML`) identisch, Screenshot Spielwähler gleich.
- **Offen / für Folge-APs:** Das Code-Badge erscheint (wie vorher) nur im Setup, nicht beim Wiedereintritt in ein laufendes Spiel (dort `showGameCode`) – unverändert gelassen. Testserver-Spiele U53E (Altstand, Team Ritter belegt), LBR3 (Setup) bleiben stehen; 4JW9/ZLEH gelöscht. Konsole ohne JS-Fehler (nur 409-CAS, Attrappen-Netzfehler im Offline-Test).

---

### AP-3.5: Leiterspiel – Storage (2 Kopien) auf den Kern

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-2.doc

**Ziel & Kontext:**
`LsStorage` in `Leiterspiel-quiz/js/leiterspiel.js:16` und
`Leiterspiel-quiz/view.html:380` auf Kern + Wrapper. `_ser/_deser`
(inkl. Emoji-Klemmung in `_deser`) als Hooks; `lsKey: c=>'ls_gs_'+c`.
`LsStorage` hat heute **kein** `mutate` – der Wrapper bietet es zusätzlich
an (schadet nicht), Aufrufstellen bleiben unverändert.

**Betroffene Dateien:**
- `Leiterspiel-quiz/js/leiterspiel.js`, `Leiterspiel-quiz/view.html`, `Leiterspiel-quiz/index.html` (Script-Einbindung: `game-session.js` statt `session-guard.js`, E4)

**Akzeptanzkriterien:**
- [x] T1, T4, T5 (nicht exklusiv: S1 wählt nach F5 erneut, wie heute), T6, T7, T8 bestanden; T2/T3 entsprechen dem heutigen Verhalten (kein Belegt-Status, kein Kick).
- [x] Kern-Tests grün; Datei-Map aktualisiert.

**Tests:**
- `node --check`, Inline-Skripte parsen, Testmatrix.

**Übergabenotiz:**
- Commit b4f7a3e. Geändert: `Leiterspiel-quiz/js/leiterspiel.js` (Objekt ~145 → Hooks + Wrapper Z. 15–38), `Leiterspiel-quiz/view.html` (Wrapper + Hooks Z. ~380–405), `Leiterspiel-quiz/index.html`/`view.html`: `session-guard.js` → `game-session.js` (E4; `index.html` zusätzlich `leiterspiel.js?v=4` → `?v=5` als Cache-Bust, damit Browser nach dem Update nicht das alte Skript behalten). Keine fetch-/EventSource-Logik mehr in den beiden Dateien für den Spielstand (Grep; `_lsBoardsLoad`/Fragen-Laden sind kein Spielstand). Kern, Tests, `api.php`, `solo.html` unverändert.
- **Kern-Variable `_lsCore`** (in beiden Dateien identisch): `gsCreateStorage({ apiPrefix:'ls-', lsKey:c=>'ls_gs_'+c, lsScanPrefix:'ls_gs_', serialize:_lsSer, deserialize:_lsDeser, sanitize:_lsSanitizeTeams, sseRetryMs:0, defaultTitle:'Schlangen & Leitern' })` (Standard-`pollMs` 1000 = Heute-Wert). **Für AP-3.6 `gsCreateSelector({storage: _lsCore, …})` und `gsCreateTeamSeat({storage: _lsCore, …})` – nicht den Wrapper** (`mutate(code,fn,tries)` ≠ Kern `mutate(fn,{code})`, AP-2.rev G1). Banner: `bannerId:'ls-code-banner'` (AP-1.fix1) – heutiger Inline-Stil `var(--bg-field,#2d4a7a)` in `showCodeBanner` (leiterspiel.js) gegen `bannerStyle`/`renderBanner` prüfen.
- **Hooks:** `_lsSer`/`_lsDeser` (Set↔Array) und `_lsSanitizeTeams` (Emoji-Klemmung: ≤ 8 Zeichen, keine `<>"'&`, sonst `👥`; bisher in `_deser`, jetzt als `sanitize`-Hook wie bei QuizPfad). **Wrapper:** leiterspiel.js `setCode,getCode,generateCode,checkServer,save(gs,opts),mutate(code,fn,tries),load,loadGamesRegistry,deleteGame,subscribe`; view.html `setCode,getCode,checkServer,save,mutate,load,subscribe`. `mutate` ist neu (kein Aufrufer, Vorbereitung AP-3.7; Callbacks dürfen nicht `false` liefern, G2). `LsStorage._ser/_deser` entfallen (Grep: nirgends von außen benutzt, anders als bei QuizPfad).
- **Verhaltensabweichungen (verhaltensneutral):** `save` liefert `{ok,rev}|null` statt `undefined` (Aufrufer ignorieren das Ergebnis); Offline-localStorage-Poll der Lehrkraft-Kopie 500 statt 300 ms (view war schon 500); Dedup jetzt über SSE/Polling/localStorage einheitlich (vorher Lehrkraft-localStorage-Poll ohne gemeinsamen Dedup – unsichtbar); 409-Stand/mutate sanitized (kein Aufrufer). SSE-Verhalten wie heute: nach SSE-Fehler dauerhaft Polling 1000 ms (`sseRetryMs:0`). Ein-Spiel-Registry-Fallback unverändert (`title || 'Schlangen & Leitern'`, `status = phase`).
- **resetCount:** Kein Fehler wie bei QuizPfad. Die Lehrkraft-Seite hält den vollständigen `gameState` (inkl. `resetCount`, von `confirmQuit` gesetzt); Plain-Saves schreiben ihn mit. Nachweis (Testserver): `confirmQuit` → Server `resetCount` 1, `phase` setup, `teams` [], kein `takenTeams`; Seite neu betreten (`_gsEnter`) + `LsStorage.save(gameState)` → `resetCount` bleibt 1; beide Schülergeräte (Spielbrett) landeten auf der Code-Eingabe (`view.html` ohne Code, nach SSE-Pufferung ~30 s).
- **Tests:** `node --check leiterspiel.js`; Inline-Skripte index 2/2, view 2/2 parsen; `node tests/run-tests.js` 101/101. Matrix siehe Testprotokoll (T7 mit vor dem Sync angelegtem Spiel B7TH, Phase Startreihenfolge; danach Spiel gestartet, Würfeln + MC-Antwort vom Schülergerät, `usedQuestionIds` als Array auf dem Server und als `Set` bei der Lehrkraft).
- **Offen / für Folge-APs:** AP-3.6: `confirmQuit` (leiterspiel.js ~Z. 2310) ist der Reset-Pfad; mit exklusivem Beitritt (AP-3.7) `save(ns,{withTakenTeams:true})` oder `mutate` (G7). Teamwahl bleibt im Speicher (`myTeamIdx`), also nach F5 erneut wählen (heutiges Verhalten, T5). T6 nur über Node-Static-Server (HEAD 404 gilt als „erreichbar“) geprüft: Registry-Fallback zeigt das lokal angelegte Spiel nach Reload; ein echter `file://`-Lauf war im Browser-Pane nicht möglich, der localStorage-Poll ist durch Kern-Tests abgedeckt. Testserver-Spiele B7TH (Setup, rc 1), MWCA/US6D (alt) bleiben stehen; FBN6 gelöscht (T8).


---

### AP-3.6: Leiterspiel – Spielwähler + Teamwahl auf den Kern

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-3.5

**Ziel & Kontext:**
Spielwähler in `Leiterspiel-quiz/js/leiterspiel.js` auf `gsCreateSelector`
(Lehrermodus-Gate bleibt). Teamwahl in `Leiterspiel-quiz/view.html`
(`selectTeam` ~Z. 654, `myTeamIdx`, Guard ~Z. 554) auf `gsCreateTeamSeat`
mit `exclusive:false`, `savedKey:null` (Verhalten unverändert laut E2).

**Betroffene Dateien:**
- `Leiterspiel-quiz/js/leiterspiel.js`, `Leiterspiel-quiz/view.html`

**Hinweis aus AP-2.rev:** `gsCreateTeamSeat({storage: …})` braucht das Kern-Objekt aus `gsCreateStorage` (Signatur `mutate(fn,{code})`), NICHT den Kompatibilitäts-Wrapper (`mutate(code,fn,tries)`) – sonst schlägt `claim` still mit HTTP 400 fehl (Muster: `_bsCore` in `schiffeversenken/js/shared.js`).

**Akzeptanzkriterien:**
- [x] Wie AP-3.5; Zuschauer-Option funktioniert weiter.
- [x] Hinweis: Der Wechsel auf exklusiven Beitritt folgt direkt in AP-3.7 (E2); dieses AP stellt zunächst verhaltensgleich um, damit Umbau und Verhaltensänderung getrennt prüfbar sind.

**Tests:**
- wie AP-3.5.

**Übergabenotiz:**
- Commit 9e6b646. Geändert: `Leiterspiel-quiz/js/leiterspiel.js` (Spielwähler-Block ~140 Z. → `selector` + 5 delegierende Function Declarations; `joinAsStudent` oben entfernt; `showCodeBanner` → 1 Z.; `resetToSetup`-Schluss → `selector.resetToSelector()`), `Leiterspiel-quiz/view.html` (`sessionGuard`/`makeSessionGuard` → `seat`), `Leiterspiel-quiz/index.html` (nur `leiterspiel.js?v=5` → `?v=6`, Cache-Bust). Kern, Tests, `api.php`, `solo.html` unverändert.
- **leiterspiel.js:** `const selector = gsCreateSelector({storage: _lsCore, defaultTitle:'Schlangen & Leitern', statusLabels:{playing:'🟢 Läuft', finished:'🏁 Beendet', 'dice-order':'🎲 Startreihe'}, createSkeleton, onCreated, onEnter, bannerId:'ls-code-banner', bannerStyle, renderBanner})`. `createSkeleton` = bisheriges Skeleton (`usedQuestionIds: new Set()` → `_lsSer` serialisiert); `onCreated` = `setup-screen`, Titelfeld leeren, Banner; `onEnter` = bisheriger `_gsEnter`-Rumpf (Custom-Board wiederherstellen; Phase `playing` → Spielbrett + offene Frage + SSE, `dice-order` → Startreihe, sonst Setup). Öffentliche Namen bleiben Function Declarations (`showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`, `showCodeBanner`) + `window._gsEnter/_gsDelete`; `enterGame`, URL-Code-Einstieg unverändert. `resetToSetup` behält die Spielzustands-Bereinigung (Abo, Custom-Board, Resize-Listener) und ruft am Ende `selector.resetToSelector()` (Code null, URL `index.html`, Badge entfernen, Spielwähler); `confirmQuit` (Reset-Pfad, `sgMarkReset`) unverändert. Lehrermodus-Gate (`body.teacher`, `.gs-teacher-action`) bleibt in `index.html`.
- **Banner:** `outerHTML` vorher/nachher identisch bis auf die Klasse des Codes: früher `class="ls-code-val"`, jetzt `class="code-val"` (der Kern aktualisiert ein vorhandenes Badge über `.code-val`; `ls-code-val` wurde sonst nirgends benutzt, Grep). Zweimaliges `showCodeBanner`/`_gsEnter` erzeugt weiter genau ein Badge (geprüft). Badge erscheint wie bisher auch im Spielverlauf (`dice-order`/`playing`), Stil/Texte unverändert.
- **view.html:** `const seat = gsCreateTeamSeat({storage: _lsCore, exclusive:false, savedKey:null, guard:{isStarted: s=>s.phase!=='setup', loginUrl:'view.html', onKick, showMessage}})`; `joinGame` → `seat.join(code)` (statt `sessionGuard = makeSessionGuard()`), `onUpdate` → `seat.check(gs)` (`'kicked'` → return, `'waiting'` → Warte-Screen; `'lost-seat'` tritt nicht ein, da nicht exklusiv), `selectTeam` → `seat.claim(gameCode, idx)` (nicht exklusiv: nur Merken im Sitz, kein Storage-Aufruf/Schlüssel), `leaveGame` ohne `sessionGuard = null` (`onUpdate` bricht über `!gameCode` ab). `myTeamIdx`/`myTeamIdxSpectator` bleiben die Quelle für Rendering (Zuschauer-Option unverändert). `storage` ist `_lsCore` (nicht der Wrapper).
- **Verhaltensabweichungen (verhaltensneutral):** `enter` meldet ein fehlendes Spiel wie bisher „Spiel nicht gefunden.“; Platzhaltertexte der Spielliste („Lade Spiele…“, „Noch keine Spiele vorhanden.“) kommen jetzt als `<p class="gs-empty">` statt mit Inline-Stil; Kartenliste ist sonst identisch (Vergleich siehe Tests).
- **Tests:** `node --check leiterspiel.js`; Inline-Skripte index 2/2, view 2/2 parsen; `node tests/run-tests.js` 101/101. Matrix siehe Testprotokoll.
- **Hinweise für AP-3.7:** `seat` in `view.html` existiert bereits und hängt am Kern → Umstellung = `exclusive:true`, `savedKey: c=>'ls_myteam_'+c`, in `joinGame` nach `seat.check(gs)==='started'` `seat.reconnect(code, gs)` versuchen (Treffer → `myTeamIdx = id`, Spielansicht), `selectTeam` → `await seat.claim(...)` (`false`/`null` → frisch laden + Teamwahl neu zeichnen, „belegt“-Darstellung in `showTeamSelect`, Zuschauer-Option bleibt), `onUpdate` zusätzlich `'lost-seat'` behandeln (wie `handleKicked` in QuizPfad: Meldung, Teamwahl). `kickTeam`/Teamliste der Lehrkraft (`renderTeamList`, CSS `team-conn-dot`/`team-kick-btn`) fehlen in `leiterspiel.js` noch; `const seat` + `seat.release(code, id)` mit `storage: _lsCore` dort anlegen. Reset (`confirmQuit`) nutzt `LsStorage.save(ns)` → für exklusiven Beitritt `save(ns,{withTakenTeams:true})` bzw. `mutate` (sonst bleiben Teams auf dem Server belegt, G7).
- **Offen / Funde:** Das Banner-Klassen-Detail (`ls-code-val` → `code-val`) ist die einzige sichtbare Markup-Änderung. Testserver-Spiele ZEAE (Startreihe, Bestand aus der Zeit vor der Migration), B7TH/MWCA/US6D (Setup) bleiben stehen; RLZX, 4FTN gelöscht. Browser-Tab-Limit: zwei alte Tabs (Node-Static-Ports 8097/8099) geschlossen.

---

### AP-3.7: Exklusiver Beitritt im Leiterspiel (Entscheidung E2)

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-3.6

**Ziel & Kontext:**
Leiterspiel erhält exklusiven Beitritt, Kick-Button und Reconnect wie QuizPfad:
`exclusive:true`, `savedKey: c=>'ls_myteam_'+c` (neuer Schlüssel), Kick-Button
in der Teamliste der Lehrkraft (CSS-Klassen `team-conn-dot`, `team-kick-btn`
aus CLAUDE.md), „belegt"-Darstellung in `view.html` (`.team-select-btn.taken`,
`.ts-taken`). Bewusste Verhaltensänderung → im Testprotokoll vermerken.

**Betroffene Dateien:**
- `Leiterspiel-quiz/view.html`, `Leiterspiel-quiz/js/leiterspiel.js`, `Leiterspiel-quiz/css/leiterspiel.css`

**Hinweis aus AP-1.rev:** Reset muss `save(gs,{withTakenTeams:true})` oder `mutate` nutzen, sonst bleiben Teams auf dem Server belegt; Leiterspiel-Banner hat eigene id `ls-code-banner` → `bannerId` (Review G7, M4); `sseRetryMs: 0`.

**Hinweis aus AP-2.rev:** `gsCreateTeamSeat({storage: …})` braucht das Kern-Objekt aus `gsCreateStorage` (Signatur `mutate(fn,{code})`), NICHT den Kompatibilitäts-Wrapper (`mutate(code,fn,tries)`) – sonst schlägt `claim` still mit HTTP 400 fehl (Muster: `_bsCore` in `schiffeversenken/js/shared.js`).

**Akzeptanzkriterien:**
- [x] T1–T8 mit exklusiver Erwartung bestanden; Datei-Map aktualisiert.
- [x] Ein vor dem Update laufendes Leiterspiel (ohne `takenTeams` im Stand) löst keinen falschen Kick aus; neu beitretende Geräte belegen Teams ab dem Update.
- [~] Phasen-Integrationstest: T1–T8 für Leiterspiel vollständig; QuizPfad/Labyrinth/Schiffeversenken nur Smoke (Spielwähler + Beitrittsseiten laden, `gsCreateTeamSeat` vorhanden; deren Dateien in diesem AP unverändert) – Vollmatrix-Wiederholung dem AP-3.rev überlassen.

**Tests:**
- Inline-Skripte parsen; Testmatrix + Phasen-Integrationstest.

**Übergabenotiz:**
- Commit b0a5f3e. Geändert: `Leiterspiel-quiz/view.html`, `Leiterspiel-quiz/js/leiterspiel.js`, `Leiterspiel-quiz/css/leiterspiel.css`, `Leiterspiel-quiz/index.html` (nur Cache-Bust `leiterspiel.js?v=7`, `leiterspiel.css?v=2`). Kern, Tests, `api.php` unverändert. Bewusste Verhaltensänderung (E2): Leiterspiel hat jetzt exklusiven Beitritt, Kick und Reconnect.
- **view.html:** `seat` = `gsCreateTeamSeat({storage:_lsCore, exclusive:true, savedKey:c=>'ls_myteam_'+c, guard:{…wie AP-3.6}})`. `joinGame`: `seat.join` → `seat.check(gs)==='started'` → `seat.reconnect` (Treffer → `myTeamIdx`, Spielansicht) → Abo + `onUpdate`. `selectTeam` async mit Sperre `_claiming` und `seat.claim`; `false`/`null` → frisch `LsStorage.load` + Teamwahl neu (belegt). `showTeamSelect`: `.team-option.taken` + `<span class="ts-taken">belegt</span>`, nicht klickbar; wird bei jedem Update neu gezeichnet (live). Zuschauer-Option unverändert (belegt nichts). `onUpdate`: `'lost-seat'` → `handleKicked()` (Abo/Timer/Overlay schließen, `seat.forget`, Meldung „Du wurdest vom Spielleiter getrennt…“ 1,5 s, dann frisch laden, Abo neu, `onUpdate` → Teamwahl). `leaveGame` ruft `seat.forget`. CSS `.taken`/`.ts-taken` in view.html (Farbe `var(--snake)`, da kein `--danger`).
- **leiterspiel.js:** `const seat = gsCreateTeamSeat({storage:_lsCore, exclusive:true, savedKey})` (Lehrkraft nutzt nur `release`); `renderTeamList`: `.team-conn-dot` + `.team-kick-btn` je belegtem Team; `kickTeam(teamIdx)` → `seat.release`, `window.kickTeam`; `refreshTeamConn()`; `onSSEUpdate` übernimmt `newGs.takenTeams` ganz oben in `gameState.takenTeams` und zeichnet die Liste bei Änderung neu (nur Phase playing/finished, Liste aufgebaut). CSS `.team-conn-dot`/`.team-kick-btn` in `leiterspiel.css`.
- **Reset-/Startpfade (Grep `phase =`, `sgMarkReset`, `LsStorage.save`):** (1) `confirmQuit` (einziger Reset mit Schülerwirkung): `ns.takenTeams=[]` + `save(ns,{withTakenTeams:true})` (+ `sgMarkReset`, `resetCount` bleibt in `gameState`); (2) `proceedFromCategories` (Spielstart, beide Zweige solo/dice-order): `gameState.takenTeams=[]` + `save(…,{withTakenTeams:true})` (verhindert Altbelegung bei Neustart eines Codes); (3) `resetToSetup` setzt lokal `takenTeams=[]` (Winner-Button „← Spielübersicht“ speichert nichts, unverändert). Alle übrigen Saves der Lehrkraft sind Plain-Saves (Spielzüge, Würfeln, `onEnter`-Aufräumen, Ende): sie senden `takenTeams` nicht, der Server merged es; `resetCount` bleibt, weil die Lehrkraft den vollständigen `gameState` hält.
- **T7:** Altstand OLD7 (laufendes Spiel ohne `takenTeams`, vor dem Sync mit AP-3.6-Code angelegt) lädt bei L unverändert, S1 sieht Teamwahl ohne falschen Kick; ZEAE (Startreihe, alt) bleibt auf dem Testserver.
- **Fund / Hinweise:** `view.html?code=` bleibt nach Beitritt in der URL (nur wenn über Spielwähler betreten) – F5 bei Eingabe ohne Code zeigt wieder die Code-Eingabe, Reconnect greift dann nach erneuter Code-Eingabe. Race-Test: Werkzeug führt Tab-Skripte nicht gleichzeitig aus; echter Server-CAS-Race mit 3 parallelen `claim` (drei Sitze) aus einem Tab: genau einer gewinnt. Für AP-3.doc: `CLAUDE.md`/`docs/spiele/leiterspiel.md` (Leiterspiel hat jetzt exklusiven Beitritt, Schlüssel `ls_myteam_<CODE>`, Kick in der Teamliste; Tabelle „Exklusiver Team-Beitritt“) nachziehen; AP-3.rev: Vollmatrix QuizPfad/Labyrinth/Schiffeversenken wiederholen.

---

### AP-3.rev: Unabhängiges Review Phase 3

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-3.1 … AP-3.7

**Ziel & Kontext:**
Wie AP-2.rev für Diff `main..sv-phase-3`. Schwerpunkte: Labyrinth-Signaturen
(code-first, `unsubscribe`), `lab_`-Registry-Scan, Reset-Pfade aller drei
Spiele, keine verbleibenden Storage-Kopien in den drei Ordnern (Grep
`new EventSource`, `fetch('../api.php?f=qp-`, `?f=ls-`, `?f=labyrinth-`
außerhalb von `js/game-session.js` → nur noch Fragen-Ladecode zulässig).
Nur lesend.

**Akzeptanzkriterien:**
- [x] Alle APs geprüft, Befunde dokumentiert, keine Datei verändert.

**Tests:**
- entfällt.

**Übergabenotiz:**
(Orchestrator, aus dem Bericht des Opus-Review-Agenten, 2026-12-16; nur lesend, keine Repo-Datei geändert.)
Statisch: 101/101, `node --check` aller fünf geänderten JS ok, Inline-Skripte aller geänderten HTML parsen; keine Storage-Kopien mehr in den drei Ordnern (nur `ls-boards`/`lab-mazes`-Bibliotheken); keine Seite bindet `session-guard.js` + `game-session.js` doppelt ein (`session-guard.js` nur noch `risiko-quiz/index.html`, `view.html`). resetCount bei Plain-Saves in allen vier Spielen ohne Verlust (Code + Browser); `takenTeams`-Reset-/Startpfade korrekt. Browser-Kurzmatrix QuizPfad/Labyrinth/Leiterspiel/Schiffeversenken bestanden bis auf M1. QuizPfad-T7-Flake aus AP-3.1 erklärt (damals fehlendes `resetCount` im Plain-Save, mit AP-3.2 behoben; zweite Ursache M1).
- **Kritisch:** keine.
- **M1 (mittel):** `gsCreateTeamSeat.check` meldet `'lost-seat'` auch bei einem verspätet zugestellten Stand von VOR dem eigenen `claim` (SSE-Puffer oder Poll, der vor dem `mutate` abgeschickt wurde). Folge: Schülergerät fällt kurz nach dem Beitritt in die Teamwahl zurück, Schlüssel gelöscht, Team bleibt als Geist belegt. Betroffen: Seiten, die schon in der Teamwahl abonnieren (Leiterspiel `view.html`, QuizPfad `view.html`, Labyrinth `play.js`); Schiffeversenken nicht. Im Leiterspiel reproduziert. → AP-3.fix1.
- **G1:** `quizpfad/js/quizpfad.js` `gsCreateSelector({storage: QpStorage})` nutzt den Wrapper (funktional gleich; Schiffeversenken ebenso). → AP-3.fix1 (Einheitlichkeit).
- **G2:** Cache-Bust uneinheitlich (`labyrinth.js?v=3` nicht erhöht, `play.js`/`quizpfad.js` ohne Version). → AP-3.fix1.
- **G3:** Labyrinth `resetGameToSetup`-Rückfall (CAS gescheitert) per Plain-Save leert `takenTeams` nicht. → AP-3.fix1.
- **G4:** Leiterspiel-Lehrkraft: Teamliste/Kick erst ab `playing`, nach „Spiel starten" Punkte erst nach erstem SSE-Stand. → AP-3.fix1.
- **G5:** Leiterspiel: neues Spiel nach `confirmQuit` erbt `resetCount`/`createdAt` aus altem `gameState` (Bestand, unschädlich). Nur vermerkt.
- **G6:** Bestand XSS: `team.position` ungeklemmt in innerHTML (Leiterspiel). Außerhalb des Scopes, späteres Sicherheits-AP.
- **G7:** Kleine Textabweichungen (Labyrinth „Spiel nicht gefunden.", Banner-Klasse `code-val`, Leerlisten `<p class="gs-empty">`) – mit Regel 7 vertretbar, in AP-3.doc erwähnen.

---

### AP-3.fix1: Korrekturen aus Review Phase 3

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-3.rev

**Ziel & Kontext:**
Das Review (Übergabenotiz AP-3.rev) fand einen mittleren Befund M1: `gsCreateTeamSeat.check` in `js/game-session.js` meldet `'lost-seat'`, wenn nach dem eigenen erfolgreichen `claim` noch ein ÄLTERER Spielstand (von vor dem `mutate`) ankommt – etwa aus gepuffertem SSE oder einem Poll, der vor dem Claim abgeschickt wurde. Das Schülergerät fällt dann zurück in die Teamwahl, der gespeicherte Schlüssel wird gelöscht, das Team bleibt auf dem Server belegt. Der Server liefert in jedem Stand `_rev` (Zähler, steigt bei jedem Speichern). Dazu kleinere Befunde G1–G4.

**Betroffene Dateien:**
- `js/game-session.js` (ändern: `gsCreateTeamSeat`, optional `gsCreateStorage.subscribe`)
- `tests/game-session.teamseat.test.js` (ergänzen), ggf. `tests/game-session.storage.test.js` (ergänzen)
- `quizpfad/js/quizpfad.js`, `schiffeversenken/index.html` (G1: `storage` des Selectors auf `_qpCore` bzw. `_bsCore`)
- `Labyrint-Quiz/js/labyrinth.js` (G3), `Labyrint-Quiz/index.html`, `Labyrint-Quiz/play.html`, `quizpfad/index.html`, `quizpfad/view.html` (G2: Cache-Bust `?v=` bei geänderten Skripten erhöhen/ergänzen)
- `Leiterspiel-quiz/js/leiterspiel.js` (G4)
- Plan, Datei-Map

**Vorgehen:**
1. TDD für M1: neue Tests in `tests/game-session.teamseat.test.js` (bestehende Tests nicht ändern): (a) nach erfolgreichem `claim` (Antwort mit `_rev: N`) liefert `check` für einen Stand mit `_rev < N`, der die eigene Id nicht in `takenTeams` hat, NICHT `'lost-seat'` (sondern den Zustand ohne Seat-Verlust, z. B. `'started'`); (b) ein Stand mit `_rev >= N` ohne eigene Id → `'lost-seat'` wie bisher; (c) Stand ohne `_rev` → Verhalten wie bisher (`'lost-seat'`); (d) `reconnect` setzt die Rev-Grenze nicht falsch (ein gespeicherter Platz aus einem älteren Laden wird weiter korrekt erkannt). Rot bestätigen, rot committen.
   *Hinweis (Orchestrator-Entscheidung 2026-12-16):* Zwei bestehende Tests („check: eigenes Team aus takenTeams entfernt (Kick) → lost-seat …“ und „ohne guard-Option: … lost-seat bleibt wirksam“) nutzten als Kick-Stand `GAME({ takenTeams: [0] })` mit Fixture-`_rev 1` – nach dem neuen Vertrag ein veralteter Stand. In genau diesen zwei Aufrufen (Erwartung `'lost-seat'`) ist der Kick-Stand jetzt `GAME({ takenTeams: [0], _rev: 3 })`; sonst keine bestehenden Tests geändert.
2. Implementieren: `claim` merkt sich die `_rev` des erfolgreichen Mutate-Ergebnisses je Code; `check` ignoriert für die Seat-Prüfung Stände mit `_rev` kleiner als diese Grenze; `forget`/`join` eines anderen Codes setzt die Grenze zurück. Guard-Abschnitt (`sgCreateGuard`/`sgMarkReset`) bleibt byte-gleich zu `js/session-guard.js`. Optional: `subscribe` verwirft Stände mit `_rev` kleiner als den zuletzt gelieferten (nur mit eigenem Test, Standard-Verhalten für Stände ohne `_rev` unverändert).
3. G1: Selector in QuizPfad und Schiffeversenken mit dem Kern-Objekt statt Wrapper.
4. G3: Labyrinth-Rückfall in `resetGameToSetup` mit `_labCore.save(cur, {code, withTakenTeams: true})` (bzw. Wrapper-Äquivalent).
5. G4: Leiterspiel-Lehrkraft: beim Wechsel zu `dice-order`/`playing` `takenTeams` einmal per `load` übernehmen und Teamliste (Punkt + ✕) bereits in `dice-order` anzeigen, falls die vorhandene Darstellung das ohne Umbau zulässt; sonst nur das Laden beim Wechsel.
6. G2: Cache-Bust-Parameter der in Phase 3 geänderten Spielskripte erhöhen bzw. ergänzen.

**Akzeptanzkriterien:**
- [x] Neue Tests zuerst rot committet (7d471f5), danach grün (8351d4e, 109/109); bestehende Tests unverändert bis auf die freigegebene Fixture-Korrektur (zwei Kick-Stände `_rev: 3`, Orchestrator-Entscheidung); `node tests/run-tests.js` grün.
- [x] Guard-Abschnitt byte-gleich zu `js/session-guard.js`.
- [x] Browser: Leiterspiel und QuizPfad – Beitritt in den ersten 30 s nach dem Laden der Schülerseite (Testserver mit SSE-Pufferung), Seat bleibt erhalten (≥ 60 s beobachtet); Kick und Reset funktionieren weiter.
- [x] G1–G4 umgesetzt (G4: Anzeige in dice-order begründet zurückgestellt, Laden beim Wechsel umgesetzt); Datei-Map aktualisiert.

**Tests:**
- `node --check`, Inline-Skripte parsen, `node tests/run-tests.js`.
- Testserver nach `tools/sync-testserver.ps1` (JS-Cache umgehen): Leiterspiel + QuizPfad T2/T3/T4/T5 + M1-Szenario; Labyrinth Reset; Schiffeversenken Spielwähler (G1).

**Übergabenotiz:**
- **Status ✗ (blockiert, Regel 9) – Widerspruch zwischen Spezifikation (Vorgehen 1a) und zwei bestehenden Tests.** Rot-Commit 7d471f5 (8 neue Tests in `tests/game-session.teamseat.test.js`, 3 rot: M1 (a), (b2), (e); 5 sichern bestehendes Verhalten: Kick mit neuerer `_rev`, Stand ohne `_rev`, `reconnect` + Kick, Grenze nach `join` zurückgesetzt, Guard läuft vor der Rev-Prüfung). Suite jetzt: 106 bestanden, 3 fehlgeschlagen (die 3 neuen roten). `js/game-session.js` **unverändert** (Implementierung zurückgenommen), G1–G4 **nicht** begonnen (STOPP).
- **Ursache:** Die Testhilfe `GAME()` in `tests/game-session.teamseat.test.js` setzt standardmäßig `_rev: 1`; `fakeServer(GAME())` antwortet auf den `claim` mit `rev: 2`. Zwei bestehende Tests prüfen danach mit `GAME({ takenTeams: [0] })` (also `_rev: 1`, eigene Id fehlt) und erwarten `'lost-seat'`: „check: eigenes Team aus takenTeams entfernt (Kick) → lost-seat …" (Zeile ~243) und „ohne guard-Option: check immer started …, lost-seat bleibt wirksam" (Zeile ~314). Genau dieser Fall – Stand mit `_rev 1 < N = 2` ohne eigene Id nach erfolgreichem `claim` – soll laut Vorgehen 1a NICHT `'lost-seat'` liefern. Die Eingabefolge ist identisch (im zweiten Test unterscheidet nur die fehlende Guard-Option), es gibt keine Regel, die beide Erwartungen erfüllt. Auch Varianten wurden verworfen: Grenze = `_baseRev` des Claims statt Antwort-`rev` erfüllt die alten Tests, wirkt aber im Realfall nicht (der verspätete Stand ist fast immer genau der Basisstand, z. B. der Start-Stand im SSE-Puffer); Grenze nur bis zum ersten Stand mit eigener Id scheitert am zweiten Test (dort wird vorher kein solcher Stand gesehen).
- **Inhaltliche Einschätzung:** Die `_rev: 1` der beiden alten Tests ist zufällige Fixture (vor dem Rev-Konzept geschrieben, Absicht „Kick → lost-seat"). Nach dem neuen Vertrag ist ein Stand mit `_rev 1` nach einem Claim mit `rev 2` per Definition veraltet. **Vorschlag (Freigabe durch Orchestrator/Betreiber nötig):** in genau diesen zwei Aufrufen den Kick-Stand realistisch machen, `GAME({ takenTeams: [0] })` → `GAME({ takenTeams: [0], _rev: 3 })` (Absicht bleibt, Test wird nicht schwächer). Gegenprobe außerhalb des Repos (Testkopie per `TEST_DIR`, nur diese zwei Stellen geändert, mit der Implementierung unten): **109 bestanden, 0 fehlgeschlagen**. Alternative ohne Teständerung: Schutz im Storage statt im Sitz (`subscribe` verwirft Stände mit `_rev` < zuletzt bekannter, auch durch `mutate` gesetzter Revision) – dann bleiben die roten Tests (a)/(b2)/(e) rot, weil sie `check` direkt prüfen, und DELETE + Neuanlage desselben Codes setzt `_rev` auf dem Server auf 0 zurück (`api.php` `$storedRev = 0`), was eine laufende Subscription blockieren würde; daher nicht empfohlen.
- **Orchestrator-Entscheidung 2026-12-16: Testvorgabe realistisch gemacht, Absicht Kick → lost-seat bleibt.** Vorschlag oben freigegeben: in den zwei genannten Aufrufen `GAME({ takenTeams: [0], _rev: 3 })`; Status ✗ → ◐, Arbeit fortgesetzt (Fortsetzung siehe unten).
- **Fertige Implementierung (damals nicht committet), Patch:** `C:\tmp\ap3fix1-m1-impl.patch` (~15 Zeilen in `gsCreateTeamSeat`, Guard-Abschnitt unberührt): `seatRev` = `_rev` des Stands, der den eigenen Platz belegt (gesetzt in `claim` aus dem Mutate-Ergebnis, in `reconnect` aus dem übergebenen Stand; nur Zahlen > 0); `check` gibt bei fehlender eigener Id `'started'` zurück, wenn `seatRev` und `gs._rev` Zahlen sind und `gs._rev < seatRev`; sonst `'lost-seat'` wie bisher. `join`, `forget` (also auch `lost-seat`) und gescheitertes `reconnect` setzen `seatRev = null`. Stände ohne `_rev` und Offline-Stände (kein Server-`_rev`) verhalten sich unverändert; Kick (`release`) und Reset erzeugen auf dem Server eine höhere `_rev` bzw. greifen über den Guard.
- **Optionaler `subscribe`-Rev-Dedup:** bewusst weggelassen – `api.php` setzt `_rev` beim Löschen + Neuanlegen desselben Codes zurück (neue Datei → `rev 1`), und lokale Stände (localStorage-Poll offline, Plain-Saves) tragen teils veraltete `_rev`; ein Dedup könnte echte Stände verwerfen.
- **Für die Fortsetzung (AP-3.fix1 erneut bzw. AP-3.fix2):** nach Freigabe die zwei Fixture-Stellen ändern, Patch anwenden, dann G1–G4 und Browser-Nachweise wie im AP. Datei-Map nicht geändert (keine Produktivdatei geändert).

---
- **Abschluss nach Freigabe (Status ☑):** Die zwei Testvorgaben geändert, Patch angewendet. **Grün-Commit 8351d4e:** 109 bestanden, 0 fehlgeschlagen (101 + 8 neue). Guard-Abschnitt byte-gleich zu `js/session-guard.js` (geprüft per `includes` nach `\r`-Entfernung). Rev-Dedup in `subscribe` bleibt weggelassen (siehe oben). **G1–G4: Commit ba6078f.**
  - **G1:** `gsCreateSelector({ storage: _qpCore })` in `quizpfad/js/quizpfad.js` und `storage: _bsCore` in `schiffeversenken/index.html`. Der Selector nutzt nur `setCode`/`getCode`/`generateCode`/`save`/`load`/`loadGamesRegistry`/`deleteGame`, die Signaturen sind gleich.
  - **G2:** `?v=2` für `../js/game-session.js` auf allen 11 Seiten der vier migrierten Spiele (QuizPfad index/view/board, Labyrinth index/play/board, Leiterspiel index/view, Schiffeversenken index/view/board), weil der Kern geändert wurde. Dazu `quizpfad.js?v=2`, `labyrinth.js?v=4`, `play.js?v=2`, `leiterspiel.js?v=8`, Schiffeversenken `shared.js?v=2`. **Regel für Phase 4/5:** Bei jeder Kern-Änderung die `?v=` von `game-session.js` auf allen Einbindungsseiten erhöhen. Neu eingebundene Seiten bekommen gleich `?v=`.
  - **G3:** Labyrinth `resetGameToSetup`-Rückfall: `_labCore.save(cur, { code, withTakenTeams: true })`.
  - **G4:** Leiterspiel-Lehrkraft: neue Funktion `refreshTakenTeams()` (lädt `takenTeams` einmal per `LsStorage.load` und ruft `refreshTeamConn`). Sie wird beim Klick „Spiel starten" (dice-order → playing) aufgerufen. **Punkt/✕ schon in dice-order anzeigen** ist zurückgestellt: Die Startreihen-Liste (`renderDiceOrderList`) hat ein eigenes Markup und wird während der Würfelanimation neu gezeichnet. Ein Kick dort wäre ein Umbau. Außerdem abonniert die Lehrkraft in einem neuen Spiel während dice-order nicht (Bestand).
- **Hinweise für AP-3.doc:** Den Vertrag `gsCreateTeamSeat` um die Rev-Grenze ergänzen (Kopfkommentar in `js/game-session.js`). Die Cache-Bust-Regel aus G2 in `docs/entwicklung.md` aufnehmen. G5–G7 aus AP-3.rev stehen noch aus (nur Doku bzw. späteres Sicherheits-AP).
- **Hinweise für Phase 4/5:**
  - **Risiko-Quiz (AP-5.3/5.4)** bekommt den Rev-Schutz automatisch, weil es `gsCreateTeamSeat` nutzt. Voraussetzung: Der Storage liefert `_rev` im `mutate`-Ergebnis und in den SSE-/Poll-Ständen. Bei `StorageManager` (M3, eigener Code) prüfen, dass `_rev` nicht gestrippt wird.
  - **Roster (`gsCreateRoster`, AP-4.1)** hat dasselbe Muster: `isKicked(gs, id)` würde bei einem verspäteten Stand von vor dem eigenen `join` „gekickt" melden. Empfehlung: dieselbe Rev-Grenze (`_rev` des `join`-Mutate-Ergebnisses) mit eigenen Tests von Anfang an einbauen. Achtung: Die Roster-Spiele sind viewer-gefiltert. Der Filter in `api.php` gibt `_rev` mit durch (Feld wird nicht entfernt), bitte im AP verifizieren.

---

### AP-3.doc: Dokumentation Phase 3

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-3.rev

**Ziel & Kontext:**
`docs/spiele/quizpfad.md`, `labyrinth.md`, `leiterspiel.md`; `docs/architektur.md`
§7-Tabelle; CLAUDE.md → „Exklusiver Team-Beitritt" (Referenz-Implementierung
jetzt `js/game-session.js` → `gsCreateTeamSeat`, Codebeispiele auf Kern-Aufrufe
kürzen); Datei-Map. Danach Merge, Push, ZIP.

**Akzeptanzkriterien:**
- [x] Doku und CLAUDE.md beschreiben den neuen Stand; Datei-Map aktuell.

- [x] Orchestrator: Merge `sv-phase-3` → `main`, Push, ZIP.

**Tests:**
- entfällt; Links prüfen.

**Übergabenotiz:**
- Commit 085a804. `docs/architektur.md` §7: Storage-Tabelle (Kern + Wrapper für Leiterspiel/QuizPfad/Labyrinth), Kern-Stand (Phase 2+3, `_bsCore/_qpCore/_labCore/_lsCore`), neue Absätze **Rev-Grenze in `gsCreateTeamSeat`**, **resetCount-Falle**, **Cache-Bust** (`game-session.js?v=2`). `docs/spiele/quizpfad.md`, `labyrinth.md`, `leiterspiel.md`: Abschnitt „Aufbau über den gemeinsamen Kern“ (Storage/Spielwähler/Team-Beitritt), Verhaltensdeltas inkl. G7, QuizPfad-`resetCount`-Fix, Labyrinth-`play.html`-Fix, Leiterspiel exklusiver Beitritt (`ls_myteam_<CODE>`, Kick, `withTakenTeams`), Bekannte Einschränkungen (G4-Rest, G5, G6; Labyrinth-Badge). `docs/entwicklung.md`: Cache-Bust-Regel. `CLAUDE.md`: Projektbaum-Kommentare (`game-session.js`, `session-guard.js`), Abschnitt „Exklusiver Team-Beitritt“ auf Kern-Aufrufe gekürzt (CSS-Klassen bleiben), Leiterspiel-Eintrag, Tabelle Spielverwaltung (Labyrinth), Guard-Stand-Hinweis (nur Risiko-Quiz bindet noch `session-guard.js`).
- Datei-Map (außerhalb des Repos) war durch die APs schon aktuell; korrigiert: QuizPfad-Selector `storage:_qpCore` (G1). Rev-Grenze steht bereits im Kopfkommentar von `js/game-session.js`.
- `node tests/run-tests.js` 109/109; Relativlinks/Anker der geänderten Docs per Skript geprüft (keine fehlenden Ziele). Offen: Merge nach `main`, Push, ZIP (Orchestrator).
---

### Phase 4: Roster-Spiele (Just One, Insider, Hochstapler)

### AP-4.1: Roster-Baustein `gsCreateRoster`

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-3.doc

**Ziel & Kontext:**
Offenes Spieler-Roster nach Abschnitt 4.5. Vorbild: Beitritt/Kick in
`just-one/js/play.js` und `just-one/js/game.js` (Grep `getOrCreatePlayerId`,
`jo_playerId_`, `players`, `turnOrder`). Format der playerId und der
`players[]`-Einträge exakt übernehmen. TDD.

**Betroffene Dateien:**
- `tests/game-session.roster.test.js` (neu), `js/game-session.js` (ändern)

**Vorgehen:**
Tests (rot, committen): `playerId` stabil pro Code und localStorage-Schlüssel;
`join` fügt Spieler per `mutate` hinzu und setzt `setViewerId`; doppelter `join`
derselben Id erzeugt keinen zweiten Eintrag; `kick` entfernt aus `players` und
`turnOrder`; `isKicked` nur bei vorhandenem `players`-Array. Dann implementieren.

**Hinweis aus AP-3.fix1:** `isKicked` des Rosters hat dieselbe Schwachstelle wie M1 (verspätet zugestellter Altstand ohne eigene Id wirkt wie Kick). Dieselbe Rev-Grenze einbauen: `_rev` aus dem `join`-Ergebnis merken, Stände mit kleinerer `_rev` lösen keinen Kick aus; eigene Tests (TDD). Der Viewer-Filter in `api.php` lässt `_rev` im Stand.

**Akzeptanzkriterien:**
- [x] Kern-Tests grün (141/141; 109 bisherige + 32 neue); Datei-Map ergänzt.
- [x] Rev-Grenze für `isKicked` mit eigenen Tests (Hinweis AP-3.fix1); `api.php`-Viewer-Filter lässt `_rev` im Stand (geprüft: `filterJoState`/`filterInsiderState`/`filterHsState` entfernen nur `secretWord`/`insiderId` bzw. reduzieren `impostorIds`).
- [x] Guard-Abschnitt byte-gleich zu `js/session-guard.js`; keine Spielseite geändert.

**Tests:**
- `node tests/run-tests.js`.

**Übergabenotiz:**
- **Commits:** Rot ca32b06 (`tests/game-session.roster.test.js`, 32 neue Tests: 109 bestanden, 32 fehlgeschlagen). Grün 77516f6 (`gsCreateRoster` am Ende von `js/game-session.js`, Kopfkommentar nachgezogen): 141 bestanden, 0 fehlgeschlagen. Im Grün-Commit eine Zeile der neuen Testdatei angepasst: Der Vergleich der onKick-Beobachtung lief über Arrays aus dem vm-Kontext (anderer Realm → `deepStrictEqual` scheitert am Prototyp). Jetzt `plain(seen)` wie in den übrigen Kern-Tests. Erwartung und Vertrag unverändert. Bestehende Testdateien unverändert. Mutationsprobe: Rev-Prüfung in `isKicked` entfernt → 3 Roster-Tests rot.
- **API `gsCreateRoster(cfg)`** (Function Declaration, global):
  - Pflicht: `storage` (Objekt mit `mutate(fn,{code})`, also das **Kern-Objekt** aus `gsCreateStorage`, nicht der Spiel-Wrapper mit `mutate(fn,tries)`; sonst Error `gsCreateRoster: storage …`), `idKey` (Funktion `code => Schlüssel`, sonst Error `gsCreateRoster: idKey …`). `setViewerId` wird genutzt, wenn vorhanden.
  - Optional: `turnOrder` (Standard `true`; `false` → `kick` fasst `turnOrder`/`currentTurnIdx` nicht an), `onJoin(draft, id, name)` (nur beim Neueintrag, im selben mutate), `onKick(draft, id)` (nach dem Entfernen aus players/turnOrder, im selben mutate).
  - `playerId(code)` → String. Vorhandene Id unter `idKey(CODE)` oder neue im heutigen Format `'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 8)` (wird gespeichert). Code wird zu Großbuchstaben normalisiert.
  - `saved(code)` → Id oder `null` (legt nichts an; für `setViewerId` vor dem ersten `load` in `enterCode`).
  - `join(code, name)` → `Promise<Stand|null>`. Ruft `setViewerId(Id)` VOR dem Laden. mutate: `players` anlegen, falls kein Array; Id schon da → unverändert speichern (Re-Join, wie heute: kein Abbruch, also ein POST); sonst `push({id, name, joinedAt: ISO})` + `onJoin`. Erfolg → `me()` = Id, Rev-Grenze = `_rev` des Ergebnisses. `null` bei fehlendem Spiel, HTTP-/Netzfehler, zu vielen Konflikten (Viewer-Id bleibt gesetzt, wie heute). Der Name wird nicht verändert: `trim().slice(0,30)` macht das Spiel vorher, die Klemmung der `sanitize`-Hook.
  - `kick(code, playerId)` → `Promise<Stand|null>`. mutate: `players -= id`; bei `turnOrder`: `turnOrder = (turnOrder||[]).filter(…)` (legt wie heute `[]` an) und `currentTurnIdx >= turnOrder.length → 0`; dann `onKick`.
  - `reconnect(code, gs)` → Id oder `null`. Gespeicherte Id in `gs.players` → `me()`, `setViewerId(Id)`, Rev-Grenze = `gs._rev`. Sonst (auch ohne `players`-Array) `setViewerId(null)`, Schlüssel löschen (wie `enterCode`), `null`.
  - `isKicked(gs, id?)` → bool. `id` Standard = `me()`. Keine Id, kein Stand oder kein `players`-Array → `false`. Id in players → `false`. Für die EIGENE Id: Stand mit Zahl-`_rev` < Rev-Grenze → `false` (verspäteter Altstand). Sonst `true`. Keine Seiteneffekte (anders als `seat.check`): Das Spiel ruft danach selbst `forget` + UI.
  - `forget(code)` → Schlüssel löschen, `me()` = null, Grenze weg, `setViewerId(null)` (= Kern von `handleKicked`). `me()` → eigene Id oder null. `join`/`reconnect` mit anderem Code setzen `me()` und Grenze zurück.
- **Optionen je Spiel (AP-4.2–4.4):**
  - Just One: `gsCreateRoster({ storage: _joCore, idKey: c => 'jo_playerId_' + c, onKick: (d, id) => { if (d.currentRound) { if (d.currentRound.guesserId === id) d.currentRound = null; else { delete d.currentRound.clues[id]; d.currentRound.struckIds = (d.currentRound.struckIds || []).filter(x => x !== id); } } } })` (Rest aus `kickPlayer` in `just-one/js/game.js`).
  - Insider: `idKey: c => 'in_playerId_' + c`, `onJoin: (d, id) => { if (d.phase === 'playing' && Array.isArray(d.turnOrder)) d.turnOrder.push(id); }`, `onKick` = currentRound-Teil aus `kickPlayer` (master/insider → Runde null, sonst votes/runoffIds).
  - Hochstapler: `idKey: c => 'hs_playerId_' + c`, **`turnOrder: false`** (heute kein turnOrder-Feld, kickPlayer legt keins an), `onKick` = currentRound-Teil (impostorIds/speakOrder/votes/runoffIds).
- **Hinweise für AP-4.2–4.4:**
  - Ablauf Schülergerät: `enterCode`: `const sid = roster.saved(c); if (sid) core.setViewerId(sid);` → `load` → `roster.reconnect(c, state)` (Id oder null → Namensscreen). `submitName`: `myPlayerId = roster.playerId(code)` ist nicht mehr nötig, `roster.join(code, name)` liefert den Stand und `roster.me()`. `onRemoteUpdate`: `if (roster.isKicked(state)) { handleKicked(); return; }`, in `handleKicked` `roster.forget(code)` statt der drei Zeilen `removeItem`/`myPlayerId = null`/`setViewerId(null)`. Lehrkraft: `kickPlayer(id)` → `roster.kick(code, id)` und danach wie heute `gameState = ns; onGameStateUpdate(ns)` bzw. Rendern.
  - Die Lehrkraft-Instanz ruft nie `join`/`reconnect`, daher bleibt die Viewer-Id dort ungesetzt (ungefilterter Stand, wie heute).
  - Der Rev-Schutz greift nur, wenn `sanitize`/`deserialize` `_rev` im Stand lassen (`_sanitizeState` tut das).
  - Bei Kern-Änderungen (dieses AP ändert den Kern): `game-session.js?v=` auf allen Einbindungsseiten erhöhen (Regel aus AP-3.fix1 G2). Bisher eingebundene Seiten (QuizPfad, Labyrinth, Leiterspiel, Schiffeversenken) nutzen `gsCreateRoster` nicht. Ein Cache-Bust dort ist daher nicht zwingend. Die Roster-Seiten bekommen bei ihrer Einbindung gleich einen neuen `?v=` (z. B. `?v=3`).
  - Grenzfall (wie beim Team-Sitz): Löschen + Neuanlegen desselben Codes setzt `_rev` auf dem Server zurück; bis die neue `_rev` die Grenze erreicht, gilt ein Stand ohne eigene Id nicht als Kick. In der Praxis selten (Code-Kollision), nur vermerkt.
- Kein Browser-Test (Kern-AP, keine Seite geändert); `api.php` unverändert.

---

### AP-4.2: Just One auf den Kern

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-4.1

**Ziel & Kontext:**
`JoStorage` (`just-one/js/shared.js`) → Kern + Wrapper mit `viewerFilter:true`,
`sanitize: _joSanitizeState` (heutiges `_sanitizeState` unverändert, inkl.
`clues: [] → {}`), `mutate(fn, tries)`-Signatur (code aus `setCode`).
Spielwähler in `just-one/js/game.js` → `gsCreateSelector`; Beitritt/Kick in
`just-one/js/play.js` / `game.js` → `gsCreateRoster` (`idKey: c=>'jo_playerId_'+c`).
`board.html` nutzt `setViewerId('*')` – unverändert lassen.

**Betroffene Dateien:**
- `just-one/js/shared.js`, `just-one/js/game.js`, `just-one/js/play.js`, `just-one/index.html`, `just-one/view.html`, `just-one/board.html` (Script-Einbindung)

**Hinweis aus AP-1.rev:** `expiryHint: false` (Roster-Spiele zeigen keinen Ablaufhinweis, Review M5); `sseRetryMs: 0` (M2); Polling-Fallback gezielt prüfen: Timer, Eingabefelder, Rater-Ansicht (M6).

**Akzeptanzkriterien:**
- [x] T1 (Lobby), T3 (Kick aus Roster), T5, T6, T7, T8 bestanden.
- [x] Viewer-Filter: Rater-Gerät und Tafel sehen das Geheimwort NICHT, Hinweisgeber sehen es (Netzwerk-Tab: Antwort von `?f=jo-game` und SSE prüfen).
- [x] Eine komplette Runde (Hinweise, Duplikat-Streichung, Raten) läuft wie vorher.
- [x] Kern-Tests grün (141/141); Datei-Map aktualisiert.

**Tests:**
- `node --check`, Inline-Skripte parsen, Klickpfade oben.

**Übergabenotiz:**
- **Commit ffeefc3.** Geändert: `just-one/js/shared.js` (158 → 55 Z.), `just-one/js/game.js` (Spielwähler + `kickPlayer`), `just-one/js/play.js` (Beitritt/Reconnect/Kick-Erkennung), `just-one/index.html`, `view.html`, `board.html` (Einbindung). Kern, Tests, `api.php`, `board.js` unverändert (`board.js` ruft weiter `JoStorage.setViewerId('*')`).
- **`shared.js`:** `_joSanitizeState` (Namen klemmen, `clues: [] → {}`, unverändert aus `_sanitizeState`) + `const _joCore = gsCreateStorage({ apiPrefix:'jo-', lsKey:c=>'jo_gs_'+c, lsScanPrefix:'jo_gs_', sanitize:_joSanitizeState, viewerFilter:true, sseRetryMs:0, defaultTitle:'Spiel' })` + `JoStorage`-Wrapper (12 Z.): `setCode, getCode, setViewerId, generateCode, checkServer, _sanitizeState, save(gs), load, loadGamesRegistry, deleteGame, mutate(fn, tries)` (→ `_joCore.mutate(fn,{tries})`, Code aus `setCode`), `subscribe`. Keine fetch-/EventSource-Logik mehr in der Datei. **Für AP-4.3/4.4:** `_joCore` ist ein globales `const` in `shared.js` und aus `game.js`/`play.js` direkt nutzbar (gleiche Lexical-Scope-Ebene, kein `window.`).
- **`game.js`:** `const selector = gsCreateSelector({ storage:_joCore, defaultTitle:'Spiel', expiryHint:false, statusLabels:{lobby:'🕓 Warteraum',playing:'🟢 Läuft',finished:'🏁 Beendet'}, dateOptions:{day,month,hour,minute (ohne Jahr)}, createSkeleton, onCreated, onEnter, onReset })`. `createSkeleton` setzt `gameState` (wie vorher vor dem Speichern) und liefert denselben Stand; `onCreated` = Setup-Screen + `renderRoundsRow` + Inline-Banner; `onEnter` = der bisherige `_gsEnter`-Rumpf (lobby/playing/finished/setup); `onReset` beendet `gameSub`. Keine `bannerStyle`/`renderBanner`-Optionen nötig: Just One zeigt kein `#code-banner`, nur den Inline-Banner im Setup (`showCodeBannerInline`, unverändert); `resetToSelector` entfernt ein evtl. `#code-banner` nur, falls vorhanden. Öffentliche Namen bleiben Function Declarations (`showGameSelector`, `joinAsStudent`, `createNewGame`, `_gsEnter`, `_gsDelete`, `resetToSelector`) + `window._gsEnter/_gsDelete`. `const roster = gsCreateRoster({ storage:_joCore, idKey:c=>'jo_playerId_'+c, onKick })` mit dem currentRound-Teil aus `kickPlayer` (Rater:in → `currentRound=null`, sonst `clues[id]` + `struckIds`); `kickPlayer` = `roster.kick(JoStorage.getCode(), id)` + `gameState = ns; onGameStateUpdate(ns)` wie vorher.
- **`play.js`:** eigener `const roster = gsCreateRoster({ storage:_joCore, idKey })` (`getOrCreatePlayerId` entfernt). `enterCode`: `roster.saved(c)` → `setViewerId` VOR dem `load` → `roster.reconnect(c, state)` (Id oder `null` → Namensscreen, Schlüssel gelöscht). `submitName`: `myPlayerId = roster.playerId(code)` bleibt (gleiche Id, hält das Verhalten bei Fehlschlag identisch), `roster.join(code, name)` liefert den Stand. `onRemoteUpdate`: `myPlayerId && roster.isKicked(state)` → `handleKicked` mit `roster.forget(code)`. Meldungen, 2000-ms-Verzögerung, Schlüssel `jo_playerId_<CODE>`, `playerId`-Format unverändert.
- **Einbindung/Cache-Bust:** auf allen drei Seiten `../js/game-session.js?v=3` vor `js/shared.js?v=2`; `game.js?v=2` (index), `play.js?v=2` (view); `board.js` unverändert. `session-guard.js` war auf diesen Seiten nicht eingebunden (offenes Roster, kein Guard).
- **Verhaltensabweichungen (verhaltensneutral/verbessernd):** (1) Im Polling-Fallback ruft der Kern `cb` nur bei geändertem Inhalt auf; der alte `JoStorage.subscribe` rief es jede Sekunde auf (gemessen: 1 Aufruf in 4,5 s statt ~5, Eingabefeld/Re-Render bleiben dadurch zwischen Änderungen stabil, M6). (2) `mutate` liefert online das sanitierte Ergebnis wie vorher; offline wie vorher den Draft. (3) Karten sortiert nach `updatedAt||createdAt` (Registry hat immer `updatedAt`). (4) `deleteGame` schreibt den Code groß. (5) `isKicked` hat die Rev-Grenze (Altstand von vor dem eigenen `join` gilt nicht als Kick).
- **Tests:** `node --check` shared/game/play ok; Inline-Skripte index 1/1, view 1/1, board 1/1 parsen; `node tests/run-tests.js` 141/141. Browser siehe Testprotokoll.
- **Testumgebung / Fallstricke für AP-4.3/4.4:** (a) Mehrere Schülergeräte brauchen getrennte localStorage-Bereiche: `localhost`, `127.0.0.1` und **`s2.localhost:8080`** (Chromium löst `*.localhost` auf Loopback auf, Apache liefert denselben Inhalt) – ein dritter Origin reicht für drei Spieler:innen plus Tafel. (b) Der Testserver puffert SSE: Änderungen kommen erst nach ~20–30 s (Stream-Ende/Reconnect) an; für schnelle Prüfungen den Stand per `_gsEnter(code)`/Reload laden oder `fetch('/spiele-test/api.php?f=jo-game&code=…&playerId=…')` benutzen. Der Rater-SSE-Test hat trotzdem alle gepufferten Nachrichten geprüft (kein Geheimwort). (c) Testserver hat keine Begriffe: `localStorage.setItem('jo_wordlists', …)` im Lehrkraft-Tab (nur Testdaten, danach löschen) und Seite neu laden. (d) Ein Node-Static-Server, der `api.php` mit 404 beantwortet, simuliert **nicht** „offline“: `checkServer()` ist dann `true` (HEAD wirft nicht), Beitritt schlägt wie schon vor der Migration fehl. Echtes Offline: Static-Server, der die Verbindung bei `api.php` abbricht (`socket.destroy()`) – so getestet (Port 8098, danach gestoppt). `file://` lässt sich im Browser-Pane nicht fernsteuern. (e) `wordlist-shared.js` bleibt unverändert; Insider/Hochstapler binden es und `vote-shared.js` weiter wie bisher ein.
- **Hinweise für AP-4.3/4.4:** Roster-Optionen laut Übergabenotiz AP-4.1 (Insider `onJoin` + `onKick`, Hochstapler `turnOrder:false`); jeweils eigenes `_inCore`/`_hsCore` mit `sseRetryMs:0`, `viewerFilter:true`, `expiryHint:false`, `dateOptions` ohne Jahr nur, falls deren Spielwähler heute ohne Jahr formatiert (prüfen!). `game-session.js?v=3` und gleiche Reihenfolge (Kern vor `shared.js`). Der Server schützt bei Insider/Hochstapler zusätzlich Geheimfelder beim POST (`protectSecretRoundFields`) – Viewer-Filter weiter mit denselben Kern-Optionen prüfen (Netzwerkantwort Insider: `secretWord` nur für Insider/Master; Hochstapler: `impostorIds`).

---

### AP-4.3: Insider auf den Kern

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-4.2

**Ziel & Kontext:**
Wie AP-4.2 für `insider/` (`InStorage`, Prefix `in-`, `in_gs_`, `in_playerId_`).
Server schützt `secretWord`/`insiderId` – Abstimmung per `mutate` muss weiter
funktionieren.

**Betroffene Dateien:**
- `insider/js/shared.js`, `insider/js/game.js`, `insider/js/play.js`, `insider/index.html`, `insider/view.html`, `insider/board.html`

**Akzeptanzkriterien:**
- [x] Wie AP-4.2 (T1, T3, T5, T6, T7, T8 bestanden; Viewer-Filter; komplette Runde; Kern-Tests 141/141; Datei-Map aktualisiert); zusätzlich: Abstimmung inkl. Stichwahl schließt korrekt, Insider-Id bleibt für Nicht-Lehrkraft-Geräte verborgen (siehe Testprotokoll).

**Tests:**
- wie AP-4.2.

**Übergabenotiz:**
- **Commit e5a9729.** Geändert: `insider/js/shared.js` (154 → 51 Z.), `insider/js/game.js` (Spielwähler + `kickPlayer`), `insider/js/play.js` (Beitritt/Reconnect/Kick-Erkennung), `insider/index.html`, `view.html`, `board.html` (Einbindung). Kern, Tests, `api.php`, `board.js`, `vote-shared.js`, `round-shared.js` unverändert (Hochstapler bindet `vote-shared.js` weiter ungeändert ein, daher kein Hochstapler-Mittest nötig).
- **`shared.js`:** `_inSanitizeState` (unverändert aus `_sanitizeState`: Namen klemmen, `currentRound.votes: [] → {}`) + `const _inCore = gsCreateStorage({ apiPrefix:'in-', lsKey:c=>'in_gs_'+c, lsScanPrefix:'in_gs_', sanitize:_inSanitizeState, viewerFilter:true, sseRetryMs:0, defaultTitle:'Spiel' })` + `InStorage`-Wrapper (12 Z., Signaturen wie bisher inkl. `_sanitizeState`, `mutate(fn, tries)`). Globales `const _inCore` aus `game.js`/`play.js` nutzbar.
- **`game.js`:** `selector = gsCreateSelector({ storage:_inCore, defaultTitle:'Spiel', expiryHint:false, statusLabels lobby/playing/finished, dateOptions ohne Jahr (heutiges Insider-Format ist ohne Jahr, geprüft), createSkeleton (Insider-Feldsatz: `settings.timerSec`, `results`, `roundHistory`), onCreated, onEnter, onReset })`; öffentliche Namen bleiben Function Declarations. `roster = gsCreateRoster({ storage:_inCore, idKey:c=>'in_playerId_'+c, onKick })` mit dem currentRound-Teil aus `kickPlayer` (Master/Insider → `currentRound=null`, sonst `votes`/`runoffIds` bereinigen); `kickPlayer` = `roster.kick(InStorage.getCode(), id)` + `gameState = ns; onGameStateUpdate(ns)`.
- **`play.js`:** eigener `roster` mit `onJoin: (d,id) => { if (d.phase==='playing' && Array.isArray(d.turnOrder)) d.turnOrder.push(id); }` (Späteinsteiger:innen ans Ende der Master-Rotation, wie bisher im selben mutate). `enterCode`: `roster.saved` → `setViewerId` vor dem `load` → `roster.reconnect`; `submitName`: `roster.playerId` + `roster.join`; `onRemoteUpdate`: `myPlayerId && roster.isKicked(state)`; `handleKicked`: `roster.forget(code)`. `submitVote` (mutate + `vtCloseVote`) unverändert.
- **Einbindung/Cache-Bust:** `../js/game-session.js?v=3` vor `js/shared.js?v=2` auf index/view/board; `game.js?v=2`, `play.js?v=2`. `session-guard.js` war auf diesen Seiten nicht eingebunden.
- **Verhaltensabweichungen:** wie AP-4.2: (1) Polling-Fallback ruft `cb` nur bei Inhaltsänderung; (2) Karten nach `updatedAt||createdAt` (Registry hat immer `updatedAt`); (3) `deleteGame` schreibt den Code groß; (4) `isKicked` mit Rev-Grenze.
- **Testumgebung/Fallstricke für AP-4.4:** (a) Vier Schülergeräte plus Lehrkraft plus Tafel gehen mit Origins `localhost`, `127.0.0.1`, `s2.localhost:8080`, `s3.localhost:8080`, `s4.localhost:8080` (alle `*.localhost` lösen auf Loopback auf; getrennte localStorage-Bereiche). Die Lehrkraft nutzt `in_playerId_` nie, daher dürfen Lehrkraft und Tafel denselben Origin teilen. (b) Testserver puffert SSE (Änderungen nach ~20–30 s), für schnelle Prüfungen `window.fetch`/`mutate` direkt oder Reload benutzen; die Schülerfunktionen (`submitVote(id)`, `submitName()`) sind global aufrufbar. (c) Begriffe: `localStorage.jo_wordlists` im Lehrkraft-Tab, Format `{categories:[{id,name,subcategories:[{id,name,words:['Hund',…]}]}]}` (Wörter sind **Strings**; Objekte erzeugen `secretWord:{id,word}` und eine kaputte Anzeige). (d) **Geheimfeld-Schutz beim Wiederanlegen einer Runde:** `protectSecretRoundFields` stellt `secretWord`/`insiderId` (bei Hochstapler `impostorIds`) wieder her, solange `currentRound.num` gleich bleibt. Wer in Tests die Runde per Skript „neu zieht“ ohne `roundsPlayed` zu erhöhen, bekommt das alte Geheimwort zurück (kein Fehler, gewollt). (e) Testserver-Log: gelegentlich HTTP 500 auf einem POST, wenn SSE-Streams das 30-s-Ausführungslimit (`api.php` Z. 167) erreichen; ein einzelner `mutate` lieferte deswegen einmal `null` (nicht reproduzierbar, 12 Wiederholungen ohne Fehler). Vermutlich Testserver-Artefakt (PHP-Fataler am Stream-Ende), `api.php` nicht angefasst. (f) Echtes Offline: Node-Static-Server `scratchpad/static-offline.js` (bricht `api.php` per `socket.destroy()` ab), Port 8099, danach per eigener PID gestoppt.
- **Tests:** `node --check` shared/game/play ok; Inline-Skripte index 1/1, view 1/1, board 1/1; `node tests/run-tests.js` 141/141. Browser siehe Testprotokoll.

---

### AP-4.4: Hochstapler auf den Kern

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-4.3

**Ziel & Kontext:**
Wie AP-4.3 für `hochstapler/` (`HsStorage`, Prefix `hs-`, `hs_gs_`,
`hs_playerId_`; geschützt `secretWord`/`impostorIds`).

**Betroffene Dateien:**
- `hochstapler/js/shared.js`, `hochstapler/js/game.js`, `hochstapler/js/play.js`, `hochstapler/index.html`, `hochstapler/view.html`, `hochstapler/board.html`

**Akzeptanzkriterien:**
- [x] Wie AP-4.3 (T1, T3, T5, T6, T7, T8 bestanden; Viewer-Filter; komplette Runde; Kern-Tests 141/141; Datei-Map aktualisiert); zusätzlich: Hochstapler sieht kein Wort, bei 2 Hochstaplern kennt keiner den anderen (Netzwerkantwort `?f=hs-game&playerId=…` geprüft).
- [x] Phasen-Integrationstest: Kurzdurchlauf aller drei Roster-Spiele (Spielwähler: erstellen, Registry, Löschen) + Smoke der Team-Spiele (siehe Testprotokoll; T3/T5 der Team-Spiele nicht erneut gelaufen, deren Dateien und der Kern blieben unverändert).

**Tests:**
- wie AP-4.2 + Phasen-Integrationstest.

**Übergabenotiz:**
- **Commit 6b9630a.** Geändert: `hochstapler/js/shared.js` (154 → 51 Z.), `hochstapler/js/game.js` (Spielwähler + `kickPlayer`), `hochstapler/js/play.js` (Beitritt/Reconnect/Kick-Erkennung), `hochstapler/index.html`, `view.html`, `board.html` (Einbindung). Kern, Tests, `api.php`, `board.js`, `insider/js/vote-shared.js` unverändert.
- **`shared.js`:** `_hsSanitizeState` (unverändert: Namen klemmen, `currentRound.votes: [] → {}`) + `const _hsCore = gsCreateStorage({ apiPrefix:'hs-', lsKey:c=>'hs_gs_'+c, lsScanPrefix:'hs_gs_', sanitize:_hsSanitizeState, viewerFilter:true, sseRetryMs:0, defaultTitle:'Spiel' })` + `HsStorage`-Wrapper (12 Z., Signaturen wie bisher). Globales `const _hsCore` aus `game.js`/`play.js` nutzbar.
- **`game.js`:** `selector = gsCreateSelector({ storage:_hsCore, defaultTitle:'Spiel', expiryHint:false, statusLabels lobby/playing/finished, dateOptions ohne Jahr, createSkeleton (ohne `turnOrder`, `settings:{hintRounds:2,twoImpostors:false}`, `results:{honest,impostor}`), onCreated, onEnter, onReset })`. `roster = gsCreateRoster({ storage:_hsCore, idKey:c=>'hs_playerId_'+c, turnOrder:false, onKick })` mit dem currentRound-Teil aus `kickPlayer` (impostorIds/speakOrder/votes/runoffIds; kein Hochstapler mehr → Runde `null`).
- **`play.js`:** eigener `roster` (`turnOrder:false`, kein `onJoin`). `enterCode`: `roster.saved` → `setViewerId` vor dem `load` → `roster.reconnect`; `submitName`: `roster.playerId` + `roster.join`; `onRemoteUpdate`: `myPlayerId && roster.isKicked(state)`; `handleKicked`: `roster.forget(code)`. `submitVote` unverändert.
- **Einbindung/Cache-Bust:** `../js/game-session.js?v=3` vor `js/shared.js?v=2` auf index/view/board; `game.js?v=2`, `play.js?v=2`. `session-guard.js` war dort nicht eingebunden.
- **Verhaltensabweichungen:** wie AP-4.2/4.3: (1) Polling-Fallback ruft `cb` nur bei Inhaltsänderung; (2) Karten nach `updatedAt||createdAt`; (3) `deleteGame` schreibt den Code groß; (4) `isKicked` mit Rev-Grenze.
- **Vorbestehender Befund (nicht Teil dieses APs, unverändert gelassen):** Wird bei **2 Hochstaplern** einer von ihnen per `kickPlayer` entfernt, filtert `onKick` ihn zwar aus `impostorIds`, aber `protectSecretRoundFields` (`api.php`, gleiche `currentRound.num`) stellt `impostorIds` beim POST aus dem gespeicherten Stand wieder her. Folge: der gekickte Hochstapler bleibt als „Geist“ in `impostorIds` (`speakOrder`, `votes`, `players` sind bereinigt, die Runde läuft weiter); verhält sich vor der Migration identisch (gleicher mutate-Pfad). Wird der EINZIGE Hochstapler gekickt, wird `currentRound = null` gesetzt (der Schutz greift dann nicht). Vorschlag für AP-4.rev/Korrektur: Server erlaubt Entfernen aus `impostorIds` für Lehrkraft-Saves oder die Lehrkraft setzt die Runde bei Hochstapler-Kick zurück.
- **Testumgebung/Fallstricke für AP-4.rev/4.doc:** (a) 5 Schülerorigins plus Lehrkraft/Tafel: `127.0.0.1`, `s2/s3/s4/s5.localhost:8080`; Lehrkraft und Tafel teilen `localhost`. (b) SSE puffert (~20–30 s); schnelle Prüfungen per `fetch('../api.php?f=hs-game&code=…&playerId=…')`, die Schülerfunktionen `submitCode()`, `submitName()`, `submitVote(id)` und Lehrkraft-Funktionen `proceedToCategories/selectAllSubcats/proceedToLobby/startGame/beginNextRound/startHinting/nextHintRound/openVote/resolveVote/lastChanceResolve/kickPlayer` sind global aufrufbar (Lehrkraft vorher `gameState = await HsStorage.load(code)`, weil die Lehrkraft-SSE gepuffert ist). (c) Begriffe: `localStorage.jo_wordlists` im Lehrkraft-Tab (Wörter als Strings). (d) Zwei Hochstapler: Setup-Schalter `setTwoImpostors(true)` (ab 5 Spieler:innen wirksam). (e) Echtes Offline: `scratchpad/static-offline.js` (bricht `api.php` ab), Port 8096, per eigener PID gestoppt; die dabei geloggten `ERR_EMPTY_RESPONSE` sind erwartet.
- **Tests:** `node --check` shared/game/play ok; Inline-Skripte index 1/1, view 1/1, board 1/1 parsen; `node tests/run-tests.js` 141/141. Browser siehe Testprotokoll.

---

### AP-4.rev: Unabhängiges Review Phase 4

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-4.1 … AP-4.4

**Ziel & Kontext:**
Wie AP-2.rev für Diff `main..sv-phase-4`. Schwerpunkt Sicherheit: `playerId` an
jeder GET-/SSE-/POST-URL; kein Pfad, über den ein gefiltertes Gerät einen
ungefilterten Stand erhält; `_sanitizeState`-Verhalten identisch. Nur lesend.

**Akzeptanzkriterien:**
- [x] Alle APs geprüft, Befunde dokumentiert, keine Datei verändert.

**Tests:**
- entfällt.

**Übergabenotiz:**
(Orchestrator, aus dem Bericht des Opus-Review-Agenten, 2026-12-16; nur lesend.) 141/141, `node --check` + Inline-Parse aller 9 Roster-Seiten ok. Keine Regression: jeder GET/SSE/POST/Poll eines beigetretenen Geräts trägt `playerId`, Tafel `'*'` vor dem ersten Laden, Wrapper verhaltensgleich, `vote-shared.js`/`api.php`/`board.js` unverändert, AP-4.1 hat am Kern nur `gsCreateRoster` angehängt. Browser-Kurzmatrix Just One/Insider/Hochstapler bestanden (Filter je Rolle, Geheimfeld-Schutz bei Schüler-`mutate`, Kick, F5, Löschen, 3 parallele Beitritte, Kick während Abstimmung).
- **Kritisch:** keine.
- **M1 (mittel, Altbefund):** `enterCode` in `just-one/js/play.js`, `insider/js/play.js`, `hochstapler/js/play.js` lädt ohne gespeicherte Id ungefiltert (Geheimwort im Speicher vor dem Beitritt). → AP-4.fix1: `setViewerId(storedId || '*')`.
- **G1 (Altbefund):** Kick eines von 2 Hochstaplern → `protectSecretRoundFields` stellt `impostorIds` wieder her („Geist", kosmetisch: „(entfernt) & Dora" im Ergebnis). Lösung braucht `api.php` (Schutz nur für gefilterte Viewer) oder Spiellogik-Entscheidung → offen, für Phase 6/eigene Entscheidung vorgemerkt.
- **G2 (Altbefund):** gekicktes Gerät kann per manuellem Aufruf ungefiltert `votes["null"]` schreiben. → AP-4.fix1: `if (!myPlayerId) return;` in `submitVote`/`submitClue`.
- **G3 (Altbefund):** `playerId` ungeescapt in `onclick` (Lehrkraft-Chips, Abstimmungsbuttons) → Härtung Phase 6.
- **G4:** Re-Join speichert den gefilterten Stand (Just One ohne Geheimfeld-Schutz); über UI nicht erreichbar, vermerkt.
- **G5:** Testlücken Roster (`kick` ohne Code, `reconnect` mit anderem Code setzt Grenze zurück, `_rev` 0/String, `me()` nach fehlgeschlagenem `join`) → AP-4.fix1 optional.
- Grundsätzlich: Der Viewer-Filter schützt nur vor ehrlichen Clients (ohne `playerId` liefert der Server den vollen Stand – Lehrkraft-Pfad ohne Authentifizierung). In AP-4.doc dokumentieren.

---

### AP-4.fix1: Korrekturen aus Review Phase 4

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-4.rev

**Ziel & Kontext:**
Kleine Client-Korrekturen aus AP-4.rev ohne sichtbare Verhaltensänderung: M1 (ungefilterter erster Load vor dem Beitritt), G2 (gekicktes Gerät schreibt), G5 (fehlende Roster-Tests). Kein `api.php`, kein Datenformat.

**Betroffene Dateien:**
- `just-one/js/play.js`, `insider/js/play.js`, `hochstapler/js/play.js` (+ `?v=` der Einbindung erhöhen)
- `tests/game-session.roster.test.js` (nur ergänzen)
- Plan, Datei-Map

**Vorgehen:**
1. M1: in `enterCode` vor dem ersten Laden `setViewerId(gespeicherteId || '*')`; `reconnect`/`join` setzen danach wie bisher die echte Id bzw. `null`. Nach `forget` (Kick) beim erneuten `enterCode` ebenso `'*'`.
2. G2: `if (!myPlayerId) return;` (bzw. Roster-`me()`) am Anfang aller Schüler-Schreibaktionen (`submitVote`, `submitClue`, …).
3. G5: zusätzliche Tests für die in AP-4.rev genannten Lücken (müssen gegen den heutigen Kern grün sein; deckt ein Test einen echten Fehler auf → Status ✗, berichten).

**Akzeptanzkriterien:**
- [x] Netzwerk: erster Load eines neuen Geräts (ohne gespeicherte Id) trägt `playerId=*`, Antwort ohne Geheimfelder; Beitritt, F5, Kick funktionieren wie vorher (alle drei Spiele).
- [x] Gekicktes Gerät schreibt nichts mehr.
- [x] `node tests/run-tests.js` grün; Datei-Map aktualisiert.

**Tests:**
- `node --check`, Inline-Parse, Testserver nach Sync (JS-Cache umgehen): je Spiel neues Gerät mitten in der Runde öffnen → Netzwerkantwort prüfen, beitreten, F5, Kick.

**Übergabenotiz:**
(Sonnet-Agent, 2026-12-16.) Commit a16895a. `enterCode` in `just-one/`, `insider/`, `hochstapler/js/play.js` setzt jetzt `setViewerId(storedId || '*')` vor dem ersten Load (M1); `reconnect`/`join`/`forget` setzen danach unverändert die echte Id bzw. `null`. `submitClue` (Just One) und `submitVote` (Insider, Hochstapler) brechen mit `if (!myPlayerId) return;` ab (G2; weitere Schüler-Schreibaktionen gibt es nicht, `submitName` ist der Beitritt selbst). `?v=2` → `?v=3` auf den drei `view.html`. `tests/game-session.roster.test.js` um 6 Tests ergänzt (nur angehängt; `kick` ohne Code ×2, `reconnect` mit anderem Code ×2, `_rev` 0/String, `me()` nach fehlgeschlagenem `join`), alle gegen den unveränderten Kern grün: 147/147. Kein `api.php`, kein Kern-Code. Hinweis: Das Sentinel `'*'` sieht in Insider/Hochstapler keine Geheimfelder (geprüft); der Altbefund G1/G3/G4 bleibt offen.

---

### AP-4.doc: Dokumentation Phase 4

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-4.rev

**Ziel & Kontext:**
`docs/spiele/just-one.md`, `insider.md`, `hochstapler.md`; `docs/architektur.md`
§7; CLAUDE.md → „Just One → Spielverwaltung + Schüleransicht" (Roster über
`gsCreateRoster`); Datei-Map. Danach Merge, Push, ZIP.

**Akzeptanzkriterien:**
- [x] Doku aktuell; Datei-Map aktuell.

- [ ] Orchestrator: Merge `sv-phase-4` → `main`, Push, ZIP.

- [x] Orchestrator: Merge `sv-phase-4` → `main`, Push, ZIP.

**Tests:**
- entfällt; Links prüfen.

**Übergabenotiz:**
- Commit 1ca0af7. `docs/spiele/just-one.md`, `insider.md`, `hochstapler.md`: neuer Abschnitt „Aufbau über den gemeinsamen Kern (seit Phase 4)“ (Kern-Objekt `_joCore`/`_inCore`/`_hsCore` + Wrapper, `gsCreateSelector`, `gsCreateRoster` mit Optionen `onJoin`/`onKick`/`turnOrder:false`, Verhaltensdeltas: Polling-Dedup, Sortierung, Code groß, Rev-Grenze in `isKicked`, erster Load mit `playerId=*`, Schreibsperre nach Kick) und „Bekannte Einschränkungen“ (G1 nur Hochstapler, G3, G4, Schutzumfang des Viewer-Filters); Dateitabellen aktualisiert (kein „Duplikat“ mehr).
- `docs/architektur.md` §7: Storage-Tabelle (drei Roster-Spiele Kern + Wrapper), Kern-Stand, „Fünf Bausteine“, neuer Abschnitt `gsCreateRoster` (Anker `#roster`: Optionen, Methoden, Rev-Grenze, Viewer-Filter: schützt nur vor ehrlichen Clients, `'*'` vor dem Beitritt), Cache-Bust (`game-session.js?v=3` auf den Roster-Seiten).
- `CLAUDE.md`: Projektbaum `game-session.js`, Satz zum Schutzumfang + Viewer-Id vor jedem Laden, Just-One-Spielverwaltung (Roster über `gsCreateRoster`).
- Datei-Map (außerhalb des Repos): Roster-Testzahl 38 (32 + 6 aus fix1), Abschnitt Viewer-gefilterter State um Schutzumfang erweitert; sonst schon aktuell.
- `node tests/run-tests.js` 147/147; Relativlinks/Anker der geänderten Docs per Skript geprüft (keine fehlenden Ziele). Offen: Merge nach `main`, Push, ZIP (Orchestrator). Offene Befunde für Phase 6: G1 (Hochstapler-Geist, braucht `api.php`), G3 (`playerId` in `onclick`).

---

### Phase 5: Risiko-Quiz (Master)

### AP-5.1: `StorageManager`-Spielstand-Methoden an den Kern delegieren

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-4.doc

**Ziel & Kontext:**
`StorageManager` (`risiko-quiz/js/shared.js:7`) bleibt als Objekt mit allen
Namen erhalten. Nur die Spielstand-Methoden (`setGameCode`, `getGameCode`,
`loadGamesRegistry`, `loadGameStateByCode`, `saveGameStateByCode`,
`deleteGame`, `mutate(fn, tries)`, `loadGameState`, `saveGameState`,
`subscribeGameState`) delegieren an `gsCreateStorage({apiPrefix:'', lsKey: c => <heutiger Schlüssel aus _LS_GS + '_' + code>, …})`.
`serialize` entfernt `categories` (heute in `saveGameStateByCode`);
`sanitize` = heutiges `_sanitizeState`. **Fragen-Methoden
(`loadQuestions`, `saveQuestions`, `_LS_Q`) bleiben unverändert.**
`saveGamesRegistry` bleibt, falls noch aufgerufen (Grep), sonst unverändert lassen.
Legacy-Zweig ohne Code (`loadGameState`/`saveGameState` mit `_LS_GS` ohne Suffix)
unverändert erhalten.
Achtung: `risiko-quiz/js/shared.js` wird auch von der zentralen
`admin.html` (Root) eingebunden – deren Fragen-Funktionen müssen weiter laufen.

**Betroffene Dateien:**
- `risiko-quiz/js/shared.js`; Script-Einbindung in `risiko-quiz/index.html`, `admin.html`, `view.html`, `practice.html` und Root-`admin.html` (nur dort, wo `shared.js` geladen wird); in `risiko-quiz/index.html` und `view.html` `session-guard.js` durch `game-session.js` ersetzen (E4)

**Hinweis aus AP-1.rev:** `StorageManager`-Abweichungen entscheiden (Review M3): OK ohne `meta` → heute `null` ohne LS-Fallback; LS-Cache bei jedem GET; Offline-Registry `rq_games_registry`; 2 SSE-Retries mit Backoff, dann Polling; `categories` nur aus POST-Payload. Optionen ergänzen oder Methoden im Wrapper belassen.

**Akzeptanzkriterien:**
- [x] T1, T4, T5 (wie heute nicht exklusiv), T6 (über Node-Static-Server statt `file://`, siehe Testprotokoll), T7, T8 bestanden; Tafelmodus von `view.html` wartet nur.
- [x] Zentrale `admin.html` (Root): Fragen laden, ändern, speichern, MD-Import funktionieren unverändert.
- [x] `practice.html` funktioniert unverändert.
- [x] Kern-Tests grün; Datei-Map aktualisiert.

**Tests:**
- `node --check`, Inline-Skripte parsen, Klickpfade oben.

**Übergabenotiz:**
- Commits: eb96367 (Tests, rot: 8 ✗), a58ba88 (Umsetzung, 164/164 grün). `StorageManager` behält alle Namen. Die Spielstand-Methoden sind Einzeiler auf das globale Kern-Objekt **`_rqCore`** (`risiko-quiz/js/shared.js`, direkt nach `StorageManager`). Fragen-Methoden, `saveGamesRegistry` (ohne Aufrufer, unverändert) und der Legacy-Zweig ohne Code bleiben. Entfernt: `_currentCode`, `_gsKey` (keine Nutzer außerhalb).
- **Einbindung:** `shared.js` wird von genau fünf Seiten geladen: `risiko-quiz/{index,view,admin,practice}.html` und Root-`admin.html`. Alle fünf laden jetzt `game-session.js?v=4` davor und `shared.js?v=2`. `session-guard.js` ist aus index und view entfernt und damit nirgends mehr eingebunden. Weil der Kern geändert wurde, steht `?v=4` auf allen Einbindungsseiten.
- **`apiBase`** wird aus `StorageManager._apiUrl` abgeleitet. So gilt auch die Überschreibung in Root-`admin.html` (`./api.php`) für den Kern.
- **Entscheidungen zu M3:**
  1. **OK ohne `meta` → `null`:** Kern-Option `cacheLoads` (neu, Standard `false`). Nötig im Kern statt im Wrapper, weil `mutate` intern lädt und `gsCreateSelector`/`gsCreateTeamSeat` direkt mit `_rqCore` arbeiten. Sonst käme ein gelöschtes Spiel aus dem Cache zurück („Fortsetzen“-Knopf, Beitritt).
  2. **LS-Cache bei jedem GET:** dieselbe Option (gehört zusammen: wer spiegelt, darf dem Cache bei „gelöscht“ nicht trauen). Gespiegelt wird roh mit `_rev`, in `load` und Poll. Der Poll fällt wie bisher bei Netz-/HTTP-Fehler auf den Cache zurück.
  3. **Offline-Registry:** bewusst angeglichen. `rq_games_registry` wurde von keiner Stelle geschrieben, die Offline-Liste war immer leer. Jetzt gilt der Scan über `rq_gamestate_` (T6 verlangt das). Der Legacy-Schlüssel `rq_gamestate` zählt nicht mit.
  4. **SSE-Wiederholung:** bewusst angeglichen, **`sseRetryMs: 10000`**. Bisher: 2 Versuche (1 s/2 s, ohne Daten in der Pause), dann dauerhaft Polling. Jetzt: sofort Polling, nach 10 s SSE erneut. Ein kurzer Aussetzer beendet SSE wie bisher nicht; `0` würde das ganze Gerät nach dem ersten Fehler auf Polling festlegen. Einziger Unterschied bei dauerhaft kaputtem SSE: ein zusätzlicher Versuch alle 10 s.
  5. **`categories`:** `serialize`-Hook (bisher schon aus POST und Cache entfernt; gespeicherte Stände enthalten das Feld nie). Der Hook kopiert tief: `autosave()` läuft ohne `await`, und der Kern serialisiert erst nach `checkServer()`. Ohne Kopie ginge ein später veränderter Stand hinaus (eigener Test).
- **Weitere Werte:** `serverCheck:'protocol'` (wie `_hasServer()`), `stripTakenTeams` Standard `true`. Bisher gab es kein `takenTeams` im Risiko-Stand, also keine Änderung. `resetCount` geht mit jedem Plain-Save mit (Reset → Plain-Save → 1; nach Neuladen zweiter Reset → 2).
- **Für AP-5.2:** `storage: _rqCore`. (a) Registry-Status: `api.php` und der Kern lesen `phase`, Risiko nutzt `status` → die Karte zeigt immer „⚙ Setup“ (Altbestand). (b) `_rqCore.generateCode()` prüft keine Kollision, heute wird `GameModel.generateUniqueGameCode()` verwendet. (c) Zwei `createNewGame` (`game.js`, `admin.js`), Code-Feld `#join-code`/`#join-error` statt `#gs-code-input`, `enterGame`/`deleteGameFromSelector` statt `_gsEnter`/`_gsDelete`; der Regex-Schutz für Codes in `admin.js` darf nicht wegfallen. (d) `offerTeacherResume` und `rq_last_teacher_code` erhalten.
- **Für AP-5.3:** Team-Ids sind Zeitstempel (`team.id`), keine Array-Indizes → `teamIds` setzen. Guard-Option `exempt: isTafel` übernehmen.
- **Für AP-5.4:** `StorageManager.saveGameState(gs, { withTakenTeams: true })` reicht die Option durch, `autosave()` nimmt sie noch nicht an. `sgMarkReset` leert `takenTeams` nur, wenn das Feld schon ein Array ist → in `resetGame`/`replayGame` zusätzlich `gameData.takenTeams = []` setzen. Die Lehrkraft lädt `gameData` nur einmal und bekommt `takenTeams` danach nur über `handleTeamAction`/`startCellActionPoll` mit; die Teamliste braucht also eine eigene Aktualisierung. Beim Spielstart ebenfalls leer und mit `withTakenTeams` speichern.
- **Außerhalb des Scopes (Altbestand, nicht geändert):** Der erste Klick auf eine eingeklappte Kategorie in „Spielfeld konfigurieren“ bewirkt nichts (`!undefined` → `true` in `slotSourceCollapsed`). Lehrkraft-Plain-Save kann eine gleichzeitige „Ich weiß es!“-Meldung überschreiben (einmal beobachtet, während das „Weiß nicht“ noch im SSE-Puffer lag; Wiederholung in laufender Klau-Phase ok).

---

### AP-5.2: Risiko-Quiz – Spielwähler auf `gsCreateSelector`

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-5.1

**Ziel & Kontext:**
Der Spielwähler (Referenz-Look `#join-screen` in `risiko-quiz/index.html`,
Spielliste/„Neues Spiel" in `risiko-quiz/js/admin.js` bzw. `game.js` – per
Grep `createNewGame`, `_gsEnter`, `joinAsStudent` lokalisieren) delegiert an
`gsCreateSelector`. Der Look ist die Referenz aller anderen Spiele und darf
sich nicht ändern.

**Betroffene Dateien:**
- `risiko-quiz/js/admin.js`, `risiko-quiz/js/game.js` (nur Spielwähler-Teile)

**Akzeptanzkriterien:**
- [x] T1, T6, T8 bestanden; Optik unverändert (T1/T6 für `index.html` entfallen, siehe Notiz: dort unverändert).
- [x] Kern-Tests grün (164/164); Datei-Map aktualisiert.

**Tests:**
- Klickpfade T1, T6, T8.

**Übergabenotiz:**
- **Commit 4363068.** Geändert: `risiko-quiz/js/admin.js`, `risiko-quiz/css/admin.css`, `risiko-quiz/admin.html` (nur `?v=2` an `admin.js` und `admin.css`). Kern, Tests, `shared.js`, `game.js`, `index.html`, `api.php` unverändert; kein `game-session.js`-Bump nötig (Kern unverändert, bleibt `?v=4`).
- **Entscheidung: nur `admin.js` delegiert.** `risiko-quiz/index.html`/`game.js` (`#join-screen`) passt nicht auf den Kern: kein `#game-selector`/`#gs-game-list`/`#gs-code-input` (Ids `#join-code`/`#join-error`, Inline-Stil, Look-Referenz), keine Spielliste (nur der „Fortsetzen“-Knopf `offerTeacherResume`/`rq_last_teacher_code`), `joinGame` prüft vorab per `loadGameState`, ob das Spiel existiert („nicht gefunden“/„Verbindungsfehler“), der Kern-`joinAsStudent` navigiert ohne Prüfung; `createNewGame` baut Fragen/Slot-Screen auf. Alles unverändert gelassen, damit Verhalten und Optik gleich bleiben und der Kern nicht aufgebläht wird.
- **`admin.js`:** `const selector = gsCreateSelector({ storage: _rqSelectorStorage, defaultTitle:'Unbenannt', statusLabels:{running,finished,paused}, pageUrl: admin.html?code=…, showScreen })`; `showGameSelector`, `deleteGameFromSelector` sind Function Declarations, die an `selector.show()`/`selector.remove()` delegieren; `window._gsEnter = enterGame; window._gsDelete = deleteGameFromSelector` (die Kern-Karten rufen `window._gsEnter/_gsDelete`). Entfallen: eigene Kartenliste/Datum/Ablaufhinweis/Sortierung/Löschabfrage. **Im Spiel geblieben:** `createNewGame` (Code über `GameModel.generateUniqueGameCode()` mit Registry-Abgleich – `_rqCore.generateCode()`/`selector.create()` prüfen keine Kollision; Spielstand `GameModel.createGame`) und `enterGame` (lädt zusätzlich die Fragenbank, blendet Admin-Bereiche ein, setzt Header/Badges); `selector.enter`/`create`/`joinAsStudent`/`showCodeBanner` bleiben ungenutzt.
- **Code-Regex-Schutz (XSS):** `_rqSelectorStorage = Object.assign({}, _rqCore, { loadGamesRegistry })` filtert die Registry auf `/^[A-Z0-9]{4,6}$/`, bevor der Kern rendert (der Kern-`esc` escaped `'` nicht). Der Adapter ist nur für den Selector, alle anderen Zugriffe laufen weiter über `StorageManager`/`_rqCore`. Geprüft mit gestellter Registry (`AB');alert(1);('` wird nicht angezeigt, Titel `<b>t</b>` wird escaped).
- **Optik:** Karten identisch bis auf das Delete-Markup: vorher `class="btn btn-danger btn-sm gs-btn-delete"`, jetzt `class="gs-btn-delete"` plus Regel `.gs-game-actions .gs-btn-delete` in `admin.css` (gleiche Werte wie `.btn.btn-danger.btn-sm`). Gemessen vorher/nachher: Hintergrund `rgb(231,76,60)`, Padding `5.6px 12.8px`, Schrift 13.6px/600, Radius 8px, Größe 37×29, Karte 590×71 – identisch. `onclick` jetzt `window._gsEnter('…')`/`window._gsDelete('…')` statt `enterGame`/`deleteGameFromSelector`. Statuslabels über `statusLabels` identisch (Läuft/Beendet/Pausiert/Setup, mit gestellten Registry-Einträgen geprüft). Kleinigkeit: Während des Ladens steht „Lade Spiele…“ kursiv (`.gs-empty`), vorher nicht kursiv; die Leer-Meldung bleibt kursiv in `--text-secondary` (Regel `.gs-game-list .gs-empty`).
- **Altbestand unverändert:** Die Karte zeigt immer „⚙ Setup“ (Registry schreibt `phase`, Risiko nutzt `status`). Die Statuslabels sind trotzdem auf `status`-Werte (`running`/`paused`/`finished`) gesetzt, damit sich nichts ändert, falls das einmal behoben wird.
- **Hinweise für AP-5.3/5.4:** `view.html` und der Beitritt sind unberührt. `risiko-quiz/js/admin.js` hat jetzt ein Top-Level-`const selector`; in `view.html`/`game.js` gibt es keine Kollision, da diese Dateien `admin.js` nicht laden.
- **Befunde außerhalb des Scopes:** Auf dem Testserver lagen vor dem Test die Spiele `3W4S` und `H5RX` (Risiko-Quiz, 13:06/13:07, „Neues Spiel“) in der Registry; nicht von diesem AP angelegt, nicht gelöscht.

---

### AP-5.3: Risiko-Quiz – Teamwahl in `view.html` auf `gsCreateTeamSeat`

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-5.2

**Ziel & Kontext:**
Teamwahl/Zuschauer in `risiko-quiz/view.html` (`myTeamId`, `showTeamSelect`,
Guard `sessionGuard` ~Z. 407) über `gsCreateTeamSeat` mit `exclusive:false`,
`savedKey:null` (E2-Default). Die bestehenden `StorageManager.mutate`-Aufrufe
(~Z. 927–964, Spielzüge der Schüler) bleiben unverändert.

**Betroffene Dateien:**
- `risiko-quiz/view.html`

**Hinweis aus AP-2.rev:** `gsCreateTeamSeat({storage: …})` braucht das Kern-Objekt aus `gsCreateStorage` (Signatur `mutate(fn,{code})`), NICHT den Kompatibilitäts-Wrapper (`mutate(code,fn,tries)`) – sonst schlägt `claim` still mit HTTP 400 fehl (Muster: `_bsCore` in `schiffeversenken/js/shared.js`).

**Hinweis aus AP-3.fix1:** Der Rev-Schutz gegen verspätete Altstände steckt in `gsCreateTeamSeat` und greift nur, wenn der Stand `_rev` enthält – `StorageManager`/Deserialisierung darf `_rev` nicht entfernen. Bei Kern-Änderungen `game-session.js?v=` auf allen Einbindungsseiten erhöhen.

**Akzeptanzkriterien:**
- [x] T1, T2, T4, T5, T8 im heutigen (nicht-exklusiven) Verhalten bestanden; Spielzüge der Schüler (Feldwahl, MC-Antwort, offene Frage, „Weiß nicht“, „Ich weiß es!“) funktionieren; Tafelmodus wartet nur. **Nicht getestet:** T3, T6, T7 im strengen Sinn (siehe Übergabenotiz).
- [x] Hinweis: Der Wechsel auf exklusiven Beitritt folgt direkt in AP-5.4 (E2); dieses AP stellt zunächst verhaltensgleich um.

**Tests:**
- Inline-Skripte parsen; Testmatrix.

**Übergabenotiz:**
- **Commit fa4532e.** Geändert nur `risiko-quiz/view.html`. Kern, Tests, `shared.js`, `game.js` unverändert, `game-session.js?v=4` bleibt.
- **Umbau:** `const sessionGuard = sgCreateGuard({…})` → `const seat = gsCreateTeamSeat({storage:_rqCore, exclusive:false, savedKey:null, teamIds: gs => (gs.teams||[]).map(t=>t.id), guard:{isStarted: gs=>gs.status!=='setup', loginUrl:'index.html', exempt:isTafel, onKick, showMessage}})`. `onKick` setzt zusätzlich `guardKicked = true` (der Sitz hat kein `isKicked()`; die Prüfung am Anfang von `onGameStateUpdate` bleibt dadurch wie vorher). `init()` ruft `seat.join(code)` direkt nach `setGameCode`; `onGameStateUpdate` ruft `seat.check(gs)` an der Stelle des alten `sessionGuard.check`; `joinTeam` ruft `seat.claim(code, team.id)` (nicht exklusiv: nur im Sitz merken, kein Storage-Aufruf); `switchTeam` ruft `seat.forget()`. Zuschauer/Tafel rufen `claim` nicht auf. `myTeamId` bleibt Quelle des Renderings. Die `StorageManager.mutate`-Aufrufe der Spielzüge sind unverändert.
- **Team-Ids (Zeitstempel):** `teamIds` explizit gesetzt, `myTeamId` bleibt die Zahl (`1797450277255` im Browser exakt erhalten). `seat.saved()` nutzt `parseInt` – für 13-stellige Ids exakt (unter 2^53), also für `rq_myteam_<CODE>` brauchbar. `claim` (exklusiv) vergleicht per `indexOf` mit strikter Gleichheit: `takenTeams` muss Zahlen enthalten (so schreibt es `claim` selbst). Aufrufe aus `onclick`-Strings oder Dataset (Kick-Button der Lehrkraft!) müssen die Id mit `Number()` zurückwandeln, sonst greift `release` nicht. Im Kern ist dafür keine Änderung nötig.
- **Für AP-5.4:** (1) `exclusive:true`, `savedKey: c=>'rq_myteam_'+c`; `joinTeam` wird `async` (`await seat.claim`, `false`/`null` → frisch laden, Teamwahl neu zeichnen, „belegt“). (2) Nach `seat.check(gs)==='started'` `seat.reconnect(code, gs)` versuchen; Treffer → `myTeamId = id`, kein `showTeamSelect`. (3) `'lost-seat'` behandeln (Meldung, `myTeamId = null`, Teamwahl). (4) Das vorhandene `myTeamId = null`, wenn das Team im Stand fehlt, bleibt, ist aber kein Kick. (5) Der Rev-Schutz braucht `_rev` im Stand: `_rqCore` liefert es (im Browser `_rev` 14 gesehen). (6) `exempt: isTafel` bleibt; Zuschauer-Option/Tafel dürfen nie `claim` aufrufen. (7) Reset-Hinweise aus AP-5.1 gelten weiter.
- **Tests:** Inline-Skript `view.html` parst (1/1); `node tests/run-tests.js` 164/164. Testserver nach Sync, Spiel B3NA über die echte Lehrkraft-Oberfläche (`index.html`) angelegt: **T1** S1 (127.0.0.1) tritt im Setup bei → „⏳ Warte auf den Spielstart…“, nach Start erscheint die Teamwahl mit 8 Teams + Tafelmodus; **T2** S1 und S2 (`s2.localhost`) wählen beide Team 1 → beide drin, kein „belegt“ (wie heute); **T5** Neuladen von S1 → wieder Teamwahl (kein Reconnect, wie heute); Spielzüge: Feldwahl durch S1 (aktives Team, `liveQuestion` q-6 geöffnet), offene Frage, „❓ Weiß nicht“ → `teamPassedQuestion` true, S2 (Team 2, nach `switchTeam`) sieht und klickt „🙋 Ich weiß es!“ → `stealCandidates` enthält Team 2; Lehrkraft wertet (Falsch → Team 1 400 Pkt.); danach wählt S2 Feld 200 (MC), klickt eine Option → `selectedMcIndex` auf dem Server, Lehrkraft „Richtig“ → Team 2 700 Pkt.; Tafel (`s3.localhost`, `?tafel=1`) zeigt das Spiel als `spectator`, 8 Teamkarten; **T4** Reset (`resetGame()` im Lehrkraft-Tab, `confirm` überschrieben) → Server `setup`, `resetCount` 1, kein `takenTeams`; S1 und S2 zeigen „🔄 Das Spiel wurde zurückgesetzt…“ und landen auf `index.html`, die Tafel wartet; nach Neustart tritt S1 neu bei und wählt „👁 Tafelmodus“ (Zuschauer, Spielansicht); Konsole ohne Fehler. **T8** `StorageManager.deleteGame` → Registry ohne B3NA. Fremde Spiele 3W4S/H5RX stehen gelassen, `questions.json` nicht angefasst.
- **Nicht getestet:** T3 (Kick, erst AP-5.4); T6 `file://`/Offline (Beitrittspfad der Seite nicht verändert); T7 im strengen Sinn (Spiel VOR dem Sync angelegt): der Sync lief vor dem Anlegen, getestet wurde ein neues Spiel (nur `view.html` geändert, Spielstandformat und Speicherpfade unberührt); SSE-Pfad (auf dem Testserver gepuffert, Beobachtung per Poll); Reset über das Menü (hinter Lehrermodus-Passwort, stattdessen `resetGame()` direkt).
- **Befunde außerhalb des Scopes:** N14 in Abschnitt 11. Zusätzlich bestätigt: N6.

---

### AP-5.4: Exklusiver Beitritt im Risiko-Quiz (Entscheidung E2)

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-5.3

**Ziel & Kontext:**
Wie AP-3.7 für Risiko-Quiz (`savedKey: c=>'rq_myteam_'+c` neu, Kick-Button
auf der Lehrkraft-Seite in `risiko-quiz/js/game.js`/`index.html`,
„belegt"-Darstellung in `view.html`). Bewusste Verhaltensänderung.

**Betroffene Dateien:**
- `risiko-quiz/view.html`, `risiko-quiz/js/game.js`, `risiko-quiz/css/game.css`

**Hinweis aus AP-1.rev:** Reset-Pfade (`game.js` ca. Z. 1668, 1727) mit `withTakenTeams:true` oder `mutate` (Review G7).

**Hinweis aus AP-2.rev:** `gsCreateTeamSeat({storage: …})` braucht das Kern-Objekt aus `gsCreateStorage` (Signatur `mutate(fn,{code})`), NICHT den Kompatibilitäts-Wrapper (`mutate(code,fn,tries)`) – sonst schlägt `claim` still mit HTTP 400 fehl (Muster: `_bsCore` in `schiffeversenken/js/shared.js`).

**Akzeptanzkriterien:**
- [~] T1–T5, T7, T8 mit exklusiver Erwartung bestanden; T6 nur über Node-Static-Server (Spielliste offline ok), echtes `file://` und Beitritt bei toter API nicht erfolgreich testbar (siehe Notiz); Datei-Map aktualisiert.
- [x] Zuschauer-Option und Tafelmodus von `view.html` belegen kein Team.
- [x] Laufendes Spiel ohne `takenTeams` im Stand löst keinen falschen Kick aus.
- [x] Phasen-Integrationstest: Risiko-Quiz komplett + Regressions-Kurzdurchlauf T1/T3/T5 aller sieben anderen migrierten Spiele (Schiffeversenken, QuizPfad, Labyrinth, Leiterspiel, Just One, Insider, Hochstapler) bestanden.

**Tests:**
- Inline-Skripte parsen; Testmatrix + Phasen-Integrationstest.

**Übergabenotiz:**
- **Commit 3d680bd.** Geändert: `risiko-quiz/view.html`, `risiko-quiz/js/game.js`, `risiko-quiz/css/game.css`, `risiko-quiz/index.html` (nur Cache-Bust `game.js?v=2`, `game.css?v=2`; `view.html` ebenfalls `game.css?v=2`). Kern, Tests, `shared.js`, `api.php` unverändert, `game-session.js?v=4` bleibt. Bewusste Verhaltensänderung (E2): Risiko-Quiz hat exklusiven Beitritt, Kick und Reconnect.
- **view.html:** `seat` = `gsCreateTeamSeat({storage:_rqCore, exclusive:true, savedKey:c=>'rq_myteam_'+c, teamIds, guard:{…wie AP-5.3}})`. `joinTeam` async mit Sperre `claiming`; `false`/`null` → frisch laden, Liste neu zeichnen („belegt“; bei `null` zusätzlich Statuszeile „Verbindungsfehler …“). `showTeamSelect`: `.vq-team-option.taken` + `.ts-taken`, nicht klickbar, wird bei jedem Update neu gezeichnet. Reconnect einmalig pro Seitenaufruf (`reconnectTried`) im `onGameStateUpdate` nach dem Guard (nicht für die Tafel). `'lost-seat'` → `handleKicked(gs)`: `seat.forget`, `hideSQ()` (Overlay/Timer), Meldung 1,5 s (`kickMsgUntil`), dann Teamwahl. **`switchTeam` und `leaveGame` geben den eigenen Platz serverseitig frei** (`seat.release` mit der eigenen Id): erst `seat.forget()`, dann `release`, sonst würde `check()` das eigene Fehlen als Kick werten. Die anderen Spiele machen das nicht (QuizPfad/Leiterspiel/Labyrinth/Schiffeversenken: `forget` ohne `release`, das Team bleibt als Geist belegt, bis die Lehrkraft kickt) – siehe N15. Zuschauer/Tafel rufen nie `claim` auf.
- **game.js:** `const seat = gsCreateTeamSeat({storage:_rqCore, exclusive:true, …})` (nur `release`). `renderTeamBar`: `.team-conn-dot` + `.team-kick-btn` je Karte (per DOM-API, Klasse `.conn` bei belegtem Team, `Number(card.dataset.teamId)`), `kickTeam(id)` mit strikter Zahl-Prüfung → `seat.release`. `startTakenTeamsPoll()` (alle 1,5 s `loadGameState`, übernimmt nur `takenTeams` in `gameData`, `refreshTeamConn()`), gestartet in `startGame()`. `autosave(opts)` reicht `{withTakenTeams:true}` durch. **Start-/Reset-Pfade:** `startGame` (Wechsel setup→running), `resetGame`, `replayGame` setzen `gameData.takenTeams = []` ausdrücklich und speichern mit `withTakenTeams:true`; alle übrigen Saves sind Plain-Saves (Server merged `takenTeams`, `resetCount` bleibt in `gameData`). Weitere Start-/Neustart-Pfade gibt es nicht (Grep `status =`, `sgMarkReset`).
- **Tests (Testserver nach Sync, L=localhost, S1=127.0.0.1, S2=`s2.localhost`):** `node --check game.js` ok; Inline-Skripte view/index parsen (1/1); `node tests/run-tests.js` 164/164. **T7 zuerst:** Spiel B6CE mit dem bisherigen (AP-5.3-)Stand angelegt und gestartet (laufend, kein `takenTeams`, S1 in Team 1), danach Sync: Lehrkraft setzt fort, S1 lädt neu, sieht Teamwahl (kein falscher Kick), tritt bei → `takenTeams` [Team 1], Punkt bei L; Teamliste von S2 zeigt Team 1 „belegt“. **T2/Race:** drei parallele `claim` auf dasselbe Team (drei Sitze, ein Tab, echter Server-CAS): genau einer gewinnt; veraltete Liste (`joinTeam` auf belegtes Team) → frisch geladen, „belegt“ gezeichnet. **T3 Kick:** ✕ bei Team 1 → Server `takenTeams` ohne Team 1; ein anschließender Plain-Save der Lehrkraft (`autosave()` mit absichtlich veraltetem lokalem `takenTeams`) macht den Kick **nicht** rückgängig (Server unverändert); S1 zeigt nach SSE-Puffer (~35 s) „Du wurdest vom Spielleiter getrennt…“, `rq_myteam_B6CE` entfernt, danach Teamwahl mit Team 1 frei. **T5:** S2 (Team 2) F5 → ohne Wahl wieder in Team 2. **Teamwechsel:** `switchTeam` → Server gibt Team 2 frei, Teamwahl zeigt Team 2 frei, Wahl Team 4 → `takenTeams` stimmt. Zuschauer und `?tafel=1` ändern `takenTeams` nicht, kein `rq_myteam`. **Spielzüge:** Feldwahl S1 (aktives Team), offene Frage, „❓ Weiß nicht“ (`teamPassedQuestion`), „🙋 Ich weiß es!“ von S2 (Kandidat in `stealCandidates`), Lehrkraft Falsch → Team 4 gewählt → Richtig (Team 4 +100), danach S2 in Team 2 wählt MC-Feld, Antwort → `selectedMcIndex`/`autoResolved` auf dem Server (Klau-Modus dafür in den Einstellungen aktiviert). **T4 Reset ×2:** `resetGame()` → Server `status:setup`, `takenTeams: []`, `resetCount` 1; S2 zeigt „🔄 Das Spiel wurde zurückgesetzt…“, `rq_myteam` weg; neu starten, S1 tritt bei, zweiter Reset → `resetCount` 2, `takenTeams: []`, S1 abgemeldet; `replayGame()` mit gestellter Belegung → `takenTeams: []`, `resetCount` 3. **T8:** `deleteGameFromSelector('B6CE')` → Karte weg, Spiel gelöscht. Live-Aktualisierung der Lehrkraft: extern gesetzte Belegung erscheint nach ≤ 2,5 s ohne Aktion (Punkt/✕). **T6:** Node-Static-Server (`socket.destroy()` bei `api.php`, Skript im Temp-Ordner, danach per eigener PID beendet): Spiel anlegen/starten per localStorage, Spielliste in `admin.html` zeigt die lokalen Spiele, nur erwartete `ERR_EMPTY_RESPONSE`-Konsolenmeldungen. Beitritt über `view.html` mit toter API (Seite meldet http, daher kein localStorage-Pfad im Kern): `claim` liefert `null` → Teamwahl wird neu gezeichnet, kein Beitritt (die Statuszeile „Verbindungsfehler …“ wurde erst nach diesem Test ergänzt und nicht erneut geprüft).
- **Phasen-Integrationstest (Kurzdurchlauf T1/T3/T5, Testserver, Spiel jeweils neu angelegt):** Schiffeversenken (`86V4`), QuizPfad (`R7YF`), Labyrinth (`47D9`): Beitritt über Spielwähler → Wartescreen im Setup (T1), nach Start Teamwahl, Team 0 gewählt (`takenTeams [0]`, `*_myteam_<CODE>=0`), F5 → ohne Wahl wieder im Spiel (T5), `kickTeam(0)` → `takenTeams []`, Schüler nach SSE-Puffer wieder in der Teamwahl, Schlüssel entfernt (T3). Leiterspiel (`5USV`): gleich, Beitritt erst nach Start der Startreihe (Wartescreen im Setup dort nicht erneut geprüft). Just One (`WYCW`), Insider (`G9S7`), Hochstapler (`GPRU`): Beitritt in der Lobby mit Namen, F5 → gleiche `playerId` (T5), `kickPlayer` → Spieler entfernt, Schüler zurück auf Namenseingabe, `playerId` entfernt (T3). Alle Testspiele danach gelöscht (DELETE mit Admin-Key wie die Seiten), fremde 3W4S/H5RX stehen gelassen, Fragen-DB unverändert.
- **Nicht getestet:** echtes `file://` (im Browser-Pane nicht steuerbar), SSE ohne Puffer (Testserver puffert ~30 s; Kick-Erkennung dort über den gepufferten Push beobachtet), Reset über das Menü (Lehrermodus-Passwort, stattdessen `resetGame()`), Tafel-Wartezustand nach Reset in dieser Runde, gleichzeitige echte Klicks zweier Geräte (Werkzeug führt Tab-Skripte nicht gleichzeitig; Race über drei Sitze in einem Tab). Im Labyrinth-Test mussten Fragen und Teamzahl im Speicher der Seite angepasst werden (Fragen-DB hat 14 Fragen, Minimum 20); die DB selbst blieb unverändert.
- **Hinweise für das Review:** (1) Ein Gerät, das schon vor dem Update im Team saß (alter Code im Speicher), belegt nichts; ein zweites Gerät kann dasselbe Team dann noch wählen (kein falscher Kick). Erst nach Neuladen gilt die Exklusivität. (2) Kern-Eigenschaft: `reconnect` akzeptiert Stände ohne `takenTeams`; kommt später ein `claim` eines anderen Geräts, fehlt das eigene Team im Array → `'lost-seat'`. Bei Risiko praktisch nicht erreichbar, weil `rq_myteam_<CODE>` erst durch ein echtes `claim` entsteht. (3) Teamwahl-Liste und Punkt/✕ aktualisieren sich nur, wenn ein neuer Stand eintrifft (SSE bzw. Poll); auf dem Testserver mit Pufferung entsprechend verzögert.
- **Neue Einträge in Abschnitt 11:** N15, N16.

---

### AP-5.rev: Unabhängiges Review Phase 5

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-5.1 … AP-5.4

**Ziel & Kontext:**
Wie AP-2.rev für Diff `main..sv-phase-5`. Schwerpunkt: Fragen-DB-Pfade
(`loadQuestions`/`saveQuestions`, zentrale `admin.html`) unberührt;
`categories`-Strip; Legacy-Pfad ohne Code. Nur lesend.

**Akzeptanzkriterien:**
- [x] Alle APs geprüft, Befunde dokumentiert, keine Datei verändert.

**Tests:**
- entfällt.

**Übergabenotiz:**
- **Urteil:** 0 kritisch, 2 mittel, 4 gering. Fragen-DB, `categories`-Strip, Legacy-Pfad, CAS, Kick, Reset in Ordnung; `cacheLoads` ist für die anderen sieben Spiele wirkungslos.
- **M1 (Regression, reproduziert):** Der Cache-Rückfall im Poll (`js/game-session.js` ~Z. 298) meldet einen alten `setup`-Stand, weil SSE-Stände nicht gespiegelt werden (~Z. 277). Ein Aussetzer unter 1 s wirft Zuschauer und Geräte in der Teamwahl mit „Das Spiel wurde zurückgesetzt“ hinaus. → AP-5.fix1.
- **M2 (Lücke der Exklusivität, reproduziert):** Nach Spielende bleibt `rq_myteam_<CODE>` gespeichert (`view.html`, Zweig `finished`). Nach „Nochmal spielen“ übernimmt `reconnect` ein inzwischen von einem anderen Gerät gewähltes Team. → AP-5.fix1. Restfall (Gerät war bei Kick/Reset geschlossen) betrifft alle Team-Spiele → N17.
- **G1:** Kick-Knopf im Dunkelmodus kaum sichtbar (Kontrast ~1,5:1) → AP-5.fix1. **G2:** dritter Poll der Lehrkraft (1,5 s) läuft nach Spielende weiter → AP-5.fix1. **G3:** `file://` mit mehreren Fenstern, Beitritt kann durch Lehrkraft-Save verloren gehen → N18. **G4:** Testlücke HTTP-Fehler im Poll → AP-5.fix1.
- **Offline über http ohne API:** `claim` liefert `null` (wie Labyrinth, anders als Spiele mit `serverCheck:'head'`); vertretbar, in AP-5.doc erwähnen. `file://` per Node-Attrappe nachgewiesen (Beitritt, belegt, Reconnect, Freigabe).

---

### AP-5.fix1: Korrekturen aus Review Phase 5

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** opus
**Abhängigkeiten:** AP-5.rev

**Ziel & Kontext:**
1. **M1:** Bei `cacheLoads` auch per SSE empfangene Stände roh spiegeln
   (`lsMirror` in `src.onmessage`). TDD: Test „setup im Cache, running per SSE,
   SSE-Fehler + Poll-Fehler → kein `setup`-Callback“ zuerst rot committen.
   `game-session.js?v=5` auf allen Einbindungsseiten.
2. **M2:** Im Zweig `finished` von `risiko-quiz/view.html` `seat.forget()`.
3. **G1:** Punkt und ✕ im Dunkel- und Hellmodus gut erkennbar (Kontrast mind. 3:1).
4. **G2:** `takenTeams`-Poll bei Spielende und Reset stoppen, beim Start wieder starten.
5. **G4:** Test für HTTP-Fehler (500) im Poll bei `cacheLoads`.

**Betroffene Dateien:**
- `js/game-session.js`, `tests/game-session.cache.test.js`, `risiko-quiz/view.html`, `risiko-quiz/js/game.js`, `risiko-quiz/css/game.css`, alle Einbindungsseiten (nur `?v=`)

**Akzeptanzkriterien:**
- [x] M1: Zuschauer und Geräte in der Teamwahl überstehen einen kurzen Aussetzer (Node und Browser).
- [x] M2: Nach „Nochmal spielen“ landet ein altes Gerät in der Teamwahl, nie im belegten Team.
- [x] Reset und Kick melden weiterhin zuverlässig ab; andere Spiele unverändert.
- [x] Kern-Tests grün, Guard byte-gleich, `?v=` einheitlich.

**Tests:**
- Kern-Tests; Browser mit Lehrkraft + zwei Schülergeräten.

**Übergabenotiz:**
- **Commits:** 3833ff3 (Tests; rot: 167 ✓/2 ✗), 146f28b (Umsetzung, 169/169 grün). `practice.html` bekam zusätzlich `game.css?v=3` (vorher ohne `?v=`). `api.php`, `shared.js`, `js/session-guard.js` unverändert.
- **M1 (`js/game-session.js`, `subscribe`):** neuer Helfer `mirrorRaw(raw)` spiegelt nur Stände mit `meta`; genutzt in `src.onmessage` (nur bei `cacheLoads` und nicht `stopped`) und im Poll. Damit ist der Cache im Poll-Rückfall nicht mehr älter als der zuletzt per SSE gemeldete Stand. Ohne `cacheLoads` schreibt `onmessage` wie bisher nichts (eigener Test). Ein echter Reset während des Aussetzers wird erkannt, sobald Poll oder SSE wieder antworten (beide Wege im Test, im Browser über den Poll).
- **M2 (`view.html`):** im Zweig `finished` einmalig `seat.forget()` (nicht für die Tafel). `myTeamId` bleibt stehen, der Endbildschirm ist unverändert. `takenTeams` auf dem Server bleibt bis „Nochmal spielen“ stehen und wird dort geleert. Ein Gerät, das beim Spielende geschlossen war, behält seinen Schlüssel: gleicher Restfall wie N17.
- **G1 (`game.css`):** Dunkel: Punkt `#4ade80` (7,2:1), ✕ und Rahmen `#ff8a80` (5,5:1). Hell: Punkt `#15803d` (4,6:1), ✕ und Rahmen `#c81e1e` (5,3:1). Knopf 24 px, Hover rot gefüllt mit weißem ✕. Bei ausgeschiedenen, aber belegten Teams wird nur noch der Inhalt abgeblendet und durchgestrichen, Punkt und ✕ nicht.
- **G2 (`game.js`):** `stopTakenTeamsPoll()` in `showEndScreen`, `replayGame`, `resetGame`; Start nur in `startGame()` (auch „Fortsetzen“). Eine noch laufende Anfrage eines gestoppten Polls wird verworfen (Handle-Vergleich), sonst könnte sie nach dem Reset alte Belegung zurückschreiben.
- **G4:** Test „HTTP-Fehler (500) im Poll“: Cache gilt, Inhalt der Fehlerantwort wird weder gemeldet noch gespiegelt.
- **Nicht getestet:** echtes `file://`; ungepuffertes SSE (Testserver puffert etwa 30 s); Aussetzer nur simuliert (Fehler-Ereignis am `EventSource`, abgewiesene `fetch`-Aufrufe), nicht mit echt getrenntem Netz; Reset über das Menü (stattdessen `resetGame()`); Spielende über die letzte gespielte Frage (stattdessen `showEndScreen()`); Hover des ✕ nicht per Screenshot; übrige fünf Spiele nur über Kern-Tests und `?v=`; Root-`admin.html` nur Inline-Parse.
- **Für AP-5.doc:** (1) `docs/architektur.md` §7: `cacheLoads` spiegelt jetzt load, Poll **und** SSE. (2) `docs/spiele/risiko-quiz.md`: gespeicherte Teamwahl endet mit dem Spielende; Belegungs-Poll (1,5 s) nur während des Spiels. (3) `?v=`-Stände: `game-session.js?v=5`, `risiko-quiz/js/game.js?v=3`, `risiko-quiz/css/game.css?v=3`. (4) Kern-Tests jetzt 169.
- **Neue Einträge in Abschnitt 11:** keine.

---

### AP-5.doc: Dokumentation Phase 5

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-5.fix1

**Ziel & Kontext:**
`docs/spiele/risiko-quiz.md`, `docs/api-referenz.md` (Client-Seite),
`docs/architektur.md` §7, CLAUDE.md → „Risiko-Quiz → StorageManager-Endpunkte"
(Hinweis: Spielstand-Methoden delegieren an Kern); Datei-Map. Danach Merge,
Push, ZIP.

**Akzeptanzkriterien:**
- [x] Doku aktuell; Datei-Map aktuell.
- [ ] Orchestrator: Merge `sv-phase-5` → `main`, Push, ZIP.

**Tests:**
- entfällt; Links prüfen.

**Übergabenotiz:**
- **Commit ec62054.** **Geändert (nur Markdown, außer Datei-Map außerhalb des Repos):** `docs/spiele/risiko-quiz.md` (neuer Abschnitt „Aufbau über den gemeinsamen Kern (seit Phase 5)“ mit `_rqCore`, Wrapper, `cacheLoads`, Spielwähler nur in `admin.js` samt Gründen, Registry-Codefilter; „Exklusiver Beitritt“ mit `rq_myteam_<CODE>`, Zeitstempel-Ids, Kick, Reconnect, Freigabe bei Wechsel/Verlassen, Ende der Teamwahl mit Spielende, Belegungs-Poll nur im laufenden Spiel, Start/Reset; „Verhaltensänderungen“; „Bekannte Einschränkungen“ N5, N6, N7, N14, N16, N17, N18), `docs/architektur.md` §7 (Storage-Tabelle, Kern-Stand „alle acht Spiele“, `cacheLoads`, `sseRetryMs` Risiko, exklusiver Beitritt in allen fünf Team-Spielen, `teamIds`, Cache-Bust `?v=5`, Guard-Parallelbetrieb), `docs/api-referenz.md` (Client-Seite `mutate`: Kern-Signatur vs. Wrapper, Risiko-Beitritt), `docs/entwicklung.md` (169 Tests, `cache`/`roster`-Testdateien), `CLAUDE.md` (Projektbaum `session-guard.js`/`game-session.js`/`shared.js`, „StorageManager-Endpunkte“, „Exklusiver Team-Beitritt“, „Beitritt erst nach Spielstart + Reset“), `docs/spiele/{quizpfad,leiterspiel}.md` (N15 unter „Bekannte Einschränkungen“) und `?v=2`/`?v=3` → `?v=5` in sechs Spiel-Docs, `UEBERGABE-spielverwaltung.md` (Stand nach Phase 5, „Weitermachen“ auf Phase 6, Phase 7 mit Verweis auf Abschnitt 11, Befundliste durch Verweis ersetzt, 37/47 APs, 169 Tests, `?v=`-Stände, Risiko-Testhinweise). Datei-Map: Risiko-Zeilennummern für `game.js`, `view.html`, `admin.js`, `practice.html` neu aus dem Code ermittelt, Eintrag „exklusiver Beitritt“ um fix1 ergänzt, Session-Guard-Zeile für Risiko korrigiert (`seat` statt `sessionGuard`), `cacheLoads` beschreibt SSE-Spiegelung.
- **Abweichung Notiz ↔ Code (N15):** In der Sammelliste steht, Teamwechsel/Verlassen gäben den Platz in QuizPfad, Leiterspiel, Labyrinth und Schiffeversenken nicht frei. Am Code stimmt das nur für QuizPfad (`backToJoin`) und Leiterspiel (`leaveGame`); in Labyrinth (`play.js`) und Schiffeversenken (`view.html`) gibt es keinen freiwilligen Ausstieg, `seat.forget` läuft nur bei Kick, Reset oder Wartezustand. N15 steht deshalb nur in `quizpfad.md` und `leiterspiel.md`; N15 selbst (Plan-Abschnitt 11) wurde nicht geändert, AP-7.1 soll den Wortlaut bestätigen.
- **Weitere Beobachtungen:** (1) `CLAUDE.md` Projektbaum nennt bei Insider noch „InStorage (Duplikat von JoStorage …)“ und bei `game.js`/Hochstapler ähnliche Duplikat-Hinweise; nicht angefasst (nicht Phase 5, gehört in AP-6.doc). (2) Kommentare mit „session-guard“ in `Labyrint-Quiz/play.html`, `labyrinth.js`, `play.js`, `quizpfad/js/quizpfad.js` können AP-6.2 beim Grep stören. (3) Dashboard-Artefakt (Slug aus Regel 18a) ist mit dem angemeldeten Konto nicht auffindbar; nicht aktualisiert, als offener Punkt in `UEBERGABE-spielverwaltung.md` vermerkt. (4) Die Relativlink-Prüfung meldet drei Platzhalter-Treffer (`data/images/…`, `…`), die schon vorher bestanden.
- **Tests:** `node tests/run-tests.js` 169/169; `git diff` enthält nur `.md`-Dateien. Merge, Push auf `main` und ZIP folgen durch den Orchestrator.

---

### Phase 6: Abschluss

### AP-6.1: Vorlagen auf den Kern umstellen

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-5.doc

**Ziel & Kontext:**
Neue Spiele sollen den Kern nutzen statt zu kopieren (E6).

**Betroffene Dateien:**
- `_templates/spielverwaltung/XxxStorage.js` (löschen), `_templates/spielverwaltung/game-manager.js` (löschen)
- `_templates/spielverwaltung/game-session-setup.js` (neu: kommentierte Beispielkonfiguration `gsCreateStorage` + Wrapper + `gsCreateSelector` + `gsCreateTeamSeat`/`gsCreateRoster`)
- `_templates/README.md` (Checkliste anpassen)

**Akzeptanzkriterien:**
- [x] Vorlage ist mit `node --check` gültig und beschreibt alle Konfigurationsfelder aus 4.2–4.5.
- [x] Kein Verweis mehr auf `XxxStorage.js`/`game-manager.js` im Repo (Grep, außer in diesem Plan und `UEBERGABE-spielverwaltung.md`).
- [x] Datei-Map aktualisiert.

**Tests:**
- `node --check`; Grep.

**Übergabenotiz:**
- **Neu:** `_templates/spielverwaltung/game-session-setup.js` (Abschnitte 1 Kern + Wrapper, 2 Spielwähler mit Hoisting/window-Exports, 3 Lobby-Hilfen `copyCode`/`showLobbyScreen`/`showCodeBannerInline` aus dem alten `game-manager.js`, 4A Team-Spiel Lehrkraft + Schüler, 4B Roster-Spiel Lehrkraft + Schüler). Kopfkommentar listet die bekannten Fallen. Optionen nach dem Kopfkommentar von `js/game-session.js` (cacheLoads, sseRetryMs 0, bannerId/bannerStyle/renderBanner, expiryHint, onJoin/onKick/turnOrder), nicht nach 4.2–4.5.
- **Gelöscht:** `XxxStorage.js`, `game-manager.js`. **Angepasst:** `_templates/README.md` (Dateitabelle, Checkliste, Regeln), `lobby-screen.html` (Kommentarverweise), `CLAUDE.md` (nur die zwei Tabellenzeilen der Kopiervorlagen; der Abschnitt „Spielverwaltung" mit Copy-Paste-Code bleibt für AP-6.doc), `docs/entwicklung.md` (Schritt 4). Datei-Map ergänzt.
- **Probelauf:** Vorlage mit `tests/helpers/fake-env.js` und simuliertem Server geladen (Temp-Skript, nicht im Repo): Spiel anlegen, Registry, Start, claim/Doppel-claim (false)/release, lost-seat, Reset mit `resetCount`, Roster join/Name klemmen/kick (+ `onKick`) liefen fehlerfrei.
- **Tests:** `node --check` Vorlage; `node tests/run-tests.js` 169/169; Grep `XxxStorage.js|game-manager` ohne Treffer außerhalb Plan/Übergabe. Rest-Treffer `XxxStorage` (ohne `.js`) steckt im CLAUDE.md-Copy-Paste-Code → AP-6.doc.

---

### AP-6.2: Duplikat-Prüfung und Aufräumen

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-6.1

**Ziel & Kontext:**
Nachweis, dass keine Storage-Duplikate mehr existieren, und Entfernen
verwaister Hilfsfunktionen, die nur noch von den alten Kopien genutzt wurden.

**Vorgehen:**
1. Grep über alle `*.js`/`*.html` außer `js/game-session.js`, `codenames/`,
   `escape-room/`, `tests/`: `new EventSource(`, `generateCode()` mit
   Zeichenliste, `?f=…-games`, `_baseRev` → Treffer auflisten; jeder Treffer
   ist entweder erklärt (Übergabenotiz) oder wird entfernt.
2. Verwaiste Funktionen (keine Aufrufer per Grep) in den migrierten Dateien
   entfernen. Nichts entfernen, das über `onclick` erreichbar ist.
3. `js/session-guard.js` löschen (E4), sobald Grep `session-guard.js` über
   alle `*.html`/`*.js` nur noch Treffer in Doku/Plan liefert. Die
   Guard-Tests in `tests/game-session.guard.test.js` auf nur noch
   `js/game-session.js` umstellen (Testinhalt unverändert, nur die zweite
   Ladequelle entfernen).

**Akzeptanzkriterien:**
- [x] Trefferliste in der Übergabenotiz, alle Treffer erklärt oder entfernt.
- [x] `js/session-guard.js` gelöscht; keine Seite verweist mehr darauf; Kern-Tests grün.
- [x] Abschluss-Integrationstest: T1, T3, T4, T5 für alle 8 Spiele (T4 bei den drei Roster-Spielen nicht anwendbar, siehe Notiz).
- [x] Datei-Map aktualisiert.

**Tests:**
- Grep; Abschluss-Integrationstest.

**Übergabenotiz:**
- **Commit 02a8516** (Start 7875e0a). **Trefferliste Grep** (alle `*.js`/`*.html`/`*.php` außer `js/game-session.js`, `codenames/`, `escape-room/`, `tests/`, `docs/`):
  - `new EventSource(`: **0 Treffer** außerhalb des Kerns.
  - `generateCode()`: nur Delegationen an den Kern (`generateCode: () => _xxCore.generateCode()` in den Storage-Wrappern von QuizPfad, Labyrinth, Leiterspiel, Schiffeversenken, Just One, Insider, Hochstapler, in der Vorlage) und ein Aufruf `GameSync.generateCode()` in `Labyrint-Quiz/js/labyrinth.js` (geht über den Wrapper) – erklärt. **Zeichenliste:** einzige Kopie war `GameModel.generateGameCode()` in `risiko-quiz/js/shared.js` → **entfernt**, delegiert jetzt an `_rqCore.generateCode()` (gleiche Zeichenliste, Eindeutigkeitsprüfung `generateUniqueGameCode` bleibt).
  - `?f=…-games` / `-sse`: **0 Treffer** in Seiten und Spiel-JS (nur Kommentare in `api.php` Z. 3–4 und Legacy-Endpunkt `?f=gamestate`, beides Server).
  - `_baseRev`: nur in `api.php` (Server, Z. 305–332) – Client sendet es nur aus dem Kern.
  - `AbortSignal.timeout(`: `Leiterspiel-quiz/js/leiterspiel.js` Z. 48 und `designer.html` Z. 298 prüfen die Brett-/Designer-API (`_LS_BOARDS_API`), keinen Spielstand – erklärt, bleiben.
  - `session-guard`: 5 Kommentare (Labyrinth `labyrinth.js` ×2, `play.js`, `play.html`; `quizpfad.js`; Vorlage) auf `js/game-session.js` umgestellt; Kopfkommentare in `game-session.js` angepasst (nur Kommentare, Guard-Code unverändert). Rest: nur noch Doku/Plan/Übergabe/CLAUDE.md (→ AP-6.doc: `CLAUDE.md` Projektbaum + Abschnitt „Beitritt erst nach Spielstart“, `docs/architektur.md`, `docs/spiele/quizpfad.md`, `risiko-quiz.md`, `schiffeversenken.md`, `_templates/README.md` ist bereits bereinigt).
- **Verwaiste Funktionen:** Skript prüft jede Funktionsdeklaration/Wrapper-Methode der migrierten Spiele auf Aufrufer (Wortgrenze, über alle `*.js`/`*.html`/`*.php`, also auch `onclick`-Strings und Cross-Includes). Treffer ohne Aufrufer – **alle vor der Migration entstanden und nicht von ihr verursacht, deshalb stehen gelassen** (nicht anfassen, wenn Zweifel): `risiko-quiz/js/shared.js` `saveGamesRegistry` (öffentliche API, in `docs/spiele/risiko-quiz.md` schon als „ohne Aufrufer“ vermerkt), `createTeam`, `findSubSubcategoryForQuestion`; `risiko-quiz/js/admin.js` `mkCollapseBtn`; `Leiterspiel-quiz/js/leiterspiel.js` `renderTeamConfigList`; `Labyrint-Quiz/js/maze.js` `_getOpenNeighborCount`, `js/play.js` `getDoorOnPassage`, `js/renderer.js` `getCellFromClick`/`startPulseLoop`/`stopPulseLoop`; `schiffeversenken/index.html` `coordKey`/`parseCoord`; `quizpfad/js/quizpfad-admin.js` `previewMD`/`importMD`/`saveAll` (Legacy-Editor); `just-one/js/wordlist-shared.js` `totalWords`; `vorschlaege.html` `getLeafPaths`. **Entfernt wurde keine Funktion** außer dem Zeichenlisten-Duplikat oben.
- **`js/session-guard.js` gelöscht** (`git rm`); Grep ergibt keine Seite mit Verweis; Testserver liefert 404 für die Datei, kein Seiten-Request darauf (167 Script/CSS-Requests von 25 Seiten geprüft, 0 Fehler).
- **Tests umgestellt** (`tests/game-session.guard.test.js`): `FILES` nur noch `js/game-session.js`; `both()` führt das Szenario nur noch gegen eine Datei aus (kein Ergebnisvergleich), Testinhalte unverändert. Entfallen sind der Quelltext-Gleichheits-Test (er prüfte die Kopie gegen die gelöschte Datei; die Aussage „globale Namen und Texte vorhanden“ bleibt als kleiner Test `Guard: game-session.js definiert die globalen Namen und Texte`) und der Doppeleinbindungs-Test (nur mit zwei Dateien sinnvoll). **Testanzahl 169 → 168** (Guard-Datei 11 → 10).
- **Vorlage `_templates/spielverwaltung/game-session-setup.js` (Abnahme AP-6.1):** (a) `xxResetGame` setzt `takenTeams = []` ausdrücklich, Kommentar berichtigt (sgMarkReset leert nur ein vorhandenes Array). (b) `xxOnUpdate`: `finished` vor der Teamwahl; nach erfolgreichem `reconnect` wird normal weitergerendert. (c) Roster: `roster.forget` löscht die Viewer-Id; Just One/Insider/Hochstapler (`handleKicked`) beenden **vorher** den Sync (`sub.unsubscribe()`), sonst würde ungefiltert weitergepollt. Vorlage zeigt es jetzt genauso (`xxSub.unsubscribe()` vor `forget`, Hinweis auf `setViewerId('*')` als Alternative, neue Zeile in „Bekannte Fallen“).
- **Cache-Bust:** `game-session.js?v=6` auf allen 25 Einbindungsseiten; `risiko-quiz/js/shared.js?v=3` (admin.html Root, risiko-quiz admin/index/practice/view); `labyrinth.js?v=5`, Labyrinth `play.js?v=3`, `quizpfad.js?v=3`.
- **Hinweise für AP-6.doc:** `CLAUDE.md` (Kopfzeile „game-session.js … ersetzt bis Phase 6 session-guard.js“, Projektbaum-Eintrag `session-guard.js`, Abschnitt „Beitritt erst nach Spielstart + Reset“ mit „Stand Kern-Umbau“, Version `?v=`); `docs/architektur.md` §7 (Guard-Parallelbetrieb, `?v=5`→`?v=6`); `docs/spiele/quizpfad.md`, `risiko-quiz.md`, `schiffeversenken.md` (Erwähnungen von `session-guard.js`); Datei-Map-Abschnitt „Session-Guard“ ist bereits angepasst.
- **Tests:** `node --check` aller geänderten JS ok; Inline-Skripte aller 25 geänderten HTML-Seiten per `new Function` geparst (0 Fehler); `node tests/run-tests.js` **168/168**. Browser (siehe Testprotokoll). **Nicht getestet:** T6 (Offline) und T7/T8 (nicht gefordert, nur Löschen als Aufräumen genutzt); T4 bei Just One/Insider/Hochstapler (kein Reset-Konzept, Guard dort nicht aktiv); eine komplette Spielrunde (nur Beitritt/Kick/Reconnect/Reset); die geänderte Vorlage wurde nur syntaktisch (`node --check`) geprüft, nicht erneut mit simuliertem Server ausgeführt.
- **Neue Altfehler:** keine neuen. Beobachtung (nicht Phase 6): ein `?f=…-game` mit ungültigem Prefix liefert HTTP 400 (nur eigener Tippfehler im Test).

---

### AP-6.rev: Unabhängiges Review Phase 6 (Gesamtabnahme)

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-6.1, AP-6.2

**Ziel & Kontext:**
Gesamtprüfung: Projektziel (Abschnitt 1) erreicht? Nicht-Ziele eingehalten
(Diff `api.php` seit Planbeginn leer, keine geänderten localStorage-Schlüssel,
Codenames unberührt)? Nur lesend.

**Akzeptanzkriterien:**
- [x] Bericht mit Befunden; keine Datei verändert.

**Tests:**
- entfällt.

**Übergabenotiz:**
- **Urteil:** Merge nach `main` möglich; 0 kritisch, 2 mittel, 3 gering, keine Regression im Spielcode. Stand vor Planbeginn: `b676f1e`.
- **Projektziel erreicht**, Nicht-Ziele eingehalten: `api.php` unverändert, localStorage-Schlüssel maschinell verglichen (neu nur `ls_myteam_`, `rq_myteam_`), Codenames und Solo-Spiele unberührt.
- **M1 (Vorlage, reproduziert):** Roster-Schülerseite abonniert nach `reconnect === null` ungefiltert (`game-session-setup.js` ~Z. 279). Echte Spiele nicht betroffen. → AP-6.fix1.
- **M2 (Vorlage, reproduziert):** `onCreated` übernimmt den neuen Stand nicht, `xxStartGame` direkt nach „Neues Spiel“ wirft `TypeError` (~Z. 104). → AP-6.fix1.
- **G1** veraltete Doku-Stellen → AP-6.doc: `?v=5` in `docs/spiele/{hochstapler,insider,just-one,labyrinth,leiterspiel,quizpfad,risiko-quiz}.md` und `docs/architektur.md`; `session-guard.js` in `CLAUDE.md` (Projektbaum, Beitritt/Reset) und `docs/architektur.md`. **G2** `_templates/README.md` nennt QuizPfad „ohne Spielverwaltung“ → AP-6.fix1. **G3** Einzelspiel-ZIPs ohne `js/` → N19.
- **ZIP über alle Phasen:** Das normale Delta enthält nur Änderungen seit dem letzten ZIP. Am Planende `create-zip.ps1 -Full` verwenden.

---

### AP-6.fix1: Korrekturen aus der Gesamtabnahme

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-6.rev

**Ziel & Kontext:**
Vorlage `_templates/spielverwaltung/game-session-setup.js`:
M1 (Roster-Schülerseite darf nie ungefiltert laden; am einfachsten wie Just One
erst nach Beitritt/Reconnect abonnieren), M2 (`onCreated` übernimmt `gameState`
und abonniert wie `onEnter`), G2 (`_templates/README.md`, falsches Beispiel).

**Betroffene Dateien:**
- `_templates/spielverwaltung/game-session-setup.js`, `_templates/README.md`

**Akzeptanzkriterien:**
- [x] Vorlage mit `tests/helpers/fake-env.js` ausgeführt: kein GET/SSE ohne `playerId` auf der Roster-Schülerseite vor, nach und ohne Beitritt; nach dem Beitritt läuft das Abo mit der eigenen Id.
- [x] Anlegen → Start ohne Neuladen funktioniert, Beitritte kommen bei der Lehrkraft an.

**Tests:**
- `node --check`, Probelauf im Temp-Ordner, Kern-Tests.

**Übergabenotiz:**
- M1: Roster-Schülerseite (`xxPlayEnter`/`xxSubmitName`/`xxOnRosterUpdate`) lädt nur mit gespeicherter Id oder `'*'`; Abo erst nach erfolgreichem `reconnect`/`join` (Hilfsfunktion `xxPlayStartSub`). Bei `reconnect === null` wird die Viewer-Id sofort wieder auf `'*'` gesetzt, kein Abo vor dem Beitritt. Nach Kick: Sync beenden, `forget`, `setViewerId('*')`; erneuter Beitritt abonniert wieder.
- M2: `onCreated`/`onEnter` rufen gemeinsame Hilfsfunktion `xxAdopt(code, gs, restore)` (gameState, resetCount, Screen, Abo).
- G2: README-Beispiel „ohne Spielverwaltung“ ist jetzt Memory (`#setup-screen → #game-screen → #result-screen`); QuizPfad hat Spielverwaltung.
- Falle-Kommentare im Kopf der Vorlage angepasst. Nur `_templates/` und Plan geändert.

**Testprotokoll:**
- Probelauf (Temp-Ordner `C:/tmp/fix1probe/probe.js`, Vorlage mit `viewerFilter:true`, `fake-env.js`, simulierter Server): alle GET- und SSE-URLs der Roster-Schülerseite enthalten `playerId` in den Fällen neues Gerät wartet (kein Abo), Beitritt (SSE mit eigener Id), gespeicherte Id gültig, gespeicherte Id ungültig (kein Abo, Schlüssel gelöscht), Kick (0 Requests danach), erneuter Beitritt.
- Team-Teil: `selector.create()` → `xxStartGame` ohne Neuladen (phase playing), Beitritt per `seat.claim` kommt über SSE bei der Lehrkraft an (`takenTeams [0]`), `xxResetGame` (resetCount erhöht, takenTeams leer), Spielende gespeichert.
- `node --check` ok, `node tests/run-tests.js`: 168 bestanden, 0 fehlgeschlagen.

---

### AP-6.doc: Abschlussdokumentation

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-6.rev

**Ziel & Kontext:**
CLAUDE.md → Abschnitt „## Spielverwaltung": Storage-Objekt-Kopiervorlage,
Spielwähler-JS und Code-Badge-Code durch Beschreibung des Kerns + Verweis auf
`_templates/spielverwaltung/game-session-setup.js` ersetzen (Konzept, Endpunkte,
Pflichtfelder, Saves-Tabelle bleiben). Neue verbindliche Regel analog zur
Fragendatenbank: „Neue Multi-Device-Spiele nutzen `js/game-session.js`; keine
eigenen Storage-Kopien." `docs/architektur.md` §7 (Tabelle + Text),
`docs/entwicklung.md` (Neues Spiel anlegen), `docs/README.md`, Datei-Map.
CLAUDE.md → „Beitritt erst nach Spielstart + Reset": Überschrift und
Anleitung auf `js/game-session.js` umstellen, `js/session-guard.js` aus dem
Projektbaum entfernen. Danach Merge, Push, ZIP.

**Akzeptanzkriterien:**
- [x] CLAUDE.md enthält keinen Copy-Paste-Storage-Code mehr; neue Regel vorhanden.
- [x] Doku und Datei-Map vollständig.

**Tests:**
- entfällt; Links prüfen.

**Übergabenotiz:**
- **CLAUDE.md → „## Spielverwaltung“:** Entfernt wurden das Copy-Paste-Storage-Objekt (`XxxStorage`, ~90 Zeilen), das zweite Spielwähler-HTML (Card-Wrapper `.gs-container`), der Spielwähler-CSS-Block (`#game-selector` fixed + `.gs-container`; widersprach dem kanonischen Markup und `css/spielwaehler.css`, die Klassen für Beitrittsscreens stehen in `_templates/spielverwaltung/gs-styles.css`), der Spielwähler-JS-Block (`showGameSelector`, `createNewGame`, `_gsEnter`, `_gsDelete`, `resetToSelector`) und der Code-Badge-Code. Ersetzt durch den Abschnitt „Spielwähler, Storage und Code-Badge (Kern)“ (Beschreibung, Hoisting-Regel kurz erhalten, Verweis auf `_templates/spielverwaltung/game-session-setup.js`) und die neue verbindliche Regel „Neue Multi-Device-Spiele: Kern `js/game-session.js` verwenden“ (Bausteine-Tabelle, bekannte Fallen). Unverändert geblieben: Konzept & Ablauf, Dateistruktur, Endpunkte, `gameState`-Pflichtfelder, Schüleransicht-Screens, Verantwortlichkeiten, Saves-Tabelle, einheitlicher Spielwähler-Look (Markup, Fallstricke). In den `view.html`-Snippets steht `XxxStorage.subscribe` jetzt als `storage.subscribe` (Spiel-Wrapper).
- **Weitere CLAUDE.md-Stellen:** Projektbaum (`session-guard.js` entfernt, `game-session.js` mit `?v=6`, Wrapper-Hinweise bei Just One/Insider/Hochstapler statt „Duplikat“), Überschrift und Anleitung „Beitritt erst nach Spielstart + Reset“ auf `js/game-session.js`, Kopiervorlagen-Tabelle (Selector-Beschreibungen), Schiffeversenken-Poll 500 ms (`pollMs`, stand noch auf 300 ms).
- **docs:** `architektur.md` §3, §5, §7 (Kern nicht mehr „im Aufbau“, Parallelbetrieb-Absatz ersetzt, `?v=6`), `entwicklung.md` (Abschnitt „Kern statt Storage-Kopien“, 168 Tests, Checkliste neues Spiel, ZIP `-Full`), `README.md` (Kern, spielwaehler.css, _templates, tests/tools), `docs/spiele/{hochstapler,insider,just-one,labyrinth,leiterspiel,quizpfad,risiko-quiz}.md` auf `?v=6`, `risiko-quiz.md` und `schiffeversenken.md` (session-guard gelöscht), `schiffeversenken.md` Poll 500 ms; `_templates/README.md` (Card-Wrapper-Aussagen).
- **Datei-Map** (Memory): `?v=6`, Abschnitt „Dokumentation nach Phase 6“, Frontmatter.
- **Offen:** `_templates/spielverwaltung/index-selector.html` ist noch das ältere Inline-Stil-Markup ohne `gs-screen` (CLAUDE.md und `_templates/README.md` nennen es jetzt Legacy). Beim AP nur Doku erlaubt; als Vorlagen-Aufräumen für Phase 7 oder später vormerken. Der Verweis „G3 (Härtung Phase 6)“ in den Roster-Spiel-Docs meint eine frühere Härtungsrunde, nicht diese Phase, und blieb stehen.
- **ZIP:** Entscheidung des Betreibers: kein ZIP nach Phase 6; erst am Ende von Phase 7 `create-zip.ps1 -Full`, weil das normale Delta die früheren Phasen nicht enthält.
- **Merge-Commit:** folgt durch Orchestrator.

---

### Phase 7: Nachtrag – Altbestandsfehler

Auf Wunsch des Betreibers (2026-12-16) werden die unterwegs gefundenen
Altfehler gesammelt (Abschnitt 11) und hier behoben. Anders als in den
Migrationsphasen ist sichtbares Verhalten hier ausdrücklich zu ändern, aber
nur so weit, wie es der jeweilige Eintrag verlangt. `api.php` bleibt
unverändert, solange der Betreiber es nicht für einen Eintrag freigibt.
Freigegeben ist es für N1 (2026-12-16).
Branch `sv-phase-7`; Merge und Push wie in den anderen Phasen. Das ZIP (einmalig, `create-zip.ps1 -Full`) entsteht erst am Ende von Phase 7 und enthält alle durchgeführten Phasen (Wunsch des Betreibers).

### AP-7.1: Sammelliste bestätigen und zuschneiden

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-6.doc

**Ziel & Kontext:**
Nur lesend am Code. Jeden offenen Eintrag aus Abschnitt 11 am aktuellen Stand
prüfen: reproduzieren oder am Quelltext belegen, Ursache und kleinste Lösung
notieren, Eintrag einem AP zuordnen (7.2–7.4, bei Bedarf neue APs ergänzen).
Einträge, die eine Entscheidung des Betreibers brauchen, dem Orchestrator melden.

**Betroffene Dateien:**
- `PLAN-spielverwaltung.md` (Abschnitt 11, AP-7.2–7.6)

**Akzeptanzkriterien:**
- [x] Jeder Eintrag ist bestätigt, widerlegt oder zur Entscheidung vorgelegt.
- [x] AP-7.2–7.6 nennen konkrete Dateien, Lösungen und Testpfade.

**Tests:**
- entfällt (Reproduktionen im Testprotokoll).

**Übergabenotiz:**
- **Ergebnis:** Kein Eintrag widerlegt. N15 ist auf QuizPfad und Leiterspiel eingegrenzt, N4 betrifft alle acht Spiele. Neu: N21. Befunde stehen je Eintrag in Abschnitt 11.
- **Belegart:** Reproduziert per Node gegen den Testserver: N1, N5, N7, N8, N11, N12, N17, N21; offline im Speicher-Nachbau: N18. N3 nur auf der Serverseite geprüft, N6 nur als Logik nachgestellt. Alle übrigen „nur aus dem Code“. **Nichts davon wurde im Browser geprüft**; die APs müssen den Fehler dort vor der Korrektur einmal zeigen.
- **Zuschnitt und Reihenfolge:** AP-7.2 (alle Kern-Änderungen, `?v=` steigt nur einmal) zuerst. Danach dürfen AP-7.3 (Risiko) und AP-7.4 parallel laufen; AP-7.5 nach AP-7.4 (gleiche Dateien). AP-7.6 (Werkzeug, Vorlagen) ist unabhängig. AP-7.5 und AP-7.6 sind neu.
- **Modell AP-7.4:** von sonnet auf opus geändert, weil die `api.php`-Regel den Schutz der Geheimfelder betrifft.
- **Entscheidungen des Betreibers (jeweils mit Empfehlung):** E7 Einzelspiel-ZIPs weiter anbieten? Empfehlung: ja, gemeinsame Ordner und die drei fehlenden Spiele ergänzen (AP-7.6); sonst Funktion und `dist/` entfernen. E8 N9, N12 und den Rest von N17 akzeptieren? Empfehlung: ja. Nur E7 hält ein AP auf (AP-7.6, Teil N19).
- **Vorentscheidung des Orchestrators (2026-12-17), Betreiber kann widersprechen:** E7 = ja (Einzel-ZIPs ergänzen), E8 = ja (N9, N12, Rest von N17 akzeptiert). Der Betreiber hat Phase 7 ohne Rückfrage bis zum Gesamt-ZIP beauftragt; beides ist leicht umkehrbar.
- **Zeilennummern** gelten für den Stand ddb5bde; vor dem Ändern per Suche nachziehen.

---

### AP-7.2: Kern-Änderungen und Härtung der Ids

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-7.1

**Ziel & Kontext:**
Sammelliste N2, N3, N11, N17, N18, N21. Einziges AP der Phase, das
`js/game-session.js` ändert. TDD: zuerst rote Tests, dann Umsetzung.

**Aufgaben:**
1. **N21** `mutate`: Viewer-Id zu Beginn festhalten und für Laden, jeden POST und jede Wiederholung desselben Aufrufs verwenden. `roster.join` setzt die Id vorher, bleibt also richtig.
2. **N11** `gsCreateRoster.join`: ist die Id schon in `players`, nichts speichern und den geladenen Stand zurückgeben (`mine`/`joinRev` wie bisher setzen). Der Test „Re-Join speichert unverändert“ in `tests/game-session.roster.test.js` (~140) beschreibt das alte Verhalten und wird bewusst angepasst; Kopfkommentar nachziehen.
3. **N17** `gsCreateTeamSeat`: gespeicherte Wahl als `"<teamId>|<resetCount>"` (aus dem Stand nach `claim`, fehlend = 0). `saved()` liefert weiter nur die Zahl (`parseInt` liest auch das neue Format). `reconnect` verwirft die Wahl, wenn der Zusatz vorhanden ist und nicht zu `gs.resetCount` (fehlend = 0) passt. Alte reine Zahlen gelten wie bisher.
4. **N18** `save` ohne Server und ohne `withTakenTeams`: `takenTeams` aus dem gespeicherten localStorage-Stand übernehmen, falls dort ein Array steht. `stripTakenTeams:false` bleibt ausgenommen.
5. **N3** `gsCreateSelector.show()`: nur Codes nach `/^[A-Z0-9]{4,6}$/` anzeigen (wie `requireValidCode` in `api.php`). Danach `_rqSelectorStorage` in `risiko-quiz/js/admin.js` (~44–53) entfernen und `_rqCore` direkt übergeben.
6. **Helfer** `gsSafeId(v)` (`/^[A-Za-z0-9_-]{1,64}$/`, sonst `''`) und `gsSafeNum(v, fallback)` (endliche Zahl, sonst Ersatzwert; `null` bleibt `null`) im Kern, für AP-7.3 und AP-7.5 mitbenutzt.
7. **N2** in den `sanitize`-Hooks von Just One, Insider und Hochstapler Einträge mit ungültiger Id verwerfen: `players`, `turnOrder`, Schlüssel von `clues`/`votes` und deren Ziele, `guesserId`/`masterId`/`insiderId`/`impostorIds`, `runoffIds`, `votedId`, `speakOrder` (soweit vorhanden). `null` und fehlende Felder bleiben unverändert, denn gefilterte Stände enthalten sie regulär nicht.
8. `game-session.js?v=7` auf allen Einbindungsseiten (25); `?v=` der geänderten Spieldateien ebenfalls erhöhen.

**Betroffene Dateien:**
- `js/game-session.js`, `tests/`, `risiko-quiz/js/admin.js`, `just-one/js/shared.js`, `insider/js/shared.js`, `hochstapler/js/shared.js`, alle 25 Einbindungsseiten (nur `?v=`)

**Akzeptanzkriterien:**
- [x] Je Aufgabe 1–7 ein Test, der ohne die Änderung rot ist; alle Kern-Tests grün.
- [x] Stände mit ungültigen Ids oder Codes erzeugen keine Karte, keinen Chip und keinen Abstimmungsknopf; gültige Stände bleiben durch `sanitize` inhaltlich gleich.
- [x] Gerät mit alter gespeicherter Teamwahl (reine Zahl) verbindet sich nach dem Update wieder.
- [x] `?v=6` kommt auf keiner Seite mehr vor; Adapter in Risiko ist weg, Spielliste dort unverändert bedienbar.

**Tests:**
- `node tests/run-tests.js`; Browser: Spielwähler in einem Team-Spiel, einem Roster-Spiel und Risiko; Beitritt, F5, Kick, Abstimmung in Insider oder Hochstapler, Hinweis in Just One; Gerät schließen → Reset → anderes Gerät nimmt das Team → altes Gerät kommt zur Teamwahl.

**Übergabenotiz:**
- **Commits:** 05575f7 (rote Tests), 93d27c2 (N21), b0dec96 (N11), 2171b33 (N17), 75aacc0 (N18), e063b00 (N3), 23ad41a (Helfer), 9a25b77 (N2, `?v=7`, Vorlage).
- **N21:** `mutate` bildet den `playerId`-Anhang einmal vor dem ersten `await`; GET, POST und 409-Wiederholungen nutzen ihn. Ohne Id zu Beginn (Lehrkraft) bleibt er leer. `load`, `subscribe` und Poll verwenden weiter die jeweils aktuelle Id.
- **N11:** Re-Join bricht das `mutate` ab und gibt den geladenen Stand zurück; `joinRev` = dessen `_rev`. Nur der im AP genannte Test wurde angepasst.
- **N17, Abweichung vom AP-Text:** Das Format `"<teamId>|<resetCount>"` steht **nicht** in `xx_myteam_<CODE>`, sondern daneben in `xx_myteam_<CODE>_rc`. Grund: Sechs bestehende Tests legen den Wert unter `savedKey` als reine Zahl fest, und nur der Re-Join-Test durfte geändert werden. Wirkung wie verlangt; zusätzlich kommt eine noch gecachte Altseite mit dem Wert zurecht. Ein Zusatz zu einem anderen Team wird ignoriert. `claim` schreibt, `forget`, `lost-seat`, Guard-Kick und verworfenes `reconnect` löschen beide Schlüssel. Außerhalb des Kerns liest oder schreibt keine Stelle diese Schlüssel direkt.
- **N18:** gilt nur ohne Server. Schreibt während der Serverprüfung ein anderes Fenster, gilt dessen Belegung.
- **N3:** Filter in `show()`; Adapter in `risiko-quiz/js/admin.js` entfernt (`admin.js?v=3`).
- **Helfer:** `gsSafeId(v)`: Text oder endliche Zahl, Rückgabe immer Text. `gsSafeNum(v, fallback)`: nimmt auch Zahlen als Text (`'42'` → 42), ohne Ersatzwert 0, `null` bleibt `null`, **`undefined` wird zum Ersatzwert** (fehlende Felder vor dem Aufruf prüfen, sonst legt `sanitize` sie neu an). Zusätzlich `gsDropBadIds(gs, {ids, lists, maps, votes})`, damit die Prüfung nicht dreimal kopiert wird.
- **N2:** Einziges je erzeugtes Id-Format ist `p-<zeit36>-<zufall36>` (geprüft in der Git-Historie der drei Spiele). Zusätzlich geprüft: `struckIds` (Just One). Ungültige Einzelfelder werden `null`.
- **Für AP-7.3 bis 7.5:** Kern muss nicht mehr geändert werden (`?v=7` bleibt). Stand der geänderten Dateien: `just-one|insider|hochstapler/js/shared.js?v=3`, `risiko-quiz/js/admin.js?v=3`. AP-7.4: Durch N21 tragen Schülergeräte ihre `playerId` jetzt bei jedem Schreiben; die enge Serverregel aus N1 bleibt wegen gecachter Altseiten trotzdem nötig. AP-7.5: Zahlen am besten in denselben `sanitize`-Hooks klemmen.
- **Nebenfund:** N22 (Abschnitt 11).
- **Für AP-7.doc:** `?v=6` und `_rqSelectorStorage` stehen noch in `docs/`, `CLAUDE.md` und der Datei-Map; `_rc`-Schlüssel, Helfer und Re-Join-Verhalten nachtragen. Die Datei-Map liegt außerhalb des Worktrees und wurde nicht geändert. Dashboard: nicht aktualisiert (macht der Orchestrator, Regel 18a).

---

### AP-7.3: Risiko-Quiz: Altfehler

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-7.2

**Ziel & Kontext:**
Sammelliste N5, N6, N7, N14, N16 und der Risiko-Teil von N4. Disjunkt zu AP-7.4/7.5.

**Aufgaben:**
1. **N7** (zuerst, mit Node-Test): `autosave()` (`game.js` ~657) ohne `withTakenTeams` über `StorageManager.mutate` mit einem tief kopierten Schnappschuss. Gleiche `liveQuestion.id` im Serverstand: `stealCandidates` nach `teamId` vereinigen; `teamPassedQuestion` und `autoResolved`/`autoCorrect`/`selectedMc*` übernehmen, solange der Schnappschuss die Frage noch nicht aufgelöst hat. `pendingCellAction` prüfen (bewusst gelöscht oder nur noch nicht gesehen). `takenTeams` und `_rev` aus dem Serverstand, `resetCount` aus dem Schnappschuss. Alle Saves laufen durch **eine** Warteschlange, damit die Reihenfolge stimmt; Start/Reset bleiben Plain-Saves mit `withTakenTeams`, aber in derselben Warteschlange. Ergebnis `null` → Plain-Save als Rückfall. Auch `menu-save` (~1888) umstellen.
   Die Lehrkraft entfernt derzeit nirgends einzelne Einträge aus `stealCandidates` (neue Frage = neue `id`), Vereinigen holt also nichts Abgearbeitetes zurück.
2. **N7**, zweite Quelle: `selectMcOption` (`view.html` ~987–1015) auf `mutate` umstellen.
3. **N5** `_rqCore.serialize`: `phase` aus `status` setzen (wirkt für `save`, `mutate` und Offline-Registry). Alte Spiele zeigen den richtigen Status nach dem nächsten Speichern. Totes Label `paused` entfernen.
4. **N6** `game.js` 323: `slotSourceCollapsed.set(cat.id, !collapsed)`. Ebenso `risiko-quiz/js/admin.js` 330/377/429: `isCollapsed(id, map)` statt `map.get(id)` negieren.
5. **N14** `resetGame`/`replayGame`: `activeTeamIds` behalten; Zeile 487 behandelt eine leere Liste wie „alle“.
6. **N16** stille Hilfsfunktion, die Modal, Fragen-Timer, Team- und Zellen-Abfragen sowie `currentQuestionId`, `currentSlot`, `stealPhase`, `modalResolved` und `scoresBeforeQuestion` zurücksetzt, ohne zu werten oder zu speichern; Aufruf am Anfang von `resetGame` und `replayGame`.
7. **N4** Risiko: in `_sanitizeState` (`shared.js`) mit den Helfern aus AP-7.2 klemmen: `team.id`, `team.score`, Verlaufseinträge `difficulty`/`scoreChange`. Anzeigestellen: `game.js` 520–525, 906, 909, 917, 1730, 1767; `view.html` 781, 981. Team-Ids bleiben Zahlen.

**Betroffene Dateien:**
- `risiko-quiz/js/game.js`, `js/admin.js`, `js/shared.js`, `risiko-quiz/*.html` und Wurzel-`admin.html` (nur `?v=`, dazu `view.html` inhaltlich), `tests/risiko-storage.test.js`

**Akzeptanzkriterien:**
- [x] Spielliste zeigt Setup, Läuft und Beendet richtig („Pausiert“ gibt es im Spiel nicht).
- [x] Erster Klick klappt eine Kategorie auf, in „Spielfeld konfigurieren“ und im Editor des Risiko-Admins.
- [x] Eine Meldung „Ich weiß es!“ übersteht ein gleichzeitiges Speichern der Lehrkraft (Test erzeugt den Konflikt; ohne Änderung rot).
- [x] Nach Reset und „Nochmal spielen“: kein offenes Modal, kein Timer wertet nach, die bisherigen Teams sind vorausgewählt.
- [x] Reset während eines laufenden Autosaves gewinnt: Der alte Stand kommt nicht zurück.

**Tests:**
- `node tests/run-tests.js`; Browser mit Lehrkraft + zwei Schülergeräten: MC, offene Frage mit Stehlen, Reset bei offenem Modal, T3, T4, T5.

**Übergabenotiz:**
- **Commits:** 0828db0 (rote Tests, 19 rot), ecb0b11 (N7 Lehrkraft, N4, N5, N14, N16, N6 Spielfeld), 603a186 (N7 Schülergerät), 561b9ef (N6 Risiko-Admin, Label „Pausiert“, `?v=`). Stand: `shared.js?v=4` (fünf Seiten), `game.js?v=4`, `risiko-quiz/js/admin.js?v=4`. Kern und `api.php` unverändert.
- **N7, Aufbau:** `rqMergeTeacherState(snap, srv, handledCell)` in `shared.js` ist die reine Zusammenführung. `StorageManager.saveTeacherState` ist die Warteschlange: Autosave = `mutate` mit dieser Funktion, Start/Reset (`withTakenTeams`) = Plain-Save an seiner Stelle der Reihe. `autosave()` und `menu-save` gehen nur noch darüber. Ein **wartender** Autosave wird durch den neueren ersetzt (kein Rückstau bei langsamem Netz). Nicht in der Warteschlange: das Anlegen in `createNewGame` (erster Save, wird abgewartet) und `kickTeam` (eigenes CAS über `seat.release`).
- **N7, Feldregeln.** `view.html` schreibt ausschließlich die ersten fünf Zeilen. **Punkte, `history`, `session.playedQuestions/playedCells` und Teamwechsel schreibt das Schülergerät nicht**, auch nicht bei MC (anders als in Schiffeversenken): Es trägt nur die Antwort ein, gewertet wird einmal auf der Lehrkraft-Seite. Doppelt zählen kann daher nichts.

| Feld | Regel | Grund |
|---|---|---|
| `liveQuestion.stealCandidates` | gleiche Frage (`id` **und** `openedAt`): Vereinigung nach `teamId`, Eintrag der Lehrkraft hat Vorrang | Die Lehrkraft entfernt nie einzelne Einträge; `openedAt` trennt eine erneut geöffnete Frage von der alten |
| `liveQuestion.teamPassedQuestion` | vom Server, solange die Lehrkraft die Frage nicht gewertet hat | danach hat sie es verarbeitet und bewusst auf `false` gesetzt |
| `liveQuestion.autoResolved`, `autoCorrect`, `selectedMcIndex`, `selectedMcIndices` | vom Server, wenn `autoResolved` gesetzt und noch nicht gewertet; sonst Lehrkraft | Das Gerät schreibt die Auswahl nur zusammen mit `autoResolved`; eine Vormerkung der Lehrkraft verliert gegen die Antwort |
| `pendingCellAction` | vom Server; entfällt, wenn sie die zuletzt verarbeitete ist (`handledCellAction`), eine Frage offen ist oder das Spiel nicht läuft | unterscheidet „bewusst gelöscht“ von „noch nicht gesehen“; `gameData` enthält das Feld nicht mehr |
| `takenTeams` | vom Server; nur wenn der Server den Reset der Lehrkraft noch nicht kennt (kleinerer `resetCount`), aus dem Schnappschuss | Beitritt/Kick sind eigene CAS-Schreibzugriffe |
| `_rev` | vom Server | wird dort verwaltet |
| `resetCount` | Lehrkraft; ist der Server weiter (zweiter Lehrkraft-Tab), wird **nicht** gespeichert, auch nicht als Rückfall | der alte Stand darf einen Reset nicht überschreiben |
| `liveQuestion` bei anderer oder geschlossener Frage, übrige `liveQuestion`-Felder, `teams`, `session`, `status`/`phase`, `currentTeamIndex`, `activeTeamIds`, `boardSlots`, `meta` | Lehrkraft | schreibt nur sie |

  „Gewertet“ heißt `resolved` **oder** Eintrag in `session.playedQuestions`, weil „Weiß nicht“ `resolved` nie setzt.
- **N7, Zeitverhalten:** Der Schnappschuss entsteht beim Aufruf, `gameData` wird durch das Speichern nie verändert, neuere lokale Eingaben bleiben. Ein hängender Save hält die Reihe höchstens 10 s auf (`_SAVE_LIMIT_MS`); trifft er später ein, scheitert er am CAS und wird nicht wiederholt. `null` → Plain-Save, außer ein neuerer Stand wartet schon.
- **N7, Echo:** `handleTeamAction` übernimmt eine MC-Auswahl ohne `autoResolved` nicht mehr. Sie konnte nur das Echo des eigenen Speicherns sein und setzte eine neuere Auswahl der Lehrkraft zurück.
- **N7, Schülergerät:** `selectMcOption` per `mutate`. Schlägt das Speichern fehl, erscheint keine Auflösung mehr und die Antwort bleibt wählbar (vorher farbig markiert, aber nicht gespeichert). `selectCell` lehnt außerhalb von `running` ab.
- **Rest bei N7 (akzeptiert):** Der Rückfall-Plain-Save kann eine gleichzeitige Meldung weiterhin überschreiben (nur nach Fehler oder sechs Konflikten); hängt er selbst über 10 s und kommt danach doch an, überschreibt er einen neueren Stand. Ein Autosave braucht jetzt Laden + Schreiben: Wer die Lehrkraft-Seite im selben Augenblick neu lädt, verliert die letzte Aktion etwas eher als vorher. Eine noch gecachte alte `view.html` schreibt weiter per Plain-Save.
- **N5:** `_rqSerialize` schreibt `phase = status`. Kein Code liest `phase` im Risiko-Stand (Guard `isStarted` über `status`; Kern nur in der Offline-Registry; `api.php` nur in der Registry, Filter sind für Risiko `null`; Übungsmodus ohne Spielstand). Stände ohne `status` bekommen kein `phase`.
- **N4:** `_sanitizeState` klemmt `team.id`, `team.score`, `history[].difficulty/scoreChange`, nur wenn vorhanden; `null` bleibt. Ungültige Id → 0. Alle fünf Seiten mit `shared.js` laden den Kern davor (auch `practice.html` und Wurzel-`admin.html`).
- **N16:** `discardQuestion()` am Anfang von `resetGame`/`replayGame`; beendet zusätzlich die Zellen-Abfrage und den um 500 ms verzögerten Endbildschirm. `timerExpired` verwirft sein Ergebnis, wenn währenddessen zurückgesetzt wurde. **Schülergerät:** Der Timer dort ist reine Anzeige und Ton und schreibt nie; alle Aktionen brechen nach einem Reset ab (`liveQuestion` ist leer).
- **N14:** Eine leere `activeTeamIds`-Liste gilt im Teams-Screen als „alle“.
- **Neu gefunden und mitbehoben: N23** (leeres `{}` wird über PHP zu `[]`), weil die Regel „gewertet“ auf `playedQuestions` aufbaut. Neu, nicht behoben: N24.
- **Für AP-7.doc:** `docs/spiele/risiko-quiz.md` (Feldtabelle, Warteschlange, Einschränkungen N5–N7, N14, N16 streichen, `?v=`), `docs/datenformate.md` (`phase`), `CLAUDE.md`/Datei-Map (`?v=`). Dashboard: macht der Orchestrator.

---

### AP-7.4: Übrige Spiele: Altfehler

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-7.2

**Ziel & Kontext:**
Sammelliste N1, N8, N10, N15. `api.php` ist nur für N1 freigegeben
(Entscheidung des Betreibers: Runde läuft mit dem anderen Hochstapler weiter).

**Aufgaben:**
1. **N1 Server:** `protectSecretRoundFields` bleibt für Insider und für jeden POST mit `playerId` unverändert. Nur bei `hs-` **ohne** `playerId` wird die neue `impostorIds` übernommen, wenn **alle** Bedingungen gelten: gleiche `num`; `secretWord` vorhanden und gleich dem gespeicherten; neue Liste nicht leer und echte Teilmenge der gespeicherten; jede entfernte Id fehlt auch in den gesendeten `players`. Sonst wie bisher wiederherstellen. Grund: Geräte mit altem Kern im Cache können noch gefilterte Stände ohne `playerId` senden (N21).
2. **N1 Client** (`hochstapler/js/game.js` `onKick` ~258): Ist der Gekickte `votedId` und die Phase `voteClosed` oder `lastChance`, Abstimmung neu öffnen (`phase='voting'`, `votes={}`, `votedId=null`, `runoffIds=null`). Bleibt in `runoffIds` weniger als zwei, auf `null` setzen. Prüfen, ob eine Abstimmung, in der nur noch die Stimme des Gekickten fehlte, danach schließbar bleibt.
3. **N8** `schiffeversenken/index.html` 504–517: `mutate` + Plain-Save durch einen `BsStorage.save(gameState, {withTakenTeams:true})` ersetzen; `resetCount` weiter aus dem geladenen Stand fortführen.
4. **N10** `leiterspiel.js`: beim Anlegen eines neuen Spiels und beim Zurück zum Spielwähler `gameState` auf den Anfangszustand setzen (Hilfsfunktion). Der Reset-Save in `confirmQuit` muss vorher gebunden sein. Erneutes Öffnen desselben Spiels führt dessen `resetCount` weiter.
5. **N15** QuizPfad `backToJoin` und Leiterspiel `leaveGame` wie `leaveGame` in `risiko-quiz/view.html`: eigene Team-Id und Code merken, `forget`, dann `release`. Nur wenn eine eigene Id gesetzt ist; nach Kick ist sie `null`, sonst würde der Platz eines anderen Geräts frei.

**Betroffene Dateien:**
- `api.php` (nur N1), `hochstapler/js/game.js`, `schiffeversenken/index.html`, `Leiterspiel-quiz/js/leiterspiel.js`, `Leiterspiel-quiz/view.html`, `quizpfad/view.html`, zugehörige `?v=`

**Akzeptanzkriterien:**
- [x] Kick eines von zwei Hochstaplern: Server behält nur den anderen, die Runde läuft bis zur Auflösung weiter, kein „(entfernt)“ im Ergebnis; Kick des einzigen beendet die Runde wie bisher.
- [x] Skript gegen den Server: gefilterte Stände mit und ohne `playerId` ändern weder `secretWord` noch `impostorIds` (Hochstapler) oder `insiderId` (Insider).
- [x] Schiffeversenken: Beitritt während des Neustarts hinterlässt kein belegtes Team.
- [x] Neues Leiterspiel nach „Beenden“ hat eigenes `createdAt` und keinen geerbten `resetCount`.
- [x] Freiwilliges Verlassen gibt das Team sofort frei; „Zurück“ nach einem Kick gibt kein fremdes Team frei.

**Tests:**
- `php -l api.php` (Pflicht), `node tests/run-tests.js`; Browser: Hochstapler mit fünf Personen und zwei Hochstaplern (Kick in `hinting`, `voting`, `voteClosed`, `lastChance`), eine Insider-Runde; T1, T3, T4, T5 für Schiffeversenken, Leiterspiel, QuizPfad.

**Übergabenotiz:**
- **Commits:** e605660 (N1 Server), 060c0dc (N1 Client), 2459c71 (N8 und Tests für N8, N10, N15), 198ea21 (N10), 0272b28 (N15).
- **N1 Server:** Neue Funktion `isImpostorKick` in `api.php` (+23 Zeilen, 1 geändert). Trifft sie zu, wird nur `impostorIds` nicht wiederhergestellt; das Geheimwort bleibt immer geschützt. Gilt nur ohne `playerId` und wirkt nur für `hs-`, weil nur dort `impostorIds` geschützt ist. Etwas strenger als der AP-Text: Die neue Liste muss genau die gespeicherte ohne die fehlenden `players` sein (gleiche Reihenfolge, keine Duplikate), jeder Eintrag in `players` braucht eine `id`.
- **N1, Tabelle** (Skript gegen den Testserver, jeder Fall per CAS und Plain-Save; gespeichert: `[A,B]`, Wort „Apfel“; vorher 7 Abweichungen, nachher 0 von 78):

| Gesendeter Stand | Ergebnis am Server |
|---|---|
| Lehrkraft-Kick, alle Bedingungen erfüllt (A weg bzw. B weg) | übernommen: nur der andere bleibt |
| mit `playerId` (verbliebener Hochstapler, Ehrliche, Tafel `*`, gekickte Person) | wiederhergestellt |
| ohne `playerId`, `secretWord` fehlt, ist leer, `null`, falsch oder ein Array | wiederhergestellt |
| ohne `playerId`, Teilmenge, aber Person noch in `players` | wiederhergestellt |
| ohne `playerId`, `players` fehlt, leer, kein Array, Einträge ohne `id` | wiederhergestellt |
| ohne `playerId`, fremde Id, Duplikat, leere Liste, `impostorIds` als Text, `null`, Objekt, `[true]`, `[[A]]` oder fehlend | wiederhergestellt |
| neue Runde (`num` anders, auch `"1"` als Text) oder Runde `null` | übernommen wie bisher (kein Schutz) |
| Kick mit veralteter `_baseRev` | 409, unverändert |
| nach dem Kick: veralteter Lehrkraft-Save mit `[A,B]` | bleibt `[A]` |
| nach dem Kick: gefilterte Stimmabgabe (Hochstapler, Ehrliche) | Liste und Wort unverändert |
| Insider, 5 Fälle, auch ohne `playerId` | `insiderId` und Wort geschützt wie bisher |

- **N1 Client** (`game.js?v=3`): wie beschrieben. Ergänzt: Endet eine Stichwahl, weil weniger als zwei Namen bleiben, werden auch die Stimmen geleert. `finishRound` merkt sich `votedImpostor`, sonst hätte die Ergebnisseite nach einem Kick in `resolved` „Ein:e Unschuldige:r wurde gewählt“ behauptet. Fehlt nur noch die Stimme des Gekickten, bleibt die Abstimmung über „Abstimmung jetzt schließen“ schließbar.
- **N8:** ein Save mit `withTakenTeams`. **N10** (`leiterspiel.js?v=9`): `initialGameState()` liefert immer ein neues Objekt; `confirmQuit` übernimmt `resetCount` nicht mehr in den leeren Stand. **N15:** `release` wird nicht abgewartet; schlägt es fehl, bleibt der Platz belegt und die Lehrkraft kann trennen.
- **Rest bei N15 (akzeptiert):** `takenTeams` kennt keinen Besitzer. Wird ein Gerät gekickt, nimmt ein anderes das Team und drückt das alte „Verlassen“, bevor es den Kick gesehen hat, wird der fremde Platz frei (wie Risiko-Quiz).
- **Nebenfunde, nicht behoben:** N25 bis N29 (Abschnitt 11). N26 betrifft den Kern, N29 `api.php`; beides gemeldet, nicht geändert.
- **Für AP-7.5:** Kern unverändert (`?v=7`). Geänderte Dateien: `hochstapler/js/game.js?v=3`, `leiterspiel.js?v=9`.
- **Für AP-7.doc:** `docs/spiele/hochstapler.md` (Einschränkung G1 streichen, „identischer“ Geheimfeld-Schutz gilt für Lehrkraft-Kicks nicht mehr), `docs/api-referenz.md`, `CLAUDE.md` (`protectSecretRoundFields`), `docs/spiele/schiffeversenken.md`, `leiterspiel.md`, `quizpfad.md`, `?v=` in der Datei-Map. Dashboard: macht der Orchestrator.

---

### AP-7.5: Zahlenfelder in der Anzeige klemmen

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** sonnet
**Abhängigkeiten:** AP-7.2, AP-7.4 (gleiche Dateien)

**Ziel & Kontext:**
Sammelliste N4 ohne Risiko-Quiz. Werte im `sanitize`-Hook des jeweiligen
Spiels mit `gsSafeNum`/`gsSafeId` klemmen, nicht an jeder Anzeigestelle.
`sanitize` gibt es je Spiel teils mehrfach (Lehrkraft, Schülergerät, Tafel):
alle Kopien ändern. Reguläre `null`-Werte und Texte bleiben unverändert.

**Aufgaben (Fundstellen der Anzeige):**
1. **Leiterspiel** `js/leiterspiel.js` ~837, 1394, 1454, 1886, 2018; `view.html` 601, 927: `position`, `score`, `correctCount`, `wrongCount`, Würfelwerte.
2. **QuizPfad** `js/quizpfad.js` 734, 1226, 1235; `view.html` 502; `board.html` 434, 482–483: `position`, Statistik, `advanceAmount`; `difficulty` kann Text sein → an der Anzeigestelle escapen.
3. **Labyrinth** `board.html` 412 (`_bEsc(t.name)`), 413; `js/labyrinth.js` 958, 1022, 1028; `js/play.js` 555, 983–984: `score`, `symbolsFound`, `config.symbolsPerTeam`, `movesLeft`.
4. **Schiffeversenken** `index.html` 555, 665, 689; `board.html` 560: `team.id`, `ship.size`; `liveQuestion.coordinate` nur im gültigen Koordinatenformat.
5. **Just One, Insider, Hochstapler** `js/shared.js`: `correctCount`, `roundsPlayed`, `settings.targetRounds`/`hintRounds`, `results.*`, Rundennummer, `hintRound`, `timerSec`.

6. **N23 in den übrigen Spielen:** Leere Objekte kommen vom Server als `[]` zurück (PHP). Für jedes der sieben Spiele prüfen, welche Objekt-Felder im Spielstand leer gespeichert werden können und danach Einträge verlieren; betroffene im `sanitize`-Hook zurück zum Objekt machen (Muster `_sanitizeState` in `risiko-quiz/js/shared.js`).

**Betroffene Dateien:**
- die genannten Dateien, Seiten der sieben Spiele (nur `?v=`), `tests/` (neuer Test für die ladbaren `sanitize`-Hooks)

**Akzeptanzkriterien:**
- [x] Textwerte in den genannten Feldern erscheinen nirgends als HTML. (Tests je Spiel; im Browser mit `<b>x</b>` in Labyrinth, Schiffeversenken, Leiterspiel, QuizPfad, Just One, Insider, Hochstapler geprüft)
- [x] Ein regulärer Stand jedes Spiels ist nach `sanitize` inhaltlich gleich (Test mit echten Beispielständen inkl. `null`-Feldern, auch nach PHP-Rundlauf).

**Tests:**
- `node tests/run-tests.js`; Browser: je Spiel Lehrkraft-, Schüler- und (falls vorhanden) Tafelansicht einmal im laufenden Spiel, Konsole ohne Fehler.

**Übergabenotiz:**
- **Commits (Branch `sv-phase-7`):** 0e09127 (Tests, rot), 74445a8 Leiterspiel, 506ae83 QuizPfad, 3181e7e Labyrinth, 3cc5e0a Schiffeversenken, 386d888 Just One, 73728e4 Insider, a2cab0a Hochstapler. Kern, `api.php`, `risiko-quiz/` unverändert (`game-session.js?v=7`).
- **Umsetzung:** Geklemmt wird in den `sanitize`-Hooks (alle Kopien: Lehrkraft, Schüler, Tafel) mit `gsSafeNum`; fehlende Felder werden nicht angelegt, `null` bleibt. Der Test (`tests/zahlen-sanitize.test.js`, 43 Tests) lädt die Hooks aus den echten Dateien.
- **Felder je Spiel:**
  - Leiterspiel (`leiterspiel.js?v=10`, `view.html`): `teams[].position` (Ersatz 1), `score`, `correctCount`, `wrongCount`, `diceRollForOrder`, `pendingDice`, `liveQuestion.teamIdx`/`diceResult`.
  - QuizPfad (`quizpfad.js?v=4`, `board.html`, `view.html`): `teams[].position`, `correctCount`, `wrongCount`, `round` (1), `fieldCount` (30), `currentTeamIdx`, `liveQuestion.teamIdx`/`advanceAmount` (1). `difficulty` bleibt Text und wird in `board.html` mit `esc()` ausgegeben.
  - Labyrinth (`labyrinth.js?v=6`, `play.js?v=4`, `board.html`): `teams[].score`/`symbolsFound`, `currentTeamIdx`, `diceValue`, `stepsRemaining`, `diceValues[]`, `config.teamCount`/`symbolsPerTeam`/`timerSeconds`/`mazeSize`, `activeQuestion.teamIdx`; `board.html` Teamname mit `_bEsc`.
  - Schiffeversenken (`shared.js?v=3`): `team.id`, `ship.size`, `winner`, `currentTurnIndex`, `liveQuestion.teamIdx`; `liveQuestion.coordinate` nur im Format `A1` bis `J10`, sonst `''`.
  - Just One / Insider / Hochstapler (`shared.js?v=4`): `roundsPlayed`, `correctCount` (JO), `settings.targetRounds`/`timerSec`/`hintRounds`, `currentRound.num`/`timerSec`/`hintRound`, `roundHistory[].num`, alle Werte von `results.*`.
- **N23 (Ergebnis):** Betroffen waren **Labyrinth** (`config`, leer im Setup; auf dem Testserver nach Reset als `[]` gesehen) und **Schiffeversenken** (`grid` im Setup, `questionPlayCounts` und `questionCycleState.subByTop` vor der ersten Frage; nur `view.html` schreibt sie, vorher gingen Zähler und Zyklusstand verloren und die Fragenwiederholung war nicht mehr ausgeschlossen). Beide stellen im Hook aus leerem `[]` wieder `{}` her (nur bei `Array.isArray && length===0`). Im Browser bestätigt: nach der ersten Schülerantwort steht `{"q-extra7":1}` bzw. `subByTop {"cat-t":1}` auf dem Server. Leiterspiel und QuizPfad haben keine Objektfelder, die leer sein können. Just One, Insider, Hochstapler: `clues`/`votes` waren schon behoben, `results` hat immer Schlüssel; nichts verloren. Nie werden echte Arrays zu Objekten.
- **Für AP-7.doc:** `docs/spiele/labyrinth.md`, `schiffeversenken.md`: Hook klemmt Zahlen, N23-Wiederherstellung; `?v=`-Stände siehe oben.
- **Beobachtung (nicht behoben, vorher schon so):** QuizPfad `view.html` zeigt nach Neuladen bei bereits offener Frage das Overlay erst beim nächsten State-Update.
- **Nicht geprüft:** SSE-Echtzeit (auf dem Testserver ~30 s gepuffert); Labyrinth-Tür- und Symbolfragen nur einmal je Typ im Browser.

---

### AP-7.6: Werkzeug und Vorlagen

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-7.1; für Teil N19 Entscheidung E7 (siehe Übergabenotiz AP-7.1)

**Ziel & Kontext:**
Sammelliste N19, N20. Kein Spielcode.

**Aufgaben:**
1. **N19** (Empfehlung, falls E7 = ja) `create-zip.ps1`: Just One, Insider und Hochstapler in `$gameMap`; jedes Einzelspiel-ZIP erhält zusätzlich `js/`, `css/`, `lib/`, `api.php`, `.htaccess` (Pfade wie im Projekt) sowie Querbezüge: Insider → `just-one/js/wordlist-shared.js`, Hochstapler → dieselbe Datei und `insider/js/vote-shared.js`. Ausschlussregeln gelten weiter, also keine Spieldaten. `backups/Spiele.zip` (Delta/Full) und die Zuordnung geänderter Dateien bleiben gleich. Bei E7 = nein: Funktion und `dist/` entfernen.
2. **N20** `_templates/spielverwaltung/index-selector.html` löschen; Verweise in `_templates/README.md` (12, 37, 59), `game-session-setup.js` (81) und `CLAUDE.md` (~1130) auf `gs-selector.html` umstellen.

**Betroffene Dateien:**
- `create-zip.ps1`, `_templates/`, `CLAUDE.md`, ggf. `docs/entwicklung.md`

**Akzeptanzkriterien:**
- [x] Entpacktes Einzel-ZIP von Hochstapler und einem Team-Spiel lädt ohne 404 auf Skripte und Stile.
- [x] Suche nach `index-selector` findet außerhalb von Plan und Übergabe nichts.

**Tests:**
- Skript nur in einer Kopie außerhalb des Repos ausführen. Im Repo entsteht bis zum Phasenende kein ZIP.

**Übergabenotiz:**
- **Ergebnis:** N19 behoben (E7 = ja, Vorentscheidung des Orchestrators). Alle Einzelspiel-ZIPs in `dist/` enthalten zusätzlich `js/`, `css/`, `lib/`, `api.php` und `.htaccess`; Just One, Insider und Hochstapler sind in `$gameMap`. Querbezüge: Insider → `just-one/js/wordlist-shared.js`, Hochstapler → dieselbe Datei und `insider/js/vote-shared.js`. Ändert sich eine gemeinsame Datei, baut das Delta alle Einzel-ZIPs neu (`GamesForPath`). N20 behoben: `index-selector.html` gelöscht, Verweise in `_templates/README.md`, `game-session-setup.js` und `CLAUDE.md` angepasst. `docs/entwicklung.md` beschreibt den Inhalt der Einzel-ZIPs. Commits a9a0c31, d604e11.
- **Hinweise:** Links auf Seiten anderer Spiele (`spiele.html`, `admin.html`, `just-one/admin.html`) bleiben außerhalb der Einzel-ZIPs. `dist/` wächst von 0,54 auf etwa 4,6 MB (KaTeX in jedem ZIP); `dist/*.zip` ist im Repo getrackt. Voll-Lauf etwa 2,7 s statt 2,1 s. `create-zip-game.ps1` und `create-zip-memory.ps1` nicht angefasst.

---

### AP-7.7: Nebenfunde aus AP-7.3 und AP-7.4

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-7.5 (gleiche Dateien)

**Ziel & Kontext:**
Sammelliste N24–N30, vor dem Review, damit es auch diese Änderungen prüft.
`api.php` bleibt unverändert (Freigabe galt nur N1).

**Aufgaben:**
1. **N27** (spürbar) Leiterspiel `initDiceOrder`: Würfelknopf auf `rollForOrder` und Ausgangstext zurücksetzen.
2. **N28** Leiterspiel `confirmQuit`: Timer und Fragenmodal still beenden, ohne zu werten (Muster `discardQuestion` in `risiko-quiz/js/game.js`).
3. **N24** Risiko-Quiz `pressIchWeissEs`/`pressWeissNicht`: Frage (`id` und `openedAt`) beim Drücken merken und im `mutate` vergleichen. Dazu klären, warum „Weiß nicht“ nach dem Drücken wieder den Ausgangstext zeigte (Beobachtung AP-7.3).
4. **N25** Insider und Hochstapler `submitVote`: im `mutate` abbrechen, wenn die eigene Id nicht in `players` steht; Just One `submitClue` ebenso prüfen.
5. **N26** Kern `seat.claim`: ablehnen, wenn der Stand einen anderen `resetCount` hat als der zuletzt gesehene oder das Spiel nach dem Guard nicht gestartet ist. Nur mit Guard; danach `game-session.js?v=8` auf allen 25 Seiten.
6. **N29** Leiterspiel und QuizPfad `kickTeam`: liefert `release` `null`, Stand neu laden und die Belegung nicht lokal entfernen. Übrige Team-Spiele auf dasselbe Muster prüfen.
7. **N30** QuizPfad `view.html`: Nach F5 bei bereits offener Frage das Fragen-Overlay sofort zeigen, nicht erst beim nächsten Stand. Leiterspiel, Labyrinth und Schiffeversenken auf dasselbe prüfen.

**Betroffene Dateien:**
- `js/game-session.js`, `Leiterspiel-quiz/js/leiterspiel.js`, `quizpfad/js/quizpfad.js`, `quizpfad/view.html`, `risiko-quiz/view.html`, `insider/js/play.js`, `hochstapler/js/play.js`, ggf. `just-one/js/play.js`, alle Einbindungsseiten (nur `?v=`), `tests/`

**Akzeptanzkriterien:**
- [x] Je Aufgabe ein Nachweis, der ohne die Änderung fehlschlägt (536a5d8: 50 von 84 neuen Tests rot).
- [x] Zweites Leiterspiel ohne Neuladen: Reihenfolge wird ausgewürfelt, danach ist ein Team am Zug (Browser, echte Klicks).
- [x] Beitritt, Auto-Reconnect und „Nochmal spielen“ funktionieren in allen fünf Team-Spielen weiter (Beitritt und Reconnect im Browser in allen fünf; „Nochmal spielen“ = Beitritt nach Reset, im Browser über die Code-Eingabe nach Reset, sonst Node).

**Tests:**
- `node tests/run-tests.js`; Browser: Leiterspiel zweimal hintereinander, Risiko-Quiz mit Klau-Phase, eine Abstimmung, T1, T4, T5 je Team-Spiel.

**Übergabenotiz:**
- **Commits (Branch `sv-phase-7`):** 536a5d8 (Tests, rot), 04bce28 N27, dfd9ca1 N28, baaf259 N29, b82de06 N24, 6a4d91a N25, e9acc22 N26 + N30 (Kern, Spielseiten), 501f554 `game-session.js?v=8` auf allen 25 Seiten (gehört zu e9acc22; erst dort fehlte die Seitenliste, dazwischen lag der Kern mit `?v=7` im Repo).
- **N27** `initDiceOrder`: `btn.onclick = rollForOrder` (Text, `disabled` setzte es schon; Solo überspringt die Startreihe; Betreten einer laufenden Startreihe ruft ebenfalls `initDiceOrder`).
- **N28** Leiterspiel: `discardQuestion()` in `resetToSetup` (Timer, Würfelanimation, Frage- und Bonusmodal, `_lastSSELiveQId`); verzögerte Schritte (Frage nach dem Würfeln, Leiter/Schlange, Bonus, Sieg) über `later()`, das bei neuem `gameState` verfällt; `resolveQuestion` bricht nach dem Laden ab, wenn inzwischen beendet. Kein Speichern, keine Wertung.
- **N29** Leiterspiel, QuizPfad **und Risiko-Quiz** (`kickTeam`): bei `null` Serverstand laden, Team nur bei Erfolg frei zeigen, sonst `alert` „…konnte nicht getrennt werden…“. Labyrinth und Schiffeversenken zeigten bei `null` schon nichts frei (nur ohne Meldung), unverändert. Ursache HTTP 500 (`rename()` unter Windows bei offener SSE-Datei) im Browser zweimal gesehen; `api.php` unverändert.
- **N24** `risiko-quiz/view.html`: `questionKey(lq)` = `id|openedAt` (Altstand ohne `openedAt`: nur `id`); `mutateShownQuestion` schreibt nur, solange die gezeigte Frage offen ist, sonst wird der neue Stand gezeigt; `hasRaisedHand`/„Gemeldet“ nur bei Erfolg. **Beobachtung „Weiß nicht zeigt wieder den Ausgangstext“:** Auslöser waren gepufferte ältere SSE-Stände, die `buildSQ` neu aufbauen; dahinter steckte aber ein echter Anzeigefehler (der Knopf wurde nie aus `teamPassedQuestion` abgeleitet, auch nach F5 nicht). Jetzt in `updateActionButtons` aus dem Stand.
- **N25** Insider, Hochstapler `submitVote`, Just One `submitClue`: im `mutate` `roster.isKicked(draft, me)` → nichts schreiben, danach `onRemoteUpdate(stand)` → regulärer Kick-Bildschirm → Namenseingabe. Kam der Kick während des Speicherns per SSE, wird nichts mehr angezeigt. Letzte Stimme und Stichwahl unverändert (Tests).
- **N26** Kern `gsCreateTeamSeat`: `check` merkt `resetCount`/`_rev` des zuletzt gesehenen gestarteten Stands; `claim` liefert `false`, wenn das Spiel nicht gestartet ist oder einen anderen `resetCount` hat (nur mit Guard; ältere `_rev` als gesehen = Cache, entscheidet der Server). Alle fünf Spielseiten geben bei `false` den frischen Stand an ihren normalen Update-Handler (Guard meldet ab → Code-Eingabe; sonst Teamwahl), bei `null` wie bisher Teamwahl. Reguläre Fälle (erster Beitritt, Warteraum → Start, nach „belegt“/Fehler, Beitritt nach Reset, Lehrkraft lädt neu, ohne `resetCount`, ohne `check`, ohne Guard, nicht exklusiv, `file://`) als Tests.
- **N30** Kern-Helfer `gsElapsedSec(key, id)` (sessionStorage, übersteht F5). QuizPfad: Teamwahl/Reconnect wenden den Stand sofort ganz an (Overlay sofort, beantwortete Frage gesperrt). Leiterspiel: gewertete Frage zeigt das Ergebnis, Timer-Restzeit. Schiffeversenken: MC-Timer mit Restzeit, abgelaufen → wie bisher Timeout-Wertung. **Labyrinth** (war schlimmer: aktives Team nach F5 dauerhaft blockiert): `restoreQuestion` beim Start der Spielansicht zeigt dieselbe Frage (bzw. das Ergebnis mit „Weiter“, bzw. Warten auf die Lehrkraft) ohne neu zu wählen oder zu speichern; Frage nicht auffindbar → Knopf „Zug beenden“. Risiko-Quiz unverändert (Timer über `openedAt`).
- **`?v=`:** `game-session.js?v=8` (25 Seiten), `leiterspiel.js?v=11`, `quizpfad.js?v=5`, `risiko-quiz/js/game.js?v=5`, Labyrinth `play.js?v=5`, Roster `play.js?v=4` (je `view.html`). `_templates/` nicht angefasst (Vorlage nennt `?v=…` ohne Zahl; die Fallen-Liste könnte um „claim → false heißt: frischen Stand durch den Update-Handler geben“ ergänzt werden).
- **Für AP-7.doc:** `docs/architektur.md` §7 (claim-Reset-Grenze, `gsElapsedSec`), `docs/spiele/*.md` (`?v=8`, N29-Meldung, N30-Verhalten), CLAUDE.md `?v=6` → `?v=8`.
- **Tests:** neu `tests/nebenfunde.test.js`, `tests/nebenfunde-beitritt.test.js`, Helfer `tests/helpers/fake-page.js`; 392/392. Bestehende Tests unverändert und grün.

---

### AP-7.rev: Unabhängiges Review Phase 7

**Status:** ☑ erledigt
**Umfang:** M
**Modell:** opus
**Abhängigkeiten:** AP-7.1 … AP-7.7

**Ziel & Kontext:**
Wie AP-2.rev für Diff `main..sv-phase-7`. Schwerpunkt: Einträge wirklich
behoben, keine Nebenwirkungen in anderen Spielen. Nur lesend.

**Betroffene Dateien:**
- keine

**Akzeptanzkriterien:**
- [x] Alle APs geprüft, Befunde dokumentiert, keine Datei verändert.

**Tests:**
- entfällt.

**Übergabenotiz:**
- **Urteil:** 0 kritisch, 1 mittel, 2 gering. Alle als behoben markierten Einträge N1–N30 bestätigt; Merge nach `main` möglich, M1 vorher beheben. `isImpostorKick` zusätzlich isoliert in PHP geprüft: Keine Ausnahme schwächt den Geheimfeld-Schutz, gecachte Altgeräte erfüllen die Bedingungen nie.
- **M1 (Regression, reproduziert in Node und Browser):** Steht im Serverstand ein höherer `resetCount` (zweiter Lehrkraft-Tab setzt zurück oder ein Gerät postet ihn), verwirft `rqMergeTeacherState` jeden Autosave der Lehrkraft still (`outdated`, kein Rückfall), bis sie neu lädt; „Menü → Speichern“ meldet trotzdem Erfolg. → AP-7.fix1.
- **G1 (Altbestand):** `handleTeamAction` (`game.js` ~1652) kehrt im Zweig „Weiß nicht“ zurück, bevor gemeldete `stealCandidates` übernommen werden; der Klau-Kandidat erscheint erst mit dem nächsten Stand. → AP-7.fix1.
- **G2 (nur Deploy-Übergang):** Eine gecachte `?v=6`-Seite belegt nach Reset neu und lässt ein altes `_rc` stehen; die neue Seite verwirft die Wahl beim Reconnect, die Lehrkraft muss trennen. Akzeptiert.
- **Neue Felder im Spielstand:** Risiko `phase` (Spiegel von `status`), Hochstapler `currentRound.votedImpostor`; localStorage `xx_myteam_<CODE>_rc`.

---

### AP-7.fix1: Korrekturen aus dem Review Phase 7

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** opus
**Abhängigkeiten:** AP-7.rev

**Ziel & Kontext:**
M1 und G1 aus AP-7.rev, nur Risiko-Quiz. Kern (`?v=8`) und `api.php` bleiben unverändert.

**Aufgaben:**
1. **M1:** Verwirft die Zusammenführung einen Save wegen neuerem Reset am Server, darf die Lehrkraft-Seite nicht still weiterspielen: Hinweis zeigen und den Serverstand übernehmen (z. B. `loadGame(code)`), danach speichern ihre Aktionen wieder. „Menü → Speichern“ meldet einen Fehlschlag als Fehler.
2. **G1:** `handleTeamAction`: gemeldete `stealCandidates` vor dem Zweig „Weiß nicht“ übernehmen.

**Betroffene Dateien:**
- `risiko-quiz/js/shared.js`, `risiko-quiz/js/game.js`, Einbindungsseiten (nur `?v=`), `tests/risiko-storage.test.js`

**Akzeptanzkriterien:**
- [x] Nach einem fremden Reset bzw. einem höheren `resetCount` am Server sieht die Lehrkraft einen Hinweis, und ihre nächste Aktion kommt wieder am Server an (Test, ohne Änderung rot: bae8aff; Browser mit zwei Lehrkraft-Tabs).
- [x] Ein eigener Reset und normale Autosaves verhalten sich wie vorher (alle bisherigen Tests unverändert grün, 396/396).
- [x] Klau-Kandidat erscheint bei „Weiß nicht“ sofort (Node-Test; Browser: Stand mit beidem kam in einem Stück an, Kandidat sofort in der Liste).

**Tests:**
- `node tests/run-tests.js`; Browser: M1-Ablauf mit zwei Lehrkraft-Tabs, Klau-Phase mit „Ich weiß es!“ vor „Weiß nicht“.

**Übergabenotiz:**
- **Commits:** bae8aff (4 neue Tests, rot), dbb4438 (Umsetzung, `?v=`). Kern (`?v=8`) und `api.php` unverändert.
- **M1, Ablauf:** `_runSaveJob` merkt sich bei `rqMergeTeacherState → null` den `resetCount` des Servers, schreibt nichts (auch kein Rückfall), ruft `StorageManager.onTeacherStateOutdated(resetCount)` und liefert `null`. `game.js` → `onTeacherStateOutdated`: nichts tun, wenn `gameData.resetCount` schon so hoch ist (Altsave aus der Zeit vor der Übernahme) oder die Übernahme für diesen Wert läuft; sonst `adoptServerState`: `discardQuestion()` (Modal, Fragen-Timer, Team- und Zellen-Abfrage, SSE-Abo, Klau-Zustand), Belegungs-Poll aus, Endbildschirm/Korrektur-/Start-Modal/Menü zu, Hinweis, Stand laden, `loadGame(code, stand)` (neuer optionaler Parameter, sonst wie F5: Setup → Spalten/Teams, laufend → Brett, Abfragen neu). Danach gilt der Serverwert, Saves gehen durch. Kein Neuladen in einer Schleife: Auslöser ist nur ein eigener Save, je Vorfall höchstens eine Übernahme.
- **Hinweis:** nicht blockierendes Band `#rq-sync-notice` oben (Inline-Stil in `game.js`, keine CSS-Änderung), schließt per Klick oder nach 10 s; einmal je `resetCount` des Servers. Lädt der Stand nicht (oder nur ein älterer Cache), steht dort „…konnte nicht geladen werden. Bitte die Seite neu laden.“; der nächste Save versucht es erneut, dann ohne ersten Hinweis.
- **Menü → Speichern** = `saveFromMenu()`: Erfolg nur bei Ergebnis, sonst „Spielstand wurde nicht gespeichert (Verbindungsfehler)…“; beim fremden Reset nur der Hinweis oben (Zähler `syncOutdatedCount`), kein zweites `alert`.
- **Weitere `null`-Fälle, die als Erfolg galten:** Ohne Server liefert `_rqCore.save` immer `null`, obwohl lokal geschrieben (Start/Reset und Rückfall unter `file://`) → jetzt der Schnappschuss. Legacy ohne Code → `true` (Fehler werden dort wie bisher verschluckt). Wartet schon ein neuerer Save, liefert der gescheiterte weiterhin `null` (Menü meldet dann Fehler, obwohl der neuere evtl. ankommt; nur bei Fehler + gleichzeitigem Autosave).
- **Rückfall-Plain-Save** bleibt (Bestandstest verlangt ihn; hilft, wenn nur das Laden scheitert). Rest wie AP-7.3: Er kann eine gleichzeitige Meldung überschreiben und — wenn der Server-Reset genau dann nicht ladbar war — auch einen fremden Reset (Server prüft `resetCount` beim Plain-Save nicht; `api.php` außerhalb des Scopes).
- **G1:** Der Abgleich „Klau-Kandidaten vor der Steal-Phase“ steht jetzt vor dem Zweig „Weiß nicht“; `startStealPhase` rendert die Liste daraus. Danach kehrt der Zweig zurück; der nächste Stand geht in den `stealPhase`-Zweig, der nur bei geänderter Länge neu rendert → kein doppelter Kandidat, kein zweiter Start.
- **Beobachtung (nicht behoben, außerhalb des APs):** Öffnet ein zweiter Lehrkraft-Tab ein laufendes Spiel, verwirft `loadGame` die offene Frage am Server (bekanntes F5-Verhalten). Zwei Lehrkraft-Tabs mit **gleichem** `resetCount` überschreiben sich weiterhin gegenseitig (z. B. der zurückgesetzte Tab im Setup gegen den, der danach neu gestartet hat) — nicht Teil von M1.
- **`?v=`:** `risiko-quiz/js/shared.js?v=5` (Risiko `index/admin/view/practice.html`, Wurzel-`admin.html`), `risiko-quiz/js/game.js?v=6`. Datei-Map ergänzt (`loadGame(code, known)`, neue Funktionen).
- **Für AP-7.doc:** `docs/spiele/risiko-quiz.md` (Feldtabelle: `resetCount`-Zeile → Übernahme + Hinweis; Menü-Speichern; `?v=`), CLAUDE.md/Datei-Map (`shared.js?v=5`, `game.js?v=6`).

---

### AP-7.doc: Dokumentation Phase 7

**Status:** ☑ erledigt
**Umfang:** S
**Modell:** sonnet
**Abhängigkeiten:** AP-7.rev

**Ziel & Kontext:**
„Bekannte Einschränkungen“ in `docs/spiele/*.md` bereinigen, CLAUDE.md und
Datei-Map nachziehen, Status in Abschnitt 11 abschließen. Danach Merge, Push, ZIP.

**Betroffene Dateien:**
- `docs/`, `CLAUDE.md`, Datei-Map

**Akzeptanzkriterien:**
- [x] Doku beschreibt den Stand nach den Korrekturen; jeder Eintrag in Abschnitt 11 hat einen Endstatus.

**Tests:**
- entfällt; Links prüfen.

**Übergabenotiz:**
- **Geändert (nur Markdown und ein Kommentarblock):** `CLAUDE.md` (`?v=6` → `?v=8`; Helfer `gsSafeId`/`gsSafeNum`/`gsDropBadIds`/`gsElapsedSec`; Regel „Werte fremder Geräte im `sanitize`-Hook klemmen, `null`/fehlende Felder nicht anlegen, PHP macht aus `{}` ein `[]`“; `claim` → `false` bei ungesehenem Reset; gespeicherte Teamwahl mit `_rc`; Hochstapler-Kick-Ausnahme `isImpostorKick`; Risiko-Quiz `saveTeacherState`), `docs/architektur.md` §7, `docs/api-referenz.md`, `docs/datenformate.md` (`phase`), `docs/entwicklung.md` (396 Tests, Fallen, Restrisiken), `docs/README.md`, `docs/spiele/{risiko-quiz,hochstapler,insider,just-one,leiterspiel,quizpfad,labyrinth,schiffeversenken}.md` („Bekannte Einschränkungen“ auf den Stand nach Phase 7 gebracht, `?v=` nachgezogen, `_rqSelectorStorage` entfernt), `_templates/spielverwaltung/game-session-setup.js` (nur Kommentare der Fallen-Liste), `UEBERGABE-spielverwaltung.md` (Stand nach Phase 7: Plan abgeschlossen), Datei-Map (Memory, außerhalb des Repos).
- **Abschnitt 11:** Jeder Eintrag hat einen eindeutigen Endstatus. N19/N20 von „bestätigt … Behoben“ auf „behoben in AP-7.6“ vereinheitlicht; neu als akzeptierte Reste aufgenommen: N31 (Review G2, Deploy-Übergang) und N32 (Beobachtungen aus AP-7.fix1 plus Rückfall-Plain-Save). Akzeptiert sind N9, N12, N13, N31, N32 und der Rest von N17/N15; alle übrigen behoben.
- **Prüfungen:** `?v=6`/`?v=7` bei `game-session.js` kommen nur noch in Plan und Übergabe (Historie) vor; `index-selector` nur noch als Hinweis auf die gelöschte Vorlage in der Historie; `_rqSelectorStorage` nur noch als Hinweis „entfallen“ in `docs/` und in der Plan-Historie. Relativlinks und Anker aller geänderten Markdown-Dateien per Wegwerf-Skript geprüft. `node tests/run-tests.js` 396/396. Der Diff enthält nur Markdown und den Kommentar in `game-session-setup.js`.
- **Nicht Teil dieses APs (Orchestrator):** Merge `sv-phase-7` → `main`, Push, Gesamt-ZIP mit `create-zip.ps1 -Full`, Dashboard (Artefakt weiterhin nicht auffindbar, siehe Übergabe).

---

## 8. Status

Legende: ☐ offen · ◐ in Arbeit · ☑ erledigt · ✗ blockiert

| AP | Titel | Modell | Status | Abhängig von | Notiz |
|---|---|---|---|---|---|
| AP-1.1 | Test- und Sync-Infrastruktur | sonnet | ☑ | – | Commit 0a49752 |
| AP-1.2 | Kern-Tests Storage (rot) | opus | ☑ | AP-1.1 | Commit e146f1a |
| AP-1.3 | `gsCreateStorage` | opus | ☑ | AP-1.2 | Commit 6a29b7d |
| AP-1.4 | `gsCreateSelector` | sonnet | ☑ | AP-1.3 | Commit 38684e7 |
| AP-1.5 | `gsCreateTeamSeat` | opus | ☑ | AP-1.4 | Commit f139bc3 (rot: 6f5e22d) |
| AP-1.rev | Review Phase 1 | opus | ☑ | AP-1.1–1.5 | 0 kritisch, 6 mittel, 12 gering |
| AP-1.fix1 | Korrekturen aus Review Phase 1 | opus | ☑ | AP-1.rev | Commit d85f73b (rot: 64eca47); M1, M2, M4, M5, G5, G8, G9, G11, G12, Testserver-CSP |
| AP-1.doc | Doku Phase 1 | sonnet | ☑ | AP-1.fix1 | Commit 020f19a; Merge/ZIP durch Orchestrator offen |
| AP-2.1 | Schiffeversenken Storage | sonnet | ☑ | AP-1.doc | Commit 4c745eb; BsStorage 9 Z. Wrapper |
| AP-2.2 | Schiffeversenken Spielwähler | sonnet | ☑ | AP-2.1 | Commit 3c206bd; `gsCreateSelector` mit `renderBanner` + `bannerStyle:null` |
| AP-2.3 | Schiffeversenken Beitritt/Kick | sonnet | ☑ | AP-2.2 | Commit 2e5e980; `storage: _bsCore` (nicht Wrapper) |
| AP-2.rev | Review Phase 2 | opus | ☑ | AP-2.1–2.3 | 0 kritisch, 0 mittel, 5 gering |
| AP-2.doc | Doku Phase 2 | sonnet | ☑ | AP-2.rev | Commit 5ea78b6 |
| AP-3.1 | QuizPfad Storage | sonnet | ☑ | AP-2.doc | Commit 3e14220; `QpStorage` 10/9/6 Z. Wrapper, `_qpCore` |
| AP-3.2 | QuizPfad Spielwähler + Beitritt | sonnet | ☑ | AP-3.1 | Commit fceaf2f; `selector` + `seat` (`storage: _qpCore`); Fehlerbehebung `resetCount` |
| AP-3.3 | Labyrinth Storage | opus | ☑ | AP-2.doc | Commit 58282b6; `GameSync` 13/10 Z., `BoardSync` 8 Z. Wrapper, `_labCore`; keine Kern-Änderung |
| AP-3.4 | Labyrinth Spielwähler + Beitritt | sonnet | ☑ | AP-3.3 | Commit 18d9f14; `selector` + `seat` (`storage: _labCore`); Fehlerbehebung `play.html` (`#team-select-screen`) |
| AP-3.5 | Leiterspiel Storage | sonnet | ☑ | AP-2.doc | Commit b4f7a3e; `LsStorage` 8/7 Z. Wrapper (+Hooks), `_lsCore`; `sseRetryMs:0` |
| AP-3.6 | Leiterspiel Spielwähler + Teamwahl | sonnet | ☑ | AP-3.5 | Commit 9e6b646; `selector` (`storage: _lsCore`, `bannerId:'ls-code-banner'`) + `seat` (`exclusive:false`, `savedKey:null`) |
| AP-3.7 | Leiterspiel exklusiver Beitritt | sonnet | ☑ | AP-3.6 | Commit b0a5f3e; `seat` exklusiv (`ls_myteam_<CODE>`), Kick + Verbindungspunkt, Reset/Start mit `withTakenTeams` |
| AP-3.rev | Review Phase 3 | opus | ☑ | AP-3.1–3.7 | 0 kritisch, M1 + G1–G7 → AP-3.fix1 |
| AP-3.fix1 | Korrekturen aus Review Phase 3 | opus | ☑ | AP-3.rev | Commits 8351d4e (M1, rot: 7d471f5), ba6078f (G1–G4); Plan 1a38da1, fc3ecb0; Fixture-Korrektur `_rev:3` freigegeben |
| AP-3.doc | Doku Phase 3 | sonnet | ☑ | AP-3.fix1 | Commit 085a804 |
| AP-4.1 | `gsCreateRoster` | opus | ☑ | AP-3.doc | Rot ca32b06, grün 77516f6 |
| AP-4.2 | Just One auf Kern | sonnet | ☑ | AP-4.1 | Commit ffeefc3; `JoStorage` 12 Z. Wrapper, `_joCore` (`viewerFilter`, `sseRetryMs:0`), `selector` (`expiryHint:false`) + `roster` (`jo_playerId_`) |
| AP-4.3 | Insider auf Kern | sonnet | ☑ | AP-4.2 | Commit e5a9729; `InStorage` 12 Z. Wrapper, `_inCore` (`viewerFilter`, `sseRetryMs:0`), `selector` (`expiryHint:false`) + `roster` (`in_playerId_`, `onJoin`/`onKick`) |
| AP-4.4 | Hochstapler auf Kern | sonnet | ☑ | AP-4.3 | Commit 6b9630a; `HsStorage` 12 Z. Wrapper, `_hsCore` (`viewerFilter`, `sseRetryMs:0`), `selector` (`expiryHint:false`) + `roster` (`hs_playerId_`, `turnOrder:false`, `onKick`) |
| AP-4.rev | Review Phase 4 | opus | ☑ | AP-4.1–4.4 | 0 kritisch, keine Regression; M1/G2/G5 → AP-4.fix1, G1/G3 offen |
| AP-4.fix1 | Korrekturen aus Review Phase 4 | sonnet | ☑ | AP-4.rev | Commit a16895a; M1 (`'*'` vor erstem Load), G2 (`!myPlayerId` → return), +6 Roster-Tests (147/147) |
| AP-4.doc | Doku Phase 4 | sonnet | ☑ | AP-4.fix1 | Commit 1ca0af7 |
| AP-5.1 | Risiko `StorageManager` delegiert | opus | ☑ | AP-4.doc | Commit a58ba88 (rot: eb96367); `_rqCore`, Kern-Option `cacheLoads`, `sseRetryMs:10000`, `game-session.js?v=4` überall |
| AP-5.2 | Risiko Spielwähler | sonnet | ☑ | AP-5.1 | Commit 4363068; nur `admin.js` delegiert (Liste/Löschen), `createNewGame`/`enterGame`/`game.js` bleiben; Registry-Code-Filter per Adapter |
| AP-5.3 | Risiko Teamwahl | sonnet | ☑ | AP-5.2 | Commit fa4532e; nur `view.html`, `seat` mit `exclusive:false`, `_rqCore`, `teamIds` (Zeitstempel-Ids) |
| AP-5.4 | Risiko exklusiver Beitritt | sonnet | ☑ | AP-5.3 | Commit 3d680bd; `view.html` exklusiv (`rq_myteam_<CODE>`), Kick/Verbindungspunkt in `game.js`, Start/Reset leeren `takenTeams`; Phasen-Integration bestanden |
| AP-5.rev | Review Phase 5 | opus | ☑ | AP-5.1–5.4 | 0 kritisch, M1/M2/G1/G2/G4 → AP-5.fix1, N17/N18 |
| AP-5.fix1 | Korrekturen aus Review Phase 5 | opus | ☑ | AP-5.rev | Commit 146f28b (rot: 3833ff3); M1, M2, G1, G2, G4; `game-session.js?v=5` |
| AP-5.doc | Doku Phase 5 | sonnet | ☑ | AP-5.fix1 | Commit ec62054; Merge/ZIP folgen durch Orchestrator |
| AP-6.1 | Vorlagen auf Kern | sonnet | ☑ | AP-5.doc | |
| AP-6.2 | Duplikat-Prüfung + Aufräumen | sonnet | ☑ | AP-6.1 | Commit 02a8516; `session-guard.js` gelöscht, Tests 168/168, Integrationstest T1/T3/T4/T5 bestanden |
| AP-6.rev | Gesamtabnahme | opus | ☑ | AP-6.1, AP-6.2 | 0 kritisch, Merge möglich; M1/M2 nur Vorlage → AP-6.fix1, N19 |
| AP-6.fix1 | Korrekturen aus der Gesamtabnahme | sonnet | ☑ | AP-6.rev | M1, M2, G2 (nur Vorlage) |
| AP-6.doc | Abschlussdokumentation | sonnet | ☑ | AP-6.fix1 | CLAUDE.md ohne Copy-Paste-Code, neue Kern-Regel; Merge folgt durch Orchestrator |
| AP-7.1 | Sammelliste bestätigen | opus | ☑ | AP-6.doc | Abschnitt 11; kein Eintrag widerlegt, N21 neu |
| AP-7.2 | Kern-Änderungen und Härtung der Ids | opus | ☑ | AP-7.1 | N2, N3, N11, N17, N18, N21 behoben; `?v=7`; 199 Tests; neu N22 |
| AP-7.3 | Risiko-Quiz Altfehler | opus | ☑ | AP-7.2 | N5–N7, N14, N16, N4 (Risiko), N23 behoben; 222 Tests; neu N24 |
| AP-7.4 | Übrige Spiele Altfehler | opus | ☑ | AP-7.2 | N1 (`api.php`), N8, N10, N15 behoben; 265 Tests; neu N25–N29 |
| AP-7.5 | Zahlenfelder klemmen | sonnet | ☑ | AP-7.2, AP-7.4 | N4 (übrige Spiele), N23 (Labyrinth, Schiffeversenken) behoben; 308 Tests |
| AP-7.6 | Werkzeug und Vorlagen | sonnet | ☑ | AP-7.1 | N19 (E7 = ja), N20 behoben; `backups/Spiele.zip` unverändert |
| AP-7.7 | Nebenfunde N24–N30 | opus | ☑ | AP-7.5 | N24–N30 behoben; `?v=8`; 392 Tests |
| AP-7.rev | Review Phase 7 | opus | ☑ | AP-7.1–7.7 | 0 kritisch, Merge möglich; M1, G1 → AP-7.fix1; G2 akzeptiert |
| AP-7.fix1 | Korrekturen aus dem Review | opus | ☑ | AP-7.rev | Commit dbb4438 (rot: bae8aff); M1, G1; `shared.js?v=5`, `game.js?v=6`; 396 Tests |
| AP-7.doc | Doku Phase 7 | sonnet | ☑ | AP-7.fix1 | Nur Markdown + Kommentar in Vorlage; Plan abgeschlossen (52/52); Merge, Push, ZIP folgen durch Orchestrator |

## 9. Testprotokoll

| Datum | AP / Phase | Getestet | Ergebnis | Getestet von |
|---|---|---|---|---|
| 2026-12-16 | AP-1.1 | `node --check` (run-tests, fake-env, selftest) ok; `node tests/run-tests.js` 5/5 grün, Exit 0; absichtlich falscher Test → Exit 1 (danach gelöscht); `tools/sync-testserver.ps1` ausgeführt, `curl http://localhost:8080/spiele-test/spiele.html` → 200; `create-zip.ps1`-Diff zeigt `\tests\`/`\tools\`; Datei-Map ergänzt | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-1.2 | `node --check tests/game-session.storage.test.js` ok; `node tests/run-tests.js` → 14 neue Tests ✗ (`ENOENT: no such file or directory, open '…\js\game-session.js'`), 5 Selbsttests ✓, Summe „5 bestanden, 14 fehlgeschlagen", Exit-Code 1 (rot wie erwartet); Gegenprobe mit Wegwerf-Referenzimplementierung außerhalb des Repos 19/19 grün, 7 Mutationen je erkannt | bestanden (rot erwartet) | Opus-Agent |
| 2026-12-16 | AP-1.3 | `node --check js/game-session.js` ok; `node tests/run-tests.js` → 19 bestanden, 0 fehlgeschlagen, Exit 0 (14 Storage-Tests + 5 Selbsttests; Tests unverändert); Grep: keine `.html`/`.js` außerhalb `tests/` bindet `game-session.js` ein; `tools/sync-testserver.ps1` ausgeführt, `curl` → `spiele-test/spiele.html` 200, `spiele-test/quizpfad/index.html` 200 | bestanden | Opus-Agent |
| 2026-12-16 | AP-1.4 | `node --check js/game-session.js`, `tests/game-session.selector.test.js`, `tests/helpers/fake-env.js` ok; rot (Commit 632ea1a): 19 bestanden, 29 fehlgeschlagen; grün (38684e7): `node tests/run-tests.js` → 48 bestanden, 0 fehlgeschlagen, Exit 0 (14 Storage + 29 Selector + 5 Selbsttests); Grep: keine Seite außerhalb `tests/` bindet `game-session.js` ein; `git diff --name-only main` nur `js/`, `tests/`, `tools/`, Plan (+ `.zip-baseline`/`create-zip.ps1` aus AP-1.1); Datei-Map ergänzt | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-1.5 | `node --check` js/game-session.js + beide neuen Testdateien ok; rot (6f5e22d): 49 bestanden, 37 fehlgeschlagen; Guard-Tests vorab gegen `session-guard.js` validiert; grün (f139bc3): `node tests/run-tests.js` → 86 bestanden, 0 fehlgeschlagen, Exit 0 (14 Storage + 29 Selector + 11 Guard + 27 TeamSeat + 5 Selbsttests); `git diff main -- js/session-guard.js` leer; Grep: keine Seite bindet `game-session.js` ein; `git diff --stat main` ohne Spieldateien; Smoke Testserver: `spiele.html`, `Labyrint-Quiz/index.html` → 200 | bestanden | Opus-Agent |
| 2026-12-16 | AP-1.rev | Review nur lesend, `node tests/run-tests.js` 86/86 grün, 26 Mutationen (21 erkannt, 5 Lücken → AP-1.fix1) | bestanden (0 kritisch) | Opus-Agent |
| 2026-12-16 | AP-1.fix1 | `node --check` js/game-session.js, tests/run-tests.js, alle tests/*.test.js ok; rot (64eca47): 91 bestanden, 10 fehlgeschlagen; grün (d85f73b): `node tests/run-tests.js` → 101 bestanden, 0 fehlgeschlagen, Exit 0 (18 Storage + 36 Selector + 11 Guard + 27 TeamSeat + 9 Selbsttests); Filter ohne Treffer → Exit 1; 5 Mutationen erkannt; Guard-Abschnitt byte-gleich zu `js/session-guard.js`; `git diff --stat main` ohne Spieldateien/`api.php`/`js/session-guard.js`; Sync zweimal: `curl -sI …/spiele-test/spiele.html` 200 ohne `Content-Security-Policy`, `…/spiele-test/.git` → 404, Override-Block in Ziel-`.htaccess` genau einmal | bestanden | Opus-Agent |
| 2026-12-16 | AP-1.doc | `node tests/run-tests.js` → 101 bestanden, 0 fehlgeschlagen; Link-Prüfung per Grep: `../js/game-session.js` existiert, Anker `entwicklung.md#tests` (neu gesetzt) vorhanden, `.zip-baseline` = `main`; Datei-Map vollständig | bestanden | Sonnet-Agent |
| 2026-12-16 | Phase 1 Integration | Testserver: alle 8 Spiele Spielwähler → „+ Neues Spiel erstellen“ → Setup + Registry-Eintrag, keine Skriptfehler (CSP der Testserver-Webroot dafür in `spiele-test/.htaccess` aufgehoben) | bestanden | Orchestrator |
| 2026-12-16 | AP-2.1 | `node --check shared.js` ok; Inline-Skripte index/view/board parsen ok; `node tests/run-tests.js` 101/101. Testserver nach Sync, L=localhost, S1=127.0.0.1, S2=localhost (anderer Tab), B=board.html: **T1** Spiel YSMD erstellt (Liste, Banner „Spielcode: YSMD“, Registry), S1 gibt Code im Selector ein → view.html, „⏳ Warte auf den Spielstart…“ ✓; **T2** Blau belegt (disabled „belegt“) bei S2, L grüner Punkt ✓; **T3** ✕ bei Blau → `takenTeams` [1], S1 zurück in Teamwahl, `bs_myteam_4AHM` weg ✓; **T4** Reset (startGame auf laufendem Spiel): Server `takenTeams` [] / resetCount 1, S1+S2 landen nach ~30 s (SSE-Pufferung Testserver) auf Code-Eingabe, myteam-Schlüssel weg ✓; **T5** F5 bei S1 → direkt wieder Team Blau ✓; **T6** Offline per Node-Static-Server (kein api.php): Spiel V9ZT erstellt, nach Reload in Liste, bs_gs_V9ZT ✓ (file:// selbst nicht per Werkzeug steuerbar); **T7** Altstände 4AHM (mit alter Version angelegt, Team Blau belegt, bs_myteam gesetzt) und BQ6L: laden unverändert, S1 Reconnect ohne Wahl, L zeigt Punkt ✓; **T8** YSMD löschen → Liste/Registry ohne Eintrag, `YSMD.json` fehlt (nur .lock) ✓; Board zeigt Spielstand ✓. Schnelle Sync: MC-Antwort S1 → L 43 ms (Poll 500 ms). Konsole: keine JS-Fehler (nur Netzwerkmeldungen der Offline-Attrappe/404 favicon) | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-2.2 | Inline-Skripte `schiffeversenken/index.html` parsen ok; `node tests/run-tests.js` 101/101. Testserver nach Sync: Vorher/Nachher-Vergleich Karten-HTML + `#code-banner` identisch; **T1** Spiel erstellt (Liste, Registry, Inline-Banner „Spielcode: … (klicken zum Kopieren)“, Kopieren ohne Fehler), S1 (127.0.0.1) Code „ab1“ → Fehlertext, „2PNZ“ → `view.html` „⏳ Warte auf den Spielstart…“ ✓; **T6** Node-Static-Server ohne PHP (gestoppt): Spiel erstellen → Reload → in Liste, localStorage ✓, Löschen ✓; **T8** Löschen auf Testserver: Liste/Registry/Datei weg ✓. Konsole ohne JS-Fehler | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-2.3 | Inline-Skripte index/view/board parsen ok; `node tests/run-tests.js` 101/101. Testserver (L/S1/S2/B): **T1** ✓, **Race** zwei Geräte gleichzeitig Team Blau → genau eines gewinnt (Server [0]), dazu 3 parallele claim im Tab → einer gewinnt, **T2** belegt/Punkt ✓, **T3** Kick → S1 Meldung + Teamwahl, Schlüssel weg ✓, **T4** Reset → Server takenTeams [] resetCount 1, S1/S2 auf Code-Eingabe ✓, **T5** F5-Reconnect ✓, **T6** Node-Static-Server ohne PHP (gestoppt) ✓, **T7** Bestand 4AHM ✓, **T8** Löschen ✓; Board lädt; Konsole ohne JS-Fehler. Fund: `storage` muss der Kern sein, nicht der Wrapper (behoben vor Commit) | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-2.rev | Review nur lesend; 101/101; Browser T1/T3/T4/T5 + Teamwahl Schiffeversenken | bestanden (0 kritisch) | Opus-Agent |
| 2026-12-16 | AP-3.1 | `node --check quizpfad/js/quizpfad.js` ok; Inline-Skripte index 3/3, view 2/2, board 2/2 parsen ok; `node tests/run-tests.js` 101/101. Testserver (L=localhost, S1=127.0.0.1, S2/Tafel=zweiter Tab): **T7** (VOR Sync mit altem Stand: VLDB angelegt+gestartet, S1 Team 1 gewählt) nach Sync: lädt unverändert, Reload S1 → direkt wieder Team 1 (erster Reload nach Sync verlor den Schlüssel, nicht reproduzierbar, siehe Übergabenotiz), L zeigt Spiel/Punkt; **T1** TMEF erstellt (Liste, Registry, Banner), S1 gibt Code im Selector ein → `view.html?code=TMEF`, „⏳ Warte auf den Spielstart…“, nach Start Teamwahl; **T2** Team 1 belegt (disabled) bei S2, L grüner Punkt + Kick-Button; **T3** ✕ → `takenTeams` [1], S1 zurück in Teamwahl, `qp_myteam_TMEF` weg; **T4** Reset: Server `takenTeams` [], S1 abgemeldet (Teamwahl; resetCount bleibt 1 – Bestandsfund, siehe Übergabenotiz); **T5** F5 → S1 wieder Team 1; **T6** Node-Static-Server ohne PHP (gestoppt): Spiel erstellen → Reload → in Liste, `qp_gs_` gesetzt, Löschen ✓, nur Netzwerkfehler der Attrappe; **T8** F6JA löschen → Registry/Datei weg; Tafel `board.html`: lädt, Update Runde 7 nach Mutate (~18 s, SSE-Pufferung), keine JS-Fehler; `saveAnswer` (Plain-Save) erhält `takenTeams` | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-3.2 | `node --check quizpfad/js/quizpfad.js` ok; Inline-Skripte index 3/3, view 2/2, board 2/2 parsen ok; `node tests/run-tests.js` 101/101. Testserver (L=localhost, S1=127.0.0.1, S2=zweiter Tab, B=board.html), Vorher/Nachher Karten-HTML + Banner identisch: **T1** Spiel erstellt (Liste, Banner, URL `?code=`), S1 „ab1“ → Fehlertext, „h9nv“ → `view.html`, „⏳ Warte auf den Spielstart…“, nach Start Teamwahl live ✓; **Race** beide Geräte klicken Team 1 im selben Millisekunden-Takt → Server [0], ein Gewinner, Verlierer sieht „belegt“ ✓; **T2** Punkt + ✕ bei beiden Teams, „belegt“ bei Zweitgerät ✓; **T3** ✕ → Server [0], S1 Meldung + Teamwahl, Schlüssel weg, Team wieder frei ✓; **T4** Reset 1 (rc 1→2) und nach Neuladen der Lehrkraft-Seite Reset 2 (rc 2→3): Server `takenTeams` [], beide Schüler landen jedes Mal auf der Code-Eingabe (`view.html`), Schlüssel weg; Plain-Save der Lehrkraft lässt `resetCount` stehen ✓; Tafel lädt und wartet ✓; **T5** F5 → direkt wieder Team ✓; **T6** Node-Static-Server ohne PHP (gestoppt): Spiel erstellen → Reload → in Liste, `qp_gs_` gesetzt, Löschen entfernt Eintrag + Schlüssel ✓; **T7** Altstände VLDB (rc 1) und TMEF (ohne `resetCount`): Lehrkraft öffnet unverändert (Banner, Board), S1 mit gesetztem `qp_myteam_*` → direkt Team 1 ✓; **T8** Löschen → Registry/Datei weg ✓. Konsole ohne JS-Fehler | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-3.3 | `node --check` labyrinth.js/play.js ok; Inline-Skripte index 2/2, play 0/0, board 1/1 parsen ok; `node tests/run-tests.js` 101/101. Testserver (L=localhost, S1=127.0.0.1, S2=zweiter localhost-Tab, B=board.html), JS-Cache nach Sync per `fetch(…,{cache:'reload'})` + Reload umgangen: **T7** (VOR dem Sync mit altem Stand: U53E angelegt + gestartet, S1 Team Ritter, `lab_myteam_U53E=0`) nach Sync: L öffnet unverändert (Spielbrett, Punkt + ✕ bei Ritter), S1-Reload → direkt wieder Ritter im Spielbildschirm ✓; **T1** LBR3 erstellt (Liste, Registry, Banner „📱 Code: LBR3 Spieler ↗ Tafel ↗“, `?code=`), S1 tippt „lbr3“ im Spielwähler → `play.html?code=LBR3`, „⏳ Warte auf den Spielstart…“, nach Start Teamwahl (SSE ~31 s) ✓; **T2** S1 wählt Ritter, L Punkt + ✕, S2 (nach Reload) „Ritter belegt“ deaktiviert ✓ – live ohne Reload nicht, Bestandsfehler `play.html` (fehlendes `#team-select-screen`, siehe Übergabenotiz); **Polling-Fallback (M6)** S2 mit EventSource-Attrappe: Update in < 1 s, SSE-Neuversuch alle 2 s ✓; **T3** ✕ bei Ritter → Server `takenTeams` [], S1 „Vom Spielleiter getrennt…“ → Teamwahl, `lab_myteam_LBR3` weg, Ritter frei ✓; **T5** S1 wählt Ritter, F5 → direkt Ritter ✓; Zug S1 (`rollDice`) → `save` liefert `{ok:true,rev:7}`, L sieht Phase `direction`, Server `takenTeams` [0,1] bleibt ✓; **T4** Reset (`resetGameToSetup`): Server `phase` setup, `takenTeams` [], `resetCount` 1; S1 und S2 → `play.html` (Code-Eingabe), Schlüssel weg; Tafel zeigt „⏳ Warte auf den Spielstart…“ ✓; Neustart + Plain-Save → Server rc 1; L neu geladen, Reset → rc 2 ✓; **T6** Node-Static-Server ohne PHP (gestoppt): Spiel erstellen → Seite neu → in Liste (`lab_myteam_*` ignoriert), Löschen entfernt Eintrag + `lab_<CODE>` ✓; **T8** KZ2D löschen → Liste/Registry ohne Eintrag, nur `KZ2D.json.lock` bleibt ✓. Konsole: keine JS-Fehler (nur 409-CAS, Netzwerkfehler der Offline-Attrappe) | bestanden | Opus-Agent |
| 2026-12-16 | AP-3.4 | `node --check` labyrinth.js/play.js ok; Inline-Skripte index 2/2, play 0/0, board 1/1 parsen ok; `node tests/run-tests.js` 101/101. Testserver (L=localhost, S1=127.0.0.1, S2/Tafel=zweiter localhost-Tab), JS-Cache nach Sync per `fetch(…,{cache:'reload'})` umgangen; Vorher/Nachher Karten-HTML + Banner identisch: **T7** Altstand U53E (Team Ritter belegt, `lab_myteam_U53E=0`): L öffnet unverändert (Punkt + ✕), S1 lädt neu → direkt Ritter ✓; **T1** 4JW9 erstellt (Liste, Registry `labyrinth-games`, Banner, `?code=`), S1 „ab1“ → Fehlertext, „4jw9“ → `play.html?code=4JW9` „⏳ Warte auf den Spielstart…“, nach Start Teamwahl (gestylt, zentriert) ✓; **Race** zwei Geräte lösen `claim` auf Team 2 im selben Takt (±1 ms) aus → genau eines gewinnt, Server `[0,1]`; Teamwahl per UI: Verlierer sieht „belegt“ ✓; **T2** „belegt“ bei S2 live ohne Reload (~20 s SSE-Pufferung), L 2 Punkte + 2 ✕ ✓; **T3** ✕ bei Ritter → Server `[1]`, S1 „Vom Spielleiter getrennt…“ → Teamwahl, `lab_myteam_4JW9` weg, S2 sieht Ritter live wieder frei ✓; **T5** F5 bei S1 → direkt Ritter ✓; Zug (`rollDice`) → `takenTeams` bleibt ✓; **T4** `resetGameToSetup`: Server `phase` setup, `takenTeams` [], `resetCount` 1; S1 und S2 → `play.html` ohne Code (Code-Eingabe), Schlüssel weg; Tafel lädt/wartet ✓; **T6** Node-Static-Server ohne PHP (gestoppt): Spiel ZLEH erstellen → Seite neu → in Liste, `lab_ZLEH` gesetzt, Löschen entfernt Eintrag + Schlüssel ✓; **T8** 4JW9 löschen → Liste/Registry ohne Eintrag, `4JW9.json` fehlt (nur `.lock`) ✓; Fehlerbehebung `play.html` (Teamwahl gestylt/live) ✓. Konsole: keine JS-Fehler (409-CAS, Attrappen-Netzfehler) | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-3.5 | `node --check` leiterspiel.js ok; Inline-Skripte index 2/2, view 2/2 parsen ok; `node tests/run-tests.js` 101/101. Testserver (L=localhost, S1=127.0.0.1, S2=zweiter 127.0.0.1-Tab), JS-Cache per `fetch(url,{cache:'reload'})` umgangen: **T7** VOR Sync Spiel B7TH mit altem Skript angelegt (Startreihenfolge, `LsStorage.mutate` undefined), nach Sync auf L und S1 unverändert geladen, Teamwahl zeigt Gruppe 1/2/Zuschauer; Start durch L, S2 wählt Gruppe 2 (kein „belegt“ bei S1/S2 für dasselbe Team, wie heute), **Würfeln + MC-Antwort vom Schülergerät** → Server `liveQuestion` null, `usedQuestionIds` [q-1], Lehrkraft empfängt Stand. **T5** F5 auf S1 → Teamwahl erneut (nicht exklusiv, kein `ls_myteam_`). **T4** `confirmQuit` → Server phase setup, teams [], `resetCount` 1, kein `takenTeams`; Plain-Save der Lehrkraft nach Neueintritt lässt `resetCount` 1 stehen; S1 und S2 landen auf Code-Eingabe. **T1** neues Spiel: Registry/Liste + `#ls-code-banner`; **T8** Löschen → Registry und localStorage ohne Eintrag. **T6** Node-Static-Server ohne PHP (danach gestoppt): Spiel erstellt, nach Reload in Spielwähler-Liste (Fallback), keine JS-Fehler (nur 404 auf `api.php`). T2/T3 entsprechen heutigem Verhalten (kein Belegt/Kick). | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-3.6 | `node --check leiterspiel.js` ok; Inline-Skripte index 2/2, view 2/2 parsen ok; `node tests/run-tests.js` 101/101. Testserver (L=localhost, S1=127.0.0.1, S2=zweiter 127.0.0.1-Tab), JS-Cache per `fetch(url,{cache:'reload'})` umgangen. **Vorher/Nachher** (Bestandsspiel ZEAE in Startreihe, VOR dem Sync mit altem Code angelegt): Karten-HTML (Status „🎲 Startreihe“, Datum, Ablaufhinweis) und Banner `#ls-code-banner` identisch bis auf `ls-code-val` → `code-val`; Screenshot Spielwähler (Code-Feld, „Beitreten“, Kartenliste, „+ Neues Spiel erstellen“, „Solo spielen“, „Brett-Designer“, Badge unten rechts) gleich; zweimaliges `_gsEnter` erzeugt ein Badge. **T7** ZEAE öffnet auf L unverändert (`dice-order-screen`), S1 sieht Teamwahl Gruppe 1/2/Zuschauer. **T1** RLZX erstellt (Liste, Registry `ls-games`, Badge, `?code=`), S1: „ab1“ → Fehlertext, „rlzx“ → `view.html?code=RLZX`, „⏳ Warte auf den Spielstart…“; nach Start (Teamwahl, Startreihe, „Spiel starten“) Teamwahl bei S1 und S2. **T2/T3 (nicht exklusiv):** S1 und S2 wählen beide Gruppe 1 (kein „belegt“, kein `takenTeams` auf dem Server, kein `ls_myteam_`-Schlüssel); Zuschauer-Option → Spielansicht ohne Würfel. **Würfeln + MC-Antwort vom Schülergerät** → Server `liveQuestion` null, `usedQuestionIds` [q-extra0], Position 5. **T5** F5 bei S1 → Teamwahl erneut (wie heute). **T4** `confirmQuit` → Server phase setup, teams [], `resetCount` 1, kein `takenTeams`, Badge/URL/Code der Lehrkraft zurückgesetzt (`resetToSelector`); S1 und S2 landen auf `view.html` ohne Code (~25 s, SSE-Pufferung). **T8** RLZX löschen → Liste/Registry/localStorage ohne Eintrag, nur `.json.lock` bleibt. **T6** Node-Static-Server 127.0.0.1:8098 ohne PHP (danach per Prozess-Id gestoppt): Spiel 4FTN erstellt, Seite neu → in Liste (`ls_gs_4FTN`), Löschen entfernt Eintrag + Schlüssel. Konsole: keine JS-Fehler (nur 404 für das fehlende `api.php` im Offline-Test) | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-3.7 | `node --check leiterspiel.js` ok; Inline-Skripte index 2/2, view 2/2 parsen; `node tests/run-tests.js` 101/101. Testserver (L=localhost, S1=127.0.0.1, S2=localhost-Tab), JS-Cache per `fetch(…,{cache:'reload'})` umgangen. **T7** Altstand OLD7 (laufend, ohne `takenTeams`, vor Sync angelegt): L öffnet unverändert, S1 Teamwahl ohne falschen Kick ✓; **T2** S1 wählt Gruppe 1 → Server `takenTeams` [0], S2 sieht „belegt“ (`.team-option.taken`, `.ts-taken`), L Punkt + ✕ (live, ~8 s) ✓; **T3** ✕ → Server [], S1 Meldung „Du wurdest vom Spielleiter getrennt…“ → Teamwahl, `ls_myteam_OLD7` weg ✓; **T5** Team wählen, Seite neu (`view.html?code=`) → direkt wieder Team im Spiel, Schlüssel `0` ✓; Würfeln + MC-Antwort vom Schülergerät → `takenTeams` [0] bleibt, `usedQuestionIds` [q-extra7], Zug weiter; Plain-Save der Lehrkraft lässt `takenTeams` stehen ✓; **T4** `confirmQuit`: Server `takenTeams` [], `resetCount` 1, phase setup; S1 und S2 landen auf der Code-Eingabe (`view.html` ohne Code), Schlüssel weg ✓; **T1** neues Spiel DDVJ (Liste, Registry, Badge), S1 „ab1“ → Fehlertext, „ddvj“ im Spielwähler → `view.html?code=`, „⏳ Warte auf den Spielstart…“ (S1 + S2); Start (dice-order) → Server `takenTeams` [] , Teamwahl live bei S1/S2 ✓; Teamwahl Gruppe 3: S1 gewinnt, S2 sieht „belegt“ (sequenziell); **Race** 3 parallele `claim` auf Team 4 (drei Sitze, ein Tab) → genau einer gewinnt, Server [2,3] ✓; **T8** DDVJ löschen → Registry/localStorage/Datei weg ✓; **T6** Node-Static-Server 127.0.0.1:8097 ohne PHP (danach per Port-Prozess gestoppt): Spiel erstellen → Seite neu → in Liste (`ls_gs_`), Löschen ✓. Phasen-Smoke: Spielwähler/Beitrittsseiten QuizPfad, Labyrinth, Schiffeversenken laden (Karten sichtbar, `gsCreateTeamSeat` vorhanden); Vollmatrix dort nicht wiederholt (Dateien unverändert). Konsole: keine JS-Fehler (nur 409-CAS, 404 `api.php` im Offline-Test) | bestanden (Phasen-Integration nur Smoke) | Sonnet-Agent |
| 2026-12-16 | AP-3.rev | Review nur lesend; 101/101; `node --check` + Inline-Parse aller geänderten Dateien; Browser-Kurzmatrix QuizPfad/Labyrinth/Leiterspiel/Schiffeversenken (Beitritt, belegt, Kick, Reset, Zug danach rc stabil, Löschen) | bestanden (0 kritisch, M1 → AP-3.fix1) | Opus-Agent |
| 2026-12-16 | AP-3.fix1 | `node --check` teamseat-Test ok; rot (7d471f5): 106 bestanden, 3 fehlgeschlagen (M1 a, b2, e); mit Implementierung (Patch `C:\tmp\ap3fix1-m1-impl.patch`) 107/2 – zwei BESTEHENDE Tests (Kick-Stand `GAME({takenTeams:[0]})` mit Fixture-`_rev 1`) widersprechen Vorgehen 1a; Gegenprobe mit diesen zwei Stellen auf `_rev: 3` (Testkopie außerhalb des Repos) 109/0. Implementierung zurückgenommen, G1–G4 und Browser nicht durchgeführt | blockiert (✗) | Opus-Agent |
| 2026-12-16 | AP-3.fix1 (Abschluss) | Nach Freigabe: `node --check` game-session.js, quizpfad.js, labyrinth.js, leiterspiel.js ok; Inline-Skripte aller 11 geänderten HTML parsen (QuizPfad 3/3, 2/2, 2/2; Labyrinth 2/2, 0/0, 1/1; Leiterspiel 2/2, 2/2; Schiffeversenken 3/3, 2/2, 2/2); grün (8351d4e) `node tests/run-tests.js` 109/109; Guard byte-gleich. Testserver nach Sync (L=localhost, S1=127.0.0.1, JS-Cache per `fetch(…,{cache:'reload'})` + neue `?v=`): **M1 Leiterspiel** JT5E: Schülerseite neu geladen, nach ~2 s Gruppe 1 gewählt, 72 s beobachtet → `ls_myteam_JT5E`=0 durchgehend, Server `takenTeams` [0], Warte-Screen; gezielter Aufruf `seat.check` mit Altstand (`_rev` 2 < 3, ohne eigene Id) → `started`, Sitz bleibt; **G4** Startreihe gewürfelt, „Spiel starten“ → `takenTeams` [] → [0], Punkt + ✕ nach < 1 s (vorher erst mit SSE-Stand); **T5** F5 → direkt `screen-game`, Team 0; **T3** ✕ → Server [] (rev 5), S1 nach 16 s Meldung → Teamwahl, Schlüssel weg; **T4** `confirmQuit` → Server setup, [] , rc 1; S1 → `view.html` ohne Code, Schlüssel weg. **M1 QuizPfad** YGUY: neu geladen, sofort Team 1 gewählt, 64 s beobachtet → `qp_myteam_YGUY`=0, `screen-game` durchgehend; L Punkt + ✕; **T5** F5 → direkt Team; **T3** ✕ → Server [] , S1 nach 18 s Teamwahl, Schlüssel weg; **T4** Reset (`startGame` auf laufendem Spiel) → Server [] , rc 2; S1 → `view.html` Code-Eingabe. **G1** QuizPfad + Schiffeversenken (Live-Skript mit Kern-Objekt geprüft): Spiel erstellen, in Liste, `_gsEnter` (Screen, Banner, `?code=`), Löschen → Liste/Registry/localStorage ohne Eintrag. **Labyrinth** Y47Y: Reset (`resetGameToSetup`) leert `takenTeams` [0,1] → [] (rc 1); **G3** gezielt mit `GameSync.mutate`→`null`: Rückfall-Save → Server `takenTeams` [] , phase setup, rc 2. Testspiele JT5E, YGUY, Y47Y, DARU, CLUR gelöscht, Schlüssel entfernt. Konsole: keine JS-Fehler (nur 409-CAS) | bestanden | Opus-Agent |
| 2026-12-16 | AP-3.doc | Doku-AP; `node tests/run-tests.js` 109/109; Relativlinks und Anker der geänderten Docs per Skript geprüft | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-4.1 | TDD: rot ca32b06 (109 ✓ / 32 ✗), grün 77516f6: `node --check js/game-session.js` ok, `node tests/run-tests.js` 141/141; Guard-Abschnitt byte-gleich zu `js/session-guard.js`; Mutationsprobe Rev-Grenze (3 Tests rot); `api.php`-Filter lassen `_rev` stehen (Quelltext geprüft) | bestanden | Opus-Agent |
| 2026-12-16 | AP-4.2 | `node --check` shared/game/play ok; Inline-Skripte index 1/1, view 1/1, board 1/1 parsen; `node tests/run-tests.js` 141/141. Testserver (L=localhost, S1=127.0.0.1, S2=`s2.localhost`, B=board.html), JS-Cache per `fetch(…,{cache:'reload'})` umgangen. **T7** Altstand T7JO (VOR Sync mit altem Code per API: laufend, Runde `collecting`, Spieler Anna=Rater/Ben/Cara, `jo_playerId_T7JO` gesetzt): L öffnet unverändert (Spielwähler-Karte „🟢 Läuft · Datum ohne Jahr“, kein Ablaufhinweis), S1 (Ben) reconnectet direkt in die Runde und sieht das Geheimwort, S2 (Anna=Rater) sieht es nicht; **Viewer-Filter** Netzwerk: GET/SSE mit `&playerId=<Id>` bzw. `*` (Tafel); Antworten für Rater, `*` und gepufferte SSE-Nachrichten ohne `secretWord`, für Hinweisgeber und Lehrkraft mit; **Runde komplett** (Altstand): Hinweise Ben „Obst“ + Cara „obst" → beide als Duplikat gestrichen, L stellt einen wieder her → „Freigeben (1 Hinweis)“ → Rater-Ansicht mit Hinweis, „Richtig“ → Wort für alle sichtbar. **T1** neues Spiel QXLA (Liste, Inline-Banner, URL, Lobby, Code-Eingabe „ab1“ → Fehlertext), S1/S2/Tafel-Tab treten per Code-Eingabe + Namen bei (Dora/Emil/Fritz, `p-…`-Id gespeichert), Lobby zeigt alle drei, Runde gestartet; **T5** F5 bei Dora (Rater) → gleiche Id, direkt in der Runde, kein Geheimwort im Speicher; **Tafel** zeigt nur „Dora rät“; **T3** Kick Fritz mitten in der Runde → `players` + `turnOrder` ohne Fritz, Hinweis von Emil bleibt erhalten, Fritz-Gerät: Kick-Meldung → Namensscreen, `jo_playerId_QXLA` + Viewer-Id weg; Kick der Rater:in Dora → `currentRound` null, Gerät wie Fritz; **T8** Löschen per Spielwähler: Karte weg, Server-Datei gelöscht, localStorage-Eintrag weg; **Polling-Fallback (M6)** mit abgeschaltetem EventSource: Beitritt, 4,5 s Ruhe → 1 Callback, danach Serveränderung (Runde gestartet) nach ≤ 2,5 s angezeigt (2 Callbacks gesamt, kein Re-Render im Leerlauf); **T6** Node-Static-Server mit abgebrochener Verbindung für `api.php` (Port 8098, danach gestoppt): `checkServer()` false, Spiel erstellen → Liste (localStorage-Fallback), Banner, Beitritt eines zweiten Tabs (Name mit `<b>` wird roh gespeichert, Klemmung erst beim Laden durch `sanitize`, wie vorher), Kick, Löschen ohne JS-Fehler (nur erwartete Ressourcen-Fehler der abgebrochenen api-Aufrufe); Konsole auf allen Online-Tabs ohne JS-Fehler (409-CAS-Konflikte anderer Spiele-Tabs aus früheren Seitenladungen). Testspiele QXLA, T7JO, POLL, Y42P, N2JY gelöscht | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-4.3 | `node --check` shared/game/play ok; Inline-Skripte index 1/1, view 1/1, board 1/1 parsen; `node tests/run-tests.js` 141/141. Testserver (L=localhost, S1=127.0.0.1, S2/S3/S4=`s2/s3/s4.localhost`, B=board.html), JS-Cache per `fetch(…,{cache:'reload'})` umgangen. **T7** Altstand T7IN (VOR Sync mit altem Code per API: laufend, Runde `questioning`, 4 Spieler, Insider Ben, Master Anna, `in_playerId_T7IN` gesetzt): L öffnet unverändert (Spielwähler-Karte „🟢 Läuft · Datum ohne Jahr“, kein Ablaufhinweis; Runde mit Geheimwort und Insider-Id), S1 (Ben) reconnectet direkt als INSIDER mit Wort, S2 (Cara) als Bürger:in ohne Wort/Insider-Id; Tafel nur „Stellt Anna eure Fragen“, Timer läuft; **Viewer-Filter** Netzwerk (curl + Browser): Lehrkraft (kein `playerId`) `secretWord`+`insiderId`; Master nur `secretWord`; Insider beide (eigene Id); Bürger:in und Tafel (`*`) keines von beiden; SSE einer Bürgerin: 8 Nachrichten (questioning → voting ×6 → voteClosed) ohne `secretWord`/`insiderId`; **Abstimmung** (Altstand): Stimmen von zwei Schülergeräten per UI-Klick, zwei weitere per `mutate` mit gesetzter Viewer-Id → bei 2:2 Stichwahl (`runoffIds` [Ben, Dora], `votes` leer), nach Stichwahl `voteClosed`, `votedId` korrekt; **Geheimfeld-Schutz:** nach jeder Schüler-POST (gefilterte Viewer, Rev 4 bis 9) stehen `secretWord` und `insiderId` unverändert auf dem Server (ungefilterter GET); Lehrkraft deckt auf (`revealResult`): `result team`, `roundHistory` mit Wort. **T1** neues Spiel UT2D (Liste, Setup-/Kategorie-/Lobby-Screen, Inline-Banner, URL), S1 „ab1“ → Fehlertext, „ut2d“ im Spielwähler → `view.html?code=`, Namen Eva/Fred/Gina/Hans (`p-…`-Id gespeichert), Lobby zeigt alle; **T3** Kick Hans in der Lobby (✕-Button) → `players` ohne Hans, Gerät: Kick-Meldung → Namensscreen, `in_playerId_UT2D` weg, Wiederbeitritt neue Id; Spiel gestartet, Runde 2 (Master Eva, Insider Hans), **Viewer-Filter** wie oben; **Stichwahl live** mit vier parallelen Stimmabgaben (CAS) → alle vier Stimmen landen; Kick **Hans mitten in der Runde** → `players` + `turnOrder` ohne Hans, `currentTurnIdx` geklemmt, Runde bleibt, Gerät zurück; **Späteinstieg** (`onJoin`): Hans2 tritt in laufendem Spiel bei → letzte Stelle in `turnOrder`; Kick des **Masters** → `currentRound` null, Gerät zurück; **T5** F5 bei Master/Insider/Bürger:in → gleiche Id, direkt in der Runde, Rolle richtig, kein Geheimwort bei Bürger:in; **Timer** läuft auf Tafel (4:53, kein Startversatz); **T8** T7IN und UT2D über Spielwähler gelöscht → Liste, Registry, localStorage ohne Eintrag, Server `[]` (nur `.lock`); **T6** Node-Static-Server 127.0.0.1:8099 mit abgebrochener Verbindung für `api.php` (danach per PID gestoppt): `checkServer()` false, Spiel erstellen → Liste (localStorage-Fallback), Beitritt über zweiten Tab (Name `Offi<b>` roh gespeichert, Klemmung beim Laden), Kick → Gerät zurück (lokaler Poll), Löschen, ohne JS-Fehler. Konsole: keine JS-Fehler (409-CAS, einmal HTTP 500 auf einem POST bei SSE-Ablauf, `ERR_NETWORK_IO_SUSPENDED` der Hintergrund-Tabs). Testspiele T7IN, UT2D, G73E gelöscht, Test-localStorage entfernt | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-4.4 | `node --check` shared/game/play ok; Inline-Skripte index 1/1, view 1/1, board 1/1 parsen; `node tests/run-tests.js` 141/141. Testserver (L=localhost, S1..S5=`127.0.0.1`, `s2/s3/s4/s5.localhost`, B=board.html), JS-Cache durch neue `?v=` umgangen. **T7** Altstand T7HS (VOR Sync mit altem Code per API: laufend, Runde `hinting`, 5 Spieler, Hochstapler Cara, `secretWord` gesetzt): nach Sync Lehrkraft sieht alles, S1 (`hs_playerId_T7HS`=Cara-Id) reconnectet direkt ins Spiel als Hochstapler ohne Wort, S2 (Ben) sieht das Wort ✓. **T1** neues Spiel (Karten-HTML/Status/Datum wie vorher, URL `?code=`, Inline-Banner), 5 Spieler:innen treten per Code bei (`hs_playerId_<CODE>`, `players[]` mit `id,name,joinedAt`, kein `turnOrder` im Stand) ✓. **T3** Kick im Warteraum: S5 zeigt `screen-kicked` → `screen-name` (27 s SSE-Puffer), Schlüssel weg, neuer Beitritt mit neuer Id ✓. **Viewer-Filter** (Netzwerkantwort `?f=hs-game&playerId=…`): Runde 1 (1 Hochstapler): Hochstapler ohne `secretWord`, `impostorIds` = nur eigene Id; 4 andere mit Wort und `impostorIds: []`; Tafel (`*`) ohne `secretWord` und ohne Ids; Lehrkraft alles. Runde 2 (2 Hochstapler, Ben+Cara): beide ohne Wort, jeder nur die eigene Id, übrige mit Wort. **Geheimfeld-Schutz:** nach 4 und nach allen Schüler-`mutate`-POSTs (Abstimmung, Stichwahl, Schließen) liefert der Server (Lehrkraft-GET) `secretWord`+`impostorIds` unverändert ✓. **Runde komplett:** Hinweisrunden 1/2, Abstimmung, Gleichstand → Stichwahl (`runoffIds` [Cara, Dora]), Stimmen schließen im selben mutate → `voteClosed` (`votedId`=Cara), `resolveVote` → `lastChance`, `lastChanceResolve(false)` → `honest`, Ergebnis/`roundHistory` ✓; Tafel in `lastChance` ohne Wort ✓. **T5** F5 von S3 (Cara, Hochstapler) in `lastChance`: gleiche Id, Spielansicht, `impostorIds` nur eigene, kein Wort ✓. **Hochstapler-Kick** (Runde 2, hinting): Ben (S2) → Meldung + Namensscreen, Schlüssel weg; `players`/`speakOrder` bereinigt, kein `turnOrder`-Feld angelegt; `impostorIds` bleibt wegen Server-`protectSecretRoundFields` auf 2 (vorbestehend, siehe Notiz) ✓/Befund. **T8** Spiele über den Spielwähler gelöscht (Karte weg, Registry-Eintrag weg, Datei weg, GET → `[]`). **T6** Node-Static-Server, der `api.php` abbricht (Port 8096): Spiel erstellen, Spielwähler zeigt es (localStorage-Registry), neu laden + Setup, Löschen ✓; nur erwartete `ERR_EMPTY_RESPONSE` in der Konsole; sonst keine Konsolenfehler (L, S1). **Phasen-Smoke:** Just One, Insider, QuizPfad (S1 `view.html` → „⏳ Warte auf den Spielstart…“), Schiffeversenken, Labyrinth, Leiterspiel: Spiel erstellen (Setup-Screen, Registry-Eintrag) und löschen ✓; T3/T5 der Team-Spiele nicht erneut (Dateien/Kern unverändert seit AP-3.rev) | bestanden (Befund: Kick eines von 2 Hochstaplern, vorbestehend) | Sonnet-Agent |
| 2026-12-16 | AP-4.rev | Review nur lesend; 141/141; Inline-Parse 9 Seiten; Browser Just One/Insider/Hochstapler (Filter je Rolle inkl. Tafel, Geheimfeld-Schutz, Kick, F5, Löschen, parallele Beitritte) | bestanden (0 kritisch, M1 → AP-4.fix1) | Opus-Agent |
| 2026-12-16 | AP-4.fix1 | `node --check` 3× play.js ok; Inline-Parse view.html 3× 1/1; `node tests/run-tests.js` 147/147 (+6). Testserver nach Sync, `?v=3`. Je Spiel (Hochstapler `YDPP`, Insider `4F53`, Just One `X29U`; Lehrkraft `localhost`, Schüler `127.0.0.1`, `s2/s3/s4/s5.localhost`): Runde gestartet, **neues Gerät (s4) ohne gespeicherte Id mitten in der Runde**: erster Netzwerk-Load `…-game&code=…&playerId=*`, Antwort/`remoteState` ohne `secretWord`/`insiderId` und mit leeren `impostorIds`; Beitritt (mitten in Runde, Nicht-Hochstapler/Nicht-Insider sieht Wort bzw. Spielansicht ✓); F5: erster Load mit eigener Id, direkt Spielansicht ✓; Kick durch Lehrkraft (SSE ~25 s): `screen-kicked`, Schlüssel + `myPlayerId` weg ✓; gekicktes Gerät ruft `submitVote`/`submitClue` manuell auf: 0 Schreib-Requests (fetch-Zähler) ✓. Konsole ohne Fehler. Testspiele gelöscht, localStorage aller Tabs geleert (Begriffe nur über `wordlistData` im Lehrkraft-Tab, nichts in `jo_wordlists`/Server geschrieben) | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-4.doc | Doku-AP; `node tests/run-tests.js` 147/147; Relativlinks und Anker der geänderten Docs per Skript geprüft | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-5.1 | `node --check` game-session.js, shared.js, Tests ok; Inline-Skripte aller 25 geänderten HTML parsen; rot (eb96367): 155 ✓/8 ✗, grün (a58ba88): `node tests/run-tests.js` 164/164 (+17: 6 `cacheLoads`, 11 StorageManager); Gegenprobe alte `shared.js`: 7 der 11 ebenfalls grün, 4 weichen wie gewollt ab (`_rqCore`, `takenTeams`-Strip, Offline-Scan, SSE-Retry). Guard byte-gleich. Testserver (L=localhost, S1=127.0.0.1, S2/Tafel=`s2.localhost`): **T7** F8NZ VOR dem Sync mit altem Code angelegt, gestartet, eine Frage gespielt → danach „Fortsetzen“ und Beitritt laden 600/500 Pkt., gespielte Zelle, `_rev` 7 ✓; Feldwahl (CAS), MC-Antwort vom Schülergerät, „Weiß nicht“, „Ich weiß es!“ ✓; **T5** Neuladen → erneute Teamwahl wie heute ✓; **T4** Reset → Server `setup`, `resetCount` 1, kein `takenTeams`; Plain-Save erhält 1, Neuladen + zweiter Reset → 2; S1 auf Code-Eingabe, Tafel wartet ✓; **T1** neues Spiel über `admin.html` und `index.html`, Titel speichern, falscher Code → Fehlertext, S1 tritt im Setup bei und bekommt nach Start die Teamwahl ✓; **T8** 3 Spiele gelöscht (Liste, Registry, Datei), „Fortsetzen“ weg, S2 mit Cache-Stand bekommt „nicht gefunden“ ✓; **T6** Node-Static-Server mit abgebrochenem `api.php` (Spiel anlegen/starten, Liste in `admin.html`, Beitritt, Reset-Abmeldung über localStorage) ✓ – echtes `file://` nur per Node-Test, nicht im Browser; Root-`admin.html`: Laden, Frage ändern, MD-Import, Speichern ✓; `practice.html` Start und 5 Fragen ✓. Smoke QuizPfad/Just One (anlegen, laden, löschen) ✓. `questions.json` danach wiederhergestellt (MD5 gleich), Testspiele gelöscht. SSE-Abbruch nur im Node-Test | bestanden | Opus-Agent |
| 2026-12-16 | AP-5.2 | `node --check` admin.js ok; Inline-Skripte admin.html 2/2 parsen; `node tests/run-tests.js` 164/164. Testserver nach Sync: Vorher/Nachher Karten-HTML und berechnete Stile des Löschen-Knopfs verglichen (identisch, Karte 590×71); **T7** Spiel VD56 vor dem Sync angelegt → nach dem Sync Klick auf die Karte öffnet es (`?code=VD56`, Admin sichtbar); **T1** „+ Neues Spiel erstellen“ (WWZ3) → Registry + Liste, S1 (127.0.0.1) gibt WWZ3 in `index.html` ein → `view.html?code=WWZ3`; **T8** ✕ → Eintrag, Registry, Datei weg; **T6** Node-Static-Server (127.0.0.1:8097, `api.php` mit `socket.destroy()`, danach per PID gestoppt): Spiel in `admin.html` anlegen, Neuladen → Karte da (`rq_gamestate_<CODE>`), Löschen entfernt Karte und Schlüssel; XSS: gestellte Registry mit `AB');alert(1);('` → nicht gerendert, Titel escaped, Labels Läuft/Pausiert/Beendet ok. Konsole: nur erwartete `ERR_EMPTY_RESPONSE` im Offline-Test. **Nicht getestet:** echtes `file://`; `index.html` (`#join-screen`) nur Beitritt per `joinGame` (Code unverändert); SSE-Pfad nicht betroffen. Testspiele VD56/WWZ3/RLWU gelöscht; `questions.json` nicht angefasst | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-5.3 | Inline-Skript `risiko-quiz/view.html` parst 1/1; `node tests/run-tests.js` 164/164. Testserver (127.0.0.1 = S1, `s2.localhost` = S2, `s3.localhost` = Tafel), Spiel B3NA über die Lehrkraft-Oberfläche: **T1** Warte-Text im Setup, nach Start Teamwahl; **T2** zwei Geräte wählen dasselbe Team (nicht exklusiv, wie heute); **T5** Neuladen → erneute Teamwahl; Feldwahl, offene Frage, „Weiß nicht“, „Ich weiß es!“, MC-Antwort, Wertung durch die Lehrkraft; Tafel `?tafel=1` zeigt `spectator`; **T4** Reset → `setup`, `resetCount` 1, S1/S2 auf Code-Eingabe, Tafel wartet; Zuschauer-Option (Tafelmodus) funktioniert; **T8** Spiel gelöscht. Konsole ohne Fehler. **Nicht getestet:** T3 (nicht exklusiv n. a.), T6 Offline, T7 streng (Spiel nach dem Sync angelegt), SSE (gepuffert, Poll), Menü-Reset (Passwort; `resetGame()` direkt). Fremde Spiele 3W4S/H5RX stehen gelassen, `questions.json` nicht angefasst | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-5.4 | `node --check` game.js ok; Inline-Skripte view/index parsen; `node tests/run-tests.js` 164/164. Testserver (L=localhost, S1=127.0.0.1, S2=`s2.localhost`): T7 (laufendes Altspiel ohne `takenTeams` vor dem Sync, kein falscher Kick), T1–T5, T8 exklusiv (Race über drei Sitze, Kick bleibt nach Lehrkraft-Plain-Save erhalten, F5-Reconnect, Teamwechsel gibt Platz frei, zwei Resets + `replayGame` leeren `takenTeams`), Zuschauer/Tafel belegen nichts, Spielzüge (Feldwahl, MC, offen, „Weiß nicht“, „Ich weiß es!“); T6 über Node-Static-Server (Spielliste offline ok, Beitritt bei toter API nicht möglich) | bestanden (T6 eingeschränkt, `file://` nicht getestet) | Sonnet-Agent |
| 2026-12-16 | Phase 5 Integration | Kurzdurchlauf T1/T3/T5 für Schiffeversenken, QuizPfad, Labyrinth, Leiterspiel, Just One, Insider, Hochstapler auf dem Testserver (Beitritt über Spielwähler, Wartescreen im Setup bzw. Lobby, Teamwahl/Namen, F5-Reconnect, Kick mit Rückkehr zur Teamwahl/Namenseingabe); Risiko-Quiz komplett (siehe AP-5.4) | bestanden (Leiterspiel: Setup-Wartescreen nicht erneut geprüft) | Sonnet-Agent |
| 2026-12-16 | AP-5.rev | Review nur lesend; 164/164; Inline-Parse aller 25 geänderten Seiten; 15 Mutationsproben (14 erkannt); Browser Lehrkraft + zwei Geräte (Warten, belegt, Kick mitten in der Frage, Wiedereintritt, beide Resets); M1 und M2 reproduziert. Nicht geprüft: echtes `file://`, ungepuffertes SSE, Root-`admin.html` Speichern/Import (nur Codevergleich) | bestanden (0 kritisch, M1/M2 → AP-5.fix1) | Opus-Agent |
| 2026-12-16 | AP-5.fix1 | `node --check` game-session.js, game.js, cache-Test ok; Inline-Skripte aller 25 geänderten HTML parsen; rot (3833ff3) 167/2, grün (146f28b) `node tests/run-tests.js` 169/169 (+5); Guard byte-gleich; `?v=5` auf allen 25 Seiten. Testserver (L=localhost, S1=127.0.0.1, S2=`s2.localhost`), Spiel RALY: **M1** Cache `setup` → `running` per SSE → SSE-Fehler + `fetch`-Fehler (simuliert): Zuschauer 12,5 s und Teamwahl 3,5 s ohne Abmeldung, danach normal weiter; **Reset während des Aussetzers** → S1 (Teamwahl) und S2 (im Team) nach Wiederkehr auf der Code-Eingabe, `resetCount` 2; **M2** S1 Team 1 → Ende (Rangliste ok, Schlüssel weg) → „Nochmal spielen“ → S2 wählt Team 1 → S1 öffnet neu: Teamwahl, Team 1 „belegt“; **G2** Abfragen der Lehrkraft: im Spiel 9 in 4 s, nach Ende 0, nach Reset 0, nach Start und „Fortsetzen“ läuft der Poll, Belegung live; **G1** Screenshots dunkel/hell, Kontrast gemessen 4,6–7,2:1; Kick per ✕ und F5-Reconnect ok. QuizPfad (QBBX) und Just One (BDQP): Beitritt, F5, Kick ok. Testspiele gelöscht, Fragen-DB unverändert (Prüfsumme). Konsole ohne JS-Fehler | bestanden (`file://` und ungepuffertes SSE nicht getestet) | Opus-Agent |
| 2026-12-16 | AP-5.doc | Doku-AP; `node tests/run-tests.js` 169/169; Relativlinks und Anker aller geänderten MD-Dateien per Wegwerf-Skript geprüft (nur drei Platzhalter-Treffer, schon vorher vorhanden); `git diff` nur MD; Aussagen der Notizen an `shared.js`, `admin.js`, `view.html`, `game.js`, `game-session.js` und den `?v=`-Ständen geprüft | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-6.1 | `node --check` `_templates/spielverwaltung/game-session-setup.js` ok; Probelauf mit `tests/helpers/fake-env.js` + simuliertem Server (Temp-Skript, nicht im Repo): Spiel anlegen, Registry, Start, claim/Doppel-claim/release/lost-seat, Reset (`resetCount`), Roster join/kick; `node tests/run-tests.js` 169/169; Grep `XxxStorage.js\|game-manager` ohne Treffer außer Plan/Übergabe | bestanden | Sonnet-Agent |
| 2026-12-16 | AP-6.2 | `node --check` aller geänderten JS ok; Inline-Skripte der 25 geänderten Seiten parsen; `node tests/run-tests.js` 168/168 (Guard-Tests nur noch gegen `game-session.js`, 169 → 168). Testserver nach Sync (`session-guard.js` dort 404), Lehrkraft `localhost`, Schüler `127.0.0.1`, je Spiel neues Testspiel über die Lehrkraft-Oberfläche/Funktionen: **Schiffeversenken (7X4L), QuizPfad (D3F8), Labyrinth (2Z2U), Leiterspiel (DNQD), Risiko-Quiz (STPV):** T1 Code-Eingabe → `view`/`play` mit „⏳ Warte auf den Spielstart…“ (Leiterspiel: erst nach Start der Startreihe Teamwahl); T5 Teamwahl, Neuladen → wieder im Team (Schlüssel `*_myteam_<CODE>`); T3 Kick → `takenTeams` leer, Gerät landet nach ~20–30 s in der Teamwahl, Schlüssel weg (Schiffeversenken zeigt „getrennt“-Meldung); T4 Reset (Schiffeversenken `startGame()`, QuizPfad `startGame()`, Labyrinth `resetGameToSetup`, Leiterspiel `confirmQuit`, Risiko `resetGame`) → Server `takenTeams` [], `resetCount` erhöht, Gerät zeigt „Das Spiel wurde zurückgesetzt. Bitte den Spielcode neu eingeben“ und Schlüssel weg. **Just One (D2MC), Insider (BEJP), Hochstapler (QXA3):** T1 Beitritt in der Lobby mit Namen, T5 Neuladen → gleiche `playerId`, kein Doppeleintrag, T3 Kick → `players` leer, Gerät zurück auf Namenseingabe, Id weg; T4 nicht anwendbar (kein Guard-Reset). Seitenladen ohne Konsolenfehler (Konsole nur 3 × HTTP 400 von eigenen Fehl-Fetches mit falschem Prefix `lab-game`): `admin.html`, `risiko-quiz` admin/practice/index/view (+`?tafel=1`), alle sieben Tafelseiten (`board.html`), `spiele.html`, alle Lehrkraft- und Schülerseiten der acht Spiele; 167 Script-/CSS-Requests von 25 Seiten alle 200. Testspiele gelöscht (3W4S/H5RX unberührt, Fragen-/Begriffs-DB unverändert, Begriffe nur im Speicher). Nicht getestet: T6, komplette Spielrunden, geänderte Vorlage zur Laufzeit. |
| 2026-12-16 | AP-6.rev | Gesamtabnahme nur lesend; 168/168; 23 Mutationsproben (20 erkannt, Rest folgenlos); Schlüsselvergleich alt/neu; Vorlage in Node ausgeführt (M1, M2 reproduziert); Browser: vollständige Runde Just One und QuizPfad, Risiko-Quiz MC und „Nochmal spielen“. Nicht geprüft: `file://`, ungepuffertes SSE, volle Runden der übrigen fünf Spiele | bestanden (0 kritisch) | Opus-Agent |
| 2026-12-16 | AP-6.doc | Doku-AP; `node tests/run-tests.js` 168/168; Relativlinks und Anker aller geänderten MD-Dateien (und Verweise „CLAUDE.md → …“) per Wegwerf-Skript geprüft (nur Platzhalter-Treffer `data/images/…`, `…`, `Quelle`, schon vorher vorhanden); Grep `XxxStorage` und `?v=5` ohne Treffer außerhalb Plan/Übergabe, `session-guard` nur noch als „gelöscht“-Vermerk; `git diff` nur MD; Aussagen an Code geprüft (`?v=6` auf 25 Seiten, `pollMs:500`, Wrapper um `_joCore/_inCore/_hsCore`). |
| 2026-12-17 | AP-7.1 | Nur lesend am Code. Node-Skript (Temp, nicht im Repo) mit den echten `js/game-session.js`/`shared.js` gegen den Testserver (Phase-6-Stand): N1, N5, N7, N8, N11, N12, N17, N21 reproduziert; N18 offline im Speicher-Nachbau reproduziert; N3 Serverseite (400 bei ungültigem Code, 403 ohne Token). Testspiel `T71A` in fünf Spielen angelegt und wieder gelöscht. Nicht geprüft: Browser (N2, N4, N6, N9, N10, N14–N16, N19 nur aus dem Code), sowie echte Läufe mit mehreren Geräten. `node tests/run-tests.js` 168/168 | bestanden | Opus-Agent |
| 2026-12-17 | AP-7.2 | Rot vorab: 22 Fehlschläge, danach `node tests/run-tests.js` 199/199. `node --check` aller geänderten JS, 40 Inline-Skripte parsen, `?v=7` auf 25 Seiten. **Browser** (Testserver, Lehrkraft `localhost`, Schüler `127.0.0.1`, `s2`–`s4.localhost`): **Insider** präparierte Id löst beim Klick auf den Chip ohne Klemme Code aus; nach der Änderung 5 Einträge auf dem Server, 4 Chips, 3 gültige Abstimmungsknöpfe. F5, vollständige Abstimmung mit 4 Geräten, Aufdecken, Kick (nach ~38 s Namenseingabe). **Just One** F5, Hinweise, Streichen, Re-Join der Rater:in lässt `_rev` und Geheimwort unverändert, Kick. **QuizPfad** Teamwahl, Lehrkraft-Neuladen + Save, F5, Wahl als reine Zahl, Kick, Reset bei geschlossenem Gerät + fremder Beitritt → altes Gerät in der Teamwahl, neues bleibt. **Risiko-Quiz** dasselbe mit Zeitstempel-Id und erstem Reset (`resetCount` fehlte → 1); `admin.html`: Liste, Öffnen, Löschen im DOM hinter der Passwort-Sperre per Skript geprüft. Spielwähler aller acht Spiele zeigen ihre Liste, Konsole ohne Fehler. Viele Schritte liefen über die Seitenfunktionen per Skript, nicht als echte Klicks. **Nicht geprüft:** `file://` mit mehreren Fenstern (N18 nur per Test), Teamwahl und Runden in Labyrinth, Leiterspiel, Schiffeversenken und Hochstapler. Eigene Testspiele gelöscht | bestanden | Opus-Agent |
| 2026-12-17 | AP-7.3 | Rot vorab (19 + 1 Fehlschläge), danach `node tests/run-tests.js` 222/222 (+23). `node --check` aller geänderten JS, Inline-Skripte der 5 Seiten parsen. **Browser** (Testserver, Spiel `F4QW`, Lehrkraft `localhost`, Schüler `127.0.0.1` und `s2.localhost`, Timer aus, Klau-Modus an), Lehrkraft speichert dabei alle 60 ms: MC-Antwort bleibt erhalten, 500 → 700 Punkte, 1 Verlaufseintrag, 1 Teamwechsel; „Ich weiß es!“ und „Weiß nicht“ bleiben erhalten, Klau-Phase mit dem gemeldeten Team, +100 (nach 17–24 s SSE-Puffer). Feldwahl per `selectCell` ok. **T3** Kick + zwei Autosaves → Platz bleibt frei, Gerät nach ~17 s in der Teamwahl; **T5** F5 → wieder in Team 1; **T4** Reset bei offenem Modal mit laufendem 5-s-Timer und zwei Autosaves davor → Modal zu, nach 7 s `setup`, `resetCount` 1, 0 Punkte, `takenTeams` leer, Gerät auf der Code-Eingabe; Teams 1–3 vorausgewählt, auch nach „Nochmal spielen“. Spielliste: Setup, Läuft (Registry), Beendet (Karte). N6: erster Klick klappt auf (Spielfeld und beide geprüften Ebenen im Risiko-Admin). N4: präparierter Stand → kein `<img>` in der Teamleiste beider Seiten. Konsole: nur die erwarteten 409 der Konflikte. **Nur per Skript:** Reset (`resetGame()`, Menü fragt ein Passwort), Öffnen der offenen Frage, `showEndScreen()`, Risiko-Admin hinter der Passwortsperre (nicht entsperrt, DOM per Skript bedient). **Nicht geprüft:** echtes `file://` (nur Node), ungepuffertes SSE, Spielende durch die letzte Frage, Multi-MC, Tafel, Hänger und Dauerkonflikt nur in Node. Testspiel gelöscht, Datenbanken unverändert | bestanden | Opus-Agent |
| 2026-12-17 | AP-7.4 | Rot vorab (13 Fehlschläge), danach `node tests/run-tests.js` 265/265 (+43). `php -l api.php` ok, `node --check` ok. **Serverskript N1:** 78 Prüfungen, vorher 7 Abweichungen, nachher 0. **Browser** (Testserver, Lehrkraft `localhost`, Schüler `127.0.0.1`, `s2`–`s5.localhost`): **Hochstapler** mit 5 Geräten und 2 Hochstaplern: Kick in `hinting`, `voting`, `voteClosed`, `lastChance`, Runde läuft jeweils bis zur Auflösung, kein „(entfernt)“ im Ergebnis; beide nacheinander gekickt → Runde endet. **Insider** eine Runde mit 4 Geräten, Wort und Insider bleiben erhalten, Schülergeräte sehen sie gefiltert. **Schiffeversenken, Leiterspiel, QuizPfad:** T1 Warten im Setup, Teamwahl nach Start; T3 Kick → Teamwahl, Schlüssel gelöscht; T4 Reset/Neustart → Code-Eingabe, Platz frei; T5 F5 → wieder im Team. N8: Beitritt unmittelbar vor dem Neustart-Save eingeschoben → `takenTeams` leer. N10: neues Spiel nach „Beenden“ mit eigenem `createdAt`, ohne `resetCount`. N15: „Verlassen“ (Leiterspiel) und „Zurück“ am Gewinner-Screen (QuizPfad) → Platz nach höchstens 3 s frei; „Zurück“ nach Kick (QuizPfad) sendet nichts. Konsole: ein HTTP 500 (N29), sonst leer. **Meist per Skript über die Seitenfunktionen**, nicht als echte Klicks. **Nicht geprüft:** Kick in `roleReveal` nur in Node, ungepuffertes SSE, `file://`, Tafelansichten. Testspiele gelöscht, Datenbank unverändert | bestanden | Opus-Agent |
| 2026-12-17 | AP-7.5 | Rot vorab (26 Fehlschläge in `tests/zahlen-sanitize.test.js`), danach `node tests/run-tests.js` 308/308 (+43). `node --check` aller geänderten Dateien ok. Browser (Testserver, je ein eigenes Spiel, danach gelöscht): Labyrinth (Lehrkraft, 2 Schüler, Tafel; Beitritt, Zug, Symbol, Tür, Reset, F5), Schiffeversenken, Leiterspiel, QuizPfad (Tafel), Just One, Insider, Hochstapler (je Lehrkraft, 3 bis 4 Schüler, Tafel; volle Runde); feindliche POSTs mit `<b>x</b>` erscheinen geklemmt bzw. escaped; Konsolen ohne Fehler (nur ein alter 403 aus meinem ersten DELETE-Versuch). Registry des Testservers danach unverändert. |
| 2026-12-17 | AP-7.7 | Rot vorab (536a5d8: 50 Fehlschläge in den 84 neuen Tests), danach `node tests/run-tests.js` 392/392 (+84). `node --check` aller geänderten JS, Inline-Skripte der 25 geänderten Seiten parsen. **Browser** (Testserver, Lehrkraft `localhost`, Schüler `127.0.0.1`, `s2`–`s4.localhost`): **Leiterspiel** zwei Spiele hintereinander ohne Neuladen, Startreihe beide Male mit echten Klicks ausgewürfelt, Start per Klick, danach Team am Zug (N27); Beenden bei offener Frage: Modal zu, 1 POST (Reset), Server `setup` (N28); F5 bei offener Frage: Fenster sofort, Restzeit 25 s statt 30 s; echte Antwort; F5 danach: kein Fenster mehr. **QuizPfad** T1 Warten, Teamwahl per Klick bei offener Frage → Fenster sofort; F5 bei offener Frage (offen und MC) → sofort; F5 nach echter Antwort → Ergebnis „✗ Falsch!“, Knöpfe gesperrt; T4 Neustart → Code-Eingabe, Schlüssel gelöscht. **Labyrinth** F5 mitten in der eigenen MC-Frage → dieselbe Frage, Restzeit 47 s statt 60 s; echte Antwort, F5, Ergebnis mit „Weiter“, echter Klick → Tür passiert, nächstes Team; T5 F5 → wieder im Team. **Schiffeversenken** F5 → Frage sofort, Restzeit 44 s statt 60 s, echte Antwort wertet einmal. **Risiko-Quiz** Klau-Phase: „Weiß nicht“ per Klick bleibt 35 s lang (über den SSE-Puffer) „⏳ Warte auf Spielleiter…“; „Ich weiß es!“ per Klick → „✋ Gemeldet!“, Kandidat am Server. **N26** in allen fünf Team-Spielen: Gerät in der Teamwahl, Lehrkraft setzt zurück/startet neu, Gerät wählt sofort → nichts belegt, Meldung, nach 3 s Code-Eingabe. **N29** Leiterspiel, QuizPfad, Risiko: Kick mit simuliertem 500 → Meldung, Team bleibt belegt; ein echtes HTTP 500 beim Beitritt (Leiterspiel) → Teamliste blieb, zweiter Versuch klappt. **N25** Hochstapler mit 4 Geräten: Lehrkraft entfernt Dora in `voting`, Doras Gerät stimmt per Klick ab → keine Stimme, Kick-Bildschirm, danach Namenseingabe; die drei übrigen Stimmen schließen die Abstimmung. Konsole: nur die HTTP 500 (N29). **Nur Node:** N24 Fragenwechsel/neu geöffnete Frage beim Drücken, N25 Insider/Just One und Kick per 409/SSE während des Speicherns, N26 `file://`/Cache-Fall, N28 ausstehender Sieg/Leiter/Bonus, N30 Labyrinth offene Frage/„Zug beenden“. **Nicht geprüft:** ob Doras Gerät den Kick vor dem Klick schon per SSE hatte (Ergebnis in beiden Fällen gleich), Tafelansichten. Testspiele gelöscht, Datenbank unverändert | bestanden | Opus-Agent |
| 2026-12-17 | AP-7.6 | `create-zip.ps1` nur in einem lokalen Klon ohne Remote ausgeführt, altes und neues Skript: Dateiliste `backups/Spiele.zip` identisch (Delta 28, `-Full` 118 Dateien). Baseline vor Änderung an `js/game-session.js` → alle 13 Einzel-ZIPs plus `root`. Entpackte ZIPs Hochstapler, QuizPfad, Insider, Just One: per Skript keine fehlenden lokalen Skripte/Stile; im Browser Hochstapler `index.html`/`view.html` und QuizPfad `index.html` ohne 404 auf Skripte/Stile (nur erwartetes `data/questions.json`). Nicht geprüft: Spielabläufe aus den ZIPs, Hook-Lauf im Hauptordner | bestanden | Sonnet-Agent |
| 2026-12-17 | AP-7.rev | Review nur lesend; 392/392; `php -l`; `isImpostorKick` isoliert in PHP CLI; M1 in Node und Browser reproduziert; Browser: Hochstapler Kick in `lastChance` (5 Personen, 2 Hochstapler), Leiterspiel zwei Spiele nacheinander und Verlassen, Risiko-Quiz N6, N7, Klau-Phase, Reset bei offenem Modal. Nicht geprüft: `file://`, ungepuffertes SSE, Insider/Just One/QuizPfad/Labyrinth/Schiffeversenken im Browser | bestanden (0 kritisch, M1 → fix1) | Opus-Agent |
| 2026-12-17 | AP-7.fix1 | Rot vorab (bae8aff: 4 neue Tests rot, 392 grün), danach `node tests/run-tests.js` 396/396; `node --check` `game.js`, `shared.js`, Testdatei; Inline-Skripte der fünf `?v=`-Seiten geparst. **Browser** (Testserver, Lehrkraft-Tabs `localhost`, Schüler `127.0.0.1` und `s2.localhost`, neues Testspiel per Klick angelegt): **M1** Tab 2 öffnet dasselbe Spiel und setzt per Skript zurück (`resetGame()`, `confirm` überschrieben, weil das Menü ein Passwort verlangt); Tab 1 steht in der Klau-Phase und klickt „Weiter →“ → ein Hinweis oben, Modal zu, kein Abo/Klau-Zustand, Spalten-Screen, Server unverändert (`_rev` 13); danach in Tab 1 per Klick Spalte, Teams, Start → `_rev` 14/16, `running`, `resetCount` 1; `saveFromMenu()` per Skript (`alert` mitgeschnitten) → „Spielstand gespeichert.“, `_rev` 17. **G1** nach erneutem Beitritt: „Ich weiß es!“ (Team 2) und direkt danach „Weiß nicht“ (Team 1) per Klick; Mitschnitt von `handleTeamAction` (Wrapper, Inspektion): Stand `pass=true, sc=1` kam vor der Klau-Phase in einem Stück an → Klau-Phase mit „🥇 🙋 Team 2“ sofort, ein Listeneintrag, Server-Kandidat einmal. Erster Versuch davor: Gerät 1 gewann die Schreibreihenfolge, der Kandidat kam erst mit dem nächsten Stand (kein G1-Fall). Konsole: nur 409 (CAS-Konflikt) auf einem Schülergerät. **Nur Node:** dauerhaft höherer `resetCount` mit laufendem Serverspiel, Altsave während der Übernahme, Menü-Fehlschlag, `file://`. **Nicht geprüft:** Menü per Klick (Passwortsperre), Laden scheitert während der Übernahme, ungepuffertes SSE. Testspiel gelöscht, fremde Spiele `3W4S`/`H5RX` unverändert, Datenbank unverändert | bestanden | Opus-Agent |
| 2026-12-17 | AP-7.doc | Nur Markdown und Kommentarblock. `node --check` der Vorlage ok. Grep: `game-session.js?v=6`/`?v=7` nur noch in Plan-Historie, `index-selector` nur in Plan-Historie, `_rqSelectorStorage` nur als „entfallen“ in `docs/` und Plan-Historie. Relativlinks und Anker aller geänderten Markdown-Dateien per Wegwerf-Skript (Temp-Ordner danach gelöscht): 0 echte Fehler (nur Beispielsyntax mit `…` in bestehenden Texten). `node tests/run-tests.js` 396/396. Diff: nur `*.md` und Kommentar in `game-session-setup.js`. | bestanden | Sonnet-Agent |

## 10. Dokumentation

- **Projektdokumentation:** `docs/` (Einstieg `docs/README.md`; relevant
  `docs/architektur.md` §5–7, `docs/api-referenz.md`, `docs/entwicklung.md`,
  `docs/spiele/*.md`) und die verbindliche Kurzreferenz `CLAUDE.md`. Eine
  separate `DOKUMENTATION.md` wird nicht angelegt (Projektkonvention).
- **Datei-Map:** `C:\Users\mtnhu\.claude\projects\C--Users-mtnhu-OneDrive---Bildungsdirektion--Unterricht-Programme-Spiele\memory\reference_file_map.md`
  (Claude-Memory des Betreibers, außerhalb des Repos; Screens, IDs,
  Funktionszeilen je Spiel). Wird von jedem AP gepflegt, das Dateien anlegt
  oder wesentlich ändert.

## 11. Sammelliste Altbestandsfehler (Phase 7)

Fehler, die schon vor diesem Umbau bestanden und beim Arbeiten auffielen. Jeder
Agent ergänzt hier neue Funde (nächste freie Nummer, Fundstelle, Quelle);
behoben wird erst in Phase 7. Einträge nie löschen, nur den Status ändern:
offen · Entscheidung · behoben (Commit) · akzeptiert · widerlegt.

**Endstand (AP-7.doc, 2026-12-17):** Es gibt keinen Eintrag mehr mit Status
offen oder Entscheidung. Behoben: N1–N8, N10, N11, N14–N16, N18–N30 und der
Hauptteil von N17. Akzeptiert: N9, N12, N13, N31, N32 sowie der Rest von N17
(und N15). Widerlegt: keiner.

| Nr | Fehler | Wo | Quelle | Status |
|---|---|---|---|---|
| N1 | Wird einer von 2 Hochstaplern gekickt, stellt der Server `impostorIds` wieder her; das Ergebnis zeigt „(entfernt) & …“. **Entscheidung Betreiber (2026-12-16): Runde weiterspielen** → Lösung (a) `api.php`: Geheimfeld-Schutz nur für gefilterte Viewer (POST mit `playerId`), Lehrkraft-Saves dürfen `impostorIds` ändern | `api.php` `protectSecretRoundFields`, `hochstapler/js/game.js` `onKick` | AP-4.rev G1 | **behoben in AP-7.4** (e605660, 060c0dc). Zuvor: bestätigt (reproduziert) → AP-7.4. **Befund AP-7.1:** Server liefert nach dem Kick wieder beide Ids. Schreibzugriffe der Schülerseiten (Insider/Hochstapler): nur `roster.join` und `submitVote`, beide per `mutate` mit `playerId`; nach dem Kick schreibt die Seite nichts Neues. **Ausnahme:** Läuft ein `mutate`, während `forget()` die Viewer-Id löscht, geht der POST ohne `playerId` und mit gefilterten Feldern raus (reproduziert, siehe N21). „Schutz nur bei `playerId`“ wäre deshalb allein unsicher; enge Serverregel in AP-7.4. Insider braucht keine Serveränderung (Kick von Master/Insider beendet dort die Runde). Nebenfund: Wird der bereits gewählte Hochstapler (`votedId`) in `voteClosed`/`lastChance` gekickt, wertet die Auflösung falsch |
| N2 | `playerId` ungeescapt in `onclick`: ein präpariertes Gerät kann Code in die Lehrkraft-Seite einschleusen | Lehrkraft-Chips, Abstimmungsbuttons in Just One, Insider, Hochstapler | AP-4.rev G3 | **behoben in AP-7.2.** Zuvor: bestätigt (nur aus dem Code) → AP-7.2. **Befund AP-7.1:** Stellen: `just-one/js/game.js` 220, 411; `insider/js/game.js` 238; `hochstapler/js/game.js` 250; Abstimmungsbuttons `insider/js/play.js` 270, `hochstapler/js/play.js` 252. Kategorie-Ids in `onclick` stammen aus token-geschützten Datenbanken und gehören nicht dazu. Abhilfe: Ids im `sanitize`-Hook klemmen |
| N3 | Spielcodes aus der Registry ungefiltert in `onclick` (`esc` maskiert kein `'`); nur Risiko-Quiz filtert per Adapter | `js/game-session.js` `gsCreateSelector` | AP-5.2 | **behoben in AP-7.2.** Zuvor: bestätigt (Code; Server geprüft) → AP-7.2. **Befund AP-7.1:** `show()` setzt den Code roh in `onclick`. Der Server nimmt ungültige Codes nicht an (400) und das Schreiben der Registry nur mit Token (403); ungefiltert bleibt der localStorage-Fallback. Schweregrad daher gering, Filter im Kern trotzdem sinnvoll (Adapter in Risiko entfällt) |
| N4 | `team.position` ungeklemmt in `innerHTML` | Leiterspiel `js/leiterspiel.js`, `view.html` | AP-3.rev G6 | **Risiko-Teil behoben in AP-7.3, Rest behoben in AP-7.5** (Hooks aller sieben Spiele klemmen; Test `tests/zahlen-sanitize.test.js`). Zuvor: bestätigt, umfangreicher (nur aus dem Code) → AP-7.3 (Risiko), AP-7.5 (übrige). **Befund AP-7.1:** Nicht nur Leiterspiel: Zahlenfelder aus dem Spielstand landen in allen acht Spielen ungeklemmt im HTML, dazu ein roher Teamname in `Labyrint-Quiz/board.html` 412. Fundstellen in AP-7.3 und AP-7.5. Farben und Emojis sind bereits geklemmt |
| N5 | Spielliste zeigt bei Risiko immer „⚙ Setup“: Registry liest `phase`, Risiko schreibt `status` | `risiko-quiz`, `api.php`/Kern-Registry | AP-5.1 | **behoben in AP-7.3.** Zuvor: bestätigt (reproduziert) → AP-7.3. **Befund AP-7.1:** Registry meldet `setup` bei `status: running`. Lösung ohne Server: `_rqCore.serialize` schreibt zusätzlich `phase = status`. „Pausiert“ wird nirgends gesetzt, das Label ist tot |
| N6 | Erster Klick auf eine eingeklappte Kategorie in „Spielfeld konfigurieren“ bewirkt nichts (`!undefined` in `slotSourceCollapsed`) | Risiko-Quiz | AP-5.1 | **behoben in AP-7.3.** Zuvor: bestätigt (Logik nachgestellt, nicht im Browser) → AP-7.3. **Befund AP-7.1:** `game.js` 313/323. Dasselbe Muster in `risiko-quiz/js/admin.js` 330/377/429 (dort setzt `isCollapsed` den Standardwert nicht). Wurzel-`admin.html` ist nicht betroffen: `isCollapsed` (708) trägt `true` ein |
| N7 | „Ich weiß es!“ kann verloren gehen, wenn die Lehrkraft gleichzeitig per Plain-Save speichert (einmal beobachtet, Ursache noch nicht belegt) | `risiko-quiz/js/game.js` `autosave` | AP-5.1 | **behoben in AP-7.3.** Zuvor: bestätigt, Ursache belegt (reproduziert) → AP-7.3. **Befund AP-7.1:** Der Plain-Save der Lehrkraft schreibt ihre ältere `liveQuestion` über den Serverstand: `stealCandidates` wird leer, `teamPassedQuestion` wieder `false`. Das Schülergerät hält sich für gemeldet und kann nicht wiederholen. Zweite Quelle: `selectMcOption` in `view.html` (~987–1015) nutzt ebenfalls Laden + Plain-Save |
| N8 | Reset leert `takenTeams` per `mutate`, danach folgt ein Plain-Save; ein Beitritt dazwischen bleibt stehen | `schiffeversenken/index.html` ~Z. 510 | AP-2.rev G2 | **behoben in AP-7.4** (2459c71). Zuvor: bestätigt (reproduziert) → AP-7.4. **Befund AP-7.1:** `index.html` 504–517: Beitritt zwischen `mutate` und Plain-Save bleibt als belegt stehen; mit `save(…,{withTakenTeams:true})` nicht |
| N9 | Teamliste und Kick erst ab `playing`, nicht schon in der Startreihe | `Leiterspiel-quiz/js/leiterspiel.js` | AP-3.rev G4 | akzeptiert (Empfehlung, Betreiber kann widersprechen). **Befund AP-7.1:** Trifft zu (nur aus dem Code). Die Startreihe dauert nur Sekunden, Beitritte dort werden mit dem Wechsel auf `playing` nachgeladen (`refreshTakenTeams`), danach ist Kick möglich. Nutzen einer zweiten Teamliste steht in keinem Verhältnis |
| N10 | Neues Spiel nach `confirmQuit` erbt `resetCount`/`createdAt` | `Leiterspiel-quiz/js/leiterspiel.js` | AP-3.rev G5 | **behoben in AP-7.4** (198ea21). Zuvor: bestätigt, geringe Wirkung (nur aus dem Code) → AP-7.4. **Befund AP-7.1:** `leiterspiel.js` 693 übernimmt `gameState.meta.createdAt`; `createNewGame` (2056 ff.) setzt `gameState` nicht neu, `confirmQuit` (2218 ff.) lässt `resetCount` und `meta` stehen. Folge: falsches Erstelldatum in der Liste; der geerbte `resetCount` ist höher als im neuen Spiel gespeichert und meldet dort wartende Geräte nicht ab, weil der Guard nur Geräte abmeldet, die das Spiel laufend gesehen haben |
| N11 | Re-Join speichert den gefilterten Stand; über die Oberfläche nicht erreichbar | `gsCreateRoster.join` | AP-4.rev G4 | **behoben in AP-7.2.** Zuvor: bestätigt (reproduziert über den Kern, nicht über die Oberfläche) → AP-7.2. **Befund AP-7.1:** Bei Just One geht so `secretWord` verloren, weil dort kein Geheimfeld-Schutz greift. Da der Kern ohnehin geändert wird: beim Re-Join nichts speichern |
| N12 | Löschen und Neuanlegen unter demselben Code: `_rev` beginnt bei 1, ein Kick wird auf alten Geräten verspätet erkannt | Rev-Grenze im Kern | Übergabe Phase 4, F | akzeptiert (Empfehlung). **Befund AP-7.1:** Reproduziert: eigener Platz fehlt, `check` meldet wegen der kleineren `_rev` noch `started`. Voraussetzung ist derselbe zufällige 4-stellige Code bei noch offenem altem Gerät; erledigt sich, sobald die neue `_rev` aufholt, oder durch Neuladen |
| N13 | Ohne `playerId` liefert der Server den vollen Stand samt Geheimwort (keine Authentifizierung) | `api.php` | AP-4.rev | akzeptiert |
| N14 | Nach „Spiel zurücksetzen“ sind im Teams-Screen alle Teams abgewählt (`activeTeamIds = []`); Starten ohne erneutes Ankreuzen meldet „Mindestens 2 Teams wählen.“ | `risiko-quiz/js/game.js` `resetGame` | AP-5.3 | **behoben in AP-7.3.** Zuvor: bestätigt (nur aus dem Code) → AP-7.3. **Befund AP-7.1:** `resetGame` (~1802) und `replayGame` (~1741) setzen `activeTeamIds = []`; Zeile 487 behandelt `[]` als gültige Auswahl |
| N15 | Teamwechsel und „Spiel verlassen“ auf dem Schülergerät geben den Platz serverseitig nicht frei: `seat.forget()` ohne `release`, das Team bleibt als Geist belegt, bis die Lehrkraft kickt. Risiko-Quiz löst das in AP-5.4 selbst (`release` in `switchTeam`/`leaveGame`) | QuizPfad `view.html`, Leiterspiel `view.html` (`leaveGame`), Labyrinth `play.html`, Schiffeversenken `view.html` | AP-5.4 | **behoben in AP-7.4** (0272b28). Zuvor: bestätigt, korrigiert (nur aus dem Code) → AP-7.4. **Befund AP-7.1:** Betroffen sind nur QuizPfad `view.html` `backToJoin` (683) und Leiterspiel `view.html` `leaveGame` (659). Labyrinth und Schiffeversenken rufen `forget` nur nach Kick, Reset oder im Warten auf; dort ist nichts zu tun. `backToJoin` hängt nur am Gewinner-Screen und an der Kick-Meldung |
| N16 | Nach „Spiel zurücksetzen“ bleibt ein auf der Lehrkraftseite offenes Fragenmodal stehen (`currentQuestionId` wird nicht geleert); „Weiter“ schließt es, danach läuft alles normal. Nur einmal beobachtet | `risiko-quiz/js/game.js` `resetGame`/`replayGame` | AP-5.4 | **behoben in AP-7.3.** Zuvor: bestätigt (nur aus dem Code) → AP-7.3. **Befund AP-7.1:** Weder `resetGame` noch `replayGame` schließen das Modal oder stoppen Timer und Abfragen; ein weiterlaufender Timer kann nach dem Reset noch werten |
| N17 | War ein Gerät bei Kick oder Reset geschlossen, behält es seine gespeicherte Teamwahl und übernimmt später ein Team, das inzwischen ein anderes Gerät hat (`takenTeams` kennt nur Team-Ids). Idee: `resetCount` zur gespeicherten Wahl ablegen und beim Reconnect vergleichen | `js/game-session.js` `reconnect`, alle Team-Spiele | AP-5.rev M2 | **behoben in AP-7.2.** Rest (Einzel-Kick bei geschlossenem Gerät) akzeptiert. Zuvor: bestätigt (reproduziert) → AP-7.2, Rest akzeptiert (Empfehlung). **Befund AP-7.1:** Altes Gerät übernimmt nach Reset und fremdem Beitritt das Team. `resetCount` in der gespeicherten Wahl behebt den Reset-Fall. **Rest:** Einzel-Kick bei geschlossenem Gerät, wenn danach ein anderes Gerät dasselbe Team nimmt; das ginge nur mit einem Platz-Token im Spielstand (neues Feld). Empfehlung: Rest akzeptieren, die Lehrkraft kann erneut trennen |
| N18 | `file://` mit mehreren Fenstern: Lehrkraft-Save schreibt bis zu 1,5 s altes `takenTeams`, ein Beitritt kurz davor kann verloren gehen | `js/game-session.js` `save` (offline) | AP-5.rev G3 | **behoben in AP-7.2.** Zuvor: bestätigt (reproduziert) → AP-7.2. **Befund AP-7.1:** Kleine Lösung im selben Kern-AP: Offline-`save` ohne `withTakenTeams` übernimmt `takenTeams` aus dem gespeicherten Stand, wie der Server |
| N19 | Einzelspiel-ZIPs (`dist/<Spiel>.zip`) sind allein nicht lauffähig: Der gemeinsame Ordner `js/` (und `css/`, `lib/`) fehlt darin; Just One, Insider und Hochstapler fehlen in `$gameMap`. `backups/Spiele.zip` ist nicht betroffen | `create-zip.ps1` | AP-6.rev G3 | **behoben in AP-7.6** (E7 = ja). Zuvor: bestätigt (nur aus dem Code) → AP-7.6, Entscheidung. **Befund AP-7.1:** `FilesForGame` packt nur den Spielordner. Zusätzlich fehlen Querbezüge: Insider braucht `just-one/js/wordlist-shared.js`, Hochstapler dazu `insider/js/vote-shared.js` |
| N20 | Kopiervorlage `index-selector.html` hat noch das alte Markup ohne `gs-screen` und widerspricht dem verbindlichen Spielwähler-Look | `_templates/spielverwaltung/index-selector.html` | AP-6.doc | **behoben in AP-7.6.** Zuvor: bestätigt → AP-7.6. **Befund AP-7.1:** Ersatz `gs-selector.html` existiert. `game-session-setup.js` 81 verweist fälschlich auf die alte Datei. Lösung: Datei löschen, Verweise anpassen |
| N21 | `mutate` liest die Viewer-Id bei jeder Anfrage neu. Wird sie während eines laufenden Schreibvorgangs gelöscht (Kick, `forget`), geht ein gefilterter Stand ohne `playerId` an den Server | `js/game-session.js` `mutate` (194 ff., `vp()`) | AP-7.1 | **behoben in AP-7.2.** Zuvor: bestätigt (reproduziert) → AP-7.2. Abhilfe: Viewer-Id zu Beginn von `mutate` festhalten und für Laden und alle POSTs desselben Aufrufs verwenden |
| N22 | Die Registry führt Risiko-Spiele immer als „⚙ Setup“, auch laufende: `updateRegistryEntry` liest nur `phase`, Risiko-Quiz speichert `status` | `api.php` 265, Spielliste in `risiko-quiz/admin.html` | AP-7.2 (im Browser gesehen, schon vorher so) | **behoben in AP-7.3** (mit N5). Doppelt zu N5 → AP-7.3: `_rqCore.serialize` schreibt `phase`, `api.php` bleibt unverändert |
| N23 | Leere Objekte in `session` kommen vom Server als `[]` zurück (PHP). Lädt die Lehrkraft ein gestartetes Spiel neu, bevor eine Frage gespielt ist, hängen gespielte Fragen und Felder danach als Eigenschaften an einem Array und gehen beim Speichern verloren: Schülergeräte und ein späteres Fortsetzen zeigen sie als ungespielt | `api.php` (assoc-Dekodierung), `risiko-quiz/js/shared.js` `_sanitizeState` | AP-7.3 (Test rot; `[]` auf dem Testserver gesehen) | **behoben in AP-7.3** für Risiko (`_sanitizeState` macht wieder Objekte daraus); **in AP-7.5** für Labyrinth (`config`) und Schiffeversenken (`grid`, `questionPlayCounts`, `questionCycleState.subByTop`) behoben; übrige Spiele geprüft, nichts geht verloren |
| N24 | „Ich weiß es!“ und „Weiß nicht“ prüfen nicht, ob noch dieselbe Frage offen ist. Drückt ein Gerät mit veralteter Anzeige genau beim Fragenwechsel, gilt die Meldung für die neue Frage | `risiko-quiz/view.html` `pressIchWeissEs`, `pressWeissNicht` | AP-7.3 (nur aus dem Code) | behoben (AP-7.7, Commit b82de06) |
| N25 | Ein gekicktes Gerät, das den Kick noch nicht gesehen hat (bis ~1 s, bei gepuffertem SSE ~30 s), kann noch abstimmen. Die Stimme zählt beim Auszählen mit | `hochstapler/js/play.js` `submitVote`, vermutlich ebenso `insider/js/play.js` | AP-7.4 (Hochstapler im Browser reproduziert, Insider nur aus dem Code) | behoben (AP-7.7, Commit 6a4d91a) |
| N26 | Ein Gerät, das den Reset oder Neustart noch nicht gesehen hat, kann direkt danach noch ein Team belegen; der Guard meldet es ab, der Platz bleibt belegt | `js/game-session.js` `seat.claim`, alle Team-Spiele | AP-7.4 (nur aus dem Code) | behoben (AP-7.7, Commit e9acc22, 501f554) |
| N27 | Zweites Leiterspiel ohne Neuladen der Seite: Der Würfelknopf der Startreihe behält die Funktion „Spiel starten“. Der erste Klick startet ohne Würfeln mit leerem `turnOrder`, niemand ist am Zug | `Leiterspiel-quiz/js/leiterspiel.js` `initDiceOrder` (`btn-dice-order.onclick`) | AP-7.4 (im Browser reproduziert) | behoben (AP-7.7, Commit 04bce28) |
| N28 | Fragen-Timer und Modal laufen nach „Beenden“ weiter (wie N16 im Risiko-Quiz) | `Leiterspiel-quiz/js/leiterspiel.js` `confirmQuit` | AP-7.4 (nur aus dem Code) | behoben (AP-7.7, Commit dfd9ca1) |
| N29 | Ein Speichern kann mit HTTP 500 scheitern, vermutlich weil `rename()` unter Windows fehlschlägt, solange eine SSE-Verbindung die Datei liest. Der Kick in Leiterspiel und QuizPfad zeigt das Team dann trotzdem als frei, obwohl der Server es weiter belegt führt | `api.php` 45 (`atomicWrite`), `kickTeam` in `leiterspiel.js` und `quizpfad.js` | AP-7.4 (einmal im Browser gesehen, am Testserver zweimal im Log; 15 Wiederholungen ohne Fehler; Ursache nicht belegt) | behoben (AP-7.7, Commit baaf259 (Client; `api.php` unverändert)) |
| N30 | Lädt ein Schülergerät die Seite neu, während seine Frage offen ist, erscheint das Fragenfenster erst beim nächsten Stand | `quizpfad/view.html` | AP-7.5 (im Browser gesehen, schon vorher so) | behoben (AP-7.7, Commit e9acc22, 501f554) |
| N31 | Deploy-Übergang: Eine gecachte `?v=6`-Seite belegt nach einem Reset ein Team neu und lässt ein altes `_rc` stehen; die neue Seite verwirft die Wahl beim Reconnect, die Lehrkraft muss das Gerät trennen | Kern `reconnect`, `_rc` | AP-7.rev G2 | akzeptiert (nur beim Übergang auf `?v=8`, danach nicht mehr) |
| N32 | Risiko-Quiz Speichern, Reste nach AP-7.fix1: (a) Ein zweiter Lehrkraft-Tab, der ein laufendes Spiel öffnet, verwirft die offene Frage (wie F5). (b) Zwei Lehrkraft-Tabs mit **gleichem** `resetCount` überschreiben sich gegenseitig. (c) Der Rückfall-Plain-Save kann eine gleichzeitige Meldung überschreiben (nur nach Fehler oder sechs Konflikten) | `risiko-quiz/js/shared.js` `saveTeacherState`, `game.js` `loadGame` | AP-7.fix1 (Beobachtungen), AP-7.3 (Rest N7) | akzeptiert |
