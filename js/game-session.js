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
 * Folgt in späteren APs: gsCreateSelector (AP-1.4), Session-Guard +
 * gsCreateTeamSeat (AP-1.5), gsCreateRoster (AP-4.1).
 * Spezifikation: PLAN-spielverwaltung.md Abschnitt 4.2; Tests:
 * tests/game-session.storage.test.js (node tests/run-tests.js).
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
