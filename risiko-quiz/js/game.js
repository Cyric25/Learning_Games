// game.js – Spiellogik Risiko-Quiz

const TIMER_CIRCUMFERENCE = 326.73; // 2 * Math.PI * 52 (SVG-Kreisring r=52)

// ── Multi-Correct MC Hilfsfunktionen ─────────────────────────────
// Gibt true zurück wenn alle gewählten Indizes korrekt und vollständig sind
function isMcCorrect(q, selectedArr) {
  const correct = (Array.isArray(q.correctIndices) && q.correctIndices.length > 0)
    ? [...q.correctIndices].sort((a, b) => a - b)
    : [q.correctIndex ?? 0];
  const sel = [...selectedArr].sort((a, b) => a - b);
  return correct.length === sel.length && correct.every((v, i) => v === sel[i]);
}

// Gibt Set der korrekten Indizes zurück
function correctSet(q) {
  return new Set((Array.isArray(q.correctIndices) && q.correctIndices.length > 0)
    ? q.correctIndices : [q.correctIndex ?? 0]);
}

let gameData = null;
let timerInterval = null;
let timerRemaining = 0;
let currentQuestionId = null;
let currentSlot = null;
let modalResolved = false;
let selectedMcIndex = null;   // Single-MC: aktuell gewählter Index (für Rückwärtskompatibilität)
let selectedMcArr   = [];     // Multi-MC: gewählte Indizes (Array)
let pendingSlots = [];
let selectedTeamIds = [];    // für Team-Select-Screen

const slotSourceCollapsed = new Map(); // catId → bool

// Klau-Modus
let stealPhase = false;
let stealTeamsRemaining = [];  // gemeldete Team-IDs in Meldereihenfolge, die noch antworten dürfen
let stealTriedTeams = [];      // in dieser Übernahme schon gewertete Teams
const STEAL_PENALTY = 100;     // „Weiß nicht" und falsche Übernahme kosten fest 100 Punkte
let stealCurrentTeamId = null; // Team das gerade antwortet
let stealOriginalTeamId = null;

// Zeitablauf-Flag: offene Frage → Antwort nie anzeigen
let openQuestionTimerExpired = false;

// Zell-Auswahl durch Schüler (polling zwischen Fragen)
let cellActionInterval = null;
let handledCellAction = null;   // zuletzt verarbeitete pendingCellAction (JSON) → beim Speichern löschen
let endScreenTimer = null;      // verzögerter Endbildschirm nach der letzten Frage

// Team-Action-Poll (für view.html Interaktivität)
let teamActionPollInterval = null;
let sseSubscription = null;

// ── Game-Code Anzeige ─────────────────────────────────────────
function updateGameCodeDisplays() {
  const code = StorageManager.getGameCode();
  if (!code) return;
  // Slot-Screen
  const slotEl = document.getElementById('slot-game-code');
  const slotVal = document.getElementById('slot-code-value');
  if (slotEl && slotVal) { slotVal.textContent = code; slotEl.style.display = ''; }
  // Team-Screen
  const tsEl = document.getElementById('ts-game-code');
  const tsVal = document.getElementById('ts-code-value');
  if (tsEl && tsVal) { tsVal.textContent = code; tsEl.style.display = ''; }
  // Header
  const headerEl = document.getElementById('header-game-code');
  if (headerEl) { headerEl.textContent = '🎮 ' + code; headerEl.style.display = ''; }
  // Tafelansicht: view.html direkt im Zuschauer-/Tafelmodus
  const boardBtn = document.getElementById('btn-board-view');
  if (boardBtn) { boardBtn.href = 'view.html?code=' + encodeURIComponent(code) + '&tafel=1'; boardBtn.style.display = ''; }
}

function copyCode(el) {
  const code = StorageManager.getGameCode();
  if (!code) return;
  // navigator.clipboard existiert nur in Secure Contexts (HTTPS/localhost)
  if (!navigator.clipboard || !navigator.clipboard.writeText) {
    const orig = el.textContent;
    el.textContent = code + ' (bitte notieren)';
    setTimeout(() => { el.textContent = orig; }, 2000);
    return;
  }
  navigator.clipboard.writeText(code).then(() => {
    const orig = el.textContent;
    el.textContent = '✓ Kopiert!';
    setTimeout(() => { el.textContent = orig; }, 1200);
  }).catch(() => {});
}

// ── Init ─────────────────────────────────────────────────────
async function init() {
  // Nur URL-Parameter lädt ein Spiel direkt — sonst immer Join-Screen
  const urlCode = new URLSearchParams(window.location.search).get('code');

  if (!urlCode) {
    // URL säubern (falls ?code= durch History noch drin war)
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    showJoinScreen();
    // Lehrer-Reentry: Nach F5/Crash wäre das laufende Spiel sonst verloren
    // (joinGame() führt immer zur Schüleransicht). Gemerkten Code prüfen
    // und einen "Fortsetzen"-Button anbieten.
    offerTeacherResume();
    return;
  }

  // Code aus URL entfernen damit Zurück-Navigation sauber ist
  window.history.replaceState({}, '', window.location.pathname);
  await loadGame(urlCode.toUpperCase());
}

const TEACHER_CODE_KEY = 'rq_last_teacher_code';

// Prüft, ob ein gemerktes Spielleiter-Spiel noch existiert, und zeigt dann
// den "Fortsetzen"-Button im Join-Screen
async function offerTeacherResume() {
  let code = null;
  try { code = localStorage.getItem(TEACHER_CODE_KEY); } catch { }
  if (!code || !/^[A-Z0-9]{4,6}$/.test(code)) return;
  try {
    StorageManager.setGameCode(code);
    const gs = await StorageManager.loadGameState();
    StorageManager.setGameCode(null);
    if (!gs || !gs.meta || gs.status === 'finished') {
      try { localStorage.removeItem(TEACHER_CODE_KEY); } catch { }
      return;
    }
    const btn = document.getElementById('btn-resume-teacher');
    if (btn) {
      btn.textContent = '▶ Spiel ' + code + ' als Spielleiter fortsetzen';
      btn.style.display = '';
    }
  } catch {
    StorageManager.setGameCode(null);
  }
}

async function resumeTeacherGame() {
  let code = null;
  try { code = localStorage.getItem(TEACHER_CODE_KEY); } catch { }
  if (!code) return;
  document.getElementById('join-screen').style.display = 'none';
  await loadGame(code);
}

function showJoinScreen() {
  // Alle anderen Screens verstecken
  document.getElementById('setup-screen').classList.remove('open');
  document.getElementById('slot-screen').style.display = 'none';
  document.getElementById('team-select-screen').style.display = 'none';
  var h = document.getElementById('header'); if (h) h.style.display = 'none';
  var m = document.getElementById('main'); if (m) m.style.display = 'none';
  // Join-Screen anzeigen
  document.getElementById('join-screen').style.display = 'flex';
}

async function joinGame() {
  const input = document.getElementById('join-code');
  const code = input.value.trim().toUpperCase();
  const errorEl = document.getElementById('join-error');

  if (!code || code.length < 4) {
    errorEl.textContent = 'Bitte einen 4-stelligen Code eingeben.';
    errorEl.style.display = '';
    return;
  }

  errorEl.style.display = 'none';
  StorageManager.setGameCode(code);

  try {
    const gs = await StorageManager.loadGameState();
    if (!gs || !gs.meta) {
      errorEl.textContent = 'Spiel "' + code + '" nicht gefunden.';
      errorEl.style.display = '';
      StorageManager.setGameCode(null);
      return;
    }
  } catch {
    errorEl.textContent = 'Verbindungsfehler. Bitte erneut versuchen.';
    errorEl.style.display = '';
    StorageManager.setGameCode(null);
    return;
  }

  // Spieler/Tafelmodus → view.html (dort Team-Auswahl)
  window.location.href = 'view.html?code=' + code;
}

async function createNewGame() {
  const errorEl = document.getElementById('join-error');
  errorEl.style.display = 'none';
  try {
    const gameCode = await GameModel.generateUniqueGameCode();
    const game = GameModel.createGame({ gameCode });
    StorageManager.setGameCode(gameCode);
    try { localStorage.setItem(TEACHER_CODE_KEY, gameCode); } catch { }
    await StorageManager.saveGameState(game);
    document.getElementById('join-screen').style.display = 'none';

    // Fragen laden und direkt mit dem erstellten Spiel arbeiten (nicht nochmal vom Server laden)
    const qb = await StorageManager.loadQuestions();
    gameData = { ...game, categories: GameModel.normalizePlayableQuestions(qb.categories) };
    updateGameCodeDisplays();

    if (gameData.categories.length === 0) {
      showSetupScreen('Keine Fragen vorhanden. Bitte zuerst Fragen anlegen.');
      return;
    }
    showSlotScreen();
  } catch (err) {
    console.error('createNewGame error:', err);
    errorEl.textContent = 'Fehler: ' + (err.message || err);
    errorEl.style.display = '';
  }
}

// known: bereits geladener Spielstand (Übernahme nach fremdem Reset), sonst vom Server
async function loadGame(code, known) {
  StorageManager.setGameCode(code);
  // Für Lehrer-Reentry nach Reload merken (init() entfernt ?code= aus der URL)
  try { localStorage.setItem(TEACHER_CODE_KEY, code); } catch { }

  const [qb, gs] = await Promise.all([
    StorageManager.loadQuestions(),
    known || StorageManager.loadGameState()
  ]);

  const state = gs || GameModel.createGame({ gameCode: code });
  if (!state.session) GameModel.resetSession(state);
  // Offene Zellenwahl nicht übernehmen: sie kommt immer frisch vom Server (startCellActionPoll)
  delete state.pendingCellAction;
  // Merge: categories aus questions.json + state aus gamestate.json
  gameData = { ...state, categories: GameModel.normalizePlayableQuestions(qb.categories) };

  // Absicherung: Alte Spiele ohne Standard-Teams → nachträglich erzeugen
  if (!gameData.teams || gameData.teams.length === 0) {
    const fresh = GameModel.createGame({ gameCode: code });
    gameData.teams = fresh.teams;
    gameData.activeTeamIds = fresh.activeTeamIds;
  }

  updateGameCodeDisplays();

  if (gameData.categories.length === 0) {
    showSetupScreen('Keine Fragen vorhanden. Bitte zuerst Fragen anlegen.');
    return;
  }

  // Im Setup-Status direkt zur Konfiguration (Slots → Teams), keine Validierung nötig
  if (gameData.status === 'setup') {
    if (!gameData.boardSlots || gameData.boardSlots.length === 0) {
      showSlotScreen();
    } else {
      showTeamSelectScreen();
    }
    return;
  }

  const v = GameModel.validate(gameData);
  if (v.errors.length) {
    showSetupScreen('Spiel unvollständig: ' + v.errors[0]);
    return;
  }

  // Reload während offener Frage: hängengebliebene liveQuestion verwerfen,
  // sonst zeigen alle Schülergeräte dauerhaft das Frage-Overlay einer Frage,
  // die auf dem Lehrergerät nicht mehr offen ist.
  if (gameData.liveQuestion) {
    gameData.liveQuestion = null;
    autosave();
  }

  startGame();
}

