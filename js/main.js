/* ============================================================
   main.js — synthesized sound, the Game controller (home →
   lobby → countdown → phases → victory → lobby) and the rAF
   loop. The Games run by themselves on the host; every player
   watches, bets, sponsors their favourite and runs cameras.
   ============================================================ */

/* ---------- Web Audio: everything is synthesized ---------- */
const Sound = {
  ctx: null, master: null,
  unlock() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination); }
      catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  get on() { return !!this.ctx && this.ctx.state === 'running' && gameState && gameState.sound; },
  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.on) return;
    const c = this.ctx, t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05);
  },
  noise(dur, vol, freq, type, delay) {
    if (!this.on) return;
    const c = this.ctx, t0 = c.currentTime + (delay || 0), len = Math.ceil(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq || 800;
    const g = c.createGain(); g.gain.setValueAtTime(vol || 0.3, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t0);
  },
  cannon() { this.noise(0.9, 0.7, 180); this.tone(95, 1.0, 'sine', 0.6, 32); this.tone(50, 1.2, 'triangle', 0.4, 28); },
  boom() { this.noise(0.5, 0.6, 400); this.tone(140, 0.5, 'sine', 0.5, 40); },
  click() { this.tone(900, 0.04, 'square', 0.06); },
  beep() { this.tone(1200, 0.08, 'square', 0.12); },
  arm() { this.tone(600, 0.08, 'square', 0.12); this.tone(850, 0.1, 'square', 0.12, null, 0.1); },
  thunder() { this.noise(0.15, 0.6, 3000, 'highpass'); this.noise(1.4, 0.5, 350, 'lowpass', 0.05); this.tone(60, 1.2, 'sine', 0.35, 30, 0.05); },
  zap() { this.tone(1800, 0.3, 'sawtooth', 0.15, 200); this.noise(0.35, 0.2, 2500, 'bandpass'); },
  whoosh() { this.noise(0.6, 0.35, 900, 'bandpass'); },
  thud() { this.tone(130, 0.25, 'sine', 0.45, 40); this.noise(0.15, 0.3, 300); },
  rumble() { this.noise(2.4, 0.4, 140); this.tone(45, 2.2, 'sine', 0.3, 35); },
  chime() { [880, 1108, 1318].forEach((f, i) => this.tone(f, 0.35, 'sine', 0.18, null, i * 0.12)); },
  sparkle() { [1568, 1976, 2349].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, null, i * 0.07)); },
  ping() { this.tone(1046, 0.15, 'sine', 0.15); this.tone(1318, 0.25, 'sine', 0.15, null, 0.15); },
  deny() { this.tone(220, 0.25, 'square', 0.12, 170); },
  clash() { this.noise(0.12, 0.35, 2200, 'bandpass'); this.tone(320, 0.15, 'square', 0.12, 140); },
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.25, null, i * 0.16)); },
  gong() { this.tone(110, 2.2, 'sine', 0.5, 100); this.tone(165, 1.6, 'triangle', 0.2); this.tone(220, 1.2, 'sine', 0.15); this.noise(0.3, 0.3, 500); },
  anthem() { [392, 523, 659, 784, 659, 523, 587, 784].forEach((f, i) => { this.tone(f, 0.42, 'triangle', 0.16, null, i * 0.32); this.tone(f / 2, 0.42, 'sine', 0.1, null, i * 0.32); }); },
  eventStart(type) {
    switch (type) {
      case 'fire': this.noise(1.2, 0.3, 1800, 'bandpass'); this.tone(200, 0.6, 'sawtooth', 0.08, 120); break;
      case 'volcano': this.rumble(); this.boom(); break;
      case 'storm': this.thunder(); break;
      case 'flood': this.noise(1.6, 0.4, 700, 'lowpass'); this.whoosh(); break;
      case 'fog': this.tone(110, 1.4, 'sine', 0.25, 70); break;
      case 'swarm': for (let i = 0; i < 6; i++) this.tone(170 + i * 9, 0.25, 'sawtooth', 0.08, 190 + i * 7, i * 0.12); break;
      case 'mutts': this.tone(110, 0.7, 'sawtooth', 0.22, 55); this.noise(0.5, 0.2, 500); break;
      case 'blackout': this.tone(420, 1.1, 'square', 0.15, 40); break;
    }
  },
};

