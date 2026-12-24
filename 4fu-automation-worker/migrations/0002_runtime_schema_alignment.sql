-- 4FU automation runtime schema alignment.
-- Rebuild the original bootstrap tables into the schema consumed by src/index.js.
-- Existing rows are copied forward; no content is intentionally discarded.

CREATE TABLE _4fu_source_id_map (old_id TEXT PRIMARY KEY, new_id INTEGER NOT NULL);
INSERT INTO _4fu_source_id_map (old_id, new_id)
SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, source_url) FROM source_registry;

CREATE TABLE source_registry_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
INSERT INTO source_registry_v2 (id, source_type, source_name, source_url, region, enabled, last_checked_at, last_cursor, created_at)
SELECT m.new_id, s.source_type, s.source_name, s.source_url, s.region, s.enabled, s.last_checked_at, s.last_cursor, s.created_at
FROM source_registry s JOIN _4fu_source_id_map m ON m.old_id = s.id;

CREATE TABLE _4fu_item_id_map (old_id TEXT PRIMARY KEY, new_id INTEGER NOT NULL);
INSERT INTO _4fu_item_id_map (old_id, new_id)
SELECT id, ROW_NUMBER() OVER (ORDER BY discovered_at, id) FROM discovered_items;

CREATE TABLE discovered_items_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER,
  external_id TEXT,
  item_type TEXT NOT NULL CHECK (item_type IN ('news','tournament','clip','announcement','other')),
  region TEXT,
  title TEXT NOT NULL,
  description TEXT,
  content_url TEXT NOT NULL,
  published_at TEXT,
  thumbnail_url TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}',
  content_hash TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','pending_approval','approved','rejected','published','failed')),
  discovered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO discovered_items_v2
  (id, source_id, external_id, item_type, region, title, description, content_url, published_at, thumbnail_url, payload_json, content_hash, status, discovered_at, updated_at)
SELECT
  im.new_id,
  sm.new_id,
  d.external_id,
  d.item_type,
  d.region,
  d.title,
  COALESCE(d.summary, ''),
  d.source_url,
  NULL,
  d.thumbnail_url,
  COALESCE(d.payload_json, '{}'),
  d.content_hash,
  CASE d.status
    WHEN 'pending_approval' THEN 'new'
    WHEN 'approved' THEN 'approved'
    WHEN 'rejected' THEN 'rejected'
    WHEN 'published' THEN 'published'
    WHEN 'failed' THEN 'failed'
    ELSE 'new'
  END,
  d.discovered_at,
  d.updated_at
FROM discovered_items d
JOIN _4fu_item_id_map im ON im.old_id = d.id
LEFT JOIN _4fu_source_id_map sm ON sm.old_id = d.source_id;

CREATE TABLE _4fu_approval_id_map (old_id TEXT PRIMARY KEY, new_id INTEGER NOT NULL);
INSERT INTO _4fu_approval_id_map (old_id, new_id)
SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) FROM approvals;

CREATE TABLE approvals_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  content TEXT NOT NULL DEFAULT '{}',
  platform TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  approved_by TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO approvals_v2 (id, item_id, content, platform, status, approved_by, created_at, updated_at)
SELECT
  am.new_id,
  im.new_id,
  json_object('legacy_note', COALESCE(a.note, ''), 'legacy_action', a.action, 'legacy_telegram_user_id', a.telegram_user_id),
  NULL,
  CASE a.action WHEN 'approve' THEN 'approved' WHEN 'reject' THEN 'rejected' ELSE 'pending' END,
  CASE WHEN a.action IN ('approve','reject') THEN 'legacy_migration' ELSE NULL END,
  a.created_at,
  a.created_at
FROM approvals a
JOIN _4fu_approval_id_map am ON am.old_id = a.id
JOIN _4fu_item_id_map im ON im.old_id = a.item_id;

CREATE TABLE _4fu_scheduled_id_map (old_id TEXT PRIMARY KEY, new_id INTEGER NOT NULL);
INSERT INTO _4fu_scheduled_id_map (old_id, new_id)
SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) FROM scheduled_posts;

CREATE TABLE scheduled_posts_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  approval_id INTEGER,
  draft_id INTEGER,
  platform TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','publishing','published','failed','cancelled')),
  external_post_id TEXT,
  error_message TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_attempt_at TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  locked_at TEXT,
  platform_response TEXT,
  legacy_item_id INTEGER
);
INSERT INTO scheduled_posts_v2
  (id, approval_id, draft_id, platform, scheduled_at, status, external_post_id, error_message, published_at, created_at, attempt_count, legacy_item_id)
