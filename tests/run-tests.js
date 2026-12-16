'use strict';
// Mini-Testlaeufer ohne npm. Findet tests/*.test.js; jede Datei exportiert ein Objekt
// { 'Testname': async function () { ... } } oder eine Funktion, die ein solches Objekt liefert.
// Aufruf: node tests/run-tests.js [Namensfilter]
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const filter = process.argv[2] || '';

(async () => {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort();
  let pass = 0, fail = 0;
  for (const f of files) {
    let mod;
    try {
      mod = require(path.join(dir, f));
      if (typeof mod === 'function') mod = mod();
    } catch (e) {
      console.log('\u2717 ' + f + ' (Laden fehlgeschlagen)\n    ' + (e && e.stack || e));
      fail++;
      continue;
    }
    for (const name of Object.keys(mod)) {
      if (typeof mod[name] !== 'function') continue;
      if (filter && !(f + ' ' + name).includes(filter)) continue;
      const label = f.replace(/\.test\.js$/, '') + ': ' + name;
      try {
        await mod[name]();
        console.log('\u2713 ' + label);
        pass++;
      } catch (e) {
        console.log('\u2717 ' + label + '\n    ' + String(e && e.message || e).split('\n').join('\n    '));
        fail++;
      }
    }
  }
  console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
  process.exit(fail ? 1 : 0);
})();
