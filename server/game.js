// =====================================================================
//  FUGA DA LUA: o mundo da fase, rodando no servidor.
//
//  Cada aparelho move o PRÓPRIO astronauta e manda a posição (20x/s).
//  O servidor cuida do que é de todo mundo: monstros, tiros, pedras,
//  lixo espacial + perguntas, vida (individual e do grupo), bandeiras
//  e a cápsula de fuga. Ele manda o mundo para todos 20x/s ("world").
//
//  Mensagens que chegam dos aparelhos (socket 'input'):
//    { type: 'pos', x, y, vx, vy, f, a }  posição do meu astronauta
//    { type: 'shoot', angle }             laser
//    { type: 'ability' }                  habilidade (jato/escudo/congelar)
//    { type: 'touchTrash', id }           encostei num lixo
//    { type: 'answer', choice }           respondi a pergunta
//    { type: 'spawnme' }                  acabei de abrir/voltar: onde eu estou?
//  Mensagens só para um jogador (evento 'g'):
//    teleport, question, answer, hurt, dead, revived, cd
// =====================================================================

const Physics = require('../shared/physics');
const LEVELS = require('./levels');
const QUESTIONS = require('./questions');

const { TILE, overlap } = Physics;
const PW = 22, PH = 30; // tamanho do astronauta

const SKINS = {
  colors: ['#f97316', '#3b82f6', '#22c55e', '#ec4899', '#eab308', '#8b5cf6', '#14b8a6', '#ef4444', '#f8fafc', '#64748b'],
  accessories: [
    { id: 'nada', label: 'Nada' }, { id: 'antena', label: 'Antena' }, { id: 'orelhas', label: 'Orelhas' },
    { id: 'coroa', label: 'Coroa' }, { id: 'estrela', label: 'Estrela' }, { id: 'chifres', label: 'Chifres' },
    { id: 'flor', label: 'Flor' },
  ],
  abilities: [
    { id: 'jato', label: 'Jato', icon: '🚀', desc: 'Impulso para cima, até no ar', cd: 3.5 },
    { id: 'escudo', label: 'Escudo', icon: '🛡️', desc: 'Protege você e quem está perto', cd: 12, dur: 4, radius: 170 },
    { id: 'congelar', label: 'Congelar', icon: '❄️', desc: 'Paralisa os monstros em volta', cd: 10, dur: 4, radius: 230 },
  ],
};
const ABILITY = Object.fromEntries(SKINS.abilities.map((a) => [a.id, a]));

const MONSTERS = {
  c: { w: 28, h: 20, speed: 55, hp: 1 },  // rastejante lunar
  d: { w: 30, h: 20, speed: 1, hp: 1 },   // drone pirata
  p: { w: 26, h: 34, speed: 38, hp: 2 },  // pirata lunar
};
const MONSTER_LEVEL = { calmo: { speed: 0.7, throwEvery: 4.5 }, normal: { speed: 1, throwEvery: 3.2 }, agitado: { speed: 1.35, throwEvery: 2.2 } };
const TRASH_KINDS = ['lata', 'garrafa', 'satelite', 'parafuso', 'caixa', 'saco'];
const SHOOT_CD = 0.3;
const EXIT_WAIT = 30;

// Chefão da fase 2: Capitão Crateron no robô-caranguejo lunar
const BOSS = { w: 96, h: 72, baseHp: 40, wakeDist: 620 };
const BOSS_LEVEL = {
  facil: { hp: 0.7, speed: 0.8, pause: 1.4 },
  normal: { hp: 1, speed: 1, pause: 1 },
  dificil: { hp: 1.5, speed: 1.25, pause: 0.75 },
};
const PHASE_BREAK = 6; // segundos da tela "Fase concluída!"

const parsedLevels = LEVELS.map((l) => Physics.parseLevel(l.rows));
const parsed = parsedLevels[0];
const Space = require('./space')({ fx, damage, sendTo, MONSTER_LEVEL });
const rnd = (list) => list[Math.floor(Math.random() * list.length)];
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const center = (o, w, h) => ({ x: o.x + w / 2, y: o.y + h / 2 });

// ------------------------------------------------------------------

function makeMonster(w, k, x, y) {
  const def = MONSTERS[k];
  return {
    id: w.nextId++, k, w: def.w, h: def.h, hp: def.hp, alive: true,
    x: x + (TILE - def.w) / 2, y: y + TILE - def.h, vx: 0, vy: 0,
    homeX: x, homeY: y, dir: Math.random() < 0.5 ? -1 : 1, phase: Math.random() * 6,
    speed: def.speed * w.ml.speed, frozenUntil: 0, throwAt: 1 + Math.random() * w.ml.throwEvery,
  };
}

