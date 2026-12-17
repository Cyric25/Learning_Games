'use strict';
// StorageManager (risiko-quiz/js/shared.js) auf dem Kern (AP-5.1): alte Namen und
// Signaturen, heutiges Verhalten. Fragen-Methoden und Legacy-Zweig inklusive.
const assert = require('assert');
const { createEnv, REPO } = require('./helpers/fake-env');

const KEY = 'rq_gamestate_AB12';
const plain = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const body = c => JSON.parse(c.body);
const GS = extra => Object.assign({
  meta: { gameCode: 'AB12', title: 'Test', createdAt: '2026-01-01' }, status: 'running',
  teams: [{ id: 1, name: 'T', color: '#123456' }, { id: 2, name: 'X', color: 'red;}<x>' }], resetCount: 2, _rev: 5,
}, extra || {});

function setup(protocol) {
  const env = createEnv({ protocol: protocol || 'http:', pathname: '/spiele-test/risiko-quiz/index.html' });
  env.ctx.URL = URL;
  env.load('js/game-session.js');
  env.load('risiko-quiz/js/shared.js');
  return { env, sm: env.run('StorageManager') };
}
const BASE = 'http://localhost:8080/spiele-test/api.php';

// ---- AP-7.3: Lehrkraft-Seite (game.js) gegen einen Server-Nachbau ----------------
// Server wie api.php: _rev, 409 bei falscher _baseRev, takenTeams-Merge bei Plain-Saves.
const copy = x => JSON.parse(JSON.stringify(x));
const LQ = extra => Object.assign({
  id: 'q1', teamId: 1, openedAt: 1000, resolved: false, answer: null, selectedMcIndex: null,
  selectedMcIndices: null, stealPhase: false, stealCandidates: [], stealPickedTeam: null, teamPassedQuestion: false,
}, extra || {});
const RUN = extra => GS(Object.assign({
  meta: { gameCode: 'AB12', title: 'Test', createdAt: '2026-01-01', settings: { timerEnabled: true, timerSeconds: 30, stealMode: true, startCapital: 500 } },
  teams: [1, 2, 3].map(id => ({ id, name: 'T' + id, color: '#123456', score: 500, history: [] })),
  activeTeamIds: [1, 2], currentTeamIndex: 0, boardSlots: [{ type: 'category', categoryId: 'c', displayName: 'C' }],
  session: { playedQuestions: {}, playedCells: {} }, takenTeams: [1, 2], liveQuestion: LQ(),
}, extra || {}));
const CATS = [{ id: 'c', name: 'C', subcategories: [{ id: 's', name: 'S', questions: [
  { id: 'q1', type: 'open', question: 'F', answer: 'A', difficulty: 100 },
  { id: 'q2', type: 'mc', question: 'M', answer: 'A', options: ['A', 'B'], correctIndex: 0, difficulty: 200 }] }] }];

function fakeServer(env, start) {
  const srv = { st: copy(start), posts: [], gate: null, fail: false };
  const post = b => {
    const p = JSON.parse(b);
    srv.posts.push(copy(p));
    if ('_baseRev' in p && p._baseRev !== srv.st._rev) return { status: 409, body: copy(srv.st) };
    delete p._baseRev;
    if (!('takenTeams' in p) && 'takenTeams' in srv.st) p.takenTeams = srv.st.takenTeams;
    p._rev = srv.st._rev + 1;
    srv.st = p;
    return { body: { ok: true, rev: p._rev } };
  };
  srv.edit = fn => { const d = copy(srv.st); fn(d); d._rev++; srv.st = d; };   // Schreibzugriff eines Schuelergeraets
  env.fetch.on('GET', '?f=game&code=AB12', () => (srv.gate ? srv.gate('GET') : 0) || { body: copy(srv.st) });
  env.fetch.on('POST', '?f=game&code=AB12', async c => {
    if (srv.fail) return { status: 500 };
    const g = srv.gate && srv.gate('POST', JSON.parse(c.body));
    if (g) { const r = await g; if (r) return r; }
    return post(c.body);
  });
  return srv;
}

// Lehrkraft-Seite mit offener Frage q1 (Stand = Serverstand)
function teacher(state, protocol) {
  const { env, sm } = setup(protocol);
  env.ctx.renderRichContent = x => x;
  env.ctx.rqFloatScoreDelta = () => {};
  const create = env.document.createElement;   // fuer die Klau-Knoepfe (CSS-Variable)
  env.document.createElement = tag => { const e = create(tag); e.style.setProperty = () => {}; return e; };
  env.load('risiko-quiz/js/game.js');
  const st = state || RUN();
  const srv = fakeServer(env, st);
  if (protocol === 'file:') env.localStorage.setItem(KEY, JSON.stringify(st));
  sm.setGameCode('AB12');
  env.ctx.__gs = Object.assign(copy(st), { categories: copy(CATS) });
  env.run('gameData = __gs; currentQuestionId = gameData.liveQuestion ? gameData.liveQuestion.id : null; currentSlot = gameData.boardSlots[0];');
  return { env, sm, srv, gd: () => env.run('gameData'), save: o => { env.ctx.__o = o; env.run('autosave(__o)'); } };
}
const settle = env => env.flush(40);
const MELDUNG = id => ({ teamId: id, teamName: 'T' + id, timestamp: 2000 + id });

// Hinweise der Lehrkraft-Seite mitschneiden (AP-7.fix1, M1)
function notices(t) {
  const shown = [];
  t.env.ctx.__shown = shown;
  t.env.run('var __origNotice = typeof showSyncNotice === "function" ? showSyncNotice : function () {}; showSyncNotice = function (m) { __shown.push(m); return __origNotice(m); };');
  return shown;
}

