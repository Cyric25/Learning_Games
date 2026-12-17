/* ============================================================================
 * game-session.js — gemeinsamer Kern „Spielverwaltung + Anmeldung"
 * ============================================================================
 * Ersetzt die duplizierten Storage-Objekte der Multi-Device-Spiele
 * (QpStorage, LsStorage, GameSync, BsStorage, JoStorage, …) durch EINE
 * Fabrik. Jedes Spiel behält sein Objekt mit den heutigen Methodennamen und
 * delegiert nur noch an den Kern (dünner Kompatibilitäts-Wrapper).
 * API-URLs und localStorage-Schlüssel werden konfiguriert, nicht abgeleitet —
 * laufende Spiele und gespeicherte Teamwahlen überleben die Umstellung.
 *
 * Einbindung (klassisches Skript, keine ES-Module, VOR dem Spielskript):
 *   <script src="../js/game-session.js"></script>
 * Diese Datei enthält auch den Session-Guard (sgCreateGuard, sgMarkReset); die
 * frühere Einzeldatei js/session-guard.js wurde in AP-6.2 gelöscht.
 *
 * Kurzbeispiel (QuizPfad):
 *   const _qpCore = gsCreateStorage({ apiPrefix:'qp-', lsKey:c=>'qp_gs_'+c,
 *     lsScanPrefix:'qp_gs_', serialize:_qpSer, deserialize:_qpDeser,
 *     defaultTitle:'QuizPfad' });
 *   const QpStorage = {
 *     setCode: c => _qpCore.setCode(c), getCode: () => _qpCore.getCode(),
 *     save: (gs, opts) => _qpCore.save(gs, opts),
 *     mutate: (code, fn, tries) => _qpCore.mutate(fn, { code, tries }),
 *     load: c => _qpCore.load(c), subscribe: (c, cb) => _qpCore.subscribe(c, cb),
 *     ...
 *   };
 *
 * Konfiguration gsCreateStorage(cfg):
 *   apiPrefix (Pflicht, String, '' = Risiko-Quiz) · lsKey (Pflicht, code => Schlüssel)
 *   lsScanPrefix · apiBase ('../api.php' oder () => String) · serverCheck ('head'|'protocol')
 *   serialize / deserialize / sanitize (Hooks, Rückgabewert zählt)
 *   viewerFilter (false) · stripTakenTeams (true) · pollMs (1000) · sseRetryMs (10000)
 *   cacheLoads (false) · defaultTitle
 *   cacheLoads:true (Risiko-Quiz) = jeder Stand (load, Poll, SSE) wird roh gespiegelt nach
 *   localStorage. Dafür ist der Server maßgeblich: OK ohne meta (Spiel gelöscht) → null,
 *   der Cache gilt nur bei Netz-/HTTP-Fehler (load und Poll). Standard: GETs schreiben
 *   nicht, und load fällt auch bei OK ohne meta auf localStorage zurück.
 *   sseRetryMs = Wartezeit nach einem SSE-Fehler, bis SSE erneut versucht wird
 *   (dazwischen Polling). 0 = nie wieder SSE, dauerhaft Polling. Heutiges Verhalten
 *   je Spiel (Regel 7, im Migrations-AP setzen): QuizPfad, Just One, Insider,
 *   Hochstapler, Leiterspiel → 0 · Schiffeversenken → 10000 (Standard) ·
 *   Labyrinth → 2000 · Risiko-Quiz → 10000 (SSE überlebt kurze Aussetzer wie bisher).
 *
 * Spielwähler gsCreateSelector(cfg) — Lehrkraft-Startscreen auf dem kanonischen Markup
 * (#game-selector.gs-screen, #gs-game-list, #gs-code-input, #gs-join-error):
 *   const selector = gsCreateSelector({
 *     storage: _qpCore,                              // Pflicht: Ergebnis von gsCreateStorage
 *     viewUrl: c => 'view.html?code=' + c,           // Ziel von joinAsStudent
 *     pageUrl: c => 'index.html' + (c ? '?code=' + c : ''),
 *     statusLabels: { playing:'🟢 Läuft', finished:'🏁 Beendet' },  // Rest: '⚙ Setup'
 *     createSkeleton: code => ({ meta:{gameCode:code,title:'QuizPfad',createdAt:new Date().toISOString()}, phase:'setup', … }),
 *     onCreated: async (code, gs) => { … },          // Setup-Screen zeigen (+ selector.showCodeBanner())
 *     onEnter:   async (code, gs) => { … },          // Screen wählen, rendern, abonnieren
 *     showScreen: id => showScreen(id),              // optional, sonst globales showScreen
 *     confirmDelete: code => confirm('…'),           // optional
 *     onReset: () => { sub && sub.unsubscribe(); },  // optional, vor resetToSelector
 *     defaultTitle: 'QuizPfad', dateOptions: {…}, bannerLinks: [{label, url: code => …}]  // optional
 *     expiryHint: true,          // false → kein „· Xh Ym übrig" (Just One, Insider, Hochstapler)
 *     bannerId: 'code-banner',   // eigene id des Code-Badges (Leiterspiel: 'ls-code-banner')
 *     bannerStyle: '…',          // Standard: Inline-Stil wie bisher; null = kein Inline-Stil
 *                                // (Container, .code-val, Links) → Spiel-CSS gilt
 *     renderBanner: code => '…'  // inneres HTML selbst liefern (MUSS .code-val enthalten)
 *   });
 *   show() zeigt nur Codes nach [A-Z0-9]{4,6} (wie api.php), andere Registry-Einträge nicht.
 *   Methoden: show() · create() · enter(code) · remove(code) · joinAsStudent() ·
 *             showCodeBanner() · resetToSelector()
 * Die öffentlichen Namen bleiben im Spiel als Function Declarations, die nur delegieren
 * (Hoisting, onclick-Handler): async function createNewGame(){ return selector.create(); },
 * function joinAsStudent(){ selector.joinAsStudent(); }, window._gsEnter = _gsEnter; usw.
 * Das Lehrermodus-Gate (body.teacher) bleibt im Markup/CSS des Spiels.
 *
 * Session-Guard (sgCreateGuard, sgMarkReset, SG_WAIT_TEXT, SG_RESET_TEXT): Abschnitt
 * weiter unten (Entscheidung E4; übernommen aus der gelöschten js/session-guard.js).
 * Team-Beitritt gsCreateTeamSeat(cfg) und offenes Spieler-Roster gsCreateRoster(cfg)
 * (Just One, Insider, Hochstapler): siehe die Abschnittsköpfe am Dateiende.
 *
 * Helfer zum Klemmen von Werten fremder Geräte (in sanitize-Hooks): gsSafeId(v),
 * gsSafeNum(v, fallback), gsDropBadIds(gs, round) – siehe direkt unter diesem Kopf.
 * gsElapsedSec(key, id): Restzeit einer Frage nach F5 (ebenfalls dort).
 *
 * Spezifikation: PLAN-spielverwaltung.md Abschnitt 4.2–4.5; Tests:
 * tests/game-session.storage.test.js, …selector…, …guard…, …teamseat…, …roster… (node tests/run-tests.js).
 * ========================================================================== */

