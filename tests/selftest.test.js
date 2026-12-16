'use strict';
// Selbsttest der Attrappen aus tests/helpers/fake-env.js
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// Testlaeufer als Kindprozess auf einem Wegwerf-Ordner (ausserhalb des Repos) starten
function runChild(files, env, args) {
  // Schutz vor Rekursion, falls ein Laeufer TEST_DIR ignoriert und diese Datei erneut ausfuehrt
  if (process.env.GS_RUNNER_CHILD) throw new Error('verschachtelter Testlaeufer – TEST_DIR wird ignoriert');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gs-runner-'));
  try {
    for (const [name, src] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), src);
    const r = spawnSync(process.execPath, [path.join(__dirname, 'run-tests.js')].concat(args || []), {
      env: Object.assign({}, process.env, { TEST_DIR: dir, TEST_TIMEOUT_MS: '', GS_RUNNER_CHILD: '1' }, env || {}),
      encoding: 'utf8', timeout: 20000,
    });
    return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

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

  // ---- AP-1.fix1 (Review M1): Testlaeufer darf nie still gruen enden ----------
  // Kindprozess mit Wegwerf-Testdatei im Temp-Ordner (TEST_DIR), danach aufgeraeumt.
  'Testlaeufer: Kontrolle – bestandener Test → Exit 0 mit Summenzeile': async () => {
    const r = runChild({ 'ok.test.js': "module.exports = { 'gut': async () => {} };" });
    assert.strictEqual(r.status, 0, r.out);
    assert.ok(/1 bestanden, 0 fehlgeschlagen/.test(r.out), r.out);
  },

  'Testlaeufer: haengender Test → Zeitueberschreitung, Exit 1': async () => {
    const r = runChild({
      'haengt.test.js': "module.exports = { 'haengt': () => new Promise(() => {}), 'danach': async () => {} };",
    }, { TEST_TIMEOUT_MS: '200' });
    assert.strictEqual(r.status, 1, r.out);
    assert.ok(/Zeit.berschreitung/.test(r.out), 'Meldung Zeitueberschreitung: ' + r.out);
    assert.ok(/1 bestanden, 1 fehlgeschlagen/.test(r.out), 'naechster Test laeuft weiter: ' + r.out);
  },

  'Testlaeufer: Prozessende ohne Summenzeile → Exit 1': async () => {
    // ohne Timeout (TEST_TIMEOUT_MS=0) leert sich die Event-Loop bei einer haengenden Promise
    let r = runChild({ 'haengt.test.js': "module.exports = { 'haengt': () => new Promise(() => {}) };" }, { TEST_TIMEOUT_MS: '0' });
    assert.strictEqual(r.status, 1, r.out);
    assert.ok(!/bestanden, \d+ fehlgeschlagen/.test(r.out), 'keine Summenzeile: ' + r.out);
    assert.ok(/ohne Summenzeile/.test(r.out), 'Waechter-Meldung: ' + r.out);
    // Test beendet den Prozess vorzeitig mit Code 0
    r = runChild({ 'exit.test.js': "module.exports = { 'beendet': async () => { process.exit(0); } };" });
    assert.strictEqual(r.status, 1, r.out);
    assert.ok(/ohne Summenzeile/.test(r.out), 'Waechter-Meldung: ' + r.out);
  },

  'Testlaeufer: 0 ausgefuehrte Tests (Filter ohne Treffer, leerer Ordner) → Exit 1': async () => {
    let r = runChild({ 'ok.test.js': "module.exports = { 'gut': async () => {} };" }, {}, ['gibt-es-nicht-xyz']);
    assert.strictEqual(r.status, 1, r.out);
    assert.ok(/0 bestanden, 0 fehlgeschlagen/.test(r.out), r.out);
    assert.ok(/[Kk]eine Tests/.test(r.out), 'Hinweis: ' + r.out);
    r = runChild({});
    assert.strictEqual(r.status, 1, r.out);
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