/* ---------- the Game controller ---------- */
const Game = {
  lastTs: 0, nowS: 0,

  init() {
    gameState = createInitialState(null);
    Cast.load();
    gameState.playerName = Cast.data.playerName; gameState.sound = Cast.data.sound !== false;
    this.applyToState();
    MapTexture.build();
    MapRenderer.init();
    Camera.init(document.getElementById('arena'));
    MapInput.init(document.getElementById('arena'));
    this.setupWorld();
    UI.init();
    Lobby.init();
    MapMaker.init();
    Home.init();
    Cameras.init();
    gameState.stage = 'setup';
    Home.show();
    Room.init().then(() => { Home.renderRelay(); if (Room.wanted()) Home.showJoin(Room.wanted()); });
    const onResize = () => { Camera.resize(); Cameras.layout(); };
    window.addEventListener('resize', onResize);
    if (window.ResizeObserver) new ResizeObserver(() => Camera.resize()).observe(document.getElementById('map-wrap'));
    document.addEventListener('keydown', e => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePause(); }
      else if (e.key === 'k' || e.key === 'K') UI.toggleKiosk();
      else if (e.key === 'Escape') UI.hideModals();
    });
    requestAnimationFrame(ts => this.loop(ts));
  },

  setupWorld() {
    gameState.tributes = NPC.generate(Cast.data.slots);
    Traps.create();
    Gifts.initBudgets();
  },

  /* arena, modifiers, favourite and default cameras from the profile / lobby */
  applyToState() {
    gameState.arena = Cast.arenaExists(Cast.data.arena) ? Cast.data.arena : CONFIG.DEFAULT_ARENA;
    Arenas.apply(gameState.arena);
    gameState.modifiers = { ...Cast.data.modifiers };
    gameState.playerName = Cast.data.playerName || '';
    gameState.favourite = Cast.data.favourite || null;
    Cast.applySettings();
  },
  defaultCameras() {
    const keys = Cast.allSlotKeys().filter(k => k !== gameState.favourite);
    const out = gameState.favourite ? [gameState.favourite] : [];
    while (out.length < CONFIG.FOLLOW_SLOTS && keys.length) out.push(keys.splice(Util.randInt(0, keys.length - 1), 1)[0]);
    gameState.followed = out;
    Cast.data.followed = out.slice();
  },

  /* host / solo: from the lobby → build the cast, tell the room, run the countdown */
  startGames() {
    if (!Lobby.isOpen() || Room.isGuest()) return;
    if (!Room.canStart()) { UI.toast('Wait for at least one other player, or allow solo play', 'bad'); return; }
    const picks = Lobby.picks();
    Cast.data.slots = Cast.buildSlots(picks);
    const me = Room.me(); Cast.data.favourite = me ? me.favourite : Cast.data.favourite;
    const settings = { ...Lobby.settings(), customArena: typeof Arenas !== 'undefined' ? Arenas.exportFor(Cast.data.arena) : null };
    if (!Room.start(Cast.data.slots, settings)) { UI.toast('Could not reach the relay — try again', 'bad'); return; }
    Cast.save();
    this.beginGames();
    logEvent(`The Reaping is complete. 24 tributes rise into the ${arenaDef().label} arena.`, 'system');
  },
  beginGames() {
    this.applyToState();
    this.defaultCameras();
    Lobby.hide(); Home.hide();
    gameState = createInitialState(gameState);
    this.applyToState(); this.defaultCameras();
    MapTexture.ensure();
    Camera.updateScale();
    this.setupWorld();
    Replay.reset();
    UI.onReset();
    Phases.startCountdown();
    UI.setScreen('arena');
    UI.renderAll();
    requestAnimationFrame(() => Camera.resize());
  },
  /* guest: the host started (or we rejoined running Games) */
  beginAsGuest(cast, rejoin) {
    if (Array.isArray(cast) && cast.length === CONFIG.TRIBUTE_COUNT) Cast.data.slots = cast.map(s => ({ ...s, stats: Cast.normalizeStats(s.stats) }));
    this.applyToState(); this.defaultCameras();
    gameState = createInitialState(gameState);
    this.applyToState(); this.defaultCameras();
    MapTexture.ensure(); Camera.updateScale();
    this.setupWorld();
    Replay.reset(); UI.onReset();
    if (rejoin) { gameState.stage = 'bloodbath'; gameState.countdown = null; Room.restoreGuest(); Cameras.rebuild(); UI.toast('Welcome back — your coins and bets were restored', 'good'); }
    else Phases.startCountdown();
    UI.setScreen('arena'); UI.renderAll();
    requestAnimationFrame(() => Camera.resize());
  },

  /* same cast, new Games (victory → play again / expo auto restart) */
  reset(reason, sameSetup) {
    if (Room.isGuest()) return;
    if (!sameSetup) { this.backToLobby(); return; }
    Room.emit('restart');
    gameState = createInitialState(gameState);
    this.applyToState();
    Camera.updateScale();
    this.setupWorld();
    if (reason) logEvent(reason, 'system');
    Replay.reset();
    UI.onReset();
    Phases.startCountdown(); UI.setScreen('arena');
    Sync.flush();
  },
  newSetup() { this.backToLobby(); },
  backToLobby() {
    if (Room.isHost() || Room.isSolo()) Room.reopen();
    gameState = createInitialState(gameState);
    this.applyToState();
    this.setupWorld();
    Replay.reset();
    UI.onReset();
    gameState.stage = 'setup';
    Lobby.show();
  },
  toHome() {
    gameState = createInitialState(gameState);
    this.applyToState(); this.setupWorld(); Replay.reset(); UI.onReset();
    gameState.stage = 'setup';
    Lobby.hide(); Home.show();
  },

  togglePause() { if (!Phases.running() || Room.isGuest()) return; gameState.paused = !gameState.paused; logEvent(gameState.paused ? 'Games paused' : 'Games resumed', 'system'); },
  setSpeed(s) { if (Room.isGuest()) return; if (s === 0) { if (Phases.running()) gameState.paused = true; return; } if (CONFIG.SPEEDS.includes(s)) { gameState.speed = s; gameState.paused = false; } },
  minutesPerSecond() { return CONFIG.MINUTES_PER_REAL_SECOND * settingMult('minutes'); },

  noteActivity() {
    const a = gameState.attract;
    a.idle = 0; Cast.idleTimer = 0;
    if (a.active && !UI.isKiosk()) { a.active = false; logEvent('Viewer back at the console', 'system'); }
  },

  /* ---- main loop ---- */
  loop(ts) {
    const real = Math.min((ts - (this.lastTs || ts)) / 1000, CONFIG.MAX_FRAME_SECONDS);
    this.lastTs = ts; this.nowS += real;
    try {
      this.step(real);
      if (UI.isScreen('arena') && !Lobby.isOpen() && !document.body.classList.contains('in-home')) MapRenderer.render(this.nowS);
      Cameras.render(this.nowS, real);
      Replay.tick(this.nowS, real);
      UI.tick(real);
    } catch (err) { console.error('Frame error', err); }
    requestAnimationFrame(t => this.loop(t));
  },

  step(real) {
    if (Room.isGuest()) { Sync.guestStep(real); NPC.updateVisual(real); Effects.update(real); gameState.cannonFlash = Math.max(0, gameState.cannonFlash - real * 1.6); Room.tick(real); return; }
    const sim = isSimulating();
    const dt = sim ? real * gameState.speed * this.minutesPerSecond() : 0;
    if (sim) {
      this.advanceClock(dt);
      NPC.update(dt);
      Alliances.update(dt);
      Events.update(dt, real);
      Gifts.update(dt, real);
      Feed.flavorTick(dt);
      Director.update(dt);
      Betting.update();
    }
    Phases.update(dt, real);
    NPC.updateVisual(real);
    Traps.update(dt, real);
    Effects.update(real);
    Recap.updateConfetti(real);
    gameState.cannonFlash = Math.max(0, gameState.cannonFlash - real * 1.6);
    if (gameState.recap.open) { gameState.recap.timer -= real; if (gameState.recap.timer <= 0) UI.hideRecap(); }
    if (gameState.stage === 'victory') this.updateVictory(real);
    this.updateAttract(real);
    Sync.tick(real);
    Room.tick(real);
  },

  advanceClock(dt) {
    const t = gameState.time;
    t.minute += dt;
    while (t.minute >= 1440) { t.minute -= 1440; t.day++; logEvent(`Day ${t.day} dawns over the arena`, 'system'); Betting.onNewDay(); if (gameState.recap.open) UI.hideRecap(); }
    if (t.minute >= CONFIG.RECAP_HOUR * 60 && gameState.recapShownDay !== t.day) {
      gameState.recapShownDay = t.day;
      const fallen = gameState.tributes.filter(x => x.eliminatedAt && x.eliminatedAt.day === t.day);
      UI.showRecap(t.day, fallen);
      Phases.showSky(fallen);
      logEvent(`Fallen tributes shown in the sky: ${fallen.length ? fallen.map(f => f.name).join(', ') : 'none today'}`, 'system');
    }
  },

  /* ---- victory & restart ---- */
  checkVictory() {
    if (!Phases.running()) return;
    const alive = aliveTributes();
    if (alive.length > 1) return;
    const winner = alive[0] || null;
    gameState.victory = { winnerId: winner ? winner.id : null, countdown: CONFIG.VICTORY_RESTART_S };
    gameState.events.length = 0; gameState.scheduled.length = 0; gameState.blackout = false; gameState.wall = null; gameState.feast = null; gameState.fights.length = 0;
    if (winner) { gameState.selectedTributeId = winner.id; Effects.sparkle(winner.x, winner.y, '#e6b03e'); Feed.push('victory', { A: winner }); }
    Phases.set('victory', winner ? 'WE HAVE A VICTOR' : 'NO VICTOR', winner ? winner.name + ' of District ' + winner.district : 'The arena fell silent');
    Betting.onVictory(winner);
    Room.end();
    UI.hideRecap();
    UI.showVictory(winner);
    UI.updateVictoryCountdown(CONFIG.VICTORY_RESTART_S);
    Sound.fanfare();
    logEvent(winner ? `VICTOR: ${winner.name} of District ${winner.district}!` : 'The Games end with no victor', 'system');
  },
  updateVictory(real) {
    gameState.victory.countdown -= real;
    UI.updateVictoryCountdown(gameState.victory.countdown);
    if (Math.random() < real * 5) { const a = Math.random() * TAU, r = Math.random() * 500; Effects.sparkle(Math.cos(a) * r, Math.sin(a) * r, Util.pick(['#e6b03e', '#c0392b', '#3f8f4f', '#3b6ea5', '#f3edd8'])); }
    if (gameState.victory.countdown <= 0 && (Room.isSolo() || gameState.attract.active || UI.isKiosk())) this.reset('New Games begin automatically', true);
  },

  /* ---- expo: keep things moving when nobody is around ---- */
  updateAttract(real) {
    const a = gameState.attract;
    a.idle += real;
    if (gameState.stage === 'setup') {
      Cast.idleTimer += real;
      if (Lobby.isOpen() && Room.isSolo() && Cast.idleTimer >= CONFIG.REAPING_AUTO_START_S && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) { logEvent('Nobody at the console — the Games start automatically', 'system'); this.startGames(); }
      return;
    }
    if (!a.active && a.idle >= CONFIG.ATTRACT_IDLE_S) { a.active = true; logEvent('Auto pilot: the Games continue on their own', 'system'); }
    if (a.active && Phases.running() && gameState.paused) gameState.paused = false;
  },
};

window.addEventListener('DOMContentLoaded', () => Game.init());
