// Física e mapa, usados IGUAIS no servidor (Node) e nos aparelhos (navegador).
// Unidades: pixels e segundos. Cada bloco do mapa tem TILE x TILE pixels.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Physics = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const TILE = 32;

  // Gravidade da lua (~1/6 da Terra): pulos altos e quedas lentas.
  const MOON = {
    gravity: 600,      // px/s²
    jumpSpeed: 440,    // px/s  -> pulo de ~5 blocos
    runSpeed: 200,     // px/s
    accel: 1400,       // aceleração no chão
    airAccel: 900,     // controle no ar
    maxFall: 520,
    jumpCut: 0.45,     // soltar o pulo cedo = pulo mais baixo
  };

  // Legenda do mapa
  const SOLID = new Set(['#', '=']);   // rocha lunar, casco do navio
  const ONE_WAY = '-';                 // plataforma flutuante (dá para subir por baixo)

  function parseLevel(rows) {
    const h = rows.length;
    const w = Math.max(...rows.map((r) => r.length));
    const grid = rows.map((r) => r.padEnd(w, ' ').split(''));
    const marks = { P: [], F: [], T: [], c: [], d: [], p: [], E: [], B: [], K: [] };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = grid[y][x];
        if (marks[ch]) { marks[ch].push({ tx: x, ty: y, x: x * TILE, y: y * TILE }); grid[y][x] = ' '; }
      }
    }
    return { w, h, grid, pxW: w * TILE, pxH: h * TILE, marks };
  }

  function tileAt(level, tx, ty) {
    if (tx < 0 || tx >= level.w) return '#'; // bordas laterais são paredes
    if (ty < 0 || ty >= level.h) return ' ';  // em cima: céu; embaixo: cratera sem fundo
    return level.grid[ty][tx];
  }
  const isSolid = (level, tx, ty) => SOLID.has(tileAt(level, tx, ty));

  // Algum bloco sólido dentro do retângulo?
  function rectSolid(level, x, y, w, h) {
    const x0 = Math.floor(x / TILE), x1 = Math.floor((x + w - 0.01) / TILE);
    const y0 = Math.floor(y / TILE), y1 = Math.floor((y + h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isSolid(level, tx, ty)) return true;
    return false;
  }

  // Move um corpo {x,y,w,h,vx,vy,onGround} com colisão. Resolve X, depois Y.
  // opts.dropThrough = atravessar plataformas de mão única (segurando "para baixo").
  function moveBody(level, b, dt, opts = {}) {
    b.hitWall = 0;
    // Horizontal
    let nx = b.x + b.vx * dt;
    if (b.vx !== 0 && rectSolid(level, nx, b.y, b.w, b.h)) {
      const step = Math.sign(b.vx);
      if (step > 0) nx = Math.floor((nx + b.w) / TILE) * TILE - b.w - 0.01;
      else nx = (Math.floor(nx / TILE) + 1) * TILE + 0.01;
      if (rectSolid(level, nx, b.y, b.w, b.h)) nx = b.x;
      b.hitWall = step;
      b.vx = 0;
    }
    b.x = nx;

    // Vertical
    const prevBottom = b.y + b.h;
    let ny = b.y + b.vy * dt;
    b.onGround = false;
    if (b.vy > 0) {
      const bottom = ny + b.h;
      const ty = Math.floor((bottom - 0.01) / TILE);
      const x0 = Math.floor(b.x / TILE), x1 = Math.floor((b.x + b.w - 0.01) / TILE);
      let land = false;
      for (let tx = x0; tx <= x1; tx++) {
        const t = tileAt(level, tx, ty);
        if (SOLID.has(t)) land = true;
        else if (t === ONE_WAY && !opts.dropThrough && prevBottom <= ty * TILE + 0.5) land = true;
      }
      if (land) { ny = ty * TILE - b.h; b.vy = 0; b.onGround = true; }
    } else if (b.vy < 0) {
      if (rectSolid(level, b.x, ny, b.w, b.h)) {
        ny = (Math.floor(ny / TILE) + 1) * TILE + 0.01;
        b.vy = 0;
      }
    }
    b.y = ny;
    return b;
  }

  // Um passo do astronauta controlado pelo jogador.
  // input: { left, right, down, jump (segurando), jumpPressed (acabou de apertar) }
  function stepPlayer(level, b, input, dt, P = MOON) {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const target = dir * P.runSpeed;
    const a = b.onGround ? P.accel : P.airAccel;
    if (b.vx < target) b.vx = Math.min(target, b.vx + a * dt);
    else if (b.vx > target) b.vx = Math.max(target, b.vx - a * dt);
    if (dir) b.facing = dir;

    // "Tempo de coiote": dá para pular um instante depois de sair da beirada
    b.coyote = b.onGround ? 0.1 : Math.max(0, (b.coyote || 0) - dt);
    if (input.jumpPressed && b.coyote > 0) { b.vy = -P.jumpSpeed; b.coyote = 0; b.onGround = false; }
    if (!input.jump && b.vy < 0) b.vy *= 1 - P.jumpCut * dt * 10;

    b.vy = Math.min(P.maxFall, b.vy + P.gravity * dt);
    moveBody(level, b, dt, { dropThrough: input.down });
    return b;
  }

  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  return { TILE, MOON, parseLevel, tileAt, isSolid, rectSolid, moveBody, stepPlayer, overlap, ONE_WAY };
});
