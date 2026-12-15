// Testes da física lunar e do mapa da fase.   node scripts/test-physics.js

const assert = require('assert');
const P = require('../shared/physics');
const LEVEL = require('../server/levels/moon-escape');

const { TILE } = P;
const flat = P.parseLevel(['          ', '          ', '          ', '          ', '          ', '          ', '    --    ', '          ', '##########']);

// Pulo da lua: ~5 blocos de altura, demora mais de 1 s no ar
{
  const b = { x: 40, y: 8 * TILE - 30, w: 22, h: 30, vx: 0, vy: 0, onGround: true };
  const startY = b.y;
  let minY = b.y, t = 0, jumped = false;
  for (let i = 0; i < 400; i++) {
    P.stepPlayer(flat, b, { jump: true, jumpPressed: !jumped }, 1 / 60);
    jumped = true; t += 1 / 60;
    minY = Math.min(minY, b.y);
    if (i > 5 && b.onGround) break;
  }
  const height = (startY - minY) / TILE;
  assert(height > 4.5 && height < 5.6, `altura do pulo ${height.toFixed(2)} blocos`);
  assert(t > 1.2, `tempo no ar ${t.toFixed(2)}s`);
  console.log(`✔ pulo lunar: ${height.toFixed(1)} blocos de altura, ${t.toFixed(1)}s no ar`);
}

// Plataforma de mão única: passa por baixo, fica em cima
{
  const b = { x: 4 * TILE + 4, y: 8 * TILE - 30, w: 22, h: 30, vx: 0, vy: 0, onGround: true };
  let jumped = false, landedOnPlatform = false;
  for (let i = 0; i < 300; i++) {
    P.stepPlayer(flat, b, { jump: true, jumpPressed: !jumped }, 1 / 60);
    jumped = true;
    if (b.onGround && Math.abs(b.y + b.h - 6 * TILE) < 1) { landedOnPlatform = true; break; }
  }
  assert(landedOnPlatform, 'subiu na plataforma por baixo e ficou em cima');
  for (let i = 0; i < 60; i++) P.stepPlayer(flat, b, { down: true }, 1 / 60);
  assert(b.y + b.h > 6 * TILE + 5, 'segurando ↓ desce da plataforma');
  console.log('✔ plataforma flutuante (sobe por baixo, desce com ↓)');
}

// Parede não deixa atravessar
{
  const wall = P.parseLevel(['     #', '     #', '######']);
  const b = { x: 10, y: 2 * TILE - 30, w: 22, h: 30, vx: 0, vy: 0 };
  for (let i = 0; i < 120; i++) P.stepPlayer(wall, b, { right: true }, 1 / 60);
  assert(b.x + b.w <= 5 * TILE, `parou na parede (x=${b.x.toFixed(1)})`);
  console.log('✔ parede segura o astronauta');
}

// Mapa da fase
{
  for (const [i, c] of LEVEL.chunks.entries()) {
    assert.equal(c.length, 22, `trecho ${i + 1} tem 22 linhas`);
    c.forEach((r, y) => assert(r.length <= LEVEL.CHUNK_W, `trecho ${i + 1}, linha ${y} passa de ${LEVEL.CHUNK_W} colunas`));
  }
  const lv = P.parseLevel(LEVEL.rows);
  const m = lv.marks;
  assert.equal(m.P.length >= 1, true, 'tem ponto de partida');
  assert.equal(m.E.length, 1, 'tem uma cápsula de fuga');
  for (const k of ['P', 'F', 'c', 'p', 'E']) {
    for (const s of m[k]) assert(P.tileAt(lv, s.tx, s.ty + 1) !== ' ', `${k} em (${s.tx},${s.ty}) precisa de chão logo abaixo`);
  }
  for (const s of m.T) {
    let ground = false;
    for (let d = 1; d <= 5; d++) if (P.tileAt(lv, s.tx, s.ty + d) !== ' ') ground = true;
    assert(ground, `lixo em (${s.tx},${s.ty}) longe demais do chão`);
  }
  console.log(`✔ mapa: ${lv.w}x${lv.h} blocos, ${m.F.length} bandeiras, ${m.T.length} lugares de lixo, ${m.c.length + m.d.length + m.p.length} monstros`);
}

console.log('Física e mapa OK 🌕');
