'use strict';
// Echte Seitenskripte gegen einen Server-Nachbau wie api.php (_rev, CAS, takenTeams-Merge).
//   const p = page('quizpfad', 'qp-', { AB12: {...} });  inline(p.env, 'quizpfad/view.html');
//   p.g('AB12') = Serverstand · p.srv.posts · p.srv.fail (POST → 500) · p.srv.failGet ·
//   p.srv.before(stand, body): einmalig unmittelbar vor dem naechsten Schreiben · p.alerts
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createEnv, REPO } = require('./fake-env');

const copy = x => JSON.parse(JSON.stringify(x));
function inline(env, file) {
  const html = fs.readFileSync(path.join(REPO, file), 'utf8');
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(m[1], env.ctx, { filename: file });
}
function page(dir, prefix, games, opts) {
  opts = opts || {};
  const env = createEnv({ pathname: '/spiele-test/' + dir + '/index.html', search: opts.search });
  const alerts = [];
  env.ctx.alert = m => alerts.push(String(m));
  env.ctx.renderRichContent = x => String(x);
  env.ctx.addEventListener = env.ctx.removeEventListener = () => {};
  env.load('js/game-session.js');
  env.load('js/mc-utils.js');
  const srv = { games: copy(games || {}), before: null, fail: false, failGet: false, posts: [] };
  const code = u => /code=([A-Z0-9]+)/.exec(u)[1];
  env.fetch.on('*', 'api.php', { status: 404, body: {} });
  env.fetch.on('GET', '?f=questions', { body: opts.questions || { categories: [] } });
  env.fetch.on('GET', '?f=' + prefix + 'games', { body: {} });
  env.fetch.on('GET', '?f=' + prefix + 'game&', c => (srv.failGet ? { status: 500 } : { body: copy(srv.games[code(c.url)] || {}) }));
  env.fetch.on('POST', '?f=' + prefix + 'game&', c => {
    if (srv.fail) return { status: 500 };
    const p = JSON.parse(c.body), k = code(c.url);
    if (srv.before) { const f = srv.before; srv.before = null; f(srv.games[k], p); }
    const cur = srv.games[k] || { _rev: 0 };
    srv.posts.push(copy(p));
    if ('_baseRev' in p && p._baseRev !== cur._rev) return { status: 409, body: copy(cur) };
    delete p._baseRev;
    if (!('takenTeams' in p) && 'takenTeams' in cur) p.takenTeams = cur.takenTeams;
    p._rev = cur._rev + 1;
    srv.games[k] = p;
    return { body: { ok: true, rev: p._rev } };
  });
  return { env, srv, alerts, g: c => srv.games[c || 'AB12'] };
}
module.exports = { page, inline, copy };
