import { DurableObject } from "cloudflare:workers";
import { LuauState } from "luau-web";
import { parseAvatarLoadout, DEFAULT_AVATAR_LOADOUT } from "./platform-core.mjs";
import {
  ROOM_LIMITS,
  applyAuthoritativeInput,
  filterChatText,
  parseClientMessage,
  safeJsonValue,
  updateRateWindow,
} from "./room-core.mjs";

const ORIGIN = "https://vulkandevs-io.github.io";
const CORS = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "Authorization,Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...CORS, "Content-Type": "application/json" },
});
const encoder = new TextEncoder();
let ticketSchemaPromise;
let platformSchemaPromise;

async function sha256(value) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  let binary = "";
  for (const byte of digest) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function randomTicket() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
async function authenticate(request, env) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || token.length > 256) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    "SELECT u.id,u.username,u.role,u.is_banned FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?"
  ).bind(tokenHash, Math.floor(Date.now() / 1000)).first();
  if (!row || row.is_banned) return null;
  return { id: row.id, username: row.username, role: row.role || "user" };
}
async function ensureTicketSchema(env) {
  if (!ticketSchemaPromise) {
    ticketSchemaPromise = (async () => {
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS game_session_tickets (ticket_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT NOT NULL, room_id TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)"
      ).run();
      await env.DB.prepare(
        "CREATE INDEX IF NOT EXISTS idx_game_session_tickets_expires ON game_session_tickets(expires_at)"
      ).run();
    })().catch(error => { ticketSchemaPromise = null; throw error; });
  }
  return ticketSchemaPromise;
}
async function playableGame(env, slug) {
  return env.DB.prepare(
    "SELECT p.id AS project_id,p.user_id,p.manifest_json,p.package_key,p.status,p.listed,e.slug " +
    "FROM experiences e JOIN creator_projects p ON p.id=e.project_id " +
    "WHERE e.slug=? AND e.is_listed=1 AND e.is_playable=1 AND p.listed=1 AND p.status='Publicado' AND p.package_key IS NOT NULL"
  ).bind(slug).first();
}