function showSetupScreen(msg, canStart) {
  document.getElementById('slot-screen').style.display = 'none';
  document.getElementById('team-select-screen').style.display = 'none';
  document.getElementById('setup-screen').classList.add('open');

  if (msg) document.getElementById('setup-msg').textContent = msg;

  if (canStart) {
    document.getElementById('setup-msg').textContent =
      `Spiel bereit: "${gameData.meta.title}" – ${gameData.teams.length} Teams, ` +
      `${gameData.categories.length} Kategorien`;
    document.getElementById('btn-start-game').style.display = '';
  }

  const configBtn = document.getElementById('btn-configure-slots');
  if (configBtn) {
    configBtn.style.display = (gameData && gameData.categories.length > 0) ? '' : 'none';
  }
}

// ── Slot Screen ───────────────────────────────────────────────
function showSlotScreen() {
  pendingSlots = [...(gameData.boardSlots || [])];
  document.getElementById('setup-screen').classList.remove('open');
  document.getElementById('team-select-screen').style.display = 'none';
  document.getElementById('slot-screen').style.display = 'flex';
  renderSlotSourceList();
  renderSlotSelectedList();
}

function renderSlotSourceList() {
  const list = document.getElementById('slot-source-list');
  list.innerHTML = '';

  if (!gameData.categories || gameData.categories.length === 0) {
    list.innerHTML = '<p style="color:var(--text-secondary);">Keine Kategorien vorhanden.</p>';
    return;
  }

  gameData.categories.forEach(cat => {
    // Standard: eingeklappt; wird beim ersten Klick aufgeklappt
    const collapsed = slotSourceCollapsed.has(cat.id) ? slotSourceCollapsed.get(cat.id) : true;

    // Category accordion header (entire header is clickable)
    const header = document.createElement('div');
    header.className = 'slot-cat-header' + (collapsed ? ' collapsed' : '');
    header.innerHTML = `
      <span class="slot-cat-chevron">▼</span>
      <span class="slot-cat-label">${escHtml(cat.name)}</span>
    `;
    header.addEventListener('click', () => {
      slotSourceCollapsed.set(cat.id, !collapsed);
      renderSlotSourceList();
    });
    list.appendChild(header);

    if (collapsed) return;

    const tree = document.createElement('div');
    tree.className = 'slot-tree';

    // Ebene 0: Hauptkategorie "alle"
    const catSlot = { type: 'category', categoryId: cat.id, displayName: cat.name };
    const catActive = pendingSlots.some(s => s.type === 'category' && s.categoryId === cat.id);
    tree.appendChild(makeTreeItem(catSlot, cat.name + ' (alle)', 0, catActive));

    (cat.subcategories || []).forEach(sub => {
      // Ebene 1: 1.Unterkat
      const subSlot = {
        type: 'subcategory',
        categoryId: cat.id,
        subcategoryId: sub.id,
        displayName: sub.name
      };
      const subActive = pendingSlots.some(s =>
        s.type === 'subcategory' && s.subcategoryId === sub.id
      );
      tree.appendChild(makeTreeItem(subSlot, sub.name, 1, subActive));

      // Ebene 2: 2.Unterkat
      (sub.subcategories || []).forEach(subsub => {
        const subsubSlot = {
          type: 'subsubcategory',
          categoryId: cat.id,
          subcategoryId: sub.id,
          subSubcategoryId: subsub.id,
          displayName: subsub.name
        };
        const subsubActive = pendingSlots.some(s =>
          s.type === 'subsubcategory' && s.subSubcategoryId === subsub.id
        );
        tree.appendChild(makeTreeItem(subsubSlot, subsub.name, 2, subsubActive));

        // Ebene 3: 3.Unterkat (l4)
        (subsub.subcategories || []).forEach(l4 => {
          const l4Slot = {
            type: 'l4category',
            categoryId: cat.id,
            subcategoryId: sub.id,
            subSubcategoryId: subsub.id,
            l4Id: l4.id,
            displayName: l4.name
          };
          const l4Active = pendingSlots.some(s =>
            s.type === 'l4category' && s.l4Id === l4.id
          );
          tree.appendChild(makeTreeItem(l4Slot, l4.name, 3, l4Active));
        });
      });
    });

    list.appendChild(tree);
  });
}

function makeTreeItem(slot, label, indent, active) {
  const item = document.createElement('div');
  item.className = 'slot-tree-item' + (active ? ' active' : '');
  item.dataset.indent = indent;
  item.style.setProperty('--indent', indent);
  item.innerHTML = `
    <span class="slot-tree-add">${active ? '✓' : '+'}</span>
    <span class="slot-tree-label">${escHtml(label)}</span>
  `;
  item.addEventListener('click', () => toggleSlot(slot));
  return item;
}

function toggleSlot(slot) {
  const idx = pendingSlots.findIndex(s =>
    s.type === slot.type &&
    s.categoryId === slot.categoryId &&
    (slot.type === 'category' || s.subcategoryId === slot.subcategoryId) &&
    (slot.type !== 'subsubcategory' && slot.type !== 'l4category' || s.subSubcategoryId === slot.subSubcategoryId) &&
    (slot.type !== 'l4category' || s.l4Id === slot.l4Id)
  );

  if (idx !== -1) {
    pendingSlots.splice(idx, 1);
  } else {
    if (pendingSlots.length >= 8) return;
    pendingSlots.push(slot);
  }

  renderSlotSourceList();
  renderSlotSelectedList();
}

function renderSlotSelectedList() {
  const list = document.getElementById('slot-selected-list');
  document.getElementById('slot-count').textContent = pendingSlots.length;
  const fillEl = document.getElementById('slot-progress-fill');
  if (fillEl) fillEl.style.width = Math.round(pendingSlots.length / 8 * 100) + '%';
  list.innerHTML = '';

  if (pendingSlots.length === 0) {
    list.innerHTML = '<div class="slot-empty-hint">Noch keine Spalten gewählt.</div>';
    return;
  }

  const typeLabel = { category: '(alle)', subsubcategory: '(2.UK)', l4category: '(3.UK)' };
  pendingSlots.forEach((slot, idx) => {
    const item = document.createElement('div');
    item.className = 'slot-selected-item';
    item.innerHTML = `
      <span class="slot-item-num">${idx + 1}</span>
      <span class="slot-item-label">
        ${escHtml(slot.displayName)}
        ${typeLabel[slot.type] ? `<small>${typeLabel[slot.type]}</small>` : ''}
      </span>
      <button class="slot-remove-btn" onclick="removeSlot(${idx})">✕</button>
    `;
    list.appendChild(item);
  });
}

function removeSlot(idx) {
  pendingSlots.splice(idx, 1);
  renderSlotSourceList();
  renderSlotSelectedList();
}

function confirmSlots() {
  if (pendingSlots.length === 0) {
    alert('Bitte mindestens eine Spalte wählen.');
    return;
  }
  gameData.boardSlots = [...pendingSlots];
  document.getElementById('slot-screen').style.display = 'none';
  autosave();
  showTeamSelectScreen();
}

// ── Team Select Screen ────────────────────────────────────────
function showTeamSelectScreen() {
  // Sicherstellen dass Teams existieren
  if (!gameData.teams || gameData.teams.length === 0) {
    const base = Date.now();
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
    gameData.teams = teamDefs.map((t, i) => ({
      id: base + i + 1, name: t.name, color: t.color,
      score: 0, history: [], token: GameModel.generateToken()
    }));
    gameData.activeTeamIds = gameData.teams.map(t => t.id);
    autosave();
  }
  // Leere Liste = alle (wie GameModel.getActiveTeams)
  selectedTeamIds = gameData.activeTeamIds?.length ? [...gameData.activeTeamIds] : gameData.teams.map(t => t.id);
  renderTeamSelectList();

  // Einstellungen aus gameData laden
  const s = gameData.meta.settings;
  const el = (id) => document.getElementById(id);
  if (el('ts-start-capital'))  el('ts-start-capital').value  = s.startCapital  ?? 500;
  if (el('ts-timer-enabled'))  el('ts-timer-enabled').checked = s.timerEnabled  !== false;
  if (el('ts-timer-seconds'))  el('ts-timer-seconds').value  = s.timerSeconds  ?? 30;
  if (el('ts-show-answer'))    el('ts-show-answer').checked   = !!s.showCorrectAnswer;
  if (el('ts-allow-negative')) el('ts-allow-negative').checked = !!s.allowNegative;
  if (el('ts-steal-mode'))     el('ts-steal-mode').checked    = !!s.stealMode;
  if (el('ts-steal-penalty')) el('ts-steal-penalty').checked = !!s.stealPenalty;
  if (el('ts-question-filter')) el('ts-question-filter').value = s.questionFilter || 'all';
  document.getElementById('slot-screen').style.display = 'none';
  document.getElementById('setup-screen').classList.remove('open');
  document.getElementById('team-select-screen').style.display = 'flex';
}

function renderTeamSelectList() {
  const list = document.getElementById('team-select-list');
  list.innerHTML = '';

  gameData.teams.forEach((team, idx) => {
    const isSelected = selectedTeamIds.includes(team.id);
    const item = document.createElement('div');
    item.className = 'team-select-item' + (isSelected ? ' selected' : '');
    // Team-Link für Schüler: view.html?code=XXXX&t=1 (1-basiert)
    const gameCode = StorageManager.getGameCode() || gameData.meta?.gameCode || '';
    const teamLink = `view.html?code=${gameCode}&t=${idx + 1}`;
    item.innerHTML = `
      <label class="team-select-check">
        <input type="checkbox" ${isSelected ? 'checked' : ''}
          data-team-id="${team.id}" onchange="toggleTeamSelection('${team.id}', this.checked)">
        <span class="team-select-dot" style="background:${team.color};"></span>
      </label>
      <input type="text" class="team-name-input" value="${escHtml(team.name)}"
        placeholder="Teamname" data-team-id="${team.id}"
        oninput="renameTeam('${team.id}', this.value)">
    `;
    list.appendChild(item);
  });
}