/** Id für onclick-Handler/HTML: String aus [A-Za-z0-9_-]{1,64} (Text oder Zahl), sonst ''. */
function gsSafeId(v) {
  if (typeof v !== 'string' && !(typeof v === 'number' && isFinite(v))) return '';
  const s = String(v);
  return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : '';
}

/** Zahl für HTML: endliche Zahl (auch als Text wie '42'), sonst fallback (Standard 0); null bleibt null. */
function gsSafeNum(v, fallback) {
  if (v === null) return null;
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n === 'number' && isFinite(n)) return n;
  return fallback === undefined ? 0 : fallback;
}

/**
 * Für sanitize-Hooks der Roster-Spiele: verwirft Einträge mit ungültiger Id (gsSafeId) in
 * players, turnOrder und currentRound. round: { ids: [Einzelfelder → null], lists: [Id-Listen],
 * maps: [Schlüssel = Id], votes: [Schlüssel UND Wert = Id] }. null und fehlende Felder bleiben,
 * wie sie sind (gefilterte Stände enthalten sie regulär nicht; mutate schreibt den Stand zurück).
 */
function gsDropBadIds(gs, round) {
  const cfg = round || {}, r = gs.currentRound;
  const ok = id => gsSafeId(id) !== '';
  if (Array.isArray(gs.players)) gs.players = gs.players.filter(p => p && ok(p.id));
  if (Array.isArray(gs.turnOrder)) gs.turnOrder = gs.turnOrder.filter(ok);
  if (!r || typeof r !== 'object') return gs;
  (cfg.ids || []).forEach(f => { if (r[f] != null && !ok(r[f])) r[f] = null; });
  (cfg.lists || []).forEach(f => { if (Array.isArray(r[f])) r[f] = r[f].filter(ok); });
  const clean = (f, checkValue) => {
    const m = r[f];
    if (!m || typeof m !== 'object') return;
    Object.keys(m).forEach(k => { if (!ok(k) || (checkValue && m[k] != null && !ok(m[k]))) delete m[k]; });
  };
  (cfg.maps || []).forEach(f => clean(f, false));
  (cfg.votes || []).forEach(f => clean(f, true));
  return gs;
}

/**
 * Sekunden, seit dieses Gerät die Frage `id` zum ersten Mal gezeigt hat. Gemerkt unter `key`
 * in sessionStorage (übersteht F5, gilt nur für diesen Tab, eigene Uhr): so startet ein
 * Fragen-Timer nach dem Neuladen nicht wieder bei der vollen Zeit. Je key nur eine Frage.
 */
function gsElapsedSec(key, id) {
  const now = Date.now();
  try {
    const m = /^(\d+)\|([\s\S]*)$/.exec(sessionStorage.getItem(key) || '');
    if (m && m[2] === String(id) && Number(m[1]) <= now) return Math.floor((now - Number(m[1])) / 1000);
    sessionStorage.setItem(key, now + '|' + id);
  } catch (e) {}
  return 0;
}

