'use strict';
// AP-7.7: N26 (claim nach ungesehenem Reset, Kern und alle fuenf Team-Spiele) und
// N30 (Neuladen bei offener Frage). Echte Seitenskripte gegen den Server-Nachbau.
const assert = require('assert');
const { page, inline, copy } = require('./helpers/fake-page');
const { createEnv } = require('./helpers/fake-env');

const t = {};
const open = (p, id) => p.env.el(id).classList.contains('open');
const active = (p, id) => p.env.el(id).classList.contains('active');
const buttons = (p, id) => p.env.el(id).children;

// ---- N26 Kern ----------------------------------------------------------------
function seatEnv(state, cfg) {
  const p = page('x', 'x-', { AB12: Object.assign({ meta: { gameCode: 'AB12' }, phase: 'playing', teams: [{}, {}], takenTeams: [], _rev: 5 }, state) });
  const core = p.env.ctx.gsCreateStorage({ apiPrefix: 'x-', lsKey: c => 'x_' + c });
  const g = { isStarted: s => s.phase !== 'setup', loginUrl: 'view.html' };
  p.seat = p.env.ctx.gsCreateTeamSeat(Object.assign({ storage: core, savedKey: c => 'x_my_' + c, guard: g }, cfg || {}));
  p.seat.join('AB12');
  p.see = extra => p.seat.check(Object.assign(copy(p.g()), extra || {}));
  return p;
}
t['N26 claim: Neustart seit dem letzten gesehenen Stand → false, Platz bleibt frei'] = async () => {
  const p = seatEnv({ resetCount: 1 });
  p.see();
  Object.assign(p.g(), { resetCount: 2, _rev: 7 });
  assert.strictEqual(await p.seat.claim('AB12', 0), false);
  assert.deepStrictEqual([p.g().takenTeams, p.srv.posts.length, p.seat.team(), p.env.localStorage.getItem('x_my_AB12')], [[], 0, null, null]);
  assert.strictEqual(p.see(), 'kicked');           // der frische Stand meldet regulaer ab
};
t['N26 claim: Reset ins Setup (Spiel gesehen oder nicht) → false'] = async () => {
  const p = seatEnv();
  p.see();
  Object.assign(p.g(), { phase: 'setup', resetCount: 1, _rev: 7 });
  assert.strictEqual(await p.seat.claim('AB12', 0), false);
  const q = seatEnv({ phase: 'setup' });
  assert.strictEqual(await q.seat.claim('AB12', 0), false);
  assert.deepStrictEqual([p.g().takenTeams, q.g().takenTeams], [[], []]);
};
t['N26 claim: Reset zwischen Laden und Schreiben (409) → false'] = async () => {
  const p = seatEnv({ resetCount: 1 });
  p.see();
  p.srv.before = cur => Object.assign(cur, { resetCount: 2, _rev: 9 });
  assert.strictEqual(await p.seat.claim('AB12', 0), false);
  assert.deepStrictEqual(p.g().takenTeams, []);
};
const REGULAR = {
  'erster Beitritt': p => { p.see(); },
  'Warteraum, dann Start mit neuem resetCount': p => { p.see({ phase: 'setup', resetCount: 3 }); Object.assign(p.g(), { resetCount: 4, _rev: 6 }); p.see(); },
  'noch kein Stand per check': () => {},
  'nur Warteraum gesehen': p => { p.see({ phase: 'setup' }); p.g().resetCount = 1; },
  'ohne resetCount gesehen, 0 am Server': p => { p.see(); p.g().resetCount = 0; },
  'Lehrkraft hat neu geladen und gespeichert': p => { p.see(); p.g()._rev = 20; },
  'Spielende gesehen': p => { p.see({ phase: 'finished' }); },
  'neuer Beitritt nach Reset (Nochmal spielen)': p => { p.see(); p.g().resetCount = 1; p.seat.join('AB12'); p.see(); },
  'neuer Beitritt ohne check': p => { p.see(); p.g().resetCount = 1; p.seat.join('AB12'); },
};
for (const name of Object.keys(REGULAR)) t['N26 claim belegt weiterhin: ' + name] = async () => {
  const p = seatEnv();
  REGULAR[name](p);
  const res = await p.seat.claim('AB12', 1);
  assert.ok(res && res.takenTeams.includes(1));
  assert.strictEqual(p.see(), 'started');
};
t['N26 claim: erneuter Versuch nach „belegt“ und nach Verbindungsfehler'] = async () => {
  const p = seatEnv({ takenTeams: [0], resetCount: 2 });
  p.see();
  assert.strictEqual(await p.seat.claim('AB12', 0), false);
  p.srv.fail = true;
  assert.strictEqual(await p.seat.claim('AB12', 1), null);
  p.srv.fail = false;
  assert.ok(await p.seat.claim('AB12', 1));
};
t['N26 claim: ohne Guard und nicht exklusiv unveraendert'] = async () => {
  const p = seatEnv({ phase: 'setup', resetCount: 1 }, { guard: null });
  p.see(); p.g().resetCount = 2;
  assert.ok(await p.seat.claim('AB12', 0));
  const q = seatEnv({ phase: 'setup' }, { exclusive: false });
  assert.strictEqual(await q.seat.claim('AB12', 0), true);
};
t['N26 claim: veralteter Cache-Stand lehnt nicht ab (Server entscheidet)'] = async () => {
  const p = seatEnv({ resetCount: 2 });
  p.env.localStorage.setItem('x_AB12', JSON.stringify(Object.assign(copy(p.g()), { resetCount: 1, _rev: 3 })));
  p.see();
  p.srv.failGet = true;                            // Laden scheitert, Schreiben geht
  const res = await p.seat.claim('AB12', 0);
  assert.ok(res && res.takenTeams.includes(0));
};
t['N26 claim: offline (file://) belegt und erkennt einen Reset aus einem anderen Fenster'] = async () => {
  const env = createEnv({ protocol: 'file:' });
  env.load('js/game-session.js');
  const core = env.ctx.gsCreateStorage({ apiPrefix: 'x-', lsKey: c => 'x_' + c });
  const put = s => env.localStorage.setItem('x_AB12', JSON.stringify(Object.assign({ meta: {}, phase: 'playing', teams: [{}, {}], takenTeams: [] }, s)));
  const seat = env.ctx.gsCreateTeamSeat({ storage: core, guard: { isStarted: s => s.phase !== 'setup' } });
  put({}); seat.join('AB12'); seat.check(await core.load('AB12'));
  assert.ok(await seat.claim('AB12', 0));
  put({ resetCount: 1 });
  assert.strictEqual(await seat.claim('AB12', 1), false);
};

