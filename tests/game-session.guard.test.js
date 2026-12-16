'use strict';
// Kern-Tests fuer den Session-Guard (sgCreateGuard, sgMarkReset, SG_WAIT_TEXT,
// SG_RESET_TEXT). Entscheidung E4 (PLAN-spielverwaltung.md 4.0): der Guard zieht
// unveraendert von js/session-guard.js nach js/game-session.js um. Jeder Test
// laeuft gegen BEIDE Dateien und vergleicht die Ergebnisse – das sichert die
// Gleichheit der Kopien bis zur Loeschung von js/session-guard.js (AP-6.2).
// Diese Tests sind die Spezifikation – nicht abaendern, damit sie bestehen.
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

const FILES = ['js/session-guard.js', 'js/game-session.js'];
const plain = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

function setup(file) {
  const env = createEnv({ protocol: 'http:' });
  env.load(file);
  for (const n of ['sgCreateGuard', 'sgMarkReset']) {
    assert.strictEqual(typeof env.ctx[n], 'function', n + ' muss in ' + file + ' global sein');
  }
  return env;
}

// Guard mit Protokoll anlegen
function makeGuard(env, extra) {
  const log = { kicks: 0, messages: [] };
  env.localStorage.setItem('qp_myteam_AB12', '1');
  env.localStorage.setItem('anderer_key', 'x');
  const guard = env.ctx.sgCreateGuard(Object.assign({
    isStarted: s => s.phase !== 'setup',
    loginUrl: 'view.html',
    storageKeys: () => ['qp_myteam_AB12'],
    onKick: () => { log.kicks++; },
    showMessage: m => { log.messages.push(m); },
    delayMs: 1000,
  }, extra || {}));
  return { guard, log };
}

// Szenario gegen beide Dateien ausfuehren; Ergebnisse muessen gleich sein
async function both(fn) {
  const results = [];
  for (const f of FILES) results.push(plain(await fn(setup(f), f)));
  assert.deepStrictEqual(results[1], results[0], 'game-session.js weicht von session-guard.js ab');
  return results[0];
}

const S = (phase, extra) => Object.assign({ meta: { gameCode: 'AB12' }, phase, takenTeams: [0, 1] }, extra || {});

