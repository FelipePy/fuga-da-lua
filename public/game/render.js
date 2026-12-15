// Desenho do jogo no <canvas>. Usado pela tela do jogador e pelo telão.
// Tudo é desenhado com formas (sem imagens), então dá para mudar cores e
// formatos aqui mesmo.

const Render = (() => {
  const { TILE } = Physics;
  const TRASH_EMOJI = { lata: '🥫', garrafa: '🧴', satelite: '🛰️', parafuso: '🔩', caixa: '📦', saco: '🛍️' };
  const CHUNK = 20 * TILE;

  let level = null;
  let chunks = [];
  let stars = [];
  let particles = [];

  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  // ---------- preparação ----------

  function init(lv) {
    level = lv;
    chunks = [];
    if (lv.type !== 'space') for (let cx = 0; cx < lv.pxW; cx += CHUNK) chunks.push(prerenderChunk(cx));
    stars = [];
    for (let i = 0; i < 260; i++) {
      stars.push({ x: hash(i, 1) * 2000, y: hash(i, 2) * 900, r: hash(i, 3) * 1.6 + 0.3, layer: i % 3, tw: hash(i, 4) * 6 });
    }
  }

  function prerenderChunk(cx) {
    const c = document.createElement('canvas');
    c.width = CHUNK; c.height = level.pxH;
    const g = c.getContext('2d');
    const tx0 = cx / TILE;
    for (let ty = 0; ty < level.h; ty++) {
      for (let tx = tx0; tx < tx0 + 20 && tx < level.w; tx++) {
        const t = level.grid[ty][tx];
        if (t !== ' ') drawTile(g, t, tx, ty, (tx - tx0) * TILE, ty * TILE);
      }
    }
    return { x: cx, canvas: c };
  }

  function drawTile(g, t, tx, ty, x, y) {
    const above = Physics.tileAt(level, tx, ty - 1);
    const r = hash(tx, ty);
    if (t === '#') {
      // Rocha lunar
      g.fillStyle = ty % 2 ? '#8b93a7' : '#878fa3';
      g.fillRect(x, y, TILE, TILE);
      g.fillStyle = 'rgba(0,0,0,.12)';
      if (r < 0.55) { g.beginPath(); g.arc(x + 6 + r * 20, y + 8 + hash(ty, tx) * 16, 2 + r * 5, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.08)';
      if (r > 0.6) { g.beginPath(); g.arc(x + 20 - r * 10, y + 22, 3, 0, 7); g.fill(); }
      if (!Physics.isSolid(level, tx, ty - 1)) {
        g.fillStyle = '#d4d9e4';
        g.fillRect(x, y, TILE, 5);
        g.fillStyle = '#b7bdcc';
        g.fillRect(x, y + 5, TILE, 3);
        if (r < 0.25) { g.fillStyle = '#9aa1b3'; g.beginPath(); g.ellipse(x + 16, y + 2, 7, 2, 0, 0, 7); g.fill(); }
      }
    } else if (t === '=') {
      // Casco do navio pirata (madeira roxa com rebites)
      g.fillStyle = ty % 2 ? '#4a2c54' : '#53315e';
      g.fillRect(x, y, TILE, TILE);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(x, y + 15, TILE, 2);
      g.fillRect(x + ((tx % 2) ? 10 : 24), y, 2, TILE);
      g.fillStyle = '#c4a3d6';
      g.fillRect(x + 4, y + 4, 3, 3);
      g.fillRect(x + 25, y + 21, 3, 3);
      if (above !== '=') { g.fillStyle = '#8b5e3c'; g.fillRect(x, y, TILE, 6); g.fillStyle = '#a8754d'; g.fillRect(x, y, TILE, 2); }
    } else if (t === '-') {
      // Plataforma flutuante: pedra com brilho antigravidade
      g.fillStyle = 'rgba(56,189,248,.25)';
      g.fillRect(x + 2, y + 12, TILE - 4, 6);
      g.fillStyle = '#a3abbe';
      g.beginPath();
      g.moveTo(x, y); g.lineTo(x + TILE, y); g.lineTo(x + TILE - 2, y + 8);
      g.lineTo(x + 20, y + 12 + r * 4); g.lineTo(x + 8, y + 11); g.lineTo(x + 1, y + 8); g.closePath();
      g.fill();
      g.fillStyle = '#dde2ec';
      g.fillRect(x, y, TILE, 3);
    }
  }

  // ---------- personagens ----------

  function astronaut(g, x, y, color, acc, facing, moving, t, o = {}) {
    const cx = x + 11;
    g.save();
    if (o.alpha != null) g.globalAlpha = o.alpha;
    const step = moving ? Math.sin(t * 14) * 3 : 0;
    // mochila
    g.fillStyle = '#cbd5e1';
    g.fillRect(cx - facing * 10 - 4, y + 13, 8, 12);
    // pernas
    g.fillStyle = shade(color, -0.25);
    g.fillRect(cx - 7, y + 24, 6, 6 + step * 0.3);
    g.fillRect(cx + 1, y + 24, 6, 6 - step * 0.3);
    // corpo
    g.fillStyle = color;
    roundRect(g, cx - 9, y + 12, 18, 14, 5); g.fill();
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.fillRect(cx - 3, y + 16, 6, 3);
    // braço
    g.fillStyle = shade(color, -0.12);
    g.fillRect(cx + facing * 6 - 2, y + 14 + step * 0.4, 5, 8);
    // capacete
    g.fillStyle = '#f8fafc';
    g.beginPath(); g.arc(cx, y + 8, 10, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 1.5; g.stroke();
    // visor
    g.fillStyle = '#1e3a8a';
    g.beginPath(); g.ellipse(cx + facing * 3, y + 8, 6.5, 5, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(147,197,253,.8)';
    g.beginPath(); g.ellipse(cx + facing * 5, y + 6, 2, 1.4, -0.5, 0, 7); g.fill();
    accessory(g, acc, cx, y - 2, color, t);
    g.restore();
  }

  function accessory(g, acc, cx, top, color, t) {
    g.fillStyle = color;
    g.strokeStyle = color;
    if (acc === 'antena') {
      g.lineWidth = 2; g.beginPath(); g.moveTo(cx, top + 2); g.lineTo(cx + 2, top - 7); g.stroke();
      g.fillStyle = '#facc15'; g.beginPath(); g.arc(cx + 2, top - 8, 3 + Math.sin(t * 6) * 0.6, 0, 7); g.fill();
    } else if (acc === 'orelhas') {
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 3, top + 3); g.lineTo(cx + s * 9, top - 5); g.lineTo(cx + s * 10, top + 5); g.fill(); }
    } else if (acc === 'coroa') {
      g.fillStyle = '#facc15';
      g.beginPath(); g.moveTo(cx - 7, top + 3); g.lineTo(cx - 7, top - 4); g.lineTo(cx - 3, top); g.lineTo(cx, top - 6);
      g.lineTo(cx + 3, top); g.lineTo(cx + 7, top - 4); g.lineTo(cx + 7, top + 3); g.fill();
    } else if (acc === 'estrela') {
      g.fillStyle = '#facc15'; star(g, cx, top - 3, 6, 2.6);
    } else if (acc === 'chifres') {
      g.fillStyle = '#f1f5f9';
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 4, top + 4); g.quadraticCurveTo(cx + s * 12, top - 2, cx + s * 9, top - 8); g.lineTo(cx + s * 7, top + 3); g.fill(); }
    } else if (acc === 'flor') {
      for (let i = 0; i < 5; i++) { const a = i * 1.256; g.beginPath(); g.arc(cx + 6 + Math.cos(a) * 3.5, top + 1 + Math.sin(a) * 3.5, 2.6, 0, 7); g.fill(); }
      g.fillStyle = '#facc15'; g.beginPath(); g.arc(cx + 6, top + 1, 2, 0, 7); g.fill();
    }
  }

  function monster(g, m, t) {
    g.save();
    const f = m.f || 1;
    if (m.k === 'c') {
      // Rastejante lunar: bolha roxa de três olhos
      const x = m.x, y = m.y, wob = Math.sin(t * 10 + m.id) * 1.5;
      g.fillStyle = '#7c3aed';
      for (let i = 0; i < 3; i++) g.fillRect(x + 4 + i * 8, y + 16 + (i % 2 ? wob : -wob) * 0.5, 4, 5);
      g.fillStyle = '#a855f7';
      g.beginPath(); g.ellipse(x + 14, y + 12, 14, 10 + wob * 0.3, 0, Math.PI, 0); g.lineTo(x + 28, y + 17); g.lineTo(x, y + 17); g.fill();
      g.fillStyle = '#fff';
      for (const ex of [-6, 0, 6]) { g.beginPath(); g.arc(x + 14 + ex + f * 2, y + 7, 3, 0, 7); g.fill(); }
      g.fillStyle = '#111';
      for (const ex of [-6, 0, 6]) { g.beginPath(); g.arc(x + 14 + ex + f * 3, y + 7, 1.4, 0, 7); g.fill(); }
    } else if (m.k === 'd') {
      // Drone pirata: disco com olho vermelho e caveirinha
      const x = m.x, y = m.y;
      g.fillStyle = 'rgba(248,113,113,.25)';
      g.beginPath(); g.ellipse(x + 15, y + 22, 8, 3, 0, 0, 7); g.fill();
      g.fillStyle = '#64748b';
      g.beginPath(); g.ellipse(x + 15, y + 13, 15, 6, 0, 0, 7); g.fill();
      g.fillStyle = '#94a3b8';
      g.beginPath(); g.arc(x + 15, y + 10, 8, Math.PI, 0); g.fill();
      g.fillStyle = '#ef4444';
      g.beginPath(); g.arc(x + 15 + f * 3, y + 8, 3 + Math.sin(t * 8) * 0.7, 0, 7); g.fill();
      g.fillStyle = '#f1f5f9';
      g.font = '8px sans-serif'; g.textAlign = 'center'; g.fillText('☠', x + 15, y + 17);
      for (const s of [-1, 1]) { g.fillStyle = Math.sin(t * 30) > 0 ? '#cbd5e1' : '#475569'; g.fillRect(x + 15 + s * 12 - 4, y + 4, 8, 2); }
    } else if (m.k === 'p') {
      // Pirata lunar: alien cinza-azulado com tapa-olho e chapéu
      const x = m.x, y = m.y, step = Math.sin(t * 8 + m.id) * 2;
      g.fillStyle = '#1f2937';
      g.fillRect(x + 6, y + 27, 6, 7 + step * 0.4); g.fillRect(x + 14, y + 27, 6, 7 - step * 0.4);
      g.fillStyle = '#991b1b';
      roundRect(g, x + 3, y + 14, 20, 15, 4); g.fill();
      g.fillStyle = '#facc15'; g.fillRect(x + 3, y + 22, 20, 2);
      g.fillStyle = '#a5b4c8';
      g.beginPath(); g.arc(x + 13, y + 10, 8, 0, 7); g.fill();
      g.fillStyle = '#111';
      g.fillRect(x + 6, y + 7, 14, 1.5);
      g.beginPath(); g.arc(x + 13 + f * 3.5, y + 9, 2.8, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 13 - f * 2.5, y + 9, 2, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(x + 13 - f * 2, y + 9, 1, 0, 7); g.fill();
      g.fillStyle = '#18181b';
      g.beginPath(); g.moveTo(x + 1, y + 4); g.quadraticCurveTo(x + 13, y - 8, x + 25, y + 4); g.quadraticCurveTo(x + 13, y, x + 1, y + 4); g.fill();
      g.fillStyle = '#f8fafc'; g.font = '7px sans-serif'; g.textAlign = 'center'; g.fillText('☠', x + 13, y + 1);
    }
    if (m.fz) {
      g.fillStyle = 'rgba(186,230,253,.55)';
      roundRect(g, m.x - 3, m.y - 3, (m.k === 'p' ? 26 : 30) + 6, (m.k === 'p' ? 34 : 20) + 6, 6); g.fill();
      g.strokeStyle = '#e0f2fe'; g.lineWidth = 1.5; g.stroke();
    }
    g.restore();
  }

  // Capitão Crateron: pirata lunar pilotando um robô-caranguejo gigante
  function boss(g, b, t, hitFlash) {
    const x = b.x, y = b.y, f = b.f || -1;
    const angry = b.en, st = b.st;
    const bob = st === 'sleep' ? Math.sin(t * 1.5) * 1.5 : Math.sin(t * 6) * 2;
    const crouch = st === 'crouch' ? 8 : 0;
    g.save();
    // pernas
    g.strokeStyle = '#475569'; g.lineWidth = 6; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      for (const s of [-1, 1]) {
        const lx = x + 48 + s * (18 + i * 10);
        const kneeY = y + 50 + crouch + Math.sin(t * 8 + i + (s > 0 ? 1 : 0)) * (st === 'walk' ? 4 : 0);
        g.beginPath(); g.moveTo(lx, y + 44 + crouch); g.lineTo(lx + s * 14, kneeY); g.lineTo(lx + s * 18, y + 72); g.stroke();
      }
    }
    // casco
    const shell = g.createLinearGradient(0, y + 20, 0, y + 60);
    shell.addColorStop(0, angry ? '#b91c1c' : '#6d28d9'); shell.addColorStop(1, angry ? '#7f1d1d' : '#3b0764');
    g.fillStyle = shell;
    g.beginPath(); g.ellipse(x + 48, y + 44 + crouch + bob, 46, 20, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)';
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + 22 + i * 17, y + 40 + crouch + bob, 3, 0, 7); g.fill(); }
    // garras (sobem quando vai jogar pedras)
    const up = st === 'windup' ? -22 : 0;
    for (const s of [-1, 1]) {
      const cx = x + 48 + s * 50, cy = y + 40 + up + crouch + bob;
      g.fillStyle = angry ? '#dc2626' : '#7c3aed';
      g.beginPath(); g.ellipse(cx, cy, 13, 9, s * 0.4, 0, 7); g.fill();
      g.fillStyle = '#fbbf24';
      g.beginPath(); g.moveTo(cx + s * 8, cy - 4); g.lineTo(cx + s * 22, cy - 10); g.lineTo(cx + s * 12, cy + 2); g.fill();
      g.beginPath(); g.moveTo(cx + s * 8, cy + 4); g.lineTo(cx + s * 22, cy + 10); g.lineTo(cx + s * 12, cy - 1); g.fill();
    }
    // cabine de vidro com o capitão
    const hx = x + 48, hy = y + 20 + crouch + bob;
    g.fillStyle = 'rgba(186,230,253,.35)';
    g.beginPath(); g.arc(hx, hy + 4, 20, Math.PI, 0); g.fill();
    g.fillStyle = '#a5b4c8';
    g.beginPath(); g.arc(hx, hy + 2, 11, 0, 7); g.fill();
    g.fillStyle = '#111'; g.fillRect(hx - 10, hy - 1, 20, 2);
    g.beginPath(); g.arc(hx + f * 4, hy + 1, 3.5, 0, 7); g.fill();
    g.fillStyle = angry ? '#ef4444' : '#fff';
    g.beginPath(); g.arc(hx - f * 4, hy + 1, 3, 0, 7); g.fill();
    if (st === 'sleep') { g.fillStyle = '#e2e8f0'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText('z z Z', hx + 26, hy - 26 - Math.sin(t * 2) * 4); }
    // chapéu de capitão
    g.fillStyle = '#18181b';
    g.beginPath(); g.moveTo(hx - 18, hy - 6); g.quadraticCurveTo(hx, hy - 30, hx + 18, hy - 6); g.quadraticCurveTo(hx, hy - 12, hx - 18, hy - 6); g.fill();
    g.fillStyle = '#facc15'; g.fillRect(hx - 14, hy - 9, 28, 2);
    g.fillStyle = '#f8fafc'; g.font = '10px sans-serif'; g.textAlign = 'center'; g.fillText('☠', hx, hy - 12);
    if (b.fz) {
      g.fillStyle = 'rgba(186,230,253,.5)'; roundRect(g, x - 6, y - 6, 108, 84, 10); g.fill();
      g.strokeStyle = '#e0f2fe'; g.lineWidth = 2; g.stroke();
    }
    if (hitFlash) { g.globalAlpha = 0.5; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + 48, y + 40, 52, 34, 0, 0, 7); g.fill(); }
    g.restore();
  }

  function tank(g, k, t) {
    const x = k.x - 8, base = (k.ty + 1) * TILE;
    g.fillStyle = '#334155'; g.fillRect(x - 4, base - 8, 56, 8);
    g.fillStyle = '#e2e8f0';
    roundRect(g, x, base - 92, 48, 86, 14); g.fill();
    g.fillStyle = '#f97316'; g.fillRect(x, base - 60, 48, 14);
    g.fillStyle = '#0f172a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText('FUEL', x + 24, base - 49);
    g.fillStyle = '#94a3b8'; g.fillRect(x + 18, base - 100, 12, 10);
    g.fillStyle = 'rgba(250,204,21,.8)'; g.font = '20px sans-serif';
    g.globalAlpha = 0.5 + Math.sin(t * 3) * 0.3; g.fillText('⛽', x + 24, base - 108); g.globalAlpha = 1;
  }

  function fuel(g, f, t) {
    const x = f[0], y = f[1] + Math.sin(t * 4) * 4;
    g.fillStyle = 'rgba(250,204,21,.3)';
    g.beginPath(); g.arc(x + 16, y + 20, 30 + Math.sin(t * 6) * 4, 0, 7); g.fill();
    g.fillStyle = '#ef4444'; roundRect(g, x + 2, y + 6, 28, 34, 5); g.fill();
    g.fillStyle = '#fca5a5'; g.fillRect(x + 6, y + 12, 20, 4);
    g.fillStyle = '#1f2937'; g.fillRect(x + 20, y, 8, 8);
    g.fillStyle = '#fff'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center'; g.fillText('⛽', x + 16, y + 30);
    g.fillStyle = '#fde047'; g.font = 'bold 12px sans-serif'; g.fillText('PEGUE!', x + 16, y - 8);
  }

  // Nave de um jogador: foguete na cor do traje, com o astronauta na cabine
  function ship(g, x, y, color, acc, t, o = {}) {
    g.save();
    if (o.alpha != null) g.globalAlpha = o.alpha;
    const flick = 6 + Math.sin(t * 40 + x) * 3;
    g.fillStyle = '#fb923c';
    g.beginPath(); g.moveTo(x + 2, y + 5); g.lineTo(x - flick - 6, y + 9); g.lineTo(x + 2, y + 13); g.fill();
    g.fillStyle = '#fde047';
    g.beginPath(); g.moveTo(x + 2, y + 7); g.lineTo(x - flick, y + 9); g.lineTo(x + 2, y + 11); g.fill();
    g.fillStyle = color;
    g.beginPath(); g.moveTo(x + 6, y + 2); g.lineTo(x - 2, y - 5); g.lineTo(x + 12, y + 3); g.fill();
    g.beginPath(); g.moveTo(x + 6, y + 16); g.lineTo(x - 2, y + 23); g.lineTo(x + 12, y + 15); g.fill();
    g.fillStyle = '#f1f5f9';
    g.beginPath(); g.moveTo(x + 2, y + 3); g.lineTo(x + 24, y + 2); g.quadraticCurveTo(x + 38, y + 9, x + 24, y + 16); g.lineTo(x + 2, y + 15); g.closePath(); g.fill();
    g.fillStyle = color; g.fillRect(x + 6, y + 7, 14, 4);
    g.fillStyle = 'rgba(56,189,248,.55)';
    g.beginPath(); g.arc(x + 21, y + 5, 7, Math.PI, 0); g.fill();
    g.fillStyle = '#f8fafc'; g.beginPath(); g.arc(x + 21, y + 4, 4.5, 0, 7); g.fill();
    g.fillStyle = '#1e3a8a'; g.beginPath(); g.ellipse(x + 22.5, y + 4, 2.6, 2, 0, 0, 7); g.fill();
    g.save(); g.translate(x + 21, y + 1); g.scale(0.45, 0.45); accessory(g, acc, 0, -2, color, t); g.restore();
    g.restore();
  }

  function obstacle(g, o, t) {
    const [x, y, r, k, rot, id] = o;
    g.save();
    g.translate(x, y);
    if (k === 'meteoro') {
      // meteoro em chamas (o rastro fica para trás, à direita)
      const tail = g.createLinearGradient(0, 0, r * 4, 0);
      tail.addColorStop(0, 'rgba(251,146,60,.85)'); tail.addColorStop(1, 'rgba(251,146,60,0)');
      g.fillStyle = tail;
      g.beginPath(); g.moveTo(0, -r * 0.8); g.lineTo(r * 4, 0); g.lineTo(0, r * 0.8); g.fill();
      g.rotate(rot);
      g.fillStyle = '#9a3412'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.fillStyle = '#ea580c'; g.beginPath(); g.arc(-r * 0.25, -r * 0.25, r * 0.6, 0, 7); g.fill();
      g.fillStyle = '#fde047'; g.beginPath(); g.arc(-r * 0.35, -r * 0.35, r * 0.22, 0, 7); g.fill();
    } else if (k === 'asteroide') {
      g.rotate(rot);
      g.fillStyle = '#6b7280';
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283, rr = r * (0.8 + hash(id, i) * 0.3);
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath(); g.fill();
      g.strokeStyle = '#4b5563'; g.lineWidth = 3; g.stroke();
      g.fillStyle = 'rgba(0,0,0,.2)';
      for (let i = 0; i < 3; i++) { g.beginPath(); g.arc((hash(i, id) - 0.5) * r, (hash(id + 3, i) - 0.5) * r, r * 0.18, 0, 7); g.fill(); }
    } else {
      // lixo espacial perigoso: pedaço de satélite girando, com contorno vermelho
      g.rotate(rot);
      g.fillStyle = '#94a3b8'; g.fillRect(-r * 0.5, -r * 0.4, r, r * 0.8);
      g.fillStyle = '#1d4ed8'; g.fillRect(-r * 1.3, -r * 0.25, r * 0.75, r * 0.5); g.fillRect(r * 0.55, -r * 0.25, r * 0.75, r * 0.5);
      g.strokeStyle = 'rgba(239,68,68,.8)'; g.lineWidth = 2; g.strokeRect(-r * 0.5, -r * 0.4, r, r * 0.8);
      g.fillStyle = Math.sin(t * 8 + id) > 0 ? '#ef4444' : '#7f1d1d'; g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fill();
    }
    g.restore();
  }

  function flag(g, cp, active, t) {
    const x = cp.x + 10, y = (cp.ty + 1) * TILE;
    g.fillStyle = '#e2e8f0';
    g.fillRect(x, y - 52, 3, 52);
    const wave = Math.sin(t * 4) * 2;
    g.fillStyle = active ? '#16a34a' : '#475569';
    g.beginPath(); g.moveTo(x + 3, y - 52); g.lineTo(x + 30, y - 46 + wave); g.lineTo(x + 3, y - 36); g.fill();
    // terrinha no meio da bandeira
    g.fillStyle = active ? '#3b82f6' : '#64748b';
    g.beginPath(); g.arc(x + 12, y - 45, 4, 0, 7); g.fill();
  }

  function pod(g, e, t, open) {
    const x = e.x + 8, y = e.y + 16;
    g.fillStyle = 'rgba(250,204,21,.18)';
    g.beginPath(); g.ellipse(x + 24, y + 86, 40, 8, 0, 0, 7); g.fill();
    g.fillStyle = '#f1f5f9';
    g.beginPath(); g.moveTo(x + 24, y); g.quadraticCurveTo(x + 50, y + 25, x + 46, y + 80); g.lineTo(x + 2, y + 80); g.quadraticCurveTo(x - 2, y + 25, x + 24, y); g.fill();
    g.fillStyle = '#f97316';
    g.fillRect(x + 2, y + 66, 44, 8);
    g.fillStyle = '#0ea5e9';
    g.beginPath(); g.arc(x + 24, y + 36, 9, 0, 7); g.fill();
    g.strokeStyle = '#94a3b8'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#f97316';
    g.beginPath(); g.moveTo(x + 2, y + 80); g.lineTo(x - 8, y + 88); g.lineTo(x + 6, y + 70); g.fill();
    g.beginPath(); g.moveTo(x + 46, y + 80); g.lineTo(x + 56, y + 88); g.lineTo(x + 42, y + 70); g.fill();
    g.fillStyle = '#fef08a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center';
    g.globalAlpha = 0.6 + Math.sin(t * 4) * 0.4;
    g.fillText(open ? 'ENTRE!' : 'FUGA ⬇', x + 24, y - 8);
    g.globalAlpha = 1;
  }

  // ---------- efeitos ----------

  function addFx(e, now) {
    const p = { ...e, t0: now };
    if (['pop', 'collect', 'flag', 'hurt', 'jato', 'boom'].includes(e.type)) {
      const n = e.type === 'hurt' ? 6 : e.type === 'boom' ? 28 : 12;
      p.bits = Array.from({ length: n }, (_, i) => ({ a: (i / n) * 6.28 + Math.random(), s: (e.type === 'boom' ? 90 : 40) + Math.random() * 90 }));
    }
    particles.push(p);
  }

  function drawFx(g, now) {
    particles = particles.filter((p) => now - p.t0 < 1);
    for (const p of particles) {
      const k = (now - p.t0); // 0..1 s
      g.save();
      g.globalAlpha = Math.max(0, 1 - k);
      if (p.type === 'escudo' || p.type === 'congelar') {
        g.strokeStyle = p.type === 'escudo' ? '#22d3ee' : '#bae6fd';
        g.lineWidth = 4;
        g.beginPath(); g.arc(p.x, p.y, (p.r || 150) * Math.min(1, k * 2.5), 0, 7); g.stroke();
      } else if (p.bits) {
        const col = { pop: '#c084fc', collect: '#4ade80', flag: '#facc15', hurt: '#f87171', jato: '#fb923c', boom: '#fb923c' }[p.type];
        g.fillStyle = col;
        for (const b of p.bits) g.fillRect(p.x + Math.cos(b.a) * b.s * k - 2, p.y + Math.sin(b.a) * b.s * k - 2 + 30 * k * k, 4, 4);
        if (p.type === 'collect') { g.fillStyle = '#4ade80'; g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.fillText('+1 ♻️', p.x, p.y - 20 - k * 30); }
      } else if (p.type === 'hit' || p.type === 'dust' || p.type === 'poof') {
        g.fillStyle = p.type === 'hit' ? '#67e8f9' : '#cbd5e1';
        g.beginPath(); g.arc(p.x, p.y, 4 + k * 14, 0, 7); g.fill();
      }
      g.restore();
    }
  }

  // ---------- quadro completo ----------
  // cam: { x, y, scale, w, h }  (w/h em pixels de tela)
  // scene: { players:[...], monsters, bolts, rocks, trash, checkpoint, exitOpen, meId }

  function draw(g, cam, scene, now) {
    const { scale } = cam;
    // Céu
    g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, cam.h);
    sky.addColorStop(0, '#05061a'); sky.addColorStop(1, '#1b1446');
    g.fillStyle = sky; g.fillRect(0, 0, cam.w, cam.h);
    for (const s of stars) {
      const par = [0.05, 0.12, 0.25][s.layer];
      const sx = ((s.x - cam.x * par) % 2000 + 2000) % 2000 * (cam.w / 1400);
      const sy = (s.y - cam.y * par * 0.5) * (cam.h / 900);
      if (sx > cam.w) continue;
      g.globalAlpha = 0.5 + Math.sin(now * 2 + s.tw) * 0.35;
      g.fillStyle = '#fff';
      g.fillRect(sx, sy, s.r * 1.4, s.r * 1.4);
    }
    g.globalAlpha = 1;
    // A Terra lá longe (é para lá que vamos!)
    // Na viagem pelo espaço a Terra vai ficando maior conforme a nave se aproxima
    const grow = scene.space ? 1 + (scene.progress || 0) * 3.2 : 1;
    const ex = scene.space ? cam.w * 0.86 : cam.w * 0.82 - cam.x * 0.02;
    const ey = scene.space ? cam.h * 0.5 : cam.h * 0.2;
    const er = Math.min(cam.w, cam.h) * 0.09 * grow;
    const earth = g.createRadialGradient(ex - er * 0.3, ey - er * 0.3, er * 0.2, ex, ey, er);
    earth.addColorStop(0, '#60a5fa'); earth.addColorStop(1, '#1d4ed8');
    g.fillStyle = earth; g.beginPath(); g.arc(ex, ey, er, 0, 7); g.fill();
    g.fillStyle = '#22c55e';
    g.beginPath(); g.ellipse(ex - er * 0.3, ey - er * 0.1, er * 0.35, er * 0.22, 0.6, 0, 7); g.fill();
    g.beginPath(); g.ellipse(ex + er * 0.35, ey + er * 0.3, er * 0.25, er * 0.3, -0.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.beginPath(); g.ellipse(ex + er * 0.1, ey - er * 0.55, er * 0.5, er * 0.1, 0, 0, 7); g.fill();

    // Mundo
    g.setTransform(cam.dpr * scale, 0, 0, cam.dpr * scale, -cam.x * scale * cam.dpr, -cam.y * scale * cam.dpr);
    const viewW = cam.w / scale;
    for (const c of chunks) if (c.x + CHUNK > cam.x && c.x < cam.x + viewW) g.drawImage(c.canvas, c.x, 0);

    level.checkpointsList?.forEach((cp, i) => i > 0 && flag(g, cp, i <= scene.checkpoint, now));
    if (level.exit) pod(g, level.exit, now, scene.exitOpen);
    if (level.tank) tank(g, level.tank, now);

    g.font = '24px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const t of scene.trash) {
      const bob = Math.sin(now * 3 + t.id) * 4;
      g.globalAlpha = t.l ? 0.35 : 1;
      g.fillStyle = 'rgba(74,222,128,.25)';
      g.beginPath(); g.arc(t.x + 16, t.y + 16 + bob, 17 + Math.sin(now * 5 + t.id) * 2, 0, 7); g.fill();
      g.fillStyle = '#000'; // emoji usa a transparência da cor de preenchimento
      g.fillText(TRASH_EMOJI[t.k] || '🗑️', t.x + 16, t.y + 17 + bob);
    }
    g.globalAlpha = 1;
    g.textBaseline = 'alphabetic';

    for (const m of scene.monsters) monster(g, m, now);
    if (scene.boss && scene.boss.st !== 'dead') boss(g, scene.boss, now, scene.bossFlash);
    for (const v of scene.waves || []) {
      const [x, y, dir] = v;
      g.fillStyle = 'rgba(251,146,60,.85)';
      g.beginPath(); g.moveTo(x, y + 26); g.quadraticCurveTo(x + 15 + dir * 10, y - 6, x + 30, y + 26); g.fill();
      g.fillStyle = 'rgba(254,215,170,.9)';
      g.beginPath(); g.moveTo(x + 6, y + 26); g.quadraticCurveTo(x + 15 + dir * 8, y + 6, x + 24, y + 26); g.fill();
    }
    if (scene.fuel) fuel(g, scene.fuel, now);

    for (const r of scene.rocks) {
      g.fillStyle = '#9ca3af'; g.beginPath(); g.arc(r[0], r[1], 6, 0, 7); g.fill();
      g.fillStyle = '#6b7280'; g.beginPath(); g.arc(r[0] - 2, r[1] - 1, 2, 0, 7); g.fill();
    }

    for (const o of scene.obstacles || []) obstacle(g, o, now);

    for (const p of scene.players) {
      if (p.pod || p.dd) continue;
      if (p.iv && Math.floor(now * 12) % 2) continue; // piscando depois de levar dano
      if (scene.space) ship(g, p.x, p.y, p.c || '#f97316', p.acc, now, { alpha: p.off ? 0.4 : 1 });
      else astronaut(g, p.x, p.y, p.c || '#f97316', p.acc, p.f || 1, Math.abs(p.vx) > 10, now, { alpha: p.off ? 0.4 : 1 });
      if (p.sh) { g.strokeStyle = 'rgba(34,211,238,.8)'; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x + (scene.space ? 17 : 11), p.y + (scene.space ? 9 : 15), scene.space ? 28 : 22, 0, 7); g.stroke(); }
      g.textAlign = 'center';
      if (p.q) { g.font = '18px sans-serif'; g.fillText('❓', p.x + 11, p.y - 14); }
      if (p.id !== scene.meId) {
        g.font = 'bold 10px sans-serif';
        g.fillStyle = 'rgba(0,0,0,.5)';
        const tw = g.measureText(p.n).width + 8;
        g.fillRect(p.x + 11 - tw / 2, p.y - 30, tw, 13);
        g.fillStyle = '#fff';
        g.fillText(p.n, p.x + 11, p.y - 20);
      }
    }

    g.lineCap = 'round';
    for (const b of scene.bolts) {
      const len = Math.hypot(b[2], b[3]) || 1;
      g.strokeStyle = '#22d3ee'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(b[0] - (b[2] / len) * 14, b[1] - (b[3] / len) * 14); g.stroke();
      g.strokeStyle = '#ecfeff'; g.lineWidth = 1.5; g.stroke();
    }

    drawFx(g, now);
    g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  }

  // ---------- utilidades ----------

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function star(g, x, y, R, r) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, rad = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    g.closePath(); g.fill();
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = (c) => Math.max(0, Math.min(255, Math.round(c + (k < 0 ? c * k : (255 - c) * k))));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  return { init, draw, astronaut, addFx, TRASH_EMOJI };
})();