async function ensurePlatformSchema(env) {
  if (!platformSchemaPromise) {
    platformSchemaPromise = (async () => {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS avatar_profiles (user_id TEXT PRIMARY KEY, rig_id TEXT NOT NULL DEFAULT 'quaternius-universal-humanoid-v1', loadout_json TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)").run();
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS platform_asset_catalog (asset_id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, source_url TEXT NOT NULL, license_id TEXT NOT NULL, attribution TEXT NOT NULL DEFAULT '', runtime_format TEXT NOT NULL DEFAULT 'glb', object_key TEXT, sha256 TEXT, bytes INTEGER NOT NULL DEFAULT 0, triangle_count INTEGER NOT NULL DEFAULT 0, metadata_json TEXT NOT NULL DEFAULT '{}', moderation_state TEXT NOT NULL DEFAULT 'pending_import' CHECK(moderation_state IN ('pending_import','pending_review','approved','rejected')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)").run();
      await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_platform_assets_category_state ON platform_asset_catalog(category,moderation_state)").run();
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS avatar_inventory (user_id TEXT NOT NULL, asset_id TEXT NOT NULL, acquired_at INTEGER NOT NULL, PRIMARY KEY(user_id,asset_id), FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(asset_id) REFERENCES platform_asset_catalog(asset_id) ON DELETE CASCADE)").run();
      await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_avatar_inventory_user ON avatar_inventory(user_id,acquired_at DESC)").run();
    })().catch(error => { platformSchemaPromise = null; throw error; });
  }
  return platformSchemaPromise;
}

function validRoomId(value) {
  return /^[A-Za-z0-9_-]{1,64}$/.test(value);
}
function webSocketUrl(request, slug, roomId, ticket) {
  const url = new URL(request.url);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/api/games/" + encodeURIComponent(slug) + "/rooms/" + encodeURIComponent(roomId) + "/connect";
  url.search = "?ticket=" + encodeURIComponent(ticket);
  return url.toString();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if ((url.pathname === "/" || url.pathname === "/health") && request.method === "GET") {
      return json({ ok: true, service: "DARKZ GAME RUNTIME", protocol: "websocket-v1", serverLuau: "luau-web@1.5.1", roomEngine: "Durable Objects" });
    }

    const ticketRoute = url.pathname.match(/^\/api\/games\/([a-z0-9-]+)\/rooms\/([A-Za-z0-9_-]{1,64})\/ticket$/i);
    if (ticketRoute && request.method === "POST") {
      const user = await authenticate(request, env);
      if (!user) return json({ error: "Sessão DARK LOGIN inválida ou expirada." }, 401);
      const [, slug, roomId] = ticketRoute;
      if (!validRoomId(roomId)) return json({ error: "Sala inválida." }, 400);
      const game = await playableGame(env, slug);
      if (!game) return json({ error: "Jogo não publicado, não executável ou sem pacote instalado." }, 404);
      await ensureTicketSchema(env);
      const ticket = randomTicket();
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO game_session_tickets(ticket_hash,user_id,project_id,room_id,expires_at,created_at) VALUES(?,?,?,?,?,?)"
      ).bind(await sha256(ticket), user.id, game.project_id, roomId, now + 60, now).run();
      return json({ ok: true, ticket, expiresIn: 60, websocketUrl: webSocketUrl(request, slug, roomId, ticket) }, 201);
    }

    const connectRoute = url.pathname.match(/^\/api\/games\/([a-z0-9-]+)\/rooms\/([A-Za-z0-9_-]{1,64})\/connect$/i);
    if (connectRoute && request.method === "GET") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "WebSocket upgrade obrigatório." }, 426);
      const origin = request.headers.get("Origin");
      if (origin && origin !== ORIGIN) return json({ error: "Origem não permitida." }, 403);
      const [, slug, roomId] = connectRoute;
      const ticket = url.searchParams.get("ticket") || "";
      if (!/^[a-f0-9]{64}$/.test(ticket)) return json({ error: "Ticket inválido." }, 401);
      await ensureTicketSchema(env);
      const now = Math.floor(Date.now() / 1000);
      const consumed = await env.DB.prepare(
        "DELETE FROM game_session_tickets WHERE ticket_hash=? AND room_id=? AND expires_at>? RETURNING user_id,project_id"
      ).bind(await sha256(ticket), roomId, now).first();
      if (!consumed) return json({ error: "Ticket expirado, inválido ou já utilizado." }, 401);
      const [game, user] = await Promise.all([
        playableGame(env, slug),
        env.DB.prepare("SELECT id,username,is_banned FROM users WHERE id=?").bind(consumed.user_id).first(),
      ]);
      if (!game || game.project_id !== consumed.project_id || !user || user.is_banned) return json({ error: "Acesso à experiência revogado." }, 403);
      const id = env.GAME_ROOMS.idFromName(game.project_id + ":" + roomId);
      const stub = env.GAME_ROOMS.get(id);
      return stub.fetch(new Request("https://darkz-room.internal/connect", {
        headers: {
          "Upgrade": "websocket",
          "X-Darkz-Player-Id": user.id,
          "X-Darkz-Username": user.username,
          "X-Darkz-Project-Id": game.project_id,
          "X-Darkz-Game-Slug": slug,
          "X-Darkz-Room-Id": roomId,
        },
      }));
    }


    if (url.pathname === "/api/platform/avatar" && (request.method === "GET" || request.method === "PUT")) {
      const user = await authenticate(request, env);
      if (!user) return json({ error: "Sessão DARK LOGIN inválida ou expirada." }, 401);
      await ensurePlatformSchema(env);
      if (request.method === "GET") {
        const row = await env.DB.prepare("SELECT rig_id,loadout_json,updated_at FROM avatar_profiles WHERE user_id=?").bind(user.id).first();
        let loadout = DEFAULT_AVATAR_LOADOUT;
        if (row?.loadout_json) { try { loadout = JSON.parse(row.loadout_json); } catch {} }
        return json({ ok: true, avatar: { rigId: row?.rig_id || DEFAULT_AVATAR_LOADOUT.rigId, loadout, updatedAt: row?.updated_at || 0 } });
      }
      let body;
      try { body = await request.json(); } catch { return json({ error: "JSON inválido." }, 400); }
      const parsed = parseAvatarLoadout(body?.loadout);
      if (!parsed.ok) return json({ error: parsed.error }, 400);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare("INSERT INTO avatar_profiles(user_id,rig_id,loadout_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET rig_id=excluded.rig_id,loadout_json=excluded.loadout_json,updated_at=excluded.updated_at")
        .bind(user.id, parsed.value.rigId, JSON.stringify(parsed.value), now).run();
      return json({ ok: true, avatar: { rigId: parsed.value.rigId, loadout: parsed.value, updatedAt: now } });
    }

    if (url.pathname === "/api/platform/assets" && request.method === "GET") {
      await ensurePlatformSchema(env);
      const category = url.searchParams.get("category") || "";
      const rows = await env.DB.prepare("SELECT asset_id,title,category,source_url,license_id,attribution,runtime_format,object_key,sha256,bytes,triangle_count,metadata_json,moderation_state FROM platform_asset_catalog WHERE (?='' OR category=?) ORDER BY title LIMIT 100").bind(category,category).all();
      return json({ ok: true, assets: (rows.results || []).map(row => ({
        id: row.asset_id, title: row.title, category: row.category, sourceUrl: row.source_url,
        license: row.license_id, attribution: row.attribution, format: row.runtime_format,
        available: row.moderation_state === "approved" && !!row.object_key,
        sha256: row.sha256 || null, bytes: row.bytes || 0, triangles: row.triangle_count || 0,
        metadata: (() => { try { return JSON.parse(row.metadata_json || "{}"); } catch { return {}; } })(),
        state: row.moderation_state
      })) });
    }

    const lobbyTicketRoute = url.pathname.match(/^\/api\/platform\/lobby\/([A-Za-z0-9_-]{1,64})\/ticket$/);
    if (lobbyTicketRoute && request.method === "POST") {
      const user = await authenticate(request, env);
      if (!user) return json({ error: "Sessão DARK LOGIN inválida ou expirada." }, 401);
      const [, roomId] = lobbyTicketRoute;
      if (!validRoomId(roomId)) return json({ error: "Sala inválida." }, 400);
      await ensureTicketSchema(env);
      const ticket = randomTicket();
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare("INSERT INTO game_session_tickets(ticket_hash,user_id,project_id,room_id,expires_at,created_at) VALUES(?,?,?,?,?,?)")
        .bind(await sha256(ticket),user.id,"__darkz_platform_lobby__",roomId,now+60,now).run();
      const wsUrl = new URL(request.url);
      wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
      wsUrl.pathname = "/api/platform/lobby/" + encodeURIComponent(roomId) + "/connect";
      wsUrl.search = "?ticket=" + encodeURIComponent(ticket);
      return json({ ok:true,ticket,expiresIn:60,websocketUrl:wsUrl.toString() },201);
    }

    const lobbyStatusRoute = url.pathname.match(/^\/api\/platform\/lobby\/([A-Za-z0-9_-]{1,64})\/status$/);
    if (lobbyStatusRoute && request.method === "GET") {
      const [,roomId] = lobbyStatusRoute;
      return env.LOBBY_ROOMS.get(env.LOBBY_ROOMS.idFromName(roomId))
        .fetch(new Request("https://darkz-platform-lobby.internal/status"));
    }

    const lobbyConnectRoute = url.pathname.match(/^\/api\/platform\/lobby\/([A-Za-z0-9_-]{1,64})\/connect$/);
    if (lobbyConnectRoute && request.method === "GET") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({error:"WebSocket upgrade obrigatório."},426);
      const origin = request.headers.get("Origin");
      if (origin && origin !== ORIGIN) return json({error:"Origem não permitida."},403);
      const [,roomId] = lobbyConnectRoute;
      const ticket = url.searchParams.get("ticket") || "";
      if (!/^[a-f0-9]{64}$/.test(ticket)) return json({error:"Ticket inválido."},401);
      await ensureTicketSchema(env);
      await ensurePlatformSchema(env);
      const now = Math.floor(Date.now()/1000);
      const consumed = await env.DB.prepare("DELETE FROM game_session_tickets WHERE ticket_hash=? AND project_id=? AND room_id=? AND expires_at>? RETURNING user_id")
        .bind(await sha256(ticket),"__darkz_platform_lobby__",roomId,now).first();
      if (!consumed) return json({error:"Ticket expirado, inválido ou já utilizado."},401);
      const user = await env.DB.prepare("SELECT id,username,is_banned FROM users WHERE id=?").bind(consumed.user_id).first();
      if (!user || user.is_banned) return json({error:"Conta inválida ou banida."},403);
      return env.LOBBY_ROOMS.get(env.LOBBY_ROOMS.idFromName(roomId)).fetch(new Request("https://darkz-platform-lobby.internal/connect", {
        headers: {"Upgrade":"websocket","X-Darkz-Player-Id":user.id,"X-Darkz-Username":user.username,"X-Darkz-Room-Id":roomId}
      }));
    }

    return json({ error: "Rota não encontrada." }, 404);
  },
};

