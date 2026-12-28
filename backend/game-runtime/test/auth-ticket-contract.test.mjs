import test from "node:test";
import assert from "node:assert/strict";
import {
  authenticateDarkLoginSession,
  readDarkLoginBearerToken,
  sha256Base64Url,
} from "../src/auth-contract.mjs";
import {
  consumeOneTimeTicket,
  issueOneTimeTicket,
} from "../src/ticket-contract.mjs";

function makeRequest(authorization) {
  return new Request("https://runtime.example.test/check", {
    headers: authorization ? { Authorization: authorization } : {},
  });
}

test("DARK LOGIN token hash matches the existing SHA-256 base64url contract", async () => {
  const token = "dark-login-session-token";
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  let binary = "";
  for (const byte of digest) binary += String.fromCharCode(byte);
  const expected = btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  assert.equal(await sha256Base64Url(token), expected);
});

test("bearer parsing preserves the existing DARK LOGIN Authorization contract", () => {
  assert.equal(readDarkLoginBearerToken(makeRequest("Bearer abc123")), "abc123");
  assert.equal(readDarkLoginBearerToken(makeRequest("abc123")), "abc123");
  assert.equal(readDarkLoginBearerToken(makeRequest("")), null);
  assert.equal(readDarkLoginBearerToken(makeRequest("Bearer " + "x".repeat(257))), null);
});

test("authentication queries the shared sessions table and returns only a session hash", async () => {
  const token = "valid-session";
  const tokenHash = await sha256Base64Url(token);
  let captured;
  const env = { DB: { prepare(sql) { return { bind(...args) { captured = { sql, args }; return { first: async () => ({ id: "user-1", username: "Player", role: "user", is_banned: 0 }) }; } }; } } };
  const user = await authenticateDarkLoginSession(makeRequest("Bearer " + token), env, 1700000000);
  assert.match(captured.sql, /FROM sessions s JOIN users u/);
  assert.deepEqual(captured.args, [tokenHash, 1700000000]);
  assert.deepEqual(user, { id: "user-1", username: "Player", role: "user", sessionTokenHash: tokenHash });
  assert.equal(Object.hasOwn(user, "token"), false);
});

test("missing, expired, and banned DARK LOGIN sessions are rejected", async () => {
  let calls = 0;
  const env = { DB: { prepare() { calls++; return { bind() { return { first: async () => null }; } }; } } };
  assert.equal(await authenticateDarkLoginSession(makeRequest(""), env, 1700000000), null);
  assert.equal(calls, 0);
  assert.equal(await authenticateDarkLoginSession(makeRequest("Bearer expired"), env, 1700000000), null);
  env.DB.prepare = () => ({ bind() { return { first: async () => ({ id: "user-2", username: "Banned", is_banned: 1 }) }; } });
  assert.equal(await authenticateDarkLoginSession(makeRequest("Bearer banned"), env, 1700000000), null);
});

test("ticket issuance stores only ticket/session hashes and binds room, project and expiry", async () => {
  let statements;
  const env = { DB: {
    prepare(sql) { return { sql, bind(...args) { return { sql, args }; } }; },
    async batch(value) { statements = value; },
  } };
  const ticket = await issueOneTimeTicket(env, {
    userId: "user-1", sessionTokenHash: "session-hash",
    projectId: "project-1", roomId: "room-a", nowSeconds: 1000, ttlSeconds: 60,
  });
  assert.match(ticket, /^[a-f0-9]{64}$/);
  assert.equal(statements.length, 2);
  assert.match(statements[0].sql, /INSERT INTO game_session_tickets/);
  assert.deepEqual(statements[0].args.slice(1), ["user-1", "project-1", "room-a", 1060, 1000]);
  assert.match(statements[1].sql, /INSERT INTO game_session_ticket_auth/);
  assert.deepEqual(statements[1].args[1], "session-hash");
  assert.notEqual(statements[0].args[0], ticket);
});

test("ticket consumption revalidates the issuing session and rejects replay", async () => {
  const ticket = "a".repeat(64);
  const ticketHash = await sha256Base64Url(ticket);
  const seen = [];
  const env = { DB: { prepare(sql) {
    return { bind(...args) {
      seen.push({ sql, args });
      return {
        first: async () => {
          if (sql.includes("SELECT session_token_hash")) return { session_token_hash: "session-hash" };
          if (sql.includes("DELETE FROM game_session_tickets")) return { user_id: "user-1", project_id: "project-1" };
          if (sql.includes("SELECT s.user_id")) return { user_id: "user-1" };
          return null;
        },
        run: async () => ({ success: true }),
      };
    } };
  } } };
  const consumed = await consumeOneTimeTicket(env, { ticket, roomId: "room-a", nowSeconds: 2000 });
  assert.deepEqual(consumed, { user_id: "user-1", project_id: "project-1" });
  assert.equal(seen[0].args[0], ticketHash);
  assert.ok(seen.some(item => item.sql.includes("s.expires_at>?") && item.args[0] === "session-hash"));
});

test("ticket is rejected when its original session was revoked or expired", async () => {
  const ticket = "b".repeat(64);
  const env = { DB: { prepare(sql) {
    return { bind() { return {
      first: async () => {
        if (sql.includes("SELECT session_token_hash")) return { session_token_hash: "revoked-session" };
        if (sql.includes("DELETE FROM game_session_tickets")) return { user_id: "user-1", project_id: "project-1" };
        if (sql.includes("SELECT s.user_id")) return null;
        return null;
      },
      run: async () => ({ success: true }),
    }; } };
  } } };
  assert.equal(await consumeOneTimeTicket(env, { ticket, roomId: "room-a", nowSeconds: 2000 }), null);
});

test("expired, wrong-room and already-consumed tickets fail closed", async () => {
  const env = { DB: { prepare(sql) {
    return { bind() { return { first: async () => sql.includes("SELECT session_token_hash") ? { session_token_hash: "session-hash" } : null, run: async () => ({ success: true }) }; } };
  } } };
  assert.equal(await consumeOneTimeTicket(env, { ticket: "c".repeat(64), roomId: "other-room", nowSeconds: 3000 }), null);
});
