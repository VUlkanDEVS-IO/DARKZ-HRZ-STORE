extends Node3D

const NetworkScript = preload("res://scripts/network.gd")
const AssetLoaderScript = preload("res://scripts/asset_loader.gd")
const AvatarScript = preload("res://scripts/avatar.gd")
const MOVEMENT_INTERVAL := 1.0 / 12.0
const SETTINGS_PATH := "user://darkzblox/settings.cfg"

var network: DARKZRoomNetwork
var asset_loader: DARKZAssetLoader
var avatar: DARKZAvatar
var camera_pivot: Node3D
var camera: Camera3D
var yaw := 0.0
var pitch := -0.12
var camera_distance := 5.2
var send_elapsed := 0.0
var remote_players: Dictionary = {}
var hud: CanvasLayer
var menu_panel: PanelContainer
var chat_panel: PanelContainer
var status_label: Label
var chat_log: RichTextLabel
var chat_input: LineEdit
var username_input: LineEdit
var password_input: LineEdit
var virtual_keyboard: GridContainer
var focused_input: LineEdit
var quick_chat_first: Button
var settings_controls: VBoxContainer
var camera_slider: HSlider
var volume_slider: HSlider
var quality_option: OptionButton
var avatar_controls: HBoxContainer
var players_container: VBoxContainer
var muted_users: Dictionary = {}
var volume := 0.8
var camera_sensitivity := 0.65
var menu_open := false
var chat_open := false
var menu_page := 0

func _ready() -> void:
	_load_settings()
	_build_world()
	_build_local_avatar()
	_build_camera()
	network = NetworkScript.new(); add_child(network)
	asset_loader = AssetLoaderScript.new(); add_child(asset_loader)
	asset_loader.progress.connect(_set_status)
	network.status_changed.connect(_on_network_status)
	network.players_updated.connect(_on_players_updated)
	network.chat_message.connect(_on_chat_message)
	_build_hud()
	_set_master_volume(volume)
	_prepare_assets()
	_set_status("DARKZBLOX · lobby em terceira pessoa · 640×480")

func _prepare_assets() -> void:
	await asset_loader.prepare_lobby(self)
	avatar.load_model_or_build_preview()
	avatar.set_loadout(avatar.loadout)

func _build_world() -> void:
	var environment := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new(); var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color("#26384b"); sky_material.sky_horizon_color = Color("#8a7968")
	sky_material.ground_bottom_color = Color("#211d1a"); sky_material.ground_horizon_color = Color("#665649")
	sky.sky_material = sky_material; env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; env.ambient_light_color = Color("#9ca9b5"); env.ambient_light_energy = 0.55
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.glow_enabled = false; environment.environment = env; add_child(environment)
	var key_light := DirectionalLight3D.new(); key_light.rotation_degrees = Vector3(-48, -25, 0); key_light.light_color = Color("#ffe0b5"); key_light.light_energy = 1.2; key_light.shadow_enabled = false; add_child(key_light)
	# Architectural shell; high-detail furniture and avatar meshes are downloaded as GLB assets.
	_add_box(Vector3(10, .28, 10), Vector3(0, -.18, 0), Color("#302820"))
	_add_box(Vector3(10, .25, 10), Vector3(0, 4.2, 0), Color("#211e1b"))
	_add_box(Vector3(.24, 4.2, 10), Vector3(-5, 1.9, 0), Color("#4c4137"))
	_add_box(Vector3(.24, 4.2, 10), Vector3(5, 1.9, 0), Color("#4c4137"))
	_add_box(Vector3(10, 4.2, .24), Vector3(0, 1.9, -5), Color("#493c31"))
	_add_box(Vector3(10, 4.2, .24), Vector3(0, 1.9, 5), Color("#493c31"))
	for x in [-4.72, 4.72]:
		_add_box(Vector3(.11, .18, 9.7), Vector3(x, .05, 0), Color("#ad8756"))
		_add_box(Vector3(.1, .18, 9.7), Vector3(x, 3.85, 0), Color("#ad8756"))
	for x in [-4.25, 4.25]:
		_add_box(Vector3(.38, 3.7, .38), Vector3(x, 1.85, -4.25), Color("#5e4632"))
		_add_box(Vector3(.38, 3.7, .38), Vector3(x, 1.85, 4.25), Color("#5e4632"))
	_add_box(Vector3(5.4, .035, 3.1), Vector3(0, .005, .65), Color("#392b25"))
	_add_box(Vector3(2.6, 2.7, .12), Vector3(0, 1.9, -4.82), Color("#121416"))
	_add_box(Vector3(2.48, .055, .13), Vector3(0, 3.27, -4.7), Color("#bd9b61"))
	_add_box(Vector3(2.48, .055, .13), Vector3(0, .53, -4.7), Color("#bd9b61"))
	# Lobby elevator: framed twin doors and an illuminated call indicator.
	_add_box(Vector3(3.15, 3.55, .22), Vector3(0, 1.78, -4.72), Color("#151719"))
	_add_box(Vector3(1.34, 2.72, .10), Vector3(-.69, 1.42, -4.56), Color("#51463d"))
	_add_box(Vector3(1.34, 2.72, .10), Vector3(.69, 1.42, -4.56), Color("#51463d"))
	_add_box(Vector3(.07, 2.75, .12), Vector3(0, 1.42, -4.49), Color("#c8a66a"))
	_add_box(Vector3(3.1, .09, .18), Vector3(0, 3.2, -4.53), Color("#c8a66a"))
	_add_box(Vector3(.28, .68, .12), Vector3(1.85, 1.55, -4.48), Color("#232930"))
	_add_box(Vector3(.12, .12, .04), Vector3(1.85, 1.78, -4.39), Color("#00B06F"))

