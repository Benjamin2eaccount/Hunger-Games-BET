/* ============================================================
   betting.js — Capitol coins: wallet, live odds for ten bet
   types (incl. live duel props), parlays, all-in, daily bonus,
   resolution hooks fed by the simulation, hot bets, profit
   history and the local leaderboard. Bets reference tributes by
   slotKey ('D3F') so they survive a cast regeneration.
   ============================================================ */
const Betting = (() => {
  const B = CONFIG.BETTING;

  /* ---- wallet ---- */
  function wallet() { return gameState.wallet; }
  function canAfford(n) { return gameState.wallet >= n; }
  function spend(n, why) {
    if (!canAfford(n)) { UI.toast(`Not enough coins — ${n} needed, ${gameState.wallet} left`, 'bad'); Sound.deny(); return false; }
    gameState.wallet -= n; gameState.coinsSpent += n;
    UI.walletPulse(-n, why);
    return true;
  }
  function earn(n, why) { gameState.wallet += n; UI.walletPulse(n, why); }

  /* ---- odds (decimal, e.g. ×12.5) ---- */
  function wbonus(t) { return 1 + ((CONFIG.WEAPONS[NPC.weaponOf(t)] || {}).bonus || 0); }
  function ranged(t) { const w = CONFIG.WEAPONS[NPC.weaponOf(t)]; return !!(w && w.kind === 'ranged'); }
  function strength(t) { return (t.health / 100) * NPC.statF(t, 'strength', 0.1) * NPC.statF(t, 'survival', 0.05) * NPC.statF(t, 'stealth', 0.05) * NPC.statF(t, 'speed', 0.03) * NPC.statF(t, 'luck', 0.03) * (ranged(t) ? NPC.statF(t, 'aim', 0.06) : 1) * NPC.moraleF(t, 0.9, 0.2) * (1 + 0.08 * Alliances.allies(t).length) * wbonus(t); }
  function aggression(t) { return NPC.statF(t, 'strength', 0.12) * (ranged(t) ? NPC.statF(t, 'aim', 0.08) : 1) * NPC.statF(t, 'luck', 0.03) * wbonus(t) * (t.health / 100) * (gameState.stage === 'bloodbath' || gameState.feast ? 1.2 : 1); }
  function winProb(t, pool) { pool = pool || aliveTributes(); const total = pool.reduce((s, x) => s + strength(x), 0); return total > 0 ? strength(t) / total : 0; }
  function districtAlive(d) { return aliveTributes().filter(t => t.district === d); }
  function prob(type, t, extra) {
    const alive = aliveTributes();
    switch (type) {
      case 'win': return winProb(t, extra && extra.pool);
      case 'top3': { if (alive.length <= 3) return 0.98; return Util.clamp(winProb(t) * 3 * 0.9, 0.04, 0.9); }
      case 'day': { let risk = (100 - t.health) / 160 + (NPC.nearHazard(t) ? 0.25 : 0) + (gameState.stage === 'bloodbath' ? 0.15 : 0) + (gameState.wall ? 0.2 : 0) + (t.thirst > 70 || t.hunger > 70 ? 0.1 : 0); return Util.clamp(1 - risk - 0.05, 0.15, 0.95); }
      case 'nextElim': { const total = alive.reduce((s, x) => s + aggression(x), 0); return total > 0 ? aggression(t) / total * 0.8 : 0; }
      case 'nextElimWeapon': { const w = extra && extra.weapon; const total = alive.reduce((s, x) => s + aggression(x), 0); const share = alive.filter(x => (NPC.weaponOf(x) || 'none') === w).reduce((s, x) => s + aggression(x), 0); return total > 0 ? Util.clamp(share / total * 0.85, 0.02, 0.9) : 0; }
      case 'alliance': { const al = t.alliance ? Alliances.byId(t.alliance) : null; if (!al) return 0; const n = Alliances.members(al).length; return Util.clamp(0.9 - 0.08 * n - (alive.length <= CONFIG.ALLIANCE.betrayMaxAlive ? 0.3 : 0) - (gameState.wall ? 0.2 : 0), 0.15, 0.9); }
      case 'feast': { const d = Geo.cornDist(t.x, t.y), base = 1 / Math.max(1, alive.length); return Util.clamp(base * (d < 300 ? 3 : d < 600 ? 1.5 : 1) * (t.energy / 100 + 0.5), 0.02, 0.6); }
      case 'rivalry': { const A = districtAlive(extra.a), Bd = districtAlive(extra.b); if (!A.length) return 0; if (!Bd.length) return 1; const sa = A.reduce((s, x) => s + strength(x), 0), sb = Bd.reduce((s, x) => s + strength(x), 0); return Util.clamp(sa / (sa + sb), 0.08, 0.92); }
      case 'hazard': { let risk = 0.15 + (t.health < 50 ? 0.15 : 0) + 0.02 * (5 - NPC.stat(t, 'stealth')) + 0.02 * (5 - NPC.stat(t, 'survival')) + 0.015 * (5 - NPC.stat(t, 'speed')) + 0.01 * (5 - NPC.stat(t, 'swimming')); return Util.clamp(1 - risk, 0.3, 0.92); }
      case 'duel': { const f = extra && extra.fight; if (!f) return 0; const a = tributeById(f.a), b = tributeById(f.b); if (!a || !b) return 0; const sa = strength(a) * (f.bonus > 1 && f.a === a.id ? 1.2 : 1), sb = strength(b); const me = t.id === a.id ? sa : sb; return Util.clamp(me / (sa + sb), 0.1, 0.9); }
      default: return 0;
    }
  }
  function odds(type, t, extra) {
    const p = prob(type, t, extra), [lo, hi] = B.types[type].odds, boost = type === 'duel' ? B.duelBoost : 1;
    if (p <= 0) return hi;
    return Util.clamp(Math.round(B.edge * boost / p * 10) / 10, lo, hi);
  }
  function slotAsTribute(slot) { return { name: slot.name, district: slot.district, slotKey: 'D' + slot.district + slot.gender, stats: slot.stats, health: 100, energy: 100, thirst: 0, hunger: 0, morale: 50, inventory: [], alliance: null, status: 'alive', x: 0, y: 0 }; }
  function setupPool() { return Cast.data.slots.map(slotAsTribute); }

  /* ---- placing ---- */
  function allowed() {
    if (!Room.toggle('betting')) { UI.toast('The host turned betting off', 'bad'); Sound.deny(); return false; }
    if (Room.banned('betting')) { UI.toast('The host switched betting off for you', 'bad'); Sound.deny(); return false; }
    return true;
  }
  function place(type, slotKey, stake, oddsNow, label, extra) {
    stake = Math.round(Number(stake) || 0);
    if (!B.types[type]) return false;
    if (!allowed()) return false;
    if (stake < B.minStake || stake > B.maxStake) { UI.toast(`Stake must be between ${B.minStake} and ${B.maxStake} coins`, 'bad'); return false; }
    if (!spend(stake, 'bet')) return false;
    const bet = { id: nextId(), type, slotKey, stake, odds: oddsNow, label, placedDay: gameState.time.day, placedMinute: gameState.time.minute, status: 'open', ...(extra || {}) };
    gameState.bets.push(bet); gameState.coinsWagered += stake;
    logEvent(`You bet ${stake} coins: ${label} (×${oddsNow})`, 'gift');
    UI.toast(`Bet placed — ${label} ×${oddsNow} (${stake} ◆)`, 'info');
    Sound.click(); UI.markDirty('bets');
    Room.onLocalChange();
    return bet;
  }
  /* parlay: 2–3 legs, odds multiply, every leg must win */
  function placeParlay(legs, stake) {
    stake = Math.round(Number(stake) || 0);
    if (!allowed()) return false;
    if (legs.length < 2 || legs.length > B.parlayMax) { UI.toast(`A parlay needs ${2}–${B.parlayMax} legs`, 'bad'); return false; }
    if (stake < B.minStake || stake > B.maxStake) { UI.toast(`Stake must be between ${B.minStake} and ${B.maxStake} coins`, 'bad'); return false; }
    if (!spend(stake, 'bet')) return false;
    const product = Math.round(legs.reduce((p, l) => p * l.odds, 1) * 10) / 10;
    const parlay = { id: nextId(), type: 'parlay', stake, odds: product, label: 'Parlay: ' + legs.map(l => l.label).join(' + '), placedDay: gameState.time.day, placedMinute: gameState.time.minute, status: 'open', legs: [] };
    for (const l of legs) { const leg = { id: nextId(), ...l, stake: 0, parlayId: parlay.id, status: 'open', placedDay: gameState.time.day, placedMinute: gameState.time.minute }; gameState.bets.push(leg); parlay.legs.push(leg.id); }
    gameState.bets.push(parlay); gameState.coinsWagered += stake;
    logEvent(`You placed a parlay (${legs.length} legs, ×${product}) for ${stake} coins`, 'gift');
    UI.toast(`Parlay placed — ×${product} (${stake} ◆)`, 'info');
    Sound.click(); UI.markDirty('bets');
    Room.onLocalChange();
    return parlay;
  }
  function tributeOf(bet) { return gameState.tributes.find(t => t.slotKey === bet.slotKey) || null; }
  function openBets() { return gameState.bets.filter(b => b.status === 'open' && !b.parlayId); }
  function openLegs() { return gameState.bets.filter(b => b.status === 'open' && b.type !== 'parlay'); }
  function betsOn(t) { return gameState.bets.filter(b => b.slotKey === t.slotKey && !b.parlayId).concat(gameState.betHistory.filter(b => b.slotKey === t.slotKey && !b.parlayId)); }

  /* ---- resolution ---- */
  function resolve(bet, won, note) {
    if (bet.status !== 'open') return;
    bet.status = won === 'void' ? 'void' : won ? 'won' : 'lost'; bet.resolvedDay = gameState.time.day; bet.resolvedMinute = gameState.time.minute; bet.note = note || '';
    const i = gameState.bets.indexOf(bet); if (i >= 0) gameState.bets.splice(i, 1);
    if (bet.parlayId) { checkParlay(bet.parlayId); return; }
    gameState.betHistory.unshift(bet);
    if (bet.status === 'void') { bet.payout = bet.stake; earn(bet.stake, 'refund'); UI.toast(`Void — ${bet.label} (stake returned)`, 'info'); }
    else if (won) {
      bet.payout = Math.round(bet.stake * bet.odds);
      earn(bet.payout, 'win'); gameState.coinsWon += bet.payout - bet.stake;
      UI.toast(`+${bet.payout} ◆ WON — ${bet.label}`, 'good'); Sound.fanfare();
      logEvent(`Bet won: ${bet.label} pays ${bet.payout} coins`, 'gift');
    } else { bet.payout = 0; gameState.coinsWon -= bet.stake; UI.toast(`Lost — ${bet.label}${note ? ' (' + note + ')' : ''}`, 'bad'); logEvent(`Bet lost: ${bet.label}`, 'gift'); }
    bet.netAfter = gameState.wallet - CONFIG.START_COINS;
    UI.markDirty('bets');
    Room.onLocalChange();
  }
  function checkParlay(parlayId) {
    const parlay = gameState.bets.find(b => b.id === parlayId); if (!parlay) return;
    const legs = parlay.legs.map(id => gameState.bets.find(b => b.id === id) || gameState.betHistory.find(b => b.id === id) || findResolvedLeg(id));
    if (legs.some(l => l && l.status === 'lost')) resolve(parlay, false, 'a leg lost');
    else if (legs.every(l => l && l.status === 'won')) resolve(parlay, true);
    else if (legs.every(l => l && l.status !== 'open') && legs.some(l => l.status === 'void')) { const alive = legs.filter(l => l.status === 'won'); if (alive.length >= 2) { parlay.odds = Math.round(alive.reduce((p, l) => p * l.odds, 1) * 10) / 10; resolve(parlay, true, 'void leg dropped'); } else resolve(parlay, 'void', 'too many void legs'); }
  }
  const resolvedLegs = new Map();
  function findResolvedLeg(id) { return resolvedLegs.get(id) || null; }
  const _resolve = resolve;
  function resolveLeg(bet, won, note) { if (bet.parlayId) { bet.status = won === 'void' ? 'void' : won ? 'won' : 'lost'; resolvedLegs.set(bet.id, bet); const i = gameState.bets.indexOf(bet); if (i >= 0) gameState.bets.splice(i, 1); checkParlay(bet.parlayId); } else _resolve(bet, won, note); }

  function onElimination(t, killer, aliveAfter) {
    Room.emit('elimination', { slot: t.slotKey, killer: killer ? killer.slotKey : null, weapon: t.lastWeapon || 'none' });
    const aliveNow = aliveAfter != null ? aliveAfter : aliveTributes().length;
    const weaponUsed = killer ? (t.lastWeapon || 'none') : null;
    for (const b of openLegs()) {
      if (b.type === 'nextElim') resolveLeg(b, !!killer && killer.slotKey === b.slotKey, killer ? killer.name + ' got it' : 'the arena got it');
      else if (b.type === 'nextElimWeapon') resolveLeg(b, !!killer && weaponUsed === b.weapon, killer ? 'it was ' + (weaponUsed === 'none' ? 'bare hands' : 'a ' + weaponUsed) : 'the arena got it');
      else if (b.type === 'duel' && b.fightId && killer && (t.slotKey === b.slotKey)) resolveLeg(b, false, t.name + ' went down');
      else if (b.slotKey === t.slotKey && ['win', 'day', 'hazard', 'feast'].includes(b.type)) resolveLeg(b, false, t.name + ' was eliminated');
      else if (b.slotKey === t.slotKey && b.type === 'top3') resolveLeg(b, aliveNow + 1 <= 3, aliveNow + 1 <= 3 ? 'finished top 3' : t.name + ' was eliminated');
      else if (b.type === 'rivalry') { const A = districtAlive(b.a), Bd = districtAlive(b.b); if (!A.length && Bd.length) resolveLeg(b, false, `District ${b.a} is out`); else if (!Bd.length && A.length) resolveLeg(b, true, `District ${b.b} is out`); else if (!A.length && !Bd.length) resolveLeg(b, t.district === b.b, 'both districts out'); }
    }
  }
  function onNewDay() {
    Room.emit('newDay');
    for (const b of openLegs()) if (b.type === 'day' && b.placedDay < gameState.time.day) { const t = tributeOf(b); resolveLeg(b, !!t && t.status === 'alive'); }
    if (B.dailyBonus) { const bonus = gameState.wallet < B.bustFloor ? Math.max(B.dailyBonus, B.bustFloor - gameState.wallet) : B.dailyBonus; earn(bonus, 'bonus'); UI.toast(`+${bonus} ◆ daily stipend from the Capitol`, 'good'); }
  }
  function onNightfall() {
    Room.emit('nightfall');
    for (const b of openLegs()) if (b.type === 'alliance') { const t = tributeOf(b); const al = t && t.alliance ? Alliances.byId(t.alliance) : null; resolveLeg(b, !!al && Alliances.members(al).length >= 2 && al.id === b.allianceId, al ? '' : 'the alliance broke up'); }
  }
  function update() { for (const b of openLegs()) if (b.type === 'alliance') { const t = tributeOf(b); if (!t || t.alliance !== b.allianceId) resolveLeg(b, false, 'the alliance broke up'); } }
  function onEventStart(ev) { Room.emit('eventStart', { id: ev.id, type: ev.type }); for (const b of openLegs()) if (b.type === 'hazard' && !b.eventId) { b.eventId = ev.id; b.label = `${(tributeOf(b) || {}).name || '?'} survives the ${Events.def(ev.type).label.toLowerCase()}`; } UI.markDirty('bets'); }
  function onEventEnd(ev) { Room.emit('eventEnd', { id: ev.id }); for (const b of openLegs()) if (b.type === 'hazard' && b.eventId === ev.id) { const t = tributeOf(b); resolveLeg(b, !!t && t.status === 'alive'); } }
  function onFeastStart() { Room.emit('feastStart'); gameState.feastRace = { first: null }; }
  function onFeastArrival(t) {
    if (!gameState.feastRace || gameState.feastRace.first) return;
    gameState.feastRace.first = t.slotKey;
    Room.emit('feastArrival', { slot: t.slotKey });
    for (const b of openLegs()) if (b.type === 'feast') resolveLeg(b, b.slotKey === t.slotKey, t.name + ' got there first');
    if (!Room.isGuest()) Feed.push('feast_first', { A: t, x: t.x, y: t.y });
  }
  /* live duel prop: open for a few real seconds after a fight starts */
  function onFightStart(f, a, b) { f.propOpenUntil = Game.nowS + B.duelWindowS; gameState.liveFight = f.id; Room.emit('fightStart', { fightId: f.id, a: a.slotKey, b: b.slotKey, bonus: f.bonus }); UI.markDirty('bets'); }
  function onFightEnd(f, winner, loser) {
    Room.emit('fightEnd', { fightId: f.id, winner: winner ? winner.slotKey : null, loser: loser ? loser.slotKey : null });
    for (const b of openLegs()) if (b.type === 'duel' && b.fightId === f.id) resolveLeg(b, winner ? winner.slotKey === b.slotKey : 'void', winner ? winner.name + ' won the duel' : 'no result');
    if (gameState.liveFight === f.id) gameState.liveFight = null;
    UI.markDirty('bets');
  }
  function liveFight() { const f = gameState.fights.find(x => x.id === gameState.liveFight); return f && f.propOpenUntil > Game.nowS ? f : null; }
  function onVictory(winner) {
    Room.emit('victory', { slot: winner ? winner.slotKey : null });
    for (const b of openLegs()) {
      if (b.type === 'win') resolveLeg(b, !!winner && winner.slotKey === b.slotKey);
      else if (b.type === 'top3') resolveLeg(b, !!winner && winner.slotKey === b.slotKey);
      else if (b.type === 'day') { const t = tributeOf(b); resolveLeg(b, !!t && t.status === 'alive'); }
      else if (['feast', 'hazard', 'duel', 'rivalry'].includes(b.type)) resolveLeg(b, 'void', 'the Games ended first');
      else resolveLeg(b, false, 'the Games ended');
    }
    for (const b of gameState.bets.filter(x => x.type === 'parlay' && x.status === 'open')) checkParlay(b.id);
    recordResult();
  }

  /* ---- hot bets for the Arena screen ---- */
  function hotBets() {
    const alive = aliveTributes(), out = [];
    if (!alive.length) return out;
    const f = liveFight();
    if (f) { const a = tributeById(f.a), b = tributeById(f.b); if (a && b) { const pick = odds('duel', a, { fight: f }) <= odds('duel', b, { fight: f }) ? a : b; out.push({ type: 'duel', t: pick, odds: odds('duel', pick, { fight: f }), label: `${pick.name} wins the duel`, live: true, extra: { fightId: f.id } }); } }
    const fav = [...alive].sort((a, b) => odds('win', a) - odds('win', b))[0];
    out.push({ type: 'win', t: fav, odds: odds('win', fav), label: `${fav.name} wins the Games` });
    const hunter = [...alive].sort((a, b) => odds('nextElim', a) - odds('nextElim', b))[0];
    out.push({ type: 'nextElim', t: hunter, odds: odds('nextElim', hunter), label: `${hunter.name} gets the next elimination` });
    if (out.length < 3) { const risky = [...alive].sort((a, b) => odds('day', b) - odds('day', a))[0]; out.push({ type: 'day', t: risky, odds: odds('day', risky), label: `${risky.name} survives Day ${gameState.time.day}` }); }
    return out.slice(0, 3);
  }

  /* ---- stats ---- */
  function summary() {
    const hist = gameState.betHistory, won = hist.filter(b => b.status === 'won');
    const best = [...won].sort((a, b) => b.payout - a.payout)[0] || null;
    return { net: gameState.wallet - CONFIG.START_COINS, won: won.length, lost: hist.filter(b => b.status === 'lost').length, best, balance: gameState.wallet, wagered: gameState.coinsWagered, spent: gameState.coinsSpent };
  }
  function profitSeries() { return [...gameState.betHistory].reverse().map(b => b.netAfter == null ? 0 : b.netAfter); }

  /* ---- local leaderboard ---- */
  function loadBoard() { try { return JSON.parse(localStorage.getItem(CONFIG.LEADERBOARD_KEY)) || []; } catch (e) { return []; } }
  function saveBoard(list) { try { localStorage.setItem(CONFIG.LEADERBOARD_KEY, JSON.stringify(list)); } catch (e) { /* ignore */ } }
  function recordResult() {
    Room.onLocalChange();
    const name = (gameState.playerName || '').trim() || 'Anonymous viewer';
    const list = loadBoard();
    list.push({ name, net: gameState.wallet - CONFIG.START_COINS, balance: gameState.wallet, day: gameState.time.day, at: Date.now() });
    list.sort((a, b) => b.net - a.net);
    saveBoard(list.slice(0, 50));
  }
  function board() { return loadBoard().slice(0, CONFIG.LEADERBOARD_SIZE); }
  function myRank() { const list = loadBoard(), net = gameState.wallet - CONFIG.START_COINS; return list.filter(e => e.net > net).length + 1; }
  function clearBoard() { saveBoard([]); }

  return { wallet, canAfford, spend, earn, allowed, prob, odds, winProb, slotAsTribute, setupPool, place, placeParlay, openBets, betsOn, tributeOf, onElimination, onNewDay, onNightfall, onVictory, onEventStart, onEventEnd, onFeastStart, onFeastArrival, onFightStart, onFightEnd, liveFight, hotBets, update, summary, profitSeries, board, myRank, clearBoard, districtAlive };
})();
