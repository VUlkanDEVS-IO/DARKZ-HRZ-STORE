extends Node3D
class_name DARKZAvatar

const DEFAULT_LOADOUT := {
	"body": "r15-lite", "skinTone": "#C78F6B", "partColors": {}, "shirtColor": "#263D55", "pantsColor": "#25282E", "head": "", "hair": "",
	"face": "", "shirt": "", "pants": "", "shoes": "", "accessories": [], "emotes": ["wave"]
}

var loadout: Dictionary = DEFAULT_LOADOUT.duplicate(true)
var rig_root: Node3D
var walk_phase := 0.0
var model_loaded := false
var imported_animation: AnimationPlayer

func _ready() -> void:
	load_model_or_build_preview()

func load_model_or_build_preview() -> void:
	if rig_root:
		rig_root.queue_free()
		rig_root = null
	model_loaded = false
	for child in get_children():
		if child is Node3D and child.name != "RigRoot": child.queue_free()
	var avatar_folder := "user://darkzblox/assets/avatars"
	var candidate := _find_model("res://assets/kenney-blocky-characters")
	if candidate.is_empty(): candidate = _find_model(avatar_folder)
	if not candidate.is_empty():
		var gltf := GLTFDocument.new()
		var state := GLTFState.new()
		if gltf.append_from_file(candidate, state) == OK:
			var imported := gltf.generate_scene(state)
			if imported:
				imported.name = "KenneyAvatar"
				add_child(imported)
				imported.scale = Vector3.ONE * 0.92
				model_loaded = true
				var players := imported.find_children("*", "AnimationPlayer", true, false)
				if not players.is_empty():
					imported_animation = players[0] as AnimationPlayer
					var animations := imported_animation.get_animation_list()
					if not animations.is_empty(): imported_animation.play(animations[0])
				_apply_skin_materials(imported)
				return
	_build_r6_style_preview()

func set_loadout(next: Dictionary) -> void:
	loadout = DEFAULT_LOADOUT.duplicate(true)
	for key in next: loadout[key] = next[key]
	if model_loaded:
		_apply_skin_materials(self)
	else:
		_build_r6_style_preview()

func _apply_skin_materials(root: Node) -> void:
	# Keep every imported PBR map. Apply color only to surfaces with a recognizable slot name.
	var fallback_skin := Color(String(loadout.get("skinTone", "#C78F6B")))
	var colors: Dictionary = loadout.get("partColors", {})
	for node in root.find_children("*", "MeshInstance3D", true, false):
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh == null: continue
		for surface_index in range(mesh_node.mesh.get_surface_count()):
			var source := mesh_node.mesh.surface_get_material(surface_index)
			var slot_name := (mesh_node.name + " " + mesh_node.mesh.surface_get_name(surface_index) + " " + (source.resource_name if source else "")).to_lower()
			var tint := Color.WHITE
			if "hair" in slot_name: tint = Color("#2B211E")
			elif "shoe" in slot_name or "foot" in slot_name: tint = Color("#17191D")
			elif "pant" in slot_name or "trouser" in slot_name: tint = Color(String(loadout.get("pantsColor", "#25282E")))
			elif "shirt" in slot_name or "torso" in slot_name or "top" in slot_name: tint = Color(String(loadout.get("shirtColor", "#263D55")))
			elif "head" in slot_name or "face" in slot_name: tint = Color(String(colors.get("head", fallback_skin)))
			elif "leftarm" in slot_name or "left_arm" in slot_name: tint = Color(String(colors.get("leftArm", fallback_skin)))
			elif "rightarm" in slot_name or "right_arm" in slot_name: tint = Color(String(colors.get("rightArm", fallback_skin)))
			elif "arm" in slot_name or "hand" in slot_name: tint = fallback_skin
			else: continue
			var material: StandardMaterial3D
			if source is StandardMaterial3D: material = (source as StandardMaterial3D).duplicate() as StandardMaterial3D
			else: material = StandardMaterial3D.new()
			material.albedo_color = material.albedo_color * tint
			mesh_node.set_surface_override_material(surface_index, material)

