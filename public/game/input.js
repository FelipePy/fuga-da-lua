// Controles: teclado + mouse no computador, botões na tela no celular.
// Tudo vira o mesmo conjunto de comandos para o jogo.

const Input = (() => {
  const held = { left: false, right: false, down: false, jump: false };
  let jumpQueued = false;
  let shootQueued = null;   // { mouse: {x,y} } ou { auto: true }
  let abilityQueued = false;
  let shootHeld = false;
  let mousePos = null;
  let touchMode = matchMedia('(pointer: coarse)').matches;
  const pad4 = { up: false, down: false }; // direcional do celular: cima/baixo (usado na nave)
  const listeners = [];

  const KEYS = {
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyS: 'down', ArrowDown: 'down', KeyW: 'jump', ArrowUp: 'jump', Space: 'jump',
  };

  function attach(canvas, touchRoot) {
    window.addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      const k = KEYS[e.code];
      if (k) {
        if (k === 'jump' && !held.jump) jumpQueued = true;
        held[k] = true;
        e.preventDefault();
      }
      if ((e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'ShiftLeft') && !e.repeat) abilityQueued = true;
      if (e.code === 'KeyJ' || e.code === 'KeyF') { shootHeld = true; }
    });
    window.addEventListener('keyup', (e) => {
      const k = KEYS[e.code];
      if (k) held[k] = false;
      if (e.code === 'KeyJ' || e.code === 'KeyF') shootHeld = false;
    });
    window.addEventListener('blur', () => { for (const k in held) held[k] = false; shootHeld = false; });

    // Mouse: botão esquerdo = laser na direção do cursor; direito = habilidade
    canvas.addEventListener('mousedown', (e) => {
      mousePos = { x: e.offsetX, y: e.offsetY };
      if (e.button === 0) { shootHeld = 'mouse'; }
      if (e.button === 2) abilityQueued = true;
    });
    canvas.addEventListener('mousemove', (e) => { mousePos = { x: e.offsetX, y: e.offsetY }; });
    window.addEventListener('mouseup', (e) => { if (e.button === 0 && shootHeld === 'mouse') shootHeld = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Botões de toque
    for (const btn of touchRoot.querySelectorAll('[data-btn]')) {
      const name = btn.dataset.btn;
      const pointers = new Set();
      const update = () => {
        const on = pointers.size > 0;
        btn.classList.toggle('on', on);
        if (name === 'jump') { if (on && !held.jump) jumpQueued = true; held.jump = on; }
        else if (name === 'shoot') shootHeld = on ? 'auto' : false;
        else if (name === 'ability') { if (on) abilityQueued = true; }
      };
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); pointers.add(e.pointerId); update(); });
      const up = (e) => { pointers.delete(e.pointerId); update(); };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    }

    // Direcional: metade esquerda = ←, metade direita = →, dá para arrastar o dedo
    const pad = touchRoot.querySelector('[data-pad]');
    if (pad) {
      const pointers = new Map();
      const update = () => {
        held.left = held.right = false;
        pad4.up = pad4.down = false;
        const r = pad.getBoundingClientRect();
        for (const [x, y] of pointers.values()) {
          const dx = (x - (r.left + r.width / 2)) / (r.width / 2), dy = (y - (r.top + r.height / 2)) / (r.height / 2);
          if (dx < -0.25) held.left = true; else if (dx > 0.25) held.right = true;
          if (dy < -0.45) pad4.up = true; else if (dy > 0.45) pad4.down = true;
        }
        pad.dataset.dir = held.left ? 'left' : held.right ? 'right' : '';
      };
      pad.addEventListener('pointerdown', (e) => { e.preventDefault(); pad.setPointerCapture?.(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); update(); });
      pad.addEventListener('pointermove', (e) => { if (pointers.has(e.pointerId)) { pointers.set(e.pointerId, [e.clientX, e.clientY]); update(); } });
      const up = (e) => { pointers.delete(e.pointerId); update(); };
      pad.addEventListener('pointerup', up);
      pad.addEventListener('pointercancel', up);
      pad.addEventListener('lostpointercapture', up);
    }

    window.addEventListener('touchstart', () => { if (!touchMode) { touchMode = true; listeners.forEach((f) => f()); } }, { passive: true });
  }

  // Lê e "consome" os comandos de um quadro
  function frame() {
    const f = {
      ...held,
      up: held.jump || pad4.up,
      down4: held.down || pad4.down,
      jumpPressed: jumpQueued,
      ability: abilityQueued,
      shoot: shootHeld ? (shootHeld === 'mouse' ? { mouse: mousePos } : { auto: true }) : null,
    };
    jumpQueued = false;
    abilityQueued = false;
    return f;
  }

  function reset() { for (const k in held) held[k] = false; shootHeld = false; jumpQueued = abilityQueued = false; }

  return {
    attach, frame, reset,
    get touchMode() { return touchMode; },
    onTouchMode(f) { listeners.push(f); },
  };
})();
