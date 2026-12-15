/* ============================================================
   sync.js — host → guest world sync. The host builds a compact
   snapshot once a second (Room relays it); a guest applies it,
   lerps positions and animates particles without simulating.
   ============================================================ */
const Sync = (() => {
  let acc = 0;

  /* ---- host side ---- */
  function tick(real) {
    if (!Room.isHost()) return;
    acc += real;
    if (acc < CONFIG.SNAPSHOT_INTERVAL_S) return;
    acc = 0;
    Room.broadcastSnapshot(snapshot());
  }
  function flush() { if (Room.isHost()) { acc = 0; Room.broadcastSnapshot(snapshot()); } }
  function snapshot() {
    const s = gameState;
    return {
      at: Date.now(), time: s.time, stage: s.stage, elapsed: s.elapsed, cannons: s.cannons, blackout: s.blackout, settings: s.settings, arena: s.arena, modifiers: s.modifiers, viewers: s.viewers, paused: s.paused, speed: s.speed,
      tributes: s.tributes.map(t => ({ id: t.id, name: t.name, district: t.district, gender: t.gender, look: t.look, slotKey: t.slotKey, player: t.player || null, x: Math.round(t.x), y: Math.round(t.y), facing: t.facing, health: Math.round(t.health), hunger: Math.round(t.hunger), thirst: Math.round(t.thirst), energy: Math.round(t.energy), morale: t.morale == null ? 100 : Math.round(t.morale), status: t.status, action: t.action, alliance: t.alliance, inventory: t.inventory, cause: t.cause, eliminatedAt: t.eliminatedAt, stats: t.stats, eliminations: t.eliminations, giftsReceived: t.giftsReceived, record: t.record })),
      alliances: s.alliances.map(a => ({ id: a.id, name: a.name, color: a.color, members: a.members, formedAt: a.formedAt })),
      events: s.events.map(e => ({ id: e.id, type: e.type, sector: e.sector, sectors: e.sectors, duration: e.duration, remaining: e.remaining, elapsed: e.elapsed, data: e.data })),
      scheduled: s.scheduled.map(q => ({ id: q.id, type: q.type, sector: q.sector, startsIn: q.startsIn, source: q.source, special: q.special })),
      scars: s.scars, wall: s.wall, feast: s.feast, countdown: s.countdown,
      skyFaces: s.skyFaces, parachutes: s.parachutes.map(p => ({ id: p.id, tributeId: p.tributeId, gift: p.gift, progress: p.progress, tx: p.tx, ty: p.ty, sway: p.sway, source: p.source })),
      traps: s.traps.map(t => ({ id: t.id, state: t.state, timer: t.timer })),
      feed: s.feed.slice(0, 25).map(c => ({ id: c.id, kind: c.kind, text: c.text, lines: c.lines, day: c.day, minute: c.minute, actors: c.actors, x: c.x, y: c.y, bg: c.bg, prop: c.prop, apart: c.apart })),
      victory: s.victory,
    };
  }

  /* ---- guest side ---- */
  function receive(snap) {
    if (!snap || !snap.tributes) return;
    const s = gameState;
    s.time = snap.time; s.stage = snap.stage; s.elapsed = snap.elapsed; s.cannons = snap.cannons; s.blackout = snap.blackout; s.settings = snap.settings; s.paused = !!snap.paused; s.speed = snap.speed || 1;
    if (snap.arena && snap.arena !== s.arena) { s.arena = snap.arena; MapTexture.build(); }
    s.modifiers = snap.modifiers || s.modifiers; s.viewers = snap.viewers || s.viewers;
    const sameCast = s.tributes.length === snap.tributes.length && s.tributes.every((t, i) => t.id === snap.tributes[i].id);
    if (!sameCast) s.tributes = snap.tributes.map(st => ({ ...st, tx: st.x, ty: st.y, dx: st.x, dy: st.y, lastHit: 0, bob: Math.random() * TAU, hurtT: 0, celebrateT: 0, facing: st.facing || 1, record: st.record || [] }));
    else snap.tributes.forEach((st, i) => {
      const t = s.tributes[i];
      if (t.status === 'alive' && st.status !== 'alive') { Effects.poof(st.x, st.y, NPC.colorOf(st.district)); s.cannonFlash = 1; Sound.cannon(); t.x = st.x; t.y = st.y; }
      if ((st.giftsReceived || 0) > (t.giftsReceived || 0)) { Effects.sparkle(st.x, st.y, '#ffd36b'); t.celebrateT = 1.4; }
      Object.assign(t, st, { x: t.x, y: t.y, tx: st.x, ty: st.y, dx: t.dx, dy: t.dy, lastWeapon: t.lastWeapon });
    });
    s.alliances = snap.alliances;
    const old = new Map(s.events.map(e => [e.id, e]));
    s.events = snap.events.map(se => Object.assign(old.get(se.id) || { particles: [] }, se));
    s.scheduled = snap.scheduled || [];
    s.scars = snap.scars; s.wall = snap.wall; s.feast = snap.feast; s.countdown = snap.countdown;
    if (snap.skyFaces && !s.skyFaces) Sound.anthem();
    s.skyFaces = snap.skyFaces ? { ...snap.skyFaces } : null;
    s.parachutes = snap.parachutes;
    snap.traps.forEach(st => { const t = s.traps.find(x => x.id === st.id); if (t) { t.state = st.state; t.timer = st.timer; } });
    Feed.ingest(snap.feed);
    s.victory = snap.victory;
    if (snap.stage === 'victory' && !s.recapShown) { s.recapShown = true; Recap.show(tributeById(snap.victory.winnerId)); }
    if (snap.stage !== 'victory' && s.recapShown) { s.recapShown = false; Recap.hide(); }
    UI.markDirty('phase'); UI.markDirty('tributes');
  }
  function guestStep(real) {
    for (const t of gameState.tributes) { if (t.tx == null) continue; const k = Math.min(1, real * 5); t.x += (t.tx - t.x) * k; t.y += (t.ty - t.y) * k; if (t.dx == null) { t.dx = t.x; t.dy = t.y; } }
    Events.animate(real);
    if (gameState.skyFaces) gameState.skyFaces.t += real;
    if (gameState.countdown) gameState.countdown.t -= real;
    for (const p of gameState.parachutes) { p.progress = Math.min(1, p.progress + real / CONFIG.PARACHUTE_FALL_S); }
    Recap.updateConfetti(real);
  }

  return { tick, flush, snapshot, receive, guestStep };
})();