// ---- Spielseiten ---------------------------------------------------------------
const CATS = { categories: [{ id: 'c', name: 'C', questions: [
  { id: 'q1', question: 'Eins?', type: 'open', difficulty: 100, answer: 'x' },
  { id: 'm1', question: 'MC?', type: 'mc', options: ['a', 'b'], correctIndex: 0, difficulty: 100 }] }] };
const META = { gameCode: 'AB12', title: 'T', createdAt: '2026-01-01', settings: { timerEnabled: false } };
const two = extra => [0, 1].map(id => Object.assign({ id, name: 'T' + id, emoji: 'x', color: '#111', position: 1, score: 0, correctCount: 0, wrongCount: 0 }, extra ? extra(id) : {}));
const PUPIL = {
  QuizPfad: { dir: 'quizpfad', prefix: 'qp-', join: "connectToGame('AB12')", mine: 'myTeamId', sel: 'screen-team', stub: 'renderGame = () => {}', key: 'qp_myteam_AB12', pick: 'selectTeam(0)',
    state: () => ({ phase: 'playing', teams: two(), board: [{}, {}], fieldCount: 2, currentTeamIdx: 0, round: 1 }) },
  Leiterspiel: { dir: 'Leiterspiel-quiz', prefix: 'ls-', join: "document.getElementById('code-input').value = 'AB12'; joinGame()", mine: 'myTeamIdx', sel: 'screen-team', key: 'ls_myteam_AB12', pick: 'selectTeam(0)',
    stub: 'renderBoard = updateTeamStatus = updateActiveBanner = updateDiceBtn = () => {}',
    state: () => ({ phase: 'playing', teams: two(), turnOrder: [0, 1], currentTurnIdx: 0, board: [null, {}, {}, {}], liveQuestion: null }) },
  Labyrinth: { dir: 'Labyrint-Quiz', prefix: 'labyrinth-', files: ['Labyrint-Quiz/js/mc-options.js', 'Labyrint-Quiz/js/play.js'], join: "loadQuestions().then(() => { document.getElementById('join-code').value = 'AB12'; return joinGame(); })", mine: 'myTeamId', sel: 'team-select-screen', stub: 'showRolling = () => {}', key: 'lab_myteam_AB12', pick: 'selectTeam(0)',
    state: () => ({ phase: 'rolling', currentTeamIdx: 0, config: { teamCount: 2, timerSeconds: 30, kategorien: ['c'] }, seed: 1, teams: two(() => ({ symbolIcon: 's', x: 0, y: 0, symbolsFound: 0 })), symbols: [], doors: [],
      mazeData: { grid: [[{ walls: 0 }, { walls: 0 }]], startPositions: [] }, activeQuestion: null }) },
  Schiffeversenken: { dir: 'schiffeversenken', prefix: 'bs-', pre: ['schiffeversenken/js/shared.js'], join: "document.getElementById('join-code-input').value = 'AB12'; doJoin()", mine: 'myTeamId', sel: 'screen-team', stub: 'renderPlayerGrid = () => {}', key: 'bs_myteam_AB12', pick: 'selectTeam(0)',
    state: () => ({ phase: 'playing', teams: two(() => ({ ships: [], eliminated: false })), turnOrder: [0, 1], currentTurnIndex: 0, grid: {}, liveQuestion: null, winner: null, mcTimerSeconds: 30 }) },
  'Risiko-Quiz': { dir: 'risiko-quiz', prefix: '', pre: ['risiko-quiz/js/shared.js'], join: 'init()', mine: 'myTeamId', sel: 'screen-team-select', stub: 'renderBoard = renderTeams = () => {}', key: 'rq_myteam_AB12', pick: 'joinTeam(viewData.teams[0], viewData)', first: 111,
    state: () => ({ status: 'running', teams: two(id => ({ id: id ? 222 : 111, score: 500, history: [] })), activeTeamIds: [111, 222], currentTeamIndex: 0, boardSlots: [], session: { playedQuestions: {}, playedCells: {} } }) },
};
// saved: gespeicherte Teamwahl (F5) · start: { key: 'id|Sekunden' } = Frage vor x s zuerst gezeigt
async function pupil(name, extra, saved, start) {
  const G = PUPIL[name];
  const p = page(G.dir, G.prefix, { AB12: Object.assign({ meta: META, usedQuestionIds: [], takenTeams: [], resetCount: 1, _rev: 3 }, G.state(), extra || {}) }, { search: '?code=AB12', questions: CATS });
  if (saved !== undefined) p.env.localStorage.setItem(G.key, String(saved));
  Object.keys(start || {}).forEach(k => { const [id, sec] = start[k].split('|'); p.env.ctx.sessionStorage.setItem(k, (Date.now() - sec * 1000) + '|' + id); });
  (G.pre || []).forEach(f => p.env.load(f));
  if (G.files) G.files.forEach(f => p.env.load(f)); else inline(p.env, G.dir + '/view.html');
  p.env.run(G.stub);
  await p.env.run(G.join);
  await p.env.flush(20);
  p.mine = () => p.env.run(G.mine);
  p.onSel = () => active(p, G.sel);
  p.pick = async () => { await p.env.run(G.pick); await p.env.flush(20); };
  return p;
}
for (const name of Object.keys(PUPIL)) {
  const first = PUPIL[name].first || 0;
  t['N26 ' + name + ': Wahl nach ungesehenem Neustart belegt nichts und meldet das Geraet ab'] = async () => {
    const p = await pupil(name);
    assert.ok(p.onSel());
    Object.assign(p.g(), { resetCount: 2, _rev: 9 });
    await p.pick();
    assert.deepStrictEqual([p.g().takenTeams, p.mine()], [[], null]);
    await p.env.advance(3000);
    assert.ok(/^(view|play|index)\.html$/.test(p.env.location.href), p.env.location.href);
  };
  t['N26 ' + name + ': Wahl, belegtes Team und Verbindungsfehler wie bisher'] = async () => {
    const p = await pupil(name);
    p.g().takenTeams = [first]; p.g()._rev++;
    await p.pick();                                // belegt → Liste bleibt
    assert.ok(p.onSel() && p.mine() === null);
    p.srv.fail = true; p.g().takenTeams = []; p.g()._rev++;
    await p.pick();                                // Fehler → Liste bleibt
    assert.ok(p.onSel() && p.mine() === null);
    p.srv.fail = false;
    await p.pick();
    assert.deepStrictEqual([p.mine(), p.g().takenTeams], [first, [first]]);
  };
}

