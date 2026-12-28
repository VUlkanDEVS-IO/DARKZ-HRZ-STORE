import test from "node:test";
import assert from "node:assert/strict";
import {
  applyAuthoritativeInput,
  filterChatText,
  parseClientMessage,
  safeJsonValue,
  updateRateWindow,
} from "../src/room-core.mjs";

test("rejects malformed, oversized and unsupported client messages", () => {
  assert.equal(parseClientMessage("{").error, "invalid_json");
  assert.equal(parseClientMessage(JSON.stringify({ type: "teleport", x: 100 })).error, "unsupported_message");
  assert.equal(parseClientMessage("x".repeat(5000)).error, "message_too_large");
});

test("accepts only bounded script channels and payloads", () => {
  assert.equal(parseClientMessage(JSON.stringify({ type: "script", channel: "inventory:use", payload: { item: "key" } })).ok, true);
  assert.equal(parseClientMessage(JSON.stringify({ type: "script", channel: "../admin", payload: {} })).error, "invalid_channel");
  assert.equal(parseClientMessage(JSON.stringify({ type: "script", channel: "ok", payload: "x".repeat(2000) })).error, "custom_payload_too_large");
});

test("movement is server calculated and bounded; client cannot submit coordinates", () => {
  const player = { position: { x: 0, y: 0, z: 0 }, velocityY: 0, lastInputAt: 1000 };
  const result = applyAuthoritativeInput(player, { axisX: 1, axisZ: 1, jump: true, x: 999999 }, 1050);
  assert.ok(result.x > 0 && result.z > 0);
  assert.ok(result.x < 1 && result.z < 1);
  assert.ok(result.y > 0);
  assert.equal(Object.hasOwn(player.position, "teleport"), false);
});

test("12 Hz movement replication integrates one full tick instead of dropping 40% of travel", () => {
  const player = { position: { x: 0, y: 0, z: 0 }, velocityY: 0, lastInputAt: 1000 };
  const result = applyAuthoritativeInput(player, { axisX: 1, axisZ: 0, jump: false }, 1000 + 1000 / 12);
  assert.ok(result.x > 0.49 && result.x < 0.51, JSON.stringify(result));
  assert.equal(result.z, 0);
});

test("respawn requests do not accept client-selected coordinates", () => {
  assert.equal(parseClientMessage(JSON.stringify({ type: "respawn" })).ok, true);
  assert.equal(parseClientMessage(JSON.stringify({ type: "respawn", x: 99, position: { x: 99 } })).error, "invalid_respawn");
});

test("rate window enforces per-socket message limits", () => {
  const player = {};
  for (let i = 0; i < 30; i++) assert.equal(updateRateWindow(player, 1000), true);
  assert.equal(updateRateWindow(player, 1000), false);
  assert.equal(updateRateWindow(player, 2000), true);
});

test("server payload rejects prototype keys and non-JSON values", () => {
  assert.equal(safeJsonValue({ ok: true }).ok, true);
  assert.equal(safeJsonValue({ ["__proto__"]: { polluted: true } }).ok, false);
  assert.equal(safeJsonValue("x".repeat(3000)).ok, false);
});

test("server chat filter masks profanities without matching inside ordinary words", () => {
  assert.equal(filterChatText("olá, porra!"), "olá, *****!");
  assert.equal(filterChatText("isso é filho da puta."), "isso é ***** ** ****.");
  assert.equal(filterChatText("meu computador está pronto"), "meu computador está pronto");
});

test("server payload converts Luau-style Map tables into bounded JSON objects", () => {
  const payload = new Map([
    ["playerId", "player-1"],
    ["stats", new Map([["score", 12]])],
    ["items", ["key", "map"]],
  ]);
  assert.deepEqual(safeJsonValue(payload), {
    ok: true,
    value: { playerId: "player-1", stats: { score: 12 }, items: ["key", "map"] },
  });
});

test("server payload rejects unsafe Map keys and circular values", () => {
  assert.equal(safeJsonValue(new Map([["constructor", "bad"]])).ok, false);
  const circular = new Map();
  circular.set("self", circular);
  assert.equal(safeJsonValue(circular).ok, false);
});

test("server payload converts Luau table wrappers through their entries API", () => {
  const luaTable = {
    size: 2,
    get() {},
    keys() { return ["playerId", "username"]; },
    *entries() {
      yield ["playerId", "player-2"];
      yield ["username", "staging_beta"];
    },
  };
  assert.deepEqual(safeJsonValue(luaTable), {
    ok: true,
    value: { playerId: "player-2", username: "staging_beta" },
  });
});
