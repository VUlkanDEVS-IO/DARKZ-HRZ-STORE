import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const project = readFileSync(new URL('../project.godot', import.meta.url), 'utf8');
const network = readFileSync(new URL('../scripts/network.gd', import.meta.url), 'utf8');
const main = readFileSync(new URL('../scripts/main.gd', import.meta.url), 'utf8');
const launcher = readFileSync(new URL('../ports/DARKZBLOX.sh', import.meta.url), 'utf8');

test('R36S viewport uses the required 640x480 Compatibility renderer', () => {
  assert.match(project, /viewport_width=640/);
  assert.match(project, /viewport_height=480/);
  assert.match(project, /renderer\/rendering_method="gl_compatibility"/);
});

test('controller mappings preserve B=confirm, A=back, Start=menu and Select=chat', () => {
  assert.match(project, /ui_accept=.*button_index":1/);
  assert.match(project, /ui_cancel=.*button_index":0/);
  assert.match(project, /pause_game=.*button_index":7/);
  assert.match(project, /toggle_chat=.*button_index":6/);
  assert.match(project, /interact=.*button_index":2/);
  assert.match(project, /quick_action=.*button_index":3/);
  assert.match(project, /previous_panel=.*button_index":4/);
  assert.match(project, /next_panel=.*button_index":5/);
});

test('native client uses the shared runtime ticket route and 12 Hz replication', () => {
  assert.match(network, /darkz-game-runtime/);
  assert.match(network, /rooms\/%s\/ticket/);
  assert.match(network, /MOVEMENT_HZ := 12\.0/);
  assert.match(main, /MOVEMENT_INTERVAL := 1\.0 \/ 12\.0/);
});

test('PortMaster launcher looks for the ARM64 package and fails transparently', () => {
  assert.match(launcher, /DARKZBLOX\.arm64/);
  assert.match(launcher, /DARKZBLOX\.pck/);
});

const assetLoader = readFileSync(new URL('../scripts/asset_loader.gd', import.meta.url), 'utf8');
const avatar = readFileSync(new URL('../scripts/avatar.gd', import.meta.url), 'utf8');
const buildWorkflow = readFileSync(new URL('../../tools/ci/workflows/build-r36s-client.workflow.yml', import.meta.url), 'utf8');
const buildScript = readFileSync(new URL('../../tools/build-r36s.sh', import.meta.url), 'utf8');
const importWorkflow = readFileSync(new URL('../../tools/ci/workflows/import-kenney-characters.workflow.yml', import.meta.url), 'utf8');

test('asset and avatar discovery recurse into the original nested Kenney archive layout', () => {
  assert.match(assetLoader, /_find_model_in_folder\(path\)/);
  assert.match(avatar, /_collect_models\(path, matches\)/);
});

test('ARM64 workflow exports to the project build directory and requires both executable and PCK', () => {
  assert.match(buildScript, /--export-release "Linux ARM64" "\$ROOT\/r36s-client\/build\/DARKZBLOX\.arm64"/);
  assert.match(buildScript, /DARKZBLOX\.pck/);
  assert.doesNotMatch(buildScript, /\|\| true/);
});

test('Kenney CC0 import runs when the official source manifest is added to the branch', () => {
  assert.match(importWorkflow, /workflow_dispatch:/);
  assert.match(importWorkflow, /tools\/assets\/import-kenney\.py/);
});

test('PortMaster launch does not depend on gptokeyb for native controls', () => {
  assert.doesNotMatch(launcher, /gptokeyb/);
});

test('R36S exposes controller-operated appearance presets backed by DARK LOGIN persistence', () => {
  const mainSource = readFileSync(new URL('../scripts/main.gd', import.meta.url), 'utf8');
  assert.match(mainSource, /_show_appearance/);
  assert.match(mainSource, /_cycle_appearance/);
  assert.match(mainSource, /network\.save_appearance\(next\)/);
});

test("R36S reconciles the local avatar toward server-authoritative coordinates", () => {
  assert.match(main, /avatar\.position = avatar\.position\.lerp\(authoritative, 0\.22\)/);
  assert.match(main, /avatar\.position \+= direction \* delta \* 6\.0/);
  assert.match(main, /avatar\.position = Vector3\.ZERO/);
});

test("R36S maps L/R and X/Y to lobby actions", () => {
  assert.match(main, /_interact_lobby\(\)/);
  assert.match(main, /_cycle_menu_panel\(-1\)/);
  assert.match(main, /_cycle_menu_panel\(1\)/);
  assert.match(main, /_show_appearance\(\)/);
});

test("R36S uses A as back to close chat or pause menu and gives focus a visible ring", () => {
  assert.match(main, /Input\.is_action_just_pressed\("ui_cancel"\)/);
  assert.match(main, /if chat_open: _toggle_chat\(\)\s*elif menu_open: _toggle_menu\(\)/);
  assert.match(main, /focus\.border_color = Color\.WHITE/);
});

const avatarSource = readFileSync(new URL('../scripts/avatar.gd', import.meta.url), 'utf8');
test("R36S avatar skin tints imported PBR surfaces instead of replacing them globally", () => {
  assert.match(avatarSource, /surface_get_material\(surface_index\)/);
  assert.match(avatarSource, /set_surface_override_material\(surface_index, material\)/);
  assert.doesNotMatch(avatarSource, /mesh_node\.material_override/);
});

test("R36S chat exposes controller-selectable quick phrases", () => {
  assert.match(main, /"Olá!", "Vamos!", "Obrigado!", "Preciso de ajuda", "Aguardem", "GG!"/);
  assert.match(main, /_send_quick_phrase\.bind\(phrase\)/);
  assert.match(main, /quick_chat_first\.grab_focus\(\)/);
});

test("R36S settings include camera and master-volume sliders with low graphics profile", () => {
  assert.match(main, /camera_slider = HSlider\.new\(\)/);
  assert.match(main, /volume_slider = HSlider\.new\(\)/);
  assert.match(main, /Baixa · R36S/);
  assert.match(main, /AudioServer\.set_bus_volume_db/);
});

test("native player reloads the imported CC0 avatar after asset preparation", () => {
  assert.match(main, /await asset_loader\.prepare_lobby\(self\)[\s\S]*avatar\.load_model_or_build_preview\(\)/);
});

test("D-pad and left stick navigate focusable controls while menu is open", () => {
  const project = readFileSync(new URL('../project.godot', import.meta.url), 'utf8');
  assert.match(project, /ui_up=.*button_index\":11/);
  assert.match(project, /ui_down=.*button_index\":12/);
  assert.match(project, /ui_left=.*button_index\":13/);
  assert.match(project, /ui_right=.*button_index\":14/);
});

test("R36S prefers bundled Kenney GLB and plays available imported animation", () => {
  assert.match(avatar, /res:\/\/assets\/kenney-blocky-characters/);
  assert.match(avatar, /imported_animation\.play\(animations\[0\]\)/);
});

test("R36S uses bundled Poly Haven PBR models before downloading", () => {
  assert.match(assetLoader, /res:\/\/assets\/polyhaven\/%s\/model\.gltf/);
  assert.match(assetLoader, /User-Agent: DARKZBLOX/);
});


test('R36S reset requests an authoritative respawn instead of teleporting locally', () => {
  assert.match(network, /func send_respawn\(\) -> bool:[\s\S]*?\"type\": \"respawn\"/);
  assert.match(main, /func _reset_avatar\(\)[\s\S]*?network\.send_respawn\(\)/);
});


test('R36S player list uses the existing DARK LOGIN friend request endpoint and local mute list', () => {
  assert.match(network, /func request_friend\(username: String\)/);
  assert.match(network, /\/api\/friends\/request/);
  assert.match(main, /players_container/);
  assert.match(main, /_add_friend\.bind\(username, add_button\)/);
  assert.match(main, /muted_users/);
});

test('R36S obtains fresh tickets and retries WebSocket handshakes before first connect', () => {
  assert.match(network, /disconnect_room\(false\)[\s\S]*socket = WebSocketPeer\.new\(\)[\s\S]*connect_to_url/);
  assert.match(network, /connection_requested := false/);
  assert.match(network, /STATE_CLOSED and connection_requested/);
  assert.match(network, /await connect_room\(room_slug, room_id, true\)/);
});

test('Kenney fallback archive rejects traversal and enforces archive/extraction budgets', () => {
  assert.match(assetLoader, /zip_bytes\.size\(\) > 32 \* 1024 \* 1024/);
  assert.match(assetLoader, /extracted_bytes > 64 \* 1024 \* 1024/);
  assert.match(assetLoader, /relative\.begins_with\("\/"\)/);
  assert.match(assetLoader, /relative\.contains\(":"\)/);
  assert.match(assetLoader, /parts\.has\("\.\."\)/);
});


test('controller map assigns Start, Select and shoulder buttons to their requested actions', () => {
  assert.match(project, /pause_game=.*button_index":7/);
  assert.match(project, /toggle_chat=.*button_index":6/);
  assert.match(project, /previous_panel=.*button_index":4/);
  assert.match(project, /next_panel=.*button_index":5/);
});

test('Kenney ZIP importer rejects Windows drive paths as well as traversal', () => {
  const importer = readFileSync(new URL('../../tools/assets/import-kenney.py', import.meta.url), 'utf8');
  assert.match(importer, /drive_prefix/);
  assert.match(importer, /any\(":" in part for part in path\.parts\)/);
});


test('R36S persists camera sensitivity and volume under user:// between launches', () => {
  assert.match(main, /const SETTINGS_PATH := "user:\/\/darkzblox\/settings\.cfg"/);
  assert.match(main, /func _load_settings\(\)[\s\S]*?config\.load\(SETTINGS_PATH\)/);
  assert.match(main, /func _save_settings\(\)[\s\S]*?set_value\("controls", "camera_sensitivity"/);
  assert.match(main, /set_value\("audio", "volume"/);
  assert.match(main, /config\.save\(SETTINGS_PATH\)/);
  assert.match(main, /camera_slider\.value_changed\.connect\(_set_camera_sensitivity\)/);
});
