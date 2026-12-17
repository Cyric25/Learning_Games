/* play.js – Team-Gerät Controller v1 */

// ── Konstanten ───────────────────────────────────────────────────
const TEAM_SYMBOL_ICONS = ['👑', '⚔️', '💎', '🔮', '🗝️', '📜'];
const TEAM_COLORS = ['#1a3a8f', '#8f1a1a', '#1a6b1a', '#6b1a6b', '#8f5a1a', '#1a6b6b'];
const TEAM_EMOJIS = ['🛡️', '🐉', '🦉', '🦊', '🧙', '🤖'];
const DICE_CHARS = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const DMAP = {
  n: { dx: 0, dy: -1, wall: 1, opp: 4 },
  e: { dx: 1, dy:  0, wall: 2, opp: 8 },
  s: { dx: 0, dy:  1, wall: 4, opp: 1 },
  w: { dx:-1, dy:  0, wall: 8, opp: 2 }
};

// ── GameSync (Kompatibilitäts-Wrapper auf den Kern, code-first Signaturen) ──
// XSS-Schutz: color/emoji/symbolIcon aus Remote-State klemmen (der State ist
// von jedem mit dem Code per POST beschreibbar → sonst Stored-XSS via innerHTML)
function _labSan(d) {
  // Zahlen aus Remote-State klemmen (landen per innerHTML in der Anzeige); null/fehlend bleibt
  const num = (o, f, fb) => { if (o && o[f] !== undefined) o[f] = gsSafeNum(o[f], fb); };
  if (d && Array.isArray(d.teams)) d.teams.forEach(t => {
    if (!t) return;
    if ('color' in t) t.color = (typeof t.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(t.color)) ? t.color : '#888';
    ['emoji', 'symbolIcon'].forEach(k => { if (k in t) { const e = String(t[k] == null ? '' : t[k]); t[k] = (e.length <= 8 && !/[<>"'&]/.test(e)) ? e : '👥'; } });
    num(t, 'score'); num(t, 'symbolsFound');
  });
  if (d) {
    ['currentTeamIdx', 'diceValue', 'stepsRemaining'].forEach(f => num(d, f));
    if (Array.isArray(d.diceValues)) d.diceValues = d.diceValues.map(v => gsSafeNum(v, 1));
    if (Array.isArray(d.config) && d.config.length === 0) d.config = {};   // PHP macht aus {} ein []
    if (d.config && typeof d.config === 'object') {
      num(d.config, 'teamCount'); num(d.config, 'symbolsPerTeam', 7); num(d.config, 'timerSeconds'); num(d.config, 'mazeSize', 12);
    }
    if (d.activeQuestion && typeof d.activeQuestion === 'object') num(d.activeQuestion, 'teamIdx');
  }
  return d;
}
// Kern: ../js/game-session.js (gsCreateStorage). API-Pfad wie bisher aus location.pathname,
// Server = alles außer file: (serverCheck 'protocol'), SSE-Neuversuch nach 2 s.
// lsScanPrefix 'lab_' trifft auch lab_myteam_*/lab_maze_library – der Registry-Fallback
// ignoriert Einträge ohne meta (wie bisher).
const _labCore = gsCreateStorage({
  apiPrefix: 'labyrinth-', lsKey: c => 'lab_' + c, lsScanPrefix: 'lab_',
  apiBase: () => (location.pathname.includes('/Labyrint-Quiz/') ? '../api.php' : './api.php'),
  serverCheck: 'protocol', sanitize: _labSan, sseRetryMs: 2000, pollMs: 500, defaultTitle: 'Labyrinth-Quiz'
});
const GameSync = {
  _sub: null,
  hasServer() { return location.protocol !== 'file:'; },
  load: code => _labCore.load(code),
  save: (code, state) => _labCore.save(state, { code }),           // → {ok, rev} | null; ohne takenTeams
  mutate: (code, fn, tries) => _labCore.mutate(fn, { code, tries }), // CAS (Beitritt/Kick)
  // eine Subscription pro Objekt: subscribe() beendet die vorherige (wie bisher)
  subscribe(code, cb) { this.unsubscribe(); this._sub = _labCore.subscribe(code, cb); },
  unsubscribe() { if (this._sub) { this._sub.unsubscribe(); this._sub = null; } }
};

// ── State ─────────────────────────────────────────────────────────
let gameCode = null;
let myTeamId = null;
let remoteState = null;   // aktueller Spielstand vom Server
let localGrid = null;     // Labyrinth-Grid (aus seed rekonstruiert)
let allQuestions = [];
let activeCategories = new Set();

let questionContext = null;
let timerInterval = null;
let diceAnimId = null;
let _lastStateRev = 0;     // Monoton steigender Zähler des letzten eigenen Saves —
                           // filtert veraltete SSE-Echos. Bewusst KEIN Date.now():
                           // Uhren verschiedener Geräte weichen ab und würden
                           // fremde Updates dauerhaft als "veraltet" verwerfen.
let _waitingForTeacher = false;  // Student wartet auf Lehrkraft-Bewertung (offene Frage)
let renderer = null;
let guardKicked = false;   // Guard hat abgemeldet (Reset → Code-Eingabe): nicht neu abonnieren

// ── Team-Beitritt (Kern: ../js/game-session.js, gsCreateTeamSeat) ──
// Exklusive Teamwahl (takenTeams, CAS), Kick-Erkennung, Auto-Reconnect
// (lab_myteam_<CODE>) und Session-Guard (Beitritt erst nach Spielstart,
// Reset → Code-Eingabe). storage = Kern-Objekt _labCore (mutate(fn,{code})),
// NICHT der code-first-Wrapper GameSync.
// Gestartet = Lehrkraft hat startGame() ausgeführt (phase ≠ 'setup' und Teams
// vorhanden). 'finished' zählt als gestartet (Ergebnisanzeige).
function labIsStarted(s) {
  return !!s && s.phase !== 'setup' && Array.isArray(s.teams) && s.teams.length > 0;
}

const seat = gsCreateTeamSeat({
  storage: _labCore,
  exclusive: true,
  savedKey: c => 'lab_myteam_' + c,
  guard: {
    isStarted: labIsStarted,
    loginUrl: 'play.html',                        // Join-Screen mit Code-Eingabe
    onKick: () => {
      guardKicked = true;
      GameSync.unsubscribe();
      clearTimer();
      if (diceAnimId) { clearInterval(diceAnimId); diceAnimId = null; }
      document.getElementById('question-modal')?.classList.remove('active');
      _waitingForTeacher = false;
      myTeamId = null;                            // postState() schreibt danach nichts mehr
    },
    showMessage: msg => showWaitStart(msg),
    exempt: false                                 // Tafel ist eigene Seite (board.html)
  }
});

function showWaitStart(msg) {
  const el = document.getElementById('wait-start-text');
  if (el) el.textContent = msg || (typeof SG_WAIT_TEXT !== 'undefined' ? SG_WAIT_TEXT : '⏳ Warte auf den Spielstart…');
  showScreen('wait-start-screen');
}

// Updates, solange (noch) kein Team gewählt ist: Warte-Screen ↔ Teamwahl
function onLobbyUpdate(data) {
  if (myTeamId !== null) return; // startPlayView übernimmt ab Teamwahl
  const r = seat.check(data);
  if (r === 'kicked') return;
  remoteState = data;
  if (r === 'waiting') {
    seat.forget(gameCode);
    showWaitStart();
    return;
  }
  // Teamwahl live neu zeichnen („belegt“ ohne Reload); Warte-Screen → Teamwahl
  const onTs   = document.getElementById('team-select-screen')?.classList.contains('active');
  const onWait = document.getElementById('wait-start-screen')?.classList.contains('active');
  if (onTs || onWait) showTeamSelect(data);
}

// ── Init ──────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  await loadQuestions();

  // Code aus URL lesen
  const urlCode = new URLSearchParams(location.search).get('code');
  if (urlCode) {
    document.getElementById('join-code').value = urlCode.toUpperCase();
    await joinGame();
  } else {
    showScreen('join-screen');
  }
});

// ── Fragen laden ──────────────────────────────────────────────────
async function loadQuestions() {
  let data = null;
  try { const r = await fetch('../api.php?f=questions'); if (r.ok) data = await r.json(); } catch {}
  if (!data) { try { const r = await fetch('../data/questions.json'); if (r.ok) data = await r.json(); } catch {} }
  if (!data) { const c = localStorage.getItem('rq_questions'); if (c) try { data = JSON.parse(c); } catch {} }
  if (!data) data = { categories: [] };
  convertAndStoreQuestions(data);
}

function convertAndStoreQuestions(rqData) {
  function walk(cat, path) {
    if (cat.subcategories?.length) {
      cat.subcategories.forEach(s => walk(s, path ? `${path} › ${cat.name}` : cat.name));
    } else {
      const full = path ? `${path} › ${cat.name}` : cat.name;
      activeCategories.add(cat.id);
      (cat.questions || []).forEach(q => {
        const diff = q.difficulty <= 200 ? 'leicht' : q.difficulty >= 400 ? 'schwer' : 'mittel';
        allQuestions.push({ ...mcNormalize(q), kategorieId: cat.id, kategorieName: full, schwierigkeit: diff,
          type: mcNormalize(q).type === 'mc' ? 'multiple_choice' : 'offen' });
      });
    }
  }
  (rqData.categories || []).forEach(c => walk(c, ''));
}

// ── Join ──────────────────────────────────────────────────────────
async function joinGame() {
  const input = document.getElementById('join-code');
  const code = (input?.value || '').trim().toUpperCase();
  const errEl = document.getElementById('join-error');
  if (errEl) errEl.textContent = '';

  if (!code || code.length < 4) { if (errEl) errEl.textContent = 'Bitte 4-stelligen Code eingeben.'; return; }

  const loadingEl = document.getElementById('join-loading'); if (loadingEl) loadingEl.style.display = '';

  const state = await GameSync.load(code);

  if (loadingEl) loadingEl.style.display = 'none';

  if (!state?.meta) {
    if (errEl) errEl.textContent = `Spiel "${code}" nicht gefunden.`;
    return;
  }

  gameCode = code;
  remoteState = state;
  guardKicked = false;
  seat.join(code); // pro Beitritt frisch (Code-Wechsel)

  // Vor dem Spielstart: nur Warte-Screen — keine Teamwahl und auch KEIN
  // Auto-Reconnect aus localStorage (Teams des Setups existieren noch nicht)
  if (seat.check(state) !== 'started') {
    seat.forget(code);
    showWaitStart();
    GameSync.subscribe(gameCode, onLobbyUpdate);
    return;
  }

  // Team aus localStorage (falls schon gewählt)
  const tid = seat.reconnect(code, state);
  if (tid !== null) { myTeamId = tid; startPlayView(); return; }

  showTeamSelect(state);
  // Subscription schon in der Teamauswahl: sonst sieht ein früh beigetretener
  // Schüler weder neu belegte Teams noch einen Reset
  GameSync.subscribe(gameCode, onLobbyUpdate);
}

// ── Team auswählen ────────────────────────────────────────────────
function showTeamSelect(state) {
  showScreen('team-select-screen');
  const list = document.getElementById('team-select-list');
  list.innerHTML = '';
  const taken = new Set(state.takenTeams || []);
  state.teams.forEach(t => {
    const isTaken = taken.has(t.id);
    const btn = document.createElement('button');
    btn.className = 'team-select-btn' + (isTaken ? ' taken' : '');
    btn.style.borderColor = t.color;
    btn.disabled = isTaken;
    btn.innerHTML = `<span class="ts-emoji">${t.emoji}</span><span class="ts-name">${_escHtml(t.name)}${isTaken ? ' <span class="ts-taken">belegt</span>' : ''}</span><span class="ts-icon">${t.symbolIcon}</span>`;
    if (!isTaken) btn.onclick = () => selectTeam(t.id);
    list.appendChild(btn);
  });
  // Tafelansicht — kein Belegt-Tracking, beliebig oft wählbar
  const sep = document.createElement('hr');
  sep.style.cssText = 'border:none;border-top:1px solid var(--border-card);margin:.6rem 0;';
  list.appendChild(sep);
  const boardBtn = document.createElement('button');
  boardBtn.className = 'team-select-btn board-view-btn';
  boardBtn.innerHTML = '<span class="ts-emoji">📺</span><span class="ts-name">Tafelansicht</span>';
  boardBtn.onclick = () => { window.location.href = 'board.html?code=' + gameCode; };
  list.appendChild(boardBtn);
}

async function selectTeam(id) {
  // Compare-and-Swap im Kern: bei parallelem Beitritt retryt der Server-Konflikt
  // automatisch, statt den fremden Eintrag zu überschreiben
  const result = await seat.claim(gameCode, id);
  if (!result) { // false = belegt/zurückgesetzt, null = Netzwerkfehler → Stand frisch laden
    const check = await GameSync.load(gameCode);
    if (check && result === false) onLobbyUpdate(check); // Guard: Reset → abmelden, sonst Teamwahl
    else if (check) { remoteState = check; showTeamSelect(check); }
    return;
  }
  remoteState = result;
  myTeamId = id;               // savedKey (lab_myteam_<CODE>) hat claim gesetzt
  startPlayView();
}

// ── Spielansicht starten ──────────────────────────────────────────
function startPlayView() {
  showScreen('play-screen');
  buildLocalGrid();
  renderCanvas(remoteState);
  applyState(remoteState);
  restoreQuestion(remoteState);
  GameSync.subscribe(gameCode, onRemoteUpdate);
}

function buildLocalGrid() {
  if (!remoteState) return;
  const { seed, config, symbols, mazeData } = remoteState;
  const sz = config.mazeSize || 16;

  let mazeResult;
  if (mazeData) {
    localGrid = JSON.parse(JSON.stringify(mazeData.grid));
    mazeResult = { grid: localGrid, startPositions: mazeData.startPositions };
  } else {
    const gen = new MazeGenerator(sz, sz, seed);
    const doorPresets = { wenig:{10:4,12:6,16:10}, viele:{10:10,12:14,16:20}, sehrviele:{10:16,12:22,16:35} };
    const dc = (doorPresets[config.doorPreset]||doorPresets.viele)[sz]||14;
    mazeResult = gen.generate({ doorCount: dc, teamCount: config.teamCount });
    localGrid = mazeResult.grid;
  }

  applyStateToGrid(localGrid, symbols || []);

  const canvas = document.getElementById('maze-canvas');
  if (canvas && typeof MazeRenderer !== 'undefined') {
    if (renderer) renderer.destroy();
    renderer = new MazeRenderer(canvas);
    renderer.setMaze(mazeResult);
  }
}

// Maps corner + blockedDir → direction blocked when door is at angle=90
const DOOR_OTHER_DIR = {
  NE: { N: 'E', E: 'N' },
  NW: { W: 'N', N: 'W' },
  SE: { E: 'S', S: 'E' },
  SW: { S: 'W', W: 'S' },
};

const WALL_BIT = { N: 1, E: 2, S: 4, W: 8 };

// Returns { door, canOpen } or null (no door on this passage).
// canOpen=false: door blocks but can't be pushed from this side (acts as wall).
// Correct push direction = approaching FROM the blocked side (neighbor → anchor cell).
function checkDoorOnPassage(doors, x, y, dir, grid) {
  const d = DMAP[dir];
  const nx = x + d.dx, ny = y + d.dy;
  const DIR_UP = dir.toUpperCase();
  const OPP = { n: 'S', s: 'N', e: 'W', w: 'E' }[dir];

  let matchedDoor = null, isNeighborMatch = false;
  for (const dr of (doors || [])) {
    const isFlipped = (dr.angle || 0) !== 0;
    const curDir = isFlipped
      ? (DOOR_OTHER_DIR[dr.corner]?.[dr.blockedDir] || dr.blockedDir)
      : dr.blockedDir;
    if (dr.cellX === x && dr.cellY === y && curDir === DIR_UP) {
      matchedDoor = dr; isNeighborMatch = false; break;
    }
    if (dr.cellX === nx && dr.cellY === ny && curDir === OPP) {
      matchedDoor = dr; isNeighborMatch = true; break;
    }
  }
  if (!matchedDoor) return null;

  // Only the player approaching FROM the blocked side can push (neighbor match)
  if (!isNeighborMatch) return { door: matchedDoor, canOpen: false };

  // Check: is the target passage (where door would rotate to) wall-free?
  if (grid) {
    const isFlipped = (matchedDoor.angle || 0) !== 0;
    const targetDir = isFlipped
      ? matchedDoor.blockedDir
      : (DOOR_OTHER_DIR[matchedDoor.corner]?.[matchedDoor.blockedDir]);
    if (targetDir && (grid[matchedDoor.cellY]?.[matchedDoor.cellX]?.walls & WALL_BIT[targetDir]))
      return { door: matchedDoor, canOpen: false };
  }
  return { door: matchedDoor, canOpen: true };
}

// Backward-compat wrapper for places that just need the door object
function getDoorOnPassage(doors, x, y, dir, grid) {
  const r = checkDoorOnPassage(doors, x, y, dir, grid);
  return (r && r.canOpen) ? r.door : null;
}

function applyStateToGrid(grid, symbols) {
  const H = grid.length, W = grid[0]?.length || H;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (grid[y][x].type === 'symbol') { grid[y][x].type = 'path'; delete grid[y][x].symTeamId; }
  symbols.forEach(s => { if (!s.found) { grid[s.y][s.x].type = 'symbol'; grid[s.y][s.x].symTeamId = s.teamId; } });
}

function onRemoteUpdate(data) {
  // Reset durch die Lehrkraft (Session-Guard, js/game-session.js) VOR der takenTeams-Kick-Prüfung:
  // sgMarkReset leert takenTeams — sonst landete man in der Teamwahl-Schleife
  const g = seat.check(data);
  if (g === 'kicked') return;
  if (g === 'waiting') return; // ohne Guard nicht erreichbar; nichts rendern

  // Kick-Erkennung (Lehrkraft hat Team freigegeben): 'lost-seat' – nur bei
  // Array.isArray(takenTeams), alte Stände ohne das Feld lösen keinen Kick aus
  if (g === 'lost-seat') {
    handleKicked();
    return;
  }

  // Lehrkraft hat offene Frage bewertet → Ergebnis annehmen
  if (_waitingForTeacher &&
      data.activeQuestion?.id === questionContext?.question?.id &&
      data.activeQuestion.questionResult !== null &&
      data.activeQuestion.questionResult !== undefined) {
    _waitingForTeacher = false;
    remoteState = data;
    clearTimer();
    resolveQuestionResult(data.activeQuestion.questionResult);
    return;
  }

  // Veraltete Echos eigener Saves komplett ignorieren — auch NICHT rendern,
  // sonst springen Figuren/Symbole sichtbar auf den alten Stand zurück
  if (data._rev && data._rev < _lastStateRev) return;
  if (data._rev) _lastStateRev = Math.max(_lastStateRev, data._rev);

  remoteState = data;
  applyStateToGrid(localGrid, data.symbols || []);
  renderCanvas(data);
  applyState(data);
}

function handleKicked() {
  clearTimer();
  // Auch laufende Würfelanimation stoppen — deren Abschluss würde sonst
  // per postState den Kick rückgängig machen (alter State inkl. uns selbst)
  if (diceAnimId) { clearInterval(diceAnimId); diceAnimId = null; }
  document.getElementById('question-modal')?.classList.remove('active');
  GameSync.unsubscribe();
  seat.forget(gameCode);   // lab_myteam_<CODE> löschen (check() hat es bei 'lost-seat' schon getan)
  myTeamId = null;

  // Kurze Meldung, dann zurück zur Teamwahl
  showScreen('play-screen');
  const area = document.getElementById('play-area');
  if (area) area.innerHTML =
    '<div class="wait-screen">' +
      '<div class="wait-emoji">🚪</div>' +
      '<div class="wait-text">Vom Spielleiter getrennt…</div>' +
    '</div>';

  setTimeout(async () => {
    if (guardKicked) return; // Reset-Abmeldung läuft bereits
    const state = await GameSync.load(gameCode);
    if (state?.meta) {
      const r = seat.check(state);
      if (r === 'kicked') return;
      remoteState = state;
      if (r === 'waiting') showWaitStart();
      else showTeamSelect(state);
      // Wieder abonnieren (wie nach joinGame): sonst sieht der Gekickte
      // weder neu belegte Teams noch den Spielstart / einen Reset
      GameSync.subscribe(gameCode, onLobbyUpdate);
    }
    else showScreen('join-screen');
  }, 1500);
}

function renderCanvas(state) {
  if (!renderer) return;
  renderer.render({
    phase: state.phase,
    teams: state.teams,
    currentTeamIdx: state.currentTeamIdx,
    allSymbols: state.symbols || [],
    doors: state.doors || [],
    _validFree: new Set(), _validDoor: new Set(), _validSym: new Set()
  });
}

// ── Hauptzustand anwenden ─────────────────────────────────────────
function applyState(state) {
  if (!state) return;
  remoteState = state;
  const team = state.teams?.[state.currentTeamIdx];
  const myTeam = state.teams?.[myTeamId];
  const isMyTurn = state.currentTeamIdx === myTeamId;

  // Header: welche Gruppe bin ich, wer ist dran
  const myEl = document.getElementById('my-team-display');
  if (myEl && myTeam) { myEl.textContent = `${myTeam.emoji} ${myTeam.name}`; myEl.style.background = myTeam.color; }

  updateSymbolBar(state);

  if (state.phase === 'finished') { showFinished(state); return; }

  if (!isMyTurn) {
    const aq = state.activeQuestion;
    if (aq && aq.questionResult === null) {
      showSpectatorQuestion(aq, state.teams[aq.teamIdx]);
    } else if (aq && aq.questionResult !== null && aq.questionResult !== undefined) {
      showSpectatorResult(aq, state.teams[aq.teamIdx]);
    } else {
      showWaiting(team);
    }
    return;
  }

  // Mein Zug!
  if (state.phase === 'rolling') {
    showRolling(state);
  } else if (state.phase === 'direction') {
    showDirectionLocal(state);
  } else if (state.phase === 'question') {
    // Modal ist lokal offen; nach F5 / neuem Beitritt öffnet es restoreQuestion()
  }
}

function updateSymbolBar(state) {
  const bar = document.getElementById('my-sym-bar'); if (!bar) return;
  const myTeam = state.teams?.[myTeamId]; if (!myTeam) return;
  bar.innerHTML = '';
  (state.symbols || []).filter(s => s.teamId === myTeamId).forEach(s => {
    const span = document.createElement('span');
    span.className = 'my-sym-dot' + (s.found ? ' found' : '');
    span.textContent = s.found ? myTeam.symbolIcon : '○';
    span.style.color = myTeam.color;
    bar.appendChild(span);
  });
}

// ── Warten ────────────────────────────────────────────────────────
function showWaiting(currentTeam) {
  const area = document.getElementById('play-area');
  area.innerHTML = `
    <div class="wait-screen">
      <div class="wait-emoji">${currentTeam?.emoji || '⏳'}</div>
      <div class="wait-text">${_escHtml(currentTeam?.name || '?')} ist dran…</div>
    </div>`;
}

// ── Würfeln ───────────────────────────────────────────────────────
function showRolling(state) {
  const area = document.getElementById('play-area');
  const myTeam = state.teams[myTeamId];
  area.innerHTML = `
    <div class="turn-screen">
      <div class="turn-title">Dein Zug, ${_escHtml(myTeam.name)}!</div>
      <div class="dice-pair">
        <div class="dice-display" id="dice-1">🎲</div>
        <div class="dice-display" id="dice-2">🎲</div>
      </div>
      <button class="btn-action btn-roll" id="btn-roll-play" onclick="rollDice()">Würfeln</button>
    </div>`;
}

function rollDice() {
  const btn = document.getElementById('btn-roll-play'); if (btn) btn.disabled = true;
  const d1el = document.getElementById('dice-1');
  const d2el = document.getElementById('dice-2');
  const pair = document.querySelector('.dice-pair');
  if (!pair) return;
  pair.classList.add('rolling');
  let frames = 0;
  diceAnimId = setInterval(() => {
    frames++;
    if (d1el) d1el.textContent = DICE_CHARS[Math.floor(Math.random() * 6)];
    if (d2el) d2el.textContent = DICE_CHARS[Math.floor(Math.random() * 6)];
    if (frames >= 20) {
      clearInterval(diceAnimId); diceAnimId = null;
      pair.classList.remove('rolling');
      const r1 = Math.floor(Math.random() * 6) + 1;
      const r2 = Math.floor(Math.random() * 6) + 1;
      if (d1el) d1el.textContent = DICE_CHARS[r1 - 1];
      if (d2el) d2el.textContent = DICE_CHARS[r2 - 1];

      const newState = JSON.parse(JSON.stringify(remoteState));
      newState.diceValue = r1 + r2;
      newState.diceValues = [r1, r2];
      newState.stepsRemaining = r1 + r2;
      newState.phase = 'direction';
      postState(newState);
      showDirectionLocal(newState);
    }
  }, 70);
}

// ── Richtung wählen ───────────────────────────────────────────────
function showDirectionLocal(state) {
  const area = document.getElementById('play-area');
  const myTeam = state.teams[myTeamId];
  const movesLeft = state.stepsRemaining;
  const validDirs = computeValidDirections(state);

  const mkBtn = (dir, arrow) => validDirs[dir]
    ? `<button class="dir-btn dir-free" onclick="chooseDirection('${dir}')">${arrow}</button>`
    : `<button class="dir-btn" disabled>${arrow}</button>`;

  const dv = state.diceValues;
  const diceStr = dv ? (DICE_CHARS[dv[0]-1] + ' ' + DICE_CHARS[dv[1]-1]) : DICE_CHARS[(state.diceValue||1)-1];

  area.innerHTML = `
    <div class="move-screen">
      <div class="steps-indicator">
        <span class="dice-val">${diceStr}</span>
        <span class="steps-left">${movesLeft} Zug${movesLeft !== 1 ? 'züge' : ''}</span>
      </div>
      <div class="dir-grid">
        <div class="dir-row">${mkBtn('n','▲')}</div>
        <div class="dir-row">${mkBtn('w','◀')}<span class="dir-center">${myTeam.emoji}</span>${mkBtn('e','▶')}</div>
        <div class="dir-row">${mkBtn('s','▼')}</div>
      </div>
      <button class="btn-action btn-skip" onclick="skipTurn()">Zug beenden</button>
    </div>`;
}

function computeValidDirections(state) {
  if (!localGrid) return {};
  const { x, y } = state.teams[myTeamId];
  const valid = {};
  for (const [key, d] of Object.entries(DMAP)) {
    if (localGrid[y][x].walls & d.wall) continue;  // wall blocks
    const dc = checkDoorOnPassage(state.doors, x, y, key, localGrid);
    if (dc && !dc.canOpen) continue;  // door stuck from this side
    valid[key] = true;
  }
  return valid;
}

function advanceInDirection(dir, state) {
  const d = DMAP[dir];
  let cx = state.teams[myTeamId].x;
  let cy = state.teams[myTeamId].y;
  const fromWall = d.opp;
  const W = localGrid[0]?.length || 16;
  const H = localGrid.length || 16;
  const allSymMode = state.config?.allSymbols;

  while (true) {
    if (localGrid[cy][cx].walls & d.wall) break;
    const nx = cx + d.dx, ny = cy + d.dy;
    if (nx < 0 || nx >= W || ny < 0 || ny >= H) break;

    const doorCheck = checkDoorOnPassage(state.doors, cx, cy, dir, localGrid);
    if (doorCheck) {
      if (!doorCheck.canOpen) break; // stuck door → acts as wall
      return { stop: 'door', teamX: cx, teamY: cy, doorX: nx, doorY: ny, door: doorCheck.door };
    }

    const cell = localGrid[ny][nx];
    if (cell.type === 'symbol' && (allSymMode || cell.symTeamId === myTeamId)) {
      const sym = (state.symbols || []).find(s => s.x === nx && s.y === ny && !s.found);
      if (sym) return { stop: 'symbol', teamX: cx, teamY: cy, symX: nx, symY: ny, sym };
    }

    cx = nx; cy = ny;

    let exits = 0;
    for (const d2 of Object.values(DMAP)) {
      if (d2.wall === fromWall) continue;
      if (!(localGrid[cy][cx].walls & d2.wall)) exits++;
    }
    if (exits !== 1) break;
  }
  return { stop: 'moved', teamX: cx, teamY: cy };
}

function chooseDirection(dir) {
  if (!remoteState || remoteState.phase !== 'direction') return;
  if (!computeValidDirections(remoteState)[dir]) return;

  const res = advanceInDirection(dir, remoteState);
  const newState = JSON.parse(JSON.stringify(remoteState));
  newState.teams[myTeamId].x = res.teamX;
  newState.teams[myTeamId].y = res.teamY;

  if (res.stop === 'door') {
    newState.stepsRemaining = 0;
    newState.phase = 'question';
    postState(newState);
    renderCanvas(newState);
    questionContext = { type: 'door', target: { x: res.doorX, y: res.doorY }, door: res.door };
    showQuestionModal();
    return;
  }

  if (res.stop === 'symbol') {
    newState.stepsRemaining = 0;
    newState.phase = 'question';
    postState(newState);
    renderCanvas(newState);
    questionContext = { type: 'symbol', target: { x: res.symX, y: res.symY }, sym: res.sym };
    showQuestionModal();
    return;
  }

  // Kreuzung oder Sackgasse erreicht
  newState.stepsRemaining--;
  if (newState.stepsRemaining <= 0) {
    newState.phase = 'rolling';
    newState.diceValue = 0;
    newState.stepsRemaining = 0;
    newState.currentTeamIdx = (newState.currentTeamIdx + 1) % newState.teams.length;
    postState(newState);
    showWaiting(newState.teams[newState.currentTeamIdx]);
  } else {
    newState.phase = 'direction';
    postState(newState);
    showDirectionLocal(newState);
  }
}

function skipTurn() {
  if (!remoteState) return;
  const newState = JSON.parse(JSON.stringify(remoteState));
  newState.activeQuestion = null;
  newState.phase = 'rolling';
  newState.diceValue = 0;
  newState.stepsRemaining = 0;
  newState.currentTeamIdx = (newState.currentTeamIdx + 1) % newState.teams.length;
  postState(newState);
  showWaiting(newState.teams[newState.currentTeamIdx]);
}

// ── Multi-Correct Hilfsfunktionen ─────────────────────────────────
function isMcCorrect(q, selectedArr) {
  const correct = (Array.isArray(q.correctIndices) && q.correctIndices.length > 0)
    ? [...q.correctIndices].sort((a,b)=>a-b) : [q.correctIndex ?? 0];
  const sel = [...selectedArr].sort((a,b)=>a-b);
  return correct.length === sel.length && correct.every((v,i) => v === sel[i]);
}
function correctSet(q) {
  return new Set((Array.isArray(q.correctIndices) && q.correctIndices.length > 0)
    ? q.correctIndices : [q.correctIndex ?? 0]);
}
function isMultiCorrect(q) {
  return Array.isArray(q.correctIndices) && q.correctIndices.length > 0;
}

// ── Frage ─────────────────────────────────────────────────────────
let _mcPending = new Set(); // aktuelle Multi-Correct Auswahl

function matchesMode(q) {
  const mode = remoteState.config?.questionMode || 'mixed';
  if (mode === 'mixed') return true;
  const isMC = (q.type === 'mc' || q.type === 'multiple_choice') && (q.options?.length > 0);
  return mode === 'mc' ? isMC : !isMC;
}

function showQuestionModal() {
  const cats = remoteState.config?.kategorien || [...activeCategories];
  const used = new Set(remoteState.usedQuestionIds || []);
  let pool = allQuestions.filter(q => cats.includes(q.kategorieId) && matchesMode(q) && !used.has(q.id));
  if (!pool.length) {
    // Alle Fragen der Auswahl gespielt → neue Runde: usedQuestionIds beim
    // Abschluss zurücksetzen (sonst zufällige Wiederholungen ohne Zyklus)
    pool = allQuestions.filter(q => cats.includes(q.kategorieId) && matchesMode(q));
    questionContext.resetUsed = true;
  }
  if (!pool.length) { resolveQuestionResult(false); return; }
  const q = pool[Math.floor(Math.random() * pool.length)];
  questionContext.question = q;
  const isMC = renderQuestion(q);

  const newState = JSON.parse(JSON.stringify(remoteState));
  newState.activeQuestion = {
    id: q.id, question: q.question,
    teamIdx: myTeamId, contextType: questionContext.type,
    target: Object.assign({}, questionContext.target),
    questionResult: null, needsTeacherEval: !isMC
  };
  if (isMC) {
    const correctOpts = isMultiCorrect(q)
      ? q.correctIndices.map(i => q.options[i])
      : [q.options[q.correctIndex ?? 0]];
    Object.assign(newState.activeQuestion, { options: q.options, correctOptions: correctOpts, answer: correctOpts.join(', ') });
  } else {
    newState.activeQuestion.answer = q.answer || q.hint || '';
  }
  postState(newState);
  try { sessionStorage.removeItem('lab_qstart_' + gameCode); } catch {}   // neue Frage: volle Zeit
  startQuestionTimer(q);
}

// Restzeit statt voller Zeit, wenn die Seite während der Frage neu geladen wurde
function startQuestionTimer(q) {
  startTimer(remoteState.config?.timerSeconds || 0, gsElapsedSec('lab_qstart_' + gameCode, q.id));
}

// Nach F5 (oder neuem Beitritt) mitten in der eigenen Frage: dieselbe Frage wieder zeigen,
// ohne neu auszuwählen oder zu speichern. Nur beim Start der Spielansicht aufrufen.
function restoreQuestion(state) {
  if (state.phase !== 'question' || state.currentTeamIdx !== myTeamId) return;
  const aq = state.activeQuestion;
  const q = aq && allQuestions.find(x => x.id === aq.id);
  if (!q || !aq.target) {
    // Frage nicht (mehr) bekannt: der Zug darf trotzdem nicht stehen bleiben
    document.getElementById('play-area').innerHTML = `
      <div class="wait-screen">
        <div class="wait-text">Die offene Frage konnte nicht geladen werden.</div>
        <button class="btn-action btn-skip" onclick="skipTurn()">Zug beenden</button>
      </div>`;
    return;
  }
  questionContext = { type: aq.contextType, target: aq.target, question: q,
    resetUsed: (state.usedQuestionIds || []).includes(q.id) };
  renderQuestion(q);
  if (aq.questionResult === true || aq.questionResult === false) resolveQuestionResult(aq.questionResult);
  else startQuestionTimer(q);
}

// Fragefenster aufbauen und öffnen (nur Anzeige) → true bei Multiple Choice
function renderQuestion(q) {
  const modal = document.getElementById('question-modal');
  document.getElementById('q-cat-name').textContent = q.kategorieName?.split(' › ').pop() || '';
  const diffEl = document.getElementById('q-difficulty');
  diffEl.textContent = q.schwierigkeit || ''; diffEl.className = 'modal-difficulty diff-' + (q.schwierigkeit || '');

  const trigger = document.getElementById('q-trigger-type');
  const myTeam = remoteState.teams[myTeamId];
  if (questionContext.type === 'door') { trigger.textContent = '🔒 Tür öffnen'; trigger.className = 'modal-trigger trigger-door'; }
  else { trigger.textContent = `${myTeam.symbolIcon} Symbol einsammeln`; trigger.className = 'modal-trigger trigger-symbol'; }

  document.getElementById('q-text').innerHTML = renderRichContent(q.question);
  document.getElementById('q-result').textContent = '';
  document.getElementById('q-result').className = 'modal-result';
  document.getElementById('q-result').style.display = 'none';
  document.getElementById('q-continue').style.display = 'none';

  const optEl = document.getElementById('q-options');
  const openSec = document.getElementById('q-open-section');

  const prevWait = document.getElementById('q-teacher-wait');
  if (prevWait) prevWait.remove();

  const isMC = q.type === 'multiple_choice' && q.options?.length > 0;
  _waitingForTeacher = !isMC;

  if (isMC) {
    // MC: Spieler antwortet selbst (Tür und Symbol)
    optEl.style.display = ''; openSec.style.display = 'none'; optEl.innerHTML = '';

    if (isMultiCorrect(q)) {
      _mcPending = new Set();
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'answer-btn';
        btn.innerHTML = renderRichContent(opt);
        btn.dataset.idx = i;
        btn.onclick = () => {
          if (btn.disabled) return;
          if (_mcPending.has(i)) { _mcPending.delete(i); btn.classList.remove('mc-selected'); }
          else { _mcPending.add(i); btn.classList.add('mc-selected'); }
          const confirmBtn = document.getElementById('q-mc-confirm');
          if (confirmBtn) confirmBtn.disabled = _mcPending.size === 0;
        };
        optEl.appendChild(btn);
      });
      const hint = document.createElement('div');
      hint.className = 'mc-multi-hint';
      hint.textContent = 'Mehrere Antworten möglich – alle auswählen und bestätigen.';
      optEl.appendChild(hint);
      const confirmBtn = document.createElement('button');
      confirmBtn.id = 'q-mc-confirm';
      confirmBtn.className = 'answer-btn mc-confirm-btn';
      confirmBtn.textContent = '✓ Bestätigen';
      confirmBtn.disabled = true;
      confirmBtn.onclick = () => resolveMultiChoice();
      optEl.appendChild(confirmBtn);
    } else {
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button'); btn.className = 'answer-btn'; btn.innerHTML = renderRichContent(opt);
        btn.onclick = () => resolveChoice(i); optEl.appendChild(btn);
      });
    }
  } else {
    // Offen: Lehrkraft bewertet — Timer ist Bedenkzeit, danach wartet Schüler
    optEl.style.display = 'none'; openSec.style.display = '';
    document.getElementById('q-open-answer').style.display = 'none';
    document.getElementById('q-show-answer').style.display = 'none';
    document.getElementById('q-open-actions').style.display = 'none';

    const waitEl = document.createElement('div');
    waitEl.id = 'q-teacher-wait';
    waitEl.className = 'teacher-wait-msg';
    waitEl.style.display = 'none';
    waitEl.textContent = '⏳ Warte auf Spielleiter…';
    openSec.appendChild(waitEl);
  }

  modal.classList.add('active');
  return isMC;
}

