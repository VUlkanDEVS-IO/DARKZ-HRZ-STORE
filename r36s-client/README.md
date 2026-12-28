# DARKZBLOX R36S Client

Native ARM64 client target for ArkOS/PortMaster, 640×480 (4:3), Godot 4 Compatibility renderer (OpenGL ES compatibility path). The client uses the same DARK LOGIN account API and `websocket-v1` room ticket endpoint as the Web client.

## Current foundation

- Third-person orbital lobby camera; right stick rotates, left stick moves, D-Pad is mapped for navigation/movement.
- Controller mappings: B=confirm, A=back, X=interact, Y=quick action, L/R=panel, Start=menu, Select=chat.
- Login/register via existing `darkz-hrz-store-auth` API; passwords stay in memory and are not written to disk.
- WebSocket room ticket flow via `darkz-game-runtime`; reconnect obtains a new one-use ticket. Movement input publishes at 12 Hz; remote players interpolate toward authoritative positions.
- Chat is only sent when a real server room is connected. The client does not fabricate presence or successful delivery.
- Loads the curated Poly Haven CC0 1K glTF environment assets bundled into the PCK; `user://darkzblox/assets/` is only a cache/fallback. Loads the Kenney Blocky Characters CC0 GLB/glTF pack offline from the application bundle.
- PBR material import comes from glTF; the low-power renderer disables realtime shadows and glow by default.

## Build

The CI image installs Godot 4.8 stable plus the official Linux ARM64 templates. The build copies the canonical Web asset cache into an ignored temporary `r36s-client/assets/` directory before Godot imports it. From the repository root:

```sh
python3 tools/assets/prepare-r36s-assets.py
bash tools/build-r36s.sh
```

The project can also be opened in Godot Editor and exported with preset `Linux ARM64`. The GitHub Actions workflow builds this preset and assembles a PortMaster archive; the export is not considered verified until that workflow succeeds and the artifact is smoke-tested on the R36S.

## PortMaster layout

Copy the export binary and `.pck` into `ports/DARKZBLOX/` on the SD card. Place `DARKZBLOX.sh` directly under `ports/`. Godot reads the physical controller through its native InputMap; the package does not start a keyboard-emulation layer. The launcher resolves the game data directory as `ports/DARKZBLOX/`. Do not remove the SD card to use Wi-Fi; network uses the current ArkOS connection.

## Important limitations

The R36S app is a client foundation, not full Roblox feature parity. The current game runtime admits only experiences that have an approved/published `.DZXP` package; DARKDOORS is not yet published as a multiplayer package. The client therefore shows the server's explicit rejection instead of faking an online lobby. The shipped models are curated 1K GLTF with PBR maps and bounded triangle/texture dimensions; this slice does not yet generate mesh LODs or GPU-specific ASTC/ETC texture variants. On-device GLB performance, controller variants and HTTPS certificate behavior must be smoke-tested on the actual R36S before a release build is declared stable.
