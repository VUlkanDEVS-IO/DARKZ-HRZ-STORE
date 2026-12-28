extends Node
class_name DARKZAssetLoader

signal progress(message: String)
signal asset_loaded(asset_id: String)

const POLYHAVEN_FILES := "https://api.polyhaven.com/files/"
const KENNEY_PACK_URL := "https://kenney.nl/media/pages/assets/blocky-characters/72bdc6be4c-1749547469/kenney_blocky-characters_20.zip"
const LOBBY_ASSETS := [
	{"id": "Sofa_01", "position": Vector3(-2.25, 0, 1.05), "rotation": 0.0},
	{"id": "Sofa_01", "position": Vector3(2.25, 0, 1.05), "rotation": PI},
	{"id": "ArmChair_01", "position": Vector3(-1.8, 0, -1.35), "rotation": 0.15},
	{"id": "ArmChair_01", "position": Vector3(1.8, 0, -1.35), "rotation": -0.15},
	{"id": "ClassicConsole_01", "position": Vector3(0, 0, 3.05), "rotation": PI},
	{"id": "WoodenTable_02", "position": Vector3(-3.25, 0, 1.7), "rotation": 0.0},
	{"id": "Shelf_01", "position": Vector3(3.25, 0, -2.1), "rotation": PI},
	{"id": "GothicCabinet_01", "position": Vector3(-3.35, 0, -2.25), "rotation": 0.0},
	{"id": "lantern_chandelier_01", "position": Vector3(0, 3.0, -0.65), "rotation": 0.0}
]

func prepare_lobby(parent: Node3D) -> void:
	progress.emit("Preparando modelos PBR CC0 (Poly Haven)…")
	var pending: Array[Dictionary] = []
	for item in LOBBY_ASSETS:
		pending.append({"item": item, "request": _load_polyhaven_model(String(item.id))})
	for task in pending:
		var scene: Node3D = await task.request
		if scene:
			scene.position = task.item.position
			scene.rotation.y = float(task.item.rotation)
			parent.add_child(scene)
			asset_loaded.emit(String(task.item.id))
	progress.emit("Modelos CC0 do lobby prontos.")
	await install_kenney_avatars()

func install_kenney_avatars() -> void:
	var avatar_dir := "user://darkzblox/assets/avatars"
	if _contains_model("res://assets/kenney-blocky-characters"):
		progress.emit("Personagens Kenney CC0 disponíveis offline no pacote do jogo.")
		return
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(avatar_dir))
	if _contains_model(avatar_dir): return
	progress.emit("Baixando pacote de avatares Kenney Blocky Characters (CC0)…")
	var zip_bytes := await _http_get(KENNEY_PACK_URL)
	if zip_bytes.is_empty():
		progress.emit("Pacote de avatar indisponível; o lobby continua sem bloquear.")
		return
	if zip_bytes.size() > 32 * 1024 * 1024:
		progress.emit("Pacote Kenney excede o limite de 32 MiB e foi rejeitado.")
		return
	var zip_path := "user://darkzblox/assets/kenney_blocky-characters_20.zip"
	_write_bytes(zip_path, zip_bytes)
	var reader := ZIPReader.new()
	if reader.open(zip_path) != OK:
		progress.emit("Não foi possível abrir o pacote de avatares.")
		return
	var extracted_bytes := 0
	for entry in reader.get_files():
		var relative := String(entry).replace("\\", "/")
		var parts := relative.split("/", false)
		if relative.begins_with("/") or relative.contains(":") or parts.is_empty() or parts.has("..") or parts.has("."):
			progress.emit("Entrada insegura rejeitada no pacote Kenney: " + relative)
			continue
		var extension := relative.get_extension().to_lower()
		if extension not in ["glb", "gltf", "bin", "png", "jpg", "jpeg", "webp"]: continue
		var bytes := reader.read_file(entry)
		extracted_bytes += bytes.size()
		if extracted_bytes > 64 * 1024 * 1024:
			progress.emit("Extração Kenney excedeu o orçamento de 64 MiB; interrompida.")
			break
		var output := avatar_dir.path_join(relative)
		_write_bytes(output, bytes)
	reader.close()
	if _contains_model(avatar_dir): progress.emit("Pacote de personagens Kenney instalado (CC0 1.0).")
	else: progress.emit("Pacote Kenney obtido; nenhum GLB/Gltf compatível foi localizado no ZIP.")

