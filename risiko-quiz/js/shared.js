// shared.js – Gemeinsame Utilities für Risiko-Quiz
// StorageManager, GameModel, MDParser

// ============================================================
// StorageManager – Fragen-DB + Spielstände (Spielstand-Methoden: Kern _rqCore)
// ============================================================
const StorageManager = {
  _LS_Q:  'rq_questions',
  _LS_GS: 'rq_gamestate',

  // Kein Server-Zugriff wenn als file:// geöffnet
  _hasServer() {
    return window.location.protocol !== 'file:';
  },

  // Direkte api.php-URL – kein mod_rewrite nötig, funktioniert auf jedem PHP-Webspace
  _apiUrl(resource, params) {
    let url = '../api.php?f=' + resource;
    if (params) Object.entries(params).forEach(([k, v]) => { url += '&' + k + '=' + encodeURIComponent(v); });
    try { return new URL(url, window.location.href).href; }
    catch { return '/api.php?f=' + resource; }
  },

  // ── Game-Code Management (Kern: _rqCore, siehe unten) ────────
  setGameCode(code) { _rqCore.setCode(code); },
  getGameCode()     { return _rqCore.getCode(); },

  // Liest aus localStorage
  _lsGet(key) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
    catch { return null; }
  },
  // Schreibt in localStorage
  _lsSet(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { }
  },

  // XSS-Schutz: Farben und Zahlen aus Remote-State klemmen. Der Spielstand ist von
  // jedem mit dem Code per POST beschreibbar; Farben landen ungeescapt in
  // style="background:..."-Interpolationen, Ids/Punkte/Verlauf direkt im HTML (Namen
  // sind bereits escaped). Fehlende Felder bleiben weg, Team-Ids bleiben Zahlen.
  // session: PHP macht aus einem leeren {} ein []; Einträge darauf gingen beim
  // Speichern verloren → zurück zum Objekt.
  _sanitizeState(gs) {
    const num = (o, f) => { if (o && o[f] !== undefined) o[f] = gsSafeNum(o[f]); };
    if (gs && gs.session) ['playedQuestions', 'playedCells', 'selectedQuestions'].forEach(f => {
      if (Array.isArray(gs.session[f])) gs.session[f] = { ...gs.session[f] };
    });
    if (gs && Array.isArray(gs.teams)) gs.teams.forEach(t => {
      num(t, 'id'); num(t, 'score');
      if (t && Array.isArray(t.history)) t.history.forEach(h => { num(h, 'difficulty'); num(h, 'scoreChange'); });
      if (t && 'color' in t) t.color = (typeof t.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(t.color)) ? t.color : '#888';
    });
    return gs;
  },

  // ── Questions (zentral, unverändert) ────────────────────────
  async loadQuestions() {
    if (this._hasServer()) {
      try {
        const r = await fetch(this._apiUrl('questions'));
        if (r.ok) {
          const d = await r.json();
          if (d.categories) { this._lsSet(this._LS_Q, d); return d; }
        }
      } catch { /* Server nicht erreichbar – lokaler Fallback */ }
    }
    const local = this._lsGet(this._LS_Q);
    return (local && local.categories) ? local : { categories: [] };
  },

  async saveQuestions(questionBank) {
    this._lsSet(this._LS_Q, questionBank);
    if (this._hasServer()) {
      try {
        const r = await fetch(this._apiUrl('questions'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Admin-Key': 'LP-Spiele-2026' },
          body: JSON.stringify(questionBank)
        });
        return r.ok;
      } catch { /* Server nicht erreichbar */ }
    }
    return false;
  },

  // ── Games Registry ──────────────────────────────────────────
  loadGamesRegistry() { return _rqCore.loadGamesRegistry(); },

  async saveGamesRegistry(registry) {
    this._lsSet('rq_games_registry', registry);
    if (this._hasServer()) {
      try {
        await fetch(this._apiUrl('games'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Admin-Key': 'LP-Spiele-2026' },
          body: JSON.stringify(registry)
        });
      } catch { }
    }
  },

  // ── Spielstand pro Code (Kern) ──────────────────────────────
  // opts: {withTakenTeams:true} sendet takenTeams mit (Start/Reset), sonst merged der Server.
  // Die Lehrkraft-Seite speichert nicht hierüber, sondern über saveTeacherState (unten).
  loadGameStateByCode(code) { return _rqCore.load(code); },
  saveGameStateByCode(code, gameData, opts) { return _rqCore.save(gameData, { ...opts, code }); },
  deleteGame(code) { return _rqCore.deleteGame(code); },
  // Compare-and-Swap für umkämpfte Schüleraktionen ("Ich weiß es!", Zellen-Auswahl);
  // fn(draft) darf `false` zurückgeben → Aktion abbrechen (mutate → null)
  mutate(fn, tries = 6) { return _rqCore.mutate(fn, { tries }); },

  // ── Speichern der Lehrkraft (N7): alles durch EINE Warteschlange ──────────────
  // Autosave = CAS mit Zusammenführung (rqMergeTeacherState), damit gleichzeitige
  // Schüleraktionen erhalten bleiben; Start/Reset (withTakenTeams) = Plain-Save an
  // derselben Stelle der Reihe. Der Stand gilt im Aufrufmoment, der lokale Stand wird nie
  // überschrieben. Ein noch wartender Autosave wird durch den neueren ersetzt.
  // opts.handledCell: zuletzt verarbeitete Zellenwahl (JSON), siehe rqMergeTeacherState.
  // Ergebnis: Stand/Antwort = gespeichert (ohne Server: lokal geschrieben), null = nicht
  // gespeichert. Kennt der Server schon einen neueren Reset, wird nichts geschrieben (null)
  // und onTeacherStateOutdated(resetCount des Servers) aufgerufen (game.js übernimmt den Stand).
  saveTeacherState(gameData, opts = {}) {
    const code = this.getGameCode();
    if (!code) return Promise.resolve(this.saveGameState(gameData, opts)).then(() => true);   // Legacy ohne Code: Fehler werden dort verschluckt
    const job = { code, plain: !!opts.withTakenTeams, handledCell: opts.handledCell, snap: _rqSerialize(gameData) };
    const last = this._saveQueue[this._saveQueue.length - 1];
    if (last && !last.plain && !job.plain && last.code === code) {
      last.snap = job.snap; last.handledCell = job.handledCell;
      return last.promise;
    }
    job.promise = new Promise(resolve => { job.done = resolve; });
    this._saveQueue.push(job);
    this._runSaveQueue();
    return job.promise;
  },
  _saveQueue: [],
  _saveRunning: false,
  _SAVE_LIMIT_MS: 10000,   // so lange darf ein hängender Save die Reihe aufhalten
  isSavingTeacherState() { return this._saveRunning; },
  onTeacherStateOutdated: null,   // fn(serverResetCount), gesetzt von game.js

  async _runSaveQueue() {
    if (this._saveRunning) return;
    this._saveRunning = true;
    while (this._saveQueue.length) {
      const job = this._saveQueue.shift();
      let res = null;
      try { res = await this._runSaveJob(job); } catch { }
      job.done(res);
    }
    this._saveRunning = false;
  },

  async _runSaveJob({ code, plain, handledCell, snap }) {
    const limit = promise => {
      let timer;
      const late = new Promise(resolve => { timer = setTimeout(() => resolve(null), this._SAVE_LIMIT_MS); });
      return Promise.race([promise, late]).finally(() => clearTimeout(timer));
    };
    // Ohne Server liefert der Kern bei save immer null, obwohl lokal geschrieben → Erfolg
    const plainSave = async o => (await limit(_rqCore.save(snap, { ...o, code }))) || (this._hasServer() ? null : snap);
    if (plain) return plainSave({ withTakenTeams: true });
    let over = false, outdated = null;
    const res = await limit(_rqCore.mutate(draft => {
      if (over) return false;   // Zeitlimit war abgelaufen: nach einem 409 nicht wiederholen
      const merged = rqMergeTeacherState(snap, draft, handledCell);
      if (!merged) { outdated = draft.resetCount || 0; return false; }
      Object.keys(draft).forEach(k => { delete draft[k]; });
      Object.assign(draft, merged);
    }, { code }));
    over = true;
    if (outdated !== null) {
      // Der Server kennt einen neueren Reset (zweiter Lehrkraft-Tab): nichts schreiben, auch
      // nicht als Rückfall; die Seite übernimmt den Serverstand (game.js, einmal je Vorfall)
      try { if (typeof this.onTeacherStateOutdated === 'function') this.onTeacherStateOutdated(outdated); } catch { }
      return null;
    }
    // Rückfall Plain-Save (Laden/Schreiben gescheitert, Dauerkonflikt) – nicht, wenn schon
    // ein neuerer Stand wartet
    if (res || this._saveQueue.some(j => j.code === code)) return res;
    return plainSave({});
  },

  // SSE mit Polling-Fallback; gibt { unsubscribe() } zurück
  subscribeGameState(code, callback) { return _rqCore.subscribe(code, callback); },

  // ── GameState (dispatcht zu code-basiert wenn Code gesetzt) ─
  async loadGameState() {
    const code = this.getGameCode();
    if (code) return this.loadGameStateByCode(code);
    // Legacy: einzelne gamestate.json (für Migration / Kompatibilität)
    if (this._hasServer()) {
      try {
        const r = await fetch(this._apiUrl('gamestate'));
        if (r.ok) {
          const d = await r.json();
          if (d.meta) { this._lsSet(this._LS_GS, d); return this._sanitizeState(d); }
          return null;
        }
      } catch { }
    }
    const local = this._lsGet(this._LS_GS);
    return (local && local.meta) ? this._sanitizeState(local) : null;
  },

  async saveGameState(gameData, opts) {
    const code = this.getGameCode();
    if (code) return this.saveGameStateByCode(code, gameData, opts);
    // Legacy
    const { categories, ...state } = gameData;
    this._lsSet(this._LS_GS, state);
    if (this._hasServer()) {
      try {
        await fetch(this._apiUrl('gamestate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Admin-Key': 'LP-Spiele-2026' },
          body: JSON.stringify(state)
        });
      } catch { }
    }
  },

  exportToFile(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  importFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try { resolve(JSON.parse(e.target.result)); }
        catch { reject(new Error('Ungültiges JSON-Format')); }
      };
      reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
      reader.readAsText(file);
    });
  }
};

