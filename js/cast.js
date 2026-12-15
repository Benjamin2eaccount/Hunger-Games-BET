/* ============================================================
   cast.js — cartoon avatar generator + the cast data. The
   saved profile (name, sound, font size, last favourite
   customisation, lobby settings) lives in localStorage; the 24
   slots of the current Games are built by the host from the
   lobby picks (custom favourites + random rest, fair stat
   budget) and sent to every guest.
   ============================================================ */

/* ---------- avatars: drawn from a hash of the name, with optional look overrides ---------- */
const Avatar = {
  SKIN: ['#f6d1b0', '#e8b088', '#c98d62', '#9c6a44', '#6e4a2f', '#f0c9a0', '#d9a07a'],
  HAIR: ['#2b1d14', '#5a3b1e', '#a66a2c', '#e0b84a', '#c7452c', '#1b1b1b', '#8a8a8a', '#6f3fa0', '#2c6fb0'],
  STYLES: 6, FACES: 16,
  hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; },
  features(t) {
    const rnd = Util.seeded(Avatar.hash(t.name + '|' + t.district + t.gender));
    const pick = n => Math.floor(rnd() * n);
    const f = { skin: pick(Avatar.SKIN.length), hair: pick(Avatar.HAIR.length), hairStyle: pick(Avatar.STYLES), face: pick(Avatar.FACES), freckles: rnd() < 0.3, blush: rnd() < 0.4, brows: rnd() < 0.5 };
    f.outfit = 0;
    if (t.look) { for (const k of ['skin', 'hair', 'hairStyle', 'face', 'outfit']) if (t.look[k] != null) f[k] = t.look[k]; }
    f.eyes = f.face % 4; f.mouth = Math.floor(f.face / 4) % 4;
    return f;
  },
  /* draw a face of radius r at (x, y); ring = coloured square behind it (optional) */
  draw(ctx, x, y, r, t, ring) {
    if (!(r > 0.5)) return;
    const f = Avatar.features(t);
    const skin = Avatar.SKIN[f.skin % Avatar.SKIN.length], hair = Avatar.HAIR[f.hair % Avatar.HAIR.length];
    ctx.save(); ctx.translate(x, y);
    if (ring) { ctx.fillStyle = '#1d2330'; ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6); ctx.fillStyle = ring; ctx.fillRect(-r * 1.18, -r * 1.18, r * 2.36, r * 2.36); }
    ctx.fillStyle = skin; ctx.strokeStyle = '#1d2330'; ctx.lineWidth = Math.max(1.5, r * 0.1);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = hair;
    const cap = (a0, a1) => { ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.98, a0, a1); ctx.closePath(); ctx.fill(); };
    if (f.hairStyle === 0) cap(Math.PI, 0);
    else if (f.hairStyle === 1) { for (let i = 0; i < 5; i++) { const a = Math.PI + (i + 0.5) / 5 * Math.PI; ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.25) * r * 0.9, Math.sin(a - 0.25) * r * 0.9 - r * 0.1); ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35 - r * 0.1); ctx.lineTo(Math.cos(a + 0.25) * r * 0.9, Math.sin(a + 0.25) * r * 0.9 - r * 0.1); ctx.closePath(); ctx.fill(); } cap(Math.PI, 0); }
    else if (f.hairStyle === 2) { cap(Math.PI, 0); ctx.fillRect(-r * 0.98, -r * 0.2, r * 0.3, r * 0.9); ctx.fillRect(r * 0.68, -r * 0.2, r * 0.3, r * 0.9); }
    else if (f.hairStyle === 3) { cap(Math.PI, 0); ctx.beginPath(); ctx.arc(0, -r * 1.1, r * 0.32, 0, TAU); ctx.fill(); }
    else if (f.hairStyle === 4) cap(Math.PI * 1.0, Math.PI * 1.7);
    else { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.5, r * 0.18, 0, TAU); ctx.fill(); }
    const ex = r * 0.34, ey = -r * 0.08;
    ctx.fillStyle = '#1a1a1a'; ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = Math.max(1, r * 0.09); ctx.lineCap = 'round';
    if (f.eyes === 0) { ctx.beginPath(); ctx.arc(-ex, ey, r * 0.1, 0, TAU); ctx.arc(ex, ey, r * 0.1, 0, TAU); ctx.fill(); }
    else if (f.eyes === 1) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-ex, ey, r * 0.18, 0, TAU); ctx.arc(ex, ey, r * 0.18, 0, TAU); ctx.fill(); ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(-ex + r * 0.05, ey, r * 0.09, 0, TAU); ctx.arc(ex + r * 0.05, ey, r * 0.09, 0, TAU); ctx.fill(); }
    else if (f.eyes === 2) { ctx.beginPath(); ctx.arc(-ex, ey + r * 0.05, r * 0.14, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); ctx.beginPath(); ctx.arc(ex, ey + r * 0.05, r * 0.14, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(-ex, ey, r * 0.1, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(ex - r * 0.14, ey); ctx.lineTo(ex + r * 0.14, ey); ctx.stroke(); }
    if (f.brows) { ctx.beginPath(); ctx.moveTo(-ex - r * 0.15, ey - r * 0.28); ctx.lineTo(-ex + r * 0.12, ey - r * 0.32); ctx.moveTo(ex - r * 0.12, ey - r * 0.32); ctx.lineTo(ex + r * 0.15, ey - r * 0.28); ctx.stroke(); }
    const my = r * 0.38;
    if (f.mouth === 0) { ctx.beginPath(); ctx.arc(0, my - r * 0.1, r * 0.3, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    else if (f.mouth === 1) { ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(0, my - r * 0.05, r * 0.3, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-r * 0.22, my - r * 0.05, r * 0.44, r * 0.1); }
    else if (f.mouth === 2) { ctx.beginPath(); ctx.moveTo(-r * 0.22, my); ctx.lineTo(r * 0.22, my); ctx.stroke(); }
    else { ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(0, my, r * 0.13, 0, TAU); ctx.fill(); }
    if (f.blush) { ctx.fillStyle = 'rgba(255,110,120,0.35)'; ctx.beginPath(); ctx.arc(-r * 0.55, r * 0.15, r * 0.14, 0, TAU); ctx.arc(r * 0.55, r * 0.15, r * 0.14, 0, TAU); ctx.fill(); }
    if (f.freckles) { ctx.fillStyle = 'rgba(90,50,20,0.5)'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc((i % 3 - 1) * r * 0.16 + (i < 3 ? -r * 0.42 : r * 0.42), r * 0.1 + (i % 2) * r * 0.08, r * 0.035, 0, TAU); ctx.fill(); } }
    ctx.restore();
  },
};

/* ---------- the cast data ---------- */
const Cast = {
  data: null,
  idleTimer: 0,
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY)); } catch (e) { d = null; }
    d = d && typeof d === 'object' ? d : {};
    d.playerName = String(d.playerName || '').slice(0, CONFIG.LOBBY.nameMax);
    d.sound = d.sound !== false;
    d.fontSize = CONFIG.FONT_SIZES[d.fontSize] ? d.fontSize : 'normal';
    d.settings = { ...CONFIG.DEFAULT_SETTINGS, cartoon: true };
    d.arena = Cast.arenaExists(d.arena) ? d.arena : CONFIG.DEFAULT_ARENA;
    const mods = {}; for (const k in CONFIG.MODIFIERS) mods[k] = d.modifiers && k in d.modifiers ? !!d.modifiers[k] : CONFIG.MODIFIERS[k].default;
    d.modifiers = mods;
    d.custom = d.custom && typeof d.custom === 'object' ? { name: String(d.custom.name || '').slice(0, CONFIG.LOBBY.tributeNameMax), look: d.custom.look || null, stats: Cast.normalizeStats(d.custom.stats) } : null;
    d.favourite = typeof d.favourite === 'string' ? d.favourite : null;
    d.customArenas = Array.isArray(d.customArenas) ? d.customArenas : [];
    d.notify = d.notify && typeof d.notify === 'object' ? d.notify : null;
    d.slots = Cast.randomSlots();            // placeholder cast until the lobby builds the real one
    d.followed = [];
    Cast.data = d;
    return d;
  },
  save() { try { const { slots, followed, ...rest } = Cast.data; localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(rest)); } catch (e) { /* storage full or disabled */ } },
  saveSoon() { clearTimeout(Cast._saveT); Cast._saveT = setTimeout(() => Cast.save(), 400); },
  arenaExists(key) { return !!(CONFIG.ARENAS[key] || (typeof Arenas !== 'undefined' && Arenas.get && Arenas.get(key))); },

  /* ---- fair stats: every tribute's stats add up to the same budget ---- */
  budget() { return CONFIG.STATS.length * CONFIG.STAT_BUDGET_PER_STAT; },
  randomStats() {
    const keys = CONFIG.STATS, o = {}, lo = CONFIG.STAT_MIN, hi = CONFIG.STAT_MAX;
    for (const k of keys) o[k] = Util.randInt(CONFIG.STAT_RANGE[0], CONFIG.STAT_RANGE[1]);
    return Cast.normalizeStats(o, lo, hi);
  },
  /* clamp every stat to 1–10 and nudge values until the sum hits the budget */
  normalizeStats(stats) {
    const keys = CONFIG.STATS, lo = CONFIG.STAT_MIN, hi = CONFIG.STAT_MAX, B = Cast.budget(), o = {};
    for (const k of keys) o[k] = Util.clamp(Math.round(Number(stats && stats[k]) || CONFIG.STAT_BUDGET_PER_STAT), lo, hi);
    let sum = keys.reduce((s, k) => s + o[k], 0), guard = 0;
    while (sum !== B && guard++ < 200) {
      const k = Util.pick(keys);
      if (sum > B && o[k] > lo) { o[k]--; sum--; } else if (sum < B && o[k] < hi) { o[k]++; sum++; }
    }
    return o;
  },
  statsSum(stats) { return CONFIG.STATS.reduce((s, k) => s + (Number(stats && stats[k]) || 0), 0); },

  /* ---- slots ---- */
  slotKey(s) { return 'D' + s.district + s.gender; },
  slotByKey(key) { return Cast.data.slots.find(s => Cast.slotKey(s) === key) || null; },
  allSlotKeys() { const out = []; for (let d = 1; d <= 12; d++) for (const g of ['F', 'M']) out.push('D' + d + g); return out; },
  parseKey(key) { const m = /^D(\d{1,2})([FM])$/.exec(key || ''); return m ? { district: Number(m[1]), gender: m[2] } : null; },
  randomSlots() {
    const used = new Set(), slots = [];
    for (let d = 1; d <= 12; d++) for (const g of ['F', 'M']) slots.push({ district: d, gender: g, name: NPC.randomName(g, used), stats: Cast.randomStats(), look: null, player: null });
    return slots;
  },
  /* picks: [{ slotKey, custom: { name, look, stats }, player }] → the 24 slots of these Games */
  buildSlots(picks) {
    const used = new Set(); for (const p of picks || []) if (p.custom && p.custom.name) used.add(p.custom.name);
    const slots = Cast.randomSlots();
    for (const s of slots) used.add(s.name);
    for (const p of picks || []) {
      const s = Cast.slotByKeyIn(slots, p.slotKey); if (!s) continue;
      const c = p.custom || {};
      s.name = String(c.name || '').trim().slice(0, CONFIG.LOBBY.tributeNameMax) || s.name;
      s.look = c.look && typeof c.look === 'object' ? { ...c.look } : null;
      s.stats = Cast.normalizeStats(c.stats || s.stats);
      s.player = p.player || null;
    }
    return slots;
  },
  slotByKeyIn(slots, key) { return slots.find(s => Cast.slotKey(s) === key) || null; },
  applySettings() {
    const s = Cast.data.settings, O = CONFIG.SETTING_OPTIONS;
    gameState.settings = { ...s, m: { speed: O.arenaSize[s.arenaSize] || 1, minutes: O.dayLength[s.dayLength] || 1, events: O.eventFrequency[s.eventFrequency] || 1, damage: O.hazardDamage[s.hazardDamage] || 1 } };
  },

  /* ---- the favourite's customisation (shared with the lobby) ---- */
  defaultCustom(slotKey) {
    const p = Cast.parseKey(slotKey) || { district: 1, gender: 'F' };
    return { name: NPC.randomName(p.gender, new Set()), look: null, stats: Cast.randomStats() };
  },
  cycleLook(custom, slotKey, k, dir) {
    const p = Cast.parseKey(slotKey) || { district: 1, gender: 'F' };
    custom.look = custom.look || {};
    const base = Avatar.features({ name: custom.name, district: p.district, gender: p.gender, look: custom.look });
    const max = k === 'hairStyle' ? Avatar.STYLES : k === 'face' ? Avatar.FACES : k === 'skin' ? Avatar.SKIN.length : k === 'outfit' ? CONFIG.OUTFIT_VARIANTS : Avatar.HAIR.length;
    custom.look[k] = (((base[k] || 0) + dir) % max + max) % max;
    return custom;
  },
};
