'use strict';
// AP-7.5 (N4, N23): Zahlenfelder aus dem Spielstand werden in den sanitize-Hooks
// geklemmt (nicht an jeder Anzeigestelle); leere Objekte, die PHP als [] zurueckgibt,
// werden wieder zu Objekten. Die Hooks werden aus den echten Spieldateien geladen
// (Funktionstext per Namen, auch aus Inline-Skripten der HTML-Seiten), nicht kopiert.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createEnv, REPO } = require('./helpers/fake-env');

const copy = x => JSON.parse(JSON.stringify(x));
const BAD = '<b>x</b>';

// ---- Hook-Lader ------------------------------------------------------------
function extractFn(src, name, file) {
  const m = new RegExp('function\\s+' + name + '\\s*\\(').exec(src);
  if (!m) throw new Error(name + ' nicht gefunden in ' + file);
  let i = src.indexOf('{', m.index), depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(m.index, j + 1);
  }
  throw new Error('Klammern unausgewogen: ' + name);
}
// names: Hook + Hilfsfunktionen; der Hook ist die LETZTE Angabe
function fileHook(file, names) {
  const env = createEnv({ protocol: 'http:' });
  env.load('js/game-session.js');
  const src = fs.readFileSync(path.join(REPO, file), 'utf8');
  names.forEach(n => vm.runInContext(extractFn(src, n, file), env.ctx, { filename: file }));
  const fn = env.run(names[names.length - 1]);
  return gs => copy(fn(copy(gs)));
}
function rosterHook(game) {
  const env = createEnv({ protocol: 'http:' });
  env.load('js/game-session.js');
  env.load(game + '/js/shared.js');
  const name = { 'just-one': 'JoStorage', insider: 'InStorage', hochstapler: 'HsStorage' }[game];
  return gs => copy(env.run(name)._sanitizeState(copy(gs)));
}
const QP = ['_qpSafeColor', '_qpSanitizeTeams'];
const HOOKS = {
  leiterspiel: [
    ['leiterspiel.js', () => fileHook('Leiterspiel-quiz/js/leiterspiel.js', ['_lsSanitizeTeams'])],
    ['view.html', () => fileHook('Leiterspiel-quiz/view.html', ['_lsSanitizeTeams'])],
  ],
  quizpfad: [
    ['quizpfad.js', () => fileHook('quizpfad/js/quizpfad.js', QP)],
    ['board.html', () => fileHook('quizpfad/board.html', QP)],
    ['view.html', () => fileHook('quizpfad/view.html', QP)],
  ],
  labyrinth: [
    ['labyrinth.js', () => fileHook('Labyrint-Quiz/js/labyrinth.js', ['_labSan'])],
    ['play.js', () => fileHook('Labyrint-Quiz/js/play.js', ['_labSan'])],
    ['board.html', () => fileHook('Labyrint-Quiz/board.html', ['_labSan'])],
  ],
  schiffeversenken: [
    ['shared.js', () => fileHook('schiffeversenken/js/shared.js', ['_bsSafeColor', '_bsSafeEmoji', '_bsSanitizeTeams'])],
  ],
  'just-one': [['shared.js', () => rosterHook('just-one')]],
  insider: [['shared.js', () => rosterHook('insider')]],
  hochstapler: [['shared.js', () => rosterHook('hochstapler')]],
};

// PHP-Rundweg (json_decode($x, true) + json_encode): leeres {} wird [], ein Objekt mit
// den Schluesseln 0..n-1 wird eine Liste.
function php(x) {
  if (Array.isArray(x)) return x.map(php);
  if (x && typeof x === 'object') {
    const keys = Object.keys(x);
    if (!keys.length) return [];
    const out = {};
    keys.forEach(k => { out[k] = php(x[k]); });
    if (keys.every((k, i) => k === String(i))) return keys.map(k => out[k]);
    return out;
  }
  return x;
}
const isNum = v => typeof v === 'number' && isFinite(v);
const A = 'p-mb1x2y3z-a1b2c3d4', B = 'p-mb1x2y40-zz', C = 'p-mb1x2y41-';

