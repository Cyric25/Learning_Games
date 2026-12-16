'use strict';
// StorageManager (risiko-quiz/js/shared.js) auf dem Kern (AP-5.1): alte Namen und
// Signaturen, heutiges Verhalten. Fragen-Methoden und Legacy-Zweig inklusive.
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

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
};