function toggleTeamSelection(teamId, checked) {
  // teamId kommt als String aus dem HTML-Attribut → in Zahl umwandeln
  const id = Number(teamId);
  if (checked) {
    if (!selectedTeamIds.includes(id)) selectedTeamIds.push(id);
  } else {
    selectedTeamIds = selectedTeamIds.filter(x => x !== id);
  }
  // Visuelle Markierung aktualisieren
  const items = document.querySelectorAll('.team-select-item');
  items.forEach(item => {
    const cb = item.querySelector('input[type="checkbox"]');
    if (cb) item.classList.toggle('selected', cb.checked);
  });
}

let renameTeamSaveTimer = null;
function renameTeam(teamId, val) {
  const team = gameData.teams.find(t => t.id == teamId);
  if (team) { team.name = val; }
  // Debounce: nicht bei jedem Tastendruck den kompletten Spielstand POSTen
  clearTimeout(renameTeamSaveTimer);
  renameTeamSaveTimer = setTimeout(autosave, 600);
}

function confirmTeams() {
  if (selectedTeamIds.length < 2) {
    alert('Mindestens 2 Teams wählen.');
    return;
  }
  gameData.activeTeamIds = [...selectedTeamIds];

  // Einstellungen speichern
  const s = gameData.meta.settings;
  const el = (id) => document.getElementById(id);
  if (el('ts-start-capital'))  s.startCapital       = Math.max(0, parseInt(el('ts-start-capital').value)  || 500);
  if (el('ts-timer-enabled'))  s.timerEnabled        = el('ts-timer-enabled').checked;
  if (el('ts-timer-seconds'))  s.timerSeconds        = Math.max(5, parseInt(el('ts-timer-seconds').value)  || 30);
  if (el('ts-show-answer'))    s.showCorrectAnswer   = el('ts-show-answer').checked;
  if (el('ts-allow-negative')) s.allowNegative       = el('ts-allow-negative').checked;
  if (el('ts-steal-mode'))     s.stealMode           = el('ts-steal-mode').checked;
  if (el('ts-steal-penalty')) s.stealPenalty        = el('ts-steal-penalty').checked;
  if (el('ts-question-filter')) s.questionFilter    = el('ts-question-filter').value || 'all';

  document.getElementById('team-select-screen').style.display = 'none';
  autosave();
  showStartModal();
}

function showStartModal() {
  // Zeige ein "Spiel starten"-Modal bevor das Spiel live geht
  let modal = document.getElementById('start-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'start-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(10,10,30,0.95);z-index:600;' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2rem;text-align:center;';
    modal.innerHTML = `
      <h1 style="color:var(--accent);font-size:clamp(2rem,5vw,3rem);margin:0 0 0.5rem;">Bereit!</h1>
      <p style="color:var(--text-secondary);font-size:clamp(1rem,2vw,1.3rem);margin:0 0 0.5rem;">
        ${gameData.activeTeamIds.length} Teams · ${gameData.boardSlots.length} Kategorien
      </p>
      <div id="start-modal-code" style="margin:1rem 0;padding:0.8rem 2rem;background:var(--bg-card);
        border:2px solid var(--accent);border-radius:14px;cursor:pointer;"
        onclick="copyCode(this)" title="Klicken zum Kopieren">
        <span style="color:var(--text-secondary);font-size:0.9rem;">Spielcode:</span>
        <span style="color:var(--accent);font-size:clamp(1.8rem,4vw,2.5rem);font-weight:800;
          letter-spacing:0.2em;margin-left:0.5rem;">${StorageManager.getGameCode() || ''}</span>
      </div>
      <p style="color:var(--text-secondary);font-size:0.9rem;margin:0 0 2rem;">
        Spieler können jetzt mit diesem Code beitreten.
      </p>
      <button onclick="launchGame()" style="padding:1rem 3rem;font-size:clamp(1.2rem,2.5vw,1.6rem);
        font-weight:800;background:var(--success,#2ecc71);color:#fff;border:none;border-radius:14px;
        cursor:pointer;transition:transform 0.15s,opacity 0.2s;"
        onmouseover="this.style.opacity='0.85'" onmouseout="this.style.opacity='1'">
        ▶ Spiel starten
      </button>
      <button onclick="document.getElementById('start-modal').remove();showTeamSelectScreen()"
        style="margin-top:1rem;padding:0.6rem 2rem;font-size:1rem;background:none;color:var(--text-secondary);
        border:1px solid var(--border);border-radius:10px;cursor:pointer;">
        ← Zurück
      </button>
    `;
    document.body.appendChild(modal);
  }
}

function launchGame() {
  const modal = document.getElementById('start-modal');
  if (modal) modal.remove();
  startGame();
}

// ── Start Game ────────────────────────────────────────────────
function startGame() {
  if (gameData.status === 'setup') {
    GameModel.initTeamScores(gameData);
    gameData.liveQuestion = null; // Alte offene Frage aus vorheriger Sitzung löschen
    gameData.status = 'running';
    gameData.currentTeamIndex = 0;
    gameData.takenTeams = []; // Spielstart: keine Altbelegung (E2); explizit leer, siehe autosave-Option
    preselectQuestions(); // Fragen mit ausgeglichener MC/Offen-Verteilung vorauswählen
    autosave({ withTakenTeams: true });
  }

  document.getElementById('setup-screen').classList.remove('open');
  document.getElementById('slot-screen').style.display = 'none';
  document.getElementById('team-select-screen').style.display = 'none';
  document.getElementById('header').style.display = '';
  document.getElementById('main').style.display = '';
  document.getElementById('team-bar').style.display = '';
  document.getElementById('game-title').textContent = gameData.meta.title;

  renderBoard();
  renderTeamBar();
  startCellActionPoll();
  startTakenTeamsPoll();

  if (GameModel.isGameFinished(gameData)) {
    showEndScreen();
  }
}

// opts: {withTakenTeams:true} nur bei Start/Reset — sonst kommt die Belegung immer vom
// Server (Kicks/Beitritte bleiben erhalten). Autosaves laufen als CAS mit Zusammenführung,
// alle Saves zusammen in einer Warteschlange (StorageManager.saveTeacherState): gleichzeitige
// Meldungen und Antworten der Schülergeräte bleiben erhalten.
function autosave(opts) {
  if (!gameData) return Promise.resolve(null);
  return StorageManager.saveTeacherState(gameData, { ...opts, handledCell: handledCellAction });
}

// ── Fremder Reset (M1): Server kennt einen neueren resetCount ─────────────────
// Ein zweiter Lehrkraft-Tab (oder ein Gerät) hat zurückgesetzt; der Stand dieser Seite ist
// überholt und wird nicht mehr gespeichert (saveTeacherState → null). Die Seite übernimmt
// den Serverstand wie nach F5 (loadGame) und zeigt EINEN Hinweis je Vorfall (= resetCount
// des Servers). Danach gilt der Serverwert, eigene Saves gehen wieder durch.
let syncOutdatedCount = 0;   // Zähler der gemeldeten Fälle (Menü → Speichern: kein zweiter Hinweis)
let syncAdopting = 0;        // resetCount, dessen Übernahme gerade läuft
let syncNoticeFor = 0;       // resetCount, zu dem der Hinweis schon gezeigt wurde
StorageManager.onTeacherStateOutdated = onTeacherStateOutdated;

function onTeacherStateOutdated(srvResets) {
  syncOutdatedCount++;
  // schon übernommen, Übernahme läuft, oder Altsave aus der Zeit davor → nichts tun
  if (!gameData || (gameData.resetCount || 0) >= srvResets || syncAdopting >= srvResets) return;
  adoptServerState(srvResets);
}

async function adoptServerState(srvResets) {
  const code = StorageManager.getGameCode();
  if (!code) return;
  syncAdopting = srvResets;
  // Offene Frage, Timer, Abfragen und Abo still beenden (wie beim eigenen Reset)
  discardQuestion();
  stopTakenTeamsPoll();
  ['end-screen', 'correction-modal'].forEach(id => document.getElementById(id)?.classList.remove('open'));
  document.getElementById('start-modal')?.remove();
  closeMenu();
  if (syncNoticeFor !== srvResets) {
    syncNoticeFor = srvResets;
    showSyncNotice('Das Spiel wurde in einem anderen Fenster zurückgesetzt. Der aktuelle Stand wurde übernommen – die letzte Änderung hier ist nicht gespeichert.');
  }
  let gs = null;
  try { gs = await StorageManager.loadGameState(); } catch { }
  try {
    if (StorageManager.getGameCode() !== code) return;
    if (!gs || (gs.resetCount || 0) < srvResets) {
      // Laden gescheitert: beim nächsten Speichern erneut versuchen (ohne neuen Hinweis)
      showSyncNotice('Der aktuelle Spielstand konnte nicht geladen werden. Bitte die Seite neu laden.');
      return;
    }
    await loadGame(code, gs);
  } finally {
    syncAdopting = 0;
  }
}

