/* ============================================================
   replay.js — clip replays. A ring buffer of world snapshots
   (positions, actions, hazards) is sampled every 0.5 s for the
   last 60 s. Important events freeze the 8 s around them as a
   clip. Clips play back through the shared renderer on a mini
   canvas (scrub, slow-motion) and as a corner instant replay.
   ============================================================ */
const Replay = (() => {
  const R = CONFIG.REPLAY;
  const buffer = [];            // oldest → newest
  const pending = [];           // clips still collecting their "after" frames
  let sampleAcc = 0, clipSeq = 0;
  const player = { clip: null, t: 0, playing: false, slow: false, view: null };
  const instant = { clip: null, t: 0, timer: 0, view: null };
  const $ = id => document.getElementById(id);

  /* ---- sampling ---- */
  function sample(nowS) {
    const s = gameState;
    buffer.push({
      t: nowS, day: s.time.day, minute: s.time.minute,
      tributes: s.tributes.map(t => ({ id: t.id, x: t.dx, y: t.dy, facing: t.facing, action: t.action, status: t.status, health: t.health })),
      events: s.events.map(e => ({ id: e.id, type: e.type, sector: e.sector, sectors: e.sectors.slice(), remaining: e.remaining, data: e.data && JSON.parse(JSON.stringify({ x: e.data.x, y: e.data.y, radius: e.data.radius, creatures: e.data.creatures, blobs: e.data.blobs, dir: e.data.dir })) })),
      wall: s.wall ? s.wall.radius : null, feast: !!s.feast, blackout: s.blackout,
    });
    while (buffer.length > R.bufferS / R.sampleS + 2) buffer.shift();
  }

  /* ---- clips ---- */
  function mark(title, x, y, kind) {
    const now = Game.nowS;
    const clip = { id: ++clipSeq, title, x, y, kind: kind || 'event', day: gameState.time.day, minute: gameState.time.minute, at: now, start: now - R.beforeS, end: now + R.afterS, frames: buffer.filter(f => f.t >= now - R.beforeS).map(f => f), done: false };
    pending.push(clip);
    return clip;
  }
  function finalize(clip) {
    clip.done = true;
    clip.duration = clip.frames.length ? clip.frames[clip.frames.length - 1].t - clip.start : 0;
    gameState.clips.unshift(clip);
    if (gameState.clips.length > R.maxClips) gameState.clips.length = R.maxClips;
    if (clip.kind === 'elimination') showInstant(clip);
    UI.markDirty('replays');
  }

  function tick(nowS, real) {
    if (!Share.isSpectator()) {
      sampleAcc += real;
      if (sampleAcc >= R.sampleS) { sampleAcc = 0; sample(nowS); }
      for (const c of [...pending]) {
        const last = buffer[buffer.length - 1];
        if (last && c.frames[c.frames.length - 1] !== last && last.t <= c.end) c.frames.push(last);
        if (nowS >= c.end) { pending.splice(pending.indexOf(c), 1); finalize(c); }
      }
    }
    if (player.clip && player.playing) { player.t += real * (player.slow ? R.slowMotion : 1); if (player.t > player.clip.duration) { player.t = 0; } syncScrub(); }
    if (player.clip && UI.isScreen('feed')) renderClip(player, player.clip, player.t);
    if (instant.clip) {
      instant.timer -= real; instant.t += real * R.instantSpeed;
      if (instant.t > instant.clip.duration) instant.t = 0;
      if (instant.timer <= 0) hideInstant(); else if (UI.isScreen('arena')) renderClip(instant, instant.clip, instant.t);
    }
  }

  /* ---- playback ---- */
  function frameAt(clip, t) {
    const fr = clip.frames, target = clip.start + t;
    if (!fr.length) return null;
    let i = 0; while (i < fr.length - 1 && fr[i + 1].t <= target) i++;
    const a = fr[i], b = fr[Math.min(i + 1, fr.length - 1)];
    const span = b.t - a.t, k = span > 0 ? Util.clamp((target - a.t) / span, 0, 1) : 0;
    const bmap = new Map(b.tributes.map(x => [x.id, x]));
    const tributes = a.tributes.map(fa => { const fb = bmap.get(fa.id) || fa; return { id: fa.id, x: fa.x + (fb.x - fa.x) * k, y: fa.y + (fb.y - fa.y) * k, facing: fa.facing, action: fa.action, status: k > 0.5 ? fb.status : fa.status, health: fa.health }; });
    return { tributes, events: a.events, wall: a.wall, day: a.day, minute: a.minute, feast: a.feast };
  }
  function ensureView(holder, canvas) {
    if (!holder.view) holder.view = { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, dpr: 1, cam: { x: 0, y: 0, zoom: R.zoom } };
    const v = holder.view, r = canvas.getBoundingClientRect();
    if (!r.width) return null;
    v.dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (Math.abs(r.width - v.w) > 1 || Math.abs(r.height - v.h) > 1) { v.w = r.width; v.h = r.height; canvas.width = Math.round(r.width * v.dpr); canvas.height = Math.round(r.height * v.dpr); }
    return v;
  }
  function renderClip(holder, clip, t) {
    const canvas = holder === player ? $('replay-canvas') : $('instant-canvas');
    if (!canvas) return;
    const v = ensureView(holder, canvas); if (!v) return;
    const frame = frameAt(clip, t); if (!frame) return;
    v.cam.x = clip.x; v.cam.y = clip.y; v.cam.zoom = holder === player ? R.zoom : R.zoom * 0.9;
    Camera.withView(v, () => MapRenderer.renderFrame(Game.nowS, frame));
    // timecode + title bar
    const ctx = v.ctx;
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.fillStyle = 'rgba(29,35,48,0.85)'; ctx.fillRect(0, 0, v.w, 22);
    ctx.fillStyle = '#e6b03e'; ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('● REPLAY ' + (holder.slow ? '· SLOW ' : '') + t.toFixed(1) + 's / ' + clip.duration.toFixed(1) + 's', 8, 11);
    ctx.textAlign = 'right'; ctx.fillStyle = '#f3edd8'; ctx.fillText(`Day ${frame.day} ${clockString(frame.minute)}`, v.w - 8, 11);
  }

  /* ---- player controls (Feed screen) ---- */
  function play(clipId) {
    const clip = gameState.clips.find(c => c.id === clipId); if (!clip) return;
    player.clip = clip; player.t = 0; player.playing = true;
    $('replay-player').classList.remove('hidden');
    $('replay-title').textContent = clip.title;
    $('replay-sub').textContent = `Day ${clip.day} ${clockString(clip.minute)} · ${clip.frames.length} frames`;
    syncScrub(); UI.markDirty('replays');
  }
  function toggle() { if (!player.clip) return; player.playing = !player.playing; $('replay-play').textContent = player.playing ? '⏸' : '▶'; }
  function toggleSlow() { player.slow = !player.slow; $('replay-slow').classList.toggle('active', player.slow); }
  function scrub(pct) { if (!player.clip) return; player.t = player.clip.duration * pct / 100; player.playing = false; $('replay-play').textContent = '▶'; }
  function syncScrub() { const s = $('replay-scrub'); if (s && player.clip && document.activeElement !== s) s.value = Math.round(player.t / Math.max(0.01, player.clip.duration) * 100); }
  function closePlayer() { player.clip = null; player.playing = false; $('replay-player').classList.add('hidden'); }

  /* ---- instant replay overlay (Arena screen corner) ---- */
  function showInstant(clip) { instant.clip = clip; instant.t = 0; instant.timer = R.instantS; $('instant-replay').classList.remove('hidden'); $('instant-title').textContent = clip.title; }
  function hideInstant() { instant.clip = null; $('instant-replay').classList.add('hidden'); }

  function list() { return gameState.clips; }
  function reset() { buffer.length = 0; pending.length = 0; closePlayer(); hideInstant(); }

  return { tick, mark, play, toggle, toggleSlow, scrub, closePlayer, hideInstant, list, reset, player };
})();
