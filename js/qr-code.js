/* qr-code.js — kleiner QR-Code-Erzeuger ohne externe Abhängigkeit
 *
 * Läuft komplett im Browser; die Adresse wird an keinen fremden Dienst geschickt.
 *
 * qrMatrix(text) → quadratisches Array aus true (dunkel) / false (hell),
 *                  null bei leerem oder zu langem Text (> 180 UTF-8-Bytes)
 * qrSvg(text)    → fertiges <svg> als String (schwarz auf weiß, mit Ruhezone),
 *                  '' wenn kein Code möglich ist
 *
 * Umfang: Byte-Modus, Fehlerkorrektur M, Versionen 1–9 (ISO/IEC 18004).
 * Tests: tests/qr-code.test.js
 */

// Index = Version: [Fehlerkorrektur-Bytes pro Block, Datenbytes je Block, Ausrichtungsmuster]
const _QR_VERSIONS = [
  null,
  [10, [16], []],
  [16, [28], [6, 18]],
  [26, [44], [6, 22]],
  [18, [32, 32], [6, 26]],
  [24, [43, 43], [6, 30]],
  [16, [27, 27, 27, 27], [6, 34]],
  [18, [31, 31, 31, 31], [6, 22, 38]],
  [22, [38, 38, 39, 39], [6, 24, 42]],
  [22, [36, 36, 36, 37, 37], [6, 26, 46]],
];

const _QR_MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => (r * c) % 2 + (r * c) % 3 === 0,
  (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0,
  (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0,
];

// Multiplikation in GF(256), Polynom 0x11D
function _qrMul(a, b) {
  let p = 0;
  for (; b; b >>= 1) {
    if (b & 1) p ^= a;
    a = (a << 1) ^ (a & 0x80 ? 0x11D : 0);
  }
  return p;
}

// Reed-Solomon-Fehlerkorrektur für einen Datenblock
function _qrEcc(data, len) {
  let gen = [1];
  for (let i = 0, root = 1; i < len; i++, root = _qrMul(root, 2)) {
    const next = gen.concat(0);
    gen.forEach((g, j) => { next[j + 1] ^= _qrMul(g, root); });
    gen = next;
  }
  const rest = data.concat(new Array(len).fill(0));
  for (let i = 0; i < data.length; i++) {
    const f = rest[i];
    if (f) gen.forEach((g, j) => { rest[i + j] ^= _qrMul(g, f); });
  }
  return rest.slice(data.length);
}

// BCH-Prüfbits für Format- (0x537) und Versionsangabe (0x1F25)
function _qrBch(value, poly, bits) {
  let rem = value << bits;
  for (let i = 31 - Math.clz32(rem); rem && i >= bits; i = 31 - Math.clz32(rem)) {
    rem ^= poly << (i - bits);
  }
  return (value << bits) | rem;
}

// Text → verschränkte Codewörter (Daten + Fehlerkorrektur)
function _qrCodewords(bytes, version) {
  const [eccLen, blockSizes] = _QR_VERSIONS[version];
  const total = blockSizes.reduce((a, b) => a + b, 0);
  // Byte-Modus 0100, 8 Bit Länge, Daten, Endmarke 0000 → passt genau in ganze Bytes
  const data = [0x40 | (bytes.length >> 4)];
  let carry = bytes.length & 15;
  bytes.forEach(b => { data.push((carry << 4) | (b >> 4)); carry = b & 15; });
  data.push(carry << 4);
  for (let pad = 0xEC; data.length < total; pad ^= 0xEC ^ 0x11) data.push(pad);

  let pos = 0;
  const blocks = blockSizes.map(n => data.slice(pos, pos += n));
  const eccs = blocks.map(b => _qrEcc(b, eccLen));
  const out = [];
  for (let i = 0; i < Math.max(...blockSizes); i++) {
    blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
  }
  for (let i = 0; i < eccLen; i++) eccs.forEach(e => out.push(e[i]));
  return out;
}

function _qrBuild(codewords, version, mask) {
  const size = 17 + 4 * version;
  const m = Array.from({ length: size }, () => new Array(size).fill(null));

  // Suchmuster samt hellem Rand
  [[0, 0], [0, size - 7], [size - 7, 0]].forEach(([r0, c0]) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      if (r0 + r < 0 || r0 + r >= size || c0 + c < 0 || c0 + c >= size) continue;
      const d = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      m[r0 + r][c0 + c] = d !== 2 && d !== 4;
    }
  });
  // Ausrichtungsmuster (nicht über Suchmustern)
  const al = _QR_VERSIONS[version][2];
  al.forEach(r0 => al.forEach(c0 => {
    if (m[r0][c0] !== null) return;
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
      m[r0 + r][c0 + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
    }
  }));
  // Taktlinien
  for (let i = 8; i < size - 8; i++) m[6][i] = m[i][6] = i % 2 === 0;
  // Formatangabe (Fehlerkorrektur M = 00)
  const fmt = _qrBch(mask, 0x537, 10) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >> i) & 1) === 1;
    m[i < 6 ? i : i < 8 ? i + 1 : size - 15 + i][8] = bit;
    m[8][i < 8 ? size - 1 - i : i === 8 ? 7 : 14 - i] = bit;
  }
  m[size - 8][8] = true;
  // Versionsangabe
  if (version >= 7) {
    const ver = _qrBch(version, 0x1F25, 12);
    for (let i = 0; i < 18; i++) {
      const a = Math.floor(i / 3), b = size - 11 + i % 3;
      m[a][b] = m[b][a] = ((ver >> i) & 1) === 1;
    }
  }
  // Daten im Zickzack von rechts unten
  let n = 0, up = true;
  for (let col = size - 1; col > 0; col -= 2, up = !up) {
    if (col === 6) col--;
    for (let k = 0; k < size; k++) {
      const r = up ? size - 1 - k : k;
      for (let c = col; c > col - 2; c--) {
        if (m[r][c] !== null) continue;
        const bit = ((codewords[n >> 3] >> (7 - (n & 7))) & 1) === 1;   // Restbits: undefined → hell
        n++;
        m[r][c] = bit !== _QR_MASKS[mask](r, c);
      }
    }
  }
  return m;
}

