'use strict';
// AP-7.7: Nebenfunde N24 (Risiko), N25 (Roster-Spiele), N27/N28 (Leiterspiel), N29 (Kick).
// Echte Seitenskripte gegen den Server-Nachbau (helpers/fake-page.js).
// N26 und N30: siehe nebenfunde-beitritt.test.js.
const assert = require('assert');
const { page, inline, copy } = require('./helpers/fake-page');

const t = {};
const open = (p, id) => p.env.el(id).classList.contains('open');

// ---- N27 / N28 Leiterspiel (Lehrkraft) -------------------------------------
const FRAGE = { id: 'q1', kategorie: 'k', schwierigkeit: 'leicht', frage: 'F?', typ: 'multiple_choice', antworten: ['a', 'b'], richtig: 0, erklaerung: '' };
const LS = extra => Object.assign({
  meta: { gameCode: 'AB12', title: 'Alt', createdAt: '2026-01-01T00:00:00.000Z' }, phase: 'playing',
  teams: ['A', 'B'].map(name => ({ name, emoji: 'x', position: 1, score: 0, correctCount: 0, wrongCount: 0 })),
  turnOrder: [0, 1], currentTurnIdx: 0, board: [null, ...Array.from({ length: 10 }, (_, i) => ({ number: i + 1, difficulty: 'leicht' }))],
  usedQuestionIds: [], takenTeams: [], resetCount: 0, liveQuestion: null, activeCategoryIds: ['k'], customBoardId: null,
  pendingDice: null, singlePlayerMode: false, _rev: 5 }, extra || {});
async function ladders(state) {
  const p = page('Leiterspiel-quiz', 'ls-', { AB12: state || LS() });
  p.env.load('Leiterspiel-quiz/js/board-themes.js');
  p.env.load('Leiterspiel-quiz/js/leiterspiel.js');
  p.env.run(`renderBoard = renderTeamList = updatePieces = updateTeamList = updateActiveBanner = drawLaddersAndSnakes = renderDiceOrderList = spawnConfetti = () => {};
    showScreen = () => {}; getFieldCount = () => 10;
    fragenBank = { kategorien: [{ id: 'k', icon: '', name: 'K' }], fragen: [${JSON.stringify(FRAGE)}] };`);
  p.gs = () => p.env.run('gameState');
  await p.env.run('_gsEnter')('AB12');
  return p;
}
t['N27 Leiterspiel: zweite Startreihe ohne Neuladen wuerfelt wieder statt zu starten'] = async () => {
  const p = await ladders(LS({ phase: 'dice-order', turnOrder: [] }));
  const btn = p.env.el('btn-dice-order');
  p.env.run('diceOrderState.rolls = [5, 2]; resolveOrderRolls()');
  assert.strictEqual(btn.textContent, 'Spiel starten');
  btn.onclick();                                  // erstes Spiel startet
  assert.strictEqual(p.gs().phase, 'playing');
  p.env.run('confirmQuit')();
  await p.env.flush();
  await p.env.run('createNewGame')();
  p.env.run(`gameState.teams = [{ name: 'C' }, { name: 'D' }]; gameState.phase = 'dice-order'; var rolls = 0; rollForOrder = () => { rolls++; }; initDiceOrder()`);
  assert.deepStrictEqual([btn.textContent, btn.disabled], ['🎲 Würfeln für C', false]);
  btn.onclick();
  assert.deepStrictEqual([p.env.run('rolls'), p.gs().phase], [1, 'dice-order']);
};
t['N27 Leiterspiel: Betreten einer laufenden Startreihe wuerfelt'] = async () => {
  const p = await ladders(LS({ phase: 'dice-order', turnOrder: [] }));
  assert.strictEqual(p.env.el('btn-dice-order').onclick, p.env.run('rollForOrder'));
  assert.strictEqual(p.env.el('btn-dice-order').textContent, '🎲 Würfeln für A');
};

