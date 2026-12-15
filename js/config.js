/* ============================================================
   config.js — every tunable number lives here.
   Units: "min" = in-game minutes, "s" = real seconds,
   distances = arena world units (arena radius = 1000).
   ============================================================ */
const CONFIG = {
  /* ---- clock ---- */
  MINUTES_PER_REAL_SECOND: 1,      // 1 real second = 1 in-game minute at 1x
  START_DAY: 1,
  START_MINUTE: 10 * 60,           // games open at 10:00
  SPEEDS: [1, 2, 4, 8],
  MAX_FRAME_SECONDS: 0.1,          // clamp long frame gaps (tab switch etc.)
  RECAP_HOUR: 21,                  // "Fallen Tributes" recap at 21:00
  RECAP_AUTO_CLOSE_S: 12,
  VICTORY_RESTART_S: 30,           // expo mode: auto restart after victory
  ATTRACT_IDLE_S: 60,              // nobody touched the screen for this long → auto-gamemaker
  ATTRACT_INTERVAL_S: 35,          // how often the auto-gamemaker does something

  /* ---- arena geometry ---- */
  ARENA_RADIUS: 1000,
  CORNUCOPIA_RADIUS: 130,
  SECTOR_COUNT: 12,
  MOUNTAIN_SECTOR: 12,
  LAKE_SECTOR: 3,
  SECTOR_BIOMES: { 1: 'forest', 2: 'forest', 3: 'lake', 4: 'meadow', 5: 'swamp', 6: 'forest',
                   7: 'forest', 8: 'meadow', 9: 'swamp', 10: 'forest', 11: 'meadow', 12: 'mountain' },
  MIN_ZOOM: 0.8,
  MAX_ZOOM: 5,
  MAP_TEXTURE_SIZE: 2048,

  /* ---- day / night (hours) ---- */
  DAWN_START: 5, DAWN_END: 7, DUSK_START: 18.5, DUSK_END: 21,
  NIGHT_MAX_DARKNESS: 0.62,

  /* ---- tributes ---- */
  TRIBUTE_COUNT: 24,
  TRIBUTE_SPEED: 20,               // units per in-game minute
  SPEED_VARIANCE: 6,
  FLEE_SPEED_MULT: 1.6,
  SPAWN_RADIUS: [175, 235],
  HUNGER_RATE: 0.12,               // hunger points per minute
  STARVE_THRESHOLD: 75,
  STARVE_DAMAGE: 0.08,             // health per minute when very hungry
  REST_REGEN: 0.05,                // health per minute while resting
  REST_RATE_AT_NIGHT: 0.3,         // chance per minute to settle down at night
  NIGHT_LIGHT_THRESHOLD: 0.35,
  SEARCH_CHANCE: 0.3,
  FOOD_FOUND_CHANCE: 0.6,
  FOOD_HUNGER_RELIEF: 45,
  HOME_SECTOR_PREFERENCE: 0.55,
  FIGHT_DISTANCE: 32,
  FIGHT_CHANCE_PER_MIN: 0.1,
  FIGHT_DURATION_MIN: 3,
  FIGHT_COOLDOWN_MIN: 90,
  FIGHT_LOSER_DAMAGE: [18, 35],
  FIGHT_WINNER_DAMAGE: [0, 8],
  WEAPON_BONUS: 0.3,
  FLEE_DURATION_MIN: 20,
  HAZARD_WARNING_MARGIN: 110,      // tributes start fleeing this far outside a hazard
  BLACKOUT_JITTER_RATE: 0.35,      // direction changes per minute during blackout

  /* ---- arena events (damage per in-game minute inside the hazard) ---- */
  EVENTS: {
    fire:     { label: 'Forest Fire',           icon: '🔥', damage: 4,   defaultDuration: 60, spreadEveryMin: 20, spreadChance: 0.65 },
    volcano:  { label: 'Volcano Eruption',      icon: '🌋', damage: 6,   defaultDuration: 45, maxRadius: 430, fixedSector: 12 },
    storm:    { label: 'Thunderstorm',          icon: '⛈️', damage: 0.3, defaultDuration: 60, strikeEveryMin: [4, 10], strikeDamage: 28, strikeRadius: 75 },
    flood:    { label: 'Flood',                 icon: '🌊', damage: 2,   defaultDuration: 50, maxRadius: 620, pushSpeed: 28, fixedSector: 3 },
    fog:      { label: 'Poison Fog',            icon: '☁️', damage: 3.5, defaultDuration: 60, radius: 230, driftSpeed: 9 },
    swarm:    { label: 'Tracker Jacker Swarm',  icon: '🐝', damage: 5,   defaultDuration: 40, radius: 75, speed: 24 },
    mutts:    { label: 'Muttations',            icon: '👾', damage: 6,   defaultDuration: 40, count: [3, 5], speed: 34, biteRange: 24 },
    blackout: { label: 'Arena Blackout',        icon: '🌑', damage: 0,   defaultDuration: 30, global: true },
  },
  EVENT_MIN_DURATION: 5,
  EVENT_MAX_DURATION: 600,

  /* ---- traps ---- */
  TRAP_ARM_SECONDS: 3,
  TRAPS: [
    { key: 'mine1',   type: 'landmine', label: 'Landmine · North pad', sector: 12, rFrac: 0.19, angleDeg: 0 },
    { key: 'mine2',   type: 'landmine', label: 'Landmine · East pad',  sector: 4,  rFrac: 0.19, angleDeg: 0 },
    { key: 'mine3',   type: 'landmine', label: 'Landmine · West pad',  sector: 8,  rFrac: 0.19, angleDeg: 0 },
    { key: 'tree',    type: 'tree',     label: 'Falling Tree',         sector: 1,  rFrac: 0.55, angleDeg: 0 },
    { key: 'pit',     type: 'pit',      label: 'Pit Trap',             sector: 4,  rFrac: 0.55, angleDeg: -4 },
    { key: 'net',     type: 'net',      label: 'Net Trap',             sector: 7,  rFrac: 0.50, angleDeg: 4 },
    { key: 'fence',   type: 'fence',    label: 'Electrified Fence',    sector: 9,  rFrac: 0.93, angleDeg: 0 },
    { key: 'boulder', type: 'boulder',  label: 'Boulder Slide',        sector: 12, rFrac: 0.72, angleDeg: 0 },
  ],
  TRAP_DEFS: {
    landmine: { icon: '💥', damage: 45, radius: 80,  desc: 'Buried charge near the Cornucopia' },
    tree:     { icon: '🌲', damage: 35, radius: 70,  desc: 'A giant pine comes crashing down' },
    pit:      { icon: '🕳️', damage: 25, radius: 50,  stun: 12, desc: 'The ground opens into a pit' },
    net:      { icon: '🕸️', damage: 10, radius: 70,  stun: 18, desc: 'A weighted net drops from above' },
    fence:    { icon: '⚡', damage: 40, radius: 70,  desc: 'A boundary segment electrifies' },
    boulder:  { icon: '🪨', damage: 40, radius: 34,  desc: 'Boulders roll down the mountain' },
  },

  /* ---- sponsor gifts ---- */
  GIFTS: {
    medicine:    { label: 'Medicine',     icon: '💊', cost: 350, health: 40 },
    bread:       { label: 'Bread',        icon: '🍞', cost: 150, hunger: -50 },
    water:       { label: 'Water',        icon: '💧', cost: 100, hunger: -25, health: 5 },
    knife:       { label: 'Knife',        icon: '🔪', cost: 250, item: 'knife' },
    rope:        { label: 'Rope',         icon: '🪢', cost: 120, item: 'rope' },
    burncream:   { label: 'Burn Cream',   icon: '🧴', cost: 200, health: 25 },
    sleepingbag: { label: 'Sleeping Bag', icon: '🛏️', cost: 180, item: 'sleeping bag' },
  },
  SPONSOR_BUDGET: 1500,            // per district
  GIFT_REQUEST_INTERVAL_MIN: [15, 40],
  GIFT_REQUEST_EXPIRE_MIN: 90,
  MAX_PENDING_REQUESTS: 4,
  PARACHUTE_FALL_S: 5,
  PARACHUTE_DROP_HEIGHT: 320,

  MAX_LOG: 250,

  /* ================= v2: cast, phases, live feed, alliances, sharing ================= */
  STORAGE_KEY: 'capitol-profile-v2',          // saved profile (name, sound, font size), lobby settings, favourite customisation
  STATS: ['strength', 'aim', 'speed', 'survival', 'swimming', 'climbing', 'crafting', 'stealth', 'charm', 'luck', 'morale'],
  STAT_LABELS: { strength: 'STR', aim: 'AIM', speed: 'SPD', survival: 'SRV', swimming: 'SWM', climbing: 'CLB', crafting: 'CRF', stealth: 'STL', charm: 'CHM', luck: 'LCK', morale: 'MRL' },
  STAT_GROUPS: { Combat: ['strength', 'aim', 'speed'], Survival: ['survival', 'swimming', 'climbing', 'crafting'], Mind: ['stealth', 'charm', 'luck', 'morale'] },
  STAT_DESC: { strength: 'melee damage and duel odds', aim: 'ranged weapon accuracy', speed: 'walking and fleeing speed', survival: 'food, water, rest and hazard damage',
    swimming: 'lakes, rivers and floods', climbing: 'mountains, trees and escaping mutts', crafting: 'traps, nets and shelters', stealth: 'avoiding hunters, dodging',
    charm: 'sponsors and alliances', luck: 'item finds and critical hits', morale: 'resilience when allies fall; fights and rest' },
  /* live morale (0–100): starts from the stat, drops when an ally is eliminated, recovers slowly; scales fight accuracy and rest regen */
  MORALE: { base: 50, perStat: 5, allyLoss: 25, recoverPerMin: 0.04, fightMin: 0.85, fightSpan: 0.3, restMin: 0.7, restSpan: 0.6 },
  STAT_EFFECT: { speedMove: 0.06, speedFlee: 0.04, aimAccuracy: 0.08, luckCrit: 0.012, luckFind: 0.15, craftChance: 0.08, craftRest: 0.05, swimWater: 0.08, swimFlood: 0.08, climbMountain: 0.06, climbMutts: 0.07, speedFleeDuel: 0.02 },
  TERRAIN_SPEED: { water: 0.6, wet: 0.85, dry: 1, mountain: 0.7 },   // movement multiplier per biome kind (mountain by biome name)
  STEALTH_BIOMES: ['forest', 'jungle', 'pines', 'ruins', 'swamp'],       // cover: dodge bonus and harder to spot
  STAT_RANGE: [2, 9],                         // random stats on a 1–10 scale (5 = average)
  STAT_MIN: 1, STAT_MAX: 10,
  STAT_BUDGET_PER_STAT: 5,                    // every tribute's stats add up to 5 × number of stats (fair for everyone)
  LOBBY: { nameMax: 20, tributeNameMax: 24, pickDebounceMs: 250, reconnectMaxMs: 15000, outfitVariants: 3 },
  SPONSOR_GIFTS: ['medicine', 'bread', 'water', 'knife', 'burncream', 'rope'],   // what a player can buy for their own favourite
  DEFAULT_SETTINGS: { arenaSize: 'medium', dayLength: 'normal', eventFrequency: 'normal', hazardDamage: 'normal', cartoon: true },
  SETTING_OPTIONS: {
    arenaSize:      { small: 1.5, medium: 1, large: 0.7 },     // tribute speed multiplier (small arena = more encounters)
    dayLength:      { short: 4, normal: 1, long: 0.5 },        // in-game minutes per real second at 1×
    eventFrequency: { low: 0.5, normal: 1, high: 2 },          // flavour events + auto-gamemaker rate
    hazardDamage:   { gentle: 0.5, normal: 1, brutal: 2 },
  },
  COUNTDOWN_S: 10,                            // cornucopia countdown (real seconds)
  BLOODBATH_MINUTES: 120, BLOODBATH_RADIUS: 320, BLOODBATH_FIGHT_MULT: 4, BLOODBATH_GRAB_CHANCE: 0.05,
  BLOODBATH_ITEMS: ['knife', 'rope', 'backpack', 'water', 'bread', 'blanket', 'spear', 'medicine', 'map', 'torch', 'bow', 'slingshot', 'sword', 'axe', 'trident', 'knives', 'shield', 'trapkit', 'net'],
  /* weapons: range (units), damage per hit, accuracy, duel bonus, cartoon attack animation, feed lines */
  WEAPONS: {
    bow:       { kind: 'ranged',  range: 220, damage: 14, accuracy: 0.60, bonus: 0.35, anim: 'arrow',  how: ['with a well-aimed bow shot', 'with an arrow from the treeline'] },
    spear:     { kind: 'ranged',  range: 160, damage: 16, accuracy: 0.65, bonus: 0.30, anim: 'spear',  how: ['with a thrown spear', 'with a spear thrust'] },
    trident:   { kind: 'ranged',  range: 120, damage: 17, accuracy: 0.60, bonus: 0.30, anim: 'spear',  how: ['with a perfectly timed trident throw'] },
    knives:    { kind: 'ranged',  range: 140, damage: 10, accuracy: 0.70, bonus: 0.20, anim: 'knife',  how: ['with a throwing knife from nowhere'] },
    slingshot: { kind: 'ranged',  range: 180, damage: 7,  accuracy: 0.65, bonus: 0.15, anim: 'pebble', how: ['with a lucky slingshot pebble'] },
    sword:     { kind: 'melee',   range: 40,  damage: 18, accuracy: 0.75, bonus: 0.30, anim: 'slash',  how: ['with a flashing sword', 'in a sword duel'] },
    axe:       { kind: 'melee',   range: 40,  damage: 22, accuracy: 0.60, bonus: 0.30, anim: 'slash',  how: ['with one big axe swing'] },
    knife:     { kind: 'melee',   range: 40,  damage: 12, accuracy: 0.70, bonus: 0.25, anim: 'slash',  how: ['in a knife duel', 'with a sneaky knife trick'] },
    rope:      { kind: 'trick',   range: 40,  damage: 6,  accuracy: 0.60, bonus: 0.05, anim: 'slash',  how: ['with a very clever rope trick'] },
    trapkit:   { kind: 'trick',   range: 30,  damage: 12, accuracy: 0.50, bonus: 0.10, anim: 'trap',   how: ['with a cheeky little trap'], stun: 2 },
    net:       { kind: 'trick',   range: 60,  damage: 6,  accuracy: 0.55, bonus: 0.10, anim: 'net',    how: ['with a net out of nowhere'], stun: 3 },
    shield:    { kind: 'defense', block: 0.35, bonus: 0.10 },
  },
  DUEL: { rounds: [3, 5], roundMinutes: 1, fists: { damage: 8, accuracy: 0.7, anim: 'slash', how: ['in a wrestling match', 'with a very large stick', 'in a shoving contest'] },
          dodgeBase: 0.15, critChance: 0.1, critMult: 1.6, fleeHealth: 30, fleeBase: 0.2, allyRange: 150, allyChance: 0.2, allyDamage: 8, cameraZoom: 1.3 },
  FEAST_DURATION_MIN: 90, FEAST_COOLDOWN_MIN: 240, FEAST_PULL: 0.7, FEAST_FIGHT_MULT: 2, FEAST_GRAB_CHANCE: 0.05,
  FINALE_THRESHOLD: 4, WALL_SHRINK_PER_MIN: 5, WALL_MIN_RADIUS: 240, WALL_DAMAGE: 8,
  SKY_FACES_S: 12,
  ALLIANCE: { nearDist: 90, formChance: 0.007, sameDistrictMult: 5, maxSize: 4, followDist: 45,
              betrayChance: 0.004, betrayMaxAlive: 8, rumorChance: 0.35, rumorCooldownMin: 180,
              jealousyChance: 0.15, shareChance: 0.02 },
  FLAVOR_EVERY_MIN: [26, 57],                 // funny "slice of life" feed events (was [18, 40]: −30 % for a calmer feed)
  FEED_MAX: 60, FEED_ANIM_S: 3,
  SPONSOR_RECENT_DECAY: 0.01,                 // sponsor boost lost per in-game minute
  SPONSOR_BOOSTS: { fightWin: 3, item: 1.5, flavor: 0.5, elimination: 4 },
  TICKER_LINES: 3,
  KIOSK_CURSOR_HIDE_S: 5,
  REAPING_AUTO_START_S: 90,                   // expo: start automatically if nobody touches the reaping screen
  SNAPSHOT_INTERVAL_S: 1,

  /* ================= v3: Capitol viewer / mentor / bettor ================= */
  GAMES_TITLE: '74th Annual Games',
  START_COINS: 1000,
  FOLLOW_SLOTS: 4,                  // default number of cameras when the Games start (your favourite + random others)
  MAX_FOLLOW: 9, MIN_FOLLOW: 1,
  NEEDS: { energyDrainMove: 0.08, energyRestoreRest: 0.3, thirstRate: 0.13, thirstScarceMult: 2.2, thirstDamage: 0.1,
           thirstThreshold: 75, drinkRelief: 60, exhaustedSpeed: 0.6, waterFindChance: { water: 0.9, wet: 0.6, dry: 0.3 } },
  STATUS_COLORS: { ACTIVE: '#3f8f4f', MOVING: '#3b6ea5', HIDDEN: '#8e94a8', INJURED: '#c0392b', ELIMINATED: '#6b6b6b' },
  /* 12 district colours, colour-blind friendly (Okabe-Ito 1–8 + Tol muted 9–12), used on outfits, cards, camera borders and bet rows */
  DISTRICT_COLORS: ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7', '#999999', '#882255', '#44aa99', '#ddcc77', '#332288'],
  OUTFIT_VARIANTS: 3,                // 0 plain · 1 stripe · 2 collar band (same district colour)
  /* flat pixel palette per biome: base fill + decoration style */
  BIOME_STYLES: {
    forest:   { base: '#4f9a46', deco: 'trees',   c1: '#2d6b33', c2: '#204f26', kind: 'dry' },
    meadow:   { base: '#9ccf5f', deco: 'flowers', c1: '#f2d14c', c2: '#e05d7a', kind: 'dry' },
    swamp:    { base: '#6b7a3d', deco: 'puddles', c1: '#3f5a63', c2: '#8aa04a', kind: 'wet' },
    lake:     { base: '#3f8ad1', deco: 'waves',   c1: '#8fc6f0', c2: '#2f6ea8', kind: 'water' },
    mountain: { base: '#8c8c96', deco: 'peaks',   c1: '#6a6a75', c2: '#f0f0f0', kind: 'dry' },
    jungle:   { base: '#2f7a3e', deco: 'trees',   c1: '#1f5a2c', c2: '#163f1f', kind: 'wet' },
    beach:    { base: '#e8d59a', deco: 'shells',  c1: '#f7efcf', c2: '#c9b36a', kind: 'dry' },
    sea:      { base: '#2f7fc1', deco: 'waves',   c1: '#9fd3ff', c2: '#245f93', kind: 'water' },
    tundra:   { base: '#e6eef5', deco: 'snow',    c1: '#ffffff', c2: '#8a7a6a', kind: 'wet' },
    pines:    { base: '#6f8f72', deco: 'trees',   c1: '#3d5d44', c2: '#2a4230', kind: 'dry' },
    ice:      { base: '#bcd9f0', deco: 'cracks',  c1: '#9fc3e6', c2: '#e8f4ff', kind: 'water' },
    desert:   { base: '#e0c173', deco: 'dunes',   c1: '#c9a85a', c2: '#4f8f4f', kind: 'dry' },
    canyon:   { base: '#c2763f', deco: 'cracks',  c1: '#8f5330', c2: '#d99a63', kind: 'dry' },
    oasis:    { base: '#3f8ad1', deco: 'waves',   c1: '#8fc6f0', c2: '#4f8f4f', kind: 'water' },
    ruins:    { base: '#9a9aa3', deco: 'blocks',  c1: '#6a6a75', c2: '#b9b9c2', kind: 'dry' },
    rubble:   { base: '#7a7a82', deco: 'bricks',  c1: '#5a5a63', c2: '#a0603f', kind: 'dry' },
    park:     { base: '#8fbf6f', deco: 'trees',   c1: '#3f7f3f', c2: '#2d5f2d', kind: 'dry' },
    canal:    { base: '#3f8ad1', deco: 'waves',   c1: '#8fc6f0', c2: '#2f6ea8', kind: 'water' },
    tower:    { base: '#6a6a75', deco: 'tower',   c1: '#3d3d46', c2: '#f2d14c', kind: 'dry' },
  },
  /* the five arenas: a biome layout, a colour mood and a signature hazard (a re-skin of a base event) */
  ARENAS: {
    forest: { label: 'Forest', icon: '🌲', desc: 'Classic woods, a lake and a smouldering mountain.',
      ground: '#3f7a3a', biomes: { 1: 'forest', 2: 'forest', 3: 'lake', 4: 'meadow', 5: 'swamp', 6: 'forest', 7: 'forest', 8: 'meadow', 9: 'swamp', 10: 'forest', 11: 'meadow', 12: 'mountain' },
      signature: { base: 'fire', label: 'Wildfire', icon: '🔥', color: '#e8632b' } },
    island: { label: 'Island', icon: '🏝', desc: 'Jungle, beaches and a sea that sometimes stands up.',
      ground: '#2a6e8e', biomes: { 1: 'jungle', 2: 'beach', 3: 'sea', 4: 'sea', 5: 'beach', 6: 'jungle', 7: 'jungle', 8: 'beach', 9: 'sea', 10: 'jungle', 11: 'beach', 12: 'mountain' },
      signature: { base: 'flood', label: 'Tidal Wave', icon: '🌊', color: '#2f7fc1', maxRadius: 760 } },
    tundra: { label: 'Tundra', icon: '❄', desc: 'Snow, pines and a frozen lake. Pack a blanket.',
      ground: '#c9d6e2', biomes: { 1: 'tundra', 2: 'pines', 3: 'ice', 4: 'tundra', 5: 'pines', 6: 'tundra', 7: 'ice', 8: 'pines', 9: 'tundra', 10: 'pines', 11: 'tundra', 12: 'mountain' },
      signature: { base: 'storm', label: 'Blizzard', icon: '🌨', color: '#dfe9f5', overlay: 'rgba(230,240,255,0.5)', particleColor: 'rgba(255,255,255,0.9)', damage: 1.2 } },
    canyon: { label: 'Desert Canyon', icon: '🏜', desc: 'Sand, red rock and one precious oasis.',
      ground: '#b07a45', biomes: { 1: 'desert', 2: 'canyon', 3: 'oasis', 4: 'desert', 5: 'canyon', 6: 'desert', 7: 'canyon', 8: 'desert', 9: 'canyon', 10: 'desert', 11: 'canyon', 12: 'mountain' },
      signature: { base: 'fog', label: 'Sandstorm', icon: '🌪', color: '#d9a95b', cloud: 'rgba(217,169,91,0.55)' } },
    city: { label: 'Ruined City', icon: '🏚', desc: 'Collapsed blocks, a canal and a tower that groans.',
      ground: '#5f5f68', biomes: { 1: 'ruins', 2: 'ruins', 3: 'canal', 4: 'park', 5: 'ruins', 6: 'rubble', 7: 'ruins', 8: 'park', 9: 'rubble', 10: 'ruins', 11: 'park', 12: 'tower' },
      signature: { base: 'volcano', label: 'Building Collapse', icon: '🏚', color: '#8a8a94', lava: ['#b9b9c2', '#8a8a94', '#4a4a52'], scarColor: '#55555e', maxRadius: 380 } },
  },
  DEFAULT_ARENA: 'forest',
  MODIFIERS: {
    traps:          { label: 'Hidden traps',        desc: 'Landmines, nets and pits are armed in the arena', default: true },
    poisonFood:     { label: 'Poison food',         desc: 'A quarter of the berries are a bad idea', default: false },
    mutts:          { label: 'Muttations',          desc: 'The Gamemakers may release cartoon creatures', default: true },
    scarceWater:    { label: 'Scarce water',        desc: 'Thirst drains twice as fast', default: false },
    careers:        { label: 'Aggressive careers',  desc: 'Districts 1, 2 and 4 are stronger and pick fights', default: false },
    doubleSponsors: { label: 'Double sponsors',     desc: 'Capitol sponsors drop twice as many free parachutes', default: false },
    nightBlackout:  { label: 'Night blackout',      desc: 'The arena goes dark every night at 23:00', default: false },
    fastFinale:     { label: 'Fast finale',         desc: 'The arena closes at 6 tributes and the wall moves faster', default: false },
  },
  CAREER_DISTRICTS: [1, 2, 4],
  BETTING: {
    minStake: 10, maxStake: 500, edge: 0.9, parlayMax: 3, duelWindowS: 5, duelBoost: 1.3, dailyBonus: 100, bustFloor: 100,
    types: {
      win:            { label: 'Wins the Games',                 short: 'WIN',   needs: 'tribute',  desc: 'Pays when this tribute is the victor', odds: [1.3, 60] },
      top3:           { label: 'Top 3 finish',                   short: 'TOP3',  needs: 'tribute',  desc: 'Pays if this tribute is among the last three', odds: [1.15, 25] },
      day:            { label: 'Survives the day',               short: 'DAY',   needs: 'tribute',  desc: 'Pays at the start of the next day if still in the arena', odds: [1.05, 6] },
      nextElim:       { label: 'Next elimination',               short: 'NEXT',  needs: 'tribute',  desc: 'Pays if this tribute makes the very next elimination', odds: [1.5, 40] },
      nextElimWeapon: { label: 'Next elimination uses weapon…',  short: 'WPN',   needs: 'weapon',   desc: 'Pays if the next elimination is made with this weapon', odds: [1.3, 40] },
      alliance:       { label: 'Alliance holds until night',     short: 'ALLY',  needs: 'tribute',  desc: 'Pays at nightfall if the alliance is still together', odds: [1.1, 8] },
      feast:          { label: 'First to reach the feast',       short: 'FEAST', needs: 'tribute',  desc: 'Pays if this tribute reaches the next feast first (refunded if no feast happens)', odds: [1.5, 30] },
      rivalry:        { label: 'District rivalry',               short: 'RIVAL', needs: 'districts', desc: 'District A outlasts district B', odds: [1.2, 8] },
      hazard:         { label: 'Hazard survivor',                short: 'HAZ',   needs: 'tribute',  desc: 'Survives the next arena event (refunded if the Games end first)', odds: [1.1, 5] },
      duel:           { label: 'Live: who wins this duel',       short: 'DUEL',  needs: 'duel',     desc: 'Only open for 5 seconds after a duel starts — boosted odds', odds: [1.2, 6] },
      parlay:         { label: 'Parlay',                         short: 'PARLAY', needs: 'none',    desc: '2–3 bets combined, odds multiplied', odds: [1, 999] },
    },
  },
  LEADERBOARD_KEY: 'capitol-leaderboard-v1', LEADERBOARD_SIZE: 10,
  FONT_SIZES: { small: 14, normal: 16, large: 19 },       // body font size in px (Settings on the index page)
  TOAST_S: 4, TOAST_QUEUE: 2,                              // one toast at a time, 4 s; at most 2 important ones waiting
  NOTIFY: {                                                // per-user notification defaults ("calm")
    cats: { eliminations: true, duels: true, alliances: true, hazards: true, items: false, sponsor: false },
    scope: 'mine',                                         // everyone | mine (followed + favourite + bets) | followed | bets
    allEliminations: true,                                 // eliminations of anyone always notify
    ticker: true,                                          // Capitol broadcast ticker on the Arena screen
  },
  NOTIFY_CATS: { eliminations: ['eliminated_by', 'eliminated_hazard', 'victory'], duels: ['duel', 'fight_start', 'fight_win'],
    alliances: ['alliance_form', 'alliance_join', 'betrayal', 'alliance_leave', 'jealous', 'rumor', 'rumor_shrug', 'share'],
    hazards: ['event', 'lightning', 'trap', 'finale', 'bloodbath', 'feast', 'night', 'day', 'poison'],
    items: ['item_found', 'grab', 'steal', 'craft'], sponsor: ['gift', 'feast_first', 'hunt', 'meal', 'scary', 'handshake', 'braid', 'water', 'sleep', 'lost', 'sing', 'shelter', 'rocks', 'squirrel', 'fish', 'mapdraw', 'dance', 'stars', 'story', 'rock', 'speech', 'stick', 'frog'] },
  SPONSORS: { autoEveryMin: [100, 230] },    // anonymous Capitol parachutes (was [70, 160]: −30 %)
  DIRECTOR: {
    queueSize: 3, eventGapMin: [57, 157], eventLeadMin: [35, 105], eventDuration: [25, 45],   // gaps were [40, 110] / [25, 80]: −30 % events
    feastFromDay: 2, finaleLeadMin: 30, fastFinaleThreshold: 6, fastWallMult: 2, blackoutHour: 23, blackoutMinutes: 60,
    viewersBase: 1200000, viewersPerElimination: [60000, 220000], viewersPerEvent: [20000, 90000], viewersDecayPerMin: 0.004,
  },
  CAMERA_ZOOM: 3.2,

  /* ================= v4: movement, sprites ================= */
  MOVE: { idleMin: [10, 60], bloodbathIdleMin: [2, 6], turnRate: 0.35,       // radians per in-game minute
          visualCapRealSpeed: 4, snapDistance: 220, blackoutRetargetMin: [20, 40] },
  HURT_FLASH_S: 0.45,
  REPLAY: { sampleS: 0.5, bufferS: 60, beforeS: 5, afterS: 3, maxClips: 12, zoom: 2.6, slowMotion: 0.4, instantS: 5.5, instantSpeed: 1.6 },
  NAME_TAG_ZOOM: 1.8,
  /* crowd handling on the map (screen pixels): tributes closer than clusterPx spread on a ring and share one name tag */
  OVERLAP: { clusterPx: 20, ringMin: 13, ringPer: 4.5, tagH: 17, tagGap: 2, outlineFollowed: '#e6b03e' },
  /* map creator: a square grid over the arena (world −1000..1000); cells outside the circle are ignored */
  MAPMAKER: { cells: 48, brushes: ['forest', 'lake', 'mountain', 'meadow', 'swamp', 'tundra', 'desert', 'ruins'], brushSizes: [1, 2, 3, 4], maxHazards: 8, undoDepth: 30,
    hazardTypes: ['fire', 'storm', 'flood', 'fog', 'swarm', 'mutts', 'volcano'], defaultBiome: 'meadow', randomBlobs: [14, 22], randomBlobRadius: [3, 8], maxSaved: 12, storageVersion: 1 },
  BIOME_INDEX: ['meadow', 'forest', 'lake', 'mountain', 'swamp', 'tundra', 'desert', 'ruins'],   // grid cell encoding (one digit per cell)
  BIOME_ICONS: { meadow: '🌼', forest: '🌲', lake: '💧', mountain: '⛰', swamp: '🌿', tundra: '❄', desert: '🏜', ruins: '🏚' },
};