// Nicht blockierender Hinweis oben auf der Seite (schließt per Klick oder nach 10 s)
let syncNoticeTimer = null;
function showSyncNotice(msg) {
  let el = document.getElementById('rq-sync-notice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'rq-sync-notice';
    el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:10000;' +
      'max-width:min(90vw,560px);padding:0.8rem 1.2rem;border-radius:10px;cursor:pointer;' +
      'background:var(--warning,#f39c12);color:#1a1a1a;font-weight:600;box-shadow:0 4px 20px rgba(0,0,0,0.3);';
    el.addEventListener('click', () => { el.style.display = 'none'; });
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.display = '';
  clearTimeout(syncNoticeTimer);
  syncNoticeTimer = setTimeout(() => { el.style.display = 'none'; }, 10000);
}

// Menü → Speichern: Erfolg nur, wenn wirklich gespeichert (null = Fehlschlag). Beim fremden
// Reset informiert schon der Hinweis oben – keine zweite Meldung.
async function saveFromMenu() {
  closeMenu();
  const before = syncOutdatedCount;
  const res = await autosave();
  if (res) alert('Spielstand gespeichert.');
  else if (syncOutdatedCount === before) alert('Spielstand wurde nicht gespeichert (Verbindungsfehler). Bitte noch einmal versuchen.');
}

// ── Exklusiver Team-Beitritt (E2): Belegung, Verbindungspunkt, Kick ──────────
// Sitz im Kern (js/game-session.js). storage = Kern-Objekt _rqCore (mutate(fn,{code})),
// NICHT der StorageManager. Die Lehrkraft nutzt nur release().
const seat = gsCreateTeamSeat({
  storage: _rqCore,
  exclusive: true,
  savedKey: c => 'rq_myteam_' + c,
  teamIds: gs => (gs.teams || []).map(t => t.id)
});

function isTeamTaken(teamId) {
  return Array.isArray(gameData?.takenTeams) && gameData.takenTeams.indexOf(teamId) !== -1;
}

// Punkt/✕ je belegtem Team in der Teamleiste ein-/ausblenden (ohne Neuaufbau der Karten)
function refreshTeamConn() {
  document.querySelectorAll('#team-bar .team-card').forEach(card => {
    const id = Number(card.dataset.teamId);
    card.classList.toggle('conn', !Number.isNaN(id) && isTeamTaken(id));
  });
}

// Team-Ids sind Zeitstempel (Zahlen); aus dem Dataset kommt ein String → Number(),
// sonst greift der strikte Vergleich in release() nicht.
async function kickTeam(teamId) {
  const code = StorageManager.getGameCode();
  if (!gameData || !code || typeof teamId !== 'number' || Number.isNaN(teamId)) return;
  const res = await seat.release(code, teamId);
  // null = nicht gespeichert: maßgeblich ist der Server, das Team nicht als frei zeigen
  const gs = res || await StorageManager.loadGameState();
  if (!gameData || StorageManager.getGameCode() !== code) return;
  if (gs && Array.isArray(gs.takenTeams)) gameData.takenTeams = gs.takenTeams.slice();
  refreshTeamConn();
  if (!res && (gameData.takenTeams || []).includes(teamId)) {
    alert('Das Gerät konnte nicht getrennt werden (Verbindungsfehler). Bitte noch einmal versuchen.');
  }
}

// Belegung (takenTeams) laufend vom Server holen: die Lehrkraft lädt gameData nur einmal,
// Beitritte/Kicks der Schüler kämen sonst nie an. Nur takenTeams wird übernommen.
// Läuft nur während des Spiels: Start in startGame(), Stopp bei Spielende und Reset.
let takenTeamsPollInterval = null;
function startTakenTeamsPoll() {
  stopTakenTeamsPoll();
  const run = async () => {
    const code = StorageManager.getGameCode();
    if (!code || !gameData) return;
    try {
      const gs = await StorageManager.loadGameState();
      if (takenTeamsPollInterval !== handle) return;   // inzwischen gestoppt/neu gestartet
      if (!gs || !gameData || StorageManager.getGameCode() !== code || !Array.isArray(gs.takenTeams)) return;
      if (JSON.stringify(gameData.takenTeams || []) === JSON.stringify(gs.takenTeams)) return;
      gameData.takenTeams = gs.takenTeams.slice();
      refreshTeamConn();
    } catch { }
  };
  const handle = setInterval(run, 1500);
  takenTeamsPollInterval = handle;
  run();
}
function stopTakenTeamsPoll() {
  clearInterval(takenTeamsPollInterval);
  takenTeamsPollInterval = null;
}

// ── Board ────────────────────────────────────────────────────
function renderBoard() {
  const board = document.getElementById('board');
  const slots = gameData.boardSlots || [];
  const diffs = GameModel.DIFFICULTIES;
  const currentTeam = GameModel.getCurrentTeam(gameData);

  if (slots.length === 0) {
    board.innerHTML = '<p style="color:var(--text-secondary);grid-column:1/-1;text-align:center;padding:2rem;">Keine Spalten konfiguriert.</p>';
    return;
  }

  board.style.gridTemplateColumns = `repeat(${slots.length}, 1fr)`;
  board.style.gridTemplateRows = `auto repeat(${diffs.length}, minmax(0, 1fr))`;
  board.innerHTML = '';

  // Category/slot headers
  slots.forEach(slot => {
    const header = document.createElement('div');
    header.className = 'category-header';
    header.textContent = slot.displayName;
    board.appendChild(header);
  });

  // Question cells
  diffs.forEach(diff => {
    slots.forEach(slot => {
      const allQ = applyQuestionFilter(getSlotQuestionsForDiff(slot, diff));
      const cell = document.createElement('div');
      cell.className = 'board-cell';
      cell.dataset.diff = diff;

      if (allQ.length === 0) {
        cell.classList.add('cell-empty');
        cell.title = 'Keine Frage in dieser Kategorie/Stufe';
        cell.innerHTML = `<span class="cell-value">–</span>`;
        board.appendChild(cell);
        return;
      }

      const isCellDone = GameModel.isCellPlayed(gameData, slot, diff);
      const unplayedQ = allQ.filter(q => !GameModel.isQuestionPlayed(gameData, q.id));
      const isLocked = currentTeam
        ? GameModel.isFieldLocked(gameData, currentTeam.id, diff)
        : false;

      if (isCellDone || unplayedQ.length === 0) {
        // Wer hat diese Zelle gespielt?
        const playedQ = allQ.find(q => GameModel.isQuestionPlayed(gameData, q.id));
        const playedByTeamId = playedQ
          ? GameModel.getQuestionPlayedBy(gameData, playedQ.id)
          : null;
        cell.classList.add('played');
        cell.innerHTML = `
          <span class="cell-value">${diff}</span>
          <span class="cell-team-marker" style="background:${getTeamColor(playedByTeamId)};"></span>
        `;
      } else if (isLocked) {
        cell.classList.add('locked');
        cell.innerHTML = `<span class="cell-value">${diff}</span>`;
      } else {
        cell.innerHTML = `<span class="cell-value">${diff}</span>`;
        cell.addEventListener('click', () => {
          const key = GameModel.cellKey(slot, diff);
          const selectedId = gameData.session?.selectedQuestions?.[key];
          // Vorausgewählte Frage verwenden, falls noch nicht gespielt; sonst Zufallsfallback
          const pick = (selectedId && unplayedQ.find(q => q.id === selectedId))
            || unplayedQ[Math.floor(Math.random() * unplayedQ.length)];
          openQuestion(slot, pick.id);
        });
      }

      board.appendChild(cell);
    });
  });
}

function getAllQuestionsInNode(node, diff) {
  let qs = [...(node.questions || [])];
  for (const child of (node.subcategories || [])) {
    qs = qs.concat(getAllQuestionsInNode(child)); // rekursiv: alle Ebenen
  }
  return diff !== undefined ? qs.filter(q => q.difficulty === diff) : qs;
}

function applyQuestionFilter(questions) {
  const filter = gameData?.meta?.settings?.questionFilter || 'all';
  if (filter === 'mc')   return questions.filter(q => q.type === 'mc');
  if (filter === 'open') return questions.filter(q => q.type !== 'mc');
  return questions;
}

function getSlotQuestionsForDiff(slot, diff) {
  const cat = gameData.categories.find(c => c.id === slot.categoryId);
  if (!cat) return [];
  if (slot.type === 'category') {
    const subs = cat.subcategories || [];
    if (!subs.length) return getAllQuestionsInNode(cat, diff);
    return subs.flatMap(s => getAllQuestionsInNode(s, diff));
  }
  const sub = (cat.subcategories || []).find(s => s.id === slot.subcategoryId);
  if (!sub) return [];
  if (slot.type === 'subcategory') return getAllQuestionsInNode(sub, diff);
  const subsub = (sub.subcategories || []).find(ss => ss.id === slot.subSubcategoryId);
  if (!subsub) return [];
  if (slot.type === 'subsubcategory') return getAllQuestionsInNode(subsub, diff);
  if (slot.type === 'l4category') {
    const l4 = (subsub.subcategories || []).find(n => n.id === slot.l4Id);
    return l4 ? (l4.questions || []).filter(q => q.difficulty === diff) : [];
  }
  return [];
}

function getTeamColor(teamId) {
  if (!teamId) return 'transparent';
  const team = gameData.teams.find(t => t.id == teamId);
  return team ? team.color : 'transparent';
}

// ── Fragen-Vorauswahl bei Spielstart ──────────────────────────
// Wählt pro Feld (Slot × Schwierigkeit) eine Frage aus und speichert
// sie in session.selectedQuestions. Verteilung MC vs. Offen wird
// so gleichmäßig wie möglich gehalten.
function preselectQuestions() {
  if (!gameData.session) gameData.session = { playedQuestions: {}, playedCells: {} };
  gameData.session.selectedQuestions = {};

  const cells = [];
  for (const diff of GameModel.DIFFICULTIES) {
    for (const slot of (gameData.boardSlots || [])) {
      const allQ = applyQuestionFilter(getSlotQuestionsForDiff(slot, diff));
      if (allQ.length > 0) cells.push({ slot, diff, allQ });
    }
  }

  // Zufällige Reihenfolge, damit die Verteilung nicht systematisch verzerrt wird
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  let mcCount = 0;
  let openCount = 0;

  for (const { slot, diff, allQ } of cells) {
    const key = GameModel.cellKey(slot, diff);
    const mcQ   = allQ.filter(q => q.type === 'mc');
    const openQ = allQ.filter(q => q.type !== 'mc');

    // Bevorzuge den Typ, der bisher seltener war
    let pool;
    if (mcQ.length > 0 && openQ.length > 0) {
      pool = mcCount <= openCount ? mcQ : openQ;
    } else {
      pool = openQ.length > 0 ? openQ : mcQ;
    }

    const pick = pool[Math.floor(Math.random() * pool.length)];
    gameData.session.selectedQuestions[key] = pick.id;
    if (pick.type === 'mc') mcCount++;
    else openCount++;
  }
}

// ── Team Bar ─────────────────────────────────────────────────
function renderTeamBar() {
  const bar = document.getElementById('team-bar');
  bar.innerHTML = '';

  const activeTeams = GameModel.getActiveTeams(gameData);
  activeTeams.forEach((team, idx) => {
    const isActive = idx === gameData.currentTeamIndex;
    const isEliminated = GameModel.isTeamEliminated(team);
    const card = document.createElement('div');
    card.className = 'team-card'
      + (isActive ? ' active' : '')
      + (isEliminated ? ' eliminated' : '');
    card.dataset.teamId = team.id;
    if (isTeamTaken(team.id)) card.classList.add('conn');

    const recentHistory = [...team.history].reverse().slice(0, 5);
    const historyHtml = recentHistory.length
      ? recentHistory.map(h =>
          `<div class="history-item">
            <span>${escHtml(h.category)} / ${h.difficulty}</span>
            <span class="hi-change ${h.correct ? 'pos' : 'neg'}">
              ${h.correct ? '+' : ''}${h.scoreChange}
            </span>
          </div>`
        ).join('')
      : '<div style="color:var(--text-secondary);font-size:0.85rem;">Noch keine Züge</div>';

    card.innerHTML = `
      <span class="team-color-dot" style="background:${team.color};"></span>
      <span class="team-name">${escHtml(team.name)}</span>
      <span class="team-score" id="score-${team.id}">${team.score}</span>
      <div class="history-popup">
        <h4>${escHtml(team.name)} – Verlauf</h4>
        ${historyHtml}
      </div>
    `;
    // Exklusiver Beitritt: Verbindungspunkt + Kick (nur sichtbar, solange das Team belegt ist)
    const dot = document.createElement('span');
    dot.className = 'team-conn-dot';
    dot.title = 'Ein Gerät ist in diesem Team';
    dot.textContent = '●';
    const kick = document.createElement('button');
    kick.className = 'team-kick-btn';
    kick.title = 'Gerät aus dem Team entfernen';
    kick.textContent = '✕';
    kick.addEventListener('click', e => { e.stopPropagation(); kickTeam(Number(card.dataset.teamId)); });
    card.appendChild(dot);
    card.appendChild(kick);
    bar.appendChild(card);
  });
}

function animateScore(teamId, change) {
  rqFloatScoreDelta(document.getElementById(`score-${teamId}`), change);
}

// Punktestände beim Öffnen einer Frage merken → beim Schließen bekommt
// jedes Team mit geänderter Punktzahl seine Animation (auch Klau: beide Teams)
let scoresBeforeQuestion = null;

// ── Question Modal ────────────────────────────────────────────
function openQuestion(slot, questionId) {
  const q = GameModel.findQuestion(gameData, questionId);
  const currentTeam = GameModel.getCurrentTeam(gameData);
  if (!q || !currentTeam || GameModel.isQuestionPlayed(gameData, questionId)) return;
  scoresBeforeQuestion = Object.fromEntries(gameData.teams.map(t => [t.id, t.score]));

  currentQuestionId = questionId;
  currentSlot = slot;
  modalResolved = false;
  selectedMcIndex = null;
  selectedMcArr   = [];

  // Fill modal
  document.getElementById('modal-category').textContent = slot.displayName;
  document.getElementById('modal-risk').textContent = `Risiko: ${q.difficulty} Punkte`;
  document.getElementById('modal-question-text').innerHTML = renderRichContent(q.question);
  rqMarkLongText(document.getElementById('modal-question-text'), q);
  document.getElementById('modal-answer-reveal').style.display = 'none';

  // Team info
  document.getElementById('modal-team-dot').style.background = currentTeam.color;
  document.getElementById('modal-team-name').textContent = currentTeam.name;
  document.getElementById('modal-score-preview').textContent =
    `Kontostand: ${currentTeam.score} → ?`;

  // MC options
  const mcContainer = document.getElementById('modal-mc-options');
  mcContainer.innerHTML = '';
  if (q.type === 'mc' && q.options.length > 0) {
    const isMulti = Array.isArray(q.correctIndices) && q.correctIndices.length > 0;
    if (isMulti) {
      // Multi-Correct: Checkbox-Buttons + Bestätigen-Button
      let pendingMultiSel = new Set();
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'mc-option';
        btn.dataset.idx = i;
        btn.innerHTML = renderRichContent(opt);
        btn.addEventListener('click', () => {
          if (modalResolved) return;
          if (pendingMultiSel.has(i)) { pendingMultiSel.delete(i); btn.classList.remove('mc-selected-pending'); }
          else { pendingMultiSel.add(i); btn.classList.add('mc-selected-pending'); }
          // Sync zu liveQuestion (Zwischenstand) — auch selectedMcIndices,
          // damit view.html alle gewählten Optionen gelb markiert
          if (gameData.liveQuestion) {
            gameData.liveQuestion.selectedMcIndex = [...pendingMultiSel][0] ?? null;
            gameData.liveQuestion.selectedMcIndices = [...pendingMultiSel];
            autosave();
          }
        });
        mcContainer.appendChild(btn);
      });
      const confirmBtn = document.createElement('button');
      confirmBtn.className = 'mc-option mc-confirm-btn';
      confirmBtn.textContent = '✓ Auswahl bestätigen';
      confirmBtn.style.cssText = 'grid-column:1/-1;background:var(--accent);color:#fff;font-weight:700;';
      confirmBtn.addEventListener('click', () => {
        if (modalResolved) return;
        selectMcAnswer([...pendingMultiSel]);
      });
      mcContainer.appendChild(confirmBtn);
    } else {
      // Single: bisheriges Verhalten
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'mc-option';
        btn.innerHTML = renderRichContent(opt);
        btn.dataset.idx = i;
        btn.addEventListener('click', () => selectMcAnswer(i));
        mcContainer.appendChild(btn);
      });
    }
  }

  // Spielleiter-Infobox: Antwort sofort anzeigen (nur in teacher view)
  const slInfoEl = document.getElementById('modal-sl-info');
  if (slInfoEl) {
    let html = `<span class="sl-label">🔒 Spielleiter</span>`;
    html += `<span class="sl-answer">${renderRichContent(q.answer || '–')}</span>`;
    if (q.hint) html += `<span class="sl-hint">💡 ${renderRichContent(q.hint)}</span>`;
    slInfoEl.innerHTML = html;
    slInfoEl.style.display = 'block';
  }

  // Buttons: MC UND offene Fragen → Spielleiter wertet direkt Richtig/Falsch.
  // Die Lösung sieht vorher nur der Spielleiter (SL-Infobox oben); für alle
  // wird sie erst nach der Wertung freigegeben (resolveQuestion bzw. nach der
  // Klau-Phase) — sonst wäre „Ich weiß es!" sinnlos. „Weiß nicht" drückt das
  // Team, das dran ist, auf seinem Gerät (view.html → teamPassedQuestion).
  document.getElementById('btn-correct').style.display = '';
  document.getElementById('btn-wrong').style.display = '';
  document.getElementById('btn-modal-close').style.display = 'none';
  document.getElementById('btn-correct').disabled = false;
  document.getElementById('btn-wrong').disabled = false;

  // Aktuelle Frage für Schüler-Ansicht speichern (inkl. neue Felder für Teaminteraktivität)
  gameData.liveQuestion = {
    id: questionId,
    teamId: currentTeam.id,       // Wessen Zug ist es
    openedAt: Date.now(),
    resolved: false,
    answer: null,
    selectedMcIndex: null,        // MC-Auswahl (Single): gelb auf allen Screens
    selectedMcIndices: null,      // MC-Auswahl (Multi): Array mit gewählten Indizes
    stealPhase: false,            // Klau-Modus aktiv?
    stealCandidates: [],          // Teams die "Ich weiß es!" gedrückt haben
    stealPickedTeam: null,        // Vom Spielleiter ausgewähltes Team
    teamPassedQuestion: false     // Team hat "Weiß nicht" gedrückt
  };
  autosave();
  startTeamActionPoll();

  // Timer zurücksetzen und starten — nur wenn Timer aktiviert ist.
  // Ohne diese Prüfung wertet das Lehrergerät nach Ablauf automatisch
  // "falsch", obwohl die Schüler gar keinen Timer sehen.
  restartModalTimer();

  document.getElementById('question-modal').classList.add('open');
}