// Spielstand zum Speichern: ohne categories (liegen in questions.json); tiefe Kopie, weil
// game.js nach autosave() ohne await weiterspielt – gesendet wird der Stand im Aufrufmoment.
// phase = status: die Spielliste (api.php, Kern) liest nur phase; im Risiko-Quiz selbst
// wird weiterhin ausschließlich status gelesen.
function _rqSerialize({ categories, ...state }) {
  if (state.status !== undefined) state.phase = state.status; else delete state.phase;
  return JSON.parse(JSON.stringify(state));
}

// Kern-Objekt (js/game-session.js, vorher einbinden!): nur Spielstände pro Code.
// gsCreateSelector/gsCreateTeamSeat bekommen _rqCore, nie den StorageManager.
// apiBase über _apiUrl: Root-admin.html überschreibt _apiUrl mit ./api.php.
const _rqCore = gsCreateStorage({
  apiPrefix: '',
  lsKey: c => StorageManager._LS_GS + '_' + c,
  lsScanPrefix: StorageManager._LS_GS + '_',
  apiBase: () => StorageManager._apiUrl('').split('?')[0],
  serverCheck: 'protocol',
  serialize: _rqSerialize,
  sanitize: gs => StorageManager._sanitizeState(gs),
  cacheLoads: true,
  sseRetryMs: 10000,
  defaultTitle: 'Spiel'
});