export class DarkzGameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.players = new Map();
    this.runtimePromise = null;
    this.runtimeLoaded = false;
    this.serverState = null;
    this.clientMessageHandlers = [];
    this.joinHandlers = [];
    this.leaveHandlers = [];
    this.worldState = null;
    for (const socket of ctx.getWebSockets()) {
      const attachment = socket.deserializeAttachment();
      if (attachment?.userId) this.players.set(socket, attachment);
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/status" && request.method === "GET") {
      return json({ ok: true, players: this.publicPlayers(), count: this.players.size });
    }
    if (url.pathname !== "/connect" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Not found", { status: 404 });
    }
    const userId = request.headers.get("X-Darkz-Player-Id") || "";
    const username = request.headers.get("X-Darkz-Username") || "";
    const projectId = request.headers.get("X-Darkz-Project-Id") || "";
    const slug = request.headers.get("X-Darkz-Game-Slug") || "";
    const roomId = request.headers.get("X-Darkz-Room-Id") || "";
    if (!userId || !/^[a-f0-9-]{36}$/i.test(projectId) || !validRoomId(roomId)) return new Response("Invalid room identity", { status: 400 });
    const [user, game] = await Promise.all([
      this.env.DB.prepare("SELECT id,username,is_banned FROM users WHERE id=?").bind(userId).first(),
      this.env.DB.prepare(
        "SELECT p.id,p.manifest_json,p.status,p.listed,p.package_key,e.slug FROM creator_projects p JOIN experiences e ON e.project_id=p.id WHERE p.id=? AND e.is_listed=1 AND e.is_playable=1 AND p.listed=1 AND p.status='Publicado' AND p.package_key IS NOT NULL"
      ).bind(projectId).first(),
    ]);
    if (!user || user.is_banned || user.username !== username || !game || game.slug !== slug) return new Response("Room access denied", { status: 403 });
    const storedGame = await this.ctx.storage.get("game");
    if (storedGame && storedGame.projectId !== projectId) return new Response("Room identity conflict", { status: 409 });
    await this.ctx.storage.put("game", { projectId, slug, roomId });
    try { await this.ensureServerRuntime(game); }
    catch (error) {
      console.error("[DARKZ SERVER LUau] startup failed", error);
      return new Response("Server scripts failed to initialize", { status: 503 });
    }
    for (const [socket, player] of this.players) {
      if (player.userId === userId) {
        this.players.delete(socket);
        try { socket.close(4001, "Reconnected"); } catch {}
      }
    }
    if (this.players.size >= ROOM_LIMITS.maxPlayers) return new Response("Room is full", { status: 409 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    const player = {
      userId, username, ready: false,
      position: { x: 0, y: 0, z: 0 }, velocityY: 0,
      joinedAt: Date.now(), lastInputAt: Date.now(),
      rateWindowStart: 0, rateCount: 0,
    };
    this.ctx.acceptWebSocket(server, ["player:" + userId]);
    server.serializeAttachment(player);
    this.players.set(server, player);
    this.send(server, { type: "welcome", protocol: "websocket-v1", playerId: userId, roomId, players: this.publicPlayers() });
    await this.runHandlers(this.joinHandlers, userId, username);
    this.broadcast({ type: "player_joined", player: this.publicPlayer(player) }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async ensureServerRuntime(gameRow = null) {
    if (this.runtimeLoaded) return this.serverState;
    if (this.runtimePromise) return this.runtimePromise;
    this.runtimePromise = (async () => {
      const gameInfo = gameRow || await (async () => {
        const stored = await this.ctx.storage.get("game");
        if (!stored?.projectId) return null;
        return this.env.DB.prepare("SELECT id,manifest_json,status,listed,package_key FROM creator_projects WHERE id=?").bind(stored.projectId).first();
      })();
      if (!gameInfo) throw new Error("Project metadata unavailable.");
      let manifest;
      try { manifest = JSON.parse(gameInfo.manifest_json || "{}"); } catch { throw new Error("Invalid project manifest."); }
      const allScripts = Array.isArray(manifest.scripts) ? manifest.scripts : [];
      const scripts = allScripts.filter(script =>
        script && (script.kind === "server" || String(script.path || "").startsWith("ServerScriptService/")) &&
        typeof script.code === "string" && script.code.length > 0
      );
      if (scripts.length > 32 || scripts.some(script => script.code.length > 65536) ||
          scripts.reduce((sum, script) => sum + script.code.length, 0) > 262144) {
        throw new Error("Server script package exceeds runtime limits.");
      }
      if (!scripts.length) {
        this.runtimeLoaded = true;
        return null;
      }
      this.worldState = this.worldState || await this.ctx.storage.get("worldState") || {};
      const DARKZ = Object.freeze({
        OnClientMessage: callback => {
          if (typeof callback !== "function") throw new TypeError("OnClientMessage expects a function.");
          this.clientMessageHandlers.push(callback);
        },
        OnPlayerJoin: callback => {
          if (typeof callback !== "function") throw new TypeError("OnPlayerJoin expects a function.");
          this.joinHandlers.push(callback);
        },
        OnPlayerLeave: callback => {
          if (typeof callback !== "function") throw new TypeError("OnPlayerLeave expects a function.");
          this.leaveHandlers.push(callback);
        },
        SendToClient: (playerId, channel, payload) => this.sendToPlayer(String(playerId), String(channel), payload),
        Broadcast: (channel, payload) => this.broadcast({ type: "server_event", channel: String(channel), payload }),
        GetPlayers: () => this.publicPlayers(),
        GetWorldState: key => this.worldState[String(key)] ?? null,
        SetWorldState: async (key, value) => {
          const name = String(key);
          if (!/^[a-zA-Z0-9_.:-]{1,64}$/.test(name)) throw new Error("Invalid world state key.");
          const safe = safeJsonValue(value, 2048);
          if (!safe.ok) throw new Error("World state value is too large or invalid.");
          this.worldState[name] = safe.value;
          await this.ctx.storage.put("worldState", this.worldState);
          return true;
        },
        GetServerTime: () => Date.now(),
      });
      this.serverState = await LuauState.createAsync({
        print: (...values) => console.log("[DARKZ SERVER]", ...values.map(String)),
        warn: (...values) => console.warn("[DARKZ SERVER]", ...values.map(String)),
        DARKZ,
      });
      for (const script of scripts) {
        const chunk = this.serverState.loadstring(script.code, script.path || "ServerScript.luau", true);
        await chunk();
        console.log("[DARKZ SERVER] script started:", script.path || script.name || "ServerScript");
      }
      this.runtimeLoaded = true;
      return this.serverState;
    })().catch(error => {
      this.runtimePromise = null;
      this.clientMessageHandlers = [];
      this.joinHandlers = [];
      this.leaveHandlers = [];
      throw error;
    });
    return this.runtimePromise;
  }

  async runHandlers(handlers, ...args) {
    for (const callback of [...handlers]) {
      try { await callback(...args); }
      catch (error) { console.error("[DARKZ SERVER] event handler failed", error); }
    }
  }

  publicPlayer(player) {
    return { id: player.userId, username: player.username, ready: !!player.ready, position: player.position };
  }
  publicPlayers() {
    return [...this.players.values()].map(player => this.publicPlayer(player));
  }
  send(socket, value) {
    try { socket.send(JSON.stringify(value)); } catch {}
  }
  sendToPlayer(playerId, channel, payload) {
    const safe = safeJsonValue(payload);
    if (!safe.ok) throw new Error("Message payload is too large or invalid.");
    for (const [socket, player] of this.players) {
      if (player.userId === playerId) this.send(socket, { type: "server_event", channel, payload: safe.value });
    }
  }
  broadcast(value, except = null) {
    const safe = safeJsonValue(value, ROOM_LIMITS.maxMessageBytes);
    if (!safe.ok) return;
    const data = JSON.stringify(safe.value);
    for (const socket of this.players.keys()) {
      if (socket !== except) { try { socket.send(data); } catch {} }
    }
  }

  async webSocketMessage(socket, raw) {
    const player = this.players.get(socket);
    if (!player) return;
    const rawText = typeof raw === "string" ? raw : new TextDecoder().decode(raw);
    const parsed = parseClientMessage(rawText);
    if (!parsed.ok) { this.send(socket, { type: "error", code: parsed.error }); return; }
    if (!updateRateWindow(player, Date.now())) { this.send(socket, { type: "error", code: "rate_limited" }); return; }
    socket.serializeAttachment(player);
    const message = parsed.value;
    if (message.type === "ping") {
      this.send(socket, { type: "pong", time: Date.now() });
      return;
    }
    if (message.type === "ready") {
      player.ready = true;
      socket.serializeAttachment(player);
      this.broadcast({ type: "player_ready", playerId: player.userId, players: this.publicPlayers() });
      return;
    }
    if (message.type === "respawn") {
      // Client requests a reset; only this room server chooses the spawn coordinates.
      player.position = { x: 0, y: 0, z: 0 };
      player.velocityY = 0;
      player.lastInputAt = Date.now();
      socket.serializeAttachment(player);
      this.broadcast({ type: "state", players: this.publicPlayers() });
      return;
    }
    if (message.type === "chat") {
      this.broadcast({ type: "chat", playerId: player.userId, username: player.username, body: message.body, time: Date.now() });
      return;
    }
    if (message.type === "input") {
      const input = message;
      player.position = applyAuthoritativeInput(player, input, Date.now());
      socket.serializeAttachment(player);
      this.broadcast({ type: "state", players: this.publicPlayers() });
      return;
    }
    if (message.type === "script") {
      try {
        await this.ensureServerRuntime();
        if (!this.clientMessageHandlers.length) {
          this.send(socket, { type: "error", code: "no_server_script_handler" });
          return;
        }
        const safe = safeJsonValue(message.payload, ROOM_LIMITS.maxCustomPayloadBytes);
        if (!safe.ok) { this.send(socket, { type: "error", code: "invalid_payload" }); return; }
        await this.runHandlers(this.clientMessageHandlers, player.userId, message.channel, safe.value);
      } catch (error) {
        console.error("[DARKZ SERVER] client message dispatch failed", error);
        this.send(socket, { type: "error", code: "server_script_error" });
      }
    }
  }

  async webSocketClose(socket, code, reason, wasClean) {
    await this.removePlayer(socket);
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) socket.close(code, reason);
      else socket.close();
    } catch {}
  }
  async webSocketError(socket) {
    await this.removePlayer(socket);
    try { socket.close(1011, "Socket error"); } catch {}
  }
  async removePlayer(socket) {
    const player = this.players.get(socket);
    if (!player) return;
    this.players.delete(socket);
    await this.runHandlers(this.leaveHandlers, player.userId, player.username);
    this.broadcast({ type: "player_left", playerId: player.userId, players: this.publicPlayers() });
    if (this.players.size === 0 && this.serverState) {
      try { this.serverState.destroy(); } catch {}
      this.serverState = null;
      this.runtimePromise = null;
      this.runtimeLoaded = false;
      this.clientMessageHandlers = [];
      this.joinHandlers = [];
      this.leaveHandlers = [];
    }
  }
}


