// ── Spielverwaltung auf dem Kern (js/game-session.js) — Beispielkonfiguration ──
//
// Ersetzt die früheren Storage-/Manager-Kopiervorlagen. Es gibt KEINE
// Storage-Kopien mehr: jedes Multi-Device-Spiel bindet den Kern ein und
// konfiguriert ihn. Maßgeblich ist der Kopfkommentar von js/game-session.js
// (alle Optionen, Rückgabewerte, Rev-Grenze); diese Datei zeigt nur die
// Verdrahtung. Muster: quizpfad/js/quizpfad.js + quizpfad/view.html (Team-Spiel),
// just-one/js/shared.js + game.js + play.js (Roster-Spiel).
//
// ERSETZEN: Xx/xx → Spielname (z. B. Qp/qp), 'xx-' → API-Prefix, 'xx_gs_' →
// localStorage-Präfix, 'Spielname' → Titel. Einbindung VOR dem Spielskript:
//   <script src="../js/game-session.js?v=…"></script>
//
// Aufbau der Datei:
//   1. Kern + dünner Wrapper            (immer)
//   2. Spielwähler                      (Lehrkraft, index.html; immer)
//   3. Lobby-Hilfen copyCode/showLobbyScreen (mit lobby-screen.html)
//   4A. Team-Spiel: Lehrkraft + Schülergerät  (feste Teams, takenTeams)  — ODER
//   4B. Roster-Spiel: Lehrkraft + Schülergerät (offene Spielerliste)
//   Nicht benötigten Abschnitt 4A/4B löschen; Abschnitt 4 steht je auf der
//   Lehrkraft-Seite (index.html/game.js) bzw. Schülerseite (view.html/play.js).
//
// BEKANNTE FALLEN (alle aus echten Fehlern der Umstellung):
//   • `storage` für Selector/Seat/Roster ist IMMER das Kern-Objekt (_xxCore),
//     nie der Wrapper (dessen mutate(code, fn, tries) passt nicht zu mutate(fn, opts)).
//   • seat.join(code) / roster.playerId+join ZUERST (beim Code-Eintritt), erst dann
//     check/claim/reconnect.
//   • seat.check(state) bzw. guard.check ZUERST in jedem State-Update, vor Rendering.
//   • resetCount bei JEDEM Plain-Save der Lehrkraft mitschicken (api.php mergt nur
//     takenTeams; ohne resetCount erkennt der Guard den Reset nicht).
//   • Start und Reset: takenTeams = [] setzen UND save(gs, { withTakenTeams: true });
//     Reset zusätzlich sgMarkReset(state). Sonst bleiben alte Plätze belegt.
//   • Teamwahl nach Spielende vergessen (seat.forget), sonst Auto-Reconnect in Altspiel.
//   • Freiwilliges Verlassen/Teamwechsel: seat.forget(code) UND seat.release(code, id),
//     sonst bleibt der Platz für alle anderen gesperrt.
//   • Roster-Spiele: Schülergerät lädt/abonniert NIE ohne Viewer-Id: Erst-Load mit gespeicherter
//     playerId bzw. '*'; Abo erst nach erfolgreichem reconnect/join (dann eigene Id). reconnect
//     mit Ergebnis null setzt die Viewer-Id auf null → sofort wieder setViewerId('*').
//   • Roster-Spiele nach Kick: erst sub.unsubscribe(), dann roster.forget (löscht die Viewer-Id),
//     dann setViewerId('*'); erneuter Beitritt (xxSubmitName) abonniert wieder.
//   • Neue Runde braucht eine NEUE currentRound.num (Geheimfeld-Schutz in api.php).
//   • Eigener localStorage-Präfix (lsKey/lsScanPrefix) pro Spiel, nie wiederverwenden.
//   • api.php: neuen Prefix in $gameDirs eintragen (Verzeichnis + Titel), bei
//     geheimen Feldern zusätzlich $gameFilters/$gameProtectedFields.
//   • seat.claim liefert false auch bei ungesehenem Reset oder nicht gestartetem Spiel (nur mit
//     guard): dann den frisch geladenen Stand durch den normalen Update-Handler geben
//     (guard.check/seat.check meldet das Gerät ab), nicht nur die Teamliste neu zeichnen.
//   • sanitize klemmt Werte fremder Geräte (gsSafeId, gsSafeNum, gsDropBadIds): null und fehlende
//     Felder NICHT anlegen (gefilterte Stände enthalten sie regulär nicht). PHP macht aus einem
//     leeren {} ein [] — leere Objekt-Felder im Hook wieder zum Objekt machen.
//   • Cache-Bust: bei jeder Änderung an game-session.js `?v=` auf ALLEN
//     einbindenden Seiten erhöhen (aktuell ?v=8).

