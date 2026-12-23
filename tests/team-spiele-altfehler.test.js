'use strict';
// AP-7.4: N8 (Schiffeversenken-Neustart), N10 (Leiterspiel: neues Spiel ohne Erbe) und
// N15 (Verlassen gibt das Team frei: Leiterspiel, QuizPfad). Echte Seitenskripte gegen
// einen Server-Nachbau wie api.php (_rev, CAS, takenTeams-Merge).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createEnv, REPO } = require('./helpers/fake-env');

const copy = x => JSON.parse(JSON.stringify(x));
function inline(env, file) {
  const html = fs.readFileSync(path.join(REPO, file), 'utf8');
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(m[1], env.ctx, { filename: file });
}
function page(dir, prefix, games) {
  const env = createEnv({ pathname: '/spiele-test/' + dir + '/index.html' });
  env.ctx.renderRichContent = x => String(x);
  env.ctx.addEventListener = env.ctx.removeEventListener = () => {};
  env.load('js/game-session.js');
  env.load('js/mc-utils.js');
  const srv = { games: copy(games || {}), before: null, fail: false, posts: [] };
  const code = u => /code=([A-Z0-9]+)/.exec(u)[1];
  env.fetch.on('*', 'api.php', { status: 404, body: {} });
  env.fetch.on('GET', '?f=' + prefix + 'games', { body: {} });
  env.fetch.on('GET', '?f=' + prefix + 'game&', c => ({ body: copy(srv.games[code(c.url)] || {}) }));
  env.fetch.on('POST', '?f=' + prefix + 'game&', c => {
    if (srv.fail) return { status: 500 };
    const p = JSON.parse(c.body), k = code(c.url);
    if (srv.before) { const f = srv.before; srv.before = null; f(srv.games[k], p); }
    const cur = srv.games[k] || { _rev: 0 };
    srv.posts.push(copy(p));
    if ('_baseRev' in p && p._baseRev !== cur._rev) return { status: 409, body: copy(cur) };
    delete p._baseRev;
    if (!('takenTeams' in p) && 'takenTeams' in cur) p.takenTeams = cur.takenTeams;
    p._rev = cur._rev + 1;
    srv.games[k] = p;
    return { body: { ok: true, rev: p._rev } };
  });
  return { env, srv, g: c => srv.games[c || 'AB12'] };
}
const t = {};

// ---- N8 ------------------------------------------------------------------
function ships(prev) {
  const p = page('schiffeversenken', 'bs-', { AB12: prev });
  p.env.load('schiffeversenken/js/shared.js');
  inline(p.env, 'schiffeversenken/index.html');
  p.env.run(`BsStorage.setCode('AB12'); allQuestions = [{ id: 'q', kategorieId: 'k' }]; selectedCategoryIds = new Set(['k']);
    renderGame = () => {}; startSSE = () => {}; enterGameScreen = () => {};`);
  return p;
}
const BS = extra => Object.assign({ meta: { gameCode: 'AB12', title: 'T' }, phase: 'playing', teams: [], takenTeams: [0, 1], resetCount: 2, _rev: 7 }, extra || {});
t['N8 Schiffeversenken: Neustart leert die Belegung und erhoeht resetCount in EINEM Speichern'] = async () => {
  const p = ships(BS());
  await p.env.run('startGame')();
  assert.deepStrictEqual([p.g().phase, p.g().takenTeams, p.g().resetCount], ['playing', [], 3]);
  assert.strictEqual(p.srv.posts.length, 1);
};
t['N8 Schiffeversenken: Beitritt waehrend des Neustarts hinterlaesst kein belegtes Team'] = async () => {
  const p = ships(BS());
  // Ein Geraet tritt bei jedem Schreibzugriff der Lehrkraft unmittelbar davor bei
  p.srv.before = function join(cur, body) {
    if (!('_baseRev' in body)) { cur.takenTeams = [1]; cur._rev++; } else p.srv.before = join;
  };
  await p.env.run('startGame')();
  assert.deepStrictEqual(p.g().takenTeams, []);
};
t['N8 Schiffeversenken: erster Start zaehlt nicht als Reset'] = async () => {
  const p = ships(BS({ phase: 'setup', resetCount: undefined, takenTeams: [] }));
  await p.env.run('startGame')();
  assert.deepStrictEqual([p.g().resetCount, p.g().takenTeams], [0, []]);
};

