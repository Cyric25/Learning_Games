/* BsStorage — Schiffeversenken-Quiz
   API-Prefix: bs-   localStorage-Prefix: bs_gs_  */

// Feldgröße nach Gruppenzahl: 2 → 8×8, 3 → 10×10, 4 → 12×12 (Spielstand-Feld gridSize;
// fehlt es (Altspiele, Solo), gilt 10×10). Spalten A…L, Zeilen 1…n.
const BS_GRID_SIZES = [8, 10, 12];
function bsGridSizeFor(teamCount) { return teamCount <= 2 ? 8 : (teamCount === 3 ? 10 : 12); }
function bsGridSize(gs) { const n = gs && gs.gridSize; return BS_GRID_SIZES.indexOf(n) >= 0 ? n : 10; }
function bsCols(n) { return 'ABCDEFGHIJKL'.slice(0, n).split(''); }

// XSS-Schutz für aus Remote-State stammende color/emoji (siehe _deser)
function _bsSafeColor(c) { return typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : '#888'; }
function _bsSafeEmoji(e) { e = (e == null ? '' : String(e)); return (e.length <= 8 && !/[<>"'&]/.test(e)) ? e : '👥'; }
function _bsSanitizeTeams(st) {
  // Zahlen/Koordinate aus Remote-State klemmen (landen per innerHTML/onclick in der Anzeige); null/fehlend bleibt.
  // PHP macht aus einem leeren {} ein []: grid (Setup), questionPlayCounts und subByTop (vor der ersten Frage)
  // kommen so zurück, Einträge darauf gingen beim Speichern verloren → wieder Objekte.
  const num = (o, f, fb) => { if (o && o[f] !== undefined) o[f] = gsSafeNum(o[f], fb); };
  const obj = (o, f) => { if (o && Array.isArray(o[f]) && o[f].length === 0) o[f] = {}; };
  if (st && Array.isArray(st.teams)) st.teams.forEach((t, i) => {
    if (!t) return;
    if ('color' in t) t.color = _bsSafeColor(t.color);
    if ('emoji' in t) t.emoji = _bsSafeEmoji(t.emoji);
    num(t, 'id', i);
    if (Array.isArray(t.ships)) t.ships.forEach(sh => { if (sh) num(sh, 'size', Array.isArray(sh.coords) ? sh.coords.length : 0); });
  });
  if (st) {
    obj(st, 'grid'); obj(st, 'questionPlayCounts');
    if (st.questionCycleState && typeof st.questionCycleState === 'object') obj(st.questionCycleState, 'subByTop');
    num(st, 'winner'); num(st, 'currentTurnIndex');
    if (st.gridSize !== undefined && st.gridSize !== null) {
      const g = gsSafeNum(st.gridSize, 10);
      st.gridSize = [8, 10, 12].indexOf(g) >= 0 ? g : 10;   // wie BS_GRID_SIZES (Funktion bleibt eigenständig)
    }
    const lq = st.liveQuestion;
    if (lq && typeof lq === 'object') {
      num(lq, 'teamIdx');
      if (lq.coordinate !== undefined && lq.coordinate !== null && !(typeof lq.coordinate === 'string' && /^[A-L](1[0-2]|[1-9])$/.test(lq.coordinate))) lq.coordinate = '';
    }
  }
  return st;
}

// Spielspezifische Hooks für den Kern (usedQuestionIds: Set <-> Array)
function _bsSer(gs)  { return {...gs, usedQuestionIds: [...(gs.usedQuestionIds instanceof Set ? gs.usedQuestionIds : (gs.usedQuestionIds||[]))]}; }
function _bsDeser(d) { return {...d, usedQuestionIds: new Set(d.usedQuestionIds||[])}; }

const _bsCore = gsCreateStorage({ apiPrefix:'bs-', lsKey:c=>'bs_gs_'+c, lsScanPrefix:'bs_gs_',
  serialize:_bsSer, deserialize:_bsDeser, sanitize:_bsSanitizeTeams, pollMs:500, defaultTitle:'Spiel' });
const BsStorage = {
  setCode: c => _bsCore.setCode(c), getCode: () => _bsCore.getCode(),
  generateCode: () => _bsCore.generateCode(), checkServer: () => _bsCore.checkServer(),
  save: (gs, opts) => _bsCore.save(gs, opts),
  mutate: (code, fn, tries) => _bsCore.mutate(fn, { code, tries }),
  load: c => _bsCore.load(c), loadGamesRegistry: () => _bsCore.loadGamesRegistry(),
  deleteGame: c => _bsCore.deleteGame(c), subscribe: (c, cb) => _bsCore.subscribe(c, cb)
};
