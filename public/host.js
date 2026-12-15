// Painel do host: controla a partida, as regras e os jogadores.

const key = new URLSearchParams(location.search).get('key');
const socket = io({ auth: { role: 'host', key } });
watchConnection(socket);
socket.on('denied', () => { document.body.innerHTML = '<h2 class="center">🔒 Chave do host inválida.</h2>'; });

let state = null;

function send(cmd, arg) {
  socket.emit(cmd, arg, (r) => r?.error && toast(r.error));
}

$('#bStart').onclick = () => send('host:start');
$('#bPause').onclick = () => send('host:pause');
$('#bResume').onclick = () => send('host:resume');
$('#bEnd').onclick = () => confirm('Encerrar a partida agora?') && send('host:end');
$('#bLobby').onclick = () => send('host:lobby');
$('#bLock').onclick = () => send('host:lock', !state.locked);

$('#players').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-kick]');
  if (b && confirm(`Tirar ${b.dataset.name} da sala?`)) send('host:kick', b.dataset.kick);
});

socket.on('state', (s) => {
  const first = !state;
  const rulesChanged = !state || JSON.stringify(state.rules) !== JSON.stringify(s.rules) || state.status !== s.status;
  state = s;
  render(rulesChanged || first);
});

function render(redrawRules) {
  const s = state;
  const st = s.status;
  document.title = `Host · ${STATUS_LABEL[st]}`;
  $('#gameName').textContent = s.gameName;
  $('#status').textContent = STATUS_LABEL[st];
  $('#status').className = `badge ${st}`;
  $('#clock').textContent = st === 'countdown' ? s.countdown : s.remaining != null ? fmtTime(s.remaining) : fmtTime(s.elapsed);

  const idle = st === 'lobby' || st === 'ended';
  $('#bStart').hidden = !idle;
  $('#bStart').textContent = st === 'ended' ? '🔁 Jogar de novo' : '▶️ Começar';
  $('#bPause').hidden = !(st === 'playing' || st === 'countdown');
  $('#bResume').hidden = st !== 'paused';
  $('#bEnd').hidden = idle;
  $('#bLobby').hidden = !(st === 'ended' || st === 'paused');
  $('#bLock').textContent = s.locked ? '🔒 Sala trancada' : '🔓 Sala aberta';

  // Jogadores (ordenados por pontos durante/depois do jogo)
  const list = [...s.players];
  if (!idle || st === 'ended') list.sort((a, b) => b.score - a.score);
  $('#pCount').textContent = s.players.filter((p) => p.connected).length;
  $('#noPlayers').hidden = s.players.length > 0;
  $('#players').innerHTML = list.map((p) => `
    <li style="${p.connected ? '' : 'opacity:.45'}">
      <span style="font-size:1.6rem">${p.avatar}</span>
      <span class="name" style="color:${p.color}">${esc(p.name)}${p.connected ? '' : ' (saiu)'}</span>
      <strong>${p.score} pts</strong>
      <button class="secondary small" data-kick="${p.id}" data-name="${esc(p.name)}" title="Tirar da sala">✖</button>
    </li>`).join('');

  if (redrawRules) renderRules(idle);
  $('#debug').textContent = JSON.stringify(s.game, null, 2);
}

// Formulário de regras gerado a partir da lista definida no servidor (room.js + game.js)
function renderRules(editable) {
  $('#rulesLocked').hidden = editable;
  $('#rules').innerHTML = state.rulesSchema.map((r) => {
    const v = state.rules[r.key];
    const dis = editable ? '' : 'disabled';
    if (r.type === 'boolean') {
      return `<label class="rule bool"><input type="checkbox" name="${r.key}" ${v ? 'checked' : ''} ${dis}><span>${esc(r.label)}</span></label>`;
    }
    let input;
    if (r.type === 'select') {
      input = `<select name="${r.key}" ${dis}>${r.options.map((o) => `<option value="${esc(o.value)}" ${o.value === v ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
    } else if (r.type === 'number') {
      input = `<input type="number" inputmode="numeric" name="${r.key}" value="${v}" min="${r.min ?? ''}" max="${r.max ?? ''}" ${dis}>`;
    } else {
      input = `<input name="${r.key}" value="${esc(v)}" ${dis}>`;
    }
    return `<label class="rule"><span>${esc(r.label)}</span>${input}</label>`;
  }).join('');
}

$('#rules').addEventListener('change', (e) => {
  const el = e.target;
  const value = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
  send('host:rules', { [el.name]: value });
});

// ---------- links e QR codes ----------

async function loadNetwork() {
  const n = await fetch('/api/network').then((r) => r.json());
  const items = [];
  if (n.tunnel) items.push({ label: '🌍 Link público (funciona em qualquer rede)', url: n.tunnel });
  for (const u of n.lan) items.push({ label: '🏠 Rede local (mesmo Wi-Fi)', url: u });
  let html = items.map((it, i) => `
    <div class="link-item">
      <strong>${it.label}</strong>
      ${i === 0 ? `<div class="qr">${n.qr[it.url]}</div>` : ''}
      <code>${esc(it.url)}</code>
      <div class="row">
        <button class="secondary small" data-copy="${esc(it.url)}">📋 Copiar</button>
        ${i > 0 ? `<button class="secondary small" data-qr="${esc(it.url)}">QR</button>` : ''}
      </div>
    </div>`).join('');
  if (!n.tunnel) html += '<p class="muted">⏳ Esperando o link da Cloudflare (se estiver ativado)…</p>';
  if (n.wsl) html += '<p class="muted">⚠️ Servidor no WSL: o IP local pode não funcionar nos celulares. Prefira o link público.</p>';
  $('#links').innerHTML = html;
  $('#links').onclick = (e) => {
    const c = e.target.closest('[data-copy]');
    if (c) navigator.clipboard?.writeText(c.dataset.copy).then(() => toast('Copiado!'), () => toast(c.dataset.copy));
    const q = e.target.closest('[data-qr]');
    if (q) q.closest('.link-item').insertAdjacentHTML('beforeend', `<div class="qr">${n.qr[q.dataset.qr]}</div>`), q.remove();
  };
}
loadNetwork();
socket.on('network-changed', loadNetwork);
