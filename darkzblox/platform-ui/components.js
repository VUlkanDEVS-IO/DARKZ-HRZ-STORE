import { DEFAULT_LOADOUT, normalizeLoadout } from '../../shared/avatar/schema.mjs';
const ICONS = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  chat: '<path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8 8 0 0 1-3.6-.8L4 20l1.2-3.6A7 7 0 0 1 4 12c0-4.1 3.6-7.5 8-7.5s8 3.1 8 7Z"/>',
  people: '<path d="M16 20v-1.2a3.8 3.8 0 0 0-3.8-3.8H7.8A3.8 3.8 0 0 0 4 18.8V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM16 4.5a3.3 3.3 0 0 1 0 6.4M18 15h.2a3.8 3.8 0 0 1 3.8 3.8V20"/>',
  bag: '<path d="M5 8h14l1 12H4L5 8ZM9 8a3 3 0 0 1 6 0"/>'
};

const button = (name, title, icon, pressed = 'false') => `<button class="dz-icon-button" type="button" data-action="${name}" aria-label="${title}" title="${title}" aria-pressed="${pressed}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[icon]}</svg>${name === 'chat' ? '<span class="dz-badge" data-unread hidden>0</span>' : ''}</button>`;

export function mountPlatformUI({ root, client = null, deviceMode = 'web', token = '', apiBase: apiBaseOption = '', onLeave = () => {}, onReset = () => {} }) {
  if (!root) throw new TypeError('Elemento raiz da interface DARKZ ausente.');
  root.dataset.device = deviceMode;
  root.innerHTML = `
    <nav class="dz-topbar" aria-label="Controles do jogo">
      <div class="dz-topbar-group">${button('menu', 'Menu e configurações', 'menu')}${button('chat', 'Alternar chat', 'chat', 'false')}</div>
      <div class="dz-topbar-group">${button('players', 'Jogadores na sala', 'people')}${button('inventory', 'Inventário e emotes', 'bag')}</div>
    </nav>
    <section class="dz-chat" aria-label="Chat da experiência">
      <header class="dz-chat-head"><span>CHAT</span><span class="dz-connection" data-state="offline">OFFLINE</span></header>
      <div class="dz-chat-messages" data-chat-messages aria-live="polite"><div class="dz-empty">O chat aparecerá aqui quando uma sala real estiver conectada.</div></div>
      <form class="dz-chat-form" data-chat-form><input data-chat-input maxlength="180" autocomplete="off" placeholder="Para conversar, clique aqui ou pressione /" aria-label="Mensagem"><button type="submit" aria-label="Enviar">↑</button></form>
    </section>
    <section class="dz-pause-backdrop" data-pause aria-hidden="true">
      <div class="dz-pause" role="dialog" aria-modal="true" aria-label="Menu do jogo">
        <nav class="dz-pause-nav" aria-label="Abas do menu"><div class="dz-pause-title">DARKZBLOX</div>
          <button class="dz-tab" data-tab="players" aria-selected="true">Jogadores</button>
          <button class="dz-tab" data-tab="settings" aria-selected="false">Configurações</button>
          <button class="dz-tab" data-tab="appearance" aria-selected="false">Avatar</button>
          <button class="dz-tab" data-tab="help" aria-selected="false">Ajuda / Controles</button>
        </nav>
        <div class="dz-pause-content" data-pause-content></div>
      </div>
    </section>
    <aside class="dz-status" data-status aria-live="polite">DARKZBLOX · preparando cliente</aside>`;

  const $ = selector => root.querySelector(selector);
  const pause = $('[data-pause]');
  const chat = $('.dz-chat');
  const chatMessages = $('[data-chat-messages]');
  const chatInput = $('[data-chat-input]');
  const connection = $('.dz-connection');
  const status = $('[data-status]');
  const content = $('[data-pause-content]');
  let activeTab = 'players';
  let players = [];
  let unread = 0;
  let chatVisible = false;
  let menuOpen = false;
  const mutedUsers = new Set();
  const settingsKey = `darkzblox.client.settings.${deviceMode}.v1`;
  const defaultSettings = { sensitivity: 0.65, volume: 0.8, quality: deviceMode === 'r36s' ? 'baixa' : 'media', fullscreen: 'auto' };
  let clientSettings = { ...defaultSettings };
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) || 'null');
    if (saved && typeof saved === 'object') clientSettings = { ...defaultSettings, ...saved };
  } catch { /* storage can be unavailable in private/embedded contexts */ }
  const saveSettings = patch => {
    clientSettings = { ...clientSettings, ...patch };
    try { localStorage.setItem(settingsKey, JSON.stringify(clientSettings)); } catch { /* keep settings for this session */ }
  };
  let avatarRenderer = null;
  let appearance = { ...DEFAULT_LOADOUT, partColors: {} };
  const apiBase = String(apiBaseOption || window.DARKZ_CONFIG?.API_BASE_URL || '').replace(/\/$/, '');

  const setStatus = message => { status.textContent = String(message || ''); };
  const appendMessage = (message, system = false) => {
    if (!system && mutedUsers.has(String(message.username || ''))) return;
    const row = document.createElement('div');
    row.className = `dz-chat-message${system ? ' system' : ''}`;
    if (system) row.textContent = String(message);
    else {
      const name = document.createElement('strong');
      name.textContent = `${String(message.username || 'Jogador')}:`;
      name.style.color = usernameColor(message.username || 'Jogador');
      const text = document.createElement('span');
      text.textContent = ` ${String(message.body || '')}`;
      row.append(name, text);
    }
    chatMessages.append(row);
    while (chatMessages.children.length > 80) chatMessages.firstElementChild.remove();
    chatMessages.scrollTop = chatMessages.scrollHeight;
    if (!chatVisible && !system) {
      unread += 1;
      const badge = $('[data-unread]'); badge.hidden = false; badge.textContent = unread > 9 ? '9+' : String(unread);
    }
  };
  const setChatVisible = visible => {
    chatVisible = !!visible;
    chat.classList.toggle('is-open', chatVisible);
    $('[data-action="chat"]').setAttribute('aria-pressed', String(chatVisible));
    if (chatVisible) { unread = 0; $('[data-unread]').hidden = true; }
  };
  const renderPlayers = () => {
    const people = players.map(player => {
      const username = String(player.username || 'Jogador');
      const escaped = escapeHtml(username);
      const isMuted = mutedUsers.has(username);
      return `<article class="dz-player"><span class="dz-player-avatar">${playerAvatarMarkup(player)}</span><span class="dz-player-info"><strong>${escaped}</strong><small>${escapeHtml(player.id || '')}</small></span><span class="dz-player-actions"><button class="dz-action" data-player-add="${escaped}" ${!token || !apiBase ? 'disabled' : ''}>Adicionar</button><button class="dz-action" data-player-mute="${escaped}">${isMuted ? 'Ativar' : 'Silenciar'}</button></span></article>`;
    }).join('');
    if (activeTab === 'players') {
      content.innerHTML = `<h2>Jogadores</h2><p class="dz-subtitle">Presença recebida do servidor desta sala.</p><div class="dz-players">${people || '<div class="dz-empty">Nenhum jogador confirmado pelo servidor.</div>'}</div>${menuActions()}`;
    }
  };
  const menuActions = () => `<footer class="dz-menu-actions"><button class="dz-action primary" data-action="resume">Continuar</button><button class="dz-action" data-action="reset">Reiniciar personagem</button><button class="dz-action danger" data-action="leave">Sair do jogo</button></footer>`;
  const renderTab = tab => {
    activeTab = tab;
    root.querySelectorAll('[data-tab]').forEach(node => node.setAttribute('aria-selected', String(node.dataset.tab === tab)));
    if (tab === 'players') { renderPlayers(); return; }
    if (tab === 'settings') {
      content.innerHTML = `<h2>Configurações</h2><p class="dz-subtitle">Preferências locais do cliente.</p>
        <div class="dz-settings">
          <div class="dz-setting"><label for="dz-sensitivity">Sensibilidade da câmera</label><output data-value="sensitivity">0.65</output><input id="dz-sensitivity" type="range" min="0.1" max="2" step="0.05" value="0.65"></div>
          <div class="dz-setting"><label for="dz-volume">Volume geral</label><output data-value="volume">80%</output><input id="dz-volume" type="range" min="0" max="100" step="1" value="80"></div>
          <div class="dz-setting"><label for="dz-quality">Qualidade gráfica</label><select id="dz-quality"><option value="automatica">Automática</option><option value="baixa">Baixa · R36S</option><option value="media">Média</option><option value="alta">Alta · Web</option></select></div>
          <div class="dz-setting"><label for="dz-fullscreen">Tela cheia</label><select id="dz-fullscreen"><option value="auto">Automático</option><option value="on">Ativada</option><option value="off">Desativada</option></select></div>
          <div class="dz-setting"><label for="dz-language">Language</label><select id="dz-language"><option value="en-US">English</option><option value="pt-BR">PortuguÃªs (Brasil)</option></select></div>
        </div>${menuActions()}`;
      const sens = $('#dz-sensitivity');
      sens.value = String(clientSettings.sensitivity);
      $('[data-value="sensitivity"]').textContent = Number(sens.value).toFixed(2);
      const volume = $('#dz-volume');
      volume.value = String(Math.round(Number(clientSettings.volume) * 100));
      $('[data-value="volume"]').textContent = `${volume.value}%`;
      const quality = $('#dz-quality');
      quality.value = clientSettings.quality;
      const fullscreen = $('#dz-fullscreen');
      fullscreen.value = clientSettings.fullscreen;
      const language = root.querySelector("#dz-language");
      if(language){language.value = window.DARKZ_I18N?.locale || "en-US";}
      language?.addEventListener("change", event => window.DARKZ_I18N?.setLocale(event.target.value));
      sens?.addEventListener('input', () => { const value = Number(sens.value); $('[data-value="sensitivity"]').textContent = value.toFixed(2); saveSettings({ sensitivity: value }); document.dispatchEvent(new CustomEvent('darkz:setting', { detail: { sensitivity: value } })); });
      volume?.addEventListener('input', () => { const value = Number(volume.value) / 100; $('[data-value="volume"]').textContent = `${volume.value}%`; saveSettings({ volume: value }); document.dispatchEvent(new CustomEvent('darkz:setting', { detail: { volume: value } })); });
      quality?.addEventListener('change', event => { saveSettings({ quality: event.target.value }); document.dispatchEvent(new CustomEvent('darkz:setting', { detail: { quality: event.target.value } })); });
      fullscreen?.addEventListener('change', event => { saveSettings({ fullscreen: event.target.value }); if (event.target.value === 'on' && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); if (event.target.value === 'off' && document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
    } else if (tab === 'appearance') {
      renderAppearance();
      return;
    } else {
      const help = deviceMode === 'r36s'
        ? '<div class="dz-empty">D-Pad: navegar · Analógico esquerdo: mover · Analógico direito: orbitar câmera · B: confirmar · A: voltar · X/Y: ação contextual · L/R: trocar painel · Start: menu · Select: chat.</div>'
        : '<div class="dz-empty">WASD: mover · Mouse: orbitar · Scroll: zoom · E: interagir · /: chat · Esc: menu. Toque: arrastar para câmera e usar os controles na tela.</div>';
      content.innerHTML = `<h2>Ajuda / Controles</h2><p class="dz-subtitle">Controles do cliente ${deviceMode === 'r36s' ? 'R36S (640×480)' : 'Web'}.</p>${help}${menuActions()}`;
    }
  };
  async function renderAppearance() {
    avatarRenderer?.dispose(); avatarRenderer = null;
    content.innerHTML = `<h2>Avatar</h2><p class="dz-subtitle">Aparência compartilhada entre Web e R36S. Somente assets revisados entram nos slots cosméticos.</p>
      <div class="dz-appearance-grid"><div><div class="dz-avatar-preview" data-avatar-preview></div><label>Rig<select data-avatar-rig><option value="r15-lite">R15 Lite</option><option value="r6-lite">R6 Lite</option></select></label></div>
      <div class="dz-appearance-colors"><label>Tom de pele <input type="color" data-color="skinTone"></label><label>Cabeça <input type="color" data-part-color="head"></label><label>Tronco <input type="color" data-part-color="torso"></label><label>Braço esquerdo <input type="color" data-part-color="leftArm"></label><label>Braço direito <input type="color" data-part-color="rightArm"></label><label>Camisa <input type="color" data-color="shirtColor"></label><label>Calça <input type="color" data-color="pantsColor"></label></div></div>
      <div class="dz-menu-actions"><button class="dz-action primary" data-save-appearance>Salvar aparência</button><span class="dz-appearance-note" data-appearance-note>Loadout local até autenticar.</span></div>`;
    if (token && apiBase) {
      try {
        const response = await fetch(`${apiBase}/api/profile/appearance`, { headers: { Authorization: `Bearer ${token}` } });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Não foi possível carregar a aparência.');
        appearance = normalizeLoadout(payload.loadout || DEFAULT_LOADOUT, new Set());
        $('[data-appearance-note]').textContent = 'Loadout carregado do DARK LOGIN.';
      } catch (error) { $('[data-appearance-note]').textContent = error.message; }
    }
    const previewHost = $('[data-avatar-preview]');
    try {
      const { AvatarRenderer } = await import('./avatar-renderer.js');
      avatarRenderer = AvatarRenderer.mount(previewHost, appearance, { deviceMode });
    } catch (error) { previewHost.textContent = `Prévia 3D indisponível: ${error.message}`; }
    $('[data-avatar-rig]').value = appearance.body;
    $('[data-color="skinTone"]').value = appearance.skinTone;
    $('[data-color="shirtColor"]').value = appearance.shirtColor;
    $('[data-color="pantsColor"]').value = appearance.pantsColor;
    for (const input of root.querySelectorAll('[data-part-color]')) input.value = appearance.partColors[input.dataset.partColor] || appearance.skinTone;
    const update = () => {
      appearance = normalizeLoadout({ ...appearance, body: $('[data-avatar-rig]').value, skinTone: $('[data-color="skinTone"]').value,
        shirtColor: $('[data-color="shirtColor"]').value, pantsColor: $('[data-color="pantsColor"]').value,
        partColors: Object.fromEntries([...root.querySelectorAll('[data-part-color]')].map(input => [input.dataset.partColor, input.value])) }, new Set());
      avatarRenderer?.setLoadout(appearance);
    };
    root.querySelectorAll('[data-color],[data-part-color],[data-avatar-rig]').forEach(input => input.addEventListener('input', update));
    $('[data-save-appearance]').addEventListener('click', async () => {
      if (!token || !apiBase) { setStatus('Entre no DARK LOGIN para sincronizar a aparência.'); return; }
      const saveButton = $('[data-save-appearance]'); saveButton.disabled = true;
      try {
        const response = await fetch(`${apiBase}/api/profile/appearance`, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ loadout: appearance }) });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Falha ao salvar a aparência.');
        $('[data-appearance-note]').textContent = 'Aparência sincronizada na conta.';
        setStatus('Aparência salva no DARK LOGIN.');
      } catch (error) { setStatus(error.message); }
      finally { saveButton.disabled = false; }
    });
  }

  async function addFriend(username, buttonNode) {
    if (!token || !apiBase) { setStatus('Entre no DARK LOGIN para enviar solicitações de amizade.'); return; }
    buttonNode.disabled = true;
    try {
      const response = await fetch(`${apiBase}/api/friends/request`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ username })
      });
      const payload = await response.json();
      if (!response.ok || payload.ok === false) throw new Error(payload.error || 'Não foi possível adicionar este jogador.');
      setStatus(`Solicitação de amizade enviada para ${username}.`);
      buttonNode.textContent = 'Enviado';
    } catch (error) {
      setStatus(error.message || 'Falha ao enviar solicitação.');
      buttonNode.disabled = false;
    }
  }

  const openMenu = () => { menuOpen = true; pause.classList.add('is-open'); pause.setAttribute('aria-hidden', 'false'); renderTab(activeTab); root.querySelector('[data-tab="players"]')?.focus(); };
  const closeMenu = () => { menuOpen = false; pause.classList.remove('is-open'); pause.setAttribute('aria-hidden', 'true'); $('[data-action="menu"]')?.focus(); };

  root.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'menu') menuOpen ? closeMenu() : openMenu();
    if (action === 'chat') setChatVisible(!chatVisible);
    if (action === 'players') { openMenu(); renderTab('players'); }
    if (action === 'inventory') { openMenu(); renderTab('help'); setStatus('Inventário/emotes: slots previstos; o catálogo cosmético será conectado ao backend.'); }
    if (action === 'resume') closeMenu();
    if (action === 'reset') { closeMenu(); onReset(); }
    if (action === 'leave') { closeMenu(); onLeave(); }
    const addButton = event.target.closest('[data-player-add]');
    if (addButton) addFriend(addButton.dataset.playerAdd, addButton);
    const muteButton = event.target.closest('[data-player-mute]');
    if (muteButton) {
      const username = muteButton.dataset.playerMute;
      if (mutedUsers.has(username)) mutedUsers.delete(username); else mutedUsers.add(username);
      setStatus(mutedUsers.has(username) ? `${username} silenciado neste dispositivo.` : `${username} reativado neste dispositivo.`);
      renderPlayers();
    }
    const tab = event.target.closest('[data-tab]')?.dataset.tab;
    if (tab) renderTab(tab);
  });
  root.querySelector('[data-chat-form]').addEventListener('submit', event => {
    event.preventDefault();
    const body = chatInput.value.trim();
    if (!body) return;
    const sent = client?.send({ type: 'chat', body }) || false;
    if (!sent) setStatus('Chat indisponível: entre em uma sala publicada para enviar mensagens.');
    chatInput.value = '';
  });
  const keyHandler = event => {
    if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) { event.preventDefault(); setChatVisible(true); chatInput.focus(); }
    if (event.key === 'Escape') { if (menuOpen) closeMenu(); else openMenu(); }
  };
  document.addEventListener('keydown', keyHandler);
  root.querySelectorAll('[data-tab]').forEach(node => node.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...root.querySelectorAll('[data-tab]')];
    const current = tabs.indexOf(node); tabs[(current + (event.key === 'ArrowDown' ? 1 : tabs.length - 1)) % tabs.length].focus();
  }));

  if (client) {
    for (const type of ['chat', 'status', 'players', 'connection_error', 'error']) {
      client.addEventListener(type, event => {
        const message = event.detail || {};
        if (type === 'chat') appendMessage(message, false);
        if (type === 'players') { players = Array.isArray(message.players) ? message.players : []; if (menuOpen && activeTab === 'players') renderPlayers(); }
        if (type === 'status') {
          const states = { connected: 'ONLINE', connecting: 'CONECTANDO', disconnected: 'DESCONECTADO', offline: 'OFFLINE' };
          connection.dataset.state = message.state || 'offline'; connection.textContent = states[message.state] || 'OFFLINE';
          if (message.state === 'connected') setStatus('Conectado à sala multiplayer.');
        }
        if (type === 'connection_error' || type === 'error') setStatus(message.message || message.code || 'Falha na conexão da sala.');
      });
    }
  }

  setChatVisible(false);
  renderTab('players');
  return {
    setPlayers(next) { players = Array.isArray(next) ? next : []; if (menuOpen && activeTab === 'players') renderPlayers(); },
    addMessage: appendMessage,
    setStatus,
    openMenu,
    closeMenu,
    destroy() { document.removeEventListener('keydown', keyHandler); root.replaceChildren(); }
  };
}

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
function initials(value) { return String(value || '?').trim().slice(0, 2).toUpperCase(); }
function usernameColor(value) {
  let hash = 0;
  for (const char of String(value || 'player')) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(hash) % 360} 72% 76%)`;
}
function playerAvatarMarkup(player) {
  const raw = String(player.avatarUrl || player.avatar || '');
  const safe = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(raw) ? raw : '';
  if (safe) return `<img src="${escapeHtml(safe)}" alt="" loading="lazy">`;
  return escapeHtml(initials(player.username || player.id || 'Jogador'));
}
