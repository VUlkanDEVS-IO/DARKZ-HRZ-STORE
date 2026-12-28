import { sha256Base64Url } from "./auth-contract.mjs";

const encoder = new TextEncoder();

function randomTicket() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function issueOneTimeTicket(env, {
  userId, sessionTokenHash, projectId, roomId, nowSeconds = Math.floor(Date.now() / 1000), ttlSeconds = 60,
}) {
  if (!userId || !sessionTokenHash || !projectId || !roomId) throw new TypeError("Incomplete ticket binding.");
  const ticket = randomTicket();
  const ticketHash = await sha256Base64Url(ticket);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO game_session_tickets(ticket_hash,user_id,project_id,room_id,expires_at,created_at) VALUES(?,?,?,?,?,?)")
      .bind(ticketHash, userId, projectId, roomId, nowSeconds + ttlSeconds, nowSeconds),
    env.DB.prepare("INSERT INTO game_session_ticket_auth(ticket_hash,session_token_hash) VALUES(?,?)")
      .bind(ticketHash, sessionTokenHash),
  ]);
  return ticket;
}

/**
 * Atomically consumes the ticket and then revalidates the exact DARK LOGIN
 * session that issued it. A logout/password change between ticket issuance
 * and WebSocket upgrade therefore invalidates the ticket.
 */
export async function consumeOneTimeTicket(env, {
  ticket, projectId = null, roomId, nowSeconds = Math.floor(Date.now() / 1000),
}) {
  if (!/^[a-f0-9]{64}$/.test(String(ticket || "")) || !roomId) return null;
  const ticketHash = await sha256Base64Url(ticket);
  const authBinding = await env.DB.prepare(
    "SELECT session_token_hash FROM game_session_ticket_auth WHERE ticket_hash=?"
  ).bind(ticketHash).first();
  const sql = projectId
    ? "DELETE FROM game_session_tickets WHERE ticket_hash=? AND project_id=? AND room_id=? AND expires_at>? RETURNING user_id,project_id"
    : "DELETE FROM game_session_tickets WHERE ticket_hash=? AND room_id=? AND expires_at>? RETURNING user_id,project_id";
  const consumed = projectId
    ? await env.DB.prepare(sql).bind(ticketHash, projectId, roomId, nowSeconds).first()
    : await env.DB.prepare(sql).bind(ticketHash, roomId, nowSeconds).first();
  if (!consumed) return null;
  await env.DB.prepare("DELETE FROM game_session_ticket_auth WHERE ticket_hash=?").bind(ticketHash).run();
  if (!authBinding?.session_token_hash) return null;
  const session = await env.DB.prepare(
    "SELECT s.user_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.is_banned=0"
  ).bind(authBinding.session_token_hash, nowSeconds).first();
  if (!session || session.user_id !== consumed.user_id) return null;
  return consumed;
}
