# DARKZBLOX Platform Foundation 002 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a shared real-time protocol, modular Roblox-inspired UI/avatar system, an ARM64 Godot client, and a license-aware asset intake path to the existing DARKZBLOX repository.

**Architecture:** Preserve the existing DARK LOGIN Worker/D1 and DARKZ Game Runtime/Durable Object services. Add a versioned shared protocol, reusable browser UI components, persistent loadout schema/API contracts, and a Godot 4 Compatibility-renderer client that authenticates through the existing API and joins the existing WebSocket room endpoint. Use R2 only when account-level R2 activation and the `GAMES_BUCKET` binding exist; do not initiate billing or replace current production Workers during this slice.

**Tech Stack:** JavaScript ES modules + Node built-in test runner, Three.js r170, Godot 4 GDScript (Compatibility renderer), Cloudflare Workers/D1/Durable Objects/R2, TinyFish for public asset-source research.

**Spec:** `darkzblox/PLATFORM-ARCHITECTURE.md` and the user-provided DARKZBLOX platform, UI, asset-pipeline, and free-tier requirements.

## Global Constraints

- Keep current DARK LOGIN and DARKZ Game Runtime endpoints and existing D1 database identifiers.
- Use the existing runtime message names: `ping`, `ready`, `input`, `chat`, `script`; server events include `welcome`, `player_joined`, `player_ready`, `state`, `chat`, `server_event`, `error`, and `pong`.
- Web movement replication target is 12 Hz; server remains authoritative and clients interpolate snapshots.
- Web and R36S lobby cameras are third-person orbital by default.
- R36S logical display is 640×480 (4:3), minimum 16 px UI text, and all menu actions must be operable by gamepad.
- Asset records must include source URL, author, license, hash, format, units, dimensions, triangle budget, and review status.
- Do not redistribute assets from Roblox/DOORS unless the exact asset license explicitly permits it.
- Never commit passwords, API tokens, session tokens, or private R2 credentials.
- Do not merge the draft PR or deploy modified production Workers before runtime tests and owner approval.

## Review Focus

- Malformed or oversized JSON, non-finite movement axes, and invalid chat text must be rejected before sending.
- An expired/consumed room ticket must cause a fresh ticket request, not replay of a prior URL.
- A WebSocket disconnect must not fabricate player presence and must reconnect with bounded exponential backoff.
- R36S controls must preserve B=confirm and A=back where configured; Start opens menu and Select opens chat.
- GLB imports with unknown licensing, invalid scale, or excessive texture/triangle budgets must not be published.

---

### Task 1: Shared network and avatar contracts

**Files:**
- Create: `shared/protocol/protocol.v1.json`
- Create: `shared/protocol/index.mjs`
- Create: `shared/protocol/protocol.test.mjs`
- Create: `shared/avatar/schema.mjs`
- Create: `shared/avatar/schema.test.mjs`

**Interfaces:**
- `validateClientMessage(message)` returns `{ ok: true, value }` or `{ ok: false, error }`.
- `encodeClientMessage(message)` returns a JSON string or throws `TypeError`.
- `decodeServerMessage(raw)` returns a parsed allow-listed server event or `{ ok:false, error }`.
- `normalizeLoadout(input, allowedAssetIds)` returns a normalized immutable loadout or throws `TypeError`.

- [ ] Write tests for supported types, 4096-byte cap, chat 180-char cap, input axes, server event allow-list, and loadout asset allow-list.
- [ ] Run tests and verify failure because modules do not exist.
- [ ] Implement protocol and avatar schemas.
- [ ] Run all Node tests and verify they pass.

### Task 2: Browser UI and room client

**Files:**
- Create: `darkzblox/platform-ui/theme.css`
- Create: `darkzblox/platform-ui/room-client.js`
- Create: `darkzblox/platform-ui/components.js`
- Create: `darkzblox/platform-ui/avatar-renderer.js`
- Create: `darkzblox/platform-ui/components.test.mjs`
- Modify: `darkzblox/darkdoors/index.html`
- Modify: `darkzblox/darkdoors/game.js`