// ---- N30 Neuladen bei offener Frage -----------------------------------------
const QPL = extra => Object.assign({ id: 'q1', teamIdx: 0, advanceAmount: 1, difficulty: 100, resolved: false, correct: null, selectedMcIndex: null,
  question: { id: 'q1', frage: 'F?', typ: 'multiple_choice', antworten: ['a', 'b'], richtig: 0 } }, extra || {});
t['N30 QuizPfad: F5 bei offener eigener Frage zeigt sie sofort, beantwortbar'] = async () => {
  const p = await pupil('QuizPfad', { takenTeams: [0], liveQuestion: QPL() }, 0);
  assert.strictEqual(p.mine(), 0);
  assert.ok(open(p, 'question-overlay'));
  assert.deepStrictEqual(buttons(p, 'q-options').map(b => b.disabled), [false, false]);
  await buttons(p, 'q-options')[0].onclick();
  await p.env.flush();
  assert.deepStrictEqual([p.g().liveQuestion.resolved, p.g().liveQuestion.correct], [true, true]);
};
t['N30 QuizPfad: F5 nach der Antwort zeigt das Ergebnis, nicht erneut beantwortbar'] = async () => {
  const p = await pupil('QuizPfad', { takenTeams: [0], liveQuestion: QPL({ resolved: true, correct: false, selectedMcIndex: 1 }) }, 0);
  assert.ok(open(p, 'question-overlay'));
  assert.deepStrictEqual(buttons(p, 'q-options').map(b => b.disabled), [true, true]);
  assert.strictEqual(p.env.el('q-result').textContent, '✗ Falsch!');
};
t['N30 QuizPfad: Teamwahl und Rueckkehr nach Kick bei offener Frage zeigen sie sofort'] = async () => {
  const p = await pupil('QuizPfad', { liveQuestion: QPL() });
  await p.pick();
  assert.ok(open(p, 'question-overlay'));
  Object.assign(p.g(), { takenTeams: [], _rev: 9 });
  p.env.lastEventSource().emitMessage(copy(p.g()));   // Kick
  assert.ok(!open(p, 'question-overlay'));
  await p.env.advance(2500);
  await p.pick();
  assert.ok(open(p, 'question-overlay'));             // gleiche Frage, gleiches Geraet
};
t['N30 QuizPfad: ohne offene Frage bleibt das Fenster zu, fremde Frage nicht beantwortbar'] = async () => {
  const p = await pupil('QuizPfad', { takenTeams: [0], liveQuestion: null }, 0);
  assert.ok(!open(p, 'question-overlay') && active(p, 'screen-game'));
  const q = await pupil('QuizPfad', { takenTeams: [0], liveQuestion: QPL({ teamIdx: 1 }) }, 0);
  assert.deepStrictEqual([open(q, 'question-overlay'), ...buttons(q, 'q-options').map(b => b.disabled)], [true, true, true]);
};