// ══ 1. Kern + dünner Wrapper ═══════════════════════════════════════════════
// Spielspezifische Hooks: serialize (Set → Array), deserialize (Array → Set),
// sanitize (Eingaben fremder Geräte klemmen). Rückgabewert zählt.
function _xxSer(gs)  { return { ...gs, usedQuestionIds: [...(gs.usedQuestionIds instanceof Set ? gs.usedQuestionIds : (gs.usedQuestionIds || []))] }; }
function _xxDeser(d) { return { ...d, usedQuestionIds: new Set(d.usedQuestionIds || []) }; }

const _xxCore = gsCreateStorage({
  apiPrefix: 'xx-',                 // Pflicht; '' = Risiko-Quiz
  lsKey: c => 'xx_gs_' + c,         // Pflicht; eigener Präfix pro Spiel
  lsScanPrefix: 'xx_gs_',           // Registry-Fallback ohne Server
  serialize: _xxSer, deserialize: _xxDeser,
  // sanitize: gs => gs,            // z. B. Namen klemmen und Ids prüfen (gsDropBadIds/gsSafeId/
                                    // gsSafeNum aus dem Kern; Just One: _joSanitizeState)
  // viewerFilter: true,            // nur Roster-Spiele mit Geheimfeldern (Just One/Insider/Hochstapler)
  sseRetryMs: 0,                    // 0 = nach SSE-Fehler dauerhaft Polling; 10000 = Standard
  // cacheLoads: true,              // nur Risiko-Quiz: jeden Stand roh nach localStorage spiegeln
  // apiBase: '../api.php', serverCheck: 'head', pollMs: 1000, stripTakenTeams: true
  defaultTitle: 'Spielname'
});

// Wrapper: behält die spieleigenen Methodennamen; reine Delegation.
const XxStorage = {
  setCode: c => _xxCore.setCode(c), getCode: () => _xxCore.getCode(),
  // setViewerId: id => _xxCore.setViewerId(id),                      // Roster-Spiele
  generateCode: () => _xxCore.generateCode(), checkServer: () => _xxCore.checkServer(),
  save: (gs, opts) => _xxCore.save(gs, opts),                         // opts: { code, withTakenTeams }
  mutate: (code, fn, tries) => _xxCore.mutate(fn, { code, tries }),   // CAS; fn(draft) → false = Abbruch
  load: c => _xxCore.load(c),
  loadGamesRegistry: () => _xxCore.loadGamesRegistry(),
  deleteGame: c => _xxCore.deleteGame(c),
  subscribe: (c, cb) => _xxCore.subscribe(c, cb)
};

// ══ 2. Spielwähler (Lehrkraft) ═════════════════════════════════════════════
// Kanonisches Markup + css/spielwaehler.css: siehe gs-selector.html.
// Pflichtfelder des Spielstands: meta{gameCode,title,createdAt}, phase, usedQuestionIds,
// activeCategoryIds, liveQuestion (+ takenTeams/resetCount bei Team-Spielen).
let gameState = null, xxSub = null, resetCount = 0;
function showScreen(id) {   // Beispiel; im Spiel existiert meist schon eine eigene
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
}

