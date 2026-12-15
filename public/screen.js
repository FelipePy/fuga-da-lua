// Telão (TV / projetor): QR code para entrar, a fase com o time todo e o pódio. Sem controles.

const socket = io({ auth: { role: 'screen' } });
watchConnection(socket);

const views = ['vLobby', 'vCountdown', 'vPlaying', 'vEnded'];
function show(id) { for (const v of views) $('#' + v).hidden = v !== id; }

$('#fs').onclick = () => document.documentElement.requestFullscreen?.();

async function loadNetwork() {
  const n = await fetch('/api/network').then((r) => r.json());
  if (!n.best) return;
  $('#qr').innerHTML = n.qr[n.best];
  $('#url').textContent = n.best.replace(/^https?:\/\//, '');
}
loadNetwork();
socket.on('network-changed', loadNetwork);

// ---------- fase ----------
let level = null;
let snap = null;
const cam = { x: 0, y: 0, scale: 1, w: 0, h: 0, dpr: 1 };
const cv = $('#cv'), ctx = cv.getContext('2d');

fetch('/api/level').then((r) => r.json()).then(({ rows }) => {
  level = Physics.parseLevel(rows);
  const start = level.marks.P[0];
  level.checkpointsList = [{ x: start.x, ty: start.ty }, ...[...level.marks.F].sort((a, b) => a.x - b.x).map((f) => ({ x: f.x, ty: f.ty }))];
  const E = level.marks.E[0];
  level.exit = { x: E.x - 16, y: E.y - 64, w: 64, h: 96 };
  Render.init(level);
  requestAnimationFrame(loop);
});

socket.on('world', (s) => {
  snap = s;
  const now = performance.now() / 1000;
  for (const e of s.fx || []) {
    Render.addFx(e, now);
    if (e.text) {
      const el = document.createElement('div');
      el.textContent = e.text;
      $('#feed').append(el);
      setTimeout(() => el.remove(), 4000);
    }
  }
  const g = s.g;
  if (g) {
    $('#hGroup').textContent = `👥 Vida do grupo ${g.hp}/${g.max}`;
    $('#hTrash').textContent = `♻️ Lixo ${g.trash}/${g.total}`;
    $('#hFlag').textContent = `🚩 ${g.cp}/${g.cps}`;
    $('#hExit').hidden = g.exitLeft == null;
    $('#hExit').textContent = `🚀 Cápsula decola em ${g.exitLeft}s`;
  }
});

// Câmera que enquadra o time todo
let last = performance.now() / 1000;
function loop() {
  requestAnimationFrame(loop);
  if ($('#vPlaying').hidden || !snap) return;
  const now = performance.now() / 1000, dt = Math.min(0.05, now - last);
  last = now;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }

  const alive = snap.pl.filter((p) => !p.off && !p.dd && !p.pod);
  const list = alive.length ? alive : snap.pl;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of list) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x + 22); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y + 30); }
  if (!list.length) { x0 = 0; x1 = 600; y0 = 300; y1 = 600; }
  const pad = 220;
  const needW = x1 - x0 + pad * 2, needH = y1 - y0 + pad * 2;
  let scale = Math.min(w / needW, h / needH, h / 420);
  scale = Math.max(scale, h / level.pxH, w / level.pxW);
  const viewW = w / scale, viewH = h / scale;
  const tx = Math.max(0, Math.min(level.pxW - viewW, (x0 + x1) / 2 - viewW / 2));
  const ty = Math.max(0, Math.min(level.pxH - viewH, (y0 + y1) / 2 - viewH / 2));
  const k = Math.min(1, dt * 3);
  cam.scale += (scale - cam.scale) * k;
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  Object.assign(cam, { w, h, dpr });

  Render.draw(ctx, cam, {
    players: snap.pl, monsters: snap.m, bolts: snap.b, rocks: snap.r, trash: snap.tr,
    checkpoint: snap.g?.cp || 0, exitOpen: snap.g?.exitLeft != null, meId: null,
  }, now);
}

socket.on('state', (s) => {
  $('#vPaused').hidden = s.status !== 'paused';
  keepAwake(true);

  switch (s.status) {
    case 'lobby':
      snap = null;
      $('#players').innerHTML = chipsHTML(s.players.filter((p) => p.connected));
      return show('vLobby');
    case 'countdown':
      $('#countNum').textContent = s.countdown;
      return show('vCountdown');
    case 'playing':
    case 'paused':
      return show('vPlaying');
    case 'ended':
      $('#endTitle').textContent = s.result?.title || '🏆 Fim de jogo!';
      $('#endTrash').textContent = s.result?.trashTotal ? `♻️ Lixo coletado para o foguete: ${s.result.trash} de ${s.result.trashTotal}` : '';
      $('#final').innerHTML = rankingHTML(s.result?.ranking || []);
      return show('vEnded');
  }
});
