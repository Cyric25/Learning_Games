/* board-themes.js – Themenbretter des Leiterspiels (Lehrkraft, Schülergerät, Solo)
 *
 * Ein Thema = Hintergrundbild + Feldfarben (css/board-themes.css, Klasse .lt-<id>)
 * + eigener Spielplan (ladders/snakes) + Zeichenstil für Leitern und Schlangen.
 * Neues Thema: Eintrag in THEMES, CSS-Block .lt-<id>, Bilder img/bretter/<id>.webp
 * und <id>-klein.webp. Regeln für Spielpläne prüft tests/leiterspiel-bretter.test.js.
 *
 *   LsThemes.id(x)                     gültige Themen-Id, sonst 'klassisch'
 *   LsThemes.get(x)                    Thema (ladders, snakes, name, …)
 *   LsThemes.apply(screenEl, x)        Klassen am Spiel-Screen setzen (Feldfarben + Legende)
 *   LsThemes.draw(svg, grid, board, idPrefix, x)  Leitern/Schlangen aus dem Spielstand zeichnen
 *   LsThemes.renderPicker(el, x, onSelect)        Auswahlkarten; x = null: nichts gewählt
 */
const LsThemes = (function () {
  'use strict';

  const THEMES = {
    klassisch: {
      name: 'Klassisch', desc: 'Buntes Brett ohne Hintergrundbild',
      ladders: { 4: 14, 9: 31, 21: 42, 28: 84, 51: 67 },
      snakes:  { 16: 6, 47: 26, 62: 19, 93: 73, 98: 87 },
      ladder: { rail: '#8a4b1c', dark: '#4a2408', rung: '#b06a2c' },
      snake:  { kind: 'schlange', colors: ['#C62828', '#E65100', '#6A1B9A', '#1565C0', '#2E7D32'] }
    },
    buecher: {
      name: 'Bibliothek', desc: 'Bücherwürmer und Bibliotheksleitern',
      ladders: { 6: 29, 24: 57, 25: 48, 53: 93, 77: 97 },
      snakes:  { 42: 2, 43: 23, 67: 46, 92: 71, 98: 62 },
      ladder: { rail: '#c98f3c', dark: '#4b2a0c', rung: '#e7bf73', joint: '#f6dc8c' },
      snake:  { kind: 'wurm', colors: ['#8fc04f', '#e08a4a', '#58b3a4', '#d56a83', '#b9a13a'] }
    },
    chemie: {
      name: 'Moleküle', desc: 'Molekülketten und Atome',
      ladders: { 3: 39, 14: 32, 26: 48, 37: 62, 65: 82, 75: 96 },
      snakes:  { 21: 2, 30: 9, 60: 40, 71: 50, 74: 54, 92: 53 },
      ladder: { rail: '#d7e8ee', dark: '#0b2c3a', rung: '#d7e8ee', atoms: ['#ff9234', '#35d0e6'] },
      snake:  { kind: 'kette', colors: ['#ff5964', '#b57bff', '#ffc53d', '#ff7ac0', '#5fe08a', '#ff8d3a'] }
    },
    labor: {
      name: 'Labor', desc: 'Glasleitern und gefüllte Schläuche',
      ladders: { 5: 25, 28: 48, 29: 50, 34: 64, 38: 58, 76: 98 },
      snakes:  { 26: 7, 41: 19, 73: 53, 92: 70, 94: 67 },
      ladder: { rail: '#e9fbff', dark: '#2f7f95', rung: '#9fe3f2' },
      snake:  { kind: 'schlauch', colors: ['#e5397c', '#7a3fe0', '#f07a13', '#1f9d55', '#1976d2'] }
    },
    dschungel: {
      name: 'Dschungel', desc: 'Lianenleitern und viele Schlangen',
      ladders: { 3: 45, 12: 49, 31: 71, 33: 67, 38: 62 },
      snakes:  { 30: 10, 34: 14, 35: 16, 61: 39, 94: 74, 98: 55, 99: 63 },
      ladder: { rail: '#a8793d', dark: '#33230d', rung: '#d3a765', leaves: '#6fcf4a' },
      snake:  { kind: 'dschungel', colors: ['#e0b01f', '#e2572b', '#3fae5a', '#c23b78', '#2d9bb3', '#e88a1a', '#8b5bd1'] }
    },
    weltall: {
      name: 'Weltall', desc: 'Lange Sprünge über Lichtbrücken',
      ladders: { 10: 73, 23: 79, 25: 84, 26: 85 },
      snakes:  { 78: 24, 80: 20, 86: 27, 92: 50 },
      ladder: { rail: '#7df3ff', dark: '#08324d', rung: '#e4fdff', glow: '#22d3ee' },
      snake:  { kind: 'neon', colors: ['#ff4fa3', '#ffb02e', '#9dff57', '#b98cff'] }
    }
  };

  // hasOwnProperty: die Id kommt aus dem Spielstand (von jedem Gerät beschreibbar)
  function id(x) {
    return typeof x === 'string' && Object.prototype.hasOwnProperty.call(THEMES, x) ? x : 'klassisch';
  }
  function get(x) { return THEMES[id(x)]; }

  function apply(screenEl, x) {
    if (!screenEl) return;
    const tid = id(x);
    Object.keys(THEMES).forEach(k => screenEl.classList.remove('lt-' + k));
    screenEl.classList.toggle('lt', tid !== 'klassisch');
    if (tid !== 'klassisch') screenEl.classList.add('lt-' + tid);
  }

  // ── Zeichnen ───────────────────────────────────────────────
  function draw(svg, grid, board, idPrefix, x) {
    if (!svg || !grid || !Array.isArray(board)) return;
    const theme = get(x);
    const gr = grid.getBoundingClientRect();
    const pr = svg.parentElement.getBoundingClientRect();
    svg.style.left = (gr.left - pr.left) + 'px';
    svg.style.top  = (gr.top - pr.top) + 'px';
    svg.setAttribute('width', gr.width);
    svg.setAttribute('height', gr.height);
    svg.setAttribute('viewBox', '0 0 ' + gr.width + ' ' + gr.height);
    svg.innerHTML = '';

    let cell = 0;
    const center = n => {
      const el = document.getElementById(idPrefix + n);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      cell = Math.min(r.width, r.height);
      return { x: r.left - gr.left + r.width / 2, y: r.top - gr.top + r.height / 2 };
    };
    const add = (tag, attrs) => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      svg.appendChild(e);
    };

    const pairs = key => board.map((f, n) => f && f[key] ? [center(n), center(f[key])] : null)
      .filter(p => p && p[0] && p[1]);
    const ladders = pairs('ladderTo'), snakes = pairs('snakeTo');
    const s = cell / 58;               // alle Maße wachsen mit der Feldgröße
    if (!s) return;
    ladders.forEach(([a, b]) => drawLadder(add, a, b, s, theme.ladder));
    snakes.forEach(([a, b], i) => drawSnake(add, a, b, s, cell, theme.snake.kind, theme.snake.colors[i % theme.snake.colors.length]));
  }

  function drawLadder(add, a, b, s, st) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len * 9 * s, ny = dx / len * 9 * s;
    const line = (p, q, color, w, opacity) => add('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y,
      stroke: color, 'stroke-width': w * s, opacity: opacity || 1, 'stroke-linecap': 'round' });
    const at = (t, side) => ({ x: a.x + dx * t + nx * side, y: a.y + dy * t + ny * side });
    const off = (p, d) => ({ x: p.x + d * s, y: p.y + d * s });
    const sides = [1, -1];

    if (st.glow) sides.forEach(k => { line(at(0, k), at(1, k), st.glow, 13, 0.18); line(at(0, k), at(1, k), st.glow, 8, 0.3); });
    else sides.forEach(k => line(off(at(0, k), 2.5), off(at(1, k), 2.5), '#000', 6, 0.22));

    const n = Math.max(3, Math.round(len / (17 * s)));
    for (let i = 1; i < n; i++) {
      line(at(i / n, 1), at(i / n, -1), st.dark, 6);
      line(at(i / n, 1), at(i / n, -1), st.rung, 3.4);
    }
    sides.forEach(k => {
      line(at(0, k), at(1, k), st.dark, 7);
      line(at(0, k), at(1, k), st.rail, 4.4);
      line(at(0.01, k * 1.08), at(0.99, k * 1.08), '#fff', 1.1, 0.45);
    });

    const dot = (p, r, fill) => {
      add('circle', { cx: p.x, cy: p.y, r: r * s, fill, stroke: st.dark, 'stroke-width': 1.2 * s });
      add('circle', { cx: p.x - r * 0.3 * s, cy: p.y - r * 0.35 * s, r: r * 0.3 * s, fill: '#fff', opacity: 0.75 });
    };
    if (st.atoms) for (let i = 0; i <= n; i++) sides.forEach(k => dot(at(i / n, k), i % 2 ? 4.4 : 5.6, st.atoms[(i + (k > 0 ? 0 : 1)) % 2]));
    if (st.joint) for (let i = 1; i < n; i++) sides.forEach(k => dot(at(i / n, k), 2.6, st.joint));
    if (st.leaves) for (let i = 0; i < n; i++) {
      const k = i % 2 ? 1 : -1, p = at((i + 0.5) / n, k * 1.45);
      add('ellipse', { cx: p.x, cy: p.y, rx: 6.5 * s, ry: 3.2 * s, fill: st.leaves, stroke: '#1f4d12', 'stroke-width': s,
        transform: 'rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI + k * 40) + ' ' + p.x + ' ' + p.y + ')' });
    }
  }

  // a = Kopf (oben), b = Schwanz (unten)
  function drawSnake(add, a, b, s, cell, kind, color) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const waves = Math.max(1, Math.round(len / (cell * 1.9)));
    const amp = Math.min(cell * 0.26, len * 0.1);
    const N = Math.max(24, Math.round(len / (3.5 * s)));
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, w = Math.sin(t * waves * 2 * Math.PI) * amp;
      pts.push({ x: a.x + dx * t + nx * w, y: a.y + dy * t + ny * w });
    }
    const dir = i => {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(N, i + 1)], l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      return { x: (q.x - p.x) / l, y: (q.y - p.y) / l };
    };
    const mid = 'M' + pts.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L');
    const stroke = (c, w, opacity, dash, ox) => add('path', Object.assign({ d: mid, fill: 'none', stroke: c,
      'stroke-width': w * s, opacity: opacity || 1, 'stroke-linecap': dash ? 'butt' : 'round', 'stroke-linejoin': 'round' },
      dash ? { 'stroke-dasharray': dash.map(v => v * s).join(' ') } : {},
      ox ? { transform: 'translate(' + ox * s + ' ' + ox * s + ')' } : {}));
    // halbe Körperbreite an Punkt i: läuft zum Schwanz spitz zu
    const half = i => { const t = i / N; return (t < 0.55 ? 1 : 1 - 0.85 * (t - 0.55) / 0.45) * 6.4 * s; };
    const edge = (i, k) => { const d = dir(i), h = half(i) * k; return { x: pts[i].x - d.y * h, y: pts[i].y + d.x * h }; };
    const body = (fill, line, w) => {
      const l = [], r = [];
      for (let i = 0; i <= N; i++) { l.push(edge(i, 1)); r.unshift(edge(i, -1)); }
      add('path', { d: 'M' + l.concat(r).map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L') + 'Z',
        fill, stroke: line, 'stroke-width': w * s, 'stroke-linejoin': 'round' });
    };
    const rings = (every, c, w, k) => {
      for (let i = every; i < N; i += every) {
        const p = edge(i, k || 1), q = edge(i, -(k || 1));
        add('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, stroke: c, 'stroke-width': w * s, 'stroke-linecap': 'round', opacity: 0.75 });
      }
    };
    const dark = 'rgba(20,12,8,0.8)';

    if (kind === 'neon') { stroke(color, 20, 0.14); stroke(color, 13, 0.25); }
    else stroke('#000', 10, 0.22, null, 2.5);

    if (kind === 'kette') {                       // Atomkette
      stroke('#0b2c3a', 5.5); stroke('#d7e8ee', 3);
      const step = Math.max(2, Math.round(12 * s / (len / N)));
      for (let i = step; i <= N; i += step) {
        const r = (i / step) % 2 ? 6.2 : 4.4;
        add('circle', { cx: pts[i].x, cy: pts[i].y, r: r * s, fill: (i / step) % 2 ? color : '#f4f7f8', stroke: '#0b2c3a', 'stroke-width': 1.2 * s });
        add('circle', { cx: pts[i].x - r * 0.3 * s, cy: pts[i].y - r * 0.35 * s, r: r * 0.28 * s, fill: '#fff', opacity: 0.8 });
      }
    } else if (kind === 'schlauch') {             // Glasschlauch mit Flüssigkeit
      stroke('#2f7f95', 13.5, 0.9); stroke('#eafcff', 11.5); stroke(color, 7.5);
      stroke('#fff', 2.4, 0.75, [2.4, 13]);
    } else {
      body(color, kind === 'neon' ? '#fff' : dark, kind === 'neon' ? 1 : 1.4);
      if (kind === 'wurm') rings(4, 'rgba(40,25,10,0.7)', 1.3);
      else if (kind === 'dschungel') { rings(5, 'rgba(15,30,10,0.8)', 3.2, 0.8); rings(10, '#fff2b0', 1.6, 0.45); }
      else if (kind === 'neon') stroke('#fff', 2, 0.85, [7, 6]);
      else stroke('#fff', 2, 0.5, [6, 7]);
    }

    // Kopf zeigt vom Körper weg
    const d = dir(0), hx = -d.x, hy = -d.y;
    const P = (f, side) => ({ x: a.x + (hx * f - hy * side) * s, y: a.y + (hy * f + hx * side) * s });
    if (kind === 'schlange' || kind === 'dschungel') {
      const t0 = P(12, 0), t1 = P(19, 0), t2 = P(23, 3), t3 = P(23, -3);
      add('path', { d: 'M' + t0.x + ' ' + t0.y + 'L' + t1.x + ' ' + t1.y + 'L' + t2.x + ' ' + t2.y + 'M' + t1.x + ' ' + t1.y + 'L' + t3.x + ' ' + t3.y,
        fill: 'none', stroke: '#ff1744', 'stroke-width': 1.8 * s, 'stroke-linecap': 'round' });
    }
    const c = P(2, 0);
    add('ellipse', { cx: c.x, cy: c.y, rx: 13 * s, ry: 10.5 * s, fill: color, stroke: kind === 'neon' ? '#fff' : dark, 'stroke-width': 1.5 * s,
      transform: 'rotate(' + Math.atan2(hy, hx) * 180 / Math.PI + ' ' + c.x + ' ' + c.y + ')' });
    [1, -1].forEach(k => {
      const e = P(5, 5 * k), pu = P(6.2, 5 * k);
      add('circle', { cx: e.x, cy: e.y, r: 3.7 * s, fill: '#fff', stroke: kind === 'wurm' ? '#2b1a08' : 'none', 'stroke-width': 1.5 * s });
      add('circle', { cx: pu.x, cy: pu.y, r: 1.8 * s, fill: '#111' });
    });
    if (kind === 'wurm') {                        // Brille des Bücherwurms
      const g1 = P(5, 1.4), g2 = P(5, -1.4);
      add('line', { x1: g1.x, y1: g1.y, x2: g2.x, y2: g2.y, stroke: '#2b1a08', 'stroke-width': 1.5 * s });
    }
  }

  // ── Auswahlkarten ──────────────────────────────────────────
  function renderPicker(el, x, onSelect) {
    if (!el) return;
    el.innerHTML = '';
    Object.keys(THEMES).forEach(tid => {
      const t = THEMES[tid], b = document.createElement('button');
      b.type = 'button';
      b.className = 'lt-card' + (tid === x ? ' selected' : '');
      b.setAttribute('aria-pressed', String(tid === x));
      const count = o => Object.keys(o).length;
      b.innerHTML = '<span class="lt-card-img lt-card-' + tid + '"></span><span class="lt-card-name">' + t.name + '</span>' +
        '<span class="lt-card-desc">' + t.desc + '</span>' +
        '<span class="lt-card-desc">🪜 ' + count(t.ladders) + ' · 🐍 ' + count(t.snakes) + '</span>';
      b.addEventListener('click', () => { renderPicker(el, tid, onSelect); onSelect(tid); });
      el.appendChild(b);
    });
  }

  return { THEMES, id, get, apply, draw, renderPicker };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LsThemes;