/** Storage-Fabrik: Code, save/load, CAS-mutate, Registry, SSE/Polling, localStorage-Fallback. */
function gsCreateStorage(cfg) {
  cfg = cfg || {};
  if (typeof cfg.apiPrefix !== 'string') throw new Error('gsCreateStorage: apiPrefix (String) fehlt');
  if (typeof cfg.lsKey !== 'function') throw new Error('gsCreateStorage: lsKey (Funktion) fehlt');

  const ident = x => x;
  const prefix      = cfg.apiPrefix;
  const lsKey       = cfg.lsKey;
  const scanPrefix  = typeof cfg.lsScanPrefix === 'string' ? cfg.lsScanPrefix : null;
  const serialize   = typeof cfg.serialize === 'function' ? cfg.serialize : ident;
  const deserialize = typeof cfg.deserialize === 'function' ? cfg.deserialize : ident;
  const sanitize    = typeof cfg.sanitize === 'function' ? cfg.sanitize : ident;
  const useProtocol = cfg.serverCheck === 'protocol';
  const viewerFilter = !!cfg.viewerFilter;
  const stripTaken  = cfg.stripTakenTeams !== false;
  const cacheLoads  = !!cfg.cacheLoads;
  const pollMs      = cfg.pollMs > 0 ? cfg.pollMs : 1000;
  // 0 = nach SSE-Fehler nie wieder SSE (dauerhaft Polling); ungültig/fehlend → 10000
  const sseRetryMs  = cfg.sseRetryMs === 0 ? 0 : (cfg.sseRetryMs > 0 ? cfg.sseRetryMs : 10000);
  const defaultTitle = cfg.defaultTitle || 'Spiel';
  const LS_POLL_MS  = 500;   // localStorage-Poll offline (fest)
  const RECONNECT_MS = 500;  // SSE-Event 'reconnect' → so lange warten
  const ADMIN_KEY   = 'LP-Spiele-2026';

  let code = null, viewerId = null;
  let serverOk = null, serverCheckedAt = 0, serverPending = null;

  // apiBase bei JEDER Anfrage neu auswerten (Labyrinth: aus location.pathname)
  const base = () => (typeof cfg.apiBase === 'function' ? cfg.apiBase() : (cfg.apiBase || '../api.php'));
  const url  = (f, c) => base() + '?f=' + prefix + f + (c !== undefined ? '&code=' + c : '');
  const vpOf = id => (viewerFilter && id ? '&playerId=' + encodeURIComponent(id) : '');
  const vp   = () => vpOf(viewerId);
  const norm = c => (c ? String(c).toUpperCase() : null);
  const isFile = () => typeof location !== 'undefined' && location.protocol === 'file:';
  const inState = d => sanitize(deserialize(d));
  const lsWrite = (c, gs) => { try { localStorage.setItem(lsKey(c), JSON.stringify(serialize(gs))); } catch (e) {} };
  // takenTeams aus dem gespeicherten Stand (Array) oder null
  const storedTaken = c => {
    try { const t = JSON.parse(localStorage.getItem(lsKey(c))).takenTeams; return Array.isArray(t) ? t : null; } catch (e) { return null; }
  };
  const lsMirror = (c, d) => { try { localStorage.setItem(lsKey(c), JSON.stringify(d)); } catch (e) {} };  // roh (cacheLoads)
  const postJson = (u, payload) => fetch(u, {
    method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' }
  });

  // Stand laden; viewer() liefert den playerId-Anhang (load: aktuelle Id, mutate: feste Id)
  async function loadAs(c, viewer) {
    c = norm(c) || code;
    if (!c) return null;
    if (await api.checkServer()) {
      try {
        const r = await fetch(url('game', c) + viewer());
        if (r.ok) {
          const d = await r.json();
          if (d && d.meta) { if (cacheLoads) lsMirror(c, d); return inState(d); }
          if (cacheLoads) return null;   // Spiel gelöscht – nicht aus dem Cache wiederbeleben
        }
      } catch (e) {}
    }
    const s = localStorage.getItem(lsKey(c));
    if (s) { try { return inState(JSON.parse(s)); } catch (e) {} }
    return null;
  }

  const api = {
    setCode(c) { code = norm(c); },
    getCode() { return code; },
    setViewerId(id) { viewerId = id ? String(id) : null; },

    generateCode() {
      const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // kein O/I/0/1
      let s = '';
      for (let i = 0; i < 4; i++) s += ch[Math.floor(Math.random() * ch.length)];
      return s;
    },

    // Positiv dauerhaft gecacht; negativ 15 s (wie QpStorage: ein einzelner
    // Timeout im Schul-WLAN darf das Gerät nicht dauerhaft offline schalten)
    async checkServer() {
      if (isFile()) return false;
      if (useProtocol) return true;
      if (serverOk === true) return true;
      if (serverOk === false && Date.now() - serverCheckedAt < 15000) return false;
      if (serverPending) return serverPending;
      serverPending = (async () => {
        try {
          const sig = (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(2000) : undefined;
          await fetch(url('game', 'PING'), { method: 'HEAD', signal: sig });
          serverOk = true;              // jede HTTP-Antwort (auch 404) = erreichbar
        } catch (e) { serverOk = false; serverCheckedAt = Date.now(); }
        serverPending = null;
        return serverOk;
      })();
      return serverPending;
    },

    // Voll in localStorage; Server ohne takenTeams (Server merged das Feld),
    // außer withTakenTeams (Spielstart/Reset) oder stripTakenTeams:false.
    // Ohne Server gilt dieselbe Regel lokal: takenTeams kommt aus dem gespeicherten
    // Stand, damit ein Beitritt aus einem anderen Fenster nicht verloren geht.
    async save(gs, opts) {
      opts = opts || {};
      const c = opts.code ? norm(opts.code) : code;   // vor dem ersten await binden
      if (!c) return null;
      const full = serialize(gs);
      const strip = stripTaken && !opts.withTakenTeams && !!full;
      const before = strip ? storedTaken(c) : null;
      const write = taken => {
        const raw = JSON.stringify(taken ? Object.assign({}, full, { takenTeams: taken }) : full);
        try { localStorage.setItem(lsKey(c), raw); } catch (e) {}
        return raw;
      };
      const raw = write(isFile() ? before : null);
      if (!(await api.checkServer())) {
        // Hat während der Prüfung ein anderes Fenster geschrieben, gilt dessen Belegung
        if (strip && !isFile()) {
          const taken = (localStorage.getItem(lsKey(c)) !== raw && storedTaken(c)) || before;
          if (taken) write(taken);
        }
        return null;
      }
      let payload = full;
      if (strip && 'takenTeams' in full) {
        payload = Object.assign({}, full);
        delete payload.takenTeams;
      }
      try {
        const r = await postJson(url('game', c), payload);
        if (!r.ok) return null;
        return await r.json().catch(() => null);
      } catch (e) { return null; }
    },

    async load(c) { return loadAs(c, vp); },

    // Compare-and-Swap: fn(draft) ändert den Entwurf (return false = Abbruch);
    // bei 409 liefert der Server den aktuellen Stand → fn erneut darauf anwenden.
    // Die Viewer-Id gilt ab Beginn für den ganzen Aufruf (GET und alle POSTs): wird sie
    // zwischendurch gelöscht (Kick, forget), darf kein gefilterter Stand ohne playerId
    // beim Server ankommen – der hielte ihn für einen Lehrkraft-Save.
    async mutate(fn, opts) {
      opts = opts || {};
      const c = opts.code ? norm(opts.code) : code;
      if (!c) return null;
      const tries = opts.tries > 0 ? opts.tries : 6;
      const viewer = vp();
      let state = await loadAs(c, () => viewer);
      if (!state) return null;
      for (let i = 0; i < tries; i++) {
        const draft = deserialize(JSON.parse(JSON.stringify(serialize(state))));
        if (fn(draft) === false) return null;
        if (!(await api.checkServer())) { lsWrite(c, draft); return draft; }
        const payload = Object.assign({}, serialize(draft), { _baseRev: state._rev || 0 });
        try {
          const r = await postJson(url('game', c) + viewer, payload);
          if (r.status === 409) {
            const cur = await r.json();
            if (cur && cur.meta) { state = inState(cur); continue; }
            return null;
          }
          if (r.ok) {
            const j = await r.json().catch(() => ({}));
            if (j && j.rev) draft._rev = j.rev;
            lsWrite(c, draft);
            return sanitize(draft);
          }
        } catch (e) {}
        return null;
      }
      return null; // zu viele Konflikte
    },

    async loadGamesRegistry() {
      if (await api.checkServer()) {
        try { const r = await fetch(url('games')); if (r.ok) return await r.json(); } catch (e) {}
      }
      // Fallback: alle Spielstände mit lsScanPrefix scannen
      const reg = {};
      if (!scanPrefix) return reg;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf(scanPrefix) !== 0) continue;
        try {
          const d = JSON.parse(localStorage.getItem(k));
          if (d && d.meta) reg[k.slice(scanPrefix.length)] = {
            title: d.meta.title || defaultTitle, status: d.phase || 'setup', updatedAt: d.meta.createdAt || ''
          };
        } catch (e) {}
      }
      return reg;
    },

    async deleteGame(c) {
      c = norm(c);
      if (!c) return;
      localStorage.removeItem(lsKey(c));
      if (await api.checkServer()) {
        try { await fetch(url('game', c), { method: 'DELETE', headers: { 'X-Admin-Key': ADMIN_KEY } }); } catch (e) {}
      }
    },

    // SSE → bei Fehler Polling (pollMs), nach sseRetryMs SSE erneut (0 = nie);
    // ohne Server localStorage-Poll. cb nur bei geändertem Inhalt.
    subscribe(c, cb) {
      c = norm(c);
      let stopped = false, src = null, lastRaw = '';
      let pollTimer = null, retryTimer = null, reconnectTimer = null;

      const emit = raw => {
        if (stopped || raw === lastRaw) return;
        lastRaw = raw;
        let d;
        try { d = JSON.parse(raw); } catch (e) { return; }
        if (d && d.meta) cb(inState(d));
      };
      // Roh spiegeln (nur Stände mit meta); false = kein gültiges JSON
      const mirrorRaw = raw => {
        let d;
        try { d = JSON.parse(raw); } catch (e) { return false; }
        if (d && d.meta) lsMirror(c, d);
        return true;
      };
      const closeSrc = () => { if (src) { src.close(); src = null; } };
      const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };

      const startSSE = () => {
        if (stopped) return;
        src = new EventSource(url('sse', c) + vp());
        src.onmessage = e => {
          // Auch SSE-Stände spiegeln: sonst liefert der Cache-Rückfall im Poll einen älteren
          // Stand (z. B. setup) und der Guard hält das für einen Reset
          if (cacheLoads && !stopped) mirrorRaw(e.data);
          emit(e.data);
        };
        src.addEventListener('reconnect', () => {
          closeSrc();
          if (!stopped) reconnectTimer = setTimeout(() => { reconnectTimer = null; startSSE(); }, RECONNECT_MS);
        });
        src.onerror = () => { closeSrc(); if (!stopped) startPoll(); };
      };
      const startPoll = () => {
        if (stopped || pollTimer) return;
        const pollOnce = async () => {
          const r = await fetch(url('game', c) + vp());
          if (stopped || !r.ok) return r.ok;
          const raw = await r.text();
          if (cacheLoads && !stopped && !mirrorRaw(raw)) return false;   // kaputtes JSON → Cache
          emit(raw);   // emit prüft stopped erneut
          return true;
        };
        const poll = async () => {
          if (stopped) return;
          let ok = false;
          try { ok = await pollOnce(); } catch (e) {}
          if (!ok && cacheLoads) { const s = localStorage.getItem(lsKey(c)); if (s) emit(s); }
        };
        poll();
        pollTimer = setInterval(poll, pollMs);
        if (sseRetryMs > 0) retryTimer = setTimeout(() => { retryTimer = null; stopPoll(); startSSE(); }, sseRetryMs);
      };
      const startLocalPoll = () => {
        if (stopped || pollTimer) return;
        pollTimer = setInterval(() => {
          const s = localStorage.getItem(lsKey(c));
          if (s) emit(s);
        }, LS_POLL_MS);
      };

      (async () => {
        const ok = await api.checkServer();
        if (stopped) return;
        if (ok) startSSE(); else startLocalPoll();
      })();

      return {
        unsubscribe() {
          stopped = true;
          closeSrc();
          stopPoll();
          if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
          if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        }
      };
    }
  };
  return api;
}

