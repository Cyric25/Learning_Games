// shared.js – HsStorage: Spielverwaltung für Hochstapler (Code, CAS, Sync)
// Seit AP-4.4 dünner Kompatibilitäts-Wrapper um den Kern (js/game-session.js,
// gsCreateStorage). Die Methoden und Signaturen von HsStorage bleiben wie
// bisher; die eigentliche Logik (Server-/localStorage-Zugriff, CAS, SSE) liegt
// im Kern. Die Seite muss ../js/game-session.js VOR dieser Datei einbinden.

// Spielernamen an der Vertrauensgrenze klemmen (Anzeigename kommt von
// fremden Geräten). Zusätzlich: PHP kodiert ein leeres JSON-Objekt {}
// beim Speichern/Laden als [] — `currentRound.votes` ist die einzige
// Dictionary-artige Stelle im Zustand (Schlüssel = playerId) und muss
// deshalb nach jedem Laden auf ein echtes Objekt zurückgeklemmt werden
// (sonst verwirft JSON.stringify() gesetzte Stimmen lautlos).
//
// Ids landen in onclick-Handlern (Kick, Streichen, Abstimmung): Einträge mit
// ungültiger Id verwirft gsDropBadIds (Kern), bevor etwas gerendert wird.
function _hsSanitizeState(gs) {
  // Zahlen aus Remote-State klemmen (landen per innerHTML in der Anzeige); null/fehlend bleibt
  const num = (o, f, fb) => { if (o && typeof o === 'object' && o[f] !== undefined) o[f] = gsSafeNum(o[f], fb); };
  num(gs, 'roundsPlayed');
  num(gs.settings, 'hintRounds', 2);
  if (gs.currentRound && typeof gs.currentRound === 'object') { num(gs.currentRound, 'num'); num(gs.currentRound, 'hintRound', 1); }
  if (Array.isArray(gs.roundHistory)) gs.roundHistory.forEach(h => num(h, 'num'));
  if (gs.results && typeof gs.results === 'object') Object.keys(gs.results).forEach(k => num(gs.results, k));
  gsDropBadIds(gs, { ids: ['votedId'], lists: ['impostorIds', 'speakOrder', 'runoffIds'], votes: ['votes'] });
  if (Array.isArray(gs.players)) {
    gs.players = gs.players.map(p => ({
      ...p,
      name: String(p.name || '').replace(/[<>]/g, '').slice(0, 30)
    }));
  }
  if (gs.currentRound && Array.isArray(gs.currentRound.votes)) {
    gs.currentRound.votes = {};
  }
  return gs;
}

// Kern-Objekt. viewerFilter:true → setViewerId(id) hängt &playerId=… an GET/SSE/mutate
// (Schülergerät: eigene playerId; Tafel: Sentinel '*'; Lehrkraft setzt nie eine Id).
// Der Server filtert secretWord/impostorIds pro Betrachter (filterHsState)
// und stellt sie beim POST wieder her (protectSecretRoundFields).
// sseRetryMs:0 → nach einem SSE-Fehler dauerhaft Polling (wie bisher).
// play.js bindet _hsCore an gsCreateRoster (Beitritt/Kick), game.js an gsCreateSelector.
const _hsCore = gsCreateStorage({
  apiPrefix: 'hs-', lsKey: c => 'hs_gs_' + c, lsScanPrefix: 'hs_gs_',
  sanitize: _hsSanitizeState, viewerFilter: true, sseRetryMs: 0, defaultTitle: 'Spiel'
});

const HsStorage = {
  setCode: c => _hsCore.setCode(c), getCode: () => _hsCore.getCode(),
  setViewerId: id => _hsCore.setViewerId(id),
  generateCode: () => _hsCore.generateCode(), checkServer: () => _hsCore.checkServer(),
  _sanitizeState: gs => _hsSanitizeState(gs),
  save: gs => _hsCore.save(gs),
  load: c => _hsCore.load(c),
  loadGamesRegistry: () => _hsCore.loadGamesRegistry(),
  deleteGame: c => _hsCore.deleteGame(c),
  // Optimistisches Speichern mit Compare-and-Swap (CAS) für umkämpfte Pfade:
  // Beitritt, Kick, Stimmabgabe. fn(draft) darf `false` zurückgeben, um die
  // Aktion abzubrechen (mutate() → null). Code kommt aus setCode().
  mutate: (fn, tries) => _hsCore.mutate(fn, { tries }),
  subscribe: (c, cb) => _hsCore.subscribe(c, cb)
};