const LIVE = { id: 'q1', teamIdx: 0, diceResult: 2, question: FRAGE, resolved: false, selectedMcIndex: null, autoCorrect: null };
t['N28 Leiterspiel: Beenden schliesst Modal und Timer, ohne zu werten oder zu speichern'] = async () => {
  const p = await ladders(LS({ liveQuestion: LIVE }));
  assert.ok(open(p, 'question-modal'));
  p.env.run('confirmQuit')();
  await p.env.flush();
  assert.ok(!open(p, 'question-modal'));
  await p.env.advance(120000);
  assert.strictEqual(p.srv.posts.length, 1);       // nur der Reset
  assert.deepStrictEqual([p.g().phase, p.g().resetCount], ['setup', 1]);
  assert.deepStrictEqual([p.env.run('currentQuestion'), p.env.run('_lastSSELiveQId')], [null, null]);
};
t['N28 Leiterspiel: Beenden waehrend des Wuerfelns oeffnet keine Frage mehr'] = async () => {
  for (const wait of [300, 900]) {                 // in der Animation bzw. kurz vor dem Oeffnen
    const p = await ladders();
    p.env.run('rollDice')();
    await p.env.advance(wait);
    const before = p.srv.posts.length;
    p.env.run('confirmQuit')();
    await p.env.flush();
    await p.env.advance(120000);
    assert.ok(!open(p, 'question-modal'), 'nach ' + wait + ' ms');
    assert.strictEqual(p.srv.posts.length, before + 1);
    assert.strictEqual(p.env.run('gameState.usedQuestionIds.size'), 0);
  }
};
t['N28 Leiterspiel: ausstehender Sieg, Leiter oder Bonus trifft kein neues Spiel'] = async () => {
  for (const [field, dice] of [[null, 9], [{ ladderTo: 8 }, 2], [{ bonusType: 'swap' }, 2]]) {
    const st = LS({ liveQuestion: Object.assign({}, LIVE, { diceResult: dice }), pendingDice: dice });
    if (field) Object.assign(st.board[3], field);
    const p = await ladders(st);
    p.env.run('gameState.lastAnswerCorrect = true; continueAfterQuestion()');
    p.env.run('confirmQuit')();
    await p.env.flush();
    const code = await p.env.run('createNewGame')();
    const posts = p.srv.posts.length;
    await p.env.advance(5000);
    assert.deepStrictEqual([p.gs().phase, p.g(code).phase, p.srv.posts.length], ['setup', 'setup', posts]);
    assert.ok(!open(p, 'bonus-modal'));
  }
};
t['N28 Leiterspiel: Beenden, waehrend eine Wertung noch laedt, wertet nicht nach'] = async () => {
  const p = await ladders(LS({ liveQuestion: LIVE }));
  const done = p.env.run('resolveQuestion')(true);  // laedt zuerst den frischen Stand
  p.env.run('confirmQuit')();
  await done; await p.env.flush();
  assert.deepStrictEqual([p.srv.posts.length, p.g().phase], [1, 'setup']);
};
t['N28 Leiterspiel: ohne Beenden laeuft alles weiter (Frage, Wertung, Sieg)'] = async () => {
  const p = await ladders();
  p.env.run('rollDice')();
  await p.env.advance(1300);
  assert.ok(open(p, 'question-modal'));
  p.env.run('gameState.pendingDice = 9; resolveQuestion(true)');
  await p.env.flush();
  p.env.run('continueAfterQuestion')();
  await p.env.advance(600);
  assert.strictEqual(p.g().phase, 'finished');
};

// ---- N29 Kick schlaegt fehl ------------------------------------------------
const QP = extra => Object.assign({ meta: { gameCode: 'AB12', title: 'T' }, phase: 'playing', round: 1, currentTeamIdx: 0, fieldCount: 2,
  teams: [{ name: 'A', position: 0, color: '#111' }, { name: 'B', position: 0, color: '#222' }], board: [{}, {}], usedQuestionIds: [], takenTeams: [0, 1], resetCount: 1, _rev: 3 }, extra || {});
const RQ = extra => Object.assign({ meta: { gameCode: 'AB12', title: 'T', settings: { stealMode: true, timerEnabled: false } }, status: 'running',
  teams: [{ id: 111, name: 'A', score: 500, color: '#111', history: [] }, { id: 222, name: 'B', score: 500, color: '#222', history: [] }],
  activeTeamIds: [111, 222], currentTeamIndex: 0, boardSlots: [], session: { playedQuestions: {}, playedCells: {} }, takenTeams: [111, 222], resetCount: 1, _rev: 3 }, extra || {});