/** Spielwähler (Lehrkraft-Startscreen): Spielliste, Code-Beitritt, Neu/Öffnen/Löschen, Code-Badge. */
function gsCreateSelector(cfg) {
  cfg = cfg || {};
  const storage = cfg.storage;
  if (!storage || typeof storage.loadGamesRegistry !== 'function') {
    throw new Error('gsCreateSelector: storage (Ergebnis von gsCreateStorage) fehlt');
  }
  const viewUrl = typeof cfg.viewUrl === 'function' ? cfg.viewUrl : c => 'view.html?code=' + c;
  const pageUrl = typeof cfg.pageUrl === 'function' ? cfg.pageUrl : c => 'index.html' + (c ? '?code=' + c : '');
  const statusLabels = cfg.statusLabels || { playing: '🟢 Läuft', finished: '🏁 Beendet' };
  const defaultTitle = cfg.defaultTitle || 'Spiel';
  const dateOpts = cfg.dateOptions || { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' };
  const bannerLinks = Array.isArray(cfg.bannerLinks) && cfg.bannerLinks.length
    ? cfg.bannerLinks : [{ label: 'Link ↗', url: viewUrl }];
  const showExpiry = cfg.expiryHint !== false;   // false → kein „· Xh Ym übrig" (Just One/Insider/Hochstapler)
  const bannerId = cfg.bannerId || 'code-banner';
  const DEFAULT_BANNER_STYLE = 'position:fixed;bottom:12px;right:12px;z-index:999;background:var(--bg-card,#1a2744);color:var(--text-primary,#fff);border-radius:12px;padding:10px 16px;font-size:.85rem;box-shadow:0 2px 12px rgba(0,0,0,.4);display:flex;align-items:center;gap:10px;';
  // null = kein Inline-Stil (auch nicht an .code-val und Links) → Spiel-CSS gilt
  const bannerStyle = cfg.bannerStyle === null ? null : (typeof cfg.bannerStyle === 'string' ? cfg.bannerStyle : DEFAULT_BANNER_STYLE);
  const renderBanner = typeof cfg.renderBanner === 'function' ? cfg.renderBanner : null;
  const TTL_MS = 24 * 3600000; // Auto-Cleanup der Spiele (api.php): 24 h nach letztem Update

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const screen = id => {
    if (typeof cfg.showScreen === 'function') cfg.showScreen(id);
    else if (typeof showScreen === 'function') showScreen(id);
  };
  const confirmDelete = typeof cfg.confirmDelete === 'function'
    ? cfg.confirmDelete : code => confirm('Spiel ' + code + ' wirklich löschen?');

  const api = {
    /** Spielwähler-Screen zeigen und Kartenliste aus der Registry rendern. */
    async show() {
      screen('game-selector');
      const list = document.getElementById('gs-game-list');
      list.innerHTML = '<p class="gs-empty">Lade Spiele…</p>';
      const registry = await storage.loadGamesRegistry();
      // Nur gültige Codes (wie requireValidCode in api.php): sie landen in onclick-Handlern
      const entries = Object.entries(registry || {}).filter(([code]) => /^[A-Z0-9]{4,6}$/.test(code));
      if (entries.length === 0) { list.innerHTML = '<p class="gs-empty">Noch keine Spiele vorhanden.</p>'; return; }
      entries.sort((a, b) => (b[1].updatedAt || b[1].createdAt || '').localeCompare(a[1].updatedAt || a[1].createdAt || ''));
      list.innerHTML = entries.map(([code, info]) => {
        const statusLabel = statusLabels[info.status] || '⚙ Setup';
        const date = info.updatedAt ? new Date(info.updatedAt).toLocaleDateString('de-AT', dateOpts) : '';
        const ts = info.updatedAt || info.createdAt;
        let expiryHint = '';
        if (ts && showExpiry) {
          const rem = TTL_MS - (Date.now() - new Date(ts).getTime());
          if (rem > 0) { const h = Math.floor(rem / 3600000), m = Math.floor((rem % 3600000) / 60000); expiryHint = ` · ${h}h ${m}m übrig`; }
        }
        const c = esc(code);
        return `<div class="gs-game-card" onclick="window._gsEnter('${c}')">
      <div class="gs-game-code">${c}</div>
      <div class="gs-game-info">
        <div class="gs-game-title">${esc(info.title || defaultTitle)}</div>
        <div class="gs-game-meta">${statusLabel} · ${date}${expiryHint}</div>
      </div>
      <div class="gs-game-actions">
        <button class="gs-btn-delete" onclick="event.stopPropagation();window._gsDelete('${c}')">✕</button>
      </div>
    </div>`;
      }).join('');
    },

    /** Schüler: Code aus #gs-code-input prüfen und zur Schüleransicht navigieren. */
    joinAsStudent() {
      const input = document.getElementById('gs-code-input');
      const errEl = document.getElementById('gs-join-error');
      const code = (input ? input.value : '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (errEl) errEl.textContent = '';
      if (!code || code.length < 4) { if (errEl) errEl.textContent = 'Bitte 4-stelligen Code eingeben.'; return; }
      window.location.href = viewUrl(code);
    },

    /** Lehrkraft: neues Spiel anlegen (Code + Skeleton speichern), dann onCreated. */
    async create() {
      const code = storage.generateCode();
      storage.setCode(code);
      const gs = typeof cfg.createSkeleton === 'function' ? cfg.createSkeleton(code) : { meta: { gameCode: code, title: defaultTitle, createdAt: new Date().toISOString() }, phase: 'setup' };
      await storage.save(gs);
      window.history.replaceState({}, '', pageUrl(code));
      if (typeof cfg.onCreated === 'function') await cfg.onCreated(code, gs);
      return code;
    },

    /** Lehrkraft: bestehendes Spiel öffnen; fehlt es, Hinweis + Spielwähler. */
    async enter(code) {
      storage.setCode(code);
      const gs = await storage.load(code);
      if (!gs) { alert('Spiel nicht gefunden.'); await api.show(); return; }
      window.history.replaceState({}, '', pageUrl(code));
      if (typeof cfg.onEnter === 'function') await cfg.onEnter(code, gs);
    },

    /** Lehrkraft: Spiel nach Rückfrage löschen, Liste neu rendern. */
    async remove(code) {
      if (!confirmDelete(code)) return;
      await storage.deleteGame(code);
      await api.show();
    },

    /** Fixiertes Code-Badge unten rechts (einmalig; danach nur .code-val aktualisieren). */
    showCodeBanner() {
      const code = storage.getCode(); if (!code) return;
      const existing = document.getElementById(bannerId);
      const val = existing && existing.parentNode ? existing.querySelector('.code-val') : null;
      if (val) { val.textContent = code; return; }
      const b = document.createElement('div');
      b.id = bannerId;
      if (bannerStyle !== null) b.style.cssText = bannerStyle;
      const st = s => (bannerStyle === null ? '' : ' style="' + s + '"');
      // renderBanner: Spiel liefert das innere HTML (muss .code-val enthalten)
      b.innerHTML = renderBanner ? renderBanner(code)
        : '<span>📱 Schüler:</span><strong class="code-val"' + st('font-size:1.2rem;letter-spacing:2px') + '>' + code + '</strong>' +
          bannerLinks.map(l => '<a href="' + l.url(code) + '" target="_blank"' + st('color:var(--accent);font-size:.8rem;text-decoration:none') + '>' + l.label + '</a>').join('');
      document.body.appendChild(b);
    },

    /** Zurück zum Spielwähler: onReset (z. B. Abo beenden), Code löschen, URL, Banner weg. */
    async resetToSelector() {
      if (typeof cfg.onReset === 'function') cfg.onReset();
      storage.setCode(null);
      window.history.replaceState({}, '', pageUrl(null));
      const banner = document.getElementById(bannerId); if (banner) banner.remove();
      await api.show();
    }
  };
  return api;
}

/* ============================================================================
 * Session-Guard — gemeinsame Beitritts-/Reset-Regel für Schülergeräte
 * ============================================================================
 * Verbindlich für alle Spiele mit festen Teams auf Schülergeräten
 * (Risiko-Quiz, QuizPfad, Leiterspiel, Schiffeversenken, Labyrinth):
 *
 *  1. Beitreten erst nach Spielstart: Solange das Spiel im Setup ist, sieht
 *     das Schülergerät nur „Warte auf den Spielstart…" — die Teamwahl kommt
 *     erst, wenn die Lehrkraft startet (sonst wählen Schüler Teams, die im
 *     Spiel gar nicht vorkommen).
 *  2. Reset durch die Lehrkraft: Jedes Gerät, das das Spiel bereits laufend
 *     gesehen hat, wird abgemeldet und landet wieder auf der Code-Eingabe.
 *     Erkennung: Spiel wieder im Setup ODER `resetCount` hat sich geändert
 *     (fängt auch Reset + schnellen Neustart zwischen zwei Polls ab).
 *  Tafel-/Board-Ansichten werden nicht abgemeldet (sie warten einfach).
 *
 * Lehrkraft-Seite: bei JEDEM Zurücksetzen `sgMarkReset(state)` aufrufen.
 * Schüler-Seite:   pro Gerät einen Guard anlegen und in jedem State-Update
 *                  ZUERST `guard.check(state)` aufrufen.
 *
 *   const guard = sgCreateGuard({
 *     isStarted: s => s.phase !== 'setup',      // spielspezifisch
 *     loginUrl:  'index.html',                  // Seite mit Code-Eingabe
 *     storageKeys: () => ['qp_myteam_' + code], // gespeicherte Teamwahl löschen
 *     onKick:    () => { sub && sub.unsubscribe(); },  // Sync stoppen
 *     showMessage: msg => showWait(msg),        // Meldung anzeigen
 *     exempt:    isBoardView                    // Tafel: nie abmelden
 *   });
 *   function onUpdate(s) {
 *     const r = guard.check(s);
 *     if (r === 'kicked') return;
 *     if (r === 'waiting') { showWait(SG_WAIT_TEXT); return; }
 *     ... // 'started' → normale Logik inkl. Teamwahl
 *   }
 * ========================================================================== */

var SG_WAIT_TEXT  = '⏳ Warte auf den Spielstart… Sobald die Lehrkraft das Spiel startet, kannst du dein Team wählen.';
var SG_RESET_TEXT = '🔄 Das Spiel wurde zurückgesetzt. Bitte den Spielcode neu eingeben…';

/** Lehrkraft: beim Zurücksetzen aufrufen (vor dem Speichern). */
function sgMarkReset(state) {
  if (!state) return state;
  state.resetCount = (state.resetCount || 0) + 1;
  if (Array.isArray(state.takenTeams)) state.takenTeams = [];
  return state;
}

/** Schülergerät: Guard anlegen (siehe Kopfkommentar). */
function sgCreateGuard(opts) {
  var o = opts || {};
  var seenStarted = false;
  var knownReset  = null;
  var kicked      = false;

  function kick() {
    if (kicked) return;
    kicked = true;
    try { (o.storageKeys ? o.storageKeys() : []).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    try { if (o.onKick) o.onKick(); } catch (e) {}
    try { if (o.showMessage) o.showMessage(SG_RESET_TEXT); } catch (e) {}
    setTimeout(function () { window.location.href = o.loginUrl || 'index.html'; }, o.delayMs != null ? o.delayMs : 2500);
  }

  return {
    /** → 'kicked' | 'waiting' | 'started' */
    check: function (state) {
      if (kicked) return 'kicked';
      if (!state) return 'waiting';
      var exempt  = typeof o.exempt === 'function' ? o.exempt() : !!o.exempt;
      var started = !!o.isStarted(state);
      var rc      = state.resetCount || 0;
      if (!exempt && seenStarted && (!started || (knownReset !== null && rc !== knownReset))) {
        kick();
        return 'kicked';
      }
      if (!started) { seenStarted = false; return 'waiting'; }
      seenStarted = true;
      knownReset  = rc;
      return 'started';
    },
    isKicked: function () { return kicked; },
    kick: kick
  };
}

/* ============================================================================
 * Team-Beitritt gsCreateTeamSeat(cfg) — exklusive Teamwahl, Lehrkraft-Kick,
 * Kick-Erkennung, Auto-Reconnect; angebunden an sgCreateGuard (oben).
 * Ersetzt selectTeam/handleKicked/kickTeam-Duplikate (QuizPfad, Labyrinth,
 * Schiffeversenken). Rendering der Teamliste bleibt im Spiel.
 *
 *   const seat = gsCreateTeamSeat({
 *     storage: _qpCore,                        // Pflicht: gsCreateStorage-Objekt
 *     exclusive: true,                         // false = nur lokal merken (kein takenTeams)
 *     savedKey: c => 'qp_myteam_' + c,         // null = Teamwahl nicht speichern
 *     teamIds: gs => (gs.teams||[]).map(t => t.id),   // Standard: Index (bzw. t.id)
 *     guard: { isStarted: s => s.phase !== 'setup', loginUrl: 'view.html',
 *              onKick: () => {…}, showMessage: m => showWait(m), exempt, delayMs,
 *              storageKeys }                  // weitere Schlüssel; savedKey löscht der Sitz selbst
 *   });
 *   seat.join(code)          neuer Beitritt: frischer Guard, eigenes Team vergessen
 *   seat.claim(code, id)     → neuer Stand | false (belegt/unbekannt/zurückgesetzt) | null (Fehler);
 *                              nicht exklusiv → true (kein Storage-Aufruf)
 *                              Gespeichert wird savedKey = Team-Id (reine Zahl) und daneben
 *                              savedKey + '_rc' = "<teamId>|<resetCount>" des Stands nach claim
 *   seat.release(code, id)   Lehrkraft-Kick (mutate, takenTeams -= id) → Stand | null
 *   seat.reconnect(code, gs) gespeicherte Wahl übernehmen → Team-Id | null (Eintrag gelöscht);
 *                              verworfen auch, wenn seit dem claim zurückgesetzt wurde
 *                              (resetCount im Zusatz ≠ gs.resetCount, fehlend = 0). Ohne Zusatz
 *                              (Wahl aus der Zeit vor ?v=7) zählt nur takenTeams wie früher
 *   seat.check(gs)           'kicked' | 'waiting' | 'started' | 'lost-seat'
 *                              (ZUERST Guard, dann takenTeams-Prüfung; ohne guard: nie
 *                              'kicked'/'waiting')
 *   seat.saved(code) · seat.team() · seat.forget(code)
 * Reihenfolge: IMMER zuerst seat.join(code) (beim Beitritt bzw. Code-Eingabe), erst
 * danach check/claim/reconnect — sonst kennt der Sitz den Code nicht und löscht beim
 * Guard-Kick den savedKey nicht.
 * Reset-Grenze (N26, nur mit guard): claim liefert auch dann false, wenn das Spiel nicht
 * gestartet ist oder einen anderen resetCount hat als der zuletzt per check gesehene
 * gestartete Stand – der Guard würde das Gerät gleich abmelden, der Platz bliebe belegt.
 * Nach false deshalb den frischen Stand durch das normale State-Update (check) geben und
 * nicht nur die Teamliste neu zeichnen, sonst wird jeder weitere Versuch abgelehnt.
 * claim/release laufen über storage.mutate (CAS, sendet takenTeams) — nie über save().
 * Rev-Grenze (AP-3.fix1): claim bzw. reconnect merken sich die _rev des Stands, der den
 * eigenen Platz belegt. check() wertet einen Stand mit kleinerer _rev (verspätet
 * zugestellt: SSE-Puffer, Poll von vor dem claim) NICHT als Sitzverlust. Stände ohne
 * _rev und Stände mit _rev >= Grenze (Kick durch die Lehrkraft) → 'lost-seat' wie
 * bisher. join/forget/lost-seat setzen die Grenze zurück; der Guard läuft unabhängig.
 * ========================================================================== */
function gsCreateTeamSeat(cfg) {
  cfg = cfg || {};
  const storage = cfg.storage;
  if (!storage || typeof storage.mutate !== 'function') throw new Error('gsCreateTeamSeat: storage (gsCreateStorage-Objekt) fehlt');
  const exclusive = cfg.exclusive !== false;
  const savedKey  = typeof cfg.savedKey === 'function' ? cfg.savedKey : null;
  const teamIds   = typeof cfg.teamIds === 'function' ? cfg.teamIds
    : gs => (gs && Array.isArray(gs.teams) ? gs.teams : []).map((t, i) => (t && t.id != null ? t.id : i));
  const g = cfg.guard || null;
  const norm = c => (c ? String(c).toUpperCase() : null);

  let curCode = null;   // Code des aktuellen Beitritts
  let mine = null;      // eigene Team-Id
  let guard = null;
  let seatRev = null;   // _rev des Stands, der den eigenen Platz belegt (nur für curCode)
  let seen = null;      // zuletzt per check gesehener gestarteter Stand: { resets, rev }

  const hasTeam = (gs, id) => teamIds(gs).indexOf(id) !== -1;
  const revOf = gs => (gs && typeof gs._rev === 'number' && gs._rev > 0 ? gs._rev : null);
  // Zusatz zur gespeicherten Wahl (resetCount): eigener Schlüssel, savedKey bleibt eine reine Zahl
  const rcKey = c => savedKey(c) + '_rc';
  const resetsOf = gs => (gs && gs.resetCount) || 0;
  const lsSet = (c, id, gs) => {
    if (!savedKey || !c) return;
    try {
      localStorage.setItem(savedKey(c), String(id));
      if (gs) localStorage.setItem(rcKey(c), id + '|' + resetsOf(gs)); else localStorage.removeItem(rcKey(c));
    } catch (e) {}
  };
  const lsDel = c => {
    if (savedKey && c) try { localStorage.removeItem(savedKey(c)); localStorage.removeItem(rcKey(c)); } catch (e) {}
  };
  // true = seit dem claim wurde zurückgesetzt. Der Zusatz gilt nur für genau dieses Team
  // (eine noch gecachte Altseite überschreibt nur savedKey); ohne passenden Zusatz: false
  const resetSince = (c, id, gs) => {
    let v = null;
    try { v = localStorage.getItem(rcKey(c)); } catch (e) {}
    const m = /^(-?\d+)\|(\d+)$/.exec(v || '');
    return !!m && Number(m[1]) === id && Number(m[2]) !== resetsOf(gs);
  };

  // Reset oder Neustart, den dieses Gerät noch nicht gesehen hat? Ein Stand, der älter ist
  // als der gesehene (Cache bei Netzfehler), zählt nicht: darüber entscheidet der Server (409)
  const resetUnseen = gs => {
    if (!g) return false;
    const rev = revOf(gs);
    if (seen && seen.rev !== null && rev !== null && rev < seen.rev) return false;
    return !g.isStarted(gs) || (seen !== null && resetsOf(gs) !== seen.resets);
  };

  function makeGuard() {
    if (!g) return null;
    return sgCreateGuard({
      isStarted: g.isStarted,
      loginUrl: g.loginUrl,
      delayMs: g.delayMs,
      exempt: g.exempt,
      storageKeys: () => {
        const keys = savedKey && curCode ? [savedKey(curCode), rcKey(curCode)] : [];
        return keys.concat(g.storageKeys ? g.storageKeys() : []);
      },
      onKick: () => { mine = null; if (g.onKick) g.onKick(); },
      showMessage: g.showMessage
    });
  }
  // Erster Code übernimmt den vorhandenen Guard; Codewechsel = neuer Beitritt
  function useCode(c) { if (curCode === null) curCode = c; else if (c !== curCode) api.join(c); }

  const api = {
    join(code) {
      curCode = norm(code);
      mine = null;
      seatRev = null;
      seen = null;
      guard = makeGuard();
    },

    team() { return mine; },

    saved(code) {
      const c = norm(code) || curCode;
      if (!savedKey || !c) return null;
      let v = null;
      try { v = localStorage.getItem(savedKey(c)); } catch (e) {}
      if (v === null) return null;
      const n = parseInt(v, 10);
      return isNaN(n) ? null : n;
    },

    async claim(code, teamId) {
      const c = norm(code) || curCode;
      if (!c) return null;
      useCode(c);
      if (!exclusive) { mine = teamId; lsSet(c, teamId); return true; }
      let blocked = false;
      const res = await storage.mutate(draft => {
        const taken = Array.isArray(draft.takenTeams) ? draft.takenTeams.slice() : [];
        if (resetUnseen(draft) || !hasTeam(draft, teamId) || taken.indexOf(teamId) !== -1) { blocked = true; return false; }
        taken.push(teamId);
        draft.takenTeams = taken;
      }, { code: c });
      if (blocked) return false;
      if (!res) return null;
      if ((res.takenTeams || []).indexOf(teamId) === -1) return false;
      mine = teamId;
      seatRev = revOf(res);
      lsSet(c, teamId, res);
      return res;
    },

    async release(code, teamId) {
      const c = norm(code) || curCode;
      if (!c) return null;
      const res = await storage.mutate(draft => {
        draft.takenTeams = (draft.takenTeams || []).filter(id => id !== teamId);
      }, { code: c });
      return res || null;
    },

    reconnect(code, gs) {
      const c = norm(code) || curCode;
      if (!c) return null;
      useCode(c);
      const tid = api.saved(c);
      if (tid === null) return null;
      const ok = gs && hasTeam(gs, tid) && !resetSince(c, tid, gs) &&
        (!exclusive || !Array.isArray(gs.takenTeams) || gs.takenTeams.indexOf(tid) !== -1);
      if (!ok) { lsDel(c); mine = null; seatRev = null; return null; }
      mine = tid;
      seatRev = revOf(gs);
      return tid;
    },

    check(gs) {
      if (g && !guard) guard = makeGuard();
      if (guard) {
        const r = guard.check(gs);
        if (r !== 'started') return r;
        seen = { resets: resetsOf(gs), rev: revOf(gs) };
      }
      if (exclusive && mine !== null && gs && Array.isArray(gs.takenTeams) &&
          gs.takenTeams.indexOf(mine) === -1) {
        const rev = revOf(gs);
        if (seatRev !== null && rev !== null && rev < seatRev) return 'started'; // verspäteter Altstand
        api.forget(curCode);
        return 'lost-seat';
      }
      return 'started';
    },

    forget(code) {
      lsDel(norm(code) || curCode);
      mine = null;
      seatRev = null;
    }
  };
  return api;
}

/* ============================================================================
 * Offenes Spieler-Roster gsCreateRoster(cfg) — Just One, Insider, Hochstapler.
 * Beitritt mit selbstgewähltem Namen (playerId pro Code in localStorage),
 * Lehrkraft-Kick aus players[] (+ turnOrder[]), Kick-Erkennung, Reconnect.
 * Ersetzt getOrCreatePlayerId/submitName/handleKicked/kickPlayer-Duplikate.
 *
 *   const roster = gsCreateRoster({
 *     storage: _joCore,                        // Pflicht: gsCreateStorage-Objekt (viewerFilter:true)
 *     idKey: c => 'jo_playerId_' + c,          // Pflicht: exakt heutiger Schlüssel
 *     turnOrder: true,                         // false (Hochstapler) → kick lässt turnOrder unberührt
 *     onJoin: (draft, id, name) => {…},        // optional, nur beim Neueintrag (Insider: turnOrder.push)
 *     onKick: (draft, id) => {…}               // optional, nach dem Entfernen (currentRound aufräumen)
 *   });
 *   roster.playerId(code)      vorhandene oder neue Id ('p-<zeit36>-<zufall36>'), unter idKey gespeichert
 *   roster.saved(code)         gespeicherte Id oder null (legt nichts an)
 *   roster.join(code, name)    setViewerId(Id) VOR dem Laden; mutate → players += {id,name,joinedAt}
 *                              (schon dabei → nichts speichern, geladener Stand) → Stand | null
 *   roster.kick(code, id)      mutate → players -= id, turnOrder -= id (currentTurnIdx klemmen), onKick
 *                              → Stand | null
 *   roster.reconnect(code, gs) gespeicherte Id in gs.players → Id (setViewerId); sonst Schlüssel
 *                              löschen, setViewerId(null) → null
 *   roster.isKicked(gs, id?)   Array.isArray(gs.players) && Id fehlt (id Standard: eigene Id)
 *   roster.me() · roster.forget(code)   (forget: Schlüssel löschen, setViewerId(null))
 * Rev-Grenze (wie gsCreateTeamSeat, AP-3.fix1): join bzw. reconnect merken sich die _rev
 * des Stands mit der eigenen Id. isKicked wertet für die EIGENE Id einen Stand mit
 * kleinerer _rev (verspätet zugestellt) NICHT als Kick; Stände ohne _rev und mit
 * _rev >= Grenze wie bisher. Der Viewer-Filter in api.php lässt _rev im Stand.
 * Namen kürzt/klemmt das Spiel (trim/slice bzw. sanitize-Hook des Storage).
 * ========================================================================== */
function gsCreateRoster(cfg) {
  cfg = cfg || {};
  const storage = cfg.storage;
  if (!storage || typeof storage.mutate !== 'function') throw new Error('gsCreateRoster: storage (gsCreateStorage-Objekt) fehlt');
  if (typeof cfg.idKey !== 'function') throw new Error('gsCreateRoster: idKey (Funktion) fehlt');
  const idKey = cfg.idKey;
  const useTurnOrder = cfg.turnOrder !== false;
  const onJoin = typeof cfg.onJoin === 'function' ? cfg.onJoin : null;
  const onKick = typeof cfg.onKick === 'function' ? cfg.onKick : null;
  const norm = c => (c ? String(c).toUpperCase() : null);
  const revOf = gs => (gs && typeof gs._rev === 'number' && gs._rev > 0 ? gs._rev : null);
  const setViewer = id => { if (typeof storage.setViewerId === 'function') storage.setViewerId(id); };

  let curCode = null;   // Code des aktuellen Beitritts
  let mine = null;      // eigene playerId (nach join/reconnect)
  let joinRev = null;   // _rev des Stands mit der eigenen Id (Rev-Grenze)

  const api = {
    playerId(code) {
      const c = norm(code);
      let id = null;
      try { id = localStorage.getItem(idKey(c)); } catch (e) {}
      if (!id) {
        id = 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 8);
        try { localStorage.setItem(idKey(c), id); } catch (e) {}
      }
      return id;
    },

    saved(code) {
      const c = norm(code) || curCode;
      if (!c) return null;
      try { return localStorage.getItem(idKey(c)) || null; } catch (e) { return null; }
    },

    me() { return mine; },

    async join(code, name) {
      const c = norm(code);
      if (!c) return null;
      if (c !== curCode) { curCode = c; mine = null; joinRev = null; }
      const id = api.playerId(c);
      let present = null;   // geladener Stand, falls die Id schon eingetragen ist
      setViewer(id);   // vor dem ersten Laden: schon die erste Antwort ist gefiltert
      const saved = await storage.mutate(draft => {
        if (!Array.isArray(draft.players)) draft.players = [];
        // Re-Join: nicht speichern – der Stand ist gefiltert, das Geheimwort ginge verloren
        if (draft.players.some(p => p.id === id)) { present = draft; return false; }
        draft.players.push({ id, name, joinedAt: new Date().toISOString() });
        if (onJoin) onJoin(draft, id, name);
      }, { code: c });
      const res = saved || present;
      if (!res) return null;
      mine = id;
      joinRev = revOf(res);
      return res;
    },

    async kick(code, playerId) {
      const c = norm(code) || curCode;
      if (!c) return null;
      const res = await storage.mutate(draft => {
        draft.players = (draft.players || []).filter(p => p.id !== playerId);
        if (useTurnOrder) {
          draft.turnOrder = (draft.turnOrder || []).filter(id => id !== playerId);
          if (draft.currentTurnIdx >= draft.turnOrder.length) draft.currentTurnIdx = 0;
        }
        if (onKick) onKick(draft, playerId);
      }, { code: c });
      return res || null;
    },

    reconnect(code, gs) {
      const c = norm(code);
      if (!c) return null;
      if (c !== curCode) { curCode = c; mine = null; joinRev = null; }
      const id = api.saved(c);
      if (id && gs && Array.isArray(gs.players) && gs.players.some(p => p.id === id)) {
        mine = id;
        joinRev = revOf(gs);
        setViewer(id);
        return id;
      }
      setViewer(null);
      if (id) { try { localStorage.removeItem(idKey(c)); } catch (e) {} }
      mine = null;
      joinRev = null;
      return null;
    },

    isKicked(gs, id) {
      const pid = id === undefined || id === null ? mine : id;
      if (!pid || !gs || !Array.isArray(gs.players)) return false;
      if (gs.players.some(p => p.id === pid)) return false;
      if (pid === mine && joinRev !== null) {
        const rev = revOf(gs);
        if (rev !== null && rev < joinRev) return false; // verspäteter Altstand
      }
      return true;
    },

    forget(code) {
      const c = norm(code) || curCode;
      if (c) { try { localStorage.removeItem(idKey(c)); } catch (e) {} }
      mine = null;
      joinRev = null;
      setViewer(null);
    }
  };
  return api;
}