function resolveChoice(idx) {
  clearTimer();
  const q = questionContext.question;
  const correct = idx === (q.correctIndex ?? 0);
  const cs = correctSet(q);
  document.querySelectorAll('#q-options .answer-btn').forEach((btn, i) => {
    btn.disabled = true;
    if (cs.has(i)) btn.classList.add('correct');
    else if (i === idx && !correct) btn.classList.add('wrong');
  });
  resolveQuestionResult(correct);
}

function resolveMultiChoice() {
  clearTimer();
  const q = questionContext.question;
  const selected = [..._mcPending];
  const correct = isMcCorrect(q, selected);
  const cs = correctSet(q);
  document.querySelectorAll('#q-options .answer-btn').forEach((btn, i) => {
    btn.disabled = true;
    if (btn.id === 'q-mc-confirm') { btn.style.display = 'none'; return; }
    btn.classList.remove('mc-selected');
    if (cs.has(i)) btn.classList.add('correct');
    else if (selected.includes(i)) btn.classList.add('wrong');
  });
  const hint = document.querySelector('#q-options .mc-multi-hint');
  if (hint) hint.style.display = 'none';
  resolveQuestionResult(correct);
}

function showOpenAnswer() {
  document.getElementById('q-open-answer').style.display = '';
  document.getElementById('q-show-answer').style.display = 'none';
  document.getElementById('q-open-actions').style.display = 'flex';
}

