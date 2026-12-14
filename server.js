/* ============================================================
   server.js — static file server + WebSocket relay for the
   Capitol Viewer Console. `npm start` → http://<LAN-ip>:8000
   The HOST browser runs the simulation; GUESTS join a room via
   the QR link and receive the host's snapshots and events.
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT) || 8000;
const ROOT = __dirname;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };

function lanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) for (const n of nets[name]) if (n.family === 'IPv4' && !n.internal && !/^169\.254\./.test(n.address)) return n.address;
  return '127.0.0.1';
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/config.json') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ lanIp: lanIp(), port: PORT, relay: true }));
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
const rooms = new Map();   // code → { host, guests:Set, board:Map(name→entry) }
function room(code) { if (!rooms.has(code)) rooms.set(code, { host: null, guests: new Set(), board: new Map() }); return rooms.get(code); }
function send(ws, msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(r, msg, except) { const s = JSON.stringify(msg); if (r.host && r.host !== except && r.host.readyState === 1) r.host.send(s); for (const g of r.guests) if (g !== except && g.readyState === 1) g.send(s); }
function boardMsg(r) { return { type: 'board', board: [...r.board.values()].sort((a, b) => b.net - a.net).slice(0, 20), guests: r.guests.size }; }
/* the board is keyed by connection, so a renamed player replaces their own entry */

if (WebSocketServer) {
  const wss = new WebSocketServer({ server });
  wss.on('connection', ws => {
    let r = null, role = null, name = null;
    ws.on('message', raw => {
      let msg; try { msg = JSON.parse(raw); } catch (e) { return; }
      if (msg.type === 'host') { r = room(String(msg.room || '').toUpperCase()); r.host = ws; role = 'host'; name = msg.name || 'Host'; send(ws, boardMsg(r)); return; }
      if (msg.type === 'join') { r = room(String(msg.room || '').toUpperCase()); r.guests.add(ws); role = 'guest'; name = msg.name || 'Guest'; send(ws, { type: 'joined', room: msg.room, hostOnline: !!(r.host && r.host.readyState === 1) }); broadcast(r, boardMsg(r)); if (r.host) send(r.host, { type: 'hello', name }); return; }
      if (!r) return;
      if (msg.type === 'snapshot' || msg.type === 'event') { if (role === 'host') for (const g of r.guests) if (g.readyState === 1) g.send(raw.toString()); return; }
      if (msg.type === 'score') { name = msg.name || name; r.board.set(ws, { name, net: Number(msg.net) || 0, balance: Number(msg.balance) || 0, role }); broadcast(r, boardMsg(r)); return; }
    });
    ws.on('close', () => { if (!r) return; if (role === 'host' && r.host === ws) { r.host = null; broadcast(r, { type: 'hostLeft' }); } r.guests.delete(ws); r.board.delete(ws); broadcast(r, boardMsg(r)); });
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Capitol Viewer Console: http://localhost:${PORT}  ·  LAN: http://${lanIp()}:${PORT}  ${WebSocketServer ? '(relay on)' : '(static only)'}`);
});
