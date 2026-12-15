/* ============================================================
   server.js — static file server + WebSocket relay for the
   Capitol Viewer Console. `npm start` → http://<LAN-ip>:8000
   Rooms: the HOST creates one (4-letter code), players JOIN
   while the lobby is open, everyone picks a favourite tribute,
   the host starts the Games and the room locks. The host browser
   runs the simulation and relays snapshots + events; guests keep
   their own wallets. Reconnects use a per-player token.
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8000;
const ROOT = __dirname;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
const ROOM_IDLE_MS = 6 * 60 * 60 * 1000;        // forget a room nobody touched for 6 h
const LOBBY_PRUNE_MS = 2 * 60 * 1000;           // drop a guest who left the lobby (not the Games) 2 min ago

function lanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) for (const n of nets[name]) if (n.family === 'IPv4' && !n.internal && !/^169\.254\./.test(n.address)) return n.address;
  return '127.0.0.1';
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/config.json') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ lanIp: lanIp(), port: PORT, relay: !!WebSocketServer }));
    return;
  }
  let file = decodeURIComponent(url.pathname);
  if (file === '/' || file === '') file = '/index.html';
  const full = path.normalize(path.join(ROOT, file));
  if (!full.startsWith(ROOT) || /node_modules|server\.js|package/.test(full)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

/* ---------- WebSocket relay (optional: works without the ws package, minus multiplayer) ---------- */
let WebSocketServer = null;
try { WebSocketServer = require('ws').WebSocketServer; } catch (e) { console.log('ws package not installed — static server only (run: npm install)'); }

const rooms = new Map();   // code → room
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeCode() { let s = ''; for (let i = 0; i < 4; i++) s += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]; return rooms.has(s) ? makeCode() : s; }
function token() { return crypto.randomBytes(12).toString('hex'); }
function open(ws) { return ws && ws.readyState === 1; }
function send(ws, msg) { if (open(ws)) ws.send(JSON.stringify(msg)); }
function clean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, '').trim().slice(0, n || 20); }
const BAN_KEYS = ['betting', 'gifts', 'cameras', 'muted'];

function newRoom(code) {
  return { code, state: 'lobby', locked: false, allowSolo: false, toggles: { betting: true, gifts: true }, settings: {}, cast: null, players: new Map(), host: null, hostToken: null, touched: Date.now() };
}
function publicPlayer(p) { return { token: p.token, name: p.name, role: p.role, favourite: p.favourite, custom: p.custom, bans: p.bans, connected: open(p.ws), net: p.net, balance: p.balance, favAlive: p.favAlive }; }
function lobbyMsg(r) {
  return { type: 'lobby', lobby: { code: r.code, state: r.state, locked: r.locked, allowSolo: r.allowSolo, toggles: r.toggles, settings: r.settings, players: [...r.players.values()].map(publicPlayer), hostOnline: open(r.host) } };
}
function boardMsg(r) {
  const list = [...r.players.values()].map(p => ({ name: p.name, net: p.net || 0, balance: p.balance == null ? 1000 : p.balance, role: p.role, favourite: p.favourite, favAlive: !!p.favAlive, connected: open(p.ws), muted: !!(p.bans && p.bans.muted) })).sort((a, b) => b.net - a.net);
  return { type: 'board', board: list.slice(0, 30), guests: [...r.players.values()].filter(p => p.role === 'guest' && open(p.ws)).length };
}
function broadcast(r, msg, except) { const s = JSON.stringify(msg); for (const p of r.players.values()) if (p.ws !== except && open(p.ws)) p.ws.send(s); }
function pushLobby(r) { r.touched = Date.now(); broadcast(r, lobbyMsg(r)); }
function guests(r) { return [...r.players.values()].filter(p => p.role === 'guest'); }
function favouriteTakenBy(r, slotKey) { for (const p of r.players.values()) if (p.favourite === slotKey) return p; return null; }
function hostCount(r) { return [...r.players.values()].filter(p => p.role === 'guest').length; }

setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (now - r.touched > ROOM_IDLE_MS && ![...r.players.values()].some(p => open(p.ws))) { rooms.delete(code); continue; }
    if (r.state !== 'lobby') continue;
    let changed = false;
    for (const p of [...r.players.values()]) if (p.role === 'guest' && !open(p.ws) && p.lastSeen && now - p.lastSeen > LOBBY_PRUNE_MS) { r.players.delete(p.token); changed = true; }
    if (changed) { pushLobby(r); broadcast(r, boardMsg(r)); }
  }
}, 15 * 1000).unref();

if (WebSocketServer) {
  const wss = new WebSocketServer({ server });
  wss.on('connection', ws => {
    let r = null, me = null;
    const isHost = () => me && me.role === 'host' && r && r.host === ws;

    function attach(room, player) {
      r = room; me = player; player.ws = ws; r.touched = Date.now();
      if (player.role === 'host') r.host = ws;
      send(ws, { type: 'room', code: r.code, token: player.token, role: player.role, state: r.state, cast: r.state !== 'lobby' ? r.cast : null, settings: r.settings });
      send(ws, boardMsg(r));
      pushLobby(r);
      broadcast(r, boardMsg(r), ws);
    }

    ws.on('message', raw => {
      let msg; try { msg = JSON.parse(raw); } catch (e) { return; }
      const t = msg.type;

      /* ---- create / reattach as host ---- */
      if (t === 'host') {
        let room = null;
        if (msg.token) for (const x of rooms.values()) if (x.hostToken === msg.token) room = x;
        if (!room) { room = newRoom(makeCode()); rooms.set(room.code, room); room.hostToken = token(); room.players.set(room.hostToken, { token: room.hostToken, name: clean(msg.name) || 'Host', role: 'host', favourite: null, custom: null, bans: {}, ws: null, net: 0, balance: 1000, favAlive: true }); }
        const p = room.players.get(room.hostToken);
        if (msg.name) p.name = clean(msg.name) || p.name;
        if (open(room.host) && room.host !== ws) { send(room.host, { type: 'kicked', reason: 'The host opened the room in another tab' }); try { room.host.close(); } catch (e) { /* ignore */ } }
        attach(room, p);
        return;
      }

      /* ---- join ---- */
      if (t === 'join') {
        const code = clean(msg.room, 4).toUpperCase(), room = rooms.get(code);
        if (!room) { send(ws, { type: 'denied', reason: 'Room ' + code + ' does not exist. Check the code with the host.' }); return; }
        let p = msg.token ? room.players.get(msg.token) : null;
        if (p && p.role === 'host') p = null;
        const wantedName = clean(msg.name) || 'Guest';
        if (!p) { const dup = [...room.players.values()].find(x => x.role === 'guest' && !open(x.ws) && x.name.toLowerCase() === wantedName.toLowerCase()); if (dup) p = dup; }
        if (!p) {
          if (room.state !== 'lobby') { send(ws, { type: 'denied', reason: 'Games in progress, invite only. Ask the host to reopen the lobby.' }); return; }
          if (room.locked) { send(ws, { type: 'denied', reason: 'The host locked this room.' }); return; }
          const name = wantedName;
          p = { token: token(), name, role: 'guest', favourite: null, custom: null, bans: {}, ws: null, net: 0, balance: 1000, favAlive: true };
          room.players.set(p.token, p);
          if (open(room.host)) send(room.host, { type: 'hello', name: p.name });
        } else {
          if (open(p.ws) && p.ws !== ws) { send(p.ws, { type: 'kicked', reason: 'You reconnected from another tab' }); try { p.ws.close(); } catch (e) { /* ignore */ } }
          if (msg.name) p.name = clean(msg.name) || p.name;
        }
        attach(room, p);
        return;
      }

      if (!r || !me) return;
      r.touched = Date.now();

      /* ---- lobby actions ---- */
      if (t === 'pick') {
        if (r.state !== 'lobby') { send(ws, { type: 'denied', reason: 'The Games already started' }); return; }
        const key = clean(msg.slotKey, 8);
        const taken = key ? favouriteTakenBy(r, key) : null;
        if (taken && taken !== me) { send(ws, { type: 'denied', reason: `${taken.name} already picked that tribute` }); return; }
        me.favourite = key || null;
        if (msg.custom && typeof msg.custom === 'object') me.custom = { name: clean(msg.custom.name, 24), look: msg.custom.look && typeof msg.custom.look === 'object' ? msg.custom.look : null, stats: msg.custom.stats && typeof msg.custom.stats === 'object' ? msg.custom.stats : null };
        if (!key) me.custom = null;
        pushLobby(r);
        return;
      }
      if (t === 'score') { me.net = Number(msg.net) || 0; me.balance = Number(msg.balance) || 0; me.favAlive = msg.favAlive !== false; if (msg.name) me.name = clean(msg.name) || me.name; broadcast(r, boardMsg(r)); return; }
      if (t === 'gift') { if (me.role === 'guest' && open(r.host) && r.toggles.gifts && !(me.bans && me.bans.gifts)) send(r.host, { type: 'gift', from: me.name, token: me.token, slotKey: clean(msg.slotKey, 8), gift: clean(msg.gift, 16), muted: !!(me.bans && me.bans.muted) }); return; }

      /* ---- host-only ---- */
      if (!isHost()) return;
      if (t === 'lobby') {
        const p = msg.patch || {};
        if (p.settings && typeof p.settings === 'object') r.settings = p.settings;
        if (typeof p.locked === 'boolean') r.locked = p.locked;
        if (typeof p.allowSolo === 'boolean') r.allowSolo = p.allowSolo;
        if (p.toggles && typeof p.toggles === 'object') r.toggles = { betting: p.toggles.betting !== false, gifts: p.toggles.gifts !== false };
        pushLobby(r);
        return;
      }
      if (t === 'kick') { const p = r.players.get(msg.token); if (!p || p.role === 'host') return; r.players.delete(p.token); send(p.ws, { type: 'kicked', reason: 'The host removed you from the room' }); try { if (p.ws) p.ws.close(); } catch (e) { /* ignore */ } pushLobby(r); broadcast(r, boardMsg(r)); return; }
      if (t === 'ban') { const p = r.players.get(msg.token); if (!p || p.role === 'host') return; p.bans = {}; for (const k of BAN_KEYS) if (msg.bans && msg.bans[k]) p.bans[k] = true; send(p.ws, { type: 'bans', bans: p.bans }); pushLobby(r); return; }
      if (t === 'assign') {
        const p = r.players.get(msg.token); if (!p) return;
        const key = clean(msg.slotKey, 8) || null;
        const taken = key ? favouriteTakenBy(r, key) : null;
        if (taken && taken !== p) { taken.favourite = null; taken.custom = null; }
        p.favourite = key; if (!key) p.custom = null;
        pushLobby(r);
        return;
      }
      if (t === 'start') {
        if (!r.allowSolo && hostCount(r) < 1 && !msg.force) { send(ws, { type: 'denied', reason: 'Wait for at least one other player, or allow solo play' }); return; }
        r.state = 'running'; r.locked = true; r.cast = msg.cast || null; r.settings = msg.settings || r.settings;
        broadcast(r, { type: 'start', cast: r.cast, settings: r.settings }, ws);
        pushLobby(r);
        return;
      }
      if (t === 'end') { r.state = 'ended'; pushLobby(r); return; }
      if (t === 'reopen') { r.state = 'lobby'; r.locked = false; r.cast = null; for (const p of r.players.values()) { p.favAlive = true; } broadcast(r, { type: 'reopen' }, ws); pushLobby(r); return; }
      if (t === 'snapshot' || t === 'event') { const s = raw.toString(); for (const g of guests(r)) if (open(g.ws)) g.ws.send(s); return; }
    });

    ws.on('close', () => {
      if (!r || !me) return;
      if (me.ws === ws) { me.ws = null; me.lastSeen = Date.now(); }
      if (me.role === 'host' && r.host === ws) { r.host = null; broadcast(r, { type: 'hostLeft' }); }
      r.touched = Date.now();
      pushLobby(r); broadcast(r, boardMsg(r));
    });
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Capitol Viewer Console: http://localhost:${PORT}  ·  LAN: http://${lanIp()}:${PORT}  ${WebSocketServer ? '(relay on)' : '(static only)'}`);
});
