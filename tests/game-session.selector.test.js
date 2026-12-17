'use strict';
// Kern-Tests fuer gsCreateSelector (js/game-session.js) – Vertrag nach
// PLAN-spielverwaltung.md Abschnitt 4.3. Vorbilder: showGameSelector, createNewGame,
// _gsEnter, _gsDelete, joinAsStudent, showCodeBanner, resetToSelector in
// quizpfad/js/quizpfad.js und just-one/js/game.js; Markup nach CLAUDE.md.
// Diese Tests sind die Spezifikation – nicht abaendern, damit sie bestehen.
const assert = require('assert');
const { createEnv } = require('./helpers/fake-env');

const plain = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const HOUR = 3600000;
const iso = msAgo => new Date(Date.now() - msAgo).toISOString();

// Storage-Attrappe mit der oeffentlichen API, die der Spielwaehler nutzt
function mockStorage(registry, games) {
  const calls = [];
  let code = null;
  return {
    calls,
    registry: registry || {},
    setCode: c => { code = c ? String(c).toUpperCase() : null; calls.push(['setCode', c]); },
    getCode: () => code,
    generateCode: () => 'AB12',
    loadGamesRegistry: async () => { calls.push(['registry']); return registry || {}; },
    save: async gs => { calls.push(['save', plain(gs)]); return { ok: true, rev: 1 }; },
    load: async c => { calls.push(['load', c]); return (games && games[c]) || null; },
    deleteGame: async c => { calls.push(['deleteGame', c]); if (registry) delete registry[c]; },
  };
}

// Umgebung + Kern laden; extra ueberschreibt/ergaenzt die Konfiguration
function setup(registry, games, extra) {
  const env = createEnv({ protocol: 'http:' });
  env.load('js/game-session.js');
  assert.strictEqual(typeof env.ctx.gsCreateSelector, 'function', 'gsCreateSelector muss global sein');
  const storage = mockStorage(registry, games);
  const log = { screens: [], created: [], entered: [], alerts: [], confirms: [] };
  env.ctx.alert = m => { log.alerts.push(m); };
  const sel = env.ctx.gsCreateSelector(Object.assign({
    storage,
    viewUrl: c => 'view.html?code=' + c,
    pageUrl: c => 'index.html' + (c ? '?code=' + c : ''),
    statusLabels: { playing: '🟢 Läuft', finished: '🏁 Beendet' },
    createSkeleton: c => ({ meta: { gameCode: c, title: 'QuizPfad', createdAt: '2026-01-01T00:00:00.000Z' }, phase: 'setup', teams: [] }),
    onEnter: async (c, gs) => { log.entered.push([c, plain(gs)]); },
    onCreated: async (c, gs) => { log.created.push([c, plain(gs)]); },
    showScreen: id => { log.screens.push(id); },
    confirmDelete: c => { log.confirms.push(c); return true; },
  }, extra || {}));
  return { env, storage, sel, log };
}

const list = env => env.el('gs-game-list').innerHTML;

