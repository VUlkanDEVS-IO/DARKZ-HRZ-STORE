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
