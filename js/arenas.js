/* ============================================================
   arenas.js — the arena registry: the five built-in arenas plus
   custom arenas painted in the map creator (saved in the profile,
   exported / imported as JSON, sent to guests at start). Every
   arena has a biome GRID (built-ins are sampled from their sector
   wedges) that the simulation reads for movement cost, cover and
   hazard eligibility; the 12 sectors stay as the labelling layer.
   ============================================================ */
const Arenas = (() => {
  const M = CONFIG.MAPMAKER, IDX = CONFIG.BIOME_INDEX;
  const gridCache = new Map();          // key → { cells, data: Uint8Array }
  let remote = null;                    // custom arena received from the host (guests)
  let active = null;                    // { key, def, grid, sectorBiomes }

  /* ---- definitions ---- */
  function saved() { return Cast.data && Array.isArray(Cast.data.customArenas) ? Cast.data.customArenas : []; }
  function get(key) { if (!key) return null; if (remote && remote.key === key) return remote; return saved().find(a => a.key === key) || null; }
  function isCustom(key) { return !!get(key); }
  function list() {
    const builtIn = Object.entries(CONFIG.ARENAS).map(([key, a]) => ({ key, label: a.label, icon: a.icon, desc: a.desc, biomes: a.biomes, signature: a.signature, custom: false }));
    const custom = saved().concat(remote && !saved().some(a => a.key === remote.key) ? [remote] : []).map(a => ({ key: a.key, label: a.label, icon: '🗺', desc: a.desc || 'Custom arena', biomes: sectorBiomes(gridOf(a)), custom: true }));
    return builtIn.concat(custom);
  }
  /* an arena definition in the shape CONFIG.ARENAS uses (arenaDef() calls this for custom keys) */
  function defFor(key) {
    const a = get(key); if (!a) return null;
    return { label: a.label, icon: '🗺', desc: a.desc || 'Custom arena', ground: a.ground || CONFIG.BIOME_STYLES[M.defaultBiome].base, biomes: sectorBiomes(gridOf(a)), signature: null, custom: true, corn: a.corn || { x: 0, y: 0 }, hazards: a.hazards || [] };
  }

  /* ---- grids ---- */
  function newGrid(cells, fill) { const d = new Uint8Array(cells * cells); if (fill) d.fill(fill); return { cells, data: d }; }
  function decode(a) {
    const cells = a.cells || M.cells, g = newGrid(cells, 0), str = String(a.grid || '');
    for (let i = 0; i < g.data.length; i++) { const v = str.charCodeAt(i) - 48; g.data[i] = v >= 0 && v < IDX.length ? v : 0; }
    return g;
  }
  function encode(g) { let s = ''; for (let i = 0; i < g.data.length; i++) s += String.fromCharCode(48 + g.data[i]); return s; }
  /* built-in arenas: sample the sector biome at each cell centre */
  function sampleBuiltIn(key) {
    const a = CONFIG.ARENAS[key], cells = M.cells, g = newGrid(cells, 0), size = 2 * ARENA_R / cells;
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
      const x = -ARENA_R + (i + 0.5) * size, y = -ARENA_R + (j + 0.5) * size, k = Geo.sectorAtRaw(x, y);
      const b = k >= 1 ? (a.biomes[k] || 'meadow') : M.defaultBiome;
      g.data[j * cells + i] = Math.max(0, IDX.indexOf(toGridBiome(b)));
    }
    return g;
  }
  /* built-in biomes outside the 8 paintable ones map to the nearest paintable kind for grid purposes */
  function toGridBiome(b) { return { jungle: 'forest', pines: 'forest', park: 'forest', beach: 'desert', sea: 'lake', ice: 'lake', canal: 'lake', oasis: 'lake', canyon: 'desert', rubble: 'ruins', tower: 'ruins' }[b] || (IDX.includes(b) ? b : 'meadow'); }
  function gridOf(a) { if (!a) return null; const k = a.key + ':' + (a.grid || '').length + ':' + (a.rev || 0); if (!gridCache.has(k)) gridCache.set(k, decode(a)); return gridCache.get(k); }
  function gridFor(key) {
    const a = get(key);
    if (a) return gridOf(a);
    if (!gridCache.has('builtin:' + key)) gridCache.set('builtin:' + key, sampleBuiltIn(CONFIG.ARENAS[key] ? key : CONFIG.DEFAULT_ARENA));
    return gridCache.get('builtin:' + key);
  }
  function cellAt(g, x, y) { const size = 2 * ARENA_R / g.cells, i = Math.floor((x + ARENA_R) / size), j = Math.floor((y + ARENA_R) / size); if (i < 0 || j < 0 || i >= g.cells || j >= g.cells) return -1; return j * g.cells + i; }
  function biomeAtGrid(g, x, y) { const c = cellAt(g, x, y); return c < 0 ? M.defaultBiome : IDX[g.data[c]] || M.defaultBiome; }
  /* dominant painted biome per sector (labels, fire spread, water search) */
  function sectorBiomes(g) {
    const out = {}, counts = {};
    for (let k = 1; k <= 12; k++) counts[k] = {};
    const size = 2 * ARENA_R / g.cells;
    for (let j = 0; j < g.cells; j++) for (let i = 0; i < g.cells; i++) {
      const x = -ARENA_R + (i + 0.5) * size, y = -ARENA_R + (j + 0.5) * size, k = Geo.sectorAtRaw(x, y);
      if (k < 1) continue;
      const b = IDX[g.data[j * g.cells + i]]; counts[k][b] = (counts[k][b] || 0) + 1;
    }
    for (let k = 1; k <= 12; k++) { let best = M.defaultBiome, bc = -1; for (const b in counts[k]) if (counts[k][b] > bc) { bc = counts[k][b]; best = b; } out[k] = best; }
    return out;
  }

  /* ---- activation (called when gameState.arena changes) ---- */
  function apply(key) {
    const a = get(key);
    const grid = gridFor(key);
    active = { key, def: a, grid, sectorBiomes: a ? sectorBiomes(grid) : null };
    CORN.x = a && a.corn ? a.corn.x : 0; CORN.y = a && a.corn ? a.corn.y : 0;
    return active;
  }
  function ensure() { if (!active || active.key !== gameState.arena) apply(gameState.arena); return active; }
  function biomeAt(x, y) { const A = ensure(); if (Geo.cornDist(x, y) < CORN_R) return 'cornucopia'; return biomeAtGrid(A.grid, x, y); }
  function sectorBiome(k) { const A = ensure(); return A.sectorBiomes ? A.sectorBiomes[k] : null; }
  /* hazard spawn points of the active custom arena, by type */
  function spawnsFor(type) { const A = ensure(); return A.def && A.def.hazards ? A.def.hazards.filter(h => h.type === type) : []; }
  function hasSpawns() { const A = ensure(); return !!(A.def && A.def.hazards && A.def.hazards.length); }
  function availableTypes() { const A = ensure(); if (!A.def || !A.def.hazards || !A.def.hazards.length) return null; return [...new Set(A.def.hazards.map(h => h.type))]; }

  /* ---- save / export / import ---- */
  function newKey() { return 'custom-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function save(def) {
    const list = saved(), i = list.findIndex(a => a.key === def.key);
    def.v = M.storageVersion; def.rev = (def.rev || 0) + 1;
    if (i >= 0) list[i] = def; else { if (list.length >= M.maxSaved) list.shift(); list.push(def); }
    Cast.data.customArenas = list; Cast.save();
    return def;
  }
  function remove(key) { Cast.data.customArenas = saved().filter(a => a.key !== key); Cast.save(); if (Cast.data.arena === key) Cast.data.arena = CONFIG.DEFAULT_ARENA; }
  function toJSON(def) { return JSON.stringify({ v: M.storageVersion, key: def.key, label: def.label, desc: def.desc || '', cells: def.cells || M.cells, grid: def.grid, corn: def.corn || { x: 0, y: 0 }, hazards: def.hazards || [], ground: def.ground || null }); }
  function fromJSON(text) {
    const o = JSON.parse(text);
    if (!o || typeof o.grid !== 'string' || !o.label) throw new Error('Not an arena file');
    const cells = Number(o.cells) || M.cells; if (cells < 8 || cells > 128) throw new Error('Bad grid size');
    if (o.grid.length !== cells * cells) throw new Error('Grid does not match its size');
    const hazards = (Array.isArray(o.hazards) ? o.hazards : []).filter(h => M.hazardTypes.includes(h.type) && isFinite(h.x) && isFinite(h.y)).slice(0, M.maxHazards).map(h => ({ type: h.type, x: Util.clamp(Number(h.x), -ARENA_R, ARENA_R), y: Util.clamp(Number(h.y), -ARENA_R, ARENA_R) }));
    const corn = o.corn && isFinite(o.corn.x) && isFinite(o.corn.y) ? { x: Util.clamp(Number(o.corn.x), -ARENA_R * 0.7, ARENA_R * 0.7), y: Util.clamp(Number(o.corn.y), -ARENA_R * 0.7, ARENA_R * 0.7) } : { x: 0, y: 0 };
    return { v: M.storageVersion, key: typeof o.key === 'string' && /^custom-[a-z0-9]+$/.test(o.key) ? o.key : newKey(), label: String(o.label).slice(0, 30), desc: String(o.desc || '').slice(0, 80), cells, grid: o.grid.replace(/[^0-7]/g, '0'), corn, hazards, ground: typeof o.ground === 'string' ? o.ground.slice(0, 9) : null };
  }
  /* what the host sends to guests / what a guest keeps */
  function exportFor(key) { const a = get(key); return a ? JSON.parse(toJSON(a)) : null; }
  function receive(def) { try { remote = def ? fromJSON(JSON.stringify(def)) : null; if (remote) remote.rev = (def.rev || 0) + 1; gridCache.clear(); active = null; } catch (e) { remote = null; } }

  return { list, get, isCustom, defFor, gridFor, gridOf, decode, encode, newGrid, cellAt, biomeAtGrid, sectorBiomes, apply, ensure, biomeAt, sectorBiome, spawnsFor, hasSpawns, availableTypes, save, remove, toJSON, fromJSON, exportFor, receive, newKey, toGridBiome };
})();
