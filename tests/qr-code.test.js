'use strict';
// js/qr-code.js: Prüfsummen stammen von Matrizen, deren Aufbau für alle Längen
// 1–180 und alle 8 Masken Bit für Bit mit der MIT-Bibliothek "QRCode for
// JavaScript" (Kazuhiko Arase) verglichen wurde.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'qr-code.js'), 'utf8');
const { qrMatrix, qrSvg } = vm.runInNewContext(src + ';({ qrMatrix, qrSvg })', { TextEncoder });
const sum = m => m.length + ' ' + crypto.createHash('sha256')
  .update(m.map(r => r.map(v => (v ? 1 : 0)).join('')).join('\n')).digest('hex').slice(0, 16);

module.exports = {
  'bekannte Matrizen (Version 1, 3 und 8)': async () => {
    assert.strictEqual(sum(qrMatrix('x')), '21 1968f60e71355997');
    assert.strictEqual(sum(qrMatrix('https://example.org/spiele/spiele.html')), '29 223cd2429902a7ee');
    assert.strictEqual(sum(qrMatrix('https://example.org/' + 'a'.repeat(120))), '49 66692bb678dcc248');
  },
  'leerer oder zu langer Text liefert keinen Code': async () => {
    assert.strictEqual(qrMatrix(''), null);
    assert.strictEqual(qrMatrix(null), null);
    assert.ok(qrMatrix('x'.repeat(180)));
    assert.strictEqual(qrMatrix('x'.repeat(181)), null);
    assert.strictEqual(qrSvg(''), '');
  },
  'SVG hat vier Module Ruhezone': async () => {
    assert.ok(qrSvg('x').includes('viewBox="0 0 29 29"'));
  },
};
