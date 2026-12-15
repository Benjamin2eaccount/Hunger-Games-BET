/* ============================================================
   mapmaker.js — "Create your own arena": a grid-paint editor on
   a canvas. Biome brushes, brush size, eraser, random fill, undo,
   Cornucopia placement, up to 8 hazard spawn points (which hazard
   can happen where), name, save to the profile, export / import
   JSON. Saved arenas appear in the lobby's arena picker.
   ============================================================ */
const MapMaker = (() => {
  const M = CONFIG.MAPMAKER, IDX = CONFIG.BIOME_INDEX;
  const $ = id => document.getElementById(id);
  const esc = Util.escapeHtml;
  let def = null, grid = null, tool = 'paint', brush = 'forest', size = 2, hazardType = 'fire', undo = [], painting = false, lastCell = -1, open = false;

  function init() {
    $('mm-close').addEventListener('click', () => { close(); Sound.click(); });
    $('mm-save').addEventListener('click', () => { save(); Sound.click(); });
    $('mm-export').addEventListener('click', () => { exportJSON(); Sound.click(); });
    $('mm-import').addEventListener('change', importJSON);
    $('mm-delete').addEventListener('click', () => { if (def && Arenas.get(def.key) && confirmDelete()) { Arenas.remove(def.key); close(); Lobby.render(); UI.toast('Arena deleted', 'info'); } });
    $('mm-undo').addEventListener('click', () => { doUndo(); Sound.click(); });
    $('mm-random').addEventListener('click', () => { pushUndo(); randomFill(); draw(); Sound.click(); });
    $('mm-clear').addEventListener('click', () => { pushUndo(); grid.data.fill(IDX.indexOf(M.defaultBiome)); draw(); Sound.click(); });
    $('mm-brushes').addEventListener('click', e => { const b = e.target.closest('[data-brush]'); if (!b) return; brush = b.dataset.brush; tool = 'paint'; renderTools(); Sound.click(); });
    $('mm-sizes').addEventListener('click', e => { const b = e.target.closest('[data-size]'); if (!b) return; size = Number(b.dataset.size); renderTools(); Sound.click(); });
    $('mm-tools').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (!b) return; tool = b.dataset.tool; renderTools(); Sound.click(); });
    $('mm-hazard-type').addEventListener('change', () => { hazardType = $('mm-hazard-type').value; tool = 'hazard'; renderTools(); });
    $('mm-hazards').addEventListener('click', e => { const b = e.target.closest('[data-remove]'); if (!b) return; def.hazards.splice(Number(b.dataset.remove), 1); renderHazards(); draw(); Sound.click(); });
    $('mm-name').addEventListener('input', () => { def.label = $('mm-name').value.slice(0, 30); });
    $('mm-desc').addEventListener('input', () => { def.desc = $('mm-desc').value.slice(0, 80); });
    const c = $('mm-canvas');
    c.addEventListener('pointerdown', e => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } painting = true; lastCell = -1; if (tool === 'paint' || tool === 'erase') pushUndo(); act(e); });
    c.addEventListener('pointermove', e => { if (painting && (tool === 'paint' || tool === 'erase')) act(e); });
    const stop = () => { painting = false; lastCell = -1; };
    c.addEventListener('pointerup', stop); c.addEventListener('pointercancel', stop);
    $('mm-hazard-type').innerHTML = M.hazardTypes.map(t => `<option value="${t}">${CONFIG.EVENTS[t].icon} ${esc(CONFIG.EVENTS[t].label)}</option>`).join('');
  }

  /* ---- open / close ---- */
  function openEditor(key) {
    const existing = key ? Arenas.get(key) : null;
    def = existing ? JSON.parse(Arenas.toJSON(existing)) : { key: Arenas.newKey(), label: 'My arena', desc: '', cells: M.cells, grid: '', corn: { x: 0, y: 0 }, hazards: [] };
    grid = existing ? Arenas.decode(def) : Arenas.newGrid(M.cells, IDX.indexOf(M.defaultBiome));
    if (!existing) randomFill();
    undo = []; tool = 'paint'; open = true;
    $('screen-mapmaker').classList.remove('hidden');
    $('mm-name').value = def.label; $('mm-desc').value = def.desc || '';
    $('mm-delete').classList.toggle('hidden', !existing);
    renderTools(); renderHazards(); draw();
  }
  function close() { open = false; $('screen-mapmaker').classList.add('hidden'); }
  function isOpen() { return open; }
  function confirmDelete() { return true; }

  /* ---- editing ---- */
  function cellFromEvent(e) {
    const c = $('mm-canvas'), r = c.getBoundingClientRect(), n = grid.cells;
    const i = Math.floor((e.clientX - r.left) / r.width * n), j = Math.floor((e.clientY - r.top) / r.height * n);
    if (i < 0 || j < 0 || i >= n || j >= n) return null;
    return { i, j, x: -ARENA_R + (i + 0.5) * (2 * ARENA_R / n), y: -ARENA_R + (j + 0.5) * (2 * ARENA_R / n) };
  }
  function act(e) {
    const cell = cellFromEvent(e); if (!cell) return;
    if (tool === 'paint' || tool === 'erase') {
      const id = cell.j * grid.cells + cell.i; if (id === lastCell) return; lastCell = id;
      const v = tool === 'erase' ? IDX.indexOf(M.defaultBiome) : IDX.indexOf(brush), rad = size - 1;
      for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
        if (di * di + dj * dj > rad * rad + 0.5) continue;
        const i = cell.i + di, j = cell.j + dj; if (i < 0 || j < 0 || i >= grid.cells || j >= grid.cells) continue;
        grid.data[j * grid.cells + i] = v;
      }
      draw();
    } else if (tool === 'corn') {
      if (Math.hypot(cell.x, cell.y) > ARENA_R * 0.7) { UI.toast('The Cornucopia has to stay well inside the arena', 'bad'); return; }
      def.corn = { x: Math.round(cell.x), y: Math.round(cell.y) }; draw(); painting = false;
    } else if (tool === 'hazard') {
      if (Math.hypot(cell.x, cell.y) > ARENA_R - 40) { UI.toast('Place hazards inside the arena', 'bad'); return; }
      if (def.hazards.length >= M.maxHazards) { UI.toast(`At most ${M.maxHazards} hazard spawn points`, 'bad'); painting = false; return; }
      def.hazards.push({ type: hazardType, x: Math.round(cell.x), y: Math.round(cell.y) }); renderHazards(); draw(); painting = false;
    }
  }
  function pushUndo() { undo.push(new Uint8Array(grid.data)); if (undo.length > M.undoDepth) undo.shift(); $('mm-undo').disabled = false; }
  function doUndo() { const prev = undo.pop(); if (prev) { grid.data.set(prev); draw(); } $('mm-undo').disabled = !undo.length; }
  function randomFill() {
    const n = grid.cells, rnd = Math.random;
    grid.data.fill(IDX.indexOf(M.defaultBiome));
    const blobs = Util.randInt(M.randomBlobs[0], M.randomBlobs[1]);
    for (let b = 0; b < blobs; b++) {
      const biome = Util.pick(M.brushes), v = IDX.indexOf(biome), cx = Util.randInt(2, n - 3), cy = Util.randInt(2, n - 3), r = Util.randInt(M.randomBlobRadius[0], M.randomBlobRadius[1]);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (i * i + j * j > r * r * (0.7 + rnd() * 0.5)) continue; const x = cx + i, y = cy + j; if (x < 0 || y < 0 || x >= n || y >= n) continue; grid.data[y * n + x] = v; }
    }
  }

  /* ---- drawing ---- */
  function draw() {
    const c = $('mm-canvas'), ctx = c.getContext('2d'), n = grid.cells, px = c.width / n;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#1d2330'; ctx.fillRect(0, 0, c.width, c.height);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -ARENA_R + (i + 0.5) * (2 * ARENA_R / n), y = -ARENA_R + (j + 0.5) * (2 * ARENA_R / n);
      const inside = Math.hypot(x, y) <= ARENA_R;
      const st = CONFIG.BIOME_STYLES[IDX[grid.data[j * n + i]]] || CONFIG.BIOME_STYLES.meadow;
      ctx.fillStyle = inside ? st.base : '#2b3344'; ctx.fillRect(i * px, j * px, px + 0.5, px + 0.5);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
    for (let i = 0; i <= n; i += 4) { ctx.beginPath(); ctx.moveTo(i * px + 0.5, 0); ctx.lineTo(i * px + 0.5, c.height); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * px + 0.5); ctx.lineTo(c.width, i * px + 0.5); ctx.stroke(); }
    ctx.strokeStyle = '#e6b03e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c.width / 2, c.height / 2, c.width / 2 - 2, 0, TAU); ctx.stroke();
    // sector numbers (labelling layer)
    ctx.font = 'bold 11px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 1; k <= 12; k++) { const p = Geo.center(k, 0.9), sx = (p.x + ARENA_R) / (2 * ARENA_R) * c.width, sy = (p.y + ARENA_R) / (2 * ARENA_R) * c.height; ctx.fillStyle = 'rgba(29,35,48,0.75)'; ctx.fillRect(sx - 9, sy - 8, 18, 16); ctx.fillStyle = '#f3edd8'; ctx.fillText(String(k), sx, sy + 1); }
    const toPx = (x, y) => [(x + ARENA_R) / (2 * ARENA_R) * c.width, (y + ARENA_R) / (2 * ARENA_R) * c.height];
    // cornucopia
    { const [sx, sy] = toPx(def.corn.x, def.corn.y), r = CORN_R / (2 * ARENA_R) * c.width; ctx.fillStyle = '#1d2330'; ctx.beginPath(); ctx.arc(sx, sy, r + 2, 0, TAU); ctx.fill(); ctx.fillStyle = '#e6b03e'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#1d2330'; ctx.font = 'bold 10px "JetBrains Mono", monospace'; ctx.fillText('CORN', sx, sy + 1); }
    // hazard points
    def.hazards.forEach((h, i) => { const [sx, sy] = toPx(h.x, h.y); ctx.fillStyle = '#1d2330'; ctx.beginPath(); ctx.arc(sx, sy, 13, 0, TAU); ctx.fill(); ctx.fillStyle = '#f3edd8'; ctx.beginPath(); ctx.arc(sx, sy, 11, 0, TAU); ctx.fill(); ctx.font = '13px sans-serif'; ctx.fillStyle = '#000'; ctx.fillText(CONFIG.EVENTS[h.type].icon, sx, sy + 1); ctx.font = 'bold 9px "JetBrains Mono", monospace'; ctx.fillStyle = '#f3edd8'; ctx.fillText(String(i + 1), sx + 11, sy - 9); });
  }
  function renderTools() {
    $('mm-brushes').innerHTML = M.brushes.map(b => `<button class="mm-brush ${tool === 'paint' && brush === b ? 'active' : ''}" data-brush="${b}"><i style="background:${CONFIG.BIOME_STYLES[b].base}"></i>${CONFIG.BIOME_ICONS[b] || ''} ${b}</button>`).join('');
    $('mm-sizes').innerHTML = M.brushSizes.map(s => `<button class="${size === s ? 'active' : ''}" data-size="${s}">${s}</button>`).join('');
    $('mm-tools').querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
    $('mm-hazard-type').value = hazardType;
    $('mm-undo').disabled = !undo.length;
  }
  function renderHazards() {
    $('mm-hazard-count').textContent = `${def.hazards.length} / ${M.maxHazards}`;
    $('mm-hazards').innerHTML = def.hazards.length ? def.hazards.map((h, i) => `<li class="leg"><span>${i + 1}. ${CONFIG.EVENTS[h.type].icon} ${esc(CONFIG.EVENTS[h.type].label)} · sector ${Math.max(1, Geo.sectorAtRaw(h.x, h.y))}</span><span></span><button class="btn small" data-remove="${i}">×</button></li>`).join('') : '<li class="note">No spawn points yet: every hazard may then happen anywhere. Place up to 8 to decide which hazards can occur where.</li>';
  }

  /* ---- persistence ---- */
  function collect() { def.grid = Arenas.encode(grid); def.cells = grid.cells; def.label = (def.label || '').trim() || 'My arena'; return def; }
  function save() {
    const d = Arenas.save(JSON.parse(JSON.stringify(collect())));
    Cast.data.arena = d.key; Cast.save();
    close();
    if (typeof Lobby !== 'undefined') { Lobby.render(); Lobby.pushSettings(); }
    UI.toast(`Arena "${d.label}" saved and selected`, 'good');
  }
  function exportJSON() {
    const text = Arenas.toJSON(collect()), a = document.createElement('a');
    a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(text); a.download = (def.label || 'arena').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.arena.json';
    document.body.appendChild(a); a.click(); a.remove();
    UI.toast('Arena exported as JSON', 'info');
  }
  function importJSON(e) {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { try { const d = Arenas.fromJSON(String(reader.result)); d.key = Arenas.newKey(); def = d; grid = Arenas.decode(d); undo = []; $('mm-name').value = d.label; $('mm-desc').value = d.desc || ''; renderHazards(); draw(); UI.toast(`Imported "${d.label}" — press Save to keep it`, 'good'); } catch (err) { UI.toast('Could not import: ' + err.message, 'bad'); } };
    reader.readAsText(file); e.target.value = '';
  }

  return { init, open: openEditor, close, isOpen, draw };
})();