// carry = o que passa de uma fase para a outra (lixo coletado, perguntas já usadas)
function createWorld(room, levelIndex = 0, carry = null) {
  const level = parsedLevels[levelIndex];
  const def = LEVELS[levelIndex];
  const m = level.marks;
  const start = m.P[0];
  const flags = [...m.F].sort((a, b) => a.x - b.x);
  const R = room.rules;

  const trashCount = Math.max(0, Math.min(R.trashCount, m.T.length - 2));
  const spots = [...m.T].sort(() => Math.random() - 0.5);
  const trash = spots.slice(0, trashCount).map((s, i) => ({ id: i + 1, k: TRASH_KINDS[i % TRASH_KINDS.length], spot: s, lockedBy: null }));

  const w = {
    level, levelIndex, levelDef: def, time: 0, nextId: 1,
    ml: MONSTER_LEVEL[R.monsterLevel] || MONSTER_LEVEL.normal,
    checkpoints: [{ x: start.x, ty: start.ty }, ...flags.map((f) => ({ x: f.x, ty: f.ty }))],
    checkpoint: 0,
    groupHearts: R.groupHearts, groupMax: R.groupHearts,
    trash,
    trashCollected: carry?.trashCollected || 0,
    trashTotal: (carry?.trashTotal || 0) + trashCount,
    monsters: [], bolts: [], rocks: [], waves: [], fx: [],
    exit: m.E[0] ? { x: m.E[0].x - 16, y: m.E[0].y - 64, w: 64, h: 96 } : null,
    exitDeadline: null,
    boss: null, fuel: null,
    usedQuestions: carry?.usedQuestions || new Set(),
    transitionAt: null,
    victory: false,
  };
  for (const k of ['c', 'd', 'p']) for (const s of m[k]) w.monsters.push(makeMonster(w, k, s.x, s.y));
  if (def.type === 'space') Space.setup(w, room);

  if (m.B[0]) {
    const bl = BOSS_LEVEL[R.bossLevel] || BOSS_LEVEL.normal;
    const nPlayers = Math.max(1, [...room.players.values()].filter((p) => p.connected).length);
    const hp = Math.round(BOSS.baseHp * bl.hp * (1 + 0.35 * (nPlayers - 1)));
    w.boss = {
      x: m.B[0].x - 32, y: (m.B[0].ty + 1) * TILE - BOSS.h, w: BOSS.w, h: BOSS.h, vx: 0, vy: 0,
      hp, max: hp, alive: true, state: 'sleep', t: 0, dir: -1, enraged: false, frozenUntil: 0, air: 0, bl,
    };
  }
  return w;
}

function freshPlayerData(room) {
  return {
    x: null, y: null, vx: 0, vy: 0, f: 1, a: 0,
    hearts: room.rules.hearts, dead: false, respawnAt: 0,
    invulnUntil: 0, shieldUntil: 0, answering: null, inPod: false,
    shootReady: 0, abilityReady: 0,
  };
}

function sendTo(room, p, msg) {
  room.io.to(`player:${p.token}`).emit('g', msg);
}

function fx(w, type, x, y, extra) {
  w.fx.push({ type, x: Math.round(x), y: Math.round(y), ...extra });
}

// Coloca o jogador perto da bandeira atual (espalhando um pouco para não ficar todo mundo junto)
function spawnPlayer(room, p, idx = Math.floor(Math.random() * 6)) {
  const w = room.world;
  if (w.space) return Space.spawnPlayer(room, p, idx);
  const cp = w.checkpoints[w.checkpoint];
  const y = (cp.ty + 1) * TILE - PH - 1;
  const offsets = [0, 26, -26, 52, -52, 78, -78];
  let x = cp.x + 5;
  for (let i = 0; i < offsets.length; i++) {
    const tryX = cp.x + 5 + offsets[(idx + i) % offsets.length];
    if (!Physics.rectSolid(w.level, tryX, y, PW, PH) && Physics.rectSolid(w.level, tryX, y + PH + 2, PW, 2)) { x = tryX; break; }
  }
  Object.assign(p.data, { x, y, vx: 0, vy: 0 });
  sendTo(room, p, { type: 'teleport', x, y, lv: w.levelIndex });
}

function damage(room, p, from) {
  const w = room.world;
  const d = p.data;
  if (d.dead || d.answering || d.inPod || w.time < d.invulnUntil || w.time < d.shieldUntil) return;
  d.hearts--;
  w.groupHearts--;
  d.invulnUntil = w.time + 1.5;
  const dir = from ? Math.sign(d.x + PW / 2 - from.x) || 1 : 0;
  fx(w, 'hurt', d.x + PW / 2, d.y + PH / 2);
  sendTo(room, p, { type: 'hurt', dir, hearts: d.hearts });
  room.markDirty();

  if (w.groupHearts <= 0) return wipe(room);
  if (d.hearts <= 0) {
    d.dead = true;
    d.respawnAt = w.time + 5;
    sendTo(room, p, { type: 'dead', seconds: 5 });
  }
}

