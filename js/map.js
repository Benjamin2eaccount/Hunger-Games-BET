/* ============================================================
   map.js — arena geometry, camera (+ extra viewports for the
   camera screen), flat pixel-style procedural texture per arena,
   frame rendering, pointer input and short visual effects.
   All drawing happens in screen space: Camera.toScreen() maps
   world units → canvas pixels, Camera.s() scales a length.
   ============================================================ */
const ARENA_R = CONFIG.ARENA_RADIUS;
const CORN_R = CONFIG.CORNUCOPIA_RADIUS;
const CORN = { x: 0, y: 0 };          // where the Cornucopia stands (custom arenas may move it)
const SECTOR_ANGLE = Math.PI / 6;
const TAU = Math.PI * 2;

/* ---------- sector geometry ---------- */
const Geo = {
  centerAngle(k) { return -Math.PI / 2 + k * SECTOR_ANGLE; },
  /* dominant biome of a sector: the arena's wedge biome, or for custom arenas the most painted one (labels only) */
  biomeOf(k) { const custom = (typeof gameState !== 'undefined' && gameState && typeof Arenas !== 'undefined') ? Arenas.sectorBiome(k) : null; if (custom) return custom; const a = (typeof gameState !== 'undefined' && gameState) ? arenaDef() : CONFIG.ARENAS[CONFIG.DEFAULT_ARENA]; return a.biomes[k] || 'meadow'; },
  biomeKind(k) { const st = CONFIG.BIOME_STYLES[Geo.biomeOf(k)]; return st ? st.kind : 'dry'; },
  /* biome under a world point: read from the arena's biome grid (painted or sampled) */
  biomeAt(x, y) { return typeof Arenas !== 'undefined' && gameState ? Arenas.biomeAt(x, y) : 'meadow'; },
  kindAt(x, y) { const b = Geo.biomeAt(x, y), st = CONFIG.BIOME_STYLES[b]; return st ? st.kind : 'dry'; },
  isCover(x, y) { return CONFIG.STEALTH_BIOMES.includes(Geo.biomeAt(x, y)); },
  cornDist(x, y) { return Math.hypot(x - CORN.x, y - CORN.y); },
  /* 0 = cornucopia, -1 = outside, 1..12 = sector */
  sectorAt(x, y) {
    if (Math.hypot(x, y) > ARENA_R) return -1;
    if (Geo.cornDist(x, y) < CORN_R) return 0;
    return Geo.sectorAtRaw(x, y);
  },
  /* sector wedge only, ignoring the Cornucopia disc */
  sectorAtRaw(x, y) {
    if (Math.hypot(x, y) > ARENA_R) return -1;
    let a = Math.atan2(y, x) + Math.PI / 2;
    let k = Math.round(a / SECTOR_ANGLE);
    k = ((k % 12) + 12) % 12;
    return k === 0 ? 12 : k;
  },
  point(k, rFrac, angleOffset) {
    const a = Geo.centerAngle(k) + (angleOffset || 0);
    return { x: Math.cos(a) * ARENA_R * rFrac, y: Math.sin(a) * ARENA_R * rFrac };
  },
  center(k, rFrac) { return Geo.point(k, rFrac == null ? 0.62 : rFrac, 0); },
  neighbors(k) { return [k === 1 ? 12 : k - 1, k === 12 ? 1 : k + 1]; },
  randomPointInSector(k, rnd) {
    rnd = rnd || Math.random;
    const a0 = Geo.centerAngle(k) - SECTOR_ANGLE / 2 + 0.05;
    const a1 = Geo.centerAngle(k) + SECTOR_ANGLE / 2 - 0.05;
    const a = a0 + rnd() * (a1 - a0);
    const rMin = CORN_R + 40, rMax = ARENA_R - 50;
    const r = Math.sqrt(rnd() * (rMax * rMax - rMin * rMin) + rMin * rMin);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  },
  randomPointInArena() {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (ARENA_R - 60);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  },
  wedgePathScreen(ctx, k) {
    const [cx, cy] = Camera.toScreen(0, 0);
    const a0 = Geo.centerAngle(k) - SECTOR_ANGLE / 2, a1 = a0 + SECTOR_ANGLE;
    ctx.beginPath();
    ctx.arc(cx, cy, Camera.s(ARENA_R), a0, a1);
    ctx.arc(cx, cy, Camera.s(CORN_R), a1, a0, true);
    ctx.closePath();
  },
  wedgePathWorld(g, k) {
    const a0 = Geo.centerAngle(k) - SECTOR_ANGLE / 2, a1 = a0 + SECTOR_ANGLE;
    g.beginPath();
    g.arc(0, 0, ARENA_R, a0, a1);
    g.arc(0, 0, CORN_R, a1, a0, true);
    g.closePath();
  },
};

/* ---------- camera ---------- */
const Camera = {
  canvas: null, ctx: null, w: 0, h: 0, dpr: 1, cx: 0, cy: 0, scale: 1,
  init(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.resize(); },
  get cam() { return gameState.camera; },
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.cx = this.w / 2; this.cy = this.h / 2;
    this.updateScale();
  },
  updateScale() { this.scale = Math.min(this.w, this.h) / (2 * (ARENA_R + 70)) * this.cam.zoom; },
  toScreen(x, y) { const c = this.cam; return [this.cx + (x - c.x) * this.scale, this.cy + (y - c.y) * this.scale]; },
  toWorld(sx, sy) { const c = this.cam; return [(sx - this.cx) / this.scale + c.x, (sy - this.cy) / this.scale + c.y]; },
  s(len) { return len * this.scale; },
  zoomAt(sx, sy, factor) {
    const c = this.cam;
    const [wx, wy] = this.toWorld(sx, sy);
    c.zoom = Util.clamp(c.zoom * factor, CONFIG.MIN_ZOOM, CONFIG.MAX_ZOOM);
    this.updateScale();
    const [nx, ny] = this.toWorld(sx, sy);
    c.x += wx - nx; c.y += wy - ny;
    this.clampPan();
  },
  pan(dx, dy) { const c = this.cam; c.x -= dx / this.scale; c.y -= dy / this.scale; this.clampPan(); },
  clampPan() { const c = this.cam, lim = ARENA_R * 0.95; c.x = Util.clamp(c.x, -lim, lim); c.y = Util.clamp(c.y, -lim, lim); },
  reset() { const c = this.cam; c.x = 0; c.y = 0; c.zoom = 1; this.updateScale(); },
  focus(x, y, zoom) {
    const c = this.cam;
    c.x = x; c.y = y; c.zoom = Util.clamp(zoom || Math.max(c.zoom, 2), CONFIG.MIN_ZOOM, CONFIG.MAX_ZOOM);
    this.updateScale(); this.clampPan();
  },
  /* render through another canvas/viewport (camera windows) without duplicating any draw code */
  withView(view, fn) {
    const saved = { canvas: this.canvas, ctx: this.ctx, w: this.w, h: this.h, dpr: this.dpr, cx: this.cx, cy: this.cy, scale: this.scale, cam: gameState.camera };
    this.canvas = view.canvas; this.ctx = view.ctx; this.w = view.w; this.h = view.h; this.dpr = view.dpr; this.cx = view.w / 2; this.cy = view.h / 2;
    gameState.camera = view.cam; this.updateScale();
    try { fn(); }
    finally { gameState.camera = saved.cam; Object.assign(this, { canvas: saved.canvas, ctx: saved.ctx, w: saved.w, h: saved.h, dpr: saved.dpr, cx: saved.cx, cy: saved.cy, scale: saved.scale }); }
  },
};