const KICK = {
  Leiterspiel: async () => { const p = await ladders(LS({ takenTeams: [0, 1] })); return Object.assign(p, { taken: () => p.gs().takenTeams, ids: [0, 1] }); },
  QuizPfad: async () => {
    const p = page('quizpfad', 'qp-', { AB12: QP() });
    p.env.load('quizpfad/js/quizpfad.js');
    p.env.run(`QpStorage.setCode('AB12'); takenTeams = [0, 1]; renderSidebar = () => {};`);
    return Object.assign(p, { taken: () => p.env.run('takenTeams'), ids: [0, 1] });
  },
  'Risiko-Quiz': async () => {
    const p = page('risiko-quiz', '', { AB12: RQ() });
    p.env.load('risiko-quiz/js/shared.js'); p.env.load('risiko-quiz/js/game.js');
    p.env.run(`StorageManager.setGameCode('AB12'); gameData = ${JSON.stringify(RQ())}; refreshTeamConn = () => {};`);
    return Object.assign(p, { taken: () => p.env.run('gameData.takenTeams'), ids: [111, 222] });
  },
};
for (const name of Object.keys(KICK)) {
  t['N29 ' + name + ': fehlgeschlagener Kick laesst das Team belegt und meldet sich'] = async () => {
    const p = await KICK[name]();
    p.srv.fail = true;
    await p.env.run('kickTeam')(p.ids[0]);
    assert.deepStrictEqual(copy(p.taken()), p.ids);
    assert.strictEqual(p.alerts.length, 1);
    assert.ok(/getrennt/.test(p.alerts[0]), p.alerts[0]);
    p.srv.failGet = true;                          // auch das Nachladen scheitert
    await p.env.run('kickTeam')(p.ids[0]);
    assert.deepStrictEqual(copy(p.taken()), p.ids);
  };
  t['N29 ' + name + ': verlorene Antwort, Server hat getrennt → frei, keine Meldung'] = async () => {
    const p = await KICK[name]();
    p.srv.fail = true;
    p.srv.games.AB12.takenTeams = [p.ids[1]];
    await p.env.run('kickTeam')(p.ids[0]);
    assert.deepStrictEqual([copy(p.taken()), p.alerts.length], [[p.ids[1]], 0]);
  };
  t['N29 ' + name + ': erfolgreicher Kick wie bisher'] = async () => {
    const p = await KICK[name]();
    await p.env.run('kickTeam')(p.ids[0]);
    assert.deepStrictEqual([copy(p.taken()), p.g().takenTeams, p.alerts.length], [[p.ids[1]], [p.ids[1]], 0]);
  };
}

// ---- N24 Risiko-Quiz (Schuelergeraet) ---------------------------------------
const RQQ = { categories: [{ id: 'c', name: 'C', subcategories: [{ id: 's', name: 'S', questions: [
  { id: 'q1', question: 'Eins?', type: 'open', difficulty: 100, answer: 'x' }, { id: 'q2', question: 'Zwei?', type: 'open', difficulty: 100, answer: 'y' },
  { id: 'm1', question: 'MC?', type: 'mc', options: ['a', 'b'], correctIndex: 0, difficulty: 100 }] }] }] };
const LQ = (id, openedAt) => Object.assign({ id, teamId: 111, resolved: false, stealCandidates: [], teamPassedQuestion: false }, openedAt ? { openedAt } : {});
async function risk(myId, lq) {
  const p = page('risiko-quiz', '', { AB12: RQ({ liveQuestion: lq }) }, { search: '?code=AB12', questions: RQQ });
  p.env.localStorage.setItem('rq_myteam_AB12', String(myId));
  p.env.load('risiko-quiz/js/shared.js');
  inline(p.env, 'risiko-quiz/view.html');
  p.env.run('renderBoard = renderTeams = () => {}');
  await p.env.run('init')();
  await p.env.flush();
  assert.strictEqual(p.env.run('myTeamId'), myId);
  p.change = f => { f(p.g()); p.g()._rev++; };    // Server ist weiter, das Geraet weiss es noch nicht
  p.show = async f => { p.change(f); p.env.lastEventSource().emitMessage(copy(p.g())); await p.env.flush(); };
  return p;
}
const ACT = { pressWeissNicht: { me: 111, btn: 'btn-sq-weiss-nicht', hit: lq => !!lq.teamPassedQuestion, text: '❓ Weiß nicht' },
  pressIchWeissEs: { me: 222, btn: 'btn-sq-ich-weiss-es', hit: lq => lq.stealCandidates.some(c => c.teamId === 222), text: '🙋 Ich weiß es!' } };