// A vida do grupo acabou: todo mundo volta para a última bandeira, vida cheia.
function wipe(room) {
  const w = room.world;
  w.groupHearts = w.groupMax;
  let i = 0;
  for (const p of room.players.values()) {
    Object.assign(p.data, { hearts: room.rules.hearts, dead: false, invulnUntil: w.time + 3 });
    if (p.connected && !p.data.inPod) spawnPlayer(room, p, i++);
  }
  if (w.space) Space.wipeClear(w);
  fx(w, 'msg', 0, 0, { text: w.space ? 'A vida do grupo acabou! As naves foram consertadas 🔧' : 'A vida do grupo acabou! Todos de volta para a bandeira 🚩' });
  room.markDirty();
}

function pickQuestion(room) {
  const w = room.world;
  const want = room.rules.quizLevel;
  const pool = QUESTIONS.map((q, i) => ({ q, i })).filter(({ q }) =>
    want === 'misturado' || (want === 'facil' ? q.level === 1 : q.level === 2));
  let fresh = pool.filter(({ i }) => !w.usedQuestions.has(i));
  if (fresh.length === 0) { for (const { i } of pool) w.usedQuestions.delete(i); fresh = pool; }
  const { q, i } = rnd(fresh);
  w.usedQuestions.add(i);
  // Embaralha as alternativas guardando onde ficou a certa
  const order = q.options.map((_, k) => k).sort(() => Math.random() - 0.5);
  return { text: q.q, options: order.map((k) => q.options[k]), correct: order.indexOf(q.answer), correctText: q.options[q.answer] };
}

// Lixo errado vai para outro lugar, longe de quem errou
function moveTrash(w, t, awayFrom) {
  const used = new Set(w.trash.map((x) => x.spot));
  const free = w.level.marks.T.filter((s) => !used.has(s));
  if (free.length === 0) return;
  const far = free.filter((s) => !awayFrom || Math.abs(s.x - awayFrom.x) > 400);
  t.spot = rnd(far.length ? far : free);
}

// ------------------------------------------------------------------

