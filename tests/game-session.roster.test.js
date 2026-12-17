'use strict';
// Kern-Tests fuer gsCreateRoster (js/game-session.js) – Vertrag nach
// PLAN-spielverwaltung.md Abschnitt 4.5 / AP-4.1. Vorbilder: getOrCreatePlayerId,
// enterCode, submitName, onRemoteUpdate/handleKicked in just-one/js/play.js
// (Pendants insider/, hochstapler/) und kickPlayer in just-one/js/game.js.
// Diese Tests sind die Spezifikation – nicht abaendern, damit sie bestehen.
//
// Vertrag (Auslegung von 4.5):
//   gsCreateRoster({ storage, idKey, turnOrder = true, onJoin(draft,id,name), onKick(draft,id) })
//   playerId(code)     vorhandene oder neue Id unter idKey(code); Format wie heute
//                      'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 8)
//   saved(code)        gespeicherte Id oder null (legt NICHTS an)
//   join(code, name)   setViewerId(Id) VOR dem Laden; storage.mutate → players[] += {id,name,joinedAt}
//                      (nur wenn noch nicht dabei; Re-Join speichert nichts, Rueckgabe = geladener Stand);
//                      onJoin nur beim Neueintrag; Rueckgabe Stand | null
//   kick(code, id)     mutate → players[] -= id; turnOrder[] -= id + currentTurnIdx klemmen
//                      (turnOrder:false → turnOrder unberuehrt); danach onKick; Stand | null
//   reconnect(code,gs) gespeicherte Id in gs.players → Id (setViewerId), sonst Schluessel
//                      loeschen, setViewerId(null) → null
//   isKicked(gs, id)   Array.isArray(gs.players) && eigene Id fehlt; id Standard = eigene Id.
//                      Rev-Grenze (Hinweis AP-3.fix1): Stand mit _rev kleiner als die _rev
//                      des eigenen join/reconnect → KEIN Kick. Stand ohne _rev → wie bisher.
//   forget(code)       Schluessel loeschen, eigene Id + Grenze vergessen, setViewerId(null)
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

const plain = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const body = call => JSON.parse(call.body);
const KEY = 'jo_playerId_AB12';
const ID_RE = /^p-[0-9a-z]+-[0-9a-z]{1,8}$/;

const GAME = extra => Object.assign({
  meta: { gameCode: 'AB12', title: 'Just One' }, phase: 'setup',
  players: [{ id: 'p-a', name: 'Anna', joinedAt: '2026-12-16T10:00:00.000Z' }],
  turnOrder: [], _rev: 1,
}, extra || {});

// Server-Simulation mit Revisionspruefung (wie api.php: _baseRev ≠ rev → 409 + aktueller Stand)
function fakeServer(initial) {
  const srv = { state: JSON.parse(JSON.stringify(initial)), posts: 0, fail: false };
  srv.attach = env => {
    env.fetch.on('HEAD', '?f=jo-game&code=PING', { status: 200 });
    env.fetch.on('GET', '?f=jo-game&code=AB12', () => ({ status: 200, body: JSON.parse(JSON.stringify(srv.state)) }));
    env.fetch.on('POST', '?f=jo-game&code=AB12', call => {
      srv.posts++;
      if (srv.fail) return { status: 500, body: { error: 'write error' } };
      const b = body(call);
      if ((b._baseRev || 0) !== (srv.state._rev || 0)) return { status: 409, body: JSON.parse(JSON.stringify(srv.state)) };
      delete b._baseRev;
      b._rev = (srv.state._rev || 0) + 1;
      srv.state = b;
      return { status: 200, body: { ok: true, rev: b._rev } };
    });
  };
  return srv;
}

