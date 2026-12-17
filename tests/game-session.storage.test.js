'use strict';
// Kern-Tests fuer gsCreateStorage (js/game-session.js) – Vertrag nach
// PLAN-spielverwaltung.md Abschnitt 4.2. Vorbilder: QpStorage
// (quizpfad/js/quizpfad.js), JoStorage (just-one/js/shared.js),
// GameSync (Labyrint-Quiz/js/labyrinth.js).
// Diese Tests sind die Spezifikation – nicht abaendern, damit sie bestehen.
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const API = '../api.php';

// ---- Hilfen -------------------------------------------------------------
// Objekte aus dem vm-Kontext haben fremde Prototypen → vor deepStrictEqual normalisieren
const plain = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const isSet = x => Object.prototype.toString.call(x) === '[object Set]';
const body = call => JSON.parse(call.body);

// Umgebung + Kern laden; cfg ueberschreibt die QuizPfad-artige Grundkonfiguration
function setup(opts, cfg) {
  const env = createEnv(opts || { protocol: 'http:' });
  env.load('js/game-session.js');
  assert.strictEqual(typeof env.ctx.gsCreateStorage, 'function', 'gsCreateStorage muss global sein');
  const core = env.ctx.gsCreateStorage(Object.assign({
    apiPrefix: 'qp-',
    lsKey: c => 'qp_gs_' + c,
    lsScanPrefix: 'qp_gs_',
    defaultTitle: 'QuizPfad',
  }, cfg || {}));
  return { env, core };
}
// Server erreichbar machen (HEAD-Pruefung)
function online(env, prefix) {
  env.fetch.on('HEAD', '?f=' + (prefix === undefined ? 'qp-' : prefix) + 'game&code=PING', { status: 200 });
}
// Set-Hooks wie QpStorage._ser/_deser
const serSet = gs => Object.assign({}, gs, {
  usedQuestionIds: [...(isSet(gs.usedQuestionIds) ? gs.usedQuestionIds : (gs.usedQuestionIds || []))],
});
const deserSet = d => Object.assign({}, d, { usedQuestionIds: new Set(d.usedQuestionIds || []) });

const STATE = () => ({ meta: { gameCode: 'AB12', title: 'Test' }, phase: 'playing', teams: [{ id: 0 }, { id: 1 }], takenTeams: [0] });

