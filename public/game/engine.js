// Motor do jogo no aparelho do jogador.
// Move o MEU astronauta na hora (sem esperar a internet), manda a posição
// para o servidor 20x/s e desenha o mundo que o servidor manda.

const Game = (() => {
  const VIEW_H = 15 * Physics.TILE; // altura visível do mundo (15 blocos)
  const PW = 22, PH = 30;

  let socket, level, canvas, ctx, skins;
  let me = null;                 // { id, extra }
  let status = 'lobby';
  let roomState = null;
  let snap = null;
  const smooth = new Map();      // suavização de outros jogadores e monstros
  const body = { x: 0, y: 0, w: PW, h: PH, vx: 0, vy: 0, facing: 1, onGround: false };
  let ready = false, dead = false, answering = false, inPod = false;
  let lastSend = 0, lastSpawnReq = 0, shootCd = 0, abilityCd = 0, abilityMax = 1;
  let deadUntil = 0;
  let levelIdx = -1, levelLoading = false, pendingTeleport = null;
  let lastBossHp = null, bossFlashUntil = 0;
  let snapAt = 0, scrollEst = 0; // fase da nave: a tela anda sozinha
  const cam = { x: 0, y: 0, scale: 1, w: 0, h: 0, dpr: 1 };
  const touchedTrash = new Map();
  const $ = (s) => document.querySelector(s);

  async function setup(sock) {
    socket = sock;
    canvas = $('#cv');
    ctx = canvas.getContext('2d');
    skins = await fetch('/api/skins').then((r) => r.json());
    await loadLevel(0);
    if (me) setMe(me);
    Input.attach(canvas, $('#touch'));
    const applyTouch = () => document.body.classList.toggle('touch-mode', Input.touchMode);
    applyTouch(); Input.onTouchMode(applyTouch);

    socket.on('world', onWorld);
    socket.on('g', onPrivate);
    $('#bFull').onclick = toggleFullscreen;
    $('#touch').addEventListener('pointerdown', tryFullscreenOnce, { once: true });
    requestAnimationFrame(loop);
  }

  function prepareLevel(data) {
    const lv = Physics.parseLevel(data.rows);
    lv.type = data.type || 'platform';
    lv.speed = data.speed; lv.view = data.view; lv.length = data.length;
    const start = lv.marks.P[0];
    lv.checkpointsList = [{ x: start.x, ty: start.ty }, ...[...lv.marks.F].sort((a, b) => a.x - b.x).map((f) => ({ x: f.x, ty: f.ty }))];
    const E = lv.marks.E[0];
    lv.exit = E ? { x: E.x - 16, y: E.y - 64, w: 64, h: 96 } : null;
    lv.tank = lv.marks.K[0] || null;
    return lv;
  }

  // Troca o mapa (quando o servidor muda de fase)
  async function loadLevel(i) {
    if (levelLoading || i === levelIdx) return;
    levelLoading = true;
    try {
      const data = await fetch(`/api/level?i=${i}`).then((r) => r.json());
      level = prepareLevel(data);
      Object.assign(body, level.type === 'space' ? { w: 34, h: 18 } : { w: PW, h: PH });
      scrollEst = 0;
      Render.init(level);
      levelIdx = i;
      smooth.clear();
      lastBossHp = null;
    } finally { levelLoading = false; }
    if (pendingTeleport && pendingTeleport.lv === levelIdx) { applyTeleport(pendingTeleport); pendingTeleport = null; }
  }

  function applyTeleport(m) {
    Object.assign(body, { x: m.x, y: m.y, vx: 0, vy: 0 });
    ready = true; dead = false; inPod = false;
    render();
  }

  function setMe(info) {
    me = info;
    const ab = skins?.abilities.find((a) => a.id === info.extra?.ability) || skins?.abilities[0];
    if (ab) { $('#abIcon').textContent = ab.icon; $('#pcAbIcon').textContent = `${ab.icon} ${ab.label}`; abilityMax = ab.cd; }
  }

  function setState(s) {
    const prev = status;
    roomState = s;
    status = s.status;
    if ((status === 'lobby' || status === 'ended') && prev !== status) resetLocal();
    if (status === 'countdown' && prev !== 'countdown') resetLocal();
    render();
  }

  function resetLocal() {
    ready = dead = answering = inPod = false;
    snap = null;
    smooth.clear();
    closeQuestion(true);
    Input.reset();
  }

  // ---------- mensagens do servidor ----------

  function onWorld(s) {
    snap = s;
    snapAt = performance.now() / 1000;
    if (s.g && s.g.lv !== levelIdx) loadLevel(s.g.lv);
    const now = performance.now() / 1000;
    if (s.bo) {
      if (lastBossHp != null && s.bo.hp < lastBossHp) bossFlashUntil = now + 0.08;
      lastBossHp = s.bo.hp;
    }
    for (const e of s.fx || []) {
      Render.addFx(e, now);
      if (e.text) feed(e.text);
    }
  }

  function onPrivate(m) {
    switch (m.type) {
      case 'teleport':
        if (m.lv != null && m.lv !== levelIdx) { pendingTeleport = m; ready = false; loadLevel(m.lv); }
        else applyTeleport(m);
        break;
      case 'hurt':
        body.vx = (m.dir || -body.facing) * 230;
        body.vy = -230;
        flash();
        navigator.vibrate?.(90);
        break;
      case 'dead':
        dead = true; deadUntil = performance.now() + m.seconds * 1000;
        render();
        break;
      case 'revived':
        dead = false; render();
        break;
      case 'cd':
        abilityCd = m.seconds; abilityMax = m.seconds;
        break;
      case 'inPod':
        inPod = true; render();
        break;
      case 'question':
        openQuestion(m);
        break;
      case 'answer':
        showAnswer(m);
        break;
    }
  }

  // ---------- pergunta do lixo ----------

  function openQuestion(m) {
    answering = true;
    $('#qKind').textContent = Render.TRASH_EMOJI[m.kind] || '🛰️';
    $('#qText').textContent = m.text;
    $('#qFeedback').textContent = '';
    $('#qOpts').innerHTML = '';
    m.options.forEach((opt, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = opt;
      b.onclick = () => {
        for (const x of $('#qOpts').children) x.disabled = true;
        b.classList.add('picked');
        socket.emit('input', { type: 'answer', choice: i });
      };
      $('#qOpts').append(b);
    });
    Input.reset();
    render();
  }

  function showAnswer(m) {
    const picked = $('#qOpts .picked');
    if (m.ok) {
      picked?.classList.add('right');
      $('#qFeedback').textContent = 'Acertou! ♻️ Lixo coletado para o foguete!';
      navigator.vibrate?.([30, 40, 30]);
    } else {
      picked?.classList.add('wrong');
      for (const b of $('#qOpts').children) if (b.textContent === m.correctText) b.classList.add('right');
      $('#qFeedback').textContent = 'Ops! O lixo escapou para outro lugar da fase. Tente achar de novo!';
    }
    setTimeout(() => closeQuestion(), m.ok ? 1300 : 2400);
  }

  function closeQuestion(silent) {
    answering = false;
    if (!silent) Input.reset();
    $('#oQuestion').hidden = true;
  }

  // ---------- laço do jogo ----------

  let last = performance.now() / 1000;
  function loop() {
    requestAnimationFrame(loop);
    if (document.querySelector('#vGame').hidden || !level) return;
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, now - last);
    last = now;
    resize();

    const inp = Input.frame();
    const levelOk = !levelLoading && (!snap?.g || snap.g.lv === levelIdx);
    const canAct = status === 'playing' && ready && levelOk && !dead && !answering && !inPod && snap?.g?.nextIn == null;

    if (status === 'playing' && !ready && now - lastSpawnReq > 1.5) {
      lastSpawnReq = now;
      socket.emit('input', { type: 'spawnme' });
    }

    shootCd -= dt;
    abilityCd = Math.max(0, abilityCd - dt);

    if (canAct) {
      if (inp.ability && abilityCd <= 0) useAbility();
      if (level.type === 'space') stepShip(inp, dt);
      else if (body.y < level.pxH + 200) Physics.stepPlayer(level, body, inp, dt);
      if (inp.shoot && shootCd <= 0) { shoot(inp.shoot); shootCd = 0.3; }
      checkTrash(now);
      if (now - lastSend > 0.05) {
        lastSend = now;
        socket.emit('input', { type: 'pos', x: Math.round(body.x), y: Math.round(body.y), vx: Math.round(body.vx), vy: Math.round(body.vy), f: body.facing, a: body.onGround ? 0 : 1 });
      }
    }

    updateCamera(dt);
    Render.draw(ctx, cam, buildScene(dt), now);
    updateHud(now);
  }

  // Nave: anda nas 4 direções e é levada pela tela, que anda sozinha
  function stepShip(inp, dt) {
    const sp = 270;
    const ax = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), ay = (inp.down4 ? 1 : 0) - (inp.up ? 1 : 0);
    const k = Math.min(1, dt * 10);
    body.vx += (ax * sp - body.vx) * k;
    body.vy += (ay * sp - body.vy) * k;
    body.x += (body.vx + level.speed) * dt;
    body.y += body.vy * dt;
    body.facing = 1;
    body.x = Math.max(scrollEst, Math.min(scrollEst + level.view.w - body.w, body.x));
    body.y = Math.max(0, Math.min(level.view.h - body.h, body.y));
  }

  function useAbility() {
    const ab = me?.extra?.ability || 'jato';
    abilityCd = abilityMax;
    if (ab === 'jato' && level.type === 'space') {
      body.vx += 650; // turbo para frente
      Render.addFx({ type: 'jato', x: body.x, y: body.y + body.h / 2 }, performance.now() / 1000);
    } else if (ab === 'jato') {
      body.vy = -470;
      Render.addFx({ type: 'jato', x: body.x + PW / 2, y: body.y + PH }, performance.now() / 1000);
    }
    socket.emit('input', { type: 'ability' });
  }

  function shoot(how) {
    const cx = body.x + body.w / 2, cy = body.y + body.h / 2 - (level.type === 'space' ? 0 : 4);
    let angle = body.facing > 0 ? 0 : Math.PI;
    if (level.type === 'space' && !how.mouse) {
      // Nave: atira para frente, mirando no obstáculo mais perto à frente
      let best = null, bd = 650 ** 2;
      for (const o of snap?.ob || []) {
        const dx = o[0] - cx, dy = o[1] - cy, d = dx * dx + dy * dy * 3;
        if (dx > 0 && d < bd) { bd = d; best = { dx, dy }; }
      }
      socket.emit('input', { type: 'shoot', angle: best ? Math.atan2(best.dy, best.dx) : 0 });
      return;
    }
    if (how.mouse) {
      angle = Math.atan2(cam.y + how.mouse.y / cam.scale - cy, cam.x + how.mouse.x / cam.scale - cx);
      body.facing = Math.cos(angle) >= 0 ? 1 : -1;
    } else if (snap) {
      // Mira automática no monstro mais perto (celular)
      // (monstros na frente contam como "mais perto" para não virar à toa)
      let best = null, bd = 430 ** 2;
      for (const m of snap.m) {
        const dx = m.x + 14 - cx, dy = m.y + 10 - cy;
        const d = (dx * dx + dy * dy) * (Math.sign(dx) === body.facing ? 1 : 2.5);
        if (d < bd) { bd = d; best = { dx, dy }; }
      }
      if (best) { angle = Math.atan2(best.dy, best.dx); body.facing = best.dx >= 0 ? 1 : -1; }
    }
    socket.emit('input', { type: 'shoot', angle });
  }

  function checkTrash(now) {
    if (!snap) return;
    for (const t of snap.tr) {
      if (t.l) continue;
      if (Physics.overlap(body, { x: t.x + 4, y: t.y + 4, w: 24, h: 24 })) {
        if (now - (touchedTrash.get(t.id) || 0) < 1.5) continue;
        touchedTrash.set(t.id, now);
        socket.emit('input', { type: 'touchTrash', id: t.id });
      }
    }
  }

  // ---------- cena e câmera ----------

  function smoothed(key, x, y, dt) {
    let s = smooth.get(key);
    if (!s || Math.abs(s.x - x) + Math.abs(s.y - y) > 200) { s = { x, y }; smooth.set(key, s); }
    const k = Math.min(1, dt * 14);
    s.x += (x - s.x) * k; s.y += (y - s.y) * k;
    return s;
  }

  function buildScene(dt) {
    if (!snap) return { players: [], monsters: [], bolts: [], rocks: [], trash: [], checkpoint: 0, meId: me?.id };
    const players = snap.pl.map((p) => {
      if (p.id === me?.id) {
        return { ...p, x: body.x, y: body.y, vx: body.vx, f: body.facing, dd: dead ? 1 : 0, pod: inPod ? 1 : 0, hide: !ready };
      }
      const s = smoothed('p' + p.id, p.x, p.y, dt);
      return { ...p, x: s.x, y: s.y };
    }).filter((p) => !p.hide);
    const monsters = snap.m.map((m) => { const s = smoothed('m' + m.id, m.x, m.y, dt); return { ...m, x: s.x, y: s.y }; });
    let boss = null;
    if (snap.bo) { const s = smoothed('boss', snap.bo.x, snap.bo.y, dt); boss = { ...snap.bo, x: s.x, y: s.y }; }
    if (snap.g && snap.g.lv !== levelIdx) return { players: [], monsters: [], bolts: [], rocks: [], trash: [], checkpoint: 0, meId: me?.id };
    return {
      players, monsters, bolts: snap.b, rocks: snap.r, trash: snap.tr,
      boss, bossFlash: performance.now() / 1000 < bossFlashUntil, waves: snap.sw, fuel: snap.fu,
      space: level.type === 'space', obstacles: snap.ob || [], progress: snap.prog || 0,
      checkpoint: snap.g?.cp || 0, exitOpen: snap.g?.exitLeft != null, meId: me?.id,
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    Object.assign(cam, { w, h, dpr, scale: h / VIEW_H });
  }

  function updateCamera(dt) {
    if (level.type === 'space') {
      // A tela anda sozinha: estima onde ela está entre uma mensagem e outra do servidor
      const now = performance.now() / 1000;
      const target = snap?.sc != null ? snap.sc + (snap.spd || level.speed) * Math.min(0.3, now - snapAt) : 0;
      scrollEst = Math.abs(target - scrollEst) > 200 ? target : scrollEst + (target - scrollEst) * Math.min(1, dt * 10);
      cam.scale = Math.min(cam.h / level.view.h, cam.w / level.view.w);
      cam.x = scrollEst - (cam.w / cam.scale - level.view.w) / 2;
      cam.y = -(cam.h / cam.scale - level.view.h) / 2;
      return;
    }
    const viewW = cam.w / cam.scale, viewH = cam.h / cam.scale;
    let tx, ty;
    if (ready) { tx = body.x + PW / 2 - viewW * 0.45 + body.facing * 40; ty = body.y - viewH * 0.55; }
    else { const s = level.checkpointsList[0]; tx = s.x - viewW * 0.3; ty = s.ty * Physics.TILE - viewH * 0.6; }
    tx = Math.max(0, Math.min(level.pxW - viewW, tx));
    ty = Math.max(0, Math.min(level.pxH - viewH, ty));
    const k = Math.min(1, dt * 6);
    if (Math.abs(cam.x - tx) > viewW) { cam.x = tx; cam.y = ty; }
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  // ---------- HUD e janelas ----------

  const hudCache = {};
  function setText(sel, txt) { if (hudCache[sel] !== txt) { hudCache[sel] = txt; $(sel).textContent = txt; } }

  function updateHud(now) {
    const mine = snap?.pl.find((p) => p.id === me?.id);
    const hearts = mine?.h ?? roomState?.rules?.hearts ?? 3;
    const maxH = roomState?.rules?.hearts ?? 3;
    setText('#hHearts', '❤️'.repeat(Math.max(0, hearts)) + '🤍'.repeat(Math.max(0, maxH - hearts)));
    const g = snap?.g || roomState?.game;
    if (g) {
      setText('#hGroupTxt', `👥 ${g.hp}/${g.max}`);
      $('#hGroup').style.width = `${(100 * g.hp) / g.max}%`;
      setText('#hTrash', `♻️ ${g.trash}/${g.total}`);
      setText('#hFlag', g.prog != null ? `🌍 ${g.prog}%` : `🚩 ${g.cp}/${g.cps}`);
      $('#hExit').hidden = g.exitLeft == null;
      if (g.exitLeft != null) setText('#hExit', `🚀 Cápsula: ${g.exitLeft}s`);
      if (inPod) {
        const inside = snap.pl.filter((p) => p.pod).length, total = snap.pl.filter((p) => !p.off).length;
        setText('#podTxt', `${inside} de ${total} na cápsula · decolando em ${g.exitLeft ?? '…'}s`);
      }
    }
    const k = abilityMax ? abilityCd / abilityMax : 0;
    $('#cdShade').style.height = `${k * 100}%`;
    $('#pcAbility').classList.toggle('cooling', abilityCd > 0);
    setText('#pcAbTxt', abilityCd > 0 ? `${Math.ceil(abilityCd)}s` : '(Q / botão direito)');
    const bo = snap?.bo;
    const showBoss = !!bo && bo.st !== 'sleep' && bo.st !== 'dead';
    $('#bossBar').hidden = !showBoss;
    if (showBoss) {
      $('#bossFill').style.width = `${(100 * bo.hp) / bo.max}%`;
      $('#bossBar').classList.toggle('angry', !!bo.en);
    }
    const phaseOn = g?.nextIn != null && status === 'playing';
    $('#oPhase').hidden = !phaseOn;
    if (phaseOn) setText('#phaseTxt', `Próxima fase: ${g.next} · começa em ${g.nextIn}s`);
    if (g) setText('#hLevel', `${g.lv + 1}/${g.lvs}`);
    if (dead) setText('#deadSec', String(Math.max(0, Math.ceil((deadUntil - performance.now()) / 1000))));
    $('#oRotate').hidden = !(Input.touchMode && innerHeight > innerWidth);
  }

  function render() {
    if (!roomState) return;
    $('#oCount').hidden = status !== 'countdown';
    $('#countNum').textContent = roomState.countdown;
    $('#oPause').hidden = status !== 'paused';
    $('#oDead').hidden = !(dead && status === 'playing');
    $('#oPod').hidden = !(inPod && status === 'playing');
    $('#oQuestion').hidden = !answering;
  }

  function feed(text) {
    const el = document.createElement('div');
    el.textContent = text;
    $('#feed').append(el);
    setTimeout(() => el.remove(), 3600);
    while ($('#feed').children.length > 3) $('#feed').firstChild.remove();
  }

  function flash() {
    const f = $('#hurtFlash');
    f.classList.add('on');
    setTimeout(() => f.classList.remove('on'), 120);
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else tryFullscreenOnce();
  }
  function tryFullscreenOnce() {
    const el = document.documentElement;
    const p = el.requestFullscreen?.({ navigationUI: 'hide' }) || el.webkitRequestFullscreen?.();
    Promise.resolve(p).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }

  return { setup, setMe, setState, prepareLevel };
})();
