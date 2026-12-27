# DARKZBLOX Platform Foundation 001

Status: architecture baseline for the platform rebuild. This document is a delivery contract, not a claim that every feature is already implemented.

## Product target

DARKZBLOX is an independent user-generated 3D experience platform. It may take interaction patterns from Roblox and environmental-design lessons from DOORS, but it must use original branding, original game assets, and independently implemented systems.

The target product is not a single DARKDOORS demo. It is a platform with:
- persistent DARK LOGIN identities and profiles;
- player avatars, outfits, accessories, emotes, and saved loadouts;
- a 3D social lobby with presence, chat, party formation, matchmaking, and elevator/room queues;
- a creator Studio with scene editing, importable assets, Luau scripting, test sessions, publishing, versioning, and moderation;
- a discoverable experience catalog with thumbnails, metadata, ratings/reports, favorites, and launch;
- authoritative multiplayer sessions, replication, server-side game logic, persistence, and anti-abuse controls;
- a web client first, with a separately engineered ARM64/R36S client target.

## Existing foundation (do not misrepresent)

- DARK LOGIN Worker + D1 already provide account registration/login, revocable sessions, profile fields, favorites, and creator-project metadata.
- DARKZ Game Runtime Worker + Durable Objects already provide WebSocket room sessions, ticket authentication, and an early server-Luau room runtime.
- DARKZ Studio is currently a browser editor MVP using Three.js, Cannon-es, CodeMirror, and Luau WASM.
- .DZXP is a project ZIP/manifest format, not a compiled game executable.
- The six catalog entries are concepts, not six playable published games.
- Package storage is blocked until Cloudflare R2 is activated and bound as GAMES_BUCKET.
- The current DARKDOORS is a single-player prototype. Its chat is local-only and its lobby is not a multiplayer social hub.

## Visual research: DOORS lobby patterns

The DOORS lobby reference is useful as a systems/design study, not as an asset source to copy. The public lobby documentation describes a social waiting space, multiple elevator queues, exterior areas, leaderboards, a shop, settings, achievements, and other menu surfaces. The lobby is safe while players wait; elevators represent distinct run queues and launch flows. The Hotel uses a vintage / early-1900s hotel visual language with wood, couches, bookcases, fireplaces, chandeliers, framed art, luggage, potted plants, and warm practical lighting.

DARKZBLOX adaptation:
- large central arrival hall with readable sightlines and a visible identity anchor;
- multiple original portal/elevator bays, each showing mode, party size, privacy, queue count, and countdown;
- party creation/join flow with friends-only and invite controls;
- side zones for avatar customization, shop, achievements, leaderboards, news, and help;
- exterior vista and small discovery spaces to make the hub feel like a place;
- layered ambient audio, rain/wind where appropriate, local light pools, reflections, particles, and subtle idle animations;
- responsive HUD with social panel, chat, party panel, inventory/emotes, settings, and accessibility controls.

Do not reproduce DOORS maps, exact elevator meshes, entity designs, textures, sound recordings, names, logos, or proprietary source assets. Build an original DARKZBLOX hotel/portal hub.

## Avatar and skin system

Use a platform-owned avatar schema rather than assuming Roblox engine objects exist in a browser runtime.

Required data model:
- AvatarDefinition: rig family, body mesh references, skeleton/rig version, scale limits, collision capsule, animation map, material slots.
- AvatarLoadout: body variant, skin tone/palette, head, hair, face, top, bottom, shoes, layered clothing, accessories, emotes.
- AvatarAsset: immutable asset ID, type, format, dimensions/bounds, LODs, license, author, source URL, moderation status, content hash.
- PlayerAppearance: saved loadout, equipped cosmetics, visibility/privacy settings, updated timestamp.

Runtime requirements:
- first-class R15-like articulated skeleton (15 required joints as a baseline; optional extra joints later), with a simpler low-cost rig option for weak devices;
- GLB/glTF import with mesh validation, skeleton validation, texture limits, triangle budgets, LOD support, and safe material conversion;
- accessories attach to named sockets; clothing layers have deterministic order;
- avatar preview with orbit camera, rotate, zoom, lighting presets, outfit save/load;
- animations for idle, walk, run, jump, fall, climb, swim, sit, emotes;
- persistent outfit save/load through DARK LOGIN API; server validates asset ownership/moderation before equip.

Roblox's public documentation describes avatar appearance as geometry, rigging, animation, attachment points/cages, body parts, clothing, accessories, colors, and emotes. Roblox HumanoidDescription is an engine-specific API, not a drop-in browser API. DARKZBLOX should implement an equivalent platform-owned schema and import only assets whose terms permit redistribution/use.

## Asset pipeline and licensing

