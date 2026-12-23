/* mc-options.js — Antwortauswahl bei Multiple-Choice-Fragen (play.html + solo.html)
 *
 * labMcOptions(container, q, onDone) zeichnet die Antworten:
 *  - eine richtige Antwort: ein Klick wertet sofort
 *  - mehrere richtige (mcIsMulti): antippen wählt an/ab, „Auswahl bestätigen“ wertet;
 *    richtig nur, wenn genau alle richtigen gewählt sind (mcIsCorrect)
 * onDone(correct) wird höchstens einmal aufgerufen.
 * Rückgabe { finish() }: sperrt die Auswahl und zeigt die Lösung, z. B. bei Zeitablauf.
 */
function labMcOptions(container, q, onDone) {
  const multi = mcIsMulti(q);
  const right = mcCorrectSet(q);
  const picked = new Set();
  const btns = [];
  let done = false, hint = null, confirmBtn = null;

  container.innerHTML = '';
  container.classList.toggle('mc-multi', multi);

  function finish() {
    if (done) return;
    done = true;
    btns.forEach((btn, i) => {
      btn.disabled = true;
      btn.classList.remove('mc-selected');
      if (right.has(i)) btn.classList.add('correct');
      else if (picked.has(i)) btn.classList.add('wrong');
    });
    if (hint) hint.style.display = 'none';
    if (confirmBtn) confirmBtn.style.display = 'none';
  }
  function submit() {
    if (done || !picked.size) return;
    finish();
    onDone(mcIsCorrect(q, [...picked]));
  }

  if (multi) {
    hint = document.createElement('div');
    hint.className = 'mc-multi-hint';
    hint.textContent = '☑ Mehrere Antworten sind richtig – alle auswählen, dann bestätigen.';
    container.appendChild(hint);
  }
  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'answer-btn';
    btn.innerHTML = renderRichContent(opt);
    btn.onclick = () => {
      if (done) return;
      if (!multi) { picked.add(i); submit(); return; }
      if (picked.has(i)) picked.delete(i); else picked.add(i);
      btn.classList.toggle('mc-selected', picked.has(i));
      confirmBtn.disabled = picked.size === 0;
    };
    btns.push(btn);
    container.appendChild(btn);
  });
  if (multi) {
    confirmBtn = document.createElement('button');
    confirmBtn.className = 'answer-btn mc-confirm-btn';
    confirmBtn.textContent = '✓ Auswahl bestätigen';
    confirmBtn.disabled = true;
    confirmBtn.onclick = submit;
    container.appendChild(confirmBtn);
  }
  return { finish };
}
