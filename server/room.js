// Sala única do jogo: jogadores, estado (lobby/contagem/jogando/pausado/fim),
// regras e relógio. Não sabe nada sobre o jogo em si: delega para o módulo
// em server/game.js através de "ganchos" (onStart, onInput, onTick...).

const crypto = require('crypto');

const AVATARS = ['🧑‍🚀', '🐶', '🐱', '🦊', '🐼', '🐸', '🐵', '🦁', '🐯', '🐨', '🐰', '🐷', '🐙', '🦄', '🐲', '🐢', '🐧', '🦖', '🐝', '🦉', '🐳'];
const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899', '#a16207', '#64748b'];

// Regras que valem para qualquer jogo. O jogo pode acrescentar as dele.
const BASE_RULES = [
  { key: 'durationSeconds', label: 'Duração da partida (segundos, 0 = sem limite)', type: 'number', default: 60, min: 0, max: 3600 },
  { key: 'maxPlayers', label: 'Máximo de jogadores', type: 'number', default: 30, min: 1, max: 100 },
  { key: 'allowLateJoin', label: 'Pode entrar com o jogo em andamento', type: 'boolean', default: true },
  { key: 'countdownSeconds', label: 'Contagem antes de começar (segundos)', type: 'number', default: 3, min: 0, max: 10 },
];

const TICK_MS = 50; // 20 vezes por segundo

class Room {
  constructor(io, game) {
    this.io = io;
    this.game = game;
    const overrides = game.ruleDefaults || {};
    this.rulesSchema = [...BASE_RULES, ...(game.rules || [])].map((r) => (r.key in overrides ? { ...r, default: overrides[r.key] } : r));
    this.rules = Object.fromEntries(this.rulesSchema.map((r) => [r.key, r.default]));
    this.players = new Map(); // token -> player
    this.status = 'lobby'; // lobby | countdown | playing | paused | ended
    this.locked = false;
    this.elapsedMs = 0;
    this.countdownMs = 0;
    this.gameState = {};
    this.lastResult = null;
    this.dirty = true;
    this.lastTick = Date.now();
    setInterval(() => this.tick(), TICK_MS);
  }

  // ---------- jogadores ----------

  join(token, name, avatar, extra) {
    name = String(name || '').trim().slice(0, 16);
    if (!name) return { error: 'Escreva seu nome 🙂' };

    let player = token && this.players.get(token);
    if (player) {
      // Reconexão: mesma pessoa voltando (recarregou a página, celular dormiu...)
      player.connected = true;
      player.name = this.uniqueName(name, player);
      if (AVATARS.includes(avatar)) player.avatar = avatar;
      if (this.game.validateExtra && extra) player.extra = this.game.validateExtra(extra, player.extra);
      this.markDirty();
      return { player };
    }

    if (this.locked) return { error: 'A sala está trancada pelo host 🔒' };
    const inGame = this.status !== 'lobby' && this.status !== 'ended';
    if (inGame && !this.rules.allowLateJoin) return { error: 'O jogo já começou. Espere a próxima partida!' };
    if (this.players.size >= this.rules.maxPlayers) return { error: 'A sala está cheia 😕' };

    player = {
      token: crypto.randomUUID(),
      id: crypto.randomBytes(4).toString('hex'), // id público (o token fica secreto)
      name: this.uniqueName(name),
      avatar: AVATARS.includes(avatar) ? avatar : AVATARS[this.players.size % AVATARS.length],
      color: COLORS[this.players.size % COLORS.length],
      score: 0,
      connected: true,
      data: {}, // espaço livre para o jogo guardar coisas do jogador
      extra: this.game.validateExtra ? this.game.validateExtra(extra) : {}, // skin, habilidade...
    };
    this.players.set(player.token, player);
    if (inGame) this.game.onPlayerJoin?.(this, player);
    this.markDirty();
    return { player };
  }

  uniqueName(name, self) {
    const taken = new Set([...this.players.values()].filter((p) => p !== self).map((p) => p.name.toLowerCase()));
    let candidate = name;
    for (let i = 2; taken.has(candidate.toLowerCase()); i++) candidate = `${name} ${i}`;
    return candidate;
  }

  disconnect(token) {
    const p = this.players.get(token);
    if (!p) return;
    p.connected = false;
    // No lobby, quem sai some da lista; durante o jogo fica (pode voltar).
    if (this.status === 'lobby') this.players.delete(token);
    this.markDirty();
  }

  kick(playerId) {
    for (const [token, p] of this.players) {
      if (p.id === playerId) {
        this.players.delete(token);
        this.io.to(`player:${token}`).emit('kicked');
        this.game.onPlayerLeave?.(this, p);
        this.markDirty();
      }
    }
  }

  playerByToken(token) {
    return this.players.get(token);
  }

  activePlayers() {
    return [...this.players.values()].filter((p) => p.connected);
  }

  // ---------- comandos do host ----------