/**
 * Stand der Lehrkraft (snap, beim Aufruf von autosave) mit dem aktuellen Serverstand (srv)
 * zusammenführen. Reine Funktion; → neuer Stand oder null (Server kennt schon einen neueren
 * Reset, snap ist überholt). Alles kommt aus snap, außer was Schülergeräte schreiben:
 *  - takenTeams, _rev: vom Server (takenTeams aus snap, wenn er den Reset noch nicht kennt)
 *  - pendingCellAction: vom Server, bis sie verarbeitet ist (handledCell) bzw. eine Frage offen ist
 *  - liveQuestion, nur bei derselben Frage (id + openedAt): stealCandidates vereinigt; solange
 *    snap noch nicht gewertet hat, auch teamPassedQuestion und die MC-Antwort (autoResolved …)
 */
function rqMergeTeacherState(snap, srv, handledCell) {
  const snapResets = snap.resetCount || 0, srvResets = srv.resetCount || 0;
  if (srvResets > snapResets) return null;
  const out = { ...snap };
  const fromServer = f => { if (srv[f] === undefined) delete out[f]; else out[f] = srv[f]; };
  fromServer('_rev');
  if (srvResets === snapResets) fromServer('takenTeams');

  const cell = srv.pendingCellAction;
  if (cell && !snap.liveQuestion && snap.status === 'running' && JSON.stringify(cell) !== handledCell) out.pendingCellAction = cell;
  else delete out.pendingCellAction;

  const mine = snap.liveQuestion, theirs = srv.liveQuestion;
  if (mine && theirs && mine.id === theirs.id && mine.openedAt === theirs.openedAt) {
    const lq = out.liveQuestion = { ...mine };
    const own = mine.stealCandidates || [];
    const more = (theirs.stealCandidates || []).filter(c => c && !own.some(o => o.teamId == c.teamId));
    if (more.length) lq.stealCandidates = own.concat(more);
    // resolveQuestion und weissNicht tragen die Frage beide sofort in playedQuestions ein
    const settled = mine.resolved || !!snap.session?.playedQuestions?.[mine.id];
    if (!settled) {
      if (theirs.teamPassedQuestion) lq.teamPassedQuestion = true;
      if (theirs.autoResolved) ['autoResolved', 'autoCorrect', 'selectedMcIndex', 'selectedMcIndices'].forEach(f => {
        if (theirs[f] !== undefined) lq[f] = theirs[f];
      });
    }
  }
  return out;
}

// Lange Fragen (Text + MC-Optionen) bekommen kleinere Schrift, damit sie ohne
// viel Scrollen lesbar bleiben: Klassen rq-long / rq-xlong (CSS in game.css bzw. view.html)
function rqMarkLongText(el, q) {
  if (!el) return;
  const len = (el.textContent || '').length +
    (Array.isArray(q && q.options) ? q.options.join(' ').length * 0.6 : 0);
  el.classList.toggle('rq-long', len > 140 && len <= 320);
  el.classList.toggle('rq-xlong', len > 320);
}

