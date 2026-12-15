/* ============================================================
   npc.js — the 24 tributes: generation from the cast, stats,
   needs (health / energy / food / thirst), destination-based
   movement with gentle steering and idle pauses, fights with a
   PG "how", damage / elimination, smoothed display positions
   and sprite drawing. The player never controls tributes.
   Stats (1–10, 5 = average): strength → melee damage, aim →
   ranged accuracy, speed → walking/fleeing, survival → needs and
   hazard damage, swimming → water/floods, climbing → mountains/
   mutts, crafting → traps/shelters, stealth → encounters/dodge,
   charm → sponsors/alliances, luck → finds/crits, morale →
   resilience (live morale drops when allies fall).
   ============================================================ */
const NPC = (() => {
  const FEMALE = ['Vesper', 'Lyra', 'Calla', 'Odessa', 'Marigold', 'Tansy', 'Juniper', 'Seren', 'Wren', 'Thistle',
    'Isolde', 'Pomeline', 'Elowen', 'Saffron', 'Briar', 'Nerissa', 'Opaline', 'Delphine', 'Sorrel', 'Amaranth'];
  const MALE = ['Cassius', 'Orrin', 'Flint', 'Thorne', 'Alder', 'Brecken', 'Dorian', 'Quill', 'Lucan', 'Rook',
    'Jasper', 'Caspian', 'Oberon', 'Tiber', 'Ansel', 'Corvin', 'Ludo', 'Fenwick', 'Marcel', 'Ivo'];
  const SURNAMES = ['Vale', 'Ashgrove', 'Quint', 'Harrow', 'Loom', 'Grainger', 'Tidewell', 'Forsythe', 'Pell', 'Marrow',
    'Oakhurst', 'Stonefield', 'Reedly', 'Cinderfall', 'Brightwater', 'Kessler', 'Thorncroft', 'Delacroix', 'Fairweather', 'Ironwood',
    'Sable', 'Larkspur', 'Wrenfield', 'Dunmore'];
  const DISTRICT_COLORS = CONFIG.DISTRICT_COLORS;
  const ACTION_LABEL = { wandering: 'Exploring', idle: 'Catching breath', resting: 'Hiding and resting', searching: 'Searching for supplies', fleeing: 'Fleeing danger',
    fighting: 'Fighting', stumbling: 'Stumbling in the dark', tangled: 'Trapped', following: 'Travelling with allies',
    grabbing: 'Grabbing supplies', drinking: 'Looking for water', eliminated: 'Eliminated' };
  const MOVING = ['wandering', 'following', 'fleeing', 'searching', 'stumbling', 'drinking'];

  function colorOf(district) { return DISTRICT_COLORS[(district - 1) % 12]; }
  /* ink colour that reads on a district colour */
  function inkOn(district) { const c = colorOf(district).slice(1), r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16); return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1d2330' : '#f3edd8'; }
  function actionLabel(t) { return ACTION_LABEL[t.action] || t.action; }
  function stat(t, k) { return (t.stats && t.stats[k]) || 5; }
  function statF(t, k, per) { return 1 + per * (stat(t, k) - 5); }
  function status(t) {
    if (t.status !== 'alive') return 'ELIMINATED';
    if (t.health < 40) return 'INJURED';
    if (t.action === 'resting') return 'HIDDEN';
    if (MOVING.includes(t.action)) return 'MOVING';
    return 'ACTIVE';
  }
  function weaponOf(t) { let best = null, bv = 0; for (const it of t.inventory) { const w = CONFIG.WEAPONS[it]; const v = w && w.kind !== 'defense' ? w.bonus : 0; if (v > bv) { bv = v; best = it; } } return best; }

  /* ---- generation ---- */
  function randomName(gender, used) {
    let name, tries = 0;
    do { name = Util.pick(gender === 'F' ? FEMALE : MALE) + ' ' + Util.pick(SURNAMES); } while (used.has(name) && tries++ < 50);
    used.add(name);
    return name;
  }
  function generate(slots) {
    const list = [];
    slots.forEach((s, i) => {
      const a = (i / CONFIG.TRIBUTE_COUNT) * TAU, r = Util.randRange(CONFIG.SPAWN_RADIUS);
      const stats = { ...s.stats };
      if (modOn('careers') && CONFIG.CAREER_DISTRICTS.includes(s.district)) stats.strength = Math.min(10, stats.strength + 2);
      const x = CORN.x + Math.cos(a) * r, y = CORN.y + Math.sin(a) * r;
      list.push({
        id: nextId(), district: s.district, gender: s.gender, name: s.name, stats, look: s.look || null, slotKey: 'D' + s.district + s.gender, player: s.player || null,
        x, y, dx: x, dy: y, heading: a, facing: Math.cos(a) >= 0 ? 1 : -1,
        health: 100, hunger: Util.rand(0, 20), thirst: Util.rand(0, 20), energy: 100, morale: Util.clamp(CONFIG.MORALE.base + CONFIG.MORALE.perStat * ((stats.morale || 5) - 5), 10, 100), status: 'alive', inventory: [],
        action: 'idle', target: null, idleUntil: 0, retargetAt: 0,
        speed: CONFIG.TRIBUTE_SPEED + Util.rand(-CONFIG.SPEED_VARIANCE, CONFIG.SPEED_VARIANCE),
        homeSector: s.district, fleeTimer: 0, fleeTarget: null,
        fightId: null, fightCooldown: Util.rand(5, 40),
        stunned: 0, eliminatedAt: null, cause: '', how: '', lastHit: 0, hurtT: 0, celebrateT: 0, bob: Math.random() * TAU,
        alliance: null, eliminations: 0, record: [], giftsReceived: 0, sponsorBoost: 0, rumorCooldown: 0, lastAttacker: null, avatar: null,
      });
    });
    return list;
  }

  function giveItem(t, item) { t.inventory.push(item); if (t.inventory.length > 6) t.inventory.shift(); t.sponsorBoost += CONFIG.SPONSOR_BOOSTS.item; }

  /* ---- per-frame simulation (dt in in-game minutes) ---- */
  function update(dt) {
    const alive = aliveTributes();
    const light = lightLevel();
    const hazards = Events.getHazards().concat(Phases.getHazards());
    for (const t of alive) {
      updateNeeds(t, dt);
      applyHazards(t, dt, hazards);
      if (t.status !== 'alive') continue;
      decideAndMove(t, dt, light);
      clampToArena(t);
    }
    updateFights(alive, dt);
  }

  /* display positions follow the simulated ones with a capped visual speed (real seconds) */
  function updateVisual(real) {
    const M = CONFIG.MOVE;
    const cap = CONFIG.TRIBUTE_SPEED * settingMult('speed') * M.visualCapRealSpeed * Game.minutesPerSecond() * real;
    for (const t of gameState.tributes) {
      if (t.hurtT > 0) t.hurtT -= real;
      if (t.celebrateT > 0) t.celebrateT -= real;
      if (t.dx == null) { t.dx = t.x; t.dy = t.y; }
      const ddx = t.x - t.dx, ddy = t.y - t.dy, d = Math.hypot(ddx, ddy);
      if (d < 0.01) continue;
      if (d > M.snapDistance || t.status !== 'alive') { t.dx = t.x; t.dy = t.y; continue; }
      const step = Math.min(d, cap);
      t.dx += ddx / d * step; t.dy += ddy / d * step;
    }
  }

  function updateNeeds(t, dt) {
    const N = CONFIG.NEEDS, resting = t.action === 'resting';
    t.hunger = Util.clamp(t.hunger + CONFIG.HUNGER_RATE * dt * (resting ? 0.5 : 1) * statF(t, 'survival', -0.06), 0, 100);
    t.thirst = Util.clamp(t.thirst + N.thirstRate * dt * (resting ? 0.6 : 1) * (modOn('scarceWater') ? N.thirstScarceMult : 1) * statF(t, 'survival', -0.05), 0, 100);
    if (resting || t.action === 'idle') t.energy = Math.min(100, t.energy + N.energyRestoreRest * dt * (resting ? 1 : 0.4));
    else if (t.action !== 'fighting') t.energy = Math.max(0, t.energy - N.energyDrainMove * dt * (t.action === 'fleeing' ? 2 : 1));
    if (t.hunger > CONFIG.STARVE_THRESHOLD) damage(t, CONFIG.STARVE_DAMAGE * dt, 'ran out of food', true);
    if (t.thirst > N.thirstThreshold) damage(t, N.thirstDamage * dt, 'ran out of water', true);
    t.lastHit = Math.max(0, t.lastHit - dt);
    const mb = Util.clamp(CONFIG.MORALE.base + CONFIG.MORALE.perStat * (stat(t, 'morale') - 5), 10, 100);
    if (t.morale == null) t.morale = mb;
    if (t.morale < mb) t.morale = Math.min(mb, t.morale + CONFIG.MORALE.recoverPerMin * dt * statF(t, 'morale', 0.1));
  }
  function moraleF(t, lo, span) { return lo + span * Util.clamp((t.morale == null ? 50 : t.morale) / 100, 0, 1); }
  /* an ally fell: morale drops (less for resilient tributes) */
  function onAllyLost(t) { t.morale = Math.max(0, (t.morale == null ? 50 : t.morale) - CONFIG.MORALE.allyLoss * statF(t, 'morale', -0.06)); }

  function insideHazard(t, h) {
    if (h.kind === 'sector') return h.sectors.includes(Geo.sectorAt(t.x, t.y));
    const d = Util.dist(t.x, t.y, h.x, h.y);
    if (h.kind === 'outside') return d > h.r;
    return d < h.r;
  }
  function applyHazards(t, dt, hazards) {
    let threatened = false;
    const margin = CONFIG.HAZARD_WARNING_MARGIN * statF(t, 'stealth', 0.08);
    for (const h of hazards) {
      const inside = insideHazard(t, h);
      let near = inside;
      if (h.kind === 'circle') { const d = Util.dist(t.x, t.y, h.x, h.y); near = d < h.r + margin; if (inside && h.push) { const nx = (t.x - h.x) / (d || 1), ny = (t.y - h.y) / (d || 1); t.x += nx * h.push * dt; t.y += ny * h.push * dt; } }
      else if (h.kind === 'outside') near = Math.hypot(t.x, t.y) > h.r - margin;
      if (inside && h.dmg > 0) { const resist = h.resist === 'swimming' ? statF(t, 'swimming', -CONFIG.STAT_EFFECT.swimFlood) : h.resist === 'climbing' ? statF(t, 'climbing', -CONFIG.STAT_EFFECT.climbMutts) : statF(t, 'survival', -0.05); damage(t, h.dmg * dt * Math.max(0.3, resist), h.cause, true); if (t.status !== 'alive') return; }
      if (near) threatened = true;
    }
    if (threatened && t.action !== 'fleeing' && t.stunned <= 0) startFlee(t, hazards);
  }
  function nearHazard(t) { return Events.getHazards().concat(Phases.getHazards()).some(h => { if (h.kind === 'sector') return h.sectors.includes(Geo.sectorAt(t.x, t.y)); const d = Util.dist(t.x, t.y, h.x, h.y); return h.kind === 'outside' ? d > h.r - 120 : d < h.r + 120; }); }

  function startFlee(t, hazards) {
    const candidates = [{ x: 0, y: 0, k: 0 }];
    for (let k = 1; k <= 12; k++) { const c = Geo.center(k, 0.5); candidates.push({ x: c.x, y: c.y, k }); }
    const safe = candidates.filter(c => !hazards.some(h => {
      if (h.kind === 'sector') return h.sectors.includes(c.k);
      if (h.kind === 'outside') return Math.hypot(c.x, c.y) > h.r - 120;
      return Util.dist(c.x, c.y, h.x, h.y) < h.r + CONFIG.HAZARD_WARNING_MARGIN + 60;
    }));
    const pool = safe.length ? safe : candidates;
    pool.sort((a, b) => Util.dist(t.x, t.y, a.x, a.y) - Util.dist(t.x, t.y, b.x, b.y));
    const best = pool[0];
    t.fleeTarget = { x: best.x + Util.rand(-60, 60), y: best.y + Util.rand(-60, 60) };
    t.fleeTimer = CONFIG.FLEE_DURATION_MIN;
    if (t.action === 'fighting') breakFight(t);
    t.action = 'fleeing';
  }

  function terrainMult(t) {
    const E = CONFIG.STAT_EFFECT, b = Geo.biomeAt(t.x, t.y), kind = Geo.kindAt(t.x, t.y);
    if (b === 'mountain') return Util.clamp(CONFIG.TERRAIN_SPEED.mountain * statF(t, 'climbing', E.climbMountain), 0.4, 1.1);
    if (kind === 'water') return Util.clamp(CONFIG.TERRAIN_SPEED.water * statF(t, 'swimming', E.swimWater), 0.3, 1.1);
    if (kind === 'wet') return Util.clamp(CONFIG.TERRAIN_SPEED.wet * statF(t, 'swimming', E.swimWater * 0.4), 0.5, 1.1);
    return CONFIG.TERRAIN_SPEED.dry;
  }
  function moveSpeed(t) { return t.speed * settingMult('speed') * statF(t, 'speed', CONFIG.STAT_EFFECT.speedMove) * terrainMult(t) * (t.energy < 15 ? CONFIG.NEEDS.exhaustedSpeed : 1) * (t.hunger > CONFIG.STARVE_THRESHOLD ? 0.7 : 1); }

  function decideAndMove(t, dt, light) {
    if (t.stunned > 0) { t.stunned -= dt; t.action = 'tangled'; if (t.stunned <= 0) startIdle(t, 2, 5); return; }
    if (t.action === 'fighting') return;

    if (gameState.blackout) {
      if (!t.target || gameState.elapsed >= t.retargetAt || arrived(t, t.target)) {
        const a = Math.random() * TAU; t.target = { x: t.x + Math.cos(a) * 140, y: t.y + Math.sin(a) * 140 };
        t.retargetAt = gameState.elapsed + Util.randRange(CONFIG.MOVE.blackoutRetargetMin);
      }
      t.action = 'stumbling';
      steer(t, t.target, moveSpeed(t) * 0.6, dt);
      return;
    }
    if (t.action === 'stumbling') { startIdle(t, 3, 8); return; }

    if (t.action === 'fleeing') {
      t.fleeTimer -= dt;
      if (t.fleeTimer <= 0 || arrived(t, t.fleeTarget)) startIdle(t, 5, 15);
      else steer(t, t.fleeTarget, moveSpeed(t) * CONFIG.FLEE_SPEED_MULT * statF(t, 'speed', CONFIG.STAT_EFFECT.speedFlee), dt);
      return;
    }

    if (gameState.stage === 'bloodbath') { bloodbath(t, dt); return; }

    const night = light < CONFIG.NIGHT_LIGHT_THRESHOLD;
    const wantsRest = night || t.energy < 10;
    if (wantsRest && t.action !== 'resting' && !gameState.feast && Math.random() < CONFIG.REST_RATE_AT_NIGHT * dt * (t.energy < 10 ? 3 : 1)) { t.action = 'resting'; t.target = null; }
    if ((!wantsRest || gameState.feast) && t.action === 'resting' && (t.energy > 60 || !night) && !night) startIdle(t, 3, 10);
    if (t.action === 'resting') {
      const bonus = (t.inventory.includes('sleeping bag') || t.inventory.includes('blanket') ? 2 : 1) * statF(t, 'survival', 0.1) * statF(t, 'crafting', CONFIG.STAT_EFFECT.craftRest) * moraleF(t, CONFIG.MORALE.restMin, CONFIG.MORALE.restSpan);
      t.health = Math.min(100, t.health + CONFIG.REST_REGEN * dt * bonus);
      return;
    }

    if (gameState.feast && Geo.cornDist(t.x, t.y) < CORN_R + 160) { Betting.onFeastArrival(t); if (Math.random() < CONFIG.FEAST_GRAB_CHANCE * dt && t.inventory.length < 6) grab(t); }

    if (t.action === 'idle') { if (gameState.elapsed >= t.idleUntil) pickTarget(t); return; }
    if (!t.target) { pickTarget(t); return; }
    if (arrived(t, t.target)) { arrive(t); return; }
    steer(t, t.target, moveSpeed(t), dt);
  }

  /* pause between destinations */
  function startIdle(t, lo, hi) { t.action = 'idle'; t.target = null; t.idleUntil = gameState.elapsed + Util.rand(lo, hi); }

  /* gentle steering: turn the heading toward the destination with a limited turn rate */
  function steer(t, p, speed, dt) {
    if (!p) return;
    const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    const desired = Math.atan2(dy, dx);
    let diff = desired - t.heading;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    const maxTurn = CONFIG.MOVE.turnRate * dt * (d < 60 ? 3 : 1);
    t.heading += Util.clamp(diff, -maxTurn, maxTurn);
    const slow = Math.abs(diff) > Math.PI / 2 ? 0.5 : 1;
    const step = Math.min(d, speed * slow * dt);
    t.x += Math.cos(t.heading) * step; t.y += Math.sin(t.heading) * step;
    const cx = Math.cos(t.heading);
    if (Math.abs(cx) > 0.2) t.facing = cx >= 0 ? 1 : -1;
  }

  function bloodbath(t, dt) {
    const near = Geo.cornDist(t.x, t.y) < CORN_R + 120;
    if (near && Math.random() < CONFIG.BLOODBATH_GRAB_CHANCE * dt && t.inventory.length < 4) grab(t);
    if (t.action === 'idle') { if (gameState.elapsed >= t.idleUntil) t.target = null; else return; }
    if (!t.target) {
      const a = Math.random() * TAU, r = Math.random() < 0.6 ? CORN_R + Math.random() * 100 : Math.random() * CONFIG.BLOODBATH_RADIUS;
      t.target = { x: CORN.x + Math.cos(a) * r, y: CORN.y + Math.sin(a) * r };
      t.action = r < CORN_R + 100 ? 'grabbing' : 'wandering';
    }
    if (arrived(t, t.target)) { startIdle(t, CONFIG.MOVE.bloodbathIdleMin[0], CONFIG.MOVE.bloodbathIdleMin[1]); return; }
    steer(t, t.target, moveSpeed(t) * 1.2, dt);
  }
  function grab(t) {
    const item = Util.pick(CONFIG.BLOODBATH_ITEMS);
    giveItem(t, item);
    Effects.text(t.x, t.y, '+ ' + item, '#ffd36b');
    if (Math.random() < 0.5) Feed.push('grab', { A: t, item, x: t.x, y: t.y });
  }

  function forage(t) {
    const N = CONFIG.NEEDS, E = CONFIG.STAT_EFFECT, kind = Geo.kindAt(t.x, t.y);
    // lucky tributes stumble on supplies; crafty ones build traps and nets
    if (Math.random() < 0.06 * statF(t, 'luck', E.luckFind) && t.inventory.length < 6) { const item = Util.pick(CONFIG.BLOODBATH_ITEMS); giveItem(t, item); Effects.text(t.x, t.y, '+ ' + item, '#ffd36b'); if (Math.random() < 0.6) Feed.push('item_found', { A: t, item, x: t.x, y: t.y }); }
    else if (stat(t, 'crafting') >= 6 && Math.random() < E.craftChance * statF(t, 'crafting', 0.2) && !t.inventory.includes('trapkit') && !t.inventory.includes('net')) { const item = Math.random() < 0.6 ? 'trapkit' : 'net'; giveItem(t, item); Effects.text(t.x, t.y, 'crafted ' + item, '#ffd36b'); Feed.push('craft', { A: t, item, x: t.x, y: t.y }); }
    if (t.action === 'drinking') {
      const chance = (N.waterFindChance[kind] || 0.3) * (modOn('scarceWater') ? 0.5 : 1) * statF(t, 'swimming', 0.05);
      if (Math.random() < chance) { t.thirst = Math.max(0, t.thirst - N.drinkRelief); Effects.text(t.x, t.y, 'found water', '#4fa3e3'); }
      return;
    }
    if (t.action === 'searching' && Math.random() < CONFIG.FOOD_FOUND_CHANCE * statF(t, 'survival', 0.08) * statF(t, 'luck', 0.04)) {
      if (modOn('poisonFood') && Math.random() < 0.25) { damage(t, 12, 'ate poisonous berries'); Effects.text(t.x, t.y, 'poison berries!', '#c56cf0'); if (t.status === 'alive') Feed.push('poison', { A: t, x: t.x, y: t.y }); }
      else { t.hunger = Math.max(0, t.hunger - CONFIG.FOOD_HUNGER_RELIEF); Effects.text(t.x, t.y, 'found food', '#5ad17a'); }
    }
  }
  /* reached the destination: consequences, then a pause */
  function arrive(t) {
    forage(t);
    startIdle(t, CONFIG.MOVE.idleMin[0], CONFIG.MOVE.idleMin[1]);
  }

  function pickTarget(t) {
    const leader = Alliances.leaderOf(t);
    if (t.thirst > 55 && Math.random() < 0.7) { t.action = 'drinking'; t.target = nearestWaterPoint(t); }
    else if (gameState.feast && Math.random() < CONFIG.FEAST_PULL) { t.action = 'searching'; t.target = pointNearCornucopia(); }
    else if (leader && leader.id !== t.id && Math.random() < 0.7) { t.action = 'following'; t.target = { x: leader.x + Util.rand(-CONFIG.ALLIANCE.followDist, CONFIG.ALLIANCE.followDist), y: leader.y + Util.rand(-CONFIG.ALLIANCE.followDist, CONFIG.ALLIANCE.followDist) }; }
    else if (Math.random() < CONFIG.SEARCH_CHANCE || t.hunger > 60) { t.action = 'searching'; t.target = Math.random() < 0.5 ? pointNearCornucopia() : pointNear(t, 250); }
    else { t.action = 'wandering'; t.target = Math.random() < CONFIG.HOME_SECTOR_PREFERENCE ? Geo.randomPointInSector(t.homeSector) : Geo.randomPointInArena(); }
    const w = gameState.wall;
    if (w) { const d = Math.hypot(t.target.x, t.target.y), lim = w.radius - 60; if (d > lim) { t.target.x *= lim / d; t.target.y *= lim / d; } }
    if (leader && leader.id !== t.id && Util.dist(t.x, t.y, leader.x, leader.y) > 220) { t.action = 'following'; t.target = { x: leader.x, y: leader.y }; }
  }
  /* nearest wet/water cell on the biome grid (sampled on a coarse lattice) */
  function nearestWaterPoint(t) {
    let best = null, bd = Infinity;
    for (let y = -ARENA_R + 60; y <= ARENA_R - 60; y += 90) for (let x = -ARENA_R + 60; x <= ARENA_R - 60; x += 90) {
      if (Math.hypot(x, y) > ARENA_R - 60) continue;
      const kind = Geo.kindAt(x, y); if (kind === 'dry') continue;
      const d = Util.dist(t.x, t.y, x, y) * (kind === 'water' ? 1 : 1.6); if (d < bd) { bd = d; best = { x, y }; }
    }
    return best ? { x: best.x + Util.rand(-40, 40), y: best.y + Util.rand(-40, 40) } : pointNear(t, 200);
  }
  function pointNearCornucopia() { const a = Math.random() * TAU, r = CORN_R + 20 + Math.random() * 120; return { x: CORN.x + Math.cos(a) * r, y: CORN.y + Math.sin(a) * r }; }
  function pointNear(t, range) { const a = Math.random() * TAU, r = 60 + Math.random() * range; return { x: t.x + Math.cos(a) * r, y: t.y + Math.sin(a) * r }; }
  function arrived(t, p) { return !p || Util.dist(t.x, t.y, p.x, p.y) < 14; }
  function clampToArena(t) {
    const d = Math.hypot(t.x, t.y), lim = ARENA_R - 25;
    if (d > lim) { t.x = t.x / d * lim; t.y = t.y / d * lim; t.target = null; if (t.action === 'fleeing') t.fleeTimer = 0; t.heading += Math.PI; }
    if (!isFinite(t.x) || !isFinite(t.y)) { t.x = 0; t.y = 0; }
  }

  /* ---- duels: 3–5 rounds, one round per in-game minute, visible on the map and in one feed card ---- */
  function fightMult(a, b) {
    let m = gameState.stage === 'bloodbath' ? CONFIG.BLOODBATH_FIGHT_MULT : gameState.feast ? CONFIG.FEAST_FIGHT_MULT : 1;
    if (modOn('careers') && (CONFIG.CAREER_DISTRICTS.includes(a.district) || CONFIG.CAREER_DISTRICTS.includes(b.district))) m *= 2;
    return m;
  }
  function weaponDef(t) { const w = weaponOf(t); return w ? { key: w, ...CONFIG.WEAPONS[w] } : { key: null, ...CONFIG.DUEL.fists }; }
  function fightOf(t) { return gameState.fights.find(f => f.id === t.fightId) || null; }
  function updateFights(alive, dt) {
    for (const t of alive) t.fightCooldown = Math.max(0, t.fightCooldown - dt);
    for (const f of [...gameState.fights]) { f.timer -= dt; if (f.timer <= 0) { f.timer = CONFIG.DUEL.roundMinutes; doRound(f); } }
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i];
      if (!canFight(a)) continue;
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j];
        if (!canFight(b) || (a.alliance && a.alliance === b.alliance)) continue;
        if (Util.dist(a.x, a.y, b.x, b.y) >= CONFIG.FIGHT_DISTANCE) continue;
        const chance = CONFIG.FIGHT_CHANCE_PER_MIN * dt * fightMult(a, b) * statF(a, 'stealth', -0.05) * statF(b, 'stealth', -0.05) * (Geo.isCover(b.x, b.y) ? 0.8 : 1);
        if (Math.random() < chance) { startFight(a, b); break; }
      }
    }
  }
  function canFight(t) { return t.status === 'alive' && t.fightCooldown <= 0 && t.stunned <= 0 && !['fighting', 'fleeing', 'resting'].includes(t.action); }
  function startFight(a, b, bonus) {
    const f = { id: nextId(), a: a.id, b: b.id, round: 0, rounds: Util.randInt(CONFIG.DUEL.rounds[0], CONFIG.DUEL.rounds[1]), timer: CONFIG.DUEL.roundMinutes * 0.5, dealt: { [a.id]: 0, [b.id]: 0 }, bonus: bonus || 1, over: false, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, startedAt: gameState.elapsed };
    gameState.fights.push(f);
    a.action = b.action = 'fighting'; a.fightId = b.fightId = f.id; a.target = b.target = null;
    a.facing = b.x >= a.x ? 1 : -1; b.facing = -a.facing;
    Effects.clash(f.x, f.y);
    Sound.clash();
    const k = Geo.sectorAt(a.x, a.y);
    logEvent(`${a.name} (D${a.district}) and ${b.name} (D${b.district}) clash in Sector ${k || 'Cornucopia'}`, 'fight');
    f.card = Feed.push('duel', { A: a, B: b, x: f.x, y: f.y, text: bonus ? `${a.name} ambushes ${b.name}! A duel begins in ${Feed.sectorName(k)}.` : `${a.name} and ${b.name} square up in ${Feed.sectorName(k)}. Duel!` });
    Betting.onFightStart(f, a, b);
    Director.onDrama('event');
    return f;
  }
  function forceFight(a, b, bonus) {
    if (a.status !== 'alive' || b.status !== 'alive') return;
    if (a.action === 'fighting') breakFight(a);
    if (b.action === 'fighting') breakFight(b);
    a.fightCooldown = b.fightCooldown = 0; a.stunned = b.stunned = 0;
    startFight(a, b, bonus);
  }
  function breakFight(t) { const f = fightOf(t); if (f) endFight(f, 'interrupted'); }

  /* one round of a duel */
  function doRound(f) {
    const a = tributeById(f.a), b = tributeById(f.b);
    if (!a || !b || a.status !== 'alive' || b.status !== 'alive') { endFight(f, 'over'); return; }
    f.round++;
    // who attacks this round: alternate, the ambusher strikes first
    const attacker = f.round % 2 === 1 ? a : b, defender = attacker === a ? b : a;
    const W = weaponDef(attacker), D = CONFIG.DUEL, E = CONFIG.STAT_EFFECT, kind = Geo.kindAt(defender.x, defender.y), biome = Geo.biomeAt(defender.x, defender.y);
    const forest = Geo.isCover(defender.x, defender.y), water = kind === 'water';
    attacker.facing = defender.x >= attacker.x ? 1 : -1; defender.facing = -attacker.facing;
    // flee check: a hurt defender may slip away (stealth + forest help)
    if (defender.health < D.fleeHealth && Math.random() < D.fleeBase + 0.03 * (stat(defender, 'stealth') - 5) + E.speedFleeDuel * (stat(defender, 'speed') - 5) + (forest ? 0.1 : 0) + (biome === 'mountain' ? 0.03 * (stat(defender, 'climbing') - 5) : 0)) {
      Feed.append(f.card, `${defender.name} slips away ${forest ? 'into the trees' : 'into the open'}, injured but alive.`);
      Effects.text(defender.x, defender.y, 'ESCAPES', '#f3edd8');
      endFight(f, 'fled', defender);
      return;
    }
    // ally jumps in
    const helpers = Alliances.allies(defender).filter(c => c.status === 'alive' && c.action !== 'fighting' && Util.dist(c.x, c.y, defender.x, defender.y) < D.allyRange);
    if (helpers.length && Math.random() < D.allyChance) {
      const c = Util.pick(helpers), dmg = Math.round(D.allyDamage * statF(c, 'strength', 0.08));
      Feed.append(f.card, `${c.name} jumps in to help ${defender.name}! ${attacker.name} takes ${dmg}.`);
      Effects.clash(attacker.x, attacker.y); Effects.text(attacker.x, attacker.y, '-' + dmg, '#ff6b6b');
      c.target = { x: defender.x, y: defender.y }; c.action = 'following';
      f.dealt[defender.id] += dmg;
      damage(attacker, dmg, `lost a fight with ${c.name}`, true, c.id, 'with help from an ally');
      if (attacker.status !== 'alive') { endFight(f, 'over'); return; }
    }
    const skill = W.kind === 'ranged' ? statF(attacker, 'aim', E.aimAccuracy) : statF(attacker, 'strength', 0.05);
    const hitChance = Util.clamp(W.accuracy * skill * moraleF(attacker, CONFIG.MORALE.fightMin, CONFIG.MORALE.fightSpan) * (0.8 + 0.2 * attacker.energy / 100) * (f.bonus > 1 && f.round === 1 ? 1.25 : 1) - (water ? 0.1 * (1 - 0.1 * (stat(attacker, 'swimming') - 5)) : 0), 0.15, 0.95);
    const dodge = Util.clamp(D.dodgeBase + 0.03 * (stat(defender, 'stealth') - 5) + (forest ? 0.1 : 0) - (water ? 0.08 : 0), 0.03, 0.6);
    const block = defender.inventory.includes('shield') ? CONFIG.WEAPONS.shield.block : 0;
    const roll = Math.random();
    let line;
    if (W.anim && W.anim !== 'slash') Effects.projectile(attacker.x, attacker.y, defender.x, defender.y, W.anim);
    if (roll < dodge) { line = `${defender.name} dodges ${attacker.name}'s ${W.key ? W.key : 'swing'}.`; Effects.text(defender.x, defender.y, 'DODGE', '#f3edd8'); Sound.whoosh(); }
    else if (roll < dodge + block) { line = `${defender.name} blocks with the shield. Clang!`; Effects.text(defender.x, defender.y, 'BLOCKED', '#8fd0ff'); Sound.thud(); }
    else if (Math.random() < hitChance) {
      const crit = Math.random() < D.critChance + E.luckCrit * (stat(attacker, 'luck') - 5);
      const dmg = Math.round(W.damage * statF(attacker, 'strength', 0.08) * Util.rand(0.8, 1.2) * (crit ? D.critMult : 1));
      const how = Util.pick(W.how);
      line = `${attacker.name} ${crit ? 'lands a CRITICAL hit ' : 'hits '}${how} — ${defender.name} takes ${dmg}.`;
      Effects.clash(defender.x, defender.y); Effects.text(defender.x, defender.y, (crit ? 'CRIT -' : '-') + dmg, crit ? '#e6b03e' : '#ff6b6b');
      Sound.clash();
      f.dealt[attacker.id] += dmg;
      if (W.stun && defender.status === 'alive') { defender.stunned = W.stun + (stat(attacker, 'crafting') >= 7 ? 1 : 0); }
      defender.lastWeapon = W.key || 'none';
      damage(defender, dmg, `lost a fight with ${attacker.name}`, true, attacker.id, how);
      if (defender.status !== 'alive') { Feed.append(f.card, line); endFight(f, 'over'); return; }
    } else { line = `${attacker.name} ${W.key && W.kind === 'ranged' ? 'misses the shot' : 'swings and misses'}.`; Effects.text(attacker.x, attacker.y, 'MISS', '#f3edd8'); }
    Feed.append(f.card, line);
    if (f.round >= f.rounds) endFight(f, 'rounds');
  }

  function endFight(f, reason, fled) {
    const i = gameState.fights.indexOf(f);
    if (i < 0) return;
    gameState.fights.splice(i, 1);
    const a = tributeById(f.a), b = tributeById(f.b);
    for (const t of [a, b]) if (t) { t.fightId = null; t.fightCooldown = CONFIG.FIGHT_COOLDOWN_MIN; if (t.status === 'alive' && t.action === 'fighting') startIdle(t, 2, 8); }
    let winner = null, loser = null;
    if (a && b && a.status === 'alive' && b.status === 'alive') {
      winner = f.dealt[a.id] >= f.dealt[b.id] ? a : b; loser = winner === a ? b : a;
      if (fled) { loser = fled; winner = fled === a ? b : a; }
      if (reason === 'rounds') { Feed.append(f.card, `${winner.name} wins the duel on points. ${loser.name} limps away.`); Effects.text(winner.x, winner.y, 'WINS', '#e6b03e'); }
      winner.sponsorBoost += CONFIG.SPONSOR_BOOSTS.fightWin;
      logEvent(`${winner.name} wins the duel against ${loser.name}`, 'fight');
      if (reason !== 'interrupted' && loser.status === 'alive') { loser.fleeTarget = { x: loser.x + (loser.x - winner.x) * 3 + Util.rand(-40, 40), y: loser.y + (loser.y - winner.y) * 3 + Util.rand(-40, 40) }; loser.fleeTimer = 12; loser.action = 'fleeing'; }
    } else if (a && b) { winner = a.status === 'alive' ? a : b; loser = winner === a ? b : a; }
    for (const t of [a, b]) if (t && t.status === 'alive') { t.energy = Math.max(0, t.energy - 10); }
    Betting.onFightEnd(f, winner, loser);
    if (f.card) f.card.done = false;
  }

  /* ---- damage & elimination ---- */
  function damage(t, amount, cause, silent, attackerId, how) {
    if (t.status !== 'alive' || amount <= 0) return;
    t.health -= amount;
    t.lastHit = 2;
    if (!silent || amount >= 3) t.hurtT = CONFIG.HURT_FLASH_S;
    t.lastAttacker = attackerId || null; t.lastHow = how || '';
    if (!silent) Effects.text(t.x, t.y, '-' + Math.round(amount), '#ff6b6b');
    if (t.health <= 0) { t.health = 0; eliminate(t, cause); }
  }
  function eliminate(t, cause) {
    t.status = 'eliminated'; t.action = 'eliminated'; t.cause = cause || 'unknown causes';
    t.eliminatedAt = { day: gameState.time.day, minute: gameState.time.minute, elapsed: gameState.elapsed };
    const f = fightOf(t); if (f) endFight(f, 'over');
    t.fightId = null; t.target = null; t.dx = t.x; t.dy = t.y;
    gameState.cannons++;
    gameState.cannonFlash = 1;
    Effects.poof(t.x, t.y, colorOf(t.district));
    Sound.cannon();
    const killer = t.lastAttacker ? tributeById(t.lastAttacker) : null;
    if (killer && /lost a fight/.test(t.cause)) {
      killer.eliminations++; killer.sponsorBoost += CONFIG.SPONSOR_BOOSTS.elimination;
      t.how = t.lastHow || 'in a duel';
      killer.record.push({ victim: t.name, victimId: t.id, how: t.how, day: gameState.time.day, minute: gameState.time.minute });
      t.cause = `eliminated by ${killer.name} ${t.how}`;
      Feed.push('eliminated_by', { A: t, B: killer, how: t.how, x: t.x, y: t.y });
    } else { t.how = ''; Feed.push('eliminated_hazard', { A: t, hazard: Feed.hazardName(t.cause), x: t.x, y: t.y }); }
    Alliances.onEliminated(t);
    Replay.mark(killer && /lost a fight/.test(cause || '') ? `${killer.name} eliminates ${t.name} — ${Feed.sectorName(Geo.sectorAt(t.x, t.y))}` : `${t.name} didn't survive the ${Feed.hazardName(t.cause)} — ${Feed.sectorName(Geo.sectorAt(t.x, t.y))}`, t.x, t.y, 'elimination');
    logEvent(`CANNON — ${t.name} (District ${t.district}) has been eliminated: ${t.cause}`, 'cannon');
    Betting.onElimination(t, killer);
    Director.onDrama('elimination');
    UI.markDirty('tributes');
    Game.checkVictory();
  }

  /* ---- hit testing & drawing (procedural sprites at the display position) ---- */
  function hitTest(sx, sy, radiusPx) {
    let best = null, bestD = radiusPx;
    for (const t of gameState.tributes) { const [x, y] = t.rx != null ? [t.rx, t.ry] : Camera.toScreen(t.dx, t.dy), d = Math.hypot(x - sx, y - (sy + radiusPx * 0.6)); if (d < bestD) { best = t; bestD = d; } }
    return best;
  }
  function isFollowed(t) { return gameState.followed.includes(t.slotKey); }
  function animOf(t) {
    if (t.status !== 'alive') return 'idle';
    if (gameState.stage === 'victory' && t.id === gameState.victory.winnerId) return 'celebrate';
    if (t.celebrateT > 0) return 'celebrate';
    if (t.action === 'fighting') return 'fight';
    if (t.action === 'resting') return 'rest';
    if (t.action === 'tangled') return 'tangled';
    if (MOVING.includes(t.action)) return 'walk';
    return 'idle';
  }

  /* group tributes that stand within OVERLAP.clusterPx of each other (screen space) and spread each group on a ring */
  function layout(alive) {
    const O = CONFIG.OVERLAP, pts = alive.map(t => { const [sx, sy] = Camera.toScreen(t.dx, t.dy); return { t, sx, sy, g: -1 }; });
    const groups = [];
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].g >= 0) continue;
      const g = groups.length, stack = [i]; pts[i].g = g; const members = [];
      while (stack.length) { const a = stack.pop(); members.push(pts[a]); for (let b = 0; b < pts.length; b++) if (pts[b].g < 0 && Math.hypot(pts[b].sx - pts[a].sx, pts[b].sy - pts[a].sy) < O.clusterPx) { pts[b].g = g; stack.push(b); } }
      groups.push(members);
    }
    for (const m of groups) {
      if (m.length === 1) { m[0].rx = m[0].sx; m[0].ry = m[0].sy; continue; }
      const cx = m.reduce((s, p) => s + p.sx, 0) / m.length, cy = m.reduce((s, p) => s + p.sy, 0) / m.length;
      const r = Math.max(O.ringMin, O.ringPer * m.length);
      m.sort((a, b) => a.t.id - b.t.id);
      m.forEach((p, k) => { const a = -Math.PI / 2 + k / m.length * TAU; p.rx = cx + Math.cos(a) * r; p.ry = cy + Math.sin(a) * r * 0.6; });
    }
    for (const p of pts) { p.t.rx = p.rx; p.t.ry = p.ry; }
    return { pts, groups };
  }

  function draw(ctx, nowS, list) {
    const zoom = gameState.camera.zoom, h = Sprite.size(zoom), u = h / 24, O = CONFIG.OVERLAP;
    const showNames = gameState.layers.names !== false && zoom >= CONFIG.NAME_TAG_ZOOM;
    const items = (list || gameState.tributes);
    ctx.save();
    if (gameState.blackout) ctx.globalAlpha = 0.45;
    for (const t of items) if (t.status !== 'alive') { t.rx = null; const [sx, sy] = Camera.toScreen(t.dx, t.dy); Sprite.star(ctx, sx, sy, 8 * u, t.district); }
    const alive = items.filter(t => t.status === 'alive');
    const { pts, groups } = layout(alive);
    // draw order: by render y (nearer on top), followed / selected always last
    const prio = p => (p.t.id === gameState.selectedTributeId ? 2 : isFollowed(p.t) ? 1 : 0);
    pts.sort((a, b) => prio(a) - prio(b) || a.ry - b.ry);
    for (const p of pts) {
      const t = p.t, sx = p.rx, sy = p.ry;
      const selected = t.id === gameState.selectedTributeId, hovered = t.id === gameState.hoverTributeId, followed = isFollowed(t);
      if (followed || selected || hovered) { ctx.strokeStyle = selected ? '#ffffff' : followed ? O.outlineFollowed : '#f3edd8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(sx, sy, 9 * u, 3.5 * u, 0, 0, TAU); ctx.stroke(); }
      const al = t.alliance ? Alliances.byId(t.alliance) : null;
      if (followed) { ctx.save(); ctx.shadowColor = O.outlineFollowed; ctx.shadowBlur = 6; Sprite.draw(ctx, t, sx, sy, h, nowS, { anim: animOf(t), facing: t.facing, weapon: weaponOf(t), shield: t.inventory.includes('shield'), allianceColor: al ? al.color : null, hurt: t.hurtT > 0 }); ctx.restore(); }
      else Sprite.draw(ctx, t, sx, sy, h, nowS, { anim: animOf(t), facing: t.facing, weapon: weaponOf(t), shield: t.inventory.includes('shield'), allianceColor: al ? al.color : null, hurt: t.hurtT > 0 });
      if (t.action === 'resting') Sprite.zzz(ctx, sx, sy, u, nowS);
      if (t.health < 100) { const bw = 18 * u, bh = 3; ctx.fillStyle = '#1d2330'; ctx.fillRect(sx - bw / 2 - 1, sy - 35 * u - 1, bw + 2, bh + 2); ctx.fillStyle = t.health > 50 ? '#3f8f4f' : t.health > 25 ? '#e6b03e' : '#c0392b'; ctx.fillRect(sx - bw / 2, sy - 35 * u, bw * t.health / 100, bh); }
      if (t.action === 'fleeing') { ctx.fillStyle = '#c0392b'; ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', sx + 9 * u, sy - 32 * u); }
    }
    // name tags: one per group, collision-avoided (shift up when overlapping an earlier tag)
    ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.textAlign = 'center';
    const tags = [];
    for (const m of groups) {
      const important = m.filter(p => p.t.id === gameState.selectedTributeId || p.t.id === gameState.hoverTributeId || isFollowed(p.t));
      if (!showNames && !important.length) continue;
      const lead = important[0] || m[0], first = lead.t.name.split(' ')[0];
      const text = m.length > 1 ? `${first} + ${m.length - 1}` : first;
      const cx = m.reduce((s, p) => s + p.rx, 0) / m.length, cy = Math.max(...m.map(p => p.ry));
      tags.push({ text, x: cx, y: cy + 5 * u, w: ctx.measureText(text).width + 10, gold: important.some(p => isFollowed(p.t)), sel: important.length > 0 });
    }
    tags.sort((a, b) => a.y - b.y);
    const placed = [];
    for (const tg of tags) {
      let guard = 0;
      while (guard++ < 12 && placed.some(q => Math.abs(q.x - tg.x) < (q.w + tg.w) / 2 + 2 && Math.abs(q.y - tg.y) < O.tagH + O.tagGap)) tg.y -= O.tagH + O.tagGap;
      placed.push(tg);
      ctx.fillStyle = '#1d2330'; ctx.fillRect(tg.x - tg.w / 2 - 1, tg.y - 1, tg.w + 2, O.tagH);
      ctx.fillStyle = tg.gold ? '#e6b03e' : '#f3edd8'; ctx.fillRect(tg.x - tg.w / 2, tg.y, tg.w, O.tagH - 2);
      ctx.fillStyle = '#1d2330'; ctx.textBaseline = 'top'; ctx.fillText(tg.text, tg.x, tg.y + 1);
    }
    ctx.textBaseline = 'middle';
    ctx.restore();
  }

  return { generate, randomName, update, updateVisual, damage, eliminate, hitTest, draw, colorOf, inkOn, actionLabel, onAllyLost, moraleF, terrainMult, startFlee, stat, statF, giveItem, forceFight, status, weaponOf, nearHazard, isFollowed, animOf };
})();