// Gemeinsame Übernahme für onCreated UND onEnter: ohne gameState (und Abo) würde
// z. B. xxStartGame direkt nach „Neues Spiel" mit TypeError scheitern.
async function xxAdopt(code, gs, restore) {
  gameState = gs;
  resetCount = gs.resetCount || 0;                    // fortführen, nie wieder bei 0 beginnen
  if (restore) { /* Spielspezifischen Zustand aus gs wiederherstellen (Kategorien, Board, Teams …) */ }
  showScreen(gs.phase === 'playing' ? 'game-screen' : 'setup-screen');
  selector.showCodeBanner();
  if (xxSub) xxSub.unsubscribe();
  xxSub = XxStorage.subscribe(code, s => { gameState = s; /* rendern */ });
}

const selector = gsCreateSelector({
  storage: _xxCore,                                   // Kern-Objekt, nicht der Wrapper
  viewUrl: c => 'view.html?code=' + c,
  pageUrl: c => 'index.html' + (c ? '?code=' + c : ''),
  statusLabels: { playing: '🟢 Läuft', finished: '🏁 Beendet' },   // Rest: '⚙ Setup'
  defaultTitle: 'Spielname',
  // expiryHint: false,                               // Roster-Spiele: ohne „· Xh Ym übrig"
  // bannerId / bannerStyle / renderBanner / bannerLinks: eigenes Code-Badge (optional)
  createSkeleton: code => {
    resetCount = 0;
    return {
      meta: { gameCode: code, title: 'Spielname', createdAt: new Date().toISOString() },
      phase: 'setup', teams: [], takenTeams: [], resetCount: 0,
      usedQuestionIds: new Set(), activeCategoryIds: [], liveQuestion: null
    };
  },
  onCreated: async (code, gs) => { await xxAdopt(code, gs, false); },
  onEnter:   async (code, gs) => { await xxAdopt(code, gs, true); },
  onReset: () => { if (xxSub) { xxSub.unsubscribe(); xxSub = null; } }
});

// Hoisting-Regel: onclick-Handler brauchen globale Function DECLARATIONS —
// nie `window.createNewGame = async function…` (Zuweisungen werden nicht gehoistet).
async function showGameSelector() { return selector.show(); }
async function createNewGame()    { return selector.create(); }
function joinAsStudent()          { selector.joinAsStudent(); }
async function _gsEnter(code)     { return selector.enter(code); }
async function _gsDelete(code)    { return selector.remove(code); }
function showCodeBanner()         { selector.showCodeBanner(); }
function resetToSelector()        { return selector.resetToSelector(); }
// Exports NACH den Declarations; die Kartenliste ruft window._gsEnter/_gsDelete auf.
window._gsEnter = _gsEnter;
window._gsDelete = _gsDelete;

document.addEventListener('DOMContentLoaded', async () => {
  // spielspezifische Initialisierung / Daten laden (loadFragen() o. ä.)
  const urlCode = new URLSearchParams(window.location.search).get('code');
  if (urlCode) await _gsEnter(urlCode.toUpperCase()); else showGameSelector();
});

// ══ 3. Lobby-Hilfen (zu lobby-screen.html / setup-screen.html) ═════════════
function showCodeBannerInline() {   // füllt #setup-code-banner + #setup-code-value
  const code = _xxCore.getCode(); if (!code) return;
  const banner = document.getElementById('setup-code-banner');
  const val = document.getElementById('setup-code-value');
  if (banner) banner.style.display = '';
  if (val) val.textContent = code;
}
// onclick="copyCode(this)" auf dem Element, das den Code als Text enthält
function copyCode(el) {
  if (!el) return;
  const code = el.textContent.trim(); if (!code) return;
  navigator.clipboard.writeText(code).then(() => {
    const orig = el.textContent; el.textContent = '✓ Kopiert!';
    setTimeout(() => { el.textContent = orig; }, 1200);
  }).catch(() => {
    const ta = document.createElement('textarea');
    ta.value = code; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
  });
}
window.copyCode = copyCode;
function showLobbyScreen(summaryText) {   // Screen „Bereit!"; Text spielspezifisch
  const codeVal = document.getElementById('lobby-code-val');
  if (codeVal) codeVal.textContent = _xxCore.getCode() || '----';
  const summary = document.getElementById('lobby-summary');
  if (summary && summaryText) summary.textContent = summaryText;
  showScreen('lobby-screen');
}

