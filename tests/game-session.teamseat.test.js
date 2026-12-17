'use strict';
// Kern-Tests fuer gsCreateTeamSeat (js/game-session.js) – Vertrag nach
// PLAN-spielverwaltung.md Abschnitt 4.4 / AP-1.5. Vorbilder: selectTeam,
// handleKicked, Auto-Reconnect in quizpfad/view.html und Labyrint-Quiz/js/play.js,
// kickTeam in quizpfad/js/quizpfad.js; CLAUDE.md → „Exklusiver Team-Beitritt",
// „Beitritt erst nach Spielstart + Reset".
// Diese Tests sind die Spezifikation – nicht abaendern, damit sie bestehen.
//
// Vertrag (Auslegung von 4.4):
//   claim(code, id)  exklusiv: storage.mutate → takenTeams += id; Rueckgabe = neuer Stand
//                    (truthy), false wenn belegt/unbekannt, null bei Fehler (kein Stand,
//                    HTTP-/Netzfehler); nur bei Erfolg savedKey schreiben + eigenes Team merken.
//                    nicht exklusiv: kein Storage-Aufruf, nur lokal merken/speichern → true.
//   release(code, id) mutate → takenTeams -= id; Rueckgabe Stand oder null.
//   saved(code)      Zahl oder null.   team() eigenes Team oder null.
//   reconnect(code, gs) gespeicherte Wahl uebernehmen, wenn das Team existiert und
//                    (exklusiv) in takenTeams steht bzw. takenTeams fehlt (Altstand);
//                    sonst savedKey loeschen → null.
//   check(gs)        ZUERST Guard (sgCreateGuard), dann exklusiv + Array.isArray(takenTeams)
//                    + eigenes Team fehlt → 'lost-seat' (savedKey geloescht, team() null).
//   forget(code)     savedKey loeschen, eigenes Team vergessen.
//   join(code)       neuer Beitritt: frischer Guard, eigenes Team vergessen (Storage bleibt).
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

const plain = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const body = call => JSON.parse(call.body);
const KEY = 'qp_myteam_AB12';

const GAME = extra => Object.assign({
  meta: { gameCode: 'AB12', title: 'Test' }, phase: 'playing',
  teams: [{ id: 0, name: 'A' }, { id: 1, name: 'B' }, { id: 2, name: 'C' }],
  takenTeams: [0], _rev: 1,
}, extra || {});

// Server-Simulation mit Revisionspruefung (wie api.php: _baseRev ≠ rev → 409 + aktueller Stand)
function fakeServer(initial) {
  const srv = { state: JSON.parse(JSON.stringify(initial)), posts: 0 };
  srv.attach = env => {
    env.fetch.on('HEAD', '?f=qp-game&code=PING', { status: 200 });
    env.fetch.on('GET', '?f=qp-game&code=AB12', () => ({ status: 200, body: JSON.parse(JSON.stringify(srv.state)) }));
    env.fetch.on('POST', '?f=qp-game&code=AB12', call => {
      srv.posts++;
      const b = body(call);
      if ((b._baseRev || 0) !== (srv.state._rev || 0)) return { status: 409, body: JSON.parse(JSON.stringify(srv.state)) };
      delete b._baseRev;
      b._rev = (srv.state._rev || 0) + 1;
      srv.state = b;
      return { status: 200, body: { ok: true, rev: b._rev } };
    });
  };
  return srv;
}

// Umgebung + Kern + Sitz anlegen
function setup(opts) {
  opts = opts || {};
  const env = createEnv({ protocol: opts.protocol || 'http:' });
  env.load('js/game-session.js');
  assert.strictEqual(typeof env.ctx.gsCreateTeamSeat, 'function', 'gsCreateTeamSeat muss global sein');
  const storage = env.ctx.gsCreateStorage({ apiPrefix: 'qp-', lsKey: c => 'qp_gs_' + c, lsScanPrefix: 'qp_gs_' });
  const log = { kicks: 0, messages: [] };
  const cfg = Object.assign({
    storage,
    exclusive: true,
    savedKey: c => 'qp_myteam_' + c,
    teamIds: gs => (gs.teams || []).map(t => t.id),
  }, opts.cfg || {});
  if (opts.guard !== false && !('guard' in (opts.cfg || {}))) {
    cfg.guard = Object.assign({
      isStarted: s => s.phase !== 'setup',
      loginUrl: 'view.html',
      onKick: () => { log.kicks++; },
      showMessage: m => { log.messages.push(m); },
      delayMs: 1000,
    }, opts.guardCfg || {});
  }
  const seat = env.ctx.gsCreateTeamSeat(cfg);
  return { env, storage, seat, log };
}
const posts = env => env.fetch.callsTo('POST', '?f=qp-game');

