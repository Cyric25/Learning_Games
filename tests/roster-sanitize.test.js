'use strict';
// AP-7.2 (N2): sanitize-Hooks von Just One, Insider und Hochstapler verwerfen
// Eintraege mit ungueltiger playerId (Ids landen in onclick-Handlern), lassen
// gueltige und gefilterte Staende aber inhaltlich gleich.
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

const plain = x => JSON.parse(JSON.stringify(x));
const BAD = "p-1');alert(1);//";
const A = 'p-mb1x2y3z-a1b2c3d4', B = 'p-mb1x2y40-zz', C = 'p-mb1x2y41-';

function sanitizer(game) {
  const env = createEnv({ protocol: 'http:' });
  env.load('js/game-session.js');
  env.load(game + '/js/shared.js');
  const name = { 'just-one': 'JoStorage', insider: 'InStorage', hochstapler: 'HsStorage' }[game];
  return gs => plain(env.run(name)._sanitizeState(plain(gs)));
}
const P = id => ({ id, name: 'N', joinedAt: 'x' });
const base = round => ({
  meta: { gameCode: 'AB12' }, phase: 'playing', players: [P(A), P(B), P(C)], turnOrder: [A, B, C], currentTurnIdx: 0, _rev: 3, currentRound: round,
});
const ROUNDS = {
  'just-one': { guesserId: A, secretWord: 'W', phase: 'review', clues: { [B]: 'x', [C]: 'y' }, struckIds: [B], result: null },
  insider: { num: 1, masterId: A, insiderId: B, secretWord: 'W', phase: 'voting', votes: { [A]: B, [B]: C }, runoffIds: null, votedId: null, result: null },
  hochstapler: { num: 1, impostorIds: [A], secretWord: 'W', speakOrder: [C, A, B], phase: 'voting', votes: { [A]: B }, runoffIds: [A, B], votedId: A, result: null },
};
const tests = {};
for (const game of Object.keys(ROUNDS)) {
  tests[game + ': gueltiger Stand bleibt gleich'] = async () => {
    const gs = base(ROUNDS[game]);
    assert.deepStrictEqual(sanitizer(game)(gs), gs);
    const noRound = base(null); delete noRound.turnOrder;
    assert.deepStrictEqual(sanitizer(game)(noRound), noRound, 'ohne Runde/turnOrder keine neuen Felder');
    const setup = { meta: {}, phase: 'setup' };
    assert.deepStrictEqual(sanitizer(game)(setup), setup);
  };
  tests[game + ': gefilterter Stand (Geheimfelder fehlen) bleibt gleich'] = async () => {
    const r = plain(ROUNDS[game]);
    delete r.secretWord; delete r.insiderId;
    if (r.impostorIds) r.impostorIds = [];
    assert.deepStrictEqual(sanitizer(game)(base(r)), base(r));
  };
  tests[game + ': Spieler und turnOrder mit ungueltiger Id werden verworfen'] = async () => {
    const gs = base(null);
    gs.players.push(P(BAD), { name: 'ohne Id' }, null, P('*'), P([A]));
    gs.turnOrder.push(BAD, null);
    const out = sanitizer(game)(gs);
    assert.deepStrictEqual(out.players.map(p => p.id), [A, B, C]);
    assert.deepStrictEqual(out.turnOrder, [A, B, C]);
  };
}
tests['just-one: Rundenfelder mit ungueltiger Id'] = async () => {
  const r = { guesserId: BAD, phase: 'review', clues: { [A]: 'x', [BAD]: 'y' }, struckIds: [BAD, A] };
  const out = sanitizer('just-one')(base(r)).currentRound;
  assert.deepStrictEqual(out, { guesserId: null, phase: 'review', clues: { [A]: 'x' }, struckIds: [A] });
};
tests['insider: Rundenfelder und Stimmziele mit ungueltiger Id'] = async () => {
  const r = { num: 1, masterId: BAD, insiderId: BAD, phase: 'voting', votes: { [A]: BAD, [B]: A, [BAD]: A }, runoffIds: [A, BAD], votedId: BAD };
  const out = sanitizer('insider')(base(r)).currentRound;
  assert.deepStrictEqual(out, { num: 1, masterId: null, insiderId: null, phase: 'voting', votes: { [B]: A }, runoffIds: [A], votedId: null });
};
tests['hochstapler: Rundenfelder und Stimmziele mit ungueltiger Id'] = async () => {
  const r = { num: 1, impostorIds: [BAD, A], speakOrder: [A, BAD, B], phase: 'voting', votes: { [A]: BAD, [B]: A, [BAD]: A }, runoffIds: [BAD, B], votedId: BAD };
  const out = sanitizer('hochstapler')(base(r)).currentRound;
  assert.deepStrictEqual(out, { num: 1, impostorIds: [A], speakOrder: [A, B], phase: 'voting', votes: { [B]: A }, runoffIds: [B], votedId: null });
};
tests['mutate nach dem Laden: ungueltige Eintraege werden nicht zurueckgeschrieben, fehlende Felder nicht angelegt'] = async () => {
  const env = createEnv({ protocol: 'http:' });
  env.load('js/game-session.js');
  env.load('insider/js/shared.js');
  const r = { num: 1, masterId: A, phase: 'voting', votes: {}, runoffIds: null, votedId: null };
  const gs = base(r); gs.players.push(P(BAD));
  env.fetch.on('HEAD', 'PING', { status: 200 });
  env.fetch.on('GET', '?f=in-game&code=AB12', { status: 200, body: gs });
  env.fetch.on('POST', '?f=in-game&code=AB12', { status: 200, body: { ok: true, rev: 4 } });
  const st = env.run('InStorage');
  st.setCode('AB12');
  await st.mutate(d => { d.currentRound.votes[B] = A; });
  const sent = JSON.parse(env.fetch.callsTo('POST', 'in-game')[0].body);
  assert.deepStrictEqual(sent.players.map(p => p.id), [A, B, C]);
  assert.deepStrictEqual(Object.keys(sent.currentRound).sort(), Object.keys(r).sort());
  assert.deepStrictEqual(sent.currentRound.votes, { [B]: A });
};
module.exports = tests;
