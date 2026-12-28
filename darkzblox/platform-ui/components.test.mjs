import test from 'node:test';
import assert from 'node:assert/strict';
import { roomTicketPath, MOVEMENT_SEND_INTERVAL_MS } from './room-client.js';
import { PROTOCOL } from '../../shared/protocol/index.mjs';

test('ticket route is encoded and rejects malformed room identifiers', () => {
  assert.equal(roomTicketPath('darkdoors', 'main'), '/api/games/darkdoors/rooms/main/ticket');
  assert.throws(() => roomTicketPath('../admin', 'main'), TypeError);
});

test('movement sender rate is aligned with 12 Hz protocol target', () => {
  assert.equal(Math.round(MOVEMENT_SEND_INTERVAL_MS), 83);
  assert.equal(PROTOCOL.movementHz, 12);
});

test('player list exposes real friend request and local mute controls', async () => {
  const source = await import('node:fs/promises').then(fs => fs.readFile(new URL('./components.js', import.meta.url), 'utf8'));
  assert.match(source, /data-player-add=/);
  assert.match(source, /\/api\/friends\/request/);
  assert.match(source, /data-player-mute=/);
  assert.match(source, /mutedUsers\.has/);
});


test('settings publish events to the document game runtime listener', async () => {
  const source = await import('node:fs/promises').then(fs => fs.readFile(new URL('./components.js', import.meta.url), 'utf8'));
  assert.match(source, /document\.dispatchEvent\(new CustomEvent\('darkz:setting'/);
  assert.doesNotMatch(source, /root\.dispatchEvent\(new CustomEvent\('darkz:setting'/);
});


test('Web lobby room listener remains available after login or a failed ticket request', async () => {
  const source = await import('node:fs/promises').then(fs => fs.readFile(new URL('./bootstrap.js', import.meta.url), 'utf8'));
  assert.match(source, /addEventListener\('click', connectIfPublished\)/);
  assert.doesNotMatch(source, /addEventListener\('click', connectIfPublished, \{ once: true \}\)/);
});

test('Web lobby furniture loads from the bundled CC0 catalog, not the Poly Haven API', async () => {
  const source = await import('node:fs/promises').then(fs => fs.readFile(new URL('../darkdoors/lobby-assets.js', import.meta.url), 'utf8'));
  assert.match(source, /loadPolyHavenModel/);
  assert.match(source, /assets\/catalog\.json/);
  assert.doesNotMatch(source, /api\.polyhaven\.com\/files/);
});


test('Studio asset roots keep millimeter-to-meter conversion inside the model, not editor transforms', async () => {
  const source = await import('node:fs/promises').then(fs => fs.readFile(new URL('./asset-library.js', import.meta.url), 'utf8'));
  assert.match(source, /const assetRoot = new THREE\.Group\(\)/);
  assert.match(source, /assetRoot\.add\(model\)/);
  assert.match(source, /return assetRoot\.clone\(true\)/);
});

test('Web lobby normalizes the repository catalog top-level CC0 declaration per asset', async () => {
  const source = await import('node:fs/promises').then(fs => fs.readFile(new URL('../darkdoors/lobby-assets.js', import.meta.url), 'utf8'));
  assert.match(source, /payload\.license === "CC0" \? "CC0-1\.0"/);
});


test('RoomClient retries an initial ticket handshake failure before the first WebSocket opens', async () => {
  const { RoomClient } = await import('./room-client.js');
  let ticketCalls = 0;
  const sockets = [];
  class FakeSocket extends EventTarget {
    static OPEN = 1;
    constructor(url) { super(); this.url = url; this.readyState = 0; sockets.push(this); }
    send() {}
    close() { this.readyState = 3; this.dispatchEvent(new Event('close')); }
  }
  const client = new RoomClient({
    runtimeBase: 'https://runtime.example',
    maxReconnects: 1,
    WebSocketImpl: FakeSocket,
    fetchImpl: async () => {
      ticketCalls += 1;
      if (ticketCalls === 1) return new Response(JSON.stringify({ error: 'temporary' }), { status: 503 });
      return new Response(JSON.stringify({ websocketUrl: 'wss://runtime.example/room' }), { status: 200 });
    }
  });
  await assert.rejects(client.connect({ token: 'session', slug: 'darkdoors', roomId: 'main' }), /temporary/);
  await new Promise(resolve => setTimeout(resolve, 650));
  assert.equal(ticketCalls, 2);
  assert.equal(sockets.length, 1);
  sockets[0].readyState = FakeSocket.OPEN;
  sockets[0].dispatchEvent(new Event('open'));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(client.isConnected, true);
  client.close();
  assert.equal(client.isConnected, false);
});

test('RoomClient emits normalized player snapshots and real server chat frames', async () => {
  const { RoomClient } = await import('./room-client.js');
  const client = new RoomClient({ runtimeBase: 'https://runtime.example', maxReconnects: 0 });
  const playersEvents = [];
  const chats = [];
  client.addEventListener('players', event => playersEvents.push(event.detail.players));
  client.addEventListener('chat', event => chats.push(event.detail));
  class FakeSocket extends EventTarget {
    static OPEN = 1;
    constructor() { super(); this.readyState = FakeSocket.OPEN; }
    send() {}
    close() { this.readyState = 3; this.dispatchEvent(new Event('close')); }
  }
  const room = new RoomClient({
    runtimeBase: 'https://runtime.example', maxReconnects: 0,
    WebSocketImpl: FakeSocket,
    fetchImpl: async () => new Response(JSON.stringify({ websocketUrl: 'wss://runtime.example/room' }), { status: 200 })
  });
  room.addEventListener('players', event => playersEvents.push(event.detail.players));
  room.addEventListener('chat', event => chats.push(event.detail));
  const connecting = room.connect({ token: 'session', slug: 'darkdoors', roomId: 'main' });
  await new Promise(resolve => setTimeout(resolve, 0));
  // The fake WebSocket is the active socket; emit the successful handshake.
  const socket = room.socket;
  socket.dispatchEvent(new Event('open'));
  await connecting;
  socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
    type: 'welcome', protocol: 'websocket-v1', playerId: 'user-1', roomId: 'main',
    players: [{ id: 'user-1', username: 'tester', ready: false, position: { x: 0, y: 0, z: 0 } }]
  }) }));
  socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({
    type: 'chat', playerId: 'user-1', username: 'tester', body: 'olá', time: 1
  }) }));
  assert.equal(playersEvents.at(-1)[0].id, 'user-1');
  assert.equal(chats.at(-1).body, 'olá');
  room.close();
});