module.exports = {
  // 1
  'generateCode liefert 4 Zeichen nur aus dem Alphabet ohne O/I/0/1': async () => {
    const { core } = setup();
    for (let i = 0; i < 500; i++) {
      const c = core.generateCode();
      assert.strictEqual(typeof c, 'string');
      assert.strictEqual(c.length, 4, 'Laenge 4: ' + c);
      for (const ch of c) assert.ok(ALPHABET.includes(ch), 'unerlaubtes Zeichen ' + ch + ' in ' + c);
    }
  },

  // 2
  'setCode normalisiert auf Grossbuchstaben, getCode liefert ihn bzw. null': async () => {
    const { core } = setup();
    assert.strictEqual(core.getCode(), null, 'anfangs kein Code');
    core.setCode('a3k7');
    assert.strictEqual(core.getCode(), 'A3K7');
    core.setCode(null);
    assert.strictEqual(core.getCode(), null);
    core.setCode('');
    assert.strictEqual(core.getCode(), null, 'leerer String → null');
  },

  // 3
  'checkServer: file ohne fetch, head mit genau einem HEAD (gecacht, 404 zaehlt als erreichbar), protocol ohne fetch': async () => {
    // file: → false, kein fetch (auch nicht mit serverCheck:'head')
    let { env, core } = setup({ protocol: 'file:' }, { serverCheck: 'head' });
    assert.strictEqual(await core.checkServer(), false);
    assert.strictEqual(await core.checkServer(), false);
    assert.strictEqual(env.fetch.calls.length, 0, 'file: darf nie fetchen');

    // http: + 'head' (auch als Standard ohne Angabe) → genau ein HEAD, danach gecacht
    for (const cfg of [{ serverCheck: 'head' }, {}]) {
      ({ env, core } = setup({ protocol: 'http:' }, cfg));
      online(env);
      assert.strictEqual(await core.checkServer(), true);
      assert.strictEqual(await core.checkServer(), true);
      assert.strictEqual(env.fetch.calls.length, 1, 'zweiter Aufruf aus dem Cache');
      assert.strictEqual(env.fetch.calls[0].method, 'HEAD');
      assert.strictEqual(env.fetch.calls[0].url, API + '?f=qp-game&code=PING');
    }

    // Jede HTTP-Antwort (auch 404 fuer das nicht existierende Spiel PING) heisst: Server erreichbar
    ({ env, core } = setup({ protocol: 'http:' }));
    env.fetch.on('HEAD', 'code=PING', { status: 404 });
    assert.strictEqual(await core.checkServer(), true);

    // Netzwerkfehler → false; unmittelbar erneuter Aufruf ohne neues HEAD
    ({ env, core } = setup({ protocol: 'http:' }));
    env.fetch.on('HEAD', 'code=PING', { throw: true });
    assert.strictEqual(await core.checkServer(), false);
    assert.strictEqual(await core.checkServer(), false);
    assert.strictEqual(env.fetch.callsTo('HEAD', 'PING').length, 1, 'negatives Ergebnis sofort danach gecacht');

    // Risiko-Quiz: apiPrefix '' → ?f=game
    ({ env, core } = setup({ protocol: 'http:' }, { apiPrefix: '', lsKey: c => 'rq_gamestate_' + c }));
    online(env, '');
    assert.strictEqual(await core.checkServer(), true);
    assert.strictEqual(env.fetch.calls[0].url, API + '?f=game&code=PING');

    // 'protocol': http → true ohne fetch; file → false ohne fetch
    ({ env, core } = setup({ protocol: 'http:' }, { serverCheck: 'protocol' }));
    assert.strictEqual(await core.checkServer(), true);
    assert.strictEqual(env.fetch.calls.length, 0);
    ({ env, core } = setup({ protocol: 'file:' }, { serverCheck: 'protocol' }));
    assert.strictEqual(await core.checkServer(), false);
    assert.strictEqual(env.fetch.calls.length, 0);
  },

  // 4
  'save schreibt serialize(gs) voll in localStorage und POSTet ohne takenTeams (ausser withTakenTeams/stripTakenTeams:false)': async () => {
    const ser = gs => Object.assign({}, gs, { serialisiert: true });
    let { env, core } = setup({ protocol: 'http:' }, { serialize: ser });
    online(env);
    env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 200, body: { ok: true, rev: 3 } });

    // ohne Code: nichts tun
    assert.strictEqual(await core.save(STATE()), null);
    assert.strictEqual(env.localStorage.length, 0);
    assert.strictEqual(env.fetch.callsTo('POST', '').length, 0);

    core.setCode('ab12');
    const res = await core.save(STATE());
    assert.deepStrictEqual(plain(res), { ok: true, rev: 3 }, 'Rueckgabe = Server-Antwort {ok,rev}');
    const ls = JSON.parse(env.localStorage.getItem('qp_gs_AB12'));
    assert.deepStrictEqual(ls, Object.assign(STATE(), { serialisiert: true }), 'localStorage = serialize(gs) inkl. takenTeams');
    let posts = env.fetch.callsTo('POST', '');
    assert.strictEqual(posts.length, 1);
    assert.strictEqual(posts[0].url, API + '?f=qp-game&code=AB12');
    assert.strictEqual(posts[0].headers['Content-Type'], 'application/json');
    const exp = Object.assign(STATE(), { serialisiert: true }); delete exp.takenTeams;
    assert.deepStrictEqual(body(posts[0]), exp, 'POST ohne takenTeams');

    await core.save(STATE(), { withTakenTeams: true });
    posts = env.fetch.callsTo('POST', '');
    assert.deepStrictEqual(body(posts[1]).takenTeams, [0], 'withTakenTeams:true sendet takenTeams');

    // Code per Option (ueberschreibt den aktiven Code, wird normalisiert)
    env.fetch.on('POST', '?f=qp-game&code=ZZ99', { status: 200, body: { ok: true, rev: 1 } });
    await core.save(STATE(), { code: 'zz99' });
    assert.ok(env.localStorage.getItem('qp_gs_ZZ99'), 'Option code wird benutzt');
    assert.strictEqual(env.fetch.callsTo('POST', 'code=ZZ99').length, 1);

    // stripTakenTeams:false → immer mit takenTeams
    ({ env, core } = setup({ protocol: 'http:' }, { stripTakenTeams: false }));
    online(env);
    env.fetch.on('POST', '?f=qp-game', { status: 200, body: { ok: true, rev: 1 } });
    core.setCode('AB12');
    await core.save(STATE());
    assert.deepStrictEqual(body(env.fetch.callsTo('POST', '')[0]).takenTeams, [0]);

    // Serverfehler / Netzfehler werden geschluckt → null; localStorage trotzdem geschrieben
    ({ env, core } = setup({ protocol: 'http:' }));
    online(env);
    env.fetch.on('POST', '?f=qp-game', { status: 500, body: '' });
    core.setCode('AB12');
    assert.strictEqual(await core.save(STATE()), null);
    env.fetch.on('POST', '?f=qp-game', { throw: true });
    assert.strictEqual(await core.save(STATE()), null);
    assert.ok(env.localStorage.getItem('qp_gs_AB12'));

    // offline: nur localStorage, kein fetch, null
    ({ env, core } = setup({ protocol: 'file:' }));
    core.setCode('AB12');
    assert.strictEqual(await core.save(STATE()), null);
    assert.deepStrictEqual(JSON.parse(env.localStorage.getItem('qp_gs_AB12')), STATE());
    assert.strictEqual(env.fetch.calls.length, 0);
  },

  // 5
  'save bindet den Code vor dem ersten await (Code-Wechsel waehrend checkServer aendert das Ziel nicht)': async () => {
    const { env, core } = setup({ protocol: 'http:' });
    // Waehrend der HEAD-Pruefung (erstes await) wechselt der aktive Code
    env.fetch.on('HEAD', 'code=PING', () => { core.setCode('BBBB'); return { status: 200 }; });
    env.fetch.on('POST', '?f=qp-game', { status: 200, body: { ok: true, rev: 1 } });
    core.setCode('AAAA');
    await core.save(STATE());
    assert.strictEqual(core.getCode(), 'BBBB', 'Test-Voraussetzung: Code wurde gewechselt');
    assert.ok(env.localStorage.getItem('qp_gs_AAAA'), 'localStorage-Ziel = alter Code');
    assert.strictEqual(env.localStorage.getItem('qp_gs_BBBB'), null);
    const posts = env.fetch.callsTo('POST', '');
    assert.strictEqual(posts.length, 1);
    assert.strictEqual(posts[0].url, API + '?f=qp-game&code=AAAA', 'POST-Ziel = alter Code');
  },

  // 6
  'load: Server mit meta → sanitize(deserialize(d)); ohne meta/Fehler → localStorage; nichts → null': async () => {
    const hooks = {
      deserialize: d => Object.assign({}, d, { des: true }),
      sanitize: d => Object.assign({}, d, { sanNachDes: d.des === true }),
    };
    let { env, core } = setup({ protocol: 'http:' }, hooks);
    online(env);
    const srv = { meta: { gameCode: 'AB12' }, phase: 'playing', quelle: 'server' };
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: srv });
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify({ meta: { gameCode: 'AB12' }, quelle: 'ls' }));

    let r = await core.load('ab12');
    assert.deepStrictEqual(plain(r), Object.assign({}, srv, { des: true, sanNachDes: true }), 'Server-Stand, erst deserialize, dann sanitize');
    assert.strictEqual(env.fetch.callsTo('GET', '')[0].url, API + '?f=qp-game&code=AB12');

    // Code aus setCode, wenn kein Parameter
    core.setCode('AB12');
    assert.strictEqual((await core.load()).quelle, 'server');

    // Antwort ohne meta → localStorage (ebenfalls durch die Hooks)
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: { error: 'not found' } });
    r = await core.load('AB12');
    assert.deepStrictEqual(plain(r), { meta: { gameCode: 'AB12' }, quelle: 'ls', des: true, sanNachDes: true });

    // HTTP-Fehler → localStorage
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 404, body: '' });
    assert.strictEqual((await core.load('AB12')).quelle, 'ls');

    // Netzfehler → localStorage
    env.fetch.on('GET', '?f=qp-game&code=AB12', { throw: true });
    assert.strictEqual((await core.load('AB12')).quelle, 'ls');

    // nichts vorhanden → null; kaputtes JSON → null
    assert.strictEqual(await core.load('ZZZZ'), null);
    env.localStorage.setItem('qp_gs_KAPU', '{kaputt');
    assert.strictEqual(await core.load('KAPU'), null);

    // ohne Code (weder Parameter noch setCode) → null
    ({ env, core } = setup({ protocol: 'http:' }));
    assert.strictEqual(await core.load(), null);

    // offline: nur localStorage, kein fetch
    ({ env, core } = setup({ protocol: 'file:' }, hooks));
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify({ meta: {}, quelle: 'ls' }));
    assert.deepStrictEqual(plain(await core.load('AB12')), { meta: {}, quelle: 'ls', des: true, sanNachDes: true });
    assert.strictEqual(env.fetch.calls.length, 0);
  },

  // 7
  'serialize/deserialize: Set-Feld usedQuestionIds macht Roundtrip Set → Array → Set (save, load, mutate, subscribe)': async () => {
    let { env, core } = setup({ protocol: 'file:' }, { serialize: serSet, deserialize: deserSet });
    core.setCode('AB12');
    const gs = Object.assign(STATE(), { usedQuestionIds: new Set(['q1', 'q2']) });
    await core.save(gs);
    const raw = JSON.parse(env.localStorage.getItem('qp_gs_AB12'));
    assert.deepStrictEqual(raw.usedQuestionIds, ['q1', 'q2'], 'gespeichert als Array');

    const back = await core.load('AB12');
    assert.ok(isSet(back.usedQuestionIds), 'load liefert Set');
    assert.deepStrictEqual([...back.usedQuestionIds], ['q1', 'q2']);

    // mutate: Draft hat ein Set, Ergebnis hat ein Set, localStorage ein Array
    let draftWarSet = false;
    const m = await core.mutate(d => { draftWarSet = isSet(d.usedQuestionIds); d.usedQuestionIds.add('q3'); });
    assert.ok(draftWarSet, 'fn bekommt Set im Draft');
    assert.ok(isSet(m.usedQuestionIds));
    assert.deepStrictEqual([...m.usedQuestionIds], ['q1', 'q2', 'q3']);
    assert.deepStrictEqual(JSON.parse(env.localStorage.getItem('qp_gs_AB12')).usedQuestionIds, ['q1', 'q2', 'q3']);

    // online: POST-Body von save und mutate enthaelt Array
    ({ env, core } = setup({ protocol: 'http:' }, { serialize: serSet, deserialize: deserSet }));
    online(env);
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: Object.assign(STATE(), { usedQuestionIds: ['q1'], _rev: 1 }) });
    env.fetch.on('POST', '?f=qp-game', { status: 200, body: { ok: true, rev: 2 } });
    core.setCode('AB12');
    await core.save(Object.assign(STATE(), { usedQuestionIds: new Set(['q9']) }));
    assert.deepStrictEqual(body(env.fetch.callsTo('POST', '')[0]).usedQuestionIds, ['q9']);
    await core.mutate(d => { d.usedQuestionIds.add('q2'); });
    assert.deepStrictEqual(body(env.fetch.callsTo('POST', '')[1]).usedQuestionIds, ['q1', 'q2']);

    // subscribe: cb bekommt Set
    const got = [];
    core.subscribe('AB12', s => got.push(s));
    await env.flush();
    env.lastEventSource().emitMessage(Object.assign(STATE(), { usedQuestionIds: ['a', 'b'] }));
    assert.strictEqual(got.length, 1);
    assert.ok(isSet(got[0].usedQuestionIds));
  },

  // 8
  'mutate: _baseRev + takenTeams, 409-Retry auf neuem Stand, rev uebernehmen, Abbruch per false, tries, offline': async () => {
    const san = d => Object.assign({}, d, { sauber: true });
    let { env, core } = setup({ protocol: 'http:' }, { sanitize: san });
    online(env);
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: Object.assign(STATE(), { _rev: 7 }) });
    const neuer = Object.assign(STATE(), { takenTeams: [0, 1], _rev: 8 });
    let n = 0;
    env.fetch.on('POST', '?f=qp-game&code=AB12', () => (++n === 1 ? { status: 409, body: neuer } : { status: 200, body: { ok: true, rev: 9 } }));

    const seen = [];
    const res = await core.mutate(d => { seen.push(plain(d.takenTeams)); d.takenTeams.push(2); }, { code: 'ab12' });
    assert.deepStrictEqual(seen, [[0], [0, 1]], 'fn laeuft nach 409 erneut auf dem neuen Stand');
    const posts = env.fetch.callsTo('POST', '');
    assert.strictEqual(posts.length, 2);
    assert.strictEqual(posts[0].url, API + '?f=qp-game&code=AB12');
    assert.strictEqual(posts[0].headers['Content-Type'], 'application/json');
    assert.strictEqual(body(posts[0])._baseRev, 7, '_baseRev = _rev des geladenen Stands');
    assert.deepStrictEqual(body(posts[0]).takenTeams, [0, 2], 'mutate sendet takenTeams');
    assert.strictEqual(body(posts[1])._baseRev, 8, '_baseRev = _rev des 409-Stands');
    assert.deepStrictEqual(body(posts[1]).takenTeams, [0, 1, 2]);
    assert.strictEqual(res._rev, 9, 'Rueckgabe traegt rev aus der Antwort');
    assert.deepStrictEqual(plain(res.takenTeams), [0, 1, 2]);
    assert.strictEqual(res.sauber, true, 'Rueckgabe ist sanitized');
    const ls = JSON.parse(env.localStorage.getItem('qp_gs_AB12'));
    assert.strictEqual(ls._rev, 9);
    assert.deepStrictEqual(ls.takenTeams, [0, 1, 2]);
    assert.ok(!('_baseRev' in ls), 'localStorage ohne _baseRev');

    // Code aus setCode; Stand ohne _rev → _baseRev 0
    ({ env, core } = setup({ protocol: 'http:' }));
    online(env);
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: STATE() });
    env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 200, body: { ok: true, rev: 1 } });
    core.setCode('AB12');
    await core.mutate(d => { d.x = 1; });
    assert.strictEqual(body(env.fetch.callsTo('POST', '')[0])._baseRev, 0);

    // fn gibt false → null, kein POST
    env.fetch.calls.length = 0;
    assert.strictEqual(await core.mutate(() => false), null);
    assert.strictEqual(env.fetch.callsTo('POST', '').length, 0);

    // dauerhafte Konflikte: genau `tries` POSTs, dann null; tries undefined → 6 (Wrapper aus 4.6 reicht undefined durch)
    env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 409, body: Object.assign(STATE(), { _rev: 50 }) });
    env.fetch.calls.length = 0;
    assert.strictEqual(await core.mutate(d => { d.y = 1; }, { tries: 3 }), null);
    assert.strictEqual(env.fetch.callsTo('POST', '').length, 3);
    env.fetch.calls.length = 0;
    assert.strictEqual(await core.mutate(d => { d.y = 1; }, { code: 'AB12', tries: undefined }), null);
    assert.strictEqual(env.fetch.callsTo('POST', '').length, 6, 'Standard tries = 6');

    // 409 ohne meta, sonstiger HTTP-Fehler, Netzfehler → null (genau ein POST)
    for (const resp of [{ status: 409, body: { error: 'x' } }, { status: 500, body: '' }, { throw: true }]) {
      env.fetch.on('POST', '?f=qp-game&code=AB12', resp);
      env.fetch.calls.length = 0;
      assert.strictEqual(await core.mutate(d => { d.z = 1; }), null);
      assert.strictEqual(env.fetch.callsTo('POST', '').length, 1);
    }

    // kein Stand vorhanden → null, fn nicht aufgerufen
    let called = false;
    assert.strictEqual(await core.mutate(() => { called = true; }, { code: 'NONE' }), null);
    assert.strictEqual(called, false);

    // offline: localStorage geschrieben, Draft zurueck, kein fetch
    ({ env, core } = setup({ protocol: 'file:' }));
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify(STATE()));
    const off = await core.mutate(d => { d.takenTeams.push(1); }, { code: 'AB12' });
    assert.deepStrictEqual(plain(off.takenTeams), [0, 1]);
    assert.deepStrictEqual(JSON.parse(env.localStorage.getItem('qp_gs_AB12')).takenTeams, [0, 1]);
    assert.strictEqual(env.fetch.calls.length, 0);
  },

  // 9
  'viewerFilter: GET-, SSE-, Poll- und mutate-URL tragen &playerId, sonst nie': async () => {
    let { env, core } = setup({ protocol: 'http:' }, { apiPrefix: 'jo-', lsKey: c => 'jo_gs_' + c, lsScanPrefix: 'jo_gs_', viewerFilter: true });
    online(env, 'jo-');
    env.fetch.on('GET', '?f=jo-game&code=AB12', { status: 200, body: Object.assign(STATE(), { _rev: 1 }) });
    env.fetch.on('POST', '?f=jo-game&code=AB12', { status: 200, body: { ok: true, rev: 2 } });
    env.fetch.on('GET', '?f=jo-games', { status: 200, body: {} });
    env.fetch.on('DELETE', '?f=jo-game', { status: 200, body: '' });
    core.setCode('AB12');
    core.setViewerId('p1');

    await core.load('AB12');
    assert.strictEqual(env.fetch.callsTo('GET', '?f=jo-game&')[0].url, API + '?f=jo-game&code=AB12&playerId=p1');
    await core.mutate(d => { d.x = 1; });
    assert.strictEqual(env.fetch.callsTo('POST', '')[0].url, API + '?f=jo-game&code=AB12&playerId=p1');
    const sub = core.subscribe('AB12', () => {});
    await env.flush();
    assert.strictEqual(env.lastEventSource().url, API + '?f=jo-sse&code=AB12&playerId=p1');
    env.fetch.calls.length = 0;
    env.lastEventSource().emitError();
    await env.flush();
    assert.strictEqual(env.fetch.callsTo('GET', '')[0].url, API + '?f=jo-game&code=AB12&playerId=p1', 'Polling-GET mit playerId');
    sub.unsubscribe();

    // Plain-save, Registry und DELETE ohne playerId (wie JoStorage)
    env.fetch.calls.length = 0;
    await core.save(STATE());
    await core.loadGamesRegistry();
    await core.deleteGame('AB12');
    env.fetch.calls.forEach(c => assert.ok(!c.url.includes('playerId'), 'ohne playerId: ' + c.method + ' ' + c.url));

    // Id wird URL-kodiert; setViewerId(null) entfernt den Parameter
    core.setViewerId('a b&c');
    env.fetch.calls.length = 0;
    await core.load('AB12');
    assert.strictEqual(env.fetch.calls[0].url, API + '?f=jo-game&code=AB12&playerId=a%20b%26c');
    core.setViewerId(null);
    env.fetch.calls.length = 0;
    await core.load('AB12');
    assert.strictEqual(env.fetch.calls[0].url, API + '?f=jo-game&code=AB12');

    // viewerFilter:false → setViewerId wirkungslos
    ({ env, core } = setup({ protocol: 'http:' }));
    online(env);
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: Object.assign(STATE(), { _rev: 1 }) });
    env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 200, body: { ok: true, rev: 2 } });
    core.setCode('AB12');
    core.setViewerId('p1');
    await core.load('AB12');
    await core.mutate(d => { d.x = 1; });
    await core.save(STATE());
    const s2 = core.subscribe('AB12', () => {});
    await env.flush();
    env.lastEventSource().emitError();
    await env.flush();
    s2.unsubscribe();
    assert.ok(env.fetch.calls.length >= 4);
    env.fetch.calls.forEach(c => assert.ok(!c.url.includes('playerId'), 'viewerFilter:false: ' + c.url));
    env.eventSources.forEach(es => assert.ok(!es.url.includes('playerId'), 'SSE ohne playerId'));
  },

  // 10
  'loadGamesRegistry: Serverantwort durchgereicht, sonst localStorage-Scan ueber lsScanPrefix': async () => {
    const reg = { AB12: { title: 'X', status: 'playing', createdAt: '2026-01-01', updatedAt: '2026-01-02' } };
    let { env, core } = setup({ protocol: 'http:' });
    online(env);
    env.fetch.on('GET', '?f=qp-games', { status: 200, body: reg });
    assert.deepStrictEqual(plain(await core.loadGamesRegistry()), reg);
    assert.strictEqual(env.fetch.callsTo('GET', 'games')[0].url, API + '?f=qp-games');

    const fill = e => {
      e.localStorage.setItem('qp_gs_AB12', JSON.stringify({ meta: { title: 'Mein Spiel', createdAt: '2026-12-01T10:00:00Z' }, phase: 'playing' }));
      e.localStorage.setItem('qp_gs_CD34', JSON.stringify({ meta: {} }));
      e.localStorage.setItem('qp_gs_NOMT', JSON.stringify({ phase: 'playing' }));   // ohne meta → ignoriert
      e.localStorage.setItem('qp_gs_KAPU', '{kaputt');                              // kaputt → ignoriert
      e.localStorage.setItem('ls_gs_EF56', JSON.stringify({ meta: { title: 'fremd' } })); // anderes Praefix
      e.localStorage.setItem('qp_myteam_AB12', '1');
    };
    const expected = {
      AB12: { title: 'Mein Spiel', status: 'playing', updatedAt: '2026-12-01T10:00:00Z' },
      CD34: { title: 'QuizPfad', status: 'setup', updatedAt: '' },
    };

    // Server liefert Fehler → Scan
    env.fetch.on('GET', '?f=qp-games', { status: 500, body: '' });
    fill(env);
    assert.deepStrictEqual(plain(await core.loadGamesRegistry()), expected);
    // Netzfehler → Scan
    env.fetch.on('GET', '?f=qp-games', { throw: true });
    assert.deepStrictEqual(plain(await core.loadGamesRegistry()), expected);

    // offline → Scan ohne fetch
    ({ env, core } = setup({ protocol: 'file:' }));
    fill(env);
    assert.deepStrictEqual(plain(await core.loadGamesRegistry()), expected);
    assert.strictEqual(env.fetch.calls.length, 0);
  },

  // 11
  'deleteGame: localStorage-Eintrag weg, DELETE mit X-Admin-Key': async () => {
    let { env, core } = setup({ protocol: 'http:' });
    online(env);
    env.fetch.on('DELETE', '?f=qp-game&code=AB12', { status: 200, body: '' });
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify(STATE()));
    env.localStorage.setItem('qp_gs_CD34', JSON.stringify(STATE()));
    await core.deleteGame('ab12');
    assert.strictEqual(env.localStorage.getItem('qp_gs_AB12'), null);
    assert.ok(env.localStorage.getItem('qp_gs_CD34'), 'andere Spiele bleiben');
    const del = env.fetch.callsTo('DELETE', '');
    assert.strictEqual(del.length, 1);
    assert.strictEqual(del[0].url, API + '?f=qp-game&code=AB12');
    assert.strictEqual(del[0].headers['X-Admin-Key'], 'LP-Spiele-2026');

    // Netzfehler wird geschluckt
    env.fetch.on('DELETE', '?f=qp-game', { throw: true });
    await core.deleteGame('CD34');
    assert.strictEqual(env.localStorage.getItem('qp_gs_CD34'), null);

    // offline: nur localStorage, kein fetch
    ({ env, core } = setup({ protocol: 'file:' }));
    env.localStorage.setItem('qp_gs_AB12', '{}');
    await core.deleteGame('AB12');
    assert.strictEqual(env.localStorage.getItem('qp_gs_AB12'), null);
    assert.strictEqual(env.fetch.calls.length, 0);
  },

  // 12
  'subscribe: SSE, Dedup, Polling nach Fehler, SSE-Retry, reconnect, localStorage-Poll, unsubscribe': async () => {
    const san = d => Object.assign({}, d, { sauber: true });
    let { env, core } = setup({ protocol: 'http:' }, { pollMs: 500, sseRetryMs: 3000, sanitize: san });
    online(env);
    let pollBody = Object.assign(STATE(), { n: 1 });
    env.fetch.on('GET', '?f=qp-game&code=AB12', () => ({ status: 200, body: pollBody }));
    const got = [];
    let sub = core.subscribe('ab12', s => got.push(plain(s)));
    await env.flush();

    // SSE-URL
    assert.strictEqual(env.eventSources.length, 1);
    const es1 = env.lastEventSource();
    assert.strictEqual(es1.url, API + '?f=qp-sse&code=AB12');

    // Dedup: gleicher Inhalt zweimal → cb einmal; ohne meta → ignoriert; neuer Inhalt → cb
    es1.emitMessage(Object.assign(STATE(), { n: 1 }));
    es1.emitMessage(Object.assign(STATE(), { n: 1 }));
    es1.emitMessage({ kein: 'meta' });
    assert.strictEqual(got.length, 1);
    assert.strictEqual(got[0].sauber, true, 'cb bekommt sanitize(deserialize(d))');
    es1.emitMessage(Object.assign(STATE(), { n: 2 }));
    assert.strictEqual(got.length, 2);

    // reconnect → alte EventSource zu, nach 500 ms neue
    es1.emitReconnect();
    assert.strictEqual(es1.closed, true);
    await env.advance(499);
    assert.strictEqual(env.eventSources.length, 1, 'nicht vor 500 ms');
    await env.advance(1);
    assert.strictEqual(env.eventSources.length, 2);
    const es2 = env.lastEventSource();
    assert.strictEqual(es2.url, API + '?f=qp-sse&code=AB12');

    // error → sofort ein Poll-GET, dann alle pollMs; Dedup gilt auch hier
    env.fetch.calls.length = 0;
    pollBody = Object.assign(STATE(), { n: 2 });        // gleicher Inhalt wie letzte SSE-Nachricht
    es2.emitError();
    assert.strictEqual(es2.closed, true);
    await env.flush();
    const gets = () => env.fetch.callsTo('GET', '?f=qp-game&code=AB12').length;
    assert.strictEqual(gets(), 1, 'sofortiger Poll');
    assert.strictEqual(env.fetch.callsTo('GET', '?f=qp-game&code=AB12')[0].url, API + '?f=qp-game&code=AB12');
    assert.strictEqual(got.length, 2, 'gleicher Inhalt per Poll → kein cb');
    pollBody = Object.assign(STATE(), { n: 3 });
    await env.advance(499);
    assert.strictEqual(gets(), 1);
    await env.advance(1);
    assert.strictEqual(gets(), 2, 'Poll nach pollMs');
    assert.strictEqual(got.length, 3);
    assert.strictEqual(got[2].n, 3);
    await env.advance(500);
    assert.strictEqual(gets(), 3);
    assert.strictEqual(got.length, 3, 'unveraendert → kein cb');

    // nach sseRetryMs (ab Fehler) neue EventSource, Polling endet
    assert.strictEqual(env.eventSources.length, 2);
    await env.advance(1999);                               // t = 2999 seit Fehler
    assert.strictEqual(env.eventSources.length, 2, 'nicht vor sseRetryMs');
    await env.advance(1);                                  // t = 3000
    assert.strictEqual(env.eventSources.length, 3, 'SSE-Retry nach sseRetryMs');
    const es3 = env.lastEventSource();
    assert.strictEqual(es3.url, API + '?f=qp-sse&code=AB12');
    const nachRetry = gets();
    await env.advance(5000);
    assert.strictEqual(gets(), nachRetry, 'kein Polling mehr nach SSE-Retry');

    // unsubscribe → EventSource zu, keine cb, keine Timer/Intervalle, kein fetch
    es3.emitError();                                       // wieder im Polling
    await env.flush();
    sub.unsubscribe();
    assert.strictEqual(es3.closed, true);
    assert.strictEqual(env.timers.pending(), 0, 'direkt nach unsubscribe keine Timer (Poll-Intervall und SSE-Retry beendet)');
    const nCb = got.length, nFetch = env.fetch.calls.length, nEs = env.eventSources.length;
    pollBody = Object.assign(STATE(), { n: 99 });
    await env.advance(60000);
    assert.strictEqual(got.length, nCb, 'kein cb nach unsubscribe');
    assert.strictEqual(env.fetch.calls.length, nFetch, 'kein fetch nach unsubscribe');
    assert.strictEqual(env.eventSources.length, nEs, 'keine neue EventSource nach unsubscribe');
    assert.strictEqual(env.timers.pending(), 0, 'keine laufenden Timer/Intervalle');

    // laufender Poll-Request, der erst nach unsubscribe antwortet → kein cb
    ({ env, core } = setup({ protocol: 'http:' }, { pollMs: 500 }));
    online(env);
    let release;
    env.fetch.on('GET', '?f=qp-game&code=AB12', () => new Promise(r => { release = () => r({ status: 200, body: Object.assign(STATE(), { n: 5 }) }); }));
    const got2 = [];
    sub = core.subscribe('AB12', s => got2.push(s));
    await env.flush();
    env.lastEventSource().emitError();
    await env.flush();
    assert.strictEqual(typeof release, 'function', 'Poll-Request laeuft');
    sub.unsubscribe();
    release();
    await env.flush();
    assert.strictEqual(got2.length, 0, 'verspaetete Antwort nach unsubscribe → kein cb');

    // unsubscribe sofort (vor Ende von checkServer) → nie eine EventSource
    ({ env, core } = setup({ protocol: 'http:' }));
    online(env);
    core.subscribe('AB12', () => {}).unsubscribe();
    await env.flush();
    await env.advance(20000);
    assert.strictEqual(env.eventSources.length, 0);

    // unsubscribe waehrend der 500-ms-Wartezeit nach reconnect → keine neue EventSource
    ({ env, core } = setup({ protocol: 'http:' }));
    online(env);
    sub = core.subscribe('AB12', () => {});
    await env.flush();
    env.lastEventSource().emitReconnect();
    sub.unsubscribe();
    await env.advance(1000);
    assert.strictEqual(env.eventSources.length, 1);

    // Standardwerte: pollMs 1000, sseRetryMs 10000
    ({ env, core } = setup({ protocol: 'http:' }));
    online(env);
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: STATE() });
    sub = core.subscribe('AB12', () => {});
    await env.flush();
    env.lastEventSource().emitError();
    await env.flush();
    const g = () => env.fetch.callsTo('GET', '?f=qp-game&code=AB12').length;
    assert.strictEqual(g(), 1);
    await env.advance(999);
    assert.strictEqual(g(), 1, 'Standard-pollMs = 1000');
    await env.advance(1);
    assert.strictEqual(g(), 2);
    await env.advance(8999);                               // t = 9999
    assert.strictEqual(env.eventSources.length, 1, 'Standard-sseRetryMs = 10000');
    await env.advance(1);
    assert.strictEqual(env.eventSources.length, 2);
    sub.unsubscribe();

    // offline: localStorage-Poll alle 500 ms, nur bei Aenderung, kein fetch/EventSource
    ({ env, core } = setup({ protocol: 'file:' }, { pollMs: 2000, sanitize: san }));
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { n: 1 })));
    const got3 = [];
    sub = core.subscribe('AB12', s => got3.push(plain(s)));
    await env.flush();
    await env.advance(499);
    assert.strictEqual(got3.length, 0);
    await env.advance(1);
    assert.strictEqual(got3.length, 1, 'erster localStorage-Poll nach 500 ms');
    assert.strictEqual(got3[0].sauber, true);
    await env.advance(500);
    assert.strictEqual(got3.length, 1, 'unveraendert → kein cb');
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { n: 2 })));
    await env.advance(500);
    assert.strictEqual(got3.length, 2);
    assert.strictEqual(got3[1].n, 2);
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify({ kein: 'meta' }));
    await env.advance(500);
    assert.strictEqual(got3.length, 2, 'ohne meta → kein cb');
    assert.strictEqual(env.fetch.calls.length, 0);
    assert.strictEqual(env.eventSources.length, 0);
    sub.unsubscribe();
    assert.strictEqual(env.timers.pending(), 0, 'direkt nach unsubscribe kein localStorage-Poll');
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { n: 3 })));
    await env.advance(5000);
    assert.strictEqual(got3.length, 2, 'kein cb nach unsubscribe');
    assert.strictEqual(env.timers.pending(), 0, 'Intervall beendet');
  },

  // ---- AP-1.fix1 (Review Phase 1: M2, G8) ----------------------------------
  'subscribe: sseRetryMs 0 → nach SSE-Fehler dauerhaft Polling, nie wieder SSE': async () => {
    const { env, core } = setup({ protocol: 'http:' }, { pollMs: 1000, sseRetryMs: 0 });
    online(env);
    let n = 1;
    env.fetch.on('GET', '?f=qp-game&code=AB12', () => ({ status: 200, body: Object.assign(STATE(), { n }) }));
    const got = [];
    const sub = core.subscribe('AB12', s => got.push(plain(s)));
    await env.flush();
    assert.strictEqual(env.eventSources.length, 1);
    env.lastEventSource().emitError();
    await env.flush();
    const gets = () => env.fetch.callsTo('GET', '?f=qp-game&code=AB12').length;
    assert.strictEqual(gets(), 1, 'sofortiger Poll');
    assert.strictEqual(got.length, 1);
    await env.advance(60000);                              // weit ueber den Standard-Retry (10000)
    assert.strictEqual(env.eventSources.length, 1, 'keine neue EventSource');
    assert.strictEqual(gets(), 61, 'Polling laeuft weiter (jede Sekunde)');
    n = 2;
    await env.advance(1000);
    assert.strictEqual(got.length, 2, 'Aenderung per Poll → cb');
    assert.strictEqual(env.timers.pending(), 1, 'nur das Poll-Intervall, kein Retry-Timer');
    sub.unsubscribe();
    assert.strictEqual(env.timers.pending(), 0);
    await env.advance(5000);
    assert.strictEqual(gets(), 62, 'kein Poll nach unsubscribe');
  },

  'subscribe: sseRetryMs ohne Angabe bzw. ungueltig → Standard 10000 (0 nur, wenn ausdruecklich 0)': async () => {
    for (const v of [undefined, null, -5, 'x']) {
      const { env, core } = setup({ protocol: 'http:' }, { sseRetryMs: v });
      online(env);
      env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: STATE() });
      const sub = core.subscribe('AB12', () => {});
      await env.flush();
      env.lastEventSource().emitError();
      await env.flush();
      await env.advance(9999);
      assert.strictEqual(env.eventSources.length, 1, 'sseRetryMs=' + v + ': nicht vor 10000');
      await env.advance(1);
      assert.strictEqual(env.eventSources.length, 2, 'sseRetryMs=' + v + ': Retry nach 10000');
      sub.unsubscribe();
    }
  },

  'subscribe: Poll-Body, der erst nach unsubscribe eintrifft, loest kein cb aus (stopped-Pruefung in emit)': async () => {
    const { env, core } = setup({ protocol: 'http:' }, { pollMs: 500 });
    online(env);
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: Object.assign(STATE(), { n: 7 }) });
    // Antwort-Kopf kommt sofort (r.ok), der Body (r.text()) erst nach unsubscribe
    const orig = env.ctx.fetch;
    let releaseText = null;
    env.ctx.fetch = async (u, o) => {
      const r = await orig(u, o);
      if (!(o && o.method) && String(u).includes('f=qp-game&code=AB12')) {
        const text = await r.text();
        return Object.assign({}, r, { text: () => new Promise(res => { releaseText = () => res(text); }) });
      }
      return r;
    };
    const got = [];
    const sub = core.subscribe('AB12', s => got.push(s));
    await env.flush();
    env.lastEventSource().emitError();
    await env.flush();
    assert.strictEqual(typeof releaseText, 'function', 'Poll wartet auf den Body');
    sub.unsubscribe();
    releaseText();
    await env.flush();
    assert.strictEqual(got.length, 0, 'verspaeteter Body nach unsubscribe → kein cb');
  },

  'checkServer: negatives Ergebnis gilt 15 s, danach neue HEAD-Pruefung': async () => {
    const { env, core } = setup({ protocol: 'http:' });
    let now = 1000000;
    env.ctx.__jetzt = () => now;
    env.run('Date.now = function () { return __jetzt(); };');   // nur im vm-Kontext
    env.fetch.on('HEAD', '?f=qp-game&code=PING', { throw: true });
    const heads = () => env.fetch.callsTo('HEAD', 'PING').length;
    assert.strictEqual(await core.checkServer(), false);
    assert.strictEqual(heads(), 1);
    now += 14999;
    assert.strictEqual(await core.checkServer(), false, 'innerhalb 15 s gecacht');
    assert.strictEqual(heads(), 1, 'kein zweites HEAD vor 15 s');
    online(env);                                           // Server wieder da
    assert.strictEqual(await core.checkServer(), false, 'auch mit erreichbarem Server noch gecacht');
    assert.strictEqual(heads(), 1);
    now += 1;                                              // 15 s seit dem Fehlschlag
    assert.strictEqual(await core.checkServer(), true, 'nach 15 s neu geprueft');
    assert.strictEqual(heads(), 2);
    now += 3600000;
    assert.strictEqual(await core.checkServer(), true, 'positives Ergebnis dauerhaft');
    assert.strictEqual(heads(), 2);
  },

  // 13
  'apiBase als Funktion wird bei jedem Aufruf neu ausgewertet': async () => {
    let base = 'A/api.php';
    const { env, core } = setup({ protocol: 'http:' }, { apiBase: () => base });
    env.fetch.on('HEAD', 'code=PING', { status: 200 });
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: STATE() });
    env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 200, body: { ok: true, rev: 1 } });
    env.fetch.on('GET', '?f=qp-games', { status: 200, body: {} });
    env.fetch.on('DELETE', '?f=qp-game', { status: 200, body: '' });
    core.setCode('AB12');

    await core.checkServer();
    assert.strictEqual(env.fetch.calls[0].url, 'A/api.php?f=qp-game&code=PING');
    base = 'B/api.php';
    await core.load('AB12');
    assert.strictEqual(env.fetch.calls[env.fetch.calls.length - 1].url, 'B/api.php?f=qp-game&code=AB12');
    base = 'C/api.php';
    await core.save(STATE());
    assert.strictEqual(env.fetch.callsTo('POST', '')[0].url, 'C/api.php?f=qp-game&code=AB12');
    base = 'D/api.php';
    await core.loadGamesRegistry();
    assert.strictEqual(env.fetch.callsTo('GET', 'games')[0].url, 'D/api.php?f=qp-games');
    base = 'E/api.php';
    await core.mutate(d => { d.x = 1; });
    assert.strictEqual(env.fetch.callsTo('POST', '')[1].url, 'E/api.php?f=qp-game&code=AB12');
    base = 'F/api.php';
    const sub = core.subscribe('AB12', () => {});
    await env.flush();
    assert.strictEqual(env.lastEventSource().url, 'F/api.php?f=qp-sse&code=AB12');
    base = 'G/api.php';
    env.lastEventSource().emitReconnect();
    await env.advance(500);
    assert.strictEqual(env.lastEventSource().url, 'G/api.php?f=qp-sse&code=AB12', 'auch beim Neuaufbau');
    sub.unsubscribe();
    base = 'H/api.php';
    await core.deleteGame('AB12');
    assert.strictEqual(env.fetch.callsTo('DELETE', '')[0].url, 'H/api.php?f=qp-game&code=AB12');

    // apiBase als String bzw. Standard '../api.php'
    const s = setup({ protocol: 'http:' }, { apiBase: './api.php' });
    s.env.fetch.on('HEAD', 'code=PING', { status: 200 });
    await s.core.checkServer();
    assert.strictEqual(s.env.fetch.calls[0].url, './api.php?f=qp-game&code=PING');
  },

  // 14 (Zusatz, AP-1.3 Vorgehen 2)
  'gsCreateStorage prueft Pflichtfelder apiPrefix (String) und lsKey (Funktion)': async () => {
    const env = createEnv({ protocol: 'http:' });
    env.load('js/game-session.js');
    const mk = cfg => () => env.ctx.gsCreateStorage(cfg);
    assert.throws(mk({ lsKey: c => 'x_' + c }), /gsCreateStorage/);
    assert.throws(mk({ apiPrefix: 5, lsKey: c => 'x_' + c }), /gsCreateStorage/);
    assert.throws(mk({ apiPrefix: 'x-' }), /gsCreateStorage/);
    assert.throws(mk({ apiPrefix: 'x-', lsKey: 'x_' }), /gsCreateStorage/);
    assert.doesNotThrow(mk({ apiPrefix: '', lsKey: c => 'rq_gamestate_' + c }));
  },
  // ── AP-7.2 (Sammelliste N21, N18, Helfer) ──
  'N21: Viewer-Id wird waehrend mutate geloescht → GET, POST und Retry tragen dieselbe Id': async () => {
    const { env, core } = setup(undefined, { viewerFilter: true });
    online(env);
    let n = 0;
    env.fetch.on('GET', '?f=qp-game&code=AB12', { status: 200, body: Object.assign(STATE(), { _rev: 1 }) });
    env.fetch.on('POST', '?f=qp-game&code=AB12', () => {
      core.setViewerId(null);                            // Kick/forget mitten im Schreibvorgang
      return ++n === 1 ? { status: 409, body: Object.assign(STATE(), { _rev: 2 }) } : { status: 200, body: { ok: true, rev: 3 } };
    });
    core.setViewerId('p-1');
    assert.ok(await core.mutate(d => { d.x = 1; }, { code: 'AB12' }));
    const urls = env.fetch.calls.filter(c => c.method !== 'HEAD').map(c => c.method + (c.url.includes('&playerId=p-1') ? '+id' : '-id'));
    assert.deepStrictEqual(urls, ['GET+id', 'POST+id', 'POST+id']);
    // danach gilt die neue (leere) Id
    env.fetch.calls.length = 0;
    await core.load('AB12');
    assert.ok(!env.fetch.calls[0].url.includes('playerId'), 'naechster load ohne Id');
  },

  'N21: Id in fn bzw. beim ersten Laden geloescht → POST trotzdem mit der Anfangs-Id': async () => {
    for (const when of ['get', 'fn']) {
      const { env, core } = setup(undefined, { viewerFilter: true });
      online(env);
      env.fetch.on('GET', '?f=qp-game&code=AB12', () => { if (when === 'get') core.setViewerId(null); return { status: 200, body: STATE() }; });
      env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 200, body: { ok: true, rev: 1 } });
      core.setViewerId('p-1');
      await core.mutate(() => { if (when === 'fn') core.setViewerId(null); }, { code: 'AB12' });
      assert.ok(env.fetch.callsTo('POST', '&playerId=p-1').length === 1, when);
    }
  },

  'N21: ohne Viewer-Id zu Beginn (Lehrkraft) bleiben GET und POST ohne playerId, auch wenn spaeter eine gesetzt wird': async () => {
    const { env, core } = setup(undefined, { viewerFilter: true });
    online(env);
    env.fetch.on('GET', '?f=qp-game&code=AB12', () => { core.setViewerId('p-9'); return { status: 200, body: STATE() }; });
    env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 200, body: { ok: true, rev: 1 } });
    assert.ok(await core.mutate(() => {}, { code: 'AB12' }));
    assert.strictEqual(env.fetch.callsTo('*', 'playerId').length, 0);
  },

  'N18: save ohne Server uebernimmt takenTeams aus dem gespeicherten Stand': async () => {
    const { env, core } = setup({ protocol: 'file:' });
    const stored = () => JSON.parse(env.localStorage.getItem('qp_gs_AB12'));
    core.setCode('AB12');
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { takenTeams: [0, 1] })));   // Beitritt in anderem Fenster
    const old = STATE();                                   // Lehrkraft kennt nur [0]
    old.round = 2;
    await core.save(old);
    assert.deepStrictEqual(stored().takenTeams, [0, 1], 'Beitritt bleibt');
    assert.strictEqual(stored().round, 2, 'uebriger Stand gespeichert');
    assert.deepStrictEqual(old.takenTeams, [0], 'uebergebener Stand unveraendert');
    const none = STATE(); delete none.takenTeams;
    await core.save(none);
    assert.deepStrictEqual(stored().takenTeams, [0, 1], 'fehlendes Feld wie beim Server ergaenzt');
    await core.save(Object.assign(STATE(), { takenTeams: [] }), { withTakenTeams: true });
    assert.deepStrictEqual(stored().takenTeams, [], 'Start/Reset schreibt das Feld');
    // kein Array gespeichert → wie bisher
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify({ meta: {} }));
    await core.save(STATE());
    assert.deepStrictEqual(stored().takenTeams, [0]);
    env.localStorage.setItem('qp_gs_AB12', '{kaputt');
    await core.save(STATE());
    assert.deepStrictEqual(stored().takenTeams, [0]);
  },

  'N18: Server nicht erreichbar (http:) → ebenso; Beitritt waehrend der Serverpruefung bleibt erhalten': async () => {
    const { env, core } = setup();
    const stored = () => JSON.parse(env.localStorage.getItem('qp_gs_AB12'));
    core.setCode('AB12');
    env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { takenTeams: [0, 1] })));
    let late = false;
    env.fetch.on('HEAD', 'PING', () => {
      if (late) env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { takenTeams: [0, 1, 2] })));
      return { throw: true };
    });
    await core.save(STATE());
    assert.deepStrictEqual(stored().takenTeams, [0, 1]);
    const b = setup();
    b.core.setCode('AB12');
    b.env.localStorage.setItem('qp_gs_AB12', JSON.stringify(STATE()));
    b.env.fetch.on('HEAD', 'PING', () => {
      b.env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { takenTeams: [0, 2] })));
      return { throw: true };
    });
    await b.core.save(STATE());
    assert.deepStrictEqual(JSON.parse(b.env.localStorage.getItem('qp_gs_AB12')).takenTeams, [0, 2]);
  },

  'N18: stripTakenTeams:false und erreichbarer Server bleiben wie bisher (Stand voll in localStorage)': async () => {
    const a = setup({ protocol: 'file:' }, { stripTakenTeams: false });
    a.core.setCode('AB12');
    a.env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { takenTeams: [0, 1] })));
    await a.core.save(STATE());
    assert.deepStrictEqual(JSON.parse(a.env.localStorage.getItem('qp_gs_AB12')).takenTeams, [0]);
    const b = setup();
    online(b.env);
    b.env.fetch.on('POST', '?f=qp-game&code=AB12', { status: 200, body: { ok: true, rev: 1 } });
    b.core.setCode('AB12');
    b.env.localStorage.setItem('qp_gs_AB12', JSON.stringify(Object.assign(STATE(), { takenTeams: [0, 1] })));
    await b.core.save(STATE());
    assert.deepStrictEqual(JSON.parse(b.env.localStorage.getItem('qp_gs_AB12')).takenTeams, [0]);
    assert.ok(!('takenTeams' in body(b.env.fetch.callsTo('POST', 'qp-game')[0])));
  },

  'gsSafeId: nur [A-Za-z0-9_-]{1,64}, sonst leerer String': async () => {
    const { gsSafeId } = setup().env.ctx;
    assert.strictEqual(typeof gsSafeId, 'function');
    ['p-mb1x2y3z-a1b2c3d4', 'p-mb1x2y3z-', 'cat_1', 'A', 'x'.repeat(64)].forEach(v => assert.strictEqual(gsSafeId(v), v));
    assert.strictEqual(gsSafeId(1766000000000), '1766000000000', 'Zahl (Risiko-Team-Id)');
    ["p-1');alert(1)//", '', ' p-1', 'p-1\n', '*', 'ä', 'x'.repeat(65), null, undefined, {}, ['p-1'], true, NaN, 1.5]
      .forEach(v => assert.strictEqual(gsSafeId(v), '', String(v)));
  },

  'gsSafeNum: endliche Zahl, sonst Ersatzwert; null bleibt null': async () => {
    const { gsSafeNum } = setup().env.ctx;
    assert.strictEqual(typeof gsSafeNum, 'function');
    [0, -5, 1.5, 1766000000000].forEach(v => assert.strictEqual(gsSafeNum(v, 7), v));
    assert.strictEqual(gsSafeNum('42', 7), 42, 'Zahl als Text');
    ['<b>', '', ' ', '1<b>', NaN, Infinity, undefined, {}, [], [5], true].forEach(v => assert.strictEqual(gsSafeNum(v, 7), 7, String(v)));
    assert.strictEqual(gsSafeNum(null, 7), null);
    assert.strictEqual(gsSafeNum('x', null), null);
    assert.strictEqual(gsSafeNum('x'), 0, 'ohne Ersatzwert 0');
  },
};