module.exports = {
  'Konfiguration: fehlendes storage wirft einen Fehler': async () => {
    const env = createEnv({ protocol: 'http:' });
    env.load('js/game-session.js');
    assert.throws(() => env.ctx.gsCreateSelector({}), /gsCreateSelector: storage/);
  },

  'show: zeigt Screen game-selector und erst "Lade Spiele…", dann die Karten': async () => {
    let release;
    const gate = new Promise(r => { release = r; });
    const reg = { AB12: { title: 'T', status: 'setup', updatedAt: iso(HOUR) } };
    const { env, storage, sel, log } = setup(reg);
    storage.loadGamesRegistry = async () => { await gate; return reg; };
    const p = sel.show();
    await env.flush();
    assert.deepStrictEqual(log.screens, ['game-selector']);
    assert.ok(list(env).includes('Lade Spiele…'), 'Ladehinweis');
    release();
    await p;
    assert.ok(list(env).includes('AB12'));
    assert.ok(!list(env).includes('Lade Spiele…'));
  },

  'show: leere Registry zeigt "Noch keine Spiele vorhanden."': async () => {
    const { env, sel } = setup({});
    await sel.show();
    assert.ok(list(env).includes('Noch keine Spiele vorhanden.'));
    assert.ok(list(env).includes('gs-empty'));
    assert.ok(!list(env).includes('gs-game-card'));
  },

  'show: Karte hat Code, Titel und das kanonische Markup mit onclick-Handlern': async () => {
    const { env, sel } = setup({ AB12: { title: 'Mathe 3a', status: 'playing', updatedAt: iso(HOUR) } });
    await sel.show();
    const h = list(env);
    assert.ok(h.includes('<div class="gs-game-card" onclick="window._gsEnter(\'AB12\')">'), 'Karte + _gsEnter');
    assert.ok(h.includes('<div class="gs-game-code">AB12</div>'));
    assert.ok(h.includes('<div class="gs-game-info">'));
    assert.ok(h.includes('<div class="gs-game-title">Mathe 3a</div>'));
    assert.ok(h.includes('<div class="gs-game-meta">'));
    assert.ok(h.includes('<div class="gs-game-actions">'));
    assert.ok(h.includes('<button class="gs-btn-delete" onclick="event.stopPropagation();window._gsDelete(\'AB12\')">✕</button>'));
  },

  'show: Titel wird HTML-escaped': async () => {
    const { env, sel } = setup({ AB12: { title: '<b>"x"</b> & y', status: 'setup', updatedAt: iso(HOUR) } });
    await sel.show();
    const h = list(env);
    assert.ok(h.includes('&lt;b&gt;&quot;x&quot;&lt;/b&gt; &amp; y'), 'escaped: ' + h);
    assert.ok(!h.includes('<b>'));
  },

  'show: fehlender Titel faellt auf defaultTitle bzw. "Spiel" zurueck': async () => {
    const a = setup({ AB12: { status: 'setup', updatedAt: iso(HOUR) } });
    await a.sel.show();
    assert.ok(list(a.env).includes('<div class="gs-game-title">Spiel</div>'));
    const b = setup({ AB12: { status: 'setup', updatedAt: iso(HOUR) } }, null, { defaultTitle: 'QuizPfad' });
    await b.sel.show();
    assert.ok(list(b.env).includes('<div class="gs-game-title">QuizPfad</div>'));
  },

  'show: Statuslabel aus statusLabels, sonst "⚙ Setup"': async () => {
    const { env, sel } = setup({
      AA11: { title: 'a', status: 'playing', updatedAt: iso(HOUR) },
      BB22: { title: 'b', status: 'lobby', updatedAt: iso(2 * HOUR) },
      CC33: { title: 'c', status: 'finished', updatedAt: iso(3 * HOUR) },
    });
    await sel.show();
    const h = list(env);
    assert.ok(/AA11[\s\S]*?🟢 Läuft[\s\S]*?BB22/.test(h), 'playing');
    assert.ok(/BB22[\s\S]*?⚙ Setup[\s\S]*?CC33/.test(h), 'unbekannter Status → Setup');
    assert.ok(/CC33[\s\S]*?🏁 Beendet/.test(h), 'finished');
  },

  'show: eigene statusLabels (z. B. lobby) werden verwendet': async () => {
    const { env, sel } = setup({ AB12: { title: 'a', status: 'lobby', updatedAt: iso(HOUR) } }, null,
      { statusLabels: { lobby: '🕓 Warteraum' } });
    await sel.show();
    assert.ok(list(env).includes('🕓 Warteraum'));
    assert.ok(!list(env).includes('⚙ Setup'));
  },

  'show: Datum im Format de-AT (Tag, Monat, Jahr, Stunde, Minute)': async () => {
    const ts = iso(5 * HOUR);
    const { env, sel } = setup({ AB12: { title: 'a', status: 'setup', updatedAt: ts } });
    await sel.show();
    const exp = new Date(ts).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    assert.ok(exp.length > 5);
    assert.ok(list(env).includes(exp), 'erwartet Datum "' + exp + '"');
  },

  'show: Ablaufhinweis "· Xh Ym übrig" nur bei Restzeit > 0': async () => {
    const { env, sel } = setup({
      NEW1: { title: 'neu', status: 'setup', updatedAt: iso(2 * HOUR) },     // ~22h Rest
      OLD2: { title: 'alt', status: 'setup', updatedAt: iso(30 * HOUR) },    // abgelaufen
    });
    await sel.show();
    const h = list(env);
    const cards = h.split('gs-game-card').filter(x => x.includes('gs-game-code'));
    const nw = cards.find(x => x.includes('NEW1'));
    const old = cards.find(x => x.includes('OLD2'));
    assert.ok(/ · (21|22)h \d+m übrig/.test(nw), 'Ablaufhinweis: ' + nw);
    assert.ok(!old.includes('übrig'), 'kein Hinweis bei abgelaufen');
  },

  'show: Ablauf-Basis ist updatedAt, sonst createdAt (und kein Hinweis ohne beides)': async () => {
    const { env, sel } = setup({
      CR11: { title: 'c', status: 'setup', createdAt: iso(HOUR) },
      NO22: { title: 'n', status: 'setup' },
    });
    await sel.show();
    const cards = list(env).split('gs-game-card').filter(x => x.includes('gs-game-code'));
    assert.ok(cards.find(x => x.includes('CR11')).includes('übrig'), 'createdAt zaehlt');
    assert.ok(!cards.find(x => x.includes('NO22')).includes('übrig'), 'ohne Zeitstempel kein Hinweis');
  },

  'show: Sortierung nach updatedAt||createdAt absteigend (neuestes zuerst)': async () => {
    const { env, sel } = setup({
      OLD1: { title: 'o', status: 'setup', updatedAt: iso(10 * HOUR) },
      MID2: { title: 'm', status: 'setup', createdAt: iso(5 * HOUR) },
      NEW3: { title: 'n', status: 'setup', updatedAt: iso(1 * HOUR) },
    });
    await sel.show();
    const h = list(env);
    const i = c => h.indexOf('<div class="gs-game-code">' + c + '</div>');
    assert.ok(i('NEW3') >= 0 && i('NEW3') < i('MID2') && i('MID2') < i('OLD1'), 'Reihenfolge');
  },

  'joinAsStudent: Code mit weniger als 4 Zeichen → Fehlertext, keine Navigation': async () => {
    const { env, sel } = setup({});
    const before = env.location.href;
    env.el('gs-code-input').value = 'ab1';
    sel.joinAsStudent();
    assert.strictEqual(env.el('gs-join-error').textContent, 'Bitte 4-stelligen Code eingeben.');
    assert.strictEqual(env.location.href, before);
    env.el('gs-code-input').value = '';
    sel.joinAsStudent();
    assert.strictEqual(env.el('gs-join-error').textContent, 'Bitte 4-stelligen Code eingeben.');
  },

  'joinAsStudent: "ab12" → Navigation zu viewUrl("AB12"), Fehlertext geleert': async () => {
    const { env, sel } = setup({});
    env.el('gs-join-error').textContent = 'alt';
    env.el('gs-code-input').value = ' ab12 ';
    sel.joinAsStudent();
    assert.strictEqual(env.location.href, 'view.html?code=AB12');
    assert.strictEqual(env.el('gs-join-error').textContent, '');
  },

  'joinAsStudent: Sonderzeichen werden entfernt, eigene viewUrl wird genutzt': async () => {
    const { env, sel } = setup({}, null, { viewUrl: c => 'board.html?code=' + c });
    env.el('gs-code-input').value = 'a-b 1_2';
    sel.joinAsStudent();
    assert.strictEqual(env.location.href, 'board.html?code=AB12');
  },

  'create: speichert createSkeleton(code), setzt Code, URL, ruft onCreated': async () => {
    const { env, storage, sel, log } = setup({});
    const code = await sel.create();
    assert.strictEqual(code, 'AB12');
    assert.strictEqual(storage.getCode(), 'AB12');
    const saves = storage.calls.filter(c => c[0] === 'save');
    assert.strictEqual(saves.length, 1);
    assert.deepStrictEqual(saves[0][1], { meta: { gameCode: 'AB12', title: 'QuizPfad', createdAt: '2026-01-01T00:00:00.000Z' }, phase: 'setup', teams: [] });
    assert.ok(storage.calls.findIndex(c => c[0] === 'setCode') < storage.calls.findIndex(c => c[0] === 'save'), 'Code vor save gesetzt');
    assert.strictEqual(env.history.last, 'index.html?code=AB12');
    assert.strictEqual(log.created.length, 1);
    assert.strictEqual(log.created[0][0], 'AB12');
    assert.deepStrictEqual(log.created[0][1], saves[0][1], 'onCreated bekommt den Skeleton-Stand');
  },

  'create: onCreated erst NACH dem Speichern': async () => {
    const order = [];
    const { storage, sel } = setup({}, null, { onCreated: async () => { order.push('created'); } });
    const origSave = storage.save;
    storage.save = async gs => { await origSave(gs); order.push('saved'); };
    await sel.create();
    assert.deepStrictEqual(order, ['saved', 'created']);
  },

  'create: funktioniert mit echter Storage-Fabrik (localStorage-Fallback)': async () => {
    const env = createEnv({ protocol: 'file:' });
    env.load('js/game-session.js');
    const core = env.ctx.gsCreateStorage({ apiPrefix: 'qp-', lsKey: c => 'qp_gs_' + c, lsScanPrefix: 'qp_gs_', defaultTitle: 'QuizPfad' });
    const sel = env.ctx.gsCreateSelector({
      storage: core,
      createSkeleton: c => ({ meta: { gameCode: c, title: 'QuizPfad', createdAt: new Date().toISOString() }, phase: 'setup' }),
      showScreen: () => {},
    });
    const code = await sel.create();
    assert.ok(/^[A-HJ-NP-Z2-9]{4}$/.test(code), 'Code ' + code);
    assert.strictEqual(JSON.parse(env.localStorage.getItem('qp_gs_' + code)).meta.gameCode, code);
    await sel.show();
    assert.ok(list(env).includes(code), 'neues Spiel steht in der Liste');
    assert.ok(list(env).includes('QuizPfad'));
  },

  'enter: lädt das Spiel, setzt Code und URL, ruft onEnter(code, gs)': async () => {
    const gs = { meta: { gameCode: 'AB12', title: 'X' }, phase: 'playing' };
    const { env, storage, sel, log } = setup({}, { AB12: gs });
    await sel.enter('AB12');
    assert.strictEqual(storage.getCode(), 'AB12');
    assert.ok(storage.calls.some(c => c[0] === 'load' && c[1] === 'AB12'));
    assert.strictEqual(env.history.last, 'index.html?code=AB12');
    assert.deepStrictEqual(log.entered, [['AB12', gs]]);
    assert.deepStrictEqual(log.alerts, []);
  },

  'enter: fehlendes Spiel → alert, Spielwähler wird gezeigt, onEnter nicht gerufen': async () => {
    const { env, sel, log } = setup({ ZZ99: { title: 'z', status: 'setup', updatedAt: iso(HOUR) } }, {});
    await sel.enter('AB12');
    assert.deepStrictEqual(log.alerts, ['Spiel nicht gefunden.']);
    assert.deepStrictEqual(log.entered, []);
    assert.deepStrictEqual(log.screens, ['game-selector']);
    assert.ok(list(env).includes('ZZ99'), 'Liste neu gerendert');
  },

  'remove: fragt confirmDelete, löscht, rendert die Liste neu': async () => {
    const reg = {
      AB12: { title: 'a', status: 'setup', updatedAt: iso(HOUR) },
      CD34: { title: 'b', status: 'setup', updatedAt: iso(2 * HOUR) },
    };
    const { env, storage, sel, log } = setup(reg);
    await sel.show();
    assert.ok(list(env).includes('AB12'));
    await sel.remove('AB12');
    assert.deepStrictEqual(log.confirms, ['AB12']);
    assert.ok(storage.calls.some(c => c[0] === 'deleteGame' && c[1] === 'AB12'));
    assert.ok(!list(env).includes('AB12'), 'gelöschtes Spiel verschwindet');
    assert.ok(list(env).includes('CD34'));
  },

  'remove: bei Abbruch wird nichts gelöscht': async () => {
    const reg = { AB12: { title: 'a', status: 'setup', updatedAt: iso(HOUR) } };
    const { env, storage, sel } = setup(reg, null, { confirmDelete: () => false });
    await sel.show();
    await sel.remove('AB12');
    assert.ok(!storage.calls.some(c => c[0] === 'deleteGame'));
    assert.ok(list(env).includes('AB12'));
  },

  'remove: Standard-confirmDelete nutzt confirm() mit "Spiel CODE wirklich löschen?"': async () => {
    const reg = { AB12: { title: 'a', status: 'setup', updatedAt: iso(HOUR) } };
    const env = createEnv({ protocol: 'http:' });
    env.load('js/game-session.js');
    const asked = [];
    env.ctx.confirm = m => { asked.push(m); return false; };
    const storage = mockStorage(reg);
    const sel = env.ctx.gsCreateSelector({ storage, showScreen: () => {} });
    await sel.remove('AB12');
    assert.deepStrictEqual(asked, ['Spiel AB12 wirklich löschen?']);
    assert.ok(!storage.calls.some(c => c[0] === 'deleteGame'));
  },

  'showCodeBanner: ohne aktiven Code wird nichts erzeugt': async () => {
    const { env, sel } = setup({});
    sel.showCodeBanner();
    assert.strictEqual(env.document.body.children.length, 0);
  },

  'showCodeBanner: erzeugt #code-banner einmalig, danach nur .code-val aktualisieren': async () => {
    const { env, storage, sel } = setup({});
    storage.setCode('AB12');
    sel.showCodeBanner();
    assert.strictEqual(env.document.body.children.length, 1);
    const b = env.el('code-banner');
    assert.strictEqual(b.id, 'code-banner');
    assert.ok(b.innerHTML.includes('📱 Schüler:'));
    assert.ok(b.innerHTML.includes('class="code-val"'));
    assert.ok(b.innerHTML.includes('view.html?code=AB12'), 'Link zur Schüleransicht');
    assert.strictEqual(b.querySelector('.code-val').textContent, 'AB12');
    storage.setCode('CD34');
    sel.showCodeBanner();
    sel.showCodeBanner();
    assert.strictEqual(env.document.body.children.length, 1, 'kein zweites Banner');
    assert.strictEqual(env.el('code-banner').querySelector('.code-val').textContent, 'CD34');
  },

  'showCodeBanner: zusätzliche bannerLinks erscheinen im Banner': async () => {
    const { env, storage, sel } = setup({}, null, {
      bannerLinks: [{ label: 'Ansicht ↗', url: c => 'view.html?code=' + c }, { label: 'Tafel ↗', url: c => 'board.html?code=' + c }],
    });
    storage.setCode('AB12');
    sel.showCodeBanner();
    const h = env.el('code-banner').innerHTML;
    assert.ok(h.includes('href="view.html?code=AB12"') && h.includes('Ansicht ↗'));
    assert.ok(h.includes('href="board.html?code=AB12"') && h.includes('Tafel ↗'));
  },

  'resetToSelector: Code löschen, URL zurück, Banner entfernen, Liste zeigen': async () => {
    const reg = { ZZ99: { title: 'z', status: 'setup', updatedAt: iso(HOUR) } };
    const { env, storage, sel, log } = setup(reg);
    storage.setCode('AB12');
    sel.showCodeBanner();
    assert.strictEqual(env.document.body.children.length, 1);
    await sel.resetToSelector();
    assert.strictEqual(storage.getCode(), null);
    assert.strictEqual(env.history.last, 'index.html');
    assert.strictEqual(env.el('code-banner').parentNode, null, 'Banner nicht mehr im DOM');
    assert.deepStrictEqual(log.screens, ['game-selector']);
    assert.ok(list(env).includes('ZZ99'));
  },

  'resetToSelector: ruft onReset (z. B. Abo beenden) vor dem Zurücksetzen': async () => {
    const order = [];
    const { storage, sel } = setup({}, null, { onReset: () => { order.push('reset:' + storage.getCode()); } });
    storage.setCode('AB12');
    await sel.resetToSelector();
    assert.deepStrictEqual(order, ['reset:AB12']);
    assert.strictEqual(storage.getCode(), null);
  },

  // ---- AP-1.fix1 (Review Phase 1: M4, M5, G8) ------------------------------
  'showCodeBanner: ohne neue Optionen exakt das bisherige Markup und der bisherige Inline-Stil': async () => {
    const { env, storage, sel } = setup({});
    storage.setCode('AB12');
    sel.showCodeBanner();
    const b = env.el('code-banner');
    assert.strictEqual(b.style.cssText, 'position:fixed;bottom:12px;right:12px;z-index:999;background:var(--bg-card,#1a2744);color:var(--text-primary,#fff);border-radius:12px;padding:10px 16px;font-size:.85rem;box-shadow:0 2px 12px rgba(0,0,0,.4);display:flex;align-items:center;gap:10px;');
    assert.strictEqual(b.innerHTML, '<span>📱 Schüler:</span><strong class="code-val" style="font-size:1.2rem;letter-spacing:2px">AB12</strong>' +
      '<a href="view.html?code=AB12" target="_blank" style="color:var(--accent);font-size:.8rem;text-decoration:none">Link ↗</a>');
  },

  'showCodeBanner: bannerId setzt die id (Erzeugen, Aktualisieren, resetToSelector)': async () => {
    const { env, storage, sel } = setup({}, null, { bannerId: 'ls-code-banner' });
    storage.setCode('AB12');
    sel.showCodeBanner();
    assert.strictEqual(env.document.body.children.length, 1);
    const b = env.document.body.children[0];
    assert.strictEqual(b.id, 'ls-code-banner');
    assert.strictEqual(env.el('ls-code-banner'), b, 'per eigener id auffindbar');
    storage.setCode('CD34');
    sel.showCodeBanner();
    assert.strictEqual(env.document.body.children.length, 1, 'kein zweites Banner');
    assert.strictEqual(b.querySelector('.code-val').textContent, 'CD34');
    await sel.resetToSelector();
    assert.strictEqual(b.parentNode, null, 'resetToSelector entfernt das Banner mit eigener id');
  },

  'showCodeBanner: bannerStyle null → kein Inline-Stil (Container, .code-val, Links), Spiel-CSS gilt': async () => {
    const { env, storage, sel } = setup({}, null, {
      bannerStyle: null,
      bannerLinks: [{ label: 'Ansicht ↗', url: c => 'view.html?code=' + c }, { label: 'Tafel ↗', url: c => 'board.html?code=' + c }],
    });
    storage.setCode('AB12');
    sel.showCodeBanner();
    const b = env.el('code-banner');
    assert.strictEqual(b.style.cssText, '', 'kein Inline-Stil am Container');
    assert.ok(!b.innerHTML.includes('style='), 'kein Inline-Stil im Inhalt: ' + b.innerHTML);
    assert.ok(b.innerHTML.includes('<strong class="code-val">AB12</strong>'));
    assert.ok(b.innerHTML.includes('<a href="board.html?code=AB12" target="_blank">Tafel ↗</a>'));
    storage.setCode('CD34');
    sel.showCodeBanner();
    assert.strictEqual(b.querySelector('.code-val').textContent, 'CD34');
  },

  'showCodeBanner: eigener bannerStyle-String ersetzt den Container-Stil': async () => {
    const { env, storage, sel } = setup({}, null, { bannerStyle: 'position:fixed;top:0;' });
    storage.setCode('AB12');
    sel.showCodeBanner();
    assert.strictEqual(env.el('code-banner').style.cssText, 'position:fixed;top:0;');
  },

  'showCodeBanner: renderBanner(code) liefert das innere HTML, Aktualisierung über .code-val': async () => {
    const calls = [];
    const { env, storage, sel } = setup({}, null, {
      bannerStyle: null,
      renderBanner: c => { calls.push(c); return '<span class="lbl">Code</span><b class="code-val">' + c + '</b>'; },
    });
    storage.setCode('AB12');
    sel.showCodeBanner();
    const b = env.el('code-banner');
    assert.strictEqual(b.innerHTML, '<span class="lbl">Code</span><b class="code-val">AB12</b>');
    storage.setCode('CD34');
    sel.showCodeBanner();
    assert.deepStrictEqual(calls, ['AB12'], 'Hook nur beim Erzeugen');
    assert.strictEqual(b.querySelector('.code-val').textContent, 'CD34');
    assert.strictEqual(env.document.body.children.length, 1);
  },

  'show: expiryHint false → kein Ablaufhinweis, Standard true': async () => {
    const reg = () => ({ NEW1: { title: 'neu', status: 'setup', updatedAt: iso(2 * HOUR) } });
    let { env, sel } = setup(reg(), null, { expiryHint: false });
    await sel.show();
    assert.ok(list(env).includes('NEW1'));
    assert.ok(!list(env).includes('übrig'), 'kein Hinweis bei expiryHint:false');
    ({ env, sel } = setup(reg(), null, { expiryHint: true }));
    await sel.show();
    assert.ok(/ · (21|22)h \d+m übrig/.test(list(env)), 'expiryHint:true');
    ({ env, sel } = setup(reg()));
    await sel.show();
    assert.ok(list(env).includes('übrig'), 'Standard: Hinweis an');
  },

  'show: dateOptions bestimmen das Datumsformat (z. B. ohne Jahr wie Just One)': async () => {
    const ts = '2026-03-05T10:20:00.000Z';
    const opts = { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };
    const { env, sel } = setup({ AB12: { title: 'a', status: 'setup', updatedAt: ts } }, null, { dateOptions: opts });
    await sel.show();
    const exp = new Date(ts).toLocaleDateString('de-AT', opts);
    const full = new Date(ts).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    assert.notStrictEqual(exp, full);
    assert.ok(list(env).includes('⚙ Setup · ' + exp + '</div>'), 'erwartet Datum "' + exp + '": ' + list(env));
    assert.ok(!list(env).includes(full), 'nicht das Standardformat');
  },

  'Standardwerte: viewUrl/pageUrl/statusLabels/showScreen ohne Konfiguration': async () => {
    const env = createEnv({ protocol: 'http:' });
    env.load('js/game-session.js');
    const storage = mockStorage({ AB12: { title: 'a', status: 'playing', updatedAt: iso(HOUR) } }, { AB12: { meta: {} } });
    const sel = env.ctx.gsCreateSelector({ storage, onEnter: async () => {} });
    env.el('gs-code-input').value = 'ab12';
    sel.joinAsStudent();
    assert.strictEqual(env.location.href, 'view.html?code=AB12');
    await sel.show();                       // ohne showScreen-Callback kein Fehler
    assert.ok(list(env).includes('🟢 Läuft'));
    await sel.enter('AB12');
    assert.strictEqual(env.history.last, 'index.html?code=AB12');
    await sel.resetToSelector();
    assert.strictEqual(env.history.last, 'index.html');
  },
  'show: nur Codes nach [A-Z0-9]{4,6} erscheinen als Karte (N3)': async () => {
    const t = { title: 'T', status: 'setup', updatedAt: iso(HOUR) };
    const bad = ["X');alert(1)//", 'ab12', 'ABC', 'ABCDEFG', 'MYTEAM_AB12', 'AB12\n', ''];
    const reg = { AB12: t, ABCDEF: t };
    bad.forEach(c => { reg[c] = t; });
    const { env, sel } = setup(reg);
    await sel.show();
    const codes = [...list(env).matchAll(/_gsEnter\('([^]*?)'\)"/g)].map(m => m[1]).sort();
    assert.deepStrictEqual(codes, ['AB12', 'ABCDEF']);
    assert.ok(!list(env).includes('alert(1)'));
  },

  'show: nur ungueltige Codes → "Noch keine Spiele vorhanden." (N3)': async () => {
    const { env, sel } = setup({ "X');alert(1)//": { title: 'T', status: 'setup' } });
    await sel.show();
    assert.ok(list(env).includes('Noch keine Spiele vorhanden.'));
  },
};