function selectMcAnswer(idxOrArr) {
  if (modalResolved) return;
  const selectedArr = Array.isArray(idxOrArr) ? idxOrArr : [idxOrArr];
  const q = GameModel.findQuestion(gameData, currentQuestionId);
  const isMulti = q && Array.isArray(q.correctIndices) && q.correctIndices.length > 0;

  selectedMcArr   = selectedArr;
  selectedMcIndex = selectedArr[0] ?? null;

  // Gewählte Optionen gelb markieren – korrekte/falsche erst nach Auflösung
  document.querySelectorAll('.mc-option:not(.mc-confirm-btn)').forEach((btn, i) => {
    btn.classList.remove('correct', 'wrong', 'mc-selected-pending');
    if (selectedArr.includes(i)) btn.classList.add('mc-selected-pending');
  });

  // Für view.html: gewählte Option(en) syncen (erscheint gelb auf allen Screens)
  if (gameData.liveQuestion) {
    gameData.liveQuestion.selectedMcIndex = selectedArr[0] ?? null;
    if (isMulti) gameData.liveQuestion.selectedMcIndices = selectedArr;
    autosave();
  }
}

// Alias für Rückwärtskompatibilität
function selectMcOption(idx) { selectMcAnswer(idx); }

function startTimer() {
  clearInterval(timerInterval);
  const timerEl   = document.getElementById('modal-timer');
  const ringFill  = document.getElementById('timer-ring-fill');
  const numberEl  = document.getElementById('timer-number');
  const timerTotal = timerRemaining;

  timerInterval = setInterval(() => {
    timerRemaining--;
    if (numberEl) numberEl.textContent = timerRemaining;
    if (ringFill) {
      ringFill.style.strokeDashoffset =
        TIMER_CIRCUMFERENCE * (1 - Math.max(0, timerRemaining) / timerTotal);
    }
    if (timerEl) {
      if (timerRemaining <= 5)       timerEl.className = 'danger';
      else if (timerRemaining <= 10) timerEl.className = 'warning';
    }
    if (timerRemaining <= 0) {
      clearInterval(timerInterval);
      timerExpired();
    }
  }, 1000);
}