function resolveOpen(correct) { clearTimer(); resolveQuestionResult(correct); }

function resolveQuestionResult(correct) {
  _waitingForTeacher = false;
  const ctx = questionContext;
  const resultEl = document.getElementById('q-result');
  const myTeam = remoteState.teams[myTeamId];

  document.querySelectorAll('.answer-btn').forEach(b => b.disabled = true);
  document.getElementById('q-open-actions').style.display = 'none';
  const waitEl = document.getElementById('q-teacher-wait');
  if (waitEl) waitEl.style.display = 'none';

  if (correct) {
    resultEl.className = 'modal-result result-correct';
    if (ctx.type === 'door') resultEl.textContent = '✓ Richtig! Die Tür öffnet sich!';
    else resultEl.textContent = `✓ Richtig! ${myTeam.symbolIcon} Symbol eingesammelt! +10`;
  } else {
    resultEl.textContent = '✗ Leider falsch.'; resultEl.className = 'modal-result result-wrong';
  }
  resultEl.style.display = 'block';
  document.getElementById('q-continue').style.display = 'block';

  // MC-Fragen: Ergebnis für Lehrkraft + Tafelmodus veröffentlichen
  if (remoteState?.activeQuestion?.needsTeacherEval === false &&
      remoteState.activeQuestion.questionResult === null) {
    const resState = JSON.parse(JSON.stringify(remoteState));
    resState.activeQuestion.questionResult = correct;
    postState(resState);
  }
}