// ============================================================
// GameModel
// ============================================================
const GameModel = {
  DIFFICULTIES: [100, 200, 300, 400, 500],

  TEAM_COLORS: [
    '#3498db', '#e74c3c', '#2ecc71', '#f39c12',
    '#9b59b6', '#1abc9c', '#e67e22', '#e91e63'
  ],

  generateToken() {
    return Math.random().toString(36).substring(2, 6).toUpperCase();
  },

  // Spielcode ohne verwechselbare Zeichen (kein O/I/0/1)
  generateGameCode() {
    return _rqCore.generateCode();   // Kern: gleiche Zeichenliste, keine eigene Kopie mehr
  },

  // Prüft gegen die Registry, damit zwei Klassen nicht denselben Code bekommen
  async generateUniqueGameCode() {
    let registry = {};
    try { registry = await StorageManager.loadGamesRegistry() || {}; } catch { }
    for (let i = 0; i < 20; i++) {
      const code = this.generateGameCode();
      if (!registry[code]) return code;
    }
    return this.generateGameCode();
  },

  // Spielseitige Normalisierung: MC-Fragen ohne gültige Korrektmarkierung
  // (z.B. MD-Import, bei dem die Antwort nicht in den Optionen stand →
  // correctIndex=null) würden sonst automatisch als "Option A richtig"
  // gewertet. Solche Fragen zu offenen Fragen degradieren, damit die
  // Lehrkraft manuell bewertet. NUR spielseitig aufrufen, nicht im Admin
  // (dort soll die Lehrkraft die MC-Frage reparieren können).
  normalizePlayableQuestions(categories) {
    let degraded = 0;
    const walk = (node) => {
      (node.questions || []).forEach(q => {
        if (q.type !== 'mc') return;
        const hasMulti = Array.isArray(q.correctIndices) && q.correctIndices.length > 0;
        const hasSingle = typeof q.correctIndex === 'number' && q.correctIndex >= 0;
        if (!hasMulti && !hasSingle) { q.type = 'open'; degraded++; }
      });
      (node.subcategories || []).forEach(walk);
    };
    (categories || []).forEach(walk);
    if (degraded > 0) console.warn(`[Risiko-Quiz] ${degraded} MC-Frage(n) ohne markierte Lösung → als offene Frage behandelt.`);
    return categories;
  },

  isTeamEliminated(team) {
    return team.score <= 0;
  },

  canTeamSteal(team) {
    return team.score >= 100 && !this.isTeamEliminated(team);
  },

  createGame({
    title = 'Neues Spiel',
    startCapital = 500,
    allowNegative = false,
    showCorrectAnswer = false,
    timerSeconds = 30,
    timerEnabled = true,
    stealMode = false,
    gameCode = null
  } = {}) {
    const id = 'spiel-' + Date.now();
    const teamDefs = [
      { name: 'Team 1', color: '#e74c3c' },
      { name: 'Team 2', color: '#3498db' },
      { name: 'Team 3', color: '#2ecc71' },
      { name: 'Team 4', color: '#f39c12' },
      { name: 'Team 5', color: '#9b59b6' },
      { name: 'Team 6', color: '#1abc9c' },
      { name: 'Team 7', color: '#e67e22' },
      { name: 'Team 8', color: '#e91e63' }
    ];
    const base = Date.now();
    const defaultTeams = teamDefs.map((t, i) => ({
      id: base + i + 1,
      name: t.name,
      color: t.color,
      score: 0,
      history: [],
      token: this.generateToken()
    }));
    return {
      meta: {
        id,
        title,
        gameCode: gameCode || this.generateToken(),
        createdAt: new Date().toISOString(),
        settings: {
          startCapital,
          allowNegative,
          showCorrectAnswer,
          timerSeconds,
          timerEnabled,
          stealMode
        }
      },
      teams: defaultTeams,
      boardSlots: [],
      activeTeamIds: defaultTeams.map(t => t.id),
      currentTeamIndex: 0,
      status: 'setup', // setup | running | finished
      session: { playedQuestions: {}, playedCells: {} }
    };
  },

  createTeam(name, color) {
    return {
      id: Date.now() + Math.floor(Math.random() * 1000),
      name,
      color,
      score: 0,
      history: [],
      token: this.generateToken()
    };
  },

  // played + playedBy entfernt – Session übernimmt das
  createQuestion({
    difficulty = 100,
    type = 'open',
    question = '',
    answer = '',
    options = [],
    correctIndex = null,
    hint = ''
  } = {}) {
    return {
      id: 'q-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
      difficulty,
      type,
      question,
      answer,
      options: [...options],
      correctIndex,
      hint
    };
  },

  createCategory(name) {
    return {
      id: 'cat-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
      name,
      subcategories: []
    };
  },

  createSubcategory(name) {
    return {
      id: 'sub-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
      name,
      questions: [],
      subcategories: []
    };
  },

  createSubSubcategory(name) {
    return {
      id: 'subsub-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
      name,
      questions: [],
      subcategories: []
    };
  },

  createLevel4(name) {
    return {
      id: 'l4-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
      name,
      questions: []
    };
  },

  // ── Session-Hilfsmethoden ─────────────────────────────────

  cellKey(slot, diff) {
    if (slot.type === 'l4category') {
      return `${slot.categoryId}-${slot.subcategoryId}-${slot.subSubcategoryId}-${slot.l4Id}-${diff}`;
    }
    if (slot.type === 'subsubcategory') {
      return `${slot.categoryId}-${slot.subcategoryId}-${slot.subSubcategoryId}-${diff}`;
    }
    return `${slot.categoryId}-${slot.subcategoryId || 'cat'}-${diff}`;
  },

  // Sammelt alle Fragen eines Knotens rekursiv (beliebige Tiefe)
  _getAllQuestionsInNode(node, diff) {
    let qs = [...(node.questions || [])];
    for (const child of (node.subcategories || [])) {
      qs = qs.concat(this._getAllQuestionsInNode(child));
    }
    return diff !== undefined ? qs.filter(q => q.difficulty === diff) : qs;
  },

  // Rekursive Suche nach einer Frage in einem Knoten
  _findQuestionInNode(node, questionId) {
    const q = (node.questions || []).find(q => q.id === questionId);
    if (q) return q;
    for (const child of (node.subcategories || [])) {
      const found = this._findQuestionInNode(child, questionId);
      if (found) return found;
    }
    return null;
  },

  // Gibt den Pfad-Array von der cat bis zum Blattknoten zurück, der die Frage enthält
  // z.B. [cat, sub] oder [cat, sub, subsub] oder [cat, sub, subsub, l4]
  _findQuestionPathInNode(node, questionId, pathSoFar) {
    if ((node.questions || []).some(q => q.id === questionId)) return [...pathSoFar, node];
    for (const child of (node.subcategories || [])) {
      const found = this._findQuestionPathInNode(child, questionId, [...pathSoFar, node]);
      if (found) return found;
    }
    return null;
  },

  isQuestionPlayed(gameData, qId) {
    return !!(gameData.session?.playedQuestions?.[qId]);
  },

  getQuestionPlayedBy(gameData, qId) {
    return gameData.session?.playedQuestions?.[qId]?.playedBy || null;
  },

  isCellPlayed(gameData, slot, diff) {
    return !!(gameData.session?.playedCells?.[this.cellKey(slot, diff)]);
  },

  markCellPlayed(gameData, slot, diff) {
    if (!gameData.session) gameData.session = { playedQuestions: {}, playedCells: {} };
    gameData.session.playedCells[this.cellKey(slot, diff)] = true;
  },

  resetSession(gameData) {
    gameData.session = { playedQuestions: {}, playedCells: {} };
  },

  getActiveTeams(gameData) {
    if (!gameData.activeTeamIds || gameData.activeTeamIds.length === 0) {
      return gameData.teams;
    }
    return gameData.teams.filter(t => gameData.activeTeamIds.includes(t.id));
  },

  // ── Fragen-Hilfsmethoden ─────────────────────────────────

  getSlotQuestionsForDiff(gameData, slot, diff) {
    const cat = (gameData.categories || []).find(c => c.id === slot.categoryId);
    if (!cat) return [];
    if (slot.type === 'category') {
      // Kategorie ohne Unterkategorien: Fragen direkt am Knoten (wie game.js)
      const subs = cat.subcategories || [];
      if (!subs.length) return this._getAllQuestionsInNode(cat, diff);
      return subs.flatMap(s => this._getAllQuestionsInNode(s, diff));
    }
    const sub = (cat.subcategories || []).find(s => s.id === slot.subcategoryId);
    if (!sub) return [];
    if (slot.type === 'subcategory') {
      return this._getAllQuestionsInNode(sub, diff);
    }
    const subsub = (sub.subcategories || []).find(ss => ss.id === slot.subSubcategoryId);
    if (!subsub) return [];
    if (slot.type === 'subsubcategory') {
      return this._getAllQuestionsInNode(subsub, diff);
    }
    if (slot.type === 'l4category') {
      const l4 = (subsub.subcategories || []).find(n => n.id === slot.l4Id);
      return l4 ? (l4.questions || []).filter(q => q.difficulty === diff) : [];
    }
    return [];
  },

  // Returns flat array of all questions in the configured board slots
  getQuestionsForSlots(gameData) {
    const slots = gameData.boardSlots || [];
    return slots.flatMap(slot => {
      const cat = (gameData.categories || []).find(c => c.id === slot.categoryId);
      if (!cat) return [];
      if (slot.type === 'category') {
        return (cat.subcategories || []).flatMap(s => this._getAllQuestionsInNode(s));
      }
      const sub = (cat.subcategories || []).find(s => s.id === slot.subcategoryId);
      if (!sub) return [];
      if (slot.type === 'subcategory') return this._getAllQuestionsInNode(sub);
      const subsub = (sub.subcategories || []).find(ss => ss.id === slot.subSubcategoryId);
      if (!subsub) return [];
      if (slot.type === 'subsubcategory') return this._getAllQuestionsInNode(subsub);
      if (slot.type === 'l4category') {
        const l4 = (subsub.subcategories || []).find(n => n.id === slot.l4Id);
        return l4 ? (l4.questions || []) : [];
      }
      return [];
    });
  },

  initTeamScores(gameData) {
    const startCapital = gameData.meta.settings.startCapital;
    gameData.teams.forEach(team => {
      team.score = startCapital;
      team.history = [];
    });
  },

  applyScore(gameData, teamId, questionId, correct) {
    const team = gameData.teams.find(t => t.id === teamId);
    const question = this.findQuestion(gameData, questionId);
    if (!team || !question) return null;

    const scoreBefore = team.score;
    let scoreChange;

    if (correct) {
      scoreChange = question.difficulty;
    } else {
      if (!gameData.meta.settings.allowNegative) {
        scoreChange = -Math.min(team.score, question.difficulty);
      } else {
        scoreChange = -question.difficulty;
      }
    }

    team.score = scoreBefore + scoreChange;

    const categoryLabel = this.getQuestionLabel(gameData, questionId);

    const historyEntry = {
      questionId,
      category: categoryLabel,
      difficulty: question.difficulty,
      correct,
      scoreChange,
      scoreBefore,
      scoreAfter: team.score,
      timestamp: new Date().toISOString()
    };

    team.history.push(historyEntry);

    // Session-basiertes Tracking statt q.played / q.playedBy
    if (!gameData.session) gameData.session = { playedQuestions: {}, playedCells: {} };
    gameData.session.playedQuestions[questionId] = { playedBy: teamId, correct };

    return historyEntry;
  },

  findQuestion(gameData, questionId) {
    for (const cat of (gameData.categories || [])) {
      for (const sub of (cat.subcategories || [])) {
        const found = this._findQuestionInNode(sub, questionId);
        if (found) return found;
      }
    }
    return null;
  },

  // Gibt [cat, sub, ...] zurück – voller Pfad der Knoten bis zur Frage
  findQuestionPath(gameData, questionId) {
    for (const cat of (gameData.categories || [])) {
      for (const sub of (cat.subcategories || [])) {
        const nodePath = this._findQuestionPathInNode(sub, questionId, []);
        if (nodePath) return [cat, ...nodePath];
      }
    }
    return null;
  },

  findCategoryForQuestion(gameData, questionId) {
    const path = this.findQuestionPath(gameData, questionId);
    return path ? path[0] : null;
  },

  findSubcategoryForQuestion(gameData, questionId) {
    const path = this.findQuestionPath(gameData, questionId);
    return path && path.length > 1 ? path[1] : null;
  },

  findSubSubcategoryForQuestion(gameData, questionId) {
    const path = this.findQuestionPath(gameData, questionId);
    return path && path.length > 2 ? path[2] : null;
  },

  getQuestionLabel(gameData, questionId) {
    const path = this.findQuestionPath(gameData, questionId);
    if (!path) return '';
    return path.map(n => n.name).join(' / ');
  },

  isFieldLocked(gameData, teamId, difficulty) {
    const team = gameData.teams.find(t => t.id === teamId);
    if (!team) return true;
    return team.score < difficulty;
  },

  canTeamPlay(gameData, teamId) {
    const team = gameData.teams.find(t => t.id === teamId);
    if (!team) return false;
    const slots = gameData.boardSlots || [];
    return this.DIFFICULTIES.some(diff =>
      team.score >= diff &&
      slots.some(slot => {
        if (this.isCellPlayed(gameData, slot, diff)) return false;
        const qs = this.getSlotQuestionsForDiff(gameData, slot, diff);
        return qs.some(q => !this.isQuestionPlayed(gameData, q.id));
      })
    );
  },

  isGameFinished(gameData) {
    const slots = gameData.boardSlots || [];
    if (slots.length === 0) return false;

    // Alle Fragen gespielt?
    const allCellsPlayed = this.DIFFICULTIES.every(diff =>
      slots.every(slot => {
        const qs = this.getSlotQuestionsForDiff(gameData, slot, diff);
        if (qs.length === 0) return true; // Keine Fragen = zählt als erledigt
        return qs.every(q => this.isQuestionPlayed(gameData, q.id));
      })
    );
    if (allCellsPlayed) return true;

    // Kein aktives Team kann spielen?
    const activeTeams = this.getActiveTeams(gameData);
    return !activeTeams.some(t => this.canTeamPlay(gameData, t.id));
  },

  advanceTeam(gameData) {
    const teams = this.getActiveTeams(gameData);
    const n = teams.length;
    if (n === 0) return;

    for (let i = 1; i <= n; i++) {
      const idx = (gameData.currentTeamIndex + i) % n;
      // Eliminierte Teams (score <= 0) überspringen
      if (this.isTeamEliminated(teams[idx])) continue;
      if (this.canTeamPlay(gameData, teams[idx].id)) {
        gameData.currentTeamIndex = idx;
        return;
      }
    }
    // Kein Team kann spielen
    gameData.status = 'finished';
  },

  getCurrentTeam(gameData) {
    const teams = this.getActiveTeams(gameData);
    return teams[gameData.currentTeamIndex] || null;
  },

  getStats(gameData) {
    const sorted = [...this.getActiveTeams(gameData)].sort((a, b) => b.score - a.score);
    const allQ = this.getQuestionsForSlots(gameData);
    const totalQuestions = allQ.length;
    const playedQuestions = allQ.filter(q => this.isQuestionPlayed(gameData, q.id)).length;
    return {
      winner: sorted[0] || null,
      ranking: sorted,
      totalQuestions,
      playedQuestions
    };
  },

  validate(gameData) {
    const errors = [];
    const warnings = [];

    if (!gameData.meta.title) errors.push('Kein Spieltitel angegeben');
    if (gameData.teams.length < 2) errors.push('Mindestens 2 Teams erforderlich');
    if ((gameData.categories || []).length === 0) errors.push('Keine Kategorien vorhanden');

    const validateLeafNode = (node, labelPath, errors, warnings) => {
      const difficulties = (node.questions || []).map(q => q.difficulty);
      this.DIFFICULTIES.forEach(d => {
        if (!difficulties.includes(d)) warnings.push(`"${labelPath}": Stufe ${d} fehlt`);
      });
      (node.questions || []).forEach(q => {
        if (!q.question) errors.push(`"${labelPath}" / ${q.difficulty}: Kein Fragetext`);
        if (!q.answer) errors.push(`"${labelPath}" / ${q.difficulty}: Keine Antwort`);
        if (q.type === 'mc' && (!q.options || q.options.length < 2)) {
          errors.push(`"${labelPath}" / ${q.difficulty}: MC braucht mind. 2 Optionen`);
        }
      });
    };

    const validateNode = (node, labelPath, errors, warnings) => {
      const children = node.subcategories || [];
      if (children.length > 0) {
        children.forEach(child => validateNode(child, `${labelPath} / ${child.name}`, errors, warnings));
      } else {
        validateLeafNode(node, labelPath, errors, warnings);
      }
    };

    (gameData.categories || []).forEach(cat => {
      if (!cat.subcategories || cat.subcategories.length === 0) {
        warnings.push(`Kategorie "${cat.name}": Keine Unterkategorien`);
        return;
      }
      cat.subcategories.forEach(sub => {
        validateNode(sub, `${cat.name} / ${sub.name}`, errors, warnings);
      });
    });

    return { errors, warnings };
  }
};