async function timerExpired() {
  // Zeit des übernehmenden Teams abgelaufen → wie „Falsch" (−100), nächstes Team
  if (stealPhase && stealCurrentTeamId !== null) {
    playTimerSound();
    resolveStealAnswer(false);
    return;
  }
  if (modalResolved) return;
  const lq = gameData.liveQuestion;
  // Kurz vor der Wertung frischen Stand laden: Hat der Schüler in letzter
  // Sekunde geantwortet (Save noch unterwegs), zählt seine Antwort — nicht
  // der Timer-Ablauf auf dem Lehrergerät.
  try {
    const fresh = await StorageManager.loadGameState();
    const flq = fresh?.liveQuestion;
    if (!modalResolved && gameData.liveQuestion === lq && flq && flq.id === currentQuestionId &&
        flq.autoResolved && typeof flq.autoCorrect === 'boolean') {
      handleTeamAction(fresh);
      return;
    }
  } catch { }
  // Während des Ladens gewertet oder zurückgesetzt → nichts mehr werten
  if (modalResolved || gameData.liveQuestion !== lq) return;
  playTimerSound();
  const q = GameModel.findQuestion(gameData, currentQuestionId);
  if (q) {
    if (q.type === 'mc') {
      // MC: korrekte Option(en) hervorheben
      const cs = correctSet(q);
      document.querySelectorAll('.mc-option:not(.mc-confirm-btn)').forEach((btn, i) => {
        btn.classList.remove('mc-selected-pending', 'correct', 'wrong');
        if (cs.has(i)) btn.classList.add('correct');
        else if (selectedMcArr.includes(i)) btn.classList.add('wrong');
      });
      const revealEl = document.getElementById('modal-answer-reveal');
      revealEl.innerHTML = '⏱ Zeit! Antwort: ' + renderRichContent(q.answer || '');
      revealEl.style.display = 'block';
      if (gameData.liveQuestion) gameData.liveQuestion.answer = q.answer || '';
    } else {
      // Offene Frage: Antwort NICHT anzeigen – auch nicht wenn „Lösung anzeigen" aktiv
      openQuestionTimerExpired = true;
    }
  }
  stopTeamActionPoll();
  resolveQuestion(false);
}

function weissNicht() {
  if (modalResolved) return;
  modalResolved = true;
  clearInterval(timerInterval);

  const currentTeam = GameModel.getCurrentTeam(gameData);
  const q = GameModel.findQuestion(gameData, currentQuestionId);

  // Zelle als gespielt markieren
  if (currentSlot && q) {
    GameModel.markCellPlayed(gameData, currentSlot, q.difficulty);
  }

  // „Weiß nicht" kostet immer fest 100 Punkte (unabhängig vom Feldwert)
  if (currentTeam && q) {
    const scoreBefore = currentTeam.score;
    const penalty = gameData.meta.settings.allowNegative
      ? -STEAL_PENALTY
      : -Math.min(currentTeam.score, STEAL_PENALTY);
    currentTeam.score = scoreBefore + penalty;
    currentTeam.history.push({
      questionId: currentQuestionId,
      category: GameModel.getQuestionLabel(gameData, currentQuestionId),
      difficulty: q.difficulty,
      correct: false,
      scoreChange: penalty,
      scoreBefore,
      scoreAfter: currentTeam.score,
      timestamp: new Date().toISOString()
    });
    document.getElementById('modal-score-preview').textContent =
      `${scoreBefore} → ${currentTeam.score}`;
    renderTeamBar();
    // Frage mit Spieler vermerken (für Verlauf-Animation beim Schließen)
    if (!gameData.session) gameData.session = { playedQuestions: {}, playedCells: {} };
    gameData.session.playedQuestions[currentQuestionId] = { playedBy: currentTeam.id, correct: false, passed: true };
  }

  // Schüler-Ansicht: Antwort NICHT zeigen – erst nach Steal-Phase
  // liveQuestion.answer bleibt null → view.html zeigt keine Antwort

  stopTeamActionPoll();
  startStealPhase(currentTeam.id);
  autosave();
}

function resolveQuestion(correct) {
  if (modalResolved) return;
  modalResolved = true;
  clearInterval(timerInterval);

  const currentTeam = GameModel.getCurrentTeam(gameData);
  const historyEntry = GameModel.applyScore(gameData, currentTeam.id, currentQuestionId, correct);
  const q = GameModel.findQuestion(gameData, currentQuestionId);

  // Zelle als gespielt markieren – verhindert mehrfache Nutzung desselben Feldes
  if (currentSlot && q) {
    GameModel.markCellPlayed(gameData, currentSlot, q.difficulty);
  }

  // MC: korrekte Antwort(en) grün, gewählte falsche Option(en) rot
  if (q && q.type === 'mc') {
    const cs = correctSet(q);
    document.querySelectorAll('.mc-option:not(.mc-confirm-btn)').forEach((btn, i) => {
      btn.classList.remove('correct', 'wrong', 'mc-selected-pending');
      if (cs.has(i)) btn.classList.add('correct');
      else if (selectedMcArr.includes(i)) btn.classList.add('wrong');
    });
  }

  // Schüler-Ansicht: resolved-Status setzen
  if (gameData.liveQuestion) {
    gameData.liveQuestion.resolved = true;
    gameData.liveQuestion.correct  = correct;
  }

  // Score-Preview
  if (historyEntry) {
    document.getElementById('modal-score-preview').textContent =
      `${historyEntry.scoreBefore} → ${historyEntry.scoreAfter}`;
  }


  // ── Klau-Modus: bei falscher offener Frage → Steal-Phase ──
  if (!correct && gameData.meta.settings.stealMode && q && q.type === 'open') {
    const otherTeams = GameModel.getActiveTeams(gameData).filter(t => t.id !== currentTeam.id);
    if (otherTeams.length > 0) {
      startStealPhase(currentTeam.id);
      autosave();
      return; // Antwort-Reveal erst nach der Steal-Phase
    }
  }

  // Antwort für Spieler setzen – nicht bei timer-abgelaufener offener Frage
  if (gameData.liveQuestion && q?.answer && !gameData.liveQuestion.answer && !openQuestionTimerExpired) {
    gameData.liveQuestion.answer = q.answer;
  }

  // Antwort-Reveal auf Spielleiter-Bildschirm – nicht bei timer-abgelaufener offener Frage
  if (gameData.meta.settings.showCorrectAnswer && !openQuestionTimerExpired) {
    const revealEl = document.getElementById('modal-answer-reveal');
    revealEl.innerHTML = '✓ Antwort: ' + renderRichContent(q?.answer || '');
    revealEl.style.display = 'block';
  }

  document.getElementById('btn-correct').style.display = 'none';
  document.getElementById('btn-wrong').style.display = 'none';
  document.getElementById('btn-modal-close').style.display = '';

  autosave();
}

// ── Klau-Modus ────────────────────────────────────────────────
function startStealPhase(originalTeamId) {
  stealPhase = true;
  stealOriginalTeamId = originalTeamId;
  stealCurrentTeamId = null;
  stealTriedTeams = [];
  clearInterval(timerInterval);   // Zeit steht ab der Entscheidung auf allen Ansichten
  // Antworten dürfen nur Teams, die sich VOR der Entscheidung mit „Ich weiß es!"
  // gemeldet haben — in der Reihenfolge ihrer Meldung (≥100 Punkte, s. canTeamSteal)
  stealTeamsRemaining = [];
  addStealCandidates(gameData.liveQuestion?.stealCandidates || []);

  document.getElementById('btn-correct').style.display = 'none';
  document.getElementById('btn-wrong').style.display = 'none';
  document.getElementById('btn-modal-close').style.display = 'none';

  // Keine freie Teamwahl mehr: die Reihenfolge ergibt sich aus den Meldungen
  document.getElementById('steal-team-buttons').style.display = 'none';
  document.getElementById('btn-steal-skip').style.display = '';

  // liveQuestion für view.html aktualisieren
  // Bestehende Kandidaten (frühes Melden während Timer) bewahren
  if (gameData.liveQuestion) {
    gameData.liveQuestion.stealPhase = true;
    if (!gameData.liveQuestion.stealCandidates) gameData.liveQuestion.stealCandidates = [];
    gameData.liveQuestion.stealPickedTeam = null;
  }

  if (stealTeamsRemaining.length === 0) { endStealPhase(); return; }
  document.getElementById('modal-steal-section').style.display = '';
  stealTeamClick(stealTeamsRemaining[0]);

  // Poll neu starten: Meldungen, die der Server noch vor der Entscheidung
  // angenommen hat, können verspätet eintreffen (addStealCandidates)
  startTeamActionPoll();
}

// Gemeldete Teams in Meldereihenfolge an die Warteschlange hängen. Die Reihenfolge
// der Liste ist die Reihenfolge, in der der Server die Meldungen angenommen hat (CAS).
function addStealCandidates(candidates) {
  let added = false;
  (candidates || []).forEach(c => {
    const id = Number(c && c.teamId);
    const team = gameData.teams.find(t => t.id === id);
    if (!team || id === stealOriginalTeamId || !GameModel.canTeamSteal(team)) return;
    if (stealTeamsRemaining.includes(id) || stealTriedTeams.includes(id)) return;
    stealTeamsRemaining.push(id);
    added = true;
  });
  return added;
}

function renderStealCandidates() {
  const container = document.getElementById('steal-candidates-list');
  if (!container) return;
  container.innerHTML = '';
  const order = stealTeamsRemaining.slice();
  if (!order.length) {
    container.innerHTML = '<div class="steal-candidates-empty">Keine weiteren Meldungen.</div>';
    return;
  }
  order.forEach((id, pos) => {
    const team = gameData.teams.find(t => t.id === id);
    if (!team) return;
    const el = document.createElement('div');
    el.className = 'steal-team-btn steal-candidate-btn' + (id === stealCurrentTeamId ? ' steal-current' : '');
    el.style.setProperty('--steal-color', team.color);
    const prefix = id === stealCurrentTeamId ? '🎤 ' : `${pos + 1}. `;
    el.innerHTML = `<span class="steal-dot" style="background:${team.color};"></span>${prefix}${escHtml(team.name)}`;
    container.appendChild(el);
  });
}

function stealTeamClick(teamId) {
  stealCurrentTeamId = teamId;
  const team = gameData.teams.find(t => t.id === teamId);
  if (!team) return;

  document.getElementById('modal-team-dot').style.background = team.color;
  document.getElementById('modal-team-name').textContent = team.name + ' ⚡';
  document.getElementById('modal-score-preview').textContent = `Kontostand: ${team.score} → ?`;

  document.getElementById('steal-team-buttons').style.display = 'none';
  document.getElementById('btn-correct').style.display = '';
  document.getElementById('btn-correct').disabled = false;
  document.getElementById('btn-wrong').style.display = '';
  document.getElementById('btn-wrong').disabled = false;
  renderStealCandidates();

  // Neuer Timer für das antwortende Team (alle Ansichten rechnen ab stealOpenedAt)
  const stealOpenedAt = Date.now();
  restartModalTimer();

  // view.html: ausgewähltes Team mitteilen (zeigt "Du bist dran!"-Banner)
  if (gameData.liveQuestion) {
    gameData.liveQuestion.stealPickedTeam = teamId;
    gameData.liveQuestion.stealOpenedAt = stealOpenedAt;
    autosave();
  }
}