function continueAfterQuestion() {
  clearTimer();
  document.getElementById('question-modal').classList.remove('active');

  const ctx = questionContext;
  questionContext = null;
  const wasCorrect = document.getElementById('q-result').classList.contains('result-correct');

  const newState = JSON.parse(JSON.stringify(remoteState));
  newState.activeQuestion = null;
  const used = ctx.resetUsed ? new Set() : new Set(newState.usedQuestionIds || []);
  if (ctx.question) used.add(ctx.question.id);
  newState.usedQuestionIds = [...used];

  let isDoorPass = false;

  if (ctx.type === 'door' && wasCorrect) {
    // Tür bleibt bei angle=0 — schließt sich optisch hinter dem Team
    newState.teams[myTeamId].x = ctx.target.x;
    newState.teams[myTeamId].y = ctx.target.y;
    isDoorPass = true;
  } else if (ctx.type === 'symbol' && wasCorrect) {
    const sym = newState.symbols.find(s => s.x === ctx.target.x && s.y === ctx.target.y && !s.found);
    if (sym) { sym.found = true; sym.foundBy = myTeamId; }
    newState.teams[myTeamId].score += 10;
    newState.teams[myTeamId].symbolsFound++;
    newState.teams[myTeamId].x = ctx.target.x;
    newState.teams[myTeamId].y = ctx.target.y;

    if (newState.teams[myTeamId].symbolsFound >= (newState.config?.symbolsPerTeam || 7)) {
      newState.teams[myTeamId].score += 50;
      newState.phase = 'finished';
      postState(newState);
      showFinished(newState);
      return;
    }
  }

  newState.phase = 'rolling';
  newState.diceValue = 0;
  newState.stepsRemaining = 0;
  newState.currentTeamIdx = (newState.currentTeamIdx + 1) % newState.teams.length;

  applyStateToGrid(localGrid, newState.symbols || []);
  postState(newState);

  function doAdvance() {
    renderCanvas(newState);
    if (newState.currentTeamIdx !== myTeamId) {
      showWaiting(newState.teams[newState.currentTeamIdx]);
    } else {
      applyState(newState);
    }
  }

  // Tür-Animation: verschwinden → Team bewegt sich durch → auftauchen
  if (isDoorPass && renderer && ctx.door) {
    const animTeams = (remoteState.teams || []).map(t => ({...t}));
    const animDoor  = (remoteState.doors  || []).find(d => d.id === ctx.door.id);
    const animRS = {
      phase: remoteState.phase,
      teams: animTeams,
      currentTeamIdx: remoteState.currentTeamIdx,
      allSymbols: newState.symbols || [],
      doors: remoteState.doors,
      _validFree: new Set(), _validDoor: new Set(), _validSym: new Set()
    };
    renderer.render(animRS);

    const fromX = animTeams[myTeamId].x;
    const fromY = animTeams[myTeamId].y;

    // 1. Tür verschwindet (200ms)
    renderer.animateDoorAlpha(animDoor, 0, 200, () => {
      // 2. Team bewegt sich durch (250ms)
      renderer.animateMove(myTeamId, fromX, fromY, ctx.target.x, ctx.target.y, () => {
        // 3. Tür taucht hinter dem Team auf (350ms)
        renderer.animateDoorAlpha(animDoor, 1, 350, doAdvance);
      });
    });
    return;
  }

  doAdvance();
}

