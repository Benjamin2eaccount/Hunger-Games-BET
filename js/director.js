/* ============================================================
   director.js — the AI Head Gamemaker. The Games run by
   themselves: it keeps an event queue topped up, calls feasts,
   closes the arena for the finale, runs the night blackout
   modifier and tracks the Capitol broadcast viewer count.
   ============================================================ */
const Director = (() => {
  const D = CONFIG.DIRECTOR;

  function finaleThreshold() { return modOn('fastFinale') ? D.fastFinaleThreshold : CONFIG.FINALE_THRESHOLD; }
  function wallSpeedMult() { return modOn('fastFinale') ? D.fastWallMult : 1; }

  function update(dt) {
    const s = gameState, d = s.director;
    if (dt > 0) s.viewers += (D.viewersBase - s.viewers) * D.viewersDecayPerMin * dt;
    if (!Phases.running() || dt <= 0) return;
    const upcoming = s.scheduled.filter(q => q.source === 'director' && !q.special);
    if (upcoming.length < D.queueSize && s.elapsed >= d.nextEventAt) {
      const type = Util.pick(Events.available());
      const lead = Util.randRange(D.eventLeadMin) + upcoming.length * 35;
      Events.schedule(type, Util.randInt(1, 12), Util.randInt(D.eventDuration[0], D.eventDuration[1]), lead, 'director');
      d.nextEventAt = s.elapsed + Util.randRange(D.eventGapMin) / Math.max(1, D.queueSize - upcoming.length);
    }
    if (s.time.day >= D.feastFromDay && d.feastDay !== s.time.day && !s.feast && hourNow() > 11 && hourNow() < 17 && Math.random() < dt * 0.02) {
      d.feastDay = s.time.day; Events.scheduleSpecial('feast', Util.randInt(20, 60));
    }
    if (!d.finaleQueued && !s.wall && aliveTributes().length <= finaleThreshold()) { d.finaleQueued = true; Events.scheduleSpecial('finale', D.finaleLeadMin); }
    if (modOn('nightBlackout') && d.blackoutDay !== s.time.day && hourNow() >= D.blackoutHour) { d.blackoutDay = s.time.day; Events.trigger('blackout', null, D.blackoutMinutes, 'the Gamemakers'); }
  }

  function fireSpecial(kind) {
    if (kind === 'feast') { if (!Phases.callFeast(true)) gameState.director.feastDay = 0; }
    else if (kind === 'finale') { if (!Phases.closeArena(true)) gameState.director.finaleQueued = false; }
  }

  function onDrama(kind) { gameState.viewers += Util.randRange(kind === 'elimination' ? D.viewersPerElimination : D.viewersPerEvent); }
  function viewersText() { const v = gameState.viewers; return v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.round(v / 1000) + 'K'; }

  /* the queue for the Arena screen: upcoming scheduled items with an ETA and clock time */
  function queue() {
    return gameState.scheduled.map(q => {
      const at = gameState.time.minute + q.startsIn;
      const label = q.special ? (q.type === 'feast' ? 'Feast at the Cornucopia' : 'Arena closes — finale') : Events.def(q.type).label + (q.sector ? ' · Sector ' + q.sector : '');
      const icon = q.special ? (q.type === 'feast' ? '🍗' : '🔥') : Events.def(q.type).icon;
      return { id: q.id, icon, label, eta: q.startsIn, clock: clockString(at), source: q.source, special: !!q.special };
    });
  }

  return { update, fireSpecial, onDrama, viewersText, queue, finaleThreshold, wallSpeedMult };
})();
