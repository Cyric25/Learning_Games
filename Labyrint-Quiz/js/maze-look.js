/* maze-look.js – Aussehen des Labyrinths: Boden, Mauern, Türen aus Texturen
 *
 * Genutzt von renderer.js (Spiel, Tafel, Solo) und designer.html (Editor).
 * Texturen: img/boden.webp, img/mauer.webp, img/tuer.webp (kachelbar, in Canva entworfen).
 * Austauschen: gleich benannte, quadratische Bilder ablegen und MAZE_TEX_VERSION erhöhen.
 * Bis die Bilder geladen sind (oder wenn sie fehlen), wird einfarbig gezeichnet.
 *
 * mazeLookReady(cb)                                  → cb() nach jedem geladenen Bild
 * drawMazeScene(ctx, grid, cs, ox, oy, opt)          → Boden + Schatten + Mauern
 * drawMazeDoor(ctx, cs, opt)                         → Tür ab (0,0) nach rechts, Länge cs
 *   opt: { dark, wall, path } (Farben für die einfarbige Variante)
 */
const MAZE_TEX_VERSION = 1;
const MAZE_TEX = {};
const _mazeTexWaiting = new Set();

['boden', 'mauer', 'tuer'].forEach(name => {
  const img = new Image();
  img.onload = () => { MAZE_TEX[name] = img; _mazeTexWaiting.forEach(cb => cb()); };
  img.src = 'img/' + name + '.webp?v=' + MAZE_TEX_VERSION;
});

// Rückgabe: Funktion zum Abmelden
function mazeLookReady(cb) {
  _mazeTexWaiting.add(cb);
  return () => _mazeTexWaiting.delete(cb);
}

function mazeWallWidth(cs) { return Math.max(4, cs * 0.2); }

// Musterfüllung: tilePx = Kantenlänge einer Kachel auf dem Canvas
function _mazePattern(ctx, img, tilePx, ox, oy) {
  const p = ctx.createPattern(img, 'repeat');
  const s = tilePx / img.width;
  p.setTransform(new DOMMatrix([s, 0, 0, s, ox, oy]));
  return p;
}

// Alle Mauerstücke und Eckpfeiler als ein Pfad
function _mazeWallPath(grid, cs, ox, oy) {
  const t = mazeWallWidth(cs), post = t * 1.15, path = new Path2D();
  const rows = grid.length, cols = grid[0].length;
  const h = (x, y) => path.rect(ox + x * cs, oy + y * cs - t / 2, cs, t);
  const v = (x, y) => path.rect(ox + x * cs - t / 2, oy + y * cs, t, cs);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const w = grid[y][x].walls;
    if (w & 1) h(x, y);
    if (w & 8) v(x, y);
    // Süd/Ost nur, wenn der Nachbar das Stück nicht schon zeichnet
    if ((w & 4) && !(y + 1 < rows && grid[y + 1][x].walls & 1)) h(x, y + 1);
    if ((w & 2) && !(x + 1 < cols && grid[y][x + 1].walls & 8)) v(x + 1, y);
  }
  for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
    path.rect(ox + x * cs - post / 2, oy + y * cs - post / 2, post, post);
  }
  return path;
}

function drawMazeScene(ctx, grid, cs, ox, oy, opt) {
  const rows = grid.length, cols = grid[0].length;
  const W = cols * cs, H = rows * cs, t = mazeWallWidth(cs);
  ctx.save();

  // Boden: eine Kachel (4 × 4 Platten) deckt 2 × 2 Felder
  ctx.fillStyle = MAZE_TEX.boden ? _mazePattern(ctx, MAZE_TEX.boden, cs * 2, ox, oy) : opt.path;
  ctx.fillRect(ox, oy, W, H);
  // Fugen abmildern, damit sie nicht wie Mauern wirken
  ctx.fillStyle = 'rgba(245,226,190,0.24)';
  ctx.fillRect(ox, oy, W, H);
  // Felder leicht abwechselnd tönen, damit man sie gut zählen kann
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    ctx.fillStyle = (x + y) % 2 ? 'rgba(60,35,10,0.13)' : 'rgba(255,244,214,0.16)';
    ctx.fillRect(ox + x * cs, oy + y * cs, cs, cs);
  }

  // Stimmung: Ränder dunkler, im Darkmode Nachtblau über allem
  const glow = ctx.createRadialGradient(ox + W / 2, oy + H / 2, W * 0.25, ox + W / 2, oy + H / 2, W * 0.75);
  glow.addColorStop(0, opt.dark ? 'rgba(14,12,38,0.45)' : 'rgba(40,20,5,0)');
  glow.addColorStop(1, opt.dark ? 'rgba(8,6,26,0.72)' : 'rgba(40,20,5,0.42)');
  ctx.fillStyle = glow;
  ctx.fillRect(ox, oy, W, H);

  // Mauern: Schlagschatten, Stein, helle Oberkante
  const walls = _mazeWallPath(grid, cs, ox, oy);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  // Schatten rechnen in Gerätepixeln, daher mit der Canvas-Skalierung multiplizieren
  const dpr = ctx.getTransform().a;
  ctx.shadowBlur = t * 0.9 * dpr;
  ctx.shadowOffsetX = t * 0.25 * dpr;
  ctx.shadowOffsetY = t * 0.45 * dpr;
  ctx.fillStyle = opt.wall;
  ctx.fill(walls);
  ctx.restore();
  if (MAZE_TEX.mauer) {
    ctx.fillStyle = _mazePattern(ctx, MAZE_TEX.mauer, t * 9, ox, oy);
    ctx.fill(walls);
    ctx.save();
    ctx.clip(walls);
    ctx.fillStyle = opt.dark ? 'rgba(150,160,215,0.30)' : 'rgba(20,12,6,0.18)';
    ctx.fillRect(ox - t, oy - t, W + 2 * t, H + 2 * t);
    ctx.restore();
  }
  ctx.restore();
}

function drawMazeDoor(ctx, cs, opt) {
  const t = mazeWallWidth(cs), h = t * 1.05, half = t * 0.5;
  ctx.save();
  // Zwischen den Eckpfeilern einpassen
  const x = half, w = cs - 2 * half;
  ctx.fillStyle = '#8B4513';
  ctx.fillRect(x, -h / 2, w, h);
  const img = MAZE_TEX.tuer;
  if (img) {
    const sh = Math.min(img.height, img.width * h / w);
    ctx.drawImage(img, 0, (img.height - sh) / 2, img.width, sh, x, -h / 2, w, h);
  }
  ctx.strokeStyle = opt.dark ? '#ffb85c' : '#3b1a06';
  ctx.lineWidth = Math.max(1, cs * 0.025);
  ctx.strokeRect(x, -h / 2, w, h);
  ctx.restore();
}