// ── Spielende ─────────────────────────────────────────────────────
function showFinished(state) {
  const sorted = [...state.teams].sort((a, b) => b.symbolsFound - a.symbolsFound || b.score - a.score);
  const winner = sorted[0];
  const myTeam = state.teams[myTeamId];
  const isWinner = winner.id === myTeamId;

  const area = document.getElementById('play-area');
  area.innerHTML = `
    <div class="finished-screen">
      <div class="finished-trophy">${isWinner ? '🏆' : '🎖️'}</div>
      <div class="finished-title">${isWinner ? 'Ihr habt gewonnen!' : _escHtml(winner.name) + ' hat gewonnen!'}</div>
      <div class="finished-my-score">${myTeam.emoji} ${_escHtml(myTeam.name)}: ${myTeam.symbolsFound} Symbole · ${myTeam.score} Pkt</div>
      <div class="finished-ranking">${sorted.map((t,i) => `<div class="rank-row ${t.id===myTeamId?'rank-me':''}">${i+1}. ${t.emoji} ${_escHtml(t.name)} — ${t.symbolsFound} Symbole</div>`).join('')}</div>
      <button class="btn-action" onclick="location.href='play.html'">Neues Spiel</button>
    </div>`;
}

// ── Timer ─────────────────────────────────────────────────────────
function startTimer(seconds, elapsed) {
  clearTimer();
  const bar = document.getElementById('q-timer-bar'), txt = document.getElementById('q-timer-text');
  if (!seconds) { if (bar) bar.style.width = '0%'; return; }
  let rem = Math.max(1, seconds - (elapsed || 0));
  if (bar) bar.style.width = (rem / seconds * 100) + '%';
  if (txt) txt.textContent = rem + 's';
  timerInterval = setInterval(() => {
    rem--;
    if (bar) bar.style.width = Math.max(0, rem / seconds * 100) + '%';
    if (txt) txt.textContent = rem > 0 ? rem + 's' : '';
    if (rem <= 0) {
      clearTimer();
      const q = questionContext?.question;
      const isMC = q && (q.type === 'multiple_choice') && q.options?.length > 0;
      if (isMC) {
        // MC: Zeit abgelaufen → automatisch als falsch werten
        resolveQuestionResult(false);
      } else {
        // Offene Frage: Bedenkzeit vorbei → auf Lehrkraft warten
        const waitEl = document.getElementById('q-teacher-wait');
        if (waitEl) waitEl.style.display = '';
        if (txt) txt.textContent = '⏰';
      }
    }
  }, 1000);
}
function clearTimer() { if (timerInterval) { clearInterval(timerInterval); timerInterval = null; } const b = document.getElementById('q-timer-bar'); if (b) b.style.width = '0%'; }

