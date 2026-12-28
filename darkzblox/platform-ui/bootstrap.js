import { mountPlatformUI } from './components.js';
import { RoomClient } from './room-client.js';

const root = document.getElementById('platform-ui-root');
const config = window.DARKZ_CONFIG || {};
const tokenKey = config.API_TOKEN_STORAGE_KEY || 'darkzblox.api.access.v1';
const readToken = () => sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey) || '';
const runtimeBase = config.GAME_API_BASE_URL || 'https://darkz-game-runtime.enzolas140.workers.dev';
const apiBase = config.API_BASE_URL || 'https://darkz-hrz-store-auth.enzolas140.workers.dev';

if (root) {
  const roomClient = new RoomClient({ runtimeBase });
  let activeConnect = false;
  window.DARKZ_ROOM_CLIENT = roomClient;
  window.DARKZ_LOCAL_PLAYER_ID = null;

  roomClient.addEventListener('players', event => {
    const players = Array.isArray(event.detail?.players) ? event.detail.players : [];
    window.dispatchEvent(new CustomEvent('darkz:room-state', {
      detail: { players, eventType: 'players' }
    }));
  });
  roomClient.addEventListener('welcome', event => {
    if (event.detail?.playerId) window.DARKZ_LOCAL_PLAYER_ID = event.detail.playerId;
    // RoomClient emits the initial player list immediately before welcome.
    window.dispatchEvent(new CustomEvent('darkz:room-state', {
      detail: { players: roomClient.lastPlayers, eventType: 'welcome', playerId: window.DARKZ_LOCAL_PLAYER_ID }
    }));
  });
  roomClient.addEventListener('chat', event => {
    window.dispatchEvent(new CustomEvent('darkz:chat-message', { detail: event.detail || {} }));
  });
  roomClient.addEventListener('server_event', event => {
    window.dispatchEvent(new CustomEvent('darkz:avatar-animation', { detail: event.detail || {} }));
  });

  const ui = mountPlatformUI({
    root,
    client: roomClient,
    deviceMode: root.dataset.device || 'web',
    token: readToken(),
    apiBase,
    onLeave: () => {
      roomClient.close();
      window.location.href = '../index.html';
    },
    onReset: () => {
      if (!roomClient.send({ type: 'respawn' })) {
        ui.setStatus('Entre em uma sala publicada para solicitar o respawn ao servidor.');
      }
    }
  });

  const connectIfPublished = async () => {
    const token = readToken();
    if (!token) {
      ui.setStatus('Entre com DARK LOGIN antes de conectar ao multiplayer.');
      return;
    }
    if (roomClient.isConnected || activeConnect) return;
    activeConnect = true;
    try {
      const response = await fetch(`${apiBase}/api/catalog/darkdoors`, { cache: 'no-store' });
      const detail = response.ok ? await response.json() : null;
      if (!detail?.item || detail.item.is_playable !== true) {
        ui.setStatus('Lobby visual disponível · multiplayer aguarda pacote publicado no catálogo.');
        return;
      }
      await roomClient.connect({ token, slug: 'darkdoors', roomId: 'main' });
      roomClient.send({ type: 'ready' });
    } catch (error) {
      ui.setStatus(error.message || 'Não foi possível conectar à sala. A reconexão automática continuará ativa.');
    } finally {
      activeConnect = false;
    }
  };

  // No once:true: authentication/catalog may become available after a first attempt.
  document.getElementById('start')?.addEventListener('click', connectIfPublished);
  window.addEventListener('darkz:auth-changed', connectIfPublished);
  window.addEventListener('pagehide', () => roomClient.close(), { once: true });
  window.DARKZ_PLATFORM_UI = ui;
}