// ---- N10 -----------------------------------------------------------------
const LS = extra => Object.assign({
  meta: { gameCode: 'AB12', title: 'Alt', createdAt: '2026-01-01T00:00:00.000Z' }, phase: 'playing',
  teams: [{ name: 'A', emoji: 'x', position: 5, score: 1 }, { name: 'B', emoji: 'y', position: 3, score: 0 }], turnOrder: [0, 1], currentTurnIdx: 1,
  board: [null, { number: 1 }, { number: 2 }], usedQuestionIds: ['q1'], takenTeams: [0], resetCount: 4, liveQuestion: null,
  activeCategoryIds: ['k'], customBoardId: null, singlePlayerMode: false, lastAnswerCorrect: true, _rev: 9 }, extra || {});
async function ladders(state) {
  const p = page('Leiterspiel-quiz', 'ls-', { AB12: state || LS() });
  p.env.load('Leiterspiel-quiz/js/board-themes.js');
  p.env.load('Leiterspiel-quiz/js/leiterspiel.js');
  p.env.run(`renderBoard = renderTeamList = updateActiveBanner = updateDiceButton = drawLaddersAndSnakes = () => {}; showScreen = () => {};`);
  p.gs = () => p.env.run('gameState');
  p.sub = () => p.env.run('lsSub');
  await p.env.run('_gsEnter')('AB12');
  return p;
}
t['N10 Leiterspiel: Beenden speichert den Reset des alten Spiels vollstaendig'] = async () => {
  const p = await ladders();
  assert.ok(p.sub());
  p.env.run('confirmQuit')();
  await p.env.flush();
  const g = p.g();
  assert.deepStrictEqual([g.phase, g.resetCount, g.takenTeams, g.teams, g.usedQuestionIds], ['setup', 5, [], [], []]);
  assert.deepStrictEqual([g.meta.title, g.meta.createdAt, g.board.length], ['Alt', '2026-01-01T00:00:00.000Z', 3]);
  assert.strictEqual(p.sub(), null);
};
t['N10 Leiterspiel: neues Spiel nach Beenden erbt weder createdAt noch resetCount'] = async () => {
  const p = await ladders();
  p.env.run('confirmQuit')();
  await p.env.flush();
  const code = await p.env.run('createNewGame')();
  const gs = p.gs(), stored = p.g(code);
  assert.strictEqual(gs.meta.createdAt, stored.meta.createdAt);
  assert.notStrictEqual(gs.meta.createdAt, '2026-01-01T00:00:00.000Z');
  assert.strictEqual(gs.meta.gameCode, code);
  for (const f of ['resetCount', '_rev', 'activeCategoryIds', 'lastAnswerCorrect', 'takenTeams']) assert.ok(!(f in gs), f);
  assert.ok(p.env.run('gameState.usedQuestionIds instanceof Set && gameState.usedQuestionIds.size === 0'));
  assert.strictEqual(gs.board.length, 0);
};
t['N10 Leiterspiel: Zurueck nach Spielende und Anlegen ohne Beenden sind ebenfalls sauber'] = async () => {
  const p = await ladders();
  p.env.run('resetToSetup')();
  assert.ok(!('resetCount' in p.gs()));
  assert.strictEqual(p.gs().meta.createdAt, '');
  await p.env.run('_gsEnter')('AB12');       // Stand eines anderen Spiels im Speicher
  await p.env.run('createNewGame')();
  assert.ok(!('resetCount' in p.gs()));
};
t['N10 Leiterspiel: dasselbe Spiel erneut geoeffnet zaehlt resetCount weiter'] = async () => {
  const p = await ladders();
  p.env.run('confirmQuit')();
  await p.env.flush();
  await p.env.run('_gsEnter')('AB12');
  assert.strictEqual(p.gs().resetCount, 5);
  assert.strictEqual(p.gs().meta.createdAt, '2026-01-01T00:00:00.000Z');
};

