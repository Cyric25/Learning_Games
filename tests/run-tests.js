'use strict';
// Mini-Testlaeufer ohne npm. Findet tests/*.test.js; jede Datei exportiert ein Objekt
// { 'Testname': async function () { ... } } oder eine Funktion, die ein solches Objekt liefert.
// Aufruf: node tests/run-tests.js [Namensfilter]
// Umgebungsvariablen:
//   TEST_TIMEOUT_MS  Zeitlimit pro Test (Standard 5000; 0 = kein Limit)
//   TEST_DIR         anderer Testordner (fuer die Selbsttests des Laeufers)
// Nie still gruen: Zeitueberschreitung = Fehlschlag; 0 ausgefuehrte Tests → Exit 1;
// Prozessende ohne Summenzeile (haengende Promise, vorzeitiges process.exit) → Exit 1.
const fs = require('fs');
const path = require('path');

const dir = process.env.TEST_DIR ? path.resolve(process.env.TEST_DIR) : __dirname;
const filter = process.argv[2] || '';
const rawTimeout = process.env.TEST_TIMEOUT_MS;
const timeoutMs = rawTimeout !== undefined && rawTimeout !== '' && !isNaN(Number(rawTimeout))
  ? Math.max(0, Number(rawTimeout)) : 5000;

let finished = false;   // Summenzeile ausgegeben?
const WATCH_MSG = '\n✗ Testlauf endete ohne Summenzeile (haengende Promise oder vorzeitiges process.exit)';
process.on('beforeExit', () => {
  if (finished) return;
  console.log(WATCH_MSG);
  process.exit(1);
});
process.on('exit', code => {
  if (finished || code !== 0) return;
  console.log(WATCH_MSG);
  process.exitCode = 1;
});

// Test mit Zeitlimit ausfuehren
function runWithTimeout(fn) {
  if (!timeoutMs) return Promise.resolve().then(fn);
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Zeitüberschreitung nach ' + timeoutMs + ' ms')), timeoutMs);
  });
  return Promise.race([Promise.resolve().then(fn), limit]).finally(() => clearTimeout(timer));
}

(async () => {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort();
  let pass = 0, fail = 0;
  for (const f of files) {
    let mod;
    try {
      mod = require(path.join(dir, f));
      if (typeof mod === 'function') mod = mod();
    } catch (e) {
      console.log('✗ ' + f + ' (Laden fehlgeschlagen)\n    ' + (e && e.stack || e));
      fail++;
      continue;
    }
    for (const name of Object.keys(mod)) {
      if (typeof mod[name] !== 'function') continue;
      if (filter && !(f + ' ' + name).includes(filter)) continue;
      const label = f.replace(/\.test\.js$/, '') + ': ' + name;
      try {
        await runWithTimeout(mod[name]);
        console.log('✓ ' + label);
        pass++;
      } catch (e) {
        console.log('✗ ' + label + '\n    ' + String(e && e.message || e).split('\n').join('\n    '));
        fail++;
      }
    }
  }
  console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
  finished = true;
  if (pass + fail === 0) {
    console.log('✗ Keine Tests ausgeführt' + (filter ? ' (Filter "' + filter + '" ohne Treffer)' : ''));
    process.exit(1);
  }
  process.exit(fail ? 1 : 0);
})();