// ============================================================
// MDParser
// ============================================================
const MDParser = {
  parse(mdText) {
    const lines = mdText.split('\n').map(l => l.trim());

    // Auto-detect Format B: any ## line that matches "NNN Punkte"
    const isFormatB = lines.some(l => /^## \d+\s+Punkte$/i.test(l));
    if (isFormatB) return this._parseFormatB(lines);

    // ── Format A ─────────────────────────────────────────────
    const result = { categories: [] };
    let currentCategory = null;
    let currentQuestion = null;

    const pushQuestion = () => {
      if (currentQuestion && currentCategory) {
        if (currentQuestion.type === 'mc' && currentQuestion.options.length > 0 && currentQuestion.answer) {
          const idx = currentQuestion.options.findIndex(
            o => o.toLowerCase() === currentQuestion.answer.toLowerCase()
          );
          currentQuestion.correctIndex = idx >= 0 ? idx : null;
        }
        currentCategory.questions.push(currentQuestion);
        currentQuestion = null;
      }
    };

    for (const line of lines) {
      if (/^## (?!#)/.test(line)) {
        pushQuestion();
        currentCategory = { name: line.substring(3).trim(), questions: [] };
        result.categories.push(currentCategory);
      } else if (/^### /.test(line)) {
        pushQuestion();
        const diffStr = line.substring(4).trim();
        const difficulty = parseInt(diffStr);
        if (!isNaN(difficulty)) {
          currentQuestion = GameModel.createQuestion({ difficulty, type: 'open' });
        }
      } else if (line.startsWith('- ') && currentQuestion) {
        const content = line.substring(2).trim();
        if (content.startsWith('type:')) {
          currentQuestion.type = content.substring(5).trim();
        } else if (content.startsWith('q:')) {
          currentQuestion.question = content.substring(2).trim();
        } else if (content.startsWith('a:')) {
          currentQuestion.answer = content.substring(2).trim();
        } else if (content.startsWith('o:')) {
          currentQuestion.options = MDParser._splitEscapedPipes(content.substring(2).trim()).map(o => o.trim());
        } else if (content.startsWith('hint:')) {
          currentQuestion.hint = content.substring(5).trim();
        }
      }
    }
    pushQuestion();
    return result;
  },

  _parseFormatB(lines) {
    const result = { categories: [] };
    const category = { name: '', questions: [] };
    result.categories.push(category);

    let currentDifficulty = 100;
    let currentQuestion = null;
    let readingAnswer = false;

    const pushQuestion = () => {
      if (!currentQuestion) return;
      if (currentQuestion.question) {
        if (currentQuestion.type === 'mc' &&
            currentQuestion.options.length > 0 &&
            currentQuestion.correctIndex !== null) {
          currentQuestion.answer = currentQuestion.options[currentQuestion.correctIndex] || '';
        }
        if (currentQuestion.answer) {
          category.questions.push(currentQuestion);
        }
      }
      currentQuestion = null;
      readingAnswer = false;
    };

    for (const line of lines) {
      const diffMatch = line.match(/^## (\d+)\s+Punkte$/i);
      if (diffMatch) {
        currentDifficulty = parseInt(diffMatch[1]);
        continue;
      }

      if (/^### Frage \d+\s*\(Offen\)/i.test(line)) {
        pushQuestion();
        currentQuestion = GameModel.createQuestion({ difficulty: currentDifficulty, type: 'open' });
        readingAnswer = false;
        continue;
      }

      if (/^### Frage \d+\s*\(Multiple Choice\)/i.test(line)) {
        pushQuestion();
        currentQuestion = GameModel.createQuestion({ difficulty: currentDifficulty, type: 'mc' });
        currentQuestion.options = [];
        readingAnswer = false;
        continue;
      }

      if (/^---+$/.test(line)) {
        pushQuestion();
        continue;
      }

      if (!currentQuestion) continue;

      if (/^\*\*Antwort:\*\*/.test(line)) {
        readingAnswer = true;
        const inline = line.replace(/^\*\*Antwort:\*\*\s*/, '').trim();
        if (inline) currentQuestion.answer = inline;
        continue;
      }

      const correctMatch = line.match(/^\*\*Richtige Antwort:\*\*\s*([A-D])\s*$/i);
      if (correctMatch) {
        currentQuestion.correctIndex = correctMatch[1].toUpperCase().charCodeAt(0) - 65;
        continue;
      }

      if (currentQuestion.type === 'mc' && /^[A-D]\)\s/.test(line)) {
        currentQuestion.options.push(line.replace(/^[A-D]\)\s*/, '').trim());
        continue;
      }

      if (!line) continue;

      if (readingAnswer) {
        currentQuestion.answer = currentQuestion.answer
          ? currentQuestion.answer + ' ' + line
          : line;
        continue;
      }

      currentQuestion.question = currentQuestion.question
        ? currentQuestion.question + ' ' + line
        : line;
    }

    pushQuestion();
    return result;
  },

  validate(parsed) {
    const errors = [];
    const warnings = [];

    if (parsed.categories.length === 0) errors.push('Keine Unterkategorien (## Name) gefunden');

    parsed.categories.forEach(cat => {
      const difficulties = cat.questions.map(q => q.difficulty);
      GameModel.DIFFICULTIES.forEach(d => {
        if (!difficulties.includes(d)) {
          warnings.push(`Unterkategorie "${cat.name}": Schwierigkeitsstufe ${d} fehlt`);
        }
      });
      cat.questions.forEach(q => {
        if (!q.question) errors.push(`Kat. "${cat.name}" / ${q.difficulty}: Kein Fragetext (q:)`);
        if (!q.answer) errors.push(`Kat. "${cat.name}" / ${q.difficulty}: Keine Antwort (a:)`);
        if (q.type === 'mc') {
          if (!q.options || q.options.length < 2) {
            errors.push(`Kat. "${cat.name}" / ${q.difficulty}: MC braucht mind. 2 Optionen (o:)`);
          } else if (q.correctIndex === null || q.correctIndex === -1) {
            warnings.push(`Kat. "${cat.name}" / ${q.difficulty}: Antwort nicht in Optionen gefunden`);
          }
        }
      });
    });

    return { errors, warnings };
  },

  // Split an '|', aber \| als literales Pipe behandeln und entescapen
  // (für LaTeX-Inhalte, z.B. $|x|$): Export escapet '|' → '\|', Import macht
  // genau eine Ebene rückgängig → verlustfreier Roundtrip. Bewusst ohne
  // Regex-Lookbehind (ältere iPad-Safaris).
  _splitEscapedPipes(str) {
    const parts = [];
    let cur = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\\' && str[i + 1] === '|') { cur += '|'; i++; continue; }
      if (ch === '|') { parts.push(cur); cur = ''; continue; }
      cur += ch;
    }
    parts.push(cur);
    return parts;
  },

  toMarkdown(categoriesOrGame) {
    // Export im Format-A-Schema des Parsers: FLACHE Sektionen (`## Name`,
    // Fragen als `### <difficulty>`). Verschachtelung wird über Pfadnamen
    // ("Ober › Unter") abgebildet — tiefere Überschriften (####) würde der
    // Parser ignorieren und der Re-Import eines Backups verlöre alle Fragen.
    const categories = categoriesOrGame.categories || [];
    let md = '';

    function writeQuestion(q) {
      let s = `### ${q.difficulty}\n`;
      s += `- type: ${q.type}\n`;
      s += `- q: ${q.question}\n`;
      if (q.type === 'mc' && q.options && q.options.length > 0) {
        // '|' im Optionstext (z.B. LaTeX-Beträge) als \| escapen — sonst
        // zerfällt die Option beim Re-Import (Roundtrip-Garantie)
        s += `- o: ${q.options.map(o => String(o).replace(/\|/g, '\\|')).join(' | ')}\n`;
      }
      s += `- a: ${q.answer}\n`;
      if (q.hint) s += `- hint: ${q.hint}\n`;
      s += '\n';
      return s;
    }

    const walkExport = (node, path) => {
      const qs = [...(node.questions || [])].sort((a, b) => a.difficulty - b.difficulty);
      if (qs.length > 0) {
        md += `## ${path.join(' › ')}\n\n`;
        qs.forEach(q => { md += writeQuestion(q); });
      }
      (node.subcategories || []).forEach(child => {
        // Hinweis: _getAllQuestionsInNode gehört zu GameModel, nicht MDParser
        if (GameModel._getAllQuestionsInNode(child).length === 0) return;
        walkExport(child, [...path, child.name]);
      });
    };

    categories.forEach(cat => {
      if (GameModel._getAllQuestionsInNode(cat).length === 0) return;
      walkExport(cat, [cat.name]);
    });
    return md;
  }
};

// ── Punkte-Animation über dem Team-Punktestand ────────────────────
// Wird erst beim Zurückkehren in die Übersicht (Frage geschlossen) für
// JEDES Team mit geändertem Punktestand aufgerufen — Lehrkraft-Board,
// Schülergeräte und Tafel. Fixed-Element am body, damit es nicht von
// scrollenden Team-Leisten (mobil overflow-x) abgeschnitten wird.
function rqFloatScoreDelta(anchorEl, change) {
  if (!anchorEl || !change) return;
  const r = anchorEl.getBoundingClientRect();
  if (!r.width && !r.height) return;
  const el = document.createElement('div');
  el.className = 'rq-score-float ' + (change > 0 ? 'pos' : 'neg');
  el.textContent = (change > 0 ? '+' : '−') + Math.abs(change);
  el.style.left = (r.left + r.width / 2) + 'px';
  el.style.top  = r.top + 'px';
  document.body.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  // Punktestand selbst kurz hervorheben
  anchorEl.classList.remove('rq-score-bump-pos', 'rq-score-bump-neg');
  void anchorEl.offsetWidth;
  anchorEl.classList.add(change > 0 ? 'rq-score-bump-pos' : 'rq-score-bump-neg');
}