func _build_local_avatar() -> void:
	avatar = AvatarScript.new(); avatar.name = "LocalAvatar"; add_child(avatar); avatar.position = Vector3.ZERO

func _build_camera() -> void:
	camera_pivot = Node3D.new(); camera_pivot.position = Vector3(0, 1.15, 0); avatar.add_child(camera_pivot)
	camera = Camera3D.new(); camera.position = Vector3(0, .35, camera_distance); camera.current = true; camera_pivot.add_child(camera)

func _build_hud() -> void:
	hud = CanvasLayer.new(); add_child(hud)
	var layer := Control.new(); layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); hud.add_child(layer)
	var topbar := HBoxContainer.new(); topbar.position = Vector2(8, 8); topbar.add_theme_constant_override("separation", 7); layer.add_child(topbar)
	var menu_button := _button("☰", Vector2(48, 46)); menu_button.pressed.connect(_toggle_menu); topbar.add_child(menu_button)
	var chat_button := _button("▤", Vector2(48, 46)); chat_button.pressed.connect(_toggle_chat); topbar.add_child(chat_button)
	var brand := Label.new(); brand.text = "DARKZBLOX"; brand.position = Vector2(128, 21); brand.add_theme_font_size_override("font_size", 17); layer.add_child(brand)
	status_label = Label.new(); status_label.position = Vector2(8, 446); status_label.size = Vector2(620, 28); status_label.add_theme_font_size_override("font_size", 13); status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; layer.add_child(status_label)
	_build_chat(layer)
	_build_pause(layer)
	_build_login(layer)

func _build_chat(parent: Control) -> void:
	chat_panel = PanelContainer.new(); chat_panel.position = Vector2(8, 62); chat_panel.size = Vector2(300, 226); chat_panel.visible = false; _style_panel(chat_panel); parent.add_child(chat_panel)
	var column := VBoxContainer.new(); chat_panel.add_child(column)
	var title := Label.new(); title.text = "CHAT DA SALA"; title.add_theme_font_size_override("font_size", 13); column.add_child(title)
	chat_log = RichTextLabel.new(); chat_log.custom_minimum_size = Vector2(272, 78); chat_log.scroll_following = true; column.add_child(chat_log)
	var row := HBoxContainer.new(); column.add_child(row)
	chat_input = LineEdit.new(); chat_input.placeholder_text = "Mensagem (até 180 caracteres)"; chat_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL; row.add_child(chat_input)
	var send := _button("↑", Vector2(42, 38)); send.pressed.connect(_send_chat); row.add_child(send)
	var quick_chat := GridContainer.new(); quick_chat.columns = 3; quick_chat.add_theme_constant_override("h_separation", 4); quick_chat.add_theme_constant_override("v_separation", 4); column.add_child(quick_chat)
	for phrase in ["Olá!", "Vamos!", "Obrigado!", "Preciso de ajuda", "Aguardem", "GG!"]:
		var quick := _button(phrase, Vector2(82, 29)); quick.add_theme_font_size_override("font_size", 12); quick.pressed.connect(_send_quick_phrase.bind(phrase)); quick_chat.add_child(quick)
		if quick_chat_first == null: quick_chat_first = quick