test('Core UI starts with folded chat and keeps the unread badge behavior', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('./components.js', import.meta.url), 'utf8');
  const css = await fs.readFile(new URL('./theme.css', import.meta.url), 'utf8');
  assert.match(source, /let chatVisible = false/);
  assert.match(source, /setChatVisible\(false\)/);
  assert.match(source, /data-unread/);
  assert.match(css, /\.dz-chat:not\(\.is-open\) \.dz-chat-head/);
});

test('Web and R36S client settings are persisted and dispatched to the game runtime', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('./components.js', import.meta.url), 'utf8');
  assert.match(source, /darkzblox\.client\.settings\.\$\{deviceMode\}\.v1/);
  assert.match(source, /localStorage\.setItem\(settingsKey/);
  assert.match(source, /sensitivity: value/);
  assert.match(source, /volume: value/);
  assert.match(source, /quality: event\.target\.value/);
  assert.match(source, /fullscreen: event\.target\.value/);
});

test('chat names are assigned a stable visual color and player cards accept safe avatar thumbnails', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('./components.js', import.meta.url), 'utf8');
  assert.match(source, /usernameColor\(message\.username/);
  assert.match(source, /function playerAvatarMarkup/);
  assert.ok(source.includes('data:image/'));
  assert.match(source, /player\.avatarUrl \|\| player\.avatar/);
});

test('avatar renderer has a low-power path for R36S and balanced PBR lighting', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('./avatar-renderer.js', import.meta.url), 'utf8');
  assert.match(source, /powerPreference: lowPower \? 'low-power'/);
  assert.match(source, /setPixelRatio\(lowPower \? 1/);
  assert.match(source, /HemisphereLight/);
  assert.match(source, /DirectionalLight/);
  assert.match(source, /MeshStandardMaterial/);
});
