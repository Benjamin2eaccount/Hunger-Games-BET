/* ============================================================
   room.js — invite other gamblers. The HOST browser runs the
   simulation and streams snapshots + events through the
   WebSocket relay in server.js; GUESTS (?room=XXXX) render the
   same arena read-only but keep their OWN wallet, bets and
   cameras, resolved client-side from the host's events. A
   shared leaderboard lives on the server. If the socket is
   unavailable, single-player works exactly as before.
   ============================================================ */
const Room = (() => {
  let ws = null, role = 'solo', code = null, guests = 0, board = null, cfg = null, scoreT = 0, hostOnline = false, retry = 0;
  const KEY = 'capitol-room-code';

  function makeCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
  function init() {
    const params = new URLSearchParams(location.search);
    const wanted = (params.get('room') || '').toUpperCase();
    if (wanted) { code = wanted; role = 'guest'; document.body.classList.add('guest'); }
    else { code = localStorage.getItem(KEY) || makeCode(); localStorage.setItem(KEY, code); }
    if (Share.isSpectator()) return;
    fetch('/config.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(c => { cfg = c; if (c && c.relay) connect(); }).catch(() => { cfg = null; });
  }
  function connect() {
    if (ws) return;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (e) { ws = null; return; }
    ws.onopen = () => {
      retry = 0;
      if (role === 'guest') ws.send(JSON.stringify({ type: 'join', room: code, name: gameState.playerName || 'Guest' }));
      else { role = 'host'; ws.send(JSON.stringify({ type: 'host', room: code, name: gameState.playerName || 'Host' })); }
      sendScore(); UI.markDirty('room');
    };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } handle(m); };
    ws.onclose = () => { ws = null; if (role === 'host') role = 'solo'; hostOnline = false; UI.markDirty('room'); setTimeout(connect, Math.min(15000, 2000 * ++retry)); };
    ws.onerror = () => { /* onclose follows */ };
  }
  function send(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
  function isHost() { return role === 'host'; }
  function isGuest() { return role === 'guest'; }
  function inRoom() { return role !== 'solo' && !!ws; }
  function inviteUrl() { const host = cfg && cfg.lanIp ? cfg.lanIp + ':' + (cfg.port || location.port || 8000) : location.host; return location.protocol + '//' + host + '/?room=' + code; }
  function status() { return { role, code, guests, hostOnline, connected: !!(ws && ws.readyState === 1), relay: !!(cfg && cfg.relay), board }; }

  /* ---- host side ---- */
  function tick(real) {
    if (!isHost()) return;
    scoreT += real;
    if (scoreT > 5) { scoreT = 0; sendScore(); }
  }
  function broadcastSnapshot(snap) { if (isHost()) send({ type: 'snapshot', snap }); }
  function emit(kind, payload) { if (isHost()) send({ type: 'event', kind, payload: payload || {}, alive: aliveTributes().length }); }
  function sendScore() { if (!inRoom()) return; send({ type: 'score', name: (gameState.playerName || (isHost() ? 'Host' : 'Guest')).trim(), net: gameState.wallet - CONFIG.START_COINS, balance: gameState.wallet }); }
  function onLocalChange() { sendScore(); }

  /* ---- guest side ---- */
  function bySlot(slot) { return slot ? gameState.tributes.find(t => t.slotKey === slot) || null : null; }
  function handle(m) {
    if (m.type === 'board') { board = m.board; guests = m.guests; UI.markDirty('room'); return; }
    if (m.type === 'joined') { hostOnline = m.hostOnline; UI.toast(hostOnline ? `Joined room ${code}` : `Room ${code}: waiting for the host…`, 'info'); UI.markDirty('room'); return; }
    if (m.type === 'hello') { UI.toast(`${m.name} joined the room`, 'info'); return; }
    if (m.type === 'hostLeft') { hostOnline = false; UI.toast('The host left the room', 'bad'); UI.markDirty('room'); return; }
    if (!isGuest()) return;
    if (m.type === 'snapshot') { hostOnline = true; Share.receive(m.snap); return; }
    if (m.type !== 'event') return;
    const p = m.payload || {};
    switch (m.kind) {
      case 'elimination': { const t = bySlot(p.slot); if (!t) return; t.lastWeapon = p.weapon || 'none'; t.status = 'eliminated'; Betting.onElimination(t, bySlot(p.killer), m.alive); break; }
      case 'newDay': Betting.onNewDay(); break;
      case 'nightfall': Betting.onNightfall(); break;
      case 'eventStart': Betting.onEventStart({ id: p.id, type: p.type }); break;
      case 'eventEnd': Betting.onEventEnd({ id: p.id }); break;
      case 'feastStart': Betting.onFeastStart(); break;
      case 'feastArrival': { const t = bySlot(p.slot); if (t) Betting.onFeastArrival(t); break; }
      case 'fightStart': { const a = bySlot(p.a), b = bySlot(p.b); if (!a || !b) return; const f = { id: p.fightId, a: a.id, b: b.id, bonus: p.bonus || 1, round: 0 }; gameState.fights.push(f); Betting.onFightStart(f, a, b); break; }
      case 'fightEnd': { const f = gameState.fights.find(x => x.id === p.fightId) || { id: p.fightId }; Betting.onFightEnd(f, bySlot(p.winner), bySlot(p.loser)); gameState.fights = gameState.fights.filter(x => x.id !== p.fightId); break; }
      case 'victory': Betting.onVictory(bySlot(p.slot)); break;
      case 'restart': { const keep = gameState.followed.slice(); gameState = createInitialState(gameState); gameState.followed = keep; gameState.stage = 'countdown'; Replay.reset(); UI.onReset(); UI.toast('The host started new Games — fresh 1,000 coins', 'info'); break; }
      default: break;
    }
  }

  return { init, tick, emit, broadcastSnapshot, onLocalChange, isHost, isGuest, inRoom, inviteUrl, status, board: () => board, guests: () => guests, code: () => code };
})();