func _build_pause(parent: Control) -> void:
	menu_panel = PanelContainer.new(); menu_panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER); menu_panel.position = Vector2(-244, -198); menu_panel.size = Vector2(488, 396); menu_panel.visible = false; _style_panel(menu_panel); parent.add_child(menu_panel)
	var column := VBoxContainer.new(); column.add_theme_constant_override("separation", 9); menu_panel.add_child(column)
	var title := Label.new(); title.text = "DARKZBLOX  /  MENU"; title.add_theme_font_size_override("font_size", 21); column.add_child(title)
	var tabs := HBoxContainer.new(); column.add_child(tabs)
	var settings := _button("Configurações", Vector2(142, 40)); settings.name = "SettingsTab"; settings.pressed.connect(_show_settings); tabs.add_child(settings)
	var help := _button("Controles", Vector2(115, 40)); help.name = "HelpTab"; help.pressed.connect(_show_controls); tabs.add_child(help)
	var player_list := _button("Jogadores", Vector2(105, 40)); player_list.name = "PlayersTab"; player_list.pressed.connect(_show_players); tabs.add_child(player_list)
	var appearance_tab := _button("Avatar", Vector2(78, 40)); appearance_tab.name = "AppearanceTab"; appearance_tab.pressed.connect(_show_appearance); tabs.add_child(appearance_tab)
	var menu_body := Label.new(); menu_body.name = "MenuBody"; menu_body.text = "Lobby em terceira pessoa. Os jogadores exibidos vêm da sala online."; menu_body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; menu_body.custom_minimum_size = Vector2(0, 48); column.add_child(menu_body)
	players_container = VBoxContainer.new(); players_container.name = "PlayersContainer"; players_container.add_theme_constant_override("separation", 4); column.add_child(players_container)
	avatar_controls = HBoxContainer.new(); avatar_controls.name = "AvatarControls"; avatar_controls.visible = false; column.add_child(avatar_controls)
	var skin_button := _button("Tom de pele", Vector2(112, 38)); skin_button.pressed.connect(func(): _cycle_appearance("skinTone")); avatar_controls.add_child(skin_button)
	var shirt_button := _button("Camisa", Vector2(88, 38)); shirt_button.pressed.connect(func(): _cycle_appearance("shirtColor")); avatar_controls.add_child(shirt_button)
	var pants_button := _button("Calça", Vector2(82, 38)); pants_button.pressed.connect(func(): _cycle_appearance("pantsColor")); avatar_controls.add_child(pants_button)
	settings_controls = VBoxContainer.new(); settings_controls.name = "SettingsControls"; settings_controls.visible = false; settings_controls.add_theme_constant_override("separation", 3); column.add_child(settings_controls)
	var camera_label := Label.new(); camera_label.text = "SENSIBILIDADE DA CÂMERA"; settings_controls.add_child(camera_label)
	camera_slider = HSlider.new(); camera_slider.min_value = 0.15; camera_slider.max_value = 1.5; camera_slider.step = 0.05; camera_slider.value = camera_sensitivity; camera_slider.custom_minimum_size = Vector2(0, 24); camera_slider.value_changed.connect(_set_camera_sensitivity); settings_controls.add_child(camera_slider)
	var volume_label := Label.new(); volume_label.text = "VOLUME GERAL"; settings_controls.add_child(volume_label)
	volume_slider = HSlider.new(); volume_slider.min_value = 0.0; volume_slider.max_value = 1.0; volume_slider.step = 0.05; volume_slider.value = volume; volume_slider.custom_minimum_size = Vector2(0, 24); volume_slider.value_changed.connect(_set_master_volume); settings_controls.add_child(volume_slider)
	var quality_row := HBoxContainer.new(); settings_controls.add_child(quality_row)
	var quality_label := Label.new(); quality_label.text = "QUALIDADE GRÁFICA"; quality_row.add_child(quality_label)
	quality_option = OptionButton.new(); quality_option.add_item("Baixa · R36S"); quality_option.add_item("Média"); quality_option.add_item("Alta"); quality_option.select(0); quality_option.item_selected.connect(func(_index: int): quality_option.select(0)); quality_option.custom_minimum_size = Vector2(150, 32); quality_row.add_child(quality_option)
	quality_option.set_item_disabled(1, true); quality_option.set_item_disabled(2, true)
	var actions := HBoxContainer.new(); column.add_child(actions)
	var resume := _button("Continuar", Vector2(112, 44)); resume.pressed.connect(_toggle_menu); actions.add_child(resume)
	var reset := _button("Reiniciar", Vector2(112, 44)); reset.pressed.connect(_reset_avatar); actions.add_child(reset)
	var leave := _button("Sair", Vector2(90, 44)); leave.pressed.connect(_leave); actions.add_child(leave)