**Interfaces:**
- `RoomClient.connect({ apiBase, token, slug, roomId })` acquires a one-use ticket and opens a WebSocket.
- `RoomClient.send(message)` validates with `shared/protocol/index.mjs`.
- `mountPlatformUI({ root, client, deviceMode, onLeave, onReset })` returns `{ setPlayers, addMessage, setStatus, destroy }`.
- `AvatarRenderer.mount(container, loadout, options)` creates a modular third-person avatar and returns `{ setLoadout, update, dispose }`.

- [ ] Test keyboard shortcuts, component markup roles, and gamepad-focus contract.
- [ ] Verify failing tests before implementation.
- [ ] Implement UI tokens and components with web and 640×480 profiles.
- [ ] Integrate third-person lobby HUD and real RoomClient without synthetic players/messages.
- [ ] Run Node tests and browser bundle parse checks.

### Task 3: Godot R36S client

**Files:**
- Create: `r36s-client/project.godot`
- Create: `r36s-client/scenes/Main.tscn`
- Create: `r36s-client/scripts/main.gd`
- Create: `r36s-client/scripts/network.gd`
- Create: `r36s-client/scripts/input_map.gd`
- Create: `r36s-client/scripts/avatar.gd`
- Create: `r36s-client/ports/DARKZBLOX.sh`
- Create: `r36s-client/README.md`

**Interfaces:**
- `network.gd` obtains a room ticket from `darkz-game-runtime` using the existing DARK LOGIN Bearer token, then speaks `websocket-v1`.
- `main.gd` owns the third-person lobby camera, 12 Hz input publishing, interpolation, HUD, menu, and chat.
- `input_map.gd` maps D-Pad/left stick to movement, right stick to camera, B to confirm, A to back, Start to pause, and Select to chat.

- [ ] Add project-level static checks for API paths, 640×480 viewport, Compatibility renderer, controller mappings, and 12 Hz tick.
- [ ] Verify static checks fail before files exist.
- [ ] Implement GDScript modules and PortMaster launcher.
- [ ] Run static checks; run headless Godot import/parse when an ARM64 or x86 Godot binary is available.

### Task 4: License-aware asset intake

**Files:**
- Create: `tools/assets/validate-manifest.mjs`
- Create: `tools/assets/validate-manifest.test.mjs`
- Create: `darkzblox/assets/manifest.schema.json`
- Modify: `darkzblox/assets/catalog.json`
- Modify: `darkzblox/assets/README.md`

- [ ] Test rejection of unknown licenses, invalid file types, texture overages, and missing attribution.
- [ ] Verify test failures before implementation.
- [ ] Implement catalog validation and an intake command for Poly Haven/Kenney manifest records.
- [ ] Record the verified CC0 source pages and keep original URLs and authors.

### Task 5: Backend persistence and deployment preparation

**Files:**
- Create: `darkzblox/backend/migrations/0002_avatar_assets.sql`
- Create: `darkzblox/backend/wrangler.jsonc`
- Modify: `darkzblox/backend/worker.js`
- Modify: `darkzblox/backend/README.md`
- Modify: `darkzblox/PLATFORM-ARCHITECTURE.md`

- [ ] Add D1 tables for asset metadata and saved avatar loadouts without rerunning migration 0001.
- [ ] Add authenticated appearance GET/PUT and public approved-asset catalog endpoints; binary GET/PUT must return an explicit 503 when `GAMES_BUCKET` is not bound.
- [ ] Validate asset allow-list and loadout slots on the server.
- [ ] Run syntax checks and tests; deploy only after R2 bucket/binding is verified.

## Deferred acceptance gates

- Full Roblox feature parity, moderation workflows, creator economy, production animation retargeting, anti-cheat, global matchmaking, and full game physics are separate milestones; this foundation does not claim they are complete.
- A true production R36S 3D renderer and bundled game-specific GLB pack require on-device performance/visual tests before being labeled release-ready.
