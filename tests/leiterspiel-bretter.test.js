'use strict';
// Themenbretter des Leiterspiels: Spielpläne spielbar, Bilder und Farben vorhanden,
// Themen-Id aus dem Spielstand geklemmt.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'Leiterspiel-quiz');
const T = require('../Leiterspiel-quiz/js/board-themes.js');
const row = n => Math.floor((n - 1) / 10);

const t = {};
Object.entries(T.THEMES).forEach(([id, th]) => {
  t['Brett ' + id + ': Leitern hoch, Schlangen runter, kein Feld doppelt, Start/Ziel frei'] = async () => {
    const L = Object.entries(th.ladders).map(e => e.map(Number)), S = Object.entries(th.snakes).map(e => e.map(Number));
    L.forEach(([a, b]) => assert.ok(row(b) > row(a), `Leiter ${a}→${b}`));
    S.forEach(([a, b]) => assert.ok(row(b) < row(a), `Schlange ${a}→${b}`));
    const f = [...L, ...S].flat();
    assert.strictEqual(new Set(f).size, f.length, 'Feld doppelt belegt');
    f.forEach(n => assert.ok(n > 1 && n < 100, 'Feld ' + n));
  };
  if (id === 'klassisch') return;
  t['Brett ' + id + ': Bilder und CSS-Block vorhanden'] = async () => {
    ['', '-klein'].forEach(x => assert.ok(fs.existsSync(path.join(root, 'img/bretter', id + x + '.webp'))));
    const css = fs.readFileSync(path.join(root, 'css/board-themes.css'), 'utf8');
    assert.ok(css.includes('.lt-' + id + ' {') && css.includes('.lt-card-' + id));
  };
});
t['Unbekannte Themen-Id aus dem Spielstand wird zum klassischen Brett'] = async () => {
  [undefined, null, 5, {}, 'constructor', '__proto__', '"><img>'].forEach(x => assert.strictEqual(T.id(x), 'klassisch'));
};
module.exports = t;
