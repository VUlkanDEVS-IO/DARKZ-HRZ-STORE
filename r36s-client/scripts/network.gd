extends Node
class_name DARKZRoomNetwork

signal status_changed(state: String, message: String)
signal room_event(message: Dictionary)
signal players_updated(players: Array)
signal chat_message(message: Dictionary)
signal authenticated(profile: Dictionary)

const AUTH_BASE := "https://darkz-hrz-store-auth.enzolas140.workers.dev"
const GAME_BASE := "https://darkz-game-runtime.enzolas140.workers.dev"
const PROTOCOL_VERSION := 1
const MOVEMENT_HZ := 12.0

var session_token := ""
var profile: Dictionary = {}
var socket := WebSocketPeer.new()
var connected := false
var connection_requested := false
var reconnect_attempt := 0
var reconnect_elapsed := 0.0
var room_slug := "darkdoors"
var room_id := "main"
var last_players: Array = []

func register(username: String, password: String) -> Dictionary:
	return await _auth_request("/api/auth/register", {"username": username, "password": password})

func login(username: String, password: String) -> Dictionary:
	var result := await _auth_request("/api/auth/login", {"username": username, "password": password})
	if result.get("ok", false) and result.has("token"):
		session_token = String(result.token)
		profile = result.get("user", {})
		authenticated.emit(profile)
	return result

func logout() -> void:
	if not session_token.is_empty():
		await _request_json(AUTH_BASE + "/api/auth/logout", HTTPClient.METHOD_POST, {}, session_token)
	session_token = ""
	profile = {}
	disconnect_room()

func get_profile() -> Dictionary:
	if session_token.is_empty(): return {"ok": false, "error": "login_required"}
	return await _request_json(AUTH_BASE + "/api/profile", HTTPClient.METHOD_GET, {}, session_token)

func get_appearance() -> Dictionary:
	if session_token.is_empty(): return {"ok": false, "error": "login_required"}
	return await _request_json(AUTH_BASE + "/api/profile/appearance", HTTPClient.METHOD_GET, {}, session_token)

func save_appearance(loadout: Dictionary) -> Dictionary:
	if session_token.is_empty(): return {"ok": false, "error": "login_required"}
	return await _request_json(AUTH_BASE + "/api/profile/appearance", HTTPClient.METHOD_PUT, {"loadout": loadout}, session_token)

func request_friend(username: String) -> Dictionary:
	if session_token.is_empty(): return {"ok": false, "error": "login_required"}
	return await _request_json(AUTH_BASE + "/api/friends/request", HTTPClient.METHOD_POST, {"username": username}, session_token)

func connect_room(slug := "darkdoors", id := "main", is_reconnect := false) -> Dictionary:
	if session_token.is_empty():
		return {"ok": false, "error": "Faça login no DARK LOGIN antes de entrar na sala."}
	room_slug = slug
	room_id = id
	if not is_reconnect:
		reconnect_attempt = 0
		reconnect_elapsed = 0.0
	disconnect_room(false)
	socket = WebSocketPeer.new()
	status_changed.emit("connecting", "Solicitando ticket de sala…")
	var ticket_path := "/api/games/%s/rooms/%s/ticket" % [slug.uri_encode(), id.uri_encode()]
	var ticket_result := await _request_json(GAME_BASE + ticket_path, HTTPClient.METHOD_POST, {}, session_token)
	if not ticket_result.get("ok", false) or not ticket_result.has("websocketUrl"):
		var message := String(ticket_result.get("error", "A experiência ainda não está publicada para multiplayer."))
		var response_status := int(ticket_result.get("status", 0))
		var transient := response_status == 0 or response_status == 429 or response_status >= 500 or message in ["http_request_failed", "invalid_server_response"]
		connection_requested = transient
		if transient:
			status_changed.emit("connecting", message + " · nova tentativa automática")
		else:
			status_changed.emit("offline", message)
		return {"ok": false, "error": message, "retrying": transient}
	var error := socket.connect_to_url(String(ticket_result.websocketUrl))
	if error != OK:
		connection_requested = true
		if reconnect_attempt == 0:
			reconnect_attempt = 1
			reconnect_elapsed = 0.0
		status_changed.emit("disconnected", "Não foi possível abrir WebSocket (%s). Tentando novamente…" % error)
		return {"ok": false, "error": "websocket_connect_failed", "retrying": true}
	connection_requested = true
	status_changed.emit("connecting", "Conectando ao servidor autoritativo…")
	return {"ok": true}