/* ---------- flat pixel-style arena texture (drawn once per arena, in world units) ---------- */
const MapTexture = {
  canvas: null, arena: null, shimmer: [],
  build() {
    const SIZE = CONFIG.MAP_TEXTURE_SIZE, E = ARENA_R + 40, ps = SIZE / (2 * E);
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d');
    g.setTransform(ps, 0, 0, ps, SIZE / 2, SIZE / 2);
    const arena = arenaDef();
    const rng = Util.seeded(20240613 + Avatar.hash(gameState.arena));
    this.shimmer = [];
    if (typeof Arenas !== 'undefined') Arenas.apply(gameState.arena);
    g.fillStyle = arena.ground;
    g.beginPath(); g.arc(0, 0, ARENA_R, 0, TAU); g.fill();
    if (arena.custom) { this.fillGrid(g, rng); this.drawPaths(g); this.decorateGrid(g, rng); }
    else {
      for (let k = 1; k <= 12; k++) this.fillSector(g, k, rng);
      this.drawRiver(g, rng);
      this.drawPaths(g);
      for (let k = 1; k <= 12; k++) this.decorateSector(g, k, rng);
    }
    this.drawDividers(g);
    this.drawPedestals(g);
    this.drawCornucopia(g);
    this.drawBoundary(g);
    this.canvas = c; this.arena = gameState.arena;
    return c;
  },
  ensure() { if (!this.canvas || this.arena !== gameState.arena) this.build(); },
  styleOf(k) { return CONFIG.BIOME_STYLES[Geo.biomeOf(k)] || CONFIG.BIOME_STYLES.meadow; },
  /* ---- custom arenas: one flat square per painted cell, then decorations per cell biome ---- */
  fillGrid(g, rng) {
    const grid = Arenas.gridFor(gameState.arena), n = grid.cells, size = 2 * ARENA_R / n;
    g.save(); g.beginPath(); g.arc(0, 0, ARENA_R, 0, TAU); g.clip();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const b = CONFIG.BIOME_INDEX[grid.data[j * n + i]], st = CONFIG.BIOME_STYLES[b] || CONFIG.BIOME_STYLES.meadow;
      const x = -ARENA_R + i * size, y = -ARENA_R + j * size;
      g.fillStyle = st.base; g.fillRect(x, y, size + 0.5, size + 0.5);
      if (rng() < 0.08) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x, y, size + 0.5, size + 0.5); }
      if (st.kind === 'water' && rng() < 0.35) this.shimmer.push({ x: x + rng() * size, y: y + rng() * size });
    }
    // soften cell edges between different biomes with a thin dark seam
    g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = grid.data[j * n + i], x = -ARENA_R + i * size, y = -ARENA_R + j * size;
      if (i + 1 < n && grid.data[j * n + i + 1] !== v) { g.beginPath(); g.moveTo(x + size, y); g.lineTo(x + size, y + size); g.stroke(); }
      if (j + 1 < n && grid.data[(j + 1) * n + i] !== v) { g.beginPath(); g.moveTo(x, y + size); g.lineTo(x + size, y + size); g.stroke(); }
    }
    g.restore();
  },
  decorateGrid(g, rng) {
    const grid = Arenas.gridFor(gameState.arena), n = grid.cells, size = 2 * ARENA_R / n, K = this.KIT;
    const pts = [];
    for (let i = 0; i < 900; i++) { const p = Geo.randomPointInArena(); if (Geo.cornDist(p.x, p.y) < CORN_R + 40) continue; pts.push(p); }
    pts.sort((a, b) => a.y - b.y);
    g.save(); g.beginPath(); g.arc(0, 0, ARENA_R, 0, TAU); g.clip();
    for (const p of pts) {
      const b = Arenas.biomeAtGrid(grid, p.x, p.y), st = CONFIG.BIOME_STYLES[b] || CONFIG.BIOME_STYLES.meadow, D = this.DECO[b] || this.DECO.meadow;
      if (rng() < 0.55) D(g, p, st, rng, K, Geo.sectorAtRaw(p.x, p.y));
    }
    g.restore();
  },
  fillSector(g, k, rng) {
    const st = this.styleOf(k);
    g.save(); Geo.wedgePathWorld(g, k); g.clip();
    g.fillStyle = st.base; g.fill();
    // subtle ground variation: a few darker patches
    g.fillStyle = 'rgba(0,0,0,0.06)';
    for (let i = 0; i < 6; i++) { const p = Geo.randomPointInSector(k, rng); g.fillRect(p.x - 50, p.y - 30, 100 + rng() * 80, 60 + rng() * 40); }
    if (st.kind === 'water') for (let i = 0; i < 26; i++) { const p = Geo.randomPointInSector(k, rng); this.shimmer.push({ x: p.x, y: p.y }); }
    g.restore();
  },
  /* a river from the water sector (3) winding past the Cornucopia and out through sector 5 */
  drawRiver(g, rng) {
    const water = CONFIG.BIOME_STYLES[Geo.biomeOf(3)] || CONFIG.BIOME_STYLES.lake;
    const a = Geo.center(3, 0.55), b = Geo.point(4, 0.3, 0.1), c = Geo.point(5, 0.62, -0.08), d = Geo.point(5, 1.02, 0.05);
    g.save(); g.beginPath(); g.arc(0, 0, ARENA_R, 0, TAU); g.clip();
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, col] of [[34, '#1d2330'], [26, water.base], [10, water.c1]]) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(b.x, b.y, c.x, c.y); g.quadraticCurveTo((c.x + d.x) / 2 + 40, (c.y + d.y) / 2, d.x, d.y); g.stroke();
      if (w === 10) { g.setLineDash([18, 26]); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke(); g.setLineDash([]); }
    }
    for (let i = 0; i < 14; i++) { const t = i / 14, x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * b.x + t * t * c.x, y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * b.y + t * t * c.y; this.shimmer.push({ x: x + rng() * 10 - 5, y: y + rng() * 10 - 5 }); }
    g.restore();
  },
  /* a ring path at half radius plus spokes to the Cornucopia */
  drawPaths(g) {
    g.save(); g.beginPath(); g.arc(0, 0, ARENA_R, 0, TAU); g.clip();
    g.lineCap = 'round';
    for (const [w, col] of [[18, 'rgba(29,35,48,0.45)'], [12, '#d9c7a0']]) {
      g.strokeStyle = col; g.lineWidth = w;
      g.beginPath(); g.arc(0, 0, ARENA_R * 0.5, 0, TAU); g.stroke();
      for (let k = 2; k <= 12; k += 2) { const a = Geo.centerAngle(k), ex = Math.cos(a) * ARENA_R * 0.5, ey = Math.sin(a) * ARENA_R * 0.5, d = Math.hypot(ex - CORN.x, ey - CORN.y), ux = (ex - CORN.x) / d, uy = (ey - CORN.y) / d; g.beginPath(); g.moveTo(CORN.x + ux * (CORN_R + 10), CORN.y + uy * (CORN_R + 10)); g.lineTo(ex, ey); g.stroke(); }
    }
    g.fillStyle = 'rgba(29,35,48,0.35)';
    for (let i = 0; i < 160; i++) { const a = i / 160 * TAU, r = ARENA_R * 0.5 + (i % 2 ? 4 : -4); g.fillRect(Math.cos(a) * r - 1.5, Math.sin(a) * r - 1.5, 3, 3); }
    g.restore();
  },
  decorateSector(g, k, rng) {
    const st = this.styleOf(k), biome = Geo.biomeOf(k);
    g.save(); Geo.wedgePathWorld(g, k); g.clip();
    const pts = [];
    for (let i = 0; i < 70; i++) pts.push(Geo.randomPointInSector(k, rng));
    pts.sort((a, b) => a.y - b.y);
    const K = this.KIT, D = this.DECO[biome] || this.DECO.meadow;
    for (const p of pts) D(g, p, st, rng, K, k);
    // reeds along the edges of water sectors
    if (st.kind === 'water') for (let i = 0; i < 24; i++) { const edge = rng() < 0.5 ? CORN_R + 30 + rng() * 40 : ARENA_R - 40 - rng() * 50; const a = Geo.centerAngle(k) + (rng() - 0.5) * SECTOR_ANGLE * 0.9; K.reed(g, Math.cos(a) * edge, Math.sin(a) * edge, rng); }
    g.restore();
  },
  /* ---- drawing kit (world units) ---- */
  KIT: {
    tree(g, x, y, v, c1, c2, rng) {
      g.fillStyle = '#5a3b1e'; g.fillRect(x - 3, y - 2, 6, 12);
      if (v === 0) { const s = 22 + rng() * 10; g.fillStyle = c2; g.fillRect(x - s / 2 + 4, y - s + 4, s, s); g.fillStyle = c1; g.fillRect(x - s / 2, y - s, s, s); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x - s / 2 + 4, y - s + 4, 6, 6); }
      else if (v === 1) { const h = 34 + rng() * 14, w = 24; g.fillStyle = c2; g.beginPath(); g.moveTo(x - w / 2 + 3, y + 3); g.lineTo(x + 3, y - h + 3); g.lineTo(x + w / 2 + 3, y + 3); g.closePath(); g.fill(); g.fillStyle = c1; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x, y - h); g.lineTo(x + w / 2, y); g.closePath(); g.fill(); g.beginPath(); g.moveTo(x - w / 2 + 4, y - h * 0.45); g.lineTo(x, y - h * 1.1); g.lineTo(x + w / 2 - 4, y - h * 0.45); g.closePath(); g.fill(); }
      else { g.fillStyle = c2; g.fillRect(x - 14 + 3, y - 20 + 3, 28, 20); g.fillStyle = c1; g.fillRect(x - 14, y - 20, 12, 14); g.fillRect(x - 6, y - 28, 14, 18); g.fillRect(x + 2, y - 18, 12, 14); }
    },
    rock(g, x, y, s, rng) {
      s = s || 8 + rng() * 10;
      g.fillStyle = '#5f5f68'; g.beginPath(); g.moveTo(x - s, y + s * 0.5); g.lineTo(x - s * 0.6, y - s * 0.6); g.lineTo(x + s * 0.4, y - s); g.lineTo(x + s, y - s * 0.1); g.lineTo(x + s * 0.7, y + s * 0.6); g.closePath(); g.fill();
      g.fillStyle = '#9a9aa3'; g.beginPath(); g.moveTo(x - s * 0.7, y - s * 0.1); g.lineTo(x - s * 0.5, y - s * 0.5); g.lineTo(x + s * 0.3, y - s * 0.8); g.lineTo(x + s * 0.5, y - s * 0.2); g.closePath(); g.fill();
    },
    bush(g, x, y, c1, c2) { g.fillStyle = c2; g.fillRect(x - 8, y - 6, 16, 10); g.fillStyle = c1; g.fillRect(x - 10, y - 8, 10, 10); g.fillRect(x - 2, y - 11, 11, 11); g.fillRect(x + 2, y - 6, 8, 8); },
    reed(g, x, y, rng) { g.strokeStyle = '#8aa04a'; g.lineWidth = 2.5; for (let i = -1; i <= 1; i++) { const h = 16 + rng() * 10; g.beginPath(); g.moveTo(x + i * 4, y); g.lineTo(x + i * 4 + i, y - h); g.stroke(); g.fillStyle = '#6b4a2b'; g.fillRect(x + i * 4 + i - 2, y - h - 5, 4, 6); } },
    snow(g, x, y, rng) { const w = 18 + rng() * 26, h = 10 + rng() * 10; g.fillStyle = '#ffffff'; g.fillRect(x - w / 2, y - h / 2, w, h); g.fillRect(x - w / 2 + 4, y - h / 2 - 4, w - 8, 4); g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x - w / 2, y + h / 2 - 3, w, 3); },
    building(g, x, y, rng) {
      const w = 36 + rng() * 40, h = 30 + rng() * 50, broken = rng() < 0.7;
      g.fillStyle = '#3d3d46'; g.fillRect(x - w / 2 + 6, y - h + 6, w, h);
      g.fillStyle = '#8a8a94'; g.fillRect(x - w / 2, y - h, w, h);
      if (broken) { g.fillStyle = arenaDef().ground; g.beginPath(); g.moveTo(x - w / 2, y - h); g.lineTo(x - w / 2 + w * 0.3, y - h + 14); g.lineTo(x - w / 2 + w * 0.5, y - h + 2); g.lineTo(x + w / 2, y - h + 18); g.lineTo(x + w / 2, y - h); g.closePath(); g.fill(); }
      g.fillStyle = '#1d2330'; for (let r = 0; r < Math.floor(h / 14); r++) for (let q = 0; q < Math.floor(w / 14); q++) if ((r + q) % 3 !== 1) g.fillRect(x - w / 2 + 5 + q * 14, y - h + 18 + r * 14, 6, 7);
    },
    flower(g, x, y, c1, c2, rng) { g.fillStyle = rng() < 0.5 ? c1 : c2; g.fillRect(x - 4, y - 4, 8, 8); g.fillStyle = '#ffffff'; g.fillRect(x - 2, y - 2, 4, 4); },
    puddle(g, x, y, c1, c2, rng) { const w = 40 + rng() * 60, h = 20 + rng() * 26; g.fillStyle = c1; g.fillRect(x - w / 2, y - h / 2, w, h); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x - w / 2 + 6, y - h / 2 + 4, 12, 3); },
    cactus(g, x, y) { g.fillStyle = '#4f8f4f'; g.fillRect(x - 4, y - 28, 8, 30); g.fillRect(x - 14, y - 18, 8, 4); g.fillRect(x - 14, y - 24, 4, 10); g.fillRect(x + 6, y - 14, 8, 4); g.fillRect(x + 10, y - 22, 4, 12); },
    crack(g, x, y, c, rng) { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 20, y); g.lineTo(x - 6, y + 10 * (rng() - 0.5)); g.lineTo(x + 8, y - 8); g.lineTo(x + 22, y + 6); g.stroke(); },
    dune(g, x, y, c) { g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 40, y); g.quadraticCurveTo(x, y - 18, x + 40, y); g.stroke(); },
    shell(g, x, y, c1, c2, rng) { g.fillStyle = rng() < 0.5 ? c1 : c2; g.fillRect(x - 5, y - 3, 10, 6); },
    bricks(g, x, y, c1, c2, rng) { g.fillStyle = rng() < 0.6 ? c1 : c2; g.fillRect(x - 10, y - 5, 20, 10); },
    deadTree(g, x, y, c) { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 26); g.moveTo(x, y - 14); g.lineTo(x - 9, y - 22); g.moveTo(x, y - 18); g.lineTo(x + 9, y - 26); g.stroke(); },
    peak(g, x, y, w, h, snow) {
      g.fillStyle = '#6a6a75'; g.beginPath(); g.moveTo(x - w / 2, y + h / 2); g.lineTo(x, y - h / 2); g.lineTo(x + w / 2, y + h / 2); g.closePath(); g.fill();
      g.fillStyle = '#5a5763'; g.beginPath(); g.moveTo(x, y - h / 2); g.lineTo(x + w / 2, y + h / 2); g.lineTo(x + w * 0.1, y + h / 2); g.closePath(); g.fill();
      if (snow) { g.fillStyle = '#f0f0f0'; g.beginPath(); g.moveTo(x, y - h / 2); g.lineTo(x + w * 0.18, y - h * 0.15); g.lineTo(x - w * 0.18, y - h * 0.15); g.closePath(); g.fill(); }
    },
  },
  /* per-biome decoration: called once per random point */
  DECO: {
    forest(g, p, st, rng, K) { const r = rng(); if (r < 0.7) K.tree(g, p.x, p.y, Math.floor(rng() * 3), st.c1, st.c2, rng); else if (r < 0.85) K.bush(g, p.x, p.y, st.c1, st.c2); else if (r < 0.95) K.rock(g, p.x, p.y, 0, rng); },
    jungle(g, p, st, rng, K) { const r = rng(); if (r < 0.8) K.tree(g, p.x, p.y, rng() < 0.6 ? 2 : 0, st.c1, st.c2, rng); else K.bush(g, p.x, p.y, st.c1, st.c2); },
    pines(g, p, st, rng, K) { const r = rng(); if (r < 0.6) K.tree(g, p.x, p.y, 1, st.c1, st.c2, rng); else if (r < 0.8) K.snow(g, p.x, p.y, rng); else if (r < 0.92) K.rock(g, p.x, p.y, 0, rng); },
    park(g, p, st, rng, K) { const r = rng(); if (r < 0.4) K.tree(g, p.x, p.y, 0, st.c1, st.c2, rng); else if (r < 0.7) K.flower(g, p.x, p.y, '#f2d14c', '#e05d7a', rng); else if (r < 0.85) K.bush(g, p.x, p.y, st.c1, st.c2); },
    meadow(g, p, st, rng, K) { const r = rng(); if (r < 0.7) K.flower(g, p.x, p.y, st.c1, st.c2, rng); else if (r < 0.85) K.bush(g, p.x, p.y, '#5c8f36', '#3f7f3f'); else if (r < 0.92) K.rock(g, p.x, p.y, 0, rng); },
    swamp(g, p, st, rng, K) { const r = rng(); if (r < 0.35) K.puddle(g, p.x, p.y, st.c1, st.c2, rng); else if (r < 0.7) K.reed(g, p.x, p.y, rng); else if (r < 0.85) K.tree(g, p.x, p.y, 2, '#4a6b3a', '#2f4a2a', rng); },
    lake(g, p, st, rng, K) { if (rng() < 0.3) { g.fillStyle = st.c1; g.fillRect(p.x - 14, p.y, 28, 4); g.fillRect(p.x - 6, p.y - 8, 12, 4); } },
    sea(g, p, st, rng, K) { if (rng() < 0.3) { g.fillStyle = st.c1; g.fillRect(p.x - 14, p.y, 28, 4); g.fillRect(p.x - 6, p.y - 8, 12, 4); } },
    canal(g, p, st, rng, K) { if (rng() < 0.25) { g.fillStyle = st.c1; g.fillRect(p.x - 14, p.y, 28, 4); } if (rng() < 0.08) K.bricks(g, p.x, p.y, '#5a5a63', '#a0603f', rng); },
    oasis(g, p, st, rng, K) { const r = rng(); if (r < 0.25) { g.fillStyle = st.c1; g.fillRect(p.x - 14, p.y, 28, 4); } else if (r < 0.4) { g.fillStyle = '#5a3b1e'; g.fillRect(p.x - 3, p.y - 30, 6, 34); g.fillStyle = st.c2; g.fillRect(p.x - 22, p.y - 36, 44, 10); g.fillRect(p.x - 8, p.y - 44, 16, 10); } },
    ice(g, p, st, rng, K) { const r = rng(); if (r < 0.5) K.crack(g, p.x, p.y, st.c1, rng); else if (r < 0.8) K.snow(g, p.x, p.y, rng); },
    tundra(g, p, st, rng, K) { const r = rng(); if (r < 0.5) K.snow(g, p.x, p.y, rng); else if (r < 0.7) K.deadTree(g, p.x, p.y, st.c2); else if (r < 0.85) K.rock(g, p.x, p.y, 0, rng); else K.tree(g, p.x, p.y, 1, '#3d5d44', '#2a4230', rng); },
    desert(g, p, st, rng, K) { const r = rng(); if (r < 0.5) K.dune(g, p.x, p.y, st.c1); else if (r < 0.7) K.cactus(g, p.x, p.y); else if (r < 0.85) K.rock(g, p.x, p.y, 0, rng); },
    canyon(g, p, st, rng, K) { const r = rng(); if (r < 0.5) K.crack(g, p.x, p.y, st.c1, rng); else if (r < 0.8) K.rock(g, p.x, p.y, 10 + rng() * 14, rng); else { g.fillStyle = st.c2; g.fillRect(p.x - 10, p.y - 4, 20, 8); } },
    beach(g, p, st, rng, K) { const r = rng(); if (r < 0.5) K.shell(g, p.x, p.y, st.c1, st.c2, rng); else if (r < 0.65) K.rock(g, p.x, p.y, 0, rng); else if (r < 0.75) { g.fillStyle = '#5a3b1e'; g.fillRect(p.x - 3, p.y - 30, 6, 34); g.fillStyle = '#4f8f4f'; g.fillRect(p.x - 22, p.y - 36, 44, 10); g.fillRect(p.x - 8, p.y - 44, 16, 10); } },
    mountain(g, p, st, rng, K) { const r = rng(); if (r < 0.2) K.peak(g, p.x, p.y, 90 + rng() * 90, 80 + rng() * 80, rng() > 0.4); else if (r < 0.55) K.rock(g, p.x, p.y, 8 + rng() * 14, rng); else if (r < 0.7) K.snow(g, p.x, p.y, rng); },
    ruins(g, p, st, rng, K) { const r = rng(); if (r < 0.4) K.building(g, p.x, p.y, rng); else if (r < 0.7) K.bricks(g, p.x, p.y, st.c1, st.c2, rng); else if (r < 0.85) K.rock(g, p.x, p.y, 0, rng); },
    rubble(g, p, st, rng, K) { const r = rng(); if (r < 0.6) K.bricks(g, p.x, p.y, st.c1, st.c2, rng); else if (r < 0.8) K.rock(g, p.x, p.y, 0, rng); else K.building(g, p.x, p.y, rng); },
    tower(g, p, st, rng, K, k) { if (rng() < 0.3) K.bricks(g, p.x, p.y, st.c1, '#8a8a94', rng); else if (rng() < 0.3) K.building(g, p.x, p.y, rng); },
  },
  drawDividers(g) {
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
    for (let k = 1; k <= 12; k++) { const a = Geo.centerAngle(k) - SECTOR_ANGLE / 2; g.beginPath(); g.moveTo(Math.cos(a) * CORN_R, Math.sin(a) * CORN_R); g.lineTo(Math.cos(a) * ARENA_R, Math.sin(a) * ARENA_R); g.stroke(); }
  },
  drawPedestals(g) {
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = 205; g.fillStyle = '#1d2330'; g.fillRect(CORN.x + Math.cos(a) * r - 8, CORN.y + Math.sin(a) * r - 8, 16, 16); g.fillStyle = '#b9b9c2'; g.fillRect(CORN.x + Math.cos(a) * r - 6, CORN.y + Math.sin(a) * r - 6, 12, 12); }
  },
  drawCornucopia(g) {
    g.save(); g.translate(CORN.x, CORN.y);
    const oct = r => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
    g.fillStyle = '#1d2330'; oct(CORN_R + 6); g.fill();
    g.fillStyle = '#e6b03e'; oct(CORN_R); g.fill();
    g.fillStyle = '#b8821a'; oct(CORN_R * 0.7); g.fill();
    g.fillStyle = '#1d2330';
    g.beginPath(); g.moveTo(-60, 40); g.lineTo(-30, -50); g.lineTo(50, -40); g.lineTo(10, 0); g.lineTo(60, 50); g.closePath(); g.fill();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, d = 95; g.fillStyle = i % 2 ? '#c0392b' : '#6b4a2b'; g.fillRect(Math.cos(a) * d - 8, Math.sin(a) * d - 8, 16, 16); }
    g.restore();
    if (arenaDef().custom) return;
    // the mountain's crater and the city's tower sit at sector 12
    const k = 12, biome = Geo.biomeOf(k), c = Geo.center(k, 0.68);
    if (biome === 'mountain') { this.KIT.peak(g, c.x, c.y + 40, 320, 260, false); g.fillStyle = '#3a2a2a'; g.fillRect(c.x - 40, c.y - 100, 80, 16); g.fillStyle = '#ff6a00'; g.fillRect(c.x - 24, c.y - 96, 48, 8); }
    if (biome === 'tower') { g.fillStyle = '#3d3d46'; g.fillRect(c.x - 62, c.y - 152, 140, 320); g.fillStyle = '#8a8a94'; g.fillRect(c.x - 70, c.y - 160, 140, 320); g.fillStyle = '#f2d14c'; for (let r = 0; r < 9; r++) for (let q = 0; q < 3; q++) if ((r + q) % 3) g.fillRect(c.x - 50 + q * 40, c.y - 140 + r * 34, 18, 18); }
  },
  drawBoundary(g) {
    g.strokeStyle = '#1d2330'; g.lineWidth = 14; g.beginPath(); g.arc(0, 0, ARENA_R + 4, 0, TAU); g.stroke();
    g.strokeStyle = '#e6b03e'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, ARENA_R + 4, 0, TAU); g.stroke();
  },
};