function handleInput(room, p, msg) {
  const w = room.world;
  const d = p.data;
  if (!w || !msg) return;

  switch (msg.type) {
    case 'spawnme':
      if (d.x == null || d.dead) { if (!d.dead) spawnPlayer(room, p); }
      else sendTo(room, p, { type: 'teleport', x: d.x, y: d.y, lv: w.levelIndex });
      if (d.answering) {
        // Voltou no meio de uma pergunta: solta o lixo
        const t = w.trash.find((x) => x.id === d.answering.trashId);
        if (t) t.lockedBy = null;
        d.answering = null;
      }
      return;

    case 'pos': {
      if (d.dead || d.answering || d.inPod) return;
      const x = Number(msg.x), y = Number(msg.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      d.x = Math.max(0, Math.min(w.level.pxW - PW, x));
      d.y = Math.max(-200, Math.min(w.level.pxH + 400, y));
      d.vx = Number(msg.vx) || 0;
      d.vy = Number(msg.vy) || 0;
      d.f = msg.f < 0 ? -1 : 1;
      if (w.space) Space.clamp(w, d);
      d.a = msg.a | 0;
      return;
    }

    case 'shoot': {
      if (d.dead || d.answering || d.inPod || d.x == null || w.time < d.shootReady) return;
      const angle = Number(msg.angle);
      if (!Number.isFinite(angle)) return;
      d.shootReady = w.time + SHOOT_CD;
      const from = w.space ? { x: d.x + Space.SHIP_W, y: d.y + Space.SHIP_H / 2 } : { x: d.x + PW / 2, y: d.y + PH / 2 - 4 };
      w.bolts.push({ x: from.x, y: from.y, vx: Math.cos(angle) * 620, vy: Math.sin(angle) * 620, life: 0.7, owner: p });
      return;
    }

    case 'ability': {
      const ab = ABILITY[p.extra?.ability] || ABILITY.jato;
      if (d.dead || d.answering || d.inPod || d.x == null || w.time < d.abilityReady) return;
      d.abilityReady = w.time + ab.cd;
      const c = center(d, PW, PH);
      if (ab.id === 'escudo') {
        for (const o of room.players.values()) {
          if (o.data.x != null && dist2(center(o.data, PW, PH), c) < ab.radius ** 2) o.data.shieldUntil = w.time + ab.dur;
        }
      } else if (ab.id === 'congelar' && w.space) {
        for (const o of w.space.obstacles) {
          if ((o.x - c.x) ** 2 + (o.y - c.y) ** 2 < (ab.radius + 40) ** 2) { o.vx = Math.max(o.vx, -25); o.vy = 0; o.spin = 0; }
        }
      } else if (ab.id === 'congelar') {
        for (const mo of w.monsters) {
          if (mo.alive && dist2(center(mo, mo.w, mo.h), c) < ab.radius ** 2) mo.frozenUntil = w.time + ab.dur;
        }
        const b = w.boss; // o chefão é forte: fica congelado só um pouquinho
        if (b?.alive && b.state !== 'sleep' && dist2(center(b, b.w, b.h), c) < (ab.radius + 60) ** 2) b.frozenUntil = w.time + 1.5;
      }
      fx(w, ab.id, c.x, c.y, { r: ab.radius || 0 });
      sendTo(room, p, { type: 'cd', seconds: ab.cd });
      return;
    }

    case 'touchTrash': {
      if (d.dead || d.answering || d.inPod || d.x == null) return;
      const t = w.trash.find((x) => x.id === msg.id);
      if (!t || t.lockedBy) return;
      const c = center(d, PW, PH);
      const tp = t.spot || t;
      if (dist2(c, { x: tp.x + 16, y: tp.y + 16 }) > 110 ** 2) return; // longe demais
      const q = pickQuestion(room);
      t.lockedBy = p.id;
      d.answering = { trashId: t.id, correct: q.correct, correctText: q.correctText };
      sendTo(room, p, { type: 'question', trashId: t.id, kind: t.k, text: q.text, options: q.options });
      return;
    }

    case 'answer': {
      const ans = d.answering;
      if (!ans) return;
      const t = w.trash.find((x) => x.id === ans.trashId);
      d.answering = null;
      d.invulnUntil = w.time + 3; // a janela da resposta ainda fica um pouco na tela
      if (!t) return;
      t.lockedBy = null;
      if (Number(msg.choice) === ans.correct) {
        w.trash = w.trash.filter((x) => x !== t);
        w.trashCollected++;
        p.score += 10;
        fx(w, 'collect', (t.spot || t).x + 16, (t.spot || t).y + 16, { text: `${p.name} coletou lixo! ♻️ ${w.trashCollected}/${w.trashTotal}` });
        sendTo(room, p, { type: 'answer', ok: true });
      } else {
        if (w.space) Space.moveTrash(w, t); else moveTrash(w, t, d);
        fx(w, 'poof', d.x + PW / 2, d.y);
        sendTo(room, p, { type: 'answer', ok: false, correctText: ans.correctText });
      }
      room.markDirty();
      return;
    }
  }
}

// ------------------------------------------------------------------

function stepMonsters(room, dt) {
  const w = room.world;
  const lv = w.level;
  const players = [...room.players.values()].filter((p) => p.connected && p.data.x != null && !p.data.dead && !p.data.inPod);

  for (const m of w.monsters) {
    if (!m.alive || w.time < m.frozenUntil) continue;

    if (m.k === 'd') {
      // Drone: voa de um lado para o outro numa onda
      m.phase += dt * 0.9 * m.speed;
      const nx = m.homeX + Math.sin(m.phase) * 110;
      m.dir = nx > m.x ? 1 : -1;
      m.x = nx;
      m.y = m.homeY + Math.sin(m.phase * 2.3) * 22;
      continue;
    }

    // Rastejante e pirata: andam até bater na parede ou chegar na beirada
    m.vx = m.dir * m.speed;
    m.vy = Math.min(500, m.vy + Physics.MOON.gravity * dt);
    Physics.moveBody(lv, m, dt);
    if (m.hitWall) m.dir = -m.hitWall;
    if (m.onGround) {
      const aheadX = m.dir > 0 ? m.x + m.w + 2 : m.x - 2;
      const below = Math.floor((m.y + m.h + 4) / TILE);
      const t = Physics.tileAt(lv, Math.floor(aheadX / TILE), below);
      if (t === ' ') m.dir = -m.dir;
    }
    if (m.y > lv.pxH + 100) m.alive = false;

    if (m.k === 'p') {
      m.throwAt -= dt;
      if (m.throwAt <= 0) {
        m.throwAt = w.ml.throwEvery;
        const mc = center(m, m.w, m.h);
        const target = players.map((p) => center(p.data, PW, PH)).filter((c) => dist2(c, mc) < 340 ** 2)
          .sort((a, b) => dist2(a, mc) - dist2(b, mc))[0];
        if (target) {
          const dx = target.x - mc.x;
          m.dir = Math.sign(dx) || m.dir;
          w.rocks.push({ x: mc.x, y: mc.y - 10, vx: Math.max(-240, Math.min(240, dx / 1.1)), vy: -280, life: 4 });
        }
      }
    }
  }
}

function stepShots(room, dt) {
  const w = room.world;
  for (const b of w.bolts) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (Physics.isSolid(w.level, Math.floor(b.x / TILE), Math.floor(b.y / TILE))) b.life = 0;
    for (const m of w.monsters) {
      if (b.life <= 0 || !m.alive) continue;
      if (b.x > m.x - 6 && b.x < m.x + m.w + 6 && b.y > m.y - 6 && b.y < m.y + m.h + 6) {
        b.life = 0;
        m.hp--;
        fx(w, 'hit', b.x, b.y);
        if (m.hp <= 0) {
          m.alive = false;
          b.owner.score += 2;
          fx(w, 'pop', m.x + m.w / 2, m.y + m.h / 2, { k: m.k });
          room.markDirty();
        }
      }
    }
  }
  const boss = w.boss;
  if (boss?.alive && boss.state !== 'sleep') {
    for (const b of w.bolts) {
      if (b.life > 0 && b.x > boss.x && b.x < boss.x + boss.w && b.y > boss.y && b.y < boss.y + boss.h) {
        b.life = 0;
        boss.hp--;
        b.owner.score += 1;
        fx(w, 'hit', b.x, b.y);
        if (boss.hp <= 0) { defeatBoss(room); break; }
        if (!boss.enraged && boss.hp <= boss.max / 2) {
          boss.enraged = true;
          fx(w, 'msg', 0, 0, { text: 'O Capitão Crateron ficou BRAVO! 😡 Cuidado!' });
        }
        room.markDirty();
      }
    }
  }
  w.bolts = w.bolts.filter((b) => b.life > 0);

  for (const r of w.rocks) {
    r.vy += Physics.MOON.gravity * dt;
    r.x += r.vx * dt; r.y += r.vy * dt; r.life -= dt;
    if (Physics.isSolid(w.level, Math.floor(r.x / TILE), Math.floor(r.y / TILE))) { r.life = 0; fx(w, 'dust', r.x, r.y); }
  }
  w.rocks = w.rocks.filter((r) => r.life > 0 && r.y < w.level.pxH + 50);
}