for (const fn of Object.keys(ACT)) {
  const A = ACT[fn];
  t['N24 ' + fn + ': gilt nicht fuer eine inzwischen geoeffnete andere Frage'] = async () => {
    const p = await risk(A.me, LQ('q1', 1000));
    p.change(g => { g.liveQuestion = LQ('q2', 2000); });
    await p.env.run(fn)();
    assert.ok(!A.hit(p.g().liveQuestion));
    assert.strictEqual(p.env.el('sq-text').innerHTML, 'Zwei?');   // zeigt sofort die neue Frage
    assert.deepStrictEqual([p.env.el(A.btn).disabled, p.env.el(A.btn).textContent], [false, A.text]);
    await p.env.run(fn)();                                         // und ist dort benutzbar
    assert.ok(A.hit(p.g().liveQuestion));
  };
  t['N24 ' + fn + ': gilt nicht fuer dieselbe Frage, die neu geoeffnet wurde (openedAt)'] = async () => {
    const p = await risk(A.me, LQ('q1', 1000));
    p.change(g => { g.liveQuestion = LQ('q1', 2000); });
    await p.env.run(fn)();
    assert.ok(!A.hit(p.g().liveQuestion));
  };
  t['N24 ' + fn + ': Fragenwechsel zwischen Laden und Schreiben (409)'] = async () => {
    const p = await risk(A.me, LQ('q1', 1000));
    p.srv.before = cur => { cur.liveQuestion = LQ('q2', 2000); cur._rev++; };
    await p.env.run(fn)();
    assert.ok(!A.hit(p.g().liveQuestion));
  };
  t['N24 ' + fn + ': dieselbe Frage, auch ohne openedAt (Altstand)'] = async () => {
    for (const at of [1000, undefined]) {
      const p = await risk(A.me, LQ('q1', at));
      await p.env.run(fn)();
      assert.ok(A.hit(p.g().liveQuestion));
      assert.strictEqual(p.env.el(A.btn).disabled, true);
    }
  };
  t['N24 ' + fn + ': Verbindungsfehler gibt den Knopf wieder frei'] = async () => {
    const p = await risk(A.me, LQ('q1', 1000));
    p.srv.fail = true;
    await p.env.run(fn)();
    assert.deepStrictEqual([p.env.el(A.btn).disabled, p.env.el(A.btn).textContent], [false, A.text]);
  };
}
t['N24 Weiss nicht: bleibt gemeldet, wenn gepufferte alte Staende nachkommen (SSE) und nach F5'] = async () => {
  const p = await risk(111, LQ('q1', 1000));
  const old = copy(p.g());
  await p.env.run('pressWeissNicht')();
  const now = copy(p.g());
  const es = p.env.lastEventSource(), btn = p.env.el('btn-sq-weiss-nicht');
  es.emitMessage(Object.assign(copy(old), { liveQuestion: null, _rev: 1 }));   // vor der Frage
  es.emitMessage(Object.assign(copy(old), { _rev: 2 }));                      // Frage geoeffnet
  es.emitMessage(now);                                                        // Meldung angekommen
  assert.deepStrictEqual([btn.disabled, btn.textContent], [true, '⏳ Warte auf Spielleiter…']);
  const f5 = await risk(111, now.liveQuestion);
  assert.strictEqual(f5.env.el('btn-sq-weiss-nicht').disabled, true);
};
t['N24 Ich weiss es: Meldung der alten Frage gilt auf der neuen nicht als abgegeben'] = async () => {
  const p = await risk(222, LQ('q1', 1000));
  await p.env.run('pressIchWeissEs')();
  assert.strictEqual(p.env.run('hasRaisedHand'), true);
  await p.show(g => { g.liveQuestion = LQ('q1', 2000); });      // Schliessen verpasst
  assert.deepStrictEqual([p.env.run('hasRaisedHand'), p.env.el('btn-sq-ich-weiss-es').disabled], [false, false]);
};
t['N24 MC-Antwort: gilt nicht fuer dieselbe neu geoeffnete Frage'] = async () => {
  const p = await risk(111, LQ('m1', 1000));
  p.change(g => { g.liveQuestion = LQ('m1', 2000); });
  await p.env.run('lq => selectMcOption(0, GameModel.findQuestion(viewData, "m1"), lq)')(LQ('m1', 1000));
  assert.ok(!p.g().liveQuestion.autoResolved);
};

