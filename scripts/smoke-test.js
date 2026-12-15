// Teste de ponta a ponta: sobe o servidor, conecta um host e dois jogadores
// e joga a fase "de mentirinha" (mandando posições), conferindo as regras.
//   npm test

const { spawn } = require('child_process');
const path = require('path');
const assert = require('assert');
const { io } = require('socket.io-client');
const P = require('../shared/physics');
const LEVEL = require('../server/levels/moon-escape');
const QUESTIONS = require('../server/questions');

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const level = P.parseLevel(LEVEL.rows);

const server = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js'), '--no-tunnel'], {
  env: { ...process.env, PORT, HOST_KEY: 'teste' },
  stdio: ['ignore', 'ignore', 'inherit'],
});

function connect(auth) {
  return new Promise((resolve, reject) => {
    const s = io(URL, { auth, reconnection: false, transports: ['websocket'] });
    s.latest = null; s.world = null; s.g = [];
    s.on('state', (st) => (s.latest = st));
    s.on('world', (w) => (s.world = w));
    s.on('g', (m) => s.g.push(m));
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}
const emit = (s, ev, arg) => new Promise((r) => s.emit(ev, arg, r));

// Espera uma mensagem privada do tipo dado (que chegue depois de "desde")
async function waitG(s, type, ms = 4000, since = 0) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const i = s.g.findIndex((m, k) => k >= since && m.type === type);
    if (i >= 0) return s.g.splice(i, 1)[0];
    await wait(30);
  }
  throw new Error(`não chegou "${type}"`);
}
async function until(fn, ms = 4000, what = 'condição') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return; await wait(30); }
  throw new Error(`esperei demais: ${what}`);
}
const pos = (s, x, y) => s.emit('input', { type: 'pos', x, y, vx: 0, vy: 0, f: 1, a: 0 });
const me = (s, id) => s.world?.pl.find((p) => p.id === id);