module.exports = {
  'Risiko: Kern-Objekt _rqCore ist global, Code wird geteilt und gross geschrieben': async () => {
    const { env, sm } = setup();
    const core = env.run('_rqCore');
    sm.setGameCode('ab12');
    assert.strictEqual(sm.getGameCode(), 'AB12');
    assert.strictEqual(core.getCode(), 'AB12');
    sm.setGameCode(null);
    assert.strictEqual(core.getCode(), null);
  },

  'Risiko: laden ueber Code – URL, Farbklemmung, _rev/resetCount bleiben, Cache roh': async () => {
    const { env, sm } = setup();
    env.fetch.on('GET', '?f=game&code=AB12', { body: GS() });
    sm.setGameCode('AB12');
    for (const gs of [await sm.loadGameState(), await sm.loadGameStateByCode('ab12')]) {
      assert.strictEqual(gs.teams[0].color, '#123456');
      assert.strictEqual(gs.teams[1].color, '#888');
      assert.strictEqual(gs._rev, 5);
      assert.strictEqual(gs.resetCount, 2);
    }
    assert.strictEqual(env.fetch.calls[0].url, BASE + '?f=game&code=AB12');
    assert.deepStrictEqual(JSON.parse(env.localStorage.getItem(KEY)), GS());
  },

  'Risiko: geloeschtes Spiel (OK ohne meta) → null trotz Cache, offline → Cache': async () => {
    const { env, sm } = setup();
    env.localStorage.setItem(KEY, JSON.stringify(GS()));
    let res = { body: '{}' };
    env.fetch.on('GET', '?f=game&code=AB12', () => res);
    assert.strictEqual(await sm.loadGameStateByCode('AB12'), null);
    res = { throw: true };
    assert.strictEqual((await sm.loadGameStateByCode('AB12'))._rev, 5);
  },

  'Risiko: speichern entfernt categories (POST und Cache), laesst das Original stehen, sendet resetCount, nie takenTeams': async () => {
    const { env, sm } = setup();
    env.fetch.on('POST', '?f=game&code=AB12', { body: { ok: true, rev: 6 } });
    sm.setGameCode('AB12');
    const gs = GS({ categories: [{ id: 'c' }], takenTeams: [1] });
    await sm.saveGameState(gs);
    const sent = body(env.fetch.callsTo('POST', 'f=game')[0]);
    assert.ok(!('categories' in sent) && !('takenTeams' in sent));
    assert.strictEqual(sent.resetCount, 2);
    assert.ok(!('categories' in JSON.parse(env.localStorage.getItem(KEY))));
    assert.deepStrictEqual(gs.categories, [{ id: 'c' }]);

    await sm.saveGameState(gs, { withTakenTeams: true });
    assert.deepStrictEqual(body(env.fetch.callsTo('POST', 'f=game')[1]).takenTeams, [1]);
    await sm.saveGameStateByCode('zz99', gs);
    assert.ok(env.localStorage.getItem('rq_gamestate_ZZ99'));
  },

  'Risiko: speichern bindet den Stand im Aufrufmoment (autosave ohne await, danach weitergespielt)': async () => {
    const { env, sm } = setup();
    env.fetch.on('POST', '?f=game&code=AB12', { body: { ok: true } });
    sm.setGameCode('AB12');
    const gs = GS({ liveQuestion: { id: 'q1', resolved: false } });
    const p = sm.saveGameState(gs);
    gs.liveQuestion.resolved = true;
    gs.teams[0].score = 999;
    await p;
    const sent = body(env.fetch.callsTo('POST', 'f=game')[0]);
    assert.strictEqual(sent.liveQuestion.resolved, false);
    assert.ok(!('score' in sent.teams[0]));
  },

  'Risiko: mutate(fn, tries) – CAS mit _baseRev, 409-Wiederholung, Abbruch per false, ohne Code null': async () => {
    const { env, sm } = setup();
    assert.strictEqual(await sm.mutate(() => {}), null);
    assert.strictEqual(env.fetch.calls.length, 0);
    sm.setGameCode('AB12');
    env.fetch.on('GET', '?f=game&code=AB12', { body: GS() });
    let n = 0;
    env.fetch.on('POST', '?f=game&code=AB12', () => (++n === 1 ? { status: 409, body: GS({ _rev: 9, neu: 1 }) } : { body: { ok: true, rev: 10 } }));
    const r = await sm.mutate(d => { d.x = 1; });
    assert.strictEqual(r._rev, 10);
    assert.strictEqual(r.neu, 1);
    const posts = env.fetch.callsTo('POST', 'f=game').map(body);
    assert.deepStrictEqual(posts.map(p => p._baseRev), [5, 9]);
    assert.strictEqual(JSON.parse(env.localStorage.getItem(KEY))._rev, 10);
    assert.strictEqual(await sm.mutate(() => false), null);
    env.fetch.on('POST', '?f=game&code=AB12', { status: 409, body: GS() });
    const before = env.fetch.callsTo('POST', 'f=game').length;
    assert.strictEqual(await sm.mutate(() => {}, 2), null);
    assert.strictEqual(env.fetch.callsTo('POST', 'f=game').length - before, 2);
  },

  'Risiko: Registry online unveraendert; offline Scan der Spielstaende, Legacy-Schluessel zaehlt nicht': async () => {
    let { env, sm } = setup();
    env.fetch.on('GET', '?f=games', { body: { AB12: { title: 'A', status: 'setup' } } });
    assert.deepStrictEqual(plain(await sm.loadGamesRegistry()), { AB12: { title: 'A', status: 'setup' } });
    ({ env, sm } = setup('file:'));
    env.localStorage.setItem('rq_gamestate', JSON.stringify(GS()));
    env.localStorage.setItem('rq_questions', '{"categories":[]}');
    await sm.saveGameStateByCode('AB12', GS());
    const reg = plain(await sm.loadGamesRegistry());
    assert.deepStrictEqual(Object.keys(reg), ['AB12']);
    assert.strictEqual(reg.AB12.title, 'Test');
    await sm.deleteGame('ab12');
    assert.deepStrictEqual(plain(await sm.loadGamesRegistry()), {});
    assert.strictEqual(env.fetch.calls.length, 0);
  },

  'Risiko: loeschen per DELETE mit Admin-Token': async () => {
    const { env, sm } = setup();
    env.localStorage.setItem(KEY, '{}');
    env.fetch.on('DELETE', '?f=game&code=AB12', { body: {} });
    await sm.deleteGame('ab12');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(env.fetch.calls[0].headers['X-Admin-Key'], 'LP-Spiele-2026');
  },

  'Risiko: subscribeGameState – SSE-URL, nur Aenderungen, Fehler → Polling, SSE kommt nach transientem Fehler zurueck': async () => {
    const { env, sm } = setup();
    env.fetch.on('GET', '?f=game&code=AB12', { body: GS({ _rev: 6 }) });
    const got = [];
    const sub = sm.subscribeGameState('ab12', gs => got.push(gs));
    await env.flush();
    const es = env.lastEventSource();
    assert.strictEqual(es.url, BASE + '?f=sse&code=AB12');
    es.emitMessage(GS()); es.emitMessage(GS());
    assert.strictEqual(got.length, 1);
    assert.strictEqual(got[0].teams[1].color, '#888');
    assert.strictEqual(got[0]._rev, 5);
    es.emitError();
    await env.flush();
    assert.strictEqual(got.length, 2, 'sofort Polling');
    await env.advance(15000);
    assert.strictEqual(env.eventSources.length, 2, 'SSE erneut versucht');
    sub.unsubscribe();
    assert.strictEqual(env.timers.pending(), 0);
  },

  'Risiko: Legacy ohne Code – gamestate-Endpunkt und Schluessel rq_gamestate': async () => {
    const { env, sm } = setup();
    env.fetch.on('GET', '?f=gamestate', { body: GS() });
    env.fetch.on('POST', '?f=gamestate', { body: { ok: true } });
    assert.strictEqual((await sm.loadGameState())._rev, 5);
    await sm.saveGameState(GS({ categories: [] }));
    const post = env.fetch.callsTo('POST', 'gamestate')[0];
    assert.strictEqual(post.headers['X-Admin-Key'], 'LP-Spiele-2026');
    assert.ok(!('categories' in body(post)));
    assert.ok(env.localStorage.getItem('rq_gamestate'));
    assert.strictEqual(env.localStorage.getItem(KEY), null);
  },

  'Risiko: Fragen-Methoden und Root-admin.html (_apiUrl ueberschrieben) – Kern nutzt dieselbe Basis': async () => {
    const { env, sm } = setup();
    env.fetch.on('GET', '?f=questions', { body: { categories: [{ id: 'c' }] } });
    env.fetch.on('POST', '?f=questions', { body: { ok: true } });
    env.fetch.on('GET', '?f=games', { body: {} });
    sm._apiUrl = r => 'http://localhost:8080/spiele-test/root/api.php?f=' + r;
    assert.deepStrictEqual(plain(await sm.loadQuestions()), { categories: [{ id: 'c' }] });
    assert.strictEqual(await sm.saveQuestions({ categories: [] }), true);
    assert.strictEqual(env.localStorage.getItem('rq_questions'), '{"categories":[]}');
    await sm.loadGamesRegistry();
    assert.ok(env.fetch.calls.every(c => c.url.startsWith('http://localhost:8080/spiele-test/root/api.php?f=')));
  },

  // ── N7: Speichern der Lehrkraft gegen gleichzeitige Schueleraktionen ─────────────
  'N7: Meldung „Ich weiß es!“ uebersteht einen Autosave mit aelterem Stand': async () => {
    const t = teacher();
    t.srv.edit(d => { d.liveQuestion.stealCandidates.push(MELDUNG(2)); });
    t.save();
    await settle(t.env);
    assert.deepStrictEqual(t.srv.st.liveQuestion.stealCandidates, [MELDUNG(2)]);
    assert.strictEqual(t.srv.st._rev, 7, 'ein Schuelergeraet + ein Autosave');
  },

  'N7: Meldung zwischen Laden und Schreiben des Autosaves (409) bleibt, keine Doppelten': async () => {
    const t = teacher();
    t.gd().liveQuestion.stealCandidates = [MELDUNG(2)];
    let once = true;
    t.srv.gate = m => { if (m === 'POST' && once) { once = false; t.srv.edit(d => { d.liveQuestion.stealCandidates = [MELDUNG(2), MELDUNG(3)]; }); } };
    t.save();
    await settle(t.env);
    assert.deepStrictEqual(t.srv.st.liveQuestion.stealCandidates, [MELDUNG(2), MELDUNG(3)]);
  },

  'N7: „Weiß nicht“ und MC-Antwort bleiben erhalten; Punkte zaehlt nur die Lehrkraft, genau einmal': async () => {
    let t = teacher();
    t.srv.edit(d => { d.liveQuestion.teamPassedQuestion = true; });
    t.save();
    await settle(t.env);
    assert.strictEqual(t.srv.st.liveQuestion.teamPassedQuestion, true);

    t = teacher(RUN({ liveQuestion: LQ({ id: 'q2' }) }));
    t.srv.edit(d => { Object.assign(d.liveQuestion, { selectedMcIndex: 0, selectedMcIndices: [0], autoResolved: true, autoCorrect: true }); });
    t.gd().liveQuestion.selectedMcIndex = 1;   // Vormerkung der Lehrkraft verliert gegen die Antwort
    t.save();
    await settle(t.env);
    const lq = t.srv.st.liveQuestion;
    assert.deepStrictEqual([lq.autoResolved, lq.autoCorrect, lq.selectedMcIndex, lq.selectedMcIndices], [true, true, 0, [0]]);
    assert.strictEqual(t.srv.st.teams[0].score, 500, 'noch nicht gewertet');
    for (let i = 0; i < 2; i++) { t.env.ctx.__s = copy(t.srv.st); t.env.run('handleTeamAction(__s)'); }
    await settle(t.env);
    const s = t.srv.st;
    assert.strictEqual(s.teams[0].score, 700);
    assert.strictEqual(s.teams[0].history.length, 1);
    assert.deepStrictEqual(s.session.playedQuestions, { q2: { playedBy: 1, correct: true } });
    assert.strictEqual(Object.keys(s.session.playedCells).length, 1);
    assert.strictEqual(s.liveQuestion.resolved, true);
    t.env.run('closeModal()');
    await settle(t.env);
    assert.strictEqual(t.srv.st.currentTeamIndex, 1, 'Teamwechsel genau einmal');
    assert.strictEqual(t.srv.st.liveQuestion, null);
    assert.strictEqual(t.srv.st.teams[0].score, 700);
  },

  'N7: schon aufgeloest → Antwort/Passen des Geraets wird nicht zurueckgeholt, Meldung schon': async () => {
    const t = teacher();
    t.srv.edit(d => { Object.assign(d.liveQuestion, { teamPassedQuestion: true, autoResolved: true, autoCorrect: true, selectedMcIndex: 1, stealCandidates: [MELDUNG(2)] }); });
    t.env.run('resolveQuestion(false)');
    await settle(t.env);
    const lq = t.srv.st.liveQuestion;
    assert.strictEqual(lq.resolved, true);
    assert.strictEqual(lq.teamPassedQuestion, false);
    assert.ok(!lq.autoResolved);
    assert.strictEqual(lq.selectedMcIndex, null);
    assert.deepStrictEqual(lq.stealCandidates, [MELDUNG(2)]);
    assert.strictEqual(t.srv.st.teams[0].score, 400);
  },

  'N7: „Weiß nicht“ verarbeitet → kommt nicht zurueck, auch wenn die Frage nicht resolved ist': async () => {
    const t = teacher(RUN({ teams: RUN().teams.map(x => Object.assign(x, { score: x.id === 1 ? 500 : 0 })) }));
    t.srv.edit(d => { d.liveQuestion.teamPassedQuestion = true; });
    t.env.ctx.__s = copy(t.srv.st);
    t.env.run('handleTeamAction(__s)');
    await settle(t.env);
    assert.strictEqual(t.srv.st.liveQuestion.teamPassedQuestion, false);
    assert.ok(t.srv.st.session.playedQuestions.q1);
  },

  'N7: andere Frage, erneut geoeffnete oder geschlossene Frage → nichts aus der alten uebernehmen': async () => {
    for (const lq of [LQ({ id: 'q2' }), LQ({ openedAt: 5000 }), null]) {
      const t = teacher();
      t.srv.edit(d => { Object.assign(d.liveQuestion, { teamPassedQuestion: true, autoResolved: true, autoCorrect: true, stealCandidates: [MELDUNG(2)] }); });
      t.gd().liveQuestion = copy(lq);
      t.save();
      await settle(t.env);
      assert.deepStrictEqual(t.srv.st.liveQuestion, lq);
    }
  },

  'N7: Beitritt/Kick und _rev kommen vom Server, resetCount und Spielstand von der Lehrkraft': async () => {
    const t = teacher();
    t.srv.edit(d => { d.takenTeams = [2, 3]; });
    t.gd().teams[0].score = 900;
    t.save();
    await settle(t.env);
    const s = t.srv.st;
    assert.deepStrictEqual(s.takenTeams, [2, 3]);
    assert.strictEqual(s.resetCount, 2);
    assert.strictEqual(s.teams[0].score, 900);
    assert.ok(!('categories' in s));
    assert.strictEqual(t.srv.posts[0]._baseRev, 6);
  },

  'N7: Zellenwahl – ungesehene bleibt, verarbeitete verschwindet, bei offener Frage entfaellt sie': async () => {
    const cell = { slotIdx: 0, diff: 100, teamId: 1, timestamp: 7 };
    const t = teacher(RUN({ liveQuestion: null }));
    t.srv.edit(d => { d.pendingCellAction = cell; });
    t.save();
    await settle(t.env);
    assert.deepStrictEqual(t.srv.st.pendingCellAction, cell, 'noch nicht gesehen');
    t.srv.edit(d => { d.pendingCellAction = Object.assign({}, cell, { teamId: 2 }); });   // nicht am Zug → verwerfen
    t.env.run('startCellActionPoll()');
    await t.env.advance(600); await settle(t.env);
    assert.ok(!t.srv.st.pendingCellAction, 'abgelehnt und geloescht');
    const posts = t.srv.posts.length;
    await t.env.advance(1800); await settle(t.env);
    assert.strictEqual(t.srv.posts.length, posts, 'keine Dauerschleife');
    t.srv.edit(d => { d.pendingCellAction = cell; });
    await t.env.advance(600); await settle(t.env);
    assert.strictEqual(t.srv.st.liveQuestion.id, 'q1', 'Frage geoeffnet');
    assert.ok(!t.srv.st.pendingCellAction);
  },

  'N7: Autosaves bleiben in Reihenfolge, wartende werden zusammengefasst, Stand im Aufrufmoment': async () => {
    const t = teacher();
    let free; const gate = new Promise(r => { free = r; });
    let first = true;
    t.srv.gate = m => { if (m === 'POST' && first) { first = false; return gate; } };
    t.gd().teams[0].score = 1; t.save();
    await settle(t.env);
    t.gd().teams[0].score = 2; t.save();
    t.gd().teams[0].score = 3; t.save();
    t.gd().teams[0].score = 4;   // neuere lokale Eingabe, noch nicht gespeichert
    await settle(t.env);
    assert.strictEqual(t.srv.posts.length, 0, 'der zweite wartet auf den ersten');
    free();
    await settle(t.env);
    assert.deepStrictEqual(t.srv.posts.map(p => p.teams[0].score), [1, 3]);
    assert.strictEqual(t.gd().teams[0].score, 4, 'lokaler Stand bleibt unberuehrt');
  },

  'N7: Reset hinter einem laufenden Autosave gewinnt, leert takenTeams; Start danach ebenso': async () => {
    const t = teacher();
    let free; const gate = new Promise(r => { free = r; });
    let first = true;
    t.srv.gate = m => { if (m === 'POST' && first) { first = false; return gate; } };
    t.save();
    await settle(t.env);
    t.env.run('resetGame()');
    free();
    await settle(t.env);
    let s = t.srv.st;
    assert.deepStrictEqual([s.status, s.resetCount, s.takenTeams, s.liveQuestion], ['setup', 3, [], null]);
    assert.ok(s.teams.every(x => x.score === 0));
    t.gd().boardSlots = RUN().boardSlots;
    t.env.run('startGame()');
    await settle(t.env);
    s = t.srv.st;
    assert.deepStrictEqual([s.status, s.resetCount, s.takenTeams], ['running', 3, []]);
  },

  'N7: haengender Autosave blockiert nicht dauerhaft und holt nach einem Reset nichts zurueck': async () => {
    const t = teacher();
    let free; const gate = new Promise(r => { free = r; });
    let first = true;
    t.srv.gate = m => { if (m === 'POST' && first) { first = false; return gate; } };
    t.save();
    await settle(t.env);
    t.env.run('resetGame()');
    await settle(t.env);
    assert.strictEqual(t.srv.st.status, 'running');
    await t.env.advance(20000); await settle(t.env);
    assert.strictEqual(t.srv.st.status, 'setup');
    free();   // der alte POST trifft verspaetet ein → 409 → keine Wiederholung
    await settle(t.env);
    assert.deepStrictEqual([t.srv.st.status, t.srv.st.resetCount], ['setup', 3]);
  },

  'N7: Server kennt schon einen neueren Reset (zweiter Lehrkraft-Tab) → alter Stand wird nicht geschrieben': async () => {
    const t = teacher();
    t.srv.edit(d => { d.status = 'setup'; d.resetCount = 3; d.liveQuestion = null; d.takenTeams = []; });
    t.save();
    await settle(t.env);
    assert.strictEqual(t.srv.posts.length, 0);
    assert.strictEqual(t.srv.st.status, 'setup');
  },

  'N7: mutate liefert null (Laden scheitert, Dauerkonflikt) → Plain-Save ohne takenTeams; Fehler blockiert nicht': async () => {
    let t = teacher();
    t.srv.gate = (m, b) => (m === 'GET' ? { status: 500 } : 0);
    t.env.localStorage.clear();
    t.save();
    await settle(t.env);
    assert.strictEqual(t.srv.posts.length, 1);
    assert.ok(!('_baseRev' in t.srv.posts[0]) && !('takenTeams' in t.srv.posts[0]));

    t = teacher();
    t.srv.gate = (m, b) => (m === 'POST' && '_baseRev' in b ? { status: 409, body: copy(t.srv.st) } : 0);
    t.save();
    await settle(t.env);
    assert.strictEqual(t.srv.st._rev, 6);
    assert.deepStrictEqual(t.srv.st.takenTeams, [1, 2]);

    t = teacher();
    t.srv.fail = true;
    t.save(); await settle(t.env);
    t.srv.fail = false;
    t.gd().teams[0].score = 7;
    t.save(); await settle(t.env);
    assert.strictEqual(t.srv.st.teams[0].score, 7);
  },

  'N7: ohne Server – Meldung aus einem anderen Fenster bleibt, Reset gewinnt': async () => {
    const t = teacher(RUN(), 'file:');
    const st = RUN(); st.liveQuestion.stealCandidates = [MELDUNG(2)]; st.takenTeams = [2];
    t.env.localStorage.setItem(KEY, JSON.stringify(st));
    t.gd().teams[0].score = 5;
    t.save();
    await settle(t.env);
    const ls = () => JSON.parse(t.env.localStorage.getItem(KEY));
    assert.deepStrictEqual(ls().liveQuestion.stealCandidates, [MELDUNG(2)]);
    assert.deepStrictEqual(ls().takenTeams, [2]);
    assert.strictEqual(ls().teams[0].score, 5);
    t.save();
    t.env.run('resetGame()');
    await settle(t.env);
    assert.deepStrictEqual([ls().status, ls().resetCount, ls().takenTeams], ['setup', 3, []]);
    assert.strictEqual(t.env.fetch.calls.length, 0);
  },

  'N7: Echo des eigenen Speicherns setzt eine neuere MC-Auswahl der Lehrkraft nicht zurueck': async () => {
    const t = teacher(RUN({ liveQuestion: LQ({ id: 'q2' }) }));
    t.env.run('selectMcAnswer(0)');
    await settle(t.env);
    t.env.ctx.__s = copy(t.srv.st);
    t.env.run('selectMcAnswer(1); handleTeamAction(__s);');
    assert.strictEqual(t.gd().liveQuestion.selectedMcIndex, 1);
  },

  // ── N5: Status in der Spielliste ─────────────────────────────────────────────────
  'N5: phase = status in POST, mutate und Offline-Registry; ohne status kein neues Feld': async () => {
    let { env, sm } = setup();
    const srv = fakeServer(env, GS());
    sm.setGameCode('AB12');
    await sm.saveGameState(GS({ phase: 'setup' }));
    assert.strictEqual(srv.st.phase, 'running');
    await sm.mutate(d => { d.status = 'finished'; });
    assert.strictEqual(srv.st.phase, 'finished');
    const alt = GS(); delete alt.status;
    await sm.saveGameState(alt);
    assert.ok(!('phase' in srv.st));
    ({ env, sm } = setup('file:'));
    await sm.saveGameStateByCode('AB12', GS());
    assert.strictEqual((await sm.loadGamesRegistry()).AB12.status, 'running');
  },

  // ── N6: erster Klick klappt auf ──────────────────────────────────────────────────
  'N6: erster Klick auf eine eingeklappte Kategorie klappt auf, zweiter zu': async () => {
    const t = teacher();
    const clicks = [];
    const orig = t.env.document.createElement;
    t.env.document.createElement = tag => { const e = orig(tag); e.addEventListener = (n, f) => clicks.push([e, f]); return e; };
    const header = () => { clicks.length = 0; t.env.run('renderSlotSourceList()'); return clicks.find(c => /slot-cat-header/.test(c[0].className)); };
    let h = header();
    assert.ok(/collapsed/.test(h[0].className));
    h[1](); h = header();
    assert.ok(!/collapsed/.test(h[0].className));
    h[1]();
    assert.ok(/collapsed/.test(header()[0].className));
  },

  // ── N14 / N16: Reset und „Nochmal spielen“ ───────────────────────────────────────
  'N14: nach Reset und „Nochmal spielen“ sind die bisherigen Teams vorausgewaehlt, leere Liste = alle': async () => {
    for (const fn of ['resetGame()', 'replayGame()']) {
      const t = teacher();
      t.env.run(fn);
      t.env.run('showTeamSelectScreen()');
      assert.deepStrictEqual(plain(t.env.run('selectedTeamIds')), [1, 2], fn);
      t.gd().activeTeamIds = [];
      t.env.run('showTeamSelectScreen()');
      assert.deepStrictEqual(plain(t.env.run('selectedTeamIds')), [1, 2, 3], 'leer = alle');
      await settle(t.env);
    }
  },

  'N16: Reset bei offener Frage – Modal zu, kein Timer/keine Abfrage wertet oder speichert nach': async () => {
    for (const fn of ['resetGame()', 'replayGame()']) {
      const t = teacher();
      t.env.el('question-modal').classList.add('open');
      t.env.run('timerRemaining = 3; startTimer(); startTeamActionPoll(); startCellActionPoll(); scoresBeforeQuestion = {1: 1}; stealPhase = true; modalResolved = true;');
      await settle(t.env);
      const es = t.env.lastEventSource();
      t.env.run(fn);
      assert.ok(!t.env.el('question-modal').classList.contains('open'), fn);
      assert.ok(es.closed);
      assert.deepStrictEqual(plain(t.env.run('[currentQuestionId, currentSlot, stealPhase, modalResolved, scoresBeforeQuestion]')), [null, null, false, false, null]);
      await settle(t.env);
      const posts = t.srv.posts.length;
      assert.strictEqual(posts, 1, 'nur der Reset selbst');
      await t.env.advance(60000); await settle(t.env);
      assert.strictEqual(t.srv.posts.length, posts);
      assert.strictEqual(t.srv.st.teams[0].score, 0);
      assert.strictEqual(t.env.timers.pending(), 0);
    }
  },

  'N16: Timer-Ablauf laedt gerade, waehrend zurueckgesetzt wird → keine Wertung, kein Spielende': async () => {
    const t = teacher();
    let free; const gate = new Promise(r => { free = r; });
    t.srv.gate = m => (m === 'GET' ? gate : 0);
    t.env.run('timerExpired()');
    await settle(t.env);
    t.env.run('resetGame()');
    free();
    await settle(t.env);
    assert.strictEqual(t.srv.st.status, 'setup');
    assert.strictEqual(t.env.run('modalResolved'), false);
    assert.strictEqual(t.srv.posts.length, 1);

    const u = teacher();   // letzte Frage geschlossen → Endbildschirm nach 500 ms; Reset davor gewinnt
    u.env.run("modalResolved = true; gameData.teams.forEach(x => { x.score = 0; }); closeModal(); resetGame();");
    await u.env.advance(1000); await settle(u.env);
    assert.strictEqual(u.srv.st.status, 'setup');
  },

  // ── N4: Zahlenfelder klemmen ─────────────────────────────────────────────────────
  'N4: team.id, score und Verlaufswerte werden Zahlen; fehlende Felder bleiben weg, null bleibt null': async () => {
    const { env, sm } = setup();
    const x = '<img src=x onerror=alert(1)>';
    const id = 1797450277255;
    fakeServer(env, GS({ teams: [
      { id, color: '#123456', score: 500, history: [{ difficulty: 100, scoreChange: -100, correct: false }] },
      { id: x, color: '#123456', score: x, history: [{ difficulty: x, scoreChange: x }, null, {}] },
      { color: '#123456' }, { id: 5, color: '#123456', score: null }, null] }));
    sm.setGameCode('AB12');
    const ts = plain((await sm.loadGameState()).teams);
    assert.deepStrictEqual(ts[0], { id, color: '#123456', score: 500, history: [{ difficulty: 100, scoreChange: -100, correct: false }] });
    assert.deepStrictEqual(ts[1], { id: 0, color: '#123456', score: 0, history: [{ difficulty: 0, scoreChange: 0 }, null, {}] });
    assert.deepStrictEqual(ts[2], { color: '#123456' });
    assert.strictEqual(ts[3].score, null);
  },

  'N7: leerer Verlauf kommt vom Server als [] (PHP) → gespielte Fragen gehen beim Speichern nicht verloren': async () => {
    const t = teacher();
    t.srv.edit(d => { d.session = { playedQuestions: [], playedCells: [] }; });
    t.env.run("StorageManager.loadGameState().then(gs => { gameData = Object.assign(gs, { categories: __gs.categories }); })");
    await settle(t.env);
    t.env.run('resolveQuestion(true)');
    await settle(t.env);
    assert.deepStrictEqual(t.srv.st.session.playedQuestions, { q1: { playedBy: 1, correct: true } });
  },

  'N7: MC-Antwort des Schuelergeraets (view.html) laeuft per CAS – Meldung/Speichern dazwischen bleibt, nach Reset keine Antwort': async () => {
    const html = require('fs').readFileSync(require('path').join(REPO, 'risiko-quiz/view.html'), 'utf8');
    const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(x => x.includes('function selectMcOption'));
    const student = () => {
      const { env, sm } = setup();
      env.run(src);
      const srv = fakeServer(env, RUN({ liveQuestion: LQ({ id: 'q2' }) }));
      sm.setGameCode('AB12');
      env.run('myTeamId = 1');
      env.ctx.__q = CATS[0].subcategories[0].questions[1];
      env.ctx.__lq = LQ({ id: 'q2' });
      return { env, srv };
    };
    let { env, srv } = student();
    let once = true;
    srv.gate = m => { if (m === 'POST' && once) { once = false; srv.edit(d => { d.liveQuestion.stealCandidates = [MELDUNG(2)]; d.teams[1].score = 1; }); } };
    await env.run('selectMcOption(0, __q, __lq)');
    const lq = srv.st.liveQuestion;
    assert.deepStrictEqual([lq.autoResolved, lq.autoCorrect, lq.selectedMcIndex, lq.selectedMcIndices], [true, true, 0, [0]]);
    assert.deepStrictEqual(lq.stealCandidates, [MELDUNG(2)]);
    assert.strictEqual(srv.st.teams[1].score, 1);
    assert.strictEqual(srv.st.teams[0].score, 500, 'Punkte vergibt nur die Lehrkraft');
    const n = srv.st._rev;
    await env.run('selectMcOption(1, __q, __lq)');
    assert.strictEqual(srv.st._rev, n, 'zweiter Klick zaehlt nicht');

    ({ env, srv } = student());
    once = true;
    srv.gate = m => { if (m === 'POST' && once) { once = false; srv.edit(d => { d.status = 'setup'; d.resetCount = 3; d.liveQuestion = null; }); } };
    await env.run('selectMcOption(0, __q, __lq)');
    assert.deepStrictEqual([srv.st.status, srv.st.liveQuestion, srv.st._rev], ['setup', null, 6]);
    await env.run('selectCell(0, 100)');
    assert.ok(!srv.st.pendingCellAction, 'keine Feldwahl im Setup');
  },

  // ── AP-7.fix1 ──────────────────────────────────────────────────────────────────
  'M1: fremder Reset (Server kennt neueren resetCount) → ein Hinweis, Serverstand uebernommen, naechste Aktion kommt an': async () => {
    const t = teacher();
    t.env.fetch.on('GET', '?f=questions', { body: { categories: copy(CATS) } });
    const shown = notices(t);
    const alerts = []; t.env.ctx.alert = m => alerts.push(m);
    t.env.el('question-modal').classList.add('open');
    t.env.run('timerRemaining = 30; startTimer(); startTeamActionPoll(); startTakenTeamsPoll();');
    await settle(t.env);
    const es = t.env.lastEventSource();
    t.srv.edit(d => { d.status = 'setup'; d.resetCount = 3; d.liveQuestion = null; d.takenTeams = []; d.boardSlots = []; d.teams.forEach(x => { x.score = 0; }); });
    t.gd().teams[0].score = 900;
    t.save(); t.save();
    await settle(t.env);
    assert.ok(t.srv.posts.every(p => p.resetCount === 3), 'alter Stand nie geschrieben');
    assert.strictEqual(t.srv.st.status, 'setup');
    assert.strictEqual(shown.length, 1, 'genau ein Hinweis');
    assert.ok(/zurückgesetzt/.test(shown[0]));
    assert.deepStrictEqual(alerts, [], 'kein blockierendes alert');
    const g = t.gd();
    assert.deepStrictEqual([g.resetCount, g.status, g.liveQuestion, g.teams[0].score], [3, 'setup', null, 0]);
    assert.ok(!t.env.el('question-modal').classList.contains('open'), 'Fragenmodal zu');
    assert.ok(es.closed, 'Abo beendet');
    assert.strictEqual(t.env.run('currentQuestionId'), null);
    const gets = t.env.fetch.callsTo('GET', 'f=game&').length;
    await t.env.advance(60000); await settle(t.env);
    assert.strictEqual(t.env.fetch.callsTo('GET', 'f=game&').length, gets, 'kein Dauer-Neuladen, kein Timer wertet nach');
    assert.strictEqual(t.srv.st.teams[0].score, 0);
    t.gd().meta.title = 'Neu';
    t.save();
    await settle(t.env);
    assert.deepStrictEqual([t.srv.st.meta.title, t.srv.st.resetCount, t.srv.st.status], ['Neu', 3, 'setup']);
    assert.strictEqual(shown.length, 1);
  },

  'M1: Server dauerhaft weiter und laeuft wieder → einmal uebernommen, Altsave waehrend der Uebernahme ohne zweiten Hinweis, danach speichern wieder': async () => {
    const t = teacher();
    let free; const gate = new Promise(r => { free = r; });
    t.env.fetch.on('GET', '?f=questions', () => gate.then(() => ({ body: { categories: copy(CATS) } })));
    const shown = notices(t);
    t.srv.edit(d => { d.resetCount = 5; d.liveQuestion = null; d.takenTeams = [2]; });
    t.save();
    await settle(t.env);
    assert.strictEqual(shown.length, 1);
    t.gd().teams[0].score = 1;   // Aktion, waehrend die Uebernahme noch laedt (alter Stand)
    t.save();
    await settle(t.env);
    free();
    await settle(t.env);
    assert.strictEqual(shown.length, 1, 'derselbe Vorfall → kein zweiter Hinweis');
    assert.strictEqual(t.srv.posts.length, 0, 'nichts Altes geschrieben');
    assert.deepStrictEqual([t.gd().resetCount, t.gd().status, t.gd().teams[0].score], [5, 'running', 500]);
    t.gd().teams[0].score = 777;
    t.save();
    await settle(t.env);
    assert.deepStrictEqual([t.srv.st.teams[0].score, t.srv.st.resetCount, t.srv.st.takenTeams], [777, 5, [2]]);
    await t.env.advance(30000); await settle(t.env);
    assert.strictEqual(shown.length, 1);
    t.gd().teams[0].score = 778;
    t.save();
    await settle(t.env);
    assert.strictEqual(t.srv.st.teams[0].score, 778);
  },

  'M1: Menue → Speichern meldet Erfolg, Fehlschlag als Fehler und beim fremden Reset nur den Hinweis': async () => {
    const t = teacher();
    t.env.fetch.on('GET', '?f=questions', { body: { categories: copy(CATS) } });
    const shown = notices(t);
    const alerts = []; t.env.ctx.alert = m => alerts.push(m);
    await t.env.run('saveFromMenu()');
    assert.deepStrictEqual(alerts, ['Spielstand gespeichert.']);
    t.srv.fail = true;
    await t.env.run('saveFromMenu()');
    assert.strictEqual(alerts.length, 2);
    assert.ok(/nicht gespeichert/.test(alerts[1]), alerts[1]);
    t.srv.fail = false;
    t.srv.edit(d => { d.status = 'setup'; d.resetCount = 3; d.liveQuestion = null; });
    await t.env.run('saveFromMenu()');
    await settle(t.env);
    assert.strictEqual(alerts.length, 2, 'ein Hinweis je Vorfall');
    assert.strictEqual(shown.length, 1);

    const u = teacher(RUN(), 'file:');   // ohne Server: lokal geschrieben = gespeichert
    u.env.localStorage.clear();
    const a2 = []; u.env.ctx.alert = m => a2.push(m);
    await u.env.run('saveFromMenu()');
    assert.deepStrictEqual(a2, ['Spielstand gespeichert.']);
    assert.strictEqual(JSON.parse(u.env.localStorage.getItem(KEY)).resetCount, 2);
  },

  'G1: Meldung „Ich weiß es!“ vor „Weiß nicht“ im selben Stand → Klau-Kandidat sofort, nichts doppelt': async () => {
    const t = teacher();
    t.srv.edit(d => { d.liveQuestion.stealCandidates = [MELDUNG(2)]; d.liveQuestion.teamPassedQuestion = true; });
    t.env.ctx.__s = copy(t.srv.st);
    t.env.run('handleTeamAction(__s)');
    assert.strictEqual(t.env.run('stealPhase'), true);
    assert.deepStrictEqual(plain(t.gd().liveQuestion.stealCandidates), [MELDUNG(2)]);
    assert.strictEqual(t.env.el('steal-candidates-list').children.length, 1, 'Kandidat sofort angezeigt');
    await settle(t.env);
    t.env.ctx.__s = copy(t.srv.st);
    t.env.run('handleTeamAction(__s)');
    await settle(t.env);
    assert.strictEqual(t.env.el('steal-candidates-list').children.length, 1, 'kein zweites Rendern/kein zweiter Start');
    assert.deepStrictEqual(t.srv.st.liveQuestion.stealCandidates, [MELDUNG(2)]);
    assert.strictEqual(t.srv.st.liveQuestion.stealPhase, true);
  },

  'Regeln: „Weiß nicht" kostet fest 100, Zeit steht, gemeldetes Team ist automatisch dran (neuer Timer)': async () => {
    const t = teacher();
    t.env.run('gameData.teams[0].score = 500; gameData.liveQuestion.stealCandidates = [' + JSON.stringify(MELDUNG(2)) + '];');
    t.env.run('weissNicht()');
    const gd = t.gd();
    assert.strictEqual(gd.teams[0].score, 400, '−100 statt Feldwert');
    assert.strictEqual(gd.liveQuestion.stealPhase, true);
    assert.strictEqual(gd.liveQuestion.stealPickedTeam, 2, 'erstes gemeldetes Team automatisch gewählt');
    assert.ok(gd.liveQuestion.stealOpenedAt > 0, 'neuer Timer für die Übernahme');
    assert.strictEqual(t.env.run('timerRemaining'), 30);
  },

  'Regeln: Übernahme falsch −100 → nächstes Team der Meldereihenfolge, richtig +Feldwert': async () => {
    const t = teacher();
    t.env.run('gameData.liveQuestion.stealCandidates = [' + JSON.stringify(MELDUNG(3)) + ',' + JSON.stringify(MELDUNG(2)) + '];');
    t.env.run('resolveQuestion(false)');
    assert.strictEqual(t.gd().teams[0].score, 400, 'falsche Antwort des Teams am Zug kostet den Feldwert (100)');
    assert.strictEqual(t.gd().liveQuestion.stealPickedTeam, 3, 'Reihenfolge der Meldung, nicht der Team-Id');
    t.env.run('resolveStealAnswer(false)');
    assert.strictEqual(t.gd().teams[2].score, 400, 'falsch beim Übernehmen −100');
    assert.strictEqual(t.gd().liveQuestion.stealPickedTeam, 2, 'nächstes gemeldetes Team');
    t.env.run('resolveStealAnswer(true)');
    assert.strictEqual(t.gd().teams[1].score, 600, 'richtig beim Übernehmen +Feldwert');
    assert.strictEqual(t.env.run('stealPhase'), false);
    assert.strictEqual(t.gd().liveQuestion.answer, 'A');
  },

  'Regeln: Übernahme-Zeit abgelaufen zählt als falsch, ohne Meldungen keine Übernahme': async () => {
    const t = teacher();
    t.env.run('gameData.liveQuestion.stealCandidates = [' + JSON.stringify(MELDUNG(2)) + '];');
    t.env.run('resolveQuestion(false)');
    await t.env.run('timerExpired()');
    assert.strictEqual(t.gd().teams[1].score, 400);
    assert.strictEqual(t.env.run('stealPhase'), false, 'keine weiteren Meldungen → Ende');
    const u = teacher();
    u.env.run('resolveQuestion(false)');
    assert.strictEqual(u.env.run('stealPhase'), false, 'niemand gemeldet → keine Übernahme');
  },
};
