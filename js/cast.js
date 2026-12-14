/* ============================================================
   cast.js — cartoon avatar generator and the cast data: 24
   slots (name, look, stats) plus arena, modifiers, followed
   tributes and the viewer's name, all saved in localStorage.
   The setup screen itself lives in setup.js.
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
    if (t.look) { for (const k of ['skin', 'hair', 'hairStyle', 'face']) if (t.look[k] != null) f[k] = t.look[k]; }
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
    if (!d || !Array.isArray(d.slots) || d.slots.length !== 24) d = { slots: Cast.randomSlots() };
    d.settings = { ...CONFIG.DEFAULT_SETTINGS, cartoon: true };
    d.arena = CONFIG.ARENAS[d.arena] ? d.arena : CONFIG.DEFAULT_ARENA;
    const mods = {}; for (const k in CONFIG.MODIFIERS) mods[k] = d.modifiers && k in d.modifiers ? !!d.modifiers[k] : CONFIG.MODIFIERS[k].default;
    d.modifiers = mods;
    d.followed = Array.isArray(d.followed) ? d.followed.slice(0, CONFIG.MAX_FOLLOW) : [];
    d.playerName = String(d.playerName || '').slice(0, 20);
    for (const s of d.slots) { s.stats = s.stats || Cast.randomStats(); s.name = String(s.name || '').slice(0, 24) || NPC.randomName(s.gender, new Set()); s.look = s.look || null; }
    if (!d.followed.length) d.followed = d.slots.slice(0, CONFIG.FOLLOW_SLOTS).map(Cast.slotKey);
    Cast.data = d;
    return d;
  },
  save() { try { localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(Cast.data)); } catch (e) { /* storage full or disabled */ } },
  randomStats() { const o = {}; for (const k of CONFIG.STATS) o[k] = Util.randInt(CONFIG.STAT_RANGE[0], CONFIG.STAT_RANGE[1]); return o; },
  randomSlots() {
    const used = new Set(), slots = [];
    for (let d = 1; d <= 12; d++) for (const g of ['F', 'M']) slots.push({ district: d, gender: g, name: NPC.randomName(g, used), stats: Cast.randomStats(), look: null });
    return slots;
  },
  randomizeAll() { const used = new Set(); for (const s of Cast.data.slots) { s.name = NPC.randomName(s.gender, used); s.stats = Cast.randomStats(); s.look = null; } Cast.save(); Cast.renderGrid(); },
  assignClass(text) {
    const names = text.split(/\r?\n|,|;/).map(n => n.trim()).filter(Boolean).slice(0, 24);
    names.forEach((n, i) => { Cast.data.slots[i].name = n.slice(0, 24); });
    Cast.save(); Cast.renderGrid();
    UI.toast(names.length ? `${names.length} name${names.length > 1 ? 's' : ''} assigned` : 'No names found', names.length ? 'good' : 'bad');
  },
  slotKey(s) { return 'D' + s.district + s.gender; },
  slotByKey(key) { return Cast.data.slots.find(s => Cast.slotKey(s) === key) || null; },
  applySettings() {
    const s = Cast.data.settings, O = CONFIG.SETTING_OPTIONS;
    gameState.settings = { ...s, m: { speed: O.arenaSize[s.arenaSize] || 1, minutes: O.dayLength[s.dayLength] || 1, events: O.eventFrequency[s.eventFrequency] || 1, damage: O.hazardDamage[s.hazardDamage] || 1 } };
  },

  /* ---- cast grid on the setup screen ---- */
  init() {
    const $ = id => document.getElementById(id);
    $('cast-random').addEventListener('click', () => { Cast.randomizeAll(); Sound.click(); });
    $('cast-class-toggle').addEventListener('click', () => { $('cast-class').classList.toggle('hidden'); Sound.click(); });
    $('cast-class-apply').addEventListener('click', () => { Cast.assignClass($('cast-class-text').value); $('cast-class').classList.add('hidden'); Sound.click(); });
    const grid = $('cast-grid');
    grid.addEventListener('input', e => {
      const slot = e.target.closest('.slot'); if (!slot) return;
      const s = Cast.data.slots[Number(slot.dataset.i)];
      if (e.target.classList.contains('slot-name')) { s.name = e.target.value.slice(0, 24); Cast.drawSlot(slot, s); Setup.onCastChanged(); }
      else if (e.target.dataset.stat) { s.stats[e.target.dataset.stat] = Number(e.target.value); Setup.onCastChanged(); }
      Cast.saveSoon();
    });
    grid.addEventListener('click', e => {
      const look = e.target.closest('[data-look]');
      const slotEl = e.target.closest('.slot'); if (!slotEl) return;
      const s = Cast.data.slots[Number(slotEl.dataset.i)];
      if (look) {
        s.look = s.look || {};
        const base = Avatar.features({ name: s.name, district: s.district, gender: s.gender, look: s.look });
        const k = look.dataset.look, dir = Number(look.dataset.dir);
        const max = k === 'hairStyle' ? Avatar.STYLES : k === 'face' ? Avatar.FACES : k === 'skin' ? Avatar.SKIN.length : Avatar.HAIR.length;
        s.look[k] = ((base[k] + dir) % max + max) % max;
        Cast.drawSlot(slotEl, s); Cast.saveSoon(); Sound.click();
        return;
      }
      if (e.target.closest('.slot-dice')) {
        const used = new Set(Cast.data.slots.map(x => x.name));
        s.name = NPC.randomName(s.gender, used); s.stats = Cast.randomStats(); s.look = null;
        Cast.fillSlot(slotEl, s); Cast.save(); Setup.onCastChanged(); Sound.click();
      }
    });
  },
  saveSoon() { clearTimeout(Cast._saveT); Cast._saveT = setTimeout(() => Cast.save(), 400); },
  renderGrid() {
    const grid = document.getElementById('cast-grid');
    grid.innerHTML = Cast.data.slots.map((s, i) => `
      <div class="slot" data-i="${i}">
        <div class="slot-left">
          <canvas class="slot-avatar" width="80" height="80"></canvas>
          <div class="look"><button data-look="hairStyle" data-dir="-1" title="Hair">◀</button><span>HAIR</span><button data-look="hairStyle" data-dir="1" title="Hair">▶</button></div>
          <div class="look"><button data-look="face" data-dir="-1" title="Face">◀</button><span>FACE</span><button data-look="face" data-dir="1" title="Face">▶</button></div>
          <div class="look"><button data-look="skin" data-dir="-1" title="Colour">◀</button><span>TONE</span><button data-look="skin" data-dir="1" title="Colour">▶</button></div>
          <div class="look"><button data-look="hair" data-dir="-1" title="Hair colour">◀</button><span>DYE</span><button data-look="hair" data-dir="1" title="Hair colour">▶</button></div>
        </div>
        <div class="slot-main">
          <div class="slot-head"><span class="sq small">${s.district}</span><span class="eyebrow">${s.gender === 'F' ? 'F' : 'M'}</span>
            <input class="slot-name" maxlength="24" value="${Util.escapeHtml(s.name)}" aria-label="Tribute name">
            <button class="slot-dice" title="Random name, stats and look">🎲</button></div>
          <div class="slot-stats">${CONFIG.STATS.map(k => `<label title="${k}"><span>${CONFIG.STAT_LABELS[k]}</span><input type="range" min="1" max="10" data-stat="${k}" value="${s.stats[k]}"></label>`).join('')}</div>
        </div>
      </div>`).join('');
    grid.querySelectorAll('.slot').forEach(el => Cast.drawSlot(el, Cast.data.slots[Number(el.dataset.i)]));
  },
  fillSlot(el, s) {
    el.querySelector('.slot-name').value = s.name;
    el.querySelectorAll('input[data-stat]').forEach(inp => { inp.value = s.stats[inp.dataset.stat]; });
    Cast.drawSlot(el, s);
  },
  drawSlot(el, s) {
    const c = el.querySelector('.slot-avatar'), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    Avatar.draw(ctx, 40, 40, 28, { name: s.name, district: s.district, gender: s.gender, look: s.look }, '#3b6ea5');
  },
};
