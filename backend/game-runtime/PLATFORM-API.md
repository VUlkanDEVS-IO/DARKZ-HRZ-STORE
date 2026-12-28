# DARKZBLOX platform lobby and avatar API

This Worker extends the existing authoritative game runtime without replacing published game rooms.

## Routes
- POST /api/platform/lobby/:roomId/ticket — authenticated one-use 60-second ticket.
- GET /api/platform/lobby/:roomId/connect?ticket=... — consumes ticket and upgrades to WebSocket.
- GET /api/platform/lobby/:roomId/status — online presence for the room.
- GET/PUT /api/platform/avatar — read and save validated DARK LOGIN avatar loadout.
- GET /api/platform/assets — public asset metadata; an asset is available only when approved and backed by an object key.

## Realtime rules
- Uses the shared websocket-v1 packet family: ping, ready, input, chat.
- Dedicated social lobby packet types: lobby_welcome, lobby_players, lobby_state, lobby_chat, lobby_player_joined, lobby_player_left.
- Up to 24 players per social room. A published game package is not required.
- Server accepts player movement at no more than 12 Hz; clients interpolate received snapshots.
- Chat is filtered server-side; only the latest 40 messages are retained in Durable Object storage.
- Presence is tied to active WebSockets and restored from hibernation attachments.

## Security and storage
- DARK LOGIN bearer sessions are validated against the existing D1 sessions table.
- Ticket hashes are stored and consumed once; tickets expire after 60 seconds.
- Avatar data is limited to 4 KiB and rejects arbitrary URLs and script content.
- Asset catalog records source, license, hash, size, triangle count and moderation state.
- R2 is not enabled yet in this account (Cloudflare API returns 10042), so asset/package binary delivery remains pending. No public upload is enabled.

## Deploy
From backend/game-runtime: npm ci && npm test && npm run build. The wrangler config adds the v2 migration for the new Durable Object class; review and deploy that migration before testing the routes.
