/* ============================================================
   qr.js — a small self-contained QR code encoder (byte mode,
   error-correction level L, versions 1–10). No external library.
   Based on the ISO 18004 algorithm: Reed-Solomon over GF(256),
   zigzag placement, 8 masks with penalty scoring.
   ============================================================ */
const QR = (() => {
  /* ---- Galois field tables ---- */
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
  const mul = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;

  /* generator polynomial coefficients (highest degree first, leading 1 dropped) */
  function divisor(n) {
    let g = [1];
    for (let i = 0; i < n; i++) { const ng = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); } g = ng; }
    return g.slice(1);
  }
  function ecc(data, n) {
    const div = divisor(n), res = new Array(n).fill(0);
    for (const b of data) { const f = b ^ res.shift(); res.push(0); for (let j = 0; j < n; j++) res[j] ^= mul(div[j], f); }
    return res;
  }

  /* version → [total codewords, ec codewords per block, number of blocks] for level L */
  const V = { 1: [26, 7, 1], 2: [44, 10, 1], 3: [70, 15, 1], 4: [100, 20, 1], 5: [134, 26, 1], 6: [172, 18, 2], 7: [196, 20, 2], 8: [242, 24, 2], 9: [292, 30, 2], 10: [346, 18, 4] };
  const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 52] };

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let ver = 0;
    for (let v = 1; v <= 10; v++) { const dataCw = V[v][0] - V[v][1] * V[v][2]; const bits = 4 + (v < 10 ? 8 : 16) + bytes.length * 8; if (bits <= dataCw * 8) { ver = v; break; } }
    if (!ver) throw new Error('text too long for this QR encoder');
    const [total, ecPerBlock, blocks] = V[ver], dataCw = total - ecPerBlock * blocks;
    // bit stream
    const bits = [];
    const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
    put(0, Math.min(4, dataCw * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    for (let pad = 0xEC; bits.length < dataCw * 8; pad ^= 0xEC ^ 0x11) put(pad, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // blocks + interleave
    const shortLen = Math.floor(total / blocks), numShort = blocks - total % blocks, blk = [];
    for (let i = 0, k = 0; i < blocks; i++) { const len = shortLen - ecPerBlock + (i < numShort ? 0 : 1); const d = data.slice(k, k + len); k += len; const e = ecc(d, ecPerBlock); if (i < numShort) d.push(-1); blk.push(d.concat(e)); }
    const cw = [];
    for (let i = 0; i < blk[0].length; i++) for (let j = 0; j < blocks; j++) if (blk[j][i] !== -1) cw.push(blk[j][i]);
    return buildMatrix(ver, cw);
  }

  function buildMatrix(ver, cw) {
    const n = ver * 4 + 17, m = new Uint8Array(n * n), fn = new Uint8Array(n * n);
    const set = (x, y, v) => { m[y * n + x] = v ? 1 : 0; fn[y * n + x] = 1; };
    const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= n || y >= n) continue; const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4); } };
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    for (let i = 0; i < n; i++) { if (!fn[6 * n + i]) set(i, 6, i % 2 === 0); if (!fn[i * n + 6]) set(6, i, i % 2 === 0); }
    const al = ALIGN[ver];
    for (const ay of al) for (const ax of al) { if (fn[ay * n + ax]) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
    drawFormat(n, set, 0);
    if (ver >= 7) { let rem = ver; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25); const vb = (ver << 12) | rem; for (let i = 0; i < 18; i++) { const b = (vb >>> i) & 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, b); set(c, a, b); } }
    // data bits, zigzag
    let i = 0; const totalBits = cw.length * 8;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - v : v;
        if (!fn[y * n + x] && i < totalBits) { m[y * n + x] = (cw[i >>> 3] >>> (7 - (i & 7))) & 1; i++; }
      }
    }
    // choose the mask with the lowest penalty
    let best = 0, bestScore = Infinity, bestM = null;
    for (let mask = 0; mask < 8; mask++) {
      const mm = applyMask(m, fn, n, mask);
      drawFormat(n, (x, y, v) => { mm[y * n + x] = v ? 1 : 0; }, mask);
      const score = penalty(mm, n);
      if (score < bestScore) { bestScore = score; best = mask; bestM = mm; }
    }
    return { size: n, modules: bestM, mask: best, version: ver };
  }

  function drawFormat(n, set, mask) {
    const data = (1 << 3) | mask; let rem = data;                 // EC level L = 01
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412, bit = i => (bits >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, 1);
  }
  function applyMask(m, fn, n, mask) {
    const out = new Uint8Array(m);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (fn[y * n + x]) continue;
      let inv;
      switch (mask) {
        case 0: inv = (x + y) % 2 === 0; break; case 1: inv = y % 2 === 0; break; case 2: inv = x % 3 === 0; break; case 3: inv = (x + y) % 3 === 0; break;
        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break; case 5: inv = (x * y) % 2 + (x * y) % 3 === 0; break;
        case 6: inv = ((x * y) % 2 + (x * y) % 3) % 2 === 0; break; default: inv = ((x + y) % 2 + (x * y) % 3) % 2 === 0;
      }
      if (inv) out[y * n + x] ^= 1;
    }
    return out;
  }
  function penalty(m, n) {
    let score = 0, dark = 0;
    const line = cells => { let run = 1, s = 0; for (let i = 1; i < cells.length; i++) { if (cells[i] === cells[i - 1]) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; } const str = cells.join(''); s += 40 * ((str.match(/10111010000/g) || []).length + (str.match(/00001011101/g) || []).length); return s; };
    for (let y = 0; y < n; y++) { const row = [], col = []; for (let x = 0; x < n; x++) { row.push(m[y * n + x]); col.push(m[x * n + y]); dark += m[y * n + x]; } score += line(row) + line(col); }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const a = m[y * n + x]; if (a === m[y * n + x + 1] && a === m[(y + 1) * n + x] && a === m[(y + 1) * n + x + 1]) score += 3; }
    const k = Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1;
    return score + 10 * Math.max(0, k);
  }

  /* draw into a canvas with a 4-module quiet zone */
  function draw(canvas, text, px) {
    const q = encode(text), n = q.size, pad = 4;
    px = px || Math.max(2, Math.floor(canvas.width / (n + pad * 2)));
    canvas.width = canvas.height = (n + pad * 2) * px;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.modules[y * n + x]) ctx.fillRect((x + pad) * px, (y + pad) * px, px, px);
    return q;
  }

  return { encode, draw };
})();