func _build_login(parent: Control) -> void:
	var panel := PanelContainer.new(); panel.name = "LoginPanel"; panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER); panel.position = Vector2(-190, -170); panel.size = Vector2(380, 340); _style_panel(panel); parent.add_child(panel)
	var column := VBoxContainer.new(); column.add_theme_constant_override("separation", 7); panel.add_child(column)
	var title := Label.new(); title.text = "DARK LOGIN"; title.add_theme_font_size_override("font_size", 22); column.add_child(title)
	username_input = LineEdit.new(); username_input.placeholder_text = "Nome de usuário"; username_input.focus_entered.connect(func(): focused_input = username_input); column.add_child(username_input)
	password_input = LineEdit.new(); password_input.placeholder_text = "Senha"; password_input.secret = true; password_input.focus_entered.connect(func(): focused_input = password_input); column.add_child(password_input)
	var login := _button("Entrar", Vector2(0, 42)); login.size_flags_horizontal = Control.SIZE_EXPAND_FILL; login.pressed.connect(_login); column.add_child(login)
	var register := _button("Criar conta", Vector2(0, 40)); register.size_flags_horizontal = Control.SIZE_EXPAND_FILL; register.pressed.connect(_register); column.add_child(register)
	virtual_keyboard = GridContainer.new(); virtual_keyboard.columns = 8; virtual_keyboard.add_theme_constant_override("h_separation", 2); virtual_keyboard.add_theme_constant_override("v_separation", 2); column.add_child(virtual_keyboard)
	for character in "abcdefghijklmnopqrstuvwxyz0123456789":
		var key := _button(character, Vector2(35, 27)); key.add_theme_font_size_override("font_size", 12); key.pressed.connect(func(): _type_character(character)); virtual_keyboard.add_child(key)
	var backspace := _button("⌫", Vector2(35, 27)); backspace.pressed.connect(_backspace); virtual_keyboard.add_child(backspace)
	var space := _button("_", Vector2(35, 27)); space.pressed.connect(func(): _type_character("_")); virtual_keyboard.add_child(space)
	var done := _button("OK", Vector2(35, 27)); done.pressed.connect(func(): login.grab_focus()); virtual_keyboard.add_child(done)

func _process(delta: float) -> void:
	var movement := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	var camera_axis := Input.get_vector("camera_left", "camera_right", "camera_up", "camera_down")
	yaw -= camera_axis.x * camera_sensitivity * delta * 2.4
	pitch = clampf(pitch + camera_axis.y * camera_sensitivity * delta * 1.7, -0.6, 0.35)
	camera_pivot.rotation.y = yaw; camera_pivot.rotation.x = pitch
	var direction := Vector3(movement.x, 0, movement.y).rotated(Vector3.UP, yaw)
	var movement_enabled := not menu_open and not chat_open and not username_input.has_focus() and not password_input.has_focus() and not _login_visible()
	if movement_enabled:
		avatar.position += direction * delta * 6.0
		if direction.length() > .01: avatar.rotation.y = atan2(direction.x, direction.z)
	else:
		direction = Vector3.ZERO
	avatar.animate_idle(delta)
	camera.position = Vector3(0, .28, camera_distance)
	send_elapsed += delta
	if send_elapsed >= MOVEMENT_INTERVAL:
		send_elapsed = 0.0
		if network and network.connected:
			network.send_input(direction.x, direction.z, false)
	for id in remote_players:
		var item: Dictionary = remote_players[id]
		var node: Node3D = item.node
		node.position = node.position.lerp(item.target, minf(1.0, delta * 10.0))
	if Input.is_action_just_pressed("pause_game"): _toggle_menu()
	if Input.is_action_just_pressed("ui_cancel"):
		if chat_open: _toggle_chat()
		elif menu_open: _toggle_menu()
	if Input.is_action_just_pressed("toggle_chat"): _toggle_chat()
	if Input.is_action_just_pressed("interact"): _interact_lobby()
	if Input.is_action_just_pressed("quick_action"):
		if not menu_open: _toggle_menu()
		menu_page = 3; _show_appearance()
	if Input.is_action_just_pressed("previous_panel"): _cycle_menu_panel(-1)
	if Input.is_action_just_pressed("next_panel"): _cycle_menu_panel(1)

