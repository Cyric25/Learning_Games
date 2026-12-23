'use strict';
// Labyrinth: Antwortauswahl (js/mc-options.js) — bei mehreren richtigen Antworten zählt nur
// die vollständige Auswahl; ein einzelner richtiger Klick darf nicht mehr genügen.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function el() {
  const cls = new Set();
  return { children: [], style: {}, disabled: false, className: '',
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c),
      toggle: (c, on) => { on ? cls.add(c) : cls.delete(c); } },
    appendChild(c) { this.children.push(c); } };
}
function open(q) {
  const ctx = { document: { createElement: el }, renderRichContent: s => s };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('js/mc-utils.js') + read('Labyrint-Quiz/js/mc-options.js'), ctx);
  const box = el(), results = [];
  const api = ctx.labMcOptions(box, ctx.mcNormalize({ type: 'mc', options: ['A', 'B', 'C', 'D'], ...q }), r => results.push(r));
  const answers = box.children.filter(b => b.className === 'answer-btn');
  const confirm = box.children.find(b => /mc-confirm/.test(b.className));
  return { api, answers, confirm, results, click: (...i) => i.forEach(n => answers[n].onclick()) };
}
const MULTI = { correctIndices: [0, 2], correctIndex: 0 };

module.exports = {
  'eine richtige Antwort: ein Klick wertet sofort': async () => {
    const a = open({ correctIndex: 1 }); a.click(1); assert.deepStrictEqual(a.results, [true]);
    const b = open({ correctIndex: 1 }); b.click(0, 1); assert.deepStrictEqual(b.results, [false]);
    assert.strictEqual(a.confirm, undefined);
  },
  'mehrere richtige: Klick wertet nicht, erst die Bestätigung': async () => {
    const a = open(MULTI);
    assert.strictEqual(a.confirm.disabled, true);
    a.click(0); assert.deepStrictEqual(a.results, []);
    a.click(2); a.confirm.onclick(); a.confirm.onclick();
    assert.deepStrictEqual(a.results, [true]);
  },
  'mehrere richtige: unvollständig oder zu viel ist falsch': async () => {
    for (const sel of [[0], [0, 1], [0, 1, 2]]) {
      const a = open(MULTI); a.click(...sel); a.confirm.onclick();
      assert.deepStrictEqual(a.results, [false]);
    }
  },
  'Auswahl lässt sich zurücknehmen': async () => {
    const a = open(MULTI); a.click(1, 1);
    assert.strictEqual(a.confirm.disabled, true);
    a.click(0, 2); a.confirm.onclick();
    assert.deepStrictEqual(a.results, [true]);
  },
  'Zeitablauf sperrt die Auswahl und zeigt die Lösung': async () => {
    const a = open(MULTI); a.click(0); a.api.finish(); a.click(2); a.confirm.onclick();
    assert.deepStrictEqual(a.results, []);
    assert.deepStrictEqual(a.answers.map(b => b.classList.contains('correct')), [true, false, true, false]);
  },
};