SELECT
  sm.new_id,
  (SELECT am.new_id FROM approvals a JOIN _4fu_approval_id_map am ON am.old_id = a.id WHERE a.item_id = s.item_id ORDER BY a.created_at DESC LIMIT 1),
  NULL,
  s.platform,
  s.scheduled_for,
  CASE
    WHEN s.status = 'queued' THEN 'scheduled'
    WHEN s.status = 'cancelled' THEN 'cancelled'
    WHEN s.status = 'publishing' THEN 'failed'
    ELSE s.status
  END,
  s.external_post_id,
  CASE
    WHEN s.status = 'publishing' THEN 'Legacy publishing outcome unknown; manual review required before retry. ' || COALESCE(s.last_error, 'No legacy error detail was recorded.')
    ELSE s.last_error
  END,
  CASE WHEN s.status = 'published' THEN s.updated_at ELSE NULL END,
  s.created_at,
  0,
  (SELECT im.new_id FROM _4fu_item_id_map im WHERE im.old_id = s.item_id)
FROM scheduled_posts s
JOIN _4fu_scheduled_id_map sm ON sm.old_id = s.id;

UPDATE scheduled_posts_v2
SET platform_response = json_object(
  'stage', 'legacy_publish_outcome_unknown',
  'manualReviewRequired', json('true'),
  'recovery', 'runtime_schema_alignment'
)
WHERE EXISTS (
  SELECT 1 FROM scheduled_posts legacy
  JOIN _4fu_scheduled_id_map map ON map.old_id = legacy.id
  WHERE map.new_id = scheduled_posts_v2.id AND legacy.status = 'publishing'
);

CREATE TABLE automation_runs_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running','success','partial','failed','skipped')),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  details TEXT
);

CREATE TABLE activity_logs_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  level TEXT NOT NULL DEFAULT 'info',
  event_type TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO activity_logs_v2 (id, level, event_type, message, metadata_json, created_at)
SELECT ROW_NUMBER() OVER (ORDER BY created_at, id), level, event_type, message, metadata_json, created_at
FROM activity_logs;
INSERT INTO automation_runs_v2 (id, job_name, status, started_at, finished_at, details)
SELECT
  ROW_NUMBER() OVER (ORDER BY started_at, id),
  task_name,
  CASE status WHEN 'skipped' THEN 'skipped' WHEN 'failed' THEN 'failed' WHEN 'running' THEN 'running' ELSE 'success' END,
  started_at,
  finished_at,
  message
FROM automation_runs;

DROP TABLE scheduled_posts;
DROP TABLE approvals;
DROP TABLE discovered_items;
DROP TABLE source_registry;
DROP TABLE automation_runs;
DROP TABLE activity_logs;

ALTER TABLE source_registry_v2 RENAME TO source_registry;
ALTER TABLE discovered_items_v2 RENAME TO discovered_items;
ALTER TABLE approvals_v2 RENAME TO approvals;
ALTER TABLE scheduled_posts_v2 RENAME TO scheduled_posts;
ALTER TABLE automation_runs_v2 RENAME TO automation_runs;
ALTER TABLE activity_logs_v2 RENAME TO activity_logs;

CREATE TABLE ai_content_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  approval_id INTEGER NOT NULL,
  platform TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'English',
  title TEXT NOT NULL,
  caption TEXT NOT NULL,
  hashtags TEXT NOT NULL DEFAULT '',
  source_url TEXT,
  model TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','rejected')),
  media_url TEXT,
  media_type TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS meta_oauth_states (
  state TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT
);

CREATE TABLE IF NOT EXISTS platform_connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  account_id TEXT NOT NULL,
  account_username TEXT,
  business_id TEXT,
  token_ciphertext TEXT NOT NULL,
  token_iv TEXT NOT NULL,
  token_type TEXT,
  connected_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected',
  UNIQUE(platform, account_id)
);

CREATE INDEX idx_discovered_status_time ON discovered_items(status, discovered_at DESC);
CREATE INDEX idx_discovered_type_region ON discovered_items(item_type, region, discovered_at DESC);
CREATE INDEX idx_approvals_status_created ON approvals(status, created_at DESC);
CREATE INDEX idx_ai_drafts_approval_platform ON ai_content_drafts(approval_id, platform, language);
CREATE INDEX idx_ai_drafts_status_updated ON ai_content_drafts(status, updated_at DESC);
CREATE INDEX idx_scheduled_due ON scheduled_posts(status, scheduled_at);
CREATE UNIQUE INDEX idx_scheduled_one_per_draft ON scheduled_posts(draft_id) WHERE draft_id IS NOT NULL;
CREATE INDEX idx_scheduled_draft ON scheduled_posts(draft_id);
CREATE INDEX idx_automation_runs_started ON automation_runs(started_at DESC);
CREATE INDEX idx_activity_created ON activity_logs(created_at DESC);

DROP TABLE _4fu_source_id_map;
DROP TABLE _4fu_item_id_map;
DROP TABLE _4fu_approval_id_map;
DROP TABLE _4fu_scheduled_id_map;

