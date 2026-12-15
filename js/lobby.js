/* ============================================================
   lobby.js — the room lobby: code + QR, live player list, host
   powers (lock, solo, betting/gifts toggles, kick, per-player
   bans, reassign), favourite tribute pick + customisation with a
   fair stat budget, arena + modifiers (host only), start. Works
   identically for the relay lobby and the local solo lobby.
   ============================================================ */
const Lobby = (() => {
  const $ = id => document.getElementById(id);
  const esc = Util.escapeHtml;
  let custom = null, myPick = null, pickT = null, open = false, rendering = false;

  function init() {
    $('lobby-start').addEventListener('click', () => { Sound.unlock(); Game.startGames(); });
    $('lobby-leave').addEventListener('click', () => { Room.leave(); hide(); Home.show(); Sound.click(); });
    $('lobby-lock').addEventListener('change', () => Room.patchLobby({ locked: $('lobby-lock').checked }));
    $('lobby-solo').addEventListener('change', () => Room.patchLobby({ allowSolo: $('lobby-solo').checked }));
    ['lobby-betting', 'lobby-gifts'].forEach(id => $(id).addEventListener('change', () => Room.patchLobby({ toggles: { betting: $('lobby-betting').checked, gifts: $('lobby-gifts').checked } })));
    $('lobby-players').addEventListener('click', e => {
      const b = e.target.closest('[data-kick]'); if (b) { Room.kick(b.dataset.kick); Sound.click(); return; }
      const cb = e.target.closest('input[data-ban]'); if (cb) { const row = cb.closest('[data-token]'), bans = {}; row.querySelectorAll('input[data-ban]').forEach(x => { if (x.checked) bans[x.dataset.ban] = true; }); Room.ban(row.dataset.token, bans); }
    });
    $('lobby-players').addEventListener('change', e => { const sel = e.target.closest('select[data-assign]'); if (sel) Room.assign(sel.dataset.assign, sel.value); });
    $('fav-pick').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (!b || b.disabled) return; pick(b.dataset.key); Sound.click(); });
    $('fav-custom').addEventListener('click', e => {
      const look = e.target.closest('[data-look]');
      if (look && custom) { Cast.cycleLook(custom, myPick, look.dataset.look, Number(look.dataset.dir)); drawPreview(); sendPick(); Sound.click(); }
    });
    $('fav-name').addEventListener('input', () => { if (!custom) return; custom.name = $('fav-name').value.slice(0, CONFIG.LOBBY.tributeNameMax); drawPreview(); sendPick(); });
    $('fav-stats').addEventListener('input', e => {
      const inp = e.target.closest('input[data-stat]'); if (!inp || !custom) return;
      const k = inp.dataset.stat, others = Cast.statsSum(custom.stats) - custom.stats[k], max = Math.min(CONFIG.STAT_MAX, Cast.budget() - others - (CONFIG.STATS.length - 1) * 0 );
      let v = Util.clamp(Number(inp.value), CONFIG.STAT_MIN, CONFIG.STAT_MAX);
      if (others + v > Cast.budget()) { v = Math.max(CONFIG.STAT_MIN, Cast.budget() - others); inp.value = v; UI.flashLobby('No points left — lower another stat first'); }
      custom.stats[k] = v; renderBudget(); sendPick();
    });
    $('fav-random').addEventListener('click', () => { if (!custom) return; const p = Cast.parseKey(myPick); custom = { name: NPC.randomName(p.gender, new Set()), look: { skin: Util.randInt(0, Avatar.SKIN.length - 1), hair: Util.randInt(0, Avatar.HAIR.length - 1), hairStyle: Util.randInt(0, Avatar.STYLES - 1), face: Util.randInt(0, Avatar.FACES - 1), outfit: Util.randInt(0, CONFIG.OUTFIT_VARIANTS - 1) }, stats: Cast.randomStats() }; renderCustom(); sendPick(); Sound.click(); });
    $('fav-unpick').addEventListener('click', () => { pick(null); Sound.click(); });
    $('arena-pick').addEventListener('click', e => { const b = e.target.closest('[data-arena]'); if (!b || !hostLike()) return; Cast.data.arena = b.dataset.arena; Cast.save(); pushSettings(); renderArena(); Sound.click(); });
    $('mod-list').addEventListener('click', e => { const b = e.target.closest('[data-mod]'); if (!b || !hostLike()) return; const k = b.dataset.mod; Cast.data.modifiers[k] = !Cast.data.modifiers[k]; Cast.save(); pushSettings(); renderMods(); Sound.click(); });
    $('lobby-mapmaker').addEventListener('click', () => { MapMaker.open(null); Sound.click(); });
    $('arena-pick').addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (!b || !hostLike()) return; e.stopPropagation(); MapMaker.open(b.dataset.edit); Sound.click(); });
  }

  function hostLike() { return Room.isHost() || Room.isSolo(); }
  function show() {
    open = true; Home.hide();
    $('screen-lobby').classList.remove('hidden'); document.body.classList.add('in-lobby');
    const me = Room.me();
    myPick = me ? me.favourite : null; custom = me && me.custom ? { ...me.custom, stats: Cast.normalizeStats(me.custom.stats) } : null;
    if (!myPick && Cast.data.favourite && !taken(Cast.data.favourite)) pick(Cast.data.favourite);
    if (hostLike()) pushSettings();
    render(); Cast.idleTimer = 0;
  }
  function hide() { open = false; $('screen-lobby').classList.add('hidden'); document.body.classList.remove('in-lobby'); }
  function isOpen() { return open; }
  function taken(key) { const p = Room.players().find(x => x.favourite === key); return p && p.token !== Room.myToken() ? p : null; }
  function settings() { return { arena: Cast.data.arena, modifiers: { ...Cast.data.modifiers }, customArena: Arenas.exportFor(Cast.data.arena) }; }
  function pushSettings() { Room.patchLobby({ settings: settings() }); }

  /* ---- picking ---- */
  function pick(key) {
    if (key) { const t = taken(key); if (t) { UI.toast(`${t.name} already picked that tribute`, 'bad'); return; } }
    myPick = key;
    if (key) { if (!custom) custom = Cast.defaultCustom(key); else if (!custom.name) custom.name = Cast.defaultCustom(key).name; }
    Cast.data.favourite = key; Cast.data.custom = key ? custom : Cast.data.custom; Cast.saveSoon();
    clearTimeout(pickT); pickT = null;
    Room.pick(key, key ? custom : null);
    render();
  }
  function sendPick() {
    Cast.data.custom = custom; Cast.saveSoon();
    clearTimeout(pickT);
    pickT = setTimeout(() => { pickT = null; Room.pick(myPick, custom); }, CONFIG.LOBBY.pickDebounceMs);
  }

  /* ---- render ---- */
  function render() {
    if (!open || rendering) return;
    rendering = true;
    try {
      const L = Room.lobby() || { players: [], state: 'lobby', toggles: {} }, host = hostLike(), st = Room.status();
      document.body.classList.toggle('lobby-host', host);
      $('lobby-code').textContent = st.code || 'SOLO';
      $('lobby-state').textContent = L.state !== 'lobby' ? 'games in progress' : L.locked ? 'locked' : 'open';
      $('lobby-state').className = 'chip ' + (L.state !== 'lobby' ? 'bad' : L.locked ? '' : 'ok');
      $('lobby-note').textContent = st.relay && st.code ? `Friends on the same wifi open ${Room.inviteUrl()} or scan the code, type ${st.code} and their name.` : 'No relay server running — single player with random tributes. Start the app with "npm start" to invite friends over wifi.';
      if (host && st.relay && st.code) { try { QR.draw($('lobby-qr'), Room.inviteUrl(), 4); $('lobby-qr').classList.remove('hidden'); } catch (e) { $('lobby-qr').classList.add('hidden'); } } else $('lobby-qr').classList.add('hidden');
      const me = Room.me();
      if (me && me.favourite !== myPick && !pickT) { myPick = me.favourite; if (me.custom) custom = { ...me.custom, stats: Cast.normalizeStats(me.custom.stats) }; }
      renderPlayers(L, host);
      renderFav(L);
      renderArena(); renderMods();
      const can = Room.canStart();
      $('lobby-start').disabled = !can;
      $('lobby-start').title = can ? '' : 'Wait for at least one other player, or allow solo play';
      if (!host) { $('lobby-wait').textContent = L.hostOnline ? 'Waiting for the host to start the Games…' : 'The host is offline — waiting for them to come back…'; }
      $('lobby-lock').checked = !!L.locked; $('lobby-solo').checked = !!L.allowSolo;
      $('lobby-betting').checked = !L.toggles || L.toggles.betting !== false; $('lobby-gifts').checked = !L.toggles || L.toggles.gifts !== false;
    } finally { rendering = false; }
  }
  function slotLabel(key) { const p = Cast.parseKey(key); return p ? `D${p.district} ${p.gender}` : key; }
  function renderPlayers(L, host) {
    const mine = Room.myToken();
    $('lobby-count').textContent = `${L.players.length} player${L.players.length === 1 ? '' : 's'}`;
    const options = ['<option value="">— no favourite —</option>'].concat(Cast.allSlotKeys().map(k => `<option value="${k}">${slotLabel(k)}</option>`)).join('');
    $('lobby-players').innerHTML = L.players.map(p => {
      const fav = p.favourite ? `${esc((p.custom && p.custom.name) || slotLabel(p.favourite))} <small>(${slotLabel(p.favourite)})</small>` : '<small>no favourite yet</small>';
      const bans = p.bans || {};
      return `<li class="player ${p.token === mine ? 'me' : ''} ${p.connected ? '' : 'offline'}" data-token="${p.token}">
        <div class="p-main"><span class="dot ${p.connected ? 'on' : ''}"></span><b>${esc(p.name)}</b>${p.role === 'host' ? ' <span class="chip tiny">host</span>' : ''}${p.token === mine ? ' <span class="chip tiny gold">you</span>' : ''}<div class="t-sub">♥ ${fav}</div></div>
        ${host && p.role !== 'host' ? `<div class="p-tools"><label class="mini"><input type="checkbox" data-ban="betting" ${bans.betting ? 'checked' : ''}> no betting</label><label class="mini"><input type="checkbox" data-ban="gifts" ${bans.gifts ? 'checked' : ''}> no gifts</label><label class="mini"><input type="checkbox" data-ban="cameras" ${bans.cameras ? 'checked' : ''}> no cameras</label><label class="mini"><input type="checkbox" data-ban="muted" ${bans.muted ? 'checked' : ''}> muted</label><select data-assign="${p.token}" class="mini-select" title="Reassign favourite">${options}</select><button class="btn small" data-kick="${p.token}">Kick</button></div>` : ''}
      </li>`;
    }).join('') || '<li class="empty">Nobody here yet.</li>';
    $('lobby-players').querySelectorAll('select[data-assign]').forEach(sel => { const p = L.players.find(x => x.token === sel.dataset.assign); sel.value = p && p.favourite ? p.favourite : ''; });
  }
  function renderFav(L) {
    const mine = Room.myToken();
    $('fav-chip').textContent = myPick ? `${(custom && custom.name) || ''} · ${slotLabel(myPick)}` : 'none picked';
    $('fav-pick').innerHTML = Cast.allSlotKeys().map(k => {
      const p = Cast.parseKey(k), owner = L.players.find(x => x.favourite === k), isMine = owner && owner.token === mine;
      const col = NPC.colorOf(p.district);
      return `<button class="fav ${isMine ? 'mine' : owner ? 'taken' : ''}" data-key="${k}" ${owner && !isMine ? 'disabled' : ''} style="--dc:${col}"><span class="sq" style="background:${col};color:#1d2330">${p.district}</span><span class="fav-g">${p.gender === 'F' ? '♀' : '♂'}</span><span class="fav-who">${owner ? esc(owner.name) : 'free'}</span></button>`;
    }).join('');
    $('fav-custom').classList.toggle('hidden', !myPick);
    if (myPick) renderCustom();
  }
  function renderCustom() {
    if (!custom) return;
    if (document.activeElement !== $('fav-name')) $('fav-name').value = custom.name || '';
    $('fav-stats').innerHTML = Object.entries(CONFIG.STAT_GROUPS).map(([g, keys]) => `<div class="eyebrow stat-group-title">${g}</div>` + keys.map(k => `<label title="${esc(CONFIG.STAT_DESC[k] || k)}"><span>${CONFIG.STAT_LABELS[k]}</span><input type="range" min="${CONFIG.STAT_MIN}" max="${CONFIG.STAT_MAX}" data-stat="${k}" value="${custom.stats[k]}"><b data-val="${k}">${custom.stats[k]}</b></label>`).join('')).join('');
    renderBudget(); drawPreview();
  }
  function renderBudget() {
    const left = Cast.budget() - Cast.statsSum(custom.stats);
    $('fav-budget').textContent = left > 0 ? `${left} point${left === 1 ? '' : 's'} left` : 'all points used';
    $('fav-budget').className = 'chip ' + (left > 0 ? 'gold' : 'ok');
    $('fav-stats').querySelectorAll('b[data-val]').forEach(b => { b.textContent = custom.stats[b.dataset.val]; });
  }
  function drawPreview() {
    const c = $('fav-canvas'), ctx = c.getContext('2d'), p = Cast.parseKey(myPick) || { district: 1, gender: 'F' };
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#9ccf5f'; ctx.fillRect(0, 110, c.width, 40);
    const fake = { name: custom.name, district: p.district, gender: p.gender, look: custom.look, bob: 0, inventory: [] };
    Sprite.draw(ctx, fake, 60, 128, 96, Game.nowS, { anim: 'idle', facing: 1 });
  }
  function renderArena() {
    const host = hostLike(), L = Room.lobby(), arena = host ? Cast.data.arena : ((L && L.settings && L.settings.arena) || CONFIG.DEFAULT_ARENA);
    if (!host && L && L.settings && L.settings.customArena) Arenas.receive(L.settings.customArena);
    const list = Arenas.list();
    $('arena-pick').innerHTML = list.map(a => {
      const swatches = [...new Set(Object.values(a.biomes || {}))].slice(0, 6).map(b => `<i style="background:${(CONFIG.BIOME_STYLES[b] || {}).base || '#999'}"></i>`).join('');
      return `<button class="arena-card ${arena === a.key ? 'active' : ''}" data-arena="${a.key}" ${host ? '' : 'disabled'}><div class="a-name">${a.icon || '🗺'} ${esc(a.label)}</div><div class="swatches">${swatches}</div><div class="a-desc">${esc(a.desc || '')}</div><div class="a-sig">${a.custom ? 'CUSTOM ARENA' : 'SIGNATURE: ' + esc(((a.signature || {}).label || '').toUpperCase())}</div>${a.custom && host ? `<span class="btn small a-edit" data-edit="${a.key}">✎ Edit</span>` : ''}</button>`;
    }).join('');
  }
  function renderMods() {
    const host = hostLike(), L = Room.lobby(), mods = host ? Cast.data.modifiers : ((L && L.settings && L.settings.modifiers) || Cast.data.modifiers);
    $('mod-list').innerHTML = Object.entries(CONFIG.MODIFIERS).map(([k, m]) => `<div class="mod ${mods[k] ? 'on' : ''} ${host ? '' : 'ro'}" data-mod="${k}" role="checkbox" aria-checked="${!!mods[k]}"><div class="m-box">${mods[k] ? '✓' : ''}</div><div><div class="m-name">${esc(m.label)}</div><div class="m-desc">${esc(m.desc)}</div></div></div>`).join('');
  }

  /* ---- relay callbacks ---- */
  function onDenied(reason) { if (Home.isJoinOpen()) Home.joinError(reason); else UI.toast(reason, 'bad'); Sound.deny(); }
  function onKicked(reason) { hide(); Game.toHome(); Home.show(); UI.toast(reason, 'bad'); }
  function onStart(cast, settings, rejoin) {
    const me = Room.me();
    if (me) { Cast.data.favourite = me.favourite; if (me.custom) Cast.data.custom = me.custom; }
    if (settings) { if (Cast.arenaExists(settings.arena)) Cast.data.arena = settings.arena; if (settings.modifiers) Cast.data.modifiers = { ...Cast.data.modifiers, ...settings.modifiers }; if (settings.customArena && typeof Arenas !== 'undefined') Arenas.receive(settings.customArena); }
    hide(); Home.hide();
    Game.beginAsGuest(cast, rejoin);
  }
  function onReopen() { Game.backToLobby(); }

  /* host: the picks that become the cast */
  function picks() { return Room.players().filter(p => p.favourite).map(p => ({ slotKey: p.favourite, custom: p.custom, player: p.name })); }

  return { init, show, hide, isOpen, render, pick, onDenied, onKicked, onStart, onReopen, picks, settings, pushSettings, drawPreview };
})();
