'use strict';
// Kern-Tests fuer gsCreateStorage-Option cacheLoads (AP-5.1, Risiko-Quiz).
// cacheLoads:true → jeder GET (load, Poll) spiegelt den Stand ROH nach localStorage;
// dafuer ist der Server massgeblich: Antwort OK ohne meta (Spiel geloescht) → null,
// nie der Cache. Cache nur bei Netzfehler / HTTP-Fehler / kaputtem JSON.
// Standard (ohne Option): Verhalten der uebrigen Spiele, hier mit abgesichert.
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

const KEY = 'rq_gamestate_AB12';
const plain = x => JSON.parse(JSON.stringify(x));
const GS = extra => Object.assign({ meta: { gameCode: 'AB12', title: 'Test' }, status: 'running', _rev: 3 }, extra || {});

function setup(cfg, protocol) {
  const env = createEnv({ protocol: protocol || 'http:' });
  env.load('js/game-session.js');
  const core = env.ctx.gsCreateStorage(Object.assign({
    apiPrefix: '', lsKey: c => 'rq_gamestate_' + c, lsScanPrefix: 'rq_gamestate_',
    serverCheck: 'protocol', cacheLoads: true,
    sanitize: d => { d.clean = true; return d; },
  }, cfg || {}));
  return { env, core };
}
const cached = env => JSON.parse(env.localStorage.getItem(KEY));

module.exports = {
  'cacheLoads: load spiegelt den Server-Stand roh (vor sanitize, mit _rev) nach localStorage': async () => {
    const { env, core } = setup();
    env.fetch.on('GET', '?f=game&code=AB12', { body: GS() });
    const gs = await core.load('ab12');
    assert.strictEqual(gs.clean, true, 'Ergebnis sanitized');
    assert.strictEqual(gs._rev, 3);
    assert.deepStrictEqual(cached(env), GS());
  },

  'cacheLoads: OK ohne meta (Spiel geloescht) → null trotz Cache; Cache bleibt unangetastet': async () => {
    for (const body of [{}, 'null', '[]']) {
      const { env, core } = setup();
      env.localStorage.setItem(KEY, JSON.stringify(GS()));
      env.fetch.on('GET', '?f=game&code=AB12', { body });
      assert.strictEqual(await core.load('AB12'), null);
      assert.deepStrictEqual(cached(env), GS());
    }
  },

  'cacheLoads: Netzfehler, HTTP-Fehler und kaputtes JSON → Stand aus dem Cache': async () => {
    for (const res of [{ throw: true }, { status: 500, body: 'x' }, { status: 200, body: '<html>' }]) {
      const { env, core } = setup();
      env.localStorage.setItem(KEY, JSON.stringify(GS()));
      env.fetch.on('GET', '?f=game&code=AB12', res);
      const gs = await core.load('AB12');
      assert.ok(gs && gs.clean, JSON.stringify(res));
      assert.strictEqual(gs._rev, 3);
    }
  },

  'cacheLoads: mutate auf geloeschtem Spiel → null, kein POST (Spiel wird nicht wiederbelebt)': async () => {
    const { env, core } = setup();
    env.localStorage.setItem(KEY, JSON.stringify(GS()));
    env.fetch.on('GET', '?f=game&code=AB12', { body: {} });
    let called = false;
    assert.strictEqual(await core.mutate(() => { called = true; }, { code: 'AB12' }), null);
    assert.strictEqual(called, false);
    assert.strictEqual(env.fetch.callsTo('POST', '').length, 0);
  },

  'cacheLoads: Poll spiegelt den Stand und faellt bei Netzfehler auf den Cache zurueck (nur Aenderungen)': async () => {
    const { env, core } = setup();
    let res = { body: GS() };
    env.fetch.on('GET', '?f=game&code=AB12', () => res);
    const got = [];
    const sub = core.subscribe('AB12', gs => got.push(plain(gs)));
    await env.flush();
    env.lastEventSource().emitError();
    await env.flush();
    assert.strictEqual(got.length, 1);
    assert.deepStrictEqual(cached(env), GS());

    res = { throw: true };
    await env.advance(1000);
    assert.strictEqual(got.length, 1, 'Cache = letzter Stand → kein erneuter cb');

    env.localStorage.setItem(KEY, JSON.stringify(GS({ status: 'paused' })));   // anderer Tab im selben Browser
    await env.advance(1000);
    assert.strictEqual(got.length, 2);
    assert.strictEqual(got[1].status, 'paused');

    res = { body: {} };                                                        // Spiel geloescht
    await env.advance(1000);
    assert.strictEqual(got.length, 2, 'OK ohne meta → kein cb, kein Cache');

    // Antwort erst nach unsubscribe → weder cb noch Cache-Schreiben
    let release;
    res = new Promise(r => { release = r; });
    await env.advance(1000);
    sub.unsubscribe();
    release({ body: GS({ status: 'finished' }) });
    await env.flush();
    assert.strictEqual(got.length, 2);
    assert.strictEqual(cached(env).status, 'paused');
  },

  'ohne cacheLoads (Standard): load/Poll schreiben kein localStorage, OK ohne meta → localStorage, Poll-Fehler ohne cb': async () => {
    const { env, core } = setup({ cacheLoads: undefined });
    let res = { body: GS() };
    env.fetch.on('GET', '?f=game&code=AB12', () => res);
    assert.ok(await core.load('AB12'));
    assert.strictEqual(env.localStorage.getItem(KEY), null);

    env.localStorage.setItem(KEY, JSON.stringify(GS({ status: 'lokal' })));
    res = { body: {} };
    assert.strictEqual((await core.load('AB12')).status, 'lokal');

    res = { throw: true };
    const got = [];
    const sub = core.subscribe('AB12', gs => got.push(gs));
    await env.flush();
    env.lastEventSource().emitError();
    await env.advance(1000);
    assert.strictEqual(got.length, 0);
    sub.unsubscribe();
  },
};