func _on_players_updated(players: Array) -> void:
	var current_ids := {}
	for player_data in players:
		var id := String(player_data.get("id", "")); if id.is_empty(): continue
		current_ids[id] = true
		var pos: Dictionary = player_data.get("position", {})
		if id == String(network.profile.get("id", "")):
			var authoritative := Vector3(float(pos.get("x", 0)), float(pos.get("y", 0)), float(pos.get("z", 0)))
			avatar.position = avatar.position.lerp(authoritative, 0.22)
			continue
		if not remote_players.has(id):
			var remote := AvatarScript.new(); remote.name = "Player_" + id; add_child(remote)
			remote_players[id] = {"node": remote, "target": Vector3.ZERO, "username": String(player_data.get("username", id))}
		remote_players[id].target = Vector3(float(pos.get("x", 0)), float(pos.get("y", 0)), float(pos.get("z", 0)))
	for id in remote_players.keys():
		if not current_ids.has(id):
			remote_players[id].node.queue_free(); remote_players.erase(id)
	if menu_open: _show_players()

func _on_chat_message(message: Dictionary) -> void:
	var username := String(message.get("username", "Jogador"))
	if muted_users.has(username): return
	chat_log.append_text("[b]%s:[/b] %s\n" % [username, String(message.get("body", ""))])

func _on_network_status(state: String, message: String) -> void:
	_set_status(message)

func _toggle_menu() -> void:
	menu_open = not menu_open; menu_panel.visible = menu_open
	if menu_open: _show_players()
	if menu_open:
		menu_page = 0
		var players_tab := menu_panel.find_child("PlayersTab", true, false) as Control
		if players_tab: players_tab.grab_focus()

func _cycle_menu_panel(direction: int) -> void:
	if not menu_open: _toggle_menu()
	menu_page = posmod(menu_page + direction, 4)
	match menu_page:
		0: _show_players()
		1: _show_settings()
		2: _show_controls()
		3: _show_appearance()

func _interact_lobby() -> void:
	if absf(avatar.position.x) < 2.3 and avatar.position.z < -2.0:
		_set_status("Elevador encontrado · solicitando acesso à sala…")
		var result := await network.connect_room()
		if not result.get("ok", false): _set_status(String(result.get("error", "A experiência ainda não foi publicada.")))
	else:
		_set_status("Aproxime-se das portas do elevador para entrar na sala.")

func _toggle_chat() -> void:
	chat_open = not chat_open; chat_panel.visible = chat_open
	if chat_open:
		if quick_chat_first: quick_chat_first.grab_focus()
		else: chat_input.grab_focus()

func _show_players() -> void:
	settings_controls.visible = false; avatar_controls.visible = false; players_container.visible = true
	var label := menu_panel.find_child("MenuBody", true, false) as Label
	for child in players_container.get_children(): child.queue_free()
	if remote_players.is_empty():
		if label: label.text = "JOGADORES NA SALA\nNenhum outro jogador confirmado pelo servidor."
		return
	if label: label.text = "JOGADORES NA SALA · PRESENÇA REAL DO SERVIDOR"
	for player in remote_players.values():
		var username := String(player.get("username", "Jogador"))
		var row := HBoxContainer.new(); players_container.add_child(row)
		var name_label := Label.new(); name_label.text = username; name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL; row.add_child(name_label)
		var add_button := _button("Adicionar", Vector2(94, 32)); add_button.disabled = username.is_empty() or username == String(network.profile.get("username", "")); add_button.pressed.connect(_add_friend.bind(username, add_button)); row.add_child(add_button)
		var mute_button := _button("Ativar" if muted_users.has(username) else "Silenciar", Vector2(94, 32)); mute_button.pressed.connect(_toggle_mute.bind(username, mute_button)); row.add_child(mute_button)

func _add_friend(username: String, button: Button) -> void:
	button.disabled = true
	var result := await network.request_friend(username)
	if result.get("ok", false):
		button.text = "Enviado"
		_set_status("Solicitação de amizade enviada para " + username + ".")
	else:
		button.disabled = false
		_set_status(String(result.get("error", "Não foi possível adicionar " + username + ".")))

