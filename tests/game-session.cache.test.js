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

  // ── AP-5.fix1 (Review Phase 5, M1/G4) ─────────────────────────────────────
  'cacheLoads M1: setup im Cache, running per SSE, dann SSE- und Poll-Fehler → kein Rueckfall auf setup': async () => {
    const { env, core } = setup();
    env.localStorage.setItem(KEY, JSON.stringify(GS({ status: 'setup', _rev: 1 })));   // erstes Laden vor dem Start
    env.fetch.on('GET', '?f=game&code=AB12', { throw: true });
    const got = [];
    const sub = core.subscribe('AB12', gs => got.push(plain(gs)));
    await env.flush();
    env.lastEventSource().emitMessage(GS({ _rev: 2 }));
    env.lastEventSource().emitMessage(GS({ _rev: 3 }));
    assert.deepStrictEqual(cached(env), GS({ _rev: 3 }), 'SSE-Stand roh gespiegelt (vor sanitize, mit _rev)');
    env.lastEventSource().emitError();
    await env.flush();
    await env.advance(5000);
    assert.deepStrictEqual(got.map(g => [g.status, g._rev]), [['running', 2], ['running', 3]]);
    sub.unsubscribe();
  },

  'cacheLoads M1: Guard uebersteht den Aussetzer; echter Reset waehrend des Aussetzers meldet danach ab': async () => {
    for (const via of ['poll', 'sse']) {
      const { env, core } = setup();
      env.localStorage.setItem(KEY, JSON.stringify(GS({ status: 'setup', _rev: 1 })));
      let res = { throw: true };
      env.fetch.on('GET', '?f=game&code=AB12', () => res);
      let kicks = 0;
      const guard = env.ctx.sgCreateGuard({
        isStarted: gs => gs.status !== 'setup', loginUrl: 'index.html', onKick: () => { kicks++; }, showMessage: () => {},
      });
      const seen = [];
      const sub = core.subscribe('AB12', gs => seen.push(guard.check(gs)));
      await env.flush();
      env.lastEventSource().emitMessage(GS({ _rev: 2 }));
      env.lastEventSource().emitError();
      await env.advance(3000);
      assert.deepStrictEqual(seen, ['started'], via);
      assert.strictEqual(kicks, 0, via);

      const reset = GS({ status: 'setup', resetCount: 1, takenTeams: [], _rev: 3 });   // Reset am Server
      if (via === 'poll') { res = { body: reset }; await env.advance(1000); }
      else { await env.advance(7000); env.lastEventSource().emitMessage(reset); }        // SSE nach sseRetryMs wieder da
      assert.strictEqual(kicks, 1, via);
      assert.strictEqual(seen[seen.length - 1], 'kicked', via);
      assert.strictEqual(cached(env).resetCount, 1, via);
      sub.unsubscribe();
    }
  },

  'cacheLoads M1: SSE ohne meta / kaputt wird nicht gespiegelt, nach unsubscribe kein Schreiben': async () => {
    const { env, core } = setup();
    env.localStorage.setItem(KEY, JSON.stringify(GS()));
    const got = [];
    const sub = core.subscribe('AB12', gs => got.push(gs));
    await env.flush();
    const es = env.lastEventSource();
    for (const raw of ['{}', 'null', '[]', '{kaputt', '']) es.emitMessage(raw);
    assert.deepStrictEqual(cached(env), GS());
    assert.strictEqual(got.length, 0);
    const late = es.onmessage;
    sub.unsubscribe();
    late({ data: JSON.stringify(GS({ status: 'finished' })) });   // schon zugestelltes Ereignis
    assert.deepStrictEqual(cached(env), GS());
    assert.strictEqual(got.length, 0);
  },

  'ohne cacheLoads (Standard): SSE schreibt kein localStorage': async () => {
    const { env, core } = setup({ cacheLoads: undefined });
    const got = [];
    const sub = core.subscribe('AB12', gs => got.push(gs));
    await env.flush();
    env.lastEventSource().emitMessage(GS());
    assert.strictEqual(got.length, 1);
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    sub.unsubscribe();
  },

  'cacheLoads G4: HTTP-Fehler (500) im Poll → Cache gilt, Fehlerantwort wird weder gemeldet noch gespiegelt': async () => {
    const { env, core } = setup();
    let res = { body: GS() };
    env.fetch.on('GET', '?f=game&code=AB12', () => res);
    const got = [];
    const sub = core.subscribe('AB12', gs => got.push(plain(gs)));
    await env.flush();
    env.lastEventSource().emitError();
    await env.flush();
    assert.strictEqual(got.length, 1);

    res = { status: 500, body: GS({ status: 'setup', _rev: 9 }) };   // Inhalt einer Fehlerantwort zaehlt nie
    await env.advance(1000);
    assert.strictEqual(got.length, 1);
    assert.deepStrictEqual(cached(env), GS());

    env.localStorage.setItem(KEY, JSON.stringify(GS({ status: 'paused' })));   // anderer Tab im selben Browser
    await env.advance(1000);
    assert.deepStrictEqual(got.map(g => g.status), ['running', 'paused']);

    res = { body: GS({ _rev: 4 }) };                                 // Server wieder da
    await env.advance(1000);
    assert.strictEqual(got[2]._rev, 4);
    assert.strictEqual(cached(env)._rev, 4);
    sub.unsubscribe();
  },
};
