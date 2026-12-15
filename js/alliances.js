/* ============================================================
   alliances.js — NPC alliances and betrayals. Allies travel
   together, share items and never fight each other. The
   Gamemaker can only nudge (rumors, jealousy over gifts).
   ============================================================ */
const Alliances = (() => {
  const A = CONFIG.ALLIANCE;
  const COLORS = ['#ff5e7e', '#4fa3e3', '#5ad17a', '#ffd93d', '#c56cf0', '#ff8c42', '#48dbfb', '#f368e0'];
  const NAMES = ['Night Owls', 'Berry Pickers', 'Rock Throwers', 'Tree Huggers', 'Cornucopia Crew', 'Swamp Squad', 'Mountain Goats', 'Lake Lurkers', 'Meadow Marauders', 'Quiet Foxes', 'Loud Crows', 'Fire Ants'];

  function byId(id) { return gameState.alliances.find(a => a.id === id) || null; }
  function members(al) { return al.members.map(tributeById).filter(t => t && t.status === 'alive'); }
  function allies(t) { const al = t.alliance ? byId(t.alliance) : null; return al ? members(al).filter(x => x.id !== t.id) : []; }
  function leaderOf(t) { const al = t.alliance ? byId(t.alliance) : null; const m = al ? members(al) : []; return m.length ? m[0] : null; }
  function list() { return gameState.alliances; }

  /* ---- forming ---- */
  function form(a, b) {
    if (a.alliance && b.alliance) return;
    if (a.alliance || b.alliance) {
      const host = a.alliance ? a : b, joiner = a.alliance ? b : a, al = byId(host.alliance);
      if (!al || members(al).length >= A.maxSize) return;
      al.members.push(joiner.id); joiner.alliance = al.id;
      logEvent(`${joiner.name} joins the ${al.name}`, 'fight');
      Feed.push('alliance_join', { A: joiner, B: host });
    } else {
      const used = gameState.alliances.map(x => x.name);
      const al = { id: nextId(), name: Util.pick(NAMES.filter(n => !used.includes(n))) || 'The ' + a.name.split(' ')[1] + ' Pact', color: COLORS[gameState.alliances.length % COLORS.length], members: [a.id, b.id], formedAt: gameState.elapsed, formedDay: gameState.time.day, endedAt: null };
      gameState.alliances.push(al); a.alliance = al.id; b.alliance = al.id;
      logEvent(`${a.name} and ${b.name} form an alliance: the ${al.name}`, 'fight');
      Feed.push('alliance_form', { A: a, B: b });
    }
    Sound.chime();
    UI.markDirty('tributes');
  }

  /* ---- leaving / dissolving ---- */
  function leave(t, kind, other) {
    const al = t.alliance ? byId(t.alliance) : null;
    t.alliance = null;
    if (!al) return;
    al.members = al.members.filter(id => id !== t.id);
    if (kind) Feed.push(kind, { A: t, B: other || members(al)[0] || null });
    logEvent(`${t.name} leaves the ${al.name}`, 'fight');
    checkDissolve(al);
    UI.markDirty('tributes');
  }
  function checkDissolve(al) {
    if (members(al).length >= 2) return;
    for (const id of al.members) { const t = tributeById(id); if (t) t.alliance = null; }
    al.endedAt = gameState.elapsed;
    gameState.alliances = gameState.alliances.filter(x => x !== al);
    gameState.endedAlliances.push(al);
    logEvent(`The ${al.name} alliance is no more`, 'fight');
  }
  function onEliminated(t) {
    const al = t.alliance ? byId(t.alliance) : null;
    if (al) for (const m of members(al)) if (m.id !== t.id) NPC.onAllyLost(m);
    t.alliance = null;
    if (al) { al.members = al.members.filter(id => id !== t.id); checkDissolve(al); }
  }

  /* ---- betrayal: big dramatic moment ---- */
  function betray(a) {
    const victims = allies(a);
    if (!victims.length) return;
    const v = Util.pick(victims);
    Replay.mark(`${a.name} betrays ${v.name}!`, a.x, a.y, 'betrayal');
    leave(a, 'betrayal', v);
    a.sponsorBoost = (a.sponsorBoost || 0) + 1;
    NPC.forceFight(a, v, 1.5);
    Sound.deny(); Sound.clash();
  }

  /* ---- Gamemaker nudges ---- */
  function rumor(t) {
    if (!t.alliance) { UI.flashNote(`${t.name} is not in an alliance.`); return false; }
    if (t.rumorCooldown > 0) { UI.flashNote(`${t.name} already heard a rumor recently.`); return false; }
    t.rumorCooldown = A.rumorCooldownMin;
    const other = allies(t)[0] || null;
    Feed.push('rumor', { A: t });
    logEvent(`Gamemaker whispers a rumor to ${t.name}`, 'system');
    if (Math.random() < A.rumorChance) leave(t, 'alliance_leave', other);
    else Feed.push('rumor_shrug', { A: t });
    Sound.ping();
    return true;
  }
  function onGift(t) {
    const others = allies(t);
    if (!others.length || Math.random() > A.jealousyChance) return;
    const j = Util.pick(others);
    leave(j, 'jealous', t);
  }

  /* ---- per-frame ---- */
  function update(dt) {
    const alive = aliveTributes();
    for (const t of alive) if (t.rumorCooldown > 0) t.rumorCooldown -= dt;
    // forming: friendly tributes that bump into each other (not during the bloodbath scramble)
    for (let i = 0; i < alive.length && gameState.stage !== 'bloodbath'; i++) {
      const a = alive[i];
      if (!friendly(a)) continue;
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j];
        if (!friendly(b) || (a.alliance && b.alliance)) continue;
        if (Util.dist(a.x, a.y, b.x, b.y) > A.nearDist) continue;
        const charm = (NPC.stat(a, 'charm') + NPC.stat(b, 'charm')) / 10;
        const chance = A.formChance * dt * (a.district === b.district ? A.sameDistrictMult : 1) * charm;
        if (Math.random() < chance) { form(a, b); break; }
      }
    }
    // betrayals late in the Games (much likelier once the wall closes in and only allies remain)
    if (alive.length <= A.betrayMaxAlive) {
      const stalemate = gameState.wall && alive.length > 1 && alive.every(t => t.alliance && t.alliance === alive[0].alliance);
      for (const al of [...gameState.alliances]) {
        const m = members(al);
        if (m.length > 3 && !stalemate) continue;
        for (const t of m) {
          const chance = A.betrayChance * dt * (stalemate ? 12 : 1) * (1 + 0.15 * (NPC.stat(t, 'strength') - 5)) * (1 - 0.12 * (NPC.stat(t, 'charm') - 5));
          if (t.action !== 'fighting' && Math.random() < chance) { betray(t); break; }
        }
      }
    }
    // sharing supplies
    for (const al of gameState.alliances) {
      if (Math.random() > A.shareChance * dt) continue;
      const m = members(al), giver = m.find(t => t.inventory.length >= 2), taker = m.find(t => !t.inventory.length);
      if (giver && taker && giver !== taker) { const item = giver.inventory.pop(); NPC.giveItem(taker, item); Feed.push('share', { A: giver, B: taker, item }); }
    }
  }
  function friendly(t) { return !['fighting', 'fleeing', 'tangled', 'stumbling'].includes(t.action) && t.fightCooldown <= 0; }

  /* longest-surviving alliance for the recap */
  function longest() {
    const all = gameState.alliances.map(a => ({ ...a, dur: gameState.elapsed - a.formedAt })).concat(gameState.endedAlliances.map(a => ({ ...a, dur: a.endedAt - a.formedAt })));
    if (!all.length) return null;
    return all.sort((a, b) => b.dur - a.dur)[0];
  }

  return { byId, members, allies, leaderOf, list, form, leave, betray, rumor, onGift, onEliminated, update, longest };
})();
