/* ============================================================
   phases.js — Countdown, Bloodbath, Day, Night, Feast, Finale,
   Victory: stage transitions, banners, the feast table, the
   closing wall of fire, the countdown and the faces in the sky.
   ============================================================ */
const Phases = (() => {
  const LABELS = { setup: 'Reaping', countdown: 'Countdown', bloodbath: 'Bloodbath', day: 'Day', night: 'Night', feast: 'Feast', finale: 'Finale', victory: 'Victory' };
  const STRIP = ['setup', 'bloodbath', 'day', 'night', 'feast', 'finale', 'victory'];

  function label(stage) { return LABELS[stage] || stage; }

  function set(stage, title, sub) {
    if (gameState.stage === stage) return;
    gameState.stage = stage;
    if (title) UI.showBanner(title, sub);
    logEvent(`Phase: ${label(stage)}${sub ? ' — ' + sub : ''}`, 'system');
    UI.markDirty('phase');
  }

  function startCountdown() {
    gameState.stage = 'countdown';
    gameState.countdown = { t: CONFIG.COUNTDOWN_S, last: -1 };
    Camera.reset();
    UI.markDirty('phase');
  }

  /* called every frame; dt = in-game minutes (0 while not simulating), real = seconds */
  function update(dt, real) {
    const s = gameState;
    if (s.stage === 'countdown') return tickCountdown(real);
    if (s.skyFaces) { s.skyFaces.t += real; if (s.skyFaces.t >= s.skyFaces.dur) s.skyFaces = null; }
    if (dt <= 0) return;
    s.elapsed += dt;
    if (s.feastCooldown > 0) s.feastCooldown -= dt;
    if (s.stage === 'bloodbath' && s.elapsed >= CONFIG.BLOODBATH_MINUTES) set(isNight() ? 'night' : 'day', 'THE BLOODBATH IS OVER', 'The tributes scatter into the arena');
    if (s.feast) {
      s.feast.remaining -= dt;
      if (s.feast.remaining <= 0) { s.feast = null; s.feastCooldown = CONFIG.FEAST_COOLDOWN_MIN; logEvent('The feast is over — the table sinks back into the ground', 'system'); if (s.stage === 'feast') set(isNight() ? 'night' : 'day', null); }
    }
    if (s.stage === 'day' && isNight()) { set('night', 'NIGHT FALLS', 'Day ' + s.time.day); Feed.push('night', {}); Betting.onNightfall(); }
    if (s.stage === 'night' && !isNight()) { set('day', 'DAY ' + s.time.day, 'The sun rises over the arena'); Feed.push('day', { day: s.time.day }); }
    if (s.wall) s.wall.radius = Math.max(CONFIG.WALL_MIN_RADIUS, s.wall.radius - CONFIG.WALL_SHRINK_PER_MIN * Director.wallSpeedMult() * dt);
  }

  function tickCountdown(real) {
    const c = gameState.countdown;
    c.t -= real;
    const n = Math.ceil(c.t);
    if (n !== c.last) { c.last = n; if (n > 0) Sound.beep(); }
    if (c.t <= 0) {
      gameState.countdown = null;
      Sound.gong();
      set('bloodbath', 'THE BLOODBATH', 'Grab what you can at the Cornucopia');
      Feed.push('bloodbath', { x: 0, y: 0 });
      Sync.flush();
    }
  }

  /* ---- Gamemaker actions ---- */
  function running() { return !['setup', 'countdown', 'victory'].includes(gameState.stage); }
  function canCallFeast() { return running() && !gameState.feast && gameState.stage !== 'bloodbath' && gameState.feastCooldown <= 0; }
  function callFeast(force) {
    if (!canCallFeast() && !(force && running() && !gameState.feast)) return false;
    gameState.feast = { remaining: CONFIG.FEAST_DURATION_MIN, items: Array.from({ length: 6 }, () => Util.pick(CONFIG.BLOODBATH_ITEMS)) };
    gameState.stats.feasts++;
    set('feast', 'A FEAST IS CALLED', 'Supplies appear at the Cornucopia');
    Feed.push('feast', { x: CORN.x, y: CORN.y });
    Betting.onFeastStart();
    Replay.mark('A feast is called at the Cornucopia', CORN.x, CORN.y, 'feast');
    Sound.chime(); Sound.gong();
    return true;
  }
  function canCloseArena() { return running() && !gameState.wall && aliveTributes().length <= Director.finaleThreshold(); }
  function closeArena(force) {
    if (!canCloseArena()) return false;
    gameState.wall = { radius: ARENA_R };
    set('finale', 'THE ARENA IS CLOSING', 'A wall of fire pushes the last tributes together');
    Feed.push('finale', { x: 0, y: 0 });
    Sound.rumble(); Sound.eventStart('fire');
    return true;
  }
  function finaleUnlocked() { return aliveTributes().length <= Director.finaleThreshold() && running(); }

  /* ---- hazards for npc.js: everything outside the wall burns ---- */
  function getHazards() {
    if (!gameState.wall || gameState.wall.radius >= ARENA_R) return [];
    return [{ kind: 'outside', x: 0, y: 0, r: gameState.wall.radius, dmg: CONFIG.WALL_DAMAGE * settingMult('damage'), cause: 'caught by the closing wall of fire' }];
  }

  /* ---- faces in the sky (21:00) ---- */
  function showSky(fallen) {
    gameState.skyFaces = { t: 0, dur: CONFIG.SKY_FACES_S, ids: fallen.map(t => t.id) };
    Sound.anthem();
  }

  /* ---- drawing ---- */
  function drawGround(ctx, nowS) {
    const f = gameState.feast;
    if (!f) return;
    const [sx, sy] = Camera.toScreen(CORN.x, CORN.y), s = Camera.s(1);
    ctx.save(); ctx.translate(sx, sy);
    ctx.fillStyle = '#8a5a0e'; ctx.strokeStyle = '#4f3306'; ctx.lineWidth = 3;
    ctx.fillRect(-90 * s, -28 * s, 180 * s, 56 * s); ctx.strokeRect(-90 * s, -28 * s, 180 * s, 56 * s);
    ctx.fillStyle = '#f2b134'; ctx.fillRect(-90 * s, -28 * s, 180 * s, 8 * s);
    f.items.forEach((it, i) => {
      const x = (-70 + i * 28) * s, y = 2 * s;
      ctx.fillStyle = ['#c0392b', '#4fa3e3', '#5ad17a', '#ffd93d', '#c56cf0', '#e8e6df'][i % 6];
      ctx.beginPath(); ctx.arc(x, y, 9 * s, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2b1a0c'; ctx.lineWidth = 2; ctx.stroke();
    });
    if (Camera.scale > 0.35) {
      ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1a1205'; ctx.fillText('FEAST', 0, -16 * s);
    }
    ctx.restore();
  }

  function drawAir(ctx, nowS) {
    drawWall(ctx, nowS);
    drawCountdown(ctx, nowS);
    drawSky(ctx, nowS);
  }

  function drawWall(ctx, nowS) {
    const w = gameState.wall;
    if (!w) return;
    const [cx, cy] = Camera.toScreen(0, 0), R = Camera.s(w.radius);
    ctx.save();
    MapRenderer.clipArena(ctx);
    // burnt zone outside the wall
    ctx.beginPath(); ctx.rect(0, 0, Camera.w, Camera.h); ctx.arc(cx, cy, R, 0, TAU, true);
    ctx.fillStyle = 'rgba(40,10,0,0.55)'; ctx.fill();
    // ring of fire
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = i ? 'rgba(255,220,80,0.9)' : 'rgba(255,90,0,0.85)'; ctx.lineWidth = i ? Math.max(2, Camera.s(10)) : Math.max(4, Camera.s(26));
      ctx.beginPath();
      for (let k = 0; k <= 90; k++) { const a = k / 90 * TAU, wob = 1 + 0.025 * Math.sin(a * 11 + nowS * 9) + 0.02 * Math.sin(a * 5 - nowS * 4); const x = cx + Math.cos(a) * R * wob, y = cy + Math.sin(a) * R * wob; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.stroke();
    }
    // flame tongues
    ctx.fillStyle = 'rgba(255,160,40,0.8)';
    for (let k = 0; k < 36; k++) { const a = k / 36 * TAU + nowS * 0.3, h = Camera.s(30 + 25 * Math.abs(Math.sin(nowS * 6 + k))); const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R; ctx.beginPath(); ctx.moveTo(x + Math.cos(a + 1.57) * Camera.s(10), y + Math.sin(a + 1.57) * Camera.s(10)); ctx.lineTo(x + Math.cos(a) * h, y + Math.sin(a) * h); ctx.lineTo(x - Math.cos(a + 1.57) * Camera.s(10), y - Math.sin(a + 1.57) * Camera.s(10)); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }

  function drawCountdown(ctx, nowS) {
    const c = gameState.countdown;
    if (!c) return;
    const n = Math.max(1, Math.ceil(c.t)), frac = c.t - Math.floor(c.t);
    const [sx, sy] = Camera.toScreen(0, 0);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, Camera.w, Camera.h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px Silkscreen, monospace'; ctx.fillStyle = '#e6b03e';
    ctx.fillText('THE GAMES BEGIN IN', sx, sy - Math.min(Camera.w, Camera.h) * 0.18);
    const size = Math.min(Camera.w, Camera.h) * (0.22 + 0.12 * frac);
    ctx.font = 'bold ' + size + 'px Silkscreen, monospace';
    ctx.globalAlpha = 0.4 + 0.6 * frac;
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.fillStyle = n <= 3 ? '#ff4d4d' : '#ffd36b';
    ctx.strokeText(String(n), sx, sy); ctx.fillText(String(n), sx, sy);
    ctx.restore();
  }

  function drawSky(ctx, nowS) {
    const sky = gameState.skyFaces;
    if (!sky || Camera.w < 140) return;
    const p = sky.t / sky.dur, alpha = p < 0.1 ? p / 0.1 : p > 0.85 ? (1 - p) / 0.15 : 1;
    const h = Math.min(150, Camera.h * 0.3);
    ctx.save(); ctx.globalAlpha = alpha;
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(5,6,20,0.95)'); g.addColorStop(1, 'rgba(5,6,20,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, Camera.w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.fillStyle = '#e6b03e';
    ctx.fillText('TONIGHT WE HONOUR THE FALLEN', Camera.cx, 10);
    const list = sky.ids.map(tributeById).filter(Boolean);
    if (!list.length) { ctx.font = '12px "JetBrains Mono", monospace'; ctx.fillStyle = '#f3edd8'; ctx.fillText('No tributes fell today', Camera.cx, 40); ctx.restore(); return; }
    const r = Math.max(6, Math.min(26, (Camera.w - 40) / (list.length * 2.6) / 1.2)), gap = r * 2.8;
    const x0 = Camera.cx - (list.length - 1) * gap / 2;
    list.forEach((t, i) => {
      const x = x0 + i * gap, y = 36 + r + Math.sin(nowS * 1.5 + i) * 3;
      ctx.shadowColor = 'rgba(255,211,107,0.8)'; ctx.shadowBlur = 18;
      Avatar.draw(ctx, x, y, r, t, NPC.colorOf(t.district));
      ctx.shadowBlur = 0;
      ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.fillStyle = '#fff';
      ctx.fillText(t.name.split(' ')[0], x, y + r * 1.3);
      ctx.fillStyle = '#b9b9c2'; ctx.fillText('D' + t.district, x, y + r * 1.3 + 13);
    });
    ctx.restore();
  }

  return { LABELS, STRIP, label, set, startCountdown, update, running, canCallFeast, callFeast, canCloseArena, closeArena, finaleUnlocked, getHazards, showSky, drawGround, drawAir };
})();