function stepPlayers(room) {
  const w = room.world;
  let podCount = 0, active = 0;

  for (const p of room.players.values()) {
    const d = p.data;
    if (!p.connected) {
      if (d.answering) { // caiu no meio da pergunta: solta o lixo
        const t = w.trash.find((x) => x.id === d.answering.trashId);
        if (t) t.lockedBy = null;
        d.answering = null;
      }
      continue;
    }
    active++;
    if (d.inPod) { podCount++; continue; }
    if (d.x == null) continue;

    if (d.dead) {
      if (w.time >= d.respawnAt) {
        Object.assign(d, { dead: false, hearts: room.rules.hearts, invulnUntil: w.time + 2 });
        spawnPlayer(room, p);
        sendTo(room, p, { type: 'revived', hearts: d.hearts });
        room.markDirty();
      }
      continue;
    }

    const box = { x: d.x + 3, y: d.y + 3, w: PW - 6, h: PH - 4 };

    // Caiu numa cratera
    if (d.y > w.level.pxH + 40) {
      damage(room, p, null);
      if (!d.dead) spawnPlayer(room, p);
      continue;
    }

    for (const m of w.monsters) {
      if (m.alive && w.time >= m.frozenUntil && overlap(box, m)) { damage(room, p, center(m, m.w, m.h)); break; }
    }
    for (const r of w.rocks) {
      if (overlap(box, { x: r.x - 6, y: r.y - 6, w: 12, h: 12 })) { r.life = 0; damage(room, p, r); break; }
    }

    // Bandeiras: a mais distante alcançada vira o novo ponto de volta
    for (let i = w.checkpoint + 1; i < w.checkpoints.length; i++) {
      const cp = w.checkpoints[i];
      if (Math.abs(d.x - cp.x) < 40 && Math.abs(d.y - cp.ty * TILE) < 100) {
        w.checkpoint = i;
        fx(w, 'flag', cp.x + 16, cp.ty * TILE, { text: `${p.name} alcançou a bandeira ${i}! 🚩` });
        room.markDirty();
      }
    }

    // Chefão, ondas de choque e combustível
    const boss = w.boss;
    if (boss?.alive && boss.state !== 'sleep' && overlap(box, { x: boss.x + 10, y: boss.y + 12, w: boss.w - 20, h: boss.h - 12 })) damage(room, p, center(boss, boss.w, boss.h));
    for (const wv of w.waves) if (overlap(box, wv)) { damage(room, p, { x: wv.x - wv.dir * 50, y: wv.y }); break; }
    if (w.fuel && !w.transitionAt && !w.victory && overlap(box, w.fuel)) {
      p.score += 20;
      fx(w, 'collect', w.fuel.x + 16, w.fuel.y + 16, { text: `${p.name} pegou o COMBUSTÍVEL! ⛽🎉` });
      w.fuel = null;
      finishLevel(room);
    }

    // Cápsula de fuga
    if (w.exit && overlap(box, w.exit)) {
      d.inPod = true;
      p.score += 5;
      podCount++;
      if (w.exitDeadline == null) {
        w.exitDeadline = w.time + EXIT_WAIT;
        fx(w, 'msg', 0, 0, { text: `${p.name} chegou na cápsula! Todos para lá em ${EXIT_WAIT}s! 🚀` });
      }
      sendTo(room, p, { type: 'inPod' });
      room.markDirty();
    }
  }

  if (w.exitDeadline != null && !w.transitionAt && (podCount >= active || w.time >= w.exitDeadline)) {
    w.exitDeadline = null;
    finishLevel(room);
  }
}

