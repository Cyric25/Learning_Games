/* ─────────────────────────────────────────────────────────────
   lp-gate.js — Passwort-Sperre für Lehrkraft-Seiten (Editoren)

   Einbindung: im <head> als ERSTES Script, ohne defer/async:
     <script src="js/lp-gate.js"></script>   (Pfadtiefe beachten)
   Optional: data-back="../spiele.html" am <script>-Tag (Ziel für „Abbrechen").

   Teilt den Lehrermodus mit spiele.html (sessionStorage 'spiele_lp_mode').
   Wer dort schon entsperrt hat, sieht keine Abfrage.

   Hinweis: rein clientseitig — verhindert den Direkteinstieg per URL,
   ist aber kein Schutz gegen jemanden, der den Quelltext liest.
   Schreibzugriffe sichert api.php zusätzlich über den Admin-Key.
   ───────────────────────────────────────────────────────────── */
(function () {
  var KEY = 'spiele_lp_mode';
  var PW  = 'LP@FOS';
  var script = document.currentScript;
  var back = (script && script.getAttribute('data-back')) || 'spiele.html';

  if (sessionStorage.getItem(KEY) === '1') return;

  var root = document.documentElement;
  root.classList.add('lp-locked');

  var css = document.createElement('style');
  css.textContent =
    'html.lp-locked body > *:not(#lp-gate){display:none !important}' +
    '#lp-gate{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;' +
      'padding:1.5rem;background:var(--bg-primary,#1a1a2e);font-family:system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '#lp-gate .lp-box{width:100%;max-width:380px;background:var(--bg-secondary,#16213e);color:var(--text-primary,#fff);' +
      'border:1px solid var(--border,rgba(255,255,255,.12));border-radius:16px;padding:2rem;box-shadow:0 20px 60px rgba(0,0,0,.35);text-align:center}' +
    '#lp-gate h2{margin:0 0 .4rem;font-size:1.35rem}' +
    '#lp-gate p{margin:0 0 1.2rem;color:var(--text-secondary,#a8a8b3);font-size:.92rem}' +
    '#lp-gate input{width:100%;box-sizing:border-box;padding:.75rem 1rem;font-size:1rem;border-radius:10px;' +
      'border:2px solid var(--border,rgba(255,255,255,.12));background:var(--input-bg,rgba(255,255,255,.06));color:inherit;outline:none}' +
    '#lp-gate input:focus{border-color:var(--accent,#e94560)}' +
    '#lp-gate .lp-err{color:var(--danger,#e74c3c);font-size:.85rem;min-height:1.2em;margin:.5rem 0 .2rem}' +
    '#lp-gate .lp-row{display:flex;gap:.6rem;margin-top:.6rem}' +
    '#lp-gate button{flex:1;padding:.7rem;border-radius:10px;font-size:.95rem;font-weight:600;cursor:pointer;border:1px solid var(--border,rgba(255,255,255,.12))}' +
    '#lp-gate .lp-cancel{background:transparent;color:inherit}' +
    '#lp-gate .lp-ok{background:var(--accent,#e94560);border-color:var(--accent,#e94560);color:#fff}';
  (document.head || root).appendChild(css);

  function build() {
    var gate = document.createElement('div');
    gate.id = 'lp-gate';
    gate.innerHTML =
      '<form class="lp-box" autocomplete="off">' +
        '<h2>🔒 Lehrermodus</h2>' +
        '<p>Diese Seite ist nur für Lehrkräfte. Bitte Passwort eingeben.</p>' +
        '<input type="password" id="lp-gate-pw" placeholder="Passwort" autofocus>' +
        '<div class="lp-err" id="lp-gate-err"></div>' +
        '<div class="lp-row">' +
          '<button type="button" class="lp-cancel">Zurück</button>' +
          '<button type="submit" class="lp-ok">Entsperren</button>' +
        '</div>' +
      '</form>';
    document.body.appendChild(gate);
    var input = gate.querySelector('#lp-gate-pw');
    var err = gate.querySelector('#lp-gate-err');
    gate.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (input.value === PW) {
        sessionStorage.setItem(KEY, '1');
        gate.remove();
        root.classList.remove('lp-locked');
      } else {
        err.textContent = 'Falsches Passwort.';
        input.value = '';
        input.focus();
      }
    });
    gate.querySelector('.lp-cancel').addEventListener('click', function () {
      window.location.href = back;
    });
    input.focus();
  }

  if (document.body) build();
  else document.addEventListener('DOMContentLoaded', build);
})();
