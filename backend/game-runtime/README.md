# DARKZ Game Runtime — authoritative server preview

This is a separate Cloudflare Worker from the DARK LOGIN API. It binds to the existing D1 database and owns one SQLite-backed Durable Object per `project_id:room_id`.

## Authentication and connection flow

1. The client calls `POST /api/games/:slug/rooms/:roomId/ticket` with its DARK LOGIN bearer token.
2. The Worker validates the hashed DARK LOGIN session against `sessions` and rejects expired or banned accounts.
3. It verifies the experience is listed, playable, published and has a stored `.DZXP` package.
4. It stores only a SHA-256 hash of a random, single-use, 60-second ticket in D1.
5. The browser opens the returned WebSocket URL. The Worker atomically consumes the ticket and forwards the verified user identity to the room Durable Object.
6. Each room is a separate Durable Object with hibernatable WebSockets, a maximum of eight connected players and persisted world state.

## Server authority

Clients may send only `ping`, `ready`, bounded movement input, chat, and named script messages. They cannot submit positions or replace authoritative room state. The server computes movement, clamps input and broadcasts snapshots. Messages are size-limited and rate-limited per socket.

## Server-side Luau

The Worker bundles `luau-web@1.5.1`; it is not loaded from the browser or a CDN at runtime. When a room starts, the Durable Object loads the project's `manifest.scripts`, filters only `kind: "server"` (or `ServerScriptService/`) scripts, and executes them inside a room-local Luau VM. The exposed `DARKZ` API is intentionally narrow:

- `DARKZ.OnClientMessage(callback)`
- `DARKZ.OnPlayerJoin(callback)` and `DARKZ.OnPlayerLeave(callback)`
- `DARKZ.SendToClient(playerId, channel, payload)`
- `DARKZ.Broadcast(channel, payload)`
- `DARKZ.GetPlayers()`
- `DARKZ.GetWorldState(key)` and `DARKZ.SetWorldState(key, value)`
- `DARKZ.GetServerTime()`

No D1, object-storage credentials, network fetch, filesystem, or environment bindings are exposed to Luau scripts. The Luau VM is re-created after Durable Object hibernation and server scripts are re-run; persistent game values must use `SetWorldState`.

## Important runtime limits

This is an early server runtime, not full Roblox compatibility. It provides room lifecycle, player events, custom messages, chat, ready state and basic authoritative movement. It does not yet provide general 3D physics replication, a full character controller, matchmaking, inventory persistence, anti-cheat analytics, or the native R36S client runtime.

Luau's language sandbox removes unsafe standard-library capabilities, but Luau Web does not expose the native Luau interrupt/memory-budget API. This Cloudflare account is currently on the Workers Free plan, which allows 10 ms CPU per invocation; that platform limit is the final guard against runaway scripts, but complex scripts may exceed it and fail. The Worker cannot request the 30-second CPU override on this plan. Keep server scripts small and test them before publishing. A dedicated isolated script-execution service with explicit CPU/memory quotas is still required before opening arbitrary community scripts to public traffic.

## Wire protocol

- Ticket: `POST /api/games/:slug/rooms/:roomId/ticket` with `Authorization: Bearer <DARK LOGIN token>`.
- Upgrade: `GET /api/games/:slug/rooms/:roomId/connect?ticket=<one-time-ticket>` with the `Upgrade: websocket` header. The ticket expires in 60 seconds and is consumed atomically on use.
- Client frames: `{\"type\":\"ping\"}`, `{\"type\":\"ready\"}`, `{\"type\":\"input\",\"axisX\":-1..1,\"axisZ\":-1..1,\"jump\":true|false}`, `{\"type\":\"chat\",\"body\":\"...\"}`, and `{\"type\":\"script\",\"channel\":\"inventory.use\",\"payload\":{...}}`.
- Server frames: `welcome`, `pong`, `player_joined`, `player_left`, `player_ready`, `state`, `chat`, `server_event`, and `error`.
- Native clients may omit the browser `Origin` header; if they send one, only the DARKZ Pages origin is accepted. Native clients still require a one-time ticket obtained with a valid DARK LOGIN session.

## Local checks

```sh
npm install
npm test
npm run build
```

## Deployment

The Worker is intentionally a separate service so the existing DARK LOGIN/auth API is not replaced. Deploy with `wrangler deploy` after the build and tests pass. The first deployment applies Durable Object migration `v1`. D1 creates `game_session_tickets` lazily on first ticket request; the SQL migration is also included under `migrations/`.