module.exports = {
  'Guard: beide Dateien definieren dieselben globalen Namen mit identischem Quelltext': async () => {
    const src = FILES.map(f => {
      const env = setup(f);
      return {
        wait: env.ctx.SG_WAIT_TEXT, reset: env.ctx.SG_RESET_TEXT,
        // Zeilenenden normalisieren (CRLF/LF je nach Git-Checkout), Inhalt muss gleich bleiben
        create: env.ctx.sgCreateGuard.toString().replace(/\r/g, ''), mark: env.ctx.sgMarkReset.toString().replace(/\r/g, ''),
      };
    });
    assert.strictEqual(typeof src[0].wait, 'string');
    assert.ok(src[0].wait.includes('Warte auf den Spielstart'), 'SG_WAIT_TEXT');
    assert.ok(src[0].reset.includes('zurückgesetzt'), 'SG_RESET_TEXT');
    assert.deepStrictEqual(src[1], src[0], 'Guard-Code muss unveraendert uebernommen sein');
  },

  'Guard: Doppeleinbindung beider Dateien (beide Reihenfolgen) wirft keinen Fehler': async () => {
    for (const order of [FILES, [...FILES].reverse()]) {
      const env = createEnv({ protocol: 'http:' });
      env.load(order[0]);
      env.load(order[1]);   // SyntaxError bei top-level const/let-Doppeldeklaration
      const g = env.ctx.sgCreateGuard({ isStarted: s => s.phase !== 'setup' });
      assert.strictEqual(g.check(S('setup')), 'waiting');
      assert.strictEqual(g.check(S('playing')), 'started');
      assert.strictEqual(typeof env.ctx.gsCreateStorage, 'function', 'Kern bleibt verfuegbar');
    }
  },

  'sgMarkReset erhoeht resetCount und leert takenTeams': async () => {
    const r = await both(env => {
      const a = env.ctx.sgMarkReset(S('playing'));
      const b = env.ctx.sgMarkReset(S('playing', { resetCount: 4 }));
      const c = env.ctx.sgMarkReset({ meta: {}, phase: 'setup' });   // ohne takenTeams: Feld nicht anlegen
      const d = env.ctx.sgMarkReset(null);
      return { a, b, c, d: d === null };
    });
    assert.strictEqual(r.a.resetCount, 1);
    assert.deepStrictEqual(r.a.takenTeams, []);
    assert.strictEqual(r.b.resetCount, 5);
    assert.ok(!('takenTeams' in r.c), 'takenTeams nur leeren, wenn vorhanden');
    assert.strictEqual(r.c.resetCount, 1);
    assert.strictEqual(r.d, true);
  },

  'Guard: vor Start waiting, nach Start started, ohne Stand waiting': async () => {
    const r = await both(env => {
      const { guard, log } = makeGuard(env);
      return {
        none: guard.check(null), setup: guard.check(S('setup')),
        playing: guard.check(S('playing')), again: guard.check(S('playing')),
        finished: guard.check(S('finished')), kicks: log.kicks, kicked: guard.isKicked(),
      };
    });
    assert.deepStrictEqual(r, { none: 'waiting', setup: 'waiting', playing: 'started', again: 'started', finished: 'started', kicks: 0, kicked: false });
  },

  'Guard: zurueck im Setup nach gesehenem Start → kicked, Schluessel geloescht, onKick, Meldung, Navigation nach delayMs': async () => {
    const r = await both(async env => {
      const { guard, log } = makeGuard(env);
      guard.check(S('playing'));
      const res = guard.check(S('setup'));
      const beforeNav = env.location.href;
      await env.advance(999);
      const at999 = env.location.href;
      await env.advance(1);
      return {
        res, kicks: log.kicks, messages: log.messages,
        myteam: env.localStorage.getItem('qp_myteam_AB12'), other: env.localStorage.getItem('anderer_key'),
        navEarly: at999 === beforeNav, href: env.location.href,
      };
    });
    assert.strictEqual(r.res, 'kicked');
    assert.strictEqual(r.kicks, 1);
    assert.strictEqual(r.messages.length, 1);
    assert.ok(r.messages[0].includes('zurückgesetzt'), 'showMessage(SG_RESET_TEXT)');
    assert.strictEqual(r.myteam, null, 'storageKeys geloescht');
    assert.strictEqual(r.other, 'x', 'andere Schluessel bleiben');
    assert.strictEqual(r.navEarly, true, 'Navigation erst nach delayMs');
    assert.strictEqual(r.href, 'view.html');
  },

  'Guard: Standard-Verzoegerung 2500 ms und Standard-loginUrl index.html': async () => {
    const r = await both(async env => {
      const g = env.ctx.sgCreateGuard({ isStarted: s => s.phase !== 'setup' });
      g.check(S('playing'));
      g.check(S('setup'));
      const start = env.location.href;
      await env.advance(2499);
      const early = env.location.href === start;
      await env.advance(1);
      return { early, href: env.location.href };
    });
    assert.deepStrictEqual(r, { early: true, href: 'index.html' });
  },

  'Guard: geaenderter resetCount bei laufendem Spiel → kicked': async () => {
    const r = await both(env => {
      const { guard, log } = makeGuard(env);
      const a = guard.check(S('playing', { resetCount: 2 }));
      const b = guard.check(S('playing', { resetCount: 2 }));
      const c = guard.check(S('playing', { resetCount: 3 }));
      return { a, b, c, kicks: log.kicks };
    });
    assert.deepStrictEqual(r, { a: 'started', b: 'started', c: 'kicked', kicks: 1 });
  },

  'Guard: exempt (Wert oder Funktion) → nie kicked': async () => {
    const r = await both(env => {
      const out = [];
      for (const exempt of [true, () => true]) {
        const { guard, log } = makeGuard(env, { exempt });
        out.push([guard.check(S('playing')), guard.check(S('setup')), guard.check(S('playing', { resetCount: 7 })),
          guard.check(S('playing', { resetCount: 8 })), log.kicks, guard.isKicked()]);
      }
      return out;
    });
    for (const x of r) assert.deepStrictEqual(x, ['started', 'waiting', 'started', 'started', 0, false]);
  },

  'Guard: nach kicked bleibt jedes weitere check kicked, kick laeuft nur einmal': async () => {
    const r = await both(env => {
      const { guard, log } = makeGuard(env);
      guard.check(S('playing'));
      guard.check(S('setup'));
      const after = [guard.check(S('playing')), guard.check(S('setup')), guard.check(null)];
      guard.kick();
      return { after, kicks: log.kicks, messages: log.messages.length, kicked: guard.isKicked() };
    });
    assert.deepStrictEqual(r, { after: ['kicked', 'kicked', 'kicked'], kicks: 1, messages: 1, kicked: true });
  },

  'Guard: Setup ohne vorher gesehenen Start → kein Kick (frischer Beitritt)': async () => {
    const r = await both(env => {
      const { guard, log } = makeGuard(env);
      return [guard.check(S('setup', { resetCount: 3 })), guard.check(S('setup', { resetCount: 4 })), guard.check(S('playing', { resetCount: 4 })), log.kicks];
    });
    assert.deepStrictEqual(r, ['waiting', 'waiting', 'started', 0]);
  },

  'Guard: Fehler in onKick/showMessage/storageKeys werden geschluckt': async () => {
    const r = await both(env => {
      const g = env.ctx.sgCreateGuard({
        isStarted: s => s.phase !== 'setup',
        storageKeys: () => { throw new Error('x'); },
        onKick: () => { throw new Error('y'); },
        showMessage: () => { throw new Error('z'); },
      });
      g.check(S('playing'));
      return g.check(S('setup'));
    });
    assert.strictEqual(r, 'kicked');
  },
};