// Strafpunkte nach Norm: je kleiner, desto besser lesbar
function _qrPenalty(m) {
  const size = m.length;
  let score = 0, dark = 0;
  const lines = m.concat(m.map((_, c) => m.map(row => row[c])));
  lines.forEach(line => {
    const s = line.map(v => (v ? '1' : '0')).join('');
    (s.match(/0{5,}|1{5,}/g) || []).forEach(run => { score += run.length - 2; });
    for (let i = 0; i + 11 <= size; i++) {
      const part = s.substr(i, 11);
      if (part === '10111010000' || part === '00001011101') score += 40;
    }
  });
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    if (m[r][c]) dark++;
    if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) score += 3;
  }
  return score + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
}

function qrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text == null ? '' : text)));
  if (!bytes.length) return null;
  const version = _QR_VERSIONS.findIndex(v => v && v[1].reduce((a, b) => a + b, 0) >= bytes.length + 2);
  if (version < 0) return null;
  const codewords = _qrCodewords(bytes, version);
  let best = null, bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const m = _qrBuild(codewords, version, mask);
    const score = _qrPenalty(m);
    if (score < bestScore) { best = m; bestScore = score; }
  }
  return best;
}

function qrSvg(text) {
  const m = qrMatrix(text);
  if (!m) return '';
  const size = m.length + 8;   // 4 Module Ruhezone je Seite
  let path = '';
  m.forEach((row, r) => row.forEach((on, c) => { if (on) path += 'M' + (c + 4) + ' ' + (r + 4) + 'h1v1h-1z'; }));
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges">' +
    '<rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>';
}