module.exports = {
  'Pflichtfeld storage fehlt → Fehler mit gsCreateTeamSeat': async () => {
    const env = createEnv({ protocol: 'http:' });
    env.load('js/game-session.js');
    assert.strictEqual(typeof env.ctx.gsCreateTeamSeat, 'function', 'gsCreateTeamSeat muss global sein');
    assert.throws(() => env.ctx.gsCreateTeamSeat({}), /gsCreateTeamSeat: storage/);
    assert.throws(() => env.ctx.gsCreateTeamSeat(), /gsCreateTeamSeat/);
  },

  'claim: freies Team per mutate in takenTeams, savedKey gespeichert, Stand zurueck': async () => {
    const { env, seat } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);
    const res = await seat.claim('ab12', 1);
    assert.ok(res && res.meta, 'Rueckgabe = neuer Stand');
    assert.deepStrictEqual(plain(res.takenTeams), [0, 1]);
    const p = posts(env);
    assert.strictEqual(p.length, 1, 'genau ein POST (mutate)');
    assert.deepStrictEqual(body(p[0]).takenTeams, [0, 1], 'mutate sendet takenTeams');
    assert.strictEqual(body(p[0])._baseRev, 1, 'CAS ueber _baseRev');
    assert.deepStrictEqual(srv.state.takenTeams, [0, 1]);
    assert.strictEqual(env.localStorage.getItem(KEY), '1', 'savedKey = Team-Id');
    assert.strictEqual(seat.team(), 1);
    assert.strictEqual(seat.saved('AB12'), 1);
  },

  'claim: belegtes Team → false, kein POST, kein savedKey': async () => {
    const { env, seat } = setup();
    fakeServer(GAME({ takenTeams: [0, 2] })).attach(env);
    assert.strictEqual(await seat.claim('AB12', 2), false);
    assert.strictEqual(posts(env).length, 0, 'kein Speichern');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(seat.team(), null);
  },

  'claim: unbekannte Team-Id (nicht in teamIds) → false, kein POST': async () => {
    const { env, seat } = setup();
    fakeServer(GAME()).attach(env);
    assert.strictEqual(await seat.claim('AB12', 7), false);
    assert.strictEqual(posts(env).length, 0);
    assert.strictEqual(env.localStorage.getItem(KEY), null);
  },

  'claim: 409 – Team inzwischen von anderem Geraet belegt → false, genau ein POST': async () => {
    const { env, seat } = setup();
    let n = 0;
    env.fetch.on('HEAD', '?f=qp-game&code=PING', { status: 200 });
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: GAME() });
    env.fetch.on('POST', '?f=qp-game&code=AB12', () => { n++; return { status: 409, body: GAME({ takenTeams: [0, 1], _rev: 2 }) }; });
    assert.strictEqual(await seat.claim('AB12', 1), false);
    assert.strictEqual(n, 1, 'nach 409 bricht fn per return false ab, kein zweiter POST');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(seat.team(), null);
  },

  'claim: 409 mit anderem neuen Team → Retry auf neuem Stand, eigenes Team kommt dazu': async () => {
    const { env, seat } = setup();
    let n = 0;
    env.fetch.on('HEAD', '?f=qp-game&code=PING', { status: 200 });
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: GAME() });
    env.fetch.on('POST', '?f=qp-game&code=AB12', () => (++n === 1
      ? { status: 409, body: GAME({ takenTeams: [0, 2], _rev: 5 }) }
      : { status: 200, body: { ok: true, rev: 6 } }));
    const res = await seat.claim('AB12', 1);
    assert.ok(res);
    assert.deepStrictEqual(plain(res.takenTeams), [0, 2, 1]);
    assert.strictEqual(body(posts(env)[1])._baseRev, 5);
    assert.strictEqual(seat.team(), 1);
  },

  'claim: zwei Geraete gleichzeitig auf dasselbe Team → genau eines gewinnt': async () => {
    const srv = fakeServer(GAME());
    const a = setup(); const b = setup();
    // beide Geraete sprechen mit demselben Server
    srv.attach(a.env); srv.attach(b.env);
    const [ra, rb] = await Promise.all([a.seat.claim('AB12', 1), b.seat.claim('AB12', 1)]);
    const wins = [ra, rb].filter(r => r && r.meta).length;
    const losses = [ra, rb].filter(r => r === false).length;
    assert.strictEqual(wins, 1, 'genau ein Gewinner');
    assert.strictEqual(losses, 1, 'der andere bekommt false');
    assert.deepStrictEqual(srv.state.takenTeams, [0, 1], 'Team nur einmal eingetragen');
    const saved = [a.env.localStorage.getItem(KEY), b.env.localStorage.getItem(KEY)].filter(x => x !== null);
    assert.deepStrictEqual(saved, ['1'], 'nur der Gewinner speichert savedKey');
  },

  'claim: Fehler (HTTP 500 bzw. Spiel nicht gefunden) → null, kein savedKey': async () => {
    const { env, seat } = setup();
    env.fetch.on('HEAD', '?f=qp-game&code=PING', { status: 200 });
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: GAME() });
    env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 500, body: '' });
    assert.strictEqual(await seat.claim('AB12', 1), null);
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(seat.team(), null);
    env.fetch.on('GET', '?f=qp-game&code=ZZ99', { status: 404, body: '' });
    assert.strictEqual(await seat.claim('ZZ99', 1), null);
  },

  'release (Lehrkraft-Kick): mutate entfernt Id aus takenTeams': async () => {
    const { env, seat } = setup({ guard: false });
    const srv = fakeServer(GAME({ takenTeams: [0, 1, 2] })); srv.attach(env);
    const res = await seat.release('ab12', 1);
    assert.ok(res && res.meta);
    assert.deepStrictEqual(plain(res.takenTeams), [0, 2]);
    assert.deepStrictEqual(body(posts(env)[0]).takenTeams, [0, 2], 'mutate sendet takenTeams');
    assert.deepStrictEqual(srv.state.takenTeams, [0, 2]);
    // Fehler → null
    env.fetch.on('POST', '?f=qp-game&code=AB12', { throw: true });
    assert.strictEqual(await seat.release('AB12', 0), null);
  },

  'saved: Zahl aus savedKey, null wenn leer oder ungueltig': async () => {
    const { env, seat } = setup();
    assert.strictEqual(seat.saved('AB12'), null);
    env.localStorage.setItem(KEY, '2');
    assert.strictEqual(seat.saved('ab12'), 2);
    env.localStorage.setItem(KEY, 'abc');
    assert.strictEqual(seat.saved('AB12'), null);
  },

  'reconnect (Auto-Reconnect aus localStorage): gespeichertes, belegtes Team wird uebernommen': async () => {
    const { env, seat } = setup();
    env.localStorage.setItem(KEY, '1');
    const gs = GAME({ takenTeams: [0, 1] });
    assert.strictEqual(seat.check(gs), 'started');
    assert.strictEqual(seat.reconnect('AB12', gs), 1);
    assert.strictEqual(seat.team(), 1);
    assert.strictEqual(env.localStorage.getItem(KEY), '1', 'savedKey bleibt');
    assert.strictEqual(env.fetch.calls.length, 0, 'kein Netzaufruf');
  },

  'reconnect: Team nicht mehr belegt oder unbekannt → null und savedKey geloescht; ohne Eintrag → null': async () => {
    const { env, seat } = setup();
    env.localStorage.setItem(KEY, '1');
    assert.strictEqual(seat.reconnect('AB12', GAME({ takenTeams: [0] })), null, 'Team frei (gekickt) → neu waehlen');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(seat.team(), null);
    env.localStorage.setItem(KEY, '9');
    assert.strictEqual(seat.reconnect('AB12', GAME({ takenTeams: [0, 9] })), null, 'Team existiert nicht');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(seat.reconnect('AB12', GAME()), null, 'nichts gespeichert');
  },

  'reconnect: Altstand ohne takenTeams → gespeichertes Team wird uebernommen': async () => {
    const { env, seat } = setup();
    env.localStorage.setItem(KEY, '2');
    const gs = GAME(); delete gs.takenTeams;
    assert.strictEqual(seat.reconnect('AB12', gs), 2);
    assert.strictEqual(seat.team(), 2);
  },

  'check: vor Start waiting, nach Start started': async () => {
    const { seat } = setup();
    assert.strictEqual(seat.check(GAME({ phase: 'setup' })), 'waiting');
    assert.strictEqual(seat.check(GAME()), 'started');
  },

  'check: eigenes Team aus takenTeams entfernt (Kick) → lost-seat, savedKey geloescht': async () => {
    const { env, seat, log } = setup();
    fakeServer(GAME()).attach(env);
    await seat.claim('AB12', 1);
    assert.strictEqual(seat.check(GAME({ takenTeams: [0, 1] })), 'started');
    assert.strictEqual(seat.check(GAME({ takenTeams: [0], _rev: 3 })), 'lost-seat');
    assert.strictEqual(env.localStorage.getItem(KEY), null, 'savedKey geloescht');
    assert.strictEqual(seat.team(), null, 'eigenes Team vergessen');
    assert.strictEqual(log.kicks, 0, 'kein Guard-Kick');
    // danach: Teamwahl wieder moeglich, kein erneutes lost-seat
    assert.strictEqual(seat.check(GAME({ takenTeams: [0] })), 'started');
  },

  'check: Altstand ohne takenTeams → kein lost-seat': async () => {
    const { env, seat } = setup();
    fakeServer(GAME()).attach(env);
    await seat.claim('AB12', 1);
    const gs = GAME(); delete gs.takenTeams;
    assert.strictEqual(seat.check(gs), 'started');
    assert.strictEqual(seat.team(), 1);
    assert.strictEqual(env.localStorage.getItem(KEY), '1');
  },

  'check: Reset (resetCount erhoeht, takenTeams geleert) → kicked ueber den Guard, nicht lost-seat': async () => {
    const { env, seat, log } = setup();
    fakeServer(GAME()).attach(env);
    await seat.claim('AB12', 1);
    assert.strictEqual(seat.check(GAME({ takenTeams: [0, 1], resetCount: 0 })), 'started');
    const reset = env.ctx.sgMarkReset(GAME({ takenTeams: [0, 1], resetCount: 0 }));
    assert.deepStrictEqual(plain(reset.takenTeams), [], 'Reset leert takenTeams');
    assert.strictEqual(seat.check(reset), 'kicked', 'Guard-Pruefung laeuft vor der takenTeams-Pruefung');
    assert.strictEqual(log.kicks, 1, 'onKick des Spiels');
    assert.strictEqual(log.messages.length, 1);
    assert.strictEqual(env.localStorage.getItem(KEY), null, 'savedKey geloescht');
    assert.strictEqual(seat.team(), null);
    await env.advance(1000);
    assert.strictEqual(env.location.href, 'view.html', 'Navigation zur Code-Eingabe');
    assert.strictEqual(seat.check(GAME()), 'kicked', 'bleibt kicked');
  },

  'check: Spiel zurueck im Setup nach Start → kicked (Guard)': async () => {
    const { env, seat } = setup();
    fakeServer(GAME()).attach(env);
    await seat.claim('AB12', 1);
    seat.check(GAME({ takenTeams: [0, 1] }));
    assert.strictEqual(seat.check(GAME({ phase: 'setup', takenTeams: [] })), 'kicked');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
  },

  'check: guard.exempt (Tafel) → nie kicked': async () => {
    const { seat, log } = setup({ guardCfg: { exempt: () => true } });
    seat.check(GAME());
    assert.strictEqual(seat.check(GAME({ phase: 'setup' })), 'waiting');
    assert.strictEqual(seat.check(GAME({ resetCount: 5 })), 'started');
    assert.strictEqual(seat.check(GAME({ resetCount: 6 })), 'started');
    assert.strictEqual(log.kicks, 0);
  },

  'check: guard.storageKeys des Spiels werden zusaetzlich geloescht': async () => {
    const { env, seat } = setup({ guardCfg: { storageKeys: () => ['extra_key'] } });
    env.localStorage.setItem('extra_key', 'x');
    env.localStorage.setItem(KEY, '1');
    seat.join('AB12');
    seat.check(GAME({ takenTeams: [0, 1] }));
    assert.strictEqual(seat.check(GAME({ phase: 'setup' })), 'kicked');
    assert.strictEqual(env.localStorage.getItem('extra_key'), null);
    assert.strictEqual(env.localStorage.getItem(KEY), null);
  },

  'ohne guard-Option: check immer started (auch im Setup), lost-seat bleibt wirksam': async () => {
    const { env, seat } = setup({ guard: false });
    assert.strictEqual(seat.check(GAME({ phase: 'setup' })), 'started');
    assert.strictEqual(seat.check(GAME({ resetCount: 3 })), 'started');
    assert.strictEqual(seat.check(GAME({ resetCount: 4 })), 'started');
    fakeServer(GAME()).attach(env);
    await seat.claim('AB12', 1);
    assert.strictEqual(seat.check(GAME({ takenTeams: [0], _rev: 3 })), 'lost-seat');
  },

  'join: neuer Beitritt erzeugt frischen Guard und vergisst das eigene Team': async () => {
    const { env, seat } = setup();
    fakeServer(GAME()).attach(env);
    await seat.claim('AB12', 1);
    seat.check(GAME({ takenTeams: [0, 1] }));
    seat.join('CD34');
    assert.strictEqual(seat.team(), null);
    assert.strictEqual(env.localStorage.getItem(KEY), '1', 'join loescht keinen Speicher');
    // frischer Guard: Setup ohne gesehenen Start → waiting statt kicked
    assert.strictEqual(seat.check(GAME({ phase: 'setup' })), 'waiting');
  },

  'forget: savedKey geloescht, eigenes Team vergessen': async () => {
    const { env, seat } = setup();
    fakeServer(GAME()).attach(env);
    await seat.claim('AB12', 2);
    seat.forget('ab12');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(seat.team(), null);
  },

  'exclusive:false: claim nur lokal (kein mutate, kein Netz), nie lost-seat, reconnect ohne takenTeams-Pruefung': async () => {
    const { env, seat } = setup({ cfg: { exclusive: false } });
    fakeServer(GAME()).attach(env);
    assert.strictEqual(await seat.claim('AB12', 0), true, 'auch ein „belegtes" Team ist waehlbar');
    assert.strictEqual(env.fetch.calls.length, 0, 'kein Storage-Aufruf');
    assert.strictEqual(env.localStorage.getItem(KEY), '0');
    assert.strictEqual(seat.team(), 0);
    assert.strictEqual(seat.check(GAME({ takenTeams: [] })), 'started', 'nie lost-seat');
    assert.strictEqual(seat.team(), 0);
    seat.join('AB12');
    assert.strictEqual(seat.reconnect('AB12', GAME({ takenTeams: [] })), 0);
  },

  'savedKey:null: nichts in localStorage ausser dem Spielstand, saved() null': async () => {
    const { env, seat } = setup({ cfg: { savedKey: null } });
    fakeServer(GAME()).attach(env);
    const res = await seat.claim('AB12', 1);
    assert.ok(res && res.meta);
    assert.strictEqual(seat.team(), 1);
    const keys = [];
    for (let i = 0; i < env.localStorage.length; i++) keys.push(env.localStorage.key(i));
    assert.deepStrictEqual(keys, ['qp_gs_AB12'], 'nur der Spielstand (mutate)');
    assert.strictEqual(seat.saved('AB12'), null);
    assert.strictEqual(seat.reconnect('AB12', GAME({ takenTeams: [0, 1] })), null);
    // auch exclusive:false + savedKey:null schreibt nichts
    const b = setup({ cfg: { savedKey: null, exclusive: false } });
    assert.strictEqual(await b.seat.claim('AB12', 1), true);
    assert.strictEqual(b.env.localStorage.length, 0);
  },

  'teamIds-Standard: Team-Index, wenn keine teamIds-Funktion konfiguriert ist': async () => {
    const { env, seat } = setup({ cfg: { teamIds: undefined } });
    fakeServer(GAME({ teams: [{ name: 'A' }, { name: 'B' }] })).attach(env);
    assert.ok(await seat.claim('AB12', 1), 'Index 1 existiert');
    assert.strictEqual(await seat.claim('AB12', 2), false, 'Index 2 existiert nicht');
  },

  'offline (file:): claim/release ueber localStorage, savedKey gespeichert': async () => {
    const { env, seat } = setup({ protocol: 'file:' });
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify(GAME()));
    const res = await seat.claim('AB12', 2);
    assert.ok(res && res.meta);
    assert.deepStrictEqual(plain(res.takenTeams), [0, 2]);
    assert.deepStrictEqual(JSON.parse(env.localStorage.getItem('qp_gs_AB12')).takenTeams, [0, 2]);
    assert.strictEqual(env.localStorage.getItem(KEY), '2');
    assert.strictEqual(await seat.claim('AB12', 0), false, 'belegt bleibt belegt');
    const rel = await seat.release('AB12', 0);
    assert.deepStrictEqual(plain(rel.takenTeams), [2]);
    assert.deepStrictEqual(JSON.parse(env.localStorage.getItem('qp_gs_AB12')).takenTeams, [2]);
    assert.strictEqual(env.fetch.calls.length, 0, 'kein fetch offline');
  },
  // ── AP-3.fix1 (Review Phase 3, M1): verspätete Stände von VOR dem eigenen claim ──
  // Der Server zählt _rev bei jedem Speichern hoch. Ein Stand mit _rev kleiner als die
  // Revision des eigenen erfolgreichen claim stammt von vorher (SSE-Puffer, alter Poll)
  // und darf den Sitz nicht kosten.

  'M1 (a): nach claim (rev N) → verspäteter Stand mit _rev < N ohne eigene Id → kein lost-seat': async () => {
    const { env, seat } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);          // Server rev 1
    const res = await seat.claim('AB12', 1);
    assert.ok(res && res.meta);
    assert.strictEqual(srv.state._rev, 2, 'claim erzeugt rev 2');
    assert.strictEqual(seat.check(GAME({ takenTeams: [0], _rev: 1 })), 'started', 'alter Stand (rev 1) kostet den Sitz nicht');
    assert.strictEqual(seat.team(), 1, 'eigenes Team bleibt');
    assert.strictEqual(env.localStorage.getItem(KEY), '1', 'savedKey bleibt');
    assert.strictEqual(seat.check(GAME({ takenTeams: [0, 1], _rev: 2 })), 'started');
    assert.strictEqual(seat.team(), 1);
  },

  'M1 (b): Stand mit _rev >= N ohne eigene Id → lost-seat wie bisher (Kick durch Lehrkraft)': async () => {
    const a = setup();
    fakeServer(GAME()).attach(a.env);
    await a.seat.claim('AB12', 1);                              // rev 2
    assert.strictEqual(a.seat.check(GAME({ takenTeams: [0], _rev: 3 })), 'lost-seat', 'neuerer Stand (Kick)');
    assert.strictEqual(a.env.localStorage.getItem(KEY), null);
    assert.strictEqual(a.seat.team(), null);
    const b = setup();
    fakeServer(GAME()).attach(b.env);
    await b.seat.claim('AB12', 1);                              // rev 2
    assert.strictEqual(b.seat.check(GAME({ takenTeams: [0], _rev: 2 })), 'lost-seat', 'gleiche Revision ohne eigene Id');
    assert.strictEqual(b.env.localStorage.getItem(KEY), null);
  },

  'M1 (b2): Kick per release (neuere _rev ohne eigene Id) nach verspätetem Altstand → lost-seat': async () => {
    const srv = fakeServer(GAME());
    const stu = setup(); const lk = setup({ guard: false });
    srv.attach(stu.env); srv.attach(lk.env);
    await stu.seat.claim('AB12', 1);                            // rev 2
    assert.strictEqual(stu.seat.check(GAME({ takenTeams: [0], _rev: 1 })), 'started', 'Altstand ignoriert');
    const kicked = await lk.seat.release('AB12', 1);            // rev 3
    assert.ok(kicked);
    assert.strictEqual(stu.seat.check(JSON.parse(JSON.stringify(srv.state))), 'lost-seat');
    assert.strictEqual(stu.env.localStorage.getItem(KEY), null);
  },

  'M1 (c): Stand ohne _rev → Verhalten wie bisher (lost-seat)': async () => {
    const { env, seat } = setup();
    fakeServer(GAME()).attach(env);
    await seat.claim('AB12', 1);
    const gs = GAME({ takenTeams: [0] }); delete gs._rev;
    assert.strictEqual(seat.check(gs), 'lost-seat');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
  },

  'M1 (d): reconnect (gespeicherter Platz, kein claim in dieser Sitzung) → Kick mit neuerer _rev bleibt lost-seat': async () => {
    const { env, seat } = setup();
    env.localStorage.setItem(KEY, '1');
    seat.join('AB12');
    const gs = GAME({ takenTeams: [0, 1], _rev: 3 });           // älterer Ladevorgang
    assert.strictEqual(seat.check(gs), 'started');
    assert.strictEqual(seat.reconnect('AB12', gs), 1);
    assert.strictEqual(seat.check(GAME({ takenTeams: [0, 1], _rev: 4 })), 'started');
    assert.strictEqual(seat.check(GAME({ takenTeams: [0], _rev: 5 })), 'lost-seat', 'Kick nach reconnect');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(seat.team(), null);
  },

  'M1 (d2): Rev-Grenze eines frueheren claim gilt nach join + reconnect nicht weiter': async () => {
    const { env, seat } = setup();
    const srv = fakeServer(GAME({ _rev: 9 })); srv.attach(env);
    await seat.claim('AB12', 1);                                // Grenze rev 10
    seat.join('AB12');                                          // neuer Beitritt (z. B. Code erneut eingegeben)
    const gs = GAME({ takenTeams: [0, 1] }); delete gs._rev;    // Stand ohne _rev (z. B. localStorage)
    assert.strictEqual(seat.reconnect('AB12', gs), 1);
    assert.strictEqual(seat.check(GAME({ takenTeams: [0], _rev: 4 })), 'lost-seat', 'alte Grenze 10 darf nicht mehr schuetzen');
  },

  'M1 (e): nach lost-seat und erneutem claim gilt die neue Rev-Grenze': async () => {
    const { env, seat } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);
    await seat.claim('AB12', 1);                                // rev 2
    srv.state.takenTeams = [0]; srv.state._rev = 3;             // Lehrkraft kickt
    assert.strictEqual(seat.check(JSON.parse(JSON.stringify(srv.state))), 'lost-seat');
    const res = await seat.claim('AB12', 2);                    // rev 4
    assert.ok(res && res.meta);
    assert.strictEqual(seat.check(GAME({ takenTeams: [0], _rev: 3 })), 'started', 'Stand rev 3 liegt vor dem neuen claim');
    assert.strictEqual(seat.team(), 2);
    assert.strictEqual(seat.check(GAME({ takenTeams: [0], _rev: 4 })), 'lost-seat');
  },

  'M1 (f): verspäteter Altstand umgeht den Guard nicht (Reset → kicked)': async () => {
    const { env, seat, log } = setup();
    fakeServer(GAME({ resetCount: 0 })).attach(env);
    await seat.claim('AB12', 1);                                // rev 2
    assert.strictEqual(seat.check(GAME({ takenTeams: [0, 1], resetCount: 0, _rev: 2 })), 'started');
    assert.strictEqual(seat.check(GAME({ takenTeams: [], resetCount: 1, _rev: 1 })), 'kicked', 'Guard laeuft zuerst, unabhaengig von _rev');
    assert.strictEqual(log.kicks, 1);
  },
  // ── AP-7.2 (N17): resetCount zur gespeicherten Teamwahl ──
  'N17: Geraet war beim Reset zu, anderes Geraet hat das Team → alte Wahl verworfen': async () => {
    for (const before of [undefined, 0, 2]) {
      const gs = GAME(); if (before !== undefined) gs.resetCount = before;
      const srv = fakeServer(gs);
      const a = setup(), b = setup();
      srv.attach(a.env); srv.attach(b.env);
      assert.ok(await a.seat.claim('AB12', 1));
      a.env.ctx.sgMarkReset(srv.state); srv.state._rev++;        // Reset + Neustart, waehrend A zu ist
      assert.ok(await b.seat.claim('AB12', 1));
      a.seat.join('AB12');                                         // A laedt neu
      const now = JSON.parse(JSON.stringify(srv.state));
      assert.strictEqual(a.seat.check(now), 'started');
      assert.strictEqual(a.seat.reconnect('AB12', now), null, 'resetCount vorher: ' + before);
      assert.strictEqual(a.seat.team(), null);
      assert.strictEqual(a.seat.saved('AB12'), null);
      assert.strictEqual(a.env.localStorage.length, 1, 'nur noch der Spielstand, kein Rest der Teamwahl');
      assert.strictEqual(b.seat.reconnect('AB12', now), 1, 'neuer Inhaber verbindet sich');
    }
  },

  'N17: gleicher resetCount (F5, Lehrkraft laedt neu) → wieder verbunden, auch Risiko-Id (Zeitstempel)': async () => {
    for (const id of [1, 1766000000123]) {
      const { env, seat } = setup();
      const srv = fakeServer(GAME({ teams: [{ id }], takenTeams: [], resetCount: 3 })); srv.attach(env);
      assert.ok(await seat.claim('AB12', id));
      srv.state._rev++;                                            // Plain-Save der Lehrkraft
      seat.join('AB12');
      assert.strictEqual(seat.saved('AB12'), id);
      assert.strictEqual(seat.reconnect('AB12', JSON.parse(JSON.stringify(srv.state))), id);
      seat.forget('AB12');
      assert.strictEqual(env.localStorage.length, 1, 'forget raeumt alles weg');
    }
  },

  'N17: alte gespeicherte Wahl (reine Zahl) gilt unabhaengig vom resetCount wie bisher': async () => {
    const { env, seat } = setup();
    env.localStorage.setItem(KEY, '1');
    assert.strictEqual(seat.reconnect('AB12', GAME({ takenTeams: [0, 1], resetCount: 5 })), 1);
  },

  // Die Teamwahl selbst bleibt unter savedKey eine reine Zahl (Tests oben); der Zusatz steht
  // unter savedKey + '_rc' als "<teamId>|<resetCount>" und gilt nur fuer genau dieses Team.
  'N17: Zusatz savedKey_rc – passend, veraltet, zu anderem Team gehoerend': async () => {
    const { env, seat } = setup();
    const set = (team, rc) => { env.localStorage.setItem(KEY, team); env.localStorage.setItem(KEY + '_rc', rc); };
    const gs = n => GAME({ takenTeams: [0, 1], resetCount: n });
    set('1', '1|2');
    assert.strictEqual(seat.reconnect('AB12', gs(2)), 1);
    assert.strictEqual(seat.reconnect('AB12', gs(3)), null);
    assert.strictEqual(env.localStorage.length, 0);
    set('1', '0|2');                                         // Altseite (v6) hat nur die Zahl ueberschrieben
    assert.strictEqual(seat.reconnect('AB12', gs(5)), 1, 'fremder Zusatz → wie reine Zahl');
  },

  'N17: Reset bei offenem Geraet (Guard-Kick) und lost-seat loeschen auch den Zusatz': async () => {
    for (const next of [{ takenTeams: [], resetCount: 1, _rev: 9 }, { takenTeams: [0], resetCount: 0, _rev: 9 }]) {
      const { env, seat } = setup();
      fakeServer(GAME({ resetCount: 0 })).attach(env);
      seat.join('AB12');
      await seat.claim('AB12', 1);
      assert.strictEqual(env.localStorage.getItem(KEY + '_rc'), '1|0');
      seat.check(GAME({ takenTeams: [0, 1], resetCount: 0, _rev: 2 }));
      seat.check(GAME(next));
      assert.strictEqual(env.localStorage.length, 1, 'nur noch der Spielstand');
    }
  },
};