// ------------------------------------------------------------------
// Fim de fase: vai para a próxima ou termina a aventura

function finishLevel(room) {
  const w = room.world;
  if (w.levelIndex + 1 < LEVELS.length) {
    w.transitionAt = w.time + PHASE_BREAK;
    const next = LEVELS[w.levelIndex + 1];
    fx(w, 'msg', 0, 0, { text: `🎉 Fase concluída! Próxima: ${next.title}` });
    if (next.type === 'space') fx(w, 'msg', 0, 0, { text: `🔧 Construímos o foguete com ${w.trashCollected} lixos reciclados! ♻️🚀` });
  } else {
    w.victory = true;
    room.end('victory');
  }
  room.markDirty();
}

function nextLevel(room) {
  const old = room.world;
  room.world = createWorld(room, old.levelIndex + 1, old);
  let i = 0;
  for (const p of room.players.values()) {
    p.data = freshPlayerData(room);
    if (p.connected) spawnPlayer(room, p, i++);
  }
  room.markDirty();
}

// ------------------------------------------------------------------
// Capitão Crateron

function defeatBoss(room) {
  const w = room.world;
  const b = w.boss;
  b.alive = false;
  for (const m of w.monsters) if (m.k === 'd') m.alive = false;
  w.rocks = []; w.waves = [];
  for (const p of room.players.values()) if (p.connected) p.score += 10;
  fx(w, 'boom', b.x + b.w / 2, b.y + b.h / 2);
  fx(w, 'msg', 0, 0, { text: 'O Capitão Crateron foi derrotado! Peguem o combustível! ⛽' });
  w.fuel = { x: b.x + b.w / 2 - 16, y: b.y + b.h - 40, w: 32, h: 40 };
  room.markDirty();
}

