import test from 'node:test';
import assert from 'node:assert/strict';
import { createMessageBridge, createStudioRuntime } from '../studio-runtime.mjs';

test('client messages reach server listeners with the originating player id', async () => {
  const bridge = createMessageBridge();
  const received = [];
  bridge.onServerMessage((playerId, channel, payload) => received.push([playerId, channel, payload]));
  await bridge.clientSendToServer('local-player', 'chat', 'hello');
  assert.deepEqual(received, [['local-player', 'chat', 'hello']]);
  bridge.close();
});

test('server messages are delivered only to the addressed client', async () => {
  const bridge = createMessageBridge();
  const received = [];
  bridge.onClientMessage((playerId, channel, payload) => received.push([playerId, channel, payload]), 'player-a');
  await bridge.serverSendToClient('player-a', 'notice', 'only-a');
  assert.deepEqual(received, [['player-a', 'notice', 'only-a']]);
  bridge.close();
});

test('client and server Luau contexts communicate through the bridge', async () => {
  class FakeLuauState {
    static async createAsync(env) { return new FakeLuauState(env); }
    constructor(env) { this.env = env; }
    loadstring() { return async () => {}; }
  }
  const runtime = await createStudioRuntime({ LuauState: FakeLuauState, onLog() {} });
  let response;
  runtime.serverState.env.DARKZ.OnClientMessage(async (playerId, channel, payload) => {
    assert.equal(channel, 'ping');
    await runtime.serverState.env.DARKZ.SendToClient(playerId, 'pong', payload);
  });
  runtime.clientState.env.DARKZ.OnServerMessage((channel, payload) => { response = [channel, payload]; });
  await runtime.clientState.env.DARKZ.SendToServer('ping', 'hello');
  assert.deepEqual(response, ['pong', 'hello']);
  runtime.close();
});

test('client and server Luau contexts communicate through the bridge', async () => {
  class FakeLuauState {
    static async createAsync(env) { return new FakeLuauState(env); }
    constructor(env) { this.env = env; }
    loadstring() { return async () => {}; }
  }
  const runtime = await createStudioRuntime({ LuauState: FakeLuauState, onLog() {} });
  let response;
  runtime.serverState.env.DARKZ.OnClientMessage(async (playerId, channel, payload) => {
    assert.equal(channel, 'ping');
    await runtime.serverState.env.DARKZ.SendToClient(playerId, 'pong', payload);
  });
  runtime.clientState.env.DARKZ.OnServerMessage((channel, payload) => { response = [channel, payload]; });
  await runtime.clientState.env.DARKZ.SendToServer('ping', 'hello');
  assert.deepEqual(response, ['pong', 'hello']);
  runtime.close();
});

test('studio runtime creates separate Luau states and runs server scripts before client scripts', async () => {
  const created = [];
  const execution = [];
  class FakeLuauState {
    static async createAsync(env) {
      const state = new FakeLuauState(env);
      created.push(state);
      return state;
    }
    constructor(env) { this.env = env; }
    loadstring(code, path, throwOnError) {
      assert.equal(throwOnError, true);
      return async () => execution.push([path, code, this.env.DARKZ.role]);
    }
  }
  const runtime = await createStudioRuntime({
    LuauState: FakeLuauState,
    scripts: [
      { kind: 'client', path: 'client.luau', code: 'print("client")' },
      { kind: 'server', path: 'server.luau', code: 'print("server")' },
    ],
    onLog() {},
  });
  assert.equal(created.length, 2);
  assert.notEqual(created[0], created[1]);
  assert.deepEqual(execution.map(x => x[0]), ['server.luau', 'client.luau']);
  assert.deepEqual(execution.map(x => x[2]), ['server', 'client']);
  runtime.close();
});