/* ---------- short-lived visual effects (real-time) ---------- */
const Effects = {
  add(e) { e.t = 0; gameState.effects.push(e); return e; },
  update(real) {
    const list = gameState.effects;
    for (let i = list.length - 1; i >= 0; i--) { list[i].t += real; if (list[i].t >= list[i].dur) list.splice(i, 1); }
  },
  draw(ctx) { for (const e of gameState.effects) { const fn = this.draws[e.type]; if (fn) fn(ctx, e); } },

  poof(x, y, color) {
    const parts = [];
    for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 90; parts.push({ a, vx: Math.cos(a) * v, vy: Math.sin(a) * v }); }
    return this.add({ type: 'poof', x, y, color: color || '#fff', dur: 1.1, parts });
  },
  ring(x, y, maxR, color) { return this.add({ type: 'ring', x, y, maxR, color: color || '#ff7a1a', dur: 0.8 }); },
  lightning(x, y) {
    const pts = []; let px = x + Util.rand(-150, 150), py = y - 900;
    pts.push([px, py]);
    const steps = 9;
    for (let i = 1; i <= steps; i++) { const t = i / steps; pts.push([Util.lerp(px, x, t) + (i < steps ? Util.rand(-60, 60) : 0), Util.lerp(py, y, t)]); }
    return this.add({ type: 'lightning', x, y, pts, dur: 0.55 });
  },
  clash(x, y) { return this.add({ type: 'clash', x, y, dur: 1.3, rot: Math.random() * TAU }); },
  tree(x, y) { return this.add({ type: 'tree', x, y, dir: Math.random() * TAU, dur: 2.4 }); },
  net(x, y, r) { return this.add({ type: 'net', x, y, r, dur: 2.6 }); },
  pit(x, y, r) { return this.add({ type: 'pit', x, y, r, dur: 3 }); },
  sparkle(x, y, color) { return this.add({ type: 'sparkle', x, y, color: color || '#ffd36b', dur: 1.2 }); },
  zap(points) { return this.add({ type: 'zap', points, dur: 1.4 }); },
  text(x, y, text, color) { return this.add({ type: 'text', x, y, text, color: color || '#fff', dur: 1.4 }); },
  projectile(fx, fy, tx, ty, kind) { return this.add({ type: 'projectile', fx, fy, tx, ty, kind, dur: kind === 'slash' ? 0.25 : 0.4 }); },

  draws: {
    projectile(ctx, e) {
      const p = Math.min(1, e.t / e.dur), [fx, fy] = Camera.toScreen(e.fx, e.fy), [tx, ty] = Camera.toScreen(e.tx, e.ty);
      const x = fx + (tx - fx) * p, y = fy + (ty - fy) * p - Math.sin(p * Math.PI) * Camera.s(30);
      const ang = Math.atan2(ty - fy, tx - fx);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.lineCap = 'round';
      const L = Math.max(8, Camera.s(22));
      if (e.kind === 'arrow') { ctx.strokeStyle = '#8a5a0e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.lineTo(L / 2, 0); ctx.stroke(); ctx.fillStyle = '#b9b9c2'; ctx.beginPath(); ctx.moveTo(L / 2, 0); ctx.lineTo(L / 2 - 6, -3); ctx.lineTo(L / 2 - 6, 3); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#c0392b'; ctx.fillRect(-L / 2, -2, 5, 4); }
      else if (e.kind === 'spear') { ctx.strokeStyle = '#8a5a0e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-L * 0.7, 0); ctx.lineTo(L * 0.5, 0); ctx.stroke(); ctx.fillStyle = '#b9b9c2'; ctx.beginPath(); ctx.moveTo(L * 0.5, 0); ctx.lineTo(L * 0.5 - 8, -4); ctx.lineTo(L * 0.5 - 8, 4); ctx.closePath(); ctx.fill(); }
      else if (e.kind === 'knife') { ctx.rotate(p * 12); ctx.strokeStyle = '#b9b9c2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-L / 3, 0); ctx.lineTo(L / 3, 0); ctx.stroke(); }
      else if (e.kind === 'pebble') { ctx.fillStyle = '#5f5f68'; ctx.fillRect(-3, -3, 6, 6); }
      else if (e.kind === 'net') { ctx.strokeStyle = '#d9c7a0'; ctx.lineWidth = 1.5; const s = Math.max(6, Camera.s(16)) * (0.4 + p); for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * s / 2, -s / 2); ctx.lineTo(i * s / 2, s / 2); ctx.moveTo(-s / 2, i * s / 2); ctx.lineTo(s / 2, i * s / 2); ctx.stroke(); } }
      else if (e.kind === 'trap') { ctx.fillStyle = '#6b4a2b'; ctx.fillRect(-5, -4, 10, 8); ctx.strokeStyle = '#b9b9c2'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(0, -10); ctx.lineTo(5, -4); ctx.stroke(); }
      ctx.restore();
    },
    poof(ctx, e) {
      const p = e.t / e.dur, [sx, sy] = Camera.toScreen(e.x, e.y);
      ctx.save(); ctx.globalAlpha = 1 - p;
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4, d = Camera.s(10 + p * 38), r = Camera.s(22 * (1 - p * 0.4)); ctx.fillStyle = i % 2 ? '#f4f4f4' : '#cfd3dc'; ctx.beginPath(); ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, r, 0, TAU); ctx.fill(); }
      ctx.fillStyle = e.color;
      for (const q of e.parts) { const [px, py] = Camera.toScreen(e.x + q.vx * p, e.y + q.vy * p); ctx.fillRect(px - 3, py - 3, Camera.s(10 * (1 - p)) + 2, Camera.s(10 * (1 - p)) + 2); }
      ctx.restore();
    },
    ring(ctx, e) {
      const p = e.t / e.dur, [sx, sy] = Camera.toScreen(e.x, e.y);
      ctx.save(); ctx.globalAlpha = (1 - p);
      ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(sx, sy, Camera.s(e.maxR * 0.6 * (1 - p)), 0, TAU); ctx.fill();
      ctx.strokeStyle = e.color; ctx.lineWidth = Math.max(2, Camera.s(10 * (1 - p))); ctx.beginPath(); ctx.arc(sx, sy, Camera.s(e.maxR * p), 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, Camera.s(e.maxR * p * 0.7), 0, TAU); ctx.stroke();
      ctx.restore();
    },
    lightning(ctx, e) {
      const p = e.t / e.dur;
      ctx.save();
      if (p < 0.3) { ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * (1 - p / 0.3)) + ')'; ctx.fillRect(0, 0, Camera.w, Camera.h); }
      ctx.globalAlpha = 1 - p; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#8fd0ff'; ctx.lineWidth = 7;
      ctx.beginPath(); e.pts.forEach((q, i) => { const [x, y] = Camera.toScreen(q[0], q[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
      const [sx, sy] = Camera.toScreen(e.x, e.y);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * (1 - p)) + ')'; ctx.beginPath(); ctx.arc(sx, sy, Camera.s(CONFIG.EVENTS.storm.strikeRadius * p), 0, TAU); ctx.fill();
      ctx.restore();
    },
    clash(ctx, e) {
      const p = e.t / e.dur, [sx, sy] = Camera.toScreen(e.x, e.y);
      const sc = Math.sin(Math.min(1, p * 1.6) * Math.PI) * 1.1 + 0.2;
      ctx.save(); ctx.globalAlpha = 1 - p * p; ctx.translate(sx, sy); ctx.rotate(e.rot + p * 0.8);
      const R1 = Camera.s(42) * sc, R2 = R1 * 0.5;
      ctx.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? R2 : R1, a = i / 16 * TAU; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath();
      ctx.fillStyle = '#ffd93d'; ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 3; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1a1a'; ctx.font = 'bold ' + Math.max(8, R1 * 0.45) + 'px Silkscreen, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('POW', 0, 1);
      ctx.restore();
    },
    tree(ctx, e) {
      const fall = Math.min(1, e.t / 0.8), p = e.t / e.dur, ease = fall * fall;
      const [bx, by] = Camera.toScreen(e.x, e.y);
      const len = Camera.s(95), ang = -Math.PI / 2 + (e.dir + Math.PI / 2) * ease;
      const tipX = bx + Math.cos(ang) * len, tipY = by + Math.sin(ang) * len;
      ctx.save(); ctx.globalAlpha = p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1;
      ctx.strokeStyle = '#5a3b1e'; ctx.lineWidth = Math.max(4, Camera.s(14)); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tipX, tipY); ctx.stroke();
      ctx.fillStyle = '#2d7a3c'; ctx.fillRect(tipX - Camera.s(30), tipY - Camera.s(30), Camera.s(60), Camera.s(60));
      ctx.restore();
    },
    net(ctx, e) {
      const drop = Math.min(1, e.t / 0.45), p = e.t / e.dur;
      const [sx, sy] = Camera.toScreen(e.x, e.y), r = Camera.s(e.r) * (0.3 + 0.7 * drop);
      ctx.save(); ctx.globalAlpha = p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.clip();
      ctx.strokeStyle = '#d9c7a0'; ctx.lineWidth = 2;
      const step = r / 4;
      for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(sx + i * step, sy - r); ctx.lineTo(sx + i * step, sy + r); ctx.stroke(); ctx.beginPath(); ctx.moveTo(sx - r, sy + i * step); ctx.lineTo(sx + r, sy + i * step); ctx.stroke(); }
      ctx.strokeStyle = '#8a7b5c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(sx, sy, r - 2, 0, TAU); ctx.stroke();
      ctx.restore();
    },
    pit(ctx, e) {
      const open = Math.min(1, e.t / 0.4), p = e.t / e.dur, [sx, sy] = Camera.toScreen(e.x, e.y);
      ctx.save(); ctx.globalAlpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
      ctx.fillStyle = '#120d08'; ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(sx, sy, Camera.s(e.r) * open, Camera.s(e.r) * 0.6 * open, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    },
    sparkle(ctx, e) {
      const p = e.t / e.dur, [sx, sy] = Camera.toScreen(e.x, e.y);
      ctx.save(); ctx.globalAlpha = 1 - p; ctx.fillStyle = e.color;
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + p * 3, d = Camera.s(12 + p * 30); const s = Camera.s(8 * (1 - p)) + 2; ctx.fillRect(sx + Math.cos(a) * d - s / 2, sy + Math.sin(a) * d - s / 2, s, s); }
      ctx.restore();
    },
    zap(ctx, e) {
      const p = e.t / e.dur;
      ctx.save(); ctx.globalAlpha = (1 - p) * (0.6 + 0.4 * Math.random());
      ctx.strokeStyle = '#8fd0ff'; ctx.lineWidth = 3;
      for (const pt of e.points) { const [sx, sy] = Camera.toScreen(pt.x, pt.y); for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(sx, sy); let x = sx, y = sy; for (let j = 0; j < 4; j++) { x += Util.rand(-18, 18); y += Util.rand(-18, 18); ctx.lineTo(x, y); } ctx.stroke(); } }
      ctx.restore();
    },
    text(ctx, e) {
      const p = e.t / e.dur, [sx, sy] = Camera.toScreen(e.x, e.y);
      ctx.save(); ctx.globalAlpha = 1 - p;
      ctx.font = 'bold 11px Silkscreen, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = e.color;
      ctx.strokeText(e.text, sx, sy - 18 - p * 22); ctx.fillText(e.text, sx, sy - 18 - p * 22);
      ctx.restore();
    },
  },
};

