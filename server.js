// New World game server: serves the game page and relays multiplayer rooms over WebSocket.
// The host's browser runs the game; this server only passes messages between players.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const PAGE = path.join(__dirname, 'index.html');
const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;
const MAX_ROOMS_PER_CLIENT = 4;
const MAX_PRESENCE = 8 * 1024;
const MAX_MSG = 64 * 1024;
const RATE = 80; // messages per second per client, bursts allowed up to this

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/' || url === '/index.html') {
    fs.readFile(PAGE, (err, buf) => {
      if (err) { res.writeHead(500); return res.end('Server error'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(buf);
    });
  } else if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MSG });
const rooms = new Map(); // name -> Map(id -> client)
const newId = () => Math.random().toString(36).slice(2, 10);

function send(c, msg) {
  if (c.ws.readyState === 1) c.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
}
function broadcast(room, msg, except) {
  const members = rooms.get(room);
  if (!members) return;
  const s = JSON.stringify(msg);
  for (const c of members.values()) if (c !== except) send(c, s);
}
function leaveRoom(c, room) {
  const members = rooms.get(room);
  if (!members || !members.has(c.id)) return;
  members.delete(c.id);
  c.rooms.delete(room);
  if (!members.size) rooms.delete(room);
  else broadcast(room, { t: 'pl', room, peer: c.id });
}

wss.on('connection', ws => {
  const c = { id: newId(), ws, rooms: new Map(), tokens: RATE, last: Date.now(), alive: true };
  ws.on('pong', () => { c.alive = true; });
  send(c, { t: 'hello', id: c.id });

  ws.on('message', raw => {
    const now = Date.now();
    c.tokens = Math.min(RATE, c.tokens + (now - c.last) / 1000 * RATE);
    c.last = now;
    if (c.tokens < 1) return; // over the rate limit: drop
    c.tokens--;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object' || typeof m.room !== 'string' || !ROOM_RE.test(m.room)) return;
    const room = m.room;

    if (m.t === 'join') {
      if (c.rooms.has(room) || c.rooms.size >= MAX_ROOMS_PER_CLIENT) return;
      if (!rooms.has(room)) rooms.set(room, new Map());
      const members = rooms.get(room);
      c.rooms.set(room, {});
      members.set(c.id, c);
      send(c, { t: 'peers', room, peers: [...members.values()].map(x => [x.id, x.rooms.get(room) || {}]) });
      broadcast(room, { t: 'pj', room, peer: c.id, p: {} }, c);
    } else if (m.t === 'leave') {
      leaveRoom(c, room);
    } else if (m.t === 'pres') {
      if (!c.rooms.has(room) || !m.p || typeof m.p !== 'object') return;
      if (JSON.stringify(m.p).length > MAX_PRESENCE) return;
      c.rooms.set(room, m.p);
      broadcast(room, { t: 'pp', room, peer: c.id, p: m.p });
    } else if (m.t === 'emit') {
      if (!c.rooms.has(room) || typeof m.topic !== 'string' || m.topic.length > 32) return;
      broadcast(room, { t: 'ev', room, topic: m.topic, peer: c.id, data: m.data }, c);
    }
  });

  ws.on('close', () => { for (const room of [...c.rooms.keys()]) leaveRoom(c, room); });
  ws.on('error', () => {});
  c.ws._client = c;
});

// Drop dead connections and keep proxies from closing idle sockets.
setInterval(() => {
  for (const ws of wss.clients) {
    const c = ws._client;
    if (c && !c.alive) { ws.terminate(); continue; }
    if (c) c.alive = false;
    try { ws.ping(); } catch (e) {}
  }
}, 25000);

server.listen(PORT, () => console.log(`New World server on port ${PORT}`));
