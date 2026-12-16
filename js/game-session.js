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
 * Ab AP-1.5 enthält diese Datei auch den Session-Guard (sgCreateGuard,
 * sgMarkReset) und ersetzt damit js/session-guard.js — eine Seite bindet
 * dann NIE beide Dateien ein.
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
 *   defaultTitle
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
 *   });
 *   Methoden: show() · create() · enter(code) · remove(code) · joinAsStudent() ·
 *             showCodeBanner() · resetToSelector()
 * Die öffentlichen Namen bleiben im Spiel als Function Declarations, die nur delegieren
 * (Hoisting, onclick-Handler): async function createNewGame(){ return selector.create(); },
 * function joinAsStudent(){ selector.joinAsStudent(); }, window._gsEnter = _gsEnter; usw.
 * Das Lehrermodus-Gate (body.teacher) bleibt im Markup/CSS des Spiels.
 *
 * Folgt in späteren APs: Session-Guard + gsCreateTeamSeat (AP-1.5), gsCreateRoster (AP-4.1).
 * Spezifikation: PLAN-spielverwaltung.md Abschnitt 4.2/4.3; Tests:
 * tests/game-session.storage.test.js, tests/game-session.selector.test.js (node tests/run-tests.js).
 * ========================================================================== */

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
  const pollMs      = cfg.pollMs > 0 ? cfg.pollMs : 1000;
  const sseRetryMs  = cfg.sseRetryMs > 0 ? cfg.sseRetryMs : 10000;
  const defaultTitle = cfg.defaultTitle || 'Spiel';
  const LS_POLL_MS  = 500;   // localStorage-Poll offline (fest)
  const RECONNECT_MS = 500;  // SSE-Event 'reconnect' → so lange warten
  const ADMIN_KEY   = 'LP-Spiele-2026';

  let code = null, viewerId = null;
  let serverOk = null, serverCheckedAt = 0, serverPending = null;

  // apiBase bei JEDER Anfrage neu auswerten (Labyrinth: aus location.pathname)
  const base = () => (typeof cfg.apiBase === 'function' ? cfg.apiBase() : (cfg.apiBase || '../api.php'));
  const url  = (f, c) => base() + '?f=' + prefix + f + (c !== undefined ? '&code=' + c : '');
  const vp   = () => (viewerFilter && viewerId ? '&playerId=' + encodeURIComponent(viewerId) : '');
  const norm = c => (c ? String(c).toUpperCase() : null);
  const isFile = () => typeof location !== 'undefined' && location.protocol === 'file:';
  const inState = d => sanitize(deserialize(d));
  const lsWrite = (c, gs) => { try { localStorage.setItem(lsKey(c), JSON.stringify(serialize(gs))); } catch (e) {} };
  const postJson = (u, payload) => fetch(u, {
    method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' }
  });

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
    // außer withTakenTeams (Spielstart/Reset) oder stripTakenTeams:false
    async save(gs, opts) {
      opts = opts || {};
      const c = opts.code ? norm(opts.code) : code;   // vor dem ersten await binden
      if (!c) return null;
      const full = serialize(gs);
      try { localStorage.setItem(lsKey(c), JSON.stringify(full)); } catch (e) {}
      if (!(await api.checkServer())) return null;
      let payload = full;
      if (stripTaken && !opts.withTakenTeams && full && 'takenTeams' in full) {
        payload = Object.assign({}, full);
        delete payload.takenTeams;
      }
      try {
        const r = await postJson(url('game', c), payload);
        if (!r.ok) return null;
        return await r.json().catch(() => null);
      } catch (e) { return null; }
    },

    async load(c) {
      c = norm(c) || code;
      if (!c) return null;
      if (await api.checkServer()) {
        try {
          const r = await fetch(url('game', c) + vp());
          if (r.ok) { const d = await r.json(); if (d && d.meta) return inState(d); }
        } catch (e) {}
      }
      const s = localStorage.getItem(lsKey(c));
      if (s) { try { return inState(JSON.parse(s)); } catch (e) {} }
      return null;
    },

    // Compare-and-Swap: fn(draft) ändert den Entwurf (return false = Abbruch);
    // bei 409 liefert der Server den aktuellen Stand → fn erneut darauf anwenden
    async mutate(fn, opts) {
      opts = opts || {};
      const c = opts.code ? norm(opts.code) : code;
      if (!c) return null;
      const tries = opts.tries > 0 ? opts.tries : 6;
      let state = await api.load(c);
      if (!state) return null;
      for (let i = 0; i < tries; i++) {
        const draft = deserialize(JSON.parse(JSON.stringify(serialize(state))));
        if (fn(draft) === false) return null;
        if (!(await api.checkServer())) { lsWrite(c, draft); return draft; }
        const payload = Object.assign({}, serialize(draft), { _baseRev: state._rev || 0 });
        try {
          const r = await postJson(url('game', c) + vp(), payload);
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

    // SSE → bei Fehler Polling (pollMs), nach sseRetryMs SSE erneut;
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
      const closeSrc = () => { if (src) { src.close(); src = null; } };
      const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };

      const startSSE = () => {
        if (stopped) return;
        src = new EventSource(url('sse', c) + vp());
        src.onmessage = e => emit(e.data);
        src.addEventListener('reconnect', () => {
          closeSrc();
          if (!stopped) reconnectTimer = setTimeout(() => { reconnectTimer = null; startSSE(); }, RECONNECT_MS);
        });
        src.onerror = () => { closeSrc(); if (!stopped) startPoll(); };
      };
      const startPoll = () => {
        if (stopped || pollTimer) return;
        const poll = async () => {
          if (stopped) return;
          try {
            const r = await fetch(url('game', c) + vp());
            if (stopped || !r.ok) return;
            const raw = await r.text();
            emit(raw);   // emit prüft stopped erneut
          } catch (e) {}
        };
        poll();
        pollTimer = setInterval(poll, pollMs);
        retryTimer = setTimeout(() => { retryTimer = null; stopPoll(); startSSE(); }, sseRetryMs);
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
      const entries = Object.entries(registry || {});
      if (entries.length === 0) { list.innerHTML = '<p class="gs-empty">Noch keine Spiele vorhanden.</p>'; return; }
      entries.sort((a, b) => (b[1].updatedAt || b[1].createdAt || '').localeCompare(a[1].updatedAt || a[1].createdAt || ''));
      list.innerHTML = entries.map(([code, info]) => {
        const statusLabel = statusLabels[info.status] || '⚙ Setup';
        const date = info.updatedAt ? new Date(info.updatedAt).toLocaleDateString('de-AT', dateOpts) : '';
        const ts = info.updatedAt || info.createdAt;
        let expiryHint = '';
        if (ts) {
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
      const existing = document.getElementById('code-banner');
      const val = existing && existing.parentNode ? existing.querySelector('.code-val') : null;
      if (val) { val.textContent = code; return; }
      const b = document.createElement('div');
      b.id = 'code-banner';
      b.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:999;background:var(--bg-card,#1a2744);color:var(--text-primary,#fff);border-radius:12px;padding:10px 16px;font-size:.85rem;box-shadow:0 2px 12px rgba(0,0,0,.4);display:flex;align-items:center;gap:10px;';
      b.innerHTML = '<span>📱 Schüler:</span><strong class="code-val" style="font-size:1.2rem;letter-spacing:2px">' + code + '</strong>' +
        bannerLinks.map(l => '<a href="' + l.url(code) + '" target="_blank" style="color:var(--accent);font-size:.8rem;text-decoration:none">' + l.label + '</a>').join('');
      document.body.appendChild(b);
    },

    /** Zurück zum Spielwähler: onReset (z. B. Abo beenden), Code löschen, URL, Banner weg. */
    async resetToSelector() {
      if (typeof cfg.onReset === 'function') cfg.onReset();
      storage.setCode(null);
      window.history.replaceState({}, '', pageUrl(null));
      const banner = document.getElementById('code-banner'); if (banner) banner.remove();
      await api.show();
    }
  };
  return api;
}