Preferred sources for bundled models:
1. Original DARKZBLOX models made for this project.
2. Poly Haven CC0 models/materials/HDRIs.
3. Other repositories with explicit CC0 or permissive redistribution terms, recorded per asset.
4. Roblox Creator Store assets only when the specific creator/license terms explicitly allow use outside Roblox and redistribution in this project. A public model URL alone is not proof of permission.

Each imported model must have an asset record with author, source URL, license, attribution text if required, original filename, format, hash, import date, triangle count, texture dimensions, and approval state. Reject unknown-license assets and ripped game assets.

Formats: GLB/glTF as the primary runtime format; source FBX/OBJ/BLEND may be retained in the creator project when useful. Use KTX2/Basis textures and meshopt compression in a later optimization pass. Never load arbitrary remote scripts from an asset package.

Initial environment asset collection:
- hotel lobby architecture kit (walls, trim, doors, floor, ceiling);
- reception desk, sofa, armchair, side tables, luggage cart, suitcase;
- chandelier, wall sconces, table lamps, framed art, bookshelves, fireplace;
- potted plants, rugs, signage, elevator gate/portal frame;
- avatar base rigs, hair, face, clothing, shoes, hats, shoulder/back/waist accessories.

## Platform services and API boundaries

- Identity/profile: DARK LOGIN Worker + D1.
- Presence/friends/party: new social service endpoints and Durable Object room/party coordination; presence must expire on disconnect/timeout.
- Lobby sessions: authoritative party queue state, capacity, invite/privacy rules, countdown, cancel/leave, launch ticket.
- Game sessions: DARKZ Game Runtime; authoritative state, rate limits, message validation, server Luau, persistence adapter.
- Asset service: R2 object storage for immutable binary assets, D1 metadata/index, signed upload/download tickets, hash validation, quota checks, moderation.
- Publishing: validate .DZXP, scan package contents, resolve dependencies, create immutable version, publish catalog metadata, provide rollback.
- Discovery: catalog queries, categories, search, thumbnails, creator pages, favorites, ratings and report pipeline.
- Safety: chat filtering/rate limits, account bans, asset moderation, experience reporting, permission checks, audit events.

## Delivery sequence and acceptance gates

### Foundation A — Asset and avatar pipeline
- establish R2 bucket and bind GAMES_BUCKET;
- define asset metadata and immutable object-key layout;
- upload/download signed-ticket flow with size/type/hash validation;
- ship a first CC0 environment pack with a complete attribution manifest;
- replace placeholder lobby avatar with a rigged, animated GLB avatar;
- avatar editor can equip/save/load at least body, face, hair, top, bottom, shoes, and 3 accessory slots.

### Foundation B — Social lobby
- third-person camera and avatar controller;
- real profile identity and avatar render;
- lobby presence list, friend presence, chat persisted/relayed through server;
- create/join/leave party, invite, friends-only, party capacity;
- elevator/portal queues with server countdown and atomic launch;
- no fake players, fake messages, fake queue counts, or fabricated online status.

### Foundation C — Creator runtime
- stable scene graph and asset references;
- client/server Luau VMs with explicit API surface and permissions;
- remote events/functions with schema validation and rate limiting;
- character controller, collision, physics replication, interpolation, ownership model;
- play-test server sessions and multi-client test harness;
- autosave, project version history, publish/rollback.

### Foundation D — Platform experience
- catalog and experience detail pages;
- search, discovery, thumbnails, creator profiles;
- inventory, cosmetics, emotes, achievements, settings, accessibility;
- moderation/reporting and account safety tools;
- telemetry, crash reports, server health and operational dashboards.

### Foundation E — R36S client
- separate ARM64 build/runtime, SDL2 + OpenGL ES;
- low-memory renderer, compressed textures, LODs, asset streaming and input mapping;
- never assume the desktop browser client can simply be wrapped for RK3326.

## Current blocker

Cloudflare account access is available, but the account API currently returns R2 error 10042: R2 must first be activated through the Cloudflare Dashboard checkout flow. Cloudflare's current R2 onboarding documentation says to open Storage & databases > R2 > Overview and complete the subscription checkout. The published free monthly allowance is 10 GB-month storage, 1 million Class A operations, and 10 million Class B operations; usage beyond the included allowance can be billed. Until the subscription is activated, binary package/asset upload cannot be truthfully marked as working.

## Definition of done for a milestone

A feature is complete only when:
- its UI is connected to a real API or local feature explicitly labeled as local;
- success, failure, loading, empty, and reconnect states exist;
- permission checks are server-side;
- automated tests cover the main path and failure cases;
- the deployment is confirmed and the production endpoint is smoke-tested;
- README and capability claims match the deployed behavior.
