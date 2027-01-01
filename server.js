// Bulwark Road: serves the game and relays live player state. No packages needed: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { randomBytes } = require('crypto');
const PORT = +process.env.PORT || 8347, GAME = path.join(__dirname, 'game', 'index.html'), NET = path.join(__dirname, 'net.js');
const MAX_PLAYERS = 12, MAX_BODY = 8192, IDLE = 90000;
const players = new Map(); // id -> {key, res, name, presence, seen}

const event = (type, data) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
const publicOf = (id, p) => ({ id, name: p.name, presence: p.presence });
const tellOthers = (id, msg) => { for (const [k, p] of players) if (k !== id) p.res.write(msg); };
function leave(id) {
  const p = players.get(id);
  if (!p) return;
  players.delete(id);
  p.res.end();
  tellOthers(id, event('left', { id }));
}

function join(req, res) {
  if (players.size >= MAX_PLAYERS) { res.writeHead(503); return res.end(); }
  const id = randomBytes(8).toString('hex'), key = randomBytes(16).toString('hex');
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  req.socket.setNoDelay(true);
  res.write('retry: 1500\n\n' + event('hello', { id, key, players: [...players].map(([k, p]) => publicOf(k, p)) }));
  const p = { key, res, name: '', presence: {}, seen: Date.now() };
  players.set(id, p);
  tellOthers(id, event('player', publicOf(id, p)));
  req.on('close', () => leave(id));
}

function state(req, res) {
  let body = '', big = false;
  req.setEncoding('utf8');
  req.on('data', d => { if (big) return; body += d; if (body.length > MAX_BODY) { big = true; res.writeHead(413); res.end(); } });
  req.on('end', () => {
    if (big) return;
    let m; try { m = JSON.parse(body); } catch { m = null; }
    const p = m && players.get(m.id);
    if (!p || p.key !== m.key) { res.writeHead(410); return res.end(); }
    p.seen = Date.now();
    if (m.presence && typeof m.presence === 'object' && !Array.isArray(m.presence)) {
      p.presence = m.presence;
      p.name = String(m.name || '').slice(0, 24);
      tellOthers(m.id, event('player', publicOf(m.id, p)));
    }
    res.writeHead(204); res.end();
  });
}

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (req.method === 'POST' && url === '/live/state') return state(req, res);
  if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
  if (url === '/live') return join(req, res);
  const send = (file, type, change = s => s) => fs.readFile(file, 'utf8', (e, s) => {
    res.writeHead(e ? 500 : 200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(e ? 'Could not read the game file' : change(s));
  });
  if (url === '/' || url === '/index.html') return send(GAME, 'text/html', s => s.replace('<head>', '<head><script src="/net.js"></script>'));
  if (url === '/net.js') return send(NET, 'text/javascript');
  res.writeHead(404); res.end('Not found');
});
setInterval(() => { for (const [id, p] of players) if (Date.now() - p.seen > IDLE) leave(id); else p.res.write(': hi\n\n'); }, 15000);
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Is the game already running?` : e.message); process.exit(1); });
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Bulwark Road is running.\n  On this computer: http://localhost:${PORT}`);
  for (const l of Object.values(os.networkInterfaces())) for (const a of l) if (a.family === 'IPv4' && !a.internal) console.log(`  On the same network: http://${a.address}:${PORT}`);
});