// Modal-Timer mit voller Zeit neu starten (Frage öffnen, Übernahme durch ein
// gemeldetes Team). Ohne aktivierten Timer: ausgeblendet, keine Wertung.
function restartModalTimer() {
  clearInterval(timerInterval);
  const settings = gameData.meta.settings;
  const timerEl  = document.getElementById('modal-timer');
  if (settings.timerEnabled === false) {
    if (timerEl) timerEl.style.display = 'none';
    return;
  }
  if (timerEl) timerEl.style.display = '';
  timerRemaining = settings.timerSeconds;
  const numberEl = document.getElementById('timer-number');
  const ringFill = document.getElementById('timer-ring-fill');
  if (numberEl) numberEl.textContent = timerRemaining;
  if (ringFill) {
    ringFill.style.transition = 'none';
    ringFill.style.strokeDashoffset = '0';
    void ringFill.getBoundingClientRect();
    ringFill.style.transition = '';
  }
  if (timerEl) timerEl.className = '';
  startTimer();
}

function resolveStealAnswer(correct) {
  const teamId = stealCurrentTeamId;
  const team = gameData.teams.find(t => t.id === teamId);
  const q = GameModel.findQuestion(gameData, currentQuestionId);
  if (!team || !q) return;
  clearInterval(timerInterval);
  stealTriedTeams.push(teamId);
  const scoreBefore = team.score;
  let scoreChange;
  if (correct) {
    scoreChange = q.difficulty;
  } else {
    // Fixe Strafe beim Übernehmen (nicht der volle Fragewert)
    const penalty = STEAL_PENALTY;
    scoreChange = gameData.meta.settings.allowNegative
      ? -penalty
      : -Math.min(team.score, penalty);
  }
  team.score = scoreBefore + scoreChange;

  // Verlauf eintragen
  team.history.push({
    questionId: currentQuestionId,
    category: GameModel.getQuestionLabel(gameData, currentQuestionId),
    difficulty: q.difficulty,
    correct,
    scoreChange,
    scoreBefore,
    scoreAfter: team.score,
    timestamp: new Date().toISOString()
  });

  // Gespielte Frage vermerken (nur bei richtiger Antwort)
  if (correct) {
    if (!gameData.session) gameData.session = { playedQuestions: {}, playedCells: {} };
    gameData.session.playedQuestions[currentQuestionId] = { playedBy: teamId, correct: true };
  }

  document.getElementById('modal-score-preview').textContent =
    `${scoreBefore} → ${team.score}`;
  renderTeamBar();

  if (correct) {
    endStealPhase();
  } else {
    // Wenn Team durch Strafe auf 0 fällt → eliminiert (grau in Team-Bar)
    if (GameModel.isTeamEliminated(team)) {
      renderTeamBar(); // zeigt .eliminated Klasse
    }
    stealTeamsRemaining = stealTeamsRemaining.filter(id => id !== teamId)
      .filter(id => {
        const t = gameData.teams.find(x => x.id === id);
        return t && GameModel.canTeamSteal(t);
      });
    stealCurrentTeamId = null;
    // view.html: stealPickedTeam zurücksetzen
    if (gameData.liveQuestion) {
      gameData.liveQuestion.stealPickedTeam = null;
      gameData.liveQuestion.stealOpenedAt = null;
    }
    // Nächstes gemeldetes Team ist automatisch dran — sonst Phase beenden
    if (stealTeamsRemaining.length > 0) stealTeamClick(stealTeamsRemaining[0]);
    else endStealPhase();
  }
}

function endStealPhase() {
  clearInterval(timerInterval);
  stealPhase = false;
  stealCurrentTeamId = null;
  stealTeamsRemaining = [];
  stealOriginalTeamId = null;
  stopTeamActionPoll();

  document.getElementById('modal-steal-section').style.display = 'none';
  document.getElementById('btn-correct').style.display = 'none';
  document.getElementById('btn-wrong').style.display = 'none';

  // Antwort nach Steal-Phase – nicht bei timer-abgelaufener offener Frage
  const _q = GameModel.findQuestion(gameData, currentQuestionId);
  if (gameData.liveQuestion && _q?.answer && !openQuestionTimerExpired) {
    gameData.liveQuestion.answer = _q.answer;
  }
  if (gameData.meta.settings.showCorrectAnswer && _q && !openQuestionTimerExpired) {
    const revealEl = document.getElementById('modal-answer-reveal');
    if (revealEl.style.display === 'none') {
      revealEl.innerHTML = '✓ Antwort: ' + renderRichContent(_q.answer || '');
      revealEl.style.display = 'block';
    }
  }

  // Steal-Status im liveQuestion zurücksetzen
  if (gameData.liveQuestion) {
    gameData.liveQuestion.stealPhase = false;
    gameData.liveQuestion.stealPickedTeam = null;
    gameData.liveQuestion.stealOpenedAt = null;
  }

  document.getElementById('btn-modal-close').style.display = '';
  autosave();
  renderTeamBar();
}

function closeModal() {
  // Steal-State + Zeitablauf-Flag zurücksetzen
  stealPhase = false;
  stealCurrentTeamId = null;
  stealTeamsRemaining = [];
  stealOriginalTeamId = null;
  openQuestionTimerExpired = false;
  stopTeamActionPoll();
  document.getElementById('modal-steal-section').style.display = 'none';

  document.getElementById('question-modal').classList.remove('open');
  clearInterval(timerInterval);

  gameData.liveQuestion = null; // Frage für Schüler-Ansicht ausblenden
  if (modalResolved) {
    GameModel.advanceTeam(gameData);
  }
  autosave();

  renderBoard();
  renderTeamBar();

  // Punkte-Animation erst jetzt (zurück in der Übersicht): für jedes Team,
  // dessen Punktestand sich während dieser Frage geändert hat
  if (scoresBeforeQuestion) {
    const before = scoresBeforeQuestion;
    scoresBeforeQuestion = null;
    GameModel.getActiveTeams(gameData).forEach(team => {
      const change = team.score - (before[team.id] ?? team.score);
      if (change) animateScore(team.id, change);
    });
  }

  currentQuestionId = null;
  currentSlot = null;
  modalResolved = false;

  if (GameModel.isGameFinished(gameData)) {
    endScreenTimer = setTimeout(showEndScreen, 500);
  }
}

// Offene Frage ohne Wertung und ohne Speichern beenden (Reset, „Nochmal spielen“):
// Modal zu, Timer und Abfragen aus, Fragen-Zustand leer. Danach speichert nur der Reset selbst.
function discardQuestion() {
  clearInterval(timerInterval);
  clearTimeout(endScreenTimer);
  stopTeamActionPoll();
  stopCellActionPoll();   // läuft ab startGame() wieder
  currentQuestionId = null;
  currentSlot = null;
  modalResolved = false;
  selectedMcIndex = null;
  selectedMcArr = [];
  stealPhase = false;
  stealCurrentTeamId = null;
  stealTeamsRemaining = [];
  stealOriginalTeamId = null;
  openQuestionTimerExpired = false;
  scoresBeforeQuestion = null;
  document.getElementById('modal-steal-section').style.display = 'none';
  document.getElementById('question-modal').classList.remove('open');
}

// ── Timer-Sound ───────────────────────────────────────────────
function playTimerSound() {
  try {
    const ctx = new (window.AudioContext || /** @type {any} */(window).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.8, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.8);
  } catch { /* Browser ohne Web Audio */ }
}

// ── Team-Action-Poll (SSE + Polling-Fallback) ─────────────────
// Empfängt Aktionen aus view.html (MC-Auswahl, "Weiß nicht", Klau-Kandidaten)
function startTeamActionPoll() {
  stopTeamActionPoll();
  const code = StorageManager.getGameCode() || gameData?.meta?.gameCode;

  if (code && StorageManager._hasServer()) {
    // SSE-basiert
    sseSubscription = StorageManager.subscribeGameState(code, (gs) => {
      handleTeamAction(gs);
    });
  } else {
    // Polling-Fallback
    teamActionPollInterval = setInterval(async () => {
      if (!currentQuestionId) { stopTeamActionPoll(); return; }
      try {
        const gs = await StorageManager.loadGameState();
        if (gs) handleTeamAction(gs);
      } catch { }
    }, 800);
  }
}

function handleTeamAction(gs) {
  if (!currentQuestionId) return;
  if (!gs?.liveQuestion || gs.liveQuestion.id !== currentQuestionId) return;
  const lq = gs.liveQuestion;

  // Team hat MC-Antwort auto-ausgewertet (view.html)
  if (lq.autoResolved && !stealPhase && !modalResolved) {
    // Multi-Correct: selectedMcIndices bevorzugen
    const incomingArr = Array.isArray(lq.selectedMcIndices) && lq.selectedMcIndices.length > 0
      ? lq.selectedMcIndices : (lq.selectedMcIndex != null ? [lq.selectedMcIndex] : []);
    selectedMcArr   = incomingArr;
    selectedMcIndex = incomingArr[0] ?? null;
    if (gameData.liveQuestion) {
      gameData.liveQuestion.selectedMcIndex   = selectedMcIndex;
      gameData.liveQuestion.selectedMcIndices = incomingArr;
    }
    stopTeamActionPoll();
    resolveQuestion(lq.autoCorrect);
    return;
  }

  // Eine MC-Auswahl ohne autoResolved stammt immer von dieser Seite selbst (Echo des eigenen
  // Speicherns) – nicht übernehmen, sonst setzt ein älteres Echo eine neuere Auswahl zurück.

  // Klau-Kandidaten VOR der Steal-Phase synchronisieren (frühes Melden während Timer) –
  // auch vor „Weiß nicht“: startStealPhase zeigt sie dann sofort (G1)
  if (!stealPhase && gameData.meta.settings?.stealMode && lq.stealCandidates?.length > 0) {
    if (gameData.liveQuestion) {
      gameData.liveQuestion.stealCandidates = [...lq.stealCandidates];
    }
  }

  // Team hat "Weiß nicht" gedrückt
  if (lq.teamPassedQuestion && !stealPhase && !modalResolved) {
    if (gameData.liveQuestion) gameData.liveQuestion.teamPassedQuestion = false;
    stopTeamActionPoll();
    weissNicht();
    return;
  }

  // Klau-Kandidaten aktualisieren (während Steal-Phase)
  // Neue Meldungen kann der Server nach der Entscheidung nicht mehr annehmen
  // (view.html prüft das im CAS); was hier neu ankommt, wurde also noch vorher gemeldet.
  if (stealPhase && lq.stealCandidates) {
    const prevLen = gameData.liveQuestion?.stealCandidates?.length || 0;
    if (lq.stealCandidates.length !== prevLen) {
      if (gameData.liveQuestion) gameData.liveQuestion.stealCandidates = [...lq.stealCandidates];
      if (addStealCandidates(lq.stealCandidates)) {
        if (stealCurrentTeamId === null) stealTeamClick(stealTeamsRemaining[0]);
        else renderStealCandidates();
      }
    }
  }
}