// ---- Realistische Staende --------------------------------------------------
const META = { gameCode: 'AB12', title: 'Test', createdAt: '2026-12-17T08:00:00.000Z' };
const PQ = { id: 'q-1', question: 'Frage $x^2$', type: 'mc', options: ['a', 'b'], correctIndex: 1, hint: 'h' };
const FIX = {
  leiterspiel: [
    { meta: META, board: [], teams: [], turnOrder: [], currentTurnIdx: 0, phase: 'setup', usedQuestionIds: [], pendingDice: null, singlePlayerMode: false, liveQuestion: null, takenTeams: [], resetCount: 0, _rev: 1 },
    { meta: META, board: [null, { number: 1, type: 'start' }, { number: 2, type: 'normal', difficulty: 'leicht' }], teams: [
      { name: 'A', animal: 'fox', emoji: '🦊', position: 5, score: 20, correctCount: 2, wrongCount: 1, diceRollForOrder: 3 },
      { name: 'B', animal: 'owl', emoji: '🦉', position: 1, score: 0, correctCount: 0, wrongCount: 0, diceRollForOrder: null }],
      turnOrder: [1, 0], currentTurnIdx: 1, phase: 'playing', usedQuestionIds: ['q-1'], pendingDice: 4, singlePlayerMode: false,
      liveQuestion: { id: 'q-1', teamIdx: 0, diceResult: 4, question: PQ, resolved: false, selectedMcIndex: null, autoCorrect: null },
      takenTeams: [0], resetCount: 2, activeCategoryIds: ['k'], customBoardId: null, lastAnswerCorrect: true, _rev: 9 },
    { meta: META, board: [null], teams: [{ name: 'A', animal: 'fox', emoji: '🦊', position: 100, score: 90, correctCount: 9, wrongCount: 3, diceRollForOrder: 6 }],
      turnOrder: [0], currentTurnIdx: 0, phase: 'finished', usedQuestionIds: [], pendingDice: null, singlePlayerMode: true, liveQuestion: null, winner: 0, takenTeams: [], resetCount: 0, _rev: 30 },
  ],
  quizpfad: [
    { meta: META, phase: 'setup', teams: [], board: [], fieldCount: 30, currentTeamIdx: 0, round: 1, usedQuestionIds: [], activeCategoryIds: [], takenTeams: [], liveQuestion: null, _rev: 1 },
    { meta: META, phase: 'playing', teams: [
      { name: 'A', color: '#e63946', position: 7, correctCount: 3, wrongCount: 1, hasJoker: true, jokerUsed: false },
      { name: 'B', color: '#457b9d', position: 0, correctCount: 0, wrongCount: 0, hasJoker: false, jokerUsed: false }],
      board: [{ type: 'start' }, { type: 'category', color: '#abc' }], fieldCount: 30, currentTeamIdx: 1, round: 4, usedQuestionIds: ['q-1'], activeCategoryIds: ['k'], takenTeams: [1], resetCount: 1,
      liveQuestion: { id: 'q-1_1', teamIdx: 1, difficulty: 300, question: PQ, advanceAmount: 2, resolved: false, correct: null, selectedMcIndex: null }, _rev: 6 },
    { meta: META, phase: 'playing', teams: [{ name: 'A', color: '#e63946', position: 3, correctCount: 1, wrongCount: 0 }], board: [{ type: 'start' }], fieldCount: 30, currentTeamIdx: 0, round: 2,
      usedQuestionIds: [], takenTeams: [], liveQuestion: { id: 'q_2', teamIdx: 0, difficulty: 'Duell', question: PQ, advanceAmount: 0, resolved: true, correct: false, selectedMcIndex: 0 }, _rev: 7 },
    { meta: META, phase: 'finished', teams: [{ name: 'A', color: '#e63946', position: 29, correctCount: 10, wrongCount: 4 }], board: [{ type: 'start' }], fieldCount: 30, currentTeamIdx: 0, round: 12, usedQuestionIds: [], takenTeams: [], liveQuestion: null, _rev: 40 },
  ],
  labyrinth: [
    { meta: META, phase: 'setup', teams: [], seed: 0, config: {}, symbols: [], doors: [], usedQuestionIds: [], activeQuestion: null, takenTeams: [], _rev: 1 },
    { meta: META, seed: 12345, phase: 'direction', currentTeamIdx: 1, diceValue: 7, diceValues: [3, 4], stepsRemaining: 5,
      config: { teamCount: 2, symbolsPerTeam: 7, timerSeconds: 20, kategorien: ['k'], mazeSize: 12, allSymbols: false, doorPreset: 'viele', mazeSource: 'random' },
      teams: [{ id: 0, name: 'Ritter', emoji: '🛡️', symbolIcon: '⚔️', color: '#1a3a8f', x: 3, y: 4, score: 30, symbolsFound: 3 },
              { id: 1, name: 'Drachen', emoji: '🐉', symbolIcon: '🔥', color: '#8f1a1a', x: 0, y: 0, score: 0, symbolsFound: 0 }],
      symbols: [{ teamId: 0, x: 1, y: 1, found: true }, { teamId: 1, x: 2, y: 2, found: false }], mazeData: null,
      doors: [{ cellX: 1, cellY: 1, angle: 0, openedBy: null }], usedQuestionIds: ['q-1'], takenTeams: [0], resetCount: 1,
      activeQuestion: { id: 'q-1', question: 'F?', options: ['a', 'b'], correctOptions: [0], answer: 'a', teamIdx: 1, contextType: 'symbol', target: { x: 2, y: 2 }, questionResult: null, needsTeacherEval: false }, _rev: 12 },
    { meta: META, seed: 5, phase: 'finished', currentTeamIdx: 0, diceValue: 0, stepsRemaining: 0, config: { teamCount: 1, symbolsPerTeam: 7, timerSeconds: 0 },
      teams: [{ id: 0, name: 'Ritter', emoji: '🛡️', symbolIcon: '⚔️', color: '#1a3a8f', x: 9, y: 9, score: 120, symbolsFound: 7 }], symbols: [], doors: [], usedQuestionIds: [], activeQuestion: null, takenTeams: [], _rev: 50 },
  ],
  schiffeversenken: [
    { meta: META, phase: 'setup', teams: [], takenTeams: [], grid: {}, turnOrder: [], currentTurnIndex: 0, liveQuestion: null, winner: null, usedQuestionIds: [], _rev: 1 },
    { meta: META, phase: 'playing', teams: [
      { id: 0, name: 'A', color: '#e63946', emoji: '🦊', eliminated: false, ships: [{ id: 's0-6', size: 6, coords: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'], sunk: false }] },
      { id: 1, name: 'B', color: '#457b9d', emoji: '🦉', eliminated: false, ships: [{ id: 's1-2', size: 2, coords: ['J9', 'J10'], sunk: true }] }],
      takenTeams: [0], grid: { A1: { shipTeamIdx: 0, shotByTeamIdx: null }, J9: { shipTeamIdx: 1, shotByTeamIdx: 0 } }, turnOrder: [0, 1], currentTurnIndex: 1,
      liveQuestion: { id: 'q-1_1', teamIdx: 1, coordinate: 'A1', question: PQ, resolved: false, selectedMcIndex: null, autoCorrect: null },
      winner: null, activeCategoryIds: ['k'], questionMode: 'mixed', mcTimerSeconds: 20, usedQuestionIds: ['q-1'], questionPlayCounts: { 'q-1': 1 },
      questionCycleState: { topIdx: 1, subByTop: { 'cat-1': 2 } }, resetCount: 0, _rev: 8 },
    { meta: META, phase: 'playing', teams: [{ id: 0, name: 'A', color: '#e63946', emoji: '🦊', eliminated: false, ships: [{ id: 's0-4', size: 4, coords: ['B1', 'B2', 'B3', 'B4'], sunk: false }] }],
      takenTeams: [], grid: { B1: { shipTeamIdx: 0, shotByTeamIdx: null } }, turnOrder: [0], currentTurnIndex: 0, liveQuestion: { id: 'q', teamIdx: 0, coordinate: 'J10', question: PQ },
      winner: null, usedQuestionIds: [], questionPlayCounts: {}, questionCycleState: { topIdx: 0, subByTop: {} }, _rev: 2 },
    { meta: META, phase: 'finished', teams: [{ id: 0, name: 'A', color: '#e63946', emoji: '🦊', eliminated: false, ships: [] }], takenTeams: [], grid: { B1: { shipTeamIdx: 0, shotByTeamIdx: 0 } },
      turnOrder: [0], currentTurnIndex: 0, liveQuestion: null, winner: 0, usedQuestionIds: [], questionPlayCounts: { 'q-1': 2 }, questionCycleState: { topIdx: 0, subByTop: { 'cat-1': 1 } }, _rev: 30 },
  ],
};
const P = (id, n) => ({ id, name: n, joinedAt: '2026-12-17T08:00:00.000Z' });
const roster = (extra, round) => Object.assign({ meta: META, phase: 'playing', players: [P(A, 'Anna'), P(B, 'Ben'), P(C, 'Cem')], turnOrder: [A, B, C], currentTurnIdx: 1,
  activeCategoryIds: ['k'], takenTeams: undefined, resetCount: 0, _rev: 4, currentRound: round }, extra);
function stripUndef(o) { return JSON.parse(JSON.stringify(o)); }
FIX['just-one'] = [
  stripUndef(roster({ phase: 'setup', settings: { targetRounds: 13 }, roundsPlayed: 0, correctCount: 0, currentRound: null, players: [], turnOrder: [] })),
  stripUndef(roster({ settings: { targetRounds: 13 }, roundsPlayed: 2, correctCount: 1, roundHistory: [] },
    { guesserId: A, secretWord: 'Apfel', phase: 'collecting', clues: {}, struckIds: [], result: null })),
  stripUndef(roster({ settings: { targetRounds: 13 }, roundsPlayed: 3, correctCount: 2 },
    { guesserId: A, phase: 'review', clues: { [B]: 'rot', [C]: 'rund' }, struckIds: [C], result: null })),
  stripUndef(roster({ phase: 'finished', settings: { targetRounds: 13 }, roundsPlayed: 13, correctCount: 9 }, null)),
];
FIX.insider = [
  stripUndef(roster({ phase: 'setup', settings: { timerSec: 300 }, roundsPlayed: 0, results: { team: 0, insider: 0, allLose: 0 }, roundHistory: [], currentRound: null })),
  stripUndef(roster({ settings: { timerSec: 300 }, roundsPlayed: 1, results: { team: 1, insider: 0, allLose: 0 }, roundHistory: [{ num: 1, word: 'W', masterName: 'Anna', insiderName: 'Ben', result: 'team' }] },
    { num: 2, masterId: A, insiderId: B, secretWord: 'W', phase: 'questioning', timerSec: 300, timerStartedAt: '2026-12-17T08:01:00.000Z', votes: {}, runoffIds: null, votedId: null, result: null })),
  stripUndef(roster({ settings: { timerSec: 180 }, roundsPlayed: 1, results: { team: 0, insider: 1, allLose: 0 } },
    { num: 2, masterId: A, phase: 'voting', timerSec: 180, timerStartedAt: null, votes: { [A]: B, [C]: B }, runoffIds: null, votedId: null, result: null })),
  stripUndef(roster({ phase: 'finished', settings: { timerSec: 300 }, roundsPlayed: 5, results: { team: 3, insider: 1, allLose: 1 } }, null)),
];
FIX.hochstapler = [
  stripUndef(roster({ phase: 'setup', settings: { hintRounds: 2, twoImpostors: false }, roundsPlayed: 0, results: { honest: 0, impostor: 0 }, roundHistory: [], currentRound: null })),
  stripUndef(roster({ settings: { hintRounds: 2, twoImpostors: false }, roundsPlayed: 1, results: { honest: 1, impostor: 0 }, roundHistory: [{ num: 1, word: 'W', impostorNames: ['Ben'], result: 'honest' }] },
    { num: 2, impostorIds: [B], secretWord: 'W', speakOrder: [C, A, B], phase: 'hinting', hintRound: 1, votes: {}, runoffIds: null, votedId: null, result: null })),
  stripUndef(roster({ settings: { hintRounds: 3, twoImpostors: true }, roundsPlayed: 2, results: { honest: 1, impostor: 1 } },
    { num: 3, impostorIds: [B], secretWord: 'W', speakOrder: [A, B, C], phase: 'voting', hintRound: 3, votes: { [A]: B }, runoffIds: [A, B], votedId: B, result: null })),
  stripUndef(roster({ phase: 'finished', settings: { hintRounds: 2, twoImpostors: false }, roundsPlayed: 4, results: { honest: 2, impostor: 2 } }, null)),
];

// ---- Regulaere Staende bleiben gleich; PHP-Rundweg (N23) ---------------------------
const tests = {};
for (const game of Object.keys(HOOKS)) {
  HOOKS[game].forEach(([label, make]) => {
    const name = game + ' ' + label + ': ';
    tests[name + 'regulaere Staende (Setup, laufend, beendet) bleiben nach sanitize gleich'] = async () => {
      const san = make();
      FIX[game].forEach((s, i) => assert.deepStrictEqual(san(copy(s)), s, 'Stand ' + i));
    };
    tests[name + 'nach dem PHP-Rundweg sind die Staende wieder gleich (N23)'] = async () => {
      const san = make();
      FIX[game].forEach((s, i) => {
        const back = san(php(copy(s)));
        assert.deepStrictEqual(back, s, 'Stand ' + i);
        // Jedes im Original leere Objekt ist wieder ein Objekt, spaeter gesetzte Eintraege ueberleben das Speichern
        (function walk(o, b, p) {
          if (!o || typeof o !== 'object') return;
          if (!Array.isArray(o) && !Object.keys(o).length) {
            assert.ok(b && typeof b === 'object' && !Array.isArray(b), p + ' ist wieder ein Objekt');
            b.neu = 1;
            assert.strictEqual(JSON.parse(JSON.stringify(b)).neu, 1, p);
          }
          Object.keys(o).forEach(k => walk(o[k], b && b[k], p + '.' + k));
        })(s, back, 'Stand ' + i);
      });
    };
  });
}

// ---- Praeparierte Werte erscheinen nicht mehr als Text -------------------------
const allNum = (o, fields, where) => fields.forEach(f => assert.ok(isNum(o[f]), where + '.' + f + ' = ' + JSON.stringify(o[f])));
const only = (label, game) => HOOKS[game].map(([l, mk]) => [game + ' ' + l + ': ' + label, mk]);

only('Zahlenfelder werden geklemmt, Fehlendes bleibt fehlend', 'leiterspiel').forEach(([n, mk]) => tests[n] = async () => {
  const san = mk();
  const out = san({ meta: META, phase: 'playing', pendingDice: BAD,
    teams: [{ name: 'A', emoji: 'x', position: BAD, score: BAD, correctCount: BAD, wrongCount: BAD, diceRollForOrder: BAD }, { name: 'B' }],
    liveQuestion: { id: 'q', teamIdx: BAD, diceResult: BAD, question: PQ } });
  allNum(out.teams[0], ['position', 'score', 'correctCount', 'wrongCount', 'diceRollForOrder'], 'team');
  assert.ok(isNum(out.pendingDice));
  allNum(out.liveQuestion, ['teamIdx', 'diceResult'], 'liveQuestion');
  assert.deepStrictEqual(Object.keys(out.teams[1]).sort(), ['name'], 'fehlende Felder nicht neu angelegt');
  const s2 = san({ meta: META, phase: 'setup', teams: [{ position: null, diceRollForOrder: null }], pendingDice: null, liveQuestion: null });
  assert.deepStrictEqual([s2.teams[0].position, s2.teams[0].diceRollForOrder, s2.pendingDice], [null, null, null], 'null bleibt null');
  assert.deepStrictEqual(Object.keys(san({ meta: META, phase: 'setup' })).sort(), ['meta', 'phase']);
});
only('Zahlenfelder werden geklemmt, difficulty-Text bleibt', 'quizpfad').forEach(([n, mk]) => tests[n] = async () => {
  const san = mk();
  const out = san({ meta: META, phase: 'playing', fieldCount: BAD, round: BAD, currentTeamIdx: BAD,
    teams: [{ name: 'A', color: '#fff', position: BAD, correctCount: BAD, wrongCount: BAD }, { name: 'B', color: '#fff' }],
    liveQuestion: { id: 'q', teamIdx: BAD, difficulty: BAD, advanceAmount: BAD, question: PQ } });
  allNum(out, ['fieldCount', 'round', 'currentTeamIdx'], 'gs');
  allNum(out.teams[0], ['position', 'correctCount', 'wrongCount'], 'team');
  allNum(out.liveQuestion, ['teamIdx', 'advanceAmount'], 'liveQuestion');
  assert.strictEqual(out.liveQuestion.difficulty, BAD, 'Sonderwert (Text) bleibt, wird beim Anzeigen escapet');
  assert.deepStrictEqual(Object.keys(out.teams[1]).sort(), ['color', 'name']);
  const s2 = san({ meta: META, phase: 'setup', liveQuestion: null });
  assert.deepStrictEqual(Object.keys(s2).sort(), ['liveQuestion', 'meta', 'phase']);
});
only('Zahlenfelder werden geklemmt', 'labyrinth').forEach(([n, mk]) => tests[n] = async () => {
  const san = mk();
  const out = san({ meta: META, phase: 'direction', currentTeamIdx: BAD, diceValue: BAD, diceValues: [BAD, 3], stepsRemaining: BAD,
    config: { teamCount: BAD, symbolsPerTeam: BAD, timerSeconds: BAD, mazeSize: BAD, doorPreset: 'viele' },
    teams: [{ id: 0, name: 'A', color: '#fff', emoji: 'x', score: BAD, symbolsFound: BAD }, { id: 1, name: 'B' }],
    activeQuestion: { id: 'q', teamIdx: BAD } });
  allNum(out, ['currentTeamIdx', 'diceValue', 'stepsRemaining'], 'gs');
  assert.ok(out.diceValues.every(isNum) && out.diceValues[1] === 3);
  allNum(out.config, ['teamCount', 'symbolsPerTeam', 'timerSeconds', 'mazeSize'], 'config');
  assert.strictEqual(out.config.doorPreset, 'viele');
  allNum(out.teams[0], ['score', 'symbolsFound'], 'team');
  assert.ok(isNum(out.activeQuestion.teamIdx));
  assert.deepStrictEqual(Object.keys(out.teams[1]).sort(), ['id', 'name']);
  const s2 = san({ meta: META, phase: 'setup', diceValues: null, activeQuestion: null, teams: [] });
  assert.deepStrictEqual([s2.diceValues, s2.activeQuestion, s2.teams], [null, null, []]);
  assert.deepStrictEqual(Object.keys(san({ meta: META, phase: 'setup' })).sort(), ['meta', 'phase']);
});
only('Zahlen, Koordinate und Ids werden geklemmt', 'schiffeversenken').forEach(([n, mk]) => tests[n] = async () => {
  const san = mk();
  const out = san({ meta: META, phase: 'playing', winner: BAD, currentTurnIndex: BAD,
    teams: [{ id: BAD, name: 'A', color: '#fff', emoji: 'x', ships: [{ id: 's', size: BAD, coords: ['A1', 'A2'], sunk: false }] }, { id: 1, name: 'B', ships: [{ coords: ['B1'] }] }],
    liveQuestion: { id: 'q', teamIdx: BAD, coordinate: '<img src=x onerror=alert(1)>', question: PQ } });
  assert.ok(isNum(out.teams[0].id) && isNum(out.winner) && isNum(out.currentTurnIndex));
  assert.ok(isNum(out.teams[0].ships[0].size));
  assert.deepStrictEqual(Object.keys(out.teams[1].ships[0]), ['coords'], 'fehlende size nicht angelegt');
  assert.ok(isNum(out.liveQuestion.teamIdx));
  assert.strictEqual(out.liveQuestion.coordinate, '', 'ungueltige Koordinate wird verworfen');
  // Raster bis 12×12 (4 Gruppen): Spalten A–L, Zeilen 1–12
  ['A1', 'J10', 'E5', 'K1', 'L12', 'A11'].forEach(c => assert.strictEqual(san({ liveQuestion: { coordinate: c } }).liveQuestion.coordinate, c));
  ['M1', 'A0', 'A13', 'L13', 'a1', 'A1 ', '1A', 5].forEach(c => assert.strictEqual(san({ liveQuestion: { coordinate: c } }).liveQuestion.coordinate, '', String(c)));
  // gridSize: nur 8/10/12, sonst 10; fehlend/null bleibt
  [[8, 8], [10, 10], [12, 12], ['12', 12], [9, 10], [BAD, 10], ['<b>', 10]].forEach(([v, w]) => assert.strictEqual(san({ gridSize: v }).gridSize, w, String(v)));
  assert.ok(!('gridSize' in san({ phase: 'playing' })), 'fehlende gridSize nicht angelegt');
  assert.strictEqual(san({ gridSize: null }).gridSize, null);
  assert.strictEqual(san({ liveQuestion: { coordinate: null } }).liveQuestion.coordinate, null);
  assert.strictEqual(san({ liveQuestion: null }).liveQuestion, null);
});
tests['schiffeversenken: gestartetes Spiel nach PHP-Rundweg behaelt spaeter gesetzte Zaehler und Zyklusstaende (N23)'] = async () => {
  const san = HOOKS.schiffeversenken[0][1]();
  const s = copy(FIX.schiffeversenken[2]);          // questionPlayCounts und subByTop leer
  const back = san(php(s));
  back.questionPlayCounts['q-9'] = 1; back.questionCycleState.subByTop['cat-9'] = 3; back.grid.A1 = { shipTeamIdx: 0, shotByTeamIdx: null };
  const sent = JSON.parse(JSON.stringify(back));
  assert.strictEqual(sent.questionPlayCounts['q-9'], 1);
  assert.strictEqual(sent.questionCycleState.subByTop['cat-9'], 3);
  assert.ok(sent.grid.A1);
};
tests['labyrinth: leeres config nach PHP-Rundweg wird wieder ein Objekt, teams/symbols/doors bleiben Listen (N23)'] = async () => {
  const san = HOOKS.labyrinth[0][1]();
  const back = san(php(copy(FIX.labyrinth[0])));
  assert.deepStrictEqual(back.config, {});
  ['teams', 'symbols', 'doors', 'usedQuestionIds', 'takenTeams'].forEach(k => assert.ok(Array.isArray(back[k]), k));
};

// Roster-Spiele
const ROSTER = {
  'just-one': { top: ['roundsPlayed', 'correctCount'], settings: ['targetRounds'], round: [] },
  insider: { top: ['roundsPlayed'], settings: ['timerSec'], round: ['num', 'timerSec'], results: ['team', 'insider', 'allLose'] },
  hochstapler: { top: ['roundsPlayed'], settings: ['hintRounds'], round: ['num', 'hintRound'], results: ['honest', 'impostor'] },
};
Object.keys(ROSTER).forEach(game => {
  const cfg = ROSTER[game];
  tests[game + ': Zahlenfelder (Zaehler, Einstellungen, Rundennummer, Ergebnisse, Verlauf) werden geklemmt'] = async () => {
    const san = HOOKS[game][0][1]();
    const gs = { meta: META, phase: 'playing', players: [P(A, 'Anna')], turnOrder: [A], settings: {}, currentRound: { phase: 'x' }, roundHistory: [{ num: BAD, word: 'W', result: 'team' }, { word: 'V' }] };
    cfg.top.forEach(f => { gs[f] = BAD; });
    cfg.settings.forEach(f => { gs.settings[f] = BAD; });
    cfg.round.forEach(f => { gs.currentRound[f] = BAD; });
    if (cfg.results) { gs.results = {}; cfg.results.forEach(f => { gs.results[f] = BAD; }); }
    const out = san(gs);
    allNum(out, cfg.top, 'gs'); allNum(out.settings, cfg.settings, 'settings'); allNum(out.currentRound, cfg.round, 'round');
    if (cfg.results) allNum(out.results, cfg.results, 'results');
    if (game !== 'just-one') {
      assert.ok(isNum(out.roundHistory[0].num));
      assert.deepStrictEqual(Object.keys(out.roundHistory[1]), ['word'], 'fehlende num nicht angelegt');
    }
  };
  tests[game + ': fehlende und null-Zahlenfelder bleiben, Texte wie settings.twoImpostors bleiben'] = async () => {
    const san = HOOKS[game][0][1]();
    const gs = { meta: META, phase: 'setup', players: [], turnOrder: [], settings: { twoImpostors: true }, currentRound: { num: null, phase: 'x' } };
    const out = san(copy(gs));
    assert.deepStrictEqual(out, gs);
    assert.deepStrictEqual(Object.keys(san({ meta: META, phase: 'setup' })).sort(), ['meta', 'phase']);
  };
});

// ---- Anzeigestellen, die Text behalten (kein sanitize-Klemmen) ----------------------
tests['QuizPfad: difficulty/advanceAmount werden in board.html vor dem innerHTML escapet'] = async () => {
  const html = fs.readFileSync(path.join(REPO, 'quizpfad/board.html'), 'utf8');
  assert.ok(/class="q-card-diff">\$\{esc\(diffStr\)\}/.test(html), 'diffStr muss escapet werden');
};
tests['Labyrinth board.html: Teamname in der Teamleiste wird escapet'] = async () => {
  const html = fs.readFileSync(path.join(REPO, 'Labyrint-Quiz/board.html'), 'utf8');
  assert.ok(html.includes("'<span class=\"bts-name\">' + _bEsc(t.name) + '</span>'"), 'bts-name muss _bEsc(t.name) nutzen');
};

module.exports = tests;
