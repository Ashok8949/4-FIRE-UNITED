PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS automation_runs (
  id TEXT PRIMARY KEY,
  task_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running','success','failed','skipped')),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  message TEXT
);

CREATE TABLE IF NOT EXISTS source_registry (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  region TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_checked_at TEXT,
  last_cursor TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(source_type, source_url)
);

CREATE TABLE IF NOT EXISTS discovered_items (
  id TEXT PRIMARY KEY,
  source_id TEXT,
  external_id TEXT,
  item_type TEXT NOT NULL CHECK (item_type IN ('news','tournament','clip','announcement','other')),
  region TEXT,
  title TEXT NOT NULL,
  summary TEXT,
  source_url TEXT NOT NULL,
  thumbnail_url TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}',
  content_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval','approved','rejected','published','failed')),
  discovered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(source_id) REFERENCES source_registry(id)
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  telegram_user_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('approve','reject','edit','schedule')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(item_id) REFERENCES discovered_items(id)
);

CREATE TABLE IF NOT EXISTS scheduled_posts (
  id TEXT PRIMARY KEY,
  item_id TEXT,
  platform TEXT NOT NULL,
  scheduled_for TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','publishing','published','failed','cancelled')),
  external_post_id TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(item_id) REFERENCES discovered_items(id)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  level TEXT NOT NULL DEFAULT 'info',
  event_type TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovered_status_time
  ON discovered_items(status, discovered_at DESC);
CREATE INDEX IF NOT EXISTS idx_discovered_type_region
  ON discovered_items(item_type, region, discovered_at DESC);
CREATE INDEX IF NOT EXISTS idx_scheduled_due
  ON scheduled_posts(status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_activity_created
  ON activity_logs(created_at DESC);