function stopTeamActionPoll() {
  if (sseSubscription) {
    sseSubscription.unsubscribe();
    sseSubscription = null;
  }
  if (teamActionPollInterval) {
    clearInterval(teamActionPollInterval);
    teamActionPollInterval = null;
  }
}

// ── Schüler-Zell-Auswahl (polling zwischen Fragen) ────────────
function startCellActionPoll() {
  clearInterval(cellActionInterval);
  const handle = setInterval(() => {
    if (currentQuestionId || stealPhase) return; // Frage offen → skip
    StorageManager.loadGameState().then(gs => {
      if (cellActionInterval !== handle) return;   // inzwischen gestoppt (Reset, Spielende)
      if (!gs?.pendingCellAction || currentQuestionId || stealPhase) return;
      const action = gs.pendingCellAction;
      // Schon verarbeitet, aber noch im Serverstand: nur das Löschen nachholen
      const actionKey = JSON.stringify(action);
      if (actionKey === handledCellAction) { if (!StorageManager.isSavingTeacherState()) autosave(); return; }
      handledCellAction = actionKey;
      const currentTeam = GameModel.getCurrentTeam(gameData);
      if (!currentTeam || action.teamId != currentTeam.id) {
        autosave(); return;
      }
      const slot = gameData.boardSlots?.[action.slotIdx];
      if (!slot) { autosave(); return; }
      const allQ = applyQuestionFilter(getSlotQuestionsForDiff(slot, action.diff));
      const unplayed = allQ.filter(q => !GameModel.isQuestionPlayed(gameData, q.id));
      if (unplayed.length === 0) { autosave(); return; }
      const key = GameModel.cellKey(slot, action.diff);
      const selectedId = gameData.session?.selectedQuestions?.[key];
      const pick = (selectedId && unplayed.find(q => q.id === selectedId))
        || unplayed[Math.floor(Math.random() * unplayed.length)];
      openQuestion(slot, pick.id);
    }).catch(() => {});
  }, 600);
  cellActionInterval = handle;
}

// ── Timer display ─────────────────────────────────────────────
function formatTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function stopCellActionPoll() {
  clearInterval(cellActionInterval);
  cellActionInterval = null;
}

// ── End Screen ────────────────────────────────────────────────
function showEndScreen() {
  gameData.status = 'finished';
  autosave();
  stopCellActionPoll();
  stopTakenTeamsPoll();

  const stats = GameModel.getStats(gameData);
  document.getElementById('end-subtitle').textContent =
    `${stats.playedQuestions} von ${stats.totalQuestions} Fragen gespielt`;

  const list = document.getElementById('ranking-list');
  list.innerHTML = '';
  stats.ranking.forEach((team, i) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="rank-pos">${i + 1}.</span>
      <span class="rank-color" style="background:${team.color};"></span>
      <span class="rank-name">${escHtml(team.name)}</span>
      <span class="rank-score">${team.score}</span>
    `;
    list.appendChild(li);
  });

  document.getElementById('end-screen').classList.add('open');
}

function replayGame() {
  if (!confirm('Spiel zurücksetzen und neu starten?')) return;
  discardQuestion();
  GameModel.resetSession(gameData);   // activeTeamIds bleiben: bisherige Teams vorausgewählt
  gameData.boardSlots = [];
  gameData.status = 'setup';
  gameData.currentTeamIndex = 0;
  gameData.teams.forEach(t => { t.score = 0; t.history = []; });
  // Schülergeräte erkennen den Reset daran und kehren zur Code-Eingabe zurück
  sgMarkReset(gameData);
  stopTakenTeamsPoll();
  gameData.takenTeams = [];   // sgMarkReset leert nur ein vorhandenes Array → explizit
  gameData.liveQuestion = null;
  document.getElementById('end-screen').classList.remove('open');
  autosave({ withTakenTeams: true });
  showSlotScreen();
}

// ── Correction Modal ──────────────────────────────────────────
function openCorrectionModal() {
  const rows = document.getElementById('correction-team-rows');
  rows.innerHTML = '';
  const activeTeams = GameModel.getActiveTeams(gameData);
  activeTeams.forEach(team => {
    const row = document.createElement('div');
    row.className = 'correction-team-row';
    row.innerHTML = `
      <span style="width:14px;height:14px;border-radius:50%;background:${team.color};display:inline-block;flex-shrink:0;"></span>
      <label>${escHtml(team.name)}</label>
      <input type="number" id="corr-${team.id}" value="${team.score}" min="0">
    `;
    rows.appendChild(row);
  });
  document.getElementById('correction-modal').classList.add('open');
  closeMenu();
}

function saveCorrectionModal() {
  const activeTeams = GameModel.getActiveTeams(gameData);
  activeTeams.forEach(team => {
    const input = document.getElementById(`corr-${team.id}`);
    if (input) {
      const val = parseInt(input.value);
      if (!isNaN(val)) team.score = val;
    }
  });
  autosave();
  renderTeamBar();
  renderBoard();
  document.getElementById('correction-modal').classList.remove('open');
}

// ── Menu ──────────────────────────────────────────────────────
function openMenu() {
  document.getElementById('menu-overlay').classList.add('open');
}

function closeMenu() {
  document.getElementById('menu-overlay').classList.remove('open');
}

function resetGame() {
  if (!confirm('Spiel zurücksetzen? Alle Punkte und Spielfortschritte werden gelöscht.')) return;
  discardQuestion();
  GameModel.resetSession(gameData);   // activeTeamIds bleiben: bisherige Teams vorausgewählt
  gameData.boardSlots = [];
  gameData.status = 'setup';
  gameData.currentTeamIndex = 0;
  gameData.teams.forEach(t => { t.score = 0; t.history = []; });
  // Schülergeräte erkennen den Reset daran und kehren zur Code-Eingabe zurück
  sgMarkReset(gameData);
  stopTakenTeamsPoll();
  gameData.takenTeams = [];   // sgMarkReset leert nur ein vorhandenes Array → explizit
  gameData.liveQuestion = null;
  autosave({ withTakenTeams: true });
  closeMenu();
  showSlotScreen();
}

// ── Utilities ─────────────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

// ── Event Binding ─────────────────────────────────────────────
function bindEvents() {
  document.getElementById('btn-configure-slots').addEventListener('click', () => {
    document.getElementById('setup-screen').classList.remove('open');
    showSlotScreen();
  });

  document.getElementById('btn-slot-confirm').addEventListener('click', confirmSlots);

  document.getElementById('btn-slot-back').addEventListener('click', () => {
    document.getElementById('slot-screen').style.display = 'none';
    if (gameData && gameData.boardSlots && gameData.boardSlots.length > 0) {
      showSetupScreen(null, true);
    } else {
      showSetupScreen(null, false);
    }
  });

  document.getElementById('btn-start-game').addEventListener('click', () => {
    document.getElementById('setup-screen').classList.remove('open');
    startGame();
  });

  document.getElementById('btn-team-confirm').addEventListener('click', confirmTeams);

  document.getElementById('btn-team-back').addEventListener('click', () => {
    document.getElementById('team-select-screen').style.display = 'none';
    showSlotScreen();
  });


  document.getElementById('btn-correct').addEventListener('click', () => {
    if (stealPhase && stealCurrentTeamId !== null) resolveStealAnswer(true);
    else if (!modalResolved) resolveQuestion(true);
  });

  document.getElementById('btn-wrong').addEventListener('click', () => {
    if (stealPhase && stealCurrentTeamId !== null) resolveStealAnswer(false);
    else if (!modalResolved) resolveQuestion(false);
  });

  // Übernahme abbrechen (z. B. Team antwortet nicht): ohne Wertung beenden
  document.getElementById('btn-steal-skip').addEventListener('click', () => {
    if (stealPhase) endStealPhase();
  });

  document.getElementById('btn-modal-close').addEventListener('click', closeModal);

  document.getElementById('btn-menu').addEventListener('click', openMenu);
  document.getElementById('btn-fullscreen').addEventListener('click', toggleFullscreen);
  document.getElementById('menu-backdrop').addEventListener('click', closeMenu);
  document.getElementById('menu-fullscreen').addEventListener('click', () => { toggleFullscreen(); closeMenu(); });
  document.getElementById('menu-save').addEventListener('click', saveFromMenu);
  document.getElementById('menu-correct-scores').addEventListener('click', openCorrectionModal);
  document.getElementById('menu-admin').addEventListener('click', () => {
    const code = StorageManager.getGameCode() || gameData?.meta?.gameCode || '';
    window.location.href = code ? 'admin.html?code=' + code : 'admin.html';
  });
  document.getElementById('menu-home').addEventListener('click', () => window.location.href = '../spiele.html');
  document.getElementById('menu-reset').addEventListener('click', () => { closeMenu(); resetGame(); });

  document.getElementById('btn-correction-cancel').addEventListener('click', () =>
    document.getElementById('correction-modal').classList.remove('open')
  );
  document.getElementById('btn-correction-save').addEventListener('click', saveCorrectionModal);

  document.getElementById('btn-end-replay').addEventListener('click', replayGame);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeMenu();
      document.getElementById('correction-modal').classList.remove('open');
    }
    if (e.key === 'Enter' && document.getElementById('question-modal').classList.contains('open')) {
      if (modalResolved) closeModal();
    }
  });

  document.addEventListener('fullscreenchange', () => {
    document.getElementById('btn-fullscreen').textContent =
      document.fullscreenElement ? '✕' : '⛶';
  });
}

// ── Start ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  init();
});