function setup(opts) {
  opts = opts || {};
  const env = createEnv({ protocol: opts.protocol || 'http:' });
  env.load('js/game-session.js');
  assert.strictEqual(typeof env.ctx.gsCreateRoster, 'function', 'gsCreateRoster muss global sein');
  const storage = env.ctx.gsCreateStorage({ apiPrefix: 'jo-', lsKey: c => 'jo_gs_' + c, lsScanPrefix: 'jo_gs_', viewerFilter: true });
  const roster = env.ctx.gsCreateRoster(Object.assign({ storage, idKey: c => 'jo_playerId_' + c }, opts.cfg || {}));
  return { env, storage, roster };
}
const posts = env => env.fetch.callsTo('POST', '?f=jo-game');
const gets = env => env.fetch.callsTo('GET', '?f=jo-game');

module.exports = {
  'Pflichtfelder storage/idKey fehlen → Fehler mit gsCreateRoster': async () => {
    const env = createEnv({ protocol: 'http:' });
    env.load('js/game-session.js');
    assert.strictEqual(typeof env.ctx.gsCreateRoster, 'function', 'gsCreateRoster muss global sein');
    assert.throws(() => env.ctx.gsCreateRoster(), /gsCreateRoster: storage/);
    assert.throws(() => env.ctx.gsCreateRoster({ idKey: c => 'x' + c }), /gsCreateRoster: storage/);
    const storage = env.ctx.gsCreateStorage({ apiPrefix: 'jo-', lsKey: c => 'jo_gs_' + c });
    assert.throws(() => env.ctx.gsCreateRoster({ storage }), /gsCreateRoster: idKey/);
  },

  'playerId: neue Id im heutigen Format unter idKey, stabil pro Code': async () => {
    const { env, roster } = setup();
    const id = roster.playerId('AB12');
    assert.ok(ID_RE.test(id), 'Format p-<zeit36>-<zufall36>: ' + id);
    assert.strictEqual(env.localStorage.getItem(KEY), id, 'exakt heutiger Schluessel jo_playerId_<CODE>');
    assert.strictEqual(roster.playerId('AB12'), id, 'zweiter Aufruf = gleiche Id');
    assert.strictEqual(roster.playerId('ab12'), id, 'Code wird zu Grossbuchstaben normalisiert');
    const other = roster.playerId('CD34');
    assert.notStrictEqual(other, id, 'anderer Code → eigene Id');
    assert.strictEqual(env.localStorage.getItem('jo_playerId_CD34'), other);
  },

  'playerId: vorhandene Id aus localStorage (Bestand) wird uebernommen': async () => {
    const { env, roster } = setup();
    env.localStorage.setItem(KEY, 'p-alt-12345678');
    assert.strictEqual(roster.playerId('AB12'), 'p-alt-12345678');
  },

  'saved: liefert gespeicherte Id oder null, legt nichts an': async () => {
    const { env, roster } = setup();
    assert.strictEqual(roster.saved('AB12'), null);
    assert.strictEqual(env.localStorage.getItem(KEY), null, 'saved legt keine Id an');
    env.localStorage.setItem(KEY, 'p-x-1');
    assert.strictEqual(roster.saved('ab12'), 'p-x-1');
  },

  'join: Spieler per mutate hinzugefuegt (id, name, joinedAt), setViewerId vor dem Laden': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);
    const res = await roster.join('ab12', 'Bert');
    assert.ok(res && res.meta, 'Rueckgabe = neuer Stand');
    const id = env.localStorage.getItem(KEY);
    assert.ok(ID_RE.test(id), 'playerId angelegt');
    assert.strictEqual(res.players.length, 2);
    const me = res.players[1];
    assert.strictEqual(me.id, id);
    assert.strictEqual(me.name, 'Bert');
    assert.ok(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(me.joinedAt), 'joinedAt als ISO-String');
    assert.deepStrictEqual(Object.keys(me).sort(), ['id', 'joinedAt', 'name'], 'Felder wie heute');
    const p = posts(env);
    assert.strictEqual(p.length, 1, 'genau ein POST (mutate)');
    assert.strictEqual(body(p[0])._baseRev, 1, 'CAS ueber _baseRev');
    assert.ok(p[0].url.includes('&playerId=' + encodeURIComponent(id)), 'POST mit playerId (Viewer-Filter)');
    const g = gets(env);
    assert.ok(g.length >= 1 && g[0].url.includes('&playerId=' + encodeURIComponent(id)), 'schon das erste GET ist gefiltert');
    assert.strictEqual(srv.state.players.length, 2);
    assert.strictEqual(res._rev, 2);
  },

  'join: nach join laden weitere Abfragen mit playerId (setViewerId bleibt gesetzt)': async () => {
    const { env, roster, storage } = setup();
    fakeServer(GAME()).attach(env);
    await roster.join('AB12', 'Bert');
    const id = env.localStorage.getItem(KEY);
    env.fetch.calls.length = 0;
    await storage.load('AB12');
    assert.ok(gets(env)[0].url.includes('&playerId=' + encodeURIComponent(id)));
  },

  // AP-7.2 (N11): bewusst angepasst – frueher speicherte der Re-Join den geladenen Stand erneut
  'join: doppelter join derselben Id → kein zweiter Eintrag, Re-Join speichert nichts': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);
    const a = await roster.join('AB12', 'Bert');
    const b = await roster.join('AB12', 'Bert');
    assert.ok(a && b, 'beide Aufrufe liefern einen Stand');
    const id = env.localStorage.getItem(KEY);
    assert.strictEqual(srv.state.players.filter(p => p.id === id).length, 1, 'genau ein Eintrag');
    assert.strictEqual(srv.state.players.length, 2);
    assert.strictEqual(posts(env).length, 1, 'Re-Join speichert nichts (N11)');
    assert.strictEqual(b._rev, 2, 'Rueckgabe = geladener Stand');
    assert.strictEqual(roster.me(), id);
  },

  'join: Id schon im Stand (anderes Geraet/Neuladen) → kein zweiter Eintrag, Name bleibt': async () => {
    const { env, roster } = setup();
    env.localStorage.setItem(KEY, 'p-a');
    const srv = fakeServer(GAME()); srv.attach(env);
    const res = await roster.join('AB12', 'Neuer Name');
    assert.ok(res);
    assert.deepStrictEqual(plain(srv.state.players), [{ id: 'p-a', name: 'Anna', joinedAt: '2026-12-16T10:00:00.000Z' }]);
  },

  'join: fehlendes players-Array wird angelegt': async () => {
    const { env, roster } = setup();
    const gs = GAME(); delete gs.players;
    const srv = fakeServer(gs); srv.attach(env);
    const res = await roster.join('AB12', 'Bert');
    assert.ok(res);
    assert.strictEqual(srv.state.players.length, 1);
    assert.strictEqual(srv.state.players[0].name, 'Bert');
  },

  'join: onJoin-Hook nur beim Neueintrag, darf den Entwurf aendern (Insider: turnOrder)': async () => {
    const calls = [];
    const { env, roster } = setup({ cfg: { onJoin: (draft, id, name) => {
      calls.push([id, name]);
      if (draft.phase === 'playing' && Array.isArray(draft.turnOrder)) draft.turnOrder.push(id);
    } } });
    const srv = fakeServer(GAME({ phase: 'playing', turnOrder: ['p-a'] })); srv.attach(env);
    await roster.join('AB12', 'Bert');
    const id = env.localStorage.getItem(KEY);
    assert.deepStrictEqual(calls, [[id, 'Bert']]);
    assert.deepStrictEqual(srv.state.turnOrder, ['p-a', id]);
    await roster.join('AB12', 'Bert');
    assert.strictEqual(calls.length, 1, 'Re-Join ruft onJoin nicht erneut');
    assert.deepStrictEqual(srv.state.turnOrder, ['p-a', id]);
  },

  'join: 409-Konflikt → auf aktuellem Stand neu gemergt, fremder Beitritt bleibt erhalten': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);
    // Zwischen GET und POST tritt jemand anderes bei (Server rev 2)
    let first = true;
    env.fetch.on('GET', '?f=jo-game&code=AB12', () => {
      const snap = JSON.parse(JSON.stringify(srv.state));
      if (first) {
        first = false;
        srv.state.players.push({ id: 'p-c', name: 'Cora', joinedAt: '2026-12-16T10:01:00.000Z' });
        srv.state._rev = 2;
      }
      return { status: 200, body: snap };
    });
    const res = await roster.join('AB12', 'Bert');
    assert.ok(res);
    const id = env.localStorage.getItem(KEY);
    assert.deepStrictEqual(srv.state.players.map(p => p.id), ['p-a', 'p-c', id]);
    assert.strictEqual(posts(env).length, 2, 'ein 409 + ein erfolgreicher POST');
    assert.strictEqual(res._rev, 3);
  },

  'join: Serverfehler → null': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME()); srv.fail = true; srv.attach(env);
    assert.strictEqual(await roster.join('AB12', 'Bert'), null);
  },

  'join: Spiel nicht vorhanden → null, kein POST': async () => {
    const { env, roster } = setup();
    env.fetch.on('HEAD', '?f=jo-game&code=PING', { status: 200 });
    env.fetch.on('GET', '?f=jo-game&code=AB12', { status: 200, body: {} });
    assert.strictEqual(await roster.join('AB12', 'Bert'), null);
    assert.strictEqual(posts(env).length, 0);
  },

  'kick: entfernt aus players UND turnOrder, klemmt currentTurnIdx, dann onKick': async () => {
    const seen = [];
    const { env, roster } = setup({ cfg: { onKick: (draft, id) => {
      seen.push({ id, players: draft.players.map(p => p.id), turnOrder: draft.turnOrder.slice() });
      if (draft.currentRound && draft.currentRound.guesserId === id) draft.currentRound = null;
    } } });
    const srv = fakeServer(GAME({
      phase: 'playing',
      players: [{ id: 'p-a', name: 'Anna' }, { id: 'p-b', name: 'Bert' }, { id: 'p-c', name: 'Cora' }],
      turnOrder: ['p-a', 'p-b', 'p-c'], currentTurnIdx: 2,
      currentRound: { num: 1, guesserId: 'p-c' },
    })); srv.attach(env);
    const res = await roster.kick('ab12', 'p-c');
    assert.ok(res && res.meta, 'Rueckgabe = neuer Stand');
    assert.deepStrictEqual(srv.state.players.map(p => p.id), ['p-a', 'p-b']);
    assert.deepStrictEqual(srv.state.turnOrder, ['p-a', 'p-b']);
    assert.strictEqual(srv.state.currentTurnIdx, 0, 'Index ausserhalb → 0 (wie kickPlayer)');
    assert.strictEqual(srv.state.currentRound, null, 'onKick-Aenderung gespeichert');
    assert.deepStrictEqual(plain(seen), [{ id: 'p-c', players: ['p-a', 'p-b'], turnOrder: ['p-a', 'p-b'] }], 'onKick nach dem Entfernen');
    const p = posts(env);
    assert.strictEqual(p.length, 1);
    assert.strictEqual(body(p[0])._baseRev, 1, 'Kick per CAS');
  },

  'kick: currentTurnIdx im Bereich bleibt unveraendert': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME({
      players: [{ id: 'p-a', name: 'Anna' }, { id: 'p-b', name: 'Bert' }, { id: 'p-c', name: 'Cora' }],
      turnOrder: ['p-a', 'p-b', 'p-c'], currentTurnIdx: 1,
    })); srv.attach(env);
    await roster.kick('AB12', 'p-a');
    assert.deepStrictEqual(srv.state.turnOrder, ['p-b', 'p-c']);
    assert.strictEqual(srv.state.currentTurnIdx, 1);
  },

  'kick: fehlendes turnOrder wird wie heute als [] angelegt (Standard)': async () => {
    const { env, roster } = setup();
    const gs = GAME(); delete gs.turnOrder;
    const srv = fakeServer(gs); srv.attach(env);
    await roster.kick('AB12', 'p-a');
    assert.deepStrictEqual(srv.state.players, []);
    assert.deepStrictEqual(srv.state.turnOrder, []);
  },

  'kick: turnOrder:false (Hochstapler) → turnOrder/currentTurnIdx unberuehrt': async () => {
    const { env, roster } = setup({ cfg: { turnOrder: false } });
    const gs = GAME({ players: [{ id: 'p-a', name: 'Anna' }, { id: 'p-b', name: 'Bert' }] }); delete gs.turnOrder;
    const srv = fakeServer(gs); srv.attach(env);
    await roster.kick('AB12', 'p-a');
    assert.deepStrictEqual(srv.state.players.map(p => p.id), ['p-b']);
    assert.ok(!('turnOrder' in srv.state), 'kein turnOrder-Feld angelegt');
    assert.ok(!('currentTurnIdx' in srv.state));
  },

  'kick: Serverfehler → null': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME()); srv.fail = true; srv.attach(env);
    assert.strictEqual(await roster.kick('AB12', 'p-a'), null);
  },

  'isKicked: nur bei vorhandenem players-Array; eigene Id fehlt → true': async () => {
    const { roster } = setup();
    assert.strictEqual(roster.isKicked(GAME(), 'p-a'), false, 'Id vorhanden');
    assert.strictEqual(roster.isKicked(GAME(), 'p-x'), true, 'Id fehlt');
    const noPlayers = GAME(); delete noPlayers.players;
    assert.strictEqual(roster.isKicked(noPlayers, 'p-x'), false, 'ohne players-Array (Altstand) kein Kick');
    assert.strictEqual(roster.isKicked(GAME({ players: null }), 'p-x'), false);
    assert.strictEqual(roster.isKicked(null, 'p-x'), false, 'kein Stand');
    assert.strictEqual(roster.isKicked(GAME({ players: [] }), 'p-x'), true, 'leeres Array zaehlt');
  },

  'isKicked: ohne id → eigene Id; vor join/reconnect nie gekickt': async () => {
    const { env, roster } = setup();
    assert.strictEqual(roster.isKicked(GAME({ players: [] })), false, 'keine eigene Id → kein Kick');
    fakeServer(GAME()).attach(env);
    await roster.join('AB12', 'Bert');
    const id = env.localStorage.getItem(KEY);
    assert.strictEqual(roster.isKicked(GAME({ players: [{ id, name: 'Bert' }], _rev: 2 })), false);
    assert.strictEqual(roster.isKicked(GAME({ _rev: 3 })), true, 'eigene Id fehlt in neuerem Stand');
  },

  // ── Rev-Grenze (Hinweis aus AP-3.fix1): verspätete Stände von VOR dem eigenen join ──
  'Rev-Grenze: nach join (rev N) → verspäteter Stand mit _rev < N ohne eigene Id → kein Kick': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);           // Server rev 1
    await roster.join('AB12', 'Bert');
    assert.strictEqual(srv.state._rev, 2, 'join erzeugt rev 2');
    const id = env.localStorage.getItem(KEY);
    assert.strictEqual(roster.isKicked(GAME({ _rev: 1 })), false, 'Altstand (rev 1) ist kein Kick');
    assert.strictEqual(roster.isKicked(GAME({ _rev: 1 }), id), false, 'auch mit expliziter eigener Id');
  },

  'Rev-Grenze: Stand mit _rev >= N ohne eigene Id → Kick': async () => {
    const { env, roster } = setup();
    fakeServer(GAME()).attach(env);
    await roster.join('AB12', 'Bert');                         // rev 2
    assert.strictEqual(roster.isKicked(GAME({ _rev: 2 })), true, 'gleiche Revision ohne eigene Id');
    assert.strictEqual(roster.isKicked(GAME({ _rev: 3 })), true, 'neuere Revision (Kick)');
  },

  'Rev-Grenze: Stand ohne _rev → wie bisher (Kick)': async () => {
    const { env, roster } = setup();
    fakeServer(GAME()).attach(env);
    await roster.join('AB12', 'Bert');
    const gs = GAME(); delete gs._rev;
    assert.strictEqual(roster.isKicked(gs), true);
  },

  'Rev-Grenze: Kick durch Lehrkraft (zweite Instanz) nach Altstand wird erkannt': async () => {
    const srv = fakeServer(GAME());
    const stu = setup(); const lk = setup();
    srv.attach(stu.env); srv.attach(lk.env);
    await stu.roster.join('AB12', 'Bert');                     // rev 2
    const id = stu.env.localStorage.getItem(KEY);
    assert.strictEqual(stu.roster.isKicked(GAME({ _rev: 1 })), false, 'Altstand ignoriert');
    const res = await lk.roster.kick('AB12', id);              // rev 3
    assert.ok(res);
    assert.strictEqual(stu.roster.isKicked(JSON.parse(JSON.stringify(srv.state))), true);
  },

  'Rev-Grenze gilt nur fuer die eigene Id': async () => {
    const { env, roster } = setup();
    fakeServer(GAME()).attach(env);
    await roster.join('AB12', 'Bert');                         // rev 2
    assert.strictEqual(roster.isKicked(GAME({ _rev: 1 }), 'p-fremd'), true, 'fremde Id: keine Grenze');
  },

  'reconnect: gespeicherte Id im Stand → Id, setViewerId, Grenze aus gs._rev': async () => {
    const { env, roster, storage } = setup();
    env.localStorage.setItem(KEY, 'p-a');
    fakeServer(GAME({ _rev: 5 })).attach(env);
    const gs = GAME({ _rev: 5 });
    assert.strictEqual(roster.reconnect('ab12', gs), 'p-a');
    assert.strictEqual(env.localStorage.getItem(KEY), 'p-a', 'Schluessel bleibt');
    env.fetch.calls.length = 0;
    await storage.load('AB12');
    assert.ok(gets(env)[0].url.includes('&playerId=p-a'), 'Viewer-Id gesetzt');
    assert.strictEqual(roster.isKicked(GAME({ players: [], _rev: 4 })), false, 'Altstand vor dem Laden');
    assert.strictEqual(roster.isKicked(GAME({ players: [], _rev: 6 })), true, 'Kick nach reconnect');
  },

  'reconnect: Id nicht (mehr) im Stand → null, Schluessel geloescht, Viewer-Id zurueckgesetzt': async () => {
    const { env, roster, storage } = setup();
    env.localStorage.setItem(KEY, 'p-weg');
    storage.setViewerId('p-weg');                              // wie enterCode: vor dem Laden gesetzt
    fakeServer(GAME()).attach(env);
    assert.strictEqual(roster.reconnect('AB12', GAME()), null);
    assert.strictEqual(env.localStorage.getItem(KEY), null, 'sauberer Neustart');
    env.fetch.calls.length = 0;
    await storage.load('AB12');
    assert.ok(!gets(env)[0].url.includes('playerId'), 'Viewer-Id zurueckgesetzt');
    assert.strictEqual(roster.isKicked(GAME({ players: [] })), false, 'keine eigene Id → kein Kick');
  },

  'reconnect: ohne gespeicherte Id → null, nichts angelegt': async () => {
    const { env, roster } = setup();
    assert.strictEqual(roster.reconnect('AB12', GAME()), null);
    assert.strictEqual(env.localStorage.getItem(KEY), null);
  },

  'reconnect: Altstand ohne players-Array → null (wie enterCode)': async () => {
    const { env, roster } = setup();
    env.localStorage.setItem(KEY, 'p-a');
    const gs = GAME(); delete gs.players;
    assert.strictEqual(roster.reconnect('AB12', gs), null);
    assert.strictEqual(env.localStorage.getItem(KEY), null);
  },

  'forget: Schluessel geloescht, eigene Id und Grenze vergessen, Viewer-Id zurueckgesetzt': async () => {
    const { env, roster, storage } = setup();
    fakeServer(GAME()).attach(env);
    await roster.join('AB12', 'Bert');                         // Grenze rev 2
    const id = env.localStorage.getItem(KEY);
    roster.forget('AB12');
    assert.strictEqual(env.localStorage.getItem(KEY), null);
    assert.strictEqual(roster.isKicked(GAME({ players: [] })), false, 'keine eigene Id mehr');
    assert.strictEqual(roster.isKicked(GAME({ _rev: 1 }), id), true, 'alte Grenze schuetzt nicht mehr');
    env.fetch.calls.length = 0;
    await storage.load('AB12');
    assert.ok(!gets(env)[0].url.includes('playerId'));
  },

  'join mit anderem Code setzt die Grenze zurueck': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME({ _rev: 9 })); srv.attach(env);
    await roster.join('AB12', 'Bert');                         // Grenze rev 10 fuer AB12
    const id = env.localStorage.getItem(KEY);
    // anderes Spiel CD34 (offline-Stand ohne _rev-Antwort) – Grenze von AB12 darf nicht gelten
    env.fetch.on('GET', '?f=jo-game&code=CD34', { status: 200, body: { meta: { gameCode: 'CD34' }, players: [], _rev: 1 } });
    env.fetch.on('POST', '?f=jo-game&code=CD34', { status: 200, body: { ok: true, rev: 2 } });
    const res = await roster.join('CD34', 'Bert');
    assert.ok(res);
    const id2 = env.localStorage.getItem('jo_playerId_CD34');
    assert.notStrictEqual(id2, id);
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 2 }), true, 'Grenze jetzt rev 2 (CD34), nicht 10');
  },

  'offline (file:): join und kick ueber localStorage; Lehrkraft-Kick mit gleicher _rev wird erkannt': async () => {
    const { env, roster } = setup({ protocol: 'file:' });
    env.localStorage.setItem('jo_gs_AB12', JSON.stringify(GAME()));
    const res = await roster.join('AB12', 'Bert');
    assert.ok(res);
    const id = env.localStorage.getItem(KEY);
    const ls = JSON.parse(env.localStorage.getItem('jo_gs_AB12'));
    assert.deepStrictEqual(ls.players.map(p => p.id), ['p-a', id]);
    const k = await roster.kick('AB12', id);
    assert.ok(k);
    const after = JSON.parse(env.localStorage.getItem('jo_gs_AB12'));
    assert.deepStrictEqual(after.players.map(p => p.id), ['p-a']);
    assert.strictEqual(roster.isKicked(after), true, 'offline bleibt _rev gleich → Kick erkannt');
    assert.strictEqual(env.fetch.calls.length, 0, 'kein fetch offline');
  },

  // ── AP-4.fix1 (G5): Luecken aus AP-4.rev ──────────────────────────────
  'kick ohne Code und ohne vorheriges join/reconnect → null, kein Netzwerkzugriff': async () => {
    const { env, roster } = setup();
    const res = await roster.kick(undefined, 'p-a');
    assert.strictEqual(res, null);
    assert.strictEqual(env.fetch.calls.length, 0, 'ohne Code kein fetch');
  },

  'kick ohne Code nutzt den Code des letzten join': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);
    await roster.join('AB12', 'Bert');
    const res = await roster.kick(undefined, 'p-a');
    assert.ok(res);
    assert.deepStrictEqual(srv.state.players.map(p => p.id), [env.localStorage.getItem(KEY)]);
  },

  'reconnect mit anderem Code setzt die Rev-Grenze und die eigene Id zurueck': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME({ _rev: 9 })); srv.attach(env);
    await roster.join('AB12', 'Bert');                         // Grenze rev 10
    assert.ok(roster.me());
    env.localStorage.setItem('jo_playerId_CD34', 'p-cd-1');
    const gs = { meta: { gameCode: 'CD34' }, players: [{ id: 'p-cd-1', name: 'X' }], _rev: 1 };
    assert.strictEqual(roster.reconnect('CD34', gs), 'p-cd-1');
    assert.strictEqual(roster.me(), 'p-cd-1');
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 2 }), true, 'Grenze jetzt rev 1 (CD34), nicht 10');
  },

  'reconnect mit anderem Code ohne gespeicherte Id: me() null, kein Kick': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME({ _rev: 9 })); srv.attach(env);
    await roster.join('AB12', 'Bert');
    assert.strictEqual(roster.reconnect('CD34', { meta: {}, players: [], _rev: 1 }), null);
    assert.strictEqual(roster.me(), null);
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 1 }), false, 'ohne eigene Id nie gekickt');
  },

  '_rev 0 bzw. als String wird nicht als Rev-Grenze gewertet': async () => {
    const { env, roster } = setup();
    env.localStorage.setItem(KEY, 'p-a');
    assert.strictEqual(roster.reconnect('AB12', GAME({ _rev: 0 })), 'p-a');
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 0 }), true, 'rev 0: keine Grenze');
    assert.strictEqual(roster.reconnect('AB12', GAME({ _rev: '7' })), 'p-a');
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 3 }), true, 'String-rev: keine Grenze');
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: '3' }), true, 'String-rev im Stand: wie ohne rev');
  },

  'me() bleibt null nach fehlgeschlagenem join': async () => {
    const { env, roster } = setup();
    const srv = fakeServer(GAME()); srv.attach(env);
    srv.fail = true;
    const res = await roster.join('AB12', 'Bert');
    assert.strictEqual(res, null);
    assert.strictEqual(roster.me(), null);
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 1 }), false, 'ohne me() kein Kick');
  },
  // ── AP-7.2 (N11): Re-Join ohne Speichern ──
  'N11: Re-Join schreibt den gefilterten Stand nicht zurueck (Geheimwort bleibt auf dem Server)': async () => {
    const { env, roster } = setup();
    env.localStorage.setItem(KEY, 'p-a');
    const srv = fakeServer(GAME({ phase: 'playing', currentRound: { guesserId: 'p-a', secretWord: 'Anker' }, _rev: 4 })); srv.attach(env);
    env.fetch.on('GET', '?f=jo-game&code=AB12', () => {
      const s = JSON.parse(JSON.stringify(srv.state)); delete s.currentRound.secretWord; return { status: 200, body: s };
    });
    const res = await roster.join('AB12', 'Anna');
    assert.ok(res && res.meta);
    assert.strictEqual(posts(env).length, 0);
    assert.strictEqual(srv.state.currentRound.secretWord, 'Anker');
  },

  'N11: Kick-Erkennung nach Re-Join: aeltere _rev kein Kick, gleiche/neuere schon': async () => {
    const { env, roster } = setup();
    env.localStorage.setItem(KEY, 'p-a');
    fakeServer(GAME({ _rev: 4 })).attach(env);
    await roster.join('AB12', 'Anna');
    assert.strictEqual(roster.me(), 'p-a');
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 3 }), false);
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 5 }), true);
    assert.strictEqual(roster.isKicked({ meta: {}, players: [] }), true);
  },

  'N11: 409 und im neuen Stand schon eingetragen → kein zweiter POST, Stand und Grenze aus der 409-Antwort': async () => {
    const { env, roster } = setup();
    env.localStorage.setItem(KEY, 'p-neu');
    fakeServer(GAME()).attach(env);
    env.fetch.on('POST', '?f=jo-game&code=AB12', { status: 409, body: GAME({ players: [{ id: 'p-neu', name: 'N' }], _rev: 7 }) });
    const res = await roster.join('AB12', 'N');
    assert.strictEqual(res._rev, 7);
    assert.strictEqual(posts(env).length, 1);
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 6 }), false);
    assert.strictEqual(roster.isKicked({ meta: {}, players: [], _rev: 8 }), true);
  },
};