function stepBoss(room, dt) {
  const w = room.world;
  const b = w.boss;
  if (!b?.alive) return;
  const lv = w.level;
  const bc = center(b, b.w, b.h);
  const players = [...room.players.values()].filter((p) => p.connected && p.data.x != null && !p.data.dead);
  const target = players.map((p) => center(p.data, PW, PH)).sort((a, c) => dist2(a, bc) - dist2(c, bc))[0];

  if (b.state === 'sleep') {
    if (target && Math.abs(target.x - bc.x) < BOSS.wakeDist) {
      b.state = 'roar'; b.t = 1.6;
      fx(w, 'msg', 0, 0, { text: '☠️ O Capitão Crateron acordou! Usem o laser! ⚡' });
      room.markDirty();
    }
    return;
  }
  if (w.time < b.frozenUntil) return;

  const pause = b.bl.pause * (b.enraged ? 0.65 : 1);
  const speed = 65 * b.bl.speed * (b.enraged ? 1.4 : 1);
  b.t -= dt;
  const go = (state, t) => { b.state = state; b.t = t; };

  switch (b.state) {
    case 'roar':
      b.vx = 0;
      if (b.t <= 0) go('walk', 2 * pause);
      break;
    case 'walk':
      if (target) { b.dir = Math.sign(target.x - bc.x) || b.dir; b.vx = b.dir * speed; }
      if (b.t <= 0) {
        const drones = w.monsters.filter((m) => m.alive && m.k === 'd').length;
        const options = ['rocks', 'rocks', 'jump', 'jump'];
        if (drones < 3) options.push('summon');
        const pick = rnd(options);
        if (pick === 'rocks') go('windup', 0.7 * pause);
        else if (pick === 'jump') go('crouch', 0.6 * pause);
        else go('summon', 0.9 * pause);
      }
      break;
    case 'windup': // levanta as garras e joga pedras
      b.vx = 0;
      if (b.t <= 0) {
        const n = b.enraged ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const dx = (target ? target.x - bc.x : b.dir * 200) + (i - (n - 1) / 2) * 70;
          w.rocks.push({ x: bc.x, y: b.y + 10, vx: Math.max(-300, Math.min(300, dx / 1.2)), vy: -330 - Math.random() * 40, life: 4 });
        }
        go('walk', 1.8 * pause);
      }
      break;
    case 'crouch': // se abaixa e PULA
      b.vx = 0;
      if (b.t <= 0) {
        b.vy = -520;
        b.vx = target ? Math.max(-260, Math.min(260, (target.x - bc.x) / 1.4)) : 0;
        b.air = 0;
        go('jump', 3);
      }
      break;
    case 'jump':
      b.air += dt;
      if (b.onGround && b.air > 0.2) {
        // Caiu: onda de choque para os dois lados (pule para escapar!)
        const gy = b.y + b.h;
        for (const dir of [-1, 1]) w.waves.push({ x: bc.x - 15, y: gy - 26, w: 30, h: 26, dir, life: 1.8 });
        fx(w, 'boom', bc.x, gy - 10);
        go('walk', 1.6 * pause);
      }
      break;
    case 'summon': // chama drones piratas
      b.vx = 0;
      if (b.t <= 0) {
        for (const off of [-180, 180]) {
          const m = makeMonster(w, 'd', Math.max(64, Math.min(lv.pxW - 96, bc.x + off)), 11 * TILE);
          w.monsters.push(m);
          fx(w, 'pop', m.x + 15, m.y + 10);
        }
        go('walk', 1.6 * pause);
      }
      break;
  }

  b.vy = Math.min(600, b.vy + Physics.MOON.gravity * dt);
  Physics.moveBody(lv, b, dt);

  // Ondas de choque andam pelo chão até bater numa parede ou chegar num buraco
  for (const wv of w.waves) {
    wv.x += wv.dir * 330 * dt;
    wv.life -= dt;
    const frontX = wv.dir > 0 ? wv.x + wv.w : wv.x;
    const ty = Math.floor((wv.y + wv.h / 2) / TILE);
    if (Physics.isSolid(lv, Math.floor(frontX / TILE), ty) || !Physics.isSolid(lv, Math.floor((wv.x + wv.w / 2) / TILE), ty + 1)) wv.life = 0;
  }
  w.waves = w.waves.filter((wv) => wv.life > 0);
}

function snapshot(room) {
  const w = room.world;
  const r = Math.round;
  return {
    t: r(w.time * 1000),
    pl: [...room.players.values()].filter((p) => p.data.x != null).map((p) => {
      const d = p.data;
      return {
        id: p.id, n: p.name, x: r(d.x), y: r(d.y), vx: r(d.vx), f: d.f, a: d.a,
        c: p.extra?.color, acc: p.extra?.acc, ab: p.extra?.ability, h: d.hearts,
        dd: d.dead ? 1 : 0, sh: w.time < d.shieldUntil ? 1 : 0, q: d.answering ? 1 : 0,
        iv: w.time < d.invulnUntil ? 1 : 0, pod: d.inPod ? 1 : 0, off: p.connected ? 0 : 1,
      };
    }),
    m: w.monsters.filter((m) => m.alive).map((m) => ({ id: m.id, k: m.k, x: r(m.x), y: r(m.y), f: m.dir, fz: w.time < m.frozenUntil ? 1 : 0 })),
    b: w.bolts.map((b) => [r(b.x), r(b.y), r(b.vx), r(b.vy)]),
    r: w.rocks.map((x) => [r(x.x), r(x.y)]),
    tr: w.trash.map((t) => ({ id: t.id, k: t.k, x: Math.round((t.spot || t).x), y: Math.round((t.spot || t).y), l: t.lockedBy ? 1 : 0 })),
    ...(w.space ? Space.snapshot(w) : {}),
    bo: w.boss ? { x: r(w.boss.x), y: r(w.boss.y), f: w.boss.dir, hp: w.boss.hp, max: w.boss.max, st: w.boss.alive ? w.boss.state : 'dead', en: w.boss.enraged ? 1 : 0, fz: w.time < w.boss.frozenUntil ? 1 : 0 } : null,
    sw: w.waves.map((v) => [r(v.x), r(v.y), v.dir]),
    fu: w.fuel ? [r(w.fuel.x), r(w.fuel.y)] : null,
    g: summary(room),
    fx: w.fx,
  };
}

