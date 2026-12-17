// shared.js – JoStorage: Spielverwaltung für Just One (Code, CAS, Sync)
// Seit AP-4.2 dünner Kompatibilitäts-Wrapper um den Kern (js/game-session.js,
// gsCreateStorage). Die Methoden und Signaturen von JoStorage bleiben wie
// bisher; die eigentliche Logik (Server-/localStorage-Zugriff, CAS, SSE) liegt
// im Kern. Die Seite muss ../js/game-session.js VOR dieser Datei einbinden.

// Spielernamen an der Vertrauensgrenze klemmen (Anzeigename kommt von
// fremden Geräten) – analog zur XSS-Klemmung in anderen Spielen.
//
// Zusätzlich: PHP kodiert ein leeres JSON-Objekt {} beim Speichern/Laden
// als [] (json_decode($x,true) kennt keinen Unterschied zwischen leerem
// Objekt und leerem Array). `currentRound.clues` ist die einzige
// Dictionary-artige Stelle im Zustand (Schlüssel = playerId) und kommt
// nach einer leeren Runde als [] zurück. Ein Client, der dann per
// `clues[myPlayerId] = text` schreibt, verliert den Eintrag lautlos –
// JSON.stringify() serialisiert bei Arrays nur Index-Elemente, beliebige
// String-Properties werden stillschweigend verworfen. Deshalb hier auf
// ein echtes Objekt zurückklemmen, bevor irgendein Code damit arbeitet.
//
// Ids landen in onclick-Handlern (Kick, Streichen, Abstimmung): Einträge mit
// ungültiger Id verwirft gsDropBadIds (Kern), bevor etwas gerendert wird.
function _joSanitizeState(gs) {
  // Zahlen aus Remote-State klemmen (landen per innerHTML in der Anzeige); null/fehlend bleibt
  const num = (o, f, fb) => { if (o && typeof o === 'object' && o[f] !== undefined) o[f] = gsSafeNum(o[f], fb); };
  num(gs, 'roundsPlayed'); num(gs, 'correctCount');
  num(gs.settings, 'targetRounds', 13);
  if (Array.isArray(gs.roundHistory)) gs.roundHistory.forEach(h => num(h, 'num'));
  if (gs.results && typeof gs.results === 'object') Object.keys(gs.results).forEach(k => num(gs.results, k));
  gsDropBadIds(gs, { ids: ['guesserId'], lists: ['struckIds'], maps: ['clues'] });
  if (Array.isArray(gs.players)) {
    gs.players = gs.players.map(p => ({
      ...p,
      name: String(p.name || '').replace(/[<>]/g, '').slice(0, 30)
    }));
  }
  if (gs.currentRound && Array.isArray(gs.currentRound.clues)) {
    gs.currentRound.clues = {};
  }
  return gs;
}

// Kern-Objekt. viewerFilter:true → setViewerId(id) hängt &playerId=… an GET/SSE/mutate
// (Schülergerät: eigene playerId; Tafel: Sentinel '*'; Lehrkraft setzt nie eine Id).
// sseRetryMs:0 → nach einem SSE-Fehler dauerhaft Polling (wie bisher).
// play.js bindet _joCore an gsCreateRoster (Beitritt/Kick), game.js an gsCreateSelector.
const _joCore = gsCreateStorage({
  apiPrefix: 'jo-', lsKey: c => 'jo_gs_' + c, lsScanPrefix: 'jo_gs_',
  sanitize: _joSanitizeState, viewerFilter: true, sseRetryMs: 0, defaultTitle: 'Spiel'
});

const JoStorage = {
  setCode: c => _joCore.setCode(c), getCode: () => _joCore.getCode(),
  setViewerId: id => _joCore.setViewerId(id),
  generateCode: () => _joCore.generateCode(), checkServer: () => _joCore.checkServer(),
  _sanitizeState: gs => _joSanitizeState(gs),
  save: gs => _joCore.save(gs),
  load: c => _joCore.load(c),
  loadGamesRegistry: () => _joCore.loadGamesRegistry(),
  deleteGame: c => _joCore.deleteGame(c),
  // Optimistisches Speichern mit Compare-and-Swap (CAS) für umkämpfte Pfade:
  // Beitritt, Kick, Hinweis-Abgabe. fn(draft) darf `false` zurückgeben, um
  // die Aktion abzubrechen (mutate() → null). Code kommt aus setCode().
  mutate: (fn, tries) => _joCore.mutate(fn, { tries }),
  subscribe: (c, cb) => _joCore.subscribe(c, cb)
};
