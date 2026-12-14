/* ============================================================
   share.js — the "shared room": the main screen publishes a
   snapshot once a second over BroadcastChannel + localStorage;
   a tab opened with ?spectator=1 renders it read-only.
   No backend: this works for tabs/windows of the same browser
   (second monitor, projector). A phone on the wifi gets the
   page but no data — documented in the room dialog.
   ============================================================ */
const Share = (() => {
  let channel = null, acc = 0, spectator = false, lastAt = 0;

  function init() {
    spectator = new URLSearchParams(location.search).has('spectator');
    try { channel = new BroadcastChannel('gamemaker-room'); } catch (e) { channel = null; }
    if (!spectator) return;
    document.body.classList.add('spectator');
    if (channel) channel.onmessage = e => receive(e.data);
    setInterval(() => { try { const s = JSON.parse(localStorage.getItem(CONFIG.SNAPSHOT_KEY)); if (s && s.at !== lastAt) receive(s); } catch (e) { /* ignore */ } }, 1000);
  }
  function isSpectator() { return spectator; }
  function roomUrl() { const u = new URL(location.href); u.search = '?spectator=1'; u.hash = ''; return u.toString(); }

  /* ---- publisher side ---- */
  function tick(real) {
    if (spectator) return;
    acc += real;
    if (acc < CONFIG.SNAPSHOT_INTERVAL_S) return;
    acc = 0;
    const snap = snapshot();
    if (channel) { try { channel.postMessage(snap); } catch (e) { /* ignore */ } }
    Room.broadcastSnapshot(snap);
    try { localStorage.setItem(CONFIG.SNAPSHOT_KEY, JSON.stringify(snap)); } catch (e) { /* storage full */ }
  }
  function snapshot() {
    const s = gameState;
    return {
      at: Date.now(), time: s.time, stage: s.stage, elapsed: s.elapsed, cannons: s.cannons, blackout: s.blackout, settings: s.settings, arena: s.arena, modifiers: s.modifiers, followed: s.followed, wallet: s.wallet, viewers: s.viewers,
      tributes: s.tributes.map(t => ({ id: t.id, name: t.name, district: t.district, gender: t.gender, look: t.look, slotKey: t.slotKey, x: Math.round(t.x), y: Math.round(t.y), facing: t.facing, health: Math.round(t.health), hunger: Math.round(t.hunger), thirst: Math.round(t.thirst), energy: Math.round(t.energy), status: t.status, action: t.action, alliance: t.alliance, inventory: t.inventory, cause: t.cause, eliminatedAt: t.eliminatedAt, stats: t.stats, eliminations: t.eliminations, giftsReceived: t.giftsReceived })),
      alliances: s.alliances.map(a => ({ id: a.id, name: a.name, color: a.color, members: a.members, formedAt: a.formedAt })),
      events: s.events.map(e => ({ id: e.id, type: e.type, sector: e.sector, sectors: e.sectors, duration: e.duration, remaining: e.remaining, elapsed: e.elapsed, data: e.data })),
      scars: s.scars, wall: s.wall, feast: s.feast, countdown: s.countdown,
      skyFaces: s.skyFaces, parachutes: s.parachutes.map(p => ({ id: p.id, tributeId: p.tributeId, gift: p.gift, progress: p.progress, tx: p.tx, ty: p.ty, sway: p.sway })),
      traps: s.traps.map(t => ({ id: t.id, state: t.state, timer: t.timer })),
      feed: s.feed.slice(0, 25).map(c => ({ id: c.id, kind: c.kind, text: c.text, day: c.day, minute: c.minute, actors: c.actors, x: c.x, y: c.y, bg: c.bg, prop: c.prop, apart: c.apart })),
      victory: s.victory, selectedTributeId: s.selectedTributeId, playerName: s.playerName,
    };
  }

  /* ---- spectator side ---- */
  function receive(snap) {
    if (!snap || !snap.tributes) return;
    lastAt = snap.at;
    const badge = document.getElementById('spectator-badge');
    if (badge) badge.textContent = '👁 SPECTATOR VIEW · LIVE' + (Date.now() - snap.at > 5000 ? ' (signal paused)' : '');
    const s = gameState;
    s.time = snap.time; s.stage = snap.stage; s.elapsed = snap.elapsed; s.cannons = snap.cannons; s.blackout = snap.blackout; s.settings = snap.settings;
    if (snap.arena && snap.arena !== s.arena) { s.arena = snap.arena; MapTexture.build(); }
    s.modifiers = snap.modifiers || s.modifiers; s.viewers = snap.viewers || s.viewers;
    if (!Room.isGuest()) { s.followed = snap.followed || []; s.wallet = snap.wallet; }
    // tributes: rebuild when the cast changed, otherwise set lerp targets
    const sameCast = s.tributes.length === snap.tributes.length && s.tributes.every((t, i) => t.id === snap.tributes[i].id);
    if (!sameCast) s.tributes = snap.tributes.map(st => ({ ...st, tx: st.x, ty: st.y, dx: st.x, dy: st.y, lastHit: 0, bob: 0, hurtT: 0, celebrateT: 0, facing: st.facing || 1, record: [] }));
    else snap.tributes.forEach((st, i) => {
      const t = s.tributes[i];
      if (t.status === 'alive' && st.status !== 'alive') { Effects.poof(st.x, st.y, NPC.colorOf(st.district)); s.cannonFlash = 1; Sound.cannon(); t.x = st.x; t.y = st.y; }
      Object.assign(t, st, { x: t.x, y: t.y, tx: st.x, ty: st.y, dx: t.dx, dy: t.dy, lastWeapon: t.lastWeapon });
    });
    s.alliances = snap.alliances;
    // events: keep particle lists of events we already know
    const old = new Map(s.events.map(e => [e.id, e]));
    s.events = snap.events.map(se => Object.assign(old.get(se.id) || { particles: [] }, se));
    s.scars = snap.scars; s.wall = snap.wall; s.feast = snap.feast; s.countdown = snap.countdown;
    if (snap.skyFaces && !s.skyFaces) Sound.anthem();
    s.skyFaces = snap.skyFaces ? { ...snap.skyFaces } : null;
    s.parachutes = snap.parachutes;
    snap.traps.forEach(st => { const t = s.traps.find(x => x.id === st.id); if (t) { t.state = st.state; t.timer = st.timer; } });
    Feed.ingest(snap.feed);
    s.victory = snap.victory;
    if (snap.stage === 'victory' && !s.recapShown) { s.recapShown = true; Recap.show(tributeById(snap.victory.winnerId)); }
    if (snap.stage !== 'victory' && snap.stage !== 'setup' && s.stage === 'victory') { /* host restarted */ }
    if (snap.stage !== 'victory' && s.recapShown) { s.recapShown = false; Recap.hide(); }
    UI.markDirty('phase'); UI.markDirty('tributes');
  }
  function spectatorStep(real) {
    if (Room.isGuest()) { for (const f of gameState.fights) { /* keep */ } }
    for (const t of gameState.tributes) { if (t.tx == null) continue; const k = Math.min(1, real * 5); t.x += (t.tx - t.x) * k; t.y += (t.ty - t.y) * k; if (t.dx == null) { t.dx = t.x; t.dy = t.y; } }
    Events.animate(real);
    if (gameState.skyFaces) gameState.skyFaces.t += real;
    if (gameState.countdown) gameState.countdown.t -= real;
    Recap.updateConfetti(real);
  }

  return { init, isSpectator, roomUrl, tick, snapshot, receive, spectatorStep };
})();
