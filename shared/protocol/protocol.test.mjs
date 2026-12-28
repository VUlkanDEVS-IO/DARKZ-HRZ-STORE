import test from 'node:test';
import assert from 'node:assert/strict';
import { validateClientMessage, encodeClientMessage, decodeServerMessage, PROTOCOL } from './index.mjs';

test('protocol version and target input rate match the room runtime', () => {
  assert.equal(PROTOCOL.protocol, 'websocket-v1');
  assert.equal(PROTOCOL.movementHz, 12);
});

test('accepts ping, ready and bounded movement messages', () => {
  assert.equal(validateClientMessage({ type: 'ping' }).ok, true);
  assert.equal(validateClientMessage({ type: 'ready' }).ok, true);
  assert.equal(validateClientMessage({ type: 'input', axisX: 1, axisZ: -0.5, jump: false }).ok, true);
});

test('rejects non-finite or out-of-range movement axes', () => {
  assert.equal(validateClientMessage({ type: 'input', axisX: 2, axisZ: 0 }).ok, false);
  assert.equal(validateClientMessage({ type: 'input', axisX: Infinity, axisZ: 0 }).ok, false);
});

test('normalizes chat and rejects empty or overlong messages', () => {
  assert.equal(validateClientMessage({ type: 'chat', body: '  oi   mundo  ' }).value.body, 'oi mundo');
  assert.equal(validateClientMessage({ type: 'chat', body: '   ' }).ok, false);
  assert.equal(validateClientMessage({ type: 'chat', body: 'x'.repeat(181) }).ok, false);
});

test('rejects unsupported and oversized client packets', () => {
  assert.equal(validateClientMessage({ type: 'teleport' }).ok, false);
  assert.equal(validateClientMessage({ type: 'chat', body: 'x'.repeat(5000) }).ok, false);
});

test('encodes only validated messages and decodes allow-listed server events', () => {
  assert.equal(JSON.parse(encodeClientMessage({ type: 'ready' })).type, 'ready');
  assert.equal(decodeServerMessage('{"type":"welcome","players":[]}').ok, true);
  assert.equal(decodeServerMessage('{"type":"make_admin"}').ok, false);
});


test('accepts server-selected respawn request without client coordinates', () => {
  assert.equal(validateClientMessage({ type: 'respawn' }).ok, true);
  const malicious = validateClientMessage({ type: 'respawn', x: 99, position: { x: 99 } });
  assert.equal(malicious.ok, true);
  assert.equal(Object.hasOwn(malicious.value, 'x'), false);
  assert.equal(Object.hasOwn(malicious.value, 'position'), false);
});
