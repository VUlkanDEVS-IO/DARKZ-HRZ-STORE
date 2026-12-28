import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('portal exposes the real friends dashboard and a DARK LOGIN sign-in path', async () => {
  const html = await read('index.html');
  const app = await read('app.js');
  assert.match(html, /id="view-friends"/);
  assert.match(html, /id="friend-request-form"/);
  assert.match(html, /id="friends-incoming"/);
  assert.match(html, /id="friends-outgoing"/);
  assert.match(html, /id="friends-signin"/);
  assert.match(app, /api\("\/api\/friends"\)/);
  assert.match(app, /\/api\/friends\/request/);
  assert.match(app, /\/api\/friends\/respond/);
  assert.match(app, /\/api\/friends\/cancel/);
  assert.match(app, /\/api\/friends\/remove/);
});

test('portal provides a direct third-person lobby entry and a Studio route', async () => {
  const html = await read('index.html');
  assert.match(html, /href="\.\/darkdoors\/index\.html"/);
  assert.match(html, /href="\.\/studio\.html"/);
  const lobby = await read('darkdoors/index.html');
  assert.match(lobby, /id="platform-ui-root"/);
  assert.match(lobby, /bootstrap\.js/);
});

test('portal does not label last-seen metadata as real-time presence', async () => {
  const app = await read('app.js');
  assert.match(app, /status de presença em tempo real ainda não está disponível/i);
  assert.match(app, /function lastSeenLabel/);
});

test('frontend configuration points at the existing DARK LOGIN and game runtime Workers', async () => {
  const config = await read('config.js');
  assert.match(config, /darkz-hrz-store-auth\.enzolas140\.workers\.dev/);
  assert.match(config, /darkz-game-runtime\.enzolas140\.workers\.dev/);
});
