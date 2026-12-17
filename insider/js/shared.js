// shared.js – InStorage: Spielverwaltung für Insider (Code, CAS, Sync)
// Seit AP-4.3 dünner Kompatibilitäts-Wrapper um den Kern (js/game-session.js,
// gsCreateStorage). Die Methoden und Signaturen von InStorage bleiben wie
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
function _inSanitizeState(gs) {
  // Zahlen aus Remote-State klemmen (landen per innerHTML in der Anzeige); null/fehlend bleibt
  const num = (o, f, fb) => { if (o && typeof o === 'object' && o[f] !== undefined) o[f] = gsSafeNum(o[f], fb); };
  num(gs, 'roundsPlayed');
  num(gs.settings, 'timerSec', 300);
  if (gs.currentRound && typeof gs.currentRound === 'object') { num(gs.currentRound, 'num'); num(gs.currentRound, 'timerSec', 300); }
  if (Array.isArray(gs.roundHistory)) gs.roundHistory.forEach(h => num(h, 'num'));
  if (gs.results && typeof gs.results === 'object') Object.keys(gs.results).forEach(k => num(gs.results, k));
  gsDropBadIds(gs, { ids: ['masterId', 'insiderId', 'votedId'], lists: ['runoffIds'], votes: ['votes'] });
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
// Der Server filtert secretWord/insiderId pro Betrachter (filterInsiderState)
// und stellt sie beim POST wieder her (protectSecretRoundFields).
// sseRetryMs:0 → nach einem SSE-Fehler dauerhaft Polling (wie bisher).
// play.js bindet _inCore an gsCreateRoster (Beitritt/Kick), game.js an gsCreateSelector.
const _inCore = gsCreateStorage({
  apiPrefix: 'in-', lsKey: c => 'in_gs_' + c, lsScanPrefix: 'in_gs_',
  sanitize: _inSanitizeState, viewerFilter: true, sseRetryMs: 0, defaultTitle: 'Spiel'
});

const InStorage = {
  setCode: c => _inCore.setCode(c), getCode: () => _inCore.getCode(),
  setViewerId: id => _inCore.setViewerId(id),
  generateCode: () => _inCore.generateCode(), checkServer: () => _inCore.checkServer(),
  _sanitizeState: gs => _inSanitizeState(gs),
  save: gs => _inCore.save(gs),
  load: c => _inCore.load(c),
  loadGamesRegistry: () => _inCore.loadGamesRegistry(),
  deleteGame: c => _inCore.deleteGame(c),
  // Optimistisches Speichern mit Compare-and-Swap (CAS) für umkämpfte Pfade:
  // Beitritt, Kick, Stimmabgabe. fn(draft) darf `false` zurückgeben, um die
  // Aktion abzubrechen (mutate() → null). Code kommt aus setCode().
  mutate: (fn, tries) => _inCore.mutate(fn, { tries }),
  subscribe: (c, cb) => _inCore.subscribe(c, cb)
};
