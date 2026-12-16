/* mc-utils.js — gemeinsame Multiple-Choice-Helfer für alle Quiz-Spiele
 *
 * mcNormalize(q)      → normalisierte KOPIE einer Frage:
 *                        - correctIndex / correctIndices werden zu gültigen
 *                          Integer-Indizes (auch "2" als String → 2)
 *                        - Multi-Correct (correctIndices) bleibt erhalten,
 *                          correctIndex = erster richtiger Index
 *                        - MC ohne gültige Lösung (null, außerhalb der
 *                          Optionen) wird zur OFFENEN Frage (type 'open') —
 *                          statt still "Option A ist richtig" (??0-Falle,
 *                          siehe docs/datenformate.md)
 * mcIsMulti(q)        → true, wenn mehrere Antworten richtig sind
 * mcCorrectSet(q)     → Set der richtigen Indizes
 * mcIsCorrect(q, sel) → sel (Zahl oder Array) exakt = Menge der richtigen
 *
 * Nicht-MC-Fragen werden unverändert zurückgegeben.
 */
(function (global) {
  function isMcType(t) { return t === 'mc' || t === 'multiple_choice'; }

  function mcNormalize(q) {
    if (!q || !isMcType(q.type)) return q;
    const n = Array.isArray(q.options) ? q.options.length : 0;
    const toIdx = v => {
      const i = (typeof v === 'string' && v.trim() !== '') ? Number(v) : v;
      return Number.isInteger(i) && i >= 0 && i < n ? i : null;
    };
    const multi = Array.isArray(q.correctIndices)
      ? [...new Set(q.correctIndices.map(toIdx).filter(i => i !== null))].sort((a, b) => a - b)
      : [];
    const single = toIdx(q.correctIndex);
    if (!n || (!multi.length && single === null)) {
      // Keine gültige Lösung markiert → Lehrkraft wertet manuell
      return Object.assign({}, q, { type: q.type === 'multiple_choice' ? 'offen' : 'open' });
    }
    const out = Object.assign({}, q, { correctIndex: multi.length ? multi[0] : single });
    if (multi.length > 1) out.correctIndices = multi;
    else delete out.correctIndices; // eine einzige Richtige = normale MC
    return out;
  }

  function mcIsMulti(q) {
    return !!q && Array.isArray(q.correctIndices) && q.correctIndices.length > 1;
  }

  function mcCorrectSet(q) {
    if (q && Array.isArray(q.correctIndices) && q.correctIndices.length > 0) return new Set(q.correctIndices);
    return new Set(q && Number.isInteger(q.correctIndex) ? [q.correctIndex] : []);
  }

  function mcIsCorrect(q, sel) {
    const arr = Array.isArray(sel) ? sel : [sel];
    const chosen = new Set(arr.filter(i => Number.isInteger(i)));
    const cs = mcCorrectSet(q);
    if (!cs.size || chosen.size !== cs.size) return false;
    for (const i of chosen) if (!cs.has(i)) return false;
    return true;
  }

  global.mcNormalize = mcNormalize;
  global.mcIsMulti = mcIsMulti;
  global.mcCorrectSet = mcCorrectSet;
  global.mcIsCorrect = mcIsCorrect;
})(window);