const LSL = extra => Object.assign({ id: 'q1', teamIdx: 0, diceResult: 1, resolved: false, selectedMcIndex: null, autoCorrect: null,
  question: { id: 'q1', schwierigkeit: 'leicht', frage: 'F?', typ: 'multiple_choice', antworten: ['a', 'b'], richtig: 0 } }, extra || {});
t['N30 Leiterspiel: F5 zeigt die Frage sofort; schon gewertet → Ergebnis'] = async () => {
  const p = await pupil('Leiterspiel', { takenTeams: [0], liveQuestion: LSL() }, 0);
  assert.ok(open(p, 'q-overlay') && !p.env.run('qResolved'));
  const q = await pupil('Leiterspiel', { takenTeams: [0], liveQuestion: LSL({ resolved: true, autoCorrect: true }) }, 0);
  assert.ok(open(q, 'q-overlay') && q.env.run('qResolved'));
  assert.deepStrictEqual([q.env.el('q-result').textContent, q.env.run('qTimerInterval')], ['✓ Richtig!', null]);
};
t['N30 Leiterspiel: Restzeit startet nach F5 nicht neu'] = async () => {
  const p = await pupil('Leiterspiel', { takenTeams: [0], liveQuestion: LSL() }, 0, { ls_qstart_AB12: 'q1|12' });
  assert.deepStrictEqual([p.env.run('qTimerRemaining'), p.env.el('q-timer-text').textContent], [18, '18s']);
  const q = await pupil('Leiterspiel', { takenTeams: [0], liveQuestion: LSL() }, 0, { ls_qstart_AB12: 'q0|12' });
  assert.strictEqual(q.env.run('qTimerRemaining'), 30);    // andere Frage: volle Zeit
  const z = await pupil('Leiterspiel', { takenTeams: [0], liveQuestion: LSL() }, 0, { ls_qstart_AB12: 'q1|99' });
  await z.env.advance(3000);
  assert.strictEqual(z.env.run('qTimerRemaining'), 0);     // nie negativ, kein Neustart
};
const BSL = { id: 'lq-1', teamIdx: 0, coordinate: 'A1', question: { id: 'm1', type: 'mc', question: 'F?', options: ['a', 'b'], correctIndex: 0 }, selectedMcIndex: null, autoCorrect: null, shotGranted: null, resolved: false };
t['N30 Schiffeversenken: F5 zeigt die Frage sofort, Restzeit startet nicht neu'] = async () => {
  const p = await pupil('Schiffeversenken', { takenTeams: [0], liveQuestion: BSL }, 0, { bs_qstart_AB12: 'lq-1|12' });
  assert.ok(!p.env.el('q-overlay').classList.contains('hidden'));
  assert.strictEqual(p.env.el('q-timer-text').textContent, '18 s');
  const q = await pupil('Schiffeversenken', { takenTeams: [0], liveQuestion: BSL }, 0);
  assert.strictEqual(q.env.el('q-timer-text').textContent, '30 s');
};
t['N30 Schiffeversenken: abgelaufene Zeit wird nach F5 gewertet, ohne Schuss'] = async () => {
  const p = await pupil('Schiffeversenken', { takenTeams: [0], liveQuestion: BSL }, 0, { bs_qstart_AB12: 'lq-1|99' });
  await p.env.advance(2000);
  assert.deepStrictEqual([p.g().liveQuestion, p.g().currentTurnIndex, p.g().grid], [null, 1, {}]);
  assert.ok(p.env.el('q-overlay').classList.contains('hidden'));
};

