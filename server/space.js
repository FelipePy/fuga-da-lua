// FASE DA NAVE: a tela anda sozinha rumo à Terra; cada jogador pilota sua nave.
// Meteoros, asteroides e lixo espacial perigoso aparecem pela direita.
// Lixo brilhante (verde) é coletável com pergunta, como nas outras fases.

const SHIP_W = 34, SHIP_H = 18;

const OBSTACLES = {
  meteoro: { hp: 1, r: [12, 16], vx: [-330, -220], vy: 90, points: 1, dmgR: 0.85 },
  lixo: { hp: 2, r: [16, 22], vx: [-170, -110], vy: 40, points: 2, dmgR: 0.8 },
  asteroide: { hp: 5, r: [30, 44], vx: [-90, -50], vy: 20, points: 4, dmgR: 0.85 },
};
const WEIGHTS = [['meteoro', 0.45], ['lixo', 0.3], ['asteroide', 0.25]];
const TRASH_KINDS = ['lata', 'garrafa', 'satelite', 'parafuso', 'caixa', 'saco'];

const between = (a, b) => a + Math.random() * (b - a);
function pickType() {
  let r = Math.random();
  for (const [k, w] of WEIGHTS) { if ((r -= w) <= 0) return k; }
  return 'meteoro';
}