/* ---------- frame rendering ---------- */
const MapRenderer = {
  _hatch: {},
  init() {},
  /* diagonal hatch pattern used for hazard zones */
  hatch(ctx, color) {
    if (!this._hatch[color]) {
      const c = document.createElement('canvas'); c.width = c.height = 10;
      const g = c.getContext('2d'); g.strokeStyle = color; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-2, 12); g.lineTo(12, -2); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(8, 12); g.lineTo(12, 8); g.stroke();
      this._hatch[color] = ctx.createPattern(c, 'repeat');
    }
    return this._hatch[color];
  },
  render(nowS) {
    const ctx = Camera.ctx, w = Camera.w, h = Camera.h;
    ctx.setTransform(Camera.dpr, 0, 0, Camera.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    this.drawTexture(ctx);
    this.drawShimmer(ctx, nowS);
    this.drawScars(ctx);
    this.drawGrid(ctx);
    Events.drawGround(ctx, nowS);
    Phases.drawGround(ctx, nowS);
    Traps.draw(ctx, nowS);
    NPC.draw(ctx, nowS);
    Events.drawAir(ctx, nowS);
    Gifts.draw(ctx, nowS);
    this.drawNight(ctx, w, h);
    this.drawSectorOverlays(ctx, nowS);
    Effects.draw(ctx);
    Phases.drawAir(ctx, nowS);
    Recap.drawConfetti(ctx);
    this.drawCannonFlash(ctx, w, h);
  },
  /* render a recorded frame (replays): same layers, data from the frame */
  renderFrame(nowS, frame) {
    const ctx = Camera.ctx, w = Camera.w, h = Camera.h;
    ctx.setTransform(Camera.dpr, 0, 0, Camera.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    this.drawTexture(ctx);
    this.drawShimmer(ctx, nowS);
    this.drawScars(ctx);
    this.drawGrid(ctx);
    Events.drawGround(ctx, nowS, frame.events);
    const savedWall = gameState.wall; gameState.wall = frame.wall ? { radius: frame.wall } : null;
    const list = frame.tributes.map(f => { const t = tributeById(f.id); if (!t) return null; const o = Object.create(t); o.dx = f.x; o.dy = f.y; o.facing = f.facing; o.action = f.action; o.status = f.status; o.health = f.health; return o; }).filter(Boolean);
    NPC.draw(ctx, nowS, list);
    Events.drawAir(ctx, nowS, frame.events);
    Phases.drawAir(ctx, nowS);
    gameState.wall = savedWall;
    this.drawNight(ctx, w, h);
  },
  drawTexture(ctx) {
    MapTexture.ensure();
    const E = ARENA_R + 40, [sx, sy] = Camera.toScreen(-E, -E), size = Camera.s(2 * E);
    ctx.drawImage(MapTexture.canvas, sx, sy, size, size);
  },
  clipArena(ctx) { const [cx, cy] = Camera.toScreen(0, 0); ctx.beginPath(); ctx.arc(cx, cy, Camera.s(ARENA_R), 0, TAU); ctx.clip(); },
  /* two-frame water shimmer: short light dashes that hop every half second */
  drawShimmer(ctx, nowS) {
    const pts = MapTexture.shimmer;
    if (!pts.length || Camera.scale < 0.18) return;
    const frame = Math.floor(nowS * 2) % 2, len = Math.max(4, Camera.s(14)), off = Camera.s(frame ? 7 : -7);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const p of pts) { const [sx, sy] = Camera.toScreen(p.x, p.y); if (sx < -20 || sy < -20 || sx > Camera.w + 20 || sy > Camera.h + 20) continue; ctx.fillRect(Math.round(sx + off - len / 2), Math.round(sy), len, 2); }
  },
  /* 1 px world-aligned grid, clipped to the arena */
  drawGrid(ctx) {
    if (gameState.layers.grid === false) return;
    ctx.save(); this.clipArena(ctx);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 1;
    const step = Camera.scale < 0.35 ? 200 : 100;
    for (let v = -ARENA_R; v <= ARENA_R; v += step) {
      const [x0, y0] = Camera.toScreen(v, -ARENA_R), [x1, y1] = Camera.toScreen(-ARENA_R, v);
      ctx.beginPath(); ctx.moveTo(Math.round(x0) + 0.5, y0); ctx.lineTo(Math.round(x0) + 0.5, Camera.toScreen(v, ARENA_R)[1]); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1, Math.round(y1) + 0.5); ctx.lineTo(Camera.toScreen(ARENA_R, v)[0], Math.round(y1) + 0.5); ctx.stroke();
    }
    ctx.restore();
  },
  drawScars(ctx) {
    if (!gameState.scars.length) return;
    ctx.save(); this.clipArena(ctx);
    for (const s of gameState.scars) { const [sx, sy] = Camera.toScreen(s.x, s.y); ctx.fillStyle = s.color || '#2a2024'; ctx.beginPath(); ctx.arc(sx, sy, Camera.s(s.r), 0, TAU); ctx.fill(); ctx.strokeStyle = '#1d2330'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
  },
  drawNight(ctx, w, h) {
    if (gameState.layers.night === false) return;
    const dark = (1 - lightLevel()) * CONFIG.NIGHT_MAX_DARKNESS;
    if (dark <= 0.001) return;
    ctx.fillStyle = 'rgba(10,14,40,' + dark.toFixed(3) + ')'; ctx.fillRect(0, 0, w, h);
  },
  drawSectorOverlays(ctx, nowS) {
    const sel = gameState.selectedSector;
    if (sel) { Geo.wedgePathScreen(ctx, sel); ctx.fillStyle = 'rgba(230,176,62,0.22)'; ctx.fill(); ctx.strokeStyle = '#e6b03e'; ctx.lineWidth = 3; ctx.stroke(); }
    if (gameState.layers.sectors !== false) {
      ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let k = 1; k <= 12; k++) {
        const p = Geo.center(k, 0.9), [sx, sy] = Camera.toScreen(p.x, p.y);
        ctx.fillStyle = '#1d2330'; ctx.fillRect(sx - 11, sy - 9, 22, 18);
        ctx.fillStyle = k === sel ? '#e6b03e' : '#f3edd8'; ctx.fillRect(sx - 9, sy - 7, 18, 14);
        ctx.fillStyle = '#1d2330'; ctx.fillText(String(k), sx, sy + 1);
      }
    }
    for (const lab of Events.getLabels()) this.drawPill(ctx, lab.x, lab.y, lab.text, lab.color);
  },
  drawPill(ctx, wx, wy, text, color) {
    const [sx, sy] = Camera.toScreen(wx, wy);
    ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width + 14, th = 20;
    ctx.fillStyle = '#1d2330'; ctx.fillRect(sx - tw / 2 - 2, sy - th / 2 - 2, tw + 4, th + 4);
    ctx.fillStyle = '#f3edd8'; ctx.fillRect(sx - tw / 2, sy - th / 2, tw, th);
    ctx.fillStyle = color; ctx.fillRect(sx - tw / 2, sy - th / 2, 4, th);
    ctx.fillStyle = '#1d2330'; ctx.fillText(text, sx + 2, sy + 1);
  },
  drawCannonFlash(ctx, w, h) {
    if (gameState.cannonFlash <= 0) return;
    ctx.fillStyle = 'rgba(192,57,43,' + (gameState.cannonFlash * 0.4).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h);
  },
};

