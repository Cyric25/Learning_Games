'use strict';
// Labyrinth (Schülergerät): nach richtiger Tür-/Symbolfrage mit den übrigen Zügen
// weitergehen; falsche Antwort oder keine Restzüge → nächstes Team.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'Labyrint-Quiz', 'js', 'play.js'), 'utf8');
const cut = (a, b) => src.slice(src.indexOf('function ' + a), src.indexOf(b));
const code = cut('chooseDirection', 'function skipTurn') + cut('continueAfterQuestion', '// ── Spielende');

function run({ type, correct, steps, symbols = [] }) {
  const el = {};
  const ctx = {
    myTeamId: 0, questionContext: null, renderer: null, localGrid: [], questions: 0, finished: false,
    remoteState: { phase: 'direction', currentTeamIdx: 0, stepsRemaining: steps, diceValue: 6, config: { symbolsPerTeam: 3 },
      teams: [{ x: 1, y: 1, score: 0, symbolsFound: 0 }, { x: 9, y: 9, score: 0, symbolsFound: 0 }],
      symbols, doors: [], usedQuestionIds: [] },
    document: { getElementById: id => el[id] || (el[id] = { classList: { remove() {}, contains: () => correct } }) },
    computeValidDirections: () => ({ e: true }),
    advanceInDirection: () => ({ stop: type, teamX: 1, teamY: 1, doorX: 2, doorY: 1, symX: 2, symY: 1, door: { id: 'd' } }),
    postState: s => { ctx.remoteState = s; },
    showQuestionModal: () => { ctx.questions++; ctx.questionContext.question = { id: 'q' + ctx.questions }; },
    showFinished: () => { ctx.finished = true; },
    clearTimer() {}, renderCanvas() {}, applyStateToGrid() {}, applyState() {}, showWaiting() {}, showDirectionLocal() {},
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  ctx.chooseDirection('e');
  ctx.continueAfterQuestion();
  return ctx;
}
const sym = teamId => ({ id: 's' + teamId, teamId, x: 2, y: 1, found: false });
const brief = c => [c.remoteState.phase, c.remoteState.currentTeamIdx, c.remoteState.stepsRemaining, c.remoteState.teams[0].x];

module.exports = {
  'Tür richtig: weitergehen mit einem Zug weniger': async () => {
    assert.deepStrictEqual(brief(run({ type: 'door', correct: true, steps: 5 })), ['direction', 0, 4, 2]);
  },
  'Symbol richtig: eingesammelt und weitergehen': async () => {
    const c = run({ type: 'symbol', correct: true, steps: 5, symbols: [sym(0)] });
    assert.deepStrictEqual(brief(c), ['direction', 0, 4, 2]);
    assert.strictEqual(c.remoteState.symbols[0].found, true);
    assert.strictEqual(c.remoteState.teams[0].score, 10);
  },
  'falsche Antwort: nächstes Team': async () => {
    for (const type of ['door', 'symbol']) {
      assert.deepStrictEqual(brief(run({ type, correct: false, steps: 5, symbols: [sym(0)] })), ['rolling', 1, 0, 1]);
    }
  },
  'letzter Zug verbraucht: nächstes Team': async () => {
    for (const type of ['door', 'symbol']) {
      assert.deepStrictEqual(brief(run({ type, correct: true, steps: 1 })), ['rolling', 1, 0, 2]);
    }
  },
  'eigenes Symbol hinter der Tür: sofort die Symbolfrage, auch ohne Restzüge': async () => {
    const c = run({ type: 'door', correct: true, steps: 1, symbols: [sym(0)] });
    assert.strictEqual(c.questionContext.type, 'symbol');
    assert.strictEqual(c.questions, 2);
    c.continueAfterQuestion();
    assert.deepStrictEqual(brief(c), ['rolling', 1, 0, 2]);
    assert.strictEqual(c.remoteState.symbols[0].found, true);
  },
  'fremdes Symbol hinter der Tür: keine Frage': async () => {
    const c = run({ type: 'door', correct: true, steps: 5, symbols: [sym(1)] });
    assert.strictEqual(c.questions, 1);
    assert.strictEqual(c.remoteState.phase, 'direction');
  },
  'letztes Symbol beendet das Spiel': async () => {
    const c = run({ type: 'symbol', correct: true, steps: 5, symbols: [sym(0)] });
    c.remoteState.teams[0].symbolsFound = 2; c.remoteState.symbols[0].found = false; c.remoteState.phase = 'direction';
    c.chooseDirection('e'); c.continueAfterQuestion();
    assert.strictEqual(c.finished, true);
    assert.strictEqual(c.remoteState.phase, 'finished');
  },
};