// ---- N25 Roster-Spiele: gekicktes Geraet schreibt nicht ----------------------
const P = ids => ids.map(id => ({ id, name: id.toUpperCase() }));
const ROSTER = {
  insider: { prefix: 'in-', core: ['insider/js/round-shared.js', 'insider/js/vote-shared.js'], act: "submitVote('p-b')", votes: 'votes',
    round: { num: 1, phase: 'voting', masterId: 'p-m', secretWord: 'W', insiderId: 'p-b', votes: {}, runoffIds: null, votedId: null } },
  hochstapler: { prefix: 'hs-', core: ['insider/js/vote-shared.js'], act: "submitVote('p-b')", votes: 'votes',
    round: { num: 1, phase: 'voting', secretWord: 'W', impostorIds: ['p-b'], votes: {}, runoffIds: null, votedId: null, speakOrder: ['p-a', 'p-b', 'p-m'] } },
  'just-one': { prefix: 'jo-', core: ['just-one/js/round-shared.js'], act: "document.getElementById('clue-input').value = 'Hinweis'; submitClue()", votes: 'clues',
    round: { num: 1, phase: 'collecting', guesserId: 'p-m', secretWord: 'W', clues: {}, struckIds: [] } },
};
async function device(dir, ids, round) {
  const R = ROSTER[dir];
  const st = { meta: { gameCode: 'AB12', title: 'T' }, phase: 'playing', players: P(ids), turnOrder: ids, currentTurnIdx: 0,
    settings: { targetRounds: 5, timerSec: 60, hintRounds: 1 }, roundsPlayed: 0, correctCount: 0, results: {}, roundHistory: [], currentRound: Object.assign(copy(R.round), round || {}), _rev: 4 };
  const p = page(dir, R.prefix, { AB12: st });
  p.key = R.prefix.replace('-', '_') + 'playerId_AB12';
  p.env.localStorage.setItem(p.key, 'p-a');
  p.env.load(dir + '/js/shared.js');
  R.core.forEach(f => p.env.load(f));
  p.env.load(dir + '/js/play.js');
  p.env.run("renderPlayScreen = () => {}; enterCode('AB12')");
  await p.env.flush(20);
  assert.strictEqual(p.env.run('myPlayerId'), 'p-a');
  p.kick = cur => { cur.players = P(['p-b', 'p-m']); cur._rev++; };
  p.given = () => p.g().currentRound[R.votes];
  return p;
}
const ALL = ['p-a', 'p-b', 'p-m'];
for (const dir of Object.keys(ROSTER)) {
  const R = ROSTER[dir], clue = R.votes === 'clues';
  for (const late of [false, true]) t['N25 ' + dir + ': gekicktes Geraet schreibt nicht und zeigt den Kick (' + (late ? '409' : 'vor dem Laden') + ')'] = async () => {
    const p = await device(dir, ALL);
    if (late) p.srv.before = p.kick; else p.kick(p.g());
    await p.env.run(R.act);
    assert.deepStrictEqual(Object.keys(p.given()), []);
    assert.strictEqual(p.env.run('myPlayerId'), null);
    assert.ok(p.env.el('screen-kicked').classList.contains('active'));
    assert.strictEqual(p.env.localStorage.getItem(p.key), null);
    await p.env.advance(2500);
    assert.ok(p.env.el('screen-name').classList.contains('active'));   // keine Sackgasse: neuer Beitritt
  };
  t['N25 ' + dir + ': Kick kommt waehrend des Speicherns an (SSE)'] = async () => {
    const p = await device(dir, ALL);
    p.srv.before = cur => { p.kick(cur); p.env.run('onRemoteUpdate')(copy(cur)); };
    p.env.el('screen-game').classList.remove('active');
    await p.env.run(R.act);
    assert.deepStrictEqual(Object.keys(p.given()), []);
    assert.ok(p.env.el('screen-kicked').classList.contains('active'));
    assert.ok(!p.env.el('screen-game').classList.contains('active'));
  };
  t['N25 ' + dir + ': regulaere Abgabe, letzte Abgabe und Stand ohne players'] = async () => {
    const p = await device(dir, ALL);
    await p.env.run(R.act);
    assert.deepStrictEqual(Object.keys(p.given()), ['p-a']);
    const last = await device(dir, ALL, clue ? { clues: { 'p-b': 'x' } } : { votes: { 'p-b': 'p-a', 'p-m': 'p-b' } });
    await last.env.run(R.act);
    assert.strictEqual(last.g().currentRound.phase, clue ? 'review' : 'voteClosed');
    const bare = await device(dir, ALL);
    delete bare.g().players;
    await bare.env.run(R.act);
    assert.strictEqual(bare.srv.posts.length, 1);
  };
  if (!clue) t['N25 ' + dir + ': Gleichstand fuehrt weiter zur Stichwahl'] = async () => {
    const p = await device(dir, ['p-a', 'p-b'], { votes: { 'p-b': 'p-a' } });
    await p.env.run(R.act);
    assert.deepStrictEqual([p.g().currentRound.phase, [...p.g().currentRound.runoffIds].sort(), p.given()], ['voting', ['p-a', 'p-b'], {}]);
  };
}
module.exports = t;
