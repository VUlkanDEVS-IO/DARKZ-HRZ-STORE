import { mountPlatformUI } from './components.js';
import { RoomClient } from './room-client.js';

const root = document.getElementById('platform-ui-root');
const config = window.DARKZ_CONFIG || {};
const tokenKey = config.API_TOKEN_STORAGE_KEY || 'darkzblox.api.access.v1';
const token = sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey) || '';
const runtimeBase = config.GAME_API_BASE_URL || 'https://darkz-game-runtime.enzolas140.workers.dev';
let roomClient = null;
window.DARKZ_ROOM_CLIENT = null;
window.DARKZ_LOCAL_PLAYER_ID = null;

if (root) {
  roomClient = new RoomClient({ runtimeBase });
  window.DARKZ_ROOM_CLIENT = roomClient;
  for (const type of ['welcome', 'state', 'player_joined', 'player_left']) {
    roomClient.addEventListener(type, event => {
      if (type === 'welcome' && event.detail?.playerId) window.DARKZ_LOCAL_PLAYER_ID = event.detail.playerId;
      window.dispatchEvent(new CustomEvent('darkz:room-state', { detail: { ...event.detail, eventType: type } }));
    });
  }
  const ui = mountPlatformUI({
    root,
    client: roomClient,
    deviceMode: root.dataset.device || 'web',
    token, apiBase: config.API_BASE_URL || 'https://darkz-hrz-store-auth.enzolas140.workers.dev',
    onLeave: () => { roomClient.close(); window.location.href = '../index.html'; },
    onReset: () => { if (!roomClient.send({ type: 'respawn' })) ui.setStatus('Entre em uma sala publicada para solicitar o respawn ao servidor.'); }
  });
  const connectIfPublished = async () => {
    if (!token) { ui.setStatus('Entre com DARK LOGIN para entrar em uma sala multiplayer.'); return; }
    try {
      const apiBase = config.API_BASE_URL || 'https://darkz-hrz-store-auth.enzolas140.workers.dev';
      const detail = await fetch(`${apiBase}/api/catalog/darkdoors`).then(response => response.ok ? response.json() : null);
      if (!detail?.item || detail.item.is_playable !== true) {
        ui.setStatus('Lobby visual disponível · multiplayer aguarda pacote publicado no catálogo.');
        return;
      }
      await roomClient.connect({ token, slug: 'darkdoors', roomId: 'main' });
      roomClient.send({ type: 'ready' });
    } catch (error) {
      ui.setStatus(error.message || 'Não foi possível conectar à sala.');
    }
  };
  document.getElementById('start')?.addEventListener('click', connectIfPublished, { once: true });
  window.addEventListener('pagehide', () => roomClient.close(), { once: true });
  window.DARKZ_PLATFORM_UI = ui;
}
