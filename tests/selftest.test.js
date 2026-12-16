'use strict';
// Selbsttest der Attrappen aus tests/helpers/fake-env.js
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

module.exports = {
  'localStorage Roundtrip': async () => {
    const env = createEnv();
    const ls = env.localStorage;
    assert.strictEqual(ls.getItem('x'), null);
    ls.setItem('a', '1'); ls.setItem('b', 2);
    assert.strictEqual(ls.getItem('a'), '1');
    assert.strictEqual(ls.getItem('b'), '2');
    assert.strictEqual(ls.length, 2);
    assert.strictEqual(ls.key(0), 'a');
    ls.removeItem('a');
    assert.strictEqual(ls.length, 1);
    assert.strictEqual(ls.key(5), null);
  },

  'fetch protokolliert und antwortet': async () => {
    const env = createEnv();
    env.fetch.on('GET', '?f=bs-game&code=AB12', { status: 200, body: { meta: { gameCode: 'AB12' } } });
    env.fetch.on('POST', '?f=bs-game', c => ({ status: 200, body: { ok: true, echo: c.body } }));
    env.fetch.on('GET', '?f=bs-game&code=ZZZZ', { status: 404, body: '' });
    env.fetch.on('GET', '?f=down', { throw: true });
    const r = await env.ctx.fetch('../api.php?f=bs-game&code=AB12');
    assert.strictEqual(r.ok, true);
    assert.strictEqual((await r.json()).meta.gameCode, 'AB12');
    const p = await env.ctx.fetch('../api.php?f=bs-game&code=AB12', { method: 'POST', body: '{"a":1}', headers: { 'Content-Type': 'application/json' } });
    assert.strictEqual((await p.json()).echo, '{"a":1}');
    assert.strictEqual((await env.ctx.fetch('x?f=bs-game&code=ZZZZ')).status, 404);
    await assert.rejects(() => env.ctx.fetch('x?f=down'), /Netzwerkfehler/);
    await assert.rejects(() => env.ctx.fetch('x?f=unbekannt'), /kein Handler/);
    assert.strictEqual(env.fetch.calls.length, 5);
    assert.strictEqual(env.fetch.callsTo('POST', 'bs-game').length, 1);
    assert.strictEqual(env.fetch.calls[1].headers['Content-Type'], 'application/json');
  },

  'Timer advance': async () => {
    const env = createEnv();
    const log = [];
    env.ctx.setTimeout(() => log.push('t100'), 100);
    const iv = env.ctx.setInterval(() => log.push('i40'), 40);
    const cancelled = env.ctx.setTimeout(() => log.push('nie'), 50);
    env.ctx.clearTimeout(cancelled);
    env.timers.advance(99);
    assert.deepStrictEqual(log, ['i40', 'i40']);
    env.timers.advance(1);
    assert.deepStrictEqual(log, ['i40', 'i40', 't100']);
    env.ctx.clearInterval(iv);
    env.timers.advance(1000);
    assert.strictEqual(log.length, 3);
    assert.strictEqual(env.timers.pending(), 0);
  },

  'EventSource ausloesen und schliessen': async () => {
    const env = createEnv();
    const got = [];
    const es = new env.ctx.EventSource('../api.php?f=bs-sse&code=AB12');
    es.onmessage = e => got.push(JSON.parse(e.data));
    let reconnects = 0;
    es.addEventListener('reconnect', () => reconnects++);
    env.lastEventSource().emitMessage({ n: 1 });
    env.lastEventSource().emitReconnect();
    assert.deepStrictEqual(got, [{ n: 1 }]);
    assert.strictEqual(reconnects, 1);
    assert.ok(env.eventSources[0].url.includes('bs-sse'));
    es.close();
    env.lastEventSource().emitMessage({ n: 2 });
    assert.strictEqual(got.length, 1);
  },

  'Skript laden, Protokoll und document': async () => {
    const env = createEnv({ protocol: 'file:' });
    assert.strictEqual(env.ctx.location.protocol, 'file:');
    env.run('function hallo(n){ document.getElementById("t").textContent = "Hi " + n; return localStorage.getItem("k"); }');
    env.localStorage.setItem('k', 'v');
    assert.strictEqual(env.ctx.hallo('Welt'), 'v');
    assert.strictEqual(env.el('t').textContent, 'Hi Welt');
    await env.flush();
  },
};