func disconnect_room(emit_status := true) -> void:
	connection_requested = false
	connected = false
	if socket.get_ready_state() != WebSocketPeer.STATE_CLOSED:
		socket.close(1000, "client_leave")
	last_players.clear()
	if emit_status: status_changed.emit("offline", "Desconectado da sala.")

func send_ready() -> bool:
	return _send({"type": "ready"})

func send_respawn() -> bool:
	return _send({"type": "respawn"})

func send_input(axis_x: float, axis_z: float, jump := false) -> bool:
	return _send({"type": "input", "axisX": clampf(axis_x, -1.0, 1.0), "axisZ": clampf(axis_z, -1.0, 1.0), "jump": jump})

func send_chat(body: String) -> bool:
	var clean := body.strip_edges()
	if clean.is_empty() or clean.length() > 180: return false
	return _send({"type": "chat", "body": clean})

func _process(delta: float) -> void:
	socket.poll()
	var state := socket.get_ready_state()
	if state == WebSocketPeer.STATE_OPEN:
		if not connected:
			connected = true
			reconnect_attempt = 0
			status_changed.emit("connected", "Conectado ao servidor da sala.")
			_send({"type": "ready"})
		while socket.get_available_packet_count() > 0:
			var raw := socket.get_packet().get_string_from_utf8()
			var parsed: Variant = JSON.parse_string(raw)
			if parsed is Dictionary:
				_handle_server_message(parsed)
	elif state == WebSocketPeer.STATE_CLOSED and connection_requested and not session_token.is_empty():
		if connected:
			connected = false
			reconnect_attempt = 1
			reconnect_elapsed = 0.0
			status_changed.emit("disconnected", "Conexão interrompida. Tentando reconectar…")
		elif reconnect_attempt == 0:
			# Also retry handshakes that fail before the first OPEN event.
			reconnect_attempt = 1
			reconnect_elapsed = 0.0
		reconnect_elapsed += delta
		var delay := minf(10.0, 0.5 * pow(2.0, reconnect_attempt - 1))
		if reconnect_elapsed >= delay:
			reconnect_elapsed = 0.0
			_reconnect_room()

func _reconnect_room() -> void:
	if reconnect_attempt >= 6:
		connection_requested = false
		status_changed.emit("offline", "Reconexão interrompida após seis tentativas.")
		return
	reconnect_attempt += 1
	await connect_room(room_slug, room_id, true)

func _handle_server_message(message: Dictionary) -> void:
	var kind := String(message.get("type", ""))
	if kind == "welcome" or kind == "state":
		last_players = message.get("players", [])
		players_updated.emit(last_players)
	elif kind == "player_joined":
		var player: Dictionary = message.get("player", {})
		if not player.is_empty():
			var exists := false
			for current in last_players:
				if current.get("id") == player.get("id"): exists = true
			if not exists: last_players.append(player)
			players_updated.emit(last_players)
	elif kind == "player_left":
		last_players = last_players.filter(func(player): return player.get("id") != message.get("playerId"))
		players_updated.emit(last_players)
	elif kind == "chat":
		chat_message.emit(message)
	elif kind == "pong":
		pass
	elif kind == "error":
		status_changed.emit("error", String(message.get("code", "Erro no servidor.")))
	room_event.emit(message)

func _send(message: Dictionary) -> bool:
	if socket.get_ready_state() != WebSocketPeer.STATE_OPEN: return false
	if not message.has("type"): return false
	if message.get("type") == "chat" and String(message.get("body", "")).length() > 180: return false
	return socket.send_text(JSON.stringify(message)) == OK

func _auth_request(path: String, payload: Dictionary) -> Dictionary:
	return await _request_json(AUTH_BASE + path, HTTPClient.METHOD_POST, payload)

func _request_json(url: String, method: int, payload: Dictionary, bearer := "") -> Dictionary:
	var request := HTTPRequest.new()
	request.timeout = 20.0
	add_child(request)
	var headers := PackedStringArray(["Content-Type: application/json"])
	if not bearer.is_empty(): headers.append("Authorization: Bearer " + bearer)
	var body := "" if payload.is_empty() else JSON.stringify(payload)
	var request_error := request.request(url, headers, method, body)
	if request_error != OK:
		request.queue_free()
		return {"ok": false, "error": "http_request_failed", "code": request_error}
	var response: Array = await request.request_completed
	request.queue_free()
	var response_code: int = response[1]
	var response_body: PackedByteArray = response[3]
	var parsed: Variant = JSON.parse_string(response_body.get_string_from_utf8())
	if parsed is Dictionary:
		parsed["ok"] = response_code >= 200 and response_code < 300 and parsed.get("ok", true)
		return parsed
	return {"ok": false, "error": "invalid_server_response", "status": response_code}
