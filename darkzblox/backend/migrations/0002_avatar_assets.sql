-- DARKZBLOX appearance + reviewed asset catalog.
-- Apply after 0001_catalog_projects.sql. Additive/idempotent migration.

CREATE TABLE IF NOT EXISTS platform_assets (
  asset_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  asset_type TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'environment',
  author TEXT NOT NULL,
  source_url TEXT NOT NULL,
  license TEXT NOT NULL,
  attribution TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL,
  sha256 TEXT NOT NULL DEFAULT '',
  storage_key TEXT NOT NULL DEFAULT '',
  external_url TEXT NOT NULL DEFAULT '',
  units TEXT NOT NULL DEFAULT 'meters',
  dimensions_json TEXT NOT NULL DEFAULT '[1,1,1]',
  triangles INTEGER NOT NULL DEFAULT 0,
  texture_max_dimension INTEGER NOT NULL DEFAULT 1024,
  review_status TEXT NOT NULL DEFAULT 'pending'
    CHECK(review_status IN ('pending','approved','rejected')),
  created_by TEXT,
  created_at INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)),
  updated_at INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)),
  FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS avatar_loadouts (
  user_id TEXT PRIMARY KEY,
  loadout_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_platform_assets_review_type
  ON platform_assets(review_status, asset_type, category);

-- The Poly Haven library is CC0. Metadata is seeded with an explicit source URL;
-- actual binaries remain CDN-fetched until the optional R2 bucket is enabled.
INSERT OR IGNORE INTO platform_assets
(asset_id,name,asset_type,category,author,source_url,license,format,external_url,dimensions_json,triangles,texture_max_dimension,review_status)
VALUES
('polyhaven-armchair-01','Arm Chair 01','environment_prop','seating','Kirill Sannikov','https://polyhaven.com/a/ArmChair_01','CC0-1.0','gltf','https://api.polyhaven.com/files/ArmChair_01','[0.84843,0.76576,1.06509]',5626,1024,'approved'),
('polyhaven-sofa-01','Sofa 01','environment_prop','seating','Kirill Sannikov','https://polyhaven.com/a/Sofa_01','CC0-1.0','gltf','https://api.polyhaven.com/files/Sofa_01','[1.57147,0.65801,0.79652]',4101,1024,'approved'),
('polyhaven-chandelier-01','Chandelier 01','environment_prop','lighting','Kirill Sannikov','https://polyhaven.com/a/Chandelier_01','CC0-1.0','gltf','https://api.polyhaven.com/files/Chandelier_01','[0.74646,0.81555,0.79827]',26860,1024,'approved'),
('polyhaven-console-01','Classic Console 01','environment_prop','furniture','Kirill Sannikov','https://polyhaven.com/a/ClassicConsole_01','CC0-1.0','gltf','https://api.polyhaven.com/files/ClassicConsole_01','[1.54302,0.58928,0.94907]',7566,1024,'approved'),
('polyhaven-gothic-cabinet-01','Gothic Cabinet 01','environment_prop','storage','Kirill Sannikov','https://polyhaven.com/a/GothicCabinet_01','CC0-1.0','gltf','https://api.polyhaven.com/files/GothicCabinet_01','[1.71914,1.12867,2.3609]',12170,1024,'approved'),
('polyhaven-wooden-table-02','Wooden Table 02','environment_prop','furniture','Fran Calvente','https://polyhaven.com/a/WoodenTable_02','CC0-1.0','gltf','https://api.polyhaven.com/files/WoodenTable_02','[0.30068,0.30068,0.41766]',1514,1024,'approved'),
('polyhaven-shelf-01','Shelf 01','environment_prop','storage','Gabriel Radić','https://polyhaven.com/a/Shelf_01','CC0-1.0','gltf','https://api.polyhaven.com/files/Shelf_01','[1.00344,0.25698,2.08031]',182,1024,'approved'),
('polyhaven-lantern-chandelier-01','Lantern Chandelier 01','environment_prop','lighting','Kirill Sannikov','https://polyhaven.com/a/lantern_chandelier_01','CC0-1.0','gltf','https://api.polyhaven.com/files/lantern_chandelier_01','[0.57917,0.57464,0.87759]',5971,1024,'approved'),
('kenney-blocky-characters-20','Kenney Blocky Characters','avatar_pack','avatar','Kenney','https://kenney.nl/assets/blocky-characters','CC0-1.0','zip','https://kenney.nl/media/pages/assets/blocky-characters/72bdc6be4c-1749547469/kenney_blocky-characters_20.zip','[0,0,0]',0,1024,'approved');
