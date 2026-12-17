'use strict';
// AP-7.4 (N1): Kick waehrend einer Hochstapler-Runde (hochstapler/js/game.js, onKick).
// Echte Skripte gegen einen Server-Nachbau mit CAS; die Serverregel selbst (api.php) ist hier nicht abgebildet.
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

const copy = x => JSON.parse(JSON.stringify(x));
const A = 'p-a', B = 'p-b', C = 'p-c', D = 'p-d', E = 'p-e';   // A, B = Hochstapler
const ALL = [A, B, C, D, E];
const ROUND = extra => Object.assign({
  num: 1, impostorIds: [A, B], secretWord: 'Apfel', speakOrder: [C, A, D, B, E], hintRound: 1,
  phase: 'voting', votes: {}, runoffIds: null, votedId: null, result: null,
}, extra || {});

function teacher(round) {
  const env = createEnv({ pathname: '/spiele-test/hochstapler/index.html' });
  ['js/game-session.js', 'hochstapler/js/shared.js', 'just-one/js/wordlist-shared.js', 'insider/js/vote-shared.js', 'hochstapler/js/game.js'].forEach(f => env.load(f));
  env.ctx.renderRichContent = x => String(x);
  env.run('escHtml = s => String(s == null ? "" : s)');   // die DOM-Attrappe kennt textContent → innerHTML nicht
  const srv = { st: {
    meta: { gameCode: 'AB12', title: 'T' }, phase: 'playing', players: ALL.map(id => ({ id, name: id.toUpperCase() })),
    activeCategoryIds: [], usedWordIds: [], settings: { hintRounds: 2, twoImpostors: true }, roundsPlayed: 0,
    results: { honest: 0, impostor: 0 }, roundHistory: [], currentRound: ROUND(round), _rev: 1 } };
  env.fetch.on('HEAD', 'PING', { status: 200 });
  env.fetch.on('GET', '?f=hs-game&code=AB12', () => ({ body: copy(srv.st) }));
  env.fetch.on('POST', '?f=hs-game&code=AB12', c => {
    const p = JSON.parse(c.body);
    if ('_baseRev' in p && p._baseRev !== srv.st._rev) return { status: 409, body: copy(srv.st) };
    delete p._baseRev; p._rev = srv.st._rev + 1; srv.st = p;
    return { body: { ok: true, rev: p._rev } };
  });
  env.run('HsStorage').setCode('AB12');
  env.ctx.__gs = copy(srv.st);
  env.run('gameState = __gs');
  return { env, srv, round: () => srv.st.currentRound, kick: id => env.run('kickPlayer')(id), call: (f, ...a) => env.run(f)(...a),
    body: () => env.el('game-body').innerHTML };
}
const t = {};

