// Utilitários usados pelas três telas (jogador, host, telão).

const $ = (sel, el = document) => el.querySelector(sel);

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let toastTimer;
function toast(msg) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.append(el); }
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2500);
}

// Aviso de "sem conexão" no canto da tela
function watchConnection(socket) {
  const el = document.createElement('div');
  el.className = 'conn';
  el.textContent = 'reconectando…';
  el.hidden = true;
  document.body.append(el);
  socket.on('connect', () => (el.hidden = true));
  socket.on('disconnect', () => (el.hidden = false));
}

const STATUS_LABEL = {
  lobby: 'Esperando jogadores',
  countdown: 'Preparando…',
  playing: 'Jogando',
  paused: 'Pausado',
  ended: 'Fim de jogo',
};

function fmtTime(sec) {
  if (sec == null) return '∞';
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function chipsHTML(players) {
  return players.map((p) =>
    `<li class="chip ${p.connected ? '' : 'off'}" style="border-color:${p.color}"><span class="av">${p.avatar}</span>${esc(p.name)}</li>`
  ).join('');
}

function rankingHTML(ranking, myId) {
  const medal = ['🥇', '🥈', '🥉'];
  return ranking.map((p, i) =>
    `<li class="${p.id === myId ? 'me' : ''}"><span class="pos">${medal[i] || i + 1 + 'º'}</span><span class="av">${p.avatar}</span><span class="name">${esc(p.name)}</span><span>${p.score}</span></li>`
  ).join('');
}

// Mantém a tela acesa no celular durante o jogo (quando o navegador permite)
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => (wakeLock = null));
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* sem suporte, tudo bem */ }
}

function storage(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { return null; }
}
