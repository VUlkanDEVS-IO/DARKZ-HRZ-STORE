-- Bind each one-time WebSocket ticket to the exact DARK LOGIN session that issued it.
-- This is additive: existing session and ticket tables remain untouched.
CREATE TABLE IF NOT EXISTS game_session_ticket_auth (
  ticket_hash TEXT PRIMARY KEY,
  session_token_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_game_session_ticket_auth_session
  ON game_session_ticket_auth(session_token_hash);