  setRules(patch) {
    if (this.status !== 'lobby' && this.status !== 'ended') return { error: 'Só dá para mudar as regras fora da partida.' };
    for (const def of this.rulesSchema) {
      if (!(def.key in patch)) continue;
      let v = patch[def.key];
      if (def.type === 'number') {
        v = Number(v);
        if (!Number.isFinite(v)) continue;
        if (def.min != null) v = Math.max(def.min, v);
        if (def.max != null) v = Math.min(def.max, v);
      } else if (def.type === 'boolean') v = Boolean(v);
      else if (def.type === 'select') { if (!def.options.some((o) => o.value === v)) continue; }
      else v = String(v).slice(0, 200);
      this.rules[def.key] = v;
    }
    this.markDirty();
    return {};
  }

  start() {
    if (this.status !== 'lobby' && this.status !== 'ended') return { error: 'Já tem uma partida rolando.' };
    if (this.activePlayers().length === 0) return { error: 'Ninguém entrou ainda.' };
    for (const p of this.players.values()) { p.score = 0; p.data = {}; }
    // Remove quem estava desconectado da partida anterior
    for (const [t, p] of this.players) if (!p.connected) this.players.delete(t);
    this.elapsedMs = 0;
    this.lastResult = null;
    this.gameState = {};
    this.countdownMs = this.rules.countdownSeconds * 1000;
    this.status = this.countdownMs > 0 ? 'countdown' : 'playing';
    if (this.status === 'playing') this.beginPlay();
    this.markDirty();
    return {};
  }

  beginPlay() {
    this.status = 'playing';
    this.game.onStart?.(this);
  }

  pause() {
    if (this.status !== 'playing' && this.status !== 'countdown') return { error: 'Não tem nada para pausar.' };
    this.pausedFrom = this.status;
    this.status = 'paused';
    this.game.onPause?.(this);
    this.markDirty();
    return {};
  }

  resume() {
    if (this.status !== 'paused') return { error: 'O jogo não está pausado.' };
    this.status = this.pausedFrom || 'playing';
    this.game.onResume?.(this);
    this.markDirty();
    return {};
  }

  end(reason = 'host') {
    if (this.status === 'lobby' || this.status === 'ended') return { error: 'Não tem partida para encerrar.' };
    this.status = 'ended';
    this.game.onEnd?.(this);
    const ranking = [...this.players.values()]
      .sort((a, b) => b.score - a.score)
      .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.extra?.color || p.color, score: p.score }));
    this.lastResult = { reason, ranking, ...(this.game.result?.(this) || {}) };
    this.markDirty();
    return {};
  }

  backToLobby() {
    if (this.status !== 'ended' && this.status !== 'paused') return { error: 'Encerre a partida antes.' };
    this.status = 'lobby';
    for (const [t, p] of this.players) if (!p.connected) this.players.delete(t);
    this.markDirty();
    return {};
  }

  setLocked(locked) {
    this.locked = Boolean(locked);
    this.markDirty();
    return {};
  }

  // ---------- entrada dos jogadores ----------

  input(token, data) {
    const p = this.players.get(token);
    if (!p || this.status !== 'playing') return;
    this.game.onInput?.(this, p, data);
  }

  // ---------- relógio ----------

  tick() {
    const now = Date.now();
    const dt = now - this.lastTick;
    this.lastTick = now;

    if (this.status === 'countdown') {
      const before = Math.ceil(this.countdownMs / 1000);
      this.countdownMs -= dt;
      if (this.countdownMs <= 0) { this.beginPlay(); this.markDirty(); }
      else if (Math.ceil(this.countdownMs / 1000) !== before) this.markDirty();
    } else if (this.status === 'playing') {
      const beforeSec = Math.floor(this.elapsedMs / 1000);
      this.elapsedMs += dt;
      this.game.onTick?.(this, dt);
      if (Math.floor(this.elapsedMs / 1000) !== beforeSec) this.markDirty();
      const limit = this.rules.durationSeconds * 1000;
      if (limit > 0 && this.elapsedMs >= limit) this.end('time');
    }

    if (this.dirty) this.flush();
  }

  markDirty() {
    this.dirty = true;
  }

  // Envia o estado para todo mundo (no máximo 20x por segundo)
  flush() {
    this.dirty = false;
    const state = this.publicState();
    this.io.to('players').to('hosts').to('screens').emit('state', state);
    if (this.game.privateState) {
      for (const p of this.players.values()) {
        if (p.connected) this.io.to(`player:${p.token}`).emit('private', this.game.privateState(this, p));
      }
    }
  }

  publicState() {
    const limit = this.rules.durationSeconds * 1000;
    return {
      gameName: this.game.name,
      status: this.status,
      locked: this.locked,
      rules: this.rules,
      rulesSchema: this.rulesSchema,
      countdown: Math.ceil(Math.max(0, this.countdownMs) / 1000),
      elapsed: Math.floor(this.elapsedMs / 1000),
      remaining: limit > 0 ? Math.max(0, Math.ceil((limit - this.elapsedMs) / 1000)) : null,
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, avatar: p.avatar, color: p.extra?.color || p.color, score: p.score, connected: p.connected,
      })),
      game: this.game.publicState ? this.game.publicState(this) : this.gameState,
      result: this.lastResult,
    };
  }
}

module.exports = { Room, AVATARS };