func _load_polyhaven_model(asset_id: String) -> Node3D:
	var folder := "user://darkzblox/assets/polyhaven/%s" % asset_id
	var local_scene := "res://assets/polyhaven/%s/model.gltf" % asset_id
	if not FileAccess.file_exists(local_scene):
		local_scene = folder.path_join("model.gltf")
	if not FileAccess.file_exists(local_scene):
		var manifest_bytes := await _http_get(POLYHAVEN_FILES + asset_id.uri_encode())
		if manifest_bytes.is_empty(): return null
		var manifest: Variant = JSON.parse_string(manifest_bytes.get_string_from_utf8())
		if not manifest is Dictionary: return null
		var gltf_entry: Dictionary = manifest.get("gltf", {}).get("1k", {}).get("gltf", {})
		if not gltf_entry.has("url"): return null
		var document_bytes := await _http_get(String(gltf_entry.url))
		if document_bytes.is_empty(): return null
		var document: Variant = JSON.parse_string(document_bytes.get_string_from_utf8())
		if not document is Dictionary: return null
		var includes: Dictionary = gltf_entry.get("include", {})
		for relative_path in includes:
			var entry: Dictionary = includes[relative_path]
			var file_bytes := await _http_get(String(entry.get("url", "")))
			if file_bytes.is_empty(): continue
			_write_bytes(folder.path_join(String(relative_path)), file_bytes)
		for buffer in document.get("buffers", []):
			if buffer.has("uri"): buffer.uri = _resolve_include(String(buffer.uri), includes)
		for image in document.get("images", []):
			if image.has("uri"): image.uri = _resolve_include(String(image.uri), includes)
		DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(folder))
		var model_file := FileAccess.open(local_scene, FileAccess.WRITE)
		if model_file == null: return null
		model_file.store_string(JSON.stringify(document))
		model_file.close()
	var gltf := GLTFDocument.new()
	var state := GLTFState.new()
	if gltf.append_from_file(local_scene, state) != OK: return null
	var scene := gltf.generate_scene(state)
	if scene:
		scene.scale = Vector3.ONE * 0.001 # Poly Haven model source dimensions are millimetres.
		_set_runtime_quality(scene)
	return scene

func _resolve_include(uri: String, includes: Dictionary) -> String:
	if includes.has(uri): return uri
	var filename := uri.get_file()
	for candidate in includes.keys():
		if String(candidate).get_file() == filename: return String(candidate)
	return uri

func _set_runtime_quality(root: Node) -> void:
	for node in root.find_children("*", "MeshInstance3D", true, false):
		var mesh := node as MeshInstance3D
		mesh.cast_shadow = false
		mesh.gi_mode = GeometryInstance3D.GI_MODE_DISABLED

func _contains_model(folder: String) -> bool:
	return not _find_model_in_folder(folder).is_empty()

func _find_model_in_folder(folder: String) -> String:
	var directory := DirAccess.open(folder)
	if directory == null: return ""
	directory.list_dir_begin()
	while true:
		var item := directory.get_next()
		if item.is_empty(): break
		if item.begins_with("."): continue
		var path := folder.path_join(item)
		if directory.current_is_dir():
			var nested := _find_model_in_folder(path)
			if not nested.is_empty():
				directory.list_dir_end()
				return nested
		elif item.get_extension().to_lower() in ["glb", "gltf"]:
			directory.list_dir_end()
			return path
	directory.list_dir_end()
	return ""

func _http_get(url: String) -> PackedByteArray:
	var request := HTTPRequest.new(); request.timeout = 16.0; add_child(request)
	var headers := PackedStringArray(["User-Agent: DARKZBLOX/0.2 (https://github.com/VUlkanDEVS-IO/DARKZ-HRZ-STORE; R36S asset cache)"])
	var error := request.request(url, headers)
	if error != OK:
		request.queue_free(); return PackedByteArray()
	var response: Array = await request.request_completed
	request.queue_free()
	if response[0] != HTTPRequest.RESULT_SUCCESS or response[1] < 200 or response[1] >= 300:
		return PackedByteArray()
	return response[3]

func _write_bytes(path: String, bytes: PackedByteArray) -> void:
	var parent := path.get_base_dir()
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(parent))
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file:
		file.store_buffer(bytes)
		file.close()