// ── State posten ──────────────────────────────────────────────────
function postState(newState) {
  if (myTeamId === null) return; // gekickt → nichts mehr schreiben
  delete newState._rev; // Server vergibt _rev selbst (storedRev+1)
  remoteState = newState;
  applyStateToGrid(localGrid, newState.symbols || []);
  renderCanvas(newState);
  // _lastStateRev erst aus der BESTÄTIGTEN Server-Antwort übernehmen —
  // ein lokaler Vor-Inkrement würde bei fehlgeschlagenem POST (WLAN!)
  // alle künftigen fremden Updates als "veraltetes Echo" verwerfen.
  GameSync.save(gameCode, newState).then(j => {
    if (j && j.rev) _lastStateRev = Math.max(_lastStateRev, j.rev);
  });
}

// ── Zuschauer-Fragenansicht ───────────────────────────────────────
function showSpectatorQuestion(aq, activeTeam) {
  const area = document.getElementById('play-area');
  const contextIcon = aq.contextType === 'door' ? '🔒' : '🔮';
  const contextLabel = aq.contextType === 'door' ? 'Tür öffnen' : 'Symbol einsammeln';
  area.innerHTML = `
    <div class="spec-q-screen">
      <div class="spec-q-team">${activeTeam?.emoji || ''} ${_escHtml(activeTeam?.name || '')}</div>
      <div class="spec-q-context">${contextIcon} ${contextLabel}</div>
      <div class="spec-q-text">${_escHtml(aq.question)}</div>
      <div class="spec-q-wait">${aq.needsTeacherEval ? '⏳ Lehrkraft bewertet…' : '⏳ Team beantwortet…'}</div>
    </div>`;
}

function showSpectatorResult(aq, activeTeam) {
  const area = document.getElementById('play-area');
  const correct = aq.questionResult;
  area.innerHTML = `
    <div class="spec-q-screen">
      <div class="spec-q-team">${activeTeam?.emoji || ''} ${_escHtml(activeTeam?.name || '')}</div>
      <div class="spec-q-text">${_escHtml(aq.question)}</div>
      <div class="spec-q-result ${correct ? 'spec-correct' : 'spec-wrong'}">
        ${correct ? '✓ Richtig!' : '✗ Falsch!'}
      </div>
    </div>`;
}

function _escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Helper ────────────────────────────────────────────────────────
function showScreen(id) { document.querySelectorAll('.play-screen').forEach(s => s.classList.remove('active')); document.getElementById(id)?.classList.add('active'); }