func _build_r6_style_preview() -> void:
	# A temporary rig is only used until the CC0 Kenney GLB is downloaded.
	if rig_root: rig_root.queue_free()
	var skin := StandardMaterial3D.new()
	skin.albedo_color = Color(String(loadout.get("skinTone", "#C78F6B")))
	var colors: Dictionary = loadout.get("partColors", {})
	var shirt := StandardMaterial3D.new(); shirt.albedo_color = Color(String(loadout.get("shirtColor", "#263D55")))
	var pants := StandardMaterial3D.new(); pants.albedo_color = Color(String(loadout.get("pantsColor", "#25282E")))
	var head_skin := StandardMaterial3D.new(); head_skin.albedo_color = Color(String(colors.get("head", loadout.get("skinTone", "#C78F6B"))))
	var torso := StandardMaterial3D.new(); torso.albedo_color = Color(String(colors.get("torso", loadout.get("shirtColor", "#263D55"))))
	var left_arm := StandardMaterial3D.new(); left_arm.albedo_color = Color(String(colors.get("leftArm", loadout.get("skinTone", "#C78F6B"))))
	var right_arm := StandardMaterial3D.new(); right_arm.albedo_color = Color(String(colors.get("rightArm", loadout.get("skinTone", "#C78F6B"))))
	rig_root = Node3D.new(); add_child(rig_root)
	_add_rounded_box(rig_root, Vector3(0, 1.48, 0), Vector3(.74, .82, .38), torso)
	_add_sphere(rig_root, Vector3(0, 2.15, 0), .25, head_skin)
	_add_rounded_box(rig_root, Vector3(-.48, 1.45, 0), Vector3(.22, .72, .24), left_arm)
	_add_rounded_box(rig_root, Vector3(.48, 1.45, 0), Vector3(.22, .72, .24), right_arm)
	for side in [-1.0, 1.0]:
		_add_rounded_box(rig_root, Vector3(side * .20, .58, 0), Vector3(.29, .9, .32), pants)

func _add_rounded_box(parent: Node3D, at: Vector3, dimensions: Vector3, material: Material) -> void:
	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new(); mesh.size = dimensions
	mesh_instance.mesh = mesh; mesh_instance.material_override = material
	mesh_instance.position = at; parent.add_child(mesh_instance)

func _add_sphere(parent: Node3D, at: Vector3, radius: float, material: Material) -> void:
	var mesh_instance := MeshInstance3D.new()
	var mesh := SphereMesh.new(); mesh.radius = radius; mesh.height = radius * 2; mesh.radial_segments = 16; mesh.rings = 8
	mesh_instance.mesh = mesh; mesh_instance.material_override = material; mesh_instance.position = at; parent.add_child(mesh_instance)

func _find_model(folder: String) -> String:
	var matches: Array[String] = []
	_collect_models(folder, matches)
	if matches.is_empty(): return ""
	matches.sort_custom(func(a: String, b: String) -> bool:
		return _model_rank(a) < _model_rank(b)
	)
	return matches[0]

func _collect_models(folder: String, matches: Array[String]) -> void:
	var directory := DirAccess.open(folder)
	if directory == null: return
	directory.list_dir_begin()
	while true:
		var item := directory.get_next()
		if item.is_empty(): break
		if item.begins_with("."): continue
		var path := folder.path_join(item)
		if directory.current_is_dir(): _collect_models(path, matches)
		elif item.get_extension().to_lower() in ["glb", "gltf"]: matches.append(path)
	directory.list_dir_end()

func _model_rank(path: String) -> int:
	var name := path.get_file().to_lower()
	if "character" in name or "avatar" in name or "player" in name: return 0
	if "human" in name or "person" in name: return 1
	return 2

func animate_idle(delta: float) -> void:
	walk_phase += delta
	if rig_root: rig_root.rotation.y = sin(walk_phase * .45) * .025