The Worker is deployed and its health endpoint responds at `https://darkz-game-runtime.enzolas140.workers.dev/health`. `workers.dev` is enabled, the D1 binding is connected, and the SQLite Durable Object namespace `DarkzGameRoom` has been created. The frontend branch now includes `GAME_API_BASE_URL` and a ticket-based WebSocket client SDK.

**Current launch blocker:** the existing DARKZ catalog has no playable creator project package. Binary package storage is being moved to Backblaze B2 so it does not depend on enabling Cloudflare R2 in the Dashboard. The existing DARK LOGIN Worker must receive the B2 bucket settings and encrypted key secrets described in `darkzblox/backend/BACKBLAZE-B2.md`; until those secrets are configured and a real `.DZXP` is uploaded and verified, projects must remain non-playable. The game runtime continues to use the existing D1 `package_key` metadata and does not need B2 credentials.

## DARK LOGIN authentication and WebSocket ticket contract (FOUNDATION 001)

The runtime is a separate Worker and does not replace or modify the DARK LOGIN Worker. It validates the existing bearer token against the shared D1 schema:

- sessions.token_hash is SHA-256 encoded as base64url without padding, matching darkzblox/backend/worker.js.
- A session must have expires_at greater than the current time; banned users are rejected.
- The runtime never stores the bearer token itself. The authentication adapter returns only the user identity and the session hash.
- Game and platform-lobby tickets are random 256-bit values, expire after 60 seconds, and are stored only as SHA-256 hashes.
- Each ticket is bound to the exact DARK LOGIN session that issued it. The WebSocket upgrade consumes the ticket once and revalidates that original session, so logout, session revocation, expiry, or a ban between ticket creation and connection fails closed.
- The session binding is stored in the additive game_session_ticket_auth table (migrations/0003_ticket_session_binding.sql). The Worker also creates this table lazily for environments where the migration has not yet been applied.

The integration tests in test/auth-ticket-contract.test.mjs cover hash compatibility, bearer parsing, expired/banned sessions, ticket issuance, one-use consumption, and revoked sessions.

No production deployment or merge is part of this integration step. Isolated staging validation is documented below; production deployment remains gated on an explicit review.

## Cloudflare Workers WASM loading

`luau-web@1.5.1` embeds its JSPI WebAssembly bytes in JavaScript and normally calls `WebAssembly.instantiate()` with raw bytes. Cloudflare Workers requires a precompiled `WebAssembly.Module` for this path. The repository therefore vendors the upstream JSPI module at `vendor/luau-web/Luau.Web.JSPI.wasm` (MIT license preserved) and imports it as a Wrangler `CompiledWasm` module. `InternalLuauWasmModule.instantiateWasm` supplies a `WebAssembly.Instance` to the library's loader. This path was verified on the deployed Workers runtime, where `WebAssembly.Suspending` and `WebAssembly.promising` are available.

`safeJsonValue` also recognizes the Luau table wrapper API (`entries`, `keys`, `get`, `size`) and converts nested Luau tables into bounded plain JSON objects. It continues to reject unsafe keys, cycles, excessive depth, and oversized payloads.

## Real Cloudflare staging validation

A separate staging Worker and D1 database were used; production DARK LOGIN, production D1, and `main` were not changed. The staging D1 contains synthetic users and a synthetic playable project only.

Validated against real Cloudflare Worker, D1, Durable Objects, and WebSockets:

- Social Lobby: two synthetic users joined; presence, movement replication, chat broadcast, disconnect, and reconnect were observed.
- Authoritative game room: eight simultaneous clients joined; movement and chat replicated; the ninth connection was rejected with HTTP 409; reconnect replaced the old socket (close code 4001); a freed slot admitted a fresh ticket.
- Tickets: first use succeeded, replay returned 401, a ticket older than 60 seconds returned 401, and a ticket whose issuing DARK LOGIN session was revoked before connection returned 401.
- Luau: a server script executed in the room Durable Object and emitted `DARKZ.Broadcast` join events to two connected clients. Luau table payloads were verified as structured JSON objects, not empty objects.
- D1 verification after cleanup: 9 synthetic users, 8 active synthetic sessions (one intentionally revoked during the revocation test), 0 pending tickets, and 0 ticket-auth bindings.

The staging room tests use a project manifest with a server Luau script. The separate no-script networking test also exercised the room lifecycle without initializing Luau.

The staging deployment is not a production deployment and does not change the production Worker or the `main` branch. The staging-specific Wrangler config and test harness are kept outside the tracked integration branch.