const AQ = extra => Object.assign({ id: 'm1', question: 'MC?', options: ['a', 'b'], correctOptions: ['a'], teamIdx: 0, contextType: 'symbol', target: { x: 1, y: 0 }, questionResult: null, needsTeacherEval: false }, extra || {});
const LABQ = (aq, extra) => Object.assign({ takenTeams: [0], phase: 'question', symbols: [{ x: 1, y: 0, teamId: 0, found: false }, { x: 0, y: 0, teamId: 0, found: false }], activeQuestion: aq }, extra || {});
t['N30 Labyrinth: F5 bei offener eigener MC-Frage zeigt dieselbe Frage, Zug geht weiter'] = async () => {
  const p = await pupil('Labyrinth', LABQ(AQ()), 0);
  assert.ok(active(p, 'question-modal'));
  assert.strictEqual(p.env.el('q-text').innerHTML, 'MC?');
  assert.strictEqual(p.srv.posts.length, 0);               // keine neue Frage, kein Speichern
  buttons(p, 'q-options')[0].onclick();
  await p.env.flush();
  assert.strictEqual(p.g().activeQuestion.questionResult, true);
  p.env.el('q-result').classList.add('result-correct');    // Attrappe: className wirkt nicht auf classList
  p.env.run('continueAfterQuestion')();
  await p.env.flush();
  assert.deepStrictEqual([p.g().phase, p.g().currentTeamIdx, p.g().teams[0].score, p.g().teams[0].x, p.g().usedQuestionIds, p.g().activeQuestion], ['rolling', 1, 10, 1, ['m1'], null]);
};
t['N30 Labyrinth: F5 nach der Antwort zeigt das Ergebnis mit Weiter, ohne neu zu werten'] = async () => {
  const p = await pupil('Labyrinth', LABQ(AQ({ questionResult: false })), 0);
  assert.ok(active(p, 'question-modal'));
  assert.deepStrictEqual([p.env.el('q-result').textContent, p.env.el('q-continue').style.display, p.srv.posts.length, p.env.run('timerInterval')], ['✗ Leider falsch.', 'block', 0, null]);
};
t['N30 Labyrinth: F5 bei offener Frage wartet weiter auf die Lehrkraft'] = async () => {
  const p = await pupil('Labyrinth', LABQ(AQ({ id: 'q1', question: 'Eins?', options: undefined, needsTeacherEval: true })), 0);
  assert.ok(active(p, 'question-modal') && p.env.run('_waitingForTeacher'));
  p.g().activeQuestion.questionResult = true; p.g()._rev++;
  p.env.lastEventSource().emitMessage(copy(p.g()));
  assert.strictEqual(p.env.el('q-continue').style.display, 'block');
};
t['N30 Labyrinth: Restzeit startet nach F5 nicht neu'] = async () => {
  const p = await pupil('Labyrinth', LABQ(AQ()), 0, { lab_qstart_AB12: 'm1|12' });
  assert.strictEqual(p.env.el('q-timer-text').textContent, '18s');
  const z = await pupil('Labyrinth', LABQ(AQ()), 0, { lab_qstart_AB12: 'm1|99' });
  await z.env.advance(1500);
  assert.strictEqual(z.g().activeQuestion.questionResult, false);   // abgelaufen → wie ohne F5 falsch
};
t['N30 Labyrinth: fremde Frage und eigener Zug ohne Frage oeffnen kein Fenster'] = async () => {
  for (const st of [LABQ(AQ({ teamIdx: 1 }), { currentTeamIdx: 1 }), { takenTeams: [0] }]) {
    const p = await pupil('Labyrinth', st, 0);
    assert.ok(!active(p, 'question-modal'));
  }
};
t['N30 Labyrinth: nicht wiederherstellbare Frage → Zug beenden statt Stillstand'] = async () => {
  for (const aq of [null, AQ({ id: 'geloescht' })]) {
    const p = await pupil('Labyrinth', LABQ(aq), 0);
    assert.ok(!active(p, 'question-modal'));
    assert.ok(/skipTurn\(\)/.test(p.env.el('play-area').innerHTML));
    p.env.run('skipTurn')();
    await p.env.flush();
    assert.deepStrictEqual([p.g().phase, p.g().currentTeamIdx, p.g().activeQuestion], ['rolling', 1, null]);
  }
};
t['N30 Helfer gsElapsedSec: merkt sich den Beginn je Frage'] = async () => {
  const env = createEnv();
  env.load('js/game-session.js');
  const f = env.ctx.gsElapsedSec, put = v => env.ctx.sessionStorage.setItem('k', v);
  assert.deepStrictEqual([f('k', 'a'), f('k', 'a')], [0, 0]);
  put((Date.now() - 5000) + '|a');
  assert.strictEqual(f('k', 'a'), 5);
  assert.deepStrictEqual([f('k', 'b'), f('k', 'a')], [0, 0]);
  put((Date.now() + 60000) + '|a');                // Uhr zurueckgestellt
  assert.strictEqual(f('k', 'a'), 0);
  put('kaputt');
  assert.strictEqual(f('k', 'a'), 0);
};
module.exports = t;
