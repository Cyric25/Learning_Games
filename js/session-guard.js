/* ============================================================================
 * session-guard.js — gemeinsame Beitritts-/Reset-Regel für Schülergeräte
 * ============================================================================
 * Verbindlich für alle Spiele mit festen Teams auf Schülergeräten
 * (Risiko-Quiz, QuizPfad, Leiterspiel, Schiffeversenken, Labyrinth):
 *
 *  1. Beitreten erst nach Spielstart: Solange das Spiel im Setup ist, sieht
 *     das Schülergerät nur „Warte auf den Spielstart…" — die Teamwahl kommt
 *     erst, wenn die Lehrkraft startet (sonst wählen Schüler Teams, die im
 *     Spiel gar nicht vorkommen).
 *  2. Reset durch die Lehrkraft: Jedes Gerät, das das Spiel bereits laufend
 *     gesehen hat, wird abgemeldet und landet wieder auf der Code-Eingabe.
 *     Erkennung: Spiel wieder im Setup ODER `resetCount` hat sich geändert
 *     (fängt auch Reset + schnellen Neustart zwischen zwei Polls ab).
 *  Tafel-/Board-Ansichten werden nicht abgemeldet (sie warten einfach).
 *
 * Lehrkraft-Seite: bei JEDEM Zurücksetzen `sgMarkReset(state)` aufrufen.
 * Schüler-Seite:   pro Gerät einen Guard anlegen und in jedem State-Update
 *                  ZUERST `guard.check(state)` aufrufen.
 *
 *   const guard = sgCreateGuard({
 *     isStarted: s => s.phase !== 'setup',      // spielspezifisch
 *     loginUrl:  'index.html',                  // Seite mit Code-Eingabe
 *     storageKeys: () => ['qp_myteam_' + code], // gespeicherte Teamwahl löschen
 *     onKick:    () => { sub && sub.unsubscribe(); },  // Sync stoppen
 *     showMessage: msg => showWait(msg),        // Meldung anzeigen
 *     exempt:    isBoardView                    // Tafel: nie abmelden
 *   });
 *   function onUpdate(s) {
 *     const r = guard.check(s);
 *     if (r === 'kicked') return;
 *     if (r === 'waiting') { showWait(SG_WAIT_TEXT); return; }
 *     ... // 'started' → normale Logik inkl. Teamwahl
 *   }
 * ========================================================================== */

var SG_WAIT_TEXT  = '⏳ Warte auf den Spielstart… Sobald die Lehrkraft das Spiel startet, kannst du dein Team wählen.';
var SG_RESET_TEXT = '🔄 Das Spiel wurde zurückgesetzt. Bitte den Spielcode neu eingeben…';

/** Lehrkraft: beim Zurücksetzen aufrufen (vor dem Speichern). */
function sgMarkReset(state) {
  if (!state) return state;
  state.resetCount = (state.resetCount || 0) + 1;
  if (Array.isArray(state.takenTeams)) state.takenTeams = [];
  return state;
}

/** Schülergerät: Guard anlegen (siehe Kopfkommentar). */
function sgCreateGuard(opts) {
  var o = opts || {};
  var seenStarted = false;
  var knownReset  = null;
  var kicked      = false;

  function kick() {
    if (kicked) return;
    kicked = true;
    try { (o.storageKeys ? o.storageKeys() : []).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    try { if (o.onKick) o.onKick(); } catch (e) {}
    try { if (o.showMessage) o.showMessage(SG_RESET_TEXT); } catch (e) {}
    setTimeout(function () { window.location.href = o.loginUrl || 'index.html'; }, o.delayMs != null ? o.delayMs : 2500);
  }

  return {
    /** → 'kicked' | 'waiting' | 'started' */
    check: function (state) {
      if (kicked) return 'kicked';
      if (!state) return 'waiting';
      var exempt  = typeof o.exempt === 'function' ? o.exempt() : !!o.exempt;
      var started = !!o.isStarted(state);
      var rc      = state.resetCount || 0;
      if (!exempt && seenStarted && (!started || (knownReset !== null && rc !== knownReset))) {
        kick();
        return 'kicked';
      }
      if (!started) { seenStarted = false; return 'waiting'; }
      seenStarted = true;
      knownReset  = rc;
      return 'started';
    },
    isKicked: function () { return kicked; },
    kick: kick
  };
}
