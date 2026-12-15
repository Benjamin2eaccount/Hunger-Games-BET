/* ============================================================
   gifts.js — sponsor parachutes. Anonymous Capitol sponsors drop
   free parachutes now and then (more with "double sponsors"),
   and every player can buy gifts for their OWN favourite only
   (prices in CONFIG.GIFTS). Guests pay locally and ask the host
   to launch the parachute; everyone sees it fall.
   ============================================================ */
const Gifts = (() => {
  const G = CONFIG.GIFTS;

  function initBudgets() { gameState.nextAutoGift = Util.randRange(CONFIG.SPONSORS.autoEveryMin); }

  /* how much sponsors like a tribute: Charm + a decaying boost from recent heroics */
  function sponsorScore(t) { return Math.max(0.2, 1 + 0.35 * (NPC.stat(t, 'charm') - 5) + (t.sponsorBoost || 0)); }
  function leaderboard(n) { return aliveTributes().map(t => ({ t, score: sponsorScore(t) })).sort((a, b) => b.score - a.score).slice(0, n || 6); }

  function update(dt, real) {
    for (const t of gameState.tributes) if (t.sponsorBoost > 0) t.sponsorBoost = Math.max(0, t.sponsorBoost - CONFIG.SPONSOR_RECENT_DECAY * dt);
    // anonymous Capitol sponsors
    gameState.nextAutoGift -= dt * (modOn('doubleSponsors') ? 2 : 1);
    if (gameState.nextAutoGift <= 0) {
      gameState.nextAutoGift = Util.randRange(CONFIG.SPONSORS.autoEveryMin);
      const alive = aliveTributes();
      if (alive.length) {
        const weighted = alive.map(t => ({ t, w: sponsorScore(t) * (1 + (100 - t.health) / 40) }));
        let total = weighted.reduce((s, w) => s + w.w, 0), roll = Math.random() * total, pick = alive[0];
        for (const w of weighted) { roll -= w.w; if (roll <= 0) { pick = w.t; break; } }
        const gift = pick.health < 50 ? Util.pick(['medicine', 'burncream']) : pick.thirst > 50 ? 'water' : pick.hunger > 50 ? 'bread' : Util.pick(Object.keys(G));
        send(pick.id, gift, 'Capitol sponsors');
      }
    }
    // parachutes float down in real time
    for (let i = gameState.parachutes.length - 1; i >= 0; i--) {
      const p = gameState.parachutes[i], t = tributeById(p.tributeId);
      p.progress += real / CONFIG.PARACHUTE_FALL_S;
      if (t) { p.tx = t.x; p.ty = t.y; }
      if (p.progress >= 1) { gameState.parachutes.splice(i, 1); land(p); }
    }
  }

  /* launch a parachute (payment is handled by the caller) */
  function send(tributeId, giftKey, source) {
    const t = tributeById(tributeId), def = G[giftKey];
    if (!t || !def) return false;
    if (t.status !== 'alive') { UI.flashNote(`${t.name} has already been eliminated.`); return false; }
    gameState.parachutes.push({ id: nextId(), tributeId: t.id, gift: giftKey, progress: 0, tx: t.x, ty: t.y, sway: Math.random() * TAU, source: source || 'you' });
    logEvent(`Silver parachute launched: ${def.label} for ${t.name} (${source || 'you'})`, 'gift');
    Sound.chime();
    UI.markDirty('gifts');
    return true;
  }

  function land(p) {
    const t = tributeById(p.tributeId), def = G[p.gift];
    if (!t || t.status !== 'alive') { logEvent(`A parachute with ${def.label} landed, but the tribute was already eliminated`, 'gift'); return; }
    if (def.health) t.health = Util.clamp(t.health + def.health, 0, 100);
    if (def.hunger) t.hunger = Util.clamp(t.hunger + def.hunger, 0, 100);
    if (p.gift === 'water') t.thirst = Util.clamp(t.thirst - 60, 0, 100);
    if (def.item) t.inventory.push(def.item); else t.inventory.push(def.label.toLowerCase());
    if (t.inventory.length > 6) t.inventory.shift();
    t.giftsReceived = (t.giftsReceived || 0) + 1; t.celebrateT = 1.4;
    Effects.sparkle(t.x, t.y, '#ffd36b');
    Effects.text(t.x, t.y, def.icon + ' ' + def.label, '#ffd36b');
    Sound.sparkle();
    logEvent(`${t.name} received ${def.label}${def.health ? ' (+' + def.health + ' health)' : ''}`, 'gift');
    Feed.push('gift', { A: t, item: def.label.toLowerCase(), x: t.x, y: t.y, source: p.source });
    Alliances.onGift(t);
  }

  function draw(ctx, nowS) {
    for (const p of gameState.parachutes) {
      const ease = 1 - Math.pow(1 - p.progress, 2);
      const wx = p.tx + Math.sin(nowS * 2 + p.sway) * 25 * (1 - p.progress), wy = p.ty - CONFIG.PARACHUTE_DROP_HEIGHT * (1 - ease);
      const [sx, sy] = Camera.toScreen(wx, wy), s = Math.max(10, Camera.s(26));
      ctx.save(); ctx.translate(Math.round(sx), Math.round(sy));
      ctx.fillStyle = '#1d2330'; ctx.beginPath(); ctx.arc(0, -s * 0.2, s + 2, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e4e8f2'; ctx.beginPath(); ctx.arc(0, -s * 0.2, s, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b9b9c2'; for (let i = -1; i <= 1; i += 2) ctx.fillRect(i * s * 0.4 - 2, -s * 1.1, 4, s * 0.9);
      ctx.strokeStyle = '#1d2330'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-s, -s * 0.2); ctx.lineTo(0, s * 0.8); ctx.moveTo(s, -s * 0.2); ctx.lineTo(0, s * 0.8); ctx.stroke();
      ctx.fillStyle = '#1d2330'; ctx.fillRect(-s * 0.32, s * 0.58, s * 0.64, s * 0.54);
      ctx.fillStyle = '#d9dee8'; ctx.fillRect(-s * 0.3, s * 0.6, s * 0.6, s * 0.5);
      ctx.font = Math.round(s * 0.45) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(G[p.gift].icon, 0, s * 0.86);
      ctx.restore();
    }
  }

  /* ---- player sponsoring: only your own favourite ---- */
  function myFavourite() { return gameState.favourite ? gameState.tributes.find(t => t.slotKey === gameState.favourite) || null : null; }
  function canSponsor(giftKey) {
    const def = G[giftKey], t = myFavourite();
    if (!def || !CONFIG.SPONSOR_GIFTS.includes(giftKey)) return { ok: false, reason: 'Unknown gift' };
    if (!t) return { ok: false, reason: 'Pick a favourite tribute in the lobby to sponsor someone' };
    if (!Phases.running()) return { ok: false, reason: 'Gifts open once the Games start' };
    if (t.status !== 'alive') return { ok: false, reason: `${t.name} has been eliminated` };
    if (!Room.toggle('gifts')) return { ok: false, reason: 'The host turned sponsor gifts off' };
    if (Room.banned('gifts')) return { ok: false, reason: 'The host switched gifts off for you' };
    if (gameState.wallet < def.cost) return { ok: false, reason: 'Not enough coins', poor: true };
    if (Room.isGuest() && !Room.connected()) return { ok: false, reason: 'Not connected to the host' };
    return { ok: true, t, def };
  }
  function sponsor(giftKey) {
    const c = canSponsor(giftKey);
    if (!c.ok) { UI.toast(c.reason, 'bad'); Sound.deny(); return false; }
    if (!Betting.spend(c.def.cost, 'gift')) return false;
    gameState.stats.giftsApproved++;
    if (Room.isGuest()) { Room.sendGift(c.t.slotKey, giftKey); UI.toast(`${c.def.icon} ${c.def.label} is on its way to ${c.t.name}`, 'good'); Sound.chime(); }
    else send(c.t.id, giftKey, gameState.playerName || 'you');
    Room.onLocalChange(); UI.markDirty('gifts');
    return true;
  }
  /* host: a guest paid for a gift */
  function fromGuest(m) {
    if (!Room.toggle('gifts')) return;
    const t = gameState.tributes.find(x => x.slotKey === m.slotKey), def = G[m.gift];
    if (!t || !def || !CONFIG.SPONSOR_GIFTS.includes(m.gift) || !Phases.running()) return;
    send(t.id, m.gift, m.muted ? 'a Capitol sponsor' : (m.from || 'a guest'));
  }

  return { initBudgets, update, send, draw, sponsorScore, leaderboard, myFavourite, canSponsor, sponsor, fromGuest };
})();
