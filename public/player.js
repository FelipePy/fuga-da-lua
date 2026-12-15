// Tela do jogador: montar o astronauta, esperar no lobby, jogar e ver o resultado.

const socket = io({ auth: { role: 'player', token: storage('token') } });
watchConnection(socket);

let me = null;      // { id, name, extra } depois de entrar
let state = null;   // estado público da sala
let editing = false;
let skins = null;
const choice = {
  color: storage('color'),
  acc: storage('acc') || 'nada',
  ability: storage('ability') || 'jato',
};

const views = ['vJoin', 'vLobby', 'vGame', 'vEnded'];
function show(id) {
  for (const v of views) $('#' + v).hidden = v !== id;
  document.body.classList.toggle('playing', id === 'vGame');
}

// ---------- montar o astronauta ----------

$('#name').value = storage('name') || '';

fetch('/api/skins').then((r) => r.json()).then((s) => {
  skins = s;
  if (!s.colors.includes(choice.color)) choice.color = s.colors[Math.floor(Math.random() * s.colors.length)];
  $('#colors').innerHTML = s.colors.map((c) => `<button type="button" data-v="${c}" style="background:${c}" aria-label="cor ${c}"></button>`).join('');
  $('#accs').innerHTML = s.accessories.map((a) => `<button type="button" data-v="${a.id}">${esc(a.label)}</button>`).join('');
  $('#abilities').innerHTML = s.abilities.map((a) =>
    `<button type="button" data-v="${a.id}"><span class="ic">${a.icon}</span><span>${esc(a.label)}</span><small>${esc(a.desc)}</small></button>`).join('');
  markChoices();
});

function markChoices() {
  for (const [box, key] of [['#colors', 'color'], ['#accs', 'acc'], ['#abilities', 'ability']]) {
    for (const b of $(box).children) b.setAttribute('aria-pressed', b.dataset.v === choice[key]);
  }
}
for (const [box, key] of [['#colors', 'color'], ['#accs', 'acc'], ['#abilities', 'ability']]) {
  $(box).addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    choice[key] = b.dataset.v;
    markChoices();
  });
}

// Astronauta girando na prévia
(function previewLoop() {
  requestAnimationFrame(previewLoop);
  if ($('#vJoin').hidden) return;
  const cv = $('#preview'), g = cv.getContext('2d');
  const t = performance.now() / 1000;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  g.setTransform(3.4, 0, 0, 3.4, 70 - 11 * 3.4, 40 + Math.sin(t * 2) * 6);
  Render.astronaut(g, 0, 0, choice.color || '#f97316', choice.acc, Math.sin(t * 0.8) >= 0 ? 1 : -1, true, t);
})();

function join(name) {
  socket.emit('join', { name, avatar: '🧑‍🚀', extra: { ...choice } }, (r) => {
    if (r.error) { toast(r.error); storage('joined', null); render(); }
  });
}

$('#joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#name').value.trim();
  if (!name) return;
  storage('name', name);
  for (const k in choice) storage(k, choice[k]);
  editing = false;
  join(name);
});

$('#editSkin').addEventListener('click', () => { editing = true; render(); });
$('#leave').addEventListener('click', () => { socket.emit('leave'); forget(); });

function forget() {
  me = null;
  storage('joined', null);
  storage('token', null);
  socket.auth.token = null;
  render();
}

socket.on('joined', (info) => {
  me = info;
  storage('token', info.token);
  storage('joined', '1');
  socket.auth.token = info.token; // para reconectar como a mesma pessoa
  if (info.extra) Object.assign(choice, info.extra);
  $('#meTag').innerHTML = `<span class="av" style="color:${info.extra?.color}">●</span>${esc(info.name)}`;
  Game.setMe(info);
  render();
});

socket.on('connect', () => {
  // Se o servidor reiniciou e esqueceu a gente, entramos de novo com o mesmo nome.
  setTimeout(() => { if (!me && storage('joined') && storage('name')) join(storage('name')); }, 300);
});

socket.on('kicked', () => { toast('Você saiu da sala.'); forget(); });

// ---------- estado ----------

socket.on('state', (s) => { state = s; Game.setState(s); render(); });

function render() {
  if (!state) return;
  $('#meTag').hidden = !me;
  $('#joinBtn').textContent = me ? 'Salvar ✔' : 'Entrar na nave 🚀';
  keepAwake(['countdown', 'playing', 'paused'].includes(state.status) && !!me);

  if (!me) return show('vJoin');

  switch (state.status) {
    case 'lobby':
      if (editing) return show('vJoin');
      $('#lobbyPlayers').innerHTML = chipsHTML(state.players);
      return show('vLobby');
    case 'countdown':
    case 'playing':
    case 'paused':
      editing = false;
      return show('vGame');
    case 'ended': {
      const res = state.result || {};
      const r = res.ranking || [];
      const pos = r.findIndex((p) => p.id === me.id);
      $('#endTitle').textContent = res.title || (pos === 0 ? 'Você venceu! 🏆' : 'Fim de jogo!');
      $('#endTrash').textContent = res.trashTotal ? `♻️ Lixo coletado para o foguete: ${res.trash} de ${res.trashTotal}` : '';
      $('#ranking').innerHTML = rankingHTML(r, me.id);
      return show('vEnded');
    }
  }
}

Game.setup(socket);
