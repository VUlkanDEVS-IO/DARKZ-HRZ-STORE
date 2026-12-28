-- DARKZBLOX platform foundation: persistent avatar loadouts and asset registry.
-- Safe to apply repeatedly; no existing account/session/catalog tables are altered.
CREATE TABLE IF NOT EXISTS avatar_profiles (
  user_id TEXT PRIMARY KEY,
  rig_id TEXT NOT NULL DEFAULT 'quaternius-universal-humanoid-v1',
  loadout_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS platform_asset_catalog (
  asset_id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, source_url TEXT NOT NULL,
  license_id TEXT NOT NULL, attribution TEXT NOT NULL DEFAULT '', runtime_format TEXT NOT NULL DEFAULT 'glb',
  object_key TEXT, sha256 TEXT, bytes INTEGER NOT NULL DEFAULT 0, triangle_count INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  moderation_state TEXT NOT NULL DEFAULT 'pending_import' CHECK(moderation_state IN ('pending_import','pending_review','approved','rejected')),
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS avatar_inventory (
  user_id TEXT NOT NULL, asset_id TEXT NOT NULL, acquired_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,asset_id), FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(asset_id) REFERENCES platform_asset_catalog(asset_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_platform_assets_category_state ON platform_asset_catalog(category,moderation_state);
CREATE INDEX IF NOT EXISTS idx_avatar_inventory_user ON avatar_inventory(user_id,acquired_at DESC);