func _toggle_mute(username: String, button: Button) -> void:
	if muted_users.has(username): muted_users.erase(username)
	else: muted_users[username] = true
	button.text = "Ativar" if muted_users.has(username) else "Silenciar"
	_set_status(username + (" foi silenciado neste dispositivo." if muted_users.has(username) else " foi reativado."))

func _show_settings() -> void:
	avatar_controls.visible = false; settings_controls.visible = true; players_container.visible = false
	var label := menu_panel.find_child("MenuBody", true, false) as Label
	if label: label.text = "CONFIGURAÇÕES DO CLIENTE PORTÁTIL\nQualidade limitada para manter estabilidade em 640×480."
	camera_slider.grab_focus()

func _show_controls() -> void:
	settings_controls.visible = false; avatar_controls.visible = false; players_container.visible = false
	var label := menu_panel.find_child("MenuBody", true, false) as Label
	if label: label.text = "D-PAD: navegar / mover\nANALÓGICO ESQUERDO: mover\nANALÓGICO DIREITO: orbitar câmera\nB: confirmar · A: voltar\nX: interagir · Y: ação rápida\nL/R: trocar painel\nSTART: menu · SELECT: chat"

func _show_appearance() -> void:
	settings_controls.visible = false; avatar_controls.visible = true; players_container.visible = false
	var label := menu_panel.find_child("MenuBody", true, false) as Label
	if label: label.text = "AVATAR COMPARTILHADO\nUse os botões abaixo para alternar pele, camisa e calça. As alterações são salvas no DARK LOGIN e carregadas na Web e no R36S."
	var skin_button := avatar_controls.get_child(0) as Control
	if skin_button: skin_button.grab_focus()

func _cycle_appearance(slot: String) -> void:
	var palettes := {
		"skinTone": ["#C78F6B", "#8D5D45", "#E8BE98", "#5E4034", "#D69B78"],
		"shirtColor": ["#263D55", "#A64435", "#267A61", "#6D4D85", "#D4B15B"],
		"pantsColor": ["#25282E", "#465569", "#3B4638", "#4B3440"]
	}
	if not palettes.has(slot): return
	var next := avatar.loadout.duplicate(true)
	var choices: Array = palettes[slot]
	var current := String(next.get(slot, choices[0]))
	var index := choices.find(current)
	next[slot] = choices[(index + 1) % choices.size()]
	avatar.set_loadout(next)
	_set_status("Salvando aparência…")
	var result := await network.save_appearance(next)
	if result.get("ok", false): _set_status("Aparência sincronizada na conta.")
	else: _set_status("Aparência aplicada localmente. " + String(result.get("error", "Faça login para sincronizar.")))

func _send_quick_phrase(phrase: String) -> void:
	chat_input.text = phrase
	_send_chat()

func _send_chat() -> void:
	if chat_input.text.strip_edges().is_empty(): return
	if not network.send_chat(chat_input.text): _set_status("Chat indisponível: conecte-se a uma sala publicada.")
	chat_input.clear()

func _login_visible() -> bool:
	var panel := hud.find_child("LoginPanel", true, false) as Control
	return panel != null and panel.visible

func _set_camera_sensitivity(value: float) -> void:
	camera_sensitivity = clampf(value, 0.15, 1.5)
	_save_settings()

func _set_master_volume(value: float) -> void:
	volume = clampf(value, 0.0, 1.0)
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(volume, 0.0001)))
	_save_settings()

func _load_settings() -> void:
	var config := ConfigFile.new()
	var error := config.load(SETTINGS_PATH)
	if error != OK and error != ERR_FILE_NOT_FOUND:
		push_warning("DARKZBLOX: não foi possível ler as preferências locais.")
	camera_sensitivity = clampf(float(config.get_value("controls", "camera_sensitivity", camera_sensitivity)), 0.15, 1.5)
	volume = clampf(float(config.get_value("audio", "volume", volume)), 0.0, 1.0)