/* ---------- pointer input: tap / drag-pan / wheel & pinch zoom / hover ---------- */
const MapInput = {
  init(canvas) {
    const pointers = new Map();
    let start = null, last = null, moved = false, pinchDist = 0, pinchMid = null;
    const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const resetPointers = () => { pointers.clear(); start = null; last = null; moved = false; pinchDist = 0; pinchMid = null; };
    window.addEventListener('blur', resetPointers);
    document.addEventListener('visibilitychange', resetPointers);

    canvas.addEventListener('pointerdown', e => {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events may refuse capture */ }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, local(e));
      Game.noteActivity(); Sound.unlock();
      if (pointers.size === 1) { start = local(e); last = start; moved = false; }
      else if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(b[0] - a[0], b[1] - a[1]); pinchMid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; start = null; }
    });
    canvas.addEventListener('pointermove', e => {
      const pos = local(e);
      if (!pointers.has(e.pointerId)) { if (e.pointerType === 'mouse') this.hover(pos[0], pos[1]); return; }
      pointers.set(e.pointerId, pos);
      if (pointers.size === 1 && last) {
        const dx = pos[0] - last[0], dy = pos[1] - last[1];
        if (start && Math.hypot(pos[0] - start[0], pos[1] - start[1]) > 6) moved = true;
        if (moved) Camera.pan(dx, dy);
        last = pos;
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (pinchDist > 0) Camera.zoomAt(mid[0], mid[1], d / pinchDist);
        if (pinchMid) Camera.pan(mid[0] - pinchMid[0], mid[1] - pinchMid[1]);
        pinchDist = d; pinchMid = mid;
      }
    });
    const up = e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size === 0) { if (start && !moved) this.tap(start[0], start[1], e.pointerType); start = null; last = null; moved = false; pinchDist = 0; pinchMid = null; }
      else if (pointers.size === 1) { last = [...pointers.values()][0]; start = null; moved = true; }
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => { if (pointers.size === 0) UI.hideTooltip(); });
    canvas.addEventListener('wheel', e => { e.preventDefault(); Game.noteActivity(); const [sx, sy] = local(e); Camera.zoomAt(sx, sy, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  },
  hover(sx, sy) {
    const t = NPC.hitTest(sx, sy, 16);
    gameState.hoverTributeId = t ? t.id : null;
    if (t) UI.showTooltip(t, sx, sy, false);
    else { const trap = Traps.hitTest(sx, sy, 14); if (trap) UI.showTrapTooltip(trap, sx, sy); else UI.hideTooltip(); }
  },
  tap(sx, sy, pointerType) {
    const t = NPC.hitTest(sx, sy, pointerType === 'touch' ? 24 : 16);
    if (t) { UI.selectTribute(t.id, true); UI.showTooltip(t, sx, sy, true); Sound.click(); return; }
    const [wx, wy] = Camera.toWorld(sx, sy);
    const k = Geo.sectorAt(wx, wy);
    if (k >= 1) { UI.selectSector(k); Sound.click(); }
    else if (k === 0) UI.flashNote('The Cornucopia.');
    UI.hideTooltip();
  },
};
