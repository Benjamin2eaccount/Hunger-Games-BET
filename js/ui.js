/* ============================================================
   ui.js — the viewer console: sidebar / tab bar navigation,
   header, stat tiles, every screen's dynamic content, toasts,
   coin animation, tooltip, banners, modals, kiosk mode.
   Screens re-render at ~3 Hz (only the visible one).
   ============================================================ */
const UI = (() => {
  const $ = id => document.getElementById(id);
  const esc = Util.escapeHtml;
  const dirty = new Set();
  const sqStyle = t => `style="background:${NPC.colorOf(t.district)};color:${NPC.inkOn(t.district)}"`;
  const dc = slotKey => { const p = Cast.parseKey(slotKey); return p ? NPC.colorOf(p.district) : '#8e94a8'; };
  const TITLES = { arena: 'Arena', tributes: 'Tributes', cameras: 'Cameras', betting: 'Betting', feed: 'Live feed', settings: 'Settings' };
  let screen = 'arena', refreshAccum = 0, holdRenderUntil = 0, noteTimer = 0, tooltipSticky = 0, bannerTimer = 0, kiosk = false, lastViewers = 0;

  /* ---------- init ---------- */
  function init() {
    document.querySelectorAll('[data-screen]').forEach(b => b.addEventListener('click', () => { setScreen(b.dataset.screen); Sound.click(); }));
    $('hdr-tributes').addEventListener('click', () => setScreen('tributes'));
    $('hdr-settings').addEventListener('click', () => setScreen('settings'));
    $('speed').addEventListener('click', e => { const b = e.target.closest('[data-speed]'); if (!b) return; Game.setSpeed(Number(b.dataset.speed)); Sound.click(); });
    $('zoom-in').addEventListener('click', () => Camera.zoomAt(Camera.cx, Camera.cy, 1.3));
    $('zoom-out').addEventListener('click', () => Camera.zoomAt(Camera.cx, Camera.cy, 1 / 1.3));
    $('zoom-reset').addEventListener('click', () => Camera.reset());
    $('watch-cams').addEventListener('click', () => { setScreen('cameras'); Sound.click(); });
    $('watch-strip').addEventListener('click', e => {
      const cam = e.target.closest('[data-cam-focus]'); if (cam) { Cameras.setFocus(Number(cam.dataset.camFocus)); setScreen('cameras'); Sound.click(); return; }
      const card = e.target.closest('[data-id]'); if (card) { selectTribute(Number(card.dataset.id), false); setScreen('tributes'); Sound.click(); }
    });
    document.addEventListener('pointerdown', () => { Game.noteActivity(); Sound.unlock(); }, { capture: true });
    document.addEventListener('keydown', () => Game.noteActivity());
    bindTributes(); bindBetting(); bindFeed(); bindSettings(); bindModals();
    const panelHold = () => { holdRenderUntil = performance.now() + 700; };
    $('screens').addEventListener('pointerdown', panelHold, { capture: true });
    renderAll();
  }

  /* ---------- screens ---------- */
  function setScreen(name) {
    if (!TITLES[name]) return;
    screen = name;
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
    document.querySelectorAll('[data-screen]').forEach(b => b.classList.toggle('active', b.dataset.screen === name));
    $('page-title').textContent = TITLES[name];
    if (name === 'arena') requestAnimationFrame(() => Camera.resize());
    if (name === 'cameras') Cameras.layout();
    renderScreen(name);
  }
  function isScreen(name) { return screen === name; }
  function renderScreen(name) {
    switch (name) {
      case 'arena': renderArena(); break;
      case 'tributes': renderTributes(); break;
      case 'betting': renderBetting(); break;
      case 'feed': Feed.render(); renderReplays(); if (dirty.has('notify') || !$('notify-cats').children.length) Notify.render(); break;
      case 'settings': renderSettings(); break;
      default: break;
    }
  }
  function renderAll() { renderHeader(); renderRoom(); Object.keys(TITLES).forEach(renderScreen); }
  function onReset() { hideModals(); Feed.setFilter(Feed.getFilter()); renderAll(); }

  /* ---------- header ---------- */
  function renderHeader() {
    const t = gameState.time, s = gameState.stage;
    $('clock-chip').textContent = `DAY ${t.day} · ${clockString(t.minute)} ${isNight() ? '☾' : '☀'}`;
    $('wallet-value').textContent = gameState.wallet.toLocaleString('en-US');
    document.querySelectorAll('.wallet-inline').forEach(el => { el.textContent = gameState.wallet.toLocaleString('en-US'); });
    const chip = $('status-chip'), txt = chip.querySelector('span');
    const rs = Room.status();
    const st = Room.isGuest() && !rs.hostOnline ? ['Host offline', '#c0392b'] : gameState.blackout ? ['Arena feed lost', '#c0392b'] : s === 'victory' ? ['Games concluded', '#e6b03e'] : s === 'setup' ? ['Awaiting setup', '#8e94a8'] : s === 'countdown' ? ['Launch sequence', '#e6b03e'] : gameState.paused ? ['Paused', '#8e94a8'] : ['All systems operational', '#3f8f4f'];
    txt.textContent = st[0]; chip.querySelector('.dot').style.background = st[1];
    document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('active', Number(b.dataset.speed) === (gameState.paused ? 0 : gameState.speed)));
    $('attract-badge').classList.toggle('hidden', !gameState.attract.active || Room.isGuest());
    $('paused-badge').classList.toggle('hidden', !gameState.paused);
    $('side-player').textContent = gameState.playerName || 'Anonymous viewer';
    $('side-arena').textContent = arenaDef().label + ' arena';
  }

  /* ---------- arena screen ---------- */
  function untilNight() {
    const m = gameState.time.minute, dusk = CONFIG.DUSK_END * 60, dawn = CONFIG.DAWN_END * 60;
    if (isNight()) { const left = m >= dusk ? 1440 - m + dawn : dawn - m; return ['UNTIL DAWN', fmtMin(left)]; }
    return ['UNTIL NIGHTFALL', fmtMin(dusk - m)];
  }
  function fmtMin(min) { min = Math.max(0, Math.round(min)); return min >= 60 ? Math.floor(min / 60) + 'h ' + Util.pad2(min % 60) + 'm' : min + 'm'; }
  function renderArena() {
    const alive = aliveTributes().length, threats = gameState.events.length + (gameState.wall ? 1 : 0);
    $('tile-alive').textContent = alive; $('tile-alive-sub').textContent = `of ${CONFIG.TRIBUTE_COUNT} · ${gameState.cannons} cannons`;
    $('tile-threats').textContent = threats;
    $('tile-threats-sub').textContent = threats ? gameState.events.map(e => Events.def(e.type).label).concat(gameState.wall ? ['wall of fire'] : []).join(', ') : 'arena quiet';
    const [nl, nv] = untilNight(); $('tile-night-label').textContent = nl; $('tile-night').textContent = nv; $('tile-night-sub').textContent = `Day ${gameState.time.day} · ${Phases.label(gameState.stage)}`;
    $('tile-balance').textContent = gameState.wallet.toLocaleString('en-US'); $('tile-balance-sub').textContent = `${Betting.openBets().length} open bet${Betting.openBets().length === 1 ? '' : 's'}`;
    $('phase-chip').textContent = Phases.label(gameState.stage);
    const q = Director.queue();
    $('event-queue').innerHTML = q.length ? q.map(i => `<li class="${i.special ? 'special' : ''}"><span class="q-ico">${i.icon}</span><span>${esc(i.label)}${i.source === 'player' ? ' <small>(yours)</small>' : ''}</span><span class="q-when">in ${Events.fmt(i.eta)} · ${i.clock}</span></li>`).join('') : '<li class="empty">The Head Gamemaker is thinking…</li>';
    $('active-events').innerHTML = gameState.events.map(e => `<div class="ae"><span>${Events.def(e.type).label.toUpperCase()}${e.sectors.length ? ' · S' + e.sectors.join('/') : ''}</span><span>${Events.fmt(e.remaining)}</span></div>`).join('') + (gameState.wall ? `<div class="ae"><span>WALL OF FIRE</span><span>${Math.round(gameState.wall.radius)} m</span></div>` : '');
    $('viewers').textContent = Director.viewersText() + ' watching';
    const trend = gameState.viewers - lastViewers; lastViewers = gameState.viewers;
    $('viewers-trend').textContent = gameState.viewers > CONFIG.DIRECTOR.viewersBase * 1.25 ? '▲ trending' : trend > 500 ? '▲ rising' : 'live';
    $('broadcast-lines').innerHTML = gameState.feed.slice(0, 3).map(c => `<div>${esc(c.text)}</div>`).join('') || '<div>Welcome to the Games. The arena is ready.</div>';
    renderWatch();
    renderHotBets();
    renderGifts();
  }
  function statusHtml(t) { const st = NPC.status(t); return `<span class="status"><i style="background:${CONFIG.STATUS_COLORS[st]}"></i>${st}</span>`; }
  function renderWatch() {
    const slots = gameState.followed;
    $('watch-strip').innerHTML = gameState.followed.map((k, i) => {
      const t = Cameras.tributeFor(i);
      if (!t) return `<div class="tcard"><div class="tcard-head"><span class="sq out">?</span><div><div class="t-name">Camera ${i + 1}</div><div class="t-sub">no tribute</div></div></div></div>`;
      const alive = t.status === 'alive';
      return `<div class="tcard ${alive ? '' : 'out'}" data-id="${t.id}"><div class="tcard-head"><span class="sq ${alive ? '' : 'out'}" ${alive ? sqStyle(t) : ''}>${alive ? t.district : '★'}</span><div><div class="t-name">${esc(t.name)}</div><div class="t-sub">District ${t.district}</div></div><button class="btn small" style="margin-left:auto" data-cam-focus="${i}" title="Camera ${i + 1}">📷</button></div>${statusHtml(t)}<div class="bars"><div class="bar" title="health"><b style="width:${t.health}%;background:#c0392b"></b></div></div><div class="t-sub">${alive ? esc(NPC.actionLabel(t)) : esc(Feed.hazardName(t.cause))}</div></div>`;
    }).join('');
  }

  /* ---------- tributes screen ---------- */
  function bindTributes() {
    $('tribute-grid').addEventListener('click', e => { const c = e.target.closest('[data-id]'); if (c) { selectTribute(Number(c.dataset.id), false); Sound.click(); } });
    $('tribute-detail').addEventListener('click', e => {
      const b = e.target.closest('[data-action]'); if (!b) return;
      const t = tributeById(Number(b.dataset.id)); if (!t) return;
      switch (b.dataset.action) {
        case 'follow': Cameras.toggleFollow(t.slotKey); renderTributes(); break;
        case 'bet': setScreen('betting'); $('bet-tribute').value = t.slotKey; renderBetting(); break;
        case 'cam': { const i = gameState.followed.indexOf(t.slotKey); Cameras.setFocus(i >= 0 ? i : -1); setScreen('cameras'); break; }
        case 'locate': Camera.focus(t.x, t.y, 2.5); setScreen('arena'); break;
        case 'gift': setScreen('arena'); $('gift-panel').scrollIntoView({ behavior: 'smooth' }); break;
      }
      Sound.click();
    });
  }
  function tcardHtml(t) {
    const alive = t.status === 'alive';
    return `<div class="tcard ${alive ? '' : 'out'} ${NPC.isFollowed(t) ? 'followed' : ''} ${t.id === gameState.selectedTributeId ? 'selected' : ''}" data-id="${t.id}" style="border-top:6px solid ${NPC.colorOf(t.district)}"><div class="tcard-head"><span class="sq ${alive ? '' : 'out'}" ${alive ? sqStyle(t) : ''}>${alive ? t.district : '★'}</span><div><div class="t-name">${esc(t.name)}</div><div class="t-sub">District ${t.district}${NPC.isFollowed(t) ? ' · 📷' : ''}${t.slotKey === gameState.favourite ? ' · ♥ yours' : ''}${t.player ? ' · ' + esc(t.player) : ''}</div></div></div>${statusHtml(t)}<div class="bars"><div class="bar"><b style="width:${t.health}%;background:#c0392b"></b></div></div></div>`;
  }
  function chipHtml(t, opts) {
    opts = opts || {};
    const alive = t.status === 'alive';
    return `<button class="tchip ${opts.cls || ''} ${alive ? '' : 'out'}" ${opts.attr || ''} style="border-left:6px solid ${NPC.colorOf(t.district)}"><span class="sq ${alive ? '' : 'out'}" ${alive ? sqStyle(t) : ''}>${alive ? t.district : '★'}</span><div><div class="t-name">${esc(t.name)}</div><div class="t-sub">District ${t.district} · ${esc(alive ? NPC.actionLabel(t) : 'Eliminated')}</div></div>${opts.right != null ? `<span class="t-right">${opts.right}</span>` : ''}</button>`;
  }
  function renderTributes() {
    const sorted = [...gameState.tributes].sort((a, b) => (a.status === b.status ? a.district - b.district || a.gender.localeCompare(b.gender) : a.status === 'alive' ? -1 : 1));
    $('tribute-grid').innerHTML = sorted.map(tcardHtml).join('');
    $('roster-chip').textContent = `${aliveTributes().length} alive`;
    const t = tributeById(gameState.selectedTributeId), panel = $('tribute-detail');
    $('detail-title').textContent = t ? t.name : 'Select a tribute';
    if (!t) { panel.innerHTML = '<div class="empty">Click a tribute card to open their file.</div>'; return; }
    if (panel.contains(document.activeElement)) return;
    const alive = t.status === 'alive', al = t.alliance ? Alliances.byId(t.alliance) : null, k = Geo.sectorAt(t.x, t.y);
    const bets = Betting.betsOn(t);
    panel.innerHTML = `
      <div class="avatar-row"><canvas width="80" height="80" data-avatar="${t.id}"></canvas><div><div class="t-name" style="font-size:18px;font-weight:700">${esc(t.name)}</div><div class="t-sub">District ${t.district} · ${t.gender === 'F' ? 'female' : 'male'} tribute${t.player ? ' · favourite of ' + esc(t.player) : ''}</div>${t.slotKey === gameState.favourite ? '<span class="chip gold tiny">♥ YOUR FAVOURITE</span>' : ''}${statusHtml(t)}<div class="t-sub">${alive ? esc(NPC.actionLabel(t)) + ' · ' + (k === 0 ? 'Cornucopia' : k > 0 ? 'Sector ' + k : 'edge') : esc(t.cause)}</div></div></div>
      <div class="stat-row"><span class="eyebrow">Health</span><div class="bar"><b style="width:${t.health}%;background:#c0392b"></b></div><span>${Math.round(t.health)}</span></div>
      <div class="stat-row"><span class="eyebrow">Energy</span><div class="bar"><b style="width:${t.energy}%;background:#e6b03e"></b></div><span>${Math.round(t.energy)}</span></div>
      <div class="stat-row"><span class="eyebrow">Food</span><div class="bar"><b style="width:${100 - t.hunger}%;background:#3f8f4f"></b></div><span>${Math.round(100 - t.hunger)}</span></div>
      <div class="stat-row"><span class="eyebrow">Water</span><div class="bar"><b style="width:${100 - t.thirst}%;background:#3b6ea5"></b></div><span>${Math.round(100 - t.thirst)}</span></div>
      <div class="stat-row"><span class="eyebrow">Morale</span><div class="bar"><b style="width:${Math.round(t.morale == null ? 50 : t.morale)}%;background:#8e44ad"></b></div><span>${Math.round(t.morale == null ? 50 : t.morale)}</span></div>
      <div class="stat-groups">${Object.entries(CONFIG.STAT_GROUPS).map(([g, keys]) => `<div class="stat-group"><div class="eyebrow">${g}</div><div class="stat-chips">${keys.map(s => `<span class="stat-chip" title="${esc(CONFIG.STAT_DESC[s] || s)}">${CONFIG.STAT_LABELS[s]} <b>${NPC.stat(t, s)}</b></span>`).join('')}</div></div>`).join('')}</div>
      <h3>Inventory</h3><div class="chips">${t.inventory.length ? t.inventory.map(i => `<span class="chipi">${esc(i)}</span>`).join('') : '<span class="note">empty</span>'}</div>
      <h3>Alliance</h3><div class="note">${al ? `<span style="color:${al.color}">■</span> The ${esc(al.name)} · ${Alliances.members(al).map(x => esc(x.name)).join(', ')}` : 'None'}</div>
      <h3>Eliminations (${t.eliminations})</h3>${t.record.length ? `<ul class="record">${t.record.map(r => `<li>${esc(r.victim)} — ${esc(r.how)} · Day ${r.day} ${clockString(r.minute)}</li>`).join('')}</ul>` : '<div class="note">None yet.</div>'}
      <h3>Odds</h3><div class="stat-chips"><span class="stat-chip">WIN <b>×${alive ? Betting.odds('win', t) : '—'}</b></span><span class="stat-chip">DAY <b>×${alive ? Betting.odds('day', t) : '—'}</b></span><span class="stat-chip">NEXT ELIM <b>×${alive ? Betting.odds('nextElim', t) : '—'}</b></span></div>
      <h3>Your bets</h3>${bets.length ? `<ul class="list compact">${bets.map(b => `<li class="bet ${b.status}"><div><div class="b-label">${esc(b.label)}</div><div class="b-sub">×${b.odds} · ${b.status}</div></div><div class="b-amt">${b.stake} ◆</div></li>`).join('')}</ul>` : '<div class="note">No bets on this tribute.</div>'}
      <h3>Camera</h3><div class="btn-row"><button class="btn small ${NPC.isFollowed(t) ? '' : 'primary'}" data-action="follow" data-id="${t.id}" ${!alive && !NPC.isFollowed(t) ? 'disabled' : ''}>${NPC.isFollowed(t) ? '× Remove camera' : '＋ Add camera'}</button><span class="note">${gameState.followed.length} / ${CONFIG.MAX_FOLLOW} cameras</span></div>
      <div class="btn-row mt">${alive ? `<button class="btn small primary" data-action="bet" data-id="${t.id}">◆ Bet</button>` : ''}${alive && t.slotKey === gameState.favourite ? `<button class="btn small" data-action="gift" data-id="${t.id}">🪂 Send a gift</button>` : ''}<button class="btn small" data-action="locate" data-id="${t.id}">⌖ On map</button>${NPC.isFollowed(t) ? `<button class="btn small" data-action="cam" data-id="${t.id}">📷 Camera</button>` : ''}</div>`;
    const c = panel.querySelector('canvas[data-avatar]'); Avatar.draw(c.getContext('2d'), 40, 40, 28, t, alive ? NPC.colorOf(t.district) : '#8e94a8');
  }
  function selectTribute(id, fromMap) { gameState.selectedTributeId = id; if (!fromMap) renderTributes(); markDirty('tributes'); }
  function selectSector(k) { gameState.selectedSector = k; flashNote(`Sector ${k} · ${Geo.biomeOf(k)}`); }

  /* ---------- betting screen ---------- */
  const WEAPON_CHOICES = ['bow', 'spear', 'trident', 'knives', 'slingshot', 'sword', 'axe', 'knife', 'net', 'trapkit', 'none'];
  let duelPick = null, hot = [];
  function bindBetting() {
    const sel = $('bet-type');
    sel.innerHTML = Object.entries(CONFIG.BETTING.types).filter(([k]) => k !== 'parlay').map(([k, t]) => `<option value="${k}">${esc(t.label)}</option>`).join('');
    sel.addEventListener('change', renderBetting);
    $('bet-weapon').innerHTML = WEAPON_CHOICES.map(w => `<option value="${w}">${w === 'none' ? 'bare hands (no weapon)' : w}</option>`).join('');
    const dopts = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">District ${i + 1}</option>`).join('');
    $('bet-district-a').innerHTML = dopts; $('bet-district-b').innerHTML = dopts; $('bet-district-b').value = '2';
    ['bet-tribute', 'bet-weapon', 'bet-district-a', 'bet-district-b'].forEach(id => $(id).addEventListener('change', renderOdds));
    $('bet-stake').addEventListener('input', renderOdds);
    document.querySelectorAll('[data-stake]').forEach(b => b.addEventListener('click', () => { $('bet-stake').value = b.dataset.stake; renderOdds(); Sound.click(); }));
    $('bet-allin').addEventListener('click', () => { $('bet-stake').value = Math.max(CONFIG.BETTING.minStake, Math.min(CONFIG.BETTING.maxStake, gameState.wallet)); renderOdds(); Sound.click(); });
    $('bet-duel-pick').addEventListener('click', e => { const b = e.target.closest('[data-duel]'); if (!b) return; duelPick = b.dataset.duel; renderOdds(); Sound.click(); });
    $('bet-place').addEventListener('click', () => { const s = selection(); if (!s) return; Betting.place(s.type, s.slotKey, $('bet-stake').value, s.odds, s.label, s.extra); renderBetting(); });
    $('bet-add-parlay').addEventListener('click', () => {
      const s = selection(); if (!s) return;
      if (s.type === 'duel') { toast('Live duel props cannot go in a parlay', 'bad'); return; }
      if (gameState.parlaySlip.length >= CONFIG.BETTING.parlayMax) { toast(`A parlay holds at most ${CONFIG.BETTING.parlayMax} legs`, 'bad'); return; }
      if (gameState.parlaySlip.some(l => l.label === s.label)) { toast('That leg is already on the slip', 'bad'); return; }
      gameState.parlaySlip.push({ type: s.type, slotKey: s.slotKey, odds: s.odds, label: s.label, ...(s.extra || {}) });
      toast('Added to the parlay slip', 'info'); renderBetting(); Sound.click();
    });
    $('parlay-legs').addEventListener('click', e => { const b = e.target.closest('[data-leg]'); if (!b) return; gameState.parlaySlip.splice(Number(b.dataset.leg), 1); renderBetting(); Sound.click(); });
    $('parlay-clear').addEventListener('click', () => { gameState.parlaySlip = []; renderBetting(); Sound.click(); });
    $('parlay-place').addEventListener('click', () => { if (Betting.placeParlay(gameState.parlaySlip, $('parlay-stake').value)) { gameState.parlaySlip = []; renderBetting(); } });
    $('odds-board').addEventListener('click', e => { const b = e.target.closest('[data-ob]'); if (!b) return; $('bet-type').value = b.dataset.ob; renderOdds(); $('bet-tribute').value = b.dataset.key; renderOdds(); $('bet-stake').focus(); Sound.click(); });
    $('hot-bets').addEventListener('click', e => { const b = e.target.closest('[data-hot]'); if (!b) return; quickBet(Number(b.dataset.hot)); });
    $('hot-more').addEventListener('click', () => { setScreen('betting'); Sound.click(); });
    $('gift-grid').addEventListener('click', e => { const b = e.target.closest('[data-gift]'); if (!b) return; if (Gifts.sponsor(b.dataset.gift)) renderArena(); });
    $('gift-fav-card').addEventListener('click', e => { const c = e.target.closest('[data-id]'); if (c) { selectTribute(Number(c.dataset.id), false); setScreen('tributes'); } });
  }
  function selection() {
    if (!Phases.running()) { toast('Bets open once the Games start', 'bad'); return null; }
    const type = $('bet-type').value, T = CONFIG.BETTING.types[type];
    if (T.needs === 'tribute') {
      const t = gameState.tributes.find(x => x.slotKey === $('bet-tribute').value);
      if (!t || t.status !== 'alive') { toast('Pick a living tribute', 'bad'); return null; }
      if (type === 'alliance' && !t.alliance) { toast(`${t.name} is not in an alliance`, 'bad'); return null; }
      if (type === 'feast' && gameState.feastRace && gameState.feastRace.first) { toast('Someone already reached this feast — wait for the next one', 'bad'); return null; }
      return { type, slotKey: t.slotKey, odds: Betting.odds(type, t), label: betLabel(type, t), extra: type === 'alliance' ? { allianceId: t.alliance } : {} };
    }
    if (T.needs === 'weapon') { const w = $('bet-weapon').value; return { type, slotKey: null, odds: Betting.odds(type, null, { weapon: w }), label: `Next elimination ${w === 'none' ? 'by bare hands' : 'with a ' + w}`, extra: { weapon: w } }; }
    if (T.needs === 'districts') {
      const a = Number($('bet-district-a').value), b = Number($('bet-district-b').value);
      if (a === b) { toast('Pick two different districts', 'bad'); return null; }
      if (!Betting.districtAlive(a).length || !Betting.districtAlive(b).length) { toast('Both districts need a living tribute', 'bad'); return null; }
      return { type, slotKey: null, odds: Betting.odds(type, null, { a, b }), label: `District ${a} outlasts District ${b}`, extra: { a, b } };
    }
    if (T.needs === 'duel') {
      const f = Betting.liveFight(); if (!f) { toast('No duel open for betting right now', 'bad'); return null; }
      const pick = tributeById(duelPick === 'b' ? f.b : f.a); if (!pick) return null;
      return { type, slotKey: pick.slotKey, odds: Betting.odds('duel', pick, { fight: f }), label: `${pick.name} wins the duel`, extra: { fightId: f.id } };
    }
    return null;
  }
  function betLabel(type, t) { return { win: `${t.name} wins the Games`, top3: `${t.name} finishes top 3`, day: `${t.name} survives Day ${gameState.time.day}`, nextElim: `${t.name} gets the next elimination`, alliance: `${t.name}'s alliance holds until night`, feast: `${t.name} reaches the feast first`, hazard: `${t.name} survives the next arena event` }[type] || type; }
  function renderOdds() {
    const type = $('bet-type').value, T = CONFIG.BETTING.types[type], stake = Number($('bet-stake').value) || 0;
    $('bet-tribute-wrap').classList.toggle('hidden', T.needs !== 'tribute'); $('bet-weapon-wrap').classList.toggle('hidden', T.needs !== 'weapon');
    $('bet-districts-wrap').classList.toggle('hidden', T.needs !== 'districts'); $('bet-duel-wrap').classList.toggle('hidden', T.needs !== 'duel');
    $('bet-type-desc').textContent = T.desc;
    let o = null;
    if (T.needs === 'tribute') { const t = gameState.tributes.find(x => x.slotKey === $('bet-tribute').value); if (t && t.status === 'alive' && (type !== 'alliance' || t.alliance)) o = Betting.odds(type, t); }
    else if (T.needs === 'weapon') o = Betting.odds(type, null, { weapon: $('bet-weapon').value });
    else if (T.needs === 'districts') { const a = Number($('bet-district-a').value), b = Number($('bet-district-b').value); if (a !== b && Betting.districtAlive(a).length && Betting.districtAlive(b).length) o = Betting.odds(type, null, { a, b }); }
    else if (T.needs === 'duel') {
      const f = Betting.liveFight(), wrap = $('bet-duel-pick');
      if (f) { const a = tributeById(f.a), b = tributeById(f.b); if (!duelPick) duelPick = 'a'; wrap.innerHTML = `<button class="btn small ${duelPick === 'a' ? 'primary' : ''}" data-duel="a">${esc(a.name)} ×${Betting.odds('duel', a, { fight: f })}</button><button class="btn small ${duelPick === 'b' ? 'primary' : ''}" data-duel="b">${esc(b.name)} ×${Betting.odds('duel', b, { fight: f })}</button><span class="chip">${Math.max(0, Math.ceil(f.propOpenUntil - Game.nowS))}s left</span>`; o = Betting.odds('duel', duelPick === 'b' ? b : a, { fight: f }); }
      else wrap.innerHTML = '<span class="note">No duel open — props open for 5 s whenever a fight starts. Watch the Arena screen.</span>';
    }
    $('bet-odds').textContent = o ? '×' + o : '—'; $('bet-pays').textContent = o && stake ? Math.round(stake * o) + ' ◆' : '—';
  }
  function betRow(b) { return `<li class="bet ${b.status}" style="border-left:6px solid ${b.slotKey ? dc(b.slotKey) : '#8e94a8'}"><div><div class="b-label">${esc(b.label)}</div><div class="b-sub">×${b.odds} · ${b.status === 'open' ? 'pays ' + Math.round(b.stake * b.odds) + ' ◆ · placed Day ' + b.placedDay + ' ' + clockString(b.placedMinute) : b.status.toUpperCase() + (b.note ? ' · ' + esc(b.note) : '')}</div></div><div class="b-amt">${b.status === 'open' ? b.stake + ' ◆' : b.status === 'won' ? '+' + b.payout : b.status === 'void' ? '±0' : '−' + b.stake} ◆</div></li>`; }
  function renderBetting() {
    const sel = $('bet-tribute'), prev = sel.value;
    sel.innerHTML = aliveTributes().map(t => `<option value="${t.slotKey}">D${t.district} · ${esc(t.name)}${NPC.isFollowed(t) ? ' 📷' : ''}</option>`).join('');
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
    renderOdds();
    const slip = gameState.parlaySlip, product = slip.reduce((p, l) => p * l.odds, 1);
    $('parlay-odds').textContent = slip.length ? '×' + (Math.round(product * 10) / 10) : '×—';
    $('parlay-legs').innerHTML = slip.length ? slip.map((l, i) => `<li class="leg"><span>${esc(l.label)}</span><span class="b-amt">×${l.odds}</span><button class="btn small" data-leg="${i}">×</button></li>`).join('') : '<li class="note">Use “＋ Parlay” on a bet to add it as a leg. Odds multiply, every leg must win.</li>';
    $('parlay-place').disabled = slip.length < 2;
    const open = Betting.openBets();
    $('bets-open').innerHTML = open.length ? open.map(betRow).join('') : '<li class="empty">No open bets. Odds move live with health, hazards and alliances.</li>';
    $('bets-history').innerHTML = gameState.betHistory.slice(0, 8).map(betRow).join('') || '<li class="note">Nothing resolved yet.</li>';
    drawProfit();
    renderOddsBoard();
    renderLeaderboard($('leaderboard'));
  }
  function renderLeaderboard(ol) {
    const st = Room.status();
    if (st.role !== 'solo' && st.board && st.board.length) { const me = (gameState.playerName || '').trim().toLowerCase(); ol.innerHTML = st.board.slice(0, 10).map(e => `<li class="${e.name.toLowerCase() === me ? 'me' : ''}"><span>${esc(e.name)}${e.role === 'host' ? ' (host)' : ''} ${favBadge(e)}</span><span class="b-net">${e.net >= 0 ? '+' : ''}${e.net} ◆</span></li>`).join(''); return; }
    Recap.renderBoard(ol);
  }
  function drawProfit() {
    const c = $('profit-graph'), ctx = c.getContext('2d'), w = c.width, h = c.height, series = [0].concat(Betting.profitSeries());
    ctx.clearRect(0, 0, w, h);
    const lo = Math.min(0, ...series), hi = Math.max(50, ...series), span = hi - lo || 1;
    const y = v => h - 10 - (v - lo) / span * (h - 20), x = i => 10 + i / Math.max(1, series.length - 1) * (w - 20);
    ctx.strokeStyle = '#8e94a8'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(10, y(0)); ctx.lineTo(w - 10, y(0)); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = series[series.length - 1] >= 0 ? '#3f8f4f' : '#c0392b'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath(); series.forEach((v, i) => i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))); ctx.stroke();
    ctx.fillStyle = '#1d2330'; series.forEach((v, i) => ctx.fillRect(x(i) - 2, y(v) - 2, 4, 4));
    ctx.font = 'bold 12px "JetBrains Mono", monospace'; ctx.fillStyle = '#1d2330'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText((series[series.length - 1] >= 0 ? '+' : '') + series[series.length - 1] + ' ◆', w - 12, 6);
  }
  function renderOddsBoard() {
    const rows = aliveTributes().sort((a, b) => Betting.odds('win', a) - Betting.odds('win', b));
    $('odds-board').innerHTML = `<div class="ob-row head"><span></span><span>Tribute</span><span>WIN</span><span>TOP3</span><span>DAY</span><span>NEXT</span></div>` + rows.map(t => `<div class="ob-row"><span class="sq" ${sqStyle(t)}>${t.district}</span><span class="ob-name">${esc(t.name)}</span>${['win', 'top3', 'day', 'nextElim'].map(k => `<button data-ob="${k}" data-key="${t.slotKey}">×${Betting.odds(k, t)}</button>`).join('')}</div>`).join('');
  }
  function renderHotBets() {
    hot = Phases.running() ? Betting.hotBets() : [];
    $('hot-bets').innerHTML = hot.length ? hot.map((hb, i) => `<div class="hot ${hb.live ? 'live' : ''}"><div><div class="h-label">${hb.live ? '🔴 LIVE · ' : ''}${esc(hb.label)}</div><div class="h-sub">${CONFIG.BETTING.types[hb.type].label}</div></div><div class="btn-row"><span class="h-odds">×${hb.odds}</span><button class="btn small primary" data-hot="${i}">Bet 50</button></div></div>`).join('') : '<div class="note">Bets open once the Games start.</div>';
  }
  function quickBet(i) { const hb = hot[i]; if (!hb) return; Betting.place(hb.type, hb.t.slotKey, 50, hb.odds, hb.label, hb.extra || {}); renderArena(); }

  /* ---------- feed screen ---------- */
  function bindFeed() {
    Notify.bind();
    $('feed-filters').addEventListener('click', e => { const b = e.target.closest('[data-filter]'); if (!b) return; document.querySelectorAll('.filter').forEach(x => x.classList.toggle('active', x === b)); Feed.setFilter(b.dataset.filter); Sound.click(); });
    $('replay-list').addEventListener('click', e => { const c = e.target.closest('[data-clip]'); if (!c) return; Replay.play(Number(c.dataset.clip)); renderReplays(); Sound.click(); });
    $('replay-play').addEventListener('click', () => { Replay.toggle(); Sound.click(); });
    $('replay-slow').addEventListener('click', () => { Replay.toggleSlow(); Sound.click(); });
    $('replay-scrub').addEventListener('input', () => Replay.scrub(Number($('replay-scrub').value)));
    $('replay-close').addEventListener('click', () => { Replay.closePlayer(); renderReplays(); Sound.click(); });
    $('instant-close').addEventListener('click', () => { Replay.hideInstant(); Sound.click(); });
  }
  function renderReplays() {
    const clips = Replay.list(), cur = Replay.player.clip;
    $('replays-count').textContent = clips.length + ' clip' + (clips.length === 1 ? '' : 's');
    $('replay-list').innerHTML = clips.length ? clips.map(c => `<li class="clip kind-${c.kind} ${cur && cur.id === c.id ? 'active' : ''}" data-clip="${c.id}"><div><div>${esc(c.title)}</div><div class="c-sub">Day ${c.day} ${clockString(c.minute)} · ${c.duration ? c.duration.toFixed(1) + 's' : ''}</div></div><span>▶</span></li>`).join('') : '<li class="empty">Clips appear here after eliminations, betrayals, lightning hits and feasts.</li>';
  }

  /* ---------- settings screen ---------- */
  function bindSettings() {
    $('set-sound').addEventListener('change', () => { gameState.sound = Cast.data.sound = $('set-sound').checked; Cast.save(); Sound.unlock(); Sound.click(); });
    document.querySelectorAll('[data-layer]').forEach(cb => cb.addEventListener('change', () => { gameState.layers[cb.dataset.layer] = cb.checked; }));
    $('btn-kiosk').addEventListener('click', () => { toggleKiosk(); Sound.click(); });
    $('btn-restart').addEventListener('click', () => { Game.reset('Games restarted by the host', true); setScreen('arena'); Sound.click(); });
    $('btn-newsetup').addEventListener('click', () => { Game.backToLobby(); Sound.click(); });
    $('btn-leave').addEventListener('click', () => { Room.leave(); Game.toHome(); Sound.click(); });
  }
  function renderSettings() {
    $('set-sound').checked = !!gameState.sound;
    document.querySelectorAll('[data-layer]').forEach(cb => { cb.checked = gameState.layers[cb.dataset.layer] !== false; });
    const st = Room.status();
    $('set-room-chip').textContent = st.role === 'solo' ? 'single player' : `room ${st.code} · ${st.role}`;
  }

  /* ---------- toasts + coins ---------- */
  /* one toast at a time (CONFIG.TOAST_S), a tiny queue for important ones; feed notifications never stack */
  const toastQ = []; let toastBusy = false;
  function toast(text, kind) { if (toastQ.length >= CONFIG.TOAST_QUEUE) toastQ.shift(); toastQ.push({ text, kind: kind || 'info' }); pumpToasts(); }
  function notify(text, cat) { if (toastBusy || toastQ.length) return; toastQ.push({ text, kind: 'feed cat-' + cat }); pumpToasts(); }
  function pumpToasts() {
    if (toastBusy || !toastQ.length) return;
    const { text, kind } = toastQ.shift();
    const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text;
    const box = $('toasts'); box.innerHTML = ''; box.appendChild(el); toastBusy = true;
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); toastBusy = false; pumpToasts(); }, 300); }, CONFIG.TOAST_S * 1000 - 300);
  }
  function walletPulse(delta, why) {
    renderHeader();
    const chip = $('wallet-chip'); chip.classList.remove('wallet-pulse'); void chip.offsetWidth; chip.classList.add('wallet-pulse');
    if (!delta) return;
    const r = chip.getBoundingClientRect(), layer = $('coin-layer'), n = Math.min(10, 3 + Math.round(Math.abs(delta) / 60));
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div'); c.className = 'coin'; c.textContent = '◆';
      const sx = delta > 0 ? window.innerWidth * 0.5 + Util.rand(-120, 120) : r.left + r.width / 2, sy = delta > 0 ? window.innerHeight * 0.6 + Util.rand(-60, 60) : r.top + r.height / 2;
      const ex = delta > 0 ? r.left + r.width / 2 : window.innerWidth * 0.5 + Util.rand(-160, 160), ey = delta > 0 ? r.top + r.height / 2 : window.innerHeight * 0.55 + Util.rand(-80, 80);
      c.style.left = sx + 'px'; c.style.top = sy + 'px'; layer.appendChild(c);
      requestAnimationFrame(() => { setTimeout(() => { c.style.transform = `translate(${ex - sx}px, ${ey - sy}px) rotate(${Util.rand(-180, 180)}deg)`; c.style.opacity = '0'; }, i * 40); });
      setTimeout(() => c.remove(), 900 + i * 40);
    }
  }

  /* ---------- tooltip, notes, banner ---------- */
  function showTooltip(t, sx, sy, sticky) {
    const tip = $('tooltip'), alive = t.status === 'alive', al = t.alliance ? Alliances.byId(t.alliance) : null;
    tip.innerHTML = `<b>${esc(t.name)}</b> · D${t.district}${NPC.isFollowed(t) ? ' 📷' : ''}<br>${alive ? '❤ ' + Math.round(t.health) + ' · ' + esc(NPC.actionLabel(t)) + (al ? '<br><span style="color:' + al.color + '">■</span> The ' + esc(al.name) : '') + '<br>WIN ×' + Betting.odds('win', t) : 'Eliminated · ' + esc(t.cause)}`;
    positionTooltip(tip, sx, sy); tooltipSticky = sticky ? 3 : 0;
  }
  function showTrapTooltip(trap, sx, sy) { const tip = $('tooltip'), d = CONFIG.TRAP_DEFS[trap.type]; tip.innerHTML = `<b>${d.icon} ${esc(trap.label)}</b><br>${esc(d.desc)} · ${trap.state}`; positionTooltip(tip, sx, sy); tooltipSticky = 0; }
  function positionTooltip(tip, sx, sy) { tip.classList.remove('hidden'); const wrap = $('map-wrap').getBoundingClientRect(); tip.style.left = Util.clamp(sx + 14, 4, wrap.width - 180) + 'px'; tip.style.top = (sy - 10 < 60 ? sy + 24 : sy - 64) + 'px'; }
  function hideTooltip() { if (tooltipSticky <= 0) $('tooltip').classList.add('hidden'); }
  function flashNote(msg) { const n = $('map-note'); n.textContent = msg; n.classList.remove('hidden'); noteTimer = 2.6; }
  function showBanner(title, sub) { const b = $('phase-banner'); b.querySelector('.banner-title').textContent = title; b.querySelector('.banner-sub').textContent = sub || ''; b.classList.remove('hidden'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); bannerTimer = 3.4; }

  /* ---------- modals ---------- */
  function bindModals() {
    $('recap-close').addEventListener('click', () => { hideRecap(); Sound.click(); });
    $('modal-recap').addEventListener('click', e => { if (e.target.id === 'modal-recap') hideRecap(); });
    $('victory-again').addEventListener('click', () => { Game.reset('New Games started by the host', true); Sound.click(); });
    $('victory-setup').addEventListener('click', () => { Game.backToLobby(); Sound.click(); });
    $('victory-share').addEventListener('click', () => { Recap.download(); Sound.click(); });
  }
  function showRecap(day, fallen) {
    $('recap-title').textContent = `Day ${day} — Fallen Tributes`;
    $('recap-sub').textContent = fallen.length ? `${fallen.length} tribute${fallen.length > 1 ? 's' : ''} left the arena today` : 'No tributes fell today. The Capitol grows restless…';
    $('recap-list').innerHTML = fallen.map(t => `<div class="fallen"><canvas width="64" height="64" data-avatar="${t.id}"></canvas><div class="fallen-name">${esc(t.name)}</div><div class="note">District ${t.district}</div></div>`).join('');
    $('recap-list').querySelectorAll('canvas[data-avatar]').forEach(c => { const t = tributeById(Number(c.dataset.avatar)); if (t) Avatar.draw(c.getContext('2d'), 32, 32, 22, t, '#8e94a8'); });
    $('modal-recap').classList.remove('hidden');
    gameState.recap.open = true; gameState.recap.timer = CONFIG.RECAP_AUTO_CLOSE_S;
  }
  function hideRecap() { $('modal-recap').classList.add('hidden'); gameState.recap.open = false; }
  function showVictory(winner) { Recap.show(winner); }
  function updateVictoryCountdown(s) { $('victory-count').textContent = Math.max(0, Math.ceil(s)); }
  function hideModals() { Recap.hide(); hideRecap(); }
  function renderRoom() {
    const st = Room.status(), on = st.role !== 'solo' && !!st.code;
    $('room-panel').classList.toggle('hidden', !on);
    $('room-chip').classList.toggle('hidden', !on);
    document.body.classList.toggle('guest', st.role === 'guest'); document.body.classList.toggle('host', st.role === 'host');
    if (!on) return;
    const n = st.guests + 1;
    $('room-code').textContent = st.code;
    $('room-guests').textContent = st.role === 'host' ? `${n} player${n === 1 ? '' : 's'}` : (st.hostOnline ? 'live' : 'host offline');
    $('room-chip-text').textContent = st.role === 'host' ? `${st.code} · ${n} player${n === 1 ? '' : 's'}` : `${st.code} · guest`;
    const me = (gameState.playerName || '').trim().toLowerCase(), b = st.board || [];
    $('room-board').innerHTML = b.length ? b.slice(0, 6).map(e => `<li class="${e.name.toLowerCase() === me ? 'me' : ''}"><span>${esc(e.name)}${e.favourite ? (e.favAlive ? ' <i class="fav-ok" title="favourite still alive">♥</i>' : ' <i class="fav-out" title="favourite eliminated">✕</i>') : ''}</span><span class="rb-net">${e.net >= 0 ? '+' : ''}${e.net}</span></li>`).join('') : '<li><span>No scores yet</span><span></span></li>';
  }
  function favBadge(e) { return e.favourite ? (e.favAlive ? '<span class="chip tiny ok" title="favourite still alive">♥ alive</span>' : '<span class="chip tiny bad" title="favourite eliminated">✕ out</span>') : ''; }
  /* ---------- sponsor panel (arena screen) ---------- */
  function renderGifts() {
    const t = Gifts.myFavourite(), card = $('gift-fav-card'), grid = $('gift-grid'), note = $('gift-note');
    $('gift-fav').textContent = t ? `D${t.district} · ${t.name}` : 'no favourite';
    if (!t) { card.innerHTML = ''; grid.innerHTML = ''; note.textContent = 'Pick a favourite tribute in the lobby to send sponsor gifts. Gifts go only to your own favourite.'; return; }
    const alive = t.status === 'alive';
    card.innerHTML = `<div class="tcard ${alive ? '' : 'out'}" data-id="${t.id}" style="border-top:6px solid ${NPC.colorOf(t.district)}"><div class="tcard-head"><span class="sq ${alive ? '' : 'out'}" ${alive ? sqStyle(t) : ''}>${alive ? t.district : '★'}</span><div><div class="t-name">${esc(t.name)}</div><div class="t-sub">${alive ? esc(NPC.actionLabel(t)) : esc(Feed.hazardName(t.cause))} · ${t.giftsReceived || 0} parachute${t.giftsReceived === 1 ? '' : 's'}</div></div></div>${statusHtml(t)}<div class="bars"><div class="bar" title="health"><b style="width:${t.health}%;background:#c0392b"></b></div><div class="bar" title="food"><b style="width:${100 - t.hunger}%;background:#3f8f4f"></b></div><div class="bar" title="water"><b style="width:${100 - t.thirst}%;background:#3b6ea5"></b></div></div></div>`;
    grid.innerHTML = CONFIG.SPONSOR_GIFTS.map(k => { const g = CONFIG.GIFTS[k], c = Gifts.canSponsor(k); return `<button class="buy ${c.ok ? '' : 'poor'}" data-gift="${k}" title="${c.ok ? 'Send ' + g.label : esc(c.reason)}"><span class="buy-name">${g.icon} ${esc(g.label)}</span><span class="buy-desc">${g.health ? '+' + g.health + ' health' : ''}${g.hunger ? '+' + (-g.hunger) + ' food' : ''}${g.item ? 'item: ' + esc(g.item) : ''}</span><span class="buy-price">${c.ok || !c.poor ? g.cost + ' ◆' : 'Not enough coins'}</span></button>`; }).join('');
    const first = CONFIG.SPONSOR_GIFTS.map(Gifts.canSponsor).find(c => !c.ok);
    note.textContent = first && !first.poor ? first.reason : 'A silver parachute drops on everyone\'s screen. Prices are fixed by the Capitol.';
  }
  function toggleKiosk(force) {
    kiosk = force == null ? !kiosk : force;
    document.body.classList.toggle('kiosk', kiosk);
    if (kiosk) { const el = document.documentElement; if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); gameState.attract.idle = CONFIG.ATTRACT_IDLE_S; toast('Kiosk mode on — press K to leave', 'info'); }
    else { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); document.body.classList.remove('hide-cursor'); }
  }

  /* ---------- per-frame ---------- */
  function markDirty(what) { dirty.add(what); }
  function tick(real) {
    renderHeader();
    refreshAccum += real;
    const holding = performance.now() < holdRenderUntil;
    if (dirty.has('feed')) { if (screen === 'feed') Feed.render(); dirty.delete('feed'); }
    if (dirty.has('replays')) { if (screen === 'feed') renderReplays(); dirty.delete('replays'); }
    if (dirty.has('room')) { renderRoom(); dirty.delete('room'); if (screen === 'betting') renderLeaderboard($('leaderboard')); }
    if (dirty.has('gifts')) { if (screen === 'arena') renderGifts(); dirty.delete('gifts'); }
    if (!holding && (refreshAccum >= 0.33 || dirty.has('events') || dirty.has('bets') || dirty.has('tributes'))) { refreshAccum = 0; renderScreen(screen); dirty.clear(); }
    Feed.animate(Game.nowS);
    if (noteTimer > 0) { noteTimer -= real; if (noteTimer <= 0) $('map-note').classList.add('hidden'); }
    if (tooltipSticky > 0) { tooltipSticky -= real; if (tooltipSticky <= 0) $('tooltip').classList.add('hidden'); }
    if (bannerTimer > 0) { bannerTimer -= real; if (bannerTimer <= 0) $('phase-banner').classList.add('hidden'); }
    if (kiosk) document.body.classList.toggle('hide-cursor', gameState.attract.idle >= CONFIG.KIOSK_CURSOR_HIDE_S);
  }

  function flashLobby(msg) { toast(msg, 'bad'); }
  return { init, setScreen, isScreen, renderAll, onReset, tick, markDirty, selectTribute, selectSector, chipHtml, toast, walletPulse, showTooltip, showTrapTooltip, hideTooltip, flashNote, flashLobby, notify, showBanner, showRecap, hideRecap, showVictory, updateVictoryCountdown, hideModals, renderRoom, renderGifts, toggleKiosk, isKiosk: () => kiosk, renderPhaseStrip: () => {} };
})();