// ══ 4A. Team-Spiel (feste Teams, exklusiver Beitritt) ══════════════════════
// Vertrag: Kopfkommentar von gsCreateTeamSeat; CLAUDE.md → „Exklusiver Team-Beitritt".
const seat = gsCreateTeamSeat({
  storage: _xxCore,                                   // Kern-Objekt!
  exclusive: true,                                    // false = Teamwahl nur lokal merken
  savedKey: c => 'xx_myteam_' + c,                    // gespeicherte Teamwahl; null = nicht speichern
  // teamIds: gs => (gs.teams || []).map(t => t.id),  // Standard: Index bzw. t.id
  guard: {                                            // Beitritt erst nach Spielstart + Reset-Abmeldung
    isStarted: s => s.phase !== 'setup',
    loginUrl: 'index.html',                           // Seite mit Code-Eingabe
    onKick: () => { if (xxSub) xxSub.unsubscribe(); },    // Sync stoppen
    showMessage: msg => { /* Meldung auf Warte-Screen */ },
    // exempt: isBoardView                            // Tafelansicht nie abmelden
  }
});

// ── Lehrkraft (index.html) ──
// Spiel starten UND zurücksetzen: takenTeams leeren und mit withTakenTeams speichern;
// resetCount immer mitschicken (auch bei normalen Saves).
async function xxStartGame() {
  gameState.phase = 'playing';
  gameState.takenTeams = [];
  gameState.resetCount = resetCount;
  await XxStorage.save(gameState, { withTakenTeams: true });
}
async function xxResetGame() {
  sgMarkReset(gameState);                             // resetCount + 1; leert takenTeams NUR, wenn das Feld schon ein Array ist
  gameState.takenTeams = [];                          // deshalb ausdrücklich leeren (sonst bleiben Plätze belegt)
  resetCount = gameState.resetCount;
  gameState.phase = 'setup';
  await XxStorage.save(gameState, { withTakenTeams: true });
}
async function xxSaveState() {                        // Plain-Save: resetCount mitschicken
  gameState.resetCount = resetCount;
  await XxStorage.save(gameState);                    // takenTeams bewusst NICHT (Server mergt)
}
async function xxKickTeam(teamId) {                   // Kick-Button in der Teamliste
  const ns = await seat.release(_xxCore.getCode(), teamId);
  if (ns) gameState = ns;
}

// ── Schülergerät (view.html) ──
async function xxViewEnter(code) {
  _xxCore.setCode(code);
  seat.join(code);                                    // IMMER zuerst
  const gs = await XxStorage.load(code);
  xxSub = XxStorage.subscribe(code, xxOnUpdate);
  if (gs) xxOnUpdate(gs);
}
async function xxOnUpdate(state) {
  const g = seat.check(state);                        // IMMER zuerst
  if (g === 'kicked') return;                         // Guard meldet ab (Reset)
  if (g === 'waiting') { /* showWait(SG_WAIT_TEXT) */ return; }
  if (g === 'lost-seat') { /* Meldung, Timer/Modal beenden */ seat.forget(); /* Teamwahl zeigen */ return; }
  // 'finished' VOR der Teamwahl: nach seat.forget() darf das nächste Update nicht wieder die Teamwahl zeigen
  if (state.phase === 'finished') { seat.forget(); /* Teamwahl vergessen, Sieger zeigen, keine Teamwahl */ return; }
  let mine = seat.team();
  if (mine === null) {
    mine = await seat.reconnect(_xxCore.getCode(), state);          // gespeicherte Wahl oder null
    if (mine === null) { /* Teamwahl rendern (liest nur state.takenTeams) */ return; }
  }
  /* normal rendern (mit Team `mine`) */
}
async function xxPickTeam(teamId) {
  const res = await seat.claim(_xxCore.getCode(), teamId);          // Stand | false (belegt) | null (Fehler)
  if (!res) { const fresh = await XxStorage.load(_xxCore.getCode()); /* Teamwahl neu: „belegt" */ }
}
async function xxLeaveTeam() {                        // freiwillig verlassen / Team wechseln
  const code = _xxCore.getCode(), id = seat.team();
  seat.forget(code);
  if (id !== null) await seat.release(code, id);      // Platz für andere freigeben
}

