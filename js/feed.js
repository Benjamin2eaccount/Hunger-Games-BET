/* ============================================================
   feed.js — the Live Feed: event cards with a tiny animated
   scene, ~60 PG text templates, flavour events, click-to-focus.
   Placeholders: {A} {B} {item} {sector} {hazard} {day}
   ============================================================ */
const Feed = (() => {
  const T = {
    fight_start: ['{A} and {B} clash in {sector}!', '{A} picks a fight with {B} near {sector}. Sticks are involved.', '{A} and {B} square up. Nobody blinks.'],
    fight_win: ['{A} beats {B} {how}. {B} limps away muttering.', '{A} wins {how} and takes the high ground. {B} retreats.', '{A} gets the better of {B} {how}.'],
    eliminated_by: ['{A} was eliminated by {B} {how}.', '{A} was eliminated by {B} {how} in {sector}.'],
    poison: ['{A} eats the wrong berries in {sector}. Stomach ache incoming.', '{A} learns that shiny red berries are a trap. Ouch.'],
    eliminated_hazard: ["{A} didn't survive the {hazard}.", "{A} didn't survive the {hazard}. The sponsors sigh."],
    alliance_form: ['{A} and {B} form an alliance.', "{A} and {B} shake hands. It's official: allies.", '{A} and {B} decide two heads are better than one.'],
    alliance_join: ["{A} joins {B}'s alliance.", '{A} is welcomed into the alliance by {B}. There are snacks.'],
    betrayal: ['{A} turns on {B} in the middle of the night!', '{A} betrays {B} and runs off with the supplies.', '{A} decides {B} is dead weight. Alliance over.'],
    alliance_leave: ['{A} quietly leaves the alliance while {B} sleeps.', '{A} hears a rumor and walks away from {B}.'],
    rumor: ['A whisper from the Gamemakers reaches {A}…', '{A} finds a mysterious note: "Your allies are plotting." Hmm.'],
    rumor_shrug: ['{A} hears the rumor and shrugs. Friends are friends.'],
    jealous: ['{A} sulks: why does {B} get all the parachutes? {A} leaves the alliance.', '{A} is jealous of {B}\'s gifts and storms off.'],
    share: ['{A} shares a {item} with {B}.', '{A} hands {B} a {item}. Teamwork!'],
    hunt: ['{A} and {B} hunt together in {sector}.', '{A} and {B} catch a very small fish and split it fairly.'],
    meal: ['{A} and {B} share a meal and talk about home.', '{A} and {B} roast berries. It does not work, but spirits are high.'],
    scary: ["{A} and {B} tell each other scary stories. {B} doesn't sleep.", '{A} tells {B} a ghost story. {A} is the one who gets scared.'],
    handshake: ['{A} teaches {B} a secret handshake.', '{A} and {B} invent a team cheer. It is terrible.'],
    braid: ["{A} braids {B}'s hair. Alliance morale is at an all-time high.", '{A} draws a moustache on sleeping {B}.'],
    steal: ["{A} steals supplies from {B}'s camp while {B} snores.", "{A} swipes {B}'s {item}. {B} notices nothing."],
    water: ['{A} finds a stream in {sector} and drinks like a camel.', '{A} collects rainwater in a leaf. Nature\'s cup.'],
    sleep: ['{A} climbs a tree and falls asleep. Snores echo across {sector}.', '{A} naps in a cave in {sector} and dreams of cake.'],
    lost: ['{A} gets hopelessly lost in {sector} and ends up where they started.', '{A} walks in circles for an hour in {sector}.'],
    sing: ['{A} sings loudly to keep spirits up. The birds leave.', '{A} hums the district anthem. Badly.'],
    item_found: ['{A} finds a {item} hidden under a rock in {sector}.', '{A} digs up a {item}. Lucky!'],
    craft: ['{A} crafts a {item} out of sticks and vines in {sector}.', '{A} spends an hour tinkering and ends up with a {item}.'],
    grab: ['{A} grabs a {item} from the Cornucopia.', '{A} sprints to the Cornucopia and snatches a {item}.'],
    gift: ['A silver parachute from {source} brings {A} {item}.', '{A} receives {item} from {source} and does a happy dance.'],
    trap: ['{A} walks right into the {hazard}.', 'The {hazard} goes off. {A} is not amused.'],
    event: ['{hazard} in {sector}! Tributes scatter.', 'The Gamemakers unleash a {hazard} on {sector}.'],
    lightning: ['Lightning strikes {sector}. {A} smells like toast.', '{A} is struck by lightning and now has very fluffy hair.'],
    shelter: ['{A} builds a tiny shelter out of twigs in {sector}. It looks terrible, but it\'s home.'],
    rocks: ['{A} practises throwing rocks at a tree. The tree wins.'],
    squirrel: ['{A} spots a squirrel in {sector}. They are now best friends.'],
    fish: ['{A} tries to catch fish with bare hands. The fish are not impressed.'],
    mapdraw: ['{A} draws a map of the arena in the mud. Then it rains.'],
    dance: ['{A} does a little dance to stay warm.'],
    stars: ['{A} counts the stars and loses count at 43.'],
    story: ['{A} tells themselves a bedtime story. It has a happy ending.'],
    rock: ['{A} finds a shiny rock in {sector} and names it Gerald.'],
    speech: ["{A} practises their victory speech. It's long."],
    stick: ['{A} sharpens a stick. Then sharpens it again.'],
    frog: ['{A} wakes up with a frog on their face. {sector} is weird.'],
    bloodbath: ['The Games begin! 24 tributes sprint from their pedestals.'],
    feast: ['A feast is announced. Tables of supplies appear at the Cornucopia.'],
    finale: ['The Gamemakers close the arena. A wall of fire creeps inward.'],
    night: ['Night falls over the arena. The anthem plays.'],
    day: ['The sun rises on Day {day}.'],
    victory: ['{A} is the victor of the Games!'],
    duel: ['{A} and {B} square up. Duel!'],
    feast_first: ['{A} is the first to reach the feast table and grabs the best bag.'],
  };
  const HAZARD_NAMES = { 'caught in a forest fire': 'forest fire', 'caught in the storm': 'thunderstorm', 'struck by lightning': 'lightning', 'caught by the lava flow': 'lava flow',
    'swept away by the flood': 'flood', 'overcome by poison fog': 'poison fog', 'stung by tracker jackers': 'tracker jacker swarm', 'caught by muttations': 'muttations',
    'caught by the closing wall of fire': 'wall of fire', 'ran out of food': 'hunger', 'stepped on a landmine': 'landmine', 'hit by a falling tree': 'falling tree',
    'fell into a pit trap': 'pit trap', 'tangled in a net trap': 'net trap', 'zapped by the electrified fence': 'electrified fence', 'flattened by a rolling boulder': 'boulder slide' };
  const PROP = { fight_start: 'star', fight_win: 'star', eliminated_by: 'poof', eliminated_hazard: 'poof', alliance_form: 'heart', alliance_join: 'heart', betrayal: 'broken',
    alliance_leave: 'broken', rumor: 'note', craft: 'tools', rumor_shrug: 'note', jealous: 'broken', share: 'bag', hunt: 'tools', meal: 'bag', scary: 'moon', handshake: 'heart', braid: 'heart', poison: 'question', duel: 'star', feast_first: 'table',
    steal: 'bag', water: 'drops', sleep: 'zzz', lost: 'question', sing: 'notes', item_found: 'bag', grab: 'bag', gift: 'parachute', trap: 'star', event: 'flames',
    lightning: 'bolt', shelter: 'tree', rocks: 'tree', squirrel: 'tree', fish: 'drops', mapdraw: 'question', dance: 'notes', stars: 'moon', story: 'zzz', rock: 'bag',
    speech: 'notes', stick: 'tools', frog: 'question', bloodbath: 'corn', feast: 'table', finale: 'wall', night: 'moon', day: 'sun', victory: 'crown' };
  const APART = new Set(['betrayal', 'alliance_leave', 'jealous', 'fight_win']);
  const els = new Map();                               // card id → DOM element
  let filter = 'all';
  const FILTERS = {
    all: () => true,
    mine: c => c.actors.some(id => { const t = tributeById(id); return t && gameState.followed.includes(t.slotKey); }),
    elims: c => c.kind.startsWith('eliminated') || c.kind === 'victory',
    alliances: c => /alliance|betrayal|jealous|share|rumor/.test(c.kind),
    sponsors: c => c.kind === 'gift',
  };
  function setFilter(f) { filter = FILTERS[f] ? f : 'all'; for (const [, el] of els) el.remove(); els.clear(); render(); }
  const FLAVOR_ONE = ['water', 'sleep', 'lost', 'sing', 'item_found', 'shelter', 'rocks', 'squirrel', 'fish', 'mapdraw', 'dance', 'stars', 'story', 'rock', 'speech', 'stick', 'frog'];
  const FLAVOR_TWO = ['hunt', 'meal', 'scary', 'handshake', 'braid', 'steal'];

  /* 'caught in the wildfire' → 'wildfire', 'ran out of water' → 'thirst', signature hazards included */
  function hazardName(cause) {
    if (!cause) return 'arena';
    if (HAZARD_NAMES[cause]) return HAZARD_NAMES[cause];
    if (/^ran out of water/.test(cause)) return 'thirst';
    if (/^lost a fight with /.test(cause) || /^eliminated by /.test(cause)) return 'duel';
    return cause.replace(/^(caught (in|by) the|swept away by the|overcome by the|stung by the|struck by|stepped on a|hit by a|fell into a|tangled in a|zapped by the|flattened by a|ate) /, '').replace(/^the /, '');
  }
  function sectorName(k) { return k === 0 ? 'the Cornucopia' : k > 0 ? 'Sector ' + k : 'the arena'; }
  function fill(tpl, d) {
    return tpl.replace(/\{A\}/g, d.A ? d.A.name : 'Someone').replace(/\{B\}/g, d.B ? d.B.name : 'someone').replace(/\{item\}/g, d.item || 'thing')
      .replace(/\{sector\}/g, sectorName(d.sector != null ? d.sector : d.A ? Geo.sectorAt(d.A.x, d.A.y) : -1)).replace(/\{hazard\}/g, d.hazard || 'arena').replace(/\{day\}/g, d.day || gameState.time.day)
      .replace(/\{how\}/g, d.how || 'in a duel').replace(/\{source\}/g, d.source || 'the sponsors');
  }

  /* ---- create a card ---- */
  function push(kind, d) {
    d = d || {};
    if (!T[kind]) return null;
    const A = d.A, B = d.B;
    const card = {
      id: nextId(), kind, text: d.text || fill(Util.pick(T[kind]), d), lines: [], day: gameState.time.day, minute: gameState.time.minute,
      actors: [A && A.id, B && B.id].filter(Boolean),
      x: d.x != null ? d.x : A ? A.x : 0, y: d.y != null ? d.y : A ? A.y : 0,
      bg: d.bg || (isNight() ? 'night' : kind === 'event' || kind === 'finale' ? 'fire' : kind === 'water' || kind === 'fish' ? 'water' : 'day'),
      prop: PROP[kind] || null, apart: APART.has(kind), born: Game.nowS,
    };
    if (kind === 'event' && d.kind) card.prop = { flood: 'wave', fog: 'cloud', storm: 'bolt', swarm: 'bee', mutts: 'mutt', blackout: 'moon', volcano: 'flames', fire: 'flames' }[d.kind] || 'flames';
    gameState.feed.unshift(card);
    if (gameState.feed.length > CONFIG.FEED_MAX) gameState.feed.length = CONFIG.FEED_MAX;
    UI.markDirty('feed');
    if (typeof Notify !== 'undefined') Notify.consider(card);
    return card;
  }

  /* add a line to an existing card (duel rounds) and refresh its text */
  function append(card, line) {
    if (!card) return;
    card.lines.push(line);
    card.born = Game.nowS; card.done = false;
    const el = els.get(card.id);
    if (el) { const t = el.querySelector('.fcard-text'); if (t) t.innerHTML = Util.escapeHtml(card.text) + '<br>' + card.lines.map(l => '› ' + Util.escapeHtml(l)).join('<br>'); }
    UI.markDirty('feed');
  }

  /* spectator tabs receive finished cards */
  function ingest(list) {
    const have = new Set(gameState.feed.map(c => c.id));
    const fresh = list.filter(c => !have.has(c.id)).map(c => ({ ...c, born: Game.nowS }));
    if (!fresh.length) return;
    gameState.feed = fresh.concat(gameState.feed).sort((a, b) => b.id - a.id).slice(0, CONFIG.FEED_MAX);
    UI.markDirty('feed');
    if (typeof Notify !== 'undefined') for (const c of fresh.slice(0, 3)) Notify.consider(c);
  }

  /* ---- flavour events: slice-of-life moments with small effects ---- */
  function flavorTick(dt) {
    gameState.flavorTimer -= dt * settingMult('events');
    if (gameState.flavorTimer > 0) return;
    gameState.flavorTimer = Util.randRange(CONFIG.FLAVOR_EVERY_MIN);
    const pool = aliveTributes().filter(t => !['fighting', 'fleeing', 'tangled'].includes(t.action));
    if (!pool.length) return;
    const A = Util.pick(pool);
    let B = null;
    const allies = Alliances.allies(A);
    if (allies.length) B = Util.pick(allies);
    else { const near = pool.filter(t => t !== A && Util.dist(t.x, t.y, A.x, A.y) < 140); if (near.length && Math.random() < 0.5) B = Util.pick(near); }
    const kind = B ? Util.pick(FLAVOR_TWO) : Util.pick(FLAVOR_ONE);
    const d = { A, B, sector: Geo.sectorAt(A.x, A.y) };
    switch (kind) {
      case 'water': A.hunger = Math.max(0, A.hunger - 15); break;
      case 'sleep': case 'story': A.health = Math.min(100, A.health + 4); break;
      case 'hunt': case 'meal': A.hunger = Math.max(0, A.hunger - 20); if (B) B.hunger = Math.max(0, B.hunger - 20); break;
      case 'item_found': d.item = Util.pick(CONFIG.BLOODBATH_ITEMS); NPC.giveItem(A, d.item); break;
      case 'lost': A.target = null; break;
      case 'steal': if (B && B.inventory.length) { d.item = B.inventory.pop(); NPC.giveItem(A, d.item); } else { d.item = 'nothing'; } break;
      default: break;
    }
    A.sponsorBoost = (A.sponsorBoost || 0) + CONFIG.SPONSOR_BOOSTS.flavor;
    push(kind, d);
  }

  /* ---- DOM ---- */
  function render() {
    const list = document.getElementById('feed-list');
    if (!list) return;
    const ids = new Set();
    for (let i = gameState.feed.length - 1; i >= 0; i--) {
      const c = gameState.feed[i];
      if (!FILTERS[filter](c)) continue;
      ids.add(c.id);
      if (els.has(c.id)) continue;
      const el = document.createElement('div');
      el.className = 'fcard kind-' + c.kind; el.dataset.id = c.id;
      el.innerHTML = `<canvas width="132" height="72"></canvas><div class="fcard-body"><div class="fcard-text">${Util.escapeHtml(c.text)}${(c.lines || []).map(l => '<br>› ' + Util.escapeHtml(l)).join('')}</div><div class="fcard-meta">${stampString(c.day, c.minute)} · ${Util.escapeHtml(sectorName(Geo.sectorAt(c.x, c.y)))}</div></div>`;
      el.addEventListener('click', () => { Camera.focus(c.x, c.y, 2.2); if (c.actors[0]) UI.selectTribute(c.actors[0], false); Sound.click(); });
      list.prepend(el); els.set(c.id, el);
      drawScene(el.querySelector('canvas').getContext('2d'), c, 0);
    }
    for (const [id, el] of els) if (!ids.has(id)) { el.remove(); els.delete(id); }
  }
  function animate(nowS) {
    for (const c of gameState.feed) {
      const age = nowS - c.born;
      if (age > CONFIG.FEED_ANIM_S + 0.2 || c.done) { if (!c.done && age > CONFIG.FEED_ANIM_S) { c.done = true; const el = els.get(c.id); if (el) drawScene(el.querySelector('canvas').getContext('2d'), c, 1); } continue; }
      const el = els.get(c.id); if (!el) continue;
      drawScene(el.querySelector('canvas').getContext('2d'), c, Util.clamp(age / CONFIG.FEED_ANIM_S, 0, 1));
    }
  }

  /* ---- the mini scene (132 × 72) ---- */
  function drawScene(ctx, c, t) {
    const W = 132, H = 72, g = H - 14;
    ctx.clearRect(0, 0, W, H);
    const sky = ctx.createLinearGradient(0, 0, 0, g);
    if (c.bg === 'night') { sky.addColorStop(0, '#0b1030'); sky.addColorStop(1, '#2a2f5a'); }
    else if (c.bg === 'fire') { sky.addColorStop(0, '#3a0c00'); sky.addColorStop(1, '#ff7a1a'); }
    else if (c.bg === 'water') { sky.addColorStop(0, '#9fd3ff'); sky.addColorStop(1, '#3b86c4'); }
    else { sky.addColorStop(0, '#78c6ff'); sky.addColorStop(1, '#cfefff'); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, g);
    ctx.fillStyle = c.bg === 'night' ? '#1e3a24' : c.bg === 'fire' ? '#3b2a1a' : '#4e9a3c'; ctx.fillRect(0, g, W, H - g);
    if (c.bg === 'night') { ctx.fillStyle = '#fff'; for (let i = 0; i < 12; i++) ctx.fillRect((i * 37) % W, (i * 23) % (g - 10), 1.5, 1.5); }
    const ease = 1 - Math.pow(1 - t, 3);
    const actors = c.actors.map(tributeById).filter(Boolean);
    const bob = Math.sin(t * 14) * 2;
    if (actors.length >= 2) {
      const ax = c.apart ? 50 - 26 * ease : 22 + 26 * ease, bx = c.apart ? 82 + 26 * ease : 110 - 26 * ease;
      Avatar.draw(ctx, ax, g - 16 + bob, 13, actors[0], NPC.colorOf(actors[0].district));
      Avatar.draw(ctx, bx, g - 16 - bob, 13, actors[1], NPC.colorOf(actors[1].district));
    } else if (actors.length === 1) {
      const dim = c.kind.startsWith('eliminated') ? 1 - Math.max(0, t - 0.6) / 0.4 : 1;
      ctx.globalAlpha = dim;
      Avatar.draw(ctx, 44, g - 16 + bob, 14, actors[0], NPC.colorOf(actors[0].district));
      ctx.globalAlpha = 1;
    }
    drawProp(ctx, c.prop, t, actors.length, g);
  }
  function drawProp(ctx, prop, t, n, g) {
    const cx = n >= 2 ? 66 : n === 1 ? 92 : 66, s = Math.sin(Math.min(1, t) * Math.PI), ease = 1 - Math.pow(1 - t, 3);
    ctx.save(); ctx.lineWidth = 2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    switch (prop) {
      case 'star': if (t > 0.45) { ctx.translate(cx, g - 22); ctx.rotate(t * 3); const r = 14 * Math.sin((t - 0.45) / 0.55 * Math.PI); ctx.fillStyle = '#ffd93d'; ctx.strokeStyle = '#1a1a1a'; ctx.beginPath(); for (let i = 0; i < 16; i++) { const rr = i % 2 ? r * 0.5 : r, a = i / 16 * TAU; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); } break;
      case 'poof': if (t > 0.6) { const p = (t - 0.6) / 0.4; ctx.globalAlpha = Math.min(1, p * 2); ctx.fillStyle = '#e8e6df'; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ctx.beginPath(); ctx.arc(44 + Math.cos(a) * (6 + p * 14), g - 16 + Math.sin(a) * (6 + p * 10), 7, 0, TAU); ctx.fill(); } ctx.fillStyle = '#8e94a8'; ctx.font = 'bold 14px sans-serif'; ctx.fillText('★', 44, g - 16); } break;
      case 'heart': case 'broken': { const y = g - 40 - s * 6; ctx.fillStyle = prop === 'heart' ? '#ff5e7e' : '#8e94a8'; ctx.beginPath(); ctx.moveTo(cx, y + 8); ctx.bezierCurveTo(cx - 12, y - 2, cx - 6, y - 12, cx, y - 4); ctx.bezierCurveTo(cx + 6, y - 12, cx + 12, y - 2, cx, y + 8); ctx.fill(); if (prop === 'broken') { ctx.strokeStyle = '#0b1030'; ctx.beginPath(); ctx.moveTo(cx, y - 5); ctx.lineTo(cx - 3, y - 1); ctx.lineTo(cx + 2, y + 2); ctx.lineTo(cx - 1, y + 7); ctx.stroke(); } break; }
      case 'parachute': { const y = -14 + (g - 44) * (1 - Math.pow(1 - t, 2)); ctx.fillStyle = '#e4e8f2'; ctx.strokeStyle = '#7d8599'; ctx.beginPath(); ctx.arc(cx, y, 14, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx - 14, y); ctx.lineTo(cx, y + 16); ctx.lineTo(cx + 14, y); ctx.stroke(); ctx.fillStyle = '#c3c9d6'; ctx.fillRect(cx - 5, y + 14, 10, 8); break; }
      case 'flames': for (let i = 0; i < 5; i++) { const x = 14 + i * 26, h = 14 + 10 * Math.abs(Math.sin(t * 20 + i)); ctx.fillStyle = i % 2 ? '#ff7a1a' : '#ffd166'; ctx.beginPath(); ctx.moveTo(x - 8, g); ctx.lineTo(x, g - h); ctx.lineTo(x + 8, g); ctx.closePath(); ctx.fill(); } break;
      case 'wave': { const x = -40 + t * 170; ctx.fillStyle = 'rgba(60,140,220,0.8)'; ctx.beginPath(); ctx.moveTo(x - 40, g); ctx.quadraticCurveTo(x - 10, g - 30, x + 20, g); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 2, g - 22, 5, 0, TAU); ctx.fill(); break; }
      case 'bolt': if (t > 0.3 && t < 0.7) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.shadowColor = '#8fd0ff'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.moveTo(cx + 10, 0); ctx.lineTo(cx - 2, 20); ctx.lineTo(cx + 6, 22); ctx.lineTo(cx - 6, g - 20); ctx.stroke(); } break;
      case 'zzz': ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; for (let i = 0; i < 3; i++) { const p = (t * 1.5 + i * 0.33) % 1; ctx.globalAlpha = 1 - p; ctx.fillText('z', 62 + i * 6 + p * 10, g - 24 - p * 24); } break;
      case 'drops': ctx.fillStyle = '#4fa3e3'; for (let i = 0; i < 5; i++) { const p = (t * 2 + i * 0.2) % 1; ctx.beginPath(); ctx.arc(70 + i * 9, g - 40 + p * 34, 3, 0, TAU); ctx.fill(); } break;
      case 'notes': ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 14px sans-serif'; for (let i = 0; i < 3; i++) { const p = (t * 1.3 + i * 0.33) % 1; ctx.globalAlpha = 1 - p; ctx.fillText('♪', 66 + i * 12, g - 24 - p * 26); } break;
      case 'bag': { const y = g - 36 - s * 4; ctx.fillStyle = '#6b4a2b'; ctx.strokeStyle = '#2b1a0c'; ctx.fillRect(cx - 8, y, 16, 14); ctx.strokeRect(cx - 8, y, 16, 14); ctx.fillStyle = '#d9a441'; ctx.fillRect(cx - 8, y, 16, 4); break; }
      case 'tools': ctx.strokeStyle = '#8a5a0e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - 10, g - 26); ctx.lineTo(cx + 10, g - 46); ctx.stroke(); ctx.fillStyle = '#9aa0b0'; ctx.beginPath(); ctx.moveTo(cx + 10, g - 46); ctx.lineTo(cx + 16, g - 54); ctx.lineTo(cx + 14, g - 42); ctx.closePath(); ctx.fill(); break;
      case 'question': ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.font = 'bold 18px sans-serif'; ctx.strokeText('?', cx, g - 40 - s * 4); ctx.fillText('?', cx, g - 40 - s * 4); break;
      case 'tree': ctx.fillStyle = '#5a3b1e'; ctx.fillRect(cx + 16, g - 22, 6, 22); ctx.fillStyle = '#2d7a3c'; ctx.beginPath(); ctx.arc(cx + 19, g - 28, 14, 0, TAU); ctx.fill(); break;
      case 'moon': ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(110, 16, 9, 0, TAU); ctx.fill(); ctx.fillStyle = '#0b1030'; ctx.beginPath(); ctx.arc(114, 13, 8, 0, TAU); ctx.fill(); break;
      case 'sun': ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(110, 14 + (1 - t) * 20, 9, 0, TAU); ctx.fill(); break;
      case 'corn': { const gr = ctx.createRadialGradient(cx, g - 14, 2, cx, g - 14, 22); gr.addColorStop(0, '#ffe08a'); gr.addColorStop(1, '#a8741a'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, g - 14, 22 * (0.5 + 0.5 * ease), 0, TAU); ctx.fill(); break; }
      case 'table': ctx.fillStyle = '#8a5a0e'; ctx.fillRect(cx - 30, g - 18 + (1 - ease) * 20, 60, 10); ctx.fillStyle = '#f2b134'; ctx.fillRect(cx - 30, g - 18 + (1 - ease) * 20, 60, 3); for (let i = 0; i < 5; i++) { ctx.fillStyle = ['#c0392b', '#4fa3e3', '#5ad17a', '#ffd93d', '#c56cf0'][i]; ctx.beginPath(); ctx.arc(cx - 22 + i * 11, g - 24 + (1 - ease) * 20, 4, 0, TAU); ctx.fill(); } break;
      case 'wall': ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, g - 10, 60 - ease * 30, Math.PI, 0); ctx.stroke(); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke(); break;
      case 'crown': { ctx.fillStyle = '#ffd93d'; ctx.strokeStyle = '#8a5a0e'; const y = g - 40 - s * 3; ctx.beginPath(); ctx.moveTo(32, y + 8); ctx.lineTo(32, y - 4); ctx.lineTo(38, y + 2); ctx.lineTo(44, y - 8); ctx.lineTo(50, y + 2); ctx.lineTo(56, y - 4); ctx.lineTo(56, y + 8); ctx.closePath(); ctx.fill(); ctx.stroke(); for (let i = 0; i < 14; i++) { ctx.fillStyle = ['#ff5e7e', '#4fa3e3', '#5ad17a', '#ffd93d', '#c56cf0'][i % 5]; ctx.fillRect((i * 29) % 132, ((i * 17) + t * 60) % g, 4, 4); } break; }
      case 'cloud': ctx.fillStyle = 'rgba(110,210,90,0.7)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(20 + i * 30 + t * 20, g - 20 - (i % 2) * 8, 16, 0, TAU); ctx.fill(); } break;
      case 'bee': ctx.fillStyle = '#ffd93d'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.ellipse(cx + Math.cos(t * 10 + i) * 24, g - 30 + Math.sin(t * 13 + i * 2) * 12, 4, 2.5, 0, 0, TAU); ctx.fill(); } break;
      case 'mutt': ctx.fillStyle = '#5b2d8a'; ctx.beginPath(); ctx.ellipse(cx + 20 - t * 30, g - 12, 14, 11, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(cx + 15 - t * 30, g - 15, 3, 0, TAU); ctx.arc(cx + 25 - t * 30, g - 15, 3, 0, TAU); ctx.fill(); break;
      case 'note': ctx.fillStyle = '#fff'; ctx.strokeStyle = '#333'; ctx.fillRect(cx - 8, g - 46 - s * 4, 16, 20); ctx.strokeRect(cx - 8, g - 46 - s * 4, 16, 20); ctx.strokeStyle = '#999'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx - 5, g - 41 - s * 4 + i * 5); ctx.lineTo(cx + 5, g - 41 - s * 4 + i * 5); ctx.stroke(); } break;
      default: break;
    }
    ctx.restore();
  }

  return { push, append, sectorName, ingest, flavorTick, render, animate, hazardName, setFilter, getFilter: () => filter, templateCount: () => Object.values(T).reduce((s, a) => s + a.length, 0) };
})();