for (const phase of ['roleReveal', 'hinting', 'voting', 'voteClosed', 'lastChance', 'resolved']) {
  t['Kick der einzigen Hochstaplerin beendet die Runde: ' + phase] = async () => {
    const g = teacher({ phase, impostorIds: [A], votedId: ['voteClosed', 'lastChance'].includes(phase) ? A : null });
    await g.kick(A);
    assert.strictEqual(g.round(), null);
    assert.strictEqual(g.srv.st.roundsPlayed, 0);
  };
  t['Kick beider Hochstapler nacheinander beendet die Runde: ' + phase] = async () => {
    const g = teacher({ phase, votedId: ['voteClosed', 'lastChance'].includes(phase) ? A : null });
    await g.kick(A);
    assert.deepStrictEqual(g.round().impostorIds, [B]);
    await g.kick(B);
    assert.strictEqual(g.round(), null);
  };
}
for (const phase of ['roleReveal', 'hinting']) for (const id of [A, C]) {
  t['Kick in ' + phase + ' (' + (id === A ? 'Hochstapler' : 'ehrlich') + '): Runde laeuft weiter'] = async () => {
    const g = teacher({ phase });
    await g.kick(id);
    assert.strictEqual(g.round().phase, phase);
    assert.deepStrictEqual(g.round().impostorIds, id === A ? [B] : [A, B]);
    assert.deepStrictEqual(g.round().speakOrder, [C, A, D, B, E].filter(x => x !== id));
    assert.ok(!g.body().includes('(entfernt)'));
  };
}
t['voting: Stimme der und Stimmen fuer die gekickte Person fallen weg, andere bleiben'] = async () => {
  const g = teacher({ votes: { [A]: C, [B]: A, [C]: A, [D]: B, [E]: B } });
  await g.kick(A);
  assert.deepStrictEqual(g.round().votes, { [D]: B, [E]: B });
  assert.strictEqual(g.round().phase, 'voting');
};
t['voting: fehlte nur noch die Stimme der gekickten Person, laesst sich ohne Rueckfrage schliessen und richtig werten'] = async () => {
  const g = teacher({ votes: { [B]: C, [C]: B, [D]: B, [E]: B } });
  await g.kick(A);
  g.env.ctx.confirm = () => { throw new Error('Rueckfrage'); };
  await g.call('forceCloseVote');
  assert.deepStrictEqual([g.round().phase, g.round().votedId], ['voteClosed', B]);
  await g.call('resolveVote');
  assert.strictEqual(g.round().phase, 'lastChance');
  await g.call('lastChanceResolve', false);
  await g.env.flush();
  assert.deepStrictEqual(g.srv.st.results, { honest: 1, impostor: 0 });
  assert.deepStrictEqual(g.srv.st.roundHistory[0].impostorNames, ['P-B']);
};
t['Stichwahl: bleibt nur ein Name, beginnt eine normale Abstimmung von vorn'] = async () => {
  const g = teacher({ runoffIds: [A, C], votes: { [D]: C, [E]: A } });
  await g.kick(A);
  assert.deepStrictEqual([g.round().phase, g.round().runoffIds, g.round().votes], ['voting', null, {}]);
};
t['Stichwahl: bei drei Namen bleiben zwei, gueltige Stimmen bleiben'] = async () => {
  const g = teacher({ runoffIds: [A, B, C], votes: { [D]: C, [E]: A } });
  await g.kick(A);
  assert.deepStrictEqual([g.round().runoffIds, g.round().votes], [[B, C], { [D]: C }]);
};
for (const phase of ['voteClosed', 'lastChance']) {
  t[phase + ': Kick der gewaehlten Person oeffnet die Abstimmung neu'] = async () => {
    const g = teacher({ phase, votedId: A, runoffIds: [A, C], votes: { [C]: A, [D]: A } });
    await g.kick(A);
    const r = g.round();
    assert.deepStrictEqual([r.phase, r.votes, r.votedId, r.runoffIds, r.impostorIds], ['voting', {}, null, null, [B]]);
    assert.ok(g.body().includes('Abstimmung') && !g.body().includes('(entfernt)'));
  };
  t[phase + ': Kick einer anderen Person laesst das Wahlergebnis stehen'] = async () => {
    for (const id of [B, C]) {
      const g = teacher({ phase, votedId: A, votes: { [D]: A } });
      await g.kick(id);
      assert.deepStrictEqual([g.round().phase, g.round().votedId], [phase, A]);
      if (phase === 'voteClosed') { await g.call('resolveVote'); assert.strictEqual(g.round().phase, 'lastChance'); }
    }
  };
}
t['voteClosed: gewaehlte Ehrliche gekickt → neu abstimmen; Ergebnis ohne Wahl bleibt beim Kick stehen'] = async () => {
  let g = teacher({ phase: 'voteClosed', votedId: C });
  await g.kick(C);
  assert.deepStrictEqual([g.round().phase, g.round().impostorIds], ['voting', [A, B]]);
  g = teacher({ phase: 'voteClosed', votedId: null });
  await g.kick(C);
  assert.strictEqual(g.round().phase, 'voteClosed');
};
t['resolved: Kick der enttarnten Person aendert weder Punkte noch Begruendung'] = async () => {
  const g = teacher({ phase: 'lastChance', votedId: A });
  await g.call('lastChanceResolve', true);
  await g.env.flush();
  assert.ok(g.body().includes('Enttarnt, aber das Geheimwort erraten!'));
  await g.kick(A);
  assert.strictEqual(g.round().phase, 'resolved');
  assert.ok(g.body().includes('Enttarnt, aber das Geheimwort erraten!'), g.body());
  assert.ok(!g.body().includes('(entfernt)') && g.body().includes('P-B'));
  assert.deepStrictEqual(g.srv.st.results, { honest: 0, impostor: 1 });
};
module.exports = t;