func _save_settings() -> void:
	var directory := ProjectSettings.globalize_path("user://darkzblox")
	var directory_error := DirAccess.make_dir_recursive_absolute(directory)
	if directory_error != OK and directory_error != ERR_ALREADY_EXISTS:
		push_warning("DARKZBLOX: não foi possível criar a pasta de preferências.")
		return
	var config := ConfigFile.new()
	config.set_value("controls", "camera_sensitivity", camera_sensitivity)
	config.set_value("audio", "volume", volume)
	var save_error := config.save(SETTINGS_PATH)
	if save_error != OK:
		push_warning("DARKZBLOX: não foi possível salvar as preferências locais.")

func _login() -> void:
	var result := await network.login(username_input.text.strip_edges(), password_input.text)
	if result.get("ok", false):
		var panel := hud.find_child("LoginPanel", true, false)
		if panel: panel.hide()
		await _load_saved_appearance()
		_set_status("DARK LOGIN conectado. Vá até o elevador e pressione X para pedir entrada na sala.")
	else: _set_status(String(result.get("error", "Falha no DARK LOGIN.")))

func _register() -> void:
	var result := await network.register(username_input.text.strip_edges(), password_input.text)
	if result.get("ok", false): await _login()
	else: _set_status(String(result.get("error", "Não foi possível criar a conta.")))

func _load_saved_appearance() -> void:
	var result := await network.get_appearance()
	if result.get("ok", false) and result.get("loadout") is Dictionary:
		avatar.set_loadout(result.loadout)
		_set_status("DARK LOGIN conectado · avatar sincronizado.")

func _type_character(value: String) -> void:
	if focused_input: focused_input.text += value; focused_input.caret_column = focused_input.text.length()

func _backspace() -> void:
	if focused_input and not focused_input.text.is_empty(): focused_input.text = focused_input.text.substr(0, focused_input.text.length() - 1)

func _reset_avatar() -> void:
	if network.connected:
		if not network.send_respawn(): _set_status("Não foi possível solicitar respawn ao servidor.")
	else:
		_set_status("Entre em uma sala publicada para reiniciar o personagem no servidor.")
	_toggle_menu()

func _leave() -> void:
	network.disconnect_room(); get_tree().change_scene_to_file("res://scenes/Main.tscn")

func _set_status(message: String) -> void:
	if status_label: status_label.text = message

func _button(caption: String, minimum: Vector2) -> Button:
	var button := Button.new(); button.text = caption; button.custom_minimum_size = minimum; button.focus_mode = Control.FOCUS_ALL
	button.add_theme_font_size_override("font_size", 15)
	button.add_theme_color_override("font_color", Color("#FFFFFF"))
	button.add_theme_color_override("font_hover_color", Color("#FFFFFF"))
	button.add_theme_color_override("font_pressed_color", Color("#FFFFFF"))
	var normal := StyleBoxFlat.new(); normal.bg_color = Color(0.075, 0.082, 0.09, 0.94); normal.border_color = Color(1, 1, 1, 0.16); normal.set_border_width_all(1); normal.set_corner_radius_all(8); normal.content_margin_left = 10; normal.content_margin_right = 10
	var hover := normal.duplicate() as StyleBoxFlat; hover.bg_color = Color(0.16, 0.17, 0.19, 0.98)
	var pressed := normal.duplicate() as StyleBoxFlat; pressed.bg_color = Color(0.0, 0.69, 0.44, 0.95)
	var focus := hover.duplicate() as StyleBoxFlat; focus.border_color = Color.WHITE; focus.set_border_width_all(2)
	button.add_theme_stylebox_override("normal", normal); button.add_theme_stylebox_override("hover", hover); button.add_theme_stylebox_override("pressed", pressed); button.add_theme_stylebox_override("focus", focus)
	return button

func _style_panel(panel: PanelContainer) -> void:
	var style := StyleBoxFlat.new(); style.bg_color = Color(0.055, 0.06, 0.07, 0.94); style.border_color = Color(1, 1, 1, 0.14); style.set_border_width_all(1); style.set_corner_radius_all(12); style.content_margin_left = 12; style.content_margin_right = 12; style.content_margin_top = 10; style.content_margin_bottom = 10
	panel.add_theme_stylebox_override("panel", style)

func _add_box(size: Vector3, position: Vector3, tint: Color) -> void:
	var mesh_instance := MeshInstance3D.new(); var mesh := BoxMesh.new(); mesh.size = size; mesh_instance.mesh = mesh; mesh_instance.position = position
	var material := StandardMaterial3D.new(); material.albedo_color = tint; material.roughness = .86; mesh_instance.material_override = material; add_child(mesh_instance)