function summary(room) {
  const w = room.world;
  if (!w) return null;
  return {
    lv: w.levelIndex, lvs: LEVELS.length,
    prog: w.space ? Math.round((100 * w.space.scroll) / w.space.length) : null,
    level: w.levelDef.title,
    next: w.transitionAt != null ? LEVELS[w.levelIndex + 1]?.title : null,
    nextIn: w.transitionAt != null ? Math.max(0, Math.ceil(w.transitionAt - w.time)) : null,
    hp: w.groupHearts, max: w.groupMax,
    trash: w.trashCollected, total: w.trashTotal,
    cp: w.checkpoint, cps: w.checkpoints.length - 1,
    exitLeft: w.exitDeadline != null ? Math.max(0, Math.ceil(w.exitDeadline - w.time)) : null,
  };
}

// ------------------------------------------------------------------

module.exports = {
  name: 'Fuga da Lua 🌕',
  SKINS,

  ruleDefaults: { durationSeconds: 0, countdownSeconds: 3 },
  rules: [
    { key: 'hearts', label: 'Corações de cada jogador', type: 'number', default: 3, min: 1, max: 10 },
    { key: 'groupHearts', label: 'Vida do grupo', type: 'number', default: 20, min: 3, max: 200 },
    { key: 'trashCount', label: 'Quantidade de lixo espacial na fase', type: 'number', default: 12, min: 1, max: parsed.marks.T.length - 2 },
    {
      key: 'quizLevel', label: 'Perguntas', type: 'select', default: 'misturado',
      options: [{ value: 'facil', label: 'Fáceis' }, { value: 'misturado', label: 'Misturadas' }, { value: 'medio', label: 'Médias' }],
    },
    {
      key: 'startPhase', label: 'Começar na fase', type: 'select', default: '1',
      options: LEVELS.map((l, i) => ({ value: String(i + 1), label: `${i + 1}. ${l.title}` })),
    },
    {
      key: 'bossLevel', label: 'Força do chefão', type: 'select', default: 'normal',
      options: [{ value: 'facil', label: 'Fácil' }, { value: 'normal', label: 'Normal' }, { value: 'dificil', label: 'Difícil' }],
    },
    {
      key: 'monsterLevel', label: 'Monstros', type: 'select', default: 'normal',
      options: [{ value: 'calmo', label: 'Calmos' }, { value: 'normal', label: 'Normais' }, { value: 'agitado', label: 'Agitados' }],
    },
  ],

  // Skin e habilidade que o jogador escolheu ao entrar
  validateExtra(extra = {}, previous = {}) {
    return {
      color: SKINS.colors.includes(extra.color) ? extra.color : previous.color || rnd(SKINS.colors),
      acc: SKINS.accessories.some((a) => a.id === extra.acc) ? extra.acc : previous.acc || 'nada',
      ability: ABILITY[extra.ability] ? extra.ability : previous.ability || 'jato',
    };
  },

  LEVELS,

  onStart(room) {
    const idx = Math.max(0, Math.min(LEVELS.length - 1, Number(room.rules.startPhase) - 1 || 0));
    room.world = createWorld(room, idx);
    let i = 0;
    for (const p of room.players.values()) {
      p.data = freshPlayerData(room);
      spawnPlayer(room, p, i++);
    }
  },

  onPlayerJoin(room, p) {
    p.data = freshPlayerData(room);
    spawnPlayer(room, p);
  },

  onInput: handleInput,

  onTick(room, dtMs) {
    const w = room.world;
    if (!w) return;
    const dt = dtMs / 1000;
    w.time += dt;
    if (w.transitionAt != null) {
      // Tela de "Fase concluída": o mundo espera e depois troca de fase
      if (w.time >= w.transitionAt) nextLevel(room);
    } else if (w.space) {
      if (Space.step(room, dt) === 'done') finishLevel(room);
    } else {
      stepMonsters(room, dt);
      stepBoss(room, dt);
      stepShots(room, dt);
      stepPlayers(room);
    }
    if (room.world !== w) return; // trocou de fase neste quadro

    const snap = snapshot(room);
    w.fx = [];
    room.io.to('players').to('screens').to('hosts').emit('world', snap);
  },

  publicState(room) {
    return summary(room);
  },

  result(room) {
    const w = room.world;
    if (!w) return {};
    return {
      title: w.victory ? (w.levelDef.victoryTitle || 'Vitória! 🎉') : `Fim de jogo! (fase ${w.levelIndex + 1}: ${w.levelDef.title})`,
      trash: w.trashCollected, trashTotal: w.trashTotal,
    };
  },
};
