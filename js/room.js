/* ============================================================
   room.js — the multiplayer client. One relay (server.js + ws)
   is the only way to play together. Flow: HOST creates a room →
   LOBBY (players join, everyone picks a favourite) → host starts
   → room locks → the host browser runs the simulation and relays
   snapshots + events; guests keep their own wallets, bets and
   cameras. Reconnects reuse a per-player token. Without a relay
   the same lobby runs locally (role 'solo').
   ============================================================ */
const Room = (() => {
  let ws = null, role = 'solo', code = null, cfg = null, token = null, lobby = null, board = null, bans = {}, hostOnline = false, retry = 0, scoreT = 0;
  let intent = null;              // { type: 'host' | 'join', name, room } — resent on reconnect
  let leaving = false, wantedRoom = '';
  const HOST_KEY = 'capitol-host-token', GUEST_KEY = c => 'capitol-token-' + c, SAVE_KEY = c => 'capitol-guest-' + c;
  /* rejoin token: this tab's own (sessionStorage, survives a reload) or this browser's for the same name (localStorage, survives relaunch) */
  function guestToken(roomCode, name) {
    try {
      const own = sessionStorage.getItem(GUEST_KEY(roomCode)); if (own) return own;
      const saved = JSON.parse(localStorage.getItem(GUEST_KEY(roomCode)) || 'null');
      if (saved && saved.token && String(saved.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase()) return saved.token;
    } catch (e) { /* ignore */ }
    return null;
  }
  function rememberGuestToken(roomCode, t, name) { try { sessionStorage.setItem(GUEST_KEY(roomCode), t); localStorage.setItem(GUEST_KEY(roomCode), JSON.stringify({ token: t, name })); } catch (e) { /* ignore */ } }

  function init() {
    const params = new URLSearchParams(location.search);
    wantedRoom = (params.get('room') || '').toUpperCase().slice(0, 4);
    return fetch('/config.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(c => { cfg = c; }).catch(() => { cfg = null; });
  }
  function hasRelay() { return !!(cfg && cfg.relay); }
  function wanted() { return wantedRoom; }
  function myName() { return (gameState.playerName || Cast.data.playerName || '').trim(); }

  /* ---- local (solo) lobby: same shape as the server's ---- */
  function localLobby() {
    return { code: null, state: 'lobby', locked: false, allowSolo: true, toggles: { betting: true, gifts: true }, settings: {}, hostOnline: true,
      players: [{ token: 'me', name: myName() || 'Host', role: 'host', favourite: Cast.data.favourite, custom: Cast.data.custom, bans: {}, connected: true, net: 0, balance: gameState.wallet, favAlive: true }] };
  }

  /* ---- connecting ---- */
  function connect() {
    if (ws) return;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (e) { ws = null; onNoRelay(); return; }
    ws.onopen = () => { retry = 0; leaving = false; if (intent) send({ ...intent, token: intent.type === 'host' ? localStorage.getItem(HOST_KEY) : guestToken(intent.room, intent.name) }); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } handle(m); };
    ws.onclose = () => {
      ws = null; hostOnline = false; UI.markDirty('room');
      if (leaving || !intent) return;
      if (lobby) { lobby.hostOnline = role === 'host' ? false : lobby.hostOnline; Lobby.render(); }
      setTimeout(connect, Math.min(CONFIG.LOBBY.reconnectMaxMs, 1500 * ++retry));
    };
    ws.onerror = () => { /* onclose follows */ };
  }
  function send(msg) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(msg)); return true; } return false; }
  function onNoRelay() { if (intent && intent.type === 'host') hostLocal(); else Lobby.onDenied('No relay server reachable. Start the app with "npm start" to play together.'); }

  /* HOST GAME: creates a room on the relay, or a local lobby without one */
  function host(name) {
    leaving = false; intent = { type: 'host', name };
    if (!hasRelay()) { hostLocal(); return; }
    if (ws && ws.readyState === 1) send({ ...intent, token: localStorage.getItem(HOST_KEY) }); else connect();
  }
  function hostLocal() { role = 'solo'; code = null; token = 'me'; lobby = localLobby(); board = null; bans = {}; Lobby.show(); Lobby.render(); UI.markDirty('room'); }
  /* JOIN GAME */
  function join(roomCode, name) {
    roomCode = String(roomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (roomCode.length !== 4) { Lobby.onDenied('A room code has 4 letters'); return; }
    if (!hasRelay()) { Lobby.onDenied('No relay server reachable — joining needs the host\'s "npm start" server.'); return; }
    leaving = false; intent = { type: 'join', room: roomCode, name };
    if (ws && ws.readyState === 1) send({ ...intent, token: guestToken(roomCode, name) }); else connect();
  }
  function leave() {
    leaving = true; intent = null; role = 'solo'; code = null; lobby = null; board = null; bans = {}; hostOnline = false;
    if (ws) { try { ws.close(); } catch (e) { /* ignore */ } ws = null; }
    document.body.classList.remove('guest', 'host');
    UI.markDirty('room');
  }

  /* ---- lobby actions (host / guest / solo) ---- */
  function me() { return lobby ? lobby.players.find(p => p.token === token) || null : null; }
  function players() { return lobby ? lobby.players : []; }
  function pick(slotKey, custom) {
    if (role === 'solo') { const p = me(); if (p) { const taken = lobby.players.find(x => x.favourite === slotKey && x !== p); if (taken) return false; p.favourite = slotKey || null; p.custom = slotKey ? custom : null; } Lobby.render(); return true; }
    return send({ type: 'pick', slotKey: slotKey || '', custom });
  }
  function patchLobby(patch) {
    if (role === 'solo') { Object.assign(lobby, patch); Lobby.render(); return; }
    if (role === 'host') send({ type: 'lobby', patch });
  }
  function kick(t) { if (role === 'host') send({ type: 'kick', token: t }); }
  function ban(t, b) { if (role === 'host') send({ type: 'ban', token: t, bans: b }); }
  function assign(t, slotKey) {
    if (role === 'solo') { pick(slotKey, Cast.data.custom); return; }
    if (role === 'host') send({ type: 'assign', token: t, slotKey: slotKey || '' });
  }
  function canStart() {
    if (!lobby) return false;
    if (role === 'solo') return true;
    if (role !== 'host') return false;
    return lobby.allowSolo || lobby.players.some(p => p.role === 'guest' && p.connected);
  }
  function start(cast, settings) {
    if (role === 'solo') { lobby.state = 'running'; lobby.locked = true; return true; }
    if (role !== 'host') return false;
    return send({ type: 'start', cast, settings, force: !!lobby.allowSolo });
  }
  function end() { if (role === 'host') send({ type: 'end' }); else if (role === 'solo' && lobby) lobby.state = 'ended'; }
  function reopen() {
    if (role === 'solo') { if (lobby) { lobby.state = 'lobby'; lobby.locked = false; } return; }
    if (role === 'host') send({ type: 'reopen' });
  }

  /* ---- bans & toggles ---- */
  function banned(k) { return !!(bans && bans[k]); }
  function toggle(k) { return !lobby || !lobby.toggles || lobby.toggles[k] !== false; }
  function canBet() { return toggle('betting') && !banned('betting'); }
  function canGift() { return toggle('gifts') && !banned('gifts'); }
  function canCamera() { return !banned('cameras'); }

  /* ---- in-game relay ---- */
  function isHost() { return role === 'host'; }
  function isGuest() { return role === 'guest'; }
  function isSolo() { return role === 'solo'; }
  function inRoom() { return role !== 'solo' && !!ws; }
  function connected() { return !!(ws && ws.readyState === 1); }
  function inviteUrl() { const host = cfg && cfg.lanIp ? cfg.lanIp + ':' + (cfg.port || location.port || 8000) : location.host; return location.protocol + '//' + host + '/?room=' + code; }
  function status() { return { role, code, guests: lobby ? lobby.players.filter(p => p.role === 'guest' && p.connected).length : 0, hostOnline, connected: connected(), relay: hasRelay(), board, lobby }; }
  function tick(real) { if (!inRoom()) return; scoreT += real; if (scoreT > 5) { scoreT = 0; sendScore(); } }
  function broadcastSnapshot(snap) { if (isHost()) send({ type: 'snapshot', snap }); }
  function emit(kind, payload) { if (isHost()) send({ type: 'event', kind, payload: payload || {}, alive: aliveTributes().length }); }
  function favAlive() { const t = gameState.favourite ? gameState.tributes.find(x => x.slotKey === gameState.favourite) : null; return !t || t.status === 'alive'; }
  function sendScore() { if (!inRoom()) return; send({ type: 'score', name: myName() || (isHost() ? 'Host' : 'Guest'), net: gameState.wallet - CONFIG.START_COINS, balance: gameState.wallet, favAlive: favAlive() }); }
  function onLocalChange() { sendScore(); saveGuest(); }
  function sendGift(slotKey, gift) { if (isGuest()) return send({ type: 'gift', slotKey, gift }); return false; }

  /* ---- guest wallet survives a reload (same room + token) ---- */
  function saveGuest() {
    if (!isGuest() || !code) return;
    try { sessionStorage.setItem(SAVE_KEY(code), JSON.stringify({ wallet: gameState.wallet, bets: gameState.bets, betHistory: gameState.betHistory, coinsWagered: gameState.coinsWagered, coinsWon: gameState.coinsWon, coinsSpent: gameState.coinsSpent, followed: gameState.followed, favourite: gameState.favourite })); } catch (e) { /* ignore */ }
  }
  function restoreGuest() {
    if (!isGuest() || !code) return false;
    try { const s = JSON.parse(sessionStorage.getItem(SAVE_KEY(code))); if (!s) return false; Object.assign(gameState, { wallet: s.wallet, bets: s.bets || [], betHistory: s.betHistory || [], coinsWagered: s.coinsWagered || 0, coinsWon: s.coinsWon || 0, coinsSpent: s.coinsSpent || 0, followed: s.followed || [], favourite: s.favourite || gameState.favourite }); return true; } catch (e) { return false; }
  }
  function clearGuest() { if (code) try { sessionStorage.removeItem(SAVE_KEY(code)); } catch (e) { /* ignore */ } }

  /* ---- messages from the relay ---- */
  function bySlot(slot) { return slot ? gameState.tributes.find(t => t.slotKey === slot) || null : null; }
  function handle(m) {
    switch (m.type) {
      case 'room': {
        role = m.role; code = m.code; token = m.token; hostOnline = role === 'host' || hostOnline;
        if (role === 'host') localStorage.setItem(HOST_KEY, token); else rememberGuestToken(code, token, intent && intent.name);
        document.body.classList.toggle('guest', role === 'guest'); document.body.classList.toggle('host', role === 'host');
        if (role === 'host' && m.state !== 'lobby') { send({ type: 'reopen' }); UI.toast('Your previous Games were lost on reload — back to the lobby', 'info'); Lobby.show(); }
        else if (role === 'guest' && m.state !== 'lobby') { Lobby.onStart(m.cast, m.settings, true); }
        else Lobby.show();
        UI.markDirty('room');
        return;
      }
      case 'lobby': lobby = m.lobby; { const p = me(); bans = p ? (p.bans || {}) : {}; hostOnline = lobby.hostOnline; } Lobby.render(); UI.markDirty('room'); UI.markDirty('gifts'); return;
      case 'board': board = m.board; UI.markDirty('room'); return;
      case 'denied': Lobby.onDenied(m.reason || 'Not allowed'); return;
      case 'kicked': leaving = true; intent = null; if (ws) { try { ws.close(); } catch (e) { /* ignore */ } ws = null; } role = 'solo'; lobby = null; clearGuest(); Lobby.onKicked(m.reason || 'Removed from the room'); return;
      case 'bans': bans = m.bans || {}; UI.toast(Object.keys(bans).length ? 'The host changed what you may do: ' + Object.keys(bans).join(', ') + ' off' : 'The host lifted your restrictions', 'info'); UI.markDirty('gifts'); UI.markDirty('bets'); return;
      case 'hello': UI.toast(`${m.name} joined the room`, 'info'); return;
      case 'hostLeft': hostOnline = false; UI.toast('The host disconnected — waiting for them to come back', 'bad'); UI.markDirty('room'); return;
      case 'gift': if (isHost()) Gifts.fromGuest(m); return;
      case 'start': if (isGuest()) Lobby.onStart(m.cast, m.settings, false); return;
      case 'reopen': if (isGuest()) Lobby.onReopen(); return;
      default: break;
    }
    if (!isGuest()) return;
    if (m.type === 'snapshot') { hostOnline = true; Sync.receive(m.snap); return; }
    if (m.type !== 'event') return;
    const p = m.payload || {};
    switch (m.kind) {
      case 'elimination': { const t = bySlot(p.slot); if (!t) return; const k = bySlot(p.killer); t.lastWeapon = p.weapon || 'none'; t.status = 'eliminated'; Replay.mark(k ? `${k.name} eliminates ${t.name} — ${Feed.sectorName(Geo.sectorAt(t.x, t.y))}` : `${t.name} is out — ${Feed.sectorName(Geo.sectorAt(t.x, t.y))}`, t.x, t.y, 'elimination'); Betting.onElimination(t, k, m.alive); break; }
      case 'newDay': Betting.onNewDay(); break;
      case 'nightfall': Betting.onNightfall(); break;
      case 'eventStart': Betting.onEventStart({ id: p.id, type: p.type }); break;
      case 'eventEnd': Betting.onEventEnd({ id: p.id }); break;
      case 'feastStart': Betting.onFeastStart(); break;
      case 'feastArrival': { const t = bySlot(p.slot); if (t) Betting.onFeastArrival(t); break; }
      case 'fightStart': { const a = bySlot(p.a), b = bySlot(p.b); if (!a || !b) return; const f = { id: p.fightId, a: a.id, b: b.id, bonus: p.bonus || 1, round: 0 }; gameState.fights.push(f); Betting.onFightStart(f, a, b); break; }
      case 'fightEnd': { const f = gameState.fights.find(x => x.id === p.fightId) || { id: p.fightId }; Betting.onFightEnd(f, bySlot(p.winner), bySlot(p.loser)); gameState.fights = gameState.fights.filter(x => x.id !== p.fightId); break; }
      case 'victory': Betting.onVictory(bySlot(p.slot)); break;
      case 'restart': { const keep = gameState.followed.slice(), fav = gameState.favourite; gameState = createInitialState(gameState); gameState.followed = keep; gameState.favourite = fav; gameState.stage = 'countdown'; Replay.reset(); UI.onReset(); clearGuest(); UI.toast('The host started new Games — fresh 1,000 coins', 'info'); break; }
      default: break;
    }
  }

  return { init, hasRelay, wanted, host, join, leave, pick, patchLobby, kick, ban, assign, canStart, start, end, reopen, banned, toggle, canBet, canGift, canCamera, isHost, isGuest, isSolo, inRoom, connected, inviteUrl, status, tick, emit, broadcastSnapshot, onLocalChange, sendScore, sendGift, saveGuest, restoreGuest, me, players, lobby: () => lobby, board: () => board, code: () => code, myToken: () => token };
})();
