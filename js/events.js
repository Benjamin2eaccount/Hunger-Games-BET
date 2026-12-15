/* ============================================================
   events.js — the 8 arena events: trigger / schedule / cancel,
   per-type behaviour, hazard zones for the tributes, visuals.
   Each arena may re-skin one base event as its "signature"
   hazard (CONFIG.ARENAS[*].signature): label, icon, colours and
   a few numbers are merged over the base definition by def().
   Gameplay runs in in-game minutes; particles run in real seconds.
   ============================================================ */
const Events = (() => {
  const E = CONFIG.EVENTS;
  const LABEL_COLOR = { fire: '#e8632b', volcano: '#c0392b', storm: '#3b6ea5', flood: '#2f7fc1', fog: '#5a9e4b', swarm: '#e6b03e', mutts: '#8e44ad', blackout: '#6b6b6b' };

  /* base definition merged with the current arena's signature re-skin */
  function def(type) {
    const base = E[type];
    if (!base) return null;
    const sig = arenaDef().signature;
    return sig && sig.base === type ? { ...base, ...sig } : base;
  }
  function available() {
    const custom = typeof Arenas !== 'undefined' ? Arenas.availableTypes() : null;    // painted hazard spawn points decide what can happen where
    const list = custom ? custom.filter(t => CONFIG.MAPMAKER.hazardTypes.includes(t)) : ['fire', 'storm', 'flood', 'fog', 'swarm', 'volcano', 'mutts'];
    return list.filter(t => t !== 'mutts' || modOn('mutts'));
  }
  /* where a hazard of this type spawns: a painted spawn point (custom arenas) or the usual sector */
  function spawnPoint(type, sector) {
    const pts = typeof Arenas !== 'undefined' ? Arenas.spawnsFor(type) : [];
    if (pts.length) { const p = Util.pick(pts); return { x: p.x, y: p.y, sector: Math.max(1, Geo.sectorAtRaw(p.x, p.y)) }; }
    return null;
  }

  /* ---- public: trigger / schedule / cancel ---- */
  function trigger(type, sector, duration, source) {
    if (type === 'mutts' && !modOn('mutts')) type = 'swarm';
    const d = def(type);
    if (!d) return null;
    const sp = spawnPoint(type, sector);
    if (sp) sector = sp.sector;
    else if (d.fixedSector) sector = d.fixedSector;
    if (d.global) sector = null;
    if (!d.global && !sector && !(sector >= 1 && sector <= 12)) sector = Util.randInt(1, 12);
    duration = Util.clamp(Math.round(duration || d.defaultDuration), CONFIG.EVENT_MIN_DURATION, CONFIG.EVENT_MAX_DURATION);
    const ev = { id: nextId(), type, sector, sectors: sector ? [sector] : [], duration, remaining: duration, elapsed: 0, data: {}, particles: [], spawn: sp };
    INIT[type](ev);
    gameState.events.push(ev);
    if (type === 'blackout') gameState.blackout = true;
    logEvent(`${d.label} triggered${sector ? ' in Sector ' + sector : ''} for ${duration} min${source ? ' (' + source + ')' : ''}`, 'event');
    gameState.stats.eventsTriggered++;
    const lp = sector ? Geo.center(sector, 0.62) : { x: 0, y: 0 };
    Feed.push('event', { hazard: d.label, sector, x: lp.x, y: lp.y, kind: type });
    Director.onDrama('event');
    Betting.onEventStart(ev);
    Sound.eventStart(type);
    UI.markDirty('events');
    return ev;
  }

  function schedule(type, sector, duration, delay, source) {
    const d = def(type);
    if (!d) return null;
    delay = Util.clamp(Math.round(delay || 10), 1, 1440);
    const sp = spawnPoint(type, sector);
    const item = { id: nextId(), type, sector: sp ? sp.sector : (d.fixedSector || (d.global ? null : sector)), duration, startsIn: delay, source: source || 'player' };
    gameState.scheduled.push(item);
    gameState.scheduled.sort((a, b) => a.startsIn - b.startsIn);
    logEvent(`${d.label} scheduled${item.sector ? ' for Sector ' + item.sector : ''} in ${delay} min`, 'event');
    UI.markDirty('events');
    return item;
  }
  /* feast / finale entries in the same queue, fired by the Director */
  function scheduleSpecial(kind, delay) {
    const item = { id: nextId(), type: kind, special: true, startsIn: delay, source: 'director' };
    gameState.scheduled.push(item);
    gameState.scheduled.sort((a, b) => a.startsIn - b.startsIn);
    UI.markDirty('events');
    return item;
  }

  function cancel(id) { const ev = gameState.events.find(e => e.id === id); if (ev) end(ev, true); }
  function cancelScheduled(id) {
    const i = gameState.scheduled.findIndex(s => s.id === id);
    if (i >= 0) { const s = gameState.scheduled.splice(i, 1)[0]; logEvent(`Scheduled ${s.special ? s.type : def(s.type).label} cancelled`, 'event'); UI.markDirty('events'); }
  }

  function end(ev, cancelled) {
    const i = gameState.events.indexOf(ev);
    if (i < 0) return;
    gameState.events.splice(i, 1);
    if (END[ev.type]) END[ev.type](ev);
    Betting.onEventEnd(ev);
    if (ev.type === 'blackout') gameState.blackout = gameState.events.some(e => e.type === 'blackout');
    logEvent(`${def(ev.type).label}${ev.sector ? ' in Sector ' + ev.sectors.join('/') : ''} ${cancelled ? 'cancelled' : 'has ended'}`, 'event');
    UI.markDirty('events');
  }

  /* ---- per-frame update ---- */
  function update(dt, real) {
    for (let i = gameState.scheduled.length - 1; i >= 0; i--) {
      const s = gameState.scheduled[i];
      s.startsIn -= dt;
      if (s.startsIn <= 0) {
        gameState.scheduled.splice(i, 1);
        if (s.special) Director.fireSpecial(s.type);
        else trigger(s.type, s.sector, s.duration, s.source === 'director' ? 'the Gamemakers' : 'scheduled');
      }
    }
    for (const ev of [...gameState.events]) {
      ev.elapsed += dt; ev.remaining -= dt;
      TICK[ev.type](ev, dt, real);
      if (ev.remaining <= 0) end(ev, false);
    }
  }

  /* ---- hazards consumed by npc.js ---- */
  function getHazards() {
    const out = [];
    for (const ev of gameState.events) {
      const d = def(ev.type), dmg = d.damage * settingMult('damage'), x = ev.data;
      switch (ev.type) {
        case 'fire': case 'storm': out.push({ kind: 'sector', sectors: ev.sectors, dmg, cause: ev.type === 'fire' ? 'caught in the ' + d.label.toLowerCase() : 'caught in the ' + d.label.toLowerCase() }); break;
        case 'volcano': out.push({ kind: 'circle', x: x.x, y: x.y, r: x.radius, dmg, cause: 'caught by the ' + d.label.toLowerCase() }); break;
        case 'flood': out.push({ kind: 'circle', x: x.x, y: x.y, r: x.radius, dmg, push: d.pushSpeed, resist: 'swimming', cause: 'swept away by the ' + d.label.toLowerCase() }); break;
        case 'fog': out.push({ kind: 'circle', x: x.x, y: x.y, r: d.radius, dmg, cause: 'overcome by the ' + d.label.toLowerCase() }); break;
        case 'swarm': out.push({ kind: 'circle', x: x.x, y: x.y, r: d.radius, dmg, cause: 'stung by the ' + d.label.toLowerCase() }); break;
        case 'mutts': for (const c of x.creatures) out.push({ kind: 'circle', x: c.x, y: c.y, r: d.biteRange, dmg, resist: 'climbing', cause: 'caught by the ' + d.label.toLowerCase() }); break;
        default: break;
      }
    }
    return out;
  }

  /* ---- map labels with live countdown ---- */
  function fmt(min) { min = Math.max(0, Math.ceil(min)); return min >= 60 ? Math.floor(min / 60) + 'h' + Util.pad2(min % 60) : min + 'm'; }
  function getLabels() {
    const out = [];
    for (const ev of gameState.events) {
      const d = def(ev.type), x = ev.data;
      let p;
      if (ev.type === 'blackout') p = { x: 0, y: -ARENA_R - 80 };
      else if (x.x != null && ['fog', 'swarm', 'volcano', 'flood'].includes(ev.type)) p = { x: x.x, y: x.y };
      else if (ev.type === 'mutts' && x.creatures.length) p = { x: x.creatures[0].x, y: x.creatures[0].y - 30 };
      else p = Geo.center(ev.sectors[0] || ev.sector || 1, 0.62);
      out.push({ x: p.x, y: p.y, text: d.label.toUpperCase() + ' ' + fmt(ev.remaining), color: d.color || LABEL_COLOR[ev.type] });
    }
    return out;
  }

  /* ---- particle helpers (real time) ---- */
  function spawnParticles(ev, n, make, cap) { for (let i = 0; i < n && ev.particles.length < (cap || 260); i++) ev.particles.push(make()); }
  function ageParticles(ev, real) {
    for (let i = ev.particles.length - 1; i >= 0; i--) { const p = ev.particles[i]; p.age += real; p.x += (p.vx || 0) * real; p.y += (p.vy || 0) * real; if (p.age >= p.life) ev.particles.splice(i, 1); }
  }
  function nearestAlive(x, y) {
    let best = null, bd = Infinity;
    for (const t of aliveTributes()) { const d = Util.dist(x, y, t.x, t.y) * (1 + 0.12 * (NPC.stat(t, 'stealth') - 5)); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  function moveTo(obj, tx, ty, speed, dt) {
    const dx = tx - obj.x, dy = ty - obj.y, d = Math.hypot(dx, dy);
    if (d < 1) return;
    const step = Math.min(d, speed * dt);
    obj.x += dx / d * step; obj.y += dy / d * step;
  }
  const fireMaker = ev => () => { const p = Geo.randomPointInSector(Util.pick(ev.sectors)); return { x: p.x, y: p.y, vx: Util.rand(-8, 8), vy: -Util.rand(30, 70), life: Util.rand(0.6, 1.3), age: 0, size: Util.rand(9, 20) }; };
  const rainMaker = ev => () => { const p = Geo.randomPointInSector(ev.sector); return { x: p.x, y: p.y - 60, vx: -40, vy: 420, life: 0.35, age: 0 }; };
  const emberMaker = d => () => ({ x: d.x + Util.rand(-20, 20), y: d.y, vx: Util.rand(-90, 90), vy: -Util.rand(120, 260), life: Util.rand(0.5, 1.1), age: 0, size: Util.rand(5, 10) });

  /* ================= per-type behaviour ================= */
  const INIT = {
    fire(ev) { ev.data.spreadTimer = E.fire.spreadEveryMin; },
    volcano(ev) { const c = ev.spawn || Geo.center(CONFIG.MOUNTAIN_SECTOR, 0.68); ev.data = { x: c.x, y: ev.spawn ? c.y : c.y - 90, radius: 20 }; },
    storm(ev) { ev.data.nextStrike = Util.randRange(E.storm.strikeEveryMin) * 0.5; },
    flood(ev) { const c = ev.spawn || Geo.center(CONFIG.LAKE_SECTOR, 0.6); ev.data = { x: c.x, y: c.y, radius: 40 }; },
    fog(ev) { const c = ev.spawn || Geo.center(ev.sector, 0.6); ev.data = { x: c.x, y: c.y, dir: Math.atan2(-c.y, -c.x) + Util.rand(-0.9, 0.9), blobs: Array.from({ length: 8 }, () => ({ ox: Util.rand(-120, 120), oy: Util.rand(-120, 120), r: Util.rand(90, 150), ph: Math.random() * TAU })) }; },
    swarm(ev) { const c = ev.spawn || Geo.center(ev.sector, 0.6); ev.data = { x: c.x, y: c.y }; },
    mutts(ev) { const n = Util.randInt(E.mutts.count[0], E.mutts.count[1]); ev.data.creatures = Array.from({ length: n }, (_, i) => { const p = ev.spawn ? { x: ev.spawn.x + (i - (n - 1) / 2) * 30, y: ev.spawn.y } : Geo.point(ev.sector, 0.93, (i - (n - 1) / 2) * 0.09); return { x: p.x, y: p.y, ph: Math.random() * TAU }; }); },
    blackout(ev) { ev.data.flicker = 0; },
  };

  const TICK = {
    fire(ev, dt, real) {
      ev.data.spreadTimer -= dt;
      if (ev.data.spreadTimer <= 0) {
        ev.data.spreadTimer = E.fire.spreadEveryMin;
        const options = [];
        for (const k of ev.sectors) for (const n of Geo.neighbors(k)) if (!ev.sectors.includes(n) && Geo.biomeKind(n) !== 'water' && !options.includes(n)) options.push(n);
        if (options.length && Math.random() < E.fire.spreadChance) { const n = Util.pick(options); ev.sectors.push(n); logEvent(`The ${def('fire').label.toLowerCase()} spreads to Sector ${n}`, 'event'); UI.markDirty('events'); }
      }
      spawnParticles(ev, Math.min(8, 2 + ev.sectors.length * 2), fireMaker(ev));
      ageParticles(ev, real);
    },
    volcano(ev, dt, real) {
      const d = ev.data, max = def('volcano').maxRadius;
      d.radius = 20 + (max - 20) * Math.min(1, ev.elapsed / (ev.duration * 0.7));
      spawnParticles(ev, 4, emberMaker(d), 120);
      for (const p of ev.particles) p.vy += 300 * real;
      ageParticles(ev, real);
    },
    storm(ev, dt, real) {
      ev.data.nextStrike -= dt;
      if (ev.data.nextStrike <= 0) {
        ev.data.nextStrike = Util.randRange(E.storm.strikeEveryMin);
        const p = Geo.randomPointInSector(ev.sector);
        Effects.lightning(p.x, p.y); Sound.thunder();
        let hits = 0;
        for (const t of aliveTributes()) if (Util.dist(t.x, t.y, p.x, p.y) < E.storm.strikeRadius) { NPC.damage(t, E.storm.strikeDamage * settingMult('damage'), 'struck by lightning'); hits++; if (t.status === 'alive') Feed.push('lightning', { A: t, sector: ev.sector, x: p.x, y: p.y }); }
        logEvent(`Lightning strikes Sector ${ev.sector}${hits ? ' — ' + hits + ' tribute' + (hits > 1 ? 's' : '') + ' hit' : ''}`, 'event');
        if (hits) Replay.mark(`Lightning hits ${hits} tribute${hits > 1 ? 's' : ''} — Sector ${ev.sector}`, p.x, p.y, 'hazard');
      }
      spawnParticles(ev, 14, rainMaker(ev), 300);
      ageParticles(ev, real);
    },
    flood(ev, dt) {
      const d = ev.data, p = ev.elapsed / ev.duration, max = def('flood').maxRadius;
      d.radius = 40 + (max - 40) * (p < 0.4 ? p / 0.4 : p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3));
    },
    fog(ev, dt) {
      const d = ev.data, sp = E.fog.driftSpeed * dt;
      d.x += Math.cos(d.dir) * sp; d.y += Math.sin(d.dir) * sp;
      if (Math.hypot(d.x, d.y) > ARENA_R - 220) d.dir = Math.atan2(-d.y, -d.x) + Util.rand(-0.6, 0.6);
    },
    swarm(ev, dt) { const t = nearestAlive(ev.data.x, ev.data.y); if (t) moveTo(ev.data, t.x, t.y, E.swarm.speed, dt); },
    mutts(ev, dt) {
      for (const c of ev.data.creatures) {
        const t = nearestAlive(c.x, c.y);
        if (t) moveTo(c, t.x, t.y, E.mutts.speed * Util.clamp(1 - 0.05 * (NPC.stat(t, 'climbing') - 5), 0.6, 1.3), dt);
        const r = Math.hypot(c.x, c.y); if (r > ARENA_R - 30) { c.x *= (ARENA_R - 30) / r; c.y *= (ARENA_R - 30) / r; }
      }
    },
    blackout() {},
  };

  const END = {
    volcano(ev) { gameState.scars.push({ x: ev.data.x, y: ev.data.y, r: ev.data.radius, color: def('volcano').scarColor || '#2a2024' }); logEvent(`The ${def('volcano').label.toLowerCase()} settles`, 'event'); },
    mutts(ev) { for (const c of ev.data.creatures) Effects.poof(c.x, c.y, '#c56cf0'); },
    swarm(ev) { Effects.poof(ev.data.x, ev.data.y, '#ffd93d'); },
  };

  /* ================= drawing (flat, hatched hazard zones) ================= */
  function drawGround(ctx, nowS, list) {
    ctx.save();
    MapRenderer.clipArena(ctx);
    for (const ev of (list || gameState.events)) {
      if (!ev.particles) ev.particles = [];
      if (!ev.data) ev.data = {};
      const d = def(ev.type), x = ev.data;
      switch (ev.type) {
        case 'fire':
          for (const k of ev.sectors) { Geo.wedgePathScreen(ctx, k); ctx.fillStyle = 'rgba(232,99,43,0.25)'; ctx.fill(); ctx.fillStyle = MapRenderer.hatch(ctx, 'rgba(232,99,43,0.7)'); ctx.fill(); }
          for (const p of ev.particles) { const a = 1 - p.age / p.life, [sx, sy] = Camera.toScreen(p.x, p.y), s = Math.max(2, Camera.s(p.size) * (0.4 + 0.6 * a)); ctx.globalAlpha = a; ctx.fillStyle = p.size > 14 ? '#ff7a1a' : '#ffd166'; ctx.fillRect(sx - s / 2, sy - s / 2, s, s); }
          ctx.globalAlpha = 1;
          break;
        case 'volcano': {
          const [sx, sy] = Camera.toScreen(x.x, x.y), R = Camera.s(x.radius), cols = d.lava || ['#ffe066', '#ff5a00', '#7a1200'];
          const blob = (r, c) => { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, wob = 1 + 0.08 * Math.sin(a * 5 + nowS * 2); const px = sx + Math.cos(a) * r * wob, py = sy + Math.sin(a) * r * wob; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); ctx.fill(); };
          blob(R, cols[2]); blob(R * 0.7, cols[1]); blob(R * 0.35, cols[0]);
          ctx.fillStyle = MapRenderer.hatch(ctx, 'rgba(0,0,0,0.25)'); ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.fill();
          break;
        }
        case 'storm':
          Geo.wedgePathScreen(ctx, ev.sector); ctx.fillStyle = d.overlay || 'rgba(30,40,90,0.45)'; ctx.fill(); ctx.fillStyle = MapRenderer.hatch(ctx, 'rgba(59,110,165,0.6)'); ctx.fill();
          ctx.strokeStyle = d.particleColor || 'rgba(170,200,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath();
          for (const p of ev.particles) { const [sx, sy] = Camera.toScreen(p.x, p.y); ctx.moveTo(sx, sy); ctx.lineTo(sx - Camera.s(6), sy + Camera.s(22)); }
          ctx.stroke();
          break;
        case 'flood': {
          const [sx, sy] = Camera.toScreen(x.x, x.y), R = Camera.s(x.radius);
          ctx.fillStyle = 'rgba(47,127,193,0.6)'; ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.fill();
          ctx.fillStyle = MapRenderer.hatch(ctx, 'rgba(255,255,255,0.45)'); ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; for (let i = 0; i < 2; i++) { const rr = ((nowS * 0.25 + i / 2) % 1) * R; ctx.beginPath(); ctx.arc(sx, sy, rr, 0, TAU); ctx.stroke(); }
          ctx.strokeStyle = '#1d2330'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.stroke();
          break;
        }
        case 'fog':
          for (const b of (x.blobs || [])) { const wob = Math.sin(nowS * 0.8 + b.ph) * 12; const [sx, sy] = Camera.toScreen(x.x + b.ox + wob, x.y + b.oy - wob * 0.5); ctx.fillStyle = d.cloud || 'rgba(110,210,90,0.35)'; ctx.beginPath(); ctx.arc(sx, sy, Camera.s(b.r), 0, TAU); ctx.fill(); }
          { const [sx, sy] = Camera.toScreen(x.x, x.y); ctx.fillStyle = MapRenderer.hatch(ctx, d.cloud ? 'rgba(120,80,20,0.35)' : 'rgba(40,120,40,0.45)'); ctx.beginPath(); ctx.arc(sx, sy, Camera.s(d.radius), 0, TAU); ctx.fill(); }
          break;
        default: break;
      }
    }
    ctx.restore();
    for (const ev of (list || gameState.events)) {
      if (ev.type !== 'blackout') continue;
      ctx.fillStyle = 'rgba(0,0,0,0.86)'; ctx.fillRect(0, 0, Camera.w, Camera.h);
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 40; i++) ctx.fillRect(Math.random() * Camera.w, Math.random() * Camera.h, 2, 2);
      if (Math.sin(nowS * 9) > 0.2) { ctx.font = 'bold 16px Silkscreen, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#c0392b'; ctx.fillText('ARENA FEED LOST', Camera.cx, Camera.cy - 10); }
    }
  }

  function drawAir(ctx, nowS, list) {
    for (const ev of (list || gameState.events)) {
      const d = def(ev.type), x = ev.data || {};
      if (!ev.particles) ev.particles = [];
      if (ev.type === 'volcano') { for (const p of ev.particles) { const [sx, sy] = Camera.toScreen(p.x, p.y), s = Math.max(2, Camera.s(p.size)); ctx.globalAlpha = 1 - p.age / p.life; ctx.fillStyle = (d.lava || [])[1] || '#ffb347'; ctx.fillRect(sx - s / 2, sy - s / 2, s, s); } ctx.globalAlpha = 1; }
      else if (ev.type === 'swarm') {
        const [sx, sy] = Camera.toScreen(x.x, x.y), R = Camera.s(E.swarm.radius);
        ctx.fillStyle = 'rgba(230,176,62,0.25)'; ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.fill();
        for (let i = 0; i < 22; i++) { const a = i * 2.4 + nowS * 7, rr = R * 0.8 * (0.3 + 0.7 * ((i * 0.37) % 1)); const bx = sx + Math.cos(a) * rr, by = sy + Math.sin(a * 1.3) * rr; ctx.fillStyle = '#e6b03e'; ctx.fillRect(bx - 3, by - 2, 6, 4); ctx.fillStyle = '#1d2330'; ctx.fillRect(bx - 1, by - 2, 2, 4); }
      } else if (ev.type === 'mutts') for (const c of (x.creatures || [])) drawMutt(ctx, c, nowS);
    }
  }
  function drawMutt(ctx, c, nowS) {
    const [sx, sy] = Camera.toScreen(c.x, c.y), s = Math.max(6, Camera.s(1) * 14), wig = Math.sin(nowS * 14 + c.ph);
    ctx.save(); ctx.translate(Math.round(sx), Math.round(sy));
    ctx.fillStyle = '#2a1040'; ctx.fillRect(-s * 0.8, -s * 0.6 + 4, s * 1.6, s * 1.3);
    ctx.fillStyle = '#5b2d8a'; ctx.fillRect(-s * 0.8, -s * 0.8, s * 1.6, s * 1.3);
    ctx.fillRect(-s * 0.9, -s * 1.3, s * 0.4, s * 0.6); ctx.fillRect(s * 0.5, -s * 1.3, s * 0.4, s * 0.6);
    ctx.fillStyle = '#ffe66d'; ctx.fillRect(-s * 0.5, -s * 0.4, s * 0.3, s * 0.3); ctx.fillRect(s * 0.2, -s * 0.4, s * 0.3, s * 0.3);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-s * 0.35, s * 0.15, s * 0.7, s * 0.12);
    ctx.fillStyle = '#2a1040'; ctx.fillRect(-s * 0.6 + wig * 2, s * 0.5, s * 0.25, s * 0.35); ctx.fillRect(s * 0.35 - wig * 2, s * 0.5, s * 0.25, s * 0.35);
    ctx.restore();
  }

  /* spectator tabs: only move particles, never change the game */
  function animate(real) {
    for (const ev of gameState.events) {
      if (!ev.particles) ev.particles = [];
      if (ev.type === 'fire') { spawnParticles(ev, Math.min(8, 2 + ev.sectors.length * 2), fireMaker(ev)); ageParticles(ev, real); }
      else if (ev.type === 'storm') { spawnParticles(ev, 14, rainMaker(ev), 300); ageParticles(ev, real); }
      else if (ev.type === 'volcano') { spawnParticles(ev, 4, emberMaker(ev.data), 120); for (const p of ev.particles) p.vy += 300 * real; ageParticles(ev, real); }
    }
  }

  return { def, available, trigger, schedule, scheduleSpecial, cancel, cancelScheduled, update, getHazards, getLabels, drawGround, drawAir, fmt, animate };
})();