// ---- N15 -----------------------------------------------------------------
const PUPIL = {
  ls: { dir: 'Leiterspiel-quiz', render: 'renderAll', mine: 'myTeamIdx', join: "document.getElementById('code-input').value = 'AB12'; joinGame()", leave: 'leaveGame', select: 'selectTeam', state: () => LS({ takenTeams: [0, 1] }) },
  qp: { dir: 'quizpfad', render: 'renderGame', mine: 'myTeamId', join: "connectToGame('AB12')", leave: 'backToJoin', select: 'selectTeam',
    state: () => ({ meta: { gameCode: 'AB12', title: 'T' }, phase: 'playing', teams: [{ name: 'A', position: 0 }, { name: 'B', position: 0 }], board: [{}, {}], usedQuestionIds: [], takenTeams: [0, 1], _rev: 3 }) },
};
for (const k of Object.keys(PUPIL)) {
  const G = PUPIL[k], KEY = k + '_myteam_AB12';
  const pupil = async saved => {
    const p = page(G.dir, k + '-', { AB12: G.state() });
    if (saved !== undefined) p.env.localStorage.setItem(KEY, String(saved));
    inline(p.env, G.dir + '/view.html');
    p.env.run(G.render + ' = () => {}');
    await p.env.run(G.join);
    p.mine = () => p.env.run(G.mine);
    p.leave = async () => { p.env.run(G.leave)(); await p.env.flush(40); };
    p.gone = () => p.env.localStorage.getItem(KEY) === null && p.env.localStorage.getItem(KEY + '_rc') === null;
    return p;
  };
  for (const id of [0, 1]) t['N15 ' + G.dir + ': Verlassen gibt das eigene Team frei (Id ' + id + ')'] = async () => {
    const p = await pupil(id);
    assert.strictEqual(p.mine(), id);
    await p.leave();
    assert.deepStrictEqual(p.g().takenTeams, [1 - id]);
    assert.strictEqual(p.mine(), null);
    assert.ok(p.gone());
  };
  t['N15 ' + G.dir + ': nach einem Kick gibt Zurueck/Verlassen kein fremdes Team frei'] = async () => {
    const p = await pupil(0);
    await p.env.flush();
    const kicked = copy(p.g()); kicked.takenTeams = [1]; kicked._rev++;
    p.srv.games.AB12 = kicked;
    p.env.lastEventSource().emitMessage(kicked);
    assert.strictEqual(p.mine(), null);
    p.srv.games.AB12 = Object.assign(copy(kicked), { takenTeams: [1, 0], _rev: kicked._rev + 1 });   // anderes Geraet nimmt Team 0
    await p.leave();
    assert.deepStrictEqual(p.g().takenTeams, [1, 0]);
    assert.strictEqual(p.srv.posts.length, 0);
  };
  t['N15 ' + G.dir + ': ohne Team schreibt Verlassen nichts'] = async () => {
    const p = await pupil();
    await p.leave();
    assert.strictEqual(p.srv.posts.length, 0);
  };
  t['N15 ' + G.dir + ': fehlgeschlagene Freigabe haelt das Verlassen nicht auf'] = async () => {
    const p = await pupil(0);
    p.srv.fail = true;
    p.env.run(G.leave)();
    assert.strictEqual(p.mine(), null);   // sofort, ohne auf den Server zu warten
    assert.ok(p.gone() && p.env.el('screen-join').classList.contains('active'));
    await p.env.flush(40);
    assert.deepStrictEqual(p.g().takenTeams, [0, 1]);
  };
}
module.exports = t;
