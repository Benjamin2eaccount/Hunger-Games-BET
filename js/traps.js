/* ============================================================
   traps.js — pre-placed hidden pods. Activate → 3 s arming
   countdown → cartoon effect + damage in radius. Single use.
   ============================================================ */
const Traps = (() => {
  const D = CONFIG.TRAP_DEFS;

  function create() {
    if (!modOn('traps')) { gameState.traps = []; return; }
    gameState.traps = CONFIG.TRAPS.map((c, i) => {
      const p = Geo.point(c.sector, c.rFrac, Util.deg(c.angleDeg));
      return Object.assign({ id: i + 1, x: p.x, y: p.y, state: 'armed', timer: 0, beep: 0, data: null }, c);
    });
  }

  function activate(id) {
    const trap = gameState.traps.find(t => t.id === id);
    if (!trap || trap.state !== 'armed') return;
    trap.state = 'arming'; trap.timer = CONFIG.TRAP_ARM_SECONDS; trap.beep = 0;
    Sound.arm();
    logEvent(`${trap.label} armed — firing in ${CONFIG.TRAP_ARM_SECONDS} s`, 'trap');
    UI.markDirty('traps');
  }

  function rearmAll() {
    for (const t of gameState.traps) { t.state = 'armed'; t.timer = 0; t.data = null; }
    logEvent('All traps re-armed', 'trap');
    Sound.click();
    UI.markDirty('traps');
  }

  function update(dt, real) {
    for (const trap of gameState.traps) {
      if (trap.state === 'arming') {
        trap.timer -= real; trap.beep -= real;
        if (trap.beep <= 0) { Sound.beep(); trap.beep = 1; }
        if (trap.timer <= 0) fire(trap);
      } else if (trap.state === 'used' && trap.data && trap.type === 'boulder') updateBoulders(trap, real);
    }
  }

  /* fire the trap: visuals + damage. "hitTributes" returns how many were caught */
  function fire(trap) {
    trap.state = 'used';
    const def = { ...D[trap.type], damage: D[trap.type].damage * settingMult('damage') };
    gameState.stats.trapsFired++;
    let hits = 0;
    switch (trap.type) {
      case 'landmine': Effects.ring(trap.x, trap.y, def.radius, '#ff7a1a'); Sound.boom(); hits = hitTributes(trap.x, trap.y, def.radius, def.damage, 'stepped on a landmine'); break;
      case 'tree': Effects.tree(trap.x, trap.y); Sound.thud(); hits = hitTributes(trap.x, trap.y, def.radius, def.damage, 'hit by a falling tree'); break;
      case 'pit': Effects.pit(trap.x, trap.y, def.radius); Sound.thud(); hits = hitTributes(trap.x, trap.y, def.radius, def.damage, 'fell into a pit trap', def.stun); break;
      case 'net': Effects.net(trap.x, trap.y, def.radius); Sound.whoosh(); hits = hitTributes(trap.x, trap.y, def.radius, def.damage, 'tangled in a net trap', def.stun); break;
      case 'fence': {
        const pts = fencePoints(trap);
        Effects.zap(pts); Sound.zap();
        const seen = new Set();
        for (const p of pts) for (const t of aliveTributes()) if (!seen.has(t.id) && Util.dist(t.x, t.y, p.x, p.y) < def.radius) { seen.add(t.id); NPC.damage(t, def.damage, 'zapped by the electrified fence'); hits++; }
        break;
      }
      case 'boulder': {
        trap.data = { t: 0, dur: 2.6, boulders: [0, 1, 2, 3].map(i => ({ off: (i - 1.5) * 28, lag: i * 0.12, hit: new Set() })) };
        Sound.rumble();
        logEvent(`${trap.label} triggered — boulders roll toward the Cornucopia`, 'trap');
        UI.markDirty('traps');
        return;
      }
    }
    logEvent(`${trap.label} triggered in Sector ${trap.sector} — ${hits ? hits + ' tribute' + (hits > 1 ? 's' : '') + ' caught' : 'no tributes caught'}`, 'trap');
    UI.markDirty('traps');
  }

  function hitTributes(x, y, radius, dmg, cause, stun) {
    let n = 0;
    for (const t of aliveTributes()) {
      const d = Util.dist(t.x, t.y, x, y);
      if (d < radius) {
        NPC.damage(t, Math.round(dmg * (1 - 0.4 * d / radius)), cause);
        if (stun && t.status === 'alive') { t.stunned = stun; t.action = 'tangled'; }
        if (t.status === 'alive') Feed.push('trap', { A: t, hazard: cause.replace(/^(stepped on a|hit by a|fell into a|tangled in a|zapped by the|flattened by a) /, ''), x, y });
        n++;
      } else if (d < radius + 120 && t.status === 'alive') NPC.startFlee(t, [{ kind: 'circle', x, y, r: radius, dmg: 0 }]);
    }
    return n;
  }

  function fencePoints(trap) {
    const pts = [], a0 = Geo.centerAngle(trap.sector), r = ARENA_R * 0.96;
    for (let i = -3; i <= 3; i++) { const a = a0 + i * (SECTOR_ANGLE / 7); pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r }); }
    return pts;
  }

  /* boulders roll from the mountain toward the centre (real time) */
  function boulderPos(trap, b) {
    const p = Util.clamp((trap.data.t - b.lag) / (trap.data.dur - 0.4), 0, 1), ease = p * p;
    const a = Geo.centerAngle(trap.sector), r = Util.lerp(ARENA_R * trap.rFrac, ARENA_R * 0.22, ease);
    const px = -Math.sin(a), py = Math.cos(a); // perpendicular to the roll direction
    return { x: Math.cos(a) * r + px * b.off, y: Math.sin(a) * r + py * b.off, p };
  }
  function updateBoulders(trap, real) {
    trap.data.t += real;
    const def = D.boulder;
    for (const b of trap.data.boulders) {
      const pos = boulderPos(trap, b);
      for (const t of aliveTributes()) if (!b.hit.has(t.id) && Util.dist(t.x, t.y, pos.x, pos.y) < def.radius) {
        b.hit.add(t.id); NPC.damage(t, def.damage, 'flattened by a rolling boulder'); Sound.thud();
      }
    }
    if (trap.data.t >= trap.data.dur) {
      const n = new Set(trap.data.boulders.flatMap(b => [...b.hit])).size;
      logEvent(`Boulders come to rest — ${n ? n + ' tribute' + (n > 1 ? 's' : '') + ' caught' : 'no tributes caught'}`, 'trap');
      trap.data = null;
    }
  }

  function hitTest(sx, sy, radiusPx) {
    if (!gameState.layers.traps) return null;
    let best = null, bd = radiusPx;
    for (const t of gameState.traps) { const [x, y] = Camera.toScreen(t.x, t.y), d = Math.hypot(x - sx, y - sy); if (d < bd) { best = t; bd = d; } }
    return best;
  }

  function draw(ctx, nowS) {
    for (const trap of gameState.traps) {
      if (trap.state === 'used' && trap.data && trap.type === 'boulder') {
        for (const b of trap.data.boulders) {
          const pos = boulderPos(trap, b); if (pos.p <= 0 || pos.p >= 1) continue;
          const [sx, sy] = Camera.toScreen(pos.x, pos.y), r = Camera.s(22);
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(nowS * 8 + b.off);
          ctx.fillStyle = '#8d8a94'; ctx.strokeStyle = '#3d3a46'; ctx.lineWidth = 3;
          ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, rr = r * (0.85 + 0.15 * ((i * 7) % 3) / 2); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      }
      if (!gameState.layers.traps && trap.state !== 'arming') continue;
      const [sx, sy] = Camera.toScreen(trap.x, trap.y);
      if (trap.type === 'fence') {
        const pts = fencePoints(trap);
        ctx.strokeStyle = trap.state === 'used' ? '#555c6e' : trap.state === 'arming' ? '#ff4d4d' : '#4fa3e3'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
        ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = Camera.toScreen(p.x, p.y); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]);
      }
      const armed = trap.state === 'armed', arming = trap.state === 'arming';
      const pulse = arming ? 1 + 0.25 * Math.sin(nowS * 14) : 1;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.PI / 4); ctx.scale(pulse, pulse);
      ctx.fillStyle = armed ? 'rgba(20,24,36,0.9)' : arming ? '#ff4d4d' : 'rgba(60,64,78,0.7)';
      ctx.strokeStyle = armed ? '#f2b134' : arming ? '#fff' : '#555c6e'; ctx.lineWidth = 2;
      ctx.fillRect(-8, -8, 16, 16); ctx.strokeRect(-8, -8, 16, 16);
      ctx.restore();
      ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = trap.state === 'used' ? 0.5 : 1; ctx.fillText(D[trap.type].icon, sx, sy + 1); ctx.globalAlpha = 1;
      if (arming) {
        ctx.font = 'bold 14px "JetBrains Mono", monospace'; ctx.fillStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        const txt = Math.ceil(trap.timer).toString();
        ctx.strokeText(txt, sx, sy - 22); ctx.fillText(txt, sx, sy - 22);
        ctx.strokeStyle = 'rgba(255,77,77,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(sx, sy, Camera.s(D[trap.type].radius), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }

  return { create, activate, rearmAll, update, draw, hitTest };
})();
