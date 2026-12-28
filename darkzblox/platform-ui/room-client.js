import { encodeClientMessage, decodeServerMessage, PROTOCOL } from '../../shared/protocol/index.mjs';

export function roomTicketPath(slug, roomId) {
  if (!/^[a-z0-9-]{1,64}$/i.test(slug) || !/^[A-Za-z0-9_-]{1,64}$/.test(roomId)) {
    throw new TypeError('Slug ou ID de sala inválido.');
  }
  return `/api/games/${encodeURIComponent(slug)}/rooms/${encodeURIComponent(roomId)}/ticket`;
}

export class RoomClient extends EventTarget {
  constructor({ runtimeBase, fetchImpl = fetch, WebSocketImpl = WebSocket, maxReconnects = 6 } = {}) {
    super();
    this.runtimeBase = String(runtimeBase || '').replace(/\/$/, '');
    this.fetchImpl = fetchImpl;
    this.WebSocketImpl = WebSocketImpl;
    this.maxReconnects = Math.max(0, Math.min(12, Number(maxReconnects) || 0));
    this.socket = null;
    this.options = null;
    this.reconnectCount = 0;
    this.reconnectTimer = null;
    this.closedByUser = false;
    this.lastPlayers = [];
    this.connecting = false;
  }

  get isConnected() {
    return !!this.socket && this.socket.readyState === this.WebSocketImpl.OPEN;
  }

  async connect(options) {
    const next = {
      token: String(options?.token || ''),
      slug: String(options?.slug || ''),
      roomId: String(options?.roomId || '')
    };
    if (!this.runtimeBase || !next.token) throw new Error('Runtime URL e sessão DARK LOGIN são obrigatórios.');
    // Validate before starting a retry loop.
    const ticketPath = roomTicketPath(next.slug, next.roomId);
    this.options = next;
    this.closedByUser = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.isConnected) return;
    if (this.connecting) return;
    this.connecting = true;
    this.#emit('status', { state: 'connecting' });
    try {
      const response = await this.fetchImpl(this.runtimeBase + ticketPath, {
        method: 'POST',
        headers: { Authorization: `Bearer ${next.token}`, 'Content-Type': 'application/json' },
        body: '{}'
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.websocketUrl) {
        throw new Error(result.error || `Falha ao solicitar ticket (${response.status}).`);
      }
      await this.#openSocket(result.websocketUrl);
    } catch (error) {
      this.connecting = false;
      if (!this.closedByUser) this.#scheduleReconnect();
      throw error;
    } finally {
      this.connecting = false;
    }
  }

  async #openSocket(url) {
    await new Promise((resolve, reject) => {
      let socket;
      try {
        socket = new this.WebSocketImpl(url);
      } catch (error) {
        reject(error);
        return;
      }
      this.socket = socket;
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        socket.close();
        reject(new Error('Tempo esgotado ao conectar à sala.'));
      }, 12000);
      socket.addEventListener('open', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.reconnectCount = 0;
        this.#emit('status', { state: 'connected' });
        resolve();
      }, { once: true });
      socket.addEventListener('message', event => this.#onMessage(event.data));
      socket.addEventListener('close', () => {
        if (this.socket === socket) this.socket = null;
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error('O WebSocket foi fechado durante a conexão.'));
        }
        this.#emit('status', { state: 'disconnected' });
        if (!this.closedByUser) this.#scheduleReconnect();
      });
      socket.addEventListener('error', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error('Não foi possível abrir o WebSocket da sala.'));
        }
      });
    });
  }

  #onMessage(raw) {
    const parsed = decodeServerMessage(typeof raw === 'string' ? raw : String(raw));
    if (!parsed.ok) {
      this.#emit('protocol_error', { error: parsed.error });
      return;
    }
    const message = parsed.value;
    if (message.type === 'welcome' && Array.isArray(message.players)) {
      this.lastPlayers = message.players;
      this.#emit('players', { players: this.lastPlayers });
    } else if (message.type === 'state' && Array.isArray(message.players)) {
      this.lastPlayers = message.players;
      this.#emit('players', { players: this.lastPlayers });
    } else if (message.type === 'player_joined' && message.player) {
      if (!this.lastPlayers.some(player => player.id === message.player.id)) {
        this.lastPlayers = [...this.lastPlayers, message.player];
      }
      this.#emit('players', { players: this.lastPlayers });
    } else if (message.type === 'player_left') {
      this.lastPlayers = this.lastPlayers.filter(player => player.id !== message.playerId);
      this.#emit('players', { players: this.lastPlayers });
    }
    this.#emit(message.type, message);
  }

  #scheduleReconnect() {
    if (this.closedByUser || !this.options || this.reconnectTimer || this.connecting) return;
    if (this.reconnectCount >= this.maxReconnects) {
      this.#emit('status', { state: 'offline', reason: 'max_reconnects' });
      return;
    }
    const delay = Math.min(10000, 500 * (2 ** this.reconnectCount));
    this.reconnectCount += 1;
    this.#emit('status', { state: 'connecting', attempt: this.reconnectCount, delay });
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        await this.connect(this.options);
      } catch (error) {
        this.#emit('connection_error', { message: error.message });
        // connect() already schedules the next retry for handshake failures.
      }
    }, delay);
  }

  send(message) {
    if (!this.isConnected) return false;
    try {
      this.socket.send(encodeClientMessage(message));
      return true;
    } catch (error) {
      this.#emit('protocol_error', { error: error.message });
      return false;
    }
  }

  close() {
    this.closedByUser = true;
    this.options = null;
    this.connecting = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, 'client_leave');
    this.lastPlayers = [];
    this.#emit('status', { state: 'offline', reason: 'client_leave' });
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

export const MOVEMENT_SEND_INTERVAL_MS = 1000 / PROTOCOL.movementHz;