// ══ 4B. Roster-Spiel (offenes Spieler-Roster, z. B. Just One/Insider/Hochstapler) ══
// Kern mit viewerFilter:true (siehe 1.). Vertrag: Kopfkommentar von gsCreateRoster.
const roster = gsCreateRoster({
  storage: _xxCore,                                   // Kern-Objekt!
  idKey: c => 'xx_playerId_' + c,                     // playerId pro Code
  // turnOrder: false,                                // Hochstapler: kick lässt turnOrder unberührt
  // onJoin: (draft, id, name) => { draft.turnOrder.push(id); },   // nur beim Neueintrag
  onKick: (draft, id) => {                            // im selben mutate wie das Entfernen
    if (draft.currentRound) delete draft.currentRound.clues[id];
  }
});

// ── Lehrkraft (index.html): Kick; setzt nie eine Viewer-Id ──
async function xxKickPlayer(playerId) {
  const ns = await roster.kick(_xxCore.getCode(), playerId);
  if (ns) gameState = ns;
}
// Neue Runde: IMMER neue Nummer (api.php stellt Geheimfelder nur bei gleicher num wieder her)
function xxStartRound(gs) {
  gs.currentRound = { num: (gs.roundNum = (gs.roundNum || 0) + 1), clues: {} };
}

// ── Schülergerät (view.html) ──
// Regel: dieses Gerät lädt/abonniert NIE ohne Viewer-Id (eigene playerId oder '*').
// Abo erst nach erfolgreichem reconnect/join (Muster just-one/js/play.js).
function xxPlayStartSub(code) {
  if (xxSub) xxSub.unsubscribe();
  xxSub = XxStorage.subscribe(code, xxOnRosterUpdate);   // Viewer-Id steht (reconnect/join)
}
async function xxPlayEnter(code) {
  _xxCore.setCode(code);
  // Viewer-Id VOR dem ersten Laden: gespeicherte playerId, sonst Sentinel '*'
  _xxCore.setViewerId(roster.saved(code) || '*');
  const gs = await XxStorage.load(code);
  if (!gs) { /* „Spiel nicht gefunden" */ return; }
  if (roster.reconnect(code, gs)) {                   // gültige Id → setViewerId(Id)
    xxOnRosterUpdate(gs);
    xxPlayStartSub(code);
  } else {
    // reconnect(null) setzt die Viewer-Id auf null → sofort wieder '*'; KEIN Abo vor dem Beitritt
    _xxCore.setViewerId('*');
    /* Namenseingabe zeigen */
  }
}
function xxOnRosterUpdate(state) {
  if (roster.me() && roster.isKicked(state)) {        // Kick-Erkennung zuerst
    // ERST den Sync beenden, DANN forget (löscht die Viewer-Id), danach '*': so lädt dieses
    // Gerät nie ungefiltert (Geheimwort/Rollen).
    if (xxSub) { xxSub.unsubscribe(); xxSub = null; }
    roster.forget(_xxCore.getCode());                 // Schlüssel weg, Viewer-Id weg
    _xxCore.setViewerId('*');
    /* Meldung, zurück zur Namenseingabe (erneuter Beitritt: xxSubmitName abonniert wieder) */ return;
  }
  /* rendern */
}
async function xxSubmitName(name) {
  const code = _xxCore.getCode();
  roster.playerId(code);                              // legt die Id an / holt sie
  const ns = await roster.join(code, String(name).trim().slice(0, 30));   // setViewerId vor dem Laden; Stand | null
  if (!ns) { /* „Beitritt fehlgeschlagen" */ return null; }
  xxOnRosterUpdate(ns);
  xxPlayStartSub(code);                               // erst jetzt, mit eigener Id
  return ns;
}
