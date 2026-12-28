const encoder = new TextEncoder();

export async function sha256Base64Url(value) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(String(value))));
  let binary = "";
  for (const byte of digest) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}

export function readDarkLoginBearerToken(request) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
  return token && token.length <= 256 ? token : null;
}

/**
 * DARK LOGIN session contract:
 * sessions.token_hash is SHA-256(token), base64url without padding.
 * A session is valid only while expires_at > now and its user is not banned.
 */
export async function authenticateDarkLoginSession(request, env, nowSeconds = Math.floor(Date.now() / 1000)) {
  const token = readDarkLoginBearerToken(request);
  if (!token) return null;
  const tokenHash = await sha256Base64Url(token);
  const row = await env.DB.prepare(
    "SELECT u.id,u.username,u.role,u.is_banned FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?"
  ).bind(tokenHash, nowSeconds).first();
  if (!row || row.is_banned) return null;
  return {
    id: row.id,
    username: row.username,
    role: row.role || "user",
    sessionTokenHash: tokenHash,
  };
}
