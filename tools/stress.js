/* ============================================================
   tools/stress.js — headless-ish stress harness. Not loaded by
   index.html. Paste into the HOST tab's console (or eval it):
     eval(await (await fetch('/tools/stress.js')).text());
     Stress.run(20, 3)         // 20 Games × 3 in-game days
   It drives Game.step() with 0.1 s frames at 8×, renders every
   screen now and then, places random bets, swaps cameras, and
   collects console.error / window.onerror / unhandled rejections.
   Result lands in window.__stress (and is returned by run()).
   ============================================================ */
window.Stress = (() => {
  const errors = [];
  const oe = console.error;
  console.error = (...a) => { errors.push(a.map(x => (x && x.stack) || String(x)).join(' ')); oe.apply(console, a); };
  window.addEventListener('error', e => errors.push('window.onerror: ' + (e.message || e)));
  window.addEventListener('unhandledrejection', e => errors.push('unhandledrejection: ' + (e.reason && e.reason.stack || e.reason)));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const SCREENS = ['arena', 'cameras', 'betting', 'feed', 'tributes', 'settings'];

  function randomBet() {
    const alive = aliveTributes(); if (!alive.length || !Phases.running()) return;
    const t = Util.pick(alive), types = ['win', 'top3', 'day', 'nextElim', 'hazard', 'feast'];
    const type = Util.pick(types);
    if (type === 'alliance' && !t.alliance) return;
    Betting.place(type, t.slotKey, Util.pick([10, 50, 100]), Betting.odds(type, t), `${t.name} ${type}`, {});
    if (Math.random() < 0.3) { const w = Util.pick(['bow', 'sword', 'knife', 'none']); Betting.place('nextElimWeapon', null, 20, Betting.odds('nextElimWeapon', null, { weapon: w }), 'weapon ' + w, { weapon: w }); }
    if (Math.random() < 0.3) { const a = Util.randInt(1, 12), b = Util.randInt(1, 12); if (a !== b && Betting.districtAlive(a).length && Betting.districtAlive(b).length) Betting.place('rivalry', null, 20, Betting.odds('rivalry', null, { a, b }), `D${a} > D${b}`, { a, b }); }
    const f = Betting.liveFight(); if (f) { const p = tributeById(f.a); if (p) Betting.place('duel', p.slotKey, 20, Betting.odds('duel', p, { fight: f }), 'duel ' + p.name, { fightId: f.id }); }
    if (Math.random() < 0.2 && alive.length > 2) { const legs = alive.slice(0, 2).map(x => ({ type: 'day', slotKey: x.slotKey, odds: Betting.odds('day', x), label: x.name + ' day' })); Betting.placeParlay(legs, 20); }
  }
  function randomCamera() {
    const alive = aliveTributes(); if (!alive.length) return;
    const t = Util.pick(alive);
    if (gameState.followed.length < CONFIG.MAX_FOLLOW && Math.random() < 0.6) Cameras.add(t.slotKey);
    else if (gameState.followed.length > 1) Cameras.remove(Util.randInt(0, gameState.followed.length - 1));
    if (Math.random() < 0.3 && gameState.followed.length) Cameras.swap(0, t.slotKey);
  }

  async function run(games = 20, days = 3, opts = {}) {
    const frame = opts.frame || 0.1, speed = opts.speed || 8;
    const out = { games: [], errors, started: Date.now() };
    window.__stress = out; out.running = true;
    for (let g = 0; g < games; g++) {
      Game.reset('Stress run ' + (g + 1), true);
      gameState.countdown.t = 0.05;
      Game.setSpeed(speed);
      UI.setScreen(SCREENS[g % SCREENS.length]);
      const startDay = gameState.time.day, t0 = performance.now();
      let frames = 0, lastDay = startDay, lastBet = 0, lastCam = 0, lastRender = 0;
      while (gameState.time.day < startDay + days && gameState.stage !== 'victory' && frames < 200000) {
        Game.nowS += frame;
        Game.step(frame);
        Replay.tick(Game.nowS, frame);
        NPC.updateVisual(frame);
        UI.tick(frame);
        if (frames - lastRender >= 5) { lastRender = frames; try { MapRenderer.render(Game.nowS); Cameras.render(Game.nowS, frame); } catch (e) { errors.push('render: ' + (e.stack || e)); } }
        if (gameState.elapsed - lastBet > 40) { lastBet = gameState.elapsed; randomBet(); }
        if (gameState.elapsed - lastCam > 150) { lastCam = gameState.elapsed; randomCamera(); if (Math.random() < 0.3) UI.setScreen(Util.pick(SCREENS)); }
        if (gameState.time.day !== lastDay) { lastDay = gameState.time.day; await sleep(0); }
        frames++;
        if (frames % 400 === 0) await sleep(0);
      }
      out.games.push({ game: g + 1, frames, ms: Math.round(performance.now() - t0), days: gameState.time.day - startDay, stage: gameState.stage, alive: aliveTributes().length, cannons: gameState.cannons, events: gameState.stats.eventsTriggered, clips: gameState.clips.length, bets: gameState.betHistory.length, wallet: gameState.wallet, feed: gameState.feed.length, errorsSoFar: errors.length });
      await sleep(20);
    }
    out.running = false; out.ms = Date.now() - out.started;
    out.summary = { games: out.games.length, errors: errors.length, victories: out.games.filter(x => x.stage === 'victory').length, avgCannons: +(out.games.reduce((s, x) => s + x.cannons, 0) / out.games.length).toFixed(1), avgEvents: +(out.games.reduce((s, x) => s + x.events, 0) / out.games.length).toFixed(1), totalFrames: out.games.reduce((s, x) => s + x.frames, 0), ms: out.ms };
    return out;
  }
  return { run, errors };
})();
