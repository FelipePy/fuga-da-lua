// Ponto de entrada: servidor web + tempo real + rede (local e Cloudflare).
//   npm start            -> rede local + link público da Cloudflare
//   npm run local        -> só rede local (sem túnel)
//   PORT=4000 npm start  -> outra porta

const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const qrTerminal = require('qrcode-terminal');

const game = require('./game');
const { Room, AVATARS } = require('./room');
const { lanAddresses, startTunnel, isWSL } = require('./network');

const PORT = Number(process.env.PORT) || 3000;
const USE_TUNNEL = !process.argv.includes('--no-tunnel') && process.env.TUNNEL !== '0';
const HOST_KEY = process.env.HOST_KEY || crypto.randomBytes(3).toString('hex');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 20000 });
const room = new Room(io, game);

const network = { lan: [], tunnel: null };

// Pedido vindo desta própria máquina (e não pelo túnel, que também chega como localhost)
function isLocalRequest(req) {
  const ip = req.socket.remoteAddress || '';
  const local = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  return local && !req.headers['cf-connecting-ip'];
}

const pub = path.join(__dirname, '..', 'public');

app.get('/host', (req, res) => {
  if (req.query.key === HOST_KEY) return res.sendFile(path.join(pub, 'host.html'));
  if (isLocalRequest(req)) return res.redirect(`/host?key=${HOST_KEY}`);
  res.status(403).send('<meta name="viewport" content="width=device-width"><h2 style="font-family:sans-serif">🔒 Só o host pode abrir esta página.</h2>');
});
app.get('/tela', (req, res) => res.sendFile(path.join(pub, 'screen.html')));
app.get('/', (req, res) => res.sendFile(path.join(pub, 'player.html')));

// Endereços + QR codes (SVG) para o host e o telão mostrarem
app.get('/api/network', async (req, res) => {
  const urls = [network.tunnel, ...network.lan].filter(Boolean);
  const qr = {};
  for (const u of urls) qr[u] = await QRCode.toString(u, { type: 'svg', margin: 1 });
  res.json({ ...network, best: urls[0] || null, qr, wsl: isWSL(), port: PORT });
});
app.get('/api/ping', (req, res) => res.send('ok'));
app.get('/api/avatars', (req, res) => res.json(AVATARS));
app.get('/api/skins', (req, res) => res.json(game.SKINS || null));
app.get('/api/level', (req, res) => {
  const lv = game.LEVELS[Number(req.query.i) || 0] || game.LEVELS[0];
  res.json({ rows: lv.rows, title: lv.title, type: lv.type || 'platform', length: lv.length, speed: lv.speed, view: lv.view });
});
app.use('/shared', express.static(path.join(__dirname, '..', 'shared')));

app.use(express.static(pub, { extensions: ['html'] }));

// ---------- tempo real ----------

io.on('connection', (socket) => {
  const { role, key, token } = socket.handshake.auth || {};

  if (role === 'host') {
    if (key !== HOST_KEY) { socket.emit('denied'); return socket.disconnect(true); }
    socket.join('hosts');
    socket.emit('state', room.publicState());

    const cmd = (name, fn) => socket.on(name, (arg, ack) => {
      const r = fn(arg) || {};
      if (typeof ack === 'function') ack(r);
    });
    cmd('host:start', () => room.start());
    cmd('host:pause', () => room.pause());
    cmd('host:resume', () => room.resume());
    cmd('host:end', () => room.end('host'));
    cmd('host:lobby', () => room.backToLobby());
    cmd('host:rules', (patch) => room.setRules(patch || {}));
    cmd('host:kick', (id) => room.kick(id));
    cmd('host:lock', (locked) => room.setLocked(locked));
    return;
  }

  if (role === 'screen') {
    socket.join('screens');
    socket.emit('state', room.publicState());
    return;
  }

  // Jogador
  socket.join('players');
  socket.emit('state', room.publicState());
  let myToken = null;

  const attach = (player) => {
    myToken = player.token;
    socket.join(`player:${player.token}`);
    socket.emit('joined', { token: player.token, id: player.id, name: player.name, avatar: player.avatar, color: player.color, extra: player.extra });
    room.markDirty();
  };

  // Voltando com token salvo? Entra direto.
  if (token && room.playerByToken(token)) {
    const p = room.playerByToken(token);
    attach(room.join(token, p.name, p.avatar).player);
  }

  socket.on('join', ({ name, avatar, extra } = {}, ack) => {
    const r = room.join(myToken || token, name, avatar, extra);
    if (r.player) attach(r.player);
    if (typeof ack === 'function') ack(r.error ? { error: r.error } : { ok: true });
  });

  socket.on('input', (data) => myToken && room.input(myToken, data));

  socket.on('leave', () => {
    if (!myToken) return;
    room.kick(room.playerByToken(myToken)?.id);
    myToken = null;
  });

  socket.on('disconnect', async () => {
    if (!myToken) return;
    // Só marca como desconectado se não houver outra aba/conexão do mesmo jogador
    const others = await io.in(`player:${myToken}`).fetchSockets();
    if (others.length === 0) room.disconnect(myToken);
  });
});

// ---------- inicialização ----------

server.listen(PORT, '0.0.0.0', () => {
  network.lan = lanAddresses().map((ip) => `http://${ip}:${PORT}`);
  const line = '─'.repeat(60);
  console.log(`\n${line}\n🎮  ${game.name}\n${line}`);
  console.log(`👑 Painel do host:  http://localhost:${PORT}/host?key=${HOST_KEY}`);
  console.log(`📺 Telão:           http://localhost:${PORT}/tela`);
  console.log(`📱 Jogadores (rede local):`);
  for (const u of network.lan) console.log(`     ${u}`);
  if (isWSL()) {
    console.log('\n⚠️  Rodando no WSL: o IP acima pode não ser acessível pelos celulares.');
    console.log('    Use o link da Cloudflare, ou ative networkingMode=mirrored no .wslconfig (veja o README).');
  }

  if (!USE_TUNNEL) {
    if (network.lan[0]) qrTerminal.generate(network.lan[0], { small: true });
    console.log(line);
    return;
  }

  console.log('\n🌐 Abrindo link público da Cloudflare...');
  startTunnel(PORT, (url) => {
    network.tunnel = url;
    console.log(`\n${line}\n🌍 Link público (qualquer rede): ${url}`);
    console.log(`👑 Host pelo link público:       ${url}/host?key=${HOST_KEY}\n`);
    qrTerminal.generate(url, { small: true });
    console.log(line);
    io.to('hosts').to('screens').emit('network-changed');
  });
});
