/* BsStorage — Schiffeversenken-Quiz
   API-Prefix: bs-   localStorage-Prefix: bs_gs_  */

// XSS-Schutz für aus Remote-State stammende color/emoji (siehe _deser)
function _bsSafeColor(c) { return typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : '#888'; }
function _bsSafeEmoji(e) { e = (e == null ? '' : String(e)); return (e.length <= 8 && !/[<>"'&]/.test(e)) ? e : '👥'; }
function _bsSanitizeTeams(st) {
  if (st && Array.isArray(st.teams)) st.teams.forEach(t => {
    if (!t) return;
    if ('color' in t) t.color = _bsSafeColor(t.color);
    if ('emoji' in t) t.emoji = _bsSafeEmoji(t.emoji);
  });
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