export class DarkzPlatformLobbyRoom extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env); this.ctx=ctx; this.env=env; this.players=new Map();
    for (const socket of ctx.getWebSockets()) {
      const attachment=socket.deserializeAttachment();
      if (attachment?.userId) this.players.set(socket,attachment);
    }
  }
  async fetch(request) {
    const url=new URL(request.url);
    if (url.pathname==="/status" && request.method==="GET") return json({ok:true,count:this.players.size,players:this.publicPlayers()});
    if (url.pathname!=="/connect" || request.headers.get("Upgrade")?.toLowerCase()!=="websocket") return new Response("Not found",{status:404});
    const userId=request.headers.get("X-Darkz-Player-Id")||"", username=request.headers.get("X-Darkz-Username")||"", roomId=request.headers.get("X-Darkz-Room-Id")||"";
    if (!userId || !username || !validRoomId(roomId)) return new Response("Invalid lobby identity",{status:400});
    const user=await this.env.DB.prepare("SELECT u.id,u.username,u.is_banned,a.rig_id,a.loadout_json FROM users u LEFT JOIN avatar_profiles a ON a.user_id=u.id WHERE u.id=?").bind(userId).first();
    if (!user || user.is_banned || user.username!==username) return new Response("Lobby access denied",{status:403});
    for (const [socket,player] of this.players) if (player.userId===userId) { this.players.delete(socket); try { socket.close(4001,"Reconnected"); } catch {} }
    if (this.players.size>=24) return new Response("Lobby is full",{status:409});
    let avatar=DEFAULT_AVATAR_LOADOUT; try { if(user.loadout_json) avatar=JSON.parse(user.loadout_json); } catch {}
    const player={userId,username,avatar,ready:false,position:{x:0,y:0,z:0},velocityY:0,joinedAt:Date.now(),lastInputAt:Date.now(),lastInputSentAt:0,rateWindowStart:0,rateCount:0};
    const pair=new WebSocketPair(), client=pair[0], server=pair[1];
    this.ctx.acceptWebSocket(server,["player:"+userId]); server.serializeAttachment(player); this.players.set(server,player);
    const history=await this.ctx.storage.get("chatHistory")||[];
    this.send(server,{type:"lobby_welcome",protocol:"darkz-platform-v1",roomId,playerId:userId,players:this.publicPlayers(),chatHistory:history});
    this.broadcast({type:"lobby_player_joined",player:this.publicPlayer(player),players:this.publicPlayers()},server);
    return new Response(null,{status:101,webSocket:client});
  }
  publicPlayer(p) { return {id:p.userId,username:p.username,ready:!!p.ready,position:p.position,avatar:p.avatar||DEFAULT_AVATAR_LOADOUT}; }
  publicPlayers() { return [...this.players.values()].map(p=>this.publicPlayer(p)); }
  send(socket,value) { try { socket.send(JSON.stringify(value)); } catch {} }
  broadcast(value,except=null) { const data=JSON.stringify(value); for(const socket of this.players.keys()) if(socket!==except) { try { socket.send(data); } catch {} } }
  async webSocketMessage(socket,raw) {
    const player=this.players.get(socket); if(!player) return;
    const rawText=typeof raw==="string"?raw:new TextDecoder().decode(raw);
    const parsed=parseClientMessage(rawText); if(!parsed.ok) { this.send(socket,{type:"error",code:parsed.error}); return; }
    const now=Date.now(); if(!updateRateWindow(player,now,18)) { this.send(socket,{type:"error",code:"rate_limited"}); return; }
    const message=parsed.value;
    if(message.type==="ping") { this.send(socket,{type:"pong",time:now}); return; }
    if(message.type==="ready") { player.ready=true; socket.serializeAttachment(player); this.broadcast({type:"lobby_players",players:this.publicPlayers()}); return; }
    if(message.type==="input") {
      if(now-player.lastInputSentAt<80) return;
      player.lastInputSentAt=now; player.position=applyAuthoritativeInput(player,message,now);
      socket.serializeAttachment(player); this.broadcast({type:"lobby_state",serverTime:now,players:this.publicPlayers()},socket); return;
    }
    if(message.type==="chat") {
      const body=filterChatText(message.body); if(!body || body.length>180) return;
      const item={id:crypto.randomUUID(),playerId:player.userId,username:player.username,body,time:now};
      const history=await this.ctx.storage.get("chatHistory")||[]; history.push(item); while(history.length>40) history.shift();
      await this.ctx.storage.put("chatHistory",history); this.broadcast({type:"lobby_chat",message:item});
    }
  }
  async webSocketClose(socket,code,reason) { await this.removePlayer(socket); try { if(code>=1000&&code<5000&&![1004,1005,1006,1015].includes(code)) socket.close(code,reason); else socket.close(); } catch {} }
  async webSocketError(socket) { await this.removePlayer(socket); try { socket.close(1011,"Socket error"); } catch {} }
  async removePlayer(socket) { const player=this.players.get(socket); if(!player)return; this.players.delete(socket); this.broadcast({type:"lobby_player_left",playerId:player.userId,players:this.publicPlayers()}); }
}
