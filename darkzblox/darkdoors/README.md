# DARKDOORS 001

DARKDOORS is an original single-player horror experience prototype inside DARKZBLOX. It uses its own map, characters, audio and visual identity; it does not bundle ripped DOORS game files.

## Lobby

- Third-person avatar controller with orbit camera, mouse/touch drag, and zoom.
- Original hotel lobby layout with a waiting area, sign, planters, warm/cool light pools, chat preview, menu and lobby information panel.
- Lobby dressing loads real glTF furniture models from Poly Haven's public CC0 asset library through the asset manifest API. The initial collection includes Victorian sofa, armchair, chandelier, console table, Gothic cabinet and side table models.
- Models are loaded at runtime, scaled from the source millimetre dimensions, and added as static scene assets. The first load requires an internet connection. If a model source is unavailable, the rest of the lobby remains usable and the missing asset is logged.
- Model collection and source/license records: ../assets/catalog.json and ../assets/README.md.
- Asset loading status is shown in the lobby info panel.

## Lobby controls

- WASD: move.
- Mouse drag / touch drag: orbit camera.
- Mouse wheel: zoom.
- E: interact with the hotel elevator.
- /: open chat.
- Esc: close chat/menu or release pointer lock.

## Hotel run

- First-person hotel corridor with ten numbered doors.
- E opens the next door.
- Wardrobes can be used as hiding places.
- The first chase event is triggered at room 5.
- Reaching room 10 completes this prototype chapter.

## Important limitations

- This build remains a local single-player prototype.
- Chat is local to this browser only; it is not relayed to other players.
- The lobby does not yet use real friends, presence, party queues, elevator matchmaking or DARKZ Game Runtime rooms.
- The avatar in this prototype is still a local placeholder rig; the platform-wide avatar/skin editor is a separate implementation milestone.
- The hotel chapter is a short prototype, not a full DOORS remake or a full Roblox-equivalent platform.
- Three.js is loaded from jsDelivr and lobby models/textures from Poly Haven; an internet connection is required.
