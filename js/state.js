/* ============================================================
   state.js — the single central gameState object + small helpers
   ============================================================ */
let gameState = null;

/* ---------- generic utilities ---------- */
const Util = {
  TAU: Math.PI * 2,
  rand(a, b) { return a + Math.random() * (b - a); },
  randInt(a, b) { return Math.floor(Util.rand(a, b + 1)); },
  randRange(pair) { return Util.rand(pair[0], pair[1]); },
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); },
  deg(d) { return d * Math.PI / 180; },
  pad2(n) { return String(Math.floor(n)).padStart(2, '0'); },
  /* deterministic RNG (mulberry32) for the procedural map texture */
  seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
};

/* ---------- state factory ---------- */
function createInitialState(previous) {
  return {
    time: { day: CONFIG.START_DAY, minute: CONFIG.START_MINUTE },
    speed: previous ? previous.speed : 1,
    paused: false,
    phase: 'running',                 // 'running' | 'victory'
    tributes: [],
    events: [],                       // active arena events
    scheduled: [],                    // scheduled arena events
    traps: [],
    scars: [],                        // permanent marks (cooled lava)
    giftRequests: [],
    parachutes: [],
    budgets: {},
    log: [],
    effects: [],                      // short visual effects (real-time)
    cannons: 0,
    cannonFlash: 0,
    selectedSector: null,
    selectedTributeId: null,
    hoverTributeId: null,
    layers: previous ? previous.layers : { names: true, traps: true, sectors: true, night: true },
    camera: previous ? previous.camera : { x: 0, y: 0, zoom: 1 },
    sound: previous ? previous.sound : true,
    blackout: false,
    recapShownDay: 0,
    recap: { open: false, timer: 0 },
    victory: { winnerId: null, countdown: 0 },
    attract: { idle: 0, active: false, timer: 0 },
    nextGiftRequestIn: 12,
    ids: 1,
    /* ---- v2 ---- */
    stage: 'setup',                   // setup | countdown | bloodbath | day | night | feast | finale | victory
    elapsed: 0,                       // in-game minutes since the countdown ended
    countdown: null,                  // { t: seconds left, last: last number spoken }
    settings: previous ? previous.settings : null,
    alliances: [], endedAlliances: [], fights: [], clips: [],
    feed: [], flavorTimer: 25,
    feast: null, feastCooldown: 0, wall: null, skyFaces: null, confetti: [],
    stats: { eventsTriggered: 0, trapsFired: 0, giftsApproved: 0, feasts: 0 },
    /* ---- v3: viewer / mentor / bettor ---- */
    arena: previous ? previous.arena : CONFIG.DEFAULT_ARENA,
    modifiers: previous ? previous.modifiers : null,
    wallet: CONFIG.START_COINS, coinsWagered: 0, coinsWon: 0, coinsSpent: 0,
    bets: [], betHistory: [], liveFight: null, feastRace: null, parlaySlip: [],
    followed: previous ? previous.followed.slice() : [],   // slot keys like 'D3F'
    favourite: previous ? previous.favourite : null,         // this player's own tribute (gifts go only here)
    viewers: CONFIG.DIRECTOR.viewersBase,
    director: { nextEventAt: 0, feastDay: 0, finaleQueued: false, blackoutDay: 0 },
    playerName: previous ? previous.playerName : '',
  };
}
function arenaDef() { return CONFIG.ARENAS[gameState.arena] || (typeof Arenas !== 'undefined' && Arenas.defFor(gameState.arena)) || CONFIG.ARENAS[CONFIG.DEFAULT_ARENA]; }
function modOn(key) { return !!(gameState.modifiers && gameState.modifiers[key]); }

/* multiplier from the arena settings chosen on the Reaping screen */
function settingMult(key) { return (gameState.settings && gameState.settings.m && gameState.settings.m[key]) || 1; }

/* true while the simulation should advance */
function isSimulating() { return !gameState.paused && !['setup', 'countdown', 'victory'].includes(gameState.stage); }

function nextId() { return gameState.ids++; }

/* ---------- clock helpers ---------- */
function hourNow() { return gameState.time.minute / 60; }

function clockString(minute) {
  const m = ((minute % 1440) + 1440) % 1440;
  return Util.pad2(m / 60) + ':' + Util.pad2(m % 60);
}

function stampString(day, minute) { return 'Day ' + day + ' ' + clockString(minute); }

/* 0 = pitch night, 1 = full daylight, smooth dawn/dusk ramps */
function lightLevel() {
  const h = hourNow(), C = CONFIG;
  if (h < C.DAWN_START || h >= C.DUSK_END) return 0;
  if (h < C.DAWN_END) return (h - C.DAWN_START) / (C.DAWN_END - C.DAWN_START);
  if (h < C.DUSK_START) return 1;
  return 1 - (h - C.DUSK_START) / (C.DUSK_END - C.DUSK_START);
}

function isNight() { return lightLevel() < CONFIG.NIGHT_LIGHT_THRESHOLD; }

/* ---------- log ---------- */
function logEvent(text, kind) {
  gameState.log.unshift({ day: gameState.time.day, minute: gameState.time.minute, text, kind: kind || 'info' });
  if (gameState.log.length > CONFIG.MAX_LOG) gameState.log.length = CONFIG.MAX_LOG;
  if (typeof UI !== 'undefined') UI.markDirty('log');
}

/* ---------- lookups ---------- */
function tributeById(id) { return gameState.tributes.find(t => t.id === id) || null; }
function aliveTributes() { return gameState.tributes.filter(t => t.status === 'alive'); }