module.exports = function makeSpace({ fx, damage, sendTo, MONSTER_LEVEL }) {
  function setup(w, room) {
    const def = w.levelDef;
    w.space = {
      scroll: 0, speed: def.speed, length: def.length, view: def.view,
      obstacles: [], spawnIn: 2, nextObsId: 1,
      trashPlanned: Math.max(1, Math.min(room.rules.trashCount, 8)), trashSpawned: 0, trashIn: 6,
      density: (MONSTER_LEVEL[room.rules.monsterLevel] || MONSTER_LEVEL.normal).speed,
    };
    w.trashTotal += w.space.trashPlanned;
    w.trash = [];
  }

  function spawnPlayer(room, p, idx) {
    const s = room.world.space;
    const x = s.scroll + 120 + (idx % 3) * 40;
    const y = 90 + ((idx * 70) % (s.view.h - 180));
    Object.assign(p.data, { x, y, vx: 0, vy: 0 });
    sendTo(room, p, { type: 'teleport', x, y, lv: room.world.levelIndex });
  }

  // Mantém a nave dentro da tela que anda
  function clamp(w, d) {
    const s = w.space;
    d.x = Math.max(s.scroll, Math.min(s.scroll + s.view.w - SHIP_W, d.x));
    d.y = Math.max(0, Math.min(s.view.h - SHIP_H, d.y));
  }

  function trashPos(t) { return { x: t.x, y: t.y }; }

  function moveTrash(w, t) { // errou: o lixo vai lá para frente, em outra altura
    const s = w.space;
    t.x = s.scroll + s.view.w + between(150, 500);
    t.y = between(40, s.view.h - 70);
  }

  function step(room, dt) {
    const w = room.world;
    const s = w.space;
    s.scroll = Math.min(s.length, s.scroll + s.speed * dt);
    const progress = s.scroll / s.length;
    const nPlayers = [...room.players.values()].filter((p) => p.connected).length || 1;

    // Novos obstáculos (vai ficando mais difícil)
    s.spawnIn -= dt;
    if (s.spawnIn <= 0 && progress < 0.97) {
      const mul = s.density * (0.55 + progress * 0.9) * (1 + 0.1 * (nPlayers - 1));
      s.spawnIn = between(0.45, 1.0) / mul;
      const k = pickType(), def = OBSTACLES[k];
      const r = between(def.r[0], def.r[1]);
      s.obstacles.push({
        id: s.nextObsId++, k, r, hp: def.hp,
        x: s.scroll + s.view.w + r + 20, y: between(r, s.view.h - r),
        vx: between(def.vx[0], def.vx[1]) * (0.8 + s.density * 0.2), vy: between(-def.vy, def.vy),
        rot: Math.random() * 6, spin: between(-2, 2),
      });
    }
    for (const o of s.obstacles) {
      o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.spin * dt;
      if (o.y < o.r || o.y > s.view.h - o.r) o.vy = -o.vy;
    }
    s.obstacles = s.obstacles.filter((o) => o.hp > 0 && o.x > s.scroll - 120);

    // Lixo coletável (com pergunta)
    s.trashIn -= dt;
    if (s.trashIn <= 0 && s.trashSpawned < s.trashPlanned && progress < 0.9) {
      s.trashIn = between(7, 11);
      s.trashSpawned++;
      w.trash.push({ id: 100 + s.trashSpawned, k: TRASH_KINDS[s.trashSpawned % TRASH_KINDS.length], x: s.scroll + s.view.w + 40, y: between(40, s.view.h - 70), lockedBy: null });
    }
    for (const t of w.trash) {
      if (!t.lockedBy) t.x -= 25 * dt;
      if (t.x < s.scroll - 60) moveTrash(w, t); // passou direto: volta lá na frente
    }

    // Laser
    for (const b of w.bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      for (const o of s.obstacles) {
        if (b.life <= 0 || o.hp <= 0) continue;
        if ((b.x - o.x) ** 2 + (b.y - o.y) ** 2 < (o.r + 5) ** 2) {
          b.life = 0;
          o.hp--;
          fx(w, 'hit', b.x, b.y);
          if (o.hp <= 0) {
            b.owner.score += OBSTACLES[o.k].points;
            fx(w, o.k === 'meteoro' ? 'pop' : 'boom', o.x, o.y);
          }
        }
      }
    }
    w.bolts = w.bolts.filter((b) => b.life > 0 && b.x < s.scroll + s.view.w + 100);

    // Naves
    for (const p of room.players.values()) {
      const d = p.data;
      if (!p.connected) {
        if (d.answering) { const t = w.trash.find((x) => x.id === d.answering.trashId); if (t) t.lockedBy = null; d.answering = null; }
        continue;
      }
      if (d.x == null) continue;
      if (d.dead) {
        if (w.time >= d.respawnAt) {
          Object.assign(d, { dead: false, hearts: room.rules.hearts, invulnUntil: w.time + 2.5 });
          spawnPlayer(room, p, Math.floor(Math.random() * 6));
          sendTo(room, p, { type: 'revived', hearts: d.hearts });
          room.markDirty();
        }
        continue;
      }
      if (d.answering) { d.x += s.speed * dt; clamp(w, d); continue; } // a nave segue sozinha enquanto responde
      clamp(w, d);
      const cx = d.x + SHIP_W / 2, cy = d.y + SHIP_H / 2;
      for (const o of s.obstacles) {
        const rr = o.r * OBSTACLES[o.k].dmgR;
        const nx = Math.max(d.x + 4, Math.min(o.x, d.x + SHIP_W - 4)), ny = Math.max(d.y + 3, Math.min(o.y, d.y + SHIP_H - 3));
        if ((nx - o.x) ** 2 + (ny - o.y) ** 2 < rr * rr) {
          damage(room, p, { x: o.x, y: o.y });
          if (o.k === 'meteoro') { o.hp = 0; fx(w, 'pop', o.x, o.y); }
          break;
        }
      }
      void cx; void cy;
    }

    if (s.scroll >= s.length && !w.transitionAt && !w.victory) return 'done';
    return null;
  }

  function wipeClear(w) { w.space.obstacles = []; }

  function snapshot(w) {
    const s = w.space, r = Math.round;
    return {
      sc: r(s.scroll), spd: s.speed, prog: Math.min(1, s.scroll / s.length),
      ob: s.obstacles.map((o) => [r(o.x), r(o.y), r(o.r), o.k, Math.round(o.rot * 100) / 100, o.id]),
    };
  }

  return { setup, spawnPlayer, clamp, trashPos, moveTrash, step, snapshot, wipeClear, SHIP_W, SHIP_H };
};