(async () => {
  await wait(800);

  const bad = await connect({ role: 'host', key: 'errada' });
  await new Promise((r) => bad.on('disconnect', r));
  console.log('✔ host com chave errada recusado');

  const host = await connect({ role: 'host', key: 'teste' });
  assert.deepEqual(await emit(host, 'host:start'), { error: 'Ninguém entrou ainda.' });

  const a = await connect({ role: 'player' });
  const b = await connect({ role: 'player' });
  const ids = {};
  a.on('joined', (i) => (ids.a = i));
  b.on('joined', (i) => (ids.b = i));
  assert.deepEqual(await emit(a, 'join', { name: 'Ana', avatar: '🧑‍🚀', extra: { color: '#3b82f6', acc: 'coroa', ability: 'congelar' } }), { ok: true });
  assert.deepEqual(await emit(b, 'join', { name: 'ana', avatar: '🧑‍🚀', extra: { color: 'roxo-invalido', ability: 'voar' } }), { ok: true });
  await until(() => ids.a && ids.b, 2000, 'joined');
  assert.equal(ids.a.extra.ability, 'congelar');
  assert.equal(ids.b.extra.ability, 'jato', 'habilidade inválida vira jato');
  await until(() => host.latest?.players.length === 2);
  assert.deepEqual(host.latest.players.map((p) => p.name), ['Ana', 'ana 2']);
  console.log('✔ jogadores entraram com skin e habilidade (valores inválidos corrigidos)');

  assert.deepEqual(await emit(host, 'host:rules', { countdownSeconds: 0, hearts: 2, groupHearts: 4, monsterLevel: 'calmo', quizLevel: 'misturado' }), {});
  assert.equal(host.latest.rules.durationSeconds, 0, 'a fase não tem limite de tempo por padrão');
  assert.deepEqual(await emit(host, 'host:start'), {});
  const ta = await waitG(a, 'teleport');
  await waitG(b, 'teleport');
  await until(() => a.world && me(a, ids.a.id));
  assert(!P.rectSolid(level, ta.x, ta.y, 22, 30), 'nasceu fora dos blocos');
  console.log(`✔ partida começou, astronautas no convés (x=${ta.x}, y=${ta.y})`);

  // ---------- lixo + pergunta (acerto) ----------
  const correctIndex = (q) => {
    const src = QUESTIONS.find((x) => x.q === q.text);
    return q.options.indexOf(src.options[src.answer]);
  };
  const t1 = a.world.tr[0];
  pos(a, t1.x + 5, t1.y); await wait(120);
  a.emit('input', { type: 'touchTrash', id: t1.id });
  const q1 = await waitG(a, 'question');
  assert.equal(q1.options.length, 3);
  await until(() => a.world.tr.find((t) => t.id === t1.id)?.l === 1, 2000, 'lixo travado enquanto responde');
  a.emit('input', { type: 'answer', choice: correctIndex(q1) });
  assert.equal((await waitG(a, 'answer')).ok, true);
  await until(() => a.world.g.trash === 1 && !a.world.tr.some((t) => t.id === t1.id), 2000, 'lixo coletado');
  console.log('✔ acertou a pergunta: lixo vai para o grupo');

  // ---------- lixo + pergunta (erro) ----------
  const t2 = a.world.tr[0];
  pos(a, t2.x + 5, t2.y); await wait(120);
  a.emit('input', { type: 'touchTrash', id: t2.id });
  const q2 = await waitG(a, 'question');
  a.emit('input', { type: 'answer', choice: (correctIndex(q2) + 1) % 3 });
  const ans2 = await waitG(a, 'answer');
  assert.equal(ans2.ok, false);
  assert(ans2.correctText, 'mostra a resposta certa');
  await until(() => { const t = a.world.tr.find((x) => x.id === t2.id); return t && (t.x !== t2.x || t.y !== t2.y); }, 2000, 'lixo mudou de lugar');
  assert.equal(a.world.g.trash, 1);
  console.log('✔ errou a pergunta: o lixo mudou de lugar');

  // ---------- dano de monstro e vida do grupo ----------
  // B persegue um monstro até levar dois danos (2 corações) e sair de órbita
  const target = b.world.m.find((m) => m.k === 'c');
  const chase = setInterval(() => {
    const m = b.world.m.find((x) => x.id === target.id);
    if (m) pos(b, m.x + 2, m.y - 6);
  }, 50);
  await waitG(b, 'hurt', 4000);
  await waitG(b, 'dead', 5000);
  clearInterval(chase);
  await until(() => b.world.g.hp <= 2, 2000, `vida do grupo 4 -> 2 (está ${b.world?.g.hp})`);
  console.log('✔ monstro tira coração do jogador e da vida do grupo; sem corações = fora de órbita');

  // ---------- cratera + vida do grupo zerada ----------
  await wait(2000); // proteção depois da resposta acabar
  pos(a, 300, level.pxH + 120);
  await waitG(a, 'hurt', 3000);
  await waitG(a, 'teleport', 3000);
  await until(() => a.world.g.hp === 1, 2000, 'cratera tira 1 do grupo');
  await wait(1700);
  pos(a, 300, level.pxH + 120);
  await until(() => a.world.g.hp === 4, 3000, 'grupo zerou e voltou cheio');
  await waitG(b, 'teleport', 3000); // B renasceu junto com o time
  console.log('✔ cair na cratera dá dano; vida do grupo zerada = todos voltam à bandeira com vida cheia');

  // ---------- pausa ----------
  await emit(host, 'host:pause');
  await wait(150);
  const frozenT = a.world.t;
  await wait(400);
  assert.equal(a.world.t, frozenT, 'mundo parado durante a pausa');
  await emit(host, 'host:resume');
  await until(() => a.world.t > frozenT, 2000, 'mundo voltou');
  console.log('✔ pausar congela o mundo, continuar volta');

  // ---------- cápsula de fuga ----------
  const E = level.marks.E[0];
  await wait(2500); // proteção pós-renascimento
  pos(a, E.x, E.y);
  await waitG(a, 'inPod', 3000);
  await until(() => a.world.g.exitLeft != null, 2000, 'contagem da cápsula');
  pos(b, E.x, E.y);
  await until(() => a.world.g.nextIn != null, 3000, 'tela de fase concluída');
  assert.equal(a.world.g.next, 'O Tanque de Combustível');
  console.log('✔ todos na cápsula = fase concluída, próxima: ' + a.world.g.next);
  let t2a;
  do { t2a = await waitG(a, 'teleport', 9000); } while (t2a.lv !== 1);
  await until(() => a.world?.g.lv === 1 && a.world.bo?.st === 'sleep', 3000, 'fase 2 com o chefão dormindo');
  assert.equal(a.world.g.trash, 1, 'o lixo coletado passa para a fase 2');
  console.log(`✔ fase 2 começou: chefão com ${a.world.bo.max} de vida, lixo mantido (${a.world.g.trash}/${a.world.g.total})`);

  // Chega perto do chefão: ele acorda
  pos(a, a.world.bo.x - 400, a.world.bo.y + 40);
  await until(() => a.world.bo.st !== 'sleep', 3000, 'chefão acordou');
  console.log('✔ chegar perto acorda o Capitão Crateron');
  await emit(host, 'host:end');
  await until(() => host.latest.status === 'ended');
  await emit(host, 'host:lobby');
  await until(() => host.latest.status === 'lobby');
  console.log('✔ voltou ao lobby');

  for (const s of [host, a, b]) s.disconnect();
  console.log('\nTudo certo! 🎉');
  server.kill();
  process.exit(0);
})().catch((err) => {
  console.error('✘ Falhou:', err);
  server.kill();
  process.exit(1);
});
